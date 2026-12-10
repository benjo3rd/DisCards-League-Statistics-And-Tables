import React, { useEffect, useRef } from 'react';
import type { StarWarsTheme } from '../types';

interface StarbridgeBackdropProps {
  theme: StarWarsTheme;
  parallaxEnabled: boolean;
}

/**
 * Subtle velvety atmospheric light sheen matching the GTA 6 menu background.
 * Completely calm and distraction-free with gentle pointer parallax.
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

      // Soft atmospheric diagonal light glow in the upper-right (GTA 6 menu depth)
      const cx = width * 0.78 + smoothPx * 18;
      const cy = height * 0.16 + smoothPy * 12;
      const radius = Math.max(width, height) * 0.62;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      if (t === 'holonet') {
        grad.addColorStop(0, 'rgba(110, 96, 210, 0.14)');
        grad.addColorStop(1, 'rgba(110, 96, 210, 0)');
      } else if (t === 'empire') {
        grad.addColorStop(0, 'rgba(205, 96, 128, 0.14)');
        grad.addColorStop(1, 'rgba(205, 96, 128, 0)');
      } else {
        grad.addColorStop(0, 'rgba(182, 92, 168, 0.16)');
        grad.addColorStop(1, 'rgba(182, 92, 168, 0)');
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
 * Authentic GTA 6 bottom-right tropical palm tree cluster silhouette
 * rising softly from the lower-right edge of the plum menu screen.
 */
export const StarbridgeViewportBezel: React.FC<{ theme: StarWarsTheme }> = ({ theme }) => {
  const palmDark =
    theme === 'holonet'
      ? 'rgba(10, 10, 32, 0.44)'
      : theme === 'empire'
      ? 'rgba(26, 8, 22, 0.42)'
      : 'rgba(26, 9, 42, 0.36)';

  const palmSoft =
    theme === 'holonet'
      ? 'rgba(10, 10, 32, 0.28)'
      : theme === 'empire'
      ? 'rgba(26, 8, 22, 0.26)'
      : 'rgba(26, 9, 42, 0.22)';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      style={{
        transform: 'translate3d(var(--sw-px, 0px), var(--sw-py, 0px), 0)',
        willChange: 'transform',
      }}
    >
      {/* Bottom-right 3-palm silhouette grove (matching GTA 6 menu screenshot) */}
      <svg
        className="hidden sm:block fixed -bottom-2 -right-3 w-[440px] lg:w-[560px] h-auto select-none"
        viewBox="0 0 560 360"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Left smaller palm tree (background depth) */}
        <g fill={palmSoft}>
          <path d="M126 360 C128 318 134 274 142 232 L152 234 C144 276 139 318 138 360 Z" />
          {/* Fronds */}
          <path d="M147 234 C122 224 94 228 68 244 C94 235 119 235 144 242 Z" />
          <path d="M146 230 C116 208 86 204 58 214 C88 212 115 218 142 236 Z" />
          <path d="M148 228 C132 198 112 180 86 172 C110 186 128 205 144 232 Z" />
          <path d="M150 227 C148 196 156 172 174 156 C160 176 154 200 154 230 Z" />
          <path d="M152 230 C176 206 204 198 232 204 C205 207 180 216 154 236 Z" />
          <path d="M151 236 C178 228 206 234 230 252 C204 242 178 239 152 243 Z" />
          <path d="M145 240 C124 252 104 270 92 294 C108 274 126 258 148 246 Z" />
          <path d="M152 241 C172 256 188 276 196 300 C182 280 168 262 150 247 Z" />
        </g>

        {/* Center tall hero palm tree */}
        <g fill={palmDark}>
          <path d="M294 360 C296 290 302 222 314 148 L330 150 C318 222 314 290 314 360 Z" />
          {/* Lush layered feathery fronds */}
          <path d="M322 148 C286 130 242 128 198 148 C242 138 282 142 318 156 Z" />
          <path d="M320 144 C278 106 232 94 184 104 C230 105 274 120 316 150 Z" />
          <path d="M321 140 C296 96 264 68 224 54 C260 76 288 104 316 146 Z" />
          <path d="M324 138 C318 90 326 52 346 22 C332 58 328 96 329 140 Z" />
          <path d="M327 140 C354 96 388 70 432 58 C392 78 360 104 331 146 Z" />
          <path d="M329 144 C372 110 418 102 464 114 C418 113 374 124 332 152 Z" />
          <path d="M328 150 C368 140 410 148 446 174 C408 158 368 154 330 158 Z" />
          <path d="M320 154 C284 166 250 190 226 224 C254 198 286 176 322 162 Z" />
          <path d="M328 156 C362 174 390 202 406 238 C384 208 358 184 326 164 Z" />
          <path d="M318 158 C294 188 276 222 268 258 C282 226 298 194 322 166 Z" />
          {/* Coconut cluster */}
          <circle cx="318" cy="158" r="5" />
          <circle cx="326" cy="160" r="5.5" />
          <circle cx="322" cy="165" r="4.5" />
        </g>

        {/* Right medium-tall leaning palm tree */}
        <g fill={palmDark}>
          <path d="M478 360 C474 306 476 254 486 198 L500 200 C490 256 490 308 494 360 Z" />
          {/* Fronds */}
          <path d="M492 198 C458 182 420 182 384 200 C422 191 456 194 488 206 Z" />
          <path d="M490 194 C454 164 416 154 374 164 C414 164 452 176 488 202 Z" />
          <path d="M492 190 C472 152 446 128 412 116 C444 134 466 158 488 196 Z" />
          <path d="M494 188 C492 148 502 116 522 92 C508 122 500 154 499 190 Z" />
          <path d="M498 192 C522 158 544 142 560 136 L560 152 C540 160 518 176 501 198 Z" />
          <path d="M498 198 C524 186 546 186 560 192 L560 206 C542 198 520 198 499 205 Z" />
          <path d="M490 204 C458 216 430 238 412 268 C436 244 462 224 492 212 Z" />
          <path d="M496 206 C524 222 544 244 556 274 C540 248 520 228 496 214 Z" />
          <circle cx="491" cy="208" r="4.5" />
          <circle cx="497" cy="210" r="4.5" />
        </g>
      </svg>
    </div>
  );
};
