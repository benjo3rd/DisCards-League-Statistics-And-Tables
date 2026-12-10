import React, { useId } from 'react';
import type { TrophyCompetitionId } from '../utils/analytics';

export interface TrophyVisualSpec {
  id: TrophyCompetitionId;
  label: string;
  shortLabel: string;
  subtitle: string;
  accentColor: string;
  plaqueBg: string;
  plaqueText: string;
  plaqueBorder: string;
}

export const TROPHY_SPECS: Record<TrophyCompetitionId, TrophyVisualSpec> = {
  heist: {
    id: 'heist',
    label: 'Leonida State Heist',
    shortLabel: 'HEIST',
    subtitle: 'Continental Cup · +$6M',
    accentColor: '#f5d061',
    plaqueBg: 'rgba(245, 208, 97, 0.16)',
    plaqueText: '#fde68a',
    plaqueBorder: 'rgba(245, 208, 97, 0.55)',
  },
  elite: {
    id: 'elite',
    label: 'Vice City Elite Division',
    shortLabel: 'VC ELITE',
    subtitle: 'Top Flight Title · +$5M',
    accentColor: '#f0abfc',
    plaqueBg: 'rgba(240, 171, 252, 0.16)',
    plaqueText: '#f5d0fe',
    plaqueBorder: 'rgba(240, 171, 252, 0.55)',
  },
  sprunk: {
    id: 'sprunk',
    label: 'Sprunk Cup',
    shortLabel: 'SPRUNK',
    subtitle: 'Domestic Cup · +$3M',
    accentColor: '#5ef2b3',
    plaqueBg: 'rgba(94, 242, 179, 0.15)',
    plaqueText: '#86f9c6',
    plaqueBorder: 'rgba(94, 242, 179, 0.5)',
  },
  gellhorn: {
    id: 'gellhorn',
    label: 'Port Gellhorn Regional',
    shortLabel: 'GELLHORN',
    subtitle: 'Regional Division · +$1M',
    accentColor: '#d8a47f',
    plaqueBg: 'rgba(216, 164, 127, 0.16)',
    plaqueText: '#f3d0b5',
    plaqueBorder: 'rgba(216, 164, 127, 0.5)',
  },
};

interface TrophyArtworkProps {
  competitionId: TrophyCompetitionId;
  seasonLabel?: string;
  size?: number;
  dimmed?: boolean;
  className?: string;
}

/**
 * Bespoke metallic vector trophy illustrations for each Leonida competition:
 * - heist    : Platinum & Gold Big-Eared Continental Chalice
 * - elite    : 24k Gold Sovereign Crown Cup with Laurel Arms
 * - sprunk   : Brushed Silver & Sprunk-Mint Ribbed Art Deco Urn
 * - gellhorn : Brushed Bronze-Gold Octagonal Championship Shield / Plate
 */
