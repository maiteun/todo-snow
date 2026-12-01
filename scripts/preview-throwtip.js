// 눈덩이 던지는 법 안내 + 플로팅 창 안내 문구 미리보기
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-tip-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const STORE = 'xmas-forest-todos-v1';
const G = { flakes: 1, balls: 2, dust: 0, done: 7, paints: ['white'], paint: 'white', decor: [], inv: {}, placed: [], splats: [], wear: [], look: {}, ballSrc: [['디자인 시안 리뷰', '배포 체크리스트 확인', 'QA 결과 확인'], ['번역 요청', '릴리스 노트', '고객사 미팅']], flakeSrc: ['로그 분석'] };
const mk = (t, subs = []) => ({ id: Math.random().toString(36).slice(2), text: t, done: false, subs: subs.map(([x, d]) => ({ id: Math.random().toString(36).slice(2), text: x, done: d })) });
const todos = [mk('신규 기능 기획안 정리하기', [['레퍼런스 찾기', true], ['개발팀 일정 확인', false]]), mk('분기 회고 자료 준비'), mk('고객 문의 답변 보내기')];
const seed = `(() => { const s = localStorage; s.setItem('${STORE}', ${JSON.stringify(JSON.stringify(todos))}); s.setItem('${STORE}:game2', ${JSON.stringify(JSON.stringify(G))});
  for (const k of [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted']) s.setItem('${STORE}' + k, '1'); })()`;
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, backgroundColor: '#0b1230', webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, offscreen: true } });
  const js = c => win.webContents.executeJavaScript(c); win.setContentSize(1280, 800); win.webContents.setFrameRate(30);
  const idx = path.join(__dirname, '..', 'index.html');
  await win.loadFile(idx); await js(seed); await win.loadFile(idx); await wait(7500);
  fs.writeFileSync(path.join(OUT, 'throw-nudge.png'), (await win.webContents.capturePage()).toPNG()); console.log('saved nudge');
  await js(`document.getElementById('throwBtn').click()`); await wait(3600);
  fs.writeFileSync(path.join(OUT, 'throw-tip.png'), (await win.webContents.capturePage()).toPNG()); console.log('saved tip');
  const w2 = new BrowserWindow({ width: 300, height: 420, show: false, useContentSize: true, backgroundColor: '#2a3a6e', webPreferences: { offscreen: true, contextIsolation: true } });
  w2.setContentSize(300, 420); w2.webContents.setFrameRate(30);
  await w2.loadFile(path.join(__dirname, '..', 'widget.html')); await wait(800);
  await w2.webContents.executeJavaScript(`document.body.style.background='linear-gradient(160deg,#5b7fd6,#c58fb0)'; null`); await wait(800);
  fs.writeFileSync(path.join(OUT, 'widget-banner.png'), (await w2.webContents.capturePage()).toPNG()); console.log('saved widget-banner');
  app.quit();
});
