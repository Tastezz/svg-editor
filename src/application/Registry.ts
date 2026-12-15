import type { Category, Extensions, Manifest, Plugin, PluginContext } from './ports/Extensions.js';
import { RegistrationError } from './RegistrationError.js';

const categories: Category[] = ['commands', 'shapes', 'decorators', 'attributes'];
const methods = { commands: ['run'], shapes: ['create','read'], decorators: ['label'], attributes: ['handles','apply'] };

function check(category: Category, name: string, value: unknown): void {
  const item = value as Record<string, unknown>;
  if (!categories.includes(category) || typeof name !== 'string' || !name || /\s/.test(name)
    || !item || methods[category].some(key => typeof item[key] !== 'function')
    || ((category === 'commands' || category === 'shapes') && typeof item.syntax !== 'string')
    || (category === 'commands' && typeof item.document !== 'boolean')) {
    throw new Error(`invalid registration: ${category}/${name}`);
  }
}

export class Registry {
  readonly #entries = new Map<Category, Map<string, Extensions[Category]>>(
    categories.map(category => [category, new Map()])
  );

  get<K extends Category>(category: K, name: string): Extensions[K] | undefined {
    return this.#entries.get(category)!.get(name) as Extensions[K] | undefined;
  }

  all<K extends Category>(category: K): Extensions[K][] {
    return [...this.#entries.get(category)!.values()] as Extensions[K][];
  }

  /** A successful activation owns exactly the entries in its disposal closure. */
  install(manifest: Manifest, plugin: Plugin, options: Record<string, unknown> = {}): (() => void) | Promise<() => void> {
    const pending = new Map<string, { category: Category; name: string; value: Extensions[Category] }>();
    let failure: Error | undefined;
    let closed = false;
    const context: PluginContext = {
      register: (category, name, value) => {
        if (closed) throw new Error('registration closed');
        try {
          check(category, name, value);
          const key = category + '/' + name;
          if (pending.has(key) || this.get(category, name)) throw new RegistrationError('duplicate registration',key);
          pending.set(key, {category, name, value});
        } catch (error) {
          failure = error as Error;
          throw error;
        }
      }
    };
    const finish = () => {
      closed = true;
      if (failure) throw failure;
      // Another activation may have committed while an async plugin was pending.
      for (const {category, name} of pending.values()) {
        if (this.get(category, name)) throw new RegistrationError('duplicate registration',category + '/' + name);
      }
      const declared = manifest.contributes === undefined ? {} : manifest.contributes;
      if (!declared || typeof declared !== 'object' || Array.isArray(declared)
          || Object.keys(declared).some(key => !categories.includes(key as Category))) {
        throw new Error('invalid contributes');
      }
      const expected = categories.flatMap(category => {
        const names = declared[category] === undefined ? [] : declared[category];
        if (!Array.isArray(names) || names.some(name => typeof name !== 'string')) throw new Error('invalid contributes');
        return [...new Set(names)].map(name => category + '/' + name);
      }).sort();
      const actual = [...pending.keys()].sort();
      if (JSON.stringify(expected) !== JSON.stringify(actual)) {
        throw new RegistrationError('plugin manifest mismatch',
          `${manifest.name} (declared: ${expected.join(', ')}, registered: ${actual.join(', ')})`);
      }
      for (const {category, name, value} of pending.values()) this.#entries.get(category)!.set(name, value);
      return () => {
        for (const {category, name} of pending.values()) this.#entries.get(category)!.delete(name);
        pending.clear();
      };
    };

    const abort = (reason: unknown): never => {
      closed = true;
      throw reason;
    };
    try {
      const result = plugin.activate(context, options);
      return result instanceof Promise ? result.then(finish,abort) : finish();
    } catch (error) {
      return abort(error);
    }
  }
}
