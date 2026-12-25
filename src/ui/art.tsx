import { type Character, type Game } from '../engine';

// Heraldry and seals, drawn from nothing but a name, as panels of stained glass held in lead. The same
// arms appear on the map (canvas) and in the panels (SVG). The faction gives the glass of the field;
// the house's name gives its division, second glass, and charge.

export interface Arms { div: number; a: string; b: string; charge: number; cc: string }

/** Lead: every outline. */
export const LEAD = '#0a0d14';
/** The glass of each power: [field, lighter piece]. */
export const GLASS: [string, string][] = [['#c9d0c6', '#e3e8e0'], ['#f0b429', '#f7d774'], ['#c2262e', '#de4a3c'], ['#1f8a5b', '#37a873'], ['#2456cc', '#4f8cf0'], ['#6b3fa0', '#8a5cc0']];
/** A faction's glass, for a marker beside its name. */
export const glassOf = (faction: number) => (GLASS[faction] || GLASS[0])[0];

const METALS = ['#f7f1dc', '#f7d774'];
const COLOURS = ['#c2262e', '#2456cc', '#1f8a5b', '#1a2030', '#6b3fa0', '#d97a1e'];
function seed(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

export function armsOf(name: string, faction: number): Arms {
  const a = glassOf(faction);
  if (faction === 0) return { div: 0, a: GLASS[0][0], b: GLASS[0][0], charge: 0, cc: LEAD };
  if (faction === 5) return { div: 4, a, b: '#1a2030', charge: 7, cc: '#de4a3c' };
  const h = seed(name);
  const div = h % 7, metal = METALS[(h >>> 3) % 2];
  const colour = COLOURS.filter(c => c !== a)[(h >>> 5) % 5];
  const b = (h >>> 8) % 3 === 0 ? colour : metal;
  return { div, a, b, charge: 1 + ((h >>> 11) % 7), cc: b === metal ? ((h >>> 14) % 2 ? '#1a2030' : metal) : metal };
}
export const armsFor = (g: Game, pos: number) => armsOf(g.pos[pos]?.name || '', g.pos[pos]?.faction ?? 0);

// The shield in a 0..1 box.
const OUTLINE = 'M0.04,0.03 H0.96 V0.52 C0.96,0.8 0.5,0.99 0.5,0.99 C0.5,0.99 0.04,0.8 0.04,0.52 Z';
const DIVS: string[] = [
  '',                                                   // plain
  'M0.5,0 H1 V1 H0.5 Z',                                // per pale
  'M0,0.48 H1 V1 H0 Z',                                 // per fess
  'M0,0 L0.3,0 L1,0.7 L1,1 L0.7,1 L0,0.3 Z',            // a bend
  'M0,0.78 L0.5,0.3 L1,0.78 L1,1 L0.5,0.56 L0,1 Z',     // a chevron
  'M0,0 H1 V0.3 H0 Z',                                  // a chief
  'M0.5,0 H1 V0.48 H0.5 Z M0,0.48 H0.5 V1 H0 Z',        // quarterly
];
// The lead between the two glasses of each division.
const CAMES: string[] = [
  '',
  'M0.5,0 V1',
  'M0,0.48 H1',
  'M0.3,0 L1,0.7 M0,0.3 L0.7,1',
  'M0,0.78 L0.5,0.3 L1,0.78 M0,1 L0.5,0.56 L1,1',
  'M0,0.3 H1',
  'M0.5,0 V1 M0,0.48 H1',
];
const star = (cx: number, cy: number, r: number) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(3)},${(cy + Math.sin(a) * rr).toFixed(3)} `; } return d + 'Z'; };
const CHARGES: string[] = [
  '',
  'M0.5,0.3 a0.15,0.15 0 1,0 0.001,0 Z',                                                           // roundel
  star(0.5, 0.45, 0.2),                                                                            // star
  'M0.44,0.24 H0.56 V0.39 H0.71 V0.51 H0.56 V0.7 H0.44 V0.51 H0.29 V0.39 H0.44 Z',                 // cross
  'M0.62,0.27 A0.19,0.19 0 1,0 0.62,0.63 A0.15,0.15 0 1,1 0.62,0.27 Z',                            // crescent
  'M0.36,0.68 V0.34 H0.42 V0.4 H0.47 V0.34 H0.53 V0.4 H0.58 V0.34 H0.64 V0.68 Z',                  // tower
  'M0.5,0.22 L0.66,0.58 H0.54 V0.7 H0.46 V0.58 H0.34 Z',                                           // tree
  'M0.5,0.24 L0.66,0.46 L0.5,0.68 L0.34,0.46 Z',                                                   // lozenge
];

let uid = 0;
/** A house's arms: a small panel of heraldic glass. */
export function Shield(p: { name: string; faction: number; size?: number; title?: string }) {
  const A = armsOf(p.name, p.faction), id = `sh${++uid}`, size = p.size ?? 22, small = size < 18;
  return (
    <svg class="shield" width={size} height={size} viewBox="0 0 1 1" role="img" aria-label={p.title || `Arms of ${p.name}`}>
      <title>{p.title || `Arms of ${p.name}`}</title>
      <clipPath id={id}><path d={OUTLINE} /></clipPath>
      <g clip-path={`url(#${id})`}>
        <rect width="1" height="1" fill={A.a} />
        {DIVS[A.div] && <path d={DIVS[A.div]} fill={A.b} />}
        {CAMES[A.div] && <path d={CAMES[A.div]} fill="none" stroke={LEAD} stroke-width={small ? 0.05 : 0.035} />}
        <path d="M0,0 H1 V0.2 H0 Z" fill="#fff" opacity="0.16" />
      </g>
      {CHARGES[A.charge] && <path d={CHARGES[A.charge]} fill={A.cc} stroke={LEAD} stroke-width={small ? 0.03 : 0.035} stroke-linejoin="round" />}
      <path d={OUTLINE} fill="none" stroke={LEAD} stroke-width={small ? 0.09 : 0.07} stroke-linejoin="round" />
    </svg>
  );
}

