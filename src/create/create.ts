import * as vscode from 'vscode';
import { launchPrompt } from '../rituals/runner';

export type CreateKind = 'agent' | 'skill' | 'plugin';

/**
 * "Create new" flow: collect a name + purpose, then launch native Claude with
 * a scaffolding prompt. Glass kicks off the work; Claude writes the files into
 * the framework's custom/ folders following its own conventions.
 */
export async function createCustom(kind: CreateKind): Promise<void> {
  const name = await vscode.window.showInputBox({
    title: `New custom ${kind}`,
    prompt: `Name (kebab-case)`,
    placeHolder: `e.g. my-${kind}`,
    ignoreFocusOut: true,
    validateInput: (v) => (/^[a-z0-9][a-z0-9-]*$/.test(v.trim()) ? undefined : 'Use lowercase letters, numbers and hyphens')
  });
  if (!name || !name.trim()) return;

  const purpose = await vscode.window.showInputBox({
    title: `New custom ${kind}: ${name.trim()}`,
    prompt: `What should this ${kind} do?`,
    placeHolder: 'One or two sentences',
    ignoreFocusOut: true
  });
  if (purpose === undefined) return;

  const n = name.trim();
  const p = purpose.trim() || '(purpose unspecified — ask me)';
  const prompts: Record<CreateKind, string> = {
    agent: `Create a new custom AIOS agent named "${n}". Purpose: ${p}. Scaffold it at agents/custom/${n}.md from the agent template, with frontmatter (name, description, tags including 'agent'), and update agents/custom/_index.md.`,
    skill: `Create a new custom AIOS skill named "${n}". Purpose: ${p}. Use the skill-creator / writing-skills approach; write it at skills/custom/${n}/SKILL.md with proper frontmatter (name, description), and update skills/custom/_index.md if present.`,
    plugin: `Create a new custom AIOS plugin named "${n}". Purpose: ${p}. Scaffold plugins/custom/${n}/ with .claude-plugin/plugin.json and a starter command, per CLAUDE.md plugin conventions, and register it in .claude-plugin/marketplace.json.`
  };
  await launchPrompt(prompts[kind]);
}
