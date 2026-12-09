// 눈덩이 개수: 1개면 한 번만 던질 수 있어요
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-ball-')));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1', ROOT = path.join(__dirname, '..');
setTimeout(() => { console.log('TIMEOUT'); app.quit(); }, 60000);
app.whenReady().then(async () => { ipcMain.handle('app:version', () => '0.1.33');
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c).catch(e => { console.log('JS FAIL', e.message); return null; });
  const idx = path.join(ROOT, 'index.html'); await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', JSON.stringify([{ id:'t1', text:'기획서', done:true, createdAt:Date.now(), doneAt:Date.now(), subs:[] }]));
    for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1'); s.setItem('${STORE}:seenVersion', '9.9.9'); })()`);
  await win.loadFile(idx); await wait(6000);
  const cnt = () => js("document.getElementById('throwCnt').textContent");
  console.log('balls at start:', await cnt(), '/ chip:', await js("document.getElementById('focusTxt').textContent"));
  await js("document.getElementById('throwBtn').click()"); await wait(800);
  const fling = () => js(`(() => { const cv = document.querySelector('canvas'), o = { pointerId:1, bubbles:true, clientX:640, clientY:400 };
    cv.dispatchEvent(new PointerEvent('pointerdown', o)); cv.dispatchEvent(new PointerEvent('pointermove', { ...o, clientY:520 })); cv.dispatchEvent(new PointerEvent('pointerup', { ...o, clientY:520 })); })()`);
  for (let i = 1; i <= 3; i++) { await fling(); await wait(1500); console.log('after throw', i, '→ count', await cnt()); }
  console.log('toasts:', await js("[...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')"));
  app.quit(); });
