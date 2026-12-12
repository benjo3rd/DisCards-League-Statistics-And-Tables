import { createWorker, PSM, type Block, type Line, type Word, type Worker } from 'tesseract.js';
import type { FullTableRow } from '../types';

export interface ScannedTableResult {
  detectedLeague: 'premier' | 'championship' | null;
  matchday: string;
  rows: FullTableRow[];
  rawText?: string;
  elapsedMs?: number;
}

export interface RowValidation {
  mathOk: boolean;
  mpMismatch: boolean;
  ptsMismatch: boolean;
  posMismatch: boolean;
  clubStatus: 'exact' | 'truncated-match' | 'fuzzy-match' | 'new';
  suggestedClub?: string;
  issues: string[];
}

export interface TableBalanceCheck {
  totalRows: number;
  totalW: number;
  totalD: number;
  totalL: number;
  totalGd: number;
  wlBalanced: boolean;
  drawsEven: boolean;
  gdBalanced: boolean;
  monotonicPtsOk: boolean;
  monotonicViolations: number[];
  allBalanced: boolean;
}

export function computeTableBalance(rows: FullTableRow[]): TableBalanceCheck {
  let totalW = 0;
  let totalD = 0;
  let totalL = 0;
  let totalGd = 0;
  const monotonicViolations: number[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    totalW += r.w || 0;
    totalD += r.d || 0;
    totalL += r.l || 0;
    const gdNum = parseInt(String(r.gd ?? '0').replace('+', '').trim(), 10);
    if (!isNaN(gdNum)) totalGd += gdNum;
    if (i > 0 && r.pts > rows[i - 1].pts) {
      monotonicViolations.push(r.pos || i + 1);
    }
  }

  const wlBalanced = totalW === totalL;
  const drawsEven = totalD % 2 === 0;
  const gdBalanced = totalGd === 0;
  const monotonicPtsOk = monotonicViolations.length === 0;

  return {
    totalRows: rows.length,
    totalW,
    totalD,
    totalL,
    totalGd,
    wlBalanced,
    drawsEven,
    gdBalanced,
    monotonicPtsOk,
    monotonicViolations,
    allBalanced: rows.length > 0 && wlBalanced && drawsEven && gdBalanced && monotonicPtsOk,
  };
}

