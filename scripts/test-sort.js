// 끌어서 순서 바꾸기 점검 (임시 데이터, 화면 없이)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-sort-')));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1', mk = (t, done) => ({ id: t, text: t, done, subs: [], createdAt: 1, doneAt: done ? 2 : null, rw: done ? 1 : 0 });
const todos = [mk('A', false), mk('B', false), mk('X', true), mk('C', false)];
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800);
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', ${JSON.stringify(JSON.stringify(todos))}); for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone']) s.setItem('${STORE}' + k, '1'); })()`);
  await win.loadFile(idx); await wait(5000);
  await js(`document.getElementById('listBtn').click()`); await wait(500);
  const order = () => js(`JSON.parse(localStorage.getItem('${STORE}')).map(t => t.id + (t.done ? '(done)' : '')).join(' ')`);
  console.log('before:', await order());
  // C 를 맨 위로 끌어 올리기
  const r = await js(`(() => { const rows = [...document.querySelectorAll('#listBody .item')]; const c = rows.find(x => x.dataset.id === 'C'), a = rows.find(x => x.dataset.id === 'A');
    const g = c.querySelector('.grip'), ab = a.getBoundingClientRect(), gb = g.getBoundingClientRect();
    g.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, clientX: gb.x + 2, clientY: gb.y + 2 }));
    g.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: gb.x + 2, clientY: ab.top + 2 }));
    g.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientX: gb.x + 2, clientY: ab.top + 2 })); return 'ok'; })()`);
  await wait(500); console.log('after drag C to top:', await order());
  console.log('drawer shows:', await js(`[...document.querySelectorAll('#listBody .item .txt')].map(x => x.firstChild.textContent).join(' ')`));
  app.quit();
});
