// 로그인·동기화 점검용 공통 틀 (실제 서버에는 아무것도 안 보내요: scripts/fake-supa.js)
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'todo-snow-acct-')));
const STORE = 'xmas-forest-todos-v1', ROOT = path.join(__dirname, '..');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FLAGS = [':seeded', ':cleared-1', ':reset-game-2', ':onboarded', ':jiraHinted', ':joinHinted', ':throwTipDone', ':walkHint', ':shareNotice'];
let failed = 0;
const check = (name, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond || extra === undefined ? '' : ' · ' + JSON.stringify(extra))); if (!cond) failed++; };
function run(scenarios){
  app.whenReady().then(async () => {
    const win = new BrowserWindow({ width:1280, height:800, show:false, webPreferences:{ preload:path.join(__dirname, 'test-preload.js'), contextIsolation:true, sandbox:false, offscreen:true } });
    const js = c => win.webContents.executeJavaScript(c);
    win.webContents.on('console-message', (_e, l, m) => { if (l >= 3 && !/jira:|app:|updater:|widget:/.test(m)) console.log('  [console] ' + m); });
    const idx = path.join(ROOT, 'index.html'), q = {};
    // 저장소를 비우고 ls(키 → 값, STORE 뒤 이름)·db 로 채운 뒤 다시 열어요
    async function fresh({ ls = {}, db = {}, flags = true, query } = {}){
      await win.loadFile(idx, query ? { query } : undefined);
      await js(`(() => { localStorage.clear(); const S = '${STORE}';
        localStorage.setItem('__fakedb', JSON.stringify(Object.assign({ users:{}, accounts:{}, data:{}, calls:[] }, ${JSON.stringify(db)})));
        ${flags ? `for (const k of ${JSON.stringify(FLAGS)}) localStorage.setItem(S + k, '1'); localStorage.setItem(S + ':seenVersion', '9.9.9');` : ''}
        for (const [k, v] of Object.entries(${JSON.stringify(ls)})) localStorage.setItem(S + k, typeof v === 'string' ? v : JSON.stringify(v)); })()`);
      await win.loadFile(idx, query ? { query } : undefined); await wait(2500);
    }
    const shot = name => win.webContents.capturePage().then(img => fs.writeFileSync(path.join(__dirname, 'preview', name), img.toPNG()));
    try { for (const [name, fn] of Object.entries(scenarios)) { console.log('— ' + name); await fn({ win, js, fresh, wait, check, shot, STORE }); } }
    catch (e) { console.log('FAIL 예외 · ' + (e && e.stack || e)); failed++; }
    console.log(failed ? `\n${failed}개 실패` : '\n모두 통과'); app.exit(failed ? 1 : 0);
  });
}
module.exports = { run, STORE };
