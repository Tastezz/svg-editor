const assert = require('node:assert/strict');
const vscode = require('vscode');
const { SvgFileDecorationProvider } = require('../out/SvgFileDecorationProvider.js');

async function outline(uri) {
  return vscode.commands.executeCommand('vscode.executeDocumentSymbolProvider', uri);
}

async function replaceOnce(document, before, after) {
  const source = document.getText();
  const offset = source.indexOf(before);
  assert.notEqual(offset, -1, 'expected text to edit: ' + before);
  const edit = new vscode.WorkspaceEdit();
  edit.replace(document.uri, new vscode.Range(
    document.positionAt(offset), document.positionAt(offset + before.length)
  ), after);
  assert.equal(await vscode.workspace.applyEdit(edit), true);
}

async function run() {
  const extension = vscode.extensions.getExtension('svg-lab.svg-workbench');
  assert.ok(extension, 'extension should be present in the development host');
  await extension.activate();
  assert.ok(extension.isActive);

  const folder = vscode.workspace.workspaceFolders[0].uri;
  const uri = vscode.Uri.joinPath(folder, 'example.svg');
  const original = await vscode.workspace.fs.readFile(uri);
  const decoration = new SvgFileDecorationProvider();
  assert.equal((await decoration.provideFileDecoration(uri)).badge, '[]');
  for (const entry of ['notes.txt', 'folder.svg', 'missing.svg']) {
    assert.equal(await decoration.provideFileDecoration(vscode.Uri.joinPath(folder, entry)), undefined, entry);
  }
  console.log('PASS 仅 SVG 文件获得 [] 标记');

  const document = await vscode.workspace.openTextDocument(uri);
  await vscode.window.showTextDocument(document);
  const roots = await outline(uri);
  assert.equal(roots.length, 1);
  const [root] = roots;
  assert.equal(root.name, 'svg');
  assert.deepEqual(root.children.map(node => node.name), ['g#flow']);
  const flow = root.children[0];
  assert.deepEqual(flow.children.map(node => node.name), ['g#step', 'circle#finish']);
  const step = flow.children[0];
  assert.deepEqual(step.children.map(node => node.name), ['rect#start', 'text']);
  const rect = step.children[0];
  const rectSource = document.lineAt(3).text.trim();
  assert.equal(rect.selectionRange.start.line, 3);
  assert.equal(document.getText(rect.selectionRange), 'rect');
  assert.equal(document.getText(rect.range), rectSource);
  assert.equal(document.getText(root.range), document.getText().trim());
  console.log('PASS 注册的大纲提供器返回嵌套节点、匿名节点与精确源码范围');

  await replaceOnce(document, 'id="start"', 'id="end"');
  assert.ok(document.isDirty, 'edits must be visible without saving');
  const [edited] = await outline(uri);
  assert.equal(edited.children[0].children[0].children[0].name, 'rect#end');
  console.log('PASS 未保存的 id 修改更新大纲');

  await replaceOnce(document, '</svg>', '</sv');
  // VS Code can return undefined when its registered providers have no symbols.
  assert.deepEqual((await outline(uri)) ?? [], []);
  await replaceOnce(document, '</sv', '</svg>');
  const [recovered] = await outline(uri);
  assert.equal(recovered.children[0].children[0].children[0].name, 'rect#end');
  assert.equal(extension.isActive, true);
  assert.deepEqual(await vscode.workspace.fs.readFile(uri), original);
  console.log('PASS 不完整 XML 清空大纲，修复后恢复，磁盘字节一致');
}

module.exports = { run };
