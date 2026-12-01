// 눈사람 꾸미기 미리보기: node_modules\electron\dist\electron.exe scripts\preview-wear.js
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-wear-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
const looks = [['santa', { hat: 'santahat', outfit: 'redcoat', lights: 'warmlights' }], ['crown', { hat: 'crown', outfit: 'greensweater', lights: 'rainbowlights' }],
  ['antlers', { hat: 'antlers', outfit: 'goldcape', lights: 'icelights' }], ['puffer', { hat: 'partyhat', outfit: 'bluepuffer', lights: null }], ['tophat', { hat: 'tophat', outfit: null, lights: 'warmlights' }]];
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, backgroundColor: '#0b1230', webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800); win.webContents.setFrameRate(30);
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx);
  for (const [name, look] of looks) {
    const G = { flakes: 0, balls: 0, dust: 5, done: 20, paints: ['white'], paint: 'white', decor: [], inv: {}, placed: [], splats: [], ballSrc: [], flakeSrc: [], wear: Object.values(look).filter(Boolean), look };
    await js(`(() => { const s = localStorage; s.setItem('${STORE}', '[]'); s.setItem('${STORE}:game2', ${JSON.stringify(JSON.stringify(G))}); for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted']) s.setItem('${STORE}' + k, '1'); })()`);
    await win.loadFile(idx); await wait(7000);
    const img = await win.webContents.capturePage({ x: 770, y: 520, width: 230, height: 230 });
    fs.writeFileSync(path.join(OUT, 'wear-' + name + '.png'), img.resize({ width: 690, quality: 'best' }).toPNG()); console.log('saved', name);
  }
  app.quit();
});
