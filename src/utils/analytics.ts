import type {
  AppState,
  CoefficientEntry,
  CupCompetitionId,
  CupSeasonArchive,
  CupStageCode,
  RaceMetric,
} from '../types';
import { getCupScoreParts } from './matchScore';

const IGNORED_PREFIXES = [
  'SEED',
  'WINNER',
  'LOSER',
  'LEFT',
  'RIGHT',
  'UPPER',
  'LOWER',
  'QF',
];

export function cleanClubName(name: string | undefined | null, strict = false): string | null {
  if (!name) return null;
  const clean = name.trim().toUpperCase();
  if (clean === '' || clean === '-' || clean === '---') return null;
  if (strict) {
    if (IGNORED_PREFIXES.some((p) => clean.startsWith(p))) return null;
  } else if (clean.startsWith('SEED')) {
    return null;
  }
  return clean;
}

export function parseStatNumber(str: string | undefined | null): number | null {
  if (!str || str.trim() === '') return null;
  const n = parseInt(String(str).replace('+', '').trim(), 10);
  return isNaN(n) ? null : n;
}

export function formatCoef(val: number): string {
  return val % 1 === 0 ? String(val) : val.toFixed(1);
}

/**
 * Formats club coefficient points into GTA 6 Money Gained currency:
 * 6 -> "$6M", 0.5 -> "$500K", 14.5 -> "$14.5M", 0 -> "$0"
 */
export function formatMoneyGained(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '$0';
  if (val < 1) return `$${Math.round(val * 1000)}K`;
  return val % 1 === 0 ? `$${val}M` : `$${val.toFixed(1)}M`;
}

/**
 * Converts a club's Money Gained total into a classic 0-6 Vice City GTA Wanted Star level.
 */
export function getWantedStars(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  if (val >= 50) return 6;
  if (val >= 32) return 5;
  if (val >= 18) return 4;
  if (val >= 10) return 3;
  if (val >= 4) return 2;
  return 1;
}

