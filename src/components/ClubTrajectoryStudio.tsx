import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Crown,
  Film,
  Plus,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ClubMeta, StarWarsTheme } from '../types';
import {
  formatOrdinal,
  type AllTimeClubRow,
  type AllTimeDivisionScope,
  type SeasonFinishPoint,
} from '../utils/analytics';
import {
  exportClubTrajectoryGif,
  type TrajectoryGifSpeed,
} from '../utils/trajectoryGifExport';
import {
  buildMonotoneSplinePath,
  buildNiceTicks,
  resolveVerticalCollisions,
} from '../utils/trajectoryMath';
import { ClubCrest } from './ClubCrest';

export const TRAJECTORY_SERIES_COLORS = [
  '#ffffff', // Broadcast White
  '#00d285', // Sector Green
  '#f5c542', // Championship Gold
  '#e10600', // FIA Scarlet
  '#38bdf8', // Telemetry Cyan
  '#fb923c', // Track Amber
] as const;

export const MAX_PLOTTED_CLUBS = 6;

export type TrajectoryMetricMode = 'position' | 'points' | 'ppg' | 'cumulative';
type RangePreset = 'all' | 'last5' | 'last10' | 'custom';

interface ClubTrajectoryStudioProps {
  division: AllTimeDivisionScope;
  theme?: StarWarsTheme;
  isMobile?: boolean;
  rows: AllTimeClubRow[];
  clubTrajectories: Record<string, SeasonFinishPoint[]>;
  minSeason: number;
  maxSeason: number;
  maxEliteSize: number;
  maxGellhornSize: number;
  clubMeta?: Record<string, ClubMeta>;
  activePlottedClubs: string[];
  onToggleClub: (club: string) => void;
  onSetClubs: (clubs: string[], isCustom: boolean) => void;
  onInspectClub: (clubName: string) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
}

interface PlottedPoint {
  seasonIndex: number;
  pt: SeasonFinishPoint;
  value: number;
  cumulativePts: number;
  ppg: number;
  promotedFromPrev: boolean;
  relegatedFromPrev: boolean;
  deltaFromPrev: number | null;
}

interface ResolvedDockItem {
  club: string;
  color: string;
  endX: number;
  endY: number;
  dockY: number;
  lastPoint: PlottedPoint;
  labelValue: string;
  subValue: string;
}

