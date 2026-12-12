import React from 'react';
import type { StarWarsTheme } from '../types';

interface FactionCrestProps {
  theme: StarWarsTheme;
  className?: string;
}

/**
 * FIA Motorsport mood emblems rendered as crisp SVG icons:
 * - republic (Carbon Scarlet): Sweeping F1 Aero Wing
 * - holonet (Night Circuit): Floodlight Circuit Loop
 * - empire (Silverstone Slate): Checkered Finish Flag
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

interface FactionLightBlocksProps {
  theme: StarWarsTheme;
  compact?: boolean;
}

/**
 * Crisp F1 broadcast accent rule (no fake telemetry).
 */
export const FactionLightBlocks: React.FC<FactionLightBlocksProps> = ({
  theme,
  compact = false,
}) => {
  const gradient =
    theme === 'holonet'
      ? 'linear-gradient(90deg, #22d3ee 0%, #38bdf8 60%, #f59e0b 100%)'
      : theme === 'empire'
      ? 'linear-gradient(90deg, #10b981 0%, #34d399 60%, #f5c542 100%)'
      : 'linear-gradient(90deg, #e10600 0%, #ff3b30 65%, #f5c542 100%)';

  return (
    <div aria-hidden="true" className="inline-flex items-center gap-1.5">
      <span
        style={{
          width: compact ? 42 : 64,
          height: compact ? 3 : 4,
          borderRadius: 1,
          background: gradient,
        }}
      />
      <span
        style={{
          width: compact ? 8 : 10,
          height: compact ? 3 : 4,
          borderRadius: 1,
          background: 'rgba(255,255,255,0.45)',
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

export const HoloProjectorPad: React.FC<HoloProjectorPadProps> = ({
  themeId,
  label,
  accentColor,
  active,
  onClick,
}) => {
  const shortLabel =
    themeId === 'republic' ? 'Carbon' : themeId === 'holonet' ? 'Night' : 'Slate';

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={`Switch theme to ${label}`}
      aria-pressed={active}
      className="group relative flex flex-col items-center justify-center py-2 px-1.5 flex-1 rounded-[2px] border transition-colors duration-150 focus-visible:outline-none"
      style={{
        borderColor: active ? accentColor : 'rgba(255,255,255,0.1)',
        backgroundColor: active ? `${accentColor}1c` : 'rgba(255,255,255,0.03)',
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
 * Lit stars gleam Championship Gold with crisp dark contour; unlit stars stay subdued carbon.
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

/**
 * Minimal F1 Circuit Sector Progress Ring displaying real logged seasons (0-100) and constructors count.
 */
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
 * F1 Broadcast Section Header:
 * Crisp Titillium Web display headline with quiet right-aligned championship context
 * and subtle FIA scarlet-to-titanium bottom divider.
 */
export const HolonetTitleCartridge: React.FC<HolonetTitleCartridgeProps> = ({
  section,
  title,
}) => {
  return (
    <div className="w-full pb-2.5 border-b border-white/12 flex flex-wrap items-baseline justify-between gap-3 relative">
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          aria-hidden="true"
          className="w-1.5 h-5 rounded-[1px] shrink-0"
          style={{ backgroundColor: 'var(--sw-primary)' }}
        />
        <h1 className="font-display text-xl sm:text-2xl tracking-[0.03em] leading-none text-white uppercase">
          {title}
        </h1>
      </div>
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

export const HoloStagePedestal: React.FC<HoloStagePedestalProps> = () => null;
