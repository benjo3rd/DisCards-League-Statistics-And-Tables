import { createWorker, PSM, type Worker } from 'tesseract.js';
import type {
  CupBracketMatch,
  CupBracketRound,
  CupCompetitionId,
  CupDecisionType,
  CupGroupRow,
  CupGroupTable,
  CupRoundCode,
} from '../types';
import { matchClubName } from './tableOcr';

export interface ScannedBracketResult {
  detectedTitle: string;
  detectedSeason: number | null;
  rounds: CupBracketRound[];
  warnings: string[];
  elapsedMs: number;
}

export interface ScannedGroupsResult {
  detectedTitle: string;
  detectedSeason: number | null;
  groups: CupGroupTable[];
  warnings: string[];
  elapsedMs: number;
}

export interface CupBracketValidation {
  totalMatches: number;
  issueCount: number;
  issues: { roundIdx: number; matchIdx: number; message: string }[];
  continuityOk: boolean;
}

export interface CupGroupValidation {
  groupIndex: number;
  groupName: string;
  gdSum: number;
  gdBalanced: boolean;
  monotonicPtsOk: boolean;
  issues: string[];
}

interface BoxRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  w: number;
  h: number;
}

interface Band {
  start: number;
  end: number;
}

let cachedCupWorkerPromise: Promise<Worker> | null = null;

async function getCupOcrWorker(onProgress?: (msg: string) => void): Promise<Worker> {
  if (!cachedCupWorkerPromise) {
    onProgress?.('Initializing Cup OCR engine (first scan only)...');
    cachedCupWorkerPromise = createWorker('eng', 1, {
      logger: (m) => {
        if (m.status === 'loading tesseract core') {
          onProgress?.('Loading OCR engine...');
        } else if (m.status === 'loading language traineddata') {
          const pct = Math.round((m.progress || 0) * 100);
          onProgress?.(`Downloading OCR language pack (${pct}%)...`);
        }
      },
    }).catch((err) => {
      cachedCupWorkerPromise = null;
      throw err;
    });
  }
  return cachedCupWorkerPromise;
}

