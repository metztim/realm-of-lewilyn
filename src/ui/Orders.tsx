import {
  JOBLIST, JOBS, PHASE_NAME, SPECS, SPEC_LIST, charsIn, coord, describe, findPath, fmt, forceKind, maxMP, oddsWord, ownChars, ownForces, sponsorName, trimPath,
  type Character, type Force, type Game, type Order, type Param, type Spec,
} from '../engine';
import { Btn, Pill, SLOT_NAMES, orderSlot, sponsorForce, useUI, walk, type UI } from './ctx';

const sponsorKind = (g: Game, who: number): 'char' | 'field' | 'loc' | 'pos' => g.chars[who] ? 'char' : g.forces[who] ? (g.forces[who].type === 'field' ? 'field' : 'loc') : 'pos';
const fits = (s: Spec, k: string) => s.sponsor === k || (s.sponsor === 'force' && (k === 'field' || k === 'loc'));

/** Fills defaults and drops choices that are no longer on offer. */
export function settle(g: Game, o: Order): Order {
  const s = SPECS[o.code]; if (!s) return o;
  const p = { ...o.p }, out = { ...o, p };
  for (let pass = 0; pass < 2; pass++) for (const q of s.params) {
    if (q.show && !q.show(out)) continue;
    if (q.type === 'choice') {
      const opts = q.opts!(g, out);
      if (!opts.some(x => String(x.v) === String(p[q.key]))) p[q.key] = opts.some(x => String(x.v) === String(q.def)) ? q.def : opts[0]?.v;
    } else if (p[q.key] === undefined) {
      if (q.type === 'num') p[q.key] = q.def ?? q.min ?? 0;
      else if (q.type === 'text') p[q.key] = q.def ?? '';
      else if (q.type === 'alloc') p[q.key] = { ...(g.forces[o.who]?.loc?.alloc || {}) };
    }
  }
  return out;
}

export function planned(ui: UI, c: Character): number {
  return ui.P.orders.filter(o => o.who === c.id && o.uid !== ui.editing && SPECS[o.code]?.acts).reduce((s, o) => s + (SPECS[o.code].acts || 0), 0);
}
const actsOf = (c: Character) => (c.state === 'ok' ? (c.main ? 3 : 2) : 0);

export function OrdersTab() {
  const ui = useUI(), { P, g } = ui;
  return (
    <div class="tabbody">
      {ui.locked
        ? <div class="note">{g.over ? 'The chronicle is closed. No more orders can be written.' : ui.net && !P.alive ? 'Your house has fallen. You can still read the reports and write letters.' : 'Your orders are sealed and wait for the courier. Break the seal in the top bar to change them.'}</div>
        : <Composer />}
      <Sheet />
      {!ui.locked && P.orders.length === 0 && <p class="muted">Nothing is written yet. Pick who gives an order above, or use an Orders button on the map or in the Holdings tab. Holdings keep their production settings from month to month, and forces keep their encounter orders, so you only write what should change.</p>}
    </div>
  );
}

