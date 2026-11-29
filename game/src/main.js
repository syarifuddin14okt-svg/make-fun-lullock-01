// Lullock — bootstrap, input and the main loop.
// One slow rotating puzzle: drag the moon wheel (or the arrow keys) to
// rest each star under the marker. Each settle dims the scene and quiets
// the tone a step; after the third, a short breathing cue closes the
// session. No score, no timer, no fail state.
import { CONFIG } from './config.js';
import { createPuzzle, updatePuzzle, isComplete, beginDrag, dragTo, endDrag, nudge, notchOffsetDeg } from './puzzle.js';
import { createSound, startSound, setSettleCount, setMuted, playChime } from './sound.js';
import { createBreath, startBreath, updateBreath } from './breath.js';
import { render } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const game = {
  screen: 'title', // 'title' | 'play' | 'breath' | 'done'
  puzzle: createPuzzle(),
  sound: createSound(),
  breath: createBreath(),
  beginButton: { x: 540, y: 618, w: 200, h: 48 },
};

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = CONFIG.width * dpr;
  canvas.height = CONFIG.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
window.addEventListener('resize', resize);

function announce(text) {
  statusEl.textContent = text;
}

function beginSession() {
  if (game.screen !== 'title') return;
  game.screen = 'play';
  startSound(game.sound);
  announce('The puzzle has begun. Turn the wheel slowly.');
}

function onSettle(settledCount) {
  setSettleCount(game.sound, settledCount);
  playChime(game.sound);
  announce(`Star ${settledCount} of 3 settled. The room grows dimmer and quieter.`);
  if (isComplete(game.puzzle)) {
    setTimeout(() => {
      game.screen = 'breath';
      startBreath(game.breath);
      announce('The puzzle is done. Breathe in, breathe out.');
    }, 1500);
  }
}

// --- Input: drag the wheel, or nudge it with the arrow keys. -------------
function pointerAngle(event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * (CONFIG.width / rect.width);
  const y = (event.clientY - rect.top) * (CONFIG.height / rect.height);
  const dx = x - CONFIG.wheel.x;
  const dy = y - CONFIG.wheel.y;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

function insideWheel(event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * (CONFIG.width / rect.width);
  const y = (event.clientY - rect.top) * (CONFIG.height / rect.height);
  const dx = x - CONFIG.wheel.x;
  const dy = y - CONFIG.wheel.y;
  return Math.hypot(dx, dy) <= CONFIG.wheel.radius + 40;
}

function insideBegin(event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * (CONFIG.width / rect.width);
  const y = (event.clientY - rect.top) * (CONFIG.height / rect.height);
  const b = game.beginButton;
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}

let dragging = false;
canvas.addEventListener('pointerdown', (event) => {
  if (game.screen === 'title') {
    if (insideBegin(event)) beginSession();
    return;
  }
  if (game.screen !== 'play') return;
  startSound(game.sound);
  if (insideWheel(event)) {
    dragging = true;
    beginDrag(game.puzzle, pointerAngle(event));
    canvas.setPointerCapture(event.pointerId);
  }
});
canvas.addEventListener('pointermove', (event) => {
  if (!dragging || game.screen !== 'play') return;
  dragTo(game.puzzle, pointerAngle(event));
});
canvas.addEventListener('pointerup', () => {
  dragging = false;
  endDrag(game.puzzle);
});
canvas.addEventListener('pointercancel', () => {
  dragging = false;
  endDrag(game.puzzle);
});

const keysHeld = new Set();
window.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && game.screen === 'title') {
    beginSession();
    return;
  }
  if ((event.key === 'r' || event.key === 'R') && game.screen === 'done') {
    game.puzzle = createPuzzle();
    game.breath = createBreath();
    game.screen = 'title';
    announce('Lullock is ready again.');
    return;
  }
  if (event.key === 'm' || event.key === 'M') {
    setMuted(game.sound, !game.sound.muted);
    announce(game.sound.muted ? 'Sound off.' : 'Sound on.');
    return;
  }
  if (game.screen === 'play' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    event.preventDefault();
    keysHeld.add(event.key);
  }
});
window.addEventListener('keyup', (event) => {
  keysHeld.delete(event.key);
});

// --- The loop: slow, steady, unhurried. ----------------------------------
let lastMs = performance.now();
function frame(nowMs) {
  const dtSec = Math.min(0.05, (nowMs - lastMs) / 1000);
  lastMs = nowMs;
  if (game.screen === 'play') {
    if (keysHeld.has('ArrowLeft')) nudge(game.puzzle, -CONFIG.keyTurnDegPerSec * dtSec);
    if (keysHeld.has('ArrowRight')) nudge(game.puzzle, CONFIG.keyTurnDegPerSec * dtSec);
    updatePuzzle(game.puzzle, dtSec, onSettle);
  }
  if (game.screen === 'breath') {
    updateBreath(game.breath, dtSec);
    if (game.breath.finished) game.screen = 'done';
  }
  render(ctx, game, nowMs / 1000);
  requestAnimationFrame(frame);
}

// Screenshot presets (?shot=start|play|end) for the entry's screenshots.
const params = new URLSearchParams(window.location.search);
applyShot(game, params);
if (game.screen === 'breath' || game.screen === 'play') startSound(game.sound);

// Debug handle for the maker's headless tests (not part of the game).
window.__lullock = {
  get screen() { return game.screen; },
  get settles() { return game.puzzle.settled; },
  get offset() { return notchOffsetDeg(game.puzzle); },
  get dim() { return CONFIG.dimBySettles[game.puzzle.settled]; },
  get muted() { return game.sound.muted; },
  begin: beginSession,
  settleNow(count) {
    game.puzzle.settled = count;
    setSettleCount(game.sound, count);
  },
};

requestAnimationFrame(frame);
// The first frame has drawn: a screenshot runner may capture now.
requestAnimationFrame(() => {
  window.__shotReady = true;
});
