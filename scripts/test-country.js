// 나라(관리자 칸·나라 코드)·눈사람 이름 바꾸기·익명 통계 점검 (서버 응답은 가짜, 실제 서버에는 아무것도 안 보내요)
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-ctry-')));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1', ROOT = path.join(__dirname, '..');
const F1 = '00000000-0000-0000-0000-000000000001', F2 = '00000000-0000-0000-0000-000000000002';
const FAKE = `(() => { const of = window.fetch; window.__calls = []; let here = 'c1', created = 0;
  window.fetch = async (u, o) => { u = String(u); if (!/supabase/.test(u)) return of(u, o);
    const J = (b, st = 200) => new Response(JSON.stringify(b), { status:st, headers:{ 'content-type':'application/json' } }), m = (o && o.method) || 'GET', body = o && o.body ? JSON.parse(o.body) : {};
    const rpc = (u.match(/rpc\\/(\\w+)/) || [])[1]; if (rpc) window.__calls.push(rpc + ' ' + (o.body || ''));
    if (/rest\\/v1\\/members\\?forest_id/.test(u) && m === 'GET') return J([{ user_id:'me', nickname:'나', color:'#ff8fa3', level:1, done_count:0, coverage:0, balls:0, tree:{}, todos:[], joined_at:'2026-01-01', updated_at:new Date().toISOString() }]);
    if (rpc === 'am_admin') return J(true);
    if (rpc === 'admin_countries') return J([{ id:'c1', name:'flitto', code:'FLITTO-AB12C', forests:6, people:14, mine:here === 'c1' }, { id:'c2', name:'친구들', code:'FRIENDS-9QX2Z', forests:1, people:3, mine:here === 'c2' }]);
    if (rpc === 'my_forest_countries') return J([{ forest_id:'${F1}', country_id:'c1' }, { forest_id:'${F2}', country_id:'c2' }]);
    if (rpc === 'admin_move_me') { here = body.p_country; return J(here); }
    if (rpc === 'create_forest') { if (!body.p_country_code) return J({ message:'NO_COUNTRY' }, 400); created++; return J([{ forest_id:'00000000-0000-0000-0000-00000000000' + (2 + created), code:'SNOW-NEW0' + created }]); }
    if (rpc === 'forest_info') return J([]);
    if (rpc === 'ping') return J(null);
    return J([]); }; })()`;
app.whenReady().then(async () => { ipcMain.handle('app:version', () => '0.1.29');
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); const errs = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l >= 3 && !/jira:status|app:info/.test(m)) errs.push(m); });
  win.webContents.on('dom-ready', () => js(FAKE).catch(e => console.log('fake fail', e)));
  const idx = path.join(ROOT, 'index.html'); await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', '[]');
    s.setItem('${STORE}:forests', JSON.stringify({ v:2, active:'${F1}', list:[{ forestId:'${F1}', code:'SNOW-RTT00', name:'RTT', nick:'Zieun', color:'#ff8fa3', share:true, lastEvt:0 }, { forestId:'${F2}', code:'SNOW-FRND0', name:'친구 숲', nick:'Zieun', color:'#ff8fa3', share:true, lastEvt:0 }] }));
    s.setItem('${STORE}:sb', JSON.stringify({ a:'x', r:'y', exp:Date.now()/1000 + 99999, uid:'me' }));
    for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1'); s.setItem('${STORE}:seenVersion', '9.9.9'); })()`);
  await win.loadFile(idx); await wait(14000);
  const tabs = () => js(`[...document.querySelectorAll('#forestBody .ftab')].map(b => b.textContent).join(' | ')`);
  await js(`document.getElementById('forestBtn').click()`); await wait(700);
  console.log('tabs (flitto):', await tabs());
  console.log('admin rows:', await js(`[...document.querySelectorAll('.fadmin .crow')].map(r => r.textContent).join(' || ')`));
  fs.writeFileSync(path.join(__dirname, 'preview', 'country-admin.png'), (await win.webContents.capturePage()).toPNG());
  await js(`[...document.querySelectorAll('.fadmin .crow')].find(r => r.textContent.includes('친구들')).querySelector('.btn.cta').click()`); await wait(1500);
  console.log('tabs (친구들):', await tabs(), '/ pname:', await js(`document.getElementById('pname').textContent`));
  // 나라 없는 사람이 숲 만들기 → 나라 코드 묻기
  await js(`[...document.querySelectorAll('#forestBody .ftab')].find(b => b.textContent.includes('숲 추가')).click()`); await wait(300);
  await js(`document.getElementById('fNick').value = '친구A'; document.getElementById('fName').value = '새 숲'; document.getElementById('fMake').click()`); await wait(1200);
  console.log('ask open:', await js(`document.getElementById('askModal').classList.contains('open') + ' / ' + document.getElementById('askTitle').textContent`));
  await js(`document.getElementById('askIn').value = 'friends-9qx2z'; document.getElementById('askOk').click()`); await wait(1500);
  console.log('create calls:', await js(`window.__calls.filter(c => c.startsWith('create_forest')).join(' || ')`));
  // 눈사람 이름 바꾸기
  await js(`document.querySelectorAll('.modal.open').forEach(m => m.classList.remove('open'))`); await wait(300);
  await js(`document.querySelector('.tag.me').click()`); await wait(500);
  console.log('rename ask:', await js(`document.getElementById('askTitle').textContent + ' / value=' + document.getElementById('askIn').value`));
  await js(`document.getElementById('askIn').value = '눈송이'; document.getElementById('askOk').click()`); await wait(800);
  console.log('me label:', await js(`document.querySelector('.tag.me').textContent`), '/ nicks:', await js(`JSON.parse(localStorage.getItem('${STORE}:forests')).list.map(f => f.nick).join(',')`));
  console.log('ping:', await js(`window.__calls.filter(c => c.startsWith('ping')).join(' || ') || 'none (no desktop.version in test?)'`));
  console.log('errors:', errs.slice(0, 4).join(' || ') || 'none'); app.quit();
});
