import React from 'react';
import type { StarWarsTheme } from '../types';

interface FactionCrestProps {
  theme: StarWarsTheme;
  className?: string;
}

/**
 * Vice City / Leonida mood emblems rendered as crisp SVG icons:
 * - republic (Vice Sunset): Tropical Sunset Palm & Ocean Horizon
 * - holonet (Neon Midnight): Miami Neon Moon & Wave
 * - empire (Leonida Gold): Starfish Island Crown Star
 */
export const FactionCrest: React.FC<FactionCrestProps> = ({ theme, className = 'w-6 h-6' }) => {
  if (theme === 'empire') {
    // Leonida Gold — Five-point Starfish Island Crown Star
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M32 7L38.8 22.8L56 24.4L43 35.8L46.8 52.8L32 43.8L17.2 52.8L21 35.8L8 24.4L25.2 22.8L32 7Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="32" r="5" fill="var(--sw-bg)" opacity="0.55" />
      </svg>
    );
  }

  if (theme === 'holonet') {
    // Neon Midnight — Crescent & Ocean Wave
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M37 10C24 11 14 21.5 14 34.5C14 44.5 20.4 53 29.4 56C24.4 50.5 23 42.5 26 35C29.5 26.2 38.2 21.4 47.4 22.2C44.8 15 41.2 11.4 37 10Z"
          fill="currentColor"
        />
        <path
          d="M35 45C40 42 45 42 50 45C53 46.8 56 46.8 58 45.5"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle cx="48" cy="16" r="3" fill="currentColor" />
      </svg>
    );
  }

  // Vice Sunset — Rising Sun & Palm Silhouette
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="34" r="20" fill="currentColor" opacity="0.28" />
      <path d="M12 36H52" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16 42H48" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
      <path d="M22 48H42" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
      <path
        d="M32 52C32 41 33 32 36 24C29 24 23 26 18 30C22 23 28 20 35 20C30 16 25 14 19 14C26 11 33 13 38 18C39 13 42 9 46 7C44 12 43 16 41 20C47 17 52 18 56 21C50 21 45 23 41 26C46 27 50 30 53 34C48 32 44 30 39 30C37 36 36 44 36 52H32Z"
        fill="currentColor"
      />
    </svg>
  );
};

interface FactionLightBlocksProps {
  theme: StarWarsTheme;
  compact?: boolean;
}

/**
 * Subtle Vice City sunset gradient accent bar (no fake telemetry).
 */
export const FactionLightBlocks: React.FC<FactionLightBlocksProps> = ({
  theme,
  compact = false,
}) => {
  const gradient =
    theme === 'holonet'
      ? 'linear-gradient(90deg, #ff2e97 0%, #b936ff 50%, #00e5ff 100%)'
      : theme === 'empire'
      ? 'linear-gradient(90deg, #ffd166 0%, #ff9f43 52%, #22e58b 100%)'
      : 'linear-gradient(90deg, #ff9468 0%, #ff4fa3 52%, #ffd166 100%)';

  return (
    <div
      aria-hidden="true"
      className="inline-flex items-center gap-1.5"
    >
      <span
        style={{
          width: compact ? 42 : 64,
          height: compact ? 4 : 5,
          borderRadius: 999,
          background: gradient,
          boxShadow: '0 0 10px var(--sw-glow-soft)',
        }}
      />
      <span
        style={{
          width: compact ? 8 : 10,
          height: compact ? 4 : 5,
          borderRadius: 999,
          background: 'var(--sw-secondary)',
          opacity: 0.85,
        }}
      />
    </div>
  );
};

interface HoloProjectorPadProps {
  themeId: StarWarsTheme;
  label: string;
  accentColor: string;
  active: boolean;
  onClick: () => void;
}

/**
 * Clean GTA 6 Mood Selector pad (Sunset / Midnight / Gold).
 */
