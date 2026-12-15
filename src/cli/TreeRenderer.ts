import type { SvgDocument } from '../domain/model/SvgDocument.js';
import type { Shape } from '../domain/model/Shape.js';
import type { ShapeElement } from '../domain/contracts/ShapeElement.js';
import type { TreeDecorator } from '../application/ports/Extensions.js';

export class TreeRenderer {
  render(document: SvgDocument, id?: string, decorators: TreeDecorator[] = [], saved?: ShapeElement): string {
    const root = id === undefined ? document.root : document.find(id);
    const previous = new Map<string, ShapeElement>();
    function index(node: ShapeElement): void {
      if (node.attributes.id) previous.set(node.attributes.id,node);
      node.children.forEach(index);
    }
    if (saved && decorators.length) saved.children.forEach(index);
    const lines: string[] = [];
    function visit(shape: Shape, node: ShapeElement, prefix: string, branch: string): void {
      const canvas = shape === document.root;
      const title = canvas ? `svg (${document.width}x${document.height})${shape.summary.slice(3)}` : shape.summary;
      const baseline = canvas ? saved : previous.get(shape.id);
      const labels = decorators.map(decorator => decorator.label(node, baseline, canvas));
      if (labels.some(label => typeof label !== 'string' || /[\r\n]/.test(label))) throw new Error('invalid tree label');
      lines.push(prefix + branch + [title, ...labels.filter(Boolean)].join(' '));
      const indent = branch === '' ? '' : branch === '└── ' ? '    ' : '│   ';
      const children = shape.children;
      children.forEach((child,i) => visit(child,node.children[i]!,prefix + indent,i === children.length-1 ? '└── ' : '├── '));
    }
    visit(root,root === document.root ? document.toElement() : root.toElement(),'','');
    return lines.join('\n');
  }
}
