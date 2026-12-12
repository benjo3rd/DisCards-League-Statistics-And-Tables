import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  RefreshCw,
  Search,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AppState, CupBracketRound, CupCompetitionId, LeagueId } from '../types';
import { formatOrdinal } from '../utils/analytics';
import {
  computeOverUnderachievers,
  computePreSeasonForecast,
  type ClubOriginStatus,
  type OverUnderEntry,
  type PowerRankingEntry,
  type ProjectedCupRow,
  type ProjectedLeagueRow,
} from '../utils/predictions';
import { ClubCrest } from './ClubCrest';
import { GroupStagePredictorView } from './GroupStagePredictorView';
import { KnockoutsPredictorView } from './KnockoutsPredictorView';
import { MidSeasonPredictorView } from './MidSeasonPredictorView';
import { TrophyArtwork } from './TrophyArtwork';

interface PredictionsViewProps {
  state: AppState;
  compactTables?: boolean;
  isMobile?: boolean;
  canEdit?: boolean;
  onInspectClub: (clubName: string) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
}

type PredictionViewMode =
  | 'league'
  | 'midseason'
  | 'groups'
  | 'knockouts'
  | 'power'
  | 'overunder'
  | 'heist'
  | 'sprunk';
type CupTierFilter = 'all' | 'premier' | 'championship';

function formatPct(val: number): string {
  if (val <= 0) return '—';
  if (val < 0.1) return '<0.1%';
  return `${val.toFixed(1)}%`;
}

function originLabel(origin: ClubOriginStatus): { text: string; color: string } | null {
  if (origin === 'defending') return { text: 'Defending', color: '#fbbf24' };
  if (origin === 'promoted') return { text: 'Promoted', color: 'var(--sw-promo)' };
  if (origin === 'relegated') return { text: 'Drop Zone', color: 'var(--sw-danger)' };
  return null;
}

