import type {
  BracketMatchSpec,
  BracketTeamSlot,
  BuiltBracketLayout,
} from './brackets';
import { compareKnockoutScores } from './matchScore';

/**
 * Computes Team A's win probability based on seed ranks (lower number = higher seed).
 * Higher seed receives a +5% to +10% edge above 50% (i.e. 55% for adjacent seeds,
 * scaling smoothly up to 60% for large seed gaps like #1 vs #8+).
 */
export function getSeededWinProbability(seedA?: number, seedB?: number): number {
  if (seedA === undefined || seedB === undefined || seedA === seedB) {
    return 0.5;
  }
  const absDiff = Math.abs(seedA - seedB);
  const bonus = Math.min(0.1, 0.05 + ((absDiff - 1) / 6) * 0.05);
  return seedA < seedB ? 0.5 + bonus : 0.5 - bonus;
}

function pickWeighted<T>(items: readonly { item: T; weight: number }[]): T {
  const total = items.reduce((sum, x) => sum + x.weight, 0);
  let r = Math.random() * total;
  for (const entry of items) {
    r -= entry.weight;
    if (r <= 0) return entry.item;
  }
  return items[items.length - 1].item;
}

function generatePenaltyScorePair(): [number, number] {
  return pickWeighted<[number, number]>([
    { item: [5, 4], weight: 26 },
    { item: [4, 3], weight: 22 },
    { item: [5, 3], weight: 16 },
    { item: [4, 2], weight: 12 },
    { item: [3, 2], weight: 8 },
    { item: [6, 5], weight: 8 },
    { item: [7, 6], weight: 4 },
    { item: [4, 1], weight: 4 },
  ]);
}

function generateSingleLegWinningPair(): [number, number] {
  return pickWeighted<[number, number]>([
    { item: [1, 0], weight: 24 },
    { item: [2, 1], weight: 23 },
    { item: [2, 0], weight: 17 },
    { item: [3, 1], weight: 12 },
    { item: [3, 2], weight: 8 },
    { item: [3, 0], weight: 7 },
    { item: [4, 1], weight: 4 },
    { item: [4, 2], weight: 3 },
    { item: [4, 0], weight: 2 },
  ]);
}

function generateSingleLegDrawGoals(): number {
  return pickWeighted<number>([
    { item: 1, weight: 46 },
    { item: 2, weight: 27 },
    { item: 0, weight: 20 },
    { item: 3, weight: 7 },
  ]);
}

function generateTwoLegWinningSplits(): {
  winLeg1: number;
  winLeg2: number;
  loseLeg1: number;
  loseLeg2: number;
} {
  // Realistic two-leg knockout aggregates (margin 1..4 goals, including thrilling comebacks)
  const [winAgg, loseAgg] = pickWeighted<[number, number]>([
    { item: [2, 1], weight: 18 },
    { item: [3, 2], weight: 19 },
    { item: [3, 1], weight: 16 },
    { item: [4, 2], weight: 11 },
    { item: [4, 3], weight: 9 },
    { item: [2, 0], weight: 10 },
    { item: [4, 1], weight: 7 },
    { item: [5, 2], weight: 4 },
    { item: [1, 0], weight: 6 },
  ]);

  const splitGoals = (total: number): [number, number] => {
    if (total <= 0) return [0, 0];
    const leg1 = Math.floor(Math.random() * (total + 1));
    return [leg1, total - leg1];
  };

  const [winLeg1, winLeg2] = splitGoals(winAgg);
  const [loseLeg1, loseLeg2] = splitGoals(loseAgg);
  return { winLeg1, winLeg2, loseLeg1, loseLeg2 };
}

function generateTwoLegDrawSplits(): {
  aLeg1: number;
  aLeg2: number;
  bLeg1: number;
  bLeg2: number;
} {
  const agg = pickWeighted<number>([
    { item: 2, weight: 40 },
    { item: 3, weight: 28 },
    { item: 1, weight: 20 },
    { item: 4, weight: 12 },
  ]);
  const aLeg1 = Math.floor(Math.random() * (agg + 1));
  const bLeg1 = Math.floor(Math.random() * (agg + 1));
  return {
    aLeg1,
    aLeg2: agg - aLeg1,
    bLeg1,
    bLeg2: agg - bLeg1,
  };
}

