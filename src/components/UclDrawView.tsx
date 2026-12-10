import React, { useEffect, useRef, useState } from 'react';
import { Film, ImageDown, RotateCcw, Shuffle } from 'lucide-react';
import type { DrawMatch, StarWarsTheme } from '../types';
import {
  downloadBlob,
  encodeFramesToGifBlobAsync,
  type CapturedGifFrame,
} from '../utils/gifExport';
import {
  STAR_WARS_PALETTES,
  clipText,
  downloadCanvasPng,
  drawChamferedCard,
  drawHolonetBroadcastBackdrop,
  drawRankMedal,
  traceHexCapsule,
} from '../utils/imageExport';
import { playBroadcastCue } from '../utils/starWarsAudio';
import { HoloStagePedestal } from './StarWarsHud';

interface UclDrawViewProps {
  theme: StarWarsTheme;
  soundEnabled?: boolean;
}

export const UclDrawView: React.FC<UclDrawViewProps> = ({
  theme,
  soundEnabled = false,
}) => {
  const [bye1, setBye1] = useState('');
  const [bye2, setBye2] = useState('');
  const [pot1, setPot1] = useState<[string, string, string, string]>(['', '', '', '']);
  const [pot2, setPot2] = useState<[string, string, string, string]>(['', '', '', '']);
  const [errorMsg, setErrorMsg] = useState('');

  const [isDrawingView, setIsDrawingView] = useState(false);
  const [statusText, setStatusText] = useState('INITIALIZING VICE CITY DRAW...');
  const [slot1, setSlot1] = useState('---');
  const [slot2, setSlot2] = useState('---');
  const [slot1Locked, setSlot1Locked] = useState(false);
  const [slot2Locked, setSlot2Locked] = useState(false);
  const [lockedMatches, setLockedMatches] = useState<DrawMatch[]>([]);
  const [isComplete, setIsComplete] = useState(false);
  const [exportingGif, setExportingGif] = useState(false);
  const [gifProgress, setGifProgress] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gifFramesRef = useRef<CapturedGifFrame[]>([]);
  const intervalRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const allMatchesRef = useRef<DrawMatch[]>([]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  const renderDrawToCanvas = (
    canvas: HTMLCanvasElement,
    titleText: string,
    s1Text: string,
    s2Text: string,
    results: DrawMatch[],
    isFinal: boolean,
    activeState: 0 | 1 | 2 | 3,
    scale = 1
  ) => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    const c = STAR_WARS_PALETTES[theme];
    const w = 920;
    const h = 620;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    drawHolonetBroadcastBackdrop(
      ctx,
      w,
      h,
      theme,
      'LEONIDA STATE HEIST DRAW',
      isFinal ? '4 ROUND-1 TIES LOCKED' : `TIE ${Math.min(4, results.length + 1)} OF 4`,
      {
        kicker: 'VICE CITY 10-CLUB HEIST DRAW',
        compact: true,
      }
    );

    // Status Cartridge
    traceHexCapsule(ctx, 160, 108, w - 320, 32, 12);
    ctx.fillStyle = isFinal ? 'rgba(31, 242, 156, 0.14)' : c.panelAlt;
    ctx.fill();
    ctx.strokeStyle = isFinal ? c.promo : c.holo;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillStyle = isFinal ? c.promo : c.bright;
    ctx.fillText(clipText(ctx, titleText, w - 360), w / 2, 125);

    // Dual Holographic Draw Targeting Pods
    const leftLocked = activeState === 1 || activeState === 3;
    const rightLocked = activeState === 2 || activeState === 3;

    drawChamferedCard(ctx, 56, 156, 360, 74, c, {
      cut: 10,
      fill: leftLocked ? c.panelAlt : c.bgDeep,
      border: leftLocked ? c.primary : c.dim,
      cornerColor: leftLocked ? c.primary : c.holo,
    });
    drawChamferedCard(ctx, w - 416, 156, 360, 74, c, {
      cut: 10,
      fill: rightLocked ? c.panelAlt : c.bgDeep,
      border: rightLocked ? c.primary : c.dim,
      cornerColor: rightLocked ? c.primary : c.holo,
    });

    ctx.font = '400 12px "Anton", sans-serif';
    ctx.fillStyle = c.holo;
    ctx.textAlign = 'center';
    ctx.fillText('POT 1 · SEEDED', 236, 174);
    ctx.fillText('POT 2 · CHALLENGER', w - 236, 174);

    ctx.font = '700 19px "JetBrains Mono", monospace';
    ctx.fillStyle = leftLocked ? c.primary : c.num;
    ctx.fillText(clipText(ctx, s1Text, 324), 236, 206);
    ctx.fillStyle = rightLocked ? c.primary : c.num;
    ctx.fillText(clipText(ctx, s2Text, 324), w - 236, 206);

    // Center VS Hex Badge
    traceHexCapsule(ctx, w / 2 - 30, 178, 60, 30, 10);
    ctx.fillStyle = c.panelAlt;
    ctx.fill();
    ctx.strokeStyle = c.primary;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.font = '400 16px "Anton", sans-serif';
    ctx.fillStyle = c.primary;
    ctx.fillText('VS', w / 2, 194);

    // Automatic Byes strip if filled
    const b1 = bye1.trim().toUpperCase();
    const b2 = bye2.trim().toUpperCase();
    const byesY = 248;
    drawChamferedCard(ctx, 56, byesY, w - 112, 34, c, {
      cut: 6,
      fill: c.panel,
      border: c.dim,
    });
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillStyle = c.holo;
    ctx.textAlign = 'left';
    ctx.fillText('SEMIFINAL DOUBLE-BYES:', 74, byesY + 17);
    ctx.fillStyle = c.primary;
    ctx.textAlign = 'right';
    ctx.fillText(
      `SEED #1 ${b1 || 'TBD'}   ·   SEED #2 ${b2 || 'TBD'}`,
      w - 74,
      byesY + 17
    );

    // Locked Fixtures List
    let y = 300;
    for (let idx = 0; idx < 4; idx++) {
      const m = results[idx];
      drawChamferedCard(ctx, 56, y, w - 112, 46, c, {
        cut: 7,
        fill: m ? c.panelAlt : 'rgba(5, 16, 40, 0.42)',
        border: m ? c.holo : c.dim,
        cornerColor: m ? c.primary : undefined,
        highlightTop: Boolean(m),
      });

      const cy = y + 23;
      drawRankMedal(ctx, 84, cy, idx + 1, c, m ? 'podium' : 'neutral');

      if (m) {
        ctx.font = '700 15px "JetBrains Mono", monospace';
        ctx.fillStyle = c.num;
        ctx.textAlign = 'right';
        ctx.fillText(clipText(ctx, m.home, 310), w / 2 - 42, cy);

        traceHexCapsule(ctx, w / 2 - 26, cy - 11, 52, 22, 8);
        ctx.fillStyle = c.bgDeep;
        ctx.fill();
        ctx.strokeStyle = c.primary;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = '400 12px "Anton", sans-serif';
        ctx.fillStyle = c.primary;
        ctx.fillText('VS', w / 2, cy + 0.5);

        ctx.font = '700 15px "JetBrains Mono", monospace';
        ctx.fillStyle = c.bright;
        ctx.textAlign = 'left';
        ctx.fillText(clipText(ctx, m.away, 310), w / 2 + 42, cy);
      } else {
        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.fillStyle = c.muted;
        ctx.textAlign = 'center';
        ctx.fillText(`TIE ${idx + 1} · AWAITING HEIST DRAW`, w / 2, cy);
      }

      y += 54;
    }

    if (isFinal) {
      traceHexCapsule(ctx, 210, 528, w - 420, 34, 12);
      ctx.fillStyle = c.panelAlt;
      ctx.fill();
      ctx.strokeStyle = c.primary;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '400 18px "Anton", sans-serif';
      ctx.fillStyle = c.primary;
      ctx.shadowColor = c.glow;
      ctx.shadowBlur = 10;
      ctx.fillText('LEONIDA DRAW LOCKED & VERIFIED', w / 2, 546);
      ctx.restore();
    }

    ctx.textBaseline = 'alphabetic';
    return ctx;
  };

  const captureDrawFrame = (
    titleText: string,
    s1Text: string,
    s2Text: string,
    results: DrawMatch[],
    isFinal: boolean,
    activeState: 0 | 1 | 2 | 3,
    delayMs: number
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = renderDrawToCanvas(
      canvas,
      titleText,
      s1Text,
      s2Text,
      results,
      isFinal,
      activeState,
      1
    );
    if (!ctx) return;

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    gifFramesRef.current.push({
      data: imgData.data,
      width: canvas.width,
      height: canvas.height,
      delayMs,
    });
  };

  const startDraw = () => {
    const p1 = pot1.map((v) => v.trim().toUpperCase()).filter(Boolean);
    const p2 = pot2.map((v) => v.trim().toUpperCase()).filter(Boolean);

    if (p1.length < 4 || p2.length < 4) {
      setErrorMsg('Please fill all 8 Pot 1 and Pot 2 slots before starting the draw.');
      return;
    }

    setErrorMsg('');

    const shuffle = (arr: string[]) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const shuffledP1 = shuffle(p1);
    const shuffledP2 = shuffle(p2);
    const drawn: DrawMatch[] = Array.from({ length: 4 }, (_, i) => ({
      home: shuffledP1[i],
      away: shuffledP2[i],
    }));

    allMatchesRef.current = drawn;
    gifFramesRef.current = [];

    setIsDrawingView(true);
    setIsComplete(false);
    setLockedMatches([]);
    setSlot1('---');
    setSlot2('---');
    setSlot1Locked(false);
    setSlot2Locked(false);
    setStatusText('INITIALIZING VICE CITY DRAW...');

    document.fonts.ready.then(() => {
      captureDrawFrame('INITIALIZING VICE CITY DRAW...', '---', '---', [], false, 0, 900);

      let matchIdx = 0;
      let drawingP1 = true;
      let flashTicks = 0;
      const totalTicks = 15;
      let currentSlot1 = '---';
      let currentSlot2 = '---';

      timeoutRef.current = window.setTimeout(() => {
        intervalRef.current = window.setInterval(() => {
          if (matchIdx >= 4) {
            if (intervalRef.current) window.clearInterval(intervalRef.current);
            setStatusText('LEONIDA DRAW COMPLETE');
            setIsComplete(true);
            playBroadcastCue('complete', theme, soundEnabled);
            captureDrawFrame('LEONIDA DRAW COMPLETE', currentSlot1, currentSlot2, drawn, true, 3, 2500);
            return;
          }

          if (flashTicks < totalTicks) {
            if (drawingP1) {
              const title = `DRAWING TIE ${matchIdx + 1}: SEEDED CLUB...`;
              const cand = shuffledP1[Math.floor(Math.random() * shuffledP1.length)];
              currentSlot1 = cand;
              currentSlot2 = '---';
              setStatusText(title);
              setSlot1(cand);
              setSlot1Locked(false);
              setSlot2('---');
              setSlot2Locked(false);
              if (flashTicks % 3 === 0) {
                captureDrawFrame(title, cand, '---', drawn.slice(0, matchIdx), false, 1, 140);
              }
            } else {
              const title = `DRAWING TIE ${matchIdx + 1}: CHALLENGER...`;
              const cand = shuffledP2[Math.floor(Math.random() * shuffledP2.length)];
              currentSlot2 = cand;
              setStatusText(title);
              setSlot2(cand);
              setSlot2Locked(false);
              if (flashTicks % 3 === 0) {
                captureDrawFrame(title, currentSlot1, cand, drawn.slice(0, matchIdx), false, 2, 140);
              }
            }
            flashTicks++;
          } else if (drawingP1) {
            currentSlot1 = drawn[matchIdx].home;
            setSlot1(currentSlot1);
            setSlot1Locked(true);
            playBroadcastCue('lock', theme, soundEnabled);
            drawingP1 = false;
            flashTicks = 0;
            captureDrawFrame(
              `TIE ${matchIdx + 1} SEEDED CLUB LOCKED`,
              currentSlot1,
              '---',
              drawn.slice(0, matchIdx),
              false,
              1,
              650
            );
          } else {
            currentSlot2 = drawn[matchIdx].away;
            setSlot2(currentSlot2);
            setSlot2Locked(true);
            playBroadcastCue('lock', theme, soundEnabled);
            const nextLocked = drawn.slice(0, matchIdx + 1);
            setLockedMatches(nextLocked);
            captureDrawFrame(
              `TIE ${matchIdx + 1} LOCKED`,
              currentSlot1,
              currentSlot2,
              nextLocked,
              false,
              3,
              1100
            );
            matchIdx++;
            drawingP1 = true;
            flashTicks = 0;
          }
        }, 65);
      }, 700);
    });
  };

  const handleReset = () => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    setIsDrawingView(false);
    setIsComplete(false);
    setLockedMatches([]);
  };

  const handleExportGif = async () => {
    if (gifFramesRef.current.length === 0 || exportingGif) return;
    setExportingGif(true);
    setGifProgress(0);
    try {
      const c = STAR_WARS_PALETTES[theme];
      const blob = await encodeFramesToGifBlobAsync(gifFramesRef.current, {
        maxColors: 256,
        padRgb: c.padRgb,
        onProgress: setGifProgress,
      });
      downloadBlob(blob, 'leonida_state_heist_draw.gif');
    } finally {
      setExportingGif(false);
      setGifProgress(0);
    }
  };

  const handleExportFinalPng = async () => {
    if (allMatchesRef.current.length === 0) return;
    await document.fonts.ready;
    const hiCanvas = document.createElement('canvas');
    renderDrawToCanvas(
      hiCanvas,
      'LEONIDA DRAW COMPLETE',
      slot1,
      slot2,
      allMatchesRef.current,
      true,
      3,
      2
    );
    downloadCanvasPng(hiCanvas, 'leonida_state_heist_draw.png');
  };

  return (
    <div className="space-y-5">
      <canvas ref={canvasRef} className="hidden" />

      {!isDrawingView ? (
        <div className="sw-panel p-6 space-y-6">
          <div>
            <h3
              className="font-display text-lg tracking-wider uppercase"
              style={{ color: 'var(--sw-primary)' }}
            >
              Leonida State Heist — 10-Club Draw
            </h3>
            <p className="text-xs mt-1" style={{ color: 'var(--sw-muted)' }}>
              Enter the 10 qualified clubs. Seeds 1 &amp; 2 receive double-byes directly to the
              Semifinals. Pot 1 (Seeds 3–6) will be drawn against Pot 2 (Seeds 7–10) for Round 1.
            </p>
          </div>

          {/* Semifinal Byes */}
          <div className="sw-panel-elevated p-4">
            <div
              className="font-display text-xs tracking-wider text-center pb-2 mb-3 border-b border-[var(--sw-dim)]"
              style={{ color: 'var(--sw-primary)' }}
            >
              SEMIFINAL BYES (SEEDS 1 &amp; 2)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center gap-3">
                <span className="font-mono-tech text-xs w-8 text-right" style={{ color: 'var(--sw-muted)' }}>
                  S1
                </span>
                <input
                  type="text"
                  list="clubsDatalist"
                  value={bye1}
                  onChange={(e) => setBye1(e.target.value)}
                  placeholder="Seed 1..."
                  className="sw-input flex-1 px-3 py-2 font-mono-tech text-xs uppercase"
                />
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono-tech text-xs w-8 text-right" style={{ color: 'var(--sw-muted)' }}>
                  S2
                </span>
                <input
                  type="text"
                  list="clubsDatalist"
                  value={bye2}
                  onChange={(e) => setBye2(e.target.value)}
                  placeholder="Seed 2..."
                  className="sw-input flex-1 px-3 py-2 font-mono-tech text-xs uppercase"
                />
              </div>
            </div>
          </div>

          {/* Pots 1 & 2 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="sw-panel-elevated p-4">
              <div
                className="font-display text-xs tracking-wider text-center pb-2 mb-3 border-b border-[var(--sw-dim)]"
                style={{ color: 'var(--sw-bright)' }}
              >
                POT 1 (SEEDS 3–6)
              </div>
              <div className="space-y-2.5">
                {pot1.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <span className="font-mono-tech text-xs w-6 text-right" style={{ color: 'var(--sw-muted)' }}>
                      {idx + 3}
                    </span>
                    <input
                      type="text"
                      list="clubsDatalist"
                      value={val}
                      onChange={(e) => {
                        const next: [string, string, string, string] = [...pot1];
                        next[idx] = e.target.value;
                        setPot1(next);
                      }}
                      placeholder={`Seed ${idx + 3}...`}
                      className="sw-input flex-1 px-3 py-2 font-mono-tech text-xs uppercase"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="sw-panel-elevated p-4">
              <div
                className="font-display text-xs tracking-wider text-center pb-2 mb-3 border-b border-[var(--sw-dim)]"
                style={{ color: 'var(--sw-bright)' }}
              >
                POT 2 (SEEDS 7–10)
              </div>
              <div className="space-y-2.5">
                {pot2.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <span className="font-mono-tech text-xs w-6 text-right" style={{ color: 'var(--sw-muted)' }}>
                      {idx + 7}
                    </span>
                    <input
                      type="text"
                      list="clubsDatalist"
                      value={val}
                      onChange={(e) => {
                        const next: [string, string, string, string] = [...pot2];
                        next[idx] = e.target.value;
                        setPot2(next);
                      }}
                      placeholder={`Seed ${idx + 7}...`}
                      className="sw-input flex-1 px-3 py-2 font-mono-tech text-xs uppercase"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="text-center text-xs font-mono-tech" style={{ color: 'var(--sw-danger)' }}>
              {errorMsg}
            </div>
          )}

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={startDraw}
              className="sw-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-xs uppercase whitespace-nowrap"
            >
              <Shuffle className="w-4 h-4" />
              Start Heist Draw
            </button>
          </div>
        </div>
      ) : (
        <div className="sw-panel p-8 flex flex-col items-center justify-center min-h-[460px] text-center">
          <div
            className="font-display text-xl sm:text-2xl tracking-wider uppercase sw-text-glow mb-8"
            style={{ color: 'var(--sw-primary)' }}
          >
            {statusText}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full max-w-3xl mb-8">
            <div
              className="flex-1 w-full min-h-[76px] px-4 py-4 rounded flex items-center justify-center font-mono-tech text-xl sm:text-2xl font-bold uppercase transition-all"
              style={
                slot1Locked
                  ? {
                      border: '2px solid var(--sw-primary)',
                      backgroundColor: 'var(--sw-glow-soft)',
                      color: 'var(--sw-bright)',
                      boxShadow: '0 0 18px var(--sw-glow-soft)',
                    }
                  : {
                      border: '2px dashed var(--sw-border-strong)',
                      backgroundColor: 'var(--sw-bg)',
                      color: 'var(--sw-num)',
                    }
              }
            >
              {slot1}
            </div>
            <span className="font-display text-lg" style={{ color: 'var(--sw-muted)' }}>
              VS
            </span>
            <div
              className="flex-1 w-full min-h-[76px] px-4 py-4 rounded flex items-center justify-center font-mono-tech text-xl sm:text-2xl font-bold uppercase transition-all"
              style={
                slot2Locked
                  ? {
                      border: '2px solid var(--sw-primary)',
                      backgroundColor: 'var(--sw-glow-soft)',
                      color: 'var(--sw-bright)',
                      boxShadow: '0 0 18px var(--sw-glow-soft)',
                    }
                  : {
                      border: '2px dashed var(--sw-border-strong)',
                      backgroundColor: 'var(--sw-bg)',
                      color: 'var(--sw-num)',
                    }
              }
            >
              {slot2}
            </div>
          </div>

          {/* Drawn Fixtures Grid */}
          {lockedMatches.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full max-w-3xl mb-8">
              {lockedMatches.map((m, idx) => (
                <div
                  key={idx}
                  className="sw-panel-elevated px-4 py-3 flex items-center justify-between gap-3 font-mono-tech text-xs sm:text-sm"
                >
                  <span
                    className="flex-1 text-right font-bold truncate"
                    style={{ color: 'var(--sw-num)' }}
                  >
                    {m.home}
                  </span>
                  <span className="text-xs font-bold" style={{ color: 'var(--sw-primary)' }}>
                    VS
                  </span>
                  <span
                    className="flex-1 text-left font-bold truncate"
                    style={{ color: 'var(--sw-num)' }}
                  >
                    {m.away}
                  </span>
                </div>
              ))}
            </div>
          )}

          {isComplete && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleReset}
                className="sw-btn inline-flex items-center gap-2 px-4 py-2 text-xs whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Draw
              </button>
              <button
                type="button"
                onClick={() => void handleExportFinalPng()}
                className="sw-btn inline-flex items-center gap-2 px-4 py-2 text-xs whitespace-nowrap"
              >
                <ImageDown className="w-3.5 h-3.5" />
                Export Final PNG
              </button>
              <button
                type="button"
                disabled={exportingGif}
                onClick={() => void handleExportGif()}
                className="sw-btn-confirm inline-flex items-center gap-2 px-5 py-2 text-xs whitespace-nowrap disabled:opacity-50"
              >
                <Film className="w-3.5 h-3.5" />
                {exportingGif ? `Encoding GIF ${gifProgress}%` : 'Export Draw GIF'}
              </button>
            </div>
          )}
        </div>
      )}

      <HoloStagePedestal label="Leonida State Heist" />
    </div>
  );
};
