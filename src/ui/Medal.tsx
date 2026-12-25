import { useEffect, useState } from 'preact/hooks';
import { isWinter, soldiers, type Force, type Game } from '../engine';
import { glassOf } from './art';
import { figureFor } from './overland';
import { CUTS, blank, picture } from './pictures';
import { BIG, LIKE, figure, muster } from './troops';

// What a house owns, as small painted roundels for the roster: a holding is its own hall on its own land, and a host is
// one of its soldiers under the standard. Each is struck once and kept as a picture for as long as the game is open.

const struck = new Map<string, string>(), PX = 128;
const groundFor = (g: Game, f: Force, low: boolean) => { const t = g.map[f.y * g.w + f.x]?.t ?? 'plains', s = isWinter(g) ? 'winter' : 'summer'; return low ? [`war-${t === 'hills' ? 'plains' : t === 'deep' ? 'forest' : t}-${s}`, `war-plains-${s}`] : [`${t}-${s}`, `plains-${s}`]; };
const firstOf = async (names: string[]) => { for (const n of names) { const im = await picture(n); if (im) return im; } return null; };

async function strike(g: Game, f: Force, cloth: string): Promise<string> {
  const cv = blank(PX, PX), c = cv.getContext('2d')!, home = f.type === 'location', land = await firstOf(groundFor(g, f, !home)); c.imageSmoothingQuality = 'high';
  if (land) { const side = Math.min(land.width, land.height) * (home ? 0.42 : 0.5); c.drawImage(land, (land.width - side) / 2, home ? (land.height - side) * 0.5 : land.height * 0.08, side, side, 0, 0, PX, PX); }
  if (home) {
    const season = isWinter(g) ? 'winter' : 'summer', big = f.loc!.kind === 'castle' || f.loc!.kind === 'city', cuts = CUTS[season] || {}, [sheet, banner] = await Promise.all([picture(season), picture(`${season}-banner`)]);
    const put = (n: string, x: number, y: number, wide: number, dyed = false) => {
      const q = cuts[n]; if (!q || !sheet) return; const s = wide / q[2], at = [x - q[4] * s, y - q[5] * s, q[2] * s, q[3] * s] as const; c.drawImage(sheet, q[0], q[1], q[2], q[3], ...at);
      if (!dyed || !banner) return; const t = blank(q[2], q[3]), k = t.getContext('2d')!; k.drawImage(banner, q[0], q[1], q[2], q[3], 0, 0, q[2], q[3]); k.globalCompositeOperation = 'source-in'; k.fillStyle = cloth; k.fillRect(0, 0, q[2], q[3]); c.globalCompositeOperation = 'multiply'; c.drawImage(t, ...at); c.globalCompositeOperation = 'source-over';
    };
    put('tree-oak', 24, 62, 30); put('h11', 104, 66, 46); if (big) { put('keep', 46, 101, 142, true); put('h20', 24, 116, 44); put('h42', 106, 118, 48); } else { put('h40', 20, 74, 44); put('hall', 48, 100, 116, true); put('h30', 104, 116, 44); put('tree-elm', 14, 112, 28); }
  } else {
    await muster(); const kind = figureFor(g, f), [n, big] = LIKE[kind] || [kind, 1];
    const put = (name: string, x: number, y: number, tall: number) => { const im = figure(name, cloth, false), q = CUTS.host?.[name]; if (!im || !q) return; const s = tall / 100 / (q[6] ?? 1); c.drawImage(im, x - q[4] * s, y - q[5] * s, q[2] * s, q[3] * s); };
    put('standard', 38, 106, 92); if (soldiers(f) > 40 && !BIG.test(kind)) put(`${n}-f`, 98, 102, 78); put(`${n}-f`, 68, 116, 92 * Math.min(1.2, big));
  }
  // the light falls from above, and the edge lies in shadow
  const v = c.createRadialGradient(PX * 0.42, PX * 0.34, PX * 0.2, PX / 2, PX / 2, PX * 0.56); v.addColorStop(0, 'rgba(255,238,200,.16)'); v.addColorStop(0.6, 'rgba(40,20,6,0)'); v.addColorStop(1, 'rgba(30,14,4,.72)'); c.fillStyle = v; c.fillRect(0, 0, PX, PX);
  return cv.toDataURL('image/webp', 0.9);
}

/** A holding or a host in a round frame. */
export function Medal(p: { g: Game; f: Force; size?: number }) {
  const { g, f } = p, cloth = f.loc?.seat ? '#f0b429' : glassOf(g.pos[f.pos]?.faction ?? 0), key = [f.type, f.loc?.kind || figureFor(g, f), soldiers(f) > 40, g.map[f.y * g.w + f.x]?.t, isWinter(g), cloth].join('|'), [url, setUrl] = useState(struck.get(key) || '');
  useEffect(() => { const had = struck.get(key); if (had) { setUrl(had); return; } let on = true; void strike(g, f, cloth).then(u => { struck.set(key, u); if (on) setUrl(u); }); return () => { on = false; }; }, [key]);
  return <span class="medal" style={`${p.size ? `width:${p.size}px;height:${p.size}px;` : ''}${url ? `--pic:url(${url})` : ''}`} />;
}
