import type { ClubMeta, RaceMetric, StarWarsTheme } from '../types';
import {
  formatCoef,
  formatMoneyGained,
  formatOrdinal,
  type RaceTimelineResult,
} from './analytics';
import { getClubMeta, preloadCustomEmblems } from './clubIdentity';
import {
  buildGlobalPaletteFromKeyframes,
  createStreamingGifEncoder,
  downloadBlob,
  yieldToMainThread,
} from './gifExport';
import {
  STAR_WARS_PALETTES,
  buildClubCrestSpriteCache,
  clipText,
  drawViceCityBackground,
  traceSharpRect,
} from './imageExport';
import {
  buildNiceTicks,
  computeMonotoneCubicSegments,
  evaluateCubicSegment,
  resolveVerticalCollisions,
  splitCubicSegmentPrefix,
  type CubicBezierSegment,
  type Point2D,
} from './trajectoryMath';

export type RaceTrajectoryYAxis = 'value' | 'rank';

export const RACE_TRAJECTORY_COLORS = [
  '#ffffff', // Broadcast White
  '#00d285', // Sector Green
  '#f5c542', // Championship Gold
  '#e10600', // FIA Scarlet
  '#38bdf8', // Telemetry Cyan
  '#fb923c', // Track Amber
] as const;

export const MAX_RACE_TRAJECTORY_CLUBS = 6;

export interface RaceTrajectoryPoint {
  seasonIndex: number;
  value: number;
  rank: number | null;
  deltaValue: number | null;
  deltaRank: number | null;
  isLeader: boolean;
}

export interface RaceTrajectorySeries {
  club: string;
  color: string;
  points: RaceTrajectoryPoint[];
  endValue: number;
  endRank: number | null;
  seasonsAtOne: number;
  peakValue: number;
  bestRank: number | null;
}

export interface RankedWindowClub {
  club: string;
  endValue: number;
  endRank: number | null;
  peakValue: number;
}

/**
 * Formats a race metric value cleanly for legends, docks, and tooltips.
 */
export function formatRaceValue(metric: RaceMetric, val: number): string {
  if (metric === 'coefficient') {
    return formatMoneyGained(Math.max(0, val));
  }
  return formatCoef(Math.round(val * 10) / 10);
}

/**
 * Compact axis tick formatter for Value mode so currency labels stay crisp inside the left gutter.
 */
export function formatRaceAxisTick(metric: RaceMetric, val: number): string {
  if (metric !== 'coefficient') {
    return formatCoef(val);
  }
  const dollars = Math.max(0, Math.round(val * 1000000));
  if (dollars === 0) return '$0';
  if (dollars >= 1_000_000_000) {
    const b = dollars / 1_000_000_000;
    return `$${b >= 10 ? b.toFixed(0) : b.toFixed(1).replace(/\.0$/, '')}B`;
  }
  if (dollars >= 1_000_000) {
    const m = dollars / 1_000_000;
    return `$${m >= 100 ? Math.round(m) : Number(m.toFixed(1))}M`;
  }
  if (dollars >= 1_000) {
    return `$${Math.round(dollars / 1_000)}K`;
  }
  return `$${dollars}`;
}

/**
 * Formats season-over-season value delta (e.g. "+$4.5M" or "+1").
 */
export function formatRaceValueDelta(metric: RaceMetric, delta: number): string {
  if (Math.abs(delta) < 1e-6) return '—';
  const sign = delta > 0 ? '+' : '-';
  const absVal = Math.abs(delta);
  if (metric === 'coefficient') {
    return `${sign}${formatMoneyGained(absVal)}`;
  }
  return `${sign}${formatCoef(Math.round(absVal * 10) / 10)}`;
}

/**
 * Computes true archive-wide 1-based rank per season for every club.
 * Clubs with value <= 0 at a given season receive `null` (unranked until debut).
 */
export function computeRaceRankLookup(
  timeline: RaceTimelineResult,
  metric: RaceMetric
): Array<Map<string, number>> {
  const result: Array<Map<string, number>> = [];
  for (let s = 0; s <= timeline.maxRaceSzn; s++) {
    const ranked = timeline.clubs
      .map((club) => ({
        club,
        val: timeline.data[club]?.[s]?.[metric] ?? 0,
      }))
      .filter((item) => item.val > 0)
      .sort((a, b) => b.val - a.val || a.club.localeCompare(b.club));

    const map = new Map<string, number>();
    ranked.forEach((item, idx) => {
      map.set(item.club, idx + 1);
    });
    result.push(map);
  }
  return result;
}

/**
 * Ranks all clubs in the archive for the selected season window, prioritizing
 * end-of-window standing (and falling back to peak value within the window).
 */
export function getRankedClubsForWindow(
  timeline: RaceTimelineResult,
  metric: RaceMetric,
  startSzn: number,
  endSzn: number,
  rankLookup: Array<Map<string, number>>
): RankedWindowClub[] {
  const safeStart = Math.max(0, Math.min(startSzn, timeline.maxRaceSzn));
  const safeEnd = Math.max(safeStart, Math.min(endSzn, timeline.maxRaceSzn));

  return timeline.clubs
    .map((club) => {
      const snaps = timeline.data[club] || [];
      const endValue = snaps[safeEnd]?.[metric] ?? 0;
      const endRank = rankLookup[safeEnd]?.get(club) ?? null;
      let peakValue = 0;
      for (let s = safeStart; s <= safeEnd; s++) {
        const v = snaps[s]?.[metric] ?? 0;
        if (v > peakValue) peakValue = v;
      }
      return { club, endValue, endRank, peakValue };
    })
    .sort(
      (a, b) =>
        b.endValue - a.endValue ||
        b.peakValue - a.peakValue ||
        a.club.localeCompare(b.club)
    );
}

