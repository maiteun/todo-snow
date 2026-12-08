// 루돌프·산타·선물 점검 (서버 응답은 가짜, 실제 서버에는 아무것도 안 보내요)
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-gift-')));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1', ROOT = path.join(__dirname, '..'), FID = '00000000-0000-0000-0000-000000000001';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const FAKE = `(() => { const of = window.fetch; window.__calls = []; window.__gifts = [{ id:'g1', from_user:'pal', from_name:'지은', to_user:'me', to_name:'나', message:'메리 크리스마스! 올해도 고생 많았어요 🎄', image_path:'pal/abc.jpg', pos:{ x:4, z:10 }, color:'#2f8f5b', created_at:new Date().toISOString(), opened_at:null }];
  window.fetch = async (u, o) => { u = String(u); if (!/supabase/.test(u)) return of(u, o);
    const J = (b, st = 200) => new Response(JSON.stringify(b), { status:st, headers:{ 'content-type':'application/json' } }), m = (o && o.method) || 'GET', body = o && typeof o.body === 'string' ? JSON.parse(o.body) : {};
    const rpc = (u.match(/rpc\\/(\\w+)/) || [])[1]; window.__calls.push((rpc || u.replace(/.*supabase.co/, '')) + ' ' + (rpc ? (o.body || '') : ''));
    if (/storage\\/v1\\/object\\/authenticated/.test(u)) return new Response(Uint8Array.from(atob('${PNG}'), c => c.charCodeAt(0)), { status:200, headers:{ 'content-type':'image/png' } });
    if (/storage\\/v1\\/object\\/gifts/.test(u)) return J({ Key:'ok' });
    if (/rest\\/v1\\/members\\?forest_id/.test(u) && m === 'GET') return J([{ user_id:'me', nickname:'나', color:'#ff8fa3', level:1, done_count:0, coverage:0, balls:0, tree:{}, todos:[], joined_at:'2026-01-01', updated_at:new Date().toISOString() }]);
    if (rpc === 'my_gifts') return J(window.__gifts);
    if (rpc === 'country_people') return J([{ user_id:'pal', nickname:'지은', color:'#4f9dff' }, { user_id:'pal2', nickname:'준영', color:'#ffb84f' }]);
    if (rpc === 'send_gift') { window.__gifts.push({ id:'g2', from_user:'me', from_name:'나', to_user:body.p_to, to_name:'준영', message:body.p_message, image_path:body.p_image, pos:body.p_pos, color:body.p_color, created_at:new Date().toISOString(), opened_at:null }); return J('g2'); }
    if (rpc === 'open_gift') { window.__gifts[0].opened_at = new Date().toISOString(); return J(window.__gifts[0].opened_at); }
    if (rpc === 'am_admin') return J(false);
    return J([]); }; })()`;
