import React, { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  ChevronDown,
  Crown,
  Database,
  DollarSign,
  Download,
  FileSpreadsheet,
  Flame,
  HardDrive,
  History,
  LogIn,
  LogOut,
  Medal,
  Monitor,
  ScanLine,
  SlidersHorizontal,
  Smartphone,
  Swords,
  TableProperties,
  Target,
  Trash2,
  TrendingDown,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CategoryId, DisplayPrefs, LayoutMode, StarWarsTheme, TabId } from '../types';

export interface NavGroup {
  category: CategoryId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: {
    tab: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    category: 'league',
    label: 'Championships',
    icon: Crown,
    items: [
      { tab: 'premier', label: 'F1 Championship', icon: Crown },
      { tab: 'relegation', label: 'F1 Drop Zone', icon: TrendingDown },
      { tab: 'championship', label: 'F2 Championship', icon: Medal },
      { tab: 'fulltables', label: 'Full Standings / OCR', icon: ScanLine },
    ],
  },
  {
    category: 'cups',
    label: 'Trophies',
    icon: Trophy,
    items: [
      { tab: 'ucl', label: 'WDC Trophy', icon: Trophy },
      { tab: 'cup', label: '24h of Le Mans', icon: Award },
    ],
  },
  {
    category: 'stats',
    label: 'Telemetry',
    icon: BarChart3,
    items: [
      { tab: 'summary', label: 'Season Review', icon: FileSpreadsheet },
      { tab: 'misc', label: 'All-Time Records', icon: Database },
      { tab: 'coefficient', label: 'Valuation', icon: DollarSign },
      { tab: 'history', label: 'Constructor Dossier', icon: History },
      { tab: 'cabinet', label: 'Trophy Room', icon: Trophy },
      { tab: 'alltime', label: 'All-Time & Graphs', icon: TableProperties },
      { tab: 'h2h', label: 'Head-to-Head', icon: Swords },
      { tab: 'dynasties', label: 'Dynasties & Eras', icon: Flame },
      { tab: 'predictions', label: 'Season Odds', icon: Target },
    ],
  },
  {
    category: 'clubs',
    label: 'Paddock',
    icon: Users,
    items: [{ tab: 'clubs', label: 'Constructors', icon: Users }],
  },
];

interface SidebarProps {
  activeCategory: CategoryId;
  activeTab: TabId;
  displayPrefs: DisplayPrefs;
  isMobileUI: boolean;
  isNarrowViewport: boolean;
  saveLabel: 'ready' | 'saved' | 'saving' | 'cloud_saved' | 'cloud_error';
  showClearButton: boolean;
  canEdit?: boolean;
  isAdmin?: boolean;
  cloudConfigured?: boolean;
  authEmail?: string | null;
  authBusy?: boolean;
  onSignInOwner?: () => void;
  onSignOutOwner?: () => void;
  onSelectTab: (category: CategoryId, tab: TabId) => void;
  onChangeTheme: (theme: StarWarsTheme) => void;
  onChangeLayoutMode: (mode: LayoutMode) => void;
  onToggleSound: () => void;
  onToggleCompactTables: () => void;
  onOpenDataSync: () => void;
  onOpenClearModal: () => void;
}

