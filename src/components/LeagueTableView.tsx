import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import type { ClubMeta, LeagueTableMode } from '../types';
import { calcPts } from '../utils/storage';
import { ClubCrest } from './ClubCrest';
import { F1LiveryBar, F1PosBadge } from './StarWarsHud';

interface LeagueTableViewProps {
  mode: LeagueTableMode;
  data: string[][];
  clubMeta?: Record<string, ClubMeta>;
  currentPage: number;
  canEdit?: boolean;
  isMobile?: boolean;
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
    title: 'FIA FORMULA ONE WORLD CHAMPIONSHIP — TOP 3',
    headers: ['F1 WORLD CHAMPION', 'RUNNER-UP', '3RD PLACE'],
    note: 'Top 3 constructors in the FIA Formula One World Championship. Double-click any SZN code to inspect its full Season Review.',
    readOnlyNote: 'Top 3 constructors in the FIA Formula One World Championship. Click any SZN code for Season Review or any constructor for its Dossier.',
    accent: 'primary',
  },
  relegation: {
    title: 'FIA FORMULA ONE DROP ZONE',
    headers: ['DROPPED (3RD LAST)', 'DROPPED (2ND LAST)', 'DROPPED (DEAD LAST)'],
    note: 'Bottom 3 constructors relegated from the FIA Formula One World Championship down to the FIA Formula Two Championship.',
    readOnlyNote: 'Bottom 3 constructors relegated from the FIA Formula One World Championship down to the FIA Formula Two Championship.',
    accent: 'danger',
  },
  championship: {
    title: 'FIA FORMULA TWO CHAMPIONSHIP — PROMOTIONS',
    headers: ['F2 CHAMPION (PROMOTED)', '2ND (PROMOTED)', '3RD (PROMOTED)'],
    note: 'Top 3 constructors promoted from the FIA Formula Two Championship up into the FIA Formula One World Championship.',
    readOnlyNote: 'Top 3 constructors promoted from the FIA Formula Two Championship up into the FIA Formula One World Championship.',
    accent: 'promo',
  },
};

