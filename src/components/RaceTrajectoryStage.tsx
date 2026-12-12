import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Plus,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ClubMeta, RaceMetric } from '../types';
import {
  MAX_RACE_TRAJECTORY_CLUBS,
  RACE_TRAJECTORY_COLORS,
  buildPartialRunSvgPath,
  compileRaceSeriesGeometry,
  computeRaceYAxisScale,
  evaluateCompiledRaceSeriesAt,
  formatRaceAxisTick,
  formatRaceValue,
  formatRaceValueDelta,
  type RaceTrajectoryPoint,
  type RaceTrajectorySeries,
  type RaceTrajectoryYAxis,
  type RankedWindowClub,
} from '../utils/raceTrajectory';
import { resolveVerticalCollisions } from '../utils/trajectoryMath';
import { ClubCrest } from './ClubCrest';

interface RaceTrajectoryStageProps {
  metric: RaceMetric;
  metricLabel: string;
  yAxis: RaceTrajectoryYAxis;
  onChangeYAxis: (next: RaceTrajectoryYAxis) => void;
  startSzn: number;
  endSzn: number;
  playheadSeason: number;
  isPlaying: boolean;
  series: RaceTrajectorySeries[];
  rankedWindowClubs: RankedWindowClub[];
  selectedClubs: string[];
  onToggleClub: (club: string) => void;
  onSetClubs: (clubs: string[], isCustom: boolean) => void;
  clubMeta?: Record<string, ClubMeta>;
  onInspectClub?: (clubName: string) => void;
  onOpenSeasonSummary?: (seasonIndex: number) => void;
  isMobile?: boolean;
}

