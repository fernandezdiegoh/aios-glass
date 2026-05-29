import * as fs from 'fs';
import * as path from 'path';
import { frameworkRoot } from '../home/vault';
import { parseFrontmatter } from '../aios/commands';

/**
 * An AIOS agent, discovered at runtime from `agents/**` — glass, not engine:
 * the registry is the framework's own files, so agents added via `/aios:update`
 * or hand-authored in `agents/custom/` appear automatically.
 */
export interface Agent {
  name: string;
  description: string;
  /** display group derived from the containing folder (bundle / company / custom) */
  group: string;
  filePath: string;
}

export function agentsRoot(): string | undefined {
  const root = frameworkRoot();
  if (!root) return undefined;
  const a = path.join(root, 'agents');
  try {
    return fs.statSync(a).isDirectory() ? a : undefined;
  } catch {
    return undefined;
  }
}

/** Pretty-case a folder segment: "finance-legal" → "Finance Legal". */
function groupLabel(seg: string): string {
  return seg.split(/[-_]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/** Discover all agents, sorted by group then name. */
export function discoverAgents(): Agent[] {
  const root = agentsRoot();
  if (!root) return [];

  let rels: string[] = [];
  try {
    rels = fs.readdirSync(root, { recursive: true }) as string[];
  } catch {
    return [];
  }

  const agents: Agent[] = [];
  for (const rel of rels) {
    const base = path.basename(rel);
    if (!base.endsWith('.md') || base === '_index.md' || base.startsWith('_')) continue;

    const filePath = path.join(root, rel);
    try {
      if (!fs.statSync(filePath).isFile()) continue;
    } catch {
      continue;
    }

    const dirName = path.basename(path.dirname(rel)) || 'agents';
    const group = groupLabel(dirName === 'agents' ? 'general' : dirName);

    let name = base.replace(/\.md$/, '');
    let description = '';
    try {
      const fm = parseFrontmatter(fs.readFileSync(filePath, 'utf8'));
      if (fm.name) name = fm.name;
      if (fm.description) description = fm.description;
    } catch {
      // keep filename fallback
    }
    agents.push({ name, description, group, filePath });
  }

  return agents.sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
}

/** Group → agents map, preserving sorted (group, name) order. */
export function groupAgents(agents: Agent[]): Map<string, Agent[]> {
  const map = new Map<string, Agent[]>();
  for (const a of agents) {
    const list = map.get(a.group) ?? [];
    list.push(a);
    map.set(a.group, list);
  }
  return map;
}
