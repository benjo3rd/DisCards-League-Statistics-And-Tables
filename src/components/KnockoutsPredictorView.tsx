import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Dices,
  Edit3,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  Trophy,
  Unlock,
} from 'lucide-react';
import type {
  AppState,
  CupBracketRound,
  CupCompetitionId,
  CupRoundCode,
} from '../types';
import { scanCupBracketWithOcr } from '../utils/cupOcr';
import {
  generateAutoSeededBracket,
  getArchivedCupPredictSources,
  normalizeKnockoutRounds,
  simulateCustomKnockoutBracket,
  type KnockoutMatchProjection,
} from '../utils/cupPredictors';
import { ClubCrest } from './ClubCrest';

interface KnockoutsPredictorViewProps {
  state: AppState;
  isMobile?: boolean;
  useSelfCalibration?: boolean;
  incomingBracket?: {
    rounds: CupBracketRound[];
    competition: CupCompetitionId;
    sourceLabel: string;
    nonce: number;
  } | null;
  onInspectClub: (clubName: string) => void;
}

function formatPct(val: number): string {
  if (val <= 0) return '—';
  if (val < 0.1) return '<0.1%';
  return `${val.toFixed(1)}%`;
}

function stripBracketResults(rounds: CupBracketRound[]): CupBracketRound[] {
  const norm = normalizeKnockoutRounds(rounds);
  return norm.map((rd, rIdx) => ({
    ...rd,
    matches: rd.matches.map((m) => ({
      ...m,
      homeClub: rIdx === 0 ? m.homeClub : '',
      awayClub: rIdx === 0 ? m.awayClub : '',
      homeScore: '',
      awayScore: '',
      winnerSide: null,
      decidedBy: undefined,
      penScore: undefined,
    })),
  }));
}

