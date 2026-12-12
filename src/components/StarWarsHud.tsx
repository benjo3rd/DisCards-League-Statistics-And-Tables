import React from 'react';
import type { ClubMeta, StarWarsTheme } from '../types';
import { getClubMeta } from '../utils/clubIdentity';

interface FactionCrestProps {
  theme: StarWarsTheme;
  className?: string;
}

/**
 * Official F1-style sweeping speed-mark aero emblem for the masthead & themes.
 */
export const F1SpeedMark: React.FC<{ className?: string }> = ({ className = 'w-9 h-4' }) => (
  <svg
    viewBox="0 0 92 26"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Sweeping upper aero ribbon */}
    <path
      d="M4 23L19.5 7.5C22.2 4.8 25.8 3 30 3H88L80.5 10.5H32.5C29.8 10.5 27.6 11.6 25.8 13.4L16.2 23H4Z"
      fill="currentColor"
    />
    {/* Lower inner racing lane */}
    <path
      d="M20.5 23L29.2 14.3C30.4 13.1 32 12.5 34 12.5H75.5L68.5 19.5H36.5L33 23H20.5Z"
      fill="currentColor"
      opacity="0.88"
    />
    {/* Rear trailing wing slash */}
    <path d="M62 23L77.5 7.5H89L73.5 23H62Z" fill="currentColor" />
  </svg>
);

/**
 * FIA Motorsport mood emblems rendered as crisp SVG icons.
 */
export const FactionCrest: React.FC<FactionCrestProps> = ({ theme, className = 'w-6 h-6' }) => {
  if (theme === 'empire') {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path d="M16 12V54" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        <path
          d="M20 14H50L45 36H20V14Z"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <rect x="20" y="14" width="10" height="11" fill="currentColor" />
        <rect x="30" y="25" width="10" height="11" fill="currentColor" />
        <rect x="40" y="14" width="8" height="11" fill="currentColor" />
      </svg>
    );
  }

  if (theme === 'holonet') {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M14 44C12 31 21 16 38 14C48 13 53 20 50 28C47 36 37 37 33 43C29 49 16 53 14 44Z"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="38" cy="14" r="4" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path d="M8 42L24 22H56L48 31H29L20 42H8Z" fill="currentColor" />
      <path d="M24 44L34 34H54L46 44H24Z" fill="currentColor" opacity="0.72" />
    </svg>
  );
};

interface F1LiveryBarProps {
  clubName: string;
  clubMeta?: Record<string, ClubMeta>;
  height?: number;
  className?: string;
}

/**
 * TV Broadcast Timing-Tower vertical constructor livery bar (3.5px team color accent).
 */
export const F1LiveryBar: React.FC<F1LiveryBarProps> = ({
  clubName,
  clubMeta,
  height = 18,
  className = '',
}) => {
  const clean = clubName.trim();
  if (!clean || clean === '-' || clean === '---') {
    return (
      <span
        aria-hidden="true"
        className={`inline-block w-[3.5px] rounded-[1px] shrink-0 bg-white/15 ${className}`}
        style={{ height }}
      />
    );
  }
  const meta = getClubMeta(clean, clubMeta);
  return (
    <span
      aria-hidden="true"
      className={`inline-block w-[3.5px] rounded-[1px] shrink-0 ${className}`}
      style={{
        height,
        backgroundColor: meta.primaryColor,
        boxShadow: `0 0 8px ${meta.primaryColor}45`,
      }}
    />
  );
};

interface F1PosBadgeProps {
  label: string;
  variant?: 'gold' | 'silver' | 'bronze' | 'promo' | 'drop' | 'neutral';
  className?: string;
}

/**
 * Italic bold Formula 1 TV Timing-Tower position badge (P1, P2, P3, DROP, etc.).
 */
