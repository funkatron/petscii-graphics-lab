import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import selector from '../scripts/ci-select-tests.cjs';
const {select,toolNeeds,viceNeeded,browserMatrix,WEBKIT_SPECS}=selector;
test('documentation-only changes skip browser and unit jobs',()=>{
  assert.deepEqual(select(['README.md','docs/roadmap.md']),{mode:'none',specs:[]});
});
test('UI changes run a smoke check without unrelated animation exports',()=>{
  assert.deepEqual(select(['index.html']),{mode:'focused',specs:['tests/layout.spec.cjs','tests/6581-theme-screenshots.spec.cjs','tests/i18n.spec.cjs']});
  assert.deepEqual(select(['styles/editor.css','ui-themes.js']),{mode:'focused',specs:['tests/layout.spec.cjs','tests/6581-theme-screenshots.spec.cjs']});
});
test('Bonfire and solid-motion changes select their respective tests',()=>{
  assert.deepEqual(select(['bonfire.js','solid-motion.js']),{mode:'focused',specs:['tests/bonfire.spec.cjs','tests/solid-motion.spec.cjs']});
});
test('test-only changes run modified browser tests',()=>{
  assert.deepEqual(select(['tests/colors.spec.cjs']),{mode:'focused',specs:['tests/colors.spec.cjs']});
});
test('unknown source and security workflow changes never bypass checks',()=>{
  assert.ok(select(['c64-export.js']).specs.includes('tests/machine-modes.spec.cjs'));
  assert.ok(select(['plus4-export.js']).specs.includes('tests/machine-modes.spec.cjs'));
  for(const file of ['plus4-export.js','plus4-extra-export.js','tests/plus4-emulate.py'])assert.ok(select([file]).specs.includes('tests/c64-reu.spec.cjs'),file);
  assert.ok(select(['c128-vdc-shared.js']).specs.includes('tests/c64-reu.spec.cjs'));
  assert.ok(select(['c128-vdc-export.js']).specs.includes('tests/machine-modes.spec.cjs'));
  for(const file of ['native-memory.js','c64-export.js','c128-vdc-export.js','plus4-export.js'])assert.ok(select([file]).specs.includes('tests/frame-rate-standard.spec.cjs'),file);
  assert.deepEqual(select(['.github/workflows/security.yml']),{mode:'focused',specs:['tests/layout.spec.cjs']});
});
test('native players and their emulator tests start the VICE job',()=>{
  for(const file of ['c64-export.js','c64-backdrop-bands.js','c128-vdc-shared.js','plus4-export.js','native-memory.js','vdc-colors.js','animation-frames.js','tests/vice-session.mjs','tests/vice.integration.mjs','.github/workflows/ci.yml'])
    assert.equal(viceNeeded([file]),true,file);
  for(const file of ['index.html','docs/vice-validation.md','styles/editor.css','tests/layout.spec.cjs'])assert.equal(viceNeeded([file]),false,file);
  assert.equal(viceNeeded(['README.md'],{full:true}),true);
});
test('full validation overrides all other selections',()=>{
  assert.deepEqual(select(['README.md'],{full:true}),{mode:'full',specs:[]});
});
test('legacy motion-only label remains supported',()=>{
  const specs = select(['README.md'],{motionOnly:true}).specs;
  assert.ok(specs.includes('tests/solid-motion.spec.cjs'));
  assert.ok(specs.includes('tests/sine-scroll.spec.cjs'));
  assert.ok(specs.includes('tests/diagonal-scroll.spec.cjs'));
});

test('extracted shared modules select affected browser workflows',()=>{
  const animation=select(['animation-frames.js']).specs;
  for(const spec of ['tests/animation.spec.cjs','tests/intro-motion.spec.cjs','tests/depth-exports.spec.cjs'])
    assert.ok(animation.includes(spec),spec);
  assert.ok(select(['project-validation.js']).specs.includes('tests/c64-only.spec.cjs'));
  assert.ok(select(['pointer-stroke.js']).specs.includes('tests/layout.spec.cjs'));
  for(const module of ['typed-text.js','text-grid.js','glyph-families.js','c64-colors.js'])
    assert.ok(select([module]).specs.includes('tests/c64-only.spec.cjs'),module);
});

