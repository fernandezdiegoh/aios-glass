import * as vscode from 'vscode';
import { launchSpawn, launchAios, launchSkill, revealAgentTerminal } from '../rituals/runner';
import { listRunningAgents } from '../agents/running';
import { discoverAgents } from '../agents/agents';
import { discoverCommands } from '../aios/commands';
import { discoverSkills } from '../capabilities/capabilities';

/**
 * Frequent tasks: intent-first launchers. The operator picks *what they want
 * done* (a verb) and Glass routes to the right AIOS mechanism (agent / command
 * / skill) without exposing which.
 *
 * The list is user-editable and persisted in the extension's globalState
 * (per-machine). The built-ins below seed it; the operator can add their own
 * (picking a real agent/command/skill) and remove any — including defaults.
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
  { id: 'email',       label: 'Draft an email',      kind: 'agent',   target: 'email-drafter',       hint: 'Spawn the email-drafter agent',                              prompt: "What's the email about? (who + purpose)" },
  { id: 'post',        label: 'Write a post',        kind: 'agent',   target: 'content-writer',      hint: 'Spawn the content-writer agent (LinkedIn / X / Substack)',   prompt: "What's the post about? (topic + platform)" },
  { id: 'deck',        label: 'Create a deck',       kind: 'agent',   target: 'deck-builder',        hint: 'Spawn the deck-builder agent',                               prompt: "What's the deck about?" },
  { id: 'research',    label: 'Deep research',       kind: 'agent',   target: 'market-researcher',   hint: 'Spawn the market-researcher agent for a deep dive',          prompt: 'What should I research?' },
  { id: 'meeting',     label: 'Prep a meeting',      kind: 'agent',   target: 'meeting-prepper',     hint: 'Spawn the meeting-prepper agent',                            prompt: 'Which meeting? (who + when + purpose)' },
  { id: 'clarity',     label: 'Get clarity',         kind: 'agent',   target: 'decision-journaler',  hint: 'Think a decision through with the decision-journaler',        prompt: 'What are you trying to decide or get clear on?' },
  { id: 'ingest',      label: 'Ingest something',    kind: 'command', target: 'ingest',              hint: 'Turn a URL / file / transcript into structured vault context (/aios:ingest)', prompt: 'What to ingest? (URL, file path, or topic — blank to be guided)' },
  { id: 'infographic', label: 'Make an infographic', kind: 'skill',   target: 'infographic-builder', hint: 'Turn a doc or an /ingest reflection into a shareable infographic',           prompt: 'From what? (a doc, an /ingest reflection, or a topic — blank to be guided)' },
];

const STORE_KEY = 'aios.frequentTasks.v1';
let store: vscode.Memento | undefined;

/** Wire persistence — call once from activate(). */
export function initFrequentTasks(ctx: vscode.ExtensionContext): void {
  store = ctx.globalState;
}

function getTasks(): FreqTask[] {
  // `undefined` = never edited → seed with the built-ins. An empty array means
  // the operator deliberately removed everything (don't resurrect defaults).
  const saved = store?.get<FreqTask[]>(STORE_KEY);
  return saved === undefined ? [...FREQUENT_TASKS] : saved;
}

async function saveTasks(list: FreqTask[]): Promise<void> {
  await store?.update(STORE_KEY, list);
}

/** Launch a task by id (looked up in the live, possibly-customized list). */
export async function runFrequentTask(id: string): Promise<void> {
  const t = getTasks().find((x) => x.id === id);
  if (t) return runTask(t);
}

async function runTask(t: FreqTask): Promise<void> {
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
  const s = seed?.trim() || undefined;

  // Commands + skills run IN-SESSION via runInSession — honoring Terminal Control
  // (ask/active) + live-Claude detection, exactly like "Load a skill".
  if (t.kind === 'command') { await launchAios(t.target, s); return; }
  if (t.kind === 'skill') { await launchSkill(t.target, s); return; }

  // Agents spawn a named worker. Offer a name (prefilled with the agent) so you
  // can run several side by side — a renamed session still loads the agent via
  // the wrapper's fuzzy/keyword match (e.g. email-john → email-drafter).
  const raw = await vscode.window.showInputBox({
    title: t.label,
    prompt: 'Name this session — Enter to accept, or rename to run several side by side',
    value: t.target,
    ignoreFocusOut: true,
    validateInput: (v) => {
      const x = v.trim();
      if (!x) return undefined; // blank → falls back to the agent name
      return /^[a-z0-9][a-z0-9-]*$/.test(x) ? undefined : 'Lowercase letters, numbers and hyphens only (e.g. email-john).';
    }
  });
  if (raw === undefined) return; // cancelled
  const name = raw.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') || t.target;

  // Collision guard: a live session with this name shares respawn/session files.
  const live = (await listRunningAgents()).find((a) => a.name === name);
  if (live) {
    const choice = await vscode.window.showQuickPick(
      [{ label: '$(eye) Reveal it', id: 'reveal' }, { label: '$(add) Spawn anyway', id: 'spawn' }],
      { title: `"${name}" is already running (pid ${live.pid})`, placeHolder: 'It would share the same session files — what do you want?' }
    );
    if (!choice) return;
    if (choice.id === 'reveal') { await revealAgentTerminal(name, live.pid); return; }
  }

  await launchSpawn(name, s);
}

