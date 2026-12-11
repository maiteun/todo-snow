// 웹 화면(index.html)과 데스크톱 기능을 잇는 다리
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  version: () => ipcRenderer.invoke('app:version'),
  onJiraDaily: (handler) => ipcRenderer.on('jira-daily', async () => { let r; try { r = await handler(); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; } ipcRenderer.send('jira-daily-result', r); }),
  confluence: { page: (url) => ipcRenderer.invoke('confluence:page', url), login: (origin) => ipcRenderer.invoke('confluence:login', origin) },
  appInfo: () => ipcRenderer.invoke('app:info'),
  notes: () => ipcRenderer.invoke('app:notes'),
  notify: (title, body, act, force) => ipcRenderer.send('app:notify', { title, body, act, force }),
  onNotifyClick: (h) => ipcRenderer.on('notify-click', (_e, act) => h(act)),
  attention: () => ipcRenderer.send('app:attention'),
  updater: { moveApp: () => ipcRenderer.invoke('updater:moveApp'), check: () => ipcRenderer.invoke('updater:check'), state: () => ipcRenderer.invoke('updater:state'), install: () => ipcRenderer.invoke('updater:install'), onState: (h) => ipcRenderer.on('updater', (_e, s) => h(s)) },
  // 플로팅 todo 창
  widget: { set: (on) => ipcRenderer.invoke('widget:set', on), status: () => ipcRenderer.invoke('widget:status') },
  onWidgetDone: (h) => ipcRenderer.on('widget-done', (_e, id) => h(id)),
  onWidgetReorder: (h) => ipcRenderer.on('widget-reorder', (_e, ids) => h(ids)),
  onWidgetAdd: (h) => ipcRenderer.on('widget-add', (_e, text) => h(text)),
  onWidgetOpen: (h) => ipcRenderer.on('widget-open', (_e, id) => h(id)),
  hotkey: process.platform === 'darwin' ? '⌘+Option+T' : 'Ctrl+Alt+T',
  // 단축키로 클립보드 내용이 들어오면 화면 쪽에서 todo로 담고, 결과를 돌려줘요
  onQuickAdd: (handler) => {
    ipcRenderer.on('quick-add', (_e, text) => {
      let result;
      try { result = handler(text); } catch (err) { result = { added: [], reason: String(err && err.message || err) }; }
      ipcRenderer.send('quick-add-result', result);
    });
  },
  // Jira: 앱 안 웹 로그인 (토큰 저장 없음)
  jira: {
    status: () => ipcRenderer.invoke('jira:status'),
    login: (site) => ipcRenderer.invoke('jira:login', site),
    logout: () => ipcRenderer.invoke('jira:logout'),
    mine: () => ipcRenderer.invoke('jira:mine'),
  },
});
