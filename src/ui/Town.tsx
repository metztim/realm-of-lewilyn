import type { ComponentChildren } from 'preact';
import { FACTIONS, GUILDS, JOBLIST, LOCKIND, RACES, fmt, isWinter, soldiers, type Force, type Job } from '../engine';
import { useUI } from './ctx';
import { ICONS } from './Act';
import { INK, V, hash, makeIso, tone, type Kids, type P3 } from './iso';

// A holding drawn as a place, seen from above and to one side: the town inside its wall, and the land's
// trades around it. Every part can be clicked, what is ordered shows in the picture at once, and the
// place is alive: smoke rises, pennons flutter, people walk, the mill turns.

const W = 1000, H = 1080, OX = 500, OY = 590;
// a small place is drawn closer, so a hamlet fills the picture as a city does
const ZOOM: Record<string, number> = { hamlet: 1.7, village: 1.55, castle: 1.55, town: 1.4, city: 1.28 };
const RAD: Record<string, number> = { hamlet: 88, village: 104, castle: 104, town: 124, city: 146 };
const MAXH: Record<string, number> = { hamlet: 14, village: 24, castle: 20, town: 42, city: 64 };
export const TRADE_ICON: Record<Job, string> = { farm: 'wheat', mine: 'pick', wood: 'tree', quarry: 'stone', craft: 'coin', smith: 'anvil', armour: 'shield', herd: 'horse', labour: 'hammer' };
export const TRADE_PLACE: Record<Job, string> = { farm: 'The fields', mine: 'The mine', wood: 'The woods', quarry: 'The quarry', craft: 'The workshops', smith: 'The smithy', armour: 'The armoury', herd: 'The pasture', labour: 'The builders’ yard' };
export const GUILD_ICON: Record<string, string> = { shrine: 'sun', lodge: 'staff', hall: 'sword', rangers: 'bow', den: 'dagger', counting: 'coin', college: 'book' };
export const word = (v: number) => v >= 1.1 ? 'rich' : v >= 0.8 ? 'good' : v >= 0.5 ? 'middling' : v > 0.15 ? 'poor' : 'none';
// where things stand inside the wall, as parts of the way from the middle to the wall (east, south)
const LOTS: Record<string, [number, number]> = { keep: [-0.52, -0.52], market: [0.12, 0.12], smith: [-0.72, 0.18], armour: [-0.72, 0.6], craft: [0.12, -0.72], labour: [0.56, -0.72], barracks: [0.56, 0.62] };
const GUILD_LOTS: [number, number][] = [[0.62, -0.25], [0.62, 0.18], [-0.28, 0.66], [-0.32, 0.22], [0.26, -0.32], [0.2, 0.58], [-0.72, -0.14]];

/** What stands for this month: the holding as it is, with the orders on the desk laid over it. */
export function standing(ui: ReturnType<typeof useUI>, f: Force) {
  const L = f.loc!, find = (code: string) => ui.P.orders.find(o => o.who === f.id && o.code === code);
  const p1 = find('P1'), p2 = find('P2'), p3 = find('P3');
  return {
    alloc: { ...L.alloc, ...(p1?.p.alloc || {}) } as Record<Job, number>,
    smith: (p2?.p.smith as string) || L.smith, armour: (p2?.p.armour as string) || L.armour, wares: p2 ? p2.p.wares === 'wares' : L.wares,
    rations: p3 ? +p3.p.rations : L.rations, tax: p3 ? +p3.p.tax : L.tax,
  };
}

/** A name written over the picture, with a pale edge so it reads on any ground. */
export function Caption(p: { x: number; y: number; name: string; sub?: string; on?: boolean }) {
  return (
    <g class={`cap ${p.on ? 'on' : ''}`} pointer-events="none">
      <text x={p.x} y={p.y} class="cap-name">{p.name}</text>
      {p.sub && <text x={p.x} y={p.y} dy="1.25em" class="cap-sub">{p.sub}</text>}
    </g>
  );
}
export function Sign(p: { x: number; y: number; icon: string; tone?: string }) {
  return (
    <g transform={`translate(${p.x - 13} ${p.y - 13})`} class={`sign ${p.tone || ''}`} pointer-events="none">
      <circle cx="13" cy="13" r="13" class="ico-lead" /><circle cx="13" cy="13" r="11.2" class="ico-glass" />
      <g transform="translate(13 13) scale(0.66) translate(-12 -12)"><path d={ICONS[p.icon]} class="ico-sign" fill-rule="evenodd" /></g>
    </g>
  );
}

