import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Film, Pause, Play, RotateCcw } from 'lucide-react';
import type { AppState, RaceMetric, StarWarsTheme } from '../types';
import { computeRaceTimeline, formatCoef, formatMoneyGained } from '../utils/analytics';
import { getClubMeta } from '../utils/clubIdentity';
import { exportBarRaceGif } from '../utils/imageExport';
import { ClubCrest } from './ClubCrest';
import { HoloStagePedestal } from './StarWarsHud';

interface BarChartRaceViewProps {
  state: AppState;
  theme: StarWarsTheme;
}

const METRIC_OPTIONS: { value: RaceMetric; label: string }[] = [
  { value: 'coefficient', label: 'TOTAL NET WORTH ($)' },
  { value: 'total_trophies', label: 'TOTAL TROPHIES (ALL)' },
  { value: 'ucl_wins', label: 'LEONIDA STATE HEIST TITLES' },
  { value: 'premier_wins', label: 'VICE CITY ELITE TITLES' },
  { value: 'cup_wins', label: 'SPRUNK CUP TITLES' },
  { value: 'promotions', label: 'TOTAL PROMOTIONS' },
  { value: 'relegations', label: 'TOTAL RELEGATIONS' },
  { value: 'runner_ups', label: 'SILVERWARE HEARTBREAKS (2ND PLACES)' },
];

export const BarChartRaceView: React.FC<BarChartRaceViewProps> = ({ state, theme }) => {
  const timeline = useMemo(() => computeRaceTimeline(state), [state]);
  const [metric, setMetric] = useState<RaceMetric>('coefficient');
  const [startSzn, setStartSzn] = useState(0);
  const [endSzn, setEndSzn] = useState(timeline.maxRaceSzn);
  const [currentSzn, setCurrentSzn] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(900);
  const [exportingGif, setExportingGif] = useState(false);
  const [gifProgress, setGifProgress] = useState(0);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setEndSzn(timeline.maxRaceSzn);
    setStartSzn((prev) => Math.min(prev, timeline.maxRaceSzn));
    setCurrentSzn((prev) => Math.min(prev, timeline.maxRaceSzn));
  }, [timeline.maxRaceSzn]);

  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = null;
      return;
    }

    timerRef.current = window.setInterval(() => {
      setCurrentSzn((prev) => {
        if (prev >= endSzn) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [isPlaying, endSzn, speedMs]);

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

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (currentSzn >= endSzn) setCurrentSzn(startSzn);
      setIsPlaying(true);
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentSzn(startSzn);
  };

  const handleExportRaceGif = async () => {
    if (exportingGif) return;
    setIsPlaying(false);
    setExportingGif(true);
    setGifProgress(0);
    try {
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
    } finally {
      setExportingGif(false);
      setGifProgress(0);
    }
  };

  return (
    <div className="space-y-4">
      {/* Controls Panel */}
      <div className="sw-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={metric}
            onChange={(e) => {
              setIsPlaying(false);
              setMetric(e.target.value as RaceMetric);
            }}
            aria-label="Race metric"
            className="sw-input px-3 py-2 text-xs font-mono-tech font-bold flex-1 min-w-[220px]"
          >
            {METRIC_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 text-xs font-mono-tech flex-wrap">
            <span style={{ color: 'var(--sw-muted)' }}>From:</span>
            <select
              value={startSzn}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                setStartSzn(v);
                if (v > endSzn) setEndSzn(v);
                if (currentSzn < v) setCurrentSzn(v);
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
                setEndSzn(v);
                if (v < startSzn) setStartSzn(v);
                if (currentSzn > v) setCurrentSzn(v);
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
          </div>

          <div className="flex items-center gap-2 ml-auto flex-wrap">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="sw-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="sw-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              disabled={exportingGif}
              onClick={() => void handleExportRaceGif()}
              className="sw-btn-confirm inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap disabled:opacity-55"
            >
              <Film className="w-3.5 h-3.5" />
              {exportingGif ? `Encoding GIF ${gifProgress}%` : 'Export Race GIF'}
            </button>
          </div>
        </div>

        {/* Scrubber Row */}
        <div className="flex items-center gap-3 pt-1">
          <span className="text-xs font-mono-tech font-bold" style={{ color: 'var(--sw-muted)' }}>
            TIMELINE
          </span>
          <input
            type="range"
            min={startSzn}
            max={Math.max(startSzn, endSzn)}
            value={currentSzn}
            onChange={(e) => {
              setIsPlaying(false);
              setCurrentSzn(parseInt(e.target.value, 10));
            }}
            aria-label="Season timeline scrubber"
            className="sw-scrubber flex-1"
          />
          <span
            className="font-display text-2xl font-bold leading-none min-w-[96px] text-right tabular-nums sw-text-glow"
            style={{ color: 'var(--sw-primary)' }}
          >
            SZN {currentSzn + 1}
          </span>
        </div>
      </div>

      {/* Animated Race Stage — 1:1 Parity with Website & Exported GIF */}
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

        <div className="p-4 sm:p-5 space-y-3">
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
                No clubs have recorded points for this metric by Season {currentSzn + 1}.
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

      <HoloStagePedestal label="Ocean Beach, Vice City" />
    </div>
  );
};
