import type { AppState, FullTableRow, LeagueId } from '../types';
import { cleanClubName, parseStatNumber } from './analytics';
import {
  buildClubProfiles,
  collectRawClubProfiles,
  createRng,
  DEFAULT_MODEL_HYPERPARAMS,
  detectCupFormat,
  getActualLeagueResults,
  getEffectiveDivisionRatingAndSigma,
  getLatestLoggedSeasonIndex,
  inferDivisionLineups,
  normalCdf,
  sampleGaussian,
  scoreClubProfiles,
  type CalibratedParamDelta,
  type ClubOriginStatus,
  type ClubProfile,
  type CupFormatDescriptor,
  type MidSeasonForecastResult,
  type MidSeasonProjectedRow,
  type ModelCalibrationSummary,
  type ModelHyperparams,
  type OverUnderEntry,
  type OverUnderResult,
  type PowerRankingEntry,
  type PreSeasonForecastResult,
  type ProjectedCupRow,
  type ProjectedLeagueRow,
  type RatingBreakdown,
  type SeasonBacktestAudit,
} from './predictionCore';

export {
  DEFAULT_MODEL_HYPERPARAMS,
  type CalibratedParamDelta,
  type ClubOriginStatus,
  type CupFormatDescriptor,
  type MidSeasonForecastResult,
  type MidSeasonProjectedRow,
  type ModelCalibrationSummary,
  type ModelHyperparams,
  type OverUnderEntry,
  type OverUnderResult,
  type PowerRankingEntry,
  type PreSeasonForecastResult,
  type ProjectedCupRow,
  type ProjectedLeagueRow,
  type RatingBreakdown,
  type SeasonBacktestAudit,
};

/* ============================================================================
 * STAGE 2: COUPLED WALK-FORWARD PROBABILISTIC CALIBRATION & BACKTEST ENGINE
 * Zero future leakage: fold s uses strictly seasons < s.
 * Minimizes Points RMSE + Rank MAE + Probabilistic Brier Score (Title/Top-3/Rel)
 * + Cup Knockout Log-Loss with adaptive L2 regularization.
 * ========================================================================== */

interface CalibrationLeagueFold {
  seasonIndex: number;
  league: LeagueId;
  weight: number;
  rawProfiles: Map<string, ClubProfile>;
  clubs: { club: string; origin: ClubOriginStatus }[];
  actuals: Map<string, { pos: number; pts: number; mp: number }>;
  isFullTable: boolean;
}

interface CalibrationCupMatchSample {
  seasonIndex: number;
  cupType: 'heist' | 'sprunk';
  winner: string;
  loser: string;
  isPens: boolean;
  rawProfiles: Map<string, ClubProfile>;
  tierMap: Map<string, LeagueId>;
}

interface FoldEvalMetrics {
  loss: number;
  ptsMae: number;
  ptsRmse: number;
  rankMae: number;
  spearman: number;
  brierScore: number;
  top3HitRate: number;
  relegationHitRate: number;
  champInTop3Rate: number;
  sampleCount: number;
  seasonAudit: SeasonBacktestAudit[];
}

const CALIBRATION_CACHE = new Map<string, ModelCalibrationSummary>();

function buildCalibrationFingerprint(state: AppState, cutoffSeasonIndex: number): string {
  const parts: string[] = [`v2:c:${cutoffSeasonIndex}`];
  for (let s = 0; s < cutoffSeasonIndex; s++) {
    const pf = state.fullTables?.[`premier_${s}`];
    if (pf) {
      parts.push(
        `pf${s}:${pf.rows.length}:${pf.rows.map((r) => `${r.club}=${r.pts}/${r.gd}/${r.d}`).join(',')}`
      );
    }
    const cf = state.fullTables?.[`championship_${s}`];
    if (cf) {
      parts.push(
        `cf${s}:${cf.rows.length}:${cf.rows.map((r) => `${r.club}=${r.pts}/${r.gd}/${r.d}`).join(',')}`
      );
    }
    const pr = state.premierData[s];
    if (pr?.[1]) parts.push(`p${s}:${pr[1]}:${pr[7]}:${pr[8]}:${pr[15]}`);
    const ch = state.championshipData[s];
    if (ch?.[1]) parts.push(`ch${s}:${ch[1]}:${ch[7]}:${ch[8]}:${ch[15]}`);
    const rl = state.relegationData[s];
    if (rl?.[1]) parts.push(`rl${s}:${rl[1]}:${rl[8]}:${rl[15]}`);
    const uc = state.uclData[s];
    if (uc?.[1]) parts.push(`u${s}:${uc[1]}:${uc[2]}:${uc[3]}:${uc[4]}:${uc[5] ?? ''}`);
    const cu = state.cupData[s];
    if (cu?.[1]) parts.push(`k${s}:${cu[1]}:${cu[2]}:${cu[3]}:${cu[4]}:${cu[5] ?? ''}`);
    const ua = state.cupTournaments?.[`ucl_${s}`];
    if (ua) parts.push(`ua${s}:${ua.rounds?.length ?? 0}:${ua.groups?.length ?? 0}:${ua.updatedAt ?? ''}`);
    const ca = state.cupTournaments?.[`cup_${s}`];
    if (ca) parts.push(`ca${s}:${ca.rounds?.length ?? 0}:${ca.groups?.length ?? 0}:${ca.updatedAt ?? ''}`);
  }
  return parts.join('|');
}

function computeSpearman(predRanks: number[], actualRanks: number[]): number {
  const m = predRanks.length;
  if (m < 3) return 0;
  let sumD2 = 0;
  for (let i = 0; i < m; i++) {
    const d = predRanks[i] - actualRanks[i];
    sumD2 += d * d;
  }
  return 1 - (6 * sumD2) / (m * (m * m - 1));
}

function pairOutcomeProbs(
  ratingA: number,
  ratingB: number,
  drawBiasA: number,
  drawBiasB: number,
  params: ModelHyperparams
): { pWinA: number; pDraw: number; pWinB: number } {
  const diff = ratingA - ratingB;
  const pairDrawBase = Math.max(
    0.13,
    Math.min(0.38, params.drawRate + (drawBiasA + drawBiasB) * 0.45)
  );
  const pDraw = Math.max(0.1, pairDrawBase * Math.exp(-(diff * diff) / 390));
  const pWinGivenDecisive = 1 / (1 + Math.exp(-diff / params.logisticScale));
  const pWinA = (1 - pDraw) * pWinGivenDecisive;
  const pWinB = Math.max(0, 1 - pDraw - pWinA);
  return { pWinA, pDraw, pWinB };
}

/**
 * Closed-form analytical league evaluation + variance-propagated Gaussian Brier Score.
 * Evaluates Points RMSE, Rank MAE, Spearman ρ, Title/Top-3/Relegation Brier Score,
 * and Hit Rates in < 0.25ms per candidate without inner Monte Carlo noise.
 */
