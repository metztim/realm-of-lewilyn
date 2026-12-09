// Renders design pages in the repo's Electron, checks them, and saves screenshots.
// Run from the repo root:
//   ./node_modules/.bin/electron design/directions/tools/capture.cjs [--tiles <dir>] <page.html> [...]
// For each page, at 1440 and 375 wide, it reports horizontal overflow and how far each pill, button,
// tab, and badge label sits from the center of its shape, then writes shots/<page>-<width>.png
// beside the page. With --tiles it also writes viewport-high slices of each page into <dir>.
// A page may carry a query: page.html?theme=dark is captured as shots/<page>-night-<width>.png.
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

const args = process.argv.slice(2);
let tiles = null;
const pages = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--tiles') tiles = path.resolve(args[++i]);
  else if (/\.html(\?.*)?$/.test(args[i])) { const [file, search = ''] = args[i].split('?'); pages.push({ file: path.resolve(file), search }); }
}
const WIDTHS = [1440, 375];
const sleep = ms => new Promise(r => setTimeout(r, ms));

const CHECK = `(async () => {
  await document.fonts.ready;
  await new Promise(r => setTimeout(r, 500));
  const out = { width: innerWidth, scrollWidth: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight, labels: 0, off: [], wide: [], fonts: [] };
  for (const el of document.querySelectorAll('[data-cap], .btn > span, .pill > span, .tab > span, .badge > span')) {
    const s = el.getBoundingClientRect(), p = el.parentElement.getBoundingClientRect();
    if (s.width < 1 || s.height < 1) continue;
    out.labels++;
    const d = (s.top + s.height / 2) - (p.top + p.height / 2);
    if (Math.abs(d) > 0.5) out.off.push({ label: el.textContent.trim().slice(0, 30), d: +d.toFixed(2) });
  }
  // marker beside text: every .mk row holds trimmed .t labels and shapes, all centered on one line
  for (const row of document.querySelectorAll('.mk')) {
    const kids = [...row.children].filter(k => k.getBoundingClientRect().height > 0);
    if (kids.length < 2) continue;
    const mid = k => { const r = k.getBoundingClientRect(); return r.top + r.height / 2; };
    const ref = mid(kids[0]);
    for (const k of kids.slice(1)) { out.labels++; const d = mid(k) - ref; if (Math.abs(d) > 0.5) out.off.push({ label: 'mk: ' + row.textContent.trim().slice(0, 30), d: +d.toFixed(2) }); }
  }
  if (out.scrollWidth > innerWidth) for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.right > innerWidth + 1 && r.width > 0 && getComputedStyle(el).position !== 'fixed') { out.wide.push((el.className && el.className.baseVal === undefined ? '.' + el.className : el.tagName) + ' ' + Math.round(r.right)); if (out.wide.length > 6) break; }
  }
  const want = new Set();
  for (const el of document.querySelectorAll('h1, h2, h3, p, .btn, .pill, td')) { const cs = getComputedStyle(el); want.add(cs.fontWeight + ' 16px "' + cs.fontFamily.split(',')[0].replace(/["']/g, '').trim() + '"'); }
  for (const f of want) if (!document.fonts.check(f)) out.fonts.push(f + ' (NOT LOADED)');
  if (!out.fonts.length) out.fonts.push('all loaded: ' + [...new Set([...want].map(f => f.split('"')[1]))].join(', '));
  return out;
})()`;

setTimeout(() => { console.log('capture.cjs gave up after 240 seconds'); app.exit(1); }, 240000);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { offscreen: true } });
  await win.loadURL('about:blank'); // the debugger answers only once a page exists
  win.webContents.on('console-message', (e, level, message) => { if (level >= 2) console.log('      page error: ' + String(message).slice(0, 300)); });
  const dbg = win.webContents.debugger;
  dbg.attach('1.3');
  const results = [];
  for (const { file: page, search } of pages) {
    const sfx = /theme=dark/.test(search) ? '-night' : '';
    for (const w of WIDTHS) {
      await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 });
      if (process.env.TRACE) console.log('load', page, w);
      await win.loadFile(page, search ? { search } : undefined);
      if (process.env.TRACE) console.log('loaded');
      const r = await win.webContents.executeJavaScript(CHECK);
      if (process.env.TRACE) console.log('checked', JSON.stringify(r).slice(0, 200));
      const name = path.basename(page, '.html') + sfx;
      const dir = path.join(path.dirname(page), 'shots');
      fs.mkdirSync(dir, { recursive: true });
      const full = await dbg.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: r.height, scale: 1 } });
      fs.writeFileSync(path.join(dir, `${name}-${w}.png`), Buffer.from(full.data, 'base64'));
      // the desk alone, for use as the product shot on the direction's marketing page
      if (w === 1440) {
        const box = await win.webContents.executeJavaScript(`(() => { const d = document.getElementById('desk'); if (!d) return null; const r = d.getBoundingClientRect(); return { x: 0, y: r.top + scrollY, width: r.width, height: r.height }; })()`);
        if (box) { const d = await dbg.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...box, scale: 1 } }); fs.writeFileSync(path.join(dir, `desk${sfx}.png`), Buffer.from(d.data, 'base64')); }
      }
      // any element marked data-shot="name" is also saved on its own, as shots/<name>.png
      if (w === 1440) {
        const marked = await win.webContents.executeJavaScript(`[...document.querySelectorAll('[data-shot]')].map(d => { const r = d.getBoundingClientRect(); return { name: d.dataset.shot, x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; })`);
        for (const m of marked) { const d = await dbg.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: m.x, y: m.y, width: m.width, height: m.height, scale: 1 } }); fs.writeFileSync(path.join(dir, `${m.name}${sfx}.png`), Buffer.from(d.data, 'base64')); }
      }
      if (tiles) {
        fs.mkdirSync(tiles, { recursive: true });
        const tag = path.basename(path.dirname(page)) + '-' + name + '-' + w;
        const step = w < 500 ? 1400 : 1000;
        for (let y = 0, n = 0; y < r.height && n < 12; y += step, n++) {
          const t = await dbg.sendCommand('Page.captureScreenshot', { format: 'jpeg', quality: 82, captureBeyondViewport: true, clip: { x: 0, y, width: w, height: Math.min(step, r.height - y), scale: 1 } });
          fs.writeFileSync(path.join(tiles, `${tag}-${n}.jpg`), Buffer.from(t.data, 'base64'));
        }
      }
      results.push({ page: path.relative(process.cwd(), page) + (search ? '?' + search : ''), w, overflow: r.scrollWidth > r.width ? r.scrollWidth - r.width : 0, wide: r.wide, labels: r.labels, off: r.off, height: r.height, fonts: r.fonts });
      await sleep(50);
    }
  }
  for (const r of results) {
    const bad = r.overflow || r.off.length || r.fonts.some(f => f.includes('NOT'));
    console.log(`${bad ? 'CHECK' : 'ok   '} ${r.page} @${r.w}  height ${r.height}  overflow ${r.overflow}  labels ${r.labels}, off-center ${r.off.length}`);
    if (r.overflow) console.log('      wide: ' + r.wide.join(' | '));
    if (r.off.length) console.log('      off: ' + JSON.stringify(r.off.slice(0, 8)));
    if (r.w === 1440) console.log('      fonts: ' + r.fonts.join(', '));
  }
  app.quit();
});