test('machine-mode modules select machine and theme browser workflows',()=>{
  for(const module of ['machine-modes.js','plus4-colors.js']){
    const specs=select([module]).specs;
    assert.ok(specs.includes('tests/machine-modes.spec.cjs'),module);
    assert.ok(specs.includes('tests/ui-theme.spec.cjs'),module);
  }
  assert.ok(select(['project-validation.js']).specs.includes('tests/machine-modes.spec.cjs'));
});

test('tool installs follow selected video and native specs',()=>{
  assert.deepEqual(toolNeeds(select(['README.md'])),{ffmpeg:false,py65:false});
  assert.deepEqual(toolNeeds(select(['index.html'])),{ffmpeg:false,py65:false});
  assert.equal(toolNeeds(select(['project-validation.js'])).ffmpeg,true);
  assert.equal(toolNeeds(select(['project-validation.js'])).py65,false);
  assert.equal(toolNeeds(select(['tests/video.spec.cjs'])).ffmpeg,true);
  assert.equal(toolNeeds(select(['tests/d64.spec.cjs'])).py65,true);
  assert.ok(select(['c64-reu-export.js']).specs.includes('tests/c64-reu.spec.cjs'));
  assert.equal(toolNeeds(select(['c64-reu-export.js'])).py65,true);
  assert.equal(toolNeeds(select(['tests/c64.spec.cjs'])).py65,true);
  assert.equal(toolNeeds(select(['tests/c64-procedural-playback.spec.cjs'])).py65,true);
  assert.equal(toolNeeds(select(['tests/unified.spec.cjs'])).py65,true);
  assert.equal(toolNeeds(select(['tests/diagonal-wave-longitudinal.spec.cjs'])).py65,true);
  assert.equal(toolNeeds(select(['tests/fine-scroll.spec.cjs'])).py65,true);
  assert.equal(toolNeeds(select(['tests/backdrop-bands.spec.cjs'])).py65,true);
  assert.ok(select(['animation-frames.js']).specs.includes('tests/diagonal-wave-longitudinal.spec.cjs'));
  assert.ok(select(['c64-fine-scroll.js']).specs.includes('tests/fine-scroll.spec.cjs'));
  assert.ok(select(['editor/help-popovers.js']).specs.includes('tests/cleanup.spec.cjs'));
  assert.ok(select(['c64-procedural-codegen.js']).specs.includes('tests/c64-procedural-playback.spec.cjs'));
  assert.deepEqual(toolNeeds(select(['README.md'],{full:true})),{ffmpeg:true,py65:true});
  assert.equal(toolNeeds(select(['README.md'],{motionOnly:true})).ffmpeg,true);
});

test('ci: light drops native and video suites but keeps animation coverage',()=>{
  const files=[
    'project-validation.js',
    'animation-frames.js',
    'index.html',
    'tests/animation.spec.cjs',
    'tests/c64.spec.cjs',
    'tests/unified.spec.cjs',
    'tests/cell-colors.spec.cjs',
  ];
  const light=select(files,{light:true});
  assert.equal(light.mode,'focused');
  assert.ok(light.specs.includes('tests/animation.spec.cjs'));
  assert.ok(light.specs.includes('tests/layout.spec.cjs'));
  assert.ok(!light.specs.includes('tests/c64.spec.cjs'));
  assert.ok(!light.specs.includes('tests/unified.spec.cjs'));
  assert.ok(!light.specs.includes('tests/animation-controls.spec.cjs'));
  assert.ok(!light.specs.includes('tests/cell-colors.spec.cjs'));
  assert.deepEqual(toolNeeds(light),{ffmpeg:false,py65:false});
});

