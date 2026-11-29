// Lullock — the puzzle itself: one wheel, three notches, one quiet marker.
// The player turns the wheel (drag, or the left/right arrows) until the
// next unsettled notch rests under the marker at the top. There is no
// timer, no score and no wrong move: a notch simply settles when it is
// held gently in place, and the session moves on.
import { CONFIG } from './config.js';

function normDeg(a) {
  let v = a % 360;
  if (v < 0) v += 360;
  return v;
}

// Smallest signed difference between two angles, in degrees (-180..180).
function angleDiffDeg(a, b) {
  let d = normDeg(a) - normDeg(b);
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

export function createPuzzle() {
  return {
    // The wheel's current rotation, in degrees. 0 means notch 0 points down.
    angleDeg: 0,
    // Where the wheel is easing toward (drag or keys set this).
    targetDeg: 0,
    // Notches already settled, in order.
    settled: 0,
    // Seconds the current notch has rested inside the tolerance.
    holdSec: 0,
    // True while the settle glow is playing out.
    settling: false,
    settlingSec: 0,
  };
}

// The angle (on the wheel) of the next notch that still needs settling.
export function nextNotchAngle(puzzle) {
  return CONFIG.notchAnglesDeg[puzzle.settled] ?? null;
}

// The marker sits at the top of the wheel: a notch is under it when the
// wheel has turned so the notch's angle plus the wheel's rotation is 270deg.
export function notchOffsetDeg(puzzle) {
  const notch = nextNotchAngle(puzzle);
  if (notch === null) return 0;
  return angleDiffDeg(notch + puzzle.angleDeg, 270);
}

export function isComplete(puzzle) {
  return puzzle.settled >= CONFIG.notchAnglesDeg.length;
}

// Drag state: the pointer angle and wheel angle where the drag began,
// so the wheel follows the pointer one-to-one, never jumping.
export function beginDrag(puzzle, pointerAngleDeg) {
  puzzle.dragStartPointerDeg = pointerAngleDeg;
  puzzle.dragStartWheelDeg = puzzle.angleDeg;
  puzzle.dragging = true;
}

export function dragTo(puzzle, pointerAngleDeg) {
  if (!puzzle.dragging) return;
  const moved = pointerAngleDeg - puzzle.dragStartPointerDeg;
  puzzle.targetDeg = puzzle.dragStartWheelDeg + moved;
}

export function endDrag(puzzle) {
  puzzle.dragging = false;
}

// Turn the wheel by a delta, clamped to the gentle pace in update().
export function nudge(puzzle, deltaDeg) {
  puzzle.targetDeg = puzzle.targetDeg + deltaDeg;
}

export function updatePuzzle(puzzle, dtSec, onSettle) {
  if (isComplete(puzzle)) return;
  if (puzzle.settling) {
    puzzle.settlingSec += dtSec;
    if (puzzle.settlingSec >= 1.4) {
      puzzle.settling = false;
      puzzle.settlingSec = 0;
    }
    return;
  }
  // Ease toward the target at the gentle pace, never faster.
  const maxStep = CONFIG.maxTurnDegPerSec * dtSec;
  const diff = angleDiffDeg(puzzle.targetDeg, puzzle.angleDeg);
  const step = Math.max(-maxStep, Math.min(maxStep, diff));
  puzzle.angleDeg = normDeg(puzzle.angleDeg + step);

  const offset = Math.abs(notchOffsetDeg(puzzle));
  if (offset <= CONFIG.settleToleranceDeg) {
    puzzle.holdSec += dtSec;
    if (puzzle.holdSec >= CONFIG.settleHoldSec) {
      puzzle.settled += 1;
      puzzle.holdSec = 0;
      puzzle.settling = true;
      puzzle.settlingSec = 0;
      if (onSettle) onSettle(puzzle.settled);
    }
  } else {
    puzzle.holdSec = 0;
  }
}

// Fraction of the session done, 0..1, for the dimming and the quieting.
export function progress(puzzle) {
  return puzzle.settled / CONFIG.notchAnglesDeg.length;
}
