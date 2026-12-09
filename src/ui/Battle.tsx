import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Game, Report } from '../engine';
import { Btn, useUI } from './ctx';
import { glassOf } from './art';
import { Icon } from './Act';
import { INK, V, hash, makeIso, tone, type Kids } from './iso';

// A battle from the report, played back on a field. The clerks write down the line-up, what each round cost
// each side, and which companies broke; the picture is drawn from those lines and from nothing else.

interface Unit { side: 0 | 1; slot: number; n: number; what: string; lvl: string; leader: string }
interface Step { label: string; text: string; loss: [number, number]; gone: [number, number][]; ran: [number, number][]; up: [number, number][] }
export interface Fight { title: string; intro: string; units: Unit[]; steps: Step[]; names: [string, string]; n0: [number, number]; left: [number, number]; end: string; walls: number; atkWon: boolean }

const START = /^(The storming of|The assault on|The battle at) /;
/** Every battle told in a report, with where its account begins. */
export function fightsIn(r: Report | undefined): { sec: number; at: number; fight: Fight }[] {
  const out: { sec: number; at: number; fight: Fight }[] = [];
  if (!r) return out;
  r.sections.forEach((s, si) => {
    for (let i = 0; i < s.entries.length; i++) {
      const h = s.entries[i]; if (h.k !== 'h' || !START.test(h.t)) continue;
      let j = i + 1; const body = [];
      for (; j < s.entries.length && s.entries[j].k !== 'h'; j++) { body.push(s.entries[j]); const e = s.entries[j]; if (e.k === 'tbl' && e.head[1] === 'Began with') break; }
      const line = body.find(e => e.k === 'tbl' && e.head[0] === 'Side'), tally = body.find(e => e.k === 'tbl' && e.head[1] === 'Began with');
      if (!line || line.k !== 'tbl' || !tally || tally.k !== 'tbl' || tally.rows.length < 2) continue;
      const names: [string, string] = [String(tally.rows[0][0]), String(tally.rows[1][0])];
      const units: Unit[] = line.rows.map(row => { const m = /^(\d+)\s+(.*)$/.exec(String(row[2])); return { side: row[0] === 'Attacker' ? 0 : 1, slot: parseInt(String(row[1]), 10) || 1, n: m ? +m[1] : 0, what: m ? m[2] : String(row[5] || 'no soldiers'), lvl: String(row[3] ?? ''), leader: String(row[5] || '') }; });
      const texts = body.filter(e => e.k === 'p').map(e => (e as { t: string }).t), intro = texts[0] || '';
      const steps: Step[] = []; let end = '';
      const sideOf = (name: string) => name === names[0] ? 0 : name === names[1] ? 1 : -1;
      for (const t of texts.slice(1)) {
        const m = /^(Round \d+[^:]*|The missile exchange|Before the lines meet|Surprise!)[:]?\s*(.*)$/.exec(t);
        if (!m) { end += (end ? ' ' : '') + t; continue; }
        const st: Step = { label: m[1].replace('!', ''), text: m[2], loss: [0, 0], gone: [], ran: [], up: [] };
        const l = /^(.+?) loses (\d+), (.+?) loses (\d+)\.\s*(.*)$/.exec(m[2]);
        if (l) { st.loss = [+l[2], +l[4]]; st.text = l[5]; }
        for (const x of t.matchAll(/in slot (\d+) of (.+?) (are destroyed|break and run)/g)) { const sd = sideOf(x[2]); if (sd >= 0) (x[3] === 'are destroyed' ? st.gone : st.ran).push([sd, +x[1]]); }
        for (const x of t.matchAll(/The reserve \([^)]*?slot (\d+)\) of (.+?) moves up/g)) { const sd = sideOf(x[2]); if (sd >= 0) st.up.push([sd, +x[1]]); }
        steps.push(st);
      }
      const walls = +(/walls of level (\d+)/.exec(intro)?.[1] || 0);
      out.push({ sec: si, at: i, fight: { title: h.t, intro, units, steps, names, n0: [+tally.rows[0][1] || 0, +tally.rows[1][1] || 0], left: [+tally.rows[0][3] || 0, +tally.rows[1][3] || 0], end, walls, atkWon: new RegExp(`${names[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} holds the field|without a blow`).test(end) } });
      i = j;
    }
  });
  return out;
}