function loadImageFile(file: File): Promise<HTMLImageElement> {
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

async function loadRgbCanvas(
  file: File,
  maxWidth = 3400
): Promise<{
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  data: Uint8ClampedArray;
  width: number;
  height: number;
}> {
  const img = await loadImageFile(file);
  let scale = 1;
  if (img.naturalWidth > maxWidth) {
    scale = maxWidth / img.naturalWidth;
  } else if (img.naturalWidth > 0 && img.naturalWidth < 1200) {
    scale = Math.min(2, 1600 / img.naturalWidth);
  }
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  const imgData = ctx.getImageData(0, 0, width, height);
  return { canvas, ctx, data: imgData.data, width, height };
}

function isBrightGoldPixel(r: number, g: number, b: number): boolean {
  return r >= 165 && g >= 130 && r - b >= 55 && r >= g - 5;
}

function isWarmBorderPixel(
  r: number,
  g: number,
  b: number,
  minR: number,
  minG: number,
  minDiff: number
): boolean {
  return r >= minR && g >= minG && r - b >= minDiff && r >= g - 6;
}

/**
 * Geometric detector for dark-and-gold card rectangles (works for both Knockout match cards
 * and Group Stage table cards across any resolution, round count, or group count).
 */
function detectGoldBorderBoxes(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  opts: {
    minW: number;
    maxW: number;
    minH: number;
    maxH: number;
    minR: number;
    minG: number;
    minDiff: number;
    yStartRatio?: number;
    yEndRatio?: number;
  }
): BoxRect[] {
  const { minW, maxW, minH, maxH, minR, minG, minDiff } = opts;
  const xMargin = Math.max(12, Math.round(width * 0.02));
  const yStart = Math.max(12, Math.round(height * (opts.yStartRatio ?? 0.06)));
  const yEnd = Math.min(height - 12, Math.round(height * (opts.yEndRatio ?? 0.975)));

  interface HSeg {
    y: number;
    x0: number;
    x1: number;
  }

  const rawSegs: HSeg[] = [];
  for (let y = yStart; y < yEnd; y++) {
    const rowOff = y * width;
    let inRun = false;
    let runStart = 0;
    let gap = 0;
    for (let x = xMargin; x < width - xMargin; x++) {
      const idx = (rowOff + x) * 4;
      const ok = isWarmBorderPixel(data[idx], data[idx + 1], data[idx + 2], minR, minG, minDiff);
      if (ok) {
        if (!inRun) {
          inRun = true;
          runStart = x;
        }
        gap = 0;
      } else if (inRun) {
        gap++;
        if (gap > 4) {
          const runEnd = x - gap;
          const len = runEnd - runStart;
          if (len >= minW && len <= maxW) {
            rawSegs.push({ y, x0: runStart, x1: runEnd });
          }
          inRun = false;
          gap = 0;
        }
      }
    }
    if (inRun) {
      const runEnd = width - xMargin - 1 - gap;
      const len = runEnd - runStart;
      if (len >= minW && len <= maxW) {
        rawSegs.push({ y, x0: runStart, x1: runEnd });
      }
    }
  }

  // Merge vertically adjacent 2-3px thick horizontal borders into clean single edges
  const mergedSegs: HSeg[] = [];
  for (const s of rawSegs) {
    const existing = mergedSegs.find(
      (m) =>
        Math.abs(m.y - s.y) <= 4 &&
        Math.abs(m.x0 - s.x0) <= 18 &&
        Math.abs(m.x1 - s.x1) <= 18
    );
    if (existing) {
      existing.x0 = Math.min(existing.x0, s.x0);
      existing.x1 = Math.max(existing.x1, s.x1);
    } else {
      mergedSegs.push({ ...s });
    }
  }

  mergedSegs.sort((a, b) => a.y - b.y || a.x0 - b.x0);

  // Verify vertical border edge continuity along xNear from y0+pad to y1-pad
  const hasVerticalBorder = (xApprox: number, y0: number, y1: number): boolean => {
    const padY = Math.min(18, Math.max(8, Math.round((y1 - y0) * 0.14)));
    const ys = y0 + padY;
    const ye = y1 - padY;
    if (ye <= ys) return false;

    let bestRatio = 0;
    const xFrom = Math.max(2, xApprox - 14);
    const xTo = Math.min(width - 3, xApprox + 14);
    for (let x = xFrom; x <= xTo; x++) {
      let hits = 0;
      let total = 0;
      for (let y = ys; y <= ye; y += 2) {
        total++;
        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        if (
          isWarmBorderPixel(r, g, b, minR, minG, minDiff) ||
          isBrightGoldPixel(r, g, b)
        ) {
          hits++;
        }
      }
      if (total > 0) {
        const ratio = hits / total;
        if (ratio > bestRatio) bestRatio = ratio;
        if (bestRatio >= 0.72) return true;
      }
    }
    return bestRatio >= 0.52;
  };

  // Find exact vertical edge x coordinate near xApprox
  const refineVerticalEdge = (
    xApprox: number,
    y0: number,
    y1: number,
    side: 'left' | 'right'
  ): number => {
    const padY = Math.min(18, Math.max(8, Math.round((y1 - y0) * 0.14)));
    const ys = y0 + padY;
    const ye = y1 - padY;
    const xFrom = Math.max(2, xApprox - 16);
    const xTo = Math.min(width - 3, xApprox + 16);
    let bestX = xApprox;
    let bestHits = -1;
    for (let x = xFrom; x <= xTo; x++) {
      let hits = 0;
      for (let y = ys; y <= ye; y += 2) {
        const idx = (y * width + x) * 4;
        if (isWarmBorderPixel(data[idx], data[idx + 1], data[idx + 2], minR, minG, minDiff)) {
          hits++;
        }
      }
      if (
        hits > bestHits ||
        (hits === bestHits && (side === 'left' ? x < bestX : x > bestX))
      ) {
        bestHits = hits;
        bestX = x;
      }
    }
    return bestX;
  };

  const boxes: BoxRect[] = [];
  const usedBottom = new Set<number>();

  for (let i = 0; i < mergedSegs.length; i++) {
    if (usedBottom.has(i)) continue;
    const top = mergedSegs[i];
    const insideExisting = boxes.some(
      (b) =>
        top.y > b.y0 + 6 &&
        top.y < b.y1 - 6 &&
        top.x0 >= b.x0 - 20 &&
        top.x1 <= b.x1 + 20
    );
    if (insideExisting) continue;

    for (let j = i + 1; j < mergedSegs.length; j++) {
      if (usedBottom.has(j)) continue;
      const bot = mergedSegs[j];
      const h = bot.y - top.y;
      if (h < minH) continue;
      if (h > maxH) break;
      if (Math.abs(top.x0 - bot.x0) > 20 || Math.abs(top.x1 - bot.x1) > 20) continue;

      const x0Approx = Math.min(top.x0, bot.x0);
      const x1Approx = Math.max(top.x1, bot.x1);
      if (
        hasVerticalBorder(x0Approx, top.y, bot.y) &&
        hasVerticalBorder(x1Approx, top.y, bot.y)
      ) {
        const rx0 = refineVerticalEdge(x0Approx, top.y, bot.y, 'left');
        const rx1 = refineVerticalEdge(x1Approx, top.y, bot.y, 'right');
        boxes.push({
          x0: rx0,
          y0: top.y,
          x1: rx1,
          y1: bot.y,
          w: rx1 - rx0,
          h,
        });
        usedBottom.add(j);
        break;
      }
    }
  }

  // Deduplicate any substantially overlapping boxes
  const deduped: BoxRect[] = [];
  for (const b of boxes) {
    const dup = deduped.some((d) => {
      const ix0 = Math.max(b.x0, d.x0);
      const iy0 = Math.max(b.y0, d.y0);
      const ix1 = Math.min(b.x1, d.x1);
      const iy1 = Math.min(b.y1, d.y1);
      if (ix1 <= ix0 || iy1 <= iy0) return false;
      const inter = (ix1 - ix0) * (iy1 - iy0);
      const minArea = Math.min(b.w * b.h, d.w * d.h);
      return inter / Math.max(1, minArea) > 0.5;
    });
    if (!dup) deduped.push(b);
  }

  return deduped;
}

/**
 * Extracts a rectangular crop from the dark-mode RGB source, strips the dim watermark (<= 36),
 * adaptively stretches foreground brightness (preserving dim BYE text as crisp black-on-white),
 * optionally de-shears italic text into upright text, and upscales for high-accuracy Tesseract OCR.
 */
function cropDarkTextToWhite(
  srcData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  opts?: {
    scale?: number;
    pad?: number;
    deShear?: number;
    noiseFloor?: number;
    upperRatio?: number;
    suppressGoldBar?: boolean;
    tightBounds?: boolean;
    stripLeadingSign?: boolean;
  }
): { canvas: HTMLCanvasElement; inkPixels: number; maxBrightness: number } {
  let sx0 = Math.max(0, Math.floor(x0));
  let sy0 = Math.max(0, Math.floor(y0));
  let sx1 = Math.min(srcW, Math.ceil(x1));
  let sy1 = Math.min(srcH, Math.ceil(y1));

  const noiseFloor = opts?.noiseFloor ?? 38;
  const scale = opts?.scale ?? 2.5;
  const pad = opts?.pad ?? 12;
  const deShear = opts?.deShear ?? 0;

  // Pass 1: Measure peak brightness inside the crop so dim text (like loser names or BYE) stretches cleanly
  let maxBrightness = 0;
  for (let y = sy0; y < sy1; y++) {
    const rowOff = y * srcW;
    for (let x = sx0; x < sx1; x++) {
      const i = (rowOff + x) * 4;
      const m = Math.max(srcData[i], srcData[i + 1], srcData[i + 2]);
      if (m > maxBrightness) maxBrightness = m;
    }
  }

  // Optional tight bounding box around foreground ink (and optional stripping of leading +/- glyph)
  if (opts?.tightBounds && maxBrightness > noiseFloor + 10) {
    const inkThr = Math.max(noiseFloor + 12, Math.round(maxBrightness * 0.34));
    const colHasInk: boolean[] = [];
    for (let x = sx0; x < sx1; x++) {
      let has = false;
      for (let y = sy0; y < sy1; y++) {
        const i = (y * srcW + x) * 4;
        if (Math.max(srcData[i], srcData[i + 1], srcData[i + 2]) >= inkThr) {
          has = true;
          break;
        }
      }
      colHasInk.push(has);
    }

    const xRuns: [number, number][] = [];
    let inRun = false;
    let runStart = 0;
    for (let k = 0; k < colHasInk.length; k++) {
      if (colHasInk[k] && !inRun) {
        inRun = true;
        runStart = k;
      } else if (!colHasInk[k] && inRun) {
        inRun = false;
        xRuns.push([sx0 + runStart, sx0 + k - 1]);
      }
    }
    if (inRun) {
      xRuns.push([sx0 + runStart, sx0 + colHasInk.length - 1]);
    }

    if (xRuns.length > 0) {
      let startIdx = 0;
      // When RGB color already tells us the GD sign (+ or -), strip the leftmost +/- glyph run
      if (opts.stripLeadingSign && xRuns.length >= 2) {
        startIdx = 1;
      }
      const tightX0 = Math.max(sx0, xRuns[startIdx][0] - 3);
      const tightX1 = Math.min(sx1, xRuns[xRuns.length - 1][1] + 4);
      let minY = sy1;
      let maxY = sy0;
      for (let y = sy0; y < sy1; y++) {
        const rowOff = y * srcW;
        for (let x = tightX0; x < tightX1; x++) {
          const i = (rowOff + x) * 4;
          if (Math.max(srcData[i], srcData[i + 1], srcData[i + 2]) >= inkThr) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxY >= minY) {
        sx0 = tightX0;
        sx1 = tightX1;
        sy0 = Math.max(sy0, minY - 4);
        sy1 = Math.min(sy1, maxY + 5);
      }
    }
  }

  const sw = Math.max(1, sx1 - sx0);
  const sh = Math.max(1, sy1 - sy0);

  // Proportional upper bound preserves anti-aliased inner counters (like lowercase "g" in "Egg")
  // instead of clamping bright white halos to pure black blobs.
  const upperBound =
    opts?.upperRatio !== undefined
      ? Math.max(noiseFloor + 24, Math.round(maxBrightness * opts.upperRatio))
      : maxBrightness > 0 && maxBrightness < 135
      ? Math.max(noiseFloor + 26, Math.round(maxBrightness * 0.9))
      : 165;
  const denom = Math.max(20, upperBound - noiseFloor);

  // Build clean 1x black-on-white image
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = sw;
  rawCanvas.height = sh;
  const rawCtx = rawCanvas.getContext('2d')!;
  const outImg = rawCtx.createImageData(sw, sh);
  const out = outImg.data;
  let inkPixels = 0;

  for (let ly = 0; ly < sh; ly++) {
    const srcRowOff = (sy0 + ly) * srcW;
    const dstRowOff = ly * sw;
    for (let lx = 0; lx < sw; lx++) {
      const si = (srcRowOff + sx0 + lx) * 4;
      const r = srcData[si];
      const g = srcData[si + 1];
      const b = srcData[si + 2];
      let m = Math.max(r, g, b);
      if (opts?.suppressGoldBar && lx < 10 && isBrightGoldPixel(r, g, b)) {
        m = 0;
      }
      const v =
        m <= noiseFloor
          ? 255
          : Math.round(255 - Math.max(0, Math.min(255, ((m - noiseFloor) * 255) / denom)));
      if (v < 185) inkPixels++;
      const di = (dstRowOff + lx) * 4;
      out[di] = v;
      out[di + 1] = v;
      out[di + 2] = v;
      out[di + 3] = 255;
    }
  }
  rawCtx.putImageData(outImg, 0, 0);

  // Upscale & optionally apply horizontal de-shear for italic display numerals/headings
  const extraShearW = Math.ceil(Math.abs(deShear) * sh * scale);
  const outW = Math.max(1, Math.round((sw + pad * 2) * scale) + extraShearW);
  const outH = Math.max(1, Math.round((sh + pad * 2) * scale));
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d')!;
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.fillStyle = '#ffffff';
  outCtx.fillRect(0, 0, outW, outH);

  outCtx.save();
  if (deShear !== 0) {
    // Positive deShear shifts lower y rightward, straightening right-leaning italic glyphs
    const shiftX = deShear > 0 ? 0 : extraShearW;
    outCtx.setTransform(1, 0, deShear, 1, shiftX, 0);
  }
  outCtx.drawImage(
    rawCanvas,
    0,
    0,
    sw,
    sh,
    Math.round(pad * scale),
    Math.round(pad * scale),
    Math.round(sw * scale),
    Math.round(sh * scale)
  );
  outCtx.restore();

  return { canvas: outCanvas, inkPixels, maxBrightness };
}

function countBrightGoldInRect(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): number {
  const sx0 = Math.max(0, Math.floor(x0));
  const sy0 = Math.max(0, Math.floor(y0));
  const sx1 = Math.min(width, Math.ceil(x1));
  const sy1 = Math.min(height, Math.ceil(y1));
  let hits = 0;
  for (let y = sy0; y < sy1; y++) {
    const rowOff = y * width;
    for (let x = sx0; x < sx1; x++) {
      const i = (rowOff + x) * 4;
      if (isBrightGoldPixel(data[i], data[i + 1], data[i + 2])) {
        hits++;
      }
    }
  }
  return hits;
}

function detectGdColorSignInRect(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): '+' | '-' | null {
  const sx0 = Math.max(0, Math.floor(x0));
  const sy0 = Math.max(0, Math.floor(y0));
  const sx1 = Math.min(width, Math.ceil(x1));
  const sy1 = Math.min(height, Math.ceil(y1));

  let greenPx = 0;
  let redPx = 0;
  for (let y = sy0; y < sy1; y++) {
    const rowOff = y * width;
    for (let x = sx0; x < sx1; x++) {
      const i = (rowOff + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (Math.max(r, g, b) < 95) continue;
      if (g > r + 22 && g > b + 12) greenPx++;
      else if (r > g + 22 && r > b + 12) redPx++;
    }
  }
  if (greenPx >= 8 && greenPx > redPx * 1.6) return '+';
  if (redPx >= 8 && redPx > greenPx * 1.6) return '-';
  return null;
}

function cleanCupClubText(raw: string): string {
  return raw
    .replace(/[’`]/g, "'")
    .replace(/[|[\]{}]/g, '')
    .replace(/^[^A-Za-z0-9]+/, '')
    .replace(/[^A-Za-z0-9\s'&+().-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function smallEditDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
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

function resolveClubName(raw: string, knownClubs: string[]): string {
  const cleaned = cleanCupClubText(raw);
  if (!cleaned || cleaned === 'BYE') return cleaned;
  // Preserve explicit reserve/suffix clubs like "BENNINGTON FC 2" if not exact match in roster
  const m = matchClubName(cleaned, knownClubs);
  if (m.status === 'exact' && m.suggestedClub) return m.suggestedClub;
  if (m.suggestedClub && m.status !== 'new') {
    // Do not collapse "BENNINGTON FC 2" into "BENNINGTON FC"
    const rawNumSuffix = cleaned.match(/\s(\d+)$/)?.[1];
    const sugNumSuffix = m.suggestedClub.trim().toUpperCase().match(/\s(\d+)$/)?.[1];
    if (rawNumSuffix && rawNumSuffix !== sugNumSuffix) {
      return cleaned;
    }
    return m.suggestedClub;
  }

  // Short-club recovery (e.g. "EGG", "YAY"): handle OCR lookalikes like "E99", "EQG", "FGG", "EG", "99"
  const compact = cleaned.replace(/[^A-Z0-9]/g, '');
  if (compact.length >= 2 && compact.length <= 4) {
    const deDigit = compact
      .replace(/9/g, 'G')
      .replace(/6/g, 'G')
      .replace(/0/g, 'O')
      .replace(/1/g, 'I')
      .replace(/5/g, 'S');
    const shortKnown = knownClubs.filter((c) => {
      const nc = c.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      return nc.length >= 2 && nc.length <= 4;
    });
    const exactDeDigit = shortKnown.find(
      (c) => c.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') === deDigit
    );
    if (exactDeDigit) return exactDeDigit;

    const nearMatches = shortKnown.filter((c) => {
      const nc = c.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      return smallEditDistance(deDigit, nc) <= 1;
    });
    if (nearMatches.length === 1) return nearMatches[0];
  }

  return cleaned;
}

/**
 * Multi-scale club name OCR reader designed to never drop short descender-heavy names
 * like "Egg" (which Tesseract v5 can otherwise return blank when upscaled too far or
 * over-saturated with a low brightness clamp).
 */
async function recognizeClubNameCell(
  worker: Worker,
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  knownClubs: string[],
  noiseFloor = 36
): Promise<{ clubRaw: string; inkPixels: number; maxBrightness: number }> {
  const isKnownExactOrFuzzy = (raw: string): boolean => {
    if (!raw || raw === 'BYE') return true;
    const resolved = resolveClubName(raw, knownClubs);
    return knownClubs.some((c) => c.trim().toUpperCase() === resolved.trim().toUpperCase());
  };

  // Pass 1: Standard clean proportional stretch at 2.0x (keeps bold "g" counters crisp)
  const crop1 = cropDarkTextToWhite(data, width, height, x0, y0, x1, y1, {
    scale: 2.0,
    pad: 14,
    noiseFloor,
    upperRatio: 0.92,
  });

  if (crop1.inkPixels < 10) {
    return { clubRaw: '', inkPixels: crop1.inkPixels, maxBrightness: crop1.maxBrightness };
  }

  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_LINE,
    tessedit_char_whitelist: '',
  });
  const r1 = await worker.recognize(crop1.canvas, {}, { text: true });
  let bestRaw = cleanCupClubText(r1.data.text);

  if (bestRaw.length >= 4 && isKnownExactOrFuzzy(bestRaw)) {
    return { clubRaw: bestRaw, inkPixels: crop1.inkPixels, maxBrightness: crop1.maxBrightness };
  }
  if (bestRaw === 'BYE' || (bestRaw.length >= 2 && isKnownExactOrFuzzy(bestRaw))) {
    return { clubRaw: bestRaw, inkPixels: crop1.inkPixels, maxBrightness: crop1.maxBrightness };
  }

  // Pass 2 & 3: If blank, very short, or unmatched, retry at lower scale (1.25x) and higher scale (2.5x)
  // because Tesseract v5's line-height estimator behaves very differently on short words like "Egg".
  const retries = [
    { scale: 1.25, pad: 16, upperRatio: 0.94 },
    { scale: 2.5, pad: 12, upperRatio: 0.88 },
  ];

  for (const cfg of retries) {
    const retryCrop = cropDarkTextToWhite(data, width, height, x0, y0, x1, y1, {
      scale: cfg.scale,
      pad: cfg.pad,
      noiseFloor,
      upperRatio: cfg.upperRatio,
    });
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
      tessedit_char_whitelist: '',
    });
    const rr = await worker.recognize(retryCrop.canvas, {}, { text: true });
    const cand = cleanCupClubText(rr.data.text);
    if (!cand) continue;

    if (cand === 'BYE' || isKnownExactOrFuzzy(cand)) {
      return { clubRaw: cand, inkPixels: crop1.inkPixels, maxBrightness: crop1.maxBrightness };
    }
    if (!bestRaw || cand.length > bestRaw.length) {
      bestRaw = cand;
    }
  }

  return { clubRaw: bestRaw, inkPixels: crop1.inkPixels, maxBrightness: crop1.maxBrightness };
}

/**
 * Bidirectional multi-pass bracket tree healer:
 * - If a club (e.g. "EGG") appears in Round r+1 and was missed or garbled in its feeder match
 *   in Round r, automatically back-fills the feeder match (and winner side if missing).
 * - If a feeder match has a clean known winner and Round r+1's slot is blank or garbled,
 *   automatically propagates forward.
 */
export function healCupBracketRounds(rounds: CupBracketRound[], knownClubs: string[]): void {
  const isExactKnown = (name: string) => {
    const u = name.trim().toUpperCase();
    return Boolean(u) && knownClubs.some((c) => c.trim().toUpperCase() === u);
  };
  const isValidClub = (name: string) => {
    const u = name.trim().toUpperCase();
    return Boolean(u) && u !== 'BYE';
  };

  const healPair = (prevMatch: CupBracketMatch, target: CupBracketMatch, slotKey: 'homeClub' | 'awayClub') => {
    const nextName = target[slotKey].trim();
    const nextValid = isValidClub(nextName);

    // Case A: Feeder match has no winnerSide yet, but next round tells us who advanced!
    if (!prevMatch.winnerSide && nextValid) {
      const h = prevMatch.homeClub.trim();
      const a = prevMatch.awayClub.trim();
      if (h.toUpperCase() === nextName.toUpperCase()) {
        prevMatch.winnerSide = 'home';
      } else if (a.toUpperCase() === nextName.toUpperCase()) {
        prevMatch.winnerSide = 'away';
      } else if (!isValidClub(h) && h !== 'BYE' && isValidClub(a) && a.toUpperCase() !== nextName.toUpperCase()) {
        prevMatch.homeClub = nextName;
        prevMatch.winnerSide = 'home';
      } else if (!isValidClub(a) && a !== 'BYE' && isValidClub(h) && h.toUpperCase() !== nextName.toUpperCase()) {
        prevMatch.awayClub = nextName;
        prevMatch.winnerSide = 'away';
      } else if (!isExactKnown(h) && h !== 'BYE' && isExactKnown(a) && a.toUpperCase() !== nextName.toUpperCase()) {
        prevMatch.homeClub = nextName;
        prevMatch.winnerSide = 'home';
      } else if (!isExactKnown(a) && a !== 'BYE' && isExactKnown(h) && h.toUpperCase() !== nextName.toUpperCase()) {
        prevMatch.awayClub = nextName;
        prevMatch.winnerSide = 'away';
      }
    }

    if (!prevMatch.winnerSide) return;
    const prevWinnerKey: 'homeClub' | 'awayClub' = prevMatch.winnerSide === 'home' ? 'homeClub' : 'awayClub';
    const prevName = prevMatch[prevWinnerKey].trim();
    const prevValid = isValidClub(prevName);

    if (prevValid && nextValid && prevName.toUpperCase() === nextName.toUpperCase()) return;

    // Case B: Feeder winner slot is blank (missed by OCR), next round has the club -> auto-fill backwards!
    if (!prevValid && nextValid) {
      prevMatch[prevWinnerKey] = nextName;
      // Clear false BYE flag if both sides now have clubs
      if (prevMatch.isBye && prevMatch.homeClub !== 'BYE' && prevMatch.awayClub !== 'BYE') {
        prevMatch.isBye = false;
        if (prevMatch.decidedBy === 'BYE') prevMatch.decidedBy = 'REG';
      }
      return;
    }

    // Case C: Next round slot is blank (missed by OCR), feeder has the winner -> auto-fill forwards!
    if (prevValid && !nextValid) {
      target[slotKey] = prevName;
      return;
    }

    // Case D: Both non-empty but disagree -> prefer exact archive club, or non-garbage/longer clean variant
    if (prevValid && nextValid) {
      const prevExact = isExactKnown(prevName);
      const nextExact = isExactKnown(nextName);
      if (prevExact && !nextExact) {
        target[slotKey] = prevName;
      } else if (nextExact && !prevExact) {
        prevMatch[prevWinnerKey] = nextName;
      } else if (prevName.length >= 2 && nextName.length >= 2) {
        const m = matchClubName(prevName, [nextName]);
        if (m.status !== 'new') {
          const best = prevName.length >= nextName.length ? prevName : nextName;
          prevMatch[prevWinnerKey] = best;
          target[slotKey] = best;
        }
      }
    }
  };

  // Run 2 full bidirectional sweeps (backwards from Final -> R32, then forwards R32 -> Final)
  // so multi-round missing names cascade cleanly all the way across the bracket tree.
  for (let pass = 0; pass < 2; pass++) {
    for (let r = rounds.length - 2; r >= 0; r--) {
      const cur = rounds[r].matches;
      const nxt = rounds[r + 1].matches;
      if (cur.length !== nxt.length * 2) continue;
      for (let k = 0; k < nxt.length; k++) {
        healPair(cur[k * 2], nxt[k], 'homeClub');
        healPair(cur[k * 2 + 1], nxt[k], 'awayClub');
      }
    }
    for (let r = 0; r < rounds.length - 1; r++) {
      const cur = rounds[r].matches;
      const nxt = rounds[r + 1].matches;
      if (cur.length !== nxt.length * 2) continue;
      for (let k = 0; k < nxt.length; k++) {
        healPair(cur[k * 2], nxt[k], 'homeClub');
        healPair(cur[k * 2 + 1], nxt[k], 'awayClub');
      }
    }
  }
}

function inferRoundCodes(columnCount: number, matchCounts: number[], headers: string[]): { code: CupRoundCode; label: string }[] {
  const headerToCode = (h: string): CupRoundCode | null => {
    const u = h.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (/FINAL$/.test(u) && !/SEMI|QUARTER/.test(u)) return 'F';
    if (/SEMI/.test(u)) return 'SF';
    if (/QUARTER/.test(u)) return 'QF';
    if (/ROUND.*16|R16|LAST16/.test(u)) return 'R16';
    if (/ROUND.*32|R32|LAST32/.test(u)) return 'R32';
    if (/PRELIM|QUAL|PLAYIN/.test(u)) return 'PRELIM';
    return null;
  };

  const defaultLabels: Record<CupRoundCode, string> = {
    PRELIM: 'PRELIMINARY',
    R32: 'ROUND OF 32',
    R16: 'ROUND OF 16',
    QF: 'QUARTER-FINALS',
    SF: 'SEMI-FINALS',
    F: 'FINAL',
  };

  // Standard reverse order from Final back to Prelim
  const chain: CupRoundCode[] = ['F', 'SF', 'QF', 'R16', 'R32', 'PRELIM'];
  const out: { code: CupRoundCode; label: string }[] = [];

  for (let i = 0; i < columnCount; i++) {
    const fromHeader = headerToCode(headers[i] || '');
    const fromRightIdx = columnCount - 1 - i;
    // Also check match count if rightmost column has 1 match -> F
    let inferred: CupRoundCode;
    if (fromHeader) {
      inferred = fromHeader;
    } else if (matchCounts[columnCount - 1] === 1 && fromRightIdx < chain.length) {
      inferred = chain[fromRightIdx];
    } else {
      const cnt = matchCounts[i];
      if (cnt === 1) inferred = 'F';
      else if (cnt === 2) inferred = 'SF';
      else if (cnt <= 4) inferred = 'QF';
      else if (cnt <= 8) inferred = 'R16';
      else if (cnt <= 16) inferred = 'R32';
      else inferred = 'PRELIM';
    }
    out.push({ code: inferred, label: defaultLabels[inferred] });
  }
  return out;
}

function parseLegSummary(raw: string): {
  legSummary: string;
  legs: [number, number][];
  decidedBy: CupDecisionType;
  penScore?: string;
} {
  const norm = raw
    .toUpperCase()
    .replace(/[–—]/g, '-')
    .replace(/[•·.,;:|]+/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();

  const hasPens = /\bPENS?\b|\bPK\b|\bPENALT/i.test(norm);
  const hasAet = /\bAET\b|\bET\b|\bEXTRA\b/i.test(norm);

  // Extract pen score if written like "PENS 4-5", "PENS (5-4)", or "(4-3 PENS)"
  let penScore: string | undefined;
  const penParenMatch = norm.match(/\(\s*(\d{1,2})\s*-\s*(\d{1,2})\s*(?:PENS?|PK)?\s*\)/i);
  if (penParenMatch) {
    penScore = `${penParenMatch[1]}-${penParenMatch[2]}`;
  } else if (hasPens) {
    const penTrailMatch = norm.match(/(?:PENS?|PK)\s*[:(]?\s*(\d{1,2})\s*-\s*(\d{1,2})/i);
    if (penTrailMatch) {
      penScore = `${penTrailMatch[1]}-${penTrailMatch[2]}`;
    }
  }

  // Remove explicit penalty shootout token BEFORE extracting leg score pairs
  const withoutPenScore = norm
    .replace(/\(\s*\d{1,2}\s*-\s*\d{1,2}\s*(?:PENS?|PK)?\s*\)/gi, '')
    .replace(/(?:PENS?|PK)\s*[:(]?\s*\d{1,2}\s*-\s*\d{1,2}\)?/gi, '');
  const pairMatches = Array.from(withoutPenScore.matchAll(/(\d{1,2})\s*-\s*(\d{1,2})/g));
  const legs: [number, number][] = pairMatches
    .slice(0, 2)
    .map((m) => [parseInt(m[1], 10), parseInt(m[2], 10)]);

  const parts: string[] = legs.map(([a, b]) => `${a}-${b}`);
  if (hasPens) {
    parts.push(penScore ? `PENS ${penScore}` : 'PENS');
  } else if (hasAet) {
    parts.push('AET');
  }

  const decidedBy: CupDecisionType = hasPens ? 'PENS' : hasAet ? 'AET' : 'REG';
  return {
    legSummary: parts.join(' · '),
    legs,
    decidedBy,
    penScore,
  };
}

/**
 * Parses stylized italic display score glyphs where wide italic "0" is frequently
 * recognized by Tesseract as "O" and slanted "1" as "I" or "l".
 */
function parseSingleDigitScore(raw: string): string {
  const mapped = raw
    .trim()
    .replace(/[OoQD]/g, '0')
    .replace(/[Il|!]/g, '1')
    .replace(/[^0-9]/g, '');
  if (!mapped) return '';
  return mapped.slice(0, 2);
}

function parseRomanNumeral(roman: string): number | null {
  const s = roman.trim().toUpperCase();
  if (!/^[IVXLC]+$/.test(s)) return null;
  const vals: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = vals[s[i]] || 0;
    const next = vals[s[i + 1]] || 0;
    total += cur < next ? -cur : cur;
  }
  return total >= 1 && total <= 100 ? total : null;
}

function parseTitleSeason(titleText: string): { title: string; season: number | null } {
  const cleanLines = titleText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 3);
  const title = cleanLines.join(' · ').toUpperCase();

  const arabicMatch = title.match(/(?:HEIST|CUP|SEASON|S)\s*#?(\d{1,2})\b/i);
  if (arabicMatch) {
    const n = parseInt(arabicMatch[1], 10);
    if (n >= 1 && n <= 100) return { title, season: n };
  }

  // Support Roman numerals such as "THE SPRUNK CUP V", "HEIST IV", "CUP XII"
  const romanMatch = title.match(/(?:HEIST|CUP|SEASON)\s+([IVXLC]{1,6})\b/i);
  if (romanMatch) {
    const n = parseRomanNumeral(romanMatch[1]);
    if (n) return { title, season: n };
  }

  return { title, season: null };
}

/**
 * Mega-accurate client-side geometric OCR for dark-and-gold Knockout Brackets
 * (Leonida State Heist 2-legged knockouts & Sprunk Cup single-legged knockouts with BYEs).
 */
export async function scanCupBracketWithOcr(
  file: File,
  competition: CupCompetitionId,
  knownClubs: string[],
  onProgress?: (msg: string) => void
): Promise<ScannedBracketResult> {
  const t0 = performance.now();
  onProgress?.('Analyzing bracket card geometry...');

  const { data, width, height } = await loadRgbCanvas(file, 3400);
  const worker = await getCupOcrWorker(onProgress);

  // 1. Detect all gold-bordered match cards automatically
  // Use min(width, height) for minH/maxH so tall R32/R64 brackets (e.g. 2760x2892) never miss short cards
  const minDim = Math.min(width, height);
  let boxes = detectGoldBorderBoxes(data, width, height, {
    minW: Math.round(width * 0.09),
    maxW: Math.round(width * 0.36),
    minH: Math.round(minDim * 0.022),
    maxH: Math.round(minDim * 0.16),
    minR: 58,
    minG: 46,
    minDiff: 18,
    yStartRatio: 0.04,
    yEndRatio: 0.99,
  });

  // Relax border threshold slightly if graphic uses softer gold borders
  if (boxes.length === 0) {
    boxes = detectGoldBorderBoxes(data, width, height, {
      minW: Math.round(width * 0.085),
      maxW: Math.round(width * 0.38),
      minH: Math.round(minDim * 0.02),
      maxH: Math.round(minDim * 0.18),
      minR: 40,
      minG: 32,
      minDiff: 12,
      yStartRatio: 0.035,
      yEndRatio: 0.99,
    });
  }

  if (boxes.length === 0) {
    throw new Error(
      'No bracket match cards detected. Make sure the image shows the full dark-and-gold knockout bracket.'
    );
  }

  // 2. Cluster cards left-to-right into round columns by x0
  boxes.sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0);
  const columns: BoxRect[][] = [];
  for (const box of boxes) {
    const col = columns.find((c) => Math.abs(c[0].x0 - box.x0) <= Math.max(35, box.w * 0.25));
    if (col) col.push(box);
    else columns.push([box]);
  }
  columns.sort((a, b) => a[0].x0 - b[0].x0);
  columns.forEach((col) => col.sort((a, b) => a.y0 - b.y0));

  // 3. Read top title bar (de-sheared because title is italic gold)
  onProgress?.('Reading tournament title & round headers...');
  const firstCardY0 = Math.min(...columns.map((c) => c[0].y0));
  const titleBottom = Math.max(80, Math.min(Math.round(height * 0.11), firstCardY0 - 45));
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    tessedit_char_whitelist: '',
  });
  const titleCrop = cropDarkTextToWhite(
    data,
    width,
    height,
    width * 0.02,
    height * 0.01,
    width * 0.78,
    titleBottom,
    {
      scale: 1.8,
      pad: 12,
      deShear: 0.2,
      noiseFloor: 42,
    }
  );
  const titleRes = await worker.recognize(titleCrop.canvas, {}, { text: true });
  const { title: detectedTitle, season: detectedSeason } = parseTitleSeason(titleRes.data.text);

  // Read column headers directly above the topmost cards
  const colHeaders: string[] = [];
  const headerY0 = Math.max(titleBottom - 6, firstCardY0 - 95);
  const headerY1 = Math.max(headerY0 + 24, firstCardY0 - 8);
  for (const col of columns) {
    const cx0 = Math.max(0, col[0].x0 - 10);
    const cx1 = Math.min(width, col[0].x1 + 10);
    const hCrop = cropDarkTextToWhite(data, width, height, cx0, headerY0, cx1, headerY1, {
      scale: 2.2,
      pad: 10,
      noiseFloor: 42,
    });
    if (hCrop.inkPixels > 12) {
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: '',
      });
      const hr = await worker.recognize(hCrop.canvas, {}, { text: true });
      colHeaders.push(hr.data.text.trim());
    } else {
      colHeaders.push('');
    }
  }

  const roundMeta = inferRoundCodes(
    columns.length,
    columns.map((c) => c.length),
    colHeaders
  );

  // 4. Scan every match card in every round
  const rounds: CupBracketRound[] = [];
  const warnings: string[] = [];
  const totalCards = boxes.length;
  let scannedCards = 0;

  for (let colIdx = 0; colIdx < columns.length; colIdx++) {
    const col = columns[colIdx];
    const meta = roundMeta[colIdx];
    const matches: CupBracketMatch[] = [];

    for (let mIdx = 0; mIdx < col.length; mIdx++) {
      scannedCards++;
      onProgress?.(`Scanning ${meta.label} (${scannedCards}/${totalCards} ties)...`);
      const box = col[mIdx];
      const yMid = Math.round((box.y0 + box.y1) / 2);

      // Deterministic pixel-color winner detection via bright gold left bar
      const barW = Math.max(12, Math.round(box.w * 0.036));
      const topGold = countBrightGoldInRect(
        data,
        width,
        height,
        box.x0 - 6,
        box.y0 + 7,
        box.x0 + barW,
        yMid - 6
      );
      const botGold = countBrightGoldInRect(
        data,
        width,
        height,
        box.x0 - 6,
        yMid + 6,
        box.x0 + barW,
        box.y1 - 7
      );

      let winnerSide: 'home' | 'away' | null = null;
      if (topGold >= 14 && topGold > botGold * 2.2) winnerSide = 'home';
      else if (botGold >= 14 && botGold > topGold * 2.2) winnerSide = 'away';

      // Split each half into Club Name (left ~82%) and Italic Score (right ~18%)
      const nameX0 = box.x0 + Math.max(14, Math.round(box.w * 0.045));
      const scoreSplitX = box.x0 + Math.round(box.w * 0.82);
      const scoreX1 = box.x1 - 4;

      const readHalf = async (hy0: number, hy1: number) => {
        // Club Name (multi-scale proportional reader so short names like "Egg" are never dropped)
        const nameRes = await recognizeClubNameCell(
          worker,
          data,
          width,
          height,
          nameX0,
          hy0 + 5,
          scoreSplitX,
          hy1 - 5,
          knownClubs,
          36
        );
        const clubRaw = nameRes.clubRaw;

        // Italic Score (de-sheared + allow O/o/I/l mapping so wide italic "0" never returns blank)
        const scoreCrop = cropDarkTextToWhite(
          data,
          width,
          height,
          scoreSplitX,
          hy0 + 5,
          scoreX1,
          hy1 - 5,
          { scale: 3.0, pad: 14, deShear: 0.24, noiseFloor: 42 }
        );
        let scoreStr = '';
        if (scoreCrop.inkPixels >= 14) {
          await worker.setParameters({
            tessedit_pageseg_mode: PSM.SINGLE_WORD,
            tessedit_char_whitelist: '0123456789OoIl',
          });
          const sr = await worker.recognize(scoreCrop.canvas, {}, { text: true });
          scoreStr = parseSingleDigitScore(sr.data.text);

          if (!scoreStr) {
            await worker.setParameters({
              tessedit_pageseg_mode: PSM.SINGLE_CHAR,
              tessedit_char_whitelist: '0123456789OoIl',
            });
            const srChar = await worker.recognize(scoreCrop.canvas, {}, { text: true });
            scoreStr = parseSingleDigitScore(srChar.data.text);
          }

          // Final fallback without deShear
          if (!scoreStr) {
            const fallbackCrop = cropDarkTextToWhite(
              data,
              width,
              height,
              scoreSplitX,
              hy0 + 5,
              scoreX1,
              hy1 - 5,
              { scale: 3.0, pad: 14, deShear: 0, noiseFloor: 42 }
            );
            await worker.setParameters({
              tessedit_pageseg_mode: PSM.SINGLE_WORD,
              tessedit_char_whitelist: '0123456789OoIl',
            });
            const sr2 = await worker.recognize(fallbackCrop.canvas, {}, { text: true });
            scoreStr = parseSingleDigitScore(sr2.data.text);
          }
        }

        return {
          clubRaw,
          scoreStr,
          scoreInk: scoreCrop.inkPixels,
          nameBrightness: nameRes.maxBrightness,
        };
      };

      const topRes = await readHalf(box.y0, yMid);
      const botRes = await readHalf(yMid, box.y1);

      const isTopBye =
        /^BYE$|^B[YV]E$/i.test(topRes.clubRaw) ||
        (winnerSide === 'away' && topRes.scoreInk < 12 && topRes.nameBrightness < 100 && (!topRes.clubRaw || topRes.clubRaw.length <= 4));
      const isBotBye =
        /^BYE$|^B[YV]E$/i.test(botRes.clubRaw) ||
        (winnerSide === 'home' && botRes.scoreInk < 12 && botRes.nameBrightness < 100 && (!botRes.clubRaw || botRes.clubRaw.length <= 4));
      const isBye = isTopBye || isBotBye;

      let homeClub = isTopBye ? 'BYE' : resolveClubName(topRes.clubRaw, knownClubs);
      let awayClub = isBotBye ? 'BYE' : resolveClubName(botRes.clubRaw, knownClubs);
      let homeScore = isBye ? '' : topRes.scoreStr;
      let awayScore = isBye ? '' : botRes.scoreStr;
      let legSummary: string | undefined;
      let decidedBy: CupDecisionType = isBye ? 'BYE' : 'REG';
      let penScore: string | undefined;

      // Under-card leg score & AET/PENS line (e.g. "1-1 · 4-3 · AET", "AET", "PENS 4-5")
      if (!isBye) {
        const nextCardY0 = mIdx + 1 < col.length ? col[mIdx + 1].y0 - 6 : height - 10;
        const underY0 = box.y1 + 5;
        const underY1 = Math.min(nextCardY0, box.y1 + Math.max(38, Math.round(box.h * 0.42)));
        if (underY1 > underY0 + 10) {
          const underCrop = cropDarkTextToWhite(
            data,
            width,
            height,
            box.x0 - 2,
            underY0,
            box.x1,
            underY1,
            { scale: 2.8, pad: 12, noiseFloor: 42 }
          );
          if (underCrop.inkPixels >= 12) {
            await worker.setParameters({
              tessedit_pageseg_mode: PSM.SINGLE_LINE,
              tessedit_char_whitelist: '',
            });
            const ur = await worker.recognize(underCrop.canvas, {}, { text: true });
            const parsedLeg = parseLegSummary(ur.data.text);
            if (parsedLeg.legSummary) {
              legSummary = parsedLeg.legSummary;
              decidedBy = parsedLeg.decidedBy;
              penScore = parsedLeg.penScore;

              // Cross-verify 2-leg sum against italic aggregate scores on Heist ties (not Final, not PENS)
              if (
                competition === 'ucl' &&
                meta.code !== 'F' &&
                parsedLeg.legs.length === 2 &&
                parsedLeg.decidedBy !== 'PENS'
              ) {
                const sumH = parsedLeg.legs[0][0] + parsedLeg.legs[1][0];
                const sumA = parsedLeg.legs[0][1] + parsedLeg.legs[1][1];
                const legAgreesWinner =
                  !winnerSide ||
                  (winnerSide === 'home' && sumH >= sumA) ||
                  (winnerSide === 'away' && sumA >= sumH);

                if (legAgreesWinner) {
                  const curH = homeScore !== '' ? parseInt(homeScore, 10) : NaN;
                  const curA = awayScore !== '' ? parseInt(awayScore, 10) : NaN;
                  if (isNaN(curH) || curH !== sumH) {
                    homeScore = String(sumH);
                  }
                  if (isNaN(curA) || curA !== sumA) {
                    awayScore = String(sumA);
                  }
                }
              }
            }
          }
        }
      }

      // Infer winnerSide from scores if gold bar wasn't detected
      if (!winnerSide && !isBye) {
        const hs = parseInt(homeScore, 10);
        const as = parseInt(awayScore, 10);
        if (!isNaN(hs) && !isNaN(as)) {
          if (hs > as) winnerSide = 'home';
          else if (as > hs) winnerSide = 'away';
        }
      }
      if (isBye && !winnerSide) {
        winnerSide = isTopBye ? 'away' : 'home';
      }

      matches.push({
        id: `${meta.code}_${colIdx}_${mIdx}`,
        homeClub,
        awayClub,
        homeScore,
        awayScore,
        isBye,
        winnerSide,
        legSummary,
        decidedBy,
        penScore,
      });
    }

    rounds.push({
      code: meta.code,
      label: meta.label,
      matches,
    });
  }

  // 5. Smart bidirectional cross-round bracket tree healing (auto-fills missed clubs like "Egg"
  // backwards from the next round AND forwards from feeder winners)
  healCupBracketRounds(rounds, knownClubs);

  await worker.setParameters({ tessedit_char_whitelist: '' });

  const validation = validateCupBracket(rounds);
  validation.issues.forEach((iss) => warnings.push(iss.message));

  return {
    detectedTitle,
    detectedSeason,
    rounds,
    warnings,
    elapsedMs: Math.round(performance.now() - t0),
  };
}

/**
 * Mega-accurate client-side geometric OCR for dark-and-gold Group Stage Final Tables
 * (any number of groups A..P, any group size 2..8 teams, deterministic gold qualifier bar,
 * color-verified GD signs, and de-sheared italic PTS numerals).
 */
export async function scanCupGroupsWithOcr(
  file: File,
  knownClubs: string[],
  onProgress?: (msg: string) => void
): Promise<ScannedGroupsResult> {
  const t0 = performance.now();
  onProgress?.('Detecting group stage tables...');

  const { data, width, height } = await loadRgbCanvas(file, 2600);
  const worker = await getCupOcrWorker(onProgress);

  // 1. Detect all gold-bordered group cards
  const groupBoxes = detectGoldBorderBoxes(data, width, height, {
    minW: Math.round(width * 0.26),
    maxW: Math.round(width * 0.92),
    minH: Math.round(height * 0.11),
    maxH: Math.round(height * 0.55),
    minR: 38,
    minG: 30,
    minDiff: 13,
    yStartRatio: 0.08,
    yEndRatio: 0.96,
  });

  if (groupBoxes.length === 0) {
    throw new Error(
      'No group stage table boxes detected. Make sure the image shows the dark-and-gold Group Stage Final Tables graphic.'
    );
  }

  // Sort reading order: top-to-bottom rows, left-to-right within each visual row
  groupBoxes.sort((a, b) => {
    if (Math.abs(a.y0 - b.y0) <= Math.max(40, a.h * 0.25)) {
      return a.x0 - b.x0;
    }
    return a.y0 - b.y0;
  });

  // 2. Read top title bar
  onProgress?.('Reading tournament header...');
  const firstBoxY0 = Math.min(...groupBoxes.map((b) => b.y0));
  const titleCrop = cropDarkTextToWhite(
    data,
    width,
    height,
    width * 0.02,
    height * 0.015,
    width * 0.85,
    Math.max(90, firstBoxY0 - 8),
    { scale: 1.8, pad: 12, deShear: 0.2, noiseFloor: 42 }
  );
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    tessedit_char_whitelist: '',
  });
  const titleRes = await worker.recognize(titleCrop.canvas, {}, { text: true });
  const { title: detectedTitle, season: detectedSeason } = parseTitleSeason(titleRes.data.text);

  // 3. Scan each group box individually
  const groups: CupGroupTable[] = [];
  const warnings: string[] = [];

  for (let gIdx = 0; gIdx < groupBoxes.length; gIdx++) {
    const box = groupBoxes[gIdx];
    const fallbackName = `GROUP ${String.fromCharCode(65 + gIdx)}`;
    onProgress?.(`Scanning ${fallbackName} (${gIdx + 1}/${groupBoxes.length})...`);

    // Locate header horizontal divider line inside the top 36% of the group box
    let headerDivY = box.y0 + Math.round(box.h * 0.22);
    const searchY0 = box.y0 + Math.max(30, Math.round(box.h * 0.14));
    const searchY1 = box.y0 + Math.round(box.h * 0.36);
    let bestLineHits = 0;
    for (let y = searchY0; y <= searchY1; y++) {
      let hits = 0;
      const rowOff = y * width;
      for (let x = box.x0 + 24; x < box.x1 - 24; x += 2) {
        const idx = (rowOff + x) * 4;
        if (isWarmBorderPixel(data[idx], data[idx + 1], data[idx + 2], 42, 34, 14)) {
          hits++;
        }
      }
      if (hits > bestLineHits && hits > (box.w - 48) * 0.32) {
        bestLineHits = hits;
        headerDivY = y;
      }
    }

    // Read Group Title (left side of header band, de-sheared italic gold)
    const gTitleCrop = cropDarkTextToWhite(
      data,
      width,
      height,
      box.x0 + 12,
      box.y0 + 8,
      box.x0 + Math.round(box.w * 0.56),
      headerDivY - 4,
      { scale: 2.2, pad: 10, deShear: 0.2, noiseFloor: 42 }
    );
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
      tessedit_char_whitelist: '',
    });
    const gTitleRes = await worker.recognize(gTitleCrop.canvas, {}, { text: true });
    const rawGroupLabel = gTitleRes.data.text
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const gMatch = rawGroupLabel.match(/GROUP\s*([A-Z0-9]{1,2})/);
    const groupName = gMatch ? `GROUP ${gMatch[1]}` : fallbackName;

    // Detect horizontal team row bands inside body (headerDivY+6 .. box.y1-8)
    // Project bright text pixels horizontally across the club + stats area (ignoring left gold bar)
    const bodyY0 = headerDivY + 8;
    const bodyY1 = box.y1 - 8;
    const projX0 = box.x0 + Math.round(box.w * 0.10);
    const projX1 = box.x1 - Math.round(box.w * 0.03);

    const rowBands: Band[] = [];
    let inBand = false;
    let bStart = 0;
    let gap = 0;
    for (let y = bodyY0; y <= bodyY1; y++) {
      let brightCount = 0;
      const rowOff = y * width;
      for (let x = projX0; x < projX1; x += 2) {
        const i = (rowOff + x) * 4;
        const m = Math.max(data[i], data[i + 1], data[i + 2]);
        if (m >= 85) brightCount++;
      }
      if (brightCount >= 4) {
        if (!inBand) {
          inBand = true;
          bStart = y;
        }
        gap = 0;
      } else if (inBand) {
        gap++;
        if (gap > 8) {
          const bEnd = y - gap;
          if (bEnd - bStart >= 10) {
            rowBands.push({ start: bStart, end: bEnd });
          }
          inBand = false;
          gap = 0;
        }
      }
    }
    if (inBand) {
      const bEnd = bodyY1 - gap;
      if (bEnd - bStart >= 10) {
        rowBands.push({ start: bStart, end: bEnd });
      }
    }

    // Project vertically inside the right-half stats zone (x > 55% of box) to find exact P, GD, PTS columns!
    const statsStartRel = Math.round(box.w * 0.56);
    const statsColInk = new Uint32Array(box.w);
    for (const band of rowBands) {
      for (let y = band.start; y <= band.end; y++) {
        const rowOff = y * width;
        for (let rx = statsStartRel; rx < box.w - 10; rx++) {
          const i = (rowOff + box.x0 + rx) * 4;
          if (Math.max(data[i], data[i + 1], data[i + 2]) >= 85) {
            statsColInk[rx]++;
          }
        }
      }
    }

    const minHits = Math.max(2, Math.floor(rowBands.length * 0.4));
    const statClusters: Band[] = [];
    let inX = false;
    let xS = 0;
    for (let rx = statsStartRel; rx < box.w - 10; rx++) {
      if (statsColInk[rx] >= minHits && !inX) {
        inX = true;
        xS = rx;
      } else if (statsColInk[rx] < minHits && inX) {
        inX = false;
        statClusters.push({ start: xS, end: rx - 1 });
      }
    }
    if (inX) statClusters.push({ start: xS, end: box.w - 11 });

    // Merge close glyph pieces (e.g. "+6" or "-1") within same stat column
    const mergedStatCols: Band[] = [];
    const statMergeGap = Math.max(14, Math.round(box.w * 0.024));
    for (const c of statClusters) {
      if (
        mergedStatCols.length > 0 &&
        c.start - mergedStatCols[mergedStatCols.length - 1].end <= statMergeGap
      ) {
        mergedStatCols[mergedStatCols.length - 1].end = c.end;
      } else {
        mergedStatCols.push({ ...c });
      }
    }

    // Take rightmost 3 clusters as P, GD, PTS (with safe proportional fallbacks)
    let pRel: Band;
    let gdRel: Band;
    let ptsRel: Band;
    if (mergedStatCols.length >= 3) {
      const last3 = mergedStatCols.slice(-3);
      const pad = Math.max(14, Math.round(box.w * 0.025));
      pRel = { start: last3[0].start - pad, end: last3[0].end + pad };
      gdRel = {
        start: Math.max(pRel.end + 2, last3[1].start - pad),
        end: last3[1].end + pad,
      };
      ptsRel = {
        start: Math.max(gdRel.end + 2, last3[2].start - pad),
        end: Math.min(box.w - 6, last3[2].end + pad),
      };
    } else {
      pRel = { start: Math.round(box.w * 0.62), end: Math.round(box.w * 0.72) };
      gdRel = { start: Math.round(box.w * 0.73), end: Math.round(box.w * 0.85) };
      ptsRel = { start: Math.round(box.w * 0.86), end: box.w - 8 };
    }

    // Club name column: right of rank digit (~11% of box) up to left of P column
    const clubRelStart = Math.round(box.w * 0.105);
    const clubRelEnd = Math.max(clubRelStart + 80, pRel.start - 6);

    const rows: CupGroupRow[] = [];
    const gdCandidatesPerRow: number[][] = [];
    for (let rIdx = 0; rIdx < rowBands.length; rIdx++) {
      const band = rowBands[rIdx];
      const ry0 = Math.max(headerDivY + 4, band.start - 10);
      const ry1 = Math.min(box.y1 - 4, band.end + 10);

      // Deterministic gold-bar qualifier check on the left interior edge of the row
      const qualGold = countBrightGoldInRect(
        data,
        width,
        height,
        box.x0 + 5,
        ry0,
        box.x0 + Math.max(28, Math.round(box.w * 0.045)),
        ry1
      );
      const qualified = qualGold >= 16;

      // Read Club Name (multi-scale proportional reader so short names like "Egg" are never dropped)
      const clubOcr = await recognizeClubNameCell(
        worker,
        data,
        width,
        height,
        box.x0 + clubRelStart,
        ry0,
        box.x0 + clubRelEnd,
        ry1,
        knownClubs,
        38
      );
      const club = resolveClubName(clubOcr.clubRaw, knownClubs);

      // Read P (Matches Played)
      const pCrop = cropDarkTextToWhite(
        data,
        width,
        height,
        box.x0 + pRel.start,
        ry0,
        box.x0 + pRel.end,
        ry1,
        { scale: 3.5, pad: 12, noiseFloor: 42, tightBounds: true, upperRatio: 0.90 }
      );
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: '',
      });
      const pRes = await worker.recognize(pCrop.canvas, {}, { text: true });
      const pStr = parseSingleDigitScore(pRes.data.text);
      const mp = pStr ? parseInt(pStr, 10) : Math.max(0, rowBands.length - 1);

      // Read GD with tight bounding crop + PSM.SINGLE_LINE (empty whitelist) + RGB sign verification
      // + leading-sign-stripped fallback (eliminates Tesseract dropping thin green/red +1/-1/-7 tokens)
      const gdX0 = box.x0 + gdRel.start;
      const gdX1 = box.x0 + gdRel.end;
      const gdColorSign = detectGdColorSignInRect(data, width, height, gdX0, ry0, gdX1, ry1);

      const parseGdRaw = (txt: string): { mag: number | null; textSign: '+' | '-' | null } => {
        const cleaned = txt.replace(/[–—]/g, '-').replace(/\s+/g, '');
        const textSign = cleaned.startsWith('-') ? '-' : cleaned.startsWith('+') ? '+' : null;
        const body = cleaned.replace(/^[+-]+/, '');
        const normDigits = body
          .replace(/[OoQD]/g, '0')
          .replace(/[Il|!]/g, '1')
          .match(/\d+/)?.[0];
        if (!normDigits) return { mag: null, textSign };
        return { mag: parseInt(normDigits, 10), textSign };
      };

      const gdCropFull = cropDarkTextToWhite(data, width, height, gdX0, ry0, gdX1, ry1, {
        scale: 4.0,
        pad: 14,
        noiseFloor: 40,
        tightBounds: true,
        upperRatio: 0.90,
      });
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: '',
      });
      const gdResFull = await worker.recognize(gdCropFull.canvas, {}, { text: true });
      const fullParsed = parseGdRaw(gdResFull.data.text);

      const candidates: number[] = [];
      const pushSignedCand = (mag: number | null, textSign: '+' | '-' | null) => {
        if (mag === null || isNaN(mag)) return;
        const sign = gdColorSign ?? textSign ?? (mag === 0 ? null : '+');
        const signed = mag === 0 ? 0 : sign === '-' ? -mag : mag;
        if (!candidates.includes(signed)) candidates.push(signed);
      };

      // When color proves +/-, also check sign-stripped crop if full read failed, read 0, or looks like "+5" -> "45"
      const needsStrippedCheck =
        gdColorSign !== null &&
        (fullParsed.mag === null || fullParsed.mag === 0 || fullParsed.mag >= 15);

      if (gdColorSign !== null) {
        const gdCropStripped = cropDarkTextToWhite(data, width, height, gdX0, ry0, gdX1, ry1, {
          scale: 4.0,
          pad: 14,
          noiseFloor: 40,
          tightBounds: true,
          stripLeadingSign: true,
          upperRatio: 0.90,
        });
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.SINGLE_LINE,
          tessedit_char_whitelist: '',
        });
        const gdResStrip = await worker.recognize(gdCropStripped.canvas, {}, { text: true });
        let stripParsed = parseGdRaw(gdResStrip.data.text);

        if (stripParsed.mag === null || stripParsed.mag === 0) {
          await worker.setParameters({
            tessedit_pageseg_mode: PSM.SINGLE_CHAR,
            tessedit_char_whitelist: '0123456789OoIl',
          });
          const gdResChar = await worker.recognize(gdCropStripped.canvas, {}, { text: true });
          stripParsed = parseGdRaw(gdResChar.data.text);
        }

        if (needsStrippedCheck && stripParsed.mag !== null && stripParsed.mag > 0) {
          pushSignedCand(stripParsed.mag, gdColorSign);
          pushSignedCand(fullParsed.mag, fullParsed.textSign);
        } else {
          pushSignedCand(fullParsed.mag, fullParsed.textSign);
          pushSignedCand(stripParsed.mag, gdColorSign);
        }
      } else {
        pushSignedCand(fullParsed.mag, fullParsed.textSign);
      }

      if (candidates.length === 0) candidates.push(0);
      const chosenGdNum = candidates[0];
      const gd =
        chosenGdNum === 0 ? '0' : chosenGdNum > 0 ? `+${chosenGdNum}` : `${chosenGdNum}`;
      gdCandidatesPerRow.push(candidates);

      // Read italic PTS (de-sheared 3x + italic 0/1 mapping)
      const ptsCrop = cropDarkTextToWhite(
        data,
        width,
        height,
        box.x0 + ptsRel.start,
        ry0,
        box.x0 + ptsRel.end,
        ry1,
        { scale: 3.0, pad: 14, deShear: 0.24, noiseFloor: 42 }
      );
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_WORD,
        tessedit_char_whitelist: '0123456789OoIl',
      });
      const ptsRes = await worker.recognize(ptsCrop.canvas, {}, { text: true });
      let ptsStr = parseSingleDigitScore(ptsRes.data.text);
      if (!ptsStr) {
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.SINGLE_CHAR,
          tessedit_char_whitelist: '0123456789OoIl',
        });
        const ptsChar = await worker.recognize(ptsCrop.canvas, {}, { text: true });
        ptsStr = parseSingleDigitScore(ptsChar.data.text);
      }
      if (!ptsStr) {
        const ptsFallback = cropDarkTextToWhite(
          data,
          width,
          height,
          box.x0 + ptsRel.start,
          ry0,
          box.x0 + ptsRel.end,
          ry1,
          { scale: 3.0, pad: 14, deShear: 0, noiseFloor: 42 }
        );
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.SINGLE_WORD,
          tessedit_char_whitelist: '0123456789OoIl',
        });
        const ptsRes2 = await worker.recognize(ptsFallback.canvas, {}, { text: true });
        ptsStr = parseSingleDigitScore(ptsRes2.data.text);
      }
      const pts = parseInt(ptsStr, 10) || 0;

      rows.push({
        pos: rIdx + 1,
        club,
        mp,
        gd,
        pts,
        qualified,
      });
    }

    // Zero-sum GD self-correction: if a group's GD sum != 0 and swapping a single ambiguous row
    // to its alternate OCR candidate balances the group to 0, apply that verified reading.
    if (rows.length >= 2) {
      const curNums = rows.map((r) => parseInt(String(r.gd).replace('+', ''), 10) || 0);
      const curSum = curNums.reduce((a, b) => a + b, 0);
      if (curSum !== 0) {
        for (let rIdx = 0; rIdx < rows.length; rIdx++) {
          const alts = gdCandidatesPerRow[rIdx] || [];
          const fix = alts.find((val) => curSum - curNums[rIdx] + val === 0);
          if (fix !== undefined) {
            rows[rIdx].gd = fix === 0 ? '0' : fix > 0 ? `+${fix}` : `${fix}`;
            break;
          }
        }
      }
    }

    if (rows.length > 0) {
      groups.push({ name: groupName, rows });
    }
  }

  await worker.setParameters({ tessedit_char_whitelist: '' });

  const validations = validateCupGroups(groups);
  validations.forEach((v) => v.issues.forEach((iss) => warnings.push(`${v.groupName}: ${iss}`)));

  return {
    detectedTitle,
    detectedSeason,
    groups,
    warnings,
    elapsedMs: Math.round(performance.now() - t0),
  };
}

export function validateCupBracket(rounds: CupBracketRound[]): CupBracketValidation {
  const issues: { roundIdx: number; matchIdx: number; message: string }[] = [];
  let totalMatches = 0;
  let continuityOk = true;

  for (let r = 0; r < rounds.length; r++) {
    const round = rounds[r];
    for (let m = 0; m < round.matches.length; m++) {
      totalMatches++;
      const match = round.matches[m];
      if (!match.homeClub.trim() && !match.isBye) {
        issues.push({
          roundIdx: r,
          matchIdx: m,
          message: `${round.label} #${m + 1}: Missing top club name`,
        });
      }
      if (!match.awayClub.trim() && !match.isBye) {
        issues.push({
          roundIdx: r,
          matchIdx: m,
          message: `${round.label} #${m + 1}: Missing bottom club name`,
        });
      }
      if (!match.isBye && !match.winnerSide) {
        issues.push({
          roundIdx: r,
          matchIdx: m,
          message: `${round.label} #${m + 1}: Winner not selected`,
        });
      }
      if (!match.isBye && match.winnerSide && match.decidedBy !== 'PENS') {
        const hs = parseInt(match.homeScore, 10);
        const as = parseInt(match.awayScore, 10);
        if (!isNaN(hs) && !isNaN(as)) {
          if (match.winnerSide === 'home' && hs < as) {
            issues.push({
              roundIdx: r,
              matchIdx: m,
              message: `${round.label} #${m + 1}: Winner (${match.homeClub}) has lower score (${hs}-${as})`,
            });
          } else if (match.winnerSide === 'away' && as < hs) {
            issues.push({
              roundIdx: r,
              matchIdx: m,
              message: `${round.label} #${m + 1}: Winner (${match.awayClub}) has lower score (${hs}-${as})`,
            });
          }
        }
      }
    }

    // Check continuity to next round when power-of-2 tree matches
    if (r < rounds.length - 1) {
      const nextRound = rounds[r + 1];
      if (round.matches.length === nextRound.matches.length * 2) {
        for (let k = 0; k < nextRound.matches.length; k++) {
          const prevA = round.matches[k * 2];
          const prevB = round.matches[k * 2 + 1];
          const nextM = nextRound.matches[k];
          const winA =
            prevA.winnerSide === 'home'
              ? prevA.homeClub
              : prevA.winnerSide === 'away'
              ? prevA.awayClub
              : '';
          const winB =
            prevB.winnerSide === 'home'
              ? prevB.homeClub
              : prevB.winnerSide === 'away'
              ? prevB.awayClub
              : '';
          if (winA && nextM.homeClub && winA.trim().toUpperCase() !== nextM.homeClub.trim().toUpperCase()) {
            continuityOk = false;
            issues.push({
              roundIdx: r + 1,
              matchIdx: k,
              message: `${nextRound.label} #${k + 1}: Expected ${winA} from ${round.label}, got ${nextM.homeClub}`,
            });
          }
          if (winB && nextM.awayClub && winB.trim().toUpperCase() !== nextM.awayClub.trim().toUpperCase()) {
            continuityOk = false;
            issues.push({
              roundIdx: r + 1,
              matchIdx: k,
              message: `${nextRound.label} #${k + 1}: Expected ${winB} from ${round.label}, got ${nextM.awayClub}`,
            });
          }
        }
      }
    }
  }

  return {
    totalMatches,
    issueCount: issues.length,
    issues,
    continuityOk,
  };
}

