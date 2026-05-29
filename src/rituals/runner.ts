import * as vscode from 'vscode';
import { AiosCommand, expandHome, resolveCommandsDir } from '../aios/commands';
import * as path from 'path';

/**
 * The core "glass" mechanic of AIOS Glass: a click in the UI launches the
 * existing AIOS slash command via native Claude Code in an integrated
 * terminal. We trigger the engine; we don't reimplement it.
 */
const TERMINAL_NAME = 'AIOS · Claude';

function frameworkRoot(): string | undefined {
  // The commands dir is <root>/plugins/aios/commands — walk back to <root>.
  const dir = resolveCommandsDir();
  if (dir) return path.resolve(dir, '..', '..', '..');
  const configured = vscode.workspace.getConfiguration('aiosGlass').get<string>('frameworkPath', '~/aios');
  return configured ? expandHome(configured) : undefined;
}

function getTerminal(): vscode.Terminal {
  const existing = vscode.window.terminals.find((t) => t.name === TERMINAL_NAME);
  if (existing) return existing;
  return vscode.window.createTerminal({ name: TERMINAL_NAME, cwd: frameworkRoot() });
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

  launchSlash(slash);
}

/** Launch an /aios:<name> command directly (no arg prompt) — used by Home cards. */
export function launchAios(name: string, args?: string): void {
  launchSlash(`/aios:${name}${args ? ` ${args}` : ''}`);
}

/** Low-level: run a slash command as native Claude's initial prompt. */
function launchSlash(slash: string): void {
  const claude = vscode.workspace.getConfiguration('aiosGlass').get<string>('claudeCommand', 'claude') || 'claude';
  const terminal = getTerminal();
  terminal.show(true);
  terminal.sendText(`${claude} ${shellQuote(slash)}`);
}

function shellQuote(s: string): string {
  // Single-quote for POSIX shells; escape embedded single quotes.
  return `'${s.replace(/'/g, `'\\''`)}'`;
}
