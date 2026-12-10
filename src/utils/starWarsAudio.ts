import type { StarWarsTheme } from '../types';

/**
 * Procedural GTA 6 / Vice City Web Audio synthesizer (100% offline, zero external files):
 * - Crisp Rockstar-style tactical menu selection clicks & muted navigation ticks
 * - Vice City cash payout / money gained chimes
 * - Warm 80s/modern Miami synthwave confirmation swells & brassy chord stings
 * - Muted low-end miss / bust warning thud
 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {
      // ignore until next gesture
    });
  }
  return audioCtx;
}

/**
 * Warm Vice City synthwave power-chord swell (replaces legacy lightsaber ignition).
 * Triggered when switching Vice City visual moods.
 */
export function playLightsaberIgnite(theme: StarWarsTheme, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes =
    theme === 'holonet'
      ? [220.0, 277.18, 329.63, 440.0] // A major neon
      : theme === 'empire'
      ? [196.0, 246.94, 293.66, 392.0] // G major gold
      : [261.63, 329.63, 392.0, 493.88]; // Cmaj7 Vice Sunset

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(1.6, now);
  filter.frequency.setValueAtTime(420, now);
  filter.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
  filter.frequency.exponentialRampToValueAtTime(760, now + 0.42);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.055, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

  filter.connect(gain);
  gain.connect(ctx.destination);

  notes.forEach((f) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, now);
    osc.connect(filter);
    osc.start(now);
    osc.stop(now + 0.46);
  });
}

/**
 * Crisp Vice City UI lock / confirm pop.
 */
export function playBlasterPew(theme: StarWarsTheme, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const base = theme === 'holonet' ? 680 : theme === 'empire' ? 580 : 620;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(base * 1.42, now + 0.065);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.068, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.1);
}

/**
 * Vice City Cash Payout / Money Gained bright metallic dual-chime ("ka-ching!").
 */
export function playDroidChirp(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tones: [number, number, number][] = [
    [0.0, 1046.5, 0.14], // C6
    [0.055, 1318.5, 0.22], // E6
    [0.11, 1567.98, 0.28], // G6
  ];

  tones.forEach(([offset, freq, dur]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + offset);

    gain.gain.setValueAtTime(0.0001, now + offset);
    gain.gain.linearRampToValueAtTime(0.052, now + offset + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
  });
}

/**
 * Clean GTA pause-menu navigation tick — snappy, unobtrusive, satisfying.
 */
export function playHoloClick(theme: StarWarsTheme, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const freq = theme === 'holonet' ? 860 : theme === 'empire' ? 720 : 790;

  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.038);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2200, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.055, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.055);
}

/**
 * Soft neon synth shimmer when toggling overlays or opening special modals.
 */
export function playHoloProjector(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [523.25, 659.25].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.045);

    gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
    gain.gain.linearRampToValueAtTime(0.04, now + idx * 0.045 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.045);
    osc.stop(now + idx * 0.045 + 0.18);
  });
}

/**
 * Mood switcher plays a smooth Vice City synth chord swell.
 */
export function playFactionSwitch(theme: StarWarsTheme, enabled = true): void {
  playLightsaberIgnite(theme, enabled);
}

/**
 * Retro-modern Miami Synthwave Mission-Passed Fanfare!
 * Used for Season Trailer launch and crowning tournament winners.
 */
export function playStarWarsBrassFanfare(theme: StarWarsTheme, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const sequence: Array<{ t: number; dur: number; freqs: number[] }> =
    theme === 'holonet'
      ? [
          { t: 0.0, dur: 0.22, freqs: [220.0, 329.63] },
          { t: 0.24, dur: 0.24, freqs: [277.18, 415.3] },
          { t: 0.5, dur: 0.65, freqs: [220.0, 277.18, 329.63, 440.0] },
        ]
      : [
          { t: 0.0, dur: 0.22, freqs: [261.63, 392.0] },
          { t: 0.24, dur: 0.24, freqs: [293.66, 440.0] },
          { t: 0.5, dur: 0.68, freqs: [261.63, 329.63, 392.0, 523.25] },
        ];

  sequence.forEach(({ t, dur, freqs }) => {
    const start = now + t;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.2, start);
    filter.frequency.setValueAtTime(520, start);
    filter.frequency.exponentialRampToValueAtTime(2600, start + 0.09);
    filter.frequency.exponentialRampToValueAtTime(1100, start + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.052 / Math.sqrt(freqs.length), start + 0.025);
    gain.gain.setValueAtTime(0.044 / Math.sqrt(freqs.length), start + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur + 0.08);

    filter.connect(gain);
    gain.connect(ctx.destination);

    freqs.forEach((f) => {
      [-0.003, 0.003].forEach((detune) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f * (1 + detune), start);
        osc.connect(filter);
        osc.start(start);
        osc.stop(start + dur + 0.1);
      });
    });
  });
}

export type BroadcastCueKind = 'lock' | 'goal' | 'miss' | 'winner' | 'complete';

/**
 * Broadcast cues for Penalty Shootouts, Heist Draws, and Simulations:
 * - lock: Crisp menu lock click
 * - goal: Cash chime celebration
 * - miss: Low muted bass thud
 * - winner / complete: Mission Passed synthwave fanfare
 */
export function playBroadcastCue(
  kind: BroadcastCueKind,
  theme: StarWarsTheme,
  enabled = true
): void {
  if (!enabled) return;

  if (kind === 'lock') {
    playBlasterPew(theme, true);
    return;
  }

  if (kind === 'goal') {
    playDroidChirp(true);
    return;
  }

  if (kind === 'miss') {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.24);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
    return;
  }

  playStarWarsBrassFanfare(theme, true);
}
