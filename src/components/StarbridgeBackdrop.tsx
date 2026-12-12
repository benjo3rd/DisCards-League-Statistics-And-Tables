import React, { useEffect, useRef } from 'react';
import type { StarWarsTheme } from '../types';

interface StarbridgeBackdropProps {
  theme: StarWarsTheme;
  parallaxEnabled: boolean;
}

/**
 * Subtle pit-wall broadcast spotlight sheen over the matte carbon canvas.
 * Calm, low-contrast, and respects prefers-reduced-motion.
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

      const cx = width * 0.84 + smoothPx * 16;
      const cy = height * 0.1 + smoothPy * 10;
      const radius = Math.max(width, height) * 0.54;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      if (t === 'holonet') {
        grad.addColorStop(0, 'rgba(34, 211, 238, 0.09)');
        grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      } else if (t === 'empire') {
        grad.addColorStop(0, 'rgba(16, 185, 129, 0.09)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      } else {
        grad.addColorStop(0, 'rgba(225, 6, 0, 0.11)');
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
 * Architectural F1 sweeping apex kerbing & checkered sector contour
 * anchored discreetly in the lower-right corner of the carbon backdrop.
 */
export const StarbridgeViewportBezel: React.FC<{ theme: StarWarsTheme }> = ({ theme }) => {
  const accent =
    theme === 'holonet'
      ? 'rgba(34, 211, 238, 0.14)'
      : theme === 'empire'
      ? 'rgba(16, 185, 129, 0.14)'
      : 'rgba(225, 6, 0, 0.18)';

  const strokeSoft = 'rgba(255, 255, 255, 0.05)';
  const strokeMid = 'rgba(255, 255, 255, 0.08)';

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
        className="hidden sm:block fixed -bottom-2 -right-2 w-[480px] lg:w-[620px] h-auto select-none"
        viewBox="0 0 620 340"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Outer sweeping circuit corner */}
        <path
          d="M120 340 C165 210 295 110 470 72 L620 42"
          stroke={strokeSoft}
          strokeWidth="44"
          strokeLinecap="round"
        />
        {/* Racing line centerline */}
        <path
          d="M168 340 C215 224 334 134 495 98 L620 72"
          stroke={strokeMid}
          strokeWidth="2"
          strokeDasharray="10 10"
        />
        {/* Apex scarlet / accent kerbing */}
        <path
          d="M224 340 C268 242 372 162 522 128 L620 106"
          stroke={accent}
          strokeWidth="6"
          strokeDasharray="18 14"
        />
        {/* Inner carbon apex boundary */}
        <path
          d="M270 340 C312 260 404 192 544 162 L620 146"
          stroke={strokeSoft}
          strokeWidth="1.5"
        />
        {/* Subtle checkered finish grid accent in far lower-right */}
        <g fill="rgba(255, 255, 255, 0.045)">
          <rect x="524" y="268" width="16" height="16" />
          <rect x="556" y="268" width="16" height="16" />
          <rect x="588" y="268" width="16" height="16" />
          <rect x="540" y="284" width="16" height="16" />
          <rect x="572" y="284" width="16" height="16" />
          <rect x="604" y="284" width="16" height="16" />
          <rect x="524" y="300" width="16" height="16" />
          <rect x="556" y="300" width="16" height="16" />
          <rect x="588" y="300" width="16" height="16" />
          <rect x="540" y="316" width="16" height="16" />
          <rect x="572" y="316" width="16" height="16" />
          <rect x="604" y="316" width="16" height="16" />
        </g>
      </svg>
    </div>
  );
};
