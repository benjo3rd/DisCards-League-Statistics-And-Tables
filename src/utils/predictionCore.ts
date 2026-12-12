import type { AppState, CupSeasonArchive, LeagueId } from '../types';
import { cleanClubName, deriveClubCupResultFromArchive, parseStatNumber } from './analytics';

export type ClubOriginStatus = 'defending' | 'promoted' | 'relegated' | 'returning';

export interface RatingBreakdown {
  /** Base tier + recency-weighted season-normalized PPG contribution */
  leagueForm: number;
  /** Goal-difference dominance signal (GD/match) */
  gdSignal: number;
  /** Cross-division Cup Match Elo delta */
  cupElo: number;
  /** Major trophies & deep cup run pedigree */
  pedigree: number;
  /** Form trend + Pythagorean luck regression adjustment */
  momentum: number;
}

export interface CupFormatDescriptor {
  mode: 'groups_knockout' | 'tier_seeded_knockout' | 'open_knockout';
  groupCount: number;
  groupSize: number;
  qualifiersPerGroup: number;
  doubleRoundRobinGroups: boolean;
  /** Empirical share of Vice City Elite clubs in archived fields (0..1), null if unknown */
  empiricalEliteShare: number | null;
  label: string;
  sourceNote: string;
}

export interface LeagueExpertWeights {
  multiSeason: number;
  momentum: number;
  parity: number;
}

export interface CupExpertWeights {
  leaguePower: number;
  cupSpecialist: number;
  momentum: number;
  parity: number;
}

export interface CupCalibrationConfig {
  weights: CupExpertWeights;
  logisticScale: number;
  matchChaosSigma: number;
  tierGapScale: number;
  pedigreeScale: number;
  probTemperature: number;
  evaluatedSeasons: number;
  evaluatedMatches: number;
  baselineLogLoss: number | null;
  calibratedLogLoss: number | null;
  baselineWinnerBrier: number | null;
  calibratedWinnerBrier: number | null;
  winnerInTop5Rate: number;
}

export interface CupBacktestAudit {
  seasonIndex: number;
  cupType: 'heist' | 'sprunk';
  predictedFav: string;
  predictedFavWinPct: number;
  actualWinner: string;
  actualWinnerPredRank: number | null;
  actualWinnerWinPct: number | null;
  matchLogLoss: number | null;
}

export interface SeasonBacktestAudit {
  seasonIndex: number;
  league: LeagueId;
  predictedChamp: string;
  actualChamp: string;
  actualChampPredRank: number | null;
  ptsMae: number;
  rankMae: number;
  brierScore: number;
  top3Hits: number;
  relegationHits: number;
  clubCount: number;
}

export interface ProjectedLeagueRow {
  club: string;
  expectedPos: number;
  meanPos: number;
  expectedPts: number;
  powerRating: number;
  /** Bayesian Glicko-style rating uncertainty (±σ) */
  ratingUncertainty: number;
  ratingBreakdown: RatingBreakdown;
  formDelta: number;
  origin: ClubOriginStatus;
  lastSeasonPos: number | null;
  lastSeasonTier: LeagueId | null;
  lastSeasonPts: number | null;
  titlePct: number;
  top3Pct: number;
  top6Pct: number;
  relegationPct: number;
  /** Exact probability (%) of finishing in position index+1 (length === leagueSize) */
  posDistribution: number[];
  /** Populated only when previewing a historical season that already has results */
  actualPos: number | null;
  actualPts: number | null;
}

export interface ProjectedCupRow {
  club: string;
  tier: LeagueId;
  powerRating: number;
  cupRating: number;
  ratingUncertainty: number;
  cupEloDelta: number;
  winPct: number;
  finalPct: number;
  semiPct: number;
  quarterPct: number;
  priorWins: number;
  priorFinals: number;
  isDefending: boolean;
  actualResult: 'winner' | 'runner_up' | null;
}

export interface PowerRankingEntry {
  overallRank: number;
  club: string;
  tier: LeagueId;
  origin: ClubOriginStatus;
  powerRating: number;
  ratingUncertainty: number;
  ratingBreakdown: RatingBreakdown;
  formDelta: number;
  expectedDivisionPos: number;
  expectedPts: number;
  lastSeasonPos: number | null;
  lastSeasonTier: LeagueId | null;
  lastSeasonPts: number | null;
  eliteTitles: number;
  heistWins: number;
  sprunkWins: number;
  gellhornTitles: number;
}

export interface OverUnderEntry {
  club: string;
  seasonsEvaluated: number;
  expectedPos: number;
  actualPos: number;
  posDelta: number;
  expectedPts: number;
  actualPts: number;
  ptsDelta: number;
  avgPtsDelta: number;
  avgPosDelta: number;
  bestSeasonIndex: number | null;
  bestSeasonPtsDelta: number | null;
  worstSeasonIndex: number | null;
  worstSeasonPtsDelta: number | null;
}

export interface OverUnderResult {
  league: LeagueId;
  eligibleSeasons: number[];
  resolvedScope: 'all' | number;
  entries: OverUnderEntry[];
  overachievers: OverUnderEntry[];
  underachievers: OverUnderEntry[];
}

export interface ModelHyperparams {
  recencyDecay: number;
  trophyDecay: number;
  priorWeight: number;
  ppgWeight: number;
  gdWeight: number;
  tierGap: number;
  pedigreeWeight: number;
  cupEloWeight: number;
  formMomentumWeight: number;
  /** Luck regression weight on (actualPPG - gdImpliedPPG): negative = mean reversion, positive = clinical persistence */
  reversionWeight: number;
  /** Archive-fitted PPG gained per +1.0 Goal Difference per match (default 0.56) */
  gdToPpgSlope: number;
  logisticScale: number;
  /** Hierarchical per-season latent team-strength shock standard deviation */
  seasonVolatility: number;
  drawRate: number;
  promotedBoost: number;
  relegatedPenalty: number;
  /** Learned sensitivity of promotion/relegation adjustment to finish margin & prior Elite pedigree */
  transitionMarginScale: number;
  heistLogisticScale: number;
  sprunkLogisticScale: number;
  cupPedigreeScale: number;
  /** Independent per-match knockout/group chaos shock σ for Leonida State Heist */
  heistMatchChaos: number;
  /** Independent per-match knockout chaos shock σ for Sprunk Cup */
  sprunkMatchChaos: number;
  /** Learned fraction of league tierGap that actually applies in Heist / Sprunk */
  heistTierGapScale: number;
  sprunkTierGapScale: number;
  /** Learned probability sharpness temperature (>1 flattens overconfident favorites) */
  leagueProbTemp: number;
  heistProbTemp: number;
  sprunkProbTemp: number;
}

export const DEFAULT_LEAGUE_EXPERT_WEIGHTS: LeagueExpertWeights = {
  multiSeason: 0.62,
  momentum: 0.24,
  parity: 0.14,
};

export const DEFAULT_CUP_EXPERT_WEIGHTS: CupExpertWeights = {
  leaguePower: 0.34,
  cupSpecialist: 0.30,
  momentum: 0.16,
  parity: 0.20,
};

export const DEFAULT_MODEL_HYPERPARAMS: ModelHyperparams = {
  recencyDecay: 0.64,
  trophyDecay: 0.72,
  priorWeight: 0.62,
  ppgWeight: 8.8,
  gdWeight: 4.1,
  tierGap: 7.4,
  pedigreeWeight: 0.28,
  cupEloWeight: 0.24,
  formMomentumWeight: 0.1,
  reversionWeight: -1.4,
  gdToPpgSlope: 0.56,
  logisticScale: 10.6,
  seasonVolatility: 2.8,
  drawRate: 0.26,
  promotedBoost: 1.0,
  relegatedPenalty: 0.6,
  transitionMarginScale: 0.75,
  heistLogisticScale: 12.2,
  sprunkLogisticScale: 14.2,
  cupPedigreeScale: 0.95,
  heistMatchChaos: 4.2,
  sprunkMatchChaos: 5.0,
  heistTierGapScale: 0.72,
  sprunkTierGapScale: 0.65,
  leagueProbTemp: 1.0,
  heistProbTemp: 1.12,
  sprunkProbTemp: 1.18,
};

export interface CalibratedParamDelta {
  key: keyof ModelHyperparams;
  label: string;
  defaultValue: number;
  learnedValue: number;
  decimals: number;
  suffix?: string;
}

export interface ModelCalibrationSummary {
  enabled: boolean;
  isCalibrated: boolean;
  cutoffSeasonIndex: number;
  evaluatedSeasons: number;
  evaluatedClubSeasons: number;
  evaluatedCupSamples: number;
  empiricalDrawRate: number | null;
  empiricalGdToPpgSlope: number | null;
  gdToPpgR2: number | null;
  baselinePtsMae: number;
  calibratedPtsMae: number;
  baselinePtsRmse: number;
  calibratedPtsRmse: number;
  baselineRankMae: number;
  calibratedRankMae: number;
  baselineSpearman: number;
  calibratedSpearman: number;
  /** Combined probabilistic Brier Score across Title / Top-3 / Relegation (lower is sharper & better calibrated) */
  baselineBrier: number;
  calibratedBrier: number;
  /** Out-of-sample Top-3 hit accuracy (%) */
  top3HitRate: number;
  /** Out-of-sample Relegation hit accuracy (%) */
  relegationHitRate: number;
  /** % of past seasons where the eventual champion ranked inside the pre-season Top 3 */
  champInTop3Rate: number;
  /** Out-of-sample Cup knockout log-loss (lower is better) */
  baselineCupLogLoss: number | null;
  calibratedCupLogLoss: number | null;
  errorReductionPct: number;
  brierReductionPct: number;
  params: ModelHyperparams;
  leagueWeights: LeagueExpertWeights;
  heistConfig: CupCalibrationConfig;
  sprunkConfig: CupCalibrationConfig;
  paramDeltas: CalibratedParamDelta[];
  insights: string[];
  seasonAudit: SeasonBacktestAudit[];
  cupAudit: CupBacktestAudit[];
}

export type SeasonLifecycleStatus = 'upcoming' | 'in_progress' | 'completed';

export interface SeasonCompletionInfo {
  seasonIndex: number;
  hasElite: boolean;
  hasGellhorn: boolean;
  hasHeist: boolean;
  hasSprunk: boolean;
  hasAnyActivity: boolean;
  completedCount: number;
  isComplete: boolean;
  status: SeasonLifecycleStatus;
}

export interface PreSeasonForecastResult {
  hasEnoughData: boolean;
  targetSeasonIndex: number;
  targetSeasonLabel: string;
  isUpcomingSeason: boolean;
  latestLoggedSeasonIndex: number;
  availableTargetSeasons: number[];
  targetCompletion: SeasonCompletionInfo;
  seasonCompletions: Record<number, SeasonCompletionInfo>;
  simulations: number;
  eliteMatchesPerSeason: number;
  gellhornMatchesPerSeason: number;
  eliteTable: ProjectedLeagueRow[];
  gellhornTable: ProjectedLeagueRow[];
  powerRankings: PowerRankingEntry[];
  heistOdds: ProjectedCupRow[];
  sprunkOdds: ProjectedCupRow[];
  heistFormat: CupFormatDescriptor;
  sprunkFormat: CupFormatDescriptor;
  eliteSourceNote: string;
  gellhornSourceNote: string;
  actualHeistWinner: string | null;
  actualSprunkWinner: string | null;
  calibration: ModelCalibrationSummary;
}

