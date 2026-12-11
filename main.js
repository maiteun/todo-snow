// todo snow - 데스크톱 앱 (Electron)
// - 창을 닫아도 트레이에 남아 있어요
// - Ctrl+Alt+T: 지금 복사해 둔 링크/글을 바로 todo 바구니에 담아요
const { app, BrowserWindow, Tray, Menu, globalShortcut, clipboard, Notification, nativeImage, ipcMain, shell, session, screen, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const os = require('os');
const { spawn } = require('child_process');
// 앱 이름이 바뀌어도 데이터 폴더는 예전 이름 그대로 써서, 이미 담아 둔 todo와 설정이 사라지지 않게 해요
app.setPath('userData', path.join(app.getPath('appData'), '크리스마스 할 일 숲'));
// 앱이 언제 켜지고 꺼졌는지, 오류로 죽었는지 남기는 기록 (데이터 폴더의 app.log, 200KB 넘으면 app.log.old 로 넘겨요)
function logLine(msg) { try { const f = path.join(app.getPath('userData'), 'app.log'); if (fs.existsSync(f) && fs.statSync(f).size > 200000) fs.renameSync(f, f + '.old'); fs.appendFileSync(f, new Date().toISOString() + ' ' + msg + String.fromCharCode(10)); } catch {} }
process.on('uncaughtException', (e) => logLine('uncaught ' + ((e && e.stack) || e)));
process.on('unhandledRejection', (e) => logLine('unhandled ' + ((e && e.stack) || e)));
app.on('child-process-gone', (_e, d) => logLine('child gone ' + JSON.stringify(d)));

const APP_NAME = 'todo snow';
const HOTKEY = 'CommandOrControl+Alt+T';
let win = null, tray = null, quitting = false, pageReady = false;
const pending = [];

/* ---------- 아이콘 (작은 트리를 직접 그려서 PNG로) ---------- */
function crc32(buf) {
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    let c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function png(w, h, pix) {
  const row = w * 4 + 1, raw = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pix(x, y).forEach((v, i) => { raw[y * row + 1 + x * 4 + i] = v; });
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function treeIcon(size) {
  const tiers = [[.16, .44, .2], [.3, .64, .3], [.46, .84, .4]];
  return nativeImage.createFromBuffer(png(size, size, (x, y) => {
    const u = (x + .5) / size, v = (y + .5) / size;
    if (Math.abs(u - .5) + Math.abs(v - .11) < .09) return [255, 214, 94, 255];            // 별
    if (v > .82 && v < .96 && Math.abs(u - .5) < .08) return [120, 78, 46, 255];          // 줄기
    for (const [top, bot, hw] of tiers) {
      if (v >= top && v <= bot && Math.abs(u - .5) <= hw * (v - top) / (bot - top) + .03) {
        const d = Math.hypot(u - .38, v - .58), d2 = Math.hypot(u - .62, v - .74);
        if (d < .05) return [232, 67, 63, 255];                                             // 빨간 방울
        if (d2 < .05) return [244, 185, 58, 255];                                           // 금색 방울
        return [47, 140, 90, 255];
      }
    }
    return [0, 0, 0, 0];
  }));
}

/* ---------- 창 / 트레이 ---------- */
function showWin() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}
// 컴퓨터를 켤 때 자동으로 실행됐으면 창은 띄우지 않고 트레이·플로팅 창만 (알림은 계속 받아요)
const START_HIDDEN = process.argv.includes('--hidden') || (process.platform === 'darwin' && (() => { try { return app.getLoginItemSettings().wasOpenedAtLogin; } catch { return false; } })());
function notify(title, body) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: treeIcon(64), silent: false });
  n.on('click', showWin); n.show();
}
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 820, minHeight: 560,
    title: APP_NAME, icon: treeIcon(64), backgroundColor: '#0b1230', autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => { if (!START_HIDDEN) win.show(); else logLine('start hidden (login)'); });
  win.webContents.on('did-finish-load', () => { pageReady = true; while (pending.length) win.webContents.send('quick-add', pending.shift()); });
  // 카드의 Slack/Jira 링크는 평소 쓰는 브라우저(이미 로그인된 곳)에서 열어요
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (/^https?:/.test(url)) { e.preventDefault(); shell.openExternal(url); } });
  let toldTray = false;
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault(); win.hide();
    if (!toldTray) { toldTray = true; notify('트레이에서 계속 실행 중이에요 🎄', `복사한 링크는 ${hotkeyLabel()} 로 바로 담을 수 있어요. 완전히 끄려면 트레이 아이콘 → 종료`); }
  });
}
const IS_MAC = process.platform === 'darwin';
const hotkeyLabel = () => IS_MAC ? '⌘+Option+T' : HOTKEY.replace('CommandOrControl', 'Ctrl');
function loginItemOpts(open) {
  // 개발 중(npm start)에는 이 폴더를 인자로 넘겨야 앱이 제대로 켜져요
  return app.isPackaged ? { openAtLogin: open, args: ['--hidden'] } : { openAtLogin: open, path: process.execPath, args: [path.resolve(__dirname), '--hidden'] };
}
function buildTrayMenu() {
  const auto = app.getLoginItemSettings(loginItemOpts(true)).openAtLogin;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '🎄 열기', click: showWin },
    { label: `📋 복사한 내용 바구니에 담기  (${hotkeyLabel()})`, click: quickAdd },
    { type: 'separator' },
    { label: '📌 플로팅 todo 창 (화면 오른쪽)', type: 'checkbox', checked: !!widget, click: (item) => setWidget(item.checked) },
    { label: '📌 플로팅 창 위치를 처음으로 (안 보일 때)', click: resetWidgetPos },
    { label: IS_MAC ? '로그인할 때 실행' : 'Windows 시작할 때 실행', type: 'checkbox', checked: auto, click: (item) => { app.setLoginItemSettings(loginItemOpts(item.checked)); } },
    { type: 'separator' },
    { label: '종료', click: () => { quitting = true; app.quit(); } },
  ]));
}
function createTray() {
  tray = new Tray(treeIcon(32).resize({ width: 16, height: 16 }));
  tray.setToolTip(`${APP_NAME}\n${hotkeyLabel()}: 복사한 링크 바로 담기`);
  tray.on('click', showWin);
  buildTrayMenu();
}

