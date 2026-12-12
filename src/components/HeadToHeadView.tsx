import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Swords,
  Trophy,
} from 'lucide-react';
import type { AppState } from '../types';
import {
  formatMoneyGained,
  formatOrdinal,
  getWantedStars,
} from '../utils/analytics';
import { getClubMeta, getDistrictLabel } from '../utils/clubIdentity';
import {
  computeClubH2H,
  detectTopRivalries,
  getAvailableH2HClubs,
} from '../utils/h2hAnalytics';
import { ClubCrest } from './ClubCrest';
import { F1LiveryBar, WantedStars } from './StarWarsHud';

interface HeadToHeadViewProps {
  state: AppState;
  isMobile?: boolean;
  onInspectClub: (clubName: string) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
}

type StatGroupFilter = 'all' | 'silverware' | 'league';
type CupFilter = 'all' | 'ucl' | 'cup';
type ChartMode = 'rank' | 'pts';

interface TugRow {
  id: string;
  group: 'silverware' | 'league';
  label: string;
  valA: number | null;
  valB: number | null;
  displayA: string;
  displayB: string;
  lowerIsBetter?: boolean;
  deltaFormatter?: (diff: number) => string;
}

function formatSignedNumber(n: number, decimals = 0): string {
  const abs = Math.abs(n);
  const str = decimals > 0 ? abs.toFixed(decimals) : `${Math.round(abs)}`;
  if (n > 0) return `+${str}`;
  if (n < 0) return `-${str}`;
  return '0';
}

