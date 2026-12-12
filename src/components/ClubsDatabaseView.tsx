import React, { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Palette, Pencil, Plus, Search, Trash2, Upload, Users, X } from 'lucide-react';
import type { ClubEmblemId, ClubMeta, GalacticSector } from '../types';
import {
  CLUB_COLOR_PRESETS,
  CLUB_EMBLEM_OPTIONS,
  GALACTIC_SECTORS,
  STAR_WARS_PLANETS,
  getClubMeta,
  getDistrictLabel,
  resizeEmblemImageFile,
} from '../utils/clubIdentity';
import { ClubCrest } from './ClubCrest';
import { ConfirmModal } from './ConfirmModal';

interface ClubsDatabaseViewProps {
  clubsData: string[];
  clubPlayers: Record<string, string[]>;
  clubMeta?: Record<string, ClubMeta>;
  canEdit?: boolean;
  isMobile?: boolean;
  onAddClub: (name: string) => void;
  onRenameClub: (index: number, newName: string) => void;
  onUpdateRoster: (clubName: string, kickerIdx: number, value: string) => void;
  onUpdateClubMeta: (clubName: string, meta: ClubMeta) => void;
  onRemoveClub: (index: number) => void;
  onInspectClub?: (clubName: string) => void;
}

type ExpandedDrawer = { club: string; mode: 'roster' | 'identity' } | null;

