import type {
  AppState,
  CupBracketMatch,
  CupBracketRound,
  CupCompetitionId,
  CupGroupRow,
  CupGroupTable,
  CupRoundCode,
  LeagueId,
} from '../types';
import { cleanClubName, parseStatNumber } from './analytics';
import {
  buildClubProfiles,
  computeCupExpertRatings,
  createRng,
  getLatestCompletedSeasonIndex,
  getLatestLoggedSeasonIndex,
  inferDivisionLineups,
  sampleGaussian,
  type ClubProfile,
  type CupCalibrationConfig,
  type ModelCalibrationSummary,
  type ModelHyperparams,
} from './predictionCore';
import { calibratePredictionModel } from './predictions';

export interface CupClubRatingInfo {
  club: string;
  tier: LeagueId;
  cupRating: number;
  basePower: number;
  sigma: number;
  totalSigma: number;
  drawBias: number;
  shootoutEdge: number;
  cupEloDelta: number;
  priorWins: number;
  priorFinals: number;
}

export interface GroupClubProjection {
  club: string;
  tier: LeagueId;
  cupRating: number;
  currentPos: number;
  currentMp: number;
  currentPts: number;
  currentGd: number;
  remainingMp: number;
  expectedPos: number;
  meanPos: number;
  expectedPts: number;
  expectedGd: number;
  winGroupPct: number;
  qualifyPct: number;
  eliminatedPct: number;
  posDistribution: number[];
}

export interface GroupProjectionSummary {
  name: string;
  avgRating: number;
  isGroupOfDeath: boolean;
  totalGroupMatches: number;
  avgPlayed: number;
  rows: GroupClubProjection[];
}

export interface GroupStagePredictionResult {
  competition: CupCompetitionId;
  qualifiersPerGroup: number;
  doubleRoundRobin: boolean;
  simulations: number;
  totalClubs: number;
  groups: GroupProjectionSummary[];
  allClubs: (GroupClubProjection & { groupName: string })[];
  calibration: ModelCalibrationSummary;
}

export interface KnockoutMatchProjection {
  matchId: string;
  roundCode: CupRoundCode;
  roundIdx: number;
  matchIdx: number;
  isBye: boolean;
  lockedWinner: 'home' | 'away' | null;
  loggedWinner: 'home' | 'away' | null;
  /** Explicit club assigned to the match slot (empty string if downstream feeder TBD) */
  homeClub: string;
  awayClub: string;
  homeScore: string;
  awayScore: string;
  /** Most likely club to occupy each slot across Monte Carlo runs */
  projectedHomeClub: string;
  projectedHomeReachPct: number;
  projectedAwayClub: string;
  projectedAwayReachPct: number;
  /** Direct win probability when both sides are known, or side-advancement split */
  homeWinPct: number;
  awayWinPct: number;
  homeRating: number | null;
  awayRating: number | null;
}

export interface KnockoutRoundProjection {
  code: CupRoundCode;
  label: string;
  matches: KnockoutMatchProjection[];
}

export interface KnockoutClubOdds {
  club: string;
  tier: LeagueId;
  cupRating: number;
  status: 'alive' | 'eliminated' | 'champion';
  r32Pct: number;
  r16Pct: number;
  qfPct: number;
  sfPct: number;
  finalPct: number;
  winPct: number;
  pathDifficulty: number;
}

export interface KnockoutPredictionResult {
  competition: CupCompetitionId;
  simulations: number;
  totalClubs: number;
  startRoundCode: CupRoundCode;
  rounds: KnockoutRoundProjection[];
  clubOdds: KnockoutClubOdds[];
  mostLikelyFinal: { clubA: string; clubB: string; probPct: number } | null;
  calibration: ModelCalibrationSummary;
}

function sampleWinGoalMargin(ratingDiff: number, rng: () => number): number {
  const edge = Math.max(0, ratingDiff);
  const p1 = Math.max(0.28, 0.56 - edge * 0.015);
  const p2 = 0.28;
  const p3 = 0.11;
  const r = rng();
  if (r < p1) return 1;
  if (r < p1 + p2) return 2;
  if (r < p1 + p2 + p3) return 3;
  return 4;
}

interface CupRatingContext {
  params: ModelHyperparams;
  cupConfig: CupCalibrationConfig;
  calibration: ModelCalibrationSummary;
  profiles: Map<string, ClubProfile>;
  tierMap: Map<string, LeagueId>;
  getRating: (club: string) => CupClubRatingInfo;
}

