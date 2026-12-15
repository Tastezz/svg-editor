import type { TreeDecorator } from '../../application/ports/Extensions.js';
import type { ShapeElement } from '../../domain/contracts/ShapeElement.js';

export class ModifiedStar implements TreeDecorator {
  label(node: ShapeElement, saved: ShapeElement | undefined, _isRoot: boolean): string {
    return saved && this.sameContent(node, saved) ? '' : '*';
  }

  private sameContent(a: ShapeElement, b: ShapeElement): boolean {
    if (a.tag !== b.tag || a.text !== b.text || a.children.length !== b.children.length) return false;
    const keys = Object.keys(a.attributes);
    if (keys.length !== Object.keys(b.attributes).length ||
        keys.some(key => a.attributes[key] !== b.attributes[key])) return false;
    // Child order affects SVG painting, attribute order does not.
    return a.children.every((child, i) => this.sameContent(child, b.children[i]!));
  }
}