export function formatOrdinal(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '---';
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}TH`;
  switch (n % 10) {
    case 1:
      return `${n}ST`;
    case 2:
      return `${n}ND`;
    case 3:
      return `${n}RD`;
    default:
      return `${n}TH`;
  }
}

export function countLoggedSeasons(state: AppState): number {
  let count = 0;
  for (let i = 0; i < 100; i++) {
    const hasPrem = state.premierData[i]?.[1]?.trim();
    const hasChamp = state.championshipData[i]?.[1]?.trim();
    const hasCup = state.cupData[i]?.[1]?.trim();
    const hasUcl = state.uclData[i]?.[1]?.trim();
    const hasFullPrem = Boolean(state.fullTables?.[`premier_${i}`]?.rows?.length);
    const hasFullChamp = Boolean(state.fullTables?.[`championship_${i}`]?.rows?.length);
    const hasUclArc = Boolean(
      state.cupTournaments?.[`ucl_${i}`]?.rounds?.length ||
        state.cupTournaments?.[`ucl_${i}`]?.groups?.length
    );
    const hasCupArc = Boolean(
      state.cupTournaments?.[`cup_${i}`]?.rounds?.length ||
        state.cupTournaments?.[`cup_${i}`]?.groups?.length
    );
    if (
      hasPrem ||
      hasChamp ||
      hasCup ||
      hasUcl ||
      hasFullPrem ||
      hasFullChamp ||
      hasUclArc ||
      hasCupArc
    ) {
      count++;
    }
  }
  return count;
}

export function computeCoefficientRankings(state: AppState): CoefficientEntry[] {
  const counts: Record<string, CoefficientEntry> = {};

  const addStat = (
    teamName: string | undefined,
    statType:
      | 'ucl'
      | 'premier'
      | 'cup'
      | 'champ'
      | 'ucl2nd'
      | 'prem2nd'
      | 'cup2nd'
  ) => {
    const clean = cleanClubName(teamName, false);
    if (!clean) return;
    if (!counts[clean]) {
      counts[clean] = {
        name: clean,
        ucl: 0,
        premier: 0,
        cup: 0,
        champ: 0,
        ucl2nd: 0,
        prem2nd: 0,
        cup2nd: 0,
        majorTotal: 0,
        coefficient: 0,
      };
    }
    counts[clean][statType]++;
  };

  // Leonida State Heist (active from Season 1)
  state.uclData.forEach((row) => {
    if (!row) return;
    addStat(row[1], 'ucl');
    addStat(row[4], 'ucl2nd');
  });
  state.premierData.forEach((row) => {
    if (!row) return;
    addStat(row[1], 'premier');
    addStat(row[8], 'prem2nd');
  });
  state.championshipData.forEach((row) => {
    if (!row) return;
    addStat(row[1], 'champ');
  });
  state.cupData.forEach((row) => {
    if (!row) return;
    addStat(row[1], 'cup');
    addStat(row[4], 'cup2nd');
  });

  Object.values(counts).forEach((c) => {
    c.majorTotal = c.ucl + c.premier + c.cup;
    c.coefficient =
      c.ucl * 6 +
      c.premier * 5 +
      c.cup * 3 +
      c.champ * 1 +
      c.ucl2nd * 2 +
      c.prem2nd * 1 +
      c.cup2nd * 0.5;
  });

  return Object.values(counts).sort(
    (a, b) =>
      b.coefficient - a.coefficient ||
      b.majorTotal - a.majorTotal ||
      b.ucl - a.ucl ||
      b.premier - a.premier
  );
}

export interface RecordStat {
  val: number;
  team: string;
  szn: string;
}

export interface RelegationEntry {
  name: string;
  total: number;
  deadLast: number;
}

export interface PromotionEntry {
  name: string;
  total: number;
  titles: number;
}

export interface RunnerUpEntry {
  name: string;
  ucl2nd: number;
  prem2nd: number;
  cup2nd: number;
  grandTotal: number;
}

export interface MiscStatsResult {
  highestPts: RecordStat;
  lowestPts: RecordStat;
  highestGd: RecordStat;
  lowestGd: RecordStat;
  mostWins: RecordStat;
  mostLosses: RecordStat;
  mostDraws: RecordStat;
  relegations: RelegationEntry[];
  promotions: PromotionEntry[];
  runnerUps: RunnerUpEntry[];
}

export function computeMiscStats(state: AppState): MiscStatsResult {
  const highestPts: RecordStat = { val: -Infinity, team: '---', szn: '---' };
  const lowestPts: RecordStat = { val: Infinity, team: '---', szn: '---' };
  const highestGd: RecordStat = { val: -Infinity, team: '---', szn: '---' };
  const lowestGd: RecordStat = { val: Infinity, team: '---', szn: '---' };
  const mostWins: RecordStat = { val: -Infinity, team: '---', szn: '---' };
  const mostLosses: RecordStat = { val: -Infinity, team: '---', szn: '---' };
  const mostDraws: RecordStat = { val: -Infinity, team: '---', szn: '---' };

  const relegationCounts: Record<string, RelegationEntry> = {};
  const promotionCounts: Record<string, PromotionEntry> = {};
  const runnerUpCounts: Record<
    string,
    { name: string; ucl2nd: number; prem2nd: number; cup2nd: number }
  > = {};

  const checkRecord = (
    team: string | undefined,
    szn: string,
    val: number | null,
    recordObj: RecordStat,
    isMax = true
  ) => {
    if (!team || team.trim() === '' || val === null) return;
    if (isMax) {
      if (val > recordObj.val) {
        recordObj.val = val;
        recordObj.team = team;
        recordObj.szn = szn;
      }
    } else if (val < recordObj.val) {
      recordObj.val = val;
      recordObj.team = team;
      recordObj.szn = szn;
    }
  };

  const getRel = (team: string | undefined): RelegationEntry | null => {
    const clean = cleanClubName(team, true);
    if (!clean) return null;
    if (!relegationCounts[clean]) {
      relegationCounts[clean] = { name: clean, total: 0, deadLast: 0 };
    }
    return relegationCounts[clean];
  };

  const getPromo = (team: string | undefined): PromotionEntry | null => {
    const clean = cleanClubName(team, true);
    if (!clean) return null;
    if (!promotionCounts[clean]) {
      promotionCounts[clean] = { name: clean, total: 0, titles: 0 };
    }
    return promotionCounts[clean];
  };

  const getRunnerUp = (team: string | undefined) => {
    const clean = cleanClubName(team, true);
    if (!clean) return null;
    if (!runnerUpCounts[clean]) {
      runnerUpCounts[clean] = {
        name: clean,
        ucl2nd: 0,
        prem2nd: 0,
        cup2nd: 0,
      };
    }
    return runnerUpCounts[clean];
  };

  // Top-3 datasets across Core Worlds Premier & Mid Rim Championship
  [state.premierData, state.championshipData].forEach((dataset, dIdx) => {
    dataset.forEach((row) => {
      if (!row) return;
      const szn = row[0];
      [
        { t: row[1], w: row[3], d: row[4], l: row[5], gd: row[6], pts: row[7] },
        { t: row[8], w: row[10], d: row[11], l: row[12], gd: row[13], pts: row[14] },
        { t: row[15], w: row[17], d: row[18], l: row[19], gd: row[20], pts: row[21] },
      ].forEach((slot, sIdx) => {
        const pts = parseStatNumber(slot.pts);
        const gd = parseStatNumber(slot.gd);
        const w = parseStatNumber(slot.w);
        const l = parseStatNumber(slot.l);
        const d = parseStatNumber(slot.d);

        checkRecord(slot.t, szn, pts, highestPts, true);
        checkRecord(slot.t, szn, pts, lowestPts, false);
        checkRecord(slot.t, szn, gd, highestGd, true);
        checkRecord(slot.t, szn, gd, lowestGd, false);
        checkRecord(slot.t, szn, w, mostWins, true);
        checkRecord(slot.t, szn, l, mostLosses, true);
        checkRecord(slot.t, szn, d, mostDraws, true);

        if (dIdx === 1 && slot.t) {
          const p = getPromo(slot.t);
          if (p) {
            p.total++;
            if (sIdx === 0) p.titles++;
          }
        }
      });

      if (dIdx === 0 && row[8]) {
        const c = getRunnerUp(row[8]);
        if (c) c.prem2nd++;
      }
    });
  });

  // Core Worlds Premier Relegation
  state.relegationData.forEach((row) => {
    if (!row) return;
    const szn = row[0];
    [row[1], row[8], row[15]].forEach((team, tIdx) => {
      if (team) {
        const c = getRel(team);
        if (c) {
          c.total++;
          if (tIdx === 2) c.deadLast++;
        }
      }
    });

    [
      { t: row[1], gd: row[6], pts: row[7], l: row[5], d: row[4], w: row[3] },
      { t: row[8], gd: row[13], pts: row[14], l: row[12], d: row[11], w: row[10] },
      { t: row[15], gd: row[20], pts: row[21], l: row[19], d: row[18], w: row[17] },
    ].forEach((slot) => {
      checkRecord(slot.t, szn, parseStatNumber(slot.pts), lowestPts, false);
      checkRecord(slot.t, szn, parseStatNumber(slot.gd), lowestGd, false);
      checkRecord(slot.t, szn, parseStatNumber(slot.l), mostLosses, true);
      checkRecord(slot.t, szn, parseStatNumber(slot.d), mostDraws, true);
    });
  });

  // Scan stored Full Season Tables so mid-table records across both tiers are captured
  if (state.fullTables) {
    Object.values(state.fullTables).forEach((tbl) => {
      if (!tbl || !Array.isArray(tbl.rows)) return;
      const szn = `S${tbl.seasonIndex + 1}`;
      tbl.rows.forEach((r) => {
        const club = r.club?.trim();
        if (!club) return;
        const gdVal = parseStatNumber(r.gd);
        checkRecord(club, szn, r.pts, highestPts, true);
        checkRecord(club, szn, r.pts, lowestPts, false);
        checkRecord(club, szn, gdVal, highestGd, true);
        checkRecord(club, szn, gdVal, lowestGd, false);
        checkRecord(club, szn, r.w, mostWins, true);
        checkRecord(club, szn, r.l, mostLosses, true);
        checkRecord(club, szn, r.d, mostDraws, true);
      });
    });
  }

  state.uclData.forEach((row) => {
    if (!row) return;
    if (row[4]) {
      const c = getRunnerUp(row[4]);
      if (c) c.ucl2nd++;
    }
  });
  state.cupData.forEach((row) => {
    if (!row) return;
    if (row[4]) {
      const c = getRunnerUp(row[4]);
      if (c) c.cup2nd++;
    }
  });

  const relegations = Object.values(relegationCounts).sort(
    (a, b) => b.total - a.total || b.deadLast - a.deadLast
  );

  const promotions = Object.values(promotionCounts).sort(
    (a, b) => b.total - a.total || b.titles - a.titles
  );

  const runnerUps: RunnerUpEntry[] = Object.values(runnerUpCounts)
    .map((c) => ({
      ...c,
      grandTotal: c.ucl2nd + c.prem2nd + c.cup2nd,
    }))
    .sort(
      (a, b) =>
        b.grandTotal - a.grandTotal ||
        b.ucl2nd + b.prem2nd - (a.ucl2nd + a.prem2nd)
    );

  return {
    highestPts,
    lowestPts,
    highestGd,
    lowestGd,
    mostWins,
    mostLosses,
    mostDraws,
    relegations,
    promotions,
    runnerUps,
  };
}

export type TrophyCompetitionId = 'heist' | 'elite' | 'sprunk' | 'gellhorn';

export interface ClubTrophyItem {
  id: string;
  seasonIndex: number;
  szn: string;
  competitionId: TrophyCompetitionId;
  competitionName: string;
  shortName: string;
  tier: 'major' | 'minor';
  detail: string;
  opponent?: string;
  score?: string;
  points?: string;
}

export interface ClubTimelineEvent {
  seasonIndex: number;
  szn: string;
  competition: string;
  result: string;
  detail: string;
  isTrophy: boolean;
}

export interface ClubCupSeasonEntry {
  competition: CupCompetitionId;
  seasonIndex: number;
  szn: string;
  stage: CupStageCode;
  stageLabel: string;
  detail: string;
  groupSummary?: string;
  source: 'archive' | 'finals';
}

export interface ClubCupCompetitionSummary {
  competition: CupCompetitionId;
  appearances: number;
  wins: number;
  finals: number;
  semis: number;
  quarters: number;
  r16: number;
  r32: number;
  grouped: number;
  bestStage: CupStageCode | null;
  bestStageLabel: string;
  entries: ClubCupSeasonEntry[];
}

export interface ClubHistoryResult {
  ovr: number;
  totalTrophies: number;
  uWins: number;
  u2nd: number;
  pWins: number;
  p2nd: number;
  cWins: number;
  c2nd: number;
  chWins: number;
  runnerUpsTotal: number;
  uWinSzns: string[];
  pWinSzns: string[];
  cWinSzns: string[];
  chWinSzns: string[];
  rels: number;
  promotions: number;
  bestPrem: number;
  bestPremSzn: string;
  highPts: number;
  highPtsSzn: string;
  lowPts: number;
  lowPtsSzn: string;
  totalMP: number;
  totalW: number;
  totalD: number;
  totalL: number;
  fullTableCount: number;
  premSeasons: number;
  champSeasons: number;
  avgPremPos: number | null;
  avgChampPos: number | null;
  worstPrem: number;
  worstPremSzn: string;
  worstPremOf: number;
  bestChamp: number;
  bestChampSzn: string;
  bestChampOf: number;
  totalGd: number;
  hasGdData: boolean;
  timeline: ClubTimelineEvent[];
  trophies: ClubTrophyItem[];
  heistCampaigns: ClubCupCompetitionSummary;
  sprunkCampaigns: ClubCupCompetitionSummary;
}

const CUP_STAGE_RANK: Record<CupStageCode, number> = {
  GRP: 1,
  PRELIM: 2,
  R32: 3,
  R16: 4,
  QF: 5,
  SF: 6,
  F: 7,
  W: 8,
};

export const CUP_STAGE_LABELS: Record<CupStageCode, string> = {
  W: 'Winner',
  F: 'Final',
  SF: 'Semi-Final',
  QF: 'Quarter-Final',
  R16: 'Round of 16',
  R32: 'Round of 32',
  PRELIM: 'Prelim',
  GRP: 'Grouped',
};

export function deriveClubCupResultFromArchive(
  archive: CupSeasonArchive,
  targetUpper: string
): {
  stage: CupStageCode;
  stageLabel: string;
  detail: string;
  groupSummary?: string;
  groupPos?: number;
  groupPts?: number;
  groupQualified?: boolean;
} | null {
  const norm = (s: string | undefined) => (s ?? '').trim().toUpperCase();

  let groupSummary: string | undefined;
  let groupPos: number | undefined;
  let groupPts: number | undefined;
  let groupQualified: boolean | undefined;

  if (archive.groups && archive.groups.length > 0) {
    for (const grp of archive.groups) {
      const row = grp.rows.find((r) => norm(r.club) === targetUpper);
      if (row) {
        groupPos = row.pos;
        groupPts = row.pts;
        groupQualified = row.qualified;
        groupSummary = `${formatOrdinal(row.pos)} in ${grp.name} · ${row.pts} pts`;
        break;
      }
    }
  }

  let bestStage: CupStageCode | null = null;
  let bestDetail = '';

  for (const round of archive.rounds || []) {
    for (const match of round.matches || []) {
      const isHome = norm(match.homeClub) === targetUpper;
      const isAway = norm(match.awayClub) === targetUpper;
      if (!isHome && !isAway) continue;

      const won =
        (isHome && match.winnerSide === 'home') ||
        (isAway && match.winnerSide === 'away');
      const opp = isHome ? norm(match.awayClub) : norm(match.homeClub);
      const myScore = isHome ? match.homeScore : match.awayScore;
      const oppScore = isHome ? match.awayScore : match.homeScore;
      const scoreStr =
        myScore !== '' && oppScore !== '' ? `${myScore}–${oppScore}` : '';
      const methodTag =
        match.decidedBy === 'PENS'
          ? match.penScore
            ? ` (PENS ${match.penScore})`
            : ' (PENS)'
          : match.decidedBy === 'AET'
          ? ' (AET)'
          : '';

      if (round.code === 'F' && won) {
        bestStage = 'W';
        bestDetail = opp
          ? `Beat ${opp}${scoreStr ? ` ${scoreStr}` : ''}${methodTag}`
          : 'Tournament Champion';
      } else {
        const candidateStage: CupStageCode = round.code;
        if (!bestStage || CUP_STAGE_RANK[candidateStage] >= CUP_STAGE_RANK[bestStage]) {
          bestStage = candidateStage;
          if (match.isBye) {
            bestDetail = `Advanced via BYE (${round.label})`;
          } else if (won) {
            bestDetail = opp
              ? `Beat ${opp}${scoreStr ? ` ${scoreStr}` : ''}${methodTag}`
              : `Advanced from ${round.label}`;
          } else {
            bestDetail = opp
              ? `Lost${scoreStr ? ` ${scoreStr}` : ''} vs ${opp}${methodTag}`
              : `Eliminated in ${round.label}`;
          }
        }
      }
    }
  }

  if (bestStage) {
    return {
      stage: bestStage,
      stageLabel: CUP_STAGE_LABELS[bestStage],
      detail: bestDetail,
      groupSummary,
      groupPos,
      groupPts,
      groupQualified,
    };
  }

  if (groupSummary) {
    return {
      stage: 'GRP',
      stageLabel: 'Grouped',
      detail: `${groupSummary} (Eliminated)`,
      groupSummary,
      groupPos,
      groupPts,
      groupQualified: false,
    };
  }

  return null;
}

export function computeClubCupHistory(
  state: AppState,
  clubName: string,
  competition: CupCompetitionId
): ClubCupCompetitionSummary {
  const target = clubName.trim().toUpperCase();
  const entries: ClubCupSeasonEntry[] = [];
  const legacyRows = competition === 'ucl' ? state.uclData : state.cupData;

  for (let i = 0; i < 100; i++) {
    const szn = legacyRows[i]?.[0] || `S${i + 1}`;
    const archive = state.cupTournaments?.[`${competition}_${i}`];
    const fromArchive = archive ? deriveClubCupResultFromArchive(archive, target) : null;

    if (fromArchive) {
      entries.push({
        competition,
        seasonIndex: i,
        szn,
        stage: fromArchive.stage,
        stageLabel: fromArchive.stageLabel,
        detail: fromArchive.detail,
        groupSummary: fromArchive.groupSummary,
        source: 'archive',
      });
      continue;
    }

    const row = legacyRows[i];
    if (!row) continue;
    const wClub = (row[1] || '').trim().toUpperCase();
    const rClub = (row[4] || '').trim().toUpperCase();
    if (wClub === target) {
      const sc = getCupScoreParts(row);
      entries.push({
        competition,
        seasonIndex: i,
        szn,
        stage: 'W',
        stageLabel: 'Winner',
        detail: rClub ? `Beat ${rClub} ${sc.fullScore}` : sc.fullScore,
        source: 'finals',
      });
    } else if (rClub === target) {
      const sc = getCupScoreParts(row, true);
      entries.push({
        competition,
        seasonIndex: i,
        szn,
        stage: 'F',
        stageLabel: 'Final',
        detail: wClub ? `Lost ${sc.fullScore} vs ${wClub}` : sc.fullScore,
        source: 'finals',
      });
    }
  }

  let wins = 0;
  let finals = 0;
  let semis = 0;
  let quarters = 0;
  let r16 = 0;
  let r32 = 0;
  let grouped = 0;
  let bestStage: CupStageCode | null = null;

  for (const e of entries) {
    if (e.stage === 'W') wins++;
    else if (e.stage === 'F') finals++;
    else if (e.stage === 'SF') semis++;
    else if (e.stage === 'QF') quarters++;
    else if (e.stage === 'R16') r16++;
    else if (e.stage === 'R32' || e.stage === 'PRELIM') r32++;
    else if (e.stage === 'GRP') grouped++;

    if (!bestStage || CUP_STAGE_RANK[e.stage] > CUP_STAGE_RANK[bestStage]) {
      bestStage = e.stage;
    }
  }

  return {
    competition,
    appearances: entries.length,
    wins,
    finals,
    semis,
    quarters,
    r16,
    r32,
    grouped,
    bestStage,
    bestStageLabel: bestStage ? CUP_STAGE_LABELS[bestStage] : '---',
    entries,
  };
}

export function computeClubHistory(state: AppState, clubName: string): ClubHistoryResult {
  const target = clubName.trim().toUpperCase();
  let uWins = 0,
    u2nd = 0,
    pWins = 0,
    p2nd = 0,
    cWins = 0,
    c2nd = 0,
    chWins = 0;
  const uWinSzns: string[] = [];
  const pWinSzns: string[] = [];
  const cWinSzns: string[] = [];
  const chWinSzns: string[] = [];
  const trophies: ClubTrophyItem[] = [];

  let rels = 0;
  let promotions = 0;

  let bestPrem = Infinity;
  let bestPremSzn = '';
  let worstPrem = -Infinity;
  let worstPremSzn = '';
  let worstPremOf = 0;
  let bestChamp = Infinity;
  let bestChampSzn = '';
  let bestChampOf = 0;

  let highPts = -Infinity;
  let highPtsSzn = '';
  let lowPts = Infinity;
  let lowPtsSzn = '';
  let totalMP = 0;
  let totalW = 0;
  let totalD = 0;
  let totalL = 0;
  let totalGd = 0;
  let hasGdData = false;
  let fullTableCount = 0;
  let premSeasons = 0;
  let premPosSum = 0;
  let champSeasons = 0;
  let champPosSum = 0;
  const timeline: ClubTimelineEvent[] = [];

  const parseNum = (str: string | undefined) =>
    parseInt(String(str ?? '').replace('+', '').trim(), 10) || 0;

  const matches = (val: string | undefined) =>
    (val ?? '').trim().toUpperCase() === target;

  const checkRecord = (
    szn: string,
    premPos: number,
    mp: string | number,
    w: string | number,
    d: string | number,
    l: string | number,
    pts: string | number,
    gd?: string,
    premTeamCount?: number
  ) => {
    totalMP += typeof mp === 'number' ? mp : parseNum(mp);
    totalW += typeof w === 'number' ? w : parseNum(w);
    totalD += typeof d === 'number' ? d : parseNum(d);
    totalL += typeof l === 'number' ? l : parseNum(l);
    if (gd !== undefined && gd.trim() !== '') {
      const parsedGd = parseStatNumber(gd);
      if (parsedGd !== null) {
        totalGd += parsedGd;
        hasGdData = true;
      }
    }
    const p = typeof pts === 'number' ? pts : parseNum(pts);
    if (p > highPts && p > 0) {
      highPts = p;
      highPtsSzn = szn;
    }
    if (p < lowPts && p > 0) {
      lowPts = p;
      lowPtsSzn = szn;
    }
    if (premPos > 0) {
      premSeasons++;
      premPosSum += premPos;
      if (premPos < bestPrem) {
        bestPrem = premPos;
        bestPremSzn = szn;
      }
      if (premPos > worstPrem) {
        worstPrem = premPos;
        worstPremSzn = szn;
        worstPremOf = premTeamCount || 20;
      }
    }
  };

  for (let i = 0; i < 100; i++) {
    const prem = state.premierData[i];
    const rel = state.relegationData[i];
    const champ = state.championshipData[i];
    const szn = prem?.[0] || champ?.[0] || `S${i + 1}`;

    const premFull = state.fullTables?.[`premier_${i}`];
    const premFullRow = premFull?.rows?.find((r) => matches(r.club));
    const champFull = state.fullTables?.[`championship_${i}`];
    const champFullRow = champFull?.rows?.find((r) => matches(r.club));

    // --- TIER 1: GALACTIC REPUBLIC PREM & RELEGATION ---
    const premInLegacy1st = Boolean(prem && matches(prem[1]));
    const premInLegacy2nd = Boolean(prem && matches(prem[8]));
    const premInLegacy3rd = Boolean(prem && matches(prem[15]));
    const relInLegacy = Boolean(
      rel && (matches(rel[1]) || matches(rel[8]) || matches(rel[15]))
    );

    if (premFull && premFullRow) {
      fullTableCount++;
      const totalTeams = premFull.rows.length;
      const pos = premFullRow.pos;
      const isRelZone = totalTeams >= 6 && pos > totalTeams - 3;

      if (premInLegacy1st || pos === 1) {
        pWins++;
        pWinSzns.push(szn);
        trophies.push({
          id: `elite-${i}`,
          seasonIndex: i,
          szn,
          competitionId: 'elite',
          competitionName: 'FIA Formula One World Championship',
          shortName: 'F1 WORLD',
          tier: 'major',
          detail: `${premFullRow.pts} PTS · ${premFullRow.w}W-${premFullRow.d}D-${premFullRow.l}L`,
          points: `${premFullRow.pts} PTS`,
        });
      }
      if (premInLegacy2nd || pos === 2) {
        p2nd++;
      }
      if (relInLegacy || isRelZone) {
        rels++;
      }

      checkRecord(
        szn,
        pos,
        premFullRow.mp,
        premFullRow.w,
        premFullRow.d,
        premFullRow.l,
        premFullRow.pts,
        premFullRow.gd,
        totalTeams
      );

      const posLabel = formatOrdinal(pos);
      const resultLabel =
        pos === 1
          ? `Champion (1st / ${totalTeams})`
          : pos === 2
          ? `Runner-Up (2nd / ${totalTeams})`
          : isRelZone || relInLegacy
          ? `Drop Zone (${posLabel} / ${totalTeams})`
          : `${posLabel} / ${totalTeams}`;

      timeline.push({
        seasonIndex: i,
        szn,
        competition: 'FIA Formula One World Championship',
        result: resultLabel,
        detail: `${premFullRow.w}W-${premFullRow.d}D-${premFullRow.l}L · GD ${premFullRow.gd || '0'} · ${premFullRow.pts} pts`,
        isTrophy: pos === 1,
      });
    } else {
      if (prem) {
        if (premInLegacy1st) {
          pWins++;
          pWinSzns.push(szn);
          const ptsLabel = prem[7] ? `${prem[7]} PTS` : '';
          const recLabel =
            prem[3] || prem[4] || prem[5]
              ? `${prem[3] || 0}W-${prem[4] || 0}D-${prem[5] || 0}L`
              : '';
          trophies.push({
            id: `elite-${i}`,
            seasonIndex: i,
            szn,
            competitionId: 'elite',
            competitionName: 'FIA Formula One World Championship',
            shortName: 'F1 WORLD',
            tier: 'major',
            detail: [ptsLabel, recLabel].filter(Boolean).join(' · ') || 'World Champion',
            points: ptsLabel || undefined,
          });
          checkRecord(szn, 1, prem[2], prem[3], prem[4], prem[5], prem[7], prem[6], 20);
          timeline.push({
            seasonIndex: i,
            szn,
            competition: 'FIA Formula One World Championship',
            result: 'Champion (1st)',
            detail: `${prem[3] || 0}W-${prem[4] || 0}D-${prem[5] || 0}L · ${prem[7] || 0} pts`,
            isTrophy: true,
          });
        }
        if (premInLegacy2nd) {
          p2nd++;
          checkRecord(szn, 2, prem[9], prem[10], prem[11], prem[12], prem[14], prem[13], 20);
          timeline.push({
            seasonIndex: i,
            szn,
            competition: 'FIA Formula One World Championship',
            result: 'Runner-Up (2nd)',
            detail: `${prem[10] || 0}W-${prem[11] || 0}D-${prem[12] || 0}L · ${prem[14] || 0} pts`,
            isTrophy: false,
          });
        }
        if (premInLegacy3rd) {
          checkRecord(szn, 3, prem[16], prem[17], prem[18], prem[19], prem[21], prem[20], 20);
          timeline.push({
            seasonIndex: i,
            szn,
            competition: 'FIA Formula One World Championship',
            result: '3rd Place',
            detail: `${prem[17] || 0}W-${prem[18] || 0}D-${prem[19] || 0}L · ${prem[21] || 0} pts`,
            isTrophy: false,
          });
        }
      }

      if (rel) {
        [
          { m: matches(rel[1]), label: 'Drop Zone (3rd Bottom)', idx: 1 },
          { m: matches(rel[8]), label: 'Drop Zone (2nd Bottom)', idx: 8 },
          { m: matches(rel[15]), label: 'Drop Zone (Last)', idx: 15 },
        ].forEach((slot) => {
          if (!slot.m) return;
          rels++;
          checkRecord(
            szn,
            -1,
            rel[slot.idx + 1],
            rel[slot.idx + 2],
            rel[slot.idx + 3],
            rel[slot.idx + 4],
            rel[slot.idx + 6],
            rel[slot.idx + 5]
          );
          timeline.push({
            seasonIndex: i,
            szn,
            competition: 'FIA Formula One Drop Zone',
            result: slot.label,
            detail: `${rel[slot.idx + 6] || 0} pts`,
            isTrophy: false,
          });
        });
      }
    }

    // --- TIER 2: GALACTIC REPUBLIC CHAMPIONSHIP (PROMOTIONS TO GALACTIC REPUBLIC PREM) ---
    if (champFull && champFullRow) {
      fullTableCount++;
      const totalTeams = champFull.rows.length;
      const pos = champFullRow.pos;
      const isPromoted = pos <= 3;

      champSeasons++;
      champPosSum += pos;
      if (pos < bestChamp) {
        bestChamp = pos;
        bestChampSzn = szn;
        bestChampOf = totalTeams;
      }

      if ((champ && matches(champ[1])) || pos === 1) {
        chWins++;
        chWinSzns.push(szn);
        trophies.push({
          id: `gellhorn-${i}`,
          seasonIndex: i,
          szn,
          competitionId: 'gellhorn',
          competitionName: 'FIA Formula Two Championship',
          shortName: 'F2 CHAMP',
          tier: 'minor',
          detail: `${champFullRow.pts} PTS · ${champFullRow.w}W-${champFullRow.d}D-${champFullRow.l}L`,
          points: `${champFullRow.pts} PTS`,
        });
      }
      if (isPromoted) {
        promotions++;
      }

      checkRecord(
        szn,
        -1,
        champFullRow.mp,
        champFullRow.w,
        champFullRow.d,
        champFullRow.l,
        champFullRow.pts,
        champFullRow.gd
      );

      const posLabel = formatOrdinal(pos);
      const resultLabel =
        pos === 1
          ? `Champion · Promoted (1st / ${totalTeams})`
          : isPromoted
          ? `Promoted (${posLabel} / ${totalTeams})`
          : `${posLabel} / ${totalTeams}`;

      timeline.push({
        seasonIndex: i,
        szn,
        competition: 'FIA Formula Two Championship',
        result: resultLabel,
        detail: `${champFullRow.w}W-${champFullRow.d}D-${champFullRow.l}L · GD ${champFullRow.gd || '0'} · ${champFullRow.pts} pts`,
        isTrophy: pos === 1,
      });
    } else if (champ) {
      [
        { m: matches(champ[1]), pos: 1, label: 'Champion · Promoted (1st)', idx: 1 },
        { m: matches(champ[8]), pos: 2, label: 'Promoted (2nd)', idx: 8 },
        { m: matches(champ[15]), pos: 3, label: 'Promoted (3rd)', idx: 15 },
      ].forEach((slot) => {
        if (!slot.m) return;
        if (slot.pos === 1) {
          chWins++;
          chWinSzns.push(szn);
          const ptsLabel = champ[slot.idx + 6] ? `${champ[slot.idx + 6]} PTS` : '';
          const recLabel =
            champ[slot.idx + 2] || champ[slot.idx + 3] || champ[slot.idx + 4]
              ? `${champ[slot.idx + 2] || 0}W-${champ[slot.idx + 3] || 0}D-${champ[slot.idx + 4] || 0}L`
              : '';
          trophies.push({
            id: `gellhorn-${i}`,
            seasonIndex: i,
            szn,
            competitionId: 'gellhorn',
            competitionName: 'FIA Formula Two Championship',
            shortName: 'F2 CHAMP',
            tier: 'minor',
            detail: [ptsLabel, recLabel].filter(Boolean).join(' · ') || 'F2 Champion',
            points: ptsLabel || undefined,
          });
        }
        promotions++;
        champSeasons++;
        champPosSum += slot.pos;
        if (slot.pos < bestChamp) {
          bestChamp = slot.pos;
          bestChampSzn = szn;
          bestChampOf = 0;
        }
        checkRecord(
          szn,
          -1,
          champ[slot.idx + 1],
          champ[slot.idx + 2],
          champ[slot.idx + 3],
          champ[slot.idx + 4],
          champ[slot.idx + 6],
          champ[slot.idx + 5]
        );
        timeline.push({
          seasonIndex: i,
          szn,
          competition: 'FIA Formula Two Championship',
          result: slot.label,
          detail: `${champ[slot.idx + 6] || 0} pts`,
          isTrophy: slot.pos === 1,
        });
      });
    }

    // --- LEONIDA STATE HEIST (ACTIVE FROM S1) ---
    const u = state.uclData[i];
    let heistLoggedInTimeline = false;
    if (u) {
      if (matches(u[1])) {
        uWins++;
        uWinSzns.push(szn);
        heistLoggedInTimeline = true;
        const sc = getCupScoreParts(u);
        const opp = (u[4] || '').trim().toUpperCase();
        trophies.push({
          id: `heist-${i}`,
          seasonIndex: i,
          szn,
          competitionId: 'heist',
          competitionName: "FIA World Drivers' Championship Trophy",
          shortName: 'WDC',
          tier: 'major',
          detail: opp ? `${sc.fullScore} vs ${opp}` : sc.fullScore,
          opponent: opp || undefined,
          score: sc.fullScore,
        });
        timeline.push({
          seasonIndex: i,
          szn,
          competition: "FIA World Drivers' Championship Trophy",
          result: 'Champion',
          detail: `${sc.fullScore} vs ${u[4] || 'TBD'}`,
          isTrophy: true,
        });
      }
      if (matches(u[4])) {
        u2nd++;
        heistLoggedInTimeline = true;
        timeline.push({
          seasonIndex: i,
          szn,
          competition: "FIA World Drivers' Championship Trophy",
          result: 'Runner-Up',
          detail: `${getCupScoreParts(u, true).fullScore} vs ${u[1] || 'TBD'}`,
          isTrophy: false,
        });
      }
    }
    if (!heistLoggedInTimeline) {
      const uArchive = state.cupTournaments?.[`ucl_${i}`];
      const uRun = uArchive ? deriveClubCupResultFromArchive(uArchive, target) : null;
      if (uRun) {
        timeline.push({
          seasonIndex: i,
          szn,
          competition: "FIA World Drivers' Championship Trophy",
          result: uRun.stageLabel,
          detail: uRun.detail,
          isTrophy: uRun.stage === 'W',
        });
      }
    }

    // --- THE 24 HOURS OF LE MANS ---
    const cup = state.cupData[i];
    let sprunkLoggedInTimeline = false;
    if (cup) {
      if (matches(cup[1])) {
        cWins++;
        cWinSzns.push(szn);
        sprunkLoggedInTimeline = true;
        const sc = getCupScoreParts(cup);
        const opp = (cup[4] || '').trim().toUpperCase();
        trophies.push({
          id: `sprunk-${i}`,
          seasonIndex: i,
          szn,
          competitionId: 'sprunk',
          competitionName: 'The 24 Hours of Le Mans',
          shortName: 'LE MANS',
          tier: 'major',
          detail: opp ? `${sc.fullScore} vs ${opp}` : sc.fullScore,
          opponent: opp || undefined,
          score: sc.fullScore,
        });
        timeline.push({
          seasonIndex: i,
          szn,
          competition: 'The 24 Hours of Le Mans',
          result: 'Winner',
          detail: `${sc.fullScore} vs ${cup[4] || 'TBD'}`,
          isTrophy: true,
        });
      }
      if (matches(cup[4])) {
        c2nd++;
        sprunkLoggedInTimeline = true;
        timeline.push({
          seasonIndex: i,
          szn,
          competition: 'The 24 Hours of Le Mans',
          result: 'Runner-Up',
          detail: `${getCupScoreParts(cup, true).fullScore} vs ${cup[1] || 'TBD'}`,
          isTrophy: false,
        });
      }
    }
    if (!sprunkLoggedInTimeline) {
      const cArchive = state.cupTournaments?.[`cup_${i}`];
      const cRun = cArchive ? deriveClubCupResultFromArchive(cArchive, target) : null;
      if (cRun) {
        timeline.push({
          seasonIndex: i,
          szn,
          competition: 'The 24 Hours of Le Mans',
          result: cRun.stageLabel,
          detail: cRun.detail,
          isTrophy: cRun.stage === 'W',
        });
      }
    }

  }

  const heistCampaigns = computeClubCupHistory(state, clubName, 'ucl');
  const sprunkCampaigns = computeClubCupHistory(state, clubName, 'cup');

  const ovr =
    uWins * 6 +
    pWins * 5 +
    cWins * 3 +
    chWins * 1 +
    u2nd * 2 +
    p2nd * 1 +
    c2nd * 0.5;
  const totalTrophies = uWins + pWins + cWins + chWins;

  return {
    ovr,
    totalTrophies,
    uWins,
    u2nd,
    pWins,
    p2nd,
    cWins,
    c2nd,
    chWins,
    runnerUpsTotal: u2nd + p2nd + c2nd,
    uWinSzns,
    pWinSzns,
    cWinSzns,
    chWinSzns,
    rels,
    promotions,
    bestPrem,
    bestPremSzn,
    highPts,
    highPtsSzn,
    lowPts,
    lowPtsSzn,
    totalMP,
    totalW,
    totalD,
    totalL,
    fullTableCount,
    premSeasons,
    champSeasons,
    avgPremPos: premSeasons > 0 ? Math.round((premPosSum / premSeasons) * 10) / 10 : null,
    avgChampPos: champSeasons > 0 ? Math.round((champPosSum / champSeasons) * 10) / 10 : null,
    worstPrem,
    worstPremSzn,
    worstPremOf,
    bestChamp,
    bestChampSzn,
    bestChampOf,
    totalGd,
    hasGdData,
    timeline,
    trophies,
    heistCampaigns,
    sprunkCampaigns,
  };
}

export type RaceSnapshot = Record<RaceMetric, number>;

export interface RaceTimelineResult {
  maxRaceSzn: number;
  clubs: string[];
  data: Record<string, RaceSnapshot[]>;
}

export function computeRaceTimeline(state: AppState): RaceTimelineResult {
  let maxRaceSzn = 0;
  for (let i = 0; i < 100; i++) {
    if (
      state.premierData[i]?.[1]?.trim() ||
      state.championshipData[i]?.[1]?.trim() ||
      state.relegationData[i]?.[1]?.trim() ||
      state.cupData[i]?.[1]?.trim() ||
      state.uclData[i]?.[1]?.trim()
    ) {
      maxRaceSzn = i;
    }
  }

  const clubSet = new Set<string>(state.clubsData.map((c) => c.trim().toUpperCase()));
  const clean = (str: string | undefined) => (str ? str.trim().toUpperCase() : '');

  for (let i = 0; i <= maxRaceSzn; i++) {
    [
      state.premierData[i]?.[1],
      state.premierData[i]?.[8],
      state.championshipData[i]?.[1],
      state.championshipData[i]?.[8],
      state.championshipData[i]?.[15],
      state.cupData[i]?.[1],
      state.cupData[i]?.[4],
      state.relegationData[i]?.[1],
      state.relegationData[i]?.[8],
      state.relegationData[i]?.[15],
      state.uclData[i]?.[1],
      state.uclData[i]?.[4],
    ].forEach((name) => {
      const c = cleanClubName(name, true);
      if (c) clubSet.add(c);
    });
  }

  const clubs = Array.from(clubSet);
  const data: Record<string, RaceSnapshot[]> = {};
  const running: Record<string, RaceSnapshot> = {};

  clubs.forEach((club) => {
    data[club] = [];
    running[club] = {
      coefficient: 0,
      total_trophies: 0,
      ucl_wins: 0,
      premier_wins: 0,
      cup_wins: 0,
      promotions: 0,
      relegations: 0,
      runner_ups: 0,
    };
  });

  for (let i = 0; i <= maxRaceSzn; i++) {
    const uRow = state.uclData[i];
    if (uRow) {
      const u1 = clean(uRow[1]);
      const u2 = clean(uRow[4]);
      if (u1 && running[u1]) {
        running[u1].ucl_wins++;
        running[u1].total_trophies++;
        running[u1].coefficient += 6;
      }
      if (u2 && running[u2]) {
        running[u2].runner_ups++;
        running[u2].coefficient += 2;
      }
    }

    const pRow = state.premierData[i];
    if (pRow) {
      const p1 = clean(pRow[1]);
      const p2 = clean(pRow[8]);
      if (p1 && running[p1]) {
        running[p1].premier_wins++;
        running[p1].total_trophies++;
        running[p1].coefficient += 5;
      }
      if (p2 && running[p2]) {
        running[p2].runner_ups++;
        running[p2].coefficient += 1;
      }
    }

    const cRow = state.championshipData[i];
    if (cRow) {
      const c1 = clean(cRow[1]);
      const c2 = clean(cRow[8]);
      const c3 = clean(cRow[15]);
      if (c1 && running[c1]) {
        running[c1].total_trophies++;
        running[c1].coefficient += 1;
        running[c1].promotions++;
      }
      if (c2 && running[c2]) running[c2].promotions++;
      if (c3 && running[c3]) running[c3].promotions++;
    }

    const cpRow = state.cupData[i];
    if (cpRow) {
      const cp1 = clean(cpRow[1]);
      const cp2 = clean(cpRow[4]);
      if (cp1 && running[cp1]) {
        running[cp1].cup_wins++;
        running[cp1].total_trophies++;
        running[cp1].coefficient += 3;
      }
      if (cp2 && running[cp2]) {
        running[cp2].runner_ups++;
        running[cp2].coefficient += 0.5;
      }
    }

    const rRow = state.relegationData[i];
    if (rRow) {
      [clean(rRow[1]), clean(rRow[8]), clean(rRow[15])].forEach((team) => {
        if (team && running[team]) running[team].relegations++;
      });
    }

    clubs.forEach((club) => {
      data[club].push({ ...running[club] });
    });
  }

  return { maxRaceSzn, clubs, data };
}

/* ==========================================================================
   ALL-TIME LEAGUE TABLES & MULTI-TIER FINISH TRAJECTORIES
   ========================================================================== */

export type AllTimeDivisionScope = 'premier' | 'championship' | 'combined';
export type AllTimeSourceMode = 'all' | 'fulltables';

export interface SeasonFinishPoint {
  seasonIndex: number;
  szn: string;
  tier: 'premier' | 'championship';
  pos: number;
  totalTeams: number;
  mp: number;
  w: number;
  d: number;
  l: number;
  gd: number | null;
  pts: number;
  isChampion: boolean;
  isPromoted: boolean;
  isRelegated: boolean;
  source: 'fulltable' | 'legacy';
}

export interface AllTimeClubRow {
  club: string;
  seasons: number;
  eliteSeasons: number;
  gellhornSeasons: number;
  mp: number;
  w: number;
  d: number;
  l: number;
  gd: number;
  hasGd: boolean;
  pts: number;
  ppg: number;
  winRate: number;
  titles: number;
  eliteTitles: number;
  gellhornTitles: number;
  bestPos: number;
  bestTier: 'premier' | 'championship';
  worstPos: number;
  finishes: SeasonFinishPoint[];
}

export interface AllTimeTablesResult {
  rows: AllTimeClubRow[];
  clubTrajectories: Record<string, SeasonFinishPoint[]>;
  minSeason: number;
  maxSeason: number;
  loggedLeagueSeasons: number;
  fullTableSeasonCount: number;
  maxEliteSize: number;
  maxGellhornSize: number;
}

export function computeAllTimeTables(
  state: AppState,
  division: AllTimeDivisionScope,
  sourceMode: AllTimeSourceMode
): AllTimeTablesResult {
  const clubTrajectories: Record<string, SeasonFinishPoint[]> = {};
  const seasonPointsByKey = new Map<string, SeasonFinishPoint>();
  let minSeason = Infinity;
  let maxSeason = -1;
  const loggedSeasonSet = new Set<number>();
  const fullTableSeasonSet = new Set<number>();
  let maxEliteSize = 10;
  let maxGellhornSize = 10;

  const parseIntSafe = (val: string | number | undefined) =>
    parseInt(String(val ?? '').replace('+', '').trim(), 10) || 0;

  const parseGdSafe = (val: string | undefined): number | null => {
    if (val === undefined || val.trim() === '') return null;
    const n = parseStatNumber(val);
    return n;
  };

  const registerFinish = (club: string, pt: SeasonFinishPoint) => {
    const dedupeKey = `${club}::${pt.tier}::${pt.seasonIndex}`;
    const existing = seasonPointsByKey.get(dedupeKey);
    if (existing && existing.source === 'fulltable') return;
    seasonPointsByKey.set(dedupeKey, pt);
    if (pt.seasonIndex < minSeason) minSeason = pt.seasonIndex;
    if (pt.seasonIndex > maxSeason) maxSeason = pt.seasonIndex;
    loggedSeasonSet.add(pt.seasonIndex);
  };

  // Pass 1: Process saved Full Tables (ground truth for each tier & season)
  for (let i = 0; i < 100; i++) {
    const premFull = state.fullTables?.[`premier_${i}`];
    if (premFull && premFull.rows.length > 0) {
      fullTableSeasonSet.add(i);
      const totalTeams = premFull.rows.length;
      if (totalTeams > maxEliteSize) maxEliteSize = totalTeams;
      premFull.rows.forEach((row) => {
        const club = cleanClubName(row.club, false);
        if (!club) return;
        const pts = row.pts || row.w * 3 + row.d;
        const mp = row.mp || row.w + row.d + row.l;
        registerFinish(club, {
          seasonIndex: i,
          szn: `S${i + 1}`,
          tier: 'premier',
          pos: row.pos,
          totalTeams,
          mp,
          w: row.w,
          d: row.d,
          l: row.l,
          gd: parseGdSafe(row.gd),
          pts,
          isChampion: row.pos === 1,
          isPromoted: false,
          isRelegated: totalTeams >= 6 && row.pos > totalTeams - 3,
          source: 'fulltable',
        });
      });
    }

    const champFull = state.fullTables?.[`championship_${i}`];
    if (champFull && champFull.rows.length > 0) {
      fullTableSeasonSet.add(i);
      const totalTeams = champFull.rows.length;
      if (totalTeams > maxGellhornSize) maxGellhornSize = totalTeams;
      champFull.rows.forEach((row) => {
        const club = cleanClubName(row.club, false);
        if (!club) return;
        const pts = row.pts || row.w * 3 + row.d;
        const mp = row.mp || row.w + row.d + row.l;
        registerFinish(club, {
          seasonIndex: i,
          szn: `S${i + 1}`,
          tier: 'championship',
          pos: row.pos,
          totalTeams,
          mp,
          w: row.w,
          d: row.d,
          l: row.l,
          gd: parseGdSafe(row.gd),
          pts,
          isChampion: row.pos === 1,
          isPromoted: row.pos <= 3,
          isRelegated: false,
          source: 'fulltable',
        });
      });
    }
  }

  // Pass 2: Merge Legacy Top 3 / Relegation / Promotion rows when sourceMode === 'all'
  if (sourceMode === 'all') {
    const legacySlots = [
      { clubIdx: 1, mpIdx: 2, wIdx: 3, dIdx: 4, lIdx: 5, gdIdx: 6, ptsIdx: 7 },
      { clubIdx: 8, mpIdx: 9, wIdx: 10, dIdx: 11, lIdx: 12, gdIdx: 13, ptsIdx: 14 },
      { clubIdx: 15, mpIdx: 16, wIdx: 17, dIdx: 18, lIdx: 19, gdIdx: 20, ptsIdx: 21 },
    ];

    for (let i = 0; i < 100; i++) {
      const hasPremFull = Boolean(state.fullTables?.[`premier_${i}`]?.rows?.length);
      const hasChampFull = Boolean(state.fullTables?.[`championship_${i}`]?.rows?.length);

      if (!hasPremFull) {
        const prem = state.premierData[i];
        if (prem) {
          legacySlots.forEach((s, slotIdx) => {
            const club = cleanClubName(prem[s.clubIdx], false);
            if (!club) return;
            const w = parseIntSafe(prem[s.wIdx]);
            const d = parseIntSafe(prem[s.dIdx]);
            const l = parseIntSafe(prem[s.lIdx]);
            const mp = parseIntSafe(prem[s.mpIdx]) || w + d + l;
            const pts = parseIntSafe(prem[s.ptsIdx]) || w * 3 + d;
            registerFinish(club, {
              seasonIndex: i,
              szn: prem[0] || `S${i + 1}`,
              tier: 'premier',
              pos: slotIdx + 1,
              totalTeams: maxEliteSize,
              mp,
              w,
              d,
              l,
              gd: parseGdSafe(prem[s.gdIdx]),
              pts,
              isChampion: slotIdx === 0,
              isPromoted: false,
              isRelegated: false,
              source: 'legacy',
            });
          });
        }

        const rel = state.relegationData[i];
        if (rel) {
          legacySlots.forEach((s, slotIdx) => {
            const club = cleanClubName(rel[s.clubIdx], false);
            if (!club) return;
            const w = parseIntSafe(rel[s.wIdx]);
            const d = parseIntSafe(rel[s.dIdx]);
            const l = parseIntSafe(rel[s.lIdx]);
            const mp = parseIntSafe(rel[s.mpIdx]) || w + d + l;
            const pts = parseIntSafe(rel[s.ptsIdx]) || w * 3 + d;
            const approxPos = Math.max(4, maxEliteSize - 2 + slotIdx);
            registerFinish(club, {
              seasonIndex: i,
              szn: rel[0] || `S${i + 1}`,
              tier: 'premier',
              pos: approxPos,
              totalTeams: maxEliteSize,
              mp,
              w,
              d,
              l,
              gd: parseGdSafe(rel[s.gdIdx]),
              pts,
              isChampion: false,
              isPromoted: false,
              isRelegated: true,
              source: 'legacy',
            });
          });
        }
      }

      if (!hasChampFull) {
        const champ = state.championshipData[i];
        if (champ) {
          legacySlots.forEach((s, slotIdx) => {
            const club = cleanClubName(champ[s.clubIdx], false);
            if (!club) return;
            const w = parseIntSafe(champ[s.wIdx]);
            const d = parseIntSafe(champ[s.dIdx]);
            const l = parseIntSafe(champ[s.lIdx]);
            const mp = parseIntSafe(champ[s.mpIdx]) || w + d + l;
            const pts = parseIntSafe(champ[s.ptsIdx]) || w * 3 + d;
            registerFinish(club, {
              seasonIndex: i,
              szn: champ[0] || `S${i + 1}`,
              tier: 'championship',
              pos: slotIdx + 1,
              totalTeams: maxGellhornSize,
              mp,
              w,
              d,
              l,
              gd: parseGdSafe(champ[s.gdIdx]),
              pts,
              isChampion: slotIdx === 0,
              isPromoted: true,
              isRelegated: false,
              source: 'legacy',
            });
          });
        }
      }
    }
  }

  // Group all finishes per club for cross-tier trajectory charts
  seasonPointsByKey.forEach((pt, key) => {
    const club = key.split('::')[0];
    if (!clubTrajectories[club]) clubTrajectories[club] = [];
    clubTrajectories[club].push(pt);
  });

  Object.values(clubTrajectories).forEach((arr) => {
    arr.sort((a, b) => a.seasonIndex - b.seasonIndex || (a.tier === 'premier' ? -1 : 1));
  });

  // Aggregate All-Time Standings Rows for the selected division scope
  const rows: AllTimeClubRow[] = [];
  Object.entries(clubTrajectories).forEach(([club, allFinishes]) => {
    const scoped =
      division === 'combined'
        ? allFinishes
        : allFinishes.filter((f) => f.tier === division);
    if (scoped.length === 0) return;

    let mp = 0;
    let w = 0;
    let d = 0;
    let l = 0;
    let gd = 0;
    let hasGd = false;
    let pts = 0;
    let eliteSeasons = 0;
    let gellhornSeasons = 0;
    let eliteTitles = 0;
    let gellhornTitles = 0;
    let bestPos = Infinity;
    let bestTier: 'premier' | 'championship' = 'championship';
    let worstPos = 0;

    scoped.forEach((f) => {
      mp += f.mp;
      w += f.w;
      d += f.d;
      l += f.l;
      pts += f.pts;
      if (f.gd !== null) {
        gd += f.gd;
        hasGd = true;
      }
      if (f.tier === 'premier') {
        eliteSeasons++;
        if (f.isChampion) eliteTitles++;
      } else {
        gellhornSeasons++;
        if (f.isChampion) gellhornTitles++;
      }

      const rankBetter =
        bestPos === Infinity ||
        (f.tier === 'premier' && bestTier === 'championship') ||
        (f.tier === bestTier && f.pos < bestPos);
      if (rankBetter) {
        bestPos = f.pos;
        bestTier = f.tier;
      }
      if (f.pos > worstPos) worstPos = f.pos;
    });

    const titles =
      division === 'premier'
        ? eliteTitles
        : division === 'championship'
        ? gellhornTitles
        : eliteTitles + gellhornTitles;

    rows.push({
      club,
      seasons: scoped.length,
      eliteSeasons,
      gellhornSeasons,
      mp,
      w,
      d,
      l,
      gd,
      hasGd,
      pts,
      ppg: mp > 0 ? pts / mp : 0,
      winRate: mp > 0 ? (w / mp) * 100 : 0,
      titles,
      eliteTitles,
      gellhornTitles,
      bestPos: bestPos === Infinity ? 0 : bestPos,
      bestTier,
      worstPos,
      finishes: scoped,
    });
  });

  rows.sort(
    (a, b) =>
      b.pts - a.pts ||
      b.gd - a.gd ||
      b.w - a.w ||
      b.titles - a.titles ||
      a.club.localeCompare(b.club)
  );

  return {
    rows,
    clubTrajectories,
    minSeason: minSeason === Infinity ? 0 : minSeason,
    maxSeason: maxSeason < 0 ? 0 : maxSeason,
    loggedLeagueSeasons: loggedSeasonSet.size,
    fullTableSeasonCount: fullTableSeasonSet.size,
    maxEliteSize,
    maxGellhornSize,
  };
}

/* ==========================================================================
   DYNASTIES, CONSECUTIVE TITLE STREAKS, MULTI-TROPHY SEASONS & ERA DOMINANCE
   ========================================================================== */

export type StreakCompetitionKey = 'elite' | 'heist' | 'sprunk' | 'majorAny';

export interface TitleStreakEntry {
  id: string;
  club: string;
  competition: StreakCompetitionKey;
  length: number;
  startSeason: number;
  endSeason: number;
  spanLabel: string;
  isActive: boolean;
}

export interface MultiTrophySeasonEntry {
  id: string;
  seasonIndex: number;
  szn: string;
  club: string;
  haulTag: 'QUADRUPLE' | 'TREBLE' | 'DOUBLE';
  majorCount: number;
  totalCount: number;
  competitions: TrophyCompetitionId[];
}

export interface EraClubStanding {
  club: string;
  netWorth: number;
  heist: number;
  elite: number;
  sprunk: number;
  gellhorn: number;
  majorTotal: number;
}

export interface EraDominanceBlock {
  eraIndex: number;
  label: string;
  startSeason: number;
  endSeason: number;
  loggedSeasons: number;
  champion: EraClubStanding | null;
  topClubs: EraClubStanding[];
}

export interface TrophyDroughtEntry {
  club: string;
  lastMajorSeasonIndex: number;
  lastMajorSzn: string;
  lastMajorCompetition: TrophyCompetitionId;
  seasonsSince: number;
  totalMajorTitles: number;
  isCurrentHolder: boolean;
}

export interface SeasonSwingEntry {
  club: string;
  fromSeasonIndex: number;
  toSeasonIndex: number;
  fromPos: number;
  toPos: number;
  delta: number;
}

export interface DynastyAnalyticsResult {
  latestSeasonIndex: number;
  totalLoggedSeasons: number;
  streakRecords: Record<StreakCompetitionKey, TitleStreakEntry | null>;
  allStreaks: TitleStreakEntry[];
  multiTrophySeasons: MultiTrophySeasonEntry[];
  eras: EraDominanceBlock[];
  droughts: TrophyDroughtEntry[];
  biggestClimbs: SeasonSwingEntry[];
  biggestDrops: SeasonSwingEntry[];
}

export function computeDynastiesAndEras(state: AppState): DynastyAnalyticsResult {
  let latestSeasonIndex = -1;
  const loggedSeasonSet = new Set<number>();

  const eliteWinners: (string | null)[] = Array(100).fill(null);
  const heistWinners: (string | null)[] = Array(100).fill(null);
  const sprunkWinners: (string | null)[] = Array(100).fill(null);
  const gellhornWinners: (string | null)[] = Array(100).fill(null);

  for (let i = 0; i < 100; i++) {
    const premFull = state.fullTables?.[`premier_${i}`];
    const prem1FromFull = premFull?.rows?.find((r) => r.pos === 1)?.club;
    const prem1 = cleanClubName(state.premierData[i]?.[1] || prem1FromFull, false);

    const champFull = state.fullTables?.[`championship_${i}`];
    const champ1FromFull = champFull?.rows?.find((r) => r.pos === 1)?.club;
    const champ1 = cleanClubName(state.championshipData[i]?.[1] || champ1FromFull, false);

    const heist1 = cleanClubName(state.uclData[i]?.[1], false);
    const sprunk1 = cleanClubName(state.cupData[i]?.[1], false);

    if (prem1) eliteWinners[i] = prem1;
    if (heist1) heistWinners[i] = heist1;
    if (sprunk1) sprunkWinners[i] = sprunk1;
    if (champ1) gellhornWinners[i] = champ1;

    const hasAny =
      Boolean(prem1 || champ1 || heist1 || sprunk1) ||
      Boolean(state.premierData[i]?.[8]?.trim()) ||
      Boolean(state.uclData[i]?.[4]?.trim()) ||
      Boolean(state.cupData[i]?.[4]?.trim()) ||
      Boolean(premFull?.rows?.length) ||
      Boolean(champFull?.rows?.length);

    if (hasAny) {
      loggedSeasonSet.add(i);
      if (i > latestSeasonIndex) latestSeasonIndex = i;
    }
  }

  // 1. Consecutive Title Streaks per competition
  const allStreaks: TitleStreakEntry[] = [];

  const extractSingleCompStreaks = (
    winners: (string | null)[],
    competition: 'elite' | 'heist' | 'sprunk'
  ) => {
    let lastCompSeason = -1;
    for (let i = 99; i >= 0; i--) {
      if (winners[i]) {
        lastCompSeason = i;
        break;
      }
    }

    let runClub: string | null = null;
    let runStart = -1;
    let runEnd = -1;
    let runLen = 0;

    const flush = () => {
      if (runClub && runLen >= 1) {
        allStreaks.push({
          id: `${competition}-${runClub}-${runStart}-${runEnd}`,
          club: runClub,
          competition,
          length: runLen,
          startSeason: runStart,
          endSeason: runEnd,
          spanLabel: runStart === runEnd ? `S${runStart + 1}` : `S${runStart + 1}–S${runEnd + 1}`,
          isActive: runEnd === lastCompSeason && lastCompSeason >= 0,
        });
      }
      runClub = null;
      runStart = -1;
      runEnd = -1;
      runLen = 0;
    };

    for (let i = 0; i < 100; i++) {
      const w = winners[i];
      if (!w) {
        flush();
        continue;
      }
      if (w === runClub && i === runEnd + 1) {
        runEnd = i;
        runLen++;
      } else {
        flush();
        runClub = w;
        runStart = i;
        runEnd = i;
        runLen = 1;
      }
    }
    flush();
  };

  extractSingleCompStreaks(eliteWinners, 'elite');
  extractSingleCompStreaks(heistWinners, 'heist');
  extractSingleCompStreaks(sprunkWinners, 'sprunk');

  // Consecutive seasons winning ANY major trophy (Heist, VC Elite, or Sprunk Cup)
  const majorClubs = new Set<string>();
  const majorBySeason: Set<string>[] = Array.from({ length: 100 }, () => new Set<string>());
  let lastMajorCompSeason = -1;
  for (let i = 0; i < 100; i++) {
    [heistWinners[i], eliteWinners[i], sprunkWinners[i]].forEach((w) => {
      if (w) {
        majorClubs.add(w);
        majorBySeason[i].add(w);
        if (i > lastMajorCompSeason) lastMajorCompSeason = i;
      }
    });
  }

  majorClubs.forEach((club) => {
    let start = -1;
    let end = -1;
    let len = 0;
    const flushMajor = () => {
      if (len >= 1) {
        allStreaks.push({
          id: `majorAny-${club}-${start}-${end}`,
          club,
          competition: 'majorAny',
          length: len,
          startSeason: start,
          endSeason: end,
          spanLabel: start === end ? `S${start + 1}` : `S${start + 1}–S${end + 1}`,
          isActive: end === lastMajorCompSeason && lastMajorCompSeason >= 0,
        });
      }
      start = -1;
      end = -1;
      len = 0;
    };

    for (let i = 0; i < 100; i++) {
      if (majorBySeason[i].has(club)) {
        if (len === 0) {
          start = i;
          end = i;
          len = 1;
        } else if (i === end + 1) {
          end = i;
          len++;
        } else {
          flushMajor();
          start = i;
          end = i;
          len = 1;
        }
      } else {
        flushMajor();
      }
    }
    flushMajor();
  });

  const pickBestStreak = (comp: StreakCompetitionKey): TitleStreakEntry | null => {
    const candidates = allStreaks
      .filter((s) => s.competition === comp)
      .sort(
        (a, b) =>
          b.length - a.length ||
          (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0) ||
          b.endSeason - a.endSeason
      );
    return candidates[0] ?? null;
  };

  const streakRecords: Record<StreakCompetitionKey, TitleStreakEntry | null> = {
    elite: pickBestStreak('elite'),
    heist: pickBestStreak('heist'),
    sprunk: pickBestStreak('sprunk'),
    majorAny: pickBestStreak('majorAny'),
  };

  const notableStreaks = allStreaks
    .filter((s) => s.length >= 2)
    .sort(
      (a, b) =>
        b.length - a.length ||
        (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0) ||
        b.endSeason - a.endSeason ||
        a.club.localeCompare(b.club)
    );

  // 2. Doubles, Trebles & Quadruples Hall of Fame
  const multiTrophySeasons: MultiTrophySeasonEntry[] = [];
  for (let i = 0; i < 100; i++) {
    const seasonHauls = new Map<string, TrophyCompetitionId[]>();
    const pushWin = (club: string | null, comp: TrophyCompetitionId) => {
      if (!club) return;
      const list = seasonHauls.get(club) || [];
      list.push(comp);
      seasonHauls.set(club, list);
    };
    pushWin(heistWinners[i], 'heist');
    pushWin(eliteWinners[i], 'elite');
    pushWin(sprunkWinners[i], 'sprunk');
    pushWin(gellhornWinners[i], 'gellhorn');

    seasonHauls.forEach((comps, club) => {
      if (comps.length < 2) return;
      const majorCount = comps.filter((c) => c !== 'gellhorn').length;
      const haulTag: 'QUADRUPLE' | 'TREBLE' | 'DOUBLE' =
        comps.length >= 4 ? 'QUADRUPLE' : comps.length === 3 ? 'TREBLE' : 'DOUBLE';
      multiTrophySeasons.push({
        id: `haul-${i}-${club}`,
        seasonIndex: i,
        szn: `S${i + 1}`,
        club,
        haulTag,
        majorCount,
        totalCount: comps.length,
        competitions: comps,
      });
    });
  }
  multiTrophySeasons.sort(
    (a, b) => b.totalCount - a.totalCount || b.majorCount - a.majorCount || b.seasonIndex - a.seasonIndex
  );

  // 3. Era / Decade Dominance (S1-S10, S11-S20, ...) using exact Net Worth payout weights
  const eras: EraDominanceBlock[] = [];
  for (let eraIndex = 0; eraIndex < 10; eraIndex++) {
    const startSeason = eraIndex * 10;
    const endSeason = startSeason + 9;
    let loggedInEra = 0;
    const eraMap = new Map<string, EraClubStanding>();

    const getEntry = (club: string): EraClubStanding => {
      let e = eraMap.get(club);
      if (!e) {
        e = { club, netWorth: 0, heist: 0, elite: 0, sprunk: 0, gellhorn: 0, majorTotal: 0 };
        eraMap.set(club, e);
      }
      return e;
    };

    for (let s = startSeason; s <= endSeason; s++) {
      if (loggedSeasonSet.has(s)) loggedInEra++;

      const h1 = heistWinners[s];
      const h2 = cleanClubName(state.uclData[s]?.[4], false);
      if (h1) {
        const e = getEntry(h1);
        e.heist++;
        e.majorTotal++;
        e.netWorth += 6;
      }
      if (h2) getEntry(h2).netWorth += 2;

      const e1 = eliteWinners[s];
      const e2 = cleanClubName(state.premierData[s]?.[8], false);
      if (e1) {
        const e = getEntry(e1);
        e.elite++;
        e.majorTotal++;
        e.netWorth += 5;
      }
      if (e2) getEntry(e2).netWorth += 1;

      const c1 = sprunkWinners[s];
      const c2 = cleanClubName(state.cupData[s]?.[4], false);
      if (c1) {
        const e = getEntry(c1);
        e.sprunk++;
        e.majorTotal++;
        e.netWorth += 3;
      }
      if (c2) getEntry(c2).netWorth += 0.5;

      const g1 = gellhornWinners[s];
      if (g1) {
        const e = getEntry(g1);
        e.gellhorn++;
        e.netWorth += 1;
      }
    }

    if (loggedInEra === 0 && eraMap.size === 0) continue;

    const sortedEra = Array.from(eraMap.values()).sort(
      (a, b) =>
        b.netWorth - a.netWorth ||
        b.majorTotal - a.majorTotal ||
        b.heist - a.heist ||
        b.elite - a.elite ||
        a.club.localeCompare(b.club)
    );

    eras.push({
      eraIndex,
      label: `S${startSeason + 1}–S${endSeason + 1}`,
      startSeason,
      endSeason,
      loggedSeasons: loggedInEra,
      champion: sortedEra[0] ?? null,
      topClubs: sortedEra.slice(0, 4),
    });
  }

  // 4. Former Major Champion Droughts
  const droughts: TrophyDroughtEntry[] = [];
  majorClubs.forEach((club) => {
    let lastIdx = -1;
    let lastComp: TrophyCompetitionId = 'elite';
    let totalMajorTitles = 0;

    for (let i = 0; i < 100; i++) {
      if (heistWinners[i] === club) {
        totalMajorTitles++;
        lastIdx = i;
        lastComp = 'heist';
      }
      if (eliteWinners[i] === club) {
        totalMajorTitles++;
        if (i >= lastIdx) {
          lastIdx = i;
          if (heistWinners[i] !== club) lastComp = 'elite';
        }
      }
      if (sprunkWinners[i] === club) {
        totalMajorTitles++;
        if (i >= lastIdx) {
          lastIdx = i;
          if (heistWinners[i] !== club && eliteWinners[i] !== club) lastComp = 'sprunk';
        }
      }
    }

    if (lastIdx >= 0 && lastMajorCompSeason >= 0) {
      const seasonsSince = Math.max(0, lastMajorCompSeason - lastIdx);
      droughts.push({
        club,
        lastMajorSeasonIndex: lastIdx,
        lastMajorSzn: `S${lastIdx + 1}`,
        lastMajorCompetition: lastComp,
        seasonsSince,
        totalMajorTitles,
        isCurrentHolder: seasonsSince === 0,
      });
    }
  });

  droughts.sort(
    (a, b) =>
      b.seasonsSince - a.seasonsSince ||
      b.totalMajorTitles - a.totalMajorTitles ||
      a.club.localeCompare(b.club)
  );

  // 5. Biggest Single-Season Elite Swings (consecutive Full Tables)
  const swings: SeasonSwingEntry[] = [];
  for (let i = 0; i < 99; i++) {
    const tA = state.fullTables?.[`premier_${i}`];
    const tB = state.fullTables?.[`premier_${i + 1}`];
    if (!tA?.rows?.length || !tB?.rows?.length) continue;

    const mapA = new Map<string, number>();
    tA.rows.forEach((r) => {
      const c = cleanClubName(r.club, false);
      if (c) mapA.set(c, r.pos);
    });

    tB.rows.forEach((r) => {
      const c = cleanClubName(r.club, false);
      if (!c) return;
      const prevPos = mapA.get(c);
      if (prevPos !== undefined && prevPos !== r.pos) {
        swings.push({
          club: c,
          fromSeasonIndex: i,
          toSeasonIndex: i + 1,
          fromPos: prevPos,
          toPos: r.pos,
          delta: prevPos - r.pos, // positive = climb, negative = drop
        });
      }
    });
  }

  const biggestClimbs = swings
    .filter((s) => s.delta > 0)
    .sort((a, b) => b.delta - a.delta || a.toPos - b.toPos)
    .slice(0, 5);

  const biggestDrops = swings
    .filter((s) => s.delta < 0)
    .sort((a, b) => a.delta - b.delta || b.toPos - a.toPos)
    .slice(0, 5);

  return {
    latestSeasonIndex,
    totalLoggedSeasons: loggedSeasonSet.size,
    streakRecords,
    allStreaks: notableStreaks,
    multiTrophySeasons,
    eras,
    droughts,
    biggestClimbs,
    biggestDrops,
  };
}