export function buildCupRatingContext(
  state: AppState,
  competition: CupCompetitionId,
  useSelfCalibration = true
): CupRatingContext {
  const cupType: 'heist' | 'sprunk' = competition === 'ucl' ? 'heist' : 'sprunk';
  const latestLogged = getLatestLoggedSeasonIndex(state);
  const latestCompleted = getLatestCompletedSeasonIndex(state);
  const activeSeason = Math.max(0, Math.max(latestLogged, latestCompleted) + 1);

  const calibration = calibratePredictionModel(state, activeSeason, useSelfCalibration);
  const params = calibration.params;
  const cupConfig =
    cupType === 'heist' ? calibration.heistConfig : calibration.sprunkConfig;

  const profiles = buildClubProfiles(state, activeSeason, params);
  const lineups = inferDivisionLineups(state, activeSeason);
  const tierMap = new Map<string, LeagueId>();
  lineups.eliteClubs.forEach((c) => tierMap.set(c.club, 'premier'));
  lineups.gellhornClubs.forEach((c) => {
    if (!tierMap.has(c.club)) tierMap.set(c.club, 'championship');
  });

  const gellhornFallback = Math.max(54, 71.0 - params.tierGap - 1.5);
  const cache = new Map<string, CupClubRatingInfo>();

  const getRating = (rawClub: string): CupClubRatingInfo => {
    const club = cleanClubName(rawClub, false) || rawClub.trim().toUpperCase();
    const cached = cache.get(club);
    if (cached) return cached;

    const prof = profiles.get(club);
    const lastHistTier = prof?.history?.[prof.history.length - 1]?.tier;
    const tier: LeagueId =
      tierMap.get(club) ?? (lastHistTier === 'premier' ? 'premier' : 'championship');
    const defaultBase = tier === 'premier' ? 71.0 : gellhornFallback;
    const basePower = prof ? prof.basePower : defaultBase;
    const sigma = prof ? prof.ratingUncertainty : 4.8;
    const expRatings = computeCupExpertRatings(
      club,
      tier,
      cupType,
      profiles,
      params,
      cupConfig
    );
    const cupRating = expRatings.ensemble;
    const pureCupElo =
      cupType === 'heist'
        ? prof?.heistEloDelta ?? prof?.cupEloDelta ?? 0
        : prof?.sprunkEloDelta ?? prof?.cupEloDelta ?? 0;
    const shootoutEdge =
      prof && prof.shootoutPlayed >= 2
        ? Math.max(
            -0.08,
            Math.min(0.08, (prof.shootoutWins / prof.shootoutPlayed - 0.5) * 0.22)
          )
        : 0;

    const info: CupClubRatingInfo = {
      club,
      tier,
      cupRating: Math.round(cupRating * 10) / 10,
      basePower: Math.round(basePower * 10) / 10,
      sigma,
      totalSigma: Math.sqrt(
        sigma * sigma * 0.72 + params.seasonVolatility * params.seasonVolatility * 0.58
      ),
      drawBias: prof?.drawBias ?? 0,
      shootoutEdge,
      cupEloDelta: Math.round(pureCupElo * 10) / 10,
      priorWins: cupType === 'heist' ? prof?.heistWins ?? 0 : prof?.sprunkWins ?? 0,
      priorFinals: cupType === 'heist' ? prof?.heistFinals ?? 0 : prof?.sprunkFinals ?? 0,
    };
    cache.set(club, info);
    return info;
  };

  return { params, cupConfig, calibration, profiles, tierMap, getRating };
}

/**
 * Exact analytical win probability for Club A advancing past Club B in a knockout tie
 * (including regulation 90' + Extra Time / Penalty Shootout edge).
 */
export function computeAnalyticalKnockoutWinProb(
  a: CupClubRatingInfo,
  b: CupClubRatingInfo,
  params: ModelHyperparams,
  cupConfig: CupCalibrationConfig
): number {
  const effScale = Math.max(5.5, cupConfig.logisticScale * cupConfig.probTemperature);
  const diff = a.cupRating - b.cupRating;
  const pDrawBase = Math.max(
    0.13,
    Math.min(0.36, params.drawRate + (a.drawBias + b.drawBias) * 0.4)
  );
  const pDraw90 = Math.max(0.11, pDrawBase * Math.exp(-(diff * diff) / 390));
  const pWinA90 = (1 - pDraw90) / (1 + Math.exp(-diff / effScale));
  const pETPenA = Math.max(
    0.15,
    Math.min(
      0.85,
      1 / (1 + Math.exp(-diff / (effScale * 1.9))) + (a.shootoutEdge - b.shootoutEdge)
    )
  );
  return Math.max(0.02, Math.min(0.98, pWinA90 + pDraw90 * pETPenA));
}

function playSingleKnockoutTie(
  ratingA: number,
  ratingB: number,
  infoA: CupClubRatingInfo,
  infoB: CupClubRatingInfo,
  params: ModelHyperparams,
  effScale: number,
  matchChaosSigma: number,
  rng: () => number
): boolean {
  const matchShock = (sampleGaussian(rng) - sampleGaussian(rng)) * matchChaosSigma * 0.7071;
  const diff = ratingA - ratingB + matchShock;
  const pDrawBase = Math.max(
    0.13,
    Math.min(0.36, params.drawRate + (infoA.drawBias + infoB.drawBias) * 0.4)
  );
  const pDraw90 = Math.max(0.11, pDrawBase * Math.exp(-(diff * diff) / 390));
  const pWinA90 = (1 - pDraw90) / (1 + Math.exp(-diff / effScale));
  const r = rng();
  if (r < pWinA90) return true;
  if (r < pWinA90 + pDraw90) {
    const pETPenA = Math.max(
      0.15,
      Math.min(
        0.85,
        1 / (1 + Math.exp(-diff / (effScale * 1.9))) +
          (infoA.shootoutEdge - infoB.shootoutEdge)
      )
    );
    return rng() < pETPenA;
  }
  return false;
}

/**
 * Generates paired remaining fixtures inside a group given each team's remaining MP.
 * Handles both full unplayed groups (exact round-robin) and partial mid-group-stage tables.
 */
function buildGroupRemainingPairs(
  remMp: number[],
  legs: number,
  rng: () => number
): [number, number][] {
  const m = remMp.length;
  const allFull = remMp.every((v) => v === (m - 1) * legs);
  if (allFull) {
    const pairs: [number, number][] = [];
    for (let leg = 0; leg < legs; leg++) {
      for (let i = 0; i < m; i++) {
        for (let j = i + 1; j < m; j++) {
          pairs.push([i, j]);
        }
      }
    }
    return pairs;
  }

  // Greedy randomized degree-matching for partial group tables
  const pairs: [number, number][] = [];
  const need = [...remMp];
  const pairCount = Array.from({ length: m }, () => new Int32Array(m));
  let guard = 0;

  while (guard++ < 64) {
    const active: number[] = [];
    for (let i = 0; i < m; i++) {
      if (need[i] > 0) active.push(i);
    }
    if (active.length < 2) break;

    // Pick highest-remaining-need club first (randomized tie-break)
    active.sort((a, b) => need[b] - need[a] || (rng() - 0.5));
    const u = active[0];

    // Pick opponent with remaining need and fewest meetings so far
    const candidates = active.slice(1).filter((v) => pairCount[u][v] < legs);
    const pool = candidates.length > 0 ? candidates : active.slice(1);
    pool.sort(
      (a, b) =>
        pairCount[u][a] - pairCount[u][b] || need[b] - need[a] || (rng() - 0.5)
    );
    const v = pool[0];
    pairs.push([u, v]);
    pairCount[u][v]++;
    pairCount[v][u]++;
    need[u]--;
    need[v]--;
  }

  return pairs;
}

