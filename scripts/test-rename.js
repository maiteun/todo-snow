// 숲 이름 바꾸기 점검 (서버 응답은 가짜로 바꿔 끼워요, 실제 서버에는 아무것도 안 보내요)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-rn-')));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1', ROOT = path.join(__dirname, '..'), FID = '00000000-0000-0000-0000-000000000000';
const FAKE = `(() => { const of = window.fetch; window.__sent = [];
  window.fetch = async (u, o) => { u = String(u); if (!/supabase/.test(u)) return of(u, o);
    const J = b => new Response(JSON.stringify(b), { status:200, headers:{ 'content-type':'application/json' } }), m = (o && o.method) || 'GET';
    if (/rest\\/v1\\/members\\?forest_id/.test(u) && m === 'GET') return J([{ user_id:'me', nickname:'나', color:'#ff8fa3', level:1, done_count:0, coverage:0, balls:0, tree:{}, todos:[], joined_at:'2026-01-01', updated_at:new Date().toISOString() }]);
    if (/rename_forest|\\/events$/.test(u) && m === 'POST') { window.__sent.push(u.split('/').pop() + ' ' + o.body); return J('ok'); }
    if (/forest_info/.test(u)) return J([{ name:window.__sent.length ? '눈사람 팀' : '우리 숲', code:'SNOW-TEST' }]);
    return J([]); }; })()`;
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); const errs = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l >= 3 && !/jira:status|app:info/.test(m)) errs.push(m); });
  win.webContents.on('dom-ready', () => js(FAKE).catch(e => console.log('fake fail', e)));
  const idx = path.join(ROOT, 'index.html'); await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', '[]');
    s.setItem('${STORE}:forests', JSON.stringify({ v:2, active:'${FID}', list:[{ forestId:'${FID}', code:'SNOW-TEST', name:'우리 숲', nick:'나', color:'#ff8fa3', share:true, lastEvt:0 }] }));
    s.setItem('${STORE}:sb', JSON.stringify({ a:'x', r:'y', exp:Date.now()/1000 + 99999, uid:'me' }));
    for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1'); s.setItem('${STORE}:seenVersion', '9.9.9'); })()`);
  await win.loadFile(idx); await wait(4000);
  await js(`document.getElementById('forestBtn').click()`); await wait(800);
  console.log('title:', await js(`(document.querySelector('#forestModal .fname') || {}).textContent`));
  await js(`document.querySelector('#forestModal .fedit').click()`); await wait(300);
  console.log('input:', await js(`document.querySelector('#forestModal .frow input').value`));
  fs.writeFileSync(path.join(__dirname, 'preview', 'rename.png'), (await win.webContents.capturePage()).toPNG());
  await js(`(() => { const inp = [...document.querySelectorAll('#forestModal .frow input')].find(i => i.value === '우리 숲'); inp.value = '눈사람 팀'; inp.parentNode.querySelector('.cta').click(); })()`); await wait(1500);
  console.log('sent:', await js(`window.__sent.join(' || ')`));
  console.log('title now:', await js(`(document.querySelector('#forestModal .fname') || {}).textContent`), '/ pname:', await js(`document.getElementById('pname').textContent`));
  console.log('saved:', await js(`JSON.parse(localStorage.getItem('${STORE}:forests')).list[0].name`));
  console.log('errors:', errs.slice(0, 4).join(' || ') || 'none'); app.quit();
});
