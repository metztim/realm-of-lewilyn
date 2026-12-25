import { useEffect, useMemo, useState } from 'preact/hooks';
import { fmt, type Game } from '../engine';
import { Btn, useUI } from './ctx';
import { Shield, glassOf } from './art';
import { Medal } from './Medal';
import { Face } from './paint';
import { Icon } from './Act';
import { Plaque } from './Parts';
import { useDark } from './theme';
import { hash } from './hash';
import { Field, piece, rampart, ranks, useSoldiers } from './troops';
import { fightsIn, type Fight, type Unit } from './fights';
export { fightsIn, type Fight };

// A battle from the report, played back on a field. The clerks write down the line-up, what each round cost
// each side, and which companies broke; the picture is drawn from those lines and from nothing else.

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

const W = 720, H = 860, MID = 440;
const f1 = (n: number) => n.toFixed(1);
/** One company: its soldiers in ranks, the fallen left where they stood, a banner if a leader is with them, and the count behind. */
function Company(p: { u: Unit; n: number; n0: number; per: number; glass: string; x: number; y: number; ran: boolean; out: boolean; hit: boolean; fight: boolean; up: boolean; night: boolean }) {
  const hero = p.n0 === 0, full = Math.max(1, Math.min(24, Math.ceil(p.n0 / p.per))), alive = hero ? (p.out ? 0 : 1) : p.n > 0 ? Math.max(1, Math.min(full, Math.ceil(p.n / p.per))) : 0;
  const R = ranks({ full, alive, glass: p.glass, up: p.up, night: p.night, fight: p.fight, what: p.u.what });
  const ty = p.up ? R.rows * R.RH + 14 : -(R.rows - 1) * R.RH - R.tall - 12;
  return (
    <g class={`company ${p.ran ? 'ran' : ''} ${p.out && !p.ran ? 'gone' : ''} ${p.hit ? 'hit' : ''}`} style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
      {p.u.leader && !p.out && piece({ n: 'standard', x: -R.width / 2 - 6, y: p.up ? 2 : -2, s: 0.74, cloth: p.glass, night: p.night })}
      <g class="company-in">{R.figs}</g>
      <text x="0" y={f1(ty + 6)} class="company-n" text-anchor="middle">{p.n > 0 ? p.n : ''}</text>
    </g>
  );
}

function sideGlass(g: Game, name: string, fallback: string): [string, number] {
  const f = Object.values(g.forces).find(x => x.name === name);
  if (!f) return [fallback, -1];
  const fa = g.pos[f.pos]?.faction ?? 0; return [fa > 0 ? glassOf(fa) : fallback, f.pos];
}

