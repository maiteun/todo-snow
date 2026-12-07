// 리마인드 알림 점검: 오늘 안 들어온 상태로 켜서, 화면이 OS 알림을 요청하는지 (임시 데이터, 화면 없이)
// 시계를 오후 3시(평일)로 바꿔서 확인해요
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-remind-')));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
const got = []; ipcMain.on('app:notify', (_e, o) => got.push(o));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c);
  const errs = []; win.webContents.on('console-message', (_e, lvl, msg) => { if (lvl >= 3 && !/jira:status|app:info/.test(msg)) errs.push(msg); });
  // 평일 오후 3시로 시계 고정 + 창이 안 보이는 상태로
  win.webContents.on('dom-ready', () => js(`(() => { const R = Date, base = new R(2026, 11, 8, 15, 0, 0).getTime(), off = base - R.now();
    class D extends R { constructor(...a) { super(...(a.length ? a : [R.now() + off])); } static now() { return R.now() + off; } } window.Date = D;
    Object.defineProperty(document, 'hidden', { get: () => true }); document.hasFocus = () => false; })()`).catch(() => {}));
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', JSON.stringify([{id:'a',text:'보고서 쓰기',done:false,subs:[]},{id:'b',text:'회의',done:false,subs:[]}]));
    for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1');
    s.setItem('${STORE}:seenVersion', '9.9.9'); s.setItem('${STORE}:seenAt', String(Date.now() - 2*86400000)); })()`);
  await win.loadFile(idx); await wait(23000);
  console.log('notifications:', JSON.stringify(got));
  console.log('nudgeDay set:', await js(`localStorage.getItem('${STORE}:nudgeDay')`));
  got.length = 0; await js(`dailyNudge && 0`).catch(() => {}); await wait(61000);
  console.log('second minute (should be none):', JSON.stringify(got));
  console.log('errors:', errs.slice(0, 5).join(' || ') || 'none');
  app.quit();
});
