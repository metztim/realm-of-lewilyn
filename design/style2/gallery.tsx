import { render } from 'preact';
import '../../src/ui/fonts/fonts.css';
import '../../src/ui/style.css';
import '../../src/ui/game.css';
import { Bust, Lancet, type Look } from '../../src/ui/glass';
import { GLASS, Shield } from '../../src/ui/art';

// Every kind of person in every faction's window: the sheet the glass was drawn against.
const KINDS = ['crown', 'sword', 'staff', 'sun', 'dagger', 'bow', 'coin', 'hammer', 'quill'];
const RACES = ['marchfolk', 'durn', 'sylren', 'tidekin', 'orrok'];
const NAMES = ['Rosawyn the Lame', 'Coranra', 'Berarra', 'Joranlin', 'Ysearlin the Red', 'Coriwyn', 'Aliiys', 'Mararic', 'Berenys Farseer', 'Gisebert', 'Perenbert Ashhand', 'Thornwyn'];
const q = new URLSearchParams(location.search), only = q.get('kind'), fac = q.get('faction');
const look = (kind: string, i: number, f: number, o: Partial<Look> = {}): Look => ({ kind, glass: GLASS[f][0], glass2: GLASS[f][1], faction: f, race: RACES[i % RACES.length], wounds: 0, name: NAMES[i % NAMES.length], ...o });
function Sheet() {
  const kinds = only ? [only] : KINDS, facs = fac ? [+fac] : [1, 2, 3, 4, 5];
  return (
    <div style={`background:#14151c;min-height:100vh;padding:20px;display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(${q.get("w") || 230}px,1fr))`}>
      {kinds.flatMap((k, i) => facs.slice(0, only ? 5 : 1 + (i % 2)).map((f0, j) => { const f = only ? f0 : facs[(i + j) % facs.length]; return (
        <div key={k + f} style={`position:relative;height:${q.get("h") || 500}px`}>
          <Lancet look={look(k, i + j * 3, f, q.get('held') ? { captive: true } : q.get('hurt') ? { wounds: 60 } : {})} label={k} acts={k === 'crown' ? 3 : 2} free={1 + (i % 2)} place={['hall', 'camp', 'cell'][(i + j) % 3] as 'hall'} arms={<Shield name={NAMES[i]} faction={f} size={30} />} />
        </div>); }))}
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-content:flex-start">{KINDS.map((k, i) => <Bust key={k} look={look(k, i, 1 + (i % 5))} size={76} />)}{KINDS.map((k, i) => <Bust key={k + 's'} look={look(k, i + 4, 1 + (i % 5))} size={34} />)}</div>
    </div>
  );
}
render(<Sheet />, document.getElementById('app')!);
