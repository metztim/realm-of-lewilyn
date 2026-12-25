import type { ComponentChildren } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { fmt, type Character, type Ev } from '../engine';
import { Btn, useUI } from './ctx';
import { ART } from './pictures';
import { Face, Likeness, Room } from './paint';
import { Icon } from './Act';
import { Die } from './Die';
import { WordStop } from './Afar';
import { Fact } from './Parts';
import { Picture, TRADE_ICON } from './Town';
import { BattleScene } from './Battle';
import type { Seat } from './advisors';
import { first } from './counsel';
import { moved, slidesOf, spotOf, type Line, type Row, type Slide } from './stops';

// The month in pictures. When the courier returns, the report is walked through one stop at a time: the purse,
// each battle on its field, each force on the chart with the road it took, each holding as a place, the people of
// the house with what each of them did and what the die said to it, what the watchers saw, what travellers tell of
// far places, and the tidings. The written report stays where it was.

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
/** Whoever of the house brings the news of a stop says it as the stop opens. With an assistant at the table, the assistant does the telling, and on the very first page it is whoever shows the player round. */
function useTold(text: string, c?: Character, seat?: Seat) {
  const ui = useUI(), who = c || (seat ? ui.seats[seat] : undefined);
  useEffect(() => { if (ui.led !== 'tale' && !(ui.link.seated && ui.link.heard)) ui.speak(who?.id || 0, text); }, []);
}
/** A stop that is told on the chart itself: the marches are walked there, and what happened is marked where it was. */
function OnChart(p: { evs: Ev[]; at: number[][] }) {
  const ui = useUI();
  useEffect(() => { ui.showOnChart(p.evs, p.at); return () => ui.showOnChart(null); }, []);
  return null;
}

