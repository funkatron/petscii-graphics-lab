// C64 Screen melt player (c64-melt-player.js): every frame it draws must look the same as the editor's frame,
// cell for cell, in order, inside the drawing time it claims. Runs the PRG in py65 (tests/c64-emulate.py).
// A blank cell (screen code 32) shows only the background, so its ink is not compared.
const {spawnSync} = require('node:child_process');
const {expectStatus,test, expect, ui, loadProject, project, download} = require('./helpers.cjs');

// Built in the page, as the editor builds it: the modules are browser ES modules, and the partner tables
// come from the published C64 glyph sheet (the same reading as pgl-shared.mjs glyphBits()).
// `tamper` changes one ink in frame 3; `override` replaces fields of the player input.
async function build(page, {columns, rows, pattern, direction, seconds = 2, tamper = false, override = {}, mixed = false}) {
  return page.evaluate(async ({columns, rows, pattern, direction, seconds, tamper, override, mixed}) => {
    const {createC64MeltProgram, MeltIneligible} = await import('./c64-melt-player.js');
    const {animationCells, animationCount, animationDelay} = await import('./animation-frames.js');
    // Corners, half blocks and a letter (no partner), with blanks between, in every ink.
    const glyphs = [233, 95, 105, 223, 78, 77, 160, 1];
    const grid = Array.from({length: columns * rows}, (_, i) => (i % 5 === 0 ? '' : glyphs[(i * 7) % glyphs.length]));
    const inks = Array.from({length: columns * rows}, (_, i) => (i * 3) % 16);
    const source = {
      W: columns, H: rows, grid, inks, colors: {background: 6, ink: 14}, effect: 'screen-melt', waveAmplitude: 100,
      meltPattern: pattern, scrollDirection: direction, seconds, motionCycles: 1, colorEffect: 'none',
      backgroundEffect: 'none', scale: 1, background: 'dark', events: [], base: grid, baseColors: inks, machine: 'c64',
    };
    // Frame times rounded cumulatively to 10 ms, as the downloads round them.
    let elapsed = 0;
    const frames = Array.from({length: animationCount(source)}, (_, index) => {
      const startMs = Math.round(elapsed / 10) * 10;
      elapsed += animationDelay(index, source);
      return {...animationCells(index, source), durationMs: Math.round(elapsed / 10) * 10 - startMs};
    });
    // Frame 0 is the drawing as it stands; a changed visible ink there cannot be a moved column.
    if (tamper) frames[0].inks[1] = (frames[0].inks[1] + 1) % 16;
    const melt = {grid: mixed ? grid.map((g, i) => (i === 1 ? 300 : g)) : grid, inks};
    try {
      const p = createC64MeltProgram({columns, rows, background: 6, ink: 14, frames, repetitions: 1, melt, ...override});
      return {frames, program: {bytes: [...p.bytes], durationTicks: p.durationTicks, debugSymbols: p.debugSymbols, diagnostics: p.diagnostics}};
    } catch (error) {
      return {frames, refused: error instanceof MeltIneligible, error: String(error)};
    }
  }, {columns, rows, pattern, direction, seconds, tamper, override, mixed});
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
        const code = screenCode(frame.cells[i]);
        if (snap.screen[d] !== code || (code !== 32 && (snap.colors[d] & 15) !== frame.inks[i])) return false;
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
  // A melt loop ends on the drawing it started from, so match the last screen by content, not by index.
  expect(same(snapshots.at(-1), frames.at(-1)), 'the last frame was shown').toBe(true);
}

test.beforeEach(async ({page}) => {
  await page.goto('/');
  await page.locator('.app[data-ready=true]').waitFor();
});

