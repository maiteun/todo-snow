// 동료가 todo를 끝냈을 때 / 내가 끝냈을 때 점검 (서버 응답은 가짜, 실제 서버에는 아무것도 안 보내요)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-done-')));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1', ROOT = path.join(__dirname, '..'), FID = '00000000-0000-0000-0000-000000000000';
const FAKE = `(() => { const of = window.fetch; window.__sent = []; window.__evs = [];
  const mem = (uid, nick, color, extra) => ({ user_id:uid, nickname:nick, color, level:2, done_count:4, coverage:10, balls:1, tree:extra || {}, todos:[], joined_at:'2026-01-0' + (uid === 'me' ? 1 : 2), updated_at:new Date().toISOString() });
  window.fetch = async (u, o) => { u = String(u); if (!/supabase/.test(u)) return of(u, o);
    const J = b => new Response(JSON.stringify(b), { status:200, headers:{ 'content-type':'application/json' } }), m = (o && o.method) || 'GET';
    if (/rest\\/v1\\/members\\?forest_id/.test(u) && m === 'GET') return J([mem('me', '나', '#ff8fa3'), mem('pal', '지은', '#4f9dff', { msg:'오늘도 화이팅', lastDone:{ t:'주간 보고서 쓰기', at:Date.now() - 600000 } }), mem('pal2', '준영', '#ffb84f')]);
    if (/rest\\/v1\\/events/.test(u) && m === 'POST') { window.__sent.push(o.body); return J([]); }
    if (/rest\\/v1\\/events\\?forest_id=.*id=gt/.test(u)) { const e = window.__evs; window.__evs = []; return J(e); }
    if (/forest_info/.test(u)) return J([{ name:'우리 숲', code:'SNOW-TEST' }]);
    return J([]); }; })()`;
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); const errs = []; win.webContents.setFrameRate(30);
  win.webContents.on('console-message', (_e, l, m) => { if (l >= 3 && !/jira:status|app:info/.test(m)) errs.push(m); });
  win.webContents.on('dom-ready', () => js(FAKE).catch(e => console.log('fake fail', e)));
  const idx = path.join(ROOT, 'index.html'); await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', JSON.stringify([{id:'a',text:'디자인 시안 확인',done:false,subs:[]},{id:'b',text:'비밀 업무',done:false,hidden:true,subs:[]}]));
    s.setItem('${STORE}:forests', JSON.stringify({ v:2, active:'${FID}', list:[{ forestId:'${FID}', code:'SNOW-TEST', name:'우리 숲', nick:'나', color:'#ff8fa3', share:true, lastEvt:0 }] }));
    s.setItem('${STORE}:sb', JSON.stringify({ a:'x', r:'y', exp:Date.now()/1000 + 99999, uid:'me' }));
    for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1'); s.setItem('${STORE}:seenVersion', '9.9.9'); })()`);
  await win.loadFile(idx); await wait(7000);
  console.log('done tags:', await js(`[...document.querySelectorAll('.tag.donetag')].map(e => e.textContent || '(empty)').join(' | ')`));
  await js(`window.__evs = [{ id:5, forest_id:'${FID}', from_user:'pal2', to_user:null, kind:'done', payload:{ t:'고객 미팅 자료 정리' }, created_at:new Date().toISOString() }]`); await wait(6500);
  console.log('after 준영 done:', await js(`[...document.querySelectorAll('.tag.donetag')].map(e => e.textContent || '(empty)').join(' | ')`));
  console.log('tag boxes:', await js(`[...document.querySelectorAll('.tag.donetag')].map(e => { const r = e.getBoundingClientRect(); return e.textContent + ' @' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + getComputedStyle(e).display + ' op=' + e.style.opacity; }).join(' | ')`));
  console.log('toast:', await js(`[...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')`));
  fs.writeFileSync(path.join(__dirname, 'preview', 'done-friend.png'), (await win.webContents.capturePage()).toPNG());
  await js(`document.getElementById('listBtn').click()`); await wait(400);
  await js(`document.querySelector('#listBody .item[data-id="a"] .chk').click()`); await wait(9500);
  await js(`(() => { const t = document.querySelector('#listBody .item[data-id="b"] .chk'); t && t.click(); })()`); await wait(1500);
  console.log('sent events:', await js(`window.__sent.filter(b => b.includes('"done"')).join(' || ')`));
  console.log('errors:', errs.slice(0, 4).join(' || ') || 'none'); app.quit();
});
