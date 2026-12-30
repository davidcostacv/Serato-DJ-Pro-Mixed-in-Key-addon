const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('keymix', {
  ready: () => ipcRenderer.send('ready'),
  toggle: () => ipcRenderer.send('toggle'),
  follow: d => ipcRenderer.send('follow', d),
  search: d => ipcRenderer.send('search', d),
  searchDone: (d, p) => ipcRenderer.send('search-done', d, p),
  drag: p => ipcRenderer.send('drag', p),
  send: (p, d) => ipcRenderer.invoke('send', p, d),
  on: (name, fn) => { if (['songs', 'decks', 'tab', 'hint'].includes(name)) ipcRenderer.on(name, (_e, v) => fn(v)); },
});