interface Frame { n: number[]; out: boolean[]; ran: boolean[]; front: boolean[]; label: string; text: string; loss: [number, number]; left: [number, number] }
function framesOf(F: Fight): Frame[] {
  const U = F.units, first: Frame = { n: U.map(u => u.n), out: U.map(() => false), ran: U.map(() => false), front: U.map(u => u.slot <= 5), label: 'The lines form', text: F.intro, loss: [0, 0], left: [F.n0[0], F.n0[1]] };
  const frames = [first];
  const spread = (f: Frame, side: number, loss: number) => {
    if (loss <= 0) return;
    let idx = U.map((u, i) => i).filter(i => U[i].side === side && f.n[i] > 0 && !f.out[i] && f.front[i]);
    if (!idx.length) idx = U.map((u, i) => i).filter(i => U[i].side === side && f.n[i] > 0);
    const sum = idx.reduce((s, i) => s + f.n[i], 0); if (!sum) return;
    let rest = Math.min(loss, sum);
    for (const i of idx) { const x = Math.min(f.n[i], Math.floor(loss * f.n[i] / sum)); f.n[i] -= x; rest -= x; }
    for (const i of idx.slice().sort((a, b) => f.n[b] - f.n[a])) { if (rest <= 0) break; const x = Math.min(rest, f.n[i]); f.n[i] -= x; rest -= x; }
  };
  for (const s of F.steps) {
    const p = frames[frames.length - 1], f: Frame = { n: [...p.n], out: [...p.out], ran: [...p.ran], front: [...p.front], label: s.label, text: s.text, loss: s.loss, left: [Math.max(0, p.left[0] - s.loss[0]), Math.max(0, p.left[1] - s.loss[1])] };
    const at = (sd: number, slot: number) => U.findIndex(u => u.side === sd && u.slot === slot);
    for (const [sd, slot] of s.up) { const i = at(sd, slot); if (i >= 0) f.front[i] = true; }
    spread(f, 0, s.loss[0]); spread(f, 1, s.loss[1]);
    for (const [sd, slot] of s.gone) { const i = at(sd, slot); if (i >= 0) { f.n[i] = 0; f.out[i] = true; } }
    for (const [sd, slot] of s.ran) { const i = at(sd, slot); if (i >= 0) { f.out[i] = true; f.ran[i] = true; } }
    frames.push(f);
  }
  const p = frames[frames.length - 1], last: Frame = { n: [...p.n], out: [...p.out], ran: [...p.ran], front: [...p.front], label: 'The field is held', text: F.end, loss: [Math.max(0, p.left[0] - F.left[0]), Math.max(0, p.left[1] - F.left[1])], left: [F.left[0], F.left[1]] };
  spread(last, 0, last.loss[0]); spread(last, 1, last.loss[1]);
  frames.push(last);
  return frames;
}

