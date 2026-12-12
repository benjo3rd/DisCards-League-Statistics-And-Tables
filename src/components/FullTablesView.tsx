import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import type {
  AppState,
  FullSeasonTable,
  FullTableRow,
  LeagueId,
} from '../types';
import {
  computeTableBalance,
  parsePastedStandings,
  scanTableWithOcr,
  validateTableRow,
} from '../utils/tableOcr';
import { ClubCrest } from './ClubCrest';
import { ConfirmModal } from './ConfirmModal';
import { F1LiveryBar, F1PosBadge } from './StarWarsHud';

export interface SaveFullTableOptions {
  syncTop3: boolean;
  syncRelegation: boolean;
  autoAddClubs: boolean;
}

interface FullTablesViewProps {
  state: AppState;
  canEdit?: boolean;
  compactTables?: boolean;
  isMobile?: boolean;
  onSaveFullTable: (table: FullSeasonTable, options: SaveFullTableOptions) => void;
  onDeleteFullTable: (key: string) => void;
  onInspectClub: (clubName: string) => void;
}

function getTableKey(league: LeagueId, seasonIndex: number): string {
  return `${league}_${seasonIndex}`;
}

export const FullTablesView: React.FC<FullTablesViewProps> = ({
  state,
  canEdit = false,
  compactTables = false,
  isMobile = false,
  onSaveFullTable,
  onDeleteFullTable,
  onInspectClub,
}) => {
  const fullTablesMap = state.fullTables || {};

  const savedEntries = useMemo(() => {
    return Object.entries(fullTablesMap)
      .map(([key, tbl]) => ({ key, tbl }))
      .sort(
        (a, b) =>
          b.tbl.seasonIndex - a.tbl.seasonIndex ||
          (a.tbl.league === 'premier' ? -1 : 1)
      );
  }, [fullTablesMap]);

  const [league, setLeague] = useState<LeagueId>(
    () => savedEntries[0]?.tbl.league ?? 'premier'
  );
  const [seasonIndex, setSeasonIndex] = useState<number>(
    () => savedEntries[0]?.tbl.seasonIndex ?? state.summarySeason ?? 0
  );

  const activeKey = getTableKey(league, seasonIndex);
  const savedForSlot = fullTablesMap[activeKey];

  const [matchday, setMatchday] = useState<string>(() => savedForSlot?.matchday ?? '');
  const [rows, setRows] = useState<FullTableRow[]>(() =>
    savedForSlot ? savedForSlot.rows.map((r) => ({ ...r })) : []
  );

  const [hasUnsavedScan, setHasUnsavedScan] = useState(false);
  const hasUnsavedScanRef = useRef(false);
  const lastSlotKeyRef = useRef(activeKey);
  const rowsCountRef = useRef(rows.length);
  rowsCountRef.current = rows.length;
  const [detectedLeagueHint, setDetectedLeagueHint] = useState<LeagueId | null>(null);

  const loadSlotFromArchive = useCallback(
    (targetLeague: LeagueId, targetSeason: number) => {
      const existing = fullTablesMap[getTableKey(targetLeague, targetSeason)];
      if (existing) {
        setMatchday(existing.matchday || '');
        setRows(existing.rows.map((r) => ({ ...r })));
      } else {
        setMatchday('');
        setRows([]);
      }
    },
    [fullTablesMap]
  );

  useEffect(() => {
    const slotChanged = lastSlotKeyRef.current !== activeKey;
    lastSlotKeyRef.current = activeKey;

    if (hasUnsavedScanRef.current) {
      if (slotChanged && rowsCountRef.current > 0) {
        const targetLabel =
          league === 'premier'
            ? 'FIA Formula One World Championship'
            : 'FIA Formula Two Championship';
        setStatusMessage({
          type: 'ok',
          text: `Target set to ${targetLabel} S${seasonIndex + 1} (${rowsCountRef.current} scanned constructors ready to save).`,
        });
      }
      return;
    }

    loadSlotFromArchive(league, seasonIndex);
    if (slotChanged) {
      setStatusMessage(null);
    }
  }, [activeKey, league, seasonIndex, loadSlotFromArchive]);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<string>('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'warn';
    text: string;
  } | null>(null);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const [syncTop3, setSyncTop3] = useState(true);
  const [syncRelegation, setSyncRelegation] = useState(true);
  const [autoAddClubs, setAutoAddClubs] = useState(true);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!canEdit) {
      setShowPasteBox(false);
      setDeleteModalOpen(false);
      setSelectedFile(null);
      setScanError(null);
      setStatusMessage(null);
      setHasUnsavedScan(false);
      hasUnsavedScanRef.current = false;
      setDetectedLeagueHint(null);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  }, [canEdit]);

  const runScanOnFile = useCallback(
    async (file: File) => {
      if (!canEdit) return;
      setSelectedFile(file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
      setScanError(null);
      setStatusMessage(null);
      setDetectedLeagueHint(null);
      setScanning(true);
      setScanProgress('Preparing OCR scan...');

      try {
        const result = await scanTableWithOcr(file, state.clubsData, setScanProgress);

        // Keep the user's selected division instead of silently overriding it.
        // If OCR detects the other division, surface a one-click switch option in the banner.
        const suggestedOtherLeague =
          result.detectedLeague && result.detectedLeague !== league
            ? result.detectedLeague
            : null;
        setDetectedLeagueHint(suggestedOtherLeague);

        if (result.matchday) {
          setMatchday(result.matchday);
        }
        hasUnsavedScanRef.current = true;
        setHasUnsavedScan(true);
        setRows(result.rows);

        const targetLabel =
          league === 'premier'
            ? 'FIA Formula One World Championship'
            : 'FIA Formula Two Championship';
        const secs =
          result.elapsedMs !== undefined ? ` in ${(result.elapsedMs / 1000).toFixed(1)}s` : '';
        setStatusMessage({
          type: 'ok',
          text: `Scanned ${result.rows.length} constructors into ${targetLabel} S${seasonIndex + 1}${secs}. Review verification below, then click Save Full Standings.`,
        });
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Scan failed');
      } finally {
        setScanning(false);
        setScanProgress('');
      }
    },
    [canEdit, state.clubsData, league, seasonIndex]
  );

  useEffect(() => {
    if (!canEdit) return;
    const handlePaste = (e: ClipboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'TEXTAREA' || activeTag === 'INPUT') return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            void runScanOnFile(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [canEdit, runScanOnFile]);

  const validations = useMemo(() => {
    return rows.map((row, idx) => validateTableRow(row, idx, state.clubsData));
  }, [rows, state.clubsData]);

  const summaryStats = useMemo(() => {
    const mathOkCount = validations.filter((v) => v.mathOk).length;
    const mathIssueCount = rows.length - mathOkCount;
    const matchableNamesCount = validations.filter(
      (v) =>
        (v.clubStatus === 'truncated-match' || v.clubStatus === 'fuzzy-match') &&
        v.suggestedClub
    ).length;
    const newClubsCount = validations.filter(
      (v, idx) => v.clubStatus === 'new' && rows[idx]?.club.trim()
    ).length;
    return { mathOkCount, mathIssueCount, matchableNamesCount, newClubsCount };
  }, [validations, rows]);

  const tableBalance = useMemo(() => computeTableBalance(rows), [rows]);

  const updateRowField = (
    idx: number,
    field: keyof FullTableRow,
    rawVal: string
  ) => {
    if (!canEdit) return;
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        if (field === 'club') {
          return { ...r, club: rawVal.toUpperCase() };
        }
        if (field === 'gd') {
          return { ...r, gd: rawVal };
        }
        const num = parseInt(rawVal, 10);
        return { ...r, [field]: isNaN(num) ? 0 : num };
      })
    );
  };

  const handleFixRowMath = (idx: number) => {
    if (!canEdit) return;
    setRows((prev) =>
      prev.map((r, i) =>
        i === idx
          ? {
              ...r,
              pos: idx + 1,
              mp: r.w + r.d + r.l,
              pts: r.w * 3 + r.d,
            }
          : r
      )
    );
  };

  const handleFixAllMath = () => {
    if (!canEdit) return;
    setRows((prev) =>
      prev.map((r, idx) => ({
        ...r,
        pos: idx + 1,
        mp: r.w + r.d + r.l,
        pts: r.w * 3 + r.d,
      }))
    );
  };

  const handleAcceptAllSuggestedNames = () => {
    if (!canEdit) return;
    setRows((prev) =>
      prev.map((r, idx) => {
        const v = validations[idx];
        if (
          v &&
          (v.clubStatus === 'truncated-match' || v.clubStatus === 'fuzzy-match') &&
          v.suggestedClub
        ) {
          return { ...r, club: v.suggestedClub };
        }
        return r;
      })
    );
  };

  const handleAddRow = () => {
    if (!canEdit) return;
    const nextPos = rows.length + 1;
    const defaultMp = rows[0]?.mp ?? (league === 'premier' ? 19 : 15);
    setRows((prev) => [
      ...prev,
      {
        pos: nextPos,
        club: '',
        mp: defaultMp,
        w: 0,
        d: 0,
        l: 0,
        gd: '0',
        pts: 0,
      },
    ]);
  };

  const handleRemoveRow = (idx: number) => {
    if (!canEdit) return;
    setRows((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((r, newIdx) => ({ ...r, pos: newIdx + 1 }))
    );
  };

  const handleParsePaste = () => {
    if (!canEdit) return;
    const parsed = parsePastedStandings(pasteText, state.clubsData);
    if (parsed.length === 0) {
      setScanError(
        'No standings rows recognized. Expected format per line: "1  FERRARI  19  13-4-2  +22  43" or CSV.'
      );
      return;
    }
    setScanError(null);
    hasUnsavedScanRef.current = true;
    setHasUnsavedScan(true);
    setDetectedLeagueHint(null);
    setRows(parsed);
    setShowPasteBox(false);
    setPasteText('');
    setStatusMessage({
      type: 'ok',
      text: `Parsed ${parsed.length} constructors from text. Verify and click Save Full Standings.`,
    });
  };

  const handleSave = () => {
    if (!canEdit) return;
    const cleanedRows = rows
      .map((r, idx) => ({
        ...r,
        pos: r.pos || idx + 1,
        club: r.club.trim().toUpperCase(),
        gd: r.gd.trim() || '0',
      }))
      .filter((r) => r.club !== '');

    if (cleanedRows.length === 0) {
      setScanError('Add or scan at least one constructor row before saving.');
      return;
    }

    const payload: FullSeasonTable = {
      league,
      seasonIndex,
      matchday: matchday.trim(),
      rows: cleanedRows,
      updatedAt: new Date().toISOString(),
    };

    hasUnsavedScanRef.current = false;
    setHasUnsavedScan(false);
    setDetectedLeagueHint(null);

    onSaveFullTable(payload, {
      syncTop3,
      syncRelegation: league === 'premier' && syncRelegation,
      autoAddClubs,
    });

    const label =
      league === 'premier'
        ? 'FIA Formula One World Championship'
        : 'FIA Formula Two Championship';
    setStatusMessage({
      type: 'ok',
      text: `Saved ${label} S${seasonIndex + 1} (${cleanedRows.length} constructors) to archive. Constructor dossiers updated.`,
    });
  };

  const leagueName =
    league === 'premier'
      ? 'FIA Formula One World Championship'
      : 'FIA Formula Two Championship';

  return (
    <div className="space-y-5">
      {/* 1. Target Season & Saved Full Tables Directory */}
      <div className="sw-panel p-4 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block font-mono-tech text-[11px] uppercase mb-1" style={{ color: 'var(--sw-muted)' }}>
                Season
              </label>
              <select
                value={seasonIndex}
                onChange={(e) => setSeasonIndex(Number(e.target.value))}
                className="sw-input px-3 py-2 text-xs font-mono-tech font-bold"
              >
                {Array.from({ length: 100 }, (_, i) => {
                  const hasP = Boolean(fullTablesMap[`premier_${i}`]);
                  const hasC = Boolean(fullTablesMap[`championship_${i}`]);
                  const tag =
                    hasP && hasC ? ' [F1+F2]' : hasP ? ' [F1]' : hasC ? ' [F2]' : '';
                  return (
                    <option key={i} value={i}>
                      Season {i + 1} (S{i + 1}){tag}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className={isMobile ? 'w-full' : ''}>
              <label className="block font-mono-tech text-[11px] uppercase mb-1" style={{ color: 'var(--sw-muted)' }}>
                Championship
              </label>
              <div className={isMobile ? 'grid grid-cols-2 gap-1.5' : 'flex gap-1.5'}>
                <button
                  type="button"
                  onClick={() => {
                    setLeague('premier');
                    setDetectedLeagueHint(null);
                  }}
                  className={
                    league === 'premier'
                      ? `sw-btn-primary ${isMobile ? 'px-2 py-2 text-[11px] min-h-[40px]' : 'px-3.5 py-2 text-xs'}`
                      : `sw-btn ${isMobile ? 'px-2 py-2 text-[11px] min-h-[40px]' : 'px-3.5 py-2 text-xs'}`
                  }
                >
                  {isMobile ? 'F1 World Champ' : 'FIA Formula One World Championship'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLeague('championship');
                    setDetectedLeagueHint(null);
                  }}
                  className={
                    league === 'championship'
                      ? `sw-btn-primary ${isMobile ? 'px-2 py-2 text-[11px] min-h-[40px]' : 'px-3.5 py-2 text-xs'}`
                      : `sw-btn ${isMobile ? 'px-2 py-2 text-[11px] min-h-[40px]' : 'px-3.5 py-2 text-xs'}`
                  }
                >
                  {isMobile ? 'F2 Championship' : 'FIA Formula Two Championship'}
                </button>
              </div>
            </div>

            {canEdit ? (
              <div>
                <label className="block font-mono-tech text-[11px] uppercase mb-1" style={{ color: 'var(--sw-muted)' }}>
                  Round / Label
                </label>
                <input
                  type="text"
                  value={matchday}
                  onChange={(e) => setMatchday(e.target.value)}
                  placeholder="e.g. ROUND 19"
                  className="sw-input px-3 py-2 text-xs font-mono-tech w-44"
                />
              </div>
            ) : matchday.trim() ? (
              <div>
                <div className="font-mono-tech text-[11px] uppercase mb-1" style={{ color: 'var(--sw-muted)' }}>
                  Round
                </div>
                <div className="px-3 py-2 text-xs font-mono-tech font-bold text-white border border-[var(--sw-dim)]">
                  {matchday.trim()}
                </div>
              </div>
            ) : null}
          </div>

          {canEdit ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono-tech text-xs px-2.5 py-1.5 rounded border border-[var(--sw-border-strong)]">
                <span style={{ color: 'var(--sw-muted)' }}>Status: </span>
                <span className="sw-num">
                  {hasUnsavedScan
                    ? `Unsaved scan (${rows.length} constructors)`
                    : savedForSlot
                    ? `Stored (${savedForSlot.rows.length} constructors)`
                    : 'Unsaved'}
                </span>
              </span>
              {hasUnsavedScan && (
                <button
                  type="button"
                  onClick={() => {
                    hasUnsavedScanRef.current = false;
                    setHasUnsavedScan(false);
                    setDetectedLeagueHint(null);
                    setStatusMessage(null);
                    loadSlotFromArchive(league, seasonIndex);
                  }}
                  className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Discard Scan
                </button>
              )}
              {savedForSlot && (
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(true)}
                  className="sw-btn-danger inline-flex items-center gap-1.5 px-4 py-1.5 text-xs whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>
          ) : savedForSlot ? (
            <span className="font-mono-tech text-xs px-2.5 py-1.5 rounded border border-[var(--sw-dim)]" style={{ color: 'var(--sw-muted)' }}>
              {savedForSlot.rows.length} Constructors
            </span>
          ) : null}
        </div>

        {savedEntries.length > 0 && (
          <div className="pt-2.5 border-t border-[var(--sw-dim)] flex flex-wrap items-center gap-1.5">
            <span className="font-mono-tech text-[11px] mr-1" style={{ color: 'var(--sw-muted)' }}>
              Archived Tables ({savedEntries.length}):
            </span>
            {savedEntries.map(({ key, tbl }) => {
              const isCurrent = key === activeKey;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    hasUnsavedScanRef.current = false;
                    setHasUnsavedScan(false);
                    setDetectedLeagueHint(null);
                    if (tbl.league === league && tbl.seasonIndex === seasonIndex) {
                      loadSlotFromArchive(tbl.league, tbl.seasonIndex);
                      setStatusMessage(null);
                    } else {
                      setLeague(tbl.league);
                      setSeasonIndex(tbl.seasonIndex);
                    }
                  }}
                  className={
                    isCurrent
                      ? 'sw-btn-primary px-2.5 py-1 text-[11px] font-mono-tech'
                      : 'sw-btn px-2.5 py-1 text-[11px] font-mono-tech'
                  }
                >
                  S{tbl.seasonIndex + 1} {tbl.league === 'premier' ? 'F1' : 'F2'} ({tbl.rows.length})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Upload Screenshot / Paste Text Bar (Owner Only) */}
      {canEdit && (
      <div className="sw-panel p-4 space-y-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const file = e.dataTransfer.files?.[0];
            if (file && file.type.startsWith('image/')) {
              void runScanOnFile(file);
            }
          }}
          className="rounded border-2 border-dashed border-[var(--sw-border-strong)] bg-[var(--sw-bg)]/60 p-5 flex flex-col sm:flex-row items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded border border-[var(--sw-primary)] flex items-center justify-center shrink-0">
              {scanning ? (
                <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--sw-primary)' }} />
              ) : (
                <Camera className="w-5 h-5" style={{ color: 'var(--sw-primary)' }} />
              )}
            </div>
            <div>
              <div className="font-display text-sm sm:text-base uppercase sw-text-glow" style={{ color: 'var(--sw-bright)' }}>
                {scanning
                  ? scanProgress || 'Scanning screenshot...'
                  : 'Drop Standings Screenshot or Press Ctrl+V'}
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--sw-muted)' }}>
                Supports any grid size in both the FIA Formula One World Championship and FIA Formula Two Championship. Every row is math-checked automatically.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void runScanOnFile(file);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={scanning}
              onClick={() => fileInputRef.current?.click()}
              className="sw-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Scan Screenshot
            </button>
            {selectedFile && !scanning && (
              <button
                type="button"
                onClick={() => void runScanOnFile(selectedFile)}
                className="sw-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Re-Scan
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="sw-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              Paste Text/CSV
            </button>
            <button
              type="button"
              onClick={handleAddRow}
              className="sw-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Row
            </button>
          </div>
        </div>

        {showPasteBox && (
          <div className="p-3.5 rounded border border-[var(--sw-border-strong)] bg-[var(--sw-bg)]/85 space-y-2.5">
            <div className="font-mono-tech text-xs" style={{ color: 'var(--sw-bright)' }}>
              Paste standings text (e.g. &quot;1 FERRARI 19 13-4-2 +22 43&quot;) or CSV (pos,constructor,mp,w,d,l,gd,pts):
            </div>
            <textarea
              rows={6}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`1  FERRARI  19  13-4-2  +22  43\n2  MCLAREN  19  11-4-4  +15  37`}
              className="sw-input w-full p-2.5 text-xs font-mono-tech"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="sw-btn px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleParsePaste}
                className="sw-btn-primary px-3.5 py-1.5 text-xs"
              >
                Parse Into Table
              </button>
            </div>
          </div>
        )}

        {scanError && (
          <div
            className="px-3.5 py-2.5 rounded border text-xs font-mono-tech flex items-center gap-2"
            style={{
              borderColor: 'var(--sw-danger)',
              color: 'var(--sw-danger)',
              backgroundColor: 'rgba(120, 20, 20, 0.25)',
            }}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{scanError}</span>
          </div>
        )}

        {statusMessage && (
          <div
            className="px-3.5 py-2.5 rounded border text-xs font-mono-tech flex flex-wrap items-center justify-between gap-2.5"
            style={{
              borderColor: 'var(--sw-promo)',
              color: 'var(--sw-promo)',
              backgroundColor: 'rgba(20, 80, 40, 0.2)',
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage.text}</span>
            </div>
            {detectedLeagueHint && detectedLeagueHint !== league && (
              <button
                type="button"
                onClick={() => {
                  const target = detectedLeagueHint;
                  setLeague(target);
                  setDetectedLeagueHint(null);
                  const targetLabel =
                    target === 'premier'
                      ? 'FIA Formula One World Championship'
                      : 'FIA Formula Two Championship';
                  setStatusMessage({
                    type: 'ok',
                    text: `Moved scanned table (${rows.length} constructors) to ${targetLabel} S${seasonIndex + 1}. Review verification below, then click Save Full Standings.`,
                  });
                }}
                className="sw-btn px-2.5 py-1 text-[11px] shrink-0"
              >
                Switch target to {detectedLeagueHint === 'premier' ? 'F1 World Championship' : 'F2 Championship'}
              </button>
            )}
          </div>
        )}
      </div>
      )}

      {/* 4. Side-by-Side Image Preview & Verified Review / Edit Table */}
      {(rows.length > 0 || (canEdit && previewUrl)) && (
        <div className={canEdit && previewUrl ? 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start' : 'space-y-4'}>
          {canEdit && previewUrl && (
            <div className="xl:col-span-4 sw-panel p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono-tech">
                <span style={{ color: 'var(--sw-primary)' }}>Source Screenshot</span>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                    setSelectedFile(null);
                  }}
                  className="sw-btn px-2 py-0.5 text-[11px]"
                >
                  Hide
                </button>
              </div>
              <img
                src={previewUrl}
                alt="Uploaded league table screenshot"
                className="w-full h-auto rounded border border-[var(--sw-border-strong)]"
              />
            </div>
          )}

          <div className={canEdit && previewUrl ? 'xl:col-span-8 space-y-4' : 'space-y-4'}>
            {canEdit && (
            <div className="sw-panel p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tech">
                <span className="sw-num text-sm">
                  {rows.length} Team{rows.length === 1 ? '' : 's'}
                </span>
                <span
                  className="px-2 py-0.5 rounded border font-bold"
                  style={{
                    borderColor:
                      summaryStats.mathIssueCount === 0
                        ? 'var(--sw-promo)'
                        : 'var(--sw-danger)',
                    color:
                      summaryStats.mathIssueCount === 0
                        ? 'var(--sw-promo)'
                        : 'var(--sw-danger)',
                  }}
                >
                  {summaryStats.mathIssueCount === 0
                    ? `${summaryStats.mathOkCount}/${rows.length} Math Verified`
                    : `${summaryStats.mathIssueCount} Row${summaryStats.mathIssueCount === 1 ? '' : 's'} Math Mismatch`}
                </span>
                {summaryStats.matchableNamesCount > 0 && (
                  <span style={{ color: 'var(--sw-primary)' }}>
                    {summaryStats.matchableNamesCount} Name Match Suggestion
                    {summaryStats.matchableNamesCount === 1 ? '' : 's'}
                  </span>
                )}
                {rows.length >= 2 && (
                  tableBalance.allBalanced ? (
                    <span style={{ color: 'var(--sw-promo)' }}>
                      · Table Balanced (ΣW=ΣL={tableBalance.totalW} · ΣGD=0)
                    </span>
                  ) : (
                    <span style={{ color: '#fbbf24' }}>
                      · Check:{' '}
                      {[
                        !tableBalance.wlBalanced
                          ? `ΣW(${tableBalance.totalW})≠ΣL(${tableBalance.totalL})`
                          : null,
                        !tableBalance.drawsEven ? `ΣD(${tableBalance.totalD}) odd` : null,
                        !tableBalance.gdBalanced
                          ? `ΣGD(${tableBalance.totalGd > 0 ? '+' : ''}${tableBalance.totalGd})`
                          : null,
                        !tableBalance.monotonicPtsOk
                          ? `PTS order #${tableBalance.monotonicViolations.join(',#')}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {summaryStats.matchableNamesCount > 0 && (
                  <button
                    type="button"
                    onClick={handleAcceptAllSuggestedNames}
                    className="sw-btn px-2.5 py-1 text-xs"
                  >
                    Accept Name Matches
                  </button>
                )}
                {summaryStats.mathIssueCount > 0 && (
                  <button
                    type="button"
                    onClick={handleFixAllMath}
                    className="sw-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                  >
                    <Wrench className="w-3 h-3" />
                    Auto-Fix Math
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="sw-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                >
                  <Plus className="w-3 h-3" />
                  Add Team
                </button>
              </div>
            </div>
            )}

            <div className={`sw-panel overflow-hidden ${compactTables && !isMobile ? 'compact-table-frame' : ''}`}>
              <div
                aria-hidden="true"
                className={league === 'premier' ? 'f1-kerb-strip w-full' : 'h-[4px] w-full'}
                style={league !== 'premier' ? { backgroundColor: 'var(--sw-promo)' } : undefined}
              />
              {(compactTables || !canEdit || isMobile) && (
                <div
                  className="f1-carbon-weave px-3 py-2 border-b border-[var(--sw-border)] flex items-center justify-between gap-2 font-mono-tech text-[11px]"
                >
                  <span className="font-f1-speed text-xs uppercase tracking-wider text-white truncate">
                    {isMobile ? (league === 'premier' ? 'F1 World' : 'F2 Champ') : leagueName} · S{seasonIndex + 1}
                  </span>
                  <span style={{ color: 'var(--sw-muted)' }} className="shrink-0">
                    {matchday.trim() ? matchday.trim() : `${rows.length} Constructors`}
                  </span>
                </div>
              )}

              {isMobile && !canEdit ? (
                /* Zero-Scroll Fitted Mobile Standings Table */
                <table className="f1-timing-table w-full table-fixed border-collapse font-mono-tech text-xs tabular-nums">
                  <thead>
                    <tr
                      className="f1-carbon-weave border-b border-[var(--sw-border-strong)] text-[10px]"
                    >
                      <th className="py-2 px-1 w-10 text-center" style={{ color: 'var(--sw-primary)' }}>POS</th>
                      <th className="py-2 px-1.5 text-left" style={{ color: 'var(--sw-bright)' }}>CONSTRUCTOR</th>
                      <th className="py-2 px-1 w-8 text-center" style={{ color: 'var(--sw-muted)' }}>P</th>
                      <th className="py-2 px-1 w-10 text-center" style={{ color: 'var(--sw-muted)' }}>GD</th>
                      <th className="py-2 px-1.5 w-11 text-right" style={{ color: 'var(--sw-primary)' }}>PTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sw-dim)]">
                    {rows.map((row, idx) => {
                      const isRelZone =
                        league === 'premier' && rows.length >= 6 && idx >= rows.length - 3;
                      const isPromoZone = league === 'championship' && idx < 3;
                      const isTop3Prem = league === 'premier' && idx < 3;
                      const posColor = isRelZone
                        ? 'var(--sw-danger)'
                        : isPromoZone
                        ? 'var(--sw-promo)'
                        : isTop3Prem
                        ? 'var(--sw-primary)'
                        : 'var(--sw-num)';
                      const gdNum = Number(row.gd);
                      const gdLabel = Number.isFinite(gdNum)
                        ? gdNum > 0
                          ? `+${gdNum}`
                          : String(gdNum)
                        : row.gd;
                      const gdColor = Number.isFinite(gdNum)
                        ? gdNum > 0
                          ? 'var(--sw-promo)'
                          : gdNum < 0
                          ? 'var(--sw-danger)'
                          : 'var(--sw-muted)'
                        : 'var(--sw-num)';

                      const badgeVariant = isRelZone
                        ? 'drop'
                        : isPromoZone
                        ? 'promo'
                        : isTop3Prem
                        ? idx === 0
                          ? 'gold'
                          : idx === 1
                          ? 'silver'
                          : 'bronze'
                        : 'neutral';

                      return (
                        <tr
                          key={idx}
                          style={{
                            backgroundColor: isRelZone
                              ? 'rgba(248, 113, 113, 0.09)'
                              : isPromoZone
                              ? 'rgba(74, 222, 128, 0.09)'
                              : isTop3Prem
                              ? 'rgba(255, 255, 255, 0.03)'
                              : undefined,
                          }}
                        >
                          <td className="py-2 px-1 text-center font-bold align-middle" style={{ color: posColor }}>
                            <F1PosBadge label={`P${row.pos}`} variant={badgeVariant} />
                          </td>
                          <td className="py-2 px-1.5 align-middle">
                            <button
                              type="button"
                              onClick={() =>
                                row.club.trim() && onInspectClub(row.club.trim().toUpperCase())
                              }
                              className="flex items-center gap-1.5 text-left w-full min-w-0"
                            >
                              <F1LiveryBar clubName={row.club} clubMeta={state.clubMeta} height={22} />
                              <span className="w-5 h-5 shrink-0 inline-flex items-center justify-center">
                                {row.club.trim() ? (
                                  <ClubCrest name={row.club} clubMeta={state.clubMeta} size={19} />
                                ) : null}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-[11px] font-bold uppercase text-white truncate">
                                  {row.club || '—'}
                                </span>
                                <span
                                  className="block text-[9px] leading-tight"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  {row.w}W-{row.d}D-{row.l}L
                                </span>
                              </span>
                            </button>
                          </td>
                          <td className="py-2 px-1 text-center text-[11px] text-white/85 align-middle">
                            {row.mp}
                          </td>
                          <td className="py-2 px-1 text-center text-[11px] font-semibold align-middle" style={{ color: gdColor }}>
                            {gdLabel}
                          </td>
                          <td
                            className="py-2 px-1.5 text-right text-sm font-bold align-middle"
                            style={{ color: 'var(--sw-primary)' }}
                          >
                            {row.pts}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : isMobile && canEdit ? (
                /* Zero-Scroll Mobile Owner Editor List */
                <div className="divide-y divide-[var(--sw-dim)]">
                  {rows.map((row, idx) => {
                    const v = validations[idx];
                    return (
                      <div
                        key={idx}
                        className="p-2.5 space-y-2 font-mono-tech tabular-nums"
                        style={{
                          backgroundColor: !v.mathOk ? 'rgba(248, 113, 113, 0.14)' : undefined,
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            value={row.pos}
                            onChange={(e) => updateRowField(idx, 'pos', e.target.value)}
                            aria-label="Position"
                            className="sw-input w-10 py-1 text-center text-xs font-bold shrink-0"
                          />
                          <input
                            type="text"
                            list="clubsDatalist"
                            value={row.club}
                            onChange={(e) => updateRowField(idx, 'club', e.target.value)}
                            placeholder="CLUB NAME"
                            className="sw-input flex-1 min-w-0 px-2 py-1 text-xs font-bold uppercase"
                          />
                          {!v.mathOk && (
                            <button
                              type="button"
                              onClick={() => handleFixRowMath(idx)}
                              className="sw-btn px-1.5 py-1 text-[10px] shrink-0"
                              style={{ borderColor: 'var(--sw-danger)', color: 'var(--sw-danger)' }}
                            >
                              Fix
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove row ${idx + 1}`}
                            onClick={() => handleRemoveRow(idx)}
                            className="sw-btn p-1.5 shrink-0"
                            style={{ color: 'var(--sw-danger)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-6 gap-1">
                          {(
                            [
                              { label: 'P', field: 'mp' },
                              { label: 'W', field: 'w' },
                              { label: 'D', field: 'd' },
                              { label: 'L', field: 'l' },
                              { label: 'GD', field: 'gd' },
                              { label: 'PTS', field: 'pts' },
                            ] as const
                          ).map((item) => (
                            <label key={item.field} className="block">
                              <span
                                className="block text-[9px] text-center mb-0.5"
                                style={{ color: item.field === 'pts' ? 'var(--sw-primary)' : 'var(--sw-muted)' }}
                              >
                                {item.label}
                              </span>
                              <input
                                type={item.field === 'gd' ? 'text' : 'number'}
                                value={row[item.field]}
                                onChange={(e) => updateRowField(idx, item.field, e.target.value)}
                                className="sw-input w-full py-1 px-0.5 text-center text-xs font-bold"
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
              <div className="overflow-x-auto">
                <table className="f1-timing-table w-full border-collapse font-mono-tech text-xs tabular-nums">
                  <thead>
                    <tr
                      className="f1-carbon-weave border-b border-[var(--sw-border-strong)] text-left"
                    >
                      <th
                        className={`py-2.5 ${compactTables ? 'px-2 w-12' : 'px-3 w-14'} text-center`}
                        style={{ color: 'var(--sw-primary)' }}
                      >
                        POS
                      </th>
                      <th
                        className={`py-2.5 ${compactTables ? 'px-2' : 'px-3 min-w-[200px]'}`}
                        style={{ color: 'var(--sw-bright)' }}
                      >
                        CONSTRUCTOR
                      </th>
                      <th className={`py-2.5 ${compactTables ? 'px-1.5 w-8' : 'px-2 w-14'} text-center`} style={{ color: 'var(--sw-muted)' }}>P</th>
                      <th className={`py-2.5 ${compactTables ? 'px-1.5 w-8' : 'px-2 w-14'} text-center`} style={{ color: 'var(--sw-muted)' }}>W</th>
                      <th className={`py-2.5 ${compactTables ? 'px-1.5 w-8' : 'px-2 w-14'} text-center`} style={{ color: 'var(--sw-muted)' }}>D</th>
                      <th className={`py-2.5 ${compactTables ? 'px-1.5 w-8' : 'px-2 w-14'} text-center`} style={{ color: 'var(--sw-muted)' }}>L</th>
                      <th className={`py-2.5 ${compactTables ? 'px-1.5 w-10' : 'px-2 w-16'} text-center`} style={{ color: 'var(--sw-muted)' }}>GD</th>
                      <th className={`py-2.5 ${compactTables ? 'px-2 w-11' : 'px-3 w-16'} text-center`} style={{ color: 'var(--sw-primary)' }}>PTS</th>
                      {canEdit && !compactTables && (
                        <>
                          <th className="py-2.5 px-2 min-w-[180px]" style={{ color: 'var(--sw-muted)' }}>VERIFICATION</th>
                          <th className="py-2.5 px-2 w-10 text-center" style={{ color: 'var(--sw-muted)' }}>DEL</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sw-dim)]">
                    {rows.map((row, idx) => {
                      const v = validations[idx];
                      const isRelZone =
                        league === 'premier' && rows.length >= 6 && idx >= rows.length - 3;
                      const isPromoZone = league === 'championship' && idx < 3;
                      const isTop3Prem = league === 'premier' && idx < 3;
                      const posColor = isRelZone
                        ? 'var(--sw-danger)'
                        : isPromoZone
                        ? 'var(--sw-promo)'
                        : isTop3Prem
                        ? 'var(--sw-primary)'
                        : 'var(--sw-num)';

                      if (compactTables || !canEdit) {
                        const gdNum = Number(row.gd);
                        const gdLabel = Number.isFinite(gdNum)
                          ? gdNum > 0
                            ? `+${gdNum}`
                            : String(gdNum)
                          : row.gd;
                        const gdColor = Number.isFinite(gdNum)
                          ? gdNum > 0
                            ? 'var(--sw-promo)'
                            : gdNum < 0
                            ? 'var(--sw-danger)'
                            : 'var(--sw-muted)'
                          : 'var(--sw-num)';

                        const badgeVariant = isRelZone
                          ? 'drop'
                          : isPromoZone
                          ? 'promo'
                          : isTop3Prem
                          ? idx === 0
                            ? 'gold'
                            : idx === 1
                            ? 'silver'
                            : 'bronze'
                          : 'neutral';

                        return (
                          <tr
                            key={idx}
                            style={{
                              backgroundColor: canEdit && !v.mathOk
                                ? 'rgba(248, 113, 113, 0.14)'
                                : isRelZone
                                ? 'rgba(248, 113, 113, 0.09)'
                                : isPromoZone
                                ? 'rgba(74, 222, 128, 0.09)'
                                : isTop3Prem
                                ? 'rgba(255, 255, 255, 0.03)'
                                : undefined,
                            }}
                          >
                            <td className={`${compactTables ? 'py-1.5 px-2' : 'py-2.5 px-3'} text-center font-bold`} style={{ color: posColor }}>
                              <F1PosBadge label={`P${row.pos}`} variant={badgeVariant} />
                            </td>
                            <td className={compactTables ? 'py-1.5 px-2' : 'py-2.5 px-3'}>
                              <button
                                type="button"
                                onClick={() =>
                                  row.club.trim() && onInspectClub(row.club.trim().toUpperCase())
                                }
                                className="group flex items-center gap-2 text-left min-w-0"
                              >
                                <F1LiveryBar
                                  clubName={row.club}
                                  clubMeta={state.clubMeta}
                                  height={compactTables ? 18 : 22}
                                />
                                <span className={`${compactTables ? 'w-5 h-5' : 'w-6 h-6'} shrink-0 inline-flex items-center justify-center`}>
                                  {row.club.trim() ? (
                                    <ClubCrest name={row.club} clubMeta={state.clubMeta} size={compactTables ? 20 : 24} />
                                  ) : null}
                                </span>
                                <span className={`${compactTables ? 'text-xs max-w-[205px]' : 'text-sm'} font-bold uppercase text-white group-hover:underline truncate`}>
                                  {row.club || '—'}
                                </span>
                              </button>
                            </td>
                            <td className={`${compactTables ? 'py-1.5 px-1.5' : 'py-2.5 px-2 text-sm'} text-center text-white/85`}>{row.mp}</td>
                            <td className={`${compactTables ? 'py-1.5 px-1.5' : 'py-2.5 px-2 text-sm'} text-center text-white/90`}>{row.w}</td>
                            <td className={`${compactTables ? 'py-1.5 px-1.5' : 'py-2.5 px-2 text-sm'} text-center`} style={{ color: 'var(--sw-muted)' }}>
                              {row.d}
                            </td>
                            <td className={`${compactTables ? 'py-1.5 px-1.5' : 'py-2.5 px-2 text-sm'} text-center`} style={{ color: 'var(--sw-muted)' }}>
                              {row.l}
                            </td>
                            <td className={`${compactTables ? 'py-1.5 px-1.5' : 'py-2.5 px-2 text-sm'} text-center font-semibold`} style={{ color: gdColor }}>
                              {gdLabel}
                            </td>
                            <td
                              className={`${compactTables ? 'py-1.5 px-2 text-sm' : 'py-2.5 px-3 text-base'} text-center font-bold`}
                              style={{ color: 'var(--sw-primary)' }}
                            >
                              {row.pts}
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr
                          key={idx}
                          className="hover:bg-[var(--sw-surface-hover)]"
                          style={{
                            backgroundColor: !v.mathOk
                              ? 'rgba(248, 113, 113, 0.14)'
                              : isRelZone
                              ? 'rgba(248, 113, 113, 0.09)'
                              : isPromoZone
                              ? 'rgba(74, 222, 128, 0.09)'
                              : isTop3Prem
                              ? 'rgba(255, 255, 255, 0.03)'
                              : undefined,
                          }}
                        >
                          <td className="py-1.5 px-1.5 text-center">
                            <input
                              type="number"
                              value={row.pos}
                              onChange={(e) => updateRowField(idx, 'pos', e.target.value)}
                              className="sw-cell-input sw-cell-num w-11 py-1 text-center text-sm"
                              style={{ color: posColor }}
                            />
                          </td>

                          <td className="py-1.5 px-1.5">
                            <div className="flex items-center gap-2">
                              <F1LiveryBar clubName={row.club} clubMeta={state.clubMeta} height={22} />
                              <span className="w-7 h-7 shrink-0 inline-flex items-center justify-center">
                                {row.club.trim() ? (
                                  <ClubCrest name={row.club} clubMeta={state.clubMeta} size={23} />
                                ) : null}
                              </span>
                              <input
                                type="text"
                                list="clubsDatalist"
                                value={row.club}
                                onChange={(e) => updateRowField(idx, 'club', e.target.value)}
                                placeholder="CLUB NAME"
                                className="sw-input w-full px-2 py-1 text-xs font-bold uppercase"
                              />
                              {row.club.trim() && (
                                <button
                                  type="button"
                                  title={`Inspect ${row.club} Dossier`}
                                  onClick={() => onInspectClub(row.club.trim().toUpperCase())}
                                  className="sw-btn p-1 shrink-0"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>

                          {(['mp', 'w', 'd', 'l'] as const).map((field) => (
                            <td key={field} className="py-1.5 px-1 text-center">
                              <input
                                type="number"
                                value={row[field]}
                                onChange={(e) => updateRowField(idx, field, e.target.value)}
                                className="sw-cell-input sw-cell-num w-12 py-1 text-center text-sm border border-[var(--sw-dim)]"
                              />
                            </td>
                          ))}
                          <td className="py-1.5 px-1 text-center">
                            <input
                              type="text"
                              value={row.gd}
                              onChange={(e) => updateRowField(idx, 'gd', e.target.value)}
                              className="sw-cell-input sw-cell-num w-14 py-1 text-center text-sm border border-[var(--sw-dim)]"
                            />
                          </td>
                          <td className="py-1.5 px-1 text-center">
                            <input
                              type="number"
                              value={row.pts}
                              onChange={(e) => updateRowField(idx, 'pts', e.target.value)}
                              className="sw-cell-input sw-cell-num w-14 py-1 text-center text-sm font-bold border border-[var(--sw-border-strong)]"
                              style={{ color: 'var(--sw-primary)' }}
                            />
                          </td>

                          <td className="py-1.5 px-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {v.mathOk && v.clubStatus === 'exact' && (
                                <span style={{ color: 'var(--sw-promo)' }}>Verified</span>
                              )}
                              {v.mathOk && v.clubStatus === 'new' && row.club.trim() && (
                                <span style={{ color: 'var(--sw-muted)' }}>New Club</span>
                              )}
                              {!v.mathOk && (
                                <button
                                  type="button"
                                  onClick={() => handleFixRowMath(idx)}
                                  className="sw-btn px-1.5 py-0.5 text-[10px]"
                                  style={{ borderColor: 'var(--sw-danger)', color: 'var(--sw-danger)' }}
                                  title={v.issues.join(' · ')}
                                >
                                  Fix Math
                                </button>
                              )}
                              {(v.clubStatus === 'truncated-match' ||
                                v.clubStatus === 'fuzzy-match') &&
                                v.suggestedClub && (
                                  <button
                                    type="button"
                                    onClick={() => updateRowField(idx, 'club', v.suggestedClub!)}
                                    className="sw-btn px-1.5 py-0.5 text-[10px]"
                                    style={{ borderColor: 'var(--sw-primary)', color: 'var(--sw-primary)' }}
                                    title={`Replace with ${v.suggestedClub}`}
                                  >
                                    Use {v.suggestedClub}
                                  </button>
                                )}
                            </div>
                          </td>

                          <td className="py-1.5 px-1.5 text-center">
                            <button
                              type="button"
                              aria-label={`Remove row ${idx + 1}`}
                              onClick={() => handleRemoveRow(idx)}
                              className="sw-btn p-1"
                              style={{ color: 'var(--sw-danger)' }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              )}
            </div>

            {/* Save & Sync Footer Panel (Owner Only) */}
            {canEdit && (
            <div className="sw-panel p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-2 text-xs font-mono-tech">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncTop3}
                    onChange={(e) => setSyncTop3(e.target.checked)}
                    className="accent-[var(--sw-primary)]"
                  />
                  <span>
                    Sync Top 3 → {leagueName} S{seasonIndex + 1} archive row
                  </span>
                </label>

                {league === 'premier' && rows.length >= 4 && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncRelegation}
                      onChange={(e) => setSyncRelegation(e.target.checked)}
                      className="accent-[var(--sw-primary)]"
                    />
                    <span>
                      Sync Bottom 3 (Pos {rows.length - 2}–{rows.length}) → FIA Formula One Drop Zone S{seasonIndex + 1}
                    </span>
                  </label>
                )}

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAddClubs}
                    onChange={(e) => setAutoAddClubs(e.target.checked)}
                    className="accent-[var(--sw-primary)]"
                  />
                  <span>
                    Auto-register new constructors into Paddock Registry ({summaryStats.newClubsCount} new)
                  </span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleSave}
                className="sw-btn-confirm inline-flex items-center gap-2 px-6 py-2.5 text-xs whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                Save Full Standings (S{seasonIndex + 1})
              </button>
            </div>
            )}
          </div>
        </div>
      )}

      {rows.length === 0 && (!canEdit || !previewUrl) && (
        <div className="sw-panel p-10 text-center space-y-2">
          <p className="font-display text-lg uppercase sw-text-glow" style={{ color: 'var(--sw-bright)' }}>
            No Full Standings Stored for {leagueName} Season {seasonIndex + 1}
          </p>
          <p className="text-xs max-w-2xl mx-auto" style={{ color: 'var(--sw-muted)' }}>
            {canEdit
              ? 'Drop or paste a standings screenshot for instant OCR, paste text/CSV, or click Add Row to log every position (1st through last, regardless of grid size). Every finish feeds directly into Constructor Dossiers and All-Time Records.'
              : savedEntries.length > 0
              ? 'No full championship standings table has been logged for this season yet. Select one of the archived seasons above to inspect its full standings.'
              : 'No full championship standings tables have been archived yet.'}
          </p>
        </div>
      )}

      {canEdit && (
        <ConfirmModal
          open={deleteModalOpen}
          title={`Delete ${leagueName} S${seasonIndex + 1} Full Standings`}
          description="Remove this stored full standings table? Your Top 3 and Drop Zone archive rows will remain untouched."
          confirmLabel="Delete Full Standings"
          destructive
          onConfirm={() => {
            hasUnsavedScanRef.current = false;
            setHasUnsavedScan(false);
            setDetectedLeagueHint(null);
            onDeleteFullTable(activeKey);
            setDeleteModalOpen(false);
          }}
          onCancel={() => setDeleteModalOpen(false)}
        />
      )}
    </div>
  );
};