/** The charge of a house's arms by itself, as a seal presses it into wax. */
export function Charge(p: { name: string; faction: number }) {
  return <svg class="charge" viewBox="0.16 0.14 0.68 0.68" aria-hidden="true"><path d={CHARGES[armsOf(p.name, p.faction).charge] || CHARGES[1]} /></svg>;
}

const paths = new Map<string, Path2D>();
const path = (d: string) => { let p = paths.get(d); if (!p) { p = new Path2D(d); paths.set(d, p); } return p; };
/** The same arms on a canvas, in a box of `size` with its top left at x, y. A ring is a roundel of silver stain behind your own. */
export function drawShield(c: CanvasRenderingContext2D, A: Arms, x: number, y: number, size: number, ring = false) {
  c.save(); c.translate(x, y); c.scale(size, size);
  if (ring) { c.beginPath(); c.arc(0.5, 0.5, 0.72, 0, 7); c.fillStyle = '#f7d774'; c.fill(); c.lineWidth = 0.07; c.strokeStyle = LEAD; c.stroke(); }
  c.save(); c.clip(path(OUTLINE));
  c.fillStyle = A.a; c.fillRect(0, 0, 1, 1);
  if (DIVS[A.div]) { c.fillStyle = A.b; c.fill(path(DIVS[A.div])); }
  if (CAMES[A.div] && size >= 11) { c.lineWidth = Math.max(0.04, 0.8 / size); c.strokeStyle = LEAD; c.stroke(path(CAMES[A.div])); }
  c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(0, 0, 1, 0.2);
  c.restore();
  if (CHARGES[A.charge] && size >= 11) { c.fillStyle = A.cc; c.fill(path(CHARGES[A.charge])); c.lineWidth = Math.max(0.03, 0.7 / size); c.strokeStyle = LEAD; c.lineJoin = 'round'; c.stroke(path(CHARGES[A.charge])); }
  c.lineWidth = Math.max(0.08, 1.4 / size); c.strokeStyle = LEAD; c.lineJoin = 'round'; c.stroke(path(OUTLINE));
  c.restore();
}

/** What a character is, as one sign: crown, sword, staff, sun, dagger, bow, coin, hammer, or quill. */
export function glyphFor(c: Character): string {
  if (c.main) return 'crown';
  const r = c.role.toLowerCase(), sk = c.skills;
  if (/mage|seer/.test(r) || (sk.arcana || 0) >= 4) return 'staff';
  if (/priest|mendicant|chaplain/.test(r) || (sk.faith || 0) >= 4) return 'sun';
  if (/rogue|cutpurse/.test(r) || (sk.shadow || 0) >= 5) return 'dagger';
  if (/ranger|hunt|scout/.test(r) || (sk.wood || 0) >= 5) return 'bow';
  if (/factor/.test(r) || (sk.commerce || 0) >= 5) return 'coin';
  if (/mason/.test(r) || (sk.engineer || 0) >= 5) return 'hammer';
  if (/bard|minstrel|clerk|steward/.test(r) || (sk.lore || 0) >= 4 || (sk.steward || 0) >= 4) return 'quill';
  return 'sword';
}
