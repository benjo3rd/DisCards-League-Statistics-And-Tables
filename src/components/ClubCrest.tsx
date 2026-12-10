import React, { useEffect, useState } from 'react';
import type { ClubEmblemId, ClubMeta } from '../types';
import { getCachedEmblemImage, getClubMeta } from '../utils/clubIdentity';

interface ClubCrestProps {
  name: string;
  clubMeta?: Record<string, ClubMeta>;
  overrideMeta?: ClubMeta;
  size?: number;
  className?: string;
}

/**
 * 100% Vice City & Leonida Club Emblems (zero Star Wars symbols):
 * - sunburst  -> Vice Palm over Sunset Disc
 * - starbird  -> Vice Beach Flamingo
 * - cog       -> Ocean Shark Fin & Wave
 * - mythosaur -> Vice Kingpin Crown
 * - saber     -> Cash Stack ($)
 * - wing      -> Offshore Speedboat
 * - nova      -> 5-Point GTA Wanted Star
 * - citadel   -> Art Deco Vice Skyline
 * - trident   -> Vice Keys Anchor
 * - crest     -> Faceted Heist Diamond
 */
function renderViceEmblemSvg(emblem: ClubEmblemId, primary: string, secondary: string) {
  switch (emblem) {
    case 'sunburst':
      // Vice Palm over Sunset Disc
      return (
        <g>
          <circle cx="32" cy="30" r="14" fill={secondary} opacity="0.28" />
          <path
            d="M29 48 C30 39 31 32 33 25"
            stroke={primary}
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <path
            d="M33 25 C25 22 19 24 15 29 M33 25 C24 18 19 17 14 19 M33 25 C31 18 33 13 37 11 M33 25 C40 19 46 19 50 22 M33 25 C41 24 46 27 49 32"
            stroke={primary}
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M19 48 H45" stroke={secondary} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 'starbird':
      // Vice Beach Flamingo Silhouette
      return (
        <g>
          <ellipse cx="30" cy="33" rx="10" ry="6" transform="rotate(-12 30 33)" fill={primary} />
          <path
            d="M37 31 C42 24 32 19 36 14 C38 12 41 12 42 15"
            stroke={primary}
            strokeWidth="3.4"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="38" cy="14" r="3" fill={primary} />
          <polygon points="40,13.5 46,16.5 39.5,16.5" fill={secondary} />
          <path
            d="M29 38 V50 M29 43 L36 46"
            stroke={secondary}
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </g>
      );

    case 'cog':
      // Ocean Shark Fin & Wave
      return (
        <g>
          <path
            d="M18 39 C23 27 30 18 41 13 C36 22 36 31 44 39 Z"
            fill={primary}
            stroke={secondary}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M14 43 Q23 37 32 43 T50 42"
            stroke={secondary}
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M18 48 Q26 44 34 48 T46 47"
            stroke={primary}
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
            opacity="0.7"
          />
        </g>
      );

    case 'mythosaur':
      // Vice Kingpin Crown
      return (
        <g>
          <path
            d="M15 41 L13 21 L23 30 L32 15 L41 30 L51 21 L49 41 Z"
            fill={primary}
            stroke={secondary}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="16" y="43" width="32" height="5" rx="2" fill={secondary} />
          <circle cx="32" cy="34" r="2.6" fill="#120d24" />
        </g>
      );

    case 'saber':
      // Bold GTA Cash $ Emblem
      return (
        <g>
          <circle cx="32" cy="32" r="16" fill={primary} opacity="0.16" />
          <path
            d="M32 13 V51"
            stroke={secondary}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M40 21 C40 17.5 36.4 16 32 16 C27.2 16 24 18.2 24 21.8 C24 25.5 27.5 27.2 32.5 28.4 C37.8 29.7 41 31.6 41 36 C41 40.4 37.2 43.2 31.8 43.2 C26.6 43.2 23.2 41 22.8 37.2"
            stroke={primary}
            strokeWidth="4.4"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );

    case 'wing':
      // Offshore Speedboat Chevron & Wake
      return (
        <g>
          <path
            d="M32 13 L48 39 L32 33 L16 39 Z"
            fill={primary}
            stroke={secondary}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M32 21 L38 33 L32 30.5 L26 33 Z"
            fill="#120d24"
            opacity="0.7"
          />
          <path
            d="M16 45 L32 39 L48 45"
            stroke={secondary}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      );

    case 'nova':
      // Iconic 5-Point GTA Wanted Star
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
      // Art Deco Ocean Drive Skyline
      return (
        <g>
          <rect x="15" y="29" width="9" height="19" rx="1" fill={secondary} />
          <rect x="40" y="25" width="9" height="23" rx="1" fill={secondary} />
          <rect x="25" y="18" width="14" height="30" rx="1.5" fill={primary} />
          <polygon points="28,18 32,12 36,18" fill={primary} />
          <path
            d="M29 24 H35 M29 29 H35 M29 34 H35 M29 39 H35"
            stroke="#120d24"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      );

    case 'trident':
      // Vice Keys Nautical Anchor
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="32" cy="18" r="4" stroke={primary} strokeWidth="2.8" />
          <line x1="32" y1="22" x2="32" y2="47" stroke={primary} strokeWidth="3.4" />
          <line x1="22" y1="27" x2="42" y2="27" stroke={primary} strokeWidth="3" />
          <path d="M17 36 C19 45 25 49 32 49 C39 49 45 45 47 36" stroke={secondary} strokeWidth="3.4" />
          <polygon points="15,35 20,33 19,39" fill={secondary} />
          <polygon points="49,35 44,33 45,39" fill={secondary} />
        </g>
      );

    case 'crest':
    default:
      // Faceted Heist Diamond
      return (
        <g>
          <polygon
            points="21,17 43,17 51,28 32,49 13,28"
            fill={primary}
            stroke={secondary}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M14 28 H50 M26 17 L23 28 L32 48 L41 28 L38 17"
            stroke={secondary}
            strokeWidth="1.6"
            fill="none"
            opacity="0.9"
          />
        </g>
      );
  }
}

