import {
  ATTRS, FACTIONS, ITEMS, RACES, SKILLS, SPELLS, STATNAME, fmt, forcesAt, ownChars, ownForces, soldiers, stat, warKey,
  type Character, type Game, type Skill,
} from '../engine';
import { Btn, Pill, useNarrow, useUI } from './ctx';
import { GLASS, Seal, Shield, glassOf, glyphFor, lookOf } from './art';
import { INK, V, hash, makeIso, tone, type Kids, type P3 } from './iso';
import { person } from './figure';
import { Gauge, Gone } from './Army';
import { Actions, Given, Icon } from './Act';
import { actsOf, plannedActs } from './counsel';
import { Ask } from './Seats';
import { SEATS, SEAT_LIST } from './advisors';

// A character and the house itself as places to look into: a person standing in the hall of the holding they
// are in, in camp with the host they march with, or in a cell when they are held; and the house's great hall,
// with its high seat, its court, the banners of the factions, and its treasury.

type Iso = ReturnType<typeof makeIso>;
const f1 = (n: number) => n.toFixed(1);
/** A role as the start of a sentence: "A marshal", "An elder". */
const first1 = (role: string) => `${/^[aeiou]/i.test(role) ? 'An' : 'A'} ${role.toLowerCase()}`;
/** A point on one of the two walls of a room: `r` runs back to the right and is lit, `l` runs back to the left. */
const on = (side: 'l' | 'r', u: number, z: number): P3 => side === 'r' ? [u, 0, z] : [0, u, z];

/** The corner of a stone room, far bigger than the picture: a floor of flags and two walls that meet behind. */
function room(I: Iso, wall: string, floor: string) {
  const B = 1700, T = 62, C = 46, out: Kids[] = [];
  for (let u = T; u < B; u += T) out.push(I.line('fx' + u, [[u, 0, 0], [u, B, 0]], { op: 0.16 }), I.line('fy' + u, [[0, u, 0], [B, u, 0]], { op: 0.16 }));
  for (let z = C, r = 1; z < 900; z += C, r++) {
    out.push(I.line('rz' + z, [[0, 0, z], [B, 0, z]], { op: 0.13 }), I.line('lz' + z, [[0, 0, z], [0, B, z]], { op: 0.13 }));
    for (let u = (r % 2) * 46 + 30; u < 900; u += 92) out.push(I.line(`rj${z}.${u}`, [[u, 0, z - C], [u, 0, z]], { op: 0.1 }), I.line(`lj${z}.${u}`, [[0, u, z - C], [0, u, z]], { op: 0.1 }));
  }
  return (
    <g>
      {I.poly('floor', [[0, 0, 0], [B, 0, 0], [B, B, 0], [0, B, 0]], floor, { sw: 0 })}
      {I.poly('wr', [[0, 0, 0], [B, 0, 0], [B, 0, B], [0, 0, B]], tone(wall, 6), { sw: 0 })}
      {I.poly('wl', [[0, 0, 0], [0, B, 0], [0, B, B], [0, 0, B]], tone(wall, -16), { sw: 0 })}
      {out}
      {I.line('c0', [[0, 0, 0], [0, 0, B]], { op: 0.45, sw: 1 })}{I.line('c1', [[B, 0, 0], [0, 0, 0], [0, B, 0]], { op: 0.5, sw: 1 })}
    </g>
  );
}

