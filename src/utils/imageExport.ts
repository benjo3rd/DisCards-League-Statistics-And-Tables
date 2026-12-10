import type {
  ClubMeta,
  RaceMetric,
  StarWarsTheme,
} from '../types';
import {
  drawClubCrestCanvas,
  getClubMeta,
  preloadCustomEmblems,
} from './clubIdentity';
import type { RaceTimelineResult } from './analytics';
import { formatCoef, formatMoneyGained } from './analytics';
import {
  buildGlobalPaletteFromKeyframes,
  createStreamingGifEncoder,
  downloadBlob,
  yieldToMainThread,
} from './gifExport';

export interface StarWarsPalette {
  bg: string;
  bgDeep: string;
  bgStops: [string, string, string, string];
  bgAngleDeg: number;
  radialTopRight: string;
  radialBottomLeft: string;
  palmDark: string;
  palmSoft: string;
  headerBg: string;
  footerBg: string;
  panel: string;
  panelAlt: string;
  border: string;
  borderStrong: string;
  primary: string;
  holo: string;
  bright: string;
  num: string;
  muted: string;
  dim: string;
  promo: string;
  danger: string;
  glow: string;
  holoGlow: string;
  gold: string;
  silver: string;
  bronze: string;
  onPrimary: string;
  gridMajor: string;
  gridMinor: string;
  padRgb: [number, number, number];
}

/**
 * Exact 1:1 GTA 6 Menu Design System palettes matching src/index.css & StarbridgeBackdrop.tsx
 * across all three moods: Vice Plum (republic), Ocean Night (holonet), Sunset Dusk (empire).
 */
export const STAR_WARS_PALETTES: Record<StarWarsTheme, StarWarsPalette> = {
  republic: {
    bg: '#36194a',
    bgDeep: '#241033',
    bgStops: ['#321847', '#4b215e', '#6b2e74', '#7d367d'],
    bgAngleDeg: 128,
    radialTopRight: 'rgba(154, 68, 139, 0.62)',
    radialBottomLeft: 'rgba(34, 14, 52, 0.74)',
    palmDark: 'rgba(26, 9, 42, 0.36)',
    palmSoft: 'rgba(26, 9, 42, 0.22)',
    headerBg: 'rgba(44, 20, 62, 0.78)',
    footerBg: 'rgba(28, 12, 41, 0.55)',
    panel: 'rgba(34, 16, 48, 0.56)',
    panelAlt: 'rgba(42, 20, 58, 0.72)',
    border: 'rgba(255, 255, 255, 0.16)',
    borderStrong: 'rgba(255, 255, 255, 0.36)',
    primary: '#ffffff',
    holo: '#f0abfc',
    bright: '#ffffff',
    num: '#ffffff',
    muted: 'rgba(255, 255, 255, 0.66)',
    dim: 'rgba(255, 255, 255, 0.08)',
    promo: '#5ef2b3',
    danger: '#ff6b8b',
    glow: 'rgba(255, 255, 255, 0.18)',
    holoGlow: 'rgba(255, 255, 255, 0.24)',
    gold: '#fbbf24',
    silver: '#ffffff',
    bronze: '#f3d5ff',
    onPrimary: '#1c0d29',
    gridMajor: 'rgba(255, 255, 255, 0.12)',
    gridMinor: 'rgba(255, 255, 255, 0.07)',
    padRgb: [50, 24, 71],
  },
  holonet: {
    bg: '#17183a',
    bgDeep: '#0f1028',
    bgStops: ['#131433', '#1f204e', '#2f2868', '#3a3077'],
    bgAngleDeg: 132,
    radialTopRight: 'rgba(72, 66, 152, 0.56)',
    radialBottomLeft: 'rgba(12, 14, 38, 0.78)',
    palmDark: 'rgba(10, 10, 32, 0.44)',
    palmSoft: 'rgba(10, 10, 32, 0.28)',
    headerBg: 'rgba(20, 21, 50, 0.80)',
    footerBg: 'rgba(14, 15, 36, 0.58)',
    panel: 'rgba(18, 20, 46, 0.62)',
    panelAlt: 'rgba(24, 27, 60, 0.78)',
    border: 'rgba(255, 255, 255, 0.15)',
    borderStrong: 'rgba(255, 255, 255, 0.34)',
    primary: '#ffffff',
    holo: '#7dd3fc',
    bright: '#ffffff',
    num: '#ffffff',
    muted: 'rgba(226, 236, 255, 0.66)',
    dim: 'rgba(255, 255, 255, 0.08)',
    promo: '#5ef2b3',
    danger: '#ff6b8b',
    glow: 'rgba(125, 211, 252, 0.20)',
    holoGlow: 'rgba(125, 211, 252, 0.25)',
    gold: '#fbbf24',
    silver: '#ffffff',
    bronze: '#bae6fd',
    onPrimary: '#11132e',
    gridMajor: 'rgba(255, 255, 255, 0.12)',
    gridMinor: 'rgba(255, 255, 255, 0.07)',
    padRgb: [19, 20, 51],
  },
  empire: {
    bg: '#3b1730',
    bgDeep: '#260d1f',
    bgStops: ['#2b1224', '#4a1c38', '#6a2847', '#7d3250'],
    bgAngleDeg: 132,
    radialTopRight: 'rgba(168, 72, 98, 0.56)',
    radialBottomLeft: 'rgba(36, 11, 28, 0.78)',
    palmDark: 'rgba(26, 8, 22, 0.42)',
    palmSoft: 'rgba(26, 8, 22, 0.26)',
    headerBg: 'rgba(48, 18, 38, 0.80)',
    footerBg: 'rgba(32, 11, 26, 0.56)',
    panel: 'rgba(42, 16, 34, 0.58)',
    panelAlt: 'rgba(54, 21, 44, 0.74)',
    border: 'rgba(255, 255, 255, 0.16)',
    borderStrong: 'rgba(255, 255, 255, 0.36)',
    primary: '#ffffff',
    holo: '#fcd34d',
    bright: '#ffffff',
    num: '#ffffff',
    muted: 'rgba(255, 236, 224, 0.68)',
    dim: 'rgba(255, 255, 255, 0.08)',
    promo: '#5ef2b3',
    danger: '#ff6b7e',
    glow: 'rgba(252, 211, 77, 0.20)',
    holoGlow: 'rgba(252, 211, 77, 0.25)',
    gold: '#fbbf24',
    silver: '#ffffff',
    bronze: '#fde68a',
    onPrimary: '#260d1f',
    gridMajor: 'rgba(255, 255, 255, 0.12)',
    gridMinor: 'rgba(255, 255, 255, 0.07)',
    padRgb: [43, 18, 36],
  },
};

