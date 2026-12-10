import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dices,
  Eraser,
  FastForward,
  ImageDown,
  Play,
  RotateCcw,
  Trophy,
  X,
} from 'lucide-react';
import type { ClubMeta, KnockoutFormat, KnockoutLegsMode, StarWarsTheme } from '../types';
import {
  KNOCKOUT_FORMAT_OPTIONS,
  buildBracketLayout,
  createInitialBracketData,
  type BracketColumnSpec,
  type BracketMatchSpec,
  type BracketTeamSlot,
} from '../utils/brackets';
import {
  clearBracketScoresPreserveTeams,
  computeResolvedSeeds,
  findNextPendingStage,
  getAllMatches,
  getMatchOutcome,
  getSeededWinProbability,
  simulateBracketStage,
  simulateSingleBracketMatch,
} from '../utils/knockoutSim';
import {
  compareKnockoutScores,
  formatBracketScoreDisplay,
  parseScoreToken,
} from '../utils/matchScore';
import { exportKnockoutBracketPng } from '../utils/imageExport';
import { playBroadcastCue, playHoloClick } from '../utils/starWarsAudio';
import { HoloStagePedestal } from './StarWarsHud';
import { ClubCrest } from './ClubCrest';

const PLACEHOLDER_CLUB_REGEX =
  /^(TBD|SEED\s*\d+|UNSEEDED\s*[A-Z0-9]+|TEAM\s*[A-Z0-9]+|CLUB\s*\d+|(R\d+|QF|SF|PF|M|G|L|W)\s*\d*.*(WINNER|LOSER)|WINNER\s+.*|LOSER\s+.*)$/i;

function isPopulatedClubSlot(
  value: string,
  defaultName: string,
  clubMeta?: Record<string, ClubMeta>
): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed === '—' || trimmed === '-') return false;
  const upper = trimmed.toUpperCase();
  if (clubMeta && clubMeta[upper]) return true;
  if (defaultName && upper === defaultName.trim().toUpperCase()) return false;
  if (PLACEHOLDER_CLUB_REGEX.test(upper)) return false;
  return true;
}

interface KnockoutBracketViewProps {
  format: KnockoutFormat;
  legsMode: KnockoutLegsMode;
  knockoutData: string[];
  clubMeta?: Record<string, ClubMeta>;
  theme: StarWarsTheme;
  soundEnabled?: boolean;
  onChangeFormat: (format: KnockoutFormat) => void;
  onChangeLegsMode: (mode: KnockoutLegsMode) => void;
  onUpdateData: (nextData: string[]) => void;
}

