// 이 PC에서 "Claude가 켠 앱"이 쓰던 데이터를 백업 파일로 뽑아요 (앱의 💾 가져오기로 넣을 수 있는 형식)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs');
app.setPath('userData', path.join(app.getPath('appData'), '크리스마스 할 일 숲'));
const STORE = 'xmas-forest-todos-v1';
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true } });
  await win.loadFile(path.join(__dirname, 'blank.html'));
  const data = await win.webContents.executeJavaScript(`(() => { const d = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('${STORE}')) d[k] = localStorage.getItem(k); } return d; })()`);
  const todos = JSON.parse(data[STORE] || '[]'), g = JSON.parse(data[STORE + ':game2'] || '{}'), fsList = JSON.parse(data[STORE + ':forests'] || '{"list":[]}');
  const out = path.join(__dirname, '..', 'todo-snow-backup-claude-session.json');
  fs.writeFileSync(out, JSON.stringify({ app: 'christmas-todo-forest', version: 1, exportedAt: new Date().toISOString(), data }));
  console.log('keys', Object.keys(data).length, '| todos', todos.length, '(done ' + todos.filter(t => t.done).length + ') | level done', g.done, 'dust', g.dust, 'balls', g.balls, '| forests', fsList.list.map(f => f.name).join(', '), '| has login', !!data[STORE + ':sb']);
  console.log('saved', out); app.quit();
});