/* Exact bottom-right 3-palm silhouette SVG paths from StarbridgeBackdrop.tsx (viewBox 0 0 560 360) */
const PALM_SOFT_PATHS = [
  'M126 360 C128 318 134 274 142 232 L152 234 C144 276 139 318 138 360 Z',
  'M147 234 C122 224 94 228 68 244 C94 235 119 235 144 242 Z',
  'M146 230 C116 208 86 204 58 214 C88 212 115 218 142 236 Z',
  'M148 228 C132 198 112 180 86 172 C110 186 128 205 144 232 Z',
  'M150 227 C148 196 156 172 174 156 C160 176 154 200 154 230 Z',
  'M152 230 C176 206 204 198 232 204 C205 207 180 216 154 236 Z',
  'M151 236 C178 228 206 234 230 252 C204 242 178 239 152 243 Z',
  'M145 240 C124 252 104 270 92 294 C108 274 126 258 148 246 Z',
  'M152 241 C172 256 188 276 196 300 C182 280 168 262 150 247 Z',
];

const PALM_DARK_PATHS = [
  // Center tall hero palm tree
  'M294 360 C296 290 302 222 314 148 L330 150 C318 222 314 290 314 360 Z',
  'M322 148 C286 130 242 128 198 148 C242 138 282 142 318 156 Z',
  'M320 144 C278 106 232 94 184 104 C230 105 274 120 316 150 Z',
  'M321 140 C296 96 264 68 224 54 C260 76 288 104 316 146 Z',
  'M324 138 C318 90 326 52 346 22 C332 58 328 96 329 140 Z',
  'M327 140 C354 96 388 70 432 58 C392 78 360 104 331 146 Z',
  'M329 144 C372 110 418 102 464 114 C418 113 374 124 332 152 Z',
  'M328 150 C368 140 410 148 446 174 C408 158 368 154 330 158 Z',
  'M320 154 C284 166 250 190 226 224 C254 198 286 176 322 162 Z',
  'M328 156 C362 174 390 202 406 238 C384 208 358 184 326 164 Z',
  'M318 158 C294 188 276 222 268 258 C282 226 298 194 322 166 Z',
  // Right medium-tall leaning palm tree
  'M478 360 C474 306 476 254 486 198 L500 200 C490 256 490 308 494 360 Z',
  'M492 198 C458 182 420 182 384 200 C422 191 456 194 488 206 Z',
  'M490 194 C454 164 416 154 374 164 C414 164 452 176 488 202 Z',
  'M492 190 C472 152 446 128 412 116 C444 134 466 158 488 196 Z',
  'M494 188 C492 148 502 116 522 92 C508 122 500 154 499 190 Z',
  'M498 192 C522 158 544 142 560 136 L560 152 C540 160 518 176 501 198 Z',
  'M498 198 C524 186 546 186 560 192 L560 206 C542 198 520 198 499 205 Z',
  'M490 204 C458 216 430 238 412 268 C436 244 462 224 492 212 Z',
  'M496 206 C524 222 544 244 556 274 C540 248 520 228 496 214 Z',
];

