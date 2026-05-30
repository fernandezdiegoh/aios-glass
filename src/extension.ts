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
import { SpacesProvider } from './spaces/spacesProvider';
import { companyAction, collaborateAction } from './spaces/spacesActions';
import { launchAios, runRitualPicker } from './rituals/runner';
import { skillsPicker } from './capabilities/capabilities';
import { openConfigMenu } from './home/configMenu';
import { createCustom, CreateKind } from './create/create';
import { frameworkRoot } from './home/vault';
import * as path from 'path';
import * as fs from 'fs';

const DOC_FILES: Record<string, string> = {
  cheatsheet: 'CHEATSHEET.md',
  intent: 'INTENT.md',
  user: 'USER.md',
  tools: 'TOOLS.md',
  readme: 'README.md'
};

export function activate(context: vscode.ExtensionContext): void {
  const rituals = new RitualsProvider();
  const agents = new AgentsProvider();
  const capabilities = new CapabilitiesProvider();
  const spaces = new SpacesProvider();

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('aios.rituals', rituals),
    vscode.window.registerTreeDataProvider('aios.agents', agents),
    vscode.window.registerTreeDataProvider('aios.capabilities', capabilities),
    vscode.window.registerTreeDataProvider('aios.spaces', spaces),

    vscode.commands.registerCommand('aios.openHome', () => HomePanel.createOrShow(context.extensionUri)),

    vscode.commands.registerCommand('aios.openWalkthrough', () =>
      vscode.commands.executeCommand('workbench.action.openWalkthrough', 'the-aios.aios-glass#aios.gettingStarted', false)),

    vscode.commands.registerCommand('aios.refreshRituals', () => rituals.refresh()),
    vscode.commands.registerCommand('aios.refreshAgents', () => agents.refresh()),
    vscode.commands.registerCommand('aios.refreshCapabilities', () => capabilities.refresh()),
    vscode.commands.registerCommand('aios.refreshSpaces', () => spaces.refresh()),

    vscode.commands.registerCommand('aios.companyAction', (name?: string) => companyAction(name)),
    vscode.commands.registerCommand('aios.collaborateAction', () => collaborateAction()),
    vscode.commands.registerCommand('aios.updateFramework', () => launchAios('update')),

    vscode.commands.registerCommand('aios.openConfigMenu', () => openConfigMenu()),
    vscode.commands.registerCommand('aios.openDoc', async (key: string) => {
      const root = frameworkRoot();
      const file = DOC_FILES[key];
      if (!root || !file) return;
      const p = path.join(root, file);
      if (!fs.existsSync(p)) {
        void vscode.window.showWarningMessage(`AIOS Glass: ${file} not found at the framework root.`);
        return;
      }
      await vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.file(p));
    }),
    vscode.commands.registerCommand('aios.openSource', () => vscode.commands.executeCommand('markdown.showSource')),
    vscode.commands.registerCommand('aios.runRitualPicker', () => runRitualPicker()),
    vscode.commands.registerCommand('aios.skillsPicker', () => skillsPicker()),
    vscode.commands.registerCommand('aios.createCustom', async (kind?: CreateKind) => {
      if (!kind) {
        const pick = await vscode.window.showQuickPick(['agent', 'skill', 'plugin'], { title: 'Create a new custom…' });
        if (!pick) return;
        kind = pick as CreateKind;
      }
      await createCustom(kind);
    }),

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
      if (e.affectsConfiguration('aiosGlass.frameworkPath')) { rituals.refresh(); agents.refresh(); capabilities.refresh(); spaces.refresh(); }
    })
  );

  rituals.refresh();
  agents.refresh();
  capabilities.refresh();
  spaces.refresh();

  // First-run: open the Getting Started walkthrough once.
  if (!context.globalState.get('aios.walkthroughShown')) {
    void context.globalState.update('aios.walkthroughShown', true);
    void vscode.commands.executeCommand('aios.openWalkthrough');
  }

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
