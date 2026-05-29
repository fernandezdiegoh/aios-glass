import * as vscode from 'vscode';
import { Agent, discoverAgents } from './agents';
import { launchSpawn } from '../rituals/runner';

/**
 * The spawn flow: pick an agent (unless preselected) → enter an optional task
 * → launch the `spawn` wrapper. Triggered from the Agents tree (preselected)
 * or the Home "Spawn agent" card (picker).
 */
export async function spawnAgentFlow(preselected?: Agent): Promise<void> {
  let agent = preselected;

  if (!agent) {
    const agents = discoverAgents();
    if (agents.length === 0) {
      void vscode.window.showWarningMessage('AIOS Glass: no agents found under agents/.');
      return;
    }
    const pick = await vscode.window.showQuickPick(
      agents.map((a) => ({
        label: a.name,
        description: a.group,
        detail: a.description,
        agent: a
      })),
      { title: 'Spawn an AIOS agent', placeHolder: 'Pick an agent', matchOnDescription: true, matchOnDetail: true }
    );
    if (!pick) return;
    agent = pick.agent;
  }

  const task = await vscode.window.showInputBox({
    title: `spawn ${agent.name}`,
    prompt: 'Task for this agent (optional — leave blank to start it idle)',
    placeHolder: agent.description || 'e.g. Review the Q1 financials',
    ignoreFocusOut: true
  });
  if (task === undefined) return; // cancelled

  await launchSpawn(agent.name, task);
}
