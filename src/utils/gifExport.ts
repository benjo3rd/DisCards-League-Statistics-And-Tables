import { GIFEncoder, applyPalette, quantize } from 'gifenc';

export interface CapturedGifFrame {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  delayMs: number;
}

export interface GifEncodeOptions {
  /** Maximum colors per frame (up to 256). Higher = smoother neon glows & gradients. */
  maxColors?: number;
  /** Optional shared global RGB palette (array of [r,g,b] triples, up to 256 entries) to avoid per-frame quantization flicker. */
  fixedPalette?: number[][];
  /** RGB fallback pad color if frames differ in height. If omitted, samples top-left pixel. */
  padRgb?: [number, number, number];
  /** Optional progress callback (0 to 100) for async encoding. */
  onProgress?: (percent: number) => void;
}

/**
 * Quantizes any millisecond delay to GIF's native 10ms centisecond grid,
 * enforcing a 20ms floor so browsers never throttle ultra-low delays down to 100ms.
 * Default high-FPS motion target is 30ms (~33.3 FPS).
 */
export function normalizeGifDelayMs(delayMs: number): number {
  const centis = Math.max(2, Math.round(delayMs / 10));
  return centis * 10;
}

/**
 * Parses a hex color string (#rgb or #rrggbb) into an [r, g, b] triple.
 */
export function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

/**
 * Builds a single locked 256-color Global Palette across sampled keyframes.
 *
 * - Eliminates per-frame quantization shimmer / flicker completely.
 * - Cuts encoding time by ~4–5x because quantize() runs once instead of every frame.
 * - Injects lightweight color-weight samples for `pinnedHexColors` (thin spline strokes,
 *   champion gold rings, promotion mint, relegation crimson, club colors) so thin vector
 *   lines retain crisp, true-to-site hues alongside velvety dark-plum gradients.
 */
export function buildGlobalPaletteFromKeyframes(
  sampleRgbas: Uint8ClampedArray[],
  options: {
    maxColors?: number;
    pinnedHexColors?: string[];
    maxSamplePixels?: number;
  } = {}
): number[][] {
  const maxColors = Math.min(256, Math.max(32, options.maxColors ?? 256));
  const maxSamplePixels = options.maxSamplePixels ?? 180_000;

  // Deduplicate pinned accent colors
  const pinnedRgbs: [number, number, number][] = [];
  const seenHex = new Set<string>();
  for (const hex of options.pinnedHexColors ?? []) {
    const key = hex.trim().toLowerCase();
    if (!key || seenHex.has(key)) continue;
    const rgb = parseHexToRgb(key);
    if (rgb) {
      seenHex.add(key);
      pinnedRgbs.push(rgb);
    }
  }

  const totalRawPixels = sampleRgbas.reduce((sum, buf) => sum + (buf.length >>> 2), 0);
  if (totalRawPixels === 0) {
    throw new Error('No keyframe pixels available to build GIF palette.');
  }

  // Deterministic stride across all keyframes to stay well within maxSamplePixels
  const stride = Math.max(1, Math.ceil(totalRawPixels / maxSamplePixels));
  let sampledCount = 0;
  for (const buf of sampleRgbas) {
    const pxCount = buf.length >>> 2;
    sampledCount += Math.ceil(pxCount / stride);
  }

  // Weight each pinned accent color with ~320 pixels so thin strokes get exact palette entries
  const weightPerPinned = 320;
  const pinnedTotal = pinnedRgbs.length * weightPerPinned;
  const combined = new Uint8Array((sampledCount + pinnedTotal) * 4);

  let dst = 0;
  for (const buf of sampleRgbas) {
    const pxCount = buf.length >>> 2;
    for (let p = 0; p < pxCount; p += stride) {
      const src = p << 2;
      combined[dst++] = buf[src];
      combined[dst++] = buf[src + 1];
      combined[dst++] = buf[src + 2];
      combined[dst++] = 255;
    }
  }

  for (const [r, g, b] of pinnedRgbs) {
    for (let k = 0; k < weightPerPinned; k++) {
      combined[dst++] = r;
      combined[dst++] = g;
      combined[dst++] = b;
      combined[dst++] = 255;
    }
  }

  return quantize(combined.subarray(0, dst), maxColors, { format: 'rgb565' });
}

export interface StreamingGifWriter {
  /** Encodes and appends a single RGBA frame directly to the GIF bitstream. */
  addFrame: (rgba: Uint8ClampedArray, delayMs: number) => void;
  /** Finalizes the GIF stream and returns a downloadable Blob. */
  finish: () => Blob;
  /** Number of frames written so far. */
  getFrameCount: () => number;
}

/**
 * Memory-light, high-FPS streaming GIF writer using a locked Global Color Table.
 * Frames are indexed and compressed on the fly so 300–600+ frame 33 FPS exports
 * never buffer hundreds of megabytes of raw ImageData in memory.
 */
