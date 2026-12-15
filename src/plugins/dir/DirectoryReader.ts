export interface DirectoryEntry {
  readonly name: string;
  readonly kind: 'directory' | 'file' | 'other';
}

export interface DirectoryReader {
  read(path: string): Promise<readonly DirectoryEntry[]>;
}
