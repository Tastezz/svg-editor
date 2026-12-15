import { EditorSession } from '../application/EditorSession.js';
import { Repl } from '../cli/Repl.js';
import { FileDocumentStore } from '../infrastructure/fs/FileDocumentStore.js';
import { SvgCodec } from '../infrastructure/svg/SvgCodec.js';
import stats from '../plugins/stats/index.js';
import statsManifest from '../plugins/stats/package.json' with { type: 'json' };
import dir from '../plugins/dir/index.js';
import dirManifest from '../plugins/dir/package.json' with { type: 'json' };
import box from '../plugins/box/index.js';
import boxManifest from '../plugins/box/package.json' with { type: 'json' };
import star from '../plugins/modified-star/index.js';
import starManifest from '../plugins/modified-star/package.json' with { type: 'json' };
import { createDispatcher, createFactory, createRegistry } from './assemble.js';
import { PluginLoader } from './PluginLoader.js';

// Standalone code assembly keeps main --code available for the final compatibility fixtures.
const registry = createRegistry();
const session = new EditorSession(new FileDocumentStore(), new SvgCodec(createFactory(registry)));
const dispatcher = createDispatcher(session, registry);
const loader = new PluginLoader(registry, message => process.stderr.write(message + '\n'));
const plugins = [
  { manifest: statsManifest, plugin: stats },
  { manifest: dirManifest, plugin: dir },
  { manifest: boxManifest, plugin: box },
  { manifest: starManifest, plugin: star }
];
const flags = process.argv.slice(2);
await loader.loadCode(plugins.filter(({manifest}) => !flags.includes('--disable=' + manifest.name)));
await new Repl(dispatcher, process.stdin, process.stdout, process.stderr,
  Boolean(process.stdin.isTTY && process.stdout.isTTY)).run();
