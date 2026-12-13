import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Dices,
  Download,
  ImagePlus,
  Loader2,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AppState } from '../types';
import { getClubMeta } from '../utils/clubIdentity';
import {
  formatClubDisplayName,
  formatCurrentTweetTimestamp,
  formatTweetCount,
  generateClubHandle,
  generateRandomEngagement,
  JOURNALIST_PRESETS,
  tokenizeTweetLine,
  TWEET_TEMPLATES,
  TWEET_THEME_PALETTES,
  type JournalistPreset,
  type TweetAvatarShape,
  type TweetBadgeType,
  type TweetDraft,
  type TweetMediaItem,
  type TweetSourceMode,
  type TweetTheme,
  type TweetViralTier,
} from '../utils/tweetStudio';
import { copyTweetPngToClipboard, downloadTweetPng } from '../utils/tweetExport';
import { ClubCrest } from './ClubCrest';

interface TweetStudioViewProps {
  state: AppState;
  isMobile?: boolean;
}

const X_FONT_STYLE: React.CSSProperties = {
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
};

const VIRAL_TIERS: { id: TweetViralTier; label: string }[] = [
  { id: 'quiet', label: 'Quiet' },
  { id: 'standard', label: 'Standard' },
  { id: 'breaking', label: 'Breaking' },
  { id: 'mega', label: 'Mega Viral' },
];

const THEME_OPTIONS: { id: TweetTheme; label: string; swatch: string }[] = [
  { id: 'light', label: 'Light', swatch: '#FFFFFF' },
  { id: 'dim', label: 'Dim', swatch: '#15202B' },
  { id: 'black', label: 'Lights Out', swatch: '#000000' },
];

/** Exact X 22x22 Blue or Gold verified seal SVG */
const XVerifiedBadgeSvg: React.FC<{ badge: TweetBadgeType }> = ({ badge }) => {
  if (badge === 'none') return null;
  const gradId = badge === 'gold' ? 'x-gold-badge-grad' : undefined;
  return (
    <svg
      viewBox="0 0 22 22"
      aria-label={badge === 'gold' ? 'Verified organization' : 'Verified account'}
      className="w-[18.5px] h-[18.5px] shrink-0 inline-block align-middle"
    >
      {badge === 'gold' && (
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F5D042" />
            <stop offset="50%" stopColor="#E2B719" />
            <stop offset="100%" stopColor="#C78E0C" />
          </linearGradient>
        </defs>
      )}
      <path
        fill={badge === 'gold' ? `url(#${gradId})` : '#1D9BF0'}
        d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816z"
      />
      <path
        fill="#FFFFFF"
        d="M9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z"
      />
    </svg>
  );
};

function readFileAsMediaItem(file: File): Promise<TweetMediaItem | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        resolve({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          url: dataUrl,
          name: file.name || 'image.png',
          width: img.naturalWidth || 1200,
          height: img.naturalHeight || 675,
        });
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function createInitialDraft(): TweetDraft {
  const defaultPreset = JOURNALIST_PRESETS[1]; // Fabrizio Romano by default
  const stats = generateRandomEngagement(defaultPreset.defaultTier);
  return {
    sourceMode: 'journalist',
    presetId: defaultPreset.id,
    selectedClub: '',
    displayName: defaultPreset.displayName,
    handle: defaultPreset.handle,
    avatarMode: 'image',
    avatarUrl: defaultPreset.avatarUrl,
    avatarShape: defaultPreset.avatarShape,
    badge: defaultPreset.badge,
    body: defaultPreset.sampleBody,
    media: [],
    timestampText: formatCurrentTweetTimestamp(),
    views: stats.views,
    replies: stats.replies,
    reposts: stats.reposts,
    likes: stats.likes,
    bookmarks: stats.bookmarks,
    isLiked: false,
    isReposted: false,
    isBookmarked: false,
    theme: 'black',
    cardPadding: false,
  };
}

