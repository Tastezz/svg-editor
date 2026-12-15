import type { DirectoryEntry, DirectoryReader } from '../../src/plugins/dir/DirectoryReader.js';

export class FakeDirectoryReader implements DirectoryReader {
  readonly paths: string[] = [];
  constructor(public result: readonly DirectoryEntry[] | Error = []) {}

  async read(path: string): Promise<readonly DirectoryEntry[]> {
    this.paths.push(path);
    if (this.result instanceof Error) throw this.result;
    return this.result;
  }
}