function evaluateLeagueFoldsAnalytical(
  folds: CalibrationLeagueFold[],
  params: ModelHyperparams,
  buildAudit = false
): FoldEvalMetrics {
  let weightedSqErr = 0;
  let weightedAbsErr = 0;
  let weightedRankAbsErr = 0;
  let weightTotal = 0;
  let spearmanSum = 0;
  let spearmanWeight = 0;
  let brierSum = 0;
  let brierWeight = 0;
  let sampleCount = 0;

  let top3CorrectTotal = 0;
  let top3PossibleTotal = 0;
  let relCorrectTotal = 0;
  let relPossibleTotal = 0;
  let champInTop3Hits = 0;
  let champChecked = 0;

  const seasonAudit: SeasonBacktestAudit[] = [];

  for (let f = 0; f < folds.length; f++) {
    const fold = folds[f];
    const n = fold.clubs.length;
    if (n < 2) continue;

    const scored = scoreClubProfiles(fold.rawProfiles, fold.seasonIndex, params);
    const ratings = new Float64Array(n);
    const sigmas = new Float64Array(n);
    const drawBiases = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      const eff = getEffectiveDivisionRatingAndSigma(
        fold.clubs[i].club,
        fold.clubs[i].origin,
        fold.league,
        scored,
        params
      );
      ratings[i] = eff.rating;
      sigmas[i] = eff.sigma;
      drawBiases[i] = scored.get(fold.clubs[i].club)?.drawBias ?? 0;
    }

    // Detect single vs double round-robin schedule for this fold from actual MP
    const expectedSingleMp = Math.max(1, n - 1);
    let foldMpSum = 0;
    let foldMpCnt = 0;
    fold.actuals.forEach((a) => {
      if (a.mp > 0) {
        foldMpSum += a.mp;
        foldMpCnt++;
      }
    });
    const foldRoundScale =
      foldMpCnt > 0 ? Math.max(0.5, foldMpSum / foldMpCnt / expectedSingleMp) : 1;

    // Closed-form expected points, match variance, and rating-slope sensitivity ∂E[P]/∂r
    const expPts = new Float64Array(n);
    const matchVar = new Float64Array(n);
    const ptsSlope = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const { pWinA, pDraw, pWinB } = pairOutcomeProbs(
          ratings[i],
          ratings[j],
          drawBiases[i],
          drawBiases[j],
          params
        );
        const eI = (3 * pWinA + pDraw) * foldRoundScale;
        const eJ = (3 * pWinB + pDraw) * foldRoundScale;
        expPts[i] += eI;
        expPts[j] += eJ;

        // Exact match points variance scaled by round-robin legs
        const singleVarI = 9 * pWinA + pDraw - (3 * pWinA + pDraw) * (3 * pWinA + pDraw);
        const singleVarJ = 9 * pWinB + pDraw - (3 * pWinB + pDraw) * (3 * pWinB + pDraw);
        matchVar[i] += singleVarI * foldRoundScale;
        matchVar[j] += singleVarJ * foldRoundScale;

        // Derivative of expected points w.r.t. club rating
        const pDec = pWinA / Math.max(1e-6, 1 - pDraw);
        const dpdr = ((1 - pDraw) * pDec * (1 - pDec)) / params.logisticScale;
        const dEdR = 3 * dpdr * foldRoundScale;
        ptsSlope[i] += dEdR;
        ptsSlope[j] += dEdR;
      }
    }

    // Total points standard deviation including hierarchical per-club + season-shock uncertainty
    const ptsStd = new Float64Array(n);
    const shockVar = params.seasonVolatility * params.seasonVolatility;
    for (let i = 0; i < n; i++) {
      const latentVar = (sigmas[i] * sigmas[i] + shockVar) * ptsSlope[i] * ptsSlope[i];
      ptsStd[i] = Math.sqrt(Math.max(1.5, matchVar[i] + latentVar));
    }

    // Rank indices by expected points descending
    const order = Array.from({ length: n }, (_, i) => i);
    order.sort((a, b) => expPts[b] - expPts[a] || ratings[b] - ratings[a]);
    const predPos = new Int32Array(n);
    for (let rank = 0; rank < n; rank++) {
      predPos[order[rank]] = rank + 1;
    }

    // Analytical Gaussian thresholds for Title (1st), Top-3 (3rd/4th midpoint), and Relegation (bottom 3)
    const sortedExp = order.map((idx) => expPts[idx]);
    const titleCut = n >= 2 ? (sortedExp[0] + sortedExp[1]) * 0.5 + 1.2 : sortedExp[0];
    const top3Cut =
      n >= 4 ? (sortedExp[2] + sortedExp[3]) * 0.5 : sortedExp[Math.max(0, n - 1)];
    const relCutoffIdx = Math.max(0, n - 3);
    const relCut =
      n >= 6
        ? (sortedExp[relCutoffIdx - 1] + sortedExp[relCutoffIdx]) * 0.5
        : sortedExp[n - 1] - 2;

    // Raw Gaussian zone probabilities normalized cleanly to expected counts (1 champ, 3 top-3, 3 rel)
    const rawTitle = new Float64Array(n);
    const rawTop3 = new Float64Array(n);
    const rawRel = new Float64Array(n);
    let sumT = 0;
    let sum3 = 0;
    let sumR = 0;

    for (let i = 0; i < n; i++) {
      const s = ptsStd[i];
      rawTitle[i] = Math.max(1e-4, 1 - normalCdf((titleCut - expPts[i]) / s));
      rawTop3[i] = Math.max(1e-4, 1 - normalCdf((top3Cut - expPts[i]) / s));
      rawRel[i] = Math.max(1e-4, normalCdf((relCut - expPts[i]) / s));
      sumT += rawTitle[i];
      sum3 += rawTop3[i];
      sumR += rawRel[i];
    }

    const pTitle = new Float64Array(n);
    const pTop3 = new Float64Array(n);
    const pRel = new Float64Array(n);
    const targetTop3 = Math.min(3, n);
    const targetRel = n >= 6 ? 3 : 0;

    for (let i = 0; i < n; i++) {
      pTitle[i] = Math.min(0.96, rawTitle[i] / Math.max(1e-6, sumT));
      pTop3[i] = Math.min(0.98, (rawTop3[i] * targetTop3) / Math.max(1e-6, sum3));
      pRel[i] = targetRel > 0 ? Math.min(0.98, (rawRel[i] * targetRel) / Math.max(1e-6, sumR)) : 0;
    }

    const foldPredRanks: number[] = [];
    const foldActRanks: number[] = [];
    const expectedSeasonMp = Math.max(1, expectedSingleMp * foldRoundScale);

    let foldAbsPts = 0;
    let foldAbsRank = 0;
    let foldBrier = 0;
    let foldBrierCount = 0;
    let foldCount = 0;
    let foldTop3Hits = 0;
    let foldRelHits = 0;
    let actualChampName = '';
    let actualChampPredRank: number | null = null;

    for (let i = 0; i < n; i++) {
      const clubName = fold.clubs[i].club;
      const actual = fold.actuals.get(clubName);
      if (!actual) continue;

      const mpScale = actual.mp > 0 ? actual.mp / expectedSeasonMp : 1;
      const scaledExpPts = expPts[i] * mpScale;
      const ptsDiff = actual.pts - scaledExpPts;
      const rankDiff = Math.abs(actual.pos - predPos[i]);

      weightedSqErr += fold.weight * ptsDiff * ptsDiff;
      weightedAbsErr += fold.weight * Math.abs(ptsDiff);
      weightedRankAbsErr += fold.weight * rankDiff;
      weightTotal += fold.weight;
      sampleCount++;

      foldAbsPts += Math.abs(ptsDiff);
      foldAbsRank += rankDiff;
      foldCount++;

      // Brier score across Title, Top-3, and Relegation outcomes
      const yTitle = actual.pos === 1 ? 1 : 0;
      const yTop3 = actual.pos <= 3 ? 1 : 0;
      const yRel = n >= 6 && actual.pos > n - 3 ? 1 : 0;

      const bTitle = (pTitle[i] - yTitle) * (pTitle[i] - yTitle);
      const bTop3 = (pTop3[i] - yTop3) * (pTop3[i] - yTop3);
      const bRel = targetRel > 0 ? (pRel[i] - yRel) * (pRel[i] - yRel) : 0;
      const clubBrier = targetRel > 0 ? (bTitle * 1.4 + bTop3 + bRel) / 3.4 : (bTitle * 1.4 + bTop3) / 2.4;

      brierSum += fold.weight * clubBrier;
      brierWeight += fold.weight;
      foldBrier += clubBrier;
      foldBrierCount++;

      if (actual.pos === 1) {
        actualChampName = clubName;
        actualChampPredRank = predPos[i];
      }
      if (actual.pos <= 3 && predPos[i] <= 3) foldTop3Hits++;
      if (targetRel > 0 && actual.pos > n - 3 && predPos[i] > n - 3) foldRelHits++;

      foldPredRanks.push(predPos[i]);
      foldActRanks.push(actual.pos);
    }

    if (actualChampName) {
      champChecked++;
      if (actualChampPredRank !== null && actualChampPredRank <= 3) champInTop3Hits++;
    }
    if (foldCount >= 4) {
      top3CorrectTotal += foldTop3Hits;
      top3PossibleTotal += Math.min(3, foldCount);
      if (targetRel > 0 && fold.isFullTable) {
        relCorrectTotal += foldRelHits;
        relPossibleTotal += 3;
      }
    }

    if (foldPredRanks.length >= 4) {
      const pSorted = [...foldPredRanks].sort((a, b) => a - b);
      const aSorted = [...foldActRanks].sort((a, b) => a - b);
      const relPred = foldPredRanks.map((v) => pSorted.indexOf(v) + 1);
      const relAct = foldActRanks.map((v) => aSorted.indexOf(v) + 1);
      spearmanSum += fold.weight * computeSpearman(relPred, relAct);
      spearmanWeight += fold.weight;
    }

    if (buildAudit && foldCount > 0 && actualChampName) {
      seasonAudit.push({
        seasonIndex: fold.seasonIndex,
        league: fold.league,
        predictedChamp: fold.clubs[order[0]].club,
        actualChamp: actualChampName,
        actualChampPredRank,
        ptsMae: Math.round((foldAbsPts / foldCount) * 100) / 100,
        rankMae: Math.round((foldAbsRank / foldCount) * 100) / 100,
        brierScore:
          foldBrierCount > 0 ? Math.round((foldBrier / foldBrierCount) * 1000) / 1000 : 0,
        top3Hits: foldTop3Hits,
        relegationHits: foldRelHits,
        clubCount: foldCount,
      });
    }
  }

  if (weightTotal === 0 || sampleCount === 0) {
    return {
      loss: 0,
      ptsMae: 0,
      ptsRmse: 0,
      rankMae: 0,
      spearman: 0,
      brierScore: 0,
      top3HitRate: 0,
      relegationHitRate: 0,
      champInTop3Rate: 0,
      sampleCount: 0,
      seasonAudit: [],
    };
  }

  const ptsRmse = Math.sqrt(weightedSqErr / weightTotal);
  const ptsMae = weightedAbsErr / weightTotal;
  const rankMae = weightedRankAbsErr / weightTotal;
  const spearman = spearmanWeight > 0 ? spearmanSum / spearmanWeight : 0;
  const brierScore = brierWeight > 0 ? brierSum / brierWeight : 0;
  const top3HitRate = top3PossibleTotal > 0 ? (top3CorrectTotal / top3PossibleTotal) * 100 : 0;
  const relegationHitRate = relPossibleTotal > 0 ? (relCorrectTotal / relPossibleTotal) * 100 : 0;
  const champInTop3Rate = champChecked > 0 ? (champInTop3Hits / champChecked) * 100 : 0;

  // Adaptive L2 regularization toward domain priors — relaxes smoothly as archive grows
  const regSpecs: { key: keyof ModelHyperparams; span: number }[] = [
    { key: 'recencyDecay', span: 0.24 },
    { key: 'trophyDecay', span: 0.24 },
    { key: 'priorWeight', span: 0.45 },
    { key: 'ppgWeight', span: 3.8 },
    { key: 'gdWeight', span: 2.2 },
    { key: 'tierGap', span: 3.5 },
    { key: 'pedigreeWeight', span: 0.22 },
    { key: 'cupEloWeight', span: 0.22 },
    { key: 'formMomentumWeight', span: 0.16 },
    { key: 'reversionWeight', span: 1.8 },
    { key: 'logisticScale', span: 4.2 },
    { key: 'seasonVolatility', span: 1.8 },
    { key: 'promotedBoost', span: 2.0 },
    { key: 'relegatedPenalty', span: 1.6 },
  ];
  let regPenalty = 0;
  for (let i = 0; i < regSpecs.length; i++) {
    const spec = regSpecs[i];
    const z = (params[spec.key] - DEFAULT_MODEL_HYPERPARAMS[spec.key]) / spec.span;
    regPenalty += z * z;
  }
  const regStrength = 0.24 / Math.sqrt(Math.max(1, sampleCount / 22));
  // Joint deterministic + probabilistic calibration objective
  const loss = ptsRmse + 0.68 * rankMae + 14.0 * brierScore + regStrength * regPenalty;

  return {
    loss,
    ptsMae,
    ptsRmse,
    rankMae,
    spearman,
    brierScore,
    top3HitRate,
    relegationHitRate,
    champInTop3Rate,
    sampleCount,
    seasonAudit,
  };
}

function evaluateCupLogLoss(
  samples: CalibrationCupMatchSample[],
  params: ModelHyperparams
): { rawLogLoss: number; regLoss: number } {
  if (samples.length === 0) return { rawLogLoss: 0, regLoss: 0 };
  const profileCache = new Map<number, Map<string, ClubProfile>>();
  const getScored = (seasonIndex: number, raw: Map<string, ClubProfile>) => {
    let sc = profileCache.get(seasonIndex);
    if (!sc) {
      sc = scoreClubProfiles(raw, seasonIndex, params);
      profileCache.set(seasonIndex, sc);
    }
    return sc;
  };

  let logLossSum = 0;
  for (let i = 0; i < samples.length; i++) {
    const smp = samples[i];
    const scored = getScored(smp.seasonIndex, smp.rawProfiles);
    const scale =
      smp.cupType === 'heist' ? params.heistLogisticScale : params.sprunkLogisticScale;

    const getCupR = (club: string) => {
      const prof = scored.get(club);
      const tier = smp.tierMap.get(club) ?? 'premier';
      const defaultBase = tier === 'premier' ? 71.0 : Math.max(54, 71.0 - params.tierGap - 1.5);
      const basePower = prof ? prof.basePower : defaultBase;
      const rawPed =
        smp.cupType === 'heist'
          ? (prof?.recentHeistScore ?? 0) * 0.5 + (prof?.heistWins ?? 0) * 0.6
          : (prof?.recentSprunkScore ?? 0) * 0.44 + (prof?.sprunkWins ?? 0) * 0.48;
      const ped = rawPed * params.cupPedigreeScale;
      const cupEloExtra = (prof?.cupEloDelta ?? 0) * 0.22;
      return Math.min(98, Math.max(46, basePower + Math.max(-2.2, Math.min(6.5, ped)) + cupEloExtra));
    };

    const diff = getCupR(smp.winner) - getCupR(smp.loser);
    // Include realistic knockout shootout compression when predicting knockout advancement
    const pRegDraw = Math.max(0.12, params.drawRate * Math.exp(-(diff * diff) / 390));
    const pRegWin = (1 - pRegDraw) / (1 + Math.exp(-diff / scale));
    const pShootoutWin = 1 / (1 + Math.exp(-diff / (scale * 1.9)));
    const pAdvance = Math.max(0.02, Math.min(0.98, pRegWin + pRegDraw * pShootoutWin));
    logLossSum += -Math.log(pAdvance);
  }

  const rawLogLoss = logLossSum / samples.length;
  const regStrength = 0.035 / Math.sqrt(Math.max(1, samples.length / 12));
  const zH = (params.heistLogisticScale - DEFAULT_MODEL_HYPERPARAMS.heistLogisticScale) / 4.5;
  const zS = (params.sprunkLogisticScale - DEFAULT_MODEL_HYPERPARAMS.sprunkLogisticScale) / 5.5;
  const zP = (params.cupPedigreeScale - DEFAULT_MODEL_HYPERPARAMS.cupPedigreeScale) / 0.55;
  return {
    rawLogLoss,
    regLoss: rawLogLoss + regStrength * (zH * zH + zS * zS + zP * zP),
  };
}

