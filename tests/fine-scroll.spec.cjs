const {test, expect, ui, project, loadProject, download} = require('./helpers.cjs');
const {spawnSync} = require('node:child_process');

function emulate(bytes, stopAfterTicks) {
  const run = spawnSync('python3', ['tests/c64-emulate.py'], {
    input: JSON.stringify({prg: [...bytes], stopAfterTicks, maxSteps: 12000000}),
    encoding: 'utf8',
  });
  expect(run.status, run.stderr).toBe(0);
  return JSON.parse(run.stdout);
}

test('Scroll with original colors glides on the C64 program', async ({page}) => {
  await page.goto('/');
  await page.locator('.app[data-ready=true]').waitFor();
  await loadProject(page, project([160, '', '', ''], 4, 1, {
    cellColors: [2, 14, 14, 14],
    colors: {ink: 14, background: 6},
    animation: {effect: 'scroll-x', scrollDirection: 'left', colorEffect: 'none', seconds: 2, scale: 1, background: 'dark'},
  }));
  await ui(page, '#c64Mode', 'selectOption', 'animation');
  const bytes = await download(page, '#exportC64');
  const {snapshots} = emulate(bytes, 120);
  expect(snapshots[0].screen.slice(498, 502)).toEqual([160, 32, 32, 32]);
  expect(snapshots[0].registers[3] & 7).toBe(0);
  const shifted = snapshots.find(shot => shot.screen[498] !== 160);
  expect(shifted).toBeTruthy();
  expect(shifted.registers[3] & 7).toBe(7);
  expect(shifted.screen.slice(498, 502)).toEqual([32, 32, 32, 160]);
});
