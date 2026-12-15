import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from '../../../src/domain/model/Group.js';
import { Box } from '../../../src/plugins/box/Box.js';
import { BoxProvider } from '../../../src/plugins/box/BoxProvider.js';
import { setup } from './setup.js';

test('editing a downgraded group preserves metadata and a failed strict reload preserves history', async () => {
  const first = await setup();
  await first.run('create box n1 0 0 80 60 "title"');
  await first.run('save original.svg');
  const original = await first.store.read('original.svg');
  first.unload();
  await first.run('read original.svg');
  assert.ok(!(first.session.document.find('n1') instanceof Box));
  await first.run('delete n1-label');
  await first.run('save changed.svg');
  const edited = await first.store.read('changed.svg');
  assert.equal(await first.store.read('original.svg'),original);
  assert.match(edited,/data-kind="box"/);
  assert.match(edited,/id="n1-rect"/);
  assert.doesNotMatch(edited,/n1-label/);

  const {store,session,run} = await setup();
  store.seed('original.svg',original);
  store.seed('changed.svg',edited);
  await run('read original.svg');
  await run('set n1 fill red');
  await run('set n1 label "redo"');
  await run('undo');
  const before = session.document.toElement(), history = session.historyState, saved = session.saved;
  await assert.rejects(run('read changed.svg'),{message:'invalid box structure: n1'});
  assert.deepEqual(session.document.toElement(),before);
  assert.deepEqual(session.historyState,history);
  assert.equal(session.sourcePath,'original.svg');
  assert.equal(session.saved,saved);
  await run('redo');
  assert.equal(session.document.find('n1-label').textContent,'redo');
  await run('undo');
  await run('undo');
  assert.deepEqual(session.document.toElement(),saved);
});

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

test('SVG preserves nested box types, extra children, order, presentation and transforms', async () => {
  const { run, session, store, unload } = await setup();
  await run('create box outer 1 2 100 50 "A & B"');
  await run('create box inner 3 4 30 40 "中文" in outer');
  await run('create g extra in outer');
  await run('front outer-rect');
  await run('move outer 10 -3');
  await run('set inner-rect fill green');
  const expected = session.document.toElement();
  await run('save box.svg');
  assert.match(await store.read('box.svg'), /data-kind="box"/);
  await run('read box.svg');
  assert.deepEqual(session.document.toElement(), expected);
  for (const id of ['outer', 'inner']) assert.ok(session.document.find(id) instanceof Box);
  unload();
  await run('read box.svg');
  assert.deepEqual(session.document.toElement(), expected);
  for (const id of ['outer', 'inner']) {
    const shape = session.document.find(id);
    assert.ok(shape instanceof Group && !(shape instanceof Box));
    assert.equal(shape.canUngroup, true);
  }
});

test('bad box structure or duplicate ids reject the entire read without replacing the session', async () => {
  const { session, store, run } = await setup();
  await run('create g original');
  await run('save original.svg');
  await run('read original.svg');
  await run('move original 1 1');
  await run('undo');
  const before = session.document;
  const history = session.historyState;
  const rect = '<rect id="a-rect"/>';
  const text = '<text id="a-label">title</text>';
  for (const children of [rect, text, rect + '<g id="a-label"/>', '<rect id="other"/>' + text,
    '<g id="nested">' + rect + '</g>' + text, 'unexpected' + rect + text, rect + text + rect]) {
    store.seed('bad.svg', '<svg xmlns="http://www.w3.org/2000/svg"><g id="first"/>' +
      '<g id="a" data-kind="box">' + children + '</g></svg>');
    const expected = children === rect + text + rect ? /id already exists/ : /invalid box structure/;
    await assert.rejects(run('read bad.svg'), expected);
    assert.equal(session.document, before);
    assert.equal(session.sourcePath, 'original.svg');
    assert.deepEqual(session.historyState, history);
  }
  await run('redo');
  assert.equal(session.document.find('original').transform.isIdentity, false);
});
