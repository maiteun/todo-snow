// 집 꾸미기 미리보기: node_modules\electron\dist\electron.exe scripts\preview-home.js
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-home-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
const ALL = ['wreath', 'gifts', 'mailbox', 'rooflights', 'garland', 'fence', 'minisnowman', 'lantern', 'minitree', 'sled', 'smoke'];
const G = { flakes: 0, balls: 0, dust: 30, done: 20, paints: ['white'], paint: 'white', decor: [], inv: {}, placed: [], splats: [], ballSrc: [], flakeSrc: [], wear: [], look: {}, homeOwned: ALL, home: ALL };
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, backgroundColor: '#0b1230', webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800); win.webContents.setFrameRate(30);
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx);
  await js(`(() => { const s = localStorage; s.setItem('${STORE}', '[]'); s.setItem('${STORE}:game2', ${JSON.stringify(JSON.stringify(G))}); for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone']) s.setItem('${STORE}' + k, '1'); })()`);
  await win.loadFile(idx); await wait(8000);
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(OUT, 'home-full.png'), img.toPNG());
  fs.writeFileSync(path.join(OUT, 'home.png'), img.crop({ x: 800, y: 320, width: 320, height: 240 }).resize({ width: 960, quality: 'best' }).toPNG());
  await js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }))`); await wait(1200);
  await js(`document.getElementById('shopHome').scrollIntoView()`); await wait(500);
  fs.writeFileSync(path.join(OUT, 'home-shop.png'), (await win.webContents.capturePage()).toPNG());
  console.log('saved'); app.quit();
});
