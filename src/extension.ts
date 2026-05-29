import * as vscode from 'vscode';
import { RitualsProvider } from './rituals/ritualsProvider';
import { runRitual } from './rituals/runner';
import { AiosCommand, resolveCommandsDir } from './aios/commands';
import { HomePanel } from './home/homePanel';
import { AgentsProvider } from './agents/agentsProvider';
import { spawnAgentFlow } from './agents/spawn';
import { Agent } from './agents/agents';
import { CapabilitiesProvider } from './capabilities/capabilitiesProvider';
import { Capability } from './capabilities/capabilities';

export function activate(context: vscode.ExtensionContext): void {
  const rituals = new RitualsProvider();
  const agents = new AgentsProvider();
  const capabilities = new CapabilitiesProvider();

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('aios.rituals', rituals),
    vscode.window.registerTreeDataProvider('aios.agents', agents),
    vscode.window.registerTreeDataProvider('aios.capabilities', capabilities),

    vscode.commands.registerCommand('aios.openHome', () => HomePanel.createOrShow(context.extensionUri)),

    vscode.commands.registerCommand('aios.refreshRituals', () => rituals.refresh()),
    vscode.commands.registerCommand('aios.refreshAgents', () => agents.refresh()),
    vscode.commands.registerCommand('aios.refreshCapabilities', () => capabilities.refresh()),

    vscode.commands.registerCommand('aios.runRitual', (cmd: AiosCommand) => runRitual(cmd)),
    vscode.commands.registerCommand('aios.spawnAgent', (agent?: Agent) => spawnAgentFlow(agent)),
    vscode.commands.registerCommand('aios.openCapability', async (cap: Capability) => {
      if (!cap?.openPath) return;
      const uri = vscode.Uri.file(cap.openPath);
      if (cap.openPath.endsWith('.md')) {
        await vscode.commands.executeCommand('markdown.showPreview', uri);
      } else {
        const doc = await vscode.workspace.openTextDocument(uri);
        await vscode.window.showTextDocument(doc, { preview: false });
      }
    }),

    vscode.commands.registerCommand('aios.setFrameworkPath', async () => {
      const current = vscode.workspace.getConfiguration('aiosGlass').get<string>('frameworkPath', '~/aios');
      const value = await vscode.window.showInputBox({
        title: 'AIOS framework path',
        prompt: 'Folder containing plugins/aios/commands/  (~ is expanded)',
        value: current,
        ignoreFocusOut: true
      });
      if (value === undefined) return;
      await vscode.workspace
        .getConfiguration('aiosGlass')
        .update('frameworkPath', value, vscode.ConfigurationTarget.Global);
      rituals.refresh();
    }),

    // Reload the tree whenever the framework path changes.
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('aiosGlass.frameworkPath')) { rituals.refresh(); agents.refresh(); capabilities.refresh(); }
    })
  );

  rituals.refresh();
  agents.refresh();
  capabilities.refresh();

  if (!resolveCommandsDir()) {
    void vscode.window.showWarningMessage(
      'AIOS Glass: could not find plugins/aios/commands. Set the framework path.',
      'Set path'
    ).then((choice) => {
      if (choice === 'Set path') void vscode.commands.executeCommand('aios.setFrameworkPath');
    });
  }
}

export function deactivate(): void {
  // nothing to clean up yet
}
