import type {
  AppState,
  ClubMeta,
  CupSeasonArchive,
  FullSeasonTable,
} from '../types';
import { isOfflineFileMode, isSupabaseConfigured, supabase } from '../supabase';
import { normalizeParsedState } from './storage';

const MAX_CLUBS = 250;
const MAX_CLUB_NAME_LEN = 80;
const MAX_CUSTOM_IMAGE_LEN = 300000;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const CUSTOM_IMG_RE = /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i;

export interface CloudArchiveTracker {
  hasCoreDoc: boolean;
  coreFingerprint: string;
  clubProfileIds: Map<string, string>; // clubId -> fingerprint
  fullTableIds: Map<string, string>; // tableId -> fingerprint
  cupTournamentIds: Map<string, string>; // cupId -> fingerprint
}

export function createEmptyCloudTracker(): CloudArchiveTracker {
  return {
    hasCoreDoc: false,
    coreFingerprint: '',
    clubProfileIds: new Map(),
    fullTableIds: new Map(),
    cupTournamentIds: new Map(),
  };
}

/**
 * Deterministic, collision-resistant row ID strictly matching
 * `^[a-zA-Z0-9_-]+$` and `<= 128` characters.
 */
export function toClubProfileDocId(clubName: string): string {
  const normalized = clubName.trim().toUpperCase();
  const slug = normalized
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);

  let h = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hashHex = (h >>> 0).toString(16).padStart(8, '0');
  return `${slug || 'CLUB'}_${hashHex}`;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function packSparseRows(rows: string[][], expectedLen: number): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  const count = Math.min(100, rows.length);
  for (let i = 0; i < count; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const hasData = row.slice(1).some((cell) => String(cell ?? '').trim() !== '');
    if (!hasData) continue;
    const clean = row.slice(0, expectedLen).map((c) => String(c ?? '').slice(0, 80));
    while (clean.length < expectedLen) clean.push('');
    map[String(i)] = clean;
  }
  return map;
}

function unpackSparseRows(rawMap: unknown, expectedLen: number): string[][] {
  const out: string[][] = Array.from({ length: 100 }, (_, i) => [
    `S${i + 1}`,
    ...Array(expectedLen - 1).fill(''),
  ]);
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
    return out;
  }
  for (const [key, val] of Object.entries(rawMap as Record<string, unknown>)) {
    const idx = parseInt(key, 10);
    if (Number.isNaN(idx) || idx < 0 || idx > 99 || !Array.isArray(val)) continue;
    const clean = val.slice(0, expectedLen).map((c) => (c == null ? '' : String(c)));
    while (clean.length < expectedLen) clean.push('');
    out[idx] = clean;
  }
  return out;
}

function buildCorePayloadFields(state: AppState) {
  const clubsData = state.clubsData
    .map((c) => c.trim().toUpperCase().slice(0, MAX_CLUB_NAME_LEN))
    .filter((c) => c.length > 0)
    .slice(0, MAX_CLUBS);

  const clubPlayers: Record<string, string[]> = {};
  const playerEntries = Object.entries(state.clubPlayers || {}).slice(0, MAX_CLUBS);
  for (const [k, v] of playerEntries) {
    const cleanKey = k.trim().toUpperCase().slice(0, MAX_CLUB_NAME_LEN);
    if (!cleanKey || !Array.isArray(v)) continue;
    const roster = v.slice(0, 5).map((p) => String(p ?? '').slice(0, 80));
    while (roster.length < 5) roster.push('');
    if (roster.some((p) => p.trim() !== '')) {
      clubPlayers[cleanKey] = roster;
    }
  }

  return {
    premierRows: packSparseRows(state.premierData, 22),
    relegationRows: packSparseRows(state.relegationData, 22),
    championshipRows: packSparseRows(state.championshipData, 22),
    uclRows: packSparseRows(state.uclData, 7),
    cupRows: packSparseRows(state.cupData, 7),
    clubsData,
    clubPlayers,
  };
}

function sanitizeClubMetaFields(clubName: string, meta: ClubMeta) {
  const cleanName = clubName.trim().toUpperCase().slice(0, MAX_CLUB_NAME_LEN);
  const primaryColor = HEX_COLOR_RE.test(meta.primaryColor) ? meta.primaryColor : '#f5c518';
  const secondaryColor = HEX_COLOR_RE.test(meta.secondaryColor) ? meta.secondaryColor : '#38d9ff';
  const planet = (meta.planet || 'Silverstone').trim().slice(0, 80) || 'Silverstone';
  const validImg =
    typeof meta.customImage === 'string' &&
    CUSTOM_IMG_RE.test(meta.customImage) &&
    meta.customImage.length <= MAX_CUSTOM_IMAGE_LEN
      ? meta.customImage
      : undefined;

  return {
    clubName: cleanName,
    emblem: meta.emblem,
    primaryColor,
    secondaryColor,
    planet,
    sector: meta.sector,
    customImage: validImg,
  };
}