export const KnockoutBracketView: React.FC<KnockoutBracketViewProps> = ({
  format,
  legsMode,
  knockoutData,
  clubMeta,
  theme,
  soundEnabled = false,
  onChangeFormat,
  onChangeLegsMode,
  onUpdateData,
}) => {
  const [openPenMatches, setOpenPenMatches] = useState<Record<string, boolean>>({});
  const [isSimmingAll, setIsSimmingAll] = useState(false);
  const [dismissedChampionKey, setDismissedChampionKey] = useState<string | null>(null);
  const simTimerRef = useRef<number | null>(null);

  const layout = useMemo(() => buildBracketLayout(format, legsMode), [format, legsMode]);

  const effectiveData = useMemo(() => {
    const defaults = createInitialBracketData(format, legsMode);
    return defaults.map((defVal, idx) =>
      knockoutData[idx] !== undefined ? knockoutData[idx] : defVal
    );
  }, [format, legsMode, knockoutData]);

  const resolvedSeeds = useMemo(
    () => computeResolvedSeeds(layout, effectiveData),
    [layout, effectiveData]
  );

  const nextPendingStage = useMemo(
    () => findNextPendingStage(layout, effectiveData),
    [layout, effectiveData]
  );

  // Stop any running tournament sim animation on unmount or format/legs change
  useEffect(() => {
    return () => {
      if (simTimerRef.current !== null) {
        window.clearTimeout(simTimerRef.current);
        simTimerRef.current = null;
      }
    };
  }, [format, legsMode]);

  const cancelSimAnimation = () => {
    if (simTimerRef.current !== null) {
      window.clearTimeout(simTimerRef.current);
      simTimerRef.current = null;
    }
    setIsSimmingAll(false);
  };

  // Detect crowned champion from the Grand Final match
  const championInfo = useMemo(() => {
    const finalMatch = getAllMatches(layout).find((m) => m.isFinal);
    if (!finalMatch) return null;
    const outcome = getMatchOutcome(finalMatch, effectiveData);
    if (outcome === 0) return null;
    const winSlotIdx = outcome > 0 ? 0 : 1;
    const loseSlotIdx = outcome > 0 ? 1 : 0;
    const winSlot = finalMatch.teams[winSlotIdx];
    const loseSlot = finalMatch.teams[loseSlotIdx];
    const name = (effectiveData[winSlot.nameIdx] || winSlot.defaultName).trim();
    const runner = (effectiveData[loseSlot.nameIdx] || loseSlot.defaultName).trim();
    const winScoreRaw =
      winSlot.scoreIdx !== undefined ? effectiveData[winSlot.scoreIdx] : '0';
    const loseScoreRaw =
      loseSlot.scoreIdx !== undefined ? effectiveData[loseSlot.scoreIdx] : '0';
    const winPen = effectiveData[winSlot.penIdx] ?? '';
    const losePen = effectiveData[loseSlot.penIdx] ?? '';
    const scoreSummary = `${formatBracketScoreDisplay(winScoreRaw, winPen)} – ${formatBracketScoreDisplay(loseScoreRaw, losePen)}`;
    const seed = resolvedSeeds.get(winSlot.nameIdx);
    return { name, runner, scoreSummary, seed };
  }, [layout, effectiveData, resolvedSeeds]);

  const updateCell = (cellIdx: number, val: string, slot?: BracketTeamSlot) => {
    cancelSimAnimation();
    const next = [...effectiveData];
    next[cellIdx] = val;
    if (
      slot &&
      slot.leg1Idx !== undefined &&
      slot.leg2Idx !== undefined &&
      slot.aggIdx !== undefined
    ) {
      const l1 = parseInt(next[slot.leg1Idx], 10) || 0;
      const l2 = parseInt(next[slot.leg2Idx], 10) || 0;
      next[slot.aggIdx] = String(l1 + l2);
    }
    onUpdateData(next);
  };

  const handleSimSingleMatch = (match: BracketMatchSpec) => {
    cancelSimAnimation();
    const { nextData } = simulateSingleBracketMatch(layout, match, effectiveData);
    onUpdateData(nextData);
    playBroadcastCue(match.isFinal ? 'complete' : 'lock', theme, soundEnabled);
  };

  const handleSimNextRound = () => {
    cancelSimAnimation();
    if (nextPendingStage === null) return;
    const nextData = simulateBracketStage(layout, nextPendingStage, effectiveData);
    onUpdateData(nextData);
    const remaining = findNextPendingStage(layout, nextData);
    playBroadcastCue(remaining === null ? 'complete' : 'lock', theme, soundEnabled);
  };

  const handleSimTournament = () => {
    cancelSimAnimation();
    // If already complete, clear scores (preserving teams) and run a fresh sim!
    let working =
      nextPendingStage === null
        ? clearBracketScoresPreserveTeams(layout, effectiveData)
        : [...effectiveData];

    if (nextPendingStage === null) {
      setOpenPenMatches({});
      onUpdateData(working);
    }

    setIsSimmingAll(true);

    const stepNext = () => {
      const stage = findNextPendingStage(layout, working);
      if (stage === null) {
        setIsSimmingAll(false);
        simTimerRef.current = null;
        return;
      }
      working = simulateBracketStage(layout, stage, working);
      onUpdateData(working);
      const upcoming = findNextPendingStage(layout, working);
      if (upcoming === null) {
        playBroadcastCue('complete', theme, soundEnabled);
        setIsSimmingAll(false);
        simTimerRef.current = null;
      } else {
        playBroadcastCue('lock', theme, soundEnabled);
        simTimerRef.current = window.setTimeout(stepNext, 260);
      }
    };

    simTimerRef.current = window.setTimeout(stepNext, nextPendingStage === null ? 120 : 20);
  };

  const handleClearScores = () => {
    cancelSimAnimation();
    setOpenPenMatches({});
    playHoloClick(theme, soundEnabled);
    onUpdateData(clearBracketScoresPreserveTeams(layout, effectiveData));
  };

  const handleResetAllSlots = () => {
    cancelSimAnimation();
    setOpenPenMatches({});
    playHoloClick(theme, soundEnabled);
    onUpdateData(createInitialBracketData(format, legsMode));
  };

  const getTeamScoreRaw = (slot: BracketTeamSlot): string => {
    if (slot.aggIdx !== undefined) {
      return effectiveData[slot.aggIdx] ?? '0';
    }
    if (slot.scoreIdx !== undefined) {
      return effectiveData[slot.scoreIdx] ?? '0';
    }
    return '0';
  };

  const renderMatchCard = (match: BracketMatchSpec, isRightSide = false) => {
    const rawA = getTeamScoreRaw(match.teams[0]);
    const rawB = getTeamScoreRaw(match.teams[1]);
    const penA = effectiveData[match.teams[0].penIdx] ?? '';
    const penB = effectiveData[match.teams[1].penIdx] ?? '';

    const goalsA = parseScoreToken(rawA).goals ?? 0;
    const goalsB = parseScoreToken(rawB).goals ?? 0;
    const isTiedOnGoals = goalsA === goalsB;
    const hasPenValues = Boolean(penA.trim() || penB.trim());
    const showPenInputs =
      hasPenValues ||
      Boolean(openPenMatches[match.id]) ||
      (isTiedOnGoals && goalsA > 0);

    const winnerCmp = compareKnockoutScores(rawA, rawB, penA, penB);

    const seedA = resolvedSeeds.get(match.teams[0].nameIdx);
    const seedB = resolvedSeeds.get(match.teams[1].nameIdx);
    const probA = Math.round(getSeededWinProbability(seedA, seedB) * 100);
    const probB = 100 - probA;
    const hasSeedEdge = seedA !== undefined && seedB !== undefined && seedA !== seedB;

    const slotName0 = effectiveData[match.teams[0].nameIdx] ?? match.teams[0].defaultName;
    const slotName1 = effectiveData[match.teams[1].nameIdx] ?? match.teams[1].defaultName;
    const matchHasCrest =
      isPopulatedClubSlot(slotName0, match.teams[0].defaultName, clubMeta) ||
      isPopulatedClubSlot(slotName1, match.teams[1].defaultName, clubMeta);

    return (
      <div
        key={match.id}
        className="sw-panel-elevated overflow-hidden my-2"
        style={
          match.isFinal
            ? {
                borderColor: 'var(--sw-primary)',
                boxShadow: '0 0 18px var(--sw-glow-soft)',
              }
            : undefined
        }
      >
        {match.teams.map((slot, tIdx) => {
          const isLeader = winnerCmp !== 0 && (tIdx === 0 ? winnerCmp > 0 : winnerCmp < 0);
          const isTwoLeg =
            slot.leg1Idx !== undefined &&
            slot.leg2Idx !== undefined &&
            slot.aggIdx !== undefined;
          const slotSeed = tIdx === 0 ? seedA : seedB;
          const slotName = effectiveData[slot.nameIdx] ?? slot.defaultName;
          const showCrest = isPopulatedClubSlot(slotName, slot.defaultName, clubMeta);

          return (
            <div
              key={slot.nameIdx}
              className={`flex items-center justify-between gap-1.5 px-2.5 py-2 border-b border-[var(--sw-dim)] ${
                isRightSide ? 'flex-row-reverse' : ''
              }`}
              style={isLeader ? { backgroundColor: 'var(--sw-glow-soft)' } : undefined}
            >
              <div
                className={`flex items-center gap-1.5 flex-1 min-w-0 ${
                  isRightSide ? 'flex-row-reverse' : ''
                }`}
              >
                {slotSeed !== undefined && (
                  <span
                    className="font-mono-tech text-[10px] font-bold shrink-0 px-1 py-0.5 rounded bg-[var(--sw-bg)] border border-[var(--sw-dim)]"
                    style={{
                      color: isLeader ? 'var(--sw-primary)' : 'var(--sw-muted)',
                    }}
                    title={`Seed #${slotSeed}`}
                  >
                    #{slotSeed}
                  </span>
                )}
                {matchHasCrest && (
                  <span className="w-6 h-6 shrink-0 inline-flex items-center justify-center">
                    {showCrest ? (
                      <ClubCrest name={slotName} clubMeta={clubMeta} size={24} />
                    ) : null}
                  </span>
                )}
                <input
                  type="text"
                  list="clubsDatalist"
                  value={slotName}
                  onChange={(e) => updateCell(slot.nameIdx, e.target.value)}
                  aria-label={`${slot.defaultName} club name`}
                  className={`sw-cell-input flex-1 min-w-[60px] px-1.5 py-0.5 text-xs uppercase ${
                    isRightSide ? 'text-right' : 'text-left'
                  }`}
                  style={{
                    color: isLeader ? 'var(--sw-primary)' : 'var(--sw-num)',
                    fontWeight: isLeader ? 700 : 500,
                  }}
                />
              </div>

              <div
                className={`flex items-center gap-1 shrink-0 font-mono-tech text-xs ${
                  isRightSide ? 'flex-row-reverse' : ''
                }`}
              >
                {isTwoLeg ? (
                  <div
                    className={`flex items-center gap-1 shrink-0 ${
                      isRightSide
                        ? 'flex-row-reverse border-r border-[var(--sw-dim)] pr-1.5'
                        : 'border-l border-[var(--sw-dim)] pl-1.5'
                    }`}
                  >
                    <input
                      type="text"
                      inputMode="numeric"
                      title="Leg 1"
                      aria-label="Leg 1 score"
                      value={effectiveData[slot.leg1Idx!] ?? '0'}
                      onChange={(e) => updateCell(slot.leg1Idx!, e.target.value, slot)}
                      className="sw-cell-input sw-cell-num w-7 py-0.5 text-center text-sm border border-[var(--sw-dim)]"
                    />
                    <span className="text-xs font-bold" style={{ color: 'var(--sw-muted)' }}>
                      +
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      title="Leg 2"
                      aria-label="Leg 2 score"
                      value={effectiveData[slot.leg2Idx!] ?? '0'}
                      onChange={(e) => updateCell(slot.leg2Idx!, e.target.value, slot)}
                      className="sw-cell-input sw-cell-num w-7 py-0.5 text-center text-sm border border-[var(--sw-dim)]"
                    />
                    <span className="text-xs font-bold" style={{ color: 'var(--sw-muted)' }}>
                      =
                    </span>
                    <span
                      title="Aggregate Total"
                      className="w-8 py-0.5 text-center text-sm font-bold rounded border border-[var(--sw-border-strong)] bg-[var(--sw-bg)]"
                      style={{ color: 'var(--sw-primary)' }}
                    >
                      {effectiveData[slot.aggIdx!] ?? '0'}
                    </span>
                  </div>
                ) : (
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Match score"
                    value={effectiveData[slot.scoreIdx!] ?? '0'}
                    onChange={(e) => updateCell(slot.scoreIdx!, e.target.value)}
                    className={`sw-cell-input sw-cell-num w-11 py-0.5 text-center text-base shrink-0 ${
                      isRightSide
                        ? 'border-r border-[var(--sw-border-strong)]'
                        : 'border-l border-[var(--sw-border-strong)]'
                    }`}
                  />
                )}

                {showPenInputs && (
                  <input
                    type="text"
                    inputMode="numeric"
                    title="Penalty Shootout Score"
                    aria-label="Penalty shootout score"
                    placeholder="P"
                    value={effectiveData[slot.penIdx] ?? ''}
                    onChange={(e) => updateCell(slot.penIdx, e.target.value)}
                    className="sw-cell-input w-8 py-0.5 text-center text-xs font-bold rounded border"
                    style={{
                      color: 'var(--sw-holo)',
                      borderColor: (effectiveData[slot.penIdx] ?? '').trim()
                        ? 'var(--sw-holo)'
                        : 'var(--sw-dim)',
                      backgroundColor: 'var(--sw-glow-soft)',
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}

        {/* Compact Match Footer: Seed Odds + Quick Pen & Match Sim */}
        <div
          className="flex items-center justify-between gap-2 px-2.5 py-1 bg-[var(--sw-bg-deep)]/80 font-mono-tech text-[10px]"
          style={{ color: 'var(--sw-muted)' }}
        >
          <span className="truncate" title="Seed-weighted simulation win odds">
            {hasSeedEdge ? (
              <>
                <span style={{ color: probA > probB ? 'var(--sw-primary)' : 'var(--sw-muted)' }}>
                  #{seedA} {probA}%
                </span>
                {' · '}
                <span style={{ color: probB > probA ? 'var(--sw-primary)' : 'var(--sw-muted)' }}>
                  #{seedB} {probB}%
                </span>
              </>
            ) : (
              'ODDS 50% · 50%'
            )}
          </span>

          <div className="flex items-center gap-1.5 shrink-0">
            {isTiedOnGoals && !showPenInputs && (
              <button
                type="button"
                onClick={() =>
                  setOpenPenMatches((prev) => ({ ...prev, [match.id]: true }))
                }
                className="px-1.5 py-0.5 rounded border border-[var(--sw-dim)] hover:border-[var(--sw-holo)] hover:bg-[var(--sw-surface-hover)] transition-colors uppercase"
                style={{ color: 'var(--sw-holo)' }}
              >
                + Pen
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSimSingleMatch(match)}
              title={
                hasSeedEdge
                  ? `Sim match (#${seedA} ${probA}% vs #${seedB} ${probB}%) & advance winner`
                  : 'Sim match (50% vs 50%) & advance winner'
              }
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--sw-border)] hover:border-[var(--sw-primary)] hover:bg-[var(--sw-surface-hover)] transition-colors uppercase font-bold"
              style={{ color: 'var(--sw-bright)' }}
            >
              <Dices className="w-3 h-3" style={{ color: 'var(--sw-primary)' }} />
              {winnerCmp !== 0 ? 'Re-Sim' : 'Sim'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderColumn = (col: BracketColumnSpec, colIdx: number, isRightSide = false) => (
    <div
      key={colIdx}
      className={`flex-1 basis-0 ${legsMode === 'two-leg' ? 'min-w-[265px]' : 'min-w-[220px]'} flex flex-col`}
    >
      {col.halves.map((half, hIdx) => {
        if (half.empty) {
          return <div key={hIdx} className="flex-1" />;
        }
        return (
          <div
            key={hIdx}
            className={`flex-1 flex flex-col ${col.mode === 'split' ? 'min-h-[240px]' : 'h-full'}`}
          >
            {half.header ? (
              <div
                className="font-display text-xs tracking-wider uppercase text-center pb-1.5 mb-2 border-b border-[var(--sw-border-strong)]"
                style={{ color: 'var(--sw-primary)' }}
              >
                {half.header}
              </div>
            ) : (
              <div className="h-7" />
            )}
            <div
              className={`flex-1 flex flex-col ${
                half.align === 'space' ? 'justify-around' : 'justify-center'
              }`}
            >
              {half.matches.map((m) => renderMatchCard(m, isRightSide))}
            </div>
          </div>
        );
      })}
    </div>
  );

  const leftCols = layout.columns.filter((c) => c.side === 'left');
  const centerCols = layout.columns.filter((c) => c.side === 'center');
  const rightCols = layout.columns.filter((c) => c.side === 'right');

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="sw-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="bracket-format-select"
              className="text-xs font-mono-tech uppercase"
              style={{ color: 'var(--sw-muted)' }}
            >
              Format
            </label>
            <select
              id="bracket-format-select"
              value={format}
              onChange={(e) => {
                cancelSimAnimation();
                onChangeFormat(e.target.value as KnockoutFormat);
              }}
              className="sw-input px-3 py-1.5 text-xs font-mono-tech font-bold"
            >
              {KNOCKOUT_FORMAT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="bracket-legs-select"
              className="text-xs font-mono-tech uppercase"
              style={{ color: 'var(--sw-muted)' }}
            >
              Legs
            </label>
            <select
              id="bracket-legs-select"
              value={legsMode}
              onChange={(e) => {
                cancelSimAnimation();
                onChangeLegsMode(e.target.value as KnockoutLegsMode);
              }}
              className="sw-input px-3 py-1.5 text-xs font-mono-tech font-bold"
            >
              <option value="single">SINGLE MATCH</option>
              <option value="two-leg">TWO LEGS (HOME &amp; AWAY AGGREGATE)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={isSimmingAll || nextPendingStage === null}
            onClick={handleSimNextRound}
            className="sw-btn-confirm inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-45"
          >
            <Play className="w-3.5 h-3.5" />
            Sim Next Round
          </button>

          <button
            type="button"
            disabled={isSimmingAll}
            onClick={handleSimTournament}
            className="sw-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs whitespace-nowrap disabled:opacity-55"
          >
            <FastForward className="w-3.5 h-3.5" />
            {isSimmingAll
              ? 'Simulating...'
              : nextPendingStage === null
              ? 'Re-Sim Bracket'
              : 'Sim Tournament'}
          </button>

          <button
            type="button"
            onClick={handleClearScores}
            title="Clear all scores & advancement while keeping your starting club names"
            className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
          >
            <Eraser className="w-3.5 h-3.5" />
            Clear Scores
          </button>

          <button
            type="button"
            onClick={() =>
              void exportKnockoutBracketPng(format, legsMode, effectiveData, theme, clubMeta)
            }
            className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
          >
            <ImageDown className="w-3.5 h-3.5" />
            Export PNG
          </button>

          <button
            type="button"
            onClick={handleResetAllSlots}
            className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Slots
          </button>
        </div>
      </div>

      {/* Sleek GTA "Champion Crowned" Celebration Banner */}
      {championInfo &&
        dismissedChampionKey !== `${championInfo.name}|${championInfo.scoreSummary}` && (
          <div
            className="relative overflow-hidden rounded-[2px] border px-5 py-4 flex flex-wrap items-center justify-between gap-4 backdrop-blur-md"
            style={{
              background:
                'linear-gradient(95deg, rgba(255, 255, 255, 0.14) 0%, rgba(42, 20, 58, 0.78) 65%, rgba(30, 14, 44, 0.88) 100%)',
              borderColor: 'rgba(255, 255, 255, 0.34)',
            }}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              {isPopulatedClubSlot(championInfo.name, '', clubMeta) ? (
                <ClubCrest
                  name={championInfo.name}
                  clubMeta={clubMeta}
                  size={44}
                  className="shrink-0"
                />
              ) : (
                <div
                  className="w-10 h-10 rounded-[2px] flex items-center justify-center shrink-0"
                  style={{
                    background: '#ffffff',
                    color: 'var(--sw-on-primary)',
                  }}
                >
                  <Trophy className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div
                  className="font-display text-xs tracking-[0.08em] uppercase leading-none mb-1"
                  style={{ color: 'var(--sw-secondary)' }}
                >
                  Champion Crowned · Vice City
                </div>
                <div className="font-display text-xl sm:text-2xl tracking-wide uppercase leading-none text-white truncate">
                  {championInfo.seed !== undefined ? `#${championInfo.seed} ` : ''}
                  {championInfo.name}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="font-mono-tech text-xs text-right" style={{ color: 'var(--sw-bright)' }}>
                <div className="opacity-75">FINAL VS {championInfo.runner.toUpperCase()}</div>
                <div className="font-bold text-sm text-white">
                  {championInfo.scoreSummary}
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss champion banner"
                onClick={() =>
                  setDismissedChampionKey(`${championInfo.name}|${championInfo.scoreSummary}`)
                }
                className="sw-circle-btn w-7 h-7 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

      {/* Bracket Stage — stretches round columns evenly across 100% of the unified 1440px frame */}
      <div className="sw-panel p-5 overflow-x-auto">
        {layout.isConverging ? (
          <div
            className={`flex items-stretch gap-4 w-full min-h-[520px] ${
              legsMode === 'two-leg' ? 'min-w-[1260px]' : 'min-w-[1120px]'
            }`}
          >
            <div
              className="flex gap-4 min-w-0"
              style={{ flex: `${Math.max(1, leftCols.length)} 1 0%` }}
            >
              {leftCols.map((col, idx) => renderColumn(col, idx, false))}
            </div>
            <div
              className="flex flex-col justify-center min-w-0"
              style={{ flex: `${Math.max(1, centerCols.length)} 1 0%` }}
            >
              {centerCols.map((col, idx) => renderColumn(col, idx + 10, false))}
            </div>
            <div
              className="flex flex-row-reverse gap-4 min-w-0"
              style={{ flex: `${Math.max(1, rightCols.length)} 1 0%` }}
            >
              {rightCols.map((col, idx) => renderColumn(col, idx + 20, true))}
            </div>
          </div>
        ) : (
          <div
            className={`flex items-stretch gap-4 w-full min-h-[520px] ${
              legsMode === 'two-leg' ? 'min-w-[1120px]' : 'min-w-[940px]'
            }`}
          >
            {layout.columns.map((col, idx) => renderColumn(col, idx, false))}
          </div>
        )}
      </div>

      <HoloStagePedestal label="Vice City Knockouts" />

      <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
        Seeded simulation gives the higher seed a 5%–10% win edge (55% for adjacent seeds up to 60% for big seed gaps) across all rounds, with realistic single-leg, two-leg aggregate, and penalty shootout (<span style={{ color: 'var(--sw-holo)' }}>P</span>) tiebreaks. Use <strong style={{ color: 'var(--sw-bright)' }}>Clear Scores</strong> to re-sim with the same clubs.
      </p>
    </div>
  );
};
