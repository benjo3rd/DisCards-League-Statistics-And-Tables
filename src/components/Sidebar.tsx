import React from 'react';
import {
  Award,
  BarChart3,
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
  ScanLine,
  Smartphone,
  TableProperties,
  Target,
  Trash2,
  TrendingDown,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CategoryId, DisplayPrefs, StarWarsTheme, TabId } from '../types';

export interface NavGroup {
  category: CategoryId;
  label: string;
  items: {
    tab: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    category: 'league',
    label: 'Leagues',
    items: [
      { tab: 'premier', label: 'Vice City Elite', icon: Crown },
      { tab: 'relegation', label: 'Elite Relegation', icon: TrendingDown },
      { tab: 'championship', label: 'Port Gellhorn Reg.', icon: Medal },
      { tab: 'fulltables', label: 'Full Tables / OCR', icon: ScanLine },
    ],
  },
  {
    category: 'cups',
    label: 'Cups',
    items: [
      { tab: 'ucl', label: 'Leonida State Heist', icon: Trophy },
      { tab: 'cup', label: 'Sprunk Cup', icon: Award },
    ],
  },
  {
    category: 'stats',
    label: 'Analytics',
    items: [
      { tab: 'summary', label: 'Season Summary', icon: FileSpreadsheet },
      { tab: 'misc', label: 'Records & Infamy', icon: Database },
      { tab: 'coefficient', label: 'Net Worth', icon: DollarSign },
      { tab: 'history', label: 'Club Dossier', icon: History },
      { tab: 'cabinet', label: 'Trophy Cabinet', icon: Trophy },
      { tab: 'alltime', label: 'All-Time Tables', icon: TableProperties },
      { tab: 'dynasties', label: 'Dynasties & Eras', icon: Flame },
      { tab: 'predictions', label: 'Pre-Season Odds', icon: Target },
      { tab: 'race', label: 'Bar Chart Race', icon: BarChart3 },
    ],
  },
  {
    category: 'clubs',
    label: 'Clubs',
    items: [{ tab: 'clubs', label: 'Master Clubs', icon: Users }],
  },
];

interface SidebarProps {
  activeCategory: CategoryId;
  activeTab: TabId;
  displayPrefs: DisplayPrefs;
  saveLabel: 'ready' | 'saved' | 'saving' | 'cloud_saved' | 'cloud_error';
  showClearButton: boolean;
  canEdit?: boolean;
  isAdmin?: boolean;
  authEmail?: string | null;
  authBusy?: boolean;
  onSignInOwner?: () => void;
  onSignOutOwner?: () => void;
  onSelectTab: (category: CategoryId, tab: TabId) => void;
  onChangeTheme: (theme: StarWarsTheme) => void;
  onToggleSound: () => void;
  onToggleCompactTables: () => void;
  onOpenDataSync: () => void;
  onOpenClearModal: () => void;
}

const MOOD_OPTIONS: { id: StarWarsTheme; label: string; dot: string }[] = [
  { id: 'republic', label: 'Vice Plum', dot: '#9a448b' },
  { id: 'holonet', label: 'Ocean Night', dot: '#484298' },
  { id: 'empire', label: 'Sunset Dusk', dot: '#a84862' },
];

/**
 * Authentic GTA 6 Pause/Settings Menu Top Navigation:
 * - Locked to the unified 1440px symmetrical frame across every band
 * - Zero top-left hamburger button on any screen size
 * - Always-accessible horizontal category tab strip with crisp solid-white active block
 * - Clean hairline contextual sub-view strip & minimal utility actions
 */
export const Sidebar: React.FC<SidebarProps> = ({
  activeCategory,
  activeTab,
  displayPrefs,
  saveLabel,
  showClearButton,
  canEdit = false,
  isAdmin = false,
  authEmail = null,
  authBusy = false,
  onSignInOwner,
  onSignOutOwner,
  onSelectTab,
  onChangeTheme,
  onToggleSound,
  onToggleCompactTables,
  onOpenDataSync,
  onOpenClearModal,
}) => {
  const currentGroup =
    NAV_GROUPS.find((g) => g.category === activeCategory) ||
    NAV_GROUPS.find((g) => g.items.some((i) => i.tab === activeTab)) ||
    NAV_GROUPS[0];

  const handleCategoryClick = (group: NavGroup) => {
    const alreadyInGroup = group.items.some((i) => i.tab === activeTab);
    if (alreadyInGroup) return;
    onSelectTab(group.category, group.items[0].tab);
  };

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
            className="text-left group flex items-baseline shrink-0"
          >
            <span className="font-display text-2xl sm:text-[28px] tracking-[0.05em] leading-none text-white uppercase whitespace-nowrap">
              VICE CITY ARCHIVES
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

            {/* Compact Mobile-Screenshot Tables Toggle */}
            <button
              type="button"
              onClick={onToggleCompactTables}
              aria-pressed={displayPrefs.compactTables}
              title={
                displayPrefs.compactTables
                  ? 'Compact mobile-friendly tables active — click for full desktop tables'
                  : 'Compress tables for crisp mobile-friendly screenshots'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-[2px] border transition-colors whitespace-nowrap shrink-0 ${
                displayPrefs.compactTables
                  ? 'bg-white text-[var(--sw-on-primary)] border-white'
                  : 'border-white/22 bg-white/[0.07] text-white hover:bg-white hover:text-[var(--sw-on-primary)] hover:border-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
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

            {/* Owner Google Sign-In / Sign-Out (hidden in file:// offline mode) */}
            {typeof window !== 'undefined' &&
              window.location.protocol !== 'file:' &&
              (authEmail ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignOutOwner}
                  title={`Signed in as ${authEmail}${isAdmin ? ' (Owner — Cloud Edit Enabled)' : ' (Read-Only)'} — click to sign out`}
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
                  title="Sign in with Google as archive owner to save edits live to Firebase"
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
                  download="vice-city-league-archives.html"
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

      {/* Line 3: Contextual Sub-View Strip (aligned to identical 1440px frame) */}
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
              const isActive = activeTab === item.tab;
              const label =
                !canEdit && item.tab === 'fulltables' ? 'Full Tables' : item.label;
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
