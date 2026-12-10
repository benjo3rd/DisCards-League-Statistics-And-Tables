import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AppState,
  ClubMeta,
  CupSeasonArchive,
  FullSeasonTable,
} from '../types';
import { db, handleFirestoreError, isOfflineFileMode, OperationType } from '../firebase';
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
 * Deterministic, collision-resistant Firestore document ID strictly matching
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

function unpackSparseRows(
  rawMap: unknown,
  expectedLen: number
): string[][] {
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
  const planet = (meta.planet || 'Ocean Beach').trim().slice(0, 80) || 'Ocean Beach';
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

/**
 * Loads the complete public league archive from Firestore in 4 bounded reads.
 */
export async function loadCloudArchive(
  preserveUiState?: Pick<AppState, 'activeCategory' | 'activeTab' | 'currentPage' | 'summarySeason'>
): Promise<{ exists: boolean; state: AppState | null; tracker: CloudArchiveTracker }> {
  const tracker = createEmptyCloudTracker();
  if (isOfflineFileMode) {
    return { exists: false, state: null, tracker };
  }

  let coreData: Record<string, unknown> | null = null;
  try {
    const coreSnap = await getDoc(doc(db, 'archive', 'main'));
    if (!coreSnap.exists()) {
      return { exists: false, state: null, tracker };
    }
    coreData = coreSnap.data() as Record<string, unknown>;
    tracker.hasCoreDoc = true;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'archive/main');
  }

  const clubMeta: Record<string, ClubMeta> = {};
  try {
    const q = query(
      collection(db, 'clubProfiles'),
      where('isPublic', '==', true),
      limit(250)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const clubName = typeof d.clubName === 'string' ? d.clubName.trim().toUpperCase() : '';
      if (!clubName) return;
      const meta: ClubMeta = {
        emblem: d.emblem,
        primaryColor: d.primaryColor,
        secondaryColor: d.secondaryColor,
        planet: d.planet,
        sector: d.sector,
        ...(typeof d.customImage === 'string' ? { customImage: d.customImage } : {}),
      };
      clubMeta[clubName] = meta;
      tracker.clubProfileIds.set(
        docSnap.id,
        JSON.stringify(sanitizeClubMetaFields(clubName, meta))
      );
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clubProfiles');
  }

  const fullTables: Record<string, FullSeasonTable> = {};
  try {
    const q = query(
      collection(db, 'fullTables'),
      where('isPublic', '==', true),
      limit(250)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const table: FullSeasonTable = {
        league: d.league,
        seasonIndex: d.seasonIndex,
        ...(typeof d.matchday === 'string' ? { matchday: d.matchday } : {}),
        rows: Array.isArray(d.rows) ? d.rows : [],
        updatedAt: typeof d.clientUpdatedAt === 'string' ? d.clientUpdatedAt : new Date().toISOString(),
      };
      fullTables[docSnap.id] = table;
      tracker.fullTableIds.set(docSnap.id, JSON.stringify(sanitizeFullTableFields(table)));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'fullTables');
  }

  const cupTournaments: Record<string, CupSeasonArchive> = {};
  try {
    const q = query(
      collection(db, 'cupTournaments'),
      where('isPublic', '==', true),
      limit(250)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const cup: CupSeasonArchive = {
        competition: d.competition,
        seasonIndex: d.seasonIndex,
        ...(typeof d.title === 'string' ? { title: d.title } : {}),
        ...(Array.isArray(d.groups) && d.groups.length > 0 ? { groups: d.groups } : {}),
        rounds: Array.isArray(d.rounds) ? d.rounds : [],
        updatedAt: typeof d.clientUpdatedAt === 'string' ? d.clientUpdatedAt : new Date().toISOString(),
      };
      cupTournaments[docSnap.id] = cup;
      tracker.cupTournamentIds.set(docSnap.id, JSON.stringify(sanitizeCupTournamentFields(cup)));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cupTournaments');
  }

  const rawState: Record<string, unknown> = {
    activeCategory: preserveUiState?.activeCategory ?? 'league',
    activeTab: preserveUiState?.activeTab ?? 'premier',
    currentPage: preserveUiState?.currentPage ?? 0,
    summarySeason: preserveUiState?.summarySeason ?? 0,
    premierData: unpackSparseRows(coreData?.premierRows, 22),
    relegationData: unpackSparseRows(coreData?.relegationRows, 22),
    championshipData: unpackSparseRows(coreData?.championshipRows, 22),
    uclData: unpackSparseRows(coreData?.uclRows, 7),
    cupData: unpackSparseRows(coreData?.cupRows, 7),
    clubsData: Array.isArray(coreData?.clubsData) ? coreData.clubsData : [],
    clubPlayers:
      coreData?.clubPlayers && typeof coreData.clubPlayers === 'object'
        ? coreData.clubPlayers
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
 * Diff-syncs ONLY changed documents to Firestore to minimize write quota usage.
 * Must only be invoked by an authenticated, verified admin.
 */
export async function syncArchiveDiffToCloud(
  state: AppState,
  uid: string,
  tracker: CloudArchiveTracker,
  forceFull = false
): Promise<{ writes: number }> {
  if (isOfflineFileMode) return { writes: 0 };
  let writes = 0;

  // 1. Sync /archive/main core doc if changed
  const coreFields = buildCorePayloadFields(state);
  const coreFp = JSON.stringify(coreFields);
  if (forceFull || !tracker.hasCoreDoc || coreFp !== tracker.coreFingerprint) {
    const coreRef = doc(db, 'archive', 'main');
    try {
      if (!tracker.hasCoreDoc) {
        const snap = await getDoc(coreRef);
        tracker.hasCoreDoc = snap.exists();
      }
      if (!tracker.hasCoreDoc) {
        await setDoc(coreRef, {
          schemaVersion: 1,
          isPublic: true,
          ...coreFields,
          ownerUid: uid,
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tracker.hasCoreDoc = true;
      } else {
        await updateDoc(coreRef, {
          ...coreFields,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      }
      tracker.coreFingerprint = coreFp;
      writes++;
    } catch (error) {
      handleFirestoreError(
        error,
        tracker.hasCoreDoc ? OperationType.UPDATE : OperationType.CREATE,
        'archive/main'
      );
    }
  }

  // 2. Sync /clubProfiles/{clubId}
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

  for (const [docId, { fields, fp }] of desiredClubDocs.entries()) {
    const prevFp = tracker.clubProfileIds.get(docId);
    if (!forceFull && prevFp === fp) continue;
    const ref = doc(db, 'clubProfiles', docId);
    try {
      const existsInTracker = prevFp !== undefined;
      if (!existsInTracker) {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            clubName: fields.clubName,
            emblem: fields.emblem,
            primaryColor: fields.primaryColor,
            secondaryColor: fields.secondaryColor,
            planet: fields.planet,
            sector: fields.sector,
            customImage: fields.customImage ?? deleteField(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            isPublic: true,
            clubName: fields.clubName,
            emblem: fields.emblem,
            primaryColor: fields.primaryColor,
            secondaryColor: fields.secondaryColor,
            planet: fields.planet,
            sector: fields.sector,
            ...(fields.customImage ? { customImage: fields.customImage } : {}),
            ownerUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await updateDoc(ref, {
          clubName: fields.clubName,
          emblem: fields.emblem,
          primaryColor: fields.primaryColor,
          secondaryColor: fields.secondaryColor,
          planet: fields.planet,
          sector: fields.sector,
          customImage: fields.customImage ?? deleteField(),
          updatedAt: serverTimestamp(),
        });
      }
      tracker.clubProfileIds.set(docId, fp);
      writes++;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `clubProfiles/${docId}`);
    }
  }

  for (const existingId of Array.from(tracker.clubProfileIds.keys())) {
    if (!desiredClubDocs.has(existingId)) {
      try {
        await deleteDoc(doc(db, 'clubProfiles', existingId));
        tracker.clubProfileIds.delete(existingId);
        writes++;
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `clubProfiles/${existingId}`);
      }
    }
  }

  // 3. Sync /fullTables/{tableId}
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

  for (const [tableId, { fields, fp }] of desiredTables.entries()) {
    const prevFp = tracker.fullTableIds.get(tableId);
    if (!forceFull && prevFp === fp) continue;
    const ref = doc(db, 'fullTables', tableId);
    try {
      const existsInTracker = prevFp !== undefined;
      if (!existsInTracker) {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            matchday: fields.matchday ?? deleteField(),
            rows: fields.rows,
            clientUpdatedAt: fields.clientUpdatedAt,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            isPublic: true,
            league: fields.league,
            seasonIndex: fields.seasonIndex,
            ...(fields.matchday ? { matchday: fields.matchday } : {}),
            rows: fields.rows,
            clientUpdatedAt: fields.clientUpdatedAt,
            ownerUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await updateDoc(ref, {
          matchday: fields.matchday ?? deleteField(),
          rows: fields.rows,
          clientUpdatedAt: fields.clientUpdatedAt,
          updatedAt: serverTimestamp(),
        });
      }
      tracker.fullTableIds.set(tableId, fp);
      writes++;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `fullTables/${tableId}`);
    }
  }

  for (const existingId of Array.from(tracker.fullTableIds.keys())) {
    if (!desiredTables.has(existingId)) {
      try {
        await deleteDoc(doc(db, 'fullTables', existingId));
        tracker.fullTableIds.delete(existingId);
        writes++;
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `fullTables/${existingId}`);
      }
    }
  }

  // 4. Sync /cupTournaments/{cupId}
  const desiredCups = new Map<
    string,
    { fields: ReturnType<typeof sanitizeCupTournamentFields>; fp: string }
  >();
  for (const cup of Object.values(state.cupTournaments || {})) {
    const fields = sanitizeCupTournamentFields(cup);
    const cupId = `${fields.competition}_${fields.seasonIndex}`;
    desiredCups.set(cupId, { fields, fp: JSON.stringify(fields) });
  }

  for (const [cupId, { fields, fp }] of desiredCups.entries()) {
    const prevFp = tracker.cupTournamentIds.get(cupId);
    if (!forceFull && prevFp === fp) continue;
    const ref = doc(db, 'cupTournaments', cupId);
    try {
      const existsInTracker = prevFp !== undefined;
      if (!existsInTracker) {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            title: fields.title ?? deleteField(),
            groups: fields.groups ?? deleteField(),
            rounds: fields.rounds,
            clientUpdatedAt: fields.clientUpdatedAt,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            isPublic: true,
            competition: fields.competition,
            seasonIndex: fields.seasonIndex,
            ...(fields.title ? { title: fields.title } : {}),
            ...(fields.groups ? { groups: fields.groups } : {}),
            rounds: fields.rounds,
            clientUpdatedAt: fields.clientUpdatedAt,
            ownerUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await updateDoc(ref, {
          title: fields.title ?? deleteField(),
          groups: fields.groups ?? deleteField(),
          rounds: fields.rounds,
          clientUpdatedAt: fields.clientUpdatedAt,
          updatedAt: serverTimestamp(),
        });
      }
      tracker.cupTournamentIds.set(cupId, fp);
      writes++;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `cupTournaments/${cupId}`);
    }
  }

  for (const existingId of Array.from(tracker.cupTournamentIds.keys())) {
    if (!desiredCups.has(existingId)) {
      try {
        await deleteDoc(doc(db, 'cupTournaments', existingId));
        tracker.cupTournamentIds.delete(existingId);
        writes++;
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `cupTournaments/${existingId}`);
      }
    }
  }

  return { writes };
}

/**
 * Single lightweight live listener on `/archive/main` so viewers receive real-time
 * notifications when the owner saves updates without holding open multiple listeners.
 */
export function subscribeToArchiveCoreUpdates(
  onRemoteUpdate: (updatedAtMillis: number) => void
): Unsubscribe {
  if (isOfflineFileMode) {
    return () => {};
  }
  const coreRef = doc(db, 'archive', 'main');
  let initialEvent = true;
  return onSnapshot(
    coreRef,
    (snap) => {
      if (initialEvent) {
        initialEvent = false;
        return;
      }
      if (!snap.exists()) return;
      const ts = snap.data()?.updatedAt;
      const ms = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
      onRemoteUpdate(ms);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'archive/main');
    }
  );
}
