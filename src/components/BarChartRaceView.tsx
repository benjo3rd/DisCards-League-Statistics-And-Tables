import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Film, LineChart, Pause, Play, RotateCcw } from 'lucide-react';
import type { AppState, RaceMetric, StarWarsTheme } from '../types';
import { computeRaceTimeline, formatCoef, formatMoneyGained } from '../utils/analytics';
import { getClubMeta } from '../utils/clubIdentity';
import { exportBarRaceGif } from '../utils/imageExport';
import {
  MAX_RACE_TRAJECTORY_CLUBS,
  buildRaceTrajectorySeries,
  computeRaceRankLookup,
  exportRaceTrajectoryGif,
  getRankedClubsForWindow,
  type RaceTrajectoryYAxis,
} from '../utils/raceTrajectory';
import { ClubCrest } from './ClubCrest';
import { RaceTrajectoryStage } from './RaceTrajectoryStage';
import { HoloStagePedestal } from './StarWarsHud';

type RaceViewMode = 'bars' | 'trajectory';

interface BarChartRaceViewProps {
  state: AppState;
  theme: StarWarsTheme;
  onInspectClub?: (clubName: string) => void;
  onOpenSeasonSummary?: (seasonIndex: number) => void;
  isMobile?: boolean;
}

const METRIC_OPTIONS: { value: RaceMetric; label: string }[] = [
  { value: 'coefficient', label: 'CONSTRUCTOR VALUATION ($)' },
  { value: 'total_trophies', label: 'TOTAL TROPHIES (ALL)' },
  { value: 'ucl_wins', label: "FIA WDC TROPHY TITLES" },
  { value: 'premier_wins', label: 'FIA FORMULA ONE TITLES' },
  { value: 'cup_wins', label: '24 HOURS OF LE MANS TITLES' },
  { value: 'promotions', label: 'TOTAL PROMOTIONS TO F1' },
  { value: 'relegations', label: 'TOTAL DROP ZONE FINISHES' },
  { value: 'runner_ups', label: 'RUNNER-UP FINISHES (P2)' },
];

