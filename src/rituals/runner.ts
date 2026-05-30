import * as vscode from 'vscode';
import { AiosCommand, discoverCommands, expandHome, resolveCommandsDir } from '../aios/commands';
import * as path from 'path';
import { execFile } from 'child_process';
import { listRunningAgents } from '../agents/running';

/**
 * The core "glass" mechanic: a click launches an existing AIOS command via
 * native Claude. We trigger the engine; we never reimplement it.
 *
 * Terminal model:
 *  - In-session actions (commands, skills) honor `aiosGlass.terminalMode`:
 *      · ask    → pick a terminal each time (existing ones, or a new one)
 *      · active → use the focused terminal (assumed to have a live Claude)
 *    A NEW terminal runs `claude "/slash"`; an EXISTING/active terminal gets
 *    the bare `/slash` typed into the Claude session already running there.
 *  - Always-new actions (spawn agent, spawn worker, resume, builder, auth)
 *    always open a fresh terminal and run the full shell command.
 */

const TERM_NAME = 'AIOS · Claude';

function frameworkRoot(): string | undefined {
  const dir = resolveCommandsDir();
  if (dir) return path.resolve(dir, '..', '..', '..');
  const configured = vscode.workspace.getConfiguration('aiosGlass').get<string>('frameworkPath', '~/aios');
  return configured ? expandHome(configured) : undefined;
}

function newTerminal(): vscode.Terminal {
  return vscode.window.createTerminal({ name: TERM_NAME, cwd: frameworkRoot() });
}

function claudeBin(): string {
  return vscode.workspace.getConfiguration('aiosGlass').get<string>('claudeCommand', 'claude') || 'claude';
}

function rcFlag(): string {
  return vscode.workspace.getConfiguration('aiosGlass').get<boolean>('remoteControl', true) ? ' --remote-control' : '';
}

function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** Resolve the target terminal for an in-session action (ask/active). */
async function pickTarget(): Promise<{ terminal: vscode.Terminal; isNew: boolean } | undefined> {
  const mode = vscode.workspace.getConfiguration('aiosGlass').get<string>('terminalMode', 'ask');

  if (mode === 'active') {
    const t = vscode.window.activeTerminal;
    return t ? { terminal: t, isNew: false } : { terminal: newTerminal(), isNew: true };
  }

  // ask
  const NEW = '＋ New terminal';
  const names = vscode.window.terminals.map((t) => t.name);
  const choice = await vscode.window.showQuickPick([NEW, ...names], {
    title: 'Run in…', placeHolder: 'Pick a terminal'
  });
  if (choice === undefined) return undefined;
  if (choice === NEW) return { terminal: newTerminal(), isNew: true };
  const existing = vscode.window.terminals.find((t) => t.name === choice);
  return existing ? { terminal: existing, isNew: false } : { terminal: newTerminal(), isNew: true };
}

/**
 * Run a slash command in-session. A new terminal (or an existing one with no
 * live Claude) launches `claude "/slash"`; an existing terminal that already
 * has a Claude session gets the bare `/slash` typed into it. We detect a live
 * Claude by scanning the terminal's shell process tree.
 */
async function runInSession(slash: string): Promise<void> {
  const target = await pickTarget();
  if (!target) return;
  target.terminal.show(true);
  const hasClaude = target.isNew ? false : await terminalHasClaude(target.terminal);
  // --remote-control LAST: it takes an optional [name] arg, so a prompt right
  // after it gets eaten as the session name (idle session). Prompt first.
  target.terminal.sendText(hasClaude ? slash : `${claudeBin()} ${shellQuote(slash)}${rcFlag()}`);
}

/** True if a `claude` process is a descendant of the terminal's shell. */
async function terminalHasClaude(terminal: vscode.Terminal): Promise<boolean> {
  const shellPid = await terminal.processId;
  if (!shellPid) return false;
  return new Promise((resolve) => {
    execFile('ps', ['-axo', 'pid=,ppid=,command='], { timeout: 5000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      if (err || !stdout) return resolve(false);
      const childrenOf = new Map<number, number[]>();
      const exeOf = new Map<number, string>();
      for (const line of stdout.split('\n')) {
        const m = line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);
        if (!m) continue;
        const pid = Number(m[1]);
        const ppid = Number(m[2]);
        exeOf.set(pid, m[3].split(/\s+/)[0]);
        if (!childrenOf.has(ppid)) childrenOf.set(ppid, []);
        childrenOf.get(ppid)!.push(pid);
      }
      // Check the shell process itself, then walk its descendants.
      if (path.basename(exeOf.get(shellPid) ?? '') === 'claude') return resolve(true);
      const stack = [shellPid];
      const seen = new Set<number>();
      while (stack.length) {
        const cur = stack.pop()!;
        if (seen.has(cur)) continue;
        seen.add(cur);
        for (const child of childrenOf.get(cur) ?? []) {
          if (path.basename(exeOf.get(child) ?? '') === 'claude') return resolve(true);
          stack.push(child);
        }
      }
      resolve(false);
    });
  });
}

