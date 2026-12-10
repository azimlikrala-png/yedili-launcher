const { contextBridge, ipcRenderer } = require('electron');

const on = (ch, cb) => {
  const h = (_e, p) => cb(p);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld('yedili', {
  versions: () => ipcRenderer.invoke('versions:list'),
  state: () => ipcRenderer.invoke('state:get'),
  setState: p => ipcRenderer.invoke('state:set', p),

  msLogin: () => ipcRenderer.invoke('ms:login'),
  msRestore: () => ipcRenderer.invoke('ms:restore'),
  msLogout: () => ipcRenderer.invoke('ms:logout'),

  login: password => ipcRenderer.invoke('yedili:login', { password }),
  register: password => ipcRenderer.invoke('yedili:register', { password }),
  logout: () => ipcRenderer.invoke('yedili:logout'),

  play: opts => ipcRenderer.invoke('game:play', opts),
  openFolder: () => ipcRenderer.invoke('app:openFolder'),

  onProgress: cb => on('game:progress', cb),
  onLog: cb => on('game:log', cb),
  onClosed: cb => on('game:closed', cb)
});
