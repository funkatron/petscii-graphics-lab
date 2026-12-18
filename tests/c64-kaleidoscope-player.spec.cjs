// C64 Kaleidoscope player (c64-kaleidoscope-player.js): every frame it draws must equal the editor's frame,
// cell for cell, in order, inside the drawing time it claims. Runs the PRG in py65 (tests/c64-emulate.py).
const {spawnSync} = require('node:child_process');
const {expectStatus,test, expect, ui, loadProject, project, download} = require('./helpers.cjs');

// Built in the page, as the editor builds it: the modules are browser ES modules, and the partner tables
// come from the published C64 glyph sheet (the same reading as pgl-shared.mjs glyphBits()).
// `tamper` changes one ink in frame 3; `override` replaces fields of the player input.
async function build(page, {columns, rows, layout, direction, seconds = 2, tamper = false, override = {}, mixed = false}) {
  return page.evaluate(async ({columns, rows, layout, direction, seconds, tamper, override, mixed}) => {
    const {createC64KaleidoscopeProgram, KaleidoscopeIneligible} = await import('./c64-kaleidoscope-player.js');
    const {animationCells, animationCount, animationDelay} = await import('./animation-frames.js');
    const {buildMirrorTables} = await import('./glyph-mirror.js');
    const text = await (await fetch('./assets/c64-glyphs.svg')).text();
    const bits = new Uint8Array(4096);
    for (const [, bank, code, body] of text.matchAll(/<symbol id="c64-(\d)-(\d+)"[^>]*>([\s\S]*?)<\/symbol>/g)) {
      for (const rect of body.matchAll(/<rect\s+x="(\d+)"\s+y="(\d+)"\s+width="(\d+)"\s+height="(\d+)"\s*\/>/g)) {
        const [x, y, w, h] = rect.slice(1).map(Number);
        for (let yy = y; yy < y + h; yy += 1) {
          for (let xx = x; xx < x + w; xx += 1) bits[Number(bank) * 2048 + Number(code) * 8 + yy] |= 128 >> xx;
        }
      }
    }
    const mirrorTables = buildMirrorTables(bits);
    // Corners, half blocks and a letter (no partner), with blanks between, in every ink.
    const glyphs = [233, 95, 105, 223, 78, 77, 160, 1];
    const grid = Array.from({length: columns * rows}, (_, i) => (i % 5 === 0 ? '' : glyphs[(i * 7) % glyphs.length]));
    const inks = Array.from({length: columns * rows}, (_, i) => (i * 3) % 16);
    const source = {
      W: columns, H: rows, grid, inks, mirrorTables, colors: {background: 6, ink: 14}, effect: 'kaleidoscope',
      kaleidoLayout: layout, scrollDirection: direction, seconds, motionCycles: 1, colorEffect: 'none',
      backgroundEffect: 'none', scale: 1, background: 'dark', events: [], base: grid, baseColors: inks, machine: 'c64',
    };
    // Frame times rounded cumulatively to 10 ms, as the downloads round them.
    let elapsed = 0;
    const frames = Array.from({length: animationCount(source)}, (_, index) => {
      const startMs = Math.round(elapsed / 10) * 10;
      elapsed += animationDelay(index, source);
      return {...animationCells(index, source), durationMs: Math.round(elapsed / 10) * 10 - startMs};
    });
    if (tamper) frames[3].inks[10] = (frames[3].inks[10] + 1) % 16;
    const kaleidoscope = {grid: mixed ? grid.map((g, i) => (i === 1 ? 300 : g)) : grid, inks, layout, mirrorTables};
    try {
      const p = createC64KaleidoscopeProgram({columns, rows, background: 6, ink: 14, frames, repetitions: 1, kaleidoscope, ...override});
      return {frames, program: {bytes: [...p.bytes], durationTicks: p.durationTicks, debugSymbols: p.debugSymbols, diagnostics: p.diagnostics}};
    } catch (error) {
      return {frames, refused: error instanceof KaleidoscopeIneligible, error: String(error)};
    }
  }, {columns, rows, layout, direction, seconds, tamper, override, mixed});
}

function run(program) {
  const result = spawnSync('python3', ['tests/c64-emulate.py'], {
    input: JSON.stringify({
      prg: program.bytes, stopAfterTicks: program.durationTicks + 5, maxSteps: 60_000_000,
      observe: {draw: program.debugSymbols.frameStart, ready: program.debugSymbols.frameReady},
    }),
    encoding: 'utf8', maxBuffer: 1 << 30,
  });
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  return JSON.parse(result.stdout);
}

const screenCode = (cell) => (cell === '' ? 32 : cell);

