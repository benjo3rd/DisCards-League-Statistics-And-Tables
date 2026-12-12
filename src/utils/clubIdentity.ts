import type { ClubEmblemId, ClubMeta, GalacticSector } from '../types';

export const CLUB_EMBLEM_OPTIONS: { id: ClubEmblemId; label: string }[] = [
  { id: 'sunburst', label: 'Checkered Flag' },
  { id: 'starbird', label: 'Aero Wing' },
  { id: 'cog', label: 'Carbon Wheel' },
  { id: 'mythosaur', label: 'World Crown' },
  { id: 'saber', label: 'Apex Chevron' },
  { id: 'wing', label: 'F1 Nosecone' },
  { id: 'nova', label: 'FIA Star' },
  { id: 'citadel', label: 'Pit Gantry' },
  { id: 'trident', label: 'Laurel Wreath' },
  { id: 'crest', label: 'Racing Shield' },
];

export const GALACTIC_SECTORS: GalacticSector[] = [
  'Core Worlds',
  'Mid Rim',
  'Outer Rim',
  'Hutt Space',
  'Unknown Regions',
];

/** Maps internal sector keys cleanly to FIA Motorsport Racing Regions for display */
export const SECTOR_DISPLAY_NAMES: Record<GalacticSector, string> = {
  'Core Worlds': 'United Kingdom',
  'Mid Rim': 'Italy & Monaco',
  'Outer Rim': 'Central Europe',
  'Hutt Space': 'Americas',
  'Unknown Regions': 'Asia-Pacific',
};

export function getDistrictLabel(sector: GalacticSector | string): string {
  return (SECTOR_DISPLAY_NAMES as Record<string, string>)[sector] || sector;
}

export const STAR_WARS_PLANETS: { planet: string; sector: GalacticSector }[] = [
  { planet: 'Silverstone', sector: 'Core Worlds' },
  { planet: 'Brackley', sector: 'Core Worlds' },
  { planet: 'Milton Keynes', sector: 'Core Worlds' },
  { planet: 'Woking', sector: 'Core Worlds' },
  { planet: 'Enstone', sector: 'Core Worlds' },
  { planet: 'Grove', sector: 'Core Worlds' },
  { planet: 'Maranello', sector: 'Mid Rim' },
  { planet: 'Faenza', sector: 'Mid Rim' },
  { planet: 'Modena', sector: 'Mid Rim' },
  { planet: 'Monza', sector: 'Mid Rim' },
  { planet: 'Imola', sector: 'Mid Rim' },
  { planet: 'Monte Carlo', sector: 'Mid Rim' },
  { planet: 'Hinwil', sector: 'Outer Rim' },
  { planet: 'Stuttgart', sector: 'Outer Rim' },
  { planet: 'Ingolstadt', sector: 'Outer Rim' },
  { planet: 'Viry-Châtillon', sector: 'Outer Rim' },
  { planet: 'Le Mans', sector: 'Outer Rim' },
  { planet: 'Spa-Francorchamps', sector: 'Outer Rim' },
  { planet: 'Nürburg', sector: 'Outer Rim' },
  { planet: 'Zandvoort', sector: 'Outer Rim' },
  { planet: 'Spielberg', sector: 'Outer Rim' },
  { planet: 'Barcelona', sector: 'Outer Rim' },
  { planet: 'Munich', sector: 'Outer Rim' },
  { planet: 'Indianapolis', sector: 'Hutt Space' },
  { planet: 'Kannapolis', sector: 'Hutt Space' },
  { planet: 'Austin', sector: 'Hutt Space' },
  { planet: 'Suzuka', sector: 'Unknown Regions' },
  { planet: 'Sakura', sector: 'Unknown Regions' },
  { planet: 'Melbourne', sector: 'Unknown Regions' },
  { planet: 'Marina Bay', sector: 'Unknown Regions' },
];

export const LEONIDA_NEIGHBORHOODS = STAR_WARS_PLANETS;

