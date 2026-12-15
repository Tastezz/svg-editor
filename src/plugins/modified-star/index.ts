import type { Plugin } from '../../application/ports/Extensions.js';
import { ModifiedStar } from './ModifiedStar.js';

const plugin: Plugin = {
  activate(context) {
    context.register('decorators', 'modified-star', new ModifiedStar());
  }
};
export default plugin;
