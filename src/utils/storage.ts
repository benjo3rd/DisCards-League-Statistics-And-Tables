import type {
  AppState,
  CategoryId,
  ClubEmblemId,
  ClubMeta,
  CupBracketMatch,
  CupBracketRound,
  CupCompetitionId,
  CupDecisionType,
  CupGroupRow,
  CupGroupTable,
  CupRoundCode,
  CupSeasonArchive,
  DisplayPrefs,
  FullSeasonTable,
  FullTableRow,
  GalacticSector,
  LeagueId,
  TabId,
} from '../types';

export const PRIMARY_STORAGE_KEY = 'holonet_galactic_v1_data';
export const DISPLAY_PREFS_KEY = 'holonet_display_prefs_v1';

export function calcPts(wStr: string | undefined | null, dStr: string | undefined | null): string {
  if (
    (wStr === undefined || wStr === null || String(wStr).trim() === '') &&
    (dStr === undefined || dStr === null || String(dStr).trim() === '')
  ) {
    return '';
  }
  const w = parseInt(String(wStr), 10) || 0;
  const d = parseInt(String(dStr), 10) || 0;
  return String(w * 3 + d);
}

export function padLeagueData(data: unknown): string[][] {
  const arr = Array.isArray(data) ? data : [];
  const padded: string[][] = [];
  for (let i = 0; i < 100; i++) {
    const row = arr[i];
    if (Array.isArray(row) && row.length >= 22) {
      padded.push(row.slice(0, 22).map((v) => (v == null ? '' : String(v))));
    } else if (Array.isArray(row)) {
      const newRow = row.map((v) => (v == null ? '' : String(v)));
      while (newRow.length < 22) newRow.push('');
      padded.push(newRow);
    } else {
      padded.push([`S${i + 1}`, ...Array(21).fill('')]);
    }
  }
  return padded;
}

export function padCupData(data: unknown): string[][] {
  const arr = Array.isArray(data) ? data : [];
  const padded: string[][] = [];
  for (let i = 0; i < 100; i++) {
    const row = arr[i];
    if (Array.isArray(row) && row.length >= 7) {
      padded.push(row.slice(0, 7).map((v) => (v == null ? '' : String(v))));
    } else if (Array.isArray(row)) {
      const newRow = row.map((v) => (v == null ? '' : String(v)));
      while (newRow.length < 7) newRow.push('');
      padded.push(newRow);
    } else {
      padded.push([`S${i + 1}`, '', '', '', '', '', '']);
    }
  }
  return padded;
}

export function migrateLeagueRow(row: unknown): string[] | null {
  if (!row || !Array.isArray(row)) return null;
  const r = row.map((v) => (v == null ? '' : String(v)));
  if (r.length === 22) return r;
  if (r.length === 19) {
    return [
      r[0],
      r[1], r[2], r[3], r[4], r[5], '', r[6],
      r[7], r[8], r[9], r[10], r[11], '', r[12],
      r[13], r[14], r[15], r[16], r[17], '', r[18],
    ];
  }
  if (r.length === 13) {
    return [
      r[0],
      r[1], r[2], r[3], r[4], r[5], '', r[6],
      r[7], r[8], r[9], r[10], r[11], '', r[12],
      '', '', '', '', '', '', '',
    ];
  }
  const migrated = [...r];
  while (migrated.length < 22) migrated.push('');
  return migrated.slice(0, 22);
}

export function fixCupRow(row: unknown): string[] {
  if (!row || !Array.isArray(row)) return ['S1', '', '', '', '', '', ''];
  let fixed = row.map((v) => (v == null ? '' : String(v)));
  if (fixed.length >= 6 && fixed[3] === '-') {
    fixed = [fixed[0], fixed[1], fixed[2], fixed[4], fixed[5] || '', fixed[6] || '', fixed[7] || ''];
  }
  while (fixed.length < 7) fixed.push('');
  return fixed.slice(0, 7);
}

function sanitizeRowStrings(row: string[], indices: number[]): string[] {
  indices.forEach((i) => {
    if (typeof row[i] === 'string') {
      const t = row[i].trim();
      if (t === '-' || t === '---') row[i] = '';
    }
  });
  return row;
}

