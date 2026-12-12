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
    label: "FIA World Drivers' Championship Trophy",
    shortLabel: 'WDC TROPHY',
    subtitle: "World Drivers' Cup · +$6M",
    accentColor: '#f5c542',
    plaqueBg: 'rgba(245, 197, 66, 0.14)',
    plaqueText: '#fde68a',
    plaqueBorder: 'rgba(245, 197, 66, 0.5)',
  },
  elite: {
    id: 'elite',
    label: 'FIA Formula One World Championship',
    shortLabel: 'F1 WORLD',
    subtitle: '1st Tier Title · +$5M',
    accentColor: '#e10600',
    plaqueBg: 'rgba(225, 6, 0, 0.16)',
    plaqueText: '#ff8a84',
    plaqueBorder: 'rgba(225, 6, 0, 0.55)',
  },
  sprunk: {
    id: 'sprunk',
    label: 'The 24 Hours of Le Mans',
    shortLabel: '24H LE MANS',
    subtitle: 'Endurance Classic · +$3M',
    accentColor: '#38bdf8',
    plaqueBg: 'rgba(56, 189, 248, 0.14)',
    plaqueText: '#7dd3fc',
    plaqueBorder: 'rgba(56, 189, 248, 0.5)',
  },
  gellhorn: {
    id: 'gellhorn',
    label: 'FIA Formula Two Championship',
    shortLabel: 'F2 CHAMP',
    subtitle: '2nd Tier Title · +$1M',
    accentColor: '#d4a373',
    plaqueBg: 'rgba(212, 163, 115, 0.15)',
    plaqueText: '#f0d5b8',
    plaqueBorder: 'rgba(212, 163, 115, 0.5)',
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
 * Bespoke metallic vector trophy illustrations for each FIA motorsport competition:
 * - heist    : FIA World Drivers' Championship Trophy (Sterling Silver & 24k Gold Spiral Cup)
 * - elite    : FIA Formula One World Championship (Gold & FIA Scarlet Constructors' Crown Cup)
 * - sprunk   : The 24 Hours of Le Mans (Brushed Titanium & Endurance Blue Tall Spire)
 * - gellhorn : FIA Formula Two Championship (Burnished Bronze-Titanium Octagonal FIA Salver)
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
        {/* Sterling Silver & Gold for FIA World Drivers' Championship Trophy */}
        <linearGradient id={`wdc-silver-${uid}`} x1="18" y1="8" x2="70" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="28%" stopColor="#e2e8f0" />
          <stop offset="56%" stopColor="#94a3b8" />
          <stop offset="82%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id={`wdc-gold-${uid}`} x1="26" y1="10" x2="62" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="45%" stopColor="#f5c542" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>

        {/* 24k Championship Gold & FIA Scarlet for F1 World Championship */}
        <linearGradient id={`f1-gold-${uid}`} x1="18" y1="6" x2="70" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fffbeb" />
          <stop offset="24%" stopColor="#fcd34d" />
          <stop offset="54%" stopColor="#d97706" />
          <stop offset="80%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
        <linearGradient id={`f1-scarlet-${uid}`} x1="34" y1="24" x2="54" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff4d47" />
          <stop offset="55%" stopColor="#e10600" />
          <stop offset="100%" stopColor="#7f0400" />
        </linearGradient>

        {/* Brushed Titanium & Endurance Blue for 24 Hours of Le Mans */}
        <linearGradient id={`lemans-metal-${uid}`} x1="20" y1="10" x2="68" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="32%" stopColor="#cbd5e1" />
          <stop offset="60%" stopColor="#64748b" />
          <stop offset="85%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id={`lemans-blue-${uid}`} x1="30" y1="18" x2="58" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#bae6fd" />
          <stop offset="50%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>

        {/* Burnished Bronze-Gold for FIA Formula Two Championship */}
        <linearGradient id={`f2-bronze-${uid}`} x1="16" y1="10" x2="72" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffedd5" />
          <stop offset="28%" stopColor="#d4a373" />
          <stop offset="58%" stopColor="#8c5830" />
          <stop offset="82%" stopColor="#ebcaa6" />
          <stop offset="100%" stopColor="#4f2d14" />
        </linearGradient>

        {/* Matte Carbon Fiber Plinth */}
        <linearGradient id={`plinth-${uid}`} x1="20" y1="74" x2="68" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#262b38" />
          <stop offset="50%" stopColor="#141720" />
          <stop offset="100%" stopColor="#090a0f" />
        </linearGradient>
      </defs>

      {/* Contact shadow on display shelf */}
      <ellipse cx="44" cy="95.5" rx="26" ry="3.2" fill="rgba(0,0,0,0.52)" />

      {/* =================================================================
          1. FIA WORLD DRIVERS' CHAMPIONSHIP TROPHY — SPIRAL STERLING CUP
         ================================================================= */}
      {competitionId === 'heist' && (
        <g>
          {/* Sweeping Aero Handles */}
          <path
            d="M27 21 C11 19 9 36 17 46 C21 51 27 51 31 48"
            stroke={`url(#wdc-silver-${uid})`}
            strokeWidth="4.4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M61 21 C77 19 79 36 71 46 C67 51 61 51 57 48"
            stroke={`url(#wdc-silver-${uid})`}
            strokeWidth="4.4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M26 23 C14 22 13 36 19 44"
            stroke="rgba(255,255,255,0.68)"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M62 23 C74 22 75 36 69 44"
            stroke="rgba(255,255,255,0.68)"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
          />

          {/* Main Sterling Chalice Body */}
          <path
            d="M24 14 H64 L59 42 C57 52 51 58 44 60 C37 58 31 52 29 42 L24 14 Z"
            fill={`url(#wdc-silver-${uid})`}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.9"
          />
          {/* Engraved Spiral Signature Bands */}
          <path
            d="M27 24 Q44 19 61 24 M28.5 34 Q44 29 59.5 34 M31 44 Q44 39.5 57 44"
            stroke={`url(#wdc-gold-${uid})`}
            strokeWidth="1.5"
            fill="none"
            opacity="0.88"
          />
          {/* Top Rim Crown Band */}
          <rect x="22" y="10.5" width="44" height="4.5" rx="1.8" fill={`url(#wdc-gold-${uid})`} />
          {/* Specular Rib */}
          <path d="M35 16 L38 54" stroke="rgba(255,255,255,0.48)" strokeWidth="2.1" strokeLinecap="round" />
          {/* Center FIA Gold Star */}
          <polygon
            points="44,23 46.4,29 52.8,29.4 47.8,33.4 49.4,39.6 44,36.1 38.6,39.6 40.2,33.4 35.2,29.4 41.6,29"
            fill={`url(#wdc-gold-${uid})`}
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="0.6"
          />
          {/* Stem & Collar */}
          <rect x="39" y="59" width="10" height="4" rx="1.2" fill={`url(#wdc-gold-${uid})`} />
          <path d="M40 63 H48 L51 74 H37 L40 63 Z" fill={`url(#wdc-silver-${uid})`} />
          <rect x="33" y="73" width="22" height="3.5" rx="1" fill={`url(#wdc-gold-${uid})`} />
        </g>
      )}

      {/* =================================================================
          2. FIA FORMULA ONE WORLD CHAMPIONSHIP — GOLD & SCARLET CROWN CUP
         ================================================================= */}
      {competitionId === 'elite' && (
        <g>
          {/* Checkered Crown Finial */}
          <path
            d="M32 14 L35 6 L40 11 L44 5 L48 11 L53 6 L56 14 Z"
            fill={`url(#f1-gold-${uid})`}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
          <rect x="31" y="13.5" width="26" height="3" rx="0.8" fill="#fef08a" />

          {/* Swept Wing Handles */}
          <path
            d="M27 21 H17 C13 21 12 31 18 39 C22 44 27 46 31 46"
            stroke={`url(#f1-gold-${uid})`}
            strokeWidth="3.8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M61 21 H71 C75 21 76 31 70 39 C66 44 61 46 57 46"
            stroke={`url(#f1-gold-${uid})`}
            strokeWidth="3.8"
            strokeLinecap="round"
            fill="none"
          />

          {/* Sculpted Gold Championship Bowl */}
          <path
            d="M25 18 H63 L58 46 C56 54 50 59 44 61 C38 59 32 54 30 46 L25 18 Z"
            fill={`url(#f1-gold-${uid})`}
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="0.9"
          />
          {/* Specular Highlight */}
          <path d="M33 21 L36 53" stroke="rgba(255,255,255,0.55)" strokeWidth="2.4" strokeLinecap="round" />

          {/* FIA Scarlet Speed Inlay */}
          <polygon
            points="44,25 53,36 44,47 35,36"
            fill={`url(#f1-scarlet-${uid})`}
            stroke="#fef08a"
            strokeWidth="1.2"
          />
          <path d="M40 36 H48 M44 31 V41" stroke="rgba(255,255,255,0.72)" strokeWidth="1.4" strokeLinecap="round" />

          {/* Fluted Gold Pedestal */}
          <ellipse cx="44" cy="62" rx="7" ry="2.6" fill="#fef08a" />
          <path d="M39 64 H49 L53 74 H35 L39 64 Z" fill={`url(#f1-gold-${uid})`} />
          <rect x="31" y="73" width="26" height="3.5" rx="0.8" fill="#e10600" />
        </g>
      )}

      {/* =================================================================
          3. THE 24 HOURS OF LE MANS — TITANIUM & ENDURANCE BLUE SPIRE
         ================================================================= */}
      {competitionId === 'sprunk' && (
        <g>
          {/* Endurance Spire Finial */}
          <polygon
            points="44,5 48,14 40,14"
            fill={`url(#lemans-blue-${uid})`}
            stroke="#ffffff"
            strokeWidth="0.7"
          />
          <path d="M31 16 C35 12 53 12 57 16 Z" fill={`url(#lemans-metal-${uid})`} />

          {/* Stepped Aero-Strut Handles */}
          <path
            d="M28 22 H19 V36 C19 42 24 46 31 46"
            stroke={`url(#lemans-metal-${uid})`}
            strokeWidth="3.6"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M60 22 H69 V36 C69 42 64 46 57 46"
            stroke={`url(#lemans-metal-${uid})`}
            strokeWidth="3.6"
            strokeLinejoin="round"
            fill="none"
          />

          {/* Tapered Titanium Endurance Body */}
          <path
            d="M27 17 H61 L59 38 C58 50 51 57 44 60 C37 57 30 50 29 38 L27 17 Z"
            fill={`url(#lemans-metal-${uid})`}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.9"
          />
          {/* Le Mans Endurance Blue Band & 24H Dial Ring */}
          <rect x="28" y="24" width="32" height="5" fill={`url(#lemans-blue-${uid})`} />
          <circle
            cx="44"
            cy="42"
            r="8.2"
            fill="#0d111a"
            stroke={`url(#lemans-blue-${uid})`}
            strokeWidth="2"
          />
          <path d="M44 37.5 V42 L47.5 44" stroke="#7dd3fc" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M34 19 L35.5 52" stroke="rgba(255,255,255,0.45)" strokeWidth="2" strokeLinecap="round" />

          {/* Stem */}
          <rect x="40" y="60" width="8" height="13" fill={`url(#lemans-metal-${uid})`} />
          <rect x="33" y="72.5" width="22" height="4" rx="1" fill={`url(#lemans-blue-${uid})`} />
        </g>
      )}

      {/* =================================================================
          4. FIA FORMULA TWO CHAMPIONSHIP — OCTAGONAL BRONZE-GOLD SALVER
         ================================================================= */}
      {competitionId === 'gellhorn' && (
        <g>
          {/* Rear Stand Struts */}
          <path d="M36 62 L32 76 H56 L52 62 Z" fill={`url(#f2-bronze-${uid})`} opacity="0.85" />

          {/* Outer Octagonal Championship Salver */}
          <polygon
            points="31,12 57,12 71,26 71,50 57,64 31,64 17,50 17,26"
            fill={`url(#f2-bronze-${uid})`}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="1.2"
          />
          {/* Engraved Inner Rim */}
          <polygon
            points="33.5,17 54.5,17 66,28.5 66,47.5 54.5,59 33.5,59 22,47.5 22,28.5"
            fill="rgba(11, 12, 16, 0.55)"
            stroke="#ffedd5"
            strokeWidth="1"
          />
          {/* Center FIA Speed Medallion */}
          <circle
            cx="44"
            cy="38"
            r="14"
            fill={`url(#f2-bronze-${uid})`}
            stroke="#ffedd5"
            strokeWidth="1"
          />
          <path
            d="M35 41 L44 29 L53 41 L44 37.5 Z"
            fill="#fff7ed"
          />
          <line x1="36" y1="45" x2="52" y2="45" stroke="#fff7ed" strokeWidth="1.6" strokeLinecap="round" />
          {/* Base Lip */}
          <rect x="30" y="72.5" width="28" height="4" rx="1" fill={`url(#f2-bronze-${uid})`} />
        </g>
      )}

      {/* =================================================================
          SHARED STEPPED CARBON PLINTH + ENGRAVED SEASON PLAQUE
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
        fill={dimmed ? 'rgba(255,255,255,0.08)' : '#0f1118'}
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
