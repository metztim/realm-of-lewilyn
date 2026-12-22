import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fmt, type Character, type Ev } from '../engine';
import { Btn, useUI } from './ctx';
import { Shield, glassOf } from './art';
import { Face, Room } from './paint';
import { ICONS, Icon } from './Act';
import { Fact } from './Parts';
import { Picture, TRADE_ICON } from './Town';
import { BattleScene } from './Battle';
import { landImage } from './Map';
import type { Seat } from './advisors';
import { moved, slidesOf, spotOf, type Line, type Slide } from './stops';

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
function Lines(p: { lines: Line[] }) {
  if (!p.lines.length) return null;
  return <ul class="fx">{p.lines.map((l, i) => <li key={i} class={l.tone ? `t-${l.tone}` : ''}><span class={`mark ${l.tone === 'bad' ? 'bad' : l.tone === 'good' ? 'fine' : 'idle'}`} /><span>{l.t}</span></li>)}</ul>;
}
/** What stands beside the picture of a stop: its name, its numbers, and whatever happened there. */
function Caption(p: { icon: string; tone?: string; title: string; children?: ComponentChildren }) {
  return <aside class="caption"><header><Icon name={p.icon} size={34} tone={p.tone} /><h3>{p.title}</h3></header>{p.children}</aside>;
}
/** Whoever of the house brings the news of a stop says it as the stop opens. With an assistant at the table, the assistant does the telling. */
function useTold(text: string, c?: Character, seat?: Seat) {
  const ui = useUI(), who = c || (seat ? ui.seats[seat] : undefined);
  useEffect(() => { if (!(ui.link.seated && ui.link.heard)) ui.speak(who?.id || 0, text); }, []);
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
/** The house's own hall, behind whatever is told there. */
const InHall = () => <div class="backdrop" aria-hidden="true"><Room kind="hall" faction={useUI().P.faction} /></div>;
function Purse(p: { s: Of<'purse'>; latest: boolean }) {
  const ui = useUI(), { P } = ui, s = p.s, earned = s.made.reduce((a, x) => a + x.n, 0), other = s.income == null ? 0 : s.income - earned + s.pay;
  const rows: { label: string; n: number }[] = [...s.made.map(x => ({ label: x.name, n: x.n })), ...(other ? [{ label: other > 0 ? 'Spoils, sales, gifts' : 'Works, purchases, fees', n: other }] : []), ...(s.pay ? [{ label: 'Pay', n: -s.pay }] : [])];
  const top = Math.max(1, ...rows.map(x => Math.abs(x.n)));
  // the warning is the forecast's: what was spent once last month says nothing of the next
  const left = p.latest ? ui.ahead.outlook.months.findIndex(m => m.unpaid) : -1;
  useTold(left < 0 ? '' : left === 0 ? 'As things stand we cannot pay everyone this month.' : `At this rate we cannot pay everyone in ${left} ${left === 1 ? 'month' : 'months'}.`, undefined, 'purse');
  return (
    <div class="scene recap-scene">
      <InHall />
      <div class="scene-stage ledger">
        <div class="ledger-in">
          <Shield name={P.name} faction={P.faction} size={84} />
          <div class="ledger-sum"><b>{fmt(s.crowns)}</b><span class="ledger-u">crowns</span></div>
          {s.income != null && <div class={`ledger-d ${s.income >= 0 ? 't-good' : 't-bad'}`}><span>{s.income >= 0 ? '+' : '−'}{fmt(Math.abs(s.income))}</span></div>}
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
          <div class="signs"><Fact icon="crown" tone="gold" what="Renown" n={s.renown} />{!!s.rank && <Fact icon="star" what="Rank among the houses" n={`#${s.rank}`} />}</div>
          {s.story.map((t, i) => <p key={i} class="ledger-story">{t}</p>)}
          <Lines lines={s.lines} />
        </div>
      </div>
    </div>
  );
}

function Failed(p: { s: Of<'failed'> }) {
  return <div class="scene recap-scene"><InHall /><div class="scene-stage ledger"><div class="cries"><h2>{p.s.title}</h2>{p.s.lines.map((l, i) => <div class="cry t-bad" key={i}><Icon name="cross" size={40} tone="ruby" /><p>{l.t}</p></div>)}</div></div></div>;
}

function ForceStop(p: { s: Of<'force'>; latest: boolean }) {
  const ui = useUI(), { g, P } = ui, { slides } = useRecap(), s = p.s, f = g.forces[s.id], mine = !!f && f.pos === P.id, cmd = Object.values(g.chars).find(c => c.pos === P.id && c.name === s.row.Commander);
  const men = moved(s.row, s.prev, 'Soldiers'), str = moved(s.row, s.prev, 'Strength'), food = moved(s.row, s.prev, 'Food');
  const pts = s.march || [], end = pts.length ? pts[pts.length - 1] : s.at, dots = s.marks.map(dotOf).filter(Boolean) as Dot[];
  useTold(s.march ? `We marched ${pts.length - 1} ${pts.length === 2 ? 'province' : 'provinces'}.` : s.fights.length ? 'We fought.' : s.lines.length || ui.g.turn < 2 ? '' : 'We kept our ground.', cmd, 'host');
  return (
    <div class="scene recap-scene">
      <div class="scene-stage"><Route title={`${s.title} on the map`} points={end ? [end as number[]] : []} marches={s.march ? [{ pts: s.march, own: true }] : []} dots={dots} /></div>
      <Caption icon="flag" tone="ruby" title={s.title}>
        <div class="signs"><Fact icon="people" what="Soldiers" n={men.n} d={men.d} up="good" /><Fact icon="sword" what="Strength" n={str.n} d={str.d} up="good" /><Fact icon="wheat" tone="emerald" what={`Food carried${men.n ? `, enough for ${(food.n / men.n).toFixed(1)} months` : ''}`} n={food.n} d={food.d} up="good" /></div>
        <Lines lines={s.lines} />
        {(s.fights.length > 0 || (p.latest && mine && !ui.locked)) && <div class="actions wrap">
          {s.fights.map(i => <Btn small key={i} onClick={() => ui.tour(ui.recap!.rep, Math.max(0, slides.findIndex(x => x.key === `b${i}`)))}>Watch the battle</Btn>)}
          {p.latest && mine && !ui.locked && <Btn small onClick={() => { ui.tour(null); ui.setFocus(f.id); ui.open({ k: 'map' }); ui.select(f.x, f.y, true); }}>Give it orders</Btn>}
        </div>}
      </Caption>
    </div>
  );
}

const GOOD_ICON: Record<string, string> = { food: 'wheat', iron: 'pick', gems: 'star', timber: 'tree', stone: 'stone', horses: 'horse', crowns: 'coin', wares: 'crate', spears: 'anvil', swords: 'sword', bows: 'bow', shields: 'shield', mail: 'shield' };
function HoldingStop(p: { s: Of<'holding'>; latest: boolean }) {
  const ui = useUI(), { g, P } = ui, s = p.s, f = g.forces[s.id], mine = !!f && !!f.loc && f.pos === P.id, stew = mine ? g.chars[f.loc!.steward] : undefined;
  const pop = moved(s.row, s.prev, 'People'), pros = moved(s.row, s.prev, 'Prosp.'), unrest = moved(s.row, s.prev, 'Unrest'), store = moved(s.row, s.prev, 'Food');
  const madeFood = s.made.find(x => x.what === 'food')?.n || 0, enter = (part = '') => { ui.tour(null); ui.open({ k: 'city', id: s.id, part }); };
  useTold(!s.eaten ? '' : madeFood >= s.eaten ? `The fields fed everyone, with ${fmt(madeFood - s.eaten)} food over.` : `We ate ${fmt(s.eaten - madeFood)} more food than the fields gave.`, stew && stew.force === s.id ? stew : undefined, 'land');
  return (
    <div class="scene recap-scene city">
      <div class="scene-stage">
        {mine ? <Picture f={f} part="" onPart={k => (p.latest ? enter(k) : undefined)} /> : <Route title={s.title} points={s.at ? [s.at] : []} marches={[]} dots={s.at ? [{ x: s.at[0], y: s.at[1], icon: 'tower', label: s.title }] : []} />}
      </div>
      <Caption icon="tower" tone={/Seat/.test(String(s.row.Holding)) ? 'gold' : ''} title={s.title}>
        <div class="signs">
          <Fact icon="people" what="People" n={pop.n} d={pop.d} up="good" /><Fact icon="wheat" tone="emerald" what={`Food in store${s.eaten ? `, enough for ${(store.n / s.eaten).toFixed(1)} months` : ''}`} n={store.n} d={store.d} up="good" />
          <Fact icon="sun" tone="gold" what="Prosperity" n={pros.n} d={pros.d} up="good" /><Fact icon="flame" tone="ruby" what="Unrest" n={unrest.n} d={unrest.d} up="bad" />
        </div>
        {s.made.length > 0 && <div class="made" aria-label="Made this month">{s.made.map(x => <span class="made-item" key={x.what} title={`${fmt(x.n)} ${x.what} made`}><Icon name={GOOD_ICON[x.what] || TRADE_ICON.craft} flat size={16} /><b>+{fmt(x.n)}</b></span>)}</div>}
        {s.work && <div class="gauge" title={`${s.work.what}: ${fmt(s.labour)} days of labour this month`}><span class="gauge-l"><Icon name="hammer" flat size={16} /></span><span class="gauge-bar"><i style={{ width: `${s.work.pct}%` }} /></span><span class="gauge-t">{s.work.pct}%</span></div>}
        <Lines lines={s.lines} />
      </Caption>
    </div>
  );
}

function People(p: { s: Of<'people'>; latest: boolean }) {
  const ui = useUI(), { g, P } = ui, s = p.s;
  // whoever has something to tell stands first
  const folk = [...s.folk].sort((a, b) => +!!b.lines.length - +!!a.lines.length);
  return (
    <div class="scene recap-scene">
      <InHall />
      <div class="scene-stage court">
        <div class="folk-wall">
          {folk.map(x => {
            const c = g.chars[x.id], mine = !!c && c.pos === P.id && c.state !== 'dead', name = String(x.row.Character).replace(/ \(C\d+\)/, '').replace(' (head of house)', '');
            const wounds = parseInt(String(x.row.Wounds), 10) || 0, tone = x.lines.some(l => l.tone === 'bad') ? 't-bad' : x.lines.some(l => l.tone === 'good') ? 't-good' : '';
            const body = (
              <>
                <span class="fc-face">{c ? <Face c={c} g={g} size={76} /> : <Icon name="people" size={76} />}</span>
                <span class="fc-name"><b>{name}</b></span>
                {x.lines.map((l, i) => <span class={`fc-say ${l.tone ? `t-${l.tone}` : ''}`} key={i}>{l.t.startsWith(name) ? l.t.slice(name.length).trim().replace(/^./, ch => ch.toUpperCase()) : l.t}</span>)}
                {!x.lines.length && /CAPTIVE/.test(String(x.row.Standing)) && <span class="fc-say none">Held captive.</span>}
                {wounds > 0 && <span class="fk-wound" title={`Wounds: ${wounds} in a hundred`}><i style={{ width: `${Math.min(100, wounds)}%` }} /></span>}
              </>
            );
            return p.latest && mine ? <button type="button" class={`folk-card ${tone}`} key={x.id} title={`Open ${name}`} onClick={() => { ui.tour(null); ui.open({ k: 'char', id: x.id }); }}>{body}</button> : <div class={`folk-card ${tone}`} key={x.id}>{body}</div>;
          })}
          {s.lines.length > 0 && <div class="folk-also"><Lines lines={s.lines} /></div>}
        </div>
      </div>
    </div>
  );
}

function Watch(p: { s: Of<'watch'> }) {
  const ui = useUI(), { g, P } = ui, s = p.s, home = g.forces[P.home];
  const dots: Dot[] = [...s.rows.map(r => { const at = spotOf(r.At); return at ? { x: at[0], y: at[1], icon: 'flag', tone: r.Standing === 'Hostile' ? 'ruby' : '', label: String(r.Force) } : null; }).filter(Boolean) as Dot[], ...(s.marks.map(dotOf).filter(Boolean) as Dot[])];
  useTold(s.rows.some(r => r.Standing === 'Hostile') ? 'Enemies are in the field within sight of us.' : s.rows.length ? 'None of them is at war with us.' : '', undefined, 'host');
  return (
    <div class="scene recap-scene">
      <div class="scene-stage"><Route title="What the watchers saw" points={home && home.pos === P.id && dots.length < 2 ? [[home.x, home.y]] : []} marches={s.marches.map(pts => ({ pts, own: false }))} dots={dots} /></div>
      <Caption icon="eye" title={s.title}>
        <div class="sights">
          {s.rows.map((r, i) => { const at = spotOf(r.At); return (
            <button type="button" class={`sight ${r.Standing === 'Hostile' ? 't-bad' : ''}`} key={i} title={`${r.Kind}, ${String(r.Standing).toLowerCase()}`} onClick={() => { if (at) { ui.tour(null); ui.open({ k: 'map' }); ui.select(at[0], at[1], true); } }}>
              <span class={`mark ${r.Standing === 'Hostile' ? 'bad' : 'idle'}`} /><span><b>{String(r.Force)}</b><i>{String(r.Of)} · {String(r.Soldiers)}</i></span>
            </button>); })}
        </div>
      </Caption>
    </div>
  );
}

function News(p: { s: Of<'news'> }) {
  const s = p.s, icon = (t: string): [string, string] => (/^WAR\./.test(t) ? ['sword', 'ruby'] : /^PEACE\./.test(t) ? ['heart', 'emerald'] : /deed|rolls|renown/i.test(t) ? ['crown', 'gold'] : /contest|purse|tourney|hunt|fair|crusade|heralds/i.test(t) ? ['flag', 'gold'] : ['scroll', '']);
  return (
    <div class="scene recap-scene">
      <InHall />
      <div class="scene-stage ledger"><div class="cries">
        {s.cries.map((l, i) => { const [ic, tone] = icon(l.t); return <div class={`cry ${l.tone ? `t-${l.tone}` : ''}`} key={i}><Icon name={ic} size={40} tone={tone} /><p>{l.t}</p></div>; })}
        {s.standing.length > 0 && <div class="signs">{s.standing.map((r, i) => <span class="fact" key={i} title={`${r.Faction}: ${String(r.Standing).toLowerCase()}`}><Icon name={r.Standing === 'At war' ? 'sword' : 'heart'} size={26} tone={r.Standing === 'At war' ? 'ruby' : 'emerald'} /><b>{String(r.Faction)}</b></span>)}</div>}
      </div></div>
    </div>
  );
}

// ---------- the tour ----------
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
    </div>
  );
}
