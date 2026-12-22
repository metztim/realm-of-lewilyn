import { useState } from 'preact/hooks';
import {
  GOODS, GUILDS, ITEMS, JOBLIST, LOCKIND, RACES, TROOPS, charsIn, defStr, efficiency, fmt, forcesAt, marketPrice, soldiers, stat, stewardOf, workName,
  type Character, type Force, type Job,
} from '../engine';
import { Btn, useUI } from './ctx';
import { Face } from './paint';
import { Actions, Icon, Stepper } from './Act';
import { actsOf, plannedActs } from './counsel';
import { UnitAhead } from './Outlook';
import { Formation } from './Army';
import { Fact, Ordered, Plaque } from './Parts';
import { GUILD_ICON, Picture, TRADE_ICON, TRADE_PLACE, standing, word } from './Town';

// A holding as a place to look at: its people at their trades, its walls, its guilds, its garrison.
// Every part of the picture can be clicked, and what is ordered there shows in the picture at once.

const label = (k: string) => GOODS[k]?.name || ITEMS[k]?.name || k;

// ---------- the plaque beside the picture ----------
function Meter(p: { label: string; value: number; max: number; text: string; tone?: string }) {
  return <div class="gauge"><span class="gauge-l">{p.label}</span><span class={`gauge-bar ${p.tone || ''}`}><i style={{ width: `${Math.max(0, Math.min(100, p.value / p.max * 100))}%` }} /></span><span class="gauge-t">{p.text}</span></div>;
}
function Chips<T extends string | number>(p: { value: T; opts: [T, string, string?][]; onPick: (v: T) => void; disabled?: boolean }) {
  return <div class="opts">{p.opts.map(([v, l, s]) => <button type="button" key={String(v)} disabled={p.disabled} class={`opt ${v === p.value ? 'on' : ''}`} onClick={() => p.onPick(v)}><b>{l}</b>{s && <span>{s}</span>}</button>)}</div>;
}

/** What a work costs, each thing marked when the house does not have it. */
const Cost = (p: { of: [string, number, number?][] }) => <div class="cost">{p.of.map(([l, n, has]) => <span key={l} class={has != null && has < n ? 'short' : ''} title={has != null ? `${fmt(has)} in hand` : undefined}><b>{fmt(n)}</b>{l.toLowerCase()}</span>)}</div>;

