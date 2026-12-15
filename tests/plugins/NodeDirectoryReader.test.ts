import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import dir from '../../src/plugins/dir/index.js';
import manifest from '../../src/plugins/dir/package.json' with { type: 'json' };
import { pluginSession } from '../support/pluginSession.js';

test('dir with Node adapter reads direct children only and recovers after missing cwd', async t => {
  const base = await mkdtemp(join(tmpdir(),'svg-dir-'));
  t.after(() => rm(base,{recursive:true,force:true}));
  const path = join(base,'work');
  const { registry, run } = pluginSession(path);
  await registry.install(manifest, dir);
  await assert.rejects(run('dir'), {message:'cannot read directory: ' + path});
  await mkdir(path);
  assert.equal(await run('dir'), '(empty directory)');
  await mkdir(join(path,'sub'));
  for (const file of ['sub/nested','a b','.hidden']) await writeFile(join(path,file),'');
  assert.equal(await run('dir'), '[DIR]  sub\n[FILE]  .hidden\n[FILE]  a b');
});