export function getAllMatches(layout: BuiltBracketLayout): BracketMatchSpec[] {
  const list: BracketMatchSpec[] = [];
  layout.columns.forEach((col) => {
    col.halves.forEach((half) => {
      half.matches.forEach((m) => list.push(m));
    });
  });
  return list;
}

export function getMatchMap(layout: BuiltBracketLayout): Map<string, BracketMatchSpec> {
  const map = new Map<string, BracketMatchSpec>();
  getAllMatches(layout).forEach((m) => map.set(m.key, m));
  return map;
}

export function getSlotScoreRaw(slot: BracketTeamSlot, data: string[]): string {
  if (slot.aggIdx !== undefined) return data[slot.aggIdx] ?? '0';
  if (slot.scoreIdx !== undefined) return data[slot.scoreIdx] ?? '0';
  return '0';
}

export function getMatchOutcome(match: BracketMatchSpec, data: string[]): -1 | 0 | 1 {
  const rawA = getSlotScoreRaw(match.teams[0], data);
  const rawB = getSlotScoreRaw(match.teams[1], data);
  const penA = data[match.teams[0].penIdx] ?? '';
  const penB = data[match.teams[1].penIdx] ?? '';
  const cmp = compareKnockoutScores(rawA, rawB, penA, penB);
  if (cmp > 0) return 1;
  if (cmp < 0) return -1;
  return 0;
}

/**
 * Walks the bracket in topological stage order and resolves the live seed number
 * for every team slot (inheriting seeds as clubs advance through rounds).
 */
export function computeResolvedSeeds(
  layout: BuiltBracketLayout,
  data: string[]
): Map<number, number> {
  const seedsByNameIdx = new Map<number, number>();
  const matches = getAllMatches(layout).sort((a, b) => a.stage - b.stage);
  const matchMap = getMatchMap(layout);

  // Assign all initial seeds first
  matches.forEach((m) => {
    m.teams.forEach((slot) => {
      if (slot.initialSeed !== undefined) {
        seedsByNameIdx.set(slot.nameIdx, slot.initialSeed);
      }
    });
  });

  // Propagate seeds along decided matches
  matches.forEach((m) => {
    const outcome = getMatchOutcome(m, data);
    if (outcome === 0) return;
    const winSlotIdx = outcome > 0 ? 0 : 1;
    const loseSlotIdx = outcome > 0 ? 1 : 0;
    const winSeed = seedsByNameIdx.get(m.teams[winSlotIdx].nameIdx);
    const loseSeed = seedsByNameIdx.get(m.teams[loseSlotIdx].nameIdx);

    if (m.winnerTo && winSeed !== undefined) {
      const targetMatch = matchMap.get(m.winnerTo.matchKey);
      if (targetMatch) {
        seedsByNameIdx.set(targetMatch.teams[m.winnerTo.slot].nameIdx, winSeed);
      }
    }
    if (m.loserTo && loseSeed !== undefined) {
      const targetMatch = matchMap.get(m.loserTo.matchKey);
      if (targetMatch) {
        seedsByNameIdx.set(targetMatch.teams[m.loserTo.slot].nameIdx, loseSeed);
      }
    }
  });

  return seedsByNameIdx;
}

function clearMatchScores(match: BracketMatchSpec, data: string[]): void {
  match.teams.forEach((slot) => {
    if (slot.scoreIdx !== undefined) data[slot.scoreIdx] = '0';
    if (slot.leg1Idx !== undefined) data[slot.leg1Idx] = '0';
    if (slot.leg2Idx !== undefined) data[slot.leg2Idx] = '0';
    if (slot.aggIdx !== undefined) data[slot.aggIdx] = '0';
    data[slot.penIdx] = '';
  });
}

/**
 * Clears all scores and resets feeder slots back to default placeholders
 * while preserving every starting team name entered by the user or imported from a draw.
 */
export function clearBracketScoresPreserveTeams(
  layout: BuiltBracketLayout,
  currentData: string[]
): string[] {
  const next = [...currentData];
  const matches = getAllMatches(layout);
  const feederNameIndices = new Set<number>();
  const matchMap = getMatchMap(layout);

  matches.forEach((m) => {
    if (m.winnerTo) {
      const tm = matchMap.get(m.winnerTo.matchKey);
      if (tm) feederNameIndices.add(tm.teams[m.winnerTo.slot].nameIdx);
    }
    if (m.loserTo) {
      const tm = matchMap.get(m.loserTo.matchKey);
      if (tm) feederNameIndices.add(tm.teams[m.loserTo.slot].nameIdx);
    }
  });

  matches.forEach((m) => {
    clearMatchScores(m, next);
    m.teams.forEach((slot) => {
      if (feederNameIndices.has(slot.nameIdx)) {
        next[slot.nameIdx] = slot.defaultName;
      }
    });
  });

  return next;
}

