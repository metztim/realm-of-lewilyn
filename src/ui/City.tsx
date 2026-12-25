import { useState } from 'preact/hooks';
import {
  GOODS, GUILDS, ITEMS, JOBLIST, LOCKIND, RACES, TROOPS, charsIn, defStr, efficiency, fmt, forcesAt, marketPrice, soldiers, stat, stewardOf, workName,
  type Character, type Force, type Job,
} from '../engine';
import { Btn, useUI } from './ctx';
import { Face, clothOf } from './paint';
import { Actions, Icon, Stepper } from './Act';
import { GOOD_SIGN, GUILD_SIGN, Tokens, itemSign } from './Picks';
import { TRADE, url } from './cards';
import { Medal } from './Medal';
import { actsOf, plannedActs } from './counsel';
import { UnitAhead } from './Outlook';
import { Formation, Troopers } from './Army';
import { Banner, Bar, Fact, Ordered, Plaque } from './Parts';
import { Picture, TRADE_ICON, TRADE_PLACE, standing, word } from './Town';

// A holding as a place to look at: its people at their trades, its walls, its guilds, its garrison.
// Every part of the picture can be clicked, and what is ordered there shows in the picture at once.

const label = (k: string) => GOODS[k]?.name || ITEMS[k]?.name || k;

