import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import type { AppState } from '../types';
import {
  computeClubHistory,
  formatMoneyGained,
  formatOrdinal,
  getWantedStars,
} from '../utils/analytics';
import { getClubMeta, getDistrictLabel } from '../utils/clubIdentity';
import { ClubCrest } from './ClubCrest';
import { F1LiveryBar, WantedStars } from './StarWarsHud';
import { TROPHY_SPECS, TrophyArtwork } from './TrophyArtwork';

interface ClubDossierViewProps {
  state: AppState;
  selectedClub: string;
  onSelectClub: (club: string) => void;
  onOpenTrophyCabinet: (club: string) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
  isMobile?: boolean;
}

type CupTab = 'heist' | 'sprunk';
type TimelineFilter = 'all' | 'trophies' | 'league' | 'cups';

export const ClubDossierView: React.FC<ClubDossierViewProps> = ({
  state,
  selectedClub,
  onSelectClub,
  onOpenTrophyCabinet,
  onOpenSeasonSummary,
  isMobile = false,
}) => {
  const [cupTab, setCupTab] = useState<CupTab>('heist');
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');

  const sortedClubs = useMemo(() => {
    const set = new Set<string>(state.clubsData);
    if (selectedClub) set.add(selectedClub);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.clubsData, selectedClub]);

  const currentClubIdx = selectedClub ? sortedClubs.indexOf(selectedClub) : -1;

  const handleStepClub = (delta: -1 | 1) => {
    if (sortedClubs.length === 0) return;
    if (currentClubIdx < 0) {
      onSelectClub(sortedClubs[0]);
      return;
    }
    const nextIdx = (currentClubIdx + delta + sortedClubs.length) % sortedClubs.length;
    onSelectClub(sortedClubs[nextIdx]);
  };

  const history = useMemo(() => {
    if (!selectedClub) return null;
    return computeClubHistory(state, selectedClub);
  }, [state, selectedClub]);

  const selectedMeta = selectedClub ? getClubMeta(selectedClub, state.clubMeta) : null;

  const filteredTimeline = useMemo(() => {
    if (!history) return [];
    if (timelineFilter === 'all') return history.timeline;
    if (timelineFilter === 'trophies') return history.timeline.filter((ev) => ev.isTrophy);
    if (timelineFilter === 'league') {
      return history.timeline.filter((ev) => {
        const comp = ev.competition.toLowerCase();
        return (
          comp.includes('formula one') ||
          comp.includes('formula two') ||
          comp.includes('drop zone') ||
          comp.includes('elite') ||
          comp.includes('gellhorn') ||
          comp.includes('division')
        );
      });
    }
    return history.timeline.filter((ev) => {
      const comp = ev.competition.toLowerCase();
      return (
        comp.includes('drivers') ||
        comp.includes('le mans') ||
        comp.includes('wdc') ||
        comp.includes('heist') ||
        comp.includes('sprunk') ||
        comp.includes('trophy') ||
        comp.includes('cup')
      );
    });
  }, [history, timelineFilter]);

  const activeCup =
    history && cupTab === 'heist'
      ? { summary: history.heistCampaigns, showGrouped: true, shortLabel: 'WDC Trophy' }
      : history
        ? { summary: history.sprunkCampaigns, showGrouped: false, shortLabel: '24h Le Mans' }
        : null;

  const stageColor = (stage: string) => {
    if (stage === 'W') return '#fbbf24';
    if (stage === 'F') return 'var(--sw-holo)';
    if (stage === 'SF') return 'var(--sw-promo)';
    if (stage === 'GRP') return 'var(--sw-danger)';
    return 'var(--sw-bright)';
  };

  const winRate =
    history && history.totalMP > 0
      ? Math.round((history.totalW / history.totalMP) * 100)
      : null;

  const formatSzns = (arr: string[]) => (arr.length > 0 ? arr.join(', ') : '—');

  return (
    <div className="space-y-3.5">
      {/* Unified Club Header & Key Metrics Strip */}
      <div className="sw-panel overflow-hidden">
        {selectedMeta ? (
          <div
            aria-hidden="true"
            className="h-[4px] w-full"
            style={{
              background: `linear-gradient(90deg, ${selectedMeta.primaryColor} 0%, ${selectedMeta.primaryColor} 65%, ${selectedMeta.secondaryColor} 100%)`,
            }}
          />
        ) : (
          <div aria-hidden="true" className="f1-kerb-strip-thin w-full" />
        )}
        {/* Top Selector & Identity Bar */}
        <div
          className={
            isMobile
              ? 'f1-carbon-weave px-3 py-2.5 flex flex-col gap-2.5 border-b'
              : 'f1-carbon-weave px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b'
          }
          style={{
            borderColor: 'var(--sw-border)',
          }}
        >
          <div
            className={
              isMobile
                ? 'flex flex-col gap-2 min-w-0'
                : 'flex items-center gap-3 min-w-0 flex-wrap'
            }
          >
            <div className={isMobile ? 'flex items-center gap-2 min-w-0' : 'contents'}>
              {selectedClub && (
                <div className="inline-flex items-center gap-2 shrink-0">
                  <F1LiveryBar clubName={selectedClub} clubMeta={state.clubMeta} height={32} />
                  <ClubCrest
                    name={selectedClub}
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
                  id="dossier-club-select"
                  aria-label="Select constructor dossier"
                  value={selectedClub}
                  onChange={(e) => onSelectClub(e.target.value)}
                  className={
                    isMobile
                      ? 'sw-input px-2.5 py-1.5 font-mono-tech text-xs font-bold flex-1 min-w-0 w-full'
                      : 'sw-input px-3 py-1.5 font-mono-tech text-xs font-bold min-w-[210px] sm:min-w-[240px]'
                  }
                >
                  <option value="">-- Select a Constructor --</option>
                  {sortedClubs.map((club) => (
                    <option key={club} value={club}>
                      {club}
                    </option>
                  ))}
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

            {selectedMeta && (
              <div
                className="flex items-center gap-1.5 text-[11px] font-mono-tech flex-wrap"
                style={{ color: 'var(--sw-muted)' }}
              >
                <span
                  className="w-2.5 h-2.5 rounded-[1px] inline-block shrink-0"
                  style={{ backgroundColor: selectedMeta.primaryColor }}
                />
                <span
                  className="w-2.5 h-2.5 rounded-[1px] inline-block shrink-0"
                  style={{ backgroundColor: selectedMeta.secondaryColor }}
                />
                <span className="text-white/90">{selectedMeta.planet}</span>
                <span aria-hidden="true">·</span>
                <span>{getDistrictLabel(selectedMeta.sector)}</span>
              </div>
            )}
          </div>

          {selectedClub && history && (
            <button
              type="button"
              onClick={() => onOpenTrophyCabinet(selectedClub)}
              className={`sw-btn inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap shrink-0 ${
                isMobile ? 'w-full' : ''
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              Trophy Room ({history.totalTrophies})
            </button>
          )}
        </div>

        {/* Integrated 6-Column Key Metrics Ribbon (replaces 15 oversized stat cards) */}
        {history && (
          <div
            className={
              isMobile
                ? 'grid grid-cols-2 divide-y divide-x divide-[var(--sw-dim)]'
                : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[var(--sw-dim)]'
            }
          >
            {/* 1. Constructor Valuation & FIA Prestige */}
            <div className="px-3.5 py-2.5 flex flex-col justify-between">
              <div className="text-[11px] font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
                Constructor Valuation
              </div>
              <div className="sw-cash text-2xl leading-tight mt-0.5">
                {formatMoneyGained(history.ovr)}
              </div>
              <div className="mt-1">
                <WantedStars stars={getWantedStars(history.ovr)} size="sm" />
              </div>
            </div>

            {/* 2. Silverware */}
            <div className="px-3.5 py-2.5 flex flex-col justify-between">
              <div className="text-[11px] font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
                Total Trophies
              </div>
              <div className="font-mono-tech text-2xl font-bold leading-tight mt-0.5 tabular-nums text-white">
                {history.totalTrophies}
              </div>
              <div className="text-[11px] font-mono-tech mt-1 tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                {history.runnerUpsTotal} runner-up{history.runnerUpsTotal === 1 ? '' : 's'}
              </div>
            </div>

            {/* 3. All-Time Championship Record */}
            <div className="px-3.5 py-2.5 flex flex-col justify-between">
              <div className="text-[11px] font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
                Championship Record
              </div>
              <div className="font-mono-tech text-lg font-bold leading-tight mt-1 tabular-nums text-white">
                {history.totalW}-{history.totalD}-{history.totalL}
              </div>
              <div className="text-[11px] font-mono-tech mt-1 tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                {history.totalMP} MP{winRate !== null ? ` · ${winRate}% W` : ''}
              </div>
            </div>

            {/* 4. F1 Standing */}
            <div className="px-3.5 py-2.5 flex flex-col justify-between">
              <div className="text-[11px] font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
                F1 Standing
              </div>
              <div className="font-mono-tech text-xl font-bold leading-tight mt-0.5 tabular-nums text-white">
                {history.bestPrem === Infinity ? '—' : formatOrdinal(history.bestPrem)}
                {history.bestPremSzn && (
                  <span className="text-xs font-normal ml-1.5" style={{ color: 'var(--sw-muted)' }}>
                    {history.bestPremSzn}
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono-tech mt-1 tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                {history.avgPremPos !== null ? `Avg #${history.avgPremPos.toFixed(1)}` : 'No F1'}
                {' · '}
                {history.premSeasons} F1 / {history.champSeasons} F2
              </div>
            </div>

            {/* 5. Peak Season & Cumulative GD */}
            <div className="px-3.5 py-2.5 flex flex-col justify-between">
              <div className="text-[11px] font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
                Peak Pts · GD
              </div>
              <div className="font-mono-tech text-xl font-bold leading-tight mt-0.5 tabular-nums text-white">
                {history.highPts === -Infinity ? '—' : `${history.highPts} pts`}
                {history.highPtsSzn && (
                  <span className="text-xs font-normal ml-1.5" style={{ color: 'var(--sw-muted)' }}>
                    {history.highPtsSzn}
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono-tech mt-1 tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                GD{' '}
                <span className="text-white/90">
                  {history.hasGdData
                    ? history.totalGd > 0
                      ? `+${history.totalGd}`
                      : String(history.totalGd)
                    : '—'}
                </span>
                {' · '}
                {history.fullTableCount} tables
              </div>
            </div>

            {/* 6. Promotions & Drops */}
            <div className="px-3.5 py-2.5 flex flex-col justify-between">
              <div className="text-[11px] font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
                Promotions / Drops
              </div>
              <div className="font-mono-tech text-xl font-bold leading-tight mt-0.5 tabular-nums flex items-baseline gap-2">
                <span style={{ color: 'var(--sw-promo)' }}>{history.promotions}↑</span>
                <span className="text-xs font-normal" style={{ color: 'var(--sw-muted)' }}>
                  /
                </span>
                <span style={{ color: 'var(--sw-danger)' }}>{history.rels}↓</span>
              </div>
              <div className="text-[11px] font-mono-tech mt-1 truncate tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                {history.bestChamp !== Infinity
                  ? `Best F2: ${formatOrdinal(history.bestChamp)}${history.bestChampOf > 0 ? `/${history.bestChampOf}` : ''}`
                  : 'Championship history'}
              </div>
            </div>
          </div>
        )}
      </div>

      {!history ? (
        <div className="sw-panel p-10 text-center">
          <p
            className="font-display text-lg uppercase mb-1.5 sw-text-glow"
            style={{ color: 'var(--sw-bright)' }}
          >
            Select a Constructor to Inspect Its FIA Archive
          </p>
          <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            View Constructor Valuation, trophy honours, championship record, cup runs, and full season chronology.
          </p>
        </div>
      ) : (
        <>
          {/* Compact Honours Breakdown & Trophy Shelf */}
          <div className="sw-panel overflow-hidden">
            {history.totalTrophies > 0 && (
              <div aria-hidden="true" className="f1-checkered-strip w-full" />
            )}
            <div
              className="f1-carbon-weave px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2"
              style={{
                borderColor: 'var(--sw-border)',
              }}
            >
              <h3 className="font-f1-speed text-sm tracking-wider uppercase text-white">
                Honours &amp; Silverware
              </h3>
              <button
                type="button"
                onClick={() => onOpenTrophyCabinet(selectedClub)}
                className="font-mono-tech text-[11px] text-white/80 hover:text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
              >
                Open Full Cabinet
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 4-Column Competition Honours Strip */}
            <div
              className={
                isMobile
                  ? 'grid grid-cols-2 divide-y divide-x divide-[var(--sw-dim)] border-b border-[var(--sw-dim)]'
                  : 'grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--sw-dim)] border-b border-[var(--sw-dim)]'
              }
            >
              {[
                { label: "FIA WDC Trophy", count: history.uWins, szns: history.uWinSzns, accent: '#f5c542' },
                { label: 'FIA Formula One', count: history.pWins, szns: history.pWinSzns, accent: '#ffffff' },
                { label: '24 Hours of Le Mans', count: history.cWins, szns: history.cWinSzns, accent: 'var(--sw-promo)' },
                { label: 'FIA Formula Two', count: history.chWins, szns: history.chWinSzns, accent: 'var(--sw-holo)' },
              ].map((item) => (
                <div key={item.label} className="px-3.5 py-2 flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono-tech truncate" style={{ color: 'var(--sw-muted)' }}>
                      {item.label}
                    </div>
                    <div
                      className="text-[11px] font-mono-tech truncate mt-0.5 tabular-nums"
                      style={{ color: item.count > 0 ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.32)' }}
                      title={formatSzns(item.szns)}
                    >
                      {formatSzns(item.szns)}
                    </div>
                  </div>
                  <span
                    className="font-mono-tech text-lg font-bold tabular-nums shrink-0"
                    style={{ color: item.count > 0 ? item.accent : 'rgba(255,255,255,0.28)' }}
                  >
                    {item.count}
                  </span>
                </div>
              ))}
            </div>

            {/* Compact Illuminated Trophy Shelf */}
            {history.trophies.length > 0 && (
              <div
                className={isMobile ? 'px-3 pt-2.5 pb-3' : 'px-4 pt-2.5 pb-3'}
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0.025) 0%, rgba(8,9,13,0.44) 100%)',
                }}
              >
                <div
                  className={
                    isMobile
                      ? 'grid grid-cols-3 gap-2 pb-1.5'
                      : 'flex items-end gap-3 overflow-x-auto pb-1.5'
                  }
                >
                  {history.trophies.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenSeasonSummary(t.seasonIndex)}
                      title={`${t.szn} ${t.competitionName} — ${t.detail}`}
                      className="flex flex-col items-center shrink-0 px-2 pt-1 pb-0.5 rounded-[2px] hover:bg-white/[0.07] transition-colors"
                    >
                      <TrophyArtwork
                        competitionId={t.competitionId}
                        seasonLabel={t.szn}
                        size={isMobile ? 44 : 50}
                      />
                      <span
                        className="font-display text-[10px] uppercase tracking-wider mt-0.5 whitespace-nowrap"
                        style={{ color: TROPHY_SPECS[t.competitionId].accentColor }}
                      >
                        {t.shortName}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="h-[1px] w-full bg-gradient-to-r from-white/5 via-white/30 to-white/5" />
              </div>
            )}
          </div>

          {/* 2-Column Analytical Deck: Cup Campaigns (Left) + Chronology (Right) */}
          <div
            className={
              isMobile
                ? 'grid grid-cols-1 gap-3.5 items-stretch'
                : 'grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch'
            }
          >
            {/* Left: Unified Tabbed Cup Campaigns Panel */}
            {activeCup && (
              <div
                className={`${
                  isMobile ? '' : 'lg:col-span-6'
                } sw-panel overflow-hidden flex flex-col`}
              >
                <div
                  className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2"
                  style={{
                    backgroundColor: 'var(--sw-surface-elevated)',
                    borderColor: 'var(--sw-border)',
                  }}
                >
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'heist', label: 'WDC Trophy', count: history.heistCampaigns.appearances },
                        { id: 'sprunk', label: '24h Le Mans', count: history.sprunkCampaigns.appearances },
                      ] as const
                    ).map((tab) => {
                      const active = cupTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setCupTab(tab.id)}
                          className="px-2.5 py-1 rounded-[2px] font-display text-xs uppercase tracking-wider transition-colors whitespace-nowrap shrink-0"
                          style={
                            active
                              ? { backgroundColor: '#ffffff', color: 'var(--sw-on-primary)' }
                              : { color: 'var(--sw-muted)' }
                          }
                        >
                          {tab.label} ({tab.count})
                        </button>
                      );
                    })}
                  </div>

                  <span className="font-mono-tech text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                    Best: <strong className="text-white">{activeCup.summary.bestStageLabel}</strong>
                  </span>
                </div>

                {/* Compact Stage Breakdown Strip */}
                <div
                  className={`grid ${
                    activeCup.showGrouped ? 'grid-cols-7' : 'grid-cols-6'
                  } border-b border-[var(--sw-dim)] font-mono-tech tabular-nums text-center`}
                  style={{ backgroundColor: 'rgba(10, 12, 18, 0.45)' }}
                >
                  {[
                    { label: 'WIN', val: activeCup.summary.wins, color: '#fbbf24' },
                    { label: 'FIN', val: activeCup.summary.finals, color: 'var(--sw-holo)' },
                    { label: 'SF', val: activeCup.summary.semis, color: 'var(--sw-promo)' },
                    { label: 'QF', val: activeCup.summary.quarters, color: '#ffffff' },
                    { label: 'R16', val: activeCup.summary.r16, color: 'var(--sw-muted)' },
                    { label: 'R32', val: activeCup.summary.r32, color: 'var(--sw-muted)' },
                    ...(activeCup.showGrouped
                      ? [{ label: 'GRP', val: activeCup.summary.grouped, color: 'var(--sw-danger)' }]
                      : []),
                  ].map((cell) => (
                    <div
                      key={cell.label}
                      className={`${isMobile ? 'py-1.5 px-0.5' : 'py-1.5 px-1'} border-r border-[var(--sw-dim)] last:border-r-0`}
                    >
                      <div
                        className={isMobile ? 'text-[9px]' : 'text-[10px]'}
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        {cell.label}
                      </div>
                      <div
                        className={`${isMobile ? 'text-xs' : 'text-sm'} font-bold leading-tight`}
                        style={{ color: cell.val > 0 ? cell.color : 'rgba(255,255,255,0.26)' }}
                      >
                        {cell.val}
                      </div>
                    </div>
                  ))}
                </div>

                {activeCup.summary.entries.length === 0 ? (
                  <div
                    className="flex-1 flex items-center justify-center text-xs font-mono-tech py-8 px-4 text-center"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    No {activeCup.shortLabel} runs logged for {selectedClub} yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--sw-dim)] max-h-[300px] overflow-y-auto font-mono-tech text-xs">
                    {[...activeCup.summary.entries].reverse().map((entry) => (
                      <div
                        key={`${entry.competition}-${entry.seasonIndex}`}
                        className={`${isMobile ? 'px-3 py-2' : 'px-3.5 py-2'} hover:bg-[var(--sw-surface-hover)] transition-colors space-y-0.5`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenSeasonSummary(entry.seasonIndex)}
                              className="font-bold w-9 text-left shrink-0 text-white hover:underline tabular-nums"
                            >
                              {entry.szn}
                            </button>
                            <span
                              className="font-bold uppercase text-[11px] whitespace-nowrap"
                              style={{ color: stageColor(entry.stage) }}
                            >
                              {entry.stageLabel}
                            </span>
                          </div>
                          {entry.groupSummary && entry.stage !== 'GRP' && (
                            <span
                              className="text-[10px] shrink-0 tabular-nums text-right"
                              style={{ color: 'var(--sw-muted)' }}
                            >
                              {entry.groupSummary}
                            </span>
                          )}
                        </div>
                        {entry.detail && (
                          <div
                            className={`${isMobile ? 'pl-0' : 'pl-11'} text-[11px] leading-snug break-words`}
                            style={{ color: 'rgba(255, 255, 255, 0.80)' }}
                          >
                            {entry.detail}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Right: Filterable Chronological Log */}
            <div
              className={`${
                isMobile ? '' : 'lg:col-span-6'
              } sw-panel overflow-hidden flex flex-col`}
            >
              <div
                className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--sw-surface-elevated)',
                  borderColor: 'var(--sw-border)',
                }}
              >
                <h3 className="font-display text-sm tracking-wider uppercase text-white">
                  Chronology ({filteredTimeline.length})
                </h3>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'trophies', label: 'Trophies' },
                      { id: 'league', label: 'Series' },
                      { id: 'cups', label: 'Cups' },
                    ] as const
                  ).map((f) => {
                    const active = timelineFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTimelineFilter(f.id)}
                        className="px-2 py-0.5 rounded-[2px] font-mono-tech text-[11px] transition-colors whitespace-nowrap shrink-0"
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
              </div>

              {filteredTimeline.length === 0 ? (
                <div
                  className="flex-1 flex items-center justify-center text-xs font-mono-tech py-8 px-4 text-center"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  No matching events logged for {selectedClub}.
                </div>
              ) : (
                <div className="divide-y divide-[var(--sw-dim)] max-h-[344px] overflow-y-auto font-mono-tech text-xs">
                  {filteredTimeline.map((ev, i) => (
                    <div
                      key={`${ev.szn}-${ev.competition}-${i}`}
                      className="px-3.5 py-2 hover:bg-[var(--sw-surface-hover)] transition-colors space-y-0.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onOpenSeasonSummary(ev.seasonIndex)}
                            className="font-bold w-9 text-left shrink-0 text-white hover:underline tabular-nums"
                          >
                            {ev.szn}
                          </button>
                          <span
                            className="text-[11px] uppercase"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            {ev.competition}
                          </span>
                        </div>
                        <span
                          className="inline-flex items-center gap-1 font-bold uppercase text-[11px] shrink-0 whitespace-nowrap"
                          style={{ color: ev.isTrophy ? '#fbbf24' : '#ffffff' }}
                        >
                          {ev.isTrophy && <Trophy className="w-3 h-3 shrink-0" />}
                          {ev.result}
                        </span>
                      </div>
                      {ev.detail && (
                        <div
                          className={`${isMobile ? 'pl-0' : 'pl-11'} text-[11px] leading-snug tabular-nums break-words`}
                          style={{ color: 'rgba(255, 255, 255, 0.78)' }}
                        >
                          {ev.detail}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
