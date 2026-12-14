import type { AttributeHandler } from '../ports/Extensions.js';
import { EditCommand } from './EditCommand.js';
import type { SvgDocument } from '../../domain/model/SvgDocument.js';

export class SetCommand extends EditCommand {
  constructor(private readonly id: string, private readonly attribute: string, private readonly value: string,
    private readonly handlers: readonly AttributeHandler[] = []) { super([id]); }
  protected override apply(document: SvgDocument): string {
    const shape = document.find(this.id);
    const matches = this.handlers.filter(handler => handler.handles(shape,this.attribute));
    if (matches.length > 1) throw new Error('ambiguous attribute: ' + this.attribute);
    if (matches[0]) matches[0].apply(shape,this.attribute,this.value);
    else shape.set(this.attribute,this.value);
    return `${shape.label} updated: ${this.attribute}=${JSON.stringify(this.value)}`;
  }
}