export const F1PosBadge: React.FC<F1PosBadgeProps> = ({
  label,
  variant = 'neutral',
  className = '',
}) => {
  const variantClass =
    variant === 'gold'
      ? 'f1-pos-1'
      : variant === 'silver'
      ? 'f1-pos-2'
      : variant === 'bronze'
      ? 'f1-pos-3'
      : variant === 'promo'
      ? 'f1-pos-promo'
      : variant === 'drop'
      ? 'f1-pos-drop'
      : '';
  return <span className={`f1-pos-badge ${variantClass} ${className}`}>{label}</span>;
};

interface FactionLightBlocksProps {
  theme: StarWarsTheme;
  compact?: boolean;
}

/**
 * Angled FIA Kerb micro-rule accent.
 */
export const FactionLightBlocks: React.FC<FactionLightBlocksProps> = ({ compact = false }) => {
  return (
    <div
      aria-hidden="true"
      className="f1-kerb-strip-thin rounded-[1px]"
      style={{ width: compact ? 52 : 84 }}
    />
  );
};

interface HoloProjectorPadProps {
  themeId: StarWarsTheme;
  label: string;
  accentColor: string;
  active: boolean;
  onClick: () => void;
}

export const HoloProjectorPad: React.FC<HoloProjectorPadProps> = ({
  themeId,
  label,
  accentColor,
  active,
  onClick,
}) => {
  const shortLabel =
    themeId === 'republic' ? 'F1 Red' : themeId === 'holonet' ? 'Night' : 'Silverstone';

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={`Switch theme to ${label}`}
      aria-pressed={active}
      className="group relative flex flex-col items-center justify-center py-2 px-1.5 flex-1 rounded-[2px] border transition-colors duration-150 focus-visible:outline-none"
      style={{
        borderColor: active ? accentColor : 'rgba(255,255,255,0.12)',
        backgroundColor: active ? `${accentColor}22` : 'rgba(255,255,255,0.03)',
      }}
    >
      <span
        className="relative z-10 flex items-center justify-center transition-colors duration-150"
        style={{
          color: active ? accentColor : 'var(--sw-muted)',
        }}
      >
        <FactionCrest theme={themeId} className="w-4 h-4" />
      </span>

      <span
        className="relative z-10 mt-1 font-body text-[10px] font-semibold tracking-wide leading-none"
        style={{ color: active ? '#ffffff' : 'var(--sw-muted)' }}
      >
        {shortLabel}
      </span>
    </button>
  );
};

interface WantedStarsProps {
  stars: number;
  maxStars?: number;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

/**
 * FIA 6-Star Championship Prestige Rating indicator.
 */
export const WantedStars: React.FC<WantedStarsProps> = ({
  stars,
  maxStars = 6,
  size = 'sm',
  className = '',
}) => {
  const clamped = Math.max(0, Math.min(maxStars, Math.round(stars)));
  const px = size === 'xs' ? 13 : size === 'md' ? 18 : 15;

  return (
    <span
      className={`inline-flex items-center justify-center gap-[3px] select-none shrink-0 ${className}`}
      aria-label={`${clamped} of ${maxStars} FIA prestige stars`}
      title={`FIA Prestige Rating: ${clamped}/${maxStars} Stars`}
    >
      {Array.from({ length: maxStars }, (_, i) => {
        const lit = i < clamped;
        return (
          <svg
            key={i}
            width={px}
            height={px}
            viewBox="0 0 24 24"
            className="shrink-0 block"
            aria-hidden="true"
          >
            <path
              d="M12 2.4L14.85 8.2L21.2 9.1L16.6 13.6L17.7 19.9L12 16.9L6.3 19.9L7.4 13.6L2.8 9.1L9.15 8.2L12 2.4Z"
              fill={lit ? '#f5c542' : 'rgba(255,255,255,0.14)'}
              stroke={lit ? '#0b0c10' : 'rgba(11,12,16,0.65)'}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        );
      })}
    </span>
  );
};

interface SeasonArcGaugeProps {
  loggedSeasons: number;
  totalSeasons?: number;
  clubsCount: number;
  compact?: boolean;
}

export const SeasonArcGauge: React.FC<SeasonArcGaugeProps> = ({
  loggedSeasons,
  totalSeasons = 100,
  clubsCount,
  compact = false,
}) => {
  const ratio = Math.max(0, Math.min(1, loggedSeasons / Math.max(1, totalSeasons)));
  const r = 22;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - ratio);