const LEGACY_LOCATION_TO_F1: Record<string, string> = {
  // Legacy Star Wars planets -> F1 Factory HQs
  Coruscant: 'Silverstone',
  Corellia: 'Brackley',
  Alderaan: 'Milton Keynes',
  Chandrila: 'Woking',
  Kuat: 'Enstone',
  'Hosnian Prime': 'Grove',
  Naboo: 'Maranello',
  Kashyyyk: 'Faenza',
  Malastare: 'Modena',
  Iridonia: 'Monza',
  'Ord Mantell': 'Imola',
  Bothawui: 'Monte Carlo',
  Tatooine: 'Hinwil',
  Mandalore: 'Stuttgart',
  Bespin: 'Ingolstadt',
  Lothal: 'Viry-Châtillon',
  Scarif: 'Le Mans',
  Mustafar: 'Spa-Francorchamps',
  'Mon Cala': 'Nürburg',
  Ryloth: 'Zandvoort',
  Dathomir: 'Spielberg',
  Kamino: 'Barcelona',
  Geonosis: 'Munich',
  'Nal Hutta': 'Indianapolis',
  'Nar Shaddaa': 'Kannapolis',
  Toydaria: 'Austin',
  Exegol: 'Suzuka',
  Ilum: 'Sakura',
  Csilla: 'Melbourne',
  'Ahch-To': 'Marina Bay',
  // Legacy Vice City / Leonida neighborhoods -> F1 Factory HQs
  'Ocean Beach': 'Silverstone',
  'Starfish Island': 'Brackley',
  'Washington Beach': 'Milton Keynes',
  'Vice Point': 'Woking',
  'Prawn Island': 'Enstone',
  'Leaf Links': 'Grove',
  'Downtown Vice': 'Maranello',
  'Little Cuba': 'Faenza',
  'Little Haiti': 'Modena',
  Viceport: 'Monza',
  'Escobar Intl': 'Imola',
  'Wynwood Strip': 'Monte Carlo',
  'Port Gellhorn': 'Hinwil',
  'Kelly County': 'Stuttgart',
  Ambrosia: 'Ingolstadt',
  Redhill: 'Viry-Châtillon',
  'Sundown Strip': 'Le Mans',
  Fairyland: 'Spa-Francorchamps',
  'Leonard County': 'Nürburg',
  Yorktown: 'Zandvoort',
  'Mount Kalaga': 'Spielberg',
  Hamlet: 'Barcelona',
  'Catalina Heights': 'Munich',
  'Vice Keys': 'Indianapolis',
  'Gator Keys': 'Kannapolis',
  'Coral Reef Marina': 'Austin',
  Grassrivers: 'Suzuka',
  'Waning Sands': 'Sakura',
  'Cypress Flats': 'Melbourne',
  'Leonida Bayou': 'Marina Bay',
};

export function normalizeLocationName(name: string): string {
  return LEGACY_LOCATION_TO_F1[name] || name;
}

