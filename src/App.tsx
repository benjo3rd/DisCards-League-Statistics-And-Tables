import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppState,
  CategoryId,
  ClubMeta,
  CupSeasonArchive,
  DisplayPrefs,
  FullSeasonTable,
  LayoutMode,
  StarWarsTheme,
  TabId,
} from './types';
import {
  PRIMARY_STORAGE_KEY,
  calcPts,
  clearPrimaryStorage,
  createDefaultState,
  loadDisplayPrefs,
  loadSavedState,
  saveDisplayPrefs,
  saveStateToStorage,
} from './utils/storage';
import { countLoggedSeasons } from './utils/analytics';
import {
  isOfflineFileMode,
  isSupabaseConfigured,
  onAuthChange,
  signInWithEmailPassword,
  signOutUser,
  verifyAdminUser,
  type CloudAuthUser,
} from './supabase';
import {
  createEmptyCloudTracker,
  loadCloudArchive,
  subscribeToArchiveCoreUpdates,
  syncArchiveDiffToCloud,
  type CloudArchiveTracker,
} from './utils/cloudSync';
import { Sidebar } from './components/Sidebar';
import { LeagueTableView } from './components/LeagueTableView';
import { FullTablesView, type SaveFullTableOptions } from './components/FullTablesView';
import { CupTableView } from './components/CupTableView';
import type { SaveCupTournamentOptions } from './components/CupTournamentPanel';
import { SeasonSummaryView, type SummaryDatasetKey } from './components/SeasonSummaryView';
import { MiscStatsView } from './components/MiscStatsView';
import { CoefficientView } from './components/CoefficientView';
import { ClubDossierView } from './components/ClubDossierView';
import { TrophyCabinetView } from './components/TrophyCabinetView';
import { AllTimeHubView } from './components/AllTimeHubView';
import { HeadToHeadView } from './components/HeadToHeadView';
import { DynastiesView } from './components/DynastiesView';
import { PredictionsView } from './components/PredictionsView';
import { StatMuseView } from './components/StatMuseView';
import { ClubsDatabaseView } from './components/ClubsDatabaseView';
import { TweetStudioView } from './components/TweetStudioView';
import { ConfirmModal } from './components/ConfirmModal';
import { DataSyncModal } from './components/DataSyncModal';
import { OwnerLoginModal } from './components/OwnerLoginModal';
import { HolonetTitleCartridge } from './components/StarWarsHud';
import {
  DeepSpaceStarfieldCanvas,
  StarbridgeViewportBezel,
} from './components/StarbridgeBackdrop';
import {
  playFactionSwitch,
  playHoloClick,
  playLightsaberIgnite,
} from './utils/starWarsAudio';

function getPageMeta(tab: TabId, summarySeason: number): { section: string; title: string } {
  switch (tab) {
    case 'premier':
      return { section: 'FIA Championship · 1st Tier', title: 'FIA Formula One World Championship' };
    case 'relegation':
      return { section: 'FIA Championship · Drop Zone', title: 'FIA Formula One Drop Zone' };
    case 'championship':
      return { section: 'FIA Championship · 2nd Tier', title: 'FIA Formula Two Championship' };
    case 'fulltables':
      return { section: 'FIA Championship · Scanner', title: 'Full Season Standings & OCR Scanner' };
    case 'ucl':
      return { section: 'FIA Trophies · World Cup', title: "FIA World Drivers' Championship Trophy" };
    case 'cup':
      return { section: 'FIA Trophies · Endurance', title: 'The 24 Hours of Le Mans' };
    case 'summary':
      return {
        section: 'FIA Telemetry · Season Review',
        title: `Season ${summarySeason + 1} FIA Motorsport Review`,
      };
    case 'misc':
      return { section: 'FIA Telemetry · Records', title: 'All-Time Records, Promotions & Drop Zone' };
    case 'coefficient':
      return { section: 'FIA Telemetry · Valuation', title: 'Constructor Valuation Rankings' };
    case 'history':
      return { section: 'FIA Telemetry · Profiles', title: 'Constructor Dossier & Chronology' };
    case 'cabinet':
      return { section: 'FIA Telemetry · Silverware', title: 'Constructor Trophy Room' };
    case 'alltime':
    case 'race':
      return { section: 'FIA Telemetry · Visuals', title: 'All-Time Standings, Races & Archive Graphs' };
    case 'h2h':
      return { section: 'FIA Telemetry · Rivalry Lab', title: 'Constructor Head-to-Head Comparison' };
    case 'dynasties':
      return { section: 'FIA Telemetry · History', title: 'Dynasties, Title Streaks & Era Dominance' };
    case 'predictions':
      return { section: 'FIA Telemetry · Race Strategy', title: 'Season Expected Standings & Trophy Odds' };
    case 'statmuse':
      return { section: 'FIA Telemetry · Query Lab', title: 'StatMuse Weird & Funny Stats' };
    case 'clubs':
      return { section: 'Paddock · FIA Grid', title: 'Paddock Constructor Registry' };
    case 'tweets':
      return { section: 'Paddock · Media Desk', title: 'X / Tweet Studio' };
  }
}

