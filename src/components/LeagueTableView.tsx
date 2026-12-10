import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import type { ClubMeta, LeagueTableMode } from '../types';
import { calcPts } from '../utils/storage';
import { ClubCrest } from './ClubCrest';

interface LeagueTableViewProps {
  mode: LeagueTableMode;
  data: string[][];
  clubMeta?: Record<string, ClubMeta>;
  currentPage: number;
  canEdit?: boolean;
  onChangePage: (page: number) => void;
  onUpdateRow: (seasonIndex: number, updatedRow: string[]) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
  onInspectClub?: (clubName: string) => void;
}

const MODE_META: Record<
  LeagueTableMode,
  {
    title: string;
    headers: readonly [string, string, string];
    note: string;
    readOnlyNote: string;
    accent: 'primary' | 'promo' | 'danger';
  }
> = {
  premier: {
    title: 'VICE CITY ELITE DIVISION — TOP 3',
    headers: ['ELITE CHAMPION', 'RUNNER-UP', '3RD PLACE'],
    note: 'Top 3 finishers in the Vice City Elite Division. Double-click any SZN code to inspect its full Season Summary.',
    readOnlyNote: 'Top 3 finishers in the Vice City Elite Division. Click any SZN code for Season Summary or any club for its Dossier.',
    accent: 'primary',
  },
  relegation: {
    title: 'VICE CITY ELITE RELEGATION ZONE',
    headers: ['RELEGATED (3RD LAST)', 'RELEGATED (2ND LAST)', 'RELEGATED (DEAD LAST)'],
    note: 'Bottom 3 clubs relegated from Vice City Elite Division down to the Port Gellhorn Regional Division (adapts to any division size).',
    readOnlyNote: 'Bottom 3 clubs relegated from Vice City Elite Division down to the Port Gellhorn Regional Division.',
    accent: 'danger',
  },
  championship: {
    title: 'PORT GELLHORN REGIONAL DIVISION — PROMOTIONS',
    headers: ['CHAMPION (PROMOTED)', '2ND (PROMOTED)', '3RD (PROMOTED)'],
    note: 'Top 3 clubs promoted from the Port Gellhorn Regional Division up into the Vice City Elite Division.',
    readOnlyNote: 'Top 3 clubs promoted from the Port Gellhorn Regional Division up into the Vice City Elite Division.',
    accent: 'promo',
  },
};

