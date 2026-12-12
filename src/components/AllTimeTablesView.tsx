import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  LineChart,
  Search,
  X,
} from 'lucide-react';
import type { AppState, StarWarsTheme } from '../types';
import {
  computeAllTimeTables,
  formatOrdinal,
  type AllTimeClubRow,
  type AllTimeDivisionScope,
  type AllTimeSourceMode,
} from '../utils/analytics';
import { getClubMeta } from '../utils/clubIdentity';
import { ClubCrest } from './ClubCrest';
import {
  ClubTrajectoryStudio,
  MAX_PLOTTED_CLUBS,
  TRAJECTORY_SERIES_COLORS,
} from './ClubTrajectoryStudio';
import { F1LiveryBar, F1PosBadge } from './StarWarsHud';

interface AllTimeTablesViewProps {
  state: AppState;
  theme?: StarWarsTheme;
  compactTables?: boolean;
  isMobile?: boolean;
  onInspectClub: (clubName: string) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
}

type SortField =
  | 'pts'
  | 'ppg'
  | 'winRate'
  | 'gd'
  | 'w'
  | 'mp'
  | 'seasons'
  | 'titles'
  | 'bestPos';

export const AllTimeTablesView: React.FC<AllTimeTablesViewProps> = ({
  state,
  theme = 'republic',
  compactTables = false,
  isMobile = false,
  onInspectClub,
  onOpenSeasonSummary,
}) => {
  const [division, setDivision] = useState<AllTimeDivisionScope>('premier');
  const [sourceMode, setSourceMode] = useState<AllTimeSourceMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('pts');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [showAll, setShowAll] = useState(false);
  const [selectedClubs, setSelectedClubs] = useState<string[]>([]);
  const [hasCustomSelection, setHasCustomSelection] = useState(false);

  const computed = useMemo(
    () => computeAllTimeTables(state, division, sourceMode),
    [state, division, sourceMode]
  );

  // Auto-seed chart with Top 3 clubs in current division until the user customizes selection
  useEffect(() => {
    if (hasCustomSelection) return;
    const defaults = computed.rows.slice(0, 3).map((r) => r.club);
    setSelectedClubs(defaults);
  }, [computed.rows, hasCustomSelection]);

  // Keep selected clubs valid if data/sourceMode changes
  const activePlottedClubs = useMemo(() => {
    const valid = selectedClubs.filter((c) => Boolean(computed.clubTrajectories[c]?.length));
    if (valid.length > 0) return valid;
    return hasCustomSelection ? [] : computed.rows.slice(0, 3).map((r) => r.club);
  }, [selectedClubs, computed.clubTrajectories, computed.rows, hasCustomSelection]);

  const handleToggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'bestPos' ? 'asc' : 'desc');
    }
  };

  const handleToggleChartClub = (club: string) => {
    setHasCustomSelection(true);
    setSelectedClubs((prev) => {
      if (prev.includes(club)) {
        return prev.filter((c) => c !== club);
      }
      if (prev.length >= MAX_PLOTTED_CLUBS) {
        return [...prev.slice(1), club];
      }
      return [...prev, club];
    });
  };

  const handleSetChartClubs = (clubs: string[], isCustom: boolean) => {
    setHasCustomSelection(isCustom);
    setSelectedClubs(clubs.slice(0, MAX_PLOTTED_CLUBS));
  };

  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? computed.rows.filter((r) => r.club.toLowerCase().includes(q))
      : computed.rows;

    const dir = sortDir === 'desc' ? -1 : 1;
    return [...list].sort((a, b) => {
      let diff = 0;
      switch (sortField) {
        case 'pts':
          diff = a.pts - b.pts;
          break;
        case 'ppg':
          diff = a.ppg - b.ppg;
          break;
        case 'winRate':
          diff = a.winRate - b.winRate;
          break;
        case 'gd':
          diff = a.gd - b.gd;
          break;
        case 'w':
          diff = a.w - b.w;
          break;
        case 'mp':
          diff = a.mp - b.mp;
          break;
        case 'seasons':
          diff = a.seasons - b.seasons;
          break;
        case 'titles':
          diff = a.titles - b.titles;
          break;
        case 'bestPos': {
          const rankA = (a.bestTier === 'premier' ? 0 : 100) + (a.bestPos || 99);
          const rankB = (b.bestTier === 'premier' ? 0 : 100) + (b.bestPos || 99);
          diff = rankA - rankB;
          break;
        }
      }
      if (diff !== 0) return diff * dir;
      return b.pts - a.pts || b.gd - a.gd || a.club.localeCompare(b.club);
    });
  }, [computed.rows, searchQuery, sortField, sortDir]);

  const visibleRows = showAll ? filteredAndSortedRows : filteredAndSortedRows.slice(0, 15);

  const renderSortHeader = (
    label: string,
    field: SortField,
    align: 'center' | 'right' = 'center',
    highlight?: boolean
  ) => {
    const active = sortField === field;
    return (
      <th
        className={`py-3 ${compactTables ? 'px-1.5 text-[11px]' : 'px-2.5 text-xs'} font-bold whitespace-nowrap ${
          align === 'right' ? 'text-right' : 'text-center'
        }`}
      >
        <button
          type="button"
          onClick={() => handleToggleSort(field)}
          className={`inline-flex items-center gap-1 transition-colors hover:text-white ${
            align === 'right' ? 'justify-end' : 'justify-center'
          }`}
          style={{
            color: active
              ? '#ffffff'
              : highlight
              ? 'var(--sw-primary)'
              : 'var(--sw-muted)',
          }}
        >
          <span>{label}</span>
          {active &&
            (sortDir === 'desc' ? (
              <ArrowDown className="w-3 h-3 shrink-0" />
            ) : (
              <ArrowUp className="w-3 h-3 shrink-0" />
            ))}
        </button>
      </th>
    );
  };

  const divisionLabel =
    division === 'premier'
      ? 'FIA Formula One World Championship'
      : division === 'championship'
      ? 'FIA Formula Two Championship'
      : 'Combined FIA Ladder';

  return (
    <div className="space-y-5">
      {/* Control Toolbar */}
      <div className={`sw-panel ${isMobile ? 'p-3 space-y-2.5' : 'px-4 py-3 flex flex-wrap items-center justify-between gap-3'}`}>
        <div className={isMobile ? 'space-y-2' : 'flex flex-wrap items-center gap-3'}>
          {/* Division Switcher */}
          <div
            className={`${
              isMobile ? 'grid grid-cols-3 w-full' : 'inline-flex items-center'
            } bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15`}
            role="group"
            aria-label="Championship tier filter"
          >
            {(
              [
                { id: 'premier', label: isMobile ? 'F1 World' : 'FIA Formula One' },
                { id: 'championship', label: isMobile ? 'F2 Champ' : 'FIA Formula Two' },
                { id: 'combined', label: 'Combined' },
              ] as const
            ).map((opt) => {
              const active = division === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDivision(opt.id)}
                  className={`${
                    isMobile ? 'px-2 py-2 text-[11px]' : 'px-3 py-1.5 text-xs'
                  } font-semibold rounded-[1px] transition-colors whitespace-nowrap text-center ${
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

          {/* Data Coverage Switcher */}
          <div
            className={`${
              isMobile ? 'grid grid-cols-2 w-full' : 'inline-flex items-center'
            } bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15`}
            role="group"
            aria-label="Data source scope"
          >
            {(
              [
                { id: 'all', label: 'All Logged Data' },
                { id: 'fulltables', label: 'Full Tables Only' },
              ] as const
            ).map((opt) => {
              const active = sourceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSourceMode(opt.id)}
                  className={`${
                    isMobile ? 'px-2 py-2 text-[11px]' : 'px-3 py-1.5 text-xs'
                  } font-semibold rounded-[1px] transition-colors whitespace-nowrap text-center ${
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

        <div className={isMobile ? 'space-y-2' : 'flex flex-wrap items-center gap-3 w-full lg:w-auto justify-between lg:justify-end'}>
          <div className="font-mono-tech text-[11px] sm:text-xs flex flex-wrap items-center gap-x-2 gap-y-0.5" style={{ color: 'var(--sw-muted)' }}>
            <span>{computed.rows.length} Constructors</span>
            <span aria-hidden="true">·</span>
            <span>{computed.loggedLeagueSeasons} Seasons</span>
            <span aria-hidden="true">·</span>
            <span>{computed.fullTableSeasonCount} Full Tables</span>
          </div>

          <div className={isMobile ? 'flex items-center gap-2' : 'relative w-full sm:w-60'}>
            <div className={isMobile ? 'relative flex-1 min-w-0' : 'relative w-full'}>
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--sw-muted)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search constructor..."
                className={`sw-input w-full pl-8 pr-8 ${isMobile ? 'py-2' : 'py-1.5'} text-xs font-mono-tech`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-[var(--sw-surface-hover)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {isMobile && (
            <div className="flex items-center gap-2">
              <label className="font-mono-tech text-[11px] uppercase shrink-0" style={{ color: 'var(--sw-muted)' }}>
                Sort:
              </label>
              <select
                aria-label="Sort all-time standings by"
                value={sortField}
                onChange={(e) => {
                  const next = e.target.value as SortField;
                  setSortField(next);
                  setSortDir(next === 'bestPos' ? 'asc' : 'desc');
                }}
                className="sw-input flex-1 min-w-0 px-2.5 py-2 text-xs font-mono-tech font-semibold"
              >
                <option value="pts">Points (PTS)</option>
                <option value="ppg">Points Per Game (PPG)</option>
                <option value="winRate">Win Rate (%)</option>
                <option value="gd">Goal Difference (GD)</option>
                <option value="w">Wins (W)</option>
                <option value="mp">Matches Played (MP)</option>
                <option value="seasons">Seasons Logged</option>
                <option value="titles">Titles Won</option>
                <option value="bestPos">Best Finish</option>
              </select>
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                aria-label={`Sort ${sortDir === 'desc' ? 'ascending' : 'descending'}`}
                className="sw-btn inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs shrink-0"
              >
                {sortDir === 'desc' ? <ArrowDown className="w-3.5 h-3.5" /> : <ArrowUp className="w-3.5 h-3.5" />}
                <span>{sortDir === 'desc' ? 'High' : 'Low'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty State */}
      {computed.rows.length === 0 ? (
        <div className="sw-panel p-12 text-center space-y-2">
          <p className="font-display text-xl uppercase text-white">
            {sourceMode === 'fulltables'
              ? 'No Saved Full Tables Yet'
              : `No ${divisionLabel} Standings Logged Yet`}
          </p>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--sw-muted)' }}>
            {sourceMode === 'fulltables'
              ? 'Import or save season tables in Full Tables / OCR, or switch to All Logged Data to aggregate from your Top 3 and Promotion/Drop Zone logs.'
              : 'Enter championship finishes in FIA Formula One, FIA Formula Two, or Full Tables / OCR to generate the all-time standings table and finish trajectory chart.'}
          </p>
          {sourceMode === 'fulltables' && (
            <button
              type="button"
              onClick={() => setSourceMode('all')}
              className="sw-btn px-3.5 py-1.5 text-xs mt-2"
            >
              Switch to All Logged Data
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Full-Width Interactive Club Finish Trajectory Hero Studio */}
          <ClubTrajectoryStudio
            division={division}
            theme={theme}
            isMobile={isMobile}
            rows={computed.rows}
            clubTrajectories={computed.clubTrajectories}
            minSeason={computed.minSeason}
            maxSeason={computed.maxSeason}
            maxEliteSize={computed.maxEliteSize}
            maxGellhornSize={computed.maxGellhornSize}
            clubMeta={state.clubMeta}
            activePlottedClubs={activePlottedClubs}
            onToggleClub={handleToggleChartClub}
            onSetClubs={handleSetChartClubs}
            onInspectClub={onInspectClub}
            onOpenSeasonSummary={onOpenSeasonSummary}
          />

          {/* All-Time Standings: Mobile Cards vs Desktop Table */}
          {isMobile ? (
            <div className="space-y-2">
              {visibleRows.map((row: AllTimeClubRow, idx) => {
                const rank = idx + 1;
                const isPlotted = activePlottedClubs.includes(row.club);
                const plotIdx = activePlottedClubs.indexOf(row.club);
                const plotColor =
                  plotIdx >= 0
                    ? TRAJECTORY_SERIES_COLORS[plotIdx % TRAJECTORY_SERIES_COLORS.length]
                    : undefined;

                return (
                  <div
                    key={row.club}
                    className="sw-panel p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <F1PosBadge
                          label={`P${rank}`}
                          variant={rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'neutral'}
                        />
                        <button
                          type="button"
                          onClick={() => onInspectClub(row.club)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left"
                        >
                          <F1LiveryBar clubName={row.club} clubMeta={state.clubMeta} height={24} />
                          <span className="w-8 h-8 shrink-0 inline-flex items-center justify-center">
                            <ClubCrest name={row.club} clubMeta={state.clubMeta} size={25} />
                          </span>
                          <span className="font-mono-tech text-sm font-bold uppercase text-white truncate">
                            {row.club}
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleChartClub(row.club)}
                          aria-pressed={isPlotted}
                          aria-label={isPlotted ? `Remove ${row.club} from chart` : `Plot ${row.club} on chart`}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-[2px] border transition-colors relative ${
                            isPlotted
                              ? 'bg-white text-[var(--sw-on-primary)] border-white'
                              : 'bg-white/[0.04] text-white/65 border-white/15'
                          }`}
                        >
                          <LineChart className="w-3.5 h-3.5" />
                          {plotColor && (
                            <span
                              className="absolute bottom-0.5 inset-x-1.5 h-[2px]"
                              style={{ backgroundColor: plotColor }}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                        <div className="text-right font-mono-tech tabular-nums leading-tight min-w-[46px]">
                          <div className="text-base font-bold" style={{ color: 'var(--sw-primary)' }}>
                            {row.pts}
                          </div>
                          <div className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                            {row.mp > 0 ? `${row.ppg.toFixed(2)} ppg` : 'pts'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div
                      className="font-mono-tech text-[11px] tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1 pt-1.5 border-t border-white/10"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      <span>{row.seasons} Szns</span>
                      <span>·</span>
                      <span>MP {row.mp}</span>
                      <span>·</span>
                      <span>
                        {row.w}W-{row.d}D-{row.l}L
                      </span>
                      <span>·</span>
                      <span
                        className="font-bold"
                        style={{
                          color: !row.hasGd
                            ? 'var(--sw-muted)'
                            : row.gd > 0
                            ? 'var(--sw-promo)'
                            : row.gd < 0
                            ? 'var(--sw-danger)'
                            : 'var(--sw-num)',
                        }}
                      >
                        GD {!row.hasGd ? '—' : row.gd > 0 ? `+${row.gd}` : row.gd}
                      </span>
                      {row.mp > 0 && (
                        <>
                          <span>·</span>
                          <span style={{ color: 'var(--sw-secondary)' }}>
                            {Math.round(row.winRate)}% W
                          </span>
                        </>
                      )}
                      {row.titles > 0 && (
                        <>
                          <span>·</span>
                          <span className="font-bold" style={{ color: '#fbbf24' }}>
                            {row.titles} {row.titles === 1 ? 'Title' : 'Titles'}
                          </span>
                        </>
                      )}
                      {row.bestPos > 0 && (
                        <>
                          <span>·</span>
                          <span style={{ color: 'var(--sw-bright)' }}>
                            Best {formatOrdinal(row.bestPos)}
                            {division === 'combined'
                              ? row.bestTier === 'premier'
                                ? ' F1'
                                : ' F2'
                              : ''}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredAndSortedRows.length > 15 && (
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  className="sw-btn w-full py-2.5 text-xs font-mono-tech"
                >
                  {showAll
                    ? 'Show Top 15 Constructors'
                    : `Show All ${filteredAndSortedRows.length} Constructors`}
                </button>
              )}
            </div>
          ) : (
            <div className={`sw-panel overflow-hidden ${compactTables ? 'compact-table-frame-wide' : ''}`}>
              <div aria-hidden="true" className="f1-kerb-strip-thin w-full" />
              {compactTables && (
                <div
                  className="f1-carbon-weave px-3 py-2 border-b border-[var(--sw-border)] flex items-center justify-between gap-2 font-mono-tech text-[11px]"
                >
                  <span className="font-f1-speed text-xs uppercase tracking-wider text-white truncate">
                    {division === 'premier'
                      ? 'FIA Formula One · All-Time'
                      : division === 'championship'
                      ? 'FIA Formula Two · All-Time'
                      : 'Combined FIA Ladder · All-Time'}
                  </span>
                  <span style={{ color: 'var(--sw-muted)' }} className="shrink-0">
                    {visibleRows.length} Constructors
                  </span>
                </div>
              )}
              <div className="overflow-x-auto">
                <table
                  className={`f1-timing-table w-full border-collapse font-mono-tech tabular-nums ${
                    compactTables ? '' : 'min-w-[1060px]'
                  }`}
                >
                <thead>
                  <tr className="f1-carbon-weave border-b border-[var(--sw-border)]">
                    <th
                      className={`py-3 ${compactTables ? 'px-2 w-12' : 'px-3 w-[64px]'} text-left text-xs font-bold`}
                      style={{ color: 'var(--sw-primary)' }}
                    >
                      POS
                    </th>
                    <th
                      className={`py-3 ${compactTables ? 'px-2' : 'px-3 min-w-[230px]'} text-left text-xs font-bold`}
                      style={{ color: 'var(--sw-bright)' }}
                    >
                      <span className={compactTables ? '' : 'inline-block pl-[42px]'}>CONSTRUCTOR</span>
                    </th>
                    {!compactTables && (
                      <th
                        className="py-3 px-2 text-center w-[62px] text-xs font-bold"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        CHART
                      </th>
                    )}
                    {renderSortHeader(compactTables ? 'SZN' : 'SZNS', 'seasons')}
                    {renderSortHeader('MP', 'mp')}
                    {renderSortHeader('W', 'w')}
                    {!compactTables && (
                      <>
                        <th className="py-3 px-2.5 text-center text-xs font-bold" style={{ color: 'var(--sw-muted)' }}>
                          D
                        </th>
                        <th className="py-3 px-2.5 text-center text-xs font-bold" style={{ color: 'var(--sw-muted)' }}>
                          L
                        </th>
                      </>
                    )}
                    {renderSortHeader('GD', 'gd')}
                    {renderSortHeader('PTS', 'pts', 'center', true)}
                    {renderSortHeader('PPG', 'ppg')}
                    {!compactTables && renderSortHeader('WIN %', 'winRate')}
                    {renderSortHeader(compactTables ? 'TTL' : 'TITLES', 'titles')}
                    {!compactTables && renderSortHeader('BEST', 'bestPos', 'right')}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row: AllTimeClubRow, idx) => {
                    const rank = idx + 1;
                    const isPlotted = activePlottedClubs.includes(row.club);
                    const plotIdx = activePlottedClubs.indexOf(row.club);
                    const plotColor =
                      plotIdx >= 0
                        ? TRAJECTORY_SERIES_COLORS[plotIdx % TRAJECTORY_SERIES_COLORS.length]
                        : undefined;
                    const meta = getClubMeta(row.club, state.clubMeta);

                    return (
                      <tr
                        key={row.club}
                        className="border-b border-[var(--sw-dim)] last:border-b-0 transition-colors"
                      >
                        <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                          <F1PosBadge
                            label={`P${rank}`}
                            variant={rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'neutral'}
                          />
                        </td>
                        <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                          <button
                            type="button"
                            onClick={() => onInspectClub(row.club)}
                            className={`group flex items-center ${
                              compactTables ? 'gap-2 max-w-[190px]' : 'gap-2 max-w-[300px]'
                            } text-left min-w-0`}
                            title={`Inspect ${row.club} Dossier (${meta.planet})`}
                          >
                            <F1LiveryBar
                              clubName={row.club}
                              clubMeta={state.clubMeta}
                              height={compactTables ? 18 : 24}
                            />
                            <span
                              className={`${
                                compactTables ? 'w-6 h-6' : 'w-8 h-8'
                              } shrink-0 inline-flex items-center justify-center`}
                            >
                              <ClubCrest
                                name={row.club}
                                clubMeta={state.clubMeta}
                                size={compactTables ? 20 : 25}
                              />
                            </span>
                            <span
                              className={`${
                                compactTables ? 'text-xs' : 'text-sm'
                              } font-bold uppercase text-white group-hover:underline truncate`}
                            >
                              {row.club}
                            </span>
                            {!compactTables && (
                              <ExternalLink className="w-3 h-3 shrink-0 opacity-0 group-hover:opacity-75 transition-opacity text-white" />
                            )}
                          </button>
                        </td>
                        {!compactTables && (
                          <td className="py-2.5 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleChartClub(row.club)}
                              aria-pressed={isPlotted}
                              title={
                                isPlotted
                                  ? `Remove ${row.club} from finish chart`
                                  : `Compare ${row.club} on finish chart`
                              }
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-[2px] border transition-colors ${
                                isPlotted
                                  ? 'bg-white text-[var(--sw-on-primary)] border-white'
                                  : 'bg-white/[0.04] text-white/60 border-white/15 hover:text-white hover:border-white/50'
                              }`}
                            >
                              <LineChart className="w-3.5 h-3.5" />
                            </button>
                            {plotColor && (
                              <span
                                className="block mx-auto mt-0.5 w-4 h-[2px]"
                                style={{ backgroundColor: plotColor }}
                                aria-hidden="true"
                              />
                            )}
                          </td>
                        )}
                        <td className={`py-2.5 ${compactTables ? 'px-1.5 text-xs' : 'px-2.5 text-sm'} text-center sw-num`}>
                          {row.seasons}
                        </td>
                        <td className={`py-2.5 ${compactTables ? 'px-1.5 text-xs' : 'px-2.5 text-sm'} text-center sw-num`}>
                          {row.mp}
                        </td>
                        <td className={`py-2.5 ${compactTables ? 'px-1.5 text-xs' : 'px-2.5 text-sm'} text-center sw-num`}>
                          {row.w}
                        </td>
                        {!compactTables && (
                          <>
                            <td className="py-2.5 px-2.5 text-center text-sm" style={{ color: 'var(--sw-muted)' }}>
                              {row.d}
                            </td>
                            <td className="py-2.5 px-2.5 text-center text-sm" style={{ color: 'var(--sw-muted)' }}>
                              {row.l}
                            </td>
                          </>
                        )}
                        <td
                          className={`py-2.5 ${compactTables ? 'px-1.5 text-xs' : 'px-2.5 text-sm'} text-center font-bold`}
                          style={{
                            color: !row.hasGd
                              ? 'var(--sw-muted)'
                              : row.gd > 0
                              ? 'var(--sw-promo)'
                              : row.gd < 0
                              ? 'var(--sw-danger)'
                              : 'var(--sw-num)',
                          }}
                        >
                          {!row.hasGd ? '—' : row.gd > 0 ? `+${row.gd}` : row.gd}
                        </td>
                        <td
                          className={`py-2.5 ${compactTables ? 'px-2 text-sm' : 'px-2.5 text-base'} text-center font-bold`}
                          style={{ color: 'var(--sw-primary)' }}
                        >
                          {row.pts}
                        </td>
                        <td className={`py-2.5 ${compactTables ? 'px-1.5 text-xs' : 'px-2.5 text-sm'} text-center sw-num`}>
                          {row.mp > 0 ? row.ppg.toFixed(2) : '—'}
                        </td>
                        {!compactTables && (
                          <td className="py-2.5 px-2.5 text-center text-sm" style={{ color: 'var(--sw-secondary)' }}>
                            {row.mp > 0 ? `${Math.round(row.winRate)}%` : '—'}
                          </td>
                        )}
                        <td
                          className={`py-2.5 ${compactTables ? 'px-2 text-xs' : 'px-2.5 text-sm'} text-center font-bold`}
                          style={{ color: row.titles > 0 ? '#fbbf24' : 'var(--sw-muted)' }}
                        >
                          {row.titles > 0 ? row.titles : '—'}
                        </td>
                        {!compactTables && (
                          <td className="py-2.5 px-3 text-right text-xs font-bold whitespace-nowrap">
                            {row.bestPos > 0 ? (
                              <span
                                style={{
                                  color:
                                    row.bestPos === 1 && row.bestTier === 'premier'
                                      ? '#fbbf24'
                                      : row.bestPos <= 3
                                      ? 'var(--sw-promo)'
                                      : 'var(--sw-bright)',
                                }}
                              >
                                {formatOrdinal(row.bestPos)}
                                {division === 'combined'
                                  ? row.bestTier === 'premier'
                                    ? ' · F1'
                                    : ' · F2'
                                  : ''}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--sw-muted)' }}>—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filteredAndSortedRows.length > 15 && (
              <div
                className="px-4 py-2.5 border-t border-white/10 flex items-center justify-between text-xs font-mono-tech"
                style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
              >
                <span style={{ color: 'var(--sw-muted)' }}>
                  Showing {visibleRows.length} of {filteredAndSortedRows.length} constructors
                </span>
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  className="sw-btn px-3 py-1 text-xs"
                >
                  {showAll ? 'Show Top 15' : `Show All ${filteredAndSortedRows.length}`}
                </button>
              </div>
            )}
          </div>
          )}
        </>
      )}
    </div>
  );
};
