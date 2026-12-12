#!/usr/bin/env node
// Pure change-scope selector. No GitHub API access or side effects.
const fs = require('node:fs');
const path = require('node:path');
// Specs that decode MP4/WebM via tests/video-utils.cjs (ffprobe/ffmpeg).
const FFMPEG_SPECS = new Set([
  'tests/animation-controls.spec.cjs',
  'tests/cell-colors.spec.cjs',
  'tests/color-animation.spec.cjs',
  'tests/colors.spec.cjs',
  'tests/composite.spec.cjs',
  'tests/cycles.spec.cjs',
  'tests/demoscene.spec.cjs',
  'tests/depth-exports.spec.cjs',
  'tests/intro-motion.spec.cjs',
  'tests/plasma.spec.cjs',
  'tests/ripple.spec.cjs',
  'tests/unified.spec.cjs',
  'tests/video.spec.cjs',
  'tests/wavelength.spec.cjs',
]);
// Specs that execute native PRG/D64 with py65 (tests/c64-emulate.py).
const PY65_SPECS = new Set([
  'tests/c64.spec.cjs',
  'tests/c64-centering.spec.cjs',
  'tests/c64-decoder.spec.cjs',
  'tests/c64-native.spec.cjs',
  'tests/c64-packed.spec.cjs',
  'tests/c64-paired.spec.cjs',
  'tests/c64-procedural-playback.spec.cjs',
  'tests/c64-shared.spec.cjs',
  'tests/d64.spec.cjs',
  'tests/c64-reu.spec.cjs',
  'tests/diagonal-wave-longitudinal.spec.cjs',
  'tests/fine-scroll.spec.cjs',
  'tests/screen-melt.spec.cjs',
  'tests/reassemble.spec.cjs',
  'tests/life.spec.cjs',
  'tests/page-flip.spec.cjs',
  'tests/kaleidoscope.spec.cjs',
  'tests/backdrop-bands.spec.cjs',
  'tests/unified.spec.cjs',
]);
function toolNeeds(result) {
  if (result.mode === 'full') return {ffmpeg: true, py65: true};
  if (result.mode === 'none') return {ffmpeg: false, py65: false};
  return {
    ffmpeg: result.specs.some(spec => FFMPEG_SPECS.has(spec)),
    py65: result.specs.some(spec => PY65_SPECS.has(spec)),
  };
}
// The petscii-preview MCP server has its own Python job (see mcpNeeded).
const MCP_DIR = 'agents/petscii-preview/';
// Shared root modules, glyph assets and the MCP itself feed the MCP bridges.
function mcpNeeded(files, {full=false}={}) {
  if (full) return true;
  return files.some(file =>
    (file.startsWith(MCP_DIR) && !file.endsWith('.md'))
    || /^[a-zA-Z0-9._-]+\.js$/.test(file)
    || file.startsWith('assets/')
    || file === '.github/workflows/ci.yml');
}
function select(allFiles, {full=false, motionOnly=false, light=false}={}) {
  if (full) return {mode:'full', specs:[]};
  // MCP-only changes do not need browser checks.
  const files = allFiles.filter(file => !file.startsWith(MCP_DIR));
  if (motionOnly) return {mode:'focused', specs:['tests/sine-scroll.spec.cjs','tests/diagonal-scroll.spec.cjs','tests/demoscene.spec.cjs','tests/wavelength.spec.cjs','tests/solid-motion.spec.cjs','tests/space-warp.spec.cjs','tests/depth-exports.spec.cjs']};
  if (!files.length || files.every(file => file.startsWith('docs/') || file.endsWith('.md')))
    return {mode:'none',specs:[]};
  const set = new Set();
  const changed = pattern => files.some(file => pattern.test(file));
  // Shared UI, dependencies and test infrastructure require a smoke test.
  if (changed(/^(index\.html|styles\/|ui-themes\.js$|assets\/|vendor\/|package(-lock)?\.json$|playwright\.config\.cjs$|\.github\/|tests\/helpers\.cjs$)/))
    set.add('tests/layout.spec.cjs');
  // Capture reviewable iPad/desktop screenshots whenever the editor UI changes.
  if (changed(/^(index\.html|styles\/|ui-themes\.js$|assets\/)/)) {
    set.add('tests/6581-theme-screenshots.spec.cjs');
    set.add('tests/tool-mode-screenshots.spec.cjs');
  }
  // Extracted shared modules affect multiple workflows, not just layout.
  if (changed(/^project-validation\.js$/)) {
    set.add('tests/c64-only.spec.cjs');
    set.add('tests/animation-controls.spec.cjs');
    set.add('tests/machine-modes.spec.cjs');
  }
  if (changed(/^animation-frames\.js$/)) {
    set.add('tests/animation.spec.cjs');
    set.add('tests/intro-motion.spec.cjs');
    set.add('tests/depth-exports.spec.cjs');
    set.add('tests/column-wave.spec.cjs');
    set.add('tests/fld-blinds.spec.cjs');
    set.add('tests/diagonal-wave-longitudinal.spec.cjs');
    set.add('tests/screen-melt.spec.cjs');
    set.add('tests/kaleidoscope.spec.cjs');
    set.add('tests/reassemble.spec.cjs');
    set.add('tests/life.spec.cjs');
    set.add('tests/page-flip.spec.cjs');
  }
  if (changed(/^kaleidoscope\.js$|^glyph-mirror\.js$/)) {
    set.add('tests/kaleidoscope.spec.cjs');
  }
  if (changed(/^page-flip\.js$/)) {
    set.add('tests/page-flip.spec.cjs');
  }
  if (changed(/^life\.js$/)) {
    set.add('tests/life.spec.cjs');
  }
  if (changed(/^reassemble\.js$/)) {
    set.add('tests/reassemble.spec.cjs');
  }
  if (changed(/^screen-melt\.js$/)) {
    set.add('tests/screen-melt.spec.cjs');
  }
  // Machine modes drive chrome, palettes, Plus/4 inks and export gates from index.html.
  if (changed(/^(machine-modes|plus4-colors)\.js$/)) {
    set.add('tests/machine-modes.spec.cjs');
    set.add('tests/ui-theme.spec.cjs');
  }
  // Native exporters feed readiness memory ceilings shown in the download panel.
  if (changed(/^(c64-export|plus4-export|c128-vdc-export)\.js$/)) {
    set.add('tests/machine-modes.spec.cjs');
    set.add('tests/research-motion-capacity.spec.cjs');
  }
  // Expanded memory (REU, C128 extra RAM in 40 and 80 columns): the players, the multi-file disk
  // writer, the VDC frame mapping they share, and the emulators.
  if (changed(/^(c64-reu-export|c64-export|c64-player-asm|c128-vdc-export)\.js$|^tests\/c(64|128)-emulate\.py$/)) {
    set.add('tests/c64-reu.spec.cjs');
  }
  if (changed(/^c64-(fine-scroll|backdrop-bands|playback|player-asm)\.js$/)) {
    set.add('tests/fine-scroll.spec.cjs');
    set.add('tests/backdrop-bands.spec.cjs');
  }
  if (changed(/^editor\/help-popovers\.js$/)) {
    set.add('tests/cleanup.spec.cjs');
    set.add('tests/animation-glossary.spec.cjs');
  }
  if (changed(/^c64-procedural-(vic|codegen)\.js$/)) {
    set.add('tests/c64-procedural-playback.spec.cjs');
    set.add('tests/research-motion-capacity.spec.cjs');
  }
  if (changed(/^(pointer-stroke|glyph-mirror)\.js$/)) {
    set.add('tests/layout.spec.cjs');
    set.add('tests/editor.spec.cjs');
  }
  if (changed(/^(typed-text|text-grid|glyph-families|c64-colors)\.js$/))
    set.add('tests/c64-only.spec.cjs');
  if (changed(/^bonfire\.js$/)) set.add('tests/bonfire.spec.cjs');
  if (changed(/^(solid-motion\.js|depth-)/)) set.add('tests/solid-motion.spec.cjs');
  if (changed(/^space-warp\.js$/)) set.add('tests/space-warp.spec.cjs');
  // Run directly modified browser tests as well.
  for (const file of files) {
    if (/^tests\/[a-zA-Z0-9._-]+\.spec\.cjs$/.test(file) && fs.existsSync(file)) set.add(file);
  }
  // Unknown source changes get a smoke check instead of silently passing.
  if (!set.size) set.add('tests/layout.spec.cjs');
  let specs = [...set];
  // ci: light — drop native-emulation and video-decode suites for small UI/animation PRs.
  if (light) {
    const heavy = new Set([
      ...PY65_SPECS,
      ...FFMPEG_SPECS,
      'tests/intro-motion.spec.cjs',
      'tests/depth-exports.spec.cjs',
    ]);
    specs = specs.filter(spec => !heavy.has(spec));
    if (
      changed(/^(animation-frames|project-validation)\.js$/)
      || files.includes('tests/animation.spec.cjs')
    ) {
      if (!specs.includes('tests/animation.spec.cjs')) {
        specs.push('tests/animation.spec.cjs');
      }
    }
    if (!specs.length) {
      specs = ['tests/layout.spec.cjs'];
    }
  }
  return {mode:'focused',specs};
}
// Browser jobs: Chromium desktop and Chromium at iPad sizes on every run; WebKit (iPad) only when
// requested (`ci: webkit` label, manual run, weekly schedule, release tag). Full runs shard Chromium
// projects 3 ways and the slower WebKit projects 5 ways.
const CHROMIUM_PROJECTS = ['chromium', 'chromium-ipad', 'chromium-ipad-portrait'];
const WEBKIT_PROJECTS = ['ipad-touch', 'ipad-portrait'];
function browserMatrix(mode, {webkit=false}={}) {
  const projects = [...CHROMIUM_PROJECTS, ...(webkit ? WEBKIT_PROJECTS : [])];
  const jobs = [];
  for (const project of projects) {
    const total = mode === 'full' ? (WEBKIT_PROJECTS.includes(project) ? 5 : 3) : 1;
    for (let shard = 1; shard <= total; shard++) jobs.push({project, shard, total});
  }
  return jobs;
}

module.exports = {select, toolNeeds, mcpNeeded, browserMatrix, FFMPEG_SPECS, PY65_SPECS};
if (require.main === module) {
  const files = fs.readFileSync(0,'utf8').split('\n').filter(Boolean);
  const result = select(files,{
    full:process.env.FULL_REQUEST==='true',
    motionOnly:process.env.MOTION_ONLY==='true',
    light:process.env.LIGHT_REQUEST==='true',
  });
  const tools = toolNeeds(result);
  const mcp = mcpNeeded(files, {full:process.env.FULL_REQUEST==='true'});
  const out = process.env.GITHUB_OUTPUT;
  if (!out) throw new Error('GITHUB_OUTPUT is required');
  const matrix = browserMatrix(result.mode, {webkit:process.env.WEBKIT_REQUEST==='true'});
  fs.appendFileSync(out,`mode=${result.mode}\nspecs=${result.specs.join(' ')}\nffmpeg=${tools.ffmpeg}\npy65=${tools.py65}\nmcp=${mcp}\nmatrix=${JSON.stringify(matrix)}\n`);
}