/* ---------- 플로팅 todo 창: 화면 오른쪽에 반투명하게 떠 있어요 ---------- */
let widget = null, wCollapsed = false;
const W_MIN_H = 52; // 접었을 때 높이 (제목 줄만)
const wCfgPath = () => path.join(app.getPath('userData'), 'widget.json');
const loadW = () => { try { return JSON.parse(fs.readFileSync(wCfgPath(), 'utf8')); } catch { return {}; } };
const saveW = (patch) => { try { fs.writeFileSync(wCfgPath(), JSON.stringify({ ...loadW(), ...patch })); } catch {} };
function widgetHome() { const wa = screen.getPrimaryDisplay().workArea, w = 300, h = Math.min(520, wa.height - 140); return { x: wa.x + wa.width - w - 14, y: wa.y + 90, width: w, height: h }; }
// 창이 어느 모니터에든 충분히(가로 120px, 세로 40px 이상) 걸쳐 있는지
const onScreen = (r) => screen.getAllDisplays().some((dp) => { const a = dp.workArea, ix = Math.min(r.x + r.width, a.x + a.width) - Math.max(r.x, a.x), iy = Math.min(r.y + r.height, a.y + a.height) - Math.max(r.y, a.y); return ix >= 120 && iy >= 40; });
function resetWidgetPos() { if (!widget) { setWidget(true); return; } const h = widgetHome(); widget.setBounds(wCollapsed ? { ...h, height: W_MIN_H } : h); saveW({ bounds: h }); widget.showInactive(); }
function createWidget() {
  if (widget) return;
  const wa = screen.getPrimaryDisplay().workArea, w = 300, h = Math.min(520, wa.height - 140);
  const home = { x: wa.x + wa.width - w - 14, y: wa.y + 90, width: w, height: h };
  let b = loadW().bounds || home;
  if (!onScreen(b)) b = home; // 모니터를 빼거나 배치가 바뀌어 화면 밖이면, 주 모니터 오른쪽 위로 되돌려요
  logLine('widget create ' + JSON.stringify(b));
  widget = new BrowserWindow({ ...b, minWidth: 220, minHeight: 160, frame: false, transparent: true, hasShadow: false, alwaysOnTop: true, skipTaskbar: true, show: false,
    backgroundColor: '#00000000', title: APP_NAME + ' · 플로팅', webPreferences: { preload: path.join(__dirname, 'widget-preload.js'), contextIsolation: true, nodeIntegration: false } });
  widget.setAlwaysOnTop(true, 'floating');
  widget.setMaximizable(false); // 윗줄을 더블클릭해도 최대화되지 않게
  wCollapsed = !!loadW().collapsed;
  if (wCollapsed) { widget.setMinimumSize(220, W_MIN_H); widget.setSize(b.width, W_MIN_H); }
  widget.webContents.on('did-finish-load', () => { if (widget) widget.webContents.send('widget-collapsed', wCollapsed); });
  widget.loadFile(path.join(__dirname, 'widget.html'));
  widget.once('ready-to-show', () => widget && widget.showInactive());
  const keep = () => { if (!widget) return; const nb = widget.getBounds(); if (wCollapsed) nb.height = (loadW().bounds || {}).height || 520; saveW({ bounds: nb }); };
  widget.on('moved', keep); widget.on('resized', keep);
  widget.on('closed', () => { widget = null; logLine('widget closed'); });
  widget.webContents.on('render-process-gone', (_e, d) => { logLine('widget crashed ' + JSON.stringify(d)); setTimeout(() => { if (widget && !widget.isDestroyed()) widget.reload(); }, 1000); });
  widget.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}
