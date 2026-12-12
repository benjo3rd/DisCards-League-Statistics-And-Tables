import type { AppState, CoefficientEntry, CupCompetitionId, CupDecisionType, CupRoundCode } from '../types';
import {
  cleanClubName,
  computeAllTimeTables,
  computeClubHistory,
  computeCoefficientRankings,
  type AllTimeClubRow,
  type AllTimeDivisionScope,
  type ClubHistoryResult,
  type SeasonFinishPoint,
} from './analytics';
import { getClubMeta } from './clubIdentity';
import { getCupScoreParts } from './matchScore';

// ---------------------------------------------------------------------------
// Color Contrast Guard (keeps two-club H2H visuals unmistakably distinct)
// ---------------------------------------------------------------------------

function hexToRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

function colorDistance(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  if (!a || !b) return 255;
  const rMean = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db
  );
}

const CONTRAST_FALLBACKS = ['#38bdf8', '#5ef2b3', '#fbbf24', '#ff6b8b', '#c084fc'];

export function ensureDistinctColors(
  primaryA: string,
  primaryB: string,
  secondaryB?: string
): { colorA: string; colorB: string } {
  const safeA = primaryA || '#f0abfc';
  const safeB = primaryB || '#38bdf8';
  if (colorDistance(safeA, safeB) >= 135) {
    return { colorA: safeA, colorB: safeB };
  }
  if (secondaryB && colorDistance(safeA, secondaryB) >= 135) {
    return { colorA: safeA, colorB: secondaryB };
  }
  let best = CONTRAST_FALLBACKS[0];
  let bestDist = -1;
  for (const candidate of CONTRAST_FALLBACKS) {
    const d = colorDistance(safeA, candidate);
    if (d > bestDist) {
      bestDist = d;
      best = candidate;
    }
  }
  return { colorA: safeA, colorB: best };
}

// ---------------------------------------------------------------------------
// 1. Dominance Scatter (PPG vs GD/Match, Bubble Size = Major Trophies)
// ---------------------------------------------------------------------------

export interface DominanceScatterPoint {
  club: string;
  seasons: number;
  mp: number;
  w: number;
  d: number;
  l: number;
  pts: number;
  ppg: number;
  gd: number;
  gdPerMatch: number;
  winRate: number;
  majorTrophies: number;
  totalTrophies: number;
  eliteTitles: number;
  gellhornTitles: number;
  netWorth: number;
  color: string;
}

export interface DominanceScatterResult {
  points: DominanceScatterPoint[];
  avgPpg: number;
  avgGdPerMatch: number;
  maxTrophies: number;
  totalEligibleBeforeFilter: number;
}

export function computeDominanceScatter(
  state: AppState,
  division: AllTimeDivisionScope,
  minSeasons = 1
): DominanceScatterResult {
  const table = computeAllTimeTables(state, division, 'all');
  const coefs = computeCoefficientRankings(state);
  const coefMap = new Map<string, CoefficientEntry>();
  for (const c of coefs) {
    coefMap.set(c.name.toUpperCase(), c);
  }

  const eligible = table.rows.filter((r) => r.mp > 0 && r.hasGd);
  const filtered = eligible.filter((r) => r.seasons >= minSeasons);

  const points: DominanceScatterPoint[] = filtered.map((r) => {
    const key = r.club.toUpperCase();
    const coef = coefMap.get(key);
    const meta = getClubMeta(r.club, state.clubMeta);
    const majorTrophies = coef ? coef.majorTotal : r.eliteTitles;
    const totalTrophies = coef ? coef.majorTotal + coef.champ : r.titles;
    return {
      club: r.club,
      seasons: r.seasons,
      mp: r.mp,
      w: r.w,
      d: r.d,
      l: r.l,
      pts: r.pts,
      ppg: r.ppg,
      gd: r.gd,
      gdPerMatch: r.mp > 0 ? r.gd / r.mp : 0,
      winRate: r.winRate,
      majorTrophies,
      totalTrophies,
      eliteTitles: r.eliteTitles,
      gellhornTitles: r.gellhornTitles,
      netWorth: coef?.coefficient ?? 0,
      color: meta.primaryColor,
    };
  });

  const avgPpg =
    points.length > 0
      ? points.reduce((sum, p) => sum + p.ppg, 0) / points.length
      : 1.5;
  const avgGdPerMatch =
    points.length > 0
      ? points.reduce((sum, p) => sum + p.gdPerMatch, 0) / points.length
      : 0;
  const maxTrophies = Math.max(1, ...points.map((p) => p.majorTrophies));

  return {
    points,
    avgPpg,
    avgGdPerMatch,
    maxTrophies,
    totalEligibleBeforeFilter: eligible.length,
  };
}

