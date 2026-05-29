import * as vscode from 'vscode';
import { getMonthData, openDailyNote } from './calendar';
import { operatorName } from './vault';
import { launchAios } from '../rituals/runner';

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
        this.post({ type: 'state', operator: operatorName() });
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
        if (typeof msg.name === 'string') launchAios(msg.name);
        return;
    }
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
    const csp = `default-src 'none'; img-src ${webview.cspSource} data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';`;
    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style nonce="${nonce}">
  :root{
    --bg:#0d0c11; --panel:#16151c; --panel-2:#1c1b23;
    --line:rgba(255,255,255,.08); --ink:#ece9f2; --muted:#8b8794;
    --accent:#c69a5b; --accent-soft:rgba(198,154,91,.16); --accent-line:rgba(198,154,91,.4);
  }
  *{box-sizing:border-box}
  body{
    margin:0; background:var(--bg); color:var(--ink);
    font-family:ui-sans-serif,-apple-system,"Segoe UI",Roboto,sans-serif;
    padding:34px clamp(20px,5vw,64px); line-height:1.5;
  }
  header{display:flex; align-items:baseline; justify-content:space-between; gap:16px; margin-bottom:28px}
  .brand{display:flex; align-items:baseline; gap:12px}
  h1{font-family:ui-serif,Georgia,"Times New Roman",serif; font-weight:600; font-size:30px; margin:0; letter-spacing:.2px}
  .dot{width:8px;height:8px;border-radius:50%;background:var(--accent);display:inline-block;transform:translateY(-3px)}
  .greet{color:var(--muted); font-size:14px}
  .grid{display:grid; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); gap:18px; align-items:start}
  .card{background:var(--panel); border:1px solid var(--line); border-radius:16px; padding:20px}
  .card.span2{grid-column:span 2}
  @media(max-width:720px){.card.span2{grid-column:span 1}}
  .ctitle{font-size:11px; text-transform:uppercase; letter-spacing:.14em; color:var(--muted); margin:0 0 14px; display:flex; align-items:center; gap:8px}
  .ctitle::before{content:""; width:6px;height:6px;border-radius:50%; background:var(--accent)}
  .btn{display:block; width:100%; text-align:left; background:var(--panel-2); color:var(--ink);
    border:1px solid var(--line); border-radius:10px; padding:12px 14px; font-size:14px; cursor:pointer;
    transition:border-color .15s, background .15s; margin-bottom:10px; font-family:inherit}
  .btn:last-child{margin-bottom:0}
  .btn:hover{border-color:var(--accent-line); background:#201e27}
  .btn .k{color:var(--muted); font-size:12px; margin-left:6px}
  .soon{display:inline-block; font-size:10px; text-transform:uppercase; letter-spacing:.12em;
    color:var(--accent); border:1px solid var(--accent-line); border-radius:999px; padding:2px 8px}
  .muted{color:var(--muted); font-size:13px; margin:6px 0 0}
  /* calendar */
  .calhead{display:flex; align-items:center; justify-content:space-between; margin-bottom:12px}
  .calhead .label{font-family:ui-serif,Georgia,serif; font-size:17px}
  .nav{background:transparent;border:1px solid var(--line);color:var(--ink);border-radius:8px;
    width:30px;height:30px;cursor:pointer;font-size:15px;line-height:1}
  .nav:hover{border-color:var(--accent-line);color:var(--accent)}
  table{width:100%; border-collapse:collapse}
  th{font-size:11px; font-weight:500; color:var(--muted); padding:6px 0; text-transform:uppercase; letter-spacing:.06em}
  td{text-align:center; padding:2px}
  .cell{position:relative; aspect-ratio:1/1; display:flex; flex-direction:column; align-items:center; justify-content:center;
    border-radius:10px; font-size:13px; color:var(--ink); cursor:pointer; border:1px solid transparent}
  .cell.empty{cursor:default}
  .cell.has:hover,.cell.day:hover{background:var(--panel-2); border-color:var(--line)}
  .cell.today{border-color:var(--accent-line); background:var(--accent-soft); color:var(--accent); font-weight:600}
  .cell .nub{width:5px;height:5px;border-radius:50%;background:var(--accent);position:absolute;bottom:7px}
  .cell.today .nub{background:var(--accent)}
  .cell.day:not(.has) .num{color:var(--muted)}
</style>
</head>
<body>
  <header>
    <div class="brand"><span class="dot"></span><h1>AIOS Home</h1></div>
    <div class="greet" id="greet"></div>
  </header>

  <div class="grid">
    <section class="card">
      <p class="ctitle">Today</p>
      <button class="btn" data-ritual="today">Plan my day <span class="k">/aios:today</span></button>
      <button class="btn" data-ritual="close-day">Close the day <span class="k">/aios:close-day</span></button>
      <button class="btn" data-ritual="close-session">Close session <span class="k">/aios:close-session</span></button>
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
      <p class="muted">A dot marks a day with a note. Click to read (rendered) · ⌘/Ctrl-click to edit the source.</p>
    </section>

    <section class="card">
      <p class="ctitle">Agents</p>
      <span class="soon">Phase 3</span>
      <p class="muted">Browse and spawn native-Claude workers from here.</p>
    </section>

    <section class="card">
      <p class="ctitle">Spaces</p>
      <span class="soon">Phase 5</span>
      <p class="muted">Companies &amp; collaboration spaces — mount, sync, invite.</p>
    </section>
  </div>

<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  let cur = { year: 0, month: 0 };

  document.querySelectorAll('[data-ritual]').forEach((b) =>
    b.addEventListener('click', () => vscode.postMessage({ type: 'ritual', name: b.getAttribute('data-ritual') })));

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
        const nub = (c.hasNote || c.isToday) ? '<span class="nub"></span>' : '';
        return '<td><div class="' + cls.join(' ') + '" data-date="' + c.date + '">'
          + '<span class="num">' + c.day + '</span>' + nub + '</div></td>';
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
