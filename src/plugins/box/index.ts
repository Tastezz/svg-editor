import type { Plugin } from '../../application/ports/Extensions.js';
import { BoxProvider } from './BoxProvider.js';

const plugin: Plugin = {
  activate(context) {
    context.register('shapes', 'box', new BoxProvider());
  }
};

export default plugin;
