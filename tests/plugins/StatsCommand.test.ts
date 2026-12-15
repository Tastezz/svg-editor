import { test } from 'node:test';
import assert from 'node:assert/strict';
import stats from '../../src/plugins/stats/index.js';
import manifest from '../../src/plugins/stats/package.json' with { type: 'json' };
import { pluginSession } from '../support/pluginSession.js';
import { Group } from '../../src/domain/model/Group.js';
import { Rect } from '../../src/domain/model/Rect.js';
import { Text } from '../../src/domain/model/Text.js';

test('stats discovers leaves supplied by an independent compound provider', async () => {
  const { registry, run } = pluginSession();
  await registry.install(manifest, stats);
  await registry.install({name:'sample',contributes:{shapes:['sample']}}, {
    activate(ctx) {
      ctx.register('shapes','sample',{
        syntax:'sample', svgTag:'g',
        create(id) {
          const group = new Group(id);
          group.insert(new Rect(id + '-frame',0,0,2,3));
          group.insert(new Text(id + '-label',1,1,'test'));
          return group;
        },
        read() { throw new Error('creation-only fixture'); }
      });
    }
  });
  await run('init');
  await run('create line l 0 0 1 1');
  assert.equal(await run('stats'),'line: 1  (total 1, containers 0)');
  await run('create sample s');
  await run('create ellipse e 0 0 2 3');
  assert.equal(await run('stats'),'line: 1  rect: 1  text: 1  ellipse: 1  (total 4, containers 1)');
});

test('stats excludes canvas, counts empty groups and checks arity', async () => {
  const { registry, run } = pluginSession();
  await registry.install(manifest, stats);
  await assert.rejects(run('stats'), /document/);
  await run('init');
  await assert.rejects(run('stats extra'), /usage: stats/);
  assert.equal(await run('stats'), '(total 0, containers 0)');
  await run('create g empty');
  assert.equal(await run('stats'), '(total 0, containers 1)');
});

test('stats counts nested compound leaves in DFS order and preserves undo and redo', async () => {
  const { registry, run } = pluginSession();
  await registry.install(manifest, stats);
  for (const line of ['init','create rect r 1 2 3 4','create text t 1 2 "Hi"','group compound r t',
    'create g empty','group outer compound empty','create circle c 2 3 4','create rect last 2 3 4 5']) await run(line);
  const tree = await run('tree');
  assert.equal(await run('stats'), 'rect: 2  text: 1  circle: 1  (total 4, containers 3)');
  assert.equal(await run('tree'), tree);
  await run('undo');
  assert.equal(await run('stats'), 'rect: 1  text: 1  circle: 1  (total 3, containers 3)');
  await run('redo');
  assert.equal(await run('tree'), tree);
});
