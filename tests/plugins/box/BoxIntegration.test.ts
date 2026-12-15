import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Box } from '../../../src/plugins/box/Box.js';
import { setup } from './setup.js';

test('CLI loads the box package and replays §6.1 B with a readable eight-element SVG', async context => {
  const cwd = mkdtempSync(join(tmpdir(), 'svg-box-'));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  const result = spawnSync(process.execPath, [
    resolve('dist/src/main.js'), '--config', resolve('examples/box.config.json')
  ], { cwd, input: readFileSync('examples/flowchart-box.commands'), encoding: 'utf8' });
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0);
  assert.match(result.stdout, /box#n2 fill propagated to n2-rect/);
  assert.match(result.stdout, /box#n2 label updated: "处理数据 v2"/);
  assert.match(result.stdout, /box#n2 label restored: "处理数据"/);
  assert.match(result.stdout, /saved to flowchart-box\.svg \(8 elements\)/);
  assert.equal(result.stdout.match(/\(box\)/g)?.length, 2);
  const { store, session, run } = await setup();
  store.seed('saved.svg', readFileSync(join(cwd, 'flowchart-box.svg'), 'utf8'));
  await run('read saved.svg');
  assert.equal(session.document.size, 8);
  const flowchart = session.document.container('flowchart');
  assert.deepEqual(flowchart.children.map(child => child.id), ['n1', 'n2', 'arrow1']);
  const second = session.document.find('n2');
  assert.ok(second instanceof Box);
  assert.ok(second.transform.isIdentity);
  assert.equal(second.rectangle.attributes.fill, '#f5a623');
  assert.equal(second.caption.textContent, '处理数据');
  assert.equal(second.caption.attributes.x, '540');
  assert.equal(second.caption.attributes.y, '135');
});

test('subtree edits restore box identity, transforms, child order and id registration', async () => {
  const { run, session } = await setup();
  await run('create box n 0 0 100 60 "start"');
  await run('create box sub 0 0 20 20 "child" in n');
  await run('front n-rect');
  await run('back n-label');
  const before = session.document.toElement();
  await run('move n 10 20');
  assert.equal(session.document.find('sub-label').worldTransform().toString(), 'matrix(1 0 0 1 10 20)');
  await run('undo');
  assert.deepEqual(session.document.toElement(), before);
  await run('redo');
  await run('scale n 2');
  assert.equal(session.document.find('sub-rect').attributes.width, '40');
  const scaled = session.document.toElement();
  await run('delete n');
  assert.equal(session.document.size, 0);
  await run('undo');
  assert.deepEqual(session.document.toElement(), scaled);
  const inner = session.document.find('sub');
  assert.ok(inner instanceof Box);
  assert.equal(inner.caption, session.document.find('sub-label'));
  await run('redo');
  assert.equal(session.document.has('sub-label'), false);
});

test('protected children cannot be stolen even after a partial group edit', async () => {
  const { run, session } = await setup();
  await run('create g outside');
  await run('create box n 0 0 80 60 "title"');
  await run('move n 1 2');
  await run('undo');
  const before = session.document.toElement();
  const history = session.historyState;
  for (const command of ['delete n-label', 'addto outside n-rect', 'group stolen outside n-label', 'ungroup n']) {
    const message = command === 'ungroup n' ? 'cannot ungroup composite shape: n'
      : 'cannot detach box component: ' + command.split(' ').at(-1);
    await assert.rejects(run(command), { message });
    assert.deepEqual(session.document.toElement(), before);
    assert.deepEqual(session.historyState, history);
    session.document.validate();
  }
  await run('redo');
  assert.equal(session.document.find('n').transform.isIdentity, false);
});

test('both assemblies refuse composite ungroup but still ungroup nested ordinary groups', () => {
  const input = ['init','create g outer','create g inner in outer',
    'create box n1 0 0 80 60 "title" in inner','ungroup n1','ungroup inner','stats','tree',''].join('\n');
  for (const args of [['dist/src/host/b-cli.js'], ['dist/src/main.js','--config','plugins.config.json']]) {
    const result = spawnSync(process.execPath, args, {input,encoding:'utf8'});
    assert.equal(result.status,0);
    assert.equal(result.stderr,'error: cannot ungroup composite shape: n1\n');
    assert.match(result.stdout,/^g#inner ungrouped$/m);
    assert.match(result.stdout,/^rect: 1  text: 1  \(total 2, containers 2\)$/m);
    assert.match(result.stdout,/g#n1 \(box\) \*/);
  }
});