/* ============================================================================
 * 1. GROUP STAGE PREDICTOR (10,000× MONTE CARLO)
 * ========================================================================== */

export function simulateCustomGroupStage(
  state: AppState,
  groups: CupGroupTable[],
  competition: CupCompetitionId,
  options: {
    qualifiersPerGroup?: number;
    doubleRoundRobin?: boolean;
    simSeed?: number;
    simulations?: number;
    useSelfCalibration?: boolean;
  } = {}
): GroupStagePredictionResult {
  const {
    qualifiersPerGroup = 2,
    doubleRoundRobin = false,
    simSeed = 0,
    simulations = 10000,
    useSelfCalibration = true,
  } = options;

  const ctx = buildCupRatingContext(state, competition, useSelfCalibration);
  const { params, cupConfig, calibration, getRating } = ctx;
  const effScale = Math.max(5.5, cupConfig.logisticScale * cupConfig.probTemperature);
  const matchChaosSigma = Math.max(1.2, cupConfig.matchChaosSigma);
  const legs = doubleRoundRobin ? 2 : 1;

  const groupSummaries: GroupProjectionSummary[] = [];
  const allClubs: (GroupClubProjection & { groupName: string })[] = [];

  groups.forEach((grp, gIdx) => {
    const cleanRows = grp.rows
      .map((r, idx) => ({
        ...r,
        pos: r.pos || idx + 1,
        club: (cleanClubName(r.club, false) || r.club.trim().toUpperCase()),
      }))
      .filter((r) => r.club.length > 0);

    const m = cleanRows.length;
    if (m < 2) {
      groupSummaries.push({
        name: grp.name || `Group ${String.fromCharCode(65 + gIdx)}`,
        avgRating: 0,
        isGroupOfDeath: false,
        totalGroupMatches: 0,
        avgPlayed: 0,
        rows: [],
      });
      return;
    }

    const totalGroupMatches = Math.max(
      (m - 1) * legs,
      ...cleanRows.map((r) => Math.max(0, r.mp || 0))
    );
    const qualCut = Math.max(1, Math.min(m - 1, qualifiersPerGroup));

    const entries = cleanRows.map((r, idx) => {
      const info = getRating(r.club);
      const mp = Math.max(0, r.mp || 0);
      const pts = Math.max(0, r.pts || 0);
      const gd = parseStatNumber(r.gd) ?? 0;
      const rem = Math.max(0, totalGroupMatches - mp);

      // Mild live-form Bayesian nudge when group matches are already logged
      let liveCupRating = info.cupRating;
      if (mp > 0) {
        const ppg = pts / mp;
        const formSignal = (ppg - 1.38) * 3.8 + (gd / mp) * 1.15;
        const blend = mp / (mp + 6.5);
        liveCupRating = Math.max(
          46,
          Math.min(96, info.cupRating + Math.max(-4.5, Math.min(4.5, formSignal * blend)))
        );
      }

      const remFrac = rem / Math.max(1, totalGroupMatches);
      const simSigma = info.totalSigma * Math.sqrt(Math.max(0.05, remFrac));

      return {
        club: r.club,
        info,
        liveCupRating,
        simSigma,
        currentPos: idx + 1,
        currentMp: mp,
        currentPts: pts,
        currentGd: gd,
        remainingMp: rem,
      };
    });

    const seedHash =
      entries.reduce(
        (acc, e, idx) =>
          (acc * 31 + e.currentPts * 19 + e.currentMp * 13 + idx * 7 + e.club.charCodeAt(0)) | 0,
        4219 + gIdx * 997
      ) ^
      (simSeed * 104729 + (competition === 'ucl' ? 41 : 97));
    const rng = createRng(seedHash);

    const ptsSums = new Float64Array(m);
    const gdSums = new Float64Array(m);
    const posSums = new Float64Array(m);
    const posCounts = Array.from({ length: m }, () => new Uint32Array(m));
    const qualCounts = new Uint32Array(m);

    const simRatings = new Float64Array(m);
    const simPts = new Int32Array(m);
    const simGd = new Int32Array(m);
    const simTie = new Float64Array(m);
    const order = Array.from({ length: m }, (_, i) => i);

    const scheduleVariants = 32;
    const remMpArr = entries.map((e) => e.remainingMp);
    const schedules = Array.from({ length: scheduleVariants }, () =>
      buildGroupRemainingPairs(remMpArr, legs, rng)
    );

    for (let sim = 0; sim < simulations; sim++) {
      for (let i = 0; i < m; i++) {
        simPts[i] = entries[i].currentPts;
        simGd[i] = entries[i].currentGd;
        simRatings[i] =
          entries[i].remainingMp > 0
            ? Math.max(
                44,
                Math.min(98, entries[i].liveCupRating + sampleGaussian(rng) * entries[i].simSigma)
              )
            : entries[i].liveCupRating;
      }

      const pairs = schedules[sim % scheduleVariants];
      for (let p = 0; p < pairs.length; p++) {
        const i = pairs[p][0];
        const j = pairs[p][1];
        const shock = (sampleGaussian(rng) - sampleGaussian(rng)) * matchChaosSigma * 0.65;
        const diff = simRatings[i] - simRatings[j] + shock;
        const pDrawBase = Math.max(
          0.13,
          Math.min(0.36, params.drawRate + (entries[i].info.drawBias + entries[j].info.drawBias) * 0.4)
        );
        const pDraw = Math.max(0.11, pDrawBase * Math.exp(-(diff * diff) / 390));
        const pWinI = (1 - pDraw) / (1 + Math.exp(-diff / effScale));
        const r = rng();
        if (r < pWinI) {
          simPts[i] += 3;
          const mg = sampleWinGoalMargin(diff, rng);
          simGd[i] += mg;
          simGd[j] -= mg;
        } else if (r < pWinI + pDraw) {
          simPts[i] += 1;
          simPts[j] += 1;
        } else {
          simPts[j] += 3;
          const mg = sampleWinGoalMargin(-diff, rng);
          simGd[j] += mg;
          simGd[i] -= mg;
        }
      }

      for (let i = 0; i < m; i++) {
        ptsSums[i] += simPts[i];
        gdSums[i] += simGd[i];
        simTie[i] = rng() * 0.5;
      }

      order.sort(
        (a, b) => simPts[b] - simPts[a] || simGd[b] - simGd[a] || simTie[b] - simTie[a]
      );

      for (let rank = 0; rank < m; rank++) {
        const idx = order[rank];
        posSums[idx] += rank + 1;
        posCounts[idx][rank]++;
        if (rank < qualCut) qualCounts[idx]++;
      }
    }

    const projectedRows: GroupClubProjection[] = entries.map((e, i) => {
      const qualPct = Math.round((qualCounts[i] / simulations) * 1000) / 10;
      const posDistribution = Array.from(
        posCounts[i],
        (c) => Math.round((c / simulations) * 1000) / 10
      );
      return {
        club: e.club,
        tier: e.info.tier,
        cupRating: e.info.cupRating,
        currentPos: e.currentPos,
        currentMp: e.currentMp,
        currentPts: e.currentPts,
        currentGd: e.currentGd,
        remainingMp: e.remainingMp,
        expectedPos: 0,
        meanPos: Math.round((posSums[i] / simulations) * 10) / 10,
        expectedPts: Math.round((ptsSums[i] / simulations) * 10) / 10,
        expectedGd: Math.round((gdSums[i] / simulations) * 10) / 10,
        winGroupPct: posDistribution[0] ?? 0,
        qualifyPct: qualPct,
        eliminatedPct: Math.max(0, Math.round((100 - qualPct) * 10) / 10),
        posDistribution,
      };
    });

    projectedRows.sort(
      (a, b) =>
        b.qualifyPct - a.qualifyPct ||
        b.expectedPts - a.expectedPts ||
        b.expectedGd - a.expectedGd ||
        a.meanPos - b.meanPos
    );
    projectedRows.forEach((r, i) => {
      r.expectedPos = i + 1;
    });

    const avgRating =
      Math.round(
        (entries.reduce((acc, e) => acc + e.info.cupRating, 0) / Math.max(1, m)) * 10
      ) / 10;
    const avgPlayed =
      Math.round(
        (entries.reduce((acc, e) => acc + e.currentMp, 0) / Math.max(1, m)) * 10
      ) / 10;
    const groupName = grp.name || `Group ${String.fromCharCode(65 + gIdx)}`;

    groupSummaries.push({
      name: groupName,
      avgRating,
      isGroupOfDeath: false,
      totalGroupMatches,
      avgPlayed,
      rows: projectedRows,
    });

    projectedRows.forEach((r) => allClubs.push({ ...r, groupName }));
  });

  // Mark Group of Death when at least 2 groups exist
  if (groupSummaries.length >= 2) {
    let hardestIdx = 0;
    for (let i = 1; i < groupSummaries.length; i++) {
      if (groupSummaries[i].avgRating > groupSummaries[hardestIdx].avgRating) {
        hardestIdx = i;
      }
    }
    if (groupSummaries[hardestIdx].avgRating > 0) {
      groupSummaries[hardestIdx].isGroupOfDeath = true;
    }
  }

  allClubs.sort(
    (a, b) =>
      b.qualifyPct - a.qualifyPct ||
      b.winGroupPct - a.winGroupPct ||
      b.expectedPts - a.expectedPts
  );

  return {
    competition,
    qualifiersPerGroup,
    doubleRoundRobin,
    simulations,
    totalClubs: allClubs.length,
    groups: groupSummaries,
    allClubs,
    calibration,
  };
}

