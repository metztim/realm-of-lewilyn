import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { SPECS, SPEC_LIST, charsIn, describe, forcesAt, hostile, locAt, oddsWord, soldiers, stat, type Game, type Order, type Param, type Position, type Spec } from '../engine';
import { Btn, sponsorForce, useUI, type UI } from './ctx';
import { actsOf, milOf, ordersOf, plannedActs, tell } from './counsel';
import { Field, settle } from './Orders';
import { advised } from './advisors';

// Orders as things to click: a card for every order a character, force, or holding can give where it stands,
// and, for an order that needs particulars, pickers in place of a form.

const star = (() => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 4 : 9.5; d += `${i ? 'L' : 'M'}${(12 + Math.cos(a) * r).toFixed(2)},${(12.5 + Math.sin(a) * r).toFixed(2)} `; } return d + 'Z'; })();
export const ICONS: Record<string, string> = {
  march: 'M3.5,10.5 H13.5 V6 L21,12 L13.5,18 V13.5 H3.5 Z',
  sword: 'M12,3 L13.6,5 V14 H16.5 V15.8 H13.3 V20 H10.7 V15.8 H7.5 V14 H10.4 V5 Z',
  shield: 'M4.5,3.5 H19.5 V12 C19.5,17 12,21 12,21 C12,21 4.5,17 4.5,12 Z',
  tower: 'M5,21 V8.5 H3.5 V3.5 H7 V6 H10 V3.5 H14 V6 H17 V3.5 H20.5 V8.5 H19 V21 H14 V15.5 a2,2 0 0 0 -4,0 V21 Z',
  tent: 'M12,3.5 L21.5,20.5 H14.5 L12,13 L9.5,20.5 H2.5 Z',
  eye: 'M2,12 C5.5,6 18.5,6 22,12 C18.5,18 5.5,18 2,12 Z M12,8.5 a3.5,3.5 0 1 0 0.001,0 Z',
  wheat: 'M11.3,21 V9 H12.7 V21 Z M12,3 L14.6,6 L12,9 L9.4,6 Z M8,8.5 L11,10.5 V14 L8,12 Z M16,8.5 L13,10.5 V14 L16,12 Z M8,13.5 L11,15.5 V19 L8,17 Z M16,13.5 L13,15.5 V19 L16,17 Z',
  road: 'M8,3 H10.5 L8.5,21 H3 Z M13.5,3 H16 L21,21 H15.5 Z M11.4,4 H12.6 V7.5 H11.4 Z M11.3,10 H12.7 V14 H11.3 Z M11.1,16.5 H12.9 V21 H11.1 Z',
  flame: 'M12,2.5 C13,6.5 18,9 18,14.5 A6,6 0 0 1 6,14.5 C6,11.5 8,10.5 8.5,8 C10,9.5 10.5,11 10.5,12 C12,10 12.5,6 12,2.5 Z',
  ring: 'M12,3 a9,9 0 1 0 0.001,0 Z M12,6 a6,6 0 1 1 -0.001,0 Z M10,9.5 H14 V14.5 H10 Z',
  skull: 'M12,3 C7,3 4,6.5 4,11 C4,13.5 5,15.5 7,16.5 V20 H17 V16.5 C19,15.5 20,13.5 20,11 C20,6.5 17,3 12,3 Z M8.5,9.5 a1.8,1.8 0 1 0 0.001,0 Z M15.5,9.5 a1.8,1.8 0 1 0 0.001,0 Z M11,15 H13 V17.5 H11 Z',
  book: 'M3,5 H10.5 C11.3,5 12,5.5 12,6.3 C12,5.5 12.7,5 13.5,5 H21 V19 H13.5 C12.7,19 12,19.5 12,20 C12,19.5 11.3,19 10.5,19 H3 Z M11.4,7.5 H12.6 V17.5 H11.4 Z',
  heart: 'M12,20.5 C5,15 3,12 3,8.8 A4.3,4.3 0 0 1 12,7 A4.3,4.3 0 0 1 21,8.8 C21,12 19,15 12,20.5 Z',
  hammer: 'M6,5 H16 V10 H12.8 V20.5 H10.2 V10 H6 Z',
  sun: 'M12,7.5 a4.5,4.5 0 1,0 0.001,0 Z M11.3,2.5 H12.7 V5.5 H11.3 Z M11.3,18.5 H12.7 V21.5 H11.3 Z M2.5,11.3 H5.5 V12.7 H2.5 Z M18.5,11.3 H21.5 V12.7 H18.5 Z',
  coin: 'M12,4 a8,8 0 1,0 0.001,0 Z M12,7.2 a4.8,4.8 0 1,1 -0.001,0 Z M11.2,8.5 H12.8 V15.5 H11.2 Z',
  quill: 'M19,3 C12,4 8,9 7,16 L5,21 L7.2,20 C9,14 13,9.5 19,7.5 C17.5,7.3 16.6,6.6 16,5.6 C17.4,5.4 18.4,4.6 19,3 Z',
  crown: 'M4,17.5 V8 L8,12 L12,6 L16,12 L20,8 V17.5 Z M4,19 H20 V20.6 H4 Z',
  dagger: 'M12,3 L14,11 H16 V12.8 H13 V19.5 H11 V12.8 H8 V11 H10 Z',
  star,
  people: 'M8,4 a3,3 0 1 0 0.001,0 Z M2.5,20 C2.5,14.5 4.5,11.5 8,11.5 C11.5,11.5 13.5,14.5 13.5,20 Z M16.5,6 a2.5,2.5 0 1 0 0.001,0 Z M14.4,12.5 C15,12.2 15.7,12 16.5,12 C19.5,12 21.5,14.8 21.5,20 H15 C15,17 14.9,14.5 14.4,12.5 Z',
  flag: 'M5,2.5 H6.8 V21.5 H5 Z M8,4 H20 L16.5,8.5 L20,13 H8 Z',
  talk: 'M3,4 H21 V16 H12 L7,21 V16 H3 Z',
  anvil: 'M3,7 H17 C17,9 19,10 21,10 V12 H15 C14,13.5 13.5,14.5 13.5,16 H17 V19.5 H6 V16 H9.5 C9.5,13 8,11.5 3,11 Z',
  tree: 'M12,2.5 L18,11 H15 L19.5,17.5 H13.2 V21.5 H10.8 V17.5 H4.5 L9,11 H6 Z',
  pick: 'M3,9 C8,3 16,3 21,9 L19.5,10.2 C16,6.5 13.5,6 12.8,6 V21 H11.2 V6 C10.5,6 8,6.5 4.5,10.2 Z',
  stone: 'M3,19 L6,10 L12,6 L18,9 L21,19 Z',
  horse: 'M7,21 V14 L4,11 L6,5.5 L9,3 L10,6 C14,6 18,9 19,14 V21 H14 V16 C12,16 11,15 10.5,14 V21 Z',
  crate: 'M3,7 L12,3 L21,7 L12,11 Z M3,8.6 L11.2,12.2 V21 L3,17.4 Z M21,8.6 L12.8,12.2 V21 L21,17.4 Z',
  scroll: 'M6,3 H19 V17 C19,19.5 17.5,21 15,21 H5 C3.5,21 3,19.5 3,18 H14 V19 C14,19.5 14.5,19.5 15,19.5 C16,19.5 17,19 17,17 V5 H8 V16 H6 Z',
  key: 'M8,7 a5,5 0 1 0 4.6,7 H15 V16.5 H17.5 V14 H19 V16.5 H21.5 V11.5 H12.6 A5,5 0 0 0 8,7 Z M7.5,10.5 a1.7,1.7 0 1 0 0.001,0 Z',
  stop: 'M6,5 H10 V19 H6 Z M14,5 H18 V19 H14 Z',
  plus: 'M10.5,4 H13.5 V10.5 H20 V13.5 H13.5 V20 H10.5 V13.5 H4 V10.5 H10.5 Z',
  check: 'M4,12.5 L6.5,10 L10,13.5 L17.5,6 L20,8.5 L10,18.5 Z',
  cross: 'M5,7 L7,5 L12,10 L17,5 L19,7 L14,12 L19,17 L17,19 L12,14 L7,19 L5,17 L10,12 Z',
  staff: 'M11.2,8.5 H12.8 V21 H11.2 Z M12,2.5 L13.4,5.4 L16.5,5.8 L14.2,7.9 L14.8,11 L12,9.5 L9.2,11 L9.8,7.9 L7.5,5.8 L10.6,5.4 Z',
  bow: 'M8,3 C17,6 17,18 8,21 L8,19.2 C14.5,16.5 14.5,7.5 8,4.8 Z M7.4,3.4 H8.6 V20.6 H7.4 Z M9,11.4 H19 L17,9.6 M19,11.4 V12.6 H9 Z',
};
export const ICON_OF: Record<string, string> = {
  B1: 'shield', B2: 'quill', B3: 'march', B4: 'people', B5: 'crate', B6: 'flag', B8: 'march', B9: 'eye', B10: 'sword', B11: 'star', B12: 'scroll', B13: 'coin', B14: 'key', B15: 'skull', B16: 'coin', B17: 'quill', B18: 'people', B19: 'flag', B20: 'flag',
  E1: 'tower', E2: 'plus', E3: 'plus', E4: 'coin', E5: 'stop',
  C1: 'book', C2: 'people', C3: 'sword', C4: 'hammer', C5: 'sun', C6: 'star', C7: 'scroll', C8: 'talk', C9: 'talk', C10: 'talk', C11: 'eye', C12: 'pick', C13: 'flame', C14: 'coin', C15: 'dagger', C16: 'key', C17: 'crown', C18: 'heart', C19: 'tree', C20: 'book', C21: 'eye', C22: 'scroll', C23: 'sword',
  K1: 'coin', K2: 'coin', K3: 'crate', M0: 'stop', M1: 'tower', M2: 'flame', M3: 'sword', M4: 'skull', M5: 'shield', M6: 'eye', M7: 'tent', M8: 'wheat', M9: 'ring', M11: 'road', M12: 'coin', V1: 'march', P1: 'people', P2: 'anvil', P3: 'wheat',
};

