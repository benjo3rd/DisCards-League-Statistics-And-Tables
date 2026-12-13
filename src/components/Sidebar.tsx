import React, { useEffect, useRef, useState } from 'react';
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
  MessageSquareText,
  Monitor,
  ScanLine,
  Search,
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
import { F1SpeedMark } from './StarWarsHud';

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
      { tab: 'statmuse', label: 'StatMuse', icon: Search },
    ],
  },
  {
    category: 'clubs',
    label: 'Paddock',
    icon: Users,
    items: [
      { tab: 'clubs', label: 'Constructors', icon: Users },
      { tab: 'tweets', label: 'Tweet Studio', icon: MessageSquareText },
    ],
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
  { id: 'republic', label: 'F1 Broadcast Red', dot: '#e10600' },
  { id: 'holonet', label: 'Night Race', dot: '#06b6d4' },
  { id: 'empire', label: 'Silverstone', dot: '#059669' },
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
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsRef = useRef<HTMLDivElement | null>(null);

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
    if (!sheetOpen && !viewMenuOpen && !prefsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSheetOpen(false);
        setViewMenuOpen(false);
        setPrefsOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (prefsOpen && prefsRef.current && !prefsRef.current.contains(e.target as Node)) {
        setPrefsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, [sheetOpen, viewMenuOpen, prefsOpen]);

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

  // ==================== MOBILE F1 NAVIGATION SHELL ====================
  if (isMobileUI) {
    const ActiveIcon = activeSubItem.icon;
    const activeSubLabel =
      !canEdit && activeSubItem.tab === 'fulltables' ? 'Full Standings' : activeSubItem.label;
    const shellWidthClass = isNarrowViewport ? 'w-full' : 'max-w-[480px] mx-auto';

    return (
      <>
        {/* 1. Official FIA Red Mobile Top Bar (~50px — respects 15% sticky cap) */}
        <header className="sticky top-0 z-30 w-full f1-masthead-bar shadow-lg">
          <div className={`${shellWidthClass} px-3 h-[50px] flex items-center justify-between gap-2`}>
            <button
              type="button"
              onClick={() => onSelectTab('league', 'premier')}
              className="text-left min-w-0 flex items-center gap-2 min-h-[44px]"
            >
              <F1SpeedMark className="w-8 h-3.5 text-white shrink-0" />
              <span className="font-f1-speed text-[17px] leading-none text-white uppercase truncate">
                FIA ARCHIVES
              </span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {canEdit && saveLabel !== 'ready' && (
                <span className="font-mono-tech text-[10px] font-bold text-white/90 mr-0.5">
                  {saveLabel === 'saving'
                    ? 'Syncing'
                    : saveLabel === 'cloud_error'
                    ? 'Error'
                    : 'Saved'}
                </span>
              )}

              <button
                type="button"
                onClick={() => onChangeLayoutMode('desktop')}
                aria-label="Switch to Desktop layout"
                title="Switch to Desktop layout"
                className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold rounded-[2px] bg-black/25 hover:bg-black/40 text-white transition-colors whitespace-nowrap"
              >
                <Monitor className="w-3.5 h-3.5 shrink-0" />
                <span>Desktop</span>
              </button>

              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                aria-label="Open display and account menu"
                title="Display & Account Options"
                className="min-w-[38px] min-h-[38px] w-[38px] h-[38px] inline-flex items-center justify-center rounded-[2px] bg-black/25 hover:bg-black/40 text-white transition-colors shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* 2. Non-Sticky Matte Carbon View Picker */}
        {currentGroup.items.length > 1 && (
          <div className="relative z-20 w-full f1-carbon-weave border-b border-white/12">
            <div className={`${shellWidthClass} px-3 py-2`}>
              {currentGroup.items.length === 2 ? (
                <div className="grid grid-cols-2 gap-1 bg-black/35 p-1 rounded-[2px] border border-white/12">
                  {currentGroup.items.map((item) => {
                    const Icon = item.icon;
                    const active = effectiveActiveTab === item.tab;
                    return (
                      <button
                        key={item.tab}
                        type="button"
                        onClick={() => onSelectTab(currentGroup.category, item.tab)}
                        className={`min-h-[40px] px-2 py-1.5 rounded-[2px] inline-flex items-center justify-center gap-1.5 font-display text-xs uppercase tracking-wider transition-colors ${
                          active
                            ? 'bg-[var(--sw-primary)] text-white font-bold'
                            : 'text-white/75 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setViewMenuOpen((v) => !v)}
                    aria-expanded={viewMenuOpen}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[2px] border border-white/15 bg-black/30 flex items-center justify-between gap-2 text-left transition-colors hover:border-white/35"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ActiveIcon className="w-4 h-4 shrink-0 text-[var(--sw-primary)]" />
                      <div className="min-w-0">
                        <span
                          className="block font-mono-tech text-[10px] uppercase leading-tight"
                          style={{ color: 'var(--sw-muted)' }}
                        >
                          {currentGroup.label}
                        </span>
                        <span className="block font-display text-sm font-bold uppercase text-white truncate leading-tight">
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
                          !canEdit && item.tab === 'fulltables' ? 'Full Standings' : item.label;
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
                                ? 'bg-[var(--sw-primary)] text-white font-bold'
                                : 'text-white/85 hover:bg-white/10'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 shrink-0" />
                              <span className="truncate uppercase font-display tracking-wide">{label}</span>
                            </span>
                            {isActive && (
                              <span className="font-mono-tech text-[10px] uppercase shrink-0">
                                Live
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

        {/* 3. Fixed Thumb-Zone 4-Tab Carbon Bottom Bar */}
        <nav
          aria-label="Primary Mobile Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/15 pb-safe"
          style={{ backgroundColor: '#12121a' }}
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
                    isActive ? 'text-white' : 'text-white/50 hover:text-white/85'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-2 right-2 h-[3px]"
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
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
            onClick={() => setSheetOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Display and Account Options"
              onClick={(e) => e.stopPropagation()}
              className="vc-sheet-enter w-full max-w-[480px] rounded-t-[14px] border-t-2 border-x border-[var(--sw-border-strong)] overflow-hidden max-h-[85vh] overflow-y-auto"
              style={{
                backgroundColor: 'var(--sw-surface-solid)',
                borderTopColor: 'var(--sw-primary)',
              }}
            >
              <div className="f1-kerb-strip-thin" />
              <div className="p-4 pb-6 space-y-4">
                <div className="space-y-2">
                  <div className="w-10 h-1 bg-white/30 rounded-full mx-auto" aria-hidden="true" />
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-f1-speed text-lg uppercase tracking-wider text-white">
                      Pit Wall Controls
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

                <div className="space-y-1.5">
                  <div
                    className="font-mono-tech text-[11px] uppercase"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    Layout Mode
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 bg-black/30 p-1 rounded-[2px] border border-white/15">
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
                              ? 'bg-[var(--sw-primary)] text-white font-bold'
                              : 'text-white/80 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div
                    className="font-mono-tech text-[11px] uppercase"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    Broadcast Palette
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
                              ? 'bg-white text-[#101017] border-white font-bold'
                              : 'border-white/20 bg-white/[0.05] text-white/85'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-[1px] shrink-0 border border-black/30"
                            style={{ backgroundColor: m.dot }}
                          />
                          <span className="truncate">{m.label.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onToggleSound}
                    aria-pressed={displayPrefs.soundEnabled}
                    className={`min-h-[44px] px-3 py-2 rounded-[2px] border flex items-center justify-center gap-2 text-xs font-semibold transition-colors ${
                      displayPrefs.soundEnabled
                        ? 'bg-white text-[#101017] border-white font-bold'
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
                        ? 'bg-white text-[#101017] border-white font-bold'
                        : 'border-white/20 bg-white/[0.05] text-white/85'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>Compact {displayPrefs.compactTables ? 'On' : 'Off'}</span>
                  </button>
                </div>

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
          </div>
        )}
      </>
    );
  }

  // ==================== DESKTOP OFFICIAL F1 RED MASTHEAD SHELL ====================
  return (
    <header className="sticky top-0 z-30 w-full shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
      {/* TIER 1: OFFICIAL FIA RACING RED SPEED MASTHEAD */}
      <div className="w-full f1-masthead-bar">
        <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-6 lg:px-8 h-[56px] flex items-center justify-between gap-6">
          {/* Zone 1: Official F1 Aero Mark + Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('league', 'premier')}
            className="text-left group flex items-center gap-2.5 shrink-0 h-full"
          >
            <F1SpeedMark className="w-10 h-4 text-white shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
            <span className="font-f1-speed text-[21px] sm:text-[23px] leading-none text-white uppercase whitespace-nowrap tracking-[0.03em]">
              FIA MOTORSPORT ARCHIVES
            </span>
          </button>

          {/* Zone 2: Integrated Full-Height Primary Category Tabs (F1.com style) */}
          <nav
            className="flex items-stretch h-full overflow-x-auto no-scrollbar"
            aria-label="Primary Categories"
          >
            {NAV_GROUPS.map((group) => {
              const isActive = currentGroup.category === group.category;
              return (
                <button
                  key={group.category}
                  type="button"
                  onClick={() => handleCategoryClick(group)}
                  className={`f1-masthead-tab ${
                    isActive ? 'f1-masthead-tab-active' : 'f1-masthead-tab-idle'
                  }`}
                >
                  {group.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Right Broadcast Controls (Clean, Uncluttered) */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Display Preferences Popover (Theme, Compact, Mobile UI, Audio) */}
            <div ref={prefsRef} className="relative">
              <button
                type="button"
                onClick={() => setPrefsOpen((v) => !v)}
                aria-expanded={prefsOpen}
                title="Display, Theme & Layout Options"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-[2px] transition-colors whitespace-nowrap ${
                  prefsOpen
                    ? 'bg-[#15151e] text-white'
                    : 'bg-black/22 hover:bg-black/38 text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">Display</span>
              </button>

              {prefsOpen && (
                <div
                  className="absolute right-0 mt-2 w-64 rounded-[2px] border border-white/20 shadow-2xl overflow-hidden z-50"
                  style={{ backgroundColor: '#15151e' }}
                >
                  <div className="f1-kerb-strip-thin" />
                  <div className="p-3.5 space-y-3">
                    <div className="space-y-1.5">
                      <div
                        className="font-mono-tech text-[10px] uppercase tracking-wider"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        Broadcast Palette
                      </div>
                      <div className="grid grid-cols-1 gap-1">
                        {MOOD_OPTIONS.map((m) => {
                          const active = displayPrefs.theme === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => onChangeTheme(m.id)}
                              aria-pressed={active}
                              className={`w-full px-2.5 py-1.5 rounded-[2px] flex items-center justify-between text-xs font-semibold transition-colors ${
                                active
                                  ? 'bg-white text-[#101017] font-bold'
                                  : 'bg-white/[0.04] text-white/85 hover:bg-white/[0.1]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-[1px] shrink-0 border border-black/30"
                                  style={{ backgroundColor: m.dot }}
                                />
                                <span>{m.label}</span>
                              </span>
                              {active && <span className="font-mono-tech text-[10px]">ACTIVE</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={onToggleCompactTables}
                        aria-pressed={displayPrefs.compactTables}
                        className={`px-2.5 py-1.5 rounded-[2px] border text-xs font-semibold transition-colors ${
                          displayPrefs.compactTables
                            ? 'bg-white text-[#101017] border-white font-bold'
                            : 'border-white/15 bg-white/[0.04] text-white/85 hover:bg-white/[0.1]'
                        }`}
                      >
                        Compact {displayPrefs.compactTables ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={onToggleSound}
                        aria-pressed={displayPrefs.soundEnabled}
                        className={`px-2.5 py-1.5 rounded-[2px] border inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
                          displayPrefs.soundEnabled
                            ? 'bg-white text-[#101017] border-white font-bold'
                            : 'border-white/15 bg-white/[0.04] text-white/85 hover:bg-white/[0.1]'
                        }`}
                      >
                        {displayPrefs.soundEnabled ? (
                          <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        )}
                        <span>Audio</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPrefsOpen(false);
                        onChangeLayoutMode(isNarrowViewport ? 'auto' : 'mobile');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-[2px] border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Smartphone className="w-3.5 h-3.5 shrink-0" />
                      <span>Switch to Mobile UI</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Owner Auth Button */}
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-[2px] bg-[#15151e] hover:bg-[#1e1e2b] text-white transition-colors whitespace-nowrap disabled:opacity-55"
                >
                  <span>{isAdmin ? 'Owner' : 'Viewer'}</span>
                  <LogOut className="w-3.5 h-3.5 shrink-0 opacity-80" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignInOwner}
                  title="Sign in as archive owner to save edits live to Supabase"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-[2px] bg-[#15151e] hover:bg-[#232333] text-white transition-colors whitespace-nowrap disabled:opacity-55"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Owner Login</span>
                </button>
              ))}

            {/* Owner Offline HTML / Restore Primary Action */}
            {canEdit &&
              (typeof window !== 'undefined' && window.location.protocol !== 'file:' ? (
                <a
                  href="/galactic-league-archives.html"
                  download="fia-motorsport-archives.html"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-[2px] bg-white text-[#101017] hover:bg-white/90 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden lg:inline">Offline</span> .HTML
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onOpenDataSync}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-[2px] bg-white text-[#101017] hover:bg-white/90 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  Restore
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* TIER 2: MATTE CARBON SUB-NAVIGATION RAIL */}
      <div
        className="w-full f1-carbon-weave border-b border-white/12"
        style={{ backgroundColor: 'var(--sw-subbar-bg)' }}
      >
        <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex items-center justify-between gap-4">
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
                  className={`vc-subtab ${isActive ? 'vc-subtab-active' : 'vc-subtab-idle'}`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Owner Archive Utilities (quiet on carbon rail) */}
          {canEdit && (
            <div className="flex items-center gap-2.5 shrink-0 text-xs">
              {saveLabel === 'saving' && (
                <span
                  className="font-mono-tech text-[11px] font-semibold hidden sm:inline"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  Syncing…
                </span>
              )}
              {saveLabel === 'cloud_saved' && (
                <span
                  className="font-mono-tech text-[11px] font-semibold hidden sm:inline"
                  style={{ color: 'var(--sw-promo)' }}
                >
                  Cloud Saved
                </span>
              )}
              {saveLabel === 'saved' && (
                <span
                  className="font-mono-tech text-[11px] font-semibold hidden sm:inline"
                  style={{ color: 'var(--sw-promo)' }}
                >
                  Saved
                </span>
              )}
              {saveLabel === 'cloud_error' && (
                <span
                  className="font-mono-tech text-[11px] font-semibold hidden sm:inline"
                  style={{ color: 'var(--sw-danger)' }}
                >
                  Sync Error
                </span>
              )}

              <button
                type="button"
                onClick={onOpenDataSync}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-[2px] border border-white/15 text-white/80 hover:text-white hover:border-white/40 transition-colors whitespace-nowrap"
              >
                <HardDrive className="w-3 h-3 shrink-0" />
                Cloud / Backup
              </button>

              {showClearButton && (
                <button
                  type="button"
                  onClick={onOpenClearModal}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold border border-white/15 rounded-[2px] text-white/75 hover:bg-[var(--sw-danger)] hover:text-white hover:border-[var(--sw-danger)] transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3 shrink-0" />
                  <span className="hidden sm:inline">Clear Data</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
