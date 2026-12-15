import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PluginLoader } from '../../src/host/PluginLoader.js';
import { Box } from '../../src/plugins/box/Box.js';
import { pluginSession } from '../support/pluginSession.js';

const code = [resolve('dist/src/host/b-cli.js')];
const config = [resolve('dist/src/main.js'), '--config', resolve('plugins.config.json')];
const create = 'create box n1 120 100 160 60 "开始"';
const one = 'rect: 1  text: 1  (total 2, containers 1)';

async function setup(cwd?: string) {
  const app = pluginSession(cwd);
  const failures: string[] = [];
  await new PluginLoader(app.registry, message => failures.push(message)).loadConfig('plugins.config.json');
  assert.deepEqual(failures, []);
  await app.run('init');
  await app.run(create);
  return app;
}

test('real box: nested DFS, empty group, sibling order and SVG round-trip', async () => {
  const {run,session} = await setup();
  assert.equal(await run('stats'),one);
  await run('create g empty in n1');
  await run('create box inner 1 2 3 4 "sub" in n1');
  await run('create circle c 1 2 3 in inner');
  await run('create line line1 0 0 1 1');
  await run('group root n1 line1');
  const expected = 'rect: 2  text: 2  circle: 1  line: 1  (total 6, containers 4)';
  assert.equal(await run('stats'),expected);
  await run('save nested.svg');
  await run('back line1');
  assert.equal(await run('stats'),'line: 1  rect: 2  text: 2  circle: 1  (total 6, containers 4)');
  await run('read nested.svg');
  assert.ok(session.document.find('inner') instanceof Box);
  assert.equal(await run('stats'),expected);
  await run('set inner label "changed"');
  const tree = (await run('tree'))!;
  assert.match(tree,/g#n1 \(box\) \*/);
  assert.match(tree,/g#inner \(box\) \*/);
  assert.equal(tree.match(/ \*$/gm)?.length,5);
});

test('box edits change only the target child, are atomic and retain redo after draft failure', async () => {
  const {registry,run,session} = await setup();
  const snapshot = () => session.document.toElement();
  await run('save base.svg');
  const original = snapshot();
  const summary = await run('show n1');
  await run('set n1 fill #f5a623');
  const colored = snapshot();
  assert.equal(session.document.find('n1-rect').attributes.fill,'#f5a623');
  assert.deepEqual(colored.children[0]!.children[1],original.children[0]!.children[1]);
  await run('undo');
  assert.deepEqual(snapshot(),original);
  await run('redo');
  assert.deepEqual(snapshot(),colored);
  await run('set n1 label "处理数据"');
  const labeled = snapshot();
  assert.equal(session.document.find('n1-label').textContent,'处理数据');
  assert.deepEqual(labeled.children[0]!.children[0],colored.children[0]!.children[0]);
  assert.equal(await run('show n1'),summary);
  await run('undo');
  assert.deepEqual(snapshot(),colored);
  await registry.install({name:'probe',contributes:{attributes:['probe']}},{
    activate(ctx) {
      ctx.register('attributes','probe',{
        handles: (target,key) => target instanceof Box && key === 'probe',
        apply(target) {
          target.children[0]!.set('fill','blue');
          throw new Error('draft interrupted');
        }
      });
    }
  });
  await assert.rejects(run('set n1 probe x'), /draft interrupted/);
  await assert.rejects(run('set n1 unknown x'), /unknown attribute: unknown/);
  assert.deepEqual(snapshot(),colored);
  await run('redo');
  assert.deepEqual(snapshot(),labeled);
  await run('create rect plain 0 0 1 1');
  await run('set plain fill blue');
  assert.equal(session.document.find('plain').attributes.fill,'blue');
});

test('box labels survive save, undo, reorder, delete and reload with correct stars', async () => {
  const {run} = await setup();
  assert.match((await run('tree'))!, /g#n1 \(box\) \*/);
  await run('save state.svg');
  const clean = await run('tree');
  assert.match(clean!,/g#n1 \(box\)$/m);
  assert.doesNotMatch(clean!,/\*/);
  for (const line of ['set n1 label "处理数据"','set n1 fill red','front n1-rect','delete n1']) {
    await run(line);
    const dirty = await run('tree');
    assert.match(dirty!,/^svg .* \*$/m);
    if (line === 'delete n1') assert.doesNotMatch(dirty!,/n1/);
    else assert.match(dirty!,/g#n1 \(box\) \*/);
    await run('undo');
    assert.equal(await run('tree'),clean);
    await run('redo');
    assert.equal(await run('tree'),dirty);
    await run('read state.svg');
    assert.equal(await run('tree'),clean);
  }
});

test('fixed real cwd with in-memory SVG: dir preserves box history before and after I/O', async t => {
  const cwd = mkdtempSync(join(tmpdir(),'phase2-dir-'));
  t.after(() => rmSync(cwd,{recursive:true,force:true}));
  mkdirSync(join(cwd,'docs'));
  writeFileSync(join(cwd,'.env'),'');
  const {run} = await setup(cwd);
  for (const line of ['create rect r1 10 10 100 50 red','save sub/test.svg','read sub/test.svg','set n1 fill red','undo','redo']) {
    await run(line);
    const tree = await run('tree');
    assert.equal(await run('dir'),'[DIR]  docs\n[FILE]  .env');
    assert.equal(await run('tree'),tree);
  }
  assert.match((await run('tree'))!,/g#n1 \(box\) \*/);
});

function cli(args: string[], cwd: string, input: string) {
  const result = spawnSync(process.execPath,args,{cwd,input});
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stderr.toString());
  return { stdout:result.stdout, stderr:result.stderr };
}

test('both full assemblies replay §6.1 B with identical stdout, stderr and SVG bytes', t => {
  const cwd = mkdtempSync(join(tmpdir(),'phase2-box-'));
  t.after(() => rmSync(cwd,{recursive:true,force:true}));
  const input = readFileSync('examples/flowchart-box.commands','utf8');
  const expectedOutput = readFileSync('tests/fixtures/b/flowchart-box.stdout');
  const expectedSvg = readFileSync('tests/fixtures/b/flowchart-box.svg');
  const file = join(cwd,'flowchart-box.svg');
  const results = [code,config].map(args => {
    const streams = cli(args,cwd,input);
    assert.equal(streams.stderr.length,0);
    assert.equal(streams.stdout.toString().match(/\(box\) \*/g)?.length,2);
    const svg = readFileSync(file);
    assert.match(svg.toString(),/处理数据/);
    assert.deepEqual(streams.stdout,expectedOutput);
    assert.deepEqual(svg,expectedSvg);
    rmSync(file);
    return { ...streams,svg };
  });
  assert.deepEqual(results[0],results[1]);
});

test('four-package help and fixed dir match byte-for-byte, labels can operate independently', t => {
  const base = mkdtempSync(join(tmpdir(),'phase2-switch-'));
  t.after(() => rmSync(base,{recursive:true,force:true}));
  const cwd = join(base,'work');
  mkdirSync(cwd);
  writeFileSync(join(cwd,'.hidden'),'');
  const input = ['help','dir','init',create,'stats','tree','dir','undo','stats','redo','tree',''].join('\n');
  const full = cli(code,cwd,input);
  assert.deepEqual(full,cli(config,cwd,input));
  assert.equal(full.stderr.length,0);
  assert.ok(full.stdout.toString().includes(one));
  assert.equal(full.stdout.toString().match(/\[FILE\]  \.hidden/g)?.length,2);
  for (const disabled of ['stats','dir','modified-star','box']) {
    const path = join(base,'test.json');
    const plugins = ['stats','dir','box','modified-star'].map(name =>
      ({ module:resolve('dist/src/plugins',name),enabled:name !== disabled }));
    writeFileSync(path,JSON.stringify({plugins}));
    const data = cli([...code,'--disable=' + disabled],cwd,input);
    assert.deepEqual(data,cli([config[0]!,'--config',path],cwd,input));
    if (disabled === 'modified-star') {
      assert.match(data.stdout.toString(),/g#n1 \(box\)$/m);
      assert.doesNotMatch(data.stdout.toString(),/ \*$/m);
    } else if (disabled === 'box') {
      assert.match(data.stderr.toString(),/box/);
      assert.doesNotMatch(data.stdout.toString(),/\(box\)/);
    } else assert.match(data.stderr.toString(),new RegExp('unknown command: ' + disabled));
  }
});