export interface MidSeasonProjectedRow {
  club: string;
  currentPos: number;
  currentMp: number;
  remainingMp: number;
  currentPts: number;
  currentGd: number;
  preSeasonPos: number | null;
  preSeasonPts: number | null;
  expectedPos: number;
  /** Positive = projected to finish higher than Pre-Season expectation */
  vsPreSeasonSwing: number | null;
  /** Positive = projected to climb from Current mid-season standing */
  fromCurrentSwing: number;
  meanPos: number;
  expectedPts: number;
  projectedRemainingPts: number;
  livePower: number;
  preSeasonPower: number;
  /** Posterior live uncertainty (±σ) that shrinks as remaining matches approach 0 */
  liveUncertainty: number;
  preSeasonUncertainty: number;
  titlePct: number;
  top3Pct: number;
  top6Pct: number;
  relegationPct: number;
  posDistribution: number[];
}

export interface MidSeasonForecastResult {
  league: LeagueId;
  totalTeams: number;
  seasonMatches: number;
  avgPlayed: number;
  avgRemaining: number;
  completionPct: number;
  simulations: number;
  rows: MidSeasonProjectedRow[];
  calibration: ModelCalibrationSummary;
}

export interface HistoricalSeasonRecord {
  seasonIndex: number;
  tier: LeagueId;
  pos: number;
  totalTeams: number;
  mp: number;
  w: number;
  d: number;
  l: number;
  pts: number;
  ppg: number;
  seasonMeanPpg: number;
  gdPerMatch: number;
  seasonMeanGd: number;
  source: 'fulltable' | 'legacy';
}

export interface SeasonTrophyEvent {
  seasonIndex: number;
  majorWeight: number;
  heistWeight: number;
  sprunkWeight: number;
}

export interface ClubProfile {
  club: string;
  history: HistoricalSeasonRecord[];
  trophyEvents: SeasonTrophyEvent[];
  eliteTitles: number;
  gellhornTitles: number;
  heistWins: number;
  heistFinals: number;
  heistSemis: number;
  sprunkWins: number;
  sprunkFinals: number;
  sprunkSemis: number;
  /** Cross-division chronological Cup Match Elo delta centered around 0 */
  cupEloDelta: number;
  /** Pure decoupled Leonida State Heist Elo delta (never overwritten by league PPG) */
  heistEloDelta: number;
  /** Pure decoupled Sprunk Cup Elo delta (never overwritten by league PPG) */
  sprunkEloDelta: number;
  /** Heist group-stage survival tracking (catches league giants who get grouped) */
  heistGroupApps: number;
  heistGroupQuals: number;
  /** Pure knockout tie W-L records per competition */
  heistKoWins: number;
  heistKoLosses: number;
  sprunkKoWins: number;
  sprunkKoLosses: number;
  /** Cross-tier / underdog upset performance delta */
  giantKillerDelta: number;
  /** Fast-decaying 1-2 season cup form momentum */
  recentHeistMomentum: number;
  recentSprunkMomentum: number;
  cupMatchesPlayed: number;
  shootoutWins: number;
  shootoutPlayed: number;
  /** Per-club Bayesian-shrunk draw rate bias relative to league average */
  drawBias: number;
  /** Computed dynamically during scoring using params.trophyDecay */
  recentHeistScore: number;
  recentSprunkScore: number;
  recentMajorScore: number;
  basePower: number;
  /** Fast-decaying last 1-2 seasons league momentum + underlying GD score */
  recentLeaguePower: number;
  /** Glicko-style rating uncertainty (±σ) */
  ratingUncertainty: number;
  ratingBreakdown: RatingBreakdown;
  formDelta: number;
}

