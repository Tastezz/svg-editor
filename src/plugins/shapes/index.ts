import type { Plugin } from '../../application/ports/Extensions.js';
import { Rect } from '../../domain/model/Rect.js';
import { Circle } from '../../domain/model/Circle.js';
import { Ellipse } from '../../domain/model/Ellipse.js';
import { Line } from '../../domain/model/Line.js';
import { Text } from '../../domain/model/Text.js';
import { Group } from '../../domain/model/Group.js';
import { BuiltinShape } from './BuiltinShape.js';

const shapes: Plugin = {
  activate(ctx) {
    ctx.register('shapes','rect',new BuiltinShape('rect x y w h [fill]', ['x','y','width','height'],
      (id,v) => new Rect(id,v[0]!,v[1]!,v[2]!,v[3]!), 'fill'));
    ctx.register('shapes','circle',new BuiltinShape('circle cx cy r [fill]', ['cx','cy','r'],
      (id,v) => new Circle(id,v[0]!,v[1]!,v[2]!), 'fill'));
    ctx.register('shapes','ellipse',new BuiltinShape('ellipse cx cy rx ry [fill]', ['cx','cy','rx','ry'],
      (id,v) => new Ellipse(id,v[0]!,v[1]!,v[2]!,v[3]!), 'fill'));
    ctx.register('shapes','line',new BuiltinShape('line x1 y1 x2 y2 [stroke]', ['x1','y1','x2','y2'],
      (id,v) => new Line(id,v[0]!,v[1]!,v[2]!,v[3]!), 'stroke'));
    ctx.register('shapes','text',new BuiltinShape('text x y "content"', ['x','y'],
      (id,v,text) => new Text(id,v[0]!,v[1]!,text), 'text'));
    ctx.register('shapes','g',new BuiltinShape('g', [], id => new Group(id)));
  }
};
export default shapes;