export default function App() {
  const initialLoad = useMemo(() => loadSavedState(), []);
  const [appState, setAppState] = useState<AppState>(initialLoad.state);
  const [sourceKey, setSourceKey] = useState<string | null>(initialLoad.sourceKey);
  const [displayPrefs, setDisplayPrefs] = useState<DisplayPrefs>(() => loadDisplayPrefs());

  const [selectedDossierClub, setSelectedDossierClub] = useState<string>(
    () => initialLoad.state.clubsData[0] ?? ''
  );
  const [saveLabel, setSaveLabel] = useState<
    'ready' | 'saved' | 'saving' | 'cloud_saved' | 'cloud_error'
  >('ready');
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [dataSyncOpen, setDataSyncOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [bridgePulseKey, setBridgePulseKey] = useState(0);

  // Supabase Auth & Cloud Sync state
  const [authReady, setAuthReady] = useState<boolean>(!isSupabaseConfigured);
  const [authUser, setAuthUser] = useState<CloudAuthUser | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [cloudReady, setCloudReady] = useState<boolean>(!isSupabaseConfigured);
  const [cloudExists, setCloudExists] = useState<boolean>(false);
  const [cloudBusy, setCloudBusy] = useState<boolean>(false);
  const [cloudMessage, setCloudMessage] = useState<string>('');

  const saveTimerRef = useRef<number | null>(null);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const cloudTrackerRef = useRef<CloudArchiveTracker>(createEmptyCloudTracker());
  const skipNextCloudSyncRef = useRef<boolean>(false);
  const lastOwnCloudWriteAtRef = useRef<number>(0);
  const appStateRef = useRef<AppState>(appState);
  const isFirstRender = useRef(true);
  const soundEnabledRef = useRef(displayPrefs.soundEnabled);
  const themeRef = useRef(displayPrefs.theme);

  appStateRef.current = appState;
  soundEnabledRef.current = displayPrefs.soundEnabled;
  themeRef.current = displayPrefs.theme;

  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsNarrowViewport(e.matches);
    setIsNarrowViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isMobileUI =
    displayPrefs.layoutMode === 'mobile' ||
    (displayPrefs.layoutMode === 'auto' && isNarrowViewport);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', displayPrefs.theme);
    document.documentElement.setAttribute(
      'data-compact-tables',
      displayPrefs.compactTables ? 'true' : 'false'
    );
    document.documentElement.setAttribute('data-mobile-ui', isMobileUI ? 'true' : 'false');
    saveDisplayPrefs(displayPrefs);
  }, [displayPrefs, isMobileUI]);

  // 1a. Supabase Auth Session Listener (never runs DB calls inside onAuthStateChange)
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthReady(true);
      return;
    }
    const unsubscribe = onAuthChange((user) => {
      setAuthUser(user);
      if (!user) {
        setIsAdmin(false);
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // 1b. Verify Owner Role cleanly whenever authUser changes
  useEffect(() => {
    if (!isSupabaseConfigured || !authUser) return;
    let cancelled = false;
    void verifyAdminUser(authUser).then((res) => {
      if (cancelled) return;
      setIsAdmin(res.isAdmin);
      setAuthReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [authUser]);

  // 2. Initial Public Cloud Archive Load (once auth gate is ready)
  useEffect(() => {
    if (!authReady || !isSupabaseConfigured) return;
    let cancelled = false;

    const hydrateFromCloud = async () => {
      try {
        const res = await loadCloudArchive({
          activeCategory: appStateRef.current.activeCategory,
          activeTab: appStateRef.current.activeTab,
          currentPage: appStateRef.current.currentPage,
          summarySeason: appStateRef.current.summarySeason,
        });
        if (cancelled) return;
        cloudTrackerRef.current = res.tracker;
        setCloudExists(res.exists);
        if (res.exists && res.state) {
          skipNextCloudSyncRef.current = true;
          setAppState(res.state);
          saveStateToStorage(res.state);
          setSelectedDossierClub((prev) => prev || res.state?.clubsData[0] || '');
        }
      } catch (err) {
        console.error('Initial cloud archive load failed:', err);
      } finally {
        if (!cancelled) setCloudReady(true);
      }
    };

    void hydrateFromCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady]);

  // 3. Lightweight Single-Row Realtime Listener for Public Visitors & Multi-Device Sync
  useEffect(() => {
    if (!authReady || !cloudReady || !cloudExists || !isSupabaseConfigured) return;
    const unsubscribe = subscribeToArchiveCoreUpdates(() => {
      // Ignore our own recent save echo within 4 seconds
      if (Date.now() - lastOwnCloudWriteAtRef.current < 4000) return;
      void loadCloudArchive({
        activeCategory: appStateRef.current.activeCategory,
        activeTab: appStateRef.current.activeTab,
        currentPage: appStateRef.current.currentPage,
        summarySeason: appStateRef.current.summarySeason,
      })
        .then((res) => {
          cloudTrackerRef.current = res.tracker;
          if (res.exists && res.state) {
            skipNextCloudSyncRef.current = true;
            setAppState(res.state);
            saveStateToStorage(res.state);
          }
        })
        .catch((err) => {
          console.error('Live cloud refresh failed:', err);
        });
    });
    return unsubscribe;
  }, [authReady, cloudReady, cloudExists]);

  const canEdit = isAdmin || isOfflineFileMode || !isSupabaseConfigured;
  const canEditRef = useRef<boolean>(canEdit);
  useEffect(() => {
    canEditRef.current = canEdit;
    if (!canEdit) {
      setDataSyncOpen(false);
      setClearModalOpen(false);
    }
  }, [canEdit]);

  // 4. Local Cache Save + Debounced Owner-Only Diff Cloud Sync
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (!canEdit) {
      return;
    }

    saveStateToStorage(appState);

    if (skipNextCloudSyncRef.current) {
      skipNextCloudSyncRef.current = false;
      return;
    }

    if (isAdmin && authUser && cloudReady && isSupabaseConfigured) {
      if (cloudSyncTimerRef.current) window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = window.setTimeout(() => {
        setSaveLabel('saving');
        lastOwnCloudWriteAtRef.current = Date.now();
        void syncArchiveDiffToCloud(appStateRef.current, authUser.id, cloudTrackerRef.current)
          .then(({ writes }) => {
            if (writes > 0) {
              setCloudExists(true);
              setSaveLabel('cloud_saved');
              if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
              saveTimerRef.current = window.setTimeout(() => setSaveLabel('ready'), 2000);
            } else {
              setSaveLabel('ready');
            }
          })
          .catch((err) => {
            console.error('Cloud diff sync failed:', err);
            setSaveLabel('cloud_error');
          });
      }, 1500);
      return;
    }

    setSaveLabel('saved');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      setSaveLabel('ready');
    }, 1500);
  }, [appState, canEdit, isAdmin, authUser, cloudReady]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (cloudSyncTimerRef.current) window.clearTimeout(cloudSyncTimerRef.current);
    };
  }, []);

  const handleSignInEmailOwner = useCallback(
    async (email: string, password: string) => {
      if (cloudBusy) return;
      setCloudBusy(true);
      setCloudMessage('');
      try {
        const user = await signInWithEmailPassword(email, password);
        const adminRes = await verifyAdminUser(user);
        setAuthUser(user);
        setIsAdmin(adminRes.isAdmin);
        setAuthReady(true);
        if (adminRes.isAdmin) {
          setLoginModalOpen(false);
          setCloudMessage('Signed in as owner. Edits now sync live to Supabase.');
        } else if (user) {
          throw new Error(
            adminRes.reason ||
              'Signed in with read-only access. Verify this account is in public.admins.'
          );
        }
      } finally {
        setCloudBusy(false);
      }
    },
    [cloudBusy]
  );

  const handleSignOutOwner = useCallback(async () => {
    if (cloudBusy) return;
    setCloudBusy(true);
    setCloudMessage('');
    try {
      await signOutUser();
      setAuthUser(null);
      setIsAdmin(false);
      setCloudMessage('Signed out.');
    } finally {
      setCloudBusy(false);
    }
  }, [cloudBusy]);

  const handlePushLocalToCloud = useCallback(async () => {
    if (!isAdmin || !authUser || cloudBusy || !isSupabaseConfigured) return;
    setCloudBusy(true);
    setCloudMessage('');
    setSaveLabel('saving');
    try {
      lastOwnCloudWriteAtRef.current = Date.now();
      const { writes } = await syncArchiveDiffToCloud(
        appStateRef.current,
        authUser.id,
        cloudTrackerRef.current,
        true
      );
      setCloudExists(true);
      setSaveLabel('cloud_saved');
      setCloudMessage(
        `Published archive to Supabase (${writes} record${writes === 1 ? '' : 's'} synced).`
      );
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => setSaveLabel('ready'), 2500);
    } catch (err) {
      setSaveLabel('cloud_error');
      setCloudMessage(err instanceof Error ? err.message : 'Failed to push archive to cloud.');
    } finally {
      setCloudBusy(false);
    }
  }, [isAdmin, authUser, cloudBusy]);

  const handlePullCloudArchive = useCallback(async () => {
    if (cloudBusy || !isSupabaseConfigured) return;
    setCloudBusy(true);
    setCloudMessage('');
    try {
      const res = await loadCloudArchive({
        activeCategory: appStateRef.current.activeCategory,
        activeTab: appStateRef.current.activeTab,
        currentPage: appStateRef.current.currentPage,
        summarySeason: appStateRef.current.summarySeason,
      });
      cloudTrackerRef.current = res.tracker;
      setCloudExists(res.exists);
      if (res.exists && res.state) {
        skipNextCloudSyncRef.current = true;
        setAppState(res.state);
        saveStateToStorage(res.state);
        setSelectedDossierClub(res.state.clubsData[0] ?? '');
        setCloudMessage('Loaded latest archive from Supabase.');
      } else {
        setCloudMessage('No cloud archive published yet.');
      }
    } catch (err) {
      setCloudMessage(err instanceof Error ? err.message : 'Failed to load cloud archive.');
    } finally {
      setCloudBusy(false);
    }
  }, [cloudBusy]);

  const loggedSeasons = useMemo(() => countLoggedSeasons(appState), [appState]);
  const pageMeta = getPageMeta(appState.activeTab, appState.summarySeason);

  const playNavCue = useCallback(() => {
    if (!soundEnabledRef.current) return;
    playHoloClick(themeRef.current, true);
  }, []);

  const handleSelectTab = useCallback(
    (category: CategoryId, tab: TabId) => {
      setAppState((prev) => {
        if (prev.activeTab === tab && prev.activeCategory === category) return prev;
        playNavCue();
        return {
          ...prev,
          activeCategory: category,
          activeTab: tab,
        };
      });
    },
    [playNavCue]
  );

  const handleChangeTheme = useCallback((theme: StarWarsTheme) => {
    setDisplayPrefs((prev) => {
      if (prev.theme === theme) return prev;
      setBridgePulseKey((k) => k + 1);
      playFactionSwitch(theme, prev.soundEnabled);
      return { ...prev, theme };
    });
  }, []);

  const handleToggleSound = useCallback(() => {
    setDisplayPrefs((prev) => {
      const nextSound = !prev.soundEnabled;
      if (nextSound) {
        playLightsaberIgnite(prev.theme, true);
      }
      return { ...prev, soundEnabled: nextSound };
    });
  }, []);

  const handleToggleCompactTables = useCallback(() => {
    setDisplayPrefs((prev) => {
      playHoloClick(prev.theme, prev.soundEnabled);
      return { ...prev, compactTables: !prev.compactTables };
    });
  }, []);

  const handleUpdateLeagueRow = useCallback(
    (mode: 'premier' | 'championship' | 'relegation', seasonIdx: number, updatedRow: string[]) => {
      if (!canEditRef.current) return;
      setAppState((prev) => {
        const key =
          mode === 'premier'
            ? 'premierData'
            : mode === 'championship'
            ? 'championshipData'
            : 'relegationData';
        const nextArr = [...prev[key]];
        nextArr[seasonIdx] = updatedRow;
        return { ...prev, [key]: nextArr };
      });
    },
    []
  );

  const handleUpdateCupRow = useCallback(
    (mode: 'ucl' | 'cup', seasonIdx: number, updatedRow: string[]) => {
      if (!canEditRef.current) return;
      setAppState((prev) => {
        const key = mode === 'ucl' ? 'uclData' : 'cupData';
        const nextArr = [...prev[key]];
        nextArr[seasonIdx] = updatedRow;
        return { ...prev, [key]: nextArr };
      });
    },
    []
  );

  const handleUpdateSummaryField = useCallback(
    (dataset: SummaryDatasetKey, seasonIdx: number, fieldIdx: number, value: string) => {
      if (!canEditRef.current) return;
      setAppState((prev) => {
        const key = `${dataset}Data` as
          | 'premierData'
          | 'championshipData'
          | 'relegationData'
          | 'uclData'
          | 'cupData';
        const nextArr = [...prev[key]];
        const row = [...(nextArr[seasonIdx] || [])];
        if (dataset === 'ucl' || dataset === 'cup') {
          while (row.length < 7) row.push('');
        }
        row[fieldIdx] = value;

        if (dataset === 'premier' || dataset === 'championship' || dataset === 'relegation') {
          row[7] = calcPts(row[3], row[4]);
          row[14] = calcPts(row[10], row[11]);
          row[21] = calcPts(row[17], row[18]);
        }

        nextArr[seasonIdx] = row;
        return { ...prev, [key]: nextArr };
      });
    },
    []
  );

  const handleInspectClub = useCallback(
    (clubName: string) => {
      setSelectedDossierClub(clubName);
      playNavCue();
      setAppState((prev) => ({
        ...prev,
        activeCategory: 'stats',
        activeTab: 'history',
      }));
    },
    [playNavCue]
  );

  const handleOpenTrophyCabinet = useCallback(
    (clubName: string) => {
      setSelectedDossierClub(clubName);
      playNavCue();
      setAppState((prev) => ({
        ...prev,
        activeCategory: 'stats',
        activeTab: 'cabinet',
      }));
    },
    [playNavCue]
  );

  const handleOpenSeasonSummary = useCallback(
    (seasonIndex: number) => {
      playNavCue();
      setAppState((prev) => ({
        ...prev,
        summarySeason: seasonIndex,
        activeCategory: 'stats',
        activeTab: 'summary',
      }));
    },
    [playNavCue]
  );

  const handleAddClub = useCallback((clubName: string) => {
    if (!canEditRef.current) return;
    const clean = clubName.trim().toUpperCase();
    if (!clean || clean === '-' || clean === '---') return;
    setAppState((prev) => {
      if (prev.clubsData.includes(clean)) return prev;
      return {
        ...prev,
        clubsData: [...prev.clubsData, clean],
        clubPlayers: {
          ...prev.clubPlayers,
          [clean]: prev.clubPlayers[clean] || ['', '', '', '', ''],
        },
      };
    });
  }, []);

  const handleRenameClubCascade = useCallback(
    (index: number, newNameRaw: string) => {
      if (!canEditRef.current) return;
      const trimmedNew = newNameRaw.trim().toUpperCase();
      if (!trimmedNew || trimmedNew === '-' || trimmedNew === '---') return;

      setAppState((prev) => {
        const oldName = prev.clubsData[index];
        if (!oldName) return prev;
        const oldUpper = oldName.trim().toUpperCase();
        if (trimmedNew === oldUpper) return prev;

        const nextClubs = [...prev.clubsData];
        nextClubs[index] = trimmedNew;

        const nextPlayers = { ...prev.clubPlayers };
        nextPlayers[trimmedNew] = nextPlayers[oldUpper] || ['', '', '', '', ''];
        delete nextPlayers[oldUpper];

        const nextMeta = { ...(prev.clubMeta || {}) };
        if (nextMeta[oldUpper]) {
          nextMeta[trimmedNew] = nextMeta[oldUpper];
          delete nextMeta[oldUpper];
        }

        const replaceIn2D = (rows: string[][], indices: number[]) =>
          rows.map((row) => {
            let changed = false;
            const copy = [...row];
            indices.forEach((colIdx) => {
              if (copy[colIdx] && copy[colIdx].trim().toUpperCase() === oldUpper) {
                copy[colIdx] = trimmedNew;
                changed = true;
              }
            });
            return changed ? copy : row;
          });

        let nextFullTables = prev.fullTables;
        if (prev.fullTables) {
          const updatedFull: Record<string, FullSeasonTable> = {};
          Object.entries(prev.fullTables).forEach(([k, tbl]) => {
            updatedFull[k] = {
              ...tbl,
              rows: tbl.rows.map((r) =>
                r.club.trim().toUpperCase() === oldUpper ? { ...r, club: trimmedNew } : r
              ),
            };
          });
          nextFullTables = updatedFull;
        }

        let nextCupTournaments = prev.cupTournaments;
        if (prev.cupTournaments) {
          const updatedCups: Record<string, CupSeasonArchive> = {};
          Object.entries(prev.cupTournaments).forEach(([k, arc]) => {
            updatedCups[k] = {
              ...arc,
              groups: arc.groups?.map((g) => ({
                ...g,
                rows: g.rows.map((r) =>
                  r.club.trim().toUpperCase() === oldUpper ? { ...r, club: trimmedNew } : r
                ),
              })),
              rounds: arc.rounds.map((rd) => ({
                ...rd,
                matches: rd.matches.map((m) => ({
                  ...m,
                  homeClub:
                    m.homeClub.trim().toUpperCase() === oldUpper ? trimmedNew : m.homeClub,
                  awayClub:
                    m.awayClub.trim().toUpperCase() === oldUpper ? trimmedNew : m.awayClub,
                })),
              })),
            };
          });
          nextCupTournaments = updatedCups;
        }

        return {
          ...prev,
          clubsData: nextClubs,
          clubPlayers: nextPlayers,
          clubMeta: nextMeta,
          premierData: replaceIn2D(prev.premierData, [1, 8, 15]),
          championshipData: replaceIn2D(prev.championshipData, [1, 8, 15]),
          relegationData: replaceIn2D(prev.relegationData, [1, 8, 15]),
          uclData: replaceIn2D(prev.uclData, [1, 4]),
          cupData: replaceIn2D(prev.cupData, [1, 4]),
          fullTables: nextFullTables,
          cupTournaments: nextCupTournaments,
        };
      });

      setSelectedDossierClub((curr) =>
        curr.trim().toUpperCase() === appState.clubsData[index]?.trim().toUpperCase()
          ? trimmedNew
          : curr
      );
    },
    [appState.clubsData]
  );

  const handleUpdateClubMeta = useCallback((clubName: string, meta: ClubMeta) => {
    if (!canEditRef.current) return;
    const clean = clubName.trim().toUpperCase();
    if (!clean) return;
    setAppState((prev) => ({
      ...prev,
      clubMeta: {
        ...(prev.clubMeta || {}),
        [clean]: meta,
      },
    }));
  }, []);

  const handleRemoveClub = useCallback((index: number) => {
    if (!canEditRef.current) return;
    setAppState((prev) => {
      const target = prev.clubsData[index];
      const nextClubs = prev.clubsData.filter((_, i) => i !== index);
      const nextPlayers = { ...prev.clubPlayers };
      const nextMeta = { ...(prev.clubMeta || {}) };
      if (target) {
        delete nextPlayers[target];
        delete nextMeta[target.trim().toUpperCase()];
      }
      return {
        ...prev,
        clubsData: nextClubs,
        clubPlayers: nextPlayers,
        clubMeta: nextMeta,
      };
    });
  }, []);

  const handleClearAllData = useCallback(() => {
    if (!canEditRef.current) return;
    clearPrimaryStorage();
    const fresh = createDefaultState();
    setAppState(fresh);
    setSourceKey(null);
    setSelectedDossierClub('');
    setClearModalOpen(false);
  }, []);

  const handleImportState = useCallback((imported: AppState) => {
    if (!canEditRef.current) return;
    setAppState(imported);
    saveStateToStorage(imported);
    setSourceKey(PRIMARY_STORAGE_KEY);
    setSelectedDossierClub(imported.clubsData[0] ?? '');
  }, []);

  const handleSaveFullTable = useCallback(
    (table: FullSeasonTable, options: SaveFullTableOptions) => {
      if (!canEditRef.current) return;
      setAppState((prev) => {
        const key = `${table.league}_${table.seasonIndex}`;
        const nextFullTables: Record<string, FullSeasonTable> = {
          ...(prev.fullTables || {}),
          [key]: table,
        };

        const idx = table.seasonIndex;
        let nextPremier = prev.premierData;
        let nextChamp = prev.championshipData;
        let nextRel = prev.relegationData;
        let nextClubs = prev.clubsData;
        let nextPlayers = prev.clubPlayers;

        const packThreeRows = (
          existingRow: string[] | undefined,
          three: typeof table.rows
        ): string[] => {
          const base = existingRow ? [...existingRow] : Array(22).fill('');
          base[0] = base[0] || `S${idx + 1}`;
          const offsets = [1, 8, 15];
          offsets.forEach((off, slotIdx) => {
            const item = three[slotIdx];
            if (!item) return;
            base[off] = item.club;
            base[off + 1] = String(item.mp);
            base[off + 2] = String(item.w);
            base[off + 3] = String(item.d);
            base[off + 4] = String(item.l);
            base[off + 5] = item.gd;
            base[off + 6] = String(item.pts);
          });
          return base;
        };

        if (options.syncTop3 && table.rows.length > 0) {
          const top3 = table.rows.slice(0, 3);
          if (table.league === 'premier') {
            nextPremier = [...prev.premierData];
            nextPremier[idx] = packThreeRows(nextPremier[idx], top3);
          } else {
            nextChamp = [...prev.championshipData];
            nextChamp[idx] = packThreeRows(nextChamp[idx], top3);
          }
        }

        if (options.syncRelegation && table.league === 'premier' && table.rows.length >= 4) {
          const bottom3 = table.rows.slice(-3);
          nextRel = [...prev.relegationData];
          nextRel[idx] = packThreeRows(nextRel[idx], bottom3);
        }

        if (options.autoAddClubs) {
          const existingSet = new Set(prev.clubsData.map((c) => c.trim().toUpperCase()));
          const additions: string[] = [];
          table.rows.forEach((r) => {
            const clean = r.club.trim().toUpperCase();
            if (clean && clean !== '-' && clean !== '---' && !existingSet.has(clean)) {
              existingSet.add(clean);
              additions.push(clean);
            }
          });
          if (additions.length > 0) {
            nextClubs = [...prev.clubsData, ...additions];
            nextPlayers = { ...prev.clubPlayers };
            additions.forEach((c) => {
              if (!nextPlayers[c]) nextPlayers[c] = ['', '', '', '', ''];
            });
          }
        }

        return {
          ...prev,
          fullTables: nextFullTables,
          premierData: nextPremier,
          championshipData: nextChamp,
          relegationData: nextRel,
          clubsData: nextClubs,
          clubPlayers: nextPlayers,
        };
      });
    },
    []
  );

  const handleDeleteFullTable = useCallback((key: string) => {
    if (!canEditRef.current) return;
    setAppState((prev) => {
      if (!prev.fullTables || !prev.fullTables[key]) return prev;
      const nextFull = { ...prev.fullTables };
      delete nextFull[key];
      return {
        ...prev,
        fullTables: nextFull,
      };
    });
  }, []);

  const handleSaveCupTournament = useCallback(
    (archive: CupSeasonArchive, options: SaveCupTournamentOptions) => {
      if (!canEditRef.current) return;
      setAppState((prev) => {
        const key = `${archive.competition}_${archive.seasonIndex}`;
        const nextCupTournaments: Record<string, CupSeasonArchive> = {
          ...(prev.cupTournaments || {}),
          [key]: archive,
        };

        let nextUcl = prev.uclData;
        let nextCup = prev.cupData;
        let nextClubs = prev.clubsData;
        let nextPlayers = prev.clubPlayers;

        if (options.syncFinalToFinalsTable && archive.rounds.length > 0) {
          const finalRound =
            archive.rounds.find((r) => r.code === 'F') ||
            archive.rounds[archive.rounds.length - 1];
          const finalMatch = finalRound?.matches?.[0];
          if (finalMatch && finalMatch.winnerSide && !finalMatch.isBye) {
            const winnerIsHome = finalMatch.winnerSide === 'home';
            const winner = winnerIsHome ? finalMatch.homeClub : finalMatch.awayClub;
            const runnerUp = winnerIsHome ? finalMatch.awayClub : finalMatch.homeClub;
            const winScore = winnerIsHome ? finalMatch.homeScore : finalMatch.awayScore;
            const runScore = winnerIsHome ? finalMatch.awayScore : finalMatch.homeScore;

            let penW = '';
            let penL = '';
            if (finalMatch.decidedBy === 'PENS' && finalMatch.penScore) {
              const pm = finalMatch.penScore.match(/(\d+)\s*-\s*(\d+)/);
              if (pm) {
                const a = parseInt(pm[1], 10);
                const b = parseInt(pm[2], 10);
                penW = String(Math.max(a, b));
                penL = String(Math.min(a, b));
              }
            }

            const idx = archive.seasonIndex;
            const dataset = archive.competition === 'ucl' ? [...prev.uclData] : [...prev.cupData];
            const existing = dataset[idx]
              ? [...dataset[idx]]
              : [`S${idx + 1}`, '', '', '', '', '', ''];
            while (existing.length < 7) existing.push('');
            existing[0] = existing[0] || `S${idx + 1}`;
            existing[1] = winner;
            existing[2] = winScore;
            existing[3] = runScore;
            existing[4] = runnerUp;
            if (penW || penL) {
              existing[5] = penW;
              existing[6] = penL;
            }
            dataset[idx] = existing;
            if (archive.competition === 'ucl') nextUcl = dataset;
            else nextCup = dataset;
          }
        }

        if (options.autoAddClubs) {
          const existingSet = new Set(prev.clubsData.map((c) => c.trim().toUpperCase()));
          const additions: string[] = [];
          const consider = (raw: string | undefined) => {
            const clean = (raw ?? '').trim().toUpperCase();
            if (
              clean &&
              clean !== 'BYE' &&
              clean !== '-' &&
              clean !== '---' &&
              !existingSet.has(clean)
            ) {
              existingSet.add(clean);
              additions.push(clean);
            }
          };
          archive.groups?.forEach((g) => g.rows.forEach((r) => consider(r.club)));
          archive.rounds.forEach((rd) =>
            rd.matches.forEach((m) => {
              consider(m.homeClub);
              consider(m.awayClub);
            })
          );
          if (additions.length > 0) {
            nextClubs = [...prev.clubsData, ...additions];
            nextPlayers = { ...prev.clubPlayers };
            additions.forEach((c) => {
              if (!nextPlayers[c]) nextPlayers[c] = ['', '', '', '', ''];
            });
          }
        }

        return {
          ...prev,
          cupTournaments: nextCupTournaments,
          uclData: nextUcl,
          cupData: nextCup,
          clubsData: nextClubs,
          clubPlayers: nextPlayers,
        };
      });
    },
    []
  );

  const handleDeleteCupTournament = useCallback((key: string) => {
    if (!canEditRef.current) return;
    setAppState((prev) => {
      if (!prev.cupTournaments || !prev.cupTournaments[key]) return prev;
      const nextMap = { ...prev.cupTournaments };
      delete nextMap[key];
      return {
        ...prev,
        cupTournaments: nextMap,
      };
    });
  }, []);

  const showClearButton =
    canEdit &&
    ![
      'race',
      'history',
      'cabinet',
      'alltime',
      'h2h',
      'dynasties',
      'predictions',
      'statmuse',
      'tweets',
    ].includes(appState.activeTab);

  return (
    <div className="relative min-h-screen flex flex-col bg-transparent text-[var(--sw-bright)]">
      {/* Vibrant Vice City Sunset Coastal Wave Backdrop & Corner Palms */}
      <DeepSpaceStarfieldCanvas
        theme={displayPrefs.theme}
        parallaxEnabled={displayPrefs.parallaxFx}
      />
      <StarbridgeViewportBezel theme={displayPrefs.theme} />

      {/* Brief Sunset Glow Flash on Mood Switch */}
      {bridgePulseKey > 0 && (
        <div
          key={bridgePulseKey}
          aria-hidden="true"
          className="sw-bridge-pulse fixed inset-0 pointer-events-none z-50"
          style={{
            background:
              'radial-gradient(ellipse 75% 65% at 50% 40%, var(--sw-holo-glow), transparent 72%)',
          }}
        />
      )}

      {/* Global Club Autocomplete Datalist */}
      <datalist id="clubsDatalist">
        {appState.clubsData.map((club) => (
          <option key={club} value={club} />
        ))}
      </datalist>

      {/* GTA 6 Pause-Menu Top Bar / Mobile Bottom-Tab Navigation */}
      <Sidebar
        activeCategory={appState.activeCategory}
        activeTab={appState.activeTab}
        displayPrefs={displayPrefs}
        isMobileUI={isMobileUI}
        isNarrowViewport={isNarrowViewport}
        saveLabel={saveLabel}
        showClearButton={showClearButton}
        canEdit={canEdit}
        isAdmin={isAdmin}
        cloudConfigured={isSupabaseConfigured}
        authEmail={authUser?.email ?? null}
        authBusy={cloudBusy}
        onSignInOwner={() => {
          setCloudMessage('');
          setLoginModalOpen(true);
        }}
        onSignOutOwner={() => void handleSignOutOwner()}
        onSelectTab={handleSelectTab}
        onChangeTheme={handleChangeTheme}
        onChangeLayoutMode={(mode: LayoutMode) => {
          playHoloClick(displayPrefs.theme, displayPrefs.soundEnabled);
          setDisplayPrefs((prev) => ({ ...prev, layoutMode: mode }));
        }}
        onToggleSound={handleToggleSound}
        onToggleCompactTables={handleToggleCompactTables}
        onOpenDataSync={() => {
          if (!canEdit) return;
          playHoloClick(displayPrefs.theme, displayPrefs.soundEnabled);
          setDataSyncOpen(true);
        }}
        onOpenClearModal={() => {
          if (!canEdit) return;
          playHoloClick(displayPrefs.theme, displayPrefs.soundEnabled);
          setClearModalOpen(true);
        }}
      />

      {/* Unified Main Viewport (Mobile-framed when Mobile UI is active; 1720px on Desktop) */}
      <div className={`relative z-10 flex-1 min-w-0 flex flex-col ${isMobileUI ? 'pb-20' : ''}`}>
        {/* Clean Contextual Page Title Strip */}
        <div
          className={
            isMobileUI
              ? `${isNarrowViewport ? 'w-full' : 'max-w-[480px] w-full mx-auto'} px-3 pt-3 pb-0.5`
              : 'max-w-[1720px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-1'
          }
        >
          <HolonetTitleCartridge
            section={pageMeta.section}
            title={!canEdit && appState.activeTab === 'fulltables' ? 'Full Standings' : pageMeta.title}
            theme={displayPrefs.theme}
          />
        </div>

        {/* Active View Viewport */}
        <main className={isMobileUI ? 'flex-1 w-full py-3' : 'flex-1 w-full py-4 sm:py-5'}>
          <div
            className={
              isMobileUI
                ? `${isNarrowViewport ? 'w-full' : 'max-w-[480px] w-full mx-auto'} px-3 min-w-0`
                : 'max-w-[1720px] w-full mx-auto px-4 sm:px-6 lg:px-8 min-w-0'
            }
          >
            {(appState.activeTab === 'premier' ||
              appState.activeTab === 'championship' ||
              appState.activeTab === 'relegation') && (
              <LeagueTableView
                mode={appState.activeTab}
                data={
                  appState.activeTab === 'premier'
                    ? appState.premierData
                    : appState.activeTab === 'championship'
                    ? appState.championshipData
                    : appState.relegationData
                }
                clubMeta={appState.clubMeta}
                currentPage={appState.currentPage}
                canEdit={canEdit}
                isMobile={isMobileUI}
                onChangePage={(page) =>
                  setAppState((prev) => ({ ...prev, currentPage: page }))
                }
                onUpdateRow={(seasonIdx, updatedRow) =>
                  handleUpdateLeagueRow(
                    appState.activeTab as 'premier' | 'championship' | 'relegation',
                    seasonIdx,
                    updatedRow
                  )
                }
                onOpenSeasonSummary={handleOpenSeasonSummary}
                onInspectClub={handleInspectClub}
              />
            )}

            {appState.activeTab === 'fulltables' && (
              <FullTablesView
                state={appState}
                compactTables={displayPrefs.compactTables}
                canEdit={canEdit}
                isMobile={isMobileUI}
                onSaveFullTable={handleSaveFullTable}
                onDeleteFullTable={handleDeleteFullTable}
                onInspectClub={handleInspectClub}
              />
            )}

            {(appState.activeTab === 'ucl' || appState.activeTab === 'cup') && (
              <CupTableView
                mode={appState.activeTab}
                state={appState}
                data={appState.activeTab === 'ucl' ? appState.uclData : appState.cupData}
                clubMeta={appState.clubMeta}
                currentPage={appState.currentPage}
                canEdit={canEdit}
                isMobile={isMobileUI}
                onChangePage={(page) =>
                  setAppState((prev) => ({ ...prev, currentPage: page }))
                }
                onUpdateRow={(seasonIdx, updatedRow) =>
                  handleUpdateCupRow(
                    appState.activeTab as 'ucl' | 'cup',
                    seasonIdx,
                    updatedRow
                  )
                }
                onSaveCupTournament={handleSaveCupTournament}
                onDeleteCupTournament={handleDeleteCupTournament}
                onInspectClub={handleInspectClub}
              />
            )}

            {appState.activeTab === 'summary' && (
              <SeasonSummaryView
                state={appState}
                canEdit={canEdit}
                isMobile={isMobileUI}
                onChangeSeason={(seasonIndex) => {
                  playHoloClick(displayPrefs.theme, displayPrefs.soundEnabled);
                  setAppState((prev) => ({ ...prev, summarySeason: seasonIndex }));
                }}
                onUpdateField={handleUpdateSummaryField}
                onInspectClub={handleInspectClub}
              />
            )}

            {appState.activeTab === 'misc' && (
              <MiscStatsView
                state={appState}
                isMobile={isMobileUI}
                onInspectClub={handleInspectClub}
              />
            )}

            {appState.activeTab === 'coefficient' && (
              <CoefficientView
                state={appState}
                compactTables={displayPrefs.compactTables}
                isMobile={isMobileUI}
                onInspectClub={handleInspectClub}
              />
            )}

            {appState.activeTab === 'history' && (
              <ClubDossierView
                state={appState}
                selectedClub={selectedDossierClub}
                isMobile={isMobileUI}
                onSelectClub={setSelectedDossierClub}
                onOpenTrophyCabinet={handleOpenTrophyCabinet}
                onOpenSeasonSummary={handleOpenSeasonSummary}
              />
            )}

            {appState.activeTab === 'cabinet' && (
              <TrophyCabinetView
                state={appState}
                selectedClub={selectedDossierClub}
                isMobile={isMobileUI}
                onSelectClub={setSelectedDossierClub}
                onOpenSeasonSummary={handleOpenSeasonSummary}
                onOpenClubDossier={handleInspectClub}
              />
            )}

            {(appState.activeTab === 'alltime' || appState.activeTab === 'race') && (
              <AllTimeHubView
                state={appState}
                theme={displayPrefs.theme}
                compactTables={displayPrefs.compactTables}
                isMobile={isMobileUI}
                initialSubTab={appState.activeTab === 'race' ? 'race' : 'standings'}
                onInspectClub={handleInspectClub}
                onOpenSeasonSummary={handleOpenSeasonSummary}
              />
            )}

            {appState.activeTab === 'h2h' && (
              <HeadToHeadView
                state={appState}
                isMobile={isMobileUI}
                onInspectClub={handleInspectClub}
                onOpenSeasonSummary={handleOpenSeasonSummary}
              />
            )}

            {appState.activeTab === 'dynasties' && (
              <DynastiesView
                state={appState}
                isMobile={isMobileUI}
                onInspectClub={handleInspectClub}
                onOpenSeasonSummary={handleOpenSeasonSummary}
              />
            )}

            {appState.activeTab === 'predictions' && (
              <PredictionsView
                state={appState}
                compactTables={displayPrefs.compactTables}
                isMobile={isMobileUI}
                canEdit={canEdit}
                onInspectClub={handleInspectClub}
                onOpenSeasonSummary={handleOpenSeasonSummary}
              />
            )}

            {appState.activeTab === 'statmuse' && (
              <StatMuseView
                state={appState}
                theme={displayPrefs.theme}
                isMobile={isMobileUI}
                onInspectClub={handleInspectClub}
                onOpenSeasonSummary={handleOpenSeasonSummary}
              />
            )}

            {appState.activeTab === 'clubs' && (
              <ClubsDatabaseView
                clubsData={appState.clubsData}
                clubMeta={appState.clubMeta}
                canEdit={canEdit}
                isMobile={isMobileUI}
                onInspectClub={handleInspectClub}
                onAddClub={handleAddClub}
                onRenameClub={handleRenameClubCascade}
                onUpdateClubMeta={handleUpdateClubMeta}
                onRemoveClub={handleRemoveClub}
              />
            )}

            {appState.activeTab === 'tweets' && (
              <TweetStudioView state={appState} isMobile={isMobileUI} />
            )}
          </div>
        </main>

        {/* Official FIA Broadcast Footer */}
        <footer
          className="w-full text-xs backdrop-blur-sm"
          style={{ backgroundColor: 'var(--sw-footer-bg)' }}
        >
          <div aria-hidden="true" className="f1-kerb-strip-thin w-full opacity-80" />
          <div
            className={
              isMobileUI
                ? `${isNarrowViewport ? 'w-full' : 'max-w-[480px] w-full mx-auto'} px-3 py-2.5 flex items-center justify-between gap-2`
                : 'max-w-[1720px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3'
            }
          >
            <div className="flex items-center gap-2 font-mono-tech tabular-nums">
              <span className="text-white font-semibold">{loggedSeasons}</span>
              <span className="text-white/35">/</span>
              <span className="text-white/60">100 SEASONS</span>
            </div>
            <span
              className="font-display text-xs tracking-[0.06em] uppercase truncate"
              style={{ color: 'var(--sw-muted)' }}
            >
              FIA FORMULA ONE · FORMULA TWO · LE MANS
            </span>
          </div>
        </footer>
      </div>

      {/* Clear All Data Confirmation Modal (Owner Only) */}
      {canEdit && (
        <ConfirmModal
          open={clearModalOpen}
          title="Clear All Archive Data"
          description="Permanently clear all 100 seasons, championship standings, constructors, full tables, and driver lineups? You can download a JSON backup from Cloud / Backup first."
          confirmLabel="Clear Everything"
          destructive
          onConfirm={handleClearAllData}
          onCancel={() => setClearModalOpen(false)}
        />
      )}

      {/* Backup & Restore / Supabase Cloud Sync Modal (Owner Only) */}
      {canEdit && (
        <DataSyncModal
          open={dataSyncOpen}
          state={appState}
          sourceKey={sourceKey}
          authEmail={authUser?.email ?? null}
          isAdmin={isAdmin}
          cloudConfigured={isSupabaseConfigured}
          cloudExists={cloudExists}
          cloudBusy={cloudBusy}
          cloudMessage={cloudMessage}
          onOpenOwnerLogin={() => {
            setDataSyncOpen(false);
            setCloudMessage('');
            setLoginModalOpen(true);
          }}
          onSignOutOwner={handleSignOutOwner}
          onPushToCloud={handlePushLocalToCloud}
          onPullFromCloud={handlePullCloudArchive}
          onImportState={handleImportState}
          onClose={() => setDataSyncOpen(false)}
        />
      )}

      {/* Supabase Owner Login Modal */}
      {isSupabaseConfigured && (
        <OwnerLoginModal
          open={loginModalOpen}
          busy={cloudBusy}
          message={cloudMessage}
          onSignInEmail={handleSignInEmailOwner}
          onClose={() => setLoginModalOpen(false)}
        />
      )}
    </div>
  );
}