export function BattleScene(p: { rep: number; i: number; /** Shown as a stop of the month's tour, which has its own way on. */ embedded?: boolean }) {
  const ui = useUI(), { g, P } = ui, r = P.reports[p.rep];
  const all = useMemo(() => fightsIn(r), [r]), F = all[p.i]?.fight;
  const frames = useMemo(() => F ? framesOf(F) : [], [F]);
  const [at, setAt] = useState(0), [run, setRun] = useState(true), night = useDark();
  useSoldiers();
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
  const missiles = at > 0 && /missile/i.test(f.label), company = (u: Unit, i: number) => { const [x, y] = place(u); return <Company key={`${u.side}-${u.slot}`} u={u} n={f.n[i]} n0={u.n} per={per} glass={glass[u.side]} x={x} y={y} ran={f.ran[i]} out={f.out[i]} hit={at > 0 && f.loss[u.side] > 0 && f.front[i] && !f.out[i]} fight={met && !over && f.front[i] && !f.out[i]} up={u.side === 0} night={night} />; };
  // the field lies where the fight was, if the clerks named a place the house knows
  const [px, py] = (() => { const l = Object.values(g.forces).find(x => x.type === 'location' && F.title.includes(x.name)), h = l || Object.values(g.forces).find(x => x.name === F.names[0] || x.name === F.names[1]); return h ? [h.x, h.y] : [0, 0]; })();
  // with nobody waiting behind the lines the picture comes closer
  const tall = F.walls || U.some(u => u.slot > 5) ? H : 660;
  /** Whoever leads a side, if the house knows the face; otherwise the host itself, or the arms it fights under. */
  const badge = (s: number) => { const names = U.filter(u => u.side === s && u.leader).map(u => u.leader), c = Object.values(g.chars).find(c => names.includes(c.name)), h = Object.values(g.forces).find(x => x.name === F.names[s]); return c ? <span class="medal"><Face c={c} g={g} size={56} /></span> : h ? <Medal g={g} f={h} /> : <Shield name={F.names[s]} faction={0} size={56} />; };
  const winner = F.atkWon ? 0 : 1, yours = pa === P.id ? 0 : pd === P.id ? 1 : -1;
  return (
    <div class="scene battle">
      <div class="scene-stage field">
        <Field g={g} x={px} y={py} />
        <svg class="battle-pic" viewBox={`0 ${MID - tall / 2} ${W} ${tall}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={F.title}>
          <defs><radialGradient id="bt-dust"><stop offset="0" stop-color="#e2cfa6" stop-opacity="0.75" /><stop offset="1" stop-color="#cdb486" stop-opacity="0" /></radialGradient></defs>
          {U.map((u, i) => u.side === 1 && company(u, i))}
          {F.walls > 0 && rampart({ x: W / 2, y: MID - 16, len: W - 20, lv: F.walls, cloth: glass[1], night })}
          {U.map((u, i) => u.side === 0 && company(u, i))}
          {missiles && Array.from({ length: 10 }, (_, i) => { const up = i % 2 === 0, x0 = W / 2 - 230 + hash(i, 1, 4) * 460, dx = (hash(i, 2, 4) - 0.5) * 70, y0 = MID + (up ? 90 : -100), dy = up ? -170 : 170, l = Math.hypot(dx, dy); return (
            <g key={'ar' + i} class="arrow" style={`--dx:${dx.toFixed(0)}px;--dy:${dy}px;animation-delay:${-(i * 0.17).toFixed(2)}s`} pointer-events="none">
              <path d={`M${f1(x0)},${y0} l${f1(dx / l * 18)},${f1(dy / l * 18)}`} stroke="#2a1c10" stroke-width="1.6" stroke-linecap="round" />
            </g>); })}
          {met && !over && <g key={at} class="clash">{[-190, -60, 80, 200].map((dx, i) => <ellipse key={i} cx={W / 2 + dx} cy={MID - (F.walls ? 24 : 6) + (i % 2) * 12} rx={86 + i * 7} ry="34" fill="url(#bt-dust)" />)}</g>}
        </svg>
        <div class={`scene-bar ${p.embedded ? 'bare' : ''}`}><span class="scene-title">{F.title.replace(/ \(\d+,\d+\)/, '')}</span></div>
        <div class="tallies">
          {[0, 1].map(s => (
            <div class={`tally ${s ? 'right' : ''} ${over ? (winner === s ? 'won' : 'lost') : ''}`} key={s} title={`${F.names[s]} ${s ? 'defends' : 'attacks'}${yours === s ? ', and it is yours' : ''}. ${f.left[s]} of ${F.n0[s]} still stand.`}>
              {badge(s)}
              <b class="tally-name">{F.names[s]}</b>
              <span class="tally-n"><b>{fmt(f.left[s])}</b>{at > 0 && f.loss[s] > 0 && <em key={at}>−{fmt(f.loss[s])}</em>}</span>
              <span class="tally-bar"><i style={{ width: `${F.n0[s] ? f.left[s] / F.n0[s] * 100 : 0}%`, background: glass[s] }} /></span>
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
      <Plaque label="The account">
        <div class="plaque-head"><Icon name="sword" size={38} tone="ruby" /><div><h3>{F.title}</h3><span class="muted">{r?.date}</span></div></div>
        {over && <div class={`note ${yours >= 0 && yours !== winner ? 'warn' : ''}`}><b>{F.names[winner]} holds the field.</b>{yours >= 0 ? (yours === winner ? ' The day is yours.' : ' The day is lost.') : ''}</div>}
        <ol class="rounds">
          {frames.map((x, i) => (
            <li key={i} class={i === at ? 'on' : i < at ? 'past' : ''}><button type="button" onClick={() => { setRun(false); setAt(i); }}><b>{x.label}</b>{i > 0 && (x.loss[0] > 0 || x.loss[1] > 0) && <span>{F.names[0]} −{x.loss[0]} · {F.names[1]} −{x.loss[1]}</span>}</button></li>))}
        </ol>
        <h4>The line-up</h4>
        <div class="lineup" title={`Each figure stands for about ${per} soldiers`}>{[0, 1].map(s => <div key={s}><b>{F.names[s]}</b>{U.filter(u => u.side === s).map(u => <span key={u.slot}><i>{u.slot}</i>{u.n ? `${u.n} ${u.what}` : u.what}{u.leader && u.n ? `, led by ${u.leader}` : ''}</span>)}</div>)}</div>
        {all.length > 1 && !p.embedded && <div class="actions wrap">{all.map((x, i) => i !== p.i && <Btn small key={i} onClick={() => ui.open({ k: 'battle', rep: p.rep, i })}>{x.fight.title}</Btn>)}</div>}
      </Plaque>
    </div>
  );
}