for (const [columns, rows, pattern, direction, seconds] of [
  [40, 25, 'drips', 'down', 2], [40, 25, 'sweep', 'up', 2], [40, 25, 'center', 'down', 1], [40, 25, 'edges', 'up', 4],
  [39, 24, 'drips', 'up', 2], [7, 5, 'edges', 'down', 2], [1, 5, 'sweep', 'up', 2], [1, 1, 'drips', 'down', 2],
]) {
  test(`${columns} × ${rows} ${pattern} ${direction} ${seconds} s: every frame matches the editor, inside its drawing time`, async ({page}) => {
    const {frames, program, error} = await build(page, {columns, rows, pattern, direction, seconds});
    expect(error).toBeUndefined();
    expect(program.diagnostics.renderer).toBe('c64-melt');
    expect(program.diagnostics.programBytes).toBeLessThanOrEqual(program.diagnostics.memoryLimit);
    const result = run(program);
    expectFramesInOrder(result.snapshots, frames, columns, rows);
    // The cycle count the readiness check uses is never below what the player really takes. The first draw
    // paints every column before the clock starts, so it has no deadline and is not counted.
    const {draw, ready} = result.observations;
    expect(draw.length).toBeGreaterThan(1);
    for (let i = 1; i < Math.min(draw.length, ready.length); i++) {
      expect(ready[i].cycles - draw[i].cycles).toBeLessThanOrEqual(program.diagnostics.frameCycles);
    }
  });
}

test('a dense full-screen melt fits the C64 in about half its memory, at the editor\'s frame rate', async ({page}) => {
  const {frames, program} = await build(page, {columns: 40, rows: 25, pattern: 'drips', direction: 'down'});
  expect(frames.length).toBe(32);
  expect(program.diagnostics.programBytes).toBeLessThan(21000);
  expect(program.diagnostics.worstUpdateRatio).toBeLessThan(1);
});

test('the player refuses frames that are not moved columns, other machines, and the second character set', async ({page}) => {
  const base = {columns: 8, rows: 6, pattern: 'drips', direction: 'down'};
  expect((await build(page, base)).program).toBeTruthy();
  expect((await build(page, {...base, tamper: true})).refused).toBe(true);
  expect((await build(page, {...base, override: {machine: 'c128'}})).refused).toBe(true);
  const mixed = await build(page, {...base, mixed: true});
  expect(mixed.refused).toBe(true);
  expect(mixed.error).toContain('one character set');
});

test.describe('in the editor', () => {
  test('a full-screen C64 Screen melt is ready at the editor\'s timing and downloads the Screen melt player', async ({page}) => {
    // Glyphs and inks spread over every value: the standard players need 201% of the time at 2 seconds.
    const dense = Array.from({length: 1000}, (_, i) => ((i * 2654435761) >>> 7) % 256);
    const cellColors = Array.from({length: 1000}, (_, i) => ((i * 40503) >>> 3) % 16);
    await loadProject(page, project(dense, 40, 25, {machine: 'c64', cellColors, animation: {
      effect: 'screen-melt', meltPattern: 'drips', scrollDirection: 'down', motionCycles: 1, seconds: 2, scale: 1, background: 'dark',
    }}));
    await ui(page, '#c64Mode', 'selectOption', 'animation');
    const panel = page.locator('#c64Readiness');
    await expect(panel).toContainText('Ready — exporter checks passed');
    await expect(panel).toContainText('Screen melt.');
    await expect(panel).not.toContainText('Frame rate:');
    const prg = await download(page, '#exportC64');
    expect(prg.length).toBeLessThanOrEqual(38911 + 2);
    await expectStatus(page,'nativeReady',{host:'C64',format:'prg'});
  });

  test('a small Screen melt keeps the standard player, so downloads that already played are unchanged', async ({page}) => {
    const grid = Array.from({length: 36}, (_, i) => (i % 4 === 0 ? 160 : ''));
    await loadProject(page, project(grid, 6, 6, {machine: 'c64', animation: {
      effect: 'screen-melt', meltPattern: 'drips', scrollDirection: 'down', motionCycles: 1, seconds: 2, scale: 1, background: 'dark',
    }}));
    await ui(page, '#c64Mode', 'selectOption', 'animation');
    const panel = page.locator('#c64Readiness');
    await expect(panel).toContainText('Ready — exporter checks passed');
    await expect(panel).not.toContainText('Screen melt.');
  });
});