export const TweetStudioView: React.FC<TweetStudioViewProps> = ({
  state,
  isMobile = false,
}) => {
  const [draft, setDraft] = useState<TweetDraft>(() => createInitialDraft());
  const [viralTier, setViralTier] = useState<TweetViralTier>('breaking');
  const [clubSearch, setClubSearch] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [exportBusy, setExportBusy] = useState<'download' | 'copy' | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const [avatarBroken, setAvatarBroken] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);

  const sortedClubs = useMemo(
    () => [...state.clubsData].sort((a, b) => a.localeCompare(b)),
    [state.clubsData]
  );

  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    if (!q) return sortedClubs;
    return sortedClubs.filter(
      (c) =>
        c.toLowerCase().includes(q) ||
        formatClubDisplayName(c).toLowerCase().includes(q)
    );
  }, [sortedClubs, clubSearch]);

  const palette = TWEET_THEME_PALETTES[draft.theme];

  const handleSelectJournalist = useCallback((preset: JournalistPreset) => {
    const stats = generateRandomEngagement(preset.defaultTier);
    setViralTier(preset.defaultTier);
    setAvatarBroken(false);
    setDraft((prev) => ({
      ...prev,
      sourceMode: 'journalist',
      presetId: preset.id,
      displayName: preset.displayName,
      handle: preset.handle,
      avatarMode: 'image',
      avatarUrl: preset.avatarUrl,
      avatarShape: preset.avatarShape,
      badge: preset.badge,
      views: stats.views,
      likes: stats.likes,
      reposts: stats.reposts,
      replies: stats.replies,
      bookmarks: stats.bookmarks,
    }));
  }, []);

  const handleSelectClub = useCallback((clubName: string) => {
    const displayName = formatClubDisplayName(clubName);
    const handle = generateClubHandle(clubName);
    const stats = generateRandomEngagement('breaking');
    setViralTier('breaking');
    setAvatarBroken(false);
    setDraft((prev) => ({
      ...prev,
      sourceMode: 'club',
      presetId: null,
      selectedClub: clubName,
      displayName,
      handle,
      avatarMode: 'club_crest',
      avatarShape: 'square',
      badge: 'gold',
      views: stats.views,
      likes: stats.likes,
      reposts: stats.reposts,
      replies: stats.replies,
      bookmarks: stats.bookmarks,
    }));
  }, []);

  const handleSwitchSourceMode = useCallback(
    (mode: TweetSourceMode) => {
      if (mode === 'journalist') {
        const preset =
          JOURNALIST_PRESETS.find((p) => p.id === draft.presetId) || JOURNALIST_PRESETS[0];
        handleSelectJournalist(preset);
        return;
      }
      if (mode === 'club') {
        const target = draft.selectedClub || sortedClubs[0];
        if (target) {
          handleSelectClub(target);
        } else {
          setDraft((prev) => ({ ...prev, sourceMode: 'club' }));
        }
        return;
      }
      setDraft((prev) => ({
        ...prev,
        sourceMode: 'custom',
        presetId: null,
      }));
    },
    [draft.presetId, draft.selectedClub, sortedClubs, handleSelectJournalist, handleSelectClub]
  );

  const handleAvatarUpload = useCallback((files: FileList | null) => {
    const file = files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setAvatarBroken(false);
      setDraft((prev) => ({
        ...prev,
        avatarMode: 'image',
        avatarUrl: dataUrl,
        presetId: null,
      }));
    };
    reader.readAsDataURL(file);
  }, []);

  const handleAddMediaFiles = useCallback(async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) return;
    const loaded = await Promise.all(list.slice(0, 4).map(readFileAsMediaItem));
    const valid = loaded.filter((m): m is TweetMediaItem => Boolean(m));
    if (valid.length === 0) return;
    setDraft((prev) => ({
      ...prev,
      media: [...prev.media, ...valid].slice(0, 4),
    }));
  }, []);

  // Support Ctrl+V / Cmd+V image paste anywhere in Tweet Studio
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        void handleAddMediaFiles(imageFiles);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleAddMediaFiles]);

  const handleRemoveMedia = useCallback((id: string) => {
    setDraft((prev) => ({
      ...prev,
      media: prev.media.filter((m) => m.id !== id),
    }));
  }, []);

  const handleRandomizeEngagement = useCallback(
    (overrideTier?: TweetViralTier) => {
      const activeTier = overrideTier || viralTier;
      if (overrideTier) setViralTier(overrideTier);
      const stats = generateRandomEngagement(activeTier);
      setDraft((prev) => ({
        ...prev,
        views: stats.views,
        likes: stats.likes,
        reposts: stats.reposts,
        replies: stats.replies,
        bookmarks: stats.bookmarks,
      }));
    },
    [viralTier]
  );

  const handleApplyTemplate = useCallback(
    (templateId: string) => {
      const tpl = TWEET_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;

      const rawClub =
        draft.selectedClub ||
        sortedClubs[Math.floor(Math.random() * Math.max(1, sortedClubs.length))] ||
        'SCUDERIA FERRARI';
      const clubDisplay = formatClubDisplayName(rawClub);
      const clubHandle = generateClubHandle(rawClub);
      const stats = generateRandomEngagement(tpl.recommendedTier);
      setViralTier(tpl.recommendedTier);

      setDraft((prev) => {
        const next: TweetDraft = {
          ...prev,
          body: tpl.buildBody(clubDisplay, clubHandle),
          views: stats.views,
          likes: stats.likes,
          reposts: stats.reposts,
          replies: stats.replies,
          bookmarks: stats.bookmarks,
        };
        if (tpl.recommendedPreset) {
          const preset = JOURNALIST_PRESETS.find((p) => p.id === tpl.recommendedPreset);
          if (preset) {
            next.sourceMode = 'journalist';
            next.presetId = preset.id;
            next.displayName = preset.displayName;
            next.handle = preset.handle;
            next.avatarMode = 'image';
            next.avatarUrl = preset.avatarUrl;
            next.avatarShape = preset.avatarShape;
            next.badge = preset.badge;
          }
        }
        return next;
      });
    },
    [draft.selectedClub, sortedClubs]
  );

  const handleDownloadPng = useCallback(async () => {
    if (exportBusy) return;
    setExportBusy('download');
    try {
      await downloadTweetPng(draft, state.clubMeta);
    } finally {
      setExportBusy(null);
    }
  }, [draft, state.clubMeta, exportBusy]);

  const handleCopyImage = useCallback(async () => {
    if (exportBusy) return;
    setExportBusy('copy');
    try {
      const res = await copyTweetPngToClipboard(draft, state.clubMeta);
      setCopyStatus(res === 'copied' ? 'copied' : res === 'fallback_download' ? 'fallback' : 'idle');
      window.setTimeout(() => setCopyStatus('idle'), 2400);
    } finally {
      setExportBusy(null);
    }
  }, [draft, state.clubMeta, exportBusy]);

  const selectedClubMeta = useMemo(
    () => (draft.selectedClub ? getClubMeta(draft.selectedClub, state.clubMeta) : null),
    [draft.selectedClub, state.clubMeta]
  );

  const bodyLines = useMemo(() => draft.body.split('\n'), [draft.body]);
  const charCount = draft.body.length;
  const cleanHandleDisplay = draft.handle.trim().replace(/^@+/, '') || 'handle';

  // Compute authentic 1-image aspect style matching canvas renderer
  const singleMediaAspect = useMemo(() => {
    if (draft.media.length !== 1) return undefined;
    const m = draft.media[0];
    if (!m.width || !m.height) return 16 / 9;
    const ratio = m.width / m.height;
    return Math.max(0.85, Math.min(2.2, ratio));
  }, [draft.media]);

  return (
    <div className="space-y-4">
      {/* Main 2-Column Studio Grid: Left Controls (44%) | Right Sticky Live Preview (56%) */}
      <div
        className={
          isMobile
            ? 'flex flex-col-reverse gap-4'
            : 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
        }
      >
        {/* ================= LEFT COLUMN: COMPOSER WORKBENCH ================= */}
        <div className={isMobile ? 'space-y-4' : 'lg:col-span-5 space-y-4'}>
          {/* 1. Account Identity Panel */}
          <section className="sw-panel p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                Account Identity
              </h2>
              <span
                className="font-mono-tech text-[11px]"
                style={{ color: 'var(--sw-muted)' }}
              >
                Local Only · Not Saved
              </span>
            </div>

            {/* 3-Way Source Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-black/35 border border-white/10 rounded-[2px]">
              {(
                [
                  { id: 'journalist', label: 'Journalists' },
                  { id: 'club', label: 'League Clubs' },
                  { id: 'custom', label: 'Custom Logo' },
                ] as const
              ).map((tab) => {
                const active = draft.sourceMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSwitchSourceMode(tab.id)}
                    className={`min-h-[38px] px-2 text-xs font-semibold rounded-[2px] transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--sw-primary)] text-white font-bold'
                        : 'text-white/70 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Journalist Presets: David Ornstein & Fabrizio Romano */}
            {draft.sourceMode === 'journalist' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {JOURNALIST_PRESETS.map((preset) => {
                  const active = draft.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectJournalist(preset)}
                      className={`p-2.5 rounded-[2px] border text-left flex items-center gap-2.5 transition-colors ${
                        active
                          ? 'border-[var(--sw-primary)] bg-[var(--sw-primary)]/15'
                          : 'border-white/12 bg-white/[0.03] hover:border-white/30 hover:bg-white/[0.06]'
                      }`}
                    >
                      <img
                        src={preset.avatarUrl}
                        alt={preset.displayName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover shrink-0 border border-white/15"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="text-xs font-bold text-white truncate">
                            {preset.displayName}
                          </span>
                          <XVerifiedBadgeSvg badge="blue" />
                        </div>
                        <div
                          className="text-[11px] truncate"
                          style={{ color: 'var(--sw-muted)' }}
                        >
                          @{preset.handle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* League Club Selector */}
            {draft.sourceMode === 'club' && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none" />
                  <input
                    type="text"
                    value={clubSearch}
                    onChange={(e) => setClubSearch(e.target.value)}
                    placeholder="Filter clubs from Paddock..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-black/35 border border-white/15 rounded-[2px] text-white placeholder:text-white/40 focus:outline-none focus:border-[var(--sw-primary)]"
                  />
                </div>
                {filteredClubs.length === 0 ? (
                  <p className="text-xs py-3 text-center" style={{ color: 'var(--sw-muted)' }}>
                    No clubs found. Add constructors in Paddock or switch to Custom Logo.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5 max-h-[190px] overflow-y-auto pr-1">
                    {filteredClubs.map((club) => {
                      const active = draft.selectedClub === club && draft.avatarMode === 'club_crest';
                      return (
                        <button
                          key={club}
                          type="button"
                          onClick={() => handleSelectClub(club)}
                          className={`p-2 rounded-[2px] border text-left flex items-center gap-2 transition-colors min-h-[42px] ${
                            active
                              ? 'border-[var(--sw-primary)] bg-[var(--sw-primary)]/15'
                              : 'border-white/10 bg-white/[0.025] hover:border-white/25 hover:bg-white/[0.06]'
                          }`}
                        >
                          <ClubCrest
                            name={club}
                            clubMeta={state.clubMeta}
                            size={24}
                            className="shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-white truncate">
                              {formatClubDisplayName(club)}
                            </div>
                            <div
                              className="text-[10px] truncate"
                              style={{ color: 'var(--sw-muted)' }}
                            >
                              @{generateClubHandle(club)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Name, @Handle & Custom Avatar Upload */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-white/10">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-white/70">
                  Display Name
                </label>
                <input
                  type="text"
                  value={draft.displayName}
                  onChange={(e) => setDraft((prev) => ({ ...prev, displayName: e.target.value }))}
                  placeholder="Account Name"
                  className="w-full px-2.5 py-2 text-xs bg-black/35 border border-white/15 rounded-[2px] text-white placeholder:text-white/35 focus:outline-none focus:border-[var(--sw-primary)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-white/70">
                  Handle
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-white/45 pointer-events-none">
                    @
                  </span>
                  <input
                    type="text"
                    value={draft.handle}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        handle: e.target.value.replace(/^@+/, '').replace(/\s+/g, ''),
                      }))
                    }
                    placeholder="handle"
                    className="w-full pl-6 pr-2.5 py-2 text-xs bg-black/35 border border-white/15 rounded-[2px] text-white placeholder:text-white/35 focus:outline-none focus:border-[var(--sw-primary)]"
                  />
                </div>
              </div>
            </div>

            {/* Badge, Avatar Shape & Custom Logo Upload Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-white/70">Badge</span>
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-black/35 border border-white/12 rounded-[2px]">
                  {(
                    [
                      { id: 'blue', label: 'Blue' },
                      { id: 'gold', label: 'Gold' },
                      { id: 'none', label: 'Off' },
                    ] as const
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          badge: b.id,
                          avatarShape:
                            b.id === 'gold'
                              ? 'square'
                              : b.id === 'blue' && prev.sourceMode !== 'club'
                              ? 'circle'
                              : prev.avatarShape,
                        }))
                      }
                      className={`py-1.5 text-[11px] font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
                        draft.badge === b.id
                          ? 'bg-white text-[#101017] font-bold'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-white/70">Avatar Shape</span>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-black/35 border border-white/12 rounded-[2px]">
                  {(
                    [
                      { id: 'circle', label: 'Circle' },
                      { id: 'square', label: 'Square' },
                    ] as const
                  ).map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, avatarShape: sh.id }))}
                      className={`py-1.5 text-[11px] font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
                        draft.avatarShape === sh.id
                          ? 'bg-white text-[#101017] font-bold'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-white/70">Custom Logo</span>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    handleAvatarUpload(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="w-full min-h-[34px] px-2.5 py-1.5 text-[11px] font-semibold rounded-[2px] border border-white/20 bg-white/[0.05] hover:bg-white/[0.12] text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>Upload PNG</span>
                </button>
              </div>
            </div>
          </section>

          {/* 2. Tweet Text & Quick Journalist Templates */}
          <section className="sw-panel p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                Tweet Copy
              </h2>
              <span
                className="font-mono-tech text-[11px] tabular-nums"
                style={{ color: charCount > 280 ? 'var(--sw-holo)' : 'var(--sw-muted)' }}
              >
                {charCount} chars
              </span>
            </div>

            {/* One-Click Templates */}
            <div className="flex flex-wrap items-center gap-1.5">
              {TWEET_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl.id)}
                  className="px-2.5 py-1.5 text-[11px] font-semibold rounded-[2px] border border-white/15 bg-white/[0.04] hover:bg-white/[0.12] hover:border-white/30 text-white/90 transition-colors whitespace-nowrap"
                >
                  {tpl.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, body: '' }))}
                title="Clear tweet text"
                className="px-2 py-1.5 text-[11px] font-semibold rounded-[2px] border border-white/10 text-white/55 hover:text-white hover:border-white/25 transition-colors inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                <span>Clear</span>
              </button>
            </div>

            <textarea
              rows={5}
              value={draft.body}
              onChange={(e) => setDraft((prev) => ({ ...prev, body: e.target.value }))}
              placeholder="Write your breaking exclusive, club statement, or transfer bomba... Use @mentions and #hashtags for automatic X blue highlights."
              className="w-full p-3 text-sm leading-relaxed bg-black/35 border border-white/15 rounded-[2px] text-white placeholder:text-white/35 focus:outline-none focus:border-[var(--sw-primary)] resize-y"
            />
          </section>

          {/* 3. Optional Media Uploader (0 to 4 PNGs — or Straight Text Tweet) */}
          <section className="sw-panel p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                  Attached Images
                </h2>
                <span
                  className="font-mono-tech text-[11px] tabular-nums"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  {draft.media.length}/4 · Optional
                </span>
              </div>
              {draft.media.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, media: [] }))}
                  className="text-[11px] font-semibold text-white/65 hover:text-[var(--sw-danger)] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3 shrink-0" />
                  <span>Straight Text</span>
                </button>
              )}
            </div>

            <input
              ref={mediaInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleAddMediaFiles(e.target.files);
                e.target.value = '';
              }}
            />

            {draft.media.length < 4 && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  if (e.dataTransfer.files) void handleAddMediaFiles(e.dataTransfer.files);
                }}
                onClick={() => mediaInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    mediaInputRef.current?.click();
                  }
                }}
                className={`p-3.5 rounded-[2px] border border-dashed text-center cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-[var(--sw-primary)] bg-[var(--sw-primary)]/12'
                    : 'border-white/20 bg-black/25 hover:border-white/40 hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center justify-center gap-2 text-xs font-semibold text-white/90">
                  <ImagePlus className="w-4 h-4 shrink-0 text-[var(--sw-primary)]" />
                  <span>Upload PNGs, drop here, or press Ctrl+V to paste</span>
                </div>
                <p className="text-[11px] mt-1" style={{ color: 'var(--sw-muted)' }}>
                  Leave empty for a straight text-only tweet · Up to 4 photos in X grid layout
                </p>
              </div>
            )}

            {draft.media.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {draft.media.map((item, idx) => (
                  <div
                    key={item.id}
                    className="relative aspect-square rounded-[2px] overflow-hidden border border-white/15 bg-black/40 group"
                  >
                    <img
                      src={item.url}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveMedia(item.id)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 hover:bg-[var(--sw-danger)] text-white flex items-center justify-center transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Random Likes / Engagement & Timestamp */}
          <section className="sw-panel p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                Engagement & Timestamp
              </h2>
              <button
                type="button"
                onClick={() => handleRandomizeEngagement()}
                className="px-3 py-1.5 text-xs font-bold rounded-[2px] bg-[var(--sw-primary)] hover:brightness-110 text-white inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
              >
                <Dices className="w-3.5 h-3.5 shrink-0" />
                <span>Randomize Likes</span>
              </button>
            </div>

            {/* Viral Tier Selector */}
            <div className="grid grid-cols-4 gap-1 p-1 bg-black/35 border border-white/10 rounded-[2px]">
              {VIRAL_TIERS.map((tier) => {
                const active = viralTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => handleRandomizeEngagement(tier.id)}
                    className={`py-1.5 px-1 text-[11px] font-semibold rounded-[1px] transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#101017] font-bold'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {tier.label}
                  </button>
                );
              })}
            </div>

            {/* Direct Numeric Inputs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  { key: 'likes', label: 'Likes' },
                  { key: 'reposts', label: 'Reposts' },
                  { key: 'replies', label: 'Replies' },
                  { key: 'bookmarks', label: 'Bookmarks' },
                  { key: 'views', label: 'Views' },
                ] as const
              ).map((field) => (
                <div key={field.key} className="space-y-1">
                  <label className="block text-[11px] font-semibold text-white/65">
                    {field.label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draft[field.key]}
                    onChange={(e) => {
                      const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                      setDraft((prev) => ({ ...prev, [field.key]: val }));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono-tech tabular-nums bg-black/35 border border-white/15 rounded-[2px] text-white focus:outline-none focus:border-[var(--sw-primary)]"
                  />
                </div>
              ))}

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-white/65">
                  Timestamp
                </label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={draft.timestampText}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, timestampText: e.target.value }))
                    }
                    className="w-full min-w-0 px-2 py-1.5 text-[11px] font-mono-tech bg-black/35 border border-white/15 rounded-[2px] text-white focus:outline-none focus:border-[var(--sw-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        timestampText: formatCurrentTweetTimestamp(),
                      }))
                    }
                    title="Set to current time"
                    className="px-2 py-1.5 rounded-[2px] border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] text-white/80 shrink-0"
                  >
                    <Clock className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* ================= RIGHT COLUMN: LIVE PIXEL-ACCURATE X PREVIEW STAGE ================= */}
        <div className={isMobile ? 'space-y-3' : 'lg:col-span-7 lg:sticky lg:top-[116px] space-y-3'}>
          {/* Preview Toolbar: Theme Switcher + Padding Toggle + Export Actions */}
          <div className="sw-panel p-3 flex flex-wrap items-center justify-between gap-2.5">
            {/* 3-Way Live X Theme Switcher */}
            <div className="flex items-center gap-1 p-1 bg-black/40 border border-white/12 rounded-[2px]">
              {THEME_OPTIONS.map((t) => {
                const active = draft.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, theme: t.id }))}
                    className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-[1px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#101017] font-bold'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Frame Crop Toggle + Copy / Download Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({ ...prev, cardPadding: !prev.cardPadding }))
                }
                aria-pressed={draft.cardPadding}
                className={`min-h-[36px] px-2.5 py-1.5 text-xs font-semibold rounded-[2px] border transition-colors whitespace-nowrap ${
                  draft.cardPadding
                    ? 'bg-white text-[#101017] border-white font-bold'
                    : 'border-white/15 bg-white/[0.04] text-white/80 hover:text-white hover:border-white/35'
                }`}
              >
                Framed Export
              </button>

              <button
                type="button"
                disabled={exportBusy !== null}
                onClick={() => void handleCopyImage()}
                className="min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-[2px] border border-white/25 bg-white/[0.08] hover:bg-white/[0.16] text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-55"
              >
                {exportBusy === 'copy' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : copyStatus === 'copied' ? (
                  <Check className="w-3.5 h-3.5 shrink-0 text-[var(--sw-promo)]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {copyStatus === 'copied'
                    ? 'Copied PNG'
                    : copyStatus === 'fallback'
                    ? 'Saved PNG'
                    : 'Copy Image'}
                </span>
              </button>

              <button
                type="button"
                disabled={exportBusy !== null}
                onClick={() => void handleDownloadPng()}
                className="min-h-[36px] px-3.5 py-1.5 text-xs font-bold rounded-[2px] bg-[var(--sw-primary)] hover:brightness-110 text-white inline-flex items-center gap-1.5 transition-all whitespace-nowrap disabled:opacity-55"
              >
                {exportBusy === 'download' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Download className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Download PNG</span>
              </button>
            </div>
          </div>

          {/* Preview Stage Surface */}
          <div
            className="rounded-[2px] border border-white/12 p-4 sm:p-8 flex items-center justify-center transition-colors"
            style={{ backgroundColor: palette.stageBg }}
          >
            {/* ==================== AUTHENTIC 598PX X FOCAL TWEET CARD ==================== */}
            <article
              style={{
                ...X_FONT_STYLE,
                backgroundColor: palette.bg,
                color: palette.text,
                borderColor: palette.border,
              }}
              className={`w-full max-w-[598px] border transition-colors ${
                draft.cardPadding ? 'rounded-[16px] shadow-2xl' : 'rounded-[12px] shadow-xl'
              }`}
            >
              <div className="px-4 pt-4 pb-2">
                {/* 1. Author Header Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* 40x40 Circle or Square Avatar */}
                    <div
                      className={`w-[40px] h-[40px] shrink-0 overflow-hidden flex items-center justify-center ${
                        draft.avatarShape === 'square' ? 'rounded-[4px]' : 'rounded-full'
                      }`}
                      style={{
                        backgroundColor:
                          draft.avatarMode === 'club_crest' && !selectedClubMeta?.customImage
                            ? draft.theme === 'light'
                              ? '#11131a'
                              : '#161922'
                            : palette.avatarBg,
                        boxShadow:
                          draft.theme === 'light'
                            ? 'inset 0 0 0 1px rgba(0, 0, 0, 0.08)'
                            : 'inset 0 0 0 1px rgba(255, 255, 255, 0.12)',
                      }}
                    >
                      {draft.avatarMode === 'club_crest' && draft.selectedClub ? (
                        selectedClubMeta?.customImage ? (
                          <img
                            src={selectedClubMeta.customImage}
                            alt={draft.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ClubCrest
                            name={draft.selectedClub}
                            clubMeta={state.clubMeta}
                            size={34}
                          />
                        )
                      ) : draft.avatarUrl && !avatarBroken ? (
                        <img
                          src={draft.avatarUrl}
                          alt={draft.displayName}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarBroken(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span
                          className="w-full h-full flex items-center justify-center text-white font-bold text-base"
                          style={{ backgroundColor: palette.accent }}
                        >
                          {(draft.displayName.trim()[0] || 'X').toUpperCase()}
                        </span>
                      )}
                    </div>

                    {/* Display Name + Verified Badge + @handle */}
                    <div className="min-w-0 leading-[20px]">
                      <div className="flex items-center gap-[3px] min-w-0">
                        <span
                          className="text-[15px] font-bold truncate"
                          style={{ color: palette.text }}
                        >
                          {draft.displayName.trim() || 'Account Name'}
                        </span>
                        <XVerifiedBadgeSvg badge={draft.badge} />
                      </div>
                      <div
                        className="text-[15px] font-normal truncate"
                        style={{ color: palette.muted }}
                      >
                        @{cleanHandleDisplay}
                      </div>
                    </div>
                  </div>

                  {/* Authentic Far-Right More (···) Icon */}
                  <div className="pt-0.5 shrink-0" style={{ color: palette.muted }}>
                    <svg viewBox="0 0 24 24" className="w-[18.75px] h-[18.75px] fill-current">
                      <path d="M3 12c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2zm9 2c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm7 0c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z" />
                    </svg>
                  </div>
                </div>

                {/* 2. Tweet Body Copy (17px / 24px Focal Tweet Typography) */}
                {draft.body.trimEnd().length > 0 && (
                  <div
                    className="mt-3 text-[17px] leading-[24px] font-normal break-words whitespace-pre-wrap"
                    style={{ color: palette.text }}
                  >
                    {bodyLines.map((line, lineIdx) => {
                      const tokens = tokenizeTweetLine(line);
                      return (
                        <React.Fragment key={lineIdx}>
                          {tokens.length === 0 ? (
                            <br />
                          ) : (
                            <>
                              {tokens.map((tok, tokIdx) => (
                                <span
                                  key={tokIdx}
                                  style={tok.highlight ? { color: palette.accent } : undefined}
                                >
                                  {tok.text}
                                </span>
                              ))}
                              {lineIdx < bodyLines.length - 1 && '\n'}
                            </>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}

                {/* 3. Optional 1–4 Photo X Media Grid */}
                {draft.media.length > 0 && (
                  <div
                    className="mt-3 rounded-[16px] overflow-hidden border"
                    style={{
                      borderColor: palette.mediaBorder,
                      backgroundColor: palette.bg,
                    }}
                  >
                    {draft.media.length === 1 && (
                      <div
                        className="w-full overflow-hidden"
                        style={{ aspectRatio: String(singleMediaAspect) }}
                      >
                        <img
                          src={draft.media[0].url}
                          alt={draft.media[0].name}
                          className="w-full h-full object-cover block"
                        />
                      </div>
                    )}

                    {draft.media.length === 2 && (
                      <div className="grid grid-cols-2 gap-[2px] aspect-[16/9]">
                        {draft.media.map((m) => (
                          <img
                            key={m.id}
                            src={m.url}
                            alt={m.name}
                            className="w-full h-full object-cover block"
                          />
                        ))}
                      </div>
                    )}

                    {draft.media.length === 3 && (
                      <div className="grid grid-cols-2 grid-rows-2 gap-[2px] aspect-[16/9]">
                        <img
                          src={draft.media[0].url}
                          alt={draft.media[0].name}
                          className="row-span-2 w-full h-full object-cover block"
                        />
                        <img
                          src={draft.media[1].url}
                          alt={draft.media[1].name}
                          className="w-full h-full object-cover block"
                        />
                        <img
                          src={draft.media[2].url}
                          alt={draft.media[2].name}
                          className="w-full h-full object-cover block"
                        />
                      </div>
                    )}

                    {draft.media.length >= 4 && (
                      <div className="grid grid-cols-2 grid-rows-2 gap-[2px] aspect-[16/9]">
                        {draft.media.slice(0, 4).map((m) => (
                          <img
                            key={m.id}
                            src={m.url}
                            alt={m.name}
                            className="w-full h-full object-cover block"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 4. Timestamp · Views Row */}
                <div
                  className="mt-3.5 pb-3.5 border-b text-[15px] leading-[20px] flex flex-wrap items-center gap-x-1"
                  style={{ borderColor: palette.border, color: palette.muted }}
                >
                  <span>{draft.timestampText.trim() || '3:42 PM · Dec 13, 2026'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold tabular-nums" style={{ color: palette.text }}>
                    {formatTweetCount(draft.views)}
                  </span>
                  <span>Views</span>
                </div>

                {/* 5. Interactive X Action Bar (Click Heart / Repost / Bookmark to toggle active state!) */}
                <div className="pt-2.5 pb-1.5 flex items-center justify-between text-[13px] tabular-nums">
                  {/* Reply */}
                  <div
                    className="inline-flex items-center gap-1.5 select-none"
                    style={{ color: palette.muted }}
                  >
                    <svg viewBox="0 0 24 24" className="w-[20px] h-[20px] fill-current">
                      <path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z" />
                    </svg>
                    {draft.replies > 0 && <span>{formatTweetCount(draft.replies)}</span>}
                  </div>

                  {/* Repost */}
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        isReposted: !prev.isReposted,
                        reposts: Math.max(0, prev.reposts + (prev.isReposted ? -1 : 1)),
                      }))
                    }
                    title="Toggle reposted highlight"
                    className="inline-flex items-center gap-1.5 transition-opacity hover:opacity-85"
                    style={{
                      color: draft.isReposted ? palette.repostActive : palette.muted,
                    }}
                  >
                    <svg viewBox="0 0 24 24" className="w-[20px] h-[20px] fill-current">
                      <path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z" />
                    </svg>
                    {draft.reposts > 0 && <span>{formatTweetCount(draft.reposts)}</span>}
                  </button>

                  {/* Like */}
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        isLiked: !prev.isLiked,
                        likes: Math.max(0, prev.likes + (prev.isLiked ? -1 : 1)),
                      }))
                    }
                    title="Toggle liked heart highlight"
                    className="inline-flex items-center gap-1.5 transition-opacity hover:opacity-85"
                    style={{
                      color: draft.isLiked ? palette.likeActive : palette.muted,
                    }}
                  >
                    <svg viewBox="0 0 24 24" className="w-[20px] h-[20px] fill-current">
                      {draft.isLiked ? (
                        <path d="M20.884 13.19c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z" />
                      ) : (
                        <path d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.479 4.82 1.074 1.97 3.257 4.27 7.129 6.61 3.87-2.34 6.052-4.64 7.126-6.61 1.111-2.04 1.03-3.7.477-4.82-.561-1.13-1.666-1.84-2.908-1.91zm4.187 7.69c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z" />
                      )}
                    </svg>
                    {draft.likes > 0 && <span>{formatTweetCount(draft.likes)}</span>}
                  </button>

                  {/* Bookmark */}
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        isBookmarked: !prev.isBookmarked,
                        bookmarks: Math.max(0, prev.bookmarks + (prev.isBookmarked ? -1 : 1)),
                      }))
                    }
                    title="Toggle bookmarked highlight"
                    className="inline-flex items-center gap-1.5 transition-opacity hover:opacity-85"
                    style={{
                      color: draft.isBookmarked ? palette.accent : palette.muted,
                    }}
                  >
                    <svg viewBox="0 0 24 24" className="w-[20px] h-[20px] fill-current">
                      {draft.isBookmarked ? (
                        <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5z" />
                      ) : (
                        <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z" />
                      )}
                    </svg>
                    {draft.bookmarks > 0 && <span>{formatTweetCount(draft.bookmarks)}</span>}
                  </button>

                  {/* Share */}
                  <div className="inline-flex items-center" style={{ color: palette.muted }}>
                    <svg viewBox="0 0 24 24" className="w-[20px] h-[20px] fill-current">
                      <path d="M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.3 3.3-1.41-1.42L12 2.59zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z" />
                    </svg>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <p className="text-[11px] text-center" style={{ color: 'var(--sw-muted)' }}>
            Tip: Click the Heart, Repost, or Bookmark icon directly on the preview to toggle active highlights before exporting.
          </p>
        </div>
      </div>
    </div>
  );
};