function buildLearnedInsights(
  params: ModelHyperparams,
  empiricalDrawRate: number | null,
  evaluatedSeasons: number,
  errorReductionPct: number,
  brierReductionPct: number,
  heistFormat: CupFormatDescriptor
): string[] {
  const insights: string[] = [];

  if (params.seasonVolatility >= DEFAULT_MODEL_HYPERPARAMS.seasonVolatility + 0.65) {
    insights.push(
      `High season-to-season volatility detected (±${params.seasonVolatility.toFixed(1)} rating shock) — title & relegation odds widened to curb overconfidence.`
    );
  } else if (params.seasonVolatility <= DEFAULT_MODEL_HYPERPARAMS.seasonVolatility - 0.65) {
    insights.push(
      `Stable league hierarchy detected (±${params.seasonVolatility.toFixed(1)} season shock) — top clubs sustain form reliably year to year.`
    );
  }

  if (params.gdWeight >= DEFAULT_MODEL_HYPERPARAMS.gdWeight + 0.55) {
    insights.push(
      `Goal difference strongly outperforms raw points for predicting next season (${params.gdWeight.toFixed(1)} GD weight, luck reversion ${params.reversionWeight.toFixed(1)}).`
    );
  } else if (params.ppgWeight >= DEFAULT_MODEL_HYPERPARAMS.ppgWeight + 0.9) {
    insights.push(
      `Points-per-game carries stronger repeatability than goal margin in your league (${params.ppgWeight.toFixed(1)} PPG weight).`
    );
  }

  if (params.recencyDecay >= DEFAULT_MODEL_HYPERPARAMS.recencyDecay + 0.06) {
    insights.push(
      `Dynasty persistence: multi-season track record holds higher weight (${Math.round(params.recencyDecay * 100)}% retention).`
    );
  } else if (params.recencyDecay <= DEFAULT_MODEL_HYPERPARAMS.recencyDecay - 0.06) {
    insights.push(
      `Fast-shifting meta: most recent season dominates club power (${Math.round(params.recencyDecay * 100)}% retention).`
    );
  }

  if (params.tierGap >= DEFAULT_MODEL_HYPERPARAMS.tierGap + 0.9) {
    insights.push(
      `Steeper Elite-to-Gellhorn gap (${params.tierGap.toFixed(1)} rating pts) calibrated from promoted & cross-tier results.`
    );
  } else if (params.tierGap <= DEFAULT_MODEL_HYPERPARAMS.tierGap - 0.9) {
    insights.push(
      `Competitive pyramid: Port Gellhorn clubs bridge closer to Elite strength (${params.tierGap.toFixed(1)} rating gap).`
    );
  }

  if (empiricalDrawRate !== null && Math.abs(empiricalDrawRate - DEFAULT_MODEL_HYPERPARAMS.drawRate) >= 0.025) {
    insights.push(
      `Empirical draw rate calibrated to ${(params.drawRate * 100).toFixed(1)}% (raw ${(empiricalDrawRate * 100).toFixed(1)}%).`
    );
  }

  if (heistFormat.mode !== 'open_knockout') {
    insights.push(`Leonida Heist format auto-detected: ${heistFormat.label} (${heistFormat.sourceNote}).`);
  }

  if (insights.length === 0) {
    insights.push(
      `Probabilistic calibration active across ${evaluatedSeasons} prior seasons (${
        errorReductionPct > 0 || brierReductionPct > 0
          ? `${errorReductionPct.toFixed(1)}% error gain · ${brierReductionPct.toFixed(1)}% Brier gain`
          : 'well-calibrated fit'
      }).`
    );
  }

  return insights.slice(0, 5);
}

function buildParamDeltas(params: ModelHyperparams): CalibratedParamDelta[] {
  const defs: {
    key: keyof ModelHyperparams;
    label: string;
    decimals: number;
    suffix?: string;
    scale?: number;
  }[] = [
    { key: 'recencyDecay', label: 'Recency Retention', decimals: 0, suffix: '%', scale: 100 },
    { key: 'seasonVolatility', label: 'Season Shock (±σ)', decimals: 1 },
    { key: 'ppgWeight', label: 'PPG Weight', decimals: 1 },
    { key: 'gdWeight', label: 'GD Signal', decimals: 1 },
    { key: 'reversionWeight', label: 'Luck Reversion', decimals: 1 },
    { key: 'tierGap', label: 'Division Gap', decimals: 1, suffix: ' pts' },
    { key: 'logisticScale', label: 'League Parity', decimals: 1 },
    { key: 'drawRate', label: 'Draw Rate', decimals: 1, suffix: '%', scale: 100 },
    { key: 'cupEloWeight', label: 'Cup Elo Signal', decimals: 2 },
    { key: 'pedigreeWeight', label: 'Trophy Pedigree', decimals: 2 },
    { key: 'heistLogisticScale', label: 'Heist Parity', decimals: 1 },
    { key: 'sprunkLogisticScale', label: 'Sprunk Parity', decimals: 1 },
  ];

  return defs.map((d) => {
    const mult = d.scale ?? 1;
    const roundFactor = Math.pow(10, d.decimals);
    return {
      key: d.key,
      label: d.label,
      defaultValue: Math.round(DEFAULT_MODEL_HYPERPARAMS[d.key] * mult * roundFactor) / roundFactor,
      learnedValue: Math.round(params[d.key] * mult * roundFactor) / roundFactor,
      decimals: d.decimals,
      suffix: d.suffix,
    };
  });
}

