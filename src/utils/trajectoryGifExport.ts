import type { ClubMeta, StarWarsTheme } from '../types';
import {
  formatOrdinal,
  type AllTimeDivisionScope,
  type SeasonFinishPoint,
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

export type TrajectoryGifMetric = 'position' | 'points' | 'ppg' | 'cumulative';
export type TrajectoryGifSpeed = 'slow' | 'normal' | 'fast';
export type TrajectoryPositionLayout = 'elite_only' | 'gellhorn_only' | 'pyramid';

export interface TrajectoryGifPoint {
  seasonIndex: number;
  pt: SeasonFinishPoint;
  value: number;
  cumulativePts: number;
  ppg: number;
  promotedFromPrev: boolean;
  relegatedFromPrev: boolean;
}

export interface TrajectoryGifSeries {
  club: string;
  color: string;
  points: TrajectoryGifPoint[];
}

export interface TrajectoryGifExportParams {
  division: AllTimeDivisionScope;
  metric: TrajectoryGifMetric;
  theme: StarWarsTheme;
  minSeason: number;
  maxSeason: number;
  maxEliteSize: number;
  maxGellhornSize: number;
  positionLayout: TrajectoryPositionLayout;
  series: TrajectoryGifSeries[];
  clubMeta?: Record<string, ClubMeta>;
  speed: TrajectoryGifSpeed;
  onProgress?: (percent: number) => void;
}

interface CompiledRun {
  startSeason: number;
  endSeason: number;
  points: { seasonIndex: number; x: number; y: number }[];
  segments: CubicBezierSegment[];
}

interface CompiledGap {
  fromSeason: number;
  toSeason: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface CompiledSeries {
  club: string;
  color: string;
  points: (TrajectoryGifPoint & { x: number; y: number })[];
  runs: CompiledRun[];
  gaps: CompiledGap[];
  firstSeason: number;
  lastSeason: number;
}

interface LiveTipState {
  club: string;
  color: string;
  tipX: number;
  tipY: number;
  endY: number;
  dockY: number;
  tagLabel: string;
  dockValue: string;
  dockSub: string;
  isChampionNow: boolean;
  finished: boolean;
  titlesSoFar: number;
}

const METRIC_LABELS: Record<TrajectoryGifMetric, string> = {
  position: 'POSITION',
  points: 'POINTS',
  ppg: 'PPG',
  cumulative: 'CUMULATIVE',
};

const METRIC_PILLS: { id: TrajectoryGifMetric; label: string }[] = [
  { id: 'position', label: 'Position' },
  { id: 'points', label: 'Points' },
  { id: 'ppg', label: 'PPG' },
  { id: 'cumulative', label: 'Cumulative' },
];

/**
 * 1:1 Website-Matched 33 FPS Animated GIF Exporter for Club Finish Trajectory.
 *
 * Reproduces every architectural detail of the live ClubTrajectoryStudio:
 * - Active GTA 6 / Vice City theme wash + bottom-right palm silhouettes
 * - Full-width top Vice City Archives bar + live solid-white SZN badge
 * - Sharp 2px translucent .sw-panel with elevated header, 4-way metric pills,
 *   and live-updating club legend strip (with dynamic title stars)
 * - Exact shaded Pyramid zones (Elite #1 gold wash, Rel Zone crimson wash,
 *   dashed Promotion/Relegation threshold, Gellhorn #1 mint wash) or dashed numeric ticks
 * - Fritsch-Carlson monotone splines drawn smoothly via De Casteljau subdivision
 * - Live club crests riding the front tips with collision-resolved rank/value tags
 * - Live collision-resolved right-rail club standings dock + 2.2s end freeze
 */
export async function exportClubTrajectoryGif(
  params: TrajectoryGifExportParams
): Promise<void> {
  const {
    division,
    metric,
    theme,
    minSeason,
    maxSeason,
    maxEliteSize,
    maxGellhornSize,
    positionLayout,
    series,
    clubMeta,
    speed,
    onProgress,
  } = params;

  const activeSeries = series.filter((s) => s.points.length > 0);
  if (activeSeries.length === 0) return;

  await document.fonts.ready;
  await preloadCustomEmblems(clubMeta);

  // Studio widescreen canvas geometry (exact proportion of desktop hero studio)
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

  const railW = 212;
  const stageX = panelX;
  const stageW = panelW - railW;
  const railX = panelX + stageW;

  const padL = metric === 'position' ? 76 : 58;
  const padR = 24;
  const padT = 26;
  const padB = 34;

  const plotLeft = stageX + padL;
  const plotRight = stageX + stageW - padR;
  const plotW = Math.max(240, plotRight - plotLeft);
  const plotTop = viewportTop + padT;
  const plotBottom = viewportBottom - padB;
  const plotH = Math.max(120, plotBottom - plotTop);

  // Position mode exact band geometry (1:1 mirror of ClubTrajectoryStudio.tsx)
  const eliteTop = plotTop;
  const eliteBottom =
    positionLayout === 'elite_only'
      ? plotBottom
      : positionLayout === 'gellhorn_only'
        ? plotTop
        : plotTop + Math.round(plotH * 0.56);
  const dividerY =
    positionLayout === 'pyramid' ? eliteBottom + Math.round(plotH * 0.065) : -1;
  const gellhornTop =
    positionLayout === 'gellhorn_only'
      ? plotTop
      : positionLayout === 'pyramid'
        ? dividerY + Math.round(plotH * 0.055)
        : plotBottom;
  const gellhornBottom = plotBottom;

  const seasonCount = Math.max(1, maxSeason - minSeason + 1);
  const transitions = Math.max(0, seasonCount - 1);
  const seasonIndices = Array.from({ length: seasonCount }, (_, i) => minSeason + i);
  const xTickStep =
    seasonCount <= 14 ? 1 : seasonCount <= 28 ? 2 : seasonCount <= 55 ? 5 : 10;

  // Numeric Y-scale (identical to ClubTrajectoryStudio.tsx)
  const numericScale = (() => {
    if (metric === 'position') {
      return { minYVal: 0, maxYVal: 1, ticks: [] as number[] };
    }
    const vals: number[] = [];
    activeSeries.forEach((s) => s.points.forEach((p) => vals.push(p.value)));
    if (vals.length === 0) {
      return {
        minYVal: 0,
        maxYVal: metric === 'ppg' ? 3 : 50,
        ticks: metric === 'ppg' ? [0, 1, 2, 3] : [0, 25, 50],
      };
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    if (metric === 'ppg') {
      const low = Math.max(0, Math.floor((rawMin - 0.15) * 4) / 4);
      const high = Math.min(3.0, Math.ceil((rawMax + 0.15) * 4) / 4);
      const safeHigh = high <= low ? Math.min(3.0, low + 0.5) : high;
      const ticks = buildNiceTicks(low, safeHigh, 5, 2);
      return { minYVal: ticks[0], maxYVal: ticks[ticks.length - 1], ticks };
    }
    const low = metric === 'cumulative' ? 0 : Math.max(0, Math.floor((rawMin - 4) / 5) * 5);
    const high = Math.max(
      low + 10,
      Math.ceil((rawMax + (metric === 'cumulative' ? 12 : 4)) / 5) * 5
    );
    const ticks = buildNiceTicks(low, high, 5, 0);
    return { minYVal: ticks[0], maxYVal: ticks[ticks.length - 1], ticks };
  })();

  const getX = (seasonFloat: number): number => {
    if (seasonCount <= 1) return plotLeft + plotW * 0.5;
    const ratio = (seasonFloat - minSeason) / (seasonCount - 1);
    return plotLeft + ratio * plotW;
  };

  const getY = (p: TrajectoryGifPoint): number => {
    if (metric === 'position') {
      if (p.pt.tier === 'premier') {
        const denom = Math.max(1, p.pt.totalTeams - 1);
        const ratio = Math.min(1, Math.max(0, (p.pt.pos - 1) / denom));
        return eliteTop + ratio * (eliteBottom - eliteTop);
      }
      const denom = Math.max(1, p.pt.totalTeams - 1);
      const ratio = Math.min(1, Math.max(0, (p.pt.pos - 1) / denom));
      return gellhornTop + ratio * (gellhornBottom - gellhornTop);
    }
    const span = Math.max(1e-4, numericScale.maxYVal - numericScale.minYVal);
    const ratio = Math.min(1, Math.max(0, (p.value - numericScale.minYVal) / span));
    return plotBottom - ratio * plotH;
  };

  // Pre-compile Fritsch-Carlson monotone spline segments & gap bridges for every club
  const compiledSeries: CompiledSeries[] = activeSeries.map((s) => {
    const pts = s.points.map((p) => ({
      ...p,
      x: getX(p.seasonIndex),
      y: getY(p),
    }));

    const runs: CompiledRun[] = [];
    const gaps: CompiledGap[] = [];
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
    };
  });

  const divisionTitle =
    division === 'premier'
      ? 'FIA Formula One'
      : division === 'championship'
        ? 'FIA Formula Two'
        : 'Full FIA Ladder';

  // Pre-bake cached crest sprites (legend: 8.5px radius, live rider & dock: 9.5px radius)
  const clubNames = compiledSeries.map((s) => s.club);
  const legendCrests = buildClubCrestSpriteCache(clubNames, 8, clubMeta);
  const riderCrests = buildClubCrestSpriteCache(clubNames, 9.5, clubMeta);

  // Pre-bake static F1 carbon backdrop + panel chrome + shaded ladder zones + grid once!
  const backdropCanvas = document.createElement('canvas');
  backdropCanvas.width = w;
  backdropCanvas.height = h;
  const bctx = backdropCanvas.getContext('2d')!;

  drawViceCityBackground(bctx, w, h, theme);

  // 1. Top Website Header Band
  bctx.fillStyle = c.headerBg;
  bctx.fillRect(0, 0, w, topBarH);
  bctx.fillStyle = c.primary;
  bctx.fillRect(0, 0, w, 2);
  bctx.fillStyle = c.border;
  bctx.fillRect(0, topBarH - 1, w, 1);

  bctx.textBaseline = 'middle';
  bctx.textAlign = 'left';
  bctx.fillStyle = '#ffffff';
  bctx.font = '700 20px "Titillium Web", sans-serif';
  const brandTitle = 'FIA MOTORSPORT ARCHIVES';
  bctx.fillText(brandTitle, 24, topBarH / 2 + 0.5);
  const brandW = bctx.measureText(brandTitle).width;

  bctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  bctx.fillRect(24 + brandW + 14, 14, 1, 22);

  bctx.fillStyle = c.muted;
  bctx.font = '600 11px "JetBrains Mono", monospace';
  bctx.fillText('CONSTRUCTOR FINISH TRAJECTORY', 24 + brandW + 28, topBarH / 2 + 0.5);

  // 2. Main Sharp 2px .sw-panel Container
  traceSharpRect(bctx, panelX, panelY, panelW, panelH, 2);
  bctx.fillStyle = c.panel;
  bctx.fill();

  bctx.save();
  traceSharpRect(bctx, panelX, panelY, panelW, panelH, 2);
  bctx.clip();

  // Row 1: Studio Hero Header elevated surface
  bctx.fillStyle = c.panelAlt;
  bctx.fillRect(panelX, panelY, panelW, panelHeaderH);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  bctx.fillRect(panelX, panelY + panelHeaderH - 1, panelW, 1);

  // Row 2: Club Legend Strip bottom hairline
  bctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  bctx.fillRect(panelX, viewportTop - 1, panelW, 1);

  // Row 3: Chart Viewport dark backdrop (`bg-black/20`) + Right-Rail tint & divider
  bctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
  bctx.fillRect(panelX, viewportTop, panelW, viewportH);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
  bctx.fillRect(railX, viewportTop, railW, viewportH);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  bctx.fillRect(railX, viewportTop, 1, viewportH);

  // Row 4: Bottom Helper & Progress Rail Bar
  bctx.fillStyle = c.panelAlt;
  bctx.fillRect(panelX, viewportBottom, panelW, bottomBarH);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  bctx.fillRect(panelX, viewportBottom, panelW, 1);
  bctx.restore();

  // Outer 1px .sw-panel hairline border
  traceSharpRect(bctx, panelX, panelY, panelW, panelH, 2);
  bctx.strokeStyle = c.border;
  bctx.lineWidth = 1;
  bctx.stroke();

  // Studio Hero Header Text (Left)
  bctx.textBaseline = 'middle';
  bctx.textAlign = 'left';
  bctx.fillStyle = '#ffffff';
  bctx.font = '700 15px "Titillium Web", sans-serif';
  const heroTitle = 'CONSTRUCTOR FINISH TRAJECTORY';
  bctx.fillText(heroTitle, panelX + 18, panelY + panelHeaderH / 2 + 0.5);
  const heroTitleW = bctx.measureText(heroTitle).width;

  bctx.fillStyle = c.muted;
  bctx.font = '500 11.5px "JetBrains Mono", monospace';
  bctx.fillText(
    `${divisionTitle} · S${minSeason + 1}–S${maxSeason + 1} · ${compiledSeries.length}/6 Constructors`,
    panelX + 18 + heroTitleW + 12,
    panelY + panelHeaderH / 2 + 0.5
  );

  // Studio Hero Header 4-Way Metric Segmented Control (Right — exact mirror of website pills)
  bctx.save();
  bctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  const pillHeights = 22;
  const pillPadX = 10;
  const pillWidths = METRIC_PILLS.map((p) => Math.ceil(bctx.measureText(p.label).width) + pillPadX * 2);
  const groupW = pillWidths.reduce((a, b) => a + b, 0) + 4;
  const groupH = pillHeights + 4;
  const groupX = panelX + panelW - 16 - groupW;
  const groupY = panelY + (panelHeaderH - groupH) / 2;

  traceSharpRect(bctx, groupX, groupY, groupW, groupH, 2);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  bctx.fill();
  bctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  bctx.lineWidth = 1;
  bctx.stroke();

  let pxCursor = groupX + 2;
  for (let i = 0; i < METRIC_PILLS.length; i++) {
    const p = METRIC_PILLS[i];
    const pw = pillWidths[i];
    const active = p.id === metric;
    if (active) {
      traceSharpRect(bctx, pxCursor, groupY + 2, pw, pillHeights, 1);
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

  // 3. Shaded Pyramid Zones OR Numeric Horizontal Gridlines (exact website colors & labels)
  const eliteBandH = Math.max(0, eliteBottom - eliteTop);
  const eliteTitleH =
    positionLayout !== 'gellhorn_only' && maxEliteSize > 2
      ? Math.max(18, (eliteBandH / Math.max(1, maxEliteSize - 1)) * 1.15)
      : 22;
  const eliteRelH =
    positionLayout !== 'gellhorn_only' && maxEliteSize >= 6
      ? Math.max(24, (eliteBandH / Math.max(1, maxEliteSize - 1)) * 2.5)
      : 26;
  const gellBandH = Math.max(0, gellhornBottom - gellhornTop);
  const gellPromoH =
    positionLayout !== 'elite_only' && maxGellhornSize >= 6
      ? Math.max(20, (gellBandH / Math.max(1, maxGellhornSize - 1)) * 2.5)
      : 22;

  if (metric === 'position') {
    if (positionLayout !== 'gellhorn_only') {
      // Elite base surface
      bctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
      bctx.fillRect(plotLeft, eliteTop - 6, plotW, eliteBandH + 12);

      // Gold title crown wash
      const titleGrad = bctx.createLinearGradient(0, eliteTop - 6, 0, eliteTop - 6 + eliteTitleH);
      titleGrad.addColorStop(0, 'rgba(251, 191, 36, 0.14)');
      titleGrad.addColorStop(1, 'rgba(251, 191, 36, 0.01)');
      bctx.fillStyle = titleGrad;
      bctx.fillRect(plotLeft, eliteTop - 6, plotW, eliteTitleH);

      // Relegation danger crimson wash
      const relTop = Math.max(eliteTop, eliteBottom - eliteRelH + 6);
      const relGrad = bctx.createLinearGradient(0, relTop, 0, relTop + eliteRelH);
      relGrad.addColorStop(0, 'rgba(255, 107, 139, 0.01)');
      relGrad.addColorStop(1, 'rgba(255, 107, 139, 0.12)');
      bctx.fillStyle = relGrad;
      bctx.fillRect(plotLeft, relTop, plotW, eliteRelH);

      // ELITE #1 guide + label
      bctx.strokeStyle = 'rgba(251, 191, 36, 0.34)';
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(plotLeft, Math.round(eliteTop) + 0.5);
      bctx.lineTo(plotRight, Math.round(eliteTop) + 0.5);
      bctx.stroke();

      bctx.textAlign = 'right';
      bctx.textBaseline = 'middle';
      bctx.fillStyle = '#f5c542';
      bctx.font = '700 10px "JetBrains Mono", monospace';
      bctx.fillText('F1 #1', plotLeft - 10, eliteTop);

      if (positionLayout === 'elite_only' && maxEliteSize >= 8) {
        const midGuides = [
          { pos: 3, label: '#3' },
          { pos: Math.round(maxEliteSize * 0.5), label: `#${Math.round(maxEliteSize * 0.5)}` },
        ];
        for (const g of midGuides) {
          const gy = eliteTop + ((g.pos - 1) / Math.max(1, maxEliteSize - 1)) * eliteBandH;
          bctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
          bctx.beginPath();
          bctx.moveTo(plotLeft, Math.round(gy) + 0.5);
          bctx.lineTo(plotRight, Math.round(gy) + 0.5);
          bctx.stroke();

          bctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
          bctx.font = '500 10px "JetBrains Mono", monospace';
          bctx.fillText(g.label, plotLeft - 10, gy);
        }
      }

      if (positionLayout === 'pyramid') {
        const midY = (eliteTop + eliteBottom) / 2;
        bctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
        bctx.beginPath();
        bctx.moveTo(plotLeft, Math.round(midY) + 0.5);
        bctx.lineTo(plotRight, Math.round(midY) + 0.5);
        bctx.stroke();

        bctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        bctx.font = '500 9.5px "JetBrains Mono", monospace';
        bctx.fillText('MID', plotLeft - 10, midY);
      }

      // REL ZONE guide + label
      bctx.strokeStyle = 'rgba(255, 107, 139, 0.28)';
      bctx.beginPath();
      bctx.moveTo(plotLeft, Math.round(eliteBottom) + 0.5);
      bctx.lineTo(plotRight, Math.round(eliteBottom) + 0.5);
      bctx.stroke();

      bctx.fillStyle = '#ff453a';
      bctx.font = '700 9.5px "JetBrains Mono", monospace';
      bctx.fillText('DROP ZONE', plotLeft - 10, eliteBottom);
    }

    if (positionLayout === 'pyramid') {
      bctx.save();
      bctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      bctx.lineWidth = 1.25;
      bctx.setLineDash([6, 5]);
      bctx.beginPath();
      bctx.moveTo(plotLeft, Math.round(dividerY) + 0.5);
      bctx.lineTo(plotRight, Math.round(dividerY) + 0.5);
      bctx.stroke();
      bctx.restore();

      bctx.textAlign = 'left';
      bctx.textBaseline = 'alphabetic';
      bctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
      bctx.font = '600 9px "JetBrains Mono", monospace';
      bctx.fillText('F1 / F2 PROMOTION & DROP THRESHOLD', plotLeft + 6, dividerY - 4);
    }

    if (positionLayout !== 'elite_only') {
      bctx.fillStyle = 'rgba(0, 210, 133, 0.025)';
      bctx.fillRect(plotLeft, gellhornTop - 6, plotW, gellBandH + 12);

      const promoGrad = bctx.createLinearGradient(
        0,
        gellhornTop - 6,
        0,
        gellhornTop - 6 + gellPromoH
      );
      promoGrad.addColorStop(0, 'rgba(0, 210, 133, 0.12)');
      promoGrad.addColorStop(1, 'rgba(0, 210, 133, 0.01)');
      bctx.fillStyle = promoGrad;
      bctx.fillRect(plotLeft, gellhornTop - 6, plotW, gellPromoH);

      bctx.strokeStyle = 'rgba(0, 210, 133, 0.30)';
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(plotLeft, Math.round(gellhornTop) + 0.5);
      bctx.lineTo(plotRight, Math.round(gellhornTop) + 0.5);
      bctx.stroke();

      bctx.textAlign = 'right';
      bctx.textBaseline = 'middle';
      bctx.fillStyle = '#00d285';
      bctx.font = '700 10px "JetBrains Mono", monospace';
      bctx.fillText('F2 #1', plotLeft - 10, gellhornTop);

      bctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      bctx.beginPath();
      bctx.moveTo(plotLeft, Math.round(gellhornBottom) + 0.5);
      bctx.lineTo(plotRight, Math.round(gellhornBottom) + 0.5);
      bctx.stroke();

      bctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      bctx.font = '500 9.5px "JetBrains Mono", monospace';
      bctx.fillText('F2 GRID', plotLeft - 10, gellhornBottom);
    }
  } else {
    // Numeric Gridlines (Points, PPG, Cumulative)
    const span = Math.max(1e-4, numericScale.maxYVal - numericScale.minYVal);
    for (let i = 0; i < numericScale.ticks.length; i++) {
      const tickVal = numericScale.ticks[i];
      const ty = plotBottom - ((tickVal - numericScale.minYVal) / span) * plotH;
      bctx.save();
      bctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      bctx.lineWidth = 1;
      if (i > 0) bctx.setLineDash([3, 4]);
      bctx.beginPath();
      bctx.moveTo(plotLeft, Math.round(ty) + 0.5);
      bctx.lineTo(plotRight, Math.round(ty) + 0.5);
      bctx.stroke();
      bctx.restore();

      bctx.textAlign = 'right';
      bctx.textBaseline = 'middle';
      bctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      bctx.font = '500 10px "JetBrains Mono", monospace';
      bctx.fillText(
        metric === 'ppg' ? tickVal.toFixed(2) : String(Math.round(tickVal)),
        plotLeft - 10,
        ty
      );
    }
  }

  // Subtle Vertical Season Gridlines
  bctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  bctx.lineWidth = 1;
  for (const sIdx of seasonIndices) {
    const gx = Math.round(getX(sIdx)) + 0.5;
    bctx.beginPath();
    bctx.moveTo(gx, plotTop - 6);
    bctx.lineTo(gx, plotBottom + 4);
    bctx.stroke();
  }

  // Bottom bar static helper copy + progress track background
  const progRailX = panelX + 18;
  const progRailW = Math.round(stageW - 36);
  const progRailY = viewportBottom + Math.round(bottomBarH / 2) - 2;
  traceSharpRect(bctx, progRailX, progRailY, progRailW, 4, 2);
  bctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  bctx.fill();

  bctx.textAlign = 'right';
  bctx.textBaseline = 'middle';
  bctx.fillStyle = c.muted;
  bctx.font = '500 10px "JetBrains Mono", monospace';
  bctx.fillText(
    'Gold ring = F1 World Champion · ▲ Prom · ▼ Drop',
    panelX + panelW - 16,
    viewportBottom + bottomBarH / 2 + 0.5
  );

  // Website Footer Strip
  const footerY = h - footerH;
  bctx.fillStyle = c.footerBg;
  bctx.fillRect(0, footerY, w, footerH);
  bctx.fillStyle = c.border;
  bctx.fillRect(0, footerY, w, 1);

  bctx.textBaseline = 'middle';
  bctx.textAlign = 'left';
  bctx.fillStyle = c.muted;
  bctx.font = '600 10px "JetBrains Mono", monospace';
  bctx.fillText('FIA FORMULA ONE · FIA FORMULA TWO', 24, footerY + footerH / 2 + 0.5);

  bctx.textAlign = 'right';
  bctx.fillStyle = c.muted;
  bctx.font = '600 11px "Titillium Web", sans-serif';
  bctx.fillText('FIA TELEMETRY BROADCAST', w - 24, footerY + footerH / 2 + 0.5);

  // Working render canvas
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  /**
   * Renders a single 33 FPS frame at continuous season coordinate `currentT` in [minSeason, maxSeason].
   */
  const renderFrameAt = (currentT: number, isFinalFreeze: boolean) => {
    ctx.drawImage(backdropCanvas, 0, 0);

    const displaySeasonIdx = Math.min(maxSeason, Math.max(minSeason, Math.floor(currentT + 0.08)));
    const displaySeasonNum = displaySeasonIdx + 1;
    const progressRatio =
      transitions <= 0 ? 1 : Math.max(0, Math.min(1, (currentT - minSeason) / transitions));

    // A. Dynamic Top Bar: Active solid-white SZN badge + metric label
    ctx.save();
    const sznText = `SZN ${displaySeasonNum}`;
    ctx.font = '700 17px "Titillium Web", sans-serif';
    const sznTextW = ctx.measureText(sznText).width;
    const badgeW = Math.max(76, sznTextW + 24);
    const badgeH = 27;
    const badgeX = w - 24 - badgeW;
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
    ctx.font = '700 14px "Titillium Web", sans-serif';
    ctx.fillText(METRIC_LABELS[metric], badgeX - 16, topBarH / 2 + 0.5);
    ctx.restore();

    // B. Subtle Oversized Condensed Season Watermark in lower-right of plot
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.065)';
    ctx.font = '700 88px "Titillium Web", sans-serif';
    ctx.fillText(`S${displaySeasonNum}`, plotRight - 6, plotBottom - 8);
    ctx.restore();

    // C. X-Axis Season Labels (highlighting the active season in bright white bold)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < seasonIndices.length; i++) {
      const sIdx = seasonIndices[i];
      const showTick = i === 0 || i === seasonIndices.length - 1 || i % xTickStep === 0;
      const isCurrent = sIdx === displaySeasonIdx;
      if (!showTick && !isCurrent) continue;
      // Avoid crowding near an active tick if current season is adjacent to a shown tick
      if (!showTick && isCurrent) {
        const nearestShown = seasonIndices.some(
          (other, oi) =>
            (oi === 0 || oi === seasonIndices.length - 1 || oi % xTickStep === 0) &&
            Math.abs(getX(other) - getX(sIdx)) < 26
        );
        if (nearestShown) continue;
      }
      ctx.font = isCurrent
        ? '700 10.5px "JetBrains Mono", monospace'
        : '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = isCurrent ? '#ffffff' : 'rgba(255, 255, 255, 0.50)';
      ctx.fillText(`S${sIdx + 1}`, getX(sIdx), viewportBottom - 12);
    }
    ctx.restore();

    // D. Live Vertical Season Sweep Cursor (hidden on final settled freeze for pure website look)
    const cursorX = getX(currentT);
    if (!isFinalFreeze && transitions > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cursorX, plotTop - 8);
      ctx.lineTo(cursorX, plotBottom + 5);
      ctx.stroke();
      ctx.restore();

      // Tiny crisp cursor pip at bottom of sweep line
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cursorX, plotBottom + 5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // E. Trace Smooth Monotone Curves, Dashed Gap Bridges, Nodes & Compute Live Crest Tips
    const liveTips: LiveTipState[] = [];

    for (const s of compiledSeries) {
      if (currentT < s.firstSeason) continue;

      // 1. Dashed Gap Bridges up to currentT
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.42;
      ctx.lineCap = 'round';
      ctx.setLineDash([4, 4]);
      for (const g of s.gaps) {
        if (currentT <= g.fromSeason) break;
        const frac = Math.min(1, (currentT - g.fromSeason) / (g.toSeason - g.fromSeason));
        const gx2 = g.x1 + (g.x2 - g.x1) * frac;
        const gy2 = g.y1 + (g.y2 - g.y1) * frac;
        ctx.beginPath();
        ctx.moveTo(g.x1, g.y1);
        ctx.lineTo(gx2, gy2);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Smooth Monotone Cubic Spline Runs (with exact De Casteljau prefix at live tip)
      const strokeRunPath = () => {
        for (const run of s.runs) {
          if (currentT <= run.startSeason) continue;
          ctx.beginPath();
          ctx.moveTo(run.points[0].x, run.points[0].y);
          for (let segIdx = 0; segIdx < run.segments.length; segIdx++) {
            const segStart = run.startSeason + segIdx;
            const segEnd = segStart + 1;
            const seg = run.segments[segIdx];
            if (currentT >= segEnd) {
              ctx.bezierCurveTo(seg.cp1x, seg.cp1y, seg.cp2x, seg.cp2y, seg.x1, seg.y1);
            } else if (currentT > segStart) {
              const u = currentT - segStart;
              const prefix = splitCubicSegmentPrefix(seg, u);
              ctx.bezierCurveTo(
                prefix.cp1x,
                prefix.cp1y,
                prefix.cp2x,
                prefix.cp2y,
                prefix.x1,
                prefix.y1
              );
              break;
            } else {
              break;
            }
          }
          ctx.stroke();
        }
      };

      // Soft under-glow pass (matching ClubTrajectoryStudio SVG)
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 6;
      ctx.globalAlpha = 0.11;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      strokeRunPath();
      ctx.restore();

      // Crisp main spline stroke
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.96;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      strokeRunPath();
      ctx.restore();

      // 3. Season Nodes & Milestone Markers (Gold Champion Ring, Prom/Rel Chevrons)
      let titlesSoFar = 0;
      for (const p of s.points) {
        if (p.seasonIndex > currentT + 0.001) break;
        const isEliteChamp = p.pt.isChampion && p.pt.tier === 'premier';
        if (isEliteChamp) titlesSoFar++;

        const age = Math.max(0, currentT - p.seasonIndex);
        const popBoost = age < 0.35 ? Math.sin((1 - age / 0.35) * Math.PI * 0.5) : 0;

        if (isEliteChamp) {
          const haloR = 7.5 + popBoost * 3.5;
          ctx.save();
          ctx.beginPath();
          ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(251, 191, 36, ${(0.15 + popBoost * 0.18).toFixed(2)})`;
          ctx.fill();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }

        if (metric === 'position' && p.promotedFromPrev) {
          ctx.fillStyle = '#5ef2b3';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - 12);
          ctx.lineTo(p.x - 4, p.y - 7);
          ctx.lineTo(p.x + 4, p.y - 7);
          ctx.closePath();
          ctx.fill();
        }

        if (metric === 'position' && p.relegatedFromPrev) {
          ctx.fillStyle = '#ff6b8b';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y + 12);
          ctx.lineTo(p.x - 4, p.y + 7);
          ctx.lineTo(p.x + 4, p.y + 7);
          ctx.closePath();
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = isEliteChamp ? '#f5c542' : s.color;
        ctx.fill();
        ctx.strokeStyle = '#0b0c10';
        ctx.lineWidth = 1.75;
        ctx.stroke();
      }

      // 4. Compute exact Live Front Tip position & smoothly interpolated stat readout
      let tipX = s.points[0].x;
      let tipY = s.points[0].y;
      let tagLabel = '';
      let dockValue = '';
      let dockSub = '';
      let isChampionNow = false;
      const finished = currentT >= s.lastSeason - 0.0001;

      if (finished) {
        const last = s.points[s.points.length - 1];
        tipX = last.x;
        tipY = last.y;
        isChampionNow = last.pt.isChampion && last.pt.tier === 'premier';
        if (metric === 'position') {
          tagLabel = formatOrdinal(last.pt.pos);
          dockValue = formatOrdinal(last.pt.pos);
          dockSub = last.pt.tier === 'premier' ? 'F1' : 'F2';
        } else if (metric === 'points') {
          tagLabel = `${last.pt.pts}`;
          dockValue = `${last.pt.pts}`;
          dockSub = 'pts';
        } else if (metric === 'ppg') {
          tagLabel = last.ppg.toFixed(2);
          dockValue = last.ppg.toFixed(2);
          dockSub = 'ppg';
        } else {
          tagLabel = `${last.cumulativePts}`;
          dockValue = `${last.cumulativePts}`;
          dockSub = 'tot';
        }
      } else {
        // Locate active interval [pA, pB] surrounding currentT
        let idxA = 0;
        for (let i = 0; i < s.points.length - 1; i++) {
          if (currentT >= s.points[i].seasonIndex) idxA = i;
          else break;
        }
        const pA = s.points[idxA];
        const pB = s.points[Math.min(s.points.length - 1, idxA + 1)];
        const dt = Math.max(1e-4, pB.seasonIndex - pA.seasonIndex);
        const u = Math.max(0, Math.min(1, (currentT - pA.seasonIndex) / dt));

        if (pB.seasonIndex - pA.seasonIndex === 1) {
          // Evaluate exact Fritsch-Carlson cubic spline point
          const matchingRun = s.runs.find(
            (r) => pA.seasonIndex >= r.startSeason && pB.seasonIndex <= r.endSeason
          );
          if (matchingRun) {
            const seg = matchingRun.segments[pA.seasonIndex - matchingRun.startSeason];
            const evalPt = evaluateCubicSegment(seg, u);
            tipX = evalPt.x;
            tipY = evalPt.y;
          } else {
            tipX = pA.x + (pB.x - pA.x) * u;
            tipY = pA.y + (pB.y - pA.y) * u;
          }
        } else {
          tipX = pA.x + (pB.x - pA.x) * u;
          tipY = pA.y + (pB.y - pA.y) * u;
        }

        const activeRef = u >= 0.55 ? pB : pA;
        isChampionNow = activeRef.pt.isChampion && activeRef.pt.tier === 'premier';

        if (metric === 'position') {
          tagLabel = formatOrdinal(activeRef.pt.pos);
          dockValue = formatOrdinal(activeRef.pt.pos);
          dockSub = activeRef.pt.tier === 'premier' ? 'F1' : 'F2';
        } else if (metric === 'points') {
          const val = Math.round(pA.pt.pts + (pB.pt.pts - pA.pt.pts) * u);
          tagLabel = `${val}`;
          dockValue = `${val}`;
          dockSub = 'pts';
        } else if (metric === 'ppg') {
          const val = pA.ppg + (pB.ppg - pA.ppg) * u;
          tagLabel = val.toFixed(2);
          dockValue = val.toFixed(2);
          dockSub = 'ppg';
        } else {
          const val = Math.round(pA.cumulativePts + (pB.cumulativePts - pA.cumulativePts) * u);
          tagLabel = `${val}`;
          dockValue = `${val}`;
          dockSub = 'tot';
        }
      }

      liveTips.push({
        club: s.club,
        color: s.color,
        tipX,
        tipY,
        endY: tipY,
        dockY: tipY,
        tagLabel,
        dockValue,
        dockSub,
        isChampionNow,
        finished,
        titlesSoFar,
      });
    }

    // F. Dynamic Row 2 Club Legend Strip (with live-updating championship stars!)
    ctx.save();
    let legX = panelX + 18;
    const legCy = panelY + panelHeaderH + legendH / 2;
    const maxLegRight = panelX + panelW - 18;
    const titleMap = new Map(liveTips.map((t) => [t.club, t.titlesSoFar]));

    for (const s of compiledSeries) {
      if (legX > maxLegRight - 80) break;

      // 14x3 series color swatch
      traceSharpRect(ctx, legX, legCy - 1.5, 14, 3, 1);
      ctx.fillStyle = s.color;
      ctx.fill();
      legX += 19;

      // Tiny legend crest sprite
      const lSprite = legendCrests.get(s.club);
      if (lSprite) {
        ctx.drawImage(
          lSprite,
          Math.round(legX + 8 - lSprite.width / 2),
          Math.round(legCy - lSprite.height / 2)
        );
      }
      legX += 21;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#ffffff';
      const clubStr = clipText(ctx, s.club.toUpperCase(), 118);
      ctx.fillText(clubStr, legX, legCy + 0.5);
      legX += ctx.measureText(clubStr).width + 5;

      const tCount = titleMap.get(s.club) ?? 0;
      if (tCount > 0) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = '600 10.5px "JetBrains Mono", monospace';
        const starStr = `· ${tCount}★`;
        ctx.fillText(starStr, legX, legCy + 0.5);
        legX += ctx.measureText(starStr).width + 4;
      }

      legX += 14;
    }
    ctx.restore();

    // G. Collision-Resolved Live Crest Riders & Compact Rank/Value Tags
    // Resolve vertical overlaps for compact floating tags at the live tip
    const tagResolved = resolveVerticalCollisions(
      liveTips.map((t) => ({ ...t })),
      plotTop + 4,
      plotBottom - 4,
      20
    );
    const tagYMap = new Map(tagResolved.map((t) => [t.club, t.dockY]));

    // Draw live crests riding the curve tips (sorted bottom-to-top so leaders sit crisp on top)
    const riderDrawOrder = [...liveTips].sort((a, b) => b.tipY - a.tipY);
    for (const tip of riderDrawOrder) {
      // Soft outer color glow ring
      ctx.save();
      ctx.beginPath();
      ctx.arc(tip.tipX, tip.tipY, 14.5, 0, Math.PI * 2);
      ctx.fillStyle = tip.isChampionNow ? '#fbbf24' : tip.color;
      ctx.globalAlpha = 0.22;
      ctx.fill();
      ctx.restore();

      // Solid matte carbon crest backing disc + colored border
      ctx.beginPath();
      ctx.arc(tip.tipX, tip.tipY, 11.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0b0c10';
      ctx.fill();
      ctx.strokeStyle = tip.isChampionNow ? '#f5c542' : tip.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Cached Club Crest Sprite centered right on the live spline tip
      const rSprite = riderCrests.get(tip.club);
      if (rSprite) {
        ctx.drawImage(
          rSprite,
          Math.round(tip.tipX - rSprite.width / 2),
          Math.round(tip.tipY - rSprite.height / 2)
        );
      }

      // Sleek compact rank/value pill right beside the riding crest (hidden on final freeze since right-rail dock takes over cleanly)
      if (!isFinalFreeze) {
        ctx.save();
        ctx.font = '700 10px "JetBrains Mono", monospace';
        const tw = Math.ceil(ctx.measureText(tip.tagLabel).width) + 10;
        const th = 16;
        const placeLeft = tip.tipX + 16 + tw > plotRight + 8;
        const tx = placeLeft ? tip.tipX - 15 - tw : tip.tipX + 15;
        const ty = (tagYMap.get(tip.club) ?? tip.tipY) - th / 2;

        traceSharpRect(ctx, tx, ty, tw, th, 2);
        ctx.fillStyle = 'rgba(11, 12, 16, 0.92)';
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

    // H. Right-Rail Live Standings Dock (Exact 1:1 mirror of ClubTrajectoryStudio right rail)
    const resolvedDock = resolveVerticalCollisions(
      liveTips.map((t) => ({ ...t })),
      plotTop + 4,
      plotBottom - 4,
      36
    );

    // Hairline leader connectors (shown crisply on settled final freeze or when club has reached right edge)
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
      // Left 4px colored accent bar
      traceSharpRect(ctx, railX + 8, rowCy - 8, 4, 16, 1);
      ctx.fillStyle = item.color;
      ctx.fill();

      // Dock Crest Sprite
      const dSprite = riderCrests.get(item.club);
      if (dSprite) {
        ctx.drawImage(
          dSprite,
          Math.round(railX + 26 - dSprite.width / 2),
          Math.round(rowCy - dSprite.height / 2)
        );
      }

      // Value + unit on far right of rail
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      const subW = ctx.measureText(item.dockSub).width;
      ctx.fillStyle = c.muted;
      ctx.fillText(item.dockSub, panelX + panelW - 10, rowCy + 1);

      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = item.color;
      const valRightX = panelX + panelW - 10 - subW - 3;
      ctx.fillText(item.dockValue, valRightX, rowCy + 0.5);
      const valW = ctx.measureText(item.dockValue).width;

      // Uppercase club name clipped cleanly between crest and stat value
      const nameStartX = railX + 40;
      const maxClubW = Math.max(40, valRightX - valW - nameStartX - 6);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillText(clipText(ctx, item.club.toUpperCase(), maxClubW), nameStartX, rowCy + 0.5);
      ctx.restore();
    }

    // I. Bottom Timeline Hairline Progress Fill
    const fillW = Math.max(progressRatio > 0 ? 6 : 0, Math.round(progRailW * progressRatio));
    if (fillW > 0) {
      ctx.save();
      traceSharpRect(ctx, progRailX, progRailY, fillW, 4, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }
  };

  // Frame cadence: rock-steady 33.3 FPS (30ms GIF centisecond delay)
  const frameDelayMs = 30;
  const msPerSeason = speed === 'slow' ? 1050 : speed === 'fast' ? 420 : 690;
  const idealSubSteps = Math.max(10, Math.round(msPerSeason / frameDelayMs));
  const maxTotalFrames = 620;
  const subSteps =
    transitions === 0
      ? 1
      : Math.max(8, Math.min(idealSubSteps, Math.floor(maxTotalFrames / transitions)));

  // Phase 1 (0–8%): Sample representative keyframes to lock a flicker-free 256-color Global Palette
  const sampleCount = Math.min(6, Math.max(2, seasonCount));
  const sampleRgbas: Uint8ClampedArray[] = [];
  for (let k = 0; k < sampleCount; k++) {
    const ratio = sampleCount <= 1 ? 1 : k / (sampleCount - 1);
    const sampleT = minSeason + ratio * transitions;
    renderFrameAt(sampleT, k === sampleCount - 1);
    sampleRgbas.push(new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data));
  }

  const pinnedHexColors: string[] = [
    '#ffffff',
    '#e10600',
    '#f5c542',
    '#00d285',
    '#ff453a',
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

  // Phase 2 (8–100%): Stream every 33 FPS frame straight into GIF bitstream
  const writer = createStreamingGifEncoder(w, h, globalPalette);
  const totalAnimFrames = transitions * subSteps;
  const totalFrames = totalAnimFrames + 1;

  for (let f = 0; f <= totalAnimFrames; f++) {
    const isFinal = f === totalAnimFrames;
    const currentT = transitions === 0 ? maxSeason : minSeason + (f / totalAnimFrames) * transitions;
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
    `fia-trajectory-${metric}-${clubsSlug}-s${minSeason + 1}-to-s${maxSeason + 1}.gif`
  );
}
