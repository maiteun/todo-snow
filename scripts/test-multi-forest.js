// 여러 숲 기능 점검 (임시 데이터 폴더에서 실제 서버로): node_modules\electron\dist\electron.exe scripts\test-multi-forest.js
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-multi-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, backgroundColor: '#0b1230', webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800); win.webContents.setFrameRate(30);
  const idx = path.join(__dirname, '..', 'index.html');
  const state = async (label) => console.log(label, await js(`(() => { const f = JSON.parse(localStorage.getItem('${STORE}:forests') || 'null'); return JSON.stringify({ active: f && f.active, list: f && f.list.map(x => ({ name: x.name, share: x.share, chatSeen: x.chatSeen })), oldKey: localStorage.getItem('${STORE}:forest'), oldShare: localStorage.getItem('${STORE}:shareTodos') }); })()`));
  const click = sel => js(`(() => { const el = ${sel}; if (!el) return 'NOT FOUND'; el.click(); return 'ok'; })()`);
  const tab = txt => `[...document.querySelectorAll('.ftab')].find(b => b.textContent.includes(${JSON.stringify(txt)}))`;
  await win.loadFile(idx);
  // 1) 예전 형식(숲 하나) 데이터 → 새 형식으로 옮겨지는지
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', '[]'); for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':shareNotice', ':throwTipDone']) s.setItem('${STORE}' + k, '1');
    s.setItem('${STORE}:forest', JSON.stringify({ forestId: '00000000-0000-0000-0000-000000000000', code: 'SNOW-OLD', name: '옛 숲', nick: '테스트', color: '#d8433f', lastEvt: null, lastLevel: null }));
    s.setItem('${STORE}:shareTodos', 'off'); s.setItem('${STORE}:chatSeen', '5'); })()`);
  await win.loadFile(idx); await wait(1000);
  await state('1) migrated      ');
  await wait(7000);
  await state('2) not a member  ');
  // 2) 숲 두 개 만들기
  await js(`window.confirm = () => true; null`);
  for (const name of ['팀 숲(테스트)', '친구 숲(테스트)']) {
    await click(`document.getElementById('forestBtn')`); await wait(400);
    await click(tab('숲 추가')); await wait(300);
    await js(`(() => { document.getElementById('fNick').value = '테스터'; document.getElementById('fName').value = ${JSON.stringify(name)}; document.getElementById('fMake').click(); })()`);
    await wait(6000); await state('3) made ' + name);
  }
  fs.writeFileSync(path.join(OUT, 'forests.png'), (await win.webContents.capturePage()).toPNG());
  console.log('tabs:', await js(`[...document.querySelectorAll('.ftab')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' | ')`));
  await click(tab('팀 숲')); await wait(4000); await state('4) switched team ');
  await click(tab('내 트리')); await wait(1500); await state('5) my tree       ');
  // 3) 정리: 두 숲에서 나가기
  for (const name of ['팀 숲', '친구 숲']) { await click(tab(name)); await wait(3500); await click(`[...document.querySelectorAll('#forestBody .btn.danger')].find(b => b.textContent.includes('나가기'))`); await wait(3000); }
  await state('6) after leaving ');
  app.quit();
});
