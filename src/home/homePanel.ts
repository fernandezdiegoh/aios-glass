import * as vscode from 'vscode';
import { getMonthData, openDailyNote } from './calendar';
import { operatorName } from './vault';
import { launchAios, launchClaude } from '../rituals/runner';
import { discoverAgents } from '../agents/agents';
import { discoverCapabilities } from '../capabilities/capabilities';
import { readCompanies, readFrameworkStatus } from '../spaces/spaces';
import {
  currentAccount, currentMode, currentModel, modelLabel,
  MODEL_OPTIONS, MODE_OPTIONS, setGlobalModel, setMode
} from './config';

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
      'AIOS Home',
      column,
      { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [extensionUri] }
    );
    panel.iconPath = vscode.Uri.joinPath(extensionUri, 'media', 'aios.svg');
    HomePanel.current = new HomePanel(panel);
  }

  private constructor(panel: vscode.WebviewPanel) {
    this.panel = panel;
    this.panel.webview.html = this.html(this.panel.webview);

    this.panel.webview.onDidReceiveMessage(
      (msg) => this.onMessage(msg),
      null,
      this.disposables
    );
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
  }

  private async onMessage(msg: any): Promise<void> {
    switch (msg?.type) {
      case 'ready': {
        const now = new Date();
        this.postState();
        this.post({ type: 'month', data: getMonthData(now.getFullYear(), now.getMonth() + 1) });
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
      case 'spawnAgent':
        await vscode.commands.executeCommand('aios.spawnAgent');
        return;
      case 'openCapabilities':
        await vscode.commands.executeCommand('aios.capabilities.focus');
        return;
      case 'companyAction':
        await vscode.commands.executeCommand('aios.companyAction');
        return;
      case 'collaborateAction':
        await vscode.commands.executeCommand('aios.collaborateAction');
        return;
      case 'updateFramework':
        await vscode.commands.executeCommand('aios.updateFramework');
        return;
      case 'auth':
        if (['login', 'logout', 'status'].includes(msg.action)) await launchClaude(`auth ${msg.action}`);
        return;
      case 'pickModel': {
        const pick = await vscode.window.showQuickPick(
          MODEL_OPTIONS.map((m) => ({ label: m.label, value: m.value })),
          { title: 'Default model (writes ~/.claude/settings.json)', placeHolder: 'Pick the global default model' }
        );
        if (pick) { await setGlobalModel(pick.value); this.postState(); }
        return;
      }
      case 'pickMode': {
        const pick = await vscode.window.showQuickPick(
          MODE_OPTIONS.map((m) => ({ label: m || 'Claude default (no flag)', value: m })),
          { title: 'Permission mode for launches', placeHolder: 'How Glass launches native Claude' }
        );
        if (pick) { await setMode(pick.value); this.postState(); }
        return;
      }
    }
  }

  private postState(): void {
    this.post({
      type: 'state',
      operator: operatorName(),
      account: currentAccount(),
      model: modelLabel(currentModel()),
      mode: currentMode() || 'default',
      agents: discoverAgents().length,
      caps: (() => { const c = discoverCapabilities(); return { skills: c.skills.length, mcps: c.mcps.length, plugins: c.plugins.length }; })(),
      companies: readCompanies().map((c) => ({ name: c.name, lastSync: c.lastSync })),
      framework: readFrameworkStatus() ?? null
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
  /* Tokens mirror the-aios/site globals.css — deep black, single coral accent, Inter. */
  :root{
    --canvas:#0a0a0a; --surface-1:#111111; --surface-2:#181818; --surface-3:#1f1f1f;
    --line:#262626; --ink:#fafafa; --muted:#c4c4c4; --subtle:#707070;
    --accent:#ff5d4d; --accent-glow:rgba(255,93,77,.18); --accent-soft:#ffb3a8; --accent-line:rgba(255,93,77,.45);
    --font:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
    --mono:"JetBrains Mono","SF Mono",Menlo,Monaco,Consolas,monospace;
  }
  *{box-sizing:border-box}
  body{
    margin:0; background:var(--canvas); color:var(--ink); font-family:var(--font);
    padding:30px clamp(20px,5vw,56px); line-height:1.6;
    -webkit-font-smoothing:antialiased; font-feature-settings:"cv11","ss01","ss03";
  }
  ::selection{background:var(--accent); color:var(--canvas)}
  header{display:flex; align-items:flex-end; justify-content:space-between; gap:16px; margin-bottom:30px}
  .eyebrow{font-weight:600; font-size:.75rem; text-transform:uppercase; letter-spacing:.14em; color:var(--subtle); margin:0 0 6px}
  .eyebrow .accent{color:var(--accent)}
  h1{font-family:var(--font); font-weight:700; font-size:clamp(1.625rem,2.75vw,2.5rem);
    letter-spacing:-.022em; line-height:1.12; margin:0}
  .greet{color:var(--muted); font-size:14px; padding-bottom:4px}
  .grid{display:grid; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); gap:18px; align-items:start}
  .card{background:var(--surface-1); border:1px solid var(--line); border-radius:16px; padding:18px}
  .mark{display:inline-block; vertical-align:-1px; margin-right:2px}
  .mark .o{stroke:var(--accent)} .mark .i{fill:var(--accent)}
  .btn .val{float:right; color:var(--accent); font-family:var(--mono); font-size:12px}
  .authrow{display:flex; gap:8px; margin-top:12px}
  .mini{flex:1; background:var(--surface-2); color:var(--muted); border:1px solid var(--line);
    border-radius:8px; padding:7px 0; font-size:12px; cursor:pointer; font-family:var(--font); transition:border-color .15s,color .15s}
  .mini:hover{border-color:var(--accent-line); color:var(--ink)}
  .acct{margin-top:12px; font-size:12px; color:var(--subtle)}
  .acct b{color:var(--muted); font-weight:500}
  .card.span2{grid-column:span 2}
  @media(max-width:720px){.card.span2{grid-column:span 1}}
  .ctitle{font-size:.75rem; font-weight:600; text-transform:uppercase; letter-spacing:.14em; color:var(--subtle);
    margin:0 0 14px; display:flex; align-items:center; gap:8px}
  .ctitle::before{content:""; width:6px;height:6px;border-radius:50%; background:var(--accent)}
  .btn{display:block; width:100%; text-align:left; background:var(--surface-2); color:var(--ink);
    border:1px solid var(--line); border-radius:10px; padding:12px 14px; font-size:14px; cursor:pointer;
    transition:border-color .15s, background .15s; margin-bottom:10px; font-family:var(--font)}
  .btn:last-child{margin-bottom:0}
  .btn:hover{border-color:var(--accent-line); background:var(--surface-3)}
  .btn .k{color:var(--subtle); font-size:12px; margin-left:6px; font-family:var(--mono)}
  .soon{display:inline-block; font-size:10px; font-weight:600; text-transform:uppercase; letter-spacing:.12em;
    color:var(--accent); border:1px solid var(--accent-line); border-radius:999px; padding:2px 8px}
  .muted{color:var(--muted); font-size:13px; margin:8px 0 0}
  /* calendar */
  .calhead{display:flex; align-items:center; justify-content:space-between; margin-bottom:12px}
  .calhead .label{font-weight:600; font-size:1.0625rem; letter-spacing:-.01em}
  .nav{background:transparent;border:1px solid var(--line);color:var(--ink);border-radius:8px;
    width:30px;height:30px;cursor:pointer;font-size:15px;line-height:1; transition:border-color .15s,color .15s}
  .nav:hover{border-color:var(--accent-line);color:var(--accent)}
  table{width:100%; border-collapse:collapse}
  th{font-size:11px; font-weight:600; color:var(--subtle); padding:6px 0; text-transform:uppercase; letter-spacing:.06em}
  td{text-align:center; padding:1px}
  .cell{position:relative; min-height:34px; display:flex; flex-direction:column; align-items:center; justify-content:center;
    border-radius:8px; font-size:13px; color:var(--ink); cursor:pointer; border:1px solid transparent}
  .cell.empty{cursor:default}
  .cell.has:hover,.cell.day:hover{background:var(--surface-2); border-color:var(--line)}
  .cell.today{border-color:var(--accent-line); background:var(--accent-glow); color:var(--accent); font-weight:600}
  .cell.day:not(.has) .num{color:var(--subtle); font-weight:400}
  .cell.day.has .num{color:var(--accent-soft); font-weight:500}
  .cell.day.today .num{color:var(--accent); font-weight:600}
</style>
</head>
<body>
  <header>
    <div class="brand">
      <p class="eyebrow"><span class="mark"><svg viewBox="0 0 18 18" width="13" height="13" aria-hidden="true"><rect class="o" x="1" y="1" width="16" height="16" rx="2" fill="none" stroke-width="1.6"/><rect class="i" x="9" y="2" width="6" height="6" rx="1"/></svg></span> AIOS GLASS</p>
      <h1>Home</h1>
    </div>
    <div class="greet" id="greet"></div>
  </header>

  <div class="grid">
    <section class="card">
      <p class="ctitle">Today</p>
      <button class="btn" data-ritual="today">Plan my day <span class="k">/aios:today</span></button>
      <button class="btn" data-ritual="close-day">Close the day <span class="k">/aios:close-day</span></button>
      <button class="btn" data-ritual="close-session">Close session <span class="k">/aios:close-session</span></button>
    </section>

    <section class="card">
      <p class="ctitle">Config</p>
      <button class="btn" id="cfgModel">Model <span class="val" id="vModel">—</span></button>
      <button class="btn" id="cfgMode">Permission mode <span class="val" id="vMode">—</span></button>
      <div class="acct">Account: <b id="vAcct">—</b></div>
      <div class="authrow">
        <button class="mini" data-auth="login">Login</button>
        <button class="mini" data-auth="logout">Logout</button>
        <button class="mini" data-auth="status">Status</button>
      </div>
    </section>

    <section class="card span2">
      <p class="ctitle">Calendar</p>
      <div class="calhead">
        <button class="nav" id="prev" aria-label="Previous month">‹</button>
        <span class="label" id="calLabel">—</span>
        <button class="nav" id="next" aria-label="Next month">›</button>
      </div>
      <table>
        <thead><tr id="dow"></tr></thead>
        <tbody id="cal"></tbody>
      </table>
      <p class="muted">Coral days have a note. Click to read (rendered) · ⌘/Ctrl-click to edit the source.</p>
    </section>

    <section class="card">
      <p class="ctitle">Agents</p>
      <button class="btn" id="spawnAgent">Spawn an agent <span class="val" id="vAgents">—</span></button>
      <p class="muted">Pick an agent + task → native-Claude worker. Browse all in the Agents sidebar.</p>
    </section>

    <section class="card">
      <p class="ctitle">Capabilities</p>
      <button class="btn" id="openCaps">Browse capabilities <span class="val" id="vCaps">—</span></button>
      <p class="muted">Skills · MCPs · plugins — open any to read it.</p>
    </section>

    <section class="card">
      <p class="ctitle">Spaces</p>
      <button class="btn" id="companyAction">Companies <span class="val" id="vCompanies">—</span></button>
      <button class="btn" id="collaborateAction">Collaboration spaces</button>
      <p class="muted" id="companyList">mount · sync · invite · add-project</p>
    </section>

    <section class="card">
      <p class="ctitle">Status</p>
      <button class="btn" id="updateFramework">Update framework <span class="val" id="vFramework">—</span></button>
      <p class="muted" id="frameworkLine">Pulls latest shared infrastructure via /aios:update.</p>
    </section>
  </div>

<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  let cur = { year: 0, month: 0 };

  document.querySelectorAll('[data-ritual]').forEach((b) =>
    b.addEventListener('click', () => vscode.postMessage({ type: 'ritual', name: b.getAttribute('data-ritual') })));

  document.getElementById('spawnAgent').addEventListener('click', () => vscode.postMessage({ type: 'spawnAgent' }));
  document.getElementById('openCaps').addEventListener('click', () => vscode.postMessage({ type: 'openCapabilities' }));
  document.getElementById('companyAction').addEventListener('click', () => vscode.postMessage({ type: 'companyAction' }));
  document.getElementById('collaborateAction').addEventListener('click', () => vscode.postMessage({ type: 'collaborateAction' }));
  document.getElementById('updateFramework').addEventListener('click', () => vscode.postMessage({ type: 'updateFramework' }));
  document.getElementById('cfgModel').addEventListener('click', () => vscode.postMessage({ type: 'pickModel' }));
  document.getElementById('cfgMode').addEventListener('click', () => vscode.postMessage({ type: 'pickMode' }));
  document.querySelectorAll('[data-auth]').forEach((b) =>
    b.addEventListener('click', () => vscode.postMessage({ type: 'auth', action: b.getAttribute('data-auth') })));

  document.getElementById('prev').addEventListener('click', () => step(-1));
  document.getElementById('next').addEventListener('click', () => step(1));
  function step(d){
    let m = cur.month + d, y = cur.year;
    if (m < 1){ m = 12; y--; } if (m > 12){ m = 1; y++; }
    vscode.postMessage({ type: 'navMonth', year: y, month: m });
  }

  window.addEventListener('message', (e) => {
    const msg = e.data;
    if (msg.type === 'state'){
      document.getElementById('greet').textContent = msg.operator ? ('buenas, ' + msg.operator) : '';
      document.getElementById('vModel').textContent = msg.model || 'default';
      document.getElementById('vMode').textContent = msg.mode || 'default';
      document.getElementById('vAcct').textContent = msg.account || 'not signed in';
      document.getElementById('vAgents').textContent = (msg.agents || 0) + ' available';
      var c = msg.caps || {}; document.getElementById('vCaps').textContent = (c.skills||0)+' · '+(c.mcps||0)+' · '+(c.plugins||0);
      var co = msg.companies || [];
      document.getElementById('vCompanies').textContent = co.length + ' mounted';
      if (co.length) document.getElementById('companyList').textContent = co.map(function(x){return x.name;}).join(' · ');
      var fw = msg.framework;
      if (fw){ document.getElementById('vFramework').textContent = fw.hash || '—';
        document.getElementById('frameworkLine').textContent = 'AIOS ' + (fw.hash||'?') + ' · synced ' + (fw.synced||'?') + ' · /aios:update'; }
    } else if (msg.type === 'month'){
      renderMonth(msg.data);
    }
  });

  function renderMonth(data){
    cur = { year: data.year, month: data.month };
    document.getElementById('calLabel').textContent = data.label;
    const dow = document.getElementById('dow');
    dow.innerHTML = data.weekdays.map((w) => '<th>' + w + '</th>').join('');
    const body = document.getElementById('cal');
    body.innerHTML = data.weeks.map((week) =>
      '<tr>' + week.map((c) => {
        if (c.date === null) return '<td><div class="cell empty"></div></td>';
        const cls = ['cell','day']; if (c.hasNote) cls.push('has'); if (c.isToday) cls.push('today');
        return '<td><div class="' + cls.join(' ') + '" data-date="' + c.date + '">'
          + '<span class="num">' + c.day + '</span></div></td>';
      }).join('') + '</tr>'
    ).join('');
    body.querySelectorAll('.cell.day').forEach((el) =>
      el.addEventListener('click', (ev) => vscode.postMessage({
        type: 'openDay', date: el.getAttribute('data-date'), edit: ev.metaKey || ev.ctrlKey
      })));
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