export const LeagueTableView: React.FC<LeagueTableViewProps> = ({
  mode,
  data,
  clubMeta,
  currentPage,
  canEdit = false,
  onChangePage,
  onUpdateRow,
  onOpenSeasonSummary,
  onInspectClub,
}) => {
  const [filterClub, setFilterClub] = useState('');
  const meta = MODE_META[mode];

  const accentColor =
    meta.accent === 'promo'
      ? 'var(--sw-promo)'
      : meta.accent === 'danger'
      ? 'var(--sw-danger)'
      : 'var(--sw-primary)';

  const visibleIndices = useMemo(() => {
    const q = filterClub.trim().toLowerCase();
    if (q) {
      const matches: number[] = [];
      for (let i = 0; i < 100; i++) {
        const r = data[i];
        if (!r) continue;
        if (
          (r[1] || '').toLowerCase().includes(q) ||
          (r[8] || '').toLowerCase().includes(q) ||
          (r[15] || '').toLowerCase().includes(q) ||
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
      : [`S${seasonIdx + 1}`, ...Array(21).fill('')];
    existing[colIdx] = value;
    existing[7] = calcPts(existing[3], existing[4]);
    existing[14] = calcPts(existing[10], existing[11]);
    existing[21] = calcPts(existing[17], existing[18]);
    onUpdateRow(seasonIdx, existing);
  };

  return (
    <div className="space-y-4">
      {/* Pagination + Search Bar */}
      <div className="sw-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <select
            aria-label="Season range"
            value={currentPage}
            onChange={(e) => {
              setFilterClub('');
              onChangePage(Number(e.target.value));
            }}
            className="sw-input px-3 py-1.5 font-body text-xs font-semibold"
          >
            {Array.from({ length: 10 }, (_, i) => (
              <option key={i} value={i}>
                Seasons {i * 10 + 1}–{(i + 1) * 10}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center gap-2 font-mono-tech text-xs tabular-nums select-none">
            <span className="text-white font-semibold">{currentPage + 1}</span>
            <span className="text-white/35">/</span>
            <span className="text-white/65">10</span>
            <div className="inline-flex items-center gap-1 ml-1">
              <button
                type="button"
                disabled={currentPage === 0 || Boolean(filterClub.trim())}
                onClick={() => onChangePage(Math.max(0, currentPage - 1))}
                className="w-7 h-7 inline-flex items-center justify-center rounded-[2px] text-white/80 hover:bg-white hover:text-[var(--sw-on-primary)] disabled:opacity-30 transition-colors"
                aria-label="Previous decade"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={currentPage === 9 || Boolean(filterClub.trim())}
                onClick={() => onChangePage(Math.min(9, currentPage + 1))}
                className="w-7 h-7 inline-flex items-center justify-center rounded-[2px] text-white/80 hover:bg-white hover:text-[var(--sw-on-primary)] disabled:opacity-30 transition-colors"
                aria-label="Next decade"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto">
          <div className="relative flex-1 sm:w-60">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--sw-muted)' }}
            />
            <input
              type="text"
              value={filterClub}
              onChange={(e) => setFilterClub(e.target.value)}
              placeholder="Filter club or season..."
              className="sw-input w-full pl-8 pr-8 py-1.5 text-xs font-mono-tech"
            />
            {filterClub && (
              <button
                type="button"
                onClick={() => setFilterClub('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 hover:bg-[var(--sw-surface-hover)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 22-Column High-Contrast Scoreboard Grid with Fixed Logo Gutters & Symmetrical Blocks */}
      <div className="sw-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full table-fixed border-collapse font-mono-tech tabular-nums min-w-[1440px]">
            <thead>
              <tr
                className="border-b border-[var(--sw-border)]"
                style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
              >
                <th
                  className="py-3 px-3 text-left w-[62px] text-xs font-bold border-r border-[var(--sw-border)]"
                  style={{ color: 'var(--sw-primary)' }}
                >
                  SZN
                </th>
                {meta.headers.map((title, groupIdx) => (
                  <React.Fragment key={title}>
                    <th
                      className="py-3 px-3 text-left text-[11px] font-bold tracking-wider"
                      style={{ color: groupIdx === 0 ? accentColor : 'var(--sw-bright)' }}
                    >
                      <span className="inline-block pl-[36px]">{title}</span>
                    </th>
                    <th className="py-3 px-1 text-center w-[40px] text-[11px] font-bold" style={{ color: 'var(--sw-muted)' }}>
                      MP
                    </th>
                    <th className="py-3 px-1 text-center w-[36px] text-[11px] font-bold" style={{ color: 'var(--sw-muted)' }}>
                      W
                    </th>
                    <th className="py-3 px-1 text-center w-[36px] text-[11px] font-bold" style={{ color: 'var(--sw-muted)' }}>
                      D
                    </th>
                    <th className="py-3 px-1 text-center w-[36px] text-[11px] font-bold" style={{ color: 'var(--sw-muted)' }}>
                      L
                    </th>
                    <th className="py-3 px-1 text-center w-[48px] text-[11px] font-bold" style={{ color: 'var(--sw-muted)' }}>
                      GD
                    </th>
                    <th
                      className={`py-3 px-2 text-center w-[50px] text-xs font-bold ${
                        groupIdx < 2 ? 'border-r border-[var(--sw-border)]' : ''
                      }`}
                      style={{ color: 'var(--sw-primary)' }}
                    >
                      PTS
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleIndices.length === 0 ? (
                <tr>
                  <td colSpan={22} className="py-12 text-center text-sm" style={{ color: 'var(--sw-muted)' }}>
                    No seasons match &ldquo;{filterClub}&rdquo;.
                  </td>
                </tr>
              ) : (
                visibleIndices.map((seasonIdx) => {
                  const row = data[seasonIdx] || [`S${seasonIdx + 1}`, ...Array(21).fill('')];
                  const blocks = [
                    { club: 1, mp: 2, w: 3, d: 4, l: 5, gd: 6, pts: 7 },
                    { club: 8, mp: 9, w: 10, d: 11, l: 12, gd: 13, pts: 14 },
                    { club: 15, mp: 16, w: 17, d: 18, l: 19, gd: 20, pts: 21 },
                  ];

                  return (
                    <tr
                      key={seasonIdx}
                      className="gta-menu-row last:border-b-0"
                    >
                      <td className="py-2 px-2 border-r border-[var(--sw-border)]">
                        {canEdit ? (
                          <input
                            type="text"
                            value={row[0] ?? `S${seasonIdx + 1}`}
                            onChange={(e) => handleCellChange(seasonIdx, 0, e.target.value)}
                            aria-label={`Season ${seasonIdx + 1} label`}
                            className="sw-cell-input w-full px-1 py-1 text-xs font-bold text-left"
                            style={{ color: 'var(--sw-primary)' }}
                            onDoubleClick={() => onOpenSeasonSummary(seasonIdx)}
                            title="Double-click to open Season Summary"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenSeasonSummary(seasonIdx)}
                            className="w-full px-1 py-1 text-xs font-bold text-left hover:underline"
                            style={{ color: 'var(--sw-primary)' }}
                            title="Open Season Summary"
                          >
                            {row[0] || `S${seasonIdx + 1}`}
                          </button>
                        )}
                      </td>

                      {blocks.map((b, bIdx) => {
                        const clubName = (row[b.club] ?? '').trim();
                        return (
                          <React.Fragment key={b.club}>
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-8 h-8 shrink-0 inline-flex items-center justify-center">
                                  {clubName ? (
                                    <ClubCrest
                                      name={row[b.club]}
                                      clubMeta={clubMeta}
                                      size={24}
                                    />
                                  ) : null}
                                </span>
                                {canEdit ? (
                                  <input
                                    type="text"
                                    list="clubsDatalist"
                                    value={row[b.club] ?? ''}
                                    onChange={(e) => handleCellChange(seasonIdx, b.club, e.target.value)}
                                    placeholder="—"
                                    aria-label={`Season ${seasonIdx + 1} ${meta.headers[bIdx]} club`}
                                    className="sw-cell-input w-full min-w-0 px-1 py-1 text-xs text-left uppercase font-bold"
                                    style={{ color: bIdx === 0 ? accentColor : 'var(--sw-num)' }}
                                  />
                                ) : clubName && onInspectClub ? (
                                  <button
                                    type="button"
                                    onClick={() => onInspectClub(clubName)}
                                    className="w-full min-w-0 px-1 py-1 text-xs text-left uppercase font-bold truncate hover:underline"
                                    style={{ color: bIdx === 0 ? accentColor : 'var(--sw-num)' }}
                                    title={`Open ${clubName} Club Dossier`}
                                  >
                                    {clubName}
                                  </button>
                                ) : (
                                  <span
                                    className="w-full min-w-0 px-1 py-1 text-xs text-left uppercase font-bold truncate"
                                    style={{
                                      color: clubName
                                        ? bIdx === 0
                                          ? accentColor
                                          : 'var(--sw-num)'
                                        : 'rgba(255, 255, 255, 0.28)',
                                    }}
                                  >
                                    {clubName || '—'}
                                  </span>
                                )}
                              </div>
                            </td>
                            {([b.mp, b.w, b.d, b.l] as const).map((col) => (
                              <td key={col} className="py-2 px-0.5 text-center">
                                {canEdit ? (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={row[col] ?? ''}
                                    onChange={(e) => handleCellChange(seasonIdx, col, e.target.value)}
                                    className="sw-cell-input sw-cell-num w-full px-0.5 py-1 text-sm text-center"
                                  />
                                ) : (
                                  <span
                                    className="inline-block w-full px-0.5 py-1 text-sm text-center"
                                    style={{ color: 'var(--sw-num)' }}
                                  >
                                    {row[col] || ''}
                                  </span>
                                )}
                              </td>
                            ))}
                            <td className="py-2 px-0.5 text-center">
                              {canEdit ? (
                                <input
                                  type="text"
                                  value={row[b.gd] ?? ''}
                                  onChange={(e) => handleCellChange(seasonIdx, b.gd, e.target.value)}
                                  className="sw-cell-input sw-cell-num w-full px-0.5 py-1 text-sm text-center"
                                />
                              ) : (
                                <span
                                  className="inline-block w-full px-0.5 py-1 text-sm text-center"
                                  style={{ color: 'var(--sw-num)' }}
                                >
                                  {row[b.gd] || ''}
                                </span>
                              )}
                            </td>
                            <td
                              className={`py-2 px-2 text-center text-sm font-bold ${
                                bIdx < 2 ? 'border-r border-[var(--sw-border)]' : ''
                              }`}
                              style={{ color: 'var(--sw-primary)' }}
                              title="Auto-calculated: (W × 3) + D"
                            >
                              {row[b.pts] || ''}
                            </td>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
        {canEdit ? `${meta.note} Points auto-calculate from (W × 3) + D.` : meta.readOnlyNote}
      </p>
    </div>
  );
};