function normalizeForMatch(name: string): string {
  return name
    .toUpperCase()
    .replace(/[’'`]/g, "'")
    .replace(/\.{2,}$|…$/g, '')
    .replace(/[^A-Z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function matchClubName(
  rawName: string,
  knownClubs: string[]
): { status: RowValidation['clubStatus']; suggestedClub?: string } {
  const upper = rawName.trim().toUpperCase().replace(/[’`]/g, "'");
  if (!upper) return { status: 'new' };

  const exact = knownClubs.find(
    (c) => c.trim().toUpperCase().replace(/[’`]/g, "'") === upper
  );
  if (exact) return { status: 'exact', suggestedClub: exact };

  const normInput = normalizeForMatch(upper);
  const looksTruncated = /\.{2,}$|…$/.test(upper);

  if (looksTruncated && normInput.length >= 6) {
    const prefixMatches = knownClubs.filter((c) => normalizeForMatch(c).startsWith(normInput));
    if (prefixMatches.length === 1) {
      return { status: 'truncated-match', suggestedClub: prefixMatches[0] };
    }
  }

  const normExact = knownClubs.find((c) => normalizeForMatch(c) === normInput);
  if (normExact) {
    return { status: 'fuzzy-match', suggestedClub: normExact };
  }

  // Handle leading owner prefix (e.g. "NOTLOCO'S LOCAL LOCOMOT.." -> "LOCAL LOCOMOTIVES")
  // Strictly requires a single unique archive club match with >= 6 remaining characters.
  const inputWords = normInput.split(' ').filter(Boolean);
  if (inputWords.length >= 2) {
    const withoutFirstWord = inputWords.slice(1).join(' ');
    if (withoutFirstWord.length >= 6) {
      const exactSuffixMatches = knownClubs.filter(
        (c) => normalizeForMatch(c) === withoutFirstWord
      );
      if (exactSuffixMatches.length === 1) {
        return { status: 'fuzzy-match', suggestedClub: exactSuffixMatches[0] };
      }
      if (looksTruncated) {
        const prefixSuffixMatches = knownClubs.filter((c) =>
          normalizeForMatch(c).startsWith(withoutFirstWord)
        );
        if (prefixSuffixMatches.length === 1) {
          return { status: 'truncated-match', suggestedClub: prefixSuffixMatches[0] };
        }
      }
    }
  }

  // Handle reverse case: archive club has a leading owner prefix that was omitted in the screenshot
  if (normInput.length >= 6) {
    const reverseMatches = knownClubs.filter((c) => {
      const words = normalizeForMatch(c).split(' ').filter(Boolean);
      if (words.length < 2) return false;
      const tail = words.slice(1).join(' ');
      if (tail.length < 6) return false;
      return tail === normInput || (looksTruncated && tail.startsWith(normInput));
    });
    if (reverseMatches.length === 1) {
      return {
        status: looksTruncated ? 'truncated-match' : 'fuzzy-match',
        suggestedClub: reverseMatches[0],
      };
    }
  }

  if (normInput.length >= 4) {
    let bestClub: string | undefined;
    let bestDist = Infinity;
    for (const c of knownClubs) {
      const nc = normalizeForMatch(c);
      if (nc.length < 4) continue;
      const d = levenshtein(normInput, nc);
      const maxAllowed = Math.max(1, Math.floor(Math.min(normInput.length, nc.length) * 0.25));
      if (d <= maxAllowed && d < bestDist) {
        bestDist = d;
        bestClub = c;
      }
    }
    if (bestClub) {
      return { status: 'fuzzy-match', suggestedClub: bestClub };
    }
  }

  return { status: 'new' };
}

export function validateTableRow(
  row: FullTableRow,
  index: number,
  knownClubs: string[]
): RowValidation {
  const issues: string[] = [];
  const expectedMp = row.w + row.d + row.l;
  const expectedPts = row.w * 3 + row.d;
  const mpMismatch = row.mp !== expectedMp;
  const ptsMismatch = row.pts !== expectedPts;
  const posMismatch = row.pos !== index + 1;

  if (mpMismatch) {
    issues.push(`W+D+L (${expectedMp}) ≠ P (${row.mp})`);
  }
  if (ptsMismatch) {
    issues.push(`3W+D (${expectedPts}) ≠ PTS (${row.pts})`);
  }
  if (posMismatch) {
    issues.push(`POS ${row.pos} expected ${index + 1}`);
  }
  if (!row.club.trim()) {
    issues.push('Empty club name');
  }

  const clubMatch = matchClubName(row.club, knownClubs);
  if (clubMatch.status === 'truncated-match') {
    issues.push(`Truncated name → matches ${clubMatch.suggestedClub}`);
  } else if (clubMatch.status === 'fuzzy-match') {
    issues.push(`Close match → ${clubMatch.suggestedClub}`);
  }

  return {
    mathOk: !mpMismatch && !ptsMismatch && !posMismatch && Boolean(row.club.trim()),
    mpMismatch,
    ptsMismatch,
    posMismatch,
    clubStatus: clubMatch.status,
    suggestedClub: clubMatch.suggestedClub,
    issues,
  };
}

/** Parse pasted plain text or CSV/TSV standings table into FullTableRow[] */
export function parsePastedStandings(text: string, knownClubs: string[]): FullTableRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: FullTableRow[] = [];

  for (const line of lines) {
    if (/^pos\b/i.test(line) && /pts/i.test(line)) continue;

    // Pattern: POS  CLUB  MP  W-D-L  GD  PTS
    const wdlMatch = line.match(
      /^(\d+)\s+(.+?)\s+(\d+)\s+(\d+)[-–—](\d+)[-–—](\d+)\s+([+-]?\d+)\s+(\d+)$/
    );
    if (wdlMatch) {
      const pos = parseInt(wdlMatch[1], 10);
      const rawClub = wdlMatch[2].trim().toUpperCase();
      const mp = parseInt(wdlMatch[3], 10);
      const w = parseInt(wdlMatch[4], 10);
      const d = parseInt(wdlMatch[5], 10);
      const l = parseInt(wdlMatch[6], 10);
      const gd = wdlMatch[7];
      const pts = parseInt(wdlMatch[8], 10);
      const m = matchClubName(rawClub, knownClubs);
      rows.push({
        pos,
        club: m.status === 'exact' && m.suggestedClub ? m.suggestedClub : rawClub,
        mp,
        w,
        d,
        l,
        gd,
        pts,
      });
      continue;
    }

    // CSV/TSV pattern: pos, club, mp, w, d, l, gd, pts
    const parts = line.split(/[\t,]/).map((p) => p.trim());
    if (parts.length >= 8 && /^\d+$/.test(parts[0])) {
      const rawClub = parts[1].toUpperCase();
      const m = matchClubName(rawClub, knownClubs);
      rows.push({
        pos: parseInt(parts[0], 10),
        club: m.status === 'exact' && m.suggestedClub ? m.suggestedClub : rawClub,
        mp: parseInt(parts[2], 10) || 0,
        w: parseInt(parts[3], 10) || 0,
        d: parseInt(parts[4], 10) || 0,
        l: parseInt(parts[5], 10) || 0,
        gd: parts[6] || '0',
        pts: parseInt(parts[7], 10) || 0,
      });
    }
  }

  return rows;
}

let cachedWorkerPromise: Promise<Worker> | null = null;

async function getOcrWorker(onProgress?: (msg: string) => void): Promise<Worker> {
  if (!cachedWorkerPromise) {
    onProgress?.('Initializing OCR engine (first scan only)...');
    cachedWorkerPromise = createWorker('eng', 1, {
      logger: (m) => {
        if (m.status === 'loading tesseract core') {
          onProgress?.('Loading OCR engine...');
        } else if (m.status === 'loading language traineddata') {
          const pct = Math.round((m.progress || 0) * 100);
          onProgress?.(`Downloading OCR language pack (${pct}%)...`);
        }
      },
    }).catch((err) => {
      cachedWorkerPromise = null;
      throw err;
    });
  }
  return cachedWorkerPromise;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

interface PreprocessedImages {
  rgbCanvas: HTMLCanvasElement;
  ocrCanvas: HTMLCanvasElement;
  ocrPixels: Uint8ClampedArray;
  width: number;
  height: number;
  isDarkMode: boolean;
}

/**
 * Converts a standings graphic (including dark-mode watermarked tables, crimson relegation
 * rows, gold borders, and tracked-out headers) into ultra-clean black-on-white for OCR.
 * Strips background watermarks, subtle row fills, outer frame borders, and horizontal rules.
 */
async function preprocessImageForOcr(file: File): Promise<PreprocessedImages> {
  const img = await loadImageElement(file);
  const maxWidth = 1800;
  const minTargetWidth = 1350;
  let scale = 1;
  if (img.naturalWidth > maxWidth) {
    scale = maxWidth / img.naturalWidth;
  } else if (img.naturalWidth > 0 && img.naturalWidth < 1050) {
    scale = Math.min(2, minTargetWidth / img.naturalWidth);
  }
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const rgbCanvas = document.createElement('canvas');
  rgbCanvas.width = width;
  rgbCanvas.height = height;
  const rgbCtx = rgbCanvas.getContext('2d', { willReadFrequently: true });
  if (!rgbCtx) throw new Error('Canvas 2D context unavailable.');
  rgbCtx.imageSmoothingEnabled = true;
  rgbCtx.imageSmoothingQuality = 'high';
  rgbCtx.drawImage(img, 0, 0, width, height);

  const srcData = rgbCtx.getImageData(0, 0, width, height);
  const d = srcData.data;

  let lumSum = 0;
  let lumCount = 0;
  const stepX = Math.max(1, Math.floor(width / 24));
  const stepY = Math.max(1, Math.floor(height / 24));
  for (let y = 0; y < height; y += stepY) {
    for (let x = 0; x < width; x += stepX) {
      const i = (y * width + x) * 4;
      lumSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      lumCount++;
    }
  }
  const isDarkMode = lumCount > 0 ? lumSum / lumCount < 128 : true;

  const ocrCanvas = document.createElement('canvas');
  ocrCanvas.width = width;
  ocrCanvas.height = height;
  const ocrCtx = ocrCanvas.getContext('2d', { willReadFrequently: true });
  if (!ocrCtx) throw new Error('Canvas 2D context unavailable.');

  const outImg = ocrCtx.createImageData(width, height);
  const out = outImg.data;

  if (isDarkMode) {
    const sampleStep = Math.max(1, Math.floor((width - 40) / 40));
    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];

    for (let y = 0; y < height; y++) {
      rs.length = 0;
      gs.length = 0;
      bs.length = 0;
      for (let sx = 20; sx < width - 20; sx += sampleStep) {
        const idx = (y * width + sx) * 4;
        rs.push(d[idx]);
        gs.push(d[idx + 1]);
        bs.push(d[idx + 2]);
      }
      rs.sort((a, b) => a - b);
      gs.sort((a, b) => a - b);
      bs.sort((a, b) => a - b);
      // 45th percentile absorbs both row shading and faint tiled watermarks
      const pIdx = Math.floor(rs.length * 0.45);
      const bgR = rs[pIdx] ?? 14;
      const bgG = gs[pIdx] ?? 14;
      const bgB = bs[pIdx] ?? 20;

      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        const idx = (rowOff + x) * 4;
        const dr = Math.max(0, d[idx] - bgR);
        const dg = Math.max(0, d[idx + 1] - bgG);
        const db = Math.max(0, d[idx + 2] - bgB);
        const delta = Math.max(dr, dg, db);
        // Noise floor 34 completely suppresses faint watermarks (<=24) and row cards
        // while keeping muted gold headers (~130) and all squad/stat text jet-black
        const v = Math.round(255 - Math.max(0, Math.min(255, ((delta - 34) * 255) / 86)));
        out[idx] = v;
        out[idx + 1] = v;
        out[idx + 2] = v;
        out[idx + 3] = 255;
      }
    }
  } else {
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = Math.round(Math.max(0, Math.min(255, ((lum - 40) * 255) / 175)));
      out[i] = v;
      out[i + 1] = v;
      out[i + 2] = v;
      out[i + 3] = 255;
    }
  }

  // Strip full-width horizontal divider lines & top/bottom outer gold borders
  const xMargin = Math.max(4, Math.round(width * 0.03));
  const checkW = Math.max(1, width - xMargin * 2);
  for (let y = 0; y < height; y++) {
    let dark = 0;
    const rowOff = y * width;
    for (let x = xMargin; x < width - xMargin; x += 2) {
      if (out[(rowOff + x) * 4] < 200) dark++;
    }
    if (dark / (checkW / 2) > 0.55) {
      for (let x = 0; x < width; x++) {
        const idx = (rowOff + x) * 4;
        out[idx] = 255;
        out[idx + 1] = 255;
        out[idx + 2] = 255;
      }
    }
  }

  // Strip thin vertical outer border lines near the left/right edges
  const edgeLimit = Math.max(6, Math.round(width * 0.024));
  const stripVerticalEdge = (xStart: number, xEnd: number) => {
    for (let x = xStart; x < xEnd; x++) {
      let dark = 0;
      for (let y = 0; y < height; y += 2) {
        if (out[(y * width + x) * 4] < 200) dark++;
      }
      if (dark / (height / 2) > 0.4) {
        for (let y = 0; y < height; y++) {
          const idx = (y * width + x) * 4;
          out[idx] = 255;
          out[idx + 1] = 255;
          out[idx + 2] = 255;
        }
      }
    }
  };
  stripVerticalEdge(0, edgeLimit);
  stripVerticalEdge(width - edgeLimit, width);

  ocrCtx.putImageData(outImg, 0, 0);
  return { rgbCanvas, ocrCanvas, ocrPixels: out, width, height, isDarkMode };
}

function cropCanvas(
  source: HTMLCanvasElement,
  left: number,
  top: number,
  width: number,
  height: number,
  pad = 0,
  scale = 1
): HTMLCanvasElement {
  const sx = Math.max(0, Math.floor(left));
  const sy = Math.max(0, Math.floor(top));
  const sw = Math.max(1, Math.min(source.width - sx, Math.ceil(width)));
  const sh = Math.max(1, Math.min(source.height - sy, Math.ceil(height)));

  const outW = Math.max(1, Math.round((sw + pad * 2) * scale));
  const outH = Math.max(1, Math.round((sh + pad * 2) * scale));

  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(
    source,
    sx,
    sy,
    sw,
    sh,
    Math.round(pad * scale),
    Math.round(pad * scale),
    Math.round(sw * scale),
    Math.round(sh * scale)
  );
  return c;
}

function collectWords(blocks: Block[] | null | undefined): Word[] {
  const words: Word[] = [];
  for (const b of blocks || []) {
    for (const p of b.paragraphs || []) {
      for (const l of p.lines || []) {
        for (const w of l.words || []) {
          words.push(w);
        }
      }
    }
  }
  return words;
}

function collectLines(blocks: Block[] | null | undefined): Line[] {
  const lines: Line[] = [];
  for (const b of blocks || []) {
    for (const p of b.paragraphs || []) {
      for (const l of p.lines || []) {
        if (l.text.trim()) lines.push(l);
      }
    }
  }
  return lines;
}

interface MergedToken {
  text: string;
  compact: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Merges wide-tracked / letter-spaced words on the same horizontal header line
 * (e.g. "S Q U A D" -> "SQUAD", "W - D - L" -> "W-D-L", "P T S" -> "PTS").
 */
function mergeTrackedHeaderWords(words: Word[], imgWidth: number): MergedToken[] {
  const clean = words
    .filter((w) => w.text.trim().length > 0)
    .sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);

  // Group into horizontal lines
  const lines: Word[][] = [];
  for (const w of clean) {
    const cy = (w.bbox.y0 + w.bbox.y1) / 2;
    const h = Math.max(8, w.bbox.y1 - w.bbox.y0);
    const line = lines.find((ln) => {
      const ly = (ln[0].bbox.y0 + ln[0].bbox.y1) / 2;
      return Math.abs(cy - ly) <= Math.max(12, h * 0.9);
    });
    if (line) line.push(w);
    else lines.push([w]);
  }

  const tokens: MergedToken[] = [];
  for (const ln of lines) {
    ln.sort((a, b) => a.bbox.x0 - b.bbox.x0);
    let cur: MergedToken | null = null;
    for (const w of ln) {
      const h = Math.max(8, w.bbox.y1 - w.bbox.y0);
      const maxMergeGap = Math.max(10, Math.min(imgWidth * 0.018, h * 1.35));
      if (cur && w.bbox.x0 - cur.x1 <= maxMergeGap) {
        cur.text = `${cur.text} ${w.text.trim()}`;
        cur.compact = cur.text.replace(/\s+/g, '');
        cur.x1 = Math.max(cur.x1, w.bbox.x1);
        cur.y0 = Math.min(cur.y0, w.bbox.y0);
        cur.y1 = Math.max(cur.y1, w.bbox.y1);
      } else {
        if (cur) tokens.push(cur);
        const t = w.text.trim();
        cur = {
          text: t,
          compact: t.replace(/\s+/g, ''),
          x0: w.bbox.x0,
          y0: w.bbox.y0,
          x1: w.bbox.x1,
          y1: w.bbox.y1,
        };
      }
    }
    if (cur) tokens.push(cur);
  }
  return tokens;
}

function detectGdColorSign(
  rgbCtx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y0: number,
  y1: number
): '+' | '-' | null {
  const sx = Math.max(0, Math.floor(x0));
  const sy = Math.max(0, Math.floor(y0));
  const sw = Math.max(1, Math.min(rgbCtx.canvas.width - sx, Math.ceil(x1 - x0)));
  const sh = Math.max(1, Math.min(rgbCtx.canvas.height - sy, Math.ceil(y1 - y0)));
  const data = rgbCtx.getImageData(sx, sy, sw, sh).data;

  let greenPx = 0;
  let redPx = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const maxCh = Math.max(r, g, b);
    if (maxCh < 110) continue;
    if (g > r + 24 && g > b + 12) greenPx++;
    else if (r > g + 24 && r > b + 12) redPx++;
  }

  if (greenPx >= 10 && greenPx > redPx * 1.8) return '+';
  if (redPx >= 10 && redPx > greenPx * 1.8) return '-';
  return null;
}