export const LeagueTableView: React.FC<LeagueTableViewProps> = ({
  mode,
  data,
  clubMeta,
  currentPage,
  canEdit = false,
  isMobile = false,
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
                className={`${isMobile ? 'w-9 h-9' : 'w-7 h-7'} inline-flex items-center justify-center rounded-[2px] border border-white/15 text-white/80 hover:bg-white hover:text-[var(--sw-on-primary)] disabled:opacity-30 transition-colors`}
                aria-label="Previous decade"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={currentPage === 9 || Boolean(filterClub.trim())}
                onClick={() => onChangePage(Math.min(9, currentPage + 1))}
                className={`${isMobile ? 'w-9 h-9' : 'w-7 h-7'} inline-flex items-center justify-center rounded-[2px] border border-white/15 text-white/80 hover:bg-white hover:text-[var(--sw-on-primary)] disabled:opacity-30 transition-colors`}
                aria-label="Next decade"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className={`flex items-center gap-2.5 flex-wrap ${isMobile ? 'w-full' : 'w-full sm:w-auto'}`}>
          <div className={`relative flex-1 ${isMobile ? 'w-full' : 'sm:w-60'}`}>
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

      {/* Mobile Stacked Season Cards (Zero Side-Scrolling) */}
      {isMobile ? (
        <div className="space-y-3">
          {visibleIndices.length === 0 ? (
            <div className="sw-panel py-10 px-4 text-center text-xs font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
              No seasons match &ldquo;{filterClub}&rdquo;.
            </div>
          ) : (
            visibleIndices.map((seasonIdx) => {
              const row = data[seasonIdx] || [`S${seasonIdx + 1}`, ...Array(21).fill('')];
              const blocks = [
                {
                  rank: mode === 'relegation' ? 'D1' : 'P1',
                  variant: (mode === 'relegation' ? 'drop' : mode === 'championship' ? 'promo' : 'gold') as
                    | 'gold'
                    | 'silver'
                    | 'bronze'
                    | 'promo'
                    | 'drop',
                  club: 1,
                  mp: 2,
                  w: 3,
                  d: 4,
                  l: 5,
                  gd: 6,
                  pts: 7,
                },
                {
                  rank: mode === 'relegation' ? 'D2' : 'P2',
                  variant: (mode === 'relegation' ? 'drop' : mode === 'championship' ? 'promo' : 'silver') as
                    | 'gold'
                    | 'silver'
                    | 'bronze'
                    | 'promo'
                    | 'drop',
                  club: 8,
                  mp: 9,
                  w: 10,
                  d: 11,
                  l: 12,
                  gd: 13,
                  pts: 14,
                },
                {
                  rank: mode === 'relegation' ? 'D3' : 'P3',
                  variant: (mode === 'relegation' ? 'drop' : mode === 'championship' ? 'promo' : 'bronze') as
                    | 'gold'
                    | 'silver'
                    | 'bronze'
                    | 'promo'
                    | 'drop',
                  club: 15,
                  mp: 16,
                  w: 17,
                  d: 18,
                  l: 19,
                  gd: 20,
                  pts: 21,
                },
              ];

              return (
                <article key={seasonIdx} className="sw-panel overflow-hidden">
                  <div
                    aria-hidden="true"
                    className={mode === 'premier' ? 'f1-kerb-strip-thin w-full' : 'h-[3px] w-full'}
                    style={mode !== 'premier' ? { backgroundColor: accentColor } : undefined}
                  />
                  <div
                    className="f1-carbon-weave px-3 py-2 border-b border-[var(--sw-border)] flex items-center justify-between gap-2"
                  >
                    {canEdit ? (
                      <input
                        type="text"
                        value={row[0] ?? `S${seasonIdx + 1}`}
                        onChange={(e) => handleCellChange(seasonIdx, 0, e.target.value)}
                        aria-label={`Season ${seasonIdx + 1} label`}
                        className="sw-cell-input w-20 px-1.5 py-0.5 font-mono-tech text-xs font-bold"
                        style={{ color: 'var(--sw-primary)' }}
                      />
                    ) : (
                      <span
                        className="font-f1-speed text-sm tracking-wider uppercase"
                        style={{ color: accentColor }}
                      >
                        Season {seasonIdx + 1} · {row[0] || `S${seasonIdx + 1}`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenSeasonSummary(seasonIdx)}
                      className="font-mono-tech text-[11px] font-semibold px-2 py-1 rounded-[2px] text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      Summary ›
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--sw-dim)]">
                    {blocks.map((b, bIdx) => {
                      const clubName = (row[b.club] ?? '').trim();
                      const mp = (row[b.mp] ?? '').trim();
                      const w = (row[b.w] ?? '').trim();
                      const d = (row[b.d] ?? '').trim();
                      const l = (row[b.l] ?? '').trim();
                      const gd = (row[b.gd] ?? '').trim();
                      const pts = (row[b.pts] ?? '').trim();
                      const hasRecord = Boolean(mp || w || d || l || gd);

                      if (!canEdit) {
                        return (
                          <div
                            key={b.club}
                            className="px-3 py-2.5 flex items-center justify-between gap-2.5 font-mono-tech tabular-nums"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <F1PosBadge label={b.rank} variant={b.variant} />
                              <F1LiveryBar clubName={clubName} clubMeta={clubMeta} height={22} />
                              <span className="w-6 h-6 shrink-0 inline-flex items-center justify-center">
                                {clubName ? (
                                  <ClubCrest name={clubName} clubMeta={clubMeta} size={22} />
                                ) : null}
                              </span>
                              <div className="min-w-0 flex-1">
                                {clubName && onInspectClub ? (
                                  <button
                                    type="button"
                                    onClick={() => onInspectClub(clubName)}
                                    className="block w-full text-left text-xs font-bold uppercase truncate hover:underline"
                                    style={{ color: bIdx === 0 ? accentColor : 'var(--sw-num)' }}
                                  >
                                    {clubName}
                                  </button>
                                ) : (
                                  <span
                                    className="block text-xs font-bold uppercase truncate"
                                    style={{
                                      color: clubName
                                        ? bIdx === 0
                                          ? accentColor
                                          : 'var(--sw-num)'
                                        : 'rgba(255,255,255,0.28)',
                                    }}
                                  >
                                    {clubName || '—'}
                                  </span>
                                )}
                                {hasRecord && (
                                  <div
                                    className="text-[10px] mt-0.5 truncate"
                                    style={{ color: 'var(--sw-muted)' }}
                                  >
                                    {[
                                      mp ? `${mp}P` : null,
                                      w || d || l ? `${w || 0}W-${d || 0}D-${l || 0}L` : null,
                                      gd ? `GD ${gd}` : null,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span
                                className="text-sm font-bold"
                                style={{ color: bIdx === 0 ? accentColor : 'var(--sw-primary)' }}
                              >
                                {pts || '—'}
                              </span>
                              {pts && (
                                <span
                                  className="block text-[9px] uppercase"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  PTS
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div key={b.club} className="px-3 py-2.5 space-y-2 font-mono-tech tabular-nums">
                          <div className="flex items-center gap-2">
                            <F1PosBadge label={b.rank} variant={b.variant} />
                            <F1LiveryBar clubName={clubName} clubMeta={clubMeta} height={22} />
                            <span className="w-6 h-6 shrink-0 inline-flex items-center justify-center">
                              {clubName ? (
                                <ClubCrest name={clubName} clubMeta={clubMeta} size={22} />
                              ) : null}
                            </span>
                            <input
                              type="text"
                              list="clubsDatalist"
                              value={row[b.club] ?? ''}
                              onChange={(e) => handleCellChange(seasonIdx, b.club, e.target.value)}
                              placeholder="CONSTRUCTOR..."
                              className="sw-input flex-1 min-w-0 px-2 py-1 text-xs uppercase font-bold"
                              style={{ color: bIdx === 0 ? accentColor : 'var(--sw-num)' }}
                            />
                            <span
                              className="w-10 text-right text-sm font-bold shrink-0"
                              style={{ color: 'var(--sw-primary)' }}
                            >
                              {pts || '—'}
                            </span>
                          </div>
                          <div className="grid grid-cols-5 gap-1.5 pl-12">
                            {(
                              [
                                { label: 'MP', col: b.mp },
                                { label: 'W', col: b.w },
                                { label: 'D', col: b.d },
                                { label: 'L', col: b.l },
                                { label: 'GD', col: b.gd },
                              ] as const
                            ).map((item) => (
                              <label key={item.label} className="block">
                                <span
                                  className="block text-[9px] text-center mb-0.5"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  {item.label}
                                </span>
                                <input
                                  type="text"
                                  inputMode={item.label === 'GD' ? 'text' : 'numeric'}
                                  value={row[item.col] ?? ''}
                                  onChange={(e) => handleCellChange(seasonIdx, item.col, e.target.value)}
                                  className="sw-input w-full py-1 px-1 text-xs text-center"
                                />
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : (
      /* 22-Column High-Contrast F1 Broadcast Timing-Tower Grid (Desktop) */
      <div className="sw-panel overflow-hidden">
        <div
          aria-hidden="true"
          className={mode === 'premier' ? 'f1-kerb-strip w-full' : 'h-[4px] w-full'}
          style={mode !== 'premier' ? { backgroundColor: accentColor } : undefined}
        />
        <div className="overflow-x-auto">
          <table className="f1-timing-table w-full table-fixed border-collapse font-mono-tech tabular-nums min-w-[1440px]">
            <thead>
              <tr
                className="f1-carbon-weave border-b border-[var(--sw-border)]"
              >
                <th
                  className="py-3 px-3 text-left w-[62px] text-xs font-bold border-r border-[var(--sw-border)]"
                  style={{ color: 'var(--sw-primary)' }}
                >
                  SZN
                </th>
                {meta.headers.map((title, groupIdx) => {
                  const badgeLabel =
                    mode === 'relegation' ? `D${groupIdx + 1}` : `P${groupIdx + 1}`;
                  const badgeVariant =
                    mode === 'relegation'
                      ? 'drop'
                      : mode === 'championship'
                      ? 'promo'
                      : groupIdx === 0
                      ? 'gold'
                      : groupIdx === 1
                      ? 'silver'
                      : 'bronze';
                  return (
                  <React.Fragment key={title}>
                    <th
                      className="py-3 px-3 text-left text-[11px] font-bold tracking-wider"
                      style={{ color: groupIdx === 0 ? accentColor : 'var(--sw-bright)' }}
                    >
                      <span className="inline-flex items-center gap-2">
                        <F1PosBadge label={badgeLabel} variant={badgeVariant} />
                        <span>{title}</span>
                      </span>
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
                  );
                })}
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
                                <F1LiveryBar clubName={clubName} clubMeta={clubMeta} height={22} />
                                <span className="w-7 h-7 shrink-0 inline-flex items-center justify-center">
                                  {clubName ? (
                                    <ClubCrest
                                      name={row[b.club]}
                                      clubMeta={clubMeta}
                                      size={23}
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
                                    title={`Open ${clubName} Constructor Dossier`}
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
      )}

      <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
        {canEdit ? `${meta.note} Points auto-calculate from (W × 3) + D.` : meta.readOnlyNote}
      </p>
    </div>
  );
};
