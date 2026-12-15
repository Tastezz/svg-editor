import { EditorSession } from '../../src/application/EditorSession.js';
import { createDispatcher, createFactory, createRegistry } from '../../src/host/assemble.js';
import { SvgCodec } from '../../src/infrastructure/svg/SvgCodec.js';
import { MemoryDocumentStore } from './MemoryDocumentStore.js';

export function pluginSession(cwd = 'start') {
  const registry = createRegistry();
  const store = new MemoryDocumentStore();
  const session = new EditorSession(store, new SvgCodec(createFactory(registry)));
  const dispatcher = createDispatcher(session, registry, cwd);
  return { registry, store, session, dispatcher, run: (line: string) => dispatcher.dispatch(line) };
}