function setWidget(on) {
  saveW({ visible: !!on });
  if (on) createWidget(); else if (widget) { widget.close(); widget = null; }
  if (tray) buildTrayMenu();
}
function applyCollapse(on) {
  if (!widget) return;
  const b = widget.getBounds(); wCollapsed = on; saveW({ collapsed: on });
  if (on) { saveW({ bounds: b }); widget.setMinimumSize(220, W_MIN_H); widget.setBounds({ x: b.x, y: b.y, width: b.width, height: W_MIN_H }); }
  else { const full = (loadW().bounds || {}).height || 520; widget.setMinimumSize(220, 160); widget.setBounds({ x: b.x, y: b.y, width: b.width, height: Math.max(160, full) }); }
  widget.webContents.send('widget-collapsed', on);
}
ipcMain.on('widget:collapse', (_e, on) => applyCollapse(!!on));
ipcMain.handle('widget:set', (_e, on) => { setWidget(!!on); return !!widget; });
ipcMain.handle('widget:status', () => !!widget);
ipcMain.on('widget:hide', () => setWidget(false));
ipcMain.on('widget:reorder', (_e, ids) => { if (win && Array.isArray(ids)) win.webContents.send('widget-reorder', ids.slice(0, 300).map(String)); });
ipcMain.on('widget:add', (_e, text) => { if (win && typeof text === 'string' && text.trim()) win.webContents.send('widget-add', text.trim().slice(0, 500)); });
ipcMain.on('widget:done', (_e, id) => { if (win) win.webContents.send('widget-done', id); });
ipcMain.on('widget:open', (_e, id) => { showWin(); if (win && id) win.webContents.send('widget-open', id); });

/* ---------- 매일 오전 10시: Jira 확인 → 바뀐 이슈를 알림으로 ----------
   앱이 켜져 있는 동안 1분마다 시계를 봐요. 10시가 지났는데 오늘 아직 안 했으면 한 번 실행해요 (10시에 컴퓨터가 꺼져 있었다면 켜질 때 해요) */
const JIRA_DAILY_HOUR = 10;
const dCfgPath = () => path.join(app.getPath('userData'), 'daily.json');
const loadD = () => { try { return JSON.parse(fs.readFileSync(dCfgPath(), 'utf8')); } catch { return {}; } };
const saveD = (patch) => { try { fs.writeFileSync(dCfgPath(), JSON.stringify({ ...loadD(), ...patch })); } catch {} };
const ymd = (d) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
let dailyRunning = false, dailyRetryAt = 0;
function jiraDailyCheck() {
  const n = new Date();
  if (n.getHours() < JIRA_DAILY_HOUR || dailyRunning || !win || !pageReady || Date.now() < dailyRetryAt || loadD().jira === ymd(n)) return;
  dailyRunning = true; win.webContents.send('jira-daily');
}
ipcMain.on('jira-daily-result', (_e, r) => {
  dailyRunning = false; const today = ymd(new Date());
  if (!r || r.skip) { saveD({ jira: today }); return; }
  if (!r.ok) {
    if (r.error === 'LOGIN') { saveD({ jira: today }); notify('🎫 Jira 로그인이 필요해요', '앱에서 🧺 → Jira 로그인을 다시 해 주세요. 그래야 매일 아침 확인할 수 있어요'); }
    else dailyRetryAt = Date.now() + 10 * 60 * 1000; // 인터넷 문제 등: 10분 뒤 다시 시도 (알림은 안 보내요)
    return; }
  saveD({ jira: today });
  const by = (t) => (r.log || []).filter((e) => e.t === t), uniq = (a) => [...new Map(a.map((e) => [e.key, e])).values()];
  const add = uniq(by('add')), chg = uniq(by('chg')), gone = uniq(by('gone')), lines = [];
  if (add.length) lines.push('🆕 새로 배정 ' + add.length + '개: ' + add.slice(0, 3).map((e) => e.key + ' ' + e.text).join(' / ') + (add.length > 3 ? ' …' : ''));
  chg.slice(0, 3).forEach((e) => lines.push('🔄 ' + e.key + ' ' + e.ch.join(', ')));
  if (chg.length > 3) lines.push('🔄 그 밖에 ' + (chg.length - 3) + '개 업데이트');
  if (gone.length) lines.push('✅ 목록에서 빠짐 ' + gone.length + '개 (완료되었거나 담당이 바뀜): ' + gone.slice(0, 3).map((e) => e.key).join(', '));
  notify('🎫 Jira 확인 (오전 ' + JIRA_DAILY_HOUR + '시)', lines.length ? lines.join('\n') : '바뀐 이슈가 없어요 · 진행 중 ' + r.total + '개');
});