/** Fast, deterministic Mulberry32 PRNG */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box-Muller standard normal sample N(0, 1) */
export function sampleGaussian(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/** Fast accurate standard Normal CDF Φ(z) (Abramowitz-Stegun 7.1.26, error < 1.5e-7) */
export function normalCdf(z: number): number {
  if (z <= -8) return 0;
  if (z >= 8) return 1;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
    t;
  const erf = 1 - poly * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

export function parseIntSafe(val: string | number | undefined): number {
  return parseInt(String(val ?? '').replace('+', '').trim(), 10) || 0;
}

export function getSeasonCompletionInfo(
  state: AppState,
  seasonIndex: number
): SeasonCompletionInfo {
  const hasElite = Boolean(
    state.premierData[seasonIndex]?.[1]?.trim() ||
      state.fullTables?.[`premier_${seasonIndex}`]?.rows?.length
  );
  const hasGellhorn = Boolean(
    state.championshipData[seasonIndex]?.[1]?.trim() ||
      state.fullTables?.[`championship_${seasonIndex}`]?.rows?.length
  );
  const hasHeist = Boolean(state.uclData[seasonIndex]?.[1]?.trim());
  const hasSprunk = Boolean(state.cupData[seasonIndex]?.[1]?.trim());
  const hasRel = Boolean(state.relegationData[seasonIndex]?.[1]?.trim());
  const hasUclArc = Boolean(
    state.cupTournaments?.[`ucl_${seasonIndex}`]?.rounds?.length ||
      state.cupTournaments?.[`ucl_${seasonIndex}`]?.groups?.length
  );
  const hasCupArc = Boolean(
    state.cupTournaments?.[`cup_${seasonIndex}`]?.rounds?.length ||
      state.cupTournaments?.[`cup_${seasonIndex}`]?.groups?.length
  );

  const completedCount =
    (hasElite ? 1 : 0) + (hasGellhorn ? 1 : 0) + (hasHeist ? 1 : 0) + (hasSprunk ? 1 : 0);
  const isComplete = completedCount === 4;
  const hasAnyActivity =
    completedCount > 0 || hasRel || hasUclArc || hasCupArc;
  const status: SeasonLifecycleStatus = isComplete
    ? 'completed'
    : hasAnyActivity
      ? 'in_progress'
      : 'upcoming';

  return {
    seasonIndex,
    hasElite,
    hasGellhorn,
    hasHeist,
    hasSprunk,
    hasAnyActivity,
    completedCount,
    isComplete,
    status,
  };
}

/**
 * Returns the highest season index where all 4 competitions (Vice City Elite,
 * Port Gellhorn Regional, Leonida State Heist, and Sprunk Cup) are logged.
 * Falls back to the highest season with a league result only if no season in
 * the archive has all 4 competitions logged yet.
 */
export function getLatestCompletedSeasonIndex(state: AppState): number {
  let latestComplete = -1;
  let latestLeague = -1;
  for (let i = 0; i < 100; i++) {
    const info = getSeasonCompletionInfo(state, i);
    if (info.isComplete) {
      latestComplete = i;
    }
    if (info.hasElite || info.hasGellhorn) {
      latestLeague = i;
    }
  }
  return latestComplete >= 0 ? latestComplete : latestLeague;
}

export function getLatestLoggedSeasonIndex(state: AppState): number {
  let latest = -1;
  for (let i = 0; i < 100; i++) {
    if (getSeasonCompletionInfo(state, i).hasAnyActivity) {
      latest = i;
    }
  }
  return latest;
}

export function getRelegatedFromSeason(state: AppState, seasonIndex: number): string[] {
  const out: string[] = [];
  const add = (name: string | undefined) => {
    const c = cleanClubName(name, false);
    if (c && !out.includes(c)) out.push(c);
  };

  const relRow = state.relegationData[seasonIndex];
  if (relRow) {
    add(relRow[1]);
    add(relRow[8]);
    add(relRow[15]);
  }
  if (out.length < 3) {
    const full = state.fullTables?.[`premier_${seasonIndex}`];
    if (full && full.rows.length >= 6) {
      const sorted = [...full.rows].sort((a, b) => a.pos - b.pos);
      sorted.slice(-3).forEach((r) => add(r.club));
    }
  }
  return out.slice(0, 3);
}

export function getPromotedFromSeason(state: AppState, seasonIndex: number): string[] {
  const out: string[] = [];
  const add = (name: string | undefined) => {
    const c = cleanClubName(name, false);
    if (c && !out.includes(c)) out.push(c);
  };

  const chRow = state.championshipData[seasonIndex];
  if (chRow) {
    add(chRow[1]);
    add(chRow[8]);
    add(chRow[15]);
  }
  if (out.length < 3) {
    const full = state.fullTables?.[`championship_${seasonIndex}`];
    if (full && full.rows.length >= 3) {
      const sorted = [...full.rows].sort((a, b) => a.pos - b.pos);
      sorted.slice(0, 3).forEach((r) => add(r.club));
    }
  }
  return out.slice(0, 3);
}

export function inferDivisionLineups(
  state: AppState,
  targetSeasonIndex: number
): {
  eliteClubs: { club: string; origin: ClubOriginStatus }[];
  gellhornClubs: { club: string; origin: ClubOriginStatus }[];
  eliteMatches: number;
  gellhornMatches: number;
  eliteSourceNote: string;
  gellhornSourceNote: string;
} {
  const prevSeason = targetSeasonIndex - 1;

  const prevEliteFull = prevSeason >= 0 ? state.fullTables?.[`premier_${prevSeason}`] : undefined;
  const prevChampFull = prevSeason >= 0 ? state.fullTables?.[`championship_${prevSeason}`] : undefined;
  const targetEliteFull = state.fullTables?.[`premier_${targetSeasonIndex}`];
  const targetChampFull = state.fullTables?.[`championship_${targetSeasonIndex}`];

  const relegated = prevSeason >= 0 ? getRelegatedFromSeason(state, prevSeason) : [];
  const promoted = prevSeason >= 0 ? getPromotedFromSeason(state, prevSeason) : [];
  const prevEliteChamp =
    prevSeason >= 0
      ? cleanClubName(
          state.premierData[prevSeason]?.[1] ||
            prevEliteFull?.rows.find((r) => r.pos === 1)?.club,
          false
        )
      : '';
  const prevChampWinner =
    prevSeason >= 0
      ? cleanClubName(
          state.championshipData[prevSeason]?.[1] ||
            prevChampFull?.rows.find((r) => r.pos === 1)?.club,
          false
        )
      : '';

  const relegatedSet = new Set(relegated);
  const promotedSet = new Set(promoted);

  // 1. Vice City Elite roster
  const eliteMap = new Map<string, ClubOriginStatus>();
  let eliteSourceNote = '';

  if (prevEliteFull && prevEliteFull.rows.length > 0) {
    const sortedPrev = [...prevEliteFull.rows].sort((a, b) => a.pos - b.pos);
    sortedPrev.forEach((r) => {
      const c = cleanClubName(r.club, false);
      if (!c || relegatedSet.has(c)) return;
      eliteMap.set(c, c === prevEliteChamp ? 'defending' : 'returning');
    });
    promoted.forEach((c) => {
      if (!eliteMap.has(c)) eliteMap.set(c, 'promoted');
    });
    eliteSourceNote = `S${prevSeason + 1} Full Table`;
  } else if (targetEliteFull && targetEliteFull.rows.length > 0) {
    const sorted = [...targetEliteFull.rows].sort((a, b) => a.pos - b.pos);
    sorted.forEach((r) => {
      const c = cleanClubName(r.club, false);
      if (!c) return;
      const origin: ClubOriginStatus =
        c === prevEliteChamp ? 'defending' : promotedSet.has(c) ? 'promoted' : 'returning';
      eliteMap.set(c, origin);
    });
    eliteSourceNote = `S${targetSeasonIndex + 1} Full Table`;
  } else {
    let fallbackFull = undefined as typeof prevEliteFull;
    let fallbackIdx = -1;
    for (let s = prevSeason - 1; s >= 0; s--) {
      if (state.fullTables?.[`premier_${s}`]?.rows?.length) {
        fallbackFull = state.fullTables[`premier_${s}`];
        fallbackIdx = s;
        break;
      }
    }
    if (fallbackFull) {
      fallbackFull.rows.forEach((r) => {
        const c = cleanClubName(r.club, false);
        if (!c || relegatedSet.has(c)) return;
        eliteMap.set(c, c === prevEliteChamp ? 'defending' : 'returning');
      });
      promoted.forEach((c) => {
        if (!eliteMap.has(c)) eliteMap.set(c, 'promoted');
      });
      eliteSourceNote = `S${fallbackIdx + 1} Full Table`;
    } else {
      for (let s = Math.max(0, prevSeason); s >= 0; s--) {
        const p = state.premierData[s];
        if (!p) continue;
        [p[1], p[8], p[15]].forEach((name) => {
          const c = cleanClubName(name, false);
          if (c && !relegatedSet.has(c) && !eliteMap.has(c)) {
            eliteMap.set(c, c === prevEliteChamp ? 'defending' : 'returning');
          }
        });
      }
      promoted.forEach((c) => {
        if (!eliteMap.has(c)) eliteMap.set(c, 'promoted');
      });
      eliteSourceNote = 'Championship history';
    }
  }

  // 2. Port Gellhorn Regional roster
  const gellhornMap = new Map<string, ClubOriginStatus>();
  let gellhornSourceNote = '';

  if (prevChampFull && prevChampFull.rows.length > 0) {
    const sortedPrev = [...prevChampFull.rows].sort((a, b) => a.pos - b.pos);
    relegated.forEach((c) => {
      if (!eliteMap.has(c)) gellhornMap.set(c, 'relegated');
    });
    sortedPrev.forEach((r) => {
      const c = cleanClubName(r.club, false);
      if (!c || promotedSet.has(c) || eliteMap.has(c)) return;
      if (!gellhornMap.has(c)) {
        gellhornMap.set(c, c === prevChampWinner ? 'defending' : 'returning');
      }
    });
    gellhornSourceNote = `S${prevSeason + 1} Full Table`;
  } else if (targetChampFull && targetChampFull.rows.length > 0) {
    const sorted = [...targetChampFull.rows].sort((a, b) => a.pos - b.pos);
    sorted.forEach((r) => {
      const c = cleanClubName(r.club, false);
      if (!c || eliteMap.has(c)) return;
      gellhornMap.set(c, relegatedSet.has(c) ? 'relegated' : 'returning');
    });
    gellhornSourceNote = `S${targetSeasonIndex + 1} Full Table`;
  } else {
    let fallbackFull = undefined as typeof prevChampFull;
    let fallbackIdx = -1;
    for (let s = prevSeason - 1; s >= 0; s--) {
      if (state.fullTables?.[`championship_${s}`]?.rows?.length) {
        fallbackFull = state.fullTables[`championship_${s}`];
        fallbackIdx = s;
        break;
      }
    }
    if (fallbackFull) {
      relegated.forEach((c) => {
        if (!eliteMap.has(c)) gellhornMap.set(c, 'relegated');
      });
      fallbackFull.rows.forEach((r) => {
        const c = cleanClubName(r.club, false);
        if (!c || promotedSet.has(c) || eliteMap.has(c)) return;
        if (!gellhornMap.has(c)) gellhornMap.set(c, 'returning');
      });
      gellhornSourceNote = `S${fallbackIdx + 1} Full Table`;
    } else {
      relegated.forEach((c) => {
        if (!eliteMap.has(c)) gellhornMap.set(c, 'relegated');
      });
      state.clubsData.forEach((raw) => {
        const c = cleanClubName(raw, false);
        if (c && !eliteMap.has(c) && !gellhornMap.has(c)) {
          gellhornMap.set(c, 'returning');
        }
      });
      gellhornSourceNote = 'Paddock Registry';
    }
  }

  const eliteClubs = Array.from(eliteMap.entries()).map(([club, origin]) => ({ club, origin }));
  const gellhornClubs = Array.from(gellhornMap.entries()).map(([club, origin]) => ({
    club,
    origin,
  }));

  const inferRounds = (
    full: { rows: { mp: number; w: number; d: number; l: number }[] } | undefined,
    fallbackN: number
  ) => {
    if (!full || full.rows.length < 2) return 1;
    const singleMp = Math.max(1, full.rows.length - 1);
    const mps = full.rows
      .map((r) => Number(r.mp) || (Number(r.w) || 0) + (Number(r.d) || 0) + (Number(r.l) || 0))
      .filter((v) => v > 0)
      .sort((a, b) => a - b);
    if (mps.length === 0) return 1;
    const medianMp = mps[Math.floor(mps.length / 2)];
    const ratio = medianMp / Math.max(1, fallbackN > 1 ? singleMp : 1);
    return Math.max(1, Math.min(4, Math.round(ratio)));
  };

  const eliteRounds = inferRounds(prevEliteFull ?? targetEliteFull, eliteClubs.length);
  const gellhornRounds = inferRounds(prevChampFull ?? targetChampFull, gellhornClubs.length);

  return {
    eliteClubs,
    gellhornClubs,
    eliteMatches: Math.max(1, eliteClubs.length - 1) * eliteRounds,
    gellhornMatches: Math.max(1, gellhornClubs.length - 1) * gellhornRounds,
    eliteSourceNote,
    gellhornSourceNote,
  };
}

/**
 * Auto-detects the actual tournament format (Group Stage + Seeded Knockouts vs.
 * Tier-Seeded Knockouts vs. Open Draw) from archived brackets & groups strictly < targetSeasonIndex.
 */
export function detectCupFormat(
  state: AppState,
  competition: 'ucl' | 'cup',
  targetSeasonIndex: number
): CupFormatDescriptor {
  const archivedSeasons: { seasonIndex: number; archive: CupSeasonArchive }[] = [];
  for (let s = 0; s < targetSeasonIndex; s++) {
    const arc = state.cupTournaments?.[`${competition}_${s}`];
    if (arc && ((arc.groups && arc.groups.length > 0) || (arc.rounds && arc.rounds.length > 0))) {
      archivedSeasons.push({ seasonIndex: s, archive: arc });
    }
  }

  if (archivedSeasons.length === 0) {
    return {
      mode: 'open_knockout',
      groupCount: 0,
      groupSize: 0,
      qualifiersPerGroup: 0,
      doubleRoundRobinGroups: false,
      empiricalEliteShare: null,
      label: 'Open Knockout Draw',
      sourceNote: 'Default format (archive brackets to auto-detect)',
    };
  }

  // Estimate empirical share of Vice City Elite clubs participating in archived seasons
  let elitePartTotal = 0;
  let allPartTotal = 0;
  for (const { seasonIndex, archive } of archivedSeasons.slice(-5)) {
    const eliteSet = new Set<string>();
    const ft = state.fullTables?.[`premier_${seasonIndex}`];
    if (ft?.rows?.length) {
      ft.rows.forEach((r) => {
        const c = cleanClubName(r.club, false);
        if (c) eliteSet.add(c);
      });
    }
    if (eliteSet.size === 0) continue;
    const partSet = new Set<string>();
    archive.groups?.forEach((g) =>
      g.rows.forEach((r) => {
        const c = cleanClubName(r.club, false);
        if (c) partSet.add(c);
      })
    );
    archive.rounds?.forEach((rd) =>
      rd.matches.forEach((m) => {
        const h = cleanClubName(m.homeClub, false);
        const a = cleanClubName(m.awayClub, false);
        if (h && h !== 'BYE') partSet.add(h);
        if (a && a !== 'BYE') partSet.add(a);
      })
    );
    if (partSet.size >= 4) {
      partSet.forEach((c) => {
        allPartTotal++;
        if (eliteSet.has(c)) elitePartTotal++;
      });
    }
  }
  const empiricalEliteShare =
    allPartTotal >= 8 ? Math.max(0.2, Math.min(1.0, elitePartTotal / allPartTotal)) : null;

  const recentGroupArcs = archivedSeasons.filter((a) => (a.archive.groups?.length ?? 0) >= 2);
  if (recentGroupArcs.length > 0) {
    // Use most recent archived group-stage format so format evolutions are respected immediately
    const latest = recentGroupArcs[recentGroupArcs.length - 1];
    const groups = latest.archive.groups || [];
    const groupCount = groups.length;
    const avgSize = Math.max(
      3,
      Math.round(groups.reduce((acc, g) => acc + g.rows.length, 0) / Math.max(1, groupCount))
    );
    const avgQual = Math.max(
      1,
      Math.min(
        avgSize - 1,
        Math.round(
          groups.reduce((acc, g) => {
            const qCount = g.rows.filter((r) => r.qualified).length;
            return acc + (qCount > 0 ? qCount : Math.min(2, g.rows.length));
          }, 0) / Math.max(1, groupCount)
        )
      )
    );
    const maxMp = Math.max(
      0,
      ...groups.flatMap((g) => g.rows.map((r) => r.mp || 0))
    );
    const doubleRR = maxMp > avgSize;
    const koTeams = groupCount * avgQual;
    const srcSpan =
      recentGroupArcs.length === 1
        ? `S${latest.seasonIndex + 1}`
        : `S${recentGroupArcs[0].seasonIndex + 1}–S${latest.seasonIndex + 1}`;

    return {
      mode: 'groups_knockout',
      groupCount,
      groupSize: avgSize,
      qualifiersPerGroup: avgQual,
      doubleRoundRobinGroups: doubleRR,
      empiricalEliteShare,
      label: `${groupCount}×${avgSize} Groups + ${koTeams}-Team Knockouts`,
      sourceNote: `Auto-detected from ${srcSpan} archive`,
    };
  }

  // Check if earliest knockout round shows Elite clubs receiving byes over Port Gellhorn
  let eliteByeHits = 0;
  let checkedArcs = 0;
  for (const { seasonIndex, archive } of archivedSeasons.slice(-4)) {
    const firstRound = archive.rounds?.[0];
    if (!firstRound?.matches?.length) continue;
    const eliteSet = new Set<string>();
    const ft = state.fullTables?.[`premier_${seasonIndex}`];
    if (ft?.rows?.length) {
      ft.rows.forEach((r) => {
        const c = cleanClubName(r.club, false);
        if (c) eliteSet.add(c);
      });
    }
    if (eliteSet.size === 0) continue;
    checkedArcs++;
    const byeMatches = firstRound.matches.filter((m) => m.isBye);
    if (byeMatches.length > 0) {
      let eliteByes = 0;
      byeMatches.forEach((m) => {
        const h = cleanClubName(m.homeClub, false);
        const a = cleanClubName(m.awayClub, false);
        if ((h && eliteSet.has(h)) || (a && eliteSet.has(a))) eliteByes++;
      });
      if (eliteByes / byeMatches.length >= 0.65) eliteByeHits++;
    }
  }

  const firstS = archivedSeasons[0].seasonIndex + 1;
  const lastS = archivedSeasons[archivedSeasons.length - 1].seasonIndex + 1;
  const srcSpan = firstS === lastS ? `S${lastS}` : `S${firstS}–S${lastS}`;

  if (checkedArcs > 0 && eliteByeHits / checkedArcs >= 0.5) {
    return {
      mode: 'tier_seeded_knockout',
      groupCount: 0,
      groupSize: 0,
      qualifiersPerGroup: 0,
      doubleRoundRobinGroups: false,
      empiricalEliteShare,
      label: 'F1-Seeded Knockout Bracket',
      sourceNote: `Auto-detected from ${srcSpan} archive`,
    };
  }

  return {
    mode: 'open_knockout',
    groupCount: 0,
    groupSize: 0,
    qualifiersPerGroup: 0,
    doubleRoundRobinGroups: false,
    empiricalEliteShare,
    label: 'Open All-Tier Knockout',
    sourceNote: `Auto-detected from ${srcSpan} archive`,
  };
}

/**
 * Stage 1 — Zero-leakage empirical feature & chronological Cross-Division Cup Elo extractor.
 * Strictly reads seasons < targetSeasonIndex.
 */
export function collectRawClubProfiles(
  state: AppState,
  targetSeasonIndex: number
): Map<string, ClubProfile> {
  const profiles = new Map<string, ClubProfile>();

  const getOrCreate = (club: string): ClubProfile => {
    let p = profiles.get(club);
    if (!p) {
      p = {
        club,
        history: [],
        trophyEvents: [],
        eliteTitles: 0,
        gellhornTitles: 0,
        heistWins: 0,
        heistFinals: 0,
        heistSemis: 0,
        sprunkWins: 0,
        sprunkFinals: 0,
        sprunkSemis: 0,
        cupEloDelta: 0,
        heistEloDelta: 0,
        sprunkEloDelta: 0,
        heistGroupApps: 0,
        heistGroupQuals: 0,
        heistKoWins: 0,
        heistKoLosses: 0,
        sprunkKoWins: 0,
        sprunkKoLosses: 0,
        giantKillerDelta: 0,
        recentHeistMomentum: 0,
        recentSprunkMomentum: 0,
        cupMatchesPlayed: 0,
        shootoutWins: 0,
        shootoutPlayed: 0,
        drawBias: 0,
        recentHeistScore: 0,
        recentSprunkScore: 0,
        recentMajorScore: 0,
        basePower: 70,
        recentLeaguePower: 70,
        ratingUncertainty: 4.5,
        ratingBreakdown: {
          leagueForm: 0,
          gdSignal: 0,
          cupElo: 0,
          pedigree: 0,
          momentum: 0,
        },
        formDelta: 0,
      };
      profiles.set(club, p);
    }
    return p;
  };

  // Track 1: Blended chronological Elo (anchored to league standing)
  const runningElo = new Map<string, number>();
  // Track 2 & 3: Completely DECOUPLED Pure Heist Elo and Pure Sprunk Elo (NEVER reset by league PPG!)
  const pureHeistElo = new Map<string, number>();
  const pureSprunkElo = new Map<string, number>();
  const clubTierHint = new Map<string, LeagueId>();
  const getElo = (club: string) => {
    const existing = runningElo.get(club);
    if (existing !== undefined) return existing;
    return clubTierHint.get(club) === 'championship' ? 1380 : 1500;
  };
  const getPureHeistElo = (club: string) => pureHeistElo.get(club) ?? 1500;
  const getPureSprunkElo = (club: string) => pureSprunkElo.get(club) ?? 1500;

  const legacySlots = [
    { clubIdx: 1, mpIdx: 2, wIdx: 3, dIdx: 4, lIdx: 5, gdIdx: 6, ptsIdx: 7 },
    { clubIdx: 8, mpIdx: 9, wIdx: 10, dIdx: 11, lIdx: 12, gdIdx: 13, ptsIdx: 14 },
    { clubIdx: 15, mpIdx: 16, wIdx: 17, dIdx: 18, lIdx: 19, gdIdx: 20, ptsIdx: 21 },
  ];

  // Track global league draw stats for empirical per-club draw bias
  const clubDrawTotals = new Map<string, { d: number; mp: number }>();
  let globalDraws = 0;
  let globalMp = 0;

  // Strictly process seasons < targetSeasonIndex chronologically (zero future leakage)
  for (let s = 0; s < targetSeasonIndex; s++) {
    // Mild off-season mean-reversion on all 3 tracks (pure cup tracks revert gently toward neutral 1500)
    runningElo.forEach((val, key) => {
      const anchor = clubTierHint.get(key) === 'championship' ? 1390 : 1500;
      runningElo.set(key, val * 0.82 + anchor * 0.18);
    });
    pureHeistElo.forEach((val, key) => {
      pureHeistElo.set(key, val * 0.88 + 1500 * 0.12);
    });
    pureSprunkElo.forEach((val, key) => {
      pureSprunkElo.set(key, val * 0.88 + 1500 * 0.12);
    });

    // --- Vice City Elite ---
    const premFull = state.fullTables?.[`premier_${s}`];
    if (premFull && premFull.rows.length > 0) {
      const total = premFull.rows.length;
      let sumPpg = 0;
      let sumGd = 0;
      let cnt = 0;
      premFull.rows.forEach((r) => {
        const mp = r.mp || r.w + r.d + r.l || Math.max(1, total - 1);
        const pts = r.pts || r.w * 3 + r.d;
        const gdVal = parseStatNumber(r.gd) ?? 0;
        sumPpg += pts / Math.max(1, mp);
        sumGd += gdVal / Math.max(1, mp);
        cnt++;
      });
      const meanPpg = cnt > 0 ? sumPpg / cnt : 1.38;
      const meanGd = cnt > 0 ? sumGd / cnt : 0;

      premFull.rows.forEach((r) => {
        const c = cleanClubName(r.club, false);
        if (!c) return;
        clubTierHint.set(c, 'premier');
        const prof = getOrCreate(c);
        const mp = r.mp || r.w + r.d + r.l || Math.max(1, total - 1);
        const pts = r.pts || r.w * 3 + r.d;
        const gdVal = parseStatNumber(r.gd) ?? 0;
        const ppg = pts / Math.max(1, mp);
        const gdPerMatch = gdVal / Math.max(1, mp);

        prof.history.push({
          seasonIndex: s,
          tier: 'premier',
          pos: r.pos,
          totalTeams: total,
          mp,
          w: r.w,
          d: r.d,
          l: r.l,
          pts,
          ppg,
          seasonMeanPpg: meanPpg,
          gdPerMatch,
          seasonMeanGd: meanGd,
          source: 'fulltable',
        });

        const dt = clubDrawTotals.get(c) || { d: 0, mp: 0 };
        dt.d += Math.max(0, r.d);
        dt.mp += mp;
        clubDrawTotals.set(c, dt);
        globalDraws += Math.max(0, r.d);
        globalMp += mp;

        // Nudge running Elo using league season strength so cup matches compare against true league standing
        const seasonEloTarget = 1500 + (ppg - meanPpg) * 145 + (gdPerMatch - meanGd) * 48;
        runningElo.set(c, getElo(c) * 0.45 + seasonEloTarget * 0.55);

        if (r.pos === 1) {
          prof.eliteTitles++;
          prof.trophyEvents.push({ seasonIndex: s, majorWeight: 5.0, heistWeight: 0, sprunkWeight: 0 });
        } else if (r.pos === 2) {
          prof.trophyEvents.push({ seasonIndex: s, majorWeight: 1.6, heistWeight: 0, sprunkWeight: 0 });
        }
      });
    } else {
      const pRow = state.premierData[s];
      if (pRow) {
        legacySlots.forEach((slot, idx) => {
          const c = cleanClubName(pRow[slot.clubIdx], false);
          if (!c) return;
          clubTierHint.set(c, 'premier');
          const prof = getOrCreate(c);
          const w = parseIntSafe(pRow[slot.wIdx]);
          const d = parseIntSafe(pRow[slot.dIdx]);
          const l = parseIntSafe(pRow[slot.lIdx]);
          const mp = parseIntSafe(pRow[slot.mpIdx]) || w + d + l || 19;
          const pts = parseIntSafe(pRow[slot.ptsIdx]) || w * 3 + d;
          const gdVal = parseStatNumber(pRow[slot.gdIdx]) ?? 0;
          const ppg = pts / Math.max(1, mp);
          const gdPerMatch = gdVal / Math.max(1, mp);

          prof.history.push({
            seasonIndex: s,
            tier: 'premier',
            pos: idx + 1,
            totalTeams: 20,
            mp,
            w,
            d,
            l,
            pts,
            ppg,
            seasonMeanPpg: 1.38,
            gdPerMatch,
            seasonMeanGd: 0,
            source: 'legacy',
          });

          const seasonEloTarget = 1500 + (ppg - 1.38) * 140 + gdPerMatch * 45;
          runningElo.set(c, getElo(c) * 0.5 + seasonEloTarget * 0.5);

          if (idx === 0) {
            prof.eliteTitles++;
            prof.trophyEvents.push({ seasonIndex: s, majorWeight: 5.0, heistWeight: 0, sprunkWeight: 0 });
          } else if (idx === 1) {
            prof.trophyEvents.push({ seasonIndex: s, majorWeight: 1.6, heistWeight: 0, sprunkWeight: 0 });
          }
        });
      }

      const rRow = state.relegationData[s];
      if (rRow) {
        legacySlots.forEach((slot, idx) => {
          const c = cleanClubName(rRow[slot.clubIdx], false);
          if (!c) return;
          clubTierHint.set(c, 'premier');
          const prof = getOrCreate(c);
          const w = parseIntSafe(rRow[slot.wIdx]);
          const d = parseIntSafe(rRow[slot.dIdx]);
          const l = parseIntSafe(rRow[slot.lIdx]);
          const mp = parseIntSafe(rRow[slot.mpIdx]) || w + d + l || 19;
          const pts = parseIntSafe(rRow[slot.ptsIdx]) || w * 3 + d;
          const gdVal = parseStatNumber(rRow[slot.gdIdx]) ?? 0;
          const ppg = pts / Math.max(1, mp);
          const gdPerMatch = gdVal / Math.max(1, mp);

          prof.history.push({
            seasonIndex: s,
            tier: 'premier',
            pos: 18 + idx,
            totalTeams: 20,
            mp,
            w,
            d,
            l,
            pts,
            ppg,
            seasonMeanPpg: 1.38,
            gdPerMatch,
            seasonMeanGd: 0,
            source: 'legacy',
          });

          const seasonEloTarget = 1500 + (ppg - 1.38) * 140 + gdPerMatch * 45;
          runningElo.set(c, getElo(c) * 0.5 + seasonEloTarget * 0.5);
        });
      }
    }

    // --- Port Gellhorn Regional ---
    const champFull = state.fullTables?.[`championship_${s}`];
    if (champFull && champFull.rows.length > 0) {
      const total = champFull.rows.length;
      let sumPpg = 0;
      let sumGd = 0;
      let cnt = 0;
      champFull.rows.forEach((r) => {
        const mp = r.mp || r.w + r.d + r.l || Math.max(1, total - 1);
        const pts = r.pts || r.w * 3 + r.d;
        const gdVal = parseStatNumber(r.gd) ?? 0;
        sumPpg += pts / Math.max(1, mp);
        sumGd += gdVal / Math.max(1, mp);
        cnt++;
      });
      const meanPpg = cnt > 0 ? sumPpg / cnt : 1.38;
      const meanGd = cnt > 0 ? sumGd / cnt : 0;

      champFull.rows.forEach((r) => {
        const c = cleanClubName(r.club, false);
        if (!c) return;
        clubTierHint.set(c, 'championship');
        const prof = getOrCreate(c);
        const mp = r.mp || r.w + r.d + r.l || Math.max(1, total - 1);
        const pts = r.pts || r.w * 3 + r.d;
        const gdVal = parseStatNumber(r.gd) ?? 0;
        const ppg = pts / Math.max(1, mp);
        const gdPerMatch = gdVal / Math.max(1, mp);

        prof.history.push({
          seasonIndex: s,
          tier: 'championship',
          pos: r.pos,
          totalTeams: total,
          mp,
          w: r.w,
          d: r.d,
          l: r.l,
          pts,
          ppg,
          seasonMeanPpg: meanPpg,
          gdPerMatch,
          seasonMeanGd: meanGd,
          source: 'fulltable',
        });

        const dt = clubDrawTotals.get(c) || { d: 0, mp: 0 };
        dt.d += Math.max(0, r.d);
        dt.mp += mp;
        clubDrawTotals.set(c, dt);
        globalDraws += Math.max(0, r.d);
        globalMp += mp;

        const seasonEloTarget = 1380 + (ppg - meanPpg) * 145 + (gdPerMatch - meanGd) * 48;
        runningElo.set(c, getElo(c) * 0.45 + seasonEloTarget * 0.55);

        if (r.pos === 1) {
          prof.gellhornTitles++;
          prof.trophyEvents.push({ seasonIndex: s, majorWeight: 1.0, heistWeight: 0, sprunkWeight: 0 });
        }
      });
    } else {
      const cRow = state.championshipData[s];
      if (cRow) {
        legacySlots.forEach((slot, idx) => {
          const c = cleanClubName(cRow[slot.clubIdx], false);
          if (!c) return;
          clubTierHint.set(c, 'championship');
          const prof = getOrCreate(c);
          const w = parseIntSafe(cRow[slot.wIdx]);
          const d = parseIntSafe(cRow[slot.dIdx]);
          const l = parseIntSafe(cRow[slot.lIdx]);
          const mp = parseIntSafe(cRow[slot.mpIdx]) || w + d + l || 19;
          const pts = parseIntSafe(cRow[slot.ptsIdx]) || w * 3 + d;
          const gdVal = parseStatNumber(cRow[slot.gdIdx]) ?? 0;
          const ppg = pts / Math.max(1, mp);
          const gdPerMatch = gdVal / Math.max(1, mp);

          prof.history.push({
            seasonIndex: s,
            tier: 'championship',
            pos: idx + 1,
            totalTeams: 20,
            mp,
            w,
            d,
            l,
            pts,
            ppg,
            seasonMeanPpg: 1.38,
            gdPerMatch,
            seasonMeanGd: 0,
            source: 'legacy',
          });

          const seasonEloTarget = 1380 + (ppg - 1.38) * 140 + gdPerMatch * 45;
          runningElo.set(c, getElo(c) * 0.5 + seasonEloTarget * 0.5);

          if (idx === 0) {
            prof.gellhornTitles++;
            prof.trophyEvents.push({ seasonIndex: s, majorWeight: 1.0, heistWeight: 0, sprunkWeight: 0 });
          }
        });
      }
    }

    // --- Cross-Division Cup Match Elo, Decoupled Pure Cup Elo & Cup Pedigree ---
    const ageDecayForElo = Math.pow(0.76, Math.max(0, targetSeasonIndex - 1 - s));
    const fastMomentumDecay = Math.pow(0.52, Math.max(0, targetSeasonIndex - 1 - s));

    const applyCupMatchElo = (
      cupType: 'heist' | 'sprunk',
      home: string,
      away: string,
      winner: string,
      homeScore: number | null,
      awayScore: number | null,
      isPens: boolean,
      kBase: number
    ) => {
      if (!home || !away || home === away) return;
      const pH = getOrCreate(home);
      const pA = getOrCreate(away);
      const eloH = getElo(home);
      const eloA = getElo(away);
      const expectedH = 1 / (1 + Math.pow(10, (eloA - eloH) / 400));

      let actualH = 0.5;
      let marginMult = 1.0;

      if (isPens) {
        // Penalty shootouts count as a 90/120' draw with a slight shootout edge (0.62 / 0.38)
        actualH = winner === home ? 0.62 : winner === away ? 0.38 : 0.5;
        pH.shootoutPlayed++;
        pA.shootoutPlayed++;
        if (winner === home) pH.shootoutWins++;
        else if (winner === away) pA.shootoutWins++;
      } else if (winner === home) {
        actualH = 1.0;
        const margin =
          homeScore !== null && awayScore !== null ? Math.abs(homeScore - awayScore) : 1;
        marginMult = Math.min(1.65, 1 + 0.22 * Math.log(Math.max(1, margin) + 1));
      } else if (winner === away) {
        actualH = 0.0;
        const margin =
          homeScore !== null && awayScore !== null ? Math.abs(homeScore - awayScore) : 1;
        marginMult = Math.min(1.65, 1 + 0.22 * Math.log(Math.max(1, margin) + 1));
      }

      const delta = kBase * marginMult * (actualH - expectedH);
      runningElo.set(home, eloH + delta);
      runningElo.set(away, eloA - delta);

      // Update completely DECOUPLED pure cup Elo track (immune to league resets)
      const pureMap = cupType === 'heist' ? pureHeistElo : pureSprunkElo;
      const pureH = cupType === 'heist' ? getPureHeistElo(home) : getPureSprunkElo(home);
      const pureA = cupType === 'heist' ? getPureHeistElo(away) : getPureSprunkElo(away);
      const pureExpH = 1 / (1 + Math.pow(10, (pureA - pureH) / 400));
      const pureDelta = (kBase * 1.15) * marginMult * (actualH - pureExpH);
      pureMap.set(home, pureH + pureDelta);
      pureMap.set(away, pureA - pureDelta);

      // Accumulate recency-weighted cup Elo performance delta on rating scale (~25 Elo = 1 rating pt)
      const ratingStep = (delta / 25) * ageDecayForElo;
      pH.cupEloDelta += ratingStep;
      pA.cupEloDelta -= ratingStep;
      pH.cupMatchesPlayed++;
      pA.cupMatchesPlayed++;

      // Track knockout W-L & giant-killer surprise signal relative to league expectation
      const surpriseH = actualH - expectedH;
      pH.giantKillerDelta += surpriseH * ageDecayForElo * 1.6;
      pA.giantKillerDelta -= surpriseH * ageDecayForElo * 1.6;

      if (cupType === 'heist') {
        if (winner === home) {
          pH.heistKoWins++;
          pA.heistKoLosses++;
        } else if (winner === away) {
          pA.heistKoWins++;
          pH.heistKoLosses++;
        }
        pH.recentHeistMomentum += (pureDelta / 22) * fastMomentumDecay;
        pA.recentHeistMomentum -= (pureDelta / 22) * fastMomentumDecay;
      } else {
        if (winner === home) {
          pH.sprunkKoWins++;
          pA.sprunkKoLosses++;
        } else if (winner === away) {
          pA.sprunkKoWins++;
          pH.sprunkKoLosses++;
        }
        pH.recentSprunkMomentum += (pureDelta / 22) * fastMomentumDecay;
        pA.recentSprunkMomentum -= (pureDelta / 22) * fastMomentumDecay;
      }
    };

    // Leonida State Heist
    const uRow = state.uclData[s];
    const creditedHeistFinalists = new Set<string>();
    const heistArchive: CupSeasonArchive | undefined = state.cupTournaments?.[`ucl_${s}`];
    let processedHeistFinalMatch = false;

    if (uRow) {
      const u1 = cleanClubName(uRow[1], false);
      const u2 = cleanClubName(uRow[4], false);
      if (u1) {
        creditedHeistFinalists.add(u1);
        const p = getOrCreate(u1);
        p.heistWins++;
        p.heistFinals++;
        p.heistSemis++;
        p.recentHeistMomentum += 2.6 * fastMomentumDecay;
        p.trophyEvents.push({ seasonIndex: s, majorWeight: 6.0, heistWeight: 6.0, sprunkWeight: 0 });
      }
      if (u2) {
        creditedHeistFinalists.add(u2);
        const p = getOrCreate(u2);
        p.heistFinals++;
        p.heistSemis++;
        p.recentHeistMomentum += 1.2 * fastMomentumDecay;
        p.trophyEvents.push({ seasonIndex: s, majorWeight: 2.0, heistWeight: 2.5, sprunkWeight: 0 });
      }
    }

    if (heistArchive) {
      // Process knockout matches chronologically for cross-division & pure Heist Elo
      heistArchive.rounds?.forEach((rd) => {
        const kWeight = rd.code === 'F' ? 30 : rd.code === 'SF' ? 26 : rd.code === 'QF' ? 23 : 20;
        rd.matches.forEach((m) => {
          if (m.isBye) return;
          const h = cleanClubName(m.homeClub, false);
          const a = cleanClubName(m.awayClub, false);
          if (!h || !a || h === 'BYE' || a === 'BYE') return;
          const hs = parseStatNumber(m.homeScore);
          const as = parseStatNumber(m.awayScore);
          const isPens = m.decidedBy === 'PENS' || Boolean(m.penScore?.trim());
          let winner = m.winnerSide === 'home' ? h : m.winnerSide === 'away' ? a : '';
          if (!winner && hs !== null && as !== null && hs !== as) {
            winner = hs > as ? h : a;
          }
          if (rd.code === 'F') processedHeistFinalMatch = true;
          if (winner) {
            applyCupMatchElo('heist', h, a, winner, hs, as, isPens, kWeight);
          }
        });
      });

      // Group stage performance signal (feeds BOTH cross-division Elo AND pure Heist Elo + survival stats)
      heistArchive.groups?.forEach((g) => {
        if (g.rows.length < 2) return;
        const avgGroupPts =
          g.rows.reduce((acc, r) => acc + (r.pts || 0), 0) / Math.max(1, g.rows.length);
        const avgGroupElo =
          g.rows.reduce((acc, r) => {
            const c = cleanClubName(r.club, false);
            return acc + (c ? getPureHeistElo(c) : 1500);
          }, 0) / Math.max(1, g.rows.length);
        const explicitQuals = g.rows.filter((r) => r.qualified).length;
        const fallbackQualCut = explicitQuals > 0 ? explicitQuals : Math.min(2, g.rows.length - 1);

        g.rows.forEach((r, rIdx) => {
          const c = cleanClubName(r.club, false);
          if (!c) return;
          const p = getOrCreate(c);
          const mp = Math.max(1, r.mp || g.rows.length - 1);
          const ptsAbove = (r.pts - avgGroupPts) / mp;
          const groupStep = Math.max(-0.9, Math.min(0.9, ptsAbove * 0.85));
          p.cupEloDelta += groupStep * ageDecayForElo;
          // Directly update pure Heist Elo for group dominance or group elimination
          const curPure = getPureHeistElo(c);
          const groupEloDelta = Math.max(-28, Math.min(28, ptsAbove * 26 + (avgGroupElo - curPure) * 0.08));
          pureHeistElo.set(c, curPure + groupEloDelta);
          p.recentHeistMomentum += groupStep * 1.15 * fastMomentumDecay;

          // Track group survival vs. getting grouped
          const survived = explicitQuals > 0 ? Boolean(r.qualified) : (r.pos || rIdx + 1) <= fallbackQualCut;
          p.heistGroupApps++;
          if (survived) {
            p.heistGroupQuals++;
          } else if (clubTierHint.get(c) === 'premier') {
            // League favorites getting grouped reduces giant-killer / clutch credibility
            p.giantKillerDelta -= 0.55 * ageDecayForElo;
          }
        });
      });

      // Stage pedigree
      const participants = new Set<string>();
      heistArchive.groups?.forEach((g) =>
        g.rows.forEach((r) => {
          const c = cleanClubName(r.club, false);
          if (c) participants.add(c);
        })
      );
      heistArchive.rounds?.forEach((rd) =>
        rd.matches.forEach((m) => {
          const h = cleanClubName(m.homeClub, false);
          const a = cleanClubName(m.awayClub, false);
          if (h && h !== 'BYE') participants.add(h);
          if (a && a !== 'BYE') participants.add(a);
        })
      );

      participants.forEach((club) => {
        const res = deriveClubCupResultFromArchive(heistArchive, club);
        if (!res) return;
        const p = getOrCreate(club);
        let majorW = 0;
        let heistW = 0;
        if (res.stage === 'W' && !creditedHeistFinalists.has(club)) {
          p.heistWins++;
          p.heistFinals++;
          p.heistSemis++;
          majorW = 6.0;
          heistW = 6.0;
        } else if (res.stage === 'F' && !creditedHeistFinalists.has(club)) {
          p.heistFinals++;
          p.heistSemis++;
          majorW = 2.0;
          heistW = 2.5;
        } else if (res.stage === 'SF') {
          p.heistSemis++;
          majorW = 0.65;
          heistW = 1.6;
        } else if (res.stage === 'QF') {
          heistW = 0.9;
        } else if (res.stage === 'R16') {
          heistW = 0.35;
        } else if (res.stage === 'R32' || res.stage === 'PRELIM') {
          heistW = 0.1;
        } else if (res.stage === 'GRP') {
          heistW = -0.45;
        }
        if (res.groupPos === 1 && res.groupQualified) {
          heistW += 0.35;
        } else if (res.groupQualified) {
          heistW += 0.15;
        }
        if (majorW !== 0 || heistW !== 0) {
          p.trophyEvents.push({ seasonIndex: s, majorWeight: majorW, heistWeight: heistW, sprunkWeight: 0 });
        }
      });
    }

    if (!processedHeistFinalMatch && uRow) {
      const u1 = cleanClubName(uRow[1], false);
      const u2 = cleanClubName(uRow[4], false);
      if (u1 && u2 && u1 !== u2) {
        const hs = parseStatNumber(uRow[2]);
        const as = parseStatNumber(uRow[3]);
        const isPens = Boolean((uRow[5] ?? '').trim() || (uRow[6] ?? '').trim());
        applyCupMatchElo('heist', u1, u2, u1, hs, as, isPens, 28);
      }
    }

    // Sprunk Cup
    const cupRow = state.cupData[s];
    const creditedSprunkFinalists = new Set<string>();
    const sprunkArchive: CupSeasonArchive | undefined = state.cupTournaments?.[`cup_${s}`];
    let processedSprunkFinalMatch = false;

    if (cupRow) {
      const c1 = cleanClubName(cupRow[1], false);
      const c2 = cleanClubName(cupRow[4], false);
      if (c1) {
        creditedSprunkFinalists.add(c1);
        const p = getOrCreate(c1);
        p.sprunkWins++;
        p.sprunkFinals++;
        p.sprunkSemis++;
        p.recentSprunkMomentum += 2.4 * fastMomentumDecay;
        p.trophyEvents.push({ seasonIndex: s, majorWeight: 3.0, heistWeight: 0, sprunkWeight: 4.5 });
      }
      if (c2) {
        creditedSprunkFinalists.add(c2);
        const p = getOrCreate(c2);
        p.sprunkFinals++;
        p.sprunkSemis++;
        p.recentSprunkMomentum += 1.1 * fastMomentumDecay;
        p.trophyEvents.push({ seasonIndex: s, majorWeight: 0.8, heistWeight: 0, sprunkWeight: 1.8 });
      }
    }

    if (sprunkArchive) {
      sprunkArchive.rounds?.forEach((rd) => {
        const kWeight = rd.code === 'F' ? 26 : rd.code === 'SF' ? 22 : 18;
        rd.matches.forEach((m) => {
          if (m.isBye) return;
          const h = cleanClubName(m.homeClub, false);
          const a = cleanClubName(m.awayClub, false);
          if (!h || !a || h === 'BYE' || a === 'BYE') return;
          const hs = parseStatNumber(m.homeScore);
          const as = parseStatNumber(m.awayScore);
          const isPens = m.decidedBy === 'PENS' || Boolean(m.penScore?.trim());
          let winner = m.winnerSide === 'home' ? h : m.winnerSide === 'away' ? a : '';
          if (!winner && hs !== null && as !== null && hs !== as) {
            winner = hs > as ? h : a;
          }
          if (rd.code === 'F') processedSprunkFinalMatch = true;
          if (winner) {
            applyCupMatchElo('sprunk', h, a, winner, hs, as, isPens, kWeight);
          }
        });
      });

      const participants = new Set<string>();
      sprunkArchive.rounds?.forEach((rd) =>
        rd.matches.forEach((m) => {
          const h = cleanClubName(m.homeClub, false);
          const a = cleanClubName(m.awayClub, false);
          if (h && h !== 'BYE') participants.add(h);
          if (a && a !== 'BYE') participants.add(a);
        })
      );

      participants.forEach((club) => {
        const res = deriveClubCupResultFromArchive(sprunkArchive, club);
        if (!res) return;
        const p = getOrCreate(club);
        let majorW = 0;
        let sprunkW = 0;
        if (res.stage === 'W' && !creditedSprunkFinalists.has(club)) {
          p.sprunkWins++;
          p.sprunkFinals++;
          p.sprunkSemis++;
          majorW = 3.0;
          sprunkW = 4.5;
        } else if (res.stage === 'F' && !creditedSprunkFinalists.has(club)) {
          p.sprunkFinals++;
          p.sprunkSemis++;
          majorW = 0.8;
          sprunkW = 1.8;
        } else if (res.stage === 'SF') {
          p.sprunkSemis++;
          majorW = 0.35;
          sprunkW = 1.15;
        } else if (res.stage === 'QF') {
          sprunkW = 0.65;
        } else if (res.stage === 'R16') {
          sprunkW = 0.25;
        } else if (res.stage === 'R32' || res.stage === 'PRELIM') {
          sprunkW = -0.2;
        }
        if (majorW !== 0 || sprunkW !== 0) {
          p.trophyEvents.push({ seasonIndex: s, majorWeight: majorW, heistWeight: 0, sprunkWeight: sprunkW });
        }
      });
    }

    if (!processedSprunkFinalMatch && cupRow) {
      const c1 = cleanClubName(cupRow[1], false);
      const c2 = cleanClubName(cupRow[4], false);
      if (c1 && c2 && c1 !== c2) {
        const hs = parseStatNumber(cupRow[2]);
        const as = parseStatNumber(cupRow[3]);
        const isPens = Boolean((cupRow[5] ?? '').trim() || (cupRow[6] ?? '').trim());
        applyCupMatchElo('sprunk', c1, c2, c1, hs, as, isPens, 24);
      }
    }
  }

  // Finalize per-club Bayesian-shrunk draw propensity and decoupled pure cup Elo deltas
  const globalDrawRate = globalMp >= 20 ? globalDraws / globalMp : DEFAULT_MODEL_HYPERPARAMS.drawRate;
  profiles.forEach((prof, club) => {
    const dt = clubDrawTotals.get(club);
    if (dt && dt.mp > 0) {
      // Empirical Bayes shrinkage with 45-match prior so 1-season draw spikes don't overfit
      const shrunkRate = (dt.d + 45 * globalDrawRate) / (dt.mp + 45);
      prof.drawBias = Math.max(-0.065, Math.min(0.065, shrunkRate - globalDrawRate));
    }
    // Clamp cross-division & decoupled pure cup Elo deltas to clean bounds
    prof.cupEloDelta = Math.max(-8.0, Math.min(8.0, prof.cupEloDelta));
    prof.heistEloDelta = Math.max(-10.0, Math.min(10.0, (getPureHeistElo(club) - 1500) / 22));
    prof.sprunkEloDelta = Math.max(-10.0, Math.min(10.0, (getPureSprunkElo(club) - 1500) / 22));
    prof.giantKillerDelta = Math.max(-5.5, Math.min(5.5, prof.giantKillerDelta));
    prof.recentHeistMomentum = Math.max(-5.5, Math.min(5.5, prof.recentHeistMomentum));
    prof.recentSprunkMomentum = Math.max(-5.5, Math.min(5.5, prof.recentSprunkMomentum));
  });

  return profiles;
}

/**
 * Computes scored club profiles with Glicko-style uncertainty (±σ), Pythagorean luck regression,
 * cross-division cup Elo integration, dynamic trophy decay, and transparent Rating Breakdown.
 */
export function scoreClubProfiles(
  rawProfiles: Map<string, ClubProfile>,
  targetSeasonIndex: number,
  params: ModelHyperparams = DEFAULT_MODEL_HYPERPARAMS
): Map<string, ClubProfile> {
  const scored = new Map<string, ClubProfile>();
  const gellhornBase = 71.0 - params.tierGap;

  rawProfiles.forEach((raw, club) => {
    const history = [...raw.history].sort((a, b) => a.seasonIndex - b.seasonIndex);

    // 1. Dynamic recency-decayed trophy & cup pedigree (uses learned params.trophyDecay)
    let recentMajorScore = 0;
    let recentHeistScore = 0;
    let recentSprunkScore = 0;
    for (let i = 0; i < raw.trophyEvents.length; i++) {
      const ev = raw.trophyEvents[i];
      const age = Math.max(1, targetSeasonIndex - ev.seasonIndex);
      const tDecay = Math.pow(params.trophyDecay, age - 1);
      recentMajorScore += ev.majorWeight * tDecay;
      recentHeistScore += ev.heistWeight * tDecay;
      recentSprunkScore += ev.sprunkWeight * tDecay;
    }

    // 2. Recency-weighted season-normalized league performance & GD signal
    let weightSum = 0;
    let formSum = 0;
    let gdSum = 0;
    let totalScoreSum = 0;
    const seasonScores: { seasonIndex: number; score: number; weight: number }[] = [];

    for (let i = 0; i < history.length; i++) {
      const rec = history[i];
      const age = Math.max(1, targetSeasonIndex - rec.seasonIndex);
      // Full tables carry cleaner signal than partial legacy Top-3 / Rel rows
      const sourceReliability = rec.source === 'fulltable' ? 1.0 : 0.85;
      const recencyWeight = Math.pow(params.recencyDecay, age - 1) * sourceReliability;

      const tierBase = rec.tier === 'premier' ? 71.0 : gellhornBase;
      const ppgDiff = rec.ppg - rec.seasonMeanPpg;
      const gdDiff = rec.gdPerMatch - rec.seasonMeanGd;
      const posPct = rec.totalTeams > 1 ? 1 - (rec.pos - 1) / (rec.totalTeams - 1) : 0.5;
      const posBonus = (posPct - 0.5) * 9.5;

      const formComponent = tierBase + ppgDiff * params.ppgWeight + posBonus * 0.35;
      const gdComponent = Math.max(-6.5, Math.min(6.5, gdDiff * params.gdWeight));
      const seasonScore = formComponent + gdComponent;

      formSum += formComponent * recencyWeight;
      gdSum += gdComponent * recencyWeight;
      totalScoreSum += seasonScore * recencyWeight;
      weightSum += recencyWeight;
      seasonScores.push({ seasonIndex: rec.seasonIndex, score: seasonScore, weight: recencyWeight });
    }

    // Bayesian shrinkage toward tier-appropriate prior
    const latestRec = history[history.length - 1];
    const priorAnchor = latestRec?.tier === 'premier' ? 71.0 : gellhornBase;
    const priorWeight = params.priorWeight;
    const denom = weightSum + priorWeight;

    const shrunkenLeagueForm =
      weightSum > 0 ? (formSum + priorAnchor * priorWeight) / denom : priorAnchor;
    const shrunkenGdSignal = weightSum > 0 ? gdSum / denom : 0;
    let rawPower =
      weightSum > 0 ? (totalScoreSum + priorAnchor * priorWeight) / denom : priorAnchor;

    // 3. Cross-Division Cup Elo adjustment (bounded)
    const cupEloComponent = Math.max(-3.8, Math.min(3.8, raw.cupEloDelta * params.cupEloWeight));
    rawPower += cupEloComponent;

    // 4. Pedigree boost from trophies & recent finals (bounded)
    const pedigreeBoost = Math.min(5.8, Math.max(-1.0, recentMajorScore * params.pedigreeWeight));
    rawPower += pedigreeBoost;

    // 5. Form trend delta + Pythagorean GD-vs-PPG Luck Regression
    let formDelta = 0;
    let momentumComponent = 0;

    if (seasonScores.length >= 2) {
      const latestScore = seasonScores[seasonScores.length - 1].score;
      const prevSlice = seasonScores.slice(0, -1);
      const prevW = prevSlice.reduce((a, b) => a + b.weight, 0);
      const prevAvg =
        prevW > 0
          ? prevSlice.reduce((a, b) => a + b.score * b.weight, 0) / prevW
          : latestScore;
      formDelta = Math.round((latestScore - prevAvg) * 10) / 10;
      momentumComponent += Math.max(
        -2.4,
        Math.min(2.4, formDelta * params.formMomentumWeight)
      );
    }

    if (latestRec) {
      // Expected PPG implied by goal difference per match (archive-calibrated slope)
      const gdImpliedPpg =
        latestRec.seasonMeanPpg +
        params.gdToPpgSlope * (latestRec.gdPerMatch - latestRec.seasonMeanGd);
      const luckResidual = Math.max(-0.65, Math.min(0.65, latestRec.ppg - gdImpliedPpg));
      const latestRecency = Math.pow(
        params.recencyDecay,
        Math.max(0, targetSeasonIndex - 1 - latestRec.seasonIndex)
      );
      const reversionAdj = Math.max(
        -2.2,
        Math.min(2.2, luckResidual * params.reversionWeight * latestRecency)
      );
      momentumComponent += reversionAdj;
    }

    rawPower += momentumComponent;

    // 6. Per-Club Glicko-Style Bayesian Uncertainty (±σ)
    // Shrinks with effective weighted seasons, grows with historical season-to-season volatility & gaps
    const baseSampleSigma = 4.2 / Math.sqrt(weightSum + 0.55);
    let volSigma = 0.7;
    if (seasonScores.length >= 2) {
      const meanS = totalScoreSum / Math.max(1e-6, weightSum);
      let varSum = 0;
      for (let i = 0; i < seasonScores.length; i++) {
        const d = seasonScores[i].score - meanS;
        varSum += seasonScores[i].weight * d * d;
      }
      const stdDev = Math.sqrt(varSum / Math.max(1e-6, weightSum));
      volSigma = Math.min(2.4, stdDev * 0.24);
    }
    const seasonsSincePlayed = latestRec
      ? Math.max(1, targetSeasonIndex - latestRec.seasonIndex)
      : 3;
    const gapSigma = Math.min(1.6, Math.max(0, seasonsSincePlayed - 1) * 0.55);
    const ratingUncertainty = Math.max(
      1.1,
      Math.min(6.0, Math.round(Math.sqrt(baseSampleSigma * baseSampleSigma + volSigma * volSigma) * 10) / 10 + Math.round(gapSigma * 10) / 10)
    );

    // Fast-decaying 1-2 season league momentum + underlying GD score (for Momentum Expert)
    let fastWeightSum = 0;
    let fastScoreSum = 0;
    for (let i = 0; i < history.length; i++) {
      const rec = history[i];
      const age = Math.max(1, targetSeasonIndex - rec.seasonIndex);
      const fw = Math.pow(0.42, age - 1) * (rec.source === 'fulltable' ? 1.0 : 0.85);
      const tierBase = rec.tier === 'premier' ? 71.0 : gellhornBase;
      const gdImplied =
        rec.seasonMeanPpg + params.gdToPpgSlope * (rec.gdPerMatch - rec.seasonMeanGd);
      const blendedPpg = rec.ppg * 0.55 + gdImplied * 0.45;
      const sc =
        tierBase +
        (blendedPpg - rec.seasonMeanPpg) * params.ppgWeight +
        Math.max(-6.5, Math.min(6.5, (rec.gdPerMatch - rec.seasonMeanGd) * params.gdWeight * 1.12));
      fastScoreSum += sc * fw;
      fastWeightSum += fw;
    }
    const recentLeaguePower = Math.max(
      48,
      Math.min(
        95.5,
        Math.round(
          ((fastWeightSum > 0
            ? (fastScoreSum + priorAnchor * 0.35) / (fastWeightSum + 0.35)
            : priorAnchor) +
            Math.max(-2.8, Math.min(2.8, formDelta * 0.22))) *
            10
        ) / 10
      )
    );

    const clampedPower = Math.max(48, Math.min(95.5, Math.round(rawPower * 10) / 10));

    scored.set(club, {
      ...raw,
      history,
      recentMajorScore,
      recentHeistScore,
      recentSprunkScore,
      basePower: clampedPower,
      recentLeaguePower,
      ratingUncertainty: Math.min(6.2, Math.round(ratingUncertainty * 10) / 10),
      ratingBreakdown: {
        leagueForm: Math.round((shrunkenLeagueForm - priorAnchor) * 10) / 10,
        gdSignal: Math.round(shrunkenGdSignal * 10) / 10,
        cupElo: Math.round(cupEloComponent * 10) / 10,
        pedigree: Math.round(pedigreeBoost * 10) / 10,
        momentum: Math.round(momentumComponent * 10) / 10,
      },
      formDelta,
    });
  });

  return scored;
}

export function buildClubProfiles(
  state: AppState,
  targetSeasonIndex: number,
  params: ModelHyperparams = DEFAULT_MODEL_HYPERPARAMS
): Map<string, ClubProfile> {
  const raw = collectRawClubProfiles(state, targetSeasonIndex);
  return scoreClubProfiles(raw, targetSeasonIndex, params);
}

/**
 * Computes the 3 League Expert ratings (Multi-Season Power, Momentum/GD Surge, Parity)
 * and their adaptive ensemble blend for a club in its division.
 */
export function computeLeagueExpertRatings(
  club: string,
  origin: ClubOriginStatus,
  league: LeagueId,
  profiles: Map<string, ClubProfile>,
  params: ModelHyperparams,
  weights: LeagueExpertWeights = DEFAULT_LEAGUE_EXPERT_WEIGHTS
): {
  multiSeason: number;
  momentum: number;
  parity: number;
  ensemble: number;
  sigma: number;
} {
  const prof = profiles.get(club);
  const gellhornBase = 71.0 - params.tierGap;
  const divisionAnchor = league === 'premier' ? 71.0 : gellhornBase;
  const defaultBase =
    league === 'premier'
      ? origin === 'promoted'
        ? gellhornBase + Math.max(1.5, params.tierGap * 0.55)
        : 71.0
      : origin === 'relegated'
      ? gellhornBase + Math.max(1.5, params.tierGap * 0.45)
      : gellhornBase;

  let multiSeason = prof ? prof.basePower : defaultBase;
  let momentum = prof ? prof.recentLeaguePower : defaultBase;
  let sigma = prof ? prof.ratingUncertainty : 4.8;

  const latestRec = prof && prof.history.length > 0 ? prof.history[prof.history.length - 1] : null;
  const priorEliteSeasons = prof
    ? prof.history.filter((h) => h.tier === 'premier').length
    : 0;

  if (league === 'premier' && origin === 'promoted') {
    const promoRankFactor =
      latestRec?.tier === 'championship'
        ? latestRec.pos === 1
          ? 0.65
          : latestRec.pos === 2
            ? 0.05
            : -0.55
        : 0;
    const promoMarginFactor =
      latestRec?.tier === 'championship'
        ? Math.max(
            -0.85,
            Math.min(
              1.45,
              (latestRec.ppg - latestRec.seasonMeanPpg) * 1.4 +
                (latestRec.gdPerMatch - latestRec.seasonMeanGd) * 0.55 -
                0.55
            )
          )
        : 0;
    const eliteExpBonus = Math.min(0.95, priorEliteSeasons * 0.35);
    const totalBoost =
      params.promotedBoost +
      params.transitionMarginScale * (promoRankFactor + promoMarginFactor + eliteExpBonus);

    multiSeason = Math.min(multiSeason + totalBoost, 78.5);
    momentum = Math.min(momentum + totalBoost * 1.08, 79.5);
    const promoSigmaBump =
      priorEliteSeasons > 0 ? 0.55 : latestRec?.pos === 1 ? 0.75 : 1.05;
    sigma = Math.min(6.4, Math.round((sigma + promoSigmaBump) * 10) / 10);
  } else if (league === 'championship' && origin === 'relegated') {
    const slotsFromBottom =
      latestRec?.tier === 'premier' ? Math.max(0, latestRec.totalTeams - latestRec.pos) : 1;
    const relPosFactor =
      latestRec?.tier === 'premier'
        ? slotsFromBottom >= 2
          ? 0.55
          : slotsFromBottom === 1
            ? 0.0
            : -0.6
        : 0;
    const relMarginFactor =
      latestRec?.tier === 'premier'
        ? Math.max(
            -1.1,
            Math.min(
              0.8,
              (latestRec.ppg - latestRec.seasonMeanPpg) * 1.15 +
                (latestRec.gdPerMatch - latestRec.seasonMeanGd) * 0.4 +
                0.45
            )
          )
        : 0;
    const pedigreeBuffer =
      Math.min(
        0.85,
        Math.max(0, priorEliteSeasons - 1) * 0.25 + (prof?.eliteTitles ?? 0) * 0.35
      ) - (prof && prof.formDelta < -2.5 ? 0.45 : 0);
    const netShift =
      -params.relegatedPenalty +
      params.transitionMarginScale * (relPosFactor + relMarginFactor + pedigreeBuffer);

    multiSeason = Math.min(Math.max(multiSeason + netShift, gellhornBase + 0.5), 76.5);
    momentum = Math.min(Math.max(momentum + netShift, gellhornBase + 0.3), 76.5);
    const relSigmaBump = priorEliteSeasons >= 3 ? 0.5 : 0.75;
    sigma = Math.min(6.2, Math.round((sigma + relSigmaBump) * 10) / 10);
  }

  // Parity expert shrinks extreme spread back toward the division mean
  const parity = divisionAnchor + (multiSeason - divisionAnchor) * 0.62;
  const wSum = Math.max(1e-6, weights.multiSeason + weights.momentum + weights.parity);
  const ensemble = Math.max(
    46,
    Math.min(
      96,
      (multiSeason * weights.multiSeason +
        momentum * weights.momentum +
        parity * weights.parity) /
        wSum
    )
  );

  return { multiSeason, momentum, parity, ensemble, sigma };
}

export function getEffectiveDivisionRatingAndSigma(
  club: string,
  origin: ClubOriginStatus,
  league: LeagueId,
  profiles: Map<string, ClubProfile>,
  params: ModelHyperparams,
  weights: LeagueExpertWeights = DEFAULT_LEAGUE_EXPERT_WEIGHTS
): { rating: number; sigma: number } {
  const res = computeLeagueExpertRatings(club, origin, league, profiles, params, weights);
  return { rating: res.ensemble, sigma: res.sigma };
}

/**
 * Computes the 4 competing Cup Expert ratings (all centered near 70.0) and their
 * adaptive meta-ensemble blend for Leonida State Heist or Sprunk Cup.
 *
 * 1. leaguePower: League basePower adjusted by learned cross-tier cup gap scale.
 * 2. cupSpecialist: 100% DECOUPLED from league standing — Pure Cup Elo, group/KO survival,
 *    competition-specific pedigree, and giant-killer delta.
 * 3. momentum: Fast-decaying 1-2 season league + cup surge.
 * 4. parity: Flat high-upset tournament prior compressing favorite dominance.
 */
export function computeCupExpertRatings(
  club: string,
  tier: LeagueId,
  cupType: 'heist' | 'sprunk',
  profiles: Map<string, ClubProfile>,
  params: ModelHyperparams,
  config?: CupCalibrationConfig
): {
  leaguePower: number;
  cupSpecialist: number;
  momentum: number;
  parity: number;
  ensemble: number;
} {
  const prof = profiles.get(club);
  const tierGapScale =
    config?.tierGapScale ??
    (cupType === 'heist' ? params.heistTierGapScale : params.sprunkTierGapScale);
  const pedigreeScale = config?.pedigreeScale ?? params.cupPedigreeScale;
  const weights = config?.weights ?? DEFAULT_CUP_EXPERT_WEIGHTS;

  const fullGellhornBase = 71.0 - params.tierGap;
  const cupGellhornBase = 71.0 - params.tierGap * tierGapScale;

  // Expert 1: League Power Transfer (respects learned cross-tier cup gap compression)
  let leaguePower: number;
  if (prof) {
    if (tier === 'championship') {
      // Preserve club's relative strength within Gellhorn while adjusting cross-tier gap
      const relWithinTier = prof.basePower - fullGellhornBase;
      leaguePower = cupGellhornBase + relWithinTier;
    } else {
      leaguePower = prof.basePower;
    }
  } else {
    leaguePower = tier === 'premier' ? 71.0 : cupGellhornBase;
  }
  leaguePower = Math.max(46, Math.min(96, leaguePower));

  // Expert 2: Pure Cup Specialist & Decoupled Knockout Elo (ZERO league standing dependency!)
  const pureEloDelta =
    cupType === 'heist' ? prof?.heistEloDelta ?? 0 : prof?.sprunkEloDelta ?? 0;
  const rawPedigree =
    cupType === 'heist'
      ? (prof?.recentHeistScore ?? 0) * 0.72 +
        (prof?.heistWins ?? 0) * 0.85 +
        (prof?.heistSemis ?? 0) * 0.25
      : (prof?.recentSprunkScore ?? 0) * 0.68 +
        (prof?.sprunkWins ?? 0) * 0.78 +
        (prof?.sprunkSemis ?? 0) * 0.22;
  const koWins = cupType === 'heist' ? prof?.heistKoWins ?? 0 : prof?.sprunkKoWins ?? 0;
  const koLosses = cupType === 'heist' ? prof?.heistKoLosses ?? 0 : prof?.sprunkKoLosses ?? 0;
  const koRateAdj = ((koWins + 1.5) / (koWins + koLosses + 3.0) - 0.5) * 9.0;

  let groupSurvivalAdj = 0;
  if (cupType === 'heist' && prof && prof.heistGroupApps > 0) {
    // Penalizes clubs that repeatedly get grouped; rewards consistent group qualifiers
    const shrunkSurvival = (prof.heistGroupQuals + 1.2) / (prof.heistGroupApps + 2.4);
    groupSurvivalAdj = (shrunkSurvival - 0.5) * 7.5;
  }
  const giantKillerAdj = (prof?.giantKillerDelta ?? 0) * 0.85;

  const cupSpecialist = Math.max(
    48,
    Math.min(
      95,
      70.0 +
        pureEloDelta * 1.05 +
        Math.max(-3.5, Math.min(7.5, rawPedigree * pedigreeScale)) +
        koRateAdj +
        groupSurvivalAdj +
        giantKillerAdj
    )
  );

  // Expert 3: Recent Form & Cup Breakthrough Momentum (1-2 season fast horizon)
  const recentCupMom =
    cupType === 'heist' ? prof?.recentHeistMomentum ?? 0 : prof?.recentSprunkMomentum ?? 0;
  const recentLeagueAdj = prof
    ? tier === 'championship'
      ? cupGellhornBase + (prof.recentLeaguePower - fullGellhornBase)
      : prof.recentLeaguePower
    : leaguePower;
  const momentum = Math.max(
    48,
    Math.min(95, recentLeagueAdj * 0.55 + (70.0 + recentCupMom * 1.9 + pureEloDelta * 0.45) * 0.45)
  );

  // Expert 4: Flat Parity / Upset-Adjusted Prior (heavily compresses favorite advantage)
  const parity = Math.max(
    56,
    Math.min(82, 70.0 + (leaguePower - 70.0) * 0.24 + pureEloDelta * 0.22 + giantKillerAdj * 0.35)
  );

  const wSum = Math.max(
    1e-6,
    weights.leaguePower + weights.cupSpecialist + weights.momentum + weights.parity
  );
  const ensemble = Math.max(
    46,
    Math.min(
      96,
      (leaguePower * weights.leaguePower +
        cupSpecialist * weights.cupSpecialist +
        momentum * weights.momentum +
        parity * weights.parity) /
        wSum
    )
  );

  return { leaguePower, cupSpecialist, momentum, parity, ensemble };
}

export function getActualLeagueResults(
  state: AppState,
  league: LeagueId,
  seasonIndex: number
): Map<string, { pos: number; pts: number; mp: number }> {
  const map = new Map<string, { pos: number; pts: number; mp: number }>();
  const full = state.fullTables?.[`${league}_${seasonIndex}`];
  if (full && full.rows.length > 0) {
    const fallbackMp = Math.max(1, full.rows.length - 1);
    full.rows.forEach((r, idx) => {
      const c = cleanClubName(r.club, false);
      if (c) {
        const w = Number(r.w) || 0;
        const d = Number(r.d) || 0;
        const l = Number(r.l) || 0;
        const mp = Number(r.mp) || w + d + l || fallbackMp;
        const pos = Number(r.pos) || idx + 1;
        const pts = Number(r.pts) || w * 3 + d;
        map.set(c, { pos, pts, mp });
      }
    });
    return map;
  }

  const arr =
    league === 'premier' ? state.premierData[seasonIndex] : state.championshipData[seasonIndex];
  if (arr) {
    const slots = [
      { c: 1, mp: 2, w: 3, d: 4, l: 5, pts: 7 },
      { c: 8, mp: 9, w: 10, d: 11, l: 12, pts: 14 },
      { c: 15, mp: 16, w: 17, d: 18, l: 19, pts: 21 },
    ];
    slots.forEach((s, idx) => {
      const c = cleanClubName(arr[s.c], false);
      if (c) {
        const w = parseIntSafe(arr[s.w]);
        const d = parseIntSafe(arr[s.d]);
        const l = parseIntSafe(arr[s.l]);
        const mp = parseIntSafe(arr[s.mp]) || w + d + l || 19;
        map.set(c, { pos: idx + 1, pts: parseIntSafe(arr[s.pts]) || w * 3 + d, mp });
      }
    });
  }
  if (league === 'premier') {
    const rel = state.relegationData[seasonIndex];
    if (rel) {
      const slots = [
        { c: 1, mp: 2, w: 3, d: 4, l: 5, pts: 7 },
        { c: 8, mp: 9, w: 10, d: 11, l: 12, pts: 14 },
        { c: 15, mp: 16, w: 17, d: 18, l: 19, pts: 21 },
      ];
      slots.forEach((s, idx) => {
        const c = cleanClubName(rel[s.c], false);
        if (c && !map.has(c)) {
          const w = parseIntSafe(rel[s.w]);
          const d = parseIntSafe(rel[s.d]);
          const l = parseIntSafe(rel[s.l]);
          const mp = parseIntSafe(rel[s.mp]) || w + d + l || 19;
          map.set(c, { pos: 18 + idx, pts: parseIntSafe(rel[s.pts]) || w * 3 + d, mp });
        }
      });
    }
  }
  return map;
}
