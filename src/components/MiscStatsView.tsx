import React, { useMemo, useState } from 'react';
import type { AppState } from '../types';
import { computeMiscStats } from '../utils/analytics';
import { ClubCrest } from './ClubCrest';
import { F1LiveryBar, F1PosBadge } from './StarWarsHud';

interface MiscStatsViewProps {
  state: AppState;
  isMobile?: boolean;
  onInspectClub: (clubName: string) => void;
}

const DEFAULT_LIMIT = 5;

export const MiscStatsView: React.FC<MiscStatsViewProps> = ({
  state,
  isMobile = false,
  onInspectClub,
}) => {
  const [showAllRel, setShowAllRel] = useState(false);
  const [showAllPromo, setShowAllPromo] = useState(false);
  const [showAllRunnerUps, setShowAllRunnerUps] = useState(false);

  const stats = useMemo(() => computeMiscStats(state), [state]);

  const recordItems = [
    {
      label: 'Highest Pts',
      val: Number.isFinite(stats.highestPts.val) ? String(stats.highestPts.val) : '—',
      team: stats.highestPts.team,
      szn: stats.highestPts.szn,
      hasClub: Number.isFinite(stats.highestPts.val) && stats.highestPts.team !== '---',
      accent: '#ffffff',
    },
    {
      label: 'Lowest Pts',
      val: Number.isFinite(stats.lowestPts.val) ? String(stats.lowestPts.val) : '—',
      team: stats.lowestPts.team,
      szn: stats.lowestPts.szn,
      hasClub: Number.isFinite(stats.lowestPts.val) && stats.lowestPts.team !== '---',
      accent: 'var(--sw-danger)',
    },
    {
      label: 'Best GD',
      val: Number.isFinite(stats.highestGd.val)
        ? stats.highestGd.val > 0
          ? `+${stats.highestGd.val}`
          : String(stats.highestGd.val)
        : '—',
      team: stats.highestGd.team,
      szn: stats.highestGd.szn,
      hasClub: Number.isFinite(stats.highestGd.val) && stats.highestGd.team !== '---',
      accent: 'var(--sw-promo)',
    },
    {
      label: 'Worst GD',
      val: Number.isFinite(stats.lowestGd.val)
        ? stats.lowestGd.val > 0
          ? `+${stats.lowestGd.val}`
          : String(stats.lowestGd.val)
        : '—',
      team: stats.lowestGd.team,
      szn: stats.lowestGd.szn,
      hasClub: Number.isFinite(stats.lowestGd.val) && stats.lowestGd.team !== '---',
      accent: 'var(--sw-danger)',
    },
    {
      label: 'Most Wins',
      val: Number.isFinite(stats.mostWins.val) ? String(stats.mostWins.val) : '—',
      team: stats.mostWins.team,
      szn: stats.mostWins.szn,
      hasClub: Number.isFinite(stats.mostWins.val) && stats.mostWins.team !== '---',
      accent: 'var(--sw-promo)',
    },
    {
      label: 'Most Draws',
      val: Number.isFinite(stats.mostDraws.val) ? String(stats.mostDraws.val) : '—',
      team: stats.mostDraws.team,
      szn: stats.mostDraws.szn,
      hasClub: Number.isFinite(stats.mostDraws.val) && stats.mostDraws.team !== '---',
      accent: '#ffffff',
    },
    {
      label: 'Most Losses',
      val: Number.isFinite(stats.mostLosses.val) ? String(stats.mostLosses.val) : '—',
      team: stats.mostLosses.team,
      szn: stats.mostLosses.szn,
      hasClub: Number.isFinite(stats.mostLosses.val) && stats.mostLosses.team !== '---',
      accent: 'var(--sw-danger)',
    },
  ];

  const visibleRel = showAllRel ? stats.relegations : stats.relegations.slice(0, DEFAULT_LIMIT);
  const visiblePromo = showAllPromo ? stats.promotions : stats.promotions.slice(0, DEFAULT_LIMIT);
  const visibleRunners = showAllRunnerUps
    ? stats.runnerUps
    : stats.runnerUps.slice(0, DEFAULT_LIMIT);

  return (
    <div className="space-y-3.5">
      {/* Unified Single-Season Statistical Records Ribbon */}
      <div className="sw-panel overflow-hidden">
        <div className="f1-kerb-strip-thin" aria-hidden="true" />
        <div
          className="f1-carbon-weave px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            borderColor: 'var(--sw-border)',
          }}
        >
          <h2 className="font-f1-speed text-sm tracking-wider uppercase text-white">
            All-Time Single-Season Records
          </h2>
          <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
            FIA Formula One · FIA Formula Two
          </span>
        </div>

        <div
          className={`grid ${
            isMobile
              ? 'grid-cols-2 divide-y divide-[var(--sw-dim)]'
              : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-[var(--sw-dim)]'
          }`}
        >
          {recordItems.map((rec) => (
            <div key={rec.label} className="px-3 py-2.5 flex flex-col justify-between min-w-0">
              <div className="text-[11px] font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
                {rec.label}
              </div>
              <div
                className="font-mono-tech text-2xl font-bold leading-tight mt-0.5 tabular-nums"
                style={{ color: rec.hasClub ? rec.accent : 'rgba(255,255,255,0.32)' }}
              >
                {rec.val}
              </div>
              {rec.hasClub ? (
                <button
                  type="button"
                  onClick={() => onInspectClub(rec.team)}
                  className="group mt-1.5 flex items-center gap-1.5 min-w-0 text-left"
                  title={`${rec.team} (${rec.szn})`}
                >
                  <F1LiveryBar clubName={rec.team} clubMeta={state.clubMeta} height={14} />
                  <ClubCrest name={rec.team} clubMeta={state.clubMeta} size={15} className="shrink-0" />
                  <span className="font-mono-tech text-[11px] font-semibold uppercase text-white/90 group-hover:underline truncate">
                    {rec.team}
                  </span>
                  <span
                    className="font-mono-tech text-[10px] shrink-0 tabular-nums"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    {rec.szn}
                  </span>
                </button>
              ) : (
                <div className="mt-1.5 font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                  No data
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 3-Column Compact Infamy, Promotions & Heartbreak Leaderboards (Top 5 Default) */}
      <div className={`grid grid-cols-1 ${isMobile ? '' : 'xl:grid-cols-3'} gap-3.5 items-start`}>
        {/* 1. Relegation Infamy */}
        <section className="sw-panel overflow-hidden">
          <div className="h-[3px] w-full" style={{ backgroundColor: 'var(--sw-danger)' }} aria-hidden="true" />
          <div
            className="f1-carbon-weave px-3.5 py-2 min-h-[40px] border-b flex items-center justify-between gap-2"
            style={{
              borderColor: 'var(--sw-border)',
            }}
          >
            <div className="flex items-baseline gap-2 min-w-0">
              <h3
                className="font-f1-speed text-sm tracking-wider uppercase truncate"
                style={{ color: 'var(--sw-danger)' }}
              >
                Drop Zone Record
              </h3>
              <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                {stats.relegations.length}
              </span>
            </div>
            {stats.relegations.length > DEFAULT_LIMIT && (
              <button
                type="button"
                onClick={() => setShowAllRel((v) => !v)}
                className="sw-btn px-2.5 py-0.5 text-[11px] font-mono-tech whitespace-nowrap shrink-0"
              >
                {showAllRel ? 'Top 5' : `Show All (${stats.relegations.length})`}
              </button>
            )}
          </div>

          {isMobile ? (
            <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
              {visibleRel.length === 0 ? (
                <div className="py-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                  No drop zone data recorded yet.
                </div>
              ) : (
                visibleRel.map((c, i) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => onInspectClub(c.name)}
                    className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left active:bg-[var(--sw-surface-hover)]"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <F1PosBadge label={`D${i + 1}`} variant={i === 0 ? 'drop' : 'neutral'} />
                      <F1LiveryBar clubName={c.name} clubMeta={state.clubMeta} height={18} />
                      <ClubCrest name={c.name} clubMeta={state.clubMeta} size={22} className="shrink-0" />
                      <span
                        className="text-xs font-bold uppercase truncate"
                        style={{ color: i === 0 ? 'var(--sw-danger)' : '#ffffff' }}
                      >
                        {c.name}
                      </span>
                    </div>
                    <div className="text-right shrink-0 text-[11px]">
                      <span className="font-semibold text-white/90">{c.total} Drop</span>
                      <span className="mx-1.5 opacity-40">·</span>
                      <span
                        className="font-bold"
                        style={{ color: c.deadLast > 0 ? 'var(--sw-danger)' : 'rgba(255,255,255,0.4)' }}
                      >
                        {c.deadLast} Last
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="f1-timing-table w-full border-collapse font-mono-tech tabular-nums text-xs">
                <thead>
                  <tr className="f1-carbon-weave border-b border-[var(--sw-border)] text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    <th className="py-1.5 px-2.5 text-left w-10">#</th>
                    <th className="py-1.5 px-2 text-left">CONSTRUCTOR</th>
                    <th className="py-1.5 px-2 text-right w-12" title="Total Drop Zone Finishes">
                      DROP
                    </th>
                    <th
                      className="py-1.5 px-2.5 text-right w-14"
                      style={{ color: 'var(--sw-danger)' }}
                      title="Last-Place Finishes"
                    >
                      LAST
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sw-dim)]">
                  {visibleRel.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                        No drop zone data recorded yet.
                      </td>
                    </tr>
                  ) : (
                    visibleRel.map((c, i) => (
                      <tr
                        key={c.name}
                        onClick={() => onInspectClub(c.name)}
                        className="hover:bg-[var(--sw-surface-hover)] cursor-pointer transition-colors"
                      >
                        <td className="py-2 px-2.5 text-[11px]">
                          <F1PosBadge label={`D${i + 1}`} variant={i === 0 ? 'drop' : 'neutral'} />
                        </td>
                        <td className="py-2 px-2 max-w-[180px]">
                          <div className="flex items-center gap-2 min-w-0">
                            <F1LiveryBar clubName={c.name} clubMeta={state.clubMeta} height={18} />
                            <ClubCrest name={c.name} clubMeta={state.clubMeta} size={19} className="shrink-0" />
                            <span
                              className="font-bold uppercase truncate"
                              style={{ color: i === 0 ? 'var(--sw-danger)' : '#ffffff' }}
                            >
                              {c.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-semibold text-white/90">{c.total}</td>
                        <td
                          className="py-2 px-2.5 text-right font-bold"
                          style={{ color: c.deadLast > 0 ? 'var(--sw-danger)' : 'rgba(255,255,255,0.32)' }}
                        >
                          {c.deadLast}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 2. Promotion Masters */}
        <section className="sw-panel overflow-hidden">
          <div className="h-[3px] w-full" style={{ backgroundColor: 'var(--sw-promo)' }} aria-hidden="true" />
          <div
            className="f1-carbon-weave px-3.5 py-2 min-h-[40px] border-b flex items-center justify-between gap-2"
            style={{
              borderColor: 'var(--sw-border)',
            }}
          >
            <div className="flex items-baseline gap-2 min-w-0">
              <h3
                className="font-f1-speed text-sm tracking-wider uppercase truncate"
                style={{ color: 'var(--sw-promo)' }}
              >
                Promotion Masters
              </h3>
              <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                {stats.promotions.length}
              </span>
            </div>
            {stats.promotions.length > DEFAULT_LIMIT && (
              <button
                type="button"
                onClick={() => setShowAllPromo((v) => !v)}
                className="sw-btn px-2.5 py-0.5 text-[11px] font-mono-tech whitespace-nowrap shrink-0"
              >
                {showAllPromo ? 'Top 5' : `Show All (${stats.promotions.length})`}
              </button>
            )}
          </div>

          {isMobile ? (
            <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
              {visiblePromo.length === 0 ? (
                <div className="py-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                  No promotion data recorded yet.
                </div>
              ) : (
                visiblePromo.map((c, i) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => onInspectClub(c.name)}
                    className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left active:bg-[var(--sw-surface-hover)]"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <F1PosBadge label={`P${i + 1}`} variant={i === 0 ? 'promo' : 'neutral'} />
                      <F1LiveryBar clubName={c.name} clubMeta={state.clubMeta} height={18} />
                      <ClubCrest name={c.name} clubMeta={state.clubMeta} size={22} className="shrink-0" />
                      <span
                        className="text-xs font-bold uppercase truncate"
                        style={{ color: i === 0 ? 'var(--sw-promo)' : '#ffffff' }}
                      >
                        {c.name}
                      </span>
                    </div>
                    <div className="text-right shrink-0 text-[11px]">
                      <span className="font-semibold text-white/90">{c.titles} 1st</span>
                      <span className="mx-1.5 opacity-40">·</span>
                      <span className="font-bold" style={{ color: 'var(--sw-promo)' }}>
                        {c.total} Pro
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="f1-timing-table w-full border-collapse font-mono-tech tabular-nums text-xs">
                <thead>
                  <tr className="f1-carbon-weave border-b border-[var(--sw-border)] text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    <th className="py-1.5 px-2.5 text-left w-10">#</th>
                    <th className="py-1.5 px-2 text-left">CONSTRUCTOR</th>
                    <th className="py-1.5 px-2 text-right w-12" title="FIA Formula Two 1st Place Titles">
                      1ST
                    </th>
                    <th
                      className="py-1.5 px-2.5 text-right w-14"
                      style={{ color: 'var(--sw-promo)' }}
                      title="Total Promotions"
                    >
                      PRO
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sw-dim)]">
                  {visiblePromo.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                        No promotion data recorded yet.
                      </td>
                    </tr>
                  ) : (
                    visiblePromo.map((c, i) => (
                      <tr
                        key={c.name}
                        onClick={() => onInspectClub(c.name)}
                        className="hover:bg-[var(--sw-surface-hover)] cursor-pointer transition-colors"
                      >
                        <td className="py-2 px-2.5 text-[11px]">
                          <F1PosBadge label={`P${i + 1}`} variant={i === 0 ? 'promo' : 'neutral'} />
                        </td>
                        <td className="py-2 px-2 max-w-[180px]">
                          <div className="flex items-center gap-2 min-w-0">
                            <F1LiveryBar clubName={c.name} clubMeta={state.clubMeta} height={18} />
                            <ClubCrest name={c.name} clubMeta={state.clubMeta} size={19} className="shrink-0" />
                            <span
                              className="font-bold uppercase truncate"
                              style={{ color: i === 0 ? 'var(--sw-promo)' : '#ffffff' }}
                            >
                              {c.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-semibold text-white/90">{c.titles}</td>
                        <td
                          className="py-2 px-2.5 text-right font-bold"
                          style={{ color: 'var(--sw-promo)' }}
                        >
                          {c.total}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 3. Silverware Heartbreak */}
        <section className="sw-panel overflow-hidden">
          <div className="h-[3px] w-full" style={{ backgroundColor: '#f5c542' }} aria-hidden="true" />
          <div
            className="f1-carbon-weave px-3.5 py-2 min-h-[40px] border-b flex items-center justify-between gap-2"
            style={{
              borderColor: 'var(--sw-border)',
            }}
          >
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="font-f1-speed text-sm tracking-wider uppercase truncate text-white">
                Podium Heartbreak
              </h3>
              <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                {stats.runnerUps.length}
              </span>
            </div>
            {stats.runnerUps.length > DEFAULT_LIMIT && (
              <button
                type="button"
                onClick={() => setShowAllRunnerUps((v) => !v)}
                className="sw-btn px-2.5 py-0.5 text-[11px] font-mono-tech whitespace-nowrap shrink-0"
              >
                {showAllRunnerUps ? 'Top 5' : `Show All (${stats.runnerUps.length})`}
              </button>
            )}
          </div>

          {isMobile ? (
            <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
              {visibleRunners.length === 0 ? (
                <div className="py-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                  No runner-up data recorded yet.
                </div>
              ) : (
                visibleRunners.map((c, i) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => onInspectClub(c.name)}
                    className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left active:bg-[var(--sw-surface-hover)]"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <F1PosBadge label={`P${i + 1}`} variant={i === 0 ? 'gold' : 'silver'} />
                      <F1LiveryBar clubName={c.name} clubMeta={state.clubMeta} height={18} />
                      <ClubCrest name={c.name} clubMeta={state.clubMeta} size={22} className="shrink-0" />
                      <div className="min-w-0">
                        <div
                          className="text-xs font-bold uppercase truncate"
                          style={{ color: i === 0 ? '#fbbf24' : '#ffffff' }}
                        >
                          {c.name}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                          WDC {c.ucl2nd} · F1 {c.prem2nd} · LM {c.cup2nd}
                        </div>
                      </div>
                    </div>
                    <span
                      className="text-sm font-bold shrink-0"
                      style={{ color: i === 0 ? '#f5c542' : '#ffffff' }}
                    >
                      {c.grandTotal}
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="f1-timing-table w-full border-collapse font-mono-tech tabular-nums text-xs">
                <thead>
                  <tr className="f1-carbon-weave border-b border-[var(--sw-border)] text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    <th className="py-1.5 px-2.5 text-left w-10">#</th>
                    <th className="py-1.5 px-2 text-left">CONSTRUCTOR</th>
                    <th className="py-1.5 px-1.5 text-right w-10" title="FIA World Drivers' Championship Trophy 2nd">
                      WDC
                    </th>
                    <th className="py-1.5 px-1.5 text-right w-9" title="FIA Formula One World Championship 2nd">
                      F1
                    </th>
                    <th className="py-1.5 px-1.5 text-right w-9" title="The 24 Hours of Le Mans 2nd">
                      LM
                    </th>
                    <th className="py-1.5 px-2.5 text-right w-12 text-white" title="Total Runner-Ups">
                      TOT
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sw-dim)]">
                  {visibleRunners.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                        No runner-up data recorded yet.
                      </td>
                    </tr>
                  ) : (
                    visibleRunners.map((c, i) => (
                      <tr
                        key={c.name}
                        onClick={() => onInspectClub(c.name)}
                        className="hover:bg-[var(--sw-surface-hover)] cursor-pointer transition-colors"
                      >
                        <td className="py-2 px-2.5 text-[11px]">
                          <F1PosBadge label={`P${i + 1}`} variant={i === 0 ? 'gold' : 'silver'} />
                        </td>
                        <td className="py-2 px-2 max-w-[160px]">
                          <div className="flex items-center gap-2 min-w-0">
                            <F1LiveryBar clubName={c.name} clubMeta={state.clubMeta} height={18} />
                            <ClubCrest name={c.name} clubMeta={state.clubMeta} size={19} className="shrink-0" />
                            <span
                              className="font-bold uppercase truncate"
                              style={{ color: i === 0 ? '#fbbf24' : '#ffffff' }}
                            >
                              {c.name}
                            </span>
                          </div>
                        </td>
                        <td
                          className="py-2 px-1.5 text-right"
                          style={{ color: c.ucl2nd > 0 ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.28)' }}
                        >
                          {c.ucl2nd}
                        </td>
                        <td
                          className="py-2 px-1.5 text-right"
                          style={{ color: c.prem2nd > 0 ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.28)' }}
                        >
                          {c.prem2nd}
                        </td>
                        <td
                          className="py-2 px-1.5 text-right"
                          style={{ color: c.cup2nd > 0 ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.28)' }}
                        >
                          {c.cup2nd}
                        </td>
                        <td
                          className="py-2 px-2.5 text-right font-bold"
                          style={{ color: i === 0 ? '#fbbf24' : '#ffffff' }}
                        >
                          {c.grandTotal}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