const PALM_COCONUTS: [number, number, number][] = [
  [318, 158, 5],
  [326, 160, 5.5],
  [322, 165, 4.5],
  [491, 208, 4.5],
  [497, 210, 4.5],
];

let cachedPalmPaths: { soft: Path2D[]; dark: Path2D[] } | null = null;
function getPalmPath2Ds(): { soft: Path2D[]; dark: Path2D[] } | null {
  if (typeof Path2D === 'undefined') return null;
  if (!cachedPalmPaths) {
    cachedPalmPaths = {
      soft: PALM_SOFT_PATHS.map((d) => new Path2D(d)),
      dark: PALM_DARK_PATHS.map((d) => new Path2D(d)),
    };
  }
  return cachedPalmPaths;
}

function createHiDpiCanvas(width: number, height: number, scale = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  return { canvas, ctx };
}

export function clipText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

/**
 * Crisp 2px-radius GTA 6 architectural rectangle path (matching .sw-panel & buttons).
 */
export function traceSharpRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 2
) {
  const r = Math.min(Math.max(0, radius), w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Paints the exact website GTA 6 background:
 * velvety diagonal wash + top-right atmospheric glow + bottom-left depth vignette
 * + authentic bottom-right 3-palm tropical silhouette grove.
 */
export function drawViceCityBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: StarWarsTheme
) {
  const c = STAR_WARS_PALETTES[theme];

  // 1. Diagonal linear gradient matching CSS `linear-gradient(128deg/132deg, ...)`
  const rad = ((c.bgAngleDeg - 90) * Math.PI) / 180;
  const dx = Math.cos(rad) * (w * 0.55);
  const dy = Math.sin(rad) * (h * 0.55);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const baseGrad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  baseGrad.addColorStop(0, c.bgStops[0]);
  baseGrad.addColorStop(0.44, c.bgStops[1]);
  baseGrad.addColorStop(0.8, c.bgStops[2]);
  baseGrad.addColorStop(1, c.bgStops[3]);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. Top-right velvety atmospheric radial glow
  const topRight = ctx.createRadialGradient(
    w * 0.82,
    h * 0.08,
    10,
    w * 0.82,
    h * 0.08,
    Math.max(w, h) * 0.72
  );
  topRight.addColorStop(0, c.radialTopRight);
  topRight.addColorStop(0.66, 'rgba(0, 0, 0, 0)');
  topRight.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topRight;
  ctx.fillRect(0, 0, w, h);

  // 3. Bottom-left subtle plum shadow vignette
  const bottomLeft = ctx.createRadialGradient(
    w * 0.14,
    h * 0.92,
    10,
    w * 0.14,
    h * 0.92,
    Math.max(w, h) * 0.62
  );
  bottomLeft.addColorStop(0, c.radialBottomLeft);
  bottomLeft.addColorStop(0.68, 'rgba(0, 0, 0, 0)');
  bottomLeft.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bottomLeft;
  ctx.fillRect(0, 0, w, h);

  // 4. Exact bottom-right 3-palm tropical silhouette cluster
  const palms = getPalmPath2Ds();
  if (palms) {
    ctx.save();
    const scale = Math.min(w * 0.44 / 560, h * 0.52 / 360);
    const palmW = 560 * scale;
    const palmH = 360 * scale;
    ctx.translate(w - palmW + 6, h - palmH + 4);
    ctx.scale(scale, scale);

    ctx.fillStyle = c.palmSoft;
    for (const p of palms.soft) {
      ctx.fill(p);
    }

    ctx.fillStyle = c.palmDark;
    for (const p of palms.dark) {
      ctx.fill(p);
    }
    for (const [px, py, pr] of PALM_COCONUTS) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawWantedStarsCanvas(
  ctx: CanvasRenderingContext2D,
  startX: number,
  cy: number,
  stars: number,
  r = 5.2,
  maxStars = 6
) {
  ctx.save();
  const clamped = Math.max(0, Math.min(maxStars, stars));
  for (let i = 0; i < maxStars; i++) {
    const cx = startX + i * (r * 2.35);
    const active = i < clamped;
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const ang = (p * Math.PI) / 5 - Math.PI / 2;
      const rad = p % 2 === 0 ? r : r * 0.46;
      const px = cx + Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      if (p === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = active ? '#ffffff' : 'rgba(18, 10, 28, 0.55)';
    ctx.fill();
    ctx.strokeStyle = active ? '#12081c' : 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
}



/**
 * Renders a pre-baked tiny sprite canvas for each club crest so 33 FPS multi-hundred-frame
 * exports draw crests cleanly in microseconds instead of re-stroking vector shields every frame.
 */
export function buildClubCrestSpriteCache(
  clubs: Iterable<string>,
  radius: number,
  clubMeta?: Record<string, ClubMeta>
): Map<string, HTMLCanvasElement> {
  const cache = new Map<string, HTMLCanvasElement>();
  const pad = 4;
  const size = Math.ceil((radius + pad) * 2);
  const center = size / 2;

  for (const club of clubs) {
    if (cache.has(club)) continue;
    const sprite = document.createElement('canvas');
    sprite.width = size;
    sprite.height = size;
    const sctx = sprite.getContext('2d');
    if (sctx) {
      const meta = getClubMeta(club, clubMeta);
      drawClubCrestCanvas(sctx, center, center, radius, meta);
    }
    cache.set(club, sprite);
  }
  return cache;
}

/**
 * Renders a single Bar Chart Race frame using a pre-baked static Vice City backdrop
 * and cached club crest sprites for ultra-fast 33 FPS canvas rendering.
 */
function drawBarRaceFrameFast(
  ctx: CanvasRenderingContext2D,
  backdropCanvas: HTMLCanvasElement,
  crestCache: Map<string, HTMLCanvasElement>,
  w: number,
  h: number,
  theme: StarWarsTheme,
  metricLabel: string,
  seasonNumber: number,
  progressRatio: number,
  items: { club: string; val: number; yRank: number; rankIndex: number }[],
  maxVal: number,
  clubMeta?: Record<string, ClubMeta>,
  isCurrency = false
) {
  const c = STAR_WARS_PALETTES[theme];

  // Blit pre-rendered static Vice City wash, palm silhouettes, header shell, panel frame, grid & footer
  ctx.drawImage(backdropCanvas, 0, 0);

  const topBarH = 52;
  const footerH = 32;
  const panelX = 24;
  const panelY = topBarH + 16;
  const panelW = w - 48;
  const panelH = h - panelY - footerH - 14;
  const panelHeaderH = 38;

  // Dynamic Top Bar: Active solid-white GTA 6 SZN badge + metric label
  ctx.save();
  const sznText = `SZN ${seasonNumber}`;
  ctx.font = '700 17px "Barlow Condensed", sans-serif';
  const sznTextW = ctx.measureText(sznText).width;
  const badgeW = Math.max(76, sznTextW + 26);
  const badgeH = 28;
  const badgeX = w - 28 - badgeW;
  const badgeY = (topBarH - badgeH) / 2;

  traceSharpRect(ctx, badgeX, badgeY, badgeW, badgeH, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.fillStyle = c.onPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sznText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '700 14px "Barlow Condensed", sans-serif';
  ctx.fillText(metricLabel.toUpperCase(), badgeX - 16, topBarH / 2 + 0.5);

  // Dynamic Panel Header Left Copy
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText(
    `TOP 10 RANKINGS · CUMULATIVE THROUGH SEASON ${seasonNumber}`,
    panelX + 16,
    panelY + panelHeaderH / 2
  );
  ctx.restore();

  // Inner Chart Stage Geometry
  const stageTop = panelY + panelHeaderH + 10;
  const progressBarH = 4;
  const progressBarY = panelY + panelH - 14;
  const stageBottom = progressBarY - 12;
  const stageH = stageBottom - stageTop;
  const rowPitch = stageH / 10;
  const barH = Math.min(28, Math.max(22, Math.round(rowPitch - 12)));

  const rankX = panelX + 26;
  const crestX = panelX + 244;
  const nameRightX = crestX - 18;
  const maxNameW = nameRightX - (rankX + 18);
  const trackX = crestX + 20;
  const valueReserve = isCurrency ? 116 : 86;
  const trackW = panelX + panelW - 20 - trackX - valueReserve;

  // Oversized GTA 6 condensed Season watermark
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.font = '700 102px "Barlow Condensed", sans-serif';
  ctx.fillText(`S${seasonNumber}`, panelX + panelW - 24, stageBottom - 12);
  ctx.restore();

  // Render Top 10 Rows
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.yRank > 9.95 || item.val <= 0) continue;
    const rowTop = stageTop + item.yRank * rowPitch;
    const rowCy = rowTop + rowPitch / 2;
    const barTop = Math.round(rowCy - barH / 2);
    const isLeader = item.rankIndex === 0;
    const ratio = Math.max(0.02, item.val / Math.max(maxVal, 1));
    const barW = Math.max(10, Math.round(ratio * trackW));

    const meta = getClubMeta(item.club, clubMeta);

    ctx.save();
    // Tabular rank number (01..10)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillStyle =
      item.rankIndex === 0
        ? c.gold
        : item.rankIndex < 3
          ? '#ffffff'
          : 'rgba(255, 255, 255, 0.56)';
    const rankStr = item.rankIndex + 1 < 10 ? `0${item.rankIndex + 1}` : String(item.rankIndex + 1);
    ctx.fillText(rankStr, rankX, rowCy + 0.5);

    // Right-aligned uppercase club name
    ctx.textAlign = 'right';
    ctx.font = '700 12.5px "JetBrains Mono", monospace';
    ctx.fillStyle = isLeader ? '#ffffff' : 'rgba(255, 255, 255, 0.92)';
    ctx.fillText(clipText(ctx, item.club.toUpperCase(), maxNameW), nameRightX, rowCy + 0.5);

    // Cached Club Crest Sprite
    const sprite = crestCache.get(item.club);
    if (sprite) {
      ctx.drawImage(sprite, Math.round(crestX - sprite.width / 2), Math.round(rowCy - sprite.height / 2));
    } else {
      drawClubCrestCanvas(ctx, crestX, rowCy, 10.5, meta);
    }

    // Sharp 2px bar
    traceSharpRect(ctx, trackX + 1, barTop, barW, barH, 2);
    if (isLeader) {
      const leaderGrad = ctx.createLinearGradient(trackX + 1, barTop, trackX + 1 + barW, barTop);
      leaderGrad.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
      leaderGrad.addColorStop(0.68, 'rgba(255, 255, 255, 0.86)');
      leaderGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = leaderGrad;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      const barGrad = ctx.createLinearGradient(trackX + 1, barTop, trackX + 1 + barW, barTop);
      barGrad.addColorStop(0, `${meta.secondaryColor}b3`);
      barGrad.addColorStop(1, meta.primaryColor);
      ctx.fillStyle = barGrad;
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(trackX + 2, barTop + 1, Math.max(0, barW - 2), 1);

      traceSharpRect(ctx, trackX + 1, barTop, barW, barH, 2);
      ctx.strokeStyle = meta.primaryColor;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Crisp tabular value label right after bar tip
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const valStr = isCurrency ? formatMoneyGained(item.val) : formatCoef(item.val);
    if (isCurrency) {
      ctx.font = '700 21px "Barlow Condensed", sans-serif';
      ctx.shadowColor = 'rgba(16, 6, 26, 0.55)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(valStr, trackX + barW + 12, rowCy + 0.5);
    } else {
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.shadowColor = 'rgba(18, 6, 28, 0.40)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 1;
      ctx.fillStyle = isLeader ? '#ffffff' : 'rgba(255, 255, 255, 0.94)';
      ctx.fillText(valStr, trackX + barW + 12, rowCy + 0.5);
    }
    ctx.restore();
  }

  // Hairline Timeline Progress Bar Fill
  const railX = panelX + 16;
  const railW = panelW - 32;
  const clampedProg = Math.max(0, Math.min(1, progressRatio));
  const fillW = Math.max(clampedProg > 0 ? 6 : 0, Math.round(railW * clampedProg));
  if (fillW > 0) {
    ctx.save();
    traceSharpRect(ctx, railX, progressBarY, fillW, progressBarH, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }
}

function buildBarRaceStaticBackdrop(
  w: number,
  h: number,
  theme: StarWarsTheme,
  isCurrency: boolean
): HTMLCanvasElement {
  const c = STAR_WARS_PALETTES[theme];
  const { canvas, ctx } = createHiDpiCanvas(w, h, 1);

  drawViceCityBackground(ctx, w, h, theme);

  // Top Bar Shell
  const topBarH = 52;
  ctx.fillStyle = c.headerBg;
  ctx.fillRect(0, 0, w, topBarH);
  ctx.fillStyle = c.border;
  ctx.fillRect(0, topBarH - 1, w, 1);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px "Barlow Condensed", sans-serif';
  const brandTitle = 'VICE CITY ARCHIVES';
  ctx.fillText(brandTitle, 28, topBarH / 2 + 0.5);
  const brandW = ctx.measureText(brandTitle).width;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(28 + brandW + 14, 15, 1, 22);

  ctx.fillStyle = c.muted;
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText('BAR CHART RACE', 28 + brandW + 28, topBarH / 2 + 0.5);

  // Panel Frame
  const footerH = 32;
  const panelX = 24;
  const panelY = topBarH + 16;
  const panelW = w - 48;
  const panelH = h - panelY - footerH - 14;
  const panelHeaderH = 38;

  traceSharpRect(ctx, panelX, panelY, panelW, panelH, 2);
  ctx.fillStyle = c.panel;
  ctx.fill();

  ctx.save();
  traceSharpRect(ctx, panelX, panelY, panelW, panelH, 2);
  ctx.clip();
  ctx.fillStyle = c.panelAlt;
  ctx.fillRect(panelX, panelY, panelW, panelHeaderH);
  ctx.fillStyle = c.border;
  ctx.fillRect(panelX, panelY + panelHeaderH - 1, panelW, 1);
  ctx.restore();

  traceSharpRect(ctx, panelX, panelY, panelW, panelH, 2);
  ctx.strokeStyle = c.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = c.muted;
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText(
    isCurrency ? 'CUMULATIVE NET WORTH ($)' : 'ALL-TIME CUMULATIVE STANDINGS',
    panelX + panelW - 16,
    panelY + panelHeaderH / 2
  );

  // Vertical hairline grid lines & axes
  const stageTop = panelY + panelHeaderH + 10;
  const progressBarH = 4;
  const progressBarY = panelY + panelH - 14;
  const stageBottom = progressBarY - 12;
  const crestX = panelX + 244;
  const trackX = crestX + 20;
  const valueReserve = isCurrency ? 116 : 86;
  const trackW = panelX + panelW - 20 - trackX - valueReserve;

  ctx.strokeStyle = c.gridMinor;
  ctx.lineWidth = 1;
  for (let g = 1; g <= 4; g++) {
    const gx = Math.round(trackX + (trackW * g) / 4) + 0.5;
    ctx.beginPath();
    ctx.moveTo(gx, stageTop);
    ctx.lineTo(gx, stageBottom);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.beginPath();
  ctx.moveTo(Math.round(trackX) + 0.5, stageTop);
  ctx.lineTo(Math.round(trackX) + 0.5, stageBottom);
  ctx.lineTo(panelX + panelW - 18, stageBottom);
  ctx.stroke();

  // Progress rail track
  traceSharpRect(ctx, panelX + 16, progressBarY, panelW - 32, progressBarH, 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fill();

  // Footer strip
  const footerY = h - footerH;
  ctx.fillStyle = c.footerBg;
  ctx.fillRect(0, footerY, w, footerH);
  ctx.fillStyle = c.border;
  ctx.fillRect(0, footerY, w, 1);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = c.muted;
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillText('VICE CITY ELITE · PORT GELLHORN REGIONAL', 28, footerY + footerH / 2 + 0.5);

  ctx.textAlign = 'right';
  ctx.fillStyle = c.muted;
  ctx.font = '600 12px "Barlow Condensed", sans-serif';
  ctx.fillText('OCEAN BEACH, VICE CITY', w - 28, footerY + footerH / 2 + 0.5);

  return canvas;
}

/**
 * Silky-smooth 33 FPS (~30ms delay) flicker-free Global Palette animated GIF exporter
 * for Bar Chart Race — matches the live Vice City website 1:1.
 */
export async function exportBarRaceGif(
  timeline: RaceTimelineResult,
  metric: RaceMetric,
  metricLabel: string,
  startSzn: number,
  endSzn: number,
  speedMs: number,
  theme: StarWarsTheme,
  onProgress?: (percent: number) => void,
  clubMeta?: Record<string, ClubMeta>
): Promise<void> {
  await document.fonts.ready;
  await preloadCustomEmblems(clubMeta);

  const w = 960;
  const h = 610;
  const isCurrency = metric === 'coefficient';
  const { canvas, ctx } = createHiDpiCanvas(w, h, 1);

  const totalSeasons = Math.max(1, endSzn - startSzn + 1);
  const transitions = Math.max(0, totalSeasons - 1);

  // Target rock-steady 33.3 FPS (30ms GIF centisecond frame cadence)
  const frameDelayMs = 30;
  const idealSubSteps = Math.max(8, Math.round(speedMs / frameDelayMs));
  // Keep total frame budget crisp & snappy even on 50+ season mega-archives while staying 33 FPS
  const maxTotalFrames = 620;
  const subSteps =
    transitions === 0
      ? 1
      : Math.max(6, Math.min(idealSubSteps, Math.floor(maxTotalFrames / transitions)));

  // Pre-compute ranked snapshot per season once
  const rankedBySeason = new Map<
    number,
    {
      sorted: { club: string; val: number }[];
      map: Map<string, { val: number; rank: number }>;
      maxVal: number;
    }
  >();

  const activeClubsSet = new Set<string>();
  for (let szn = startSzn; szn <= endSzn; szn++) {
    const sorted = timeline.clubs
      .map((club) => ({
        club,
        val: timeline.data[club]?.[szn]?.[metric] ?? 0,
      }))
      .filter((x) => x.val > 0)
      .sort((a, b) => b.val - a.val || a.club.localeCompare(b.club));

    const map = new Map<string, { val: number; rank: number }>();
    sorted.forEach((item, rank) => {
      map.set(item.club, { val: item.val, rank });
      if (rank < 12) activeClubsSet.add(item.club);
    });
    rankedBySeason.set(szn, {
      sorted,
      map,
      maxVal: Math.max(sorted[0]?.val ?? 1, 1),
    });
  }

  // Pre-bake static backdrop & crest sprites once
  const backdropCanvas = buildBarRaceStaticBackdrop(w, h, theme, isCurrency);
  const crestCache = buildClubCrestSpriteCache(activeClubsSet, 10.5, clubMeta);

  // Smooth cubic-bezier-like easing for overtakes & linear-blended value growth
  const easeOvertake = (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const renderAt = (szn: number, rawT: number, hasNext: boolean) => {
    const curr = rankedBySeason.get(szn)!;
    const next = hasNext ? rankedBySeason.get(szn + 1)! : curr;
    const tRank = easeOvertake(rawT);
    const tVal = rawT;

    const candidateClubs = new Set<string>();
    curr.sorted.slice(0, 12).forEach((x) => candidateClubs.add(x.club));
    next.sorted.slice(0, 12).forEach((x) => candidateClubs.add(x.club));

    const interpItems: { club: string; val: number; yRank: number; rankIndex: number }[] = [];
    candidateClubs.forEach((club) => {
      const a = curr.map.get(club);
      const b = next.map.get(club);
      const valA = a?.val ?? 0;
      const valB = b?.val ?? valA;
      const rankA = a ? Math.min(a.rank, 11) : 11;
      const rankB = b ? Math.min(b.rank, 11) : 11;
      const val = valA + (valB - valA) * tVal;
      const yRank = rankA + (rankB - rankA) * tRank;
      if (val > 0 && yRank < 10.2) {
        interpItems.push({ club, val, yRank, rankIndex: Math.round(yRank) });
      }
    });

    interpItems.sort((a, b) => b.val - a.val || a.club.localeCompare(b.club));
    for (let i = 0; i < interpItems.length; i++) {
      interpItems[i].rankIndex = i;
    }

    const interpMax = Math.max(
      curr.maxVal + (next.maxVal - curr.maxVal) * tVal,
      interpItems[0]?.val ?? 1,
      1
    );
    const progress =
      totalSeasons <= 1 ? 1 : (szn - startSzn + (hasNext ? rawT : 0)) / (totalSeasons - 1);

    // Display season flips cleanly at the halfway point of each transition for snappy reading
    const displaySzn = hasNext && rawT >= 0.85 ? szn + 2 : szn + 1;

    drawBarRaceFrameFast(
      ctx,
      backdropCanvas,
      crestCache,
      w,
      h,
      theme,
      metricLabel,
      displaySzn,
      progress,
      interpItems,
      interpMax,
      clubMeta,
      isCurrency
    );
  };

  // Phase 1 (0–8%): Sample representative keyframes to lock a flicker-free 256-color Global Palette
  const keySampleCount = Math.min(6, Math.max(2, totalSeasons));
  const sampleRgbas: Uint8ClampedArray[] = [];
  for (let k = 0; k < keySampleCount; k++) {
    const ratio = keySampleCount <= 1 ? 0 : k / (keySampleCount - 1);
    const sampleSzn = startSzn + Math.round(ratio * transitions);
    renderAt(sampleSzn, sampleSzn < endSzn ? 0.5 : 1, sampleSzn < endSzn);
    sampleRgbas.push(new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data));
  }

  const pinnedHexColors: string[] = ['#ffffff', '#fbbf24', '#5ef2b3', '#ff6b8b'];
  activeClubsSet.forEach((club) => {
    const meta = getClubMeta(club, clubMeta);
    pinnedHexColors.push(meta.primaryColor, meta.secondaryColor);
  });

  const globalPalette = buildGlobalPaletteFromKeyframes(sampleRgbas, {
    maxColors: 256,
    pinnedHexColors,
  });
  if (onProgress) onProgress(8);
  await yieldToMainThread();

  // Phase 2 (8–100%): Stream every 33 FPS frame directly into GIF encoder (zero RAM bloat)
  const writer = createStreamingGifEncoder(w, h, globalPalette);
  const totalFrames = transitions * subSteps + 1;
  let frameIdx = 0;

  for (let szn = startSzn; szn <= endSzn; szn++) {
    const hasNext = szn < endSzn;
    const stepsForSeason = hasNext ? subSteps : 1;

    for (let step = 0; step < stepsForSeason; step++) {
      const rawT = hasNext ? step / subSteps : 1;
      renderAt(szn, rawT, hasNext);

      const img = ctx.getImageData(0, 0, w, h);
      const delay = !hasNext
        ? 2200
        : step === 0 && szn === startSzn
          ? 500
          : frameDelayMs;

      writer.addFrame(img.data, delay);
      frameIdx++;

      if (frameIdx % 4 === 0 || frameIdx === totalFrames) {
        if (onProgress) {
          onProgress(8 + Math.round((frameIdx / totalFrames) * 92));
        }
        await yieldToMainThread();
      }
    }
  }

  const blob = writer.finish();
  const slug = metric.replace(/_/g, '-');
  downloadBlob(blob, `vice-city-race-${slug}-s${startSzn + 1}-to-s${endSzn + 1}.gif`);
}