function Trade(p: { f: Force; job: Job; onPart: (k: string) => void }) {
  const ui = useUI(), { g } = ui, f = p.f, L = f.loc!, st = standing(ui, f), a = st.alloc, j = p.job, prov = g.map[f.y * g.w + f.x];
  const setShare = (v: number) => {
    const n = { ...a, [j]: Math.max(0, Math.min(100, Math.round(v))) };
    let over = JOBLIST.reduce((s, x) => s + (n[x] || 0), 0) - 100;
    while (over > 0) { const big = JOBLIST.filter(x => x !== j && n[x] > 0).sort((x, y) => n[y] - n[x])[0]; if (!big) break; const t = Math.min(over, n[big]); n[big] -= t; over -= t; }
    ui.give('P1', f.id, { alloc: n }, '');
  };
  const setShop = (key: string, v: string) => ui.give('P2', f.id, { smith: st.smith, armour: st.armour, wares: st.wares ? 'wares' : 'crowns', [key]: v }, '');
  // what the land gives this trade, in five
  const soil: Partial<Record<Job, [string, number]>> = { farm: ['Soil', prov.fert], mine: ['Iron', prov.iron], wood: ['Timber', prov.timber], quarry: ['Stone', prov.stone] }, land = soil[j];
  const NOTE: Record<Job, string> = {
    farm: 'Every head eats one food a month, and soldiers eat too.', mine: 'Iron for the smiths, and gems where the rock holds them.', wood: 'Timber for building and for the workshops.',
    quarry: 'Stone for walls and guilds.', craft: 'Crowns at home, or wares to sell far away for more.', smith: 'Iron and timber become arms.',
    armour: 'Shields and mail.', herd: 'Horses for riders and knights.', labour: 'Builds what is in hand: walls, guilds, a marketplace.',
  };
  return (
    <>
      <div class="plaque-head"><Icon name={TRADE_ICON[j]} size={38} /><div><h3>{TRADE_PLACE[j]}</h3><span class="muted">{NOTE[j]}</span></div></div>
      {land && <div class="land" title={`${land[0]} here is ${word(land[1])}`}><span>{land[0]}</span><span class="pips">{[0.15, 0.5, 0.8, 1.1, 1.4].map(t => <i key={t} class={land[1] >= t ? 'on' : ''} />)}</span></div>}
      <div class="share">
        <div class="share-n"><b>{a[j] || 0}%</b><span>{fmt(L.pop * (a[j] || 0) / 100)} people</span></div>
        <div class="share-ctl">
          <button type="button" class="nudge" disabled={ui.locked || (a[j] || 0) <= 0} onClick={() => setShare((a[j] || 0) - 5)} aria-label="Five in a hundred fewer"><span>−5</span></button>
          <input type="range" min={0} max={100} value={a[j] || 0} disabled={ui.locked} aria-label={`Share of the people at ${TRADE_PLACE[j]}`} onInput={e => setShare(+(e.target as HTMLInputElement).value)} />
          <button type="button" class="nudge" disabled={ui.locked || (a[j] || 0) >= 100} onClick={() => setShare((a[j] || 0) + 5)} aria-label="Five in a hundred more"><span>+5</span></button>
        </div>
      </div>
      <Shares f={f} part={j} onPart={p.onPart} />
      {j === 'smith' && <><Chips value={st.smith} disabled={ui.locked} opts={[['spears', 'Spears'], ['swords', 'Swords'], ['bows', 'Bows']]} onPick={v => setShop('smith', v)} /></>}
      {j === 'armour' && <><Chips value={st.armour} disabled={ui.locked} opts={[['shields', 'Shields'], ['mail', 'Mail']]} onPick={v => setShop('armour', v)} /></>}
      {j === 'craft' && <><Chips value={st.wares ? 'wares' : 'crowns'} disabled={ui.locked} opts={[['crowns', 'Crowns'], ['wares', 'Wares', 'to sell far away for more']]} onPick={v => setShop('wares', v)} /></>}
      {j === 'labour' && (L.works.length ? <>{L.works.map((w, i) => <Meter key={i} label={workName(w.kind)} value={w.done} max={w.need} text={`${Math.round(w.done / w.need * 100)}%`} />)}</> : <p class="muted">Nothing is being built. Pick the walls, the square, or an empty plot in the picture.</p>)}
    </>
  );
}

function Keep(p: { f: Force }) {
  const ui = useUI(), { g, P } = ui, f = p.f, L = f.loc!, st = standing(ui, f), stew = stewardOf(g, f);
  const here = forcesAt(g, f.x, f.y).filter(x => x.pos === P.id).flatMap(x => charsIn(g, x.id)).filter(c => c.pos === P.id);
  const named = P.orders.find(o => o.code === 'B2' && here.some(c => c.id === o.who));
  const set = (key: 'rations' | 'tax', v: number) => ui.give('P3', f.id, { rations: st.rations, tax: st.tax, [key]: v }, '');
  return (
    <>
      <div class="plaque-head"><Icon name="crown" size={38} tone="gold" /><div><h3>The {L.kind === 'castle' || L.kind === 'city' ? 'keep' : 'hall'}</h3></div></div>
      <h4>Rations</h4>
      <Chips value={st.rations} disabled={ui.locked} opts={[[0.75, 'Lean', 'more unrest'], [1, 'Ordinary'], [1.25, 'Generous', 'more growth']]} onPick={v => set('rations', v)} />
      <h4>Taxes</h4>
      <Chips value={st.tax} disabled={ui.locked} opts={[[0.6, 'Light', 'less unrest'], [1, 'Customary'], [1.5, 'Heavy', 'more unrest']]} onPick={v => set('tax', v)} />
      <h4>The steward</h4>
      {!stew && !named && <p class="plaque-note">Nobody keeps the holding. A steward raises what it makes and calms the people.</p>}
      <div class="folk">{here.map(c => (
        <button type="button" key={c.id} class={`person ${(named ? named.who : stew?.id) === c.id ? 'on' : ''}`} disabled={ui.locked || stew?.id === c.id} onClick={() => ui.give('B2', c.id, {})} title={stew?.id === c.id ? 'The steward' : `Make ${c.name} steward`}>
          <Face c={c} g={g} size={30} /><span><b>{c.name}</b><i>Stewardship {stat(c, 'steward')}</i></span>
        </button>))}
        {!here.length && <span class="muted">No character of yours is here.</span>}
      </div>
    </>
  );
}

