import { useEffect, useState } from 'preact/hooks';
import { TROOPS, isWinter, type Character, type Game } from '../engine';
import { glyphFor } from './art';
import { ART, CUTS, blank, picture, relit, type Cut } from './pictures';

// Soldiers in ranks, as the battle and the muster both show them: one figure for so many men, the fallen left
// where they stood, and round them the gear of a camp. Heroes and creatures are miniatures instead, each on a foot
// of its own, and whoever falls is knocked over. All of them come off two painted sheets; each figure is dyed in its
// side's colour once and then used as often as it is needed.

/** The soldiers and their gear, with the small miniatures of the chart; and the large ones, for a fight at close quarters. */
export type Sheet = 'host' | 'token' | 'mini';
const sheets: Partial<Record<Sheet, { art: HTMLImageElement; cloth: HTMLImageElement | null }>> = {};
/** Fetches a sheet of figures, once for the whole game. */
export const muster = (name: Sheet = 'host'): Promise<boolean> => Promise.all([picture(name), picture(`${name}-banner`), name === 'host' && muster('token')]).then(([art, cloth]) => { if (art) sheets[name] = { art, cloth }; return !!art; });
/** True once the sheet is there, and the picture can be laid. */
export function useSoldiers(name: Sheet = 'host'): boolean {
  const [ready, set] = useState(!!sheets[name]);
  useEffect(() => {
    if (ready) return;
    let live = true;
    muster(name).then(ok => { if (live) set(ok); });
    return () => { live = false; };
  }, []);
  return ready;
}
/** The sheet a figure is cut from: the finer one, once it has been fetched. */
const sheetOf = (n: string): Sheet | null => (['mini', 'token', 'host'] as const).find(s => sheets[s] && CUTS[s]?.[n]) ?? null;
/** Where a figure lies on its sheet. */
export const cutOf = (n: string): Cut | undefined => { const on = sheetOf(n); return on ? CUTS[on][n] : undefined; };

/** By day, by night, or by night with torches among them. */
export type Night = boolean | 'torch';
/** One figure cut from its sheet and dyed, by day or by night, or nothing while the sheet is still on its way. `bare` is for whoever has fallen: without the shadow of one who stands, and with the light gone. */
export function figure(n: string, cloth: string, night: Night, bare = false): HTMLCanvasElement | null {
  const on = sheetOf(n); if (!on) return null;
  const { art, cloth: wool } = sheets[on]!, [x, y, w, h] = CUTS[on][n], c = blank(w, h), k = c.getContext('2d', { willReadFrequently: bare || !!night })!, t = blank(w, h), d = t.getContext('2d')!;
  k.drawImage(art, x, y, w, h, 0, 0, w, h);
  if (wool) { d.drawImage(wool, x, y, w, h, 0, 0, w, h); d.globalCompositeOperation = 'source-in'; d.fillStyle = cloth; d.fillRect(0, 0, w, h); k.globalCompositeOperation = 'multiply'; k.drawImage(t, 0, 0); }
  // whoever has fallen lies in no light of their own, and throws no shadow
  const [r, g, b] = !night || n === 'fire' ? [1, 1, 1] : night === 'torch' ? [0.64, 0.585, 0.56] : [0.36, 0.42, 0.68], low = bare ? 0.68 : 1; if (r < 1 || bare) relit(k, [r * low, g * low, b * low], bare);
  return c;
}
const dressed = new Map<string, string>();
/** The same figure as a picture for a drawing in the page. */
function dress(n: string, cloth: string, night: boolean): string {
  const key = `${sheetOf(n)} ${n} ${cloth} ${night}`; let url = dressed.get(key);
  if (!url) { url = figure(n, cloth, night)?.toDataURL('image/webp', 0.9) ?? ''; if (url) dressed.set(key, url); }
  return url;
}

/** How large the sheet is shown: a soldier stands about thirty points tall. */
const SIZE = 0.3;
/** One piece from the sheet with its foot at `x`, `y`. */
export function piece(p: { key?: string | number; n: string; x: number; y: number; s?: number; cloth: string; night: boolean; cls?: string; style?: string }) {
  const cut = cutOf(p.n); if (!cut) return null;
  const s = SIZE * (p.s ?? 1) / (cut[6] ?? 1);
  return <image key={p.key} class={p.cls} style={p.style} href={dress(p.n, p.cloth, p.night)} x={(p.x - cut[4] * s).toFixed(1)} y={(p.y - cut[5] * s).toFixed(1)} width={(cut[2] * s).toFixed(1)} height={(cut[3] * s).toFixed(1)} />;
}