/** A sign in a roundel of glass. */
export function Icon(p: { name: string; size?: number; tone?: string; flat?: boolean }) {
  const s = p.size ?? 30, d = ICONS[p.name] || ICONS.star;
  if (p.flat) return <svg class="ico flat" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="currentColor" fill-rule="evenodd" /></svg>;
  return (
    <svg class={`ico ${p.tone || ''}`} width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11.2" class="ico-lead" /><circle cx="12" cy="12" r="9.8" class="ico-glass" />
      <g transform="translate(12 12) scale(0.66) translate(-12 -12)"><path d={d} class="ico-sign" fill-rule="evenodd" /></g>
    </svg>
  );
}

// ---------- what an order needs before it can be given where its sponsor stands ----------
const kindOf = (g: Game, who: number): 'char' | 'field' | 'loc' | 'pos' => g.chars[who] ? 'char' : g.forces[who] ? (g.forces[who].type === 'field' ? 'field' : 'loc') : 'pos';
const fits = (s: Spec, k: string) => s.sponsor === k || (s.sponsor === 'force' && (k === 'field' || k === 'loc'));
const HERE: Record<string, (g: Game, P: Position, who: number) => string> = {
  B2: (g, P, w) => { const f = sponsorForce(g, w), L = f && locAt(g, f.x, f.y); return L && L.pos === P.id ? (L.loc!.steward === w && g.chars[w]?.force === L.id ? 'Already the steward here' : '') : 'Needs a holding of yours here'; },
  C2: (g, P, w) => { const f = sponsorForce(g, w), L = f && locAt(g, f.x, f.y); return L && L.pos === P.id ? '' : 'Needs a holding of yours here'; },
  C4: (g, P, w) => HERE.C2(g, P, w),
  C5: (g, P, w) => { const c = g.chars[w], f = sponsorForce(g, w), L = f && locAt(g, f.x, f.y); return stat(c, 'faith') <= 0 ? 'Needs Faith' : L && L.loc!.guilds.some(x => x.kind === 'shrine') && !hostile(g, P.id, L.pos) ? '' : 'No shrine here'; },
  C18: (g, _P, w) => g.chars[w].wounds > 0 ? '' : 'Not wounded',
  C19: (g, _P, w) => stat(g.chars[w], 'wood') >= 3 ? '' : 'Needs Woodcraft 3',
  C20: (g, _P, w) => { const f = sponsorForce(g, w); return stat(g.chars[w], 'lore') <= 0 ? 'Needs Lore' : f && locAt(g, f.x, f.y) ? '' : 'Needs a settlement here'; },
  C21: (g, _P, w) => stat(g.chars[w], 'wood') + stat(g.chars[w], 'engineer') > 0 ? '' : 'Needs Woodcraft or Engineering',
  C22: (g, P, w) => { const f = sponsorForce(g, w), L = f && locAt(g, f.x, f.y); return !f || soldiers(f) > 0 ? 'Only a party without soldiers' : L && !hostile(g, P.id, L.pos) && L.pos !== P.id ? '' : 'Needs a free or friendly settlement here'; },
  E1: (g, _P, w) => { const L = g.forces[w]; return L.loc!.walls >= 5 ? 'The walls stand as high as walls can' : L.loc!.works.some(x => x.kind === 'walls') ? 'Already in hand' : (L.stock.stone || 0) < 60 * (L.loc!.walls + 1) ? `Needs ${60 * (L.loc!.walls + 1)} stone in store` : ''; },
  E4: (g, P, w) => { const L = g.forces[w]; return L.loc!.market ? 'A marketplace stands here' : L.loc!.works.some(x => x.kind === 'market') ? 'Already in hand' : P.crowns < 350 ? 'Needs 350 crowns' : (L.stock.timber || 0) < 40 ? 'Needs 40 timber in store' : ''; },
  K3: (g, P, w) => { const f = g.forces[w], L = f && locAt(g, f.x, f.y); return !Object.keys(f.wares).length ? 'No wares to sell' : L && L.loc!.market && !hostile(g, P.id, L.pos) ? '' : 'No market here'; },
  M5: (g, _P, w) => soldiers(g.forces[w]) ? '' : 'Needs soldiers',
  M7: (g, _P, w) => soldiers(g.forces[w]) ? '' : 'Needs soldiers',
  M8: (g, _P, w) => soldiers(g.forces[w]) ? '' : 'Needs soldiers',
  M11: (g, _P, w) => soldiers(g.forces[w]) >= 50 ? '' : 'Needs fifty soldiers',
  M12: (g, P, w) => { const f = g.forces[w], L = locAt(g, f.x, f.y); return L && L.pos !== P.id && !hostile(g, P.id, L.pos) ? '' : 'Needs a settlement that will have you'; },
  B8: (g, _P, w) => g.forces[w].type === 'field' ? '' : 'Holdings never retreat',
};
/** Why an order cannot be given now, or nothing when it can. */
export function blocked(ui: UI, s: Spec, who: number): string {
  const { g, P } = ui, c = g.chars[who];
  if (s.only && P.arch !== s.only) return 'Only a band without a hall';
  if (c && c.state !== 'ok') return 'Cannot act';
  if (s.acts && c && plannedActs(P, c, ui.editing) + s.acts > actsOf(c)) return 'No actions left this month';
  const h = HERE[s.code]?.(g, P, who); if (h) return h;
  const o: Order = settle(g, { uid: 0, code: s.code, who, p: {} });
  for (const q of s.params) { if (q.type !== 'choice' || q.key === 'when' || (q.show && !q.show(o))) continue; if (!q.opts!(g, o).length) return 'Nothing here to use it on'; }
  return '';
}
/** What an order does, in a breath: the line under its name on a card. The full account is in the order's own help. */
const BRIEF: Record<string, string> = {
  B1: 'Lead a company in battle, or command the whole force.', B2: 'Keep the holding here: more is made, and unrest stays down.', B3: 'Move into another force of yours in this province.',
  B4: 'Move soldiers to another force in this province.', B5: 'Move food, arms, or goods to another force here.', B6: 'Raise a new banner here, with this character in command.',
  B10: 'Wear an item from the baggage, or put one back.', B11: 'Choose the spell or prayer cast when a battle opens.', B12: 'War or peace: your vote in the faction’s council.',
  B13: 'Raises that house’s regard for yours.', B14: 'Frees a captive you hold.', B15: 'Their house will not forgive it.', B16: 'Buys one of your own back from captivity.',
  B17: 'Gives the force a new name.', B18: 'Disbands the soldiers in one slot.', B19: 'Pay the fee and compete for the purse.', B20: 'Put up a purse and have the heralds call a contest.',
  E1: 'Each level adds three tenths to the garrison’s defence.', E2: 'A guild teaches skills, and some open new kinds of soldiers.', E3: 'A larger guild teaches faster and higher.',
  E4: 'Buys and sells goods, and pays well for wares from afar.', E5: 'Drops a work from the builders’ queue.',
  C1: 'Raise an attribute or skill, faster where a guild teaches it.', C2: 'Raise soldiers from the people here, a crown a head.', C3: 'Train one company of soldiers up a level.',
  C4: 'Spend crowns to raise prosperity and ease unrest.', C5: 'Gain favour, which prayers are paid in.', C6: 'Cast a ritual spell or prayer the character knows.',
  C7: 'Learn a spell or prayer from a guild here.', C8: 'Take a masterless character into your service.', C9: 'Win a free holding without a fight, attempt by attempt.',
  C10: 'Raise another house’s regard for yours.', C11: 'A full account of a force or holding here.', C12: 'Open a breach in a holding’s walls.', C13: 'Spread grievance in a holding until it revolts.',
  C14: 'Lift crowns from a holding’s treasury.', C15: 'An attempt on a life. Failure is often fatal.', C16: 'Break one of your own out of captivity.', C17: 'Have the heralds enter a deed once its terms are met.',
  C18: 'Wounds fall by 25, or by 50 with a healing draught.', C19: 'Make healing draughts for the force.', C20: 'Listen for tales of lairs and ruins.', C21: 'Map this province and its neighbours exactly.',
  C22: 'The elders name a lair and promise crowns for it.', C23: 'A duel for renown. Nobody dies of it.',
  K1: 'Buy goods at the market here.', K2: 'Sell goods from the store at the market here.', K3: 'Sell craftsmen’s wares. Far from home they fetch more.',
  M0: 'Rest in place. Morale recovers.', M1: 'Storm a holding and take it for your house.', M2: 'Storm a holding and carry off its stores.', M3: 'Attack a force in this province and drive it off.',
  M4: 'Go in after what lives there. The hoard is the prize.', M5: 'Guard this province against whoever marches in.', M6: 'Map everything within two provinces.',
  M7: 'Drill every company. Soldiers in camp eat more.', M8: 'Live off the land for a month.', M9: 'Wear a holding down, month by month.', M11: 'Lay a road through this province.', M12: 'Hire out to the settlement here for the month.',
};
/** An order with nothing to decide: one click gives it. */
const plain = (s: Spec) => s.params.every(q => q.key === 'when');

