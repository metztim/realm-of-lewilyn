import type { ComponentChildren } from 'preact';
import { ITEMS, SPECS, TALES, bearing, type Order } from '../engine';
import { useUI, type UI } from './ctx';
import { Shield, glassOf } from './art';
import { Face } from './paint';
import { Icon } from './Act';
import { Medal } from './Medal';
import { STUDY, url } from './cards';
import { sightUrl } from './word';

// What an order leaves to be chosen, as things to pick up: a face, a host, a painted thing, or a sign struck on a
// token, with its name beneath. Where the choice needs more words than a token holds, it stands on a plate.

interface Look { pic?: ComponentChildren; art?: string; icon?: string; /** A number on the rim, and whether it burns: taught here, or wanted. */ rim?: number | string; lit?: string; /** The sign, so many times over: one loaf or three. */ n?: number; tint?: string }
export interface Pick<T extends string | number> extends Look { v: T; l: string; s?: string }

/** Choices as struck tokens, one of them lying on top. */
export function Tokens<T extends string | number>(p: { value?: T; of: Pick<T>[]; onPick: (v: T) => void; disabled?: boolean; label?: string; small?: boolean }) {
  return (
    <div class={`toks ${p.small ? 'small' : ''}`} role="radiogroup" aria-label={p.label}>
      {p.of.map(o => <button type="button" key={String(o.v)} role="radio" aria-checked={String(o.v) === String(p.value)} disabled={p.disabled} class={`tok ${String(o.v) === String(p.value) ? 'on' : ''}`} title={o.s ? `${o.l}: ${o.s}` : o.l} onClick={() => p.onPick(o.v)}><Struck {...o} /><b>{o.l}</b>{o.s && <i>{o.s}</i>}</button>)}
    </div>
  );
}
/** The round thing itself. */
function Struck(o: Look) {
  const n = o.n || 1, rim = o.rim != null && <em class={o.lit ? 'lit' : ''} title={o.lit}>{o.rim}</em>;
  if (o.pic) return <span class="tok-pic">{o.pic}{rim}</span>;
  return <span class={`tok-pic struck ${o.art ? 'painted' : ''}`} style={o.art ? `background-image:url(${o.art})` : o.tint ? `--tint:${o.tint}` : ''}>{o.icon && Array.from({ length: n }, (_, i) => <Icon key={i} name={o.icon!} flat size={n > 1 ? 34 - n * 6 : 28} />)}{rim}</span>;
}

/** The sign of a thing that lies in a store. */
export const GOOD_SIGN: Record<string, string> = { food: 'wheat', iron: 'pick', gems: 'star', timber: 'tree', stone: 'stone', horses: 'horse', crowns: 'coin', wares: 'crate', spears: 'spear', swords: 'sword', bows: 'bow', shields: 'shield', mail: 'mail', draughts: 'heart' };
export const itemSign = (k: string) => { const t = ITEMS[k]; return !t ? 'crate' : t.slot === 'weapon' ? (/bow/i.test(t.name) ? 'bow' : 'sword') : t.slot === 'armour' ? 'mail' : t.slot === 'mount' ? 'horse' : 'ring'; };
export const TROOP_SIGN: Record<string, string> = { militia: 'people', spearmen: 'spear', swordsmen: 'sword', archers: 'bow', riders: 'horse', knights: 'horn', wardens: 'tree' };
export const GUILD_SIGN: Record<string, string> = { shrine: 'sun', lodge: 'staff', hall: 'sword', rangers: 'bow', den: 'dagger', counting: 'coin', college: 'book' };
const SIGN: Record<string, Record<string, string>> = {
  vote: { war: 'sword', peace: 'heart', abstain: 'stop' }, resp: { ignore: 'march', attack: 'sword', block: 'shield', evade: 'eye' }, mode: { march: 'march', forced: 'horse', stealth: 'eye' },
  smith: { spears: 'spear', swords: 'sword', bows: 'bow' }, armour: { shields: 'shield', mail: 'mail' }, wares: { crowns: 'coin', wares: 'crate' },
  kind: { ...TROOP_SIGN, ...GUILD_SIGN, hunt: 'skull', tourney: 'sword', fair: 'coin', crusade: 'flame' },
};
/** What a choice looks like, or nothing where only words will do. */
function look(ui: UI, o: Order, k: string, v: string | number): Look | null {
  const { g, P } = ui, c = g.chars[+v], f = g.forces[+v], q = g.pos[+v];
  if (k === 'char' && c) return { pic: <span class="medal"><Face c={c} g={g} size={52} /></span> };
  if ((k === 'pos' || (k === 'to' && o.code === 'B13')) && q) return { pic: <Shield name={q.name} faction={q.faction} size={50} /> };
  if (/^(target|to|into|force|at)$/.test(k) && f) return { pic: <Medal g={g} f={f} size={58} /> };
  if (k === 'what') return { art: url(STUDY[String(v)] || 'book') };
  if (k === 'rumour') { const r = P.rumours?.find(x => x.id === +v); return r ? { art: sightUrl(r) } : null; }
  if (k === 'spell') return v ? { art: url(o.code === 'C7' || o.code === 'C6' ? 'spell' : 'book') } : { icon: 'cross' };
  if (k === 'good') return { icon: GOOD_SIGN[String(v)] || itemSign(String(v)) };
  if (k === 'item') return { icon: itemSign(String(v).replace(/^un:/, '')) };
  if (k === 'faction') return { icon: 'flag', tint: glassOf(+v) };
  if (k === 'deed') return { icon: 'crown' };
  if (k === 'garrison' || k === 'slot') return +v ? { icon: 'people' } : { icon: 'cross' };
  const s = SIGN[k]?.[String(v)]; return s ? { icon: s } : null;
}
/** The name of a choice, and what there is to say of it. The clerks' marks stay in the books. */
export function named(l: string): [string, string] {
  const t = l.replace(/ \([FC]\d+(?:, )?([^)]*)\)/, (_, r) => (r ? ` (${r})` : '')), m = t.match(/^([^:(]+?)\s*(?:\(([^)]*)\)|:|$)\s*,?\s*(.*)$/);
  return m ? [m[1].trim().replace(/,$/, ''), [m[2], m[3]].filter(Boolean).join(', ')] : [l, ''];
}