function Walls(p: { f: Force }) {
  const ui = useUI(), f = p.f, L = f.loc!, need = 60 * (L.walls + 1), has = f.stock.stone || 0, ordered = ui.P.orders.some(o => o.who === f.id && o.code === 'E1'), busy = L.works.find(w => w.kind === 'walls');
  return (
    <>
      <div class="plaque-head"><Icon name="tower" size={38} /><div><h3>The walls</h3><span class="muted">{L.breach ? `Breached by ${L.breach}. ` : ''}The garrison stands at {fmt(defStr(ui.g, f))} behind them.</span></div></div>
      <div class="pips big">{[1, 2, 3, 4, 5].map(i => <i key={i} class={i <= L.walls - L.breach ? 'on' : i <= L.walls ? 'hurt' : ''} />)}</div>
      {busy ? <Meter label="Rising" value={busy.done} max={busy.need} text={`${Math.round(busy.done / busy.need * 100)}%`} />
        : L.walls >= 5 ? <p class="muted">The walls stand as high as walls can.</p>
        : <>
          <Cost of={[['Stone', need, has], ['Days of labour', 120 * (L.walls + 1)]]} />
          <div class="actions"><Btn kind="seal" disabled={ui.locked || ordered || has < need} onClick={() => ui.give('E1', f.id, {})}>{ordered ? 'Ordered for this month' : 'Raise the walls'}</Btn></div>
        </>}
    </>
  );
}

function Guild(p: { f: Force; kind?: string }) {
  const ui = useUI(), { P } = ui, f = p.f, L = f.loc!, own = p.kind ? L.guilds.find(x => x.kind === p.kind) : undefined;
  const can = P.crowns >= 500 && (f.stock.timber || 0) >= 60 && (f.stock.stone || 0) >= 40, picked = P.orders.find(o => o.who === f.id && o.code === 'E2')?.p.kind;
  if (own && p.kind) {
    const G = GUILDS[p.kind], up = P.orders.some(o => o.who === f.id && o.code === 'E3' && o.p.kind === p.kind), c = own.lvl;
    return (
      <>
        <div class="plaque-head"><Icon name={GUILD_ICON[p.kind] || 'star'} size={38} tone="amethyst" /><div><h3>{G.name}</h3><span class="muted">{G.desc}</span></div></div>
        <div class="pips big">{[1, 2, 3].map(i => <i key={i} class={i <= own.lvl ? 'on' : ''} />)}</div>
        {own.lvl < 3
          ? <><Cost of={[['Crowns', 500 * c, P.crowns], ['Timber', 40 * c, f.stock.timber || 0], ['Stone', 40 * c, f.stock.stone || 0], ['Days of labour', 200 * c]]} /><div class="actions"><Btn kind="seal" disabled={ui.locked || up} onClick={() => ui.give('E3', f.id, { kind: p.kind })}>{up ? 'Ordered for this month' : 'Enlarge the guild'}</Btn></div></>
          : <p class="muted">The guild is as large as a guild can be.</p>}
      </>
    );
  }
  return (
    <>
      <div class="plaque-head"><Icon name="plus" size={38} /><div><h3>Found a guild</h3></div></div>
      <Cost of={[['Crowns', 500, P.crowns], ['Timber', 60, f.stock.timber || 0], ['Stone', 40, f.stock.stone || 0], ['Days of labour', 200]]} />
      <div class="cards">{Object.entries(GUILDS).filter(([k]) => !L.guilds.some(x => x.kind === k) && !L.works.some(w => w.kind === 'guild:' + k)).map(([k, G]) => (
        <button type="button" key={k} class={`pickcard ${picked === k ? 'on' : ''}`} disabled={ui.locked || !can} onClick={() => { const old = P.orders.find(o => o.who === f.id && o.code === 'E2'); if (old) ui.strike(old.uid); ui.give('E2', f.id, { kind: k }); }}>
          <Icon name={GUILD_ICON[k] || 'star'} tone="amethyst" /><span class="pc-name">{G.name}</span><span class="pc-sub">{G.desc}</span>
        </button>))}
      </div>
    </>
  );
}

