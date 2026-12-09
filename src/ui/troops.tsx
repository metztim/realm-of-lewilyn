import { INK, V, makeIso, tone, type Kids } from './iso';

// Soldiers in ranks, as the battle and the muster both draw them: one figure for so many men, riders on
// their horses, beasts on all fours, and the fallen left where they stood.

export const S = 1.7;
/** Ground at the size of a soldier, measured from where a company stands. */
export const J = makeIso(0, 0, S);
const f1 = (n: number) => n.toFixed(1);

export interface Arms { horse: boolean; bow: boolean; spear: boolean; beast: boolean }
/** What a company carries, read from the name of its soldiers. */
export const armsOf = (what: string): Arms => ({ horse: /riders|knights/i.test(what), bow: /archers|wardens|outlaws/i.test(what), spear: /spearmen|militia|riders/i.test(what), beast: /bears|wolves|serpents|harpies/i.test(what) });

/** A horse or a beast, seen from behind when it faces up the field and from the front when it faces down. */
export function mount(x: number, y: number, up: boolean, n: number, wild = false) {
  const coat = wild ? tone(V('door'), n % 2 ? 0 : 22) : tone(V('wood'), n % 3 ? -6 : 22), w = wild ? 3.4 : 2.7;
  const head = <g key="h"><ellipse cx={f1(x)} cy={f1(y - (up ? 9.6 : 3) * S)} rx={(wild ? 2.3 : 1.7) * S} ry={2.3 * S} fill={coat} stroke={INK} stroke-width="0.8" />{wild && [-1, 1].map(a => <path key={a} d={`M${f1(x + a * 1.5 * S)},${f1(y - (up ? 11.4 : 4.8) * S)} l${f1(a * 1.3 * S)},${f1(-1.9 * S)} l${f1(-a * 0.2 * S)},${f1(2.2 * S)} Z`} fill={coat} stroke={INK} stroke-width="0.7" stroke-linejoin="round" />)}</g>;
  return (
    <g key="horse">
      <ellipse cx={f1(x + 3)} cy={f1(y)} rx={(w + 2.7) * S} ry={2.4 * S} fill={V('shade')} opacity="0.22" />
      {[-1.9, 1.9].map(a => <path key={a} d={`M${f1(x + a * S)},${f1(y - 2.6 * S)} V${f1(y)}`} stroke={INK} stroke-width="1.5" stroke-linecap="round" />)}
      {up && head}
      <rect x={f1(x - w * S)} y={f1(y - 8.4 * S)} width={2 * w * S} height={6.2 * S} rx={2.4 * S} fill={coat} stroke={INK} stroke-width="0.8" />
      <path d={`M${f1(x)},${f1(y - 8.2 * S)} h${f1(0.3 * S)} a${2.4 * S},${2.4 * S} 0 0 1 ${2.4 * S},${2.4 * S} v${1.4 * S} a${2.4 * S},${2.4 * S} 0 0 1 ${-2.4 * S},${2.4 * S} h${f1(-0.3 * S)} Z`} fill={V('shade')} opacity="0.2" />
      {!up && head}
    </g>
  );
}