/* ============================================================================
 * 2. KNOCKOUTS PREDICTOR (10,000× MONTE CARLO WITH WHAT-IF LOCKS)
 * ========================================================================== */

const ROUND_ORDER_CODES: CupRoundCode[] = ['R32', 'R16', 'QF', 'SF', 'F'];
const ROUND_LABELS: Record<CupRoundCode, string> = {
  PRELIM: 'Preliminary',
  R32: 'Round of 32',
  R16: 'Round of 16',
  QF: 'Quarter-Finals',
  SF: 'Semi-Finals',
  F: 'Final',
};

function roundCodeForMatchCount(matchCount: number): CupRoundCode {
  if (matchCount >= 16) return 'R32';
  if (matchCount >= 8) return 'R16';
  if (matchCount >= 4) return 'QF';
  if (matchCount >= 2) return 'SF';
  return 'F';
}

/**
 * Normalizes any bracket into a clean power-of-2 tree from its opening round down to the Final.
 */
export function normalizeKnockoutRounds(rawRounds: CupBracketRound[]): CupBracketRound[] {
  if (!rawRounds || rawRounds.length === 0) return [];
  const first = rawRounds[0];
  const baseMatchCount = Math.max(1, first.matches.length);
  // Nearest power of 2 >= baseMatchCount (capped at 16 matches = R32)
  let openMatches = 1;
  while (openMatches < baseMatchCount && openMatches < 16) openMatches *= 2;

  const totalRounds = Math.round(Math.log2(openMatches)) + 1;
  const out: CupBracketRound[] = [];

  for (let r = 0; r < totalRounds; r++) {
    const count = openMatches >> r;
    const srcRound = rawRounds[r];
    const code = srcRound?.code || roundCodeForMatchCount(count);
    const label = srcRound?.label || ROUND_LABELS[code];
    const matches: CupBracketMatch[] = [];

    for (let m = 0; m < count; m++) {
      const src = srcRound?.matches[m];
      matches.push({
        id: src?.id || `${code}_${m + 1}`,
        homeClub: src?.homeClub ? cleanClubName(src.homeClub, false) || '' : '',
        awayClub: src?.awayClub ? cleanClubName(src.awayClub, false) || '' : '',
        homeScore: src?.homeScore ?? '',
        awayScore: src?.awayScore ?? '',
        isBye: Boolean(src?.isBye),
        winnerSide: src?.winnerSide ?? null,
        decidedBy: src?.decidedBy,
        penScore: src?.penScore,
      });
    }
    out.push({ code, label, matches });
  }
  return out;
}

