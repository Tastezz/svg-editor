import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { moduleResolve } from 'import-meta-resolve';
import type { Registry } from '../application/Registry.js';
import { RegistrationError } from '../application/RegistrationError.js';
import type { Manifest, Plugin } from '../application/ports/Extensions.js';

interface Entry {
  module: string;
  enabled?: boolean;
  options?: Record<string, unknown>;
}

export interface CodePlugin {
  manifest: Manifest;
  plugin: Plugin;
  options?: Record<string, unknown>;
}

function failureMessage(name: string, error: unknown): string {
  let reason: string;
  try {
    reason = String(error instanceof Error ? error.message : error).replace(/[\r\n]+/g,' ');
    if (error instanceof RegistrationError) return reason;
  } catch {
    // Even inspecting a thrown value can fail (for example, a revoked proxy).
    reason = 'unknown error';
  }
  return `plugin failed to activate: ${name} (${reason})`;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validEntry(value: unknown): value is Entry {
  return record(value) && typeof value.module === 'string' && !!value.module.trim()
    && (value.enabled === undefined || typeof value.enabled === 'boolean')
    && (value.options === undefined || record(value.options));
}

async function manifestFor(file: string): Promise<Manifest> {
  let directory = dirname(file);
  while (true) {
    try {
      const data = JSON.parse(await readFile(join(directory,'package.json'),'utf8'));
      if (!record(data) || typeof data.name !== 'string' || !data.name.trim()) throw new Error('invalid package name');
      return data as Manifest;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (dirname(directory) === directory) throw new Error('missing package.json');
    directory = dirname(directory);
  }
}

export class PluginLoader {
  readonly #disposers: Array<() => void> = [];

  unload(): void {
    for (const dispose of this.#disposers.reverse()) dispose();
    this.#disposers.length = 0;
  }

  constructor(private readonly registry: Registry, private readonly report: (message: string) => void) {}

  async loadCode(entries: readonly CodePlugin[]): Promise<void> {
    for (const entry of entries) await this.activate(entry);
  }

  async loadConfig(filename: string): Promise<void> {
    const path = resolve(filename);
    let entries: Entry[];
    try {
      const config = JSON.parse(await readFile(path,'utf8'));
      if (!record(config) || !Array.isArray(config.plugins) || !config.plugins.every(validEntry)) {
        throw new Error('invalid config');
      }
      entries = config.plugins;
    } catch {
      this.report('error: invalid plugin config');
      return;
    }

    const parent = pathToFileURL(path);
    const paths = createRequire(parent);
    for (const entry of entries) {
      if (entry.enabled === false) continue;
      let file: string;
      try {
        // Keep directory/main lookup for paths, but select ESM exports for package names.
        const isPath = isAbsolute(entry.module) || /^\.{1,2}([/\\]|$)/.test(entry.module);
        file = isPath ? paths.resolve(entry.module) : fileURLToPath(moduleResolve(entry.module,parent));
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'MODULE_NOT_FOUND' || code === 'ERR_MODULE_NOT_FOUND') {
          this.report('error: plugin not found: ' + entry.module);
        } else this.failed(entry.module,error);
        continue;
      }
      let name = entry.module;
      try {
        const manifest = await manifestFor(file);
        name = manifest.name;
        const loaded = await import(pathToFileURL(file).href);
        if (loaded.default == null) {
          this.report('error: plugin has no default export: ' + entry.module);
          continue;
        }
        await this.activate({manifest, plugin: loaded.default, options: entry.options ?? {}});
      } catch (error) {
        this.failed(name,error);
      }
    }
  }

  private async activate({manifest, plugin, options}: CodePlugin): Promise<void> {
    try {
      const dispose = await this.registry.install(manifest,plugin,options);
      this.#disposers.push(dispose);
    } catch (error) {
      this.failed(manifest.name,error);
    }
  }

  private failed(name: string, error: unknown): void {
    this.report('error: ' + failureMessage(name,error));
  }
}
