// The painted pictures of places and soldiers: found by name, fetched and unpacked once, and kept for as long
// as the game is open. They are made ahead of time by the scripts in design/studio.

/** A piece on a sheet: where it lies, where its foot is, and by how much it was shrunk against its neighbours. */
export type Cut = [x: number, y: number, w: number, h: number, footX: number, footY: number, scale?: number];

const base = (k: string) => k.split('/').pop()!.replace(/\.\w+$/, '');
const named = <T,>(all: Record<string, unknown>) => Object.fromEntries(Object.entries(all).map(([k, v]) => [base(k), v])) as Record<string, T>;
export const ART = named<string>({
  ...import.meta.glob('../art/town/*.webp', { eager: true, query: '?url', import: 'default' }),
  ...import.meta.glob('../art/land/*.webp', { eager: true, query: '?url', import: 'default' }),
  ...import.meta.glob('../art/host/*.webp', { eager: true, query: '?url', import: 'default' }),
  ...import.meta.glob('../art/war/*.webp', { eager: true, query: '?url', import: 'default' }),
  ...import.meta.glob('../art/stuff/*.webp', { eager: true, query: '?url', import: 'default' }),
});
// Far places, as travellers tell of them. They go by names of their own: a sight called "host" is not the sheet of soldiers.
for (const [k, v] of Object.entries(import.meta.glob('../art/sights/*.webp', { eager: true, query: '?url', import: 'default' }))) ART[`sight-${base(k)}`] = v as string;
// Still lifes for the cards of the hand: a picture for every kind of order.
for (const [k, v] of Object.entries(import.meta.glob('../art/stills/*.webp', { eager: true, query: '?url', import: 'default' }))) ART[`still-${base(k)}`] = v as string;
export const CUTS = named<Record<string, Cut>>({ ...import.meta.glob('../art/town/*.json', { eager: true, import: 'default' }), ...import.meta.glob('../art/host/*.json', { eager: true, import: 'default' }) });

const shelf = new Map<string, Promise<HTMLImageElement | null>>();
/** A picture by name, or nothing if there is none. */
export function picture(name: string): Promise<HTMLImageElement | null> {
  if (!ART[name]) return Promise.resolve(null);
  let p = shelf.get(name);
  if (!p) { p = new Promise(done => { const im = new Image(); im.onload = () => im.decode().then(() => done(im), () => done(im)); im.onerror = () => { shelf.delete(name); done(null); }; im.src = ART[name]; }); shelf.set(name, p); }
  return p;
}
export const blank = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/** Gives a whole picture another light, as three factors for red, green and blue. Point by point, for blending on a canvas would turn every half-transparent shadow pale. */
export function relit(c: CanvasRenderingContext2D, [r, g, b]: number[], bare = false) {
  const { width, height } = c.canvas; if (!width || !height) return; const im = c.getImageData(0, 0, width, height), a = im.data;
  for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; if (bare && a[i + 3] < 190) { a[i + 3] = 0; continue; } a[i] *= r; a[i + 1] *= g; a[i + 2] *= b; }
  c.putImageData(im, 0, 0);
}
