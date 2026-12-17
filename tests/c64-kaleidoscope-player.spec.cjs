// C64 Kaleidoscope player (c64-kaleidoscope-player.js): every frame it draws must equal the editor's frame,
// cell for cell, in order, inside the drawing time it claims. Runs the PRG in py65 (tests/c64-emulate.py).
const {spawnSync} = require('node:child_process');
const {test, expect, ui, loadProject, project, download} = require('./helpers.cjs');

async function modules() {
  // The frame times every download uses (pgl-shared mirrors the editor's export timing).
  const [player, frames, mirror, shared] = await Promise.all([
    import('../c64-kaleidoscope-player.js'),
    import('../animation-frames.js'),
    import('../glyph-mirror.js'),
    import('../agents/petscii-preview/pgl-shared.mjs'),
  ]);
  return {...player, ...frames, ...mirror, glyphBits: shared.glyphBits, exportFrameTimes: shared.exportFrameTimes};
}

// Corners, half blocks and a letter (no partner), with blanks between, in every ink.
function drawing(columns, rows) {
  const glyphs = [233, 95, 105, 223, 78, 77, 160, 1];
  return {
    grid: Array.from({length: columns * rows}, (_, i) => (i % 5 === 0 ? '' : glyphs[(i * 7) % glyphs.length])),
    inks: Array.from({length: columns * rows}, (_, i) => (i * 3) % 16),
  };
}

async function build(m, {columns, rows, layout, direction, seconds = 2, tamper}) {
  const mirrorTables = m.buildMirrorTables(m.glyphBits('c64'));
  const {grid, inks} = drawing(columns, rows);
  const source = {
    W: columns, H: rows, grid, inks, mirrorTables, colors: {background: 6, ink: 14}, effect: 'kaleidoscope',
    kaleidoLayout: layout, scrollDirection: direction, seconds, motionCycles: 1, colorEffect: 'none',
    backgroundEffect: 'none', scale: 1, background: 'dark', events: [], base: grid, baseColors: inks, machine: 'c64',
  };
  const frames = m.exportFrameTimes(source).map((f) => ({...m.animationCells(f.index, source), durationMs: f.durationMs}));
  if (tamper) tamper(frames);
  const input = {columns, rows, background: 6, ink: 14, frames, repetitions: 1, kaleidoscope: {grid, inks, layout, mirrorTables}};
  return {input, frames};
}

function run(program) {
  const result = spawnSync('python3', ['tests/c64-emulate.py'], {
    input: JSON.stringify({
      prg: [...program.bytes], stopAfterTicks: program.durationTicks + 5, maxSteps: 60_000_000,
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

for (const [columns, rows, layout, direction] of [
  [40, 25, 'four', 'left'], [40, 25, 'four', 'down-right'], [40, 25, 'sides', 'right'], [40, 25, 'stack', 'up-left'],
  [39, 25, 'four', 'up'], [7, 5, 'four', 'down-left'], [1, 5, 'four', 'up'], [1, 1, 'four', 'left'],
]) {
  test(`${columns} × ${rows} ${layout} ${direction}: every frame matches the editor, inside its drawing time`, async () => {
    const m = await modules();
    const {input, frames} = await build(m, {columns, rows, layout, direction});
    const program = m.createC64KaleidoscopeProgram(input);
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

test('a full-screen four-way Kaleidoscope fits the C64 in well under half its memory, at the editor\'s frame rate', async () => {
  const m = await modules();
  const {input, frames} = await build(m, {columns: 40, rows: 25, layout: 'four', direction: 'left'});
  const program = m.createC64KaleidoscopeProgram(input);
  expect(frames.length).toBe(40);
  expect(program.diagnostics.programBytes).toBeLessThan(17000);
  expect(program.diagnostics.worstUpdateRatio).toBeLessThan(1);
});

test('the player refuses frames that are not shifted copies of the drawing, and other machines', async () => {
  const m = await modules();
  const {input} = await build(m, {columns: 8, rows: 6, layout: 'four', direction: 'left', tamper: (frames) => {
    frames[3].inks[10] = (frames[3].inks[10] + 1) % 16;
  }});
  expect(() => m.createC64KaleidoscopeProgram(input)).toThrow(m.KaleidoscopeIneligible);
  const clean = (await build(m, {columns: 8, rows: 6, layout: 'four', direction: 'left'})).input;
  expect(() => m.createC64KaleidoscopeProgram({...clean, machine: 'c128'})).toThrow(m.KaleidoscopeIneligible);
  const mixed = {...clean, kaleidoscope: {...clean.kaleidoscope, grid: clean.kaleidoscope.grid.map((g, i) => (i === 0 ? 300 : g))}};
  expect(() => m.createC64KaleidoscopeProgram(mixed)).toThrow(m.KaleidoscopeIneligible);
});

test.describe('in the editor', () => {
  test.beforeEach(async ({page}) => {
    await page.goto('/');
    await page.locator('.app[data-ready=true]').waitFor();
  });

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
    await expect(page.locator('#status')).toContainText('C64 program');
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