const W = 720, H = 860, MID = 440, S = 1.7;
// the ground of the field, and the same ground at the size of a soldier, measured from where a company stands
const G = makeIso(W / 2, MID, 1), J = makeIso(0, 0, S);
const f1 = (n: number) => n.toFixed(1);
/** A horse under its rider, seen from behind when it faces up the field and from the front when it faces down. */
function mount(x: number, y: number, up: boolean, n: number) {
  const coat = tone(V('wood'), n % 3 ? -6 : 22), head = <ellipse key="h" cx={f1(x)} cy={f1(y - (up ? 9.6 : 3) * S)} rx={1.7 * S} ry={2.3 * S} fill={coat} stroke={INK} stroke-width="0.8" />;
  return (
    <g key="horse">
      <ellipse cx={f1(x + 3)} cy={f1(y)} rx={5.4 * S} ry={2.4 * S} fill={V('shade')} opacity="0.22" />
      {[-1.9, 1.9].map(a => <path key={a} d={`M${f1(x + a * S)},${f1(y - 2.6 * S)} V${f1(y)}`} stroke={INK} stroke-width="1.5" stroke-linecap="round" />)}
      {up && head}
      <rect x={f1(x - 2.7 * S)} y={f1(y - 8.4 * S)} width={5.4 * S} height={6.2 * S} rx={2.4 * S} fill={coat} stroke={INK} stroke-width="0.8" />
      <path d={`M${f1(x)},${f1(y - 8.2 * S)} h${f1(0.3 * S)} a${2.4 * S},${2.4 * S} 0 0 1 ${2.4 * S},${2.4 * S} v${1.4 * S} a${2.4 * S},${2.4 * S} 0 0 1 ${-2.4 * S},${2.4 * S} h${f1(-0.3 * S)} Z`} fill={V('shade')} opacity="0.2" />
      {!up && head}
    </g>
  );
}
/** One company: its soldiers in ranks, the fallen left where they stood, a banner if a leader is with them, and the count behind. */
function Company(p: { u: Unit; n: number; n0: number; per: number; glass: string; x: number; y: number; ran: boolean; out: boolean; hit: boolean; fight: boolean; up: boolean }) {
  const cols = 6, hero = p.n0 === 0, full = Math.max(1, Math.min(24, Math.ceil(p.n0 / p.per))), alive = hero ? (p.out ? 0 : 1) : p.n > 0 ? Math.max(1, Math.min(full, Math.ceil(p.n / p.per))) : 0, figs: [number, Kids][] = [];
  const horse = /riders|knights/i.test(p.u.what), bow = /archers|wardens/i.test(p.u.what), spear = /spearmen|militia|riders/i.test(p.u.what), rows = Math.ceil(full / cols), back = p.up ? 1 : -1, CW = horse ? 22 : 19, RH = horse ? 19 : 14;
  for (let i = 0; i < full; i++) {
    const r = Math.floor(i / cols), k = i % cols, x = (k - (Math.min(cols, full) - 1) / 2) * CW, y = back * r * RH, dead = i >= alive, [wx, wy] = J.world(x, y);
    figs.push([y + k * 0.01, dead
      ? <ellipse key={i} cx={f1(x)} cy={f1(y - 1)} rx="6.4" ry="2.8" fill={p.glass} stroke={INK} stroke-width="0.6" opacity="0.42" />
      : (
        <g key={i}>
          {horse && mount(x, y, p.up, i)}
          {J.man('m', wx, wy, p.glass, { spear, z: horse ? 6.6 : 0, s: horse ? 0.92 : 1, bob: p.fight, n: i })}
          {bow && <path d={`M${f1(x + 4.6 * S)},${f1(y - 10.5 * S)} q${4.2 * S},${4.4 * S} 0,${8.8 * S}`} fill="none" stroke={INK} stroke-width="1.2" />}
        </g>)]);
  }
  const [lx, ly] = J.world(-Math.min(cols, full) * CW / 2 - 9, back * 3), ty = p.up ? rows * RH + 14 : -(rows - 1) * RH - (horse ? 34 : 26) * S / 1.7 - 12;
  return (
    <g class={`company ${p.ran ? 'ran' : ''} ${p.out && !p.ran ? 'gone' : ''} ${p.hit ? 'hit' : ''}`} style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
      <g class="company-in">{figs.sort((a, b) => a[0] - b[0]).map(x => x[1])}</g>
      {p.u.leader && !p.out && J.flag('lead', lx, ly, 0, 20, V('gold'), true)}
      <text x="0" y={f1(ty + 6)} class="company-n" text-anchor="middle">{p.n > 0 ? p.n : ''}</text>
    </g>
  );
}

function sideGlass(g: Game, name: string, fallback: string): [string, number] {
  const f = Object.values(g.forces).find(x => x.name === name);
  if (!f) return [fallback, -1];
  const fa = g.pos[f.pos]?.faction ?? 0; return [fa > 0 ? glassOf(fa) : fallback, f.pos];
}

