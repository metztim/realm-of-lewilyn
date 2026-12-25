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

/** One figure cut from the sheet and dyed, by day or by night, or nothing while the sheet is still on its way. */
export function figure(n: string, cloth: string, night: boolean): HTMLCanvasElement | null {
  if (!sheet || !CUTS.host?.[n]) return null;
  const [x, y, w, h] = CUTS.host[n], c = blank(w, h), k = c.getContext('2d')!, t = blank(w, h), d = t.getContext('2d')!;
  k.drawImage(sheet, x, y, w, h, 0, 0, w, h);
  if (cloths) { d.drawImage(cloths, x, y, w, h, 0, 0, w, h); d.globalCompositeOperation = 'source-in'; d.fillStyle = cloth; d.fillRect(0, 0, w, h); k.globalCompositeOperation = 'multiply'; k.drawImage(t, 0, 0); }
  if (night && n !== 'fire') { k.globalCompositeOperation = 'multiply'; k.fillStyle = '#5c6cae'; k.fillRect(0, 0, w, h); k.globalCompositeOperation = 'destination-in'; k.drawImage(sheet, x, y, w, h, 0, 0, w, h); }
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

/** A company in ranks about its own middle. `up` faces it up the picture, so its ranks fall away below. */
export function ranks(p: { full: number; alive: number; glass: string; up: boolean; night: boolean; fight?: boolean; what: string }) {
  const kind = kindOf(p.what), [n, s] = LIKE[kind] || [kind, 1], big = BIG.test(kind);
  const cols = Math.min(6, p.full), rows = Math.ceil(p.full / 6), back = p.up ? 1 : -1, CW = big ? 23 : 18, RH = big ? 21 : 15, figs: [number, ComponentChildren][] = [];
  for (let i = 0; i < p.full; i++) {
    const r = Math.floor(i / 6), k = i % 6, x = (k - (cols - 1) / 2) * CW + (r % 2 ? 3 : -3), y = back * r * RH + (k % 2) * 1.5;
    figs.push([y + k * 0.01, i >= p.alive ? piece({ key: i, n: 'fallen', x, y, s: 0.72, cloth: p.glass, night: p.night })
      : piece({ key: i, n: `${n}-${p.up ? 'b' : 'f'}`, x, y, s, cloth: p.glass, night: p.night, cls: p.fight ? 'bob' : undefined, style: p.fight ? `animation-delay:${-((i * 0.41) % 1.6)}s` : undefined })]);
  }
  return { figs: figs.sort((a, b) => a[0] - b[0]).map(x => x[1]), rows, cols, CW, RH, tall: (big ? 40 : 30) * s, width: cols * CW };
}

/** A town's wall seen face on, across the picture, with its foot at `y` and the gate in the middle. */
export const rampart = (p: { x: number; y: number; len: number; lv: number; cloth: string; night: boolean }) => {
  const n = p.lv < 2 ? 'wall1' : p.lv < 4 ? 'wall2' : 'wall3', cut = CUTS.host?.[n]; if (!cut) return null;
  return piece({ n, x: p.x, y: p.y, s: p.len / (cut[2] * SIZE / (cut[6] ?? 1)), cloth: p.cloth, night: p.night });
};

const FIELD: Record<string, string> = { hills: 'plains', deep: 'forest' };
/** The picture of the open ground in a province, by its land and the season. */
function groundOf(g: Game, x: number, y: number): string | undefined {
  const t = g.map[y * g.w + x]?.t ?? 'plains', sea = isWinter(g) ? 'winter' : 'summer', n = [`field-${t}-${sea}`, `field-${FIELD[t]}-${sea}`, `field-plains-${sea}`, 'field-plains-summer'].find(k => ART[k]);
  return n && ART[n];
}
/** The open ground a host stands on, filling whatever lies behind the picture. */
export const Field = (p: { g: Game; x: number; y: number }) => <img class="ground under" src={groundOf(p.g, p.x, p.y)} alt="" draggable={false} decoding="async" />;
