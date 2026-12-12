import React, { useEffect, useState } from 'react';
import type { ClubEmblemId, ClubMeta } from '../types';
import {
  analyzeLogoContrast,
  getCachedEmblemImage,
  getCachedLogoContrast,
  getClubMeta,
  type LogoContrastTier,
} from '../utils/clubIdentity';

interface ClubCrestProps {
  name: string;
  clubMeta?: Record<string, ClubMeta>;
  overrideMeta?: ClubMeta;
  size?: number;
  className?: string;
  highlighted?: boolean;
}

/**
 * FIA Formula 1 & Motorsport Constructor Emblems:
 * - sunburst  -> Checkered Flag
 * - starbird  -> Aero Rear Wing
 * - cog       -> Carbon Racing Wheel
 * - mythosaur -> World Championship Crown
 * - saber     -> Twin Apex Chevrons
 * - wing      -> F1 Nosecone
 * - nova      -> FIA Prestige Star
 * - citadel   -> Starting Lights Pit Gantry
 * - trident   -> Motorsport Laurel Wreath
 * - crest     -> Racing Split Diamond
 */
function renderMotorsportEmblemSvg(emblem: ClubEmblemId, primary: string, secondary: string) {
  switch (emblem) {
    case 'sunburst':
      // Checkered Flag Grid
      return (
        <g>
          <rect x="17" y="18" width="10" height="9" fill={primary} />
          <rect x="27" y="18" width="10" height="9" fill={secondary} />
          <rect x="37" y="18" width="10" height="9" fill={primary} />
          <rect x="17" y="27" width="10" height="9" fill={secondary} />
          <rect x="27" y="27" width="10" height="9" fill={primary} />
          <rect x="37" y="27" width="10" height="9" fill={secondary} />
          <rect x="17" y="36" width="10" height="9" fill={primary} />
          <rect x="27" y="36" width="10" height="9" fill={secondary} />
          <rect x="37" y="36" width="10" height="9" fill={primary} />
          <rect x="17" y="18" width="30" height="27" fill="none" stroke="#0b0c10" strokeWidth="1.5" />
        </g>
      );

    case 'starbird':
      // Swept Aero Rear Wing
      return (
        <g>
          <polygon points="14,20 50,20 45,30 19,30" fill={primary} stroke={secondary} strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="17" y="33" width="30" height="4.5" rx="1" fill={secondary} />
          <line x1="25" y1="37.5" x2="25" y2="48" stroke={primary} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="39" y1="37.5" x2="39" y2="48" stroke={primary} strokeWidth="3.2" strokeLinecap="round" />
        </g>
      );

    case 'cog':
      // Carbon Racing Wheel
      return (
        <g>
          <circle cx="32" cy="32" r="15" fill="none" stroke={primary} strokeWidth="5.2" />
          <circle cx="32" cy="32" r="10.5" fill="none" stroke={secondary} strokeWidth="1.4" opacity="0.7" />
          <path
            d="M32 21 V43 M21.5 28.5 L42.5 35.5 M21.5 35.5 L42.5 28.5"
            stroke={secondary}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="32" cy="32" r="3.6" fill={primary} stroke={secondary} strokeWidth="1.4" />
        </g>
      );

    case 'mythosaur':
      // World Championship Crown
      return (
        <g>
          <path
            d="M15 41 L13 21 L23 30 L32 15 L41 30 L51 21 L49 41 Z"
            fill={primary}
            stroke={secondary}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="16" y="43" width="32" height="5" rx="1.5" fill={secondary} />
          <circle cx="32" cy="34" r="2.6" fill="#0b0c10" />
        </g>
      );

    case 'saber':
      // Twin Apex Speed Chevrons
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 31 L32 16 L47 31" stroke={primary} strokeWidth="4.6" />
          <path d="M17 44 L32 29 L47 44" stroke={secondary} strokeWidth="4.2" />
        </g>
      );

    case 'wing':
      // F1 Nosecone Silhouette
      return (
        <g>
          <path
            d="M32 12 L38 26 L50 38 L50 45 L32 40 L14 45 L14 38 L26 26 Z"
            fill={primary}
            stroke={secondary}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="29.5" y="25" width="5" height="12" rx="2" fill="#0b0c10" opacity="0.78" />
        </g>
      );

    case 'nova':
      // 5-Point FIA Prestige Star
      return (
        <g>
          <path
            d="M32 12 L37.8 24.4 L51.4 26.2 L41.4 35.6 L43.9 49 L32 42.4 L20.1 49 L22.6 35.6 L12.6 26.2 L26.2 24.4 Z"
            fill={primary}
            stroke={secondary}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'citadel':
      // Starting Lights Pit Gantry
      return (
        <g>
          <path
            d="M15 47 V20 H49 V47"
            fill="none"
            stroke={secondary}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="19" y="24" width="26" height="10" rx="1.5" fill="#0b0c10" stroke={secondary} strokeWidth="1.2" />
          <circle cx="24" cy="29" r="2.7" fill={primary} />
          <circle cx="32" cy="29" r="2.7" fill={primary} />
          <circle cx="40" cy="29" r="2.7" fill={primary} />
          <line x1="21" y1="42" x2="43" y2="42" stroke={primary} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );

    case 'trident':
      // Motorsport Laurel Wreath
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M27 46 C18 42 15 31 19 20 C21 16 24 14 27 13" stroke={primary} strokeWidth="3.4" />
          <path d="M37 46 C46 42 49 31 45 20 C43 16 40 14 37 13" stroke={primary} strokeWidth="3.4" />
          <path d="M27 46 L32 49 L37 46" stroke={secondary} strokeWidth="2.8" />
          <polygon points="32,20 35,28 43,29 37,34 38.5,42 32,38 25.5,42 27,34 21,29 29,28" fill={secondary} stroke="none" />
        </g>
      );

    case 'crest':
    default:
      // Racing Split Diamond Crest
      return (
        <g>
          <polygon
            points="32,12 50,32 32,52 14,32"
            fill={primary}
            stroke={secondary}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="20" y1="32" x2="44" y2="32" stroke={secondary} strokeWidth="2.4" strokeLinecap="round" />
          <polygon points="32,21 39,32 32,43 25,32" fill="#0b0c10" opacity="0.4" />
        </g>
      );
  }
}

