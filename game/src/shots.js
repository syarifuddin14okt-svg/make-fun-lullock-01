// Lullock — screenshot presets for shots.json.
// ?shot=start shows the title, ?shot=play a session one settle in and
// already dimming, ?shot=end the closing breathing cue. The maker runs
// these in a real browser to take the entry's screenshots; they change
// nothing about how the game plays.
export function applyShot(game, params) {
  const shot = params.get('shot');
  if (!shot) return false;
  const { puzzle, breath } = game;
  if (shot === 'start') {
    game.screen = 'title';
  } else if (shot === 'play') {
    game.screen = 'play';
    puzzle.settled = 1;
    puzzle.angleDeg = 180;
    puzzle.targetDeg = 180;
  } else if (shot === 'end') {
    game.screen = 'breath';
    puzzle.settled = 3;
    breath.active = true;
    breath.phase = 'out';
    breath.phaseSec = 2.0;
    breath.breathsDone = 1;
  } else {
    return false;
  }
  return true;
}
