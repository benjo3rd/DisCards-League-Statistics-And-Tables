import type { AppState } from '../types';
import {
  cleanClubName,
  computeAllTimeTables,
  computeClubHistory,
  computeCoefficientRankings,
  computeDynastiesAndEras,
  computeMiscStats,
  countLoggedSeasons,
  formatMoneyGained,
  formatOrdinal,
  parseStatNumber,
} from './analytics';
import { computeClubH2H, detectTopRivalries } from './h2hAnalytics';
import { getCupScoreParts, parseScoreToken } from './matchScore';

export type StatMuseCategory =
  | 'bottlejobs'
  | 'chaos'
  | 'streaks'
  | 'cups'
  | 'anomalies';

export const STATMUSE_CATEGORIES: {
  id: StatMuseCategory | 'all';
  label: string;
}[] = [
  { id: 'all', label: 'All Weird Stats' },
  { id: 'bottlejobs', label: 'Bottlejobs & Curses' },
  { id: 'chaos', label: 'Chaos & Blowouts' },
  { id: 'streaks', label: 'Streaks & Droughts' },
  { id: 'cups', label: 'Cups & Penalties' },
  { id: 'anomalies', label: 'Season Anomalies' },
];

export type StatMuseAccentTone = 'primary' | 'gold' | 'promo' | 'danger';

export type StatMuseChart =
  | {
      type: 'bars';
      title?: string;
      items: {
        label: string;
        value: number;
        displayValue: string;
        club?: string;
        tone?: StatMuseAccentTone | 'neutral';
      }[];
    }
  | {
      type: 'split';
      title?: string;
      leftLabel: string;
      leftValue: number;
      rightLabel: string;
      rightValue: number;
      leftClub?: string;
      rightClub?: string;
    }
  | {
      type: 'timeline';
      title?: string;
      invertY?: boolean;
      points: {
        season: number;
        value: number;
        label: string;
        highlight?: boolean;
      }[];
    };

export interface StatMuseTableColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
}

export interface StatMuseTableRow {
  rank?: number;
  club?: string;
  secondaryClub?: string;
  seasonIndex?: number;
  cells: Record<string, string | number>;
  highlight?: boolean;
}

export interface StatMuseAnswer {
  id: string;
  query: string;
  category: StatMuseCategory | 'club' | 'rivalry' | 'season';
  categoryLabel: string;
  banterHeadline: string;
  heroValue: string;
  heroLabel: string;
  proofLine: string;
  accentTone: StatMuseAccentTone;
  featuredClub?: string;
  secondaryClub?: string;
  featuredSeasonIndex?: number;
  chart?: StatMuseChart;
  columns: StatMuseTableColumn[];
  rows: StatMuseTableRow[];
  shareText: string;
  relatedQueries: string[];
  isFallback?: boolean;
}

export interface StatMusePromptPreset {
  id: string;
  prompt: string;
  shortTitle: string;
  category: StatMuseCategory;
  keywords: string[];
  previewValue: string;
  previewSub: string;
  hasData: boolean;
}

interface CupFinalRecord {
  competition: 'ucl' | 'cup';
  compLabel: string;
  seasonIndex: number;
  winner: string;
  loser: string;
  wGoals: number;
  lGoals: number;
  margin: number;
  totalGoals: number;
  hasPen: boolean;
  wPen: number | null;
  lPen: number | null;
  scoreLabel: string;
}

interface PenaltyShootoutRecord {
  competition: 'ucl' | 'cup';
  compLabel: string;
  stage: string;
  seasonIndex: number;
  winner: string;
  loser: string;
  scoreLabel: string;
}

interface SeasonSlotRow {
  league: 'premier' | 'championship';
  seasonIndex: number;
  pos: number;
  totalTeams: number;
  club: string;
  mp: number;
  w: number;
  d: number;
  l: number;
  gd: number;
  pts: number;
  relegated: boolean;
  promoted: boolean;
  fromFullTable: boolean;
}

export interface StatMuseIndex {
  state: AppState;
  allClubs: string[];
  loggedSeasons: number;
  latestSeasonIndex: number;
  finals: CupFinalRecord[];
  shootouts: PenaltyShootoutRecord[];
  seasonRows: SeasonSlotRow[];
  clubFinalsStats: Map<
    string,
    {
      club: string;
      played: number;
      won: number;
      lost: number;
      uclWon: number;
      uclLost: number;
      cupWon: number;
      cupLost: number;
    }
  >;
  clubShootoutStats: Map<
    string,
    { club: string; played: number; won: number; lost: number; lastSeason: number }
  >;
  presets: StatMusePromptPreset[];
}

function formatGd(val: number): string {
  if (val > 0) return `+${val}`;
  return String(val);
}

