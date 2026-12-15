import { Group } from '../../domain/model/Group.js';
import { Rect } from '../../domain/model/Rect.js';
import type { Shape } from '../../domain/model/Shape.js';
import { Text } from '../../domain/model/Text.js';

export class Box extends Group {
  readonly rectangle: Rect;
  readonly caption: Text;
  #reordering: Shape | undefined;

  constructor(id: string, children: readonly Shape[]) {
    super(id);
    const rectangle = children.find(child => child.id === id + '-rect');
    const caption = children.find(child => child.id === id + '-label');
    if (!(rectangle instanceof Rect) || !(caption instanceof Text)
      || children.some(child => child.parent) || new Set(children.map(child => child.id)).size !== children.length) {
      throw new Error('invalid box structure: ' + id);
    }
    this.rectangle = rectangle;
    this.caption = caption;
    this.importPresentation('data-kind', 'box');
    for (const child of children) this.insert(child);
  }

  override get canUngroup(): boolean { return false; }

  override get summary(): string {
    const parts = [this.label];
    for (const [name, value] of Object.entries(this.attributes)) {
      if (name !== 'id' && name !== 'data-kind') {
        parts.push(name === 'transform' ? `transform="${value}"` : `${name}=${value}`);
      }
    }
    return parts.join('  ');
  }

  override insert(shape: Shape, index?: number): void {
    if (shape.parent !== this) return super.insert(shape, index);
    this.#reordering = shape;
    try { super.insert(shape, index); }
    finally { this.#reordering = undefined; }
  }

  override remove(shape: Shape): void {
    if ((shape === this.rectangle || shape === this.caption) && shape !== this.#reordering) {
      throw new Error('cannot detach box component: ' + shape.id);
    }
    super.remove(shape);
  }

  override clone(): Box {
    return this.copyCommonTo(new Box(this.id, this.children.map(child => child.clone())));
  }
}
