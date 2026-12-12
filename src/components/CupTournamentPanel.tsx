import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Save,
  ScanLine,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppState,
  CupBracketMatch,
  CupBracketRound,
  CupCompetitionId,
  CupDecisionType,
  CupGroupRow,
  CupGroupTable,
  CupRoundCode,
  CupSeasonArchive,
} from '../types';
import {
  createBlankBracketRounds,
  scanCupBracketWithOcr,
  scanCupGroupsWithOcr,
  validateCupBracket,
  validateCupGroups,
} from '../utils/cupOcr';
import { ClubCrest } from './ClubCrest';

export interface SaveCupTournamentOptions {
  syncFinalToFinalsTable: boolean;
  autoAddClubs: boolean;
}

interface CupTournamentPanelProps {
  mode: CupCompetitionId;
  state: AppState;
  canEdit?: boolean;
  isMobile?: boolean;
  onSaveTournament: (
    archive: CupSeasonArchive,
    options: SaveCupTournamentOptions
  ) => void;
  onDeleteTournament: (key: string) => void;
  onInspectClub?: (club: string) => void;
}

const ROUND_CODE_OPTIONS: { code: CupRoundCode; label: string }[] = [
  { code: 'PRELIM', label: 'PRELIMINARY' },
  { code: 'R32', label: 'ROUND OF 32' },
  { code: 'R16', label: 'ROUND OF 16' },
  { code: 'QF', label: 'QUARTER-FINALS' },
  { code: 'SF', label: 'SEMI-FINALS' },
  { code: 'F', label: 'FINAL' },
];

function cloneArchive(a: CupSeasonArchive): CupSeasonArchive {
  return {
    ...a,
    groups: a.groups
      ? a.groups.map((g) => ({
          name: g.name,
          rows: g.rows.map((r) => ({ ...r })),
        }))
      : undefined,
    rounds: a.rounds.map((rd) => ({
      code: rd.code,
      label: rd.label,
      matches: rd.matches.map((m) => ({ ...m })),
    })),
  };
}