// ---------------------------------------------------------------------------
// 2. Season Finish Heatmap (Club × Season Rank Grid)
// ---------------------------------------------------------------------------

export type HeatmapSortKey = 'pts' | 'titles' | 'recent' | 'seasons' | 'alpha';

export interface HeatmapClubRow {
  club: string;
  totalPts: number;
  eliteTitles: number;
  totalTitles: number;
  eliteSeasons: number;
  gellhornSeasons: number;
  seasons: number;
  recentScore: number;
  color: string;
  cells: Record<number, SeasonFinishPoint | undefined>;
}

export interface FinishHeatmapResult {
  rows: HeatmapClubRow[];
  seasons: number[];
  maxEliteSize: number;
  maxGellhornSize: number;
}

export function computeFinishHeatmap(
  state: AppState,
  sortBy: HeatmapSortKey
): FinishHeatmapResult {
  const combined = computeAllTimeTables(state, 'combined', 'all');
  const coefs = computeCoefficientRankings(state);
  const coefMap = new Map<string, CoefficientEntry>();
  for (const c of coefs) {
    coefMap.set(c.name.toUpperCase(), c);
  }

  if (combined.maxSeason < 0 || !Number.isFinite(combined.minSeason)) {
    return {
      rows: [],
      seasons: [],
      maxEliteSize: combined.maxEliteSize,
      maxGellhornSize: combined.maxGellhornSize,
    };
  }

  const seasons: number[] = [];
  for (let s = combined.minSeason; s <= combined.maxSeason; s++) {
    seasons.push(s);
  }

  const rows: HeatmapClubRow[] = combined.rows.map((r) => {
    const cells: Record<number, SeasonFinishPoint | undefined> = {};
    for (const f of r.finishes) {
      cells[f.seasonIndex] = f;
    }

    // Recent form score across latest 3 logged finishes (lower = stronger)
    const latest = [...r.finishes]
      .sort((a, b) => b.seasonIndex - a.seasonIndex)
      .slice(0, 3);
    const recentScore =
      latest.length > 0
        ? latest.reduce(
            (acc, f) => acc + (f.tier === 'premier' ? f.pos : combined.maxEliteSize + f.pos),
            0
          ) / latest.length
        : 999;

    const coef = coefMap.get(r.club.toUpperCase());
    const meta = getClubMeta(r.club, state.clubMeta);

    return {
      club: r.club,
      totalPts: r.pts,
      eliteTitles: r.eliteTitles,
      totalTitles: coef ? coef.majorTotal + coef.champ : r.titles,
      eliteSeasons: r.eliteSeasons,
      gellhornSeasons: r.gellhornSeasons,
      seasons: r.seasons,
      recentScore,
      color: meta.primaryColor,
      cells,
    };
  });

  rows.sort((a, b) => {
    if (sortBy === 'titles') {
      if (b.totalTitles !== a.totalTitles) return b.totalTitles - a.totalTitles;
      if (b.eliteTitles !== a.eliteTitles) return b.eliteTitles - a.eliteTitles;
      return b.totalPts - a.totalPts;
    }
    if (sortBy === 'recent') {
      if (a.recentScore !== b.recentScore) return a.recentScore - b.recentScore;
      return b.totalPts - a.totalPts;
    }
    if (sortBy === 'seasons') {
      if (b.eliteSeasons !== a.eliteSeasons) return b.eliteSeasons - a.eliteSeasons;
      if (b.seasons !== a.seasons) return b.seasons - a.seasons;
      return b.totalPts - a.totalPts;
    }
    if (sortBy === 'alpha') {
      return a.club.localeCompare(b.club);
    }
    // default 'pts'
    if (b.totalPts !== a.totalPts) return b.totalPts - a.totalPts;
    if (b.eliteSeasons !== a.eliteSeasons) return b.eliteSeasons - a.eliteSeasons;
    return a.club.localeCompare(b.club);
  });

  return {
    rows,
    seasons,
    maxEliteSize: combined.maxEliteSize,
    maxGellhornSize: combined.maxGellhornSize,
  };
}

// ---------------------------------------------------------------------------
// 3. Cup vs. League DNA Quadrant
// ---------------------------------------------------------------------------

