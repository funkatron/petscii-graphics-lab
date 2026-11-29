const {test, expect, ui, project, loadProject, download} = require('./helpers.cjs');
const {spawnSync} = require('node:child_process');

function emulate(bytes, stopAfterTicks) {
  const run = spawnSync('python3', ['tests/c64-emulate.py'], {
    input: JSON.stringify({prg: [...bytes], stopAfterTicks, maxSteps: 8000000}),
    encoding: 'utf8',
  });
  expect(run.status, run.stderr).toBe(0);
  return JSON.parse(run.stdout);
}

test('backdrop animation sets border and background bands on the C64 program', async ({page}) => {
  await page.goto('/');
  await page.locator('.app[data-ready=true]').waitFor();
  const art = project([160, '', '', ''], 4, 1, {
    cellColors: [2, 2, 2, 2],
    colors: {ink: 2, background: 6},
    animation: {
      effect: 'none', colorEffect: 'none', backgroundEffect: 'field', fieldRamp: 'raster-bars',
      fieldLead: 1, seconds: 2, scale: 1, background: 'dark',
    },
  });
  await loadProject(page, art);
  await ui(page, '#c64Mode', 'selectOption', 'animation');
  const bytes = await download(page, '#exportC64');
  const expected = await page.evaluate(async (saved) => {
    const {backdropBandTable} = await import('./c64-backdrop-bands.js');
    const value = (id) => document.querySelector('#' + id).value;
    const number = (id) => Number(value(id));
    const source = {
      W: saved.columns, H: saved.rows, grid: saved.grid, inks: saved.cellColors,
      colors: saved.colors, machine: 'c64',
      effect: value('animationEffect'),
      colorEffect: value('animationColor'),
      backgroundEffect: value('backdropEffect'),
      fieldRamp: value('fieldRamp'),
      fieldDirection: value('fieldDirection'),
      fieldLead: number('fieldLead'),
      fieldWaveDirection: value('fieldWaveDirection'),
      fieldWaveShape: value('fieldWaveShape'),
      fieldWaveAmplitude: number('fieldWaveAmplitude'),
      fieldWaveLength: number('fieldWaveLength'),
      fieldBrightness: number('fieldBrightness'),
      seconds: number('animationSeconds'),
      motionCycles: number('animationCycles'),
      colorCycles: number('animationColorCycles'),
      backgroundCycles: number('animationBackgroundCycles'),
      scrollDirection: value('scrollDirection'),
    };
    const table = backdropBandTable(source);
    return {paper: table[0].paper[0], border: table[0].border[0], frames: table.length};
  }, art);
  const {snapshots} = emulate(bytes, 40);
  expect(snapshots[0].registers[6]).toBe(expected.paper);
  expect(snapshots[0].registers[5]).toBe(expected.border);
  expect(snapshots[0].screen.slice(498, 502)).toContain(160);
  expect(expected.frames).toBeGreaterThan(1);
});