export function simulateCustomKnockoutBracket(
  state: AppState,
  rawRounds: CupBracketRound[],
  competition: CupCompetitionId,
  options: {
    lockedWinners?: Record<string, 'home' | 'away'>;
    simSeed?: number;
    simulations?: number;
    useSelfCalibration?: boolean;
  } = {}
): KnockoutPredictionResult {
  const {
    lockedWinners = {},
    simSeed = 0,
    simulations = 10000,
    useSelfCalibration = true,
  } = options;

  const ctx = buildCupRatingContext(state, competition, useSelfCalibration);
  const { params, cupConfig, calibration, getRating } = ctx;
  const effScale = Math.max(5.5, cupConfig.logisticScale * cupConfig.probTemperature);
  const matchChaosSigma = Math.max(1.2, cupConfig.matchChaosSigma);

  const rounds = normalizeKnockoutRounds(rawRounds);
  if (rounds.length === 0) {
    return {
      competition,
      simulations,
      totalClubs: 0,
      startRoundCode: 'QF',
      rounds: [],
      clubOdds: [],
      mostLikelyFinal: null,
      calibration,
    };
  }

  // Register every unique club in the bracket
  const clubList: string[] = [];
  const clubIndexMap = new Map<string, number>();
  const registerClub = (name: string): number => {
    const clean = cleanClubName(name, true);
    if (!clean || clean === 'BYE' || clean === 'TBD') return -1;
    const existing = clubIndexMap.get(clean);
    if (existing !== undefined) return existing;
    const idx = clubList.length;
    clubList.push(clean);
    clubIndexMap.set(clean, idx);
    return idx;
  };

  rounds.forEach((rd) => {
    rd.matches.forEach((m) => {
      registerClub(m.homeClub);
      registerClub(m.awayClub);
    });
  });

  const n = clubList.length;
  const infos = clubList.map((c) => getRating(c));
  const numRounds = rounds.length;

  // Counters per round & match
  const roundReachCounts = rounds.map(() => new Uint32Array(n));
  const winCounts = new Uint32Array(n);
  const matchHomeClubCounts: Map<number, number>[][] = rounds.map((rd) =>
    rd.matches.map(() => new Map<number, number>())
  );
  const matchAwayClubCounts: Map<number, number>[][] = rounds.map((rd) =>
    rd.matches.map(() => new Map<number, number>())
  );
  const matchHomeWinCounts: Uint32Array[] = rounds.map((rd) => new Uint32Array(rd.matches.length));
  const matchAwayWinCounts: Uint32Array[] = rounds.map((rd) => new Uint32Array(rd.matches.length));
  const finalPairCounts = new Map<string, number>();

  // Compute deterministic clubs & elimination status from logged/locked matches
  const deterministicWinners: (number | -1)[][] = rounds.map((rd) =>
    rd.matches.map(() => -1)
  );
  const deterministicHome: (number | -1)[][] = rounds.map((rd) =>
    rd.matches.map((m) => registerClub(m.homeClub))
  );
  const deterministicAway: (number | -1)[][] = rounds.map((rd) =>
    rd.matches.map((m) => registerClub(m.awayClub))
  );
  const eliminatedSet = new Set<number>();
  let deterministicChampion = -1;

  for (let r = 0; r < numRounds; r++) {
    const rd = rounds[r];
    for (let m = 0; m < rd.matches.length; m++) {
      const match = rd.matches[m];
      let h = deterministicHome[r][m];
      let a = deterministicAway[r][m];
      if (r > 0) {
        const feedH = deterministicWinners[r - 1][m * 2];
        const feedA = deterministicWinners[r - 1][m * 2 + 1];
        if (feedH !== -1) h = feedH;
        if (feedA !== -1) a = feedA;
        deterministicHome[r][m] = h;
        deterministicAway[r][m] = a;
      }

      const forced = lockedWinners[match.id] ?? match.winnerSide;
      let winIdx = -1;
      if (match.isBye || (h !== -1 && a === -1 && r === 0)) {
        winIdx = h !== -1 ? h : a;
      } else if (h === -1 && a !== -1 && r === 0) {
        winIdx = a;
      } else if (forced === 'home' && h !== -1) {
        winIdx = h;
        if (a !== -1) eliminatedSet.add(a);
      } else if (forced === 'away' && a !== -1) {
        winIdx = a;
        if (h !== -1) eliminatedSet.add(h);
      }
      deterministicWinners[r][m] = winIdx;
      if (r === numRounds - 1 && winIdx !== -1) {
        deterministicChampion = winIdx;
      }
    }
  }

  // Run 10,000 Monte Carlo simulations
  const seedHash =
    clubList.reduce((acc, c, idx) => (acc * 31 + c.charCodeAt(0) * (idx + 3)) | 0, 7919) ^
    (simSeed * 104729 +
      Object.keys(lockedWinners).length * 911 +
      (competition === 'ucl' ? 23 : 67));
  const rng = createRng(seedHash);
  const simRatings = new Float64Array(n);
  const simSlotWinner: Int32Array[] = rounds.map((rd) => new Int32Array(rd.matches.length));

  for (let sim = 0; sim < simulations; sim++) {
    for (let i = 0; i < n; i++) {
      simRatings[i] = Math.max(
        44,
        Math.min(98, infos[i].cupRating + sampleGaussian(rng) * infos[i].totalSigma)
      );
    }

    for (let r = 0; r < numRounds; r++) {
      const rd = rounds[r];
      for (let m = 0; m < rd.matches.length; m++) {
        const match = rd.matches[m];
        const h =
          r === 0
            ? deterministicHome[0][m]
            : deterministicHome[r][m] !== -1
            ? deterministicHome[r][m]
            : simSlotWinner[r - 1][m * 2];
        const a =
          r === 0
            ? deterministicAway[0][m]
            : deterministicAway[r][m] !== -1
            ? deterministicAway[r][m]
            : simSlotWinner[r - 1][m * 2 + 1];

        if (h !== -1) {
          roundReachCounts[r][h]++;
          const map = matchHomeClubCounts[r][m];
          map.set(h, (map.get(h) || 0) + 1);
        }
        if (a !== -1) {
          roundReachCounts[r][a]++;
          const map = matchAwayClubCounts[r][m];
          map.set(a, (map.get(a) || 0) + 1);
        }

        if (r === numRounds - 1 && h !== -1 && a !== -1) {
          const key = h < a ? `${h}|${a}` : `${a}|${h}`;
          finalPairCounts.set(key, (finalPairCounts.get(key) || 0) + 1);
        }

        const forced = lockedWinners[match.id] ?? match.winnerSide;
        let winner = -1;
        if (h !== -1 && a === -1) {
          winner = h;
          matchHomeWinCounts[r][m]++;
        } else if (a !== -1 && h === -1) {
          winner = a;
          matchAwayWinCounts[r][m]++;
        } else if (h !== -1 && a !== -1) {
          if (forced === 'home') {
            winner = h;
            matchHomeWinCounts[r][m]++;
          } else if (forced === 'away') {
            winner = a;
            matchAwayWinCounts[r][m]++;
          } else {
            const homeWon = playSingleKnockoutTie(
              simRatings[h],
              simRatings[a],
              infos[h],
              infos[a],
              params,
              effScale,
              matchChaosSigma,
              rng
            );
            if (homeWon) {
              winner = h;
              matchHomeWinCounts[r][m]++;
            } else {
              winner = a;
              matchAwayWinCounts[r][m]++;
            }
          }
        }

        simSlotWinner[r][m] = winner;
        if (r === numRounds - 1 && winner !== -1) {
          winCounts[winner]++;
        }
      }
    }
  }

  // Build projected rounds
  const pickTopClub = (counts: Map<number, number>): { club: string; pct: number; idx: number } => {
    let bestIdx = -1;
    let bestCnt = 0;
    counts.forEach((cnt, idx) => {
      if (cnt > bestCnt) {
        bestCnt = cnt;
        bestIdx = idx;
      }
    });
    return {
      club: bestIdx !== -1 ? clubList[bestIdx] : '',
      pct: bestIdx !== -1 ? Math.round((bestCnt / simulations) * 1000) / 10 : 0,
      idx: bestIdx,
    };
  };

  const projectedRounds: KnockoutRoundProjection[] = rounds.map((rd, r) => ({
    code: rd.code,
    label: rd.label,
    matches: rd.matches.map((match, m) => {
      const detH = deterministicHome[r][m];
      const detA = deterministicAway[r][m];
      const topH = pickTopClub(matchHomeClubCounts[r][m]);
      const topA = pickTopClub(matchAwayClubCounts[r][m]);

      const homeWinPct = Math.round((matchHomeWinCounts[r][m] / simulations) * 1000) / 10;
      const awayWinPct = Math.round((matchAwayWinCounts[r][m] / simulations) * 1000) / 10;

      const resolvedH = detH !== -1 ? detH : topH.idx;
      const resolvedA = detA !== -1 ? detA : topA.idx;

      return {
        matchId: match.id,
        roundCode: rd.code,
        roundIdx: r,
        matchIdx: m,
        isBye: match.isBye || (r === 0 && ((detH !== -1 && detA === -1) || (detA !== -1 && detH === -1))),
        lockedWinner: lockedWinners[match.id] ?? null,
        loggedWinner: match.winnerSide,
        homeClub: detH !== -1 ? clubList[detH] : '',
        awayClub: detA !== -1 ? clubList[detA] : '',
        homeScore: match.homeScore,
        awayScore: match.awayScore,
        projectedHomeClub: detH !== -1 ? clubList[detH] : topH.club,
        projectedHomeReachPct: detH !== -1 ? 100 : topH.pct,
        projectedAwayClub: detA !== -1 ? clubList[detA] : topA.club,
        projectedAwayReachPct: detA !== -1 ? 100 : topA.pct,
        homeWinPct,
        awayWinPct,
        homeRating: resolvedH !== -1 ? infos[resolvedH].cupRating : null,
        awayRating: resolvedA !== -1 ? infos[resolvedA].cupRating : null,
      };
    }),
  }));

  // Map round codes to index for per-club advancement percentages
  const roundIdxByCode = new Map<CupRoundCode, number>();
  rounds.forEach((rd, idx) => roundIdxByCode.set(rd.code, idx));
  const pctFor = (clubIdx: number, code: CupRoundCode): number => {
    const rIdx = roundIdxByCode.get(code);
    if (rIdx === undefined) return 0;
    return Math.round((roundReachCounts[rIdx][clubIdx] / simulations) * 1000) / 10;
  };

  // Path difficulty: average cup rating of all other clubs on the same side of the bracket
  const halfMatches = Math.max(1, rounds[0].matches.length / 2);
  const clubHalf = new Map<number, number>();
  rounds[0].matches.forEach((_, m) => {
    const half = m < halfMatches ? 0 : 1;
    const h = deterministicHome[0][m];
    const a = deterministicAway[0][m];
    if (h !== -1) clubHalf.set(h, half);
    if (a !== -1) clubHalf.set(a, half);
  });

  const clubOdds: KnockoutClubOdds[] = clubList.map((club, i) => {
    const myHalf = clubHalf.get(i) ?? 0;
    const sameHalfRatings = clubList
      .map((_, j) => (j !== i && (clubHalf.get(j) ?? 0) === myHalf ? infos[j].cupRating : null))
      .filter((v): v is number => v !== null);
    const pathDifficulty =
      sameHalfRatings.length > 0
        ? Math.round(
            (sameHalfRatings.reduce((s, v) => s + v, 0) / sameHalfRatings.length) * 10
          ) / 10
        : infos[i].cupRating;

    const status: 'alive' | 'eliminated' | 'champion' =
      deterministicChampion === i
        ? 'champion'
        : eliminatedSet.has(i)
        ? 'eliminated'
        : 'alive';

    return {
      club,
      tier: infos[i].tier,
      cupRating: infos[i].cupRating,
      status,
      r32Pct: pctFor(i, 'R32'),
      r16Pct: pctFor(i, 'R16'),
      qfPct: pctFor(i, 'QF'),
      sfPct: pctFor(i, 'SF'),
      finalPct: pctFor(i, 'F'),
      winPct: Math.round((winCounts[i] / simulations) * 1000) / 10,
      pathDifficulty,
    };
  });

  clubOdds.sort(
    (a, b) =>
      b.winPct - a.winPct ||
      b.finalPct - a.finalPct ||
      b.sfPct - a.sfPct ||
      b.qfPct - a.qfPct ||
      b.cupRating - a.cupRating
  );

  // Most likely final matchup
  let bestFinalKey = '';
  let bestFinalCnt = 0;
  finalPairCounts.forEach((cnt, key) => {
    if (cnt > bestFinalCnt) {
      bestFinalCnt = cnt;
      bestFinalKey = key;
    }
  });
  let mostLikelyFinal: { clubA: string; clubB: string; probPct: number } | null = null;
  if (bestFinalKey) {
    const [idA, idB] = bestFinalKey.split('|').map(Number);
    mostLikelyFinal = {
      clubA: clubList[idA],
      clubB: clubList[idB],
      probPct: Math.round((bestFinalCnt / simulations) * 1000) / 10,
    };
  }

  return {
    competition,
    simulations,
    totalClubs: n,
    startRoundCode: rounds[0].code,
    rounds: projectedRounds,
    clubOdds,
    mostLikelyFinal,
    calibration,
  };
}