function detectHeaderMetadata(headerText: string): {
  detectedLeague: 'premier' | 'championship' | null;
  matchday: string;
} {
  // Collapse tracked-out single letters (e.g. "M A T C H D A Y 1 7", "F O R M U L A  O N E")
  const upper = headerText.toUpperCase();
  const squashed = upper.replace(/(?<=\b[A-Z0-9])\s+(?=[A-Z0-9]\b)/g, '');
  const combined = `${upper}\n${squashed}`;

  // Check explicit tier-1 (Formula One / World Championship / Premier / Vice City Elite)
  // and explicit tier-2 (Formula Two / F2 / Gellhorn / Regional) BEFORE bare "CHAMPIONSHIP",
  // because top-tier titles like "FIA FORMULA ONE WORLD CHAMPIONSHIP" contain "CHAMPIONSHIP".
  const isFormulaTwo =
    /F[O0]RMU[L1I][A4]\s*(TW[O0]|2|II\b)|\bF2\b|FORMULA\s*TWO|FORMULA\s*2/.test(combined);
  const isFormulaOne =
    /F[O0]RMU[L1I][A4]\s*([O0]NE|1|I\b)|\bF1\b|FORMULA\s*ONE|FORMULA\s*1|W[O0]R[L1I]D\s*CHAMP[I1][O0]NSH[I1]P|GRAND\s*PRIX/.test(
      combined
    );
  const isExplicitPremier =
    /PREMIER|\bPREM\b|VICE\s*CITY|ELITE|TOP\s*FLIGHT|FIRST\s*DIVISION|DIVISION\s*(ONE|1)\b/.test(
      combined
    );
  const isExplicitSecondTier =
    /GELLHORN|REGIONAL|SECOND\s*DIVISION|DIVISION\s*(TWO|2)\b|TIER\s*2/.test(combined);

  let detectedLeague: 'premier' | 'championship' | null = null;
  if (isFormulaTwo && !isFormulaOne) {
    detectedLeague = 'championship';
  } else if (isFormulaOne || isExplicitPremier) {
    detectedLeague = 'premier';
  } else if (isExplicitSecondTier || /\bCHAMP[I1][O0]NSH[I1]P\b/.test(combined)) {
    detectedLeague = 'championship';
  }

  const mdMatch = combined.match(/\b(MATCHDAY|ROUND)\s*(\d+)/i);
  const matchday = mdMatch ? `${mdMatch[1].toUpperCase()} ${mdMatch[2]}` : '';

  return { detectedLeague, matchday };
}

interface Band {
  start: number;
  end: number;
}

interface TableGeometry {
  bodyTopY: number;
  rowBands: Band[];
  squadBox: Band;
  pBox: Band;
  wdlBox: Band;
  gdBox: Band;
  ptsBox: Band | null;
}

/**
 * Pure pixel-projection detector for horizontal team row bands and vertical column gutters.
 * Immune to tracked-out headers, faint watermarks, short 3-letter names (e.g. "yay", "Egg"),
 * and wide spacing between P, W-D-L, GD, and PTS.
 */