export function calibratePredictionModel(
  state: AppState,
  cutoffSeasonIndex: number,
  enabled = true
): ModelCalibrationSummary {
  const heistFormat = detectCupFormat(state, 'ucl', Math.max(1, cutoffSeasonIndex));

  if (!enabled || cutoffSeasonIndex <= 1) {
    return {
      enabled,
      isCalibrated: false,
      cutoffSeasonIndex,
      evaluatedSeasons: 0,
      evaluatedClubSeasons: 0,
      evaluatedCupSamples: 0,
      empiricalDrawRate: null,
      baselinePtsMae: 0,
      calibratedPtsMae: 0,
      baselinePtsRmse: 0,
      calibratedPtsRmse: 0,
      baselineRankMae: 0,
      calibratedRankMae: 0,
      baselineSpearman: 0,
      calibratedSpearman: 0,
      baselineBrier: 0,
      calibratedBrier: 0,
      top3HitRate: 0,
      relegationHitRate: 0,
      champInTop3Rate: 0,
      baselineCupLogLoss: null,
      calibratedCupLogLoss: null,
      errorReductionPct: 0,
      brierReductionPct: 0,
      params: { ...DEFAULT_MODEL_HYPERPARAMS },
      paramDeltas: buildParamDeltas(DEFAULT_MODEL_HYPERPARAMS),
      insights: [
        enabled
          ? 'Log at least 2 completed seasons to activate walk-forward probabilistic calibration.'
          : 'Static baseline parameters active. Switch to Auto-Calibrated to learn from past seasons.',
      ],
      seasonAudit: [],
    };
  }

  const fingerprint = buildCalibrationFingerprint(state, cutoffSeasonIndex);
  const cached = CALIBRATION_CACHE.get(fingerprint);
  if (cached) return cached;

  // 1. Empirical draw rate strictly < cutoffSeasonIndex
  let totalDraws = 0;
  let totalMp = 0;
  for (let s = 0; s < cutoffSeasonIndex; s++) {
    for (const lg of ['premier', 'championship'] as const) {
      const ft = state.fullTables?.[`${lg}_${s}`];
      if (!ft?.rows?.length) continue;
      ft.rows.forEach((r) => {
        const mp = r.mp || r.w + r.d + r.l;
        if (mp > 0 && r.d >= 0) {
          totalDraws += r.d;
          totalMp += mp;
        }
      });
    }
  }
  const empiricalDrawRate = totalMp >= 20 ? totalDraws / totalMp : null;
  const calibratedDrawRate =
    empiricalDrawRate !== null
      ? Math.max(
          0.16,
          Math.min(0.35, (totalDraws + 70 * DEFAULT_MODEL_HYPERPARAMS.drawRate) / (totalMp + 70))
        )
      : DEFAULT_MODEL_HYPERPARAMS.drawRate;

  // 2. Build strict Leave-Future-Out walk-forward folds
  const folds: CalibrationLeagueFold[] = [];
  const cupSamples: CalibrationCupMatchSample[] = [];
  const evaluatedSeasonSet = new Set<number>();

  for (let s = 1; s < cutoffSeasonIndex; s++) {
    const rawProfiles = collectRawClubProfiles(state, s);
    const lineups = inferDivisionLineups(state, s);
    const recencyWeight = Math.pow(0.9, Math.max(0, cutoffSeasonIndex - 1 - s));

    for (const lg of ['premier', 'championship'] as const) {
      const actuals = getActualLeagueResults(state, lg, s);
      if (actuals.size < 4) continue;

      const baseClubs = lg === 'premier' ? lineups.eliteClubs : lineups.gellhornClubs;
      const seen = new Set(baseClubs.map((c) => c.club));
      const clubs = [...baseClubs];
      actuals.forEach((_val, clubName) => {
        if (!seen.has(clubName)) {
          seen.add(clubName);
          clubs.push({ club: clubName, origin: 'returning' });
        }
      });
      if (clubs.length < 4) continue;

      const isFullTable = Boolean(state.fullTables?.[`${lg}_${s}`]?.rows?.length);
      folds.push({
        seasonIndex: s,
        league: lg,
        weight: recencyWeight * (isFullTable ? 1.0 : 0.45),
        rawProfiles,
        clubs,
        actuals,
        isFullTable,
      });
      evaluatedSeasonSet.add(s);
    }

    const tierMap = new Map<string, LeagueId>();
    lineups.eliteClubs.forEach((c) => tierMap.set(c.club, 'premier'));
    lineups.gellhornClubs.forEach((c) => {
      if (!tierMap.has(c.club)) tierMap.set(c.club, 'championship');
    });

    for (const cupDef of [
      { key: `ucl_${s}`, cupType: 'heist' as const, row: state.uclData[s] },
      { key: `cup_${s}`, cupType: 'sprunk' as const, row: state.cupData[s] },
    ]) {
      const arc = state.cupTournaments?.[cupDef.key];
      let addedFromArchive = false;
      if (arc?.rounds?.length) {
        arc.rounds.forEach((rd) => {
          rd.matches.forEach((m) => {
            if (m.isBye) return;
            const h = cleanClubName(m.homeClub, false);
            const a = cleanClubName(m.awayClub, false);
            if (!h || !a || h === 'BYE' || a === 'BYE') return;
            let winner = m.winnerSide === 'home' ? h : m.winnerSide === 'away' ? a : '';
            if (!winner) {
              const hs = parseStatNumber(m.homeScore);
              const as = parseStatNumber(m.awayScore);
              if (hs !== null && as !== null && hs !== as) winner = hs > as ? h : a;
            }
            if (!winner) return;
            const loser = winner === h ? a : winner === a ? h : '';
            if (!loser) return;
            cupSamples.push({
              seasonIndex: s,
              cupType: cupDef.cupType,
              winner,
              loser,
              isPens: m.decidedBy === 'PENS' || Boolean(m.penScore?.trim()),
              rawProfiles,
              tierMap,
            });
            addedFromArchive = true;
          });
        });
      }
      if (!addedFromArchive && cupDef.row) {
        const w = cleanClubName(cupDef.row[1], false);
        const l = cleanClubName(cupDef.row[4], false);
        if (w && l && w !== l) {
          cupSamples.push({
            seasonIndex: s,
            cupType: cupDef.cupType,
            winner: w,
            loser: l,
            isPens: Boolean((cupDef.row[5] ?? '').trim() || (cupDef.row[6] ?? '').trim()),
            rawProfiles,
            tierMap,
          });
        }
      }
    }
  }

  if (folds.length === 0) {
    const fallbackParams: ModelHyperparams = {
      ...DEFAULT_MODEL_HYPERPARAMS,
      drawRate: Math.round(calibratedDrawRate * 1000) / 1000,
    };
    return {
      enabled: true,
      isCalibrated: empiricalDrawRate !== null,
      cutoffSeasonIndex,
      evaluatedSeasons: 0,
      evaluatedClubSeasons: 0,
      evaluatedCupSamples: cupSamples.length,
      empiricalDrawRate,
      baselinePtsMae: 0,
      calibratedPtsMae: 0,
      baselinePtsRmse: 0,
      calibratedPtsRmse: 0,
      baselineRankMae: 0,
      calibratedRankMae: 0,
      baselineSpearman: 0,
      calibratedSpearman: 0,
      baselineBrier: 0,
      calibratedBrier: 0,
      top3HitRate: 0,
      relegationHitRate: 0,
      champInTop3Rate: 0,
      baselineCupLogLoss: null,
      calibratedCupLogLoss: null,
      errorReductionPct: 0,
      brierReductionPct: 0,
      params: fallbackParams,
      paramDeltas: buildParamDeltas(fallbackParams),
      insights: ['Log at least 2 full league seasons to activate multi-season probabilistic calibration.'],
      seasonAudit: [],
    };
  }

  const baselineEval = evaluateLeagueFoldsAnalytical(folds, DEFAULT_MODEL_HYPERPARAMS, false);

  const bestParams: ModelHyperparams = {
    ...DEFAULT_MODEL_HYPERPARAMS,
    drawRate: Math.round(calibratedDrawRate * 1000) / 1000,
  };
  let bestEval = evaluateLeagueFoldsAnalytical(folds, bestParams, false);

  // 3A. Coupled diagonal warm-start probes for correlated pairs:
  // (ppgWeight vs gdWeight) and (logisticScale vs seasonVolatility)
  const tryCandidate = (cand: ModelHyperparams) => {
    const ev = evaluateLeagueFoldsAnalytical(folds, cand, false);
    if (ev.loss < bestEval.loss - 1e-4) {
      Object.assign(bestParams, cand);
      bestEval = ev;
    }
  };

  for (const [ppgShift, gdShift] of [
    [-2.0, 1.5],
    [2.0, -1.2],
    [-1.2, 2.2],
    [1.4, 1.2],
  ]) {
    tryCandidate({
      ...bestParams,
      ppgWeight: Math.max(4.5, Math.min(14.5, bestParams.ppgWeight + ppgShift)),
      gdWeight: Math.max(1.2, Math.min(7.5, bestParams.gdWeight + gdShift)),
    });
  }

  for (const [scaleShift, volShift] of [
    [-2.0, 1.2],
    [2.2, -1.0],
    [1.8, 1.4],
    [-1.8, -0.9],
  ]) {
    tryCandidate({
      ...bestParams,
      logisticScale: Math.max(6.2, Math.min(18.0, bestParams.logisticScale + scaleShift)),
      seasonVolatility: Math.max(0.8, Math.min(6.2, bestParams.seasonVolatility + volShift)),
    });
  }

  // 3B. Multi-scale coordinate + coupled conjugate refinement across all 14 league parameters
  const leagueSearchSpace: {
    key: keyof ModelHyperparams;
    min: number;
    max: number;
    steps: number[];
  }[] = [
    { key: 'recencyDecay', min: 0.36, max: 0.9, steps: [0.1, 0.04, 0.015] },
    { key: 'seasonVolatility', min: 0.8, max: 6.2, steps: [1.1, 0.45, 0.18] },
    { key: 'ppgWeight', min: 4.5, max: 14.5, steps: [1.8, 0.7, 0.25] },
    { key: 'gdWeight', min: 1.0, max: 7.5, steps: [1.1, 0.45, 0.18] },
    { key: 'logisticScale', min: 6.2, max: 18.0, steps: [2.0, 0.8, 0.3] },
    { key: 'reversionWeight', min: -4.2, max: 2.2, steps: [1.1, 0.45, 0.18] },
    { key: 'priorWeight', min: 0.22, max: 1.5, steps: [0.22, 0.09, 0.03] },
    { key: 'tierGap', min: 3.5, max: 12.5, steps: [1.5, 0.6, 0.22] },
    { key: 'cupEloWeight', min: 0.0, max: 0.65, steps: [0.14, 0.06, 0.025] },
    { key: 'pedigreeWeight', min: 0.04, max: 0.6, steps: [0.1, 0.04, 0.015] },
    { key: 'trophyDecay', min: 0.45, max: 0.92, steps: [0.1, 0.04, 0.015] },
    { key: 'formMomentumWeight', min: -0.2, max: 0.32, steps: [0.09, 0.035, 0.015] },
    { key: 'promotedBoost', min: -1.8, max: 3.5, steps: [0.9, 0.35, 0.15] },
    { key: 'relegatedPenalty', min: -1.5, max: 3.0, steps: [0.8, 0.32, 0.12] },
  ];

  for (let pass = 0; pass < 3; pass++) {
    for (let p = 0; p < leagueSearchSpace.length; p++) {
      const dim = leagueSearchSpace[p];
      const step = dim.steps[pass];
      const currentVal = bestParams[dim.key];

      for (const dir of [-1, 1]) {
        const candidateVal = Math.max(dim.min, Math.min(dim.max, currentVal + dir * step));
        if (Math.abs(candidateVal - currentVal) < 1e-6) continue;
        tryCandidate({ ...bestParams, [dim.key]: candidateVal });
      }
    }
    // Coupled step after each pass on (ppgWeight, gdWeight) and (logisticScale, seasonVolatility)
    const dStep = pass === 0 ? 0.9 : pass === 1 ? 0.38 : 0.15;
    for (const dir of [-1, 1]) {
      tryCandidate({
        ...bestParams,
        ppgWeight: Math.max(4.5, Math.min(14.5, bestParams.ppgWeight + dir * dStep)),
        gdWeight: Math.max(1.0, Math.min(7.5, bestParams.gdWeight - dir * dStep * 0.65)),
      });
      tryCandidate({
        ...bestParams,
        logisticScale: Math.max(6.2, Math.min(18.0, bestParams.logisticScale + dir * dStep)),
        seasonVolatility: Math.max(0.8, Math.min(6.2, bestParams.seasonVolatility - dir * dStep * 0.45)),
      });
    }
  }

  // 4. Calibrate cup parity & cup pedigree minimizing knockout Log-Loss
  let baselineCupLogLoss: number | null = null;
  let calibratedCupLogLoss: number | null = null;

  if (cupSamples.length >= 2) {
    const baseCup = evaluateCupLogLoss(cupSamples, DEFAULT_MODEL_HYPERPARAMS);
    baselineCupLogLoss = Math.round(baseCup.rawLogLoss * 1000) / 1000;
    let bestCup = evaluateCupLogLoss(cupSamples, bestParams);

    const cupSearchSpace: {
      key: keyof ModelHyperparams;
      min: number;
      max: number;
      steps: number[];
    }[] = [
      { key: 'heistLogisticScale', min: 6.8, max: 19.0, steps: [2.2, 0.85, 0.3] },
      { key: 'sprunkLogisticScale', min: 7.5, max: 22.0, steps: [2.4, 0.95, 0.35] },
      { key: 'cupPedigreeScale', min: 0.2, max: 1.9, steps: [0.3, 0.12, 0.05] },
    ];

    for (let pass = 0; pass < 3; pass++) {
      for (let p = 0; p < cupSearchSpace.length; p++) {
        const dim = cupSearchSpace[p];
        const step = dim.steps[pass];
        const currentVal = bestParams[dim.key];
        for (const dir of [-1, 1]) {
          const candidateVal = Math.max(dim.min, Math.min(dim.max, currentVal + dir * step));
          if (Math.abs(candidateVal - currentVal) < 1e-6) continue;
          const cand: ModelHyperparams = { ...bestParams, [dim.key]: candidateVal };
          const evCup = evaluateCupLogLoss(cupSamples, cand);
          if (evCup.regLoss < bestCup.regLoss - 1e-4) {
            bestParams[dim.key] = candidateVal;
            bestCup = evCup;
          }
        }
      }
    }
    calibratedCupLogLoss = Math.round(bestCup.rawLogLoss * 1000) / 1000;
  }

  // Strict safety guard: never accept worse composite loss than static baseline
  if (bestEval.loss > baselineEval.loss) {
    Object.assign(bestParams, DEFAULT_MODEL_HYPERPARAMS);
  }

  // Final evaluation pass with full season-by-season audit ledger
  const finalEval = evaluateLeagueFoldsAnalytical(folds, bestParams, true);

  const baselineComposite = baselineEval.ptsRmse + 0.68 * baselineEval.rankMae;
  const calibratedComposite = finalEval.ptsRmse + 0.68 * finalEval.rankMae;
  const errorReductionPct =
    baselineComposite > 0
      ? Math.max(
          0,
          Math.round(((baselineComposite - calibratedComposite) / baselineComposite) * 1000) / 10
        )
      : 0;
  const brierReductionPct =
    baselineEval.brierScore > 0
      ? Math.max(
          0,
          Math.round(
            ((baselineEval.brierScore - finalEval.brierScore) / baselineEval.brierScore) * 1000
          ) / 10
        )
      : 0;

  const summary: ModelCalibrationSummary = {
    enabled: true,
    isCalibrated: true,
    cutoffSeasonIndex,
    evaluatedSeasons: evaluatedSeasonSet.size,
    evaluatedClubSeasons: finalEval.sampleCount,
    evaluatedCupSamples: cupSamples.length,
    empiricalDrawRate,
    baselinePtsMae: Math.round(baselineEval.ptsMae * 100) / 100,
    calibratedPtsMae: Math.round(finalEval.ptsMae * 100) / 100,
    baselinePtsRmse: Math.round(baselineEval.ptsRmse * 100) / 100,
    calibratedPtsRmse: Math.round(finalEval.ptsRmse * 100) / 100,
    baselineRankMae: Math.round(baselineEval.rankMae * 100) / 100,
    calibratedRankMae: Math.round(finalEval.rankMae * 100) / 100,
    baselineSpearman: Math.round(baselineEval.spearman * 100) / 100,
    calibratedSpearman: Math.round(finalEval.spearman * 100) / 100,
    baselineBrier: Math.round(baselineEval.brierScore * 1000) / 1000,
    calibratedBrier: Math.round(finalEval.brierScore * 1000) / 1000,
    top3HitRate: Math.round(finalEval.top3HitRate * 10) / 10,
    relegationHitRate: Math.round(finalEval.relegationHitRate * 10) / 10,
    champInTop3Rate: Math.round(finalEval.champInTop3Rate * 10) / 10,
    baselineCupLogLoss,
    calibratedCupLogLoss,
    errorReductionPct,
    brierReductionPct,
    params: bestParams,
    paramDeltas: buildParamDeltas(bestParams),
    insights: buildLearnedInsights(
      bestParams,
      empiricalDrawRate,
      evaluatedSeasonSet.size,
      errorReductionPct,
      brierReductionPct,
      heistFormat
    ),
    seasonAudit: finalEval.seasonAudit.sort(
      (a, b) => b.seasonIndex - a.seasonIndex || (a.league === 'premier' ? -1 : 1)
    ),
  };

  if (CALIBRATION_CACHE.size >= 24) {
    const firstKey = CALIBRATION_CACHE.keys().next().value;
    if (firstKey !== undefined) CALIBRATION_CACHE.delete(firstKey);
  }
  CALIBRATION_CACHE.set(fingerprint, summary);

  return summary;
}

/* ============================================================================
 * STAGE 3: HIERARCHICAL MONTE CARLO LEAGUE SIMULATOR (10,000×)
 * Samples per-simulation latent club strength N(μ_i, √(σ_i² + σ_shock²))
 * and simulates authentic match goal margins for realistic GD tie-breaking.
 * ========================================================================== */

function sampleWinGoalMargin(ratingAdvantage: number, rng: () => number): number {
  const adv = Math.max(-8, Math.min(22, ratingAdvantage));
  // Higher rating dominance increases chance of 2+, 3+, or 4+ goal wins (Skellam-calibrated)
  const p2 = Math.max(0.22, Math.min(0.62, 0.34 + adv * 0.012));
  const p3 = Math.max(0.06, Math.min(0.32, 0.12 + adv * 0.008));
  const p4 = Math.max(0.02, Math.min(0.14, 0.04 + adv * 0.004));
  let m = 1;
  if (rng() < p2) {
    m = 2;
    if (rng() < p3 / Math.max(0.1, p2)) {
      m = 3;
      if (rng() < p4 / Math.max(0.05, p3)) m = 4;
    }
  }
  return m;
}