/**
 * Propagates a match's winner (and loser in double-elimination) to downstream slots.
 * If a downstream slot's occupant changes, clears that downstream match's stale scores.
 */
export function propagateMatchResult(
  layout: BuiltBracketLayout,
  match: BracketMatchSpec,
  data: string[]
): void {
  const outcome = getMatchOutcome(match, data);
  if (outcome === 0) return;

  const matchMap = getMatchMap(layout);
  const winIdx = outcome > 0 ? 0 : 1;
  const loseIdx = outcome > 0 ? 1 : 0;
  const winnerName = (data[match.teams[winIdx].nameIdx] || match.teams[winIdx].defaultName).trim();
  const loserName = (data[match.teams[loseIdx].nameIdx] || match.teams[loseIdx].defaultName).trim();

  const resetDownstreamFrom = (target: BracketMatchSpec) => {
    clearMatchScores(target, data);
    const resetTargetRef = (ref: { matchKey: string; slot: 0 | 1 } | undefined) => {
      if (!ref) return;
      const nextMatch = matchMap.get(ref.matchKey);
      if (!nextMatch) return;
      const nextSlot = nextMatch.teams[ref.slot];
      data[nextSlot.nameIdx] = nextSlot.defaultName;
      resetDownstreamFrom(nextMatch);
    };
    resetTargetRef(target.winnerTo);
    resetTargetRef(target.loserTo);
  };

  const assignDownstream = (
    ref: { matchKey: string; slot: 0 | 1 } | undefined,
    teamName: string
  ) => {
    if (!ref) return;
    const target = matchMap.get(ref.matchKey);
    if (!target) return;
    const targetSlot = target.teams[ref.slot];
    const prevName = data[targetSlot.nameIdx];
    data[targetSlot.nameIdx] = teamName;
    if (prevName !== teamName) {
      resetDownstreamFrom(target);
    }
  };

  assignDownstream(match.winnerTo, winnerName);
  assignDownstream(match.loserTo, loserName);
}

/**
 * Ensures any match that already has a manually entered result advances its winner
 * (and loser in double-elimination) into downstream slots that still hold default
 * placeholder labels, without disturbing existing scores or custom team names.
 */
export function syncDecidedFeeders(
  layout: BuiltBracketLayout,
  data: string[]
): void {
  const matches = getAllMatches(layout).sort((a, b) => a.stage - b.stage);
  const matchMap = getMatchMap(layout);

  for (const m of matches) {
    const outcome = getMatchOutcome(m, data);
    if (outcome === 0) continue;

    const winIdx = outcome > 0 ? 0 : 1;
    const loseIdx = outcome > 0 ? 1 : 0;
    const winnerName = (data[m.teams[winIdx].nameIdx] || m.teams[winIdx].defaultName).trim();
    const loserName = (data[m.teams[loseIdx].nameIdx] || m.teams[loseIdx].defaultName).trim();

    const fillIfPlaceholder = (
      ref: { matchKey: string; slot: 0 | 1 } | undefined,
      teamName: string
    ) => {
      if (!ref || !teamName) return;
      const target = matchMap.get(ref.matchKey);
      if (!target) return;
      const targetSlot = target.teams[ref.slot];
      const currentVal = (data[targetSlot.nameIdx] ?? '').trim();
      if (!currentVal || currentVal.toUpperCase() === targetSlot.defaultName.toUpperCase()) {
        data[targetSlot.nameIdx] = teamName;
      }
    };

    fillIfPlaceholder(m.winnerTo, winnerName);
    fillIfPlaceholder(m.loserTo, loserName);
  }
}

/**
 * Simulates a single bracket match (single-leg or two-leg + realistic penalties on ties)
 * using seed-weighted win probabilities (higher seed +5% to +10% advantage),
 * writes the scores into a cloned data array, and advances winner/loser downstream.
 */
