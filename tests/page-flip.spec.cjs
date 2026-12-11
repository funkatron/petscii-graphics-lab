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
      effect: 'page-flip',
      flipAxis: 'columns',
      flipBack: 'inverse',
      waveAmplitude: 100,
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

test('Page flip shows its flip, back and stagger controls', async ({page}) => {
  await ui(page, '#animationEffect', 'selectOption', 'page-flip');
  await expect(page.locator('#animationEffect')).toHaveValue('page-flip');
  await expect(page.locator('#flipAxis')).toBeVisible();
  await expect(page.locator('#flipAxis option')).toHaveText(['Rows', 'Columns']);
  await expect(page.locator('#flipBack option')).toHaveText(['Inverse', 'Mirror']);
  await expect(page.locator('#flipAxis')).toHaveValue('rows');
  await expect(page.locator('#flipBack')).toHaveValue('inverse');
  await expect(page.locator('label[for=waveAmplitude]')).toHaveText('Stagger');
  await expect(page.locator('#waveShape')).toBeHidden();
  await expect(page.locator('#scrollDirection')).toBeHidden();
  await expect(page.locator('#introMotionHelp')).toContainText('turn over like cards');
  await ui(page, '#animationEffect', 'selectOption', 'life');
  await expect(page.locator('#flipAxis')).toBeHidden();
});

test('8×8 GIF, ZIP, and C64 program share one page-flip timeline', async ({page}) => {
  test.setTimeout(90000);
  const drawing = art();
  await loadProject(page, drawing);
  await expect(page.locator('#animationEffect')).toHaveValue('page-flip');
  await expect(page.locator('#flipAxis')).toHaveValue('columns');
  await expect(page.locator('#flipBack')).toHaveValue('inverse');
  const planned = await page.evaluate(async ({columns, rows, animation, grid, cellColors}) => {
    const {animationCells, animationCount} = await import('./animation-frames.js');
    const source = {W: columns, H: rows, grid, inks: cellColors, colors: {ink: 14, background: 6}, ...animation};
    const count = animationCount(source);
    const frames = [];
    for (let i = 0; i < count; i += 1) frames.push(animationCells(i, source));
    return {count, frames};
  }, {columns: drawing.columns, rows: drawing.rows, animation: drawing.animation, grid: drawing.grid, cellColors: drawing.cellColors});
  // At least 40 samples per cycle so every column shows an edge-on frame.
  expect(planned.count).toBe(40);
  expect(planned.frames[0].cells).toEqual(drawing.grid);
  expect(planned.frames.at(-1).cells).toEqual(drawing.grid);
  // Mid-loop every cell shows its reverse-video partner; some column is edge-on (│, screen code 93) during the wave.
  expect(planned.frames[22].cells).toEqual(drawing.grid.map((g) => (g === '' ? 160 : (g & 256) | ((g & 255) ^ 128))));
  expect(planned.frames.some((frame) => frame.cells.includes(93))).toBe(true);
  const gif = new GifReader(await download(page, '#exportGif'));
  const zip = new AdmZip(await download(page, '#exportFrames'));
  const timing = JSON.parse(zip.readAsText('timing.json'));
  expect(timing).toMatchObject({effect: 'page-flip', flipAxis: 'columns', flipBack: 'inverse', waveAmplitude: 100});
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
        // Center pixel: solid block (160) shows its ink; a gap or a space (32, the reverse of a block) shows
        // the background; the edge-on line (93) is checked through the ZIP and C64 comparisons instead.
        const cell = planned.frames[frame].cells[index];
        if (cell === 93) continue;
        expect([160, 32, '']).toContain(cell);
        const ink = cell === 160 ? planned.frames[frame].inks[index] : 6;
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

test('page flip settings persist, reject unknown values, and change the picture', async ({page}) => {
  await loadProject(page, art({flipAxis: 'columns', flipBack: 'mirror', waveAmplitude: 50}));
  const before = JSON.parse(await download(page, '#saveProject'));
  expect(before.animation).toMatchObject({effect: 'page-flip', flipAxis: 'columns', flipBack: 'mirror', waveAmplitude: 50});
  const gif = await download(page, '#exportGif');
  await waitForProjectAutosave(page, before);
  await page.reload();
  await page.locator('.app[data-ready=true]').waitFor();
  await expect(page.locator('#animationEffect')).toHaveValue('page-flip');
  await expect(page.locator('#flipAxis')).toHaveValue('columns');
  await expect(page.locator('#flipBack')).toHaveValue('mirror');
  expect(JSON.parse(await download(page, '#saveProject'))).toEqual(before);
  expect(await download(page, '#exportGif')).toEqual(gif);
  for (const bad of [{flipAxis: 'diagonal'}, {flipBack: 'blank'}]) {
    await loadProject(page, {...before, animation: {...before.animation, ...bad}});
    await expect(page.locator('#status')).toContainText('Load failed');
    expect(JSON.parse(await download(page, '#saveProject'))).toEqual(before);
  }
  const backFrame = async (animation) => {
    await loadProject(page, art(animation));
    const reader = new GifReader(await download(page, '#exportGif'));
    const pixels = Buffer.alloc(reader.width * reader.height * 4);
    reader.decodeAndBlitFrameRGBA(22, pixels);
    return pixels;
  };
  const inverse = await backFrame({flipAxis: 'rows', flipBack: 'inverse'});
  expect(await backFrame({flipAxis: 'rows', flipBack: 'mirror'})).not.toEqual(inverse);
});
