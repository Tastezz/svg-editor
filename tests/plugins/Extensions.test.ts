import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EditorSession } from '../../src/application/EditorSession.js';
import type { AttributeHandler, TreeDecorator, Command, ShapeProvider } from '../../src/application/ports/Extensions.js';
import type { ShapeElement } from '../../src/domain/contracts/ShapeElement.js';
import type { ShapeInput } from '../../src/application/ports/ShapeInput.js';
import { Group } from '../../src/domain/model/Group.js';
import type { Shape } from '../../src/domain/model/Shape.js';
import { createDispatcher, createFactory, createRegistry } from '../../src/host/assemble.js';
import { SvgCodec } from '../../src/infrastructure/svg/SvgCodec.js';
import { MemoryDocumentStore } from '../support/MemoryDocumentStore.js';

function setup() {
  const registry = createRegistry();
  const store = new MemoryDocumentStore();
  const session = new EditorSession(store,new SvgCodec(createFactory(registry)));
  const dispatcher = createDispatcher(session,registry,'start');
  return { registry, session, store, run: (line: string) => dispatcher.dispatch(line) };
}

class Pair implements AttributeHandler {
  handles(shape: Shape, attr: string) { return shape.tag === 'g' && attr === 'pair'; }
  apply(shape: Shape, _attr: string, value: string) {
    for (const child of shape.children) {
      child.set('fill',value);
      if (value === 'fail') throw new Error('partial update');
    }
    return {summary:'updated pair',restored:'restored pair'};
  }
}

test('set dispatches once on a draft, undo/redo atomically restore both children, failures preserve redo', async () => {
  const {registry,session,run} = setup();
  for (const line of ['init','create g a','create circle b 0 0 1 in a','create circle c 2 2 1 in a']) await run(line);
  const install = (name: string) => registry.install({name,contributes:{attributes:[name]}},{
    activate(ctx) { ctx.register('attributes',name,new Pair()); }
  });
  await assert.rejects(run('set a pair blue'),/unknown attribute/);
  await install('first');
  await run('set b fill red');
  const original = session.document.toElement();
  assert.equal(await run('set a pair blue'),'updated pair');
  const edited = session.document.toElement();
  assert.deepEqual(session.document.find('a').children.map(child => child.attributes.fill),['blue','blue']);
  assert.equal(await run('undo'),'undone: restored pair');
  const history = session.historyState;
  await assert.rejects(run('set a pair fail'),/partial update/);
  await install('second');
  await assert.rejects(run('set a pair green'),/ambiguous attribute/);
  assert.deepEqual(session.document.toElement(),original);
  assert.deepEqual(session.historyState,history);
  await run('redo');
  assert.deepEqual(session.document.toElement(),edited);
});

class Marker implements TreeDecorator {
  label(node: ShapeElement, saved?: ShapeElement) {
    return JSON.stringify(node) === JSON.stringify(saved) ? '' : '*';
  }
}

test('tree supplies saved content, stable registration order, subtree rows and disposal', async () => {
  const {registry,store,run} = setup();
  const dispose = await registry.install({name:'labels',contributes:{decorators:['second','first']}},{
    activate(ctx) {
      ctx.register('decorators','first',new Marker());
      ctx.register('decorators','second',{label: () => '(tag)'});
    }
  });
  await run('init');
  await run('create g a');
  assert.equal(await run('tree'),'svg (800x600) * (tag)\n└── g#a * (tag)');
  await run('save s');
  assert.equal(await run('tree a'),'g#a (tag)');
  await run('set a fill red');
  store.failWrites(true);
  await assert.rejects(run('save s'),/cannot write/);
  assert.match((await run('tree a'))!,/\* \(tag\)$/);
  await run('undo');
  assert.equal(await run('tree a'),'g#a (tag)');
  dispose();
  assert.equal(await run('tree'),'svg (800x600)\n└── g#a');
});

class SpecialGroup implements ShapeProvider {
  readonly syntax = 'special';
  readonly svgTag = 'g';
  reads = 0;
  created(shape: Shape) { return 'special ' + shape.id; }
  create(id: string) {
    const result = new Group(id);
    result.importPresentation('data-kind','special');
    return result;
  }
  read(input: ShapeInput, children: readonly Shape[]) {
    this.reads++;
    const group = this.create(input.attributes.id!);
    for (const child of children) group.insert(child);
    return group;
  }
}

test('custom provider creates, round trips nested SVG, and falls back to plain group when removed', async () => {
  const {registry,session,run} = setup();
  const provider = new SpecialGroup();
  const dispose = await registry.install({name:'example',contributes:{shapes:['special']}},{
    activate(ctx) { ctx.register('shapes','special',provider); }
  });
  await run('init');
  assert.equal(await run('create special a'),'special a');
  for (const line of ['create g b in a','save s','read s']) await run(line);
  assert.equal(provider.reads,1);
  dispose();
  await run('read s');
  assert.equal(provider.reads,1);
  assert.equal(session.document.find('b').parent?.id,'a');
  await assert.rejects(run('create special c'),/unknown shape type/);
});

test('command sees a detached document and startup cwd; help and dispatch follow registration', async () => {
  const {registry,session,run} = setup();
  const command: Command = {syntax:'probe', document:true, run(args,context) {
    args.count(0);
    context.document.delete('a');
    return context.cwd;
  }};
  const dispose = await registry.install({name:'probe',contributes:{commands:['probe']}},{
    activate(ctx) { ctx.register('commands','probe',command); }
  });
  await assert.rejects(run('probe'),/no document/);
  assert.match((await run('help'))!,/^probe$/m);
  await run('init');
  await run('create g a');
  const history = session.historyState;
  assert.equal(await run('probe'),'start');
  assert.equal(session.document.size,1);
  assert.deepEqual(session.historyState,history);
  dispose();
  await assert.rejects(run('probe'),/unknown command: probe/);
  assert.doesNotMatch((await run('help'))!,/^probe$/m);
});
