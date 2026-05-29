import * as vscode from 'vscode';
import { AiosCommand, Cadence, discoverCommands } from '../aios/commands';

type Node = CadenceNode | RitualNode;

class CadenceNode extends vscode.TreeItem {
  constructor(public readonly cadence: Cadence, count: number) {
    super(cadence, vscode.TreeItemCollapsibleState.Expanded);
    this.description = `${count}`;
    this.contextValue = 'aios.cadence';
    this.iconPath = new vscode.ThemeIcon('symbol-namespace');
  }
}

class RitualNode extends vscode.TreeItem {
  constructor(public readonly cmd: AiosCommand) {
    super(`/aios:${cmd.name}`, vscode.TreeItemCollapsibleState.None);
    this.description = cmd.argumentHint ? `${cmd.description}  ⌥ args` : cmd.description;
    this.tooltip = new vscode.MarkdownString(
      `**/aios:${cmd.name}**\n\n${cmd.description}${cmd.argumentHint ? `\n\n_args:_ \`${cmd.argumentHint}\`` : ''}`
    );
    this.contextValue = 'aios.ritual';
    this.iconPath = new vscode.ThemeIcon('play-circle');
    this.command = {
      command: 'aios.runRitual',
      title: 'Run Ritual',
      arguments: [cmd]
    };
  }
}

export class RitualsProvider implements vscode.TreeDataProvider<Node> {
  private readonly _onDidChange = new vscode.EventEmitter<Node | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChange.event;

  private commands: AiosCommand[] = [];

  refresh(): void {
    this.commands = discoverCommands();
    this._onDidChange.fire();
  }

  getTreeItem(element: Node): vscode.TreeItem {
    return element;
  }

  getChildren(element?: Node): Node[] {
    if (!element) {
      // Top level: cadence groups, in fixed order, only those with commands.
      const order: Cadence[] = ['Daily', 'Weekly', 'Bi-weekly', 'Monthly', 'As needed'];
      return order
        .map((c) => ({ c, items: this.commands.filter((cmd) => cmd.cadence === c) }))
        .filter((g) => g.items.length > 0)
        .map((g) => new CadenceNode(g.c, g.items.length));
    }
    if (element instanceof CadenceNode) {
      return this.commands
        .filter((cmd) => cmd.cadence === element.cadence)
        .map((cmd) => new RitualNode(cmd));
    }
    return [];
  }
}