export const HeadToHeadView: React.FC<HeadToHeadViewProps> = ({
  state,
  isMobile = false,
  onInspectClub,
  onOpenSeasonSummary,
}) => {
  const clubs = useMemo(() => getAvailableH2HClubs(state), [state]);
  const topRivalries = useMemo(() => detectTopRivalries(state), [state]);

  const [clubA, setClubA] = useState<string>('');
  const [clubB, setClubB] = useState<string>('');
  const [statFilter, setStatFilter] = useState<StatGroupFilter>('all');
  const [cupFilter, setCupFilter] = useState<CupFilter>('all');
  const [chartMode, setChartMode] = useState<ChartMode>('rank');
  const [focusedSeasonIdx, setFocusedSeasonIdx] = useState<number | null>(null);
  const [showAllShared, setShowAllShared] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState<number>(isMobile ? 340 : 860);

  // Initialize or repair club pair when archive data loads
  useEffect(() => {
    if (clubs.length < 2) {
      setClubA(clubs[0] ?? '');
      setClubB('');
      return;
    }
    const validA = clubA && clubs.includes(clubA);
    const validB = clubB && clubs.includes(clubB) && clubB !== clubA;
    if (validA && validB) return;

    const defaultPreset = topRivalries[0];
    if (
      defaultPreset &&
      clubs.includes(defaultPreset.clubA) &&
      clubs.includes(defaultPreset.clubB)
    ) {
      setClubA(defaultPreset.clubA);
      setClubB(defaultPreset.clubB);
    } else {
      setClubA(clubs[0]);
      setClubB(clubs[1]);
    }
  }, [clubs, topRivalries, clubA, clubB]);

  const handleSelectA = (next: string) => {
    if (next === clubB) {
      setClubB(clubA);
    }
    setClubA(next);
    setFocusedSeasonIdx(null);
  };

  const handleSelectB = (next: string) => {
    if (next === clubA) {
      setClubA(clubB);
    }
    setClubB(next);
    setFocusedSeasonIdx(null);
  };

  const handleSwap = () => {
    setClubA(clubB);
    setClubB(clubA);
  };

  const h2h = useMemo(() => {
    if (!clubA || !clubB || clubA === clubB) return null;
    return computeClubH2H(state, clubA, clubB);
  }, [state, clubA, clubB]);

  const tugRows: TugRow[] = useMemo(() => {
    if (!h2h) return [];
    const { historyA, historyB, coefA, coefB, eliteRowA, eliteRowB, combinedRowA, combinedRowB } = h2h;
    const nwA = coefA?.coefficient ?? 0;
    const nwB = coefB?.coefficient ?? 0;
    const majA = coefA?.majorTotal ?? historyA.uWins + historyA.pWins + historyA.cWins;
    const majB = coefB?.majorTotal ?? historyB.uWins + historyB.pWins + historyB.cWins;

    const ptsA = combinedRowA?.pts ?? 0;
    const ptsB = combinedRowB?.pts ?? 0;
    const mpA = combinedRowA?.mp ?? historyA.totalMP;
    const mpB = combinedRowB?.mp ?? historyB.totalMP;
    const ppgA = combinedRowA && combinedRowA.mp > 0 ? combinedRowA.ppg : null;
    const ppgB = combinedRowB && combinedRowB.mp > 0 ? combinedRowB.ppg : null;
    const winA = combinedRowA && combinedRowA.mp > 0 ? combinedRowA.winRate : null;
    const winB = combinedRowB && combinedRowB.mp > 0 ? combinedRowB.winRate : null;
    const gdA = combinedRowA?.hasGd ? combinedRowA.gd : null;
    const gdB = combinedRowB?.hasGd ? combinedRowB.gd : null;
    const bestA = historyA.bestPrem < 99 ? historyA.bestPrem : null;
    const bestB = historyB.bestPrem < 99 ? historyB.bestPrem : null;

    return [
      {
        id: 'networth',
        group: 'silverware',
        label: 'Constructor Valuation',
        valA: nwA,
        valB: nwB,
        displayA: formatMoneyGained(nwA),
        displayB: formatMoneyGained(nwB),
        deltaFormatter: (d) =>
          d === 0 ? 'Even' : `${d > 0 ? '+' : '-'}${formatMoneyGained(Math.abs(d))}`,
      },
      {
        id: 'totalTrophies',
        group: 'silverware',
        label: 'Total Trophies',
        valA: historyA.totalTrophies,
        valB: historyB.totalTrophies,
        displayA: `${historyA.totalTrophies}`,
        displayB: `${historyB.totalTrophies}`,
      },
      {
        id: 'majorTrophies',
        group: 'silverware',
        label: 'Major Trophies',
        valA: majA,
        valB: majB,
        displayA: `${majA}`,
        displayB: `${majB}`,
      },
      {
        id: 'heist',
        group: 'silverware',
        label: 'FIA WDC Trophy',
        valA: historyA.uWins,
        valB: historyB.uWins,
        displayA: `${historyA.uWins}`,
        displayB: `${historyB.uWins}`,
      },
      {
        id: 'elite',
        group: 'silverware',
        label: 'FIA Formula One',
        valA: historyA.pWins,
        valB: historyB.pWins,
        displayA: `${historyA.pWins}`,
        displayB: `${historyB.pWins}`,
      },
      {
        id: 'sprunk',
        group: 'silverware',
        label: '24 Hours of Le Mans',
        valA: historyA.cWins,
        valB: historyB.cWins,
        displayA: `${historyA.cWins}`,
        displayB: `${historyB.cWins}`,
      },
      {
        id: 'gellhorn',
        group: 'silverware',
        label: 'FIA Formula Two Titles',
        valA: historyA.chWins,
        valB: historyB.chWins,
        displayA: `${historyA.chWins}`,
        displayB: `${historyB.chWins}`,
      },
      {
        id: 'runnerups',
        group: 'silverware',
        label: 'Runner-Ups (2nd)',
        valA: historyA.runnerUpsTotal,
        valB: historyB.runnerUpsTotal,
        displayA: `${historyA.runnerUpsTotal}`,
        displayB: `${historyB.runnerUpsTotal}`,
      },
      {
        id: 'eliteSeasons',
        group: 'league',
        label: 'F1 Seasons',
        valA: eliteRowA?.eliteSeasons ?? historyA.premSeasons,
        valB: eliteRowB?.eliteSeasons ?? historyB.premSeasons,
        displayA: `${eliteRowA?.eliteSeasons ?? historyA.premSeasons}`,
        displayB: `${eliteRowB?.eliteSeasons ?? historyB.premSeasons}`,
      },
      {
        id: 'allTimePts',
        group: 'league',
        label: 'All-Time Points',
        valA: ptsA,
        valB: ptsB,
        displayA: `${ptsA}`,
        displayB: `${ptsB}`,
      },
      {
        id: 'ppg',
        group: 'league',
        label: 'Points Per Round',
        valA: ppgA,
        valB: ppgB,
        displayA: ppgA !== null ? ppgA.toFixed(2) : '—',
        displayB: ppgB !== null ? ppgB.toFixed(2) : '—',
        deltaFormatter: (d) => formatSignedNumber(d, 2),
      },
      {
        id: 'winRate',
        group: 'league',
        label: 'Win Rate',
        valA: winA,
        valB: winB,
        displayA: winA !== null ? `${winA.toFixed(1)}%` : '—',
        displayB: winB !== null ? `${winB.toFixed(1)}%` : '—',
        deltaFormatter: (d) => `${formatSignedNumber(d, 1)}%`,
      },
      {
        id: 'matches',
        group: 'league',
        label: 'Rounds Logged',
        valA: mpA,
        valB: mpB,
        displayA: `${mpA}`,
        displayB: `${mpB}`,
      },
      {
        id: 'gd',
        group: 'league',
        label: 'Goal Difference',
        valA: gdA,
        valB: gdB,
        displayA: gdA !== null ? `${gdA >= 0 ? '+' : ''}${gdA}` : '—',
        displayB: gdB !== null ? `${gdB >= 0 ? '+' : ''}${gdB}` : '—',
      },
      {
        id: 'bestElite',
        group: 'league',
        label: 'Best F1 Finish',
        valA: bestA,
        valB: bestB,
        displayA: bestA !== null ? formatOrdinal(bestA) : '—',
        displayB: bestB !== null ? formatOrdinal(bestB) : '—',
        lowerIsBetter: true,
        deltaFormatter: (d) => (d === 0 ? 'Even' : `${Math.abs(d)} pos`),
      },
      {
        id: 'promosRels',
        group: 'league',
        label: 'Drop Zone Finishes (Fewer Better)',
        valA: historyA.rels,
        valB: historyB.rels,
        displayA: `${historyA.rels}`,
        displayB: `${historyB.rels}`,
        lowerIsBetter: true,
      },
    ];
  }, [h2h]);

  const silverwareRows = useMemo(
    () => tugRows.filter((r) => r.group === 'silverware'),
    [tugRows]
  );

  const leagueRows = useMemo(
    () => tugRows.filter((r) => r.group === 'league'),
    [tugRows]
  );

  const visibleTugRows = useMemo(
    () =>
      statFilter === 'all'
        ? tugRows
        : statFilter === 'silverware'
        ? silverwareRows
        : leagueRows,
    [tugRows, silverwareRows, leagueRows, statFilter]
  );

  const filteredCupMeetings = useMemo(() => {
    if (!h2h) return [];
    if (cupFilter === 'all') return h2h.cupMeetings;
    return h2h.cupMeetings.filter((m) => m.competition === cupFilter);
  }, [h2h, cupFilter]);

  const hasTrajectory = Boolean(h2h && h2h.trajectory.length > 0);

  useEffect(() => {
    if (!hasTrajectory) return;
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.floor(el.clientWidth);
      if (w > 180) setStageWidth(w);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, [clubA, clubB, hasTrajectory]);

  if (clubs.length < 2) {
    return (
      <div className="sw-panel p-12 text-center space-y-2">
        <p className="font-display text-xl uppercase text-white">
          Need At Least Two Constructors For Head-to-Head
        </p>
        <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--sw-muted)' }}>
          Add at least two constructors or log championship/trophy results to unlock side-by-side constructor comparisons, direct trophy records, and trajectory overlays.
        </p>
      </div>
    );
  }

  if (!h2h) return null;

  const metaA = getClubMeta(h2h.clubA, state.clubMeta);
  const metaB = getClubMeta(h2h.clubB, state.clubMeta);
  const nwA = h2h.coefA?.coefficient ?? 0;
  const nwB = h2h.coefB?.coefficient ?? 0;

  // Dual Trajectory Chart calculations (1:1 CSS pixels via ResizeObserver)
  const traj = h2h.trajectory;
  const W = stageWidth;
  const H = isMobile ? 220 : 250;
  const padL = isMobile ? 42 : 52;
  const padR = isMobile ? 14 : 24;
  const padT = 22;
  const padB = 34;
  const plotW = Math.max(160, W - padL - padR);
  const plotH = H - padT - padB;

  const totalRankSlots = h2h.maxEliteSize + h2h.maxGellhornSize;
  const maxPts = Math.max(
    40,
    ...traj.flatMap((t) => [t.pointA?.pts ?? 0, t.pointB?.pts ?? 0])
  );

  const toTrajX = (idx: number) =>
    traj.length <= 1 ? padL + plotW / 2 : padL + (idx / (traj.length - 1)) * plotW;

  const toTrajY = (pt: { tier: 'premier' | 'championship'; pos: number; pts: number }) => {
    if (chartMode === 'pts') {
      return padT + plotH - (pt.pts / maxPts) * plotH;
    }
    const overallPos = pt.tier === 'premier' ? pt.pos : h2h.maxEliteSize + pt.pos;
    const norm = (overallPos - 1) / Math.max(1, totalRankSlots - 1);
    return padT + norm * plotH;
  };

  // Build piecewise polyline segments (breaks gracefully if a club missed a season)
  const buildSegments = (side: 'A' | 'B') => {
    const segs: { x: number; y: number; seasonIndex: number }[][] = [];
    let current: { x: number; y: number; seasonIndex: number }[] = [];
    traj.forEach((t, idx) => {
      const pt = side === 'A' ? t.pointA : t.pointB;
      if (pt) {
        current.push({ x: toTrajX(idx), y: toTrajY(pt), seasonIndex: t.seasonIndex });
      } else if (current.length > 0) {
        segs.push(current);
        current = [];
      }
    });
    if (current.length > 0) segs.push(current);
    return segs;
  };

  const segsA = buildSegments('A');
  const segsB = buildSegments('B');
  const tierDividerY =
    padT + ((h2h.maxEliteSize - 0.5) / Math.max(1, totalRankSlots - 1)) * plotH;

  const focusedSeason =
    traj.find((t) => t.seasonIndex === focusedSeasonIdx) ??
    traj[traj.length - 1] ??
    null;

  const visibleSharedSeasons = showAllShared
    ? h2h.sharedSeasons
    : h2h.sharedSeasons.slice(0, 8);

  const renderStatColumn = (rows: TugRow[], centerLabel: string) => (
    <div className="min-w-0">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 pb-1.5 border-b border-white/10 font-mono-tech text-[10px] uppercase">
        <span className="truncate font-bold" style={{ color: h2h.colorA }}>
          {h2h.clubA}
        </span>
        <span className="whitespace-nowrap" style={{ color: 'var(--sw-muted)' }}>
          {centerLabel}
        </span>
        <span className="truncate text-right font-bold" style={{ color: h2h.colorB }}>
          {h2h.clubB}
        </span>
      </div>

      <div className="divide-y divide-white/[0.06]">
        {rows.map((row) => {
          const a = row.valA;
          const b = row.valB;
          const bothValid = a !== null && b !== null;
          let winner: 'A' | 'B' | 'tie' = 'tie';
          if (bothValid) {
            if (row.lowerIsBetter) {
              if (a < b) winner = 'A';
              else if (b < a) winner = 'B';
            } else {
              if (a > b) winner = 'A';
              else if (b > a) winner = 'B';
            }
          }

          let pctA = 0;
          let pctB = 0;
          if (bothValid) {
            if (row.id === 'gd') {
              const maxAbs = Math.max(1, Math.abs(a), Math.abs(b));
              pctA = a > 0 ? (a / maxAbs) * 100 : 12;
              pctB = b > 0 ? (b / maxAbs) * 100 : 12;
            } else if (row.lowerIsBetter) {
              const maxVal = Math.max(1, a, b);
              pctA = Math.max(14, ((maxVal - a + 1) / (maxVal + 1)) * 100);
              pctB = Math.max(14, ((maxVal - b + 1) / (maxVal + 1)) * 100);
            } else {
              const maxVal = Math.max(0.0001, a, b);
              pctA = a > 0 ? Math.max(8, (a / maxVal) * 100) : 0;
              pctB = b > 0 ? Math.max(8, (b / maxVal) * 100) : 0;
            }
          }

          let deltaText = '';
          if (bothValid && winner !== 'tie') {
            const rawDiff = row.lowerIsBetter ? b - a : a - b;
            const formatted = row.deltaFormatter
              ? row.deltaFormatter(winner === 'A' ? Math.abs(rawDiff) : -Math.abs(rawDiff))
              : formatSignedNumber(winner === 'A' ? Math.abs(rawDiff) : -Math.abs(rawDiff));
            deltaText = formatted;
          } else if (bothValid && winner === 'tie') {
            deltaText = 'Even';
          }

          return (
            <div key={row.id} className="py-1.5 space-y-1">
              <div className="grid grid-cols-[minmax(52px,auto)_1fr_minmax(52px,auto)] items-baseline gap-2 font-mono-tech tabular-nums">
                <span
                  className={`text-xs whitespace-nowrap ${
                    winner === 'A' ? 'font-bold text-white' : 'text-white/65'
                  }`}
                >
                  {row.displayA}
                </span>
                <div className="text-center truncate">
                  <span className="font-mono-tech text-[11px] text-white/85 font-medium">
                    {row.label}
                  </span>
                  {deltaText && (
                    <span
                      className="ml-1.5 text-[10px]"
                      style={{
                        color:
                          winner === 'A'
                            ? h2h.colorA
                            : winner === 'B'
                            ? h2h.colorB
                            : 'var(--sw-muted)',
                      }}
                    >
                      {deltaText}
                    </span>
                  )}
                </div>
                <span
                  className={`text-xs text-right whitespace-nowrap ${
                    winner === 'B' ? 'font-bold text-white' : 'text-white/65'
                  }`}
                >
                  {row.displayB}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 h-1">
                <div className="w-full h-full bg-white/[0.06] flex justify-end overflow-hidden">
                  <div
                    className="h-full transition-all duration-200"
                    style={{
                      width: `${pctA}%`,
                      backgroundColor: h2h.colorA,
                      opacity: winner === 'A' || winner === 'tie' ? 0.92 : 0.4,
                    }}
                  />
                </div>
                <div className="w-full h-full bg-white/[0.06] flex justify-start overflow-hidden">
                  <div
                    className="h-full transition-all duration-200"
                    style={{
                      width: `${pctB}%`,
                      backgroundColor: h2h.colorB,
                      opacity: winner === 'B' || winner === 'tie' ? 0.92 : 0.4,
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-3.5">
      {/* ===================================================================== */}
      {/* 1. UNIFIED MATCHUP COMMAND BAR & 3-PILLAR VERDICT STRIP               */}
      {/* ===================================================================== */}
      <div className="sw-panel overflow-hidden">
        <div
          className="h-[4px] w-full"
          style={{
            background: `linear-gradient(90deg, ${metaA.primaryColor} 0%, ${metaA.primaryColor} 49.5%, rgba(255,255,255,0.4) 50%, ${metaB.primaryColor} 50.5%, ${metaB.primaryColor} 100%)`,
          }}
          aria-hidden="true"
        />
        <div className="p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-center">
          {/* Club A Selector + Crest + Compact Identity */}
          <div className="flex items-center gap-2.5 min-w-0">
            <F1LiveryBar clubName={h2h.clubA} clubMeta={state.clubMeta} height={38} />
            <button
              type="button"
              onClick={() => onInspectClub(h2h.clubA)}
              className="shrink-0 hover:opacity-90 transition-opacity"
              title={`Open ${h2h.clubA} Dossier`}
            >
              <ClubCrest name={h2h.clubA} clubMeta={state.clubMeta} size={42} />
            </button>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="h2h-club-a"
                  className="font-mono-tech text-[10px] uppercase tracking-wider shrink-0 font-bold"
                  style={{ color: h2h.colorA }}
                >
                  Team A
                </label>
                <select
                  id="h2h-club-a"
                  value={clubA}
                  onChange={(e) => handleSelectA(e.target.value)}
                  className="sw-input flex-1 min-w-0 px-2.5 py-1.5 text-xs sm:text-sm font-mono-tech font-bold"
                >
                  {clubs.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div
                className="font-mono-tech text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5"
                style={{ color: 'var(--sw-muted)' }}
              >
                <span className="truncate">{getDistrictLabel(metaA.sector)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums text-white/85 font-semibold">
                  {formatMoneyGained(nwA)}
                </span>
                <WantedStars stars={getWantedStars(nwA)} size="sm" />
                <button
                  type="button"
                  onClick={() => onInspectClub(h2h.clubA)}
                  className="inline-flex items-center gap-0.5 text-white/70 hover:text-white hover:underline whitespace-nowrap shrink-0 ml-auto"
                >
                  Dossier
                  <ExternalLink className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Center VS & Swap */}
          <div className="flex md:flex-col items-center justify-center gap-1.5 px-1">
            <span className="font-display text-sm tracking-widest text-white/40 uppercase leading-none">
              VS
            </span>
            <button
              type="button"
              onClick={handleSwap}
              className="sw-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0"
              title="Swap constructors"
            >
              <ArrowLeftRight className="w-3 h-3" />
              <span>Swap</span>
            </button>
          </div>

          {/* Constructor B Selector + Crest + Compact Identity */}
          <div
            className={`flex items-center gap-2.5 min-w-0 ${
              isMobile ? '' : 'md:flex-row-reverse'
            }`}
          >
            <F1LiveryBar clubName={h2h.clubB} clubMeta={state.clubMeta} height={38} />
            <button
              type="button"
              onClick={() => onInspectClub(h2h.clubB)}
              className="shrink-0 hover:opacity-90 transition-opacity"
              title={`Open ${h2h.clubB} Dossier`}
            >
              <ClubCrest name={h2h.clubB} clubMeta={state.clubMeta} size={42} />
            </button>
            <div className="flex-1 min-w-0 space-y-1">
              <div
                className={`flex items-center gap-2 ${
                  isMobile ? '' : 'md:flex-row-reverse'
                }`}
              >
                <label
                  htmlFor="h2h-club-b"
                  className="font-mono-tech text-[10px] uppercase tracking-wider shrink-0 font-bold"
                  style={{ color: h2h.colorB }}
                >
                  Team B
                </label>
                <select
                  id="h2h-club-b"
                  value={clubB}
                  onChange={(e) => handleSelectB(e.target.value)}
                  className="sw-input flex-1 min-w-0 px-2.5 py-1.5 text-xs sm:text-sm font-mono-tech font-bold"
                >
                  {clubs.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div
                className={`font-mono-tech text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
                  isMobile ? '' : 'md:justify-end'
                }`}
                style={{ color: 'var(--sw-muted)' }}
              >
                <button
                  type="button"
                  onClick={() => onInspectClub(h2h.clubB)}
                  className={`inline-flex items-center gap-0.5 text-white/70 hover:text-white hover:underline whitespace-nowrap shrink-0 ${
                    isMobile ? 'order-last ml-auto' : 'md:mr-auto'
                  }`}
                >
                  Dossier
                  <ExternalLink className="w-2.5 h-2.5" />
                </button>
                <span className="truncate">{getDistrictLabel(metaB.sector)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums text-white/85 font-semibold">
                  {formatMoneyGained(nwB)}
                </span>
                <WantedStars stars={getWantedStars(nwB)} size="sm" />
              </div>
            </div>
          </div>
        </div>

        {/* Compact 3-Column Headline Verdict Strip */}
        <div className="pt-2.5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-2 font-mono-tech tabular-nums">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                Total Trophies
              </div>
              <div className="flex items-baseline gap-1.5 text-base font-bold leading-snug">
                <span style={{ color: h2h.colorA }}>{h2h.historyA.totalTrophies}</span>
                <span className="text-xs text-white/40">—</span>
                <span style={{ color: h2h.colorB }}>{h2h.historyB.totalTrophies}</span>
              </div>
            </div>
            <span className="text-[11px] truncate text-right" style={{ color: 'var(--sw-muted)' }}>
              {h2h.historyA.totalTrophies === h2h.historyB.totalTrophies
                ? 'All square'
                : h2h.historyA.totalTrophies > h2h.historyB.totalTrophies
                ? `${h2h.clubA} +${h2h.historyA.totalTrophies - h2h.historyB.totalTrophies}`
                : `${h2h.clubB} +${h2h.historyB.totalTrophies - h2h.historyA.totalTrophies}`}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-2 sm:border-l sm:border-white/10 sm:pl-4">
            <div>
              <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                Direct Cup H2H ({h2h.cupMeetings.length})
              </div>
              <div className="flex items-baseline gap-1.5 text-base font-bold leading-snug">
                <span style={{ color: h2h.colorA }}>{h2h.cupWinsA}</span>
                <span className="text-xs text-white/40">—</span>
                <span style={{ color: h2h.colorB }}>{h2h.cupWinsB}</span>
              </div>
            </div>
            <span className="text-[11px] truncate text-right" style={{ color: 'var(--sw-muted)' }}>
              {h2h.cupMeetings.length === 0
                ? 'Never met'
                : h2h.finalsA + h2h.finalsB > 0
                ? `Finals ${h2h.finalsA}–${h2h.finalsB}`
                : 'Knockout ties'}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-2 sm:border-l sm:border-white/10 sm:pl-4">
            <div>
              <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                Finished Higher ({h2h.sharedSeasons.length} SZN)
              </div>
              <div className="flex items-baseline gap-1.5 text-base font-bold leading-snug">
                <span style={{ color: h2h.colorA }}>{h2h.higherFinishA}</span>
                <span className="text-xs text-white/40">—</span>
                <span style={{ color: h2h.colorB }}>{h2h.higherFinishB}</span>
              </div>
            </div>
            <span className="text-[11px] truncate text-right" style={{ color: 'var(--sw-muted)' }}>
              {h2h.avgPosDiff === null
                ? 'No shared tier'
                : Math.abs(h2h.avgPosDiff) < 0.05
                ? 'Level avg'
                : h2h.avgPosDiff > 0
                ? `${h2h.clubA} +${h2h.avgPosDiff.toFixed(1)} pos`
                : `${h2h.clubB} +${Math.abs(h2h.avgPosDiff).toFixed(1)} pos`}
            </span>
          </div>
        </div>

        {/* Auto-Detected Quick Rivalries */}
        {topRivalries.length > 0 && (
          <div className="pt-2.5 border-t border-white/[0.07] flex flex-wrap items-center gap-1.5">
            <span
              className="font-mono-tech text-[10px] uppercase tracking-wider mr-1"
              style={{ color: 'var(--sw-muted)' }}
            >
              Rivalries:
            </span>
            {topRivalries.map((r) => {
              const isSelected =
                (clubA === r.clubA && clubB === r.clubB) ||
                (clubA === r.clubB && clubB === r.clubA);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setClubA(r.clubA);
                    setClubB(r.clubB);
                    setFocusedSeasonIdx(null);
                  }}
                  className={`px-2 py-1 text-[11px] font-mono-tech rounded-[1px] border transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-white text-[var(--sw-on-primary)] border-white font-bold'
                      : 'bg-white/[0.04] text-white/85 border-white/15 hover:bg-white/[0.1]'
                  }`}
                >
                  {r.clubA} vs {r.clubB}
                  <span className={isSelected ? 'opacity-70 ml-1' : 'text-white/50 ml-1'}>
                    · {r.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. TROPHY, VALUATION & CHAMPIONSHIP COMPARISON                        */}
      {/* ===================================================================== */}
      <div className="sw-panel overflow-hidden">
        <div className="f1-kerb-strip-thin" aria-hidden="true" />
        <div className="p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h3 className="font-f1-speed text-lg uppercase text-white tracking-wide leading-tight">
              Trophy, Valuation &amp; Championship Comparison
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--sw-muted)' }}>
              Split tug-of-war bars compare each constructor&apos;s share and exact delta
            </p>
          </div>

          <div
            className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
            role="group"
            aria-label="Filter stat categories"
          >
            {(
              [
                { id: 'all', label: 'All Stats' },
                { id: 'silverware', label: 'Silverware & Value' },
                { id: 'league', label: 'Championship Record' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatFilter(opt.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                  statFilter === opt.id
                    ? 'bg-white text-[var(--sw-on-primary)]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {statFilter === 'all' && !isMobile ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-y-4 lg:gap-y-0 lg:gap-x-6 lg:divide-x lg:divide-white/10">
            {renderStatColumn(silverwareRows, 'Silverware & Value')}
            <div className="lg:pl-6">
              {renderStatColumn(leagueRows, 'Championship Record')}
            </div>
          </div>
        ) : (
          renderStatColumn(
            visibleTugRows,
            statFilter === 'silverware'
              ? 'Silverware & Value'
              : statFilter === 'league'
              ? 'Championship Record'
              : 'Metric · Delta'
          )
        )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 3. DIRECT TROPHY KNOCKOUT TIES & FINALS RECORD                        */}
      {/* ===================================================================== */}
      <div className="sw-panel overflow-hidden">
        <div className="f1-checkered-strip" aria-hidden="true" />
        <div className="p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h3 className="font-f1-speed text-lg uppercase text-white tracking-wide flex items-center gap-2 leading-tight">
              <Swords className="w-4 h-4 text-[#f5c542]" />
              Direct Trophy Knockout Ties &amp; Finals
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--sw-muted)' }}>
              Logged head-to-head ties across FIA World Drivers&apos; Championship Trophy &amp; The 24 Hours of Le Mans brackets and finals
            </p>
          </div>

          <div
            className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
            role="group"
            aria-label="Filter direct trophy meetings by competition"
          >
            {(
              [
                { id: 'all', label: `All (${h2h.cupMeetings.length})` },
                { id: 'ucl', label: 'WDC Trophy' },
                { id: 'cup', label: '24h Le Mans' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCupFilter(opt.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                  cupFilter === opt.id
                    ? 'bg-white text-[var(--sw-on-primary)]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Summary Split */}
        {h2h.cupMeetings.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-2 border-y border-white/10 font-mono-tech tabular-nums text-xs">
            <div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                Overall Trophy H2H
              </div>
              <div className="mt-0.5 text-sm font-bold text-white">
                <span style={{ color: h2h.colorA }}>{h2h.cupWinsA}</span> –{' '}
                <span style={{ color: h2h.colorB }}>{h2h.cupWinsB}</span>
                {h2h.cupDraws > 0 ? ` (${h2h.cupDraws}D)` : ''}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                Trophy Finals H2H
              </div>
              <div className="mt-0.5 text-sm font-bold text-[#f5c542]">
                {h2h.finalsA} – {h2h.finalsB}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                WDC Trophy Ties
              </div>
              <div className="mt-0.5 text-sm font-bold text-white">
                {h2h.heistWinsA} – {h2h.heistWinsB}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                24h Le Mans Ties
              </div>
              <div className="mt-0.5 text-sm font-bold text-white">
                {h2h.sprunkWinsA} – {h2h.sprunkWinsB}
              </div>
            </div>
          </div>
        )}

        {filteredCupMeetings.length === 0 ? (
          <div className="py-3 border-t border-white/[0.07] text-xs" style={{ color: 'var(--sw-muted)' }}>
            No direct trophy ties logged between{' '}
            <span className="font-mono-tech text-white/85">{h2h.clubA}</span> and{' '}
            <span className="font-mono-tech text-white/85">{h2h.clubB}</span>
            {cupFilter !== 'all'
              ? ` in ${cupFilter === 'ucl' ? "FIA World Drivers' Championship Trophy" : 'The 24 Hours of Le Mans'}`
              : ''}.
          </div>
        ) : isMobile ? (
          <div className="divide-y divide-white/[0.08]">
            {filteredCupMeetings.map((m) => (
              <div key={m.id} className="py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onOpenSeasonSummary(m.seasonIndex)}
                    className="font-mono-tech font-bold text-white hover:underline"
                  >
                    {m.szn} ·{' '}
                    <span style={{ color: m.competition === 'ucl' ? '#f5c542' : 'var(--sw-promo)' }}>
                      {m.competition === 'ucl' ? 'WDC Trophy' : '24h Le Mans'}
                    </span>
                  </button>
                  <span
                    className="font-mono-tech text-[11px]"
                    style={{ color: m.isFinal ? '#fbbf24' : 'var(--sw-muted)' }}
                  >
                    {m.roundLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 font-mono-tech text-xs tabular-nums">
                  <span
                    className={`uppercase truncate ${m.winner === 'A' ? 'font-bold text-white' : 'text-white/65'}`}
                  >
                    {h2h.clubA}
                  </span>
                  <span className="px-2 font-bold text-white whitespace-nowrap">
                    {m.displayScore}
                    {m.decidedBy === 'PENS'
                      ? m.penScore
                        ? ` (P ${m.penScore})`
                        : ' (P)'
                      : m.decidedBy === 'AET'
                      ? ' (AET)'
                      : ''}
                  </span>
                  <span
                    className={`uppercase truncate text-right ${
                      m.winner === 'B' ? 'font-bold text-white' : 'text-white/65'
                    }`}
                  >
                    {h2h.clubB}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="f1-timing-table w-full border-collapse font-mono-tech tabular-nums text-xs">
              <thead>
                <tr
                  className="f1-carbon-weave border-b border-white/10 font-mono-tech text-[10px] uppercase"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  <th className="py-2 pr-3 text-left">Season</th>
                  <th className="py-2 px-2 text-left">Competition</th>
                  <th className="py-2 px-2 text-left">Round</th>
                  <th className="py-2 px-2 text-right">{h2h.clubA}</th>
                  <th className="py-2 px-3 text-center">Score</th>
                  <th className="py-2 px-2 text-left">{h2h.clubB}</th>
                  <th className="py-2 pl-2 text-right">Winner</th>
                </tr>
              </thead>
              <tbody>
                {filteredCupMeetings.map((m) => (
                  <tr
                    key={m.id}
                    className="border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.03]"
                  >
                    <td className="py-2 pr-3 font-mono-tech">
                      <button
                        type="button"
                        onClick={() => onOpenSeasonSummary(m.seasonIndex)}
                        className="font-semibold text-white hover:underline"
                      >
                        {m.szn}
                      </button>
                    </td>
                    <td
                      className="py-2 px-2 whitespace-nowrap font-medium"
                      style={{ color: m.competition === 'ucl' ? '#fbbf24' : 'var(--sw-promo)' }}
                    >
                      {m.competitionLabel}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <span className={m.isFinal ? 'text-[#fbbf24] font-semibold' : 'text-white/80'}>
                        {m.isFinal && <Trophy className="w-3 h-3 inline mr-1 -mt-0.5" />}
                        {m.roundLabel}
                      </span>
                    </td>
                    <td
                      className={`py-2 px-2 text-right uppercase ${
                        m.winner === 'A' ? 'font-bold text-white' : 'text-white/60'
                      }`}
                    >
                      {h2h.clubA}
                    </td>
                    <td className="py-2 px-3 text-center font-mono-tech font-bold text-white whitespace-nowrap">
                      {m.displayScore}
                      {m.decidedBy === 'PENS' && (
                        <span className="ml-1 text-[10px] font-normal text-white/65">
                          {m.penScore ? `(PENS ${m.penScore})` : '(PENS)'}
                        </span>
                      )}
                      {m.decidedBy === 'AET' && (
                        <span className="ml-1 text-[10px] font-normal text-white/65">(AET)</span>
                      )}
                    </td>
                    <td
                      className={`py-2 px-2 text-left uppercase ${
                        m.winner === 'B' ? 'font-bold text-white' : 'text-white/60'
                      }`}
                    >
                      {h2h.clubB}
                    </td>
                    <td
                      className="py-2 pl-2 text-right font-mono-tech font-semibold uppercase whitespace-nowrap"
                      style={{
                        color:
                          m.winner === 'A'
                            ? h2h.colorA
                            : m.winner === 'B'
                            ? h2h.colorB
                            : 'var(--sw-muted)',
                      }}
                    >
                      {m.winner === 'A' ? h2h.clubA : m.winner === 'B' ? h2h.clubB : 'Draw'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 4. SHARED-SEASON LEAGUE BATTLE & DUAL TRAJECTORY OVERLAY              */}
      {/* ===================================================================== */}
      <div className="sw-panel overflow-hidden">
        <div className="f1-kerb-strip-thin" aria-hidden="true" />
        <div className="p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h3 className="font-f1-speed text-lg uppercase text-white tracking-wide leading-tight">
              Shared-Season Championship Battle &amp; Trajectory Overlay
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--sw-muted)' }}>
              Shaded vertical columns indicate seasons where both constructors competed in the same series
            </p>
          </div>

          <div
            className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
            role="group"
            aria-label="Trajectory Y-axis mode"
          >
            <button
              type="button"
              onClick={() => setChartMode('rank')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                chartMode === 'rank'
                  ? 'bg-white text-[var(--sw-on-primary)]'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Championship Finish
            </button>
            <button
              type="button"
              onClick={() => setChartMode('pts')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                chartMode === 'pts'
                  ? 'bg-white text-[var(--sw-on-primary)]'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Season Points
            </button>
          </div>
        </div>

        {/* Shared-Season Summary KPIs */}
        {h2h.sharedSeasons.length > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 py-2 border-y border-white/10 font-mono-tech tabular-nums text-xs">
            <div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                Finished Higher
              </div>
              <div className="mt-0.5 text-sm font-bold text-white">
                <span style={{ color: h2h.colorA }}>{h2h.higherFinishA}</span> –{' '}
                <span style={{ color: h2h.colorB }}>{h2h.higherFinishB}</span>
                <span className="text-[10px] font-normal ml-1.5" style={{ color: 'var(--sw-muted)' }}>
                  ({h2h.sharedSeasons.length} SZN)
                </span>
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                In FIA Formula One
              </div>
              <div className="mt-0.5 text-sm font-bold text-white">
                <span style={{ color: h2h.colorA }}>{h2h.eliteHigherA}</span> –{' '}
                <span style={{ color: h2h.colorB }}>{h2h.eliteHigherB}</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                Biggest {h2h.clubA.slice(0, 10)} Edge
              </div>
              <div className="mt-0.5 text-sm font-bold" style={{ color: h2h.colorA }}>
                {h2h.biggestPtsSwingA
                  ? `+${h2h.biggestPtsSwingA.ptsDiff} pts (${h2h.biggestPtsSwingA.szn})`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                Biggest {h2h.clubB.slice(0, 10)} Edge
              </div>
              <div className="mt-0.5 text-sm font-bold" style={{ color: h2h.colorB }}>
                {h2h.biggestPtsSwingB
                  ? `+${Math.abs(h2h.biggestPtsSwingB.ptsDiff)} pts (${h2h.biggestPtsSwingB.szn})`
                  : '—'}
              </div>
            </div>
          </div>
        )}

        {/* Dual SVG Trajectory Overlay */}
        {traj.length === 0 ? (
          <div className="py-8 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
            No championship season finishes logged for these two constructors yet.
          </div>
        ) : (
          <div className="space-y-3">
            {/* Inline Series Legend */}
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tech">
              <span className="inline-flex items-center gap-2 text-white">
                <span className="w-3.5 h-1 inline-block" style={{ backgroundColor: h2h.colorA }} />
                {h2h.clubA}
              </span>
              <span className="inline-flex items-center gap-2 text-white">
                <span className="w-3.5 h-1 inline-block" style={{ backgroundColor: h2h.colorB }} />
                {h2h.clubB}
              </span>
              <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--sw-muted)' }}>
                <span className="w-2.5 h-2.5 inline-block bg-white/10 border border-white/20" />
                Same Series
              </span>
            </div>

            <div ref={stageRef} className="w-full overflow-hidden">
              <svg
                width={W}
                height={H}
                viewBox={`0 0 ${W} ${H}`}
                className="block w-full h-auto select-none"
                role="img"
                aria-label={`Dual trajectory comparison for ${h2h.clubA} and ${h2h.clubB}`}
              >
                {/* Shared-division season shading */}
                {traj.map((t, idx) => {
                  if (!t.sameTier) return null;
                  const x = toTrajX(idx);
                  const bandW =
                    traj.length > 1 ? Math.min(36, plotW / (traj.length - 1) * 0.55) : 32;
                  return (
                    <rect
                      key={`band-${t.seasonIndex}`}
                      x={x - bandW / 2}
                      y={padT}
                      width={bandW}
                      height={plotH}
                      fill="rgba(255,255,255,0.055)"
                    />
                  );
                })}

                {/* Y-Axis grid & ticks */}
                {chartMode === 'rank' ? (
                  <>
                    {[1, Math.ceil(h2h.maxEliteSize / 2), h2h.maxEliteSize, totalRankSlots].map(
                      (pos) => {
                        const norm = (pos - 1) / Math.max(1, totalRankSlots - 1);
                        const y = padT + norm * plotH;
                        const label =
                          pos <= h2h.maxEliteSize
                            ? `F1#${pos}`
                            : `F2#${pos - h2h.maxEliteSize}`;
                        return (
                          <g key={`ry-${pos}`}>
                            <line
                              x1={padL}
                              y1={y}
                              x2={padL + plotW}
                              y2={y}
                              stroke="rgba(255,255,255,0.08)"
                            />
                            <text
                              x={padL - 8}
                              y={y + 4}
                              textAnchor="end"
                              fill="rgba(255,255,255,0.68)"
                              fontSize={10}
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {label}
                            </text>
                          </g>
                        );
                      }
                    )}
                    {/* F1 / F2 Tier Divider */}
                    <line
                      x1={padL}
                      y1={tierDividerY}
                      x2={padL + plotW}
                      y2={tierDividerY}
                      stroke="rgba(245, 197, 66, 0.36)"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={padL + plotW - 4}
                      y={tierDividerY - 4}
                      textAnchor="end"
                      fill="rgba(245, 197, 66, 0.78)"
                      fontSize={9.5}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, monospace"
                      letterSpacing="0.05em"
                    >
                      F1 / F2 CUTOFF
                    </text>
                  </>
                ) : (
                  [0, 0.25, 0.5, 0.75, 1].map((frac, i) => {
                    const val = Math.round(maxPts * frac);
                    const y = padT + plotH - frac * plotH;
                    return (
                      <g key={`py-${i}`}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={padL + plotW}
                          y2={y}
                          stroke="rgba(255,255,255,0.08)"
                        />
                        <text
                          x={padL - 8}
                          y={y + 4}
                          textAnchor="end"
                          fill="rgba(255,255,255,0.68)"
                          fontSize={10}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {val}
                        </text>
                      </g>
                    );
                  })
                )}

                {/* X-Axis season labels */}
                {traj.map((t, idx) => {
                  const step = traj.length > 16 ? 2 : 1;
                  if (idx % step !== 0 && idx !== traj.length - 1) return null;
                  return (
                    <text
                      key={`xl-${t.seasonIndex}`}
                      x={toTrajX(idx)}
                      y={padT + plotH + 20}
                      textAnchor="middle"
                      fill={
                        focusedSeason?.seasonIndex === t.seasonIndex
                          ? '#ffffff'
                          : 'rgba(255,255,255,0.68)'
                      }
                      fontSize={10}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      S{t.seasonIndex + 1}
                    </text>
                  );
                })}

                {/* Club A & B Polylines */}
                {segsA.map((seg, i) => (
                  <polyline
                    key={`segA-${i}`}
                    fill="none"
                    stroke={h2h.colorA}
                    strokeWidth={2.5}
                    points={seg.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                ))}
                {segsB.map((seg, i) => (
                  <polyline
                    key={`segB-${i}`}
                    fill="none"
                    stroke={h2h.colorB}
                    strokeWidth={2.5}
                    points={seg.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                ))}

                {/* Interactive season hit targets & points */}
                {traj.map((t, idx) => {
                  const x = toTrajX(idx);
                  const isFocused = focusedSeason?.seasonIndex === t.seasonIndex;
                  const colW = traj.length > 1 ? plotW / (traj.length - 1) : plotW;
                  return (
                    <g
                      key={`col-${t.seasonIndex}`}
                      className="cursor-pointer"
                      onMouseEnter={() => setFocusedSeasonIdx(t.seasonIndex)}
                      onClick={() => setFocusedSeasonIdx(t.seasonIndex)}
                    >
                      {isFocused && (
                        <line
                          x1={x}
                          y1={padT}
                          x2={x}
                          y2={padT + plotH}
                          stroke="rgba(255,255,255,0.38)"
                          strokeWidth={1}
                        />
                      )}
                      {t.pointA && (
                        <circle
                          cx={x}
                          cy={toTrajY(t.pointA)}
                          r={isFocused ? 5.5 : t.pointA.isChampion ? 4.5 : 3.5}
                          fill={h2h.colorA}
                          stroke={t.pointA.isChampion ? '#fbbf24' : '#ffffff'}
                          strokeWidth={t.pointA.isChampion ? 2 : isFocused ? 1.5 : 0.8}
                        />
                      )}
                      {t.pointB && (
                        <circle
                          cx={x}
                          cy={toTrajY(t.pointB)}
                          r={isFocused ? 5.5 : t.pointB.isChampion ? 4.5 : 3.5}
                          fill={h2h.colorB}
                          stroke={t.pointB.isChampion ? '#fbbf24' : '#ffffff'}
                          strokeWidth={t.pointB.isChampion ? 2 : isFocused ? 1.5 : 0.8}
                        />
                      )}
                      <rect
                        x={x - colW / 2}
                        y={padT}
                        width={colW}
                        height={plotH}
                        fill="transparent"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Inspected Season Strip */}
            {focusedSeason && (
              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 font-mono-tech text-xs tabular-nums">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-bold text-white uppercase">
                    Season {focusedSeason.seasonIndex + 1}
                  </span>
                  <span style={{ color: h2h.colorA }}>
                    {h2h.clubA}:{' '}
                    <strong className="text-white">
                      {focusedSeason.pointA
                        ? `${
                            focusedSeason.pointA.tier === 'premier' ? 'F1' : 'F2'
                          } ${formatOrdinal(focusedSeason.pointA.pos)}${
                            focusedSeason.pointA.pts > 0 ? ` (${focusedSeason.pointA.pts} pts)` : ''
                          }`
                        : 'Not logged'}
                    </strong>
                  </span>
                  <span style={{ color: h2h.colorB }}>
                    {h2h.clubB}:{' '}
                    <strong className="text-white">
                      {focusedSeason.pointB
                        ? `${
                            focusedSeason.pointB.tier === 'premier' ? 'F1' : 'F2'
                          } ${formatOrdinal(focusedSeason.pointB.pos)}${
                            focusedSeason.pointB.pts > 0 ? ` (${focusedSeason.pointB.pts} pts)` : ''
                          }`
                        : 'Not logged'}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSeasonSummary(focusedSeason.seasonIndex)}
                  className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1 text-xs whitespace-nowrap"
                >
                  S{focusedSeason.seasonIndex + 1} Summary
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Shared-Season Battle Ledger */}
        {h2h.sharedSeasons.length > 0 && (
          <div className="pt-3 border-t border-white/10 space-y-2">
            <div className="text-[11px] font-mono-tech uppercase tracking-wider text-white/80">
              Same-Series Season-by-Season Log
            </div>

            {isMobile ? (
              <div className="divide-y divide-white/[0.06] font-mono-tech text-xs tabular-nums">
                {visibleSharedSeasons.map((sh) => (
                  <div key={sh.seasonIndex} className="py-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenSeasonSummary(sh.seasonIndex)}
                      className="font-bold text-white hover:underline whitespace-nowrap"
                    >
                      {sh.szn} ·{' '}
                      <span
                        className="font-normal"
                        style={{
                          color: sh.tier === 'premier' ? 'var(--sw-bright)' : '#f5c542',
                        }}
                      >
                        {sh.tier === 'premier' ? 'F1' : 'F2'}
                      </span>
                    </button>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span style={{ color: h2h.colorA }}>
                        {formatOrdinal(sh.posA)}
                        {sh.ptsA > 0 ? ` (${sh.ptsA})` : ''}
                      </span>
                      <span className="text-white/35">vs</span>
                      <span style={{ color: h2h.colorB }}>
                        {formatOrdinal(sh.posB)}
                        {sh.ptsB > 0 ? ` (${sh.ptsB})` : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse tabular-nums font-mono-tech text-xs">
                  <thead>
                    <tr
                      className="border-b border-white/10 text-[10px] uppercase"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      <th className="py-1.5 pr-3 text-left">Season</th>
                      <th className="py-1.5 px-2 text-left">Series</th>
                      <th className="py-1.5 px-2 text-right">{h2h.clubA}</th>
                      <th className="py-1.5 px-2 text-right">{h2h.clubB}</th>
                      <th className="py-1.5 px-2 text-right">Pts Gap</th>
                      <th className="py-1.5 pl-2 text-right">Higher Finish</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleSharedSeasons.map((sh) => (
                      <tr
                        key={sh.seasonIndex}
                        className="border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.03]"
                      >
                        <td className="py-1.5 pr-3">
                          <button
                            type="button"
                            onClick={() => onOpenSeasonSummary(sh.seasonIndex)}
                            className="font-semibold text-white hover:underline"
                          >
                            {sh.szn}
                          </button>
                        </td>
                        <td
                          className="py-1.5 px-2 font-medium"
                          style={{
                            color: sh.tier === 'premier' ? 'var(--sw-bright)' : '#f5c542',
                          }}
                        >
                          {sh.tier === 'premier' ? 'FIA Formula One' : 'FIA Formula Two'}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right ${
                            sh.higher === 'A' ? 'font-bold text-white' : 'text-white/65'
                          }`}
                        >
                          {formatOrdinal(sh.posA)}
                          {sh.ptsA > 0 ? ` · ${sh.ptsA} pts` : ''}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right ${
                            sh.higher === 'B' ? 'font-bold text-white' : 'text-white/65'
                          }`}
                        >
                          {formatOrdinal(sh.posB)}
                          {sh.ptsB > 0 ? ` · ${sh.ptsB} pts` : ''}
                        </td>
                        <td className="py-1.5 px-2 text-right text-white/80">
                          {sh.ptsA > 0 || sh.ptsB > 0
                            ? sh.ptsDiff === 0
                              ? '0'
                              : sh.ptsDiff > 0
                              ? `+${sh.ptsDiff} A`
                              : `+${Math.abs(sh.ptsDiff)} B`
                            : '—'}
                        </td>
                        <td
                          className="py-1.5 pl-2 text-right font-semibold uppercase"
                          style={{
                            color:
                              sh.higher === 'A'
                                ? h2h.colorA
                                : sh.higher === 'B'
                                ? h2h.colorB
                                : 'var(--sw-muted)',
                          }}
                        >
                          {sh.higher === 'A'
                            ? h2h.clubA
                            : sh.higher === 'B'
                            ? h2h.clubB
                            : 'Tied'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {h2h.sharedSeasons.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllShared((v) => !v)}
                className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                {showAllShared ? (
                  <>
                    Show Latest 8 <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Show All {h2h.sharedSeasons.length} Shared Seasons{' '}
                    <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
