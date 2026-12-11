import type { ClubEmblemId, ClubMeta, GalacticSector } from '../types';

export const CLUB_EMBLEM_OPTIONS: { id: ClubEmblemId; label: string }[] = [
  { id: 'sunburst', label: 'Vice Palm' },
  { id: 'starbird', label: 'Flamingo' },
  { id: 'cog', label: 'Shark Fin' },
  { id: 'mythosaur', label: 'Vice Crown' },
  { id: 'saber', label: 'Cash Stack ($)' },
  { id: 'wing', label: 'Speedboat' },
  { id: 'nova', label: 'Wanted Star' },
  { id: 'citadel', label: 'Vice Skyline' },
  { id: 'trident', label: 'Keys Anchor' },
  { id: 'crest', label: 'Heist Diamond' },
];

export const GALACTIC_SECTORS: GalacticSector[] = [
  'Core Worlds',
  'Mid Rim',
  'Outer Rim',
  'Hutt Space',
  'Unknown Regions',
];

/** Maps internal sector keys cleanly to GTA 6 / Leonida Districts for display */
export const SECTOR_DISPLAY_NAMES: Record<GalacticSector, string> = {
  'Core Worlds': 'Vice Beach',
  'Mid Rim': 'Downtown Vice',
  'Outer Rim': 'Port Gellhorn',
  'Hutt Space': 'Vice Keys',
  'Unknown Regions': 'Grassrivers',
};

export function getDistrictLabel(sector: GalacticSector | string): string {
  return (SECTOR_DISPLAY_NAMES as Record<string, string>)[sector] || sector;
}

export const STAR_WARS_PLANETS: { planet: string; sector: GalacticSector }[] = [
  { planet: 'Ocean Beach', sector: 'Core Worlds' },
  { planet: 'Starfish Island', sector: 'Core Worlds' },
  { planet: 'Washington Beach', sector: 'Core Worlds' },
  { planet: 'Vice Point', sector: 'Core Worlds' },
  { planet: 'Prawn Island', sector: 'Core Worlds' },
  { planet: 'Leaf Links', sector: 'Core Worlds' },
  { planet: 'Downtown Vice', sector: 'Mid Rim' },
  { planet: 'Little Cuba', sector: 'Mid Rim' },
  { planet: 'Little Haiti', sector: 'Mid Rim' },
  { planet: 'Viceport', sector: 'Mid Rim' },
  { planet: 'Escobar Intl', sector: 'Mid Rim' },
  { planet: 'Wynwood Strip', sector: 'Mid Rim' },
  { planet: 'Port Gellhorn', sector: 'Outer Rim' },
  { planet: 'Kelly County', sector: 'Outer Rim' },
  { planet: 'Ambrosia', sector: 'Outer Rim' },
  { planet: 'Redhill', sector: 'Outer Rim' },
  { planet: 'Sundown Strip', sector: 'Outer Rim' },
  { planet: 'Fairyland', sector: 'Outer Rim' },
  { planet: 'Leonard County', sector: 'Outer Rim' },
  { planet: 'Yorktown', sector: 'Outer Rim' },
  { planet: 'Mount Kalaga', sector: 'Outer Rim' },
  { planet: 'Hamlet', sector: 'Outer Rim' },
  { planet: 'Catalina Heights', sector: 'Outer Rim' },
  { planet: 'Vice Keys', sector: 'Hutt Space' },
  { planet: 'Gator Keys', sector: 'Hutt Space' },
  { planet: 'Coral Reef Marina', sector: 'Hutt Space' },
  { planet: 'Grassrivers', sector: 'Unknown Regions' },
  { planet: 'Waning Sands', sector: 'Unknown Regions' },
  { planet: 'Cypress Flats', sector: 'Unknown Regions' },
  { planet: 'Leonida Bayou', sector: 'Unknown Regions' },
];

export const LEONIDA_NEIGHBORHOODS = STAR_WARS_PLANETS;