function normalizeFullTables(raw: unknown): Record<string, FullSeasonTable> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, FullSeasonTable> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([key, val]) => {
    if (!val || typeof val !== 'object') return;
    const obj = val as Record<string, unknown>;
    if (obj.league !== 'premier' && obj.league !== 'championship') return;
    const league: LeagueId = obj.league;
    const seasonIndex =
      typeof obj.seasonIndex === 'number' && obj.seasonIndex >= 0 && obj.seasonIndex <= 99
        ? obj.seasonIndex
        : 0;
    const rawRows = Array.isArray(obj.rows) ? obj.rows : [];
    const rows: FullTableRow[] = rawRows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r, idx) => {
        const w = parseInt(String(r.w ?? 0), 10) || 0;
        const d = parseInt(String(r.d ?? 0), 10) || 0;
        const l = parseInt(String(r.l ?? 0), 10) || 0;
        const mp = parseInt(String(r.mp ?? w + d + l), 10) || 0;
        const pts =
          r.pts !== undefined && r.pts !== ''
            ? parseInt(String(r.pts), 10) || 0
            : w * 3 + d;
        return {
          pos: parseInt(String(r.pos ?? idx + 1), 10) || idx + 1,
          club: String(r.club ?? '').trim().toUpperCase(),
          mp,
          w,
          d,
          l,
          gd: String(r.gd ?? '0').trim(),
          pts,
        };
      });

    if (rows.length > 0) {
      result[key] = {
        league,
        seasonIndex,
        matchday: typeof obj.matchday === 'string' ? obj.matchday : undefined,
        rows,
        updatedAt:
          typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
      };
    }
  });
  return result;
}

const VALID_CUP_ROUND_CODES: CupRoundCode[] = ['PRELIM', 'R32', 'R16', 'QF', 'SF', 'F'];
const VALID_CUP_DECISIONS: CupDecisionType[] = ['REG', 'AET', 'PENS', 'BYE'];

function normalizeCupTournaments(raw: unknown): Record<string, CupSeasonArchive> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, CupSeasonArchive> = {};

  Object.entries(raw as Record<string, unknown>).forEach(([key, val]) => {
    if (!val || typeof val !== 'object') return;
    const obj = val as Record<string, unknown>;
    if (obj.competition !== 'ucl' && obj.competition !== 'cup') return;
    const competition: CupCompetitionId = obj.competition;
    const seasonIndex =
      typeof obj.seasonIndex === 'number' && obj.seasonIndex >= 0 && obj.seasonIndex <= 99
        ? obj.seasonIndex
        : 0;

    const groups: CupGroupTable[] = [];
    if (Array.isArray(obj.groups)) {
      obj.groups.forEach((gRaw, gIdx) => {
        if (!gRaw || typeof gRaw !== 'object') return;
        const gObj = gRaw as Record<string, unknown>;
        const name =
          typeof gObj.name === 'string' && gObj.name.trim()
            ? gObj.name.trim().toUpperCase()
            : `GROUP ${String.fromCharCode(65 + gIdx)}`;
        const rawRows = Array.isArray(gObj.rows) ? gObj.rows : [];
        const rows: CupGroupRow[] = rawRows
          .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
          .map((r, rIdx) => ({
            pos: parseInt(String(r.pos ?? rIdx + 1), 10) || rIdx + 1,
            club: String(r.club ?? '').trim().toUpperCase(),
            mp: parseInt(String(r.mp ?? 0), 10) || 0,
            gd: String(r.gd ?? '0').trim() || '0',
            pts: parseInt(String(r.pts ?? 0), 10) || 0,
            qualified: Boolean(r.qualified),
          }));
        if (rows.length > 0) {
          groups.push({ name, rows });
        }
      });
    }

    const rounds: CupBracketRound[] = [];
    if (Array.isArray(obj.rounds)) {
      obj.rounds.forEach((rRaw, rIdx) => {
        if (!rRaw || typeof rRaw !== 'object') return;
        const rObj = rRaw as Record<string, unknown>;
        const code: CupRoundCode = VALID_CUP_ROUND_CODES.includes(rObj.code as CupRoundCode)
          ? (rObj.code as CupRoundCode)
          : 'R16';
        const label =
          typeof rObj.label === 'string' && rObj.label.trim()
            ? rObj.label.trim().toUpperCase()
            : code;
        const rawMatches = Array.isArray(rObj.matches) ? rObj.matches : [];
        const matches: CupBracketMatch[] = rawMatches
          .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
          .map((m, mIdx) => {
            const winnerSide =
              m.winnerSide === 'home' || m.winnerSide === 'away' ? m.winnerSide : null;
            const decidedBy = VALID_CUP_DECISIONS.includes(m.decidedBy as CupDecisionType)
              ? (m.decidedBy as CupDecisionType)
              : undefined;
            return {
              id:
                typeof m.id === 'string' && m.id.trim()
                  ? m.id
                  : `${code}_${rIdx}_${mIdx}`,
              homeClub: String(m.homeClub ?? '').trim().toUpperCase(),
              awayClub: String(m.awayClub ?? '').trim().toUpperCase(),
              homeScore: String(m.homeScore ?? '').trim(),
              awayScore: String(m.awayScore ?? '').trim(),
              isBye: Boolean(m.isBye),
              winnerSide,
              legSummary:
                typeof m.legSummary === 'string' && m.legSummary.trim()
                  ? m.legSummary.trim()
                  : undefined,
              decidedBy,
              penScore:
                typeof m.penScore === 'string' && m.penScore.trim()
                  ? m.penScore.trim()
                  : undefined,
            };
          });
        if (matches.length > 0) {
          rounds.push({ code, label, matches });
        }
      });
    }

    if (groups.length > 0 || rounds.length > 0) {
      result[key] = {
        competition,
        seasonIndex,
        title: typeof obj.title === 'string' ? obj.title : undefined,
        groups: groups.length > 0 ? groups : undefined,
        rounds,
        updatedAt:
          typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
      };
    }
  });

  return result;
}