/**
 * Builds plotted RaceTrajectorySeries for the chosen clubs and season window.
 * - In `value` mode, plots every season in `[startSzn, endSzn]` so rises from 0 are visible.
 * - In `rank` mode, plots seasons where the club holds a positive ranked value (`rank !== null`)
 *   so clubs cleanly enter the bump chart on the season they first score.
 */
export function buildRaceTrajectorySeries(
  timeline: RaceTimelineResult,
  metric: RaceMetric,
  yAxis: RaceTrajectoryYAxis,
  startSzn: number,
  endSzn: number,
  selectedClubs: string[],
  rankLookup: Array<Map<string, number>>
): RaceTrajectorySeries[] {
  const safeStart = Math.max(0, Math.min(startSzn, timeline.maxRaceSzn));
  const safeEnd = Math.max(safeStart, Math.min(endSzn, timeline.maxRaceSzn));

  return selectedClubs.map((club, idx) => {
    const color = RACE_TRAJECTORY_COLORS[idx % RACE_TRAJECTORY_COLORS.length];
    const snaps = timeline.data[club] || [];
    const points: RaceTrajectoryPoint[] = [];

    let prevValue: number | null =
      safeStart > 0 ? (snaps[safeStart - 1]?.[metric] ?? 0) : null;
    let prevRank: number | null =
      safeStart > 0 ? (rankLookup[safeStart - 1]?.get(club) ?? null) : null;

    let seasonsAtOne = 0;
    let peakValue = 0;
    let bestRank: number | null = null;

    for (let s = safeStart; s <= safeEnd; s++) {
      const value = snaps[s]?.[metric] ?? 0;
      const rank = rankLookup[s]?.get(club) ?? null;
      const isLeader = rank === 1 && value > 0;
      if (isLeader) seasonsAtOne++;
      if (value > peakValue) peakValue = value;
      if (rank !== null && (bestRank === null || rank < bestRank)) {
        bestRank = rank;
      }

      const deltaValue = prevValue !== null ? value - prevValue : null;
      const deltaRank =
        rank !== null && prevRank !== null ? prevRank - rank : null;

      if (yAxis === 'value' || rank !== null) {
        points.push({
          seasonIndex: s,
          value,
          rank,
          deltaValue,
          deltaRank,
          isLeader,
        });
      }

      prevValue = value;
      prevRank = rank;
    }

    const endValue = snaps[safeEnd]?.[metric] ?? 0;
    const endRank = rankLookup[safeEnd]?.get(club) ?? null;

    return {
      club,
      color,
      points,
      endValue,
      endRank,
      seasonsAtOne,
      peakValue,
      bestRank,
    };
  });
}

/**
 * Computes consistent Y-axis bounds & grid ticks shared identically by the live SVG stage
 * and the 33 FPS Canvas GIF exporter.
 */
export function computeRaceYAxisScale(
  series: RaceTrajectorySeries[],
  yAxis: RaceTrajectoryYAxis,
  metric: RaceMetric
): {
  minYVal: number;
  maxYVal: number;
  ticks: number[];
  maxRankFloor: number;
  rankGuides: number[];
} {
  if (yAxis === 'rank') {
    let worstRank = 10;
    series.forEach((s) =>
      s.points.forEach((p) => {
        if (p.rank !== null && p.rank > worstRank) {
          worstRank = p.rank;
        }
      })
    );
    const maxRankFloor = Math.max(10, Math.min(32, worstRank));
    const guideSet = new Set<number>([1, 3, maxRankFloor]);
    if (maxRankFloor >= 6) guideSet.add(Math.round(maxRankFloor * 0.5));
    if (maxRankFloor >= 14) guideSet.add(10);
    const rankGuides = Array.from(guideSet).sort((a, b) => a - b);
    return {
      minYVal: 1,
      maxYVal: maxRankFloor,
      ticks: rankGuides,
      maxRankFloor,
      rankGuides,
    };
  }

  let rawMax = 0;
  series.forEach((s) =>
    s.points.forEach((p) => {
      if (p.value > rawMax) rawMax = p.value;
    })
  );

  if (rawMax <= 0) {
    const defaultMax = metric === 'coefficient' ? 10 : 5;
    const ticks = buildNiceTicks(0, defaultMax, 5, 0);
    return {
      minYVal: 0,
      maxYVal: ticks[ticks.length - 1],
      ticks,
      maxRankFloor: 10,
      rankGuides: [1, 3, 5, 10],
    };
  }

  const paddedMax =
    metric === 'coefficient'
      ? Math.max(1, rawMax * 1.1)
      : Math.max(rawMax + 1, Math.ceil(rawMax * 1.12));
  const decimals = metric === 'coefficient' && paddedMax < 5 ? 1 : 0;
  const ticks = buildNiceTicks(0, paddedMax, 5, decimals);
  return {
    minYVal: 0,
    maxYVal: Math.max(ticks[ticks.length - 1], rawMax),
    ticks,
    maxRankFloor: 10,
    rankGuides: [1, 3, 5, 10],
  };
}

export interface CompiledRaceRun {
  startSeason: number;
  endSeason: number;
  points: { seasonIndex: number; x: number; y: number }[];
  segments: CubicBezierSegment[];
}

