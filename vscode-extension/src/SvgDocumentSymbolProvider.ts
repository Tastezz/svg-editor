import * as vscode from "vscode";
import { SvgOutlineParser, type SvgOutlineElement } from "./SvgOutlineParser";

export class SvgDocumentSymbolProvider implements vscode.DocumentSymbolProvider {
  constructor(private readonly parser = new SvgOutlineParser()) {}

  provideDocumentSymbols(document: vscode.TextDocument, token: vscode.CancellationToken): vscode.DocumentSymbol[] {
    if (token.isCancellationRequested) return [];
    return this.parser.parse(document.getText()).map((root) => this.toSymbol(document, root));
  }

  private toSymbol(document: vscode.TextDocument, element: SvgOutlineElement): vscode.DocumentSymbol {
    const nameStart = element.start + 1;
    const range = new vscode.Range(document.positionAt(element.start), document.positionAt(element.end));
    const selection = new vscode.Range(document.positionAt(nameStart), document.positionAt(nameStart + element.name.length));
    const kind = element.children.length > 0 ? vscode.SymbolKind.Object : vscode.SymbolKind.Field;
    const symbol = new vscode.DocumentSymbol(element.label, "", kind, range, selection);
    symbol.children = element.children.map((child) => this.toSymbol(document, child));
    return symbol;
  }
}