export type ClubDnaArchetype =
  | 'Dual-Threat Dynasty'
  | 'Cup Specialist'
  | 'League Grinder'
  | 'Rising Challenger';

export interface CupLeagueDnaPoint {
  club: string;
  leagueIndex: number; // 0-100
  cupIndex: number; // 0-100
  leagueRaw: number;
  cupRaw: number;
  archetype: ClubDnaArchetype;
  elitePpg: number | null;
  combinedPpg: number;
  eliteSeasons: number;
  eliteTitles: number;
  heistWins: number;
  sprunkWins: number;
  cupFinals: number;
  cupSemis: number;
  cupAppearances: number;
  totalMajorTrophies: number;
  color: string;
}

export interface CupLeagueDnaResult {
  points: CupLeagueDnaPoint[];
  midLeague: number;
  midCup: number;
}

export function computeCupVsLeagueDna(state: AppState): CupLeagueDnaResult {
  const eliteTable = computeAllTimeTables(state, 'premier', 'all');
  const combinedTable = computeAllTimeTables(state, 'combined', 'all');
  const coefs = computeCoefficientRankings(state);

  const eliteMap = new Map<string, AllTimeClubRow>();
  for (const r of eliteTable.rows) eliteMap.set(r.club.toUpperCase(), r);

  const combinedMap = new Map<string, AllTimeClubRow>();
  for (const r of combinedTable.rows) combinedMap.set(r.club.toUpperCase(), r);

  const clubSet = new Set<string>();
  for (const r of combinedTable.rows) clubSet.add(r.club);
  for (const c of coefs) clubSet.add(c.name);

  interface RawDna {
    club: string;
    leagueRaw: number;
    cupRaw: number;
    elitePpg: number | null;
    combinedPpg: number;
    eliteSeasons: number;
    eliteTitles: number;
    heistWins: number;
    sprunkWins: number;
    cupFinals: number;
    cupSemis: number;
    cupAppearances: number;
    totalMajorTrophies: number;
    color: string;
  }

  const rawList: RawDna[] = [];

  for (const club of clubSet) {
    const key = club.toUpperCase();
    const eliteRow = eliteMap.get(key);
    const combRow = combinedMap.get(key);
    const history = computeClubHistory(state, club);

    const eliteSeasons = eliteRow?.eliteSeasons ?? history.premSeasons;
    const elitePpg = eliteRow && eliteRow.mp > 0 ? eliteRow.ppg : null;
    const combinedPpg = combRow && combRow.mp > 0 ? combRow.ppg : 0;

    const top3Elite = (eliteRow?.finishes ?? []).filter((f) => f.pos <= 3).length;
    const hasLeagueActivity = (combRow?.seasons ?? 0) > 0 || eliteSeasons > 0;
    const cupAppearances =
      history.heistCampaigns.appearances + history.sprunkCampaigns.appearances;
    const hasCupActivity =
      cupAppearances > 0 ||
      history.uWins > 0 ||
      history.u2nd > 0 ||
      history.cWins > 0 ||
      history.c2nd > 0;

    if (!hasLeagueActivity && !hasCupActivity) continue;

    // League Strength Raw Score:
    // Rewards Elite PPG (with slight shrinkage for tiny samples), Elite titles, Top-3 finishes, and Elite longevity
    const shrunkElitePpg =
      elitePpg !== null
        ? (elitePpg * Math.min(eliteSeasons, 6) + 1.2 * 1.5) /
          (Math.min(eliteSeasons, 6) + 1.5)
        : combinedPpg * 0.55;

    const leagueRaw =
      shrunkElitePpg * 18 +
      history.pWins * 11 +
      top3Elite * 3.5 +
      history.p2nd * 2.5 +
      Math.min(eliteSeasons, 12) * 1.4 +
      history.chWins * 1.8;

    // Cup Pedigree Raw Score:
    // Rewards Heist & Sprunk titles, runner-ups, semi-finals, quarter-finals, and consistent knockout reach
    const cupFinals = history.u2nd + history.c2nd;
    const cupSemis = history.heistCampaigns.semis + history.sprunkCampaigns.semis;
    const cupQuarters = history.heistCampaigns.quarters + history.sprunkCampaigns.quarters;

    const cupRaw =
      history.uWins * 16 +
      history.cWins * 11 +
      history.u2nd * 7.5 +
      history.c2nd * 5 +
      history.heistCampaigns.semis * 3.5 +
      history.sprunkCampaigns.semis * 2.4 +
      cupQuarters * 1.2 +
      Math.min(cupAppearances, 16) * 0.45;

    const meta = getClubMeta(club, state.clubMeta);

    rawList.push({
      club,
      leagueRaw,
      cupRaw,
      elitePpg,
      combinedPpg,
      eliteSeasons,
      eliteTitles: history.pWins,
      heistWins: history.uWins,
      sprunkWins: history.cWins,
      cupFinals,
      cupSemis,
      cupAppearances,
      totalMajorTrophies: history.uWins + history.pWins + history.cWins,
      color: meta.primaryColor,
    });
  }

  if (rawList.length === 0) {
    return { points: [], midLeague: 50, midCup: 50 };
  }

  const maxLeague = Math.max(1, ...rawList.map((r) => r.leagueRaw));
  const maxCup = Math.max(1, ...rawList.map((r) => r.cupRaw));

  // Use square-root compression on cupRaw if one giant skews the distribution heavily, keeping separation crisp
  const scaled = rawList.map((r) => {
    const leagueIndex = Math.round((r.leagueRaw / maxLeague) * 100);
    const cupLinear = r.cupRaw / maxCup;
    const cupComp = Math.pow(cupLinear, 0.78);
    const cupIndex = Math.round(cupComp * 100);
    return { ...r, leagueIndex, cupIndex };
  });

  const sortedL = [...scaled].map((s) => s.leagueIndex).sort((a, b) => a - b);
  const sortedC = [...scaled].map((s) => s.cupIndex).sort((a, b) => a - b);
  const median = (arr: number[]) =>
    arr.length === 0
      ? 50
      : arr.length % 2 === 1
      ? arr[(arr.length - 1) / 2]
      : (arr[arr.length / 2 - 1] + arr[arr.length / 2]) / 2;

  const midLeague = Math.max(25, Math.min(75, Math.round(median(sortedL))));
  const midCup = Math.max(15, Math.min(70, Math.round(median(sortedC))));

  const points: CupLeagueDnaPoint[] = scaled.map((item) => {
    const highLeague = item.leagueIndex >= midLeague;
    const highCup = item.cupIndex >= midCup;
    let archetype: ClubDnaArchetype;
    if (highLeague && highCup) archetype = 'Dual-Threat Dynasty';
    else if (!highLeague && highCup) archetype = 'Cup Specialist';
    else if (highLeague && !highCup) archetype = 'League Grinder';
    else archetype = 'Rising Challenger';

    return {
      ...item,
      archetype,
    };
  });

  return { points, midLeague, midCup };
}