function normText(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[’'`]/g, "'")
    .replace(/[^A-Z0-9\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getLatestSeasonIndex(state: AppState): number {
  let latest = 0;
  for (let i = 0; i < 100; i++) {
    const hasAny =
      Boolean(state.premierData[i]?.[1]?.trim()) ||
      Boolean(state.championshipData[i]?.[1]?.trim()) ||
      Boolean(state.uclData[i]?.[1]?.trim()) ||
      Boolean(state.cupData[i]?.[1]?.trim()) ||
      Boolean(state.fullTables?.[`premier_${i}`]?.rows?.length) ||
      Boolean(state.fullTables?.[`championship_${i}`]?.rows?.length);
    if (hasAny) latest = i;
  }
  return latest;
}

export function buildStatMuseIndex(state: AppState): StatMuseIndex {
  const clubSet = new Set<string>();
  const addClub = (name: string | undefined | null) => {
    const c = cleanClubName(name, true);
    if (c) clubSet.add(c);
  };

  state.clubsData.forEach(addClub);

  const finals: CupFinalRecord[] = [];
  const shootouts: PenaltyShootoutRecord[] = [];
  const seenShootoutKeys = new Set<string>();

  const clubFinalsStats: StatMuseIndex['clubFinalsStats'] = new Map();
  const ensureFinals = (club: string) => {
    let entry = clubFinalsStats.get(club);
    if (!entry) {
      entry = {
        club,
        played: 0,
        won: 0,
        lost: 0,
        uclWon: 0,
        uclLost: 0,
        cupWon: 0,
        cupLost: 0,
      };
      clubFinalsStats.set(club, entry);
    }
    return entry;
  };

  const clubShootoutStats: StatMuseIndex['clubShootoutStats'] = new Map();
  const recordShootout = (rec: PenaltyShootoutRecord) => {
    const key = `${rec.competition}_${rec.seasonIndex}_${rec.stage}_${[rec.winner, rec.loser]
      .sort()
      .join('__')}`;
    if (seenShootoutKeys.has(key)) return;
    seenShootoutKeys.add(key);
    shootouts.push(rec);

    const w = clubShootoutStats.get(rec.winner) || {
      club: rec.winner,
      played: 0,
      won: 0,
      lost: 0,
      lastSeason: -1,
    };
    w.played++;
    w.won++;
    w.lastSeason = Math.max(w.lastSeason, rec.seasonIndex);
    clubShootoutStats.set(rec.winner, w);

    const l = clubShootoutStats.get(rec.loser) || {
      club: rec.loser,
      played: 0,
      won: 0,
      lost: 0,
      lastSeason: -1,
    };
    l.played++;
    l.lost++;
    l.lastSeason = Math.max(l.lastSeason, rec.seasonIndex);
    clubShootoutStats.set(rec.loser, l);
  };

  const ingestCupFinals = (rows: string[][], competition: 'ucl' | 'cup') => {
    const compLabel = competition === 'ucl' ? 'WDC Trophy' : '24h of Le Mans';
    rows.forEach((row, idx) => {
      if (!row) return;
      const winner = cleanClubName(row[1], true);
      const loser = cleanClubName(row[4], true);
      if (!winner || !loser) return;
      addClub(winner);
      addClub(loser);

      const parts = getCupScoreParts(row);
      const wGoals = parseInt(parts.leftGoals, 10);
      const lGoals = parseInt(parts.rightGoals, 10);
      const safeW = Number.isNaN(wGoals) ? 0 : wGoals;
      const safeL = Number.isNaN(lGoals) ? 0 : lGoals;
      const wPen = parts.leftPen ? parseInt(parts.leftPen, 10) : null;
      const lPen = parts.rightPen ? parseInt(parts.rightPen, 10) : null;

      finals.push({
        competition,
        compLabel,
        seasonIndex: idx,
        winner,
        loser,
        wGoals: safeW,
        lGoals: safeL,
        margin: Math.abs(safeW - safeL),
        totalGoals: safeW + safeL,
        hasPen: parts.hasPen,
        wPen: wPen !== null && !Number.isNaN(wPen) ? wPen : null,
        lPen: lPen !== null && !Number.isNaN(lPen) ? lPen : null,
        scoreLabel: parts.fullScore,
      });

      const wf = ensureFinals(winner);
      wf.played++;
      wf.won++;
      if (competition === 'ucl') wf.uclWon++;
      else wf.cupWon++;

      const lf = ensureFinals(loser);
      lf.played++;
      lf.lost++;
      if (competition === 'ucl') lf.uclLost++;
      else lf.cupLost++;

      if (parts.hasPen) {
        recordShootout({
          competition,
          compLabel,
          stage: 'FINAL',
          seasonIndex: idx,
          winner,
          loser,
          scoreLabel: parts.fullScore,
        });
      }
    });
  };

  ingestCupFinals(state.uclData, 'ucl');
  ingestCupFinals(state.cupData, 'cup');

  // Also scan archived cup brackets for knockout penalty shootouts
  if (state.cupTournaments) {
    Object.values(state.cupTournaments).forEach((arc) => {
      const compLabel = arc.competition === 'ucl' ? 'WDC Trophy' : '24h of Le Mans';
      arc.rounds.forEach((round) => {
        round.matches.forEach((m) => {
          if (m.isBye) return;
          const home = cleanClubName(m.homeClub, true);
          const away = cleanClubName(m.awayClub, true);
          if (!home || !away) return;
          addClub(home);
          addClub(away);

          const hParsed = parseScoreToken(m.homeScore);
          const aParsed = parseScoreToken(m.awayScore);
          const isPen =
            m.decidedBy === 'PENS' ||
            Boolean(m.penScore?.trim()) ||
            hParsed.pen !== null ||
            aParsed.pen !== null;
          if (!isPen) return;

          let winner: string | null = null;
          let loser: string | null = null;
          if (m.winnerSide === 'home') {
            winner = home;
            loser = away;
          } else if (m.winnerSide === 'away') {
            winner = away;
            loser = home;
          } else if (hParsed.pen !== null && aParsed.pen !== null && hParsed.pen !== aParsed.pen) {
            winner = hParsed.pen > aParsed.pen ? home : away;
            loser = hParsed.pen > aParsed.pen ? away : home;
          }
          if (!winner || !loser) return;

          const penStr = m.penScore?.trim()
            ? `${m.penScore.trim()} pen`
            : hParsed.pen !== null && aParsed.pen !== null
            ? `${hParsed.pen}-${aParsed.pen} pen`
            : 'PENS';

          recordShootout({
            competition: arc.competition,
            compLabel,
            stage: round.code === 'F' ? 'FINAL' : round.code,
            seasonIndex: arc.seasonIndex,
            winner,
            loser,
            scoreLabel: `${hParsed.goalsText || '0'}-${aParsed.goalsText || '0'} (${penStr})`,
          });
        });
      });
    });
  }

  // Build unified per-season league rows (fullTables preferred, top-3 / relegation fallback)
  const seasonRows: SeasonSlotRow[] = [];
  const fullTableSeasons = new Set<string>();

  if (state.fullTables) {
    Object.values(state.fullTables).forEach((tbl) => {
      if (!tbl || !tbl.rows.length) return;
      fullTableSeasons.add(`${tbl.league}_${tbl.seasonIndex}`);
      const n = tbl.rows.length;
      tbl.rows.forEach((r, idx) => {
        const club = cleanClubName(r.club, true);
        if (!club) return;
        addClub(club);
        const pos = r.pos || idx + 1;
        const gdNum = parseStatNumber(r.gd) ?? 0;
        seasonRows.push({
          league: tbl.league,
          seasonIndex: tbl.seasonIndex,
          pos,
          totalTeams: n,
          club,
          mp: r.mp || r.w + r.d + r.l,
          w: r.w || 0,
          d: r.d || 0,
          l: r.l || 0,
          gd: gdNum,
          pts: r.pts || 0,
          relegated: tbl.league === 'premier' && n >= 6 && pos > n - 3,
          promoted: tbl.league === 'championship' && pos <= 3,
          fromFullTable: true,
        });
      });
    });
  }

  // Supplement seasons without full tables from premierData, championshipData, relegationData
  const addSummarySlots = (
    rows: string[][],
    league: 'premier' | 'championship',
    isRel: boolean
  ) => {
    rows.forEach((row, sIdx) => {
      if (!row) return;
      if (fullTableSeasons.has(`${league}_${sIdx}`)) return;
      const slots = [
        { pos: isRel ? 18 : 1, c: row[1], mp: row[2], w: row[3], d: row[4], l: row[5], gd: row[6], pts: row[7] },
        { pos: isRel ? 19 : 2, c: row[8], mp: row[9], w: row[10], d: row[11], l: row[12], gd: row[13], pts: row[14] },
        { pos: isRel ? 20 : 3, c: row[15], mp: row[16], w: row[17], d: row[18], l: row[19], gd: row[20], pts: row[21] },
      ];
      slots.forEach((s) => {
        const club = cleanClubName(s.c, true);
        if (!club) return;
        addClub(club);
        const w = parseStatNumber(s.w) ?? 0;
        const d = parseStatNumber(s.d) ?? 0;
        const l = parseStatNumber(s.l) ?? 0;
        const mp = parseStatNumber(s.mp) ?? w + d + l;
        const gd = parseStatNumber(s.gd) ?? 0;
        const pts = parseStatNumber(s.pts) ?? w * 3 + d;
        seasonRows.push({
          league,
          seasonIndex: sIdx,
          pos: s.pos,
          totalTeams: isRel ? 20 : 20,
          club,
          mp,
          w,
          d,
          l,
          gd,
          pts,
          relegated: isRel,
          promoted: league === 'championship' && !isRel,
          fromFullTable: false,
        });
      });
    });
  };

  addSummarySlots(state.premierData, 'premier', false);
  addSummarySlots(state.relegationData, 'premier', true);
  addSummarySlots(state.championshipData, 'championship', false);

  const index: StatMuseIndex = {
    state,
    allClubs: Array.from(clubSet).sort(),
    loggedSeasons: countLoggedSeasons(state),
    latestSeasonIndex: getLatestSeasonIndex(state),
    finals,
    shootouts,
    seasonRows,
    clubFinalsStats,
    clubShootoutStats,
    presets: [],
  };

  index.presets = buildPromptPresets(index);
  return index;
}

// ---------------------------------------------------------------------------
// Query Template Evaluators (30+ 100% Exact Weird & Funny Stat Templates)
// ---------------------------------------------------------------------------

interface TemplateDef {
  id: string;
  prompt: string;
  shortTitle: string;
  category: StatMuseCategory;
  keywords: string[];
  evaluate: (idx: StatMuseIndex) => StatMuseAnswer | null;
}

function makeCategoryLabel(cat: StatMuseCategory): string {
  switch (cat) {
    case 'bottlejobs':
      return 'Bottlejobs & Curses';
    case 'chaos':
      return 'Chaos & Blowouts';
    case 'streaks':
      return 'Streaks & Droughts';
    case 'cups':
      return 'Cups & Penalties';
    case 'anomalies':
      return 'Season Anomalies';
  }
}

const TEMPLATES: TemplateDef[] = [
  // ===================== 1. BOTTLEJOBS & CURSES =====================
  {
    id: 'bridesmaid',
    prompt: 'Who is the biggest bridesmaid with the most runner-ups and zero major trophies?',
    shortTitle: 'Bridesmaid Hall of Fame',
    category: 'bottlejobs',
    keywords: [
      'bridesmaid',
      'runner up',
      'runner-up',
      'zero trophies',
      'no trophy',
      'without winning',
      'never won',
      'silver medal',
      'always second',
    ],
    evaluate: (idx) => {
      const rankings = computeCoefficientRankings(idx.state);
      const misc = computeMiscStats(idx.state);
      const coefMap = new Map(rankings.map((c) => [c.name, c]));

      const trophyless = misc.runnerUps
        .map((r) => ({
          ...r,
          majors: coefMap.get(r.name)?.majorTotal ?? 0,
        }))
        .filter((r) => r.grandTotal > 0);

      if (trophyless.length === 0) return null;

      const zeroMajorList = trophyless
        .filter((r) => r.majors === 0)
        .sort((a, b) => b.grandTotal - a.grandTotal);
      const list = zeroMajorList.length > 0 ? zeroMajorList : trophyless;
      const top = list[0];
      const hasZero = top.majors === 0;

      return {
        id: 'bridesmaid',
        query: 'Who is the biggest bridesmaid with the most runner-ups and zero major trophies?',
        category: 'bottlejobs',
        categoryLabel: makeCategoryLabel('bottlejobs'),
        banterHeadline: hasZero
          ? `${top.name} keeps showing up to the podium party without ever getting the keys.`
          : `${top.name} collects silver medals like a hobby.`,
        heroValue: `${top.grandTotal}× 2ND`,
        heroLabel: hasZero
          ? 'Runner-Up Finishes · 0 Major Trophies'
          : `Runner-Up Finishes · ${top.majors} Major Trophy${top.majors === 1 ? '' : 's'}`,
        proofLine: `${top.prem2nd} F1 2nd · ${top.ucl2nd} WDC Final Losses · ${top.cup2nd} Le Mans Final Losses`,
        accentTone: 'danger',
        featuredClub: top.name,
        chart: {
          type: 'bars',
          title: hasZero ? 'Most Runner-Ups (0 Major Trophies)' : 'Most Runner-Up Finishes',
          items: list.slice(0, 6).map((c, i) => ({
            label: c.name,
            value: c.grandTotal,
            displayValue: `${c.grandTotal}`,
            club: c.name,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'total', label: '2nd Total', align: 'right' },
          { key: 'prem', label: 'F1 2nd', align: 'right' },
          { key: 'ucl', label: 'WDC 2nd', align: 'right' },
          { key: 'cup', label: 'Le Mans 2nd', align: 'right' },
          { key: 'majors', label: 'Majors', align: 'right' },
        ],
        rows: list.slice(0, 12).map((c, i) => ({
          rank: i + 1,
          club: c.name,
          highlight: i === 0,
          cells: {
            club: c.name,
            total: c.grandTotal,
            prem: c.prem2nd,
            ucl: c.ucl2nd,
            cup: c.cup2nd,
            majors: c.majors,
          },
        })),
        shareText: `${top.name}: ${top.grandTotal} runner-up finishes${hasZero ? ' with ZERO major trophies' : ''} (${top.prem2nd} F1, ${top.ucl2nd} WDC, ${top.cup2nd} Le Mans). Always the bridesmaid.`,
        relatedQueries: [
          'Who has bottled the most cup finals?',
          'Worst win rate in cup finals',
          'Longest active trophy drought',
          `Tell me about ${top.name}`,
        ],
      };
    },
  },
  {
    id: 'finals-bottlejob',
    prompt: 'Who has bottled the most cup finals?',
    shortTitle: 'Biggest Finals Bottlejob',
    category: 'bottlejobs',
    keywords: [
      'bottlejob',
      'bottle',
      'bottled',
      'choke',
      'choker',
      'finals lost',
      'most finals lost',
      'cup final losses',
      'lost finals',
    ],
    evaluate: (idx) => {
      const list = Array.from(idx.clubFinalsStats.values())
        .filter((c) => c.lost > 0)
        .sort((a, b) => b.lost - a.lost || a.won - b.won || b.played - a.played);
      if (list.length === 0) return null;
      const top = list[0];
      const winPct = Math.round((top.won / Math.max(1, top.played)) * 100);

      return {
        id: 'finals-bottlejob',
        query: 'Who has bottled the most cup finals?',
        category: 'bottlejobs',
        categoryLabel: makeCategoryLabel('bottlejobs'),
        banterHeadline:
          top.won === 0
            ? `${top.club} treats cup finals like an allergy: ${top.lost} trips, zero silverware.`
            : `${top.club} has watched the confetti fall for the other team ${top.lost} times.`,
        heroValue: `${top.lost} LOSSES`,
        heroLabel: `${top.won}-${top.lost} All-Time in Cup Finals (${winPct}% Win Rate)`,
        proofLine: `${top.uclLost} WDC Final Losses · ${top.cupLost} Le Mans Final Losses · ${top.played} Finals Played`,
        accentTone: 'danger',
        featuredClub: top.club,
        chart: {
          type: 'bars',
          title: 'Most Cup Finals Lost (WDC + Le Mans)',
          items: list.slice(0, 6).map((c, i) => ({
            label: c.club,
            value: c.lost,
            displayValue: `${c.lost}L`,
            club: c.club,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'lost', label: 'Finals Lost', align: 'right' },
          { key: 'won', label: 'Won', align: 'right' },
          { key: 'record', label: 'Win %', align: 'right' },
          { key: 'ucl', label: 'WDC L', align: 'right' },
          { key: 'cup', label: 'LM L', align: 'right' },
        ],
        rows: list.slice(0, 12).map((c, i) => ({
          rank: i + 1,
          club: c.club,
          highlight: i === 0,
          cells: {
            club: c.club,
            lost: c.lost,
            won: c.won,
            record: `${Math.round((c.won / Math.max(1, c.played)) * 100)}%`,
            ucl: c.uclLost,
            cup: c.cupLost,
          },
        })),
        shareText: `Biggest Finals Bottlejob: ${top.club} has lost ${top.lost} cup finals (${top.won}-${top.lost} record, ${winPct}% win rate — ${top.uclLost} WDC, ${top.cupLost} Le Mans).`,
        relatedQueries: [
          'Worst win rate in cup finals',
          'Most finals lost to the same opponent',
          'Who has the worst penalty shootout curse?',
          'Biggest cup final blowout ever',
        ],
      };
    },
  },
  {
    id: 'finals-loss-rate',
    prompt: 'Worst win rate in cup finals',
    shortTitle: 'Cursed on Final Day',
    category: 'bottlejobs',
    keywords: [
      'worst final',
      'final win rate',
      'cursed in finals',
      'never won a final',
      'winless in finals',
      'finals percentage',
      'worst finals record',
    ],
    evaluate: (idx) => {
      const eligible = Array.from(idx.clubFinalsStats.values())
        .filter((c) => c.played >= 2)
        .map((c) => ({
          ...c,
          winRate: (c.won / c.played) * 100,
          lossRate: (c.lost / c.played) * 100,
        }))
        .sort((a, b) => a.winRate - b.winRate || b.lost - a.lost);

      if (eligible.length === 0) return null;
      const top = eligible[0];

      return {
        id: 'finals-loss-rate',
        query: 'Worst win rate in cup finals',
        category: 'bottlejobs',
        categoryLabel: makeCategoryLabel('bottlejobs'),
        banterHeadline:
          top.won === 0
            ? `${top.club} is 0-for-${top.played} on the biggest stage. Certified final-day stage fright.`
            : `${top.club} only survives ${top.winRate.toFixed(0)}% of their cup finals.`,
        heroValue: `${top.won}-${top.lost}`,
        heroLabel: `${top.winRate.toFixed(1)}% Win Rate (Min. 2 Finals)`,
        proofLine: `${top.played} Finals Reached · ${top.lost} Heartbreaks · ${top.uclLost} WDC & ${top.cupLost} Le Mans Losses`,
        accentTone: 'danger',
        featuredClub: top.club,
        chart: {
          type: 'bars',
          title: 'Highest Final Loss Rate % (Min. 2 Finals)',
          items: eligible.slice(0, 6).map((c, i) => ({
            label: c.club,
            value: Math.round(c.lossRate),
            displayValue: `${c.won}-${c.lost}`,
            club: c.club,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'record', label: 'Finals W-L', align: 'right' },
          { key: 'winPct', label: 'Win %', align: 'right' },
          { key: 'played', label: 'Played', align: 'right' },
        ],
        rows: eligible.slice(0, 12).map((c, i) => ({
          rank: i + 1,
          club: c.club,
          highlight: i === 0,
          cells: {
            club: c.club,
            record: `${c.won}-${c.lost}`,
            winPct: `${c.winRate.toFixed(1)}%`,
            played: c.played,
          },
        })),
        shareText: `Cursed in Finals: ${top.club} holds a ${top.won}-${top.lost} record (${top.winRate.toFixed(1)}% win rate) across ${top.played} cup finals.`,
        relatedQueries: [
          'Who has bottled the most cup finals?',
          'Who is the biggest bridesmaid with the most runner-ups and zero major trophies?',
          'Who are the penalty shootout kings?',
        ],
      };
    },
  },
  {
    id: 'wooden-spoon',
    prompt: 'Who has the most dead-last wooden spoons?',
    shortTitle: 'Wooden Spoon Collector',
    category: 'bottlejobs',
    keywords: [
      'wooden spoon',
      'dead last',
      'last place',
      'bottom of the table',
      'rock bottom',
      'finished last',
      '20th',
    ],
    evaluate: (idx) => {
      const misc = computeMiscStats(idx.state);
      const list = [...misc.relegations]
        .filter((r) => r.deadLast > 0)
        .sort((a, b) => b.deadLast - a.deadLast || b.total - a.total);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'wooden-spoon',
        query: 'Who has the most dead-last wooden spoons?',
        category: 'bottlejobs',
        categoryLabel: makeCategoryLabel('bottlejobs'),
        banterHeadline: `${top.name} owns the basement — ${top.deadLast} dead-last wooden spoon${top.deadLast === 1 ? '' : 's'} and counting.`,
        heroValue: `${top.deadLast}× LAST`,
        heroLabel: 'Dead-Last F1 Finishes',
        proofLine: `${top.total} Total Relegations · ${Math.round((top.deadLast / Math.max(1, top.total)) * 100)}% of Drops Were Rock Bottom`,
        accentTone: 'danger',
        featuredClub: top.name,
        chart: {
          type: 'bars',
          title: 'Most Dead-Last Finishes in F1',
          items: list.slice(0, 6).map((c, i) => ({
            label: c.name,
            value: c.deadLast,
            displayValue: `${c.deadLast}×`,
            club: c.name,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'deadLast', label: 'Dead Last', align: 'right' },
          { key: 'total', label: 'Total Drops', align: 'right' },
          { key: 'ratio', label: 'Last %', align: 'right' },
        ],
        rows: list.slice(0, 12).map((c, i) => ({
          rank: i + 1,
          club: c.name,
          highlight: i === 0,
          cells: {
            club: c.name,
            deadLast: c.deadLast,
            total: c.total,
            ratio: `${Math.round((c.deadLast / Math.max(1, c.total)) * 100)}%`,
          },
        })),
        shareText: `Wooden Spoon Collector: ${top.name} has finished dead last in F1 ${top.deadLast} times (${top.total} total relegations).`,
        relatedQueries: [
          'Who has been relegated the most times?',
          'Worst single-season goal difference ever',
          'Lowest points total in a single season',
        ],
      };
    },
  },
  {
    id: 'most-relegations',
    prompt: 'Who has been relegated the most times?',
    shortTitle: 'Drop Zone Regular',
    category: 'bottlejobs',
    keywords: [
      'most relegations',
      'relegated the most',
      'most times relegated',
      'drop zone',
      'most drops',
      'relegation king',
    ],
    evaluate: (idx) => {
      const misc = computeMiscStats(idx.state);
      const list = [...misc.relegations].filter((r) => r.total > 0);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'most-relegations',
        query: 'Who has been relegated the most times?',
        category: 'bottlejobs',
        categoryLabel: makeCategoryLabel('bottlejobs'),
        banterHeadline: `${top.name} has a permanent reserved parking spot in the F1 Drop Zone.`,
        heroValue: `${top.total} DROPS`,
        heroLabel: 'All-Time F1 Relegations',
        proofLine: `${top.deadLast} Dead-Last Finishes · Most Frequent Visitor to F2`,
        accentTone: 'danger',
        featuredClub: top.name,
        chart: {
          type: 'bars',
          title: 'Most All-Time F1 Relegations',
          items: list.slice(0, 6).map((c, i) => ({
            label: c.name,
            value: c.total,
            displayValue: `${c.total}`,
            club: c.name,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'total', label: 'Relegations', align: 'right' },
          { key: 'deadLast', label: 'Dead Last', align: 'right' },
        ],
        rows: list.slice(0, 12).map((c, i) => ({
          rank: i + 1,
          club: c.name,
          highlight: i === 0,
          cells: {
            club: c.name,
            total: c.total,
            deadLast: c.deadLast,
          },
        })),
        shareText: `Drop Zone Regular: ${top.name} has been relegated ${top.total} times (including ${top.deadLast} dead-last finishes).`,
        relatedQueries: [
          'Who is the ultimate yo-yo club?',
          'Who has the most dead-last wooden spoons?',
          'Relegated with the most points ever',
        ],
      };
    },
  },
  {
    id: 'penalty-curse',
    prompt: 'Who has the worst penalty shootout curse?',
    shortTitle: 'Penalty Shootout Curse',
    category: 'bottlejobs',
    keywords: [
      'penalty curse',
      'penalties lost',
      'shootout curse',
      'shootouts lost',
      'worst at penalties',
      'lost on penalties',
      'spot kicks',
    ],
    evaluate: (idx) => {
      const list = Array.from(idx.clubShootoutStats.values())
        .filter((c) => c.lost > 0)
        .sort((a, b) => b.lost - a.lost || a.won - b.won);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'penalty-curse',
        query: 'Who has the worst penalty shootout curse?',
        category: 'bottlejobs',
        categoryLabel: makeCategoryLabel('bottlejobs'),
        banterHeadline:
          top.won === 0
            ? `If a knockout goes to penalties, ${top.club} might as well start packing the bus.`
            : `${top.club} has been broken by the penalty spot ${top.lost} times.`,
        heroValue: `${top.lost} LOST`,
        heroLabel: `${top.won}-${top.lost} in Recorded Penalty Shootouts`,
        proofLine: `${top.played} Shootouts Played · ${Math.round((top.won / Math.max(1, top.played)) * 100)}% Shootout Win Rate`,
        accentTone: 'danger',
        featuredClub: top.club,
        chart: {
          type: 'bars',
          title: 'Most Penalty Shootouts Lost',
          items: list.slice(0, 6).map((c, i) => ({
            label: c.club,
            value: c.lost,
            displayValue: `${c.won}W-${c.lost}L`,
            club: c.club,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'lost', label: 'Pen L', align: 'right' },
          { key: 'won', label: 'Pen W', align: 'right' },
          { key: 'played', label: 'Total', align: 'right' },
          { key: 'pct', label: 'Win %', align: 'right' },
        ],
        rows: list.slice(0, 12).map((c, i) => ({
          rank: i + 1,
          club: c.club,
          highlight: i === 0,
          cells: {
            club: c.club,
            lost: c.lost,
            won: c.won,
            played: c.played,
            pct: `${Math.round((c.won / Math.max(1, c.played)) * 100)}%`,
          },
        })),
        shareText: `Penalty Shootout Curse: ${top.club} is ${top.won}-${top.lost} in recorded penalty shootouts.`,
        relatedQueries: [
          'Who are the penalty shootout kings?',
          'Most penalty shootouts played',
          'Who has bottled the most cup finals?',
        ],
      };
    },
  },
  {
    id: 'owned-in-finals',
    prompt: 'Most finals lost to the same opponent',
    shortTitle: 'Personal Punching Bag',
    category: 'bottlejobs',
    keywords: [
      'same opponent',
      'punching bag',
      'owns',
      'owned in finals',
      'nemesis',
      'beat in finals',
      'pigeon',
    ],
    evaluate: (idx) => {
      const pairMap = new Map<
        string,
        { winner: string; loser: string; count: number; seasons: number[]; scores: string[] }
      >();
      idx.finals.forEach((f) => {
        const key = `${f.winner}___${f.loser}`;
        const cur = pairMap.get(key) || {
          winner: f.winner,
          loser: f.loser,
          count: 0,
          seasons: [],
          scores: [],
        };
        cur.count++;
        cur.seasons.push(f.seasonIndex + 1);
        cur.scores.push(`S${f.seasonIndex + 1} (${f.scoreLabel})`);
        pairMap.set(key, cur);
      });
      const list = Array.from(pairMap.values()).sort(
        (a, b) => b.count - a.count || b.seasons[b.seasons.length - 1] - a.seasons[a.seasons.length - 1]
      );
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'owned-in-finals',
        query: 'Most finals lost to the same opponent',
        category: 'bottlejobs',
        categoryLabel: makeCategoryLabel('bottlejobs'),
        banterHeadline: `${top.winner} lives rent-free in ${top.loser}'s trophy cabinet.`,
        heroValue: `${top.count} - 0`,
        heroLabel: `${top.winner} Finals Wins vs ${top.loser}`,
        proofLine: top.scores.join(' · '),
        accentTone: 'danger',
        featuredClub: top.winner,
        secondaryClub: top.loser,
        chart: {
          type: 'bars',
          title: 'Most Cup Finals Beatdowns (Same Pair)',
          items: list.slice(0, 6).map((p, i) => ({
            label: `${p.winner} > ${p.loser}`,
            value: p.count,
            displayValue: `${p.count}×`,
            club: p.winner,
            tone: i === 0 ? 'primary' : 'neutral',
          })),
        },
        columns: [
          { key: 'winner', label: 'Owner', align: 'left' },
          { key: 'loser', label: 'Victim', align: 'left' },
          { key: 'count', label: 'Finals Won', align: 'right' },
          { key: 'seasons', label: 'Seasons', align: 'right' },
        ],
        rows: list.slice(0, 12).map((p, i) => ({
          rank: i + 1,
          club: p.winner,
          secondaryClub: p.loser,
          seasonIndex: p.seasons[p.seasons.length - 1] - 1,
          highlight: i === 0,
          cells: {
            winner: p.winner,
            loser: p.loser,
            count: `${p.count}×`,
            seasons: p.seasons.map((s) => `S${s}`).join(', '),
          },
        })),
        shareText: `Total Ownership: ${top.winner} has beaten ${top.loser} in ${top.count} cup finals (${top.scores.join(', ')}).`,
        relatedQueries: [
          `${top.winner} vs ${top.loser}`,
          'Most repeated cup final matchup',
          'Most one-sided cup rivalry',
        ],
      };
    },
  },

  // ===================== 2. CHAOS & BLOWOUTS =====================
  {
    id: 'biggest-final-blowout',
    prompt: 'Biggest cup final blowout ever',
    shortTitle: 'Biggest Final Massacre',
    category: 'chaos',
    keywords: [
      'blowout',
      'massacre',
      'thrashing',
      'biggest win',
      'largest margin',
      'demolition',
      'destroyed',
      'cup final margin',
    ],
    evaluate: (idx) => {
      const list = [...idx.finals].sort(
        (a, b) => b.margin - a.margin || b.totalGoals - a.totalGoals || b.seasonIndex - a.seasonIndex
      );
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'biggest-final-blowout',
        query: 'Biggest cup final blowout ever',
        category: 'chaos',
        categoryLabel: makeCategoryLabel('chaos'),
        banterHeadline: `${top.winner} turned the S${top.seasonIndex + 1} ${top.compLabel} Final into a mercy-rule crime scene.`,
        heroValue: `${top.wGoals} - ${top.lGoals}`,
        heroLabel: `+${top.margin} Goal Margin vs ${top.loser}`,
        proofLine: `Season ${top.seasonIndex + 1} · ${top.compLabel} Final · ${top.winner} def. ${top.loser}`,
        accentTone: 'primary',
        featuredClub: top.winner,
        secondaryClub: top.loser,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Largest Cup Final Winning Margins',
          items: list.slice(0, 6).map((f, i) => ({
            label: `S${f.seasonIndex + 1} ${f.winner}`,
            value: f.margin,
            displayValue: `${f.wGoals}-${f.lGoals}`,
            club: f.winner,
            tone: i === 0 ? 'primary' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'comp', label: 'Trophy', align: 'left' },
          { key: 'winner', label: 'Champion', align: 'left' },
          { key: 'score', label: 'Score', align: 'center' },
          { key: 'loser', label: 'Victim', align: 'left' },
          { key: 'margin', label: 'Margin', align: 'right' },
        ],
        rows: list.slice(0, 12).map((f, i) => ({
          rank: i + 1,
          club: f.winner,
          secondaryClub: f.loser,
          seasonIndex: f.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${f.seasonIndex + 1}`,
            comp: f.competition === 'ucl' ? 'WDC' : 'Le Mans',
            winner: f.winner,
            score: f.scoreLabel,
            loser: f.loser,
            margin: `+${f.margin}`,
          },
        })),
        shareText: `Biggest Final Massacre: ${top.winner} demolished ${top.loser} ${top.scoreLabel} in the S${top.seasonIndex + 1} ${top.compLabel} Final (+${top.margin} margin).`,
        relatedQueries: [
          'Highest scoring cup final ever',
          'Best single-season goal difference ever',
          'Biggest league title blowout',
        ],
      };
    },
  },
  {
    id: 'highest-scoring-final',
    prompt: 'Highest scoring cup final ever',
    shortTitle: 'Pure Goal-Fest Final',
    category: 'chaos',
    keywords: [
      'highest scoring',
      'most goals in a final',
      'goal fest',
      'goalfest',
      'crazy final',
      'thriller',
      'combined goals',
    ],
    evaluate: (idx) => {
      const list = [...idx.finals].sort(
        (a, b) => b.totalGoals - a.totalGoals || b.wGoals - a.wGoals || b.seasonIndex - a.seasonIndex
      );
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'highest-scoring-final',
        query: 'Highest scoring cup final ever',
        category: 'chaos',
        categoryLabel: makeCategoryLabel('chaos'),
        banterHeadline: `Defense was strictly optional in the S${top.seasonIndex + 1} ${top.compLabel} Final.`,
        heroValue: `${top.totalGoals} GOALS`,
        heroLabel: `${top.winner} ${top.scoreLabel} ${top.loser}`,
        proofLine: `Season ${top.seasonIndex + 1} · ${top.compLabel} Final · Highest-Scoring Decider`,
        accentTone: 'gold',
        featuredClub: top.winner,
        secondaryClub: top.loser,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Most Total Goals in a Cup Final',
          items: list.slice(0, 6).map((f, i) => ({
            label: `S${f.seasonIndex + 1} ${f.winner}`,
            value: f.totalGoals,
            displayValue: `${f.totalGoals} (${f.wGoals}-${f.lGoals})`,
            club: f.winner,
            tone: i === 0 ? 'gold' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'comp', label: 'Trophy', align: 'left' },
          { key: 'winner', label: 'Champion', align: 'left' },
          { key: 'score', label: 'Score', align: 'center' },
          { key: 'loser', label: 'Runner-Up', align: 'left' },
          { key: 'goals', label: 'Goals', align: 'right' },
        ],
        rows: list.slice(0, 12).map((f, i) => ({
          rank: i + 1,
          club: f.winner,
          secondaryClub: f.loser,
          seasonIndex: f.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${f.seasonIndex + 1}`,
            comp: f.competition === 'ucl' ? 'WDC' : 'Le Mans',
            winner: f.winner,
            score: f.scoreLabel,
            loser: f.loser,
            goals: f.totalGoals,
          },
        })),
        shareText: `Pure Goal-Fest: S${top.seasonIndex + 1} ${top.compLabel} Final saw ${top.totalGoals} total goals — ${top.winner} beat ${top.loser} ${top.scoreLabel}.`,
        relatedQueries: [
          'Biggest cup final blowout ever',
          'Who has the worst penalty shootout curse?',
          'Most repeated cup final matchup',
        ],
      };
    },
  },
  {
    id: 'worst-gd-season',
    prompt: 'Worst single-season goal difference ever',
    shortTitle: 'Worst Single-Season GD',
    category: 'chaos',
    keywords: [
      'worst gd',
      'worst goal difference',
      'lowest gd',
      'negative gd',
      'most conceded',
      'defensive disaster',
    ],
    evaluate: (idx) => {
      const list = [...idx.seasonRows].sort(
        (a, b) => a.gd - b.gd || a.pts - b.pts || b.seasonIndex - a.seasonIndex
      );
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'worst-gd-season',
        query: 'Worst single-season goal difference ever',
        category: 'chaos',
        categoryLabel: makeCategoryLabel('chaos'),
        banterHeadline: `${top.club} in S${top.seasonIndex + 1} turned defending into a purely theoretical concept.`,
        heroValue: formatGd(top.gd),
        heroLabel: `Goal Difference in S${top.seasonIndex + 1} (${top.league === 'premier' ? 'F1' : 'F2'})`,
        proofLine: `${top.w}W-${top.d}D-${top.l}L · ${top.pts} PTS · Finished ${formatOrdinal(top.pos)}`,
        accentTone: 'danger',
        featuredClub: top.club,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Worst Single-Season Goal Differences',
          items: list.slice(0, 6).map((r, i) => ({
            label: `${r.club} (S${r.seasonIndex + 1})`,
            value: Math.abs(r.gd),
            displayValue: formatGd(r.gd),
            club: r.club,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'tier', label: 'Tier', align: 'center' },
          { key: 'record', label: 'W-D-L', align: 'center' },
          { key: 'pts', label: 'PTS', align: 'right' },
          { key: 'gd', label: 'GD', align: 'right' },
        ],
        rows: list.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.club,
          seasonIndex: r.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${r.seasonIndex + 1}`,
            club: r.club,
            tier: r.league === 'premier' ? 'F1' : 'F2',
            record: `${r.w}-${r.d}-${r.l}`,
            pts: r.pts,
            gd: formatGd(r.gd),
          },
        })),
        shareText: `Worst Single-Season GD: ${top.club} posted ${formatGd(top.gd)} GD in S${top.seasonIndex + 1} (${top.w}-${top.d}-${top.l}, ${top.pts} pts).`,
        relatedQueries: [
          'Lowest points total in a single season',
          'Best single-season goal difference ever',
          'Who has the most dead-last wooden spoons?',
        ],
      };
    },
  },
  {
    id: 'best-gd-season',
    prompt: 'Best single-season goal difference ever',
    shortTitle: 'Most Merciless GD Season',
    category: 'chaos',
    keywords: [
      'best gd',
      'highest gd',
      'best goal difference',
      'most dominant season',
      'merciless',
    ],
    evaluate: (idx) => {
      const list = [...idx.seasonRows].sort(
        (a, b) => b.gd - a.gd || b.pts - a.pts || b.seasonIndex - a.seasonIndex
      );
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'best-gd-season',
        query: 'Best single-season goal difference ever',
        category: 'chaos',
        categoryLabel: makeCategoryLabel('chaos'),
        banterHeadline: `S${top.seasonIndex + 1} ${top.club} didn't just win games — they lapped the entire grid.`,
        heroValue: formatGd(top.gd),
        heroLabel: `Goal Difference in S${top.seasonIndex + 1} (${top.league === 'premier' ? 'F1' : 'F2'})`,
        proofLine: `${top.w}W-${top.d}D-${top.l}L · ${top.pts} PTS · Finished ${formatOrdinal(top.pos)}`,
        accentTone: 'promo',
        featuredClub: top.club,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Best Single-Season Goal Differences',
          items: list.slice(0, 6).map((r, i) => ({
            label: `${r.club} (S${r.seasonIndex + 1})`,
            value: Math.max(0, r.gd),
            displayValue: formatGd(r.gd),
            club: r.club,
            tone: i === 0 ? 'promo' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'tier', label: 'Tier', align: 'center' },
          { key: 'record', label: 'W-D-L', align: 'center' },
          { key: 'pts', label: 'PTS', align: 'right' },
          { key: 'gd', label: 'GD', align: 'right' },
        ],
        rows: list.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.club,
          seasonIndex: r.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${r.seasonIndex + 1}`,
            club: r.club,
            tier: r.league === 'premier' ? 'F1' : 'F2',
            record: `${r.w}-${r.d}-${r.l}`,
            pts: r.pts,
            gd: formatGd(r.gd),
          },
        })),
        shareText: `Most Merciless Season GD: ${top.club} racked up ${formatGd(top.gd)} GD in S${top.seasonIndex + 1} (${top.w}-${top.d}-${top.l}, ${top.pts} pts).`,
        relatedQueries: [
          'Highest points total in a single season',
          'Worst single-season goal difference ever',
          'Biggest league title blowout',
        ],
      };
    },
  },
  {
    id: 'yoyo-club',
    prompt: 'Who is the ultimate yo-yo club?',
    shortTitle: 'Ultimate Yo-Yo Club',
    category: 'chaos',
    keywords: [
      'yo-yo',
      'yoyo',
      'yo yo',
      'elevator',
      'bounce',
      'promoted and relegated',
      'up and down',
    ],
    evaluate: (idx) => {
      const misc = computeMiscStats(idx.state);
      const relMap = new Map(misc.relegations.map((r) => [r.name, r.total]));
      const proMap = new Map(misc.promotions.map((p) => [p.name, p.total]));
      const clubs = new Set([...relMap.keys(), ...proMap.keys()]);

      const list = Array.from(clubs)
        .map((club) => {
          const rels = relMap.get(club) ?? 0;
          const pros = proMap.get(club) ?? 0;
          const cycles = Math.min(rels, pros);
          const moves = rels + pros;
          return { club, rels, pros, cycles, moves };
        })
        .filter((c) => c.rels > 0 && c.pros > 0)
        .sort((a, b) => b.moves - a.moves || b.cycles - a.cycles);

      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'yoyo-club',
        query: 'Who is the ultimate yo-yo club?',
        category: 'chaos',
        categoryLabel: makeCategoryLabel('chaos'),
        banterHeadline: `${top.club} lives in the F1–F2 elevator: ${top.pros} promotions, ${top.rels} relegations.`,
        heroValue: `${top.moves} MOVES`,
        heroLabel: `${top.pros} Promotions + ${top.rels} Relegations`,
        proofLine: `${top.cycles} Full Up-and-Down Cycles · Too Good for F2, Allergic to Staying in F1`,
        accentTone: 'gold',
        featuredClub: top.club,
        chart: {
          type: 'bars',
          title: 'Most Total Tier Swaps (Promotions + Relegations)',
          items: list.slice(0, 6).map((c, i) => ({
            label: c.club,
            value: c.moves,
            displayValue: `${c.pros}↑ ${c.rels}↓`,
            club: c.club,
            tone: i === 0 ? 'gold' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'moves', label: 'Total Moves', align: 'right' },
          { key: 'pros', label: 'Promotions', align: 'right' },
          { key: 'rels', label: 'Relegations', align: 'right' },
          { key: 'cycles', label: 'Full Cycles', align: 'right' },
        ],
        rows: list.slice(0, 12).map((c, i) => ({
          rank: i + 1,
          club: c.club,
          highlight: i === 0,
          cells: {
            club: c.club,
            moves: c.moves,
            pros: c.pros,
            rels: c.rels,
            cycles: c.cycles,
          },
        })),
        shareText: `Ultimate Yo-Yo Club: ${top.club} has changed tiers ${top.moves} times (${top.pros} promotions, ${top.rels} relegations).`,
        relatedQueries: [
          'Who has been relegated the most times?',
          'Biggest single-season glow-up',
          'Biggest single-season collapse',
        ],
      };
    },
  },
  {
    id: 'biggest-glow-up',
    prompt: 'Biggest single-season glow-up',
    shortTitle: 'Biggest Season Glow-Up',
    category: 'chaos',
    keywords: [
      'glow up',
      'glow-up',
      'glowup',
      'biggest jump',
      'most improved',
      'comeback season',
      'surge',
      'turnaround',
    ],
    evaluate: (idx) => {
      const dyn = computeDynastiesAndEras(idx.state);
      const getPts = (club: string, sIdx: number): number | null => {
        const tbl = idx.state.fullTables?.[`premier_${sIdx}`];
        const row = tbl?.rows.find((r) => cleanClubName(r.club) === club);
        return row ? row.pts : null;
      };
      const list = dyn.biggestClimbs.map((s) => ({
        ...s,
        fromPts: getPts(s.club, s.fromSeasonIndex),
        toPts: getPts(s.club, s.toSeasonIndex),
      }));
      if (list.length === 0) return null;
      const top = list[0];
      const topPtsLine =
        top.fromPts !== null && top.toPts !== null
          ? `${top.fromPts} PTS → ${top.toPts} PTS · Steepest Single-Season Climb in F1`
          : `Steepest Single-Season Climb in F1`;

      return {
        id: 'biggest-glow-up',
        query: 'Biggest single-season glow-up',
        category: 'chaos',
        categoryLabel: makeCategoryLabel('chaos'),
        banterHeadline: `${top.club} woke up in S${top.toSeasonIndex + 1} and chose violence — jumping ${top.delta} places in one year.`,
        heroValue: `+${top.delta} POS`,
        heroLabel: `${formatOrdinal(top.fromPos)} (S${top.fromSeasonIndex + 1}) → ${formatOrdinal(top.toPos)} (S${top.toSeasonIndex + 1})`,
        proofLine: topPtsLine,
        accentTone: 'promo',
        featuredClub: top.club,
        featuredSeasonIndex: top.toSeasonIndex,
        chart: {
          type: 'bars',
          title: 'Biggest Year-Over-Year Position Jumps',
          items: list.slice(0, 6).map((s, i) => ({
            label: `${s.club} (S${s.toSeasonIndex + 1})`,
            value: s.delta,
            displayValue: `+${s.delta}`,
            club: s.club,
            tone: i === 0 ? 'promo' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'jump', label: 'Climb', align: 'right' },
          { key: 'from', label: 'From', align: 'center' },
          { key: 'to', label: 'To', align: 'center' },
          { key: 'pts', label: 'PTS Swing', align: 'right' },
        ],
        rows: list.slice(0, 12).map((s, i) => ({
          rank: i + 1,
          club: s.club,
          seasonIndex: s.toSeasonIndex,
          highlight: i === 0,
          cells: {
            club: s.club,
            jump: `+${s.delta}`,
            from: `S${s.fromSeasonIndex + 1} (${formatOrdinal(s.fromPos)})`,
            to: `S${s.toSeasonIndex + 1} (${formatOrdinal(s.toPos)})`,
            pts: s.fromPts !== null && s.toPts !== null ? `${s.fromPts} → ${s.toPts}` : '—',
          },
        })),
        shareText: `Biggest Glow-Up: ${top.club} soared +${top.delta} spots from ${formatOrdinal(top.fromPos)} in S${top.fromSeasonIndex + 1} to ${formatOrdinal(top.toPos)} in S${top.toSeasonIndex + 1}.`,
        relatedQueries: [
          'Biggest single-season collapse',
          'Who is the ultimate yo-yo club?',
          'Highest points total in a single season',
        ],
      };
    },
  },
  {
    id: 'biggest-collapse',
    prompt: 'Biggest single-season collapse',
    shortTitle: 'Biggest Season Collapse',
    category: 'chaos',
    keywords: [
      'collapse',
      'fall off',
      'falloff',
      'freefall',
      'biggest drop',
      'implosion',
      'crash',
      'downfall',
    ],
    evaluate: (idx) => {
      const dyn = computeDynastiesAndEras(idx.state);
      const getPts = (club: string, sIdx: number): number | null => {
        const tbl = idx.state.fullTables?.[`premier_${sIdx}`];
        const row = tbl?.rows.find((r) => cleanClubName(r.club) === club);
        return row ? row.pts : null;
      };
      const list = dyn.biggestDrops.map((s) => ({
        ...s,
        fromPts: getPts(s.club, s.fromSeasonIndex),
        toPts: getPts(s.club, s.toSeasonIndex),
      }));
      if (list.length === 0) return null;
      const top = list[0];
      const topPtsLine =
        top.fromPts !== null && top.toPts !== null
          ? `${top.fromPts} PTS → ${top.toPts} PTS · Steepest Year-Over-Year F1 Freefall`
          : `Steepest Year-Over-Year F1 Freefall`;

      return {
        id: 'biggest-collapse',
        query: 'Biggest single-season collapse',
        category: 'chaos',
        categoryLabel: makeCategoryLabel('chaos'),
        banterHeadline: `${top.club} forgot how to steer in S${top.toSeasonIndex + 1} and plunged ${Math.abs(top.delta)} places off a cliff.`,
        heroValue: `-${Math.abs(top.delta)} POS`,
        heroLabel: `${formatOrdinal(top.fromPos)} (S${top.fromSeasonIndex + 1}) → ${formatOrdinal(top.toPos)} (S${top.toSeasonIndex + 1})`,
        proofLine: topPtsLine,
        accentTone: 'danger',
        featuredClub: top.club,
        featuredSeasonIndex: top.toSeasonIndex,
        chart: {
          type: 'bars',
          title: 'Biggest Year-Over-Year Position Drops',
          items: list.slice(0, 6).map((s, i) => ({
            label: `${s.club} (S${s.toSeasonIndex + 1})`,
            value: Math.abs(s.delta),
            displayValue: `-${Math.abs(s.delta)}`,
            club: s.club,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'drop', label: 'Drop', align: 'right' },
          { key: 'from', label: 'From', align: 'center' },
          { key: 'to', label: 'To', align: 'center' },
          { key: 'pts', label: 'PTS Swing', align: 'right' },
        ],
        rows: list.slice(0, 12).map((s, i) => ({
          rank: i + 1,
          club: s.club,
          seasonIndex: s.toSeasonIndex,
          highlight: i === 0,
          cells: {
            club: s.club,
            drop: `-${Math.abs(s.delta)}`,
            from: `S${s.fromSeasonIndex + 1} (${formatOrdinal(s.fromPos)})`,
            to: `S${s.toSeasonIndex + 1} (${formatOrdinal(s.toPos)})`,
            pts: s.fromPts !== null && s.toPts !== null ? `${s.fromPts} → ${s.toPts}` : '—',
          },
        })),
        shareText: `Biggest Collapse: ${top.club} tumbled ${Math.abs(top.delta)} spots from ${formatOrdinal(top.fromPos)} in S${top.fromSeasonIndex + 1} to ${formatOrdinal(top.toPos)} in S${top.toSeasonIndex + 1}.`,
        relatedQueries: [
          'Biggest single-season glow-up',
          'Worst single-season goal difference ever',
          'Relegated with the most points ever',
        ],
      };
    },
  },

  // ===================== 3. STREAKS & DROUGHTS =====================
  {
    id: 'active-drought',
    prompt: 'Longest active trophy drought',
    shortTitle: 'Longest Active Drought',
    category: 'streaks',
    keywords: [
      'drought',
      'active drought',
      'longest drought',
      'dusty cabinet',
      'since last trophy',
      'wait for a trophy',
      'starving',
    ],
    evaluate: (idx) => {
      const dyn = computeDynastiesAndEras(idx.state);
      const compLabel = (c: string) =>
        c === 'elite' ? 'F1 Title' : c === 'heist' ? 'WDC Trophy' : c === 'sprunk' ? '24h Le Mans' : 'F2 Title';
      const list = dyn.droughts.filter((d) => !d.isCurrentHolder && d.seasonsSince > 0);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'active-drought',
        query: 'Longest active trophy drought',
        category: 'streaks',
        categoryLabel: makeCategoryLabel('streaks'),
        banterHeadline: `${top.club}'s trophy cabinet has cobwebs from Season ${top.lastMajorSeasonIndex + 1}.`,
        heroValue: `${top.seasonsSince} SZN`,
        heroLabel: 'Seasons Since Last Major Trophy',
        proofLine: `Last Trophy: S${top.lastMajorSeasonIndex + 1} (${compLabel(top.lastMajorCompetition)}) · ${top.totalMajorTitles} Career Majors`,
        accentTone: 'gold',
        featuredClub: top.club,
        featuredSeasonIndex: top.lastMajorSeasonIndex,
        chart: {
          type: 'bars',
          title: 'Longest Active Major Trophy Droughts (Seasons)',
          items: list.slice(0, 6).map((d, i) => ({
            label: d.club,
            value: d.seasonsSince,
            displayValue: `${d.seasonsSince} SZN`,
            club: d.club,
            tone: i === 0 ? 'gold' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'wait', label: 'Drought', align: 'right' },
          { key: 'last', label: 'Last Trophy', align: 'center' },
          { key: 'majors', label: 'Majors', align: 'right' },
        ],
        rows: list.slice(0, 12).map((d, i) => ({
          rank: i + 1,
          club: d.club,
          seasonIndex: d.lastMajorSeasonIndex,
          highlight: i === 0,
          cells: {
            club: d.club,
            wait: `${d.seasonsSince} SZN`,
            last: `S${d.lastMajorSeasonIndex + 1} ${compLabel(d.lastMajorCompetition)}`,
            majors: d.totalMajorTitles,
          },
        })),
        shareText: `Longest Active Drought: ${top.club} has gone ${top.seasonsSince} seasons without a major trophy (last won in S${top.lastMajorSeasonIndex + 1} — ${compLabel(top.lastMajorCompetition)}).`,
        relatedQueries: [
          'Longest trophy drought ever broken',
          'Most seasons played without a single major trophy',
          'Longest consecutive trophy streak',
        ],
      };
    },
  },
  {
    id: 'broken-drought',
    prompt: 'Longest trophy drought ever broken',
    shortTitle: 'Longest Drought Broken',
    category: 'streaks',
    keywords: [
      'drought broken',
      'ended drought',
      'longest wait',
      'comeback trophy',
      'between trophies',
    ],
    evaluate: (idx) => {
      const clubMajorMap = new Map<string, { seasonIndex: number; label: string }[]>();
      const pushMajor = (clubRaw: string | undefined, seasonIndex: number, label: string) => {
        const club = cleanClubName(clubRaw);
        if (!club) return;
        const arr = clubMajorMap.get(club) || [];
        arr.push({ seasonIndex, label });
        clubMajorMap.set(club, arr);
      };
      for (let i = 0; i < 100; i++) {
        pushMajor(idx.state.premierData[i]?.[1], i, 'F1 Title');
        pushMajor(idx.state.uclData[i]?.[1], i, 'WDC Trophy');
        pushMajor(idx.state.cupData[i]?.[1], i, '24h Le Mans');
      }

      const list: {
        club: string;
        wait: number;
        fromSeason: number;
        fromLabel: string;
        brokenSeason: number;
        brokenLabel: string;
        totalMajors: number;
      }[] = [];

      clubMajorMap.forEach((wins, club) => {
        const bySeason = new Map<number, string[]>();
        wins.forEach((w) => {
          const cur = bySeason.get(w.seasonIndex) || [];
          cur.push(w.label);
          bySeason.set(w.seasonIndex, cur);
        });
        const sortedSeasons = Array.from(bySeason.keys()).sort((a, b) => a - b);
        for (let k = 1; k < sortedSeasons.length; k++) {
          const prevS = sortedSeasons[k - 1];
          const nextS = sortedSeasons[k];
          const gap = nextS - prevS;
          if (gap >= 2) {
            list.push({
              club,
              wait: gap,
              fromSeason: prevS,
              fromLabel: (bySeason.get(prevS) || []).join(' + '),
              brokenSeason: nextS,
              brokenLabel: (bySeason.get(nextS) || []).join(' + '),
              totalMajors: wins.length,
            });
          }
        }
      });

      list.sort((a, b) => b.wait - a.wait || b.brokenSeason - a.brokenSeason);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'broken-drought',
        query: 'Longest trophy drought ever broken',
        category: 'streaks',
        categoryLabel: makeCategoryLabel('streaks'),
        banterHeadline: `${top.club} waited ${top.wait} seasons between trophies — and finally ended the curse in S${top.brokenSeason + 1}.`,
        heroValue: `${top.wait} SZN`,
        heroLabel: `Gap Between S${top.fromSeason + 1} & S${top.brokenSeason + 1}`,
        proofLine: `Ended With ${top.brokenLabel} · ${top.totalMajors} Total Majors`,
        accentTone: 'promo',
        featuredClub: top.club,
        featuredSeasonIndex: top.brokenSeason,
        chart: {
          type: 'bars',
          title: 'Longest Major Trophy Droughts Ever Broken',
          items: list.slice(0, 6).map((d, i) => ({
            label: d.club,
            value: d.wait,
            displayValue: `${d.wait} SZN`,
            club: d.club,
            tone: i === 0 ? 'promo' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'wait', label: 'Wait', align: 'right' },
          { key: 'from', label: 'Previous', align: 'center' },
          { key: 'broken', label: 'Broken In', align: 'center' },
        ],
        rows: list.slice(0, 12).map((d, i) => ({
          rank: i + 1,
          club: d.club,
          seasonIndex: d.brokenSeason,
          highlight: i === 0,
          cells: {
            club: d.club,
            wait: `${d.wait} SZN`,
            from: `S${d.fromSeason + 1}`,
            broken: `S${d.brokenSeason + 1} ${d.brokenLabel}`,
          },
        })),
        shareText: `Curse Broken: ${top.club} waited ${top.wait} seasons between major trophies (S${top.fromSeason + 1} → S${top.brokenSeason + 1}).`,
        relatedQueries: [
          'Longest active trophy drought',
          'Longest consecutive trophy streak',
          'Most seasons played without a single major trophy',
        ],
      };
    },
  },
  {
    id: 'title-streak',
    prompt: 'Longest consecutive trophy streak',
    shortTitle: 'Unstoppable Dynasty Streak',
    category: 'streaks',
    keywords: [
      'streak',
      'consecutive',
      'back to back',
      'three peat',
      'dynasty',
      'most titles in a row',
    ],
    evaluate: (idx) => {
      const dyn = computeDynastiesAndEras(idx.state);
      const list = dyn.allStreaks
        .filter((s) => s.competition === 'majorAny')
        .sort((a, b) => b.length - a.length || b.endSeason - a.endSeason);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'title-streak',
        query: 'Longest consecutive trophy streak',
        category: 'streaks',
        categoryLabel: makeCategoryLabel('streaks'),
        banterHeadline: `${top.club} treated silverware like a monthly subscription for ${top.length} straight seasons.`,
        heroValue: `${top.length} IN A ROW`,
        heroLabel: `Consecutive Seasons With a Major Trophy`,
        proofLine: `S${top.startSeason + 1} – S${top.endSeason + 1}${top.isActive ? ' · Streak Still Alive' : ''}`,
        accentTone: 'gold',
        featuredClub: top.club,
        featuredSeasonIndex: top.endSeason,
        chart: {
          type: 'bars',
          title: 'Longest Consecutive Major Trophy Streaks',
          items: list.slice(0, 6).map((s, i) => ({
            label: `${s.club} (S${s.startSeason + 1}–S${s.endSeason + 1})`,
            value: s.length,
            displayValue: `${s.length} SZN`,
            club: s.club,
            tone: i === 0 ? 'gold' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'len', label: 'Streak', align: 'right' },
          { key: 'span', label: 'Span', align: 'center' },
          { key: 'status', label: 'Status', align: 'right' },
        ],
        rows: list.slice(0, 12).map((s, i) => ({
          rank: i + 1,
          club: s.club,
          seasonIndex: s.endSeason,
          highlight: i === 0,
          cells: {
            club: s.club,
            len: `${s.length} SZN`,
            span: `S${s.startSeason + 1}–S${s.endSeason + 1}`,
            status: s.isActive ? 'ACTIVE' : 'ENDED',
          },
        })),
        shareText: `Dynasty Mode: ${top.club} won a major trophy in ${top.length} consecutive seasons (S${top.startSeason + 1}–S${top.endSeason + 1}).`,
        relatedQueries: [
          'Most multi-trophy seasons (doubles & trebles)',
          'Longest active trophy drought',
          'Best single-season goal difference ever',
        ],
      };
    },
  },
  {
    id: 'trophyless-veterans',
    prompt: 'Most seasons played without a single major trophy',
    shortTitle: 'Trophyless Veterans',
    category: 'streaks',
    keywords: [
      'trophyless',
      'no trophies',
      'never won a trophy',
      'empty cabinet',
      'most seasons without',
      'zero majors',
    ],
    evaluate: (idx) => {
      const allTime = computeAllTimeTables(idx.state, 'combined', 'all');
      const coefs = computeCoefficientRankings(idx.state);
      const majorMap = new Map(coefs.map((c) => [c.name, c.majorTotal]));

      const list = allTime.rows
        .filter((r) => (majorMap.get(r.club) ?? 0) === 0 && r.seasons > 0)
        .sort((a, b) => b.seasons - a.seasons || b.pts - a.pts);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'trophyless-veterans',
        query: 'Most seasons played without a single major trophy',
        category: 'streaks',
        categoryLabel: makeCategoryLabel('streaks'),
        banterHeadline: `${top.club} has logged ${top.seasons} campaigns of pure cardio and zero major trophies.`,
        heroValue: `${top.seasons} SZN`,
        heroLabel: 'Seasons Logged · 0 Major Trophies',
        proofLine: `${top.pts} Career PTS · Best Finish: ${top.bestPos ? formatOrdinal(top.bestPos) : '---'} · ${top.mp} Matches`,
        accentTone: 'danger',
        featuredClub: top.club,
        chart: {
          type: 'bars',
          title: 'Most Seasons Logged With Zero Major Trophies',
          items: list.slice(0, 6).map((r, i) => ({
            label: r.club,
            value: r.seasons,
            displayValue: `${r.seasons} SZN`,
            club: r.club,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'seasons', label: 'Seasons', align: 'right' },
          { key: 'pts', label: 'PTS', align: 'right' },
          { key: 'best', label: 'Best Pos', align: 'center' },
          { key: 'gd', label: 'GD', align: 'right' },
        ],
        rows: list.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.club,
          highlight: i === 0,
          cells: {
            club: r.club,
            seasons: r.seasons,
            pts: r.pts,
            best: r.bestPos ? formatOrdinal(r.bestPos) : '—',
            gd: formatGd(r.gd),
          },
        })),
        shareText: `Empty Cabinet Veterans: ${top.club} has competed in ${top.seasons} logged seasons (${top.pts} career pts) without a single major trophy.`,
        relatedQueries: [
          'Who is the biggest bridesmaid with the most runner-ups and zero major trophies?',
          'Longest active trophy drought',
          'Who are the biggest draw merchants?',
        ],
      };
    },
  },

  // ===================== 4. CUPS & PENALTIES =====================
  {
    id: 'penalty-kings',
    prompt: 'Who are the penalty shootout kings?',
    shortTitle: 'Ice-Cold Penalty Merchants',
    category: 'cups',
    keywords: [
      'penalty kings',
      'penalty merchant',
      'penalties won',
      'best at penalties',
      'shootout kings',
      'ice cold',
      'shootouts won',
    ],
    evaluate: (idx) => {
      const list = Array.from(idx.clubShootoutStats.values())
        .filter((c) => c.won > 0)
        .sort((a, b) => b.won - a.won || a.lost - b.lost);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'penalty-kings',
        query: 'Who are the penalty shootout kings?',
        category: 'cups',
        categoryLabel: makeCategoryLabel('cups'),
        banterHeadline: `${top.club} has ice water in their fuel lines whenever a knockout hits the spot.`,
        heroValue: `${top.won} WON`,
        heroLabel: `${top.won}-${top.lost} in Penalty Shootouts`,
        proofLine: `${Math.round((top.won / Math.max(1, top.played)) * 100)}% Shootout Win Rate · ${top.played} Shootouts Played`,
        accentTone: 'promo',
        featuredClub: top.club,
        chart: {
          type: 'bars',
          title: 'Most Penalty Shootouts Won',
          items: list.slice(0, 6).map((c, i) => ({
            label: c.club,
            value: c.won,
            displayValue: `${c.won}W-${c.lost}L`,
            club: c.club,
            tone: i === 0 ? 'promo' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'won', label: 'Pen W', align: 'right' },
          { key: 'lost', label: 'Pen L', align: 'right' },
          { key: 'played', label: 'Total', align: 'right' },
          { key: 'pct', label: 'Win %', align: 'right' },
        ],
        rows: list.slice(0, 12).map((c, i) => ({
          rank: i + 1,
          club: c.club,
          highlight: i === 0,
          cells: {
            club: c.club,
            won: c.won,
            lost: c.lost,
            played: c.played,
            pct: `${Math.round((c.won / Math.max(1, c.played)) * 100)}%`,
          },
        })),
        shareText: `Penalty Shootout Kings: ${top.club} is ${top.won}-${top.lost} (${Math.round((top.won / Math.max(1, top.played)) * 100)}%) from the spot.`,
        relatedQueries: [
          'Who has the worst penalty shootout curse?',
          'Most penalty shootouts played',
          'Cup merchants who win cups without league titles',
        ],
      };
    },
  },
  {
    id: 'most-shootouts',
    prompt: 'Most penalty shootouts played',
    shortTitle: 'Shootout Addicts',
    category: 'cups',
    keywords: [
      'most shootouts',
      'most penalties',
      'shootout addict',
      'drama',
      'heart attack',
    ],
    evaluate: (idx) => {
      const list = Array.from(idx.clubShootoutStats.values()).sort(
        (a, b) => b.played - a.played || b.won - a.won
      );
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'most-shootouts',
        query: 'Most penalty shootouts played',
        category: 'cups',
        categoryLabel: makeCategoryLabel('cups'),
        banterHeadline: `${top.club} refuses to finish a cup tie in 90 minutes.`,
        heroValue: `${top.played} PENS`,
        heroLabel: `${top.won}W – ${top.lost}L Across All Recorded Shootouts`,
        proofLine: `${idx.shootouts.length} Total Shootouts Archived · Latest in S${top.lastSeason + 1}`,
        accentTone: 'primary',
        featuredClub: top.club,
        chart: {
          type: 'bars',
          title: 'Most Penalty Shootouts Played',
          items: list.slice(0, 6).map((c, i) => ({
            label: c.club,
            value: c.played,
            displayValue: `${c.played} (${c.won}-${c.lost})`,
            club: c.club,
            tone: i === 0 ? 'primary' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'played', label: 'Played', align: 'right' },
          { key: 'won', label: 'Won', align: 'right' },
          { key: 'lost', label: 'Lost', align: 'right' },
          { key: 'pct', label: 'Win %', align: 'right' },
        ],
        rows: list.slice(0, 12).map((c, i) => ({
          rank: i + 1,
          club: c.club,
          highlight: i === 0,
          cells: {
            club: c.club,
            played: c.played,
            won: c.won,
            lost: c.lost,
            pct: `${Math.round((c.won / Math.max(1, c.played)) * 100)}%`,
          },
        })),
        shareText: `Shootout Addicts: ${top.club} has been dragged into ${top.played} penalty shootouts (${top.won}-${top.lost}).`,
        relatedQueries: [
          'Who are the penalty shootout kings?',
          'Who has the worst penalty shootout curse?',
          'Highest scoring cup final ever',
        ],
      };
    },
  },
  {
    id: 'cup-specialists',
    prompt: 'Cup merchants who win cups without league titles',
    shortTitle: 'Certified Cup Merchants',
    category: 'cups',
    keywords: [
      'cup merchant',
      'cup specialist',
      'giant killer',
      'knockout',
      'cups without league',
      'without winning the league',
      'cup team',
    ],
    evaluate: (idx) => {
      const rankings = computeCoefficientRankings(idx.state);
      const list = rankings
        .map((c) => ({
          club: c.name,
          cups: c.ucl + c.cup,
          ucl: c.ucl,
          leMans: c.cup,
          league: c.premier,
          cupShare: c.ucl + c.cup - c.premier,
        }))
        .filter((c) => c.cups > 0)
        .sort(
          (a, b) =>
            (a.league === 0 ? 1 : 0) - (b.league === 0 ? 1 : 0) === 0
              ? b.cups - a.cups || a.league - b.league
              : a.league === 0
              ? -1
              : 1
        );

      // Prefer clubs with cups > league titles, prioritizing 0 league titles with most cups
      const sorted = [...list].sort(
        (a, b) =>
          (b.league === 0 ? b.cups * 10 : b.cupShare) -
            (a.league === 0 ? a.cups * 10 : a.cupShare) || b.cups - a.cups
      );
      if (sorted.length === 0) return null;
      const top = sorted[0];

      return {
        id: 'cup-specialists',
        query: 'Cup merchants who win cups without league titles',
        category: 'cups',
        categoryLabel: makeCategoryLabel('cups'),
        banterHeadline:
          top.league === 0
            ? `${top.club} sleeps through the league schedule and turns into prime Senna in knockout cups.`
            : `${top.club} hoards ${top.cups} cup trophies compared to just ${top.league} F1 title${top.league === 1 ? '' : 's'}.`,
        heroValue: `${top.cups} CUPS`,
        heroLabel: `${top.league} F1 League Title${top.league === 1 ? '' : 's'} · ${top.ucl} WDC · ${top.leMans} Le Mans`,
        proofLine:
          top.league === 0
            ? 'Pure Knockout DNA · Zero League Titles Required'
            : `Cup-to-League Surplus: +${top.cups - top.league}`,
        accentTone: 'gold',
        featuredClub: top.club,
        chart: {
          type: 'bars',
          title: 'Top Cup Specialists (WDC + Le Mans Trophies)',
          items: sorted.slice(0, 6).map((c, i) => ({
            label: c.club,
            value: c.cups,
            displayValue: `${c.cups}C / ${c.league}L`,
            club: c.club,
            tone: i === 0 ? 'gold' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'cups', label: 'Cups', align: 'right' },
          { key: 'ucl', label: 'WDC', align: 'right' },
          { key: 'leMans', label: 'Le Mans', align: 'right' },
          { key: 'league', label: 'F1 Titles', align: 'right' },
        ],
        rows: sorted.slice(0, 12).map((c, i) => ({
          rank: i + 1,
          club: c.club,
          highlight: i === 0,
          cells: {
            club: c.club,
            cups: c.cups,
            ucl: c.ucl,
            leMans: c.leMans,
            league: c.league,
          },
        })),
        shareText: `Cup Merchant Alert: ${top.club} has won ${top.cups} cup trophies (${top.ucl} WDC, ${top.leMans} Le Mans) with ${top.league} F1 league titles.`,
        relatedQueries: [
          'Most multi-trophy seasons (doubles & trebles)',
          'Who are the penalty shootout kings?',
          'Who has bottled the most cup finals?',
        ],
      };
    },
  },
  {
    id: 'most-repeated-final',
    prompt: 'Most repeated cup final matchup',
    shortTitle: 'Run It Back Finals',
    category: 'cups',
    keywords: [
      'repeated final',
      'rematch',
      'run it back',
      'same final',
      'most played final',
      'classic final',
    ],
    evaluate: (idx) => {
      const map = new Map<
        string,
        {
          clubA: string;
          clubB: string;
          winsA: number;
          winsB: number;
          total: number;
          seasons: number[];
        }
      >();

      idx.finals.forEach((f) => {
        const [a, b] = [f.winner, f.loser].sort();
        const key = `${a}___${b}`;
        const cur = map.get(key) || {
          clubA: a,
          clubB: b,
          winsA: 0,
          winsB: 0,
          total: 0,
          seasons: [],
        };
        cur.total++;
        if (f.winner === a) cur.winsA++;
        else cur.winsB++;
        cur.seasons.push(f.seasonIndex + 1);
        map.set(key, cur);
      });

      const list = Array.from(map.values()).sort(
        (a, b) => b.total - a.total || Math.abs(b.winsA - b.winsB) - Math.abs(a.winsA - a.winsB)
      );
      if (list.length === 0) return null;
      const top = list[0];
      const leader = top.winsA >= top.winsB ? top.clubA : top.clubB;
      const trailer = top.winsA >= top.winsB ? top.clubB : top.clubA;
      const lw = Math.max(top.winsA, top.winsB);
      const tw = Math.min(top.winsA, top.winsB);

      return {
        id: 'most-repeated-final',
        query: 'Most repeated cup final matchup',
        category: 'cups',
        categoryLabel: makeCategoryLabel('cups'),
        banterHeadline: `${leader} and ${trailer} can't stop bumping into each other on final day.`,
        heroValue: `${top.total} FINALS`,
        heroLabel: `${leader} Leads ${lw}–${tw} vs ${trailer}`,
        proofLine: `Met in ${top.seasons.map((s) => `S${s}`).join(', ')}`,
        accentTone: 'primary',
        featuredClub: leader,
        secondaryClub: trailer,
        chart: {
          type: 'split',
          title: `Finals Split: ${leader} vs ${trailer}`,
          leftLabel: leader,
          leftValue: lw,
          rightLabel: trailer,
          rightValue: tw,
          leftClub: leader,
          rightClub: trailer,
        },
        columns: [
          { key: 'matchup', label: 'Rivalry', align: 'left' },
          { key: 'total', label: 'Finals', align: 'right' },
          { key: 'split', label: 'Series', align: 'center' },
          { key: 'seasons', label: 'Seasons', align: 'right' },
        ],
        rows: list.slice(0, 12).map((p, i) => {
          const lead = p.winsA >= p.winsB ? p.clubA : p.clubB;
          const trail = p.winsA >= p.winsB ? p.clubB : p.clubA;
          return {
            rank: i + 1,
            club: lead,
            secondaryClub: trail,
            highlight: i === 0,
            cells: {
              matchup: `${lead} vs ${trail}`,
              total: p.total,
              split: `${Math.max(p.winsA, p.winsB)}–${Math.min(p.winsA, p.winsB)}`,
              seasons: p.seasons.map((s) => `S${s}`).join(', '),
            },
          };
        }),
        shareText: `Most Repeated Final: ${leader} vs ${trailer} have clashed in ${top.total} cup finals (${leader} leads ${lw}-${tw}: ${top.seasons.map((s) => `S${s}`).join(', ')}).`,
        relatedQueries: [
          `${leader} vs ${trailer}`,
          'Most finals lost to the same opponent',
          'Most one-sided cup rivalry',
        ],
      };
    },
  },
  {
    id: 'most-onesided-rivalry',
    prompt: 'Most one-sided cup rivalry',
    shortTitle: 'Most One-Sided Rivalry',
    category: 'cups',
    keywords: [
      'one sided',
      'one-sided',
      'rivalry',
      'biggest dominance',
      'head to head',
      'h2h',
      'ownage',
    ],
    evaluate: (idx) => {
      const rivalries = detectTopRivalries(idx.state);
      const scored = rivalries
        .map((r) => {
          const h2h = computeClubH2H(idx.state, r.clubA, r.clubB);
          const diff = Math.abs(h2h.cupWinsA - h2h.cupWinsB);
          const leader = h2h.cupWinsA >= h2h.cupWinsB ? r.clubA : r.clubB;
          const loser = h2h.cupWinsA >= h2h.cupWinsB ? r.clubB : r.clubA;
          const w = Math.max(h2h.cupWinsA, h2h.cupWinsB);
          const l = Math.min(h2h.cupWinsA, h2h.cupWinsB);
          return {
            leader,
            loser,
            w,
            l,
            diff,
            meetings: h2h.cupMeetings.length,
            finals: h2h.finalsA + h2h.finalsB,
          };
        })
        .filter((x) => x.meetings >= 2 && x.diff > 0)
        .sort((a, b) => b.diff - a.diff || b.w - a.w || a.l - b.l);

      if (scored.length === 0) return null;
      const top = scored[0];

      return {
        id: 'most-onesided-rivalry',
        query: 'Most one-sided cup rivalry',
        category: 'cups',
        categoryLabel: makeCategoryLabel('cups'),
        banterHeadline: `This isn't a rivalry — ${top.leader} owns the deed to ${top.loser}'s garage.`,
        heroValue: `${top.w} - ${top.l}`,
        heroLabel: `${top.leader} Cup Record vs ${top.loser}`,
        proofLine: `${top.meetings} Cup Meetings · ${top.finals} Cup Finals · +${top.diff} Win Margin`,
        accentTone: 'primary',
        featuredClub: top.leader,
        secondaryClub: top.loser,
        chart: {
          type: 'split',
          title: `Cup Head-to-Head: ${top.leader} vs ${top.loser}`,
          leftLabel: top.leader,
          leftValue: top.w,
          rightLabel: top.loser,
          rightValue: top.l,
          leftClub: top.leader,
          rightClub: top.loser,
        },
        columns: [
          { key: 'leader', label: 'Owner', align: 'left' },
          { key: 'loser', label: 'Rival', align: 'left' },
          { key: 'record', label: 'Cup W-L', align: 'center' },
          { key: 'finals', label: 'Finals', align: 'right' },
          { key: 'gap', label: 'Gap', align: 'right' },
        ],
        rows: scored.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.leader,
          secondaryClub: r.loser,
          highlight: i === 0,
          cells: {
            leader: r.leader,
            loser: r.loser,
            record: `${r.w}–${r.l}`,
            finals: r.finals,
            gap: `+${r.diff}`,
          },
        })),
        shareText: `Not Even a Rivalry: ${top.leader} leads ${top.loser} ${top.w}-${top.l} across ${top.meetings} cup meetings.`,
        relatedQueries: [
          `${top.leader} vs ${top.loser}`,
          'Most repeated cup final matchup',
          'Most finals lost to the same opponent',
        ],
      };
    },
  },
  {
    id: 'multi-trophy-seasons',
    prompt: 'Most multi-trophy seasons (doubles & trebles)',
    shortTitle: 'Treble & Double Monsters',
    category: 'cups',
    keywords: [
      'treble',
      'double',
      'multi trophy',
      'clean sweep',
      'sweep',
      'haul',
    ],
    evaluate: (idx) => {
      const dyn = computeDynastiesAndEras(idx.state);
      const list = dyn.multiTrophySeasons;
      if (list.length === 0) return null;

      const compName = (c: string) =>
        c === 'elite' ? 'F1' : c === 'heist' ? 'WDC' : c === 'sprunk' ? 'Le Mans' : 'F2';

      const byClub = new Map<string, { club: string; total: number; trebles: number; doubles: number; seasons: string[] }>();
      list.forEach((m) => {
        const cur = byClub.get(m.club) || { club: m.club, total: 0, trebles: 0, doubles: 0, seasons: [] };
        cur.total++;
        const isTreble = m.majorCount >= 3 || m.haulTag === 'TREBLE' || m.haulTag === 'QUADRUPLE';
        if (isTreble) cur.trebles++;
        else cur.doubles++;
        cur.seasons.push(`S${m.seasonIndex + 1}${isTreble ? '★' : ''}`);
        byClub.set(m.club, cur);
      });

      const ranked = Array.from(byClub.values()).sort(
        (a, b) => b.trebles - a.trebles || b.total - a.total
      );
      const top = ranked[0];
      const topRun = list[0];

      return {
        id: 'multi-trophy-seasons',
        query: 'Most multi-trophy seasons (doubles & trebles)',
        category: 'cups',
        categoryLabel: makeCategoryLabel('cups'),
        banterHeadline:
          top.trebles > 0
            ? `${top.club} didn't leave a single crumb on the table — ${top.trebles} Treble${top.trebles === 1 ? '' : 's'} and ${top.doubles} Double${top.doubles === 1 ? '' : 's'}.`
            : `${top.club} leads the league with ${top.total} multi-trophy seasons.`,
        heroValue: top.trebles > 0 ? `${top.trebles} TREBLE${top.trebles === 1 ? '' : 'S'}` : `${top.total} DOUBLES`,
        heroLabel: `${top.total} Total Multi-Trophy Hauls by ${top.club}`,
        proofLine: `Haul Seasons: ${top.seasons.join(', ')} · Latest Big Sweep: ${topRun.club} S${topRun.seasonIndex + 1}`,
        accentTone: 'gold',
        featuredClub: top.club,
        featuredSeasonIndex: topRun.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Most Multi-Trophy Seasons (Doubles & Trebles)',
          items: ranked.slice(0, 6).map((c, i) => ({
            label: c.club,
            value: c.total,
            displayValue: c.trebles > 0 ? `${c.trebles}T / ${c.doubles}D` : `${c.doubles}D`,
            club: c.club,
            tone: i === 0 ? 'gold' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'tier', label: 'Haul', align: 'center' },
          { key: 'trophies', label: 'Trophies Won', align: 'left' },
        ],
        rows: list.slice(0, 12).map((m, i) => ({
          rank: i + 1,
          club: m.club,
          seasonIndex: m.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${m.seasonIndex + 1}`,
            club: m.club,
            tier: m.haulTag,
            trophies: m.competitions.map(compName).join(' + '),
          },
        })),
        shareText: `Silverware Sweepers: ${top.club} has ${top.trebles} Treble(s) and ${top.doubles} Double(s) (${top.seasons.join(', ')}).`,
        relatedQueries: [
          'Longest consecutive trophy streak',
          'Cup merchants who win cups without league titles',
          'Highest points total in a single season',
        ],
      };
    },
  },

  // ===================== 5. SEASON ANOMALIES =====================
  {
    id: 'unluckiest-relegation',
    prompt: 'Relegated with the most points ever',
    shortTitle: 'Unluckiest Relegation',
    category: 'anomalies',
    keywords: [
      'unluckiest',
      'relegated with most points',
      'most points relegated',
      'highest points relegated',
      'robbed',
      'too good to go down',
    ],
    evaluate: (idx) => {
      const list = idx.seasonRows
        .filter((r) => r.league === 'premier' && r.relegated && r.pts > 0)
        .sort((a, b) => b.pts - a.pts || b.gd - a.gd);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'unluckiest-relegation',
        query: 'Relegated with the most points ever',
        category: 'anomalies',
        categoryLabel: makeCategoryLabel('anomalies'),
        banterHeadline: `${top.club} put up ${top.pts} points in S${top.seasonIndex + 1} and STILL got thrown into the Drop Zone.`,
        heroValue: `${top.pts} PTS`,
        heroLabel: `Highest Points Total to Still Get Relegated (S${top.seasonIndex + 1})`,
        proofLine: `${top.w}W-${top.d}D-${top.l}L · ${formatGd(top.gd)} GD · Finished ${formatOrdinal(top.pos)}`,
        accentTone: 'danger',
        featuredClub: top.club,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Highest Points Totals That Still Got Relegated',
          items: list.slice(0, 6).map((r, i) => ({
            label: `${r.club} (S${r.seasonIndex + 1})`,
            value: r.pts,
            displayValue: `${r.pts} PTS`,
            club: r.club,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'pts', label: 'PTS', align: 'right' },
          { key: 'record', label: 'W-D-L', align: 'center' },
          { key: 'gd', label: 'GD', align: 'right' },
          { key: 'pos', label: 'Pos', align: 'center' },
        ],
        rows: list.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.club,
          seasonIndex: r.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${r.seasonIndex + 1}`,
            club: r.club,
            pts: r.pts,
            record: `${r.w}-${r.d}-${r.l}`,
            gd: formatGd(r.gd),
            pos: formatOrdinal(r.pos),
          },
        })),
        shareText: `Unluckiest Drop: ${top.club} collected ${top.pts} points (${top.w}-${top.d}-${top.l}, ${formatGd(top.gd)} GD) in S${top.seasonIndex + 1} and STILL got relegated.`,
        relatedQueries: [
          'Survived relegation with the fewest points ever',
          'Who has been relegated the most times?',
          'Lowest points total in a single season',
        ],
      };
    },
  },
  {
    id: 'luckiest-survival',
    prompt: 'Survived relegation with the fewest points ever',
    shortTitle: 'Great Escape Merchants',
    category: 'anomalies',
    keywords: [
      'luckiest',
      'survived',
      'great escape',
      'fewest points to survive',
      'barely survived',
      'lowest points safe',
      'stayed up',
    ],
    evaluate: (idx) => {
      const list = idx.seasonRows
        .filter((r) => r.league === 'premier' && r.fromFullTable && !r.relegated && r.mp > 0)
        .sort((a, b) => a.pts - b.pts || a.gd - b.gd);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'luckiest-survival',
        query: 'Survived relegation with the fewest points ever',
        category: 'anomalies',
        categoryLabel: makeCategoryLabel('anomalies'),
        banterHeadline: `${top.club} limped across the line with ${top.pts} points in S${top.seasonIndex + 1} and somehow kept their F1 seat.`,
        heroValue: `${top.pts} PTS`,
        heroLabel: `Lowest Points Total to Survive F1 (S${top.seasonIndex + 1})`,
        proofLine: `${top.w}W-${top.d}D-${top.l}L · ${formatGd(top.gd)} GD · Finished ${formatOrdinal(top.pos)} of ${top.totalTeams}`,
        accentTone: 'promo',
        featuredClub: top.club,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Lowest Points Totals That Still Survived F1',
          items: list.slice(0, 6).map((r, i) => ({
            label: `${r.club} (S${r.seasonIndex + 1})`,
            value: r.pts,
            displayValue: `${r.pts} PTS`,
            club: r.club,
            tone: i === 0 ? 'promo' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'pts', label: 'PTS', align: 'right' },
          { key: 'record', label: 'W-D-L', align: 'center' },
          { key: 'gd', label: 'GD', align: 'right' },
          { key: 'pos', label: 'Finish', align: 'center' },
        ],
        rows: list.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.club,
          seasonIndex: r.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${r.seasonIndex + 1}`,
            club: r.club,
            pts: r.pts,
            record: `${r.w}-${r.d}-${r.l}`,
            gd: formatGd(r.gd),
            pos: `${formatOrdinal(r.pos)}/${r.totalTeams}`,
          },
        })),
        shareText: `Great Escape: ${top.club} survived F1 in S${top.seasonIndex + 1} with just ${top.pts} points (${top.w}-${top.d}-${top.l}, ${formatGd(top.gd)} GD).`,
        relatedQueries: [
          'Relegated with the most points ever',
          'Who are the biggest draw merchants?',
          'Narrowest F1 title races',
        ],
      };
    },
  },
  {
    id: 'draw-merchants',
    prompt: 'Who are the biggest draw merchants?',
    shortTitle: 'Certified Draw Merchants',
    category: 'anomalies',
    keywords: [
      'draw merchant',
      'draws',
      'most draws',
      'stalemate',
      'ties',
      'boring',
      'parking the bus',
    ],
    evaluate: (idx) => {
      const allTime = computeAllTimeTables(idx.state, 'combined', 'all');
      const list = [...allTime.rows]
        .filter((r) => r.d > 0)
        .map((r) => ({
          ...r,
          drawPct: r.mp > 0 ? (r.d / r.mp) * 100 : 0,
        }))
        .sort((a, b) => b.d - a.d || b.drawPct - a.drawPct);

      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'draw-merchants',
        query: 'Who are the biggest draw merchants?',
        category: 'anomalies',
        categoryLabel: makeCategoryLabel('anomalies'),
        banterHeadline: `${top.club} never met a 1-1 draw they didn't fall in love with.`,
        heroValue: `${top.d} DRAWS`,
        heroLabel: `${top.drawPct.toFixed(1)}% Draw Rate Across ${top.mp} Matches`,
        proofLine: `${top.w}W-${top.d}D-${top.l}L · ${top.seasons} Logged Seasons`,
        accentTone: 'gold',
        featuredClub: top.club,
        chart: {
          type: 'bars',
          title: 'Most Career League Draws',
          items: list.slice(0, 6).map((r, i) => ({
            label: r.club,
            value: r.d,
            displayValue: `${r.d}D (${r.drawPct.toFixed(0)}%)`,
            club: r.club,
            tone: i === 0 ? 'gold' : 'neutral',
          })),
        },
        columns: [
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'draws', label: 'Draws', align: 'right' },
          { key: 'pct', label: 'Draw %', align: 'right' },
          { key: 'mp', label: 'MP', align: 'right' },
          { key: 'record', label: 'W-D-L', align: 'center' },
        ],
        rows: list.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.club,
          highlight: i === 0,
          cells: {
            club: r.club,
            draws: r.d,
            pct: `${r.drawPct.toFixed(1)}%`,
            mp: r.mp,
            record: `${r.w}-${r.d}-${r.l}`,
          },
        })),
        shareText: `Certified Draw Merchant: ${top.club} has racked up ${top.d} career draws (${top.drawPct.toFixed(1)}% of their ${top.mp} matches).`,
        relatedQueries: [
          'Lowest points total in a single season',
          'Most seasons played without a single major trophy',
          'Survived relegation with the fewest points ever',
        ],
      };
    },
  },
  {
    id: 'worst-points-season',
    prompt: 'Lowest points total in a single season',
    shortTitle: 'Hall of Shame Season',
    category: 'anomalies',
    keywords: [
      'lowest points',
      'worst points',
      'fewest points',
      'worst season',
      'hall of shame',
      'terrible season',
      'disaster season',
    ],
    evaluate: (idx) => {
      const list = idx.seasonRows
        .filter((r) => r.mp > 0)
        .sort((a, b) => a.pts - b.pts || a.gd - b.gd || b.mp - a.mp);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'worst-points-season',
        query: 'Lowest points total in a single season',
        category: 'anomalies',
        categoryLabel: makeCategoryLabel('anomalies'),
        banterHeadline: `S${top.seasonIndex + 1} ${top.club} put up ${top.pts} points in ${top.mp} games. Thoughts and prayers to their fans.`,
        heroValue: `${top.pts} PTS`,
        heroLabel: `Lowest Single-Season Points Tally (S${top.seasonIndex + 1} ${top.league === 'premier' ? 'F1' : 'F2'})`,
        proofLine: `${top.w}W-${top.d}D-${top.l}L · ${formatGd(top.gd)} GD · ${(top.pts / Math.max(1, top.mp)).toFixed(2)} PPG`,
        accentTone: 'danger',
        featuredClub: top.club,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Lowest Single-Season Points Totals',
          items: list.slice(0, 6).map((r, i) => ({
            label: `${r.club} (S${r.seasonIndex + 1})`,
            value: Math.max(1, r.pts),
            displayValue: `${r.pts} PTS`,
            club: r.club,
            tone: i === 0 ? 'danger' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'tier', label: 'Tier', align: 'center' },
          { key: 'pts', label: 'PTS', align: 'right' },
          { key: 'record', label: 'W-D-L', align: 'center' },
          { key: 'gd', label: 'GD', align: 'right' },
        ],
        rows: list.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.club,
          seasonIndex: r.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${r.seasonIndex + 1}`,
            club: r.club,
            tier: r.league === 'premier' ? 'F1' : 'F2',
            pts: r.pts,
            record: `${r.w}-${r.d}-${r.l}`,
            gd: formatGd(r.gd),
          },
        })),
        shareText: `Hall of Shame Season: ${top.club} finished S${top.seasonIndex + 1} with just ${top.pts} points (${top.w}-${top.d}-${top.l}, ${formatGd(top.gd)} GD).`,
        relatedQueries: [
          'Worst single-season goal difference ever',
          'Highest points total in a single season',
          'Unbeaten or winless league seasons',
        ],
      };
    },
  },
  {
    id: 'best-points-season',
    prompt: 'Highest points total in a single season',
    shortTitle: 'Greatest Points Haul',
    category: 'anomalies',
    keywords: [
      'highest points',
      'most points',
      'best season',
      'greatest season',
      'points record',
      'goat season',
    ],
    evaluate: (idx) => {
      const list = idx.seasonRows
        .filter((r) => r.pts > 0)
        .sort((a, b) => b.pts - a.pts || b.gd - a.gd);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'best-points-season',
        query: 'Highest points total in a single season',
        category: 'anomalies',
        categoryLabel: makeCategoryLabel('anomalies'),
        banterHeadline: `S${top.seasonIndex + 1} ${top.club} broke the speedometer with an all-time ${top.pts}-point blitz.`,
        heroValue: `${top.pts} PTS`,
        heroLabel: `All-Time Single-Season Record (S${top.seasonIndex + 1} ${top.league === 'premier' ? 'F1' : 'F2'})`,
        proofLine: `${top.w}W-${top.d}D-${top.l}L · ${formatGd(top.gd)} GD · ${(top.pts / Math.max(1, top.mp)).toFixed(2)} PPG`,
        accentTone: 'gold',
        featuredClub: top.club,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Highest Single-Season Points Hauls',
          items: list.slice(0, 6).map((r, i) => ({
            label: `${r.club} (S${r.seasonIndex + 1})`,
            value: r.pts,
            displayValue: `${r.pts} PTS`,
            club: r.club,
            tone: i === 0 ? 'gold' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'tier', label: 'Tier', align: 'center' },
          { key: 'pts', label: 'PTS', align: 'right' },
          { key: 'record', label: 'W-D-L', align: 'center' },
          { key: 'gd', label: 'GD', align: 'right' },
        ],
        rows: list.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.club,
          seasonIndex: r.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${r.seasonIndex + 1}`,
            club: r.club,
            tier: r.league === 'premier' ? 'F1' : 'F2',
            pts: r.pts,
            record: `${r.w}-${r.d}-${r.l}`,
            gd: formatGd(r.gd),
          },
        })),
        shareText: `Greatest Single-Season Haul: ${top.club} scored ${top.pts} points in S${top.seasonIndex + 1} (${top.w}-${top.d}-${top.l}, ${formatGd(top.gd)} GD).`,
        relatedQueries: [
          'Best single-season goal difference ever',
          'Biggest league title blowout',
          'Unbeaten or winless league seasons',
        ],
      };
    },
  },
  {
    id: 'narrowest-title-race',
    prompt: 'Narrowest F1 title races',
    shortTitle: 'Photo-Finish Title Races',
    category: 'anomalies',
    keywords: [
      'narrowest title',
      'closest title',
      'photo finish',
      'tiebreaker',
      'by 1 point',
      'closest league',
      'tightest title',
    ],
    evaluate: (idx) => {
      const races: {
        seasonIndex: number;
        champ: string;
        runner: string;
        champPts: number;
        runnerPts: number;
        champGd: number;
        runnerGd: number;
        gap: number;
      }[] = [];

      idx.state.premierData.forEach((row, sIdx) => {
        if (!row) return;
        const champ = cleanClubName(row[1], true);
        const runner = cleanClubName(row[8], true);
        const cPts = parseStatNumber(row[7]);
        const rPts = parseStatNumber(row[14]);
        if (!champ || !runner || cPts === null || rPts === null) return;
        races.push({
          seasonIndex: sIdx,
          champ,
          runner,
          champPts: cPts,
          runnerPts: rPts,
          champGd: parseStatNumber(row[6]) ?? 0,
          runnerGd: parseStatNumber(row[13]) ?? 0,
          gap: cPts - rPts,
        });
      });

      const list = races.sort(
        (a, b) => a.gap - b.gap || Math.abs(a.champGd - a.runnerGd) - Math.abs(b.champGd - b.runnerGd)
      );
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'narrowest-title-race',
        query: 'Narrowest F1 title races',
        category: 'anomalies',
        categoryLabel: makeCategoryLabel('anomalies'),
        banterHeadline:
          top.gap === 0
            ? `S${top.seasonIndex + 1} came down to pure Goal Difference — ${top.champ} edged ${top.runner} on tiebreak heartbreak.`
            : `${top.champ} pipped ${top.runner} by ${top.gap} point${top.gap === 1 ? '' : 's'} in S${top.seasonIndex + 1}.`,
        heroValue: top.gap === 0 ? 'GD TIE' : `${top.gap} PT${top.gap === 1 ? '' : 'S'}`,
        heroLabel: `${top.champ} (${top.champPts}) vs ${top.runner} (${top.runnerPts}) · S${top.seasonIndex + 1}`,
        proofLine:
          top.gap === 0
            ? `GD: ${formatGd(top.champGd)} vs ${formatGd(top.runnerGd)} · Closest Title Finish in History`
            : `Season ${top.seasonIndex + 1} · Narrowest F1 Championship Margin`,
        accentTone: 'primary',
        featuredClub: top.champ,
        secondaryClub: top.runner,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Closest F1 Title Margins (Points Gap)',
          items: list.slice(0, 6).map((r, i) => ({
            label: `S${r.seasonIndex + 1} ${r.champ}`,
            value: Math.max(0.25, r.gap),
            displayValue: r.gap === 0 ? 'GD TIE' : `+${r.gap} PTS`,
            club: r.champ,
            tone: i === 0 ? 'primary' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'champ', label: 'Champion', align: 'left' },
          { key: 'runner', label: 'Runner-Up', align: 'left' },
          { key: 'pts', label: 'Points', align: 'center' },
          { key: 'gap', label: 'Margin', align: 'right' },
        ],
        rows: list.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.champ,
          secondaryClub: r.runner,
          seasonIndex: r.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${r.seasonIndex + 1}`,
            champ: r.champ,
            runner: r.runner,
            pts: `${r.champPts} – ${r.runnerPts}`,
            gap: r.gap === 0 ? `GD (${formatGd(r.champGd)}/${formatGd(r.runnerGd)})` : `+${r.gap} PTS`,
          },
        })),
        shareText: `Photo Finish: S${top.seasonIndex + 1} F1 title saw ${top.champ} (${top.champPts} pts) edge ${top.runner} (${top.runnerPts} pts)${top.gap === 0 ? ` on GD (${formatGd(top.champGd)} vs ${formatGd(top.runnerGd)})` : ` by ${top.gap} pt(s)`}.`,
        relatedQueries: [
          'Biggest league title blowout',
          'Who is the biggest bridesmaid with the most runner-ups and zero major trophies?',
          'Relegated with the most points ever',
        ],
      };
    },
  },
  {
    id: 'biggest-title-blowout',
    prompt: 'Biggest league title blowout',
    shortTitle: 'League Title Steamroll',
    category: 'anomalies',
    keywords: [
      'title blowout',
      'biggest league margin',
      'largest title gap',
      'runaway champion',
      'steamroll',
      'walked the league',
    ],
    evaluate: (idx) => {
      const races: {
        seasonIndex: number;
        champ: string;
        runner: string;
        champPts: number;
        runnerPts: number;
        gap: number;
      }[] = [];

      idx.state.premierData.forEach((row, sIdx) => {
        if (!row) return;
        const champ = cleanClubName(row[1], true);
        const runner = cleanClubName(row[8], true);
        const cPts = parseStatNumber(row[7]);
        const rPts = parseStatNumber(row[14]);
        if (!champ || !runner || cPts === null || rPts === null) return;
        races.push({
          seasonIndex: sIdx,
          champ,
          runner,
          champPts: cPts,
          runnerPts: rPts,
          gap: cPts - rPts,
        });
      });

      const list = races.sort((a, b) => b.gap - a.gap || b.champPts - a.champPts);
      if (list.length === 0) return null;
      const top = list[0];

      return {
        id: 'biggest-title-blowout',
        query: 'Biggest league title blowout',
        category: 'anomalies',
        categoryLabel: makeCategoryLabel('anomalies'),
        banterHeadline: `${top.champ} wrapped up the S${top.seasonIndex + 1} title so early they could have sat out the final month.`,
        heroValue: `+${top.gap} PTS`,
        heroLabel: `Title Margin Over ${top.runner} in S${top.seasonIndex + 1}`,
        proofLine: `${top.champ} (${top.champPts} PTS) vs ${top.runner} (${top.runnerPts} PTS)`,
        accentTone: 'gold',
        featuredClub: top.champ,
        secondaryClub: top.runner,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Biggest F1 Title Winning Margins',
          items: list.slice(0, 6).map((r, i) => ({
            label: `S${r.seasonIndex + 1} ${r.champ}`,
            value: r.gap,
            displayValue: `+${r.gap} PTS`,
            club: r.champ,
            tone: i === 0 ? 'gold' : 'neutral',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'champ', label: 'Champion', align: 'left' },
          { key: 'runner', label: 'Runner-Up', align: 'left' },
          { key: 'pts', label: 'Points', align: 'center' },
          { key: 'gap', label: 'Gap', align: 'right' },
        ],
        rows: list.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.champ,
          secondaryClub: r.runner,
          seasonIndex: r.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${r.seasonIndex + 1}`,
            champ: r.champ,
            runner: r.runner,
            pts: `${r.champPts} – ${r.runnerPts}`,
            gap: `+${r.gap} PTS`,
          },
        })),
        shareText: `Runaway Champion: ${top.champ} crushed the S${top.seasonIndex + 1} F1 field by +${top.gap} points over ${top.runner} (${top.champPts} vs ${top.runnerPts}).`,
        relatedQueries: [
          'Narrowest F1 title races',
          'Highest points total in a single season',
          'Biggest cup final blowout ever',
        ],
      };
    },
  },
  {
    id: 'invincible-or-winless',
    prompt: 'Unbeaten or winless league seasons',
    shortTitle: 'Invincibles & Winless',
    category: 'anomalies',
    keywords: [
      'invincible',
      'unbeaten',
      'undefeated',
      'zero losses',
      '0 losses',
      'winless',
      'zero wins',
      '0 wins',
    ],
    evaluate: (idx) => {
      const invincibles = idx.seasonRows
        .filter((r) => r.mp >= 5 && r.l === 0)
        .sort((a, b) => b.pts - a.pts || b.gd - a.gd);
      const winless = idx.seasonRows
        .filter((r) => r.mp >= 5 && r.w === 0)
        .sort((a, b) => a.pts - b.pts || a.gd - b.gd);

      const combined = [
        ...invincibles.map((r) => ({ ...r, tag: 'INVINCIBLE (0L)' })),
        ...winless.map((r) => ({ ...r, tag: 'WINLESS (0W)' })),
      ];
      if (combined.length === 0) return null;

      const top = combined[0];
      const isInvincible = top.tag.startsWith('INVINCIBLE');

      return {
        id: 'invincible-or-winless',
        query: 'Unbeaten or winless league seasons',
        category: 'anomalies',
        categoryLabel: makeCategoryLabel('anomalies'),
        banterHeadline: isInvincible
          ? `${top.club} went completely untouched in S${top.seasonIndex + 1}: ${top.w} wins, ${top.d} draws, ZERO losses.`
          : `${top.club} went an entire ${top.mp}-match campaign in S${top.seasonIndex + 1} without winning once.`,
        heroValue: isInvincible ? `${top.w}-${top.d}-0` : `0-${top.d}-${top.l}`,
        heroLabel: `${invincibles.length} Invincible · ${winless.length} Winless Seasons Archived`,
        proofLine: `S${top.seasonIndex + 1} ${top.league === 'premier' ? 'F1' : 'F2'} · ${top.pts} PTS · ${formatGd(top.gd)} GD`,
        accentTone: isInvincible ? 'promo' : 'danger',
        featuredClub: top.club,
        featuredSeasonIndex: top.seasonIndex,
        chart: {
          type: 'bars',
          title: 'Zero-Loss & Zero-Win League Campaigns',
          items: combined.slice(0, 6).map((r) => ({
            label: `${r.club} (S${r.seasonIndex + 1})`,
            value: Math.max(1, r.pts),
            displayValue: `${r.w}-${r.d}-${r.l}`,
            club: r.club,
            tone: r.l === 0 ? 'promo' : 'danger',
          })),
        },
        columns: [
          { key: 'szn', label: 'SZN', align: 'center' },
          { key: 'club', label: 'Constructor', align: 'left' },
          { key: 'badge', label: 'Anomaly', align: 'center' },
          { key: 'record', label: 'W-D-L', align: 'center' },
          { key: 'pts', label: 'PTS', align: 'right' },
          { key: 'gd', label: 'GD', align: 'right' },
        ],
        rows: combined.slice(0, 12).map((r, i) => ({
          rank: i + 1,
          club: r.club,
          seasonIndex: r.seasonIndex,
          highlight: i === 0,
          cells: {
            szn: `S${r.seasonIndex + 1}`,
            club: r.club,
            badge: r.tag,
            record: `${r.w}-${r.d}-${r.l}`,
            pts: r.pts,
            gd: formatGd(r.gd),
          },
        })),
        shareText: isInvincible
          ? `Invincible Campaign: ${top.club} went ${top.w}-${top.d}-0 (${top.pts} pts, ${formatGd(top.gd)} GD) in S${top.seasonIndex + 1}!`
          : `Winless Nightmare: ${top.club} went 0-${top.d}-${top.l} (${top.pts} pts) in S${top.seasonIndex + 1}.`,
        relatedQueries: [
          'Highest points total in a single season',
          'Lowest points total in a single season',
          'Worst single-season goal difference ever',
        ],
      };
    },
  },
];

function buildPromptPresets(idx: StatMuseIndex): StatMusePromptPreset[] {
  return TEMPLATES.map((tpl) => {
    const res = tpl.evaluate(idx);
    return {
      id: tpl.id,
      prompt: tpl.prompt,
      shortTitle: tpl.shortTitle,
      category: tpl.category,
      keywords: tpl.keywords,
      previewValue: res ? res.heroValue : '—',
      previewSub: res
        ? res.featuredClub
          ? `${res.featuredClub}${res.secondaryClub ? ` vs ${res.secondaryClub}` : ''}`
          : res.heroLabel
        : 'Needs more archive data',
      hasData: Boolean(res),
    };
  });
}

// ---------------------------------------------------------------------------
// Dynamic Club, Rivalry & Season Answer Builders (Zero Dead Ends)
// ---------------------------------------------------------------------------

function buildClubSnapshotAnswer(
  idx: StatMuseIndex,
  club: string,
  originalQuery: string
): StatMuseAnswer {
  const history = computeClubHistory(idx.state, club);
  const coefEntry = computeCoefficientRankings(idx.state).find((c) => c.name === club);
  const allTime = computeAllTimeTables(idx.state, 'combined', 'all').rows.find(
    (r) => r.club === club
  );
  const finalsStats = idx.clubFinalsStats.get(club);
  const penStats = idx.clubShootoutStats.get(club);

  const majorTotal = coefEntry?.majorTotal ?? 0;
  const runnerUps =
    (coefEntry?.prem2nd ?? 0) + (coefEntry?.ucl2nd ?? 0) + (coefEntry?.cup2nd ?? 0);
  const rels = history.rels;
  const pros = history.promotions;

  let banterHeadline = `${club} has left their mark across ${history.timeline.length} logged season milestones.`;
  let accentTone: StatMuseAccentTone = 'primary';

  if (majorTotal >= 5) {
    banterHeadline = `${club} is certified paddock royalty with ${majorTotal} major trophies in the vault.`;
    accentTone = 'gold';
  } else if (majorTotal === 0 && runnerUps >= 2) {
    banterHeadline = `${club} has ${runnerUps} runner-up finishes and zero major trophies. Brutal.`;
    accentTone = 'danger';
  } else if (rels >= 3 && pros >= 2) {
    banterHeadline = `${club} treats the F1–F2 boundary like a revolving door (${pros} promotions, ${rels} drops).`;
    accentTone = 'gold';
  } else if (majorTotal === 0 && rels >= 2) {
    banterHeadline = `${club} has survived ${rels} relegations and is still hunting their first major trophy.`;
    accentTone = 'danger';
  } else if (majorTotal >= 1) {
    banterHeadline = `${club} owns ${majorTotal} major trophy${majorTotal === 1 ? '' : 's'} and a ${formatMoneyGained(coefEntry?.coefficient ?? 0)} valuation.`;
    accentTone = 'promo';
  }

  const statBars = [
    { label: 'Major Trophies', value: majorTotal, displayValue: String(majorTotal), tone: 'gold' as const },
    { label: 'Runner-Ups', value: runnerUps, displayValue: String(runnerUps), tone: 'neutral' as const },
    { label: 'Promotions', value: pros, displayValue: String(pros), tone: 'promo' as const },
    { label: 'Relegations', value: rels, displayValue: String(rels), tone: 'danger' as const },
    {
      label: 'Finals W-L',
      value: finalsStats?.played ?? 0,
      displayValue: finalsStats ? `${finalsStats.won}-${finalsStats.lost}` : '0-0',
      tone: 'primary' as const,
    },
  ];

  const rows: StatMuseTableRow[] = [
    {
      cells: { metric: 'Major Trophies', value: `${majorTotal} (${coefEntry?.premier ?? 0} F1 · ${coefEntry?.ucl ?? 0} WDC · ${coefEntry?.cup ?? 0} Le Mans)` },
      highlight: majorTotal > 0,
    },
    {
      cells: { metric: 'Valuation', value: formatMoneyGained(coefEntry?.coefficient ?? 0) },
    },
    {
      cells: { metric: 'Runner-Up Finishes', value: `${runnerUps} (${coefEntry?.prem2nd ?? 0} F1 · ${coefEntry?.ucl2nd ?? 0} WDC · ${coefEntry?.cup2nd ?? 0} Le Mans)` },
    },
    {
      cells: {
        metric: 'Cup Finals Record',
        value: finalsStats ? `${finalsStats.won}-${finalsStats.lost} (${finalsStats.played} played)` : 'No finals yet',
      },
    },
    {
      cells: {
        metric: 'Penalty Shootouts',
        value: penStats ? `${penStats.won}-${penStats.lost} (${penStats.played} shootouts)` : 'No shootouts logged',
      },
    },
    {
      cells: { metric: 'Promotions / Relegations', value: `${pros} Promoted · ${rels} Relegated` },
    },
  ];

  if (allTime) {
    rows.push({
      cells: {
        metric: 'All-Time League Ledger',
        value: `${allTime.w}W-${allTime.d}D-${allTime.l}L · ${allTime.pts} PTS · ${formatGd(allTime.gd)} GD`,
      },
    });
  }

  return {
    id: `club_${club}`,
    query: originalQuery,
    category: 'club',
    categoryLabel: 'Constructor Snapshot',
    banterHeadline,
    heroValue: majorTotal > 0 ? `${majorTotal} MAJORS` : formatMoneyGained(coefEntry?.coefficient ?? 0),
    heroLabel: `${club} All-Time Receipt`,
    proofLine: `${formatMoneyGained(coefEntry?.coefficient ?? 0)} Valuation · ${runnerUps} Runner-Ups · ${rels} Drops`,
    accentTone,
    featuredClub: club,
    chart: {
      type: 'bars',
      title: `${club} Career Breakdown`,
      items: statBars,
    },
    columns: [
      { key: 'metric', label: 'Stat Category', align: 'left' },
      { key: 'value', label: 'Archive Receipt', align: 'right' },
    ],
    rows,
    shareText: `${club} StatMuse Receipt: ${majorTotal} majors (${coefEntry?.premier ?? 0} F1, ${coefEntry?.ucl ?? 0} WDC, ${coefEntry?.cup ?? 0} Le Mans), ${runnerUps} runner-ups, ${rels} relegations, ${formatMoneyGained(coefEntry?.coefficient ?? 0)} valuation.`,
    relatedQueries: [
      'Who has bottled the most cup finals?',
      'Longest active trophy drought',
      'Who is the ultimate yo-yo club?',
    ],
  };
}

function buildRivalryAnswer(
  idx: StatMuseIndex,
  clubA: string,
  clubB: string,
  originalQuery: string
): StatMuseAnswer {
  const h2h = computeClubH2H(idx.state, clubA, clubB);
  const wA = h2h.cupWinsA;
  const wB = h2h.cupWinsB;
  const leader = wA >= wB ? clubA : clubB;
  const trailer = wA >= wB ? clubB : clubA;
  const leadW = Math.max(wA, wB);
  const trailW = Math.min(wA, wB);

  const finalsCount = h2h.finalsA + h2h.finalsB;
  let banterHeadline = `${clubA} and ${clubB} are deadlocked — somebody needs to break the tie.`;
  if (h2h.cupMeetings.length === 0) {
    const f1Lead =
      h2h.eliteHigherA > h2h.eliteHigherB
        ? `${clubA} has finished ahead in ${h2h.eliteHigherA} of ${h2h.eliteHigherA + h2h.eliteHigherB} shared F1 seasons.`
        : h2h.eliteHigherB > h2h.eliteHigherA
        ? `${clubB} has finished ahead in ${h2h.eliteHigherB} of ${h2h.eliteHigherA + h2h.eliteHigherB} shared F1 seasons.`
        : `${clubA} and ${clubB} haven't settled things in a knockout cup yet.`;
    banterHeadline = f1Lead;
  } else if (leadW > trailW) {
    banterHeadline =
      trailW === 0
        ? `${leader} has a spotless ${leadW}-0 stranglehold over ${trailer} in knockout cups.`
        : `${leader} holds the upper hand over ${trailer} (${leadW}–${trailW}) when trophies are on the line.`;
  }

  return {
    id: `rivalry_${clubA}_${clubB}`,
    query: originalQuery,
    category: 'rivalry',
    categoryLabel: 'Head-to-Head Receipt',
    banterHeadline,
    heroValue:
      h2h.cupMeetings.length > 0
        ? `${wA} - ${wB}`
        : `${h2h.eliteHigherA} - ${h2h.eliteHigherB}`,
    heroLabel:
      h2h.cupMeetings.length > 0
        ? `Cup Meetings (${clubA} vs ${clubB})`
        : `Shared F1 Higher Finishes (${clubA} vs ${clubB})`,
    proofLine: `${h2h.cupMeetings.length} Cup Clashes · ${finalsCount} Cup Finals · ${h2h.sharedSeasons.length} Shared League Seasons`,
    accentTone: wA === wB ? 'gold' : 'primary',
    featuredClub: leader,
    secondaryClub: trailer,
    chart: {
      type: 'split',
      title:
        h2h.cupMeetings.length > 0
          ? `Knockout Cup Record`
          : `Shared F1 Season Finishes Ahead`,
      leftLabel: clubA,
      leftValue: h2h.cupMeetings.length > 0 ? wA : h2h.eliteHigherA,
      rightLabel: clubB,
      rightValue: h2h.cupMeetings.length > 0 ? wB : h2h.eliteHigherB,
      leftClub: clubA,
      rightClub: clubB,
    },
    columns: [
      { key: 'szn', label: 'SZN', align: 'center' },
      { key: 'comp', label: 'Stage', align: 'left' },
      { key: 'winner', label: 'Winner', align: 'left' },
      { key: 'score', label: 'Score', align: 'right' },
    ],
    rows:
      h2h.cupMeetings.length > 0
        ? h2h.cupMeetings.map((m, i) => ({
            rank: i + 1,
            club: m.winner === 'A' ? clubA : m.winner === 'B' ? clubB : undefined,
            seasonIndex: m.seasonIndex,
            highlight: m.roundCode === 'F',
            cells: {
              szn: `S${m.seasonIndex + 1}`,
              comp: `${m.competition === 'ucl' ? 'WDC' : 'Le Mans'} ${m.roundLabel}`,
              winner: m.winner === 'A' ? clubA : m.winner === 'B' ? clubB : 'DRAW',
              score: m.displayScore,
            },
          }))
        : h2h.sharedSeasons.slice(0, 10).map((s, i) => ({
            rank: i + 1,
            club: s.higher === 'A' ? clubA : s.higher === 'B' ? clubB : undefined,
            seasonIndex: s.seasonIndex,
            cells: {
              szn: `S${s.seasonIndex + 1}`,
              comp: s.tier === 'premier' ? 'F1 League' : 'F2 League',
              winner: s.higher === 'A' ? clubA : clubB,
              score: `${formatOrdinal(s.posA)} (${s.ptsA}) vs ${formatOrdinal(s.posB)} (${s.ptsB})`,
            },
          })),
    shareText: `H2H Receipt: ${clubA} vs ${clubB} — ${wA}-${wB} in cup meetings (${finalsCount} finals) · ${h2h.eliteHigherA}-${h2h.eliteHigherB} in shared F1 seasons.`,
    relatedQueries: [
      'Most one-sided cup rivalry',
      'Most repeated cup final matchup',
      `Tell me about ${clubA}`,
      `Tell me about ${clubB}`,
    ],
  };
}

function buildSeasonSnapshotAnswer(
  idx: StatMuseIndex,
  seasonIndex: number,
  originalQuery: string
): StatMuseAnswer {
  const sNum = seasonIndex + 1;
  const premRow = idx.state.premierData[seasonIndex];
  const champRow = idx.state.championshipData[seasonIndex];
  const relRow = idx.state.relegationData[seasonIndex];
  const uclRow = idx.state.uclData[seasonIndex];
  const cupRow = idx.state.cupData[seasonIndex];

  const f1Winner = cleanClubName(premRow?.[1], true) ?? '—';
  const f1Pts = premRow?.[7] || '—';
  const wdcWinner = cleanClubName(uclRow?.[1], true) ?? '—';
  const lmWinner = cleanClubName(cupRow?.[1], true) ?? '—';
  const f2Winner = cleanClubName(champRow?.[1], true) ?? '—';
  const deadLast = cleanClubName(relRow?.[15], true) ?? '—';

  const sFinals = idx.finals.filter((f) => f.seasonIndex === seasonIndex);
  const sLeagueRows = idx.seasonRows.filter(
    (r) => r.seasonIndex === seasonIndex && r.league === 'premier'
  );
  const worstGdRow = [...sLeagueRows].sort((a, b) => a.gd - b.gd)[0];

  const rows: StatMuseTableRow[] = [
    {
      club: f1Winner !== '—' ? f1Winner : undefined,
      seasonIndex,
      highlight: true,
      cells: { honor: 'F1 World Champion', club: f1Winner, detail: `${f1Pts} PTS` },
    },
    {
      club: wdcWinner !== '—' ? wdcWinner : undefined,
      seasonIndex,
      cells: {
        honor: 'WDC Trophy',
        club: wdcWinner,
        detail: sFinals.find((f) => f.competition === 'ucl')?.scoreLabel ?? '—',
      },
    },
    {
      club: lmWinner !== '—' ? lmWinner : undefined,
      seasonIndex,
      cells: {
        honor: '24h of Le Mans',
        club: lmWinner,
        detail: sFinals.find((f) => f.competition === 'cup')?.scoreLabel ?? '—',
      },
    },
    {
      club: f2Winner !== '—' ? f2Winner : undefined,
      seasonIndex,
      cells: { honor: 'F2 Champion', club: f2Winner, detail: champRow?.[7] ? `${champRow[7]} PTS` : 'Promoted' },
    },
    {
      club: deadLast !== '—' ? deadLast : undefined,
      seasonIndex,
      cells: {
        honor: 'F1 Wooden Spoon',
        club: deadLast,
        detail: worstGdRow ? `${worstGdRow.pts} PTS (${formatGd(worstGdRow.gd)} GD)` : 'Dead Last',
      },
    },
  ];

  return {
    id: `season_${seasonIndex}`,
    query: originalQuery,
    category: 'season',
    categoryLabel: `Season ${sNum} Recap`,
    banterHeadline:
      f1Winner !== '—'
        ? `Season ${sNum} belonged to ${f1Winner}${deadLast !== '—' ? ` while ${deadLast} held up the wooden spoon.` : '.'}`
        : `Season ${sNum} archive receipt.`,
    heroValue: `S${sNum}`,
    heroLabel: f1Winner !== '—' ? `F1 Champion: ${f1Winner} (${f1Pts} PTS)` : `Season ${sNum} Summary`,
    proofLine: `WDC: ${wdcWinner} · Le Mans: ${lmWinner} · F2: ${f2Winner}`,
    accentTone: 'gold',
    featuredClub: f1Winner !== '—' ? f1Winner : undefined,
    featuredSeasonIndex: seasonIndex,
    columns: [
      { key: 'honor', label: 'Headline', align: 'left' },
      { key: 'club', label: 'Constructor', align: 'left' },
      { key: 'detail', label: 'Detail', align: 'right' },
    ],
    rows,
    shareText: `Season ${sNum} Receipt — F1: ${f1Winner} (${f1Pts} pts) | WDC: ${wdcWinner} | Le Mans: ${lmWinner} | F2: ${f2Winner} | Wooden Spoon: ${deadLast}.`,
    relatedQueries: [
      'Narrowest F1 title races',
      'Biggest cup final blowout ever',
      'Highest points total in a single season',
    ],
  };
}

// ---------------------------------------------------------------------------
// Natural-Language Parser & Fuzzy Club Matcher
// ---------------------------------------------------------------------------

function findMentionedClubs(query: string, allClubs: string[]): string[] {
  const qNorm = normText(query);
  if (!qNorm) return [];

  // Sort longer club names first so substrings don't shadow full names
  const sorted = [...allClubs].sort((a, b) => b.length - a.length);
  const found: { club: string; pos: number }[] = [];
  let remaining = qNorm;

  for (const club of sorted) {
    const cNorm = normText(club);
    if (cNorm.length < 2) continue;
    const escaped = cNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`);
    const match = re.exec(remaining);
    if (match) {
      found.push({ club, pos: qNorm.indexOf(cNorm) });
      remaining = remaining.replace(re, ' ');
    }
  }

  // Fallback partial token match for unique club keywords (length >= 4) if <2 found
  if (found.length === 0) {
    const tokens = qNorm
      .split(' ')
      .filter(
        (t) =>
          t.length >= 4 &&
          ![
            'MOST',
            'BEST',
            'WORST',
            'BIGGEST',
            'LONGEST',
            'WHO',
            'WHAT',
            'WITH',
            'WITHOUT',
            'EVER',
            'SEASON',
            'SEASONS',
            'TITLE',
            'TITLES',
            'TROPHY',
            'TROPHIES',
            'FINAL',
            'FINALS',
            'POINTS',
            'RELEGATED',
            'RELEGATIONS',
            'PENALTY',
            'PENALTIES',
            'SHOOTOUT',
            'DROUGHT',
            'BOTTLEJOB',
            'BRIDESMAID',
            'WOODEN',
            'SPOON',
            'DRAWS',
            'MERCHANT',
            'COLLAPSE',
            'STREAK',
            'RIVALRY',
            'RECORD',
            'TELL',
            'ABOUT',
            'STATS',
          ].includes(t)
      );

    for (const token of tokens) {
      const matches = sorted.filter((c) => normText(c).includes(token));
      if (matches.length === 1 && !found.some((f) => f.club === matches[0])) {
        found.push({ club: matches[0], pos: qNorm.indexOf(token) });
      }
    }
  }

  return found.sort((a, b) => a.pos - b.pos).map((f) => f.club);
}

export function runStatMuseQuery(idx: StatMuseIndex, rawQuery: string): StatMuseAnswer {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return getDefaultStatMuseAnswer(idx);
  }

  // 1. Direct template ID or exact prompt match
  const exactTpl = TEMPLATES.find(
    (t) =>
      t.id.toLowerCase() === trimmed.toLowerCase() ||
      t.prompt.toLowerCase() === trimmed.toLowerCase() ||
      t.shortTitle.toLowerCase() === trimmed.toLowerCase()
  );
  if (exactTpl) {
    const res = exactTpl.evaluate(idx);
    if (res) return res;
  }

  const qLower = trimmed.toLowerCase();
  const clubs = findMentionedClubs(trimmed, idx.allClubs);

  // 2. Two-club rivalry query ("Club A vs Club B")
  if (clubs.length >= 2) {
    return buildRivalryAnswer(idx, clubs[0], clubs[1], trimmed);
  }

  // 3. Score every template against natural-language query
  let bestTpl: TemplateDef | null = null;
  let bestScore = 0;

  for (const tpl of TEMPLATES) {
    let score = 0;
    for (const kw of tpl.keywords) {
      if (qLower.includes(kw)) {
        score += kw.includes(' ') ? 5 : 3;
      }
    }
    const promptWords = tpl.prompt
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !['with', 'most', 'ever', 'that', 'from', 'have'].includes(w));
    for (const pw of promptWords) {
      if (qLower.includes(pw)) score += 1.2;
    }

    if (score > bestScore) {
      bestScore = score;
      bestTpl = tpl;
    }
  }

  // 4. Explicit Season query ("season 19", "s14") when no strong template beat it
  const seasonMatch = trimmed.match(/\b(?:season|szn|s)\s*#?(\d{1,3})\b/i);
  if (seasonMatch && bestScore < 4 && clubs.length === 0) {
    const sNum = parseInt(seasonMatch[1], 10);
    if (sNum >= 1 && sNum <= 100) {
      return buildSeasonSnapshotAnswer(idx, sNum - 1, trimmed);
    }
  }

  // 5. Single-club query ("Ember FC", "Ember FC stats", "who owns Ember FC")
  if (clubs.length === 1 && bestScore < 4) {
    if (/\b(own|owns|nemesis|pigeon|beat|rivalry)\b/i.test(trimmed)) {
      // Find who owns this club in cup finals/meetings
      const target = clubs[0];
      const lossMap = new Map<string, number>();
      idx.finals.forEach((f) => {
        if (f.loser === target) {
          lossMap.set(f.winner, (lossMap.get(f.winner) ?? 0) + 1);
        }
      });
      const nemesis = Array.from(lossMap.entries()).sort((a, b) => b[1] - a[1])[0];
      if (nemesis) {
        return buildRivalryAnswer(idx, nemesis[0], target, trimmed);
      }
    }
    return buildClubSnapshotAnswer(idx, clubs[0], trimmed);
  }

  if (bestTpl && bestScore >= 2.4) {
    const res = bestTpl.evaluate(idx);
    if (res) {
      return { ...res, query: trimmed };
    }
  }

  if (clubs.length === 1) {
    return buildClubSnapshotAnswer(idx, clubs[0], trimmed);
  }

  // 6. Graceful fallback with closest real queries so there's never a dead end
  const availablePresets = idx.presets.filter((p) => p.hasData);
  const suggestions = availablePresets.slice(0, 4).map((p) => p.prompt);
  return {
    id: 'fallback',
    query: trimmed,
    category: 'anomalies',
    categoryLabel: 'StatMuse Search',
    banterHeadline: `Couldn't find an exact stat for "${trimmed}" — try one of these archive receipts instead.`,
    heroValue: `${availablePresets.length}`,
    heroLabel: 'Live Weird Stat Queries Ready to Search',
    proofLine: `${idx.allClubs.length} Constructors · ${idx.loggedSeasons} Seasons · ${idx.finals.length} Cup Finals Indexed`,
    accentTone: 'primary',
    columns: [],
    rows: [],
    shareText: `FIA Motorsport Archives StatMuse — ${idx.loggedSeasons} seasons & ${idx.allClubs.length} constructors indexed.`,
    relatedQueries: suggestions,
    isFallback: true,
  };
}

export function getDefaultStatMuseAnswer(idx: StatMuseIndex): StatMuseAnswer {
  const priorityOrder = [
    'bridesmaid',
    'finals-bottlejob',
    'biggest-final-blowout',
    'active-drought',
    'most-relegations',
    'best-points-season',
  ];
  for (const id of priorityOrder) {
    const tpl = TEMPLATES.find((t) => t.id === id);
    const res = tpl?.evaluate(idx);
    if (res) return res;
  }
  for (const tpl of TEMPLATES) {
    const res = tpl.evaluate(idx);
    if (res) return res;
  }
  return {
    id: 'empty',
    query: 'Archive StatMuse',
    category: 'anomalies',
    categoryLabel: 'StatMuse Ready',
    banterHeadline: 'Log your first season or cup final to unlock weird and funny archive stats.',
    heroValue: '0',
    heroLabel: 'Seasons Logged So Far',
    proofLine: 'Every league table, relegation, and cup final updates StatMuse automatically',
    accentTone: 'primary',
    columns: [],
    rows: [],
    shareText: 'FIA Motorsport Archives StatMuse',
    relatedQueries: [],
    isFallback: true,
  };
}

export function pickRandomStatMusePreset(
  idx: StatMuseIndex,
  excludeId?: string
): StatMusePromptPreset | null {
  const pool = idx.presets.filter((p) => p.hasData && p.id !== excludeId);
  if (pool.length === 0) {
    return idx.presets.find((p) => p.hasData) ?? null;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface StatMuseSuggestion {
  label: string;
  query: string;
  meta: string;
  kind: 'stat' | 'club' | 'rivalry';
}

export function getStatMuseSuggestions(
  idx: StatMuseIndex,
  input: string
): StatMuseSuggestion[] {
  const q = input.trim().toLowerCase();
  const out: StatMuseSuggestion[] = [];

  if (!q) {
    idx.presets
      .filter((p) => p.hasData)
      .slice(0, 6)
      .forEach((p) => {
        out.push({
          label: p.prompt,
          query: p.prompt,
          meta: p.previewValue,
          kind: 'stat',
        });
      });
    return out;
  }

  // Match curated stat prompts
  idx.presets
    .filter((p) => p.hasData)
    .forEach((p) => {
      const hay = `${p.prompt} ${p.shortTitle} ${p.keywords.join(' ')}`.toLowerCase();
      if (hay.includes(q)) {
        out.push({
          label: p.prompt,
          query: p.prompt,
          meta: p.previewValue,
          kind: 'stat',
        });
      }
    });

  // Match club names & "Club A vs Club B"
  const vsParts = q.split(/\s+vs\.?\s+/i);
  if (vsParts.length === 2 && vsParts[0].trim()) {
    const leftMatches = idx.allClubs.filter((c) =>
      c.toLowerCase().includes(vsParts[0].trim())
    );
    const rightQuery = vsParts[1].trim();
    const rightMatches = idx.allClubs.filter(
      (c) => (!rightQuery || c.toLowerCase().includes(rightQuery)) && c !== leftMatches[0]
    );
    if (leftMatches[0]) {
      rightMatches.slice(0, 4).forEach((r) => {
        out.push({
          label: `${leftMatches[0]} vs ${r}`,
          query: `${leftMatches[0]} vs ${r}`,
          meta: 'Head-to-Head',
          kind: 'rivalry',
        });
      });
    }
  } else {
    idx.allClubs
      .filter((c) => c.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((c) => {
        out.push({
          label: `${c} — Career StatMuse Receipt`,
          query: c,
          meta: 'Constructor',
          kind: 'club',
        });
      });
  }

  return out.slice(0, 8);
}