export const ClubTrajectoryStudio: React.FC<ClubTrajectoryStudioProps> = ({
  division,
  theme = 'republic',
  isMobile = false,
  rows,
  clubTrajectories,
  minSeason,
  maxSeason,
  maxEliteSize,
  maxGellhornSize,
  clubMeta,
  activePlottedClubs,
  onToggleClub,
  onSetClubs,
  onInspectClub,
  onOpenSeasonSummary,
}) => {
  const [metric, setMetric] = useState<TrajectoryMetricMode>('position');
  const [rangePreset, setRangePreset] = useState<RangePreset>('all');
  const [customStart, setCustomStart] = useState<number>(minSeason);
  const [customEnd, setCustomEnd] = useState<number>(maxSeason);
  const [hoveredSeason, setHoveredSeason] = useState<number | null>(null);
  const [focusedClub, setFocusedClub] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [gifSpeed, setGifSpeed] = useState<TrajectoryGifSpeed>('normal');
  const [exportingGif, setExportingGif] = useState(false);
  const [gifProgress, setGifProgress] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState<number>(isMobile ? 340 : 860);

  // Keep custom season bounds synced with data changes
  useEffect(() => {
    setCustomStart((prev) => Math.max(minSeason, Math.min(maxSeason, prev)));
    setCustomEnd((prev) => (prev < minSeason || prev > maxSeason ? maxSeason : prev));
  }, [minSeason, maxSeason]);

  // Close searchable club picker on outside click
  useEffect(() => {
    if (!pickerOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [pickerOpen]);

  // Measure fluid SVG stage width cleanly via ResizeObserver for crisp pixel coordinates
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 180) setStageWidth(w);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const totalLoggedSpan = Math.max(1, maxSeason - minSeason + 1);

  // Compute active visible season window
  const visibleWindow = useMemo(() => {
    if (rangePreset === 'last5' && totalLoggedSpan > 5) {
      return { minS: Math.max(minSeason, maxSeason - 4), maxS: maxSeason };
    }
    if (rangePreset === 'last10' && totalLoggedSpan > 10) {
      return { minS: Math.max(minSeason, maxSeason - 9), maxS: maxSeason };
    }
    if (rangePreset === 'custom') {
      const s = Math.max(minSeason, Math.min(customStart, customEnd));
      const e = Math.min(maxSeason, Math.max(customStart, customEnd));
      return { minS: s, maxS: e };
    }
    // 'all': fit plotted clubs if available, otherwise full archive span
    let sMin = Infinity;
    let sMax = -1;
    activePlottedClubs.forEach((club) => {
      (clubTrajectories[club] || []).forEach((pt) => {
        if (pt.seasonIndex < sMin) sMin = pt.seasonIndex;
        if (pt.seasonIndex > sMax) sMax = pt.seasonIndex;
      });
    });
    if (sMin === Infinity || sMax < 0) return { minS: minSeason, maxS: maxSeason };
    return { minS: sMin, maxS: sMax };
  }, [
    rangePreset,
    totalLoggedSpan,
    minSeason,
    maxSeason,
    customStart,
    customEnd,
    activePlottedClubs,
    clubTrajectories,
  ]);

  const seasonCount = Math.max(1, visibleWindow.maxS - visibleWindow.minS + 1);
  const seasonIndices = useMemo(
    () => Array.from({ length: seasonCount }, (_, i) => visibleWindow.minS + i),
    [seasonCount, visibleWindow.minS]
  );

  // Enrich each plotted club's trajectory with PPG, cumulative points, tier transitions, and deltas
  const seriesData = useMemo(() => {
    return activePlottedClubs.map((club, idx) => {
      const color = TRAJECTORY_SERIES_COLORS[idx % TRAJECTORY_SERIES_COLORS.length];
      const raw = clubTrajectories[club] || [];
      let runningCum = 0;

      const allEnriched: PlottedPoint[] = raw.map((pt, i) => {
        runningCum += pt.pts;
        const ppg = pt.mp > 0 ? pt.pts / pt.mp : 0;
        const prev = i > 0 ? raw[i - 1] : null;
        const promotedFromPrev = Boolean(
          prev && prev.tier === 'championship' && pt.tier === 'premier'
        );
        const relegatedFromPrev = Boolean(
          prev && prev.tier === 'premier' && pt.tier === 'championship'
        );

        let value = pt.pos;
        if (metric === 'points') value = pt.pts;
        else if (metric === 'ppg') value = Math.round(ppg * 100) / 100;
        else if (metric === 'cumulative') value = runningCum;

        let deltaFromPrev: number | null = null;
        if (prev) {
          if (metric === 'position') {
            if (prev.tier === pt.tier) deltaFromPrev = prev.pos - pt.pos; // + = climbed
          } else if (metric === 'points') {
            deltaFromPrev = pt.pts - prev.pts;
          } else if (metric === 'ppg') {
            const prevPpg = prev.mp > 0 ? prev.pts / prev.mp : 0;
            deltaFromPrev = Math.round((ppg - prevPpg) * 100) / 100;
          } else if (metric === 'cumulative') {
            deltaFromPrev = pt.pts;
          }
        }

        return {
          seasonIndex: pt.seasonIndex,
          pt,
          value,
          cumulativePts: runningCum,
          ppg,
          promotedFromPrev,
          relegatedFromPrev,
          deltaFromPrev,
        };
      });

      const visible = allEnriched.filter(
        (p) => p.seasonIndex >= visibleWindow.minS && p.seasonIndex <= visibleWindow.maxS
      );

      // Summary stat for interactive legend
      const titlesInView = visible.filter((p) => p.pt.isChampion && p.pt.tier === 'premier').length;
      const bestPosPt = visible.reduce<PlottedPoint | null>((best, cur) => {
        if (!best) return cur;
        if (cur.pt.tier === 'premier' && best.pt.tier === 'championship') return cur;
        if (cur.pt.tier === best.pt.tier && cur.pt.pos < best.pt.pos) return cur;
        return best;
      }, null);

      return {
        club,
        color,
        points: visible,
        titlesInView,
        bestPosPt,
        totalCumPts: visible[visible.length - 1]?.cumulativePts ?? 0,
      };
    });
  }, [activePlottedClubs, clubTrajectories, metric, visibleWindow]);

  // Determine whether Position mode needs a 2-tier pyramid or expanded single-tier Elite/Gellhorn layout
  const positionLayout = useMemo(() => {
    let hasElite = false;
    let hasGellhorn = false;
    seriesData.forEach((s) => {
      s.points.forEach((p) => {
        if (p.pt.tier === 'premier') hasElite = true;
        else hasGellhorn = true;
      });
    });

    if (hasElite && !hasGellhorn && division === 'premier') {
      return 'elite_only' as const;
    }
    if (hasGellhorn && !hasElite && division === 'championship') {
      return 'gellhorn_only' as const;
    }
    return 'pyramid' as const;
  }, [seriesData, division]);

  // Responsive SVG Canvas Dimensions
  const chartH = isMobile ? 268 : 388;
  const padL = isMobile ? (metric === 'position' ? 54 : 38) : metric === 'position' ? 74 : 56;
  const padR = isMobile ? 12 : 20;
  const padT = isMobile ? 20 : 26;
  const padB = isMobile ? 28 : 34;
  const plotW = Math.max(160, stageWidth - padL - padR);
  const plotH = chartH - padT - padB;

  // Position mode vertical band coordinates
  const eliteTop = padT;
  const eliteBottom =
    positionLayout === 'elite_only'
      ? chartH - padB
      : positionLayout === 'gellhorn_only'
      ? padT
      : padT + Math.round(plotH * 0.56);
  const dividerY =
    positionLayout === 'pyramid' ? eliteBottom + Math.round(plotH * 0.065) : -1;
  const gellhornTop =
    positionLayout === 'gellhorn_only'
      ? padT
      : positionLayout === 'pyramid'
      ? dividerY + Math.round(plotH * 0.055)
      : chartH - padB;
  const gellhornBottom = chartH - padB;

  // Numeric Y-scale for Points, PPG, and Cumulative Points
  const numericScale = useMemo(() => {
    if (metric === 'position') {
      return { minYVal: 0, maxYVal: 1, ticks: [] as number[] };
    }
    const vals: number[] = [];
    seriesData.forEach((s) => s.points.forEach((p) => vals.push(p.value)));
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
    const high = Math.max(low + 10, Math.ceil((rawMax + (metric === 'cumulative' ? 12 : 4)) / 5) * 5);
    const ticks = buildNiceTicks(low, high, 5, 0);
    return { minYVal: ticks[0], maxYVal: ticks[ticks.length - 1], ticks };
  }, [metric, seriesData]);

  const getX = (seasonIndex: number) => {
    if (seasonCount <= 1) return padL + plotW * 0.5;
    const ratio = (seasonIndex - visibleWindow.minS) / (seasonCount - 1);
    return padL + ratio * plotW;
  };

  const getY = (p: PlottedPoint) => {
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
    return chartH - padB - ratio * plotH;
  };

  // Build collision-resolved right-rail crest dock items
  const dockItems = useMemo(() => {
    const rawItems: ResolvedDockItem[] = [];
    seriesData.forEach((s) => {
      const last = s.points[s.points.length - 1];
      if (!last) return;
      const endX = getX(last.seasonIndex);
      const endY = getY(last);

      let labelValue = '';
      let subValue = '';
      if (metric === 'position') {
        labelValue = formatOrdinal(last.pt.pos);
        subValue = last.pt.tier === 'premier' ? 'F1' : 'F2';
      } else if (metric === 'points') {
        labelValue = `${last.pt.pts}`;
        subValue = 'pts';
      } else if (metric === 'ppg') {
        labelValue = last.ppg.toFixed(2);
        subValue = 'ppg';
      } else {
        labelValue = `${last.cumulativePts}`;
        subValue = 'tot';
      }

      rawItems.push({
        club: s.club,
        color: s.color,
        endX,
        endY,
        dockY: endY,
        lastPoint: last,
        labelValue,
        subValue,
      });
    });

    return resolveVerticalCollisions(rawItems, padT + 2, chartH - padB - 2, 34);
  }, [seriesData, metric, stageWidth, visibleWindow, positionLayout, numericScale]);

  // Hovered season tooltip payload (ranked best-to-worst for active metric)
  const tooltipPayload = useMemo(() => {
    if (hoveredSeason === null) return null;
    const entries = seriesData
      .map((s) => {
        const match = s.points.find((p) => p.seasonIndex === hoveredSeason);
        return match ? { club: s.club, color: s.color, data: match } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (entries.length === 0) return null;

    entries.sort((a, b) => {
      if (metric === 'position') {
        if (a.data.pt.tier !== b.data.pt.tier) {
          return a.data.pt.tier === 'premier' ? -1 : 1;
        }
        return a.data.pt.pos - b.data.pt.pos;
      }
      return b.data.value - a.data.value;
    });

    const xPx = getX(hoveredSeason);
    const flipLeft = xPx > stageWidth * 0.56;
    return { seasonIndex: hoveredSeason, entries, xPx, flipLeft };
  }, [hoveredSeason, seriesData, metric, stageWidth, visibleWindow]);

  // Searchable club picker list
  const pickerClubs = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const rowMap = new Map(rows.map((r) => [r.club, r]));
    const allClubs = Object.keys(clubTrajectories).sort((a, b) => {
      const ra = rowMap.get(a);
      const rb = rowMap.get(b);
      if (ra && rb) return rb.pts - ra.pts;
      if (ra) return -1;
      if (rb) return 1;
      return a.localeCompare(b);
    });
    if (!q) return allClubs;
    return allClubs.filter((c) => c.toLowerCase().includes(q));
  }, [clubTrajectories, rows, pickerSearch]);

  // Preset handlers
  const handlePresetTop3 = () => {
    onSetClubs(
      rows.slice(0, 3).map((r) => r.club),
      false
    );
  };

  const handlePresetTop5 = () => {
    onSetClubs(
      rows.slice(0, 5).map((r) => r.club),
      true
    );
  };

  const handlePresetChampions = () => {
    const champs = rows
      .filter((r) => r.titles > 0)
      .sort((a, b) => b.titles - a.titles || b.pts - a.pts)
      .slice(0, MAX_PLOTTED_CLUBS)
      .map((r) => r.club);
    if (champs.length > 0) {
      onSetClubs(champs, true);
    } else {
      handlePresetTop3();
    }
  };

  const handleClear = () => {
    onSetClubs([], true);
  };

  const handleExportTrajectoryGif = async () => {
    if (exportingGif || seriesData.every((s) => s.points.length === 0)) return;
    setExportingGif(true);
    setGifProgress(0);
    try {
      await exportClubTrajectoryGif({
        division,
        metric,
        theme,
        minSeason: visibleWindow.minS,
        maxSeason: visibleWindow.maxS,
        maxEliteSize,
        maxGellhornSize,
        positionLayout,
        series: seriesData.map((s) => ({
          club: s.club,
          color: s.color,
          points: s.points.map((p) => ({
            seasonIndex: p.seasonIndex,
            pt: p.pt,
            value: p.value,
            cumulativePts: p.cumulativePts,
            ppg: p.ppg,
            promotedFromPrev: p.promotedFromPrev,
            relegatedFromPrev: p.relegatedFromPrev,
          })),
        })),
        clubMeta,
        speed: gifSpeed,
        onProgress: setGifProgress,
      });
    } finally {
      setExportingGif(false);
      setGifProgress(0);
    }
  };

  // Pointer interaction on SVG stage — smoothly snaps to nearest season column
  const handleStageMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    if (localX < padL - 14 || localX > stageWidth - padR + 14) {
      setHoveredSeason(null);
      return;
    }
    if (seasonCount <= 1) {
      setHoveredSeason(visibleWindow.minS);
      return;
    }
    const ratio = Math.max(0, Math.min(1, (localX - padL) / plotW));
    const idx = Math.round(ratio * (seasonCount - 1));
    setHoveredSeason(visibleWindow.minS + idx);
  };

  const xTickStep =
    seasonCount <= 14 ? 1 : seasonCount <= 28 ? 2 : seasonCount <= 55 ? 5 : 10;

  // Compute shaded zone heights in Position mode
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

  const hasChampions = rows.some((r) => r.titles > 0);
  const divisionTitle =
    division === 'premier'
      ? 'FIA Formula One'
      : division === 'championship'
      ? 'FIA Formula Two'
      : 'Full FIA Ladder';

  return (
    <section className="sw-panel overflow-visible">
      {/* Row 1: Studio Hero Header — Title, 4-Way Metric Switcher, Season Range Filter */}
      <div
        className={`${isMobile ? 'px-3 py-2.5' : 'px-5 py-3'} border-b border-white/12 flex flex-wrap items-center justify-between gap-2.5`}
        style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
      >
        <div className="flex items-baseline gap-2.5 flex-wrap min-w-0">
          <h3 className="font-display text-base tracking-wider uppercase text-white whitespace-nowrap">
            Constructor Finish Trajectory
          </h3>
          <span
            className="font-mono-tech text-xs truncate"
            style={{ color: 'var(--sw-muted)' }}
          >
            {divisionTitle} · S{visibleWindow.minS + 1}–S{visibleWindow.maxS + 1} ·{' '}
            {activePlottedClubs.length}/{MAX_PLOTTED_CLUBS} Constructors
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* 4-Way Metric Segmented Control */}
          <div
            className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
            role="group"
            aria-label="Trajectory metric mode"
          >
            {(
              [
                { id: 'position', label: 'Position' },
                { id: 'points', label: 'Points' },
                { id: 'ppg', label: 'PPG' },
                { id: 'cumulative', label: 'Cumulative' },
              ] as const
            ).map((opt) => {
              const active = metric === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMetric(opt.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Season Range Filter */}
          {totalLoggedSpan > 3 && (
            <div
              className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
              role="group"
              aria-label="Season range filter"
            >
              {(
                [
                  { id: 'all', label: 'All', show: true },
                  { id: 'last5', label: 'Last 5', show: totalLoggedSpan > 5 },
                  { id: 'last10', label: 'Last 10', show: totalLoggedSpan > 10 },
                  { id: 'custom', label: 'Range', show: totalLoggedSpan > 4 },
                ] as const
              )
                .filter((o) => o.show)
                .map((opt) => {
                  const active = rangePreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setRangePreset(opt.id);
                        if (opt.id === 'custom') {
                          setCustomStart(visibleWindow.minS);
                          setCustomEnd(visibleWindow.maxS);
                        }
                      }}
                      className={`px-2 py-1 text-[11px] font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-[var(--sw-on-primary)]'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
            </div>
          )}

          {rangePreset === 'custom' && totalLoggedSpan > 4 && (
            <div className="inline-flex items-center gap-1 font-mono-tech text-xs">
              <select
                aria-label="Start season"
                value={customStart}
                onChange={(e) => setCustomStart(Number(e.target.value))}
                className="sw-input px-1.5 py-1 text-[11px] font-semibold"
              >
                {Array.from({ length: totalLoggedSpan }, (_, i) => minSeason + i).map((s) => (
                  <option key={s} value={s}>
                    S{s + 1}
                  </option>
                ))}
              </select>
              <span style={{ color: 'var(--sw-muted)' }}>–</span>
              <select
                aria-label="End season"
                value={customEnd}
                onChange={(e) => setCustomEnd(Number(e.target.value))}
                className="sw-input px-1.5 py-1 text-[11px] font-semibold"
              >
                {Array.from({ length: totalLoggedSpan }, (_, i) => minSeason + i).map((s) => (
                  <option key={s} value={s}>
                    S{s + 1}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 33 FPS Website-Matched GIF Exporter Controls */}
          {activePlottedClubs.length > 0 && (
            <div className="inline-flex items-center gap-1.5">
              <select
                aria-label="Trajectory GIF speed"
                value={gifSpeed}
                disabled={exportingGif}
                onChange={(e) => setGifSpeed(e.target.value as TrajectoryGifSpeed)}
                className="sw-input px-2 py-1 text-[11px] font-mono-tech font-semibold disabled:opacity-55"
                title="GIF animation pacing (33 FPS)"
              >
                <option value="slow">Slow</option>
                <option value="normal">Normal</option>
                <option value="fast">Fast</option>
              </select>
              <button
                type="button"
                disabled={exportingGif}
                onClick={() => void handleExportTrajectoryGif()}
                className="sw-btn-confirm inline-flex items-center gap-1.5 px-3 py-1 text-xs whitespace-nowrap disabled:opacity-55"
                title="Export animated 33 FPS GIF matching the website view"
              >
                <Film className="w-3.5 h-3.5 shrink-0" />
                <span>{exportingGif ? `Encoding ${gifProgress}%` : 'Export GIF'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Interactive Spotlight Legend & Club Selection Controls */}
      <div className={`${isMobile ? 'px-3 py-2' : 'px-5 py-2.5'} border-b border-white/10 flex flex-wrap items-center justify-between gap-2.5`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 min-w-0">
          {seriesData.length === 0 ? (
            <span className="font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
              Add up to {MAX_PLOTTED_CLUBS} constructors using the picker or click the chart icon in the table below.
            </span>
          ) : (
            seriesData.map((s) => {
              const isFocused = focusedClub === s.club;
              const isDimmed = focusedClub !== null && !isFocused;
              return (
                <div
                  key={s.club}
                  onMouseEnter={() => setFocusedClub(s.club)}
                  onMouseLeave={() => setFocusedClub(null)}
                  className="inline-flex items-center gap-2 text-xs font-mono-tech transition-opacity duration-150"
                  style={{ opacity: isDimmed ? 0.38 : 1 }}
                >
                  <span
                    className="w-3.5 h-[3px] shrink-0 rounded-[1px]"
                    style={{ backgroundColor: s.color }}
                    aria-hidden="true"
                  />
                  <ClubCrest name={s.club} clubMeta={clubMeta} size={18} />
                  <button
                    type="button"
                    onClick={() => onInspectClub(s.club)}
                    className="font-bold text-white hover:underline uppercase truncate max-w-[140px]"
                    title={`Open ${s.club} Constructor Dossier`}
                  >
                    {s.club}
                  </button>
                  {s.titlesInView > 0 && (
                    <span
                      className="text-[11px] font-semibold tabular-nums"
                      style={{ color: '#f5c542' }}
                      title={`${s.titlesInView} FIA Formula One title${s.titlesInView === 1 ? '' : 's'} in range`}
                    >
                      · {s.titlesInView}★
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (focusedClub === s.club) setFocusedClub(null);
                      onToggleClub(s.club);
                    }}
                    aria-label={`Remove ${s.club} from chart`}
                    className="text-white/45 hover:text-white transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Searchable Club Picker + Presets */}
        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <div className="relative" ref={pickerRef}>
            <button
              type="button"
              onClick={() => {
                setPickerOpen((v) => !v);
                setPickerSearch('');
              }}
              className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1 text-xs whitespace-nowrap"
              aria-expanded={pickerOpen}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Add Constructor</span>
              <ChevronDown className="w-3 h-3 opacity-65 shrink-0" />
            </button>

            {pickerOpen && (
              <div
                className={`absolute ${
                  isMobile ? 'left-0 w-[min(280px,calc(100vw-3rem))]' : 'right-0 w-72'
                } mt-1.5 z-40 border border-white/20 shadow-2xl overflow-hidden`}
                style={{ backgroundColor: 'rgba(11, 12, 16, 0.97)', backdropFilter: 'blur(12px)' }}
              >
                <div className="p-2 border-b border-white/12">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none" />
                    <input
                      type="text"
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                      placeholder="Filter constructors..."
                      autoFocus
                      className="sw-input w-full pl-8 pr-2.5 py-1 text-xs font-mono-tech"
                    />
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto divide-y divide-white/[0.06]">
                  {pickerClubs.length === 0 ? (
                    <div
                      className="py-5 px-3 text-center font-mono-tech text-xs"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      No matching constructors.
                    </div>
                  ) : (
                    pickerClubs.map((club) => {
                      const activeIdx = activePlottedClubs.indexOf(club);
                      const isAdded = activeIdx >= 0;
                      const dotColor = isAdded
                        ? TRAJECTORY_SERIES_COLORS[activeIdx % TRAJECTORY_SERIES_COLORS.length]
                        : undefined;
                      const clubRow = rows.find((r) => r.club === club);

                      return (
                        <button
                          key={club}
                          type="button"
                          onClick={() => onToggleClub(club)}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors font-mono-tech text-xs ${
                            isAdded ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <ClubCrest name={club} clubMeta={clubMeta} size={18} />
                            <span className="font-bold uppercase text-white truncate">
                              {club}
                            </span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0 tabular-nums">
                            {clubRow && (
                              <span
                                className="text-[10px]"
                                style={{ color: 'var(--sw-muted)' }}
                              >
                                {clubRow.pts} pts
                              </span>
                            )}
                            {isAdded ? (
                              <span
                                className="w-2.5 h-2.5 rounded-[1px]"
                                style={{ backgroundColor: dotColor }}
                                title="Plotted on chart"
                              />
                            ) : (
                              <Plus className="w-3.5 h-3.5 text-white/45" />
                            )}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
                <div
                  className="px-3 py-1.5 border-t border-white/10 font-mono-tech text-[10px] flex items-center justify-between"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  <span>
                    {activePlottedClubs.length}/{MAX_PLOTTED_CLUBS} plotted
                  </span>
                  <span>Adding 7th replaces oldest</span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handlePresetTop3}
            className="sw-btn px-2 py-1 text-xs whitespace-nowrap"
          >
            Top 3
          </button>
          {rows.length >= 5 && (
            <button
              type="button"
              onClick={handlePresetTop5}
              className="sw-btn px-2 py-1 text-xs whitespace-nowrap"
            >
              Top 5
            </button>
          )}
          {hasChampions && (
            <button
              type="button"
              onClick={handlePresetChampions}
              className="sw-btn inline-flex items-center gap-1 px-2 py-1 text-xs whitespace-nowrap"
              title="Plot all title-winning constructors"
            >
              <Crown className="w-3 h-3 text-[#f5c542] shrink-0" />
              <span>Champs</span>
            </button>
          )}
          {activePlottedClubs.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="sw-btn px-2 py-1 text-xs whitespace-nowrap"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Main Chart Viewport: Fluid SVG Stage + Collision-Resolved Right-Rail Crest Dock */}
      {activePlottedClubs.length === 0 ? (
        <div className="px-6 py-16 text-center space-y-3">
          <p className="font-display text-lg uppercase tracking-wider text-white">
            No Constructors Plotted
          </p>
          <p
            className="font-mono-tech text-xs max-w-md mx-auto"
            style={{ color: 'var(--sw-muted)' }}
          >
            Pick up to {MAX_PLOTTED_CLUBS} constructors above or click any chart icon in the All-Time
            Standings table below to trace their trajectory.
          </p>
          <button
            type="button"
            onClick={handlePresetTop3}
            className="sw-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Load Top 3 Constructors
          </button>
        </div>
      ) : (
        <div className="relative flex items-stretch bg-black/20">
          {/* Left/Main Fluid Monotone Spline SVG Stage */}
          <div ref={stageRef} className="relative flex-1 min-w-0 select-none">
            <svg
              width={stageWidth}
              height={chartH}
              viewBox={`0 0 ${stageWidth} ${chartH}`}
              className="block w-full h-auto cursor-crosshair"
              role="img"
              aria-label={`Club trajectory chart showing ${metric} across seasons ${visibleWindow.minS + 1} to ${visibleWindow.maxS + 1}`}
              onMouseMove={handleStageMouseMove}
              onMouseLeave={() => setHoveredSeason(null)}
              onClick={() => {
                if (hoveredSeason !== null) onOpenSeasonSummary(hoveredSeason);
              }}
            >
              <defs>
                {/* Soft subtle gold & crimson & mint zone gradients for Position mode */}
                <linearGradient id="vc-title-wash" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="vc-rel-wash" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff6b8b" stopOpacity="0.01" />
                  <stop offset="100%" stopColor="#ff6b8b" stopOpacity="0.12" />
                </linearGradient>
                <linearGradient id="vc-promo-wash" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#5ef2b3" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#5ef2b3" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* POSITION MODE BACKDROPS & SHADED PYRAMID ZONES */}
              {metric === 'position' && (
                <g>
                  {positionLayout !== 'gellhorn_only' && (
                    <>
                      {/* Elite Base Surface */}
                      <rect
                        x={padL}
                        y={eliteTop - 6}
                        width={plotW}
                        height={eliteBandH + 12}
                        fill="rgba(255, 255, 255, 0.02)"
                      />
                      {/* Elite Title Crown Band */}
                      <rect
                        x={padL}
                        y={eliteTop - 6}
                        width={plotW}
                        height={eliteTitleH}
                        fill="url(#vc-title-wash)"
                      />
                      {/* Elite Relegation Danger Wash */}
                      <rect
                        x={padL}
                        y={Math.max(eliteTop, eliteBottom - eliteRelH + 6)}
                        width={plotW}
                        height={eliteRelH}
                        fill="url(#vc-rel-wash)"
                      />

                      {/* Elite Horizontal Guides & Axis Labels */}
                      <line
                        x1={padL}
                        y1={eliteTop}
                        x2={stageWidth - padR}
                        y2={eliteTop}
                        stroke="rgba(251, 191, 36, 0.34)"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 10}
                        y={eliteTop + 3.5}
                        textAnchor="end"
                        fill="#fbbf24"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        F1 #1
                      </text>

                      {positionLayout === 'elite_only' && maxEliteSize >= 8 && (
                        <>
                          {[
                            { pos: 3, label: '#3' },
                            { pos: Math.round(maxEliteSize * 0.5), label: `#${Math.round(maxEliteSize * 0.5)}` },
                          ].map((g) => {
                            const gy =
                              eliteTop + ((g.pos - 1) / Math.max(1, maxEliteSize - 1)) * eliteBandH;
                            return (
                              <g key={g.pos}>
                                <line
                                  x1={padL}
                                  y1={gy}
                                  x2={stageWidth - padR}
                                  y2={gy}
                                  stroke="rgba(255, 255, 255, 0.07)"
                                  strokeWidth="1"
                                />
                                <text
                                  x={padL - 10}
                                  y={gy + 3.5}
                                  textAnchor="end"
                                  fill="rgba(255,255,255,0.45)"
                                  fontSize="10"
                                  fontFamily="JetBrains Mono, monospace"
                                >
                                  {g.label}
                                </text>
                              </g>
                            );
                          })}
                        </>
                      )}

                      {positionLayout === 'pyramid' && (
                        <>
                          <line
                            x1={padL}
                            y1={(eliteTop + eliteBottom) / 2}
                            x2={stageWidth - padR}
                            y2={(eliteTop + eliteBottom) / 2}
                            stroke="rgba(255, 255, 255, 0.07)"
                            strokeWidth="1"
                          />
                          <text
                            x={padL - 10}
                            y={(eliteTop + eliteBottom) / 2 + 3.5}
                            textAnchor="end"
                            fill="rgba(255,255,255,0.42)"
                            fontSize="9.5"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            MID
                          </text>
                        </>
                      )}

                      <line
                        x1={padL}
                        y1={eliteBottom}
                        x2={stageWidth - padR}
                        y2={eliteBottom}
                        stroke="rgba(255, 107, 139, 0.28)"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 10}
                        y={eliteBottom + 3.5}
                        textAnchor="end"
                        fill="#ff6b8b"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        DROP ZONE
                      </text>
                    </>
                  )}

                  {/* Tier Promotion / Drop Threshold Divider */}
                  {positionLayout === 'pyramid' && (
                    <g>
                      <line
                        x1={padL}
                        y1={dividerY}
                        x2={stageWidth - padR}
                        y2={dividerY}
                        stroke="rgba(255, 255, 255, 0.34)"
                        strokeWidth="1.25"
                        strokeDasharray="6 5"
                      />
                      <text
                        x={padL + 6}
                        y={dividerY - 4}
                        fill="rgba(255, 255, 255, 0.44)"
                        fontSize="9"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        F1 / F2 PROMOTION &amp; DROP THRESHOLD
                      </text>
                    </g>
                  )}

                  {positionLayout !== 'elite_only' && (
                    <>
                      {/* FIA Formula Two Surface & Promotion Wash */}
                      <rect
                        x={padL}
                        y={gellhornTop - 6}
                        width={plotW}
                        height={gellBandH + 12}
                        fill="rgba(0, 210, 133, 0.025)"
                      />
                      <rect
                        x={padL}
                        y={gellhornTop - 6}
                        width={plotW}
                        height={gellPromoH}
                        fill="url(#vc-promo-wash)"
                      />
                      <line
                        x1={padL}
                        y1={gellhornTop}
                        x2={stageWidth - padR}
                        y2={gellhornTop}
                        stroke="rgba(0, 210, 133, 0.3)"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 10}
                        y={gellhornTop + 3.5}
                        textAnchor="end"
                        fill="#00d285"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        F2 #1
                      </text>
                      <line
                        x1={padL}
                        y1={gellhornBottom}
                        x2={stageWidth - padR}
                        y2={gellhornBottom}
                        stroke="rgba(255, 255, 255, 0.08)"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 10}
                        y={gellhornBottom + 3.5}
                        textAnchor="end"
                        fill="rgba(255,255,255,0.42)"
                        fontSize="9.5"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        F2 GRID
                      </text>
                    </>
                  )}
                </g>
              )}

              {/* NUMERIC METRIC HORIZONTAL GRIDLINES (Points, PPG, Cumulative) */}
              {metric !== 'position' && (
                <g>
                  {numericScale.ticks.map((tickVal) => {
                    const span = Math.max(1e-4, numericScale.maxYVal - numericScale.minYVal);
                    const y = chartH - padB - ((tickVal - numericScale.minYVal) / span) * plotH;
                    return (
                      <g key={tickVal}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={stageWidth - padR}
                          y2={y}
                          stroke="rgba(255, 255, 255, 0.09)"
                          strokeWidth="1"
                          strokeDasharray={tickVal === numericScale.ticks[0] ? undefined : '3 4'}
                        />
                        <text
                          x={padL - 10}
                          y={y + 3.5}
                          textAnchor="end"
                          fill="rgba(255, 255, 255, 0.52)"
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {metric === 'ppg' ? tickVal.toFixed(2) : Math.round(tickVal)}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}

              {/* Subtle Vertical Season Grid Hairlines & X-Axis Labels */}
              {seasonIndices.map((sIdx, i) => {
                const x = getX(sIdx);
                const isHov = hoveredSeason === sIdx;
                const showTick =
                  i === 0 || i === seasonIndices.length - 1 || i % xTickStep === 0;
                return (
                  <g key={`x-${sIdx}`}>
                    <line
                      x1={x}
                      y1={padT - 6}
                      x2={x}
                      y2={chartH - padB + 4}
                      stroke={isHov ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 255, 255, 0.04)'}
                      strokeWidth={isHov ? 1.25 : 1}
                      strokeDasharray={isHov ? '3 3' : undefined}
                    />
                    {showTick && (
                      <text
                        x={x}
                        y={chartH - 10}
                        textAnchor="middle"
                        fill={isHov ? '#ffffff' : 'rgba(255,255,255,0.52)'}
                        fontSize="10.5"
                        fontWeight={isHov ? '700' : '500'}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        S{sIdx + 1}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* MONOTONE SPLINE CURVES, GAP BRIDGES & MILESTONE NODES */}
              {seriesData.map((s) => {
                if (s.points.length === 0) return null;
                const isFocused = focusedClub === s.club;
                const isDimmed = focusedClub !== null && !isFocused;
                const groupOpacity = isDimmed ? 0.16 : 1;

                // Split into contiguous consecutive-season runs + dashed gap bridges
                const runs: { x: number; y: number }[][] = [];
                const gaps: { x1: number; y1: number; x2: number; y2: number }[] = [];
                let curRun: { x: number; y: number }[] = [];

                for (let i = 0; i < s.points.length; i++) {
                  const pt = s.points[i];
                  const coord = { x: getX(pt.seasonIndex), y: getY(pt) };
                  if (i === 0) {
                    curRun.push(coord);
                  } else {
                    const prevPt = s.points[i - 1];
                    if (pt.seasonIndex - prevPt.seasonIndex === 1) {
                      curRun.push(coord);
                    } else {
                      if (curRun.length > 0) runs.push(curRun);
                      gaps.push({
                        x1: getX(prevPt.seasonIndex),
                        y1: getY(prevPt),
                        x2: coord.x,
                        y2: coord.y,
                      });
                      curRun = [coord];
                    }
                  }
                }
                if (curRun.length > 0) runs.push(curRun);

                return (
                  <g
                    key={s.club}
                    style={{
                      opacity: groupOpacity,
                      transition: 'opacity 160ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    {/* Dashed Bridges across skipped seasons */}
                    {gaps.map((g, gIdx) => (
                      <line
                        key={`${s.club}-gap-${gIdx}`}
                        x1={g.x1}
                        y1={g.y1}
                        x2={g.x2}
                        y2={g.y2}
                        stroke={s.color}
                        strokeWidth={1.5}
                        strokeOpacity={0.42}
                        strokeDasharray="4 4"
                        strokeLinecap="round"
                      />
                    ))}

                    {/* Smooth Monotone Cubic Spline Runs */}
                    {runs.map((run, rIdx) => {
                      if (run.length < 2) return null;
                      const pathD = buildMonotoneSplinePath(run);
                      return (
                        <g key={`${s.club}-run-${rIdx}`}>
                          {/* Soft spotlight under-glow */}
                          {(isFocused || focusedClub === null) && (
                            <path
                              d={pathD}
                              fill="none"
                              stroke={s.color}
                              strokeWidth={isFocused ? 8 : 5}
                              strokeOpacity={isFocused ? 0.22 : 0.08}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                          <path
                            d={pathD}
                            fill="none"
                            stroke={s.color}
                            strokeWidth={isFocused ? 3.25 : 2.5}
                            strokeOpacity={0.95}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </g>
                      );
                    })}

                    {/* Season Nodes & Milestone Markers */}
                    {s.points.map((p) => {
                      const cx = getX(p.seasonIndex);
                      const cy = getY(p);
                      const isHov = hoveredSeason === p.seasonIndex;
                      const isEliteChamp = p.pt.isChampion && p.pt.tier === 'premier';
                      const r = isHov ? 5.6 : isFocused ? 4.4 : 3.4;

                      return (
                        <g key={`${s.club}-${p.seasonIndex}`}>
                          {isEliteChamp && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={isHov ? 9.5 : 7.5}
                              fill="rgba(251, 191, 36, 0.14)"
                              stroke="#fbbf24"
                              strokeWidth="1.5"
                            />
                          )}
                          {/* Promotion / Relegation transition tick */}
                          {metric === 'position' && p.promotedFromPrev && (
                            <polygon
                              points={`${cx},${cy - 12} ${cx - 4},${cy - 7} ${cx + 4},${cy - 7}`}
                              fill="#00d285"
                            />
                          )}
                          {metric === 'position' && p.relegatedFromPrev && (
                            <polygon
                              points={`${cx},${cy + 12} ${cx - 4},${cy + 7} ${cx + 4},${cy + 7}`}
                              fill="#ff453a"
                            />
                          )}
                          <circle
                            cx={cx}
                            cy={cy}
                            r={r}
                            fill={isEliteChamp ? '#f5c542' : s.color}
                            stroke="#0b0c10"
                            strokeWidth="1.75"
                          />
                        </g>
                      );
                    })}
                  </g>
                );
              })}

              {/* Hairline Leader Connectors from last plotted node to Right-Rail Crest Dock */}
              {dockItems.map((item) => {
                const isFocused = focusedClub === item.club;
                const isDimmed = focusedClub !== null && !isFocused;
                const targetX = stageWidth;
                if (isMobile) return null;
                const midX = Math.min(targetX - 6, item.endX + 10);
                return (
                  <path
                    key={`leader-${item.club}`}
                    d={`M ${item.endX.toFixed(1)} ${item.endY.toFixed(1)} L ${midX.toFixed(1)} ${item.endY.toFixed(1)} L ${targetX.toFixed(1)} ${item.dockY.toFixed(1)}`}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={isFocused ? 1.75 : 1}
                    strokeOpacity={isDimmed ? 0.12 : isFocused ? 0.85 : 0.42}
                    strokeDasharray={Math.abs(item.dockY - item.endY) > 2 ? '2 2' : undefined}
                  />
                );
              })}
            </svg>

            {/* Floating Season Inspection Tooltip Card */}
            {tooltipPayload && (
              <div
                className={`pointer-events-none absolute top-3 z-30 ${
                  isMobile ? 'w-[220px] px-2.5 py-2' : 'w-64 px-3 py-2.5'
                } border border-white/20 shadow-2xl font-mono-tech text-xs`}
                style={{
                  backgroundColor: 'rgba(11, 12, 16, 0.95)',
                  backdropFilter: 'blur(12px)',
                  left: isMobile
                    ? Math.max(8, Math.min(stageWidth - 228, tooltipPayload.xPx - 110))
                    : tooltipPayload.flipLeft
                    ? Math.max(padL + 6, tooltipPayload.xPx - 270)
                    : Math.min(stageWidth - 262, tooltipPayload.xPx + 14),
                  transition: 'left 110ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <div className="flex items-baseline justify-between gap-2 pb-1.5 mb-1.5 border-b border-white/12">
                  <span className="font-display text-sm uppercase tracking-wider text-white">
                    Season {tooltipPayload.seasonIndex + 1}
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    {isMobile ? 'Tap for summary' : 'Click for summary'}
                  </span>
                </div>

                <div className="space-y-1.5 tabular-nums">
                  {tooltipPayload.entries.map(({ club, color, data }) => {
                    const delta = data.deltaFromPrev;
                    const primaryStat =
                      metric === 'position'
                        ? `${formatOrdinal(data.pt.pos)} ${data.pt.tier === 'premier' ? 'F1' : 'F2'}`
                        : metric === 'points'
                        ? `${data.pt.pts} pts`
                        : metric === 'ppg'
                        ? `${data.ppg.toFixed(2)} PPG`
                        : `${data.cumulativePts} tot`;

                    const gdText =
                      data.pt.gd !== null
                        ? `GD ${data.pt.gd > 0 ? '+' : ''}${data.pt.gd}`
                        : '';

                    return (
                      <div key={club} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2.5 h-[3px] shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <ClubCrest name={club} clubMeta={clubMeta} size={16} />
                            <span className="font-bold uppercase text-white truncate text-[11px]">
                              {club}
                            </span>
                          </span>
                          <span className="font-bold text-white whitespace-nowrap text-[11px]">
                            {primaryStat}
                          </span>
                        </div>

                        <div
                          className="pl-4 flex items-center justify-between gap-2 text-[10px]"
                          style={{ color: 'var(--sw-muted)' }}
                        >
                          <span>
                            {data.pt.pts} pts · {data.pt.w}-{data.pt.d}-{data.pt.l}
                            {gdText ? ` · ${gdText}` : ''}
                          </span>
                          {data.promotedFromPrev ? (
                            <span className="font-semibold text-[#00d285] inline-flex items-center gap-0.5">
                              <TrendingUp className="w-2.5 h-2.5" />
                              Prom
                            </span>
                          ) : data.relegatedFromPrev ? (
                            <span className="font-semibold text-[#ff453a] inline-flex items-center gap-0.5">
                              <TrendingDown className="w-2.5 h-2.5" />
                              Drop
                            </span>
                          ) : delta !== null && delta !== 0 ? (
                            <span
                              className="font-semibold"
                              style={{
                                color: delta > 0 ? '#00d285' : '#ff453a',
                              }}
                            >
                              {delta > 0 ? `+${delta}` : delta}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right-Rail Club Crest & Live Value Dock (Desktop only; mobile renders below) */}
          {!isMobile && (
            <div
              className="relative w-[178px] sm:w-[206px] shrink-0 border-l border-white/10 bg-white/[0.015]"
              style={{ height: chartH }}
              aria-label="Latest club positions and values"
            >
              {dockItems.map((item) => {
                const isFocused = focusedClub === item.club;
                const isDimmed = focusedClub !== null && !isFocused;
                return (
                  <button
                    key={`dock-${item.club}`}
                    type="button"
                    onMouseEnter={() => setFocusedClub(item.club)}
                    onMouseLeave={() => setFocusedClub(null)}
                    onClick={() => onInspectClub(item.club)}
                    className="absolute left-0 right-1.5 -translate-y-1/2 flex items-center justify-between gap-1.5 px-2 py-1 text-left transition-all duration-150 hover:bg-white/[0.06] rounded-r-[2px]"
                    style={{
                      top: item.dockY,
                      opacity: isDimmed ? 0.25 : 1,
                    }}
                    title={`${item.club} — Latest S${item.lastPoint.seasonIndex + 1}: ${item.labelValue} ${item.subValue}`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-1.5 h-4 shrink-0 rounded-[1px]"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <ClubCrest name={item.club} clubMeta={clubMeta} size={20} />
                      <span className="font-mono-tech text-[11px] font-bold uppercase text-white truncate">
                        {item.club}
                      </span>
                    </span>
                    <span className="font-mono-tech text-[11px] font-bold tabular-nums shrink-0 whitespace-nowrap">
                      <span style={{ color: item.color }}>{item.labelValue}</span>
                      <span
                        className="ml-0.5 text-[9px] font-normal"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        {item.subValue}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mobile Compact Latest Club Readout Dock */}
      {isMobile && dockItems.length > 0 && (
        <div className="px-3 py-2 border-t border-white/10 grid grid-cols-2 gap-1.5 bg-white/[0.02]">
          {dockItems.map((item) => (
            <button
              key={`mobile-dock-${item.club}`}
              type="button"
              onClick={() => onInspectClub(item.club)}
              className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-[2px] border border-white/10 bg-black/20 text-left min-w-0"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-1 h-3.5 shrink-0 rounded-[1px]"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <ClubCrest name={item.club} clubMeta={clubMeta} size={16} />
                <span className="font-mono-tech text-[10px] font-bold uppercase text-white truncate">
                  {item.club}
                </span>
              </span>
              <span className="font-mono-tech text-[10px] font-bold tabular-nums shrink-0" style={{ color: item.color }}>
                {item.labelValue}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Subtle Bottom Helper Readout */}
      <div
        className={`${isMobile ? 'px-3 py-2 text-[10px]' : 'px-5 py-2 text-[11px]'} border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-mono-tech`}
        style={{ color: 'var(--sw-muted)', backgroundColor: 'var(--sw-surface-elevated)' }}
      >
        <span>
          {isMobile
            ? 'Tap a season to inspect Summary · Gold ring = F1 World Champion'
            : 'Hover curves or crests to spotlight · Click any season column to inspect Season Summary'}
        </span>
        {!isMobile && (
          <span>
            Gold ring = F1 World Champion · Dashed span = Missed season
          </span>
        )}
      </div>
    </section>
  );
};
