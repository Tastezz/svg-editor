import type { Shape } from '../../domain/model/Shape.js';
import type { ShapeInput } from '../ports/ShapeInput.js';
import type { ShapeReader } from '../ports/ShapeReader.js';
import type { Registry } from '../Registry.js';

export class ShapeFactory implements ShapeReader {
  constructor(private readonly registry: Registry) {}

  create(type: string, id: string, parameters: readonly string[]): Shape {
    const shape = this.provider(type).create(id, parameters);
    if (shape.id !== id) throw new Error('provider changed shape id');
    return shape;
  }

  created(type: string, shape: Shape): string {
    return this.provider(type).created?.(shape) ?? shape.label + ' created';
  }

  fromSvg(input: ShapeInput): Shape {
    const id = input.attributes.id;
    if (!id) throw new Error('SVG adapter must assign missing ids before construction');
    const kind = input.attributes['data-kind'];
    const specialized = kind && this.registry.get('shapes',kind);
    const provider = specialized && specialized.svgTag === input.tag ? specialized : this.provider(input.tag);
    const shape = provider.read(input, input.children.map(child => this.fromSvg(child)));
    if (shape.id !== id) throw new Error('provider changed shape id');
    shape.setTransform(input.transform);
    for (const [name,value] of Object.entries(input.attributes)) {
      if (name === 'id' || name === 'transform' || provider.geometry?.includes(name)) continue;
      shape.importPresentation(name,value);
    }
    return shape;
  }

  private provider(type: string) {
    const provider = this.registry.get('shapes',type);
    if (!provider) throw new Error(`unknown shape type: ${type} (is the plugin loaded?)`);
    return provider;
  }
}