// ---------------------------------------------------------------------------
// 4. Head-to-Head (H2H) Analytics Engine & Auto-Rivalry Detector
// ---------------------------------------------------------------------------

export interface H2HCupMeeting {
  id: string;
  seasonIndex: number;
  szn: string;
  competition: CupCompetitionId;
  competitionLabel: string;
  roundCode: CupRoundCode;
  roundLabel: string;
  scoreA: string;
  scoreB: string;
  displayScore: string;
  decidedBy?: CupDecisionType;
  penScore?: string;
  winner: 'A' | 'B' | 'draw';
  isFinal: boolean;
  source: 'archive' | 'finals';
}

export interface H2HSharedSeason {
  seasonIndex: number;
  szn: string;
  tier: 'premier' | 'championship';
  posA: number;
  posB: number;
  ptsA: number;
  ptsB: number;
  gdA: number | null;
  gdB: number | null;
  totalTeams: number;
  higher: 'A' | 'B' | 'tie';
  ptsDiff: number; // ptsA - ptsB
}

export interface H2HTrajectorySeason {
  seasonIndex: number;
  szn: string;
  pointA: SeasonFinishPoint | null;
  pointB: SeasonFinishPoint | null;
  sameTier: boolean;
}

export interface ClubH2HResult {
  clubA: string;
  clubB: string;
  colorA: string;
  colorB: string;
  historyA: ClubHistoryResult;
  historyB: ClubHistoryResult;
  coefA: CoefficientEntry | null;
  coefB: CoefficientEntry | null;
  eliteRowA: AllTimeClubRow | null;
  eliteRowB: AllTimeClubRow | null;
  combinedRowA: AllTimeClubRow | null;
  combinedRowB: AllTimeClubRow | null;
  cupMeetings: H2HCupMeeting[];
  cupWinsA: number;
  cupWinsB: number;
  cupDraws: number;
  finalsA: number;
  finalsB: number;
  heistWinsA: number;
  heistWinsB: number;
  sprunkWinsA: number;
  sprunkWinsB: number;
  sharedSeasons: H2HSharedSeason[];
  higherFinishA: number;
  higherFinishB: number;
  tiedFinish: number;
  eliteHigherA: number;
  eliteHigherB: number;
  avgPosDiff: number | null; // positive = Club A finishes higher on average (posB - posA)
  biggestPtsSwingA: H2HSharedSeason | null;
  biggestPtsSwingB: H2HSharedSeason | null;
  trajectory: H2HTrajectorySeason[];
  maxEliteSize: number;
  maxGellhornSize: number;
}

