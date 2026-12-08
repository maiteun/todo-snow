// 배경 요소 점검: 시간대 하늘 · 모닥불 · 썰매 · 손님 · 집중 모드 · 퇴근 · 이름표 가림 · 선물 모양 (서버 응답은 가짜)
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-amb-')));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1', ROOT = path.join(__dirname, '..'), FID = '00000000-0000-0000-0000-000000000001';
const FAKE = `(() => { const of = window.fetch, old = new Date(Date.now() - 86400000).toISOString(), now = () => new Date().toISOString();
  const gifts = ['a1','b22','c333','d4444','e55555','f6'].map((id, i) => ({ id, from_user:'pal', from_name:'지은', to_user:'me', to_name:'나', message:'hi', image_path:null, pos:{ x:-3 + i*1.3, z:11 + (i%2) }, color:['#d8433f','#2f8f5b','#3f6fd8','#c79a2c','#9b4fd1','#e0607e'][i], created_at:now(), opened_at:null }));
  window.fetch = async (u, o) => { u = String(u); if (!/supabase/.test(u)) return of(u, o);
    const J = b => new Response(JSON.stringify(b), { status:200, headers:{ 'content-type':'application/json' } }), rpc = u.includes('/rpc/') ? u.split('/rpc/')[1].split('?')[0] : '';
    if (u.includes('/auth/v1/')) return J({ access_token:'x', refresh_token:'y', expires_in:99999, user:{ id:'me' } });
    if (u.includes('/rest/v1/members?forest_id')) return J([
      { user_id:'me', nickname:'나', color:'#ff8fa3', level:1, done_count:0, coverage:0, balls:0, tree:{}, todos:[], joined_at:'2026-01-01', updated_at:now() },
      { user_id:'p1', nickname:'yudami', color:'#4f9dff', level:2, done_count:3, coverage:0, balls:0, tree:{ msg:'점심 먹었지' }, todos:[], joined_at:'2026-01-02', updated_at:old },
      { user_id:'p2', nickname:'bbang', color:'#ffb84f', level:1, done_count:1, coverage:0, balls:0, tree:{ msg:'메리 크리스마스' }, todos:[], joined_at:'2026-01-03', updated_at:old },
      { user_id:'p3', nickname:'Kimjisu', color:'#7be08a', level:1, done_count:0, coverage:0, balls:0, tree:{ msg:'내가 그렸으면..' }, todos:[], joined_at:'2026-01-04', updated_at:now() }]);
    if (rpc === 'my_gifts') return J(gifts);
    if (rpc === 'am_admin') return J(false);
    return J([]); }; })()`;
setTimeout(() => { console.log('TIMEOUT'); app.quit(); }, 160000);
app.whenReady().then(async () => { ipcMain.handle('app:version', () => '0.1.30');
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c).catch(e => { console.log('JS FAIL:', c.slice(0, 60), '→', e.message); return null; }); const errs = []; win.webContents.setFrameRate(30);
  win.webContents.on('console-message', (_e, l, m, ln) => { if (l >= 1 && /ambient|length/.test(m)) console.log('CONSOLE', l, m, 'line', ln); if (l >= 2 && !/jira:status|app:info|deprecat|Content-Security/i.test(m)) errs.push(m); });
  win.webContents.on('dom-ready', () => { js("addEventListener('error', e => console.error('STACK', e.error && e.error.stack))"); js(FAKE).catch(() => {}); });
  const idx = path.join(ROOT, 'index.html'); await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', JSON.stringify([{ id:'t1', text:'기획서', done:false, createdAt:Date.now(), doneAt:null, subs:[] }]));
    s.setItem('${STORE}:forests', JSON.stringify({ v:2, active:'${FID}', list:[{ forestId:'${FID}', code:'SNOW-FLITTO-RTT00', name:'RTT', nick:'나', color:'#ff8fa3', share:true, lastEvt:0 }] }));
    s.setItem('${STORE}:sb', JSON.stringify({ a:'x', r:'y', exp:Date.now()/1000 + 99999, uid:'me' }));
    for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1'); s.setItem('${STORE}:seenVersion', '9.9.9'); })()`);
  await win.loadFile(idx); await wait(9000);
  const clean = () => js("document.querySelectorAll('.modal.open').forEach(m => m.classList.remove('open')); document.querySelectorAll('.toast').forEach(t => t.remove())");
  const shot = async n => { await clean(); await wait(300); fs.writeFileSync(path.join(__dirname, 'preview', n), (await win.webContents.capturePage()).toPNG()); };
  console.log('early errors:', errs.slice(0, 5).join(' || ') || 'none');
  for (const h of [8, 13, 17.8, 22]) { await js(`window.__fakeHour = ${h}; window.__amb.applySky(true)`); await wait(1200); await shot('amb-' + String(h).replace('.', '_') + 'h.png'); }
  console.log('fire seats:', await js("var A = window.__amb; A.npcs().filter(n => n.atFire).map(n => n.m.nickname).join(',')"));
  console.log('occluded labels:', await js("var A = window.__amb; [...A.labels()].filter(r => r.occ).map(r => r.el.textContent.slice(0, 14)).join(' | ')"));
  // 불: todo 끝내기 → 장작
  const f0 = await js('window.__amb.fireSize.toFixed(2)'); await js("window.__amb.addFireLog(3)"); await wait(4000); console.log('fire size', f0, '->', await js('window.__amb.fireSize.toFixed(2)'));
  // 썰매 · 손님 · 눈 천사/꼬마 눈사람 · 불꽃놀이
  await js('var A = window.__amb; A.flySleigh(); A.sleigh.t = A.sleigh.dur*.4; A.spawnVisitor(); A.spawnVisitor(); A.craftSomething(); A.craftSomething(); A.fireworks(3)'); await wait(900);
  await js('window.__fakeHour = 22; window.__amb.applySky(true)'); await shot('amb-events.png');
  console.log('sleigh visible:', await js('window.__amb.sleigh.g.visible'), '/ visitors:', await js('window.__amb.visitors.map(v => v.kind).join()'), '/ minis+angels:', await js('window.__amb.minis.length + window.__amb.angels.length'));
  // 집중 모드
  await js("document.getElementById('focusChip').click()"); await wait(1300); console.log('focus chip:', await js("document.getElementById('focusChip').textContent"), '/ snowMul:', await js('window.__amb.snowMul.toFixed(2)'));
  await js('window.__amb.AMB.focus.end = Date.now() - 1'); await wait(1500); console.log('after focus:', await js("document.getElementById('focusChip').textContent"));
  await js("window.__amb.AMB.focus = null; window.__amb.focusSave(); window.__amb.renderFocus()");
  // 퇴근 7시
  await js(`localStorage.removeItem('${STORE}:workDay'); window.__fakeWeekday = true; window.__fakeHour = 19.1; window.__amb.applySky(true); window.__amb.workRhythm()`); await wait(4000);
  console.log('work bubble:', await js('window.__amb.workBubble.el.textContent'));
  await shot('amb-19h.png');
  console.log('gift shapes:', await js("[...window.__amb.giftBoxes().values()].map(b => b.g.children.length).join(',')"));
  // 가까이서 선물 모양 보기
  await js("var A = window.__amb; A.controls.autoRotate = false; A.camera.position.set(-1, 3.2, 17); A.controls.target.set(-1, .6, 11); A.controls.update()"); await wait(800); await shot('amb-gifts.png');
  console.log('errors:', errs.slice(0, 6).join(' || ') || 'none'); app.quit(); });
