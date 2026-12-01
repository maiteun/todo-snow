// 채팅 / 댓글 화면 모양 미리보기 (가짜 글을 화면에 직접 그려서 보여줘요)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-chat-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, backgroundColor: '#0b1230', webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800); win.webContents.setFrameRate(30);
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', '[]'); for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted']) s.setItem('${STORE}' + k, '1'); })()`);
  await win.loadFile(idx); await wait(7000);
  await js(`(() => { const c = document.getElementById('chat'); c.style.display = 'block'; c.classList.add('open'); document.getElementById('chatToggle').textContent = '▴';
    const log = document.getElementById('chatLog'); const rows = [['#3fbf7f','임준영','점심 뭐 먹을까요?','12:03'],['#f27fb2','수진','국밥 어때요 🍲','12:04'],['#d8433f','나','좋아요!','12:05']];
    for (const [c2, n, t, hm] of rows) { const d = document.createElement('div'); d.className = 'cm'; d.innerHTML = '<i style="background:' + c2 + '"></i><b style="color:' + c2 + '">' + n + '</b>' + t + '<small>' + hm + '</small>'; log.appendChild(d); }
    document.getElementById('chatDot').style.display = 'none'; })()`);
  await wait(500);
  fs.writeFileSync(path.join(OUT, 'chat.png'), (await win.webContents.capturePage()).toPNG()); console.log('saved chat');
  await js(`(() => { const t = document.getElementById('threadModal'); document.getElementById('thMsg').textContent = '“test중!”'; document.getElementById('thTitle').textContent = '💬 임준영 님의 한마디';
    const l = document.getElementById('thList'); l.innerHTML = '<div class="thr"><b>수진</b>화이팅!<small>12:10</small></div><div class="thr"><b>나</b>오늘도 힘내요 🔥<small>12:11</small></div>'; t.classList.add('open'); })()`);
  await wait(500);
  fs.writeFileSync(path.join(OUT, 'thread.png'), (await win.webContents.capturePage()).toPNG()); console.log('saved thread');
  app.quit();
});
