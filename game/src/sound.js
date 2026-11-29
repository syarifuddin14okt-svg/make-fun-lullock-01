// Lullock — sound: one quiet ambient tone that fades as the session
// dims, plus a soft chime each time a notch settles. Everything is
// synthesized with WebAudio; no audio files, no network. Sound starts
// only after the player presses Begin (browsers require a gesture),
// and M or the mute button silences it at any time.
import { CONFIG } from './config.js';

export function createSound() {
  return {
    ctx: null,
    master: null,
    padGain: null,
    muted: false,
    // Volume the session has earned: set by settles, eased toward in update.
    targetVolume: CONFIG.volumeBySettles[0],
    started: false,
  };
}

function buildPad(sound) {
  const ctx = sound.ctx;
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  sound.master = master;

  // Two low sines a fifth apart, the whole of the "music": a slow hum.
  const padGain = ctx.createGain();
  padGain.gain.value = 1;
  padGain.connect(master);
  sound.padGain = padGain;

  const freqs = [110.0, 164.81, 220.0];
  const gains = [0.5, 0.32, 0.16];
  freqs.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gains[i];
    osc.connect(g);
    g.connect(padGain);
    osc.start();
  });

  // A slow swell so the hum breathes instead of sitting flat.
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.25;
  lfo.connect(lfoGain);
  lfoGain.connect(padGain.gain);
  lfo.start();

  // Very quiet filtered noise, like a room at night.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.05;
  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(master);
  noise.start();
}

export function startSound(sound) {
  if (sound.started) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    sound.ctx = new Ctx();
    buildPad(sound);
    sound.started = true;
    sound.master.gain.setTargetAtTime(
      sound.muted ? 0 : sound.targetVolume, sound.ctx.currentTime, 1.2,
    );
  } catch {
    // No audio on this machine: the game stays silent and still plays.
    sound.ctx = null;
  }
}

// Called on each settle: the tone quiets one step, matching the dimming.
export function setSettleCount(sound, settles) {
  const idx = Math.max(0, Math.min(CONFIG.volumeBySettles.length - 1, settles));
  sound.targetVolume = CONFIG.volumeBySettles[idx];
  if (sound.ctx && sound.master && !sound.muted) {
    sound.master.gain.setTargetAtTime(sound.targetVolume, sound.ctx.currentTime, 2.5);
  }
}

export function setMuted(sound, muted) {
  sound.muted = muted;
  if (sound.ctx && sound.master) {
    sound.master.gain.setTargetAtTime(
      muted ? 0 : sound.targetVolume, sound.ctx.currentTime, 0.4,
    );
  }
}

// A soft two-note chime when a notch settles. Quiet on purpose.
export function playChime(sound) {
  if (!sound.ctx || !sound.master || sound.muted) return;
  const t0 = sound.ctx.currentTime;
  [523.25, 783.99].forEach((freq, i) => {
    const osc = sound.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = sound.ctx.createGain();
    const start = t0 + i * 0.18;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(0.12, start + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 2.2);
    osc.connect(g);
    g.connect(sound.master);
    osc.start(start);
    osc.stop(start + 2.4);
  });
}