function detectTableGeometry(
  ocrPixels: Uint8ClampedArray,
  width: number,
  height: number,
  headerTokens: MergedToken[]
): TableGeometry | null {
  const findHeader = (re: RegExp) =>
    headerTokens.find((t) => re.test(t.compact) || re.test(t.text));

  const hSquad = findHeader(/^(SQUAD|CLUB|TEAM|NAME)$/i);
  const sameRow = (t: MergedToken) =>
    !hSquad || Math.abs((t.y0 + t.y1) / 2 - (hSquad.y0 + hSquad.y1) / 2) < Math.max(24, height * 0.025);

  const hP = headerTokens.find((t) => /^(P|MP|GP|PL|PLD)$/i.test(t.compact) && sameRow(t));
  const hWdl = headerTokens.find((t) => /^W[-–—]?D[-–—]?L$/i.test(t.compact) && sameRow(t));
  const hGd = headerTokens.find((t) => /^[G6]D$/i.test(t.compact) && sameRow(t));
  const hPts = headerTokens.find((t) => /^PTS$/i.test(t.compact) && sameRow(t));

  // Determine where the table body starts vertically (below header labels)
  let bodyTopY = Math.round(height * 0.11);
  const headerBottomCandidates = [hSquad, hP, hWdl, hGd, hPts]
    .filter((t): t is MergedToken => Boolean(t))
    .map((t) => t.y1);
  if (headerBottomCandidates.length > 0) {
    bodyTopY = Math.min(
      height - 20,
      Math.max(...headerBottomCandidates) + Math.max(8, Math.round(height * 0.008))
    );
  } else {
    // Fallback: detect bands in top 22% and pick right after the second band (title + column headers)
    const topBands: Band[] = [];
    let inB = false;
    let st = 0;
    const topLimit = Math.round(height * 0.22);
    for (let y = Math.round(height * 0.015); y < topLimit; y++) {
      let ink = 0;
      const rowOff = y * width;
      for (let x = Math.round(width * 0.03); x < Math.round(width * 0.97); x += 3) {
        if (ocrPixels[(rowOff + x) * 4] < 190) ink++;
      }
      if (ink >= 3 && !inB) {
        inB = true;
        st = y;
      } else if (ink < 3 && inB) {
        inB = false;
        if (y - st >= 6) topBands.push({ start: st, end: y - 1 });
      }
    }
    if (topBands.length >= 2) {
      bodyTopY = topBands[1].end + Math.max(8, Math.round(height * 0.008));
    }
  }

  // Step 1: Detect all horizontal text row bands below bodyTopY
  // A true standings row ALWAYS has ink in the right-half numeric stats region (x > 55%)
  const statsZoneStart = Math.round(width * 0.54);
  const xLeftBound = Math.round(width * 0.025);
  const xRightBound = Math.round(width * 0.975);

  const rawRowBands: Band[] = [];
  let inBand = false;
  let bandStart = 0;
  let blankGap = 0;
  const maxDescenderGap = Math.max(4, Math.round(height * 0.004));

  for (let y = bodyTopY; y < height - Math.round(height * 0.01); y++) {
    let totalInk = 0;
    const rowOff = y * width;
    for (let x = xLeftBound; x < xRightBound; x += 2) {
      if (ocrPixels[(rowOff + x) * 4] < 190) totalInk++;
    }
    if (totalInk >= 3) {
      if (!inBand) {
        inBand = true;
        bandStart = y;
      }
      blankGap = 0;
    } else if (inBand) {
      blankGap++;
      if (blankGap > maxDescenderGap) {
        const bandEnd = y - blankGap;
        if (bandEnd - bandStart >= 9) {
          rawRowBands.push({ start: bandStart, end: bandEnd });
        }
        inBand = false;
        blankGap = 0;
      }
    }
  }
  if (inBand) {
    const bandEnd = height - Math.round(height * 0.01) - blankGap;
    if (bandEnd - bandStart >= 9) {
      rawRowBands.push({ start: bandStart, end: bandEnd });
    }
  }

  // Filter out footer legend rows (like "• RELEGATION ZONE") which lack ink in the right-half stats area
  const rowBands = rawRowBands.filter((b) => {
    let statsInk = 0;
    for (let y = b.start; y <= b.end; y++) {
      const rowOff = y * width;
      for (let x = statsZoneStart; x < xRightBound; x += 2) {
        if (ocrPixels[(rowOff + x) * 4] < 190) statsInk++;
      }
    }
    return statsInk >= 14;
  });

  if (rowBands.length < 2) return null;

  // Step 2: Project ink vertically across ONLY the validated team row bands to locate exact columns
  const colInk = new Uint32Array(width);
  for (const b of rowBands) {
    for (let y = b.start; y <= b.end; y++) {
      const rowOff = y * width;
      for (let x = xLeftBound; x < xRightBound; x++) {
        if (ocrPixels[(rowOff + x) * 4] < 185) colInk[x]++;
      }
    }
  }

  const minColHits = Math.max(3, Math.floor(rowBands.length * 0.45));
  const rawXClusters: Band[] = [];
  let inX = false;
  let xSt = 0;
  for (let x = xLeftBound; x < xRightBound; x++) {
    if (colInk[x] >= minColHits && !inX) {
      inX = true;
      xSt = x;
    } else if (colInk[x] < minColHits && inX) {
      inX = false;
      rawXClusters.push({ start: xSt, end: x - 1 });
    }
  }
  if (inX) rawXClusters.push({ start: xSt, end: xRightBound - 1 });

  // Merge words within the same column (e.g. multi-word club names separated by spaces)
  const mergeGap = Math.max(18, Math.round(width * 0.018));
  const xClusters: Band[] = [];
  for (const c of rawXClusters) {
    if (xClusters.length > 0 && c.start - xClusters[xClusters.length - 1].end <= mergeGap) {
      xClusters[xClusters.length - 1].end = c.end;
    } else {
      xClusters.push({ ...c });
    }
  }

  // Locate the 4 right-side numeric columns: P, W-D-L, GD, PTS
  // Filter to clusters on the right side (x > 48% of width)
  const rightClusters = xClusters.filter((c) => c.start > width * 0.48);

  let pBox: Band | null = null;
  let wdlBox: Band | null = null;
  let gdBox: Band | null = null;
  let ptsBox: Band | null = null;

  if (rightClusters.length >= 4) {
    // Take the rightmost 4 distinct clusters as P, W-D-L, GD, PTS
    const last4 = rightClusters.slice(-4);
    pBox = last4[0];
    wdlBox = last4[1];
    gdBox = last4[2];
    ptsBox = last4[3];
  } else if (hP && hGd) {
    // Fallback to header anchors if columns are tightly packed
    const padX = Math.round(width * 0.022);
    pBox = { start: Math.max(0, hP.x0 - padX), end: hP.x1 + padX };
    const wdlStart = hWdl ? hWdl.x0 - padX : pBox.end + 4;
    const wdlEnd = hWdl ? hWdl.x1 + padX : Math.max(wdlStart + 40, hGd.x0 - padX);
    wdlBox = { start: wdlStart, end: wdlEnd };
    gdBox = { start: Math.max(wdlBox.end + 2, hGd.x0 - padX), end: hGd.x1 + padX };
    ptsBox = hPts
      ? { start: Math.max(gdBox.end + 2, hPts.x0 - padX), end: Math.min(width, hPts.x1 + padX) }
      : null;
  } else {
    return null;
  }

  // Locate SQUAD column: everything cleanly to the right of POS and cleanly to the left of P
  const leftClusters = xClusters.filter((c) => c.end < pBox!.start - Math.round(width * 0.015));
  let squadStart: number;
  if (hSquad) {
    squadStart = Math.max(0, hSquad.x0 - Math.round(width * 0.01));
  } else if (leftClusters.length >= 2) {
    // Cluster 0 is POS (1..18), Cluster 1+ is SQUAD
    squadStart = Math.max(0, leftClusters[1].start - Math.round(width * 0.008));
  } else if (leftClusters.length === 1) {
    squadStart = Math.max(0, leftClusters[0].start - Math.round(width * 0.008));
  } else {
    squadStart = Math.round(width * 0.08);
  }
  const squadEnd = Math.max(squadStart + 60, pBox.start - Math.round(width * 0.015));

  const expandToInkAndPad = (b: Band, leftLimit: number, rightLimit: number, pad: number): Band => {
    // Expand outward across any remaining single-row ink (e.g. 2-digit W like "11-2-4" or "-34")
    let s = b.start;
    let gap = 0;
    while (s > leftLimit) {
      if (colInk[s - 1] > 0) {
        s--;
        gap = 0;
      } else {
        gap++;
        if (gap > 6) break;
        s--;
      }
    }
    s = Math.min(b.start, s + gap);

    let e = b.end;
    gap = 0;
    while (e < rightLimit) {
      if (colInk[e + 1] > 0) {
        e++;
        gap = 0;
      } else {
        gap++;
        if (gap > 6) break;
        e++;
      }
    }
    e = Math.max(b.end, e - gap);

    return {
      start: Math.max(leftLimit, s - pad),
      end: Math.min(rightLimit, e + pad),
    };
  };

  const colPad = Math.max(12, Math.round(width * 0.014));
  const pFinal = expandToInkAndPad(pBox, squadEnd + 2, wdlBox.start - 2, colPad);
  const wdlFinal = expandToInkAndPad(wdlBox, pFinal.end + 2, gdBox.start - 2, colPad);
  const gdFinal = expandToInkAndPad(
    gdBox,
    wdlFinal.end + 2,
    ptsBox ? ptsBox.start - 2 : width - 4,
    colPad
  );
  const ptsFinal = ptsBox ? expandToInkAndPad(ptsBox, gdFinal.end + 2, width - 4, colPad) : null;

  return {
    bodyTopY,
    rowBands,
    squadBox: { start: squadStart, end: squadEnd },
    pBox: pFinal,
    wdlBox: wdlFinal,
    gdBox: gdFinal,
    ptsBox: ptsFinal,
  };
}

