import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DirCommand } from '../../src/plugins/dir/DirCommand.js';
import { FakeDirectoryReader } from '../support/FakeDirectoryReader.js';
import { pluginSession } from '../support/pluginSession.js';

function setup() {
  const reader = new FakeDirectoryReader();
  const { registry, run } = pluginSession('startup path');
  registry.install({name:'fake-dir', contributes:{commands:['dir']}}, {
    activate(ctx) { ctx.register('commands','dir',new DirCommand(reader)); }
  });
  return { reader, run };
}

test('dir needs no document, filters special entries and sorts without mutating input', async () => {
  const { reader, run } = setup();
  await assert.rejects(run('dir x'), /usage: dir/);
  assert.deepEqual(reader.paths, []);
  assert.equal(await run('dir'), '(empty directory)');
  const entries = [{name:'z',kind:'file'}, {name:'b',kind:'directory'}, {name:'A',kind:'directory'},
    {name:'.x',kind:'file'}, {name:'link',kind:'other'}, {name:'.',kind:'directory'},
    {name:'..',kind:'directory'}, {name:'B',kind:'file'}, {name:'.d',kind:'directory'}] as const;
  const expected = '[DIR]  .d\n[DIR]  A\n[DIR]  b\n[FILE]  .x\n[FILE]  B\n[FILE]  z';
  reader.result = Object.freeze(entries);
  assert.equal(await run('dir'), expected);
  reader.result = [...entries].reverse();
  assert.equal(await run('dir'), expected);
});

test('dir uses startup cwd after save/read, preserves undo and redo on success and failure', async () => {
  const { reader, run } = setup();
  for (const line of ['init','save sub/a.svg','read sub/a.svg','create g g1']) await run(line);
  const tree = await run('tree');
  await run('dir');
  reader.result = new Error('EACCES');
  await assert.rejects(run('dir'), /^Error: cannot read directory: startup path$/);
  assert.equal(await run('tree'), tree);
  await run('undo');
  await assert.rejects(run('dir'), /cannot read directory/);
  reader.result = [];
  await run('dir');
  await run('redo');
  assert.equal(await run('tree'), tree);
  assert.deepEqual(reader.paths, Array(4).fill('startup path'));
});
