// @언급 · 채팅 10일 · 몸 색/펫 꾸미기 점검 (서버 응답은 가짜, 실제 서버에는 아무것도 안 보내요)
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-men-')));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1', ROOT = path.join(__dirname, '..'), FID = '00000000-0000-0000-0000-000000000001';
const FAKE = `(() => { const of = window.fetch, old = new Date(Date.now() - 86400000).toISOString(), now = () => new Date().toISOString();
  window.fetch = async (u, o) => { u = String(u); if (!/supabase/.test(u)) return of(u, o);
    const J = b => new Response(JSON.stringify(b), { status:200, headers:{ 'content-type':'application/json' } }), rpc = u.includes('/rpc/') ? u.split('/rpc/')[1].split('?')[0] : '', m = (o && o.method) || 'GET';
    if (u.includes('/auth/v1/')) return J({ access_token:'x', refresh_token:'y', expires_in:99999, user:{ id:'me' } });
    if (u.includes('/rest/v1/members?forest_id') && m === 'GET') return J([
      { user_id:'me', nickname:'나', color:'#ff8fa3', level:1, done_count:0, coverage:0, balls:0, tree:{}, todos:[], joined_at:'2026-01-01', updated_at:now() },
      { user_id:'p1', nickname:'yudami', color:'#4f9dff', level:2, done_count:3, coverage:0, balls:0, tree:{ look:{ skin:'skin_strawberry', pet:'pet_rabbit' } }, todos:[], joined_at:'2026-01-02', updated_at:now() },
      { user_id:'p3', nickname:'Kimjisu', color:'#7be08a', level:1, done_count:0, coverage:0, balls:0, tree:{ look:{ skin:'skin_choco', hat:'earmuffs' } }, todos:[], joined_at:'2026-01-04', updated_at:now() }]);
    if (u.includes('/rest/v1/events') && m === 'POST') { window.__posted = (window.__posted || []).concat(JSON.parse(o.body)); return J([]); }
    if (u.includes('/rest/v1/events') && u.includes('kind=eq.cheer')) { window.__chatQ = u; return J([{ id:5, forest_id:'f', from_user:'p1', to_user:null, kind:'cheer', payload:{ k:'chat', text:'일주일 전 글' }, created_at:new Date(Date.now() - 7*864e5).toISOString() }]); }
    if (u.includes('/rest/v1/events') && u.includes('id=gt.')) { const q = window.__inbox || []; window.__inbox = []; return J(q); }
    if (u.includes('/rest/v1/events')) return J([{ id:9 }]);
    if (rpc === 'am_admin') return J(false);
    return J([]); }; })()`;