function Market(p: { f: Force }) {
  const ui = useUI(), { P } = ui, f = p.f, L = f.loc!;
  const [good, setGood] = useState('food'), [n, setN] = useState(20);
  if (!L.market) {
    const busy = L.works.find(w => w.kind === 'market'), ordered = P.orders.some(o => o.who === f.id && o.code === 'E4'), can = P.crowns >= 350 && (f.stock.timber || 0) >= 40;
    return (
      <>
        <div class="plaque-head"><Icon name="coin" size={38} tone="gold" /><div><h3>The square</h3><span class="muted">Room for a marketplace, to buy and sell goods.</span></div></div>
        <Cost of={[['Crowns', 350, P.crowns], ['Timber', 40, f.stock.timber || 0], ['Days of labour', 120]]} />
        {busy ? <Meter label="Being laid out" value={busy.done} max={busy.need} text={`${Math.round(busy.done / busy.need * 100)}%`} />
          : <div class="actions"><Btn kind="seal" disabled={ui.locked || ordered || !can} onClick={() => ui.give('E4', f.id, {})}>{ordered ? 'Ordered for this month' : 'Lay out a marketplace'}</Btn></div>}
      </>
    );
  }
  const price = marketPrice(f, good), have = f.stock[good] || 0, offer = L.market[good] || 0;
  return (
    <>
      <div class="plaque-head"><Icon name="coin" size={38} tone="gold" /><div><h3>The marketplace</h3><span class="muted">{fmt(P.crowns)} crowns in the treasury</span></div></div>
      <div class="goods">{Object.keys(GOODS).map(k => (
        <button type="button" key={k} class={`good ${good === k ? 'on' : ''}`} onClick={() => setGood(k)}>
          <b>{GOODS[k].name}</b><span>{(Math.round(marketPrice(f, k) * 10) / 10).toFixed(1)} cr</span><i>{fmt(f.stock[k] || 0)} in store · {fmt(L.market![k] || 0)} on offer</i>
        </button>))}
      </div>
      <div class="pickrow"><span class="lbl">How many</span><Stepper value={n} min={1} onChange={setN} /></div>
      <div class="actions">
        <Btn kind="seal" disabled={ui.locked || offer < 1} onClick={() => ui.give('K1', f.id, { good, n, when: 'pre' })}>Buy for about {fmt(Math.min(n, offer) * price * 1.1)}</Btn>
        <Btn disabled={ui.locked || have < 1} onClick={() => ui.give('K2', f.id, { good, n: Math.min(n, have), when: 'pre' })}>Sell for about {fmt(Math.min(n, have) * price * 0.9)}</Btn>
      </div>
      {Object.keys(f.wares).length > 0 && <div class="actions"><Btn disabled={ui.locked} onClick={() => ui.give('K3', f.id, { when: 'pre' })}>Sell the wares in store</Btn></div>}
    </>
  );
}

