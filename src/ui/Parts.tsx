import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { SPECS, fmt } from '../engine';
import { useUI } from './ctx';
import { ICON_OF, Icon } from './Act';
import { ordersOf, tell } from './counsel';

// Small parts every scene is made of: numbers with a sign in place of a word, what has been ordered as signs on the
// picture, and the written side of a scene, which stays shut until it is asked for.

/** A number with its sign and how it moved. What it counts is said when the pointer rests on it. */
export function Fact(p: { icon: string; tone?: string; what: string; n: number | string; d?: number | null; up?: 'good' | 'bad'; bad?: boolean }) {
  const d = p.d ?? 0, good = !d || !p.up ? '' : (d > 0) === (p.up === 'good') ? 't-good' : 't-bad';
  return <span class={`fact ${p.bad ? 'bad' : ''}`} title={`${p.what}${d ? `: ${d > 0 ? '+' : '−'}${fmt(Math.abs(d))} this month` : ''}`} aria-label={p.what}><Icon name={p.icon} size={26} tone={p.tone} /><b>{typeof p.n === 'number' ? fmt(p.n) : p.n}</b>{d !== 0 && <i class={good}>{d > 0 ? '+' : '−'}{fmt(Math.abs(d))}</i>}</span>;
}

/** What has been ordered here, as signs on the picture. A click takes an order back. */
export function Ordered(p: { who: number }) {
  const ui = useUI(), { g, P } = ui, list = ordersOf(P, p.who);
  if (!list.length) return null;
  return <div class="ordered">{list.map(o => { const t = tell(g, o), who = g.chars[o.who]?.name; return <button type="button" key={o.uid} class="did" disabled={ui.locked} title={`${who ? `${who}: ` : ''}${SPECS[o.code]?.name}${t ? `, ${t}` : ''}.${ui.locked ? '' : ' Click to take it back.'}`} onClick={() => ui.strike(o.uid)}><Icon name={ICON_OF[o.code] || 'star'} size={24} tone="cobalt" /><span>{t && t.length <= 28 ? t : SPECS[o.code]?.name}</span></button>; })}</div>;
}

/** The painted head of a sheet: what it is about, and a number or two. */
export function Banner(p: { art: string; title: string; children?: ComponentChildren }) {
  return <header class="banner" style={p.art ? `background-image:url(${p.art})` : ''}><h3>{p.title}</h3>{p.children && <span class="signs">{p.children}</span>}</header>;
}
/** How full something is, with its sign. */
export function Bar(p: { icon: string; what: string; value: number; max: number; text: string; tone?: string }) {
  return <div class="tube" title={`${p.what}: ${p.text}`}><Icon name={p.icon} size={28} tone={p.tone === 'gold' ? 'gold' : p.tone === 'bad' ? 'ruby' : p.tone === 'good' ? 'emerald' : ''} /><span class={`tube-in ${p.tone || ''}`}><i style={{ width: `${Math.max(0, Math.min(100, p.value / Math.max(1, p.max) * 100))}%` }} /></span><b>{p.text}</b></div>;
}

/** The written side of a scene. It opens by itself when a part of the picture is chosen, and in a wide window. */
export function Plaque(p: { label: string; chosen?: boolean; /** Where the picture says it all, the sheet stays folded on a wide screen too. */ shut?: boolean; onShut?: () => void; children: ComponentChildren }) {
  const [up, setUp] = useState(() => !p.shut && window.matchMedia('(min-width: 1440px)').matches), open = up || p.chosen;
  if (!open) return <button type="button" class="plaque-tab" title={p.label} onClick={() => setUp(true)}><Icon name="quill" flat size={16} /><span>{p.label}</span></button>;
  return <aside class="plaque"><button type="button" class="x plaque-x" aria-label="Close" title="Close" onClick={() => { setUp(false); if (p.chosen) p.onShut?.(); }}><Icon name="cross" flat size={12} /></button>{p.children}</aside>;
}