/** Full clean reset state — 100 empty seasons across both tiers and 2 cups */
export function createDefaultState(): AppState {
  return {
    activeCategory: 'league',
    activeTab: 'premier',
    currentPage: 0,
    summarySeason: 0,
    premierData: padLeagueData([]),
    relegationData: padLeagueData([]),
    championshipData: padLeagueData([]),
    uclData: padCupData([]),
    cupData: padCupData([]),
    clubsData: [],
    clubPlayers: {},
    clubMeta: {},
    fullTables: {},
    cupTournaments: {},
  };
}

const VALID_CATEGORIES: CategoryId[] = ['league', 'cups', 'stats', 'clubs'];
const VALID_TABS: TabId[] = [
  'premier',
  'relegation',
  'championship',
  'fulltables',
  'ucl',
  'cup',
  'summary',
  'misc',
  'coefficient',
  'history',
  'cabinet',
  'alltime',
  'h2h',
  'dynasties',
  'predictions',
  'statmuse',
  'race',
  'clubs',
  'tweets',
];

export function normalizeParsedState(parsed: Record<string, unknown>): AppState {
  const premierData = padLeagueData(
    Array.isArray(parsed.premierData) ? parsed.premierData.map((r) => migrateLeagueRow(r)) : []
  );
  const relegationData = padLeagueData(
    Array.isArray(parsed.relegationData)
      ? parsed.relegationData.map((r) => migrateLeagueRow(r))
      : []
  );
  const championshipData = padLeagueData(
    Array.isArray(parsed.championshipData)
      ? parsed.championshipData.map((r) => migrateLeagueRow(r))
      : []
  );
  const uclData = padCupData(
    Array.isArray(parsed.uclData) ? parsed.uclData.map((r) => fixCupRow(r)) : []
  );
  const cupData = padCupData(
    Array.isArray(parsed.cupData) ? parsed.cupData.map((r) => fixCupRow(r)) : []
  );

  [premierData, relegationData, championshipData].forEach((dataset) => {
    dataset.forEach((r) => {
      sanitizeRowStrings(r, [1, 8, 15]);
      r[7] = calcPts(r[3], r[4]);
      r[14] = calcPts(r[10], r[11]);
      r[21] = calcPts(r[17], r[18]);
    });
  });
  [uclData, cupData].forEach((dataset) => {
    dataset.forEach((r) => sanitizeRowStrings(r, [1, 4]));
  });

  const clubsData = Array.isArray(parsed.clubsData)
    ? parsed.clubsData
        .map((c) => String(c).trim().toUpperCase())
        .filter((c) => c !== '' && c !== '-' && c !== '---')
    : [];

  const rawPlayers =
    parsed.clubPlayers &&
    typeof parsed.clubPlayers === 'object' &&
    !Array.isArray(parsed.clubPlayers)
      ? (parsed.clubPlayers as Record<string, unknown>)
      : {};
  const clubPlayers: Record<string, string[]> = {};
  Object.entries(rawPlayers).forEach(([k, v]) => {
    if (Array.isArray(v)) {
      const padded = v.slice(0, 5).map((p) => (p == null ? '' : String(p)));
      while (padded.length < 5) padded.push('');
      clubPlayers[k.trim().toUpperCase()] = padded;
    }
  });
  clubsData.forEach((c) => {
    if (!clubPlayers[c]) clubPlayers[c] = ['', '', '', '', ''];
  });

  const rawTab =
    parsed.activeTab === 'galaxy' || parsed.activeTab === 'crawl'
      ? 'summary'
      : parsed.activeTab;
  const activeTab: TabId = VALID_TABS.includes(rawTab as TabId)
    ? (rawTab as TabId)
    : 'premier';
  const activeCategory: CategoryId = VALID_CATEGORIES.includes(
    parsed.activeCategory as CategoryId
  )
    ? (parsed.activeCategory as CategoryId)
    : 'league';
  const currentPage =
    typeof parsed.currentPage === 'number' && parsed.currentPage >= 0 && parsed.currentPage <= 9
      ? parsed.currentPage
      : 0;
  const summarySeason =
    typeof parsed.summarySeason === 'number' &&
    parsed.summarySeason >= 0 &&
    parsed.summarySeason <= 99
      ? parsed.summarySeason
      : 0;

  const VALID_EMBLEMS: ClubEmblemId[] = [
    'sunburst',
    'starbird',
    'cog',
    'mythosaur',
    'saber',
    'wing',
    'nova',
    'citadel',
    'trident',
    'crest',
  ];
  const VALID_SECTORS: GalacticSector[] = [
    'Core Worlds',
    'Mid Rim',
    'Outer Rim',
    'Hutt Space',
    'Unknown Regions',
  ];
  const clubMeta: Record<string, ClubMeta> = {};
  if (parsed.clubMeta && typeof parsed.clubMeta === 'object' && !Array.isArray(parsed.clubMeta)) {
    Object.entries(parsed.clubMeta as Record<string, unknown>).forEach(([k, val]) => {
      if (!val || typeof val !== 'object') return;
      const obj = val as Record<string, unknown>;
      const cleanKey = k.trim().toUpperCase();
      if (!cleanKey) return;
      const emblem = VALID_EMBLEMS.includes(obj.emblem as ClubEmblemId)
        ? (obj.emblem as ClubEmblemId)
        : 'sunburst';
      const sector = VALID_SECTORS.includes(obj.sector as GalacticSector)
        ? (obj.sector as GalacticSector)
        : 'Core Worlds';
      const primaryColor =
        typeof obj.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.primaryColor)
          ? obj.primaryColor
          : '#f5c518';
      const secondaryColor =
        typeof obj.secondaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.secondaryColor)
          ? obj.secondaryColor
          : '#38d9ff';
      const planet = typeof obj.planet === 'string' && obj.planet.trim() ? obj.planet.trim() : 'Silverstone';
      const customImage =
        typeof obj.customImage === 'string' &&
        /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(obj.customImage) &&
        obj.customImage.length < 300000
          ? obj.customImage
          : undefined;
      clubMeta[cleanKey] = customImage
        ? { emblem, primaryColor, secondaryColor, planet, sector, customImage }
        : { emblem, primaryColor, secondaryColor, planet, sector };
    });
  }

  return {
    activeCategory,
    activeTab,
    currentPage,
    summarySeason,
    premierData,
    relegationData,
    championshipData,
    uclData,
    cupData,
    clubsData,
    clubPlayers,
    clubMeta,
    fullTables: normalizeFullTables(parsed.fullTables),
    cupTournaments: normalizeCupTournaments(parsed.cupTournaments),
  };
}