// ---------- the sheet beside the picture ----------
/** What a work costs, a sign and a number for each thing, and red where the house has not enough. */
const Cost = (p: { of: [string, string, number, number?][] }) => <div class="price">{p.of.map(([icon, l, n, has]) => <span key={l} class={has != null && has < n ? 'short' : ''} title={`${fmt(n)} ${l.toLowerCase()}${has != null ? `. You have ${fmt(has)}` : ''}`}><Icon name={icon} size={27} tone={has != null && has < n ? 'ruby' : icon === 'coin' ? 'gold' : ''} /><b>{fmt(n)}</b></span>)}</div>;
/** How far along something stands, as signs that light up one by one. */
const Steps = (p: { icon: string; n: number; of: number; hurt?: number; title: string }) => <div class="rungs" title={p.title}>{Array.from({ length: p.of }, (_, i) => <Icon key={i} name={p.icon} flat size={34} />).map((x, i) => <i key={i} class={i < p.n - (p.hurt || 0) ? 'on' : i < p.n ? 'hurt' : ''}>{x}</i>)}</div>;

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
  const made: Partial<Record<Job, string>> = { farm: 'food', mine: 'iron', wood: 'timber', quarry: 'stone', craft: 'crowns', smith: st.smith, armour: st.armour, herd: 'horses' }, got = Math.round((L.last || {})[made[j] || ''] || 0);
  return (
    <>
      <Banner art={url(TRADE[j])} title={TRADE_PLACE[j]}>
        {land && <span class="soil" title={`${land[0]} here is ${word(land[1])}`}>{[0.15, 0.5, 0.8, 1.1, 1.4].map(t => <i key={t} class={land[1] >= t ? 'on' : ''}><Icon name={TRADE_ICON[j]} flat size={15} /></i>)}</span>}
      </Banner>
      <Shares f={f} part={j} onPart={p.onPart} />
      <div class="share-ctl">
        <button type="button" class="nudge" disabled={ui.locked || (a[j] || 0) <= 0} onClick={() => setShare((a[j] || 0) - 5)} aria-label="Five in a hundred fewer"><Icon name="minus" flat size={16} /></button>
        <input type="range" min={0} max={100} value={a[j] || 0} disabled={ui.locked} aria-label={`Share of the people at ${TRADE_PLACE[j]}`} onInput={e => setShare(+(e.target as HTMLInputElement).value)} />
        <button type="button" class="nudge" disabled={ui.locked || (a[j] || 0) >= 100} onClick={() => setShare((a[j] || 0) + 5)} aria-label="Five in a hundred more"><Icon name="plus" flat size={16} /></button>
      </div>
      <div class="signs hands-n"><Fact icon="people" what={`At work here: ${a[j] || 0} in a hundred`} n={Math.round(L.pop * (a[j] || 0) / 100)} />{got > 0 && <Fact icon={GOOD_SIGN[made[j]!] || 'crate'} tone="emerald" what="Made last month" n={`+${fmt(got)}`} />}</div>
      {j === 'smith' && <Tokens label="What the smiths make" value={st.smith} disabled={ui.locked} of={[{ v: 'spears', l: 'Spears', icon: 'spear' }, { v: 'swords', l: 'Swords', icon: 'sword' }, { v: 'bows', l: 'Bows', icon: 'bow' }]} onPick={v => setShop('smith', v)} />}
      {j === 'armour' && <Tokens label="What the armourers make" value={st.armour} disabled={ui.locked} of={[{ v: 'shields', l: 'Shields', icon: 'shield' }, { v: 'mail', l: 'Mail', icon: 'mail' }]} onPick={v => setShop('armour', v)} />}
      {j === 'craft' && <Tokens label="What the workshops bring" value={st.wares ? 'wares' : 'crowns'} disabled={ui.locked} of={[{ v: 'crowns', l: 'Crowns', icon: 'coin' }, { v: 'wares', l: 'Wares', s: 'to sell far away', icon: 'crate' }]} onPick={v => setShop('wares', v)} />}
      {j === 'labour' && (L.works.length ? <div class="bars">{L.works.map((w, i) => <Bar key={i} icon="hammer" what={workName(w.kind)} value={w.done} max={w.need} text={workName(w.kind)} />)}</div> : <p class="muted">Nothing is being built. Pick the walls, the square, or an empty plot in the picture.</p>)}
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
      <Banner art={url('keys')} title={`The ${L.kind === 'castle' || L.kind === 'city' ? 'keep' : 'hall'}`} />
      <Tokens label="Rations" value={st.rations} disabled={ui.locked} of={[{ v: 0.75, l: 'Lean', s: 'more unrest', icon: 'wheat', n: 1 }, { v: 1, l: 'Ordinary', icon: 'wheat', n: 2 }, { v: 1.25, l: 'Generous', s: 'more growth', icon: 'wheat', n: 3 }]} onPick={v => set('rations', v)} />
      <Tokens label="Taxes" value={st.tax} disabled={ui.locked} of={[{ v: 0.6, l: 'Light', s: 'less unrest', icon: 'coin', n: 1 }, { v: 1, l: 'Customary', icon: 'coin', n: 2 }, { v: 1.5, l: 'Heavy', s: 'more unrest', icon: 'coin', n: 3 }]} onPick={v => set('tax', v)} />
      <h4>{stew || named ? 'The steward' : 'Nobody keeps the holding'}</h4>
      {here.length ? <Tokens label="The steward" value={named ? named.who : stew?.id} disabled={ui.locked} of={here.map(c => ({ v: c.id, l: c.name.split(' ')[0], s: `Stewardship ${stat(c, 'steward')}`, pic: <span class="medal"><Face c={c} g={g} size={52} /></span> }))} onPick={id => { if (stew?.id !== id) ui.give('B2', id, {}); else if (named) ui.strike(named.uid); }} /> : <p class="muted">No character of yours is here.</p>}
    </>
  );
}

function Walls(p: { f: Force }) {
  const ui = useUI(), f = p.f, L = f.loc!, need = 60 * (L.walls + 1), has = f.stock.stone || 0, ordered = ui.P.orders.some(o => o.who === f.id && o.code === 'E1'), busy = L.works.find(w => w.kind === 'walls');
  return (
    <>
      <Banner art={url('sight-siege')} title="The walls"><Fact icon="shield" what="Strength of the garrison behind the walls" n={defStr(ui.g, f)} /></Banner>
      <Steps icon="tower" n={L.walls} of={5} hurt={L.breach} title={`Walls of level ${L.walls} of 5${L.breach ? `, breached by ${L.breach}` : ''}`} />
      {busy ? <Bar icon="hammer" what="Rising" value={busy.done} max={busy.need} text={`${Math.round(busy.done / busy.need * 100)}%`} />
        : L.walls >= 5 ? <p class="muted">The walls stand as high as walls can.</p>
        : <>
          <Cost of={[['stone', 'Stone', need, has], ['hammer', 'Days of labour', 120 * (L.walls + 1)]]} />
          <div class="actions"><Btn kind="seal" disabled={ui.locked || ordered || has < need} onClick={() => ui.give('E1', f.id, {})}>{ordered ? 'Ordered for this month' : 'Raise the walls'}</Btn></div>
        </>}
    </>
  );
}

