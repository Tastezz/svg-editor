import type { AttributeHandler } from '../../application/ports/Extensions.js';
import type { Shape } from '../../domain/model/Shape.js';
import { Box } from './Box.js';

export class BoxAttributeHandler implements AttributeHandler {
  handles(target: Shape, attribute: string): boolean {
    return target instanceof Box && (attribute === 'fill' || attribute === 'label');
  }

  apply(target: Shape, attribute: string, value: string) {
    if (!(target instanceof Box) || !this.handles(target, attribute)) {
      throw new Error('unsupported box attribute: ' + attribute);
    }
    const name = 'box#' + target.id;
    if (attribute === 'fill') {
      const previous = target.rectangle.attributes.fill;
      target.rectangle.set('fill', value);
      return {
        summary: `${name} fill propagated to ${target.rectangle.id}`,
        restored: `${name} fill restored: ${previous ?? '(unset)'}`
      };
    }

    const previous = target.caption.textContent;
    target.caption.set('text', value);
    return {
      summary: `${name} label updated: ${JSON.stringify(value)}`,
      restored: `${name} label restored: ${JSON.stringify(previous)}`
    };
  }
}
