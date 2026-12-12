import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AppState } from '../types';
import { calcPts } from '../utils/storage';
import { ClubCrest } from './ClubCrest';
import { F1LiveryBar, F1PosBadge } from './StarWarsHud';

export type SummaryDatasetKey =
  | 'premier'
  | 'relegation'
  | 'championship'
  | 'ucl'
  | 'cup';

interface SeasonSummaryViewProps {
  state: AppState;
  canEdit?: boolean;
  isMobile?: boolean;
  onChangeSeason: (seasonIndex: number) => void;
  onUpdateField: (
    dataset: SummaryDatasetKey,
    seasonIdx: number,
    fieldIdx: number,
    value: string
  ) => void;
  onInspectClub?: (clubName: string) => void;
}

export const SeasonSummaryView: React.FC<SeasonSummaryViewProps> = ({
  state,
  canEdit = false,
  isMobile = false,
  onChangeSeason,
  onUpdateField,
  onInspectClub,
}) => {
  const idx = state.summarySeason;
  const premRow = state.premierData[idx] || [`S${idx + 1}`, ...Array(21).fill('')];
  const relRow = state.relegationData[idx] || [`S${idx + 1}`, ...Array(21).fill('')];
  const champRow = state.championshipData[idx] || [`S${idx + 1}`, ...Array(21).fill('')];
  const uclRow = state.uclData[idx] || [`S${idx + 1}`, '', '', '', '', '', ''];
  const cupRow = state.cupData[idx] || [`S${idx + 1}`, '', '', '', '', '', ''];

  const latestLoggedIdx = (() => {
    for (let i = 99; i >= 0; i--) {
      if (
        state.premierData[i]?.[1]?.trim() ||
        state.championshipData[i]?.[1]?.trim() ||
        state.uclData[i]?.[1]?.trim() ||
        state.cupData[i]?.[1]?.trim()
      ) {
        return i;
      }
    }
    return 0;
  })();

  const renderLeagueBox = (
    title: string,
    subtitle: string,
    dataset: 'premier' | 'relegation' | 'championship',
    row: string[],
    posLabels: [string, string, string],
    accentColor: string
  ) => {
    const slots = [
      { pos: posLabels[0], club: 1, mp: 2, w: 3, d: 4, l: 5, gd: 6 },
      { pos: posLabels[1], club: 8, mp: 9, w: 10, d: 11, l: 12, gd: 13 },
      { pos: posLabels[2], club: 15, mp: 16, w: 17, d: 18, l: 19, gd: 20 },
    ];

    const posVariant = (sIdx: number): 'gold' | 'silver' | 'bronze' | 'promo' | 'drop' => {
      if (dataset === 'relegation') return 'drop';
      if (dataset === 'championship') return sIdx === 0 ? 'gold' : 'promo';
      return sIdx === 0 ? 'gold' : sIdx === 1 ? 'silver' : 'bronze';
    };

    return (
      <section className="sw-panel overflow-hidden flex flex-col">
        {dataset === 'premier' ? (
          <div className="f1-kerb-strip-thin" aria-hidden="true" />
        ) : (
          <div
            className="h-[3px] w-full"
            style={{ backgroundColor: accentColor }}
            aria-hidden="true"
          />
        )}
        <div
          className="f1-carbon-weave px-3.5 py-2 min-h-[38px] border-b flex items-center justify-between gap-2"
          style={{
            borderColor: 'var(--sw-border)',
          }}
        >
          <h3
            className="font-f1-speed text-sm tracking-wider uppercase truncate"
            style={{ color: accentColor }}
          >
            {title}
          </h3>
          <span
            className="font-mono-tech text-[10px] uppercase shrink-0"
            style={{ color: 'var(--sw-muted)' }}
          >
            {subtitle}
          </span>
        </div>

        {isMobile ? (
          <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
            {slots.map((s, sIdx) => {
              const clubName = (row[s.club] ?? '').trim();
              const mp = (row[s.mp] ?? '').trim();
              const w = (row[s.w] ?? '').trim();
              const d = (row[s.d] ?? '').trim();
              const l = (row[s.l] ?? '').trim();
              const gd = (row[s.gd] ?? '').trim();
              const pts = calcPts(row[s.w], row[s.d]);
              const hasStats = Boolean(mp || w || d || l || gd);

              if (!canEdit) {
                return (
                  <div key={s.pos} className="px-3 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <F1PosBadge
                        label={dataset === 'relegation' ? `D${sIdx + 1}` : `P${sIdx + 1}`}
                        variant={posVariant(sIdx)}
                      />
                      {clubName && (
                        <F1LiveryBar clubName={clubName} clubMeta={state.clubMeta} height={18} />
                      )}
                      <span className="w-5 h-5 shrink-0 inline-flex items-center justify-center">
                        {clubName ? (
                          <ClubCrest name={clubName} clubMeta={state.clubMeta} size={19} />
                        ) : null}
                      </span>
                      <div className="min-w-0 flex-1">
                        {clubName && onInspectClub ? (
                          <button
                            type="button"
                            onClick={() => onInspectClub(clubName)}
                            className="block w-full text-left text-xs uppercase font-bold truncate hover:underline"
                            style={{ color: sIdx === 0 ? accentColor : 'var(--sw-num)' }}
                          >
                            {clubName}
                          </button>
                        ) : (
                          <span
                            className="block text-xs uppercase font-bold truncate"
                            style={{ color: clubName ? (sIdx === 0 ? accentColor : 'var(--sw-num)') : 'rgba(255,255,255,0.28)' }}
                          >
                            {clubName || '—'}
                          </span>
                        )}
                        {hasStats && (
                          <span className="block text-[10px] truncate" style={{ color: 'var(--sw-muted)' }}>
                            {[
                              mp ? `${mp}P` : null,
                              w || d || l ? `${w || 0}W-${d || 0}D-${l || 0}L` : null,
                              gd ? `GD ${gd}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className="text-sm font-bold shrink-0"
                      style={{ color: sIdx === 0 ? accentColor : '#ffffff' }}
                    >
                      {pts || '—'}
                    </span>
                  </div>
                );
              }

              return (
                <div key={s.pos} className="px-3 py-2 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-10 shrink-0 text-[10px] font-bold uppercase"
                      style={{ color: sIdx === 0 ? accentColor : 'var(--sw-muted)' }}
                    >
                      {s.pos}
                    </span>
                    <input
                      type="text"
                      list="clubsDatalist"
                      value={row[s.club] ?? ''}
                      onChange={(e) => onUpdateField(dataset, idx, s.club, e.target.value)}
                      placeholder="CONSTRUCTOR..."
                      className="sw-input flex-1 min-w-0 px-2 py-1 text-xs uppercase font-bold"
                      style={{ color: sIdx === 0 ? accentColor : 'var(--sw-num)' }}
                    />
                    <span className="w-9 text-right text-xs font-bold shrink-0" style={{ color: sIdx === 0 ? accentColor : '#ffffff' }}>
                      {pts || '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1 pl-12">
                    {(
                      [
                        { label: 'MP', f: s.mp },
                        { label: 'W', f: s.w },
                        { label: 'D', f: s.d },
                        { label: 'L', f: s.l },
                        { label: 'GD', f: s.gd },
                      ] as const
                    ).map((item) => (
                      <input
                        key={item.label}
                        type="text"
                        placeholder={item.label}
                        value={row[item.f] ?? ''}
                        onChange={(e) => onUpdateField(dataset, idx, item.f, e.target.value)}
                        className="sw-input w-full py-1 px-0.5 text-center text-[11px]"
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
        <div className="overflow-x-auto flex-1">
          <table className="f1-timing-table table-fixed w-full border-collapse font-mono-tech tabular-nums min-w-[350px]">
            <colgroup>
              <col className="w-[44px]" />
              <col />
              <col className="w-[30px]" />
              <col className="w-[26px]" />
              <col className="w-[26px]" />
              <col className="w-[26px]" />
              <col className="w-[38px]" />
              <col className="w-[40px]" />
            </colgroup>
            <thead>
              <tr
                className="f1-carbon-weave border-b border-[var(--sw-border)] text-[10px]"
                style={{ color: 'var(--sw-muted)' }}
              >
                <th className="py-1.5 px-2 text-left">POS</th>
                <th className="py-1.5 px-1.5 text-left">CONSTRUCTOR</th>
                <th className="py-1.5 px-0.5 text-center">MP</th>
                <th className="py-1.5 px-0.5 text-center">W</th>
                <th className="py-1.5 px-0.5 text-center">D</th>
                <th className="py-1.5 px-0.5 text-center">L</th>
                <th className="py-1.5 px-0.5 text-center">GD</th>
                <th className="py-1.5 px-2 text-right text-white">PTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sw-dim)]">
              {slots.map((s, sIdx) => {
                const clubName = (row[s.club] ?? '').trim();
                return (
                  <tr key={s.pos} className="hover:bg-[var(--sw-surface-hover)] transition-colors">
                    <td className="py-1.5 px-2 text-[11px] font-bold whitespace-nowrap">
                      <F1PosBadge
                        label={dataset === 'relegation' ? `D${sIdx + 1}` : `P${sIdx + 1}`}
                        variant={posVariant(sIdx)}
                      />
                    </td>
                    <td className="py-1.5 px-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {clubName ? (
                          <F1LiveryBar clubName={clubName} clubMeta={state.clubMeta} height={18} />
                        ) : (
                          <span aria-hidden="true" className="w-[3px] h-[18px] shrink-0" />
                        )}
                        <span className="w-5 h-5 shrink-0 inline-flex items-center justify-center">
                          {clubName ? (
                            <ClubCrest
                              name={row[s.club]}
                              clubMeta={state.clubMeta}
                              size={19}
                            />
                          ) : null}
                        </span>
                        {canEdit ? (
                          <input
                            type="text"
                            list="clubsDatalist"
                            value={row[s.club] ?? ''}
                            onChange={(e) => onUpdateField(dataset, idx, s.club, e.target.value)}
                            placeholder="—"
                            className="sw-cell-input w-full min-w-0 px-1 py-0.5 text-xs uppercase font-bold"
                            style={{ color: sIdx === 0 ? accentColor : 'var(--sw-num)' }}
                          />
                        ) : clubName && onInspectClub ? (
                          <button
                            type="button"
                            onClick={() => onInspectClub(clubName)}
                            className="w-full min-w-0 px-1 py-0.5 text-left text-xs uppercase font-bold truncate hover:underline"
                            style={{ color: sIdx === 0 ? accentColor : 'var(--sw-num)' }}
                            title={`Open ${clubName} Constructor Dossier`}
                          >
                            {clubName}
                          </button>
                        ) : (
                          <span
                            className="w-full min-w-0 px-1 py-0.5 text-xs uppercase font-bold truncate"
                            style={{
                              color: clubName
                                ? sIdx === 0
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
                    {([s.mp, s.w, s.d, s.l, s.gd] as const).map((field) => (
                      <td key={field} className="py-1.5 px-0.5 text-center">
                        {canEdit ? (
                          <input
                            type="text"
                            value={row[field] ?? ''}
                            onChange={(e) => onUpdateField(dataset, idx, field, e.target.value)}
                            className="sw-cell-input sw-cell-num w-full px-0.5 py-0.5 text-xs text-center"
                          />
                        ) : (
                          <span
                            className="inline-block w-full px-0.5 py-0.5 text-xs text-center"
                            style={{ color: 'var(--sw-num)' }}
                          >
                            {row[field] || ''}
                          </span>
                        )}
                      </td>
                    ))}
                    <td
                      className="py-1.5 px-2 text-right text-xs font-bold"
                      style={{ color: sIdx === 0 ? accentColor : '#ffffff' }}
                    >
                      {calcPts(row[s.w], row[s.d])}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </section>
    );
  };

  const renderCupBox = (
    title: string,
    accentColor: string,
    dataset: 'ucl' | 'cup',
    row: string[]
  ) => {
    const hasPen = Boolean((row[5] ?? '').trim() || (row[6] ?? '').trim());
    const winnerName = (row[1] ?? '').trim();
    const runnerUpName = (row[4] ?? '').trim();

    return (
      <section className="sw-panel overflow-hidden flex flex-col">
        <div className="f1-checkered-strip" aria-hidden="true" />
        <div
          className="f1-carbon-weave px-3.5 py-2 min-h-[42px] border-b flex items-center justify-between gap-2"
          style={{
            borderColor: 'var(--sw-border)',
          }}
        >
          <h3
            className="font-f1-speed text-sm tracking-wider uppercase truncate"
            style={{ color: accentColor }}
          >
            {title}
          </h3>
          {canEdit ? (
            <div className="flex items-center gap-1.5 font-mono-tech text-[11px] shrink-0">
              <span style={{ color: hasPen ? 'var(--sw-holo)' : 'var(--sw-muted)' }}>PEN</span>
              <input
                type="text"
                inputMode="numeric"
                value={row[5] ?? ''}
                onChange={(e) => onUpdateField(dataset, idx, 5, e.target.value)}
                placeholder="-"
                aria-label={`${title} winner penalties`}
                className="sw-cell-input w-8 py-0.5 text-center text-[11px] font-bold border border-[var(--sw-dim)]"
                style={{
                  color: hasPen ? 'var(--sw-holo)' : 'var(--sw-muted)',
                  borderColor: hasPen ? 'var(--sw-holo)' : 'var(--sw-dim)',
                }}
              />
              <span style={{ color: 'var(--sw-muted)' }}>-</span>
              <input
                type="text"
                inputMode="numeric"
                value={row[6] ?? ''}
                onChange={(e) => onUpdateField(dataset, idx, 6, e.target.value)}
                placeholder="-"
                aria-label={`${title} runner-up penalties`}
                className="sw-cell-input w-8 py-0.5 text-center text-[11px] font-bold border border-[var(--sw-dim)]"
                style={{
                  color: hasPen ? 'var(--sw-holo)' : 'var(--sw-muted)',
                  borderColor: hasPen ? 'var(--sw-holo)' : 'var(--sw-dim)',
                }}
              />
            </div>
          ) : hasPen ? (
            <span
              className="font-mono-tech text-[11px] font-bold tabular-nums shrink-0"
              style={{ color: 'var(--sw-holo)' }}
            >
              PEN {row[5] || '0'} - {row[6] || '0'}
            </span>
          ) : null}
        </div>

        {isMobile ? (
          <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
            {/* Winner Row */}
            <div className="px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <F1PosBadge label="P1" variant="gold" />
                {winnerName && (
                  <F1LiveryBar clubName={winnerName} clubMeta={state.clubMeta} height={20} />
                )}
                <span className="w-6 h-6 shrink-0 inline-flex items-center justify-center">
                  {winnerName ? <ClubCrest name={winnerName} clubMeta={state.clubMeta} size={22} /> : null}
                </span>
                {canEdit ? (
                  <input
                    type="text"
                    list="clubsDatalist"
                    value={row[1] ?? ''}
                    onChange={(e) => onUpdateField(dataset, idx, 1, e.target.value)}
                    placeholder="WINNER"
                    className="sw-input flex-1 min-w-0 px-2 py-1 text-xs uppercase font-bold"
                    style={{ color: accentColor }}
                  />
                ) : winnerName && onInspectClub ? (
                  <button
                    type="button"
                    onClick={() => onInspectClub(winnerName)}
                    className="block w-full text-left text-xs uppercase font-bold truncate hover:underline"
                    style={{ color: accentColor }}
                  >
                    {winnerName}
                  </button>
                ) : (
                  <span className="text-xs uppercase font-bold truncate" style={{ color: winnerName ? accentColor : 'var(--sw-muted)' }}>
                    {winnerName || '—'}
                  </span>
                )}
              </div>
              {canEdit ? (
                <input
                  type="text"
                  inputMode="numeric"
                  value={row[2] ?? ''}
                  onChange={(e) => onUpdateField(dataset, idx, 2, e.target.value)}
                  placeholder="0"
                  aria-label={`${title} winner score`}
                  className="sw-input w-11 py-1 text-center text-sm font-bold shrink-0"
                />
              ) : (
                <span className="text-base font-bold shrink-0" style={{ color: accentColor }}>
                  {row[2] || '—'}
                </span>
              )}
            </div>

            {/* Runner-Up Row */}
            <div className="px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <F1PosBadge label="P2" variant="silver" />
                {runnerUpName && (
                  <F1LiveryBar clubName={runnerUpName} clubMeta={state.clubMeta} height={20} />
                )}
                <span className="w-6 h-6 shrink-0 inline-flex items-center justify-center">
                  {runnerUpName ? <ClubCrest name={runnerUpName} clubMeta={state.clubMeta} size={22} /> : null}
                </span>
                {canEdit ? (
                  <input
                    type="text"
                    list="clubsDatalist"
                    value={row[4] ?? ''}
                    onChange={(e) => onUpdateField(dataset, idx, 4, e.target.value)}
                    placeholder="RUNNER-UP"
                    className="sw-input flex-1 min-w-0 px-2 py-1 text-xs uppercase font-bold"
                    style={{ color: 'var(--sw-num)' }}
                  />
                ) : runnerUpName && onInspectClub ? (
                  <button
                    type="button"
                    onClick={() => onInspectClub(runnerUpName)}
                    className="block w-full text-left text-xs uppercase font-semibold truncate hover:underline"
                    style={{ color: 'var(--sw-num)' }}
                  >
                    {runnerUpName}
                  </button>
                ) : (
                  <span className="text-xs uppercase font-semibold truncate" style={{ color: 'var(--sw-muted)' }}>
                    {runnerUpName || '—'}
                  </span>
                )}
              </div>
              {canEdit ? (
                <input
                  type="text"
                  inputMode="numeric"
                  value={row[3] ?? ''}
                  onChange={(e) => onUpdateField(dataset, idx, 3, e.target.value)}
                  placeholder="0"
                  aria-label={`${title} runner-up score`}
                  className="sw-input w-11 py-1 text-center text-sm font-bold shrink-0"
                />
              ) : (
                <span className="text-base font-bold shrink-0" style={{ color: 'var(--sw-muted)' }}>
                  {row[3] || '—'}
                </span>
              )}
            </div>
          </div>
        ) : (
        <div className="p-3.5 flex-1 flex items-center">
          <div className="w-full grid grid-cols-[1fr_92px_1fr] items-center gap-1.5 font-mono-tech tabular-nums">
            <div className="flex items-center justify-end gap-1.5 min-w-0">
              {canEdit ? (
                <input
                  type="text"
                  list="clubsDatalist"
                  value={row[1] ?? ''}
                  onChange={(e) => onUpdateField(dataset, idx, 1, e.target.value)}
                  placeholder="CHAMPION"
                  className="sw-cell-input w-full min-w-0 px-1.5 py-1.5 text-xs text-right uppercase font-bold"
                  style={{ color: accentColor }}
                />
              ) : winnerName && onInspectClub ? (
                <button
                  type="button"
                  onClick={() => onInspectClub(winnerName)}
                  className="w-full min-w-0 px-1.5 py-1.5 text-xs text-right uppercase font-bold truncate hover:underline"
                  style={{ color: accentColor }}
                  title={`Open ${winnerName} Constructor Dossier`}
                >
                  {winnerName}
                </button>
              ) : (
                <span
                  className="w-full min-w-0 px-1.5 py-1.5 text-xs text-right uppercase font-bold truncate"
                  style={{ color: winnerName ? accentColor : 'rgba(255, 255, 255, 0.28)' }}
                >
                  {winnerName || '—'}
                </span>
              )}
              <span className="w-6 h-6 shrink-0 inline-flex items-center justify-center">
                {winnerName ? (
                  <ClubCrest name={row[1]} clubMeta={state.clubMeta} size={22} />
                ) : null}
              </span>
              {winnerName ? (
                <F1LiveryBar clubName={winnerName} clubMeta={state.clubMeta} height={20} />
              ) : (
                <span aria-hidden="true" className="w-[3px] h-[20px] shrink-0" />
              )}
            </div>

            {canEdit ? (
              <div className="inline-flex items-center justify-center gap-1">
                <input
                  type="text"
                  inputMode="numeric"
                  value={row[2] ?? ''}
                  onChange={(e) => onUpdateField(dataset, idx, 2, e.target.value)}
                  placeholder="0"
                  aria-label={`${title} winner score`}
                  className="sw-cell-input sw-cell-num w-9 px-1 py-1 text-center text-base font-bold"
                />
                <span className="text-center font-bold text-sm" style={{ color: 'var(--sw-muted)' }}>
                  -
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={row[3] ?? ''}
                  onChange={(e) => onUpdateField(dataset, idx, 3, e.target.value)}
                  placeholder="0"
                  aria-label={`${title} runner-up score`}
                  className="sw-cell-input sw-cell-num w-9 px-1 py-1 text-center text-base font-bold"
                />
              </div>
            ) : (
              <div className="inline-flex items-center justify-center gap-2">
                <span
                  className="min-w-[16px] text-right text-base font-bold"
                  style={{ color: 'var(--sw-num)' }}
                >
                  {row[2] || '—'}
                </span>
                <span className="text-center font-bold text-sm" style={{ color: 'var(--sw-muted)' }}>
                  -
                </span>
                <span
                  className="min-w-[16px] text-left text-base font-bold"
                  style={{ color: 'var(--sw-num)' }}
                >
                  {row[3] || '—'}
                </span>
              </div>
            )}

            <div className="flex items-center justify-start gap-1.5 min-w-0">
              {runnerUpName ? (
                <F1LiveryBar clubName={runnerUpName} clubMeta={state.clubMeta} height={20} />
              ) : (
                <span aria-hidden="true" className="w-[3px] h-[20px] shrink-0" />
              )}
              <span className="w-6 h-6 shrink-0 inline-flex items-center justify-center">
                {runnerUpName ? (
                  <ClubCrest name={row[4]} clubMeta={state.clubMeta} size={22} />
                ) : null}
              </span>
              {canEdit ? (
                <input
                  type="text"
                  list="clubsDatalist"
                  value={row[4] ?? ''}
                  onChange={(e) => onUpdateField(dataset, idx, 4, e.target.value)}
                  placeholder="RUNNER-UP"
                  className="sw-cell-input w-full min-w-0 px-1.5 py-1.5 text-xs text-left uppercase font-bold"
                  style={{ color: 'var(--sw-num)' }}
                />
              ) : runnerUpName && onInspectClub ? (
                <button
                  type="button"
                  onClick={() => onInspectClub(runnerUpName)}
                  className="w-full min-w-0 px-1.5 py-1.5 text-xs text-left uppercase font-bold truncate hover:underline"
                  style={{ color: 'var(--sw-num)' }}
                  title={`Open ${runnerUpName} Constructor Dossier`}
                >
                  {runnerUpName}
                </button>
              ) : (
                <span
                  className="w-full min-w-0 px-1.5 py-1.5 text-xs text-left uppercase font-bold truncate"
                  style={{ color: runnerUpName ? 'var(--sw-num)' : 'rgba(255, 255, 255, 0.28)' }}
                >
                  {runnerUpName || '—'}
                </span>
              )}
            </div>
          </div>
        </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Season Navigation Bar */}
      <div
        className="sw-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => onChangeSeason(Math.max(0, idx - 1))}
            className="sw-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs disabled:opacity-35 whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>

          <select
            value={idx}
            onChange={(e) => onChangeSeason(parseInt(e.target.value, 10))}
            aria-label="Select season"
            className="sw-input px-3 py-1.5 text-xs font-mono-tech font-bold"
          >
            {Array.from({ length: 100 }, (_, i) => (
              <option key={i} value={i}>
                Season {i + 1} (S{i + 1})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={idx === 99}
            onClick={() => onChangeSeason(Math.min(99, idx + 1))}
            className="sw-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs disabled:opacity-35 whitespace-nowrap shrink-0"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          {canEdit && (
            <span className="font-mono-tech text-[11px] hidden sm:inline" style={{ color: 'var(--sw-muted)' }}>
              Inline editable · auto-saved
            </span>
          )}
          <button
            type="button"
            onClick={() => onChangeSeason(latestLoggedIdx)}
            className="sw-btn px-3 py-1.5 text-xs font-mono-tech whitespace-nowrap shrink-0"
          >
            Latest: S{latestLoggedIdx + 1}
          </button>
        </div>
      </div>

      {/* Row 1: Symmetric 3-Column Championship Standings Deck */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3.5 items-stretch">
        {renderLeagueBox(
          'FIA Formula One',
          'Top 3',
          'premier',
          premRow,
          ['1ST', '2ND', '3RD'],
          '#f5c542'
        )}
        {renderLeagueBox(
          'F1 Drop Zone',
          'To F2',
          'relegation',
          relRow,
          ['DROP 1', 'DROP 2', 'LAST'],
          'var(--sw-danger)'
        )}
        {renderLeagueBox(
          'FIA Formula Two',
          'Promoted',
          'championship',
          champRow,
          ['1ST', '2ND', '3RD'],
          'var(--sw-promo)'
        )}
      </div>

      {/* Row 2: Symmetric 2-Column Trophy Finals Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-stretch">
        {renderCupBox("FIA World Drivers' Championship Trophy Final", '#f5c542', 'ucl', uclRow)}
        {renderCupBox('The 24 Hours of Le Mans Final', 'var(--sw-promo)', 'cup', cupRow)}
      </div>
    </div>
  );
};
