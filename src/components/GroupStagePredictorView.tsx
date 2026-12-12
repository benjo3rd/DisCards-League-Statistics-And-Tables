import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Dices,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  AppState,
  CupBracketRound,
  CupCompetitionId,
  CupGroupRow,
  CupGroupTable,
} from '../types';
import { formatOrdinal } from '../utils/analytics';
import { scanCupGroupsWithOcr } from '../utils/cupOcr';
import {
  buildKnockoutBracketFromGroups,
  generateAutoDrawnGroups,
  getArchivedCupPredictSources,
  simulateCustomGroupStage,
  type GroupClubProjection,
} from '../utils/cupPredictors';
import { ClubCrest } from './ClubCrest';

interface GroupStagePredictorViewProps {
  state: AppState;
  isMobile?: boolean;
  useSelfCalibration?: boolean;
  onInspectClub: (clubName: string) => void;
  onSendToKnockouts: (rounds: CupBracketRound[], competition: CupCompetitionId, sourceLabel: string) => void;
}

function formatPct(val: number): string {
  if (val <= 0) return '—';
  if (val < 0.1) return '<0.1%';
  return `${val.toFixed(1)}%`;
}

function cloneGroups(groups: CupGroupTable[], resetProgress = false): CupGroupTable[] {
  return groups.map((g, gi) => ({
    name: g.name || `Group ${String.fromCharCode(65 + gi)}`,
    rows: g.rows.map((r, ri) => ({
      pos: r.pos || ri + 1,
      club: r.club,
      mp: resetProgress ? 0 : r.mp || 0,
      gd: resetProgress ? '0' : r.gd || '0',
      pts: resetProgress ? 0 : r.pts || 0,
      qualified: resetProgress ? false : Boolean(r.qualified),
    })),
  }));
}