function getLogoSilhouetteFilter(
  tier: LogoContrastTier,
  highlighted: boolean
): string {
  if (highlighted) {
    return 'drop-shadow(0 0 2px rgba(255, 255, 255, 0.94)) drop-shadow(0 0 9px rgba(255, 255, 255, 0.65)) drop-shadow(0 3px 6px rgba(0, 0, 0, 0.65))';
  }
  if (tier === 'dark') {
    return 'drop-shadow(0 0 1.4px rgba(255, 255, 255, 0.72)) drop-shadow(0 0 5.5px rgba(255, 255, 255, 0.42)) drop-shadow(0 2px 4px rgba(0, 0, 0, 0.56))';
  }
  if (tier === 'mid') {
    return 'drop-shadow(0 0 3px rgba(255, 255, 255, 0.26)) drop-shadow(0 2px 4px rgba(0, 0, 0, 0.52))';
  }
  return 'drop-shadow(0 2px 5px rgba(0, 0, 0, 0.55))';
}

export const ClubCrest: React.FC<ClubCrestProps> = ({
  name,
  clubMeta,
  overrideMeta,
  size = 24,
  className = '',
  highlighted = false,
}) => {
  const meta = overrideMeta || getClubMeta(name, clubMeta);
  const [imgFailed, setImgFailed] = useState(false);
  const [contrastTier, setContrastTier] = useState<LogoContrastTier>(
    () => getCachedLogoContrast(meta.customImage) ?? 'mid'
  );

  const displaySize =
    size <= 18
      ? 26
      : size <= 22
      ? 30
      : size <= 24
      ? 32
      : size <= 26
      ? 34
      : size <= 28
      ? 36
      : size <= 36
      ? 46
      : size <= 42
      ? 54
      : Math.round(size * 1.22);

  useEffect(() => {
    setImgFailed(false);
    if (meta.customImage) {
      const cached = getCachedLogoContrast(meta.customImage);
      if (cached) {
        setContrastTier(cached);
      } else {
        const preloaded = getCachedEmblemImage(meta.customImage);
        if (preloaded) {
          setContrastTier(analyzeLogoContrast(meta.customImage, preloaded));
        } else {
          setContrastTier('mid');
        }
      }
    }
  }, [meta.customImage]);

  if (meta.customImage && !imgFailed) {
    const customUrl = meta.customImage;
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
        style={{
          width: displaySize,
          height: displaySize,
        }}
      >
        <img
          src={customUrl}
          alt=""
          width={displaySize}
          height={displaySize}
          decoding="async"
          draggable={false}
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            const tier = analyzeLogoContrast(customUrl, e.currentTarget);
            setContrastTier(tier);
          }}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain select-none transition-[filter] duration-150"
          style={{
            filter: getLogoSilhouetteFilter(contrastTier, highlighted),
          }}
        />
      </span>
    );
  }

  const gradId = `fia-crest-${name.replace(/[^a-zA-Z0-9]/g, '')}-${displaySize}`;

  return (
    <svg
      width={displaySize}
      height={displaySize}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`inline-block shrink-0 transition-[filter] duration-150 ${className}`}
      aria-hidden="true"
      style={{
        filter: highlighted
          ? 'drop-shadow(0 0 2px rgba(255, 255, 255, 0.94)) drop-shadow(0 0 9px rgba(255, 255, 255, 0.65)) drop-shadow(0 3px 6px rgba(0, 0, 0, 0.65))'
          : `drop-shadow(0 2px 6px rgba(0, 0, 0, 0.5)) drop-shadow(0 0 4px ${meta.primaryColor}45)`,
      }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#232836" />
          <stop offset="100%" stopColor="#0b0c10" />
        </linearGradient>
      </defs>
      {/* Crisp Carbon Racing Shield */}
      <path
        d="M32 3 C45 3 53 6.5 57 12 L56 34 C54 47 45 56 32 61 C19 56 10 47 8 34 L7 12 C11 6.5 19 3 32 3 Z"
        fill={`url(#${gradId})`}
        stroke={meta.primaryColor}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M32 7.5 C43 7.5 49.5 10.2 52.8 14.5 L52 33.5 C50.2 44.2 42.8 52 32 56.2 C21.2 52 13.8 44.2 12 33.5 L11.2 14.5 C14.5 10.2 21 7.5 32 7.5 Z"
        fill="none"
        stroke={meta.secondaryColor}
        strokeWidth="1"
        opacity="0.38"
      />
      {renderMotorsportEmblemSvg(meta.emblem, meta.primaryColor, meta.secondaryColor)}
    </svg>
  );
};