/** A tall pointed window in a wall, with the light it throws across the floor. `bars` makes it the slit of a cell. */
function light(I: Iso, key: string, side: 'l' | 'r', u0: number, u1: number, z0: number, z1: number, o: { bars?: boolean; glass?: string[] } = {}) {
  const um = (u0 + u1) / 2, zs = o.bars ? z1 : z1 - (u1 - u0) * 0.5, shape: P3[] = [on(side, u0, z0), on(side, u1, z0), on(side, u1, zs), on(side, um, z1), on(side, u0, zs)];
  const fall: P3[] = side === 'r' ? [[u0, 0, 0], [u1, 0, 0], [u1 + 70, 210, 0], [u0 + 70, 210, 0]] : [[0, u0, 0], [0, u1, 0], [210, u1 + 70, 0], [210, u0 + 70, 0]];
  const frame = shape.map(([x, y, z], i): P3 => { const du = i === 0 || i === 4 ? -5 : i === 3 ? 0 : 5, dz = i < 2 ? -5 : i === 3 ? 8 : 3; return side === 'r' ? [x + du, y, z + dz] : [x, y + du, z + dz]; });
  return (
    <g key={key}>
      {I.poly('fall', fall, V('lit'), { sw: 0, op: 0.13 })}
      {I.poly('frame', frame, tone(V('stone'), side === 'r' ? 16 : -4), { sw: 0.8 })}
      {I.poly('sky', shape, V('sky1'), { sw: 0.9 })}
      {!o.bars && (o.glass || []).map((c, i) => { const u = u0 + (u1 - u0) * (0.25 + 0.5 * (i % 2)), z = z0 + (zs - z0) * (0.2 + 0.3 * i), d = (u1 - u0) * 0.2; return I.poly('q' + i, [on(side, u - d, z), on(side, u, z + d * 1.5), on(side, u + d, z), on(side, u, z - d * 1.5)], c, { sw: 0.6, op: 0.75 }); })}
      {o.bars
        ? [0.25, 0.5, 0.75].map(t => I.line('b' + t, [on(side, u0 + (u1 - u0) * t, z0), on(side, u0 + (u1 - u0) * t, z1)], { sw: 3.4, op: 1 }))
        : <>{I.line('m', [on(side, um, z0), on(side, um, z1)], { sw: 1.6, op: 0.8 })}{[0.34, 0.68].map(t => I.line('t' + t, [on(side, u0, z0 + (zs - z0) * t), on(side, u1, z0 + (zs - z0) * t)], { sw: 1.2, op: 0.7 }))}</>}
    </g>
  );
}

/** A banner hung flat on a wall from a rod, in two glasses, with a house's arms on it if it is given a name. */
function hanging(I: Iso, key: string, side: 'l' | 'r', u0: number, u1: number, z0: number, z1: number, a: string, b: string, arms?: { name: string; faction: number }, title?: string) {
  const um = (u0 + u1) / 2, w = u1 - u0, cut = w * 0.34, [rx, ry] = I.pt(...on(side, um, z1)), [tx, ty] = I.pt(...on(side, side === 'r' ? u0 : u1, 0)), s = w * 0.62;
  return (
    <g key={key}>
      {title && <title>{title}</title>}
      {I.line('rod', [on(side, u0 - 7, z1 + 3), on(side, u1 + 7, z1 + 3)], { stroke: V('timber'), sw: 3.4, op: 1 })}
      <g class="sway" style={`transform-origin:${f1(rx)}px ${f1(ry)}px`}>
        {I.poly('c', [on(side, u0, z1), on(side, u1, z1), on(side, u1, z0), on(side, um, z0 + cut), on(side, u0, z0)], side === 'r' ? a : tone(a, -12))}
        {I.poly('s', [on(side, u0, z1), on(side, u1, z1), on(side, u1, z1 - (z1 - z0) * 0.14), on(side, u0, z1 - (z1 - z0) * 0.14)], side === 'r' ? b : tone(b, -12))}
        {arms && <g transform={`matrix(1 ${side === 'r' ? 0.5 : -0.5} 0 1 ${f1(tx)} ${f1(ty)})`}><g transform={`translate(${f1((w - s) / 2)} ${f1(-(z1 - (z1 - z0) * 0.24))})`}><Shield name={arms.name} faction={arms.faction} size={s} /></g></g>}
      </g>
    </g>
  );
}

/** An iron basket of fire on a post. */
const brazier = (I: Iso, key: string, x: number, y: number, s = 1) => (
  <g key={key}>
    {I.shadow('s', x - 9, y - 9, 18, 18, 30)}
    {I.box('p', x - 3, y - 3, 6, 6, 36 * s, V('door'))}
    {I.box('b', x - 11, y - 11, 22, 22, 9, V('door'), { z: 36 * s })}
    {I.fire('f', x, y, 36 * s + 9, 1.7)}
  </g>
);