function simulateLeagueTable(
  clubs: { club: string; origin: ClubOriginStatus }[],
  profiles: Map<string, ClubProfile>,
  league: LeagueId,
  matchesPerSeason: number,
  simulations: number,
  seed: number,
  actualMap: Map<string, { pos: number; pts: number }>,
  params: ModelHyperparams = DEFAULT_MODEL_HYPERPARAMS
): ProjectedLeagueRow[] {
  const n = clubs.length;
  if (n === 0) return [];

  const rng = createRng(seed);

  const clubEntries = clubs.map((item) => {
    const prof = profiles.get(item.club);
    const { rating, sigma } = getEffectiveDivisionRatingAndSigma(
      item.club,
      item.origin,
      league,
      profiles,
      params
    );
    const latestRec = prof?.history[prof.history.length - 1] ?? null;

    return {
      club: item.club,
      origin: item.origin,
      rating,
      sigma,
      totalSigma: Math.sqrt(sigma * sigma + params.seasonVolatility * params.seasonVolatility),
      drawBias: prof?.drawBias ?? 0,
      ratingBreakdown: prof?.ratingBreakdown ?? {
        leagueForm: 0,
        gdSignal: 0,
        cupElo: 0,
        pedigree: 0,
        momentum: 0,
      },
      formDelta: prof?.formDelta ?? 0,
      lastSeasonPos: latestRec?.pos ?? null,
      lastSeasonTier: latestRec?.tier ?? null,
      lastSeasonPts: latestRec?.pts ?? null,
    };
  });

  const pairCount = (n * (n - 1)) / 2;
  const pairI = new Int32Array(pairCount);
  const pairJ = new Int32Array(pairCount);
  const pairDrawBase = new Float64Array(pairCount);

  let pIdx = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      pairI[pIdx] = i;
      pairJ[pIdx] = j;
      pairDrawBase[pIdx] = Math.max(
        0.13,
        Math.min(0.38, params.drawRate + (clubEntries[i].drawBias + clubEntries[j].drawBias) * 0.45)
      );
      pIdx++;
    }
  }

  const ptsSums = new Float64Array(n);
  const posSums = new Float64Array(n);
  const posCounts = Array.from({ length: n }, () => new Uint32Array(n));
  const top3Counts = new Uint32Array(n);
  const top6Counts = new Uint32Array(n);
  const relCounts = new Uint32Array(n);

  const simRatings = new Float64Array(n);
  const simPts = new Int32Array(n);
  const simGd = new Int32Array(n);
  const simTie = new Float64Array(n);
  const simOrder = Array.from({ length: n }, (_, i) => i);
  const relCutoff = Math.max(1, n - 3);
  const invScale = 1 / params.logisticScale;
  const roundsToPlay = Math.max(
    1,
    Math.min(4, Math.round(matchesPerSeason / Math.max(1, n - 1)))
  );

  for (let sim = 0; sim < simulations; sim++) {
    simPts.fill(0);
    simGd.fill(0);

    // Draw per-simulation hierarchical club strengths (true-talent uncertainty + season shock)
    for (let i = 0; i < n; i++) {
      const z = sampleGaussian(rng);
      simRatings[i] = Math.max(44, Math.min(98, clubEntries[i].rating + z * clubEntries[i].totalSigma));
    }

    // Round-robin fixtures (single or double round-robin) with authentic goal-difference margins
    for (let leg = 0; leg < roundsToPlay; leg++) {
      for (let m = 0; m < pairCount; m++) {
        const i = pairI[m];
        const j = pairJ[m];
        const diff = simRatings[i] - simRatings[j];
        const pDraw = Math.max(0.1, pairDrawBase[m] * Math.exp(-(diff * diff) / 390));
        const pWinI = (1 - pDraw) / (1 + Math.exp(-diff * invScale));
        const r = rng();

        if (r < pWinI) {
          simPts[i] += 3;
          const margin = sampleWinGoalMargin(diff, rng);
          simGd[i] += margin;
          simGd[j] -= margin;
        } else if (r < pWinI + pDraw) {
          simPts[i] += 1;
          simPts[j] += 1;
        } else {
          simPts[j] += 3;
          const margin = sampleWinGoalMargin(-diff, rng);
          simGd[j] += margin;
          simGd[i] -= margin;
        }
      }
    }

    for (let i = 0; i < n; i++) {
      ptsSums[i] += simPts[i];
      simTie[i] = rng() * 0.5;
    }

    // Real football tiebreakers: Points -> Goal Difference -> Random Goals Scored tie
    simOrder.sort(
      (a, b) => simPts[b] - simPts[a] || simGd[b] - simGd[a] || simTie[b] - simTie[a]
    );

    for (let rank = 0; rank < n; rank++) {
      const clubIdx = simOrder[rank];
      posSums[clubIdx] += rank + 1;
      posCounts[clubIdx][rank]++;
      if (rank < 3) top3Counts[clubIdx]++;
      if (rank < Math.min(6, Math.ceil(n / 2))) top6Counts[clubIdx]++;
      if (n >= 6 && rank >= relCutoff) relCounts[clubIdx]++;
    }
  }

  const rows: ProjectedLeagueRow[] = clubEntries.map((entry, idx) => {
    const meanPts = ptsSums[idx] / simulations;
    const meanPos = posSums[idx] / simulations;
    const posDistribution = Array.from(posCounts[idx], (cnt) =>
      Math.round((cnt / simulations) * 1000) / 10
    );
    const actual = actualMap.get(entry.club);

    return {
      club: entry.club,
      expectedPos: 0,
      meanPos: Math.round(meanPos * 10) / 10,
      expectedPts: Math.round(meanPts * 10) / 10,
      powerRating: Math.round(entry.rating * 10) / 10,
      ratingUncertainty: Math.round(entry.sigma * 10) / 10,
      ratingBreakdown: entry.ratingBreakdown,
      formDelta: entry.formDelta,
      origin: entry.origin,
      lastSeasonPos: entry.lastSeasonPos,
      lastSeasonTier: entry.lastSeasonTier,
      lastSeasonPts: entry.lastSeasonPts,
      titlePct: Math.round((posCounts[idx][0] / simulations) * 1000) / 10,
      top3Pct: Math.round((top3Counts[idx] / simulations) * 1000) / 10,
      top6Pct: Math.round((top6Counts[idx] / simulations) * 1000) / 10,
      relegationPct: Math.round((relCounts[idx] / simulations) * 1000) / 10,
      posDistribution,
      actualPos: actual?.pos ?? null,
      actualPts: actual?.pts ?? null,
    };
  });

  rows.sort(
    (a, b) =>
      b.expectedPts - a.expectedPts ||
      a.meanPos - b.meanPos ||
      b.titlePct - a.titlePct ||
      a.club.localeCompare(b.club)
  );
  rows.forEach((r, i) => {
    r.expectedPos = i + 1;
  });

  return rows;
}

/* ============================================================================
 * STAGE 4: AUTO-FORMAT CUP TOURNAMENT SIMULATOR (10,000×)
 * Supports:
 * 1. Group Stage + Seeded Knockouts (auto-detected from Heist group archives)
 * 2. Tier-Seeded Knockouts (Elite clubs prioritized for Round 1 byes)
 * 3. Open All-Tier Knockout Draw
 * Includes regulation 90' + Extra Time / Penalty Shootout upset physics.
 * ========================================================================== */

