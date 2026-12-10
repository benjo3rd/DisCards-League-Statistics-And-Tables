/**
 * Shared mathematical primitives for Club Finish Trajectory (used identically by
 * both the live interactive SVG stage and the 33 FPS Canvas GIF exporter so curves,
 * ticks, and crest dock spacing match 1:1 to the pixel).
 */

export interface Point2D {
  x: number;
  y: number;
}

export interface CubicBezierSegment {
  x0: number;
  y0: number;
  cp1x: number;
  cp1y: number;
  cp2x: number;
  cp2y: number;
  x1: number;
  y1: number;
}

/**
 * Computes Fritsch-Carlson Monotone Cubic Hermite Spline cubic segments.
 * Guarantees smooth C1 curves that mathematically never overshoot above 1st place
 * or below floor values.
 */
export function computeMonotoneCubicSegments(coords: Point2D[]): CubicBezierSegment[] {
  const n = coords.length;
  if (n < 2) return [];
  if (n === 2) {
    const dx = coords[1].x - coords[0].x;
    const dy = coords[1].y - coords[0].y;
    return [
      {
        x0: coords[0].x,
        y0: coords[0].y,
        cp1x: coords[0].x + dx / 3,
        cp1y: coords[0].y + dy / 3,
        cp2x: coords[1].x - dx / 3,
        cp2y: coords[1].y - dy / 3,
        x1: coords[1].x,
        y1: coords[1].y,
      },
    ];
  }

  const dx: number[] = new Array(n - 1);
  const dy: number[] = new Array(n - 1);
  const slopes: number[] = new Array(n - 1);

  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(1e-4, coords[i + 1].x - coords[i].x);
    dy[i] = coords[i + 1].y - coords[i].y;
    slopes[i] = dy[i] / dx[i];
  }

  const m: number[] = new Array(n);
  m[0] = slopes[0];
  m[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      m[i] = (w1 + w2) / (w1 / slopes[i - 1] + w2 / slopes[i]);
    }
  }

  // Enforce strict Fritsch-Carlson monotonicity bounds
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / slopes[i];
      const b = m[i + 1] / slopes[i];
      const sq = a * a + b * b;
      if (sq > 9) {
        const t = 3 / Math.sqrt(sq);
        m[i] = t * a * slopes[i];
        m[i + 1] = t * b * slopes[i];
      }
    }
  }

  const segments: CubicBezierSegment[] = [];
  for (let i = 0; i < n - 1; i++) {
    const segDx = dx[i];
    segments.push({
      x0: coords[i].x,
      y0: coords[i].y,
      cp1x: coords[i].x + segDx / 3,
      cp1y: coords[i].y + (m[i] * segDx) / 3,
      cp2x: coords[i + 1].x - segDx / 3,
      cp2y: coords[i + 1].y - (m[i + 1] * segDx) / 3,
      x1: coords[i + 1].x,
      y1: coords[i + 1].y,
    });
  }
  return segments;
}

/**
 * Generates an SVG path `d` string from Fritsch-Carlson monotone cubic segments.
 */
