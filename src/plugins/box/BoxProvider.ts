import type { ShapeProvider } from '../../application/ports/Extensions.js';
import type { ShapeInput } from '../../application/ports/ShapeInput.js';
import { Numeric } from '../../domain/model/Numeric.js';
import { Rect } from '../../domain/model/Rect.js';
import type { Shape } from '../../domain/model/Shape.js';
import { Text } from '../../domain/model/Text.js';
import { Box } from './Box.js';

export class BoxProvider implements ShapeProvider {
  readonly syntax = 'box <id> <x> <y> <w> <h> "<标题>"';
  readonly svgTag = 'g';

  create(id: string, parameters: readonly string[]): Box {
    if (parameters.length !== 5) throw new Error('invalid shape parameters');
    const left = Numeric.parse(parameters[0]!);
    const top = Numeric.parse(parameters[1]!);
    const width = Numeric.parse(parameters[2]!);
    const height = Numeric.parse(parameters[3]!);
    const rectangle = new Rect(id + '-rect', left, top, width, height);
    rectangle.set('fill', '#4a90d9');
    const caption = new Text(id + '-label', left + 20, top + height / 2 + 5, parameters[4]!);
    return new Box(id, [rectangle, caption]);
  }

  created(shape: Shape): string {
    const id = shape.id;
    return `box#${id} created (g#${id} + rect#${id}-rect + text#${id}-label)`;
  }

  read(input: ShapeInput, children: readonly Shape[]): Box {
    const { id } = input.attributes;
    if (!id || input.tag !== this.svgTag || input.attributes['data-kind'] !== 'box' || input.text?.trim()) {
      throw new Error('invalid box structure: ' + id);
    }
    return new Box(id, children);
  }
}
