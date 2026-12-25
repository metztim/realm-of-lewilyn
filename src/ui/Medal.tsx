import { useEffect, useState } from 'preact/hooks';
import { isWinter, soldiers, type Force, type Game } from '../engine';
import { glassOf } from './art';
import { figureFor } from './overland';
import { CUTS, blank, picture } from './pictures';
import { BIG, cutOf, figure, muster, shapeOf } from './troops';

// What a house owns, as small painted roundels for the roster: a holding is its own hall on its own land, a host is one
// of its soldiers under the standard, and a band is the miniature of whoever leads it. Each is struck once and kept as a
// picture for as long as the game is open.

const struck = new Map<string, string>(), PX = 128;
/** What is shown in the frame, and where it stands: the kind of holding, or what a host is known by. */
interface Subject { x: number; y: number; home?: string; known?: string; many?: boolean }
const groundFor = (g: Game, f: Subject) => { const t = g.map[f.y * g.w + f.x]?.t ?? 'plains', s = isWinter(g) ? 'winter' : 'summer'; return f.home ? [`${t}-${s}`, `plains-${s}`] : [`war-${t === 'hills' ? 'plains' : t === 'deep' ? 'forest' : t === 'water' ? 'swamp' : t}-${s}`, `war-plains-${s}`]; };
const firstOf = async (names: string[]) => { for (const n of names) { const im = await picture(n); if (im) return im; } return null; };

async function strike(g: Game, f: Subject, cloth: string): Promise<string> {
  const cv = blank(PX, PX), c = cv.getContext('2d')!, { home } = f, land = await firstOf(groundFor(g, f)); c.imageSmoothingQuality = 'high';
  if (land) { const side = Math.min(land.width, land.height) * (home ? 0.42 : 0.5); c.drawImage(land, (land.width - side) / 2, home ? (land.height - side) * 0.5 : land.height * 0.08, side, side, 0, 0, PX, PX); }
  if (home) {
    const season = isWinter(g) ? 'winter' : 'summer', big = home === 'castle' || home === 'city', cuts = CUTS[season] || {}, [sheet, banner] = await Promise.all([picture(season), picture(`${season}-banner`)]);
    const put = (n: string, x: number, y: number, wide: number, dyed = false) => {
      const q = cuts[n]; if (!q || !sheet) return; const s = wide / q[2], at = [x - q[4] * s, y - q[5] * s, q[2] * s, q[3] * s] as const; c.drawImage(sheet, q[0], q[1], q[2], q[3], ...at);
      if (!dyed || !banner) return; const t = blank(q[2], q[3]), k = t.getContext('2d')!; k.drawImage(banner, q[0], q[1], q[2], q[3], 0, 0, q[2], q[3]); k.globalCompositeOperation = 'source-in'; k.fillStyle = cloth; k.fillRect(0, 0, q[2], q[3]); c.globalCompositeOperation = 'multiply'; c.drawImage(t, ...at); c.globalCompositeOperation = 'source-over';
    };
    put('tree-oak', 24, 62, 30); put('h11', 104, 66, 46); if (big) { put('keep', 46, 101, 142, true); put('h20', 24, 116, 44); put('h42', 106, 118, 48); } else { put('h40', 20, 74, 44); put('hall', 48, 100, 116, true); put('h30', 104, 116, 44); put('tree-elm', 14, 112, 28); }
  } else {
    await muster(); const kind = f.known!, [n, big] = kind.startsWith('mini-') ? [kind, 1] : shapeOf(kind);
    const put = (name: string, x: number, y: number, tall: number) => { const im = figure(name, cloth, false), q = cutOf(name); if (!im || !q) return; const s = name.startsWith('mini-') ? Math.min(tall * 0.98 / q[5], 150 / q[2]) : tall / 100 / (q[6] ?? 1); c.drawImage(im, x - q[4] * s, y - q[5] * s, q[2] * s, q[3] * s); };
    if (n.startsWith('mini-')) put(n, 58, 106, 96); else { put('standard', 38, 106, 92); if (f.many && !BIG.test(kind)) put(n, 98, 102, 78); put(n, 68, 116, 92 * Math.min(1.2, big)); }
  }
  // the light falls from above, and the edge lies in shadow
  const v = c.createRadialGradient(PX * 0.42, PX * 0.34, PX * 0.2, PX / 2, PX / 2, PX * 0.56); v.addColorStop(0, 'rgba(255,238,200,.16)'); v.addColorStop(0.6, 'rgba(40,20,6,0)'); v.addColorStop(1, 'rgba(30,14,4,.72)'); c.fillStyle = v; c.fillRect(0, 0, PX, PX);
  return cv.toDataURL('image/webp', 0.9);
}

/** A picture that is struck when it is first asked for. */
function useStruck(g: Game, f: Subject, cloth: string): string {
  const key = [f.home || f.known, f.many, g.map[f.y * g.w + f.x]?.t, isWinter(g), cloth].join('|'), [url, setUrl] = useState(struck.get(key) || '');
  useEffect(() => { const had = struck.get(key); if (had) { setUrl(had); return; } let on = true; void strike(g, f, cloth).then(u => { struck.set(key, u); if (on) setUrl(u); }); return () => { on = false; }; }, [key]);
  return url;
}
const Round = (p: { url: string; size?: number }) => <span class="medal" style={`${p.size ? `width:${p.size}px;height:${p.size}px;` : ''}${p.url ? `--pic:url(${p.url})` : ''}`} />;
/** A holding or a host in a round frame. */
export function Medal(p: { g: Game; f: Force; size?: number }) {
  const { g, f } = p, home = f.type === 'location' ? f.loc!.kind : undefined;
  return <Round size={p.size} url={useStruck(g, { x: f.x, y: f.y, home, known: home ? undefined : figureFor(g, f), many: soldiers(f) > 40 }, f.loc?.seat ? '#f0b429' : glassOf(g.pos[f.pos]?.faction ?? 0))} />;
}
/** A creature on the land where it was met, in the same frame. */
export const BeastMedal = (p: { g: Game; x: number; y: number; kind: string; size?: number }) => <Round size={p.size} url={useStruck(p.g, { x: p.x, y: p.y, known: p.kind }, '#4a3b33')} />;