/** Iconic Formula 1 & motorsport constructor livery color pairs */
export const CLUB_COLOR_PRESETS: [string, string][] = [
  ['#e10600', '#f5c542'], // Scuderia Rosso & Gold
  ['#ff8000', '#e5e7eb'], // Papaya & Silver
  ['#00d2be', '#d1d5db'], // Silver Arrows Teal
  ['#3671c6', '#e10600'], // Milton Keynes Blue & Scarlet
  ['#229971', '#d9f99d'], // British Racing Green & Lime
  ['#0093cc', '#ff87bc'], // Alpine Blue & Pink
  ['#1d4ed8', '#38bdf8'], // Grove Royal Blue & Cyan
  ['#f4f6fa', '#e10600'], // Carbon White & Scarlet
  ['#52e252', '#d1d5db'], // Hinwil Neon Green & Steel
  ['#6692ff', '#f5c542'], // Faenza Cobalt & Gold
  ['#f5c542', '#e5e7eb'], // Championship Gold & Chrome
  ['#38bdf8', '#f8fafc'], // Le Mans Endurance Blue & White
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

/**
 * Resolves a constructor's emblem, livery colors, Factory HQ, and racing region.
 * Automatically translates any legacy saved Star Wars or Leonida names to F1 Factory HQs.
 */
export function getClubMeta(
  clubName: string,
  customMap?: Record<string, ClubMeta>
): ClubMeta {
  const key = clubName.trim().toUpperCase();
  if (customMap && customMap[key]) {
    const saved = customMap[key];
    return {
      ...saved,
      planet: normalizeLocationName(saved.planet),
    };
  }
  const h = hashString(key || 'FIA');
  const emblem = CLUB_EMBLEM_OPTIONS[h % CLUB_EMBLEM_OPTIONS.length].id;
  const [primaryColor, secondaryColor] =
    CLUB_COLOR_PRESETS[(h >>> 4) % CLUB_COLOR_PRESETS.length];
  const world = STAR_WARS_PLANETS[(h >>> 8) % STAR_WARS_PLANETS.length];
  return {
    emblem,
    primaryColor,
    secondaryColor,
    planet: world.planet,
    sector: world.sector,
  };
}

const customEmblemImgCache = new Map<string, HTMLImageElement>();

/**
 * Warms and returns a cached HTMLImageElement for a constructor's custom data:image/* URL
 * so synchronous canvas renderers (PNG/GIF exports) draw it immediately.
 */
export function getCachedEmblemImage(dataUrl?: string): HTMLImageElement | null {
  if (!dataUrl || typeof Image === 'undefined') return null;
  let img = customEmblemImgCache.get(dataUrl);
  if (!img) {
    img = new Image();
    img.src = dataUrl;
    customEmblemImgCache.set(dataUrl, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export type LogoContrastTier = 'dark' | 'mid' | 'light';

const logoContrastCache = new Map<string, LogoContrastTier>();

/** Synchronous cache lookup for a logo's precomputed dark-surface contrast tier. */
export function getCachedLogoContrast(dataUrl?: string): LogoContrastTier | null {
  if (!dataUrl) return null;
  return logoContrastCache.get(dataUrl) ?? null;
}

/**
 * Measures visible-pixel and outer-edge perceived luminance on a tiny 24x24 offscreen
 * canvas so dark or dark-bordered logos automatically get an alpha-hugging silhouette
 * glow on dark carbon surfaces while bright crests stay crisp and untouched.
 */
export function analyzeLogoContrast(
  dataUrl: string,
  imgEl?: HTMLImageElement | null
): LogoContrastTier {
  const existing = logoContrastCache.get(dataUrl);
  if (existing) return existing;

  const img = imgEl || getCachedEmblemImage(dataUrl);
  if (
    !img ||
    !img.complete ||
    img.naturalWidth <= 0 ||
    img.naturalHeight <= 0 ||
    typeof document === 'undefined'
  ) {
    return 'mid';
  }

  try {
    const size = 24;
    const pad = 2;
    const inner = size - pad * 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      logoContrastCache.set(dataUrl, 'mid');
      return 'mid';
    }

    const scale = Math.min(inner / img.naturalWidth, inner / img.naturalHeight);
    const dw = Math.max(1, img.naturalWidth * scale);
    const dh = Math.max(1, img.naturalHeight * scale);
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);

    const { data } = ctx.getImageData(0, 0, size, size);
    const alphaAt = (x: number, y: number) =>
      x < 0 || y < 0 || x >= size || y >= size ? 0 : data[(y * size + x) * 4 + 3];

    let visibleCount = 0;
    let totalLum = 0;
    let darkPixels = 0;
    let edgeCount = 0;
    let edgeLum = 0;
    let darkEdgePixels = 0;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const a = data[idx + 3];
        if (a < 48) continue;

        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

        visibleCount += 1;
        totalLum += lum;
        if (lum < 0.24) darkPixels += 1;

        const isEdge =
          alphaAt(x - 1, y) < 48 ||
          alphaAt(x + 1, y) < 48 ||
          alphaAt(x, y - 1) < 48 ||
          alphaAt(x, y + 1) < 48;

        if (isEdge) {
          edgeCount += 1;
          edgeLum += lum;
          if (lum < 0.28) darkEdgePixels += 1;
        }
      }
    }

    let tier: LogoContrastTier = 'light';
    if (visibleCount > 0) {
      const avgLum = totalLum / visibleCount;
      const darkShare = darkPixels / visibleCount;
      const avgEdgeLum = edgeCount > 0 ? edgeLum / edgeCount : avgLum;
      const darkEdgeShare = edgeCount > 0 ? darkEdgePixels / edgeCount : darkShare;

      if (
        avgLum < 0.28 ||
        darkShare > 0.62 ||
        (avgEdgeLum < 0.26 && darkEdgeShare > 0.55)
      ) {
        tier = 'dark';
      } else if (avgLum < 0.46 || avgEdgeLum < 0.4) {
        tier = 'mid';
      } else {
        tier = 'light';
      }
    }

    logoContrastCache.set(dataUrl, tier);
    return tier;
  } catch {
    logoContrastCache.set(dataUrl, 'mid');
    return 'mid';
  }
}

