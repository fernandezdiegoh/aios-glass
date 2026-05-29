import * as fs from 'fs';
import * as path from 'path';
import { resolveCommandsDir, expandHome } from '../aios/commands';
import * as vscode from 'vscode';

/**
 * Resolve the framework root (the folder that contains both `plugins/` and
 * `vault/`). Falls back to the configured framework path, then the open
 * workspace root.
 */
export function frameworkRoot(): string | undefined {
  const dir = resolveCommandsDir();
  if (dir) return path.resolve(dir, '..', '..', '..');
  const configured = vscode.workspace.getConfiguration('aiosGlass').get<string>('frameworkPath', '~/aios');
  if (configured && configured.trim()) return expandHome(configured.trim());
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

/** The vault content root (`<frameworkRoot>/vault`), if it exists. */
export function vaultRoot(): string | undefined {
  const root = frameworkRoot();
  if (!root) return undefined;
  const v = path.join(root, 'vault');
  return dirExists(v) ? v : root; // some vaults may not nest under vault/
}

/** Best-effort operator first/nick name from declared context. */
export function operatorName(): string {
  const setting = vscode.workspace.getConfiguration('aiosGlass').get<string>('operatorName', '');
  if (setting && setting.trim()) return setting.trim();

  const v = vaultRoot();
  if (v) {
    const aboutMe = path.join(v, '00 - notes', 'context', 'declared', 'about_me.md');
    try {
      const text = fs.readFileSync(aboutMe, 'utf8');
      const line = text.split(/\r?\n/).find((l) => /my name is/i.test(l));
      if (line) {
        // Prefer a quoted nickname (straight or curly quotes), else first name.
        const nick = line.match(/["“”']([^"“”']+)["“”']/);
        if (nick) return nick[1].trim();
        const after = line.replace(/.*my name is\s+/i, '').trim();
        const first = after.split(/[\s,.]/)[0];
        if (first) return first;
      }
    } catch {
      // fall through
    }
  }
  return '';
}

function dirExists(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}