/* ---------- 자동 업데이트 ----------
   새 버전이 올라오면 조용히 받아 두고, 화면에서 "지금 업데이트"를 누르면 설치하고 다시 켜져요.
   - 윈도우: electron-updater 로 처리해요
   - 맥: 개발자 인증서가 없어서 일반 방식은 못 써요. 대신 앱이 직접 새 zip 을 받아서, 앱이 꺼진 틈에 같은 자리에 덮어쓰고 다시 켜요
     (앱이 직접 받은 파일에는 "인터넷에서 받은 파일" 표시가 안 붙어서 "손상되었다/확인되지 않은 개발자" 경고도 안 나요) */
let updState = { state: 'none' }, autoUpdater = null, macZip = null, macBusy = false;
const UPD_API = 'https://api.github.com/repos/maiteun/todo-snow-download/releases/latest';
const updSend = (s) => { updState = s; if (win && !win.isDestroyed()) win.webContents.send('updater', s); };
const newerV = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
ipcMain.handle('updater:state', () => updState);
// 맥: 응용 프로그램 폴더로 옮기고 다시 켜요 (Electron 이 격리 경로도 알아서 처리해요)
ipcMain.handle('updater:moveApp', () => { if (process.platform !== 'darwin' || !app.isPackaged) return false;
  try { return app.moveToApplicationsFolder({ conflictHandler: () => true }); } catch (e) { logLine('move to Applications fail ' + e); return false; } });