export function createStreamingGifEncoder(
  width: number,
  height: number,
  globalPalette: number[][]
): StreamingGifWriter {
  const gif = GIFEncoder();
  let frameCount = 0;

  return {
    addFrame(rgba: Uint8ClampedArray, delayMs: number) {
      const index = applyPalette(rgba, globalPalette, 'rgb565');
      gif.writeFrame(index, width, height, {
        palette: frameCount === 0 ? globalPalette : undefined,
        delay: normalizeGifDelayMs(delayMs),
        repeat: frameCount === 0 ? 0 : undefined,
      });
      frameCount++;
    },
    finish() {
      gif.finish();
      const bytes = gif.bytes();
      return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
    },
    getFrameCount() {
      return frameCount;
    },
  };
}

/**
 * Cooperative UI yield so progress bars and browser animations stay silky during encoding.
 */
export function yieldToMainThread(): Promise<void> {
  return new Promise<void>((resolve) => window.setTimeout(resolve, 0));
}

function normalizeFrameRgba(
  frame: CapturedGifFrame,
  width: number,
  maxHeight: number,
  padRgb?: [number, number, number]
): Uint8ClampedArray {
  if (frame.height === maxHeight && frame.width === width) {
    return frame.data;
  }

  const pr = padRgb ? padRgb[0] : frame.data[0] ?? 3;
  const pg = padRgb ? padRgb[1] : frame.data[1] ?? 11;
  const pb = padRgb ? padRgb[2] : frame.data[2] ?? 29;

  const padded = new Uint8ClampedArray(width * maxHeight * 4);
  for (let i = 0; i < padded.length; i += 4) {
    padded[i] = pr;
    padded[i + 1] = pg;
    padded[i + 2] = pb;
    padded[i + 3] = 255;
  }

  if (frame.width === width) {
    padded.set(frame.data, 0);
  } else {
    const copyW = Math.min(width, frame.width);
    const copyH = Math.min(maxHeight, frame.height);
    for (let y = 0; y < copyH; y++) {
      const srcOff = y * frame.width * 4;
      const dstOff = y * width * 4;
      padded.set(frame.data.subarray(srcOff, srcOff + copyW * 4), dstOff);
    }
  }
  return padded;
}

/**
 * High-fidelity synchronous GIF encoder using full 256-color rgb565 quantization
 * and infinite looping (repeat: 0).
 */
export function encodeFramesToGifBlob(
  frames: CapturedGifFrame[],
  options: GifEncodeOptions = {}
): Blob {
  if (frames.length === 0) {
    throw new Error('No frames captured for GIF export.');
  }

  const maxColors = Math.min(256, Math.max(32, options.maxColors ?? 256));
  const fixedPalette = options.fixedPalette;
  const width = frames[0].width;
  const maxHeight = Math.max(...frames.map((f) => f.height));
  const gif = GIFEncoder();

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    const rgba = normalizeFrameRgba(frame, width, maxHeight, options.padRgb);
    const palette = fixedPalette ?? quantize(rgba, maxColors, { format: 'rgb565' });
    const index = applyPalette(rgba, palette, 'rgb565');
    gif.writeFrame(index, width, maxHeight, {
      palette: fixedPalette ? (i === 0 ? fixedPalette : undefined) : palette,
      delay: normalizeGifDelayMs(frame.delayMs),
      repeat: i === 0 ? 0 : undefined,
    });
  }

  gif.finish();
  const bytes = gif.bytes();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
}

/**
 * Non-blocking chunked 256-color GIF encoder with live progress updates.
 * Automatically derives a shared flicker-free Global Palette for multi-frame clips.
 */
export async function encodeFramesToGifBlobAsync(
  frames: CapturedGifFrame[],
  options: GifEncodeOptions = {}
): Promise<Blob> {
  if (frames.length === 0) {
    throw new Error('No frames captured for GIF export.');
  }

  const maxColors = Math.min(256, Math.max(32, options.maxColors ?? 256));
  const width = frames[0].width;
  const maxHeight = Math.max(...frames.map((f) => f.height));

  // Auto-build a flicker-free global palette across keyframes when none is supplied
  let sharedPalette = options.fixedPalette;
  if (!sharedPalette && frames.length > 6) {
    const sampleCount = Math.min(7, frames.length);
    const keyRgbas: Uint8ClampedArray[] = [];
    for (let k = 0; k < sampleCount; k++) {
      const idx = Math.round((k * (frames.length - 1)) / Math.max(1, sampleCount - 1));
      keyRgbas.push(normalizeFrameRgba(frames[idx], width, maxHeight, options.padRgb));
    }
    sharedPalette = buildGlobalPaletteFromKeyframes(keyRgbas, { maxColors });
  }

  const gif = GIFEncoder();

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    const rgba = normalizeFrameRgba(frame, width, maxHeight, options.padRgb);
    const palette = sharedPalette ?? quantize(rgba, maxColors, { format: 'rgb565' });
    const index = applyPalette(rgba, palette, 'rgb565');
    gif.writeFrame(index, width, maxHeight, {
      palette: sharedPalette ? (i === 0 ? sharedPalette : undefined) : palette,
      delay: normalizeGifDelayMs(frame.delayMs),
      repeat: i === 0 ? 0 : undefined,
    });

    if (options.onProgress) {
      options.onProgress(Math.round(((i + 1) / frames.length) * 100));
    }

    // Yield to browser paint loop periodically to keep UI smooth
    if (i % (sharedPalette ? 6 : 2) === 0) {
      await yieldToMainThread();
    }
  }

  gif.finish();
  const bytes = gif.bytes();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}
