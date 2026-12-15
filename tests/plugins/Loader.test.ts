import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { EditorSession } from '../../src/application/EditorSession.js';
import { PluginLoader } from '../../src/host/PluginLoader.js';
import { createDispatcher, createRegistry } from '../../src/host/assemble.js';
import { MemoryDocumentStore } from '../support/MemoryDocumentStore.js';
import { MemoryDocumentCodec } from '../support/MemoryDocumentCodec.js';

async function setup(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(),'svg plugins '));
  t.after(() => rm(root,{recursive:true,force:true}));
  const path = join(root,'plugins.config.json');
  async function fixture(name: string, source: string, commands: string[] = [], installed = false) {
    const dir = installed ? join(root,'node_modules',name) : join(root,name);
    await mkdir(dir,{recursive:true});
    const manifest = {name,type:'module',main:'index.js',contributes:{commands}};
    await writeFile(join(dir,'package.json'),JSON.stringify(manifest));
    const file = join(dir,'index.js');
    await writeFile(file,source);
    return {manifest,file};
  }
  const config = (plugins: unknown[]) => writeFile(path,JSON.stringify({plugins}));
  return {root,path,fixture,config};
}

const echo = `class Echo {
  syntax = 'echo';
  document = false;
  constructor(options) { this.options = options; }
  run(args) { args.count(0); return this.options.message; }
}
export default { activate(ctx,options) { ctx.register('commands','echo',new Echo(options)); } };`;

function host() {
  const registry = createRegistry();
  const errors: string[] = [];
  const loader = new PluginLoader(registry,message => errors.push(message));
  const session = new EditorSession(new MemoryDocumentStore(),new MemoryDocumentCodec());
  return {registry,loader,errors,dispatcher:createDispatcher(session,registry)};
}

test('absolute paths and file URLs preserve spaces, Unicode, hash and percent characters', async t => {
  const {path,fixture,config} = await setup(t);
  const {file} = await fixture('目录 #100%',echo,['echo']);
  for (const module of [file,pathToFileURL(file).href]) {
    const {loader,errors,dispatcher} = host();
    await config([{module,options:{message:'ok'}}]);
    await loader.loadConfig(path);
    assert.deepEqual(errors,[]);
    assert.equal(await dispatcher.dispatch('echo'),'ok');
  }
});

test('only registry failures get duplicate or mismatch diagnostics in both assemblies', async t => {
  const {path,fixture,config} = await setup(t);
  const start = `export default {activate(ctx) {
    const cmd = {syntax:'temp',document:false,run(){return 'temp'}};
    ctx.register('commands','temp',cmd);`;
  const entries = [
    await fixture('real-duplicate',start + "ctx.register('commands','help',cmd);}}",['temp','help']),
    await fixture('real-mismatch',start + '}}',['other']),
    await fixture('fake-duplicate',start + "throw new Error('duplicate registration: unrelated');}}",['temp']),
    await fixture('fake-mismatch',start + "throw new Error('plugin manifest mismatch: unrelated');}}",['temp']),
    await fixture('good',echo,['echo'])
  ];
  const options = {message:'OK'};
  const a = host(), b = host();
  await config(entries.map(({manifest}) => ({module:'./' + manifest.name,options})));
  await a.loader.loadCode(await Promise.all(entries.map(async ({manifest,file}) =>
    ({manifest,plugin:(await import(pathToFileURL(file).href)).default,options}))));
  await b.loader.loadConfig(path);
  for (const {errors,registry,dispatcher} of [a,b]) {
    assert.deepEqual(errors,[
      'error: duplicate registration: commands/help',
      'error: plugin manifest mismatch: real-mismatch (declared: commands/other, registered: commands/temp)',
      'error: plugin failed to activate: fake-duplicate (duplicate registration: unrelated)',
      'error: plugin failed to activate: fake-mismatch (plugin manifest mismatch: unrelated)'
    ]);
    assert.equal(registry.get('commands','temp'),undefined);
    assert.match((await dispatcher.dispatch('help'))!,/^echo$/m);
    assert.equal(await dispatcher.dispatch('echo'),'OK');
  }
});

