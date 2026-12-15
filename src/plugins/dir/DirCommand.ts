import type { Arguments, Command, CommandContext } from '../../application/ports/Extensions.js';
import type { DirectoryEntry, DirectoryReader } from './DirectoryReader.js';

export class DirCommand implements Command {
  readonly syntax = 'dir';
  readonly document = false;

  constructor(private readonly reader: DirectoryReader) {}

  async run(args: Arguments, context: CommandContext): Promise<string> {
    args.count(0);
    let entries: readonly DirectoryEntry[];
    try {
      entries = await this.reader.read(context.cwd);
    } catch {
      throw new Error('cannot read directory: ' + context.cwd);
    }
    const visible = entries.filter(e => e.name !== '.' && e.name !== '..' && e.kind !== 'other');
    visible.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });
    return visible.map(e => (e.kind === 'directory' ? '[DIR]  ' : '[FILE]  ') + e.name)
      .join('\n') || '(empty directory)';
  }
}