export function loadSavedState(): { state: AppState; sourceKey: string | null } {
  try {
    const saved = localStorage.getItem(PRIMARY_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        const normalized = normalizeParsedState(parsed as Record<string, unknown>);
        return { state: normalized, sourceKey: PRIMARY_STORAGE_KEY };
      }
    }
  } catch {
    // Fallback cleanly to fresh Star Wars archive
  }

  return { state: createDefaultState(), sourceKey: null };
}

export function saveStateToStorage(state: AppState): boolean {
  try {
    localStorage.setItem(PRIMARY_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearPrimaryStorage(): void {
  try {
    localStorage.removeItem(PRIMARY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function loadDisplayPrefs(): DisplayPrefs {
  try {
    const raw = localStorage.getItem(DISPLAY_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        theme:
          parsed.theme === 'holonet' || parsed.theme === 'empire'
            ? parsed.theme
            : 'republic',
        holoOverlay: typeof parsed.holoOverlay === 'boolean' ? parsed.holoOverlay : true,
        soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : false,
        parallaxFx: typeof parsed.parallaxFx === 'boolean' ? parsed.parallaxFx : true,
        compactTables: typeof parsed.compactTables === 'boolean' ? parsed.compactTables : false,
        layoutMode:
          parsed.layoutMode === 'mobile' || parsed.layoutMode === 'desktop'
            ? parsed.layoutMode
            : 'auto',
      };
    }
  } catch {
    // ignore
  }
  return {
    theme: 'republic',
    holoOverlay: true,
    soundEnabled: false,
    parallaxFx: true,
    compactTables: false,
    layoutMode: 'auto',
  };
}

export function saveDisplayPrefs(prefs: DisplayPrefs): void {
  try {
    localStorage.setItem(DISPLAY_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
