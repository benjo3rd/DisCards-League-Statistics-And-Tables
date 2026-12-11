import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
  X,
} from 'lucide-react';
import type { AppState } from '../types';
import {
  formatMoneyGained,
  formatOrdinal,
  type AllTimeDivisionScope,
  type SeasonFinishPoint,
} from '../utils/analytics';
import {
  computeCupVsLeagueDna,
  computeDominanceScatter,
  computeFinishHeatmap,
  type ClubDnaArchetype,
  type CupLeagueDnaPoint,
  type DominanceScatterPoint,
  type HeatmapSortKey,
} from '../utils/h2hAnalytics';
import { ClubCrest } from './ClubCrest';

interface GraphPanelProps {
  state: AppState;
  isMobile?: boolean;
  onInspectClub: (clubName: string) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
}

function useStageWidth(isMobile: boolean, active: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(isMobile ? 340 : 860);

  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const w = Math.floor(el.clientWidth);
      if (w > 180) setWidth(w);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, [active]);

  return { ref, width };
}

// ============================================================================
// 1. DOMINANCE SCATTER (PPG vs GD/Match, Bubble Size = Major Trophies)
// ============================================================================

export const DominanceScatterPanel: React.FC<GraphPanelProps> = ({
  state,
  isMobile = false,
  onInspectClub,
}) => {
  const [division, setDivision] = useState<AllTimeDivisionScope>('premier');
  const [minSeasons, setMinSeasons] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedClub, setFocusedClub] = useState<string | null>(null);

  const data = useMemo(
    () => computeDominanceScatter(state, division, minSeasons),
    [state, division, minSeasons]
  );

  const q = searchQuery.trim().toUpperCase();

  const { ref: stageRef, width: stageWidth } = useStageWidth(
    isMobile,
    data.points.length > 0
  );

  // 1:1 CSS pixel SVG plot geometry (prevents stretched/shrunken text across screen widths)
  const W = stageWidth;
  const H = isMobile ? 310 : 410;
  const padL = isMobile ? 48 : 64;
  const padR = isMobile ? 16 : 28;
  const padT = 26;
  const padB = isMobile ? 42 : 46;
  const plotW = Math.max(160, W - padL - padR);
  const plotH = H - padT - padB;

  const { minX, maxX, minY, maxY, xTicks, yTicks } = useMemo(() => {
    if (data.points.length === 0) {
      return {
        minX: 0,
        maxX: 3,
        minY: -2,
        maxY: 2,
        xTicks: [0, 0.75, 1.5, 2.25, 3],
        yTicks: [-2, -1, 0, 1, 2],
      };
    }
    const ppgs = data.points.map((p) => p.ppg);
    const gds = data.points.map((p) => p.gdPerMatch);
    const rawMinX = Math.min(...ppgs);
    const rawMaxX = Math.max(...ppgs);
    const rawMinY = Math.min(...gds, 0);
    const rawMaxY = Math.max(...gds, 0);

    const spanX = Math.max(0.4, rawMaxX - rawMinX);
    const spanY = Math.max(0.8, rawMaxY - rawMinY);

    const loX = Math.max(0, Math.floor((rawMinX - spanX * 0.14) * 10) / 10);
    const hiX = Math.min(3.15, Math.ceil((rawMaxX + spanX * 0.14) * 10) / 10);
    const loY = Math.floor((rawMinY - spanY * 0.16) * 4) / 4;
    const hiY = Math.ceil((rawMaxY + spanY * 0.16) * 4) / 4;

    const xt: number[] = [];
    for (let i = 0; i <= 4; i++) {
      xt.push(loX + ((hiX - loX) * i) / 4);
    }
    const yt: number[] = [];
    for (let i = 0; i <= 4; i++) {
      yt.push(loY + ((hiY - loY) * i) / 4);
    }
    return { minX: loX, maxX: hiX, minY: loY, maxY: hiY, xTicks: xt, yTicks: yt };
  }, [data.points]);

  const toX = (val: number) =>
    padL + ((val - minX) / Math.max(0.001, maxX - minX)) * plotW;
  const toY = (val: number) =>
    padT + plotH - ((val - minY) / Math.max(0.001, maxY - minY)) * plotH;

  const avgX = toX(data.avgPpg);
  const avgY = toY(data.avgGdPerMatch);

  // Label top 7 clubs by PPG or trophies plus any searched/focused club
  const autoLabeledSet = useMemo(() => {
    const set = new Set<string>();
    const byTrophy = [...data.points]
      .sort((a, b) => b.majorTrophies - a.majorTrophies || b.ppg - a.ppg)
      .slice(0, 5);
    const byPpg = [...data.points]
      .sort((a, b) => b.ppg - a.ppg)
      .slice(0, 4);
    for (const p of [...byTrophy, ...byPpg]) set.add(p.club);
    return set;
  }, [data.points]);

  const activePoint: DominanceScatterPoint | null = useMemo(() => {
    if (focusedClub) {
      const found = data.points.find((p) => p.club === focusedClub);
      if (found) return found;
    }
    if (q) {
      const found = data.points.find((p) => p.club.toUpperCase().includes(q));
      if (found) return found;
    }
    return (
      [...data.points].sort(
        (a, b) => b.majorTrophies - a.majorTrophies || b.ppg - a.ppg
      )[0] ?? null
    );
  }, [data.points, focusedClub, q]);

  const getRadius = (trophies: number) => {
    if (trophies <= 0) return 6.5;
    const ratio = Math.sqrt(trophies / Math.max(1, data.maxTrophies));
    return 8 + ratio * 15;
  };

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="sw-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
            role="group"
            aria-label="Division scope"
          >
            {(
              [
                { id: 'premier', label: 'Vice City Elite' },
                { id: 'championship', label: 'Port Gellhorn' },
                { id: 'combined', label: 'Combined' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDivision(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
                  division === opt.id
                    ? 'bg-white text-[var(--sw-on-primary)]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
            role="group"
            aria-label="Minimum seasons"
          >
            {[1, 2, 3, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setMinSeasons(n)}
                className={`px-2.5 py-1.5 text-xs font-mono-tech font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
                  minSeasons === n
                    ? 'bg-white text-[var(--sw-on-primary)]'
                    : 'text-white/75 hover:text-white'
                }`}
                title={`Show clubs with at least ${n} logged season${n === 1 ? '' : 's'}`}
              >
                {n}+ SZN
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full sm:w-56">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--sw-muted)' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Highlight club..."
            className="sw-input w-full pl-8 pr-7 py-1.5 text-xs font-mono-tech"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-white/60 hover:text-white"
              aria-label="Clear club highlight"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {data.points.length === 0 ? (
        <div className="sw-panel p-10 text-center space-y-2">
          <p className="font-display text-lg uppercase text-white">
            No Full-Table Scoring Data Matches Filter
          </p>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--sw-muted)' }}>
            {data.totalEligibleBeforeFilter > 0
              ? 'Lower the minimum seasons filter to view clubs with fewer logged campaigns.'
              : 'Log full league tables with goal difference data to plot the Dominance Scatter.'}
          </p>
        </div>
      ) : (
        <div className="sw-panel p-4 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="font-display text-lg uppercase text-white tracking-wide">
                Dominance Scatter · Points Per Game vs Goal Difference
              </h3>
              <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                Bubble size scales with major silverware · Dashed crosshairs mark division average (
                {data.avgPpg.toFixed(2)} PPG · {data.avgGdPerMatch >= 0 ? '+' : ''}
                {data.avgGdPerMatch.toFixed(2)} GD/G) · {data.points.length} clubs plotted
              </p>
            </div>
            <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
              {isMobile ? 'Tap a bubble to inspect' : 'Hover to inspect · Click to open Dossier'}
            </span>
          </div>

          <div ref={stageRef} className="w-full overflow-hidden">
            <svg
              width={W}
              height={H}
              viewBox={`0 0 ${W} ${H}`}
              className="block w-full h-auto select-none"
              role="img"
              aria-label="Dominance scatter plot of points per game versus goal difference per match"
            >
              {/* Subtle grid */}
              {xTicks.map((t, i) => {
                const x = toX(t);
                return (
                  <g key={`xt-${i}`}>
                    <line
                      x1={x}
                      y1={padT}
                      x2={x}
                      y2={padT + plotH}
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth={1}
                    />
                    <text
                      x={x}
                      y={padT + plotH + 18}
                      textAnchor="middle"
                      fill="rgba(255,255,255,0.68)"
                      fontSize={11}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {t.toFixed(2)}
                    </text>
                  </g>
                );
              })}
              {yTicks.map((t, i) => {
                const y = toY(t);
                return (
                  <g key={`yt-${i}`}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={padL + plotW}
                      y2={y}
                      stroke={Math.abs(t) < 0.001 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)'}
                      strokeWidth={1}
                    />
                    <text
                      x={padL - 10}
                      y={y + 4}
                      textAnchor="end"
                      fill="rgba(255,255,255,0.68)"
                      fontSize={11}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {t > 0 ? `+${t.toFixed(2)}` : t.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {/* Quadrant corner labels */}
              <text
                x={padL + plotW - 6}
                y={padT + 14}
                textAnchor="end"
                fill="rgba(94, 242, 179, 0.58)"
                fontSize={isMobile ? 9 : 10}
                fontWeight={700}
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.06em"
              >
                {isMobile ? 'DOMINANT' : 'DOMINANT POWERHOUSES'}
              </text>
              <text
                x={padL + 6}
                y={padT + 14}
                textAnchor="start"
                fill="rgba(255, 255, 255, 0.42)"
                fontSize={isMobile ? 9 : 10}
                fontWeight={700}
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.06em"
              >
                {isMobile ? 'UNDERACHIEVING' : 'HIGH-SCORING UNDERACHIEVERS'}
              </text>
              <text
                x={padL + plotW - 6}
                y={padT + plotH - 8}
                textAnchor="end"
                fill="rgba(251, 191, 36, 0.54)"
                fontSize={isMobile ? 9 : 10}
                fontWeight={700}
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.06em"
              >
                CLINICAL GRINDERS
              </text>
              <text
                x={padL + 6}
                y={padT + plotH - 8}
                textAnchor="start"
                fill="rgba(255, 107, 139, 0.52)"
                fontSize={isMobile ? 9 : 10}
                fontWeight={700}
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.06em"
              >
                {isMobile ? 'REBUILDING' : 'REBUILDING / STRUGGLING'}
              </text>

              {/* Average Crosshairs */}
              <line
                x1={avgX}
                y1={padT}
                x2={avgX}
                y2={padT + plotH}
                stroke="rgba(255,255,255,0.34)"
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <line
                x1={padL}
                y1={avgY}
                x2={padL + plotW}
                y2={avgY}
                stroke="rgba(255,255,255,0.34)"
                strokeDasharray="4 4"
                strokeWidth={1}
              />

              {/* Axis titles */}
              <text
                x={padL + plotW / 2}
                y={H - 6}
                textAnchor="middle"
                fill="rgba(255,255,255,0.68)"
                fontSize={10}
                fontWeight={600}
                fontFamily="JetBrains Mono, monospace"
              >
                POINTS PER GAME (PPG)
              </text>
              <text
                x={14}
                y={padT + plotH / 2}
                textAnchor="middle"
                fill="rgba(255,255,255,0.68)"
                fontSize={10}
                fontWeight={600}
                fontFamily="JetBrains Mono, monospace"
                transform={`rotate(-90 14 ${padT + plotH / 2})`}
              >
                GD / MATCH
              </text>

              {/* Bubbles sorted largest first so small ones stay clickable on top */}
              {[...data.points]
                .sort((a, b) => b.majorTrophies - a.majorTrophies)
                .map((pt) => {
                  const cx = toX(pt.ppg);
                  const cy = toY(pt.gdPerMatch);
                  const r = getRadius(pt.majorTrophies);
                  const isFocused = activePoint?.club === pt.club;
                  const matchesSearch = !q || pt.club.toUpperCase().includes(q);
                  const opacity = !matchesSearch ? 0.16 : isFocused ? 0.96 : 0.72;
                  const showLabel =
                    isFocused || (q && matchesSearch) || (!q && autoLabeledSet.has(pt.club));

                  return (
                    <g
                      key={pt.club}
                      className="cursor-pointer"
                      onMouseEnter={() => setFocusedClub(pt.club)}
                      onClick={() => {
                        if (isMobile && focusedClub !== pt.club) {
                          setFocusedClub(pt.club);
                        } else {
                          onInspectClub(pt.club);
                        }
                      }}
                    >
                      {isFocused && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r + 5}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth={1.5}
                          strokeDasharray="3 2"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill={pt.color}
                        fillOpacity={opacity * 0.78}
                        stroke={isFocused ? '#ffffff' : pt.color}
                        strokeWidth={isFocused ? 2 : 1.2}
                      />
                      {showLabel && (
                        <text
                          x={cx}
                          y={cy - r - 6}
                          textAnchor="middle"
                          fill={isFocused ? '#ffffff' : 'rgba(255,255,255,0.92)'}
                          fontSize={isFocused ? 11 : 10}
                          fontWeight={isFocused ? 700 : 600}
                          fontFamily="JetBrains Mono, monospace"
                          paintOrder="stroke"
                          stroke="rgba(18, 6, 28, 0.85)"
                          strokeWidth={3}
                          strokeLinejoin="round"
                          style={{ pointerEvents: 'none' }}
                        >
                          {pt.club.length > 16 ? `${pt.club.slice(0, 14)}…` : pt.club}
                        </text>
                      )}
                    </g>
                  );
                })}
            </svg>
          </div>

          {/* Live Inspected Club Strip */}
          {activePoint && (
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ClubCrest name={activePoint.club} clubMeta={state.clubMeta} size={34} />
                <div className="min-w-0">
                  <div className="font-display text-base uppercase text-white truncate">
                    {activePoint.club}
                  </div>
                  <div className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                    {activePoint.seasons} SZN · {activePoint.w}W-{activePoint.d}D-{activePoint.l}L ·{' '}
                    {activePoint.winRate.toFixed(1)}% Win · {formatMoneyGained(activePoint.netWorth)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 font-mono-tech text-xs tabular-nums">
                <div>
                  <span style={{ color: 'var(--sw-muted)' }}>PPG </span>
                  <span className="font-bold text-white">{activePoint.ppg.toFixed(2)}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--sw-muted)' }}>GD/G </span>
                  <span
                    className="font-bold"
                    style={{
                      color: activePoint.gdPerMatch >= 0 ? 'var(--sw-promo)' : 'var(--sw-danger)',
                    }}
                  >
                    {activePoint.gdPerMatch >= 0 ? '+' : ''}
                    {activePoint.gdPerMatch.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span style={{ color: 'var(--sw-muted)' }}>Major Trophies </span>
                  <span className="font-bold text-[#fbbf24]">{activePoint.majorTrophies}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectClub(activePoint.club)}
                  className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
                >
                  Dossier
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. SEASON FINISH HEATMAP (Club × Season Rank Grid)
// ============================================================================

function getHeatmapCellStyle(cell: SeasonFinishPoint | undefined): {
  bg: string;
  text: string;
  label: string;
  border: string;
} {
  if (!cell) {
    return {
      bg: 'rgba(255,255,255,0.025)',
      text: 'rgba(255,255,255,0.22)',
      label: '·',
      border: 'rgba(255,255,255,0.05)',
    };
  }
  if (cell.tier === 'premier') {
    if (cell.pos === 1 || cell.isChampion) {
      return {
        bg: 'rgba(251, 191, 36, 0.28)',
        text: '#fde68a',
        label: '1',
        border: 'rgba(251, 191, 36, 0.55)',
      };
    }
    if (cell.pos <= 3) {
      return {
        bg: 'rgba(94, 242, 179, 0.22)',
        text: '#a7f3d0',
        label: `${cell.pos}`,
        border: 'rgba(94, 242, 179, 0.42)',
      };
    }
    if (cell.isRelegated) {
      return {
        bg: 'rgba(255, 107, 139, 0.24)',
        text: '#fecdd3',
        label: `${cell.pos}`,
        border: 'rgba(255, 107, 139, 0.48)',
      };
    }
    return {
      bg: 'rgba(255, 255, 255, 0.11)',
      text: '#ffffff',
      label: `${cell.pos}`,
      border: 'rgba(255, 255, 255, 0.18)',
    };
  }

  // Port Gellhorn Regional (Tier 2)
  if (cell.pos === 1 || cell.isChampion) {
    return {
      bg: 'rgba(192, 132, 252, 0.26)',
      text: '#f3e8ff',
      label: 'G1',
      border: 'rgba(192, 132, 252, 0.5)',
    };
  }
  if (cell.isPromoted || cell.pos <= 3) {
    return {
      bg: 'rgba(56, 189, 248, 0.18)',
      text: '#bae6fd',
      label: `G${cell.pos}`,
      border: 'rgba(56, 189, 248, 0.38)',
    };
  }
  return {
    bg: 'rgba(255, 255, 255, 0.05)',
    text: 'rgba(255, 255, 255, 0.56)',
    label: `G${cell.pos}`,
    border: 'rgba(255, 255, 255, 0.1)',
  };
}

export const SeasonFinishHeatmapPanel: React.FC<GraphPanelProps> = ({
  state,
  isMobile = false,
  onInspectClub,
  onOpenSeasonSummary,
}) => {
  const [sortBy, setSortBy] = useState<HeatmapSortKey>('pts');
  const [searchQuery, setSearchQuery] = useState('');
  const [rowLimit, setRowLimit] = useState<number>(16);
  const [mobilePage, setMobilePage] = useState<number | null>(null);
  const [selectedCell, setSelectedCell] = useState<{
    club: string;
    seasonIndex: number;
    finish: SeasonFinishPoint;
  } | null>(null);

  const data = useMemo(() => computeFinishHeatmap(state, sortBy), [state, sortBy]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    const list = q ? data.rows.filter((r) => r.club.toUpperCase().includes(q)) : data.rows;
    return rowLimit === 0 ? list : list.slice(0, rowLimit);
  }, [data.rows, searchQuery, rowLimit]);

  // On mobile, paginate seasons in clean 5-season windows so there is zero horizontal scrolling
  const MOBILE_WINDOW = 5;
  const totalMobilePages = Math.max(1, Math.ceil(data.seasons.length / MOBILE_WINDOW));
  const activeMobilePage =
    mobilePage === null
      ? totalMobilePages - 1
      : Math.max(0, Math.min(totalMobilePages - 1, mobilePage));

  const visibleSeasons = useMemo(() => {
    if (!isMobile) return data.seasons;
    const start = activeMobilePage * MOBILE_WINDOW;
    return data.seasons.slice(start, start + MOBILE_WINDOW);
  }, [data.seasons, isMobile, activeMobilePage]);

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="sw-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex flex-wrap items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
            role="group"
            aria-label="Sort heatmap rows"
          >
            {(
              [
                { id: 'pts', label: 'All-Time Pts' },
                { id: 'titles', label: 'Titles' },
                { id: 'recent', label: 'Recent Form' },
                { id: 'seasons', label: 'Elite Longevity' },
                { id: 'alpha', label: 'A–Z' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
                  sortBy === opt.id
                    ? 'bg-white text-[var(--sw-on-primary)]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
            role="group"
            aria-label="Club count"
          >
            {[16, 24, 0].map((lim) => (
              <button
                key={lim}
                type="button"
                onClick={() => setRowLimit(lim)}
                className={`px-2.5 py-1.5 text-xs font-mono-tech font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
                  rowLimit === lim
                    ? 'bg-white text-[var(--sw-on-primary)]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {lim === 0 ? `All (${data.rows.length})` : `Top ${lim}`}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full sm:w-56">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--sw-muted)' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter clubs..."
            className="sw-input w-full pl-8 pr-7 py-1.5 text-xs font-mono-tech"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-white/60 hover:text-white"
              aria-label="Clear filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {data.rows.length === 0 || data.seasons.length === 0 ? (
        <div className="sw-panel p-10 text-center space-y-2">
          <p className="font-display text-lg uppercase text-white">No Logged Season Finishes Yet</p>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--sw-muted)' }}>
            Log Vice City Elite or Port Gellhorn Regional league seasons to populate the Finish Heatmap.
          </p>
        </div>
      ) : (
        <div className="sw-panel p-4 space-y-3">
          {/* Header & Unboxed Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg uppercase text-white tracking-wide">
                Season Finish Heatmap
              </h3>
              <div
                className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tech"
                style={{ color: 'var(--sw-muted)' }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 inline-block border border-[#fbbf24]/60 bg-[#fbbf24]/30" />
                  Elite 1st
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 inline-block border border-[#5ef2b3]/50 bg-[#5ef2b3]/25" />
                  Top 3
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 inline-block border border-white/20 bg-white/10" />
                  Elite Mid
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 inline-block border border-[#ff6b8b]/50 bg-[#ff6b8b]/25" />
                  Relegated
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 inline-block border border-[#38bdf8]/40 bg-[#38bdf8]/20" />
                  Gellhorn Promo (G#)
                </span>
              </div>
            </div>

            {isMobile && totalMobilePages > 1 && (
              <div className="flex items-center gap-1.5 font-mono-tech text-xs">
                <button
                  type="button"
                  disabled={activeMobilePage === 0}
                  onClick={() => setMobilePage(Math.max(0, activeMobilePage - 1))}
                  className="sw-btn p-1.5 disabled:opacity-35"
                  aria-label="Previous season window"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 tabular-nums text-white">
                  S{(visibleSeasons[0] ?? 0) + 1}–S
                  {(visibleSeasons[visibleSeasons.length - 1] ?? 0) + 1}
                </span>
                <button
                  type="button"
                  disabled={activeMobilePage >= totalMobilePages - 1}
                  onClick={() =>
                    setMobilePage(Math.min(totalMobilePages - 1, activeMobilePage + 1))
                  }
                  className="sw-btn p-1.5 disabled:opacity-35"
                  aria-label="Next season window"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Heatmap Grid */}
          <div className={isMobile ? 'w-full' : 'overflow-x-auto'}>
            <table className="w-full border-collapse tabular-nums font-mono-tech text-[11px]">
              <thead>
                <tr className="border-b border-white/15">
                  <th
                    className={`py-2 pr-3 text-left text-[10px] uppercase tracking-wider font-semibold ${
                      isMobile ? 'w-[42%]' : 'sticky left-0 z-10 min-w-[175px]'
                    }`}
                    style={{
                      color: 'var(--sw-muted)',
                      backgroundColor: isMobile ? undefined : 'var(--sw-surface-solid)',
                    }}
                  >
                    Club
                  </th>
                  {visibleSeasons.map((sIdx) => (
                    <th key={sIdx} className="py-2 px-0.5 text-center">
                      <button
                        type="button"
                        onClick={() => onOpenSeasonSummary(sIdx)}
                        className="text-[10px] font-semibold text-white/70 hover:text-white hover:underline px-1"
                        title={`Open Season ${sIdx + 1} Summary`}
                      >
                        S{sIdx + 1}
                      </button>
                    </th>
                  ))}
                  {!isMobile && (
                    <th
                      className="py-2 pl-3 text-right text-[10px] uppercase tracking-wider font-semibold"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      PTS
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr
                    key={row.club}
                    className="border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.03]"
                  >
                    <td
                      className={`py-1.5 pr-2 text-left ${
                        isMobile ? 'max-w-[140px]' : 'sticky left-0 z-10'
                      }`}
                      style={{
                        backgroundColor: isMobile ? undefined : 'var(--sw-surface-solid)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onInspectClub(row.club)}
                        className="flex items-center gap-2 text-left group w-full min-w-0"
                      >
                        <ClubCrest name={row.club} clubMeta={state.clubMeta} size={18} />
                        <span className="font-mono-tech text-xs font-bold uppercase text-white group-hover:underline truncate">
                          {row.club}
                        </span>
                      </button>
                    </td>

                    {visibleSeasons.map((sIdx) => {
                      const cell = row.cells[sIdx];
                      const st = getHeatmapCellStyle(cell);
                      const isSel =
                        selectedCell?.club === row.club && selectedCell?.seasonIndex === sIdx;

                      return (
                        <td key={sIdx} className="p-0.5 text-center">
                          {cell ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (isMobile) {
                                  setSelectedCell({ club: row.club, seasonIndex: sIdx, finish: cell });
                                } else {
                                  setSelectedCell({ club: row.club, seasonIndex: sIdx, finish: cell });
                                }
                              }}
                              className={`w-full ${
                                isMobile ? 'h-7 text-[10px]' : 'min-w-[30px] h-7 text-[11px]'
                              } font-bold transition-transform hover:scale-[1.06]`}
                              style={{
                                backgroundColor: st.bg,
                                color: st.text,
                                border: isSel ? '1.5px solid #ffffff' : `1px solid ${st.border}`,
                              }}
                              title={`${row.club} · S${sIdx + 1} (${
                                cell.tier === 'premier' ? 'Vice City Elite' : 'Port Gellhorn'
                              }): ${formatOrdinal(cell.pos)}${
                                cell.pts > 0 ? ` · ${cell.pts} pts` : ''
                              }`}
                            >
                              {st.label}
                            </button>
                          ) : (
                            <div
                              className={`w-full ${
                                isMobile ? 'h-7' : 'min-w-[30px] h-7'
                              } flex items-center justify-center`}
                              style={{
                                backgroundColor: st.bg,
                                color: st.text,
                                border: `1px solid ${st.border}`,
                              }}
                            >
                              ·
                            </div>
                          )}
                        </td>
                      );
                    })}

                    {!isMobile && (
                      <td className="py-1.5 pl-3 text-right font-bold text-white/90">
                        {row.totalPts}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Selected Cell Detail Strip */}
          {selectedCell && (
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ClubCrest name={selectedCell.club} clubMeta={state.clubMeta} size={26} />
                <div className="font-mono-tech text-xs min-w-0">
                  <span className="font-bold text-white uppercase">{selectedCell.club}</span>
                  <span style={{ color: 'var(--sw-muted)' }}>
                    {' · '}Season {selectedCell.seasonIndex + 1} (
                    {selectedCell.finish.tier === 'premier'
                      ? 'Vice City Elite'
                      : 'Port Gellhorn Regional'}
                    ) ·{' '}
                  </span>
                  <span className="font-mono-tech font-bold text-white">
                    {formatOrdinal(selectedCell.finish.pos)}
                    {selectedCell.finish.pts > 0 ? ` · ${selectedCell.finish.pts} pts` : ''}
                    {selectedCell.finish.gd !== null
                      ? ` · ${selectedCell.finish.gd >= 0 ? '+' : ''}${selectedCell.finish.gd} GD`
                      : ''}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenSeasonSummary(selectedCell.seasonIndex)}
                  className="sw-btn px-2.5 py-1 text-xs whitespace-nowrap"
                >
                  Open S{selectedCell.seasonIndex + 1} Summary
                </button>
                <button
                  type="button"
                  onClick={() => onInspectClub(selectedCell.club)}
                  className="sw-btn px-2.5 py-1 text-xs whitespace-nowrap"
                >
                  Club Dossier
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. CUP vs. LEAGUE DNA QUADRANT
// ============================================================================

const ARCHETYPE_OPTIONS: {
  id: 'all' | ClubDnaArchetype;
  label: string;
  shortDesc: string;
  accent: string;
}[] = [
  {
    id: 'Dual-Threat Dynasty',
    label: 'Dual-Threat',
    shortDesc: 'Elite league pace + deep knockout silverware',
    accent: '#fbbf24',
  },
  {
    id: 'Cup Specialist',
    label: 'Cup Specialists',
    shortDesc: 'Overperform in Heist & Sprunk knockouts',
    accent: '#5ef2b3',
  },
  {
    id: 'League Grinder',
    label: 'League Grinders',
    shortDesc: 'Consistent league points, quieter in cups',
    accent: '#7dd3fc',
  },
  {
    id: 'Rising Challenger',
    label: 'Challengers',
    shortDesc: 'Building footing across tiers & knockouts',
    accent: '#f0abfc',
  },
];

export const CupVsLeagueDnaPanel: React.FC<GraphPanelProps> = ({
  state,
  isMobile = false,
  onInspectClub,
}) => {
  const [archetypeFilter, setArchetypeFilter] = useState<'all' | ClubDnaArchetype>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedClub, setFocusedClub] = useState<string | null>(null);

  const data = useMemo(() => computeCupVsLeagueDna(state), [state]);
  const q = searchQuery.trim().toUpperCase();

  const countsByArchetype = useMemo(() => {
    const map: Record<ClubDnaArchetype, number> = {
      'Dual-Threat Dynasty': 0,
      'Cup Specialist': 0,
      'League Grinder': 0,
      'Rising Challenger': 0,
    };
    for (const p of data.points) map[p.archetype] += 1;
    return map;
  }, [data.points]);

  const { ref: stageRef, width: stageWidth } = useStageWidth(
    isMobile,
    data.points.length > 0
  );

  const W = stageWidth;
  const H = isMobile ? 310 : 410;
  const padL = isMobile ? 44 : 56;
  const padR = isMobile ? 16 : 28;
  const padT = 26;
  const padB = isMobile ? 42 : 46;
  const plotW = Math.max(160, W - padL - padR);
  const plotH = H - padT - padB;

  const toX = (val: number) => padL + (val / 100) * plotW;
  const toY = (val: number) => padT + plotH - (val / 100) * plotH;

  const midX = toX(data.midLeague);
  const midY = toY(data.midCup);

  const maxMajor = Math.max(1, ...data.points.map((p) => p.totalMajorTrophies));
  const getRadius = (major: number) =>
    major <= 0 ? 6.5 : 8 + Math.sqrt(major / maxMajor) * 14;

  const autoLabeled = useMemo(() => {
    const set = new Set<string>();
    const topCombined = [...data.points]
      .sort((a, b) => b.leagueIndex + b.cupIndex - (a.leagueIndex + a.cupIndex))
      .slice(0, 6);
    const topCupSpec = data.points
      .filter((p) => p.archetype === 'Cup Specialist')
      .sort((a, b) => b.cupIndex - a.cupIndex)
      .slice(0, 2);
    for (const p of [...topCombined, ...topCupSpec]) set.add(p.club);
    return set;
  }, [data.points]);

  const activePoint: CupLeagueDnaPoint | null = useMemo(() => {
    if (focusedClub) {
      const f = data.points.find((p) => p.club === focusedClub);
      if (f) return f;
    }
    if (q) {
      const f = data.points.find((p) => p.club.toUpperCase().includes(q));
      if (f) return f;
    }
    const pool =
      archetypeFilter === 'all'
        ? data.points
        : data.points.filter((p) => p.archetype === archetypeFilter);
    return (
      [...pool].sort((a, b) => b.leagueIndex + b.cupIndex - (a.leagueIndex + a.cupIndex))[0] ??
      null
    );
  }, [data.points, focusedClub, q, archetypeFilter]);

  return (
    <div className="space-y-4">
      {/* Archetype Interactive Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {ARCHETYPE_OPTIONS.map((opt) => {
          const isActive = archetypeFilter === opt.id;
          const count = countsByArchetype[opt.id as ClubDnaArchetype];
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                setArchetypeFilter((prev) => (prev === opt.id ? 'all' : opt.id))
              }
              className={`sw-panel p-3.5 text-left transition-colors hover:bg-[var(--sw-surface-hover)] ${
                isActive ? 'ring-1 ring-white/60 bg-white/[0.08]' : ''
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-sm uppercase tracking-wide" style={{ color: opt.accent }}>
                  {opt.label}
                </span>
                <span className="font-mono-tech text-sm font-bold text-white tabular-nums">
                  {count}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug" style={{ color: 'var(--sw-muted)' }}>
                {opt.shortDesc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Plot Panel */}
      {data.points.length === 0 ? (
        <div className="sw-panel p-10 text-center space-y-2">
          <p className="font-display text-lg uppercase text-white">No League &amp; Cup DNA Data Yet</p>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--sw-muted)' }}>
            Log league tables and cup finals/brackets to compare club knockout pedigree against league dominance.
          </p>
        </div>
      ) : (
        <div className="sw-panel p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg uppercase text-white tracking-wide">
                Cup Knockout Pedigree vs League Strength DNA
              </h3>
              <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                Separates knockout kings from 38-game league grinders · Crosshairs mark archive median
              </p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {archetypeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setArchetypeFilter('all')}
                  className="sw-btn px-2.5 py-1.5 text-xs whitespace-nowrap"
                >
                  Show All
                </button>
              )}
              <div className="relative flex-1 sm:w-52">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--sw-muted)' }}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Highlight club..."
                  className="sw-input w-full pl-8 pr-7 py-1.5 text-xs font-mono-tech"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-white/60 hover:text-white"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div ref={stageRef} className="w-full overflow-hidden">
            <svg
              width={W}
              height={H}
              viewBox={`0 0 ${W} ${H}`}
              className="block w-full h-auto select-none"
              role="img"
              aria-label="Cup knockout pedigree versus league strength quadrant chart"
            >
              {[0, 25, 50, 75, 100].map((v) => {
                const x = toX(v);
                const y = toY(v);
                return (
                  <g key={`grid-${v}`}>
                    <line
                      x1={x}
                      y1={padT}
                      x2={x}
                      y2={padT + plotH}
                      stroke="rgba(255,255,255,0.08)"
                    />
                    <text
                      x={x}
                      y={padT + plotH + 18}
                      textAnchor="middle"
                      fill="rgba(255,255,255,0.68)"
                      fontSize={11}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {v}
                    </text>
                    <line
                      x1={padL}
                      y1={y}
                      x2={padL + plotW}
                      y2={y}
                      stroke="rgba(255,255,255,0.08)"
                    />
                    <text
                      x={padL - 10}
                      y={y + 4}
                      textAnchor="end"
                      fill="rgba(255,255,255,0.68)"
                      fontSize={11}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {v}
                    </text>
                  </g>
                );
              })}

              {/* Median quadrant crosshairs */}
              <line
                x1={midX}
                y1={padT}
                x2={midX}
                y2={padT + plotH}
                stroke="rgba(255,255,255,0.34)"
                strokeDasharray="4 4"
              />
              <line
                x1={padL}
                y1={midY}
                x2={padL + plotW}
                y2={midY}
                stroke="rgba(255,255,255,0.34)"
                strokeDasharray="4 4"
              />

              {/* Quadrant corner labels */}
              <text
                x={padL + plotW - 6}
                y={padT + 14}
                textAnchor="end"
                fill="rgba(251, 191, 36, 0.62)"
                fontSize={isMobile ? 9 : 10}
                fontWeight={700}
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.06em"
              >
                {isMobile ? 'DUAL-THREAT' : 'DUAL-THREAT DYNASTIES'}
              </text>
              <text
                x={padL + 6}
                y={padT + 14}
                textAnchor="start"
                fill="rgba(94, 242, 179, 0.58)"
                fontSize={isMobile ? 9 : 10}
                fontWeight={700}
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.06em"
              >
                CUP SPECIALISTS
              </text>
              <text
                x={padL + plotW - 6}
                y={padT + plotH - 8}
                textAnchor="end"
                fill="rgba(125, 211, 252, 0.58)"
                fontSize={isMobile ? 9 : 10}
                fontWeight={700}
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.06em"
              >
                LEAGUE GRINDERS
              </text>
              <text
                x={padL + 6}
                y={padT + plotH - 8}
                textAnchor="start"
                fill="rgba(240, 171, 252, 0.5)"
                fontSize={isMobile ? 9 : 10}
                fontWeight={700}
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.06em"
              >
                {isMobile ? 'CHALLENGERS' : 'RISING CHALLENGERS'}
              </text>

              {/* Axis Titles */}
              <text
                x={padL + plotW / 2}
                y={H - 6}
                textAnchor="middle"
                fill="rgba(255,255,255,0.68)"
                fontSize={10}
                fontWeight={600}
                fontFamily="JetBrains Mono, monospace"
              >
                {isMobile ? 'LEAGUE STRENGTH (0–100)' : 'LEAGUE STRENGTH INDEX (PPG, TITLES & LONGEVITY)'}
              </text>
              <text
                x={14}
                y={padT + plotH / 2}
                textAnchor="middle"
                fill="rgba(255,255,255,0.68)"
                fontSize={10}
                fontWeight={600}
                fontFamily="JetBrains Mono, monospace"
                transform={`rotate(-90 14 ${padT + plotH / 2})`}
              >
                CUP PEDIGREE (0–100)
              </text>

              {[...data.points]
                .sort((a, b) => b.totalMajorTrophies - a.totalMajorTrophies)
                .map((pt) => {
                  const cx = toX(pt.leagueIndex);
                  const cy = toY(pt.cupIndex);
                  const r = getRadius(pt.totalMajorTrophies);
                  const inArchetype =
                    archetypeFilter === 'all' || pt.archetype === archetypeFilter;
                  const inSearch = !q || pt.club.toUpperCase().includes(q);
                  const isActive = inArchetype && inSearch;
                  const isFocused = activePoint?.club === pt.club;
                  const showLabel =
                    isFocused ||
                    (q && inSearch) ||
                    (archetypeFilter !== 'all' && inArchetype) ||
                    (!q && archetypeFilter === 'all' && autoLabeled.has(pt.club));

                  return (
                    <g
                      key={pt.club}
                      className="cursor-pointer"
                      onMouseEnter={() => setFocusedClub(pt.club)}
                      onClick={() => {
                        if (isMobile && focusedClub !== pt.club) {
                          setFocusedClub(pt.club);
                        } else {
                          onInspectClub(pt.club);
                        }
                      }}
                    >
                      {isFocused && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r + 5}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth={1.5}
                          strokeDasharray="3 2"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill={pt.color}
                        fillOpacity={isActive ? (isFocused ? 0.96 : 0.72) : 0.12}
                        stroke={isFocused ? '#ffffff' : pt.color}
                        strokeOpacity={isActive ? 1 : 0.25}
                        strokeWidth={isFocused ? 2 : 1.2}
                      />
                      {showLabel && isActive && (
                        <text
                          x={cx}
                          y={cy - r - 6}
                          textAnchor="middle"
                          fill={isFocused ? '#ffffff' : 'rgba(255,255,255,0.92)'}
                          fontSize={isFocused ? 11 : 10}
                          fontWeight={isFocused ? 700 : 600}
                          fontFamily="JetBrains Mono, monospace"
                          paintOrder="stroke"
                          stroke="rgba(18, 6, 28, 0.85)"
                          strokeWidth={3}
                          strokeLinejoin="round"
                          style={{ pointerEvents: 'none' }}
                        >
                          {pt.club.length > 16 ? `${pt.club.slice(0, 14)}…` : pt.club}
                        </text>
                      )}
                    </g>
                  );
                })}
            </svg>
          </div>

          {/* Inspected Club DNA Strip */}
          {activePoint && (
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ClubCrest name={activePoint.club} clubMeta={state.clubMeta} size={34} />
                <div className="min-w-0">
                  <div className="font-display text-base uppercase text-white truncate">
                    {activePoint.club}
                  </div>
                  <div className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                    {activePoint.archetype} · League {activePoint.leagueIndex}/100 · Cup{' '}
                    {activePoint.cupIndex}/100
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 font-mono-tech text-xs tabular-nums">
                <div>
                  <span style={{ color: 'var(--sw-muted)' }}>Elite </span>
                  <span className="font-bold text-white">
                    {activePoint.eliteTitles}T
                    {activePoint.elitePpg !== null ? ` · ${activePoint.elitePpg.toFixed(2)} PPG` : ''}
                  </span>
                </div>
                <div>
                  <span style={{ color: 'var(--sw-muted)' }}>Heist / Sprunk </span>
                  <span className="font-bold text-[#fbbf24]">
                    {activePoint.heistWins}H · {activePoint.sprunkWins}S
                  </span>
                </div>
                <div>
                  <span style={{ color: 'var(--sw-muted)' }}>Finals / SF </span>
                  <span className="font-bold text-white">
                    {activePoint.cupFinals}F · {activePoint.cupSemis}SF
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectClub(activePoint.club)}
                  className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
                >
                  Dossier
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
