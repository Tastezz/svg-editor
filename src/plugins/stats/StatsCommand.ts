import type { Arguments, Command, CommandContext } from '../../application/ports/Extensions.js';
import { Group } from '../../domain/model/Group.js';
import type { Shape } from '../../domain/model/Shape.js';

export class StatsCommand implements Command {
  readonly syntax = 'stats';
  readonly document = true;

  run(args: Arguments, context: CommandContext): string {
    args.count(0);
    const counts = new Map<string, number>();
    let total = 0, containers = 0;
    function visit(shape: Shape): void {
      if (shape instanceof Group) {
        containers++;
        shape.children.forEach(visit);
      } else {
        total++;
        counts.set(shape.tag, (counts.get(shape.tag) ?? 0) + 1);
      }
    }
    context.document.root.children.forEach(visit);
    const fields = Array.from(counts, ([tag, count]) => `${tag}: ${count}`);
    return [...fields, `(total ${total}, containers ${containers})`].join('  ');
  }
}
