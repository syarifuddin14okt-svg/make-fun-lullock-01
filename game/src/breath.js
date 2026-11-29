// Lullock — the closing breathing cue. After the last notch settles,
// the wheel fades and a single circle breathes: in for four seconds,
// out for six, three slow breaths, then good night. Nothing to press,
// nothing to win; the player only follows the circle if they want to.
import { CONFIG } from './config.js';

export function createBreath() {
  return {
    active: false,
    // Seconds into the current breath phase.
    phaseSec: 0,
    // 'in' or 'out'.
    phase: 'in',
    breathsDone: 0,
    finished: false,
  };
}

export function startBreath(breath) {
  breath.active = true;
  breath.phaseSec = 0;
  breath.phase = 'in';
  breath.breathsDone = 0;
  breath.finished = false;
}

export function updateBreath(breath, dtSec) {
  if (!breath.active || breath.finished) return;
  const { inSec, outSec, breaths } = CONFIG.breath;
  breath.phaseSec += dtSec;
  const phaseLen = breath.phase === 'in' ? inSec : outSec;
  if (breath.phaseSec >= phaseLen) {
    breath.phaseSec = 0;
    if (breath.phase === 'in') {
      breath.phase = 'out';
    } else {
      breath.phase = 'in';
      breath.breathsDone += 1;
      if (breath.breathsDone >= breaths) breath.finished = true;
    }
  }
}

// The circle's radius as a fraction of its full size, 0.25..1.
export function breathScale(breath) {
  const { inSec, outSec } = CONFIG.breath;
  const phaseLen = breath.phase === 'in' ? inSec : outSec;
  const t = Math.min(1, breath.phaseSec / phaseLen);
  // Ease in and out so the circle never jumps.
  const eased = t * t * (3 - 2 * t);
  return breath.phase === 'in' ? 0.25 + 0.75 * eased : 1 - 0.75 * eased;
}

export function breathText(breath) {
  if (breath.finished) return 'Good night.';
  return breath.phase === 'in' ? 'Breathe in…' : 'Breathe out…';
}