const LEGACY_PLANET_TO_LEONIDA: Record<string, string> = {
  Coruscant: 'Ocean Beach',
  Corellia: 'Starfish Island',
  Alderaan: 'Washington Beach',
  Chandrila: 'Vice Point',
  Kuat: 'Prawn Island',
  'Hosnian Prime': 'Leaf Links',
  Naboo: 'Downtown Vice',
  Kashyyyk: 'Little Cuba',
  Malastare: 'Little Haiti',
  Iridonia: 'Viceport',
  'Ord Mantell': 'Escobar Intl',
  Bothawui: 'Wynwood Strip',
  Tatooine: 'Port Gellhorn',
  Mandalore: 'Kelly County',
  Bespin: 'Ambrosia',
  Lothal: 'Redhill',
  Scarif: 'Sundown Strip',
  Mustafar: 'Fairyland',
  'Mon Cala': 'Leonard County',
  Ryloth: 'Yorktown',
  Dathomir: 'Mount Kalaga',
  Kamino: 'Hamlet',
  Geonosis: 'Catalina Heights',
  'Nal Hutta': 'Vice Keys',
  'Nar Shaddaa': 'Gator Keys',
  Toydaria: 'Coral Reef Marina',
  Exegol: 'Grassrivers',
  Ilum: 'Waning Sands',
  Csilla: 'Cypress Flats',
  'Ahch-To': 'Leonida Bayou',
};

export function normalizeLocationName(name: string): string {
  return LEGACY_PLANET_TO_LEONIDA[name] || name;
}