export const CupTournamentPanel: React.FC<CupTournamentPanelProps> = ({
  mode,
  state,
  canEdit = false,
  isMobile = false,
  onSaveTournament,
  onDeleteTournament,
  onInspectClub,
}) => {
  const isHeist = mode === 'ucl';
  const competitionName = isHeist
    ? "FIA World Drivers' Championship Trophy"
    : 'The 24 Hours of Le Mans';

  // List all saved seasons for this cup competition
  const savedSeasonIndices = useMemo(() => {
    const out: number[] = [];
    const map = state.cupTournaments || {};
    for (let i = 0; i < 100; i++) {
      const arc = map[`${mode}_${i}`];
      if (arc && ((arc.rounds && arc.rounds.length > 0) || (arc.groups && arc.groups.length > 0))) {
        out.push(i);
      }
    }
    return out;
  }, [state.cupTournaments, mode]);

  // Default to latest archived season for this cup, or latest finals season, or S1
  const defaultSeasonIndex = useMemo(() => {
    if (savedSeasonIndices.length > 0) {
      return savedSeasonIndices[savedSeasonIndices.length - 1];
    }
    const legacy = isHeist ? state.uclData : state.cupData;
    for (let i = 99; i >= 0; i--) {
      if (legacy[i]?.[1]?.trim()) return i;
    }
    return 0;
  }, [savedSeasonIndices, isHeist, state.uclData, state.cupData]);

  const [seasonIndex, setSeasonIndex] = useState<number>(defaultSeasonIndex);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [draft, setDraft] = useState<CupSeasonArchive | null>(null);
  const [scanTarget, setScanTarget] = useState<'knockouts' | 'groups'>('knockouts');
  const [scanning, setScanning] = useState<boolean>(false);
  const [scanStatus, setScanStatus] = useState<string>('');
  const [scanError, setScanError] = useState<string>('');
  const [scanElapsed, setScanElapsed] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState<boolean>(true);
  const [syncFinal, setSyncFinal] = useState<boolean>(true);
  const [autoAddClubs, setAutoAddClubs] = useState<boolean>(true);
  const [savedNotice, setSavedNotice] = useState<string>('');
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [mobileRoundIdx, setMobileRoundIdx] = useState<number>(0);

  const koInputRef = useRef<HTMLInputElement | null>(null);
  const grpInputRef = useRef<HTMLInputElement | null>(null);

  // Sync season selection when switching between Heist and Sprunk Cup tabs
  useEffect(() => {
    setSeasonIndex(defaultSeasonIndex);
    setIsEditing(false);
    setDraft(null);
    setScanError('');
    setScanStatus('');
    setConfirmDelete(false);
  }, [mode, defaultSeasonIndex]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!canEdit) {
      setIsEditing(false);
      setDraft(null);
      setConfirmDelete(false);
      setScanError('');
      setScanStatus('');
      setSavedNotice('');
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  }, [canEdit]);

  const savedArchive = state.cupTournaments?.[`${mode}_${seasonIndex}`] ?? null;
  const activeArchive = canEdit && isEditing && draft ? draft : savedArchive;

  const ensureDraft = (): CupSeasonArchive => {
    if (draft) return cloneArchive(draft);
    if (savedArchive) return cloneArchive(savedArchive);
    return {
      competition: mode,
      seasonIndex,
      rounds: [],
      groups: undefined,
      updatedAt: new Date().toISOString(),
    };
  };

  const handleSelectSeason = (nextIdx: number) => {
    setSeasonIndex(nextIdx);
    setMobileRoundIdx(0);
    setIsEditing(false);
    setDraft(null);
    setScanError('');
    setSavedNotice('');
    setConfirmDelete(false);
  };

  const handleScanFile = async (file: File, target: 'knockouts' | 'groups') => {
    if (!canEdit) return;
    setScanError('');
    setSavedNotice('');
    setScanning(true);
    setScanTarget(target);
    setScanStatus(
      target === 'knockouts'
        ? 'Preparing knockout bracket scanner...'
        : 'Preparing group stage scanner...'
    );

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextUrl = URL.createObjectURL(file);
    setPreviewUrl(nextUrl);
    setShowPreview(true);

    try {
      const base = ensureDraft();

      if (target === 'knockouts') {
        const res = await scanCupBracketWithOcr(
          file,
          mode,
          state.clubsData,
          (msg) => setScanStatus(msg)
        );
        const resolvedSeason =
          res.detectedSeason && res.detectedSeason >= 1 && res.detectedSeason <= 100
            ? res.detectedSeason - 1
            : seasonIndex;

        // If OCR detected a specific season (e.g. "HEIST 4" -> S4), preserve any existing groups from that season
        const targetExisting = state.cupTournaments?.[`${mode}_${resolvedSeason}`];
        const nextDraft: CupSeasonArchive = {
          competition: mode,
          seasonIndex: resolvedSeason,
          title: res.detectedTitle || base.title,
          groups:
            resolvedSeason === seasonIndex
              ? base.groups ?? targetExisting?.groups
              : targetExisting?.groups,
          rounds: res.rounds,
          updatedAt: new Date().toISOString(),
        };
        setSeasonIndex(resolvedSeason);
        setDraft(nextDraft);
        setIsEditing(true);
        setScanElapsed(res.elapsedMs);
        setScanStatus(
          `Detected ${res.rounds.length} rounds (${res.rounds.reduce((s, r) => s + r.matches.length, 0)} ties)${
            res.detectedSeason ? ` · Auto-matched Season ${res.detectedSeason}` : ''
          }`
        );
      } else {
        const res = await scanCupGroupsWithOcr(file, state.clubsData, (msg) =>
          setScanStatus(msg)
        );
        const resolvedSeason =
          res.detectedSeason && res.detectedSeason >= 1 && res.detectedSeason <= 100
            ? res.detectedSeason - 1
            : seasonIndex;

        const targetExisting = state.cupTournaments?.[`${mode}_${resolvedSeason}`];
        const nextDraft: CupSeasonArchive = {
          competition: mode,
          seasonIndex: resolvedSeason,
          title: res.detectedTitle || base.title,
          groups: res.groups,
          rounds:
            resolvedSeason === seasonIndex
              ? base.rounds.length > 0
                ? base.rounds
                : targetExisting?.rounds || []
              : targetExisting?.rounds || [],
          updatedAt: new Date().toISOString(),
        };
        setSeasonIndex(resolvedSeason);
        setDraft(nextDraft);
        setIsEditing(true);
        setScanElapsed(res.elapsedMs);
        setScanStatus(
          `Detected ${res.groups.length} groups (${res.groups.reduce((s, g) => s + g.rows.length, 0)} clubs)${
            res.detectedSeason ? ` · Auto-matched Season ${res.detectedSeason}` : ''
          }`
        );
      }
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'OCR scan failed. Try a clearer screenshot or manual entry.'
      );
      setScanStatus('');
    } finally {
      setScanning(false);
    }
  };

  // Global paste (Ctrl+V) support while viewing Brackets & Groups (Owner Only)
  useEffect(() => {
    if (!canEdit) return;
    const onPaste = (e: ClipboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            handleScanFile(file, isHeist ? scanTarget : 'knockouts');
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const handleStartManualBracket = (startStage: 'R32' | 'R16' | 'QF' | 'SF') => {
    if (!canEdit) return;
    const base = ensureDraft();
    base.seasonIndex = seasonIndex;
    base.rounds = createBlankBracketRounds(startStage);
    setDraft(base);
    setIsEditing(true);
    setScanError('');
    setSavedNotice('');
  };

  const handleAddBlankGroup = () => {
    if (!canEdit) return;
    const base = ensureDraft();
    base.seasonIndex = seasonIndex;
    const existingGroups = base.groups ? [...base.groups] : [];
    const nextLetter = String.fromCharCode(65 + (existingGroups.length % 26));
    existingGroups.push({
      name: `GROUP ${nextLetter}`,
      rows: Array.from({ length: 4 }, (_, idx) => ({
        pos: idx + 1,
        club: '',
        mp: 3,
        gd: '0',
        pts: 0,
        qualified: idx < 2,
      })),
    });
    base.groups = existingGroups;
    setDraft(base);
    setIsEditing(true);
    setScanError('');
  };

  const updateDraft = (updater: (cur: CupSeasonArchive) => CupSeasonArchive) => {
    if (!canEdit) return;
    setDraft((prev) => {
      const base = prev ? cloneArchive(prev) : ensureDraft();
      return updater(base);
    });
  };

  const handleUpdateMatch = (
    roundIdx: number,
    matchIdx: number,
    patch: Partial<CupBracketMatch>
  ) => {
    updateDraft((cur) => {
      const match = cur.rounds[roundIdx]?.matches[matchIdx];
      if (!match) return cur;
      const updated: CupBracketMatch = { ...match, ...patch };
      if (patch.isBye === true) {
        updated.awayClub = updated.awayClub || 'BYE';
        updated.homeScore = '';
        updated.awayScore = '';
        updated.decidedBy = 'BYE';
        if (!updated.winnerSide) {
          updated.winnerSide = updated.homeClub === 'BYE' ? 'away' : 'home';
        }
      } else if (patch.isBye === false && updated.decidedBy === 'BYE') {
        updated.decidedBy = 'REG';
        if (updated.awayClub === 'BYE') updated.awayClub = '';
      }
      cur.rounds[roundIdx].matches[matchIdx] = updated;
      return cur;
    });
  };

  const handleAddMatchToRound = (roundIdx: number) => {
    updateDraft((cur) => {
      const round = cur.rounds[roundIdx];
      if (!round) return cur;
      round.matches.push({
        id: `${round.code}_${roundIdx}_${round.matches.length}_${Date.now()}`,
        homeClub: '',
        awayClub: '',
        homeScore: '',
        awayScore: '',
        isBye: false,
        winnerSide: null,
        decidedBy: 'REG',
      });
      return cur;
    });
  };

  const handleRemoveMatch = (roundIdx: number, matchIdx: number) => {
    updateDraft((cur) => {
      const round = cur.rounds[roundIdx];
      if (!round) return cur;
      round.matches.splice(matchIdx, 1);
      return cur;
    });
  };

  const handleAddRound = () => {
    updateDraft((cur) => {
      const used = new Set(cur.rounds.map((r) => r.code));
      const nextDef =
        ROUND_CODE_OPTIONS.find((o) => !used.has(o.code)) || ROUND_CODE_OPTIONS[2];
      cur.rounds.push({
        code: nextDef.code,
        label: nextDef.label,
        matches: [
          {
            id: `${nextDef.code}_${cur.rounds.length}_0_${Date.now()}`,
            homeClub: '',
            awayClub: '',
            homeScore: '',
            awayScore: '',
            isBye: false,
            winnerSide: null,
            decidedBy: 'REG',
          },
        ],
      });
      return cur;
    });
  };

  const handleRemoveRound = (roundIdx: number) => {
    updateDraft((cur) => {
      cur.rounds.splice(roundIdx, 1);
      return cur;
    });
  };

  const handleUpdateGroupRow = (
    groupIdx: number,
    rowIdx: number,
    patch: Partial<CupGroupRow>
  ) => {
    updateDraft((cur) => {
      if (!cur.groups?.[groupIdx]?.rows[rowIdx]) return cur;
      cur.groups[groupIdx].rows[rowIdx] = {
        ...cur.groups[groupIdx].rows[rowIdx],
        ...patch,
      };
      return cur;
    });
  };

  const handleAddGroupRow = (groupIdx: number) => {
    updateDraft((cur) => {
      if (!cur.groups?.[groupIdx]) return cur;
      const rows = cur.groups[groupIdx].rows;
      rows.push({
        pos: rows.length + 1,
        club: '',
        mp: 3,
        gd: '0',
        pts: 0,
        qualified: false,
      });
      return cur;
    });
  };

  const handleRemoveGroupRow = (groupIdx: number, rowIdx: number) => {
    updateDraft((cur) => {
      if (!cur.groups?.[groupIdx]) return cur;
      cur.groups[groupIdx].rows.splice(rowIdx, 1);
      cur.groups[groupIdx].rows.forEach((r, idx) => {
        r.pos = idx + 1;
      });
      return cur;
    });
  };

  const handleRemoveGroup = (groupIdx: number) => {
    updateDraft((cur) => {
      if (!cur.groups) return cur;
      cur.groups.splice(groupIdx, 1);
      if (cur.groups.length === 0) cur.groups = undefined;
      return cur;
    });
  };

  const handleSave = () => {
    if (!canEdit || !draft) return;
    const cleaned: CupSeasonArchive = {
      competition: mode,
      seasonIndex,
      title: draft.title,
      groups:
        draft.groups && draft.groups.length > 0
          ? draft.groups
              .map((g) => ({
                name: g.name.trim().toUpperCase() || 'GROUP',
                rows: g.rows
                  .filter((r) => r.club.trim() !== '')
                  .map((r, idx) => ({
                    ...r,
                    pos: idx + 1,
                    club: r.club.trim().toUpperCase(),
                    gd: r.gd.trim() || '0',
                  })),
              }))
              .filter((g) => g.rows.length > 0)
          : undefined,
      rounds: draft.rounds
        .map((rd) => ({
          ...rd,
          label: rd.label.trim().toUpperCase() || rd.code,
          matches: rd.matches
            .filter((m) => m.homeClub.trim() !== '' || m.awayClub.trim() !== '')
            .map((m) => ({
              ...m,
              homeClub: m.homeClub.trim().toUpperCase(),
              awayClub: m.awayClub.trim().toUpperCase(),
              homeScore: m.homeScore.trim(),
              awayScore: m.awayScore.trim(),
              legSummary: m.legSummary?.trim() || undefined,
              penScore: m.penScore?.trim() || undefined,
            })),
        }))
        .filter((rd) => rd.matches.length > 0),
      updatedAt: new Date().toISOString(),
    };

    if (cleaned.rounds.length === 0 && (!cleaned.groups || cleaned.groups.length === 0)) {
      setScanError('Add at least one group or knockout match before saving.');
      return;
    }

    onSaveTournament(cleaned, {
      syncFinalToFinalsTable: syncFinal,
      autoAddClubs,
    });
    setIsEditing(false);
    setDraft(null);
    setSavedNotice(`Saved ${competitionName} Season ${seasonIndex + 1} archive.`);
    setScanError('');
  };

  const handleDeleteCurrent = () => {
    if (!canEdit) return;
    onDeleteTournament(`${mode}_${seasonIndex}`);
    setIsEditing(false);
    setDraft(null);
    setConfirmDelete(false);
    setSavedNotice(`Deleted Season ${seasonIndex + 1} bracket & group archive.`);
  };

  const bracketValidation = useMemo(
    () => (activeArchive?.rounds?.length ? validateCupBracket(activeArchive.rounds) : null),
    [activeArchive]
  );

  const groupValidations = useMemo(
    () => (activeArchive?.groups?.length ? validateCupGroups(activeArchive.groups) : []),
    [activeArchive]
  );

  const finalChampion = useMemo(() => {
    if (!activeArchive?.rounds?.length) return null;
    const finalRound =
      activeArchive.rounds.find((r) => r.code === 'F') ||
      activeArchive.rounds[activeArchive.rounds.length - 1];
    const finalMatch = finalRound?.matches?.[0];
    if (!finalMatch || !finalMatch.winnerSide) return null;
    return finalMatch.winnerSide === 'home' ? finalMatch.homeClub : finalMatch.awayClub;
  }, [activeArchive]);

  return (
    <div className="space-y-4">
      {/* Season & Quick Archive Toolbar */}
      <div className="sw-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <label
              htmlFor="cup-arc-season"
              className="font-mono-tech text-xs uppercase"
              style={{ color: 'var(--sw-muted)' }}
            >
              Season
            </label>
            <select
              id="cup-arc-season"
              value={seasonIndex}
              onChange={(e) => handleSelectSeason(Number(e.target.value))}
              className="sw-input px-3 py-1.5 font-mono-tech text-xs font-bold"
            >
              {Array.from({ length: 100 }, (_, i) => {
                const hasData = Boolean(state.cupTournaments?.[`${mode}_${i}`]);
                return (
                  <option key={i} value={i}>
                    Season {i + 1}
                    {hasData ? ' ★' : ''}
                  </option>
                );
              })}
            </select>
          </div>

          {savedSeasonIndices.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap">
              <span className="font-mono-tech text-[11px] mr-1" style={{ color: 'var(--sw-muted)' }}>
                Archived:
              </span>
              {savedSeasonIndices.map((sIdx) => {
                const active = sIdx === seasonIndex;
                return (
                  <button
                    key={sIdx}
                    type="button"
                    onClick={() => handleSelectSeason(sIdx)}
                    className="px-2 py-1 font-mono-tech text-xs font-bold rounded-[2px] border transition-colors tabular-nums"
                    style={{
                      borderColor: active ? 'var(--sw-primary)' : 'var(--sw-dim)',
                      backgroundColor: active ? 'var(--sw-primary)' : 'transparent',
                      color: active ? 'var(--sw-on-accent)' : 'var(--sw-bright)',
                    }}
                  >
                    S{sIdx + 1}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {canEdit && (
        <div className="flex items-center gap-2 flex-wrap">
          {savedArchive && !isEditing && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDraft(cloneArchive(savedArchive));
                  setIsEditing(true);
                  setSavedNotice('');
                }}
                className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Archive
              </button>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="px-2.5 py-1.5 font-mono-tech text-xs border border-[var(--sw-dim)] hover:border-[var(--sw-danger)] hover:text-[var(--sw-danger)] transition-colors inline-flex items-center gap-1"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDeleteCurrent}
                    className="px-2.5 py-1.5 font-mono-tech text-xs font-bold bg-[var(--sw-danger)] text-white rounded-[2px]"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2 py-1.5 font-mono-tech text-xs text-white/70 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        )}
      </div>

      {/* OCR Scanner Upload Strip (Owner Only) */}
      {canEdit && (
      <div className="sw-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScanLine className="w-4 h-4" style={{ color: 'var(--sw-primary)' }} />
            <h3
              className="font-display text-sm uppercase tracking-wider"
              style={{ color: 'var(--sw-primary)' }}
            >
              {competitionName} Screenshot Scanner &amp; Manual Builder
            </h3>
          </div>
          <span className="font-mono-tech text-[11px] inline-flex items-center gap-1.5" style={{ color: 'var(--sw-muted)' }}>
            <ClipboardPaste className="w-3.5 h-3.5" />
            Paste screenshot anytime with Ctrl+V
          </span>
        </div>

        <div className={`grid grid-cols-1 ${isHeist ? 'md:grid-cols-2' : ''} gap-3`}>
          {/* Knockouts Drop / Upload Box */}
          <div
            onClick={() => {
              setScanTarget('knockouts');
              koInputRef.current?.click();
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f && f.type.startsWith('image/')) handleScanFile(f, 'knockouts');
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setScanTarget('knockouts');
                koInputRef.current?.click();
              }
            }}
            className="border border-dashed p-4 cursor-pointer transition-colors hover:bg-[var(--sw-surface-hover)] flex items-center justify-between gap-3"
            style={{
              borderColor:
                scanTarget === 'knockouts' ? 'var(--sw-primary)' : 'var(--sw-border)',
              backgroundColor: 'rgba(10, 12, 18, 0.45)',
            }}
          >
            <input
              ref={koInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleScanFile(f, 'knockouts');
                e.target.value = '';
              }}
            />
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 shrink-0 flex items-center justify-center rounded-[2px] border"
                style={{
                  borderColor: 'var(--sw-border)',
                  backgroundColor: 'var(--sw-surface-elevated)',
                  color: 'var(--sw-primary)',
                }}
              >
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-xs uppercase tracking-wider text-white">
                  Scan {isHeist ? 'WDC Trophy Knockouts Bracket' : '24h of Le Mans Bracket'}
                </div>
                <div className="font-mono-tech text-[11px] truncate" style={{ color: 'var(--sw-muted)' }}>
                  {isHeist
                    ? 'Auto-detects R32/R16/QF/SF/Final, winners, BYEs, 2-leg scores & AET/PENS'
                    : 'Auto-detects R32/R16/QF/SF/Final, winners, single-leg scores & BYEs'}
                </div>
              </div>
            </div>
            <span className="font-mono-tech text-[11px] uppercase font-bold shrink-0" style={{ color: 'var(--sw-primary)' }}>
              Upload PNG
            </span>
          </div>

          {/* WDC Trophy Group Stage Drop / Upload Box */}
          {isHeist && (
            <div
              onClick={() => {
                setScanTarget('groups');
                grpInputRef.current?.click();
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f && f.type.startsWith('image/')) handleScanFile(f, 'groups');
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setScanTarget('groups');
                  grpInputRef.current?.click();
                }
              }}
              className="border border-dashed p-4 cursor-pointer transition-colors hover:bg-[var(--sw-surface-hover)] flex items-center justify-between gap-3"
              style={{
                borderColor:
                  scanTarget === 'groups' ? 'var(--sw-holo)' : 'var(--sw-border)',
                backgroundColor: 'rgba(10, 12, 18, 0.45)',
              }}
            >
              <input
                ref={grpInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleScanFile(f, 'groups');
                  e.target.value = '';
                }}
              />
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 shrink-0 flex items-center justify-center rounded-[2px] border"
                  style={{
                    borderColor: 'var(--sw-border)',
                    backgroundColor: 'var(--sw-surface-elevated)',
                    color: 'var(--sw-holo)',
                  }}
                >
                  <Upload className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-xs uppercase tracking-wider text-white">
                    Scan Group Stage Final Tables
                  </div>
                  <div className="font-mono-tech text-[11px] truncate" style={{ color: 'var(--sw-muted)' }}>
                    Any group count &amp; sizes · Gold qualifier bar vs Grouped · P / GD / PTS
                  </div>
                </div>
              </div>
              <span className="font-mono-tech text-[11px] uppercase font-bold shrink-0" style={{ color: 'var(--sw-holo)' }}>
                Upload PNG
              </span>
            </div>
          )}
        </div>

        {/* Manual Creation Shortcuts */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--sw-dim)]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono-tech text-[11px] uppercase" style={{ color: 'var(--sw-muted)' }}>
              Manual entry:
            </span>
            <button
              type="button"
              onClick={() => handleStartManualBracket('R32')}
              className="px-2.5 py-1 font-mono-tech text-[11px] border border-[var(--sw-dim)] hover:border-[var(--sw-primary)] text-white/80 hover:text-white transition-colors"
            >
              + R32 Bracket
            </button>
            <button
              type="button"
              onClick={() => handleStartManualBracket('R16')}
              className="px-2.5 py-1 font-mono-tech text-[11px] border border-[var(--sw-dim)] hover:border-[var(--sw-primary)] text-white/80 hover:text-white transition-colors"
            >
              + R16 Bracket
            </button>
            <button
              type="button"
              onClick={() => handleStartManualBracket('QF')}
              className="px-2.5 py-1 font-mono-tech text-[11px] border border-[var(--sw-dim)] hover:border-[var(--sw-primary)] text-white/80 hover:text-white transition-colors"
            >
              + QF Bracket
            </button>
            {isHeist && (
              <button
                type="button"
                onClick={handleAddBlankGroup}
                className="px-2.5 py-1 font-mono-tech text-[11px] border border-[var(--sw-dim)] hover:border-[var(--sw-holo)] text-white/80 hover:text-white transition-colors"
              >
                + Add Group
              </button>
            )}
          </div>

          {isHeist && (
            <div className="flex items-center gap-1.5 font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
              <span>Ctrl+V target:</span>
              <button
                type="button"
                onClick={() => setScanTarget('knockouts')}
                className="px-2 py-0.5 border transition-colors"
                style={{
                  borderColor: scanTarget === 'knockouts' ? 'var(--sw-primary)' : 'var(--sw-dim)',
                  color: scanTarget === 'knockouts' ? 'var(--sw-primary)' : 'var(--sw-muted)',
                }}
              >
                Knockouts
              </button>
              <button
                type="button"
                onClick={() => setScanTarget('groups')}
                className="px-2 py-0.5 border transition-colors"
                style={{
                  borderColor: scanTarget === 'groups' ? 'var(--sw-holo)' : 'var(--sw-dim)',
                  color: scanTarget === 'groups' ? 'var(--sw-holo)' : 'var(--sw-muted)',
                }}
              >
                Groups
              </button>
            </div>
          )}
        </div>

        {/* Status / Progress / Errors */}
        {scanning && (
          <div className="flex items-center gap-2.5 px-3 py-2 bg-[var(--sw-surface-elevated)] border border-[var(--sw-border)] font-mono-tech text-xs">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: 'var(--sw-primary)' }} />
            <span className="text-white">{scanStatus || 'Scanning tournament image...'}</span>
          </div>
        )}

        {!scanning && scanStatus && !scanError && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[var(--sw-surface-elevated)] border border-[var(--sw-border)] font-mono-tech text-xs">
            <span className="inline-flex items-center gap-2" style={{ color: 'var(--sw-promo)' }}>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {scanStatus}
              {scanElapsed !== null ? ` · ${(scanElapsed / 1000).toFixed(1)}s` : ''}
            </span>
            {previewUrl && (
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-white/80 hover:text-white"
              >
                {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showPreview ? 'Hide Screenshot' : 'Show Screenshot'}
              </button>
            )}
          </div>
        )}

        {scanError && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 border border-[var(--sw-danger)] bg-[rgba(255,68,94,0.08)] font-mono-tech text-xs text-[var(--sw-danger)]">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {scanError}
            </span>
            <button type="button" onClick={() => setScanError('')} aria-label="Dismiss error">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {savedNotice && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 border border-[var(--sw-promo)] bg-[rgba(52,211,153,0.08)] font-mono-tech text-xs" style={{ color: 'var(--sw-promo)' }}>
            <span className="inline-flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              {savedNotice}
            </span>
            <button type="button" onClick={() => setSavedNotice('')} aria-label="Dismiss notice">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
      )}

      {/* Collapsible Reference Screenshot Preview */}
      {canEdit && previewUrl && showPreview && isEditing && (
        <div className="sw-panel p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono-tech text-xs uppercase" style={{ color: 'var(--sw-muted)' }}>
              Uploaded Reference Image — Verify OCR below
            </span>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="font-mono-tech text-xs text-white/70 hover:text-white inline-flex items-center gap-1"
            >
              <EyeOff className="w-3.5 h-3.5" /> Hide
            </button>
          </div>
          <div className="max-h-[380px] overflow-auto border border-[var(--sw-dim)] bg-black">
            <img
              src={previewUrl}
              alt="Scanned tournament reference"
              className="w-full h-auto object-contain"
            />
          </div>
        </div>
      )}

      {/* ==================== EDIT / VERIFICATION STUDIO ==================== */}
      {canEdit && isEditing && draft && (
        <div className="space-y-4">
          {/* Save & Validation Action Bar */}
          <div className="sw-panel p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-display text-sm uppercase tracking-wider" style={{ color: 'var(--sw-primary)' }}>
                Review &amp; Correct — {competitionName} Season {seasonIndex + 1}
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono-tech text-xs">
                {bracketValidation && (
                  <span
                    className="inline-flex items-center gap-1.5"
                    style={{
                      color:
                        bracketValidation.issueCount === 0
                          ? 'var(--sw-promo)'
                          : 'var(--sw-primary)',
                    }}
                  >
                    {bracketValidation.issueCount === 0 ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {bracketValidation.issueCount === 0
                      ? `All ${bracketValidation.totalMatches} knockout ties verified`
                      : `${bracketValidation.issueCount} knockout check${bracketValidation.issueCount > 1 ? 's' : ''} to review`}
                  </span>
                )}
                {groupValidations.length > 0 && (
                  <span
                    className="inline-flex items-center gap-1.5"
                    style={{
                      color: groupValidations.every((g) => g.issues.length === 0)
                        ? 'var(--sw-promo)'
                        : 'var(--sw-primary)',
                    }}
                  >
                    {groupValidations.every((g) => g.issues.length === 0) ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {groupValidations.every((g) => g.issues.length === 0)
                      ? `All ${groupValidations.length} groups balanced (ΣGD = 0)`
                      : `${groupValidations.filter((g) => g.issues.length > 0).length} group check(s) to review`}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 font-mono-tech text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={syncFinal}
                  onChange={(e) => setSyncFinal(e.target.checked)}
                  className="accent-[var(--sw-primary)]"
                />
                <span>Sync Final → Finals Table</span>
              </label>
              <label className="inline-flex items-center gap-2 font-mono-tech text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoAddClubs}
                  onChange={(e) => setAutoAddClubs(e.target.checked)}
                  className="accent-[var(--sw-primary)]"
                />
                <span>Auto-register new constructors</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setDraft(null);
                  }}
                  className="px-3 py-1.5 font-mono-tech text-xs border border-[var(--sw-dim)] text-white/75 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="sw-btn inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Season {seasonIndex + 1}
                </button>
              </div>
            </div>
          </div>

          {/* Validation Warnings Drawer (only if any issues exist) */}
          {((bracketValidation && bracketValidation.issues.length > 0) ||
            groupValidations.some((g) => g.issues.length > 0)) && (
            <div className="sw-panel p-3 border-[var(--sw-primary)] bg-[rgba(245,197,24,0.06)] space-y-1 font-mono-tech text-xs">
              <div className="font-bold uppercase" style={{ color: 'var(--sw-primary)' }}>
                Verification Checks
              </div>
              <ul className="space-y-0.5 text-white/85">
                {bracketValidation?.issues.slice(0, 8).map((iss, idx) => (
                  <li key={`b-${idx}`}>• {iss.message}</li>
                ))}
                {groupValidations.flatMap((g) =>
                  g.issues.map((iss, idx) => (
                    <li key={`g-${g.groupIndex}-${idx}`}>
                      • {g.groupName}: {iss}
                    </li>
                  ))
                )}
              </ul>
            </div>
          )}

          {/* Knockout Bracket Manual / OCR Verification Editor */}
          <div className="sw-panel p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--sw-dim)]">
              <h4 className="font-display text-sm uppercase tracking-wider text-white">
                Knockout Bracket ({draft.rounds.length} Rounds)
              </h4>
              <button
                type="button"
                onClick={handleAddRound}
                className="px-2.5 py-1 font-mono-tech text-xs border border-[var(--sw-dim)] hover:border-[var(--sw-primary)] text-white/85 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Round
              </button>
            </div>

            {draft.rounds.length === 0 ? (
              <p className="font-mono-tech text-xs py-4 text-center" style={{ color: 'var(--sw-muted)' }}>
                No knockout rounds loaded yet. Upload a bracket screenshot above or click a manual template button.
              </p>
            ) : (
              <div className="space-y-4">
                {draft.rounds.map((round, rIdx) => (
                  <div
                    key={`${round.code}-${rIdx}`}
                    className="border border-[var(--sw-dim)] bg-[rgba(10,12,18,0.55)] p-3 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <select
                          value={round.code}
                          onChange={(e) => {
                            const nextCode = e.target.value as CupRoundCode;
                            const label =
                              ROUND_CODE_OPTIONS.find((o) => o.code === nextCode)?.label ||
                              nextCode;
                            updateDraft((cur) => {
                              cur.rounds[rIdx].code = nextCode;
                              cur.rounds[rIdx].label = label;
                              return cur;
                            });
                          }}
                          className="sw-input px-2.5 py-1 font-mono-tech text-xs font-bold"
                        >
                          {ROUND_CODE_OPTIONS.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <span className="font-mono-tech text-xs" style={{ color: 'var(--sw-muted)' }}>
                          {round.matches.length} {round.matches.length === 1 ? 'tie' : 'ties'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddMatchToRound(rIdx)}
                          className="px-2 py-1 font-mono-tech text-[11px] border border-[var(--sw-dim)] hover:border-[var(--sw-primary)] text-white/80 inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Add Tie
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRound(rIdx)}
                          className="p-1 text-white/50 hover:text-[var(--sw-danger)]"
                          title="Remove round"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
                      {round.matches.map((match, mIdx) => (
                        <div
                          key={match.id}
                          className="border border-[var(--sw-dim)] bg-[var(--sw-surface)] p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px]">
                            <span style={{ color: 'var(--sw-muted)' }}>
                              {round.code} #{mIdx + 1}
                            </span>
                            <div className="flex items-center gap-2">
                              <label className="inline-flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={match.isBye}
                                  onChange={(e) =>
                                    handleUpdateMatch(rIdx, mIdx, { isBye: e.target.checked })
                                  }
                                  className="accent-[var(--sw-primary)]"
                                />
                                <span>BYE</span>
                              </label>
                              {!match.isBye && (
                                <select
                                  value={match.decidedBy || 'REG'}
                                  onChange={(e) =>
                                    handleUpdateMatch(rIdx, mIdx, {
                                      decidedBy: e.target.value as CupDecisionType,
                                    })
                                  }
                                  className="sw-input px-1.5 py-0.5 text-[11px]"
                                >
                                  <option value="REG">REG</option>
                                  <option value="AET">AET</option>
                                  <option value="PENS">PENS</option>
                                </select>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveMatch(rIdx, mIdx)}
                                className="text-white/45 hover:text-[var(--sw-danger)]"
                                title="Remove tie"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Top Team Row */}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateMatch(rIdx, mIdx, {
                                  winnerSide: match.winnerSide === 'home' ? null : 'home',
                                })
                              }
                              title="Mark top club as winner"
                              className="w-7 h-8 shrink-0 flex items-center justify-center border font-mono-tech text-[11px] font-bold transition-colors"
                              style={{
                                borderColor:
                                  match.winnerSide === 'home'
                                    ? 'var(--sw-primary)'
                                    : 'var(--sw-dim)',
                                backgroundColor:
                                  match.winnerSide === 'home'
                                    ? 'var(--sw-primary)'
                                    : 'transparent',
                                color:
                                  match.winnerSide === 'home'
                                    ? 'var(--sw-on-accent)'
                                    : 'var(--sw-muted)',
                              }}
                            >
                              W
                            </button>
                            <input
                              type="text"
                              list="clubsDatalist"
                              value={match.homeClub}
                              onChange={(e) =>
                                handleUpdateMatch(rIdx, mIdx, {
                                  homeClub: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder="TOP CONSTRUCTOR..."
                              className="sw-input flex-1 min-w-0 px-2.5 py-1.5 font-mono-tech text-xs uppercase font-bold"
                            />
                            {!match.isBye && (
                              <input
                                type="text"
                                inputMode="numeric"
                                value={match.homeScore}
                                onChange={(e) =>
                                  handleUpdateMatch(rIdx, mIdx, {
                                    homeScore: e.target.value.replace(/[^0-9]/g, ''),
                                  })
                                }
                                placeholder="0"
                                className="sw-input w-12 px-1.5 py-1.5 font-mono-tech text-xs text-center font-bold tabular-nums"
                              />
                            )}
                          </div>

                          {/* Bottom Team Row */}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateMatch(rIdx, mIdx, {
                                  winnerSide: match.winnerSide === 'away' ? null : 'away',
                                })
                              }
                              title="Mark bottom constructor as winner"
                              className="w-7 h-8 shrink-0 flex items-center justify-center border font-mono-tech text-[11px] font-bold transition-colors"
                              style={{
                                borderColor:
                                  match.winnerSide === 'away'
                                    ? 'var(--sw-primary)'
                                    : 'var(--sw-dim)',
                                backgroundColor:
                                  match.winnerSide === 'away'
                                    ? 'var(--sw-primary)'
                                    : 'transparent',
                                color:
                                  match.winnerSide === 'away'
                                    ? 'var(--sw-on-accent)'
                                    : 'var(--sw-muted)',
                              }}
                            >
                              W
                            </button>
                            <input
                              type="text"
                              list="clubsDatalist"
                              value={match.awayClub}
                              onChange={(e) =>
                                handleUpdateMatch(rIdx, mIdx, {
                                  awayClub: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder={match.isBye ? 'BYE' : 'BOTTOM CONSTRUCTOR...'}
                              className="sw-input flex-1 min-w-0 px-2.5 py-1.5 font-mono-tech text-xs uppercase font-bold"
                            />
                            {!match.isBye && (
                              <input
                                type="text"
                                inputMode="numeric"
                                value={match.awayScore}
                                onChange={(e) =>
                                  handleUpdateMatch(rIdx, mIdx, {
                                    awayScore: e.target.value.replace(/[^0-9]/g, ''),
                                  })
                                }
                                placeholder="0"
                                className="sw-input w-12 px-1.5 py-1.5 font-mono-tech text-xs text-center font-bold tabular-nums"
                              />
                            )}
                          </div>

                          {/* Optional Leg Summary & Penalty Shootout */}
                          {!match.isBye && (
                            <div className="flex items-center gap-2 pt-0.5">
                              <input
                                type="text"
                                value={match.legSummary || ''}
                                onChange={(e) =>
                                  handleUpdateMatch(rIdx, mIdx, { legSummary: e.target.value })
                                }
                                placeholder={
                                  isHeist
                                    ? 'Legs note (e.g. 1-1 · 4-3 · AET)'
                                    : 'Match note (optional)'
                                }
                                className="sw-input flex-1 min-w-0 px-2 py-1 font-mono-tech text-[11px]"
                              />
                              {match.decidedBy === 'PENS' && (
                                <input
                                  type="text"
                                  value={match.penScore || ''}
                                  onChange={(e) =>
                                    handleUpdateMatch(rIdx, mIdx, { penScore: e.target.value })
                                  }
                                  placeholder="Pens (5-4)"
                                  className="sw-input w-24 px-2 py-1 font-mono-tech text-[11px] text-center"
                                />
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Heist Group Stage Manual / OCR Verification Editor */}
          {isHeist && (
            <div className="sw-panel p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--sw-dim)]">
                <h4 className="font-display text-sm uppercase tracking-wider text-white">
                  Group Stage Tables ({draft.groups?.length || 0} Groups)
                </h4>
                <button
                  type="button"
                  onClick={handleAddBlankGroup}
                  className="px-2.5 py-1 font-mono-tech text-xs border border-[var(--sw-dim)] hover:border-[var(--sw-holo)] text-white/85 inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Group
                </button>
              </div>

              {!draft.groups || draft.groups.length === 0 ? (
                <p className="font-mono-tech text-xs py-4 text-center" style={{ color: 'var(--sw-muted)' }}>
                  No group stage tables loaded yet. Upload the Group Stage Final Tables PNG above or click &ldquo;+ Add Group&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {draft.groups.map((grp, gIdx) => {
                    const gVal = groupValidations[gIdx];
                    return (
                      <div
                        key={`${grp.name}-${gIdx}`}
                        className="border border-[var(--sw-dim)] bg-[rgba(10,12,18,0.55)] p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={grp.name}
                              onChange={(e) =>
                                updateDraft((cur) => {
                                  if (cur.groups?.[gIdx]) {
                                    cur.groups[gIdx].name = e.target.value.toUpperCase();
                                  }
                                  return cur;
                                })
                              }
                              className="sw-input w-28 px-2 py-1 font-display text-xs uppercase font-bold"
                              style={{ color: 'var(--sw-primary)' }}
                            />
                            {gVal && (
                              <span
                                className="font-mono-tech text-[11px]"
                                style={{
                                  color: gVal.gdBalanced
                                    ? 'var(--sw-promo)'
                                    : 'var(--sw-danger)',
                                }}
                              >
                                ΣGD {gVal.gdSum > 0 ? `+${gVal.gdSum}` : gVal.gdSum}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleAddGroupRow(gIdx)}
                              className="px-2 py-0.5 font-mono-tech text-[11px] border border-[var(--sw-dim)] hover:border-[var(--sw-primary)] text-white/80"
                            >
                              + Entry
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveGroup(gIdx)}
                              className="p-1 text-white/45 hover:text-[var(--sw-danger)]"
                              title="Remove group"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse font-mono-tech text-xs tabular-nums">
                            <thead>
                              <tr className="border-b border-[var(--sw-dim)] text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                                <th className="py-1 px-1 text-left w-10">KO</th>
                                <th className="py-1 px-1 text-left">CONSTRUCTOR</th>
                                <th className="py-1 px-1 text-center w-11">P</th>
                                <th className="py-1 px-1 text-center w-14">GD</th>
                                <th className="py-1 px-1 text-center w-12">PTS</th>
                                <th className="py-1 px-1 w-6" />
                              </tr>
                            </thead>
                            <tbody>
                              {grp.rows.map((row, rIdx) => (
                                <tr key={rIdx} className="border-b border-[var(--sw-dim)] last:border-b-0">
                                  <td className="py-1 px-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateGroupRow(gIdx, rIdx, {
                                          qualified: !row.qualified,
                                        })
                                      }
                                      title={
                                        row.qualified
                                          ? 'Qualified for Knockouts (click to mark Grouped)'
                                          : 'Eliminated / Grouped (click to mark Qualified)'
                                      }
                                      className="px-1.5 py-1 text-[10px] font-bold border transition-colors"
                                      style={{
                                        borderColor: row.qualified
                                          ? 'var(--sw-primary)'
                                          : 'var(--sw-dim)',
                                        backgroundColor: row.qualified
                                          ? 'var(--sw-primary)'
                                          : 'transparent',
                                        color: row.qualified
                                          ? 'var(--sw-on-accent)'
                                          : 'var(--sw-muted)',
                                      }}
                                    >
                                      {row.qualified ? 'KO' : 'OUT'}
                                    </button>
                                  </td>
                                  <td className="py-1 px-1">
                                    <input
                                      type="text"
                                      list="clubsDatalist"
                                      value={row.club}
                                      onChange={(e) =>
                                        handleUpdateGroupRow(gIdx, rIdx, {
                                          club: e.target.value.toUpperCase(),
                                        })
                                      }
                                      placeholder="CONSTRUCTOR..."
                                      className="sw-input w-full px-2 py-1 text-xs uppercase font-bold"
                                    />
                                  </td>
                                  <td className="py-1 px-1">
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={String(row.mp)}
                                      onChange={(e) =>
                                        handleUpdateGroupRow(gIdx, rIdx, {
                                          mp: parseInt(e.target.value.replace(/\D/g, ''), 10) || 0,
                                        })
                                      }
                                      className="sw-input w-full px-1 py-1 text-center text-xs"
                                    />
                                  </td>
                                  <td className="py-1 px-1">
                                    <input
                                      type="text"
                                      value={row.gd}
                                      onChange={(e) =>
                                        handleUpdateGroupRow(gIdx, rIdx, {
                                          gd: e.target.value.trim(),
                                        })
                                      }
                                      className="sw-input w-full px-1 py-1 text-center text-xs"
                                    />
                                  </td>
                                  <td className="py-1 px-1">
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={String(row.pts)}
                                      onChange={(e) =>
                                        handleUpdateGroupRow(gIdx, rIdx, {
                                          pts: parseInt(e.target.value.replace(/\D/g, ''), 10) || 0,
                                        })
                                      }
                                      className="sw-input w-full px-1 py-1 text-center text-xs font-bold"
                                    />
                                  </td>
                                  <td className="py-1 px-1 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveGroupRow(gIdx, rIdx)}
                                      className="text-white/40 hover:text-[var(--sw-danger)]"
                                      aria-label="Remove team"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== INTERACTIVE SAVED TOURNAMENT VIEWER ==================== */}
      {(!canEdit || !isEditing) && (
        <>
          {!savedArchive ? (
            <div className="sw-panel p-10 text-center space-y-2">
              <p
                className="font-display text-lg uppercase tracking-wider"
                style={{ color: 'var(--sw-bright)' }}
              >
                No {competitionName} Bracket Archived for Season {seasonIndex + 1}
              </p>
              <p className="font-mono-tech text-xs max-w-xl mx-auto" style={{ color: 'var(--sw-muted)' }}>
                {canEdit
                  ? `Upload or paste a ${isHeist ? 'WDC Trophy Knockouts or Group Stage' : '24 Hours of Le Mans Bracket'} screenshot above to scan it automatically—or start a manual bracket to track round-by-round exits in Constructor Dossiers and Trophy Odds.`
                  : savedSeasonIndices.length > 0
                  ? 'No bracket has been archived for this season yet. Pick one of the archived seasons above to inspect its knockouts and groups.'
                  : 'No tournament brackets have been archived for this competition yet.'}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Interactive Knockout Bracket Tree */}
              {savedArchive.rounds.length > 0 && (
                <div className="sw-panel overflow-hidden">
                  <div
                    className="px-5 py-3 border-b border-[var(--sw-dim)] flex flex-wrap items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                  >
                    <div className="flex items-center gap-2.5">
                      <Trophy className="w-4 h-4" style={{ color: 'var(--sw-primary)' }} />
                      <h3
                        className="font-display text-sm uppercase tracking-wider"
                        style={{ color: 'var(--sw-primary)' }}
                      >
                        {competitionName} · Season {seasonIndex + 1} Knockouts
                      </h3>
                    </div>
                    {finalChampion && (
                      <div className="font-mono-tech text-xs flex items-center gap-2">
                        <span style={{ color: 'var(--sw-muted)' }}>CHAMPION:</span>
                        <ClubCrest name={finalChampion} clubMeta={state.clubMeta} size={20} />
                        <span className="font-bold text-white">{finalChampion}</span>
                      </div>
                    )}
                  </div>

                  {isMobile ? (
                    /* Mobile Round-Selector Tabs + Stacked Match Cards (Zero Side-Scrolling) */
                    <div className="p-3 space-y-3.5">
                      {finalChampion && (
                        <div
                          className="p-3 rounded-[2px] border flex items-center justify-between gap-2.5"
                          style={{
                            borderColor: 'rgba(245, 197, 24, 0.35)',
                            backgroundColor: 'rgba(245, 197, 24, 0.08)',
                          }}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Trophy className="w-5 h-5 shrink-0" style={{ color: 'var(--sw-primary)' }} />
                            <ClubCrest name={finalChampion} clubMeta={state.clubMeta} size={26} />
                            <div className="min-w-0">
                              <div className="font-mono-tech text-[10px] uppercase" style={{ color: 'var(--sw-muted)' }}>
                                Season {seasonIndex + 1} Champion
                              </div>
                              <button
                                type="button"
                                onClick={() => onInspectClub?.(finalChampion)}
                                className="font-display text-sm uppercase tracking-wider truncate block text-left hover:underline"
                                style={{ color: 'var(--sw-primary)' }}
                              >
                                {finalChampion}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Round Selector Tabs */}
                      <div
                        className="flex flex-wrap gap-1.5"
                        role="tablist"
                        aria-label="Knockout Rounds"
                      >
                        {savedArchive.rounds.map((round, rIdx) => {
                          const safeIdx = Math.min(mobileRoundIdx, savedArchive.rounds.length - 1);
                          const isActive = rIdx === safeIdx;
                          return (
                            <button
                              key={`${round.code}-${rIdx}`}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => setMobileRoundIdx(rIdx)}
                              className={`min-h-[40px] flex-1 min-w-[68px] px-2.5 py-1.5 font-display text-xs uppercase tracking-wider rounded-[2px] border transition-colors ${
                                isActive
                                  ? 'bg-white text-[var(--sw-on-primary)] border-white font-bold'
                                  : 'border-white/20 bg-white/[0.06] text-white/80 hover:text-white'
                              }`}
                            >
                              {round.code === 'F' ? 'FINAL' : round.code}
                            </button>
                          );
                        })}
                      </div>

                      {/* Stacked Match Cards for Active Round */}
                      {(() => {
                        const safeIdx = Math.min(mobileRoundIdx, savedArchive.rounds.length - 1);
                        const activeRound = savedArchive.rounds[safeIdx];
                        if (!activeRound) return null;
                        return (
                          <div className="space-y-2.5">
                            <div
                              className="flex items-center justify-between font-mono-tech text-[11px] uppercase"
                              style={{ color: 'var(--sw-muted)' }}
                            >
                              <span style={{ color: 'var(--sw-primary)' }} className="font-bold">
                                {activeRound.label}
                              </span>
                              <span>
                                {activeRound.matches.length}{' '}
                                {activeRound.matches.length === 1 ? 'Tie' : 'Ties'}
                              </span>
                            </div>

                            {activeRound.matches.map((match) => {
                              const homeWon = match.winnerSide === 'home';
                              const awayWon = match.winnerSide === 'away';
                              const renderMobileRow = (
                                club: string,
                                score: string,
                                won: boolean,
                                isByeSlot: boolean
                              ) => (
                                <div
                                  className="relative flex items-center justify-between gap-2 px-3 py-2.5"
                                  style={{
                                    backgroundColor: won
                                      ? 'rgba(225, 6, 0, 0.12)'
                                      : 'rgba(10, 12, 18, 0.55)',
                                  }}
                                >
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    {!isByeSlot && club ? (
                                      <ClubCrest name={club} clubMeta={state.clubMeta} size={22} />
                                    ) : null}
                                    {!isByeSlot && club && onInspectClub ? (
                                      <button
                                        type="button"
                                        onClick={() => onInspectClub(club)}
                                        className="font-mono-tech text-xs truncate text-left hover:underline"
                                        style={{
                                          color: won ? '#ffffff' : 'var(--sw-muted)',
                                          fontWeight: won ? 700 : 500,
                                        }}
                                      >
                                        {club}
                                      </button>
                                    ) : (
                                      <span
                                        className="font-mono-tech text-xs truncate"
                                        style={{
                                          color: isByeSlot
                                            ? 'rgba(255,255,255,0.32)'
                                            : won
                                            ? '#ffffff'
                                            : 'var(--sw-muted)',
                                          fontWeight: won ? 700 : 500,
                                        }}
                                      >
                                        {club || 'TBD'}
                                      </span>
                                    )}
                                  </div>
                                  {!match.isBye && (
                                    <span
                                      className="font-mono-tech text-sm font-bold tabular-nums shrink-0"
                                      style={{
                                        color: won ? 'var(--sw-primary)' : 'rgba(255,255,255,0.55)',
                                      }}
                                    >
                                      {score !== '' ? score : '-'}
                                    </span>
                                  )}
                                </div>
                              );

                              return (
                                <div key={match.id} className="space-y-1">
                                  <div
                                    className="border rounded-[3px] overflow-hidden divide-y divide-[var(--sw-dim)]"
                                    style={{ borderColor: 'rgba(245, 197, 24, 0.35)' }}
                                  >
                                    {renderMobileRow(
                                      match.homeClub,
                                      match.homeScore,
                                      homeWon,
                                      match.isBye && match.homeClub === 'BYE'
                                    )}
                                    {renderMobileRow(
                                      match.awayClub,
                                      match.awayScore,
                                      awayWon,
                                      match.isBye && match.awayClub === 'BYE'
                                    )}
                                  </div>
                                  {(match.legSummary ||
                                    match.decidedBy === 'AET' ||
                                    match.decidedBy === 'PENS') && (
                                    <div
                                      className="font-mono-tech text-[10px] px-1 tabular-nums flex items-center justify-between"
                                      style={{ color: 'rgba(245, 197, 24, 0.82)' }}
                                    >
                                      <span>{match.legSummary || ''}</span>
                                      {match.decidedBy === 'PENS' &&
                                        match.penScore &&
                                        !match.legSummary?.includes('PENS') && (
                                          <span>PENS ({match.penScore})</span>
                                        )}
                                      {match.decidedBy === 'AET' &&
                                        !match.legSummary?.includes('AET') && <span>AET</span>}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                  <div className="p-5 overflow-x-auto">
                    <div className="flex items-stretch gap-5 min-w-max">
                      {savedArchive.rounds.map((round, rIdx) => (
                        <div
                          key={`${round.code}-${rIdx}`}
                          className="w-[264px] shrink-0 flex flex-col"
                        >
                          <div
                            className="font-display text-[11px] uppercase tracking-[0.14em] mb-3 pb-1.5 border-b border-[var(--sw-dim)]"
                            style={{ color: 'var(--sw-primary)' }}
                          >
                            {round.label}
                          </div>

                          <div className="flex-1 flex flex-col justify-around gap-3">
                            {round.matches.map((match) => {
                              const homeWon = match.winnerSide === 'home';
                              const awayWon = match.winnerSide === 'away';
                              const renderTeamRow = (
                                club: string,
                                score: string,
                                won: boolean,
                                isByeSlot: boolean
                              ) => (
                                <div
                                  className="relative flex items-center justify-between gap-2 px-3 py-2"
                                  style={{
                                    backgroundColor: won
                                      ? 'rgba(225, 6, 0, 0.11)'
                                      : 'rgba(10, 12, 18, 0.55)',
                                  }}
                                >
                                  {won && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute left-0 top-0 bottom-0 w-[3px]"
                                      style={{ backgroundColor: 'var(--sw-primary)' }}
                                    />
                                  )}
                                  <div className="flex items-center gap-2 min-w-0">
                                    {!isByeSlot && club ? (
                                      <ClubCrest
                                        name={club}
                                        clubMeta={state.clubMeta}
                                        size={22}
                                      />
                                    ) : null}
                                    {!isByeSlot && club && onInspectClub ? (
                                      <button
                                        type="button"
                                        onClick={() => onInspectClub(club)}
                                        className="font-mono-tech text-xs truncate text-left hover:underline"
                                        style={{
                                          color: won ? '#ffffff' : 'var(--sw-muted)',
                                          fontWeight: won ? 700 : 500,
                                        }}
                                      >
                                        {club}
                                      </button>
                                    ) : (
                                      <span
                                        className="font-mono-tech text-xs truncate"
                                        style={{
                                          color: isByeSlot
                                            ? 'rgba(255,255,255,0.32)'
                                            : won
                                            ? '#ffffff'
                                            : 'var(--sw-muted)',
                                          fontWeight: won ? 700 : 500,
                                        }}
                                      >
                                        {club || 'TBD'}
                                      </span>
                                    )}
                                  </div>
                                  {!match.isBye && (
                                    <span
                                      className="font-mono-tech text-sm font-bold tabular-nums shrink-0"
                                      style={{
                                        color: won
                                          ? 'var(--sw-primary)'
                                          : 'rgba(255,255,255,0.55)',
                                      }}
                                    >
                                      {score !== '' ? score : '-'}
                                    </span>
                                  )}
                                </div>
                              );

                              return (
                                <div key={match.id} className="space-y-1">
                                  <div
                                    className="border rounded-[3px] overflow-hidden divide-y divide-[var(--sw-dim)]"
                                    style={{ borderColor: 'rgba(245, 197, 24, 0.35)' }}
                                  >
                                    {renderTeamRow(
                                      match.homeClub,
                                      match.homeScore,
                                      homeWon,
                                      match.isBye && match.homeClub === 'BYE'
                                    )}
                                    {renderTeamRow(
                                      match.awayClub,
                                      match.awayScore,
                                      awayWon,
                                      match.isBye && match.awayClub === 'BYE'
                                    )}
                                  </div>
                                  {(match.legSummary ||
                                    match.decidedBy === 'AET' ||
                                    match.decidedBy === 'PENS') && (
                                    <div
                                      className="font-mono-tech text-[10px] px-1 tabular-nums flex items-center justify-between"
                                      style={{ color: 'rgba(245, 197, 24, 0.78)' }}
                                    >
                                      <span>{match.legSummary || ''}</span>
                                      {match.decidedBy === 'PENS' && match.penScore && !match.legSummary?.includes('PENS') && (
                                        <span>PENS ({match.penScore})</span>
                                      )}
                                      {match.decidedBy === 'AET' && !match.legSummary?.includes('AET') && (
                                        <span>AET</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      {/* Champion Showcase Column */}
                      {finalChampion && (
                        <div className="w-[210px] shrink-0 flex flex-col justify-center items-center text-center px-4 border-l border-[var(--sw-dim)]">
                          <Trophy
                            className="w-10 h-10 mb-3"
                            style={{ color: 'var(--sw-primary)' }}
                          />
                          <div
                            className="font-mono-tech text-[10px] tracking-[0.2em] uppercase mb-2"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            Winners
                          </div>
                          <ClubCrest
                            name={finalChampion}
                            clubMeta={state.clubMeta}
                            size={44}
                            className="mb-2"
                          />
                          <button
                            type="button"
                            onClick={() => onInspectClub?.(finalChampion)}
                            className="font-display text-sm uppercase tracking-wider hover:underline"
                            style={{ color: 'var(--sw-primary)' }}
                          >
                            {finalChampion}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  )}
                </div>
              )}

              {/* Heist Group Stage Final Tables Grid */}
              {isHeist && savedArchive.groups && savedArchive.groups.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <h3
                      className="font-display text-sm uppercase tracking-wider"
                      style={{ color: 'var(--sw-primary)' }}
                    >
                      Group Stage Final Tables ({savedArchive.groups.length} Groups)
                    </h3>
                    <div className="flex items-center gap-4 font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="inline-block w-2 h-3"
                          style={{ backgroundColor: 'var(--sw-primary)' }}
                        />
                        Through to Knockouts
                      </span>
                      <span>Unmarked = Grouped</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {savedArchive.groups.map((grp, gIdx) => (
                      <div key={`${grp.name}-${gIdx}`} className="sw-panel overflow-hidden">
                        <div
                          className="px-4 py-2.5 border-b border-[var(--sw-dim)] flex items-center justify-between"
                          style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
                        >
                          <span
                            className="font-display text-sm uppercase tracking-wider"
                            style={{ color: 'var(--sw-primary)' }}
                          >
                            {grp.name}
                          </span>
                          <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
                            {grp.rows.filter((r) => r.qualified).length} Qualified ·{' '}
                            {grp.rows.filter((r) => !r.qualified).length} Grouped
                          </span>
                        </div>

                        <table className="w-full table-fixed border-collapse font-mono-tech text-xs tabular-nums">
                          <thead>
                            <tr
                              className="border-b border-[var(--sw-dim)] text-[10px] uppercase"
                              style={{ color: 'var(--sw-muted)' }}
                            >
                              <th className="py-2 pl-3 pr-1 text-left w-8">#</th>
                              <th className="py-2 px-1.5 text-left">CONSTRUCTOR</th>
                              <th className="py-2 px-1 text-center w-8">P</th>
                              <th className="py-2 px-1 text-center w-10">GD</th>
                              <th className="py-2 pl-1 pr-3 text-right w-11">PTS</th>
                            </tr>
                          </thead>
                          <tbody>
                            {grp.rows.map((row) => {
                              const gdNum = parseInt(row.gd.replace('+', ''), 10) || 0;
                              const gdColor =
                                gdNum > 0
                                  ? 'var(--sw-promo)'
                                  : gdNum < 0
                                  ? 'var(--sw-danger)'
                                  : 'var(--sw-muted)';
                              return (
                                <tr
                                  key={`${row.pos}-${row.club}`}
                                  className="relative border-b border-[var(--sw-dim)] last:border-b-0"
                                  style={{
                                    backgroundColor: row.qualified
                                      ? 'rgba(245, 197, 24, 0.06)'
                                      : 'transparent',
                                  }}
                                >
                                  <td className="py-2.5 pl-4 pr-2 font-bold relative">
                                    {row.qualified && (
                                      <span
                                        aria-hidden="true"
                                        className="absolute left-0 top-1 bottom-1 w-[3px]"
                                        style={{ backgroundColor: 'var(--sw-primary)' }}
                                      />
                                    )}
                                    <span
                                      style={{
                                        color: row.qualified
                                          ? 'var(--sw-primary)'
                                          : 'var(--sw-muted)',
                                      }}
                                    >
                                      {row.pos}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <ClubCrest
                                        name={row.club}
                                        clubMeta={state.clubMeta}
                                        size={22}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => onInspectClub?.(row.club)}
                                        className="truncate text-left hover:underline"
                                        style={{
                                          color: row.qualified ? '#ffffff' : 'var(--sw-bright)',
                                          fontWeight: row.qualified ? 700 : 500,
                                        }}
                                      >
                                        {row.club}
                                      </button>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-2 text-center" style={{ color: 'var(--sw-muted)' }}>
                                    {row.mp}
                                  </td>
                                  <td className="py-2.5 px-2 text-center font-bold" style={{ color: gdColor }}>
                                    {row.gd}
                                  </td>
                                  <td className="py-2.5 pl-2 pr-4 text-right font-bold text-sm text-white">
                                    {row.pts}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
