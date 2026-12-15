import type { ShapeProvider } from '../../application/ports/Extensions.js';
import type { ShapeInput } from '../../application/ports/ShapeInput.js';
import type { Shape } from '../../domain/model/Shape.js';
import { Numeric } from '../../domain/model/Numeric.js';

export class BuiltinShape implements ShapeProvider {
  constructor(readonly syntax: string, readonly geometry: string[],
    private readonly build: (id: string, values: number[], text: string) => Shape,
    private readonly extra?: 'fill' | 'stroke' | 'text') {}

  create(id: string, parameters: readonly string[]): Shape {
    const count = this.geometry.length;
    const min = count + Number(this.extra === 'text');
    if (parameters.length < min || parameters.length > count + Number(!!this.extra)) {
      throw new Error('invalid shape parameters');
    }
    const last = parameters[count];
    const shape = this.build(id,parameters.slice(0,count).map(Numeric.parse),last ?? '');
    if (this.extra && this.extra !== 'text' && last !== undefined) shape.set(this.extra,last);
    return shape;
  }

  read(input: ShapeInput, children: readonly Shape[]): Shape {
    const parameters = this.geometry.map(name => input.attributes[name] ?? '0');
    if (this.extra === 'text') parameters.push(input.text ?? '');
    else if (input.text?.trim()) throw new Error(`unsupported text inside <${input.tag}>`);
    const shape = this.create(input.attributes.id!,parameters);
    for (const child of children) shape.asContainer().insert(child);
    return shape;
  }
}
