import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { SPECS, fmt } from '../engine';
import { useUI } from './ctx';
import { ICON_OF, Icon } from './Act';
import { ordersOf, tell } from './counsel';

// Small parts every scene is made of: numbers with a sign in place of a word, what has been ordered as signs on the
// picture, what a work costs, and the written side of a scene, which stays shut until it is asked for.

/** A number with its sign and how it moved. What it counts is said when the pointer rests on it. */
export function Fact(p: { icon: string; tone?: string; what: string; n: number | string; d?: number | null; up?: 'good' | 'bad'; bad?: boolean }) {
  const d = p.d ?? 0, good = !d || !p.up ? '' : (d > 0) === (p.up === 'good') ? 't-good' : 't-bad';
  return <span class={`fact ${p.bad ? 'bad' : ''}`} title={`${p.what}${d ? `: ${d > 0 ? '+' : '−'}${fmt(Math.abs(d))} this month` : ''}`} aria-label={p.what}><Icon name={p.icon} size={26} tone={p.tone} /><b>{typeof p.n === 'number' ? fmt(p.n) : p.n}</b>{d !== 0 && <i class={good}>{d > 0 ? '+' : '−'}{fmt(Math.abs(d))}</i>}</span>;
}

/** What has been ordered here, as signs on the picture. A click takes an order back. */
export function Ordered(p: { who: number; also?: number[] }) {
  const ui = useUI(), { g, P } = ui, list = [p.who, ...(p.also || [])].flatMap(w => ordersOf(P, w));
  if (!list.length) return null;
  return <div class="ordered">{list.map(o => { const t = tell(g, o), who = g.chars[o.who]?.name; return <button type="button" key={o.uid} class="did" disabled={ui.locked} title={`${who ? `${who}: ` : ''}${SPECS[o.code]?.name}${t ? `, ${t}` : ''}.${ui.locked ? '' : ' Click to take it back.'}`} onClick={() => ui.strike(o.uid)}><Icon name={ICON_OF[o.code] || 'star'} size={24} tone="cobalt" /><span>{t && t.length <= 28 ? t : SPECS[o.code]?.name}</span></button>; })}</div>;
}

/** What a work takes, each thing beside what there is of it. */
export function Costs(p: { of: { icon: string; name: string; need: number; have?: number }[] }) {
  return <div class="costs">{p.of.map(x => { const short = x.have !== undefined && x.have < x.need; return <span key={x.name} class={short ? 'short' : ''} title={`${fmt(x.need)} ${x.name}${x.have !== undefined ? `, of ${fmt(x.have)} you have` : ''}`}><Icon name={x.icon} flat size={16} /><b>{fmt(x.need)}</b>{short && <i>/{fmt(x.have!)}</i>}</span>; })}</div>;
}

/** The written side of a scene. It opens by itself when a part of the picture is chosen, and in a wide window. */
export function Plaque(p: { label: string; chosen?: boolean; onShut?: () => void; children: ComponentChildren }) {
  const [up, setUp] = useState(() => window.matchMedia('(min-width: 1440px)').matches), open = up || p.chosen;
  if (!open) return <button type="button" class="plaque-tab" onClick={() => setUp(true)}><Icon name="quill" flat size={16} /><span>{p.label}</span></button>;
  return <aside class="plaque"><button type="button" class="x plaque-x" aria-label="Close" title="Close" onClick={() => { setUp(false); if (p.chosen) p.onShut?.(); }}><Icon name="cross" flat size={12} /></button>{p.children}</aside>;
}
