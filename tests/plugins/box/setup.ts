import { EditorSession } from '../../../src/application/EditorSession.js';
import { createDispatcher, createFactory, createRegistry } from '../../../src/host/assemble.js';
import { SvgCodec } from '../../../src/infrastructure/svg/SvgCodec.js';
import plugin from '../../../src/plugins/box/index.js';
import manifest from '../../../src/plugins/box/package.json' with { type: 'json' };
import { MemoryDocumentStore } from '../../support/MemoryDocumentStore.js';

export async function setup() {
  const registry = createRegistry();
  const unload = await registry.install(manifest, plugin);
  const store = new MemoryDocumentStore();
  const session = new EditorSession(store, new SvgCodec(createFactory(registry)));
  const dispatcher = createDispatcher(session, registry);
  session.init();
  return { session, registry, store, unload, run: (line: string) => dispatcher.dispatch(line) };
}
