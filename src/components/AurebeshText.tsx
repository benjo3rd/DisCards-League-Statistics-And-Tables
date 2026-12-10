import React from 'react';

/**
 * Custom inline SVG Aurebesh script glyph renderer.
 * Zero external webfont dependencies so Star Wars Aurebesh accents render crisply
 * both live in the browser and inside the standalone offline .HTML archive.
 * Always paired beside readable English labels and marked aria-hidden="true".
 */

const AUREBESH_GLYPHS: Record<string, string> = {
  A: 'M2 2 L10 5.5 L2 9 M5 4.5 L10 12',
  B: 'M2 2 H9 V12 H2 Z M2 7 H9 M5.5 2 V12',
  C: 'M2 2 V6.5 L10 12 M10 2 L6 6',
  D: 'M2 2 H10 L5 12 H2',
  E: 'M2 2 V12 H10 M2 7 H8 M8 2 V5',
  F: 'M2 2 H10 V5 M2 6 H8 V12 M2 2 V12',
  G: 'M2 2 H10 V12 H2 V8 H6',
  H: 'M2 2 H10 M2 12 H10 M4.5 2 V12 M7.5 2 V12',
  I: 'M6 2 V12 M3.5 2 H8.5',
  J: 'M2 2 H9 V9 L3 12',
  K: 'M2 2 V12 M2 7 L10 2 M5 5.2 L10 12',
  L: 'M2 2 L9 12 H2',
  M: 'M2 12 V3 L10 12 V2',
  N: 'M2 12 L6 2 L10 12 M4 8 H10',
  O: 'M3 2 H9 L11 7 L9 12 H3 L1 7 Z',
  P: 'M2 12 V2 H9 V7 H2 M6 7 L10 12',
  Q: 'M2 2 H10 V9 L6 12 L2 9 Z M6 6 L10 12',
  R: 'M2 2 H10 V6 L4 12 M2 2 V8',
  S: 'M2 12 L10 7 L2 2 M6 9.5 L10 12',
  T: 'M2 2 H10 M6 2 V12 M2 7 H6',
  U: 'M2 2 V9 L6 12 L10 9 V2',
  V: 'M2 2 L6 12 L10 2 M4 7 H8',
  W: 'M2 2 H10 V12 H2 Z M2 2 L10 12',
  X: 'M2 12 L6 2 L10 12 M2 12 H10',
  Y: 'M2 2 L6 7 L10 2 M6 7 V12 M3.5 12 H8.5',
  Z: 'M2 2 H10 L2 12 H10 M6 2 V5',
  '0': 'M3 2 H9 V12 H3 Z M3 7 H9',
  '1': 'M6 2 V12 M4 4 L6 2',
  '2': 'M2 2 H10 V7 H2 V12 H10',
  '3': 'M2 2 H10 V12 H2 M4 7 H10',
  '4': 'M2 2 V7 H10 M8 2 V12',
  '5': 'M10 2 H2 V7 H10 V12 H2',
  '6': 'M9 2 H2 V12 H10 V7 H2',
  '7': 'M2 2 H10 L4 12',
  '8': 'M2 2 H10 V12 H2 Z M2 7 H10',
  '9': 'M10 12 V2 H2 V7 H10',
  '-': 'M2 7 H10',
  '/': 'M3 12 L9 2',
  '.': 'M5.5 10.5 H6.8 V12 H5.5 Z',
};

interface AurebeshTextProps {
  text: string;
  size?: number;
  className?: string;
  opacity?: number;
  maxChars?: number;
}

export const AurebeshText: React.FC<AurebeshTextProps> = ({
  text,
  size = 9,
  className = '',
  opacity = 0.72,
  maxChars = 28,
}) => {
  const clean = text.toUpperCase().slice(0, maxChars);
  const chars = Array.from(clean);
  const glyphW = 12;
  const gap = 2.5;
  const totalWidth = Math.max(12, chars.length * (glyphW + gap));
  const pixelWidth = (totalWidth / 14) * size;

  return (
    <svg
      viewBox={`0 0 ${totalWidth} 14`}
      width={pixelWidth}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`inline-block shrink-0 select-none ${className}`}
      style={{ opacity }}
      aria-hidden="true"
    >
      {chars.map((ch, idx) => {
        const d = AUREBESH_GLYPHS[ch];
        if (!d) return null;
        return (
          <g key={`${ch}-${idx}`} transform={`translate(${idx * (glyphW + gap)}, 0)`}>
            <path
              d={d}
              stroke="currentColor"
              strokeWidth="1.45"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
          </g>
        );
      })}
    </svg>
  );
};