const GUILD_ART: Record<string, string> = { shrine: 'shrine', lodge: 'spell', hall: 'duel', rangers: 'sight-wolves', den: 'spy', counting: 'purse', college: 'book' };
function Guild(p: { f: Force; kind?: string }) {
  const ui = useUI(), { P } = ui, f = p.f, L = f.loc!, own = p.kind ? L.guilds.find(x => x.kind === p.kind) : undefined;
  const can = P.crowns >= 500 && (f.stock.timber || 0) >= 60 && (f.stock.stone || 0) >= 40, picked = P.orders.find(o => o.who === f.id && o.code === 'E2')?.p.kind;
  if (own && p.kind) {
    const G = GUILDS[p.kind], up = P.orders.some(o => o.who === f.id && o.code === 'E3' && o.p.kind === p.kind), c = own.lvl;
    return (
      <>
        <Banner art={url(GUILD_ART[p.kind] || 'book')} title={G.name} />
        <Steps icon={GUILD_SIGN[p.kind] || 'star'} n={own.lvl} of={3} title={`Level ${own.lvl} of 3`} />
        <p class="plaque-note">{G.desc}</p>
        {own.lvl < 3
          ? <><Cost of={[['coin', 'Crowns', 500 * c, P.crowns], ['tree', 'Timber', 40 * c, f.stock.timber || 0], ['stone', 'Stone', 40 * c, f.stock.stone || 0], ['hammer', 'Days of labour', 200 * c]]} /><div class="actions"><Btn kind="seal" disabled={ui.locked || up} onClick={() => ui.give('E3', f.id, { kind: p.kind })}>{up ? 'Ordered for this month' : 'Enlarge the guild'}</Btn></div></>
          : <p class="muted">The guild is as large as a guild can be.</p>}
      </>
    );
  }
  return (
    <>
      <Banner art={url('works')} title="Found a guild" />
      <Cost of={[['coin', 'Crowns', 500, P.crowns], ['tree', 'Timber', 60, f.stock.timber || 0], ['stone', 'Stone', 40, f.stock.stone || 0], ['hammer', 'Days of labour', 200]]} />
      <div class="plates">{Object.entries(GUILDS).filter(([k]) => !L.guilds.some(x => x.kind === k) && !L.works.some(w => w.kind === 'guild:' + k)).map(([k, G]) => (
        <button type="button" key={k} class={`plate ${picked === k ? 'on' : ''}`} disabled={ui.locked || !can} onClick={() => { const old = P.orders.find(o => o.who === f.id && o.code === 'E2'); if (old) ui.strike(old.uid); ui.give('E2', f.id, { kind: k }); }}>
          <span class="tok-pic struck painted" style={`background-image:url(${url(GUILD_ART[k] || 'book')})`} /><span><b>{G.name}</b><i>{G.desc}</i></span>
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
        <Banner art={url('market')} title="The square" />
        <p class="plaque-note">Room for a marketplace, to buy and sell goods.</p>
        <Cost of={[['coin', 'Crowns', 350, P.crowns], ['tree', 'Timber', 40, f.stock.timber || 0], ['hammer', 'Days of labour', 120]]} />
        {busy ? <Bar icon="hammer" what="Being laid out" value={busy.done} max={busy.need} text={`${Math.round(busy.done / busy.need * 100)}%`} />
          : <div class="actions"><Btn kind="seal" disabled={ui.locked || ordered || !can} onClick={() => ui.give('E4', f.id, {})}>{ordered ? 'Ordered for this month' : 'Lay out a marketplace'}</Btn></div>}
      </>
    );
  }
  const price = marketPrice(f, good), have = f.stock[good] || 0, offer = L.market[good] || 0;
  return (
    <>
      <Banner art={url('market')} title="The marketplace"><Fact icon="coin" tone="gold" what="Crowns in the treasury" n={P.crowns} /></Banner>
      <Tokens small label="Goods" value={good} of={Object.keys(GOODS).map(k => ({ v: k, l: GOODS[k].name, s: (Math.round(marketPrice(f, k) * 10) / 10).toFixed(1), icon: GOOD_SIGN[k] || itemSign(k) }))} onPick={setGood} />
      <div class="signs trade-n"><Fact icon="crate" what={`${GOODS[good].name} in your store`} n={have} /><Fact icon="coin" tone="gold" what={`${GOODS[good].name} on offer in the market`} n={offer} /><Stepper value={n} min={1} onChange={setN} /></div>
      <div class="actions">
        <Btn kind="seal" disabled={ui.locked || offer < 1} onClick={() => ui.give('K1', f.id, { good, n, when: 'pre' })}>Buy, about {fmt(Math.min(n, offer) * price * 1.1)}</Btn>
        <Btn disabled={ui.locked || have < 1} onClick={() => ui.give('K2', f.id, { good, n: Math.min(n, have), when: 'pre' })}>Sell, about {fmt(Math.min(n, have) * price * 0.9)}</Btn>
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
      <Banner art={url('muster')} title="The barracks"><Fact icon="people" what="Soldiers in the garrison" n={soldiers(f)} /></Banner>
      <button type="button" class="linkish" onClick={() => ui.open({ k: 'army', id: f.id })}>Inspect the garrison</button>
      <h4>Muster soldiers</h4>
      {!tr ? <p class="muted">Mustering takes a character of yours here with an action to spare.</p> : (
        <>
          <Tokens label="Who musters them" value={tr.id} of={trainers.map(c => ({ v: c.id, l: c.name.split(' ')[0], s: `up to ${20 + 15 * stat(c, 'tac')}`, pic: <span class="medal"><Face c={c} g={g} size={52} /></span> }))} onPick={setWho} />
          <div class="plates two">{KINDS.map(k => { const T = TROOPS[k], why = lack(k); return (
            <button type="button" key={k} class={`plate ${kind === k ? 'on' : ''}`} disabled={!!why} title={why ? `${T.name}: ${why}` : undefined} onClick={() => setKind(k)}><Troopers kind={k} cloth={f.pos} /><span><b>{T.name}</b><i>{why || `${T.pay} a month each`}</i></span></button>); })}
          </div>
          <div class="pick"><Stepper value={n} min={0} max={most} onChange={setN} /><span class="muted small hint">{n ? `of up to ${most}` : `As many as ${tr.name.split(' ')[0]} can raise, up to ${most}`}</span></div>
          {hereF.length > 1 && <Tokens label="Into" value={into} of={hereF.map(x => ({ v: x.id, l: x.name, s: x.type === 'location' ? 'the garrison' : 'in the field', pic: <Medal g={g} f={x} size={58} /> }))} onPick={setInto} />}
          <div class="actions"><Btn kind="seal" disabled={ui.locked || !!lack(kind)} onClick={() => ui.give('C2', tr.id, { kind, n, into, when: 'pre' })}>Muster {TROOPS[kind].name.toLowerCase()}</Btn><span class="flames" title={`One action of ${tr.name}. Each recruit takes a crown of bounty.`}><i /></span></div>
        </>
      )}
    </>
  );
}

const SOUL = 'M0,-16.4 a3.1,3.1 0 1 0 .01,0 Z M-4.9,0 C-4.9,-7 -3.500,-9.700 0,-9.700 S4.9,-7 4.9,0 Z';
/** So many people standing together, two abreast, the nearest lowest. */
const Crowd = (p: { n: number; rows: number }) => <svg class="crowd" viewBox={`0 0 34 ${p.rows * 8.5 + 12}`} style={`height:${p.rows * 8.5 + 12}px`} aria-hidden="true">{Array.from({ length: p.n }, (_, i) => p.n - 1 - i).map(i => { const row = i >> 1, last = i === p.n - 1 && i % 2 === 0; return <path key={i} d={SOUL} transform={`translate(${last ? 17 : 11.500 + (i % 2) * 11 + (row % 2) * 1.500} ${p.rows * 8.5 + 10 - row * 8.500})`} />; })}</svg>;
/** How the people are shared out among the trades: a pile of little figures for each, one for every five in a hundred. */
function Shares(p: { f: Force; part?: string; onPart: (k: string) => void }) {
  const ui = useUI(), a = standing(ui, p.f).alloc, idle = Math.max(0, 100 - JOBLIST.reduce((s, j) => s + (a[j] || 0), 0)), souls = (n: number) => Math.round(n / 5) || (n > 0 ? 1 : 0), rows = Math.max(3, ...[idle, ...JOBLIST.map(j => a[j] || 0)].map(n => Math.ceil(souls(n) / 2))), men = (n: number) => <Crowd n={souls(n)} rows={rows} />;
  return (
    <div class="shares" style={`--cloth:${clothOf(ui.P.faction)}`}>
      {JOBLIST.map(j => <button type="button" key={j} class={`${a[j] ? '' : 'none'} ${p.part === j ? 'on' : ''}`} onClick={() => p.onPart(j)} title={`${TRADE_PLACE[j]}: ${a[j] || 0}% of the people`} aria-label={`${TRADE_PLACE[j]}: ${a[j] || 0}%`}>{men(a[j] || 0)}<Icon name={TRADE_ICON[j]} size={30} tone={p.part === j ? 'gold' : a[j] ? '' : 'off'} /><b>{a[j] || 0}</b></button>)}
      {idle > 0 && <span class="idle" title={`Idle: ${idle}% of the people`}>{men(idle)}<Icon name="stop" size={30} tone="off" /><b>{idle}</b></span>}
    </div>
  );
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
        <Bar icon="people" what="People" value={L.pop} max={LOCKIND[L.kind].cap} text={fmt(L.pop)} />
        <Bar icon="wheat" what="Food in store, in months" value={food} max={mouths * 6} text={(food / Math.max(1, mouths)).toFixed(1)} tone={food < mouths ? 'bad' : 'good'} />
        <Bar icon="sun" what="Prosperity" value={L.prosperity} max={150} text={String(Math.round(L.prosperity))} tone="gold" />
        <Bar icon="flame" what="Unrest" value={L.unrest} max={100} text={String(Math.round(L.unrest))} tone="bad" />
      </div>
      <Shares f={f} onPart={p.onPart} />
      <div class="store">
        {last.crowns ? <span title="Crowns it brought in last month"><Icon name="coin" size={30} tone="gold" />{gain('crowns')}</span> : null}
        {Object.entries(f.stock).filter(([, n]) => n > 0).map(([k, n]) => <span key={k} title={label(k)}><Icon name={GOOD_SIGN[k] || itemSign(k)} size={30} /><b>{fmt(n)}</b>{gain(k)}</span>)}
        {Object.keys(f.wares).length > 0 && <span title="Wares"><Icon name="crate" size={30} /><b>{fmt(Object.values(f.wares).reduce((s, n) => s + n, 0))}</b></span>}
      </div>
      {people.length > 0 && <Faces people={people} />}
      {field.length > 0 && <Tokens label="Hosts at the gate" of={field.map(x => ({ v: x.id, l: x.name, s: fmt(soldiers(x)), pic: <Medal g={g} f={x} size={58} /> }))} onPick={id => ui.open({ k: 'army', id })} />}
      <details class="fold"><summary>The months ahead</summary><UnitAhead unit={f.id} /></details>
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
      </Plaque>
    </div>
  );
}
