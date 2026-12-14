const { app, BrowserWindow, session, Menu } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const state = require('./runtime-state.cjs')(root);
fs.mkdirSync(state, { recursive: true, mode: 0o700 });
fs.chmodSync(state, 0o700);
app.setPath('userData', path.join(state, 'browser'));
app.setName('M3E Flash Login');
if (!app.requestSingleInstanceLock()) app.quit();
let win;
let quitting=false;
app.on('before-quit', () => { quitting=true; });
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, async () => {
  if (app.isReady()) await session.fromPartition('persist:mapify').cookies.flushStore();
  app.exit(0);
});
app.on('window-all-closed', () => {});
app.on('activate', () => { if (win) win.show(); });
app.on('second-instance', () => { if (win) win.show(); });
function secret(name) {
  const p = path.join(state, name);
  if (!fs.existsSync(p)) fs.writeFileSync(p, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(p, 'utf8').trim();
}
const token = secret('provider-token');
app.whenReady().then(() => {
  const ses = session.fromPartition('persist:mapify');
  ses.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  win = new BrowserWindow({ width: 1100, height: 800, title: 'M3E Flash — Mapify Login', webPreferences: { session: ses, nodeIntegration: false, contextIsolation: true, sandbox: true } });
  win.webContents.on('console-message', (_event, details) => { if(details?.level === 'error') console.error('Mapify renderer:', details.message); });
  win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); } });
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'M3E Flash', submenu: [{ label: 'Mapify Login', click: () => win.show() }, { label: 'Open latest verified map', click: () => { const dir=path.join(state,'artifacts'); if (!fs.existsSync(dir)) return; const maps=fs.readdirSync(dir).flatMap(id=>{ try { const p=JSON.parse(fs.readFileSync(path.join(dir,id,'provenance.json'),'utf8')); return [p]; } catch { return []; } }).sort((a,b)=>b.verified_at.localeCompare(a.verified_at)); if(maps[0] && /^[a-f0-9-]+$/.test(maps[0].saved_file_id)) { win.loadURL('https://mapify.so/ja/app/'+maps[0].saved_file_id); win.show(); } } }, { label: 'Quit', click: () => { win.removeAllListeners('close'); app.quit(); } }] }, { role: 'editMenu' }]));
  win.loadURL('https://mapify.so/ja/signin');
  http.createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    const reply = (status, body) => { res.writeHead(status); res.end(JSON.stringify(body)); };
    if (req.headers.authorization !== `Bearer ${token}`) return reply(401, { error: 'unauthorized' });
    try {
      if (req.url === '/health') return reply(200, { service: 'm3e-flash-provider', persistent_session: true });
      const action = req.url?.replace('/rpc/', '');
      if (req.method !== 'POST' || !req.url.startsWith('/rpc/')) return reply(404, { error: 'not_found' });
      const body = await require('./http-body.cjs')(req);
      const result = await require('./provider-ops.cjs')(ses, action, body);
      reply(200, result);
    } catch (e) { reply(502, { error: ['input_too_large', 'invalid_task_id', 'invalid_download'].includes(e.message) ? e.message : 'provider_request_failed',transport:e.transport||{kind:['TimeoutError','AbortError'].includes(e.name)?'timeout':'internal'} }); }
  }).listen(8791, '127.0.0.1', () => console.log('M3E Flash provider listening on 127.0.0.1:8791'));
});
