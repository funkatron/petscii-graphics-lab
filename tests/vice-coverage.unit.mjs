// Every native player has to be played on an emulated machine. The models in tests/*-emulate.py run no interrupts and
// no real ROM, so a player tested only there can still freeze on a real computer (it happened before 0.63.2).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
/** The names in `renderer: ...` of the exporters' diagnostics. */
const players=new Set(readdirSync(root).filter(name=>/^[a-z0-9-]+\.js$/.test(name))
 .flatMap(name=>[...read(name).matchAll(/renderer:([^,\n]+)/g)].flatMap(([,value])=>[...value.matchAll(/'([a-z0-9-]+)'/g)].map(([,player])=>player))));
const suites=readdirSync(new URL('tests/',root)).filter(name=>/^vice.*\.integration\.mjs$/.test(name)).map(name=>read('tests/'+name)).join('\n');

test('every native player is named in an emulator test',()=>{
 assert.ok(players.size>=16,`found ${players.size} players`);
 const missing=[...players].filter(player=>!suites.includes(`'${player}'`));
 assert.deepEqual(missing,[],'Add an emulator test that plays these and asserts diagnostics.renderer (docs/vice-validation.md)');
});

test('CI runs every emulator suite',()=>{
 const workflow=read('.github/workflows/ci.yml'),{scripts}=JSON.parse(read('package.json'));
 for(const script of Object.keys(scripts).filter(name=>name.startsWith('test:vice')))
  assert.match(workflow,new RegExp(`${script.replace('test:','')}\\b(?!:)`),script);
});
