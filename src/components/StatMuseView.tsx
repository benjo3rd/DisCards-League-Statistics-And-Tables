import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  Copy,
  ImageDown,
  Loader2,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import type { AppState, StarWarsTheme } from '../types';
import { getClubMeta } from '../utils/clubIdentity';
import {
  buildStatMuseIndex,
  getDefaultStatMuseAnswer,
  getStatMuseSuggestions,
  pickRandomStatMusePreset,
  runStatMuseQuery,
  STATMUSE_CATEGORIES,
  type StatMuseAccentTone,
  type StatMuseAnswer,
  type StatMuseCategory,
} from '../utils/statMuseEngine';
import { exportStatMuseCardPng } from '../utils/statMuseExport';
import { ClubCrest } from './ClubCrest';
import { F1LiveryBar, F1PosBadge } from './StarWarsHud';

interface StatMuseViewProps {
  state: AppState;
  theme: StarWarsTheme;
  isMobile?: boolean;
  onInspectClub: (clubName: string) => void;
  onOpenSeasonSummary: (seasonIndex: number) => void;
}

function getToneCssVar(tone: StatMuseAccentTone | 'neutral' | undefined): string {
  switch (tone) {
    case 'gold':
      return 'var(--sw-holo)';
    case 'promo':
      return 'var(--sw-promo)';
    case 'danger':
      return 'var(--sw-danger)';
    case 'primary':
      return 'var(--sw-primary)';
    default:
      return 'rgba(226, 232, 240, 0.55)';
  }
}