/* ============================================================================
 * 3. AUTO-DRAW, SEEDING & GROUP-TO-KNOCKOUT HANDOFF HELPERS
 * ========================================================================== */

/**
 * Returns ranked clubs available in the archive (ordered by calibrated Cup Rating).
 */
export function getRankedCupPool(
  state: AppState,
  competition: CupCompetitionId,
  useSelfCalibration = true
): CupClubRatingInfo[] {
  const ctx = buildCupRatingContext(state, competition, useSelfCalibration);
  const latestLogged = getLatestLoggedSeasonIndex(state);
  const latestCompleted = getLatestCompletedSeasonIndex(state);
  const activeSeason = Math.max(0, Math.max(latestLogged, latestCompleted) + 1);
  const lineups = inferDivisionLineups(state, activeSeason);

  const clubSet = new Set<string>();
  lineups.eliteClubs.forEach((c) => clubSet.add(c.club));
  lineups.gellhornClubs.forEach((c) => clubSet.add(c.club));
  state.clubsData.forEach((raw) => {
    const c = cleanClubName(raw, true);
    if (c) clubSet.add(c);
  });

  return Array.from(clubSet)
    .map((c) => ctx.getRating(c))
    .sort((a, b) => b.cupRating - a.cupRating || a.club.localeCompare(b.club));
}

