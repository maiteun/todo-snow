// 새 버전 업데이트 화면 미리보기: node_modules\electron\dist\electron.exe scripts\preview-gate.js
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-gate-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, backgroundColor: '#0b1230', webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800); win.webContents.setFrameRate(30);
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', '[]'); for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted']) s.setItem('${STORE}' + k, '1'); })()`);
  await win.loadFile(idx); await wait(6500);
  await js(`document.getElementById('ugTxt').textContent = '새 버전 0.1.11 이 나왔어요. 모두가 같은 버전이어야 같은 트리와 채팅이 맞게 보여서, 업데이트한 뒤에 쓸 수 있어요.'; const g = document.getElementById('ugGo'); g.textContent = '지금 업데이트 (자동으로 다시 켜져요)'; document.getElementById('updateGate').classList.add('open');`);
  await wait(700);
  fs.writeFileSync(path.join(OUT, 'gate.png'), (await win.webContents.capturePage()).toPNG()); console.log('saved gate');
  app.quit();
});
