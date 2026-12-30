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
  'tests/animation-areas-native.spec.cjs',
  'tests/c64.spec.cjs',
  'tests/c64-centering.spec.cjs',
  'tests/c64-decoder.spec.cjs',
  'tests/c64-native.spec.cjs',
  'tests/c64-kaleidoscope-player.spec.cjs',
  'tests/c64-melt-player.spec.cjs',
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
// The desktop shell (apps/desktop) has its own Electron smoke job (npm run test:desktop).
// It runs when the shell, the staging it bundles, the save function or the shared test helpers change.
const DESKTOP_DIR = 'apps/desktop/';
function desktopNeeded(files, {full=false}={}) {
  if (full) return true;
  return files.some(file =>
    (file.startsWith(DESKTOP_DIR) && !file.endsWith('.md'))
    || /^scripts\/(stage-app|build-info-file)\.mjs$/.test(file)
    || file.startsWith('platform/')
    || /^(package(-lock)?\.json|tests\/helpers\.cjs|\.github\/workflows\/ci\.yml)$/.test(file));
}
// Native players on emulated machines (npm run test:vice…) have their own job. It runs when an exporter, a player, what
// they share or an emulator test changes, and in full runs.
function viceNeeded(files, {full=false}={}) {
  if (full) return true;
  return files.some(file =>
    /^(c64|c128|plus4|vdc|native)-[a-z0-9-]+\.js$/.test(file)
    || /^(animation-frames|kaleidoscope|screen-melt|glyph-mirror)\.js$/.test(file)
    || /^tests\/vice[a-z0-9.-]*\.mjs$/.test(file)
    || file === MCP_DIR + 'pgl-shared.mjs'
    || /^(package\.json|\.github\/workflows\/ci\.yml)$/.test(file));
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
  if (changed(/^(animation-areas|editor\/animation-area|animation-frames|project-validation)\.js$/)) {
    set.add('tests/animation-areas.spec.cjs');
  }
  if (changed(/^(animation-areas|c64-playback|c64-procedural-vic)\.js$/)) {
    set.add('tests/animation-areas-native.spec.cjs');
  }
  // Pinch, pan and drawing share the same touches.
  if (changed(/^editor\/(canvas-view|touch-gestures|drawing-tools)\.js$/)) {
    for (const spec of ['interaction', 'touch-gestures', 'canvas-view', 'drawing-tools']) set.add(`tests/${spec}.spec.cjs`);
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
  if (changed(/^(c64-export|plus4-export|c128-vdc-export|native-memory)\.js$/)) {
    set.add('tests/machine-modes.spec.cjs');
    set.add('tests/research-motion-capacity.spec.cjs');
  }
  // Expanded memory (REU, C128 extra RAM in 40 and 80 columns, Plus/4 256 KB expansion): the players, the multi-file disk
  // writer, the VDC frame mapping they share, and the emulators.
  // The frame-rate rule is shared by every native download and readiness check.
  // The exporters' limits and timing estimates decide which rate that is.
  if (changed(/^(animation-frames|native-memory|c64-export|c128-vdc-export|c128-vdc-standard|c128-vdc-shared|c64-reu-export|plus4-export)\.js$/)) {
    set.add('tests/frame-rate-standard.spec.cjs');
  }
  // The Kaleidoscope player, and the exporter and playback inputs that choose and feed it.
  if (changed(/^(c64-kaleidoscope-player|c64-export|c64-playback|c64-player-asm|kaleidoscope|glyph-mirror)\.js$|^tests\/c64-emulate\.py$/)) {
    set.add('tests/c64-kaleidoscope-player.spec.cjs');
  }
  // The Screen melt player shares the player shell in c64-player-asm.js with the Kaleidoscope player.
  if (changed(/^(c64-melt-player|c64-export|c64-playback|c64-player-asm|screen-melt)\.js$|^tests\/c64-emulate\.py$/)) {
    set.add('tests/c64-melt-player.spec.cjs');
  }
  if (changed(/^editor\/readiness-panel\.js$/)) {
    set.add('tests/readiness-panel.spec.cjs');
  }
  if (changed(/^(c64-reu-export|c64-export|native-memory|c64-player-asm|c128-vdc-export|c128-vdc-shared|plus4-export|plus4-extra-export)\.js$|^tests\/(c64|c128|plus4)-emulate\.py$/)) {
    set.add('tests/c64-reu.spec.cjs');
  }
  if (changed(/^c64-(fine-scroll|backdrop-bands|playback|player-asm)\.js$/)) {
    set.add('tests/fine-scroll.spec.cjs');
    set.add('tests/backdrop-bands.spec.cjs');
  }
  // The staged copy an app shell bundles (scripts/stage-app.mjs) and the stamp it writes.
  if (changed(/^(scripts\/(stage-app|build-info-file)\.mjs|build-stamp\.js)$/)) {
    set.add('tests/staged-app.spec.cjs');
  }
  // Every download and Save a copy go through platform/save-file.js (and export-progress).
  if (changed(/^(platform\/|editor\/export-progress\.js$)/)) {
    set.add('tests/download-actions.spec.cjs');
    set.add('tests/project-save.spec.cjs');
    set.add('tests/staged-app.spec.cjs');
    set.add('tests/ipad-channel.spec.cjs');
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
  // Interface languages: every piece of markup text needs a message in each catalog.
  if (changed(/^(index\.html$|i18n\/)/)) set.add('tests/i18n.spec.cjs');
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
// WebKit focused set: specs whose results can differ by browser engine (layout and CSS, canvas
// rendering, pointer and touch input, file open/save/share, image/GIF/video export). Everything
// else (frame math, colors, native bytes, emulator playback) is engine-neutral JavaScript and runs
// on Chromium only, except for release tags. tests/ci-selection.unit.mjs lists the neutral specs,
// so a new spec file must be classified there or here.
const WEBKIT_SPECS = [
  'tests/layout.spec.cjs',
  'tests/design-tokens.spec.cjs',
  'tests/target-spacing.spec.cjs',
  'tests/kept-draft.spec.cjs',
  'tests/project-panel.spec.cjs',
  'tests/welcome.spec.cjs',
  'tests/interaction.spec.cjs',
  'tests/canvas-view.spec.cjs',
  'tests/canvas-space.spec.cjs',
  'tests/drawing-tools.spec.cjs',
  'tests/drawing-paint-modes.spec.cjs',
  'tests/tool-keys.spec.cjs',
  'tests/editor.spec.cjs',
  'tests/builtin.spec.cjs',
  'tests/glyphs.spec.cjs',
  'tests/glyph-dock.spec.cjs',
  'tests/project-save.spec.cjs',
  'tests/project-naming.spec.cjs',
  'tests/download-actions.spec.cjs',
  'tests/ipad-channel.spec.cjs',
  'tests/download-preview.spec.cjs',
  'tests/video.spec.cjs',
  'tests/animation.spec.cjs',
  'tests/frames.spec.cjs',
  'tests/workspace.spec.cjs',
  'tests/phone-workspace.spec.cjs',
  'tests/menu-hit-targets.spec.cjs',
  'tests/shortcuts.spec.cjs',
  'tests/reference-overlay.spec.cjs',
  'tests/text-file.spec.cjs',
  'tests/machine-modes.spec.cjs',
  'tests/ui-theme.spec.cjs',
  'tests/screen-look.spec.cjs',
  'tests/command-sheet.spec.cjs',
  'tests/motion-monitor.spec.cjs',
  'tests/motion-tray.spec.cjs',
  'tests/effect-list.spec.cjs',
  'tests/animation-areas.spec.cjs',
  'tests/touch-gestures.spec.cjs',
  'tests/zoom-choices.spec.cjs',
  'tests/toggle-states.spec.cjs',
];
// Browser jobs as {project, shard, total, files} entries (files '' = whole suite).
// - Chromium desktop and Chromium at iPad sizes: every run; full mode uses 3 shards.
// - WebKit (iPad) on request (`ci: webkit` label, manual input, weekly schedule): the focused set, 2 shards.
// - WebKit for release tags (webkit: 'full'): the whole suite, 5 shards.
const CHROMIUM_PROJECTS = ['chromium', 'chromium-ipad', 'chromium-ipad-portrait'];
const WEBKIT_PROJECTS = ['ipad-touch', 'ipad-portrait'];
function browserMatrix(result, {webkit=false}={}) {
  const jobs = [];
  const add = (project, total, files) => {
    for (let shard = 1; shard <= total; shard++) jobs.push({project, shard, total, files});
  };
  for (const project of CHROMIUM_PROJECTS)
    add(project, result.mode === 'full' ? 3 : 1, result.mode === 'full' ? '' : result.specs.join(' '));
  if (webkit) for (const project of WEBKIT_PROJECTS) {
    if (webkit === 'full') add(project, 5, '');
    else add(project, 2, WEBKIT_SPECS.join(' '));
  }
  return jobs;
}

module.exports = {select, toolNeeds, mcpNeeded, desktopNeeded, viceNeeded, browserMatrix, FFMPEG_SPECS, PY65_SPECS, WEBKIT_SPECS};
if (require.main === module) {
  const files = fs.readFileSync(0,'utf8').split('\n').filter(Boolean);
  const result = select(files,{
    full:process.env.FULL_REQUEST==='true',
    motionOnly:process.env.MOTION_ONLY==='true',
    light:process.env.LIGHT_REQUEST==='true',
  });
  // WEBKIT_REQUEST: '' | 'focused' | 'full'.
  const webkit = process.env.WEBKIT_REQUEST === 'full' ? 'full' : process.env.WEBKIT_REQUEST === 'focused';
  const tools = toolNeeds(result);
  if (webkit && result.mode !== 'none') {
    const extra = toolNeeds(webkit === 'full' ? {mode:'full'} : {mode:'focused', specs:WEBKIT_SPECS});
    tools.ffmpeg ||= extra.ffmpeg; tools.py65 ||= extra.py65;
  }
  const mcp = mcpNeeded(files, {full:process.env.FULL_REQUEST==='true'});
  const desktop = desktopNeeded(files, {full:process.env.FULL_REQUEST==='true'});
  const vice = viceNeeded(files, {full:process.env.FULL_REQUEST==='true'});
  const out = process.env.GITHUB_OUTPUT;
  if (!out) throw new Error('GITHUB_OUTPUT is required');
  const matrix = browserMatrix(result, {webkit});
  fs.appendFileSync(out,`mode=${result.mode}\nspecs=${result.specs.join(' ')}\nffmpeg=${tools.ffmpeg}\npy65=${tools.py65}\nmcp=${mcp}\ndesktop=${desktop}\nvice=${vice}\nmatrix=${JSON.stringify(matrix)}\n`);
}
