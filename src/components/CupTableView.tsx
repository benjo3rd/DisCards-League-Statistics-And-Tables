import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, GitBranch, Search, Trophy, X } from 'lucide-react';
import type { AppState, ClubMeta, CupSeasonArchive } from '../types';
import { ClubCrest } from './ClubCrest';
import { CupTournamentPanel, type SaveCupTournamentOptions } from './CupTournamentPanel';
import { F1LiveryBar, F1PosBadge } from './StarWarsHud';

interface CupTableViewProps {
  mode: 'ucl' | 'cup';
  state: AppState;
  data: string[][];
  clubMeta?: Record<string, ClubMeta>;
  canEdit?: boolean;
  isMobile?: boolean;
  currentPage: number;
  onChangePage: (page: number) => void;
  onUpdateRow: (seasonIndex: number, updatedRow: string[]) => void;
  onSaveCupTournament: (
    archive: CupSeasonArchive,
    options: SaveCupTournamentOptions
  ) => void;
  onDeleteCupTournament: (key: string) => void;
  onInspectClub?: (club: string) => void;
}

export const CupTableView: React.FC<CupTableViewProps> = ({
  mode,
  state,
  data,
  clubMeta,
  canEdit = false,
  isMobile = false,
  currentPage,
  onChangePage,
  onUpdateRow,
  onSaveCupTournament,
  onDeleteCupTournament,
  onInspectClub,
}) => {
  const [subView, setSubView] = useState<'finals' | 'brackets'>('finals');
  const [filterClub, setFilterClub] = useState('');

  const archivedCount = useMemo(() => {
    const map = state.cupTournaments || {};
    let count = 0;
    for (let i = 0; i < 100; i++) {
      const a = map[`${mode}_${i}`];
      if (a && ((a.rounds && a.rounds.length > 0) || (a.groups && a.groups.length > 0))) {
        count++;
      }
    }
    return count;
  }, [state.cupTournaments, mode]);

  const winnerHeader = 'CHAMPION';

  const visibleIndices = useMemo(() => {
    const q = filterClub.trim().toLowerCase();
    if (q) {
      const matches: number[] = [];
      for (let i = 0; i < 100; i++) {
        const r = data[i];
        if (!r) continue;
        if (
          (r[1] || '').toLowerCase().includes(q) ||
          (r[4] || '').toLowerCase().includes(q) ||
          (r[0] || '').toLowerCase().includes(q)
        ) {
          matches.push(i);
        }
      }
      return matches;
    }
    const start = currentPage * 10;
    return Array.from({ length: 10 }, (_, idx) => start + idx);
  }, [data, currentPage, filterClub]);

  const handleCellChange = (seasonIdx: number, colIdx: number, value: string) => {
    if (!canEdit) return;
    const existing = data[seasonIdx]
      ? [...data[seasonIdx]]
      : [`S${seasonIdx + 1}`, '', '', '', '', '', ''];
    while (existing.length < 7) existing.push('');
    existing[colIdx] = value;
    onUpdateRow(seasonIdx, existing);
  };

  return (
    <div className="space-y-4">
      {/* Sub-view Switcher: Finals Archive | Brackets & Groups */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className={`${
            isMobile ? 'grid grid-cols-2 w-full' : 'inline-flex'
          } border border-[var(--sw-border)] bg-[var(--sw-surface)]`}
        >
          <button
            type="button"
            onClick={() => setSubView('finals')}
            className={`inline-flex items-center justify-center gap-1.5 ${
              isMobile ? 'min-h-[42px] px-2 py-2' : 'px-4 py-2'
            } font-display text-xs uppercase tracking-wider transition-colors`}
            style={{
              backgroundColor: subView === 'finals' ? 'var(--sw-primary)' : 'transparent',
              color: subView === 'finals' ? 'var(--sw-on-accent)' : 'var(--sw-bright)',
            }}
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Finals Archive</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('brackets')}
            className={`inline-flex items-center justify-center gap-1.5 ${
              isMobile ? 'min-h-[42px] px-2 py-2' : 'px-4 py-2'
            } font-display text-xs uppercase tracking-wider transition-colors border-l border-[var(--sw-border)]`}
            style={{
              backgroundColor: subView === 'brackets' ? 'var(--sw-primary)' : 'transparent',
              color: subView === 'brackets' ? 'var(--sw-on-accent)' : 'var(--sw-bright)',
            }}
          >
            <GitBranch className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {mode === 'ucl' ? 'Brackets & Groups' : 'Brackets'}
              {archivedCount > 0 ? ` (${archivedCount})` : ''}
            </span>
          </button>
        </div>

        {!isMobile && (
          <span className="font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
            {subView === 'brackets'
              ? canEdit
                ? 'Scan tournament screenshots or edit rounds manually · Feeds Constructor Dossiers & Trophy Odds'
                : 'Archived knockout brackets & group stage standings'
              : 'Season-by-season finals ledger'}
          </span>
        )}
      </div>

      {subView === 'brackets' ? (
        <CupTournamentPanel
          mode={mode}
          state={state}
          canEdit={canEdit}
          isMobile={isMobile}
          onSaveTournament={onSaveCupTournament}
          onDeleteTournament={onDeleteCupTournament}
          onInspectClub={onInspectClub}
        />
      ) : (
        <>
      {/* Toolbar */}
      <div className={`sw-panel ${isMobile ? 'p-3 space-y-2.5' : 'px-4 py-3 flex flex-wrap items-center justify-between gap-3'}`}>
        <div className={`flex items-center ${isMobile ? 'justify-between gap-2 w-full' : 'gap-3'}`}>
          <select
            aria-label="Season range"
            value={currentPage}
            onChange={(e) => {
              setFilterClub('');
              onChangePage(Number(e.target.value));
            }}
            className={`sw-input px-3 ${isMobile ? 'py-2 flex-1 min-h-[40px]' : 'py-1.5'} font-body text-xs font-semibold`}
          >
            {Array.from({ length: 10 }, (_, i) => (
              <option key={i} value={i}>
                Seasons {i * 10 + 1}–{(i + 1) * 10}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center gap-1.5 font-mono-tech text-xs tabular-nums select-none shrink-0">
            <span className="text-white font-semibold">{currentPage + 1}</span>
            <span className="text-white/35">/</span>
            <span className="text-white/65">10</span>
            <div className="inline-flex items-center gap-1 ml-1">
              <button
                type="button"
                disabled={currentPage === 0 || Boolean(filterClub.trim())}
                onClick={() => onChangePage(Math.max(0, currentPage - 1))}
                className={`${isMobile ? 'w-9 h-9 border border-white/15' : 'w-7 h-7'} inline-flex items-center justify-center rounded-[2px] text-white/80 hover:bg-white hover:text-[var(--sw-on-primary)] disabled:opacity-30 transition-colors`}
                aria-label="Previous decade"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={currentPage === 9 || Boolean(filterClub.trim())}
                onClick={() => onChangePage(Math.min(9, currentPage + 1))}
                className={`${isMobile ? 'w-9 h-9 border border-white/15' : 'w-7 h-7'} inline-flex items-center justify-center rounded-[2px] text-white/80 hover:bg-white hover:text-[var(--sw-on-primary)] disabled:opacity-30 transition-colors`}
                aria-label="Next decade"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className={`flex items-center gap-2.5 flex-wrap ${isMobile ? 'w-full' : 'w-full sm:w-auto'}`}>
          <div className={`relative flex-1 ${isMobile ? 'w-full' : 'sm:w-56'}`}>
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--sw-muted)' }}
            />
            <input
              type="text"
              value={filterClub}
              onChange={(e) => setFilterClub(e.target.value)}
              placeholder="Filter constructor or season..."
              className={`sw-input w-full pl-8 pr-8 ${isMobile ? 'py-2 min-h-[40px]' : 'py-1.5'} text-xs font-mono-tech`}
            />
            {filterClub && (
              <button
                type="button"
                onClick={() => setFilterClub('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-[var(--sw-surface-hover)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Stacked Cup Final Cards */}
      {isMobile ? (
        <div className="space-y-2.5">
          {visibleIndices.length === 0 ? (
            <div className="sw-panel py-10 px-4 text-center text-xs font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
              No finals match &ldquo;{filterClub}&rdquo;.
            </div>
          ) : (
            visibleIndices.map((seasonIdx) => {
              const row = data[seasonIdx] || [`S${seasonIdx + 1}`, '', '', '', '', '', ''];
              const hasPen = Boolean((row[5] ?? '').trim() || (row[6] ?? '').trim());
              const winnerName = (row[1] ?? '').trim();
              const runnerName = (row[4] ?? '').trim();
              const winnerScore = (row[2] ?? '').trim();
              const runnerScore = (row[3] ?? '').trim();

              return (
                <article key={seasonIdx} className="sw-panel overflow-hidden font-mono-tech tabular-nums">
                  <div aria-hidden="true" className="f1-checkered-strip w-full" />
                  <div
                    className="f1-carbon-weave px-3 py-1.5 border-b border-[var(--sw-border)] flex items-center justify-between gap-2"
                  >
                    {canEdit ? (
                      <input
                        type="text"
                        value={row[0] ?? `S${seasonIdx + 1}`}
                        onChange={(e) => handleCellChange(seasonIdx, 0, e.target.value)}
                        className="sw-cell-input w-16 px-1 py-0.5 text-xs font-bold"
                        style={{ color: 'var(--sw-primary)' }}
                      />
                    ) : (
                      <span className="font-f1-speed text-xs uppercase tracking-wider" style={{ color: 'var(--sw-primary)' }}>
                        {row[0] || `S${seasonIdx + 1}`} Final
                      </span>
                    )}

                    {canEdit ? (
                      <div className="inline-flex items-center gap-1 text-[11px]">
                        <span style={{ color: hasPen ? 'var(--sw-holo)' : 'var(--sw-muted)' }}>PEN</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={row[5] ?? ''}
                          onChange={(e) => handleCellChange(seasonIdx, 5, e.target.value)}
                          placeholder="-"
                          aria-label="Winner penalty score"
                          className="sw-input w-7 py-0.5 text-center text-[11px] font-bold"
                        />
                        <span style={{ color: 'var(--sw-muted)' }}>-</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={row[6] ?? ''}
                          onChange={(e) => handleCellChange(seasonIdx, 6, e.target.value)}
                          placeholder="-"
                          aria-label="Runner-up penalty score"
                          className="sw-input w-7 py-0.5 text-center text-[11px] font-bold"
                        />
                      </div>
                    ) : hasPen ? (
                      <span
                        className="text-[11px] font-bold"
                        style={{ color: 'var(--sw-holo)' }}
                      >
                        PEN ({(row[5] ?? '').trim() || '-'}-{(row[6] ?? '').trim() || '-'})
                      </span>
                    ) : null}
                  </div>

                  <div className="divide-y divide-[var(--sw-dim)]">
                    {/* Winner Row */}
                    <div
                      className="px-3 py-2.5 flex items-center justify-between gap-2"
                      style={{ backgroundColor: winnerName ? 'rgba(255,255,255,0.04)' : undefined }}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <F1PosBadge label="P1" variant="gold" />
                        <F1LiveryBar clubName={winnerName} clubMeta={clubMeta} height={22} />
                        <span className="w-6 h-6 shrink-0 inline-flex items-center justify-center">
                          {winnerName ? <ClubCrest name={winnerName} clubMeta={clubMeta} size={22} /> : null}
                        </span>
                        {canEdit ? (
                          <input
                            type="text"
                            list="clubsDatalist"
                            value={row[1] ?? ''}
                            onChange={(e) => handleCellChange(seasonIdx, 1, e.target.value)}
                            placeholder="WINNER..."
                            className="sw-input flex-1 min-w-0 px-2 py-1 text-xs uppercase font-bold"
                            style={{ color: 'var(--sw-primary)' }}
                          />
                        ) : (
                          <div className="min-w-0 flex-1">
                            {winnerName && onInspectClub ? (
                              <button
                                type="button"
                                onClick={() => onInspectClub(winnerName.toUpperCase())}
                                className="block w-full text-left text-xs font-bold uppercase truncate hover:underline"
                                style={{ color: 'var(--sw-primary)' }}
                              >
                                {winnerName}
                              </button>
                            ) : (
                              <span className="block text-xs font-bold uppercase truncate" style={{ color: winnerName ? 'var(--sw-primary)' : 'var(--sw-muted)' }}>
                                {winnerName || '—'}
                              </span>
                            )}
                            {winnerName && (
                              <span className="block text-[9px] uppercase" style={{ color: 'var(--sw-promo)' }}>
                                Winner
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      {canEdit ? (
                        <input
                          type="text"
                          inputMode="numeric"
                          value={row[2] ?? ''}
                          onChange={(e) => handleCellChange(seasonIdx, 2, e.target.value)}
                          placeholder="0"
                          aria-label="Winner score"
                          className="sw-input w-11 py-1 text-center text-sm font-bold shrink-0"
                        />
                      ) : (
                        <span className="text-base font-bold shrink-0" style={{ color: 'var(--sw-primary)' }}>
                          {winnerScore || '—'}
                        </span>
                      )}
                    </div>

                    {/* Runner-Up Row */}
                    <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <F1PosBadge label="P2" variant="silver" />
                        <F1LiveryBar clubName={runnerName} clubMeta={clubMeta} height={22} />
                        <span className="w-6 h-6 shrink-0 inline-flex items-center justify-center">
                          {runnerName ? <ClubCrest name={runnerName} clubMeta={clubMeta} size={22} /> : null}
                        </span>
                        {canEdit ? (
                          <input
                            type="text"
                            list="clubsDatalist"
                            value={row[4] ?? ''}
                            onChange={(e) => handleCellChange(seasonIdx, 4, e.target.value)}
                            placeholder="RUNNER-UP..."
                            className="sw-input flex-1 min-w-0 px-2 py-1 text-xs uppercase font-bold"
                            style={{ color: 'var(--sw-num)' }}
                          />
                        ) : (
                          <div className="min-w-0 flex-1">
                            {runnerName && onInspectClub ? (
                              <button
                                type="button"
                                onClick={() => onInspectClub(runnerName.toUpperCase())}
                                className="block w-full text-left text-xs font-semibold uppercase truncate hover:underline"
                                style={{ color: 'var(--sw-bright)' }}
                              >
                                {runnerName}
                              </button>
                            ) : (
                              <span className="block text-xs font-semibold uppercase truncate" style={{ color: 'var(--sw-muted)' }}>
                                {runnerName || '—'}
                              </span>
                            )}
                            {runnerName && (
                              <span className="block text-[9px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                                Runner-Up
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      {canEdit ? (
                        <input
                          type="text"
                          inputMode="numeric"
                          value={row[3] ?? ''}
                          onChange={(e) => handleCellChange(seasonIdx, 3, e.target.value)}
                          placeholder="0"
                          aria-label="Runner-up score"
                          className="sw-input w-11 py-1 text-center text-sm font-bold shrink-0"
                        />
                      ) : (
                        <span className="text-base font-bold shrink-0" style={{ color: 'var(--sw-muted)' }}>
                          {runnerScore || '—'}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : (
      /* Cup Finals Scoreboard Table (Desktop) */
      <div className="sw-panel overflow-hidden">
        <div aria-hidden="true" className="f1-checkered-strip w-full" />
        <div className="overflow-x-auto">
          <table className="f1-timing-table table-fixed w-full border-collapse font-mono-tech tabular-nums min-w-[780px]">
            <colgroup>
              <col className="w-[96px]" />
              <col />
              <col className="w-[52px]" />
              <col className="w-[18px]" />
              <col className="w-[52px]" />
              <col className="w-[96px]" />
              <col />
            </colgroup>
            <thead>
              <tr className="f1-carbon-weave border-b border-[var(--sw-border)]">
                <th className="py-3 px-4 text-left text-xs font-bold" style={{ color: 'var(--sw-primary)' }}>
                  SZN
                </th>
                <th className="py-3 px-3 text-right text-xs font-bold" style={{ color: 'var(--sw-primary)' }}>
                  <span className="inline-flex items-center gap-2 pr-[40px]">
                    <span>{winnerHeader}</span>
                    <F1PosBadge label="P1" variant="gold" />
                  </span>
                </th>
                <th className="py-3 px-1 text-center text-xs font-bold" style={{ color: 'var(--sw-num)' }}>
                  SCORE
                </th>
                <th className="py-3 px-0 text-center text-sm font-bold" style={{ color: 'var(--sw-muted)' }}>
                  -
                </th>
                <th className="py-3 px-1 text-center text-xs font-bold" style={{ color: 'var(--sw-num)' }}>
                  SCORE
                </th>
                <th
                  className="py-3 px-1 text-center text-xs font-bold"
                  style={{ color: 'var(--sw-holo)' }}
                  title="Optional Penalty Shootout Score (Winner - Runner-Up)"
                >
                  PEN
                </th>
                <th className="py-3 px-3 text-left text-xs font-bold" style={{ color: 'var(--sw-bright)' }}>
                  <span className="inline-flex items-center gap-2 pl-[40px]">
                    <F1PosBadge label="P2" variant="silver" />
                    <span>RUNNER-UP</span>
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleIndices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm" style={{ color: 'var(--sw-muted)' }}>
                    No finals match &ldquo;{filterClub}&rdquo;.
                  </td>
                </tr>
              ) : (
                visibleIndices.map((seasonIdx) => {
                  const row = data[seasonIdx] || [`S${seasonIdx + 1}`, '', '', '', '', '', ''];
                  const hasPen = Boolean((row[5] ?? '').trim() || (row[6] ?? '').trim());

                  const winnerName = (row[1] ?? '').trim();
                  const runnerName = (row[4] ?? '').trim();
                  const winnerScore = (row[2] ?? '').trim();
                  const runnerScore = (row[3] ?? '').trim();

                  return (
                    <tr
                      key={seasonIdx}
                      className="gta-menu-row last:border-b-0"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {canEdit ? (
                          <input
                            type="text"
                            value={row[0] ?? `S${seasonIdx + 1}`}
                            onChange={(e) => handleCellChange(seasonIdx, 0, e.target.value)}
                            className="sw-cell-input w-[62px] px-1.5 py-1 text-xs font-bold text-left"
                            style={{ color: 'var(--sw-primary)' }}
                          />
                        ) : (
                          <span
                            className="inline-block px-1 py-1 text-xs font-bold text-left"
                            style={{ color: 'var(--sw-primary)' }}
                          >
                            {row[0] || `S${seasonIdx + 1}`}
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-end gap-2 min-w-0">
                          {canEdit ? (
                            <input
                              type="text"
                              list="clubsDatalist"
                              value={row[1] ?? ''}
                              onChange={(e) => handleCellChange(seasonIdx, 1, e.target.value)}
                              placeholder="CHAMPION..."
                              className="sw-cell-input w-full min-w-0 px-2.5 py-1.5 text-sm text-right uppercase font-bold"
                              style={{ color: 'var(--sw-primary)' }}
                            />
                          ) : winnerName ? (
                            onInspectClub ? (
                              <button
                                type="button"
                                onClick={() => onInspectClub(winnerName.toUpperCase())}
                                className="min-w-0 truncate px-1 py-1 text-sm text-right uppercase font-bold hover:underline"
                                style={{ color: 'var(--sw-primary)' }}
                              >
                                {winnerName}
                              </button>
                            ) : (
                              <span
                                className="min-w-0 truncate px-1 py-1 text-sm text-right uppercase font-bold"
                                style={{ color: 'var(--sw-primary)' }}
                              >
                                {winnerName}
                              </span>
                            )
                          ) : (
                            <span className="text-sm text-right" style={{ color: 'var(--sw-muted)' }}>
                              —
                            </span>
                          )}
                          <span className="w-7 h-7 shrink-0 inline-flex items-center justify-center">
                            {winnerName ? (
                              <ClubCrest
                                name={winnerName}
                                clubMeta={clubMeta}
                                size={23}
                              />
                            ) : null}
                          </span>
                          {winnerName ? (
                            <F1LiveryBar clubName={winnerName} clubMeta={clubMeta} height={22} />
                          ) : (
                            <span aria-hidden="true" className="w-[3px] h-[22px] shrink-0" />
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-1 text-center">
                        {canEdit ? (
                          <input
                            type="text"
                            inputMode="numeric"
                            value={row[2] ?? ''}
                            onChange={(e) => handleCellChange(seasonIdx, 2, e.target.value)}
                            placeholder="0"
                            aria-label="Winner score"
                            className="sw-cell-input sw-cell-num w-full px-1 py-1 text-center text-base"
                          />
                        ) : (
                          <span className="sw-num inline-block px-1 py-1 text-base font-bold">
                            {winnerScore || '—'}
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-0 text-center text-base font-bold" style={{ color: 'var(--sw-muted)' }}>
                        -
                      </td>

                      <td className="py-2.5 px-1 text-center">
                        {canEdit ? (
                          <input
                            type="text"
                            inputMode="numeric"
                            value={row[3] ?? ''}
                            onChange={(e) => handleCellChange(seasonIdx, 3, e.target.value)}
                            placeholder="0"
                            aria-label="Runner-up score"
                            className="sw-cell-input sw-cell-num w-full px-1 py-1 text-center text-base"
                          />
                        ) : (
                          <span className="sw-num inline-block px-1 py-1 text-base font-bold">
                            {runnerScore || '—'}
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-1 text-center">
                        {canEdit ? (
                          <div
                            className="inline-flex items-center justify-center gap-0.5 rounded-[3px] px-1.5 py-0.5 border min-w-[74px]"
                            style={{
                              borderColor: hasPen ? 'var(--sw-holo)' : 'rgba(255, 255, 255, 0.14)',
                              backgroundColor: hasPen
                                ? 'rgba(245, 197, 66, 0.12)'
                                : 'rgba(255, 255, 255, 0.025)',
                            }}
                          >
                            <input
                              type="text"
                              inputMode="numeric"
                              value={row[5] ?? ''}
                              onChange={(e) => handleCellChange(seasonIdx, 5, e.target.value)}
                              placeholder="-"
                              aria-label="Winner penalty score"
                              className="sw-cell-input w-6 py-0.5 text-center text-xs font-bold"
                              style={{ color: hasPen ? 'var(--sw-holo)' : 'var(--sw-muted)' }}
                            />
                            <span
                              className="text-[11px] font-bold"
                              style={{ color: hasPen ? 'var(--sw-holo)' : 'rgba(255, 255, 255, 0.35)' }}
                            >
                              -
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={row[6] ?? ''}
                              onChange={(e) => handleCellChange(seasonIdx, 6, e.target.value)}
                              placeholder="-"
                              aria-label="Runner-up penalty score"
                              className="sw-cell-input w-6 py-0.5 text-center text-xs font-bold"
                              style={{ color: hasPen ? 'var(--sw-holo)' : 'var(--sw-muted)' }}
                            />
                          </div>
                        ) : hasPen ? (
                          <span
                            className="inline-flex items-center justify-center gap-1.5 rounded-[3px] px-2 py-1 border min-w-[74px] text-xs font-bold tabular-nums leading-none"
                            style={{
                              borderColor: 'var(--sw-holo)',
                              backgroundColor: 'rgba(245, 197, 66, 0.12)',
                              color: 'var(--sw-holo)',
                            }}
                          >
                            <span>{(row[5] ?? '').trim() || '-'}</span>
                            <span>-</span>
                            <span>{(row[6] ?? '').trim() || '-'}</span>
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center justify-center gap-2 rounded-[3px] px-2 py-1 border min-w-[74px] text-xs font-bold tabular-nums leading-none"
                            style={{
                              borderColor: 'rgba(255, 255, 255, 0.14)',
                              backgroundColor: 'rgba(255, 255, 255, 0.025)',
                              color: 'rgba(255, 255, 255, 0.35)',
                            }}
                            aria-label="No penalty shootout"
                          >
                            <span>-</span>
                            <span>-</span>
                            <span>-</span>
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-start gap-2 min-w-0">
                          {runnerName ? (
                            <F1LiveryBar clubName={runnerName} clubMeta={clubMeta} height={22} />
                          ) : (
                            <span aria-hidden="true" className="w-[3px] h-[22px] shrink-0" />
                          )}
                          <span className="w-7 h-7 shrink-0 inline-flex items-center justify-center">
                            {runnerName ? (
                              <ClubCrest
                                name={runnerName}
                                clubMeta={clubMeta}
                                size={23}
                              />
                            ) : null}
                          </span>
                          {canEdit ? (
                            <input
                              type="text"
                              list="clubsDatalist"
                              value={row[4] ?? ''}
                              onChange={(e) => handleCellChange(seasonIdx, 4, e.target.value)}
                              placeholder="RUNNER-UP..."
                              className="sw-cell-input w-full min-w-0 px-2.5 py-1.5 text-sm text-left uppercase font-bold"
                              style={{ color: 'var(--sw-num)' }}
                            />
                          ) : runnerName ? (
                            onInspectClub ? (
                              <button
                                type="button"
                                onClick={() => onInspectClub(runnerName.toUpperCase())}
                                className="min-w-0 truncate px-1 py-1 text-sm text-left uppercase font-bold hover:underline"
                                style={{ color: 'var(--sw-num)' }}
                              >
                                {runnerName}
                              </button>
                            ) : (
                              <span
                                className="min-w-0 truncate px-1 py-1 text-sm text-left uppercase font-bold"
                                style={{ color: 'var(--sw-num)' }}
                              >
                                {runnerName}
                              </span>
                            )
                          ) : (
                            <span className="text-sm text-left" style={{ color: 'var(--sw-muted)' }}>
                              —
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
        {canEdit ? (
          <>
            If a final was decided by penalties, enter the shootout score in the <span style={{ color: 'var(--sw-holo)' }}>PEN</span> column (e.g. 2 - 2 with (5-4)). It automatically syncs across Season Review, Constructor Dossiers, and Trophy Odds.
          </>
        ) : (
          <>
            Penalty shootout scores appear in the <span style={{ color: 'var(--sw-holo)' }}>PEN</span> column when a final went to penalties. Click any constructor to inspect its full dossier.
          </>
        )}
      </p>
        </>
      )}
    </div>
  );
};