export function validateCupGroups(groups: CupGroupTable[]): CupGroupValidation[] {
  return groups.map((g, idx) => {
    const issues: string[] = [];
    let gdSum = 0;
    let monotonicPtsOk = true;
    for (let i = 0; i < g.rows.length; i++) {
      const row = g.rows[i];
      if (!row.club.trim()) issues.push(`Row ${i + 1} missing club name`);
      const gdNum = parseInt(String(row.gd ?? '0').replace('+', '').trim(), 10);
      if (!isNaN(gdNum)) gdSum += gdNum;
      if (i > 0 && row.pts > g.rows[i - 1].pts) {
        monotonicPtsOk = false;
        issues.push(`Row ${i + 1} PTS (${row.pts}) exceeds Row ${i} (${g.rows[i - 1].pts})`);
      }
    }
    const gdBalanced = gdSum === 0;
    if (!gdBalanced) {
      issues.push(`Group GD sum is ${gdSum > 0 ? `+${gdSum}` : gdSum} (expected 0)`);
    }
    return {
      groupIndex: idx,
      groupName: g.name,
      gdSum,
      gdBalanced,
      monotonicPtsOk,
      issues,
    };
  });
}

/**
 * Creates a clean blank knockout bracket template (e.g. 16-team R16 -> QF -> SF -> Final,
 * or 8-team QF -> SF -> Final, or 32-team R32 -> R16 -> QF -> SF -> Final) for manual entry.
 */
export function createBlankBracketRounds(startStage: 'R32' | 'R16' | 'QF' | 'SF'): CupBracketRound[] {
  const defs: { code: CupRoundCode; label: string; count: number }[] = [
    { code: 'R32', label: 'ROUND OF 32', count: 16 },
    { code: 'R16', label: 'ROUND OF 16', count: 8 },
    { code: 'QF', label: 'QUARTER-FINALS', count: 4 },
    { code: 'SF', label: 'SEMI-FINALS', count: 2 },
    { code: 'F', label: 'FINAL', count: 1 },
  ];
  const startIdx = defs.findIndex((d) => d.code === startStage);
  return defs.slice(Math.max(0, startIdx)).map((d, rIdx) => ({
    code: d.code,
    label: d.label,
    matches: Array.from({ length: d.count }, (_, mIdx) => ({
      id: `${d.code}_${rIdx}_${mIdx}`,
      homeClub: '',
      awayClub: '',
      homeScore: '',
      awayScore: '',
      isBye: false,
      winnerSide: null,
      decidedBy: 'REG',
    })),
  }));
}
