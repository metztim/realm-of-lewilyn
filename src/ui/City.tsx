import { useState } from 'preact/hooks';
import {
  GOODS, GUILDS, ITEMS, JOBLIST, JOBS, LOCKIND, RACES, SPECS, TERRAIN, TROOPS, charsIn, defStr, efficiency, fmt, forcesAt, marketPrice, soldiers, stat, stewardOf, workName,
  type Character, type Force, type Game, type Job, type Loc,
} from '../engine';
import { Btn, Pill, useUI } from './ctx';
import { Seal, lookOf } from './art';
import { Bust } from './glass';
import { Actions, Given, Icon, Stepper } from './Act';
import { actsOf, plannedActs } from './counsel';
import { Ask } from './Seats';
import { UnitAhead } from './Outlook';
import { Formation } from './Army';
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

function Trade(p: { f: Force; job: Job; onPart: (k: string) => void }) {
  const ui = useUI(), { g } = ui, f = p.f, L = f.loc!, st = standing(ui, f), a = st.alloc, j = p.job, prov = g.map[f.y * g.w + f.x];
  const sum = JOBLIST.reduce((s, x) => s + (a[x] || 0), 0);
  const setShare = (v: number) => {
    const n = { ...a, [j]: Math.max(0, Math.min(100, Math.round(v))) };
    let over = JOBLIST.reduce((s, x) => s + (n[x] || 0), 0) - 100;
    while (over > 0) { const big = JOBLIST.filter(x => x !== j && n[x] > 0).sort((x, y) => n[y] - n[x])[0]; if (!big) break; const t = Math.min(over, n[big]); n[big] -= t; over -= t; }
    ui.give('P1', f.id, { alloc: n }, '');
  };
  const setShop = (key: string, v: string) => ui.give('P2', f.id, { smith: st.smith, armour: st.armour, wares: st.wares ? 'wares' : 'crowns', [key]: v }, '');
  const land: Partial<Record<Job, string>> = { farm: `The soil here is ${word(prov.fert)}.`, mine: `Iron here is ${word(prov.iron)}${prov.gems > 0.15 ? ', and there are gems in the rock' : ''}.`, wood: `Timber here is ${word(prov.timber)}.`, quarry: `Stone here is ${word(prov.stone)}.` };
  const NOTE: Record<Job, string> = {
    farm: 'Farmers feed the holding. Every head eats one food a month, and soldiers eat too.', mine: 'Miners dig iron for the smiths, and gems where the rock holds them.', wood: 'Woodcutters bring timber for building and for the workshops.',
    quarry: 'Quarriers cut stone for walls and guilds.', craft: 'Craftsmen earn crowns at home, or make wares to carry and sell far away for more.', smith: 'Weaponsmiths turn iron and timber into arms for your soldiers.',
    armour: 'Armourers make shields and mail.', herd: 'Herders raise horses for riders and knights.', labour: 'Labourers build what you have set in hand: walls, guilds, a marketplace.',
  };
  return (
    <>
      <div class="plaque-head"><Icon name={TRADE_ICON[j]} size={38} /><div><h3>{TRADE_PLACE[j]}</h3><span class="muted">{JOBS[j].name} make {JOBS[j].out}</span></div></div>
      <p class="plaque-note">{NOTE[j]} {land[j] || ''}</p>
      <div class="share">
        <div class="share-n"><b>{a[j] || 0}%</b><span>{fmt(L.pop * (a[j] || 0) / 100)} people</span></div>
        <div class="share-ctl">
          <button type="button" class="nudge" disabled={ui.locked || (a[j] || 0) <= 0} onClick={() => setShare((a[j] || 0) - 5)} aria-label="Five in a hundred fewer"><span>−5</span></button>
          <input type="range" min={0} max={100} value={a[j] || 0} disabled={ui.locked} aria-label={`Share of the people at ${TRADE_PLACE[j]}`} onInput={e => setShare(+(e.target as HTMLInputElement).value)} />
          <button type="button" class="nudge" disabled={ui.locked || (a[j] || 0) >= 100} onClick={() => setShare((a[j] || 0) + 5)} aria-label="Five in a hundred more"><span>+5</span></button>
        </div>
      </div>
      <div class="bars trades">
        {JOBLIST.filter(x => a[x] > 0).map(x => <button type="button" key={x} class={`bar ${x === j ? 'cur' : ''}`} style={{ flexGrow: a[x] }} title={`${JOBS[x].name}: ${a[x]}%`} onClick={() => p.onPart(x)}><span>{JOBS[x].name} {a[x]}%</span></button>)}
        {sum < 100 && <div class="bar idle" style={{ flexGrow: 100 - sum }}><span>idle {100 - sum}%</span></div>}
      </div>
      <p class="muted small">Raising one trade past the idle hands takes people from the largest other trade. These shares stand from month to month until you change them.</p>
      {j === 'smith' && <><h4>The smiths make</h4><Chips value={st.smith} disabled={ui.locked} opts={[['spears', 'Spears', 'for spearmen and riders'], ['swords', 'Swords', 'for swordsmen and knights'], ['bows', 'Bows', 'for archers and wardens']]} onPick={v => setShop('smith', v)} /></>}
      {j === 'armour' && <><h4>The armourers make</h4><Chips value={st.armour} disabled={ui.locked} opts={[['shields', 'Shields', 'for spearmen and swordsmen'], ['mail', 'Mail', 'for swordsmen and knights']]} onPick={v => setShop('armour', v)} /></>}
      {j === 'craft' && <><h4>The craftsmen make</h4><Chips value={st.wares ? 'wares' : 'crowns'} disabled={ui.locked} opts={[['crowns', 'Coin at home', 'crowns every month'], ['wares', 'Wares for the road', 'worth up to three times as much far away']]} onPick={v => setShop('wares', v)} /></>}
      {j === 'labour' && (L.works.length ? <><h4>In hand</h4>{L.works.map((w, i) => <Meter key={i} label={workName(w.kind)} value={w.done} max={w.need} text={`${Math.round(w.done / w.need * 100)}%`} />)}</> : <p class="muted">Nothing is being built. Click the walls, the square, or an empty plot to start a work.</p>)}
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
      <div class="plaque-head"><Icon name="crown" size={38} tone="gold" /><div><h3>The {L.kind === 'castle' || L.kind === 'city' ? 'keep' : 'hall'}</h3><span class="muted">Where {f.name} is ruled from</span></div></div>
      <h4>Rations</h4>
      <Chips value={st.rations} disabled={ui.locked} opts={[[0.75, 'Lean', 'saves food, stops growth, stirs unrest'], [1, 'Ordinary'], [1.25, 'Generous', 'faster growth, calmer people']]} onPick={v => set('rations', v)} />
      <h4>Taxes</h4>
      <Chips value={st.tax} disabled={ui.locked} opts={[[0.6, 'Light', 'calms the people'], [1, 'Customary'], [1.5, 'Heavy', 'more crowns, more anger']]} onPick={v => set('tax', v)} />
      <h4>The steward</h4>
      <p class="plaque-note">{stew ? `${stew.name} keeps the holding (Stewardship ${stat(stew, 'steward')}, Influence ${stat(stew, 'inf')}).` : 'Nobody keeps the holding. A steward raises what it makes and holds unrest down.'}{named ? ` ${g.chars[named.who].name} takes the office this month.` : ''}</p>
      <div class="folk">{here.map(c => (
        <button type="button" key={c.id} class={`person ${stew?.id === c.id ? 'on' : ''}`} disabled={ui.locked || stew?.id === c.id} onClick={() => ui.give('B2', c.id, {})} title={stew?.id === c.id ? 'The steward' : `Make ${c.name} steward`}>
          <Seal c={c} g={g} size={30} /><span><b>{c.name}</b><i>Stewardship {stat(c, 'steward')}</i></span>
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
      <div class="plaque-head"><Icon name="tower" size={38} /><div><h3>The walls</h3><span class="muted">{L.walls ? `Level ${L.walls} of 5` : 'None yet'}{L.breach ? ` · breached by ${L.breach}` : ''}</span></div></div>
      <div class="pips big">{[1, 2, 3, 4, 5].map(i => <i key={i} class={i <= L.walls - L.breach ? 'on' : i <= L.walls ? 'hurt' : ''} />)}</div>
      <p class="plaque-note">Each level adds three tenths to the garrison’s strength and stops a cavalry charge. Behind these walls the garrison stands at {fmt(defStr(ui.g, f))}.</p>
      {busy ? <Meter label="Rising" value={busy.done} max={busy.need} text={`${Math.round(busy.done / busy.need * 100)}%`} />
        : L.walls >= 5 ? <p class="muted">The walls stand as high as walls can.</p>
        : <>
          <p class="plaque-note">The next level takes <b>{need} stone</b> at once ({fmt(has)} in store) and {120 * (L.walls + 1)} days of labour from the builders’ yard.</p>
          <div class="actions"><Btn kind="seal" disabled={ui.locked || ordered || has < need} onClick={() => ui.give('E1', f.id, {})}>{ordered ? 'Ordered for this month' : 'Raise the walls'}</Btn>{has < need && <span class="muted">Not enough stone. Set quarriers to work, or buy stone at a market.</span>}</div>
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
        <div class="plaque-head"><Icon name={GUILD_ICON[p.kind] || 'star'} size={38} tone="amethyst" /><div><h3>{G.name}</h3><span class="muted">Level {own.lvl} of 3</span></div></div>
        <div class="pips big">{[1, 2, 3].map(i => <i key={i} class={i <= own.lvl ? 'on' : ''} />)}</div>
        <p class="plaque-note">{G.desc}</p>
        {own.lvl < 3
          ? <><p class="plaque-note">A larger guild teaches faster and teaches higher spells. The next level takes <b>{500 * c} crowns, {40 * c} timber, {40 * c} stone</b>, and {200 * c} days of labour.</p><div class="actions"><Btn kind="seal" disabled={ui.locked || up} onClick={() => ui.give('E3', f.id, { kind: p.kind })}>{up ? 'Ordered for this month' : 'Enlarge the guild'}</Btn></div></>
          : <p class="muted">The guild is as large as a guild can be.</p>}
      </>
    );
  }
  return (
    <>
      <div class="plaque-head"><Icon name="plus" size={38} /><div><h3>An empty plot</h3><span class="muted">Found a guild here</span></div></div>
      <p class="plaque-note">A guild takes <b>500 crowns, 60 timber, 40 stone</b>, and 200 days of labour. You have {fmt(P.crowns)} crowns, {fmt(f.stock.timber || 0)} timber, and {fmt(f.stock.stone || 0)} stone.</p>
      <div class="cards">{Object.entries(GUILDS).filter(([k]) => !L.guilds.some(x => x.kind === k) && !L.works.some(w => w.kind === 'guild:' + k)).map(([k, G]) => (
        <button type="button" key={k} class={`pickcard ${picked === k ? 'on' : ''}`} disabled={ui.locked || !can} onClick={() => { const old = P.orders.find(o => o.who === f.id && o.code === 'E2'); if (old) ui.strike(old.uid); ui.give('E2', f.id, { kind: k }); }}>
          <Icon name={GUILD_ICON[k] || 'star'} tone="amethyst" /><span class="pc-name">{G.name}</span><span class="pc-sub">{G.desc}</span>
        </button>))}
      </div>
      {!can && <p class="muted">The house cannot pay for a guild yet.</p>}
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
        <div class="plaque-head"><Icon name="coin" size={38} tone="gold" /><div><h3>The square</h3><span class="muted">Room for a marketplace</span></div></div>
        <p class="plaque-note">A marketplace buys and sells goods, and pays a premium for wares carried from far away. It takes <b>350 crowns and 40 timber</b>, and 120 days of labour.</p>
        {busy ? <Meter label="Being laid out" value={busy.done} max={busy.need} text={`${Math.round(busy.done / busy.need * 100)}%`} />
          : <div class="actions"><Btn kind="seal" disabled={ui.locked || ordered || !can} onClick={() => ui.give('E4', f.id, {})}>{ordered ? 'Ordered for this month' : 'Lay out a marketplace'}</Btn>{!can && <span class="muted">The house cannot pay for it yet.</span>}</div>}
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
      <p class="muted small">Prices rise as the market empties and fall as it fills.</p>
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
      <div class="plaque-head"><Icon name="shield" size={38} tone="ruby" /><div><h3>The barracks</h3><span class="muted">{fmt(soldiers(f))} soldiers · {fmt(defStr(g, f))} strong behind the walls</span></div></div>
      <Formation f={f} />
      <div class="actions"><Btn onClick={() => ui.open({ k: 'army', id: f.id })}>Inspect the garrison</Btn></div>
      <h4>Muster soldiers</h4>
      {!tr ? <p class="muted">Mustering takes a character of yours here with an action to spare.</p> : (
        <>
          <div class="folk">{trainers.map(c => <button type="button" key={c.id} class={`person ${tr.id === c.id ? 'on' : ''}`} onClick={() => setWho(c.id)}><Seal c={c} g={g} size={30} /><span><b>{c.name}</b><i>Tactics {stat(c, 'tac')} · up to {20 + 15 * stat(c, 'tac')}</i></span></button>)}</div>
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

function Summary(p: { f: Force; onPart: (k: string) => void }) {
  const ui = useUI(), { g, P } = ui, f = p.f, L = f.loc!, st = standing(ui, f), mouths = L.pop + soldiers(f), food = f.stock.food || 0;
  const here = forcesAt(g, f.x, f.y).filter(x => x.pos === P.id), people = here.flatMap(x => charsIn(g, x.id)).filter(c => c.pos === P.id);
  const LAST: Record<string, string> = { crowns: 'crowns', eat: 'food eaten', grow: 'people gained', labour: 'days of building', wares: 'wares' };
  return (
    <>
      {L.siege > 0 && <div class="note warn">Under siege. The fields lie untended and the market is shut.</div>}
      <Ask unit={f.id} />
      <Meter label="People" value={L.pop} max={LOCKIND[L.kind].cap} text={`${fmt(L.pop)} of ${fmt(LOCKIND[L.kind].cap)}`} />
      <Meter label="Prosperity" value={L.prosperity} max={150} text={String(Math.round(L.prosperity))} tone="good" />
      <Meter label="Unrest" value={L.unrest} max={100} text={String(Math.round(L.unrest))} tone={L.unrest >= 40 ? 'bad' : ''} />
      <Meter label="Food" value={food} max={mouths * 6} text={`${fmt(food)} · ${(food / Math.max(1, mouths)).toFixed(1)} months`} tone={food < mouths ? 'bad' : 'good'} />
      <Meter label="Output" value={efficiency(g, f) * 100} max={200} text={`${Math.round(efficiency(g, f) * 100)}%`} tone={efficiency(g, f) >= 1 ? 'good' : ''} />
      {L.last && <details class="fold more"><summary>What last month made</summary><div class="store">{Object.entries(L.last).filter(([, n]) => n).map(([k, n]) => <span key={k}><b>{fmt(n)}</b> {LAST[k] || label(k).toLowerCase()}</span>)}</div></details>}
      <h4>The people at their trades</h4>
      <div class="trades-list">{JOBLIST.map(j => (
        <button type="button" key={j} class="trade-row" onClick={() => p.onPart(j)}>
          <Icon name={TRADE_ICON[j]} size={24} tone={st.alloc[j] ? '' : 'off'} /><span class="tr-name">{JOBS[j].name}</span><span class="tr-bar"><i style={{ width: `${st.alloc[j] || 0}%` }} /></span><span class="tr-n">{st.alloc[j] || 0}%</span>
        </button>))}
      </div>
      <h4>In store</h4>
      <div class="store">{Object.entries(f.stock).filter(([, n]) => n > 0).map(([k, n]) => <span key={k}><b>{fmt(n)}</b> {label(k).toLowerCase()}</span>)}{Object.keys(f.wares).length > 0 && <span><b>{fmt(Object.values(f.wares).reduce((s, n) => s + n, 0))}</b> wares</span>}{!Object.keys(f.stock).length && <span class="muted">Nothing.</span>}</div>
      {people.length > 0 && <><h4>Your people here</h4><div class="folk">{people.map(c => <button type="button" key={c.id} class="person" onClick={() => ui.open({ k: 'char', id: c.id })}><Bust look={lookOf(g, c)} size={34} /><span><b>{c.name}</b><i>{c.role}</i></span><span class="candles small" title={`${actsOf(c) - plannedActs(P, c)} of ${actsOf(c)} actions free`}>{Array.from({ length: actsOf(c) }, (_, i) => <i key={i} class={i < plannedActs(P, c) ? 'spent' : ''} />)}</span></button>)}</div></>}
      {here.filter(x => x.type === 'field').length > 0 && <><h4>Forces at the gate</h4><div class="folk">{here.filter(x => x.type === 'field').map(x => <button type="button" key={x.id} class="person" onClick={() => ui.open({ k: 'army', id: x.id })}><Icon name="flag" size={30} tone="ruby" /><span><b>{x.name}</b><i>{fmt(soldiers(x))} soldiers</i></span></button>)}</div></>}
      <h4>Ordered this month</h4>
      <Given who={f.id} empty={<span class="muted">Nothing new. The holding keeps working as it is set.</span>} />
      <details class="fold"><summary>Other orders for this holding</summary><Actions who={f.id} /></details>
    </>
  );
}

export function CityScene(p: { id: number; part?: string }) {
  const ui = useUI(), { g, P } = ui, f = g.forces[p.id];
  const part = p.part || '', setPart = (k: string) => ui.open({ k: 'city', id: p.id, part: k === part ? '' : k });
  if (!f || !f.loc || f.pos !== P.id) return <div class="scene"><div class="scene-empty"><p>This holding is no longer yours.</p><Btn onClick={() => ui.open({ k: 'map' })}>Back to the map</Btn></div></div>;
  const L = f.loc as Loc;
  return (
    <div class="scene city">
      <div class="scene-stage">
        <Picture f={f} part={part} onPart={setPart} />
        <div class="scene-bar">
          <Btn small onClick={() => ui.open({ k: 'map' })}>To the map</Btn>
          <span class="scene-title">{f.name}</span>
          <span class="scene-sub">{LOCKIND[L.kind].name} of the {RACES[L.race].folk} · {TERRAIN[g.map[f.y * g.w + f.x].t].name.toLowerCase()}</span>{L.seat && <Pill tone="gold">Seat</Pill>}
        </div>
      </div>
      <aside class="plaque">
        {part && <button type="button" class="backlink" onClick={() => setPart(part)}><Icon name="march" flat size={14} /><span>All of {f.name}</span></button>}
        {part && <Ask unit={f.id} quiet fams={(JOBLIST as string[]).includes(part) ? ['work'] : part === 'keep' ? ['levy'] : part === 'market' ? ['market', 'build'] : part === 'barracks' ? ['soldiers', 'supply'] : ['build']} />}
        {!part && <Summary f={f} onPart={setPart} />}
        {(JOBLIST as string[]).includes(part) && <Trade f={f} job={part as Job} onPart={setPart} />}
        {part === 'keep' && <Keep f={f} />}
        {part === 'walls' && <Walls f={f} />}
        {part === 'market' && <Market f={f} />}
        {part === 'barracks' && <Barracks f={f} />}
        {part === 'plot' && <Guild f={f} />}
        {part.startsWith('guild:') && <Guild f={f} kind={part.slice(6)} />}
        {part && part !== 'plot' && !part.startsWith('guild:') && <UnitAhead unit={f.id} />}
        {part && <><h4>Ordered this month</h4><Given who={f.id} empty={<span class="muted">Nothing new yet.</span>} /></>}
      </aside>
    </div>
  );
}
void SPECS; void (0 as unknown as Game);