const KIND = Object.fromEntries(Object.entries(TROOPS).map(([k, t]) => [t.name.toLowerCase(), k]));
/** What a company is, whether or not its people are named before it: "riders" or "Marchfolk riders". */
export const kindOf = (what: string) => { const w = what.toLowerCase(); return KIND[w] || KIND[Object.keys(KIND).find(k => w.endsWith(' ' + k)) ?? ''] || 'guards'; };
/** The few that have no picture of their own borrow a likeness, at their own size. */
const LIKE: Record<string, [string, number]> = { giant: ['ogre', 1.7], wyvern: ['harpy', 2], drake: ['serpent', 2.4] };
export const BIG = /^(riders|knights|revenant|bear|serpent|troll|ogre|spider|harpy|giant|wyvern|drake)$/;
/** Creatures have miniatures of their own: how far the foot of each reaches from its middle, and the room it wants beside its neighbour. */
const FOOT: Record<string, [foot: number, room: number]> = {
  wolf: [9.5, 23], bandit: [7.3, 19], bear: [10.5, 27], spider: [11.3, 28], serpent: [13, 31], harpy: [7.3, 34], revenant: [11.6, 27], ogre: [10, 32],
  troll: [11.6, 33], wight: [7.3, 22], wraith: [7.3, 22], giant: [13, 48], wyvern: [11.3, 88], drake: [19.6, 180],
};
/** How far the foot of a miniature reaches from its middle, in steps of a drawing. */
export const footOf = (n: string) => FOOT[n.split('-')[1]]?.[0] ?? 7.3;
/** Whether a company is of creatures, each of which counts for itself. */
export const isBeast = (what: string) => !!FOOT[kindOf(what)];
/** What a kind of soldier or creature looks like, from the front or from behind, and by how much it is larger than its picture. Creatures are only met face to face, as miniatures. */
export const shapeOf = (kind: string, up = false): [name: string, size: number] => { if (!up && FOOT[kind]) return [`mini-${kind}-f`, 1]; const [n, s] = LIKE[kind] || [kind, 1]; return [`${n}-${up ? 'b' : 'f'}`, s]; };
/** The miniature of a person, by their calling. Only who rules over land wears a crown. */
export const heroOf = (g: Game, c: Character, up = false) => `mini-${/bard|minstrel/i.test(c.role) ? 'bard' : glyphFor(c.main && /hero|company/.test(g.pos[c.pos]?.arch || '') ? { ...c, main: false } : c)}-${up ? 'b' : 'f'}`;
/** How each people is built, beside a man of the march: across, and from head to foot. */
const BUILD: Partial<Record<string, [number, number]>> = { durn: [0.98, 0.82], sylren: [0.95, 1.04], orrok: [1.1, 1.06] };

export interface Fig { i: number; k: number; n: string; x: number; y: number; s: number; dead: boolean; /** How much broader than tall it is drawn. */ wide?: number }
/** How far a figure's picture reaches from its foot: to the left, up, to the right and down. */
const reach = (n: string, s = 1): number[] => { const q = CUTS.mini?.[n] ?? CUTS.host?.[n]; if (!q) return [20, 30, 40, 8]; const m = SIZE * s / (q[6] ?? 1); return [q[4] * m, q[5] * m, (q[2] - q[4]) * m, (q[3] - q[5]) * m]; };