export interface CompiledRaceGap {
  fromSeason: number;
  toSeason: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface CompiledRaceSeries {
  club: string;
  color: string;
  points: (RaceTrajectoryPoint & { x: number; y: number })[];
  runs: CompiledRaceRun[];
  gaps: CompiledRaceGap[];
  firstSeason: number;
  lastSeason: number;
  seasonsAtOne: number;
}

/**
 * Compiles contiguous monotone cubic spline runs and dashed gap bridges for any plotted series.
 */
export function compileRaceSeriesGeometry(
  series: RaceTrajectorySeries[],
  getX: (seasonFloat: number) => number,
  getY: (pt: RaceTrajectoryPoint) => number
): CompiledRaceSeries[] {
  return series
    .filter((s) => s.points.length > 0)
    .map((s) => {
      const pts = s.points.map((p) => ({
        ...p,
        x: getX(p.seasonIndex),
        y: getY(p),
      }));

      const runs: CompiledRaceRun[] = [];
      const gaps: CompiledRaceGap[] = [];
      let cur: { seasonIndex: number; x: number; y: number }[] = [];

      const flushRun = () => {
        if (cur.length >= 2) {
          const coords: Point2D[] = cur.map((p) => ({ x: p.x, y: p.y }));
          runs.push({
            startSeason: cur[0].seasonIndex,
            endSeason: cur[cur.length - 1].seasonIndex,
            points: cur,
            segments: computeMonotoneCubicSegments(coords),
          });
        }
        cur = [];
      };

      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        if (i === 0) {
          cur.push({ seasonIndex: pt.seasonIndex, x: pt.x, y: pt.y });
        } else {
          const prev = pts[i - 1];
          if (pt.seasonIndex - prev.seasonIndex === 1) {
            cur.push({ seasonIndex: pt.seasonIndex, x: pt.x, y: pt.y });
          } else {
            flushRun();
            gaps.push({
              fromSeason: prev.seasonIndex,
              toSeason: pt.seasonIndex,
              x1: prev.x,
              y1: prev.y,
              x2: pt.x,
              y2: pt.y,
            });
            cur.push({ seasonIndex: pt.seasonIndex, x: pt.x, y: pt.y });
          }
        }
      }
      flushRun();

      return {
        club: s.club,
        color: s.color,
        points: pts,
        runs,
        gaps,
        firstSeason: pts[0].seasonIndex,
        lastSeason: pts[pts.length - 1].seasonIndex,
        seasonsAtOne: s.seasonsAtOne,
      };
    });
}

/**
 * Evaluates a compiled series' exact (x, y) tip position and interpolated display value/rank
 * at a continuous floating-point season cursor `currentT`.
 */
export function evaluateCompiledRaceSeriesAt(
  cs: CompiledRaceSeries,
  currentT: number
): {
  tipX: number;
  tipY: number;
  interpValue: number;
  displayRank: number | null;
  isLeaderNow: boolean;
  finished: boolean;
  seasonsAtOneSoFar: number;
} | null {
  if (currentT < cs.firstSeason - 1e-4) return null;

  const clampedT = Math.min(currentT, cs.lastSeason);
  const finished = currentT >= cs.lastSeason - 1e-4;

  // Locate surrounding discrete points for smooth numeric interpolation
  let prevIdx = 0;
  for (let i = 0; i < cs.points.length; i++) {
    if (cs.points[i].seasonIndex <= clampedT + 1e-6) {
      prevIdx = i;
    } else {
      break;
    }
  }
  const prevPt = cs.points[prevIdx];
  const nextPt = cs.points[Math.min(cs.points.length - 1, prevIdx + 1)];

  let tipX = prevPt.x;
  let tipY = prevPt.y;
  let interpValue = prevPt.value;
  let displayRank = prevPt.rank;
  let isLeaderNow = prevPt.isLeader;

  if (!finished && nextPt.seasonIndex > prevPt.seasonIndex) {
    const span = nextPt.seasonIndex - prevPt.seasonIndex;
    const u = Math.max(0, Math.min(1, (clampedT - prevPt.seasonIndex) / span));
    interpValue = prevPt.value + (nextPt.value - prevPt.value) * u;
    displayRank = u >= 0.5 ? nextPt.rank : prevPt.rank;
    isLeaderNow = u >= 0.5 ? nextPt.isLeader : prevPt.isLeader;

    if (span === 1) {
      // Exact evaluation along the monotone cubic segment
      const run = cs.runs.find(
        (r) => prevPt.seasonIndex >= r.startSeason && nextPt.seasonIndex <= r.endSeason
      );
      if (run) {
        const segIdx = prevPt.seasonIndex - run.startSeason;
        const seg = run.segments[segIdx];
        if (seg) {
          const pos = evaluateCubicSegment(seg, u);
          tipX = pos.x;
          tipY = pos.y;
        }
      }
    } else {
      // Linear bridge across a debut/rank gap
      tipX = prevPt.x + (nextPt.x - prevPt.x) * u;
      tipY = prevPt.y + (nextPt.y - prevPt.y) * u;
    }
  } else if (finished) {
    const last = cs.points[cs.points.length - 1];
    tipX = last.x;
    tipY = last.y;
    interpValue = last.value;
    displayRank = last.rank;
    isLeaderNow = last.isLeader;
  }

  let seasonsAtOneSoFar = 0;
  for (const pt of cs.points) {
    if (pt.seasonIndex <= currentT + 1e-4 && pt.isLeader) {
      seasonsAtOneSoFar++;
    }
  }

  return {
    tipX,
    tipY,
    interpValue,
    displayRank,
    isLeaderNow,
    finished,
    seasonsAtOneSoFar,
  };
}

/**
 * Builds an SVG `d` path string for a compiled run clipped cleanly at `currentT`
 * using exact De Casteljau cubic Bézier subdivision.
 */