function Composer() {
  const ui = useUI(), { g, P, draft } = ui;
  const who = draft ? draft.who : -1, kind = who >= 0 ? sponsorKind(g, who) : null;
  const chars = ownChars(g, P.id).filter(c => c.state === 'ok'), forces = ownForces(g, P.id);
  const specs = kind ? SPEC_LIST.filter(s => fits(s, kind)) : [];
  const spec = draft ? SPECS[draft.code] : undefined;
  const set = (key: string, v: any) => ui.setDraft(settle(g, { ...draft!, p: { ...draft!.p, [key]: v } }));
  const c = g.chars[who], f = sponsorForce(g, who);
  const warn: string[] = [];
  if (spec && c && spec.acts && planned(ui, c) + spec.acts > actsOf(c)) warn.push(`${c.name} already has ${planned(ui, c)} of ${actsOf(c)} actions planned this month. Orders past the limit fail.`);
  if (spec && spec.phase === 'mil' && P.orders.some(o => o.who === who && o.uid !== ui.editing && SPECS[o.code]?.phase === 'mil')) warn.push('This force already has a military order this month. A force carries out one; the second fails.');
  if (spec && spec.code === 'V1' && P.orders.some(o => o.who === who && o.uid !== ui.editing && o.code === 'V1')) warn.push('This force already has a march order. The second starts where the first ends.');
  const odds = spec?.odds && draft ? spec.odds(g, draft) : null;
  const missing = spec && draft ? spec.params.find(q => (!q.show || q.show(draft)) && q.type !== 'num' && q.type !== 'text' && (draft.p[q.key] === undefined || draft.p[q.key] === '')) : undefined;
  const add = () => {
    if (!draft || !spec) return;
    ui.act(g => {
      const list = g.pos[g.player].orders, at = list.findIndex(o => o.uid === ui.editing);
      const o = { ...draft, uid: at >= 0 ? draft.uid : list.reduce((m, x) => Math.max(m, x.uid), 0) + 1 };
      if (at >= 0) list[at] = o; else list.push(o);
    });
    ui.setEditing(null); ui.setPick(null);
    ui.setDraft({ uid: 0, code: '', who, p: {} });
  };
  return (
    <div class="card composer">
      <h3>{ui.editing ? 'Change an order' : 'Write an order'}</h3>
      <label class="row"><span class="lbl">Who</span>
        <select value={String(who)} onChange={e => { ui.setEditing(null); ui.setPick(null); ui.setDraft({ uid: 0, code: '', who: +(e.target as HTMLSelectElement).value, p: {} }); }}>
          <option value="-1" disabled>Choose who gives the order</option>
          <option value="0">{P.name} (the house itself)</option>
          <optgroup label="Characters">{chars.map(c => { const fo = g.forces[c.force]; return <option key={c.id} value={c.id}>{c.name}, {c.role.toLowerCase()} in {fo?.name} ({planned(ui, c)}/{actsOf(c)} actions)</option>; })}</optgroup>
          <optgroup label="Forces in the field">{forces.filter(f => f.type === 'field').map(f => <option key={f.id} value={f.id}>{f.name} (F{f.id}, {forceKind(f).toLowerCase()} at {coord(f.x, f.y)})</option>)}</optgroup>
          <optgroup label="Holdings">{forces.filter(f => f.type === 'location').map(f => <option key={f.id} value={f.id}>{f.name} (F{f.id}, {forceKind(f).toLowerCase()} at {coord(f.x, f.y)})</option>)}</optgroup>
        </select>
      </label>
      {kind && (
        <label class="row"><span class="lbl">Order</span>
          <select value={draft!.code} onChange={e => { ui.setPick(null); ui.setDraft(settle(g, { uid: draft!.uid, code: (e.target as HTMLSelectElement).value, who, p: {} })); }}>
            <option value="" disabled>Choose an order</option>
            {(['basic', 'act', 'mil', 'move', 'prod'] as const).map(ph => { const l = specs.filter(s => s.phase === ph); return l.length ? <optgroup key={ph} label={PHASE_NAME[ph]}>{l.map(s => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}</optgroup> : null; })}
          </select>
        </label>
      )}
      {spec && draft && (
        <>
          <p class="help">{spec.help}</p>
          {spec.params.filter(q => !q.show || q.show(draft)).map(q => <Field key={q.key} q={q} o={draft} f={f} set={set} />)}
          {odds !== null && odds !== undefined && <p class="odds">The clerks judge the chance: <b>{oddsWord(odds)}</b>.</p>}
          {warn.map(w => <p class="warn" key={w}>{w}</p>)}
          <div class="actions">
            <Btn kind="primary" onClick={add} disabled={!!missing} title={missing ? `Still needed: ${missing.label}` : ''}>{ui.editing ? 'Save the change' : 'Add to the orders'}</Btn>
            <Btn kind="quiet" onClick={() => { ui.setEditing(null); ui.setPick(null); ui.setDraft(null); }}>Cancel</Btn>
          </div>
        </>
      )}
    </div>
  );
}

function Field(p: { q: Param; o: Order; f?: Force; set: (k: string, v: any) => void }) {
  const ui = useUI(), { g, P } = ui, { q, o, f } = p, v = o.p[q.key];
  if (q.type === 'choice') {
    const opts = q.opts!(g, o);
    if (!opts.length) return <div class="row"><span class="lbl">{q.label}</span><span class="muted">Nothing here to choose from. This order cannot be carried out where the sponsor stands.</span></div>;
    return (
      <label class="row"><span class="lbl">{q.label}</span>
        <select value={String(v)} onChange={e => { const raw = (e.target as HTMLSelectElement).value; p.set(q.key, opts.find(x => String(x.v) === raw)?.v ?? raw); }}>
          {opts.map(x => <option key={String(x.v)} value={String(x.v)}>{x.l}</option>)}
        </select>
      </label>
    );
  }
  if (q.type === 'num') return <label class="row"><span class="lbl">{q.label}</span><input type="number" value={v ?? 0} min={q.min} max={q.max} onInput={e => p.set(q.key, +(e.target as HTMLInputElement).value || 0)} />{q.hint && <span class="muted small">{q.hint}</span>}</label>;
  if (q.type === 'text') return <label class="row"><span class="lbl">{q.label}</span><input type="text" value={v ?? ''} maxLength={40} onInput={e => p.set(q.key, (e.target as HTMLInputElement).value)} /></label>;
  if (q.type === 'spot') {
    const on = ui.pick?.key === q.key;
    return <div class="row"><span class="lbl">{q.label}</span><span>{Array.isArray(v) ? <b>{coord(v[0], v[1])}</b> : <span class="muted">not chosen</span>} <Btn small kind={on ? 'primary' : undefined} onClick={() => ui.setPick(on ? null : { type: 'spot', key: q.key })}>{on ? 'Click the map' : 'Choose on the map'}</Btn></span></div>;
  }
  if (q.type === 'path') {
    const on = ui.pick?.key === q.key, path = String(v || '');
    let info = <span class="muted">No route yet.</span>;
    if (f && path) {
      const mult = o.p.mode === 'forced' ? 1.3 : o.p.mode === 'stealth' ? 0.7 : 1, reach = trimPath(g, f, path, mult).length, pts = walk(f, path), end = pts[pts.length - 1], stop = pts[Math.max(0, reach - 1)];
      info = reach >= pts.length
        ? <span>{pts.length} province{pts.length === 1 ? '' : 's'} to <b>{coord(end[0], end[1])}</b>, within this month’s {Math.round(maxMP(g, f) * mult)} movement points.</span>
        : <span>{pts.length} provinces to <b>{coord(end[0], end[1])}</b>. With {Math.round(maxMP(g, f) * mult)} movement points the force gets {reach ? <>as far as <b>{coord(stop[0], stop[1])}</b> ({reach} province{reach === 1 ? '' : 's'})</> : 'nowhere'} this month. Order the rest next turn.</span>;
    }
    return (
      <div class="row"><span class="lbl">{q.label}</span>
        <span>{info} <Btn small kind={on ? 'primary' : undefined} onClick={() => ui.setPick(on ? null : { type: 'path', key: q.key })}>{on ? 'Click the map' : path ? 'Change the route' : 'Choose on the map'}</Btn></span>
      </div>
    );
  }
  if (q.type === 'alloc') {
    const a = (v || {}) as Record<string, number>, sum = JOBLIST.reduce((s, j) => s + (+a[j] || 0), 0), pop = f?.loc?.pop || 0;
    return (
      <div class="alloc">
        {JOBLIST.map(j => (
          <label key={j} class="alloc-row">
            <span class="lbl">{JOBS[j].name}</span>
            <input type="range" min={0} max={100} value={a[j] || 0} onInput={e => p.set(q.key, { ...a, [j]: +(e.target as HTMLInputElement).value })} />
            <input type="number" min={0} max={100} value={a[j] || 0} onInput={e => p.set(q.key, { ...a, [j]: Math.max(0, Math.min(100, +(e.target as HTMLInputElement).value || 0)) })} />
            <span class="muted small">{fmt(pop * (a[j] || 0) / 100)} · {JOBS[j].out}</span>
          </label>
        ))}
        <p class={sum > 100 ? 'warn' : 'muted'}>{sum}% set to work, {Math.max(0, 100 - sum)}% idle.{sum > 100 ? ' The shares come to more than a hundred; the order will fail.' : ''}</p>
      </div>
    );
  }
  void P;
  return null;
}

function Sheet() {
  const ui = useUI(), { g, P } = ui;
  const groups = SLOT_NAMES.map((name, i) => ({ name, list: P.orders.filter(o => orderSlot(o) === i) })).filter(x => x.list.length);
  if (!groups.length) return null;
  const move = (o: Order, dir: number) => ui.act(g => {
    const list = g.pos[g.player].orders, peers = list.filter(x => orderSlot(x) === orderSlot(o)), k = peers.findIndex(x => x.uid === o.uid), other = peers[k + dir];
    if (!other) return;
    const a = list.findIndex(x => x.uid === o.uid), b = list.findIndex(x => x.uid === other.uid);
    [list[a], list[b]] = [list[b], list[a]];
  });
  return (
    <div class="sheet">
      <h3>The orders of {P.name} <span class="muted">· {P.orders.length} written</span></h3>
      <p class="muted small">Orders are carried out in this sequence, and within a group from top to bottom.</p>
      {groups.map(gr => (
        <div key={gr.name}>
          <h4>{gr.name}</h4>
          {gr.list.map((o, i) => (
            <div key={o.uid} class={`order ${ui.editing === o.uid ? 'editing' : ''}`}>
              <Pill>{o.code}</Pill>
              <div class="order-text"><b>{SPECS[o.code]?.name}</b> <span class="muted">· {sponsorName(g, o)}</span><div class="muted">{describe(g, o) || 'no particulars'}</div></div>
              {!ui.locked && (
                <div class="order-tools">
                  <Btn small kind="quiet" disabled={i === 0} onClick={() => move(o, -1)} title="Earlier">↑</Btn>
                  <Btn small kind="quiet" disabled={i === gr.list.length - 1} onClick={() => move(o, 1)} title="Later">↓</Btn>
                  <Btn small kind="quiet" onClick={() => { ui.setEditing(o.uid); ui.setDraft(settle(g, { ...o, p: { ...o.p } })); }}>Change</Btn>
                  <Btn small kind="quiet" onClick={() => { ui.act(g => { const P = g.pos[g.player]; P.orders = P.orders.filter(x => x.uid !== o.uid); }); if (ui.editing === o.uid) { ui.setEditing(null); ui.setDraft(null); } }}>Strike</Btn>
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Called by the map while a route or a province is being chosen. */
export function pickOnMap(ui: UI, x: number, y: number, shift: boolean) {
  const { g, P, draft, pick } = ui; if (!draft || !pick) return;
  if (pick.type === 'spot') { ui.setDraft({ ...draft, p: { ...draft.p, [pick.key]: [x, y] } }); ui.setPick(null); return; }
  const f = sponsorForce(g, draft.who); if (!f) return;
  const old = shift ? String(draft.p[pick.key] || '') : '', pts = walk(f, old), start = pts.length ? pts[pts.length - 1] : [f.x, f.y];
  const r = findPath(g, start[0], start[1], x, y, P.explored);
  if (!r) return;
  ui.setDraft({ ...draft, p: { ...draft.p, [pick.key]: old + r.path } });
}

void charsIn;