/** Preloads all custom image emblems in clubMeta before running canvas PNG/GIF exports. */
export async function preloadCustomEmblems(
  clubMeta?: Record<string, ClubMeta>
): Promise<void> {
  if (!clubMeta || typeof Image === 'undefined') return;
  const urls = new Set<string>();
  Object.values(clubMeta).forEach((m) => {
    if (m.customImage) urls.add(m.customImage);
  });
  if (urls.size === 0) return;

  await Promise.all(
    Array.from(urls).map(
      (url) =>
        new Promise<void>((resolve) => {
          const existing = customEmblemImgCache.get(url);
          if (existing && existing.complete && existing.naturalWidth > 0) {
            resolve();
            return;
          }
          const img = existing || new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          if (!existing) {
            customEmblemImgCache.set(url, img);
            img.src = url;
          }
        })
    )
  );
}

function sanitizeSvgMarkup(rawSvg: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl || doc.querySelector('parsererror')) {
    throw new Error('Invalid SVG file.');
  }

  svgEl.querySelectorAll('script, foreignObject, iframe, object, embed').forEach((el) => el.remove());
  const allEls = [svgEl, ...Array.from(svgEl.querySelectorAll('*'))];
  allEls.forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if (
        (name === 'href' || name === 'xlink:href') &&
        (val.startsWith('javascript:') || val.startsWith('data:text/html'))
      ) {
        el.removeAttribute(attr.name);
      }
    });
  });

  if (!svgEl.getAttribute('xmlns')) {
    svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  return new XMLSerializer().serializeToString(svgEl);
}

function cropTransparentMargins(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || w < 8 || h < 8) return sourceCanvas;

  const { data } = ctx.getImageData(0, 0, w, h);
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let hasTransparentPixel = false;

  for (let y = 0; y < h; y++) {
    const rowOffset = y * w * 4;
    for (let x = 0; x < w; x++) {
      const a = data[rowOffset + x * 4 + 3];
      if (a <= 8) {
        hasTransparentPixel = true;
      } else {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!hasTransparentPixel || maxX < minX || maxY < minY) {
    return sourceCanvas;
  }

  const contentW = maxX - minX + 1;
  const contentH = maxY - minY + 1;
  const pad = Math.min(8, Math.max(2, Math.round(Math.max(contentW, contentH) * 0.02)));
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const ex = Math.min(w - 1, maxX + pad);
  const ey = Math.min(h - 1, maxY + pad);
  const cw = ex - sx + 1;
  const ch = ey - sy + 1;

  if (cw >= w * 0.96 && ch >= h * 0.96) {
    return sourceCanvas;
  }

  const cropped = document.createElement('canvas');
  cropped.width = cw;
  cropped.height = ch;
  const cctx = cropped.getContext('2d');
  if (!cctx) return sourceCanvas;
  cctx.drawImage(sourceCanvas, sx, sy, cw, ch, 0, 0, cw, ch);
  return cropped;
}

function progressiveDownscaleCanvas(
  source: HTMLCanvasElement,
  maxDim: number
): HTMLCanvasElement {
  const sw = source.width;
  const sh = source.height;
  const maxSide = Math.max(sw, sh);
  if (maxSide <= maxDim) return source;

  const scale = maxDim / maxSide;
  const targetW = Math.max(1, Math.round(sw * scale));
  const targetH = Math.max(1, Math.round(sh * scale));

  let cur = source;
  while (cur.width * 0.5 > targetW && cur.height * 0.5 > targetH) {
    const nextW = Math.max(targetW, Math.round(cur.width * 0.5));
    const nextH = Math.max(targetH, Math.round(cur.height * 0.5));
    const step = document.createElement('canvas');
    step.width = nextW;
    step.height = nextH;
    const sctx = step.getContext('2d');
    if (!sctx) break;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(cur, 0, 0, nextW, nextH);
    cur = step;
  }

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const octx = out.getContext('2d');
  if (!octx) return cur;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(cur, 0, 0, targetW, targetH);
  return out;
}

export async function resizeEmblemImageFile(file: File): Promise<string> {
  const isSvg =
    file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

  if (!isSvg && !file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, SVG, JPG, or WebP).');
  }

  if (isSvg) {
    const rawSvg = await file.text();
    const cleanSvg = sanitizeSvgMarkup(rawSvg);
    const bytes = new TextEncoder().encode(cleanSvg);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const dataUrl = `data:image/svg+xml;base64,${btoa(binary)}`;
    getCachedEmblemImage(dataUrl);
    return dataUrl;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load that image file.'));
      el.src = objectUrl;
    });

    const nw = Math.max(1, img.naturalWidth || 512);
    const nh = Math.max(1, img.naturalHeight || 512);

    const decodeCap = 2048;
    const decodeScale = Math.min(1, decodeCap / Math.max(nw, nh));
    const decodeW = Math.max(1, Math.round(nw * decodeScale));
    const decodeH = Math.max(1, Math.round(nh * decodeScale));

    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = decodeW;
    baseCanvas.height = decodeH;
    const baseCtx = baseCanvas.getContext('2d');
    if (!baseCtx) throw new Error('Canvas 2D context unavailable.');
    baseCtx.imageSmoothingEnabled = true;
    baseCtx.imageSmoothingQuality = 'high';
    baseCtx.clearRect(0, 0, decodeW, decodeH);
    baseCtx.drawImage(img, 0, 0, decodeW, decodeH);

    const trimmed = cropTransparentMargins(baseCanvas);

    const MAX_DATA_URL_CHARS = 250_000;
    const tiers = [512, 384, 256];
    let bestDataUrl = '';
    let smallestCanvas = trimmed;

    for (const dim of tiers) {
      const scaled = progressiveDownscaleCanvas(trimmed, dim);
      smallestCanvas = scaled;
      const pngUrl = scaled.toDataURL('image/png');
      bestDataUrl = pngUrl;
      if (pngUrl.length <= MAX_DATA_URL_CHARS) {
        break;
      }
    }

    if (bestDataUrl.length > MAX_DATA_URL_CHARS) {
      const hiWebp = smallestCanvas.toDataURL('image/webp', 0.96);
      if (hiWebp.startsWith('data:image/webp') && hiWebp.length < bestDataUrl.length) {
        bestDataUrl = hiWebp;
      }
    }

    getCachedEmblemImage(bestDataUrl);
    return bestDataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Draws a constructor's custom uploaded logo if present, or falls back to
 * a crisp F1 carbon racing shield with procedural motorsport emblems.
 */