const CW = 460, CH = 940;
/** One character, standing where they are: in the hall of a holding, in camp with a host, or in a cell. */
function Portrait(p: { c: Character; free: number; all: number }) {
  const { g } = useUI(), c = p.c, f = g.forces[c.force], fac = g.pos[c.pos]?.faction ?? 0, [a, b] = GLASS[fac] || GLASS[0], house = g.pos[c.pos]?.name || '';
  const captive = c.state !== 'ok', camp = !captive && f?.type === 'field', I = makeIso(270, 400, 1), fig = person('me', 270, 642, 430, lookOf(g, c));
  const where = captive ? 'held in a cell' : camp ? `in camp with ${f?.name}` : `in the hall of ${f?.name}`;
  if (camp) {
    const at = (sx: number, sy: number) => I.world(sx, sy), [fx, fy] = at(436, 590), [px, py] = at(470, 420);
    const trees: [number, number, number][] = [[40, 250, 4.4], [118, 196, 3.6], [392, 286, 3.9], [500, 318, 4.6], [318, 214, 3.4], [-40, 420, 5], [585, 470, 5]];
    return (
      <svg class="city-pic" viewBox={`40 40 ${CW} ${CH}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${c.name}, ${where}`}>
        <defs>
          <linearGradient id="po-haze" gradientUnits="userSpaceOnUse" x1="0" y1="-200" x2="0" y2="330"><stop offset="0" stop-color={V('haze')} stop-opacity="0.9" /><stop offset="1" stop-color={V('haze')} stop-opacity="0" /></linearGradient>
          <radialGradient id="po-cloud"><stop offset="0" stop-color={V('shade')} stop-opacity="0.2" /><stop offset="1" stop-color={V('shade')} stop-opacity="0" /></radialGradient>
        </defs>
        <rect x="-3000" y="-3000" width="7000" height="7000" fill={V('grass')} />
        {Array.from({ length: 18 }, (_, i) => { const [x, y] = at(-80 + hash(i, 1, 4) * 700, 120 + hash(i, 2, 4) * 800), d = 70 + hash(i, 3, 4) * 150; return I.patch('gp' + i, x - d / 2, y - d / 2, d, d * 0.8, i % 2 ? V('grass2') : tone(V('grass'), -9), { sw: 0, op: 0.5 }); })}
        {Array.from({ length: 46 }, (_, i) => { const x = 40 + hash(i, 5, 4) * CW, y = 240 + hash(i, 6, 4) * (CH - 250); return <path key={'tf' + i} d={`M${x.toFixed(0)},${y.toFixed(0)} l3,-8 l2.4,8 l3.6,-6`} fill="none" stroke={tone(V('grass'), -22)} stroke-width="1.2" opacity="0.6" />; })}
        {trees.slice(0, 5).map(([sx, sy, s], i) => { const [x, y] = at(sx, sy); return I.tree('tr' + i, x, y, s, i % 2 === 0, i); })}
        {(() => { const [x, y] = at(96, 452); return I.tent('tent', x - 105, y - 105, 210, 200, a, { flag: V('gold') }); })()}
        {I.flag('ban', px, py, 0, 150, a, true)}
        {trees.slice(5).map(([sx, sy, s], i) => { const [x, y] = at(sx, sy); return I.tree('tf' + i, x, y, s, true, i + 7); })}
        {[-26, 26].map(d => I.line('lg' + d, [[fx + d, fy - d, 0], [fx - d, fy + d, 0]], { stroke: V('timber'), sw: 7, op: 1 }))}{I.fire('fire', fx, fy, 0, 3.6)}{I.smoke('sm', fx, fy, 60, 3)}
        {fig}
        <g pointer-events="none">
          <ellipse class="cloud" cx="0" cy="520" rx="300" ry="150" fill="url(#po-cloud)" />
          <rect x="-3000" y="-3000" width="7000" height="3330" fill="url(#po-haze)" />
          <g class="birds">{[[0, 0], [16, 9], [-13, 12]].map(([x, y], i) => <path key={i} class="bird" style={`animation-delay:${-i * 0.17}s`} d={`M${x - 5},${y} q2.5,-3.5 5,0 q2.5,-3.5 5,0`} fill="none" stroke={INK} stroke-width="1.2" stroke-linecap="round" />)}</g>
        </g>
      </svg>
    );
  }
  if (captive) return (
    <svg class="city-pic" viewBox={`40 40 ${CW} ${CH}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${c.name}, ${where}`}>
      <rect x="-3000" y="-3000" width="7000" height="7000" fill={V('hall')} />
      {room(I, tone(V('stone2'), -34), tone(V('floor'), -30))}
      {light(I, 'slit', 'r', 120, 196, 330, 410, { bars: true })}
      {I.poly('straw', [[120, 250, 0], [300, 210, 0], [340, 330, 0], [170, 380, 0]], V('field'), { op: 0.85 })}
      {Array.from({ length: 22 }, (_, i) => { const x = 150 + hash(i, 1, 8) * 160, y = 240 + hash(i, 2, 8) * 110; return I.line('st' + i, [[x, y, 0], [x + 26 - hash(i, 3, 8) * 52, y + 20, 0]], { sw: 1.3, op: 0.35 }); })}
      {(() => { const [x, y] = I.pt(0, 150, 250), [hx, hy] = [270 - 71, 642 - 212]; return <g><circle cx={x} cy={y} r="9" fill="none" stroke={INK} stroke-width="3.4" /><path d={`M${f1(x)},${f1(y + 9)} Q${f1(x - 30)},${f1(hy + 80)} ${f1(hx)},${f1(hy)}`} fill="none" stroke={INK} stroke-width="3" stroke-dasharray="7 5" stroke-linecap="round" /></g>; })()}
      {I.box('pail', 330, 120, 26, 26, 30, V('wood'), { lines: 'plank', step: 6 })}
      {fig}
      <rect x="-3000" y="-3000" width="7000" height="7000" fill={V('shade')} opacity="0.2" pointer-events="none" />
    </svg>
  );
  return (
    <svg class="city-pic" viewBox={`40 40 ${CW} ${CH}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${c.name}, ${where}`}>
      <rect x="-3000" y="-3000" width="7000" height="7000" fill={V('hall')} />
      {room(I, V('stone2'), V('floor'))}
      {light(I, 'win', 'r', 128, 206, 170, 420, { glass: [a, V('roof3'), b] })}
      {hanging(I, 'ban', 'l', 104, 204, 170, 400, a, b, { name: house, faction: fac })}
      {brazier(I, 'br', 34, 236, 1.5)}
      {[[206, 46], [270, 46], [270, 90], [206, 90]].map(([x, y], i) => I.box('leg' + i, x - 3, y - 3, 6, 6, 44, V('timber')))}
      {I.box('table', 200, 40, 76, 56, 6, V('wood'), { z: 44, lines: 'plank', step: 14 })}
      {Array.from({ length: p.all }, (_, i) => { const lit = i < p.free, [x, y] = I.pt(214 + i * (48 / Math.max(1, p.all - 1)), 68, 50), h = lit ? 22 : 9; return (
        <g key={'cd' + i}>
          <rect x={f1(x - 3.2)} y={f1(y - h)} width="6.4" height={h} fill={V('plaster')} stroke={INK} stroke-width="0.8" />
          {lit && <g class="flame" style={`animation-delay:${-i * 0.13}s`}><path d={`M${f1(x - 3)},${f1(y - h - 1)} Q${f1(x - 4.4)},${f1(y - h - 7)} ${f1(x)},${f1(y - h - 13)} Q${f1(x + 4.4)},${f1(y - h - 7)} ${f1(x + 3)},${f1(y - h - 1)} Z`} fill={V('flame')} stroke={INK} stroke-width="0.5" /><circle cx={f1(x)} cy={f1(y - h - 4)} r="1.7" fill={V('glow')} /></g>}
        </g>); })}
      {I.patch('rug', 146, 146, 190, 190, tone(a, -8))}{I.patch('rug2', 160, 160, 162, 162, 'none', { stroke: b, sw: 3 })}
      {fig}
    </svg>
  );
}

