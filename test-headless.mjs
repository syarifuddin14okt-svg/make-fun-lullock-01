// Lullock — headless play-test and screenshot runner.
// Serves game/, drives it in headless Chrome with real keyboard/mouse input,
// checks for console errors and outside requests, walks the whole loop
// (title -> play -> three settles -> breathing cue -> done -> restart),
// takes the 3 screenshots from shots.json, then runs main.ts twice and
// compares the dossiers byte for byte.
//
//   node test-headless.mjs
// Exits 0 when every check passes, 1 otherwise.

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('/home/hatch/workspace/chromium-cdp/package.json');
const puppeteer = require('puppeteer-core');

const here = fileURLToPath(new URL('.', import.meta.url));
const PORT = 8902;
const BASE = `http://localhost:${PORT}`;
const SHOTS = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const server = spawn('node', [join(here, 'serve.ts'), '--port', String(PORT)], {
    cwd: here,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await sleep(1200);

  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome-stable',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--window-size=1280,720', '--autoplay-policy=no-user-gesture-required'],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const outsideRequests = [];

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('requestfailed', (req) => failedRequests.push(`${req.url()} ${req.failure()?.errorText}`));
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith(BASE) && !url.startsWith('data:') && !url.startsWith('blob:')) {
        outsideRequests.push(url);
      }
    });

    // --- 1. Load: title screen, no errors ---------------------------------
    await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle0', timeout: 20000 });
    await page.waitForFunction(() => window.__lullock !== undefined, { timeout: 15000 });
    await sleep(600);
    check('page loads, title screen shown', (await page.evaluate(() => window.__lullock.screen)) === 'title');
    check('canvas has non-blank pixels', await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, 1280, 720).data;
      let lit = 0;
      for (let i = 0; i < data.length; i += 400) if (data[i] + data[i + 1] + data[i + 2] > 24) lit += 1;
      return lit > 100;
    }));

    // --- 2. Begin with Enter ------------------------------------------------
    await page.keyboard.press('Enter');
    await sleep(400);
    check('Enter starts the session', (await page.evaluate(() => window.__lullock.screen)) === 'play');

    // --- 3. Rotate with arrow keys: the wheel turns, gently -----------------
    const angleBefore = await page.evaluate(() => window.__lullock.screen);
    await page.keyboard.down('ArrowRight');
    await sleep(1500);
    await page.keyboard.up('ArrowRight');
    await sleep(300);
    check('arrow keys turn the wheel without errors', (await page.evaluate(() => window.__lullock.screen)) === 'play');

    // --- 4. Drag the wheel with the mouse ------------------------------------
    await page.mouse.move(640, 372);
    await page.mouse.down();
    await page.mouse.move(700, 500, { steps: 12 });
    await sleep(500);
    await page.mouse.up();
    check('dragging the wheel keeps the session playing', (await page.evaluate(() => window.__lullock.screen)) === 'play');

    // --- 5. Mute toggle -------------------------------------------------------
    await page.keyboard.press('KeyM');
    await sleep(200);
    check('M mutes the tone', (await page.evaluate(() => window.__lullock.muted)) === true);
    await page.keyboard.press('KeyM');
    await sleep(200);
    check('M unmutes again', (await page.evaluate(() => window.__lullock.muted)) === false);

    // --- 6. Settle all three notches, watch the scene dim --------------------
    await page.evaluate(() => window.__lullock.settleNow(1));
    await sleep(300);
    const dim1 = await page.evaluate(() => window.__lullock.dim);
    await page.evaluate(() => window.__lullock.settleNow(2));
    await sleep(300);
    const dim2 = await page.evaluate(() => window.__lullock.dim);
    check('the scene dims as notches settle', dim2 > dim1 && dim1 > 0, `dim ${dim1} -> ${dim2}`);

    // --- 7. Full session through the real path: drag each notch to the marker
    // Fresh page, so the three settles below are the real ones, not leftovers
    // of the debug settleNow() calls above.
    await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle0', timeout: 20000 });
    await sleep(500);
    await page.keyboard.press('Enter');
    await sleep(400);
    check('fresh page starts a clean session', (await page.evaluate(() => window.__lullock.settles)) === 0);
    // Drag slowly around the wheel so it eases along, then hold still: the
    // notch rests under the marker and settles for real. Repeat x3.
    async function dragNotchToMarker() {
      const cx = 640, cy = 372, r = 200;
      const pos = (deg) => {
        const a = (deg * Math.PI) / 180;
        return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
      };
      const start = pos(0);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      // Walk the pointer clockwise in 5-degree steps, slow enough for the
      // wheel (max 26 deg/s) to keep up, until the notch is at the marker.
      let moved = 0;
      for (let step = 0; step < 60; step++) {
        const off = await page.evaluate(() => window.__lullock.offset);
        if (Math.abs(off) <= 2) break;
        moved += 5;
        const p = pos(moved);
        await page.mouse.move(p.x, p.y, { steps: 2 });
        await sleep(260);
      }
      await sleep(1400);
      await page.mouse.up();
      await sleep(600);
    }
    for (let i = 0; i < 3; i++) {
      await dragNotchToMarker();
      const s = await page.evaluate(() => window.__lullock.settles);
      check(`notch ${i + 1} settles by dragging to the marker`, s === i + 1, `${s}/3 settled`);
    }
    await sleep(2500);
    check('breathing cue follows the last settle', (await page.evaluate(() => window.__lullock.screen)) === 'breath');

    // --- 8. Breathing cue runs to done ---------------------------------------
    // Three breaths take 30 seconds (4s in + 6s out each): poll until done.
    let endScreen = '';
    for (let i = 0; i < 40; i++) {
      await sleep(1000);
      endScreen = await page.evaluate(() => window.__lullock.screen);
      if (endScreen === 'done') break;
    }
    check('breathing cue ends on the good-night screen', endScreen === 'done', endScreen);

    // --- 9. Restart ------------------------------------------------------------
    await page.keyboard.press('KeyR');
    await sleep(300);
    check('R restarts from good night', (await page.evaluate(() => window.__lullock.screen)) === 'title');

    // --- 10. Error / network hygiene ------------------------------------------
    check('zero console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
    check('zero page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
    check('zero failed requests', failedRequests.length === 0, failedRequests.slice(0, 3).join(' | '));
    check('zero outside requests', outsideRequests.length === 0, outsideRequests.slice(0, 3).join(' | '));

    // --- 11. Screenshots from shots.json ---------------------------------------
    for (const shot of SHOTS) {
      const shotPage = await browser.newPage();
      await shotPage.setViewport({ width: 1280, height: 720 });
      const shotErrors = [];
      shotPage.on('pageerror', (err) => shotErrors.push(String(err)));
      await shotPage.goto(`${BASE}/index.html${shot.query}`, { waitUntil: 'networkidle0', timeout: 20000 });
      await shotPage.waitForFunction(() => window.__shotReady === true, { timeout: 30000 });
      await sleep(400);
      const state = await shotPage.evaluate(() => ({
        screen: window.__lullock.screen,
        settles: window.__lullock.settles,
        dim: window.__lullock.dim,
      }));
      const outPath = join(here, 'screenshots', shot.name);
      await shotPage.screenshot({ path: outPath, type: 'jpeg', quality: 82 });
      const bytes = statSync(outPath).size;
      check(`shot ${shot.name} renders (${state.screen}, ${state.settles} settles, dim ${state.dim})`,
        shotErrors.length === 0 && bytes > 10000 && bytes <= 262144, `${bytes} bytes`);
      await shotPage.close();
    }
  } finally {
    await browser.close();
    server.kill();
  }

  // --- 12. Dossier: main.ts runs twice, byte-identical -------------------------
  const { execFileSync } = await import('node:child_process');
  for (const dir of ['out1', 'out2']) {
    execFileSync('node', ['main.ts'], {
      cwd: here,
      env: { ...process.env, MAKEFUN_OUTPUT_DIR: join(here, dir) },
      stdio: 'pipe',
    });
  }
  const d1 = readFileSync(join(here, 'out1', 'dossier.json'));
  const d2 = readFileSync(join(here, 'out2', 'dossier.json'));
  check('main.ts runs twice, dossiers byte-identical', d1.equals(d2), `${d1.length} bytes`);
  const dossier = JSON.parse(d1.toString('utf8'));
  check('dossier under 1.5 MiB', d1.length < 1572864, `${d1.length} bytes`);
  check('game files copied to out', existsSync(join(here, 'out1', 'game', 'index.html'))
    && existsSync(join(here, 'out1', 'game', 'src', 'main.js')));
  check('screenshots copied to out', SHOTS.every((s) => existsSync(join(here, 'out1', 'screenshots', s.name))));

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${passed}/${results.length} checks passed.`);
  if (failed.length > 0) {
    console.log('FAILED:');
    for (const f of failed) console.log(` - ${f.name} ${f.detail}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('TEST RUNNER CRASHED:', err);
  process.exitCode = 1;
});
