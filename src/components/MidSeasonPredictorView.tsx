import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type { AppState, FullTableRow, LeagueId } from '../types';
import { formatOrdinal } from '../utils/analytics';
import {
  simulateMidSeasonTable,
  type MidSeasonProjectedRow,
} from '../utils/predictions';
import {
  computeTableBalance,
  parsePastedStandings,
  scanTableWithOcr,
  validateTableRow,
} from '../utils/tableOcr';
import { ClubCrest } from './ClubCrest';
import { TrophyArtwork } from './TrophyArtwork';

interface MidSeasonPredictorViewProps {
  state: AppState;
  compactTables?: boolean;
  isMobile?: boolean;
  useSelfCalibration?: boolean;
  onInspectClub: (clubName: string) => void;
}

function formatPct(val: number): string {
  if (val <= 0) return '—';
  if (val < 0.1) return '<0.1%';
  return `${val.toFixed(1)}%`;
}

export const MidSeasonPredictorView: React.FC<MidSeasonPredictorViewProps> = ({
  state,
  compactTables = false,
  isMobile = false,
  useSelfCalibration = true,
  onInspectClub,
}) => {
  // Purely ephemeral local state — never persisted to AppState or localStorage
  const [league, setLeague] = useState<LeagueId>('premier');
  const [matchday, setMatchday] = useState<string>('');
  const [rows, setRows] = useState<FullTableRow[]>([]);
  const [simSeed, setSimSeed] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedClub, setExpandedClub] = useState<string | null>(null);

  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [showEditor, setShowEditor] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const runScanOnFile = useCallback(
    async (file: File) => {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
      setScanError(null);
      setScanning(true);
      setScanProgress('Scanning mid-season table...');

      try {
        const result = await scanTableWithOcr(file, state.clubsData, setScanProgress);
        if (result.detectedLeague) {
          setLeague(result.detectedLeague);
        }
        setMatchday(result.matchday || '');

        // Auto-apply unambiguous truncated/fuzzy club matches so clubs link directly to historical ratings
        const autoLinkedRows = result.rows.map((r, idx) => {
          const v = validateTableRow(r, idx, state.clubsData);
          if (
            (v.clubStatus === 'truncated-match' || v.clubStatus === 'fuzzy-match') &&
            v.suggestedClub
          ) {
            return { ...r, club: v.suggestedClub };
          }
          return r;
        });

        setRows(autoLinkedRows);
        setExpandedClub(null);

        // Auto-open input table editor ONLY if any row has a math mismatch so the user can verify quickly
        const hasAnyMathIssue = autoLinkedRows.some(
          (r, idx) => !validateTableRow(r, idx, state.clubsData).mathOk
        );
        setShowEditor(hasAnyMathIssue);
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Scan failed');
      } finally {
        setScanning(false);
        setScanProgress('');
      }
    },
    [state.clubsData]
  );

  // Support direct Ctrl+V screenshot paste while on the Mid-Season Predictor tab
  useEffect(() => {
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
  }, [runScanOnFile]);

  const validations = useMemo(
    () => rows.map((row, idx) => validateTableRow(row, idx, state.clubsData)),
    [rows, state.clubsData]
  );

  const tableBalance = useMemo(() => computeTableBalance(rows), [rows]);

  const mathIssueCount = useMemo(
    () => validations.filter((v) => !v.mathOk).length,
    [validations]
  );

  const forecast = useMemo(
    () => simulateMidSeasonTable(state, rows, league, simSeed, 10000, useSelfCalibration),
    [state, rows, league, simSeed, useSelfCalibration]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    if (!q) return forecast.rows;
    return forecast.rows.filter((r) => r.club.includes(q));
  }, [forecast.rows, searchQuery]);

  const maxTitlePct = useMemo(
    () => Math.max(10, ...forecast.rows.map((r) => r.titlePct)),
    [forecast.rows]
  );

  const handleParsePaste = () => {
    const parsed = parsePastedStandings(pasteText, state.clubsData);
    if (parsed.length < 2) {
      setScanError(
        'Need at least 2 standings rows. Format per line: "1  Scuderia Rosso  10  7-2-1  +14  23" or CSV.'
      );
      return;
    }
    const autoLinked = parsed.map((r, idx) => {
      const v = validateTableRow(r, idx, state.clubsData);
      if (
        (v.clubStatus === 'truncated-match' || v.clubStatus === 'fuzzy-match') &&
        v.suggestedClub
      ) {
        return { ...r, club: v.suggestedClub };
      }
      return r;
    });
    setScanError(null);
    setRows(autoLinked);
    setShowPasteBox(false);
    setPasteText('');
    setExpandedClub(null);
  };

  const handleClear = () => {
    setRows([]);
    setMatchday('');
    setScanError(null);
    setExpandedClub(null);
    setShowEditor(false);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  const updateRowField = (
    idx: number,
    field: keyof FullTableRow,
    rawVal: string
  ) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        if (field === 'club') return { ...r, club: rawVal.toUpperCase() };
        if (field === 'gd') return { ...r, gd: rawVal };
        const num = parseInt(rawVal, 10);
        return { ...r, [field]: isNaN(num) ? 0 : num };
      })
    );
  };

  const handleFixAllMath = () => {
    setRows((prev) =>
      prev.map((r, idx) => ({
        ...r,
        pos: idx + 1,
        mp: r.w + r.d + r.l,
        pts: r.w * 3 + r.d,
      }))
    );
  };

  const handleAddRow = () => {
    const defaultMp = rows[0]?.mp ?? 8;
    setRows((prev) => [
      ...prev,
      {
        pos: prev.length + 1,
        club: '',
        mp: defaultMp,
        w: 0,
        d: 0,
        l: 0,
        gd: '0',
        pts: 0,
      },
    ]);
    setShowEditor(true);
  };

  const handleRemoveRow = (idx: number) => {
    setRows((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((r, newIdx) => ({ ...r, pos: newIdx + 1 }))
    );
  };

  const renderPositionDistributionStrip = (row: MidSeasonProjectedRow) => {
    const n = row.posDistribution.length;
    if (n === 0) return null;
    const maxP = Math.max(1, ...row.posDistribution);
    return (
      <div
        className="w-[124px] h-4 bg-white/[0.06] rounded-[1px] overflow-hidden flex items-stretch gap-[1px] p-[1px]"
        title={`Expected finish: ${row.meanPos.toFixed(1)} · Most likely: ${formatOrdinal(
          row.posDistribution.indexOf(Math.max(...row.posDistribution)) + 1
        )} (${Math.max(...row.posDistribution).toFixed(1)}%)`}
      >
        {row.posDistribution.map((p, i) => {
          const intensity = p / maxP;
          const pos = i + 1;
          const baseColor =
            pos === 1
              ? `rgba(251, 191, 36, ${p > 0 ? 0.2 + intensity * 0.8 : 0.04})`
              : pos <= 3
              ? `rgba(94, 242, 179, ${p > 0 ? 0.16 + intensity * 0.78 : 0.04})`
              : n >= 6 && pos > n - 3
              ? `rgba(251, 113, 133, ${p > 0 ? 0.16 + intensity * 0.78 : 0.04})`
              : `rgba(255, 255, 255, ${p > 0 ? 0.12 + intensity * 0.65 : 0.03})`;
          return (
            <span
              key={i}
              className="flex-1 h-full block"
              style={{ backgroundColor: baseColor }}
            />
          );
        })}
      </div>
    );
  };

  const hasForecast = forecast.rows.length >= 2;
  const projChamp = forecast.rows[0] ?? null;
  const projSecond = forecast.rows[1] ?? null;
  const biggestRiserVsPreSeason = useMemo(() => {
    const withPre = forecast.rows.filter(
      (r) => r.vsPreSeasonSwing !== null && r.vsPreSeasonSwing > 0
    );
    if (withPre.length > 0) {
      return [...withPre].sort(
        (a, b) =>
          (b.vsPreSeasonSwing ?? 0) - (a.vsPreSeasonSwing ?? 0) ||
          b.expectedPts - a.expectedPts
      )[0];
    }
    const climbers = forecast.rows.filter((r) => r.fromCurrentSwing > 0);
    if (climbers.length === 0) return null;
    return [...climbers].sort(
      (a, b) =>
        b.fromCurrentSwing - a.fromCurrentSwing ||
        b.projectedRemainingPts - a.projectedRemainingPts
    )[0];
  }, [forecast.rows]);
  const highestDropRisk = useMemo(() => {
    if (forecast.rows.length < 6) return null;
    return [...forecast.rows].sort(
      (a, b) => b.relegationPct - a.relegationPct || a.expectedPts - b.expectedPts
    )[0];
  }, [forecast.rows]);

  return (
    <div className="space-y-5">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void runScanOnFile(file);
          e.target.value = '';
        }}
      />

      {/* Ephemeral Upload / Paste Input Panel */}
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
          className={`rounded border-2 border-dashed border-[var(--sw-border-strong)] bg-[var(--sw-bg)]/55 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 ${
            hasForecast ? 'p-3.5' : 'p-6'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded border border-white/25 flex items-center justify-center shrink-0">
              {scanning ? (
                <Loader2 className="w-5 h-5 animate-spin text-white" />
              ) : (
                <Camera className="w-5 h-5 text-white/85" />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base uppercase text-white">
                {scanning
                  ? scanProgress || 'Scanning mid-season table...'
                  : hasForecast
                  ? `Mid-Season Projection Active${matchday ? ` · ${matchday}` : ''}`
                  : 'Drop Mid-Season Screenshot or Press Ctrl+V'}
              </div>
              <div
                className="font-mono-tech text-xs mt-0.5"
                style={{ color: 'var(--sw-muted)' }}
              >
                Temporary scratchpad — never saved to your archive. Simulates remaining single
                round-robin matches from current points &amp; GD.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div
              className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
              role="group"
              aria-label="Mid-season division"
            >
              {(
                [
                  { id: 'premier', label: 'FIA Formula One' },
                  { id: 'championship', label: 'FIA Formula Two' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLeague(opt.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
                    league === opt.id
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={scanning}
              onClick={() => fileInputRef.current?.click()}
              className="sw-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {hasForecast ? 'Scan New' : 'Scan Screenshot'}
            </button>

            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              Paste Table
            </button>

            {hasForecast && (
              <>
                <button
                  type="button"
                  onClick={() => setShowEditor((v) => !v)}
                  className={`sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap ${
                    showEditor ? 'bg-white text-[var(--sw-on-primary)] border-white' : ''
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {showEditor ? 'Hide Input' : 'Edit Input'}
                  {mathIssueCount > 0 && (
                    <span
                      className="font-bold"
                      style={{ color: showEditor ? '#b91c1c' : 'var(--sw-danger)' }}
                    >
                      ({mathIssueCount})
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSimSeed((s) => s + 1)}
                  className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
                  title="Run a fresh batch of 10,000 remaining-season simulations"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Re-run Sims
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  className="sw-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs whitespace-nowrap"
                  title="Clear temporary mid-season table"
                >
                  <X className="w-3.5 h-3.5" />
                  Clear
                </button>
              </>
            )}
          </div>
        </div>

        {showPasteBox && (
          <div className="p-3.5 rounded border border-white/15 bg-black/25 space-y-2.5">
            <div className="font-mono-tech text-xs text-white/90">
              Paste mid-season standings (e.g. &quot;1 Scuderia Rosso 10 7-2-1 +14 23&quot;) or CSV (pos,club,mp,w,d,l,gd,pts):
            </div>
            <textarea
              rows={6}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`1  Scuderia Rosso  10  7-2-1  +14  23\n2  Silver Arrow GP  10  6-3-1  +10  21`}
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
                Generate Prediction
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
      </div>

      {/* Collapsible Temporary Input Table Editor */}
      {showEditor && rows.length > 0 && (
        <div
          className={
            previewUrl && !isMobile
              ? 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start'
              : 'space-y-4'
          }
        >
          {previewUrl && (
            <div className="xl:col-span-4 sw-panel p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono-tech">
                <span className="text-white/90">Mid-Season Screenshot</span>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                  }}
                  className="sw-btn px-2 py-0.5 text-[11px]"
                >
                  Hide
                </button>
              </div>
              <img
                src={previewUrl}
                alt="Mid-season standings screenshot"
                className="w-full h-auto rounded border border-white/15"
              />
            </div>
          )}

          <section
            className={`${
              previewUrl ? 'xl:col-span-8' : ''
            } sw-panel overflow-hidden`}
          >
            <div
              className="px-4 py-2.5 border-b border-white/12 flex flex-wrap items-center justify-between gap-3"
              style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
            >
              <div className="flex flex-wrap items-center gap-2.5 font-mono-tech text-xs">
                <span className="font-semibold text-white">
                  Temporary Input ({rows.length} constructors)
                </span>
                {mathIssueCount > 0 ? (
                  <span style={{ color: 'var(--sw-danger)' }}>
                    · {mathIssueCount} math mismatch{mathIssueCount === 1 ? '' : 'es'}
                  </span>
                ) : (
                  <span style={{ color: 'var(--sw-promo)' }}>· All rows math-verified</span>
                )}
                {rows.length >= 2 &&
                  (tableBalance.allBalanced ? (
                    <span style={{ color: 'var(--sw-promo)' }}>
                      · Balanced (ΣW=ΣL={tableBalance.totalW})
                    </span>
                  ) : (
                    <span style={{ color: '#fbbf24' }}>
                      ·{' '}
                      {[
                        !tableBalance.wlBalanced
                          ? `ΣW(${tableBalance.totalW})≠ΣL(${tableBalance.totalL})`
                          : null,
                        !tableBalance.gdBalanced
                          ? `ΣGD(${tableBalance.totalGd > 0 ? '+' : ''}${tableBalance.totalGd})`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Check PTS order'}
                    </span>
                  ))}
              </div>

              <div className="flex items-center gap-2">
                {mathIssueCount > 0 && (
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
                  Add Constructor
                </button>
              </div>
            </div>

            {isMobile ? (
              <div className="divide-y divide-[var(--sw-dim)] max-h-[420px] overflow-y-auto font-mono-tech tabular-nums">
                {rows.map((row, idx) => {
                  const v = validations[idx];
                  return (
                    <div
                      key={idx}
                      className="p-2.5 space-y-2"
                      style={{
                        backgroundColor: !v.mathOk ? 'rgba(248, 113, 113, 0.14)' : undefined,
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-white/70 w-5 text-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          list="clubsDatalist"
                          value={row.club}
                          onChange={(e) => updateRowField(idx, 'club', e.target.value)}
                          placeholder="Constructor name..."
                          className="sw-input flex-1 min-w-0 px-2 py-1.5 text-xs font-bold uppercase"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          className="sw-btn p-1.5 shrink-0"
                          style={{ color: 'var(--sw-danger)' }}
                          aria-label={`Remove row ${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {(['mp', 'w', 'd', 'l'] as const).map((field) => (
                          <label key={field} className="block text-center">
                            <span className="block text-[9px] uppercase mb-0.5" style={{ color: 'var(--sw-muted)' }}>
                              {field === 'mp' ? 'P' : field.toUpperCase()}
                            </span>
                            <input
                              type="number"
                              value={row[field]}
                              onChange={(e) => updateRowField(idx, field, e.target.value)}
                              className="sw-cell-input sw-cell-num w-full py-1 text-center text-xs border border-[var(--sw-dim)]"
                            />
                          </label>
                        ))}
                        <label className="block text-center">
                          <span className="block text-[9px] uppercase mb-0.5" style={{ color: 'var(--sw-muted)' }}>
                            GD
                          </span>
                          <input
                            type="text"
                            value={row.gd}
                            onChange={(e) => updateRowField(idx, 'gd', e.target.value)}
                            className="sw-cell-input sw-cell-num w-full py-1 text-center text-xs border border-[var(--sw-dim)]"
                          />
                        </label>
                        <label className="block text-center">
                          <span className="block text-[9px] uppercase mb-0.5 text-white">PTS</span>
                          <input
                            type="number"
                            value={row.pts}
                            onChange={(e) => updateRowField(idx, 'pts', e.target.value)}
                            className="sw-cell-input sw-cell-num w-full py-1 text-center text-xs font-bold border border-white/25 text-white"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                <table className="w-full border-collapse font-mono-tech text-xs tabular-nums">
                  <thead className="sticky top-0 z-10">
                    <tr
                      className="border-b border-white/15 text-[11px]"
                      style={{
                        backgroundColor: 'var(--sw-surface-elevated)',
                        color: 'var(--sw-muted)',
                      }}
                    >
                      <th className="py-2 px-2 w-12 text-center">POS</th>
                      <th className="py-2 px-2 text-left min-w-[180px]">CONSTRUCTOR</th>
                      <th className="py-2 px-1 w-14 text-center">P</th>
                      <th className="py-2 px-1 w-14 text-center">W</th>
                      <th className="py-2 px-1 w-14 text-center">D</th>
                      <th className="py-2 px-1 w-14 text-center">L</th>
                      <th className="py-2 px-1 w-16 text-center">GD</th>
                      <th className="py-2 px-1 w-16 text-center text-white">PTS</th>
                      <th className="py-2 px-2 w-10 text-center">DEL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sw-dim)]">
                    {rows.map((row, idx) => {
                      const v = validations[idx];
                      return (
                        <tr
                          key={idx}
                          style={{
                            backgroundColor: !v.mathOk
                              ? 'rgba(248, 113, 113, 0.14)'
                              : undefined,
                          }}
                        >
                          <td className="py-1 px-1.5 text-center text-white/70">
                            {idx + 1}
                          </td>
                          <td className="py-1 px-1.5">
                            <input
                              type="text"
                              list="clubsDatalist"
                              value={row.club}
                              onChange={(e) => updateRowField(idx, 'club', e.target.value)}
                              className="sw-input w-full px-2 py-1 text-xs font-bold uppercase"
                            />
                          </td>
                          {(['mp', 'w', 'd', 'l'] as const).map((field) => (
                            <td key={field} className="py-1 px-1 text-center">
                              <input
                                type="number"
                                value={row[field]}
                                onChange={(e) =>
                                  updateRowField(idx, field, e.target.value)
                                }
                                className="sw-cell-input sw-cell-num w-12 py-1 text-center text-xs border border-[var(--sw-dim)]"
                              />
                            </td>
                          ))}
                          <td className="py-1 px-1 text-center">
                            <input
                              type="text"
                              value={row.gd}
                              onChange={(e) => updateRowField(idx, 'gd', e.target.value)}
                              className="sw-cell-input sw-cell-num w-14 py-1 text-center text-xs border border-[var(--sw-dim)]"
                            />
                          </td>
                          <td className="py-1 px-1 text-center">
                            <input
                              type="number"
                              value={row.pts}
                              onChange={(e) => updateRowField(idx, 'pts', e.target.value)}
                              className="sw-cell-input sw-cell-num w-14 py-1 text-center text-xs font-bold border border-white/25 text-white"
                            />
                          </td>
                          <td className="py-1 px-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(idx)}
                              className="sw-btn p-1"
                              style={{ color: 'var(--sw-danger)' }}
                              aria-label={`Remove row ${idx + 1}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Live Mid-Season Projection Output */}
      {hasForecast ? (
        <>
          {/* 3-Column Symmetrical Live Race Headline Strip */}
          <div className={`grid grid-cols-1 ${isMobile ? '' : 'md:grid-cols-3'} gap-4 items-stretch`}>
            {/* Card 1: Projected Champion */}
            <button
              type="button"
              onClick={() => projChamp && onInspectClub(projChamp.club)}
              className="sw-panel p-4 text-left flex flex-col justify-between gap-3 hover:bg-[var(--sw-surface-hover)] transition-colors"
            >
              <div className="flex items-baseline justify-between gap-2 w-full">
                <span className="font-display text-xs tracking-wider uppercase text-[#fbbf24]">
                  Projected {league === 'premier' ? 'F1 World' : 'FIA F2'} Winner
                </span>
                {projChamp && (
                  <span className="font-mono-tech text-xs font-bold tabular-nums text-[#fbbf24]">
                    {formatPct(projChamp.titlePct)} Title
                  </span>
                )}
              </div>

              {projChamp && (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ClubCrest
                        name={projChamp.club}
                        clubMeta={state.clubMeta}
                        size={40}
                        className="shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-mono-tech text-sm font-bold uppercase text-white truncate">
                          {projChamp.club}
                        </div>
                        <div
                          className="font-mono-tech text-xs tabular-nums"
                          style={{ color: 'var(--sw-muted)' }}
                        >
                          {projChamp.expectedPts.toFixed(1)} xPts (Now{' '}
                          {formatOrdinal(projChamp.currentPos)} · {projChamp.currentPts} pts)
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <TrophyArtwork
                        competitionId={league === 'premier' ? 'elite' : 'gellhorn'}
                        seasonLabel="LIVE"
                        size={40}
                      />
                    </div>
                  </div>
                  <div
                    className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 font-mono-tech text-[11px] tabular-nums"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    <span className="truncate">
                      2nd: <strong className="text-white/85">{projSecond?.club ?? '—'}</strong>
                    </span>
                    <span className="shrink-0">
                      {projSecond
                        ? `${projSecond.expectedPts.toFixed(1)} xPts · ${formatPct(projSecond.titlePct)}`
                        : ''}
                    </span>
                  </div>
                </>
              )}
            </button>

            {/* Card 2: Biggest Riser vs Pre-Season */}
            <button
              type="button"
              onClick={() =>
                biggestRiserVsPreSeason && onInspectClub(biggestRiserVsPreSeason.club)
              }
              className="sw-panel p-4 text-left flex flex-col justify-between gap-3 hover:bg-[var(--sw-surface-hover)] transition-colors"
            >
              <div className="flex items-baseline justify-between gap-2 w-full">
                <span
                  className="font-display text-xs tracking-wider uppercase"
                  style={{ color: 'var(--sw-promo)' }}
                >
                  {biggestRiserVsPreSeason?.vsPreSeasonSwing !== null
                    ? 'Biggest Riser vs Pre-Season'
                    : 'Biggest Projected Climber'}
                </span>
                {biggestRiserVsPreSeason && (
                  <span
                    className="font-mono-tech text-xs font-bold tabular-nums"
                    style={{ color: 'var(--sw-promo)' }}
                  >
                    +
                    {biggestRiserVsPreSeason.vsPreSeasonSwing !== null
                      ? biggestRiserVsPreSeason.vsPreSeasonSwing
                      : biggestRiserVsPreSeason.fromCurrentSwing}{' '}
                    Place
                    {(biggestRiserVsPreSeason.vsPreSeasonSwing ??
                      biggestRiserVsPreSeason.fromCurrentSwing) === 1
                      ? ''
                      : 's'}
                  </span>
                )}
              </div>

              {biggestRiserVsPreSeason ? (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <ClubCrest
                      name={biggestRiserVsPreSeason.club}
                      clubMeta={state.clubMeta}
                      size={40}
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-mono-tech text-sm font-bold uppercase text-white truncate">
                        {biggestRiserVsPreSeason.club}
                      </div>
                      <div
                        className="font-mono-tech text-xs tabular-nums"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        {biggestRiserVsPreSeason.preSeasonPos !== null
                          ? `Pre-Szn ${formatOrdinal(biggestRiserVsPreSeason.preSeasonPos)} → Proj. ${formatOrdinal(biggestRiserVsPreSeason.expectedPos)}`
                          : `Now ${formatOrdinal(biggestRiserVsPreSeason.currentPos)} → Proj. ${formatOrdinal(biggestRiserVsPreSeason.expectedPos)}`}{' '}
                        · {biggestRiserVsPreSeason.expectedPts.toFixed(1)} xPts
                      </div>
                    </div>
                  </div>
                  <div
                    className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 font-mono-tech text-[11px] tabular-nums"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    <span>
                      Now {formatOrdinal(biggestRiserVsPreSeason.currentPos)} (
                      {biggestRiserVsPreSeason.currentPts} pts)
                    </span>
                    <span>
                      Rating {biggestRiserVsPreSeason.preSeasonPower.toFixed(1)} →{' '}
                      {biggestRiserVsPreSeason.livePower.toFixed(1)} (±
                      {biggestRiserVsPreSeason.liveUncertainty.toFixed(1)})
                    </span>
                  </div>
                </>
              ) : (
                <div
                  className="py-4 font-mono-tech text-xs"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  Projected order closely matches Pre-Season expectations.
                </div>
              )}
            </button>

            {/* Card 3: Highest Drop / Relegation Danger */}
            <button
              type="button"
              onClick={() => highestDropRisk && onInspectClub(highestDropRisk.club)}
              className="sw-panel p-4 text-left flex flex-col justify-between gap-3 hover:bg-[var(--sw-surface-hover)] transition-colors"
            >
              <div className="flex items-baseline justify-between gap-2 w-full">
                <span
                  className="font-display text-xs tracking-wider uppercase"
                  style={{ color: 'var(--sw-danger)' }}
                >
                  {league === 'premier' ? 'Highest Drop Zone Risk' : 'Highest Bottom 3 Risk'}
                </span>
                {highestDropRisk && (
                  <span
                    className="font-mono-tech text-xs font-bold tabular-nums"
                    style={{ color: 'var(--sw-danger)' }}
                  >
                    {formatPct(highestDropRisk.relegationPct)}
                  </span>
                )}
              </div>

              {highestDropRisk ? (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <ClubCrest
                      name={highestDropRisk.club}
                      clubMeta={state.clubMeta}
                      size={40}
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-mono-tech text-sm font-bold uppercase text-white truncate">
                        {highestDropRisk.club}
                      </div>
                      <div
                        className="font-mono-tech text-xs tabular-nums"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        Now {formatOrdinal(highestDropRisk.currentPos)} (
                        {highestDropRisk.currentPts} pts) → Proj.{' '}
                        {highestDropRisk.expectedPts.toFixed(1)} xPts
                      </div>
                    </div>
                  </div>
                  <div
                    className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 font-mono-tech text-[11px] tabular-nums"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    <span>
                      {highestDropRisk.remainingMp} game
                      {highestDropRisk.remainingMp === 1 ? '' : 's'} remaining
                    </span>
                    <span>
                      GD {highestDropRisk.currentGd > 0 ? '+' : ''}
                      {highestDropRisk.currentGd}
                    </span>
                  </div>
                </>
              ) : (
                <div
                  className="py-4 font-mono-tech text-xs"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  Needs at least 6 constructors to model bottom-3 risk.
                </div>
              )}
            </button>
          </div>

          {/* Main Live Projected Final Table */}
          <section className={`sw-panel overflow-hidden ${compactTables ? 'compact-table-frame-wide' : ''}`}>
            <div
              className={`${compactTables ? 'px-3 py-2' : 'px-5 py-3'} border-b border-white/12 flex flex-wrap items-center justify-between gap-2.5`}
              style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
            >
              <div className="flex items-center gap-2.5 flex-wrap font-mono-tech text-xs">
                <span className="font-display text-sm tracking-wider uppercase text-white">
                  {league === 'premier'
                    ? compactTables
                      ? 'FIA F1 Live Projection'
                      : 'FIA Formula One Live Projected Table'
                    : compactTables
                    ? 'FIA F2 Live Projection'
                    : 'FIA Formula Two Live Projected Table'}
                </span>
                <span style={{ color: 'var(--sw-muted)' }}>
                  · {forecast.completionPct}% played ({forecast.avgPlayed.toFixed(1)}/
                  {forecast.seasonMatches} MP)
                  {!compactTables && ` · ${forecast.avgRemaining.toFixed(1)} rounds left`}
                </span>
              </div>

              {!compactTables && (
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter constructor..."
                    className="sw-input w-full pl-8 pr-3 py-1 text-xs"
                  />
                </div>
              )}
            </div>

            {isMobile ? (
              <div className="divide-y divide-[var(--sw-dim)] font-mono-tech tabular-nums">
                {filteredRows.length === 0 ? (
                  <div className="py-10 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                    No constructors match your filter.
                  </div>
                ) : (
                  filteredRows.map((row) => {
                    const isExpanded = expandedClub === row.club;
                    const fullCount = forecast.totalTeams;
                    const isTitleSlot = row.expectedPos === 1;
                    const isTop3Slot = row.expectedPos <= 3;
                    const isRelSlot = fullCount >= 6 && row.expectedPos > fullCount - 3;

                    return (
                      <div key={row.club}>
                        <div
                          onClick={() =>
                            setExpandedClub((prev) => (prev === row.club ? null : row.club))
                          }
                          className="p-3 space-y-1.5 cursor-pointer active:bg-[var(--sw-surface-hover)]"
                        >
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span
                                className="text-xs font-bold w-5 shrink-0"
                                style={{
                                  color: isTitleSlot
                                    ? '#fbbf24'
                                    : isTop3Slot
                                    ? 'var(--sw-promo)'
                                    : isRelSlot
                                    ? 'var(--sw-danger)'
                                    : 'var(--sw-muted)',
                                }}
                              >
                                {String(row.expectedPos).padStart(2, '0')}
                              </span>
                              <ClubCrest
                                name={row.club}
                                clubMeta={state.clubMeta}
                                size={22}
                                className="shrink-0"
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspectClub(row.club);
                                }}
                                className="text-xs font-bold uppercase text-white hover:underline truncate text-left"
                              >
                                {row.club}
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-sm font-bold text-white">
                                {row.expectedPts.toFixed(1)}
                              </span>
                              <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                                xPts
                              </span>
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-white/60" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-white/35" />
                              )}
                            </div>
                          </div>

                          <div
                            className="pl-7 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            <span>
                              Now #{row.currentPos} ({row.currentPts} pts · {row.currentMp} MP)
                            </span>
                            <span>·</span>
                            <span
                              style={{
                                color: row.titlePct >= 10 ? '#fbbf24' : 'var(--sw-bright)',
                              }}
                            >
                              Title {formatPct(row.titlePct)}
                            </span>
                            <span>·</span>
                            <span
                              style={{
                                color: row.top3Pct >= 40 ? 'var(--sw-promo)' : 'rgba(255,255,255,0.8)',
                              }}
                            >
                              {league === 'premier' ? 'Top3' : 'Pro'} {formatPct(row.top3Pct)}
                            </span>
                            <span>·</span>
                            <span
                              style={{
                                color:
                                  row.relegationPct >= 30
                                    ? 'var(--sw-danger)'
                                    : 'rgba(255,255,255,0.7)',
                              }}
                            >
                              {league === 'premier' ? 'Drop' : 'Bot3'} {formatPct(row.relegationPct)}
                            </span>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="px-3 pb-3 pt-2 bg-black/25 border-t border-white/10 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span style={{ color: 'var(--sw-muted)' }}>
                                Mean Pos {row.meanPos.toFixed(1)} · Rating {row.livePower.toFixed(1)} ±
                                {row.liveUncertainty.toFixed(1)}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspectClub(row.club);
                                }}
                                className="text-white/85 hover:underline shrink-0"
                              >
                                Dossier →
                              </button>
                            </div>
                            <div
                              className="grid gap-1 items-end pt-1"
                              style={{
                                gridTemplateColumns: `repeat(${row.posDistribution.length}, minmax(0, 1fr))`,
                              }}
                            >
                              {row.posDistribution.map((pct, i) => {
                                const pos = i + 1;
                                const maxPosP = Math.max(1, ...row.posDistribution);
                                const hPx =
                                  pct > 0 ? Math.max(4, Math.round((pct / maxPosP) * 44)) : 2;
                                const barColor =
                                  pos === 1
                                    ? '#fbbf24'
                                    : pos <= 3
                                    ? 'var(--sw-promo)'
                                    : row.posDistribution.length >= 6 &&
                                      pos > row.posDistribution.length - 3
                                    ? 'var(--sw-danger)'
                                    : 'rgba(255,255,255,0.6)';
                                return (
                                  <div key={pos} className="flex flex-col items-center gap-0.5 min-w-0">
                                    <span className="text-[8px] tabular-nums leading-none text-white/75">
                                      {pct >= 1 ? `${Math.round(pct)}` : pct > 0 ? '<1' : ''}
                                    </span>
                                    <div className="w-full h-[46px] flex items-end bg-white/[0.04] rounded-[1px]">
                                      <div
                                        className="w-full rounded-[1px]"
                                        style={{
                                          height: `${hPx}px`,
                                          backgroundColor:
                                            pct > 0 ? barColor : 'rgba(255,255,255,0.06)',
                                        }}
                                      />
                                    </div>
                                    <span className="text-[8px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                                      {pos}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono-tech tabular-nums">
                <thead>
                  <tr
                    className="border-b border-white/15 text-[11px]"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    <th className={`py-2.5 ${compactTables ? 'px-2 w-9' : 'px-4 w-16'} text-left`}>
                      {compactTables ? '#' : 'PROJ'}
                    </th>
                    <th className={`py-2.5 ${compactTables ? 'px-1.5 w-10' : 'px-2 w-14'} text-right`}>
                      NOW
                    </th>
                    <th className={`py-2.5 ${compactTables ? 'px-1.5 w-11' : 'px-2.5 w-24'} text-right`}>
                      {compactTables ? '±PRE' : 'VS PRE-SZN'}
                    </th>
                    <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-left`}>CONSTRUCTOR</th>
                    <th className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-2.5'} text-right`}>
                      {compactTables ? 'MP' : 'MP / LEFT'}
                    </th>
                    <th className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-2.5'} text-right`}>PTS</th>
                    <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right text-white`}>xPTS</th>
                    <th className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3 w-36'} text-right`}>
                      {compactTables ? 'TITLE' : 'TITLE %'}
                    </th>
                    <th className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3 w-36'} text-right`}>
                      {league === 'premier'
                        ? compactTables
                          ? 'TOP 3'
                          : 'TOP 3 %'
                        : compactTables
                        ? 'PROMO'
                        : 'PROMO %'}
                    </th>
                    <th className={`py-2.5 ${compactTables ? 'px-2' : 'px-3 w-36'} text-right`}>
                      {league === 'premier'
                        ? compactTables
                          ? 'DROP'
                          : 'DROP ZONE %'
                        : compactTables
                        ? 'BOT 3'
                        : 'BOTTOM 3 %'}
                    </th>
                    {!compactTables && (
                      <th className="py-2.5 px-4 text-right w-36">FINISH SPREAD</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={compactTables ? 10 : 11}
                        className="py-10 text-center text-xs"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        No constructors match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const isExpanded = expandedClub === row.club;
                      const fullCount = forecast.totalTeams;
                      const isTitleSlot = row.expectedPos === 1;
                      const isTop3Slot = row.expectedPos <= 3;
                      const isRelSlot =
                        fullCount >= 6 && row.expectedPos > fullCount - 3;
                      const showTop3Divider =
                        !searchQuery && row.expectedPos === 3 && fullCount > 4;
                      const showRelDivider =
                        !searchQuery &&
                        fullCount >= 6 &&
                        row.expectedPos === fullCount - 3;

                      const titleBarW =
                        row.titlePct > 0
                          ? Math.max(2, Math.round((row.titlePct / maxTitlePct) * 100))
                          : 0;
                      const top3BarW = Math.min(100, Math.round(row.top3Pct));
                      const relBarW = Math.min(100, Math.round(row.relegationPct));

                      return (
                        <React.Fragment key={row.club}>
                          <tr
                            onClick={() =>
                              setExpandedClub((prev) =>
                                prev === row.club ? null : row.club
                              )
                            }
                            className={`cursor-pointer hover:bg-[var(--sw-surface-hover)] transition-colors ${
                              showTop3Divider
                                ? 'border-b-2 border-[var(--sw-promo)]/35'
                                : showRelDivider
                                ? 'border-b-2 border-[var(--sw-danger)]/35'
                                : 'border-b border-[var(--sw-dim)]'
                            }`}
                          >
                            <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-4'} text-xs font-bold whitespace-nowrap`}>
                              <span className="inline-flex items-center gap-1">
                                {!compactTables &&
                                  (isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-white/60" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-white/35" />
                                  ))}
                                <span
                                  style={{
                                    color: isTitleSlot
                                      ? '#fbbf24'
                                      : isTop3Slot
                                      ? 'var(--sw-promo)'
                                      : isRelSlot
                                      ? 'var(--sw-danger)'
                                      : 'var(--sw-muted)',
                                  }}
                                >
                                  {String(row.expectedPos).padStart(2, '0')}
                                </span>
                              </span>
                            </td>

                            <td
                              className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-2'} text-right text-xs whitespace-nowrap`}
                              style={{ color: 'var(--sw-muted)' }}
                            >
                              {compactTables ? row.currentPos : formatOrdinal(row.currentPos)}
                            </td>

                            <td className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-2.5'} text-right text-xs whitespace-nowrap`}>
                              {row.preSeasonPos !== null ? (
                                <>
                                  {!compactTables && (
                                    <span style={{ color: 'var(--sw-muted)' }}>
                                      {formatOrdinal(row.preSeasonPos)}
                                    </span>
                                  )}
                                  {row.vsPreSeasonSwing !== null && row.vsPreSeasonSwing !== 0 ? (
                                    <span
                                      className={`${compactTables ? '' : 'ml-1.5'} text-[11px] font-bold`}
                                      style={{
                                        color:
                                          row.vsPreSeasonSwing > 0
                                            ? 'var(--sw-promo)'
                                            : 'var(--sw-danger)',
                                      }}
                                    >
                                      {row.vsPreSeasonSwing > 0
                                        ? `+${row.vsPreSeasonSwing}`
                                        : row.vsPreSeasonSwing}
                                    </span>
                                  ) : (
                                    <span
                                      className={`${compactTables ? '' : 'ml-1.5'} text-[11px]`}
                                      style={{ color: 'var(--sw-muted)' }}
                                    >
                                      —
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span style={{ color: 'var(--sw-muted)' }}>—</span>
                              )}
                            </td>

                            <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                              <div className="flex items-center gap-2 min-w-0">
                                <ClubCrest
                                  name={row.club}
                                  clubMeta={state.clubMeta}
                                  size={compactTables ? 20 : 22}
                                  className="shrink-0"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onInspectClub(row.club);
                                  }}
                                  className={`text-xs font-bold uppercase text-white hover:underline truncate text-left ${
                                    compactTables ? 'max-w-[140px]' : 'max-w-[210px]'
                                  }`}
                                >
                                  {row.club}
                                </button>
                              </div>
                            </td>

                            <td
                              className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-2.5'} text-right text-xs whitespace-nowrap`}
                              style={{ color: 'var(--sw-muted)' }}
                            >
                              <span className="text-white/85">{row.currentMp}</span>
                              {!compactTables && <span> / {row.remainingMp}</span>}
                            </td>

                            <td className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-2.5'} text-right text-xs text-white/80`}>
                              {row.currentPts}
                            </td>

                            <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'} text-right whitespace-nowrap`}>
                              <span className={`${compactTables ? 'text-xs' : 'text-sm'} font-bold text-white`}>
                                {row.expectedPts.toFixed(1)}
                              </span>
                              {!compactTables && (
                                <span
                                  className="ml-1 text-[10px]"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  (+{row.projectedRemainingPts.toFixed(1)})
                                </span>
                              )}
                            </td>

                            <td className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'}`}>
                              <div className="flex items-center justify-end gap-2">
                                {!compactTables && (
                                  <div className="w-14 h-1.5 bg-white/[0.08] overflow-hidden rounded-[1px]">
                                    <div
                                      className="h-full"
                                      style={{
                                        width: `${titleBarW}%`,
                                        backgroundColor: '#fbbf24',
                                      }}
                                    />
                                  </div>
                                )}
                                <span
                                  className="text-xs font-semibold w-11 text-right"
                                  style={{
                                    color:
                                      row.titlePct >= 10
                                        ? '#fbbf24'
                                        : 'var(--sw-bright)',
                                  }}
                                >
                                  {formatPct(row.titlePct)}
                                </span>
                              </div>
                            </td>

                            <td className={`py-2.5 ${compactTables ? 'px-1.5' : 'px-3'}`}>
                              <div className="flex items-center justify-end gap-2">
                                {!compactTables && (
                                  <div className="w-14 h-1.5 bg-white/[0.08] overflow-hidden rounded-[1px]">
                                    <div
                                      className="h-full"
                                      style={{
                                        width: `${top3BarW}%`,
                                        backgroundColor: 'var(--sw-promo)',
                                      }}
                                    />
                                  </div>
                                )}
                                <span
                                  className="text-xs w-11 text-right"
                                  style={{
                                    color:
                                      row.top3Pct >= 40
                                        ? 'var(--sw-promo)'
                                        : 'rgba(255,255,255,0.8)',
                                  }}
                                >
                                  {formatPct(row.top3Pct)}
                                </span>
                              </div>
                            </td>

                            <td className={`py-2.5 ${compactTables ? 'px-2' : 'px-3'}`}>
                              <div className="flex items-center justify-end gap-2">
                                {!compactTables && (
                                  <div className="w-14 h-1.5 bg-white/[0.08] overflow-hidden rounded-[1px]">
                                    <div
                                      className="h-full"
                                      style={{
                                        width: `${relBarW}%`,
                                        backgroundColor: 'var(--sw-danger)',
                                      }}
                                    />
                                  </div>
                                )}
                                <span
                                  className="text-xs w-11 text-right"
                                  style={{
                                    color:
                                      row.relegationPct >= 30
                                        ? 'var(--sw-danger)'
                                        : 'rgba(255,255,255,0.75)',
                                  }}
                                >
                                  {formatPct(row.relegationPct)}
                                </span>
                              </div>
                            </td>

                            {!compactTables && (
                              <td className="py-2.5 px-4">
                                <div className="flex justify-end">
                                  {renderPositionDistributionStrip(row)}
                                </div>
                              </td>
                            )}
                          </tr>

                          {/* Expanded Exact 1st-Nth Finish Probability Drawer */}
                          {isExpanded && (
                            <tr className="border-b border-white/15 bg-black/25">
                              <td colSpan={compactTables ? 10 : 11} className="px-4 sm:px-6 py-4">
                                <div className="space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-display text-sm uppercase tracking-wider text-white">
                                        {row.club} — Final Position Odds
                                      </span>
                                      <span style={{ color: 'var(--sw-muted)' }}>
                                        {row.preSeasonPos !== null && row.preSeasonPts !== null
                                          ? `· Pre-Szn ${formatOrdinal(row.preSeasonPos)} (${row.preSeasonPts.toFixed(1)} xPts) `
                                          : ''}
                                        · Now {formatOrdinal(row.currentPos)} ({row.currentPts} pts, GD{' '}
                                        {row.currentGd > 0 ? '+' : ''}
                                        {row.currentGd}) · Live Rating {row.livePower.toFixed(1)} ±
                                        {row.liveUncertainty.toFixed(1)} (Pre-Szn{' '}
                                        {row.preSeasonPower.toFixed(1)} ±
                                        {row.preSeasonUncertainty.toFixed(1)}) · Mean Final Pos{' '}
                                        {row.meanPos.toFixed(1)}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onInspectClub(row.club);
                                      }}
                                      className="text-xs text-white/80 hover:text-white hover:underline"
                                    >
                                      Open Constructor Dossier →
                                    </button>
                                  </div>

                                  <div
                                    className="grid gap-1.5 items-end pt-2"
                                    style={{
                                      gridTemplateColumns: `repeat(${row.posDistribution.length}, minmax(0, 1fr))`,
                                    }}
                                  >
                                    {row.posDistribution.map((pct, i) => {
                                      const pos = i + 1;
                                      const maxPosP = Math.max(1, ...row.posDistribution);
                                      const hPx =
                                        pct > 0
                                          ? Math.max(4, Math.round((pct / maxPosP) * 56))
                                          : 2;
                                      const barColor =
                                        pos === 1
                                          ? '#fbbf24'
                                          : pos <= 3
                                          ? 'var(--sw-promo)'
                                          : row.posDistribution.length >= 6 &&
                                            pos > row.posDistribution.length - 3
                                          ? 'var(--sw-danger)'
                                          : 'rgba(255,255,255,0.6)';

                                      return (
                                        <div
                                          key={pos}
                                          className="flex flex-col items-center gap-1 min-w-0"
                                        >
                                          <span
                                            className="text-[10px] tabular-nums leading-none"
                                            style={{
                                              color:
                                                pct >= 10
                                                  ? '#ffffff'
                                                  : pct > 0
                                                  ? 'var(--sw-muted)'
                                                  : 'rgba(255,255,255,0.2)',
                                            }}
                                          >
                                            {pct >= 1
                                              ? `${Math.round(pct)}%`
                                              : pct > 0
                                              ? '<1'
                                              : '·'}
                                          </span>
                                          <div className="w-full h-[58px] flex items-end justify-center bg-white/[0.04] rounded-[1px]">
                                            <div
                                              className="w-full rounded-[1px]"
                                              style={{
                                                height: `${hPx}px`,
                                                backgroundColor:
                                                  pct > 0
                                                    ? barColor
                                                    : 'rgba(255,255,255,0.06)',
                                              }}
                                            />
                                          </div>
                                          <span
                                            className="text-[10px] tabular-nums font-semibold"
                                            style={{
                                              color:
                                                pos === row.expectedPos
                                                  ? '#ffffff'
                                                  : 'var(--sw-muted)',
                                            }}
                                          >
                                            {pos}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            )}

            <div
              className="px-5 py-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px]"
              style={{ color: 'var(--sw-muted)' }}
            >
              <span>
                Click any constructor row to inspect exact 1st–{formatOrdinal(forecast.totalTeams)} odds.
                Nothing entered here is saved to your archive.
              </span>
              <span>
                {forecast.calibration.isCalibrated && useSelfCalibration
                  ? `Auto-calibrated (${forecast.calibration.evaluatedSeasons}S) · blends historical strength with current PPG & GD · 10,000 sims`
                  : 'Blends historical strength with current PPG & GD · 10,000 remaining-schedule sims'}
              </span>
            </div>
          </section>
        </>
      ) : (
        <div className="sw-panel p-10 text-center space-y-2.5">
          <p className="font-display text-lg uppercase text-white">
            Drop Any Mid-Season Table for an Instant Live Projection
          </p>
          <p
            className="text-xs max-w-xl mx-auto font-mono-tech leading-relaxed"
            style={{ color: 'var(--sw-muted)' }}
          >
            Upload or paste a screenshot (Ctrl+V) at Round 5, 10, 14 — or any point in the
            season. The Supercomputer locks in every constructor&apos;s current points and goal difference,
            blends in-season form with historical ratings, and simulates the remaining single
            round-robin schedule 10,000 times without saving anything to your archive.
          </p>
        </div>
      )}
    </div>
  );
};