app.whenReady().then(async () => { ipcMain.handle('app:version', () => '0.1.29');
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); const errs = []; win.webContents.setFrameRate(30);
  win.webContents.on('console-message', (_e, l, m) => { if (l >= 2 && !/jira:status|app:info|deprecat/i.test(m)) errs.push(m); });
  win.webContents.on('dom-ready', () => js(FAKE).catch(e => console.log('fake fail', e)));
  const idx = path.join(ROOT, 'index.html'); await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', '[]');
    s.setItem('${STORE}:forests', JSON.stringify({ v:2, active:'${FID}', list:[{ forestId:'${FID}', code:'SNOW-RTT00', name:'RTT', nick:'나', color:'#ff8fa3', share:true, lastEvt:0 }] }));
    s.setItem('${STORE}:sb', JSON.stringify({ a:'x', r:'y', exp:Date.now()/1000 + 99999, uid:'me' }));
    for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1'); s.setItem('${STORE}:seenVersion', '9.9.9'); })()`);
  await win.loadFile(idx); await wait(11000);
  const shot = async n => fs.writeFileSync(path.join(__dirname, 'preview', n), (await win.webContents.capturePage()).toPNG());
  console.log('early errors:', errs.slice(0, 5).join(' || ') || 'none'); console.log('sync:', await js('window.__calls.filter(c => /my_gifts/.test(c)).length'));
  console.log('labels before dbg:', await js("[...document.querySelectorAll('.tag.giftlbl')].map(e => e.textContent).join(' | ')"), '/ calls:', await js("window.__calls.map(c => c.slice(0,30)).join(' ; ')"));
  console.log('santa label:', await js(`[...document.querySelectorAll('.tag.santab')].map(e => e.textContent + ' ' + e.style.display).join()`));
  console.log('gift labels:', await js(`[...document.querySelectorAll('.tag.giftlbl')].map(e => e.textContent).join(' | ')`));
  console.log('toast:', await js(`[...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')`));
  await shot('gift-world.png');
  // 산타 게임: 시작 → 점수를 목표로 만들어 이기기
  await js(`document.querySelector('.tag.santab').click()`); await wait(400);
  console.log('santa modal:', await js(`document.getElementById('santaModal').classList.contains('open') + ' / ' + document.getElementById('sgSt').textContent`));
  await js(`document.getElementById('sgGo').click()`); await wait(1500); await shot('gift-game.png');
  await js(`document.getElementById('sgCv').dispatchEvent(new PointerEvent('pointermove', { clientX:0, clientY:0 }))`);
  await wait(40000);
  console.log('mid errors:', errs.slice(0, 5).join(' || ') || 'none');
  console.log('game end:', await js(`document.getElementById('sgSt').textContent + ' / gifts=' + document.getElementById('rGift').textContent`));
  await js(`(() => { const st = JSON.parse(localStorage.getItem('${STORE}:game2') || '{}'); return 1; })()`);
  // 이긴 걸로 치고 선물 1개 넣어서 보내기
  await js(`document.getElementById('santaModal').classList.remove('open'); document.getElementById('rGift').click()`); await wait(800);
  const sendBtn = await js(`[...document.querySelectorAll('#giftBody .btn')].map(b => b.textContent + (b.disabled ? '(off)' : '')).join(' | ')`); console.log('gift home buttons:', sendBtn);
  console.log('received list:', await js(`[...document.querySelectorAll('#giftBody .grow')].map(r => r.textContent).join(' | ')`));
  // 받은 선물 뜯기
  await js(`[...document.querySelectorAll('#giftBody .grow .btn')][0].click()`); await wait(500);
  await js(`document.querySelector('#goBody .btn.cta').click()`); await wait(2000);
  console.log('opened:', await js(`document.querySelector('#goBody .gomsg')?.textContent + ' / img=' + !!document.querySelector('#goBody img.goimg')?.src`));
  await shot('gift-open.png');
  await js("(() => { const k = '" + STORE + ":game2', g = JSON.parse(localStorage.getItem(k)); console.log('keep', (g.keepGifts || []).length); const cs = ['#d8433f','#2f8f5b','#3f6fd8','#c79a2c','#9b4fd1','#e0607e']; for (let i = 0; i < 9; i++) g.keepGifts.push({ id:'k' + i, from:'동료' + i, color:cs[i % 6], at:Date.now() - i*1000, msg:'메리 크리스마스 ' + i, img:null }); localStorage.setItem(k, JSON.stringify(g)); })()");
  console.log('keep after open:', await js("JSON.parse(localStorage.getItem('" + STORE + ":game2')).keepGifts.length"));
  await win.loadFile(idx); await wait(7000); await js("document.querySelectorAll('.modal.open').forEach(m => m.classList.remove('open'))"); await wait(1500); await shot('gift-keep.png');
  // 선물 보내기: 상자 1개 넣고 다시 켜기
  await js("(() => { const k = '" + STORE + ":game2', g = JSON.parse(localStorage.getItem(k)); g.gifts = 1; localStorage.setItem(k, JSON.stringify(g)); })()"); await win.loadFile(idx); await wait(9000);
  await js("document.getElementById('rGift').click()"); await wait(500); await js("[...document.querySelectorAll('#giftBody .btn')].find(b => b.textContent.includes('보내기')).click()"); await wait(1200);
  console.log('people:', await js("[...document.querySelectorAll('#giftBody select option')].map(o => o.text).join(' | ')"));
  await js("(() => { const s = document.querySelector('#giftBody select'); s.value = 'pal2'; document.querySelector('#giftBody textarea').value = '준영님 메리 크리스마스!'; [...document.querySelectorAll('#giftBody .btn')].find(b => b.textContent.includes('놓을 곳')).click(); })()"); await wait(500);
  console.log('placing:', await js("document.body.classList.contains('giftplacing')"));
  win.webContents.sendInputEvent({ type:'mouseDown', x:330, y:560, button:'left', clickCount:1 }); win.webContents.sendInputEvent({ type:'mouseUp', x:330, y:560, button:'left', clickCount:1 }); await wait(2500);
  console.log('after send gifts:', await js("document.getElementById('rGift').textContent"), '/ labels:', await js("[...document.querySelectorAll('.tag.giftlbl')].map(e => e.textContent).join(' | ')"));
  await shot('gift-sent.png');
  console.log('calls:', await js(`window.__calls.filter(c => /gift|storage|country_people/.test(c)).map(c => c.slice(0, 90)).join(' || ')`));
  console.log('errors:', errs.slice(0, 5).join(' || ') || 'none'); app.quit();
});
