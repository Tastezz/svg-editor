import type { EditorSession } from '../application/EditorSession.js';
import type { Registry } from '../application/Registry.js';
import { Tokenizer } from './Tokenizer.js';
import { CommandArguments } from './CommandArguments.js';

export class CommandDispatcher {
  readonly #tokenizer = new Tokenizer();
  constructor(private readonly session: EditorSession, private readonly registry: Registry, private readonly cwd: string) {}

  async dispatch(line: string): Promise<string | null> {
    const tokens = this.#tokenizer.tokenize(line);
    if (!tokens.length) return null;
    const name = tokens[0]!.value;
    const command = this.registry.get('commands',name);
    if (!command) throw new Error('unknown command: ' + name);
    const session = this.session;
    if (command.document) void session.document;
    const args = new CommandArguments(tokens.slice(1),command.syntax);
    const output = await command.run(args, {
      cwd: this.cwd,
      get document() { return session.document.clone(); }
    });
    if (typeof output !== 'string') throw new Error('invalid command output: ' + name);
    return output;
  }
}
