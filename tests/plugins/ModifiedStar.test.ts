import { test } from 'node:test';
import assert from 'node:assert/strict';
import star from '../../src/plugins/modified-star/index.js';
import manifest from '../../src/plugins/modified-star/package.json' with { type: 'json' };
import { ModifiedStar } from '../../src/plugins/modified-star/ModifiedStar.js';
import { pluginSession } from '../support/pluginSession.js';

test('content comparison ignores attribute order but respects text, tag and paint order', () => {
  const marker = new ModifiedStar();
  const a = { tag:'text', attributes:{id:'a',fill:'red'}, text:'hello', children:[] };
  const b = { ...a, attributes:{fill:'red',id:'a'} };
  assert.equal(marker.label(a,b,false),'');
  for (const changed of [undefined, {...a,text:'bye'}, {...a,tag:'g'}, {...a,attributes:{id:'a'}}]) {
    assert.equal(marker.label(a,changed,false),'*');
  }
  const c = {...a,attributes:{id:'c'}};
  assert.equal(marker.label({...a,children:[a,c]}, {...a,children:[c,a]},true),'*');
});

test('edit, save, edit, failed save/read, undo to baseline, redo, save and reload', async () => {
  const { registry, run, store } = pluginSession();
  const unload = await registry.install(manifest, star);
  await run('init');
  assert.equal(await run('tree'),'svg (800x600)');
  await run('create g a');
  assert.equal(await run('tree'),'svg (800x600) *\n└── g#a *');
  await run('save a.svg');
  const clean = await run('tree');
  assert.equal(clean,'svg (800x600)\n└── g#a');
  await run('set a fill red');
  const dirty = await run('tree');
  assert.match(dirty!, /g#a.* \*$/);
  store.failWrites(true);
  await assert.rejects(run('save a.svg'), /cannot write/);
  await assert.rejects(run('read unknown.svg'));
  assert.equal(await run('tree'),dirty);
  await run('undo');
  assert.equal(await run('tree'),clean);
  await run('redo');
  assert.equal(await run('tree'),dirty);
  store.failWrites(false);
  await run('save b.svg');
  assert.doesNotMatch((await run('tree'))!, /\*/);
  await run('delete a');
  assert.equal(await run('tree'),'svg (800x600) *');
  await run('read a.svg');
  assert.equal(await run('tree'),clean);
  await run('canvas 100 200');
  assert.equal(await run('tree'),'svg (100x200) *\n└── g#a');
  unload();
  assert.equal(await run('tree'),'svg (100x200)\n└── g#a');
});

test('nested changes propagate to ancestors, including reorder, removal and reparenting', async () => {
  const { registry, run } = pluginSession();
  await registry.install(manifest, star);
  for (const line of ['init','create g outer','create g inner in outer','create rect r 1 2 3 4 in inner',
    'create text t 1 2 "Hi" in inner','create g sibling','save s.svg']) await run(line);
  const clean = await run('tree');
  for (const [line, count] of [['move r 1 2',4],['scale r 2',4],['set t text "Yo"',4],
    ['front r',3],['delete r',3],['addto sibling r',4]] as const) {
    await run(line);
    assert.equal((await run('tree'))!.match(/ \*$/gm)?.length,count,line);
    assert.match((await run('tree inner'))!, /^g#inner \*/);
    await run('undo');
    assert.equal(await run('tree'),clean);
  }
  await run('set t text "Yo"');
  await run('set t text "Hi"');
  assert.equal(await run('tree'),clean);
});

test('independent type label precedes the star and survives its removal', async () => {
  const { registry, run } = pluginSession();
  await registry.install({name:'label',contributes:{decorators:['type']}},{
    activate(ctx) { ctx.register('decorators','type',{label: n => n.attributes.id === 'sample' ? '(box)' : ''}); }
  });
  const unload = await registry.install(manifest, star);
  await run('init');
  await run('create g sample');
  assert.equal(await run('tree sample'),'g#sample (box) *');
  unload();
  assert.equal(await run('tree sample'),'g#sample (box)');
});