// 업데이트 화면이 열리면 바로 새 버전을 확인하고 받기 시작해요 (한 시간을 기다리지 않게)
ipcMain.handle('updater:check', () => { if (process.platform === 'win32' && autoUpdater) autoUpdater.checkForUpdates().catch(() => updSend({ state: 'error' })); else if (process.platform === 'darwin' && app.isPackaged) macCheck(); return true; });
ipcMain.handle('updater:install', () => {
  if (process.platform === 'win32' && autoUpdater) { quitting = true; autoUpdater.quitAndInstall(true, true); return true; }
  if (process.platform === 'darwin' && macZip) {
    const appPath = path.resolve(process.execPath, '..', '..', '..');
    if (!appPath.endsWith('.app')) return false;
    if (macWhere() !== 'ok') { macFail('move', null, macWhere()); return false; }
    const sh = path.join(os.tmpdir(), 'todo-snow-update.sh');
    fs.writeFileSync(sh, [
      '#!/bin/sh', 'PID="$1"; ZIP="$2"; APP="$3"',
      'while kill -0 "$PID" 2>/dev/null; do sleep 0.5; done',
      'TMP=$(mktemp -d)', 'if ditto -x -k "$ZIP" "$TMP"; then',
      '  NEW=$(ls -d "$TMP"/*.app | head -1)', '  rm -rf "$APP.old"; mv "$APP" "$APP.old"',
      '  if ditto "$NEW" "$APP"; then rm -rf "$APP.old"; else rm -rf "$APP"; mv "$APP.old" "$APP"; fi', 'fi',
      'xattr -cr "$APP" 2>/dev/null', 'rm -rf "$TMP" "$ZIP"', 'open "$APP"', ''].join('\n'), { mode: 0o755 });
    spawn('/bin/sh', [sh, String(process.pid), macZip, appPath], { detached: true, stdio: 'ignore' }).unref();
    quitting = true; app.quit(); return true;
  }
  return false;
});
// 맥에서 앱이 어디서 켜졌는지: DMG 창(/Volumes) 이나 macOS 격리 경로(AppTranslocation) 면 업데이트를 덮어쓸 수 없어요
function macWhere() { const p = path.resolve(process.execPath, '..', '..', '..');
  if (/\/AppTranslocation\//.test(p)) return 'translocated'; if (p.startsWith('/Volumes/')) return 'dmg';
  try { fs.accessSync(path.dirname(p), fs.constants.W_OK); } catch { return 'readonly'; } return 'ok'; }
const macFail = (reason, v, e) => { logLine('mac update fail ' + reason + (e ? ' ' + ((e && e.message) || e) : '')); updSend({ state: 'error', reason, version: v || updState.version }); };
async function macCheck() {
  if (macBusy || macZip) return; macBusy = true;
  try {
    const r = await fetch(UPD_API, { headers: { 'User-Agent': 'todo-snow-updater', Accept: 'application/vnd.github+json' } }); if (!r.ok) return;
    const j = await r.json(), v = String(j.tag_name || '').replace(/^v/, '');
    if (!v || !newerV(v, app.getVersion())) { updSend({ state: 'none' }); return; }
    const asset = (j.assets || []).find((a) => a.name.endsWith('-' + process.arch + '.zip')); if (!asset) { macFail('noasset', v); return; }
    { const w = macWhere(); if (w !== 'ok') { macFail('move', v, w); return; } }
    updSend({ state: 'available', version: v });
    const dest = path.join(os.tmpdir(), asset.name), res = await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'todo-snow-updater' } });
    if (!res.ok || !res.body) throw new Error('download ' + res.status);
    const total = Number(res.headers.get('content-length')) || asset.size || 0, out = fs.createWriteStream(dest), reader = res.body.getReader(); let got = 0, last = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; out.write(value); got += value.length;
      if (total && Date.now() - last > 400) { last = Date.now(); updSend({ state: 'downloading', percent: Math.round(got / total * 100), version: v }); } }
    await new Promise((ok, no) => { out.end(); out.on('finish', ok); out.on('error', no); });
    if (total && got !== total) throw new Error('size mismatch');
    macZip = dest; updSend({ state: 'ready', version: v });
  } catch (e) { macFail('net', null, e); }
  finally { macBusy = false; }
}
function askMoveToApps() { try {
  if (app.isInApplicationsFolder() && macWhere() === 'ok') return;
  logLine('mac app outside Applications: ' + macWhere() + ' ' + process.execPath);
  const r = dialog.showMessageBoxSync(win && !win.isDestroyed() ? win : null, { type: 'question', buttons: ['응용 프로그램 폴더로 옮기기', '나중에'], defaultId: 0, cancelId: 1,
    message: 'todo snow 를 응용 프로그램 폴더로 옮길까요?', detail: '지금은 다운로드 폴더나 설치 창에서 켜져 있어서 자동 업데이트가 안 돼요. 옮기면 앱이 다시 켜지고, 그 뒤로는 새 버전이 알아서 설치돼요.' });
  if (r === 0) app.moveToApplicationsFolder({ conflictHandler: () => true });
} catch (e) { logLine('askMoveToApps ' + e); } }
function setupUpdater() {
  if (!app.isPackaged) return;
  if (process.platform === 'win32') {
    try { autoUpdater = require('electron-updater').autoUpdater; } catch (e) { return; }
    autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', (i) => updSend({ state: 'available', version: i.version }));
    autoUpdater.on('download-progress', (p) => updSend({ state: 'downloading', percent: Math.round(p.percent || 0), version: updState.version }));
    autoUpdater.on('update-downloaded', (i) => updSend({ state: 'ready', version: i.version }));
    autoUpdater.on('update-not-available', () => updSend({ state: 'none' }));
    autoUpdater.on('error', () => updSend({ state: 'error' }));
    const check = () => autoUpdater.checkForUpdates().catch(() => {});
    setTimeout(check, 8000); setInterval(check, 60 * 60 * 1000);
  } else if (process.platform === 'darwin') { setTimeout(macCheck, 8000); setInterval(macCheck, 60 * 60 * 1000); }
}

/* ---------- 단축키로 담기 ---------- */
function quickAdd() {
  const text = clipboard.readText();
  if (!text || !text.trim()) { notify('클립보드가 비어 있어요', 'Slack 스레드나 Jira 링크를 복사한 뒤 다시 눌러주세요'); return; }
  if (!win || !pageReady) { pending.push(text); return; }
  win.webContents.send('quick-add', text);
}
ipcMain.on('quick-add-result', (_e, r) => {
  const added = (r && r.added) || [];
  if (added.length) notify(`🎄 바구니에 ${added.length}개 담았어요`, added.slice(0, 4).join('\n') + (added.length > 4 ? `\n외 ${added.length - 4}개` : ''));
  else notify('담지 못했어요', (r && r.reason) || 'todo로 만들 내용을 못 찾았어요');
});

/* ---------- Jira: 앱 안에서 웹 로그인 ----------
   - 토큰/비밀번호를 저장하지 않아요. 앱 전용 브라우저 공간(persist:jira)에 로그인 상태만 남아요
   - 이슈는 그 로그인 상태로 Jira REST API를 읽어서 가져와요 (읽기만 해요) */
