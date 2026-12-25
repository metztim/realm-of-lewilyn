import { useState } from 'preact/hooks';
import { dateStr, ownForces } from '../engine';
import { stopsFor, type Role } from '../net/roles';
import { WAYS, type Chapter, type Way } from '../net/table';
import { Btn, useUI } from './ctx';
import { Icon } from './Act';
import { standing } from './matters';
import { courseOf } from './advisors';
import { useRecap } from './Recap';
import { doorName, waiting } from './Afar';

// The order of the month along the beam at the foot of the table: six coins on a brass track, from the outside in, with
// what is still open at each. Each kind of house has its own names for them.

/** The stops of the way the player chose: a player short of time is shown the news, the one question, and the seal. */
export const chaptersFor = (way: Way | '', role: Role, landed: boolean) => stopsFor(role, landed).filter(c => way !== 'brief' || c.id === 'past' || c.id === 'course' || c.id === 'seal');

export function Agenda(p: { onWays: () => void }) {
  const ui = useUI(), { g, P, link } = ui, rec = useRecap(), way = link.strategy.way;
  if (g.over || (ui.net && !P.alive)) return null;
  const holds = ownForces(g, P.id).filter(f => f.type === 'location'), list = chaptersFor(way, ui.role, holds.length > 0), chapter = ui.recap ? 'past' : ui.chapter, at = list.findIndex(c => c.id === chapter), next = list[at + 1], free = way === 'free';
  // within a stop that has several places, the way on leads through them first
  const here = ui.scene.k === 'city' ? holds.findIndex(f => f.id === (ui.scene as { id: number }).id) : -1;
  const D = ui.recap && rec.latest ? waiting(ui) : null, dots = ui.recap ? rec.slides.map((s, k) => ({ key: s.key, title: s.title, tone: s.tone === 'bad' ? 'bad' : k < rec.i ? 'done' : '', on: k === rec.i, go: () => ui.tour(rec.rep, k) }))
    : ui.chapter === 'land' && holds.length > 1 ? holds.map((f, k) => ({ key: `h${f.id}`, title: f.name, tone: ui.ms.some(m => m.unit === f.id && !m.settled && m.options[0]?.score >= 5) ? 'todo' : 'done', on: k === here, go: () => ui.open({ k: 'city', id: f.id }) })) : [];
  const k = dots.findIndex(d => d.on), on = dots[k + 1];
  const forward = ui.recap && on ? { label: on.title, go: on.go } : D ? { label: doorName(D), go: () => ui.open({ k: 'door' }) } : ui.recap && !rec.latest ? { label: 'Back', go: () => { ui.tour(null); ui.setTab('report'); } } : ui.chapter === 'land' && k >= 0 && on ? { label: on.title, go: on.go } : next ? { label: next.name, go: () => ui.turnTo(next.id) } : null;
  const w = WAYS.find(x => x.id === way);
  return (
    <nav class="agenda beam noprint" aria-label="The month in order">
      <button type="button" class="ag-way" title={w ? `${w.name}. Click to play the month another way.` : 'Choose how to play this month'} onClick={p.onWays}><Icon name={w?.icon || 'road'} flat size={17} /></button>
      <ol class="ag-stops">
        {list.map((c, i) => {
          const st = ui.locked ? { open: 0, done: 0 } : c.id === 'course' ? { open: courseOf(P, ui.plan) ? 0 : 1, done: 1 } : standing(g, P, ui.ms, c.id), cur = c.id === chapter;
          return (
            <li key={c.id}>
              <button type="button" class={`ag-stop ${cur ? 'at' : ''} ${i < at ? 'past' : ''}`} aria-current={cur ? 'step' : undefined} title={c.ask} onClick={() => ui.turnTo(c.id)}>
                <span class={`ag-ico ${st.open ? 'todo' : ''}`}><Icon name={c.icon} flat size={17} />{st.open > 0 && <i class="ag-n">{st.open}</i>}</span><b>{c.name}</b>
              </button>
            </li>
          );
        })}
      </ol>
      {dots.length > 1 && <ol class="round-dots">{dots.map(d => <li key={d.key}><button type="button" class={`round-dot ${d.on ? 'at' : ''} ${d.tone}`} title={d.title} aria-label={d.title} aria-current={d.on ? 'step' : undefined} onClick={d.go} /></li>)}</ol>}
      {forward && (!free || ui.recap) ? <Btn small kind="seal" onClick={forward.go}><span class="go-to">{forward.label}</span><span class="go-on">Next</span><i class="chev" /></Btn> : !forward && !g.sealed && ui.chapter !== 'seal' ? <Btn small kind="seal" onClick={() => ui.turnTo('seal')}>Seal</Btn> : null}
    </nav>
  );
}

/** How to play this month: asked when the courier is back, and whenever the player wants to change it. */
export function Ways(p: { fresh: boolean; onPick: (w: Way) => void; onClose: () => void }) {
  const ui = useUI(), { g, link } = ui, [copied, setCopied] = useState(false), now = link.strategy.way || 'brief';
  const words = 'Let’s play the month.';
  return (
    <div class="veil noprint" onClick={p.onClose}>
      <div class="dialog ways-dialog" role="dialog" aria-label="How to play this month" onClick={e => e.stopPropagation()}>
        <h2>{p.fresh ? `${dateStr(g).split(',')[0]} begins` : 'How shall we play?'}</h2>
        <div class="waygrid">
          {WAYS.map(w => <button type="button" key={w.id} class={`waycard ${w.id === now ? 'on' : ''}`} onClick={() => p.onPick(w.id)}><Icon name={w.icon} size={44} tone={w.id === now ? 'gold' : ''} /><b>{w.name}</b><span>{w.line}</span></button>)}
        </div>
        {link.seated && (
          <p class="saythis"><Icon name="talk" flat size={16} /><span>Then say to your assistant: <b>“{words}”</b></span>
            <Btn small kind="quiet" onClick={async () => { try { await navigator.clipboard.writeText(words); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* it is short enough to type */ } }}>{copied ? 'Copied' : 'Copy'}</Btn></p>
        )}
      </div>
    </div>
  );
}
export type { Chapter };
