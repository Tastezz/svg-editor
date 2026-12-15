import type { Shape } from '../../domain/model/Shape.js';
import type { ShapeElement } from '../../domain/contracts/ShapeElement.js';
import type { SvgDocument } from '../../domain/model/SvgDocument.js';
import type { ShapeInput } from './ShapeInput.js';

export interface ShapeProvider {
  readonly syntax: string;
  create(id: string, parameters: readonly string[]): Shape;
  /** Return a fully assembled subtree. The factory restores presentation and transform. */
  read(input: ShapeInput, children: readonly Shape[]): Shape;
  readonly geometry?: readonly string[];
  readonly svgTag?: string;
  created?(shape: Shape): string;
}

export interface Arguments {
  readonly values: readonly string[];
  readonly tokens: readonly { value: string; quoted: boolean }[];
  readonly length: number;
  count(minimum: number, maximum?: number): void;
  string(index: number): string;
  number(index: number): number;
}

export interface CommandContext {
  readonly cwd: string;
  /** Detached snapshot. Access without an open document raises the usual CLI error. */
  readonly document: SvgDocument;
}

export interface Command {
  readonly syntax: string;
  readonly document: boolean;
  run(args: Arguments, context: CommandContext): string | Promise<string>;
}

export interface TreeDecorator {
  label(node: ShapeElement, saved: ShapeElement | undefined, isRoot: boolean): string;
}

export interface AttributeHandler {
  handles(target: Shape, attribute: string): boolean;
  apply(target: Shape, attribute: string, value: string): void | { summary: string; restored: string };
}

export interface Extensions {
  shapes: ShapeProvider;
  commands: Command;
  decorators: TreeDecorator;
  attributes: AttributeHandler;
}
export type Category = keyof Extensions;
export type Manifest = {
  name: string;
  contributes?: Partial<Record<Category, readonly string[]>>;
};
export interface PluginContext {
  register<K extends Category>(category: K, name: string, implementation: Extensions[K]): void;
}
export interface Plugin {
  activate(context: PluginContext, options: Readonly<Record<string, unknown>>): void | Promise<void>;
}