function simulateCupTournament(
  combinedField: { club: string; tier: LeagueId }[],
  profiles: Map<string, ClubProfile>,
  cupType: 'heist' | 'sprunk',
  format: CupFormatDescriptor,
  defendingChamp: string,
  actualWinner: string | null,
  actualRunnerUp: string | null,
  simulations: number,
  seed: number,
  params: ModelHyperparams = DEFAULT_MODEL_HYPERPARAMS
): ProjectedCupRow[] {
  const n = combinedField.length;
  if (n === 0) return [];

  const rng = createRng(seed);
  const logisticScale =
    cupType === 'heist' ? params.heistLogisticScale : params.sprunkLogisticScale;
  const gellhornFallback = Math.max(54, 71.0 - params.tierGap - 1.5);

  const entries = combinedField.map((item) => {
    const prof = profiles.get(item.club);
    const defaultBase = item.tier === 'premier' ? 71.0 : gellhornFallback;
    const basePower = prof ? prof.basePower : defaultBase;
    const sigma = prof ? prof.ratingUncertainty : 4.8;
    const cupEloDelta = prof?.cupEloDelta ?? 0;

    const rawPedigree =
      cupType === 'heist'
        ? (prof?.recentHeistScore ?? 0) * 0.5 + (prof?.heistWins ?? 0) * 0.6
        : (prof?.recentSprunkScore ?? 0) * 0.44 + (prof?.sprunkWins ?? 0) * 0.48;
    const specificPedigree = rawPedigree * params.cupPedigreeScale;
    const shootoutEdge =
      prof && prof.shootoutPlayed >= 2
        ? Math.max(-0.08, Math.min(0.08, (prof.shootoutWins / prof.shootoutPlayed - 0.5) * 0.22))
        : 0;

    const cupRating = Math.min(
      98,
      Math.max(46, basePower + Math.max(-2.2, Math.min(6.5, specificPedigree)) + cupEloDelta * 0.22)
    );

    return {
      club: item.club,
      tier: item.tier,
      powerRating: Math.round(basePower * 10) / 10,
      cupRating: Math.round(cupRating * 10) / 10,
      sigma,
      totalSigma: Math.sqrt(sigma * sigma * 0.65 + params.seasonVolatility * params.seasonVolatility * 0.45),
      cupEloDelta: Math.round(cupEloDelta * 10) / 10,
      shootoutEdge,
      drawBias: prof?.drawBias ?? 0,
      priorWins: cupType === 'heist' ? prof?.heistWins ?? 0 : prof?.sprunkWins ?? 0,
      priorFinals: cupType === 'heist' ? prof?.heistFinals ?? 0 : prof?.sprunkFinals ?? 0,
      isDefending: Boolean(defendingChamp && item.club === defendingChamp),
    };
  });

  const winCounts = new Uint32Array(n);
  const finalCounts = new Uint32Array(n);
  const semiCounts = new Uint32Array(n);
  const quarterCounts = new Uint32Array(n);

  const simRatings = new Float64Array(n);
  const pool = new Int32Array(n);
  const nextRound = new Int32Array(n);

  // Knockout tie with realistic Regulation -> Extra Time / Penalty Shootout compression
  const playKnockoutTie = (a: number, b: number): number => {
    const diff = simRatings[a] - simRatings[b];
    const pDrawBase = Math.max(
      0.13,
      Math.min(0.36, params.drawRate + (entries[a].drawBias + entries[b].drawBias) * 0.4)
    );
    const pDraw90 = Math.max(0.11, pDrawBase * Math.exp(-(diff * diff) / 390));
    const pWinA90 = (1 - pDraw90) / (1 + Math.exp(-diff / logisticScale));
    const r = rng();
    if (r < pWinA90) return a;
    if (r < pWinA90 + pDraw90) {
      // Drawn after 90' -> Extra Time + Shootout (much tighter odds + shootout composure)
      const pETPenA = Math.max(
        0.15,
        Math.min(
          0.85,
          1 / (1 + Math.exp(-diff / (logisticScale * 1.9))) +
            (entries[a].shootoutEdge - entries[b].shootoutEdge)
        )
      );
      return rng() < pETPenA ? a : b;
    }
    return b;
  };

  // Pre-sorted index order by rating for pot seeding in Groups+KO mode
  const ratedOrder = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => entries[b].cupRating - entries[a].cupRating
  );

  // Check if Groups + Knockouts can cleanly fit the field
  const canRunGroups =
    format.mode === 'groups_knockout' &&
    format.groupCount >= 2 &&
    format.groupSize >= 3 &&
    n >= format.groupCount * 3;

  const groupSlotsNeeded = canRunGroups
    ? Math.min(n, format.groupCount * format.groupSize)
    : 0;
  const gCount = canRunGroups ? format.groupCount : 0;
  const gQual = canRunGroups ? format.qualifiersPerGroup : 0;
  const gLegs = format.doubleRoundRobinGroups ? 2 : 1;

  // Reusable group buffers
  const groupMembers: number[][] = Array.from({ length: Math.max(1, gCount) }, () => []);
  const gPts = new Int32Array(12);
  const gGd = new Int32Array(12);
  const gTie = new Float64Array(12);

  const runKnockoutFromPool = (initialCount: number) => {
    let currentCount = initialCount;
    let current = pool;

    let pow2 = 1;
    while (pow2 * 2 <= currentCount) pow2 *= 2;

    if (currentCount > pow2) {
      const prelimMatches = currentCount - pow2;
      const byes = currentCount - prelimMatches * 2;
      let writeIdx = 0;
      for (let i = 0; i < byes; i++) {
        nextRound[writeIdx++] = current[i];
      }
      for (let m = 0; m < prelimMatches; m++) {
        nextRound[writeIdx++] = playKnockoutTie(
          current[byes + m * 2],
          current[byes + m * 2 + 1]
        );
      }
      for (let i = 0; i < writeIdx; i++) current[i] = nextRound[i];
      currentCount = writeIdx;
    }

    while (currentCount > 1) {
      if (currentCount === 8) {
        for (let i = 0; i < 8; i++) quarterCounts[current[i]]++;
      } else if (currentCount === 4) {
        for (let i = 0; i < 4; i++) semiCounts[current[i]]++;
      } else if (currentCount === 2) {
        finalCounts[current[0]]++;
        finalCounts[current[1]]++;
      }

      const nextCount = currentCount >> 1;
      for (let m = 0; m < nextCount; m++) {
        nextRound[m] = playKnockoutTie(current[m * 2], current[m * 2 + 1]);
      }
      for (let i = 0; i < nextCount; i++) current[i] = nextRound[i];
      currentCount = nextCount;
    }

    if (currentCount === 1) {
      winCounts[current[0]]++;
    }
  };

  for (let sim = 0; sim < simulations; sim++) {
    // Hierarchical per-simulation club cup form
    for (let i = 0; i < n; i++) {
      simRatings[i] = Math.max(
        44,
        Math.min(98, entries[i].cupRating + sampleGaussian(rng) * entries[i].totalSigma)
      );
    }

    if (canRunGroups) {
      // If more clubs exist than group stage slots, top-rated + random qualifiers enter groups
      // (top 75% by rating qualify directly; remaining slots open to field)
      for (let g = 0; g < gCount; g++) groupMembers[g].length = 0;

      // Pot-seeded draw across groups: split active participants into pots of size gCount
      const activeIndices = ratedOrder.slice(0, groupSlotsNeeded);
      const numPots = Math.ceil(activeIndices.length / gCount);
      for (let pot = 0; pot < numPots; pot++) {
        const potSlice = activeIndices.slice(pot * gCount, (pot + 1) * gCount);
        for (let i = potSlice.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const tmp = potSlice[i];
          potSlice[i] = potSlice[j];
          potSlice[j] = tmp;
        }
        for (let i = 0; i < potSlice.length; i++) {
          groupMembers[i].push(potSlice[i]);
        }
      }

      // Simulate each group's round-robin matches with real PTS & GD
      const winners: number[] = [];
      const runnersUp: number[] = [];
      const extraQuals: number[] = [];

      for (let g = 0; g < gCount; g++) {
        const members = groupMembers[g];
        const mLen = members.length;
        for (let i = 0; i < mLen; i++) {
          gPts[i] = 0;
          gGd[i] = 0;
          gTie[i] = rng() * 0.5;
        }

        for (let leg = 0; leg < gLegs; leg++) {
          for (let i = 0; i < mLen; i++) {
            for (let j = i + 1; j < mLen; j++) {
              const a = members[i];
              const b = members[j];
              const diff = simRatings[a] - simRatings[b];
              const pDraw = Math.max(0.11, params.drawRate * Math.exp(-(diff * diff) / 390));
              const pWinA = (1 - pDraw) / (1 + Math.exp(-diff / logisticScale));
              const r = rng();
              if (r < pWinA) {
                gPts[i] += 3;
                const mg = sampleWinGoalMargin(diff, rng);
                gGd[i] += mg;
                gGd[j] -= mg;
              } else if (r < pWinA + pDraw) {
                gPts[i] += 1;
                gPts[j] += 1;
              } else {
                gPts[j] += 3;
                const mg = sampleWinGoalMargin(-diff, rng);
                gGd[j] += mg;
                gGd[i] -= mg;
              }
            }
          }
        }

        const localOrder = Array.from({ length: mLen }, (_, i) => i).sort(
          (a, b) => gPts[b] - gPts[a] || gGd[b] - gGd[a] || gTie[b] - gTie[a]
        );
        if (gQual >= 1 && localOrder.length >= 1) winners.push(members[localOrder[0]]);
        if (gQual >= 2 && localOrder.length >= 2) runnersUp.push(members[localOrder[1]]);
        for (let q = 2; q < gQual && q < localOrder.length; q++) {
          extraQuals.push(members[localOrder[q]]);
        }
      }

      // Seeded knockout bracket: pair Group Winners vs. Runners-Up from different groups
      for (let i = runnersUp.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = runnersUp[i];
        runnersUp[i] = runnersUp[j];
        runnersUp[j] = tmp;
      }

      let koCount = 0;
      if (gQual === 2 && winners.length === runnersUp.length) {
        // Pair winner[i] vs runner-up[(i + 1) % len] to avoid immediate same-group rematch
        for (let i = 0; i < winners.length; i++) {
          pool[koCount++] = winners[i];
          pool[koCount++] = runnersUp[(i + 1) % runnersUp.length];
        }
      } else {
        const allQuals = [...winners, ...runnersUp, ...extraQuals];
        for (let i = allQuals.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const tmp = allQuals[i];
          allQuals[i] = allQuals[j];
          allQuals[j] = tmp;
        }
        for (let i = 0; i < allQuals.length; i++) pool[koCount++] = allQuals[i];
      }

      runKnockoutFromPool(koCount);
    } else if (format.mode === 'tier_seeded_knockout') {
      // Elite clubs get priority for Round 1 byes; shuffle within each tier
      const eliteIdx: number[] = [];
      const gellIdx: number[] = [];
      for (let i = 0; i < n; i++) {
        if (entries[i].tier === 'premier') eliteIdx.push(i);
        else gellIdx.push(i);
      }
      for (let i = eliteIdx.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = eliteIdx[i];
        eliteIdx[i] = eliteIdx[j];
        eliteIdx[j] = tmp;
      }
      for (let i = gellIdx.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = gellIdx[i];
        gellIdx[i] = gellIdx[j];
        gellIdx[j] = tmp;
      }
      let idx = 0;
      for (let i = 0; i < eliteIdx.length; i++) pool[idx++] = eliteIdx[i];
      for (let i = 0; i < gellIdx.length; i++) pool[idx++] = gellIdx[i];
      runKnockoutFromPool(n);
    } else {
      // Open full-field random draw
      for (let i = 0; i < n; i++) pool[i] = i;
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      runKnockoutFromPool(n);
    }
  }

  const rows: ProjectedCupRow[] = entries.map((e, idx) => ({
    club: e.club,
    tier: e.tier,
    powerRating: e.powerRating,
    cupRating: e.cupRating,
    ratingUncertainty: Math.round(e.sigma * 10) / 10,
    cupEloDelta: e.cupEloDelta,
    winPct: Math.round((winCounts[idx] / simulations) * 1000) / 10,
    finalPct: Math.round((finalCounts[idx] / simulations) * 1000) / 10,
    semiPct: Math.round((semiCounts[idx] / simulations) * 1000) / 10,
    quarterPct: Math.round((quarterCounts[idx] / simulations) * 1000) / 10,
    priorWins: e.priorWins,
    priorFinals: e.priorFinals,
    isDefending: e.isDefending,
    actualResult:
      actualWinner && e.club === actualWinner
        ? 'winner'
        : actualRunnerUp && e.club === actualRunnerUp
        ? 'runner_up'
        : null,
  }));

  rows.sort(
    (a, b) =>
      b.winPct - a.winPct ||
      b.finalPct - a.finalPct ||
      b.cupRating - a.cupRating ||
      a.club.localeCompare(b.club)
  );

  return rows;
}

/* ============================================================================
 * PUBLIC FORECAST ENTRY POINTS
 * ========================================================================== */

export function computePreSeasonForecast(
  state: AppState,
  requestedTargetSeason?: number | null,
  simSeed = 0,
  useSelfCalibration = true
): PreSeasonForecastResult {
  const latestLogged = getLatestLoggedSeasonIndex(state);
  const simulations = 10000;
  const defaultFmt: CupFormatDescriptor = {
    mode: 'open_knockout',
    groupCount: 0,
    groupSize: 0,
    qualifiersPerGroup: 0,
    doubleRoundRobinGroups: false,
    label: 'Open Knockout Draw',
    sourceNote: 'Default format',
  };

  if (latestLogged < 0) {
    return {
      hasEnoughData: false,
      targetSeasonIndex: 0,
      targetSeasonLabel: 'Season 1',
      isUpcomingSeason: true,
      latestLoggedSeasonIndex: -1,
      availableTargetSeasons: [],
      simulations,
      eliteMatchesPerSeason: 19,
      gellhornMatchesPerSeason: 19,
      eliteTable: [],
      gellhornTable: [],
      powerRankings: [],
      heistOdds: [],
      sprunkOdds: [],
      heistFormat: defaultFmt,
      sprunkFormat: defaultFmt,
      eliteSourceNote: '',
      gellhornSourceNote: '',
      actualHeistWinner: null,
      actualSprunkWinner: null,
      calibration: calibratePredictionModel(state, 0, useSelfCalibration),
    };
  }

  const upcomingSeason = Math.min(99, latestLogged + 1);
  const availableTargetSeasons: number[] = [];
  for (let s = 1; s <= upcomingSeason; s++) {
    availableTargetSeasons.push(s);
  }

  const targetSeasonIndex =
    requestedTargetSeason !== undefined &&
    requestedTargetSeason !== null &&
    availableTargetSeasons.includes(requestedTargetSeason)
      ? requestedTargetSeason
      : upcomingSeason;

  const isUpcomingSeason = targetSeasonIndex > latestLogged;
  const calibration = calibratePredictionModel(state, targetSeasonIndex, useSelfCalibration);
  const params = calibration.params;
  const profiles = buildClubProfiles(state, targetSeasonIndex, params);
  const lineups = inferDivisionLineups(state, targetSeasonIndex);
  const heistFormat = detectCupFormat(state, 'ucl', targetSeasonIndex);
  const sprunkFormat = detectCupFormat(state, 'cup', targetSeasonIndex);

  const actualElite = isUpcomingSeason
    ? new Map<string, { pos: number; pts: number }>()
    : getActualLeagueResults(state, 'premier', targetSeasonIndex);
  const actualGellhorn = isUpcomingSeason
    ? new Map<string, { pos: number; pts: number }>()
    : getActualLeagueResults(state, 'championship', targetSeasonIndex);

  const baseSeed = (targetSeasonIndex + 1) * 7919 + simSeed * 104729 + 1337;

  const eliteTable = simulateLeagueTable(
    lineups.eliteClubs,
    profiles,
    'premier',
    lineups.eliteMatches,
    simulations,
    baseSeed + 17,
    actualElite,
    params
  );

  const gellhornTable = simulateLeagueTable(
    lineups.gellhornClubs,
    profiles,
    'championship',
    lineups.gellhornMatches,
    simulations,
    baseSeed + 53,
    actualGellhorn,
    params
  );

  const seenCup = new Set<string>();
  const combinedField: { club: string; tier: LeagueId }[] = [];
  lineups.eliteClubs.forEach((c) => {
    if (!seenCup.has(c.club)) {
      seenCup.add(c.club);
      combinedField.push({ club: c.club, tier: 'premier' });
    }
  });
  lineups.gellhornClubs.forEach((c) => {
    if (!seenCup.has(c.club)) {
      seenCup.add(c.club);
      combinedField.push({ club: c.club, tier: 'championship' });
    }
  });

  const prevIdx = targetSeasonIndex - 1;
  const defendingHeist =
    prevIdx >= 0 ? cleanClubName(state.uclData[prevIdx]?.[1], false) ?? '' : '';
  const defendingSprunk =
    prevIdx >= 0 ? cleanClubName(state.cupData[prevIdx]?.[1], false) ?? '' : '';

  const actualHeistWinner = !isUpcomingSeason
    ? cleanClubName(state.uclData[targetSeasonIndex]?.[1], false) || null
    : null;
  const actualHeistRunnerUp = !isUpcomingSeason
    ? cleanClubName(state.uclData[targetSeasonIndex]?.[4], false) || null
    : null;
  const actualSprunkWinner = !isUpcomingSeason
    ? cleanClubName(state.cupData[targetSeasonIndex]?.[1], false) || null
    : null;
  const actualSprunkRunnerUp = !isUpcomingSeason
    ? cleanClubName(state.cupData[targetSeasonIndex]?.[4], false) || null
    : null;

  const heistOdds = simulateCupTournament(
    combinedField,
    profiles,
    'heist',
    heistFormat,
    defendingHeist,
    actualHeistWinner,
    actualHeistRunnerUp,
    simulations,
    baseSeed + 101,
    params
  );

  const sprunkOdds = simulateCupTournament(
    combinedField,
    profiles,
    'sprunk',
    sprunkFormat,
    defendingSprunk,
    actualSprunkWinner,
    actualSprunkRunnerUp,
    simulations,
    baseSeed + 199,
    params
  );

  // Unified Combined Power Rankings across both tiers
  const seenPower = new Set<string>();
  const powerRankings: PowerRankingEntry[] = [];
  const pushPower = (row: ProjectedLeagueRow, tier: LeagueId) => {
    if (seenPower.has(row.club)) return;
    seenPower.add(row.club);
    const prof = profiles.get(row.club);
    powerRankings.push({
      overallRank: 0,
      club: row.club,
      tier,
      origin: row.origin,
      powerRating: row.powerRating,
      ratingUncertainty: row.ratingUncertainty,
      ratingBreakdown: row.ratingBreakdown,
      formDelta: row.formDelta,
      expectedDivisionPos: row.expectedPos,
      expectedPts: row.expectedPts,
      lastSeasonPos: row.lastSeasonPos,
      lastSeasonTier: row.lastSeasonTier,
      lastSeasonPts: row.lastSeasonPts,
      eliteTitles: prof?.eliteTitles ?? 0,
      heistWins: prof?.heistWins ?? 0,
      sprunkWins: prof?.sprunkWins ?? 0,
      gellhornTitles: prof?.gellhornTitles ?? 0,
    });
  };
  eliteTable.forEach((r) => pushPower(r, 'premier'));
  gellhornTable.forEach((r) => pushPower(r, 'championship'));
  powerRankings.sort(
    (a, b) =>
      b.powerRating - a.powerRating ||
      (a.tier === b.tier
        ? a.expectedDivisionPos - b.expectedDivisionPos
        : a.tier === 'premier'
        ? -1
        : 1) ||
      a.club.localeCompare(b.club)
  );
  powerRankings.forEach((entry, idx) => {
    entry.overallRank = idx + 1;
  });

  return {
    hasEnoughData: eliteTable.length > 0 || gellhornTable.length > 0,
    targetSeasonIndex,
    targetSeasonLabel: `Season ${targetSeasonIndex + 1}`,
    isUpcomingSeason,
    latestLoggedSeasonIndex: latestLogged,
    availableTargetSeasons,
    simulations,
    eliteMatchesPerSeason: lineups.eliteMatches,
    gellhornMatchesPerSeason: lineups.gellhornMatches,
    eliteTable,
    gellhornTable,
    powerRankings,
    heistOdds,
    sprunkOdds,
    heistFormat,
    sprunkFormat,
    eliteSourceNote: lineups.eliteSourceNote,
    gellhornSourceNote: lineups.gellhornSourceNote,
    actualHeistWinner,
    actualSprunkWinner,
    calibration,
  };
}

