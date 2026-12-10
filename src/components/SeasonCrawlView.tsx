import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Film, ImageDown, Pause, Play, RotateCcw, Sparkles } from 'lucide-react';
import type { AppState, StarWarsTheme } from '../types';
import { getCupScoreParts } from '../utils/matchScore';
import {
  downloadBlob,
  encodeFramesToGifBlobAsync,
  type CapturedGifFrame,
} from '../utils/gifExport';
import { downloadCanvasPng } from '../utils/imageExport';
import { playStarWarsBrassFanfare } from '../utils/starWarsAudio';
import { HoloStagePedestal } from './StarWarsHud';

interface SeasonCrawlViewProps {
  state: AppState;
  theme: StarWarsTheme;
  soundEnabled: boolean;
}

function toRoman(num: number): string {
  const map: [number, string][] = [
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, Math.min(100, Math.floor(num)));
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

function buildAutoCrawlScript(state: AppState, seasonIdx: number) {
  const sNum = seasonIdx + 1;
  const prem = state.premierData[seasonIdx] || [];
  const rel = state.relegationData[seasonIdx] || [];
  const champ = state.championshipData[seasonIdx] || [];
  const ucl = state.uclData[seasonIdx] || [];
  const cup = state.cupData[seasonIdx] || [];
  const shield = state.shieldData[seasonIdx] || [];

  const prem1 = prem[1]?.trim();
  const prem1Pts = prem[7]?.trim();
  const prem2 = prem[8]?.trim();
  const prem2Pts = prem[14]?.trim();
  const prem3 = prem[15]?.trim();

  const relClubs = [rel[1], rel[8], rel[15]].map((c) => c?.trim()).filter(Boolean) as string[];
  const promoClubs = [champ[1], champ[8], champ[15]]
    .map((c) => c?.trim())
    .filter(Boolean) as string[];

  const uclWinner = ucl[1]?.trim();
  const uclRunner = ucl[4]?.trim();
  const uclScoreFull = ucl[2]?.trim() || ucl[3]?.trim() ? getCupScoreParts(ucl).fullScore : '';

  const cupWinner = cup[1]?.trim();
  const cupRunner = cup[4]?.trim();
  const cupScoreFull = cup[2]?.trim() || cup[3]?.trim() ? getCupScoreParts(cup).fullScore : '';

  const shieldWinner = shield[1]?.trim();
  const shieldRunner = shield[4]?.trim();
  const shieldScoreFull =
    shield[2]?.trim() || shield[3]?.trim() ? getCupScoreParts(shield).fullScore : '';

  const episodeLine = `CHAPTER ${toRoman(sNum)} · SEASON ${sNum}`;
  const headline = prem1
    ? `THE REIGN OF ${prem1}`
    : `SEASON ${sNum} IN VICE CITY`;

  const paragraphs: string[] = [];

  if (prem1) {
    const runnerClause = prem2
      ? ` outlasting title rivals ${prem2}${prem2Pts ? ` (${prem2Pts} pts)` : ''}${
          prem3 ? ` and ${prem3}` : ''
        }`
      : ' across a blistering campaign under the Vice Beach palms';
    paragraphs.push(
      `Sunset lights up the Vice City Elite Division! After a relentless Season ${sNum} run, ${prem1} locked down the top-flight crown${
        prem1Pts ? ` with a massive ${prem1Pts} points` : ''
      },${runnerClause}.`
    );
  } else {
    paragraphs.push(
      `A fresh season heats up across the Vice City Elite Division and Port Gellhorn Regional Division. Clubs from Ocean Beach to the Vice Keys gear up for Season ${sNum} glory and major payouts.`
    );
  }

  if (uclWinner || cupWinner || shieldWinner) {
    const parts: string[] = [];
    if (uclWinner) {
      parts.push(
        `In the Leonida State Heist, ${uclWinner} pulled off the biggest score of the year${
          uclRunner ? ` by taking down ${uclRunner}${uclScoreFull ? ` (${uclScoreFull})` : ''}` : ''
        }`
      );
    }
    if (cupWinner) {
      parts.push(
        `${cupWinner} lifted the Sprunk Cup${
          cupRunner ? ` over ${cupRunner}${cupScoreFull ? ` (${cupScoreFull})` : ''}` : ''
        }`
      );
    }
    if (shieldWinner) {
      parts.push(
        `${shieldWinner} kicked off the campaign with Vice Super Shield silverware${
          shieldRunner
            ? ` against ${shieldRunner}${shieldScoreFull ? ` (${shieldScoreFull})` : ''}`
            : ''
        }`
      );
    }
    paragraphs.push(`${parts.join('. ')}.`);
  }

  if (promoClubs.length > 0 || relClubs.length > 0) {
    const moves: string[] = [];
    if (promoClubs.length > 0) {
      moves.push(
        `Climbing out of the Port Gellhorn Regional Division, ${promoClubs.join(', ')} booked promotion into the Vice City Elite Division`
      );
    }
    if (relClubs.length > 0) {
      moves.push(
        `Meanwhile, heartbreak hit the bottom of the table as ${relClubs.join(
          ', '
        )} dropped down to the Port Gellhorn Regional Division`
      );
    }
    paragraphs.push(`${moves.join('. ')}.`);
  }

  return {
    episodeLine,
    headline,
    body: paragraphs.join('\n\n'),
  };
}

export const SeasonCrawlView: React.FC<SeasonCrawlViewProps> = ({
  state,
  theme,
  soundEnabled,
}) => {
  const defaultSeason = useMemo(() => {
    for (let i = 99; i >= 0; i--) {
      if (
        state.premierData[i]?.[1]?.trim() ||
        state.uclData[i]?.[1]?.trim() ||
        state.championshipData[i]?.[1]?.trim()
      ) {
        return i;
      }
    }
    return 0;
  }, [state.premierData, state.uclData, state.championshipData]);

  const [seasonIdx, setSeasonIdx] = useState(defaultSeason);
  const autoScript = useMemo(() => buildAutoCrawlScript(state, seasonIdx), [state, seasonIdx]);

  const [episodeTitle, setEpisodeTitle] = useState(autoScript.episodeLine);
  const [headline, setHeadline] = useState(autoScript.headline);
  const [bodyText, setBodyText] = useState(autoScript.body);

  const [phase, setPhase] = useState<'idle' | 'intro' | 'logo' | 'crawl'>('crawl');
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [crawlOffset, setCrawlOffset] = useState(0);
  const [exportingGif, setExportingGif] = useState(false);
  const [gifProgress, setGifProgress] = useState(0);

  const rafRef = useRef<number>(0);
  const phaseTimerRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    setEpisodeTitle(autoScript.episodeLine);
    setHeadline(autoScript.headline);
    setBodyText(autoScript.body);
    setCrawlOffset(0);
  }, [autoScript]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (phaseTimerRef.current) window.clearTimeout(phaseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isPlaying || phase !== 'crawl') {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      return;
    }

    lastTimeRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;
      setCrawlOffset((prev) => {
        const next = prev + dt * 38 * speed;
        return next > 980 ? 0 : next;
      });
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, phase, speed]);

  const startFullSequence = () => {
    if (phaseTimerRef.current) window.clearTimeout(phaseTimerRef.current);
    setCrawlOffset(0);
    setIsPlaying(true);
    setPhase('intro');

    phaseTimerRef.current = window.setTimeout(() => {
      setPhase('logo');
      playStarWarsBrassFanfare(theme, soundEnabled);
      phaseTimerRef.current = window.setTimeout(() => {
        setPhase('crawl');
      }, 2100);
    }, 1800);
  };

  const drawTrackedCenterText = (
    ctx: CanvasRenderingContext2D,
    text: string,
    centerX: number,
    y: number,
    letterSpacing: number,
    mode: 'fill' | 'stroke' = 'fill'
  ) => {
    const chars = Array.from(text);
    if (chars.length === 0) return;
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalW =
      widths.reduce((sum, w) => sum + w, 0) + letterSpacing * Math.max(0, chars.length - 1);
    let x = centerX - totalW / 2;
    ctx.textAlign = 'left';
    for (let i = 0; i < chars.length; i++) {
      if (mode === 'stroke') {
        ctx.strokeText(chars[i], x, y);
      } else {
        ctx.fillText(chars[i], x, y);
      }
      x += widths[i] + letterSpacing;
    }
  };

  const measureTrackedWidth = (
    ctx: CanvasRenderingContext2D,
    text: string,
    letterSpacing: number
  ): number => {
    const chars = Array.from(text);
    if (chars.length === 0) return 0;
    let total = 0;
    for (let i = 0; i < chars.length; i++) {
      total += ctx.measureText(chars[i]).width;
    }
    return total + letterSpacing * Math.max(0, chars.length - 1);
  };

  // Pre-rendered GTA 6 Vice City Sunset Stage canvas (exact match to website stage)
  const createViceSunsetStageCanvas = (w: number, h: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    // Twilight Vice City sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    if (theme === 'holonet') {
      sky.addColorStop(0, '#090616');
      sky.addColorStop(0.42, '#1f103d');
      sky.addColorStop(0.75, '#591a5e');
      sky.addColorStop(1, '#120821');
    } else if (theme === 'empire') {
      sky.addColorStop(0, '#140c18');
      sky.addColorStop(0.42, '#3d1c34');
      sky.addColorStop(0.74, '#9a3e4d');
      sky.addColorStop(1, '#190e1a');
    } else {
      sky.addColorStop(0, '#140b24');
      sky.addColorStop(0.42, '#3c1c4e');
      sky.addColorStop(0.74, '#a63c6b');
      sky.addColorStop(1, '#1b0f2a');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Glowing coastal sunset sun disc behind lower horizon
    const sunX = w * 0.5;
    const sunY = h * 0.72;
    const sunR = Math.min(w, h) * 0.28;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, sunR * 0.1, sunX, sunY, sunR * 2.1);
    sunGlow.addColorStop(0, 'rgba(255, 178, 107, 0.52)');
    sunGlow.addColorStop(0.4, 'rgba(255, 79, 163, 0.24)');
    sunGlow.addColorStop(1, 'rgba(20, 11, 36, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);

    // Crisp sun orb with horizontal retro scan-slits
    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 0.62, 0, Math.PI * 2);
    const orbGrad = ctx.createLinearGradient(sunX, sunY - sunR * 0.62, sunX, sunY + sunR * 0.62);
    orbGrad.addColorStop(0, 'rgba(255, 224, 148, 0.42)');
    orbGrad.addColorStop(0.55, 'rgba(255, 134, 107, 0.34)');
    orbGrad.addColorStop(1, 'rgba(255, 79, 163, 0.14)');
    ctx.fillStyle = orbGrad;
    ctx.fill();
    ctx.restore();

    // Subtle dark ocean horizon band
    const seaGrad = ctx.createLinearGradient(0, h * 0.78, 0, h);
    seaGrad.addColorStop(0, 'rgba(22, 11, 36, 0.58)');
    seaGrad.addColorStop(1, 'rgba(13, 7, 24, 0.94)');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, h * 0.78, w, h * 0.22);

    // Subtle silhouetted palm silhouettes at far left & right corners
    const drawPalmCorner = (side: -1 | 1) => {
      ctx.save();
      ctx.fillStyle = 'rgba(10, 5, 20, 0.62)';
      const baseX = side < 0 ? w * 0.04 : w * 0.96;
      const topX = side < 0 ? w * 0.11 : w * 0.89;
      const topY = h * 0.54;
      ctx.strokeStyle = 'rgba(10, 5, 20, 0.68)';
      ctx.lineWidth = Math.max(5, w * 0.011);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(baseX, h + 10);
      ctx.quadraticCurveTo(baseX + side * w * 0.02, h * 0.74, topX, topY);
      ctx.stroke();

      const frondAngles = [-2.5, -1.9, -1.2, -0.5, 0.2, 0.8];
      frondAngles.forEach((ang) => {
        const a = side < 0 ? ang : Math.PI - ang;
        const len = w * 0.095;
        ctx.lineWidth = Math.max(3, w * 0.006);
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(
          topX + Math.cos(a) * len * 0.55,
          topY + Math.sin(a) * len * 0.45 - h * 0.03,
          topX + Math.cos(a) * len,
          topY + Math.sin(a) * len + h * 0.04
        );
        ctx.stroke();
      });
      ctx.restore();
    };
    drawPalmCorner(-1);
    drawPalmCorner(1);

    // Warm twilight bokeh specks
    const speckCount = Math.round((w * h) / 4200);
    for (let i = 0; i < speckCount; i++) {
      const h1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
      const h2 = Math.sin(i * 93.989 + 67.345) * 24634.6345;
      const sx = (h1 - Math.floor(h1)) * w;
      const sy = (h2 - Math.floor(h2)) * (h * 0.65);
      const radius = (i % 7 === 0 ? 1.5 : 0.9) * (w / 720);
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(255, 198, 148, 0.42)'
          : i % 5 === 0
          ? 'rgba(255, 118, 186, 0.36)'
          : 'rgba(255, 245, 250, 0.30)';
      ctx.fill();
    }

    return canvas;
  };

  // Pre-rendered high-resolution flat crawl text sheet matching the website typography
  const buildCrawlTextSheet = (sheetW = 1040): HTMLCanvasElement => {
    const scale = sheetW / 960;
    const padX = Math.round(48 * scale);
    const contentW = sheetW - padX * 2;

    const epFont = `700 ${Math.round(34 * scale)}px "JetBrains Mono", monospace`;
    const epSpacing = 6.5 * scale;
    const headFont = `400 ${Math.round(70 * scale)}px "Anton", sans-serif`;
    const headSpacing = 3.0 * scale;
    const headLineH = Math.round(80 * scale);
    const bodyFont = `700 ${Math.round(32 * scale)}px "Plus Jakarta Sans", sans-serif`;
    const bodyLineH = Math.round(52 * scale);
    const paraGap = Math.round(34 * scale);

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d')!;

    mCtx.font = headFont;
    const headWords = headline.trim().toUpperCase().split(/\s+/).filter(Boolean);
    const headLines: string[] = [];
    let curHead = '';
    headWords.forEach((word) => {
      const candidate = curHead ? `${curHead} ${word}` : word;
      if (curHead && measureTrackedWidth(mCtx, candidate, headSpacing) > contentW) {
        headLines.push(curHead);
        curHead = word;
      } else {
        curHead = candidate;
      }
    });
    if (curHead) headLines.push(curHead);

    mCtx.font = bodyFont;
    const wrappedParagraphs: string[][] = [];
    bodyText
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .forEach((para) => {
        const words = para.split(/\s+/).filter(Boolean);
        const lines: string[] = [];
        let cur = '';
        words.forEach((word) => {
          const candidate = cur ? `${cur} ${word}` : word;
          if (cur && mCtx.measureText(candidate).width > contentW) {
            lines.push(cur);
            cur = word;
          } else {
            cur = candidate;
          }
        });
        if (cur) lines.push(cur);
        if (lines.length > 0) wrappedParagraphs.push(lines);
      });

    const topPad = Math.round(26 * scale);
    const epBlockH = Math.round(62 * scale);
    const headGap = Math.round(44 * scale);
    const botPad = Math.round(44 * scale);

    let totalH = topPad;
    if (episodeTitle.trim()) totalH += epBlockH;
    if (headLines.length > 0) totalH += headLines.length * headLineH + headGap;
    wrappedParagraphs.forEach((lines, pIdx) => {
      totalH += lines.length * bodyLineH;
      if (pIdx < wrappedParagraphs.length - 1) totalH += paraGap;
    });
    totalH += botPad;

    const sheet = document.createElement('canvas');
    sheet.width = sheetW;
    sheet.height = Math.max(200, Math.ceil(totalH));
    const ctx = sheet.getContext('2d')!;
    ctx.clearRect(0, 0, sheet.width, sheet.height);
    ctx.textBaseline = 'top';

    let y = topPad;

    if (episodeTitle.trim()) {
      ctx.font = epFont;
      ctx.fillStyle = '#ff926b';
      drawTrackedCenterText(ctx, episodeTitle.trim().toUpperCase(), sheetW / 2, y, epSpacing, 'fill');
      y += epBlockH;
    }

    if (headLines.length > 0) {
      ctx.font = headFont;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(255, 79, 163, 0.45)';
      ctx.shadowBlur = 12 * scale;
      headLines.forEach((line) => {
        drawTrackedCenterText(ctx, line, sheetW / 2, y, headSpacing, 'fill');
        y += headLineH;
      });
      ctx.shadowBlur = 0;
      y += headGap;
    }

    ctx.font = bodyFont;
    ctx.fillStyle = '#fff3dc';
    ctx.textAlign = 'left';
    wrappedParagraphs.forEach((lines, pIdx) => {
      lines.forEach((line, lIdx) => {
        const isLastLine = lIdx === lines.length - 1;
        const words = line.split(' ');
        if (isLastLine || words.length <= 1) {
          ctx.fillText(line, padX, y);
        } else {
          const wordsWidth = words.reduce((acc, word) => acc + ctx.measureText(word).width, 0);
          const gap = (contentW - wordsWidth) / (words.length - 1);
          let x = padX;
          for (let wIdx = 0; wIdx < words.length; wIdx++) {
            ctx.fillText(words[wIdx], x, y);
            x += ctx.measureText(words[wIdx]).width + gap;
          }
        }
        y += bodyLineH;
      });
      if (pIdx < wrappedParagraphs.length - 1) y += paraGap;
    });

    return sheet;
  };

  const getCrawlProjectionMetrics = (w: number, h: number, sheetW: number) => {
    const stageScale = h / 500;
    const perspective = 340 * stageScale;
    const theta = (24 * Math.PI) / 180;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const baseColW = Math.min(w * 0.9, 672 * stageScale);
    const pxPerUnit = sheetW / baseColW;
    const maxV = (perspective * h) / (perspective * cosT - (h / 2) * sinT);
    return { perspective, cosT, sinT, baseColW, pxPerUnit, maxV };
  };

  const drawProjectedCrawlFrame = (
    ctx: CanvasRenderingContext2D,
    backdrop: HTMLCanvasElement,
    textSheet: HTMLCanvasElement,
    w: number,
    h: number,
    scrollPx: number
  ) => {
    ctx.drawImage(backdrop, 0, 0, w, h);

    const { perspective, cosT, sinT, baseColW, pxPerUnit } = getCrawlProjectionMetrics(
      w,
      h,
      textSheet.width
    );
    const sheetBottomY = scrollPx * pxPerUnit;
    const halfH = h / 2;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    for (let y = 0; y < h; y++) {
      const denom0 = perspective * cosT + (y - halfH) * sinT;
      if (denom0 <= 1) continue;
      const v0 = (perspective * (h - y)) / denom0;
      const denom1 = perspective * cosT + (y + 1 - halfH) * sinT;
      const v1 = denom1 > 1 ? (perspective * (h - (y + 1))) / denom1 : v0;

      const rawY0 = sheetBottomY - v0 * pxPerUnit;
      const rawY1 = sheetBottomY - v1 * pxPerUnit;

      if (rawY1 <= 0 || rawY0 >= textSheet.height) continue;

      const sy0 = Math.max(0, rawY0);
      const sy1 = Math.min(textSheet.height, rawY1);
      const sh = Math.max(0.5, sy1 - sy0);

      const k = perspective / (perspective + v0 * sinT);
      const dstW = baseColW * k;
      const dstX = (w - dstW) / 2;

      ctx.drawImage(textSheet, 0, sy0, textSheet.width, sh, dstX, y, dstW, 1);
    }

    ctx.restore();

    // Top twilight vanishing gradient scrim
    const topBg = theme === 'holonet' ? '#090616' : theme === 'empire' ? '#140c18' : '#140b24';
    const fadeH = Math.round(h * 0.28);
    const topFade = ctx.createLinearGradient(0, 0, 0, fadeH);
    topFade.addColorStop(0, topBg);
    topFade.addColorStop(0.2, topBg);
    topFade.addColorStop(1, 'rgba(20, 11, 36, 0)');
    ctx.fillStyle = topFade;
    ctx.fillRect(0, 0, w, fadeH);
  };

  const handleExportPosterPng = async () => {
    await document.fonts.ready;
    const w = 1440;
    const h = 840;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const backdrop = createViceSunsetStageCanvas(w, h);
    const textSheet = buildCrawlTextSheet(1440);
    const { perspective, cosT, sinT, pxPerUnit } = getCrawlProjectionMetrics(w, h, textSheet.width);
    const sheetLogicalH = textSheet.height / pxPerUnit;
    const topVisibleV = (perspective * (h * 0.74)) / (perspective * cosT - h * 0.24 * sinT);
    const heroScroll = Math.min(sheetLogicalH + topVisibleV * 0.12, topVisibleV * 0.96);

    drawProjectedCrawlFrame(ctx, backdrop, textSheet, w, h, heroScroll);
    downloadCanvasPng(canvas, `vice_city_season_${seasonIdx + 1}_poster.png`);
  };

  const handleExportCrawlGif = async () => {
    if (exportingGif) return;
    setExportingGif(true);
    setGifProgress(0);
    try {
      await document.fonts.ready;
      const w = 720;
      const h = 420;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const backdrop = createViceSunsetStageCanvas(w, h);
      const textSheet = buildCrawlTextSheet();
      const { pxPerUnit, maxV } = getCrawlProjectionMetrics(w, h, textSheet.width);
      const sheetLogicalH = textSheet.height / pxPerUnit;

      const frames: CapturedGifFrame[] = [];

      // Act 1: "Ocean Beach, Vice City..." in Pacifico script
      const introSteps: { alpha: number; delayMs: number }[] = [
        { alpha: 0.25, delayMs: 65 },
        { alpha: 0.65, delayMs: 65 },
        { alpha: 1.0, delayMs: 1300 },
        { alpha: 0.65, delayMs: 65 },
        { alpha: 0.2, delayMs: 65 },
        { alpha: 0.0, delayMs: 160 },
      ];

      for (const step of introSteps) {
        ctx.drawImage(backdrop, 0, 0, w, h);
        if (step.alpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = step.alpha;
          ctx.fillStyle = '#fff1e6';
          ctx.shadowColor = 'rgba(255, 79, 163, 0.55)';
          ctx.shadowBlur = 14;
          ctx.font = '400 32px "Pacifico", cursive';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('Ocean Beach, Vice City...', w / 2, h / 2);
          ctx.restore();
        }
        frames.push({
          data: ctx.getImageData(0, 0, w, h).data,
          width: w,
          height: h,
          delayMs: step.delayMs,
        });
      }

      // Act 2: Receding VICE CITY ARCHIVES sunset title
      const logoFrames = 22;
      for (let i = 0; i < logoFrames; i++) {
        const t = i / (logoFrames - 1);
        ctx.drawImage(backdrop, 0, 0, w, h);

        const eased = 1 - Math.pow(1 - t, 1.8);
        const sc = 1.34 * Math.pow(0.16, eased);
        const alpha =
          t < 0.12 ? t / 0.12 : t > 0.76 ? Math.max(0, (1 - t) / 0.24) : 1;

        if (alpha > 0.02) {
          ctx.save();
          ctx.translate(w / 2, h / 2);
          ctx.scale(sc, sc);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#ff926b';
          ctx.fillStyle = '#ffffff';
          ctx.lineWidth = 2.8;
          ctx.lineJoin = 'round';
          ctx.shadowColor = 'rgba(255, 79, 163, 0.55)';
          ctx.shadowBlur = 18;
          ctx.font = '400 58px "Anton", sans-serif';
          ctx.textBaseline = 'middle';
          drawTrackedCenterText(ctx, 'VICE CITY', 0, -30, 5, 'fill');
          drawTrackedCenterText(ctx, 'VICE CITY', 0, -30, 5, 'stroke');
          drawTrackedCenterText(ctx, 'ARCHIVES', 0, 32, 5, 'stroke');
          ctx.restore();
        }

        frames.push({
          data: ctx.getImageData(0, 0, w, h).data,
          width: w,
          height: h,
          delayMs: 70,
        });
      }

      // Act 3: True 3D perspective scrolling story crawl
      const startScroll = 18;
      const endScroll = sheetLogicalH + maxV * 0.86;
      const crawlDist = Math.max(200, endScroll - startScroll);
      const crawlFrames = Math.round(Math.min(120, Math.max(78, crawlDist / 9.8)));
      const crawlDelayMs = Math.round(
        Math.max(50, Math.min(90, 72 / Math.max(0.65, Math.min(1.6, speed))))
      );

      for (let f = 0; f < crawlFrames; f++) {
        const p = f / (crawlFrames - 1);
        const scrollPx = startScroll + p * crawlDist;
        drawProjectedCrawlFrame(ctx, backdrop, textSheet, w, h, scrollPx);
        frames.push({
          data: ctx.getImageData(0, 0, w, h).data,
          width: w,
          height: h,
          delayMs: crawlDelayMs,
        });

        if (f % 10 === 0) {
          setGifProgress(Math.round((f / crawlFrames) * 35));
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        }
      }

      const blob = await encodeFramesToGifBlobAsync(frames, {
        maxColors: 256,
        padRgb: [20, 11, 36],
        onProgress: (pct) => setGifProgress(35 + Math.round(pct * 0.65)),
      });
      downloadBlob(blob, `vice_city_season_${seasonIdx + 1}_trailer.gif`);
    } finally {
      setExportingGif(false);
      setGifProgress(0);
    }
  };

  const stageSkyGradient =
    theme === 'holonet'
      ? 'linear-gradient(180deg, #090616 0%, #1f103d 42%, #591a5e 75%, #120821 100%)'
      : theme === 'empire'
      ? 'linear-gradient(180deg, #140c18 0%, #3d1c34 42%, #9a3e4d 74%, #190e1a 100%)'
      : 'linear-gradient(180deg, #140b24 0%, #3c1c4e 42%, #a63c6b 74%, #1b0f2a 100%)';

  const topMaskBg =
    theme === 'holonet' ? '#090616' : theme === 'empire' ? '#140c18' : '#140b24';

  return (
    <div className="space-y-5">
      {/* Control Bar */}
      <div className="sw-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="crawl-season-select"
              className="text-xs font-mono-tech font-bold"
              style={{ color: 'var(--sw-muted)' }}
            >
              Season:
            </label>
            <select
              id="crawl-season-select"
              value={seasonIdx}
              onChange={(e) => setSeasonIdx(parseInt(e.target.value, 10))}
              className="sw-input px-3 py-1.5 text-xs font-mono-tech font-bold"
            >
              {Array.from({ length: 100 }, (_, i) => (
                <option key={i} value={i}>
                  Season {i + 1} ({toRoman(i + 1)})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={startFullSequence}
            className="sw-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Play Trailer Sequence
          </button>

          <button
            type="button"
            onClick={() => {
              if (phase !== 'crawl') setPhase('crawl');
              setIsPlaying((p) => !p);
            }}
            className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
          >
            {isPlaying && phase === 'crawl' ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Resume
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setPhase('crawl');
              setCrawlOffset(0);
              setIsPlaying(true);
            }}
            className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restart Recap
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 mr-2">
            <span className="text-[11px] font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
              Speed
            </span>
            <input
              type="range"
              min={0.5}
              max={2.2}
              step={0.1}
              value={speed}
              onChange={(e) => setSpeed(parseFloat(e.target.value))}
              aria-label="Recap crawl speed"
              className="sw-scrubber w-24"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleExportPosterPng()}
            className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
          >
            <ImageDown className="w-3.5 h-3.5" />
            Export PNG
          </button>

          <button
            type="button"
            disabled={exportingGif}
            onClick={() => void handleExportCrawlGif()}
            className="sw-btn-confirm inline-flex items-center gap-1.5 px-4 py-1.5 text-xs whitespace-nowrap disabled:opacity-50"
          >
            <Film className="w-3.5 h-3.5" />
            {exportingGif ? `Encoding GIF ${gifProgress}%` : 'Export Trailer GIF'}
          </button>
        </div>
      </div>

      {/* Vice City Sunset 3D Perspective Recap Stage */}
      <div
        className="sw-panel-elevated relative overflow-hidden rounded-xl"
        style={{
          height: 500,
          background: stageSkyGradient,
        }}
      >
        {/* Glowing Vice Sunset Sun Disc */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full"
          style={{
            bottom: '10%',
            width: 220,
            height: 220,
            background:
              'linear-gradient(180deg, rgba(255, 224, 148, 0.36) 0%, rgba(255, 134, 107, 0.28) 55%, rgba(255, 79, 163, 0.08) 100%)',
            boxShadow: '0 0 90px rgba(255, 134, 107, 0.38)',
          }}
        />

        {/* Subtle bottom twilight ocean scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28"
          style={{
            background:
              'linear-gradient(180deg, rgba(22, 11, 36, 0.1) 0%, rgba(13, 7, 24, 0.88) 100%)',
          }}
        />

        {/* Top vanishing twilight sky mask */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 z-20"
          style={{
            background: `linear-gradient(180deg, ${topMaskBg} 15%, transparent 100%)`,
          }}
        />

        {phase === 'intro' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center px-6">
            <p
              className="font-script text-3xl sm:text-4xl text-center"
              style={{
                color: '#fff1e6',
                textShadow: '0 4px 24px rgba(255, 79, 163, 0.55)',
              }}
            >
              Ocean Beach, Vice City...
            </p>
          </div>
        )}

        {phase === 'logo' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center">
            <div
              className="font-display text-5xl sm:text-7xl tracking-wider text-center uppercase select-none sw-crawl-logo"
              style={{
                color: '#ffffff',
                WebkitTextStroke: '2px #ff926b',
                textShadow: '0 0 32px rgba(255, 79, 163, 0.5)',
              }}
            >
              VICE CITY
              <br />
              <span style={{ color: 'transparent', WebkitTextStroke: '2px #ff926b' }}>ARCHIVES</span>
            </div>
          </div>
        )}

        {phase === 'crawl' && (
          <div
            className="absolute inset-0 flex justify-center overflow-hidden"
            style={{ perspective: '340px' }}
          >
            <div
              className="w-full max-w-2xl px-8 text-center"
              style={{
                transformOrigin: '50% 100%',
                transform: `rotateX(24deg) translateY(${410 - crawlOffset}px)`,
                color: '#fff3dc',
                willChange: 'transform',
              }}
            >
              <div
                className="font-mono-tech text-xl sm:text-2xl font-bold tracking-[0.2em] uppercase mb-3"
                style={{ color: '#ff926b' }}
              >
                {episodeTitle}
              </div>
              <h2
                className="font-display text-4xl sm:text-6xl tracking-wider uppercase mb-8 leading-tight"
                style={{
                  color: '#ffffff',
                  textShadow: '0 4px 20px rgba(255, 79, 163, 0.42)',
                }}
              >
                {headline}
              </h2>
              <div className="space-y-6 text-lg sm:text-2xl font-bold leading-relaxed text-justify">
                {bodyText.split(/\n+/).map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <HoloStagePedestal label="Ocean Beach, Vice City" />

      {/* Editable Script Console */}
      <div className="sw-panel p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="font-display text-sm tracking-wider uppercase" style={{ color: 'var(--sw-primary)' }}>
            Customize Vice City Season Trailer Script
          </div>
          <button
            type="button"
            onClick={() => {
              setEpisodeTitle(autoScript.episodeLine);
              setHeadline(autoScript.headline);
              setBodyText(autoScript.body);
            }}
            className="sw-btn px-3 py-1 text-[11px] whitespace-nowrap"
          >
            Reset Auto-Generated Text
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-mono-tech mb-1" style={{ color: 'var(--sw-muted)' }}>
              Chapter Header
            </label>
            <input
              type="text"
              value={episodeTitle}
              onChange={(e) => setEpisodeTitle(e.target.value)}
              className="sw-input w-full px-3 py-2 font-mono-tech text-xs uppercase"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-mono-tech mb-1" style={{ color: 'var(--sw-muted)' }}>
              Trailer Headline
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="sw-input w-full px-3 py-2 font-mono-tech text-xs uppercase"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-mono-tech mb-1" style={{ color: 'var(--sw-muted)' }}>
            Season Story Paragraphs (auto-populated from Season {seasonIdx + 1} standings &amp; cups)
          </label>
          <textarea
            rows={4}
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            className="sw-input w-full p-3 text-xs leading-relaxed"
          />
        </div>
      </div>
    </div>
  );
};
