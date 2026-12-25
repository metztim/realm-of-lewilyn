import { SPECS, hostile, locAt, soldiers, stat, type Force, type Game, type Order, type Position, type Spec } from '../engine';
import { actsOf, plannedActs } from './counsel';

// What an order may take where its sponsor stands, and whether it can be given at all. Nothing here draws anything, so
// the game server and an assistant at the table reckon by the same rules as the desk.

export const sponsorForce = (g: Game, who: number): Force | undefined => g.forces[who] || g.forces[g.chars[who]?.force];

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

// ---------- what an order needs before it can be given where its sponsor stands ----------
/** The desk an order would be given from. `editing` is the order being rewritten, whose actions are free again. */
export interface At { g: Game; P: Position; editing: number | null }
const HERE: Record<string, (g: Game, P: Position, who: number) => string> = {
  B2: (g, P, w) => { const f = sponsorForce(g, w), L = f && locAt(g, f.x, f.y); return L && L.pos === P.id ? (L.loc!.steward === w && g.chars[w]?.force === L.id ? 'Already the steward here' : '') : 'Needs a holding of yours here'; },
  C2: (g, P, w) => { const f = sponsorForce(g, w), L = f && locAt(g, f.x, f.y); return L && L.pos === P.id ? '' : 'Needs a holding of yours here'; },
  C4: (g, P, w) => HERE.C2(g, P, w),
  C5: (g, P, w) => { const c = g.chars[w], f = sponsorForce(g, w), L = f && locAt(g, f.x, f.y); return stat(c, 'faith') <= 0 ? 'Needs Faith' : L && L.loc!.guilds.some(x => x.kind === 'shrine') && !hostile(g, P.id, L.pos) ? '' : 'No shrine here'; },
  C9: (_g, P) => P.arch === 'hero' ? 'A band keeps no walls, and the elders will not swear to one' : '',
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
export function blocked(at: At, s: Spec, who: number): string {
  const { g, P } = at, c = g.chars[who];
  if (s.only && P.arch !== s.only) return 'Only a band without a hall';
  if (c && c.state !== 'ok') return 'Cannot act';
  if (s.acts && c && plannedActs(P, c, at.editing) + s.acts > actsOf(c)) return 'No actions left this month';
  const h = HERE[s.code]?.(g, P, who); if (h) return h;
  const o: Order = settle(g, { uid: 0, code: s.code, who, p: {} });
  for (const q of s.params) { if (q.type !== 'choice' || q.key === 'when' || (q.show && !q.show(o))) continue; if (!q.opts!(g, o).length) return 'Nothing here to use it on'; }
  return '';
}