export function computeOverUnderachievers(
  state: AppState,
  league: LeagueId,
  scope: 'all' | number = 'all',
  useSelfCalibration = true
): OverUnderResult {
  const latestLogged = getLatestLoggedSeasonIndex(state);
  const eligibleSeasons: number[] = [];

  for (let s = 1; s <= latestLogged; s++) {
    const actuals = getActualLeagueResults(state, league, s);
    if (actuals.size > 0) {
      eligibleSeasons.push(s);
    }
  }

  if (eligibleSeasons.length === 0) {
    return {
      league,
      eligibleSeasons: [],
      resolvedScope: 'all',
      entries: [],
      overachievers: [],
      underachievers: [],
    };
  }

  const resolvedScope: 'all' | number =
    scope === 'all'
      ? 'all'
      : eligibleSeasons.includes(scope)
      ? scope
      : eligibleSeasons[eligibleSeasons.length - 1];

  const seasonsToRun = resolvedScope === 'all' ? eligibleSeasons : [resolvedScope];

  interface ClubAcc {
    seasonsEvaluated: number;
    expPosSum: number;
    actPosSum: number;
    expPtsSum: number;
    actPtsSum: number;
    ptsDeltaSum: number;
    posDeltaSum: number;
    bestSeasonIndex: number | null;
    bestSeasonPtsDelta: number | null;
    worstSeasonIndex: number | null;
    worstSeasonPtsDelta: number | null;
  }

  const accMap = new Map<string, ClubAcc>();
  const backtestSims = 2500;

  for (const s of seasonsToRun) {
    const foldCal = calibratePredictionModel(state, s, useSelfCalibration);
    const profiles = buildClubProfiles(state, s, foldCal.params);
    const lineups = inferDivisionLineups(state, s);
    const actualMap = getActualLeagueResults(state, league, s);

    const baseClubs = league === 'premier' ? lineups.eliteClubs : lineups.gellhornClubs;
    const clubSet = new Set(baseClubs.map((c) => c.club));
    const simClubs = [...baseClubs];

    actualMap.forEach((_val, clubName) => {
      if (!clubSet.has(clubName)) {
        clubSet.add(clubName);
        simClubs.push({ club: clubName, origin: 'returning' });
      }
    });

    if (simClubs.length < 2) continue;

    const seed = (s + 1) * 7919 + (league === 'premier' ? 17 : 53) + 1337;
    const projected = simulateLeagueTable(
      simClubs,
      profiles,
      league,
      Math.max(1, simClubs.length - 1),
      backtestSims,
      seed,
      actualMap,
      foldCal.params
    );

    for (const row of projected) {
      if (row.actualPos === null || row.actualPts === null) continue;
      const ptsDelta = Math.round((row.actualPts - row.expectedPts) * 10) / 10;
      const posDelta = row.expectedPos - row.actualPos;

      let acc = accMap.get(row.club);
      if (!acc) {
        acc = {
          seasonsEvaluated: 0,
          expPosSum: 0,
          actPosSum: 0,
          expPtsSum: 0,
          actPtsSum: 0,
          ptsDeltaSum: 0,
          posDeltaSum: 0,
          bestSeasonIndex: null,
          bestSeasonPtsDelta: null,
          worstSeasonIndex: null,
          worstSeasonPtsDelta: null,
        };
        accMap.set(row.club, acc);
      }

      acc.seasonsEvaluated += 1;
      acc.expPosSum += row.expectedPos;
      acc.actPosSum += row.actualPos;
      acc.expPtsSum += row.expectedPts;
      acc.actPtsSum += row.actualPts;
      acc.ptsDeltaSum += ptsDelta;
      acc.posDeltaSum += posDelta;

      if (acc.bestSeasonPtsDelta === null || ptsDelta > acc.bestSeasonPtsDelta) {
        acc.bestSeasonPtsDelta = ptsDelta;
        acc.bestSeasonIndex = s;
      }
      if (acc.worstSeasonPtsDelta === null || ptsDelta < acc.worstSeasonPtsDelta) {
        acc.worstSeasonPtsDelta = ptsDelta;
        acc.worstSeasonIndex = s;
      }
    }
  }

  const entries: OverUnderEntry[] = Array.from(accMap.entries()).map(([club, acc]) => {
    const n = Math.max(1, acc.seasonsEvaluated);
    return {
      club,
      seasonsEvaluated: acc.seasonsEvaluated,
      expectedPos: Math.round((acc.expPosSum / n) * 10) / 10,
      actualPos: Math.round((acc.actPosSum / n) * 10) / 10,
      posDelta:
        resolvedScope === 'all' ? Math.round((acc.posDeltaSum / n) * 10) / 10 : acc.posDeltaSum,
      expectedPts: Math.round((acc.expPtsSum / n) * 10) / 10,
      actualPts: Math.round((acc.actPtsSum / n) * 10) / 10,
      ptsDelta: Math.round(acc.ptsDeltaSum * 10) / 10,
      avgPtsDelta: Math.round((acc.ptsDeltaSum / n) * 10) / 10,
      avgPosDelta: Math.round((acc.posDeltaSum / n) * 10) / 10,
      bestSeasonIndex: acc.bestSeasonIndex,
      bestSeasonPtsDelta: acc.bestSeasonPtsDelta,
      worstSeasonIndex: acc.worstSeasonIndex,
      worstSeasonPtsDelta: acc.worstSeasonPtsDelta,
    };
  });

  entries.sort(
    (a, b) =>
      b.ptsDelta - a.ptsDelta || b.posDelta - a.posDelta || a.club.localeCompare(b.club)
  );

  const overachievers = entries.filter((e) => e.ptsDelta > 0).slice(0, 5);
  const underachievers = [...entries]
    .filter((e) => e.ptsDelta < 0)
    .sort((a, b) => a.ptsDelta - b.ptsDelta || a.posDelta - b.posDelta || a.club.localeCompare(b.club))
    .slice(0, 5);

  return {
    league,
    eligibleSeasons,
    resolvedScope,
    entries,
    overachievers,
    underachievers,
  };
}

/* ============================================================================
 * STAGE 5: UNCERTAINTY-AWARE MID-SEASON SUPERCOMPUTER (10,000×)
 * Uses each club's personal Bayesian uncertainty σ_i to govern live updating,
 * applies in-season GD-vs-PPG luck regression, and shrinks remaining latent shock
 * cleanly to zero as matches remaining approach 0.
 * ========================================================================== */

function buildRemainingSchedules(
  remainingPerClub: number[],
  scheduleCount: number,
  rng: () => number
): { pairsA: Int32Array; pairsB: Int32Array; soloClubs: Int32Array }[] {
  const n = remainingPerClub.length;
  const schedules: { pairsA: Int32Array; pairsB: Int32Array; soloClubs: Int32Array }[] = [];

  for (let s = 0; s < scheduleCount; s++) {
    const need = Int32Array.from(remainingPerClub);
    const playedTogether = new Uint8Array(n * n);
    const pairsA: number[] = [];
    const pairsB: number[] = [];
    const order = Array.from({ length: n }, (_, i) => i);

    for (let guard = 0; guard < n * n; guard++) {
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
      }
      order.sort((a, b) => need[b] - need[a]);

      const u = order[0];
      if (need[u] <= 0) break;

      let matchedAny = false;
      for (let k = 1; k < n && need[u] > 0; k++) {
        const v = order[k];
        if (need[v] <= 0) break;
        if (playedTogether[u * n + v]) continue;
        playedTogether[u * n + v] = 1;
        playedTogether[v * n + u] = 1;
        need[u]--;
        need[v]--;
        pairsA.push(u);
        pairsB.push(v);
        matchedAny = true;
      }
      if (!matchedAny) break;
    }

    const soloClubs: number[] = [];
    for (let i = 0; i < n; i++) {
      while (need[i] > 0) {
        soloClubs.push(i);
        need[i]--;
      }
    }

    schedules.push({
      pairsA: Int32Array.from(pairsA),
      pairsB: Int32Array.from(pairsB),
      soloClubs: Int32Array.from(soloClubs),
    });
  }

  return schedules;
}

