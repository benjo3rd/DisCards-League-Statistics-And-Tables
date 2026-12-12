import React, { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { AppState } from '../types';
import {
  computeCoefficientRankings,
  formatMoneyGained,
  getWantedStars,
} from '../utils/analytics';
import { ClubCrest } from './ClubCrest';
import { F1LiveryBar, F1PosBadge, WantedStars } from './StarWarsHud';

interface CoefficientViewProps {
  state: AppState;
  compactTables?: boolean;
  isMobile?: boolean;
  onInspectClub: (clubName: string) => void;
}

export const CoefficientView: React.FC<CoefficientViewProps> = ({
  state,
  compactTables = false,
  isMobile = false,
  onInspectClub,
}) => {
  const [showAll, setShowAll] = useState(false);
  const rankings = useMemo(() => computeCoefficientRankings(state), [state]);

  const maxCoef = Math.max(rankings[0]?.coefficient ?? 1, 1);
  const displayRows = showAll
    ? rankings
    : Array.from({ length: 10 }, (_, i) => rankings[i] ?? null);
  const mobileRows = showAll ? rankings : rankings.slice(0, 10);

  return (
    <div className="space-y-4">
      {/* Prize Money Payout Legend & Export */}
      <div className={`sw-panel ${isMobile ? 'p-3 space-y-2.5' : 'px-4 py-3 flex flex-wrap items-center justify-between gap-3'}`}>
        <div className={`${isMobile ? 'text-[11px]' : 'text-xs'} font-mono-tech flex flex-wrap items-center gap-x-2 gap-y-1`}>
          <span className="font-bold" style={{ color: 'var(--sw-promo)' }}>
            PAYOUTS:
          </span>
          <span className="sw-num">WDC TROPHY +$6M</span>
          <span style={{ color: 'var(--sw-muted)' }}>·</span>
          <span className="sw-num">F1 WORLD +$5M</span>
          <span style={{ color: 'var(--sw-muted)' }}>·</span>
          <span className="sw-num">24H LE MANS +$3M</span>
          <span style={{ color: 'var(--sw-muted)' }}>·</span>
          <span className="sw-num">WDC 2ND +$2M</span>
          <span style={{ color: 'var(--sw-muted)' }}>·</span>
          <span className="sw-num">F2 / F1 2ND +$1M</span>
          <span style={{ color: 'var(--sw-muted)' }}>·</span>
          <span className="sw-num">LE MANS 2ND +$500K</span>
        </div>

        {rankings.length > 10 && (
          <div className={isMobile ? 'flex items-center justify-between gap-2 pt-1 border-t border-white/10' : 'flex items-center gap-2 flex-wrap'}>
            {isMobile && (
              <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                Showing {mobileRows.length} of {rankings.length} constructors
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className={`sw-btn ${isMobile ? 'px-3 py-2 text-xs' : 'px-3 py-1.5 text-xs'} whitespace-nowrap`}
            >
              {showAll ? 'Top 10' : `Show All ${rankings.length}`}
            </button>
          </div>
        )}
      </div>

      {isMobile ? (
        mobileRows.length === 0 ? (
          <div className="sw-panel p-8 text-center text-xs font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
            No constructor prize earnings logged yet.
          </div>
        ) : (
          <div className="space-y-2">
            {mobileRows.map((team, i) => {
              const pct = Math.max(4, Math.round((team.coefficient / maxCoef) * 100));
              const stars = getWantedStars(team.coefficient);
              const honors: string[] = [];
              if (team.ucl > 0) honors.push(`WDC ${team.ucl}`);
              if (team.premier > 0) honors.push(`F1 ${team.premier}`);
              if (team.cup > 0) honors.push(`LM ${team.cup}`);
              if (team.champ > 0) honors.push(`F2 ${team.champ}`);
              const runnersUp = team.ucl2nd + team.prem2nd;
              if (runnersUp > 0) honors.push(`2ND ${runnersUp}`);

              return (
                <button
                  key={team.name}
                  type="button"
                  onClick={() => onInspectClub(team.name)}
                  className="sw-panel w-full text-left overflow-hidden transition-colors active:bg-[var(--sw-surface-hover)]"
                  style={i === 0 ? { backgroundColor: 'var(--sw-glow-soft)' } : undefined}
                >
                  {i === 0 && <div aria-hidden="true" className="f1-kerb-strip-thin w-full" />}
                  <div className="p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <F1PosBadge
                        label={`P${i + 1}`}
                        variant={i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : 'neutral'}
                      />
                      <F1LiveryBar clubName={team.name} clubMeta={state.clubMeta} height={24} />
                      <span className="w-7 h-7 shrink-0 inline-flex items-center justify-center">
                        <ClubCrest name={team.name} clubMeta={state.clubMeta} size={25} />
                      </span>
                      <span
                        className="font-mono-tech text-sm font-bold uppercase truncate"
                        style={{ color: i === 0 ? 'var(--sw-primary)' : 'var(--sw-bright)' }}
                      >
                        {team.name}
                      </span>
                    </div>
                    <span className="sw-cash text-base leading-none shrink-0 tabular-nums">
                      {formatMoneyGained(team.coefficient)}
                    </span>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-[var(--sw-bg)] border border-[var(--sw-dim)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        background: 'linear-gradient(90deg, var(--sw-primary-2), var(--sw-promo))',
                        boxShadow: '0 0 8px rgba(34, 229, 139, 0.45)',
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-0.5">
                    <WantedStars stars={stars} maxStars={6} size="xs" />
                    <div className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                      {honors.length > 0 ? honors.join(' · ') : 'Runner-up payout'}
                    </div>
                  </div>
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : (
        /* Money Gained Rankings Table */
        <div className={`sw-panel overflow-hidden ${compactTables ? 'compact-table-frame-wide' : ''}`}>
          <div aria-hidden="true" className="f1-kerb-strip-thin w-full" />
          {compactTables && (
            <div
              className="f1-carbon-weave px-3 py-2 border-b border-[var(--sw-border)] flex items-center justify-between gap-2 font-mono-tech text-[11px]"
            >
              <span className="font-f1-speed text-xs uppercase tracking-wider text-white">
                FIA Motorsport · Constructor Valuation
              </span>
              <span style={{ color: 'var(--sw-muted)' }}>
                {showAll ? `All ${rankings.length}` : 'Top 10'}
              </span>
            </div>
          )}
          <div className="overflow-x-auto">
            <table
              className={`f1-timing-table w-full border-collapse font-mono-tech tabular-nums ${
                compactTables ? '' : 'min-w-[1040px]'
              }`}
            >
            <thead>
              {compactTables ? (
                <tr
                  className="f1-carbon-weave border-b border-[var(--sw-border-strong)] text-[11px] font-bold"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  <th className="py-2 px-2 text-left w-12" style={{ color: 'var(--sw-primary)' }}>
                    POS
                  </th>
                  <th className="py-2 px-2 text-left" style={{ color: 'var(--sw-bright)' }}>
                    CONSTRUCTOR
                  </th>
                  <th className="py-2 px-1.5 text-center">WDC</th>
                  <th className="py-2 px-1.5 text-center">F1</th>
                  <th className="py-2 px-1.5 text-center">LM</th>
                  <th className="py-2 px-1.5 text-center">F2</th>
                  <th className="py-2 px-2 text-center" style={{ color: 'var(--sw-bright)' }}>
                    PRESTIGE
                  </th>
                  <th className="py-2 px-2.5 text-right" style={{ color: 'var(--sw-promo)' }}>
                    VALUATION
                  </th>
                </tr>
              ) : (
                <>
                  <tr
                    className="f1-carbon-weave border-b border-[var(--sw-border)]"
                  >
                    <th rowSpan={2} className="py-3 px-3 text-left align-bottom w-[64px] text-xs font-bold" style={{ color: 'var(--sw-primary)' }}>
                      POS
                    </th>
                    <th rowSpan={2} className="py-3 px-3 text-left align-bottom min-w-[230px] text-xs font-bold" style={{ color: 'var(--sw-bright)' }}>
                      <span className="inline-block pl-[40px]">CONSTRUCTOR</span>
                    </th>
                    <th
                      colSpan={4}
                      className="py-2 px-2 text-center text-[11px] font-bold border-r border-[var(--sw-border-strong)]"
                      style={{ color: 'var(--sw-primary)' }}
                    >
                      MAJOR HONORS
                    </th>
                    <th
                      colSpan={1}
                      className="py-2 px-2 text-center text-[11px] font-bold border-r border-[var(--sw-border-strong)]"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      FEEDER
                    </th>
                    <th
                      colSpan={2}
                      className="py-2 px-2 text-center text-[11px] font-bold border-r border-[var(--sw-border-strong)]"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      FINISHES
                    </th>
                    <th
                      rowSpan={2}
                      className="py-3 px-3 text-center align-bottom w-[132px] text-xs font-bold border-r border-[var(--sw-border-strong)]"
                      style={{ color: 'var(--sw-bright)' }}
                    >
                      PRESTIGE
                    </th>
                    <th
                      rowSpan={2}
                      className="py-3 px-4 text-right align-bottom w-[148px] text-xs font-bold"
                      style={{ color: 'var(--sw-promo)' }}
                    >
                      VALUATION
                    </th>
                  </tr>
                  <tr
                    className="border-b border-[var(--sw-border-strong)] text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--sw-surface-elevated)', color: 'var(--sw-muted)' }}
                  >
                    <th className="py-2 px-2 text-center">WDC</th>
                    <th className="py-2 px-2 text-center">F1</th>
                    <th className="py-2 px-2 text-center">LE MANS</th>
                    <th
                      className="py-2 px-2 text-center border-r border-[var(--sw-border-strong)]"
                      style={{ color: 'var(--sw-primary)' }}
                    >
                      TOTAL
                    </th>
                    <th className="py-2 px-2 text-center border-r border-[var(--sw-border-strong)]">
                      F2 CHAMP
                    </th>
                    <th className="py-2 px-2 text-center">WDC 2ND</th>
                    <th className="py-2 px-2 text-center border-r border-[var(--sw-border-strong)]">
                      F1 2ND
                    </th>
                  </tr>
                </>
              )}
            </thead>
            <tbody>
              {displayRows.map((team, i) => {
                const posLabel = i + 1 < 10 ? `0${i + 1}` : String(i + 1);
                if (!team) {
                  return (
                    <tr
                      key={`empty-${i}`}
                      className="border-b border-[var(--sw-dim)] last:border-b-0 opacity-40"
                    >
                      <td className={`${compactTables ? 'py-2 px-2 text-xs' : 'py-3 px-3 text-sm'} font-bold`}>
                        {posLabel}
                      </td>
                      <td className={`${compactTables ? 'py-2 px-2 text-xs' : 'py-3 px-3 text-sm'} font-bold`}>
                        <div className="flex items-center gap-2">
                          <span className={compactTables ? 'w-5 h-5 shrink-0' : 'w-6 h-6 shrink-0'} />
                          <span>---</span>
                        </div>
                      </td>
                      <td className="py-2 px-1.5 text-center">-</td>
                      <td className="py-2 px-1.5 text-center">-</td>
                      <td className="py-2 px-1.5 text-center">-</td>
                      {!compactTables && (
                        <td className="py-3 px-2 text-center border-r border-[var(--sw-border-strong)]">-</td>
                      )}
                      <td
                        className={`${
                          compactTables
                            ? 'py-2 px-1.5'
                            : 'py-3 px-2 border-r border-[var(--sw-border-strong)]'
                        } text-center`}
                      >
                        -
                      </td>
                      {!compactTables && (
                        <>
                          <td className="py-3 px-2 text-center">-</td>
                          <td className="py-3 px-2 text-center border-r border-[var(--sw-border-strong)]">-</td>
                        </>
                      )}
                      <td
                        className={`${
                          compactTables
                            ? 'py-2 px-2'
                            : 'py-3 px-3 border-r border-[var(--sw-border-strong)]'
                        } text-center`}
                      >
                        <div className="flex items-center justify-center">
                          <WantedStars stars={0} maxStars={6} size="xs" />
                        </div>
                      </td>
                      <td className={`${compactTables ? 'py-2 px-2.5 text-sm' : 'py-3 px-4 text-base'} text-right font-bold`}>
                        $0
                      </td>
                    </tr>
                  );
                }

                const pct = Math.max(4, Math.round((team.coefficient / maxCoef) * 100));
                const stars = getWantedStars(team.coefficient);

                return (
                  <tr
                    key={team.name}
                    onClick={() => onInspectClub(team.name)}
                    className="border-b border-[var(--sw-dim)] last:border-b-0 cursor-pointer transition-colors group"
                    style={i === 0 ? { backgroundColor: 'var(--sw-glow-soft)' } : undefined}
                  >
                    <td className={`${compactTables ? 'py-2 px-2' : 'py-3 px-3'}`}>
                      <F1PosBadge
                        label={`P${i + 1}`}
                        variant={i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : 'neutral'}
                      />
                    </td>
                    <td className={`${compactTables ? 'py-2 px-2 text-xs' : 'py-3 px-3 text-sm'} font-bold`}>
                      <div className={`flex items-center ${compactTables ? 'gap-2 max-w-[195px]' : 'gap-2'}`}>
                        <F1LiveryBar
                          clubName={team.name}
                          clubMeta={state.clubMeta}
                          height={compactTables ? 18 : 24}
                        />
                        <span
                          className={`${
                            compactTables ? 'w-5 h-5' : 'w-8 h-8'
                          } shrink-0 inline-flex items-center justify-center`}
                        >
                          <ClubCrest
                            name={team.name}
                            clubMeta={state.clubMeta}
                            size={compactTables ? 20 : 24}
                          />
                        </span>
                        <span
                          className="truncate uppercase"
                          style={{ color: i === 0 ? 'var(--sw-primary)' : 'var(--sw-bright)' }}
                        >
                          {team.name}
                        </span>
                        {!compactTables && (
                          <ExternalLink className="w-3.5 h-3.5 opacity-0 group-hover:opacity-80 transition-opacity shrink-0" />
                        )}
                      </div>
                    </td>
                    <td className={`${compactTables ? 'py-2 px-1.5 text-xs' : 'py-3 px-2 text-base'} text-center sw-num`}>
                      {team.ucl || <span className="opacity-30">-</span>}
                    </td>
                    <td className={`${compactTables ? 'py-2 px-1.5 text-xs' : 'py-3 px-2 text-base'} text-center sw-num`}>
                      {team.premier || <span className="opacity-30">-</span>}
                    </td>
                    <td className={`${compactTables ? 'py-2 px-1.5 text-xs' : 'py-3 px-2 text-base'} text-center sw-num`}>
                      {team.cup || <span className="opacity-30">-</span>}
                    </td>
                    {!compactTables && (
                      <td
                        className="py-3 px-2 text-center text-base font-bold border-r border-[var(--sw-border-strong)]"
                        style={{ color: 'var(--sw-primary)' }}
                      >
                        {team.majorTotal || <span className="opacity-30">-</span>}
                      </td>
                    )}
                    <td
                      className={`${
                        compactTables
                          ? 'py-2 px-1.5 text-xs'
                          : 'py-3 px-2 text-base border-r border-[var(--sw-border-strong)]'
                      } text-center sw-num`}
                    >
                      {team.champ || <span className="opacity-30">-</span>}
                    </td>
                    {!compactTables && (
                      <>
                        <td className="py-3 px-2 text-center text-base sw-num">
                          {team.ucl2nd || <span className="opacity-30">-</span>}
                        </td>
                        <td className="py-3 px-2 text-center text-base sw-num border-r border-[var(--sw-border-strong)]">
                          {team.prem2nd || <span className="opacity-30">-</span>}
                        </td>
                      </>
                    )}
                    <td
                      className={`${
                        compactTables
                          ? 'py-2 px-2'
                          : 'py-3 px-3 border-r border-[var(--sw-border-strong)]'
                      } text-center`}
                    >
                      <div className="flex items-center justify-center">
                        <WantedStars stars={stars} maxStars={6} size="xs" />
                      </div>
                    </td>
                    <td className={`${compactTables ? 'py-2 px-2.5' : 'py-3 px-4'} text-right`}>
                      {compactTables ? (
                        <span className="sw-cash text-sm leading-none whitespace-nowrap">
                          {formatMoneyGained(team.coefficient)}
                        </span>
                      ) : (
                        <div className="flex flex-col items-end gap-1.5">
                          <span className="sw-cash text-lg leading-none">
                            {formatMoneyGained(team.coefficient)}
                          </span>
                          <div className="w-full h-1.5 rounded-full bg-[var(--sw-bg)] border border-[var(--sw-dim)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                background: 'linear-gradient(90deg, var(--sw-primary-2), var(--sw-promo))',
                                boxShadow: '0 0 8px rgba(34, 229, 139, 0.45)',
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
        {isMobile
          ? 'Tap any constructor card to open its full Constructor Dossier.'
          : 'Click any constructor row to open its full Constructor Dossier and season-by-season chronology.'}
      </p>
    </div>
  );
};