  const ringSvg = (
    <svg viewBox="0 0 56 56" className="w-full h-full" aria-hidden="true">
      <circle cx="28" cy="28" r="22" fill="#11131b" stroke="rgba(255,255,255,0.12)" strokeWidth="2.5" />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke="var(--sw-primary)"
        strokeWidth="3"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        strokeLinecap="butt"
        transform="rotate(-90 28 28)"
      />
      <text
        x="28"
        y="31"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="11"
        fontWeight="700"
        fontFamily="JetBrains Mono, monospace"
      >
        {loggedSeasons}
      </text>
    </svg>
  );

  if (compact) {
    return (
      <div
        className="inline-flex items-center gap-2 px-2 py-1 rounded-[2px] bg-black/40 border border-white/15"
        title={`FIA Archive: ${loggedSeasons}/${totalSeasons} Seasons · ${clubsCount} Constructors`}
      >
        <div className="w-7 h-7 shrink-0">{ringSvg}</div>
        <div className="flex items-center gap-1.5 text-[11px] font-mono-tech pr-1 whitespace-nowrap">
          <span className="font-bold text-white">S{loggedSeasons}</span>
          <span className="text-white/35">/</span>
          <span className="text-white/75">{clubsCount} Teams</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 px-2.5 py-2.5 rounded-[2px] bg-[var(--sw-bg)]/80 border border-[var(--sw-border)]">
      <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
        {ringSvg}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className="text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--sw-muted)' }}
          >
            Seasons
          </span>
          <span className="font-mono-tech text-xs font-bold sw-num">
            {loggedSeasons}/{totalSeasons}
          </span>
        </div>
        <div className="h-px w-full bg-[var(--sw-border)]" />
        <div className="flex items-baseline justify-between gap-2">
          <span
            className="text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--sw-muted)' }}
          >
            Constructors
          </span>
          <span className="font-mono-tech text-xs font-bold sw-num">{clubsCount}</span>
        </div>
      </div>
    </div>
  );
};

interface HolonetTitleCartridgeProps {
  section: string;
  title: string;
  theme: StarWarsTheme;
}

/**
 * Authentic Formula 1 Broadcast Page Header:
 * Clean left FIA vertical crimson speed bar, single-line section eyebrow,
 * bold italic Titillium Web display headline, and subtle checkered finish accent.
 */
export const HolonetTitleCartridge: React.FC<HolonetTitleCartridgeProps> = ({
  section,
  title,
}) => {
  return (
    <div className="border-b border-white/10 pb-3 flex items-end justify-between gap-4">
      <div className="flex items-stretch gap-3 min-w-0">
        <span
          aria-hidden="true"
          className="w-1 rounded-[1px] shrink-0"
          style={{ backgroundColor: 'var(--sw-primary)' }}
        />
        <div className="min-w-0 space-y-0.5">
          <div
            className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap truncate"
            style={{ color: 'var(--sw-muted)' }}
          >
            {section}
          </div>
          <h1 className="font-f1-speed text-2xl sm:text-[28px] leading-[1.08] text-white uppercase tracking-[0.02em]">
            {title}
          </h1>
        </div>
      </div>

      {/* Subtle Checkered Finish Micro-Accent on Right Edge */}
      <div
        aria-hidden="true"
        className="hidden sm:block f1-checkered-corner w-16 h-4 opacity-50 shrink-0 rounded-[1px]"
      />
    </div>
  );
};

interface HoloStagePedestalProps {
  label?: string;
}

export const HoloStagePedestal: React.FC<HoloStagePedestalProps> = () => null;
