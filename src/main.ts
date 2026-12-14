import { fileURLToPath } from 'node:url';
import { EditorSession } from './application/EditorSession.js';
import { Repl } from './cli/Repl.js';
import { FileDocumentStore } from './infrastructure/fs/FileDocumentStore.js';
import { SvgCodec } from './infrastructure/svg/SvgCodec.js';
import { createDispatcher, createFactory, createRegistry } from './host/assemble.js';
import { PluginLoader, type CodePlugin } from './host/PluginLoader.js';

const registry = createRegistry();
const session = new EditorSession(new FileDocumentStore(),new SvgCodec(createFactory(registry)));
const dispatcher = createDispatcher(session,registry);
const loader = new PluginLoader(registry, message => process.stderr.write(message + '\n'));
const codePlugins: CodePlugin[] = [];
if (process.argv[2] === '--code') {
  await loader.loadCode(codePlugins);
} else {
  const config = fileURLToPath(new URL('../../plugins.config.json',import.meta.url));
  await loader.loadConfig(process.argv[2] === '--config' ? process.argv[3] ?? config : config);
}

await new Repl(dispatcher,process.stdin,process.stdout,process.stderr,
  Boolean(process.stdin.isTTY && process.stdout.isTTY)).run().catch(error=>{
    process.stderr.write(`error: ${String(error instanceof Error ? error.message : error).replace(/[\r\n]+/g,' ')}\n`);
    process.exitCode = 1;
  });
