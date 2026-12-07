// 이웃 숲 놀러가기 버튼·산 이름표·클릭 걷기 점검 (임시 데이터, 화면 없이)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-trip-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800); win.webContents.setFrameRate(30);
  const errs = []; win.webContents.on('console-message', (_e, lvl, msg) => { if (lvl >= 3) errs.push(msg); });
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', JSON.stringify([{id:'a',text:'테스트 todo',done:false,subs:[]}])); for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint', ':seenVersion']) s.setItem('${STORE}' + k, k === ':seenVersion' ? '9.9.9' : '1'); })()`);
  await win.loadFile(idx); await wait(5000);
  await js(`document.getElementById('tripBtn').click()`); await wait(4000);   // 이웃 목록 불러오기 (익명 로그인)
  console.log('menu:', await js(`[...document.querySelectorAll('#tripList > *')].map(b => b.textContent).join(' | ')`));
  console.log('mtn labels:', await js(`[...document.querySelectorAll('.tag.mtn')].filter(e => e.textContent && e.style.display !== 'none').map(e => e.textContent).join(' | ')`));
  fs.writeFileSync(path.join(OUT, 'trip-menu.png'), (await win.webContents.capturePage()).toPNG());
  await js(`document.getElementById('tripMenu').hidden = true`);
  // 아주 먼 곳(벽 너머)을 눌렀을 때: 9칸만 걷고 벽 앞에서 멈추는지
  const r = await js(`(async () => { const p0 = player.position.clone(); walkTo = new THREE.Vector3(0,0,0); return 1; })().catch(e => String(e))`).catch(e => 'noaccess');
  console.log('direct access:', r);
  // 실제 클릭: 화면 아래쪽 가장자리 땅
  const before = await js(`document.querySelector('#pname').textContent`);
  win.webContents.sendInputEvent({ type: 'mouseDown', x: 1200, y: 760, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseUp', x: 1200, y: 760, button: 'left', clickCount: 1 });
  await wait(5000);
  console.log('after far click, forest:', before, '->', await js(`document.querySelector('#pname').textContent`));
  fs.writeFileSync(path.join(OUT, 'trip-walk.png'), (await win.webContents.capturePage()).toPNG());
  // 첫 이웃 숲으로 놀러가기
  const went = await js(`(() => { document.getElementById('tripBtn').click(); const b = [...document.querySelectorAll('#tripList button')].find(b => b.textContent.startsWith('🧭')); if (b) { b.click(); return b.textContent; } return 'none'; })()`);
  await wait(4500);
  console.log('visit', went, '->', await js(`document.querySelector('#pname').textContent + ' / btn=' + document.getElementById('tripTxt').textContent`));
  fs.writeFileSync(path.join(OUT, 'trip-visit.png'), (await win.webContents.capturePage()).toPNG());
  await js(`document.getElementById('tripBtn').click()`); await wait(1500);
  console.log('back ->', await js(`document.querySelector('#pname').textContent`));
  console.log('errors:', errs.slice(0, 5).join(' || ') || 'none');
  app.quit();
});
