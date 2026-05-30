import * as vscode from 'vscode';
import { getMonthData, openDailyNote } from './calendar';
import { operatorName } from './vault';
import { launchAios } from '../rituals/runner';
import { discoverAgents } from '../agents/agents';
import { listRunningAgents } from '../agents/running';
import { discoverSkills } from '../capabilities/capabilities';
import { discoverCommands } from '../aios/commands';
import { readCompanies, readCollabSpaces, readFrameworkStatus, checkForUpdates } from '../spaces/spaces';
import { currentTerminalMode } from './config';

/**
 * The AIOS Home dashboard — a branded webview panel (editor tab) that is the
 * product's front door. Cards surface and trigger existing AIOS mechanisms;
 * the panel owns no AIOS logic of its own (glass, not engine).
 */
export class HomePanel {
  public static current: HomePanel | undefined;
  private static readonly viewType = 'aios.home';

  private readonly panel: vscode.WebviewPanel;
  private disposables: vscode.Disposable[] = [];

  static createOrShow(extensionUri: vscode.Uri): void {
    const column = vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One;
    if (HomePanel.current) {
      HomePanel.current.panel.reveal(column);
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      HomePanel.viewType,
      'AIOS Glass',
      column,
      { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [extensionUri] }
    );
    panel.iconPath = vscode.Uri.joinPath(extensionUri, 'media', 'aios.svg');
    HomePanel.current = new HomePanel(panel);
  }

  private constructor(panel: vscode.WebviewPanel) {
    this.panel = panel;
    this.panel.webview.html = this.html(this.panel.webview);
    this.panel.webview.onDidReceiveMessage((msg) => this.onMessage(msg), null, this.disposables);
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
  }

  refresh(): void {
    this.postState();
    void this.refreshRunning();
  }

  private async onMessage(msg: any): Promise<void> {
    switch (msg?.type) {
      case 'ready': {
        const now = new Date();
        this.postState();
        this.post({ type: 'month', data: getMonthData(now.getFullYear(), now.getMonth() + 1) });
        void checkForUpdates().then((state) => this.post({ type: 'updateStatus', state, framework: readFrameworkStatus() ?? null }));
        void this.refreshRunning();
        return;
      }
      case 'navMonth':
        this.post({ type: 'month', data: getMonthData(msg.year, msg.month) });
        return;
      case 'openDay':
        if (typeof msg.date === 'string') await openDailyNote(msg.date, { forceEditor: !!msg.edit });
        return;
      case 'ritual':
        if (typeof msg.name === 'string') await launchAios(msg.name);
        return;
      case 'cmd':
        if (typeof msg.command === 'string') {
          await vscode.commands.executeCommand(msg.command, ...(msg.args ?? []));
          if (msg.command === 'aios.manageAgents') void this.refreshRunning();
        }
        return;
    }
  }

  private async refreshRunning(): Promise<void> {
    const running = await listRunningAgents();
    this.post({ type: 'running', running: running.map((a) => ({ name: a.name, pid: a.pid })) });
  }

  private postState(): void {
    this.post({
      type: 'state',
      operator: operatorName(),
      agents: discoverAgents().length,
      skills: discoverSkills().length,
      commands: discoverCommands().length,
      companies: readCompanies().map((c) => ({ name: c.name, lastSync: c.lastSync })),
      collab: readCollabSpaces().map((s) => ({ name: s.name })),
      framework: readFrameworkStatus() ?? null,
      terminalMode: currentTerminalMode()
    });
  }

  private post(message: unknown): void {
    void this.panel.webview.postMessage(message);
  }

  private dispose(): void {
    HomePanel.current = undefined;
    this.panel.dispose();
    while (this.disposables.length) this.disposables.pop()?.dispose();
  }