/**
 * Parses a W-D-L string like "11-2-4" or "0-2-15", and mathematically repairs dropped hyphens
 * (e.g. "11-24" or "112-4" or "02-15") using P (matches played) and optionally PTS (3W+D).
 */
function parseWdlString(
  raw: string,
  mpHint: number | null,
  ptsHint: number | null
): { w: number; d: number; l: number } | null {
  const cleaned = raw
    .replace(/[–—_]/g, '-')
    .replace(/[^0-9-\s]/g, '')
    .trim();
  if (!cleaned) return null;

  // Case 1: Clean 3-part "W-D-L" or "W D L"
  const three = cleaned.match(/^(\d+)[-\s]+(\d+)[-\s]+(\d+)$/);
  if (three) {
    const w = parseInt(three[1], 10);
    const d = parseInt(three[2], 10);
    const l = parseInt(three[3], 10);
    if (mpHint === null || w + d + l === mpHint) {
      return { w, d, l };
    }
    // If 3 parts parsed but don't sum to mpHint, still keep as fallback unless better split exists
    if (ptsHint !== null && w * 3 + d === ptsHint) {
      return { w, d, l };
    }
    return { w, d, l };
  }

  // Case 2: Dropped hyphen -> 2-part "A-B" or single digit run "ABC"
  const candidates: [number, number, number][] = [];
  const validNumStr = (s: string) => s.length === 1 || !s.startsWith('0');

  const two = cleaned.match(/^(\d+)[-\s]+(\d+)$/);
  if (two && mpHint !== null) {
    const a = two[1];
    const b = two[2];
    if (b.length >= 2) {
      for (let split = 1; split < b.length; split++) {
        const dStr = b.slice(0, split);
        const lStr = b.slice(split);
        if (!validNumStr(a) || !validNumStr(dStr) || !validNumStr(lStr)) continue;
        const cw = parseInt(a, 10);
        const cd = parseInt(dStr, 10);
        const cl = parseInt(lStr, 10);
        if (cw + cd + cl === mpHint) candidates.push([cw, cd, cl]);
      }
    }
    if (a.length >= 2) {
      for (let split = 1; split < a.length; split++) {
        const wStr = a.slice(0, split);
        const dStr = a.slice(split);
        if (!validNumStr(wStr) || !validNumStr(dStr) || !validNumStr(b)) continue;
        const cw = parseInt(wStr, 10);
        const cd = parseInt(dStr, 10);
        const cl = parseInt(b, 10);
        if (cw + cd + cl === mpHint) candidates.push([cw, cd, cl]);
      }
    }
  } else {
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length >= 3 && digits.length <= 6 && mpHint !== null) {
      for (let i = 1; i < digits.length - 1; i++) {
        for (let j = i + 1; j < digits.length; j++) {
          const wStr = digits.slice(0, i);
          const dStr = digits.slice(i, j);
          const lStr = digits.slice(j);
          if (!validNumStr(wStr) || !validNumStr(dStr) || !validNumStr(lStr)) continue;
          const cw = parseInt(wStr, 10);
          const cd = parseInt(dStr, 10);
          const cl = parseInt(lStr, 10);
          if (cw + cd + cl === mpHint) candidates.push([cw, cd, cl]);
        }
      }
    }
  }

  if (candidates.length === 1) {
    const [w, d, l] = candidates[0];
    return { w, d, l };
  }
  if (candidates.length > 1 && ptsHint !== null) {
    const exactPts = candidates.filter(([cw, cd]) => cw * 3 + cd === ptsHint);
    if (exactPts.length === 1) {
      const [w, d, l] = exactPts[0];
      return { w, d, l };
    }
  }
  if (candidates.length > 0) {
    const [w, d, l] = candidates[0];
    return { w, d, l };
  }

  // Case 3: Missing one component around dashes (e.g. "-2-4" where "11" was dropped before the first hyphen)
  if (mpHint !== null) {
    const missingW = cleaned.match(/^-\s*(\d+)[-\s]+(\d+)$/);
    if (missingW) {
      const cd = parseInt(missingW[1], 10);
      const cl = parseInt(missingW[2], 10);
      const cw = mpHint - cd - cl;
      if (cw >= 0 && (ptsHint === null || cw * 3 + cd === ptsHint)) {
        return { w: cw, d: cd, l: cl };
      }
    }
    const missingL = cleaned.match(/^(\d+)[-\s]+(\d+)\s*-$/);
    if (missingL) {
      const cw = parseInt(missingL[1], 10);
      const cd = parseInt(missingL[2], 10);
      const cl = mpHint - cw - cd;
      if (cl >= 0 && (ptsHint === null || cw * 3 + cd === ptsHint)) {
        return { w: cw, d: cd, l: cl };
      }
    }
  }

  return null;
}

const DIGIT_CONFUSIONS: Record<string, string> = {
  '0': '869',
  '1': '74',
  '2': '7',
  '3': '85',
  '4': '91',
  '5': '63',
  '6': '850',
  '7': '12',
  '8': '0369',
  '9': '480',
};

function isVisuallyConfusableNumber(obsStr: string, candVal: number): boolean {
  const s = String(candVal);
  if (obsStr === s) return true;
  if (obsStr.length === s.length) {
    let diffs = 0;
    for (let i = 0; i < s.length; i++) {
      if (obsStr[i] === s[i]) continue;
      diffs++;
      if (diffs > 1) return false;
      if (!DIGIT_CONFUSIONS[obsStr[i]]?.includes(s[i])) return false;
    }
    return diffs === 1;
  }
  // Single dropped digit on a 2-digit number (e.g. "14" -> "1" or "11" -> "1")
  if (s.length === 2 && obsStr.length === 1 && s.includes(obsStr)) return true;
  return false;
}

