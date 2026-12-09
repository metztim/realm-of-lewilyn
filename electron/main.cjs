const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const dir = () => { const d = path.join(app.getPath('userData'), 'chronicles'); fs.mkdirSync(d, { recursive: true }); return d; };
// Chronicles kept under the game's first name are copied over once.
try {
  const old = path.join(app.getPath('appData'), 'Sealed Orders', 'chronicles');
  if (fs.existsSync(old)) for (const f of fs.readdirSync(old)) if (f.endsWith('.json') && !fs.existsSync(path.join(dir(), f))) fs.copyFileSync(path.join(old, f), path.join(dir(), f));
} catch {}
const safe = name => String(name).replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 60) || 'chronicle';
const file = name => path.join(dir(), safe(name) + '.json');

ipcMain.handle('desk:list', () => fs.readdirSync(dir()).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)));
ipcMain.handle('desk:read', (_e, name) => { try { return fs.readFileSync(file(name), 'utf8'); } catch { return null; } });
ipcMain.handle('desk:write', (_e, name, data) => { const tmp = file(name) + '.tmp'; fs.writeFileSync(tmp, data); fs.renameSync(tmp, file(name)); return true; });
ipcMain.handle('desk:remove', (_e, name) => { try { fs.unlinkSync(file(name)); } catch {} return true; });

function createWindow() {
  const win = new BrowserWindow({
    width: 1480, height: 940, minWidth: 1120, minHeight: 700, title: 'The Realm of Lewilyn', backgroundColor: '#efe8d9',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  if (process.env.REALM_DEV) win.loadURL('http://localhost:5183'); else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  if (process.env.REALM_SMOKE) smoke(win);
}

// Self-test for the shell: REALM_SMOKE=1 loads the page, round-trips a save file through the bridge, prints the result, and quits.
// With REALM_SMOKE_SERVER set to a game server's address it also asks that server for its name from inside the page.
function smoke(win) {
  win.webContents.on('did-fail-load', (_e, code, desc) => { console.log('SMOKE FAIL load', code, desc); app.exit(1); });
  win.webContents.on('did-finish-load', async () => {
    try {
      const r = await win.webContents.executeJavaScript(`(async () => {
        await new Promise(r => setTimeout(r, 800));
        await window.desk.write('smoke test', JSON.stringify({ ok: 1 }));
        const listed = (await window.desk.list()).includes('smoke test');
        const read = await window.desk.read('smoke test');
        await window.desk.remove('smoke test');
        const gone = !(await window.desk.list()).includes('smoke test');
        let server = null;
        const addr = ${JSON.stringify(process.env.REALM_SMOKE_SERVER || '')};
        if (addr) { try { server = (await (await fetch(addr + '/api')).json()).name; } catch (e) { server = 'unreachable: ' + e.message; } }
        return { title: document.title, heading: document.querySelector('h1')?.textContent, listed, read, gone, node: typeof require, server };
      })()`);
      console.log('SMOKE', JSON.stringify(r));
      app.exit(r.heading === 'The Realm of Lewilyn' && r.listed && r.gone && r.node === 'undefined' ? 0 : 1);
    } catch (e) { console.log('SMOKE FAIL', String(e)); app.exit(1); }
  });
}
app.whenReady().then(() => { createWindow(); app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
