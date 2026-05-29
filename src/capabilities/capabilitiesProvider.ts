import * as vscode from 'vscode';
import { Capability, CapabilitySets, discoverCapabilities } from './capabilities';

type Node = CategoryNode | CapabilityNode;

interface CategoryDef {
  label: string;
  key: keyof CapabilitySets;
  icon: string;
}

const CATEGORIES: CategoryDef[] = [
  { label: 'Skills', key: 'skills', icon: 'symbol-method' },
  { label: 'MCPs', key: 'mcps', icon: 'plug' },
  { label: 'Plugins', key: 'plugins', icon: 'extensions' }
];

class CategoryNode extends vscode.TreeItem {
  constructor(public readonly def: CategoryDef, count: number) {
    super(def.label, vscode.TreeItemCollapsibleState.Collapsed);
    this.description = `${count}`;
    this.contextValue = 'aios.capCategory';
    this.iconPath = new vscode.ThemeIcon(def.icon);
  }
}

class CapabilityNode extends vscode.TreeItem {
  constructor(public readonly cap: Capability) {
    super(cap.name, vscode.TreeItemCollapsibleState.None);
    this.description = cap.description ? `${cap.group} · ${cap.description}` : cap.group;
    this.tooltip = new vscode.MarkdownString(
      `**${cap.name}** _(${cap.group})_${cap.description ? `\n\n${cap.description}` : ''}`
    );
    this.contextValue = `aios.${cap.kind}`;
    this.iconPath = new vscode.ThemeIcon(cap.kind === 'mcp' ? 'plug' : cap.kind === 'plugin' ? 'extensions' : 'symbol-method');
    if (cap.openPath) {
      this.command = { command: 'aios.openCapability', title: 'Open', arguments: [cap] };
    }
  }
}

export class CapabilitiesProvider implements vscode.TreeDataProvider<Node> {
  private readonly _onDidChange = new vscode.EventEmitter<Node | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChange.event;

  private sets: CapabilitySets = { skills: [], mcps: [], plugins: [] };

  refresh(): void {
    this.sets = discoverCapabilities();
    this._onDidChange.fire();
  }

  getTreeItem(element: Node): vscode.TreeItem {
    return element;
  }

  getChildren(element?: Node): Node[] {
    if (!element) {
      return CATEGORIES.map((def) => new CategoryNode(def, this.sets[def.key].length));
    }
    if (element instanceof CategoryNode) {
      return this.sets[element.def.key].map((c) => new CapabilityNode(c));
    }
    return [];
  }
}