export const ClubsDatabaseView: React.FC<ClubsDatabaseViewProps> = ({
  clubsData,
  clubPlayers,
  clubMeta,
  canEdit = false,
  isMobile = false,
  onAddClub,
  onRenameClub,
  onUpdateRoster,
  onUpdateClubMeta,
  onRemoveClub,
  onInspectClub,
}) => {
  const [newClub, setNewClub] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [expanded, setExpanded] = useState<ExpandedDrawer>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ index: number; oldName: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ index: number; name: string } | null>(null);

  useEffect(() => {
    if (!canEdit) {
      setExpanded(null);
      setRenameTarget(null);
      setDeleteTarget(null);
      setUploadError(null);
    }
  }, [canEdit]);

  const toggleDrawer = (club: string, mode: 'roster' | 'identity') => {
    if (!canEdit) return;
    setUploadError(null);
    setExpanded((prev) =>
      prev && prev.club === club && prev.mode === mode ? null : { club, mode }
    );
  };

  const handleUploadCustomEmblem = async (club: string, meta: ClubMeta, file?: File | null) => {
    if (!canEdit || !file) return;
    setUploadError(null);
    try {
      const dataUrl = await resizeEmblemImageFile(file);
      onUpdateClubMeta(club, {
        ...meta,
        customImage: dataUrl,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clubsData
      .map((club, index) => ({ club, index }))
      .filter((item) => {
        if (!q) return true;
        const meta = getClubMeta(item.club, clubMeta);
        const players = (clubPlayers[item.club] || []).join(' ').toLowerCase();
        return (
          item.club.toLowerCase().includes(q) ||
          meta.planet.toLowerCase().includes(q) ||
          meta.sector.toLowerCase().includes(q) ||
          getDistrictLabel(meta.sector).toLowerCase().includes(q) ||
          players.includes(q)
        );
      });
  }, [clubsData, clubMeta, clubPlayers, searchQuery]);

  const handleAdd = () => {
    if (!canEdit) return;
    const trimmed = newClub.trim().toUpperCase();
    if (!trimmed || trimmed === '-' || trimmed === '---') return;
    onAddClub(trimmed);
    setNewClub('');
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Add & Search Toolbar */}
      <div
        className={`sw-panel ${
          isMobile
            ? 'p-3 space-y-2'
            : 'px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5'
        }`}
        style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
      >
        {canEdit && (
          <div className={`flex items-center gap-2 ${isMobile ? 'w-full' : 'flex-1 min-w-[240px]'}`}>
            <input
              type="text"
              value={newClub}
              onChange={(e) => setNewClub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAdd();
              }}
              placeholder={isMobile ? 'New constructor name...' : 'Register new FIA constructor...'}
              className={`sw-input flex-1 min-w-0 px-3 ${isMobile ? 'py-2' : 'py-1.5'} font-mono-tech text-xs uppercase`}
            />
            <button
              type="button"
              onClick={handleAdd}
              className={`sw-btn-primary inline-flex items-center gap-1.5 ${
                isMobile ? 'px-3 py-2' : 'px-3.5 py-1.5'
              } text-xs whitespace-nowrap shrink-0`}
            >
              <Plus className="w-3.5 h-3.5" />
              {isMobile ? 'Add' : 'Add Constructor'}
            </button>
          </div>
        )}

        <div className={isMobile ? 'flex items-center gap-2' : canEdit ? 'relative w-full sm:w-64' : 'relative flex-1 max-w-md'}>
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--sw-muted)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter constructors, drivers, HQs..."
              className={`sw-input w-full pl-8 pr-7 ${isMobile ? 'py-2' : 'py-1.5'} font-mono-tech text-xs`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-[var(--sw-surface-hover)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {isMobile && (
            <span
              className="font-mono-tech text-[11px] tabular-nums whitespace-nowrap shrink-0"
              style={{ color: 'var(--sw-muted)' }}
            >
              {filtered.length}/{clubsData.length}
            </span>
          )}
        </div>

        {!isMobile && (
          <span
            className="font-mono-tech text-[11px] tabular-nums whitespace-nowrap shrink-0"
            style={{ color: 'var(--sw-muted)' }}
          >
            {filtered.length}/{clubsData.length} constructors
          </span>
        )}
      </div>

      {/* Paddock Registry: Mobile Stacked Cards vs Desktop Table */}
      {isMobile ? (
        filtered.length === 0 ? (
          <div className="sw-panel p-8 text-center text-xs font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
            {clubsData.length === 0
              ? canEdit
                ? 'No constructors registered yet. Add your first constructor above or scan standings in Full Standings.'
                : 'No constructors have been registered in the archive yet.'
              : `No constructors match "${searchQuery}".`}
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map(({ club, index }) => {
              const roster = clubPlayers[club] || ['', '', '', '', ''];
              const filledPlayers = roster.filter((p) => p.trim() !== '');
              const meta = getClubMeta(club, clubMeta);
              const isEditingRoster = canEdit && expanded?.club === club && expanded.mode === 'roster';
              const isEditingIdentity = canEdit && expanded?.club === club && expanded.mode === 'identity';

              return (
                <div key={`${club}-${index}`} className="sw-panel p-3 space-y-2.5 font-mono-tech">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className="text-[11px] font-bold tabular-nums pt-1 shrink-0 w-5"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      {index + 1 < 10 ? `0${index + 1}` : index + 1}
                    </span>

                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => toggleDrawer(club, 'identity')}
                        title="Customize emblem, livery, or HQ"
                        className="p-0.5 rounded-[2px] hover:bg-white/10 transition-colors shrink-0"
                      >
                        <ClubCrest name={club} clubMeta={clubMeta} size={32} />
                      </button>
                    ) : (
                      <span className="p-0.5 shrink-0 inline-flex items-center justify-center">
                        <ClubCrest name={club} clubMeta={clubMeta} size={32} />
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      {canEdit ? (
                        <input
                          type="text"
                          defaultValue={club}
                          key={`mobile-name-${club}`}
                          onBlur={(e) => {
                            if (e.target.value.trim().toUpperCase() !== club) {
                              onRenameClub(index, e.target.value);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                          className="sw-cell-input w-full px-1.5 py-0.5 text-sm font-bold uppercase text-white"
                        />
                      ) : onInspectClub ? (
                        <button
                          type="button"
                          onClick={() => onInspectClub(club)}
                          className="text-sm font-bold uppercase text-white hover:underline text-left truncate max-w-full block"
                        >
                          {club}
                        </button>
                      ) : (
                        <span className="text-sm font-bold uppercase text-white truncate block">
                          {club}
                        </span>
                      )}

                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px]">
                        <span
                          className="w-2.5 h-2.5 rounded-[1px] inline-block shrink-0"
                          style={{ backgroundColor: meta.primaryColor }}
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-[1px] inline-block shrink-0"
                          style={{ backgroundColor: meta.secondaryColor }}
                        />
                        <span className="truncate" style={{ color: 'var(--sw-muted)' }}>
                          {meta.planet} · {getDistrictLabel(meta.sector)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Driver Lineup Row */}
                  <div className="pt-2 border-t border-white/10 text-xs">
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => toggleDrawer(club, 'roster')}
                        className="w-full text-left flex items-baseline gap-2 min-w-0"
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 shrink-0 tabular-nums">
                          Drivers {filledPlayers.length}/5
                        </span>
                        <span
                          className="text-[11px] truncate flex-1"
                          style={{ color: filledPlayers.length > 0 ? 'var(--sw-muted)' : 'rgba(255,255,255,0.4)' }}
                        >
                          {filledPlayers.length > 0 ? filledPlayers.join(', ') : '+ Tap to add drivers'}
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 shrink-0 tabular-nums">
                          Drivers {filledPlayers.length}/5
                        </span>
                        <span
                          className="text-[11px] flex-1 break-words"
                          style={{ color: filledPlayers.length > 0 ? 'var(--sw-muted)' : 'rgba(255,255,255,0.35)' }}
                        >
                          {filledPlayers.length > 0 ? filledPlayers.join(', ') : 'No driver lineup logged'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Owner Action Row */}
                  {canEdit && (
                    <div className="grid grid-cols-4 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => toggleDrawer(club, 'roster')}
                        className={`inline-flex items-center justify-center gap-1 py-2 text-[11px] ${
                          isEditingRoster ? 'sw-btn-primary' : 'sw-btn'
                        }`}
                      >
                        <Users className="w-3 h-3 shrink-0" />
                        <span>Drivers</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleDrawer(club, 'identity')}
                        className={`inline-flex items-center justify-center gap-1 py-2 text-[11px] ${
                          isEditingIdentity ? 'sw-btn-primary' : 'sw-btn'
                        }`}
                      >
                        <Palette className="w-3 h-3 shrink-0" />
                        <span>Livery</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenameTarget({ index, oldName: club })}
                        className="sw-btn inline-flex items-center justify-center gap-1 py-2 text-[11px]"
                      >
                        <Pencil className="w-3 h-3 shrink-0" />
                        <span>Rename</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ index, name: club })}
                        aria-label={`Delete ${club}`}
                        className="sw-btn inline-flex items-center justify-center gap-1 py-2 text-[11px]"
                        style={{ borderColor: 'var(--sw-danger)', color: 'var(--sw-danger)' }}
                      >
                        <Trash2 className="w-3 h-3 shrink-0" />
                        <span>Del</span>
                      </button>
                    </div>
                  )}

                  {/* Mobile Inline Driver Lineup Editor */}
                  {isEditingRoster && (
                    <div
                      className="p-2.5 rounded-[2px] border border-white/15 space-y-2"
                      style={{ backgroundColor: 'rgba(10, 12, 18, 0.62)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs uppercase text-white">
                          Driver Lineup (5 Slots)
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpanded(null)}
                          className="text-[11px] text-white/70 hover:text-white inline-flex items-center gap-1"
                        >
                          <X className="w-3 h-3" />
                          Close
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-1.5">
                        {[0, 1, 2, 3, 4].map((kIdx) => (
                          <input
                            key={kIdx}
                            type="text"
                            value={roster[kIdx] ?? ''}
                            onChange={(e) => onUpdateRoster(club, kIdx, e.target.value)}
                            placeholder={`DRIVER ${kIdx + 1}`}
                            className="sw-input w-full px-2.5 py-2 text-xs uppercase"
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Mobile Inline Emblem & Livery Customizer */}
                  {isEditingIdentity && (
                    <div
                      className="p-2.5 rounded-[2px] border border-white/15 space-y-3"
                      style={{ backgroundColor: 'rgba(10, 12, 18, 0.62)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs uppercase text-white">
                          Emblem, Livery &amp; HQ
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpanded(null)}
                          className="text-[11px] text-white/70 hover:text-white inline-flex items-center gap-1"
                        >
                          <X className="w-3 h-3" />
                          Close
                        </button>
                      </div>

                      <div className="p-2.5 rounded-[2px] border border-dashed border-white/25 bg-white/[0.03] space-y-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-[2px] border border-white/15 bg-black/25 flex items-center justify-center shrink-0">
                            <ClubCrest name={club} clubMeta={clubMeta} size={30} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold uppercase text-white">
                              Custom Image Emblem
                            </div>
                            <div className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                              {meta.customImage ? 'Custom emblem active' : 'PNG, SVG, WebP, or JPG'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="sw-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] cursor-pointer">
                            <Upload className="w-3 h-3" />
                            {meta.customImage ? 'Replace Image' : 'Upload Image'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                void handleUploadCustomEmblem(club, meta, file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {meta.customImage && (
                            <button
                              type="button"
                              onClick={() => {
                                const { customImage: _removed, ...rest } = meta;
                                onUpdateClubMeta(club, rest);
                              }}
                              className="sw-btn inline-flex items-center gap-1 px-2.5 py-2 text-[11px]"
                              style={{ borderColor: 'var(--sw-danger)', color: 'var(--sw-danger)' }}
                            >
                              <X className="w-3 h-3" />
                              Remove
                            </button>
                          )}
                        </div>
                      </div>

                      {uploadError && (
                        <div className="text-[11px] font-semibold" style={{ color: 'var(--sw-danger)' }}>
                          {uploadError}
                        </div>
                      )}

                      <div className="space-y-2">
                        <label className="block space-y-1">
                          <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                            Built-In Motorsport Emblem
                          </span>
                          <select
                            value={meta.emblem}
                            onChange={(e) =>
                              onUpdateClubMeta(club, {
                                ...meta,
                                emblem: e.target.value as ClubEmblemId,
                              })
                            }
                            className="sw-input w-full px-2.5 py-2 text-xs"
                          >
                            {CLUB_EMBLEM_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                            Factory HQ
                          </span>
                          <select
                            value={meta.planet}
                            onChange={(e) => {
                              const chosen = STAR_WARS_PLANETS.find((p) => p.planet === e.target.value);
                              onUpdateClubMeta(club, {
                                ...meta,
                                planet: e.target.value,
                                sector: chosen ? chosen.sector : meta.sector,
                              });
                            }}
                            className="sw-input w-full px-2.5 py-2 text-xs"
                          >
                            {STAR_WARS_PLANETS.map((p) => (
                              <option key={p.planet} value={p.planet}>
                                {p.planet} ({getDistrictLabel(p.sector)})
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sw-muted)' }}>
                            Racing Region
                          </span>
                          <select
                            value={meta.sector}
                            onChange={(e) =>
                              onUpdateClubMeta(club, {
                                ...meta,
                                sector: e.target.value as GalacticSector,
                              })
                            }
                            className="sw-input w-full px-2.5 py-2 text-xs"
                          >
                            {GALACTIC_SECTORS.map((sec) => (
                              <option key={sec} value={sec}>
                                {getDistrictLabel(sec)}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="space-y-2 pt-0.5">
                        <div className="flex items-center gap-4">
                          <label className="inline-flex items-center gap-1.5 text-[10px] uppercase">
                            <span style={{ color: 'var(--sw-muted)' }}>Primary</span>
                            <input
                              type="color"
                              value={meta.primaryColor}
                              onChange={(e) =>
                                onUpdateClubMeta(club, { ...meta, primaryColor: e.target.value })
                              }
                              className="w-8 h-7 rounded border border-[var(--sw-border)] bg-transparent cursor-pointer"
                            />
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[10px] uppercase">
                            <span style={{ color: 'var(--sw-muted)' }}>Secondary</span>
                            <input
                              type="color"
                              value={meta.secondaryColor}
                              onChange={(e) =>
                                onUpdateClubMeta(club, { ...meta, secondaryColor: e.target.value })
                              }
                              className="w-8 h-7 rounded border border-[var(--sw-border)] bg-transparent cursor-pointer"
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {CLUB_COLOR_PRESETS.map(([primary, secondary], pIdx) => (
                            <button
                              key={`${primary}-${secondary}-${pIdx}`}
                              type="button"
                              title={`${primary} / ${secondary}`}
                              onClick={() =>
                                onUpdateClubMeta(club, {
                                  ...meta,
                                  primaryColor: primary,
                                  secondaryColor: secondary,
                                })
                              }
                              className="w-7 h-6 rounded-[2px] border border-white/25 overflow-hidden flex"
                            >
                              <span className="flex-1 h-full" style={{ backgroundColor: primary }} />
                              <span className="flex-1 h-full" style={{ backgroundColor: secondary }} />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="sw-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className={`w-full border-collapse text-xs font-mono-tech ${canEdit ? 'min-w-[780px]' : 'min-w-[540px]'}`}>
            <thead>
              <tr
                className="border-b border-[var(--sw-border)] text-[10px]"
                style={{ backgroundColor: 'var(--sw-surface-elevated)', color: 'var(--sw-muted)' }}
              >
                <th className="py-2 px-3 text-left w-10">#</th>
                <th className="py-2 px-2 text-left">CONSTRUCTOR &amp; HQ</th>
                <th className={`py-2 px-3 text-left ${canEdit ? 'w-[240px]' : 'w-[300px]'}`}>DRIVER LINEUP</th>
                {canEdit && <th className="py-2 px-3 text-right w-[290px]">ACTIONS</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sw-dim)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 4 : 3} className="py-10 text-center text-xs" style={{ color: 'var(--sw-muted)' }}>
                    {clubsData.length === 0
                      ? canEdit
                        ? 'No constructors registered yet. Add your first constructor above or scan standings in Full Standings.'
                        : 'No constructors have been registered in the archive yet.'
                      : `No constructors match "${searchQuery}".`}
                  </td>
                </tr>
              ) : (
                filtered.map(({ club, index }) => {
                  const roster = clubPlayers[club] || ['', '', '', '', ''];
                  const filledPlayers = roster.filter((p) => p.trim() !== '');
                  const meta = getClubMeta(club, clubMeta);
                  const isEditingRoster = canEdit && expanded?.club === club && expanded.mode === 'roster';
                  const isEditingIdentity = canEdit && expanded?.club === club && expanded.mode === 'identity';

                  return (
                    <React.Fragment key={`${club}-${index}`}>
                      <tr className="hover:bg-[var(--sw-surface-hover)] transition-colors">
                        <td className="py-2 px-3 text-[11px] tabular-nums" style={{ color: 'var(--sw-muted)' }}>
                          {index + 1 < 10 ? `0${index + 1}` : index + 1}
                        </td>

                        <td className="py-2 px-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {canEdit ? (
                              <button
                                type="button"
                                onClick={() => toggleDrawer(club, 'identity')}
                                title="Customize emblem, livery, or HQ"
                                className="p-0.5 rounded-[2px] hover:bg-white/10 transition-colors shrink-0"
                              >
                                <ClubCrest name={club} clubMeta={clubMeta} size={30} />
                              </button>
                            ) : (
                              <span className="p-0.5 shrink-0 inline-flex items-center justify-center">
                                <ClubCrest name={club} clubMeta={clubMeta} size={30} />
                              </span>
                            )}

                            <div className="min-w-0 flex-1">
                              {canEdit ? (
                                <input
                                  type="text"
                                  defaultValue={club}
                                  key={`name-${club}`}
                                  onBlur={(e) => {
                                    if (e.target.value.trim().toUpperCase() !== club) {
                                      onRenameClub(index, e.target.value);
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      (e.target as HTMLInputElement).blur();
                                    }
                                  }}
                                  className="sw-cell-input w-full px-1.5 py-0.5 text-xs font-bold uppercase text-white"
                                />
                              ) : onInspectClub ? (
                                <button
                                  type="button"
                                  onClick={() => onInspectClub(club)}
                                  className="px-1.5 py-0.5 text-xs font-bold uppercase text-white hover:underline text-left truncate max-w-full block"
                                >
                                  {club}
                                </button>
                              ) : (
                                <span className="px-1.5 py-0.5 text-xs font-bold uppercase text-white truncate block">
                                  {club}
                                </span>
                              )}
                              <div className="flex items-center gap-1.5 px-1.5 mt-0.5 text-[10px]">
                                <span
                                  className="w-2 h-2 rounded-[1px] inline-block shrink-0"
                                  style={{ backgroundColor: meta.primaryColor }}
                                />
                                <span
                                  className="w-2 h-2 rounded-[1px] inline-block shrink-0"
                                  style={{ backgroundColor: meta.secondaryColor }}
                                />
                                <span className="truncate" style={{ color: 'var(--sw-muted)' }}>
                                  {meta.planet} · {getDistrictLabel(meta.sector)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-2 px-3">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => toggleDrawer(club, 'roster')}
                              className="w-full text-left group"
                              title="Click to edit 5-driver lineup"
                            >
                              {filledPlayers.length > 0 ? (
                                <div className="flex items-baseline gap-1.5 min-w-0">
                                  <span className="text-[10px] font-bold text-white/90 shrink-0 tabular-nums">
                                    {filledPlayers.length}/5
                                  </span>
                                  <span
                                    className="text-[11px] truncate group-hover:text-white transition-colors"
                                    style={{ color: 'var(--sw-muted)' }}
                                  >
                                    {filledPlayers.join(', ')}
                                  </span>
                                </div>
                              ) : (
                                <span
                                  className="text-[11px] group-hover:text-white transition-colors"
                                  style={{ color: 'rgba(255, 255, 255, 0.38)' }}
                                >
                                  + Add drivers (0/5)
                                </span>
                              )}
                            </button>
                          ) : filledPlayers.length > 0 ? (
                            <div className="flex items-baseline gap-1.5 min-w-0">
                              <span className="text-[10px] font-bold text-white/90 shrink-0 tabular-nums">
                                {filledPlayers.length}/5
                              </span>
                              <span
                                className="text-[11px] truncate"
                                style={{ color: 'var(--sw-muted)' }}
                                title={filledPlayers.join(', ')}
                              >
                                {filledPlayers.join(', ')}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px]" style={{ color: 'rgba(255, 255, 255, 0.35)' }}>
                              —
                            </span>
                          )}
                        </td>

                        {canEdit && (
                          <td className="py-2 px-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleDrawer(club, 'roster')}
                                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] whitespace-nowrap shrink-0 ${
                                  isEditingRoster ? 'sw-btn-primary' : 'sw-btn'
                                }`}
                              >
                                <Users className="w-3 h-3" />
                                Drivers
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleDrawer(club, 'identity')}
                                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] whitespace-nowrap shrink-0 ${
                                  isEditingIdentity ? 'sw-btn-primary' : 'sw-btn'
                                }`}
                              >
                                <Palette className="w-3 h-3" />
                                Livery
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenameTarget({ index, oldName: club })}
                                className="sw-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] whitespace-nowrap shrink-0"
                              >
                                <Pencil className="w-3 h-3" />
                                Rename
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ index, name: club })}
                                aria-label={`Delete ${club}`}
                                className="sw-btn inline-flex items-center px-2 py-1 text-[11px] whitespace-nowrap shrink-0"
                                style={{ borderColor: 'var(--sw-danger)', color: 'var(--sw-danger)' }}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>

                      {/* Collapsible Driver Lineup Drawer */}
                      {isEditingRoster && (
                        <tr style={{ backgroundColor: 'rgba(10, 12, 18, 0.56)' }}>
                          <td colSpan={4} className="px-4 py-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                              <span className="font-display text-xs tracking-wider uppercase text-white">
                                {club} · Driver Lineup (5 Slots)
                              </span>
                              <button
                                type="button"
                                onClick={() => setExpanded(null)}
                                className="text-[11px] text-white/70 hover:text-white inline-flex items-center gap-1"
                              >
                                <X className="w-3 h-3" />
                                Close
                              </button>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                              {[0, 1, 2, 3, 4].map((kIdx) => (
                                <input
                                  key={kIdx}
                                  type="text"
                                  value={roster[kIdx] ?? ''}
                                  onChange={(e) => onUpdateRoster(club, kIdx, e.target.value)}
                                  placeholder={`DRIVER ${kIdx + 1}`}
                                  className="sw-input w-full px-2.5 py-1.5 text-[11px] text-center uppercase"
                                />
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}

                      {/* Collapsible Emblem & Livery Customizer Drawer */}
                      {isEditingIdentity && (
                        <tr style={{ backgroundColor: 'rgba(10, 12, 18, 0.56)' }}>
                          <td colSpan={4} className="px-4 py-3 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-display text-xs tracking-wider uppercase text-white">
                                {club} · Emblem, Livery &amp; HQ
                              </span>
                              <button
                                type="button"
                                onClick={() => setExpanded(null)}
                                className="text-[11px] text-white/70 hover:text-white inline-flex items-center gap-1"
                              >
                                <X className="w-3 h-3" />
                                Close
                              </button>
                            </div>

                            {/* Custom Image Emblem Uploader */}
                            <div
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault();
                                const file = e.dataTransfer.files?.[0];
                                void handleUploadCustomEmblem(club, meta, file);
                              }}
                              className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-[2px] border border-dashed border-white/25 bg-white/[0.03]"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-11 h-11 rounded-[2px] border border-white/15 bg-black/25 flex items-center justify-center shrink-0">
                                  <ClubCrest name={club} clubMeta={clubMeta} size={34} />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-[11px] font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                                    <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                                    Custom Image Emblem
                                  </div>
                                  <div className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                                    {meta.customImage
                                      ? 'Custom emblem active · Auto-trimmed lossless up to 512px'
                                      : 'Upload or drop PNG, SVG, WebP, or JPG · Auto-trimmed lossless up to 512px'}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <label className="sw-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] cursor-pointer whitespace-nowrap">
                                  <Upload className="w-3 h-3" />
                                  {meta.customImage ? 'Replace Image' : 'Upload Image'}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      void handleUploadCustomEmblem(club, meta, file);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                {meta.customImage && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const { customImage: _removed, ...rest } = meta;
                                      onUpdateClubMeta(club, rest);
                                    }}
                                    className="sw-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] whitespace-nowrap"
                                    style={{ borderColor: 'var(--sw-danger)', color: 'var(--sw-danger)' }}
                                  >
                                    <X className="w-3 h-3" />
                                    Remove
                                  </button>
                                )}
                              </div>
                            </div>

                            {uploadError && (
                              <div className="text-[11px] font-semibold" style={{ color: 'var(--sw-danger)' }}>
                                {uploadError}
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <label className="block space-y-1">
                                <span
                                  className="text-[10px] uppercase tracking-wider"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  Built-In Motorsport Emblem
                                </span>
                                <select
                                  value={meta.emblem}
                                  onChange={(e) =>
                                    onUpdateClubMeta(club, {
                                      ...meta,
                                      emblem: e.target.value as ClubEmblemId,
                                    })
                                  }
                                  className="sw-input w-full px-2.5 py-1.5 text-xs"
                                >
                                  {CLUB_EMBLEM_OPTIONS.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="block space-y-1">
                                <span
                                  className="text-[10px] uppercase tracking-wider"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  Factory HQ
                                </span>
                                <select
                                  value={meta.planet}
                                  onChange={(e) => {
                                    const chosen = STAR_WARS_PLANETS.find(
                                      (p) => p.planet === e.target.value
                                    );
                                    onUpdateClubMeta(club, {
                                      ...meta,
                                      planet: e.target.value,
                                      sector: chosen ? chosen.sector : meta.sector,
                                    });
                                  }}
                                  className="sw-input w-full px-2.5 py-1.5 text-xs"
                                >
                                  {STAR_WARS_PLANETS.map((p) => (
                                    <option key={p.planet} value={p.planet}>
                                      {p.planet} ({getDistrictLabel(p.sector)})
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="block space-y-1">
                                <span
                                  className="text-[10px] uppercase tracking-wider"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  Racing Region
                                </span>
                                <select
                                  value={meta.sector}
                                  onChange={(e) =>
                                    onUpdateClubMeta(club, {
                                      ...meta,
                                      sector: e.target.value as GalacticSector,
                                    })
                                  }
                                  className="sw-input w-full px-2.5 py-1.5 text-xs"
                                >
                                  {GALACTIC_SECTORS.map((sec) => (
                                    <option key={sec} value={sec}>
                                      {getDistrictLabel(sec)}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                              <div className="flex items-center gap-3">
                                <label className="inline-flex items-center gap-1.5 text-[10px] uppercase">
                                  <span style={{ color: 'var(--sw-muted)' }}>Primary</span>
                                  <input
                                    type="color"
                                    value={meta.primaryColor}
                                    onChange={(e) =>
                                      onUpdateClubMeta(club, {
                                        ...meta,
                                        primaryColor: e.target.value,
                                      })
                                    }
                                    className="w-7 h-6 rounded border border-[var(--sw-border)] bg-transparent cursor-pointer"
                                  />
                                </label>
                                <label className="inline-flex items-center gap-1.5 text-[10px] uppercase">
                                  <span style={{ color: 'var(--sw-muted)' }}>Secondary</span>
                                  <input
                                    type="color"
                                    value={meta.secondaryColor}
                                    onChange={(e) =>
                                      onUpdateClubMeta(club, {
                                        ...meta,
                                        secondaryColor: e.target.value,
                                      })
                                    }
                                    className="w-7 h-6 rounded border border-[var(--sw-border)] bg-transparent cursor-pointer"
                                  />
                                </label>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {CLUB_COLOR_PRESETS.map(([primary, secondary], pIdx) => (
                                  <button
                                    key={`${primary}-${secondary}-${pIdx}`}
                                    type="button"
                                    title={`${primary} / ${secondary}`}
                                    onClick={() =>
                                      onUpdateClubMeta(club, {
                                        ...meta,
                                        primaryColor: primary,
                                        secondaryColor: secondary,
                                      })
                                    }
                                    className="w-6 h-5 rounded-[2px] border border-white/25 overflow-hidden flex hover:scale-110 transition-transform"
                                  >
                                    <span
                                      className="flex-1 h-full"
                                      style={{ backgroundColor: primary }}
                                    />
                                    <span
                                      className="flex-1 h-full"
                                      style={{ backgroundColor: secondary }}
                                    />
                                  </button>
                                ))}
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
      </div>
      )}

      {canEdit && (
        <>
          <ConfirmModal
            open={Boolean(renameTarget)}
            title="Rename Constructor (Cascade Update)"
            description={`Renaming "${renameTarget?.oldName ?? ''}" updates every historical record across all 100 seasons, full championship standings, trophy finals, livery metadata, and driver lineups.`}
            confirmLabel="Save Name"
            promptMode
            initialValue={renameTarget?.oldName ?? ''}
            inputPlaceholder="Enter new constructor name..."
            onConfirm={(val) => {
              if (renameTarget && val !== undefined) {
                onRenameClub(renameTarget.index, val);
              }
              setRenameTarget(null);
            }}
            onCancel={() => setRenameTarget(null)}
          />

          <ConfirmModal
            open={Boolean(deleteTarget)}
            title="Delete Constructor From Paddock"
            description={`Remove "${deleteTarget?.name ?? ''}" and its saved driver lineup from the Paddock Registry? Historical season entries will remain intact.`}
            confirmLabel="Delete Constructor"
            destructive
            onConfirm={() => {
              if (deleteTarget) {
                onRemoveClub(deleteTarget.index);
              }
              setDeleteTarget(null);
            }}
            onCancel={() => setDeleteTarget(null)}
          />
        </>
      )}
    </div>
  );
};