/** Where everyone in a company stands about its own middle, from the back of the picture to the front. `up` faces it up the picture, so its ranks fall away below. */
export function placed(p: { full: number; alive: number; up: boolean; what: string; cols?: number }) {
  const kind = kindOf(p.what), [n, s] = shapeOf(kind, p.up), foot = p.up ? undefined : FOOT[kind], big = BIG.test(kind), wide = p.cols || 6;
  const cols = Math.min(wide, p.full), rows = Math.ceil(p.full / wide), back = p.up ? 1 : -1, CW = foot ? foot[1] : (big ? 23 : 18) * Math.max(1, s * 0.85), RH = foot ? foot[0] * 1.35 : (big ? 21 : 15) * Math.max(1, s * 0.6), figs: Fig[] = [];
  for (let i = 0; i < p.full; i++) {
    const r = Math.floor(i / wide), k = i % wide;
    // creatures come on in a pack, and those in front are the first to fall; soldiers close their ranks
    if (foot) { const row = Math.min(wide, p.full - r * wide); figs.push({ i, k, n, x: (k - (row - 1) / 2) * CW + (row === cols && rows > 1 ? (r % 2 ? 0.26 : -0.26) * CW : 0), y: -r * RH + ((i * 7) % 5 - 2) * foot[0] * 0.09, s, dead: i < p.full - p.alive }); continue; }
    const dead = i >= p.alive; figs.push({ i, k, n: dead ? 'fallen' : n, x: (k - (cols - 1) / 2) * CW + (r % 2 ? 3 : -3), y: back * r * RH + (k % 2) * 1.5, s: dead ? 0.72 : s, dead });
  }
  return { figs: figs.sort((a, b) => a.y + a.k * 0.01 - b.y - b.k * 0.01), rows, cols, CW, RH, tall: foot ? reach(n)[1] : (big ? 40 : 30) * s, width: cols * CW, out: foot ? reach(n) : [34, 30, 84, 12] };
}
/** One person alone, on a foot of their own, in the same terms as a company. */
export function alone(g: Game, c: Character | undefined, up: boolean, down: boolean, salt = 0) {
  const n = c ? heroOf(g, c, up) : `mini-${['sword', 'dagger', 'bow', 'hammer'][salt % 4]}-${up ? 'b' : 'f'}`, [wide, s] = BUILD[c?.race ?? ''] || [1, 1], out = reach(n, s);
  return { figs: [{ i: 0, k: 0, n, x: 0, y: 0, s, wide: wide / s, dead: down }] as Fig[], rows: 1, cols: 1, CW: 20, RH: 15, tall: 30 * s, width: 20, out };
}
/** The same person as a picture in a drawing. */
export const person = (p: { g: Game; c: Character; x: number; y: number; s: number; cloth: string; night: boolean }) => piece({ key: `who${p.c.id}`, n: heroOf(p.g, p.c, true), x: p.x, y: p.y, s: p.s * (BUILD[p.c.race]?.[1] ?? 1), cloth: p.cloth, night: p.night });
/** The same company as pictures in a drawing. */
export function ranks(p: { full: number; alive: number; glass: string; up: boolean; night: boolean; what: string }) {
  const R = placed(p);
  return { ...R, figs: R.figs.map(q => piece({ key: q.i, n: q.n, x: q.x, y: q.y, s: q.s, cloth: p.glass, night: p.night })) };
}
const cutOut = new Map<string, HTMLCanvasElement>();
/** Lays one piece on a canvas with its foot at `x`, `y`; `s` is the size it has in a drawing, `k` how many dots go to a step. `lie` knocks a miniature over, to that side. */
export function layPiece(c: CanvasRenderingContext2D, n: string, x: number, y: number, s: number, k: number, cloth: string, night: Night, wide = 1, lie = 0) {
  const cut = cutOf(n), key = `${sheetOf(n)} ${n} ${cloth} ${night} ${!!lie}`; if (!cut) return;
  let im = cutOut.get(key); if (!im) { const f = figure(n, cloth, night, !!lie); if (!f) return; cutOut.set(key, im = f); }
  const q = SIZE * s / (cut[6] ?? 1) * k, w = q * wide; if (!lie) { c.drawImage(im, x * k - cut[4] * w, y * k - cut[5] * q, cut[2] * w, cut[3] * q); return; }
  // it lies on the rim of its foot and on its head, which is a little lower; of the foot itself only the edge is seen
  const tall = cut[5] * q, r = footOf(n) * s * k, e = r * 0.2, d = 1.5 * s * k, up = -r * 0.34; c.save(); c.translate(x * k, y * k); c.fillStyle = 'rgba(16,8,2,.34)'; c.beginPath(); c.ellipse(lie * tall * 0.46, r * 0.62, tall * 0.62, r * 0.5, 0, 0, 7); c.fill();
  c.rotate(lie * 1.7); c.save(); c.beginPath(); c.rect(-cut[4] * w, -tall * 1.2, cut[2] * w, tall * 1.2 + up); c.clip(); c.drawImage(im, -cut[4] * w, -cut[5] * q, cut[2] * w, cut[3] * q); c.restore();
  const dim = night ? 0.62 : 0.84, tint = (R: number, G: number, B: number) => `rgb(${[R, G, B].map(v => Math.round(v * dim)).join()})`;
  c.beginPath(); c.ellipse(0, up + d, r, e, 0, 0, Math.PI); c.ellipse(0, up, r, e, 0, Math.PI, 0, true); c.closePath(); c.fillStyle = tint(150, 98, 44); c.fill(); c.lineWidth = Math.max(0.6, r * 0.05); c.strokeStyle = tint(60, 32, 12); c.stroke();
  c.beginPath(); c.ellipse(0, up, r, e, 0, 0, 7); c.fillStyle = tint(108, 92, 62); c.fill(); c.strokeStyle = tint(222, 170, 84); c.lineWidth = Math.max(0.8, r * 0.09); c.stroke(); c.restore();
}

/** A town's wall seen face on, across the picture, with its foot at `y` and the gate in the middle. */
export const rampart = (p: { x: number; y: number; len: number; lv: number; cloth: string; night: boolean }) => {
  const n = p.lv < 2 ? 'wall1' : p.lv < 4 ? 'wall2' : 'wall3', cut = cutOf(n); if (!cut) return null;
  return piece({ n, x: p.x, y: p.y, s: p.len / (cut[2] * SIZE / (cut[6] ?? 1)), cloth: p.cloth, night: p.night });
};

const LAND: Record<string, string> = { hills: 'plains', deep: 'forest', water: 'swamp' };
/** The picture of the open ground in a province, by its land and the season. */
export function groundOf(g: Game, x: number, y: number): string | undefined {
  const t = g.map[y * g.w + x]?.t ?? 'plains', sea = isWinter(g) ? 'winter' : 'summer', n = [`war-${LAND[t] || t}-${sea}`, `war-plains-${sea}`, 'war-plains-summer'].find(k => ART[k]);
  return n && ART[n];
}
/** The open land a host stands on, as far as the eye goes. `at` says how far down the picture the sky ends. */
export const Field = (p: { g: Game; x: number; y: number; at?: number }) => <div class="war" style={p.at ? `--q:${p.at}` : undefined}><img src={groundOf(p.g, p.x, p.y)} alt="" draggable={false} decoding="async" /></div>;