export interface Group { title: string; codes: string[] }
export const CHAR_GROUPS: Group[] = [
  { title: 'Grow', codes: ['C1', 'C18', 'C7', 'C19', 'C17'] },
  { title: 'Rule', codes: ['B2', 'C4', 'C2', 'C3', 'B6'] },
  { title: 'Faith and magic', codes: ['C5', 'C6', 'B11'] },
  { title: 'Among others', codes: ['C8', 'C9', 'C10', 'C23', 'C22', 'C20', 'C21'] },
  { title: 'In the shadows', codes: ['C11', 'C12', 'C13', 'C14', 'C15', 'C16'] },
  { title: 'Place and gear', codes: ['B1', 'B3', 'B10'] },
];
export const FIELD_GROUPS: Group[] = [
  { title: 'Against what stands here', codes: ['M1', 'M2', 'M9', 'M3', 'M4'] },
  { title: 'In the field', codes: ['M5', 'M6', 'M7', 'M8', 'M11', 'M12', 'M0'] },
  { title: 'Soldiers and baggage', codes: ['B4', 'B5', 'B18', 'K1', 'K2', 'K3', 'B17'] },
];
export const LOC_GROUPS: Group[] = [
  { title: 'Garrison and stores', codes: ['B4', 'B5', 'B18', 'M7', 'M3', 'M0'] },
  { title: 'Works', codes: ['E1', 'E2', 'E3', 'E4', 'E5'] },
  { title: 'Market', codes: ['K1', 'K2', 'K3'] },
];
export const HOUSE_GROUPS: Group[] = [
  { title: 'The council and the other houses', codes: ['B12', 'B13'] },
  { title: 'Captives', codes: ['B14', 'B15', 'B16'] },
  { title: 'Contests', codes: ['B19', 'B20'] },
];

