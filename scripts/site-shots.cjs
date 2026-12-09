// Retakes the pictures on the game's site (site/img) from the built game.
// Run from the repo root, after `npm run build`:
//   ./node_modules/.bin/electron scripts/site-shots.cjs [months] [seed]
// It has scripts/site-world.ts play a living world for House Corvane (24 months unless told otherwise, a regent keeping
// the house), opens that chronicle in the built game in a hidden window with its own empty storage, and saves the desk,
// the papers, and the map. The names in the pictures come from that world, so read the pictures before trusting the
// site's alt texts.
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..'), TURNS = Math.max(1, parseInt(process.argv[2], 10) || 24), SEED = parseInt(process.argv[3], 10) || 412;
const OUT = process.env.SHOTS_OUT || path.join(ROOT, 'site', 'img'); // SHOTS_OUT: another folder, for a trial run
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lewilyn-shots-')));
setTimeout(() => { console.log('site-shots.cjs gave up after 8 minutes'); app.exit(1); }, 480000);

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, useContentSize: true, webPreferences: { offscreen: true } });
  win.webContents.on('console-message', (e, level, message) => { if (level >= 2) console.log('  page error: ' + String(message).slice(0, 300)); });
  await win.loadFile(path.join(ROOT, 'dist', 'index.html'));
  const js = code => win.webContents.executeJavaScript(`(async () => { ${HELP} ${code} })()`);
  const HELP = `
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const button = t => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === t || b.textContent.trim().startsWith(t));
    const click = async (t, wait = 300) => { const b = button(t); if (!b) throw new Error('no button: ' + t); b.click(); await sleep(wait); };
    const until = async (t, ms = 60000) => { for (let i = 0; i < ms / 100; i++) { if (button(t)) return; await sleep(100); } throw new Error('never came: ' + t); };`;
  const shot = async (name, selector) => {
    await sleep(700);
    let rect;
    if (selector) rect = await js(`const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };`);
    const img = await win.webContents.capturePage(rect);
    fs.writeFileSync(path.join(OUT, name), name.endsWith('.jpg') ? img.toJPEG(88) : img.toPNG());
    const s = img.getSize(); console.log(`  ${name}  ${s.width} x ${s.height}`);
  };
  try {
    const world = execFileSync(path.join(ROOT, 'node_modules', '.bin', 'tsx'), ['scripts/site-world.ts', String(TURNS), String(SEED)], { cwd: ROOT, maxBuffer: 256 * 1024 * 1024, encoding: 'utf8' });
    console.log(`  the world: ${TURNS} months, ${Math.round(world.length / 1024)} KB`);
    await js(`localStorage.setItem('lewilyn:The world of Corvane', ${JSON.stringify(world)}); location.reload();`).catch(() => {});
    await sleep(1500);
    await js(`await document.fonts.ready; await until('Open'); await click('Open', 3000);`);
    await js(`await click('Home', 1500);`);
    await shot('desk.jpg');
    await shot('report.png', '.panel');
    await js(`await click('Holdings', 500);`); await shot('holdings.png', '.panel');
    await js(`await click('World', 500);`); await shot('world.png', '.panel');
    await js(`await click('Heralds', 500);`); await shot('heralds.png', '.panel');
    await js(`await click('Report', 300); for (let i = 0; i < 3; i++) await click('−', 100);`); await shot('map.jpg', '.map');
    await js(`await click('Home', 300); await click('Play the month', 2600);`); await shot('play.jpg', '.map');
    app.exit(0);
  } catch (e) { console.log('FAILED: ' + String(e && e.message || e)); app.exit(1); }
});