/**
 * Generates pot-seeded groups (e.g., 4×4 or 8×4) from the ranked club pool.
 */
export function generateAutoDrawnGroups(
  state: AppState,
  competition: CupCompetitionId,
  groupCount: number,
  groupSize: number,
  drawSeed = 1,
  useSelfCalibration = true
): CupGroupTable[] {
  const pool = getRankedCupPool(state, competition, useSelfCalibration);
  const totalNeeded = Math.min(pool.length, groupCount * groupSize);
  const selected = pool.slice(0, totalNeeded);
  const rng = createRng(drawSeed * 9973 + groupCount * 31 + groupSize * 17);

  const groups: CupGroupTable[] = Array.from({ length: groupCount }, (_, i) => ({
    name: `Group ${String.fromCharCode(65 + i)}`,
    rows: [],
  }));

  const numPots = Math.ceil(selected.length / groupCount);
  for (let pot = 0; pot < numPots; pot++) {
    const slice = selected.slice(pot * groupCount, (pot + 1) * groupCount);
    for (let i = slice.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = slice[i];
      slice[i] = slice[j];
      slice[j] = tmp;
    }
    slice.forEach((entry, idx) => {
      const row: CupGroupRow = {
        pos: groups[idx].rows.length + 1,
        club: entry.club,
        mp: 0,
        gd: '0',
        pts: 0,
        qualified: false,
      };
      groups[idx].rows.push(row);
    });
  }

  return groups;
}

/**
 * Standard tournament bracket seed order so #1 and #2 can only meet in the Final,
 * #1–#4 in Semi-Finals, etc.
 */
function buildStandardSeedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const nextSize = order.length * 2;
    const next: number[] = [];
    for (const s of order) {
      next.push(s, nextSize + 1 - s);
    }
    order = next;
  }
  return order;
}

/**
 * Generates a seeded or shuffled knockout bracket of size 4, 8, 16, or 32 from the ranked club pool.
 */