function scoreObservedDigitPart(obs: string, val: number): number {
  if (!obs) return 0;
  const s = String(val);
  if (obs === s) return 10;
  if (obs.length === s.length) {
    let diffs = 0;
    let confusable = true;
    for (let i = 0; i < s.length; i++) {
      if (obs[i] === s[i]) continue;
      diffs++;
      if (!DIGIT_CONFUSIONS[obs[i]]?.includes(s[i])) {
        confusable = false;
      }
    }
    if (diffs === 1) return confusable ? 6 : 2;
  }
  // Common single-digit drop in 2-digit numbers like "11" -> "1"
  if (s.length === 2 && obs.length === 1 && s.includes(obs)) return 4;
  return 0;
}

/**
 * Algebraically reconstructs W-D-L when P and PTS are both known (e.g. fixes tight "11"
 * glyphs read as "1", dropped hyphens, or visually confusable digits like 0↔8, 1↔7, 5↔6)
 * by intersecting W+D+L = P and 3W+D = PTS with the observed OCR W-D-L tokens.
 */
function reconcileWdlWithMath(
  rawStrings: string[],
  current: { w: number; d: number; l: number } | null,
  mp: number | null,
  pts: number | null
): { w: number; d: number; l: number } | null {
  if (
    current &&
    (mp === null || current.w + current.d + current.l === mp) &&
    (pts === null || current.w * 3 + current.d === pts)
  ) {
    return current;
  }

  if (mp === null || pts === null || mp < 0 || pts < 0 || pts > mp * 3) {
    return current;
  }

  const minW = Math.max(0, Math.ceil((pts - mp) / 2));
  const maxW = Math.min(mp, Math.floor(pts / 3));
  const solutions: { w: number; d: number; l: number }[] = [];
  for (let w = minW; w <= maxW; w++) {
    const d = pts - 3 * w;
    const l = mp - w - d;
    if (d >= 0 && l >= 0) {
      solutions.push({ w, d, l });
    }
  }

  if (solutions.length === 0) return current;
  if (solutions.length === 1) return solutions[0];

  // Score each mathematically valid (W, D, L) against observed OCR parts (e.g. "-2-4" -> ["", "2", "4"], "1-1-5" -> ["1", "1", "5"])
  const partSets: [string, string, string][] = [];
  for (const raw of rawStrings) {
    const c = raw
      .replace(/[–—_]/g, '-')
      .replace(/[^0-9-]/g, '')
      .trim();
    if (!c) continue;
    const parts = c.split('-');
    if (parts.length === 3) {
      partSets.push([parts[0], parts[1], parts[2]]);
    }
  }
  if (current) {
    partSets.push([String(current.w), String(current.d), String(current.l)]);
  }

  if (partSets.length === 0) return current;

  let best: { w: number; d: number; l: number } | null = null;
  let bestScore = -1;
  let secondScore = -1;

  for (const sol of solutions) {
    let score = 0;
    for (const [pw, pd, pl] of partSets) {
      score +=
        scoreObservedDigitPart(pw, sol.w) +
        scoreObservedDigitPart(pd, sol.d) +
        scoreObservedDigitPart(pl, sol.l);
    }
    if (score > bestScore) {
      secondScore = bestScore;
      bestScore = score;
      best = sol;
    } else if (score > secondScore) {
      secondScore = score;
    }
  }

  if (best && bestScore >= 10 && bestScore > secondScore) {
    return best;
  }

  return current;
}

function parseIntStrict(raw: string): number | null {
  const m = raw.trim().match(/\d+/);
  if (!m) return null;
  const n = parseInt(m[0], 10);
  return isNaN(n) ? null : n;
}

function parseGdRaw(raw: string): string | null {
  const cleaned = raw
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, '')
    .trim();
  const m = cleaned.match(/([+-]?\d+)/);
  if (!m) return null;
  return m[1];
}

function mapLinesToRowBands(lines: Line[], cropTopY: number, rowBands: Band[]): (string | null)[] {
  const mapped: (string | null)[] = Array(rowBands.length).fill(null);
  const bestDist: number[] = Array(rowBands.length).fill(Infinity);

  for (const line of lines) {
    const text = line.text.trim();
    if (!text) continue;
    const ly = cropTopY + (line.bbox.y0 + line.bbox.y1) / 2;

    let targetIdx = -1;
    let minD = Infinity;
    for (let i = 0; i < rowBands.length; i++) {
      const b = rowBands[i];
      const by = (b.start + b.end) / 2;
      const halfTol = Math.max(20, (b.end - b.start) * 1.15);
      const dist = Math.abs(ly - by);
      if (dist <= halfTol && dist < minD) {
        minD = dist;
        targetIdx = i;
      }
    }

    if (targetIdx >= 0 && minD < bestDist[targetIdx]) {
      bestDist[targetIdx] = minD;
      mapped[targetIdx] = text;
    }
  }

  return mapped;
}

