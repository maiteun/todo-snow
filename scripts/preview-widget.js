// 플로팅 창 모양 미리보기: node_modules\electron\dist\electron.exe scripts\preview-widget.js
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-widget-')));
const OUT = path.join(__dirname, 'preview'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const mk = (text, subs = []) => ({ id: Math.random().toString(36).slice(2), text, done: false, subs: subs.map(([t, d]) => ({ id: Math.random().toString(36).slice(2), text: t, done: d })) });
const todos = [mk('신규 기능 기획안 정리하기', [['레퍼런스 3개 찾기', true], ['디자인팀께 시안 요청', true], ['개발팀 일정 확인', false], ['공유 문서 만들기', false]]),
  mk('분기 회고 자료 준비', [['지표 모으기', true], ['슬라이드 정리', false]]), mk('고객 문의 답변 보내기'), mk('팀 주간 회의 안건 올리기'), mk('배포 체크리스트 확인')];
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 300, height: 400, show: false, useContentSize: true, transparent: false, backgroundColor: '#2a3a6e', webPreferences: { offscreen: true, contextIsolation: true } });
  const js = c => win.webContents.executeJavaScript(c);
  win.setContentSize(300, 400); win.webContents.setFrameRate(30);
  await win.loadFile(path.join(__dirname, '..', 'widget.html'));
  await js(`localStorage.setItem('xmas-forest-todos-v1', ${JSON.stringify(JSON.stringify(todos))}); document.body.style.background = 'linear-gradient(160deg,#5b7fd6,#c58fb0)'; null`);
  await win.loadFile(path.join(__dirname, '..', 'widget.html'));
  await js(`document.body.style.background = 'linear-gradient(160deg,#5b7fd6,#c58fb0)'; null`); await wait(1500);
  fs.writeFileSync(path.join(OUT, 'widget.png'), (await win.webContents.capturePage()).toPNG()); console.log('saved widget'); await js("document.getElementById('panel').classList.add('min'); document.getElementById('bMin').textContent='＋'; null"); win.setContentSize(300, 52); await wait(800); fs.writeFileSync(path.join(OUT, 'widget-min.png'), (await win.webContents.capturePage()).toPNG()); console.log('saved widget-min');
  app.quit();
});
