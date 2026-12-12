import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import type { AppState } from '../types';
import {
  computeClubHistory,
  computeCoefficientRankings,
  formatMoneyGained,
  getWantedStars,
  type ClubTrophyItem,
  type TrophyCompetitionId,
} from '../utils/analytics';
import { getClubMeta, getDistrictLabel } from '../utils/clubIdentity';
import { ClubCrest } from './ClubCrest';
import { F1LiveryBar, WantedStars } from './StarWarsHud';
import { TROPHY_SPECS, TrophyArtwork } from './TrophyArtwork';

type CabinetViewMode = 'season' | 'competition' | 'gallery';
type CompetitionFilter = 'all' | TrophyCompetitionId;

interface TrophyCabinetViewProps {
  state: AppState;
  selectedClub: string;
  onSelectClub: (club: string) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
  onOpenClubDossier: (club: string) => void;
  isMobile?: boolean;
}

const COMPETITION_ORDER: TrophyCompetitionId[] = ['heist', 'elite', 'sprunk', 'gellhorn'];

function getMultiTrophyTag(count: number): string | null {
  if (count === 2) return 'DOUBLE';
  if (count === 3) return 'TREBLE';
  if (count >= 4) return 'QUADRUPLE';
  return null;
}

export const TrophyCabinetView: React.FC<TrophyCabinetViewProps> = ({
  state,
  selectedClub,
  onSelectClub,
  onOpenSeasonSummary,
  onOpenClubDossier,
  isMobile = false,
}) => {
  const [viewMode, setViewMode] = useState<CabinetViewMode>('season');
  const [compFilter, setCompFilter] = useState<CompetitionFilter>('all');

  const rankings = useMemo(() => computeCoefficientRankings(state), [state]);

  const trophyCountByClub = useMemo(() => {
    const map: Record<string, number> = {};
    rankings.forEach((r) => {
      map[r.name] = r.ucl + r.premier + r.cup + r.champ;
    });
    return map;
  }, [rankings]);

  const decoratedClubs = useMemo(
    () =>
      rankings
        .map((r) => ({
          name: r.name,
          total: r.ucl + r.premier + r.cup + r.champ,
        }))
        .filter((c) => c.total > 0)
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    [rankings]
  );

  const sortedClubs = useMemo(() => {
    const set = new Set<string>(state.clubsData);
    rankings.forEach((r) => set.add(r.name));
    if (selectedClub) set.add(selectedClub);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.clubsData, rankings, selectedClub]);

  const activeClub = selectedClub || decoratedClubs[0]?.name || sortedClubs[0] || '';
  const activeClubIdx = activeClub ? sortedClubs.indexOf(activeClub) : -1;

  const handleStepClub = (delta: -1 | 1) => {
    if (sortedClubs.length === 0) return;
    if (activeClubIdx < 0) {
      onSelectClub(sortedClubs[0]);
      return;
    }
    const nextIdx = (activeClubIdx + delta + sortedClubs.length) % sortedClubs.length;
    onSelectClub(sortedClubs[nextIdx]);
  };

  const history = useMemo(() => {
    if (!activeClub) return null;
    return computeClubHistory(state, activeClub);
  }, [state, activeClub]);

  const activeMeta = activeClub ? getClubMeta(activeClub, state.clubMeta) : null;

  const filteredTrophies = useMemo(() => {
    if (!history) return [];
    const list =
      compFilter === 'all'
        ? history.trophies
        : history.trophies.filter((t) => t.competitionId === compFilter);
    return [...list].sort(
      (a, b) =>
        a.seasonIndex - b.seasonIndex ||
        COMPETITION_ORDER.indexOf(a.competitionId) - COMPETITION_ORDER.indexOf(b.competitionId)
    );
  }, [history, compFilter]);

  const trophiesBySeason = useMemo(() => {
    const map = new Map<number, { seasonIndex: number; szn: string; items: ClubTrophyItem[] }>();
    filteredTrophies.forEach((t) => {
      const existing = map.get(t.seasonIndex);
      if (existing) {
        existing.items.push(t);
      } else {
        map.set(t.seasonIndex, { seasonIndex: t.seasonIndex, szn: t.szn, items: [t] });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.seasonIndex - b.seasonIndex);
  }, [filteredTrophies]);

  const trophiesByCompetition = useMemo(() => {
    const comps = compFilter === 'all' ? COMPETITION_ORDER : [compFilter];
    return comps.map((compId) => ({
      compId,
      spec: TROPHY_SPECS[compId],
      items: filteredTrophies.filter((t) => t.competitionId === compId),
    }));
  }, [filteredTrophies, compFilter]);

  const renderTrophyPedestal = (item: ClubTrophyItem) => {
    const spec = TROPHY_SPECS[item.competitionId];
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onOpenSeasonSummary(item.seasonIndex)}
        title={`Open ${item.szn} Season Summary`}
        className="group relative flex flex-col items-center text-center px-2.5 pt-3 pb-2 rounded-[2px] transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2"
        style={{
          background:
            'radial-gradient(ellipse 75% 58% at 50% 18%, rgba(255, 255, 255, 0.08), transparent 72%)',
        }}
      >
        <div className="relative flex items-center justify-center mb-1.5">
          <TrophyArtwork
            competitionId={item.competitionId}
            seasonLabel={item.szn}
            size={isMobile ? 64 : 76}
            className="transition-transform duration-150 group-hover:scale-[1.04]"
          />
        </div>

        <div
          className="font-display text-[11px] tracking-[0.06em] uppercase leading-tight whitespace-nowrap"
          style={{ color: spec.accentColor }}
        >
          {spec.shortLabel}
        </div>

        <div
          className={`font-mono-tech text-[10px] mt-0.5 ${
            isMobile ? 'w-full' : 'max-w-[148px]'
          } truncate tabular-nums`}
          style={{ color: 'rgba(255, 255, 255, 0.85)' }}
          title={item.detail}
        >
          {item.detail}
        </div>

        <div
          className="mt-2 w-20 h-[2px] opacity-40 group-hover:opacity-90 transition-opacity"
          style={{
            background: `linear-gradient(90deg, transparent, ${spec.accentColor}, transparent)`,
          }}
        />
      </button>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Unified Club Selector + Clickable 5-Column Silverware Filter Ribbon */}
      <div className="sw-panel overflow-hidden">
        {activeMeta ? (
          <div
            className="h-[4px] w-full"
            style={{
              background: `linear-gradient(90deg, ${activeMeta.primaryColor} 0%, ${activeMeta.primaryColor} 70%, ${activeMeta.secondaryColor} 100%)`,
            }}
            aria-hidden="true"
          />
        ) : (
          <div className="f1-kerb-strip-thin" aria-hidden="true" />
        )}
        <div
          className={`f1-carbon-weave ${
            isMobile
              ? 'px-3 py-2.5 border-b flex flex-col gap-2.5'
              : 'px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-3'
          }`}
          style={{
            borderColor: 'var(--sw-border)',
          }}
        >
          <div
            className={
              isMobile
                ? 'flex flex-col gap-1.5 min-w-0'
                : 'flex items-center gap-3 min-w-0 flex-wrap'
            }
          >
            <div className={isMobile ? 'flex items-center gap-2 min-w-0' : 'contents'}>
              {activeClub && (
                <div className="inline-flex items-center gap-2 shrink-0">
                  <F1LiveryBar
                    clubName={activeClub}
                    clubMeta={state.clubMeta}
                    height={isMobile ? 28 : 34}
                  />
                  <ClubCrest
                    name={activeClub}
                    clubMeta={state.clubMeta}
                    size={isMobile ? 32 : 36}
                  />
                </div>
              )}

              <div className={isMobile ? 'flex items-center gap-1.5 flex-1 min-w-0' : 'flex items-center gap-1.5'}>
                <button
                  type="button"
                  onClick={() => handleStepClub(-1)}
                  disabled={sortedClubs.length <= 1}
                  aria-label="Previous constructor"
                  className="sw-btn p-1.5 shrink-0 disabled:opacity-35"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <select
                  id="cabinet-club-select"
                  aria-label="Select constructor trophy room"
                  value={activeClub}
                  onChange={(e) => onSelectClub(e.target.value)}
                  className={
                    isMobile
                      ? 'sw-input px-2.5 py-1.5 font-mono-tech text-xs font-bold flex-1 min-w-0 w-full'
                      : 'sw-input px-3 py-1.5 font-mono-tech text-xs font-bold min-w-[200px] sm:min-w-[235px]'
                  }
                >
                  {sortedClubs.length === 0 ? (
                    <option value="">-- No Constructors Logged Yet --</option>
                  ) : (
                    sortedClubs.map((club) => {
                      const count = trophyCountByClub[club] || 0;
                      return (
                        <option key={club} value={club}>
                          {club} {count > 0 ? `(${count})` : ''}
                        </option>
                      );
                    })
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => handleStepClub(1)}
                  disabled={sortedClubs.length <= 1}
                  aria-label="Next constructor"
                  className="sw-btn p-1.5 shrink-0 disabled:opacity-35"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {activeMeta && (
              <div
                className={
                  isMobile
                    ? 'flex items-center gap-1.5 text-[11px] font-mono-tech flex-wrap'
                    : 'hidden md:flex items-center gap-2 text-xs font-mono-tech'
                }
                style={{ color: 'var(--sw-muted)' }}
              >
                <span>{activeMeta.planet}</span>
                <span aria-hidden="true">·</span>
                <span>{getDistrictLabel(activeMeta.sector)}</span>
              </div>
            )}
          </div>

          <div
            className={
              isMobile
                ? 'flex items-center gap-2'
                : 'flex items-center gap-2 flex-wrap'
            }
          >
            {activeClub && (
              <button
                type="button"
                onClick={() => onOpenClubDossier(activeClub)}
                className="sw-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
              >
                Dossier
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}

            <div
              className={`${
                isMobile ? 'grid grid-cols-3 flex-1' : 'inline-flex items-center'
              } bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15`}
              role="group"
              aria-label="Cabinet display layout"
            >
              {(
                [
                  { id: 'season', label: isMobile ? 'Season' : 'By Season' },
                  { id: 'competition', label: isMobile ? 'Trophy' : 'By Trophy' },
                  { id: 'gallery', label: 'Gallery' },
                ] as const
              ).map((opt) => {
                const active = viewMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setViewMode(opt.id)}
                    className={`px-2 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 text-center ${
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
        </div>

        {/* Integrated 5-Column Clickable Filter Ribbon (replaces 5 cards + duplicate filter bar) */}
        {history && activeClub && (
          <div
            className={
              isMobile
                ? 'grid grid-cols-2 divide-y divide-x divide-[var(--sw-dim)]'
                : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--sw-dim)]'
            }
          >
            <button
              type="button"
              onClick={() => setCompFilter('all')}
              className={`${isMobile ? 'col-span-2 px-3 py-2' : 'px-3.5 py-2.5'} text-left flex flex-col justify-between transition-colors ${
                compFilter === 'all' ? 'bg-white/[0.10]' : 'hover:bg-white/[0.05]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                  All Silverware
                </span>
                <span className="font-mono-tech text-[11px] font-bold" style={{ color: 'var(--sw-promo)' }}>
                  {formatMoneyGained(history.ovr)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-0.5">
                <span className="font-mono-tech text-2xl font-bold tabular-nums text-white leading-tight">
                  {history.totalTrophies}
                </span>
                <WantedStars stars={getWantedStars(history.ovr)} maxStars={6} size="xs" />
              </div>
            </button>

            {(
              [
                { id: 'heist' as const, count: history.uWins, szns: history.uWinSzns },
                { id: 'elite' as const, count: history.pWins, szns: history.pWinSzns },
                { id: 'sprunk' as const, count: history.cWins, szns: history.cWinSzns },
                { id: 'gellhorn' as const, count: history.chWins, szns: history.chWinSzns },
              ] as const
            ).map((entry) => {
              const spec = TROPHY_SPECS[entry.id];
              const isActive = compFilter === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setCompFilter((prev) => (prev === entry.id ? 'all' : entry.id))}
                  className={`px-3 py-2 flex items-center gap-2.5 text-left transition-colors ${
                    isActive ? 'bg-white/[0.12]' : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <TrophyArtwork
                    competitionId={entry.id}
                    size={38}
                    dimmed={entry.count === 0}
                    className="shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-1.5">
                      <span
                        className="font-display text-xs uppercase tracking-wider truncate"
                        style={{ color: spec.accentColor }}
                      >
                        {spec.shortLabel}
                      </span>
                      <span
                        className="font-mono-tech text-xl font-bold tabular-nums leading-none shrink-0"
                        style={{ color: entry.count > 0 ? '#ffffff' : 'rgba(255,255,255,0.32)' }}
                      >
                        {entry.count}
                      </span>
                    </div>
                    <div
                      className="font-mono-tech text-[10px] truncate mt-1 tabular-nums"
                      style={{ color: 'var(--sw-muted)' }}
                      title={entry.szns.join(', ')}
                    >
                      {entry.szns.length > 0 ? entry.szns.join(', ') : 'None yet'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!history || !activeClub ? (
        <div className={`sw-panel ${isMobile ? 'p-6' : 'p-10'} text-center space-y-3`}>
          <div className="flex items-center justify-center flex-wrap gap-4 py-1">
            {COMPETITION_ORDER.map((id) => (
              <TrophyArtwork key={id} competitionId={id} size={isMobile ? 48 : 64} dimmed />
            ))}
          </div>
          <p className="font-display text-lg uppercase text-white">
            No Constructor Selected Yet
          </p>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--sw-muted)' }}>
            Log champions in FIA Formula One, FIA Formula Two, the FIA World Drivers&apos; Championship Trophy, or The 24 Hours of Le Mans to fill each constructor&apos;s trophy room.
          </p>
        </div>
      ) : history.totalTrophies === 0 ? (
        <div className={`sw-panel ${isMobile ? 'p-6' : 'p-8'} text-center space-y-3`}>
          <div className="flex items-center justify-center flex-wrap gap-4 py-1">
            {COMPETITION_ORDER.map((id) => (
              <div key={id} className="flex flex-col items-center gap-1">
                <TrophyArtwork competitionId={id} size={isMobile ? 48 : 62} dimmed />
                <span
                  className="font-display text-[10px] uppercase tracking-wider"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  {TROPHY_SPECS[id].shortLabel}
                </span>
              </div>
            ))}
          </div>
          <div className="border-t border-white/15 pt-3 max-w-lg mx-auto space-y-1">
            <p className="font-display text-base uppercase text-white">
              {activeClub}&apos;s Trophy Room Is Empty
            </p>
            <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
              No titles recorded for {activeClub} yet. Once they lift a championship or trophy title, every trophy appears here by season.
            </p>
          </div>
        </div>
      ) : filteredTrophies.length === 0 ? (
        <div className="sw-panel p-8 text-center space-y-2">
          <p className="font-display text-base uppercase text-white">
            No {TROPHY_SPECS[compFilter as TrophyCompetitionId]?.label} Titles Yet
          </p>
          <button
            type="button"
            onClick={() => setCompFilter('all')}
            className="sw-btn px-3 py-1.5 text-xs"
          >
            Show All {history.totalTrophies} Trophies
          </button>
        </div>
      ) : viewMode === 'season' ? (
        /* VIEW 1: SEASON-BY-SEASON SHELVES */
        <div className="space-y-3">
          {trophiesBySeason.map((group) => {
            const haulTag = getMultiTrophyTag(group.items.length);
            return (
              <section key={group.seasonIndex} className="sw-panel overflow-hidden">
                <div className="f1-checkered-strip" aria-hidden="true" />
                <div
                  className="f1-carbon-weave px-4 py-2 border-b border-white/12 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-baseline gap-2.5">
                    <h3 className="font-f1-speed text-base tracking-wider uppercase text-white">
                      Season {group.seasonIndex + 1}
                    </h3>
                    <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                      {group.szn} · {group.items.length}{' '}
                      {group.items.length === 1 ? 'Trophy' : 'Trophies'}
                    </span>
                    {haulTag && (
                      <>
                        <span style={{ color: 'var(--sw-muted)' }} aria-hidden="true">
                          ·
                        </span>
                        <span
                          className="font-display text-xs tracking-[0.08em] uppercase"
                          style={{ color: '#fbbf24' }}
                        >
                          {haulTag}
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenSeasonSummary(group.seasonIndex)}
                    className="font-mono-tech text-[11px] text-white/75 hover:text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                  >
                    Inspect {group.szn}
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div
                  className={isMobile ? 'px-3 pt-2.5 pb-3' : 'px-4 pt-2.5 pb-3.5'}
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(8,9,13,0.45) 100%)',
                  }}
                >
                  <div
                    className={
                      isMobile
                        ? 'grid grid-cols-2 gap-2'
                        : 'grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5'
                    }
                  >
                    {group.items.map(renderTrophyPedestal)}
                  </div>
                  <div className="mt-1.5 h-[2px] w-full bg-gradient-to-r from-white/5 via-white/30 to-white/5" />
                </div>
              </section>
            );
          })}
        </div>
      ) : viewMode === 'competition' ? (
        /* VIEW 2: COMPETITION SHELVES */
        <div className="space-y-3">
          {trophiesByCompetition.map(({ compId, spec, items }) => (
            <section key={compId} className="sw-panel overflow-hidden">
              <div className="f1-checkered-strip" aria-hidden="true" />
              <div
                className="f1-carbon-weave px-4 py-2 border-b border-white/12 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-baseline gap-2.5">
                  <h3
                    className="font-f1-speed text-base tracking-wider uppercase"
                    style={{ color: spec.accentColor }}
                  >
                    {spec.label}
                  </h3>
                  <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                    {spec.subtitle}
                  </span>
                </div>
                <span className="font-mono-tech text-[11px] font-bold tabular-nums text-white">
                  {items.length} {items.length === 1 ? 'Title' : 'Titles'}
                </span>
              </div>

              {items.length === 0 ? (
                <div className="px-4 py-4 flex items-center gap-3">
                  <TrophyArtwork competitionId={compId} size={44} dimmed />
                  <p className="font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
                    No {spec.label} titles won by {activeClub} yet.
                  </p>
                </div>
              ) : (
                <div
                  className={isMobile ? 'px-3 pt-2.5 pb-3' : 'px-4 pt-2.5 pb-3.5'}
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(8,9,13,0.45) 100%)',
                  }}
                >
                  <div
                    className={
                      isMobile
                        ? 'grid grid-cols-2 gap-2'
                        : 'grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5'
                    }
                  >
                    {items.map(renderTrophyPedestal)}
                  </div>
                  <div className="mt-1.5 h-[2px] w-full bg-gradient-to-r from-white/5 via-white/30 to-white/5" />
                </div>
              )}
            </section>
          ))}
        </div>
      ) : (
        /* VIEW 3: GRAND CHRONOLOGICAL GALLERY */
        <section className="sw-panel overflow-hidden">
          <div className="f1-checkered-strip" aria-hidden="true" />
          <div
            className="f1-carbon-weave px-4 py-2 border-b border-white/12 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="w-3.5 h-3.5 text-white/80 shrink-0" />
              <h3 className="font-f1-speed text-base tracking-wider uppercase text-white truncate">
                {isMobile ? `All Silverware (${filteredTrophies.length})` : `Complete Chronological Silverware (${filteredTrophies.length})`}
              </h3>
            </div>
            <span className="font-mono-tech text-[11px] tabular-nums shrink-0" style={{ color: 'var(--sw-muted)' }}>
              {filteredTrophies[0]?.szn} – {filteredTrophies[filteredTrophies.length - 1]?.szn}
            </span>
          </div>
          <div
            className={isMobile ? 'px-3 pt-3 pb-3.5' : 'px-4 pt-3 pb-4'}
            style={{
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(8,9,13,0.50) 100%)',
            }}
          >
            <div
              className={
                isMobile
                  ? 'grid grid-cols-2 gap-x-2 gap-y-3'
                  : 'grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-x-2.5 gap-y-4'
              }
            >
              {filteredTrophies.map(renderTrophyPedestal)}
            </div>
            <div className="mt-2 h-[2px] w-full bg-gradient-to-r from-white/5 via-white/30 to-white/5" />
          </div>
        </section>
      )}
    </div>
  );
};