export function BattleScene(p: { rep: number; i: number }) {
  const ui = useUI(), { g, P } = ui, r = P.reports[p.rep];
  const all = useMemo(() => fightsIn(r), [r]), F = all[p.i]?.fight;
  const frames = useMemo(() => F ? framesOf(F) : [], [F]);
  const [at, setAt] = useState(0), [run, setRun] = useState(true);
  useEffect(() => { setAt(0); setRun(true); }, [p.rep, p.i]);
  useEffect(() => {
    if (!run || !frames.length) return;
    if (at >= frames.length - 1) { setRun(false); return; }
    const id = setTimeout(() => setAt(a => Math.min(frames.length - 1, a + 1)), at === 0 ? 2600 : 1900);
    return () => clearTimeout(id);
  }, [run, at, frames.length]);
  if (!F) return <div class="scene"><div class="scene-empty"><p>The account of this battle is no longer in the report.</p><Btn onClick={() => ui.open({ k: 'map' })}>Back to the map</Btn></div></div>;
  const f = frames[at], U = F.units, met = at > 0 && /^Round|field/.test(f.label), over = at === frames.length - 1;
  const [ga, pa] = sideGlass(g, F.names[0], '#c2262e'), [gd, pd] = sideGlass(g, F.names[1], '#2456cc'), glass = [ga === gd ? '#c2262e' : ga, gd];
  const most = Math.max(1, ...U.map(u => u.n)), per = Math.max(10, Math.ceil(most / 24 / 5) * 5);
  // the attackers come up from the foot of the picture; the defenders stand at its head, behind their wall if they have one
  const place = (u: Unit): [number, number] => {
    const mine = U.filter(x => x.side === u.side), frontN = mine.filter(x => f.front[U.indexOf(x)]), k = frontN.indexOf(u), dir = u.side ? -1 : 1;
    if (k >= 0) { const gap = Math.min(134, 640 / Math.max(1, frontN.length)); return [W / 2 + (k - (frontN.length - 1) / 2) * gap, MID + dir * (met ? (F.walls && u.side ? 66 : 34) : 104)]; }
    const back = mine.filter(x => !f.front[U.indexOf(x)]), b = back.indexOf(u), gap = Math.min(134, 640 / Math.max(1, back.length));
    return [W / 2 + (b - (back.length - 1) / 2) * gap, MID + dir * 214];
  };
  const hW = (9 + F.walls * 3.4) * S, stoneW = F.walls >= 2, wc = stoneW ? V('stone') : tone(V('wood'), 8), WY = MID - 16, WX = 46, WL = W - 92;
  const missiles = at > 0 && /missile/i.test(f.label), company = (u: Unit, i: number) => { const [x, y] = place(u); return <Company key={`${u.side}-${u.slot}`} u={u} n={f.n[i]} n0={u.n} per={per} glass={glass[u.side]} x={x} y={y} ran={f.ran[i]} out={f.out[i]} hit={at > 0 && f.loss[u.side] > 0 && f.front[i] && !f.out[i]} fight={met && !over && f.front[i] && !f.out[i]} up={u.side === 0} />; };
  const edge: [number, number, number][] = [];
  for (let i = 0; i < 260 && edge.length < 30; i++) { const sx = -200 + hash(i, 3, 7) * (W + 400), sy = 130 + hash(i, 4, 7) * (H - 150), side = Math.min(sx, W - sx); if (side < -14 || (side > 16 && side < 84 && Math.abs(sy - MID) > 96) || (sy > MID + 318 && side > 16)) edge.push([sx, sy, hash(i, 5, 7)]); }
  edge.sort((a, b) => a[1] - b[1]);
  const winner = F.atkWon ? 0 : 1, yours = pa === P.id ? 0 : pd === P.id ? 1 : -1;
  return (
    <div class="scene battle">
      <div class="scene-stage field">
        <svg class="battle-pic" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={F.title}>
          <defs>
            <linearGradient id="bt-haze" gradientUnits="userSpaceOnUse" x1="0" y1="-120" x2="0" y2="260"><stop offset="0" stop-color={V('haze')} stop-opacity="0.85" /><stop offset="1" stop-color={V('haze')} stop-opacity="0" /></linearGradient>
            <radialGradient id="bt-cloud"><stop offset="0" stop-color={V('shade')} stop-opacity="0.2" /><stop offset="1" stop-color={V('shade')} stop-opacity="0" /></radialGradient>
          </defs>
          <rect x="-3000" y="-3000" width="7000" height="7000" fill={V('grass')} />
          {Array.from({ length: 22 }, (_, i) => { const [x, y] = G.world(-200 + hash(i, 1, 8) * (W + 400), -100 + hash(i, 2, 8) * (H + 200)), d = 60 + hash(i, 3, 8) * 120; return G.patch('gp' + i, x - d / 2, y - d / 2, d, d * (0.6 + hash(i, 4, 8) * 0.6), i % 2 ? V('grass2') : tone(V('grass'), -9), { sw: 0, op: 0.5 }); })}
          {Array.from({ length: 60 }, (_, i) => { const x = -100 + hash(i, 5, 8) * (W + 200), y = 20 + hash(i, 6, 8) * (H - 40); return <path key={'tf' + i} d={`M${x.toFixed(0)},${y.toFixed(0)} l2,-5 l1.5,5 l2.5,-4`} fill="none" stroke={tone(V('grass'), -22)} stroke-width="0.9" opacity="0.6" />; })}
          <ellipse cx={W / 2} cy={MID} rx="350" ry="74" fill={V('soil')} opacity="0.3" />
          {edge.map(([sx, sy, r], i) => { const [x, y] = G.world(sx, sy); return r > 0.86 ? G.rock('rk' + i, x, y, 11 + r * 9, 9 + r * 12, V('rock'), { n: i, sides: 5 }) : G.tree('tr' + i, x, y, 1.5 + r * 0.8, r > 0.4, i); })}
          {U.map((u, i) => u.side === 1 && company(u, i))}
          {F.walls > 0 && (
            <g>
              <rect x={WX - 6} y={WY - 3} width={WL + 12} height="9" rx="4" fill={V('shade')} opacity="0.22" />
              <rect x={WX} y={WY - hW - 9} width={WL} height="9" fill={tone(wc, 24)} stroke={INK} stroke-width="0.8" />
              <rect x={WX} y={WY - hW} width={WL} height={hW} fill={tone(wc, -4)} stroke={INK} stroke-width="0.8" />
              {stoneW
                ? <>{Array.from({ length: Math.floor(hW / 7) }, (_, i) => <path key={'c' + i} d={`M${WX},${f1(WY - (i + 1) * 7)} h${WL}`} stroke={INK} stroke-width="0.7" opacity="0.2" />)}{Array.from({ length: Math.floor(WL / 17) }, (_, i) => <rect key={'m' + i} x={WX + 3 + i * 17} y={WY - hW - 6} width="9" height="6" fill={tone(wc, 6)} stroke={INK} stroke-width="0.8" />)}</>
                : Array.from({ length: Math.floor(WL / 9) }, (_, i) => <path key={'p' + i} d={`M${WX + 9 + i * 9},${f1(WY - hW)} V${WY}`} stroke={INK} stroke-width="0.7" opacity="0.28" />)}
              {stoneW && [WX - 4, WX + WL + 4].map(x => { const [wx, wy] = G.world(x, WY + 6); return G.tower('t' + x, wx - 13, wy - 13, 26, hW + 16, V('stone')); })}
              <rect x={W / 2 - 34} y={WY - hW - 20} width="68" height={hW + 24} fill={tone(wc, -4)} stroke={INK} stroke-width="0.8" />
              <rect x={W / 2 - 34} y={WY - hW - 30} width="68" height="10" fill={tone(wc, 24)} stroke={INK} stroke-width="0.8" />
              {stoneW && [0, 1, 2, 3].map(i => <rect key={'g' + i} x={W / 2 - 31 + i * 17.6} y={WY - hW - 27} width="9.5" height="7" fill={tone(wc, 6)} stroke={INK} stroke-width="0.8" />)}
              <path d={`M${W / 2 - 15},${WY + 4} v${f1(-hW * 0.62)} a15,15 0 0 1 30,0 v${f1(hW * 0.62)} Z`} fill={V('door')} stroke={INK} stroke-width="0.8" />
              {[-28, 28].map(dx => { const [wx, wy] = G.world(W / 2 + dx, WY - hW - 25); return G.flag('f' + dx, wx, wy, 0, 22, glass[1]); })}
            </g>)}
          {U.map((u, i) => u.side === 0 && company(u, i))}
          {missiles && Array.from({ length: 10 }, (_, i) => { const up = i % 2 === 0, x0 = W / 2 - 230 + hash(i, 1, 4) * 460, dx = (hash(i, 2, 4) - 0.5) * 70, y0 = MID + (up ? 90 : -100), dy = up ? -170 : 170, l = Math.hypot(dx, dy); return (
            <g key={'ar' + i} class="arrow" style={`--dx:${dx.toFixed(0)}px;--dy:${dy}px;animation-delay:${-(i * 0.17).toFixed(2)}s`} pointer-events="none">
              <path d={`M${f1(x0)},${y0} l${f1(dx / l * 18)},${f1(dy / l * 18)}`} stroke={INK} stroke-width="1.6" stroke-linecap="round" />
            </g>); })}
          {met && !over && <g key={at} class="clash"><path transform={`translate(${W / 2} ${MID - (F.walls ? 24 : 6)}) scale(1.5)`} d="M0,-40 l10,22 l24,-4 l-16,18 l12,22 l-24,-10 l-18,18 l2,-26 l-22,-12 l24,-6 Z" fill={V('gold')} stroke={INK} stroke-width="1.4" stroke-linejoin="round" /></g>}
          <g pointer-events="none">
            <ellipse class="cloud" cx="0" cy="300" rx="300" ry="130" fill="url(#bt-cloud)" /><ellipse class="cloud late" cx="0" cy="660" rx="340" ry="140" fill="url(#bt-cloud)" />
            <rect x="-3000" y="-3000" width="7000" height="3200" fill="url(#bt-haze)" />
            <g class="birds">{[[0, 0], [16, 9], [-13, 12]].map(([x, y], i) => <path key={i} class="bird" style={`animation-delay:${-i * 0.17}s`} d={`M${x - 5},${y} q2.5,-3.5 5,0 q2.5,-3.5 5,0`} fill="none" stroke={INK} stroke-width="1.2" stroke-linecap="round" />)}</g>
          </g>
        </svg>
        <div class="scene-bar"><Btn small onClick={() => { ui.setTab('report'); ui.open({ k: 'map' }); }}>To the map</Btn><span class="scene-title">{F.title}</span></div>
        <div class="tallies">
          {[0, 1].map(s => (
            <div class={`tally ${s ? 'right' : ''} ${over && winner === s ? 'won' : ''}`} key={s}>
              <span class="tally-name"><span class="dot big" style={{ background: glass[s] }} /><b>{F.names[s]}</b><i>{s ? 'defends' : 'attacks'}{yours === s ? ' · yours' : ''}</i></span>
              <span class="tally-bar"><i style={{ width: `${F.n0[s] ? f.left[s] / F.n0[s] * 100 : 0}%`, background: glass[s] }} /></span>
              <span class="tally-n"><b>{f.left[s]}</b> of {F.n0[s]}{at > 0 && f.loss[s] > 0 && <em key={at}> −{f.loss[s]}</em>}</span>
            </div>))}
        </div>
        <div class="ticker">
          <div class="ticker-text"><b>{f.label}</b><span>{f.text || (f.loss[0] || f.loss[1] ? 'The lines hold.' : '')}</span></div>
          <div class="ticker-ctl">
            <Btn small disabled={at <= 0} onClick={() => { setRun(false); setAt(at - 1); }}>Back</Btn>
            <Btn small kind="seal" onClick={() => { if (over) { setAt(0); setRun(true); } else setRun(!run); }}>{over ? 'Again' : run ? 'Pause' : 'Play'}</Btn>
            <Btn small disabled={over} onClick={() => { setRun(false); setAt(at + 1); }}>Next</Btn>
          </div>
          <div class="ticker-bar"><span style={{ width: `${at / Math.max(1, frames.length - 1) * 100}%` }} /></div>
        </div>
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name="sword" size={38} tone="ruby" /><div><h3>{F.title}</h3><span class="muted">{r?.date}</span></div></div>
        {over && <div class={`note ${yours >= 0 && yours !== winner ? 'warn' : ''}`}><b>{F.names[winner]} holds the field.</b>{yours >= 0 ? (yours === winner ? ' The day is yours.' : ' The day is lost.') : ''}</div>}
        <h4>The account</h4>
        <ol class="rounds">
          {frames.map((x, i) => (
            <li key={i} class={i === at ? 'on' : i < at ? 'past' : ''}><button type="button" onClick={() => { setRun(false); setAt(i); }}><b>{x.label}</b>{i > 0 && (x.loss[0] > 0 || x.loss[1] > 0) && <span>{F.names[0]} −{x.loss[0]} · {F.names[1]} −{x.loss[1]}</span>}</button></li>))}
        </ol>
        <h4>The line-up</h4>
        <div class="lineup">{[0, 1].map(s => <div key={s}><b>{F.names[s]}</b>{U.filter(u => u.side === s).map(u => <span key={u.slot}><i>{u.slot}</i>{u.n ? `${u.n} ${u.what}` : u.what}{u.leader && u.n ? `, led by ${u.leader}` : ''}</span>)}</div>)}</div>
        <p class="muted small">Each figure stands for about {per} soldiers. The clerks record what a round cost each side, and the picture spreads those losses along the line.</p>
        {all.length > 1 && <div class="actions wrap">{all.map((x, i) => i !== p.i && <Btn small key={i} onClick={() => ui.open({ k: 'battle', rep: p.rep, i })}>{x.fight.title}</Btn>)}</div>}
      </aside>
    </div>
  );
}
