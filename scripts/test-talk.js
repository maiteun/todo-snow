// 눈사람 한 번 누르기 → 걸어가서 열기 / 두 번 누르기 → 바로 카드 (이웃 숲 구경으로 점검, 서버에 아무것도 쓰지 않아요)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-talk-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800); win.webContents.setFrameRate(30);
  const errs = []; win.webContents.on('console-message', (_e, lvl, msg) => { if (lvl >= 3 && !/jira:status|app:info/.test(msg)) errs.push(msg); });
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', JSON.stringify([{id:'a',text:'테스트',done:false,subs:[]}])); for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1'); s.setItem('${STORE}:seenVersion', '9.9.9'); })()`);
  await win.loadFile(idx); await wait(5000);
  await js(`document.getElementById('tripBtn').click()`); await wait(4000);
  const went = await js(`(() => { const b = [...document.querySelectorAll('#tripList button')].find(b => b.textContent.includes('RTT')) || [...document.querySelectorAll('#tripList button')].find(b => b.textContent.startsWith('🧭')); if (b) { b.click(); return b.textContent; } return 'none'; })()`);
  await wait(5000); console.log('visit:', went, await js(`document.getElementById('pname').textContent`));
  const spot = async () => JSON.parse(await js(`JSON.stringify([...document.querySelectorAll('.tag.who')].filter(e => e.style.display !== 'none' && e.textContent && !e.textContent.startsWith('나')).map(e => { const r = e.getBoundingClientRect(); return { n:e.textContent, x:Math.round(r.left + r.width/2), y:Math.round(r.top - 35) }; }).filter(p => p.x > 40 && p.x < 1240 && p.y > 120 && p.y < 760))`));
  const click = async (p, count = 1) => { for (let i = 0; i < count; i++) { win.webContents.sendInputEvent({ type:'mouseDown', x:p.x, y:p.y, button:'left', clickCount:i + 1 }); win.webContents.sendInputEvent({ type:'mouseUp', x:p.x, y:p.y, button:'left', clickCount:i + 1 }); await wait(120); } };
  const openModal = () => js(`[...document.querySelectorAll('.modal.open')].map(m => m.id).join(',') || 'none'`);
  let ps = await spot(); console.log('snowmen on screen:', ps.map(p => p.n).join(' | ') || 'none');
  if (ps.length) {
    await click(ps[0]); await wait(600); console.log('single click → right away:', await openModal());
    await wait(6000); console.log('single click → after walking:', await openModal());
    fs.writeFileSync(path.join(OUT, 'talk-single.png'), (await win.webContents.capturePage()).toPNG());
    await js(`document.querySelectorAll('.modal.open').forEach(m => m.classList.remove('open'))`); await wait(800);
    ps = await spot();
    if (ps.length) { await click(ps[ps.length - 1], 2); await wait(900); console.log('double click:', await openModal()); }
  }
  console.log('errors:', errs.slice(0, 5).join(' || ') || 'none');
  app.quit();
});
