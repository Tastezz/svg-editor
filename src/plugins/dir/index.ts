import type { Plugin } from '../../application/ports/Extensions.js';
import { DirCommand } from './DirCommand.js';
import { NodeDirectoryReader } from './NodeDirectoryReader.js';

const plugin: Plugin = {
  activate(context) {
    context.register('commands', 'dir', new DirCommand(new NodeDirectoryReader()));
  }
};
export default plugin;
