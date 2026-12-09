// 집중 모드 점검: 시간 설정 · 끝났을 때 화면 알림 · 느린 걸음 · 레벨/눈 덮임 표시 없음 (서버 응답은 가짜)
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-focus-')));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1', ROOT = path.join(__dirname, '..');
setTimeout(() => { console.log('TIMEOUT'); app.quit(); }, 90000);
app.whenReady().then(async () => { ipcMain.handle('app:version', () => '0.1.32');
  let attention = 0, notes = []; ipcMain.on('app:attention', () => attention++); ipcMain.on('app:notify', (_e, o) => notes.push(o.title));
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c).catch(e => { console.log('JS FAIL:', c.slice(0, 60), '→', e.message); return null; }); const errs = []; win.webContents.setFrameRate(30);
  win.webContents.on('console-message', (_e, l, m) => { if (l >= 2 && !/jira:status|app:info|deprecat|Content-Security|supabase|fetch/i.test(m)) errs.push(m); });
  win.webContents.on('dom-ready', () => js("addEventListener('error', e => console.error('STACK', e.error && e.error.stack))"));
  const idx = path.join(ROOT, 'index.html'); await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', JSON.stringify([{ id:'t1', text:'기획서', done:false, createdAt:Date.now(), doneAt:null, subs:[] }]));
    for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint']) s.setItem('${STORE}' + k, '1'); s.setItem('${STORE}:seenVersion', '9.9.9'); })()`);
  await win.loadFile(idx); await wait(7000);
  const shot = async n => { await wait(400); fs.writeFileSync(path.join(__dirname, 'preview', n), (await win.webContents.capturePage()).toPNG()); };
  console.log('level/cover chips gone:', await js("!document.getElementById('lvName') && !document.getElementById('covTxt') && !document.body.innerText.includes('Lv.')"));
  console.log('wall text:', await js("document.getElementById('wallTxt').textContent"));
  // 걸음 속도
  const p0 = await js("var A = window.__amb; A.moveK().toFixed(2)");
  // 설정 창
  await js("document.getElementById('focusChip').click()"); await wait(600);
  console.log('setup chips:', await js("[...document.querySelectorAll('#fmFocus button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' ')"));
  await js("[...document.querySelectorAll('#fmFocus button')].find(b => b.textContent === '45분').click(); [...document.querySelectorAll('#fmBreak button')].find(b => b.textContent === '10분').click()"); await wait(300);
  await shot('focus-setup.png');
  console.log('start btn:', await js("document.querySelector('#fmActs .cta').textContent"));
  await js("document.querySelector('#fmActs .cta').click()"); await wait(1200);
  console.log('chip:', await js("document.getElementById('focusChip').textContent"), '/ moveK', p0, '->', await js("window.__amb.moveK().toFixed(2)"), '/ snowMul', await js('window.__amb.snowMul.toFixed(2)'));
  // 진행 중 창
  await js("document.getElementById('focusChip').click()"); await wait(400);
  console.log('running modal:', await js("document.getElementById('fmLeft').textContent + ' | ' + [...document.querySelectorAll('#fmActs button')].map(b => b.textContent).join('/')"));
  await js("document.getElementById('focusModal').classList.remove('open')");
  // 끝
  await js('window.__amb.AMB.focus.end = Date.now() - 1'); await wait(1800);
  console.log('end popup open:', await js("document.getElementById('focusEndModal').classList.contains('open')"), '|', await js("document.getElementById('feTitle').textContent + ' | ' + [...document.querySelectorAll('#feActs button')].map(b => b.textContent).join('/')"));
  console.log('attention ipc:', attention, '/ notify (skipped when focused is ok):', notes.join(','));
  await shot('focus-end.png');
  await js("document.querySelector('#feActs .cta').click()"); await wait(800);
  console.log('break chip:', await js("document.getElementById('focusChip').textContent"));
  await js('window.__amb.AMB.focus.end = Date.now() - 1'); await wait(1800);
  console.log('break end:', await js("document.getElementById('feTitle').textContent + ' | ' + [...document.querySelectorAll('#feActs button')].map(b => b.textContent).join('/')"));
  await shot('focus-break-end.png');
  console.log('errors:', errs.slice(0, 6).join(' || ') || 'none'); app.quit(); });