/** The same for the few choices whose label is a small account: what it is now, and what a guild teaches here. */
function said(ui: UI, k: string, x: { v: string | number; l: string }): { l: string; s: string; rim?: Look } {
  const [l, s] = named(x.l);
  if (k === 'what') { const m = s.match(/^now (\d+)(, taught here)?/); if (m) return { l, s: '', rim: { rim: m[1], lit: m[2] ? 'A guild here teaches it' : undefined } }; }
  if (k === 'rumour') { const r = ui.P.rumours?.find(q => q.id === +x.v); if (r) { const w = bearing(ui.g, ui.P, r.x, r.y); return { l: TALES[r.k].title, s: `${w[0].toUpperCase()}${w.slice(1)} of you` }; } }
  return { l, s };
}

/** One thing an order leaves open. */
export function Choice(p: { o: Order; k: string; label: string; opts: { v: string | number; l: string }[]; set: (v: string | number) => void }) {
  const ui = useUI(), all = p.opts.map(x => ({ v: x.v, ...said(ui, p.k, x) })).map(x => ({ ...x, look: { ...look(ui, p.o, p.k, x.v), ...x.rim } })), v = p.o.p[p.k];
  if (!all.length) return <div class="pick"><h4>{p.label}</h4><p class="muted">Nothing here to choose from.</p></div>;
  const bare = (k: Look) => !k.pic && !k.art && !k.icon, plates = all.some(x => bare(x.look) || x.s.length > 26 || x.l.length > 24);
  return (
    <div class="pick">
      {all.length > 1 && p.label !== SPECS[p.o.code]?.name && <h4>{p.label}</h4>}
      {plates ? <div class={`plates ${all.length > 5 ? 'many' : ''}`} role="radiogroup" aria-label={p.label}>{all.map(x => <button type="button" key={String(x.v)} role="radio" aria-checked={String(x.v) === String(v)} class={`plate ${String(x.v) === String(v) ? 'on' : ''}`} onClick={() => p.set(x.v)}>{!bare(x.look) && <Struck {...x.look} />}<span><b>{x.l}</b>{x.s && <i>{x.s}</i>}</span></button>)}</div>
        : <Tokens value={v as string | number} of={all.map(x => ({ v: x.v, l: x.l, s: x.s, ...x.look }))} onPick={p.set} label={p.label} />}
    </div>
  );
}
/** Whether something is done before the host marches or after it has. */
export function When(p: { value: string; onPick: (v: string) => void }) {
  return <div class="when" role="radiogroup" aria-label="When">{[['pre', 'Before the march'], ['post', 'After the march']].map(([v, l]) => <button type="button" key={v} role="radio" aria-checked={p.value === v} class={p.value === v ? 'on' : ''} onClick={() => p.onPick(v)}><span>{l}</span></button>)}</div>;
}