test('MCP-only changes run the MCP job without browser checks',()=>{
  const {mcpNeeded}=selector;
  const files=['agents/petscii-preview/src/drawing.py','agents/petscii-preview/tests/test_drawing.py'];
  assert.deepEqual(select(files),{mode:'none',specs:[]});
  assert.equal(mcpNeeded(files),true);
  assert.equal(mcpNeeded(['agents/petscii-preview/README.md']),false);
  assert.equal(mcpNeeded(['project-validation.js']),true);
  assert.equal(mcpNeeded(['assets/ted-glyphs.svg']),true);
  assert.equal(mcpNeeded(['tests/colors.spec.cjs']),false);
  assert.equal(mcpNeeded(['README.md'],{full:true}),true);
});

const focused={mode:'focused',specs:['tests/layout.spec.cjs']},projects=jobs=>[...new Set(jobs.map(job=>job.project))];
test('every run covers Chromium desktop and Chromium at iPad sizes; WebKit only on request',()=>{
  const jobs=browserMatrix(focused);
  assert.deepEqual(projects(jobs),['chromium','chromium-ipad','chromium-ipad-portrait']);
  assert.ok(jobs.every(job=>job.shard===1&&job.total===1&&job.files==='tests/layout.spec.cjs'));
  assert.deepEqual(browserMatrix({mode:'full',specs:[]}).map(job=>[job.project,job.shard,job.total,job.files]).slice(0,3),[['chromium',1,3,''],['chromium',2,3,''],['chromium',3,3,'']]);
  assert.equal(browserMatrix({mode:'full',specs:[]}).length,9);
  // 'none' still yields a parseable matrix; the job itself is skipped.
  assert.ok(browserMatrix({mode:'none',specs:[]}).length>0);
});
test('requested WebKit runs the focused engine-sensitive set; release tags run the whole suite',()=>{
  for(const result of [focused,{mode:'full',specs:[]}]){
    const webkit=browserMatrix(result,{webkit:true}).filter(job=>job.project.startsWith('ipad'));
    assert.deepEqual(webkit.map(job=>[job.project,job.shard,job.total]),[['ipad-touch',1,2],['ipad-touch',2,2],['ipad-portrait',1,2],['ipad-portrait',2,2]]);
    assert.ok(webkit.every(job=>job.files===WEBKIT_SPECS.join(' ')));
  }
  const tag=browserMatrix({mode:'full',specs:[]},{webkit:'full'}).filter(job=>job.project.startsWith('ipad'));
  assert.equal(tag.length,10);
  assert.ok(tag.every(job=>job.total===5&&job.files===''));
});
// Specs whose results do not depend on the browser engine. A new spec file must be added here or
// to WEBKIT_SPECS in scripts/ci-select-tests.cjs.
const ENGINE_NEUTRAL_SPECS=[
  'tests/i18n.spec.cjs',
  'tests/animation-areas-native.spec.cjs',
  'tests/frame-rate-standard.spec.cjs',
  'tests/readiness-panel.spec.cjs',
  'tests/staged-app.spec.cjs',
  'tests/6581-theme-screenshots.spec.cjs',
  'tests/alphanumeric-entry.spec.cjs',
  'tests/animation-controls.spec.cjs',
  'tests/animation-glossary.spec.cjs',
  'tests/animation-layout.spec.cjs',
  'tests/backdrop-bands.spec.cjs',
  'tests/backdrop-parallax.spec.cjs',
  'tests/bonfire.spec.cjs',
  'tests/c64-canvas-preset.spec.cjs',
  'tests/c64-capacity.spec.cjs',
  'tests/c64-centering.spec.cjs',
  'tests/c64-decoder.spec.cjs',
  'tests/c64-kaleidoscope-player.spec.cjs',
  'tests/c64-melt-player.spec.cjs',
  'tests/c64-native.spec.cjs',
  'tests/c64-only.spec.cjs',
  'tests/c64-packed.spec.cjs',
  'tests/c64-paired.spec.cjs',
  'tests/c64-procedural-playback.spec.cjs',
  'tests/c64-reu.spec.cjs',
  'tests/c64-shared.spec.cjs',
  'tests/c64-timing-override.spec.cjs',
  'tests/c64.spec.cjs',
  'tests/cell-colors.spec.cjs',
  'tests/cleanup.spec.cjs',
  'tests/color-animation.spec.cjs',
  'tests/color-text.spec.cjs',
  'tests/colors.spec.cjs',
  'tests/column-wave.spec.cjs',
  'tests/composite.spec.cjs',
  'tests/cycles.spec.cjs',
  'tests/d64.spec.cjs',
  'tests/demoscene.spec.cjs',
  'tests/depth-exports.spec.cjs',
  'tests/depth-preview-pacing.spec.cjs',
  'tests/depth-surfaces.spec.cjs',
  'tests/depth-triage.spec.cjs',
  'tests/depth-waveform.spec.cjs',
  'tests/diagonal-scroll.spec.cjs',
  'tests/diagonal-wave-longitudinal.spec.cjs',
  'tests/diagonal-wave.spec.cjs',
  'tests/export-copy.spec.cjs',
  'tests/export-format-sync.spec.cjs',
  'tests/fine-scroll.spec.cjs',
  'tests/fld-blinds.spec.cjs',
  'tests/floor-horizon.spec.cjs',
  'tests/independent-rates.spec.cjs',
  'tests/intro-motion.spec.cjs',
  'tests/kaleidoscope.spec.cjs',
  'tests/life.spec.cjs',
  'tests/magic-replace.spec.cjs',
  'tests/one-place.spec.cjs',
  'tests/page-flip.spec.cjs',
  'tests/plasma.spec.cjs',
  'tests/preview-consistency.spec.cjs',
  'tests/project-defaults.spec.cjs',
  'tests/reassemble.spec.cjs',
  'tests/research-motion-capacity.spec.cjs',
  'tests/ripple.spec.cjs',
  'tests/screen-melt.spec.cjs',
  'tests/sine-scroll.spec.cjs',
  'tests/solid-block.spec.cjs',
  'tests/solid-motion.spec.cjs',
  'tests/space-warp.spec.cjs',
  'tests/stacked-backdrop.spec.cjs',
  'tests/status-feedback.spec.cjs',
  'tests/tool-options-visible.spec.cjs',
  'tests/unified.spec.cjs',
  'tests/wave-height.spec.cjs',
  'tests/wavelength.spec.cjs',
];
test('every browser spec is classified as WebKit-focused or engine-neutral',()=>{
  const all=fs.readdirSync(new URL('.',import.meta.url)).filter(name=>name.endsWith('.spec.cjs')).map(name=>'tests/'+name).sort();
  assert.deepEqual([...WEBKIT_SPECS,...ENGINE_NEUTRAL_SPECS].sort(),all);
  assert.equal(new Set([...WEBKIT_SPECS,...ENGINE_NEUTRAL_SPECS]).size,all.length);
});

test('app staging changes run the staged-app check',()=>{
  for(const file of ['scripts/stage-app.mjs','scripts/build-info-file.mjs','build-stamp.js'])
    assert.ok(select([file]).specs.includes('tests/staged-app.spec.cjs'),file);
});

test('changes to the save function run the download and save checks',()=>{
  for(const file of ['platform/save-file.js','editor/export-progress.js'])
    for(const spec of ['tests/download-actions.spec.cjs','tests/project-save.spec.cjs','tests/staged-app.spec.cjs'])
      assert.ok(select([file]).specs.includes(spec),file+' → '+spec);
});

test('the desktop shell, its staging and the shared helpers run the Electron smoke job',()=>{
  const {desktopNeeded}=selector;
  for(const file of ['apps/desktop/main.cjs','apps/desktop/tests/desktop-smoke.spec.cjs','scripts/stage-app.mjs','platform/save-file.js','tests/helpers.cjs','package-lock.json','.github/workflows/ci.yml'])
    assert.equal(desktopNeeded([file]),true,file);
  for(const file of ['apps/desktop/README.md','index.html','docs/app-builds.md'])
    assert.equal(desktopNeeded([file]),false,file);
  assert.equal(desktopNeeded(['README.md'],{full:true}),true);
});