export function buildPartialRunSvgPath(run: CompiledRaceRun, currentT: number): string {
  if (currentT <= run.startSeason + 1e-4) return '';
  let d = `M ${run.points[0].x.toFixed(1)} ${run.points[0].y.toFixed(1)}`;
  for (let i = 0; i < run.segments.length; i++) {
    const segStartS = run.startSeason + i;
    const segEndS = segStartS + 1;
    if (currentT <= segStartS + 1e-4) break;
    const seg = run.segments[i];
    if (currentT >= segEndS - 1e-4) {
      d += ` C ${seg.cp1x.toFixed(1)} ${seg.cp1y.toFixed(1)}, ${seg.cp2x.toFixed(1)} ${seg.cp2y.toFixed(1)}, ${seg.x1.toFixed(1)} ${seg.y1.toFixed(1)}`;
    } else {
      const u = Math.max(0, Math.min(1, currentT - segStartS));
      const sub = splitCubicSegmentPrefix(seg, u);
      d += ` C ${sub.cp1x.toFixed(1)} ${sub.cp1y.toFixed(1)}, ${sub.cp2x.toFixed(1)} ${sub.cp2y.toFixed(1)}, ${sub.x1.toFixed(1)} ${sub.y1.toFixed(1)}`;
      break;
    }
  }
  return d;
}

export interface RaceTrajectoryGifExportParams {
  metric: RaceMetric;
  metricLabel: string;
  yAxis: RaceTrajectoryYAxis;
  theme: StarWarsTheme;
  startSzn: number;
  endSzn: number;
  speedMs: number;
  series: RaceTrajectorySeries[];
  clubMeta?: Record<string, ClubMeta>;
  onProgress?: (percent: number) => void;
}

interface LiveRaceTip {
  club: string;
  color: string;
  tipX: number;
  tipY: number;
  endY: number;
  dockY: number;
  tagLabel: string;
  dockValue: string;
  dockSub: string;
  isLeaderNow: boolean;
  seasonsAtOneSoFar: number;
}

/**
 * 1:1 Website-Matched 33 FPS Animated GIF Exporter for Bar Chart Race Trajectory.
 */
