import { useEffect, useState } from 'preact/hooks';

// Day and night. Day is the default; night is the same window lit from within. The one source of the
// mode is data-theme on the root element ("dark" for night), which the map also reads to light its
// scene, and the choice is remembered in localStorage.

export type Mode = 'light' | 'dark';
const KEY = 'lewilyn-theme';

export function savedMode(): Mode {
  try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
}
export function applyMode(m: Mode) {
  document.documentElement.dataset.theme = m;
}
export function setMode(m: Mode) {
  applyMode(m);
  try { localStorage.setItem(KEY, m); } catch { /* no storage here */ }
}

/** The Day and Night switch. */
export function ModeSwitch() {
  const [m, setM] = useState<Mode>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'));
  useEffect(() => {
    // another switch on the page, or another part of the game, may change the mode
    const o = new MutationObserver(() => setM(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => o.disconnect();
  }, []);
  const b = (v: Mode, label: string) => (
    <button type="button" class={`modebtn ${m === v ? 'on' : ''}`} aria-pressed={m === v} onClick={() => setMode(v)}><span>{label}</span></button>
  );
  return <span class="mode noprint" role="group" aria-label="Day or night">{b('light', 'Day')}{b('dark', 'Night')}</span>;
}
/** Whether it is night in the window, for a picture that has to be painted differently then. */
export function useDark(): boolean {
  const now = () => document.documentElement.dataset.theme === 'dark', [d, setD] = useState(now);
  useEffect(() => { const o = new MutationObserver(() => setD(now())); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); return () => o.disconnect(); }, []);
  return d;
}
