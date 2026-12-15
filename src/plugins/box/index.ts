import type { Plugin } from '../../application/ports/Extensions.js';
import { BoxAttributeHandler } from './BoxAttributeHandler.js';
import { BoxProvider } from './BoxProvider.js';

const plugin: Plugin = {
  activate(context) {
    context.register('shapes', 'box', new BoxProvider());
    context.register('attributes', 'box-attributes', new BoxAttributeHandler());
  }
};

export default plugin;