/** Whether the cards spell out what each order does: off until the player asks, and remembered. */
const explaining = () => { try { return localStorage.getItem('lewilyn-explain') === '1'; } catch { return false; } };

/** The orders a sponsor can give, as cards. What cannot be done here is folded away with its reason. */
export function Actions(p: { who: number; groups?: Group[]; only?: string[]; title?: string }) {
  const ui = useUI(), { g, P } = ui, kind = kindOf(g, p.who);
  const [more, setMore] = useState(false), [explain, setExplain] = useState(explaining);
  const groups = p.groups || (kind === 'char' ? CHAR_GROUPS : kind === 'field' ? FIELD_GROUPS : kind === 'loc' ? LOC_GROUPS : HOUSE_GROUPS);
  const off: [Spec, string][] = [];
  const pickUp = (s: Spec) => {
    if (ui.locked) return;
    if (plain(s)) { ui.give(s.code, p.who, settle(g, { uid: 0, code: s.code, who: p.who, p: {} }).p); return; }
    ui.setEditing(null); ui.setPick(null); ui.setDraft(settle(g, { uid: 0, code: s.code, who: p.who, p: {} }));
  };
  const body = groups.map(gr => {
    const specs = gr.codes.map(c => SPECS[c]).filter(s => s && fits(s, kind) && (!p.only || p.only.includes(s.code)));
    const on = specs.filter(s => { const why = blocked(ui, s, p.who); if (why) off.push([s, why]); return !why; });
    if (!on.length) return null;
    return (
      <div class="acts-group" key={gr.title}>
        <h4>{gr.title}</h4>
        <div class="acts">{on.map(s => <ActCard key={s.code} s={s} who={p.who} onPick={() => pickUp(s)} />)}</div>
      </div>
    );
  });
  return (
    <div class={`actions-of ${explain ? 'explain' : ''}`}>
      {p.title && <h3>{p.title}</h3>}
      {body}
      {!body.some(Boolean) && <p class="muted">Nothing can be ordered here this month.</p>}
      {body.some(Boolean) && <p class="acts-key"><span class="candles small"><i /></span> takes one of the month’s actions <button type="button" class="linkish" onClick={() => { const v = !explain; setExplain(v); try { localStorage.setItem('lewilyn-explain', v ? '1' : ''); } catch { /* no storage here */ } }}>{explain ? 'Hide what each order does' : 'Say what each order does'}</button></p>}
      {off.length > 0 && (
        <div class="acts-off">
          <button type="button" class="linkish" onClick={() => setMore(!more)}>{more ? 'Hide' : 'Show'} what cannot be done here ({off.length})</button>
          {more && <ul>{off.map(([s, why]) => <li key={s.code}><b>{s.name}</b> <span class="muted">{why}</span></li>)}</ul>}
        </div>
      )}
    </div>
  );
}
function ActCard(p: { s: Spec; who: number; onPick: () => void }) {
  const ui = useUI(), { P } = ui, s = p.s;
  const n = P.orders.filter(o => o.who === p.who && o.code === s.code).length, open = ui.draft?.code === s.code && ui.draft.who === p.who;
  // the council's first choice for whoever gives this order, when it is this order
  const pick = !n && ui.ms.some(m => m.unit === p.who && advised(m.options[0]) && m.options[0].orders.some(o => o.code === s.code && o.who === p.who));
  const cost = s.acts ? 'Takes one action' : s.phase === 'mil' ? 'This month’s deed of arms' : 'Free';
  // the card says what it is and shows what it costs; what it does is a hover away, or one switch for all of them
  return (
    <button type="button" class={`act ${n ? 'given' : ''} ${open ? 'open' : ''} ${pick ? 'pick' : ''}`} disabled={ui.locked} onClick={p.onPick} title={`${BRIEF[s.code] || s.help} ${cost}.${pick ? ' The council’s choice.' : ''}`}>
      <Icon name={ICON_OF[s.code] || 'star'} size={28} tone={s.phase === 'mil' ? 'ruby' : s.phase === 'act' ? 'cobalt' : s.phase === 'prod' ? 'emerald' : ''} />
      <span class="act-text"><span class="act-name">{s.name}</span>{BRIEF[s.code] && <span class="act-why">{BRIEF[s.code]}</span>}</span>
      {n ? <span class="act-mark done" aria-label={`Ordered${n > 1 ? ` ${n} times` : ''}`}>{n > 1 ? `×${n}` : '✓'}</span>
        : s.acts ? <span class="act-mark candles small" aria-label={cost}><i /></span>
        : s.phase === 'mil' ? <span class="act-mark deed" aria-label={cost} /> : null}
    </button>
  );
}