export function buildMonotoneSplinePath(coords: Point2D[]): string {
  const n = coords.length;
  if (n === 0) return '';
  if (n === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  if (n === 2) {
    return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)} L ${coords[1].x.toFixed(1)} ${coords[1].y.toFixed(1)}`;
  }

  const segs = computeMonotoneCubicSegments(coords);
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (const s of segs) {
    d += ` C ${s.cp1x.toFixed(1)} ${s.cp1y.toFixed(1)}, ${s.cp2x.toFixed(1)} ${s.cp2y.toFixed(1)}, ${s.x1.toFixed(1)} ${s.y1.toFixed(1)}`;
  }
  return d;
}

/**
 * Evaluates a cubic Bézier segment at parameter u in [0, 1].
 * Note: Because our Fritsch-Carlson X control points are uniformly spaced at 1/3 and 2/3,
 * x(u) is strictly linear in u: x(u) = x0 + u * (x1 - x0)! That means u directly equals
 * the exact seasonal progress fraction between season i and season i+1.
 */
export function evaluateCubicSegment(seg: CubicBezierSegment, u: number): Point2D {
  const t = Math.max(0, Math.min(1, u));
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  const x =
    mt2 * mt * seg.x0 +
    3 * mt2 * t * seg.cp1x +
    3 * mt * t2 * seg.cp2x +
    t2 * t * seg.x1;
  const y =
    mt2 * mt * seg.y0 +
    3 * mt2 * t * seg.cp1y +
    3 * mt * t2 * seg.cp2y +
    t2 * t * seg.y1;
  return { x, y };
}

/**
 * De Casteljau left-prefix split of a cubic Bézier segment from 0 to u in [0, 1].
 * Allows Canvas 2D to stroke the exact mathematical partial curve up to the live tip
 * with zero polygon faceting or overshoot!
 */
export function splitCubicSegmentPrefix(
  seg: CubicBezierSegment,
  u: number
): CubicBezierSegment {
  const t = Math.max(0, Math.min(1, u));
  const lerp = (a: number, b: number) => a + (b - a) * t;

  const p01x = lerp(seg.x0, seg.cp1x);
  const p01y = lerp(seg.y0, seg.cp1y);
  const p12x = lerp(seg.cp1x, seg.cp2x);
  const p12y = lerp(seg.cp1y, seg.cp2y);
  const p23x = lerp(seg.cp2x, seg.x1);
  const p23y = lerp(seg.cp2y, seg.y1);

  const p012x = lerp(p01x, p12x);
  const p012y = lerp(p01y, p12y);
  const p123x = lerp(p12x, p23x);
  const p123y = lerp(p12y, p23y);

  const p0123x = lerp(p012x, p123x);
  const p0123y = lerp(p012y, p123y);

  return {
    x0: seg.x0,
    y0: seg.y0,
    cp1x: p01x,
    cp1y: p01y,
    cp2x: p012x,
    cp2y: p012y,
    x1: p0123x,
    y1: p0123y,
  };
}

/**
 * Iterative vertical collision solver for right-rail crest dock badges and live floating tags.
 */
export function resolveVerticalCollisions<T extends { endY: number; dockY: number }>(
  items: T[],
  minY: number,
  maxY: number,
  minSpacing: number
): T[] {
  if (items.length <= 1) {
    return items.map((item) => ({
      ...item,
      dockY: Math.max(minY, Math.min(maxY, item.endY)),
    }));
  }

  const sorted = [...items]
    .sort((a, b) => a.endY - b.endY)
    .map((item) => ({ ...item, dockY: Math.max(minY, Math.min(maxY, item.endY)) }));

  const effectiveSpacing = Math.min(
    minSpacing,
    Math.max(18, (maxY - minY) / Math.max(1, sorted.length - 1))
  );

  for (let iter = 0; iter < 18; iter++) {
    let moved = false;
    for (let i = 1; i < sorted.length; i++) {
      const overlap = sorted[i - 1].dockY + effectiveSpacing - sorted[i].dockY;
      if (overlap > 0.25) {
        sorted[i - 1].dockY -= overlap * 0.5;
        sorted[i].dockY += overlap * 0.5;
        moved = true;
      }
    }
    if (sorted[0].dockY < minY) {
      sorted[0].dockY = minY;
    }
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].dockY < sorted[i - 1].dockY + effectiveSpacing) {
        sorted[i].dockY = sorted[i - 1].dockY + effectiveSpacing;
      }
    }
    const last = sorted.length - 1;
    if (sorted[last].dockY > maxY) {
      sorted[last].dockY = maxY;
      for (let i = last - 1; i >= 0; i--) {
        if (sorted[i].dockY > sorted[i + 1].dockY - effectiveSpacing) {
          sorted[i].dockY = sorted[i + 1].dockY - effectiveSpacing;
        }
      }
    }
    if (!moved) break;
  }

  return sorted;
}

/**
 * Clean human-readable numeric axis tick generator (used for Points, PPG, and Cumulative modes).
 */
export function buildNiceTicks(
  minVal: number,
  maxVal: number,
  count: number,
  decimals: number
): number[] {
  if (maxVal <= minVal) return [minVal];
  const rawStep = (maxVal - minVal) / Math.max(1, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const niceNorm = norm <= 1.2 ? 1 : norm <= 2.5 ? 2 : norm <= 5.5 ? 5 : 10;
  const step = Math.max(decimals > 0 ? 0.25 : 1, niceNorm * mag);

  const start = Math.floor(minVal / step) * step;
  const end = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step * 0.1; v += step) {
    const rounded = Math.round(v * Math.pow(10, decimals)) / Math.pow(10, decimals);
    if (rounded >= 0) ticks.push(rounded);
    if (ticks.length > 8) break;
  }
  return ticks.length >= 2 ? ticks : [minVal, maxVal];
}
