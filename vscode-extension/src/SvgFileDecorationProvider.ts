import { FileDecoration, FileType, Uri, workspace, type FileDecorationProvider } from 'vscode';

export class SvgFileDecorationProvider implements FileDecorationProvider {
  async provideFileDecoration(uri: Uri): Promise<FileDecoration | undefined> {
    if (uri.scheme !== 'file' || !uri.path.toLowerCase().endsWith('.svg')) return;

    try {
      const { type } = await workspace.fs.stat(uri);
      if ((type & FileType.File) !== 0) {
        return new FileDecoration('[]', 'SVG 文件');
      }
    } catch {
      // A resource may have disappeared since Explorer requested its decoration.
      return;
    }
  }
}
