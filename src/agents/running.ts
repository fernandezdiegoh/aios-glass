import { execFile } from 'child_process';
import * as path from 'path';

export interface RunningAgent {
  pid: number;
  name: string;
  /** true when launched by the spawn wrapper (`--name`) — i.e. spawn-kill applies */
  spawned: boolean;
}

/**
 * Detect live Claude sessions. We scan `ps -axeww` (env included) and keep only
 * processes whose executable is `claude`, then name each from `--name`
 * (spawned workers) or the `CLAUDE_AGENT_NAME` env var (primary sessions like
 * buddai, whose identity is an env var, not a CLI flag). Unnamed plain sessions
 * are shown too. Best-effort; resolves [] on failure.
 */
export function listRunningAgents(): Promise<RunningAgent[]> {
  return new Promise((resolve) => {
    execFile('ps', ['-axeww', '-o', 'pid=,command='], { timeout: 6000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
      if (err || !stdout) return resolve([]);
      const out: RunningAgent[] = [];
      for (const line of stdout.split('\n')) {
        const m = line.trim().match(/^(\d+)\s+(.*)$/);
        if (!m) continue;
        const pid = Number(m[1]);
        const rest = m[2];
        // First token is the executable; only keep real `claude` binaries
        // (excludes node helpers / this extension host that inherited the env).
        const exe = rest.split(/\s+/)[0];
        if (path.basename(exe) !== 'claude') continue;

        const nameFlag = rest.match(/--name\s+(\S+)/);
        const envName = rest.match(/CLAUDE_AGENT_NAME=(\S+)/);
        const spawned = !!nameFlag;
        const name = nameFlag?.[1] || envName?.[1] || '(unnamed)';
        out.push({ pid, name, spawned });
      }
      // dedupe by pid
      const seen = new Set<number>();
      resolve(out.filter((a) => (seen.has(a.pid) ? false : (seen.add(a.pid), true))));
    });
  });
}
