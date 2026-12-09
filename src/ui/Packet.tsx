import { useEffect, useState } from 'preact/hooks';
import { FACTIONS, SPECS, SPEC_LIST, charsIn, dateStr, fmt, forceKind, forceStr, hostile, maxMP, ownChars, ownForces, soldiers, type Seen } from '../engine';
import { SLOT_NAMES, orderSlot, useUI } from './ctx';
import { mapImage } from './Map';
import { turnLine } from './store';

/** Asks for the turn packet to be printed. The packet listens for it. */
export const printPacket = () => window.dispatchEvent(new Event('lewilyn-packet'));

const say = (p: Record<string, any>) => Object.entries(p).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k} ${Array.isArray(v) ? v.join(',') : v}`).join('; ');

/**
 * The turn on paper: the map as the house knows it, what it commands, what it has seen, and a sheet to plan the month on with a pen.
 * Nothing in it is needed to play. It is for thinking away from the screen; the orders are then written at the desk as always.
 */
export function Packet() {
  const ui = useUI(), { g, P } = ui;
  const [map, setMap] = useState<{ url: string; w: number; h: number } | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const go = () => { setMap(mapImage(ui)); setOn(true); };
    const done = () => { document.body.classList.remove('packet-print'); setOn(false); };
    window.addEventListener('lewilyn-packet', go); window.addEventListener('afterprint', done);
    return () => { window.removeEventListener('lewilyn-packet', go); window.removeEventListener('afterprint', done); };
  }, [ui]);
  useEffect(() => {
    if (!on) return;
    document.body.classList.add('packet-print');
    const t = setTimeout(() => window.print(), 250);
    return () => clearTimeout(t);
  }, [on]);
  if (!on) return null;

  const forces = ownForces(g, P.id), chars = ownChars(g, P.id);
  const seen = (Object.entries(P.seen) as [string, Seen][]).filter(([, s]) => s.type === 'field' || s.turn >= g.turn - 1).sort((a, b) => b[1].turn - a[1].turn).slice(0, 40);
  const byWho = (k: string) => SPEC_LIST.filter(s => s.sponsor === k && (!s.only || s.only === P.arch)).map(s => `${s.code} ${s.name}`).join(' · ');
  return (
    <div class="packet">
      <section class="sheet">
        <header>
          <div class="kicker">Turn packet · {g.name}</div>
          <h1>{P.name}</h1>
          <div class="dateline">{dateStr(g)} · {turnLine(g.turn, g.maxTurns)} · {FACTIONS[P.faction].name} · {fmt(P.crowns)} crowns · renown {P.renown}</div>
        </header>
        {map && <img class="pmap" src={map.url} alt="The map as your house knows it" style={{ aspectRatio: `${map.w} / ${map.h}` }} />}
        <p class="pnote">The map as your house knows it, with column numbers along the top and row numbers down the side. A province is written column, row. Shields are forces in the field; a ringed shield or holding is yours. Draw on it.</p>
      </section>

      <section class="sheet">
        <h2>What you command</h2>
        <table>
          <thead><tr><th>Id</th><th>Force or holding</th><th>At</th><th>Soldiers</th><th>Strength</th><th>Move</th><th>Characters with it</th></tr></thead>
          <tbody>{forces.map(f => <tr key={f.id}><td>F{f.id}</td><td>{f.name}<br /><i>{forceKind(f)}{f.loc ? `, ${fmt(f.loc.pop)} people, walls ${f.loc.walls}` : ''}</i></td><td>{f.x},{f.y}</td><td>{fmt(soldiers(f))}</td><td>{fmt(forceStr(g, f))}</td><td>{f.type === 'field' ? maxMP(g, f) : ''}</td><td>{charsIn(g, f.id).filter(c => c.pos === P.id).map(c => `${c.name} (C${c.id})`).join(', ')}</td></tr>)}</tbody>
        </table>
        <h2>Characters</h2>
        <table>
          <thead><tr><th>Id</th><th>Name</th><th>Role</th><th>Actions</th><th>Notes</th></tr></thead>
          <tbody>{chars.map(c => <tr key={c.id}><td>C{c.id}</td><td>{c.name}</td><td>{c.role}{c.main ? ', head of house' : ''}</td><td>{c.state === 'ok' ? (c.main ? 3 : 2) : 'captive'}</td><td>{[c.wounds > 0 ? `wounds ${Math.round(c.wounds)}%` : '', c.spells.length ? `${c.spells.length} spells` : '', c.gear.length ? `${c.gear.length} items` : ''].filter(Boolean).join(', ')}</td></tr>)}</tbody>
        </table>
        <h2>Seen in the field</h2>
        {seen.length ? (
          <table>
            <thead><tr><th>Id</th><th>Name</th><th>Of</th><th>At</th><th>Size</th><th>Seen</th></tr></thead>
            <tbody>{seen.map(([id, s]) => <tr key={id}><td>F{id}</td><td>{s.name}{hostile(g, P.id, s.pos) ? ' (hostile)' : ''}</td><td>{s.type === 'lair' ? s.kind : g.pos[s.pos]?.name}</td><td>{s.x},{s.y}</td><td>{s.size ? `${s.detail ? '' : 'about '}${fmt(s.size)}` : ''}</td><td>{g.turn - s.turn <= 1 ? 'this month' : `${g.turn - s.turn - 1} mo. ago`}</td></tr>)}</tbody>
          </table>) : <p class="pnote">Nothing.</p>}
      </section>

      <section class="sheet">
        <h2>Order sheet for {dateStr(g)}</h2>
        <p class="pnote">Orders are carried out in this sequence, all houses together. Plan here with a pen, then write the orders at the desk and seal them. Orders already written at the desk are filled in.</p>
        {SLOT_NAMES.map((n, i) => {
          const mine = P.orders.filter(o => orderSlot(o) === i), blank = Math.max(i === 3 || i === 0 ? 4 : 3, 2);
          return (
            <div class="pslot" key={n}>
              <h3>{i + 1}. {n}</h3>
              <table class="lines">
                <thead><tr><th>Who</th><th>Order</th><th>Details</th></tr></thead>
                <tbody>
                  {mine.map(o => <tr key={o.uid}><td>{g.chars[o.who] ? `${g.chars[o.who].name} (C${o.who})` : g.forces[o.who] ? `${g.forces[o.who].name} (F${o.who})` : 'The house'}</td><td>{o.code} {SPECS[o.code]?.name}</td><td>{say(o.p)}</td></tr>)}
                  {Array.from({ length: blank }, (_, k) => <tr key={`b${k}`} class="blank"><td /><td /><td /></tr>)}
                </tbody>
              </table>
            </div>);
        })}
        <h2>The orders, by who gives them</h2>
        <p class="codes"><b>The house:</b> {byWho('pos')}</p>
        <p class="codes"><b>A character:</b> {byWho('char')}</p>
        <p class="codes"><b>A holding:</b> {byWho('loc')}</p>
        <p class="codes"><b>A force in the field:</b> {byWho('field')}</p>
        <p class="codes"><b>A force or a holding:</b> {SPEC_LIST.filter(s => !['pos', 'char', 'loc', 'field'].includes(s.sponsor)).map(s => `${s.code} ${s.name}`).join(' · ')}</p>
      </section>
    </div>
  );
}
