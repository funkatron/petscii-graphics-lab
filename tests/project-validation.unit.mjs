import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateProject,normalizeAnimation,ANIMATION_CYCLES,MOTION_EFFECTS} from '../project-validation.js';

const base={format:'petscii-stencil-lab',version:3,columns:2,rows:2,grid:[160,'',0,64],selectedGlyph:160,colors:{ink:14,background:6}};

test('accepts minimal v3 project',()=>{validateProject(base)});

test('accepts optional projectName and rejects invalid values',()=>{
 assert.doesNotThrow(()=>validateProject({...base,projectName:'electric-raven'}));
 assert.throws(()=>validateProject({...base,projectName:123}),/Invalid project name/);
 assert.throws(()=>validateProject({...base,projectName:'...'}),/Invalid project name/);
});

test('a project saved with a screen look (before 0.62.0) still opens',()=>{
 for(const screen of ['none','monitor','tv','green','amber'])assert.doesNotThrow(()=>validateProject({...base,screen}));
});

test('each chip has its own display palette field, and an unknown palette is refused',()=>{
 assert.doesNotThrow(()=>validateProject({...base,palette:'mono',vdcPalette:'yellow',tedPalette:'yape-pal'}));
 for(const field of ['palette','vdcPalette','tedPalette'])assert.throws(()=>validateProject({...base,[field]:'sepia'}),/palette/i);
});

test('rejects legacy charset field',()=>{
 assert.throws(()=>validateProject({...base,charset:1}),/character sets/);
});

test('rejects invalid animation effect',()=>{
 assert.throws(()=>validateProject({...base,animation:{effect:'color-wave',seconds:2,scale:2,background:'dark'}}),/animation settings/);
});

test('animation cycle rates use the shared allowlist',()=>{
 const anim={effect:'replay',colorEffect:'none',seconds:2,scale:2,background:'dark'};
 assert.deepEqual(ANIMATION_CYCLES,[1,2,3,4,5,6,8,10,12,14,16]);
 for(const cycles of [3,10,14])assert.doesNotThrow(()=>validateProject({...base,animation:{...anim,motionCycles:cycles,colorCycles:cycles}}));
 for(const cycles of [7,17])assert.throws(()=>validateProject({...base,animation:{...anim,motionCycles:cycles}}),/animation settings/);
});

test('accepts animation scale up to 8 px/cell',()=>{
 assert.doesNotThrow(()=>validateProject({...base,animation:{effect:'replay',seconds:2,scale:8,background:'dark'}}));
 assert.throws(()=>validateProject({...base,animation:{effect:'replay',seconds:2,scale:16,background:'dark'}}),/animation settings/);
});

test('stacks backdrop with cell color and migrates legacy colorEffect field',()=>{
 const stacked={
  effect:'scroll-x',colorEffect:'color-wave',backgroundEffect:'field',
  seconds:2,scale:1,background:'dark',motionCycles:1,colorCycles:2,backgroundCycles:4,
  fieldRamp:'cycle',fieldDirection:'forward',fieldLead:1,
 };
 assert.doesNotThrow(()=>validateProject({...base,animation:stacked}));
 assert.throws(()=>validateProject({...base,animation:{...stacked,colorEffect:'field'}}),/animation settings/);
 const migrated=normalizeAnimation({effect:'parallax',colorEffect:'field',colorCycles:3,seconds:1,scale:1,background:'dark'});
 assert.equal(migrated.colorEffect,'none');
 assert.equal(migrated.backgroundEffect,'field');
 assert.equal(migrated.backgroundCycles,3);
});
test('accepts inverse as a color effect and migrates legacy motion inverse',()=>{
 assert.doesNotThrow(()=>validateProject({...base,animation:{effect:'none',colorEffect:'inverse',seconds:1,scale:1,background:'dark'}}));
 assert.doesNotThrow(()=>validateProject({...base,animation:{effect:'inverse',seconds:1,scale:1,background:'dark'}}));
 assert.deepEqual(
  normalizeAnimation({effect:'inverse',motionCycles:4,colorEffect:'none',seconds:1,scale:1,background:'dark'}),
  {effect:'none',colorEffect:'inverse',motionCycles:1,colorCycles:4,backgroundEffect:'none',backgroundCycles:1,seconds:1,scale:1,background:'dark'},
 );
 assert.deepEqual(
  normalizeAnimation({effect:'inverse',colorEffect:'color-glow',seconds:1,scale:1,background:'dark'}),
  {effect:'none',colorEffect:'color-glow',backgroundEffect:'none',backgroundCycles:1,seconds:1,scale:1,background:'dark'},
 );
});

test('wave motion accepts diagonal waveDirection',()=>{
 const anim={effect:'wave',colorEffect:'none',waveDirection:'up-right',seconds:1,scale:1,background:'dark'};
 assert.doesNotThrow(()=>validateProject({...base,animation:anim}));
 // Scroll uses scrollDirection, so only that one is held to its own choices.
 assert.throws(()=>validateProject({...base,animation:{...anim,scrollDirection:'up-left',effect:'scroll-x'}}),/animation settings/);
});

test('perspective floor horizon is a fraction of picture height',()=>{
 const anim={effect:'perspective-floor',seconds:2,scale:1,background:'dark'};
 for(const floorHorizon of [0,0.125,0.25,0.375,0.5])assert.doesNotThrow(()=>validateProject({...base,animation:{...anim,floorHorizon}}));
 assert.doesNotThrow(()=>validateProject({...base,animation:anim}));
 for(const floorHorizon of [0.2,1,'1/4',-1])assert.throws(()=>validateProject({...base,animation:{...anim,floorHorizon}}),/animation settings/);
});

test('missing machine validates inks against fallbackMachine',()=>{
 const tedInks={
  ...base,
  cellColors:[0,80,0,80],
  colors:{ink:0,background:80},
 };
 assert.throws(()=>validateProject(tedInks),/colors|cell/);
 assert.doesNotThrow(()=>validateProject(tedInks,{fallbackMachine:'plus4'}));
 assert.doesNotThrow(()=>validateProject(base));
});

test('a direction left over from Wave does not make another movement unreadable',()=>{
 const anim={seconds:2,scale:2,background:'dark'};
 const area={on:true,rows:['##','..']};
 for(const effect of MOTION_EFFECTS)assert.doesNotThrow(()=>validateProject({...base,animation:{...anim,effect,waveDirection:'down-right'}}),effect);
 assert.doesNotThrow(()=>validateProject({...base,animation:{...anim,effect:'wave',motionExtras:[{effect:'ripple',waveDirection:'down-right',area}]}}));
 assert.throws(()=>validateProject({...base,animation:{...anim,effect:'ripple',waveDirection:'sideways'}}),/animation settings/);
 // Diagonal wave does use the setting, and plays diagonals only.
 assert.throws(()=>validateProject({...base,animation:{...anim,effect:'diagonal-wave',waveDirection:'up'}}),/animation settings/);
});