function Dial(p: { name: string; v: number; max?: number; note?: string }) {
  const max = p.max ?? 10;
  return <><div class="dial" title={p.note}><span class="dial-l">{p.name}</span><span class="pips">{Array.from({ length: max }, (_, i) => <i key={i} class={i < p.v ? 'on' : ''} />)}</span><b class="dial-n">{p.v}</b></div>{p.note && <p class="dial-note">{p.note}</p>}</>;
}

/** What each attribute and skill is good for, as the rules have it. */
const STAT_NOTE: Record<string, string> = {
  cmb: 'Their own strength in a fight, and what decides a duel.',
  tac: 'In command, each point adds 2% to the strength of the whole force. It also sets how many soldiers they muster in one action and how far they can drill them.',
  inf: 'Sways elders, wins over other houses and wanderers. A steward’s Influence keeps unrest down.',
  steward: 'As steward, each point adds 2% to everything the holding makes. It also adds to what their public works do.',
  arcana: 'Mana for spells: a point more each month for every point, and three times this held at most.',
  faith: 'Favour for prayers, gained by praying at a shrine.',
  shadow: 'Each point adds six in a hundred to spying, theft, sabotage, and rescue.',
  wood: 'At 4, a force they are in sees a province farther, and a force they command marches farther. At 3, they brew healing draughts.',
  commerce: 'Wares sold from their force fetch 4% more for each point, up to 40%.',
  engineer: 'As steward, each point speeds building by 3%. Helps to breach walls and to survey the land.',
  lore: 'Finds legends, and adds to swaying elders and to sowing unrest.',
};
/** What a character is, by the sign they are drawn with, and what that is good for. */
const KIND: Record<string, [string, string]> = {
  crown: ['the head of the house', 'The head has three actions a month where the others have two, and can do anything they can.'],
  sword: ['a fighter and a leader of soldiers', 'Does most in command of a force or at the head of one of its companies, where Tactics adds to the soldiers’ strength. At a holding, musters and drills.'],
  staff: ['a mage', 'Learns spells at a Mages’ lodge, readies one for battle, and casts the others by order. Spells are paid in mana.'],
  sun: ['a priest', 'Prays at a shrine for favour, learns prayers there, and readies one for battle. Prayers are paid in favour.'],
  dagger: ['one who works in the shadows', 'Spies, breaches walls, sows unrest, steals, and breaks captives out, in the province where they stand. Guarded holdings are hard marks.'],
  bow: ['a ranger', 'With Woodcraft 4, a force they are in sees a province farther, and one they command marches farther. Surveys the land and brews healing draughts.'],
  coin: ['a trader', 'Wares sold from a force they travel with fetch more at market.'],
  hammer: ['a builder', 'As steward of a holding, speeds every work in the builders’ yard.'],
  quill: ['a steward or a scholar', 'Keeps a holding as its steward, pays for public works, sways elders, and listens for legends.'],
};