// ---------- the stops ----------
/** The room the house gathers in, behind whatever is told there. */
const InHall = () => { const ui = useUI(); return <div class="backdrop" aria-hidden="true"><Room kind={ui.role.room} faction={ui.P.faction} /></div>; };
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
          <div class="chest" style={`background-image:url(${ART['still-purse']})`} title={`${fmt(s.crowns)} crowns in the chest`}><b>{fmt(s.crowns)}</b>{s.income != null && <i class={s.income >= 0 ? 'up' : 'dn'}>{s.income >= 0 ? '+' : '−'}{fmt(Math.abs(s.income))}</i>}</div>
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
  const pts = s.march || [], end = pts.length ? pts[pts.length - 1] : s.at, evs: Ev[] = [...(s.march ? [{ k: 'march' as const, name: s.title, own: true, pts: s.march }] : []), ...s.marks];
  useTold(s.march ? `We marched ${pts.length - 1} ${pts.length === 2 ? 'province' : 'provinces'}.` : s.fights.length ? 'We fought.' : s.lines.length || ui.g.turn < 2 ? '' : 'We kept our ground.', cmd, 'host');
  return (
    <div class="scene on-chart">
      <OnChart evs={evs} at={end ? [end as number[]] : []} />
      <Caption icon="flag" tone="ruby" title={s.title}>
        <div class="signs"><Fact icon="people" what="Soldiers" n={men.n} d={men.d} up="good" /><Fact icon="sword" what="Strength" n={str.n} d={str.d} up="good" /><Fact icon="wheat" tone="emerald" what={`Food carried${men.n ? `, enough for ${(food.n / men.n).toFixed(1)} months` : ''}`} n={food.n} d={food.d} up="good" /></div>
        <Lines lines={s.lines} />
        {(s.fights.length > 0 || !!s.march || (p.latest && mine && !ui.locked)) && <div class="actions wrap">
          {s.march && <Btn small onClick={() => ui.showOnChart(evs, end ? [end as number[]] : [])}>Walk it again</Btn>}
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
    <div class={`scene ${mine ? 'recap-scene city' : 'on-chart'}`}>
      {!mine && <OnChart evs={[]} at={s.at ? [s.at] : []} />}
      {mine && <div class="scene-stage">
        {mine && <Picture f={f} part="" onPart={k => (p.latest ? enter(k) : undefined)} />}
      </div>}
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

/** The people of the house, each beside what came of their month. Where the die decided, it is thrown again here. */
function People(p: { s: Of<'people'>; latest: boolean }) {
  const ui = useUI(), { g, P } = ui, s = p.s, nameOf = (row: Row) => String(row.Character).replace(/ \(C\d+\)/, '').replace(' (head of house)', '');
  const busy = s.folk.filter(x => x.lines.length).sort((a, b) => +b.lines.some(l => l.roll) - +a.lines.some(l => l.roll)), idle = s.folk.filter(x => !x.lines.length); let thrown = 0;
  const open = (id: number) => { ui.tour(null); ui.open({ k: 'char', id }); }, mine = (id: number) => p.latest && g.chars[id]?.pos === P.id && g.chars[id].state !== 'dead';
  return (
    <div class="scene recap-scene">
      <InHall />
      <div class="deeds">
        {busy.map(x => { const c = g.chars[x.id], name = nameOf(x.row), wounds = parseInt(String(x.row.Wounds), 10) || 0; return (
          <section class="deedcard" key={x.id}>
            <button type="button" class="fk-pic" disabled={!mine(x.id)} title={mine(x.id) ? `Open ${name}` : name} onClick={() => open(x.id)}>{c && <Likeness c={c} g={g} />}{wounds > 0 && <span class="fk-wound" title={`Wounds: ${wounds} in a hundred`}><i style={{ width: `${Math.max(0, 100 - wounds)}%` }} /></span>}<b>{name.split(' ')[0]}</b></button>
            <div class="deed-lines">{x.lines.map((l, i) => <div class={`deed ${l.tone ? `t-${l.tone}` : ''}`} key={i}>{l.roll && <Die n={l.roll.d} need={l.roll.need} size={74} wait={400 + 420 * thrown++} />}<p>{l.t.startsWith(name) ? l.t.slice(name.length).trim().replace(/^./, ch => ch.toUpperCase()) : l.t}</p></div>)}</div>
          </section>); })}
        {s.lines.length > 0 && <div class="folk-also"><Lines lines={s.lines} /></div>}
        {idle.length > 0 && <div class="idlers">{idle.map(x => { const c = g.chars[x.id]; return c ? <button type="button" key={x.id} class="rail-item soul" disabled={!mine(x.id)} title={/CAPTIVE/.test(String(x.row.Standing)) ? `${nameOf(x.row)} is held captive` : `${nameOf(x.row)}, ${c.role}`} onClick={() => open(x.id)}><span class="medal"><Face c={c} g={g} size={54} /></span><b>{first(c)}</b></button> : null; })}</div>}
      </div>
    </div>
  );
}

function Watch(p: { s: Of<'watch'> }) {
  const ui = useUI(), { g, P } = ui, s = p.s, home = g.forces[P.home];
  const evs: Ev[] = [...s.marches, ...s.marks], at = s.rows.map(r => spotOf(r.At)).filter(Boolean) as number[][]; if (!at.length && home && home.pos === P.id) at.push([home.x, home.y]);
  useTold(s.rows.some(r => r.Standing === 'Hostile') ? 'Enemies are in the field within sight of us.' : s.rows.length ? 'None of them is at war with us.' : '', undefined, 'host');
  return (
    <div class="scene on-chart">
      <OnChart evs={evs} at={at} />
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
        {s.standing.length > 0 && <div class="cries-foot"><div class="signs">{s.standing.map((r, i) => <span class="fact" key={i} title={`${r.Faction}: ${String(r.Standing).toLowerCase()}`}><Icon name={r.Standing === 'At war' ? 'sword' : 'heart'} size={26} tone={r.Standing === 'At war' ? 'ruby' : 'emerald'} /><b>{String(r.Faction)}</b></span>)}</div></div>}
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
      {s.k === 'word' && <WordStop id={s.id} />}
      {s.k === 'news' && <News s={s} />}
    </div>
  );
}
