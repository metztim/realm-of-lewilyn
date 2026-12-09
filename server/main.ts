import path from 'node:path';
import fs from 'node:fs';
import { createServer } from './server';

// Starts the game server.
//   PORT              the port to listen on (5184)
//   HOST              the address to listen on (127.0.0.1, this computer only; 0.0.0.0 lets others in)
//   REALM_DATA       where chronicles are kept (./data)
//   REALM_DIST       the built game to hand to browsers (./dist, if it is there)
//   REALM_ADMIN_KEY  when set, opening a new chronicle needs this key

const port = +(process.env.PORT || 5184);
const host = process.env.HOST || '127.0.0.1';
const dir = path.resolve(process.env.REALM_DATA || 'data');
const distDir = path.resolve(process.env.REALM_DIST || 'dist');
const dist = fs.existsSync(path.join(distDir, 'index.html')) ? distDir : undefined;

const s = createServer({ dir, dist, adminKey: process.env.REALM_ADMIN_KEY || undefined });
s.listen(port, host).then(p => {
  console.log(`The Realm of Lewilyn game server on http://${host}:${p}`);
  console.log(`  chronicles kept in ${dir} (${s.rooms.size} found)`);
  console.log(dist ? `  the game itself is served from ${dist}: players need only a browser` : '  no built game found (run "npm run build"): desks must bring their own copy');
  if (host === '127.0.0.1' || host === 'localhost') console.log('  listening on this computer only. Set HOST=0.0.0.0 to let other computers in.');
});
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { s.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); });
