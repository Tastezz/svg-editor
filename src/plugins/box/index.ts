import type { Plugin } from '../../application/ports/Extensions.js';
import { BoxAttributeHandler } from './BoxAttributeHandler.js';
import { BoxProvider } from './BoxProvider.js';
import { BoxTreeDecorator } from './BoxTreeDecorator.js';

const plugin: Plugin = {
  activate(context) {
    context.register('shapes', 'box', new BoxProvider());
    context.register('attributes', 'box-attributes', new BoxAttributeHandler());
    context.register('decorators', 'box-type-label', new BoxTreeDecorator());
  }
};

export default plugin;
