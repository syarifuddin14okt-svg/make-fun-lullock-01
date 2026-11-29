// Lullock — everything the player sees, drawn on one canvas.
// A dusky sky, a field of small stars, the moon wheel in the middle,
// and a black veil whose depth follows the settles, so the scene visibly
// dims as the session winds down. No images: every shape is drawn.
import { CONFIG } from './config.js';
import { breathScale, breathText } from './breath.js';
import { nextNotchAngle } from './puzzle.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// Fixed stars, placed once so the sky does not shimmer between frames.
const STARS = [];
{
  let seed = 20261129;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 90; i++) {
    STARS.push({
      x: rand() * CONFIG.width,
      y: rand() * CONFIG.height * 0.85,
      r: 0.6 + rand() * 1.5,
      tw: rand() * TAU,
    });
  }
}

function drawSky(ctx, dim, timeSec) {
  const c = CONFIG.colors;
  const g = ctx.createLinearGradient(0, 0, 0, CONFIG.height);
  g.addColorStop(0, c.skyTop);
  g.addColorStop(1, c.skyBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
  const starAlpha = 0.9 * (1 - dim * 0.7);
  for (const s of STARS) {
    const a = starAlpha * (0.55 + 0.45 * Math.sin(timeSec * 0.4 + s.tw));
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = c.star;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWheel(ctx, puzzle, dim, showMarker = true) {
  const c = CONFIG.colors;
  const { x, y, radius, ringWidth } = CONFIG.wheel;
  const rot = puzzle.angleDeg * DEG;

  // The wheel's face: a dark disc with a soft rim.
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = c.wheelFace;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = c.wheelRing;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // The turning ring and its three notches rotate with the wheel.
  ctx.rotate(rot);
  ctx.strokeStyle = c.wheelRing;
  ctx.lineWidth = ringWidth;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(0, 0, radius - ringWidth, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // A crescent moon painted on the wheel, turning with it.
  ctx.fillStyle = '#f2e6b8';
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(-38, -14, 62, 0, TAU);
  ctx.fill();
  ctx.fillStyle = c.wheelFace;
  ctx.beginPath();
  ctx.arc(-14, -30, 54, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  for (let i = 0; i < CONFIG.notchAnglesDeg.length; i++) {
    const a = CONFIG.notchAnglesDeg[i] * DEG;
    const nx = Math.cos(a) * (radius - ringWidth);
    const ny = Math.sin(a) * (radius - ringWidth);
    const settled = i < puzzle.settled;
    const isNext = i === puzzle.settled;
    ctx.fillStyle = settled ? c.notchSettled : c.notch;
    ctx.globalAlpha = settled ? 1 : isNext ? 0.95 : 0.45;
    ctx.beginPath();
    // A small four-point star for each notch.
    const r = settled ? 13 : 11;
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4;
      const rr = k % 2 === 0 ? r : r * 0.38;
      const px = nx + Math.cos(ang) * rr;
      const py = ny + Math.sin(ang) * rr;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // The fixed marker at the top: a soft glowing star the notches aim for.
  // On the title screen the wheel is only a picture, so no marker there.
  if (!showMarker) return;
  const mx = x;
  const my = y - radius - 34;
  const pulse = 1 + 0.08 * Math.sin(Date.now() / 700);
  ctx.fillStyle = c.marker;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  const mr = 12 * pulse;
  for (let k = 0; k < 8; k++) {
    const ang = (k * Math.PI) / 4 - Math.PI / 2;
    const rr = k % 2 === 0 ? mr : mr * 0.4;
    const px = mx + Math.cos(ang) * rr;
    const py = my + Math.sin(ang) * rr;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // A faint thread from the marker down to the wheel, hinting where to aim.
  ctx.strokeStyle = c.marker;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 7]);
  ctx.beginPath();
  ctx.moveTo(mx, my + 16);
  ctx.lineTo(mx, y - radius + 8);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // The settle glow: a slow ring fading out after a notch locks in.
  if (puzzle.settling) {
    const t = puzzle.settlingSec / 1.4;
    ctx.strokeStyle = c.notchSettled;
    ctx.globalAlpha = 0.7 * (1 - t);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius + 14 + t * 26, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawText(ctx, text, x, y, size, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.font = `${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.globalAlpha = 1;
}

export function render(ctx, game, timeSec) {
  const { puzzle, breath, screen } = game;
  const c = CONFIG.colors;
  const dim = CONFIG.dimBySettles[puzzle.settled];

  drawSky(ctx, dim, timeSec);

  if (screen === 'title') {
    drawWheel(ctx, puzzle, dim, false);
    drawText(ctx, 'Lullock', 640, 78, 54, c.text);
    drawText(ctx, 'the bedtime puzzle that dims you to sleep', 640, 126, 21, c.textDim);
    drawText(ctx, 'Drag the wheel — or use ← → — to rest each star under the marker. No hurry, no score.', 640, 694, 19, c.textDim);
    drawBeginButton(ctx, game);
  } else if (screen === 'play') {
    drawWheel(ctx, puzzle, dim);
    const left = CONFIG.notchAnglesDeg.length - puzzle.settled;
    const line = puzzle.settling
      ? 'Settled. Feel the room dim a little.'
      : left === 3
        ? 'Turn the wheel until a star rests under the marker.'
        : left === 2
          ? 'One settled. Two stars left — the night deepens.'
          : 'One star left. Almost dark, almost quiet.';
    drawText(ctx, line, 640, 92, 22, c.text);
    drawText(ctx, 'M — sound on/off', 640, 694, 15, c.textDim, 0.7);
  } else if (screen === 'breath' || screen === 'done') {
    const scale = breathScale(breath);
    const r = 52 + 108 * scale;
    ctx.strokeStyle = c.marker;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(640, 360, r, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = c.notchSettled;
    ctx.globalAlpha = 0.16 + 0.1 * scale;
    ctx.beginPath();
    ctx.arc(640, 360, r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    drawText(ctx, breathText(breath), 640, 360, 30, c.text);
    if (breath.finished) {
      drawText(ctx, 'Three slow breaths. The puzzle is done — sleep well.', 640, 560, 20, c.textDim);
      drawText(ctx, 'Press R to wind down again.', 640, 592, 18, c.textDim);
    } else {
      drawText(ctx, `Breath ${breath.breathsDone + 1} of ${CONFIG.breath.breaths}`, 640, 560, 18, c.textDim);
    }
  }

  // The veil: the whole scene darkens with each settle, smoothly.
  if (dim > 0) {
    ctx.fillStyle = '#05070f';
    ctx.globalAlpha = dim;
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    ctx.globalAlpha = 1;
  }
}

function drawBeginButton(ctx, game) {
  const b = game.beginButton;
  ctx.fillStyle = 'rgba(233, 228, 212, 0.12)';
  ctx.strokeStyle = CONFIG.colors.text;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 24);
  ctx.fill();
  ctx.stroke();
  drawText(ctx, 'Begin', 640, b.y + b.h / 2, 22, CONFIG.colors.text);
}