export const StatMuseView: React.FC<StatMuseViewProps> = ({
  state,
  theme,
  isMobile = false,
  onInspectClub,
  onOpenSeasonSummary,
}) => {
  const index = useMemo(() => buildStatMuseIndex(state), [state]);

  const [inputValue, setInputValue] = useState('');
  const [activeQuery, setActiveQuery] = useState<string>('');
  const [recentQueries, setRecentQueries] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<StatMuseCategory | 'all'>('all');

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [exportingPng, setExportingPng] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const answerCardRef = useRef<HTMLDivElement | null>(null);

  const answer: StatMuseAnswer = useMemo(() => {
    if (!activeQuery.trim()) {
      return getDefaultStatMuseAnswer(index);
    }
    return runStatMuseQuery(index, activeQuery);
  }, [index, activeQuery]);

  const suggestions = useMemo(
    () => getStatMuseSuggestions(index, inputValue),
    [index, inputValue]
  );

  const filteredPresets = useMemo(() => {
    return index.presets.filter(
      (p) => p.hasData && (selectedCategory === 'all' || p.category === selectedCategory)
    );
  }, [index.presets, selectedCategory]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [dropdownOpen]);

  const submitQuery = (q: string, scrollToCard = false) => {
    const clean = q.trim();
    if (!clean) return;
    setActiveQuery(clean);
    setInputValue(clean);
    setDropdownOpen(false);
    setHighlightedIdx(-1);
    setRecentQueries((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())];
      return next.slice(0, 5);
    });
    if (scrollToCard) {
      window.requestAnimationFrame(() => {
        answerCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  const handleSurpriseMe = () => {
    const pick = pickRandomStatMusePreset(index, answer.id);
    if (!pick) return;
    submitQuery(pick.prompt, false);
  };

  const handleDownloadPng = async () => {
    if (exportingPng) return;
    setExportingPng(true);
    try {
      await exportStatMuseCardPng(answer, theme, state.clubMeta);
    } finally {
      setExportingPng(false);
    }
  };

  const handleCopyVerdict = async () => {
    try {
      await navigator.clipboard.writeText(answer.shareText);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2000);
    } catch {
      // Fallback copy via temporary textarea
      const ta = document.createElement('textarea');
      ta.value = answer.shareText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2000);
    }
  };

  const accentColor = getToneCssVar(answer.accentTone);
  const featuredMeta = answer.featuredClub
    ? getClubMeta(answer.featuredClub, state.clubMeta)
    : null;

  return (
    <div className="space-y-6">
      {/* 1. Command Search Stage */}
      <div className="sw-panel p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
            <span>Ask any weird, funny, or cursed stat</span>
            <span className="mx-2 opacity-40" aria-hidden="true">·</span>
            <span>{index.loggedSeasons} seasons indexed</span>
            <span className="mx-2 opacity-40" aria-hidden="true">·</span>
            <span>{index.allClubs.length} constructors</span>
          </div>
          <button
            type="button"
            onClick={handleSurpriseMe}
            className="sw-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5 shrink-0" />
            <span>Random Weird Stat</span>
          </button>
        </div>

        <div ref={searchBoxRef} className="relative">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (dropdownOpen && highlightedIdx >= 0 && suggestions[highlightedIdx]) {
                submitQuery(suggestions[highlightedIdx].query);
              } else {
                submitQuery(inputValue);
              }
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--sw-muted)' }}
              />
              <input
                type="text"
                value={inputValue}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  setDropdownOpen(true);
                  setHighlightedIdx(-1);
                }}
                onKeyDown={(e) => {
                  if (!dropdownOpen || suggestions.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setHighlightedIdx((i) => (i + 1) % suggestions.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setHighlightedIdx((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
                  } else if (e.key === 'Escape') {
                    setDropdownOpen(false);
                  }
                }}
                placeholder='Try "biggest bottlejob", "worst gd", "penalty curse", or "Club A vs Club B"...'
                aria-label="Search StatMuse archive stats"
                className="sw-input w-full pl-10 pr-9 py-2.5 text-sm font-medium"
              />
              {inputValue && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setInputValue('');
                    setHighlightedIdx(-1);
                    setDropdownOpen(true);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-white/55 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="sw-btn-primary px-5 py-2.5 text-xs whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>Ask StatMuse</span>
            </button>
          </form>

          {dropdownOpen && suggestions.length > 0 && (
            <div
              role="listbox"
              className="absolute left-0 right-0 mt-1.5 z-30 rounded-[3px] border border-white/15 shadow-2xl overflow-hidden divide-y divide-white/8"
              style={{ backgroundColor: 'var(--sw-surface-solid)' }}
            >
              {suggestions.map((sug, i) => {
                const active = i === highlightedIdx;
                return (
                  <button
                    key={`${sug.kind}_${sug.query}`}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => setHighlightedIdx(i)}
                    onClick={() => submitQuery(sug.query)}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left text-xs transition-colors ${
                      active ? 'bg-white/10 text-white' : 'text-white/85 hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="truncate font-medium">{sug.label}</span>
                    <span
                      className="font-mono-tech text-[11px] tabular-nums shrink-0"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      {sug.meta}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {recentQueries.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-0.5">
            <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
              Recent:
            </span>
            {recentQueries.map((rq) => (
              <button
                key={rq}
                type="button"
                onClick={() => submitQuery(rq)}
                className="text-white/75 hover:text-white underline-offset-4 hover:underline transition-colors truncate max-w-[260px]"
              >
                {rq}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Signature StatMuse Headline Answer Card */}
      <div ref={answerCardRef} className="sw-panel overflow-hidden">
        <div
          aria-hidden="true"
          className={answer.accentTone === 'primary' ? 'f1-kerb-strip w-full' : 'h-[4px] w-full'}
          style={answer.accentTone !== 'primary' ? { backgroundColor: accentColor } : undefined}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch divide-y lg:divide-y-0 lg:divide-x divide-white/10">
          {/* Left Zone: Verdict, Crest, Giant Tabular Stat, Actions */}
          <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              {/* Unboxed Metadata Kicker */}
              <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px]">
                <span style={{ color: accentColor }} className="font-bold">
                  StatMuse
                </span>
                <span className="opacity-35" aria-hidden="true">·</span>
                <span style={{ color: 'var(--sw-muted)' }}>{answer.categoryLabel}</span>
                {answer.query && (
                  <>
                    <span className="opacity-35" aria-hidden="true">·</span>
                    <span className="text-white/70 truncate max-w-[340px]">
                      “{answer.query}”
                    </span>
                  </>
                )}
              </div>

              {/* Featured Club Crest / Dual Rivalry Lockup */}
              {answer.featuredClub && (
                <div className="flex items-center gap-3.5 flex-wrap">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <F1LiveryBar
                      clubName={answer.featuredClub}
                      clubMeta={state.clubMeta}
                      height={44}
                    />
                    <button
                      type="button"
                      onClick={() => onInspectClub(answer.featuredClub!)}
                      className="group flex items-center gap-3 text-left min-w-0"
                    >
                      <ClubCrest
                        name={answer.featuredClub}
                        clubMeta={state.clubMeta}
                        size={isMobile ? 42 : 52}
                      />
                      <div className="min-w-0">
                        <div className="font-f1-speed text-xl sm:text-2xl uppercase text-white group-hover:underline truncate">
                          {answer.featuredClub}
                        </div>
                        {featuredMeta && !answer.secondaryClub && (
                          <div
                            className="font-mono-tech text-[11px]"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            {featuredMeta.planet}
                          </div>
                        )}
                      </div>
                    </button>
                  </div>

                  {answer.secondaryClub && (
                    <>
                      <span
                        className="font-mono-tech text-xs font-bold px-1"
                        style={{ color: 'var(--sw-muted)' }}
                      >
                        vs
                      </span>
                      <button
                        type="button"
                        onClick={() => onInspectClub(answer.secondaryClub!)}
                        className="group flex items-center gap-2.5 text-left min-w-0"
                      >
                        <ClubCrest
                          name={answer.secondaryClub}
                          clubMeta={state.clubMeta}
                          size={isMobile ? 36 : 42}
                        />
                        <span className="font-f1-speed text-lg sm:text-xl uppercase text-white/90 group-hover:text-white group-hover:underline truncate">
                          {answer.secondaryClub}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Oversized Tabular Hero Number + Banter Headline */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span
                    className="font-f1-speed tabular-nums text-5xl sm:text-6xl leading-none tracking-tight"
                    style={{ color: accentColor }}
                  >
                    {answer.heroValue}
                  </span>
                  <span className="text-sm sm:text-base font-semibold text-white/90">
                    {answer.heroLabel}
                  </span>
                </div>

                <h2
                  className="text-lg sm:text-2xl font-bold text-white leading-snug max-w-2xl"
                  style={{ textWrap: 'balance' }}
                >
                  {answer.banterHeadline}
                </h2>
              </div>

              <p
                className="font-mono-tech text-xs leading-relaxed"
                style={{ color: 'var(--sw-muted)' }}
              >
                {answer.proofLine}
              </p>
            </div>

            {/* Action Strip */}
            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exportingPng}
                onClick={() => void handleDownloadPng()}
                className="sw-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap disabled:opacity-60"
              >
                {exportingPng ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <ImageDown className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{exportingPng ? 'Rendering PNG...' : 'Download PNG Card'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyVerdict()}
                className="sw-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs whitespace-nowrap"
              >
                {copiedText ? (
                  <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sw-promo)' }} />
                ) : (
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{copiedText ? 'Copied Receipt' : 'Copy Verdict'}</span>
              </button>

              {answer.featuredClub && (
                <button
                  type="button"
                  onClick={() => onInspectClub(answer.featuredClub!)}
                  className="sw-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs whitespace-nowrap"
                >
                  <span>Open Dossier</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}

              {answer.featuredSeasonIndex !== undefined && (
                <button
                  type="button"
                  onClick={() => onOpenSeasonSummary(answer.featuredSeasonIndex!)}
                  className="sw-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs whitespace-nowrap"
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>Season {answer.featuredSeasonIndex + 1}</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Zone: Inline Chart Visualization */}
          <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-center bg-black/20">
            {answer.chart?.type === 'bars' && answer.chart.items.length > 0 ? (
              <div className="space-y-3.5">
                <div
                  className="font-mono-tech text-[11px] uppercase tracking-wider"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  {answer.chart.title || 'Top Leaders'}
                </div>

                <div className="space-y-2.5">
                  {(() => {
                    const maxVal = Math.max(
                      1,
                      ...answer.chart.items.map((it) => Math.abs(it.value))
                    );
                    return answer.chart.items.map((item, idx) => {
                      const pct = Math.max(6, (Math.abs(item.value) / maxVal) * 100);
                      const barColor =
                        idx === 0
                          ? accentColor
                          : item.club
                          ? getClubMeta(item.club, state.clubMeta).primaryColor
                          : getToneCssVar(item.tone);

                      return (
                        <div key={`${item.label}_${idx}`} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs font-mono-tech tabular-nums">
                            {item.club ? (
                              <button
                                type="button"
                                onClick={() => onInspectClub(item.club!)}
                                className="flex items-center gap-2 min-w-0 text-left hover:underline"
                              >
                                <span
                                  className="w-4 text-right shrink-0"
                                  style={{ color: 'var(--sw-muted)' }}
                                >
                                  {idx + 1}.
                                </span>
                                <span
                                  className={`truncate ${
                                    idx === 0 ? 'font-bold text-white' : 'text-white/85'
                                  }`}
                                >
                                  {item.label}
                                </span>
                              </button>
                            ) : (
                              <span
                                className={`truncate ${
                                  idx === 0 ? 'font-bold text-white' : 'text-white/85'
                                }`}
                              >
                                {idx + 1}. {item.label}
                              </span>
                            )}
                            <span
                              className="font-bold shrink-0"
                              style={{ color: idx === 0 ? accentColor : '#ffffff' }}
                            >
                              {item.displayValue}
                            </span>
                          </div>
                          <div className="h-2.5 w-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full transition-all duration-200"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: barColor,
                              }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            ) : answer.chart?.type === 'split' ? (
              <div className="space-y-4">
                <div
                  className="font-mono-tech text-[11px] uppercase tracking-wider"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  {answer.chart.title || 'Head-to-Head Split'}
                </div>

                {(() => {
                  const total = Math.max(
                    1,
                    answer.chart.leftValue + answer.chart.rightValue
                  );
                  const leftPct = Math.round((answer.chart.leftValue / total) * 100);
                  const rightPct = 100 - leftPct;
                  const leftColor = answer.chart.leftClub
                    ? getClubMeta(answer.chart.leftClub, state.clubMeta).primaryColor
                    : 'var(--sw-primary)';
                  const rightColor = answer.chart.rightClub
                    ? getClubMeta(answer.chart.rightClub, state.clubMeta).primaryColor
                    : 'rgba(255,255,255,0.35)';

                  return (
                    <div className="space-y-3">
                      <div className="flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-f1-speed text-3xl tabular-nums text-white leading-none">
                            {answer.chart.leftValue}
                          </div>
                          <div className="font-mono-tech text-xs font-bold text-white/85 truncate mt-1">
                            {answer.chart.leftLabel}
                          </div>
                          <div
                            className="font-mono-tech text-[11px] tabular-nums"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            {leftPct}% share
                          </div>
                        </div>

                        <div className="text-right min-w-0">
                          <div className="font-f1-speed text-3xl tabular-nums text-white leading-none">
                            {answer.chart.rightValue}
                          </div>
                          <div className="font-mono-tech text-xs font-bold text-white/85 truncate mt-1">
                            {answer.chart.rightLabel}
                          </div>
                          <div
                            className="font-mono-tech text-[11px] tabular-nums"
                            style={{ color: 'var(--sw-muted)' }}
                          >
                            {rightPct}% share
                          </div>
                        </div>
                      </div>

                      <div className="h-4 w-full flex gap-1 bg-white/[0.06] overflow-hidden">
                        <div
                          className="h-full transition-all duration-200"
                          style={{ width: `${leftPct}%`, backgroundColor: leftColor }}
                        />
                        <div
                          className="h-full transition-all duration-200"
                          style={{ width: `${rightPct}%`, backgroundColor: rightColor }}
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div className="space-y-3">
                <div
                  className="font-mono-tech text-[11px] uppercase tracking-wider"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  Suggested Queries
                </div>
                <div className="space-y-1.5">
                  {answer.relatedQueries.map((rq) => (
                    <button
                      key={rq}
                      type="button"
                      onClick={() => submitQuery(rq)}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-white/85 hover:text-white bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 transition-colors flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{rq}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Related Follow-up Links */}
        {answer.relatedQueries.length > 0 && !answer.isFallback && (
          <div className="px-5 py-3 border-t border-white/10 f1-carbon-weave flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
              Dig deeper:
            </span>
            {answer.relatedQueries.map((rq) => (
              <button
                key={rq}
                type="button"
                onClick={() => submitQuery(rq)}
                className="text-white/80 hover:text-white underline-offset-4 hover:underline transition-colors text-left"
              >
                {rq}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. Supporting Breakdown Timing Tower */}
      {answer.rows.length > 0 && answer.columns.length > 0 && (
        <div className="sw-panel overflow-hidden">
          <div className="f1-carbon-weave px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2">
            <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-white">
              Archive Receipts Breakdown
            </span>
            <span className="font-mono-tech text-[11px]" style={{ color: 'var(--sw-muted)' }}>
              Top {answer.rows.length} entries · Click any constructor or season to inspect
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="f1-timing-table w-full border-collapse font-mono-tech text-xs tabular-nums">
              <thead>
                <tr className="border-b border-white/12 text-[11px]">
                  {answer.rows.some((r) => r.rank !== undefined) && (
                    <th
                      className="py-2.5 px-3 w-12 text-center"
                      style={{ color: 'var(--sw-primary)' }}
                    >
                      POS
                    </th>
                  )}
                  {answer.columns.map((col) => (
                    <th
                      key={col.key}
                      className={`py-2.5 px-3 whitespace-nowrap ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                      }`}
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      {col.label.toUpperCase()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sw-dim)]">
                {answer.rows.map((row, idx) => {
                  const hasRank = answer.rows.some((r) => r.rank !== undefined);
                  const badgeVariant =
                    row.rank === 1
                      ? answer.accentTone === 'danger'
                        ? 'drop'
                        : 'gold'
                      : row.rank === 2
                      ? 'silver'
                      : row.rank === 3
                      ? 'bronze'
                      : 'neutral';

                  return (
                    <tr
                      key={idx}
                      style={{
                        backgroundColor: row.highlight
                          ? 'rgba(255, 255, 255, 0.04)'
                          : undefined,
                      }}
                    >
                      {hasRank && (
                        <td className="py-2.5 px-3 text-center">
                          {row.rank !== undefined ? (
                            <F1PosBadge label={`P${row.rank}`} variant={badgeVariant} />
                          ) : null}
                        </td>
                      )}

                      {answer.columns.map((col) => {
                        const rawVal = row.cells[col.key] ?? '—';
                        const strVal = String(rawVal);
                        const alignCls =
                          col.align === 'right'
                            ? 'text-right'
                            : col.align === 'center'
                            ? 'text-center'
                            : 'text-left';

                        const isPrimaryClubCol =
                          row.club &&
                          strVal === row.club &&
                          ['club', 'winner', 'champ', 'leader'].includes(col.key);

                        const isSecondaryClubCol =
                          row.secondaryClub &&
                          strVal === row.secondaryClub &&
                          ['loser', 'runner'].includes(col.key);

                        const isSeasonCol =
                          col.key === 'szn' && row.seasonIndex !== undefined;

                        if (isPrimaryClubCol && row.club) {
                          return (
                            <td key={col.key} className={`py-2.5 px-3 ${alignCls}`}>
                              <button
                                type="button"
                                onClick={() => onInspectClub(row.club!)}
                                className="group inline-flex items-center gap-2 text-left min-w-0"
                              >
                                <F1LiveryBar
                                  clubName={row.club}
                                  clubMeta={state.clubMeta}
                                  height={20}
                                />
                                <ClubCrest
                                  name={row.club}
                                  clubMeta={state.clubMeta}
                                  size={20}
                                />
                                <span className="font-bold text-white group-hover:underline uppercase truncate max-w-[220px]">
                                  {row.club}
                                </span>
                              </button>
                            </td>
                          );
                        }

                        if (isSecondaryClubCol && row.secondaryClub) {
                          return (
                            <td key={col.key} className={`py-2.5 px-3 ${alignCls}`}>
                              <button
                                type="button"
                                onClick={() => onInspectClub(row.secondaryClub!)}
                                className="group inline-flex items-center gap-2 text-left min-w-0"
                              >
                                <ClubCrest
                                  name={row.secondaryClub}
                                  clubMeta={state.clubMeta}
                                  size={18}
                                />
                                <span className="text-white/85 group-hover:text-white group-hover:underline uppercase truncate max-w-[200px]">
                                  {row.secondaryClub}
                                </span>
                              </button>
                            </td>
                          );
                        }

                        if (isSeasonCol && row.seasonIndex !== undefined) {
                          return (
                            <td key={col.key} className={`py-2.5 px-3 ${alignCls}`}>
                              <button
                                type="button"
                                onClick={() => onOpenSeasonSummary(row.seasonIndex!)}
                                className="font-bold hover:underline"
                                style={{ color: 'var(--sw-primary)' }}
                              >
                                {strVal}
                              </button>
                            </td>
                          );
                        }

                        return (
                          <td
                            key={col.key}
                            className={`py-2.5 px-3 ${alignCls} ${
                              row.highlight ? 'text-white font-semibold' : 'text-white/85'
                            }`}
                          >
                            {strVal}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. Curated Weird & Funny Stats Quick-Pick Feed */}
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold uppercase tracking-wide text-white">
              Weird & Funny Stats Feed
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--sw-muted)' }}>
              Click any receipt below to pull the full StatMuse card and group-chat PNG.
            </p>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full p-1 bg-black/30 border border-white/10 rounded-[3px]">
            {STATMUSE_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-[2px] transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--sw-primary)] text-white font-bold'
                      : 'text-white/70 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredPresets.map((preset) => {
            const isCurrent = answer.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => submitQuery(preset.prompt, true)}
                className={`text-left p-4 rounded-[3px] border transition-colors flex flex-col justify-between gap-3 ${
                  isCurrent
                    ? 'border-[var(--sw-primary)] bg-white/[0.06]'
                    : 'border-white/10 bg-[var(--sw-panel)] hover:border-white/30 hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-white uppercase tracking-wide">
                      {preset.shortTitle}
                    </div>
                    <div
                      className="text-xs mt-0.5 line-clamp-2"
                      style={{ color: 'var(--sw-muted)' }}
                    >
                      {preset.prompt}
                    </div>
                  </div>
                  <span
                    className="font-f1-speed tabular-nums text-lg leading-none shrink-0"
                    style={{
                      color:
                        preset.category === 'bottlejobs'
                          ? 'var(--sw-danger)'
                          : preset.category === 'streaks' || preset.category === 'cups'
                          ? 'var(--sw-holo)'
                          : 'var(--sw-primary)',
                    }}
                  >
                    {preset.previewValue}
                  </span>
                </div>

                <div
                  className="pt-2.5 border-t border-white/8 flex items-center justify-between gap-2 font-mono-tech text-[11px]"
                  style={{ color: 'var(--sw-muted)' }}
                >
                  <span className="truncate text-white/80">{preset.previewSub}</span>
                  <span className="shrink-0 opacity-75">Open →</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