export const ClubCrest: React.FC<ClubCrestProps> = ({
  name,
  clubMeta,
  overrideMeta,
  size = 24,
  className = '',
}) => {
  const meta = overrideMeta || getClubMeta(name, clubMeta);
  const [imgFailed, setImgFailed] = useState(false);

  const displaySize =
    size <= 18
      ? 24
      : size <= 22
      ? 28
      : size <= 24
      ? 30
      : size <= 26
      ? 32
      : size <= 28
      ? 34
      : size <= 36
      ? 42
      : size <= 42
      ? 50
      : Math.round(size * 1.18);

  useEffect(() => {
    setImgFailed(false);
    if (meta.customImage) {
      getCachedEmblemImage(meta.customImage);
    }
  }, [meta.customImage]);

  if (meta.customImage && !imgFailed) {
    const pad = Math.max(2, Math.round(displaySize * 0.08));
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center shrink-0 rounded-[4px] select-none ${className}`}
        style={{
          width: displaySize,
          height: displaySize,
          padding: pad,
          background:
            'radial-gradient(circle at 50% 45%, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.08) 78%)',
          boxShadow:
            'inset 0 0 0 1px rgba(255, 255, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.32)',
        }}
      >
        <img
          src={meta.customImage}
          alt=""
          width={displaySize - pad * 2}
          height={displaySize - pad * 2}
          decoding="async"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain select-none"
          style={{
            filter: 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.5))',
          }}
        />
      </span>
    );
  }

  const gradId = `vc-crest-${name.replace(/[^a-zA-Z0-9]/g, '')}-${displaySize}`;

  return (
    <svg
      width={displaySize}
      height={displaySize}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`inline-block shrink-0 ${className}`}
      aria-hidden="true"
      style={{
        filter: `drop-shadow(0 2px 6px rgba(0, 0, 0, 0.45)) drop-shadow(0 0 4px ${meta.primaryColor}45)`,
      }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#322359" />
          <stop offset="100%" stopColor="#140f29" />
        </linearGradient>
      </defs>
      {/* Modern Vice City Football Shield (replaces legacy Star Wars hexagon) */}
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
        opacity="0.4"
      />
      {renderViceEmblemSvg(meta.emblem, meta.primaryColor, meta.secondaryColor)}
    </svg>
  );
};
