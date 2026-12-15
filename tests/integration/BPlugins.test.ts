import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PluginLoader } from '../../src/host/PluginLoader.js';
import { pluginSession } from '../support/pluginSession.js';
import { Readable, PassThrough } from 'node:stream';
import { Repl } from '../../src/cli/Repl.js';

const main = resolve('dist/src/main.js');
const code = [resolve('dist/src/host/b-cli.js')];
const config = [main, '--config', resolve('plugins.config.json')];

test('REPL reports a real directory failure once, keeps dirty state and accepts undo/redo', async t => {
  const base = mkdtempSync(join(tmpdir(),'svg-missing-'));
  t.after(() => rmSync(base,{recursive:true,force:true}));
  const cwd = join(base,'missing');
  const {registry,dispatcher} = pluginSession(cwd);
  const loader = new PluginLoader(registry, message => assert.fail(message));
  await loader.loadConfig('plugins.config.json');
  const input = Readable.from(['init\ncreate g a\ntree\ndir\ntree\nundo\ndir\nredo\ntree\n']);
  const output = new PassThrough(), errors = new PassThrough();
  await new Repl(dispatcher,input,output,errors,false).run();
  assert.equal(errors.read().toString(), ('error: cannot read directory: ' + cwd + '\n').repeat(2));
  assert.equal(output.read().toString().split('svg (800x600) *\n└── g#a *\n').length - 1,3);
});

function execute(args: string[], cwd: string, input: Buffer | string) {
  const result = spawnSync(process.execPath, args, { cwd, input });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr.toString());
  return { stdout: result.stdout, stderr: result.stderr };
}

test('fixed directory: code and config produce identical bytes including usage errors', t => {
  const cwd = mkdtempSync(join(tmpdir(),'svg-queries-'));
  t.after(() => rmSync(cwd,{recursive:true,force:true}));
  mkdirSync(join(cwd,'folder'));
  writeFileSync(join(cwd,'.hidden'),'');
  const path = 'tests/fixtures/b/queries';
  const input = readFileSync(path + '.commands');
  const expected = {stdout:readFileSync(path + '.stdout'),stderr:readFileSync(path + '.stderr')};
  for (const args of [code, config]) assert.deepEqual(execute(args,cwd,input),expected);
});

test('same initial directory and session produce identical streams and saved SVG', t => {
  const cwd = mkdtempSync(join(tmpdir(),'svg-save-'));
  t.after(() => rmSync(cwd,{recursive:true,force:true}));
  const input = readFileSync('tests/fixtures/b/save.commands');
  const file = join(cwd,'output.svg');
  const results = [code, config].map(args => {
    const streams = execute(args,cwd,input);
    assert.equal(streams.stderr.length,0);
    const svg = readFileSync(file);
    assert.match(svg.toString(), /fill="red"/);
    rmSync(file);
    return { ...streams, svg };
  });
  assert.deepEqual(results[0],results[1]);
});

test('individual config switches control help, dispatch, labels and exact unknown errors', t => {
  const base = mkdtempSync(join(tmpdir(),'svg-switch-'));
  t.after(() => rmSync(base,{recursive:true,force:true}));
  const path = join(base,'plugins.json');
  const cwd = join(base,'empty');
  mkdirSync(cwd);
  const names = ['stats','dir','modified-star'];
  for (const enabled of [[], ...names.map(name => [name]), names]) {
    const plugins = names.map(name => ({module:resolve('dist/src/plugins',name),enabled:enabled.includes(name)}));
    writeFileSync(path,JSON.stringify({plugins}));
    const input = 'help\ninit\ncreate g a\nstats\ndir\ntree\n';
    const result = execute([main,'--config',path],cwd,input);
    const lines = result.stdout.toString().split('\n');
    for (const name of ['stats','dir']) assert.equal(lines.includes(name),enabled.includes(name));
    assert.equal(lines.includes('└── g#a *'),enabled.includes('modified-star'));
    assert.equal(lines.includes('(empty directory)'),enabled.includes('dir'));
    assert.equal(lines.includes('(total 0, containers 1)'),enabled.includes('stats'));
    assert.equal(result.stderr.toString(), ['stats','dir'].filter(name => !enabled.includes(name))
      .map(name => 'error: unknown command: ' + name + '\n').join(''));
    const disabled = ['box', ...names.filter(name => !enabled.includes(name))];
    assert.deepEqual(result,execute([...code, ...disabled.map(name => '--disable=' + name)],cwd,input));
    if (!enabled.length) assert.deepEqual(result,execute([main,'--code'],cwd,input));
  }
});

test('unloading and reloading B restores original help and tree without losing edits', async () => {
  const {registry,run} = pluginSession();
  const errors: string[] = [];
  const loader = new PluginLoader(registry,message => errors.push(message));
  await run('init');
  await run('create g sample');
  const help = await run('help'), tree = await run('tree');
  for (let i = 0; i < 2; i++) {
    await loader.loadConfig('plugins.config.json');
    assert.deepEqual(errors,[]);
    assert.equal(await run('stats'),'(total 0, containers 1)');
    assert.match((await run('tree'))!, /sample \*$/);
    loader.unload();
    assert.equal(await run('help'),help);
    assert.equal(await run('tree'),tree);
  }
});