function Barracks(p: { f: Force }) {
  const ui = useUI(), { g, P } = ui, f = p.f, L = f.loc!;
  const hereF = forcesAt(g, f.x, f.y).filter(x => x.pos === P.id && x.type !== 'lair'), trainers = hereF.flatMap(x => charsIn(g, x.id)).filter(c => c.pos === P.id && plannedActs(P, c) < actsOf(c));
  const [who, setWho] = useState(0), [kind, setKind] = useState('militia'), [n, setN] = useState(0), [into, setInto] = useState(f.id);
  const tr: Character | undefined = trainers.find(c => c.id === who) || trainers.slice().sort((a, b) => stat(b, 'tac') - stat(a, 'tac'))[0];
  const most = tr ? 20 + 15 * stat(tr, 'tac') : 0;
  const KINDS = ['militia', 'spearmen', 'swordsmen', 'archers', 'riders', 'knights', 'wardens'];
  const lack = (k: string) => { const T = TROOPS[k]; if (T.needs && !L.guilds.some(x => x.kind === T.needs)) return `needs a ${GUILDS[T.needs].name.toLowerCase()}`; const short = Object.keys(T.gear).filter(x => (f.stock[x] || 0) < 1); return short.length ? `no ${short.map(x => label(x).toLowerCase()).join(' or ')} in store` : ''; };
  return (
    <>
      <div class="plaque-head"><Icon name="shield" size={38} tone="ruby" /><div><h3>The barracks</h3><span class="muted">{fmt(soldiers(f))} soldiers</span></div></div>
      <Formation f={f} />
      <div class="actions"><Btn onClick={() => ui.open({ k: 'army', id: f.id })}>Inspect the garrison</Btn></div>
      <h4>Muster soldiers</h4>
      {!tr ? <p class="muted">Mustering takes a character of yours here with an action to spare.</p> : (
        <>
          <div class="folk">{trainers.map(c => <button type="button" key={c.id} class={`person ${tr.id === c.id ? 'on' : ''}`} onClick={() => setWho(c.id)}><Face c={c} g={g} size={30} /><span><b>{c.name}</b><i>Tactics {stat(c, 'tac')} · up to {20 + 15 * stat(c, 'tac')}</i></span></button>)}</div>
          <div class="cards two">{KINDS.map(k => { const T = TROOPS[k], why = lack(k); return (
            <button type="button" key={k} class={`pickcard ${kind === k ? 'on' : ''}`} disabled={!!why} onClick={() => setKind(k)}>
              <span class="pc-name">{T.name}</span><span class="pc-sub">{why || `${Object.keys(T.gear).map(x => label(x).toLowerCase()).join(', ') || 'no arms needed'} · pay ${T.pay}`}</span>
            </button>); })}
          </div>
          <div class="pickrow"><span class="lbl">How many</span><div><Stepper value={n} min={0} max={most} onChange={setN} /><span class="muted small hint">{n ? `of up to ${most}` : `0 means as many as ${tr.name} can raise: up to ${most}`}</span></div></div>
          {hereF.length > 1 && <div class="pickrow"><span class="lbl">Into</span><Chips value={into} opts={hereF.map(x => [x.id, x.name, x.type === 'location' ? 'the garrison' : 'in the field'] as [number, string, string])} onPick={setInto} /></div>}
          <div class="actions"><Btn kind="seal" disabled={ui.locked || !!lack(kind)} onClick={() => ui.give('C2', tr.id, { kind, n, into, when: 'pre' })}>Muster {TROOPS[kind].name.toLowerCase()}</Btn><span class="muted">One action of {tr.name}. Each recruit takes a crown of bounty.</span></div>
        </>
      )}
    </>
  );
}

/** How the people are shared out among the trades: a sign, a column, and the share. */
function Shares(p: { f: Force; part?: string; onPart: (k: string) => void }) {
  const a = standing(useUI(), p.f).alloc, top = Math.max(1, ...JOBLIST.map(j => a[j] || 0));
  return <div class="shares">{JOBLIST.map(j => <button type="button" key={j} class={`${a[j] ? '' : 'none'} ${p.part === j ? 'on' : ''}`} onClick={() => p.onPart(j)} title={`${TRADE_PLACE[j]}: ${a[j] || 0}% of the people`} aria-label={`${TRADE_PLACE[j]}: ${a[j] || 0}%`}><s><i style={{ height: `${(a[j] || 0) / top * 100}%` }} /></s><Icon name={TRADE_ICON[j]} size={28} tone={a[j] ? '' : 'off'} /><b>{a[j] || 0}</b></button>)}</div>;
}
/** The faces of your people who are here, each a way to them. */
export function Faces(p: { people: Character[] }) {
  const ui = useUI(), { g, P } = ui;
  return <div class="faces">{p.people.map(c => { const all = actsOf(c), used = plannedActs(P, c); return <button type="button" key={c.id} onClick={() => ui.open({ k: 'char', id: c.id })} title={`${c.name}, ${c.role}: ${all - used} of ${all} actions free`}><Face c={c} g={g} size={52} /><span class="candles small">{Array.from({ length: all }, (_, i) => <i key={i} class={i < used ? 'spent' : ''} />)}</span></button>; })}</div>;
}