const MOOD_OPTIONS: { id: StarWarsTheme; label: string; dot: string }[] = [
  { id: 'republic', label: 'Carbon Scarlet', dot: '#e10600' },
  { id: 'holonet', label: 'Night Circuit', dot: '#22d3ee' },
  { id: 'empire', label: 'Silverstone Slate', dot: '#10b981' },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeCategory,
  activeTab,
  displayPrefs,
  isMobileUI,
  isNarrowViewport,
  saveLabel,
  showClearButton,
  canEdit = false,
  isAdmin = false,
  cloudConfigured = false,
  authEmail = null,
  authBusy = false,
  onSignInOwner,
  onSignOutOwner,
  onSelectTab,
  onChangeTheme,
  onChangeLayoutMode,
  onToggleSound,
  onToggleCompactTables,
  onOpenDataSync,
  onOpenClearModal,
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);

  const effectiveActiveTab: TabId = activeTab === 'race' ? 'alltime' : activeTab;

  const currentGroup =
    NAV_GROUPS.find((g) => g.category === activeCategory) ||
    NAV_GROUPS.find((g) => g.items.some((i) => i.tab === effectiveActiveTab)) ||
    NAV_GROUPS[0];

  const activeSubItem =
    currentGroup.items.find((i) => i.tab === effectiveActiveTab) || currentGroup.items[0];

  useEffect(() => {
    setViewMenuOpen(false);
  }, [activeCategory, activeTab, isMobileUI]);

  useEffect(() => {
    if (!sheetOpen && !viewMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSheetOpen(false);
        setViewMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen, viewMenuOpen]);

  const handleCategoryClick = (group: NavGroup) => {
    const alreadyInGroup = group.items.some((i) => i.tab === activeTab);
    if (alreadyInGroup) {
      if (isMobileUI && group.items.length > 1) {
        setViewMenuOpen((v) => !v);
      }
      return;
    }
    onSelectTab(group.category, group.items[0].tab);
  };

  // ==================== MOBILE NAVIGATION SHELL ====================
  if (isMobileUI) {
    const ActiveIcon = activeSubItem.icon;
    const activeSubLabel =
      !canEdit && activeSubItem.tab === 'fulltables' ? 'Full Standings' : activeSubItem.label;
    const shellWidthClass = isNarrowViewport ? 'w-full' : 'max-w-[480px] mx-auto';

    return (
      <>
        {/* 1. Compact Sticky Mobile Top Bar (~50px — respects 15% sticky cap) */}
        <header
          className="sticky top-0 z-30 w-full border-b border-[var(--sw-border)] backdrop-blur-md"
          style={{ background: 'var(--sw-header-bg)' }}
        >
          <div className={`${shellWidthClass} px-3 h-[50px] flex items-center justify-between gap-2`}>
            <button
              type="button"
              onClick={() => onSelectTab('league', 'premier')}
              className="text-left min-w-0 flex items-center min-h-[44px]"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span aria-hidden="true" className="w-[3px] h-5 shrink-0" style={{ backgroundColor: 'var(--sw-primary)' }} />
                <span className="font-display text-lg tracking-[0.06em] leading-none text-white uppercase truncate">
                  FIA MOTORSPORT ARCHIVES
                </span>
              </span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {canEdit && saveLabel !== 'ready' && (
                <span
                  className="font-mono-tech text-[10px] font-semibold mr-0.5"
                  style={{
                    color:
                      saveLabel === 'cloud_error'
                        ? 'var(--sw-danger)'
                        : saveLabel === 'saving'
                        ? 'var(--sw-muted)'
                        : 'var(--sw-promo)',
                  }}
                >
                  {saveLabel === 'saving'
                    ? 'Syncing'
                    : saveLabel === 'cloud_error'
                    ? 'Error'
                    : 'Saved'}
                </span>
              )}

              {/* Quick Switch to Desktop Layout */}
              <button
                type="button"
                onClick={() => onChangeLayoutMode('desktop')}
                aria-label="Switch to Desktop layout"
                title="Switch to Desktop layout"
                className="min-h-[40px] px-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold rounded-[2px] border border-white/20 bg-white/[0.06] text-white/90 hover:bg-white hover:text-[var(--sw-on-primary)] transition-colors whitespace-nowrap"
              >
                <Monitor className="w-3.5 h-3.5 shrink-0" />
                <span>Desktop</span>
              </button>

              {/* Display & Account Preferences Sheet Trigger */}
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                aria-label="Open display and account menu"
                title="Display & Account Options"
                className="sw-circle-btn min-w-[40px] min-h-[40px] w-10 h-10 shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* 2. Non-Sticky Contextual View Picker (stays out of sticky height cap) */}
        {currentGroup.items.length > 1 && (
          <div
            className="relative z-20 w-full border-b border-white/10"
            style={{ background: 'var(--sw-subbar-bg)' }}
          >
            <div className={`${shellWidthClass} px-3 py-2`}>
              {currentGroup.items.length === 2 ? (
                /* 2-Item Category (Cups): Crisp 2-column segmented switcher */
                <div className="grid grid-cols-2 gap-1 bg-white/[0.07] p-1 rounded-[2px] border border-white/15">
                  {currentGroup.items.map((item) => {
                    const Icon = item.icon;
                    const active = effectiveActiveTab === item.tab;
                    return (
                      <button
                        key={item.tab}
                        type="button"
                        onClick={() => onSelectTab(currentGroup.category, item.tab)}
                        className={`min-h-[40px] px-2 py-1.5 rounded-[2px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-white text-[var(--sw-on-primary)] font-bold'
                            : 'text-white/80 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                /* Multi-View Category (Leagues / Analytics): Clean single-tap view picker */
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setViewMenuOpen((v) => !v)}
                    aria-expanded={viewMenuOpen}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[2px] border border-white/20 bg-white/[0.08] flex items-center justify-between gap-2 text-left transition-colors hover:border-white/40"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ActiveIcon className="w-4 h-4 shrink-0 text-white" />
                      <div className="min-w-0">
                        <span
                          className="block font-mono-tech text-[10px] uppercase leading-tight"
                          style={{ color: 'var(--sw-muted)' }}
                        >
                          {currentGroup.label} View
                        </span>
                        <span className="block text-sm font-bold text-white truncate leading-tight">
                          {activeSubLabel}
                        </span>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-white/75 transition-transform duration-150 ${
                        viewMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {viewMenuOpen && (
                    <div
                      className="mt-1.5 rounded-[2px] border border-[var(--sw-border-strong)] overflow-hidden shadow-2xl divide-y divide-white/10"
                      style={{ backgroundColor: 'var(--sw-surface-solid)' }}
                    >
                      {currentGroup.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = effectiveActiveTab === item.tab;
                        const label =
                          !canEdit && item.tab === 'fulltables' ? 'Full Tables' : item.label;
                        return (
                          <button
                            key={item.tab}
                            type="button"
                            onClick={() => {
                              onSelectTab(currentGroup.category, item.tab);
                              setViewMenuOpen(false);
                            }}
                            className={`w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold transition-colors ${
                              isActive
                                ? 'bg-white text-[var(--sw-on-primary)] font-bold'
                                : 'text-white/85 hover:bg-white/10'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 shrink-0" />
                              <span className="truncate">{label}</span>
                            </span>
                            {isActive && (
                              <span className="font-mono-tech text-[10px] uppercase shrink-0">
                                Active
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. Fixed Thumb-Zone 4-Tab Bottom Navigation Bar */}
        <nav
          aria-label="Primary Mobile Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--sw-border-strong)] backdrop-blur-md pb-safe"
          style={{ background: 'var(--sw-header-bg)' }}
        >
          <div className={`${shellWidthClass} grid grid-cols-4 h-[58px]`}>
            {NAV_GROUPS.map((group) => {
              const Icon = group.icon;
              const isActive = currentGroup.category === group.category;
              return (
                <button
                  key={group.category}
                  type="button"
                  onClick={() => handleCategoryClick(group)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                    isActive ? 'text-white' : 'text-white/55 hover:text-white/85'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-3 right-3 h-[2px]"
                      style={{ backgroundColor: 'var(--sw-primary)' }}
                    />
                  )}
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="font-display text-[11px] uppercase tracking-[0.06em] leading-none">
                    {group.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* 4. Slide-Up Display, Layout & Account Bottom Sheet */}
        {sheetOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
            onClick={() => setSheetOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Display and Account Options"
              onClick={(e) => e.stopPropagation()}
              className="vc-sheet-enter w-full max-w-[480px] rounded-t-[16px] border-t border-x border-[var(--sw-border-strong)] p-4 pb-6 space-y-4 max-h-[85vh] overflow-y-auto"
              style={{ backgroundColor: 'var(--sw-surface-solid)' }}
            >
              {/* Drag Handle & Header */}
              <div className="space-y-2">
                <div className="w-10 h-1 bg-white/30 rounded-full mx-auto" aria-hidden="true" />
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg uppercase tracking-wider text-white">
                    Display &amp; Menu
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSheetOpen(false)}
                    aria-label="Close menu"
                    className="sw-circle-btn w-10 h-10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Layout Mode Override */}
              <div className="space-y-1.5">
                <div
                  className="font-mono-tech text-[11px] uppercase"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  Layout Mode
                </div>
                <div className="grid grid-cols-3 gap-1.5 bg-black/25 p-1 rounded-[2px] border border-white/15">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'mobile', label: 'Mobile' },
                      { id: 'desktop', label: 'Desktop' },
                    ] as const
                  ).map((opt) => {
                    const active = displayPrefs.layoutMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChangeLayoutMode(opt.id);
                          if (opt.id === 'desktop') setSheetOpen(false);
                        }}
                        className={`min-h-[42px] text-xs font-semibold rounded-[2px] transition-colors ${
                          active
                            ? 'bg-white text-[var(--sw-on-primary)] font-bold'
                            : 'text-white/80 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Theme Backdrop */}
              <div className="space-y-1.5">
                <div
                  className="font-mono-tech text-[11px] uppercase"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  Backdrop Theme
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {MOOD_OPTIONS.map((m) => {
                    const active = displayPrefs.theme === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChangeTheme(m.id)}
                        aria-pressed={active}
                        className={`min-h-[44px] px-2 py-2 rounded-[2px] border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-white text-[var(--sw-on-primary)] border-white font-bold'
                            : 'border-white/20 bg-white/[0.05] text-white/85'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-[1px] shrink-0 border border-black/30"
                          style={{ backgroundColor: m.dot }}
                        />
                        <span className="truncate">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sound & Compact Toggles */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleSound}
                  aria-pressed={displayPrefs.soundEnabled}
                  className={`min-h-[44px] px-3 py-2 rounded-[2px] border flex items-center justify-center gap-2 text-xs font-semibold transition-colors ${
                    displayPrefs.soundEnabled
                      ? 'bg-white text-[var(--sw-on-primary)] border-white font-bold'
                      : 'border-white/20 bg-white/[0.05] text-white/85'
                  }`}
                >
                  {displayPrefs.soundEnabled ? (
                    <Volume2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <VolumeX className="w-4 h-4 shrink-0 opacity-70" />
                  )}
                  <span>Audio {displayPrefs.soundEnabled ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleCompactTables}
                  aria-pressed={displayPrefs.compactTables}
                  className={`min-h-[44px] px-3 py-2 rounded-[2px] border flex items-center justify-center gap-2 text-xs font-semibold transition-colors ${
                    displayPrefs.compactTables
                      ? 'bg-white text-[var(--sw-on-primary)] border-white font-bold'
                      : 'border-white/20 bg-white/[0.05] text-white/85'
                  }`}
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>Compact {displayPrefs.compactTables ? 'On' : 'Off'}</span>
                </button>
              </div>

              {/* Account Sign-In / Sign-Out */}
              {cloudConfigured && typeof window !== 'undefined' && window.location.protocol !== 'file:' && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  {authEmail ? (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => {
                        setSheetOpen(false);
                        onSignOutOwner?.();
                      }}
                      className="w-full min-h-[44px] px-3 py-2 sw-btn flex items-center justify-between gap-2 text-xs disabled:opacity-55"
                    >
                      <span className="truncate">
                        {isAdmin ? 'Owner Signed In' : 'Viewer Signed In'}
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0 font-bold">
                        <LogOut className="w-3.5 h-3.5" />
                        Sign Out
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => {
                        setSheetOpen(false);
                        onSignInOwner?.();
                      }}
                      className="w-full min-h-[44px] px-3 py-2 sw-btn flex items-center justify-center gap-2 text-xs disabled:opacity-55"
                    >
                      <LogIn className="w-4 h-4 shrink-0" />
                      <span>Owner Cloud Login</span>
                    </button>
                  )}
                </div>
              )}

              {/* Owner-Only Archive Maintenance Actions */}
              {canEdit && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div
                    className="font-mono-tech text-[11px] uppercase"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    Owner Archive Controls
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSheetOpen(false);
                        onOpenDataSync();
                      }}
                      className="min-h-[44px] sw-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs"
                    >
                      <HardDrive className="w-4 h-4 shrink-0" />
                      <span>Cloud / Backup</span>
                    </button>

                    {typeof window !== 'undefined' && window.location.protocol !== 'file:' ? (
                      <a
                        href="/galactic-league-archives.html"
                        download="fia-motorsport-archives.html"
                        onClick={() => setSheetOpen(false)}
                        className="min-h-[44px] sw-btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Offline .HTML</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSheetOpen(false);
                          onOpenDataSync();
                        }}
                        className="min-h-[44px] sw-btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Restore</span>
                      </button>
                    )}
                  </div>

                  {showClearButton && (
                    <button
                      type="button"
                      onClick={() => {
                        setSheetOpen(false);
                        onOpenClearModal();
                      }}
                      className="w-full min-h-[44px] sw-btn-danger inline-flex items-center justify-center gap-2 px-3 py-2 text-xs"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>Clear All Data</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </>
    );
  }

  // ==================== DESKTOP NAVIGATION SHELL ====================
  return (
    <header
      className="sticky top-0 z-30 w-full border-b border-[var(--sw-border)] backdrop-blur-md"
      style={{ background: 'var(--sw-header-bg)' }}
    >
      <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-3.5 pb-2.5 space-y-2.5">
        {/* Line 1: Clean Left-Aligned Condensed Title + Right Utilities */}
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectTab('league', 'premier')}
            className="text-left group flex items-center gap-2.5 shrink-0"
          >
            <span aria-hidden="true" className="w-[4px] h-6 shrink-0" style={{ backgroundColor: 'var(--sw-primary)' }} />
            <span className="font-display text-2xl sm:text-[26px] tracking-[0.06em] leading-none text-white uppercase whitespace-nowrap">
              FIA MOTORSPORT ARCHIVES
            </span>
          </button>

          {/* Right Quiet Menu Utilities */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Theme Swatch Selector */}
            <div
              className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 border border-white/15 bg-black/15 rounded-[2px]"
              role="group"
              aria-label="Menu backdrop theme"
            >
              {MOOD_OPTIONS.map((m) => {
                const active = displayPrefs.theme === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeTheme(m.id)}
                    aria-pressed={active}
                    aria-label={`Switch theme to ${m.label}`}
                    title={`Theme: ${m.label}`}
                    className={`w-4 h-4 rounded-[1px] flex items-center justify-center transition-opacity duration-150 ${
                      active
                        ? 'ring-1 ring-white ring-offset-1 ring-offset-black/40 opacity-100'
                        : 'opacity-50 hover:opacity-100'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-[1px] block"
                      style={{ backgroundColor: m.dot }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Manual Mobile UI Switch */}
            <button
              type="button"
              onClick={() => onChangeLayoutMode(isNarrowViewport ? 'auto' : 'mobile')}
              title="Switch to Mobile card layout (zero side-scrolling)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-[2px] border border-white/22 bg-white/[0.07] text-white hover:bg-white hover:text-[var(--sw-on-primary)] hover:border-white transition-colors whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Mobile UI</span>
            </button>

            {/* Compact Screenshot Tables Toggle */}
            <button
              type="button"
              onClick={onToggleCompactTables}
              aria-pressed={displayPrefs.compactTables}
              title={
                displayPrefs.compactTables
                  ? 'Compact tables active — click for full desktop tables'
                  : 'Compress tables for crisp vertical screenshots'
              }
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-[2px] border transition-colors whitespace-nowrap shrink-0 ${
                displayPrefs.compactTables
                  ? 'bg-white text-[var(--sw-on-primary)] border-white'
                  : 'border-white/22 bg-white/[0.07] text-white hover:bg-white hover:text-[var(--sw-on-primary)] hover:border-white'
              }`}
            >
              <span>Compact</span>
            </button>

            {/* Audio Toggle */}
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={displayPrefs.soundEnabled}
              title={displayPrefs.soundEnabled ? 'Mute Audio' : 'Enable Audio'}
              className="sw-circle-btn w-8 h-8 shrink-0"
            >
              {displayPrefs.soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 opacity-60" />
              )}
            </button>

            {/* Backup & Cloud Sync (Owner / Offline File Only) */}
            {canEdit && (
              <button
                type="button"
                onClick={onOpenDataSync}
                className="sw-btn hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
              >
                <HardDrive className="w-3.5 h-3.5 shrink-0" />
                Cloud / Backup
              </button>
            )}

            {/* Owner Sign-In / Sign-Out (shown when Supabase cloud is configured) */}
            {cloudConfigured &&
              typeof window !== 'undefined' &&
              window.location.protocol !== 'file:' &&
              (authEmail ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignOutOwner}
                  title={
                    isAdmin
                      ? 'Owner signed in (Cloud Edit Enabled) — click to sign out'
                      : 'Signed in (Read-Only) — click to sign out'
                  }
                  className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-55"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: isAdmin ? 'var(--sw-promo)' : 'var(--sw-muted)' }}
                    aria-hidden="true"
                  />
                  <span className="hidden md:inline">{isAdmin ? 'Owner' : 'Viewer'}</span>
                  <LogOut className="w-3.5 h-3.5 shrink-0 opacity-75" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignInOwner}
                  title="Sign in as archive owner to save edits live to Supabase"
                  className="sw-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-55"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">Owner Login</span>
                </button>
              ))}

            {/* Standalone Offline .HTML Download / Restore (Owner / Offline File Only) */}
            {canEdit &&
              (typeof window !== 'undefined' && window.location.protocol !== 'file:' ? (
                <a
                  href="/galactic-league-archives.html"
                  download="fia-motorsport-archives.html"
                  className="sw-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Offline</span> .HTML
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onOpenDataSync}
                  className="sw-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  Restore
                </button>
              ))}
          </div>
        </div>

        {/* Line 2: Always-On GTA 6 Horizontal Category Tab Strip */}
        <div className="flex items-center justify-between gap-4">
          <nav
            className="inline-flex items-center bg-white/[0.08] p-[2px] rounded-[2px] divide-x divide-white/10 overflow-x-auto no-scrollbar max-w-full"
            aria-label="Primary Categories"
          >
            {NAV_GROUPS.map((group) => {
              const isActive = currentGroup.category === group.category;
              return (
                <button
                  key={group.category}
                  type="button"
                  onClick={() => handleCategoryClick(group)}
                  className={`vc-pause-tab ${
                    isActive ? 'vc-pause-tab-active' : 'vc-pause-tab-idle'
                  }`}
                >
                  {group.label}
                </button>
              );
            })}
          </nav>

          {canEdit && (
            <div className="flex items-center gap-3 shrink-0 text-xs">
              {saveLabel === 'saving' && (
                <span
                  className="font-mono-tech font-semibold hidden sm:inline"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  Syncing…
                </span>
              )}
              {saveLabel === 'cloud_saved' && (
                <span
                  className="font-mono-tech font-semibold hidden sm:inline"
                  style={{ color: 'var(--sw-promo)' }}
                >
                  Cloud Saved
                </span>
              )}
              {saveLabel === 'saved' && (
                <span
                  className="font-mono-tech font-semibold hidden sm:inline"
                  style={{ color: 'var(--sw-promo)' }}
                >
                  Saved
                </span>
              )}
              {saveLabel === 'cloud_error' && (
                <span
                  className="font-mono-tech font-semibold hidden sm:inline"
                  style={{ color: 'var(--sw-danger)' }}
                >
                  Sync Error
                </span>
              )}
              {showClearButton && (
                <button
                  type="button"
                  onClick={onOpenClearModal}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold border border-white/15 rounded-[2px] text-white/75 hover:bg-white hover:text-[var(--sw-on-primary)] hover:border-white transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3 shrink-0" />
                  <span className="hidden sm:inline">Clear All Data</span>
                  <span className="sm:hidden">Clear</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Line 3: Contextual Sub-View Strip */}
      <div
        className="w-full border-t border-white/10"
        style={{ background: 'var(--sw-subbar-bg)' }}
      >
        <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex items-center justify-between gap-3">
          <nav
            className="flex items-center gap-1 overflow-x-auto no-scrollbar"
            aria-label={`${currentGroup.label} Views`}
          >
            {currentGroup.items.map((item) => {
              const Icon = item.icon;
              const isActive = effectiveActiveTab === item.tab;
              const label =
                !canEdit && item.tab === 'fulltables' ? 'Full Standings' : item.label;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => onSelectTab(currentGroup.category, item.tab)}
                  className={`vc-subtab ${
                    isActive ? 'vc-subtab-active' : 'vc-subtab-idle'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
};
