// 걷기·바구니 옮기기·숲 길 점검 (임시 데이터, 화면 없이)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-walk-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, backgroundColor: '#0b1230', webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800); win.webContents.setFrameRate(30);
  const errs = []; win.webContents.on('console-message', (_e, lvl, msg) => { if (lvl >= 3) errs.push(msg); });
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', JSON.stringify([{id:'a',text:'테스트 todo',done:false,subs:[]}])); for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1'); })()`);
  await win.loadFile(idx); await wait(5000);
  const press = async (key, ms) => { await js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '${key}' }))`); await wait(ms); await js(`window.dispatchEvent(new KeyboardEvent('keyup', { key: '${key}' }))`); };
  fs.writeFileSync(path.join(OUT, 'walk-0.png'), (await win.webContents.capturePage()).toPNG());
  await press('ArrowLeft', 1400); await press('ArrowUp', 900);
  fs.writeFileSync(path.join(OUT, 'walk-1.png'), (await win.webContents.capturePage()).toPNG());
  await press('ArrowRight', 3800); await wait(1500);   // 동쪽 끝까지 → 숲이 없으면 안내만
  fs.writeFileSync(path.join(OUT, 'walk-edge.png'), (await win.webContents.capturePage()).toPNG());
  console.log('toast:', await js(`[...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')`));
  // 바구니 끌어서 옮기기
  await js(`document.getElementById('listBtn').click()`); await wait(400);
  await js(`(() => { const h = document.querySelector('#drawer header'), r = h.getBoundingClientRect(), x = r.left + 60, y = r.top + 20;
    h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: x, clientY: y }));
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: x - 600, clientY: y + 120 }));
    window.dispatchEvent(new PointerEvent('pointerup', { clientX: x - 600, clientY: y + 120 })); })()`); await wait(400);
  console.log('drawer:', await js(`(() => { const d = document.getElementById('drawer'), r = d.getBoundingClientRect(); return d.className + ' @' + Math.round(r.left) + ',' + Math.round(r.top) + ' saved=' + localStorage.getItem('${STORE}:drawerPos'); })()`));
  fs.writeFileSync(path.join(OUT, 'drawer-float.png'), (await win.webContents.capturePage()).toPNG());
  console.log('errors:', errs.slice(0, 5).join(' || ') || 'none');
  app.quit();
});
