const {GifReader} = require('omggif');
const AdmZip = require('adm-zip');
const {PNG} = require('pngjs');
const {spawnSync} = require('node:child_process');
const {test, expect, project, loadProject, download, waitForProjectAutosave, ui} = require('./helpers.cjs');

const palette = ['000000', 'ffffff', '68372b', '70a4b2', '6f3d86', '588d43', '352879', 'b8c76f', '6f4f25', '433900', '9a6759', '444444', '6c6c6c', '9ad284', '6c5eb5', '959595'];
const rgb = (ink) => [0, 2, 4].map((n) => parseInt(palette[ink].slice(n, n + 2), 16));
const DIAGONALS = ['up-left', 'up-right', 'down-left', 'down-right'];

function art(direction = 'down-right', effect = 'diagonal-wave') {
  const columns = 8;
  const rows = 8;
  const grid = Array.from({length: columns * rows}, (_, i) => {
    const x = i % columns;
    const y = Math.floor(i / columns);
    if ((x + y) % 3 === 0) return '';
    return 160;
  });
  const cellColors = Array.from({length: columns * rows}, (_, i) => (i % columns) % 15 + 1);
  return project(grid, columns, rows, {
    cellColors,
    colors: {ink: 14, background: 6},
    animation: {
      effect,
      waveDirection: direction,
      waveShape: 'sine',
      waveAmplitude: 100,
      waveLength: 50,
      colorEffect: 'none',
      backgroundEffect: 'none',
      seconds: 2,
      scale: 1,
      background: 'dark',
      motionCycles: 1,
    },
  });
}

function emulate(bytes, options = {}) {
  const result = spawnSync('python3', ['tests/c64-emulate.py'], {
    input: JSON.stringify({prg: [...bytes], stopAfterTicks: 12, ...options}),
    encoding: 'utf8',
    maxBuffer: 8e6,
  });
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout);
}

test.beforeEach(async ({page}) => {
  await page.goto('/');
  await page.locator('.app[data-ready=true]').waitFor();
});

test('Diagonal wave offers four corner directions and keeps waveform controls', async ({page}) => {
  await ui(page, '#animationEffect', 'selectOption', 'diagonal-wave');
  await expect(page.locator('#animationEffect')).toHaveValue('diagonal-wave');
  await expect(page.locator('#waveDirection')).toBeVisible();
  await expect(page.locator('#waveShape')).toBeVisible();
  await expect(page.locator('#waveLength')).toBeVisible();
  await expect(page.locator('#waveAmplitude')).toBeVisible();
  await expect(page.locator('#waveDirection')).toHaveValue('down-right');
  const directions = await page.locator('#waveDirection option').evaluateAll((options) => options.map((option) => option.value));
  expect(directions).toEqual(DIAGONALS);
  await expect(page.locator('#introMotionHelp')).toContainText('same frames as the GIF');
  await ui(page, '#waveDirection', 'selectOption', 'up-left');
  await ui(page, '#animationEffect', 'selectOption', 'wave');
  const waveDirections = await page.locator('#waveDirection option').evaluateAll((options) => options.map((option) => option.value));
  expect(waveDirections).toEqual(['left', 'right', 'up', 'down', ...DIAGONALS]);
  await expect(page.locator('#waveDirection')).toHaveValue('up-left');
});

