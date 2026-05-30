import { execFile } from 'child_process';

export interface RunningAgent {
  pid: number;
  name: string;
}

/**
 * Detect live spawned workers by scanning for `claude … --name <name>`
 * processes (the spawn wrapper launches each worker with --remote-control
 * --name). Best-effort; resolves [] on any failure.
 */
export function listRunningAgents(): Promise<RunningAgent[]> {
  return new Promise((resolve) => {
    execFile('ps', ['-axo', 'pid=,command='], { timeout: 5000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err || !stdout) return resolve([]);
      const out: RunningAgent[] = [];
      for (const line of stdout.split('\n')) {
        if (!/\bclaude\b/.test(line) || !/--name\b/.test(line)) continue;
        const pidMatch = line.trim().match(/^(\d+)\s+(.*)$/);
        if (!pidMatch) continue;
        const cmd = pidMatch[2];
        if (!/--name/.test(cmd)) continue;
        const nameMatch = cmd.match(/--name\s+(\S+)/);
        if (!nameMatch) continue;
        out.push({ pid: Number(pidMatch[1]), name: nameMatch[1] });
      }
      // dedupe by name (the respawn loop can momentarily show two)
      const seen = new Set<string>();
      resolve(out.filter((a) => (seen.has(a.name) ? false : (seen.add(a.name), true))));
    });
  });
}
