import { useState } from 'preact/hooks';
import type { Game } from '../engine';
import { GameScreen } from './Game';
import { Menu } from './Menu';
import { SharedGame } from './Shared';
import { seatFromAddress, type SeatRef } from './remote';
import { flush, saveSoon } from './store';

export function App() {
  const [g, setG] = useState<Game | null>(null);
  const [seat, setSeat] = useState<SeatRef | null>(seatFromAddress);
  if (seat) return <SharedGame key={seat.server + seat.id} seat={seat} onClose={() => setSeat(null)} />;
  if (g) return <GameScreen key={g.name} g={g} onClose={async () => { saveSoon(g); await flush(); setG(null); }} />;
  return <Menu onOpen={setG} onSeat={setSeat} />;
}
