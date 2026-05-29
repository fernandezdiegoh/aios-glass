import * as vscode from 'vscode';
import { Company, CollabSpace, readCompanies, readCollabSpaces } from './spaces';

type Node = GroupNode | CompanyNode | SpaceNode;

class GroupNode extends vscode.TreeItem {
  constructor(label: string, public readonly kind: 'companies' | 'spaces', count: number, icon: string) {
    super(label, vscode.TreeItemCollapsibleState.Expanded);
    this.description = `${count}`;
    this.contextValue = 'aios.spaceGroup';
    this.iconPath = new vscode.ThemeIcon(icon);
  }
}

class CompanyNode extends vscode.TreeItem {
  constructor(public readonly company: Company) {
    super(company.name, vscode.TreeItemCollapsibleState.None);
    this.description = `${company.substrate} · synced ${company.lastSync}`;
    this.tooltip = new vscode.MarkdownString(`**${company.name}** _(${company.substrate})_\n\n\`${company.source}\`\n\nLast sync: ${company.lastSync}`);
    this.contextValue = 'aios.company';
    this.iconPath = new vscode.ThemeIcon('organization');
    this.command = { command: 'aios.companyAction', title: 'Company actions', arguments: [company.name] };
  }
}

class SpaceNode extends vscode.TreeItem {
  constructor(public readonly space: CollabSpace) {
    super(space.name, vscode.TreeItemCollapsibleState.None);
    this.contextValue = 'aios.space';
    this.iconPath = new vscode.ThemeIcon('live-share');
    this.command = { command: 'aios.openCapability', title: 'Open space note', arguments: [{ openPath: space.filePath }] };
  }
}

export class SpacesProvider implements vscode.TreeDataProvider<Node> {
  private readonly _onDidChange = new vscode.EventEmitter<Node | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChange.event;

  private companies: Company[] = [];
  private spaces: CollabSpace[] = [];

  refresh(): void {
    this.companies = readCompanies();
    this.spaces = readCollabSpaces();
    this._onDidChange.fire();
  }

  getTreeItem(element: Node): vscode.TreeItem {
    return element;
  }

  getChildren(element?: Node): Node[] {
    if (!element) {
      return [
        new GroupNode('Companies', 'companies', this.companies.length, 'organization'),
        new GroupNode('Collaboration', 'spaces', this.spaces.length, 'live-share')
      ];
    }
    if (element instanceof GroupNode) {
      return element.kind === 'companies'
        ? this.companies.map((c) => new CompanyNode(c))
        : this.spaces.map((s) => new SpaceNode(s));
    }
    return [];
  }
}
