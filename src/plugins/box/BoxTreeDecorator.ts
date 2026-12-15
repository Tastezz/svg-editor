import type { TreeDecorator } from '../../application/ports/Extensions.js';
import type { ShapeElement } from '../../domain/contracts/ShapeElement.js';

export class BoxTreeDecorator implements TreeDecorator {
  label(node: ShapeElement, _saved: ShapeElement | undefined, isRoot: boolean): string {
    return !isRoot && node.tag === 'g' && node.attributes['data-kind'] === 'box' ? '(box)' : '';
  }
}
