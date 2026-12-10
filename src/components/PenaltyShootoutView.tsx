import React, { useEffect, useRef, useState } from 'react';
import { Film, ImageDown, Play, RotateCcw } from 'lucide-react';
import type { ClubMeta, ShootoutEvent, StarWarsTheme } from '../types';
import { drawClubCrestCanvas, getClubMeta } from '../utils/clubIdentity';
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
  traceHexCapsule,
} from '../utils/imageExport';
import { playBroadcastCue } from '../utils/starWarsAudio';
import { ClubCrest } from './ClubCrest';
import { HoloStagePedestal } from './StarWarsHud';

interface PenaltyShootoutViewProps {
  clubPlayers: Record<string, string[]>;
  clubMeta?: Record<string, ClubMeta>;
  theme: StarWarsTheme;
  soundEnabled?: boolean;
}

export const PenaltyShootoutView: React.FC<PenaltyShootoutViewProps> = ({
  clubPlayers,
  clubMeta,
  theme,
  soundEnabled = false,
}) => {
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [kickersA, setKickersA] = useState<[string, string, string, string, string]>([
    '', '', '', '', '',
  ]);
  const [kickersB, setKickersB] = useState<[string, string, string, string, string]>([
    '', '', '', '', '',
  ]);

  const [inProgress, setInProgress] = useState(false);
  const [isFinal, setIsFinal] = useState(false);
  const [activeEvent, setActiveEvent] = useState<ShootoutEvent | null>(null);
  const [teamsMeta, setTeamsMeta] = useState<{
    a: string;
    b: string;
    pA: string[];
    pB: string[];
  } | null>(null);
  const [exportingGif, setExportingGif] = useState(false);
  const [gifProgress, setGifProgress] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const roundsListRef = useRef<HTMLDivElement | null>(null);
  const gifFramesRef = useRef<CapturedGifFrame[]>([]);
  const intervalRef = useRef<number | null>(null);
  const totalRoundsRef = useRef<number>(5);

  useEffect(() => {
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, []);

  useEffect(() => {
    if (roundsListRef.current) {
      roundsListRef.current.scrollTop = roundsListRef.current.scrollHeight;
    }
  }, [activeEvent]);

  const handleTeamChange = (side: 'A' | 'B', val: string) => {
    if (side === 'A') setTeamA(val);
    else setTeamB(val);

    const upper = val.trim().toUpperCase();
    const roster = clubPlayers[upper];
    if (roster) {
      const filled: [string, string, string, string, string] = [
        roster[0] || '',
        roster[1] || '',
        roster[2] || '',
        roster[3] || '',
        roster[4] || '',
      ];
      if (side === 'A') setKickersA(filled);
      else setKickersB(filled);
    }
  };

  const renderShootoutToCanvas = (
    canvas: HTMLCanvasElement,
    ev: ShootoutEvent,
    finalFrame: boolean,
    meta: { a: string; b: string; pA: string[]; pB: string[] },
    totalRoundsForHeight: number,
    scale = 1
  ) => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    const c = STAR_WARS_PALETTES[theme];
    const maxRounds = Math.max(5, totalRoundsForHeight, ev.round);
    const w = 920;
    const h = 390 + maxRounds * 44 + 124;

    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    drawHolonetBroadcastBackdrop(
      ctx,
      w,
      h,
      theme,
      'VICE CITY PENALTY SHOOTOUT',
      finalFrame ? 'FINAL RESULT' : `ROUND ${ev.round}`,
      {
        kicker: 'VICE CITY LIVE MATCH SIMULATOR',
        compact: true,
      }
    );

    // Dual Chamfered Team Scoreboard Header
    drawChamferedCard(ctx, 44, 108, w - 88, 104, c, {
      cut: 10,
      fill: c.panelAlt,
      border: c.holo,
      cornerColor: c.primary,
    });

    // Left Team Crest & Nameplate
    drawClubCrestCanvas(ctx, 84, 160, 22, getClubMeta(meta.a, clubMeta));
    ctx.textBaseline = 'middle';
    ctx.font = '400 22px "Anton", sans-serif';
    ctx.fillStyle = c.bright;
    ctx.textAlign = 'left';
    ctx.fillText(clipText(ctx, meta.a, 225), 116, 160);

    // Right Team Crest & Nameplate
    drawClubCrestCanvas(ctx, w - 84, 160, 22, getClubMeta(meta.b, clubMeta));
    ctx.textAlign = 'right';
    ctx.fillText(clipText(ctx, meta.b, 225), w - 116, 160);

    // Center Score Pods
    drawChamferedCard(ctx, 356, 124, 78, 72, c, {
      cut: 8,
      fill: c.bgDeep,
      border: ev.aScore > ev.bScore && finalFrame ? c.promo : c.primary,
    });
    drawChamferedCard(ctx, 486, 124, 78, 72, c, {
      cut: 8,
      fill: c.bgDeep,
      border: ev.bScore > ev.aScore && finalFrame ? c.promo : c.primary,
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = c.num;
    ctx.shadowColor = c.holoGlow;
    ctx.shadowBlur = 12;
    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.fillText(String(ev.aScore), 395, 162);
    ctx.fillText(String(ev.bScore), 525, 162);
    ctx.restore();

    ctx.font = '400 18px "Anton", sans-serif';
    ctx.fillStyle = c.holo;
    ctx.textAlign = 'center';
    ctx.fillText('VS', w / 2, 160);

    // Animated Status Cartridge
    let status = '';
    let statusBorder = c.holo;
    let statusFill = c.panel;
    let statusText = c.primary;
    if (finalFrame) {
      status = 'SHOOTOUT COMPLETE';
      statusBorder = c.primary;
      statusFill = c.panelAlt;
      statusText = c.primary;
    } else if (ev.type === 'prep') {
      status = `ROUND ${ev.round} · ${ev.kicker} (${ev.team === 'A' ? meta.a : meta.b}) STEPS UP`;
      statusBorder = c.holo;
      statusText = c.bright;
    } else if (ev.result) {
      status = `GOAL! ${ev.kicker} CONVERTS!`;
      statusBorder = c.promo;
      statusFill = 'rgba(31, 242, 156, 0.16)';
      statusText = c.promo;
    } else {
      status = `MISSED! ${ev.kicker} DENIED!`;
      statusBorder = c.danger;
      statusFill = 'rgba(255, 69, 96, 0.16)';
      statusText = c.danger;
    }

    traceHexCapsule(ctx, 130, 226, w - 260, 34, 14);
    ctx.fillStyle = statusFill;
    ctx.fill();
    ctx.strokeStyle = statusBorder;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillStyle = statusText;
    ctx.textAlign = 'center';
    ctx.fillText(clipText(ctx, status, w - 310), w / 2, 244);

    // Kick Rounds List
    let y = 282;
    for (let i = 0; i < maxRounds; i++) {
      const isActiveRow = !finalFrame && i === ev.round - 1;
      drawChamferedCard(ctx, 64, y, w - 128, 36, c, {
        cut: 5,
        fill: isActiveRow ? c.panelAlt : i % 2 === 0 ? c.panel : 'rgba(5, 16, 40, 0.48)',
        border: isActiveRow ? c.holo : c.dim,
        highlightTop: isActiveRow,
      });

      const cy = y + 18;
      ctx.font = '400 13px "Anton", sans-serif';
      ctx.fillStyle = isActiveRow ? c.primary : c.muted;
      ctx.textAlign = 'center';
      ctx.fillText(`RD ${i + 1}`, w / 2, cy);

      const aName = meta.pA[i % 5] || `KICKER ${(i % 5) + 1}`;
      const bName = meta.pB[i % 5] || `KICKER ${(i % 5) + 1}`;

      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = ev.aHist[i] ? c.num : c.muted;
      ctx.fillText(clipText(ctx, aName, 250), 344, cy);

      ctx.textAlign = 'left';
      ctx.fillStyle = ev.bHist[i] ? c.num : c.muted;
      ctx.fillText(clipText(ctx, bName, 250), w - 344, cy);

      const drawKickOrb = (ox: number, res: string | undefined) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(ox, cy, 13, 0, Math.PI * 2);
        if (res === '✓') {
          ctx.shadowColor = 'rgba(31, 242, 156, 0.65)';
          ctx.shadowBlur = 10;
          ctx.fillStyle = c.promo;
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#031510';
          ctx.font = '700 15px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('✓', ox, cy + 1);
        } else if (res === 'X') {
          ctx.shadowColor = 'rgba(255, 69, 96, 0.55)';
          ctx.shadowBlur = 8;
          ctx.fillStyle = 'rgba(255, 69, 96, 0.22)';
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = c.danger;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = c.danger;
          ctx.font = '700 14px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('✕', ox, cy + 1);
        } else if (res === '•') {
          ctx.fillStyle = c.bgDeep;
          ctx.fill();
          ctx.strokeStyle = c.primary;
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = c.primary;
          ctx.beginPath();
          ctx.arc(ox, cy, 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = c.bgDeep;
          ctx.fill();
          ctx.strokeStyle = c.dim;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      };

      drawKickOrb(382, ev.aHist[i]);
      drawKickOrb(w - 382, ev.bHist[i]);
      y += 44;
    }

    // Celebratory Winner Banner
    if (finalFrame) {
      const winner = ev.aScore > ev.bScore ? meta.a : meta.b;
      drawChamferedCard(ctx, 130, y + 12, w - 260, 88, c, {
        cut: 12,
        fill: c.panelAlt,
        border: c.primary,
        cornerColor: c.promo,
      });

      ctx.save();
      ctx.fillStyle = c.primary;
      ctx.shadowColor = c.glow;
      ctx.shadowBlur = 14;
      ctx.textAlign = 'center';
      ctx.font = '400 26px "Anton", sans-serif';
      ctx.fillText(clipText(ctx, `${winner} WINS!`, w - 310), w / 2, y + 46);
      ctx.restore();

      ctx.fillStyle = c.bright;
      ctx.textAlign = 'center';
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillText(`FINAL SHOOTOUT SCORE: ${meta.a} ${ev.aScore} – ${ev.bScore} ${meta.b}`, w / 2, y + 76);
    }

    ctx.textBaseline = 'alphabetic';
    return ctx;
  };

  const captureShootoutFrame = (
    ev: ShootoutEvent,
    finalFrame: boolean,
    meta: { a: string; b: string; pA: string[]; pB: string[] },
    delayMs: number
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = renderShootoutToCanvas(canvas, ev, finalFrame, meta, totalRoundsRef.current, 1);
    if (!ctx) return;

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    gifFramesRef.current.push({
      data: imgData.data,
      width: canvas.width,
      height: canvas.height,
      delayMs,
    });
  };

  const startShootout = () => {
    const tA = teamA.trim().toUpperCase() || 'TEAM A';
    const tB = teamB.trim().toUpperCase() || 'TEAM B';
    const pA = kickersA.map((k, i) => k.trim().toUpperCase() || `PLAYER ${i + 1}`);
    const pB = kickersB.map((k, i) => k.trim().toUpperCase() || `PLAYER ${i + 1}`);

    let aScore = 0;
    let bScore = 0;
    const aHistory: string[] = [];
    const bHistory: string[] = [];
    let round = 1;
    const events: ShootoutEvent[] = [];
    let aLeft = 5;
    let bLeft = 5;

    while (true) {
      const aKicker = pA[(round - 1) % 5] || `KICKER ${((round - 1) % 5) + 1}`;
      const aGoal = Math.random() > 0.3;
      events.push({
        type: 'prep',
        team: 'A',
        kicker: aKicker,
        result: null,
        aScore,
        bScore,
        aHist: [...aHistory, '•'],
        bHist: [...bHistory],
        round,
      });
      if (aGoal) aScore++;
      aHistory.push(aGoal ? '✓' : 'X');
      events.push({
        type: 'shot',
        team: 'A',
        kicker: aKicker,
        result: aGoal,
        aScore,
        bScore,
        aHist: [...aHistory],
        bHist: [...bHistory],
        round,
      });

      if (round <= 5) aLeft--;
      if (round <= 5 && (aScore > bScore + bLeft || bScore > aScore + aLeft)) break;

      const bKicker = pB[(round - 1) % 5] || `KICKER ${((round - 1) % 5) + 1}`;
      const bGoal = Math.random() > 0.3;
      events.push({
        type: 'prep',
        team: 'B',
        kicker: bKicker,
        result: null,
        aScore,
        bScore,
        aHist: [...aHistory],
        bHist: [...bHistory, '•'],
        round,
      });
      if (bGoal) bScore++;
      bHistory.push(bGoal ? '✓' : 'X');
      events.push({
        type: 'shot',
        team: 'B',
        kicker: bKicker,
        result: bGoal,
        aScore,
        bScore,
        aHist: [...aHistory],
        bHist: [...bHistory],
        round,
      });

      if (round <= 5) bLeft--;
      if (round <= 5 && (aScore > bScore + bLeft || bScore > aScore + aLeft)) break;

      if (round >= 5 && aScore !== bScore) break;
      round++;
    }

    const meta = { a: tA, b: tB, pA, pB };
    totalRoundsRef.current = Math.max(5, events[events.length - 1]?.round ?? 5);
    setTeamsMeta(meta);
    setInProgress(true);
    setIsFinal(false);
    gifFramesRef.current = [];

    document.fonts.ready.then(() => {
      const startEv: ShootoutEvent = {
        type: 'prep',
        team: 'A',
        kicker: pA[0],
        result: null,
        aScore: 0,
        bScore: 0,
        aHist: [],
        bHist: [],
        round: 1,
      };
      setActiveEvent(startEv);
      captureShootoutFrame(startEv, false, meta, 1200);

      let step = 0;
      intervalRef.current = window.setInterval(() => {
        if (step >= events.length) {
          if (intervalRef.current) window.clearInterval(intervalRef.current);
          const finalEv = events[events.length - 1];
          setActiveEvent(finalEv);
          setIsFinal(true);
          playBroadcastCue('winner', theme, soundEnabled);
          captureShootoutFrame(finalEv, true, meta, 2800);
          return;
        }
        const ev = events[step];
        setActiveEvent(ev);
        if (ev.type === 'shot') {
          playBroadcastCue(ev.result ? 'goal' : 'miss', theme, soundEnabled);
        }
        captureShootoutFrame(ev, false, meta, 1100);
        step++;
      }, 1150);
    });
  };

  const resetShootout = () => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    setInProgress(false);
    setIsFinal(false);
    setActiveEvent(null);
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
      downloadBlob(blob, 'vice_city_shootout.gif');
    } finally {
      setExportingGif(false);
      setGifProgress(0);
    }
  };

  const handleExportFinalPng = async () => {
    if (!activeEvent || !teamsMeta) return;
    await document.fonts.ready;
    const hiCanvas = document.createElement('canvas');
    renderShootoutToCanvas(hiCanvas, activeEvent, true, teamsMeta, totalRoundsRef.current, 2);
    downloadCanvasPng(hiCanvas, 'vice_city_shootout_final.png');
  };

  const statusLine = (() => {
    if (!activeEvent || !teamsMeta) return 'PREPARING SHOOTOUT...';
    if (isFinal) return 'SHOOTOUT COMPLETE';
    if (activeEvent.type === 'prep') {
      return `Round ${activeEvent.round} — ${
        activeEvent.team === 'A' ? teamsMeta.a : teamsMeta.b
      } to shoot`;
    }
    return `${activeEvent.kicker} ${activeEvent.result ? 'SCORES!' : 'MISSES!'}`;
  })();

  const maxRounds = Math.max(5, activeEvent?.round ?? 5);

  return (
    <div className="space-y-5">
      <canvas ref={canvasRef} className="hidden" />

      {!inProgress ? (
        <div className="sw-panel p-6 space-y-5">
          <div>
            <h3
              className="font-display text-lg tracking-wider uppercase"
              style={{ color: 'var(--sw-primary)' }}
            >
              Compile Vice City Shootout Roster
            </h3>
            <p className="text-xs mt-1" style={{ color: 'var(--sw-muted)' }}>
              Select a club from the Master Registry to auto-load their starting 5 kickers. If the
              shootout reaches sudden death, the roster loops seamlessly.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Team A */}
            <div className="sw-panel-elevated p-4 space-y-2.5">
              <input
                type="text"
                list="clubsDatalist"
                value={teamA}
                onChange={(e) => handleTeamChange('A', e.target.value)}
                placeholder="TEAM A"
                className="sw-input w-full px-3 py-2.5 font-mono-tech text-xs font-bold uppercase mb-1"
              />
              {kickersA.map((kicker, idx) => (
                <input
                  key={idx}
                  type="text"
                  value={kicker}
                  onChange={(e) => {
                    const next: [string, string, string, string, string] = [...kickersA];
                    next[idx] = e.target.value;
                    setKickersA(next);
                  }}
                  placeholder={`Kicker ${idx + 1}`}
                  className="sw-cell-input w-full px-3 py-2 text-xs text-center uppercase border border-[var(--sw-dim)]"
                />
              ))}
            </div>

            {/* Team B */}
            <div className="sw-panel-elevated p-4 space-y-2.5">
              <input
                type="text"
                list="clubsDatalist"
                value={teamB}
                onChange={(e) => handleTeamChange('B', e.target.value)}
                placeholder="TEAM B"
                className="sw-input w-full px-3 py-2.5 font-mono-tech text-xs font-bold uppercase text-right mb-1"
              />
              {kickersB.map((kicker, idx) => (
                <input
                  key={idx}
                  type="text"
                  value={kicker}
                  onChange={(e) => {
                    const next: [string, string, string, string, string] = [...kickersB];
                    next[idx] = e.target.value;
                    setKickersB(next);
                  }}
                  placeholder={`Kicker ${idx + 1}`}
                  className="sw-cell-input w-full px-3 py-2 text-xs text-center uppercase border border-[var(--sw-dim)]"
                />
              ))}
            </div>
          </div>

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={startShootout}
              className="sw-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-xs uppercase whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              Start Shootout
            </button>
          </div>
        </div>
      ) : (
        <div className="sw-panel p-6 text-center space-y-5">
          {/* Scoreboard Header */}
          <div className="flex items-center justify-center gap-3 sm:gap-4">
            <div className="flex-1 flex items-center justify-end gap-2.5 min-w-0">
              <div
                className="text-right font-display text-lg sm:text-2xl uppercase truncate"
                style={{ color: 'var(--sw-bright)' }}
              >
                {teamsMeta?.a}
              </div>
              {teamsMeta?.a && <ClubCrest name={teamsMeta.a} clubMeta={clubMeta} size={34} />}
            </div>
            <span className="font-display text-sm shrink-0" style={{ color: 'var(--sw-muted)' }}>
              VS
            </span>
            <div className="flex-1 flex items-center justify-start gap-2.5 min-w-0">
              {teamsMeta?.b && <ClubCrest name={teamsMeta.b} clubMeta={clubMeta} size={34} />}
              <div
                className="text-left font-display text-lg sm:text-2xl uppercase truncate"
                style={{ color: 'var(--sw-bright)' }}
              >
                {teamsMeta?.b}
              </div>
            </div>
          </div>

          <div
            className="flex items-center justify-center gap-6 font-mono-tech text-6xl font-bold leading-none tabular-nums sw-text-glow"
            style={{ color: 'var(--sw-num)' }}
          >
            <span>{activeEvent?.aScore ?? 0}</span>
            <span className="text-3xl" style={{ color: 'var(--sw-muted)' }}>
              –
            </span>
            <span>{activeEvent?.bScore ?? 0}</span>
          </div>

          <div
            className="font-mono-tech text-sm font-bold uppercase tracking-wider min-h-[24px]"
            style={{ color: 'var(--sw-primary)' }}
          >
            {statusLine}
          </div>

          {/* Rounds List */}
          <div
            ref={roundsListRef}
            className="max-w-xl mx-auto max-h-80 overflow-y-auto space-y-3 py-2 px-1"
          >
            {Array.from({ length: maxRounds }, (_, i) => {
              const aM = activeEvent?.aHist[i];
              const bM = activeEvent?.bHist[i];
              const aName = teamsMeta?.pA[i % 5] ?? '';
              const bName = teamsMeta?.pB[i % 5] ?? '';

              const badgeStyle = (mark: string | undefined): React.CSSProperties => {
                if (mark === '✓') {
                  return {
                    backgroundColor: 'var(--sw-promo)',
                    color: '#05070d',
                  };
                }
                if (mark === 'X') {
                  return {
                    backgroundColor: 'var(--sw-surface-elevated)',
                    border: '1.5px solid var(--sw-danger)',
                    color: 'var(--sw-danger)',
                  };
                }
                if (mark === '•') {
                  return {
                    backgroundColor: 'var(--sw-surface-elevated)',
                    border: '1.5px dashed var(--sw-primary)',
                    color: 'var(--sw-primary)',
                  };
                }
                return {
                  border: '1px solid var(--sw-dim)',
                };
              };

              return (
                <div key={i} className="flex items-center justify-center gap-3">
                  <div
                    className="flex-1 text-right font-mono-tech text-xs sm:text-sm truncate uppercase"
                    style={{ opacity: aM ? 1 : 0.4, color: 'var(--sw-num)' }}
                  >
                    {aName}
                  </div>
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-mono-tech text-sm font-bold shrink-0 ${
                      aM === '•' ? 'animate-pulse' : ''
                    }`}
                    style={badgeStyle(aM)}
                  >
                    {aM && aM !== '•' ? aM : ''}
                  </div>
                  <div
                    className="w-16 text-center font-mono-tech text-xs shrink-0"
                    style={{ color: 'var(--sw-muted)' }}
                  >
                    Rd {i + 1}
                  </div>
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-mono-tech text-sm font-bold shrink-0 ${
                      bM === '•' ? 'animate-pulse' : ''
                    }`}
                    style={badgeStyle(bM)}
                  >
                    {bM && bM !== '•' ? bM : ''}
                  </div>
                  <div
                    className="flex-1 text-left font-mono-tech text-xs sm:text-sm truncate uppercase"
                    style={{ opacity: bM ? 1 : 0.4, color: 'var(--sw-num)' }}
                  >
                    {bName}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sleek GTA "Shootout Complete" Celebration Banner */}
          {isFinal && activeEvent && teamsMeta && (
            <div
              className="rounded-xl border px-6 py-4 max-w-md mx-auto backdrop-blur-xl"
              style={{
                background:
                  'linear-gradient(110deg, rgba(255, 209, 102, 0.16) 0%, rgba(255, 107, 129, 0.16) 55%, rgba(16, 12, 30, 0.88) 100%)',
                borderColor: 'rgba(255, 209, 102, 0.45)',
              }}
            >
              <div className="font-script text-xs mb-1" style={{ color: '#ffd166' }}>
                Shootout Complete · Vice Beach
              </div>
              <h3 className="font-display text-2xl uppercase tracking-wide text-white">
                {activeEvent.aScore > activeEvent.bScore ? teamsMeta.a : teamsMeta.b} WINS!
              </h3>
              <p className="font-mono-tech text-xs mt-1.5" style={{ color: '#ffd166' }}>
                FINAL SCORE: {teamsMeta.a} {activeEvent.aScore} – {activeEvent.bScore} {teamsMeta.b}
              </p>
            </div>
          )}

          {/* Action Buttons */}
          {isFinal && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={resetShootout}
                className="sw-btn inline-flex items-center gap-2 px-4 py-2 text-xs whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset &amp; Play Again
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
                {exportingGif ? `Encoding GIF ${gifProgress}%` : 'Export Shootout GIF'}
              </button>
            </div>
          )}
        </div>
      )}

      <HoloStagePedestal label="Vice Beach Shootout" />
    </div>
  );
};