const JIRA_PART = 'persist:jira';
const jiraSes = () => session.fromPartition(JIRA_PART);
const cfgPath = () => path.join(app.getPath('userData'), 'jira.json');
const loadCfg = () => { try { return JSON.parse(fs.readFileSync(cfgPath(), 'utf8')); } catch { return {}; } };
const saveCfg = (c) => { try { fs.writeFileSync(cfgPath(), JSON.stringify(c)); } catch {} };
function normSite(s) {
  s = (s || '').trim(); if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return /\.(atlassian\.net|jira\.com)$/i.test(u.hostname) ? 'https://' + u.hostname : null; } catch { return null; }
}
let uaSet = false;
function prepJiraSession() { // 구글 로그인 등이 "앱 안 브라우저"를 막지 않도록 일반 Chrome처럼 보이게
  if (uaSet) return; uaSet = true;
  const ua = session.defaultSession.getUserAgent().replace(/\s*Electron\/\S+/i, '').replace(/\s*christmas-todo-forest\/\S+/i, '');
  jiraSes().setUserAgent(ua);
}
async function jiraFetch(site, p) {
  prepJiraSession();
  const r = await jiraSes().fetch(site + p, { headers: { Accept: 'application/json' } });
  if (r.status === 401 || r.status === 403) throw new Error('LOGIN');
  if (!r.ok) throw new Error('Jira 응답 오류 ' + r.status);
  try { return await r.json(); } catch { throw new Error('LOGIN'); } // 로그인 페이지(HTML)로 돌려보낸 경우
}
function adfToText(n) { // Jira 설명(ADF 형식) → 일반 글
  if (!n) return ''; if (typeof n === 'string') return n;
  const walk = (node) => {
    if (!node) return '';
    if (node.type === 'text') return node.text || '';
    if (node.type === 'hardBreak') return '\n';
    if (node.type === 'mention' || node.type === 'emoji') return (node.attrs && (node.attrs.text || node.attrs.shortName)) || '';
    if (node.type === 'inlineCard' || node.type === 'blockCard') return (node.attrs && node.attrs.url) || '';
    const inner = (node.content || []).map(walk).join('');
    if (['paragraph', 'heading', 'codeBlock', 'blockquote'].includes(node.type)) return inner + '\n';
    if (node.type === 'listItem') return '- ' + inner.trim() + '\n';
    return inner;
  };
  return walk(n).replace(/\n{3,}/g, '\n\n').trim();
}
ipcMain.on('app:notify', (_e, o) => {
  if (!o || !Notification.isSupported()) return; if (win && win.isVisible() && win.isFocused() && !o.force) return;
  const n = new Notification({ title: String(o.title || '').slice(0, 80), body: String(o.body || '').slice(0, 200), icon: treeIcon(64), silent: false });
  n.on('click', () => { showWin(); if (win && o.act) win.webContents.send('notify-click', o.act); }); n.show();
});
ipcMain.on('app:attention', () => { // 집중 타이머가 끝나면 작업표시줄/독에서 알려요
  if (!win || win.isDestroyed() || win.isFocused()) return; try { win.flashFrame(true); win.once('focus', () => { try { win.flashFrame(false); } catch {} }); } catch {} try { if (app.dock) app.dock.bounce('informational'); } catch {}
});
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('app:notes', () => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'release-notes.json'), 'utf8')); } catch { return {}; } });
ipcMain.handle('app:info', () => ({ version: app.getVersion(), packaged: app.isPackaged, auto: app.isPackaged && (process.platform === 'win32' || process.platform === 'darwin') }));
ipcMain.handle('jira:status', async () => {
  const { site } = loadCfg(); if (!site) return { connected: false };
  try { const me = await jiraFetch(site, '/rest/api/3/myself'); return { connected: true, site, user: me.displayName }; }
  catch (e) { return { connected: false, site, error: e.message }; }
});
ipcMain.handle('jira:login', async (_e, siteIn) => {
  const site = normSite(siteIn);
  if (!site) return { ok: false, error: '회사 Jira 주소를 확인해주세요 (예: https://회사이름.atlassian.net)' };
  try { const me = await jiraFetch(site, '/rest/api/3/myself'); saveCfg({ site }); return { ok: true, site, user: me.displayName }; } catch {}
  prepJiraSession();
  return new Promise((resolve) => {
    const lw = new BrowserWindow({ width: 560, height: 760, title: 'Jira 로그인', icon: treeIcon(64), autoHideMenuBar: true, parent: win || undefined,
      webPreferences: { partition: JIRA_PART, contextIsolation: true, nodeIntegration: false } });
    let done = false;
    const finish = (r) => { if (done) return; done = true; clearInterval(iv); resolve(r); if (!lw.isDestroyed()) lw.close(); if (win) showWin(); };
    const check = async () => { if (done) return; try { const me = await jiraFetch(site, '/rest/api/3/myself'); saveCfg({ site }); finish({ ok: true, site, user: me.displayName }); } catch {} };
    const iv = setInterval(check, 2500);
    lw.webContents.on('did-finish-load', check);
    lw.on('closed', () => { if (!done) { done = true; clearInterval(iv); resolve({ ok: false, error: '로그인 창을 닫았어요' }); } });
    lw.loadURL(site + '/jira/your-work');
  });
});
/* ---------- Confluence 문서: 링크만 붙여넣어도 제목·목차·내용·체크리스트를 가져와요 ----------
   Jira 와 같은 "앱 안 웹 로그인"을 써요 (토큰 저장 없음, 읽기만 해요) */
