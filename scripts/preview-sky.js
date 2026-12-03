// 오로라·별똥별 미리보기 (임시 데이터, 화면 없이): node_modules\electron\dist\electron.exe scripts\preview-sky.js
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-sky-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, backgroundColor: '#0b1230', webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800); win.webContents.setFrameRate(30);
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', '[]'); for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone']) s.setItem('${STORE}' + k, '1'); })()`);
  await win.loadFile(idx); await wait(2600);
  for (let i = 0; i < 6; i++) { fs.writeFileSync(path.join(OUT, 'sky-' + i + '.png'), (await win.webContents.capturePage()).toPNG()); await wait(180); }
  console.log('saved'); app.quit();
});