export function simulateMidSeasonTable(
  state: AppState,
  inputRows: FullTableRow[],
  league: LeagueId,
  simSeed = 0,
  simulations = 10000,
  useSelfCalibration = true
): MidSeasonForecastResult {
  const simCount = Math.max(1, Math.floor(simulations || 10000));
  const latestLogged = getLatestLoggedSeasonIndex(state);
  const upcomingSeason = Math.max(0, Math.min(99, latestLogged + 1));
  const calibration = calibratePredictionModel(state, upcomingSeason, useSelfCalibration);
  const params = calibration.params;

  const cleanedRows = inputRows
    .map((r, idx) => ({
      ...r,
      pos: r.pos || idx + 1,
      club: cleanClubName(r.club, false) || r.club.trim().toUpperCase(),
    }))
    .filter((r) => r.club.length > 0);

  const n = cleanedRows.length;
  if (n < 2) {
    return {
      league,
      totalTeams: n,
      seasonMatches: Math.max(1, n - 1),
      avgPlayed: 0,
      avgRemaining: Math.max(1, n - 1),
      completionPct: 0,
      simulations,
      rows: [],
      calibration,
    };
  }

  const sortedInput = [...cleanedRows].sort((a, b) => {
    const ptsA = a.pts || a.w * 3 + a.d;
    const ptsB = b.pts || b.w * 3 + b.d;
    if (ptsB !== ptsA) return ptsB - ptsA;
    const gdA = parseStatNumber(a.gd) ?? 0;
    const gdB = parseStatNumber(b.gd) ?? 0;
    if (gdB !== gdA) return gdB - gdA;
    return a.pos - b.pos;
  });

  const profiles = buildClubProfiles(state, upcomingSeason, params);
  const tierBase = league === 'premier' ? 71.0 : 71.0 - params.tierGap;

  // Build exact Pre-Season baseline map so Mid-Season aligns 1:1 with Pre-Season Expected Table
  const preSeasonMap = new Map<
    string,
    { powerRating: number; uncertainty: number; expectedPos: number; expectedPts: number }
  >();
  let inferredSeasonMatches = Math.max(1, n - 1);
  if (latestLogged >= 0) {
    const lineups = inferDivisionLineups(state, upcomingSeason);
    const baseClubs = league === 'premier' ? lineups.eliteClubs : lineups.gellhornClubs;
    const baseMatches = league === 'premier' ? lineups.eliteMatches : lineups.gellhornMatches;
    if (baseClubs.length === n && baseMatches >= n - 1) {
      inferredSeasonMatches = baseMatches;
    }
    if (baseClubs.length >= 2) {
      const baseSeed = (upcomingSeason + 1) * 7919 + 1337 + (league === 'premier' ? 17 : 53);
      const preSeasonTable = simulateLeagueTable(
        baseClubs,
        profiles,
        league,
        baseMatches,
        2500,
        baseSeed,
        new Map(),
        params
      );
      preSeasonTable.forEach((row) => {
        preSeasonMap.set(row.club, {
          powerRating: row.powerRating,
          uncertainty: row.ratingUncertainty,
          expectedPos: row.expectedPos,
          expectedPts: row.expectedPts,
        });
      });
    }
  }

  // Empirical in-season mean PPG & GD across current table (avoiding hardcoded 1.38)
  let totalPpg = 0;
  let totalGdM = 0;
  let playedClubs = 0;
  sortedInput.forEach((r) => {
    const mp = r.mp || r.w + r.d + r.l;
    if (mp > 0) {
      const pts = r.pts > 0 || (r.w === 0 && r.d === 0) ? r.pts : r.w * 3 + r.d;
      const gd = parseStatNumber(r.gd) ?? 0;
      totalPpg += pts / mp;
      totalGdM += gd / mp;
      playedClubs++;
    }
  });
  const liveMeanPpg = playedClubs >= 4 ? totalPpg / playedClubs : 1.38;
  const liveMeanGd = playedClubs >= 4 ? totalGdM / playedClubs : 0;

  const maxPlayed = Math.max(0, ...sortedInput.map((r) => r.mp || r.w + r.d + r.l));
  const seasonMatches = Math.max(inferredSeasonMatches, n - 1, maxPlayed);

  const entries = sortedInput.map((r, idx) => {
    const preBaseline = preSeasonMap.get(r.club);
    const prof = profiles.get(r.club);
    const preSeasonPower = preBaseline
      ? preBaseline.powerRating
      : prof
      ? prof.basePower
      : tierBase;
    const preSeasonSigma = preBaseline
      ? preBaseline.uncertainty
      : prof
      ? prof.ratingUncertainty
      : 4.8;

    const played = Math.max(0, r.mp || r.w + r.d + r.l);
    const remaining = Math.max(0, seasonMatches - played);
    const currentPts = r.pts > 0 || (r.w === 0 && r.d === 0) ? r.pts : r.w * 3 + r.d;
    const currentGd = parseStatNumber(r.gd) ?? 0;

    // Personal Bayesian prior precision:
    // Stable veterans (σ ≈ 1.8) require more matches to shift; uncertain/promoted clubs (σ ≈ 4.5) adapt faster!
    const sigmaRatio = 2.6 / Math.max(1.2, preSeasonSigma);
    const personalPriorGames = Math.max(
      6.5,
      Math.min(22, sigmaRatio * sigmaRatio * seasonMatches * 0.72)
    );
    const seasonWeight = played > 0 ? played / (played + personalPriorGames) : 0;

    const ppg = played > 0 ? currentPts / played : liveMeanPpg;
    const gdPerMatch = played > 0 ? currentGd / played : liveMeanGd;

    // Combine calibrated PPG, GD signal, and in-season luck regression
    const gdImpliedPpg = liveMeanPpg + 0.56 * (gdPerMatch - liveMeanGd);
    const inSeasonLuckResidual = Math.max(-0.65, Math.min(0.65, ppg - gdImpliedPpg));
    const rawInSeasonScore =
      tierBase +
      (ppg - liveMeanPpg) * (params.ppgWeight * 0.94) +
      Math.max(-5.2, Math.min(5.2, (gdPerMatch - liveMeanGd) * (params.gdWeight * 0.92))) +
      Math.max(-1.8, Math.min(1.8, inSeasonLuckResidual * params.reversionWeight * 0.65));
    const inSeasonScore = Math.max(52, Math.min(89, rawInSeasonScore));

    const maxShift = 3.5 + 8.5 * Math.min(1, played / Math.max(1, seasonMatches));
    const rawDelta = seasonWeight * (inSeasonScore - preSeasonPower);
    const clampedDelta = Math.max(-maxShift, Math.min(maxShift, rawDelta));
    const livePower = Math.max(48, Math.min(94, preSeasonPower + clampedDelta));

    // Posterior uncertainty shrinks smoothly as more matches are observed
    const remainingFrac = remaining / Math.max(1, seasonMatches);
    const posteriorSigma =
      preSeasonSigma * Math.sqrt(personalPriorGames / (personalPriorGames + played));
    const simTotalSigma =
      remaining > 0
        ? Math.sqrt(
            posteriorSigma * posteriorSigma * remainingFrac +
              params.seasonVolatility * params.seasonVolatility * remainingFrac * remainingFrac
          )
        : 0;

    return {
      club: r.club,
      currentPos: idx + 1,
      currentMp: played,
      remainingMp: remaining,
      currentPts,
      currentGd,
      drawBias: prof?.drawBias ?? 0,
      preSeasonPos: preBaseline?.expectedPos ?? null,
      preSeasonPts: preBaseline?.expectedPts ?? null,
      preSeasonPower: Math.round(preSeasonPower * 10) / 10,
      preSeasonUncertainty: Math.round(preSeasonSigma * 10) / 10,
      livePower: Math.round(livePower * 10) / 10,
      liveUncertainty: Math.round(posteriorSigma * 10) / 10,
      simTotalSigma,
    };
  });

  const avgPlayed =
    Math.round((entries.reduce((acc, e) => acc + e.currentMp, 0) / n) * 10) / 10;
  const avgRemaining =
    Math.round((entries.reduce((acc, e) => acc + e.remainingMp, 0) / n) * 10) / 10;
  const completionPct = Math.min(100, Math.round((avgPlayed / Math.max(1, seasonMatches)) * 100));

  const avgLeaguePower = entries.reduce((acc, e) => acc + e.livePower, 0) / Math.max(1, n);

  const seedHash =
    entries.reduce(
      (acc, e, idx) => (acc * 31 + e.currentPts * 17 + e.currentMp * 13 + idx * 7) | 0,
      9187
    ) ^
    (simSeed * 104729 + (league === 'premier' ? 37 : 89));
  const rng = createRng(seedHash);

  const scheduleCount = 64;
  const schedules = buildRemainingSchedules(
    entries.map((e) => e.remainingMp),
    scheduleCount,
    rng
  );

  const ptsSums = new Float64Array(n);
  const posSums = new Float64Array(n);
  const posCounts = Array.from({ length: n }, () => new Uint32Array(n));
  const top3Counts = new Uint32Array(n);
  const top6Counts = new Uint32Array(n);
  const relCounts = new Uint32Array(n);

  const simRatings = new Float64Array(n);
  const simPts = new Int32Array(n);
  const simGd = new Int32Array(n);
  const simTie = new Float64Array(n);
  const simOrder = Array.from({ length: n }, (_, i) => i);
  const relCutoff = Math.max(1, n - 3);
  const invScale = 1 / params.logisticScale;

  for (let sim = 0; sim < simCount; sim++) {
    for (let i = 0; i < n; i++) {
      simPts[i] = entries[i].currentPts;
      simGd[i] = entries[i].currentGd;
      simRatings[i] =
        entries[i].simTotalSigma > 0
          ? Math.max(
              44,
              Math.min(98, entries[i].livePower + sampleGaussian(rng) * entries[i].simTotalSigma)
            )
          : entries[i].livePower;
    }

    const sched = schedules[sim % scheduleCount];
    const mCount = sched.pairsA.length;

    for (let m = 0; m < mCount; m++) {
      const i = sched.pairsA[m];
      const j = sched.pairsB[m];
      const diff = simRatings[i] - simRatings[j];
      const pairDraw = Math.max(
        0.13,
        Math.min(0.38, params.drawRate + (entries[i].drawBias + entries[j].drawBias) * 0.45)
      );
      const pDraw = Math.max(0.1, pairDraw * Math.exp(-(diff * diff) / 390));
      const pWinI = (1 - pDraw) / (1 + Math.exp(-diff * invScale));
      const r = rng();

      if (r < pWinI) {
        simPts[i] += 3;
        const margin = sampleWinGoalMargin(diff, rng);
        simGd[i] += margin;
        simGd[j] -= margin;
      } else if (r < pWinI + pDraw) {
        simPts[i] += 1;
        simPts[j] += 1;
      } else {
        simPts[j] += 3;
        const margin = sampleWinGoalMargin(-diff, rng);
        simGd[j] += margin;
        simGd[i] -= margin;
      }
    }

    for (let s = 0; s < sched.soloClubs.length; s++) {
      const i = sched.soloClubs[s];
      const diff = simRatings[i] - avgLeaguePower;
      const pDraw = Math.max(0.1, params.drawRate * Math.exp(-(diff * diff) / 390));
      const pWin = (1 - pDraw) / (1 + Math.exp(-diff * invScale));
      const r = rng();
      if (r < pWin) {
        simPts[i] += 3;
        simGd[i] += sampleWinGoalMargin(diff, rng);
      } else if (r < pWin + pDraw) {
        simPts[i] += 1;
      } else {
        simGd[i] -= sampleWinGoalMargin(-diff, rng);
      }
    }

    for (let i = 0; i < n; i++) {
      ptsSums[i] += simPts[i];
      simTie[i] = rng() * 0.5;
    }

    simOrder.sort(
      (a, b) => simPts[b] - simPts[a] || simGd[b] - simGd[a] || simTie[b] - simTie[a]
    );

    for (let rank = 0; rank < n; rank++) {
      const clubIdx = simOrder[rank];
      posSums[clubIdx] += rank + 1;
      posCounts[clubIdx][rank]++;
      if (rank < 3) top3Counts[clubIdx]++;
      if (rank < Math.min(6, Math.ceil(n / 2))) top6Counts[clubIdx]++;
      if (n >= 6 && rank >= relCutoff) relCounts[clubIdx]++;
    }
  }

  const rows: MidSeasonProjectedRow[] = entries.map((e, idx) => {
    const meanPts = Math.round((ptsSums[idx] / simCount) * 10) / 10;
    const meanPos = Math.round((posSums[idx] / simCount) * 10) / 10;
    const posDistribution = Array.from(posCounts[idx], (cnt) =>
      Math.round((cnt / simCount) * 1000) / 10
    );

    return {
      club: e.club,
      currentPos: e.currentPos,
      currentMp: e.currentMp,
      remainingMp: e.remainingMp,
      currentPts: e.currentPts,
      currentGd: e.currentGd,
      preSeasonPos: e.preSeasonPos,
      preSeasonPts: e.preSeasonPts,
      expectedPos: 0,
      vsPreSeasonSwing: null,
      fromCurrentSwing: 0,
      meanPos,
      expectedPts: meanPts,
      projectedRemainingPts: Math.round((meanPts - e.currentPts) * 10) / 10,
      livePower: e.livePower,
      preSeasonPower: e.preSeasonPower,
      liveUncertainty: e.liveUncertainty,
      preSeasonUncertainty: e.preSeasonUncertainty,
      titlePct: Math.round((posCounts[idx][0] / simCount) * 1000) / 10,
      top3Pct: Math.round((top3Counts[idx] / simCount) * 1000) / 10,
      top6Pct: Math.round((top6Counts[idx] / simCount) * 1000) / 10,
      relegationPct: Math.round((relCounts[idx] / simCount) * 1000) / 10,
      posDistribution,
    };
  });

  rows.sort(
    (a, b) =>
      b.expectedPts - a.expectedPts ||
      a.meanPos - b.meanPos ||
      b.titlePct - a.titlePct ||
      b.currentGd - a.currentGd ||
      a.club.localeCompare(b.club)
  );
  rows.forEach((r, i) => {
    r.expectedPos = i + 1;
    r.fromCurrentSwing = r.currentPos - r.expectedPos;
    r.vsPreSeasonSwing = r.preSeasonPos !== null ? r.preSeasonPos - r.expectedPos : null;
  });

  return {
    league,
    totalTeams: n,
    seasonMatches,
    avgPlayed,
    avgRemaining,
    completionPct,
    simulations: simCount,
    rows,
    calibration,
  };
}