/** A company in ranks about its own middle. `up` faces it up the picture, so its ranks fall away below. */
export function ranks(p: { full: number; alive: number; glass: string; up: boolean; fight?: boolean; what: string }) {
  const A = armsOf(p.what), cols = Math.min(6, p.full), rows = Math.ceil(p.full / 6), back = p.up ? 1 : -1, big = A.horse || A.beast, CW = big ? 22 : 19, RH = big ? 19 : 14, figs: [number, Kids][] = [];
  for (let i = 0; i < p.full; i++) {
    const r = Math.floor(i / 6), k = i % 6, x = (k - (cols - 1) / 2) * CW, y = back * r * RH, [wx, wy] = J.world(x, y);
    figs.push([y + k * 0.01, i >= p.alive
      ? <ellipse key={i} cx={f1(x)} cy={f1(y - 1)} rx="6.4" ry="2.8" fill={p.glass} stroke={INK} stroke-width="0.6" opacity="0.42" />
      : A.beast ? <g key={i} class={p.fight ? 'bob' : undefined} style={`animation-delay:${-((i * 0.41) % 1.6)}s`}>{mount(x, y, p.up, i, true)}</g>
        : (
          <g key={i}>
            {A.horse && mount(x, y, p.up, i)}
            {J.man('m', wx, wy, p.glass, { spear: A.spear, z: A.horse ? 6.6 : 0, s: A.horse ? 0.92 : 1, bob: p.fight, n: i })}
            {A.bow && <path d={`M${f1(x + 4.6 * S)},${f1(y - 10.5 * S)} q${4.2 * S},${4.4 * S} 0,${8.8 * S}`} fill="none" stroke={INK} stroke-width="1.2" />}
          </g>)]);
  }
  return { figs: figs.sort((a, b) => a[0] - b[0]).map(x => x[1]), rows, cols, CW, RH, tall: (big ? 34 : 26), width: cols * CW };
}

/** A wall seen face on, across the picture: its foot at `y`, a gate in the middle, towers at the ends if it is of stone. */
export function rampart(G: ReturnType<typeof makeIso>, x0: number, len: number, y: number, lv: number, flag: string) {
  const hW = (9 + lv * 3.4) * S, stoneW = lv >= 2, wc = stoneW ? V('stone') : tone(V('wood'), 8), mid = x0 + len / 2;
  return (
    <g>
      <rect x={x0 - 6} y={y - 3} width={len + 12} height="9" rx="4" fill={V('shade')} opacity="0.22" />
      <rect x={x0} y={y - hW - 9} width={len} height="9" fill={tone(wc, 24)} stroke={INK} stroke-width="0.8" />
      <rect x={x0} y={y - hW} width={len} height={hW} fill={tone(wc, -4)} stroke={INK} stroke-width="0.8" />
      {stoneW
        ? <>{Array.from({ length: Math.floor(hW / 7) }, (_, i) => <path key={'c' + i} d={`M${x0},${f1(y - (i + 1) * 7)} h${len}`} stroke={INK} stroke-width="0.7" opacity="0.2" />)}{Array.from({ length: Math.floor(len / 17) }, (_, i) => <rect key={'m' + i} x={x0 + 3 + i * 17} y={y - hW - 6} width="9" height="6" fill={tone(wc, 6)} stroke={INK} stroke-width="0.8" />)}</>
        : Array.from({ length: Math.floor(len / 9) }, (_, i) => <path key={'p' + i} d={`M${x0 + 9 + i * 9},${f1(y - hW)} V${y}`} stroke={INK} stroke-width="0.7" opacity="0.28" />)}
      {stoneW && [x0 - 4, x0 + len + 4].map(x => { const [wx, wy] = G.world(x, y + 6); return G.tower('t' + x, wx - 13, wy - 13, 26, hW + 16, V('stone')); })}
      <rect x={mid - 34} y={y - hW - 20} width="68" height={hW + 24} fill={tone(wc, -4)} stroke={INK} stroke-width="0.8" />
      <rect x={mid - 34} y={y - hW - 30} width="68" height="10" fill={tone(wc, 24)} stroke={INK} stroke-width="0.8" />
      {stoneW && [0, 1, 2, 3].map(i => <rect key={'g' + i} x={mid - 31 + i * 17.6} y={y - hW - 27} width="9.5" height="7" fill={tone(wc, 6)} stroke={INK} stroke-width="0.8" />)}
      <path d={`M${mid - 15},${y + 4} v${f1(-hW * 0.62)} a15,15 0 0 1 30,0 v${f1(hW * 0.62)} Z`} fill={V('door')} stroke={INK} stroke-width="0.8" />
      {[-28, 28].map(dx => { const [wx, wy] = G.world(mid + dx, y - hW - 25); return G.flag('f' + dx, wx, wy, 0, 22, flag); })}
    </g>
  );
}
