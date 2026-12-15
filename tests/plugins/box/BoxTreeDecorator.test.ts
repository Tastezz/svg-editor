import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from '../../../src/domain/model/Group.js';
import { BoxProvider } from '../../../src/plugins/box/BoxProvider.js';
import { BoxTreeDecorator } from '../../../src/plugins/box/BoxTreeDecorator.js';
import { setup } from './setup.js';

test('only marked non-root groups receive the box label', () => {
  const decorator = new BoxTreeDecorator();
  const node = new BoxProvider().create('n', ['0','0','40','30','a']).toElement();
  assert.equal(decorator.label(node, undefined, false), '(box)');
  assert.equal(decorator.label(node, node, true), '');
  assert.equal(decorator.label({ ...node, tag: 'rect' }, undefined, false), '');
  assert.equal(decorator.label(new Group('plain').toElement(), undefined, false), '');
});

test('tree composes labels in registration order and unload removes only box contributions', async () => {
  const { registry, run, unload } = await setup();
  await run('create g plain');
  await run('create box n 1 2 40 30 "title" in plain');
  const initial = await run('tree');
  assert.ok(initial);
  assert.match(initial, /g#n \(box\)$/m);
  assert.doesNotMatch(initial, /data-kind|g#plain \(box\)/);
  const removeStar = await registry.install({ name: 'stub', contributes: { decorators: ['star'] } }, {
    activate(context) {
      context.register('decorators', 'star', { label: () => '*' });
    }
  });
  assert.equal((await run('tree n'))?.split('\n')[0], 'g#n (box) *');
  unload();
  assert.equal((await run('tree n'))?.split('\n')[0], 'g#n *');
  removeStar();
  assert.equal((await run('tree n'))?.split('\n')[0], 'g#n');
});