export async function exportRaceTrajectoryGif(
  params: RaceTrajectoryGifExportParams
): Promise<void> {
  const {
    metric,
    metricLabel,
    yAxis,
    theme,
    startSzn,
    endSzn,
    speedMs,
    series,
    clubMeta,
    onProgress,
  } = params;

  const activeSeries = series.filter((s) => s.points.length > 0);
  if (activeSeries.length === 0) return;

  await document.fonts.ready;
  await preloadCustomEmblems(clubMeta);

  const w = 1080;
  const h = 620;
  const c = STAR_WARS_PALETTES[theme];

  const topBarH = 50;
  const footerH = 30;
  const panelX = 22;
  const panelY = topBarH + 14;
  const panelW = w - 44;
  const panelH = h - panelY - footerH - 12;
  const panelHeaderH = 40;
  const legendH = 34;
  const bottomBarH = 32;

  const viewportTop = panelY + panelHeaderH + legendH;
  const viewportBottom = panelY + panelH - bottomBarH;
  const viewportH = viewportBottom - viewportTop;

  const railW = 224;
  const stageX = panelX;
  const stageW = panelW - railW;
  const railX = panelX + stageW;

  const padL = yAxis === 'rank' ? 56 : metric === 'coefficient' ? 68 : 54;
  const padR = 24;
  const padT = 26;
  const padB = 34;

  const plotLeft = stageX + padL;
  const plotRight = stageX + stageW - padR;
  const plotW = Math.max(240, plotRight - plotLeft);
  const plotTop = viewportTop + padT;
  const plotBottom = viewportBottom - padB;
  const plotH = Math.max(120, plotBottom - plotTop);

  const seasonCount = Math.max(1, endSzn - startSzn + 1);
  const transitions = Math.max(0, seasonCount - 1);
  const seasonIndices = Array.from({ length: seasonCount }, (_, i) => startSzn + i);
  const xTickStep =
    seasonCount <= 14 ? 1 : seasonCount <= 28 ? 2 : seasonCount <= 55 ? 5 : 10;

  const scale = computeRaceYAxisScale(activeSeries, yAxis, metric);

  const getX = (seasonFloat: number): number => {
    if (seasonCount <= 1) return plotLeft + plotW * 0.5;
    const ratio = (seasonFloat - startSzn) / (seasonCount - 1);
    return plotLeft + ratio * plotW;
  };

  const getY = (pt: RaceTrajectoryPoint): number => {
    if (yAxis === 'rank') {
      const rank = pt.rank ?? scale.maxRankFloor;
      const ratio = Math.min(
        1,
        Math.max(0, (rank - 1) / Math.max(1, scale.maxRankFloor - 1))
      );
      return plotTop + ratio * plotH;
    }
    const span = Math.max(1e-4, scale.maxYVal - scale.minYVal);
    const ratio = Math.min(1, Math.max(0, (pt.value - scale.minYVal) / span));
    return plotBottom - ratio * plotH;
  };

  const compiledSeries = compileRaceSeriesGeometry(activeSeries, getX, getY);

  const clubNames = compiledSeries.map((s) => s.club);
  const legendCrests = buildClubCrestSpriteCache(clubNames, 8, clubMeta);
  const riderCrests = buildClubCrestSpriteCache(clubNames, 9.5, clubMeta);

  // Pre-bake static backdrop, chrome, axis gridlines, and X-axis ticks once
  const backdropCanvas = document.createElement('canvas');
  backdropCanvas.width = w;
  backdropCanvas.height = h;
  const bctx = backdropCanvas.getContext('2d')!;

  drawViceCityBackground(bctx, w, h, theme);

  // 1. Top Header Band
  bctx.fillStyle = c.headerBg;
  bctx.fillRect(0, 0, w, topBarH);
  bctx.fillStyle = c.primary;
  bctx.fillRect(0, 0, w, 2);
  bctx.fillStyle = c.border;
  bctx.fillRect(0, topBarH - 1, w, 1);

  bctx.textBaseline = 'middle';
  bctx.textAlign = 'left';
  bctx.fillStyle = '#ffffff';
  bctx.font = '700 22px "Titillium Web", sans-serif';
  const brandTitle = 'FIA MOTORSPORT ARCHIVES';
  bctx.fillText(brandTitle, 24, topBarH / 2 + 0.5);
  const brandW = bctx.measureText(brandTitle).width;

  bctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  bctx.fillRect(24 + brandW + 14, 14, 1, 22);

  bctx.fillStyle = c.muted;
  bctx.font = '600 11px "JetBrains Mono", monospace';
  bctx.fillText('CONSTRUCTOR RACE · TRAJECTORY', 24 + brandW + 28, topBarH / 2 + 0.5);

  // 2. Sharp 2px .sw-panel Container
  traceSharpRect(bctx, panelX, panelY, panelW, panelH, 2);
  bctx.fillStyle = c.panel;
  bctx.fill();

  bctx.save();
  traceSharpRect(bctx, panelX, panelY, panelW, panelH, 2);
  bctx.clip();

  bctx.fillStyle = c.panelAlt;
  bctx.fillRect(panelX, panelY, panelW, panelHeaderH);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  bctx.fillRect(panelX, panelY + panelHeaderH - 1, panelW, 1);

  bctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  bctx.fillRect(panelX, viewportTop - 1, panelW, 1);

  bctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
  bctx.fillRect(panelX, viewportTop, panelW, viewportH);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
  bctx.fillRect(railX, viewportTop, railW, viewportH);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  bctx.fillRect(railX, viewportTop, 1, viewportH);

  bctx.fillStyle = c.panelAlt;
  bctx.fillRect(panelX, viewportBottom, panelW, bottomBarH);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  bctx.fillRect(panelX, viewportBottom, panelW, 1);
  bctx.restore();

  traceSharpRect(bctx, panelX, panelY, panelW, panelH, 2);
  bctx.strokeStyle = c.border;
  bctx.lineWidth = 1;
  bctx.stroke();

  // Panel Header Left
  bctx.textBaseline = 'middle';
  bctx.textAlign = 'left';
  bctx.fillStyle = '#ffffff';
  bctx.font = '700 16px "Titillium Web", sans-serif';
  const heroTitle = metricLabel.toUpperCase();
  bctx.fillText(heroTitle, panelX + 18, panelY + panelHeaderH / 2 + 0.5);
  const heroTitleW = bctx.measureText(heroTitle).width;

  bctx.fillStyle = c.muted;
  bctx.font = '500 11px "JetBrains Mono", monospace';
  bctx.fillText(
    `S${startSzn + 1}–S${endSzn + 1} · ${compiledSeries.length}/${MAX_RACE_TRAJECTORY_CLUBS} Constructors`,
    panelX + 18 + heroTitleW + 12,
    panelY + panelHeaderH / 2 + 0.5
  );

  // Panel Header Right: Value | Rank Segmented Indicator
  const yAxisPills: { id: RaceTrajectoryYAxis; label: string }[] = [
    { id: 'value', label: 'Value' },
    { id: 'rank', label: 'Rank' },
  ];
  bctx.save();
  bctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  const pillH = 22;
  const pillPadX = 11;
  const pillWs = yAxisPills.map((p) => Math.ceil(bctx.measureText(p.label).width) + pillPadX * 2);
  const groupW = pillWs.reduce((a, b) => a + b, 0) + 4;
  const groupH = pillH + 4;
  const groupX = panelX + panelW - 16 - groupW;
  const groupY = panelY + (panelHeaderH - groupH) / 2;

  traceSharpRect(bctx, groupX, groupY, groupW, groupH, 2);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  bctx.fill();
  bctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  bctx.lineWidth = 1;
  bctx.stroke();

  let pxCursor = groupX + 2;
  for (let i = 0; i < yAxisPills.length; i++) {
    const p = yAxisPills[i];
    const pw = pillWs[i];
    const active = p.id === yAxis;
    if (active) {
      traceSharpRect(bctx, pxCursor, groupY + 2, pw, pillH, 1);
      bctx.fillStyle = '#ffffff';
      bctx.fill();
    }
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.fillStyle = active ? c.onPrimary : 'rgba(255, 255, 255, 0.72)';
    bctx.fillText(p.label, pxCursor + pw / 2, groupY + groupH / 2 + 0.5);
    pxCursor += pw;
  }
  bctx.restore();

  // 3. Plot Grid & Shaded Zones
  if (yAxis === 'rank') {
    const stepH = plotH / Math.max(1, scale.maxRankFloor - 1);
    const leaderWashH = Math.max(20, stepH * 1.15);
    const titleGrad = bctx.createLinearGradient(0, plotTop - 6, 0, plotTop - 6 + leaderWashH);
    titleGrad.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
    titleGrad.addColorStop(1, 'rgba(251, 191, 36, 0.01)');
    bctx.fillStyle = titleGrad;
    bctx.fillRect(plotLeft, plotTop - 6, plotW, leaderWashH);

    // Subtle podium wash (#1-#3)
    const podiumH = Math.max(32, stepH * 2.15);
    bctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    bctx.fillRect(plotLeft, plotTop - 6, plotW, podiumH);

    for (const rank of scale.rankGuides) {
      const gy =
        plotTop + ((rank - 1) / Math.max(1, scale.maxRankFloor - 1)) * plotH;
      bctx.save();
      bctx.strokeStyle =
        rank === 1
          ? 'rgba(251, 191, 36, 0.40)'
          : rank === 3
            ? 'rgba(255, 255, 255, 0.14)'
            : 'rgba(255, 255, 255, 0.08)';
      if (rank !== 1) bctx.setLineDash([3, 3]);
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(plotLeft, Math.round(gy) + 0.5);
      bctx.lineTo(plotRight, Math.round(gy) + 0.5);
      bctx.stroke();
      bctx.restore();

      bctx.textAlign = 'right';
      bctx.textBaseline = 'middle';
      bctx.fillStyle =
        rank === 1 ? '#fbbf24' : rank === 3 ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.46)';
      bctx.font = `${rank === 1 ? '700' : '600'} 10px "JetBrains Mono", monospace`;
      bctx.fillText(`#${rank}`, plotLeft - 10, gy);
    }
  } else {
    const span = Math.max(1e-4, scale.maxYVal - scale.minYVal);
    for (const t of scale.ticks) {
      const ty = plotBottom - ((t - scale.minYVal) / span) * plotH;
      bctx.save();
      bctx.strokeStyle = t === 0 ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.08)';
      if (t !== 0) bctx.setLineDash([3, 3]);
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(plotLeft, Math.round(ty) + 0.5);
      bctx.lineTo(plotRight, Math.round(ty) + 0.5);
      bctx.stroke();
      bctx.restore();

      bctx.textAlign = 'right';
      bctx.textBaseline = 'middle';
      bctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
      bctx.font = '600 10px "JetBrains Mono", monospace';
      bctx.fillText(formatRaceAxisTick(metric, t), plotLeft - 10, ty);
    }
  }

  // X-Axis Season Ticks & Vertical Hairlines
  bctx.textAlign = 'center';
  bctx.textBaseline = 'top';
  bctx.font = '600 10px "JetBrains Mono", monospace';
  seasonIndices.forEach((s, i) => {
    const showLabel =
      i === 0 || i === seasonIndices.length - 1 || i % xTickStep === 0;
    if (!showLabel) return;
    const tx = getX(s);
    bctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.moveTo(Math.round(tx) + 0.5, plotTop - 4);
    bctx.lineTo(Math.round(tx) + 0.5, plotBottom + 4);
    bctx.stroke();

    bctx.fillStyle = 'rgba(255, 255, 255, 0.54)';
    bctx.fillText(`S${s + 1}`, tx, plotBottom + 10);
  });

  // Bottom bar static rail track
  const progRailX = panelX + 16;
  const progRailW = panelW - 32;
  const progRailY = viewportBottom + bottomBarH - 10;
  traceSharpRect(bctx, progRailX, progRailY, progRailW, 4, 2);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  bctx.fill();

  bctx.textAlign = 'left';
  bctx.textBaseline = 'middle';
  bctx.font = '600 9.5px "JetBrains Mono", monospace';
  bctx.fillStyle = c.muted;
  bctx.fillText(
    yAxis === 'rank'
      ? 'LEADERBOARD RANK TRAJECTORY · #1 AT TOP'
      : 'CUMULATIVE RACE TRAJECTORY · ALL-TIME ARCHIVE',
    panelX + 16,
    viewportBottom + 11
  );

  // Footer
  bctx.fillStyle = c.muted;
  bctx.font = '600 10px "JetBrains Mono", monospace';
  bctx.textAlign = 'left';
  bctx.fillText('FIA MOTORSPORT ARCHIVES · RACE TRAJECTORY STUDIO', 24, h - 14);
  bctx.textAlign = 'right';
  bctx.fillText(`SZN ${startSzn + 1} — SZN ${endSzn + 1}`, w - 24, h - 14);

  // Working animation canvas
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const renderFrameAt = (currentT: number, isFinalFreeze: boolean) => {
    ctx.drawImage(backdropCanvas, 0, 0);

    const displaySznIdx = Math.min(endSzn, Math.max(startSzn, Math.floor(currentT + 0.001)));
    const progressRatio =
      transitions <= 0 ? 1 : Math.max(0, Math.min(1, (currentT - startSzn) / transitions));

    // A. Live solid-white SZN badge in Top Header Bar
    ctx.save();
    const badgeText = `SZN ${displaySznIdx + 1}`;
    ctx.font = '700 16px "Titillium Web", sans-serif';
    const badgeW = Math.max(70, Math.ceil(ctx.measureText(badgeText).width) + 22);
    const badgeH = 26;
    const badgeX = w - 24 - badgeW;
    const badgeY = (topBarH - badgeH) / 2;
    traceSharpRect(ctx, badgeX, badgeY, badgeW, badgeH, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.onPrimary;
    ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
    ctx.restore();

    // B. Subtle oversized condensed season watermark inside stage
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.font = '700 84px "Titillium Web", sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.065)';
    ctx.fillText(`S${displaySznIdx + 1}`, plotRight - 4, plotBottom - 4);
    ctx.restore();

    // C. Evaluate all active series at currentT
    const liveTips: LiveRaceTip[] = [];
    for (const cs of compiledSeries) {
      const ev = evaluateCompiledRaceSeriesAt(cs, currentT);
      if (!ev) continue;

      const valueLabel = formatRaceValue(metric, ev.interpValue);
      const rankLabel = ev.displayRank !== null ? `#${ev.displayRank}` : '—';

      liveTips.push({
        club: cs.club,
        color: cs.color,
        tipX: ev.tipX,
        tipY: ev.tipY,
        endY: ev.tipY,
        dockY: ev.tipY,
        tagLabel: yAxis === 'rank' ? rankLabel : valueLabel,
        dockValue: yAxis === 'rank' ? rankLabel : valueLabel,
        dockSub: yAxis === 'rank' ? valueLabel : rankLabel,
        isLeaderNow: ev.isLeaderNow,
        seasonsAtOneSoFar: ev.seasonsAtOneSoFar,
      });
    }

    // D. Row 2: Live Legend Strip
    ctx.save();
    const legendCy = panelY + panelHeaderH + legendH / 2;
    let lx = panelX + 18;
    const legendMaxX = panelX + panelW - 18;
    for (const cs of compiledSeries) {
      if (lx > legendMaxX - 90) break;
      const tip = liveTips.find((t) => t.club === cs.club);
      ctx.fillStyle = cs.color;
      ctx.fillRect(lx, legendCy - 1.5, 13, 3);
      lx += 18;

      const lSprite = legendCrests.get(cs.club);
      if (lSprite) {
        ctx.drawImage(
          lSprite,
          Math.round(lx + 8 - lSprite.width / 2),
          Math.round(legendCy - lSprite.height / 2)
        );
      }
      lx += 20;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#ffffff';
      const clubLabel = clipText(ctx, cs.club.toUpperCase(), 112);
      ctx.fillText(clubLabel, lx, legendCy + 0.5);
      lx += ctx.measureText(clubLabel).width + 6;

      if (tip && tip.seasonsAtOneSoFar > 0) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        const crownStr = `· ${tip.seasonsAtOneSoFar}×#1`;
        ctx.fillText(crownStr, lx, legendCy + 0.5);
        lx += ctx.measureText(crownStr).width + 6;
      }

      lx += 12;
    }
    ctx.restore();

    // E. Vertical Live Playhead Hairline (hidden on final freeze)
    if (!isFinalFreeze && transitions > 0) {
      const headX = getX(currentT);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(headX, plotTop - 6);
      ctx.lineTo(headX, plotBottom + 4);
      ctx.stroke();
      ctx.restore();
    }

    // F. Draw Partial Monotone Splines & Gap Bridges up to currentT
    for (const cs of compiledSeries) {
      if (currentT < cs.firstSeason - 1e-4) continue;

      // Dashed gap bridges
      for (const gap of cs.gaps) {
        if (currentT <= gap.fromSeason + 1e-4) continue;
        const u = Math.min(1, (currentT - gap.fromSeason) / Math.max(1, gap.toSeason - gap.fromSeason));
        ctx.save();
        ctx.strokeStyle = cs.color;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(gap.x1, gap.y1);
        ctx.lineTo(gap.x1 + (gap.x2 - gap.x1) * u, gap.y1 + (gap.y2 - gap.y1) * u);
        ctx.stroke();
        ctx.restore();
      }

      // Contiguous monotone cubic runs
      for (const run of cs.runs) {
        if (currentT <= run.startSeason + 1e-4) continue;
        ctx.save();
        ctx.strokeStyle = cs.color;
        ctx.lineWidth = 2.75;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(run.points[0].x, run.points[0].y);

        for (let i = 0; i < run.segments.length; i++) {
          const segStartS = run.startSeason + i;
          const segEndS = segStartS + 1;
          if (currentT <= segStartS + 1e-4) break;
          const seg = run.segments[i];
          if (currentT >= segEndS - 1e-4) {
            ctx.bezierCurveTo(seg.cp1x, seg.cp1y, seg.cp2x, seg.cp2y, seg.x1, seg.y1);
          } else {
            const u = Math.max(0, Math.min(1, currentT - segStartS));
            const sub = splitCubicSegmentPrefix(seg, u);
            ctx.bezierCurveTo(sub.cp1x, sub.cp1y, sub.cp2x, sub.cp2y, sub.x1, sub.y1);
            break;
          }
        }
        ctx.stroke();
        ctx.restore();
      }

      // Discrete season nodes already passed
      for (const pt of cs.points) {
        if (pt.seasonIndex > currentT - 0.04) continue;
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.isLeader ? 3.5 : 2.3, 0, Math.PI * 2);
        ctx.fillStyle = pt.isLeader ? '#fbbf24' : cs.color;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(11, 12, 16, 0.90)';
        ctx.stroke();
        ctx.restore();
      }
    }

    // G. Collision-resolved Live Tip Tags + Riding Club Crests
    const resolvedTags = resolveVerticalCollisions(
      liveTips.map((t) => ({ club: t.club, endY: t.tipY, dockY: t.tipY })),
      plotTop + 2,
      plotBottom - 2,
      20
    );
    const tagYMap = new Map(resolvedTags.map((t) => [t.club, t.dockY]));

    for (const tip of liveTips) {
      // Halo ring on riding tip
      ctx.save();
      ctx.beginPath();
      ctx.arc(tip.tipX, tip.tipY, 12.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(11, 12, 16, 0.94)';
      ctx.fill();
      ctx.lineWidth = tip.isLeaderNow ? 2.2 : 1.7;
      ctx.strokeStyle = tip.isLeaderNow ? '#f5c542' : tip.color;
      ctx.stroke();
      ctx.restore();

      const rSprite = riderCrests.get(tip.club);
      if (rSprite) {
        ctx.drawImage(
          rSprite,
          Math.round(tip.tipX - rSprite.width / 2),
          Math.round(tip.tipY - rSprite.height / 2)
        );
      }

      if (!isFinalFreeze) {
        ctx.save();
        ctx.font = '700 10px "JetBrains Mono", monospace';
        const tw = Math.ceil(ctx.measureText(tip.tagLabel).width) + 10;
        const th = 16;
        const placeLeft = tip.tipX + 16 + tw > plotRight + 8;
        const tx = placeLeft ? tip.tipX - 15 - tw : tip.tipX + 15;
        const ty = (tagYMap.get(tip.club) ?? tip.tipY) - th / 2;

        traceSharpRect(ctx, tx, ty, tw, th, 2);
        ctx.fillStyle = 'rgba(11, 12, 16, 0.94)';
        ctx.fill();
        ctx.strokeStyle = tip.color;
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = tip.color;
        ctx.fillText(tip.tagLabel, tx + tw / 2, ty + th / 2 + 0.5);
        ctx.restore();
      }
    }

    // H. Right-Rail Live Standings Dock
    const resolvedDock = resolveVerticalCollisions(
      liveTips.map((t) => ({ ...t })),
      plotTop + 4,
      plotBottom - 4,
      36
    );

    for (const item of resolvedDock) {
      if (isFinalFreeze || item.tipX >= plotRight - 14) {
        const midX = Math.min(railX - 6, item.tipX + 10);
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = 1.1;
        ctx.globalAlpha = 0.45;
        if (Math.abs(item.dockY - item.tipY) > 2) {
          ctx.setLineDash([2, 2]);
        }
        ctx.beginPath();
        ctx.moveTo(item.tipX + 12, item.tipY);
        ctx.lineTo(midX, item.tipY);
        ctx.lineTo(railX, item.dockY);
        ctx.stroke();
        ctx.restore();
      }

      const rowCy = item.dockY;
      traceSharpRect(ctx, railX + 8, rowCy - 8, 4, 16, 1);
      ctx.fillStyle = item.color;
      ctx.fill();

      const dSprite = riderCrests.get(item.club);
      if (dSprite) {
        ctx.drawImage(
          dSprite,
          Math.round(railX + 26 - dSprite.width / 2),
          Math.round(rowCy - dSprite.height / 2)
        );
      }

      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = item.color;
      ctx.fillText(item.dockValue, panelX + panelW - 10, rowCy - 4.5);
      const valW = ctx.measureText(item.dockValue).width;

      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillStyle = c.muted;
      ctx.fillText(item.dockSub, panelX + panelW - 10, rowCy + 7.5);
      const subW = ctx.measureText(item.dockSub).width;

      const rightBlockW = Math.max(valW, subW);
      const nameStartX = railX + 40;
      const maxClubW = Math.max(40, panelX + panelW - 10 - rightBlockW - nameStartX - 8);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillText(clipText(ctx, item.club.toUpperCase(), maxClubW), nameStartX, rowCy + 0.5);
      ctx.restore();
    }

    // I. Bottom Progress Fill
    const fillW = Math.max(progressRatio > 0 ? 6 : 0, Math.round(progRailW * progressRatio));
    if (fillW > 0) {
      ctx.save();
      traceSharpRect(ctx, progRailX, progRailY, fillW, 4, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }
  };

  // Frame cadence: 33.3 FPS matching live playback speed
  const frameDelayMs = 30;
  const clampedMsPerSeason = Math.max(360, Math.min(1400, speedMs));
  const idealSubSteps = Math.max(10, Math.round(clampedMsPerSeason / frameDelayMs));
  const maxTotalFrames = 620;
  const subSteps =
    transitions === 0
      ? 1
      : Math.max(8, Math.min(idealSubSteps, Math.floor(maxTotalFrames / transitions)));

  const sampleCount = Math.min(6, Math.max(2, seasonCount));
  const sampleRgbas: Uint8ClampedArray[] = [];
  for (let k = 0; k < sampleCount; k++) {
    const ratio = sampleCount <= 1 ? 1 : k / (sampleCount - 1);
    const sampleT = startSzn + ratio * transitions;
    renderFrameAt(sampleT, k === sampleCount - 1);
    sampleRgbas.push(new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data));
  }

  const pinnedHexColors: string[] = [
    '#ffffff',
    '#f5c542',
    '#00d285',
    '#e10600',
    '#0b0c10',
    ...compiledSeries.map((s) => s.color),
  ];
  for (const s of compiledSeries) {
    const meta = getClubMeta(s.club, clubMeta);
    pinnedHexColors.push(meta.primaryColor, meta.secondaryColor);
  }

  const globalPalette = buildGlobalPaletteFromKeyframes(sampleRgbas, {
    maxColors: 256,
    pinnedHexColors,
  });
  if (onProgress) onProgress(8);
  await yieldToMainThread();

  const writer = createStreamingGifEncoder(w, h, globalPalette);
  const totalAnimFrames = transitions * subSteps;
  const totalFrames = totalAnimFrames + 1;

  for (let f = 0; f <= totalAnimFrames; f++) {
    const isFinal = f === totalAnimFrames;
    const currentT =
      transitions === 0 ? endSzn : startSzn + (f / totalAnimFrames) * transitions;
    renderFrameAt(currentT, isFinal);

    const img = ctx.getImageData(0, 0, w, h);
    const delay = isFinal ? 2200 : f === 0 ? 360 : frameDelayMs;
    writer.addFrame(img.data, delay);

    if ((f + 1) % 4 === 0 || isFinal) {
      if (onProgress) {
        onProgress(8 + Math.round(((f + 1) / totalFrames) * 92));
      }
      await yieldToMainThread();
    }
  }

  const blob = writer.finish();
  const clubsSlug =
    compiledSeries.length === 1
      ? compiledSeries[0].club.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      : `${compiledSeries.length}-constructors`;
  downloadBlob(
    blob,
    `fia-race-trajectory-${metric}-${yAxis}-${clubsSlug}-s${startSzn + 1}-to-s${endSzn + 1}.gif`
  );
}

/**
 * Helper re-export for ordinal ranks inside tooltips.
 */
export { formatOrdinal };
