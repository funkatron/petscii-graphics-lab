const {GifReader} = require('omggif');
const AdmZip = require('adm-zip');
const {PNG} = require('pngjs');
const {spawnSync} = require('node:child_process');
const {test, expect, project, loadProject, download, waitForProjectAutosave, ui} = require('./helpers.cjs');

const palette = ['000000', 'ffffff', '68372b', '70a4b2', '6f3d86', '588d43', '352879', 'b8c76f', '6f4f25', '433900', '9a6759', '444444', '6c6c6c', '9ad284', '6c5eb5', '959595'];
const rgb = (ink) => [0, 2, 4].map((n) => parseInt(palette[ink].slice(n, n + 2), 16));

function art(animation = {}) {
  const columns = 8;
  const rows = 8;
  const grid = Array.from({length: columns * rows}, (_, i) => ((i % columns) + Math.floor(i / columns)) % 3 === 0 ? '' : 160);
  const cellColors = Array.from({length: columns * rows}, (_, i) => (i % columns) % 15 + 1);
  return project(grid, columns, rows, {
    cellColors,
    colors: {ink: 14, background: 6},
    animation: {
      effect: 'life',
      lifeRule: 'conway',
      waveAmplitude: 25,
      colorEffect: 'none',
      backgroundEffect: 'none',
      seconds: 2,
      scale: 1,
      background: 'dark',
      motionCycles: 1,
      ...animation,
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

test('Game of Life shows its rule and generations controls', async ({page}) => {
  await ui(page, '#animationEffect', 'selectOption', 'life');
  await expect(page.locator('#animationEffect')).toHaveValue('life');
  await expect(page.locator('#lifeRule')).toBeVisible();
  await expect(page.locator('#lifeRule option')).toHaveText(['Conway (B3/S23)', 'HighLife (B36/S23)', 'Maze (B3/S12345)']);
  await expect(page.locator('#lifeRule')).toHaveValue('conway');
  await expect(page.locator('#waveAmplitude')).toBeVisible();
  await expect(page.locator('label[for=waveAmplitude]')).toHaveText('Generations');
  await expect(page.locator('#waveShape')).toBeHidden();
  await expect(page.locator('#waveLength')).toBeHidden();
  await expect(page.locator('#scrollDirection')).toBeHidden();
  await expect(page.locator('#introMotionHelp')).toContainText('regrows');
  await ui(page, '#animationEffect', 'selectOption', 'reassemble');
  await expect(page.locator('#lifeRule')).toBeHidden();
});

test('8×8 GIF, ZIP, and C64 program share one Game of Life timeline', async ({page}) => {
  test.setTimeout(90000);
  const drawing = art();
  await loadProject(page, drawing);
  await expect(page.locator('#animationEffect')).toHaveValue('life');
  await expect(page.locator('#lifeRule')).toHaveValue('conway');
  const planned = await page.evaluate(async ({columns, rows, animation, grid, cellColors}) => {
    const {animationCells, animationCount} = await import('./animation-frames.js');
    const source = {W: columns, H: rows, grid, inks: cellColors, colors: {ink: 14, background: 6}, ...animation};
    const count = animationCount(source);
    const frames = [];
    for (let i = 0; i < count; i += 1) frames.push(animationCells(i, source));
    return {count, frames};
  }, {columns: drawing.columns, rows: drawing.rows, animation: drawing.animation, grid: drawing.grid, cellColors: drawing.cellColors});
  // Generations 25% = 8; one frame per generation while eroding and regrowing.
  expect(planned.count).toBe(20);
  expect(planned.frames[0].cells).toEqual(drawing.grid);
  expect(planned.frames.at(-1).cells).toEqual(drawing.grid);
  expect(planned.frames.some((frame) => JSON.stringify(frame.cells) !== JSON.stringify(drawing.grid))).toBe(true);
  const gif = new GifReader(await download(page, '#exportGif'));
  const zip = new AdmZip(await download(page, '#exportFrames'));
  const timing = JSON.parse(zip.readAsText('timing.json'));
  expect(timing).toMatchObject({effect: 'life', lifeRule: 'conway', waveAmplitude: 25});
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
    nativeFrames.push({cells: planned.frames[frame].cells, inks: planned.frames[frame].inks, durationMs: timing.frames[frame].durationMs});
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
      fits: analysis.diagnostics.programBytes <= analysis.diagnostics.memoryLimit && analysis.diagnostics.worstUpdateRatio <= 1,
    };
  }, nativeFrames);
  expect(['generic', 'paired', 'native-rows']).toContain(expected.renderer);
  expect(expected.fits).toBe(true);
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
      expect(snapshots[0].screen[offset + y * 40 + x]).toBe(first.cells[index] === '' ? 32 : first.cells[index]);
      expect(snapshots[0].colors[offset + y * 40 + x]).toBe(first.inks[index]);
    }
  }
});

test('Game of Life settings persist, reject unknown rules, and change the picture', async ({page}) => {
  await loadProject(page, art({lifeRule: 'maze', waveAmplitude: 50}));
  const before = JSON.parse(await download(page, '#saveProject'));
  expect(before.animation).toMatchObject({effect: 'life', lifeRule: 'maze', waveAmplitude: 50});
  const gif = await download(page, '#exportGif');
  await waitForProjectAutosave(page, before);
  await page.reload();
  await page.locator('.app[data-ready=true]').waitFor();
  await expect(page.locator('#animationEffect')).toHaveValue('life');
  await expect(page.locator('#lifeRule')).toHaveValue('maze');
  expect(JSON.parse(await download(page, '#saveProject'))).toEqual(before);
  expect(await download(page, '#exportGif')).toEqual(gif);
  await loadProject(page, {...before, animation: {...before.animation, lifeRule: 'seeds'}});
  await expect(page.locator('#status')).toContainText('Load failed');
  expect(JSON.parse(await download(page, '#saveProject'))).toEqual(before);
  const middleFrame = async (animation) => {
    await loadProject(page, art(animation));
    const reader = new GifReader(await download(page, '#exportGif'));
    const pixels = Buffer.alloc(reader.width * reader.height * 4);
    reader.decodeAndBlitFrameRGBA(12, pixels);
    return pixels;
  };
  const conway = await middleFrame({lifeRule: 'conway', waveAmplitude: 50});
  expect(await middleFrame({lifeRule: 'maze', waveAmplitude: 50})).not.toEqual(conway);
  expect(await middleFrame({lifeRule: 'highlife', waveAmplitude: 50})).not.toEqual(conway);
});