export function CharScene(p: { id: number }) {
  const ui = useUI(), { g, P } = ui, c = g.chars[p.id];
  if (!c || c.pos !== P.id || c.state === 'dead') return <Gone what="This character is no longer with your house." />;
  const f = g.forces[c.force], used = plannedActs(P, c), all = actsOf(c), skills = (Object.keys(SKILLS) as Skill[]).filter(k => stat(c, k) > 0);
  const slot = (() => { const o = P.orders.find(x => x.code === 'B1' && x.who === c.id); return o ? +o.p.slot : c.slot; })();
  const mates = f ? forcesAt(g, f.x, f.y).filter(x => x.pos === P.id) : [], free = c.state === 'ok' ? all - used : 0;
  // who they are, in a few plain lines
  const kind = KIND[glyphFor(c)] || KIND.sword, an = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a'), role = c.role.toLowerCase();
  const best = [...Object.keys(ATTRS), ...Object.keys(SKILLS)].filter(k => stat(c, k) > 0).sort((a, b) => stat(c, b) - stat(c, a)).slice(0, 2).map(k => `${STATNAME[k]} (${stat(c, k)})`);
  const post = c.state !== 'ok' ? '' : f?.loc && f.loc.steward === c.id ? `Steward of ${f.name}.` : slot === 9 ? `Commands ${f?.name}.` : slot ? `Leads the company in slot ${slot} of ${f?.name}.` : '';
  const seat = SEAT_LIST.find(s => ui.seats[s]?.id === c.id);
  return (
    <div class="scene sheet">
      <div class="scene-stage court side">
        <div class="court-view tall">
          <div class="scene-bar">
            <Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn>
            <span class="scene-title">{c.name}</span>
            <span class="scene-sub">{c.role}{c.main ? ' · head of the house' : ''} · {RACES[c.race].name}</span>
          </div>
          <Portrait c={c} free={free} all={all} />
        </div>
        <div class="court-sheet">
          <div class="court-acts"><div class="candles" title={`${all - used} of ${all} actions free this month`}>{Array.from({ length: all }, (_, i) => <i key={i} class={i < used ? 'spent' : ''} />)}</div><span class="muted">{c.state !== 'ok' ? 'Held captive' : `${all - used} of ${all} actions free`}</span></div>
          {(Object.keys(ATTRS) as (keyof typeof ATTRS)[]).map(k => <Dial key={k} name={ATTRS[k]} v={stat(c, k)} note={STAT_NOTE[k]} />)}
          {skills.length > 0 && <h4>Skills</h4>}
          {skills.map(k => <Dial key={k} name={SKILLS[k]} v={stat(c, k)} note={STAT_NOTE[k]} />)}
          <h4>Condition</h4>
          <Gauge label="Wounds" value={c.wounds} max={100} text={c.wounds > 0 ? `${Math.round(c.wounds)} in a hundred` : 'none'} tone={c.wounds >= 50 ? 'bad' : c.wounds > 0 ? '' : 'good'} />
          {stat(c, 'arcana') > 0 && <Gauge label="Mana" value={c.mana} max={Math.max(c.mana, stat(c, 'arcana') * 10)} text={String(Math.round(c.mana))} tone="blue" />}
          {stat(c, 'faith') > 0 && <Gauge label="Favour" value={c.favour} max={Math.max(c.favour, stat(c, 'faith') * 10)} text={String(Math.round(c.favour))} tone="gold" />}
          <div class="tags">
            {c.renown > 0 && <Pill tone="gold">Renown {c.renown}</Pill>}
            {c.titles.map(t => <Pill key={t}>{t}</Pill>)}
            {c.gear.map(i => <Pill key={i} title={ITEMS[i]?.desc}>{ITEMS[i]?.name || i}</Pill>)}
            {c.spells.map(s => <Pill key={s} tone={c.battleSpell === s ? 'blue' : ''} title={SPELLS[s]?.desc}>{SPELLS[s]?.name || s}{c.battleSpell === s ? ', readied' : ''}</Pill>)}
          </div>
        </div>
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Seal c={c} g={g} size={38} /><div><h3>{c.name}</h3><span class="muted">{c.state !== 'ok' ? `Held by ${g.pos[f?.pos ?? 0]?.name}` : <>In {f?.name}{slot === 9 ? ', commanding' : slot ? `, leading slot ${slot}` : ''}</>}</span></div></div>
        {c.state === 'ok' && f && (
          <div class="folk">
            {mates.map(x => <button type="button" key={x.id} class="person" onClick={() => ui.open(x.type === 'location' ? { k: 'city', id: x.id } : { k: 'army', id: x.id })}><Icon name={x.type === 'location' ? 'tower' : 'flag'} size={30} tone={x.type === 'location' ? '' : 'ruby'} /><span><b>{x.name}</b><i>{x.id === f.id ? 'where they are' : 'in the same province'}</i></span></button>)}
          </div>
        )}
        <div class="whois">
          <p><b>Who.</b> {c.name} is {c.main ? `the head of ${P.name}` : `${an(role)} ${role} of ${P.name}`}, of the {RACES[c.race].folk}.{best.length ? ` Best at ${best.join(' and ')}.` : ''}{post ? ` ${post}` : ''}{seat ? ` Speaks ${SEATS[seat].title} on your council.` : ''}</p>
          <p><b>What.</b> {c.main ? '' : `${first1(c.role)} is ${kind[0]}. `}{kind[1]}</p>
        </div>
        {c.state === 'ok' && <Ask unit={c.id} />}
        <h4>Ordered this month</h4>
        <Given who={c.id} empty={<span class="muted">Nothing yet.</span>} />
        {c.state === 'ok' ? <Actions who={c.id} title={`What ${c.name.split(' ')[0]} can do`} /> : <p class="plaque-note">A captive gives no orders. Another character of yours can attempt a rescue, or the house can pay a ransom.</p>}
      </aside>
    </div>
  );
}

