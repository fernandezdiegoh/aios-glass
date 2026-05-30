import * as vscode from 'vscode';
import { AiosCommand, discoverCommands, expandHome, resolveCommandsDir } from '../aios/commands';
import * as path from 'path';

/**
 * The core "glass" mechanic of AIOS Glass: a click in the UI launches the
 * existing AIOS slash command via native Claude Code in an integrated
 * terminal. We trigger the engine; we don't reimplement it.
 */
const DEDICATED_NAME = 'AIOS · Claude';

function frameworkRoot(): string | undefined {
  // The commands dir is <root>/plugins/aios/commands — walk back to <root>.
  const dir = resolveCommandsDir();
  if (dir) return path.resolve(dir, '..', '..', '..');
  const configured = vscode.workspace.getConfiguration('aiosGlass').get<string>('frameworkPath', '~/aios');
  return configured ? expandHome(configured) : undefined;
}

/**
 * Resolve the terminal to run in, honoring `aiosGlass.terminalMode`:
 * dedicated (reuse one named terminal) · active (current, else new) ·
 * new (always fresh) · ask (pick existing or new each time).
 */
async function getTerminal(): Promise<vscode.Terminal | undefined> {
  const mode = vscode.workspace.getConfiguration('aiosGlass').get<string>('terminalMode', 'dedicated');
  const cwd = frameworkRoot();

  switch (mode) {
    case 'new':
      return vscode.window.createTerminal({ name: DEDICATED_NAME, cwd });

    case 'active':
      return vscode.window.activeTerminal ?? vscode.window.createTerminal({ name: DEDICATED_NAME, cwd });

    case 'ask': {
      const NEW = '＋ New terminal';
      const names = vscode.window.terminals.map((t) => t.name);
      const choice = await vscode.window.showQuickPick([NEW, ...names], {
        title: 'Run native Claude in…',
        placeHolder: 'Pick a terminal'
      });
      if (choice === undefined) return undefined; // cancelled
      if (choice === NEW) return vscode.window.createTerminal({ name: DEDICATED_NAME, cwd });
      return vscode.window.terminals.find((t) => t.name === choice)
        ?? vscode.window.createTerminal({ name: DEDICATED_NAME, cwd });
    }

    case 'dedicated':
    default:
      return vscode.window.terminals.find((t) => t.name === DEDICATED_NAME)
        ?? vscode.window.createTerminal({ name: DEDICATED_NAME, cwd });
  }
}

/**
 * Run an AIOS ritual. If the command declares an `argument-hint`, prompt for
 * the (optional) argument string first — this is the seed of the future
 * "args-as-forms" surface; for now it's a single input box.
 */
export async function runRitual(command: AiosCommand): Promise<void> {
  let slash = `/aios:${command.name}`;

  if (command.argumentHint) {
    const arg = await vscode.window.showInputBox({
      title: `/aios:${command.name}`,
      prompt: `Arguments (optional) — ${command.argumentHint}`,
      placeHolder: command.argumentHint,
      ignoreFocusOut: true
    });
    if (arg === undefined) return; // user cancelled
    if (arg.trim()) slash += ` ${arg.trim()}`;
  }

  await launchSlash(slash);
}

/** Quick-pick across all commands, then run the chosen one (Home "Run a command"). */
export async function runRitualPicker(): Promise<void> {
  const cmds = discoverCommands();
  const pick = await vscode.window.showQuickPick(
    cmds.map((c) => ({ label: `/aios:${c.name}`, description: c.cadence, detail: c.description, cmd: c })),
    { title: 'Run an AIOS command', placeHolder: 'Pick a command', matchOnDetail: true }
  );
  if (pick) await runRitual(pick.cmd);
}

/** Launch an /aios:<name> command directly (no arg prompt) — used by Home cards. */
export async function launchAios(name: string, args?: string): Promise<void> {
  await launchSlash(`/aios:${name}${args ? ` ${args}` : ''}`);
}

/** Invoke a skill in native Claude (skills are triggered as `/<skill-name>`). */
export async function launchSkill(name: string): Promise<void> {
  await launchSlash(`/${name}`);
}

/** Launch native Claude with a natural-language prompt (used by "create new" flows). */
export async function launchPrompt(text: string): Promise<void> {
  const claude = claudeBin();
  const terminal = await getTerminal();
  if (!terminal) return;
  terminal.show(true);
  terminal.sendText(`${claude}${rcFlag()} ${shellQuote(text)}`);
}

/** Resume a Claude conversation (opens the session picker via --resume). */
export async function launchResume(): Promise<void> {
  const claude = claudeBin();
  const terminal = await getTerminal();
  if (!terminal) return;
  terminal.show(true);
  terminal.sendText(`${claude}${rcFlag()} --resume`);
}

/** Kill a running spawned worker via the spawn-kill wrapper. */
export async function launchKill(name: string): Promise<void> {
  const terminal = await getTerminal();
  if (!terminal) return;
  terminal.show(true);
  terminal.sendText(`spawn-kill ${name}`);
}

/** `--remote-control` flag when enabled, so the session is remotely controllable. */
function rcFlag(): string {
  return vscode.workspace.getConfiguration('aiosGlass').get<boolean>('remoteControl', true) ? ' --remote-control' : '';
}

/** Run a bare claude subcommand (e.g. `auth login`) in the configured terminal. */
export async function launchClaude(subcommand: string): Promise<void> {
  const claude = claudeBin();
  const terminal = await getTerminal();
  if (!terminal) return;
  terminal.show(true);
  terminal.sendText(`${claude} ${subcommand}`);
}

/** Spawn a named AIOS worker via the `spawn` zsh wrapper (with an optional task). */
export async function launchSpawn(name: string, task?: string): Promise<void> {
  const terminal = await getTerminal();
  if (!terminal) return;
  terminal.show(true);
  terminal.sendText(`spawn ${name}${task && task.trim() ? ` ${shellQuote(task.trim())}` : ''}`);
}

/**
 * Low-level: run a slash command as native Claude's initial prompt.
 * No --permission-mode flag — Claude reads `permissions.defaultMode` from
 * settings.json natively, which the Config card writes.
 */
async function launchSlash(slash: string): Promise<void> {
  const claude = claudeBin();
  const terminal = await getTerminal();
  if (!terminal) return;
  terminal.show(true);
  terminal.sendText(`${claude}${rcFlag()} ${shellQuote(slash)}`);
}

function claudeBin(): string {
  return vscode.workspace.getConfiguration('aiosGlass').get<string>('claudeCommand', 'claude') || 'claude';
}

function shellQuote(s: string): string {
  // Single-quote for POSIX shells; escape embedded single quotes.
  return `'${s.replace(/'/g, `'\\''`)}'`;
}
