import * as vscode from 'vscode';
import { Agent, discoverAgents, groupAgents } from './agents';

type Node = GroupNode | AgentNode;

class GroupNode extends vscode.TreeItem {
  constructor(public readonly group: string, count: number) {
    super(group, vscode.TreeItemCollapsibleState.Collapsed);
    this.description = `${count}`;
    this.contextValue = 'aios.agentGroup';
    this.iconPath = new vscode.ThemeIcon('symbol-namespace');
  }
}

class AgentNode extends vscode.TreeItem {
  constructor(public readonly agent: Agent) {
    super(agent.name, vscode.TreeItemCollapsibleState.None);
    this.description = agent.description;
    this.tooltip = new vscode.MarkdownString(`**${agent.name}** _(${agent.group})_\n\n${agent.description}`);
    this.contextValue = 'aios.agent';
    this.iconPath = new vscode.ThemeIcon('person');
    this.command = { command: 'aios.spawnAgent', title: 'Spawn Agent', arguments: [agent] };
  }
}

export class AgentsProvider implements vscode.TreeDataProvider<Node> {
  private readonly _onDidChange = new vscode.EventEmitter<Node | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChange.event;

  private grouped = new Map<string, Agent[]>();

  refresh(): void {
    this.grouped = groupAgents(discoverAgents());
    this._onDidChange.fire();
  }

  getTreeItem(element: Node): vscode.TreeItem {
    return element;
  }

  getChildren(element?: Node): Node[] {
    if (!element) {
      return [...this.grouped.entries()].map(([group, items]) => new GroupNode(group, items.length));
    }
    if (element instanceof GroupNode) {
      return (this.grouped.get(element.group) ?? []).map((a) => new AgentNode(a));
    }
    return [];
  }
}