function Summary(p: { f: Force; onPart: (k: string) => void }) {
  const ui = useUI(), { g, P } = ui, f = p.f, L = f.loc!, mouths = L.pop + soldiers(f), food = f.stock.food || 0, last = L.last || {};
  const here = forcesAt(g, f.x, f.y).filter(x => x.pos === P.id), people = here.flatMap(x => charsIn(g, x.id)).filter(c => c.pos === P.id), field = here.filter(x => x.type === 'field');
  const gain = (k: string) => { const n = k === 'food' ? (last.food || 0) - (last.eat || 0) : last[k] || 0; return n ? <i class={n < 0 ? 'less' : ''} title="Last month">{n > 0 ? '+' : '−'}{fmt(Math.abs(n))}</i> : null; };
  return (
    <>
      {L.siege > 0 && <div class="note warn">Under siege. The fields lie untended and the market is shut.</div>}
      <div class="vitals" title={`${LOCKIND[L.kind].name} of the ${RACES[L.race].folk}. It makes ${Math.round(efficiency(g, f) * 100)}% of the ordinary.`}>
        <Meter label="People" value={L.pop} max={LOCKIND[L.kind].cap} text={fmt(L.pop)} />
        <Meter label="Food" value={food} max={mouths * 6} text={`${(food / Math.max(1, mouths)).toFixed(1)} months`} tone={food < mouths ? 'bad' : 'good'} />
        <Meter label="Prosperity" value={L.prosperity} max={150} text={String(Math.round(L.prosperity))} tone="good" />
        <Meter label="Unrest" value={L.unrest} max={100} text={String(Math.round(L.unrest))} tone={L.unrest >= 40 ? 'bad' : ''} />
      </div>
      <Shares f={f} onPart={p.onPart} />
      <div class="store">
        {last.crowns ? <span><em>Crowns</em>{gain('crowns')}</span> : null}
        {Object.entries(f.stock).filter(([, n]) => n > 0).map(([k, n]) => <span key={k}><em>{label(k)}</em><b>{fmt(n)}</b>{gain(k)}</span>)}
        {Object.keys(f.wares).length > 0 && <span><em>Wares</em><b>{fmt(Object.values(f.wares).reduce((s, n) => s + n, 0))}</b></span>}
      </div>
      {people.length > 0 && <Faces people={people} />}
      {field.length > 0 && <div class="folk">{field.map(x => <button type="button" key={x.id} class="person" onClick={() => ui.open({ k: 'army', id: x.id })} title={`${x.name}, at the gate`}><Icon name="flag" size={30} tone="ruby" /><span><b>{x.name}</b><i>{fmt(soldiers(x))}</i></span></button>)}</div>}
      <details class="fold"><summary>Other orders</summary><Actions who={f.id} /></details>
    </>
  );
}

export function CityScene(p: { id: number; part?: string }) {
  const ui = useUI(), { g, P } = ui, f = g.forces[p.id];
  const part = p.part || '', setPart = (k: string) => ui.open({ k: 'city', id: p.id, part: k === part ? '' : k });
  if (!f || !f.loc || f.pos !== P.id) return <div class="scene"><div class="scene-empty"><p>This holding is no longer yours.</p><Btn onClick={() => ui.open({ k: 'map' })}>Back to the map</Btn></div></div>;
  const L = f.loc, food = f.stock.food || 0;
  return (
    <div class="scene city">
      <div class="scene-stage">
        <Picture f={f} part={part} onPart={setPart} />
        <div class="scene-bar">
          <span class="scene-title">{f.name}</span>
          <span class="signs"><Fact icon="people" what={`People, of ${fmt(LOCKIND[L.kind].cap)} there is room for`} n={L.pop} /><Fact icon="wheat" tone="emerald" what="Months of food in store" n={(food / Math.max(1, L.pop + soldiers(f))).toFixed(1)} bad={food < L.pop + soldiers(f)} /><Fact icon="sun" tone="gold" what="Prosperity" n={L.prosperity} /><Fact icon="flame" tone="ruby" what="Unrest" n={L.unrest} bad={L.unrest >= 40} /></span>
        </div>
        <Ordered who={f.id} />
      </div>
      <Plaque label="All about it" chosen={!!part} onShut={() => setPart(part)}>
        {part && <button type="button" class="backlink" onClick={() => setPart(part)}><Icon name="march" flat size={14} /><span>All of {f.name}</span></button>}
        {!part && <Summary f={f} onPart={setPart} />}
        {(JOBLIST as string[]).includes(part) && <Trade f={f} job={part as Job} onPart={setPart} />}
        {part === 'keep' && <Keep f={f} />}
        {part === 'walls' && <Walls f={f} />}
        {part === 'market' && <Market f={f} />}
        {part === 'barracks' && <Barracks f={f} />}
        {part === 'plot' && <Guild f={f} />}
        {part.startsWith('guild:') && <Guild f={f} kind={part.slice(6)} />}
        {part && part !== 'plot' && !part.startsWith('guild:') && <UnitAhead unit={f.id} />}
      </Plaque>
    </div>
  );
}