export const KnockoutsPredictorView: React.FC<KnockoutsPredictorViewProps> = ({
  state,
  isMobile = false,
  useSelfCalibration = true,
  incomingBracket = null,
  onInspectClub,
}) => {
  const [competition, setCompetition] = useState<CupCompetitionId>(
    incomingBracket?.competition ?? 'ucl'
  );
  const [bracketSize, setBracketSize] = useState<4 | 8 | 16 | 32>(16);
  const [drawMode, setDrawMode] = useState<'seeded' | 'random'>('seeded');
  const [drawSeed, setDrawSeed] = useState<number>(1);
  const [simSeed, setSimSeed] = useState<number>(0);
  const [sourceTag, setSourceTag] = useState<string>('');
  const [rounds, setRounds] = useState<CupBracketRound[]>([]);
  const [lockedWinners, setLockedWinners] = useState<Record<string, 'home' | 'away'>>({});
  const [editMode, setEditMode] = useState<boolean>(false);
  const [mobileRoundIdx, setMobileRoundIdx] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastIncomingNonce = useRef<number>(-1);

  const archivedBracketSources = useMemo(
    () => getArchivedCupPredictSources(state, competition).filter((s) => s.hasRounds),
    [state, competition]
  );

  const applyAutoBracket = useCallback(
    (
      comp: CupCompetitionId,
      size: 4 | 8 | 16 | 32,
      mode: 'seeded' | 'random',
      nextSeed: number
    ) => {
      const built = generateAutoSeededBracket(
        state,
        comp,
        size,
        mode,
        nextSeed,
        useSelfCalibration
      );
      setRounds(built);
      setLockedWinners({});
      setMobileRoundIdx(0);
      setSourceTag(`${mode === 'seeded' ? 'Seeded' : 'Random'} ${size}-Constructor Draw`);
      setScanError(null);
    },
    [state, useSelfCalibration]
  );

  const loadArchivedBracket = useCallback(
    (seasonIndex: number, stripScores: boolean) => {
      const arc = state.cupTournaments?.[`${competition}_${seasonIndex}`];
      if (!arc?.rounds?.length) return;
      const norm = stripScores
        ? stripBracketResults(arc.rounds)
        : normalizeKnockoutRounds(arc.rounds);
      setRounds(norm);
      setLockedWinners({});
      setMobileRoundIdx(0);
      const count = (norm[0]?.matches.length || 4) * 2;
      if (count === 4 || count === 8 || count === 16 || count === 32) {
        setBracketSize(count);
      }
      setSourceTag(
        `Season ${seasonIndex + 1} Archive${stripScores ? ' (Fresh Opening Round)' : ' (Live Scores)'}`
      );
      setScanError(null);
    },
    [state.cupTournaments, competition]
  );

  // Accept handoff directly from Group Stage Predictor
  useEffect(() => {
    if (incomingBracket && incomingBracket.nonce !== lastIncomingNonce.current) {
      lastIncomingNonce.current = incomingBracket.nonce;
      setCompetition(incomingBracket.competition);
      const norm = normalizeKnockoutRounds(incomingBracket.rounds);
      setRounds(norm);
      setLockedWinners({});
      setMobileRoundIdx(0);
      setEditMode(false);
      setSourceTag(incomingBracket.sourceLabel);
      setScanError(null);
    }
  }, [incomingBracket]);

  // Default initialization when competition changes (unless just handed off from Group Stage)
  useEffect(() => {
    if (
      incomingBracket &&
      incomingBracket.nonce === lastIncomingNonce.current &&
      rounds.length > 0 &&
      incomingBracket.competition === competition
    ) {
      return;
    }
    const latest = archivedBracketSources[0];
    if (latest) {
      const arc = state.cupTournaments?.[`${competition}_${latest.seasonIndex}`];
      if (arc?.rounds?.length) {
        const finalRound = arc.rounds[arc.rounds.length - 1];
        const isFinished = Boolean(finalRound?.matches?.[0]?.winnerSide);
        loadArchivedBracket(latest.seasonIndex, isFinished);
        return;
      }
    }
    const defaultSize: 8 | 16 = state.clubsData.length >= 16 ? 16 : 8;
    setBracketSize(defaultSize);
    applyAutoBracket(competition, defaultSize, 'seeded', 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competition]);

  const handleScanFile = useCallback(
    async (file: File) => {
      setScanning(true);
      setScanError(null);
      setScanProgress('Scanning knockout bracket...');
      try {
        const res = await scanCupBracketWithOcr(
          file,
          competition,
          state.clubsData,
          setScanProgress
        );
        if (!res.rounds.length) {
          setScanError('No knockout bracket cards detected. Try cropping closer to the bracket.');
          return;
        }
        const norm = normalizeKnockoutRounds(res.rounds);
        setRounds(norm);
        setLockedWinners({});
        setMobileRoundIdx(0);
        setSourceTag(res.detectedTitle ? `Scanned: ${res.detectedTitle}` : 'Scanned Bracket');
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Bracket screenshot scan failed');
      } finally {
        setScanning(false);
        setScanProgress('');
      }
    },
    [competition, state.clubsData]
  );

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            void handleScanFile(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleScanFile]);

  const prediction = useMemo(
    () =>
      simulateCustomKnockoutBracket(state, rounds, competition, {
        lockedWinners,
        simSeed,
        simulations: 10000,
        useSelfCalibration,
      }),
    [state, rounds, competition, lockedWinners, simSeed, useSelfCalibration]
  );

  const lockCount = Object.keys(lockedWinners).length;
  const hasLoggedResults = useMemo(
    () => rounds.some((rd) => rd.matches.some((m) => m.winnerSide !== null)),
    [rounds]
  );

  const toggleLockWinner = (match: KnockoutMatchProjection, side: 'home' | 'away') => {
    if (editMode || match.isBye || match.loggedWinner) return;
    // Only allow locking when the club for that side is known deterministically
    const club = side === 'home' ? match.homeClub : match.awayClub;
    if (!club) return;

    setLockedWinners((prev) => {
      const next = { ...prev };
      if (next[match.matchId] === side) {
        delete next[match.matchId];
      } else {
        next[match.matchId] = side;
      }
      // Clear any downstream locks whose feeders might have changed
      for (let r = match.roundIdx + 1; r < rounds.length; r++) {
        const downstreamMatchIdx = match.matchIdx >> (r - match.roundIdx);
        const downstreamId = rounds[r]?.matches[downstreamMatchIdx]?.id;
        if (downstreamId && next[downstreamId]) {
          delete next[downstreamId];
        }
      }
      return next;
    });
  };

  const updateOpeningTeam = (matchIdx: number, side: 'homeClub' | 'awayClub', value: string) => {
    setRounds((prev) =>
      prev.map((rd, rIdx) => {
        if (rIdx !== 0) return rd;
        return {
          ...rd,
          matches: rd.matches.map((m, mIdx) => {
            if (mIdx !== matchIdx) return m;
            const nextM = { ...m, [side]: value.toUpperCase(), winnerSide: null };
            nextM.isBye = Boolean(nextM.homeClub.trim()) !== Boolean(nextM.awayClub.trim());
            return nextM;
          }),
        };
      })
    );
    setLockedWinners({});
  };

  const filteredClubOdds = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    if (!q) return prediction.clubOdds;
    return prediction.clubOdds.filter((c) => c.club.includes(q));
  }, [prediction.clubOdds, searchQuery]);

  const maxWinPct = useMemo(
    () => Math.max(10, ...prediction.clubOdds.map((c) => c.winPct)),
    [prediction.clubOdds]
  );

  const accent = competition === 'ucl' ? '#fbbf24' : 'var(--sw-promo)';
  const roundCodesPresent = useMemo(
    () => new Set<CupRoundCode>(prediction.rounds.map((r) => r.code)),
    [prediction.rounds]
  );

  const renderMatchCard = (m: KnockoutMatchProjection) => {
    const activeWinner = m.lockedWinner ?? m.loggedWinner;
    const bothKnown = Boolean(m.homeClub && m.awayClub);
    const homeName = m.homeClub || m.projectedHomeClub || 'TBD';
    const awayName = m.awayClub || m.projectedAwayClub || 'TBD';
    const homeIsProjected = !m.homeClub && Boolean(m.projectedHomeClub);
    const awayIsProjected = !m.awayClub && Boolean(m.projectedAwayClub);
    const canClickHome = !editMode && !m.isBye && !m.loggedWinner && Boolean(m.homeClub);
    const canClickAway = !editMode && !m.isBye && !m.loggedWinner && Boolean(m.awayClub);

    if (editMode && m.roundIdx === 0) {
      return (
        <div
          key={m.matchId}
          className="bg-white/[0.03] border border-white/15 rounded-[2px] p-2 space-y-1.5"
        >
          <input
            type="text"
            list="clubsDatalist"
            value={rounds[0]?.matches[m.matchIdx]?.homeClub ?? ''}
            placeholder="Constructor 1 (leave blank = BYE)"
            onChange={(e) => updateOpeningTeam(m.matchIdx, 'homeClub', e.target.value)}
            className="sw-input w-full px-2 py-1 text-[11px] font-mono-tech font-bold uppercase"
          />
          <input
            type="text"
            list="clubsDatalist"
            value={rounds[0]?.matches[m.matchIdx]?.awayClub ?? ''}
            placeholder="Constructor 2 (leave blank = BYE)"
            onChange={(e) => updateOpeningTeam(m.matchIdx, 'awayClub', e.target.value)}
            className="sw-input w-full px-2 py-1 text-[11px] font-mono-tech font-bold uppercase"
          />
        </div>
      );
    }

    const renderSide = (
      side: 'home' | 'away',
      name: string,
      isProjected: boolean,
      reachPct: number,
      winPct: number,
      score: string,
      canClick: boolean
    ) => {
      const isWinner = activeWinner === side;
      const isLoser = activeWinner !== null && activeWinner !== side;
      const isFav = !activeWinner && (side === 'home' ? m.homeWinPct >= m.awayWinPct : m.awayWinPct > m.homeWinPct);

      return (
        <button
          type="button"
          disabled={!canClick}
          onClick={() => toggleLockWinner(m, side)}
          className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left transition-colors ${
            canClick ? 'cursor-pointer hover:bg-white/[0.08]' : 'cursor-default'
          } ${isWinner ? 'bg-white/[0.08]' : ''}`}
          title={
            canClick
              ? isWinner
                ? `Click to unlock ${name}`
                : `Click to lock ${name} as What-If winner`
              : undefined
          }
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {name && name !== 'TBD' ? (
              <ClubCrest
                name={name}
                clubMeta={state.clubMeta}
                size={18}
                className={`shrink-0 ${isProjected ? 'opacity-65' : isLoser ? 'opacity-40' : ''}`}
              />
            ) : (
              <span className="w-[18px] h-[18px] shrink-0" />
            )}
            <span
              className={`font-mono-tech text-[11px] uppercase truncate ${
                isWinner
                  ? 'font-bold text-white'
                  : isLoser
                  ? 'text-white/40 line-through'
                  : isProjected
                  ? 'text-white/65 italic'
                  : isFav
                  ? 'font-bold text-white'
                  : 'text-white/80'
              }`}
            >
              {name}
            </span>
            {m.lockedWinner === side && (
              <Lock className="w-2.5 h-2.5 shrink-0" style={{ color: accent }} />
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 font-mono-tech tabular-nums text-[11px]">
            {score !== '' && <span className="font-bold text-white">{score}</span>}
            {isProjected ? (
              <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                {reachPct.toFixed(0)}%
              </span>
            ) : (
              <span
                className={isWinner || isFav ? 'font-bold' : ''}
                style={{
                  color: isWinner
                    ? accent
                    : isLoser
                    ? 'rgba(255,255,255,0.3)'
                    : isFav
                    ? '#ffffff'
                    : 'var(--sw-muted)',
                }}
              >
                {m.isBye && !name ? 'BYE' : `${winPct.toFixed(0)}%`}
              </span>
            )}
          </div>
        </button>
      );
    };

    return (
      <div
        key={m.matchId}
        className={`bg-white/[0.025] border rounded-[2px] overflow-hidden ${
          m.roundCode === 'F'
            ? 'border-[#fbbf24]/45'
            : m.lockedWinner
            ? 'border-white/35'
            : 'border-white/12'
        }`}
      >
        <div className="divide-y divide-white/[0.07]">
          {renderSide(
            'home',
            homeName,
            homeIsProjected,
            m.projectedHomeReachPct,
            m.homeWinPct,
            m.homeScore,
            canClickHome
          )}
          {renderSide(
            'away',
            awayName,
            awayIsProjected,
            m.projectedAwayReachPct,
            m.awayWinPct,
            m.awayScore,
            canClickAway
          )}
        </div>
        {/* Probability Bar */}
        {!m.isBye && (bothKnown || (homeName !== 'TBD' && awayName !== 'TBD')) && (
          <div className="h-[3px] w-full flex bg-white/[0.06]">
            <div
              className="h-full transition-all duration-200"
              style={{
                width: `${m.homeWinPct}%`,
                backgroundColor:
                  activeWinner === 'home' || (!activeWinner && m.homeWinPct >= m.awayWinPct)
                    ? accent
                    : 'rgba(255,255,255,0.32)',
              }}
            />
            <div
              className="h-full transition-all duration-200"
              style={{
                width: `${m.awayWinPct}%`,
                backgroundColor:
                  activeWinner === 'away' || (!activeWinner && m.awayWinPct > m.homeWinPct)
                    ? '#38bdf8'
                    : 'rgba(255,255,255,0.2)',
              }}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Unified Knockouts Command Bar */}
      <div className="sw-panel p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
              role="group"
              aria-label="Knockout competition rating model"
            >
              {(
                [
                  { id: 'ucl', label: 'FIA WDC Trophy' },
                  { id: 'cup', label: '24 Hours of Le Mans' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCompetition(opt.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                    competition === opt.id
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div
              className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
              role="group"
              aria-label="Bracket size"
            >
              {([4, 8, 16, 32] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => {
                    setBracketSize(sz);
                    const nextSeed = drawSeed + 1;
                    setDrawSeed(nextSeed);
                    applyAutoBracket(competition, sz, drawMode, nextSeed);
                  }}
                  className={`px-2 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                    bracketSize === sz
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {sz === 4 ? 'SF (4)' : sz === 8 ? 'QF (8)' : sz === 16 ? 'R16' : 'R32'}
                </button>
              ))}
            </div>

            <div
              className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
              role="group"
              aria-label="Auto draw seeding mode"
            >
              {(
                [
                  { id: 'seeded', label: 'Seeded' },
                  { id: 'random', label: 'Open Draw' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDrawMode(opt.id);
                    const nextSeed = drawSeed + 1;
                    setDrawSeed(nextSeed);
                    applyAutoBracket(competition, bracketSize, opt.id, nextSeed);
                  }}
                  className={`px-2 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                    drawMode === opt.id
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lockCount > 0 && (
              <button
                type="button"
                onClick={() => setLockedWinners({})}
                className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
              >
                <Unlock className="w-3.5 h-3.5" />
                Clear Locks ({lockCount})
              </button>
            )}

            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className={`sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0 ${
                editMode ? 'bg-white text-[var(--sw-on-primary)] border-white' : ''
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              {editMode ? 'Done Editing' : 'Edit Matchups'}
            </button>

            <button
              type="button"
              onClick={() => setSimSeed((s) => s + 1)}
              className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Re-run 10k
            </button>
          </div>
        </div>

        {/* Row 2: Archive Load, Shuffle, Screenshot Scan, Summary Meta */}
        <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {archivedBracketSources.length > 0 && (
              <select
                aria-label="Load archived knockout bracket"
                defaultValue=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (val !== '') {
                    loadArchivedBracket(Number(val), false);
                    e.target.value = '';
                  }
                }}
                className="sw-input px-2.5 py-1.5 text-xs font-mono-tech"
              >
                <option value="">Load Archived Bracket...</option>
                {archivedBracketSources.map((s) => (
                  <option key={s.seasonIndex} value={s.seasonIndex}>
                    {s.label} ({s.roundSummary})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => {
                const nextSeed = drawSeed + 1;
                setDrawSeed(nextSeed);
                applyAutoBracket(competition, bracketSize, 'random', nextSeed);
                setDrawMode('random');
              }}
              className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              <Dices className="w-3.5 h-3.5" />
              Shuffle Draw
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleScanFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={scanning}
              className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              {scanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              {scanning ? scanProgress || 'Scanning...' : 'Scan Screenshot (or Ctrl+V)'}
            </button>

            {hasLoggedResults && (
              <button
                type="button"
                onClick={() => {
                  setRounds((prev) => stripBracketResults(prev));
                  setLockedWinners({});
                }}
                className="sw-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                Clear Scores
              </button>
            )}
          </div>

          <div
            className="font-mono-tech text-[11px] flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums"
            style={{ color: 'var(--sw-muted)' }}
          >
            <span>{sourceTag}</span>
            {prediction.mostLikelyFinal && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Top Final:{' '}
                  <strong className="text-white">
                    {prediction.mostLikelyFinal.clubA} vs {prediction.mostLikelyFinal.clubB}
                  </strong>{' '}
                  ({prediction.mostLikelyFinal.probPct.toFixed(1)}%)
                </span>
              </>
            )}
          </div>
        </div>

        {scanError && (
          <div className="pt-2 border-t border-white/10 font-mono-tech text-xs text-[#fb7185]">
            {scanError}
          </div>
        )}
      </div>

      {/* Top 4 Title Favorites Strip */}
      {prediction.clubOdds.length > 0 && (
        <div className="sw-panel p-3.5 grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono-tech tabular-nums">
          {prediction.clubOdds.slice(0, 4).map((entry, idx) => (
            <button
              key={entry.club}
              type="button"
              onClick={() => onInspectClub(entry.club)}
              className={`flex items-center justify-between gap-2.5 text-left min-w-0 hover:opacity-90 transition-opacity ${
                idx > 0 ? 'lg:border-l lg:border-white/10 lg:pl-3' : ''
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <ClubCrest
                  name={entry.club}
                  clubMeta={state.clubMeta}
                  size={28}
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase text-white truncate">
                    {entry.club}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                    RTG {entry.cupRating.toFixed(1)} · Fin {formatPct(entry.finalPct)}
                  </div>
                </div>
              </div>
              <span
                className="text-sm font-bold shrink-0"
                style={{ color: idx === 0 ? accent : '#ffffff' }}
              >
                {formatPct(entry.winPct)}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Interactive Bracket Tree */}
      <section className="sw-panel overflow-hidden">
        <div
          className="px-4 py-2.5 border-b border-white/12 flex flex-wrap items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
        >
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4" style={{ color: accent }} />
            <h3 className="font-display text-base uppercase tracking-wider text-white">
              Interactive Knockout Bracket Predictor
            </h3>
          </div>
          <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
            {editMode
              ? 'Edit opening-round constructors below'
              : 'Click any constructor in an open match to lock a What-If winner'}
          </span>
        </div>

        {isMobile ? (
          <div className="p-3 space-y-3">
            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {prediction.rounds.map((rd, idx) => (
                <button
                  key={rd.code}
                  type="button"
                  onClick={() => setMobileRoundIdx(idx)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-[1px] whitespace-nowrap shrink-0 ${
                    mobileRoundIdx === idx
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'bg-white/[0.06] text-white/75'
                  }`}
                >
                  {rd.code}
                </button>
              ))}
            </div>
            <div className="space-y-2.5">
              {(prediction.rounds[mobileRoundIdx]?.matches ?? []).map((m) => renderMatchCard(m))}
            </div>
          </div>
        ) : (
          <div className="p-4 overflow-x-auto">
            <div
              className="grid gap-4 items-stretch"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, prediction.rounds.length)}, minmax(205px, 1fr))`,
                minWidth: `${Math.max(1, prediction.rounds.length) * 220}px`,
              }}
            >
              {prediction.rounds.map((rd) => (
                <div key={rd.code} className="flex flex-col">
                  <div
                    className="pb-2 mb-2 border-b border-white/10 font-mono-tech text-[11px] uppercase tracking-wider flex items-center justify-between"
                    style={{ color: rd.code === 'F' ? accent : 'var(--sw-muted)' }}
                  >
                    <span className="font-bold">{rd.label}</span>
                    <span>
                      {rd.matches.length} {rd.matches.length === 1 ? 'tie' : 'ties'}
                    </span>
                  </div>
                  <div className="flex-1 flex flex-col justify-around gap-2.5">
                    {rd.matches.map((m) => renderMatchCard(m))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Full Bracket Club Advancement Odds Table */}
      <section className="sw-panel overflow-hidden">
        <div
          className="px-4 py-2.5 border-b border-white/12 flex flex-wrap items-center justify-between gap-2.5"
          style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
        >
          <div>
            <h3 className="font-display text-base uppercase tracking-wider text-white">
              Bracket Advancement &amp; Title Odds
            </h3>
          </div>
          <div className="relative w-full sm:w-52">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter constructor..."
              className="sw-input w-full pl-8 pr-3 py-1 text-xs font-mono-tech"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse font-mono-tech tabular-nums text-xs">
            <thead>
              <tr
                className="border-b border-white/15 text-[10px] uppercase"
                style={{ color: 'var(--sw-muted)' }}
              >
                <th className="py-2 pl-4 pr-2 text-left w-10">#</th>
                <th className="py-2 px-2 text-left">Constructor</th>
                <th className="py-2 px-2 text-right">RTG</th>
                {!isMobile && (
                  <th
                    className="py-2 px-2 text-right"
                    title="Average Trophy Rating of opponents on the same half of the bracket"
                  >
                    Path
                  </th>
                )}
                {roundCodesPresent.has('R16') && <th className="py-2 px-2 text-right">R16 %</th>}
                {roundCodesPresent.has('QF') && <th className="py-2 px-2 text-right">QF %</th>}
                {roundCodesPresent.has('SF') && <th className="py-2 px-2 text-right">SF %</th>}
                <th className="py-2 px-2 text-right">Final %</th>
                <th className="py-2 pl-2 pr-4 text-right w-44">Win Trophy %</th>
              </tr>
            </thead>
            <tbody>
              {filteredClubOdds.map((row) => {
                const rank = prediction.clubOdds.findIndex((c) => c.club === row.club) + 1;
                const barW =
                  row.winPct > 0 ? Math.max(2, Math.round((row.winPct / maxWinPct) * 100)) : 0;
                const isElim = row.status === 'eliminated';
                return (
                  <tr
                    key={row.club}
                    className={`border-b border-white/[0.06] last:border-b-0 hover:bg-[var(--sw-surface-hover)] transition-colors ${
                      isElim ? 'opacity-45' : ''
                    }`}
                  >
                    <td
                      className="py-2 pl-4 pr-2 font-bold"
                      style={{ color: rank === 1 ? accent : 'var(--sw-muted)' }}
                    >
                      {String(rank).padStart(2, '0')}
                    </td>
                    <td className="py-2 px-2">
                      <button
                        type="button"
                        onClick={() => onInspectClub(row.club)}
                        className="group flex items-center gap-2 text-left min-w-0"
                      >
                        <ClubCrest
                          name={row.club}
                          clubMeta={state.clubMeta}
                          size={20}
                          className="shrink-0"
                        />
                        <span className="font-bold uppercase text-white group-hover:underline truncate max-w-[180px]">
                          {row.club}
                        </span>
                        {row.tier === 'championship' && (
                          <span className="text-[9px] font-bold text-[#fbbf24] shrink-0">F2</span>
                        )}
                        {row.status === 'champion' && (
                          <span className="text-[10px] font-bold shrink-0" style={{ color: accent }}>
                            · Champion
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2 px-2 text-right text-white/85">
                      {row.cupRating.toFixed(1)}
                    </td>
                    {!isMobile && (
                      <td
                        className="py-2 px-2 text-right text-[11px]"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        {row.pathDifficulty.toFixed(1)}
                      </td>
                    )}
                    {roundCodesPresent.has('R16') && (
                      <td className="py-2 px-2 text-right text-white/75">
                        {formatPct(row.r16Pct)}
                      </td>
                    )}
                    {roundCodesPresent.has('QF') && (
                      <td className="py-2 px-2 text-right text-white/80">
                        {formatPct(row.qfPct)}
                      </td>
                    )}
                    {roundCodesPresent.has('SF') && (
                      <td className="py-2 px-2 text-right text-white/85">
                        {formatPct(row.sfPct)}
                      </td>
                    )}
                    <td className="py-2 px-2 text-right text-white">
                      {formatPct(row.finalPct)}
                    </td>
                    <td className="py-2 pl-2 pr-4">
                      <div className="flex items-center justify-end gap-2">
                        {!isMobile && (
                          <div className="w-20 h-1.5 bg-white/[0.08] overflow-hidden rounded-[1px]">
                            <div
                              className="h-full"
                              style={{
                                width: `${barW}%`,
                                backgroundColor: rank === 1 ? accent : 'rgba(255,255,255,0.52)',
                              }}
                            />
                          </div>
                        )}
                        <span
                          className="font-bold w-12 text-right"
                          style={{ color: rank === 1 ? accent : '#ffffff' }}
                        >
                          {formatPct(row.winPct)}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
