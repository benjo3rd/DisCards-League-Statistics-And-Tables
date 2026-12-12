import React, { useEffect, useRef } from 'react';
import type { StarWarsTheme } from '../types';

interface StarbridgeBackdropProps {
  theme: StarWarsTheme;
  parallaxEnabled: boolean;
}

/**
 * Subtle Formula One floodlight & carbon broadcast sheen over the deep asphalt canvas.
 * Calm, high-contrast, and respects prefers-reduced-motion.
 */
export const DeepSpaceStarfieldCanvas: React.FC<StarbridgeBackdropProps> = ({
  theme,
  parallaxEnabled,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<StarWarsTheme>(theme);
  const parallaxRef = useRef<boolean>(parallaxEnabled);
  themeRef.current = theme;
  parallaxRef.current = parallaxEnabled;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;

    let targetPx = 0;
    let targetPy = 0;
    let smoothPx = 0;
    let smoothPy = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion || !parallaxRef.current) return;
      targetPx = (e.clientX / Math.max(1, width) - 0.5) * 2;
      targetPy = (e.clientY / Math.max(1, height) - 0.5) * 2;
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);
      const t = themeRef.current;

      const useParallax = !reducedMotion && parallaxRef.current;
      const goalX = useParallax ? targetPx : 0;
      const goalY = useParallax ? targetPy : 0;
      smoothPx += (goalX - smoothPx) * 0.05;
      smoothPy += (goalY - smoothPy) * 0.05;

      document.documentElement.style.setProperty('--sw-px', `${(smoothPx * 4).toFixed(2)}px`);
      document.documentElement.style.setProperty('--sw-py', `${(smoothPy * 3).toFixed(2)}px`);

      const cx = width * 0.85 + smoothPx * 18;
      const cy = height * 0.08 + smoothPy * 10;
      const radius = Math.max(width, height) * 0.52;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      if (t === 'holonet') {
        grad.addColorStop(0, 'rgba(6, 182, 212, 0.11)');
        grad.addColorStop(1, 'rgba(6, 182, 212, 0)');
      } else if (t === 'empire') {
        grad.addColorStop(0, 'rgba(16, 185, 129, 0.11)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      } else {
        grad.addColorStop(0, 'rgba(225, 6, 0, 0.13)');
        grad.addColorStop(1, 'rgba(225, 6, 0, 0)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    };

    if (reducedMotion) {
      drawFrame();
    } else {
      let lastTick = 0;
      const loop = (now: number) => {
        if (now - lastTick >= 45) {
          lastTick = now;
          drawFrame();
        }
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
      document.documentElement.style.setProperty('--sw-px', '0px');
      document.documentElement.style.setProperty('--sw-py', '0px');
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
};

/**
 * Architectural Formula 1 apex kerbing curve (alternating scarlet & white blocks)
 * + checkered start/finish grid contour anchored cleanly in the lower-right corner.
 */
export const StarbridgeViewportBezel: React.FC<{ theme: StarWarsTheme }> = ({ theme }) => {
  const kerbAccent =
    theme === 'holonet'
      ? 'rgba(6, 182, 212, 0.22)'
      : theme === 'empire'
      ? 'rgba(16, 185, 129, 0.22)'
      : 'rgba(225, 6, 0, 0.26)';

  const kerbWhite = 'rgba(255, 255, 255, 0.12)';
  const trackBand = 'rgba(255, 255, 255, 0.032)';
  const racingLine = 'rgba(255, 255, 255, 0.085)';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      style={{
        transform: 'translate3d(var(--sw-px, 0px), var(--sw-py, 0px), 0)',
        willChange: 'transform',
      }}
    >
      <svg
        className="hidden sm:block fixed -bottom-2 -right-2 w-[520px] lg:w-[680px] h-auto select-none"
        viewBox="0 0 680 360"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Wide sweeping asphalt corner */}
        <path
          d="M110 360 C165 215 310 112 515 72 L680 40"
          stroke={trackBand}
          strokeWidth="58"
          strokeLinecap="round"
        />
        {/* Crisp dashed racing line */}
        <path
          d="M162 360 C218 232 355 138 542 100 L680 72"
          stroke={racingLine}
          strokeWidth="2"
          strokeDasharray="12 12"
        />
        {/* Red & White Alternating Apex Kerbing */}
        <path
          d="M224 360 C276 252 396 168 572 132 L680 110"
          stroke={kerbWhite}
          strokeWidth="7"
          strokeDasharray="18 18"
        />
        <path
          d="M224 360 C276 252 396 168 572 132 L680 110"
          stroke={kerbAccent}
          strokeWidth="7"
          strokeDasharray="18 18"
          strokeDashoffset="18"
        />
        {/* Inner boundary line */}
        <path
          d="M276 360 C324 270 432 198 596 166 L680 150"
          stroke="rgba(255, 255, 255, 0.05)"
          strokeWidth="1.5"
        />
        {/* Checkered Start/Finish Corner Matrix */}
        <g fill="rgba(255, 255, 255, 0.06)">
          <rect x="568" y="280" width="16" height="16" />
          <rect x="600" y="280" width="16" height="16" />
          <rect x="632" y="280" width="16" height="16" />
          <rect x="664" y="280" width="16" height="16" />
          <rect x="584" y="296" width="16" height="16" />
          <rect x="616" y="296" width="16" height="16" />
          <rect x="648" y="296" width="16" height="16" />
          <rect x="568" y="312" width="16" height="16" />
          <rect x="600" y="312" width="16" height="16" />
          <rect x="632" y="312" width="16" height="16" />
          <rect x="664" y="312" width="16" height="16" />
          <rect x="584" y="328" width="16" height="16" />
          <rect x="616" y="328" width="16" height="16" />
          <rect x="648" y="328" width="16" height="16" />
        </g>
      </svg>
    </div>
  );
};