export const HoloProjectorPad: React.FC<HoloProjectorPadProps> = ({
  themeId,
  label,
  accentColor,
  active,
  onClick,
}) => {
  const shortLabel =
    themeId === 'republic' ? 'Sunset' : themeId === 'holonet' ? 'Midnight' : 'Gold';

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={`Switch theme to ${label}`}
      aria-pressed={active}
      className="group relative flex flex-col items-center justify-center py-2 px-1.5 flex-1 rounded-lg border transition-all duration-150 hover:scale-[1.03] focus-visible:outline-none"
      style={{
        borderColor: active ? accentColor : 'rgba(255,255,255,0.08)',
        backgroundColor: active ? `${accentColor}1f` : 'rgba(255,255,255,0.03)',
        boxShadow: active ? `0 0 14px ${accentColor}38` : 'none',
      }}
    >
      <span
        className="relative z-10 flex items-center justify-center transition-all duration-150"
        style={{
          color: active ? accentColor : 'var(--sw-muted)',
          filter: active ? `drop-shadow(0 0 8px ${accentColor})` : 'none',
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
 * Classic Vice City 6-Star Wanted Level indicator.
 * Lit stars shine crisp white with dark contour; unlit stars stay muted translucent.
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
      aria-label={`${clamped} of ${maxStars} infamy stars`}
      title={`Infamy Rating: ${clamped}/${maxStars} Stars`}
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
            style={{
              filter: lit ? 'drop-shadow(0 1px 3px rgba(255, 209, 102, 0.45))' : undefined,
            }}
          >
            <path
              d="M12 2.4L14.85 8.2L21.2 9.1L16.6 13.6L17.7 19.9L12 16.9L6.3 19.9L7.4 13.6L2.8 9.1L9.15 8.2L12 2.4Z"
              fill={lit ? '#ffffff' : 'rgba(255,255,255,0.16)'}
              stroke={lit ? '#0d091c' : 'rgba(13,9,28,0.55)'}
              strokeWidth="1.75"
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

/**
 * Circular GTA 6 Vice City Radar Minimap widget displaying real logged seasons (0-100) and club count.
 * Inspired by the attached reference's pink-ringed circular Radar Map with Ocean Beach streets and blips.
 */
export const SeasonArcGauge: React.FC<SeasonArcGaugeProps> = ({
  loggedSeasons,
  totalSeasons = 100,
  clubsCount,
  compact = false,
}) => {
  const ratio = Math.max(0, Math.min(1, loggedSeasons / Math.max(1, totalSeasons)));
  const r = 24;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - ratio);

  const radarSvg = (
    <svg viewBox="0 0 56 56" className="w-full h-full" aria-hidden="true">
      <defs>
        <clipPath id={compact ? 'vc-radar-clip-sm' : 'vc-radar-clip'}>
          <circle cx="28" cy="28" r="22" />
        </clipPath>
      </defs>

      {/* Minimap Ocean / Vice Beach street base */}
      <circle cx="28" cy="28" r="22" fill="#2c334a" />
      <g clipPath={`url(#${compact ? 'vc-radar-clip-sm' : 'vc-radar-clip'})`}>
        <path d="M40 4 L56 4 L56 56 L36 56 C41 42 42 22 40 4 Z" fill="#4672a8" opacity="0.65" />
        <path d="M6 20 L48 16" stroke="rgba(255,255,255,0.45)" strokeWidth="2.6" />
        <path d="M8 36 L44 33" stroke="rgba(255,255,255,0.34)" strokeWidth="2" />
        <path d="M22 6 L18 52" stroke="rgba(255,255,255,0.45)" strokeWidth="2.6" />
        <path d="M35 6 L31 52" stroke="rgba(255,255,255,0.28)" strokeWidth="1.8" />
        <circle cx="30" cy="25" r="8" fill="#ff4d6d" opacity="0.28" />
        <circle cx="27" cy="23" r="1.5" fill="#ff4d6d" stroke="#100b1e" strokeWidth="0.6" />
        <circle cx="32" cy="22" r="1.5" fill="#ff4d6d" stroke="#100b1e" strokeWidth="0.6" />
        <circle cx="31" cy="27" r="1.5" fill="#ffd166" stroke="#100b1e" strokeWidth="0.6" />
        <polygon points="24,27 21,34 24,32.5 27,34" fill="#ffffff" stroke="#0d091c" strokeWidth="0.9" />
      </g>

      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke="rgba(255, 255, 255, 0.18)"
        strokeWidth="2.5"
      />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke="var(--sw-holo)"
        strokeWidth="2.8"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        strokeLinecap="round"
        transform="rotate(-90 28 28)"
        style={{ filter: 'drop-shadow(0 0 4px var(--sw-holo-glow))' }}
      />
      <circle cx="28" cy="51.5" r="3.6" fill="#0d091c" stroke="var(--sw-holo)" strokeWidth="0.8" />
      <text
        x="28"
        y="53.3"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="5"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        N
      </text>
    </svg>
  );

  if (compact) {
    return (
      <div
        className="inline-flex items-center gap-2 px-2 py-1 rounded-full bg-black/30 border border-white/15"
        title={`Vice City Radar: ${loggedSeasons}/${totalSeasons} Seasons Logged · ${clubsCount} Clubs`}
      >
        <div className="w-7 h-7 shrink-0">{radarSvg}</div>
        <div className="flex items-center gap-1.5 text-[11px] font-mono-tech pr-1 whitespace-nowrap">
          <span className="font-bold text-white">S{loggedSeasons}</span>
          <span className="text-white/35">/</span>
          <span className="text-white/75">{clubsCount} Clubs</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 px-2.5 py-2.5 rounded-xl bg-[var(--sw-bg)]/75 border border-[var(--sw-border)]">
      <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
        {radarSvg}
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
            Clubs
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
 * Authentic GTA 6 Menu Section Header:
 * Tall Barlow Condensed uppercase heading with quiet right-aligned context label
 * and crisp full-width hairline divider underneath.
 */
export const HolonetTitleCartridge: React.FC<HolonetTitleCartridgeProps> = ({
  section,
  title,
}) => {
  return (
    <div className="w-full pb-2 border-b border-white/18 flex flex-wrap items-baseline justify-between gap-3">
      <h1 className="font-display text-xl sm:text-2xl tracking-[0.04em] leading-none text-white uppercase">
        {title}
      </h1>
      <span
        className="text-xs font-medium tracking-wide"
        style={{ color: 'var(--sw-muted)' }}
      >
        {section}
      </span>
    </div>
  );
};

interface HoloStagePedestalProps {
  label?: string;
}

/**
 * Intentionally minimal spacer (replaces noisy neon pedestal underlines for a clean Vice City UI).
 */
export const HoloStagePedestal: React.FC<HoloStagePedestalProps> = () => null;
