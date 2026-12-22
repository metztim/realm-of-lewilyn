import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { dateStr, fmt, type Character, type Ev } from '../engine';
import { Btn, useUI } from './ctx';
import { Shield, glassOf, lookOf } from './art';
import { Bust } from './figure';
import { ICONS, Icon } from './Act';
import { Picture, TRADE_ICON } from './Town';
import { BattleScene } from './Battle';
import { landImage } from './Map';
import { alarms } from './counsel';
import { SEATS, first, type Seat } from './advisors';
import { moved, slidesOf, spotOf, type Line, type Slide } from './stops';
import { warningsOf } from './ahead';

// The month in pictures. When the courier returns, the report is walked through one stop at a time: the purse,
// each battle on its field, each force on the map with the road it took, each holding as a place, the people of
// the house with what each of them did, what the watchers saw, and the tidings. The written report stays where it was.

type Of<K extends Slide['k']> = Extract<Slide, { k: K }>;

/** The stops of the tour that is open, or nothing. */
export function useRecap() {
  const ui = useUI(), { g, P } = ui, at = ui.recap, r = at ? P.reports[at.rep] : undefined, prev = at ? P.reports[at.rep - 1] : undefined;
  const slides = useMemo(() => (r ? slidesOf(g, P, r, prev) : []), [r, prev, g]);
  const i = at ? Math.max(0, Math.min(slides.length - 1, at.i)) : 0;
  return { slides, i, r, rep: at?.rep ?? -1, latest: !!at && at.rep === P.reports.length - 1 };
}

// ---------- small parts ----------
function Lines(p: { lines: Line[]; big?: boolean }) {
  if (!p.lines.length) return null;
  return <ul class={`fx ${p.big ? 'big' : ''}`}>{p.lines.map((l, i) => <li key={i} class={l.tone ? `t-${l.tone}` : ''}><span class={`mark ${l.tone === 'bad' ? 'bad' : l.tone === 'good' ? 'fine' : 'idle'}`} /><span>{l.t}</span></li>)}</ul>;
}
function Tile(p: { label: string; n: number | string; d?: number | null; up?: 'good' | 'bad'; sub?: string }) {
  const d = p.d ?? 0, tone = !d || !p.up ? '' : (d > 0) === (p.up === 'good') ? 't-good' : 't-bad';
  return (
    <div class="tile">
      <span class="tile-l">{p.label}</span>
      <b class="tile-n">{typeof p.n === 'number' ? fmt(p.n) : p.n}</b>
      {p.d != null && d !== 0 && <span class={`tile-d ${tone}`}>{d > 0 ? '+' : '−'}{fmt(Math.abs(d))}</span>}
      {p.sub && <span class="tile-s">{p.sub}</span>}
    </div>
  );
}
/** Whoever of the house brings the news of a stop, with what they say. */
function Speaker(p: { c?: Character; seat?: Seat; as?: string; children: ComponentChildren }) {
  const ui = useUI(), c = p.c || (p.seat ? ui.seats[p.seat] : undefined);
  // With the council in the chat, the telling is done there; the stop keeps to its picture and its figures.
  if (ui.quiet) return null;
  return (
    <div class="opinion says">
      {c ? <Bust look={lookOf(ui.g, c)} size={34} /> : <Icon name="scroll" size={34} />}
      <div class="opinion-text"><em>{c ? `${first(c)}, ${p.as || (p.seat ? SEATS[p.seat].title : c.role.toLowerCase())}` : 'The clerks'}</em><span>{p.children}</span></div>
    </div>
  );
}
function Foot(p: { children?: ComponentChildren }) {
  const ui = useUI(), { slides, i } = useRecap(), next = slides[i + 1];
  return <div class="actions wrap recap-foot">{next && <Btn kind="seal" onClick={() => ui.tour(ui.recap!.rep, i + 1)}>Next: {next.title}</Btn>}{p.children}</div>;
}
function useBox(): [preact.RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null), [ar, setAr] = useState(1.25);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const read = () => { const b = el.getBoundingClientRect(); if (b.width > 40 && b.height > 40) setAr(Math.max(0.6, Math.min(2.4, b.width / b.height))); };
    read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, ar];
}

