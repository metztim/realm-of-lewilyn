import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { TROOPS, isWinter, type Game } from '../engine';
import { ART, CUTS, blank, picture } from './pictures';

// Soldiers in ranks, as the battle and the muster both show them: one figure for so many men, the fallen left
// where they stood, and round them the gear of a camp. The figures come off one painted sheet; each is dyed in
// its side's colour once and then used as often as it is needed.

let sheet: HTMLImageElement | null = null, cloths: HTMLImageElement | null = null;
/** Fetches the sheet of soldiers, once for the whole game. */
export const muster = (): Promise<boolean> => Promise.all([picture('host'), picture('host-banner')]).then(([a, b]) => { sheet = a; cloths = b; return !!a; });
/** True once the sheet is there, and the picture can be laid. */
export function useSoldiers(): boolean {
  const [ready, set] = useState(!!sheet);
  useEffect(() => {
    if (ready) return;
    let live = true;
    muster().then(ok => { if (live) set(ok); });
    return () => { live = false; };
  }, []);
  return ready;
}

/** By day, by night, or by night with torches among them. */
export type Night = boolean | 'torch';
/** One figure cut from the sheet and dyed, by day or by night, or nothing while the sheet is still on its way. */
export function figure(n: string, cloth: string, night: Night): HTMLCanvasElement | null {
  if (!sheet || !CUTS.host?.[n]) return null;
  const [x, y, w, h] = CUTS.host[n], c = blank(w, h), k = c.getContext('2d')!, t = blank(w, h), d = t.getContext('2d')!;
  k.drawImage(sheet, x, y, w, h, 0, 0, w, h);
  if (cloths) { d.drawImage(cloths, x, y, w, h, 0, 0, w, h); d.globalCompositeOperation = 'source-in'; d.fillStyle = cloth; d.fillRect(0, 0, w, h); k.globalCompositeOperation = 'multiply'; k.drawImage(t, 0, 0); }
  if (night && n !== 'fire') { k.globalCompositeOperation = 'multiply'; k.fillStyle = night === 'torch' ? '#a3958f' : '#5c6cae'; k.fillRect(0, 0, w, h); k.globalCompositeOperation = 'destination-in'; k.drawImage(sheet, x, y, w, h, 0, 0, w, h); }
  return c;
}
const dressed = new Map<string, string>();
/** The same figure as a picture for a drawing in the page. */
function dress(n: string, cloth: string, night: boolean): string {
  const key = `${n} ${cloth} ${night}`; let url = dressed.get(key);
  if (!url) { url = figure(n, cloth, night)?.toDataURL('image/webp', 0.9) ?? ''; if (url) dressed.set(key, url); }
  return url;
}

/** How large the sheet is shown: a soldier stands about thirty points tall. */
const SIZE = 0.3;
/** One piece from the sheet with its foot at `x`, `y`. */
export function piece(p: { key?: string | number; n: string; x: number; y: number; s?: number; cloth: string; night: boolean; cls?: string; style?: string }) {
  const cut = CUTS.host?.[p.n]; if (!cut || !sheet) return null;
  const s = SIZE * (p.s ?? 1) / (cut[6] ?? 1);
  return <image key={p.key} class={p.cls} style={p.style} href={dress(p.n, p.cloth, p.night)} x={(p.x - cut[4] * s).toFixed(1)} y={(p.y - cut[5] * s).toFixed(1)} width={(cut[2] * s).toFixed(1)} height={(cut[3] * s).toFixed(1)} />;
}

const KIND = Object.fromEntries(Object.entries(TROOPS).map(([k, t]) => [t.name.toLowerCase(), k]));
/** What a company is, whether or not its people are named before it: "riders" or "Marchfolk riders". */
const kindOf = (what: string) => { const w = what.toLowerCase(); return KIND[w] || KIND[Object.keys(KIND).find(k => w.endsWith(' ' + k)) ?? ''] || 'guards'; };
/** The few that have no picture of their own borrow a likeness, at their own size. */
export const LIKE: Record<string, [string, number]> = { giant: ['ogre', 1.7], wyvern: ['harpy', 2], drake: ['serpent', 2.4] };
export const BIG = /^(riders|knights|revenant|bear|serpent|troll|ogre|spider|harpy|giant|wyvern|drake)$/;

/** Where everyone in a company stands about its own middle, from the back of the picture to the front. `up` faces it up the picture, so its ranks fall away below. */
export function placed(p: { full: number; alive: number; up: boolean; what: string; cols?: number }) {
  const kind = kindOf(p.what), [n, s] = LIKE[kind] || [kind, 1], big = BIG.test(kind), wide = p.cols || 6;
  const cols = Math.min(wide, p.full), rows = Math.ceil(p.full / wide), back = p.up ? 1 : -1, CW = (big ? 23 : 18) * Math.max(1, s * 0.85), RH = (big ? 21 : 15) * Math.max(1, s * 0.6), figs: { i: number; k: number; n: string; x: number; y: number; s: number; dead: boolean }[] = [];
  for (let i = 0; i < p.full; i++) {
    const r = Math.floor(i / wide), k = i % wide, dead = i >= p.alive;
    figs.push({ i, k, n: dead ? 'fallen' : `${n}-${p.up ? 'b' : 'f'}`, x: (k - (cols - 1) / 2) * CW + (r % 2 ? 3 : -3), y: back * r * RH + (k % 2) * 1.5, s: dead ? 0.72 : s, dead });
  }
  return { figs: figs.sort((a, b) => a.y + a.k * 0.01 - b.y - b.k * 0.01), rows, cols, CW, RH, tall: (big ? 40 : 30) * s, width: cols * CW };
}
/** The same company as pictures in a drawing. */
export function ranks(p: { full: number; alive: number; glass: string; up: boolean; night: boolean; what: string }) {
  const R = placed(p);
  return { ...R, figs: R.figs.map(q => piece({ key: q.i, n: q.n, x: q.x, y: q.y, s: q.s, cloth: p.glass, night: p.night })) };
}
const cutOut = new Map<string, HTMLCanvasElement>();
/** Lays one piece on a canvas with its foot at `x`, `y`; `s` is the size it has in a drawing, `k` how many dots go to a step. */
export function layPiece(c: CanvasRenderingContext2D, n: string, x: number, y: number, s: number, k: number, cloth: string, night: Night) {
  const cut = CUTS.host?.[n], key = `${n} ${cloth} ${night}`; if (!cut) return;
  let im = cutOut.get(key); if (!im) { const f = figure(n, cloth, night); if (!f) return; cutOut.set(key, im = f); }
  const q = SIZE * s / (cut[6] ?? 1) * k; c.drawImage(im, x * k - cut[4] * q, y * k - cut[5] * q, cut[2] * q, cut[3] * q);
}

/** A town's wall seen face on, across the picture, with its foot at `y` and the gate in the middle. */
export const rampart = (p: { x: number; y: number; len: number; lv: number; cloth: string; night: boolean }) => {
  const n = p.lv < 2 ? 'wall1' : p.lv < 4 ? 'wall2' : 'wall3', cut = CUTS.host?.[n]; if (!cut) return null;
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
