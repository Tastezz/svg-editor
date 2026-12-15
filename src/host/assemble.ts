import { Registry } from '../application/Registry.js';
import { ShapeFactory } from '../application/factories/ShapeFactory.js';
import type { EditorSession } from '../application/EditorSession.js';
import { CommandDispatcher } from '../cli/CommandDispatcher.js';
import shapes from '../plugins/shapes/index.js';
import manifest from '../plugins/shapes/package.json' with { type: 'json' };
import { BuiltinCommands } from './BuiltinCommands.js';

export function createRegistry(): Registry {
  const registry = new Registry();
  registry.install(manifest, shapes);
  return registry;
}

export function createFactory(registry = createRegistry()): ShapeFactory {
  return new ShapeFactory(registry);
}

export function createDispatcher(session: EditorSession, registry = createRegistry(), cwd = process.cwd()) {
  const builtins = new BuiltinCommands(session, createFactory(registry), registry);
  registry.install({name:'builtin-commands', contributes:{commands:[...builtins.commands.keys()]}}, builtins);
  return new CommandDispatcher(session, registry, cwd);
}
