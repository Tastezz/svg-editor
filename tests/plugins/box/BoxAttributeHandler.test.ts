import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from '../../../src/domain/model/Group.js';
import { Box } from '../../../src/plugins/box/Box.js';
import { BoxAttributeHandler } from '../../../src/plugins/box/BoxAttributeHandler.js';
import { BoxProvider } from '../../../src/plugins/box/BoxProvider.js';
import { setup } from './setup.js';

test('handler matches only box fill and label, even after a reorder', () => {
  const handler = new BoxAttributeHandler();
  const node = new BoxProvider().create('n', ['0','0','40','30','before']);
  assert.equal(handler.handles(new Group('plain'), 'fill'), false);
  assert.equal(handler.handles(node, 'stroke'), false);
  assert.ok(handler.handles(node, 'label') && handler.handles(node, 'fill'));
  node.insert(node.rectangle);
  handler.apply(node, 'fill', 'blue');
  handler.apply(node, 'label', 'after');
  assert.equal(node.caption.textContent, 'after');
  assert.equal(node.rectangle.attributes.fill, 'blue');
  assert.equal(node.caption.attributes.fill, undefined);
  assert.equal(node.attributes.fill, undefined);
});

test('each set creates one undo unit and redo restores the exact subtree', async () => {
  const { run, session } = await setup();
  await run('create box n 0 0 80 60 "before"');
  const initial = session.document.toElement();
  assert.equal(await run('set n fill #f5a623'), 'box#n fill propagated to n-rect');
  const colored = session.document.toElement();
  assert.equal(await run('set n label "after v2"'), 'box#n label updated: "after v2"');
  const edited = session.document.toElement();
  assert.equal(session.historyState.undo, 3);
  assert.equal(await run('undo'), 'undone: box#n label restored: "before"');
  assert.deepEqual(session.document.toElement(), colored);
  assert.equal(await run('undo'), 'undone: box#n fill restored: #4a90d9');
  assert.deepEqual(session.document.toElement(), initial);
  await run('redo');
  assert.deepEqual(session.document.toElement(), colored);
  await run('redo');
  assert.deepEqual(session.document.toElement(), edited);
  await run('undo');
  await run('set n stroke red');
  assert.equal(session.document.find('n').attributes.stroke, 'red');
  assert.equal(session.historyState.redo, 0);
});

test('ambiguous, unknown and partially applied attributes preserve document and redo', async () => {
  const { registry, run, session } = await setup();
  await run('create box n 0 0 80 60 "before"');
  await run('set n label "after"');
  await run('undo');
  const before = session.document.toElement();
  const history = session.historyState;
  await registry.install({ name: 'fault', contributes: { attributes: ['fault'] } }, {
    activate(context) {
      context.register('attributes', 'fault', {
        handles: (shape, key) => shape instanceof Box && (key === 'fill' || key === 'partial'),
        apply(shape) {
          assert.ok(shape instanceof Box);
          shape.rectangle.set('fill', 'red');
          throw new Error('partial update');
        }
      });
    }
  });
  for (const [key, error] of [['fill', /ambiguous attribute/], ['partial', /partial update/],
    ['unknown', /unknown attribute/]] as const) {
    await assert.rejects(run(`set n ${key} red`), error);
    assert.deepEqual(session.document.toElement(), before);
    assert.deepEqual(session.historyState, history);
  }
  await run('redo');
  assert.equal(session.document.find('n-label').textContent, 'after');
});