// ---------- the order in hand: its particulars as things to pick ----------
function Choice(p: { q: Param; o: Order; set: (k: string, v: any) => void }) {
  const ui = useUI(), { q, o } = p, opts = q.opts!(ui.g, o), v = o.p[q.key];
  if (!opts.length) return <div class="pickrow"><span class="lbl">{q.label}</span><span class="muted">Nothing here to choose from.</span></div>;
  const when = q.key === 'when';
  return (
    <div class="pickrow">
      <span class="lbl">{q.label}</span>
      <div class={`opts ${opts.length > 6 ? 'many' : ''}`}>
        {opts.map(x => {
          const [head, ...rest] = when ? [x.v === 'pre' ? 'Before the march' : 'After the march'] : x.l.split(': ');
          return <button type="button" key={String(x.v)} class={`opt ${String(x.v) === String(v) ? 'on' : ''}`} onClick={() => p.set(q.key, x.v)}><b>{head}</b>{rest.length > 0 && <span>{rest.join(': ')}</span>}</button>;
        })}
      </div>
    </div>
  );
}
export function Stepper(p: { value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void; unit?: string }) {
  const min = p.min ?? 0, max = p.max ?? 99999, big = p.step ?? 10, set = (v: number) => p.onChange(Math.max(min, Math.min(max, Math.round(v))));
  return (
    <span class="stepper">
      <button type="button" onClick={() => set(p.value - big)} disabled={p.value <= min} aria-label={`Less by ${big}`}><span>−{big}</span></button>
      <button type="button" onClick={() => set(p.value - 1)} disabled={p.value <= min} aria-label="Less by one"><span>−</span></button>
      <input type="text" inputMode="numeric" value={String(p.value)} aria-label="Number" onInput={e => set(+(e.target as HTMLInputElement).value.replace(/\D/g, '') || 0)} />
      <button type="button" onClick={() => set(p.value + 1)} disabled={p.value >= max} aria-label="More by one"><span>+</span></button>
      <button type="button" onClick={() => set(p.value + big)} disabled={p.value >= max} aria-label={`More by ${big}`}><span>+{big}</span></button>
      {p.unit && <i>{p.unit}</i>}
    </span>
  );
}