export const PredictionsView: React.FC<PredictionsViewProps> = ({
  state,
  compactTables = false,
  isMobile = false,
  canEdit = false,
  onInspectClub,
  onOpenSeasonSummary,
}) => {
  const [viewMode, setViewMode] = useState<PredictionViewMode>('league');
  const [leagueTab, setLeagueTab] = useState<LeagueId>('premier');
  const [cupTierFilter, setCupTierFilter] = useState<CupTierFilter>('all');
  const [powerTierFilter, setPowerTierFilter] = useState<CupTierFilter>('all');
  const [overUnderLeague, setOverUnderLeague] = useState<LeagueId>('premier');
  const [overUnderScope, setOverUnderScope] = useState<'all' | number | null>(null);
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const [simSeed, setSimSeed] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedClub, setExpandedClub] = useState<string | null>(null);
  const [showModelInfo, setShowModelInfo] = useState(false);
  const [useSelfCalibration, setUseSelfCalibration] = useState(true);
  const [handedOffBracket, setHandedOffBracket] = useState<{
    rounds: CupBracketRound[];
    competition: CupCompetitionId;
    sourceLabel: string;
    nonce: number;
  } | null>(null);
  const effectiveSelfCalibration = canEdit ? useSelfCalibration : true;

  const forecast = useMemo(
    () => computePreSeasonForecast(state, selectedSeason, simSeed, effectiveSelfCalibration),
    [state, selectedSeason, simSeed, effectiveSelfCalibration]
  );

  const overUnder = useMemo(
    () =>
      computeOverUnderachievers(
        state,
        overUnderLeague,
        overUnderScope === null ? -1 : overUnderScope,
        effectiveSelfCalibration
      ),
    [state, overUnderLeague, overUnderScope, effectiveSelfCalibration]
  );

  const filteredPowerRows = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return forecast.powerRankings.filter((r) => {
      if (powerTierFilter !== 'all' && r.tier !== powerTierFilter) return false;
      if (q && !r.club.includes(q)) return false;
      return true;
    });
  }, [forecast.powerRankings, powerTierFilter, searchQuery]);

  const filteredOverUnderRows = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    if (!q) return overUnder.entries;
    return overUnder.entries.filter((r) => r.club.includes(q));
  }, [overUnder.entries, searchQuery]);

  const activeLeagueRows = useMemo(() => {
    const base = leagueTab === 'premier' ? forecast.eliteTable : forecast.gellhornTable;
    const q = searchQuery.trim().toUpperCase();
    if (!q) return base;
    return base.filter((r) => r.club.includes(q));
  }, [leagueTab, forecast.eliteTable, forecast.gellhornTable, searchQuery]);

  const activeCupRaw = viewMode === 'heist' ? forecast.heistOdds : forecast.sprunkOdds;

  const activeCupRows = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return activeCupRaw.filter((r) => {
      if (cupTierFilter !== 'all' && r.tier !== cupTierFilter) return false;
      if (q && !r.club.includes(q)) return false;
      return true;
    });
  }, [activeCupRaw, cupTierFilter, searchQuery]);

  const topGellhornCupThreats = useMemo(
    () => activeCupRaw.filter((r) => r.tier === 'championship').slice(0, 5),
    [activeCupRaw]
  );

  const combinedGellhornCupChance = useMemo(() => {
    const sum = activeCupRaw
      .filter((r) => r.tier === 'championship')
      .reduce((acc, r) => acc + r.winPct, 0);
    return Math.round(sum * 10) / 10;
  }, [activeCupRaw]);

  const eliteFav = forecast.eliteTable[0] ?? null;
  const eliteSecond = forecast.eliteTable[1] ?? null;
  const heistFav = forecast.heistOdds[0] ?? null;
  const heistSecond = forecast.heistOdds[1] ?? null;
  const sprunkFav = forecast.sprunkOdds[0] ?? null;
  const sprunkSecond = forecast.sprunkOdds[1] ?? null;

  const maxTitlePct = useMemo(
    () => Math.max(10, ...activeLeagueRows.map((r) => r.titlePct)),
    [activeLeagueRows]
  );
  const maxCupWinPct = useMemo(
    () => Math.max(10, ...activeCupRaw.map((r) => r.winPct)),
    [activeCupRaw]
  );

  if (
    !forecast.hasEnoughData &&
    viewMode !== 'midseason' &&
    viewMode !== 'groups' &&
    viewMode !== 'knockouts'
  ) {
    return (
      <div className="sw-panel p-12 text-center space-y-4">
        <div className="space-y-2">
          <p className="font-display text-xl uppercase text-white">
            No Pre-Season Projection Data Yet
          </p>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--sw-muted)' }}>
            Log at least one season of FIA Formula One or FIA Formula Two tables and trophy finals to generate expected championship tables and all-tier trophy favorites.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('midseason')}
            className="sw-btn-primary px-4 py-2 text-xs"
          >
            Mid-Season Predictor
          </button>
          <button
            type="button"
            onClick={() => setViewMode('groups')}
            className="sw-btn px-4 py-2 text-xs"
          >
            Group Stage Predictor
          </button>
          <button
            type="button"
            onClick={() => setViewMode('knockouts')}
            className="sw-btn px-4 py-2 text-xs"
          >
            Knockouts Predictor
          </button>
        </div>
      </div>
    );
  }

  const fullLeagueCount =
    leagueTab === 'premier' ? forecast.eliteTable.length : forecast.gellhornTable.length;
  const showLeagueActuals =
    leagueTab === 'premier'
      ? forecast.targetCompletion.hasElite
      : forecast.targetCompletion.hasGellhorn;

  const renderPositionDistributionStrip = (row: ProjectedLeagueRow) => {
    const n = row.posDistribution.length;
    if (n === 0) return null;
    const maxP = Math.max(1, ...row.posDistribution);
    return (
      <div
        className="w-[128px] h-4 bg-white/[0.06] rounded-[1px] overflow-hidden flex items-stretch gap-[1px] p-[1px]"
        title={`Expected finish: ${row.meanPos.toFixed(1)} · Most likely: ${formatOrdinal(
          row.posDistribution.indexOf(Math.max(...row.posDistribution)) + 1
        )} (${Math.max(...row.posDistribution).toFixed(1)}%)`}
      >
        {row.posDistribution.map((p, i) => {
          const intensity = p / maxP;
          const pos = i + 1;
          const baseColor =
            pos === 1
              ? `rgba(251, 191, 36, ${p > 0 ? 0.2 + intensity * 0.8 : 0.04})`
              : pos <= 3
              ? `rgba(94, 242, 179, ${p > 0 ? 0.16 + intensity * 0.78 : 0.04})`
              : n >= 6 && pos > n - 3
              ? `rgba(251, 113, 133, ${p > 0 ? 0.16 + intensity * 0.78 : 0.04})`
              : `rgba(255, 255, 255, ${p > 0 ? 0.12 + intensity * 0.65 : 0.03})`;
          return (
            <span
              key={i}
              className="flex-1 h-full block"
              style={{ backgroundColor: baseColor }}
            />
          );
        })}
      </div>
    );
  };

  const renderCupTable = (rows: ProjectedCupRow[], cupId: 'heist' | 'sprunk') => {
    const accent = cupId === 'heist' ? '#fbbf24' : 'var(--sw-promo)';
    const actualWinner =
      cupId === 'heist' ? forecast.actualHeistWinner : forecast.actualSprunkWinner;
    const showCupActuals =
      cupId === 'heist'
        ? forecast.targetCompletion.hasHeist
        : forecast.targetCompletion.hasSprunk;
    const cupFormat = cupId === 'heist' ? forecast.heistFormat : forecast.sprunkFormat;

    return (
      <div className="space-y-5">
        {/* 2-Column Symmetrical Highlights Strip: Top 5 Contenders vs Tier 2 Dark Horses */}
        <div className={`grid grid-cols-1 ${isMobile ? '' : 'lg:grid-cols-2'} gap-5 items-stretch`}>
          <section className="sw-panel overflow-hidden flex flex-col h-full">
            <div
              className="px-5 py-2.5 min-h-[48px] border-b border-white/12 flex items-center justify-between gap-2"
              style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
            >
              <h3 className="font-display text-sm tracking-wider uppercase text-white">
                Top 5 {cupId === 'heist' ? 'FIA WDC Trophy' : '24 Hours of Le Mans'} Favorites
              </h3>
              <span
                className="font-mono-tech text-xs truncate"
                style={{ color: 'var(--sw-muted)' }}
                title={cupFormat.sourceNote}
              >
                {activeCupRaw.length} constructors · {cupFormat.label}
              </span>
            </div>

            <div className="p-5 space-y-3 flex-1">
              {activeCupRaw.slice(0, 5).map((entry, idx) => {
                const widthPct = Math.max(4, Math.round((entry.winPct / maxCupWinPct) * 100));
                return (
                  <div key={entry.club} className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-xs font-mono-tech">
                      <button
                        type="button"
                        onClick={() => onInspectClub(entry.club)}
                        className="flex items-center gap-2 min-w-0 hover:underline text-left"
                      >
                        <span
                          className="w-5 text-[11px] tabular-nums"
                          style={{ color: 'var(--sw-muted)' }}
                        >
                          0{idx + 1}
                        </span>
                        <ClubCrest
                          name={entry.club}
                          clubMeta={state.clubMeta}
                          size={20}
                          className="shrink-0"
                        />
                        <span className="font-bold uppercase text-white truncate">
                          {entry.club}
                        </span>
                        <span
                          className="text-[11px] shrink-0"
                          style={{
                            color:
                              entry.tier === 'premier' ? 'rgba(255,255,255,0.5)' : '#fbbf24',
                          }}
                        >
                          · {entry.tier === 'premier' ? 'F1' : 'F2'}
                        </span>
                      </button>
                      <div className="flex items-center gap-3 shrink-0 tabular-nums">
                        <span className="text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                          Final {formatPct(entry.finalPct)}
                        </span>
                        <span
                          className="font-bold w-12 text-right"
                          style={{ color: idx === 0 ? accent : '#ffffff' }}
                        >
                          {formatPct(entry.winPct)}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full bg-white/[0.08] overflow-hidden rounded-[1px]">
                      <div
                        className="h-full"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: idx === 0 ? accent : 'rgba(255,255,255,0.45)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="sw-panel overflow-hidden flex flex-col h-full">
            <div
              className="px-5 py-2.5 min-h-[48px] border-b border-white/12 flex items-center justify-between gap-2"
              style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
            >
              <h3 className="font-display text-sm tracking-wider uppercase text-white">
                FIA Formula Two Dark Horses (F2)
              </h3>
              <span
                className="font-mono-tech text-xs font-bold tabular-nums"
                style={{ color: '#fbbf24' }}
              >
                F2 Win Share: {formatPct(combinedGellhornCupChance)}
              </span>
            </div>

            <div className="p-5 flex-1 flex flex-col justify-between">
              {topGellhornCupThreats.length === 0 ? (
                <div
                  className="py-8 text-center font-mono-tech text-xs"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  Import an FIA Formula Two Full Table to model F2 dark horses in the trophy draw.
                </div>
              ) : (
                <div className="space-y-3">
                  {topGellhornCupThreats.map((entry, idx) => {
                    const maxT2 = Math.max(1, topGellhornCupThreats[0]?.semiPct || 1);
                    const widthPct = Math.max(4, Math.round((entry.semiPct / maxT2) * 100));
                    return (
                      <div key={entry.club} className="space-y-1">
                        <div className="flex items-center justify-between gap-3 text-xs font-mono-tech">
                          <button
                            type="button"
                            onClick={() => onInspectClub(entry.club)}
                            className="flex items-center gap-2 min-w-0 hover:underline text-left"
                          >
                            <span
                              className="w-5 text-[11px] tabular-nums"
                              style={{ color: 'var(--sw-muted)' }}
                            >
                              0{idx + 1}
                            </span>
                            <ClubCrest
                              name={entry.club}
                              clubMeta={state.clubMeta}
                              size={20}
                              className="shrink-0"
                            />
                            <span className="font-bold uppercase text-white truncate">
                              {entry.club}
                            </span>
                          </button>
                          <div className="flex items-center gap-3 shrink-0 tabular-nums">
                            <span className="text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                              SF {formatPct(entry.semiPct)} · Fin {formatPct(entry.finalPct)}
                            </span>
                            <span className="font-bold w-12 text-right text-[#fbbf24]">
                              {formatPct(entry.winPct)}
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full bg-white/[0.08] overflow-hidden rounded-[1px]">
                          <div
                            className="h-full"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: 'rgba(251, 191, 36, 0.72)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Full Combined-Field Cup Odds Table */}
        <section className={`sw-panel overflow-hidden ${compactTables ? 'compact-table-frame' : ''}`}>
          <div
            className={`${compactTables ? 'px-3 py-2' : 'px-5 py-3'} border-b border-white/12 flex flex-wrap items-center justify-between gap-2.5`}
            style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
          >
            <div className="flex items-center gap-3 flex-wrap">
              <div
                className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
                role="group"
                aria-label="Filter trophy field by championship tier"
              >
                {(
                  [
                    { id: 'all', label: compactTables ? `All (${activeCupRaw.length})` : `All Constructors (${activeCupRaw.length})` },
                    {
                      id: 'premier',
                      label: compactTables
                        ? `F1 (${activeCupRaw.filter((c) => c.tier === 'premier').length})`
                        : `FIA F1 (${activeCupRaw.filter((c) => c.tier === 'premier').length})`,
                    },
                    {
                      id: 'championship',
                      label: compactTables
                        ? `F2 (${activeCupRaw.filter((c) => c.tier === 'championship').length})`
                        : `FIA F2 (${activeCupRaw.filter((c) => c.tier === 'championship').length})`,
                    },
                  ] as const
                ).map((opt) => {
                  const active = cupTierFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCupTierFilter(opt.id)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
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

              {!compactTables && (
                <span
                  className="font-mono-tech text-[11px]"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  {cupFormat.sourceNote}
                </span>
              )}

              {showCupActuals && actualWinner && (
                <button
                  type="button"
                  onClick={() => onOpenSeasonSummary(forecast.targetSeasonIndex)}
                  className="font-mono-tech text-xs hover:underline"
                  style={{ color: 'var(--sw-promo)' }}
                >
                  Actual {forecast.targetSeasonLabel} Winner: {actualWinner}
                </button>
              )}
            </div>

            {!compactTables && (
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter constructor..."
                  className="sw-input w-full pl-8 pr-3 py-1 text-xs"
                />
              </div>
            )}
          </div>

          {isMobile ? (
            <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
              {rows.length === 0 ? (
                <div className="py-10 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                  No constructors match your current filter.
                </div>
              ) : (
                rows.map((row) => {
                  const overallRank = activeCupRaw.findIndex((c) => c.club === row.club) + 1;
                  const barW =
                    row.winPct > 0
                      ? Math.max(2, Math.round((row.winPct / maxCupWinPct) * 100))
                      : 0;
                  return (
                    <button
                      key={row.club}
                      type="button"
                      onClick={() => onInspectClub(row.club)}
                      className="w-full p-3 text-left space-y-1.5 active:bg-[var(--sw-surface-hover)]"
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span
                            className="text-xs font-bold w-5 shrink-0"
                            style={{
                              color:
                                overallRank === 1
                                  ? accent
                                  : overallRank <= 4
                                  ? '#ffffff'
                                  : 'var(--sw-muted)',
                            }}
                          >
                            {String(overallRank).padStart(2, '0')}
                          </span>
                          <ClubCrest
                            name={row.club}
                            clubMeta={state.clubMeta}
                            size={22}
                            className="shrink-0"
                          />
                          <span className="text-xs font-bold uppercase text-white truncate">
                            {row.club}
                          </span>
                          {row.tier === 'championship' && (
                            <span className="text-[10px] font-bold shrink-0 text-[#fbbf24]">F2</span>
                          )}
                          {row.isDefending && (
                            <span className="text-[10px] font-bold shrink-0 text-[#fbbf24]">★</span>
                          )}
                        </div>
                        <span
                          className="text-sm font-bold shrink-0"
                          style={{ color: overallRank === 1 ? accent : '#ffffff' }}
                        >
                          {formatPct(row.winPct)}
                        </span>
                      </div>

                      <div className="h-1.5 w-full bg-white/[0.08] overflow-hidden rounded-[1px]">
                        <div
                          className="h-full"
                          style={{
                            width: `${barW}%`,
                            backgroundColor:
                              overallRank === 1
                                ? accent
                                : row.tier === 'championship'
                                ? 'rgba(251, 191, 36, 0.65)'
                                : 'rgba(255, 255, 255, 0.55)',
                          }}
                        />
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        <span>RTG {row.cupRating.toFixed(1)}</span>
                        <span>·</span>
                        <span>QF {formatPct(row.quarterPct)}</span>
                        <span>·</span>
                        <span>SF {formatPct(row.semiPct)}</span>
                        <span>·</span>
                        <span className="text-white/90">FIN {formatPct(row.finalPct)}</span>
                        {showCupActuals && row.actualResult && (
                          <>
                            <span>·</span>
                            <span
                              className="font-bold"
                              style={{ color: row.actualResult === 'winner' ? accent : '#ffffff' }}
                            >
                              {row.actualResult === 'winner' ? 'Winner' : 'Finalist'}
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono-tech tabular-nums">
              <thead>
                <tr
                  className="border-b border-white/15 text-[11px]"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  <th className={`py-2.5 ${compactTables ? 'px-2.5 w-9' : 'px-4 w-14'} text-left`}>
                    {compactTables ? '#' : 'RNK'}
                  </th>
                  <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-left`}>CONSTRUCTOR</th>
                  {!compactTables && <th className="py-2.5 px-3 text-left">TIER</th>}
                  <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right`}>
                    {compactTables ? 'RTG' : 'RATING'}
                  </th>
                  {!compactTables && <th className="py-2.5 px-3 text-right">HISTORY</th>}
                  {!compactTables && <th className="py-2.5 px-3 text-right">QF %</th>}
                  <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right`}>SF %</th>
                  <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right`}>
                    {compactTables ? 'FIN %' : 'FINAL %'}
                  </th>
                  <th
                    className={`py-2.5 ${compactTables ? 'px-2.5 text-white' : 'px-4 w-56'} text-right`}
                  >
                    {compactTables ? 'WIN %' : 'WIN TROPHY %'}
                  </th>
                  {showCupActuals && (
                    <th className={`py-2.5 ${compactTables ? 'px-2.5' : 'px-4'} text-right`}>
                      {compactTables ? 'ACT' : 'ACTUAL'}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={
                        compactTables
                          ? showCupActuals
                            ? 7
                            : 6
                          : showCupActuals
                          ? 10
                          : 9
                      }
                      className="py-10 text-center text-xs"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      No constructors match your current filter.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const overallRank =
                      activeCupRaw.findIndex((c) => c.club === row.club) + 1;
                    const barW =
                      row.winPct > 0
                        ? Math.max(2, Math.round((row.winPct / maxCupWinPct) * 100))
                        : 0;
                    return (
                      <tr
                        key={row.club}
                        className="border-b border-[var(--sw-dim)] last:border-b-0 hover:bg-[var(--sw-surface-hover)] transition-colors"
                      >
                        <td
                          className={`py-2.5 ${compactTables ? 'px-2.5' : 'px-4'} text-xs font-bold`}
                          style={{
                            color:
                              overallRank === 1
                                ? accent
                                : overallRank <= 4
                                ? '#ffffff'
                                : 'var(--sw-muted)',
                          }}
                        >
                          {String(overallRank).padStart(2, '0')}
                        </td>
                        <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                          <button
                            type="button"
                            onClick={() => onInspectClub(row.club)}
                            className="group flex items-center gap-2 text-left min-w-0"
                          >
                            <ClubCrest
                              name={row.club}
                              clubMeta={state.clubMeta}
                              size={compactTables ? 20 : 22}
                              className="shrink-0"
                            />
                            <span
                              className={`text-xs font-bold uppercase text-white group-hover:underline truncate ${
                                compactTables ? 'max-w-[165px]' : 'max-w-[220px]'
                              }`}
                            >
                              {row.club}
                            </span>
                            {compactTables && row.tier === 'championship' && (
                              <span className="text-[10px] font-bold shrink-0 text-[#fbbf24]">
                                F2
                              </span>
                            )}
                            {row.isDefending && (
                              <span
                                className="text-[10px] font-semibold shrink-0"
                                style={{ color: '#fbbf24' }}
                              >
                                {compactTables ? '★' : '· Holder'}
                              </span>
                            )}
                          </button>
                        </td>
                        {!compactTables && (
                          <td
                            className="py-2.5 px-3 text-xs whitespace-nowrap"
                            style={{
                              color:
                                row.tier === 'premier'
                                  ? 'var(--sw-bright)'
                                  : '#fbbf24',
                            }}
                          >
                            {row.tier === 'premier' ? 'FIA Formula One' : 'FIA Formula Two'}
                          </td>
                        )}
                        <td
                          className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right text-xs text-white/90 whitespace-nowrap`}
                          title={`Cup Rating ${row.cupRating.toFixed(1)} ±${row.ratingUncertainty.toFixed(1)} · Cup Elo ${row.cupEloDelta >= 0 ? '+' : ''}${row.cupEloDelta.toFixed(1)}`}
                        >
                          {row.cupRating.toFixed(1)}
                          {!compactTables && (
                            <span
                              className="ml-1 text-[10px]"
                              style={{ color: 'var(--sw-muted)' }}
                            >
                              ±{row.ratingUncertainty.toFixed(1)}
                            </span>
                          )}
                        </td>
                        {!compactTables && (
                          <td
                            className="py-2.5 px-3 text-right text-xs whitespace-nowrap"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            {row.priorWins > 0
                              ? `${row.priorWins}W · ${row.priorFinals}F`
                              : row.priorFinals > 0
                              ? `${row.priorFinals}F`
                              : '—'}
                          </td>
                        )}
                        {!compactTables && (
                          <td className="py-2.5 px-3 text-right text-xs text-white/75">
                            {formatPct(row.quarterPct)}
                          </td>
                        )}
                        <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right text-xs text-white/85`}>
                          {formatPct(row.semiPct)}
                        </td>
                        <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right text-xs text-white`}>
                          {formatPct(row.finalPct)}
                        </td>
                        <td className={`py-2.5 ${compactTables ? 'px-2.5' : 'px-4'}`}>
                          <div className="flex items-center justify-end gap-2.5">
                            {!compactTables && (
                              <div className="w-28 h-2 bg-white/[0.08] overflow-hidden rounded-[1px]">
                                <div
                                  className="h-full"
                                  style={{
                                    width: `${barW}%`,
                                    backgroundColor:
                                      overallRank === 1
                                        ? accent
                                        : row.tier === 'championship'
                                        ? 'rgba(251, 191, 36, 0.65)'
                                        : 'rgba(255, 255, 255, 0.55)',
                                  }}
                                />
                              </div>
                            )}
                            <span
                              className="text-xs font-bold w-12 text-right"
                              style={{
                                color: overallRank === 1 ? accent : '#ffffff',
                              }}
                            >
                              {formatPct(row.winPct)}
                            </span>
                          </div>
                        </td>
                        {showCupActuals && (
                          <td className={`py-2.5 ${compactTables ? 'px-2.5' : 'px-4'} text-right text-xs font-bold whitespace-nowrap`}>
                            {row.actualResult === 'winner' ? (
                              <span style={{ color: accent }}>{compactTables ? 'W' : 'Winner'}</span>
                            ) : row.actualResult === 'runner_up' ? (
                              <span className="text-white/80">{compactTables ? 'F' : 'Finalist'}</span>
                            ) : (
                              <span style={{ color: 'var(--sw-muted)' }}>—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          )}
        </section>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Competition Selector + Season Target + Re-run Simulations */}
      <div className={`sw-panel ${isMobile ? 'p-3' : 'p-4'} space-y-3`}>
        <div className={isMobile ? 'space-y-2.5' : 'flex flex-wrap items-center justify-between gap-3'}>
          <div
            className={
              isMobile
                ? 'grid grid-cols-2 gap-1 bg-white/[0.07] p-1 rounded-[2px] border border-white/15 w-full'
                : 'inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15 overflow-x-auto max-w-full'
            }
            role="group"
            aria-label="Prediction competition mode"
          >
            {(
              [
                { id: 'league', label: 'Expected Table' },
                { id: 'midseason', label: 'Mid-Season Live' },
                { id: 'groups', label: 'Group Stage' },
                { id: 'knockouts', label: 'Knockouts' },
                { id: 'power', label: 'Power Rankings' },
                { id: 'overunder', label: isMobile ? 'Over / Under' : 'Over / Underachievers' },
                { id: 'heist', label: isMobile ? 'WDC Trophy' : 'FIA WDC Trophy' },
                { id: 'sprunk', label: isMobile ? '24h Le Mans' : '24 Hours of Le Mans' },
              ] as const
            ).map((opt) => {
              const active = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setViewMode(opt.id);
                    setExpandedClub(null);
                  }}
                  className={`${
                    isMobile ? 'px-2 py-2 text-[11px] text-center' : 'px-3 py-1.5 text-xs'
                  } font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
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

          <div className="flex items-center gap-2.5 flex-wrap">
            {viewMode !== 'overunder' &&
              viewMode !== 'midseason' &&
              viewMode !== 'groups' &&
              viewMode !== 'knockouts' &&
              forecast.hasEnoughData && (
              <>
                <label className="inline-flex items-center gap-2 text-xs font-mono-tech">
                  <span style={{ color: 'var(--sw-muted)' }}>Target:</span>
                  <select
                    value={forecast.targetSeasonIndex}
                    onChange={(e) => {
                      setSelectedSeason(Number(e.target.value));
                      setExpandedClub(null);
                    }}
                    className="sw-input px-2.5 py-1.5 text-xs font-semibold"
                  >
                    {[...forecast.availableTargetSeasons].reverse().map((sIdx) => {
                      const comp = forecast.seasonCompletions[sIdx];
                      const statusLabel =
                        comp?.status === 'completed'
                          ? 'Historical Backtest'
                          : comp?.status === 'in_progress'
                            ? `In Progress (${comp.completedCount}/4)`
                            : 'Upcoming Pre-Season';
                      return (
                        <option key={sIdx} value={sIdx}>
                          Season {sIdx + 1} · {statusLabel}
                        </option>
                      );
                    })}
                  </select>
                </label>

                {viewMode !== 'power' && (
                  <button
                    type="button"
                    onClick={() => setSimSeed((s) => s + 1)}
                    className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
                    title="Run a fresh batch of 10,000 Monte Carlo simulations"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    Re-run 10,000 Sims
                  </button>
                )}
              </>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => setShowModelInfo((v) => !v)}
                aria-expanded={showModelInfo}
                className={`sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap ${
                  showModelInfo ? 'bg-white text-[var(--sw-on-primary)] border-white' : ''
                }`}
                title="Inspect self-calibrating model weights and walk-forward backtest accuracy"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                {forecast.calibration.isCalibrated && useSelfCalibration
                  ? `Auto-Tuned (${forecast.calibration.evaluatedSeasons}S)`
                  : 'Model'}
              </button>
            )}
          </div>
        </div>

        {/* Compact 4-Competition Completion Strip while the active season is still In Progress */}
        {viewMode !== 'overunder' &&
          viewMode !== 'midseason' &&
          viewMode !== 'groups' &&
          viewMode !== 'knockouts' &&
          forecast.hasEnoughData &&
          forecast.targetCompletion.status === 'in_progress' && (
            <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 font-mono-tech text-[11px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-bold uppercase tracking-wider text-white">
                  {forecast.targetSeasonLabel} In Progress ({forecast.targetCompletion.completedCount}/4)
                </span>
                {(
                  [
                    { label: 'F1 World', done: forecast.targetCompletion.hasElite },
                    { label: 'FIA F2', done: forecast.targetCompletion.hasGellhorn },
                    { label: 'WDC Trophy', done: forecast.targetCompletion.hasHeist },
                    { label: '24h Le Mans', done: forecast.targetCompletion.hasSprunk },
                  ] as const
                ).map((item) => (
                  <span
                    key={item.label}
                    className="inline-flex items-center gap-1 whitespace-nowrap"
                    style={{
                      color: item.done ? 'var(--sw-promo)' : 'var(--sw-muted)',
                    }}
                  >
                    {item.done ? (
                      <Check className="w-3 h-3 shrink-0" />
                    ) : (
                      <Clock className="w-3 h-3 shrink-0 opacity-70" />
                    )}
                    <span className={item.done ? 'font-semibold' : ''}>{item.label}</span>
                  </span>
                ))}
              </div>
              <span style={{ color: 'var(--sw-muted)' }}>
                Becomes Historical Backtest once all 4 finish
              </span>
            </div>
          )}

        {canEdit && showModelInfo && (
          <div className="pt-3.5 border-t border-white/10 font-mono-tech text-xs space-y-4">
            {/* Top Calibration Mode & Backtest Summary Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-white font-semibold uppercase tracking-wider">
                  Backtest Accuracy Scorecard &amp; Auto-Calibration
                </div>
                <div className="text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                  {forecast.calibration.isCalibrated ? (
                    <>
                      Trained strictly on {forecast.calibration.evaluatedSeasons} prior season
                      {forecast.calibration.evaluatedSeasons === 1 ? '' : 's'} (
                      {forecast.calibration.evaluatedClubSeasons} constructor-seasons
                      {forecast.calibration.evaluatedCupSamples > 0
                        ? ` · ${forecast.calibration.evaluatedCupSamples} trophy ties`
                        : ''}
                      ) with zero future leakage · Draw rate {(forecast.calibration.params.drawRate * 100).toFixed(1)}%
                      {forecast.calibration.empiricalDrawRate !== null
                        ? ` (raw ${(forecast.calibration.empiricalDrawRate * 100).toFixed(1)}%)`
                        : ''}
                      {' · '}GD→PPG {forecast.calibration.params.gdToPpgSlope.toFixed(2)}
                      {forecast.calibration.empiricalGdToPpgSlope !== null
                        ? ` (raw ${forecast.calibration.empiricalGdToPpgSlope.toFixed(2)}${
                            forecast.calibration.gdToPpgR2 !== null
                              ? `, R²=${forecast.calibration.gdToPpgR2.toFixed(2)}`
                              : ''
                          })`
                        : ''}
                      .
                    </>
                  ) : (
                    forecast.calibration.insights[0]
                  )}
                </div>
              </div>

              <div
                className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
                role="group"
                aria-label="Prediction model calibration mode"
              >
                <button
                  type="button"
                  onClick={() => setUseSelfCalibration(true)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-[1px] transition-colors ${
                    useSelfCalibration
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  Auto-Calibrated
                </button>
                <button
                  type="button"
                  onClick={() => setUseSelfCalibration(false)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-[1px] transition-colors ${
                    !useSelfCalibration
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  Static Baseline
                </button>
              </div>
            </div>

            {/* Out-of-Sample Walk-Forward Accuracy KPI Strip */}
            {forecast.calibration.isCalibrated && forecast.calibration.evaluatedClubSeasons > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div className="bg-white/[0.03] border border-white/10 px-3 py-2.5">
                  <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                    Avg Points Error
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-sm font-bold text-white">
                      {forecast.calibration.calibratedPtsMae.toFixed(2)} pts
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                      vs {forecast.calibration.baselinePtsMae.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="bg-white/[0.03] border border-white/10 px-3 py-2.5">
                  <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                    Avg Rank Error
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-sm font-bold text-white">
                      {forecast.calibration.calibratedRankMae.toFixed(2)} pos
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                      vs {forecast.calibration.baselineRankMae.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div
                  className="bg-white/[0.03] border border-white/10 px-3 py-2.5"
                  title="Lower Brier Score means sharper, better-calibrated Title, Top-3, and Drop Zone probabilities"
                >
                  <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                    Prob. Brier Score
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span
                      className="text-sm font-bold"
                      style={{
                        color:
                          forecast.calibration.brierReductionPct > 0
                            ? 'var(--sw-promo)'
                            : '#ffffff',
                      }}
                    >
                      {forecast.calibration.calibratedBrier.toFixed(3)}
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                      {forecast.calibration.brierReductionPct > 0
                        ? `-${forecast.calibration.brierReductionPct.toFixed(1)}%`
                        : `vs ${forecast.calibration.baselineBrier.toFixed(3)}`}
                    </span>
                  </div>
                </div>

                <div className="bg-white/[0.03] border border-white/10 px-3 py-2.5">
                  <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                    Rank Corr. (ρ)
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-sm font-bold" style={{ color: 'var(--sw-promo)' }}>
                      {forecast.calibration.calibratedSpearman.toFixed(2)}
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                      {forecast.calibration.errorReductionPct > 0
                        ? `-${forecast.calibration.errorReductionPct.toFixed(1)}% err`
                        : 'base opt'}
                    </span>
                  </div>
                </div>

                <div className="bg-white/[0.03] border border-white/10 px-3 py-2.5">
                  <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                    Top-3 / Drop Hits
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-sm font-bold text-white">
                      {forecast.calibration.top3HitRate.toFixed(0)}%
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                      / {forecast.calibration.relegationHitRate.toFixed(0)}% drop
                    </span>
                  </div>
                </div>

                <div className="bg-white/[0.03] border border-white/10 px-3 py-2.5">
                  <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                    {forecast.calibration.calibratedCupLogLoss !== null
                      ? 'Champ Top-3 · Cup'
                      : 'Champ In Top 3'}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-sm font-bold text-[#fbbf24]">
                      {forecast.calibration.champInTop3Rate.toFixed(0)}%
                    </span>
                    {forecast.calibration.calibratedCupLogLoss !== null && (
                      <span
                        className="text-[10px]"
                        style={{ color: 'var(--sw-muted)' }}
                        title={`Cup Knockout Log-Loss: ${forecast.calibration.calibratedCupLogLoss.toFixed(3)} vs ${forecast.calibration.baselineCupLogLoss?.toFixed(3) ?? '—'} baseline`}
                      >
                        · LL {forecast.calibration.calibratedCupLogLoss.toFixed(2)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Season-by-Season Walk-Forward Audit Ledger */}
            {forecast.calibration.isCalibrated && forecast.calibration.seasonAudit.length > 0 && (
              <div className="border border-white/10 bg-white/[0.02] overflow-hidden">
                <div className="px-3 py-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-white">
                    Season-by-Season Out-of-Sample Audit
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    Latest {Math.min(6, forecast.calibration.seasonAudit.length)} of{' '}
                    {forecast.calibration.seasonAudit.length} evaluated
                  </span>
                </div>
                {isMobile ? (
                  <div className="divide-y divide-white/[0.06] text-[11px] tabular-nums">
                    {[...forecast.calibration.seasonAudit]
                      .slice(-6)
                      .reverse()
                      .map((audit) => {
                        const hitExactChamp =
                          audit.predictedChamp.toLowerCase() === audit.actualChamp.toLowerCase();
                        return (
                          <div key={`${audit.seasonIndex}-${audit.league}`} className="p-2.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenSeasonSummary(audit.seasonIndex)}
                                className="font-bold text-white hover:underline"
                              >
                                S{audit.seasonIndex + 1} ·{' '}
                                <span
                                  style={{
                                    color:
                                      audit.league === 'premier' ? 'var(--sw-bright)' : '#fbbf24',
                                  }}
                                >
                                  {audit.league === 'premier' ? 'FIA F1' : 'FIA F2'}
                                </span>
                              </button>
                              <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                                MAE {audit.ptsMae.toFixed(1)} · Brier {audit.brierScore.toFixed(2)}
                              </span>
                            </div>
                            <div className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                              Fav: <span className="text-white/80 uppercase">{audit.predictedChamp}</span> ·
                              Act:{' '}
                              <span
                                className="uppercase font-semibold"
                                style={{ color: hitExactChamp ? 'var(--sw-promo)' : '#ffffff' }}
                              >
                                {audit.actualChamp}
                              </span>
                              {audit.actualChampPredRank !== null && ` (#${audit.actualChampPredRank})`}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse tabular-nums text-[11px]">
                      <thead>
                        <tr className="border-b border-white/10 text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                          <th className="py-1.5 px-3 text-left">SZN</th>
                          <th className="py-1.5 px-2 text-left">TIER</th>
                          <th className="py-1.5 px-2 text-left">PRE-SZN FAVORITE</th>
                          <th className="py-1.5 px-2 text-left">ACTUAL CHAMPION</th>
                          <th className="py-1.5 px-2 text-right">PTS MAE</th>
                          <th className="py-1.5 px-2 text-right">RNK MAE</th>
                          <th className="py-1.5 px-2 text-right">BRIER</th>
                          <th className="py-1.5 px-3 text-right">TOP-3 / DROP</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...forecast.calibration.seasonAudit]
                          .slice(-6)
                          .reverse()
                          .map((audit) => {
                            const hitExactChamp =
                              audit.predictedChamp.toLowerCase() === audit.actualChamp.toLowerCase();
                            return (
                              <tr
                                key={`${audit.seasonIndex}-${audit.league}`}
                                className="border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.03]"
                              >
                                <td className="py-1.5 px-3 text-left">
                                  <button
                                    type="button"
                                    onClick={() => onOpenSeasonSummary(audit.seasonIndex)}
                                    className="font-semibold text-white hover:underline"
                                  >
                                    S{audit.seasonIndex + 1}
                                  </button>
                                </td>
                                <td
                                  className="py-1.5 px-2 text-left whitespace-nowrap"
                                  style={{
                                    color:
                                      audit.league === 'premier' ? 'var(--sw-bright)' : '#fbbf24',
                                  }}
                                >
                                  {audit.league === 'premier' ? 'FIA F1' : 'FIA F2'}
                                </td>
                                <td className="py-1.5 px-2 text-left text-white/80 uppercase truncate max-w-[160px]">
                                  {audit.predictedChamp}
                                </td>
                                <td className="py-1.5 px-2 text-left whitespace-nowrap">
                                  <span
                                    className="uppercase font-semibold"
                                    style={{
                                      color: hitExactChamp ? 'var(--sw-promo)' : '#ffffff',
                                    }}
                                  >
                                    {audit.actualChamp}
                                  </span>
                                  {audit.actualChampPredRank !== null && (
                                    <span
                                      className="ml-1.5 text-[10px]"
                                      style={{
                                        color:
                                          audit.actualChampPredRank <= 3
                                            ? 'var(--sw-promo)'
                                            : 'var(--sw-muted)',
                                      }}
                                    >
                                      (pred #{audit.actualChampPredRank})
                                    </span>
                                  )}
                                </td>
                                <td className="py-1.5 px-2 text-right text-white/85">
                                  {audit.ptsMae.toFixed(2)}
                                </td>
                                <td className="py-1.5 px-2 text-right text-white/85">
                                  {audit.rankMae.toFixed(2)}
                                </td>
                                <td className="py-1.5 px-2 text-right text-white/85">
                                  {audit.brierScore.toFixed(3)}
                                </td>
                                <td
                                  className="py-1.5 px-3 text-right whitespace-nowrap"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  {audit.top3Hits}/3 · {audit.relegationHits}/3
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Compact Adaptive Regime Weights (2-4S Auto-Shift) */}
            {forecast.calibration.isCalibrated && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {/* Leagues Regime */}
                <div className="bg-white/[0.025] border border-white/10 px-3 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
                    <span className="text-white font-semibold">Championship Regime</span>
                    <span style={{ color: 'var(--sw-muted)' }}>2–4S Adaptive</span>
                  </div>
                  <div className="h-1.5 w-full flex overflow-hidden rounded-[1px] bg-white/[0.06]">
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.leagueWeights.multiSeason * 100)}%`,
                        backgroundColor: 'var(--sw-promo)',
                      }}
                    />
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.leagueWeights.momentum * 100)}%`,
                        backgroundColor: '#fbbf24',
                      }}
                    />
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.leagueWeights.parity * 100)}%`,
                        backgroundColor: 'rgba(255,255,255,0.4)',
                      }}
                    />
                  </div>
                  <div className="text-[10px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                    Power {Math.round(forecast.calibration.leagueWeights.multiSeason * 100)}% · Form{' '}
                    {Math.round(forecast.calibration.leagueWeights.momentum * 100)}% · Parity{' '}
                    {Math.round(forecast.calibration.leagueWeights.parity * 100)}%
                  </div>
                </div>

                {/* Leonida State Heist Regime */}
                <div className="bg-white/[0.025] border border-white/10 px-3 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
                    <span className="font-semibold text-[#fbbf24]">WDC Trophy Regime</span>
                    <span style={{ color: 'var(--sw-muted)' }}>
                      ±{forecast.calibration.heistConfig.matchChaosSigma.toFixed(1)} chaos
                    </span>
                  </div>
                  <div className="h-1.5 w-full flex overflow-hidden rounded-[1px] bg-white/[0.06]">
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.heistConfig.weights.leaguePower * 100)}%`,
                        backgroundColor: 'rgba(255,255,255,0.72)',
                      }}
                    />
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.heistConfig.weights.cupSpecialist * 100)}%`,
                        backgroundColor: '#fbbf24',
                      }}
                    />
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.heistConfig.weights.momentum * 100)}%`,
                        backgroundColor: 'var(--sw-promo)',
                      }}
                    />
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.heistConfig.weights.parity * 100)}%`,
                        backgroundColor: 'rgba(251, 113, 133, 0.75)',
                      }}
                    />
                  </div>
                  <div className="text-[10px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                    Lge {Math.round(forecast.calibration.heistConfig.weights.leaguePower * 100)}% · Spec{' '}
                    {Math.round(forecast.calibration.heistConfig.weights.cupSpecialist * 100)}% · Mom{' '}
                    {Math.round(forecast.calibration.heistConfig.weights.momentum * 100)}% · Par{' '}
                    {Math.round(forecast.calibration.heistConfig.weights.parity * 100)}%
                  </div>
                </div>

                {/* Sprunk Cup Regime */}
                <div className="bg-white/[0.025] border border-white/10 px-3 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
                    <span className="font-semibold" style={{ color: 'var(--sw-promo)' }}>
                      24h Le Mans Regime
                    </span>
                    <span style={{ color: 'var(--sw-muted)' }}>
                      ±{forecast.calibration.sprunkConfig.matchChaosSigma.toFixed(1)} chaos
                    </span>
                  </div>
                  <div className="h-1.5 w-full flex overflow-hidden rounded-[1px] bg-white/[0.06]">
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.sprunkConfig.weights.leaguePower * 100)}%`,
                        backgroundColor: 'rgba(255,255,255,0.72)',
                      }}
                    />
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.sprunkConfig.weights.cupSpecialist * 100)}%`,
                        backgroundColor: 'var(--sw-promo)',
                      }}
                    />
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.sprunkConfig.weights.momentum * 100)}%`,
                        backgroundColor: '#fbbf24',
                      }}
                    />
                    <span
                      style={{
                        width: `${Math.round(forecast.calibration.sprunkConfig.weights.parity * 100)}%`,
                        backgroundColor: 'rgba(251, 113, 133, 0.75)',
                      }}
                    />
                  </div>
                  <div className="text-[10px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                    Lge {Math.round(forecast.calibration.sprunkConfig.weights.leaguePower * 100)}% · Spec{' '}
                    {Math.round(forecast.calibration.sprunkConfig.weights.cupSpecialist * 100)}% · Mom{' '}
                    {Math.round(forecast.calibration.sprunkConfig.weights.momentum * 100)}% · Par{' '}
                    {Math.round(forecast.calibration.sprunkConfig.weights.parity * 100)}%
                  </div>
                </div>
              </div>
            )}

            {/* Compact Cup & UCL Out-of-Sample Backtest Ledger */}
            {forecast.calibration.isCalibrated && forecast.calibration.cupAudit.length > 0 && (
              <div className="border border-white/10 bg-white/[0.02] overflow-hidden">
                <div className="px-3 py-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-white">
                    Trophy &amp; WDC Out-of-Sample Audit
                  </span>
                  <span className="text-[10px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                    Latest {Math.min(6, forecast.calibration.cupAudit.length)} of{' '}
                    {forecast.calibration.cupAudit.length} evaluated
                  </span>
                </div>
                {isMobile ? (
                  <div className="divide-y divide-white/[0.06] text-[11px] tabular-nums">
                    {forecast.calibration.cupAudit.slice(0, 6).map((audit) => {
                      const hitExact =
                        audit.predictedFav.toLowerCase() === audit.actualWinner.toLowerCase();
                      return (
                        <div key={`${audit.seasonIndex}-${audit.cupType}`} className="p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenSeasonSummary(audit.seasonIndex)}
                              className="font-bold text-white hover:underline"
                            >
                              S{audit.seasonIndex + 1} ·{' '}
                              <span
                                style={{
                                  color: audit.cupType === 'heist' ? '#fbbf24' : 'var(--sw-promo)',
                                }}
                              >
                                {audit.cupType === 'heist' ? 'WDC' : 'Le Mans'}
                              </span>
                            </button>
                            <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                              LL {audit.matchLogLoss !== null ? audit.matchLogLoss.toFixed(2) : '—'}
                            </span>
                          </div>
                          <div className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                            Fav: <span className="text-white/80 uppercase">{audit.predictedFav}</span> ({audit.predictedFavWinPct.toFixed(1)}%) · Win:{' '}
                            <span
                              className="uppercase font-semibold"
                              style={{ color: hitExact ? 'var(--sw-promo)' : '#ffffff' }}
                            >
                              {audit.actualWinner}
                            </span>
                            {audit.actualWinnerPredRank !== null && ` (#${audit.actualWinnerPredRank})`}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse tabular-nums text-[11px]">
                      <thead>
                        <tr className="border-b border-white/10 text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                          <th className="py-1.5 px-3 text-left">SZN</th>
                          <th className="py-1.5 px-2 text-left">COMPETITION</th>
                          <th className="py-1.5 px-2 text-left">PRE-CUP FAVORITE</th>
                          <th className="py-1.5 px-2 text-left">ACTUAL WINNER</th>
                          <th className="py-1.5 px-3 text-right">MATCH LL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {forecast.calibration.cupAudit.slice(0, 6).map((audit) => {
                          const hitExact =
                            audit.predictedFav.toLowerCase() === audit.actualWinner.toLowerCase();
                          return (
                            <tr
                              key={`${audit.seasonIndex}-${audit.cupType}`}
                              className="border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.03]"
                            >
                              <td className="py-1.5 px-3 text-left">
                                <button
                                  type="button"
                                  onClick={() => onOpenSeasonSummary(audit.seasonIndex)}
                                  className="font-semibold text-white hover:underline"
                                >
                                  S{audit.seasonIndex + 1}
                                </button>
                              </td>
                              <td
                                className="py-1.5 px-2 text-left whitespace-nowrap"
                                style={{
                                  color: audit.cupType === 'heist' ? '#fbbf24' : 'var(--sw-promo)',
                                }}
                              >
                                {audit.cupType === 'heist' ? 'FIA WDC Trophy' : '24 Hours of Le Mans'}
                              </td>
                              <td className="py-1.5 px-2 text-left text-white/80 uppercase truncate max-w-[180px]">
                                {audit.predictedFav}{' '}
                                <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                                  ({audit.predictedFavWinPct.toFixed(1)}%)
                                </span>
                              </td>
                              <td className="py-1.5 px-2 text-left whitespace-nowrap">
                                <span
                                  className="uppercase font-semibold"
                                  style={{ color: hitExact ? 'var(--sw-promo)' : '#ffffff' }}
                                >
                                  {audit.actualWinner}
                                </span>
                                {audit.actualWinnerPredRank !== null && (
                                  <span
                                    className="ml-1.5 text-[10px]"
                                    style={{
                                      color:
                                        audit.actualWinnerPredRank <= 5
                                          ? 'var(--sw-promo)'
                                          : 'var(--sw-muted)',
                                    }}
                                  >
                                    (pred #{audit.actualWinnerPredRank})
                                  </span>
                                )}
                              </td>
                              <td className="py-1.5 px-3 text-right text-white/85">
                                {audit.matchLogLoss !== null ? audit.matchLogLoss.toFixed(3) : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Learned Parameter Shifts Grid */}
            {forecast.calibration.isCalibrated && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {forecast.calibration.paramDeltas.map((p) => {
                  const diff = p.learnedValue - p.defaultValue;
                  const changed = Math.abs(diff) >= Math.pow(10, -p.decimals) * 0.5;
                  return (
                    <div
                      key={p.key}
                      className="bg-white/[0.025] border border-white/10 px-2.5 py-2 tabular-nums"
                    >
                      <div className="text-[10px] uppercase truncate" style={{ color: 'var(--sw-muted)' }}>
                        {p.label}
                      </div>
                      <div className="mt-0.5 flex items-baseline justify-between gap-1">
                        <span
                          className="text-xs font-bold"
                          style={{ color: changed ? 'var(--sw-promo)' : '#ffffff' }}
                        >
                          {p.learnedValue.toFixed(p.decimals)}
                          {p.suffix ?? ''}
                        </span>
                        <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                          {changed ? `(${p.defaultValue.toFixed(p.decimals)})` : 'base'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Learned Insights & Simulation Summary */}
            <div
              className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 leading-relaxed"
              style={{ color: 'var(--sw-muted)' }}
            >
              <div className="space-y-1">
                <div className="text-white font-semibold">Auto-Detected Championship &amp; Trophy DNA:</div>
                <ul className="space-y-1 list-disc list-inside">
                  {forecast.calibration.insights.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1">
                <div className="text-white font-semibold">How Adaptive Engine v4 Works:</div>
                <p>
                  Runs competing forecasting experts simultaneously—Championship Power, decoupled Pure Trophy
                  Specialist Elo (never reset by championship standings), Recent Momentum, and Flat
                  Parity—and continuously shifts weight over a 2–4 season horizon based on strict
                  out-of-sample accuracy across standings tables, group exits, knockout ties, and
                  trophy winners. Empirically fits the archive&apos;s own GD→PPG scoring curve, scales
                  promotion and Drop Zone transitions by finish margin and prior F1 pedigree,
                  and applies independent per-match chaos shocks to prevent overconfident trophy
                  favorites.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3-Column Symmetrical Pre-Season Favorites Hero Strip (Expected Table & Cup views) */}
      {(viewMode === 'league' || viewMode === 'heist' || viewMode === 'sprunk') && (
      <div className={`grid grid-cols-1 ${isMobile ? '' : 'md:grid-cols-3'} gap-4 items-stretch`}>
        {/* Card 1: Vice City Elite Favorite */}
        <button
          type="button"
          onClick={() => {
            setViewMode('league');
            setLeagueTab('premier');
          }}
          className={`sw-panel p-4 text-left flex flex-col justify-between gap-3 transition-colors hover:bg-[var(--sw-surface-hover)] ${
            viewMode === 'league' && leagueTab === 'premier' ? 'ring-1 ring-white/40' : ''
          }`}
        >
          <div className="flex items-baseline justify-between gap-2 w-full">
            <span className="font-display text-xs tracking-wider uppercase text-white">
              {forecast.targetSeasonLabel} F1 World Favorite
            </span>
            {eliteFav && (
              <span className="font-mono-tech text-xs font-bold tabular-nums text-[#fbbf24]">
                {formatPct(eliteFav.titlePct)} Title
              </span>
            )}
          </div>

          {eliteFav ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ClubCrest
                    name={eliteFav.club}
                    clubMeta={state.clubMeta}
                    size={40}
                    className="shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-mono-tech text-sm font-bold uppercase text-white truncate">
                      {eliteFav.club}
                    </div>
                    <div className="font-mono-tech text-xs tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                      {eliteFav.expectedPts.toFixed(1)} xPts · Rating {eliteFav.powerRating.toFixed(1)}
                    </div>
                  </div>
                </div>
                <div className="shrink-0">
                  <TrophyArtwork
                    competitionId="elite"
                    seasonLabel={`S${forecast.targetSeasonIndex + 1}`}
                    size={42}
                  />
                </div>
              </div>

              <div
                className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 font-mono-tech text-[11px] tabular-nums"
                style={{ color: 'var(--sw-muted)' }}
              >
                <span className="truncate">
                  2nd: <strong className="text-white/85">{eliteSecond?.club ?? '—'}</strong>
                </span>
                <span className="shrink-0">
                  {eliteSecond ? `${eliteSecond.expectedPts.toFixed(1)} xPts · ${formatPct(eliteSecond.titlePct)}` : ''}
                </span>
              </div>
            </>
          ) : (
            <div className="py-4 font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
              No F1 constructors available
            </div>
          )}
        </button>

        {/* Card 2: FIA WDC Trophy Favorite */}
        <button
          type="button"
          onClick={() => setViewMode('heist')}
          className={`sw-panel p-4 text-left flex flex-col justify-between gap-3 transition-colors hover:bg-[var(--sw-surface-hover)] ${
            viewMode === 'heist' ? 'ring-1 ring-[#fbbf24]/50' : ''
          }`}
        >
          <div className="flex items-baseline justify-between gap-2 w-full">
            <span className="font-display text-xs tracking-wider uppercase text-[#fbbf24]">
              {forecast.targetSeasonLabel} WDC Trophy Favorite
            </span>
            {heistFav && (
              <span className="font-mono-tech text-xs font-bold tabular-nums text-[#fbbf24]">
                {formatPct(heistFav.winPct)} Win
              </span>
            )}
          </div>

          {heistFav ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ClubCrest
                    name={heistFav.club}
                    clubMeta={state.clubMeta}
                    size={40}
                    className="shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-mono-tech text-sm font-bold uppercase text-white truncate">
                      {heistFav.club}
                    </div>
                    <div className="font-mono-tech text-xs tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                      Final {formatPct(heistFav.finalPct)} · {forecast.heistOdds.length}-constructor field
                    </div>
                  </div>
                </div>
                <div className="shrink-0">
                  <TrophyArtwork
                    competitionId="heist"
                    seasonLabel={`S${forecast.targetSeasonIndex + 1}`}
                    size={42}
                  />
                </div>
              </div>

              <div
                className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 font-mono-tech text-[11px] tabular-nums"
                style={{ color: 'var(--sw-muted)' }}
              >
                <span className="truncate">
                  2nd: <strong className="text-white/85">{heistSecond?.club ?? '—'}</strong>
                </span>
                <span className="shrink-0">
                  {heistSecond ? `${formatPct(heistSecond.winPct)} Win` : ''}
                </span>
              </div>
            </>
          ) : (
            <div className="py-4 font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
              No trophy entrants available
            </div>
          )}
        </button>

        {/* Card 3: 24 Hours of Le Mans Favorite */}
        <button
          type="button"
          onClick={() => setViewMode('sprunk')}
          className={`sw-panel p-4 text-left flex flex-col justify-between gap-3 transition-colors hover:bg-[var(--sw-surface-hover)] ${
            viewMode === 'sprunk' ? 'ring-1 ring-[var(--sw-promo)]/50' : ''
          }`}
        >
          <div className="flex items-baseline justify-between gap-2 w-full">
            <span
              className="font-display text-xs tracking-wider uppercase"
              style={{ color: 'var(--sw-promo)' }}
            >
              {forecast.targetSeasonLabel} 24h Le Mans Favorite
            </span>
            {sprunkFav && (
              <span
                className="font-mono-tech text-xs font-bold tabular-nums"
                style={{ color: 'var(--sw-promo)' }}
              >
                {formatPct(sprunkFav.winPct)} Win
              </span>
            )}
          </div>

          {sprunkFav ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ClubCrest
                    name={sprunkFav.club}
                    clubMeta={state.clubMeta}
                    size={40}
                    className="shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-mono-tech text-sm font-bold uppercase text-white truncate">
                      {sprunkFav.club}
                    </div>
                    <div className="font-mono-tech text-xs tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                      Final {formatPct(sprunkFav.finalPct)} · {forecast.sprunkOdds.length}-constructor field
                    </div>
                  </div>
                </div>
                <div className="shrink-0">
                  <TrophyArtwork
                    competitionId="sprunk"
                    seasonLabel={`S${forecast.targetSeasonIndex + 1}`}
                    size={42}
                  />
                </div>
              </div>

              <div
                className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 font-mono-tech text-[11px] tabular-nums"
                style={{ color: 'var(--sw-muted)' }}
              >
                <span className="truncate">
                  2nd: <strong className="text-white/85">{sprunkSecond?.club ?? '—'}</strong>
                </span>
                <span className="shrink-0">
                  {sprunkSecond ? `${formatPct(sprunkSecond.winPct)} Win` : ''}
                </span>
              </div>
            </>
          ) : (
            <div className="py-4 font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
              No trophy entrants available
            </div>
          )}
        </button>
      </div>
      )}

      {/* Main Content Area */}
      {viewMode === 'league' ? (
        <section className={`sw-panel overflow-hidden ${compactTables ? 'compact-table-frame' : ''}`}>
          <div
            className="px-5 py-3 border-b border-white/12 flex flex-wrap items-center justify-between gap-3"
            style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
          >
            <div className="flex items-center gap-3 flex-wrap">
              <div
                className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
                role="group"
                aria-label="Expected table championship tier"
              >
                {(
                  [
                    { id: 'premier', label: `FIA Formula One (${forecast.eliteTable.length})` },
                    {
                      id: 'championship',
                      label: `FIA Formula Two (${forecast.gellhornTable.length})`,
                    },
                  ] as const
                ).map((opt) => {
                  const active = leagueTab === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setLeagueTab(opt.id);
                        setExpandedClub(null);
                      }}
                      className={`px-3 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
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
            </div>

            {!compactTables && (
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter constructor..."
                  className="sw-input w-full pl-8 pr-3 py-1 text-xs"
                />
              </div>
            )}
          </div>

          {isMobile ? (
            <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
              {activeLeagueRows.length === 0 ? (
                <div className="py-10 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                  {leagueTab === 'championship' && forecast.gellhornTable.length === 0
                    ? 'No FIA Formula Two constructors logged yet.'
                    : 'No constructors match your filter.'}
                </div>
              ) : (
                activeLeagueRows.map((row) => {
                  const isExpanded = expandedClub === row.club;
                  const origin = originLabel(row.origin);
                  const isTitleSlot = row.expectedPos === 1;
                  const isTop3Slot = row.expectedPos <= 3;
                  const isRelSlot =
                    fullLeagueCount >= 6 && row.expectedPos > fullLeagueCount - 3;

                  return (
                    <div key={row.club}>
                      <div
                        onClick={() =>
                          setExpandedClub((prev) => (prev === row.club ? null : row.club))
                        }
                        className="p-3 space-y-1.5 cursor-pointer active:bg-[var(--sw-surface-hover)]"
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              className="text-xs font-bold w-5 shrink-0"
                              style={{
                                color: isTitleSlot
                                  ? '#fbbf24'
                                  : isTop3Slot
                                  ? 'var(--sw-promo)'
                                  : isRelSlot
                                  ? 'var(--sw-danger)'
                                  : 'var(--sw-muted)',
                              }}
                            >
                              {String(row.expectedPos).padStart(2, '0')}
                            </span>
                            <ClubCrest
                              name={row.club}
                              clubMeta={state.clubMeta}
                              size={22}
                              className="shrink-0"
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectClub(row.club);
                              }}
                              className="text-xs font-bold uppercase text-white hover:underline truncate text-left"
                            >
                              {row.club}
                            </button>
                            {origin && (
                              <span
                                className="text-[10px] font-bold shrink-0"
                                style={{ color: origin.color }}
                              >
                                {origin.text === 'Defending'
                                  ? '★'
                                  : origin.text === 'Promoted'
                                  ? '↑'
                                  : '↓'}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-sm font-bold text-white">
                              {row.expectedPts.toFixed(1)}
                            </span>
                            <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                              xPts
                            </span>
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5 text-white/60" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-white/35" />
                            )}
                          </div>
                        </div>

                        <div
                          className="pl-7 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]"
                          style={{ color: 'var(--sw-muted)' }}
                        >
                          <span>PWR {row.powerRating.toFixed(1)}</span>
                          <span>·</span>
                          <span
                            style={{
                              color: row.titlePct >= 10 ? '#fbbf24' : 'var(--sw-bright)',
                            }}
                          >
                            Title {formatPct(row.titlePct)}
                          </span>
                          <span>·</span>
                          <span
                            style={{
                              color:
                                row.top3Pct >= 40
                                  ? 'var(--sw-promo)'
                                  : 'rgba(255,255,255,0.8)',
                            }}
                          >
                            {leagueTab === 'premier' ? 'Top3' : 'Pro'} {formatPct(row.top3Pct)}
                          </span>
                          <span>·</span>
                          <span
                            style={{
                              color:
                                row.relegationPct >= 30
                                  ? 'var(--sw-danger)'
                                  : 'rgba(255,255,255,0.7)',
                            }}
                          >
                            {leagueTab === 'premier' ? 'Drop' : 'Bot3'}{' '}
                            {formatPct(row.relegationPct)}
                          </span>
                          {showLeagueActuals && row.actualPos !== null && (
                            <>
                              <span>·</span>
                              <span className="text-white font-semibold">
                                Act {formatOrdinal(row.actualPos)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="px-3 pb-3 pt-2 bg-black/25 border-t border-white/10 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span style={{ color: 'var(--sw-muted)' }}>
                              Mean Pos {row.meanPos.toFixed(1)} · ±{row.ratingUncertainty.toFixed(1)} σ
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectClub(row.club);
                              }}
                              className="text-white/85 hover:underline shrink-0"
                            >
                              Dossier →
                            </button>
                          </div>
                          <div
                            className="grid gap-1 items-end pt-1"
                            style={{
                              gridTemplateColumns: `repeat(${row.posDistribution.length}, minmax(0, 1fr))`,
                            }}
                          >
                            {row.posDistribution.map((pct, i) => {
                              const pos = i + 1;
                              const maxPosP = Math.max(1, ...row.posDistribution);
                              const hPx =
                                pct > 0 ? Math.max(4, Math.round((pct / maxPosP) * 44)) : 2;
                              const barColor =
                                pos === 1
                                  ? '#fbbf24'
                                  : pos <= 3
                                  ? 'var(--sw-promo)'
                                  : row.posDistribution.length >= 6 &&
                                    pos > row.posDistribution.length - 3
                                  ? 'var(--sw-danger)'
                                  : 'rgba(255,255,255,0.6)';
                              return (
                                <div key={pos} className="flex flex-col items-center gap-0.5 min-w-0">
                                  <span className="text-[8px] tabular-nums leading-none text-white/75">
                                    {pct >= 1 ? `${Math.round(pct)}` : pct > 0 ? '<1' : ''}
                                  </span>
                                  <div className="w-full h-[46px] flex items-end bg-white/[0.04] rounded-[1px]">
                                    <div
                                      className="w-full rounded-[1px]"
                                      style={{
                                        height: `${hPx}px`,
                                        backgroundColor:
                                          pct > 0 ? barColor : 'rgba(255,255,255,0.06)',
                                      }}
                                    />
                                  </div>
                                  <span className="text-[8px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                                    {pos}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono-tech tabular-nums">
              <thead>
                <tr
                  className="border-b border-white/15 text-[11px]"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  <th className={`py-2.5 ${compactTables ? 'px-2 w-10' : 'px-4 w-16'} text-left`}>
                    {compactTables ? '#' : 'EXP'}
                  </th>
                  <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-left`}>CONSTRUCTOR</th>
                  <th className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-2.5'} text-right`}>PWR</th>
                  <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right text-white`}>xPTS</th>
                  <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3 w-40'} text-right`}>
                    {compactTables ? 'TITLE' : 'TITLE %'}
                  </th>
                  <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3 w-36'} text-right`}>
                    {leagueTab === 'premier'
                      ? compactTables
                        ? 'TOP 3'
                        : 'TOP 3 %'
                      : compactTables
                      ? 'PROMO'
                      : 'PROMO %'}
                  </th>
                  <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3 w-36'} text-right`}>
                    {leagueTab === 'premier'
                      ? compactTables
                        ? 'DROP'
                        : 'DROP ZONE %'
                      : compactTables
                      ? 'BOT 3'
                      : 'BOTTOM 3 %'}
                  </th>
                  {!compactTables && (
                    <th className="py-2.5 px-4 text-right w-40">FINISH SPREAD</th>
                  )}
                  {showLeagueActuals && (
                    <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-4'} text-right`}>
                      {compactTables ? 'ACT' : 'ACTUAL'}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {activeLeagueRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={
                        compactTables
                          ? showLeagueActuals
                            ? 8
                            : 7
                          : showLeagueActuals
                          ? 9
                          : 8
                      }
                      className="py-10 text-center text-xs"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      {leagueTab === 'championship' && forecast.gellhornTable.length === 0
                        ? 'No FIA Formula Two constructors logged yet. Import a Full Table or add constructors in Paddock Registry.'
                        : 'No constructors match your filter.'}
                    </td>
                  </tr>
                ) : (
                  activeLeagueRows.map((row) => {
                    const isExpanded = expandedClub === row.club;
                    const origin = originLabel(row.origin);
                    const isTitleSlot = row.expectedPos === 1;
                    const isTop3Slot = row.expectedPos <= 3;
                    const isRelSlot =
                      fullLeagueCount >= 6 && row.expectedPos > fullLeagueCount - 3;
                    const showTop3Divider =
                      !searchQuery && row.expectedPos === 3 && fullLeagueCount > 4;
                    const showRelDivider =
                      !searchQuery &&
                      fullLeagueCount >= 6 &&
                      row.expectedPos === fullLeagueCount - 3;

                    const titleBarW =
                      row.titlePct > 0
                        ? Math.max(2, Math.round((row.titlePct / maxTitlePct) * 100))
                        : 0;
                    const top3BarW = Math.min(100, Math.round(row.top3Pct));
                    const relBarW = Math.min(100, Math.round(row.relegationPct));

                    return (
                      <React.Fragment key={row.club}>
                        <tr
                          onClick={() =>
                            setExpandedClub((prev) => (prev === row.club ? null : row.club))
                          }
                          className={`cursor-pointer hover:bg-[var(--sw-surface-hover)] transition-colors ${
                            showTop3Divider
                              ? 'border-b-2 border-[var(--sw-promo)]/35'
                              : showRelDivider
                              ? 'border-b-2 border-[var(--sw-danger)]/35'
                              : 'border-b border-[var(--sw-dim)]'
                          }`}
                        >
                          <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-4'} text-xs font-bold whitespace-nowrap`}>
                            <span className="inline-flex items-center gap-1">
                              {!compactTables &&
                                (isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5 text-white/60" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5 text-white/35" />
                                ))}
                              <span
                                style={{
                                  color: isTitleSlot
                                    ? '#fbbf24'
                                    : isTop3Slot
                                    ? 'var(--sw-promo)'
                                    : isRelSlot
                                    ? 'var(--sw-danger)'
                                    : 'var(--sw-muted)',
                                }}
                              >
                                {String(row.expectedPos).padStart(2, '0')}
                              </span>
                            </span>
                          </td>

                          <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                            <div className="flex items-center gap-2 min-w-0">
                              <ClubCrest
                                name={row.club}
                                clubMeta={state.clubMeta}
                                size={compactTables ? 20 : 22}
                                className="shrink-0"
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspectClub(row.club);
                                }}
                                className={`text-xs font-bold uppercase text-white hover:underline truncate text-left ${
                                  compactTables ? 'max-w-[155px]' : 'max-w-[220px]'
                                }`}
                              >
                                {row.club}
                              </button>
                              {origin && (
                                <span
                                  className="text-[10px] font-semibold shrink-0"
                                  style={{ color: origin.color }}
                                >
                                  {compactTables
                                    ? origin.text === 'Defending'
                                      ? '★'
                                      : origin.text === 'Promoted'
                                      ? '↑'
                                      : '↓'
                                    : `· ${origin.text}`}
                                </span>
                              )}
                            </div>
                          </td>

                          <td
                            className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-2.5'} text-right text-xs whitespace-nowrap`}
                            title={`Power Rating ${row.powerRating.toFixed(1)} ±${row.ratingUncertainty.toFixed(1)} Bayesian uncertainty (wider ±σ reflects fewer logged seasons, volatility, or tier transitions)`}
                          >
                            <span className="inline-flex items-center justify-end gap-1 text-white/85">
                              {row.powerRating.toFixed(1)}
                              {!compactTables && (
                                <span
                                  className="text-[10px]"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  ±{row.ratingUncertainty.toFixed(1)}
                                </span>
                              )}
                              {!compactTables &&
                                (row.formDelta >= 2.2 ? (
                                  <TrendingUp
                                    className="w-3 h-3"
                                    style={{ color: 'var(--sw-promo)' }}
                                  />
                                ) : row.formDelta <= -2.2 ? (
                                  <TrendingDown
                                    className="w-3 h-3"
                                    style={{ color: 'var(--sw-danger)' }}
                                  />
                                ) : (
                                  <span className="w-3 inline-block" />
                                ))}
                            </span>
                          </td>

                          <td className={`py-2.5 ${compactTables ? 'px-2 text-xs' : 'px-3 text-sm'} text-right font-bold text-white`}>
                            {row.expectedPts.toFixed(1)}
                          </td>

                          <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                            <div className="flex items-center justify-end gap-2">
                              {!compactTables && (
                                <div className="w-16 h-1.5 bg-white/[0.08] overflow-hidden rounded-[1px]">
                                  <div
                                    className="h-full"
                                    style={{
                                      width: `${titleBarW}%`,
                                      backgroundColor: '#fbbf24',
                                    }}
                                  />
                                </div>
                              )}
                              <span
                                className="text-xs font-semibold w-11 text-right"
                                style={{
                                  color: row.titlePct >= 10 ? '#fbbf24' : 'var(--sw-bright)',
                                }}
                              >
                                {formatPct(row.titlePct)}
                              </span>
                            </div>
                          </td>

                          <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                            <div className="flex items-center justify-end gap-2">
                              {!compactTables && (
                                <div className="w-14 h-1.5 bg-white/[0.08] overflow-hidden rounded-[1px]">
                                  <div
                                    className="h-full"
                                    style={{
                                      width: `${top3BarW}%`,
                                      backgroundColor: 'var(--sw-promo)',
                                    }}
                                  />
                                </div>
                              )}
                              <span
                                className="text-xs w-11 text-right"
                                style={{
                                  color:
                                    row.top3Pct >= 40 ? 'var(--sw-promo)' : 'rgba(255,255,255,0.8)',
                                }}
                              >
                                {formatPct(row.top3Pct)}
                              </span>
                            </div>
                          </td>

                          <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                            <div className="flex items-center justify-end gap-2">
                              {!compactTables && (
                                <div className="w-14 h-1.5 bg-white/[0.08] overflow-hidden rounded-[1px]">
                                  <div
                                    className="h-full"
                                    style={{
                                      width: `${relBarW}%`,
                                      backgroundColor: 'var(--sw-danger)',
                                    }}
                                  />
                                </div>
                              )}
                              <span
                                className="text-xs w-11 text-right"
                                style={{
                                  color:
                                    row.relegationPct >= 30
                                      ? 'var(--sw-danger)'
                                      : 'rgba(255,255,255,0.75)',
                                }}
                              >
                                {formatPct(row.relegationPct)}
                              </span>
                            </div>
                          </td>

                          {!compactTables && (
                            <td className="py-2.5 px-4">
                              <div className="flex justify-end">
                                {renderPositionDistributionStrip(row)}
                              </div>
                            </td>
                          )}

                          {showLeagueActuals && (
                            <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-4'} text-right text-xs whitespace-nowrap`}>
                              {row.actualPos !== null ? (
                                <span className="text-white font-semibold">
                                  {formatOrdinal(row.actualPos)}
                                  {!compactTables && row.actualPts !== null ? (
                                    <span style={{ color: 'var(--sw-muted)' }}>
                                      {' '}
                                      ({row.actualPts})
                                    </span>
                                  ) : null}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--sw-muted)' }}>—</span>
                              )}
                            </td>
                          )}
                        </tr>

                        {/* Expanded Opta Position Probability Distribution Drawer */}
                        {isExpanded && (
                          <tr className="border-b border-white/15 bg-black/25">
                            <td
                              colSpan={
                                compactTables
                                  ? showLeagueActuals
                                    ? 8
                                    : 7
                                  : showLeagueActuals
                                  ? 9
                                  : 8
                              }
                              className="px-4 sm:px-6 py-4"
                            >
                              <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-display text-sm uppercase tracking-wider text-white">
                                      {row.club} — Finishing Position Odds
                                    </span>
                                    <span style={{ color: 'var(--sw-muted)' }}>
                                      · Mean Pos {row.meanPos.toFixed(1)} · Top 6:{' '}
                                      {formatPct(row.top6Pct)}
                                      {row.lastSeasonPos !== null
                                        ? ` · Prior Season: ${formatOrdinal(row.lastSeasonPos)} (${
                                            row.lastSeasonTier === 'premier'
                                              ? 'FIA F1'
                                              : 'FIA F2'
                                          })`
                                        : ''}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onInspectClub(row.club);
                                    }}
                                    className="text-xs text-white/80 hover:text-white hover:underline"
                                  >
                                    Open Constructor Dossier →
                                  </button>
                                </div>

                                {/* Compact Unboxed Rating Drivers Strip */}
                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-2 py-2 border-y border-white/10 text-[11px] tabular-nums">
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span style={{ color: 'var(--sw-muted)' }}>Championship Form</span>
                                    <span className="font-semibold text-white">
                                      {row.ratingBreakdown.leagueForm.toFixed(1)}
                                    </span>
                                  </div>
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span style={{ color: 'var(--sw-muted)' }}>GD Signal</span>
                                    <span
                                      className="font-semibold"
                                      style={{
                                        color:
                                          row.ratingBreakdown.gdSignal > 0.2
                                            ? 'var(--sw-promo)'
                                            : row.ratingBreakdown.gdSignal < -0.2
                                            ? 'var(--sw-danger)'
                                            : '#ffffff',
                                      }}
                                    >
                                      {row.ratingBreakdown.gdSignal >= 0 ? '+' : ''}
                                      {row.ratingBreakdown.gdSignal.toFixed(1)}
                                    </span>
                                  </div>
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span style={{ color: 'var(--sw-muted)' }}>Trophy Elo</span>
                                    <span
                                      className="font-semibold"
                                      style={{
                                        color:
                                          row.ratingBreakdown.cupElo > 0.15
                                            ? '#fbbf24'
                                            : row.ratingBreakdown.cupElo < -0.15
                                            ? 'var(--sw-danger)'
                                            : 'var(--sw-muted)',
                                      }}
                                    >
                                      {row.ratingBreakdown.cupElo >= 0 ? '+' : ''}
                                      {row.ratingBreakdown.cupElo.toFixed(1)}
                                    </span>
                                  </div>
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span style={{ color: 'var(--sw-muted)' }}>Pedigree</span>
                                    <span
                                      className="font-semibold"
                                      style={{
                                        color:
                                          row.ratingBreakdown.pedigree > 0.1
                                            ? '#fbbf24'
                                            : 'var(--sw-muted)',
                                      }}
                                    >
                                      +{row.ratingBreakdown.pedigree.toFixed(1)}
                                    </span>
                                  </div>
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span style={{ color: 'var(--sw-muted)' }}>Trend / Luck</span>
                                    <span
                                      className="font-semibold"
                                      style={{
                                        color:
                                          row.ratingBreakdown.momentum > 0.15
                                            ? 'var(--sw-promo)'
                                            : row.ratingBreakdown.momentum < -0.15
                                            ? 'var(--sw-danger)'
                                            : 'var(--sw-muted)',
                                      }}
                                    >
                                      {row.ratingBreakdown.momentum >= 0 ? '+' : ''}
                                      {row.ratingBreakdown.momentum.toFixed(1)}
                                    </span>
                                  </div>
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span style={{ color: 'var(--sw-muted)' }}>Confidence</span>
                                    <span className="font-semibold text-white/90">
                                      ±{row.ratingUncertainty.toFixed(1)} σ
                                    </span>
                                  </div>
                                </div>

                                <div
                                  className="grid gap-1.5 items-end pt-2"
                                  style={{
                                    gridTemplateColumns: `repeat(${row.posDistribution.length}, minmax(0, 1fr))`,
                                  }}
                                >
                                  {row.posDistribution.map((pct, i) => {
                                    const pos = i + 1;
                                    const maxPosP = Math.max(1, ...row.posDistribution);
                                    const hPx =
                                      pct > 0 ? Math.max(4, Math.round((pct / maxPosP) * 56)) : 2;
                                    const barColor =
                                      pos === 1
                                        ? '#fbbf24'
                                        : pos <= 3
                                        ? 'var(--sw-promo)'
                                        : row.posDistribution.length >= 6 &&
                                          pos > row.posDistribution.length - 3
                                        ? 'var(--sw-danger)'
                                        : 'rgba(255,255,255,0.6)';

                                    return (
                                      <div
                                        key={pos}
                                        className="flex flex-col items-center gap-1 min-w-0"
                                      >
                                        <span
                                          className="text-[10px] tabular-nums leading-none"
                                          style={{
                                            color:
                                              pct >= 10
                                                ? '#ffffff'
                                                : pct > 0
                                                ? 'var(--sw-muted)'
                                                : 'rgba(255,255,255,0.2)',
                                          }}
                                        >
                                          {pct >= 1 ? `${Math.round(pct)}%` : pct > 0 ? '<1' : '·'}
                                        </span>
                                        <div className="w-full h-[58px] flex items-end justify-center bg-white/[0.04] rounded-[1px]">
                                          <div
                                            className="w-full rounded-[1px]"
                                            style={{
                                              height: `${hPx}px`,
                                              backgroundColor:
                                                pct > 0 ? barColor : 'rgba(255,255,255,0.06)',
                                            }}
                                          />
                                        </div>
                                        <span
                                          className="text-[10px] tabular-nums font-semibold"
                                          style={{
                                            color:
                                              pos === row.expectedPos
                                                ? '#ffffff'
                                                : 'var(--sw-muted)',
                                          }}
                                        >
                                          {pos}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          )}

          <div
            className="px-5 py-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px]"
            style={{ color: 'var(--sw-muted)' }}
          >
            <span>Click any constructor row to inspect its exact 1st–{formatOrdinal(fullLeagueCount)} finishing probability distribution.</span>
            <span>
              Gold: Title · Green: {leagueTab === 'premier' ? 'Top 3' : 'Promotion'} · Red:{' '}
              {leagueTab === 'premier' ? 'Drop Zone' : 'Bottom 3'}
            </span>
          </div>
        </section>
      ) : viewMode === 'power' ? (
        (() => {
          const allPower = forecast.powerRankings;
          const topOverall: PowerRankingEntry | null = allPower[0] ?? null;
          const biggestRiser: PowerRankingEntry | null =
            [...allPower]
              .filter((r) => r.formDelta > 0)
              .sort((a, b) => b.formDelta - a.formDelta || b.powerRating - a.powerRating)[0] ??
            null;
          const topGellhorn: PowerRankingEntry | null =
            allPower.find((r) => r.tier === 'championship') ?? null;

          const minRating = Math.min(50, ...allPower.map((r) => r.powerRating));
          const maxRating = Math.max(85, ...allPower.map((r) => r.powerRating));
          const ratingSpan = Math.max(10, maxRating - minRating);

          return (
            <div className="space-y-5">
              {/* 3-Card Symmetrical Power Headline Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
                {/* #1 Overall Power Club */}
                <button
                  type="button"
                  onClick={() => topOverall && onInspectClub(topOverall.club)}
                  className="sw-panel p-4 text-left flex flex-col justify-between gap-3 hover:bg-[var(--sw-surface-hover)] transition-colors"
                >
                  <div className="flex items-baseline justify-between gap-2 w-full">
                    <span className="font-display text-xs tracking-wider uppercase text-[#fbbf24]">
                      #1 Overall Power Constructor
                    </span>
                    {topOverall && (
                      <span className="font-mono-tech text-xs font-bold tabular-nums text-[#fbbf24]">
                        {topOverall.powerRating.toFixed(1)} Index
                      </span>
                    )}
                  </div>
                  {topOverall ? (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <ClubCrest
                          name={topOverall.club}
                          clubMeta={state.clubMeta}
                          size={40}
                          className="shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-mono-tech text-sm font-bold uppercase text-white truncate">
                            {topOverall.club}
                          </div>
                          <div
                            className="font-mono-tech text-xs tabular-nums"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            {topOverall.tier === 'premier' ? 'FIA Formula One' : 'FIA Formula Two'} ·
                            Proj. {formatOrdinal(topOverall.expectedDivisionPos)}
                          </div>
                        </div>
                      </div>
                      <div
                        className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 font-mono-tech text-[11px] tabular-nums"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        <span className="truncate">
                          #2: <strong className="text-white/85">{allPower[1]?.club ?? '—'}</strong>
                        </span>
                        <span className="shrink-0">
                          {allPower[1] ? `${allPower[1].powerRating.toFixed(1)} Index` : ''}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="py-4 font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
                      No constructors ranked yet
                    </div>
                  )}
                </button>

                {/* Biggest Form Riser */}
                <button
                  type="button"
                  onClick={() => biggestRiser && onInspectClub(biggestRiser.club)}
                  className="sw-panel p-4 text-left flex flex-col justify-between gap-3 hover:bg-[var(--sw-surface-hover)] transition-colors"
                >
                  <div className="flex items-baseline justify-between gap-2 w-full">
                    <span
                      className="font-display text-xs tracking-wider uppercase"
                      style={{ color: 'var(--sw-promo)' }}
                    >
                      Biggest Form Riser
                    </span>
                    {biggestRiser && (
                      <span
                        className="font-mono-tech text-xs font-bold tabular-nums"
                        style={{ color: 'var(--sw-promo)' }}
                      >
                        +{biggestRiser.formDelta.toFixed(1)} Form
                      </span>
                    )}
                  </div>
                  {biggestRiser ? (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <ClubCrest
                          name={biggestRiser.club}
                          clubMeta={state.clubMeta}
                          size={40}
                          className="shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-mono-tech text-sm font-bold uppercase text-white truncate">
                            {biggestRiser.club}
                          </div>
                          <div
                            className="font-mono-tech text-xs tabular-nums"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            Rank #{biggestRiser.overallRank} · Rating{' '}
                            {biggestRiser.powerRating.toFixed(1)}
                          </div>
                        </div>
                      </div>
                      <div
                        className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 font-mono-tech text-[11px] tabular-nums"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        <span>
                          {biggestRiser.tier === 'premier' ? 'FIA Formula One' : 'FIA Formula Two'}
                        </span>
                        <span>
                          {biggestRiser.lastSeasonPos !== null
                            ? `Prior: ${formatOrdinal(biggestRiser.lastSeasonPos)}`
                            : 'Multi-season surge'}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="py-4 font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
                      Log 2+ seasons to track form momentum
                    </div>
                  )}
                </button>

                {/* Top FIA Formula Two Challenger */}
                <button
                  type="button"
                  onClick={() => topGellhorn && onInspectClub(topGellhorn.club)}
                  className="sw-panel p-4 text-left flex flex-col justify-between gap-3 hover:bg-[var(--sw-surface-hover)] transition-colors"
                >
                  <div className="flex items-baseline justify-between gap-2 w-full">
                    <span className="font-display text-xs tracking-wider uppercase text-white">
                      Top FIA Formula Two Constructor
                    </span>
                    {topGellhorn && (
                      <span className="font-mono-tech text-xs font-bold tabular-nums text-[#fbbf24]">
                        #{topGellhorn.overallRank} Overall
                      </span>
                    )}
                  </div>
                  {topGellhorn ? (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <ClubCrest
                          name={topGellhorn.club}
                          clubMeta={state.clubMeta}
                          size={40}
                          className="shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-mono-tech text-sm font-bold uppercase text-white truncate">
                            {topGellhorn.club}
                          </div>
                          <div
                            className="font-mono-tech text-xs tabular-nums"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            {topGellhorn.powerRating.toFixed(1)} Index ·{' '}
                            {topGellhorn.expectedPts.toFixed(1)} xPts
                          </div>
                        </div>
                      </div>
                      <div
                        className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 font-mono-tech text-[11px] tabular-nums"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        <span>
                          {topGellhorn.origin === 'relegated'
                            ? 'Dropped from FIA Formula One'
                            : 'FIA Formula Two'}
                        </span>
                        <span>Proj. {formatOrdinal(topGellhorn.expectedDivisionPos)} F2</span>
                      </div>
                    </>
                  ) : (
                    <div className="py-4 font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
                      No FIA Formula Two constructors logged yet
                    </div>
                  )}
                </button>
              </div>

              {/* Combined 1-N Power Ladder */}
              <section className={`sw-panel overflow-hidden ${compactTables ? 'compact-table-frame' : ''}`}>
                <div
                  className="px-5 py-3 border-b border-white/12 flex flex-wrap items-center justify-between gap-3"
                  style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                >
                  <div
                    className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
                    role="group"
                    aria-label="Filter power rankings by championship tier"
                  >
                    {(
                      [
                        { id: 'all', label: `All Constructors (${allPower.length})` },
                        {
                          id: 'premier',
                          label: `FIA F1 (${allPower.filter((c) => c.tier === 'premier').length})`,
                        },
                        {
                          id: 'championship',
                          label: `FIA F2 (${allPower.filter((c) => c.tier === 'championship').length})`,
                        },
                      ] as const
                    ).map((opt) => {
                      const active = powerTierFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPowerTierFilter(opt.id)}
                          className={`px-3 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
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

                  {!compactTables && (
                    <div className="relative w-full sm:w-56">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter constructor..."
                        className="sw-input w-full pl-8 pr-3 py-1 text-xs"
                      />
                    </div>
                  )}
                </div>

                {isMobile ? (
                  <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
                    {filteredPowerRows.length === 0 ? (
                      <div className="py-10 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                        No constructors match your filter.
                      </div>
                    ) : (
                      filteredPowerRows.map((row) => {
                        const barPct = Math.max(
                          6,
                          Math.min(
                            100,
                            Math.round(((row.powerRating - minRating) / ratingSpan) * 100)
                          )
                        );
                        const honorsParts: string[] = [];
                        if (row.eliteTitles > 0) honorsParts.push(`${row.eliteTitles}F1`);
                        if (row.heistWins > 0) honorsParts.push(`${row.heistWins}WDC`);
                        if (row.sprunkWins > 0) honorsParts.push(`${row.sprunkWins}LM`);
                        if (row.gellhornTitles > 0) honorsParts.push(`${row.gellhornTitles}F2`);

                        return (
                          <button
                            key={row.club}
                            type="button"
                            onClick={() => onInspectClub(row.club)}
                            className="w-full p-3 text-left space-y-1.5 active:bg-[var(--sw-surface-hover)]"
                          >
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span
                                  className="text-xs font-bold w-5 shrink-0"
                                  style={{
                                    color:
                                      row.overallRank === 1
                                        ? '#fbbf24'
                                        : row.overallRank <= 5
                                        ? '#ffffff'
                                        : 'var(--sw-muted)',
                                  }}
                                >
                                  {String(row.overallRank).padStart(2, '0')}
                                </span>
                                <ClubCrest
                                  name={row.club}
                                  clubMeta={state.clubMeta}
                                  size={22}
                                  className="shrink-0"
                                />
                                <span className="text-xs font-bold uppercase text-white truncate">
                                  {row.club}
                                </span>
                                <span
                                  className="text-[10px] font-bold shrink-0"
                                  style={{
                                    color: row.tier === 'premier' ? 'var(--sw-bright)' : '#fbbf24',
                                  }}
                                >
                                  {row.tier === 'premier' ? 'F1' : 'F2'}
                                </span>
                              </div>
                              <span
                                className="text-sm font-bold shrink-0"
                                style={{ color: row.overallRank === 1 ? '#fbbf24' : '#ffffff' }}
                              >
                                {row.powerRating.toFixed(1)}
                              </span>
                            </div>

                            <div className="h-1.5 w-full bg-white/[0.08] overflow-hidden rounded-[1px]">
                              <div
                                className="h-full"
                                style={{
                                  width: `${barPct}%`,
                                  backgroundColor:
                                    row.overallRank === 1
                                      ? '#fbbf24'
                                      : row.tier === 'premier'
                                      ? 'rgba(255, 255, 255, 0.72)'
                                      : 'rgba(251, 191, 36, 0.65)',
                                }}
                              />
                            </div>

                            <div
                              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]"
                              style={{ color: 'var(--sw-muted)' }}
                            >
                              <span>
                                Exp {formatOrdinal(row.expectedDivisionPos)} ({row.expectedPts.toFixed(1)})
                              </span>
                              <span>·</span>
                              <span
                                style={{
                                  color:
                                    row.formDelta >= 0.5
                                      ? 'var(--sw-promo)'
                                      : row.formDelta <= -0.5
                                      ? 'var(--sw-danger)'
                                      : 'var(--sw-muted)',
                                }}
                              >
                                Form {row.formDelta >= 0 ? `+${row.formDelta.toFixed(1)}` : row.formDelta.toFixed(1)}
                              </span>
                              {honorsParts.length > 0 && (
                                <>
                                  <span>·</span>
                                  <span style={{ color: '#fbbf24' }}>{honorsParts.join(' ')}</span>
                                </>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono-tech tabular-nums">
                    <thead>
                      <tr
                        className="border-b border-white/15 text-[11px]"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        <th className={`py-2.5 ${compactTables ? 'px-2.5 w-9' : 'px-4 w-14'} text-left`}>
                          {compactTables ? '#' : 'RNK'}
                        </th>
                        <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-left`}>CONSTRUCTOR</th>
                        <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-left`}>
                          {compactTables ? 'TIER' : 'CHAMPIONSHIP'}
                        </th>
                        <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3 w-56'} text-right`}>
                          {compactTables ? 'POWER' : 'POWER INDEX'}
                        </th>
                        <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right`}>FORM</th>
                        <th className={`py-2.5 ${compactTables ? 'px-2.5' : 'px-3'} text-right`}>
                          {compactTables ? 'EXP' : 'EXP POS'}
                        </th>
                        {!compactTables && (
                          <th className="py-2.5 px-3 text-right">PRIOR FINISH</th>
                        )}
                        {!compactTables && (
                          <th className="py-2.5 px-4 text-right">HONORS</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPowerRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={compactTables ? 6 : 8}
                            className="py-10 text-center text-xs"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            No constructors match your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredPowerRows.map((row) => {
                          const origin = originLabel(row.origin);
                          const barPct = Math.max(
                            6,
                            Math.min(
                              100,
                              Math.round(((row.powerRating - minRating) / ratingSpan) * 100)
                            )
                          );
                          const honorsParts: string[] = [];
                          if (row.eliteTitles > 0) honorsParts.push(`${row.eliteTitles}F1`);
                          if (row.heistWins > 0) honorsParts.push(`${row.heistWins}WDC`);
                          if (row.sprunkWins > 0) honorsParts.push(`${row.sprunkWins}LM`);
                          if (row.gellhornTitles > 0) honorsParts.push(`${row.gellhornTitles}F2`);

                          return (
                            <tr
                              key={row.club}
                              className="border-b border-[var(--sw-dim)] last:border-b-0 hover:bg-[var(--sw-surface-hover)] transition-colors"
                            >
                              <td
                                className={`py-2.5 ${compactTables ? 'px-2.5' : 'px-4'} text-xs font-bold`}
                                style={{
                                  color:
                                    row.overallRank === 1
                                      ? '#fbbf24'
                                      : row.overallRank <= 5
                                      ? '#ffffff'
                                      : 'var(--sw-muted)',
                                }}
                              >
                                {String(row.overallRank).padStart(2, '0')}
                              </td>
                              <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                                <button
                                  type="button"
                                  onClick={() => onInspectClub(row.club)}
                                  className="group flex items-center gap-2 text-left min-w-0"
                                >
                                  <ClubCrest
                                    name={row.club}
                                    clubMeta={state.clubMeta}
                                    size={compactTables ? 20 : 22}
                                    className="shrink-0"
                                  />
                                  <span
                                    className={`text-xs font-bold uppercase text-white group-hover:underline truncate ${
                                      compactTables ? 'max-w-[160px]' : 'max-w-[220px]'
                                    }`}
                                  >
                                    {row.club}
                                  </span>
                                  {origin && !compactTables && (
                                    <span
                                      className="text-[11px] font-semibold shrink-0"
                                      style={{ color: origin.color }}
                                    >
                                      · {origin.text}
                                    </span>
                                  )}
                                </button>
                              </td>
                              <td
                                className={`py-2.5 ${compactTables ? 'px-2 text-[11px] font-bold' : 'px-3 text-xs'} whitespace-nowrap`}
                                style={{
                                  color:
                                    row.tier === 'premier'
                                      ? 'var(--sw-bright)'
                                      : '#fbbf24',
                                }}
                              >
                                {compactTables
                                  ? row.tier === 'premier'
                                    ? 'F1'
                                    : 'F2'
                                  : row.tier === 'premier'
                                  ? 'FIA Formula One'
                                  : 'FIA Formula Two'}
                              </td>
                              <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                                <div className="flex items-center justify-end gap-2">
                                  <div
                                    className={`${
                                      compactTables ? 'w-12 h-1.5' : 'w-32 h-2'
                                    } bg-white/[0.08] overflow-hidden rounded-[1px]`}
                                  >
                                    <div
                                      className="h-full"
                                      style={{
                                        width: `${barPct}%`,
                                        backgroundColor:
                                          row.overallRank === 1
                                            ? '#fbbf24'
                                            : row.tier === 'premier'
                                            ? 'rgba(255, 255, 255, 0.72)'
                                            : 'rgba(251, 191, 36, 0.65)',
                                      }}
                                    />
                                  </div>
                                  <span
                                    className="text-xs font-bold text-right whitespace-nowrap"
                                    style={{
                                      color: row.overallRank === 1 ? '#fbbf24' : '#ffffff',
                                    }}
                                    title={`Power Rating ${row.powerRating.toFixed(1)} ±${row.ratingUncertainty.toFixed(1)} (Form ${row.ratingBreakdown.leagueForm.toFixed(1)}, GD ${row.ratingBreakdown.gdSignal >= 0 ? '+' : ''}${row.ratingBreakdown.gdSignal.toFixed(1)}, Cup Elo ${row.ratingBreakdown.cupElo >= 0 ? '+' : ''}${row.ratingBreakdown.cupElo.toFixed(1)})`}
                                  >
                                    {row.powerRating.toFixed(1)}
                                    {!compactTables && (
                                      <span
                                        className="ml-1 text-[10px] font-normal"
                                        style={{ color: 'var(--sw-muted)' }}
                                      >
                                        ±{row.ratingUncertainty.toFixed(1)}
                                      </span>
                                    )}
                                  </span>
                                </div>
                              </td>
                              <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right text-xs whitespace-nowrap`}>
                                {row.formDelta >= 0.5 ? (
                                  <span
                                    className="inline-flex items-center justify-end gap-0.5 font-semibold"
                                    style={{ color: 'var(--sw-promo)' }}
                                  >
                                    {!compactTables && <TrendingUp className="w-3 h-3" />}+
                                    {row.formDelta.toFixed(1)}
                                  </span>
                                ) : row.formDelta <= -0.5 ? (
                                  <span
                                    className="inline-flex items-center justify-end gap-0.5 font-semibold"
                                    style={{ color: 'var(--sw-danger)' }}
                                  >
                                    {!compactTables && <TrendingDown className="w-3 h-3" />}
                                    {row.formDelta.toFixed(1)}
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--sw-muted)' }}>—</span>
                                )}
                              </td>
                              <td className={`py-2.5 ${compactTables ? 'px-2.5' : 'px-3'} text-right text-xs whitespace-nowrap text-white/90`}>
                                {formatOrdinal(row.expectedDivisionPos)}
                                {!compactTables && (
                                  <>
                                    {' '}
                                    <span style={{ color: 'var(--sw-muted)' }}>
                                      ({row.expectedPts.toFixed(1)})
                                    </span>
                                  </>
                                )}
                              </td>
                              {!compactTables && (
                                <td
                                  className="py-2.5 px-3 text-right text-xs whitespace-nowrap"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  {row.lastSeasonPos !== null
                                    ? `${formatOrdinal(row.lastSeasonPos)} ${
                                        row.lastSeasonTier === 'premier' ? 'F1' : 'F2'
                                      }`
                                    : '—'}
                                </td>
                              )}
                              {!compactTables && (
                                <td
                                  className="py-2.5 px-4 text-right text-xs whitespace-nowrap"
                                  style={{
                                    color: honorsParts.length > 0 ? '#fbbf24' : 'var(--sw-muted)',
                                  }}
                                >
                                  {honorsParts.length > 0 ? honorsParts.join(' · ') : '—'}
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                )}

                <div
                  className="px-5 py-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px]"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  <span>
                    Unified Power Index across both tiers for {forecast.targetSeasonLabel}.
                  </span>
                  <span>Honors: F1 = Formula One · WDC = WDC Trophy · LM = 24h Le Mans · F2 = Formula Two</span>
                </div>
              </section>
            </div>
          );
        })()
      ) : viewMode === 'overunder' ? (
        (() => {
          const isAllTime = overUnder.resolvedScope === 'all';
          const maxAbsDelta = Math.max(
            4,
            ...overUnder.entries.map((e) => Math.abs(e.ptsDelta))
          );

          const renderPodiumList = (
            items: OverUnderEntry[],
            positive: boolean
          ) => {
            if (items.length === 0) {
              return (
                <div
                  className="py-8 text-center font-mono-tech text-xs"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  No constructors in this bracket for the selected scope.
                </div>
              );
            }
            const accent = positive ? 'var(--sw-promo)' : 'var(--sw-danger)';
            const maxBar = Math.max(1, ...items.map((e) => Math.abs(e.ptsDelta)));

            return (
              <div className="space-y-3">
                {items.map((entry, idx) => {
                  const widthPct = Math.max(
                    6,
                    Math.round((Math.abs(entry.ptsDelta) / maxBar) * 100)
                  );
                  const ptsSign = entry.ptsDelta > 0 ? '+' : '';
                  const posSign = entry.posDelta > 0 ? '+' : '';
                  return (
                    <div key={entry.club} className="space-y-1">
                      <div className="flex items-center justify-between gap-3 text-xs font-mono-tech">
                        <button
                          type="button"
                          onClick={() => onInspectClub(entry.club)}
                          className="flex items-center gap-2 min-w-0 hover:underline text-left"
                        >
                          <span
                            className="w-5 text-[11px] tabular-nums"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            0{idx + 1}
                          </span>
                          <ClubCrest
                            name={entry.club}
                            clubMeta={state.clubMeta}
                            size={20}
                            className="shrink-0"
                          />
                          <span className="font-bold uppercase text-white truncate">
                            {entry.club}
                          </span>
                        </button>
                        <div className="flex items-center gap-3 shrink-0 tabular-nums">
                          <span
                            className="text-[11px] hidden sm:inline"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            {isAllTime
                              ? `${entry.seasonsEvaluated} szn · ${posSign}${entry.avgPosDelta.toFixed(1)} pos/szn`
                              : `${formatOrdinal(Math.round(entry.expectedPos))}→${formatOrdinal(Math.round(entry.actualPos))} (${posSign}${entry.posDelta})`}
                          </span>
                          <span
                            className="font-bold w-16 text-right"
                            style={{ color: accent }}
                          >
                            {ptsSign}
                            {entry.ptsDelta.toFixed(1)} pts
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-white/[0.08] overflow-hidden rounded-[1px]">
                        <div
                          className="h-full"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: accent,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          };

          return (
            <div className="space-y-5">
              {/* Division + Scope Controls */}
              <div className="sw-panel p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <div
                    className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
                    role="group"
                    aria-label="Over/underachievers championship tier"
                  >
                    {(
                      [
                        { id: 'premier', label: 'FIA Formula One' },
                        { id: 'championship', label: 'FIA Formula Two' },
                      ] as const
                    ).map((opt) => {
                      const active = overUnderLeague === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setOverUnderLeague(opt.id)}
                          className={`px-3 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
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

                  {overUnder.eligibleSeasons.length > 0 && (
                    <label className="inline-flex items-center gap-2 text-xs font-mono-tech">
                      <span style={{ color: 'var(--sw-muted)' }}>Scope:</span>
                      <select
                        value={overUnder.resolvedScope === 'all' ? 'all' : String(overUnder.resolvedScope)}
                        onChange={(e) =>
                          setOverUnderScope(
                            e.target.value === 'all' ? 'all' : Number(e.target.value)
                          )
                        }
                        className="sw-input px-2.5 py-1 text-xs font-semibold"
                      >
                        <option value="all">
                          All-Time Cumulative (S{overUnder.eligibleSeasons[0] + 1}–S
                          {overUnder.eligibleSeasons[overUnder.eligibleSeasons.length - 1] + 1})
                        </option>
                        {[...overUnder.eligibleSeasons].reverse().map((sIdx) => (
                          <option key={sIdx} value={sIdx}>
                            Season {sIdx + 1} (Actual vs Pre-Season xPts)
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter constructor..."
                    className="sw-input w-full pl-8 pr-3 py-1 text-xs"
                  />
                </div>
              </div>

              {overUnder.eligibleSeasons.length === 0 ? (
                <div className="sw-panel p-12 text-center space-y-2">
                  <p className="font-display text-lg uppercase text-white">
                    No Completed Backtest Seasons Yet
                  </p>
                  <p
                    className="text-xs max-w-lg mx-auto font-mono-tech"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    Log Season 2 or later standings for{' '}
                    {overUnderLeague === 'premier'
                      ? 'FIA Formula One World Championship'
                      : 'FIA Formula Two Championship'}{' '}
                    to compare pre-season expected points against actual finishes.
                  </p>
                </div>
              ) : (
                <>
                  {/* Twin Equal-Height Podium Cards */}
                  <div className={`grid grid-cols-1 ${isMobile ? '' : 'lg:grid-cols-2'} gap-5 items-stretch`}>
                    <section className="sw-panel overflow-hidden flex flex-col h-full">
                      <div
                        className="px-5 py-2.5 min-h-[48px] border-b border-white/12 flex items-center justify-between gap-2"
                        style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                      >
                        <h3
                          className="font-display text-sm tracking-wider uppercase"
                          style={{ color: 'var(--sw-promo)' }}
                        >
                          Biggest Overachievers
                        </h3>
                        <span
                          className="font-mono-tech text-xs"
                          style={{ color: 'var(--sw-muted)' }}
                        >
                          {isAllTime
                            ? 'Cumulative Pts vs xPts'
                            : `S${(overUnder.resolvedScope as number) + 1} Actual − xPts`}
                        </span>
                      </div>
                      <div className="p-5 flex-1">
                        {renderPodiumList(overUnder.overachievers, true)}
                      </div>
                    </section>

                    <section className="sw-panel overflow-hidden flex flex-col h-full">
                      <div
                        className="px-5 py-2.5 min-h-[48px] border-b border-white/12 flex items-center justify-between gap-2"
                        style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                      >
                        <h3
                          className="font-display text-sm tracking-wider uppercase"
                          style={{ color: 'var(--sw-danger)' }}
                        >
                          Biggest Underachievers
                        </h3>
                        <span
                          className="font-mono-tech text-xs"
                          style={{ color: 'var(--sw-muted)' }}
                        >
                          {isAllTime
                            ? 'Cumulative Pts vs xPts'
                            : `S${(overUnder.resolvedScope as number) + 1} Actual − xPts`}
                        </span>
                      </div>
                      <div className="p-5 flex-1">
                        {renderPodiumList(overUnder.underachievers, false)}
                      </div>
                    </section>
                  </div>

                  {/* Full Comparison Table with Center-Zero Diverging Bar */}
                  <section className={`sw-panel overflow-hidden ${compactTables ? 'compact-table-frame' : ''}`}>
                    {isMobile ? (
                      <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
                        {filteredOverUnderRows.length === 0 ? (
                          <div className="py-10 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                            No constructors match your filter.
                          </div>
                        ) : (
                          filteredOverUnderRows.map((row) => {
                            const rank =
                              overUnder.entries.findIndex((e) => e.club === row.club) + 1;
                            const isPos = row.ptsDelta > 0;
                            const isNeg = row.ptsDelta < 0;
                            const ptsSign = row.ptsDelta > 0 ? '+' : '';
                            const posSign = row.posDelta > 0 ? '+' : '';

                            return (
                              <button
                                key={row.club}
                                type="button"
                                onClick={() => onInspectClub(row.club)}
                                className="w-full p-3 text-left space-y-1 active:bg-[var(--sw-surface-hover)]"
                              >
                                <div className="flex items-center justify-between gap-2 min-w-0">
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <span className="text-xs font-bold w-5 shrink-0" style={{ color: 'var(--sw-muted)' }}>
                                      {String(rank).padStart(2, '0')}
                                    </span>
                                    <ClubCrest
                                      name={row.club}
                                      clubMeta={state.clubMeta}
                                      size={22}
                                      className="shrink-0"
                                    />
                                    <span className="text-xs font-bold uppercase text-white truncate">
                                      {row.club}
                                    </span>
                                  </div>
                                  <span
                                    className="text-sm font-bold shrink-0"
                                    style={{
                                      color: isPos
                                        ? 'var(--sw-promo)'
                                        : isNeg
                                        ? 'var(--sw-danger)'
                                        : 'var(--sw-muted)',
                                    }}
                                  >
                                    {ptsSign}
                                    {row.ptsDelta.toFixed(1)}
                                  </span>
                                </div>
                                <div
                                  className="pl-7 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  <span>
                                    Pos {isAllTime ? row.expectedPos.toFixed(1) : formatOrdinal(Math.round(row.expectedPos))}→
                                    {isAllTime ? row.actualPos.toFixed(1) : formatOrdinal(Math.round(row.actualPos))}
                                  </span>
                                  <span>·</span>
                                  <span>
                                    xPts {row.expectedPts.toFixed(1)} vs {isAllTime ? row.actualPts.toFixed(1) : Math.round(row.actualPts)}
                                  </span>
                                  {row.posDelta !== 0 && (
                                    <>
                                      <span>·</span>
                                      <span
                                        style={{
                                          color: row.posDelta > 0 ? 'var(--sw-promo)' : 'var(--sw-danger)',
                                        }}
                                      >
                                        {posSign}
                                        {isAllTime ? row.posDelta.toFixed(1) : row.posDelta} pos
                                      </span>
                                    </>
                                  )}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse font-mono-tech tabular-nums">
                        <thead>
                          <tr
                            className="border-b border-white/15 text-[11px]"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            <th className={`py-2.5 ${compactTables ? 'px-2.5 w-9' : 'px-4 w-14'} text-left`}>
                              {compactTables ? '#' : 'RNK'}
                            </th>
                            <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-left`}>CONSTRUCTOR</th>
                            {isAllTime && !compactTables && (
                              <th className="py-2.5 px-3 text-right">SZNS</th>
                            )}
                            <th className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'} text-right`}>
                              {compactTables ? 'EXP' : isAllTime ? 'AVG EXP' : 'EXP POS'}
                            </th>
                            <th className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'} text-right`}>
                              {compactTables ? 'ACT' : isAllTime ? 'AVG ACT' : 'ACT POS'}
                            </th>
                            <th className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'} text-right`}>
                              {compactTables ? '±POS' : 'POS SWING'}
                            </th>
                            <th className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'} text-right`}>
                              {compactTables ? 'xPTS' : isAllTime ? 'AVG xPTS' : 'xPTS'}
                            </th>
                            <th className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'} text-right`}>
                              {compactTables ? 'PTS' : isAllTime ? 'AVG PTS' : 'ACT PTS'}
                            </th>
                            <th
                              className={`py-2.5 ${compactTables ? 'px-2.5' : 'px-4 w-60'} text-right`}
                            >
                              {compactTables
                                ? '±xPTS'
                                : isAllTime
                                ? 'TOTAL PTS VS xPTS'
                                : 'PTS VS xPTS'}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredOverUnderRows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={compactTables ? 8 : isAllTime ? 9 : 8}
                                className="py-10 text-center text-xs"
                                style={{ color: 'var(--sw-muted)' }}
                              >
                                No constructors match your filter.
                              </td>
                            </tr>
                          ) : (
                            filteredOverUnderRows.map((row) => {
                              const rank =
                                overUnder.entries.findIndex((e) => e.club === row.club) + 1;
                              const isPos = row.ptsDelta > 0;
                              const isNeg = row.ptsDelta < 0;
                              const halfBarPct = Math.min(
                                100,
                                Math.round((Math.abs(row.ptsDelta) / maxAbsDelta) * 100)
                              );
                              const ptsSign = row.ptsDelta > 0 ? '+' : '';
                              const posSign = row.posDelta > 0 ? '+' : '';

                              return (
                                <tr
                                  key={row.club}
                                  className="border-b border-[var(--sw-dim)] last:border-b-0 hover:bg-[var(--sw-surface-hover)] transition-colors"
                                >
                                  <td
                                    className={`py-2.5 ${compactTables ? 'px-2.5' : 'px-4'} text-xs font-bold`}
                                    style={{ color: 'var(--sw-muted)' }}
                                  >
                                    {String(rank).padStart(2, '0')}
                                  </td>
                                  <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                                    <button
                                      type="button"
                                      onClick={() => onInspectClub(row.club)}
                                      className="group flex items-center gap-2 text-left min-w-0"
                                    >
                                      <ClubCrest
                                        name={row.club}
                                        clubMeta={state.clubMeta}
                                        size={compactTables ? 20 : 22}
                                        className="shrink-0"
                                      />
                                      <span
                                        className={`text-xs font-bold uppercase text-white group-hover:underline truncate ${
                                          compactTables ? 'max-w-[140px]' : 'max-w-[220px]'
                                        }`}
                                      >
                                        {row.club}
                                      </span>
                                    </button>
                                  </td>
                                  {isAllTime && !compactTables && (
                                    <td
                                      className="py-2.5 px-3 text-right text-xs"
                                      style={{ color: 'var(--sw-muted)' }}
                                    >
                                      {row.seasonsEvaluated}
                                    </td>
                                  )}
                                  <td className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'} text-right text-xs text-white/75`}>
                                    {isAllTime
                                      ? row.expectedPos.toFixed(1)
                                      : formatOrdinal(Math.round(row.expectedPos))}
                                  </td>
                                  <td className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'} text-right text-xs font-semibold text-white`}>
                                    {isAllTime
                                      ? row.actualPos.toFixed(1)
                                      : formatOrdinal(Math.round(row.actualPos))}
                                  </td>
                                  <td
                                    className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'} text-right text-xs font-semibold`}
                                    style={{
                                      color:
                                        row.posDelta > 0
                                          ? 'var(--sw-promo)'
                                          : row.posDelta < 0
                                          ? 'var(--sw-danger)'
                                          : 'var(--sw-muted)',
                                    }}
                                  >
                                    {row.posDelta === 0
                                      ? '0'
                                      : `${posSign}${
                                          isAllTime ? row.posDelta.toFixed(1) : row.posDelta
                                        }`}
                                  </td>
                                  <td
                                    className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'} text-right text-xs`}
                                    style={{ color: 'var(--sw-muted)' }}
                                  >
                                    {row.expectedPts.toFixed(1)}
                                  </td>
                                  <td className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'} text-right text-xs font-semibold text-white`}>
                                    {isAllTime
                                      ? row.actualPts.toFixed(1)
                                      : Math.round(row.actualPts)}
                                  </td>
                                  <td className={`py-2.5 ${compactTables ? 'px-2.5' : 'px-4'}`}>
                                    <div className="flex items-center justify-end gap-2.5">
                                      {!compactTables && (
                                        <div className="w-32 h-2 bg-white/[0.06] rounded-[1px] grid grid-cols-2 items-center relative">
                                          <div className="flex justify-end h-full overflow-hidden">
                                            {isNeg && (
                                              <div
                                                className="h-full"
                                                style={{
                                                  width: `${halfBarPct}%`,
                                                  backgroundColor: 'var(--sw-danger)',
                                                }}
                                              />
                                            )}
                                          </div>
                                          <div className="flex justify-start h-full overflow-hidden">
                                            {isPos && (
                                              <div
                                                className="h-full"
                                                style={{
                                                  width: `${halfBarPct}%`,
                                                  backgroundColor: 'var(--sw-promo)',
                                                }}
                                              />
                                            )}
                                          </div>
                                          <span className="absolute left-1/2 top-0 bottom-0 w-px bg-white/30" />
                                        </div>
                                      )}
                                      <span
                                        className="text-xs font-bold w-12 text-right"
                                        style={{
                                          color: isPos
                                            ? 'var(--sw-promo)'
                                            : isNeg
                                            ? 'var(--sw-danger)'
                                            : 'var(--sw-muted)',
                                        }}
                                      >
                                        {ptsSign}
                                        {row.ptsDelta.toFixed(1)}
                                      </span>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                    )}

                    <div
                      className="px-4 py-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px]"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      <span>
                        Each season&apos;s pre-season xPts uses strictly prior-season data (zero future leakage).
                      </span>
                      <span>Positive swing = beat Supercomputer expectations</span>
                    </div>
                  </section>
                </>
              )}
            </div>
          );
        })()
      ) : viewMode === 'midseason' ? (
        <MidSeasonPredictorView
          state={state}
          compactTables={compactTables}
          isMobile={isMobile}
          useSelfCalibration={effectiveSelfCalibration}
          onInspectClub={onInspectClub}
        />
      ) : viewMode === 'groups' ? (
        <GroupStagePredictorView
          state={state}
          isMobile={isMobile}
          useSelfCalibration={effectiveSelfCalibration}
          onInspectClub={onInspectClub}
          onSendToKnockouts={(rounds, competition, sourceLabel) => {
            setHandedOffBracket({
              rounds,
              competition,
              sourceLabel,
              nonce: Date.now(),
            });
            setViewMode('knockouts');
          }}
        />
      ) : viewMode === 'knockouts' ? (
        <KnockoutsPredictorView
          state={state}
          isMobile={isMobile}
          useSelfCalibration={effectiveSelfCalibration}
          incomingBracket={handedOffBracket}
          onInspectClub={onInspectClub}
        />
      ) : viewMode === 'heist' ? (
        renderCupTable(activeCupRows, 'heist')
      ) : (
        renderCupTable(activeCupRows, 'sprunk')
      )}
    </div>
  );
};