export interface RivalryPreset {
  id: string;
  label: string;
  detail: string;
  clubA: string;
  clubB: string;
}

export function getAvailableH2HClubs(state: AppState): string[] {
  const set = new Set<string>();
  for (const c of state.clubsData) {
    const clean = cleanClubName(c);
    if (clean) set.add(clean);
  }
  const addRows = (rows: string[][], cols: number[]) => {
    for (const r of rows) {
      for (const idx of cols) {
        const clean = cleanClubName(r?.[idx], true);
        if (clean) set.add(clean);
      }
    }
  };
  addRows(state.premierData, [1, 8, 15]);
  addRows(state.relegationData, [1, 8, 15]);
  addRows(state.championshipData, [1, 8, 15]);
  addRows(state.uclData, [1, 4]);
  addRows(state.cupData, [1, 4]);
  for (const tbl of Object.values(state.fullTables ?? {})) {
    for (const row of tbl.rows ?? []) {
      const clean = cleanClubName(row.club, true);
      if (clean) set.add(clean);
    }
  }
  for (const arch of Object.values(state.cupTournaments ?? {})) {
    for (const grp of arch.groups ?? []) {
      for (const row of grp.rows ?? []) {
        const clean = cleanClubName(row.club, true);
        if (clean) set.add(clean);
      }
    }
    for (const rd of arch.rounds ?? []) {
      for (const m of rd.matches ?? []) {
        const h = cleanClubName(m.homeClub, true);
        const a = cleanClubName(m.awayClub, true);
        if (h) set.add(h);
        if (a) set.add(a);
      }
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

const ROUND_ORDER: Record<CupRoundCode, number> = {
  PRELIM: 0,
  R32: 1,
  R16: 2,
  QF: 3,
  SF: 4,
  F: 5,
};

function scanDirectCupMeetings(
  state: AppState,
  clubAUpper: string,
  clubBUpper: string
): H2HCupMeeting[] {
  const meetings: H2HCupMeeting[] = [];
  const seenFinals = new Set<string>();
  const norm = (s: string | undefined) => (s ?? '').trim().toUpperCase();

  // 1. Rich knockout bracket archives first
  for (const arch of Object.values(state.cupTournaments ?? {})) {
    const comp = arch.competition;
    const compLabel = comp === 'ucl' ? "FIA World Drivers' Championship Trophy" : 'The 24 Hours of Le Mans';
    const legacyRows = comp === 'ucl' ? state.uclData : state.cupData;
    const szn = legacyRows[arch.seasonIndex]?.[0] || `S${arch.seasonIndex + 1}`;

    for (const rd of arch.rounds ?? []) {
      for (const m of rd.matches ?? []) {
        if (m.isBye) continue;
        const h = norm(m.homeClub);
        const a = norm(m.awayClub);
        const aIsHome = h === clubAUpper && a === clubBUpper;
        const aIsAway = h === clubBUpper && a === clubAUpper;
        if (!aIsHome && !aIsAway) continue;

        const scoreA = aIsHome ? m.homeScore : m.awayScore;
        const scoreB = aIsHome ? m.awayScore : m.homeScore;
        const displayScore =
          scoreA !== '' && scoreB !== '' ? `${scoreA}–${scoreB}` : '—';

        let winner: 'A' | 'B' | 'draw' = 'draw';
        if (m.winnerSide === 'home') winner = aIsHome ? 'A' : 'B';
        else if (m.winnerSide === 'away') winner = aIsHome ? 'B' : 'A';

        const isFinal = rd.code === 'F';
        if (isFinal) {
          seenFinals.add(`${comp}_${arch.seasonIndex}`);
        }

        meetings.push({
          id: `${comp}_${arch.seasonIndex}_${rd.code}_${m.id}`,
          seasonIndex: arch.seasonIndex,
          szn,
          competition: comp,
          competitionLabel: compLabel,
          roundCode: rd.code,
          roundLabel: rd.label || (isFinal ? 'Final' : rd.code),
          scoreA,
          scoreB,
          displayScore,
          decidedBy: m.decidedBy,
          penScore: m.penScore,
          winner,
          isFinal,
          source: 'archive',
        });
      }
    }
  }

  // 2. Historical finals arrays (uclData & cupData) if not already captured by bracket archive
  const scanLegacy = (rows: string[][], comp: CupCompetitionId) => {
    const compLabel = comp === 'ucl' ? "FIA World Drivers' Championship Trophy" : 'The 24 Hours of Le Mans';
    rows.forEach((row, idx) => {
      if (!row) return;
      if (seenFinals.has(`${comp}_${idx}`)) return;
      const w = norm(row[1]);
      const r = norm(row[4]);
      const aWon = w === clubAUpper && r === clubBUpper;
      const bWon = w === clubBUpper && r === clubAUpper;
      if (!aWon && !bWon) return;

      const sc = getCupScoreParts(row, bWon);
      const szn = row[0] || `S${idx + 1}`;
      const penScore = sc.hasPen
        ? `${sc.leftPen || '0'}–${sc.rightPen || '0'}`
        : undefined;
      meetings.push({
        id: `${comp}_${idx}_legacy_F`,
        seasonIndex: idx,
        szn,
        competition: comp,
        competitionLabel: compLabel,
        roundCode: 'F',
        roundLabel: 'Final',
        scoreA: sc.leftGoals,
        scoreB: sc.rightGoals,
        displayScore: `${sc.leftGoals}–${sc.rightGoals}`,
        decidedBy: sc.hasPen ? 'PENS' : 'REG',
        penScore,
        winner: aWon ? 'A' : 'B',
        isFinal: true,
        source: 'finals',
      });
    });
  };

  scanLegacy(state.uclData, 'ucl');
  scanLegacy(state.cupData, 'cup');

  meetings.sort((x, y) => {
    if (y.seasonIndex !== x.seasonIndex) return y.seasonIndex - x.seasonIndex;
    if (x.competition !== y.competition) return x.competition === 'ucl' ? -1 : 1;
    return (ROUND_ORDER[y.roundCode] ?? 0) - (ROUND_ORDER[x.roundCode] ?? 0);
  });

  return meetings;
}

export function detectTopRivalries(state: AppState): RivalryPreset[] {
  const presets: RivalryPreset[] = [];
  const usedPairs = new Set<string>();
  const pairKey = (a: string, b: string) =>
    a.toUpperCase() < b.toUpperCase()
      ? `${a.toUpperCase()}|${b.toUpperCase()}`
      : `${b.toUpperCase()}|${a.toUpperCase()}`;

  // 1. Most frequent direct Cup knockout / final opponents
  const cupPairCounts = new Map<string, { a: string; b: string; count: number; finals: number }>();
  const seenFinals = new Set<string>();
  const bump = (c1: string | null, c2: string | null, isFinal: boolean) => {
    if (!c1 || !c2 || c1 === c2) return;
    const [a, b] = c1 < c2 ? [c1, c2] : [c2, c1];
    const k = `${a}|${b}`;
    const cur = cupPairCounts.get(k) || { a, b, count: 0, finals: 0 };
    cur.count += 1;
    if (isFinal) cur.finals += 1;
    cupPairCounts.set(k, cur);
  };

  for (const arch of Object.values(state.cupTournaments ?? {})) {
    for (const rd of arch.rounds ?? []) {
      for (const m of rd.matches ?? []) {
        if (m.isBye) continue;
        const h = cleanClubName(m.homeClub, true);
        const a = cleanClubName(m.awayClub, true);
        if (h && a && h !== a) {
          if (rd.code === 'F') seenFinals.add(`${arch.competition}_${arch.seasonIndex}`);
          bump(h, a, rd.code === 'F');
        }
      }
    }
  }
  const addLegacyPairs = (rows: string[][], comp: CupCompetitionId) => {
    rows.forEach((row, idx) => {
      if (!row || seenFinals.has(`${comp}_${idx}`)) return;
      bump(cleanClubName(row[1]), cleanClubName(row[4]), true);
    });
  };
  addLegacyPairs(state.uclData, 'ucl');
  addLegacyPairs(state.cupData, 'cup');

  const topCupPair = Array.from(cupPairCounts.values()).sort((x, y) => {
    if (y.count !== x.count) return y.count - x.count;
    return y.finals - x.finals;
  })[0];

  if (topCupPair && topCupPair.count > 0) {
    usedPairs.add(pairKey(topCupPair.a, topCupPair.b));
    presets.push({
      id: 'cup-rivals',
      label: 'Most Trophy Ties',
      detail: `${topCupPair.count} meeting${topCupPair.count === 1 ? '' : 's'}${
        topCupPair.finals > 0 ? ` · ${topCupPair.finals} final${topCupPair.finals === 1 ? '' : 's'}` : ''
      }`,
      clubA: topCupPair.a,
      clubB: topCupPair.b,
    });
  }

  // 2. Top 2 by Net Worth
  const coefs = computeCoefficientRankings(state);
  if (coefs.length >= 2) {
    const k = pairKey(coefs[0].name, coefs[1].name);
    if (!usedPairs.has(k)) {
      usedPairs.add(k);
      presets.push({
        id: 'networth-titans',
        label: '#1 vs #2 Valuation',
        detail: `${coefs[0].majorTotal} vs ${coefs[1].majorTotal} major titles`,
        clubA: coefs[0].name,
        clubB: coefs[1].name,
      });
    }
  }

  // 3. Top 2 by All-Time Elite Points
  const elite = computeAllTimeTables(state, 'premier', 'all');
  if (elite.rows.length >= 2) {
    const k = pairKey(elite.rows[0].club, elite.rows[1].club);
    if (!usedPairs.has(k)) {
      usedPairs.add(k);
      presets.push({
        id: 'elite-giants',
        label: 'All-Time F1 Top 2',
        detail: `${elite.rows[0].pts} vs ${elite.rows[1].pts} pts`,
        clubA: elite.rows[0].club,
        clubB: elite.rows[1].club,
      });
    }
  }

  // 4. Fallback second Net Worth clash (#1 vs #3 or #2 vs #3) if fewer than 3 presets
  if (presets.length < 3 && coefs.length >= 3) {
    const k = pairKey(coefs[1].name, coefs[2].name);
    if (!usedPairs.has(k)) {
      usedPairs.add(k);
      presets.push({
        id: 'challenger-clash',
        label: '#2 vs #3 Valuation',
        detail: 'Silverware race',
        clubA: coefs[1].name,
        clubB: coefs[2].name,
      });
    }
  }

  return presets.slice(0, 3);
}

export function computeClubH2H(
  state: AppState,
  clubAName: string,
  clubBName: string
): ClubH2HResult {
  const clubA = clubAName.trim().toUpperCase();
  const clubB = clubBName.trim().toUpperCase();

  const metaA = getClubMeta(clubA, state.clubMeta);
  const metaB = getClubMeta(clubB, state.clubMeta);
  const { colorA, colorB } = ensureDistinctColors(
    metaA.primaryColor,
    metaB.primaryColor,
    metaB.secondaryColor
  );

  const historyA = computeClubHistory(state, clubA);
  const historyB = computeClubHistory(state, clubB);

  const coefs = computeCoefficientRankings(state);
  const coefA = coefs.find((c) => c.name.toUpperCase() === clubA) ?? null;
  const coefB = coefs.find((c) => c.name.toUpperCase() === clubB) ?? null;

  const eliteTable = computeAllTimeTables(state, 'premier', 'all');
  const combinedTable = computeAllTimeTables(state, 'combined', 'all');

  const eliteRowA = eliteTable.rows.find((r) => r.club.toUpperCase() === clubA) ?? null;
  const eliteRowB = eliteTable.rows.find((r) => r.club.toUpperCase() === clubB) ?? null;
  const combinedRowA = combinedTable.rows.find((r) => r.club.toUpperCase() === clubA) ?? null;
  const combinedRowB = combinedTable.rows.find((r) => r.club.toUpperCase() === clubB) ?? null;

  // Direct Cup meetings
  const cupMeetings = scanDirectCupMeetings(state, clubA, clubB);
  let cupWinsA = 0;
  let cupWinsB = 0;
  let cupDraws = 0;
  let finalsA = 0;
  let finalsB = 0;
  let heistWinsA = 0;
  let heistWinsB = 0;
  let sprunkWinsA = 0;
  let sprunkWinsB = 0;

  for (const m of cupMeetings) {
    if (m.winner === 'A') {
      cupWinsA++;
      if (m.isFinal) finalsA++;
      if (m.competition === 'ucl') heistWinsA++;
      else sprunkWinsA++;
    } else if (m.winner === 'B') {
      cupWinsB++;
      if (m.isFinal) finalsB++;
      if (m.competition === 'ucl') heistWinsB++;
      else sprunkWinsB++;
    } else {
      cupDraws++;
    }
  }

  // Shared-season league finishes & unified trajectory timeline
  const mapA = new Map<number, SeasonFinishPoint>();
  for (const f of combinedRowA?.finishes ?? []) mapA.set(f.seasonIndex, f);
  const mapB = new Map<number, SeasonFinishPoint>();
  for (const f of combinedRowB?.finishes ?? []) mapB.set(f.seasonIndex, f);

  const allSeasonIndices = Array.from(
    new Set([...mapA.keys(), ...mapB.keys()])
  ).sort((x, y) => x - y);

  const trajectory: H2HTrajectorySeason[] = [];
  const sharedSeasons: H2HSharedSeason[] = [];

  if (allSeasonIndices.length > 0) {
    const startS = allSeasonIndices[0];
    const endS = allSeasonIndices[allSeasonIndices.length - 1];
    for (let s = startS; s <= endS; s++) {
      const pointA = mapA.get(s) ?? null;
      const pointB = mapB.get(s) ?? null;
      const sameTier = Boolean(pointA && pointB && pointA.tier === pointB.tier);
      const szn = pointA?.szn || pointB?.szn || `S${s + 1}`;
      trajectory.push({ seasonIndex: s, szn, pointA, pointB, sameTier });

      if (pointA && pointB && pointA.tier === pointB.tier) {
        const higher: 'A' | 'B' | 'tie' =
          pointA.pos < pointB.pos ? 'A' : pointB.pos < pointA.pos ? 'B' : 'tie';
        sharedSeasons.push({
          seasonIndex: s,
          szn,
          tier: pointA.tier,
          posA: pointA.pos,
          posB: pointB.pos,
          ptsA: pointA.pts,
          ptsB: pointB.pts,
          gdA: pointA.gd,
          gdB: pointB.gd,
          totalTeams: Math.max(pointA.totalTeams, pointB.totalTeams),
          higher,
          ptsDiff: pointA.pts - pointB.pts,
        });
      }
    }
  }

  let higherFinishA = 0;
  let higherFinishB = 0;
  let tiedFinish = 0;
  let eliteHigherA = 0;
  let eliteHigherB = 0;
  let posDiffSum = 0;
  let biggestPtsSwingA: H2HSharedSeason | null = null;
  let biggestPtsSwingB: H2HSharedSeason | null = null;

  for (const sh of sharedSeasons) {
    if (sh.higher === 'A') {
      higherFinishA++;
      if (sh.tier === 'premier') eliteHigherA++;
    } else if (sh.higher === 'B') {
      higherFinishB++;
      if (sh.tier === 'premier') eliteHigherB++;
    } else {
      tiedFinish++;
    }
    posDiffSum += sh.posB - sh.posA; // positive means Club A ranked higher (smaller pos number)
    if (sh.ptsDiff > 0 && (!biggestPtsSwingA || sh.ptsDiff > biggestPtsSwingA.ptsDiff)) {
      biggestPtsSwingA = sh;
    }
    if (sh.ptsDiff < 0 && (!biggestPtsSwingB || sh.ptsDiff < biggestPtsSwingB.ptsDiff)) {
      biggestPtsSwingB = sh;
    }
  }

  const avgPosDiff = sharedSeasons.length > 0 ? posDiffSum / sharedSeasons.length : null;

  return {
    clubA,
    clubB,
    colorA,
    colorB,
    historyA,
    historyB,
    coefA,
    coefB,
    eliteRowA,
    eliteRowB,
    combinedRowA,
    combinedRowB,
    cupMeetings,
    cupWinsA,
    cupWinsB,
    cupDraws,
    finalsA,
    finalsB,
    heistWinsA,
    heistWinsB,
    sprunkWinsA,
    sprunkWinsB,
    sharedSeasons: [...sharedSeasons].reverse(), // latest first for ledger
    higherFinishA,
    higherFinishB,
    tiedFinish,
    eliteHigherA,
    eliteHigherB,
    avgPosDiff,
    biggestPtsSwingA,
    biggestPtsSwingB,
    trajectory,
    maxEliteSize: combinedTable.maxEliteSize,
    maxGellhornSize: combinedTable.maxGellhornSize,
  };
}