export const BarChartRaceView: React.FC<BarChartRaceViewProps> = ({
  state,
  theme,
  onInspectClub,
  onOpenSeasonSummary,
  isMobile = false,
}) => {
  const timeline = useMemo(() => computeRaceTimeline(state), [state]);
  const [viewMode, setViewMode] = useState<RaceViewMode>('bars');
  const [yAxis, setYAxis] = useState<RaceTrajectoryYAxis>('value');
  const [metric, setMetric] = useState<RaceMetric>('coefficient');
  const [startSzn, setStartSzn] = useState(0);
  const [endSzn, setEndSzn] = useState(timeline.maxRaceSzn);
  const [currentSzn, setCurrentSzn] = useState(0);
  const [playheadSeason, setPlayheadSeason] = useState(timeline.maxRaceSzn);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(900);
  const [exportingGif, setExportingGif] = useState(false);
  const [gifProgress, setGifProgress] = useState(0);
  const [selectedClubs, setSelectedClubs] = useState<string[]>([]);
  const [isCustomClubs, setIsCustomClubs] = useState(false);

  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const playheadRef = useRef<number>(timeline.maxRaceSzn);

  const setPlayheadSynced = (nextFloat: number) => {
    playheadRef.current = nextFloat;
    setPlayheadSeason(nextFloat);
    const floored = Math.min(endSzn, Math.max(startSzn, Math.floor(nextFloat + 0.001)));
    setCurrentSzn(floored);
  };

  useEffect(() => {
    setEndSzn(timeline.maxRaceSzn);
    setStartSzn((prev) => Math.min(prev, timeline.maxRaceSzn));
    setCurrentSzn((prev) => Math.min(prev, timeline.maxRaceSzn));
    setPlayheadSeason((prev) => {
      const clamped = Math.min(prev, timeline.maxRaceSzn);
      playheadRef.current = clamped;
      return clamped;
    });
  }, [timeline.maxRaceSzn]);

  // Archive-wide rank lookup & ranked window clubs for Trajectory mode
  const rankLookup = useMemo(
    () => computeRaceRankLookup(timeline, metric),
    [timeline, metric]
  );

  const rankedWindowClubs = useMemo(
    () => getRankedClubsForWindow(timeline, metric, startSzn, endSzn, rankLookup),
    [timeline, metric, startSzn, endSzn, rankLookup]
  );

  // Auto-populate Top 6 clubs when not using a manual custom selection
  useEffect(() => {
    if (isCustomClubs) {
      // Keep custom clubs pruned to valid clubs in the archive
      const validSet = new Set(timeline.clubs);
      setSelectedClubs((prev) => prev.filter((c) => validSet.has(c)));
      return;
    }
    const withPoints = rankedWindowClubs.filter((r) => r.endValue > 0 || r.peakValue > 0);
    const source = withPoints.length > 0 ? withPoints : rankedWindowClubs;
    setSelectedClubs(
      source.slice(0, MAX_RACE_TRAJECTORY_CLUBS).map((r) => r.club)
    );
  }, [rankedWindowClubs, isCustomClubs, timeline.clubs]);

  const trajectorySeries = useMemo(
    () =>
      buildRaceTrajectorySeries(
        timeline,
        metric,
        yAxis,
        startSzn,
        endSzn,
        selectedClubs,
        rankLookup
      ),
    [timeline, metric, yAxis, startSzn, endSzn, selectedClubs, rankLookup]
  );

  // Playback loop: discrete interval for Bar Race, smooth rAF curve sweep for Trajectory
  useEffect(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (!isPlaying) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (viewMode === 'bars' || prefersReducedMotion) {
      timerRef.current = window.setInterval(() => {
        setCurrentSzn((prev) => {
          if (prev >= endSzn) {
            setIsPlaying(false);
            playheadRef.current = endSzn;
            setPlayheadSeason(endSzn);
            return prev;
          }
          const next = prev + 1;
          playheadRef.current = next;
          setPlayheadSeason(next);
          return next;
        });
      }, speedMs);

      return () => {
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
      };
    }

    // Continuous smooth requestAnimationFrame sweep for Trajectory mode
    let lastTs: number | null = null;
    const seasonsPerMs = 1 / Math.max(200, speedMs);

    const step = (ts: number) => {
      if (lastTs === null) {
        lastTs = ts;
      }
      const dt = Math.min(80, Math.max(0, ts - lastTs));
      lastTs = ts;

      const next = playheadRef.current + dt * seasonsPerMs;
      if (next >= endSzn) {
        playheadRef.current = endSzn;
        setPlayheadSeason(endSzn);
        setCurrentSzn(endSzn);
        setIsPlaying(false);
        rafRef.current = null;
        return;
      }

      playheadRef.current = next;
      setPlayheadSeason(next);
      const floored = Math.min(endSzn, Math.max(startSzn, Math.floor(next + 0.001)));
      setCurrentSzn((prev) => (prev === floored ? prev : floored));
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [isPlaying, viewMode, startSzn, endSzn, speedMs]);

  const standings = useMemo(() => {
    const items = timeline.clubs
      .map((club) => ({
        club,
        val: timeline.data[club]?.[currentSzn]?.[metric] ?? 0,
      }))
      .sort((a, b) => b.val - a.val || a.club.localeCompare(b.club));

    const visible = items.filter((item) => item.val > 0).slice(0, 10);
    const maxVal = Math.max(visible[0]?.val ?? 1, 1);

    const rankMap = new Map<string, { rank: number; val: number }>();
    visible.forEach((item, rank) => rankMap.set(item.club, { rank, val: item.val }));

    return { visible, rankMap, maxVal };
  }, [timeline, currentSzn, metric]);

  const activeMetricLabel =
    METRIC_OPTIONS.find((m) => m.value === metric)?.label || 'LEADERBOARD';

  const handleSwitchMode = (nextMode: RaceViewMode) => {
    if (nextMode === viewMode) return;
    setIsPlaying(false);
    setViewMode(nextMode);
    if (nextMode === 'trajectory') {
      // Reveal full arc immediately on entering Trajectory mode for zero-latency inspection
      playheadRef.current = endSzn;
      setPlayheadSeason(endSzn);
      setCurrentSzn(endSzn);
    }
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (viewMode === 'trajectory') {
        if (playheadRef.current >= endSzn - 1e-3) {
          setPlayheadSynced(startSzn);
        }
      } else if (currentSzn >= endSzn) {
        setPlayheadSynced(startSzn);
      }
      setIsPlaying(true);
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    setPlayheadSynced(startSzn);
  };

  const handleToggleClub = (club: string) => {
    setIsCustomClubs(true);
    setSelectedClubs((prev) => {
      if (prev.includes(club)) {
        return prev.filter((c) => c !== club);
      }
      if (prev.length >= MAX_RACE_TRAJECTORY_CLUBS) {
        return [...prev.slice(1), club];
      }
      return [...prev, club];
    });
  };

  const handleSetClubs = (clubs: string[], isCustom: boolean) => {
    setIsCustomClubs(isCustom);
    setSelectedClubs(clubs.slice(0, MAX_RACE_TRAJECTORY_CLUBS));
  };

  const handleExportGif = async () => {
    if (exportingGif) return;
    if (viewMode === 'trajectory' && trajectorySeries.every((s) => s.points.length === 0)) {
      return;
    }
    setIsPlaying(false);
    setExportingGif(true);
    setGifProgress(0);
    try {
      if (viewMode === 'trajectory') {
        await exportRaceTrajectoryGif({
          metric,
          metricLabel: activeMetricLabel,
          yAxis,
          theme,
          startSzn,
          endSzn,
          speedMs,
          series: trajectorySeries,
          clubMeta: state.clubMeta,
          onProgress: setGifProgress,
        });
      } else {
        await exportBarRaceGif(
          timeline,
          metric,
          activeMetricLabel,
          startSzn,
          endSzn,
          speedMs,
          theme,
          setGifProgress,
          state.clubMeta
        );
      }
    } finally {
      setExportingGif(false);
      setGifProgress(0);
    }
  };

  const exportDisabled =
    exportingGif ||
    (viewMode === 'trajectory' && trajectorySeries.every((s) => s.points.length === 0));

  return (
    <div className="space-y-4">
      {/* Controls Panel */}
      <div className={`sw-panel ${isMobile ? 'p-3 space-y-2.5' : 'p-4 space-y-3'}`}>
        <div
          className={
            isMobile
              ? 'flex flex-col gap-2.5'
              : 'flex flex-wrap items-center gap-3'
          }
        >
          {/* Segmented Mode Switch: Bar Race | Trajectory */}
          <div
            className={`${
              isMobile ? 'grid grid-cols-2 w-full' : 'inline-flex items-center shrink-0'
            } p-0.5 rounded-[2px] border`}
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.06)',
              borderColor: 'rgba(255, 255, 255, 0.14)',
            }}
            role="tablist"
            aria-label="Race visualization mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'bars'}
              onClick={() => handleSwitchMode('bars')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0"
              style={
                viewMode === 'bars'
                  ? { backgroundColor: '#ffffff', color: 'var(--sw-on-primary)' }
                  : { color: 'rgba(255, 255, 255, 0.74)' }
              }
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>Bar Race</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'trajectory'}
              onClick={() => handleSwitchMode('trajectory')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0"
              style={
                viewMode === 'trajectory'
                  ? { backgroundColor: '#ffffff', color: 'var(--sw-on-primary)' }
                  : { color: 'rgba(255, 255, 255, 0.74)' }
              }
            >
              <LineChart className="w-3.5 h-3.5 shrink-0" />
              <span>Trajectory</span>
            </button>
          </div>

          <select
            value={metric}
            onChange={(e) => {
              setIsPlaying(false);
              setMetric(e.target.value as RaceMetric);
            }}
            aria-label="Race metric"
            className={
              isMobile
                ? 'sw-input px-2.5 py-2 text-xs font-mono-tech font-bold w-full min-w-0'
                : 'sw-input px-3 py-2 text-xs font-mono-tech font-bold flex-1 min-w-[210px]'
            }
          >
            {METRIC_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div
            className={
              isMobile
                ? 'grid grid-cols-3 gap-2 text-xs font-mono-tech'
                : 'flex items-center gap-2 text-xs font-mono-tech flex-wrap'
            }
          >
            {isMobile ? (
              <>
                <label className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    From
                  </span>
                  <select
                    value={startSzn}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      setIsPlaying(false);
                      setStartSzn(v);
                      if (v > endSzn) setEndSzn(v);
                      if (currentSzn < v) {
                        playheadRef.current = v;
                        setPlayheadSeason(v);
                        setCurrentSzn(v);
                      }
                    }}
                    className="sw-input px-2 py-1.5 text-xs font-mono-tech font-bold w-full min-w-0"
                  >
                    {Array.from({ length: timeline.maxRaceSzn + 1 }, (_, i) => (
                      <option key={i} value={i}>
                        S{i + 1}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    To
                  </span>
                  <select
                    value={endSzn}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      setIsPlaying(false);
                      setEndSzn(v);
                      if (v < startSzn) setStartSzn(v);
                      if (currentSzn > v || viewMode === 'trajectory') {
                        playheadRef.current = v;
                        setPlayheadSeason(v);
                        setCurrentSzn(v);
                      }
                    }}
                    className="sw-input px-2 py-1.5 text-xs font-mono-tech font-bold w-full min-w-0"
                  >
                    {Array.from({ length: timeline.maxRaceSzn + 1 }, (_, i) => (
                      <option key={i} value={i}>
                        S{i + 1}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    Speed
                  </span>
                  <select
                    value={speedMs}
                    onChange={(e) => setSpeedMs(parseInt(e.target.value, 10))}
                    aria-label="Playback speed"
                    className="sw-input px-2 py-1.5 text-xs font-mono-tech font-bold w-full min-w-0"
                  >
                    <option value={1400}>0.5x</option>
                    <option value={900}>1.0x</option>
                    <option value={450}>2.0x</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                <span style={{ color: 'var(--sw-muted)' }}>From:</span>
                <select
                  value={startSzn}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    setIsPlaying(false);
                    setStartSzn(v);
                    if (v > endSzn) setEndSzn(v);
                    if (currentSzn < v) {
                      playheadRef.current = v;
                      setPlayheadSeason(v);
                      setCurrentSzn(v);
                    }
                  }}
                  className="sw-input px-2.5 py-2 text-xs font-mono-tech font-bold"
                >
                  {Array.from({ length: timeline.maxRaceSzn + 1 }, (_, i) => (
                    <option key={i} value={i}>
                      SZN {i + 1}
                    </option>
                  ))}
                </select>

                <span style={{ color: 'var(--sw-muted)' }}>To:</span>
                <select
                  value={endSzn}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    setIsPlaying(false);
                    setEndSzn(v);
                    if (v < startSzn) setStartSzn(v);
                    if (currentSzn > v || viewMode === 'trajectory') {
                      playheadRef.current = v;
                      setPlayheadSeason(v);
                      setCurrentSzn(v);
                    }
                  }}
                  className="sw-input px-2.5 py-2 text-xs font-mono-tech font-bold"
                >
                  {Array.from({ length: timeline.maxRaceSzn + 1 }, (_, i) => (
                    <option key={i} value={i}>
                      SZN {i + 1}
                    </option>
                  ))}
                </select>

                <select
                  value={speedMs}
                  onChange={(e) => setSpeedMs(parseInt(e.target.value, 10))}
                  aria-label="Playback speed"
                  className="sw-input px-2.5 py-2 text-xs font-mono-tech font-bold"
                >
                  <option value={1400}>0.5x</option>
                  <option value={900}>1.0x</option>
                  <option value={450}>2.0x</option>
                </select>
              </>
            )}
          </div>

          <div
            className={
              isMobile
                ? 'grid grid-cols-2 gap-2'
                : 'flex items-center gap-2 ml-auto flex-wrap'
            }
          >
            <button
              type="button"
              onClick={handleTogglePlay}
              className="sw-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="sw-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              disabled={exportDisabled}
              onClick={() => void handleExportGif()}
              className={`sw-btn-confirm inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap disabled:opacity-55 ${
                isMobile ? 'col-span-2' : ''
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              {exportingGif
                ? `Encoding GIF ${gifProgress}%`
                : viewMode === 'trajectory'
                  ? 'Export Trajectory GIF'
                  : 'Export Race GIF'}
            </button>
          </div>
        </div>

        {/* Scrubber Row */}
        <div className="flex items-center gap-2.5 pt-1">
          {!isMobile && (
            <span className="text-xs font-mono-tech font-bold" style={{ color: 'var(--sw-muted)' }}>
              TIMELINE
            </span>
          )}
          <input
            type="range"
            min={startSzn}
            max={Math.max(startSzn, endSzn)}
            value={currentSzn}
            onChange={(e) => {
              setIsPlaying(false);
              setPlayheadSynced(parseInt(e.target.value, 10));
            }}
            aria-label="Season timeline scrubber"
            className="sw-scrubber flex-1"
          />
          <span
            className={`font-display ${
              isMobile ? 'text-lg min-w-[66px]' : 'text-2xl min-w-[96px]'
            } font-bold leading-none text-right tabular-nums sw-text-glow`}
            style={{ color: 'var(--sw-primary)' }}
          >
            SZN {currentSzn + 1}
          </span>
        </div>
      </div>

      {/* Active Visualization Stage: Bar Race OR Trajectory */}
      {viewMode === 'trajectory' ? (
        <RaceTrajectoryStage
          metric={metric}
          metricLabel={activeMetricLabel}
          yAxis={yAxis}
          onChangeYAxis={setYAxis}
          startSzn={startSzn}
          endSzn={endSzn}
          playheadSeason={playheadSeason}
          isPlaying={isPlaying}
          series={trajectorySeries}
          rankedWindowClubs={rankedWindowClubs}
          selectedClubs={selectedClubs}
          onToggleClub={handleToggleClub}
          onSetClubs={handleSetClubs}
          clubMeta={state.clubMeta}
          onInspectClub={onInspectClub}
          onOpenSeasonSummary={onOpenSeasonSummary}
          isMobile={isMobile}
        />
      ) : (
      <div className="sw-panel sw-holo-stage overflow-hidden">
        {/* Elevated Panel Header Bar */}
        <div
          className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b"
          style={{
            backgroundColor: 'var(--sw-surface-elevated)',
            borderColor: 'var(--sw-border)',
          }}
        >
          <div className="text-[11px] font-mono-tech font-bold uppercase tracking-wider text-white">
            Top 10 Rankings · Cumulative Through Season {currentSzn + 1}
          </div>
          <div className="flex items-center gap-3">
            <span
              className="font-display text-sm font-bold uppercase tracking-wider"
              style={{ color: 'var(--sw-muted)' }}
            >
              {activeMetricLabel}
            </span>
            <span
              className="font-display text-sm font-bold px-2.5 py-0.5 rounded-[2px] tabular-nums leading-tight"
              style={{
                backgroundColor: '#ffffff',
                color: 'var(--sw-on-primary)',
              }}
            >
              SZN {currentSzn + 1}
            </span>
          </div>
        </div>

        <div className={isMobile ? 'p-3 space-y-2.5' : 'p-4 sm:p-5 space-y-3'}>
          {isMobile ? (
            <div className="relative overflow-hidden" style={{ height: 486 }}>
              {/* Subtle Season Watermark */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute bottom-1 right-2 font-display font-bold leading-none tabular-nums"
                style={{
                  fontSize: '4rem',
                  color: 'rgba(255, 255, 255, 0.06)',
                }}
              >
                S{currentSzn + 1}
              </div>

              {standings.visible.length === 0 ? (
                <div
                  className="h-full flex items-center justify-center font-mono-tech text-xs text-center px-3"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  No constructors have recorded points for this metric by Season {currentSzn + 1}.
                </div>
              ) : (
                timeline.clubs.map((club) => {
                  const info = standings.rankMap.get(club);
                  const isVisible = Boolean(info);
                  const isLeader = info?.rank === 0;
                  const yOffset = info ? info.rank * 48 + 4 : 520;
                  const pct = info ? Math.max(4, (info.val / standings.maxVal) * 100) : 0;
                  const meta = getClubMeta(club, state.clubMeta);
                  const rankLabel = info
                    ? info.rank + 1 < 10
                      ? `0${info.rank + 1}`
                      : String(info.rank + 1)
                    : '';

                  return (
                    <div
                      key={club}
                      className="absolute left-0 right-0 h-11 flex flex-col justify-center gap-1"
                      style={{
                        transform: `translateY(${yOffset}px)`,
                        opacity: isVisible ? 1 : 0,
                        pointerEvents: isVisible ? 'auto' : 'none',
                        transition: `transform ${Math.round(speedMs * 0.78)}ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease`,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0 font-mono-tech text-xs font-bold uppercase">
                          <span
                            className="w-5 shrink-0 text-left tabular-nums text-[11px]"
                            style={{
                              color:
                                info?.rank === 0
                                  ? '#fbbf24'
                                  : info && info.rank < 3
                                    ? '#ffffff'
                                    : 'rgba(255, 255, 255, 0.56)',
                            }}
                          >
                            {rankLabel}
                          </span>
                          <ClubCrest name={club} clubMeta={state.clubMeta} size={17} />
                          {onInspectClub ? (
                            <button
                              type="button"
                              onClick={() => onInspectClub(club)}
                              className="truncate text-left hover:underline"
                              style={{
                                color: isLeader ? '#ffffff' : 'rgba(255, 255, 255, 0.92)',
                              }}
                            >
                              {club}
                            </button>
                          ) : (
                            <span
                              className="truncate"
                              style={{
                                color: isLeader ? '#ffffff' : 'rgba(255, 255, 255, 0.92)',
                              }}
                            >
                              {club}
                            </span>
                          )}
                        </div>
                        <span
                          className={`leading-none tabular-nums whitespace-nowrap shrink-0 ${
                            metric === 'coefficient'
                              ? 'sw-cash text-sm'
                              : 'font-mono-tech text-xs font-bold sw-text-glow'
                          }`}
                          style={
                            metric === 'coefficient'
                              ? undefined
                              : { color: isLeader ? '#ffffff' : 'rgba(255, 255, 255, 0.94)' }
                          }
                        >
                          {info
                            ? metric === 'coefficient'
                              ? formatMoneyGained(info.val)
                              : formatCoef(info.val)
                            : 0}
                        </span>
                      </div>

                      <div
                        className="w-full h-2.5 rounded-[2px] overflow-hidden"
                        style={{ backgroundColor: 'rgba(255, 255, 255, 0.08)' }}
                      >
                        <div
                          className="h-full rounded-[2px] border"
                          style={{
                            width: `${pct}%`,
                            background: isLeader
                              ? 'linear-gradient(90deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.9) 68%, #ffffff 100%)'
                              : `linear-gradient(90deg, ${meta.secondaryColor}b3, ${meta.primaryColor})`,
                            borderColor: isLeader ? '#ffffff' : meta.primaryColor,
                            transition: `width ${Math.round(speedMs * 0.78)}ms linear`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
          <div className="relative overflow-hidden" style={{ height: 468 }}>
            {/* Vertical hairline axis guides matching website & GIF */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-52 sm:left-[268px] right-4 border-l border-b"
              style={{ borderColor: 'rgba(255, 255, 255, 0.24)' }}
            >
              <div
                className="absolute inset-y-0 left-1/4 border-l"
                style={{ borderColor: 'rgba(255, 255, 255, 0.07)' }}
              />
              <div
                className="absolute inset-y-0 left-2/4 border-l"
                style={{ borderColor: 'rgba(255, 255, 255, 0.07)' }}
              />
              <div
                className="absolute inset-y-0 left-3/4 border-l"
                style={{ borderColor: 'rgba(255, 255, 255, 0.07)' }}
              />
              <div
                className="absolute inset-y-0 right-0 border-l"
                style={{ borderColor: 'rgba(255, 255, 255, 0.07)' }}
              />
            </div>

            {/* Subtle oversized GTA 6 condensed Season watermark */}
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute bottom-1 right-5 font-display font-bold leading-none tabular-nums"
              style={{
                fontSize: 'clamp(4.5rem, 8vw, 6.5rem)',
                color: 'rgba(255, 255, 255, 0.08)',
              }}
            >
              S{currentSzn + 1}
            </div>

            {standings.visible.length === 0 ? (
              <div
                className="h-full flex items-center justify-center font-mono-tech text-xs"
                style={{ color: 'var(--sw-muted)' }}
              >
                No constructors have recorded points for this metric by Season {currentSzn + 1}.
              </div>
            ) : (
              timeline.clubs.map((club) => {
                const info = standings.rankMap.get(club);
                const isVisible = Boolean(info);
                const isLeader = info?.rank === 0;
                const yOffset = info ? info.rank * 45 + 6 : 510;
                const pct = info ? Math.max(2, (info.val / standings.maxVal) * 82) : 0;
                const meta = getClubMeta(club, state.clubMeta);
                const rankLabel = info
                  ? info.rank + 1 < 10
                    ? `0${info.rank + 1}`
                    : String(info.rank + 1)
                  : '';

                return (
                  <div
                    key={club}
                    className="absolute left-0 right-0 h-9 flex items-center pr-4"
                    style={{
                      transform: `translateY(${yOffset}px)`,
                      opacity: isVisible ? 1 : 0,
                      pointerEvents: isVisible ? 'auto' : 'none',
                      transition: `transform ${Math.round(speedMs * 0.78)}ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease`,
                    }}
                  >
                    <div
                      className="w-52 sm:w-[268px] shrink-0 pr-3 flex items-center gap-2 font-mono-tech text-xs font-bold uppercase"
                      title={`${club} · ${meta.planet}`}
                    >
                      <span
                        className="w-6 shrink-0 text-center tabular-nums text-[11px]"
                        style={{
                          color:
                            info?.rank === 0
                              ? '#fbbf24'
                              : info && info.rank < 3
                                ? '#ffffff'
                                : 'rgba(255, 255, 255, 0.56)',
                        }}
                      >
                        {rankLabel}
                      </span>
                      <span
                        className="flex-1 text-right truncate"
                        style={{
                          color: isLeader ? '#ffffff' : 'rgba(255, 255, 255, 0.92)',
                        }}
                      >
                        {club}
                      </span>
                      <ClubCrest name={club} clubMeta={state.clubMeta} size={21} />
                    </div>
                    <div className="flex-1 h-7 relative flex items-center pl-px">
                      <div
                        className="h-full rounded-[2px] border"
                        style={{
                          width: `${pct}%`,
                          background: isLeader
                            ? 'linear-gradient(90deg, rgba(255, 255, 255, 0.24) 0%, rgba(255, 255, 255, 0.86) 68%, #ffffff 100%)'
                            : `linear-gradient(90deg, ${meta.secondaryColor}b3, ${meta.primaryColor})`,
                          borderColor: isLeader ? '#ffffff' : meta.primaryColor,
                          boxShadow: isLeader
                            ? '0 0 14px rgba(255, 255, 255, 0.22)'
                            : 'inset 0 1px 0 rgba(255, 255, 255, 0.16)',
                          transition: `width ${Math.round(speedMs * 0.78)}ms linear`,
                        }}
                      />
                      <span
                        className={`ml-3 leading-none tabular-nums whitespace-nowrap ${
                          metric === 'coefficient'
                            ? 'sw-cash text-xl'
                            : 'font-mono-tech text-base sm:text-lg font-bold sw-text-glow'
                        }`}
                        style={
                          metric === 'coefficient'
                            ? undefined
                            : { color: isLeader ? '#ffffff' : 'rgba(255, 255, 255, 0.94)' }
                        }
                      >
                        {info
                          ? metric === 'coefficient'
                            ? formatMoneyGained(info.val)
                            : formatCoef(info.val)
                          : 0}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          )}

          {/* Matching bottom hairline progress rail */}
          <div
            className="w-full h-1 rounded-[2px] overflow-hidden"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.14)' }}
          >
            <div
              className="h-full rounded-[2px] bg-white"
              style={{
                width: `${
                  endSzn <= startSzn
                    ? 100
                    : Math.max(2, Math.min(100, ((currentSzn - startSzn) / (endSzn - startSzn)) * 100))
                }%`,
                transition: `width ${Math.round(speedMs * 0.65)}ms linear`,
              }}
            />
          </div>
        </div>
      </div>
      )}

      <HoloStagePedestal label="FIA Telemetry Broadcast" />
    </div>
  );
};