export const TrophyArtwork: React.FC<TrophyArtworkProps> = ({
  competitionId,
  seasonLabel,
  size = 92,
  dimmed = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');

  const width = Math.round(size * 0.88);
  const height = size;

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 88 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${dimmed ? 'opacity-25 grayscale' : ''} ${className}`}
      aria-hidden="true"
    >
      <defs>
        {/* Platinum / Silver-Gold for Leonida State Heist */}
        <linearGradient id={`heist-metal-${uid}`} x1="18" y1="8" x2="70" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="28%" stopColor="#e6ecf5" />
          <stop offset="56%" stopColor="#9aa7bc" />
          <stop offset="82%" stopColor="#f3f6fb" />
          <stop offset="100%" stopColor="#69758a" />
        </linearGradient>
        <linearGradient id={`heist-gold-${uid}`} x1="26" y1="10" x2="62" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff3b0" />
          <stop offset="45%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>

        {/* 24k Sovereign Gold for Vice City Elite */}
        <linearGradient id={`elite-gold-${uid}`} x1="18" y1="6" x2="70" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fffbeb" />
          <stop offset="24%" stopColor="#fcd34d" />
          <stop offset="54%" stopColor="#d97706" />
          <stop offset="80%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
        <linearGradient id={`elite-orchid-${uid}`} x1="34" y1="26" x2="54" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5d0fe" />
          <stop offset="55%" stopColor="#c026d3" />
          <stop offset="100%" stopColor="#581c87" />
        </linearGradient>

        {/* Brushed Silver & Mint for Sprunk Cup */}
        <linearGradient id={`sprunk-silver-${uid}`} x1="20" y1="10" x2="68" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="32%" stopColor="#cbd5e1" />
          <stop offset="60%" stopColor="#64748b" />
          <stop offset="85%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id={`sprunk-mint-${uid}`} x1="32" y1="22" x2="56" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a7f3d0" />
          <stop offset="50%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>

        {/* Burnished Bronze-Gold for Port Gellhorn Regional */}
        <linearGradient id={`gellhorn-bronze-${uid}`} x1="16" y1="10" x2="72" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffedd5" />
          <stop offset="28%" stopColor="#e2a878" />
          <stop offset="58%" stopColor="#9a5b32" />
          <stop offset="82%" stopColor="#f0c49a" />
          <stop offset="100%" stopColor="#5c3018" />
        </linearGradient>

        {/* Dark Obsidian Plinth */}
        <linearGradient id={`plinth-${uid}`} x1="20" y1="74" x2="68" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#362447" />
          <stop offset="50%" stopColor="#1b1026" />
          <stop offset="100%" stopColor="#0e0714" />
        </linearGradient>
      </defs>

      {/* Soft contact shadow on shelf */}
      <ellipse cx="44" cy="95.5" rx="26" ry="3.2" fill="rgba(0,0,0,0.45)" />

      {/* =================================================================
          1. LEONIDA STATE HEIST — BIG-EARED CONTINENTAL CHALICE
         ================================================================= */}
      {competitionId === 'heist' && (
        <g>
          {/* Sweeping Big-Ear Handles */}
          <path
            d="M27 22 C11 19 8 36 16 46 C20 51 27 51 31 48"
            stroke={`url(#heist-metal-${uid})`}
            strokeWidth="4.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M61 22 C77 19 80 36 72 46 C68 51 61 51 57 48"
            stroke={`url(#heist-metal-${uid})`}
            strokeWidth="4.5"
            strokeLinecap="round"
            fill="none"
          />
          {/* Inner handle glint */}
          <path
            d="M26 24 C14 22 12 36 18 44"
            stroke="rgba(255,255,255,0.65)"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M62 24 C74 22 76 36 70 44"
            stroke="rgba(255,255,255,0.65)"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
          />

          {/* Main Chalice Amphora Body */}
          <path
            d="M24 14 H64 L59 42 C57 52 51 58 44 60 C37 58 31 52 29 42 L24 14 Z"
            fill={`url(#heist-metal-${uid})`}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.9"
          />
          {/* Top Rim Crown Band */}
          <rect x="22" y="10.5" width="44" height="4.5" rx="2" fill={`url(#heist-gold-${uid})`} />
          {/* Vertical Specular Rib */}
          <path d="M35 16 L38 54" stroke="rgba(255,255,255,0.5)" strokeWidth="2.2" strokeLinecap="round" />
          {/* Center Gold Star Crest */}
          <polygon
            points="44,24 46.4,30 52.8,30.4 47.8,34.4 49.4,40.6 44,37.1 38.6,40.6 40.2,34.4 35.2,30.4 41.6,30"
            fill={`url(#heist-gold-${uid})`}
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="0.6"
          />
          {/* Stem & Collar */}
          <rect x="39" y="59" width="10" height="4" rx="1.5" fill={`url(#heist-gold-${uid})`} />
          <path d="M40 63 H48 L51 74 H37 L40 63 Z" fill={`url(#heist-metal-${uid})`} />
          <rect x="33" y="73" width="22" height="3.5" rx="1.2" fill={`url(#heist-gold-${uid})`} />
        </g>
      )}

      {/* =================================================================
          2. VICE CITY ELITE DIVISION — 24K SOVEREIGN CROWN CUP
         ================================================================= */}
      {competitionId === 'elite' && (
        <g>
          {/* Sovereign Crown Finial */}
          <path
            d="M32 14 L35 6 L40 11 L44 5 L48 11 L53 6 L56 14 Z"
            fill={`url(#elite-gold-${uid})`}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
          <rect x="31" y="13.5" width="26" height="3" rx="1" fill="#fef08a" />

          {/* Twin Angular Laurel Handles */}
          <path
            d="M27 21 H17 C13 21 12 31 18 39 C22 44 27 46 31 46"
            stroke={`url(#elite-gold-${uid})`}
            strokeWidth="3.8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M61 21 H71 C75 21 76 31 70 39 C66 44 61 46 57 46"
            stroke={`url(#elite-gold-${uid})`}
            strokeWidth="3.8"
            strokeLinecap="round"
            fill="none"
          />

          {/* Sculpted Gold Cup Bowl */}
          <path
            d="M25 18 H63 L58 46 C56 54 50 59 44 61 C38 59 32 54 30 46 L25 18 Z"
            fill={`url(#elite-gold-${uid})`}
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="0.9"
          />
          {/* Specular highlight */}
          <path d="M33 21 L36 53" stroke="rgba(255,255,255,0.55)" strokeWidth="2.4" strokeLinecap="round" />

          {/* Vice City Orchid Diamond Inlay */}
          <polygon
            points="44,26 52,36 44,46 36,36"
            fill={`url(#elite-orchid-${uid})`}
            stroke="#fef08a"
            strokeWidth="1.2"
          />
          <polygon points="44,30 48,36 44,42 40,36" fill="rgba(255,255,255,0.35)" />

          {/* Fluted Gold Pedestal */}
          <ellipse cx="44" cy="62" rx="7" ry="2.6" fill="#fef08a" />
          <path d="M39 64 H49 L53 74 H35 L39 64 Z" fill={`url(#elite-gold-${uid})`} />
          <rect x="31" y="73" width="26" height="3.5" rx="1" fill="#fde68a" />
        </g>
      )}

      {/* =================================================================
          3. SPRUNK CUP — BRUSHED SILVER & MINT ART DECO URN
         ================================================================= */}
      {competitionId === 'sprunk' && (
        <g>
          {/* Finial Lid */}
          <circle cx="44" cy="9.5" r="3" fill={`url(#sprunk-mint-${uid})`} stroke="#ffffff" strokeWidth="0.7" />
          <path d="M31 16 C34 11.5 54 11.5 57 16 Z" fill={`url(#sprunk-silver-${uid})`} />

          {/* Art Deco Stepped Handles */}
          <path
            d="M28 22 H19 V36 C19 42 24 46 31 46"
            stroke={`url(#sprunk-silver-${uid})`}
            strokeWidth="3.6"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M60 22 H69 V36 C69 42 64 46 57 46"
            stroke={`url(#sprunk-silver-${uid})`}
            strokeWidth="3.6"
            strokeLinejoin="round"
            fill="none"
          />

          {/* Fluted Silver Urn Body */}
          <path
            d="M27 17 H61 L59 38 C58 50 51 57 44 60 C37 57 30 50 29 38 L27 17 Z"
            fill={`url(#sprunk-silver-${uid})`}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.9"
          />
          {/* Mint Energy Band & Chevron */}
          <rect x="28" y="25" width="32" height="5" fill={`url(#sprunk-mint-${uid})`} />
          <path
            d="M36 37 L44 46 L52 37"
            stroke={`url(#sprunk-mint-${uid})`}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path d="M34 19 L35.5 52" stroke="rgba(255,255,255,0.48)" strokeWidth="2" strokeLinecap="round" />

          {/* Stem */}
          <rect x="40" y="60" width="8" height="13" fill={`url(#sprunk-silver-${uid})`} />
          <rect x="33" y="72.5" width="22" height="4" rx="1.2" fill={`url(#sprunk-mint-${uid})`} />
        </g>
      )}

      {/* =================================================================
          4. PORT GELLHORN REGIONAL — OCTAGONAL BRONZE-GOLD SHIELD PLATE
         ================================================================= */}
      {competitionId === 'gellhorn' && (
        <g>
          {/* Rear Stand Struts */}
          <path d="M36 62 L32 76 H56 L52 62 Z" fill={`url(#gellhorn-bronze-${uid})`} opacity="0.85" />

          {/* Outer Octagonal Championship Salver */}
          <polygon
            points="31,12 57,12 71,26 71,50 57,64 31,64 17,50 17,26"
            fill={`url(#gellhorn-bronze-${uid})`}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="1.2"
          />
          {/* Engraved Inner Rim */}
          <polygon
            points="33.5,17 54.5,17 66,28.5 66,47.5 54.5,59 33.5,59 22,47.5 22,28.5"
            fill="rgba(26, 12, 34, 0.35)"
            stroke="#ffedd5"
            strokeWidth="1"
          />
          {/* Inner Medallion Sunburst */}
          <circle
            cx="44"
            cy="38"
            r="14"
            fill={`url(#gellhorn-bronze-${uid})`}
            stroke="#ffedd5"
            strokeWidth="1"
          />
          <polygon
            points="44,28 47,35 54,38 47,41 44,48 41,41 34,38 41,35"
            fill="#fff7ed"
          />
          {/* Base Lip */}
          <rect x="30" y="72.5" width="28" height="4" rx="1.2" fill={`url(#gellhorn-bronze-${uid})`} />
        </g>
      )}

      {/* =================================================================
          SHARED STEPPED OBSIDIAN PLINTH + ENGRAVED SEASON PLAQUE
         ================================================================= */}
      <path d="M24 76 H64 L68 92 H20 L24 76 Z" fill={`url(#plinth-${uid})`} stroke="rgba(255,255,255,0.22)" strokeWidth="0.9" />
      <line x1="25" y1="77.5" x2="63" y2="77.5" stroke="rgba(255,255,255,0.35)" strokeWidth="0.8" />

      {/* Engraved Metallic Plaque */}
      <rect
        x="27"
        y="80"
        width="34"
        height="9.5"
        rx="1.2"
        fill={dimmed ? 'rgba(255,255,255,0.08)' : '#1c0f28'}
        stroke={dimmed ? 'rgba(255,255,255,0.2)' : TROPHY_SPECS[competitionId].accentColor}
        strokeWidth="0.9"
      />
      {seasonLabel && (
        <text
          x="44"
          y="87.2"
          textAnchor="middle"
          fill={dimmed ? 'rgba(255,255,255,0.4)' : TROPHY_SPECS[competitionId].accentColor}
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
          fontSize="7.2"
          letterSpacing="0.06em"
        >
          {seasonLabel}
        </text>
      )}
    </svg>
  );
};