/** The order being put together, wherever it was picked up. */
export function InHand(p: { float?: boolean; children?: ComponentChildren }) {
  const ui = useUI(), { g, P, draft } = ui;
  const spec = draft ? SPECS[draft.code] : undefined;
  if (!draft || !spec) return null;
  const who = draft.who, c = g.chars[who], f = sponsorForce(g, who);
  const set = (key: string, v: any) => ui.setDraft(settle(g, { ...draft, p: { ...draft.p, [key]: v } }));
  const shown = spec.params.filter(q => !q.show || q.show(draft));
  const missing = shown.find(q => q.type !== 'num' && q.type !== 'text' && (draft.p[q.key] === undefined || draft.p[q.key] === ''));
  const odds = spec.odds ? spec.odds(g, draft) : null;
  const warn: string[] = [];
  if (c && spec.acts && plannedActs(P, c, ui.editing) + spec.acts > actsOf(c)) warn.push(`${c.name} has no actions left this month.`);
  if (spec.phase === 'mil') { const m = milOf(P, who); if (m && m.uid !== ui.editing) warn.push(`This takes the place of “${SPECS[m.code].name}”: a force carries out one deed of arms a month.`); }
  const done = () => { ui.setEditing(null); ui.setPick(null); ui.setDraft(null); };
  const give = () => {
    if (ui.editing) ui.act(g => { const list = g.pos[g.player].orders, at = list.findIndex(o => o.uid === ui.editing); if (at >= 0) list[at] = { ...draft }; });
    else ui.give(draft.code, who, draft.p);
    done();
  };
  return (
    <div class={`inhand ${p.float ? 'float' : ''}`}>
      <div class="inhand-head"><Icon name={ICON_OF[spec.code] || 'star'} size={34} /><div><b>{spec.name}</b><span class="muted">{c ? c.name : f ? f.name : P.name}</span></div><button type="button" class="x" aria-label="Put the order down" onClick={done}><Icon name="cross" flat size={14} /></button></div>
      <p class="help">{spec.help}</p>
      {shown.map(q => q.type === 'choice' ? <Choice key={q.key} q={q} o={draft} set={set} />
        : q.type === 'num' ? <div class="pickrow" key={q.key}><span class="lbl">{q.label}</span><div><Stepper value={+draft.p[q.key] || 0} min={q.min} max={q.max} onChange={v => set(q.key, v)} />{q.hint && <span class="muted small hint">{q.hint}</span>}</div></div>
        : <Field key={q.key} q={q} o={draft} f={f} set={set} />)}
      {p.children}
      {odds !== null && odds !== undefined && <p class="odds">The clerks judge the chance: <b>{oddsWord(odds)}</b>.</p>}
      {warn.map(w => <p class="warn" key={w}>{w}</p>)}
      <div class="actions"><Btn kind="seal" onClick={give} disabled={!!missing || ui.locked} title={missing ? `Still needed: ${missing.label}` : ''}>{ui.editing ? 'Save the change' : 'Give the order'}</Btn><Btn kind="quiet" onClick={done}>Never mind</Btn></div>
    </div>
  );
}

/** What a character, force, or holding has been told to do this month, each with a way to take it back. */
export function Given(p: { who: number; also?: number[]; empty?: ComponentChildren }) {
  const ui = useUI(), { g, P } = ui;
  const list = [p.who, ...(p.also || [])].flatMap(w => ordersOf(P, w));
  if (!list.length) return p.empty ? <div class="given none">{p.empty}</div> : null;
  return (
    <div class="given">
      {list.map(o => (
        <div class="given-row" key={o.uid}>
          <Icon name={ICON_OF[o.code] || 'star'} size={22} />
          <span class="given-text"><b>{SPECS[o.code]?.name}</b>{tell(g, o) ? <span class="muted"> · {tell(g, o)}</span> : null}{p.also?.includes(o.who) && g.chars[o.who] ? <span class="muted"> · {g.chars[o.who].name}</span> : null}</span>
          {!ui.locked && <button type="button" class="x" title="Take this order back" aria-label="Take this order back" onClick={() => ui.strike(o.uid)}><Icon name="cross" flat size={12} /></button>}
        </div>
      ))}
    </div>
  );
}
void SPEC_LIST; void charsIn; void forcesAt;