export function Picture(p: { f: Force; part: string; onPart: (k: string) => void }) {
  const ui = useUI(), { g } = ui, f = p.f, L = f.loc!, st = standing(ui, f), prov = g.map[f.y * g.w + f.x];
  const kind = L.kind, K = ZOOM[kind] || 1.5, I = makeIso(OX, OY, K);
  const R = RAD[kind] || 104, U = R * 0.84, winter = isWinter(g);
  // where the land's trades lie, as points of the picture, and the room each one takes
  const AT = { mine: [70 + 72 * K, 262], wood: [500, 178], quarry: [930 - 72 * K, 268], farm: [262, 976 - 62 * K], herd: [792, 984 - 48 * K] } as const;
  const ZONES: [number, number, number, number][] = [[AT.mine[0], AT.mine[1] + 10, 96 * K, 84 * K + 30], [AT.wood[0], AT.wood[1], 110 * K, 70 * K + 30], [AT.quarry[0], AT.quarry[1] + 6, 92 * K, 80 * K + 30], [AT.farm[0] + 20, AT.farm[1], 150 * K, 96 * K + 40], [AT.herd[0], AT.herd[1], 110 * K, 70 * K + 40]];
  const glass = FACTIONS[g.pos[f.pos].faction]?.color || '#8a8577';
  const at = (l: [number, number]): [number, number] => [l[0] * U, l[1] * U];
  const per = Math.max(8, Math.round(L.pop / 70)), figs = (j: Job) => Math.min(14, Math.round((L.pop * (st.alloc[j] || 0) / 100) / per));
  const idlePct = Math.max(0, 100 - JOBLIST.reduce((s, j) => s + (st.alloc[j] || 0), 0));
  const sub = (j: Job) => `${st.alloc[j] || 0}% · ${fmt(L.pop * (st.alloc[j] || 0) / 100)}`;
  const snow = (c: string) => winter ? `color-mix(in srgb, ${c} 34%, ${V('snow')})` : c;
  const stone = V('stone'), plaster = V('plaster'), TUNIC = [V('folk'), tone(V('roof1'), 16), tone(V('roof2'), 24), V('plaster'), tone(V('leaf'), 10)];
  const part = (key: string, title: string, children: ComponentChildren, id = key) => (
    <g key={id} class={`part ${p.part === key ? 'on' : ''}`} role="button" tabIndex={id === key ? 0 : -1} aria-label={title} onClick={() => p.onPart(key)} onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.onPart(key); } }}>
      <title>{title}</title>{children}
    </g>
  );
  const glow = (x: number, y: number, rx: number, z = 0) => { const [sx, sy] = I.pt(x, y, z); return <ellipse class="glow" cx={sx} cy={sy} rx={rx * K} ry={rx * K * 0.56} />; };
  /** People at a trade, scattered over a piece of ground. Most work where they stand; some walk about. */
  const workers = (j: Job, x0: number, y0: number, w: number, d: number) => Array.from({ length: figs(j) }, (_, i) => [x0 + hash(i, 3, j.length) * w, y0 + hash(i, 7, j.length + 2) * d, i])
    .sort((a, b) => a[0] + a[1] - b[0] - b[1])
    .map(([x, y, i]) => I.man(`${j}${i}`, x, y, TUNIC[(i + j.length) % TUNIC.length], i % 3 === 0 ? { walk: [(hash(i, 1, 5) - 0.5) * 18, (hash(i, 2, 5) - 0.5) * 18], n: i } : { bob: true, n: i }));
  const inWork = (kind: string) => L.works.some(x => x.kind === kind || x.kind.endsWith(':' + kind));
  const scaffold = (key: string, x: number, y: number, w: number, h: number) => (
    <g key={key}>
      {[0, w].map(dx => I.line('p' + dx, [[x + dx, y, 0], [x + dx, y, h]], { stroke: V('wood'), sw: 1.6, op: 1 }))}
      {[h * 0.45, h * 0.9].map(z => I.line('r' + z, [[x - 1, y, z], [x + w + 1, y, z]], { stroke: V('wood'), sw: 1.6, op: 1 }))}
      {I.line('x', [[x, y, 0], [x + w, y, h * 0.45]], { stroke: V('wood'), sw: 1, op: 0.8 })}
    </g>
  );

  // ----- the houses of the town: more of them as the people grow -----
  const guilds = L.guilds.map((x, i) => ({ ...x, lot: GUILD_LOTS[i] })).filter(x => x.lot);
  const founding = L.works.filter(x => x.kind.startsWith('guild:')).map(x => x.kind.slice(6));
  const plotLot = L.guilds.length + founding.length < Object.keys(GUILDS).length ? GUILD_LOTS[L.guilds.length] : undefined;
  const C = (l: [number, number], r: number): [number, number, number] => [l[0] * U, l[1] * U, r];
  const clear = [C(LOTS.keep, 36), C(LOTS.market, 30), C(LOTS.smith, 23), C(LOTS.armour, 23), C(LOTS.craft, 23), C(LOTS.labour, 23), C(LOTS.barracks, 25), ...guilds.map(x => C(x.lot, 21)), ...(plotLot ? [C(plotLot, 21)] : [])];
  const spots: [number, number, number][] = [], step = 21, n = Math.floor((R - 17) / step);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const x = i * step + (hash(i + 20, j + 20, 1) - 0.5) * 5, y = j * step + (hash(i + 20, j + 20, 2) - 0.5) * 5;
    if (Math.abs(x) < 15 && y > U * 0.3) continue;
    if (clear.some(c => Math.abs(x - c[0]) < c[2] && Math.abs(y - c[1]) < c[2])) continue;
    spots.push([x, y, hash(i + 20, j + 20, 9)]);
  }
  const nH = Math.max(3, Math.round(Math.min(MAXH[kind] || 30, spots.length) * Math.max(0.12, Math.min(1, L.pop / LOCKIND[kind].cap))));
  const homes = spots.sort((a, b) => a[2] - b[2]).slice(0, nH);
  const ROOFS = [V('roof3'), V('roof1'), V('roof3'), V('roof2'), V('roof1')].map(snow);
  const inside: [number, Kids][] = [], shade: Kids[] = [];
  homes.forEach(([x, y, r], i) => {
    const long = r * 7 % 1 > 0.5, w = long ? 15 + r * 3 : 11, d = long ? 11 : 14 + r * 3, h = 7 + (r * 13 % 1) * 2.5, fire = r * 31 % 1 > 0.72;
    shade.push(I.shadow('h' + i, x - w / 2, y - d / 2, w, d, h + 5));
    inside.push([x + y, <g key={'h' + i}>
      {I.gable('b', x - w / 2, y - d / 2, w, d, h, r * 17 % 1 > 0.25 ? plaster : tone(V('wood'), 20), ROOFS[Math.floor(r * 97) % ROOFS.length], { frame: r * 17 % 1 > 0.25, chimney: fire })}
      {fire && (long ? I.smoke('s', x - w / 2 + w * 0.68 + 1.5, y - d / 2 + d * 0.52 + 1.5, h + d * 0.69 + 4, i) : I.smoke('s', x - w / 2 + w * 0.52 + 1.5, y - d / 2 + d * 0.3 + 1.5, h + w * 0.69 + 4, i))}
    </g>]);
  });
  // people in the streets
  const strollers = Math.min(10, Math.round(L.pop / 260));
  for (let i = 0; i < strollers; i++) { const y = U * 0.34 + hash(i, 4, 3) * (R - U * 0.34 - 14), x = (hash(i, 5, 3) - 0.5) * 9; inside.push([x + y, I.man('st' + i, x, y, TUNIC[i % TUNIC.length], { walk: [(hash(i, 6, 3) - 0.5) * 6, (hash(i, 7, 3) > 0.5 ? 1 : -1) * (14 + hash(i, 8, 3) * 16)], n: i + 3 })]); }

  // ----- buildings with a purpose -----
  const [kx, ky] = at(LOTS.keep), castle = kind === 'castle' || kind === 'city', banner = L.seat ? V('gold') : glass, spireC = snow(tone(glass, -12));
  shade.push(castle ? I.shadow('keep', kx - 20, ky - 20, 40, 40, 34) : I.shadow('keep', kx - 17, ky - 9, 34, 18, 20));
  inside.push([kx + ky + 8, part('keep', `The ${castle ? 'keep' : 'hall'}: rations, taxes, and the steward`, castle ? (
    <>
      {glow(kx, ky, 58, 14)}
      {I.box('base', kx - 21, ky - 21, 42, 42, 5, V('stone2'), { lines: 'stone' })}
      {I.tower('t0', kx - 20, ky - 20, 10, 30, stone, { roof: spireC })}
      {I.tower('t1', kx + 10, ky - 20, 10, 27, stone, { roof: spireC })}
      {I.tower('t2', kx - 20, ky + 10, 10, 27, stone, { roof: spireC })}
      {I.box('main', kx - 10, ky - 10, 20, 20, 40, stone, { lines: 'stone' })}
      {I.box('rim', kx - 11, ky - 11, 22, 22, 2, stone, { z: 40 })}{I.merlons('m1', kx - 11, ky - 11, 22, 3, 42, stone)}{I.merlons('m2', kx - 11, ky - 11, 3, 22, 42, stone)}
      {I.door('d', 'l', kx, ky + 10, 5.5, 10)}
      {[14, 24, 33].map(z => I.win('wl' + z, 'l', kx + (z === 24 ? -4 : 4), ky + 10, z, 2, 3.6))}{[18, 30].map(z => I.win('wr' + z, 'r', ky + (z === 18 ? -3 : 3), kx + 10, z, 2, 3.6))}
      {I.tower('t3', kx + 10, ky + 10, 10, 20, stone)}
      {I.flag('f', kx, ky, 44, 20, banner, true)}
      <Sign x={I.pt(kx + 26, ky - 4, 30)[0]} y={I.pt(kx + 26, ky - 4, 30)[1]} icon="crown" tone="gold" />
    </>
  ) : (
    <>
      {glow(kx, ky, 48, 8)}
      {I.box('yard', kx - 20, ky - 12, 40, 26, 1.2, V('stone2'))}
      {I.gable('hall', kx - 17, ky - 9, 34, 18, 12, plaster, snow(V('roof1')), { frame: true, chimney: true })}
      {I.smoke('s', kx - 17 + 34 * 0.68 + 1.5, ky - 9 + 18 * 0.52 + 1.5, 12 + 18 * 0.69 + 4, 2)}
      {I.tower('t', kx + 12, ky + 2, 8, 19, stone, { roof: spireC })}
      {I.flag('f', kx + 16, ky + 6, 31, 15, banner, true)}
      <Sign x={I.pt(kx - 8, ky - 2, 40)[0]} y={I.pt(kx - 8, ky - 2, 40)[1]} icon="crown" tone="gold" />
    </>
  ))]);

  const shop = (key: Job, icon: string, roof: string, fire: boolean) => {
    const [x, y] = at(LOTS[key]), w = 21, d = 13, h = 9.5, busy = figs(key) > 0;
    shade.push(I.shadow(key, x - w / 2, y - d / 2, w, d, h + 6));
    inside.push([x + y, part(key, `${TRADE_PLACE[key]}: ${sub(key)} people`, (
      <>
        {glow(x, y, 34, 6)}
        {I.gable('b', x - w / 2, y - d / 2, w, d, h, key === 'smith' || key === 'armour' ? tone(stone, 4) : plaster, snow(roof), { frame: key !== 'smith' && key !== 'armour', stone: key === 'smith' || key === 'armour', chimney: fire })}
        {fire && busy && I.smoke('s', x - w / 2 + w * 0.68 + 1.5, y - d / 2 + d * 0.52 + 1.5, h + d * 0.69 + 4, key.length)}
        {key === 'smith' && <>{I.box('anvil', x - 7, y + d / 2 + 3, 3, 2, 2.4, V('door'))}{busy && <circle class="ember" cx={I.pt(x - 5.5, y + d / 2 + 4, 4)[0]} cy={I.pt(x - 5.5, y + d / 2 + 4, 4)[1]} r="1.6" fill={V('glow')} />}</>}
        {key === 'armour' && [0, 1].map(i => I.box('rack' + i, x + 3 + i * 4, y + d / 2 + 3, 2.4, 1.2, 4.5, i ? V('stone2') : glass))}
        {key === 'craft' && [0, 1, 2].map(i => I.box('crate' + i, x + 2 + (i % 2) * 4.4, y + d / 2 + 2.5 + (i > 1 ? 0.6 : 0), 3.6, 3.2, 3 + (i > 1 ? 3 : 0), V('wood'), { z: i > 1 ? 3 : 0 }))}
        {key === 'labour' && <>{[0, 1, 2].map(i => I.box('log' + i, x + 1 + (i > 1 ? 1.5 : i * 3), y + d / 2 + 3, 2.6, 9, 2.2, tone(V('wood'), 12), { z: i > 1 ? 2.2 : 0 }))}{L.works.length > 0 && scaffold('sc', x - 9, y + d / 2 + 7, 9, 13)}</>}
        {workers(key, x - w / 2 - 3, y + d / 2 + 2, w + 6, 9)}
        <Sign x={I.pt(x, y, h + 23)[0]} y={I.pt(x, y, h + 23)[1]} icon={icon} tone={busy ? '' : 'off'} />
      </>))]);
  };
  shop('smith', 'anvil', V('roof2'), true); shop('armour', 'shield', V('roof2'), true); shop('craft', 'coin', V('roof1'), false); shop('labour', 'hammer', V('roof3'), false);

  { const [x, y] = at(LOTS.barracks), w = 27, d = 14, h = 9.5, men = soldiers(f), nS = men ? Math.min(12, Math.ceil(men / Math.max(10, men / 12))) : 0;
    shade.push(I.shadow('bar', x - w / 2, y - d / 2, w, d, h + 6));
    inside.push([x + y, part('barracks', `The barracks: ${fmt(men)} soldiers in the garrison`, (
      <>
        {glow(x, y, 40, 6)}
        {I.gable('b', x - w / 2, y - d / 2, w, d, h, stone, snow(V('roof2')), { stone: true })}
        {I.flag('f', x - w / 2 + 2, y + d / 2, h + 1, 12, glass)}
        {Array.from({ length: nS }, (_, i) => I.man(i, x - w / 2 + 3 + (i % 6) * 4.6, y + d / 2 + 4.5 + Math.floor(i / 6) * 5, glass, { spear: true, bob: i % 2 === 0, n: i }))}
        <Sign x={I.pt(x, y, h + 24)[0]} y={I.pt(x, y, h + 24)[1]} icon="shield" tone="ruby" />
      </>))]); }

  { const [x, y] = at(LOTS.market), s = 22, idlers = Math.min(9, Math.round(L.pop * idlePct / 100 / per)), awn = [V('roof1'), V('gold'), V('roof2'), tone(V('leaf'), 6)];
    const stalls: [number, number][] = [[-15, -15], [4, -17], [-17, 5], [8, 8]];
    inside.push([x + y - 30, I.patch('pave', x - s, y - s, s * 2, s * 2, tone(V('road'), L.market ? 14 : 0), { dash: L.market ? undefined : '4 4', op: L.market ? 1 : 0.7 })]);
    inside.push([x + y, part('market', L.market ? 'The marketplace: buy and sell' : 'The square: room for a marketplace', (
      <>
        {glow(x, y, 46)}
        <polygon points={I.pts([[x - s, y - s, 0], [x + s, y - s, 0], [x + s, y + s, 0], [x - s, y + s, 0]])} fill="transparent" />
        {L.market
          ? <>
            {I.box('well', x - 2.5, y - 2.5, 5, 5, 3, V('stone2'), { top: V('water') })}
            {stalls.map(([dx, dy], i) => (
              <g key={i}>
                {I.box('c', x + dx, y + dy + 4, 9, 2.6, 3, V('wood'))}
                {I.line('p1', [[x + dx, y + dy + 6.6, 0], [x + dx, y + dy + 6.6, 7.5]], { stroke: V('timber'), op: 1, sw: 0.9 })}{I.line('p2', [[x + dx + 9, y + dy + 6.6, 0], [x + dx + 9, y + dy + 6.6, 7.5]], { stroke: V('timber'), op: 1, sw: 0.9 })}
                {I.poly('a', [[x + dx - 1, y + dy + 7.6, 6.6], [x + dx + 10, y + dy + 7.6, 6.6], [x + dx + 10, y + dy, 10], [x + dx - 1, y + dy, 10]], awn[i])}
                {I.line('s', [[x + dx + 4.5, y + dy + 7.6, 6.6], [x + dx + 4.5, y + dy, 10]], { stroke: V('lit'), op: 0.7, sw: 1.6 })}
              </g>))}
          </>
          : inWork('market') ? scaffold('sc', x - 6, y, 12, 13) : null}
        {Array.from({ length: idlers }, (_, i) => [x - s + 3 + hash(i, 5, 1) * (s * 2 - 6), y + 2 + hash(i, 6, 1) * (s - 4), i]).sort((a, b) => a[0] + a[1] - b[0] - b[1])
          .map(([mx, my, i]) => I.man('i' + i, mx, my, i % 2 ? V('idle') : TUNIC[i % TUNIC.length], { walk: [(hash(i, 8, 2) - 0.5) * 20, (hash(i, 9, 2) - 0.5) * 12], n: i + 1 }))}
        <Sign x={I.pt(x, y, 26)[0]} y={I.pt(x, y, 26)[1]} icon={L.market ? 'coin' : 'plus'} tone={L.market ? 'gold' : 'off'} />
      </>))]); }

  for (const gd of guilds) { const [x, y] = at(gd.lot), h = 15 + gd.lvl * 3.5;
    shade.push(I.shadow('g' + gd.kind, x - 7, y - 7, 15, 15, h + 6));
    inside.push([x + y, part('guild:' + gd.kind, `${GUILDS[gd.kind].name}, level ${gd.lvl}`, (
      <>
        {glow(x, y, 32, 10)}
        {I.tower('t', x - 6, y - 7, 11, h, tone(plaster, -6), { roof: snow(V('amethyst')) })}
        {I.gable('a', x - 7, y + 4, 13, 7, 7, plaster, snow(V('amethyst')), { frame: true, win: false })}
        {I.win('w', 'r', y - 1.5, x + 5, h * 0.6, 2.4, 3.6)}
        <Sign x={I.pt(x, y, h + 30)[0]} y={I.pt(x, y, h + 30)[1]} icon={GUILD_ICON[gd.kind] || 'star'} tone="amethyst" />
      </>))]); }
  if (plotLot) { const [x, y] = at(plotLot), busy = founding.length > 0;
    inside.push([x + y, part('plot', busy ? `A guild is being built: ${GUILDS[founding[0]]?.name}` : 'An empty plot: found a guild', (
      <>
        {I.patch('g', x - 9, y - 9, 18, 18, V('soil'), { dash: '4 3' })}
        {glow(x, y, 28)}
        {busy && <>{I.box('f', x - 6, y - 6, 12, 12, 4, tone(stone, 4), { lines: 'stone' })}{scaffold('sc', x - 7, y + 7, 14, 15)}</>}
        <Sign x={I.pt(x, y, busy ? 30 : 16)[0]} y={I.pt(x, y, busy ? 30 : 16)[1]} icon={busy ? 'hammer' : 'plus'} tone={busy ? '' : 'off'} />
      </>))]); }
  inside.sort((a, b) => a[0] - b[0]);

  // ----- the wall -----
  const lv = L.walls, hW = lv ? 7 + lv * 2.6 : 0, stoneW = lv >= 2, T = 6, wc = stoneW ? stone : tone(V('wood'), 8), tw = lv >= 3, tH = hW + 9;
  const posts = (a: P3, b: P3) => Math.max(5, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 18));
  const rail = (key: string, a: P3[]) => <g key={key}>{[3.2, 6].map(z => I.line(z, a.map(q => [q[0], q[1], z] as P3), { stroke: V('wood'), sw: 1.3, op: 1 }))}{a.flatMap((q, i) => i ? Array.from({ length: posts(a[i - 1], q) + 1 }, (_, k) => { const t = k / posts(a[i - 1], q), x = a[i - 1][0] + (q[0] - a[i - 1][0]) * t, y = a[i - 1][1] + (q[1] - a[i - 1][1]) * t; return I.line(`${i}-${k}`, [[x, y, 0], [x, y, 7.4]], { stroke: tone(V('wood'), -14), sw: 1.5, op: 1 }); }) : [])}</g>;
  // a place with no wall still has a fence about it
  const seg = (key: string, x: number, y: number, w: number, d: number) => lv === 0
    ? rail(key, w >= d ? [[x, y + d, 0], [x + w, y + d, 0]] : [[x + w, y, 0], [x + w, y + d, 0]])
    : <g key={key}>{I.box('b', x, y, w, d, hW, wc, { lines: stoneW ? 'stone' : 'plank', step: stoneW ? 4.5 : 4 })}{stoneW && I.merlons('m', x, y, w, d, hW, wc)}</g>;
  const wallTitle = lv ? `The walls, level ${lv}${L.breach ? `, breached by ${L.breach}` : ''}` : 'No walls yet';
  const signP = I.pt(R, R * 0.45, hW + 20);

  // ----- the land beyond the wall -----
  const [mx, my] = I.world(...AT.mine), [wx, wy] = I.world(...AT.wood), [qx, qy] = I.world(...AT.quarry), [fx, fy] = I.world(...AT.farm), [hx, hy] = I.world(...AT.herd);
  const rock = snow(V('rock')), peak = winter || prov.t === 'mountain' ? V('snow') : undefined, crags: [number, number, number, number][] = [[mx + 30, my - 28, 30, 50], [mx - 6, my - 12, 40, 84], [mx - 40, my + 6, 26, 40], [mx + 34, my + 14, 15, 17]];
  const F0x = fx - 75, F0y = fy - 48, FW = 150, FD = 96, strips = 7, worked = Math.round(strips * Math.min(1, (st.alloc.farm || 0) / 60)), sd = FD / strips;
  const P0x = hx - 55, P0y = hy - 40, PW = 110, PD = 80, beasts = Math.min(6, Math.max(figs('herd') ? 1 : 0, Math.round(figs('herd') * 0.7)));
  const mill = I.pt(F0x + 64.5, F0y - 19, 21), RV = R + 52;

  // trees, bushes, and stones over the open ground, more of them where the land is wild
  const wild = prov.t === 'deep' ? 150 : prov.t === 'forest' ? 110 : prov.t === 'hills' || prov.t === 'swamp' ? 34 : prov.t === 'mountain' || prov.t === 'moor' || prov.t === 'waste' ? 16 : 26;
  const free = (sx: number, sy: number) => {
    if (Math.abs(sx - OX) / (2 * R * K + 50) + Math.abs(sy - OY + 16) / (R * K + 66) < 1) return false;
    if (ZONES.some(z => Math.abs(sx - z[0]) < z[2] && Math.abs(sy - z[1]) < z[3])) return false;
    if (sx < OX && Math.abs(sy - (OY + (OX - sx) / 2)) < 26) return false;
    if (prov.river && Math.abs(sy - (OY - RV * K + (sx - OX) / 2)) < 30 * K) return false;
    if (Math.abs(sx - OX) < 120 && sy > OY + R * K && sy < OY + R * K + 80) return false;
    return !(sy > H - 84 && Math.abs(sx - OX) < 280) && !(sy < 96 && sx < 520);
  };
  const scatter: [number, number, number][] = [];
  for (let i = 0; i < wild * 3 && scatter.length < wild; i++) { const sx = -260 + hash(i, 11, 5) * 1520, sy = -70 + hash(i, 12, 5) * 1230; if (free(sx, sy)) scatter.push([sx, sy, hash(i, 13, 5)]); }
  scatter.sort((a, b) => a[1] - b[1]);
  const stony = prov.t === 'mountain' || prov.t === 'hills' || prov.t === 'moor' || prov.t === 'waste', firs = prov.t === 'forest' || prov.t === 'deep' || prov.t === 'mountain';

  return (
    <svg class={`city-pic ${winter ? 'winter' : ''}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label={`${f.name}, drawn as a place`}>
      <defs>
        <linearGradient id="sc-haze" gradientUnits="userSpaceOnUse" x1="0" y1="-160" x2="0" y2="360"><stop offset="0" stop-color={V('haze')} stop-opacity="0.85" /><stop offset="1" stop-color={V('haze')} stop-opacity="0" /></linearGradient>
        <radialGradient id="sc-cloud"><stop offset="0" stop-color={V('shade')} stop-opacity="0.2" /><stop offset="1" stop-color={V('shade')} stop-opacity="0" /></radialGradient>
      </defs>
      {/* the land runs on past the frame, so the picture fills a stage of any shape */}
      <rect x="-3000" y="-3000" width="7000" height="7000" fill={V('grass')} />
      {Array.from({ length: 30 }, (_, i) => { const [x, y] = I.world(-300 + hash(i, 1, 8) * 1600, -100 + hash(i, 2, 8) * 1280), s = 50 + hash(i, 3, 8) * 110; return I.patch('gp' + i, x - s / 2, y - s / 2, s, s * (0.6 + hash(i, 4, 8) * 0.6), i % 2 ? V('grass2') : tone(V('grass'), -9), { sw: 0, op: 0.5 }); })}
      {Array.from({ length: 90 }, (_, i) => { const x = -200 + hash(i, 5, 8) * 1400, y = 20 + hash(i, 6, 8) * 1050; return <path key={'tf' + i} d={`M${x.toFixed(0)},${y.toFixed(0)} l2,-5 l1.5,5 l2.5,-4`} fill="none" stroke={tone(V('grass'), -22)} stroke-width="0.9" opacity="0.6" />; })}
      {!!prov.river && (
        <g>
          {I.patch('bank', -1700, -RV - 15, 3400, 30, tone(V('soil'), 10), { sw: 0, op: 0.7 })}
          {I.patch('river', -1700, -RV - 11, 3400, 22, V('water'), { sw: 0.8 })}
          {[-RV - 6, -RV, -RV + 6].map((y, i) => I.line('rp' + i, [[-1700, y, 0], [1700, y, 0]], { stroke: V('lit'), sw: 1.1, op: 0.5, cls: 'ripple' }))}
        </g>)}
      <polygon points={I.pts([[-8, R - 4, 0], [8, R - 4, 0], [8, R + 1500, 0], [-8, R + 1500, 0]])} fill={V('road')} stroke={INK} stroke-width="0.7" stroke-opacity="0.5" />
      {[-3.4, 3.4].map(x => I.line('rut' + x, [[x, R + 4, 0], [x, R + 1500, 0]], { op: 0.14, sw: 1 }))}
      {scatter.map(([sx, sy, r], i) => { const [x, y] = I.world(sx, sy);
        if (stony && r > 0.62) return I.rock('rk' + i, x, y, 6 + r * 7, 5 + r * 9, rock, { n: i, sides: 5 });
        if (r < 0.14 && !firs) return <ellipse key={'bu' + i} cx={sx} cy={sy} rx={(6 + r * 20) * K} ry={(3.5 + r * 12) * K} fill={tone(V('leaf'), -8)} stroke={INK} stroke-width="0.7" />;
        return I.tree('tr' + i, x, y, 0.85 + r * 0.5, firs ? r > 0.88 : r > 0.3, i); })}
      {I.man('wayfarer', 0, R + 30, TUNIC[1], { walk: [0, 150], n: 4 })}

      {/* the land's own trades */}
      {part('wood', `${TRADE_PLACE.wood}: ${sub('wood')} people`, (
        <>
          {glow(wx, wy, 112)}
          {Array.from({ length: 19 }, (_, i) => [wx - 64 + hash(i, 4, 8) * 128, wy - 38 + hash(i, 5, 8) * 66, 1 + hash(i, 6, 8) * 0.4, i] as const).sort((a, b) => a[0] + a[1] - b[0] - b[1])
            .map(([x, y, s, i]) => I.tree('w' + i, x, y, s, prov.t === 'plains' ? i % 3 !== 0 : i % 5 === 0, i))}
          {figs('wood') > 0 && [0, 1, 2].map(i => I.box('log' + i, wx - 4 + (i > 1 ? 1.6 : i * 3.2), wy + 36, 2.8, 12, 2.4, tone(V('wood'), 12), { z: i > 1 ? 2.4 : 0 }))}
          {workers('wood', wx - 44, wy + 32, 88, 14)}
          <Sign x={AT.wood[0]} y={AT.wood[1] - 62 * K - 12} icon="tree" tone={figs('wood') ? '' : 'off'} /><Caption x={AT.wood[0]} y={AT.wood[1] + 50 * K + 24} name={TRADE_PLACE.wood} sub={`${sub('wood')} · timber ${word(prov.timber)}`} on={p.part === 'wood'} />
        </>))}
      {part('mine', `${TRADE_PLACE.mine}: ${sub('mine')} people`, (
        <>
          {glow(mx, my + 10, 108)}
          {crags.map(([x, y, r, h], i) => I.rock(i, x, y, r, h, rock, { n: i + 2, cap: h > 45 ? peak : undefined }))}
          {I.box('adit', mx - 15, my + 24, 13, 9, 11, V('wood'), { lines: 'plank', step: 3 })}{I.door('ad', 'l', mx - 8.5, my + 33, 8, 9.5)}
          {[-11, -6].map(x => I.line('tk' + x, [[mx + x, my + 33, 0], [mx + x, my + 78, 0]], { stroke: V('timber'), op: 0.6, sw: 1 }))}
          {I.spire('ore', mx + 6, my + 38, 9, 9, 5, V('door'))}
          <g class={figs('mine') ? 'walk' : undefined} style={`--dx:${-34}px;--dy:${17}px;animation-duration:11s`}>{I.box('cart', mx - 11.5, my + 38, 6, 7, 3.6, tone(V('wood'), -6), { top: V('door'), z: 1 })}</g>
          {workers('mine', mx - 30, my + 38, 56, 20)}
          <Sign x={AT.mine[0]} y={AT.mine[1] - 83 * K - 18} icon="pick" tone={figs('mine') ? '' : 'off'} /><Caption x={AT.mine[0]} y={AT.mine[1] + 46 * K + 24} name={TRADE_PLACE.mine} sub={`${sub('mine')} · iron ${word(prov.iron)}`} on={p.part === 'mine'} />
        </>))}
      {part('quarry', `${TRADE_PLACE.quarry}: ${sub('quarry')} people`, (
        <>
          {glow(qx, qy + 6, 104)}
          {I.rock('hill', qx - 4, qy - 34, 44, 50, rock, { n: 7, cap: peak })}{I.box('a', qx - 28, qy - 30, 56, 20, 30, snow(stone), { lines: 'stone', step: 6 })}{I.box('b', qx - 28, qy - 10, 56, 18, 19, snow(stone), { lines: 'stone', step: 6 })}{I.box('c', qx - 28, qy + 8, 56, 16, 9, snow(stone), { lines: 'stone', step: 6 })}
          {[0, 1, 2].map(i => I.box('bl' + i, qx - 22 + i * 13, qy + 30 + (i % 2) * 4, 7, 5, 4.5, V('stone2')))}
          {I.line('cr1', [[qx + 30, qy + 26, 0], [qx + 22, qy + 30, 28]], { stroke: V('wood'), sw: 1.8, op: 1 })}{I.line('cr2', [[qx + 22, qy + 42, 0], [qx + 22, qy + 30, 28]], { stroke: V('wood'), sw: 1.8, op: 1 })}{I.line('cr3', [[qx + 22, qy + 30, 28], [qx + 10, qy + 30, 24]], { stroke: V('wood'), sw: 1.8, op: 1 })}
          <g class={figs('quarry') ? 'hoist' : undefined}>{I.line('rope', [[qx + 10, qy + 30, 24], [qx + 10, qy + 30, 12]], { op: 0.8, sw: 0.7 })}{I.box('load', qx + 7.5, qy + 27.5, 5, 5, 4, V('stone2'), { z: 8 })}</g>
          {workers('quarry', qx - 30, qy + 34, 50, 16)}
          <Sign x={AT.quarry[0]} y={AT.quarry[1] - 44 * K - 18} icon="stone" tone={figs('quarry') ? '' : 'off'} /><Caption x={AT.quarry[0]} y={AT.quarry[1] + 42 * K + 24} name={TRADE_PLACE.quarry} sub={`${sub('quarry')} · stone ${word(prov.stone)}`} on={p.part === 'quarry'} />
        </>))}

      {/* the town inside its wall */}
      {I.patch('town', -R + 2, -R + 2, 2 * R - 4, 2 * R - 4, V('town'), { sw: 0.8 })}
      {I.patch('street', -6.5, U * 0.3, 13, R - U * 0.3, V('road'), { sw: 0 })}
      {shade}
      {part('walls', wallTitle, (
        <>
          {seg('n', -R, -R, 2 * R, T)}{seg('w', -R, -R, T, 2 * R)}
          {tw && I.tower('tb', -R - 3, -R - 3, 12, tH, stone)}
          {lv >= 4 && <>{I.tower('tn', -6, -R - 3, 12, tH, stone)}{I.tower('tw', -R - 3, -6, 12, tH, stone)}</>}
        </>), 'walls-back')}
      {inside.map(x => x[1])}
      {part('walls', wallTitle, (
        <>
          {tw && <>{I.tower('tl', -R - 3, R - 9, 12, tH, stone)}{I.tower('tr', R - 9, -R - 3, 12, tH, stone)}</>}
          {seg('s1', -R, R - T, R - 9, T)}{seg('s2', 9, R - T, R - 9, T)}
          {L.breach > 0 && lv > 0
            ? <>{seg('e1', R - T, -R, T, R + 14)}{seg('e2', R - T, 34, T, R - 34)}{[0, 1, 2, 3].map(i => I.box('rub' + i, R - 5 + (i % 2) * 5, 16 + i * 4.2, 4, 3.4, 2 + (i % 2) * 2, V('stone2')))}</>
            : seg('e', R - T, -R, T, 2 * R)}
          {lv >= 5 && I.tower('te', R - 9, -6, 12, tH, stone)}
          {lv > 0 && (
            <>
              {I.box('gate', -10, R - T - 2, 20, T + 4, hW + 8, wc, { lines: stoneW ? 'stone' : 'plank', step: stoneW ? 4.5 : 4 })}
              {stoneW ? <>{I.merlons('gm', -10, R - T - 2, 20, T + 4, hW + 8, wc)}</> : I.spire('gr', -11, R - T - 3, 22, T + 6, 9, snow(V('roof3')), hW + 8)}
              {I.door('gd', 'l', 0, R + 2, 10, hW + 3.5)}
              {I.flag('gf1', -8.5, R, hW + 8, 12, glass)}{I.flag('gf2', 8.5, R, hW + 8, 12, glass)}
            </>)}
          {tw && I.tower('tf', R - 9, R - 9, 12, tH, stone)}
          {inWork('walls') && scaffold('sc', R - 60, R + 1.5, 26, hW + 12)}
          <Sign x={signP[0]} y={signP[1]} icon="tower" tone={Math.max(0, lv - L.breach) ? '' : 'off'} />
        </>))}

      {part('farm', `${TRADE_PLACE.farm}: ${sub('farm')} people`, (
        <>
          {glow(fx, fy, 150)}
          {Array.from({ length: strips }, (_, i) => { const on = i < worked, y = F0y + i * sd; return (
            <g key={i}>
              {I.patch('s', F0x, y, FW, sd, on ? (i % 2 ? V('field') : V('field2')) : V('fallow'), { sw: 0.7 })}
              {[0.33, 0.67].map(k => I.line('f' + k, [[F0x + 2, y + sd * k, 0], [F0x + FW - 2, y + sd * k, 0]], { op: on ? 0.2 : 0.12, sw: 0.8 }))}
              {on && !winter && i % 3 === 1 && [0, 1, 2].map(k => I.spire('hay' + k, F0x + 22 + k * 46 + i * 3, y + 3, 7, 7, 7, V('field')))}
            </g>); })}
          {I.gable('farmhouse', F0x + 6, F0y - 22, 17, 12, 8, plaster, snow(V('roof3')), { frame: true, chimney: true })}
          {figs('farm') > 0 && I.smoke('fs', F0x + 6 + 17 * 0.68 + 1.5, F0y - 22 + 12 * 0.52 + 1.5, 8 + 12 * 0.69 + 4, 3)}
          {I.shadow('ms', F0x + 60, F0y - 28, 9, 9, 30)}
          {I.box('mill', F0x + 60, F0y - 28, 9, 9, 22, tone(plaster, -4), { lines: 'plank', step: 3 })}{I.spire('cap', F0x + 59, F0y - 29, 11, 11, 9, snow(V('roof1')), 22)}{I.door('md', 'l', F0x + 64.5, F0y - 19, 3.4, 6)}
          <g transform={`matrix(${K} ${K / 2} 0 ${K} ${mill[0].toFixed(1)} ${mill[1].toFixed(1)})`} pointer-events="none">
            <g class={`spin ${worked && !winter ? '' : 'still'}`}>{[0, 90, 180, 270].map(a => <g key={a} transform={`rotate(${a + 20})`}><path d="M0,0 V-17" stroke={V('timber')} stroke-width="1.2" /><path d="M0.8,-4 H5.4 V-17 H0.8 Z" fill={V('plaster')} stroke={INK} stroke-width="0.6" opacity="0.94" /></g>)}<circle r="1.6" fill={V('timber')} /></g>
          </g>
          {workers('farm', F0x + 6, F0y + 4, FW - 12, FD - 8)}
          <Sign x={I.pt(F0x, F0y + FD, 0)[0] + 4} y={I.pt(F0x, F0y + FD, 0)[1] - 26} icon="wheat" tone={figs('farm') ? 'gold' : 'off'} /><Caption x={I.pt(F0x + FW, F0y + FD)[0]} y={I.pt(F0x + FW, F0y + FD)[1] + 26} name={TRADE_PLACE.farm} sub={`${sub('farm')} · soil ${word(prov.fert)}`} on={p.part === 'farm'} />
        </>))}
      {part('herd', `${TRADE_PLACE.herd}: ${sub('herd')} people`, (
        <>
          {glow(hx, hy, 116)}
          {I.patch('g', P0x, P0y, PW, PD, V('grass2'), { sw: 0 })}
          {rail('back', [[P0x, P0y + PD, 0], [P0x, P0y, 0], [P0x + PW, P0y, 0]])}
          {I.gable('shed', P0x + 6, P0y + 5, 15, 10, 6.5, tone(V('wood'), 16), snow(V('roof3')), { win: false })}
          {I.box('trough', P0x + 30, P0y + 8, 9, 3, 2, V('wood'), { top: V('water') })}
          {Array.from({ length: beasts }, (_, i) => [P0x + 26 + hash(i, 2, 6) * (PW - 40), P0y + 22 + hash(i, 3, 6) * (PD - 34), i]).sort((a, b) => a[0] + a[1] - b[0] - b[1]).map(([x, y, i]) => { const [sx, sy] = I.pt(x, y); return (
            <g key={'b' + i} class="graze" style={`animation-delay:${-i * 1.9}s`}>
              <ellipse cx={sx + 2 * K} cy={sy} rx={7 * K} ry={2.6 * K} fill={V('shade')} opacity="0.22" />
              <path transform={`translate(${(sx - (i % 2 ? -9.5 : 9.5) * K).toFixed(1)} ${(sy - 16.5 * K).toFixed(1)}) scale(${(i % 2 ? -0.8 : 0.8) * K} ${0.8 * K})`} d={ICONS.horse} fill={tone(V('wood'), i % 3 ? -8 : 24)} stroke={INK} stroke-width="0.9" stroke-linejoin="round" />
            </g>); })}
          {workers('herd', P0x + 30, P0y + PD - 26, PW - 44, 18)}
          {rail('front', [[P0x + PW, P0y, 0], [P0x + PW, P0y + PD, 0], [P0x, P0y + PD, 0]])}
          <Sign x={I.pt(P0x + PW, P0y, 0)[0] - 4} y={I.pt(P0x + PW, P0y, 0)[1] - 26} icon="horse" tone={figs('herd') ? '' : 'off'} /><Caption x={I.pt(P0x + PW, P0y + PD)[0]} y={I.pt(P0x + PW, P0y + PD)[1] + 28} name={TRADE_PLACE.herd} sub={sub('herd')} on={p.part === 'herd'} />
        </>))}

      <Caption x={OX} y={OY + R * K + 36} name={f.name} sub={`${fmt(L.pop)} ${RACES[L.race].folk}`} />
      <text x={OX} y={H - 14} class="cap-key" text-anchor="middle">Each figure stands for about {fmt(per)} people</text>

      {/* weather and the far distance: cloud shadows pass, birds cross, the far ground pales */}
      <g pointer-events="none">
        <ellipse class="cloud" cx="0" cy="330" rx="330" ry="150" fill="url(#sc-cloud)" /><ellipse class="cloud late" cx="0" cy="820" rx="400" ry="170" fill="url(#sc-cloud)" />
        <rect x="-3000" y="-3000" width="7000" height="3360" fill="url(#sc-haze)" />
        <g class="birds">{[[0, 0], [16, 9], [-13, 12], [30, 20]].map(([x, y], i) => <path key={i} class="bird" style={`animation-delay:${-i * 0.17}s`} d={`M${x - 5},${y} q2.5,-3.5 5,0 q2.5,-3.5 5,0`} fill="none" stroke={INK} stroke-width="1.2" stroke-linecap="round" />)}</g>
      </g>
    </svg>
  );
}