export function generateAutoSeededBracket(
  state: AppState,
  competition: CupCompetitionId,
  teamCount: 4 | 8 | 16 | 32,
  mode: 'seeded' | 'random' = 'seeded',
  drawSeed = 1,
  useSelfCalibration = true
): CupBracketRound[] {
  const pool = getRankedCupPool(state, competition, useSelfCalibration);
  const selected = pool.slice(0, teamCount).map((c) => c.club);
  while (selected.length < teamCount) selected.push('');

  let ordered: string[];
  if (mode === 'random') {
    ordered = [...selected];
    const rng = createRng(drawSeed * 7919 + teamCount * 53);
    for (let i = ordered.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = ordered[i];
      ordered[i] = ordered[j];
      ordered[j] = tmp;
    }
  } else {
    const seedOrder = buildStandardSeedOrder(teamCount);
    ordered = seedOrder.map((s) => selected[s - 1] ?? '');
  }

  const openMatches = teamCount / 2;
  const startCode = roundCodeForMatchCount(openMatches);
  const startIdx = Math.max(0, ROUND_ORDER_CODES.indexOf(startCode));
  const rounds: CupBracketRound[] = [];

  for (let r = startIdx; r < ROUND_ORDER_CODES.length; r++) {
    const code = ROUND_ORDER_CODES[r];
    const matchCount = openMatches >> (r - startIdx);
    const matches: CupBracketMatch[] = [];
    for (let m = 0; m < matchCount; m++) {
      const isOpening = r === startIdx;
      const homeClub = isOpening ? ordered[m * 2] || '' : '';
      const awayClub = isOpening ? ordered[m * 2 + 1] || '' : '';
      matches.push({
        id: `${code}_${m + 1}`,
        homeClub,
        awayClub,
        homeScore: '',
        awayScore: '',
        isBye: isOpening && Boolean(homeClub) !== Boolean(awayClub),
        winnerSide: null,
      });
    }
    rounds.push({ code, label: ROUND_LABELS[code], matches });
  }

  return rounds;
}

/**
 * Cross-seeds projected group qualifiers (1A vs 2B, 1C vs 2D, 1B vs 2A, 1D vs 2C, etc.)
 * directly into a Knockout Bracket ready for the Knockouts Predictor.
 */
export function buildKnockoutBracketFromGroups(
  result: GroupStagePredictionResult
): CupBracketRound[] {
  const validGroups = result.groups.filter((g) => g.rows.length > 0);
  if (validGroups.length === 0) return [];

  const qPer = Math.max(1, result.qualifiersPerGroup);
  const pairs: [string, string][] = [];

  if (qPer === 2 && validGroups.length >= 2 && validGroups.length % 2 === 0) {
    // Classic UEFA/World Cup cross-side pairing so teams from the same group only re-meet in the Final
    const leftSide: [string, string][] = [];
    const rightSide: [string, string][] = [];
    for (let i = 0; i < validGroups.length; i += 2) {
      const g1 = validGroups[i];
      const g2 = validGroups[i + 1];
      leftSide.push([g1.rows[0]?.club || '', g2.rows[1]?.club || '']);
      rightSide.push([g2.rows[0]?.club || '', g1.rows[1]?.club || '']);
    }
    pairs.push(...leftSide, ...rightSide);
  } else {
    // General qualifiers: rank qualifiers by expected performance & seed 1 vs N, 2 vs N-1...
    const qualifiers: { club: string; score: number }[] = [];
    validGroups.forEach((g) => {
      g.rows.slice(0, qPer).forEach((r, rankIdx) => {
        qualifiers.push({
          club: r.club,
          score: (10 - rankIdx) * 1000 + r.qualifyPct * 5 + r.expectedPts * 2 + r.cupRating,
        });
      });
    });
    qualifiers.sort((a, b) => b.score - a.score);
    let bracketSize = 2;
    while (bracketSize < qualifiers.length && bracketSize < 32) bracketSize *= 2;
    const seedOrder = buildStandardSeedOrder(bracketSize);
    for (let m = 0; m < bracketSize / 2; m++) {
      const sA = seedOrder[m * 2] - 1;
      const sB = seedOrder[m * 2 + 1] - 1;
      pairs.push([qualifiers[sA]?.club || '', qualifiers[sB]?.club || '']);
    }
  }

  let openMatches = 1;
  while (openMatches < pairs.length && openMatches < 16) openMatches *= 2;
  const startCode = roundCodeForMatchCount(openMatches);
  const startIdx = Math.max(0, ROUND_ORDER_CODES.indexOf(startCode));

  const rounds: CupBracketRound[] = [];
  for (let r = startIdx; r < ROUND_ORDER_CODES.length; r++) {
    const code = ROUND_ORDER_CODES[r];
    const matchCount = openMatches >> (r - startIdx);
    const matches: CupBracketMatch[] = [];
    for (let m = 0; m < matchCount; m++) {
      const isOpening = r === startIdx;
      const [h, a] = isOpening ? pairs[m] || ['', ''] : ['', ''];
      matches.push({
        id: `${code}_${m + 1}`,
        homeClub: h,
        awayClub: a,
        homeScore: '',
        awayScore: '',
        isBye: isOpening && Boolean(h) !== Boolean(a),
        winnerSide: null,
      });
    }
    rounds.push({ code, label: ROUND_LABELS[code], matches });
  }

  return rounds;
}

/**
 * Lists archived seasons that contain group stage tables or knockout rounds for quick loading.
 */
export function getArchivedCupPredictSources(
  state: AppState,
  competition: CupCompetitionId
): {
  seasonIndex: number;
  label: string;
  hasGroups: boolean;
  hasRounds: boolean;
  groupSummary: string;
  roundSummary: string;
}[] {
  const out: {
    seasonIndex: number;
    label: string;
    hasGroups: boolean;
    hasRounds: boolean;
    groupSummary: string;
    roundSummary: string;
  }[] = [];

  Object.values(state.cupTournaments ?? {}).forEach((arc) => {
    if (!arc || arc.competition !== competition) return;
    const hasGroups = Boolean(arc.groups && arc.groups.length > 0);
    const hasRounds = Boolean(arc.rounds && arc.rounds.length > 0);
    if (!hasGroups && !hasRounds) return;
    const grpTeams = (arc.groups ?? []).reduce((s, g) => s + g.rows.length, 0);
    const startCode = arc.rounds?.[0]?.code ?? '';
    out.push({
      seasonIndex: arc.seasonIndex,
      label: `Season ${arc.seasonIndex + 1}`,
      hasGroups,
      hasRounds,
      groupSummary: hasGroups ? `${arc.groups!.length} groups · ${grpTeams} constructors` : '',
      roundSummary: hasRounds ? `${startCode} → Final` : '',
    });
  });

  return out.sort((a, b) => b.seasonIndex - a.seasonIndex);
}