function sanitizeFullTableFields(table: FullSeasonTable) {
  const seasonIndex = Math.max(0, Math.min(99, Math.floor(table.seasonIndex)));
  const rows = table.rows.slice(0, 40).map((r, idx) => ({
    pos: Number.isFinite(r.pos) ? Math.floor(r.pos) : idx + 1,
    club: String(r.club ?? '').trim().toUpperCase().slice(0, 80),
    mp: Number.isFinite(r.mp) ? Math.floor(r.mp) : 0,
    w: Number.isFinite(r.w) ? Math.floor(r.w) : 0,
    d: Number.isFinite(r.d) ? Math.floor(r.d) : 0,
    l: Number.isFinite(r.l) ? Math.floor(r.l) : 0,
    gd: String(r.gd ?? '0').trim().slice(0, 12),
    pts: Number.isFinite(r.pts) ? Math.floor(r.pts) : 0,
  }));

  const matchday =
    typeof table.matchday === 'string' && table.matchday.trim()
      ? table.matchday.trim().slice(0, 40)
      : undefined;

  const clientUpdatedAt = (table.updatedAt || new Date().toISOString()).slice(0, 40);

  return {
    league: table.league,
    seasonIndex,
    matchday,
    rows,
    clientUpdatedAt,
  };
}

function sanitizeCupTournamentFields(cup: CupSeasonArchive) {
  const seasonIndex = Math.max(0, Math.min(99, Math.floor(cup.seasonIndex)));
  const title =
    typeof cup.title === 'string' && cup.title.trim()
      ? cup.title.trim().slice(0, 100)
      : undefined;
  const groups =
    Array.isArray(cup.groups) && cup.groups.length > 0
      ? stripUndefinedDeep(cup.groups.slice(0, 16))
      : undefined;
  const rounds = stripUndefinedDeep((cup.rounds || []).slice(0, 8));
  const clientUpdatedAt = (cup.updatedAt || new Date().toISOString()).slice(0, 40);

  return {
    competition: cup.competition,
    seasonIndex,
    title,
    groups,
    rounds,
    clientUpdatedAt,
  };
}

function formatCloudError(context: string, err: { message?: string; code?: string }): Error {
  if (err.code === '42501') {
    return new Error(`Permission denied while ${context}. Sign in with an authorized owner account.`);
  }
  if (err.code === '42P01') {
    return new Error('Supabase tables are not initialized yet. Run supabase-schema.sql in your SQL Editor.');
  }
  return new Error(err.message ? `Cloud sync error (${context}): ${err.message}` : `Cloud sync failed while ${context}.`);
}

/**
 * Loads the complete public league archive from Supabase in 4 parallel bounded queries.
 */