export const CLUB_COLOR_PRESETS: [string, string][] = [
  ['#ff6b81', '#ffd166'],
  ['#ff2e97', '#00e5ff'],
  ['#22e58b', '#ffd166'],
  ['#ff9468', '#ff4fa3'],
  ['#b936ff', '#00e5ff'],
  ['#ffb347', '#ff6b6b'],
  ['#00e5ff', '#f8fafc'],
  ['#ff4d6d', '#fff5f8'],
  ['#38bdf8', '#22e58b'],
  ['#facc15', '#ff6b81'],
  ['#14b8a6', '#ffd166'],
  ['#fb7185', '#a855f7'],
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
 * Resolves a club's crest, colors, Leonida neighborhood, and district.
 * Automatically translates any legacy saved Star Wars planet names to Vice City / Leonida.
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
  const h = hashString(key || 'VICE');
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
 * Warms and returns a cached HTMLImageElement for a club's custom data:image/* URL
 * so synchronous canvas renderers (PNG/GIF exports, Penalty Shootout) draw it immediately.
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
 * glow on dark surfaces while bright crests stay crisp and untouched.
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
    // External URL without CORS readback: apply subtle neutral lift safely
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

  // Strip executable or external script vectors while keeping all vector paths/styles intact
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

/**
 * Scans the alpha channel of a decoded raster image and crops empty transparent borders
 * (retaining a small safety margin) so badges fill their full display slot cleanly.
 */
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

  // No alpha padding or completely empty image -> return original
  if (!hasTransparentPixel || maxX < minX || maxY < minY) {
    return sourceCanvas;
  }

  const contentW = maxX - minX + 1;
  const contentH = maxY - minY + 1;
  // Add tiny 2% breathing pad so badge outer strokes never clip
  const pad = Math.min(8, Math.max(2, Math.round(Math.max(contentW, contentH) * 0.02)));
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const ex = Math.min(w - 1, maxX + pad);
  const ey = Math.min(h - 1, maxY + pad);
  const cw = ex - sx + 1;
  const ch = ey - sy + 1;

  // Skip recropping if margins were negligible (< 4% savings)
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

/**
 * Progressive half-step downscaling avoids single-pass bilinear aliasing/blur when shrinking
 * high-resolution logos (e.g. 2048px -> 512px). Never upscales smaller images.
 */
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

/**
 * Processes an uploaded club emblem for maximum visual sharpness:
 * - Native vector SVG files are sanitized and preserved intact (infinite sharpness).
 * - Raster files (PNG/WebP/JPG/GIF) are auto-trimmed of empty transparent margins,
 *   progressively downscaled in smooth half-steps up to 512px, and encoded as lossless PNG.
 */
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

    // Decode into working canvas (cap extreme 4K+ inputs safely before alpha scan)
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

    // 1. Auto-trim empty transparent borders so the crest fills the full display slot
    const trimmed = cropTransparentMargins(baseCanvas);

    // 2. Encode as crisp lossless PNG up to 512px; gracefully step down only if a
    // photorealistic image exceeds ~180KB so localStorage never overflows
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

    // Fallback only if even 256px lossless PNG is huge (noisy photograph): near-lossless WebP 0.96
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
 * Draws a club's custom uploaded emblem image if present, or falls back to
 * the crisp Vice City football shield with procedural emblems.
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

  // Modern Vice City Football Shield Path (arched top, curved tapering base)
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
  grad.addColorStop(0, '#2a1d4c');
  grad.addColorStop(1, '#120d24');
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
      // Vice Palm over Sunset Disc
      ctx.save();
      ctx.fillStyle = meta.secondaryColor;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(0, -s * 0.05, s * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Trunk
      ctx.strokeStyle = meta.primaryColor;
      ctx.lineWidth = Math.max(1.4, s * 0.22);
      ctx.beginPath();
      ctx.moveTo(-s * 0.1, s * 0.88);
      ctx.quadraticCurveTo(s * 0.08, s * 0.2, 0, -s * 0.28);
      ctx.stroke();
      // Fronds
      ctx.lineWidth = Math.max(1.1, s * 0.15);
      const fronds: [number, number, number, number][] = [
        [-s * 0.45, -s * 0.65, -s * 0.82, -s * 0.12],
        [s * 0.45, -s * 0.65, s * 0.82, -s * 0.12],
        [-s * 0.3, -s * 0.88, -s * 0.65, -s * 0.65],
        [s * 0.3, -s * 0.88, s * 0.65, -s * 0.65],
      ];
      fronds.forEach(([qx, qy, ex, ey]) => {
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.3);
        ctx.quadraticCurveTo(qx, qy, ex, ey);
        ctx.stroke();
      });
      break;
    }
    case 'starbird': {
      // Vice Beach Flamingo Silhouette
      ctx.fillStyle = meta.primaryColor;
      ctx.strokeStyle = meta.primaryColor;
      // Body oval
      ctx.beginPath();
      ctx.ellipse(-s * 0.08, s * 0.05, s * 0.48, s * 0.28, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // S-neck & head
      ctx.lineWidth = Math.max(1.3, s * 0.17);
      ctx.beginPath();
      ctx.moveTo(s * 0.26, -s * 0.05);
      ctx.bezierCurveTo(s * 0.45, -s * 0.35, -s * 0.05, -s * 0.65, s * 0.25, -s * 0.78);
      ctx.stroke();
      // Head + beak
      ctx.beginPath();
      ctx.arc(s * 0.26, -s * 0.78, s * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = meta.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(s * 0.36, -s * 0.8);
      ctx.lineTo(s * 0.62, -s * 0.62);
      ctx.lineTo(s * 0.34, -s * 0.66);
      ctx.closePath();
      ctx.fill();
      // Legs
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(1, s * 0.11);
      ctx.beginPath();
      ctx.moveTo(-s * 0.05, s * 0.28);
      ctx.lineTo(-s * 0.05, s * 0.88);
      ctx.moveTo(-s * 0.05, s * 0.48);
      ctx.lineTo(s * 0.22, s * 0.62);
      ctx.stroke();
      break;
    }
    case 'cog': {
      // Ocean Shark Fin & Wave
      ctx.fillStyle = meta.primaryColor;
      ctx.beginPath();
      ctx.moveTo(-s * 0.62, s * 0.36);
      ctx.quadraticCurveTo(-s * 0.18, -s * 0.65, s * 0.36, -s * 0.88);
      ctx.quadraticCurveTo(s * 0.12, -s * 0.15, s * 0.52, s * 0.36);
      ctx.closePath();
      ctx.fill();
      // Wave sweep
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(1.2, s * 0.16);
      ctx.beginPath();
      ctx.moveTo(-s * 0.82, s * 0.56);
      ctx.quadraticCurveTo(-s * 0.35, s * 0.3, 0, s * 0.56);
      ctx.quadraticCurveTo(s * 0.35, s * 0.82, s * 0.82, s * 0.52);
      ctx.stroke();
      break;
    }
    case 'mythosaur': {
      // Vice Kingpin Crown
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
      // Base band
      ctx.fillStyle = meta.secondaryColor;
      ctx.fillRect(-s * 0.74, s * 0.56, s * 1.48, s * 0.22);
      break;
    }
    case 'saber': {
      // Bold GTA Cash $ Emblem
      ctx.fillStyle = meta.primaryColor;
      ctx.font = `700 ${Math.round(s * 1.85)}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, s * 0.06);
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(0.8, s * 0.07);
      ctx.strokeText('$', 0, s * 0.06);
      break;
    }
    case 'wing': {
      // Offshore Speedboat Chevron & Wake
      ctx.fillStyle = meta.primaryColor;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.88);
      ctx.lineTo(s * 0.76, s * 0.34);
      ctx.lineTo(0, s * 0.08);
      ctx.lineTo(-s * 0.76, s * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(1.1, s * 0.14);
      ctx.beginPath();
      ctx.moveTo(-s * 0.72, s * 0.66);
      ctx.lineTo(0, s * 0.42);
      ctx.lineTo(s * 0.72, s * 0.66);
      ctx.stroke();
      break;
    }
    case 'nova': {
      // Iconic 5-Point GTA Wanted Star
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
      // Art Deco Ocean Drive Skyline
      ctx.fillStyle = meta.secondaryColor;
      ctx.fillRect(-s * 0.76, -s * 0.1, s * 0.42, s * 0.82);
      ctx.fillRect(s * 0.34, -s * 0.25, s * 0.42, s * 0.97);
      ctx.fillStyle = meta.primaryColor;
      ctx.fillRect(-s * 0.3, -s * 0.72, s * 0.6, s * 1.44);
      ctx.beginPath();
      ctx.moveTo(-s * 0.2, -s * 0.72);
      ctx.lineTo(0, -s * 0.96);
      ctx.lineTo(s * 0.2, -s * 0.72);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'trident': {
      // Vice Keys Nautical Anchor
      ctx.strokeStyle = meta.primaryColor;
      ctx.lineWidth = Math.max(1.3, s * 0.18);
      ctx.beginPath();
      ctx.arc(0, -s * 0.66, s * 0.18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.48);
      ctx.lineTo(0, s * 0.72);
      ctx.moveTo(-s * 0.45, -s * 0.24);
      ctx.lineTo(s * 0.45, -s * 0.24);
      ctx.stroke();
      ctx.strokeStyle = meta.secondaryColor;
      ctx.beginPath();
      ctx.arc(0, s * 0.14, s * 0.66, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      break;
    }
    case 'crest':
    default: {
      // Faceted Heist Diamond
      ctx.fillStyle = meta.primaryColor;
      ctx.beginPath();
      ctx.moveTo(-s * 0.5, -s * 0.62);
      ctx.lineTo(s * 0.5, -s * 0.62);
      ctx.lineTo(s * 0.84, -s * 0.15);
      ctx.lineTo(0, s * 0.86);
      ctx.lineTo(-s * 0.84, -s * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = meta.secondaryColor;
      ctx.lineWidth = Math.max(1, s * 0.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.82, -s * 0.15);
      ctx.lineTo(s * 0.82, -s * 0.15);
      ctx.moveTo(-s * 0.26, -s * 0.62);
      ctx.lineTo(0, s * 0.82);
      ctx.lineTo(s * 0.26, -s * 0.62);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}