export const GroupStagePredictorView: React.FC<GroupStagePredictorViewProps> = ({
  state,
  isMobile = false,
  useSelfCalibration = true,
  onInspectClub,
  onSendToKnockouts,
}) => {
  const [competition, setCompetition] = useState<CupCompetitionId>('ucl');
  const [qualifiersPerGroup, setQualifiersPerGroup] = useState<number>(2);
  const [doubleRoundRobin, setDoubleRoundRobin] = useState<boolean>(false);
  const [drawPreset, setDrawPreset] = useState<'4x4' | '8x4' | '4x5' | '2x4'>('4x4');
  const [drawSeed, setDrawSeed] = useState<number>(1);
  const [simSeed, setSimSeed] = useState<number>(0);
  const [sourceTag, setSourceTag] = useState<string>('');
  const [groups, setGroups] = useState<CupGroupTable[]>([]);
  const [editMode, setEditMode] = useState<boolean>(false);

  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const archivedGroupSources = useMemo(
    () => getArchivedCupPredictSources(state, competition).filter((s) => s.hasGroups),
    [state, competition]
  );

  const applyAutoDraw = useCallback(
    (
      comp: CupCompetitionId,
      preset: '4x4' | '8x4' | '4x5' | '2x4',
      nextDrawSeed: number
    ) => {
      const [gCnt, gSize] = preset.split('x').map(Number);
      const drawn = generateAutoDrawnGroups(
        state,
        comp,
        gCnt,
        gSize,
        nextDrawSeed,
        useSelfCalibration
      );
      setGroups(drawn);
      setSourceTag(`Pot-Seeded Draw (${gCnt}×${gSize})`);
      setScanError(null);
    },
    [state, useSelfCalibration]
  );

  const loadArchivedGroups = useCallback(
    (seasonIndex: number, resetProgress = false) => {
      const arc = state.cupTournaments?.[`${competition}_${seasonIndex}`];
      if (!arc?.groups?.length) return;
      const cloned = cloneGroups(arc.groups, resetProgress);
      const avgSize = Math.max(
        3,
        Math.round(cloned.reduce((s, g) => s + g.rows.length, 0) / cloned.length)
      );
      const maxMp = Math.max(0, ...cloned.flatMap((g) => g.rows.map((r) => r.mp || 0)));
      const qCount = cloned[0]?.rows.filter((r) => r.qualified).length || 2;
      setDoubleRoundRobin(maxMp > avgSize);
      setQualifiersPerGroup(Math.max(1, Math.min(avgSize - 1, qCount)));
      setGroups(cloned);
      setSourceTag(
        `Season ${seasonIndex + 1} Archive${resetProgress ? ' (Fresh 0 MP)' : ''}`
      );
      setScanError(null);
    },
    [state.cupTournaments, competition]
  );

  // Initialize groups cleanly when switching competition or mounting
  useEffect(() => {
    const latest = archivedGroupSources[0];
    if (latest) {
      const arc = state.cupTournaments?.[`${competition}_${latest.seasonIndex}`];
      if (arc?.groups?.length) {
        // If every club has finished the group stage, default to a fresh 0 MP pre-group sim so odds are live
        const avgSize = Math.max(
          3,
          Math.round(arc.groups.reduce((s, g) => s + g.rows.length, 0) / arc.groups.length)
        );
        const maxMp = Math.max(0, ...arc.groups.flatMap((g) => g.rows.map((r) => r.mp || 0)));
        const isDouble = maxMp > avgSize;
        const fullMp = (avgSize - 1) * (isDouble ? 2 : 1);
        const allFinished = arc.groups.every((g) =>
          g.rows.every((r) => (r.mp || 0) >= fullMp)
        );
        loadArchivedGroups(latest.seasonIndex, allFinished);
        return;
      }
    }
    const defaultPreset: '4x4' | '8x4' = state.clubsData.length >= 28 ? '8x4' : '4x4';
    setDrawPreset(defaultPreset);
    applyAutoDraw(competition, defaultPreset, 1);
  }, [competition, archivedGroupSources, state.cupTournaments, state.clubsData.length, loadArchivedGroups, applyAutoDraw]);

  const handleScanFile = useCallback(
    async (file: File) => {
      setScanning(true);
      setScanError(null);
      setScanProgress('Scanning group tables...');
      try {
        const res = await scanCupGroupsWithOcr(file, state.clubsData, setScanProgress);
        if (!res.groups.length) {
          setScanError('No group tables detected in screenshot. Try cropping closer to the group cards.');
          return;
        }
        const avgSize = Math.max(
          3,
          Math.round(res.groups.reduce((s, g) => s + g.rows.length, 0) / res.groups.length)
        );
        const maxMp = Math.max(0, ...res.groups.flatMap((g) => g.rows.map((r) => r.mp || 0)));
        setDoubleRoundRobin(maxMp > avgSize);
        setGroups(cloneGroups(res.groups, false));
        setSourceTag(
          res.detectedTitle
            ? `Scanned: ${res.detectedTitle}`
            : `Scanned ${res.groups.length} Groups`
        );
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Group screenshot scan failed');
      } finally {
        setScanning(false);
        setScanProgress('');
      }
    },
    [state.clubsData]
  );

  // Ctrl+V screenshot paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            void handleScanFile(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleScanFile]);

  const prediction = useMemo(
    () =>
      simulateCustomGroupStage(state, groups, competition, {
        qualifiersPerGroup,
        doubleRoundRobin,
        simSeed,
        simulations: 10000,
        useSelfCalibration,
      }),
    [state, groups, competition, qualifiersPerGroup, doubleRoundRobin, simSeed, useSelfCalibration]
  );

  const hasAnyLiveProgress = useMemo(
    () => groups.some((g) => g.rows.some((r) => (r.mp || 0) > 0 || (r.pts || 0) > 0)),
    [groups]
  );

  const groupOfDeath = useMemo(
    () => prediction.groups.find((g) => g.isGroupOfDeath) ?? null,
    [prediction.groups]
  );

  const totalProjectedQualifiers = useMemo(
    () =>
      prediction.groups.reduce(
        (sum, g) => sum + Math.min(qualifiersPerGroup, Math.max(0, g.rows.length - 1)),
        0
      ),
    [prediction.groups, qualifiersPerGroup]
  );

  const updateGroupClubField = (
    gIdx: number,
    rIdx: number,
    field: keyof CupGroupRow,
    val: string
  ) => {
    setGroups((prev) =>
      prev.map((g, gi) => {
        if (gi !== gIdx) return g;
        return {
          ...g,
          rows: g.rows.map((r, ri) => {
            if (ri !== rIdx) return r;
            if (field === 'club') return { ...r, club: val.toUpperCase() };
            if (field === 'gd') return { ...r, gd: val };
            if (field === 'mp' || field === 'pts') {
              const n = parseInt(val, 10);
              return { ...r, [field]: isNaN(n) ? 0 : Math.max(0, n) };
            }
            return r;
          }),
        };
      })
    );
  };

  const addClubToGroup = (gIdx: number) => {
    setGroups((prev) =>
      prev.map((g, gi) =>
        gi !== gIdx
          ? g
          : {
              ...g,
              rows: [
                ...g.rows,
                {
                  pos: g.rows.length + 1,
                  club: '',
                  mp: 0,
                  gd: '0',
                  pts: 0,
                  qualified: false,
                },
              ],
            }
      )
    );
  };

  const removeClubFromGroup = (gIdx: number, rIdx: number) => {
    setGroups((prev) =>
      prev.map((g, gi) =>
        gi !== gIdx
          ? g
          : {
              ...g,
              rows: g.rows
                .filter((_, ri) => ri !== rIdx)
                .map((r, i) => ({ ...r, pos: i + 1 })),
            }
      )
    );
  };

  const addNewGroup = () => {
    setGroups((prev) => {
      const nextLetter = String.fromCharCode(65 + (prev.length % 26));
      return [
        ...prev,
        {
          name: `Group ${nextLetter}`,
          rows: Array.from({ length: 4 }, (_, i) => ({
            pos: i + 1,
            club: '',
            mp: 0,
            gd: '0',
            pts: 0,
            qualified: false,
          })),
        },
      ];
    });
    setEditMode(true);
  };

  const removeGroup = (gIdx: number) => {
    setGroups((prev) => prev.filter((_, i) => i !== gIdx));
  };

  const handleResetScoresToZero = () => {
    setGroups((prev) => cloneGroups(prev, true));
  };

  const handleSendToKnockouts = () => {
    const bracket = buildKnockoutBracketFromGroups(prediction);
    if (bracket.length === 0) return;
    onSendToKnockouts(
      bracket,
      competition,
      `Projected Qualifiers (${prediction.groups.length} Groups · Top ${qualifiersPerGroup})`
    );
  };

  const accent = competition === 'ucl' ? '#fbbf24' : 'var(--sw-promo)';

  const renderPosStrip = (row: GroupClubProjection, qualCut: number) => {
    const m = row.posDistribution.length;
    if (m === 0) return null;
    const maxP = Math.max(1, ...row.posDistribution);
    return (
      <div
        className="w-[72px] h-3.5 bg-white/[0.06] rounded-[1px] overflow-hidden flex items-stretch gap-[1px] p-[1px] shrink-0"
        title={row.posDistribution
          .map((p, i) => `${formatOrdinal(i + 1)}: ${p.toFixed(1)}%`)
          .join(' · ')}
      >
        {row.posDistribution.map((p, i) => {
          const intensity = p / maxP;
          const pos = i + 1;
          const bg =
            pos === 1
              ? `rgba(251, 191, 36, ${p > 0 ? 0.22 + intensity * 0.78 : 0.04})`
              : pos <= qualCut
              ? `rgba(94, 242, 179, ${p > 0 ? 0.18 + intensity * 0.76 : 0.04})`
              : `rgba(251, 113, 133, ${p > 0 ? 0.14 + intensity * 0.65 : 0.04})`;
          return <span key={i} className="flex-1 h-full block" style={{ backgroundColor: bg }} />;
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Unified Group Stage Command Bar */}
      <div className="sw-panel p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Competition Selector */}
            <div
              className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
              role="group"
              aria-label="Cup competition rating model"
            >
              {(
                [
                  { id: 'ucl', label: 'FIA WDC Trophy' },
                  { id: 'cup', label: '24 Hours of Le Mans' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCompetition(opt.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                    competition === opt.id
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Qualifiers Per Group */}
            <div
              className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
              role="group"
              aria-label="Qualifiers per group"
            >
              {[1, 2, 3].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQualifiersPerGroup(q)}
                  className={`px-2 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                    qualifiersPerGroup === q
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  Top {q}
                </button>
              ))}
            </div>

            {/* Single vs Double Round-Robin */}
            <div
              className="inline-flex items-center bg-white/[0.07] p-[2px] rounded-[2px] border border-white/15"
              role="group"
              aria-label="Group stage legs"
            >
              {(
                [
                  { val: false, label: '1 Leg' },
                  { val: true, label: '2 Legs' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setDoubleRoundRobin(opt.val)}
                  className={`px-2 py-1 text-xs font-semibold rounded-[1px] transition-colors whitespace-nowrap shrink-0 ${
                    doubleRoundRobin === opt.val
                      ? 'bg-white text-[var(--sw-on-primary)]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className={`sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0 ${
                editMode ? 'bg-white text-[var(--sw-on-primary)] border-white' : ''
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              {editMode ? 'Done Editing' : 'Edit Groups / Live Pts'}
            </button>

            <button
              type="button"
              onClick={() => setSimSeed((s) => s + 1)}
              className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
              title="Run fresh 10,000 Monte Carlo group simulations"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Re-run 10k
            </button>

            {totalProjectedQualifiers >= 2 && (
              <button
                type="button"
                onClick={handleSendToKnockouts}
                className="sw-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                title="Cross-seed projected group qualifiers directly into the Knockouts Predictor"
              >
                <span>Simulate Knockouts ({totalProjectedQualifiers})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Quick Load / Pot Draw / Screenshot Scan Controls */}
        <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {archivedGroupSources.length > 0 && (
              <select
                aria-label="Load archived group stage"
                defaultValue=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (val !== '') {
                    loadArchivedGroups(Number(val), false);
                    e.target.value = '';
                  }
                }}
                className="sw-input px-2.5 py-1.5 text-xs font-mono-tech"
              >
                <option value="">Load Archived Groups...</option>
                {archivedGroupSources.map((s) => (
                  <option key={s.seasonIndex} value={s.seasonIndex}>
                    {s.label} ({s.groupSummary})
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex items-center gap-1">
              <select
                aria-label="Auto-draw group layout"
                value={drawPreset}
                onChange={(e) => {
                  const next = e.target.value as '4x4' | '8x4' | '4x5' | '2x4';
                  setDrawPreset(next);
                  const nextSeed = drawSeed + 1;
                  setDrawSeed(nextSeed);
                  applyAutoDraw(competition, next, nextSeed);
                }}
                className="sw-input px-2 py-1.5 text-xs font-mono-tech"
              >
                <option value="2x4">2×4 (8 constructors)</option>
                <option value="4x4">4×4 (16 constructors)</option>
                <option value="4x5">4×5 (20 constructors)</option>
                <option value="8x4">8×4 (32 constructors)</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const nextSeed = drawSeed + 1;
                  setDrawSeed(nextSeed);
                  applyAutoDraw(competition, drawPreset, nextSeed);
                }}
                className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
                title="Draw fresh pot-seeded groups from top Trophy Rating constructors"
              >
                <Dices className="w-3.5 h-3.5" />
                Redraw Pots
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleScanFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={scanning}
              className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
              title="Scan a group stage screenshot or press Ctrl+V anywhere on this tab"
            >
              {scanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              {scanning ? scanProgress || 'Scanning...' : 'Scan Screenshot (or Ctrl+V)'}
            </button>

            {hasAnyLiveProgress && (
              <button
                type="button"
                onClick={handleResetScoresToZero}
                className="sw-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
                title="Zero out MP, PTS, and GD across all groups to simulate from scratch"
              >
                <RotateCcw className="w-3 h-3" />
                Reset to 0 MP
              </button>
            )}
          </div>

          <div
            className="font-mono-tech text-[11px] flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums"
            style={{ color: 'var(--sw-muted)' }}
          >
            <span>{sourceTag || `${groups.length} Groups`}</span>
            <span aria-hidden="true">·</span>
            <span>{prediction.totalClubs} constructors</span>
            {groupOfDeath && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#fb7185] font-semibold">
                  Group of Death: {groupOfDeath.name} ({groupOfDeath.avgRating.toFixed(1)} avg)
                </span>
              </>
            )}
          </div>
        </div>

        {scanError && (
          <div className="pt-2 border-t border-white/10 font-mono-tech text-xs text-[#fb7185]">
            {scanError}
          </div>
        )}
      </div>

      {/* Group Cards Grid */}
      <div className={`grid grid-cols-1 ${isMobile ? '' : 'xl:grid-cols-2'} gap-4`}>
        {groups.map((rawGroup, gIdx) => {
          const proj = prediction.groups[gIdx];
          const qualCut = Math.max(
            1,
            Math.min(Math.max(1, rawGroup.rows.length - 1), qualifiersPerGroup)
          );
          const groupHasLive = rawGroup.rows.some((r) => (r.mp || 0) > 0 || (r.pts || 0) > 0);

          return (
            <section key={`${rawGroup.name}-${gIdx}`} className="sw-panel overflow-hidden">
              <div
                className="px-4 py-2.5 border-b border-white/12 flex items-center justify-between gap-2"
                style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {editMode ? (
                    <input
                      type="text"
                      value={rawGroup.name}
                      onChange={(e) =>
                        setGroups((prev) =>
                          prev.map((g, i) => (i === gIdx ? { ...g, name: e.target.value } : g))
                        )
                      }
                      className="sw-input px-2 py-0.5 text-xs font-display uppercase tracking-wider w-32"
                    />
                  ) : (
                    <h3 className="font-display text-base uppercase tracking-wider text-white truncate">
                      {rawGroup.name}
                    </h3>
                  )}
                  {proj?.isGroupOfDeath && (
                    <span className="font-mono-tech text-[10px] font-bold uppercase text-[#fb7185] whitespace-nowrap">
                      · Group of Death
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5 font-mono-tech text-[11px] tabular-nums shrink-0">
                  {proj && proj.avgRating > 0 && (
                    <span style={{ color: 'var(--sw-muted)' }}>
                      Avg RTG <strong className="text-white/90">{proj.avgRating.toFixed(1)}</strong>
                    </span>
                  )}
                  {editMode && groups.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeGroup(gIdx)}
                      className="text-white/50 hover:text-[#fb7185] p-1"
                      title={`Remove ${rawGroup.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {editMode ? (
                <div className="p-3 space-y-2">
                  <div
                    className="grid grid-cols-[1fr_48px_52px_52px_28px] gap-1.5 font-mono-tech text-[10px] uppercase px-1"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    <span>Constructor</span>
                    <span className="text-center">MP</span>
                    <span className="text-center">GD</span>
                    <span className="text-center">PTS</span>
                    <span />
                  </div>
                  {rawGroup.rows.map((r, rIdx) => (
                    <div
                      key={rIdx}
                      className="grid grid-cols-[1fr_48px_52px_52px_28px] gap-1.5 items-center"
                    >
                      <input
                        type="text"
                        list="clubsDatalist"
                        value={r.club}
                        placeholder="Type constructor name..."
                        onChange={(e) => updateGroupClubField(gIdx, rIdx, 'club', e.target.value)}
                        className="sw-input px-2 py-1 text-xs font-mono-tech font-bold uppercase"
                      />
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={r.mp}
                        onChange={(e) => updateGroupClubField(gIdx, rIdx, 'mp', e.target.value)}
                        className="sw-input px-1.5 py-1 text-xs font-mono-tech text-center tabular-nums"
                      />
                      <input
                        type="text"
                        value={r.gd}
                        onChange={(e) => updateGroupClubField(gIdx, rIdx, 'gd', e.target.value)}
                        className="sw-input px-1.5 py-1 text-xs font-mono-tech text-center tabular-nums"
                      />
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={r.pts}
                        onChange={(e) => updateGroupClubField(gIdx, rIdx, 'pts', e.target.value)}
                        className="sw-input px-1.5 py-1 text-xs font-mono-tech text-center tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => removeClubFromGroup(gIdx, rIdx)}
                        className="text-white/45 hover:text-[#fb7185] flex items-center justify-center p-1"
                        title="Remove constructor"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => addClubToGroup(gIdx)}
                    className="sw-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
                  >
                    <Plus className="w-3 h-3" />
                    Add Constructor
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono-tech tabular-nums text-xs">
                    <thead>
                      <tr
                        className="border-b border-white/10 text-[10px] uppercase"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        <th className="py-2 pl-3 pr-1.5 text-left w-7">#</th>
                        <th className="py-2 px-1.5 text-left">Constructor</th>
                        {groupHasLive && (
                          <th className="py-2 px-1.5 text-right whitespace-nowrap">Live</th>
                        )}
                        <th className="py-2 px-1.5 text-right">RTG</th>
                        <th className="py-2 px-1.5 text-right">xPts</th>
                        <th className="py-2 px-1.5 text-right">1st %</th>
                        <th className="py-2 pl-1.5 pr-3 text-right">Qual %</th>
                        {!isMobile && <th className="py-2 pr-3 text-right w-[84px]">Finish</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {!proj || proj.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={groupHasLive ? 8 : 7}
                            className="py-6 text-center text-xs"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            Click &ldquo;Edit Groups / Live Pts&rdquo; to add constructors to this group.
                          </td>
                        </tr>
                      ) : (
                        proj.rows.map((row, rIdx) => {
                          const isQualZone = rIdx < qualCut;
                          const isCutoffRow = rIdx === qualCut - 1 && rIdx < proj.rows.length - 1;
                          return (
                            <tr
                              key={row.club}
                              className={`hover:bg-[var(--sw-surface-hover)] transition-colors ${
                                isCutoffRow
                                  ? 'border-b border-dashed border-[#00d285]/45'
                                  : 'border-b border-white/[0.06] last:border-b-0'
                              }`}
                            >
                              <td
                                className="py-2 pl-3 pr-1.5 font-bold"
                                style={{
                                  color:
                                    rIdx === 0
                                      ? accent
                                      : isQualZone
                                      ? 'var(--sw-promo)'
                                      : 'var(--sw-muted)',
                                }}
                              >
                                {row.expectedPos}
                              </td>
                              <td className="py-2 px-1.5">
                                <button
                                  type="button"
                                  onClick={() => onInspectClub(row.club)}
                                  className="group flex items-center gap-2 text-left min-w-0"
                                >
                                  <ClubCrest
                                    name={row.club}
                                    clubMeta={state.clubMeta}
                                    size={20}
                                    className="shrink-0"
                                  />
                                  <span className="font-bold uppercase text-white group-hover:underline truncate max-w-[140px] sm:max-w-[180px]">
                                    {row.club}
                                  </span>
                                  {row.tier === 'championship' && (
                                    <span className="text-[9px] font-bold text-[#fbbf24] shrink-0">
                                      F2
                                    </span>
                                  )}
                                </button>
                              </td>
                              {groupHasLive && (
                                <td
                                  className="py-2 px-1.5 text-right whitespace-nowrap text-[11px]"
                                  style={{ color: 'var(--sw-muted)' }}
                                  title={`${row.currentMp} MP · ${row.currentPts} pts · GD ${row.currentGd >= 0 ? '+' : ''}${row.currentGd}`}
                                >
                                  <span className="text-white/90 font-semibold">
                                    {row.currentPts}
                                  </span>
                                  <span className="ml-1 opacity-70">({row.currentMp})</span>
                                </td>
                              )}
                              <td
                                className="py-2 px-1.5 text-right text-[11px]"
                                style={{ color: 'var(--sw-muted)' }}
                              >
                                {row.cupRating.toFixed(1)}
                              </td>
                              <td className="py-2 px-1.5 text-right font-semibold text-white">
                                {row.expectedPts.toFixed(1)}
                              </td>
                              <td className="py-2 px-1.5 text-right text-white/80">
                                {formatPct(row.winGroupPct)}
                              </td>
                              <td className="py-2 pl-1.5 pr-3 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <div className="hidden sm:block w-12 h-1.5 bg-white/[0.08] overflow-hidden rounded-[1px]">
                                    <div
                                      className="h-full"
                                      style={{
                                        width: `${Math.min(100, row.qualifyPct)}%`,
                                        backgroundColor: isQualZone
                                          ? 'var(--sw-promo)'
                                          : 'rgba(255,255,255,0.38)',
                                      }}
                                    />
                                  </div>
                                  <span
                                    className="font-bold w-11 text-right"
                                    style={{
                                      color:
                                        row.qualifyPct >= 75
                                          ? 'var(--sw-promo)'
                                          : row.qualifyPct <= 20
                                          ? 'var(--sw-danger)'
                                          : '#ffffff',
                                    }}
                                  >
                                    {formatPct(row.qualifyPct)}
                                  </span>
                                </div>
                              </td>
                              {!isMobile && (
                                <td className="py-2 pr-3">
                                  <div className="flex justify-end">
                                    {renderPosStrip(row, qualCut)}
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {editMode && (
        <div className="flex justify-start">
          <button
            type="button"
            onClick={addNewGroup}
            className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Another Group
          </button>
        </div>
      )}
    </div>
  );
};
