import type { ComponentChildren } from 'preact';

// People as stained glass. A character is a figure of coloured glass held in lead, standing in a lancet window:
// the window's field is the glass of their house's faction, their dress says what they do, and the light comes
// through from behind. Nothing here follows day or night: glass keeps its own colours, and the wall around it dims.

export interface Look { kind: string; glass: string; glass2: string; race: string; wounds: number; name: string; captive?: boolean; faction?: number }
type Kids = ComponentChildren;

export const CAME = '#0b0d15';
const TRACE = '#2b1a12';
const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
/** One glass pulled toward another, by so many parts in a hundred. */
export const mix = (a: string, b: string, t: number) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t / 100).toString(16).padStart(2, '0')).join(''); };
const lit = (c: string, t: number) => mix(c, '#fff2cc', t), dim = (c: string, t: number) => mix(c, '#0d1030', t);
const seedOf = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rnd = (seed: number, k: number) => { let h = (seed ^ Math.imul(k + 1, 2654435761)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; };

// ---------- the glasses ----------
type Tint = [string, string];   // a glass and the family it belongs to, so a figure never wears the colour it stands against
const T = {
  ruby: ['#ae1f2b', 'red'], rose: ['#c9473f', 'red'], murrey: ['#6a2346', 'red'], cobalt: ['#2150b8', 'blue'], sky: ['#4f86de', 'blue'], teal: ['#1d7b84', 'blue'],
  emerald: ['#1c7a52', 'green'], olive: ['#6f8a3c', 'green'], violet: ['#643a9a', 'violet'], gold: ['#e3a31c', 'gold'], amber: ['#c9811c', 'gold'],
  white: ['#eee6cf', 'white'], steel: ['#a7b2c2', 'grey'], slate: ['#39435a', 'grey'], brown: ['#6f4728', 'brown'], tan: ['#b78a55', 'brown'],
} satisfies Record<string, Tint>;
const WHITE = T.white[0], GOLD = '#e8aa1e', GOLD2 = '#f6d56c', STEEL = T.steel[0];
/** A faction's window: the field behind the figure, a lighter quarry, the two glasses of the border, and the field's family. */
const WINDOWS: { field: string; field2: string; b1: string; b2: string; fam: string }[] = [
  { field: '#53646b', field2: '#6b7d82', b1: '#c9d0c6', b2: '#8a97a0', fam: 'grey' },
  { field: '#dc9c18', field2: '#f1c247', b1: '#2150b8', b2: '#eee6cf', fam: 'gold' },
  { field: '#a51c27', field2: '#c43d37', b1: '#e8aa1e', b2: '#eee6cf', fam: 'red' },
  { field: '#17704a', field2: '#2b9163', b1: '#e8aa1e', b2: '#eee6cf', fam: 'green' },
  { field: '#1d47ad', field2: '#3c70d4', b1: '#e8aa1e', b2: '#eee6cf', fam: 'blue' },
  { field: '#58308c', field2: '#784db2', b1: '#a7b2c2', b2: '#e8aa1e', fam: 'violet' },
];
const windowOf = (L: Look) => WINDOWS[L.faction ?? Math.max(0, ['#c9d0c6', '#f0b429', '#c2262e', '#1f8a5b', '#2456cc', '#6b3fa0'].indexOf(L.glass))] || WINDOWS[0];
/** The first glass that is not of a family already in the picture. */
const pick = (c: Tint[], ...avoid: string[]) => (c.find(t => !avoid.includes(t[1])) || c[0]);

const HAIR = ['#5b3b24', '#2a211d', '#8d6a36', '#c2a56a', '#8a8d92', '#7a3a1e', '#3d2c22'];
const SKIN: Record<string, string> = { marchfolk: '#f1d5b3', durn: '#ecc7a2', sylren: '#f4e1c8', tidekin: '#d9b48c', orrok: '#a9ba8e' };
const BUILD: Record<string, [number, number]> = { marchfolk: [1, 1], durn: [1.16, 0.88], sylren: [0.93, 1.03], tidekin: [0.98, 0.98], orrok: [1.14, 1.02] };

// ---------- the figure, six hundred units tall, head at the top and feet at 600 ----------
const LW = 3.4;
const piece = (k: string, d: string, fill: string, o: { w?: number; rule?: 'evenodd' } = {}) => <path key={k} d={d} fill={fill} stroke={CAME} stroke-width={o.w ?? LW} stroke-linejoin="round" fill-rule={o.rule} />;
/** Paint on the glass: the thin brown line that draws a fold or a face. */
const trace = (k: string, d: string, w = 1.5, op = 0.7) => <path key={k} d={d} fill="none" stroke={TRACE} stroke-width={w} stroke-linecap="round" stroke-linejoin="round" opacity={op} />;
/** Matting: a wash that darkens one side of a piece. */
const matt = (k: string, d: string, op = 0.2) => <path key={k} d={d} fill="#0d1030" opacity={op} />;
/** A sleeve or a leg: a tube from joint to joint, leaded on both edges. */
const limb = (k: string, d: string, w: number, c: string) => <g key={k}><path d={d} fill="none" stroke={CAME} stroke-width={w + LW * 2} stroke-linecap="round" stroke-linejoin="round" /><path d={d} fill="none" stroke={c} stroke-width={w} stroke-linecap="round" stroke-linejoin="round" /></g>;
const hand = (k: string, x: number, y: number, skin: string, grip = false) => <g key={k}><ellipse cx={x} cy={y} rx={grip ? 10 : 9} ry={grip ? 9 : 10} fill={skin} stroke={CAME} stroke-width={LW * 0.8} />{grip ? trace('f', `M${x - 6},${y - 3} h12 M${x - 6},${y + 1.5} h12`, 1.1, 0.5) : trace('f', `M${x - 3},${y + 2} v6 M${x + 2},${y + 2} v6`, 1.1, 0.5)}</g>;
const star = (cx: number, cy: number, r: number, n = 8, inner = 0.42) => { let d = ''; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? r * inner : r; d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)} `; } return d + 'Z'; };

const ROBE = 'M-46,106 Q0,120 46,106 C56,150 52,200 46,238 C58,340 70,470 86,578 Q42,598 0,594 Q-42,598 -86,578 C-70,470 -58,340 -46,238 C-52,200 -56,150 -46,106 Z';
const TUNIC = 'M-46,106 Q0,120 46,106 C56,150 52,200 46,238 C54,300 62,360 68,404 Q0,424 -68,404 C-62,360 -54,300 -46,238 C-52,200 -56,150 -46,106 Z';
const CLOAK = 'M-54,100 C-90,114 -100,190 -103,300 C-106,420 -102,520 -112,588 Q0,604 112,588 C102,520 106,420 103,300 C100,190 90,114 54,100 Z';
const FACE = 'M-26,42 C-27,16 -14,7 0,7 C14,7 27,16 26,42 C26,58 19,74 8,82 C3,86 -3,86 -8,82 C-19,74 -26,58 -26,42 Z';

/** What a person wears and carries, by the sign they are drawn with. */
function dress(L: Look, fam: string, seed: number) {
  const k = L.kind, v = seed % 2;
  switch (k) {
    case 'crown': { const robe = pick(v ? [T.ruby, T.cobalt, T.emerald] : [T.cobalt, T.ruby, T.emerald], fam); return { robed: true, body: robe[0], cloak: pick([T.violet, T.ruby, T.cobalt, T.emerald], fam, robe[1])[0], trim: GOLD, sleeve: robe[0] }; }
    case 'sword': return { robed: false, body: WHITE, cloak: pick([T.ruby, T.cobalt, T.emerald], fam)[0], trim: GOLD, sleeve: STEEL, hose: T.steel[0] };
    case 'staff': { const robe = pick(v ? [T.cobalt, T.violet, T.murrey] : [T.violet, T.cobalt, T.teal], fam); return { robed: true, body: robe[0], cloak: pick([T.murrey, T.teal, T.slate, T.violet], fam, robe[1])[0], trim: GOLD2, sleeve: robe[0] }; }
    case 'sun': return { robed: true, body: WHITE, cloak: '', trim: GOLD, sleeve: WHITE, over: pick([T.gold, T.ruby, T.emerald], fam)[0] };
    case 'dagger': return { robed: false, body: pick([T.murrey, T.teal, T.brown], fam)[0], cloak: T.slate[0], trim: STEEL, sleeve: T.slate[0], hose: '#2b3140' };
    case 'bow': { const t = pick(v ? [T.emerald, T.olive, T.tan] : [T.olive, T.emerald, T.tan], fam); return { robed: false, body: t[0], cloak: pick([T.brown, T.olive], fam, t[1])[0], trim: T.tan[0], sleeve: t[0], hose: T.brown[0] }; }
    case 'coin': { const gown = pick(v ? [T.murrey, T.teal, T.cobalt] : [T.teal, T.ruby, T.violet], fam); return { robed: true, body: gown[0], cloak: '', trim: T.brown[0], sleeve: gown[0] }; }
    case 'hammer': { const t = pick([T.tan, T.teal, T.steel], fam); return { robed: false, body: t[0], cloak: '', trim: T.brown[0], sleeve: t[0], hose: pick([T.slate, T.brown], fam)[0] }; }
    default: { const robe = pick(v ? [T.teal, T.murrey, T.slate] : [T.sky, T.murrey, T.olive], fam); return { robed: true, body: robe[0], cloak: '', trim: WHITE, sleeve: robe[0] }; }
  }
}

/** A standing person in glass. Drawn with the top of the head at 0 and the feet at 600, about the upright axis. */
export function figure(L: Look, fam = '') {
  const seed = seedOf(L.name), k = L.captive ? 'captive' : L.kind, D = L.captive ? { robed: false, body: '#b9b29c', cloak: '', trim: '#8d8773', sleeve: '#b9b29c', hose: '#77705f' } as ReturnType<typeof dress> : dress(L, fam, seed);
  const skin = SKIN[L.race] || SKIN.marchfolk, hair = L.race === 'durn' && seed % 3 === 0 ? '#b5612f' : HAIR[seed % HAIR.length], style = (seed >>> 3) % 3;
  const beard = L.race === 'durn' || (L.race !== 'sylren' && (seed >>> 6) % 4 === 0), hooded = k === 'staff' || k === 'dagger';
  const boot = '#3b2a1e', out: Kids[] = [], body = D.body, shade = dim(body, 22);

  // ----- what hangs behind -----
  if (D.cloak) {
    out.push(piece('cloak', CLOAK, D.cloak));
    out.push(matt('cloak-m', 'M54,100 C90,114 100,190 103,300 C106,420 102,520 112,588 L60,596 C70,470 62,300 54,100 Z', 0.22));
    out.push(trace('cloak-f', 'M-78,170 C-86,300 -84,460 -92,586 M-64,250 C-70,380 -70,500 -74,592 M78,170 C86,300 84,460 92,586 M64,250 C70,380 70,500 74,592', 1.6, 0.55));
  }
  if (k === 'bow') {
    out.push(piece('quiver', 'M-74,128 L-52,60 L-34,66 L-54,134 Z', T.brown[0]));
    out.push(<g key="fletch">{[[-50, 58, -58, 26], [-43, 60, -46, 22], [-36, 64, -33, 30]].map(([x, y, tx, ty], i) => <path key={i} d={`M${x},${y} L${tx},${ty} l7,6 Z`} fill={i === 1 ? T.ruby[0] : WHITE} stroke={CAME} stroke-width="1.6" stroke-linejoin="round" />)}</g>);
  }

  // ----- legs or the foot of a robe -----
  if (D.robed) {
    out.push(piece('shoe-l', 'M-44,578 Q-48,598 -26,598 L-8,598 L-8,578 Z', boot), piece('shoe-r', 'M44,578 Q48,598 26,598 L8,598 L8,578 Z', boot));
    out.push(piece('robe', ROBE, body));
    out.push(piece('robe-2', 'M-59,350 Q0,368 59,350 C66,430 76,510 86,578 Q42,598 0,594 Q-42,598 -86,578 C-76,510 -66,430 -59,350 Z', dim(body, 9), { w: LW * 0.7 }));
    out.push(<path key="robe-h" d="M-30,130 C-34,240 -44,420 -58,570 L-36,580 C-28,420 -20,240 -16,130 Z" fill="#fff6d8" opacity="0.13" />);
    out.push(matt('robe-m', 'M8,112 Q30,114 46,106 C56,150 52,200 46,238 C58,340 70,470 86,578 Q60,590 34,594 C30,460 22,300 8,112 Z'));
    out.push(trace('robe-f', 'M-22,252 C-27,360 -38,480 -50,584 M-2,254 C0,380 -4,490 -8,592 M22,252 C28,360 40,480 54,582 M-36,330 C-40,420 -52,500 -66,560 M38,330 C42,420 56,500 70,556', 1.7, 0.6));
    out.push(<path key="hem" d="M-83,560 Q-42,580 0,576 Q42,580 83,560" fill="none" stroke={D.trim} stroke-width="7" opacity="0.92" />, trace('hem-t', 'M-84,553 Q-42,573 0,569 Q42,573 84,553', 1.2, 0.6));
  } else {
    const hose = D.hose || T.brown[0];
    out.push(piece('leg-l', 'M-40,392 L-5,398 L-8,524 L-36,524 Z', hose), piece('leg-r', 'M40,392 L5,398 L8,524 L36,524 Z', dim(hose, 14)));
    if (k === 'sword') out.push(trace('greave', 'M-30,420 h18 M-31,444 h20 M-32,468 h21 M-33,492 h23 M12,420 h18 M11,444 h20 M11,468 h21 M10,492 h23', 1.2, 0.45));
    out.push(piece('boot-l', 'M-38,502 L-6,502 L-6,578 Q-6,596 -22,596 L-54,596 Q-58,580 -40,572 Z', boot), piece('boot-r', 'M38,502 L6,502 L6,578 Q6,596 22,596 L54,596 Q58,580 40,572 Z', dim(boot, 16)));
    out.push(piece('tunic', TUNIC, body));
    out.push(matt('tunic-m', 'M8,112 Q30,114 46,106 C56,150 52,200 46,238 C54,300 62,360 68,404 Q44,414 24,416 C22,320 16,220 8,112 Z'));
    out.push(trace('tunic-f', 'M-20,252 C-24,310 -30,370 -36,410 M2,254 C2,320 0,370 -2,416 M24,252 C28,310 34,370 40,408', 1.6, 0.55));
    if (k === 'captive') out.push(trace('rags', 'M-66,402 l8,10 l8,-8 l9,10 l9,-9 l9,10 l9,-9 l10,9 l9,-9 l9,9 l9,-9 l9,8 l8,-9 l8,7', 1.6, 0.7));
    else out.push(<path key="hem" d="M-65,392 Q0,412 65,392" fill="none" stroke={D.trim} stroke-width="6" opacity="0.9" />);
  }
  // ----- what goes over the body -----
  if (k === 'sword') {
    // mail at the throat and the hem, and the house's colours on the breast
    out.push(piece('mail', 'M-46,106 Q0,120 46,106 L48,128 Q0,146 -48,128 Z', STEEL), trace('mail-t', 'M-40,116 q5,6 10,0 q5,6 10,0 q5,6 10,0 q5,6 10,0 q5,6 10,0 q5,6 10,0 q5,6 10,0 q5,6 10,0', 1.1, 0.5));
    out.push(<path key="blazon" d="M-22,150 H22 V186 C22,206 0,218 0,218 C0,218 -22,206 -22,186 Z" fill={L.glass} stroke={CAME} stroke-width={LW * 0.8} stroke-linejoin="round" />, <path key="blazon2" d="M0,150 H22 V186 C22,206 0,218 0,218 Z" fill={L.glass2} opacity="0.85" />);
  }
  if (k === 'sun') {
    // a chasuble over the alb, with its orphrey down the front
    out.push(piece('chas', 'M-46,106 Q0,120 46,106 C70,170 78,250 72,330 Q36,420 0,440 Q-36,420 -72,330 C-78,250 -70,170 -46,106 Z', D.over!));
    out.push(matt('chas-m', 'M8,114 Q30,114 46,106 C70,170 78,250 72,330 Q46,400 14,432 Z'));
    out.push(piece('orphrey', 'M-9,116 H9 V434 Q0,442 -9,434 Z', D.over === T.gold[0] ? WHITE : GOLD2, { w: LW * 0.7 }), trace('orph-t', 'M-9,170 h18 M-9,230 h18 M-9,290 h18 M-9,350 h18 M0,186 v28 M-7,200 h14 M0,246 v28 M-7,260 h14 M0,306 v28 M-7,320 h14', 1.3, 0.55));
  }
  if (k === 'hammer') out.push(piece('apron', 'M-26,128 H26 L40,372 Q0,388 -40,372 Z', T.brown[0]), trace('apron-t', 'M-26,128 L-40,106 M26,128 L40,106 M-30,250 Q0,260 30,250', 1.6, 0.6), piece('pocket', 'M-16,290 H16 V326 Q0,334 -16,326 Z', dim(T.brown[0], 18), { w: LW * 0.6 }));
  if (k === 'coin') out.push(piece('fur', 'M-20,110 L0,150 L20,110 L34,108 L10,250 H-10 L-34,108 Z', T.brown[0], { w: LW * 0.8 }), trace('fur-t', 'M-22,130 l5,4 M-17,160 l5,4 M-12,190 l5,4 M-9,220 l5,4 M22,130 l-5,4 M17,160 l-5,4 M12,190 l-5,4 M9,220 l-5,4', 1.6, 0.55));
  if (k !== 'sun' && k !== 'captive') {
    out.push(piece('belt', 'M-47,232 Q0,246 47,232 L48,247 Q0,261 -48,247 Z', k === 'crown' ? GOLD : boot, { w: LW * 0.8 }));
    out.push(<rect key="buckle" x="-6" y="237" width="12" height="15" rx="2" fill={GOLD2} stroke={CAME} stroke-width="2" />);
    if (k === 'coin' || k === 'dagger') out.push(piece('purse', 'M22,250 q-10,22 6,30 q18,-6 10,-30 Z', T.tan[0], { w: LW * 0.7 }), trace('purse-t', 'M24,258 h13', 1.2, 0.6));
    if (k === 'quill') out.push(piece('keys', 'M-30,250 a7,7 0 1 0 0.1,0 Z', GOLD2, { w: 2 }), trace('keys-t', 'M-30,264 v16 M-30,274 h5 M-30,280 h5', 2, 0.9));
  }
  if (k !== 'sun' && k !== 'sword' && k !== 'coin') out.push(trace('neck-t', 'M-15,108 L0,134 L15,108', 1.6, 0.6));

  // ----- arms, and what the hands hold -----
  const sl = D.sleeve, sld = dim(sl, 16), items: Kids[] = [], hands: Kids[] = [];
  // the staff arm reaches out to the right of the picture; the other arm carries something at the breast, or rests
  const out_r = 'M58,118 L84,196 L97,240', rest_l = 'M-58,118 L-74,200 L-66,270', breast_l = 'M-58,118 L-78,198 L-34,206', breast_r = 'M58,118 L78,198 L34,206', up_r = 'M58,118 L82,206 L70,178';
  let la = rest_l, ra = out_r, lh: [number, number, boolean] = [-65, 280, false], rh: [number, number, boolean] = [98, 246, true];
  switch (k) {
    case 'crown':
      items.push(piece('rod', 'M94,96 H102 V420 H94 Z', GOLD, { w: LW * 0.8 }), piece('fleur', 'M98,44 C108,60 110,72 104,84 C118,76 122,88 112,98 H84 C74,88 78,76 92,84 C86,72 88,60 98,44 Z', GOLD2, { w: LW * 0.8 }), trace('rod-t', 'M94,150 h8 M94,340 h8', 1.4, 0.7));
      la = breast_l; lh = [-28, 208, false];
      items.push(piece('orb', 'M-28,160 a24,24 0 1 0 0.1,0 Z', pick([T.cobalt, T.ruby], fam)[0]), <path key="orb-b" d="M-52,184 h48 M-28,160 v-16 M-36,150 h16" fill="none" stroke={GOLD2} stroke-width="5" />, <path key="orb-h" d="M-40,172 q4,-8 12,-9" fill="none" stroke="#fff" stroke-width="2.4" opacity="0.5" stroke-linecap="round" />);
      break;
    case 'sword':
      la = 'M-58,118 L-70,204 L-8,262'; ra = 'M58,118 L70,204 L8,262'; lh = [-8, 264, true]; rh = [8, 264, true];
      items.push(piece('blade', 'M-9,296 H9 L6,540 L0,574 L-6,540 Z', lit(STEEL, 30)), trace('fuller', 'M0,300 V548', 1.4, 0.45), matt('blade-m', 'M0,296 H9 L6,540 L0,574 Z', 0.16));
      items.push(piece('guard', 'M-36,284 H36 V297 H-36 Z', GOLD, { w: LW * 0.8 }), piece('grip', 'M-5,250 H5 V286 H-5 Z', boot, { w: 2 }), piece('pommel', 'M0,236 a9,9 0 1 0 0.1,0 Z', GOLD2, { w: LW * 0.8 }));
      break;
    case 'staff':
      items.push(piece('staff', 'M93,66 H103 V598 H93 Z', T.brown[0], { w: LW * 0.8 }), <circle key="halo" class="orb-halo" cx="98" cy="40" r="34" fill={GOLD2} opacity="0.35" />, piece('orb', star(98, 40, 26, 8, 0.5), GOLD2, { w: LW * 0.7 }), piece('orb2', 'M98,26 a14,14 0 1 0 0.1,0 Z', '#fff7dc', { w: 2 }));
      la = breast_l; lh = [-30, 212, false];
      items.push(piece('book', 'M-52,150 L0,158 L-4,222 L-56,214 Z', pick([T.ruby, T.emerald, T.cobalt], fam, 'violet', 'blue')[0]), trace('book-t', 'M-44,160 L-6,166 M-46,206 L-10,212', 1.6, 0.6), <path key="clasp" d="M-30,178 l8,9 l-8,9 l-8,-9 Z" fill={GOLD2} stroke={CAME} stroke-width="1.6" />);
      break;
    case 'sun':
      items.push(piece('staff', 'M94,84 H102 V598 H94 Z', GOLD, { w: LW * 0.8 }), <circle key="halo" class="orb-halo" cx="98" cy="44" r="40" fill={GOLD2} opacity="0.3" />, piece('rays', star(98, 44, 38, 12, 0.56), GOLD, { w: LW * 0.7 }), piece('disc', 'M98,24 a20,20 0 1 0 0.1,0 Z', GOLD2, { w: LW * 0.7 }), trace('disc-t', 'M98,32 a12,12 0 1 0 0.1,0 Z', 1.3, 0.5));
      la = breast_l; lh = [-26, 204, false];   // a hand laid on the breast
      break;
    case 'bow':
      ra = 'M58,118 L88,190 L116,236'; rh = [118, 240, true];
      items.push(<path key="bow0" d="M96,40 C140,130 140,350 96,440" fill="none" stroke={CAME} stroke-width="14" stroke-linecap="round" />, <path key="bow1" d="M96,40 C140,130 140,350 96,440" fill="none" stroke={T.tan[0]} stroke-width="7.5" stroke-linecap="round" />, <path key="string" d="M96,40 V440" stroke={WHITE} stroke-width="1.6" opacity="0.9" />);
      la = rest_l;
      break;
    case 'dagger':
      ra = up_r; rh = [66, 172, true];
      items.push(piece('dblade', 'M59,160 L66,84 L73,160 Z', lit(STEEL, 30), { w: LW * 0.8 }), trace('dfull', 'M66,100 V158', 1.2, 0.45), piece('dguard', 'M52,158 H80 V167 H52 Z', GOLD, { w: 2 }));
      la = 'M-58,118 L-70,196 L-40,236'; lh = [-36, 240, false];
      break;
    case 'coin':
      ra = up_r; rh = [68, 172, false];
      items.push(<circle key="chalo" class="orb-halo" cx="68" cy="146" r="24" fill={GOLD2} opacity="0.35" />, piece('coin', 'M68,130 a16,16 0 1 0 0.1,0 Z', GOLD2, { w: LW * 0.7 }), trace('coin-t', 'M68,136 a10,10 0 1 0 0.1,0 Z M68,141 v10', 1.3, 0.6));
      la = breast_l; lh = [-30, 214, false];
      items.push(piece('bag', 'M-50,222 C-62,196 -52,176 -36,170 L-40,158 H-16 L-20,170 C-4,176 4,198 -8,222 Z', T.tan[0]), trace('bag-t', 'M-38,170 h20', 2, 0.8));
      break;
    case 'hammer':
      items.push(piece('haft', 'M93,150 H103 V330 H93 Z', T.tan[0], { w: LW * 0.8 }), piece('head', 'M70,104 H126 V152 H70 Z', lit(T.brown[0], 14)), trace('head-t', 'M82,104 V152 M114,104 V152', 1.6, 0.5), matt('head-m', 'M98,104 H126 V152 H98 Z', 0.16));
      la = rest_l;
      break;
    case 'quill':
      ra = up_r; rh = [68, 174, false];
      items.push(piece('quill', 'M62,170 C52,130 62,84 92,52 C100,92 92,136 72,174 Z', WHITE, { w: LW * 0.7 }), trace('quill-t', 'M66,170 C68,130 76,94 90,60 M70,140 l-9,-6 M74,120 l-10,-8 M79,100 l-9,-9 M76,150 l9,-4 M81,128 l8,-3', 1.2, 0.55));
      la = breast_l; lh = [-28, 214, false];
      items.push(piece('ledger', 'M-58,146 L4,154 L0,226 L-62,218 Z', pick([T.ruby, T.brown, T.emerald], fam, 'blue')[0]), piece('page', 'M-52,154 L-2,160 L-5,216 L-55,210 Z', WHITE, { w: 1.6 }), trace('page-t', 'M-46,168 l38,5 M-47,180 l38,5 M-48,192 l38,5 M-49,203 l30,4', 1.1, 0.45));
      break;
    case 'captive':
      la = 'M-58,118 L-66,200 L-12,262'; ra = 'M58,118 L66,200 L12,262'; lh = [-12, 266, false]; rh = [12, 266, false];
      break;
  }
  out.push(limb('arm-l', la, 25, sl), limb('arm-r', ra, 25, sld));
  if (k === 'sword') out.push(trace('arm-mail', 'M-66,150 h14 M-68,176 h14 M66,150 h-14 M68,176 h-14', 1.2, 0.45));
  out.push(...items);
  hands.push(hand('hl', lh[0], lh[1], skin, lh[2]), hand('hr', rh[0], rh[1], dim(skin, 6), rh[2]));
  out.push(...hands);
  if (k === 'captive') out.push(<path key="chain" d="M-22,270 Q0,292 22,270" fill="none" stroke={CAME} stroke-width="5" stroke-dasharray="5 4" />, <rect key="m1" x="-24" y="254" width="12" height="9" rx="2" fill={STEEL} stroke={CAME} stroke-width="2" />, <rect key="m2" x="12" y="254" width="12" height="9" rx="2" fill={STEEL} stroke={CAME} stroke-width="2" />);

  // ----- the shoulders: a mantle's collar, ermine for the head of the house, a hood for those who go hooded -----
  if (k === 'crown') {
    out.push(piece('ermine', 'M-70,116 C-56,92 -24,96 0,110 C24,96 56,92 70,116 C76,136 72,158 64,170 Q0,150 -64,170 C-72,158 -76,136 -70,116 Z', WHITE));
    out.push(<g key="spots" fill={CAME}>{[[-52, 128], [-34, 142], [-58, 152], [-18, 126], [52, 128], [34, 142], [58, 152], [18, 126], [0, 138], [-44, 110], [44, 110]].map(([x, y], i) => <path key={i} d={`M${x},${y - 5} l3,8 l-3,3 l-3,-3 Z`} />)}</g>);
    out.push(piece('brooch', 'M0,104 a8,8 0 1 0 0.1,0 Z', GOLD2, { w: 2 }));
  } else if (D.cloak && !hooded) {
    out.push(piece('collar', 'M-70,118 C-54,94 -22,98 0,112 C22,98 54,94 70,118 C62,134 42,138 26,130 L0,120 L-26,130 C-42,138 -62,134 -70,118 Z', lit(D.cloak, 10)));
    out.push(piece('brooch', 'M0,108 a7,7 0 1 0 0.1,0 Z', GOLD2, { w: 2 }));
  }

  // ----- the head -----
  const head: Kids[] = [];
  head.push(piece('neck', 'M-11,72 L-13,106 Q0,118 13,106 L11,72 Z', dim(skin, 14), { w: LW * 0.7 }));
  if (!hooded && k !== 'sword') head.push(piece('hair-b', style === 0 ? 'M-30,40 C-33,-2 33,-2 30,40 L31,58 Q28,66 22,62 L20,40 L-20,40 L-22,62 Q-28,66 -31,58 Z' : style === 1 ? 'M-31,40 C-34,-3 34,-3 31,40 L35,86 Q32,100 21,98 L19,60 L-19,60 L-21,98 Q-32,100 -35,86 Z' : 'M-31,40 C-34,-3 34,-3 31,40 C36,70 40,100 36,128 Q28,136 20,128 L18,60 L-18,60 L-20,128 Q-28,136 -36,128 C-40,100 -36,70 -31,40 Z', hair));
  if (L.race === 'sylren') head.push(piece('ear-l', 'M-25,40 L-40,22 L-27,52 Z', skin, { w: 2 }), piece('ear-r', 'M25,40 L40,22 L27,52 Z', skin, { w: 2 }));
  head.push(piece('face', FACE, skin, { w: LW * 0.8 }));
  head.push(matt('face-m', 'M4,8 C16,8 27,18 26,42 C26,58 19,74 8,82 C6,84 3,85 1,85 C12,70 16,50 14,30 C13,20 9,12 4,8 Z', 0.12));
  // the face, painted on the glass
  head.push(<g key="feat" fill="none" stroke={TRACE} stroke-linecap="round" stroke-linejoin="round">
    <path d="M-19,35 Q-12,30 -5,34 M5,34 Q12,30 19,35" stroke-width="2" opacity="0.8" />
    <path d="M-18,43 Q-12,38 -6,43 M6,43 Q12,38 18,43" stroke-width="2" opacity="0.9" />
    <path d="M-17,44 Q-12,47 -7,44 M7,44 Q12,47 17,44" stroke-width="1" opacity="0.55" />
    <path d="M3,36 L2,56 Q2,61 -3,60 M5,59 q1,2 -1,3" stroke-width="1.4" opacity="0.65" />
    {!beard && <path d="M-7,69 Q0,72 7,69 M-3,74 Q0,75.4 3,74" stroke-width="1.5" opacity="0.7" />}
  </g>);
  head.push(<g key="eyes" fill={TRACE}><circle cx="-12" cy="42.6" r="2.5" /><circle cx="12" cy="42.6" r="2.5" /></g>);
  if (L.race === 'orrok') head.push(<path key="tusk" d="M-8,72 l2,-8 l2,8 Z M4,72 l2,-8 l2,8 Z" fill={WHITE} stroke={CAME} stroke-width="1.2" stroke-linejoin="round" />);
  if (beard) {
    head.push(piece('beard', L.race === 'durn' ? 'M-25,54 C-24,80 -20,108 0,138 C20,108 24,80 25,54 C16,66 8,64 0,62 C-8,64 -16,66 -25,54 Z' : 'M-24,58 C-22,74 -16,90 0,98 C16,90 22,74 24,58 C16,68 8,66 0,65 C-8,66 -16,68 -24,58 Z', hair, { w: LW * 0.7 }));
    head.push(trace('beard-t', L.race === 'durn' ? 'M-8,66 Q0,70 8,66 M-12,80 C-10,100 -6,114 0,128 M12,80 C10,100 6,114 0,128 M0,76 V120' : 'M-7,68 Q0,71 7,68 M-10,76 Q-6,86 0,92 M10,76 Q6,86 0,92', 1.3, 0.55));
  }
  if (!hooded && k !== 'sword') {
    head.push(piece('hair-f', (seed >>> 9) % 2 ? 'M-27,40 C-29,12 -13,3 0,3 C13,3 29,12 27,40 C23,26 12,19 0,21 C-12,19 -23,26 -27,40 Z' : 'M-27,40 C-29,12 -13,3 0,3 C13,3 29,12 27,40 C24,26 14,16 0,12 C-14,16 -24,26 -27,40 Z', hair, { w: LW * 0.7 }));
    head.push(trace('hair-t', 'M-18,12 Q-22,20 -23,30 M-8,6 Q-12,12 -13,19 M8,6 Q12,12 13,19 M18,12 Q22,20 23,30', 1.2, 0.5));
  }
  if (L.wounds >= 50) head.push(piece('band', 'M-27,22 Q0,10 27,22 L27,32 Q0,20 -27,32 Z', WHITE, { w: 2 }), <circle key="blood" cx="14" cy="22" r="3" fill={T.ruby[0]} opacity="0.85" />);
  switch (k) {
    case 'crown': head.push(piece('crown', 'M-27,22 L-31,-10 L-18,4 L-9,-18 L0,2 L9,-18 L18,4 L31,-10 L27,22 Q0,10 -27,22 Z', GOLD2), trace('crown-t', 'M-27,13 Q0,1 27,13', 1.4, 0.6), <g key="gems">{[[-18, 12, T.ruby[0]], [0, 8, T.cobalt[0]], [18, 12, T.ruby[0]]].map(([x, y, c], i) => <circle key={i} cx={x} cy={y} r="3.2" fill={c as string} stroke={CAME} stroke-width="1.2" />)}</g>); break;
    case 'sword':
      head.push(piece('coif', 'M-33,56 C-38,4 -18,-10 0,-10 C18,-10 38,4 33,56 L42,100 Q0,124 -42,100 Z M-22,38 Q0,26 22,38 L20,62 Q12,80 0,86 Q-12,80 -20,62 Z', STEEL, { rule: 'evenodd' }));
      head.push(trace('coif-t', 'M-34,74 q6,7 12,0 M22,74 q6,7 12,0 M-38,92 q6,7 12,0 q6,7 12,0 q6,7 12,0 q6,7 12,0 q6,7 12,0 q6,7 12,0', 1.1, 0.5));
      head.push(piece('helm', 'M-33,34 C-36,0 -18,-14 0,-14 C18,-14 36,0 33,34 Q0,20 -33,34 Z', lit(STEEL, 28)), piece('brow', 'M-33,34 Q0,20 33,34 L32,42 Q0,28 -32,42 Z', GOLD, { w: 2 }), trace('helm-t', 'M0,-14 V24', 1.6, 0.5), matt('helm-m', 'M4,-14 C20,-12 36,0 33,34 Q20,28 8,26 Z', 0.16));
      break;
    case 'staff': case 'dagger':
      head.push(piece('hood', 'M-36,64 C-44,8 -22,-16 0,-16 C22,-16 44,8 36,64 C52,82 68,98 72,118 C52,136 22,134 0,124 C-22,134 -52,136 -72,118 C-68,98 -52,82 -36,64 Z M-23,42 C-23,19 -11,11 0,11 C11,11 23,19 23,42 C23,62 14,80 0,88 C-14,80 -23,62 -23,42 Z', D.cloak, { rule: 'evenodd' }));
      head.push(matt('hood-m', 'M6,-16 C24,-14 44,8 36,64 C52,82 68,98 72,118 C56,132 34,134 14,128 C40,100 30,40 6,-16 Z', 0.2), trace('hood-t', 'M-46,92 Q-30,112 -8,118 M46,92 Q30,112 8,118', 1.5, 0.55));
      if (k === 'dagger') head.push(matt('hood-s', 'M-23,40 C-23,19 -11,11 0,11 C11,11 23,19 23,40 Q0,30 -23,40 Z', 0.34));
      else head.push(<g key="stars" fill={GOLD2}>{[[-30, 30], [30, 12], [-48, 104], [50, 110], [0, -6]].map(([x, y], i) => <path key={i} d={star(x, y, 4.4, 4, 0.4)} />)}</g>);
      break;
    case 'bow': head.push(piece('cap', 'M-30,26 C-32,0 -14,-12 0,-12 C14,-12 32,0 30,26 Q0,12 -30,26 Z', T.olive[0]), piece('brim', 'M-34,28 Q0,10 34,28 L30,38 Q0,22 -30,38 Z', dim(T.olive[0], 20), { w: 2 }), piece('feather', 'M16,-4 C26,-36 40,-48 54,-46 C50,-30 38,-12 24,6 Z', T.ruby[0], { w: 2 }), trace('feather-t', 'M20,0 C28,-22 38,-36 50,-44', 1.2, 0.6)); break;
    case 'sun': head.push(piece('circlet', 'M-27,26 Q0,13 27,26 L27,34 Q0,21 -27,34 Z', GOLD2, { w: 2 }), piece('sunlet', star(0, 16, 9, 8, 0.6), GOLD, { w: 1.6 })); break;
    case 'coin': head.push(piece('hat', 'M-38,26 C-44,0 -20,-16 4,-16 C30,-16 46,-2 38,22 C24,12 -8,10 -38,26 Z', pick([T.cobalt, T.emerald, T.ruby], fam, 'red')[0]), piece('tail', 'M34,16 C50,30 50,74 40,104 L30,98 C38,72 36,44 26,26 Z', pick([T.cobalt, T.emerald, T.ruby], fam, 'red')[0], { w: 2.4 }), <circle key="jewel" cx="-8" cy="4" r="4" fill={GOLD2} stroke={CAME} stroke-width="1.4" />); break;
    case 'hammer': head.push(piece('cap', 'M-29,34 C-33,2 -14,-8 0,-8 C14,-8 33,2 29,34 Q0,16 -29,34 Z', T.brown[0]), trace('cap-t', 'M0,-8 V22', 1.4, 0.5)); break;
    case 'quill': head.push(piece('cap', 'M-30,28 C-33,2 -14,-10 0,-10 C14,-10 33,2 30,28 Q0,14 -30,28 Z', pick([T.ruby, T.murrey, T.slate], fam)[0]), piece('lap-l', 'M-30,28 L-35,64 L-26,62 L-24,30 Z', pick([T.ruby, T.murrey, T.slate], fam)[0], { w: 2 }), piece('lap-r', 'M30,28 L35,64 L26,62 L24,30 Z', pick([T.ruby, T.murrey, T.slate], fam)[0], { w: 2 }), <circle key="btn" cx="0" cy="-10" r="3.4" fill={GOLD2} stroke={CAME} stroke-width="1.4" />); break;
  }
  out.push(<g key="head" class="glass-head">{head}</g>);
  if (L.wounds > 0 && L.wounds < 50) out.push(piece('sling', 'M-70,150 L-52,144 L-50,166 L-68,172 Z', WHITE, { w: 2 }));
  return out;
}

/** How wide and tall a people stands beside the Marchfolk. */
export const buildOf = (race: string) => BUILD[race] || BUILD.marchfolk;

// ---------- the window ----------
const LANCET = 'M50,852 V330 A360,360 0 0 1 230,18.2 A360,360 0 0 1 410,330 V852 Z';
const INNER = 'M72,830 V330 A338,338 0 0 1 230,43.9 A338,338 0 0 1 388,330 V830 Z';
const ARCH = 'M98,270 A160,160 0 0 1 230,112.5 A160,160 0 0 1 362,270';
let uid = 0;

/** A character's window. `acts` and `free` set candles on the ledge beneath it; `arms` go in the light at the top. */
export function Lancet(p: { look: Look; arms?: Kids; acts?: number; free?: number; place?: 'hall' | 'camp' | 'cell'; label: string; bare?: boolean }) {
  const L = p.look, Wd = windowOf(L), id = `gw${++uid}`, [bx, by] = buildOf(L.race), seed = seedOf(L.name), dark = !!L.captive;
  const acts = p.acts ?? 0, free = p.free ?? 0, place = p.place || 'hall';
  // the quarries of the field: a tile of diamonds, each a shade off its neighbours
  const QW = 34, QH = 52, quarries: Kids[] = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) for (const o of [0, 1]) {
    const cx = i * QW + (o ? QW / 2 : 0), cy = j * QH + (o ? QH / 2 : 0), r = rnd(seed, i * 31 + j * 7 + o * 3);
    quarries.push(<path key={`${i}.${j}.${o}`} d={`M${cx},${cy - QH / 2} L${cx + QW / 2},${cy} L${cx},${cy + QH / 2} L${cx - QW / 2},${cy} Z`} fill={r > 0.72 ? Wd.field2 : r < 0.2 ? dim(Wd.field, 10) : lit(Wd.field, r * 10)} />);
  }
  const cracks = L.wounds > 0 ? Math.min(4, 1 + Math.floor(L.wounds / 25)) : 0, tilt = (rnd(seed, 5) - 0.5) * 7;
  return (
    <svg class={`${p.bare ? 'glass-win' : 'city-pic'} glass ${dark ? 'held' : ''}`} viewBox="0 0 460 1000" preserveAspectRatio="xMidYMid meet" role="img" aria-label={p.label}>
      <defs>
        <clipPath id={`${id}c`}><path d={LANCET} /></clipPath>
        <clipPath id={`${id}i`}><path d={INNER} /></clipPath>
        <pattern id={`${id}q`} width={QW * 4} height={QH * 4} patternUnits="userSpaceOnUse" x="62" y="20">
          <rect width={QW * 4} height={QH * 4} fill={Wd.field} />{quarries}
          <path d={Array.from({ length: 9 }, (_, n) => `M${(n - 4) * QW},0 l${4 * QW},${4 * QH} M${(n + 0) * QW},0 l${-4 * QW},${4 * QH}`).join(' ')} stroke={CAME} stroke-width="1.7" opacity="0.8" />
        </pattern>
        <radialGradient id={`${id}l`} cx="0.5" cy="0.36" r="0.62"><stop offset="0" stop-color="#fff6d8" stop-opacity="0.3" /><stop offset="0.55" stop-color="#fff6d8" stop-opacity="0.06" /><stop offset="1" stop-color="#0d1030" stop-opacity="0.34" /></radialGradient>
        <radialGradient id={`${id}w`} cx="0.5" cy="0.46" r="0.6"><stop offset="0" stop-color={lit(Wd.field, 30)} stop-opacity="0.26" /><stop offset="1" stop-color={Wd.field} stop-opacity="0" /></radialGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a3b47" /><stop offset="0.5" stop-color="#63636d" /><stop offset="1" stop-color="#2c2d38" /></linearGradient>
        <filter id={`${id}n`} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.011 0.07" numOctaves="2" seed={seed % 97} /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0.9 0.5 0 0 -0.5" /></filter>
        <filter id={`${id}b`} x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="22" /></filter>
      </defs>
      {/* the wall, and the light the window throws on it */}
      {!p.bare && <rect x="-3000" y="-3000" width="7000" height="7000" class="glass-wall" />}
      {!p.bare && <g class="glass-courses" pointer-events="none">{Array.from({ length: 14 }, (_, r) => <path key={r} d={`M-900,${30 + r * 76} H1400 ${Array.from({ length: 12 }, (_, c) => `M${-880 + c * 190 + (r % 2) * 95},${30 + r * 76} v76`).join(' ')}`} />)}</g>}
      <ellipse cx="230" cy="450" rx="330" ry="560" fill={`url(#${id}w)`} />
      <g filter={`url(#${id}b)`} opacity={dark ? 0.16 : 0.42} pointer-events="none"><ellipse cx="230" cy="905" rx="170" ry="30" fill={lit(Wd.field, 20)} /><ellipse cx="150" cy="925" rx="60" ry="16" fill={Wd.b1} /><ellipse cx="320" cy="920" rx="60" ry="16" fill={GOLD2} /></g>

      {/* the glass */}
      <g clip-path={`url(#${id}c)`}>
        <rect x="40" y="0" width="380" height="870" fill={Wd.b1} />
        <path d={LANCET} fill="none" stroke={Wd.b2} stroke-width="46" stroke-dasharray="27 27" />
        <path d={LANCET} fill="none" stroke={CAME} stroke-width="46" stroke-dasharray="2.6 24.4" stroke-dashoffset="1.3" opacity="0.9" />
        <path d={INNER} fill={`url(#${id}q)`} stroke={CAME} stroke-width="4" />
        <g clip-path={`url(#${id}i)`}>
          {/* the canopy: two shafts and an arch, with the house's arms in the light above it */}
          <path d={`${ARCH} V40 H98 Z`} fill={dim(Wd.field, 30)} opacity="0.5" />
          <path d={ARCH} fill="none" stroke={CAME} stroke-width="21" /><path d={ARCH} fill="none" stroke={WHITE} stroke-width="14" /><path d={ARCH} fill="none" stroke={GOLD2} stroke-width="5" stroke-dasharray="3 13" opacity="0.9" />
          {[84, 360].map(x => <g key={x}><rect x={x} y="270" width="16" height="500" fill={WHITE} stroke={CAME} stroke-width="3" /><rect x={x - 5} y="258" width="26" height="16" fill={GOLD2} stroke={CAME} stroke-width="3" /><path d={`M${x + 8},278 V770`} stroke={TRACE} stroke-width="1.2" opacity="0.35" /><rect x={x + 9} y="274" width="7" height="496" fill="#0d1030" opacity="0.14" /></g>)}
          {p.arms && <g><circle cx="230" cy="76" r="27" fill={GOLD2} stroke={CAME} stroke-width="3.4" /><circle cx="230" cy="76" r="20.5" fill={dim(Wd.field, 46)} stroke={CAME} stroke-width="2.2" /><g transform="translate(215 61)">{p.arms}</g></g>}
          {/* what they stand on says where they are: the tiles of a hall, the grass of a camp, the flags of a cell */}
          {place === 'hall' && <g stroke={CAME} stroke-width="2.4">
            {Array.from({ length: 11 }, (_, i) => <path key={i} d={`M${72 + i * 29},786 l14.5,-17 l14.5,17 l-14.5,17 Z`} fill={i % 2 ? WHITE : dim(Wd.b1 === WHITE ? Wd.b2 : Wd.b1, 30)} />)}
            <path d="M72,769 H388 M72,803 H388" fill="none" stroke-width="3" /><rect x="72" y="803" width="316" height="27" fill={dim(Wd.field, 40)} />
            {Array.from({ length: 8 }, (_, i) => <circle key={'s' + i} cx={92 + i * 39.4} cy="816.500" r="3.4" fill={GOLD2} stroke-width="1.2" />)}
          </g>}
          {place === 'camp' && <g>
            <path d="M72,830 V778 Q150,752 230,768 Q310,752 388,778 V830 Z" fill={T.emerald[0]} stroke={CAME} stroke-width="3" /><path d="M72,830 V806 Q230,786 388,806 V830 Z" fill={dim(T.emerald[0], 18)} stroke={CAME} stroke-width="2.2" />
            {[[112, 796], [164, 812], [300, 814], [350, 794], [262, 800]].map(([x, y], i) => <path key={i} d={star(x, y, 5.5, 5, 0.5)} fill={i % 2 ? WHITE : GOLD2} stroke={CAME} stroke-width="1" />)}
            {trace('grass', 'M132,790 l3,-9 l3,9 M196,804 l3,-9 l3,9 M324,800 l3,-9 l3,9 M98,814 l3,-9 l3,9', 1.4, 0.6)}
          </g>}
          {place === 'cell' && <g>
            <rect x="72" y="769" width="316" height="61" fill="#6f7482" stroke={CAME} stroke-width="3" /><path d="M72,800 H388 M130,769 V800 M210,769 V800 M300,769 V800 M100,800 V830 M176,800 V830 M258,800 V830 M340,800 V830" stroke={CAME} stroke-width="2.2" />
            <path d="M96,779 q30,-12 60,-2 l-8,14 q-26,-6 -46,2 Z" fill={T.amber[0]} stroke={CAME} stroke-width="2" opacity="0.9" />
          </g>}
          {/* the person */}
          <g transform={`translate(230 792) scale(${bx.toFixed(3)} ${by.toFixed(3)}) translate(0 -600)`}><g class="glass-tilt" style={`--tilt:${tilt.toFixed(1)}deg`}>{figure(L, Wd.fam)}</g></g>
          {cracks > 0 && <g fill="none" stroke="#fff8e6" stroke-width="1.3" opacity="0.75" stroke-linejoin="bevel">{Array.from({ length: cracks }, (_, i) => { const x = 110 + rnd(seed, 40 + i) * 240, y = 300 + rnd(seed, 50 + i) * 380; return <path key={i} d={`M${x.toFixed(0)},${y.toFixed(0)} l${(18 - rnd(seed, 60 + i) * 36).toFixed(0)},22 l14,10 l${(10 - rnd(seed, 70 + i) * 30).toFixed(0)},26 M${x.toFixed(0)},${(y + 22).toFixed(0)} l-16,12 l-4,18`} />; })}</g>}
        </g>
        {/* light in the glass, and the streaks of how it was blown */}
        <rect x="40" y="0" width="380" height="870" filter={`url(#${id}n)`} style="mix-blend-mode:soft-light" opacity="0.55" pointer-events="none" />
        <rect x="40" y="0" width="380" height="870" fill={`url(#${id}l)`} pointer-events="none" />
        {dark && <g pointer-events="none"><rect x="40" y="0" width="380" height="870" fill="#0b0d15" opacity="0.42" />{[110, 170, 230, 290, 350].map(x => <path key={x} d={`M${x},0 V870`} stroke="#07080d" stroke-width="9" />)}{[230, 440, 650].map(y => <path key={y} d={`M40,${y} H420`} stroke="#07080d" stroke-width="9" />)}</g>}
      </g>
      {/* the stone the window is set in */}
      <path d={LANCET} fill="none" stroke={`url(#${id}s)`} stroke-width="16" /><path d={LANCET} fill="none" stroke={CAME} stroke-width="3" /><path d="M36,860 V330 A374,374 0 0 1 230,2 A374,374 0 0 1 424,330 V860 Z" fill="none" stroke="#000" stroke-width="2" opacity="0.5" />
      {/* a ledge under the window, with a candle for each action: lit while the action is still free */}
      {acts > 0 && <g>
        <path d={`M${230 - acts * 22 - 26},956 H${230 + acts * 22 + 26} l-10,14 H${230 - acts * 22 - 16} Z`} class="glass-sill" /><path d={`M${230 - acts * 22 - 26},956 H${230 + acts * 22 + 26}`} stroke="#fff" stroke-width="1.2" opacity="0.14" />
        {Array.from({ length: acts }, (_, i) => { const x = 230 + (i - (acts - 1) / 2) * 44, on = i < free, h = on ? 40 : 16, y = 956; return (
          <g key={i}>
            {on && <circle class="ember" cx={x} cy={y - h - 14} r="21" fill={GOLD2} opacity="0.2" />}
            <rect x={x - 6} y={y - h} width="12" height={h} rx="1.5" fill={on ? '#f3ead2' : '#77746c'} stroke={CAME} stroke-width="1.6" />
            <path d={`M${x},${y - h} v-5`} stroke={CAME} stroke-width="1.4" />
            {on && <g class="flame" style={`animation-delay:${-i * 0.23}s`}><path d={`M${x - 5.5},${y - h - 5} Q${x - 8},${y - h - 16} ${x},${y - h - 29} Q${x + 8},${y - h - 16} ${x + 5.5},${y - h - 5} Z`} fill="#f08a24" /><path d={`M${x - 2.6},${y - h - 5} Q${x - 3.8},${y - h - 12} ${x},${y - h - 19} Q${x + 3.8},${y - h - 12} ${x + 2.6},${y - h - 5} Z`} fill="#ffe9a8" /></g>}
          </g>); })}
      </g>}
    </svg>
  );
}

let busts = 0;
/** The head and shoulders of a person in a roundel of glass: a face to put beside what they say. */
export function Bust(p: { look: Look; size?: number; title?: string }) {
  const s = p.size ?? 34, L = p.look, Wd = windowOf(L), id = `bu${++busts}`, [bx, by] = buildOf(L.race);
  return (
    <svg class="bust" width={s} height={s} viewBox="-50 -50 100 100" role="img" aria-label={p.title || L.name}>
      {p.title && <title>{p.title}</title>}
      <defs><clipPath id={id}><circle r="44" /></clipPath></defs>
      <circle r="50" fill={CAME} /><circle r="44" fill={Wd.field} />
      <g clip-path={`url(#${id})`}><g transform={`translate(0 -48) scale(${(1.08 * bx).toFixed(3)} ${(1.08 * by).toFixed(3)})`}>{figure(L, Wd.fam)}</g></g>
      <circle r="44" fill="none" stroke={CAME} stroke-width="2" opacity="0.6" />
    </svg>
  );
}