export async function loadCloudArchive(
  preserveUiState?: Pick<AppState, 'activeCategory' | 'activeTab' | 'currentPage' | 'summarySeason'>
): Promise<{ exists: boolean; state: AppState | null; tracker: CloudArchiveTracker }> {
  const tracker = createEmptyCloudTracker();
  if (isOfflineFileMode || !isSupabaseConfigured || !supabase) {
    return { exists: false, state: null, tracker };
  }

  const [coreRes, profilesRes, tablesRes, cupsRes] = await Promise.all([
    supabase.from('archive_core').select('*').eq('id', 'main').maybeSingle(),
    supabase.from('club_profiles').select('*').eq('is_public', true).limit(MAX_CLUBS),
    supabase.from('full_tables').select('*').eq('is_public', true).limit(MAX_CLUBS),
    supabase.from('cup_tournaments').select('*').eq('is_public', true).limit(MAX_CLUBS),
  ]);

  if (coreRes.error) {
    throw formatCloudError('loading archive', coreRes.error);
  }
  if (!coreRes.data) {
    return { exists: false, state: null, tracker };
  }
  if (profilesRes.error) {
    throw formatCloudError('loading club profiles', profilesRes.error);
  }
  if (tablesRes.error) {
    throw formatCloudError('loading full tables', tablesRes.error);
  }
  if (cupsRes.error) {
    throw formatCloudError('loading cup tournaments', cupsRes.error);
  }

  const coreData = coreRes.data as Record<string, unknown>;
  tracker.hasCoreDoc = true;

  const clubMeta: Record<string, ClubMeta> = {};
  for (const row of (profilesRes.data || []) as Record<string, unknown>[]) {
    const id = typeof row.id === 'string' ? row.id : '';
    const clubName = typeof row.club_name === 'string' ? row.club_name.trim().toUpperCase() : '';
    if (!id || !clubName) continue;
    const meta: ClubMeta = {
      emblem: row.emblem as ClubMeta['emblem'],
      primaryColor: String(row.primary_color ?? '#f5c518'),
      secondaryColor: String(row.secondary_color ?? '#38d9ff'),
      planet: String(row.planet ?? 'Silverstone'),
      sector: row.sector as ClubMeta['sector'],
      ...(typeof row.custom_image === 'string' ? { customImage: row.custom_image } : {}),
    };
    clubMeta[clubName] = meta;
    tracker.clubProfileIds.set(id, JSON.stringify(sanitizeClubMetaFields(clubName, meta)));
  }

  const fullTables: Record<string, FullSeasonTable> = {};
  for (const row of (tablesRes.data || []) as Record<string, unknown>[]) {
    const id = typeof row.id === 'string' ? row.id : '';
    if (!id) continue;
    const table: FullSeasonTable = {
      league: row.league as FullSeasonTable['league'],
      seasonIndex: Number(row.season_index ?? 0),
      ...(typeof row.matchday === 'string' ? { matchday: row.matchday } : {}),
      rows: Array.isArray(row.rows) ? (row.rows as FullSeasonTable['rows']) : [],
      updatedAt:
        typeof row.client_updated_at === 'string'
          ? row.client_updated_at
          : new Date().toISOString(),
    };
    fullTables[id] = table;
    tracker.fullTableIds.set(id, JSON.stringify(sanitizeFullTableFields(table)));
  }

  const cupTournaments: Record<string, CupSeasonArchive> = {};
  for (const row of (cupsRes.data || []) as Record<string, unknown>[]) {
    const id = typeof row.id === 'string' ? row.id : '';
    if (!id) continue;
    const cup: CupSeasonArchive = {
      competition: row.competition as CupSeasonArchive['competition'],
      seasonIndex: Number(row.season_index ?? 0),
      ...(typeof row.title === 'string' ? { title: row.title } : {}),
      ...(Array.isArray(row.groups) && row.groups.length > 0
        ? { groups: row.groups as CupSeasonArchive['groups'] }
        : {}),
      rounds: Array.isArray(row.rounds) ? (row.rounds as CupSeasonArchive['rounds']) : [],
      updatedAt:
        typeof row.client_updated_at === 'string'
          ? row.client_updated_at
          : new Date().toISOString(),
    };
    cupTournaments[id] = cup;
    tracker.cupTournamentIds.set(id, JSON.stringify(sanitizeCupTournamentFields(cup)));
  }

  const rawState: Record<string, unknown> = {
    activeCategory: preserveUiState?.activeCategory ?? 'league',
    activeTab: preserveUiState?.activeTab ?? 'premier',
    currentPage: preserveUiState?.currentPage ?? 0,
    summarySeason: preserveUiState?.summarySeason ?? 0,
    premierData: unpackSparseRows(coreData.premier_rows, 22),
    relegationData: unpackSparseRows(coreData.relegation_rows, 22),
    championshipData: unpackSparseRows(coreData.championship_rows, 22),
    uclData: unpackSparseRows(coreData.ucl_rows, 7),
    cupData: unpackSparseRows(coreData.cup_rows, 7),
    clubsData: Array.isArray(coreData.clubs_data) ? coreData.clubs_data : [],
    clubPlayers:
      coreData.club_players && typeof coreData.club_players === 'object'
        ? coreData.club_players
        : {},
    clubMeta,
    fullTables,
    cupTournaments,
  };

  const normalized = normalizeParsedState(rawState);
  tracker.coreFingerprint = JSON.stringify(buildCorePayloadFields(normalized));
  return { exists: true, state: normalized, tracker };
}

/**
 * Diff-syncs ONLY changed rows in batches to Supabase Postgres.
 * Write access is enforced server-side by Supabase Row Level Security.
 */
