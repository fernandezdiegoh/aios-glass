import * as vscode from 'vscode';
import { launchPrompt } from '../rituals/runner';

export type CreateKind = 'agent' | 'skill' | 'plugin' | 'command' | 'template' | 'hook' | 'mcp';

interface KindSpec {
  label: string;
  path: string;
  guidance: string;
}

const SPECS: Record<CreateKind, KindSpec> = {
  agent: {
    label: 'Agent',
    path: 'agents/custom/{name}.md',
    guidance: 'Use the agent template and agents/_index.md conventions (frontmatter with name, description, and tags that include "agent"); update agents/custom/_index.md.'
  },
  skill: {
    label: 'Skill',
    path: 'skills/custom/{name}/SKILL.md',
    guidance: 'Use the skill-creator / writing-skills skill and the skills/ conventions; update skills/custom/_index.md if present.'
  },
  plugin: {
    label: 'Plugin',
    path: 'plugins/custom/{name}/',
    guidance: 'Follow CLAUDE.md plugin conventions: .claude-plugin/plugin.json + a starter command; register in .claude-plugin/marketplace.json.'
  },
  command: {
    label: 'Command',
    path: 'plugins/custom/{plugin}/commands/{name}.md',
    guidance: 'Operator commands live in your own plugin (never inside aios). Create or extend a custom plugin and add commands/{name}.md per CLAUDE.md.'
  },
  template: {
    label: 'Template',
    path: 'templates/custom/{name}',
    guidance: 'Follow the templates/ conventions; add it to templates/_index.md.'
  },
  hook: {
    label: 'Hook',
    path: 'hooks/custom/{name}',
    guidance: 'Follow the hooks/ conventions; place it in hooks/custom/ and wire it via settings.json. (Hooks are not standard custom/ skill-style elements — scaffold per the hook pipeline.)'
  },
  mcp: {
    label: 'MCP server',
    path: 'mcps/custom/{name}-mcp/',
    guidance: 'Follow mcps/_index.md → "Adding a new MCP": vendor under mcps/custom/{name}-mcp/ with its own README + auth instructions, add an install block to mcps/setup.sh, and register via `claude mcp add`. (MCPs are not standard custom/ skill-style elements.)'
  }
};

export const CREATE_KINDS: CreateKind[] = ['agent', 'skill', 'plugin', 'command', 'template', 'hook', 'mcp'];

/**
 * Launch the AIOS builder for a new custom element. Rather than a one-shot
 * scaffold, this starts an interactive native-Claude session prompted to act
 * as a builder: interview for purpose/context/repos, pull the right
 * best-practices (skill-creator, templates, conventions), then scaffold a
 * compliant element under the matching custom/ location.
 */
export async function createCustom(kind: CreateKind): Promise<void> {
  const spec = SPECS[kind];
  const seed = await vscode.window.showInputBox({
    title: `New custom ${spec.label.toLowerCase()}`,
    prompt: 'What do you want to build? (optional — the builder will interview you)',
    placeHolder: `e.g. a ${spec.label.toLowerCase()} that …`,
    ignoreFocusOut: true
  });
  if (seed === undefined) return; // cancelled

  const prompt =
    `You are the AIOS builder. Help me create a new custom ${spec.label} for my AIOS. ` +
    `First, interview me: ask for its purpose, the context/repos involved, and any reference material — do not write files yet. ` +
    `Then pull the relevant best practices and scaffolding: ${spec.guidance} ` +
    `Scaffold a fully compliant ${spec.label} at ${spec.path} and confirm the plan with me before writing.` +
    (seed.trim() ? ` Here's the starting idea: ${seed.trim()}` : '');

  await launchPrompt(prompt);
}