async function confFetch(origin, p) {
  prepJiraSession();
  const r = await jiraSes().fetch(origin + p, { headers: { Accept: 'application/json' } });
  if (r.status === 401 || r.status === 403) throw new Error('LOGIN');
  if (!r.ok) throw new Error('Confluence 응답 오류 ' + r.status);
  try { return await r.json(); } catch { throw new Error('LOGIN'); }
}
const decodeEnt = (s) => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
const confText = (h) => decodeEnt(String(h || '')
  .replace(/<ac:structured-macro[^>]*ac:name="(?:code|noformat)"[\s\S]*?<\/ac:structured-macro>/g, ' ')
  .replace(/<ac:task-id>[\s\S]*?<\/ac:task-id>/g, '').replace(/<ac:task-status>incomplete<\/ac:task-status>/g, '☐ ').replace(/<ac:task-status>complete<\/ac:task-status>/g, '☑ ')
  .replace(/<(?:br|\/p|\/div|\/tr|\/h[1-6]|\/li|\/ac:task-body)[^>]*>/gi, '\n').replace(/<li[^>]*>/gi, '- ').replace(/<[^>]+>/g, ''))
  .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();
function parseConfluence(j) {
  const html = (j.body && j.body.storage && j.body.storage.value) || '', tasks = [], heads = [];
  for (const m of html.matchAll(/<ac:task>[\s\S]*?<ac:task-status>(complete|incomplete)<\/ac:task-status>[\s\S]*?<ac:task-body>([\s\S]*?)<\/ac:task-body>/g)) { const t = confText(m[2]).replace(/\n/g, ' ').trim(); if (t) tasks.push({ title: t, done: m[1] === 'complete' }); }
  for (const m of html.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/g)) { const t = confText(m[2]).replace(/\n/g, ' ').trim(); if (t) heads.push(t.slice(0, 40)); }
  return { title: j.title || '', space: (j.space && j.space.name) || '', headings: heads.slice(0, 12), tasks: tasks.slice(0, 20), text: confText(html).slice(0, 3500) };
}
ipcMain.handle('confluence:page', async (_e, url) => {
  let u; try { u = new URL(url); } catch { return { ok: false, error: '주소를 읽을 수 없어요' }; }
  const origin = normSite(u.origin); if (!origin) return { ok: false, error: '회사 Atlassian 주소가 아니에요' };
  const m = u.pathname.match(/\/pages\/(\d+)/) || [null, u.searchParams.get('pageId')]; const id = m[1]; if (!id || !/^\d+$/.test(id)) return { ok: false, error: '문서 번호를 찾지 못했어요' };
  try { return { ok: true, ...parseConfluence(await confFetch(origin, '/wiki/rest/api/content/' + id + '?expand=body.storage,space')) }; }
  catch (e) { return { ok: false, error: e.message, origin }; }
});
ipcMain.handle('confluence:login', (_e, originIn) => {
  const origin = normSite(originIn); if (!origin) return { ok: false, error: '주소를 확인할 수 없어요' };
  prepJiraSession();
  return new Promise((resolve) => {
    const lw = new BrowserWindow({ width: 560, height: 760, title: 'Confluence 로그인', icon: treeIcon(64), autoHideMenuBar: true, parent: win || undefined,
      webPreferences: { partition: JIRA_PART, contextIsolation: true, nodeIntegration: false } });
    let done = false;
    const finish = (r) => { if (done) return; done = true; clearInterval(iv); resolve(r); if (!lw.isDestroyed()) lw.close(); if (win) showWin(); };
    const check = async () => { if (done) return; try { await confFetch(origin, '/wiki/rest/api/user/current'); finish({ ok: true }); } catch {} };
    const iv = setInterval(check, 2500);
    lw.webContents.on('did-finish-load', check);
    lw.on('closed', () => { if (!done) { done = true; clearInterval(iv); resolve({ ok: false, error: '로그인 창을 닫았어요' }); } });
    lw.loadURL(origin + '/wiki/');
  });
});
ipcMain.handle('jira:logout', async () => { await jiraSes().clearStorageData(); return { ok: true }; });
ipcMain.handle('jira:mine', async () => {
  const { site } = loadCfg(); if (!site) return { ok: false, error: 'NOSITE' };
  const jql = 'assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC';
  const fields = 'summary,status,description,subtasks,issuetype,parent';
  try {
    const data = await jiraFetch(site, `/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&fields=${fields}&maxResults=50`);
    const all = data.issues || [];
    const parents = new Set(all.filter(i => !(i.fields.issuetype && i.fields.issuetype.subtask)).map(i => i.key));
    const issues = all
      .filter(i => !(i.fields.issuetype && i.fields.issuetype.subtask) || !(i.fields.parent && parents.has(i.fields.parent.key))) // 부모가 목록에 있으면 하위 todo로만
      .map(i => ({
        key: i.key, url: `${site}/browse/${i.key}`, title: i.fields.summary || i.key, status: i.fields.status && i.fields.status.name,
        note: adfToText(i.fields.description).slice(0, 4000),
        subs: (i.fields.subtasks || []).map(s => ({ key: s.key, title: s.fields.summary, done: !!(s.fields.status && s.fields.status.statusCategory && s.fields.status.statusCategory.key === 'done') })),
      }));
    return { ok: true, site, issues };
  } catch (e) { return { ok: false, site, error: e.message }; }
});