export async function syncArchiveDiffToCloud(
  state: AppState,
  uid: string,
  tracker: CloudArchiveTracker,
  forceFull = false
): Promise<{ writes: number }> {
  if (isOfflineFileMode || !isSupabaseConfigured || !supabase) return { writes: 0 };

  let writes = 0;
  let coreUpdated = false;
  const nowIso = new Date().toISOString();

  // 1. Sync archive_core if changed
  const coreFields = buildCorePayloadFields(state);
  const coreFp = JSON.stringify(coreFields);
  if (forceFull || !tracker.hasCoreDoc || coreFp !== tracker.coreFingerprint) {
    const { error } = await supabase.from('archive_core').upsert(
      {
        id: 'main',
        schema_version: 1,
        is_public: true,
        premier_rows: coreFields.premierRows,
        relegation_rows: coreFields.relegationRows,
        championship_rows: coreFields.championshipRows,
        ucl_rows: coreFields.uclRows,
        cup_rows: coreFields.cupRows,
        clubs_data: coreFields.clubsData,
        club_players: coreFields.clubPlayers,
        owner_uid: uid,
        updated_by: uid,
        updated_at: nowIso,
      },
      { onConflict: 'id' }
    );
    if (error) throw formatCloudError('saving core archive', error);
    tracker.hasCoreDoc = true;
    tracker.coreFingerprint = coreFp;
    coreUpdated = true;
    writes++;
  }

  // 2. Sync club_profiles in batch
  const desiredClubDocs = new Map<
    string,
    { fields: ReturnType<typeof sanitizeClubMetaFields>; fp: string }
  >();
  for (const [clubName, meta] of Object.entries(state.clubMeta || {})) {
    const fields = sanitizeClubMetaFields(clubName, meta);
    if (!fields.clubName) continue;
    const docId = toClubProfileDocId(fields.clubName);
    desiredClubDocs.set(docId, { fields, fp: JSON.stringify(fields) });
  }

  const clubUpserts: Record<string, unknown>[] = [];
  const clubUpsertFps: [string, string][] = [];
  for (const [docId, { fields, fp }] of desiredClubDocs.entries()) {
    const prevFp = tracker.clubProfileIds.get(docId);
    if (!forceFull && prevFp === fp) continue;
    clubUpserts.push({
      id: docId,
      is_public: true,
      club_name: fields.clubName,
      emblem: fields.emblem,
      primary_color: fields.primaryColor,
      secondary_color: fields.secondaryColor,
      planet: fields.planet,
      sector: fields.sector,
      custom_image: fields.customImage ?? null,
      owner_uid: uid,
      updated_at: nowIso,
    });
    clubUpsertFps.push([docId, fp]);
  }

  if (clubUpserts.length > 0) {
    // Chunk upserts (custom base64 logos can make batches large)
    for (let i = 0; i < clubUpserts.length; i += 20) {
      const chunk = clubUpserts.slice(i, i + 20);
      const { error } = await supabase
        .from('club_profiles')
        .upsert(chunk, { onConflict: 'id' });
      if (error) throw formatCloudError('saving club profiles', error);
    }
    for (const [docId, fp] of clubUpsertFps) {
      tracker.clubProfileIds.set(docId, fp);
    }
    writes += clubUpserts.length;
  }

  const clubDeletes = Array.from(tracker.clubProfileIds.keys()).filter(
    (id) => !desiredClubDocs.has(id)
  );
  if (clubDeletes.length > 0) {
    const { error } = await supabase.from('club_profiles').delete().in('id', clubDeletes);
    if (error) throw formatCloudError('deleting club profiles', error);
    for (const id of clubDeletes) tracker.clubProfileIds.delete(id);
    writes += clubDeletes.length;
  }

  // 3. Sync full_tables in batch
  const desiredTables = new Map<
    string,
    { fields: ReturnType<typeof sanitizeFullTableFields>; fp: string }
  >();
  for (const table of Object.values(state.fullTables || {})) {
    if (!table.rows || table.rows.length === 0) continue;
    const fields = sanitizeFullTableFields(table);
    const tableId = `${fields.league}_${fields.seasonIndex}`;
    desiredTables.set(tableId, { fields, fp: JSON.stringify(fields) });
  }

  const tableUpserts: Record<string, unknown>[] = [];
  const tableUpsertFps: [string, string][] = [];
  for (const [tableId, { fields, fp }] of desiredTables.entries()) {
    const prevFp = tracker.fullTableIds.get(tableId);
    if (!forceFull && prevFp === fp) continue;
    tableUpserts.push({
      id: tableId,
      is_public: true,
      league: fields.league,
      season_index: fields.seasonIndex,
      matchday: fields.matchday ?? null,
      rows: fields.rows,
      client_updated_at: fields.clientUpdatedAt,
      owner_uid: uid,
      updated_at: nowIso,
    });
    tableUpsertFps.push([tableId, fp]);
  }

  if (tableUpserts.length > 0) {
    for (let i = 0; i < tableUpserts.length; i += 25) {
      const chunk = tableUpserts.slice(i, i + 25);
      const { error } = await supabase.from('full_tables').upsert(chunk, { onConflict: 'id' });
      if (error) throw formatCloudError('saving full tables', error);
    }
    for (const [tableId, fp] of tableUpsertFps) {
      tracker.fullTableIds.set(tableId, fp);
    }
    writes += tableUpserts.length;
  }

  const tableDeletes = Array.from(tracker.fullTableIds.keys()).filter(
    (id) => !desiredTables.has(id)
  );
  if (tableDeletes.length > 0) {
    const { error } = await supabase.from('full_tables').delete().in('id', tableDeletes);
    if (error) throw formatCloudError('deleting full tables', error);
    for (const id of tableDeletes) tracker.fullTableIds.delete(id);
    writes += tableDeletes.length;
  }

  // 4. Sync cup_tournaments in batch
  const desiredCups = new Map<
    string,
    { fields: ReturnType<typeof sanitizeCupTournamentFields>; fp: string }
  >();
  for (const cup of Object.values(state.cupTournaments || {})) {
    const fields = sanitizeCupTournamentFields(cup);
    const cupId = `${fields.competition}_${fields.seasonIndex}`;
    desiredCups.set(cupId, { fields, fp: JSON.stringify(fields) });
  }

  const cupUpserts: Record<string, unknown>[] = [];
  const cupUpsertFps: [string, string][] = [];
  for (const [cupId, { fields, fp }] of desiredCups.entries()) {
    const prevFp = tracker.cupTournamentIds.get(cupId);
    if (!forceFull && prevFp === fp) continue;
    cupUpserts.push({
      id: cupId,
      is_public: true,
      competition: fields.competition,
      season_index: fields.seasonIndex,
      title: fields.title ?? null,
      groups: fields.groups ?? null,
      rounds: fields.rounds,
      client_updated_at: fields.clientUpdatedAt,
      owner_uid: uid,
      updated_at: nowIso,
    });
    cupUpsertFps.push([cupId, fp]);
  }

  if (cupUpserts.length > 0) {
    for (let i = 0; i < cupUpserts.length; i += 25) {
      const chunk = cupUpserts.slice(i, i + 25);
      const { error } = await supabase
        .from('cup_tournaments')
        .upsert(chunk, { onConflict: 'id' });
      if (error) throw formatCloudError('saving cup tournaments', error);
    }
    for (const [cupId, fp] of cupUpsertFps) {
      tracker.cupTournamentIds.set(cupId, fp);
    }
    writes += cupUpserts.length;
  }

  const cupDeletes = Array.from(tracker.cupTournamentIds.keys()).filter(
    (id) => !desiredCups.has(id)
  );
  if (cupDeletes.length > 0) {
    const { error } = await supabase.from('cup_tournaments').delete().in('id', cupDeletes);
    if (error) throw formatCloudError('deleting cup tournaments', error);
    for (const id of cupDeletes) tracker.cupTournamentIds.delete(id);
    writes += cupDeletes.length;
  }

  // If sub-tables changed without modifying archive_core, touch updated_at so Realtime viewers refresh
  if (writes > 0 && !coreUpdated && tracker.hasCoreDoc) {
    await supabase
      .from('archive_core')
      .update({ updated_by: uid, updated_at: nowIso })
      .eq('id', 'main');
  }

  return { writes };
}

/**
 * Single lightweight Realtime listener on `archive_core` so viewers receive instant
 * live updates when the owner saves edits.
 */
export function subscribeToArchiveCoreUpdates(
  onRemoteUpdate: (updatedAtMillis: number) => void
): () => void {
  if (isOfflineFileMode || !isSupabaseConfigured || !supabase) {
    return () => {};
  }

  const client = supabase;
  const channel = client
    .channel('archive-core-live')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'archive_core',
        filter: 'id=eq.main',
      },
      (payload) => {
        const record = payload.new as { updated_at?: string } | null;
        const parsed = record?.updated_at ? Date.parse(record.updated_at) : Date.now();
        onRemoteUpdate(Number.isFinite(parsed) ? parsed : Date.now());
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
