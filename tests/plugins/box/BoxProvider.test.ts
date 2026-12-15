import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box } from '../../../src/plugins/box/Box.js';
import { BoxProvider } from '../../../src/plugins/box/BoxProvider.js';
import { setup } from './setup.js';

test('provider builds the template independently and rejects invalid arguments', () => {
  const provider = new BoxProvider();
  const node = provider.create('n1', ['120', '100', '160', '60', '开始']);
  assert.equal(node.rectangle.attributes.fill, '#4a90d9');
  assert.deepEqual(node.caption.attributes, { id: 'n1-label', x: '140', y: '135' });
  assert.equal(node.caption.textContent, '开始');
  assert.equal(provider.create('n2', ['0', '10', '40', '80', '']).caption.attributes.y, '55');
  for (const args of [[], ['0','0','1','1'], ['nan','0','1','1','a'], ['0','0','1','-1','b']]) {
    assert.throws(() => provider.create('bad', args));
  }
});

test('registered box supports in, nested boxes and quoted titles', async () => {
  const { run, session } = await setup();
  await run('create g scene');
  assert.equal(await run('create box n1 0 0 50 30 "in" in scene'),
    'box#n1 created (g#n1 + rect#n1-rect + text#n1-label) in g#scene');
  await run('create box n2 0 0 10 10 "开始 v2" in n1');
  const nested = session.document.find('n2');
  assert.ok(nested instanceof Box);
  assert.equal(nested.caption.textContent, '开始 v2');
  assert.equal(nested.parent?.id, 'n1');
  assert.equal(session.document.size, 7);
});

test('any conflicting id rejects the complete new subtree without recording history', async () => {
  for (const id of ['n1', 'n1-rect', 'n1-label']) {
    const { run, session } = await setup();
    await run('create g ' + id);
    const before = session.document;
    const history = session.historyState;
    await assert.rejects(run('create box n1 0 0 100 60 "start"'), /id already exists/);
    assert.equal(session.document, before);
    assert.equal(session.document.size, 1);
    assert.deepEqual(session.historyState, history);
  }
});