/* ---------- 시작 ---------- */
// 개발용(electron.exe 로 직접 켠 것)인데 이 PC에 설치본이 있으면, 설치본을 대신 켜고 개발용은 바로 꺼요.
// (작업표시줄 고정이나 "시작할 때 실행"이 예전 개발용을 가리키고 있어도 설치본이 열리게) 개발할 때는 npm start (--dev) 로 켜요
if (!app.isPackaged && !process.argv.includes('--dev') && process.platform === 'win32') {
  const inst = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'christmas-todo-forest', 'todo snow.exe');
  if (fs.existsSync(inst)) { logLine('dev copy -> opening installed app instead'); spawn(inst, [], { detached: true, stdio: 'ignore' }).unref(); app.exit(0); }
}
logLine('start v' + app.getVersion() + ' packaged=' + app.isPackaged + ' args=' + JSON.stringify(process.argv.slice(1)));
if (!app.requestSingleInstanceLock()) {
  logLine('already running -> this copy quits'); app.quit();
} else {
  app.on('second-instance', showWin);
  app.setAppUserModelId('com.christmas.todoforest');
  app.whenReady().then(() => {
    createWindow();
    createTray();
    if (loadW().visible !== false) createWidget(); // 처음엔 기본으로 띄워요. ✕ 로 숨기거나 트레이에서 끄면 그 뒤로는 안 띄워요
    const fixWidget = () => { if (widget && !widget.isDestroyed() && !onScreen(widget.getBounds())) { logLine('widget off-screen -> move home'); resetWidgetPos(); } };
    screen.on('display-removed', fixWidget); screen.on('display-metrics-changed', fixWidget); screen.on('display-added', fixWidget);
    setupUpdater();
    if (process.platform === 'darwin' && app.isPackaged) setTimeout(askMoveToApps, 1500);
    // 처음 한 번: "시작할 때 실행"을 기본으로 켜요 (트레이에 있어야 알림을 받을 수 있어요). 트레이 메뉴에서 끄면 다시 켜지 않아요
    if (app.isPackaged && !loadD().loginDefault) { try { app.setLoginItemSettings(loginItemOpts(true)); buildTrayMenu(); logLine('login item on (default)'); } catch (e) { logLine('login item fail ' + e); } saveD({ loginDefault: true }); }
    setInterval(jiraDailyCheck, 60 * 1000); setTimeout(jiraDailyCheck, 25 * 1000);
    if (!globalShortcut.register(HOTKEY, quickAdd)) notify('단축키를 쓸 수 없어요', `${hotkeyLabel()} 를 다른 프로그램이 쓰고 있어요. 트레이 메뉴에서 담기를 눌러주세요`);
  });
  app.on('activate', showWin); // 맥: 독 아이콘을 누르면 창을 다시 열어요
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { logLine('quit'); globalShortcut.unregisterAll(); });
  app.on('render-process-gone', (_e, wc, d) => { logLine('screen crashed ' + JSON.stringify(d)); if (d.reason !== 'clean-exit' && win && !win.isDestroyed() && wc === win.webContents) setTimeout(() => { try { win.reload(); } catch {} }, 1000); }); // 화면이 죽으면 다시 그려요
  app.on('window-all-closed', (e) => e.preventDefault()); // 트레이에 남기
}