test('8×8 GIF, ZIP, and C64 program share one diagonal-wave timeline', async ({page}) => {
  test.setTimeout(90000);
  const drawing = art('down-right');
  await loadProject(page, drawing);
  await expect(page.locator('#animationEffect')).toHaveValue('diagonal-wave');
  await expect(page.locator('#waveDirection')).toHaveValue('down-right');
  const planned = await page.evaluate(async ({columns, rows, animation, grid, cellColors}) => {
    const {animationCells, animationCount} = await import('./animation-frames.js');
    const source = {
      W: columns,
      H: rows,
      grid,
      inks: cellColors,
      colors: {ink: 14, background: 6},
      ...animation,
    };
    const count = animationCount(source);
    const frames = [];
    for (let i = 0; i < count; i += 1) frames.push(animationCells(i, source));
    return {count, frames};
  }, {
    columns: drawing.columns,
    rows: drawing.rows,
    animation: drawing.animation,
    grid: drawing.grid,
    cellColors: drawing.cellColors,
  });
  expect(planned.count).toBe(24);
  const gif = new GifReader(await download(page, '#exportGif'));
  const zip = new AdmZip(await download(page, '#exportFrames'));
  const timing = JSON.parse(zip.readAsText('timing.json'));
  expect(timing).toMatchObject({
    effect: 'diagonal-wave',
    waveDirection: 'down-right',
    waveShape: 'sine',
    waveAmplitude: 100,
    waveLength: 50,
  });
  expect(gif.numFrames()).toBe(planned.count);
  expect(timing.frames).toHaveLength(planned.count);
  const nativeFrames = [];
  for (let frame = 0; frame < planned.count; frame += 1) {
    const pixels = Buffer.alloc(gif.width * gif.height * 4);
    gif.decodeAndBlitFrameRGBA(frame, pixels);
    const png = PNG.sync.read(zip.readFile(timing.frames[frame].file)).data;
    expect(png).toEqual(pixels);
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const index = y * 8 + x;
        const at = ((y * 8 + 4) * gif.width + x * 8 + 4) * 4;
        const ink = planned.frames[frame].cells[index] === '' ? 6 : planned.frames[frame].inks[index];
        expect([...pixels.subarray(at, at + 3)], `f${frame} ${x},${y}`).toEqual(rgb(ink));
      }
    }
    nativeFrames.push({
      cells: planned.frames[frame].cells,
      inks: planned.frames[frame].inks,
      durationMs: timing.frames[frame].durationMs,
    });
  }
  const expected = await page.evaluate(async (frames) => {
    const {createC64AdaptiveProgram, createD64Disk} = await import('./c64-export.js');
    const input = {columns: 8, rows: 8, background: 6, ink: 14, repetitions: 0, frames};
    const program = createC64AdaptiveProgram(input);
    const analysis = createC64AdaptiveProgram({...input, analyze: true});
    return {
      prg: [...program.bytes],
      d64: [...createD64Disk(program.bytes, 'ANIMATION')],
      renderer: analysis.diagnostics.renderer,
      sameBytes: analysis.bytes.length === program.bytes.length
        && [...analysis.bytes].every((byte, index) => byte === program.bytes[index]),
      fits: analysis.diagnostics.programBytes <= analysis.diagnostics.memoryLimit
        && analysis.diagnostics.worstUpdateRatio <= 1,
    };
  }, nativeFrames);
  expect(expected.renderer).not.toBe('procedural-v2');
  expect(['generic', 'paired', 'native-rows']).toContain(expected.renderer);
  expect(expected.fits).toBe(true);
  expect(expected.sameBytes).toBe(true);
  await ui(page, '#c64Mode', 'selectOption', 'animation');
  const prg = await download(page, '#exportC64');
  expect([...prg]).toEqual(expected.prg);
  await ui(page, '#c64Format', 'selectOption', 'd64');
  expect([...await download(page, '#exportC64')]).toEqual(expected.d64);
  const {snapshots} = emulate(prg);
  expect(snapshots.length).toBeGreaterThan(0);
  const offset = 8 * 40 + 16;
  const first = planned.frames[0];
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const index = y * 8 + x;
      const screen = first.cells[index] === '' ? 32 : first.cells[index];
      expect(snapshots[0].screen[offset + y * 40 + x]).toBe(screen);
      expect(snapshots[0].colors[offset + y * 40 + x]).toBe(first.inks[index]);
    }
  }
});

test('diagonal-wave persists and stays distinct from sideways wave', async ({page}) => {
  const drawing = art('up-right');
  await loadProject(page, drawing);
  const before = JSON.parse(await download(page, '#saveProject'));
  expect(before.animation).toMatchObject({effect: 'diagonal-wave', waveDirection: 'up-right'});
  const gif = await download(page, '#exportGif');
  await waitForProjectAutosave(page, before);
  await page.reload();
  await page.locator('.app[data-ready=true]').waitFor();
  await expect(page.locator('#animationEffect')).toHaveValue('diagonal-wave');
  await expect(page.locator('#waveDirection')).toHaveValue('up-right');
  expect(JSON.parse(await download(page, '#saveProject'))).toEqual(before);
  expect(await download(page, '#exportGif')).toEqual(gif);
  await loadProject(page, {...before, animation: {...before.animation, waveDirection: 'left'}});
  await expect(page.locator('#status')).toContainText('Load failed');
  expect(JSON.parse(await download(page, '#saveProject'))).toEqual(before);
  const sideways = art('down-right', 'wave');
  await loadProject(page, art('down-right'));
  const along = new GifReader(await download(page, '#exportGif'));
  const alongPixels = Buffer.alloc(along.width * along.height * 4);
  along.decodeAndBlitFrameRGBA(Math.floor(along.numFrames() / 2), alongPixels);
  await loadProject(page, sideways);
  const across = new GifReader(await download(page, '#exportGif'));
  const acrossPixels = Buffer.alloc(across.width * across.height * 4);
  across.decodeAndBlitFrameRGBA(Math.floor(across.numFrames() / 2), acrossPixels);
  expect(acrossPixels).not.toEqual(alongPixels);
});
