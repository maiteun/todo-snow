// 플로팅 할 일 창(widget.html)과 메인 앱을 잇는 다리
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('widgetApi', {
  done: (id) => ipcRenderer.send('widget:done', id),   // 체크하면 메인 창이 진짜로 "끝냈어요" 처리 (눈송이 보상 포함)
  open: (id) => ipcRenderer.send('widget:open', id),   // 제목을 누르면 메인 창에서 그 카드를 열어요
  hide: () => ipcRenderer.send('widget:hide'),
  collapse: (on) => ipcRenderer.send('widget:collapse', on),  // − 버튼: 제목 줄만 남기고 접어요
  onCollapsed: (h) => ipcRenderer.on('widget-collapsed', (_e, on) => h(on)),
  reorder: (ids) => ipcRenderer.send('widget:reorder', ids),  // 끌어서 바꾼 순서를 메인 앱에 알려요
  add: (text) => ipcRenderer.send('widget:add', text),     // 아래 ＋ 칸에 적으면 메인 앱이 할 일로 담아요
});