/** Every distinct screen the player showed is the next editor frame (frames that repeat a screen merge). */
function expectFramesInOrder(snapshots, frames, columns, rows) {
  const offset = Math.floor((25 - rows) / 2) * 40 + Math.floor((40 - columns) / 2);
  const inside = new Set();
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) inside.add(offset + y * 40 + x);
  const same = (snap, frame) => {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const i = y * columns + x;
        const d = offset + y * 40 + x;
        if (snap.screen[d] !== screenCode(frame.cells[i]) || (snap.colors[d] & 15) !== frame.inks[i]) return false;
      }
    }
    return true;
  };
  let next = 0;
  for (const [index, snap] of snapshots.entries()) {
    while (next < frames.length && !same(snap, frames[next])) next++;
    expect(next, `screen ${index} is an editor frame, in order`).toBeLessThan(frames.length);
    // Nothing outside the canvas is touched: blank, in the default ink.
    for (let d = 0; d < 1000; d++) {
      if (inside.has(d)) continue;
      expect(snap.screen[d], `cell ${d} outside the canvas`).toBe(32);
      expect(snap.colors[d] & 15).toBe(14);
    }
  }
  expect(next, 'the last frame was shown').toBe(frames.length - 1);
}

test.beforeEach(async ({page}) => {
  await page.goto('/');
  await page.locator('.app[data-ready=true]').waitFor();
});

for (const [columns, rows, layout, direction] of [
  [40, 25, 'four', 'left'], [40, 25, 'four', 'down-right'], [40, 25, 'sides', 'right'], [40, 25, 'stack', 'up-left'],
  [39, 25, 'four', 'up'], [7, 5, 'four', 'down-left'], [1, 5, 'four', 'up'], [1, 1, 'four', 'left'],
]) {
  test(`${columns} × ${rows} ${layout} ${direction}: every frame matches the editor, inside its drawing time`, async ({page}) => {
    const {frames, program, error} = await build(page, {columns, rows, layout, direction});
    expect(error).toBeUndefined();
    expect(program.diagnostics.renderer).toBe('c64-kaleidoscope');
    expect(program.diagnostics.programBytes).toBeLessThanOrEqual(program.diagnostics.memoryLimit);
    const result = run(program);
    expectFramesInOrder(result.snapshots, frames, columns, rows);
    // The cycle count the readiness check uses is never below what the player really takes.
    const {draw, ready} = result.observations;
    expect(draw.length).toBeGreaterThan(0);
    for (let i = 0; i < Math.min(draw.length, ready.length); i++) {
      expect(ready[i].cycles - draw[i].cycles).toBeLessThanOrEqual(program.diagnostics.frameCycles);
    }
  });
}

test('a full-screen four-way Kaleidoscope fits the C64 in well under half its memory, at the editor\'s frame rate', async ({page}) => {
  const {frames, program} = await build(page, {columns: 40, rows: 25, layout: 'four', direction: 'left'});
  expect(frames.length).toBe(40);
  expect(program.diagnostics.programBytes).toBeLessThan(17000);
  expect(program.diagnostics.worstUpdateRatio).toBeLessThan(1);
});

test('the player refuses frames that are not shifted copies, other machines, and the second character set', async ({page}) => {
  const base = {columns: 8, rows: 6, layout: 'four', direction: 'left'};
  expect((await build(page, base)).program).toBeTruthy();
  expect((await build(page, {...base, tamper: true})).refused).toBe(true);
  expect((await build(page, {...base, override: {machine: 'c128'}})).refused).toBe(true);
  const mixed = await build(page, {...base, mixed: true});
  expect(mixed.refused).toBe(true);
  expect(mixed.error).toContain('one character set');
});

test.describe('in the editor', () => {
  test('a full-screen C64 Kaleidoscope is ready at the editor\'s timing and downloads the Kaleidoscope player', async ({page}) => {
    const dense = Array.from({length: 1000}, (_, i) => (i * 7) % 128);
    await loadProject(page, project(dense, 40, 25, {machine: 'c64', animation: {
      effect: 'kaleidoscope', kaleidoLayout: 'four', scrollDirection: 'left', motionCycles: 1, seconds: 2, scale: 1, background: 'dark',
    }}));
    await ui(page, '#c64Mode', 'selectOption', 'animation');
    const panel = page.locator('#c64Readiness');
    await expect(panel).toContainText('Ready — exporter checks passed');
    await expect(panel).toContainText('Kaleidoscope.');
    await expect(panel).not.toContainText('Frame rate:');
    const prg = await download(page, '#exportC64');
    expect(prg.length).toBeLessThanOrEqual(38911 + 2);
    await expectStatus(page,'nativeReady',{host:'C64',format:'prg'});
  });

  test('a small Kaleidoscope keeps the standard player, so downloads that already played are unchanged', async ({page}) => {
    const grid = Array.from({length: 36}, (_, i) => (i % 4 === 0 ? 160 : ''));
    await loadProject(page, project(grid, 6, 6, {machine: 'c64', animation: {
      effect: 'kaleidoscope', kaleidoLayout: 'four', scrollDirection: 'left', motionCycles: 1, seconds: 2, scale: 1, background: 'dark',
    }}));
    await ui(page, '#c64Mode', 'selectOption', 'animation');
    const panel = page.locator('#c64Readiness');
    await expect(panel).toContainText('Ready — exporter checks passed');
    await expect(panel).not.toContainText('Kaleidoscope.');
  });
});