// ---------- a stretch of the map, with what moved on it ----------
interface Dot { x: number; y: number; icon: string; tone?: string; label?: string }
function Route(p: { points: number[][]; marches: { pts: number[][]; own: boolean }[]; dots: Dot[]; title: string }) {
  const ui = useUI(), { g, P } = ui, [ref, ar] = useBox(), [n, setN] = useState(0);
  const all = [...p.points, ...p.marches.flatMap(m => m.pts), ...p.dots.map(d => [d.x, d.y])].filter(q => q && q[0] >= 0 && q[1] >= 0);
  const box = useMemo(() => {
    if (!all.length) return null;
    let ax = Math.min(...all.map(q => q[0])) - 2, bx = Math.max(...all.map(q => q[0])) + 2, ay = Math.min(...all.map(q => q[1])) - 2, by = Math.max(...all.map(q => q[1])) + 2;
    let cols = bx - ax + 1, rows = by - ay + 1;
    if (cols / rows < ar) { const want = Math.ceil(rows * ar), d = want - cols; ax -= Math.floor(d / 2); bx += Math.ceil(d / 2); cols = want; }
    else { const want = Math.ceil(cols / ar), d = want - rows; ay -= Math.floor(d / 2); by += Math.ceil(d / 2); rows = want; }
    // keep the window on the map where it can be, without changing its shape
    if (ax < 0) { bx -= ax; ax = 0; } if (ay < 0) { by -= ay; ay = 0; }
    if (bx > g.w - 1) { ax = Math.max(0, ax - (bx - g.w + 1)); bx = g.w - 1; } if (by > g.h - 1) { ay = Math.max(0, ay - (by - g.h + 1)); by = g.h - 1; }
    const cols2 = bx - ax + 1;
    return { ax, ay, bx, by, cols: cols2, rows: by - ay + 1, cell: Math.max(40, Math.min(120, Math.floor(1560 / cols2))) };
  }, [all.map(q => q.join(',')).join(';'), ar, g.w, g.h]);
  const CELL = box?.cell || 64, K = CELL / 64;
  const url = useMemo(() => (box ? landImage(ui, box.ax, box.ay, box.bx, box.by, CELL) : ''), [box, ui.ver, g]);
  const X = (x: number) => (x - (box?.ax || 0) + 0.5) * CELL, Y = (y: number) => (y - (box?.ay || 0) + 0.5) * CELL;
  const lines = useRef<(SVGPathElement | null)[]>([]), flags = useRef<(SVGGElement | null)[]>([]);
  const moving = p.marches.filter(m => m.pts.length > 1);
  // the roads are walked: each line is drawn out behind its banner
  useEffect(() => {
    if (!box || !moving.length) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = performance.now(), DUR = 3000;
    const legs = moving.map(m => { const pts = m.pts.map(q => [X(q[0]), Y(q[1])]), ds = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])); return { pts, ds, len: ds.reduce((a, b) => a + b, 0) || 1 }; });
    let raf = 0;
    const step = (now: number) => {
      const f = still ? 1 : Math.min(1, (now - t0 - 500) / DUR), e = f <= 0 ? 0 : f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      legs.forEach((L, k) => {
        let d = L.len * e, i = 0; while (i < L.ds.length - 1 && d > L.ds[i]) { d -= L.ds[i]; i++; }
        const a = L.pts[i], b = L.pts[i + 1], u = Math.min(1, d / (L.ds[i] || 1)), x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
        lines.current[k]?.setAttribute('stroke-dashoffset', String(1 - e));
        flags.current[k]?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      });
      if (f < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [box, n, moving.map(m => m.pts.length).join(',')]);
  const glass = glassOf(P.faction);
  const banner = (own: boolean) => own
    ? <><path d="M0,4 V-34" stroke="var(--lead)" stroke-width="3.4" stroke-linecap="round" /><path d="M1.5,-34 H27 L20,-25.5 L27,-17 H1.5 Z" fill={glass} stroke="var(--lead)" stroke-width="2.4" stroke-linejoin="round" /><ellipse cx="0" cy="5" rx="7" ry="3" fill="var(--lead)" opacity=".35" /></>
    : <circle r="8" cy="-4" fill="var(--well)" stroke="var(--lead)" stroke-width="3" />;
  return (
    <div class="route" ref={ref}>
      {box && (
        <svg class="route-pic" style={{ '--k': K.toFixed(2) }} viewBox={`0 0 ${box.cols * CELL} ${box.rows * CELL}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={p.title}>
          <image href={url} x="0" y="0" width={box.cols * CELL} height={box.rows * CELL} preserveAspectRatio="none" />
          {moving.map((m, k) => { const d = m.pts.map((q, i) => `${i ? 'L' : 'M'}${X(q[0])},${Y(q[1])}`).join(' '); return (
            <g key={k}>
              <path d={d} class="route-halo" />
              <path d={d} class={`route-line ${m.own ? 'own' : ''}`} pathLength={1} stroke-dasharray="1" stroke-dashoffset="1" ref={el => { lines.current[k] = el; }} />
              <circle cx={X(m.pts[0][0])} cy={Y(m.pts[0][1])} r="6" class="route-from" />
            </g>); })}
          {p.dots.map((d, k) => (
            <g key={'d' + k} transform={`translate(${X(d.x)} ${Y(d.y)}) scale(${K.toFixed(2)})`} class={`route-dot ${d.tone || ''}`}>
              <circle r="15" class="ico-lead" /><circle r="13" class="ico-glass" />
              <g transform="scale(0.78) translate(-12 -12)"><path d={ICONS[d.icon] || ICONS.star} class="ico-sign" fill-rule="evenodd" /></g>
              {d.label && <text y="34" class="route-name" text-anchor="middle">{d.label}</text>}
            </g>))}
          {moving.map((m, k) => <g key={'f' + k} ref={el => { flags.current[k] = el; }} transform={`translate(${X(m.pts[0][0])} ${Y(m.pts[0][1])})`}><g transform={`scale(${(K * 1.25).toFixed(2)})`}>{banner(m.own)}</g></g>)}
        </svg>
      )}
      {!box && <div class="scene-empty"><p>The mapmakers have nothing to show here.</p></div>}
      {moving.length > 0 && <div class="route-ctl"><Btn small onClick={() => setN(n + 1)}>Show the march again</Btn></div>}
    </div>
  );
}
const dotOf = (e: Ev): Dot | null => (e.k === 'battle' ? { x: e.x, y: e.y, icon: 'sword', tone: e.won ? 'emerald' : 'ruby' } : e.k === 'mark' ? { x: e.x, y: e.y, icon: 'star', tone: e.tone === 'bad' ? 'ruby' : e.tone === 'good' ? 'emerald' : 'gold' } : null);

// ---------- the stops ----------
function Purse(p: { s: Of<'purse'>; latest: boolean }) {
  const ui = useUI(), { g, P } = ui, s = p.s, earned = s.made.reduce((a, x) => a + x.n, 0), other = s.income == null ? 0 : s.income - earned + s.pay;
  const rows: { label: string; n: number }[] = [...s.made.map(x => ({ label: x.name, n: x.n })), ...(other ? [{ label: other > 0 ? 'Spoils, sales, gifts, and fees' : 'Works, purchases, and fees', n: other }] : []), ...(s.pay ? [{ label: 'Pay for the soldiers and your people', n: -s.pay }] : [])];
  const top = Math.max(1, ...rows.map(x => Math.abs(x.n))), next = p.latest ? ui.ahead.outlook.months[0] : undefined;
  return (
    <div class="scene recap-scene">
      <div class="scene-stage ledger">
        <div class="ledger-in">
          <Shield name={P.name} faction={P.faction} size={96} />
          <div class="ledger-sum"><span class="eyebrow">The treasury</span><b>{fmt(s.crowns)}</b><span class="ledger-u">crowns</span></div>
          {s.income != null && <div class={`ledger-d ${s.income >= 0 ? 't-good' : 't-bad'}`}><span>{s.income >= 0 ? '+' : '−'}{fmt(Math.abs(s.income))} in {p.s.kicker.replace(/^What | brought in$/g, '')}</span></div>}
          {rows.length > 0 && (
            <div class="flow" role="table" aria-label="What came in and what went out">
              {rows.map((x, i) => (
                <div class="flow-row" role="row" key={i}>
                  <span class="flow-l" role="cell">{x.label}</span>
                  <span class="flow-bar" role="presentation"><i class={x.n >= 0 ? 'in' : 'out'} style={{ width: `${Math.abs(x.n) / top * 100}%` }} /></span>
                  <span class={`flow-n ${x.n >= 0 ? 't-good' : 't-bad'}`} role="cell">{x.n >= 0 ? '+' : '−'}{fmt(Math.abs(x.n))}</span>
                </div>))}
            </div>
          )}
        </div>
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name="coin" size={38} tone="gold" /><div><h3>{s.title}</h3><span class="muted">{P.name}</span></div></div>
        {s.story.map((t, i) => <p key={i} class="plaque-note">{t}</p>)}
        {s.income != null && <Speaker seat="purse">{s.income >= 0 ? `The month closed ${fmt(s.income)} crowns to the good.` : `The month ran ${fmt(-s.income)} crowns short.`}{s.pay ? ` Pay took ${fmt(s.pay)}.` : ''}{next ? ` On the orders now on your desk, the treasury stands at ${fmt(next.crowns)} when this month ends.` : ''}</Speaker>}
        <div class="tiles"><Tile label="Renown" n={s.renown} /><Tile label="Rank among the houses" n={s.rank || '–'} />{!g.world && g.maxTurns > 0 && <Tile label="Months left" n={Math.max(0, g.maxTurns - g.turn + 1)} />}</div>
        <Lines lines={s.lines} />
        <Foot />
      </aside>
    </div>
  );
}

function Failed(p: { s: Of<'failed'> }) {
  return (
    <div class="scene recap-scene">
      <div class="scene-stage ledger"><div class="cries">{p.s.lines.map((l, i) => <div class="cry t-bad" key={i}><Icon name="cross" size={40} tone="ruby" /><p>{l.t}</p></div>)}</div></div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name="cross" size={38} tone="ruby" /><div><h3>{p.s.title}</h3><span class="muted">{p.s.kicker}</span></div></div>
        <p class="plaque-note">An order comes to nothing when what it needs is missing at the moment its turn comes: the crowns, the stone, a free action, a target within reach. Nothing else is lost by it.</p>
        <p class="plaque-note">Every choice the council offers is an order the rules allow, and each one shows what it would do before you give it.</p>
        <Foot />
      </aside>
    </div>
  );
}

function ForceStop(p: { s: Of<'force'>; latest: boolean }) {
  const ui = useUI(), { g, P } = ui, { slides } = useRecap(), s = p.s, f = g.forces[s.id], mine = !!f && f.pos === P.id, cmd = Object.values(g.chars).find(c => c.pos === P.id && c.name === s.row.Commander);
  const men = moved(s.row, s.prev, 'Soldiers'), str = moved(s.row, s.prev, 'Strength'), food = moved(s.row, s.prev, 'Food');
  const pts = s.march || [], end = pts.length ? pts[pts.length - 1] : s.at, dots = s.marks.map(dotOf).filter(Boolean) as Dot[];
  const said = s.march ? `We marched ${pts.length - 1} ${pts.length === 2 ? 'province' : 'provinces'} this month.` : s.fights.length ? 'We fought this month. The account is below.' : s.lines.length ? 'We did not march. This is how the month went.' : 'We kept our ground. Nothing to report.';
  return (
    <div class="scene recap-scene">
      <div class="scene-stage"><Route title={`${s.title} on the map`} points={end ? [end as number[]] : []} marches={s.march ? [{ pts: s.march, own: true }] : []} dots={dots} /></div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name="flag" size={38} tone="ruby" /><div><h3>{s.title}</h3><span class="muted">{String(s.row.Kind)} · at {String(s.row.At).replace('⁠', '')}</span></div></div>
        <Speaker c={cmd} seat={cmd ? undefined : 'host'} as={cmd ? 'in command' : undefined}>{said}</Speaker>
        <div class="tiles"><Tile label="Soldiers" n={men.n} d={men.d} up="good" /><Tile label="Strength" n={str.n} d={str.d} up="good" /><Tile label="Food carried" n={food.n} d={food.d} up="good" sub={men.n ? `${(food.n / men.n).toFixed(1)} months` : undefined} /></div>
        <Lines lines={s.lines} />
        <Foot>
          {s.fights.map(i => <Btn key={i} onClick={() => ui.tour(ui.recap!.rep, Math.max(0, slides.findIndex(x => x.key === `b${i}`)))}>Watch the battle</Btn>)}
          {p.latest && mine && !ui.locked && <Btn onClick={() => { ui.tour(null); ui.setFocus(f.id); ui.open({ k: 'map' }); ui.select(f.x, f.y, true); }}>Give it orders</Btn>}
        </Foot>
      </aside>
    </div>
  );
}

const GOOD_ICON: Record<string, string> = { food: 'wheat', iron: 'pick', gems: 'star', timber: 'tree', stone: 'stone', horses: 'horse', crowns: 'coin', wares: 'crate', spears: 'anvil', swords: 'sword', bows: 'bow', shields: 'shield', mail: 'shield' };
function HoldingStop(p: { s: Of<'holding'>; latest: boolean }) {
  const ui = useUI(), { g, P } = ui, s = p.s, f = g.forces[s.id], mine = !!f && !!f.loc && f.pos === P.id, stew = mine ? g.chars[f.loc!.steward] : undefined;
  const pop = moved(s.row, s.prev, 'People'), pros = moved(s.row, s.prev, 'Prosp.'), unrest = moved(s.row, s.prev, 'Unrest'), gar = moved(s.row, s.prev, 'Garrison'), store = moved(s.row, s.prev, 'Food');
  const madeFood = s.made.find(x => x.what === 'food')?.n || 0, top = Math.max(1, madeFood, s.eaten), enter = (part = '') => { ui.tour(null); ui.open({ k: 'city', id: s.id, part }); };
  const said = !s.eaten ? 'The holding is yours. Its first full month is still to come.' : madeFood >= s.eaten ? `The fields fed everyone, with ${fmt(madeFood - s.eaten)} food over for the granary.` : `We ate ${fmt(s.eaten - madeFood)} more food than the fields gave. The granary made up the rest.`;
  return (
    <div class="scene recap-scene city">
      <div class="scene-stage">
        {mine ? <Picture f={f} part="" onPart={k => (p.latest ? enter(k) : undefined)} /> : <Route title={s.title} points={s.at ? [s.at] : []} marches={[]} dots={s.at ? [{ x: s.at[0], y: s.at[1], icon: 'tower', label: s.title }] : []} />}
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name="tower" size={38} tone={/Seat/.test(String(s.row.Holding)) ? 'gold' : ''} /><div><h3>{s.title}</h3><span class="muted">{s.kicker} · walls {String(s.row.Walls)}</span></div></div>
        <Speaker c={stew && stew.force === s.id ? stew : undefined} seat={stew && stew.force === s.id ? undefined : 'land'} as={stew && stew.force === s.id ? 'steward' : undefined}>{said}</Speaker>
        {s.eaten > 0 && (
          <div class="flow tight" role="table" aria-label="Food made and eaten">
            <div class="flow-row" role="row"><span class="flow-l" role="cell">Food made</span><span class="flow-bar"><i class="in" style={{ width: `${madeFood / top * 100}%` }} /></span><span class="flow-n" role="cell">{fmt(madeFood)}</span></div>
            <div class="flow-row" role="row"><span class="flow-l" role="cell">Food eaten</span><span class="flow-bar"><i class="out" style={{ width: `${s.eaten / top * 100}%` }} /></span><span class="flow-n" role="cell">{fmt(s.eaten)}</span></div>
          </div>
        )}
        <div class="tiles">
          <Tile label="People" n={pop.n} d={pop.d} up="good" />
          <Tile label="Granary" n={store.n} d={store.d} up="good" sub={s.eaten ? `${(store.n / s.eaten).toFixed(1)} months` : undefined} />
          <Tile label="Prosperity" n={pros.n} d={pros.d} up="good" />
          <Tile label="Unrest" n={unrest.n} d={unrest.d} up="bad" />
          <Tile label="Garrison" n={gar.n} d={gar.d} up="good" />
        </div>
        {s.made.filter(x => x.what !== 'food').length > 0 && <><h4>Made this month</h4><div class="goods">{s.made.filter(x => x.what !== 'food').map(x => <span class="made-item" key={x.what}><Icon name={GOOD_ICON[x.what] || TRADE_ICON.craft} size={26} tone={x.what === 'crowns' ? 'gold' : ''} /><span><b>{fmt(x.n)}</b> {x.what}</span></span>)}</div></>}
        {s.work && <><h4>The labourers</h4><div class="gauge"><span class="gauge-l">In hand</span><span class="gauge-bar"><i style={{ width: `${s.work.pct}%` }} /></span><span class="gauge-t">{s.work.pct}%</span></div><p class="muted small">{s.work.what[0].toUpperCase()}{s.work.what.slice(1)}: {fmt(s.labour)} days of labour this month.</p></>}
        <Lines lines={s.lines} />
        <Foot>{p.latest && mine && <Btn onClick={() => enter()}>Enter {s.title}</Btn>}</Foot>
      </aside>
    </div>
  );
}

function People(p: { s: Of<'people'>; latest: boolean }) {
  const ui = useUI(), { g, P } = ui, s = p.s;
  return (
    <div class="scene recap-scene">
      <div class="scene-stage court">
        <div class="folk-wall">
          {s.folk.map(x => {
            const c = g.chars[x.id], mine = !!c && c.pos === P.id && c.state !== 'dead', name = String(x.row.Character).replace(/ \(C\d+\)/, '').replace(' (head of house)', ''), head = /head of house/.test(String(x.row.Character));
            const wounds = parseInt(String(x.row.Wounds), 10) || 0, tone = x.lines.some(l => l.tone === 'bad') ? 't-bad' : x.lines.some(l => l.tone === 'good') ? 't-good' : '';
            const body = (
              <>
                <span class="fc-face">{c ? <Bust look={lookOf(g, c)} size={76} /> : <Icon name="people" size={76} />}</span>
                <span class="fc-name"><b>{name}</b><i>{String(x.row.Role)}{head ? ', head of the house' : ''} · {String(x.row.With)}</i></span>
                {x.lines.length ? x.lines.map((l, i) => <span class={`fc-say ${l.tone ? `t-${l.tone}` : ''}`} key={i}>{l.t.startsWith(name) ? l.t.slice(name.length).trim().replace(/^./, ch => ch.toUpperCase()) : l.t}</span>) : <span class="fc-say none">{/CAPTIVE/.test(String(x.row.Standing)) ? 'Held captive.' : 'Nothing to report.'}</span>}
                {wounds > 0 && <span class="fc-w">Wounds {wounds} in a hundred</span>}
              </>
            );
            return p.latest && mine ? <button type="button" class={`folk-card ${tone}`} key={x.id} title={`Open ${name}`} onClick={() => { ui.tour(null); ui.open({ k: 'char', id: x.id }); }}>{body}</button> : <div class={`folk-card ${tone}`} key={x.id}>{body}</div>;
          })}
        </div>
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name="people" size={38} /><div><h3>{s.title}</h3><span class="muted">{s.kicker}</span></div></div>
        <p class="plaque-note">Each character has two actions a month, and the head of the house three. An action left unused is a month of rest.</p>
        {s.lines.length > 0 && <><h4>Also this month</h4><Lines lines={s.lines} /></>}
        {p.latest && <p class="muted small recap-hint">Click a face to open that character and give this month’s actions.</p>}
        <Foot />
      </aside>
    </div>
  );
}

function Watch(p: { s: Of<'watch'> }) {
  const ui = useUI(), { g, P } = ui, s = p.s, home = g.forces[P.home];
  const dots: Dot[] = [...s.rows.map(r => { const at = spotOf(r.At); return at ? { x: at[0], y: at[1], icon: 'flag', tone: r.Standing === 'Hostile' ? 'ruby' : '', label: String(r.Force) } : null; }).filter(Boolean) as Dot[], ...(s.marks.map(dotOf).filter(Boolean) as Dot[])];
  return (
    <div class="scene recap-scene">
      <div class="scene-stage"><Route title="What the watchers saw" points={home && home.pos === P.id && dots.length < 2 ? [[home.x, home.y]] : []} marches={s.marches.map(pts => ({ pts, own: false }))} dots={dots} /></div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name="eye" size={38} /><div><h3>{s.title}</h3><span class="muted">{s.kicker}</span></div></div>
        <Speaker seat="host">{s.rows.some(r => r.Standing === 'Hostile') ? 'Enemies are in the field within sight of us.' : s.rows.length ? 'Others are on the road near us. None of them is at war with us.' : 'Banners passed within sight of our watchers.'}</Speaker>
        <div class="sights">
          {s.rows.map((r, i) => { const at = spotOf(r.At); return (
            <button type="button" class={`sight ${r.Standing === 'Hostile' ? 't-bad' : ''}`} key={i} onClick={() => { if (at) { ui.tour(null); ui.select(at[0], at[1], true); } }}>
              <span class={`mark ${r.Standing === 'Hostile' ? 'bad' : 'idle'}`} /><span><b>{String(r.Force)}</b><i>{String(r.Of)} · {String(r.Kind).toLowerCase()} · {String(r.Soldiers)} · {String(r.Standing).toLowerCase()}</i></span>
            </button>); })}
        </div>
        <Foot />
      </aside>
    </div>
  );
}

function News(p: { s: Of<'news'> }) {
  const s = p.s, icon = (t: string): [string, string] => (/^WAR\./.test(t) ? ['sword', 'ruby'] : /^PEACE\./.test(t) ? ['heart', 'emerald'] : /deed|rolls|renown/i.test(t) ? ['crown', 'gold'] : /contest|purse|tourney|hunt|fair|crusade|heralds/i.test(t) ? ['flag', 'gold'] : ['scroll', '']);
  return (
    <div class="scene recap-scene">
      <div class="scene-stage ledger"><div class="cries">{s.cries.map((l, i) => { const [ic, tone] = icon(l.t); return <div class={`cry ${l.tone ? `t-${l.tone}` : ''}`} key={i}><Icon name={ic} size={40} tone={tone} /><p>{l.t}</p></div>; })}</div></div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name="scroll" size={38} /><div><h3>{s.title}</h3><span class="muted">{s.kicker}</span></div></div>
        {s.standing.length > 0 && <><h4>War and peace</h4><div class="sights">{s.standing.map((r, i) => <div class={`sight still ${r.Standing === 'At war' ? 't-bad' : ''}`} key={i}><span class={`mark ${r.Standing === 'At war' ? 'bad' : 'fine'}`} /><span><b>{String(r.Faction)}</b><i>{String(r.Standing)} · your council is {String(r['Your council is'])}</i></span></div>)}</div></>}
        <Foot />
      </aside>
    </div>
  );
}

function End(p: { latest: boolean; first: boolean }) {
  const ui = useUI(), { g, P } = ui, r = P.reports[ui.recap!.rep];
  const warn = p.latest && !g.over ? alarms(g, P) : [], ahead = p.latest && !ui.locked ? warningsOf(ui.ahead.outlook).filter(w => w.tone === 'bad') : [];
  const go = (unit: number) => { ui.tour(null); const c = g.chars[unit], f = g.forces[unit]; if (c) ui.open({ k: 'char', id: unit }); else if (f && f.type === 'location') ui.open({ k: 'city', id: unit }); else if (f) { ui.setFocus(unit); ui.open({ k: 'map' }); ui.select(f.x, f.y, true); } else { ui.open({ k: 'map' }); ui.setTab('council'); } };
  return (
    <div class="scene recap-scene">
      <div class="scene-stage ledger">
        <div class="ledger-in end">
          <Shield name={P.name} faction={P.faction} size={84} />
          <h2>{p.latest ? `It is now ${dateStr(g)}` : `That was ${r?.date}`}</h2>
          {p.latest && !ui.locked && !g.over ? (
            <div class="ways">
              <button type="button" class="way" onClick={() => { ui.tour(null); ui.walk(0); }}><Icon name="march" size={44} tone="gold" /><span><b>Walk the month in order</b><i>Every holding, every person, every force, one at a time, with the council’s choice at each.</i></span></button>
              <button type="button" class="way" onClick={() => { ui.tour(null); ui.open({ k: 'map' }); ui.setTab('council'); }}><Icon name="talk" size={44} /><span><b>Hear the whole council at once</b><i>All its choices on one page, and the months ahead as the orders stand.</i></span></button>
              <button type="button" class="way" onClick={() => { ui.tour(null); ui.open({ k: 'map' }); ui.setTab('report'); }}><Icon name="scroll" size={44} /><span><b>Read the written report</b><i>Every table and every line, as the clerks set it down.</i></span></button>
            </div>
          ) : <div class="actions"><Btn kind="seal" onClick={() => { ui.tour(null); ui.open({ k: 'map' }); ui.setTab('report'); }}>Back to the report</Btn></div>}
        </div>
      </div>
      <aside class="plaque">
        <div class="plaque-head"><Icon name="eye" size={38} tone="gold" /><div><h3>{warn.length || ahead.length ? 'Needs your eye' : 'Nothing presses'}</h3><span class="muted">{p.latest ? 'As the house stands today' : 'This is an older report'}</span></div></div>
        {!warn.length && !ahead.length && <p class="plaque-note">{p.latest ? 'No holding is hungry, nobody is in danger, and the clerks see no trouble in the six months ahead.' : 'Open the newest report to see what needs you now.'}</p>}
        {warn.length > 0 && <div class="alarms">{warn.map((a, i) => <button type="button" key={i} class={`alarm ${a.tone}`} onClick={() => go(a.unit)}><span class={`mark ${a.tone === 'bad' ? 'bad' : 'idle'}`} /><span>{a.text}</span></button>)}</div>}
        {ahead.length > 0 && <><h4>In the months ahead, as the orders stand</h4><div class="alarms">{ahead.map(w => <button type="button" key={w.key} class="alarm bad" onClick={() => go(w.unit ?? 0)}><span class="mark bad" /><span>{w.text}</span></button>)}</div></>}
        {p.first && <p class="plaque-note">Nothing can go badly wrong in a first month. Whatever you leave open, the council can fill in when you end the month.</p>}
      </aside>
    </div>
  );
}

// ---------- the tour ----------
/** The bar across the board while the tour is open: which stop, the others as dots, and the way on. */
export function RecapBar() {
  const ui = useUI(), { slides, i, r, rep } = useRecap();
  if (!ui.recap || !r || !slides.length) return null;
  const s = slides[i], next = slides[i + 1];
  return (
    <div class="round recap-bar noprint" role="navigation" aria-label="The month in pictures">
      <span class="round-n t">{r.briefing ? 'Briefing' : r.turn === 0 ? 'The opening' : r.date} · {i + 1} of {slides.length}</span>
      <span class="round-t still"><span class="t">{s.title}</span></span>
      <span class="round-sub t">{s.kicker}</span>
      <ol class="round-dots">
        {slides.map((x, k) => <li key={x.key}><button type="button" class={`round-dot ${k === i ? 'at' : ''} ${x.tone === 'bad' ? 'bad' : k < i ? 'done' : ''}`} title={x.title} aria-label={x.title} aria-current={k === i ? 'step' : undefined} onClick={() => ui.tour(rep, k)} /></li>)}
      </ol>
      <div class="round-acts">
        {i > 0 && <Btn small kind="quiet" onClick={() => ui.tour(rep, i - 1)}>Back</Btn>}
        {next && <Btn small kind="seal" onClick={() => ui.tour(rep, i + 1)}>Next: {next.title}</Btn>}
        <button type="button" class="x" title="Close the tour" aria-label="Close the tour" onClick={() => ui.tour(null)}><Icon name="cross" flat size={13} /></button>
      </div>
    </div>
  );
}

export function RecapScene() {
  const ui = useUI(), { slides, i, r, rep, latest } = useRecap();
  useEffect(() => {
    if (!ui.recap) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, select, textarea')) return;
      if (e.key === 'ArrowRight' && i < slides.length - 1) ui.tour(rep, i + 1);
      else if (e.key === 'ArrowLeft' && i > 0) ui.tour(rep, i - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [ui.recap, i, slides.length, rep]);
  if (!ui.recap || !r || !slides.length) return null;
  const s = slides[i];
  return (
    <div class="recap" key={s.key}>
      {s.k === 'purse' && <Purse s={s} latest={latest} />}
      {s.k === 'failed' && <Failed s={s} />}
      {s.k === 'battle' && <BattleScene rep={rep} i={s.i} embedded />}
      {s.k === 'force' && <ForceStop s={s} latest={latest} />}
      {s.k === 'holding' && <HoldingStop s={s} latest={latest} />}
      {s.k === 'people' && <People s={s} latest={latest} />}
      {s.k === 'watch' && <Watch s={s} />}
      {s.k === 'news' && <News s={s} />}
      {s.k === 'end' && <End latest={latest} first={r.turn === 0 || !!r.briefing} />}
    </div>
  );
}