type MenuItem = vscode.QuickPickItem & { task?: FreqTask; add?: boolean };

/** Open the frequent-tasks menu: pick to run, trash-button to remove, "add" to create. */
export async function openFrequentMenu(): Promise<void> {
  const qp = vscode.window.createQuickPick<MenuItem>();
  qp.title = 'Frequent tasks';
  qp.placeholder = 'Pick a task to run — trash to remove, or add your own';
  const removeBtn: vscode.QuickInputButton = { iconPath: new vscode.ThemeIcon('trash'), tooltip: 'Remove this task' };

  const refresh = () => {
    const tasks = getTasks();
    const items: MenuItem[] = tasks.map((t) => ({ label: t.label, description: t.hint, task: t, buttons: [removeBtn] }));
    items.push({ label: '', kind: vscode.QuickPickItemKind.Separator });
    items.push({ label: '$(add) Add a frequent task', add: true });
    qp.items = items;
  };
  refresh();

  qp.onDidTriggerItemButton(async (e) => {
    const t = e.item.task;
    if (!t) return;
    await saveTasks(getTasks().filter((x) => x.id !== t.id));
    refresh();
  });

  qp.onDidAccept(async () => {
    const sel = qp.selectedItems[0];
    if (!sel) return;
    if (sel.add) { qp.hide(); await addFrequentTask(); return; }
    if (sel.task) { qp.hide(); await runTask(sel.task); }
  });

  qp.onDidHide(() => qp.dispose());
  qp.show();
}

/** Add a custom frequent task — pick a real agent / command / skill as its target. */
async function addFrequentTask(): Promise<void> {
  const label = await vscode.window.showInputBox({
    title: 'Add a frequent task',
    prompt: 'Button label',
    placeHolder: 'e.g. Summarize a PDF',
    ignoreFocusOut: true,
  });
  if (!label?.trim()) return;

  const kindPick = await vscode.window.showQuickPick(
    [
      { label: '$(person) Agent', mech: 'agent' as const, detail: 'Spawn an AIOS agent' },
      { label: '$(terminal) Command', mech: 'command' as const, detail: 'Run an /aios: command' },
      { label: '$(sparkle) Skill', mech: 'skill' as const, detail: 'Load a skill' },
    ],
    { title: 'Add a frequent task — what runs it?', placeHolder: 'Pick a mechanism' }
  );
  if (!kindPick) return;
  const kind = kindPick.mech;

  let target: string | undefined;
  if (kind === 'agent') {
    target = (await vscode.window.showQuickPick(
      discoverAgents().map((a) => ({ label: a.name, description: a.group, detail: a.description })),
      { title: 'Which agent?', placeHolder: 'Pick an agent', matchOnDetail: true }
    ))?.label;
  } else if (kind === 'command') {
    target = (await vscode.window.showQuickPick(
      discoverCommands().map((c) => ({ label: c.name, description: c.description })),
      { title: 'Which command?', placeHolder: 'Pick a command', matchOnDescription: true }
    ))?.label;
  } else {
    target = (await vscode.window.showQuickPick(
      discoverSkills().map((s) => ({ label: s.name, description: s.description })),
      { title: 'Which skill?', placeHolder: 'Pick a skill', matchOnDescription: true }
    ))?.label;
  }
  if (!target) return;

  const prompt = await vscode.window.showInputBox({
    title: 'Add a frequent task',
    prompt: 'Optional question to ask each time it runs (blank = none)',
    placeHolder: "e.g. What's it about?",
    ignoreFocusOut: true,
  });
  if (prompt === undefined) return; // cancelled

  const list = getTasks();
  const slug = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const id = `u-${slug || 'task'}-${list.length}`;
  list.push({ id, label: label.trim(), kind, target, hint: `${kind}: ${target}`, prompt: prompt.trim() || undefined });
  await saveTasks(list);

  await openFrequentMenu(); // reopen so the new task is visible
}