  private html(webview: vscode.Webview): string {
    const nonce = makeNonce();
    const csp = `default-src 'none'; img-src ${webview.cspSource} data:; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'nonce-${nonce}';`;
    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
<style nonce="${nonce}">
  :root{
    --canvas:#0a0a0a; --surface-1:#111111; --surface-2:#181818; --surface-3:#1f1f1f;
    --line:#262626; --ink:#fafafa; --muted:#c4c4c4; --subtle:#707070;
    --accent:#ff5d4d; --accent-glow:rgba(255,93,77,.18); --accent-soft:#ffb3a8; --accent-line:rgba(255,93,77,.45);
    --ok:#5ad19a;
    --font:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
    --mono:"JetBrains Mono","SF Mono",Menlo,Monaco,Consolas,monospace;
  }
  *{box-sizing:border-box}
  body{margin:0; background:var(--canvas); color:var(--ink); font-family:var(--font);
    padding:30px clamp(20px,5vw,56px); line-height:1.6; -webkit-font-smoothing:antialiased; font-feature-settings:"cv11","ss01","ss03";}
  ::selection{background:var(--accent); color:var(--canvas)}
  header{display:flex; align-items:center; justify-content:space-between; gap:16px; margin-bottom:28px}
  .brand{display:flex; align-items:center; gap:11px}
  .brand .mark{display:inline-flex}
  .brand .mark .o{stroke:var(--accent)} .brand .mark .i{fill:var(--accent)}
  h1{font-weight:700; font-size:clamp(1.5rem,2.4vw,2.1rem); letter-spacing:-.022em; line-height:1; margin:0}
  .headright{display:flex; align-items:center; gap:14px}
  .greet{color:var(--muted); font-size:14px}
  .cog{background:transparent; border:1px solid var(--line); color:var(--muted); border-radius:9px;
    width:34px; height:34px; display:flex; align-items:center; justify-content:center; cursor:pointer; transition:border-color .15s,color .15s}
  .cog:hover{border-color:var(--accent-line); color:var(--accent)}
  .hbadge{font-family:var(--font); font-size:12px; font-weight:600; padding:6px 11px; border-radius:999px;
    border:1px solid var(--line); color:var(--subtle); background:transparent; cursor:default; transition:border-color .15s,color .15s}
  .hbadge.ok{color:var(--ok); border-color:rgba(90,209,154,.4)}
  .hbadge.upd{color:var(--accent); border-color:var(--accent-line); cursor:pointer}
  .hbadge.upd:hover{background:var(--accent-glow)}
  .cols{display:grid; grid-template-columns:1fr; gap:16px; align-items:start}
  @media(min-width:760px){ .cols{grid-template-columns:1fr 1fr} }
  @media(min-width:1100px){ .cols{grid-template-columns:1.25fr 1.25fr 0.7fr} }
  .col{display:flex; flex-direction:column; gap:16px; min-width:0}
  .col.minor .ctitle{color:var(--subtle)}
  .col.minor .card{background:transparent}
  .card{background:var(--surface-1); border:1px solid var(--line); border-radius:16px; padding:18px}
  .card.hero{border-color:var(--accent-line)}
  .ctitle{font-size:.75rem; font-weight:600; text-transform:uppercase; letter-spacing:.14em; color:var(--subtle);
    margin:0 0 14px; display:flex; align-items:center; gap:8px}
  .ctitle::before{content:""; width:6px;height:6px;border-radius:50%; background:var(--accent)}
  .btn{display:block; width:100%; text-align:left; background:var(--surface-2); color:var(--ink);
    border:1px solid var(--line); border-radius:10px; padding:12px 14px; font-size:14px; cursor:pointer;
    transition:border-color .15s, background .15s; margin-bottom:10px; font-family:var(--font)}
  .btn:last-child{margin-bottom:0}
  .btn:hover{border-color:var(--accent-line); background:var(--surface-3)}
  .btn .k{color:var(--subtle); font-size:12px; margin-left:6px; font-family:var(--mono)}
  .btn .val{float:right; color:var(--accent); font-family:var(--mono); font-size:12px}
  .btn.add{background:transparent; border:1px dashed var(--line); color:var(--subtle); font-size:13px; padding:9px 14px; margin-bottom:8px}
  .btn.add:hover{border-color:var(--accent-line); color:var(--accent); background:transparent}
  .muted{color:var(--muted); font-size:13px; margin:8px 0 0}
  .badge{display:inline-block; font-size:11px; font-weight:600; padding:2px 9px; border-radius:999px; border:1px solid var(--line); color:var(--subtle)}
  .badge.ok{color:var(--ok); border-color:rgba(90,209,154,.4)}
  .badge.upd{color:var(--accent); border-color:var(--accent-line)}
  .badge.live{color:var(--accent); border-color:var(--accent-line)}
  /* calendar */
  .calhead{display:flex; align-items:center; justify-content:space-between; margin-bottom:12px}
  .calhead .label{font-weight:600; font-size:1.0625rem; letter-spacing:-.01em}
  .nav{background:transparent;border:1px solid var(--line);color:var(--ink);border-radius:8px;width:30px;height:30px;cursor:pointer;font-size:15px;line-height:1; transition:border-color .15s,color .15s}
  .nav:hover{border-color:var(--accent-line);color:var(--accent)}
  table{width:100%; border-collapse:collapse}
  th{font-size:11px; font-weight:600; color:var(--subtle); padding:6px 0; text-transform:uppercase; letter-spacing:.06em}
  td{text-align:center; padding:1px}
  .cell{position:relative; min-height:32px; display:flex; align-items:center; justify-content:center; border-radius:8px; font-size:13px; color:var(--ink); border:1px solid transparent}
  .cell.has{cursor:pointer}
  .cell.has:hover{background:var(--surface-2); border-color:var(--line)}
  .cell.today{border-color:var(--accent-line); background:var(--accent-glow)}
  .cell.day:not(.has) .num{color:var(--subtle); font-weight:400}
  .cell.day.has .num{color:var(--accent-soft); font-weight:500}
  .cell.day.today .num{color:var(--accent); font-weight:600}
</style>
</head>
<body>
  <header>
    <div class="brand">
      <span class="mark"><svg viewBox="0 0 18 18" width="22" height="22" aria-hidden="true"><rect class="o" x="1" y="1" width="16" height="16" rx="2.4" fill="none" stroke-width="1.5"/><rect class="i" x="9" y="2" width="6" height="6" rx="1"/></svg></span>
      <h1>AIOS Glass</h1>
    </div>
    <div class="headright">
      <span class="greet" id="greet"></span>
      <button class="hbadge" id="updBadge" title="Framework status">checking…</button>
      <button class="cog" id="help" title="Cheatsheet">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.9-2.6 2.2-2.6 3.8"/><circle cx="12" cy="17.2" r="0.6" fill="currentColor" stroke="none"/></svg>
      </button>
      <button class="cog" id="cog" title="Config">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.3 7.3 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.61.22L2.74 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .61.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54a.5.5 0 0 0 .5.42h3.84a.5.5 0 0 0 .5-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96a.5.5 0 0 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"/></svg>
      </button>
    </div>
  </header>

  <div class="cols">
    <div class="col">
      <section class="card hero">
        <p class="ctitle">Daily ritual loop</p>
        <button class="btn" data-ritual="today">Plan my day <span class="k">/today</span></button>
        <button class="btn" data-ritual="close-session">Close session <span class="k">/close-session</span></button>
        <button class="btn" data-ritual="close-day">Close the day <span class="k">/close-day</span></button>
        <p class="muted">Three commands carry the system — work → close-session → close-day → tomorrow it's smarter.</p>
      </section>

      <section class="card">
        <p class="ctitle">Calendar</p>
        <div class="calhead">
          <button class="nav" id="prev" aria-label="Previous month">‹</button>
          <span class="label" id="calLabel">—</span>
          <button class="nav" id="next" aria-label="Next month">›</button>
        </div>
        <table><thead><tr id="dow"></tr></thead><tbody id="cal"></tbody></table>
        <p class="muted">Click to read · ⌘/Ctrl-click to edit.</p>
      </section>

      <section class="card">
        <p class="ctitle">Terminal</p>
        <button class="btn" id="terminalMode">Control <span class="val" id="vTerminal">ask</span></button>
        <p class="muted">ask = pick a terminal each run · active = use the focused one. Agents, workers &amp; resume always open a new terminal.</p>
      </section>
    </div>

    <div class="col">
      <section class="card">
        <p class="ctitle">Quick</p>
        <button class="btn" id="browseAgents">Browse agents <span class="val" id="vAgents">—</span></button>
        <button class="btn" id="skillsPicker">Browse skills <span class="val" id="vSkills">—</span></button>
        <button class="btn" id="cmdPicker">Run a command <span class="val" id="vCommands">—</span></button>
        <button class="btn" id="spawnWorker">Spawn a worker <span class="k">adj-animal</span></button>
        <button class="btn" id="resume">Resume a session <span class="k">--resume</span></button>
      </section>

      <section class="card">
        <p class="ctitle">Agents running</p>
        <button class="btn" id="manageAgents">Running <span class="val" id="vRunning">0</span></button>
        <p class="muted" id="runningList">no agents running</p>
      </section>

      <section class="card">
        <p class="ctitle">Spaces</p>
        <button class="btn" id="companyAction">Companies <span class="val" id="vCompanies">—</span></button>
        <button class="btn" id="collaborateAction">Collaboration <span class="val" id="vCollab">—</span></button>
        <p class="muted" id="spacesList">mount · sync · invite · add-project</p>
      </section>
    </div>

    <div class="col minor">
      <section class="card">
        <p class="ctitle">Create</p>
        <button class="btn add" data-create="agent">＋ New agent</button>
        <button class="btn add" data-create="skill">＋ New skill</button>
        <button class="btn add" data-create="plugin">＋ New plugin</button>
        <button class="btn add" data-create="template">＋ New template</button>
        <button class="btn add" data-create="hook">＋ New hook</button>
        <button class="btn add" data-create="mcp">＋ New MCP</button>
        <p class="muted">Each launches the AIOS builder — it interviews you, pulls best practices, and scaffolds under <code>custom/</code>.</p>
      </section>

      <section class="card">
        <p class="ctitle">Personalizations</p>
        <button class="btn" data-doc="intent">Intent &amp; autonomy <span class="k">INTENT.md</span></button>
        <button class="btn" data-doc="user">Your config <span class="k">USER.md</span></button>
      </section>
    </div>
  </div>

<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  let cur = { year: 0, month: 0 };
  const run = (command, ...args) => vscode.postMessage({ type: 'cmd', command, args });

  document.querySelectorAll('[data-ritual]').forEach((b) =>
    b.addEventListener('click', () => vscode.postMessage({ type: 'ritual', name: b.getAttribute('data-ritual') })));
  document.querySelectorAll('[data-doc]').forEach((b) =>
    b.addEventListener('click', () => run('aios.openDoc', b.getAttribute('data-doc'))));
  document.querySelectorAll('[data-create]').forEach((b) =>
    b.addEventListener('click', () => run('aios.createCustom', b.getAttribute('data-create'))));

  document.getElementById('cog').addEventListener('click', () => run('aios.openConfigMenu'));
  document.getElementById('help').addEventListener('click', () => run('aios.openDoc', 'cheatsheet'));
  document.getElementById('spawnWorker').addEventListener('click', () => run('aios.spawnWorker'));
  document.getElementById('terminalMode').addEventListener('click', () => run('aios.terminalMode'));
  document.getElementById('resume').addEventListener('click', () => run('aios.resume'));
  document.getElementById('cmdPicker').addEventListener('click', () => run('aios.runRitualPicker'));
  document.getElementById('manageAgents').addEventListener('click', () => run('aios.manageAgents'));
  document.getElementById('browseAgents').addEventListener('click', () => run('aios.spawnAgent'));
  document.getElementById('skillsPicker').addEventListener('click', () => run('aios.skillsPicker'));
  document.getElementById('companyAction').addEventListener('click', () => run('aios.companyAction'));
  document.getElementById('collaborateAction').addEventListener('click', () => run('aios.collaborateAction'));
  document.getElementById('updBadge').addEventListener('click', () => {
    if (document.getElementById('updBadge').classList.contains('upd')) run('aios.updateFramework');
  });

  document.getElementById('prev').addEventListener('click', () => step(-1));
  document.getElementById('next').addEventListener('click', () => step(1));
  function step(d){ let m = cur.month + d, y = cur.year; if (m<1){m=12;y--;} if (m>12){m=1;y++;} vscode.postMessage({ type:'navMonth', year:y, month:m }); }

  window.addEventListener('message', (e) => {
    const msg = e.data;
    if (msg.type === 'state'){
      document.getElementById('greet').textContent = msg.operator ? ('buenas, ' + msg.operator) : '';
      document.getElementById('vAgents').textContent = (msg.agents || 0) + '';
      document.getElementById('vSkills').textContent = (msg.skills || 0) + '';
      document.getElementById('vCommands').textContent = (msg.commands || 0) + '';
      const co = msg.companies || [], cl = msg.collab || [];
      document.getElementById('vCompanies').textContent = co.length + '';
      document.getElementById('vCollab').textContent = cl.length + '';
      const names = co.map(x => x.name).concat(cl.map(x => x.name));
      if (names.length) document.getElementById('spacesList').textContent = names.join(' · ');
      document.getElementById('vTerminal').textContent = msg.terminalMode || 'ask';
    } else if (msg.type === 'running'){
      const r = msg.running || [];
      const v = document.getElementById('vRunning'); v.textContent = r.length + '';
      v.className = r.length ? 'val' : 'k';
      document.getElementById('runningList').textContent = r.length ? r.map(a => a.name).join(' · ') : 'no agents running';
    } else if (msg.type === 'updateStatus'){
      const b = document.getElementById('updBadge');
      const fw = (msg.framework && msg.framework.hash) ? (' · ' + msg.framework.hash) : '';
      if (msg.state === 'up-to-date'){ b.textContent = '✓ up to date'; b.className = 'hbadge ok'; b.title = 'Framework' + fw; }
      else if (msg.state === 'available'){ b.textContent = 'updates available'; b.className = 'hbadge upd'; b.title = 'Click to run /aios:update' + fw; }
      else { b.textContent = 'status unknown'; b.className = 'hbadge'; b.title = 'Framework' + fw; }
    } else if (msg.type === 'month'){ renderMonth(msg.data); }
  });

  function renderMonth(data){
    cur = { year: data.year, month: data.month };
    document.getElementById('calLabel').textContent = data.label;
    document.getElementById('dow').innerHTML = data.weekdays.map((w) => '<th>' + w + '</th>').join('');
    const body = document.getElementById('cal');
    body.innerHTML = data.weeks.map((week) =>
      '<tr>' + week.map((c) => {
        if (c.date === null) return '<td><div class="cell empty"></div></td>';
        const cls = ['cell','day']; if (c.hasNote) cls.push('has'); if (c.isToday) cls.push('today');
        return '<td><div class="' + cls.join(' ') + '" data-date="' + c.date + '"><span class="num">' + c.day + '</span></div></td>';
      }).join('') + '</tr>'
    ).join('');
    // Only days that already have a note are clickable — no accidental note creation.
    body.querySelectorAll('.cell.has').forEach((el) =>
      el.addEventListener('click', (ev) => vscode.postMessage({ type: 'openDay', date: el.getAttribute('data-date'), edit: ev.metaKey || ev.ctrlKey })));
  }

  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
  }
}

function makeNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 32; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}