// ---------- the house itself ----------
const PURSE = [1, 400, 1500, 4000, 10000, 25000];

/** The great hall: the high seat under the house's arms, the factions' banners, the treasury, and the court. */
function Hall() {
  const ui = useUI(), { g, P } = ui, narrow = useNarrow(), [a, b] = GLASS[P.faction] || GLASS[0], I = makeIso(450, 300, 1);
  const court = ownChars(g, P.id).filter(c => c.state === 'ok'), head = court.find(c => c.main), rest = court.filter(c => c !== head);
  const per = narrow ? 4 : 8, gap = narrow ? 128 : 105, rows = Math.max(1, Math.ceil(rest.length / per)), X0 = narrow ? 170 : 0, HW = narrow ? 560 : 900, HH = 700 + (rows - 1) * 200;
  const chests = PURSE.filter(n => P.crowns >= n).length, bw = narrow ? 38 : 48, pitch = narrow ? 50 : 75, bu = narrow ? 30 : 50;
  const stand = (c: Character, x: number, y: number, h: number, side = false) => (
    <g key={c.id} class="part" role="button" tabIndex={0} aria-label={`${c.name}, ${c.role}`} onClick={() => ui.open({ k: 'char', id: c.id })} onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ui.open({ k: 'char', id: c.id }); } }}>
      <title>{c.name}, {c.role}</title>
      <ellipse class="glow" cx={x} cy={y - h * 0.45} rx={h * 0.34} ry={h * 0.56} />
      {person('p', x, y, h, lookOf(g, c))}
      <g class="cap" pointer-events="none" style={side ? 'text-anchor:start' : undefined}><text x={side ? x + h * 0.3 : x} y={side ? y - h * 0.16 : y + 24} class="cap-name sm">{c.name.split(' ')[0]}</text><text x={side ? x + h * 0.3 : x} y={side ? y - h * 0.16 : y + 24} dy="1.25em" class="cap-sub sm">{c === head ? 'head of the house' : c.role}</text></g>
    </g>
  );
  const chest = (key: string, x: number, y: number) => (
    <g key={key}>
      {I.shadow('s', x, y, 34, 24, 20)}
      {I.box('b', x, y, 34, 24, 16, V('wood'), { lines: 'plank', step: 5 })}
      {I.box('l', x - 1, y - 1, 36, 26, 6, tone(V('wood'), -14), { z: 16 })}
      {I.line('g1', [[x + 8, y + 24, 0], [x + 8, y + 24, 22], [x + 8, y - 1, 22]], { stroke: V('gold'), sw: 2.2, op: 1 })}{I.line('g2', [[x + 26, y + 24, 0], [x + 26, y + 24, 22], [x + 26, y - 1, 22]], { stroke: V('gold'), sw: 2.2, op: 1 })}
    </g>
  );
  return (
    <div class="court-view wide" style={`--ar:${HW} / ${HH}`}><svg class="city-pic" viewBox={`${X0} 0 ${HW} ${HH}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label={`The great hall of ${P.name}`}>
      <rect x="-3000" y="-3000" width="7000" height="7000" fill={V('hall')} />
      {room(I, V('stone2'), V('floor'))}
      {(narrow ? [[196, 250]] : [[232, 296], [346, 410]]).map(([u0, u1], i) => light(I, 'w' + i, 'l', u0, u1, 110, 300, { glass: [a, V('roof3'), b] }))}
      {hanging(I, 'arms', 'l', 64, 176, 168, 330, a, b, { name: P.name, faction: P.faction }, `The arms of ${P.name}`)}
      {[1, 2, 3, 4, 5].filter(k => FACTIONS[k]).map((k, i) => { const own = k === P.faction, war = !own && (k === 5 || !!g.war[warKey(P.faction, k)]), u = bu + i * pitch, [x, y] = I.pt(u + bw / 2, 0, 152); return (
        <g key={'fb' + k}>
          {hanging(I, 'h', 'r', u, u + bw, 178, 320, GLASS[k][0], GLASS[k][1], undefined, `${FACTIONS[k].name}: ${own ? 'your faction' : war ? 'at war with yours' : 'at peace with yours'}`)}
          {war && <g stroke-linecap="round"><path d={`M${f1(x - 9)},${f1(y - 11)} L${f1(x + 9)},${f1(y + 11)} M${f1(x + 9)},${f1(y - 11)} L${f1(x - 9)},${f1(y + 11)}`} stroke={INK} stroke-width="4.6" /><path d={`M${f1(x - 9)},${f1(y - 11)} L${f1(x + 9)},${f1(y + 11)} M${f1(x + 9)},${f1(y - 11)} L${f1(x - 9)},${f1(y + 11)}`} stroke={V('roof1')} stroke-width="2.4" /></g>}
        </g>); })}
      {I.shadow('ds', 10, 10, 176, 176, 26)}
      {I.box('d1', 10, 10, 176, 176, 13, tone(V('stone'), 4), { lines: 'stone' })}
      {I.box('d2', 26, 26, 144, 144, 12, tone(V('stone'), 10), { z: 13 })}
      {I.poly('carpet', [[84, 170, 25.4], [112, 170, 25.4], [112, 84, 25.4], [84, 84, 25.4]], tone(a, -8), { sw: 0.7 })}
      {I.box('tb1', 46, 46, 76, 9, 142, tone(V('wood'), -8), { z: 25 })}{I.box('tb2', 46, 46, 9, 76, 142, tone(V('wood'), -8), { z: 25 })}
      {I.spire('tf1', 44, 44, 13, 13, 22, V('gold'), 167)}{I.spire('tf2', 111, 44, 13, 11, 16, V('gold'), 167)}{I.spire('tf3', 44, 111, 11, 13, 16, V('gold'), 167)}
      {I.box('ts', 55, 55, 67, 67, 40, V('wood'), { z: 25 })}
      {I.poly('tc', [[59, 59, 65.5], [118, 59, 65.5], [118, 118, 65.5], [59, 118, 65.5]], a, { sw: 0.7 })}
      {brazier(I, 'b1', 214, 22, 1.2)}{brazier(I, 'b2', 22, 214, 1.2)}
      {Array.from({ length: chests }, (_, i) => chest('ch' + i, 268 + (i % 3) * 44 - Math.floor(i / 3) * 10, 22 + Math.floor(i / 3) * 40))}
      {chests > 0 && Array.from({ length: Math.min(26, chests * 5) }, (_, i) => { const [x, y] = I.pt(276 + hash(i, 1, 2) * 120, 64 + Math.floor((chests - 1) / 3) * 40 + hash(i, 2, 2) * 20); return <ellipse key={'co' + i} cx={f1(x)} cy={f1(y)} rx="4.6" ry="2.5" fill={V('gold')} stroke={INK} stroke-width="0.7" />; })}
      {head && stand(head, 450, 452, 170, true)}
      {rest.map((c, i) => { const r = Math.floor(i / per), m = Math.min(per, rest.length - r * per), j = i % per; return stand(c, 450 + (j - (m - 1) / 2) * gap, 646 + r * 200, 140); })}
    </svg></div>
  );
}

export function HouseScene() {
  const ui = useUI(), { g, P } = ui;
  const locs = ownForces(g, P.id).filter(f => f.type === 'location'), chars = ownChars(g, P.id), held = chars.filter(c => c.state === 'captive').length;
  const people = locs.reduce((s, f) => s + f.loc!.pop, 0), men = ownForces(g, P.id).reduce((s, f) => s + soldiers(f), 0);
  return (
    <div class="scene sheet">
      <div class="scene-stage court under">
        <div class="scene-bar"><Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn><span class="scene-title">{P.name}</span><span class="scene-sub">{FACTIONS[P.faction].name}</span></div>
        <Hall />
        <div class="court-sheet">
          <div class="bigstats">
            <div><b>{fmt(P.crowns)}</b><span>crowns</span></div><div><b>{P.income >= 0 ? '+' : ''}{fmt(P.income)}</b><span>last month</span></div><div><b>{P.renown}</b><span>renown</span></div>
            <div><b>{fmt(people)}</b><span>people</span></div><div><b>{fmt(men)}</b><span>soldiers</span></div><div><b>{chars.length}</b><span>{held ? `characters, ${held} held` : 'characters'}</span></div>
          </div>
          <div class="folk factions">{[1, 2, 3, 4, 5].filter(k => FACTIONS[k]).map(k => { const own = k === P.faction, war = !own && (k === 5 || !!g.war[warKey(P.faction, k)]); return (
            <div class="person still" key={k}><span class="dot big" style={{ background: glassOf(k) }} /><span><b>{FACTIONS[k].name}</b><i>{own ? 'Your faction' : war ? 'At war with yours' : 'At peace with yours'}</i></span></div>); })}
          </div>
        </div>
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Shield name={P.name} faction={P.faction} size={38} /><div><h3>The house itself</h3><span class="muted">Votes, gifts, captives, and contests</span></div></div>
        <Ask unit={0} />
        <h4>Ordered this month</h4>
        <Given who={0} empty={<span class="muted">Nothing yet.</span>} />
        <Actions who={0} />
      </aside>
    </div>
  );
}
