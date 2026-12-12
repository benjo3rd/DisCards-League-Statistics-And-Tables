import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Flame, TrendingDown, TrendingUp } from 'lucide-react';
import type { AppState } from '../types';
import {
  computeDynastiesAndEras,
  formatMoneyGained,
  formatOrdinal,
  type StreakCompetitionKey,
} from '../utils/analytics';
import { ClubCrest } from './ClubCrest';
import { F1LiveryBar, F1PosBadge } from './StarWarsHud';
import { TROPHY_SPECS, TrophyArtwork } from './TrophyArtwork';

interface DynastiesViewProps {
  state: AppState;
  isMobile?: boolean;
  onInspectClub: (clubName: string) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
}

const DEFAULT_LIMIT = 5;

const STREAK_LABELS: Record<StreakCompetitionKey, { title: string; short: string; accent: string }> = {
  elite: { title: 'FIA Formula One', short: 'F1 World', accent: '#ffffff' },
  heist: { title: 'FIA WDC Trophy', short: 'WDC', accent: '#f5c542' },
  sprunk: { title: '24 Hours of Le Mans', short: 'Le Mans', accent: '#00d285' },
  majorAny: { title: 'Any Major Run', short: 'Major', accent: '#ff5247' },
};

export const DynastiesView: React.FC<DynastiesViewProps> = ({
  state,
  isMobile = false,
  onInspectClub,
  onOpenSeasonSummary,
}) => {
  const [haulFilter, setHaulFilter] = useState<'all' | 'treble' | 'double'>('all');
  const [streakFilter, setStreakFilter] = useState<'all' | StreakCompetitionKey>('all');
  const [showAllHauls, setShowAllHauls] = useState(false);
  const [showAllStreaks, setShowAllStreaks] = useState(false);
  const [showAllDroughts, setShowAllDroughts] = useState(false);
  const [showAllClimbs, setShowAllClimbs] = useState(false);
  const [showAllDrops, setShowAllDrops] = useState(false);

  const data = useMemo(() => computeDynastiesAndEras(state), [state]);

  const filteredHauls = useMemo(() => {
    if (haulFilter === 'treble') {
      return data.multiTrophySeasons.filter((m) => m.totalCount >= 3);
    }
    if (haulFilter === 'double') {
      return data.multiTrophySeasons.filter((m) => m.totalCount === 2);
    }
    return data.multiTrophySeasons;
  }, [data.multiTrophySeasons, haulFilter]);

  const filteredStreaks = useMemo(() => {
    if (streakFilter === 'all') return data.allStreaks;
    return data.allStreaks.filter((s) => s.competition === streakFilter);
  }, [data.allStreaks, streakFilter]);

  const visibleHauls = showAllHauls ? filteredHauls : filteredHauls.slice(0, DEFAULT_LIMIT);
  const visibleStreaks = showAllStreaks ? filteredStreaks : filteredStreaks.slice(0, DEFAULT_LIMIT);
  const visibleDroughts = showAllDroughts ? data.droughts : data.droughts.slice(0, DEFAULT_LIMIT);
  const visibleClimbs = showAllClimbs ? data.biggestClimbs : data.biggestClimbs.slice(0, DEFAULT_LIMIT);
  const visibleDrops = showAllDrops ? data.biggestDrops : data.biggestDrops.slice(0, DEFAULT_LIMIT);

  if (data.totalLoggedSeasons === 0) {
    return (
      <div className="sw-panel p-10 text-center space-y-2">
        <p className="font-display text-lg uppercase text-white">
          No Dynasty History Logged Yet
        </p>
        <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--sw-muted)' }}>
          Log championship winners and trophy finals across FIA Formula One, the FIA World Drivers&apos; Championship Trophy, and The 24 Hours of Le Mans to track title streaks, Doubles &amp; Trebles, Era Dominance, and trophy droughts automatically.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Unified 4-Column All-Time Streak Records Ribbon */}
      <section className="sw-panel overflow-hidden">
        <div className="f1-kerb-strip" aria-hidden="true" />
        <div
          className="f1-carbon-weave px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            borderColor: 'var(--sw-border)',
          }}
        >
          <h2 className="font-f1-speed text-sm tracking-wider uppercase text-white">
            All-Time Title Streak Records
          </h2>
          <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
            {data.totalLoggedSeasons} logged {data.totalLoggedSeasons === 1 ? 'season' : 'seasons'}
          </span>
        </div>

        <div
          className={`grid ${
            isMobile
              ? 'grid-cols-2 divide-y divide-[var(--sw-dim)]'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--sw-dim)]'
          }`}
        >
          {(['elite', 'heist', 'sprunk', 'majorAny'] as StreakCompetitionKey[]).map((key) => {
            const rec = data.streakRecords[key];
            const meta = STREAK_LABELS[key];
            return (
              <div key={key} className="px-3.5 py-2.5 flex flex-col justify-between gap-1.5 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className="font-display text-xs tracking-wider uppercase truncate"
                    style={{ color: meta.accent }}
                  >
                    {meta.title}
                  </span>
                  {rec?.isActive && rec.length >= 2 && (
                    <span
                      className="font-mono-tech text-[10px] font-bold uppercase shrink-0"
                      style={{ color: 'var(--sw-promo)' }}
                    >
                      Active
                    </span>
                  )}
                </div>

                {rec ? (
                  <>
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono-tech text-2xl font-bold tabular-nums text-white leading-tight">
                        {rec.length}x
                      </span>
                      <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                        {rec.spanLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectClub(rec.club)}
                      className="group flex items-center gap-1.5 text-left min-w-0"
                    >
                      <F1LiveryBar clubName={rec.club} clubMeta={state.clubMeta} height={16} />
                      <ClubCrest name={rec.club} clubMeta={state.clubMeta} size={17} className="shrink-0" />
                      <span className="font-mono-tech text-[11px] font-bold uppercase text-white/95 group-hover:underline truncate">
                        {rec.club}
                      </span>
                    </button>
                  </>
                ) : (
                  <div className="py-1 font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                    No champion yet
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Doubles, Trebles & Quadruples Hall of Fame (Top 5 Default) */}
      <section className="sw-panel overflow-hidden">
        <div className="f1-checkered-strip" aria-hidden="true" />
        <div
          className="f1-carbon-weave px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            borderColor: 'var(--sw-border)',
          }}
        >
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="font-f1-speed text-sm tracking-wider uppercase text-white">
              Doubles &amp; Trebles Hall of Fame
            </h3>
            <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
              {filteredHauls.length}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div
              className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
              role="group"
              aria-label="Filter multi-trophy hauls"
            >
              {(
                [
                  { id: 'all', label: `All (${data.multiTrophySeasons.length})` },
                  {
                    id: 'treble',
                    label: `Trebles+ (${data.multiTrophySeasons.filter((m) => m.totalCount >= 3).length})`,
                  },
                  {
                    id: 'double',
                    label: `Doubles (${data.multiTrophySeasons.filter((m) => m.totalCount === 2).length})`,
                  },
                ] as const
              ).map((opt) => {
                const active = haulFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setHaulFilter(opt.id)}
                    className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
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

            {filteredHauls.length > DEFAULT_LIMIT && (
              <button
                type="button"
                onClick={() => setShowAllHauls((v) => !v)}
                className="sw-btn px-2.5 py-0.5 text-[11px] font-mono-tech whitespace-nowrap shrink-0"
              >
                {showAllHauls ? 'Top 5' : `Show All (${filteredHauls.length})`}
              </button>
            )}
          </div>
        </div>

        {visibleHauls.length === 0 ? (
          <div className="py-6 px-4 text-center font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
            No {haulFilter === 'all' ? 'multi-trophy seasons' : `${haulFilter} seasons`} recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-[var(--sw-dim)]">
            {visibleHauls.map((haul) => (
              <div
                key={haul.id}
                className="px-4 py-2 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--sw-surface-hover)] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-16 shrink-0">
                    <div className="font-mono-tech text-xs font-bold text-white tabular-nums">
                      {haul.szn}
                    </div>
                    <div
                      className="font-display text-[11px] tracking-wider uppercase leading-tight"
                      style={{
                        color: haul.totalCount >= 3 ? '#fbbf24' : 'var(--sw-promo)',
                      }}
                    >
                      {haul.haulTag}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onInspectClub(haul.club)}
                    className="group flex items-center gap-2 text-left min-w-0"
                  >
                    <F1LiveryBar clubName={haul.club} clubMeta={state.clubMeta} height={22} />
                    <ClubCrest name={haul.club} clubMeta={state.clubMeta} size={22} className="shrink-0" />
                    <div className="min-w-0">
                      <div className="font-mono-tech text-xs font-bold uppercase text-white group-hover:underline truncate">
                        {haul.club}
                      </div>
                      <div className="font-mono-tech text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                        {haul.competitions.map((c) => TROPHY_SPECS[c].shortLabel).join(' · ')}
                      </div>
                    </div>
                  </button>
                </div>

                <div className="flex items-center gap-3 ml-auto">
                  <div className="flex items-center gap-1">
                    {haul.competitions.map((comp) => (
                      <TrophyArtwork
                        key={`${haul.id}-${comp}`}
                        competitionId={comp}
                        seasonLabel={haul.szn}
                        size={34}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenSeasonSummary(haul.seasonIndex)}
                    className="font-mono-tech text-[11px] text-white/75 hover:text-white inline-flex items-center justify-end gap-1 whitespace-nowrap min-w-[76px] transition-colors"
                  >
                    {haul.szn}
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Split Section: Consecutive Title Streaks & Major Champion Droughts (Both Top 5 Default) */}
      <div className={`grid grid-cols-1 ${isMobile ? '' : 'xl:grid-cols-2'} gap-3.5 items-start`}>
        {/* Left: Consecutive Title Streaks (2+) */}
        <section className="sw-panel overflow-hidden flex flex-col">
          <div className="f1-kerb-strip-thin" aria-hidden="true" />
          <div
            className="f1-carbon-weave px-3.5 py-2 min-h-[42px] border-b flex flex-wrap items-center justify-between gap-2"
            style={{
              borderColor: 'var(--sw-border)',
            }}
          >
            <div className="flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
              <h3 className="font-f1-speed text-sm tracking-wider uppercase text-white">
                Title Streaks (2+)
              </h3>
              <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                {filteredStreaks.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center gap-0.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'elite', label: 'F1' },
                    { id: 'heist', label: 'WDC' },
                    { id: 'sprunk', label: 'Le Mans' },
                    { id: 'majorAny', label: 'Major' },
                  ] as const
                ).map((f) => {
                  const active = streakFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStreakFilter(f.id)}
                      className="px-2 py-0.5 text-[10px] font-mono-tech rounded-[2px] transition-colors whitespace-nowrap shrink-0"
                      style={
                        active
                          ? { backgroundColor: '#ffffff', color: 'var(--sw-on-primary)', fontWeight: 700 }
                          : { color: 'var(--sw-muted)' }
                      }
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {filteredStreaks.length > DEFAULT_LIMIT && (
                <button
                  type="button"
                  onClick={() => setShowAllStreaks((v) => !v)}
                  className="sw-btn px-2 py-0.5 text-[11px] font-mono-tech whitespace-nowrap shrink-0"
                >
                  {showAllStreaks ? 'Top 5' : `Show All (${filteredStreaks.length})`}
                </button>
              )}
            </div>
          </div>

          {isMobile ? (
            <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
              {visibleStreaks.length === 0 ? (
                <div className="py-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                  No back-to-back title streaks recorded yet.
                </div>
              ) : (
                visibleStreaks.map((s) => {
                  const meta = STREAK_LABELS[s.competition];
                  return (
                    <div key={s.id} className="px-3 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onInspectClub(s.club)}
                          className="flex items-center gap-2 text-left min-w-0 max-w-full"
                        >
                          <ClubCrest name={s.club} clubMeta={state.clubMeta} size={20} className="shrink-0" />
                          <span className="text-xs font-bold uppercase text-white truncate">
                            {s.club}
                          </span>
                        </button>
                        <div className="mt-1 pl-7 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                          <span className="font-semibold" style={{ color: meta.accent }}>
                            {meta.short}
                          </span>
                          <span style={{ color: 'var(--sw-muted)' }}>·</span>
                          <button
                            type="button"
                            onClick={() => onOpenSeasonSummary(s.endSeason)}
                            className="text-white/85 hover:underline"
                          >
                            {s.spanLabel}
                          </button>
                          {s.isActive && (
                            <span className="font-bold" style={{ color: 'var(--sw-promo)' }}>
                              · Active
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-sm font-bold text-white shrink-0">{s.length}x</span>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="f1-timing-table w-full border-collapse font-mono-tech tabular-nums text-xs">
                <thead>
                  <tr className="f1-carbon-weave border-b border-[var(--sw-border)] text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    <th className="py-1.5 px-3 text-left">CONSTRUCTOR</th>
                    <th className="py-1.5 px-2 text-left">COMP</th>
                    <th className="py-1.5 px-2 text-center w-12">RUN</th>
                    <th className="py-1.5 px-3 text-right">SEASONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sw-dim)]">
                  {visibleStreaks.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                        No back-to-back title streaks recorded yet.
                      </td>
                    </tr>
                  ) : (
                    visibleStreaks.map((s) => {
                      const meta = STREAK_LABELS[s.competition];
                      return (
                        <tr
                          key={s.id}
                          className="hover:bg-[var(--sw-surface-hover)] transition-colors"
                        >
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() => onInspectClub(s.club)}
                              className="flex items-center gap-2 text-left hover:underline min-w-0"
                            >
                              <F1LiveryBar clubName={s.club} clubMeta={state.clubMeta} height={18} />
                              <ClubCrest name={s.club} clubMeta={state.clubMeta} size={19} className="shrink-0" />
                              <span className="font-bold uppercase text-white truncate max-w-[165px]">
                                {s.club}
                              </span>
                            </button>
                          </td>
                          <td className="py-2 px-2 text-[11px] font-semibold whitespace-nowrap" style={{ color: meta.accent }}>
                            {meta.short}
                          </td>
                          <td className="py-2 px-2 text-center font-bold text-white">
                            {s.length}x
                          </td>
                          <td className="py-2 px-3 text-right text-[11px] whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenSeasonSummary(s.endSeason)}
                              className="hover:underline text-white/90"
                            >
                              {s.spanLabel}
                            </button>
                            {s.isActive && (
                              <span className="ml-1.5 font-bold" style={{ color: 'var(--sw-promo)' }}>
                                · Active
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right: Major Champion Trophy Droughts */}
        <section className="sw-panel overflow-hidden flex flex-col">
          <div className="h-[3px] w-full" style={{ backgroundColor: 'var(--sw-danger)' }} aria-hidden="true" />
          <div
            className="f1-carbon-weave px-3.5 py-2 min-h-[42px] border-b flex items-center justify-between gap-2"
            style={{
              borderColor: 'var(--sw-border)',
            }}
          >
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="font-f1-speed text-sm tracking-wider uppercase text-white truncate">
                Major Champion Droughts
              </h3>
              <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                {data.droughts.length}
              </span>
            </div>
            {data.droughts.length > DEFAULT_LIMIT && (
              <button
                type="button"
                onClick={() => setShowAllDroughts((v) => !v)}
                className="sw-btn px-2 py-0.5 text-[11px] font-mono-tech whitespace-nowrap shrink-0"
              >
                {showAllDroughts ? 'Top 5' : `Show All (${data.droughts.length})`}
              </button>
            )}
          </div>

          {isMobile ? (
            <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
              {visibleDroughts.length === 0 ? (
                <div className="py-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                  No major champions recorded yet.
                </div>
              ) : (
                visibleDroughts.map((d) => (
                  <div key={d.club} className="px-3 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onInspectClub(d.club)}
                        className="flex items-center gap-2 text-left min-w-0 max-w-full"
                      >
                        <ClubCrest name={d.club} clubMeta={state.clubMeta} size={20} className="shrink-0" />
                        <span className="text-xs font-bold uppercase text-white truncate">
                          {d.club}
                        </span>
                      </button>
                      <div className="mt-1 pl-7 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                        <span>{d.totalMajorTitles} Majors</span>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => onOpenSeasonSummary(d.lastMajorSeasonIndex)}
                          className="text-white/85 hover:underline"
                        >
                          {d.lastMajorSzn} {TROPHY_SPECS[d.lastMajorCompetition].shortLabel}
                        </button>
                      </div>
                    </div>
                    <span className="text-xs font-bold shrink-0 whitespace-nowrap">
                      {d.isCurrentHolder ? (
                        <span style={{ color: 'var(--sw-promo)' }}>Current</span>
                      ) : (
                        <span style={{ color: d.seasonsSince >= 5 ? 'var(--sw-danger)' : '#ffffff' }}>
                          {d.seasonsSince} {d.seasonsSince === 1 ? 'Szn' : 'Szns'}
                        </span>
                      )}
                    </span>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="f1-timing-table w-full border-collapse font-mono-tech tabular-nums text-xs">
                <thead>
                  <tr className="f1-carbon-weave border-b border-[var(--sw-border)] text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    <th className="py-1.5 px-3 text-left">CONSTRUCTOR</th>
                    <th className="py-1.5 px-2 text-center w-14">MAJORS</th>
                    <th className="py-1.5 px-2 text-left">LAST TITLE</th>
                    <th className="py-1.5 px-3 text-right">WAIT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sw-dim)]">
                  {visibleDroughts.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                        No major champions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    visibleDroughts.map((d) => (
                      <tr
                        key={d.club}
                        className="hover:bg-[var(--sw-surface-hover)] transition-colors"
                      >
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => onInspectClub(d.club)}
                            className="flex items-center gap-2 text-left hover:underline min-w-0"
                          >
                            <F1LiveryBar clubName={d.club} clubMeta={state.clubMeta} height={18} />
                            <ClubCrest name={d.club} clubMeta={state.clubMeta} size={19} className="shrink-0" />
                            <span className="font-bold uppercase text-white truncate max-w-[165px]">
                              {d.club}
                            </span>
                          </button>
                        </td>
                        <td className="py-2 px-2 text-center sw-num">{d.totalMajorTitles}</td>
                        <td className="py-2 px-2 text-[11px] whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenSeasonSummary(d.lastMajorSeasonIndex)}
                            className="hover:underline text-white/85"
                          >
                            {d.lastMajorSzn} · {TROPHY_SPECS[d.lastMajorCompetition].shortLabel}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-right text-[11px] font-bold whitespace-nowrap">
                          {d.isCurrentHolder ? (
                            <span style={{ color: 'var(--sw-promo)' }}>Current</span>
                          ) : (
                            <span
                              style={{
                                color: d.seasonsSince >= 5 ? 'var(--sw-danger)' : '#ffffff',
                              }}
                            >
                              {d.seasonsSince} {d.seasonsSince === 1 ? 'Szn' : 'Szns'}
                            </span>
                          )}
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

      {/* Era Dominance — Active 10-Season Decades */}
      {data.eras.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2 px-0.5">
            <h3 className="font-display text-sm tracking-wider uppercase text-white">
              Era Dominance (10-Season Decades)
            </h3>
            <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
              Ranked by Constructor Valuation earned per decade
            </span>
          </div>

          <div
            className={`grid grid-cols-1 gap-3.5 ${
              !isMobile && data.eras.length > 1 ? 'lg:grid-cols-2' : ''
            }`}
          >
            {data.eras.map((era, eraPos) => {
              const maxEraWorth = Math.max(era.topClubs[0]?.netWorth ?? 1, 1);
              const isFullSpan =
                !isMobile &&
                (data.eras.length === 1 ||
                  (data.eras.length % 2 === 1 && eraPos === data.eras.length - 1));

              return (
                <div
                  key={era.eraIndex}
                  className={`sw-panel overflow-hidden flex flex-col h-full ${
                    isFullSpan && data.eras.length > 1 ? 'lg:col-span-2' : ''
                  }`}
                >
                  <div className="f1-kerb-strip-thin" aria-hidden="true" />
                  <div
                    className="f1-carbon-weave px-4 py-2 border-b flex items-center justify-between gap-2"
                    style={{
                      borderColor: 'var(--sw-border)',
                    }}
                  >
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-f1-speed text-sm tracking-wider uppercase text-white">
                        Era {era.eraIndex + 1}
                      </span>
                      <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                        {era.label} · {era.loggedSeasons}/10 Logged
                      </span>
                    </div>
                    {era.champion && (
                      <span
                        className="font-mono-tech text-xs font-bold tabular-nums"
                        style={{ color: 'var(--sw-promo)' }}
                      >
                        {formatMoneyGained(era.champion.netWorth)}
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 flex-1">
                    {era.champion ? (
                      isFullSpan ? (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center h-full">
                          <div className="lg:col-span-5 lg:pr-4 lg:border-r lg:border-[var(--sw-dim)] flex flex-col justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => onInspectClub(era.champion!.club)}
                              className="group flex items-center gap-3 text-left min-w-0"
                            >
                              <ClubCrest
                                name={era.champion.club}
                                clubMeta={state.clubMeta}
                                size={40}
                                className="shrink-0"
                              />
                              <div className="min-w-0">
                                <div
                                  className="font-display text-[11px] uppercase tracking-wider"
                                  style={{ color: '#f5c542' }}
                                >
                                  Constructor of the Decade
                                </div>
                                <div className="font-display text-lg tracking-wide uppercase text-white group-hover:underline truncate">
                                  {era.champion.club}
                                </div>
                              </div>
                            </button>

                            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--sw-dim)] font-mono-tech tabular-nums">
                              <div>
                                <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                                  WDC
                                </div>
                                <div className="text-base font-bold text-[#f5c542]">
                                  {era.champion.heist}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                                  F1 World
                                </div>
                                <div className="text-base font-bold text-white">
                                  {era.champion.elite}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                                  Le Mans
                                </div>
                                <div className="text-base font-bold" style={{ color: 'var(--sw-promo)' }}>
                                  {era.champion.sprunk}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="lg:col-span-7 space-y-2">
                            {era.topClubs.slice(0, DEFAULT_LIMIT).map((clubRow, idx) => {
                              const pct = Math.max(6, Math.round((clubRow.netWorth / maxEraWorth) * 100));
                              return (
                                <div key={clubRow.club} className="space-y-0.5">
                                  <div className="flex items-center justify-between gap-2 text-xs font-mono-tech">
                                    <button
                                      type="button"
                                      onClick={() => onInspectClub(clubRow.club)}
                                      className="flex items-center gap-2 min-w-0 hover:underline text-left"
                                    >
                                      <F1PosBadge
                                        label={`P${idx + 1}`}
                                        variant={idx === 0 ? 'gold' : idx === 1 ? 'silver' : idx === 2 ? 'bronze' : 'neutral'}
                                      />
                                      <F1LiveryBar clubName={clubRow.club} clubMeta={state.clubMeta} height={15} />
                                      <ClubCrest
                                        name={clubRow.club}
                                        clubMeta={state.clubMeta}
                                        size={16}
                                        className="shrink-0"
                                      />
                                      <span className="font-semibold uppercase text-white truncate">
                                        {clubRow.club}
                                      </span>
                                    </button>
                                    <span className="tabular-nums shrink-0 text-[11px] text-white/85">
                                      {clubRow.majorTotal > 0 ? `${clubRow.majorTotal} Major · ` : ''}
                                      <strong className="text-white inline-block min-w-[48px] text-right">
                                        {formatMoneyGained(clubRow.netWorth)}
                                      </strong>
                                    </span>
                                  </div>
                                  <div className="h-1 w-full bg-white/[0.08] overflow-hidden rounded-[1px]">
                                    <div
                                      className="h-full"
                                      style={{
                                        width: `${pct}%`,
                                        backgroundColor:
                                          idx === 0 ? '#fbbf24' : 'rgba(255, 255, 255, 0.45)',
                                      }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[var(--sw-dim)]">
                            <button
                              type="button"
                              onClick={() => onInspectClub(era.champion!.club)}
                              className="group flex items-center gap-2.5 text-left min-w-0"
                            >
                              <ClubCrest
                                name={era.champion.club}
                                clubMeta={state.clubMeta}
                                size={32}
                                className="shrink-0"
                              />
                              <div className="min-w-0">
                                <div
                                  className="font-display text-[10px] uppercase tracking-wider"
                                  style={{ color: '#f5c542' }}
                                >
                                  Constructor of the Decade
                                </div>
                                <div className="font-mono-tech text-xs font-bold uppercase text-white group-hover:underline truncate">
                                  {era.champion.club}
                                </div>
                              </div>
                            </button>

                            <div className="text-right font-mono-tech text-[10px] shrink-0" style={{ color: 'var(--sw-muted)' }}>
                              {era.champion.heist}WDC · {era.champion.elite}F1 · {era.champion.sprunk}LM
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            {era.topClubs.slice(0, DEFAULT_LIMIT).map((clubRow, idx) => {
                              const pct = Math.max(6, Math.round((clubRow.netWorth / maxEraWorth) * 100));
                              return (
                                <div key={clubRow.club} className="space-y-0.5">
                                  <div className="flex items-center justify-between gap-2 text-xs font-mono-tech">
                                    <button
                                      type="button"
                                      onClick={() => onInspectClub(clubRow.club)}
                                      className="flex items-center gap-1.5 min-w-0 hover:underline text-left"
                                    >
                                      <F1PosBadge
                                        label={`P${idx + 1}`}
                                        variant={idx === 0 ? 'gold' : idx === 1 ? 'silver' : idx === 2 ? 'bronze' : 'neutral'}
                                      />
                                      <F1LiveryBar clubName={clubRow.club} clubMeta={state.clubMeta} height={15} />
                                      <ClubCrest
                                        name={clubRow.club}
                                        clubMeta={state.clubMeta}
                                        size={16}
                                        className="shrink-0"
                                      />
                                      <span className="font-semibold uppercase text-white truncate">
                                        {clubRow.club}
                                      </span>
                                    </button>
                                    <span className="tabular-nums shrink-0 text-[11px] text-white/85">
                                      {clubRow.majorTotal > 0 ? `${clubRow.majorTotal}M · ` : ''}
                                      <strong className="text-white inline-block min-w-[46px] text-right">
                                        {formatMoneyGained(clubRow.netWorth)}
                                      </strong>
                                    </span>
                                  </div>
                                  <div className="h-1 w-full bg-white/[0.08] overflow-hidden rounded-[1px]">
                                    <div
                                      className="h-full"
                                      style={{
                                        width: `${pct}%`,
                                        backgroundColor:
                                          idx === 0 ? '#fbbf24' : 'rgba(255, 255, 255, 0.45)',
                                      }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="py-3 text-center font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
                        No champions recorded in this decade yet.
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Biggest Single-Season Elite Swings (Symmetric Pair, Top 5 Default + Show All) */}
      {(data.biggestClimbs.length > 0 || data.biggestDrops.length > 0) && (
        <div className={`grid grid-cols-1 ${isMobile ? '' : 'xl:grid-cols-2'} gap-3.5 items-start`}>
          <section className="sw-panel overflow-hidden flex flex-col">
            <div className="h-[3px] w-full" style={{ backgroundColor: 'var(--sw-promo)' }} aria-hidden="true" />
            <div
              className="f1-carbon-weave px-3.5 py-2 min-h-[42px] border-b flex items-center justify-between gap-2"
              style={{
                borderColor: 'var(--sw-border)',
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <TrendingUp className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sw-promo)' }} />
                <h3
                  className="font-f1-speed text-sm tracking-wider uppercase truncate"
                  style={{ color: 'var(--sw-promo)' }}
                >
                  Biggest Climbs (F1)
                </h3>
                <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                  {data.biggestClimbs.length}
                </span>
              </div>
              {data.biggestClimbs.length > DEFAULT_LIMIT && (
                <button
                  type="button"
                  onClick={() => setShowAllClimbs((v) => !v)}
                  className="sw-btn px-2 py-0.5 text-[11px] font-mono-tech whitespace-nowrap shrink-0"
                >
                  {showAllClimbs ? 'Top 5' : `Show All (${data.biggestClimbs.length})`}
                </button>
              )}
            </div>
            <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
              {visibleClimbs.map((s) => (
                <div
                  key={`climb-${s.club}-${s.fromSeasonIndex}`}
                  className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-[var(--sw-surface-hover)]"
                >
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onInspectClub(s.club)}
                      className="flex items-center gap-2 min-w-0 hover:underline text-left max-w-full"
                    >
                      <F1LiveryBar clubName={s.club} clubMeta={state.clubMeta} height={18} />
                      <ClubCrest name={s.club} clubMeta={state.clubMeta} size={19} className="shrink-0" />
                      <span className="text-xs font-bold uppercase text-white truncate">{s.club}</span>
                    </button>
                    {isMobile && (
                      <button
                        type="button"
                        onClick={() => onOpenSeasonSummary(s.toSeasonIndex)}
                        className="mt-0.5 pl-7 block text-[11px] hover:underline"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        S{s.fromSeasonIndex + 1}→S{s.toSeasonIndex + 1} ({formatOrdinal(s.fromPos)}→{formatOrdinal(s.toPos)})
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 text-[11px] shrink-0">
                    {!isMobile && (
                      <button
                        type="button"
                        onClick={() => onOpenSeasonSummary(s.toSeasonIndex)}
                        className="hover:underline whitespace-nowrap"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        S{s.fromSeasonIndex + 1}→S{s.toSeasonIndex + 1} ({formatOrdinal(s.fromPos)}→{formatOrdinal(s.toPos)})
                      </button>
                    )}
                    <span className="font-bold text-sm sm:text-xs w-8 text-right" style={{ color: 'var(--sw-promo)' }}>
                      +{s.delta}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="sw-panel overflow-hidden flex flex-col">
            <div className="h-[3px] w-full" style={{ backgroundColor: 'var(--sw-danger)' }} aria-hidden="true" />
            <div
              className="f1-carbon-weave px-3.5 py-2 min-h-[42px] border-b flex items-center justify-between gap-2"
              style={{
                borderColor: 'var(--sw-border)',
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <TrendingDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sw-danger)' }} />
                <h3
                  className="font-f1-speed text-sm tracking-wider uppercase truncate"
                  style={{ color: 'var(--sw-danger)' }}
                >
                  Steepest Drops (F1)
                </h3>
                <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                  {data.biggestDrops.length}
                </span>
              </div>
              {data.biggestDrops.length > DEFAULT_LIMIT && (
                <button
                  type="button"
                  onClick={() => setShowAllDrops((v) => !v)}
                  className="sw-btn px-2 py-0.5 text-[11px] font-mono-tech whitespace-nowrap shrink-0"
                >
                  {showAllDrops ? 'Top 5' : `Show All (${data.biggestDrops.length})`}
                </button>
              )}
            </div>
            <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
              {visibleDrops.map((s) => (
                <div
                  key={`drop-${s.club}-${s.fromSeasonIndex}`}
                  className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-[var(--sw-surface-hover)]"
                >
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onInspectClub(s.club)}
                      className="flex items-center gap-2 min-w-0 hover:underline text-left max-w-full"
                    >
                      <F1LiveryBar clubName={s.club} clubMeta={state.clubMeta} height={18} />
                      <ClubCrest name={s.club} clubMeta={state.clubMeta} size={19} className="shrink-0" />
                      <span className="text-xs font-bold uppercase text-white truncate">{s.club}</span>
                    </button>
                    {isMobile && (
                      <button
                        type="button"
                        onClick={() => onOpenSeasonSummary(s.toSeasonIndex)}
                        className="mt-0.5 pl-7 block text-[11px] hover:underline"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        S{s.fromSeasonIndex + 1}→S{s.toSeasonIndex + 1} ({formatOrdinal(s.fromPos)}→{formatOrdinal(s.toPos)})
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 text-[11px] shrink-0">
                    {!isMobile && (
                      <button
                        type="button"
                        onClick={() => onOpenSeasonSummary(s.toSeasonIndex)}
                        className="hover:underline whitespace-nowrap"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        S{s.fromSeasonIndex + 1}→S{s.toSeasonIndex + 1} ({formatOrdinal(s.fromPos)}→{formatOrdinal(s.toPos)})
                      </button>
                    )}
                    <span className="font-bold text-sm sm:text-xs w-8 text-right" style={{ color: 'var(--sw-danger)' }}>
                      {s.delta}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
