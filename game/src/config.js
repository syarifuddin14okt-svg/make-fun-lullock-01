// Lullock — tuning for one slow wind-down session.
// Every number here is chosen to keep the session unhurried: nothing
// moves fast, nothing flashes, nothing can be failed.
export const CONFIG = {
  width: 1280,
  height: 720,
  wheel: { x: 640, y: 372, radius: 218, ringWidth: 26 },
  // The wheel turns at most this fast, however hard the player drags.
  maxTurnDegPerSec: 26,
  keyTurnDegPerSec: 20,
  // A notch counts as settled when it rests this close to the top marker.
  settleToleranceDeg: 5,
  // How long the notch must rest inside the tolerance before it settles.
  settleHoldSec: 0.9,
  // Three notches, one per settle, spaced around the wheel.
  notchAnglesDeg: [90, 210, 330],
  // Dimming: the black veil's alpha at each settle count (0..3).
  dimBySettles: [0.0, 0.18, 0.36, 0.55],
  // Ambient tone's master volume at each settle count (0..3).
  volumeBySettles: [0.055, 0.04, 0.027, 0.016],
  // The breathing cue: seconds in, seconds out, how many breaths.
  breath: { inSec: 4, outSec: 6, breaths: 3 },
  // Palette: a dusky blue that deepens as the session dims.
  colors: {
    skyTop: '#2b3a5e',
    skyBottom: '#141a30',
    star: '#f5edd0',
    wheelRing: '#8fa3c8',
    wheelFace: '#1d2742',
    notch: '#e8d9a0',
    notchSettled: '#bfe3c0',
    marker: '#ffe9a8',
    text: '#e9e4d4',
    textDim: '#a9b2c8',
  },
};
