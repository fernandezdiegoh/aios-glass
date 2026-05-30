import * as vscode from 'vscode';
import { launchSpawn, launchPrompt } from '../rituals/runner';

/**
 * Frequent tasks: intent-first launchers. The non-dev surface — the operator
 * picks *what they want done* (a verb), and Glass routes to the right AIOS
 * mechanism (agent / command / skill) without exposing which. Distinct from the
 * Quick card, which browses BY mechanism.
 *
 * Every task launches in a fresh terminal (clearest for a non-dev: "I clicked,
 * something started"). Agents carry their own context icon via launchSpawn.
 */
export interface FreqTask {
  id: string;
  label: string;
  kind: 'agent' | 'command' | 'skill';
  target: string;
  /** tooltip — says plainly what happens */
  hint: string;
  /** optional one-line seed prompt; omit to launch straight into the interview */
  prompt?: string;
}

export const FREQUENT_TASKS: FreqTask[] = [
  { id: 'email',       label: 'Draft an email',     kind: 'agent',   target: 'email-drafter',      hint: 'Spawn the email-drafter agent',                              prompt: "What's the email about? (who + purpose)" },
  { id: 'post',        label: 'Write a post',       kind: 'agent',   target: 'content-writer',     hint: 'Spawn the content-writer agent (LinkedIn / X / Substack)',   prompt: "What's the post about? (topic + platform)" },
  { id: 'deck',        label: 'Create a deck',      kind: 'agent',   target: 'deck-builder',       hint: 'Spawn the deck-builder agent',                               prompt: "What's the deck about?" },
  { id: 'research',    label: 'Deep research',      kind: 'agent',   target: 'market-researcher',  hint: 'Spawn the market-researcher agent for a deep dive',          prompt: 'What should I research?' },
  { id: 'meeting',     label: 'Prep a meeting',     kind: 'agent',   target: 'meeting-prepper',    hint: 'Spawn the meeting-prepper agent',                            prompt: 'Which meeting? (who + when + purpose)' },
  { id: 'clarity',     label: 'Get clarity',        kind: 'agent',   target: 'decision-journaler', hint: 'Think a decision through with the decision-journaler',        prompt: 'What are you trying to decide or get clear on?' },
  { id: 'ingest',      label: 'Ingest something',   kind: 'command', target: 'ingest',             hint: 'Turn a URL / file / transcript into structured vault context (/aios:ingest)', prompt: 'What to ingest? (URL, file path, or topic — blank to be guided)' },
  { id: 'infographic', label: 'Make an infographic',kind: 'skill',   target: 'infographic-builder',hint: 'Turn a doc or an /ingest reflection into a shareable infographic',           prompt: 'From what? (a doc, an /ingest reflection, or a topic — blank to be guided)' },
];

export async function runFrequentTask(id: string): Promise<void> {
  const t = FREQUENT_TASKS.find((x) => x.id === id);
  if (!t) return;

  let seed: string | undefined;
  if (t.prompt) {
    seed = await vscode.window.showInputBox({
      title: t.label,
      prompt: t.prompt,
      placeHolder: 'Optional — leave blank and the agent will interview you',
      ignoreFocusOut: true,
    });
    if (seed === undefined) return; // cancelled
  }
  const s = seed?.trim();

  if (t.kind === 'agent') {
    await launchSpawn(t.target, s || undefined);
  } else if (t.kind === 'command') {
    await launchPrompt(`/aios:${t.target}${s ? ' ' + s : ''}`);
  } else {
    // skill — natural language resolves both in the REPL and as an initial arg
    await launchPrompt(`Use the ${t.target} skill.${s ? ' ' + s : ''}`);
  }
}