setTimeout(() => { console.log('TIMEOUT'); app.quit(); }, 170000);
app.whenReady().then(async () => { ipcMain.handle('app:version', () => '0.1.31');
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c).catch(e => { console.log('JS FAIL:', c.slice(0, 60), '→', e.message); return null; }); const errs = []; win.webContents.setFrameRate(30);
  win.webContents.on('console-message', (_e, l, m) => { if (l >= 2 && !/jira:status|app:info|deprecat|Content-Security/i.test(m)) errs.push(m); });
  win.webContents.on('dom-ready', () => { js("addEventListener('error', e => console.error('STACK', e.error && e.error.stack))"); js(FAKE).catch(() => {}); });
  const idx = path.join(ROOT, 'index.html'); await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', JSON.stringify([{ id:'t1', text:'기획서', done:false, createdAt:Date.now(), doneAt:null, subs:[] }]));
    s.setItem('${STORE}:forests', JSON.stringify({ v:2, active:'${FID}', list:[{ forestId:'${FID}', code:'SNOW-FLITTO-RTT00', name:'RTT', nick:'나', color:'#ff8fa3', share:true, lastEvt:0 }] }));
    s.setItem('${STORE}:sb', JSON.stringify({ a:'x', r:'y', exp:Date.now()/1000 + 99999, uid:'me' })); s.setItem('${STORE}:chatOpen', '1');
    for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1'); s.setItem('${STORE}:seenVersion', '9.9.9'); })()`);
  await win.loadFile(idx); await wait(9000);
  const clean = () => js("document.querySelectorAll('.modal.open').forEach(m => m.classList.remove('open')); document.querySelectorAll('.toast').forEach(t => t.remove())");
  console.log('early errors:', errs.slice(0, 5).join(' || ') || 'none');
  console.log('chat query window:', await js("(() => { const m = decodeURIComponent(window.__chatQ || '').match(/gte\\.([^&]+)/); return m ? Math.round((Date.now() - Date.parse(m[1]))/864e5) + ' days' : 'none'; })()"));
  console.log('chat log:', await js("document.getElementById('chatLog').textContent.slice(0, 80)"), '/ head:', await js("document.getElementById('chatHead').textContent"), '/ ph:', await js("document.getElementById('chatIn').placeholder"));
  await js("(() => { const el = document.getElementById('chatIn'); el.focus(); el.value = '안녕 @yu'; el.selectionStart = el.selectionEnd = el.value.length; el.dispatchEvent(new Event('input')); })()"); await wait(300);
  console.log('mention box:', await js("(() => { const b = document.getElementById('mentionBox'); return b.hidden + ' / ' + b.textContent; })()"));
  await js("document.getElementById('chatIn').dispatchEvent(new KeyboardEvent('keydown', { key:'Enter', bubbles:true }))"); await wait(200);
  console.log('after pick:', JSON.stringify(await js("document.getElementById('chatIn').value")));
  await js("(() => { const el = document.getElementById('chatIn'); el.value += '이따 커피? @모두'; el.selectionStart = el.selectionEnd = el.value.length; })()");
  await js("document.getElementById('mentionBox').hidden = true; document.getElementById('chatIn').dispatchEvent(new KeyboardEvent('keydown', { key:'Enter', bubbles:true }))"); await wait(1500);
  console.log('posted:', await js("JSON.stringify((window.__posted || []).filter(p => p.kind === 'cheer').map(p => p.payload))"));
  await js("window.__inbox = [{ id:20, forest_id:'f', from_user:'p3', to_user:null, kind:'cheer', payload:{ k:'chat', text:'@나 이거 봐 주세요', at:['me'] }, created_at:new Date().toISOString() }]"); await wait(7000);
  console.log('toast:', await js("[...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')"));
  console.log('tome rows:', await js("document.querySelectorAll('.cm.tome').length"), '/ mention spans:', await js("document.querySelectorAll('.cm .mention').length"));
  fs.writeFileSync(path.join(__dirname, 'preview', 'mention-chat.png'), (await win.webContents.capturePage()).toPNG());
  // 꾸미기: 몸 색 + 펫 + 새 모자/옷/전구
  const looks = [{ skin:'skin_gold', pet:'pet_penguin', hat:'halo', lights:'starlights' }, { skin:'skin_rainbow', pet:'pet_rabbit', hat:'ribbon', outfit:'candycane' }, { skin:'skin_galaxy', pet:'pet_deer', hat:'earmuffs', outfit:'tuxedo' }, { skin:'skin_ice' }];
  for (let i = 0; i < looks.length; i++) { await clean();
    await js(`(() => { const k = '${STORE}:game2', g = JSON.parse(localStorage.getItem(k)); g.look = ${JSON.stringify(looks[i])}; localStorage.setItem(k, JSON.stringify(g)); })()`);
    await win.loadFile(idx); await wait(6500); await clean();
    await js("(() => { const A = window.__amb; A.controls.autoRotate = false; A.camera.position.set(2.5, 2.4, 17.2); A.controls.target.set(2.5, 1.2, 12.5); A.controls.update(); })()"); await wait(600);
    fs.writeFileSync(path.join(__dirname, 'preview', 'look-' + i + '.png'), (await win.webContents.capturePage()).toPNG()); }
  console.log('errors:', errs.slice(0, 6).join(' || ') || 'none'); app.quit(); });