export const RaceTrajectoryStage: React.FC<RaceTrajectoryStageProps> = ({
  metric,
  metricLabel,
  yAxis,
  onChangeYAxis,
  startSzn,
  endSzn,
  playheadSeason,
  isPlaying,
  series,
  rankedWindowClubs,
  selectedClubs,
  onToggleClub,
  onSetClubs,
  clubMeta,
  onInspectClub,
  onOpenSeasonSummary,
  isMobile = false,
}) => {
  const [hoveredSeason, setHoveredSeason] = useState<number | null>(null);
  const [focusedClub, setFocusedClub] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState<number>(isMobile ? 340 : 840);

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

  // Measure fluid SVG stage width via ResizeObserver
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 120) setStageWidth(w);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const seasonCount = Math.max(1, endSzn - startSzn + 1);
  const seasonIndices = useMemo(
    () => Array.from({ length: seasonCount }, (_, i) => startSzn + i),
    [seasonCount, startSzn]
  );

  const clampedPlayhead = Math.max(startSzn, Math.min(endSzn, playheadSeason));
  const displaySzn = Math.min(endSzn, Math.max(startSzn, Math.floor(clampedPlayhead + 0.001)));
  const isAtEnd = clampedPlayhead >= endSzn - 1e-3;

  // Stage geometry (matched to BarChartRaceView's 468px stage height on desktop, compact on mobile)
  const chartH = isMobile ? 286 : 446;
  const padL = isMobile
    ? yAxis === 'rank'
      ? 34
      : metric === 'coefficient'
        ? 48
        : 36
    : yAxis === 'rank'
      ? 54
      : metric === 'coefficient'
        ? 68
        : 52;
  const padR = isMobile ? 16 : 24;
  const padT = isMobile ? 20 : 26;
  const padB = isMobile ? 28 : 34;
  const plotW = Math.max(120, stageWidth - padL - padR);
  const plotH = Math.max(140, chartH - padT - padB);
  const plotTop = padT;
  const plotBottom = chartH - padB;
  const plotRight = stageWidth - padR;

  const scale = useMemo(
    () => computeRaceYAxisScale(series, yAxis, metric),
    [series, yAxis, metric]
  );

  const getX = (seasonFloat: number): number => {
    if (seasonCount <= 1) return padL + plotW * 0.5;
    const ratio = (seasonFloat - startSzn) / (seasonCount - 1);
    return padL + ratio * plotW;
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

  const compiledSeries = useMemo(
    () => compileRaceSeriesGeometry(series, getX, getY),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, stageWidth, startSzn, endSzn, yAxis, metric, scale]
  );

  const hasPlottedPoints = compiledSeries.length > 0;

  // Evaluate live tips & right-rail dock items at the current continuous playhead
  const { liveTips, resolvedDock } = useMemo(() => {
    const tips: Array<{
      club: string;
      color: string;
      tipX: number;
      tipY: number;
      endY: number;
      dockY: number;
      interpValue: number;
      displayRank: number | null;
      isLeaderNow: boolean;
      seasonsAtOneSoFar: number;
      primaryLabel: string;
      subLabel: string;
    }> = [];

    for (const cs of compiledSeries) {
      const ev = evaluateCompiledRaceSeriesAt(cs, clampedPlayhead);
      if (!ev) continue;
      const valueStr = formatRaceValue(metric, ev.interpValue);
      const rankStr = ev.displayRank !== null ? `#${ev.displayRank}` : '—';
      tips.push({
        club: cs.club,
        color: cs.color,
        tipX: ev.tipX,
        tipY: ev.tipY,
        endY: ev.tipY,
        dockY: ev.tipY,
        interpValue: ev.interpValue,
        displayRank: ev.displayRank,
        isLeaderNow: ev.isLeaderNow,
        seasonsAtOneSoFar: ev.seasonsAtOneSoFar,
        primaryLabel: yAxis === 'rank' ? rankStr : valueStr,
        subLabel: yAxis === 'rank' ? valueStr : rankStr,
      });
    }

    const dock = resolveVerticalCollisions(
      tips.map((t) => ({ ...t })),
      plotTop + 6,
      plotBottom - 6,
      38
    );

    return { liveTips: tips, resolvedDock: dock };
  }, [compiledSeries, clampedPlayhead, metric, yAxis, plotTop, plotBottom]);

  // Searchable club picker list
  const pickerClubs = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return rankedWindowClubs.filter((r) =>
      q ? r.club.toLowerCase().includes(q) : true
    );
  }, [rankedWindowClubs, pickerSearch]);

  const handlePresetTopN = (n: number, isCustom: boolean) => {
    const withPoints = rankedWindowClubs.filter((r) => r.endValue > 0 || r.peakValue > 0);
    const source = withPoints.length > 0 ? withPoints : rankedWindowClubs;
    onSetClubs(
      source.slice(0, Math.min(n, MAX_RACE_TRAJECTORY_CLUBS)).map((r) => r.club),
      isCustom
    );
  };

  const handleClear = () => {
    setFocusedClub(null);
    onSetClubs([], true);
  };

  // X-axis tick density
  const xTickStep =
    seasonCount <= 12
      ? 1
      : seasonCount <= 26
        ? 2
        : seasonCount <= 52
          ? 5
          : 10;

  // Hover crosshair mapping
  const handleStageMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    if (relX < padL - 12 || relX > plotRight + 12) {
      setHoveredSeason(null);
      return;
    }
    if (seasonCount <= 1) {
      setHoveredSeason(startSzn);
      return;
    }
    const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
    const idx = Math.round(ratio * (seasonCount - 1));
    const targetSzn = startSzn + idx;
    // Only inspect seasons that have been revealed by the playhead
    if (targetSzn > Math.ceil(clampedPlayhead)) {
      setHoveredSeason(Math.floor(clampedPlayhead));
    } else {
      setHoveredSeason(targetSzn);
    }
  };

  // Tooltip snapshot for hovered season
  const hoveredSnapshot = useMemo(() => {
    if (hoveredSeason === null) return null;
    const rows = series
      .map((s) => {
        const pt = s.points.find((p) => p.seasonIndex === hoveredSeason);
        return pt ? { club: s.club, color: s.color, pt } : null;
      })
      .filter((x): x is { club: string; color: string; pt: RaceTrajectoryPoint } => x !== null)
      .sort((a, b) => {
        if (yAxis === 'rank') {
          return (a.pt.rank ?? 999) - (b.pt.rank ?? 999);
        }
        return b.pt.value - a.pt.value;
      });
    if (rows.length === 0) return null;
    const xPos = getX(hoveredSeason);
    const placeLeft = xPos > stageWidth * 0.56;
    return { seasonIndex: hoveredSeason, rows, xPos, placeLeft };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoveredSeason, series, yAxis, stageWidth, startSzn, endSzn]);

  const progressPct =
    endSzn <= startSzn
      ? 100
      : Math.max(
          2,
          Math.min(100, ((clampedPlayhead - startSzn) / (endSzn - startSzn)) * 100)
        );

  return (
    <div className="sw-panel sw-holo-stage overflow-hidden">
      {/* Row 1: Studio Header Bar */}
      <div
        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 border-b"
        style={{
          backgroundColor: 'var(--sw-surface-elevated)',
          borderColor: 'var(--sw-border)',
        }}
      >
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
          <span className="font-display text-base font-bold uppercase tracking-wider text-white">
            {metricLabel}
          </span>
          <span
            className="text-[11px] font-mono-tech tabular-nums"
            style={{ color: 'var(--sw-muted)' }}
          >
            S{startSzn + 1}–S{endSzn + 1} · {selectedClubs.length}/{MAX_RACE_TRAJECTORY_CLUBS} Constructors
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Segmented Value | Rank Switch */}
          <div
            className="inline-flex items-center p-0.5 rounded-[2px] border"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.06)',
              borderColor: 'rgba(255, 255, 255, 0.14)',
            }}
            role="tablist"
            aria-label="Trajectory vertical axis"
          >
            <button
              type="button"
              role="tab"
              aria-selected={yAxis === 'value'}
              onClick={() => onChangeYAxis('value')}
              className="px-2.5 py-1 text-[11px] font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0"
              style={
                yAxis === 'value'
                  ? { backgroundColor: '#ffffff', color: 'var(--sw-on-primary)' }
                  : { color: 'rgba(255, 255, 255, 0.72)' }
              }
            >
              Value
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={yAxis === 'rank'}
              onClick={() => onChangeYAxis('rank')}
              className="px-2.5 py-1 text-[11px] font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0"
              style={
                yAxis === 'rank'
                  ? { backgroundColor: '#ffffff', color: 'var(--sw-on-primary)' }
                  : { color: 'rgba(255, 255, 255, 0.72)' }
              }
            >
              Rank
            </button>
          </div>

          <span
            className="font-display text-sm font-bold px-2.5 py-0.5 rounded-[2px] tabular-nums leading-tight whitespace-nowrap shrink-0"
            style={{
              backgroundColor: '#ffffff',
              color: 'var(--sw-on-primary)',
            }}
          >
            SZN {displaySzn + 1}
          </span>
        </div>
      </div>

      {/* Row 2: Interactive Spotlight Legend & Searchable Club Picker */}
      <div className="px-4 py-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 min-w-0">
          {series.length === 0 ? (
            <span className="font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
              Select up to {MAX_RACE_TRAJECTORY_CLUBS} constructors using Add Constructor or Top 6.
            </span>
          ) : (
            series.map((s) => {
              const isFocused = focusedClub === s.club;
              const isDimmed = focusedClub !== null && !isFocused;
              const liveTip = liveTips.find((t) => t.club === s.club);
              const leaderCount = isAtEnd
                ? s.seasonsAtOne
                : (liveTip?.seasonsAtOneSoFar ?? 0);

              return (
                <div
                  key={s.club}
                  onMouseEnter={() => setFocusedClub(s.club)}
                  onMouseLeave={() => setFocusedClub(null)}
                  className="inline-flex items-center gap-2 text-xs font-mono-tech transition-opacity duration-150"
                  style={{ opacity: isDimmed ? 0.34 : 1 }}
                >
                  <span
                    className="w-3.5 h-[3px] shrink-0 rounded-[1px]"
                    style={{ backgroundColor: s.color }}
                    aria-hidden="true"
                  />
                  <ClubCrest name={s.club} clubMeta={clubMeta} size={18} />
                  {onInspectClub ? (
                    <button
                      type="button"
                      onClick={() => onInspectClub(s.club)}
                      className="font-bold text-white hover:underline uppercase truncate max-w-[140px]"
                      title={`Open ${s.club} Constructor Dossier`}
                    >
                      {s.club}
                    </button>
                  ) : (
                    <span className="font-bold text-white uppercase truncate max-w-[140px]">
                      {s.club}
                    </span>
                  )}
                  {leaderCount > 0 && (
                    <span
                      className="text-[11px] font-semibold tabular-nums"
                      style={{ color: '#fbbf24' }}
                      title={`${leaderCount} season${leaderCount === 1 ? '' : 's'} ranked #1`}
                    >
                      · {leaderCount}×#1
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (focusedClub === s.club) setFocusedClub(null);
                      onToggleClub(s.club);
                    }}
                    aria-label={`Remove ${s.club} from trajectory`}
                    className="text-white/45 hover:text-white transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Searchable Club Picker + Quick Presets */}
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
                  isMobile ? 'left-0 w-[min(17.5rem,calc(100vw-2.5rem))]' : 'right-0 w-72'
                } mt-1.5 z-40 border border-white/20 shadow-2xl overflow-hidden`}
                style={{
                  backgroundColor: 'rgba(11, 12, 16, 0.97)',
                  backdropFilter: 'blur(12px)',
                }}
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
                    pickerClubs.map((row) => {
                      const activeIdx = selectedClubs.indexOf(row.club);
                      const isAdded = activeIdx >= 0;
                      const dotColor = isAdded
                        ? RACE_TRAJECTORY_COLORS[activeIdx % RACE_TRAJECTORY_COLORS.length]
                        : undefined;

                      return (
                        <button
                          key={row.club}
                          type="button"
                          onClick={() => onToggleClub(row.club)}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors font-mono-tech text-xs ${
                            isAdded ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <ClubCrest name={row.club} clubMeta={clubMeta} size={18} />
                            <span className="font-bold uppercase text-white truncate">
                              {row.club}
                            </span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0 tabular-nums">
                            <span
                              className="text-[10px]"
                              style={{ color: 'var(--sw-muted)' }}
                            >
                              {formatRaceValue(metric, row.endValue)}
                            </span>
                            {isAdded ? (
                              <span
                                className="w-2.5 h-2.5 rounded-[1px]"
                                style={{ backgroundColor: dotColor }}
                                title="Plotted on trajectory"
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
                    {selectedClubs.length}/{MAX_RACE_TRAJECTORY_CLUBS} plotted
                  </span>
                  <span>Adding 7th replaces oldest</span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => handlePresetTopN(3, true)}
            className="sw-btn px-2 py-1 text-xs whitespace-nowrap"
          >
            Top 3
          </button>
          <button
            type="button"
            onClick={() => handlePresetTopN(6, false)}
            className="sw-btn px-2 py-1 text-xs whitespace-nowrap"
          >
            Top 6
          </button>
          {selectedClubs.length > 0 && (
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

      {/* Row 3: Main Chart Viewport */}
      {selectedClubs.length === 0 ? (
        <div className="px-6 py-20 text-center space-y-3" style={{ minHeight: chartH }}>
          <p className="font-display text-lg uppercase tracking-wider text-white">
            No Constructors Plotted
          </p>
          <p
            className="font-mono-tech text-xs max-w-md mx-auto"
            style={{ color: 'var(--sw-muted)' }}
          >
            Pick up to {MAX_RACE_TRAJECTORY_CLUBS} constructors above or load the Top 6 leaders to trace
            their {metricLabel.toLowerCase()} trajectory.
          </p>
          <button
            type="button"
            onClick={() => handlePresetTopN(6, false)}
            className="sw-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Load Top 6 Constructors
          </button>
        </div>
      ) : !hasPlottedPoints ? (
        <div
          className="px-6 py-20 flex flex-col items-center justify-center text-center space-y-2"
          style={{ minHeight: chartH }}
        >
          <p className="font-display text-lg uppercase tracking-wider text-white">
            No Ranked Data In Range
          </p>
          <p
            className="font-mono-tech text-xs max-w-md"
            style={{ color: 'var(--sw-muted)' }}
          >
            None of the selected constructors have recorded points for this metric between Season{' '}
            {startSzn + 1} and Season {endSzn + 1}.
          </p>
        </div>
      ) : (
        <div className="relative flex items-stretch bg-black/20">
          {/* Fluid SVG Spline Stage */}
          <div ref={stageRef} className="relative flex-1 min-w-0 select-none overflow-hidden">
            {/* Subtle Oversized Season Watermark */}
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute bottom-9 right-6 font-display font-bold leading-none tabular-nums"
              style={{
                fontSize: 'clamp(4rem, 7vw, 5.75rem)',
                color: 'rgba(255, 255, 255, 0.06)',
              }}
            >
              S{displaySzn + 1}
            </div>

            <svg
              width={stageWidth}
              height={chartH}
              viewBox={`0 0 ${stageWidth} ${chartH}`}
              className="block w-full h-auto cursor-crosshair"
              role="img"
              aria-label={`Race trajectory chart showing ${metricLabel} (${yAxis}) from Season ${startSzn + 1} to Season ${endSzn + 1}`}
              onMouseMove={handleStageMouseMove}
              onMouseLeave={() => setHoveredSeason(null)}
              onClick={() => {
                if (hoveredSeason !== null && onOpenSeasonSummary) {
                  onOpenSeasonSummary(hoveredSeason);
                }
              }}
            >
              <defs>
                <linearGradient id="rt-leader-wash" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* RANK MODE ZONES & GUIDES */}
              {yAxis === 'rank' ? (
                <g>
                  <rect
                    x={padL}
                    y={plotTop - 6}
                    width={plotW}
                    height={Math.max(22, (plotH / Math.max(1, scale.maxRankFloor - 1)) * 1.15)}
                    fill="url(#rt-leader-wash)"
                  />
                  <rect
                    x={padL}
                    y={plotTop - 6}
                    width={plotW}
                    height={Math.max(34, (plotH / Math.max(1, scale.maxRankFloor - 1)) * 2.15)}
                    fill="rgba(255, 255, 255, 0.02)"
                  />
                  {scale.rankGuides.map((rank) => {
                    const gy =
                      plotTop +
                      ((rank - 1) / Math.max(1, scale.maxRankFloor - 1)) * plotH;
                    return (
                      <g key={rank}>
                        <line
                          x1={padL}
                          y1={gy}
                          x2={plotRight}
                          y2={gy}
                          stroke={
                            rank === 1
                              ? 'rgba(251, 191, 36, 0.42)'
                              : rank === 3
                                ? 'rgba(255, 255, 255, 0.14)'
                                : 'rgba(255, 255, 255, 0.08)'
                          }
                          strokeDasharray={rank === 1 ? undefined : '3 3'}
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 10}
                          y={gy + 3.5}
                          textAnchor="end"
                          fill={
                            rank === 1
                              ? '#fbbf24'
                              : rank === 3
                                ? 'rgba(255,255,255,0.75)'
                                : 'rgba(255,255,255,0.46)'
                          }
                          fontSize="10"
                          fontWeight={rank === 1 ? '700' : '600'}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          #{rank}
                        </text>
                      </g>
                    );
                  })}
                </g>
              ) : (
                /* VALUE MODE HORIZONTAL GRIDLINES */
                <g>
                  {scale.ticks.map((tick) => {
                    const span = Math.max(1e-4, scale.maxYVal - scale.minYVal);
                    const ty = plotBottom - ((tick - scale.minYVal) / span) * plotH;
                    return (
                      <g key={tick}>
                        <line
                          x1={padL}
                          y1={ty}
                          x2={plotRight}
                          y2={ty}
                          stroke={
                            tick === 0
                              ? 'rgba(255, 255, 255, 0.18)'
                              : 'rgba(255, 255, 255, 0.08)'
                          }
                          strokeDasharray={tick === 0 ? undefined : '3 3'}
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 10}
                          y={ty + 3.5}
                          textAnchor="end"
                          fill="rgba(255,255,255,0.56)"
                          fontSize="10"
                          fontWeight="600"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {formatRaceAxisTick(metric, tick)}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}

              {/* X-AXIS SEASON TICKS & VERTICAL HAIRLINES */}
              <g>
                {seasonIndices.map((s, idx) => {
                  const show =
                    idx === 0 || idx === seasonIndices.length - 1 || idx % xTickStep === 0;
                  if (!show) return null;
                  const tx = getX(s);
                  return (
                    <g key={s}>
                      <line
                        x1={tx}
                        y1={plotTop - 4}
                        x2={tx}
                        y2={plotBottom + 4}
                        stroke="rgba(255, 255, 255, 0.05)"
                        strokeWidth="1"
                      />
                      <text
                        x={tx}
                        y={plotBottom + 18}
                        textAnchor="middle"
                        fill={
                          hoveredSeason === s
                            ? '#ffffff'
                            : 'rgba(255, 255, 255, 0.52)'
                        }
                        fontSize="10"
                        fontWeight={hoveredSeason === s ? '700' : '600'}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        S{s + 1}
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* LIVE PLAYHEAD VERTICAL GUIDE (while animating or scrubbed mid-timeline) */}
              {!isAtEnd && seasonCount > 1 && (
                <line
                  x1={getX(clampedPlayhead)}
                  y1={plotTop - 6}
                  x2={getX(clampedPlayhead)}
                  y2={plotBottom + 4}
                  stroke="rgba(255, 255, 255, 0.24)"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
              )}

              {/* HOVER VERTICAL CROSSHAIR */}
              {hoveredSnapshot && (
                <line
                  x1={hoveredSnapshot.xPos}
                  y1={plotTop - 8}
                  x2={hoveredSnapshot.xPos}
                  y2={plotBottom + 4}
                  stroke="rgba(255, 255, 255, 0.34)"
                  strokeWidth="1"
                />
              )}

              {/* CLUB MONOTONE SPLINES (CLIPPED CLEANLY TO PLAYHEAD) */}
              {compiledSeries.map((cs) => {
                if (clampedPlayhead < cs.firstSeason - 1e-4) return null;
                const isFocused = focusedClub === cs.club;
                const isDimmed = focusedClub !== null && !isFocused;
                const strokeOpacity = isDimmed ? 0.18 : 0.96;
                const strokeWidth = isFocused ? 3.4 : 2.6;

                return (
                  <g
                    key={cs.club}
                    style={{
                      opacity: strokeOpacity,
                      transition: 'opacity 140ms ease',
                    }}
                  >
                    {/* Gap bridges */}
                    {cs.gaps.map((gap, gi) => {
                      if (clampedPlayhead <= gap.fromSeason + 1e-4) return null;
                      const u = Math.min(
                        1,
                        (clampedPlayhead - gap.fromSeason) /
                          Math.max(1, gap.toSeason - gap.fromSeason)
                      );
                      return (
                        <line
                          key={gi}
                          x1={gap.x1}
                          y1={gap.y1}
                          x2={gap.x1 + (gap.x2 - gap.x1) * u}
                          y2={gap.y1 + (gap.y2 - gap.y1) * u}
                          stroke={cs.color}
                          strokeOpacity={0.4}
                          strokeWidth={1.6}
                          strokeDasharray="4 4"
                        />
                      );
                    })}

                    {/* Contiguous monotone cubic runs */}
                    {cs.runs.map((run, ri) => {
                      const pathD = buildPartialRunSvgPath(run, clampedPlayhead);
                      if (!pathD) return null;
                      return (
                        <path
                          key={ri}
                          d={pathD}
                          fill="none"
                          stroke={cs.color}
                          strokeWidth={strokeWidth}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      );
                    })}

                    {/* Passed discrete season nodes */}
                    {cs.points.map((pt) => {
                      if (pt.seasonIndex > clampedPlayhead + 1e-4) return null;
                      const isHoveredPt = hoveredSeason === pt.seasonIndex;
                      const radius = isHoveredPt
                        ? 5
                        : pt.isLeader
                          ? 3.4
                          : seasonCount <= 22
                            ? 2.4
                            : 1.6;
                      return (
                        <circle
                          key={pt.seasonIndex}
                          cx={pt.x}
                          cy={pt.y}
                          r={radius}
                          fill={pt.isLeader ? '#fbbf24' : cs.color}
                          stroke="rgba(15, 10, 26, 0.9)"
                          strokeWidth={isHoveredPt ? 1.5 : 1}
                        />
                      );
                    })}
                  </g>
                );
              })}

              {/* HAIRLINE LEADER CONNECTORS TO RIGHT RAIL WHEN SETTLED OR NEAR RIGHT EDGE */}
              {!isMobile &&
                resolvedDock.map((item) => {
                  if (!isAtEnd && item.tipX < plotRight - 18) return null;
                  const isDimmed = focusedClub !== null && focusedClub !== item.club;
                  const midX = Math.min(stageWidth - 6, item.tipX + 10);
                  return (
                    <path
                      key={`conn-${item.club}`}
                      d={`M ${(item.tipX + 12).toFixed(1)} ${item.tipY.toFixed(1)} L ${midX.toFixed(1)} ${item.tipY.toFixed(1)} L ${stageWidth.toFixed(1)} ${item.dockY.toFixed(1)}`}
                      fill="none"
                      stroke={item.color}
                      strokeOpacity={isDimmed ? 0.12 : 0.42}
                      strokeWidth="1.1"
                      strokeDasharray={
                        Math.abs(item.dockY - item.tipY) > 2 ? '2 2' : undefined
                      }
                    />
                  );
                })}
            </svg>

            {/* LIVE RIDING CLUB CRESTS AT EXACT SPLINE TIPS */}
            <div className="pointer-events-none absolute inset-0">
              {liveTips.map((tip) => {
                const isFocused = focusedClub === tip.club;
                const isDimmed = focusedClub !== null && !isFocused;
                return (
                  <div
                    key={`tip-${tip.club}`}
                    className="absolute flex items-center justify-center rounded-full"
                    style={{
                      width: 24,
                      height: 24,
                      transform: `translate(${(tip.tipX - 12).toFixed(1)}px, ${(tip.tipY - 12).toFixed(1)}px)`,
                      backgroundColor: 'rgba(11, 12, 16, 0.94)',
                      border: `${tip.isLeaderNow ? 2 : 1.5}px solid ${tip.isLeaderNow ? '#f5c542' : tip.color}`,
                      opacity: isDimmed ? 0.25 : 1,
                      boxShadow: tip.isLeaderNow
                        ? '0 0 10px rgba(245, 197, 66, 0.35)'
                        : undefined,
                      transition: isPlaying ? undefined : 'opacity 140ms ease',
                    }}
                  >
                    <ClubCrest name={tip.club} clubMeta={clubMeta} size={17} />
                  </div>
                );
              })}
            </div>

            {/* FLOATING HOVER SEASON READOUT CARD */}
            {hoveredSnapshot && (
              <div
                className={`pointer-events-none absolute top-3 z-30 ${
                  isMobile ? 'w-56' : 'w-64'
                } border border-white/20 px-3 py-2.5 shadow-2xl`}
                style={{
                  left: hoveredSnapshot.placeLeft
                    ? Math.max(8, hoveredSnapshot.xPos - (isMobile ? 232 : 270))
                    : Math.max(
                        8,
                        Math.min(
                          stageWidth - (isMobile ? 232 : 268),
                          hoveredSnapshot.xPos + 14
                        )
                      ),
                  backgroundColor: 'rgba(11, 12, 16, 0.96)',
                  backdropFilter: 'blur(10px)',
                }}
              >
                <div className="flex items-center justify-between border-b border-white/12 pb-1.5 mb-2">
                  <span className="font-display text-sm font-bold uppercase tracking-wider text-white tabular-nums">
                    Season {hoveredSnapshot.seasonIndex + 1}
                  </span>
                  <span
                    className="font-mono-tech text-[10px]"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    {onOpenSeasonSummary ? 'Click for summary' : metricLabel}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {hoveredSnapshot.rows.map(({ club, color, pt }) => {
                    const rankDelta = pt.deltaRank;
                    const valDelta = pt.deltaValue;
                    return (
                      <div
                        key={club}
                        className="flex items-center justify-between gap-2 font-mono-tech text-[11px]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-1.5 h-3 rounded-[1px] shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <ClubCrest name={club} clubMeta={clubMeta} size={15} />
                          <span className="text-white font-semibold uppercase truncate">
                            {club}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                          <span className="font-bold" style={{ color }}>
                            {yAxis === 'rank'
                              ? pt.rank !== null
                                ? `#${pt.rank}`
                                : '—'
                              : formatRaceValue(metric, pt.value)}
                          </span>
                          {yAxis === 'rank' ? (
                            rankDelta !== null && rankDelta !== 0 ? (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10px]"
                                style={{
                                  color: rankDelta > 0 ? '#5ef2b3' : '#ff6b8b',
                                }}
                              >
                                {rankDelta > 0 ? (
                                  <TrendingUp className="w-2.5 h-2.5" />
                                ) : (
                                  <TrendingDown className="w-2.5 h-2.5" />
                                )}
                                {Math.abs(rankDelta)}
                              </span>
                            ) : (
                              <span
                                className="text-[10px]"
                                style={{ color: 'var(--sw-muted)' }}
                              >
                                {formatRaceValue(metric, pt.value)}
                              </span>
                            )
                          ) : (
                            valDelta !== null &&
                            Math.abs(valDelta) > 1e-6 && (
                              <span
                                className="text-[10px]"
                                style={{ color: '#5ef2b3' }}
                              >
                                {formatRaceValueDelta(metric, valDelta)}
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right-Rail Collision-Resolved Live Standings Dock (desktop) */}
          {!isMobile && (
            <div
              className="hidden md:block relative w-56 shrink-0 border-l border-white/10"
              style={{
                height: chartH,
                backgroundColor: 'rgba(255, 255, 255, 0.015)',
              }}
            >
              {resolvedDock.map((item) => {
                const isFocused = focusedClub === item.club;
                const isDimmed = focusedClub !== null && !isFocused;

                return (
                  <button
                    key={`dock-${item.club}`}
                    type="button"
                    onMouseEnter={() => setFocusedClub(item.club)}
                    onMouseLeave={() => setFocusedClub(null)}
                    onClick={() => onInspectClub?.(item.club)}
                    className="absolute left-0 right-0 px-2.5 flex items-center justify-between gap-2 text-left transition-opacity duration-150 hover:bg-white/[0.04]"
                    style={{
                      height: 32,
                      transform: `translateY(${Math.round(item.dockY - 16)}px)`,
                      opacity: isDimmed ? 0.3 : 1,
                    }}
                    title={
                      onInspectClub
                        ? `${item.club} · Open Constructor Dossier`
                        : item.club
                    }
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-1 h-4 rounded-[1px] shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <ClubCrest name={item.club} clubMeta={clubMeta} size={18} />
                      <span className="font-mono-tech text-[11px] font-bold uppercase text-white truncate">
                        {item.club}
                      </span>
                    </div>
                    <div className="text-right shrink-0 leading-tight font-mono-tech tabular-nums">
                      <div
                        className="text-[11px] font-bold"
                        style={{ color: item.color }}
                      >
                        {item.primaryLabel}
                      </div>
                      <div
                        className="text-[9px]"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        {item.subLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mobile Compact 2-Column Live Standings Strip (replaces fixed right-rail dock) */}
      {isMobile && hasPlottedPoints && resolvedDock.length > 0 && (
        <div
          className="grid grid-cols-2 divide-y divide-x divide-white/10 border-t border-white/10"
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.02)' }}
        >
          {resolvedDock.map((item) => (
            <button
              key={`mob-dock-${item.club}`}
              type="button"
              onClick={() => onInspectClub?.(item.club)}
              className="px-2.5 py-2 flex items-center justify-between gap-1.5 text-left active:bg-white/[0.06]"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-1 h-4 rounded-[1px] shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <ClubCrest name={item.club} clubMeta={clubMeta} size={16} />
                <span className="font-mono-tech text-[11px] font-bold uppercase text-white truncate">
                  {item.club}
                </span>
              </div>
              <div className="text-right shrink-0 leading-tight font-mono-tech tabular-nums">
                <div className="text-[11px] font-bold" style={{ color: item.color }}>
                  {item.primaryLabel}
                </div>
                <div className="text-[9px]" style={{ color: 'var(--sw-muted)' }}>
                  {item.subLabel}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Row 4: Bottom Helper Strip & Live Hairline Progress Rail */}
      <div
        className="px-4 py-2.5 border-t space-y-2"
        style={{
          backgroundColor: 'var(--sw-surface-elevated)',
          borderColor: 'var(--sw-border)',
        }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tech"
          style={{ color: 'var(--sw-muted)' }}
        >
          <span>
            {yAxis === 'rank'
              ? 'Archive-wide rank (#1 at top) · Hover to inspect · Click season for summary'
              : 'Cumulative trajectory · Hover to inspect · Click season for summary'}
          </span>
          <span className="tabular-nums">
            {isPlaying ? 'Playing' : isAtEnd ? 'Full Range' : `Season ${displaySzn + 1} of ${endSzn + 1}`}
          </span>
        </div>

        <div
          className="w-full h-1 rounded-[2px] overflow-hidden"
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.14)' }}
        >
          <div
            className="h-full rounded-[2px] bg-white"
            style={{
              width: `${progressPct}%`,
              transition: isPlaying ? undefined : 'width 160ms linear',
            }}
          />
        </div>
      </div>
    </div>
  );
};