export function drawClubCrestCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  meta: ClubMeta
): void {
  if (meta.customImage) {
    const cached = getCachedEmblemImage(meta.customImage);
    if (cached) {
      const box = radius * 2;
      const ratio = Math.min(box / cached.naturalWidth, box / cached.naturalHeight);
      const dw = cached.naturalWidth * ratio;
      const dh = cached.naturalHeight * ratio;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(cached, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();
      return;
    }
  }

  ctx.save();
  ctx.translate(cx, cy);

  // Crisp F1 Carbon Shield Path
  const w = radius * 0.92;
  const h = radius;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.96);
  ctx.quadraticCurveTo(w * 0.65, -h * 0.96, w * 0.94, -h * 0.66);
  ctx.lineTo(w * 0.9, h * 0.08);
  ctx.quadraticCurveTo(w * 0.8, h * 0.68, 0, h * 1.0);
  ctx.quadraticCurveTo(-w * 0.8, h * 0.68, -w * 0.9, h * 0.08);
  ctx.lineTo(-w * 0.94, -h * 0.66);
  ctx.quadraticCurveTo(-w * 0.65, -h * 0.96, 0, -h * 0.96);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, -h, 0, h);
  grad.addColorStop(0, '#1f2432');
  grad.addColorStop(1, '#0b0c10');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = meta.primaryColor;
  ctx.lineWidth = Math.max(1.3, radius * 0.13);
  ctx.stroke();

  const s = radius * 0.56;
  ctx.strokeStyle = meta.secondaryColor;
  ctx.fillStyle = meta.primaryColor;
  ctx.lineWidth = Math.max(1.1, radius * 0.1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (meta.emblem) {
    case 'sunburst': {
      // Checkered Flag
      const cell = s * 0.42;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? meta.primaryColor : meta.secondaryColor;
          ctx.fillRect(-cell * 1.5 + c * cell, -cell * 1.5 + r * cell, cell, cell);
        }
      }
      ctx.strokeStyle = '#0b0c10';
      ctx.lineWidth = Math.max(0.8, s * 0.06);
      ctx.strokeRect(-cell * 1.5, -cell * 1.5, cell * 3, cell * 3);
      break;
    }
    case 'starbird': {
      // Swept Aero Rear Wing
      ctx.fillStyle = meta.primaryColor;
      ctx.beginPath();
      ctx.moveTo(-s * 0.86, -s * 0.42);
      ctx.lineTo(s * 0.86, -s * 0.42);
      ctx.lineTo(s * 0.62, -s * 0.04);
      ctx.lineTo(-s * 0.62, -s * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = meta.secondaryColor;
      ctx.fillRect(-s * 0.7, s * 0.08, s * 1.4, s * 0.2);
      ctx.strokeStyle = meta.primaryColor;
      ctx.lineWidth = Math.max(1.2, s * 0.14);
      ctx.beginPath();
      ctx.moveTo(-s * 0.28, s * 0.28);
      ctx.lineTo(-s * 0.28, s * 0.72);
      ctx.moveTo(s * 0.28, s * 0.28);
      ctx.lineTo(s * 0.28, s * 0.72);
      ctx.stroke();
      break;
    }
    case 'cog': {
      // Carbon Racing Wheel & Tire
      ctx.strokeStyle = meta.primaryColor;
      ctx.lineWidth = Math.max(1.8, s * 0.26);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(1.1, s * 0.11);
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * s * 0.56, Math.sin(a) * s * 0.56);
        ctx.stroke();
      }
      ctx.fillStyle = meta.secondaryColor;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'mythosaur': {
      // World Championship Crown
      ctx.fillStyle = meta.primaryColor;
      ctx.beginPath();
      ctx.moveTo(-s * 0.78, s * 0.52);
      ctx.lineTo(-s * 0.86, -s * 0.38);
      ctx.lineTo(-s * 0.36, s * 0.05);
      ctx.lineTo(0, -s * 0.72);
      ctx.lineTo(s * 0.36, s * 0.05);
      ctx.lineTo(s * 0.86, -s * 0.38);
      ctx.lineTo(s * 0.78, s * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(1.1, s * 0.12);
      ctx.stroke();
      ctx.fillStyle = meta.secondaryColor;
      ctx.fillRect(-s * 0.74, s * 0.56, s * 1.48, s * 0.22);
      break;
    }
    case 'saber': {
      // Twin Apex Speed Chevrons
      ctx.strokeStyle = meta.primaryColor;
      ctx.lineWidth = Math.max(1.5, s * 0.22);
      ctx.beginPath();
      ctx.moveTo(-s * 0.64, s * 0.06);
      ctx.lineTo(0, -s * 0.66);
      ctx.lineTo(s * 0.64, s * 0.06);
      ctx.stroke();
      ctx.strokeStyle = meta.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(-s * 0.64, s * 0.62);
      ctx.lineTo(0, -s * 0.1);
      ctx.lineTo(s * 0.64, s * 0.62);
      ctx.stroke();
      break;
    }
    case 'wing': {
      // Formula 1 Nosecone Silhouette
      ctx.fillStyle = meta.primaryColor;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.88);
      ctx.lineTo(s * 0.26, -s * 0.2);
      ctx.lineTo(s * 0.78, s * 0.42);
      ctx.lineTo(s * 0.78, s * 0.66);
      ctx.lineTo(0, s * 0.44);
      ctx.lineTo(-s * 0.78, s * 0.66);
      ctx.lineTo(-s * 0.78, s * 0.42);
      ctx.lineTo(-s * 0.26, -s * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(1.1, s * 0.11);
      ctx.stroke();
      break;
    }
    case 'nova': {
      // 5-Point FIA Prestige Star
      ctx.fillStyle = meta.primaryColor;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? s * 0.92 : s * 0.4;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(1, s * 0.1);
      ctx.stroke();
      break;
    }
    case 'citadel': {
      // Starting Lights Pit Gantry
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(1.3, s * 0.16);
      ctx.beginPath();
      ctx.moveTo(-s * 0.8, s * 0.7);
      ctx.lineTo(-s * 0.8, -s * 0.56);
      ctx.lineTo(s * 0.8, -s * 0.56);
      ctx.lineTo(s * 0.8, s * 0.7);
      ctx.stroke();
      ctx.fillStyle = meta.primaryColor;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(i * s * 0.44, -s * 0.1, s * 0.17, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'trident': {
      // Motorsport Laurel Wreath
      ctx.strokeStyle = meta.primaryColor;
      ctx.lineWidth = Math.max(1.4, s * 0.18);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.66, 0.25 * Math.PI, 1.15 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.66, -0.15 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = meta.secondaryColor;
      ctx.beginPath();
      ctx.arc(0, -s * 0.12, s * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'crest':
    default: {
      // Racing Split Diamond Crest
      ctx.fillStyle = meta.primaryColor;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.84);
      ctx.lineTo(s * 0.78, 0);
      ctx.lineTo(0, s * 0.84);
      ctx.lineTo(-s * 0.78, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(1.1, s * 0.12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.45, 0);
      ctx.lineTo(s * 0.45, 0);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}
