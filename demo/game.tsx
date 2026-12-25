import './storage';
import { render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { createMcp } from '../server/mcp';
import { GameScreen } from '../src/ui/Game';
import type { TableLink } from '../src/ui/ctx';
import { applyMode } from '../src/ui/theme';
import '../src/ui/fonts/fonts.css';
import '../src/ui/style.css';
import { Room, type Kept } from './room';
import { openPractice } from './start';

// The game's half of the practice page. It stands in a frame of its own, and the chat beside it reaches it the way an
// assistant reaches a game server: by the Model Context Protocol, here carried by messages between the two frames.

const KEEP = 'lewilyn-practice-table';
const open = (): Room => {
  try { const k = JSON.parse(localStorage.getItem(KEEP) || 'null') as Kept | null; if (k?.game?.pos) return new Room(k); } catch { /* a new one, then */ }
  return new Room({ game: openPractice({ seed: 412, arch: 'captain', house: 'Brackwater', months: 2 }) });
};
const room = open(), mcp = createMcp();
room.spoke = text => parent.postMessage({ method: 'practice/said', text }, '*');
let saving: ReturnType<typeof setTimeout> | undefined;
const save = () => { clearTimeout(saving); saving = setTimeout(() => { try { localStorage.setItem(KEEP, JSON.stringify(room.keep())); } catch { /* it lasts as long as the page is open */ } }, 800); };

function Table() {
  const [n, setN] = useState(0);
  useEffect(() => { room.changed = () => { setN(x => x + 1); save(); }; const id = setInterval(save, 15000); return () => clearInterval(id); }, []);
  const link: TableLink = useMemo(() => ({ table: room.table, strategy: room.strategy, seated: true, heard: room.heard, tell: b => room.tell(b) }), [n]);
  return <GameScreen g={room.game} table={link} onClose={() => {}} />;
}

addEventListener('message', e => {
  if (e.source !== parent || !e.data || typeof e.data !== 'object') return;
  const m = e.data as { jsonrpc?: string; method?: string; mode?: string; on?: boolean };
  if (m.method === 'practice/theme') { applyMode(m.mode === 'dark' ? 'dark' : 'light'); return; }
  if (m.method === 'practice/beside') { room.beside(!!m.on); return; }
  if (m.method === 'practice/fresh') { clearTimeout(saving); try { localStorage.clear(); } catch { /* nothing was kept */ } location.reload(); return; }
  if (m.jsonrpc !== '2.0') return;
  void Promise.resolve(mcp.answer(room.aide, m)).then(({ data }) => { if (data) parent.postMessage(data, '*'); });
});

render(<Table />, document.getElementById('app')!);
parent.postMessage({ jsonrpc: '2.0', method: 'practice/ready' }, '*');
