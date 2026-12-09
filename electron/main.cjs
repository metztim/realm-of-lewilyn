const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const dir = () => { const d = path.join(app.getPath('userData'), 'chronicles'); fs.mkdirSync(d, { recursive: true }); return d; };
const safe = name => String(name).replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 60) || 'chronicle';
const file = name => path.join(dir(), safe(name) + '.json');

ipcMain.handle('desk:list', () => fs.readdirSync(dir()).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)));
ipcMain.handle('desk:read', (_e, name) => { try { return fs.readFileSync(file(name), 'utf8'); } catch { return null; } });
ipcMain.handle('desk:write', (_e, name, data) => { const tmp = file(name) + '.tmp'; fs.writeFileSync(tmp, data); fs.renameSync(tmp, file(name)); return true; });
ipcMain.handle('desk:remove', (_e, name) => { try { fs.unlinkSync(file(name)); } catch {} return true; });

function createWindow() {
  const win = new BrowserWindow({
    width: 1480, height: 940, minWidth: 1120, minHeight: 700, title: 'Sealed Orders', backgroundColor: '#efe8d9',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  if (process.env.SEALED_DEV) win.loadURL('http://localhost:5183'); else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}
app.whenReady().then(() => { createWindow(); app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