export function simulateSingleBracketMatch(
  layout: BuiltBracketLayout,
  match: BracketMatchSpec,
  currentData: string[]
): { nextData: string[]; winnerSlot: 0 | 1; wentToPenalties: boolean } {
  const next = [...currentData];
  syncDecidedFeeders(layout, next);
  const resolvedSeeds = computeResolvedSeeds(layout, next);
  const seedA = resolvedSeeds.get(match.teams[0].nameIdx);
  const seedB = resolvedSeeds.get(match.teams[1].nameIdx);
  const winProbA = getSeededWinProbability(seedA, seedB);

  const winnerSlot: 0 | 1 = Math.random() < winProbA ? 0 : 1;
  const loserSlot: 0 | 1 = winnerSlot === 0 ? 1 : 0;

  const isTwoLeg =
    match.teams[0].leg1Idx !== undefined &&
    match.teams[0].leg2Idx !== undefined &&
    match.teams[0].aggIdx !== undefined;

  const penaltyChance = isTwoLeg ? 0.16 : 0.22;
  const wentToPenalties = Math.random() < penaltyChance;

  if (isTwoLeg) {
    if (wentToPenalties) {
      const split = generateTwoLegDrawSplits();
      const [winPen, losePen] = generatePenaltyScorePair();

      const slotA = match.teams[0];
      const slotB = match.teams[1];
      next[slotA.leg1Idx!] = String(split.aLeg1);
      next[slotA.leg2Idx!] = String(split.aLeg2);
      next[slotA.aggIdx!] = String(split.aLeg1 + split.aLeg2);
      next[slotB.leg1Idx!] = String(split.bLeg1);
      next[slotB.leg2Idx!] = String(split.bLeg2);
      next[slotB.aggIdx!] = String(split.bLeg1 + split.bLeg2);

      next[match.teams[winnerSlot].penIdx] = String(winPen);
      next[match.teams[loserSlot].penIdx] = String(losePen);
    } else {
      const split = generateTwoLegWinningSplits();
      const winSlot = match.teams[winnerSlot];
      const loseSlot = match.teams[loserSlot];

      next[winSlot.leg1Idx!] = String(split.winLeg1);
      next[winSlot.leg2Idx!] = String(split.winLeg2);
      next[winSlot.aggIdx!] = String(split.winLeg1 + split.winLeg2);
      next[winSlot.penIdx] = '';

      next[loseSlot.leg1Idx!] = String(split.loseLeg1);
      next[loseSlot.leg2Idx!] = String(split.loseLeg2);
      next[loseSlot.aggIdx!] = String(split.loseLeg1 + split.loseLeg2);
      next[loseSlot.penIdx] = '';
    }
  } else {
    if (wentToPenalties) {
      const drawGoals = generateSingleLegDrawGoals();
      const [winPen, losePen] = generatePenaltyScorePair();
      next[match.teams[0].scoreIdx!] = String(drawGoals);
      next[match.teams[1].scoreIdx!] = String(drawGoals);
      next[match.teams[winnerSlot].penIdx] = String(winPen);
      next[match.teams[loserSlot].penIdx] = String(losePen);
    } else {
      const [winGoals, loseGoals] = generateSingleLegWinningPair();
      next[match.teams[winnerSlot].scoreIdx!] = String(winGoals);
      next[match.teams[loserSlot].scoreIdx!] = String(loseGoals);
      next[match.teams[0].penIdx] = '';
      next[match.teams[1].penIdx] = '';
    }
  }

  propagateMatchResult(layout, match, next);
  return { nextData: next, winnerSlot, wentToPenalties };
}

/**
 * Finds the earliest stage that still has at least one undecided match.
 * Returns null if every match in the bracket has been decided.
 */
export function findNextPendingStage(
  layout: BuiltBracketLayout,
  data: string[]
): number | null {
  const matches = getAllMatches(layout).sort((a, b) => a.stage - b.stage);
  for (const m of matches) {
    if (getMatchOutcome(m, data) === 0) {
      return m.stage;
    }
  }
  return null;
}

/**
 * Simulates all undecided matches in a specific stage and advances winners/losers.
 */
export function simulateBracketStage(
  layout: BuiltBracketLayout,
  stage: number,
  currentData: string[]
): string[] {
  let working = [...currentData];
  syncDecidedFeeders(layout, working);
  const stageMatches = getAllMatches(layout).filter((m) => m.stage === stage);
  for (const match of stageMatches) {
    if (getMatchOutcome(match, working) === 0) {
      const res = simulateSingleBracketMatch(layout, match, working);
      working = res.nextData;
    }
  }
  syncDecidedFeeders(layout, working);
  return working;
}
