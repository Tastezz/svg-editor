import type { Plugin } from '../../application/ports/Extensions.js';
import { StatsCommand } from './StatsCommand.js';

const plugin: Plugin = {
  activate(context) {
    context.register('commands', 'stats', new StatsCommand());
  }
};
export default plugin;
