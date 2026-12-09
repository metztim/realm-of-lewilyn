import { render } from 'preact';
import { App } from './App';
import './fonts/fonts.css';
import './style.css';
import { applyMode, savedMode } from './theme';

// Day or night, before the first paint.
applyMode(savedMode());

// Saves and seats kept under the game's first name move to its new one, once.
try {
  for (const k of Object.keys(localStorage)) {
    const n = k.startsWith('sealed-orders:') ? 'lewilyn:' + k.slice(14) : k.startsWith('sealed-') ? 'lewilyn-' + k.slice(7) : '';
    if (!n) continue;
    if (localStorage.getItem(n) === null) localStorage.setItem(n, localStorage.getItem(k)!);
    localStorage.removeItem(k);
  }
} catch { /* no storage here */ }

render(<App />, document.getElementById('app')!);
