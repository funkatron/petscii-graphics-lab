const {GifReader} = require('omggif');
const AdmZip = require('adm-zip');
const {PNG} = require('pngjs');
const {spawnSync} = require('node:child_process');
const {test, expect, project, loadProject, download, waitForProjectAutosave, ui} = require('./helpers.cjs');

// 6×6: a rounded corner (85, with partners 73 / 74 / 75 in the C64 sheet), a letter A (1, no
// top↔bottom partner), and solid blocks, so the mirrored segments show real glyph flips.
function art(animation = {}) {
  const columns = 6;
  const rows = 6;
  const grid = Array(columns * rows).fill('');
  grid[0] = 85;
  grid[1] = 1;
  grid[columns + 1] = 160;
  grid[2 * columns + 2] = 160;
  const cellColors = Array.from({length: columns * rows}, (_, i) => (i % 7) + 1);
  return project(grid, columns, rows, {
    cellColors,
    colors: {ink: 14, background: 6},
    animation: {
      effect: 'kaleidoscope',
      scrollDirection: 'left',
      kaleidoLayout: 'four',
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

// Frames planned in the page, with partner tables built from the published C64 glyph sheet
// the same way pgl-shared.mjs glyphBits() reads it.
async function plannedFrames(page, drawing) {
  return page.evaluate(async ({columns, rows, animation, grid, cellColors}) => {
    const {animationCells, animationCount} = await import('./animation-frames.js');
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
    const source = {W: columns, H: rows, grid, inks: cellColors, colors: {ink: 14, background: 6}, mirrorTables: buildMirrorTables(bits), ...animation};
    const count = animationCount(source);
    return {count, frames: Array.from({length: count}, (_, i) => animationCells(i, source))};
  }, {columns: drawing.columns, rows: drawing.rows, animation: drawing.animation, grid: drawing.grid, cellColors: drawing.cellColors});
}

function cellBlock(pixels, width, x, y) {
  const rows = [];
  for (let py = 0; py < 8; py += 1) {
    const row = [];
    for (let px = 0; px < 8; px += 1) {
      const at = ((y * 8 + py) * width + x * 8 + px) * 4;
      row.push(pixels.subarray(at, at + 3).join(','));
    }
    rows.push(row);
  }
  return rows;
}

function emulate(bytes) {
  const result = spawnSync('python3', ['tests/c64-emulate.py'], {
    input: JSON.stringify({prg: [...bytes], stopAfterTicks: 12}),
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

test('Kaleidoscope shows its mirrors and direction controls', async ({page}) => {
  await ui(page, '#animationEffect', 'selectOption', 'kaleidoscope');
  await expect(page.locator('#kaleidoLayout')).toBeVisible();
  await expect(page.locator('#kaleidoLayout option')).toHaveText(['Four-way', 'Left and right', 'Top and bottom']);
  await expect(page.locator('#kaleidoLayout')).toHaveValue('four');
  const directions = await page.locator('#scrollDirection option').evaluateAll((options) => options.map((option) => option.value));
  expect(directions).toEqual(['left', 'right', 'up', 'down', 'up-left', 'up-right', 'down-left', 'down-right']);
  await expect(page.locator('#introMotionHelp')).toContainText('mirrored partners');
  await ui(page, '#animationEffect', 'selectOption', 'wipe');
  await expect(page.locator('#kaleidoLayout')).toBeHidden();
});

test('6×6 GIF, ZIP, and C64 program share one kaleidoscope timeline with flipped glyphs', async ({page}) => {
  test.setTimeout(90000);
  const drawing = art();
  await loadProject(page, drawing);
  await expect(page.locator('#animationEffect')).toHaveValue('kaleidoscope');
  const planned = await plannedFrames(page, drawing);
  // Frame 0: the corner glyph and its three mirrored partners.
  expect([0, 5, 30, 35].map((i) => planned.frames[0].cells[i])).toEqual([85, 73, 74, 75]);
  // The letter flips left↔right only where the sheet has a partner; it has no top↔bottom partner.
  expect(planned.frames[0].cells[31]).toBe(1);
  const gif = new GifReader(await download(page, '#exportGif'));
  const zip = new AdmZip(await download(page, '#exportFrames'));
  const timing = JSON.parse(zip.readAsText('timing.json'));
  expect(timing).toMatchObject({effect: 'kaleidoscope', kaleidoLayout: 'four', scrollDirection: 'left'});
  expect(gif.numFrames()).toBe(planned.count);
  expect(timing.frames).toHaveLength(planned.count);
  const first = Buffer.alloc(gif.width * gif.height * 4);
  gif.decodeAndBlitFrameRGBA(0, first);
  const corner = cellBlock(first, gif.width, 0, 0);
  expect(cellBlock(first, gif.width, 5, 0)).toEqual(corner.map((row) => [...row].reverse()));
  expect(cellBlock(first, gif.width, 0, 5)).toEqual([...corner].reverse());
  expect(cellBlock(first, gif.width, 5, 5)).toEqual([...corner].reverse().map((row) => [...row].reverse()));
  const nativeFrames = [];
  for (let frame = 0; frame < planned.count; frame += 1) {
    const pixels = Buffer.alloc(gif.width * gif.height * 4);
    gif.decodeAndBlitFrameRGBA(frame, pixels);
    expect(PNG.sync.read(zip.readFile(timing.frames[frame].file)).data).toEqual(pixels);
    nativeFrames.push({cells: planned.frames[frame].cells, inks: planned.frames[frame].inks, durationMs: timing.frames[frame].durationMs});
  }
  const expected = await page.evaluate(async (frames) => {
    const {createC64AdaptiveProgram, createD64Disk} = await import('./c64-export.js');
    const program = createC64AdaptiveProgram({columns: 6, rows: 6, background: 6, ink: 14, repetitions: 0, frames});
    return {prg: [...program.bytes], d64: [...createD64Disk(program.bytes, 'ANIMATION')]};
  }, nativeFrames);
  await ui(page, '#c64Mode', 'selectOption', 'animation');
  const prg = await download(page, '#exportC64');
  expect([...prg]).toEqual(expected.prg);
  await ui(page, '#c64Format', 'selectOption', 'd64');
  expect([...await download(page, '#exportC64')]).toEqual(expected.d64);
  const {snapshots} = emulate(prg);
  expect(snapshots.length).toBeGreaterThan(0);
  const offset = 9 * 40 + 17;
  for (let y = 0; y < 6; y += 1) {
    for (let x = 0; x < 6; x += 1) {
      const index = y * 6 + x;
      const cell = planned.frames[0].cells[index];
      expect(snapshots[0].screen[offset + y * 40 + x], `${x},${y}`).toBe(cell === '' ? 32 : cell);
      if (cell !== '') expect(snapshots[0].colors[offset + y * 40 + x]).toBe(planned.frames[0].inks[index]);
    }
  }
});

test('kaleidoscope settings persist, reject unknown layouts, and change the picture', async ({page}) => {
  await loadProject(page, art({kaleidoLayout: 'sides', scrollDirection: 'down-right'}));
  const before = JSON.parse(await download(page, '#saveProject'));
  expect(before.animation).toMatchObject({effect: 'kaleidoscope', kaleidoLayout: 'sides', scrollDirection: 'down-right'});
  const gif = await download(page, '#exportGif');
  await waitForProjectAutosave(page, before);
  await page.reload();
  await page.locator('.app[data-ready=true]').waitFor();
  await expect(page.locator('#animationEffect')).toHaveValue('kaleidoscope');
  await expect(page.locator('#kaleidoLayout')).toHaveValue('sides');
  await expect(page.locator('#scrollDirection')).toHaveValue('down-right');
  expect(JSON.parse(await download(page, '#saveProject'))).toEqual(before);
  expect(await download(page, '#exportGif')).toEqual(gif);
  await loadProject(page, {...before, animation: {...before.animation, kaleidoLayout: 'eight'}});
  await expect(page.locator('#status')).toContainText('Load failed');
  expect(JSON.parse(await download(page, '#saveProject'))).toEqual(before);
  const firstFrame = async (animation) => {
    await loadProject(page, art(animation));
    const reader = new GifReader(await download(page, '#exportGif'));
    const pixels = Buffer.alloc(reader.width * reader.height * 4);
    reader.decodeAndBlitFrameRGBA(0, pixels);
    return pixels;
  };
  const four = await firstFrame({kaleidoLayout: 'four'});
  expect(await firstFrame({kaleidoLayout: 'stack'})).not.toEqual(four);
  expect(await firstFrame({kaleidoLayout: 'sides'})).not.toEqual(four);
});