/** Run a full shell command line in a fresh terminal (always-new actions). */
function runNew(cmdline: string): void {
  const t = newTerminal();
  t.show(true);
  t.sendText(cmdline);
}

// ── In-session actions (ask/active) ───────────────────────────────────────

/** Run an AIOS ritual; prompts for args first if the command declares an argument-hint. */
export async function runRitual(command: AiosCommand): Promise<void> {
  let slash = `/aios:${command.name}`;
  if (command.argumentHint) {
    const arg = await vscode.window.showInputBox({
      title: `/aios:${command.name}`,
      prompt: `Arguments (optional) — ${command.argumentHint}`,
      placeHolder: command.argumentHint,
      ignoreFocusOut: true
    });
    if (arg === undefined) return;
    if (arg.trim()) slash += ` ${arg.trim()}`;
  }
  await runInSession(slash);
}

/** Launch /aios:<name> directly (no arg prompt) — used by Home cards. */
export async function launchAios(name: string, args?: string): Promise<void> {
  await runInSession(`/aios:${name}${args ? ` ${args}` : ''}`);
}

/**
 * Invoke a skill in-session. Uses a natural-language instruction (not a raw
 * `/slash`) because slash-skill resolution only happens in the interactive
 * REPL, not from a CLI initial-prompt arg — NL works in both cases.
 */
export async function launchSkill(name: string): Promise<void> {
  await runInSession(`Use the ${name} skill.`);
}

/** Quick-pick across all commands, then run the chosen one. */
export async function runRitualPicker(): Promise<void> {
  const cmds = discoverCommands();
  const pick = await vscode.window.showQuickPick(
    cmds.map((c) => ({ label: `/aios:${c.name}`, description: c.cadence, detail: c.description, cmd: c })),
    { title: 'Run an AIOS command', placeHolder: 'Pick a command', matchOnDetail: true }
  );
  if (pick) await runRitual(pick.cmd);
}

// ── Always-new actions ────────────────────────────────────────────────────

/** Spawn a named worker via the spawn wrapper (always a fresh terminal). */
export async function launchSpawn(name: string, task?: string): Promise<void> {
  runNew(`spawn ${name}${task && task.trim() ? ` ${shellQuote(task.trim())}` : ''}`);
}

/**
 * Launch the primary session: if it's already running, focus it; otherwise run
 * the named wrapper (e.g. `buddai`) in a fresh terminal to begin everything.
 */
export async function launchPrimary(name: string): Promise<void> {
  const running = await listRunningAgents();
  if (running.some((a) => a.name === name)) {
    await revealAgentTerminal(name);
    return;
  }
  runNew(name);
}

/** Resume a Claude conversation — always a new terminal with the session picker. */
export async function launchResume(): Promise<void> {
  runNew(`${claudeBin()} --resume${rcFlag()}`);
}

/** Kill a running spawned worker via spawn-kill. */
export async function launchKill(name: string): Promise<void> {
  runNew(`spawn-kill ${name}`);
}

/**
 * Reveal a running worker's terminal: an integrated terminal renamed to the
 * agent if present, else (macOS) bring its Terminal.app window to the front.
 */
export async function revealAgentTerminal(name: string): Promise<void> {
  const t = vscode.window.terminals.find((t) => t.name === name || t.name.includes(name));
  if (t) {
    t.show(false);
    return;
  }
  if (process.platform === 'darwin') {
    const osa = `tell application "Terminal"\n activate\n try\n set index of (first window whose name contains "${name}") to 1\n end try\nend tell`;
    execFile('osascript', ['-e', osa], () => { /* best-effort */ });
  } else {
    void vscode.window.showInformationMessage(`AIOS Glass: couldn't find an integrated terminal named "${name}".`);
  }
}

/** Launch native Claude with a natural-language prompt (builder flows) — fresh terminal. */
export async function launchPrompt(text: string): Promise<void> {
  runNew(`${claudeBin()} ${shellQuote(text)}${rcFlag()}`);
}

/** Run a bare claude subcommand (e.g. `auth login`) in a fresh terminal. */
export async function launchClaude(subcommand: string): Promise<void> {
  runNew(`${claudeBin()} ${subcommand}`);
}