test('config resolves ESM import-only and conditional subpaths from its own directory', async t => {
  const {root,path,fixture,config} = await setup(t);
  const options = {message:'import branch'};
  for (const [name,subpath] of [['import-only',''],['@sample/dual','/feature']] as const) {
    const {manifest,file} = await fixture(name,echo,['echo'],true);
    const exports = subpath
      ? {'./feature':{require:'./wrong.cjs',import:'./index.js'}}
      : {import:'./index.js'};
    await writeFile(join(root,'node_modules',name,'package.json'), JSON.stringify({...manifest,exports}));
    await config([{module:name + subpath,options}]);
    const a = host(), b = host();
    await a.loader.loadCode([{manifest,plugin:(await import(pathToFileURL(file).href)).default,options}]);
    await b.loader.loadConfig(path);
    assert.deepEqual([...a.errors,...b.errors],[]);
    assert.equal(await b.dispatcher.dispatch('echo'),options.message);
    assert.equal(await a.dispatcher.dispatch('help'),await b.dispatcher.dispatch('help'));
  }
});

test('a missing package differs from a missing ESM dependency and later relative plugins run', async t => {
  const {root,path,fixture,config} = await setup(t);
  const {manifest} = await fixture('broken-esm',"import './absent.js';" + echo,['echo'],true);
  await writeFile(join(root,'node_modules','broken-esm','package.json'),
    JSON.stringify({...manifest,exports:{import:'./index.js'}}));
  await fixture('relative',echo,['echo']);
  await config([{module:'missing-package-lab1'},{module:'broken-esm'},
    {module:'./relative',options:{message:'loaded after failure'}}]);
  const {loader,dispatcher,errors} = host();
  await loader.loadConfig(path);
  assert.equal(errors.length,2);
  assert.equal(errors[0],'error: plugin not found: missing-package-lab1');
  assert.match(errors[1]!,/^error: plugin failed to activate: broken-esm \(.*absent\.js/);
  assert.equal(await dispatcher.dispatch('echo'),'loaded after failure');
});

test('code and config load the same class, options, help and output bytes', async t => {
  const {path,fixture,config} = await setup(t);
  const {manifest,file} = await fixture('example',echo,['echo'],true);
  const options = {message:'你好'};
  await config([{module:'not-installed',enabled:false},{module:'example',options}]);
  const a = host(), b = host();
  await a.loader.loadCode([{plugin:(await import(pathToFileURL(file).href)).default,manifest,options}]);
  await b.loader.loadConfig(path);
  assert.deepEqual([...a.errors,...b.errors],[]);
  for (const input of ['help','echo','init','tree']) {
    assert.deepEqual(Buffer.from((await a.dispatcher.dispatch(input))!),Buffer.from((await b.dispatcher.dispatch(input))!));
  }
  assert.equal(await b.dispatcher.dispatch('echo'),'你好');
  b.loader.unload();
  await assert.rejects(b.dispatcher.dispatch('echo'),/unknown command/);
  assert.ok(b.registry.get('commands','help'));
  await b.loader.loadConfig(path);
  assert.equal(await b.dispatcher.dispatch('echo'),'你好');
});

test('loader reports four failure contracts, dependency errors and duplicates, rolls back and continues', async t => {
  const {path,fixture,config} = await setup(t);
  await fixture('empty','export const enabled=true;');
  await fixture('dependency',"import './missing.js';");
  await fixture('mismatch',echo,['other']);
  const start = "export default {async activate(ctx) {ctx.register('commands','echo',{syntax:'echo',document:false,run(){return '';}});";
  await fixture('broken',start+"throw new Error('boom');}}",['echo']);
  await fixture('duplicate',start+"ctx.register('commands','help',{syntax:'help',document:false,run(){return '';}});}}",['echo','help']);
  await fixture('good',echo,['echo']);
  await config(['missing','empty','dependency','mismatch','broken','duplicate','good'].map(name =>
    ({module:'./'+name,options:{message:'OK'}})));
  const result = spawnSync(process.execPath,['dist/src/main.js','--config',path],
    {input:'echo\ninit\ntree\n',encoding:'utf8'});
  assert.equal(result.status,0);
  assert.match(result.stdout,/OK\ncanvas 800x600 created\nsvg \(800x600\)/);
  const lines = result.stderr.trim().split('\n');
  assert.equal(lines[0],'error: plugin not found: ./missing');
  assert.equal(lines[1],'error: plugin has no default export: ./empty');
  assert.match(lines[2]!,/^error: plugin failed to activate: dependency /);
  assert.deepEqual(lines.slice(3),[
    'error: plugin manifest mismatch: mismatch (declared: commands/other, registered: commands/echo)',
    'error: plugin failed to activate: broken (boom)',
    'error: duplicate registration: commands/help'
  ]);
});

test('invalid JSON and invalid entries reject the entire config before loading', async t => {
  const {path,fixture,config} = await setup(t);
  await fixture('good',echo,['echo']);
  const {loader,errors,registry} = host();
  await writeFile(path,'{');
  await loader.loadConfig(path);
  await config([{module:'./good'},{module:'x',enabled:'no'}]);
  await loader.loadConfig(path);
  assert.deepEqual(errors,['error: invalid plugin config','error: invalid plugin config']);
  assert.equal(registry.get('commands','echo'),undefined);
  assert.ok(registry.get('commands','help'));
});

test('two async activations cannot overwrite registrations; late registration and stale disposal are harmless', async () => {
  const {registry} = host();
  const command = {syntax:'check',document:false,run:() => 'ok'};
  const manifest = {name:'test',contributes:{commands:['check']}};
  let late: () => void;
  const first = registry.install(manifest,{async activate(ctx) {
    late = () => ctx.register('commands','check',command);
    late();
    await Promise.resolve();
  }});
  const plugin = {activate(ctx: import('../../src/application/ports/Extensions.js').PluginContext) {
    ctx.register('commands','check',command);
  }};
  const dispose = await registry.install(manifest,plugin);
  await assert.rejects(Promise.resolve(first),/duplicate registration/);
  assert.throws(late!,/closed/);
  dispose();
  await registry.install(manifest,plugin);
  dispose();
  assert.equal(registry.get('commands','check'),command);
});

test('both loaders isolate thrown values, discard partial registrations and continue', async t => {
  const {path,fixture,config} = await setup(t);
  const cases = [
    ["new Error('ordinary')", 'ordinary'],
    ["'text failure'", 'text failure'],
    ['null', 'null'],
    ['Object.create(null)', 'unknown error'],
    ["new Proxy({}, { getPrototypeOf() { throw 'nested'; } })", 'unknown error']
  ] as const;
  const entries = [];
  for (const [index, [expression]] of cases.entries()) {
    const source = `export default { activate(ctx) {
      ctx.register('commands','partial',{syntax:'partial',document:false,run(){return ''}});
      throw ${expression};
    }};`;
    entries.push(await fixture('fail' + index,source,['partial']));
  }
  entries.push(await fixture('good',echo,['echo']));
  const options = {message:'still running'};
  await config(entries.map(({manifest}) => ({module:'./' + manifest.name,options})));
  const a = host(), b = host();
  await a.loader.loadCode(await Promise.all(entries.map(async ({manifest,file}) =>
    ({manifest,plugin:(await import(pathToFileURL(file).href)).default,options}))));
  await b.loader.loadConfig(path);
  for (const {registry,dispatcher,errors} of [a,b]) {
    assert.deepEqual(errors,cases.map(([,reason],i) => `error: plugin failed to activate: fail${i} (${reason})`));
    assert.equal(registry.get('commands','partial'),undefined);
    assert.equal(await dispatcher.dispatch('echo'),'still running');
    assert.ok(registry.get('commands','help'));
  }
});