function cleanSquadName(raw: string): string {
  return raw
    .replace(/[’`]/g, "'")
    .replace(/^[^A-Za-z0-9]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export async function scanTableWithOcr(
  file: File,
  knownClubs: string[],
  onProgress?: (msg: string) => void
): Promise<ScannedTableResult> {
  const t0 = performance.now();

  onProgress?.('Enhancing table contrast & removing watermarks...');
  const { rgbCanvas, ocrCanvas, ocrPixels, width, height, isDarkMode } =
    await preprocessImageForOcr(file);
  const rgbCtx = rgbCanvas.getContext('2d', { willReadFrequently: true })!;

  const worker = await getOcrWorker(onProgress);

  // Pass 1: Scan top header region to detect division title, matchday, and column labels
  onProgress?.('Detecting division & columns...');
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    tessedit_char_whitelist: '',
  });
  const headerStripH = Math.round(height * 0.22);
  const headerCanvas = cropCanvas(ocrCanvas, 0, 0, width, headerStripH, 8, 1);
  const headerRes = await worker.recognize(headerCanvas, {}, { text: true, blocks: true });
  const headerWords = collectWords(headerRes.data.blocks).map((w) => ({
    ...w,
    bbox: {
      x0: Math.max(0, w.bbox.x0 - 8),
      y0: Math.max(0, w.bbox.y0 - 8),
      x1: Math.max(0, w.bbox.x1 - 8),
      y1: Math.max(0, w.bbox.y1 - 8),
    },
  }));
  const headerTokens = mergeTrackedHeaderWords(headerWords, width);
  const { detectedLeague, matchday } = detectHeaderMetadata(
    `${headerRes.data.text}\n${headerTokens.map((t) => t.compact).join(' ')}`
  );

  const geom = detectTableGeometry(ocrPixels, width, height, headerTokens);
  let rows: FullTableRow[] = [];
  let rawText = headerRes.data.text;

  if (geom && geom.rowBands.length > 0) {
    const { rowBands, squadBox, pBox, wdlBox, gdBox, ptsBox } = geom;
    const bodyStart = Math.max(0, rowBands[0].start - 14);
    const bodyEnd = Math.min(height, rowBands[rowBands.length - 1].end + 14);
    const bodyH = Math.max(20, bodyEnd - bodyStart);

    // Helper to scan a single vertical column strip cleanly
    const scanColumnStrip = async (
      box: Band,
      whitelist: string
    ): Promise<{ text: string; lines: Line[] }> => {
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        tessedit_char_whitelist: whitelist,
      });
      const pad = 10;
      const strip = cropCanvas(ocrCanvas, box.start, bodyStart, box.end - box.start, bodyH, pad, 1);
      const res = await worker.recognize(strip, {}, { text: true, blocks: true });
      const lines = collectLines(res.data.blocks).map((ln) => ({
        ...ln,
        bbox: {
          x0: ln.bbox.x0 - pad,
          y0: ln.bbox.y0 - pad,
          x1: ln.bbox.x1 - pad,
          y1: ln.bbox.y1 - pad,
        },
      }));
      return { text: res.data.text, lines };
    };

    // Helper for targeted single-cell upscaled recovery (2x default, optional 3x for Pass 2 fallback)
    const readSingleCell = async (
      box: Band,
      rowBand: Band,
      whitelist: string,
      scale = 2
    ): Promise<string> => {
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: whitelist,
      });
      const cellTop = Math.max(0, rowBand.start - 6);
      const cellH = Math.min(height - cellTop, rowBand.end - rowBand.start + 12);
      const cellCanvas = cropCanvas(
        ocrCanvas,
        box.start,
        cellTop,
        box.end - box.start,
        cellH,
        14,
        scale
      );
      const res = await worker.recognize(cellCanvas, {}, { text: true });
      return res.data.text.trim();
    };

    onProgress?.(`Reading ${rowBands.length} club names...`);
    const squadRes = await scanColumnStrip(squadBox, '');

    onProgress?.('Reading P, W-D-L, GD & PTS columns...');
    const pRes = await scanColumnStrip(pBox, '0123456789');
    const wdlRes = await scanColumnStrip(wdlBox, '0123456789-');
    const gdRes = await scanColumnStrip(gdBox, '0123456789+-');
    const ptsRes = ptsBox ? await scanColumnStrip(ptsBox, '0123456789') : { text: '', lines: [] };

    await worker.setParameters({ tessedit_char_whitelist: '' });

    rawText = [
      headerRes.data.text,
      squadRes.text,
      pRes.text,
      wdlRes.text,
      gdRes.text,
      ptsRes.text,
    ].join('\n---\n');

    const squadPerRow = mapLinesToRowBands(squadRes.lines, bodyStart, rowBands);
    const pPerRow = mapLinesToRowBands(pRes.lines, bodyStart, rowBands);
    const wdlPerRow = mapLinesToRowBands(wdlRes.lines, bodyStart, rowBands);
    const gdPerRow = mapLinesToRowBands(gdRes.lines, bodyStart, rowBands);
    const ptsPerRow = mapLinesToRowBands(ptsRes.lines, bodyStart, rowBands);

    // Find modal Matches Played (P) across the table so single-row P glitches can be caught
    const mpFreq = new Map<number, number>();
    for (const rawP of pPerRow) {
      const n = rawP ? parseIntStrict(rawP) : null;
      if (n !== null && n > 0 && n <= 120) {
        mpFreq.set(n, (mpFreq.get(n) || 0) + 1);
      }
    }
    let modalMp: number | null = null;
    let modalMpCount = 0;
    mpFreq.forEach((cnt, val) => {
      if (cnt > modalMpCount) {
        modalMpCount = cnt;
        modalMp = val;
      }
    });

    onProgress?.('Verifying rows & recovering tricky cells...');
    const builtRows: FullTableRow[] = [];
    const rowScanMeta: { ptsOcr: number | null; wdlRawCandidates: string[] }[] = [];

    for (let i = 0; i < rowBands.length; i++) {
      const band = rowBands[i];

      // 1. Club name (re-read cell at 2x if missed or if suspicious kerning / unrecognized name)
      let rawClubText = squadPerRow[i] || '';
      const initialClean = cleanSquadName(rawClubText);
      const initialMatch = matchClubName(initialClean, knownClubs);
      const hasSuspiciousArtifact = /[a-z][lI][A-Z]|[|_~]/.test(rawClubText);
      if (initialClean.length < 2 || (initialMatch.status !== 'exact' && hasSuspiciousArtifact)) {
        const retryClub = await readSingleCell(squadBox, band, '');
        if (cleanSquadName(retryClub).length >= 2) {
          rawClubText = retryClub;
        }
      }
      const clubRaw = cleanSquadName(rawClubText);
      const clubMatch = matchClubName(clubRaw, knownClubs);
      const club =
        clubMatch.status === 'exact' && clubMatch.suggestedClub
          ? clubMatch.suggestedClub
          : clubRaw;

      // 2. Matches Played (P)
      let mp = pPerRow[i] ? parseIntStrict(pPerRow[i]!) : null;
      if (mp === null) {
        const retryP = await readSingleCell(pBox, band, '0123456789');
        mp = parseIntStrict(retryP);
      }

      // 3. Points (PTS) hint from PTS column
      let ptsOcr = ptsPerRow[i] ? parseIntStrict(ptsPerRow[i]!) : null;

      // 4. W-D-L parsing + targeted 2x single-line re-read & algebraic math repair
      const mpHint = mp ?? modalMp;
      const wdlRawCandidates: string[] = [];
      if (wdlPerRow[i]) wdlRawCandidates.push(wdlPerRow[i]!);
      let wdl = wdlPerRow[i] ? parseWdlString(wdlPerRow[i]!, mpHint, ptsOcr) : null;

      const ptsDisagrees = Boolean(wdl && ptsOcr !== null && wdl.w * 3 + wdl.d !== ptsOcr);
      const mpDisagrees = Boolean(wdl && mpHint !== null && wdl.w + wdl.d + wdl.l !== mpHint);

      // Re-read PTS at 2x whenever missing or inconsistent with W-D-L (fixes italic 2-digit numbers like "14" -> "1")
      if (ptsBox && (ptsOcr === null || ptsDisagrees)) {
        const retryPtsStr = await readSingleCell(ptsBox, band, '0123456789');
        const retryPts = parseIntStrict(retryPtsStr);
        if (retryPts !== null) {
          ptsOcr = retryPts;
        }
      }

      const needsWdlRetry =
        !wdl ||
        mpDisagrees ||
        (ptsOcr !== null && wdl.w * 3 + wdl.d !== ptsOcr);

      if (needsWdlRetry) {
        const retryWdlStr = await readSingleCell(wdlBox, band, '0123456789-');
        if (retryWdlStr) wdlRawCandidates.push(retryWdlStr);
        const retryWdl = parseWdlString(retryWdlStr, mpHint, ptsOcr);
        if (retryWdl) {
          const retryMatchesAll =
            (mpHint === null || retryWdl.w + retryWdl.d + retryWdl.l === mpHint) &&
            (ptsOcr === null || retryWdl.w * 3 + retryWdl.d === ptsOcr);
          const origMatchesMp = Boolean(wdl && (mpHint === null || wdl.w + wdl.d + wdl.l === mpHint));
          if (retryMatchesAll || !origMatchesMp) {
            wdl = retryWdl;
          }
        }
        // Algebraic intersection of W+D+L = P and 3W+D = PTS fixes tight "11" glyphs ("11-2-4" -> "-2-4", "11-1-5" -> "1-1-5")
        wdl = reconcileWdlWithMath(wdlRawCandidates, wdl, mpHint, ptsOcr);
      }

      const w = wdl?.w ?? 0;
      const d = wdl?.d ?? 0;
      const l = wdl?.l ?? 0;

      // Reconcile P if W+D+L equals the table's modal P (fixes occasional single-row P typo)
      let finalMp = mp ?? w + d + l;
      if (wdl && modalMp !== null && w + d + l === modalMp && finalMp !== modalMp) {
        finalMp = modalMp;
      }

      // 5. Goal Difference (GD) + RGB green/red color sign verification
      let gdParsed = gdPerRow[i] ? parseGdRaw(gdPerRow[i]!) : null;
      if (!gdParsed) {
        const retryGd = await readSingleCell(gdBox, band, '0123456789+-');
        gdParsed = parseGdRaw(retryGd);
      }
      let gd = gdParsed ?? '0';

      if (isDarkMode) {
        const absNum = parseInt(gd.replace(/^[+-]/, ''), 10);
        if (!isNaN(absNum)) {
          if (absNum === 0) {
            gd = '0';
          } else {
            const colorSign = detectGdColorSign(
              rgbCtx,
              gdBox.start,
              gdBox.end,
              band.start - 4,
              band.end + 4
            );
            if (colorSign === '-') gd = `-${absNum}`;
            else if (colorSign === '+') gd = `+${absNum}`;
          }
        }
      }

      // 6. Points: trust exact 3*W + D when W-D-L satisfies P, otherwise keep OCR PTS if present
      const computedPts = w * 3 + d;
      const finalPts =
        wdl && w + d + l === finalMp ? computedPts : ptsOcr !== null ? ptsOcr : computedPts;

      builtRows.push({
        pos: i + 1,
        club,
        mp: finalMp,
        w,
        d,
        l,
        gd,
        pts: finalPts,
      });
      rowScanMeta.push({
        ptsOcr,
        wdlRawCandidates,
      });
    }

    // Pass 2 (Zero-Regression Post-Scan Safeguard):
    // Strictly inspect ONLY rows that still fail math (W+D+L≠P or 3W+D≠PTS),
    // violate table-wide monotonic PTS order against confident neighbors, or have an outlier P.
    const hasStrongModalMp =
      modalMp !== null && modalMpCount >= Math.max(3, Math.ceil(builtRows.length * 0.7));

    const isRowConfident = (r: FullTableRow): boolean => {
      if (r.mp <= 0) return false;
      if (r.w + r.d + r.l !== r.mp) return false;
      if (r.w * 3 + r.d !== r.pts) return false;
      if (hasStrongModalMp && modalMp !== null && Math.abs(r.mp - modalMp) >= 2) return false;
      return true;
    };

    for (let i = 0; i < builtRows.length; i++) {
      const r = builtRows[i];
      const mathClean = r.mp > 0 && r.w + r.d + r.l === r.mp && r.w * 3 + r.d === r.pts;

      // Nearest confident neighbors above & below establish valid monotonic PTS interval [lowerPts, upperPts]
      let upperPts: number | null = null;
      for (let up = i - 1; up >= 0; up--) {
        if (isRowConfident(builtRows[up])) {
          upperPts = builtRows[up].pts;
          break;
        }
      }
      let lowerPts: number | null = null;
      for (let dn = i + 1; dn < builtRows.length; dn++) {
        if (isRowConfident(builtRows[dn])) {
          lowerPts = builtRows[dn].pts;
          break;
        }
      }
      const validBounds =
        upperPts === null || lowerPts === null || upperPts >= lowerPts;
      const monotonicBroken =
        validBounds &&
        ((upperPts !== null && r.pts > upperPts) ||
          (lowerPts !== null && r.pts < lowerPts));
      const modalMpOutlier =
        hasStrongModalMp && modalMp !== null && Math.abs(r.mp - modalMp) >= 2;

      if (mathClean && !monotonicBroken && !modalMpOutlier) {
        continue;
      }

      const band = rowBands[i];
      const meta = rowScanMeta[i];
      const wdlCands = [...meta.wdlRawCandidates];

      // Targeted 3x single-cell re-reads ONLY on suspect row
      const retryWdl3x = await readSingleCell(wdlBox, band, '0123456789-', 3);
      if (retryWdl3x) wdlCands.push(retryWdl3x);

      let retryPts3x: number | null = null;
      if (ptsBox) {
        const rawPts3x = await readSingleCell(ptsBox, band, '0123456789', 3);
        retryPts3x = parseIntStrict(rawPts3x);
      }

      let retryP3x: number | null = null;
      if (!mathClean || modalMpOutlier) {
        const rawP3x = await readSingleCell(pBox, band, '0123456789', 3);
        retryP3x = parseIntStrict(rawP3x);
      }

      const mpCandidates: number[] = [];
      const addMp = (v: number | null) => {
        if (v !== null && v > 0 && v <= 120 && !mpCandidates.includes(v)) mpCandidates.push(v);
      };
      if (hasStrongModalMp) addMp(modalMp);
      addMp(retryP3x);
      addMp(r.mp);

      const ptsCandidates: number[] = [];
      const addPts = (v: number | null) => {
        if (v !== null && v >= 0 && v <= 360 && !ptsCandidates.includes(v)) ptsCandidates.push(v);
      };
      addPts(retryPts3x);
      addPts(meta.ptsOcr);
      addPts(r.pts);

      // If PTS is bracketed cleanly by confident neighbors (e.g. 39 >= PTS >= 36), also test
      // visually confusable integers inside [lowerPts, upperPts] (recovers 38 misread as 30, 17 as 11, etc.)
      if (validBounds && upperPts !== null && lowerPts !== null && upperPts - lowerPts <= 6) {
        const obsPtsStrings = [retryPts3x, meta.ptsOcr, r.pts]
          .filter((v): v is number => v !== null)
          .map((v) => String(v));
        for (let pVal = upperPts; pVal >= lowerPts; pVal--) {
          if (obsPtsStrings.some((obs) => isVisuallyConfusableNumber(obs, pVal))) {
            addPts(pVal);
          }
        }
      }

      const inBounds = (pVal: number): boolean => {
        if (!validBounds) return true;
        if (upperPts !== null && pVal > upperPts) return false;
        if (lowerPts !== null && pVal < lowerPts) return false;
        return true;
      };

      let bestRepair: { mp: number; w: number; d: number; l: number; pts: number; score: number } | null =
        null;

      for (const candMp of mpCandidates) {
        for (const candPts of ptsCandidates) {
          if (!inBounds(candPts)) continue;
          if (candPts > candMp * 3) continue;

          let parsed: { w: number; d: number; l: number } | null = null;
          for (const rawStr of wdlCands) {
            const pTry = parseWdlString(rawStr, candMp, candPts);
            if (pTry && pTry.w + pTry.d + pTry.l === candMp && pTry.w * 3 + pTry.d === candPts) {
              parsed = pTry;
              break;
            }
          }
          if (!parsed) {
            parsed = reconcileWdlWithMath(wdlCands, { w: r.w, d: r.d, l: r.l }, candMp, candPts);
          }
          if (
            !parsed ||
            parsed.w + parsed.d + parsed.l !== candMp ||
            parsed.w * 3 + parsed.d !== candPts
          ) {
            continue;
          }

          let score = 0;
          if (hasStrongModalMp && candMp === modalMp) score += 12;
          if (retryP3x !== null && candMp === retryP3x) score += 8;
          if (retryPts3x !== null && candPts === retryPts3x) score += 12;
          if (meta.ptsOcr !== null && candPts === meta.ptsOcr) score += 8;
          for (const rawStr of wdlCands) {
            const parts = rawStr
              .replace(/[–—_]/g, '-')
              .replace(/[^0-9-]/g, '')
              .trim()
              .split('-');
            if (parts.length === 3) {
              score +=
                scoreObservedDigitPart(parts[0], parsed.w) +
                scoreObservedDigitPart(parts[1], parsed.d) +
                scoreObservedDigitPart(parts[2], parsed.l);
            }
          }

          if (!bestRepair || score > bestRepair.score) {
            bestRepair = {
              mp: candMp,
              w: parsed.w,
              d: parsed.d,
              l: parsed.l,
              pts: candPts,
              score,
            };
          }
        }
      }

      if (bestRepair && bestRepair.score >= 16) {
        builtRows[i] = {
          ...r,
          mp: bestRepair.mp,
          w: bestRepair.w,
          d: bestRepair.d,
          l: bestRepair.l,
          pts: bestRepair.pts,
        };
      }
    }

    await worker.setParameters({ tessedit_char_whitelist: '' });
    rows = builtRows;
  }

  // Fallback for non-standard table layouts where pixel geometry couldn't isolate columns
  if (rows.length === 0) {
    onProgress?.('Scanning full table...');
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      tessedit_char_whitelist: '',
    });
    const fullRes = await worker.recognize(ocrCanvas, {}, { text: true });
    rawText = fullRes.data.text;
    rows = parsePastedStandings(fullRes.data.text, knownClubs);
  }

  if (rows.length === 0) {
    throw new Error(
      'OCR could not detect standings rows in this screenshot. Make sure the full table is clearly visible, or use Paste Text / CSV.'
    );
  }

  return {
    detectedLeague,
    matchday,
    rows,
    rawText,
    elapsedMs: Math.round(performance.now() - t0),
  };
}
