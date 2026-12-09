import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Game, Report } from '../engine';
import { Btn, useUI } from './ctx';
import { glassOf } from './art';
import { Icon } from './Act';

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

const W = 720, H = 860, S = 1.7, MID = 465;
function Company(p: { u: Unit; n: number; n0: number; per: number; glass: string; x: number; y: number; ran: boolean; out: boolean; hit: boolean; flip: boolean }) {
  const cols = 6, hero = p.n0 === 0, full = Math.max(1, Math.min(24, Math.ceil(p.n0 / p.per))), alive = hero ? (p.out ? 0 : 1) : p.n > 0 ? Math.max(1, Math.min(full, Math.ceil(p.n / p.per))) : 0, figs = [];
  const horse = /riders|knights/i.test(p.u.what), bow = /archers|wardens/i.test(p.u.what), spear = /spearmen|militia|riders/i.test(p.u.what);
  for (let i = 0; i < full; i++) {
    const r = Math.floor(i / cols), k = i % cols, fx = (p.flip ? -1 : 1) * (-r * 15), fy = (k - (cols - 1) / 2) * 11.5, dead = i >= alive;
    figs.push(dead
      ? <path key={i} d={`M${fx - 5},${fy + 2} h10`} stroke="var(--sc-lead)" stroke-width="2.4" stroke-linecap="round" opacity="0.32" />
      : (
        <g key={i} transform={`translate(${fx} ${fy})`}>
          {horse && <ellipse cx="0" cy="1" rx="7" ry="3.4" fill="var(--sc-wood)" stroke="var(--sc-lead)" stroke-width="1" />}
          {spear && <path d={`M${p.flip ? -4 : 4},-17 V2`} stroke="var(--sc-lead)" stroke-width="1.2" />}
          {bow && <path d={`M${p.flip ? -4 : 4},-12 q${p.flip ? -5 : 5},5 0,10`} fill="none" stroke="var(--sc-lead)" stroke-width="1.2" />}
          <path d="M-3.2,2 l0.9,-6.6 q2.3,-2.2 4.6,0 l0.9,6.6 Z" fill={p.glass} stroke="var(--sc-lead)" stroke-width="1" />
          <circle cx="0" cy="-7.6" r="2.6" fill="var(--sc-skin)" stroke="var(--sc-lead)" stroke-width="1" />
        </g>));
  }
  return (
    <g class={`company ${p.ran ? 'ran' : ''} ${p.out && !p.ran ? 'gone' : ''} ${p.hit ? 'hit' : ''}`} style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
      <g transform={`scale(${S})`}>
        <g class="company-in">{figs}</g>
        {p.u.leader && !p.out && <g transform={`translate(${p.flip ? 18 : -18} -30)`}><path d="M0,0 V-20 H14 L10,-15 L14,-10 H0" fill="var(--sc-gold)" stroke="var(--sc-lead)" stroke-width="1.3" stroke-linejoin="round" /></g>}
      </g>
      <text x={(p.flip ? 1 : -1) * ((Math.ceil(full / cols) - 1) * 15 * S + 30)} y="6" class="company-n" text-anchor="middle">{p.n > 0 ? p.n : ''}</text>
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
  const place = (u: Unit, i: number): [number, number] => {
    const mine = U.filter(x => x.side === u.side), frontN = mine.filter(x => f.front[U.indexOf(x)]), k = frontN.indexOf(u), dir = u.side ? 1 : -1;
    if (k >= 0) { const gap = Math.min(128, 560 / Math.max(1, frontN.length)), y = MID + (k - (frontN.length - 1) / 2) * gap; return [W / 2 + dir * (met ? (F.walls && u.side ? 92 : 46) : 128), y]; }
    const back = mine.filter(x => !f.front[U.indexOf(x)]), b = back.indexOf(u), gap = Math.min(128, 560 / Math.max(1, back.length));
    return [W / 2 + dir * 268, MID + (b - (back.length - 1) / 2) * gap];
  };
  const winner = F.atkWon ? 0 : 1, yours = pa === P.id ? 0 : pd === P.id ? 1 : -1;
  return (
    <div class="scene battle">
      <div class="scene-stage field">
        <svg class="battle-pic" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={F.title}>
          <defs><linearGradient id="bt-sky" gradientUnits="userSpaceOnUse" x1="0" y1="-80" x2="0" y2="150"><stop offset="0" stop-color="var(--sc-sky1)" /><stop offset="1" stop-color="var(--sc-sky2)" /></linearGradient></defs>
          <rect x="-3000" y="-3000" width="7000" height="3150" fill="url(#bt-sky)" />
          {[-1, 0, 1].map(i => <path key={i} transform={i ? `translate(${i < 0 ? 0 : 2 * W} 0) scale(-1 1)` : undefined} d="M0,150 Q120,96 240,138 T480,126 T720,112 V160 H0 Z" fill="var(--sc-far)" stroke="var(--sc-lead)" stroke-width="2" />)}
          <rect x="-3000" y="150" width="7000" height="4000" fill="var(--sc-grass)" /><path d="M-3000,150 H4000" stroke="var(--sc-lead)" stroke-width="2" />
          {Array.from({ length: 34 }, (_, i) => <path key={i} d={`M${(i * 137) % W},${190 + ((i * 71) % (H - 240))} q4,-9 8,0`} fill="none" stroke="var(--sc-grass2)" stroke-width="2" />)}
          {F.walls > 0 && <g><rect x={W / 2 + 18} y="170" width={10 + F.walls * 4} height={H - 190} fill="var(--sc-stone)" stroke="var(--sc-lead)" stroke-width="2" />{Array.from({ length: Math.floor((H - 190) / 42) }, (_, i) => <rect key={i} x={W / 2 + 14} y={176 + i * 42} width={18 + F.walls * 4} height="13" fill="var(--sc-stone2)" stroke="var(--sc-lead)" stroke-width="1.5" />)}</g>}
          {U.map((u, i) => { const [x, y] = place(u, i); return <Company key={`${u.side}-${u.slot}`} u={u} n={f.n[i]} n0={u.n} per={per} glass={glass[u.side]} x={x} y={y} ran={f.ran[i]} out={f.out[i]} hit={at > 0 && f.loss[u.side] > 0 && f.front[i] && !f.out[i]} flip={u.side === 1} />; })}
          {met && !over && <g key={at} class="clash"><path transform={`translate(${W / 2 + (F.walls ? 6 : 0)} ${MID}) scale(1.5)`} d="M0,-40 l10,22 l24,-4 l-16,18 l12,22 l-24,-10 l-18,18 l2,-26 l-22,-12 l24,-6 Z" fill="var(--sc-gold)" stroke="var(--sc-lead)" stroke-width="2" stroke-linejoin="round" /></g>}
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
