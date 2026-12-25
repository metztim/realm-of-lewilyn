import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FACTIONS, ORIGINS, STATNAME, personName, type Lead, type Race } from '../engine';
import { roleOf } from '../net/roles';
import { Charge, Shield } from './art';
import { Btn } from './ctx';
import { Icon } from './Act';
import { STAT_SIGN } from './Court';
import { LOAD } from './Guide';
import { Room, StrangerFace, StrangerLikeness, isHers, looksOf, roomUrl } from './paint';

// How somebody comes into the realm. First which door they walk through, for a house is played in a hall, in a tent, by a
// fire or on the road; then who they are: a people, a face, a name, and what is said of them wherever they go. The room
// they will play in is there from the first moment, and so is the die.

interface Door { arch: string; name: string; line: string; /** Who stands in it, and in whose cloth. */ who: [Race, string][]; faction: number; /** What the seal says when they are ready. */ call: string; /** The callings that suit them, first to last. */ suits: string[] }
export const DOORS: Door[] = [
  { arch: 'captain', name: 'Captain', line: 'A small keep, three hundred trained soldiers, and a squire who believes in you.', who: [['marchfolk', 'sword-m0']], faction: 2, call: 'Take command', suits: ['sword', 'crown', 'bow', 'hammer'] },
  { arch: 'warden', name: 'Warden', line: 'A walled town, three thousand people, and a council that has never agreed on anything.', who: [['marchfolk', 'crown-f0']], faction: 1, call: 'Take your seat', suits: ['crown', 'coin', 'quill', 'sun', 'staff'] },
  { arch: 'company', name: 'Company', line: 'Seven gifted people, one hamlet, and a fire everyone has an opinion around.', who: [['sylren', 'bow-f0'], ['durn', 'hammer-m0'], ['tidekin', 'staff-m0']], faction: 3, call: 'Light the fire', suits: ['sword', 'dagger', 'staff', 'bow', 'sun'] },
  { arch: 'hero', name: 'Hero', line: 'A sword, a horse, three friends, and the whole world.', who: [['marchfolk', 'sword-f1']], faction: 4, call: 'Ride out', suits: ['sword', 'bow', 'dagger', 'staff', 'sun'] },
];
export const doorOf = (arch: string) => DOORS.find(d => d.arch === arch) || DOORS[0];

/** The four doors into the realm, each with the room behind it and whoever plays there. */
export function Doors(p: { hero: boolean; onPick: (arch: string) => void; onBack: () => void }) {
  return (
    <div class="begin doors">
      <button type="button" class="begin-back" onClick={p.onBack}><i class="chev" />Back</button>
      <h2>Who are you?</h2>
      <div class="doorrow">{DOORS.map(d => { const shut = d.arch === 'hero' && !p.hero; return (
        <button type="button" key={d.arch} class={`doorway ${d.who.length > 1 ? 'many' : ''}`} disabled={shut} title={shut ? 'Heroes ride only in a living world' : `${d.name}: ${LOAD[d.arch].sitting.toLowerCase()} each month`} onClick={() => p.onPick(d.arch)}>
          <span class="dw-room" style={`background-image:url(${roomUrl(roleOf(d.arch).room)})`} />
          <span class="dw-who">{d.who.map(([race, look]) => <StrangerLikeness key={look} name="" race={race} trade={d.name} look={look} faction={d.faction} />)}</span>
          {LOAD[d.arch].first && <em>Easiest to learn</em>}
          <span class="dw-says"><b>{d.name}</b><span>{d.line}</span><i class="candles" aria-hidden="true">{[1, 2, 3, 4].map(i => <i key={i} class={i <= LOAD[d.arch].time ? 'lit' : ''} />)}</i></span>
        </button>); })}
      </div>
    </div>
  );
}

const HOUSE_NAMES = ['Aldermere', 'Brackwater', 'Tolland', 'Hesketh', 'Marlowe', 'Pendry', 'Ravenhal', 'Strand', 'Thornbury', 'Wexcombe', 'Averill', 'Carrow', 'Dunmarch', 'Fenwick', 'Greaves', 'Holloway', 'Lorimer', 'Merriden', 'Oakhurst', 'Penhallow', 'Rookley', 'Stavely', 'Winterbourne', 'Yarrow'];
const PEOPLES: Record<string, string> = { marchfolk: 'Marchfolk', durn: 'Durn', sylren: 'Sylren', tidekin: 'Tidekin' };
const any = <T,>(a: T[], not?: T): T => { const b = a.length > 1 ? a.filter(x => x !== not) : a; return b[Math.floor(Math.random() * b.length)]; };
const womanly = (look: string) => look.split('-')[1]?.[0] === 'f';
/** A name of that people which goes with the face. */
function nameFor(race: Race, look: string, not = ''): string { for (let i = 0; i < 60; i++) { const n = personName(Math.random, race); if (n !== not && n.length <= 22 && isHers(race, n) === womanly(look)) return n; } return personName(Math.random, race); }

/** One side of a six-sided die, for the six things people may say. */
const PIPS = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const Side = (p: { n: number }) => <svg class="d6" viewBox="0 0 30 30" width="30" height="30" aria-hidden="true"><rect x="1.500" y="1.500" width="27" height="27" rx="6" />{PIPS[p.n - 1].map(i => <circle key={i} cx={8 + (i % 3) * 7} cy={8 + Math.floor(i / 3) * 7} r="2.400" />)}</svg>;
const Worth = (p: { o: Record<string, number>; bad?: boolean }) => <>{Object.entries(p.o).map(([k, n]) => <span key={k} class={`worth ${p.bad ? 'bad' : ''}`} title={`${STATNAME[k]} ${n > 0 ? '+' : '−'}${Math.abs(n)}`}><Icon name={STAT_SIGN[k] || 'star'} flat size={18} /><b>{n > 0 ? '+' : '−'}{Math.abs(n)}</b></span>)}</>;

export interface Made { arch: string; faction: number; house: string; lead: Lead; player: string; word: string }
/** Making somebody up. A throw of the dice makes all of them at once, and every part can then be changed by hand. */
export function Maker(p: { arch: string; full?: number[]; /** Other people sit at this table: they want a name to call the player by. */ shared?: boolean; locked?: boolean; player?: string; how?: string; onHow?: () => void; busy?: boolean; err?: string; onBack: () => void; onBegin: (m: Made) => void }) {
  const door = doorOf(p.arch), role = roleOf(p.arch), open = [1, 2, 3, 4].filter(f => !p.full?.includes(f));
  const [faction, setFaction] = useState(() => any(open.length ? open : [1])), race = FACTIONS[faction].race;
  const looks = useMemo(() => looksOf(race, door.suits), [race, p.arch]);
  const [look, setLook] = useState(() => any(looks.filter(l => l.startsWith(door.suits[0]) || l.startsWith(door.suits[1])))), [name, setName] = useState(() => nameFor(race, look)), [own, setOwn] = useState(false);
  const [house, setHouse] = useState(() => any(HOUSE_NAMES)), [origin, setOrigin] = useState(() => any(ORIGINS).id), [player, setPlayer] = useState(p.player || ''), [word, setWord] = useState('');
  const spin = useRef<ReturnType<typeof setInterval> | null>(null); useEffect(() => () => { if (spin.current) clearInterval(spin.current); }, []);
  const rename = (r: Race, l: string) => { if (!own) setName(nameFor(r, l, name)); };
  const turn = (d: number) => { const l = looks[(looks.indexOf(look) + d + looks.length) % looks.length]; setLook(l); if (womanly(l) !== womanly(look)) rename(race, l); };
  const people = (f: number) => { if (f === faction) return; const r = FACTIONS[f].race, ls = looksOf(r, door.suits), l = ls.includes(look) ? look : ls.find(x => x.startsWith(look.split('-')[0]) && womanly(x) === womanly(look)) || ls[0]; setFaction(f); setLook(l); rename(r, l); };
  // the die runs along the sayings and comes to rest on one of them
  const throwSaying = () => { if (spin.current) clearInterval(spin.current); let n = 0; const end = any(ORIGINS).id; spin.current = setInterval(() => { n++; setOrigin(n > 8 ? end : any(ORIGINS).id); if (n > 8) { clearInterval(spin.current!); spin.current = null; } }, 70); };
  const all = () => { const f = any(open.length ? open : [1], faction), r = FACTIONS[f].race, l = any(looksOf(r, door.suits).slice(0, 12), look); setFaction(f); setLook(l); setName(nameFor(r, l)); setOwn(false); setHouse(any(HOUSE_NAMES, house)); throwSaying(); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.('input, select, textarea, .veil')) return; if (e.key === 'ArrowRight') turn(1); else if (e.key === 'ArrowLeft') turn(-1); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });
  const ready = !!name.trim() && !!house.trim() && (!p.shared || !!player.trim()) && open.length > 0 && !p.busy;
  return (
    <div class="begin you">
      <Room kind={role.room} faction={faction} />
      <div class="you-stage">
        <div class="you-who" key={`${race}${look}`}><StrangerLikeness name={name} race={race} trade={door.name} look={look} faction={faction} /></div>
        <div class="you-turn"><button type="button" class="brassbtn" aria-label="The face before" onClick={() => turn(-1)}><i class="chev back" /></button><button type="button" class="brassbtn big" title="Throw the dice for somebody else" aria-label="Throw the dice for somebody else" onClick={all}><Icon name="die" flat size={30} /></button><button type="button" class="brassbtn" aria-label="The next face" onClick={() => turn(1)}><i class="chev" /></button></div>
      </div>
      <button type="button" class="begin-back" onClick={p.onBack}><i class="chev" />Back</button>
      <aside class="you-sheet">
        <header>
          <Shield name={house.trim() || 'Lewilyn'} faction={faction} size={92} />
          <div>
            <label class="you-name"><input type="text" value={name} maxLength={24} aria-label="Your name" spellcheck={false} onInput={e => { setName((e.target as HTMLInputElement).value); setOwn(true); }} /><button type="button" class="x" title="Another name" aria-label="Another name" onClick={() => { setName(nameFor(race, look, name)); setOwn(false); }}><Icon name="die" flat size={17} /></button></label>
            <label class="you-house"><span>of House</span><input type="text" value={house} maxLength={24} aria-label="The name of your house" spellcheck={false} onInput={e => setHouse((e.target as HTMLInputElement).value)} /><button type="button" class="x" title="Another house" aria-label="Another house" onClick={() => setHouse(any(HOUSE_NAMES, house))}><Icon name="die" flat size={17} /></button></label>
          </div>
        </header>
        <div class="peoples" role="radiogroup" aria-label="Your people">{[1, 2, 3, 4].map(f => { const r = FACTIONS[f].race, no = p.full?.includes(f); return (
          <button type="button" key={f} role="radio" aria-checked={f === faction} disabled={no} class={`tok ${f === faction ? 'on' : ''}`} title={no ? 'Three houses here already have a player' : `${FACTIONS[f].name}. ${FACTIONS[f].blurb}`} onClick={() => people(f)}>
            <span class="tok-pic"><span class="medal"><StrangerFace name={PEOPLES[r]} race={r} trade={door.name} look={looksOf(r).find(l => l === look) || looksOf(r).find(l => l.startsWith(look.split('-')[0])) || look} faction={f} size={54} /></span></span><b>{PEOPLES[r]}</b><i>{FACTIONS[f].short}</i>
          </button>); })}
        </div>
        <h4><span>They say of you</span><button type="button" class="x" title="Throw for it" aria-label="Throw for it" onClick={throwSaying}><Icon name="die" flat size={17} /></button></h4>
        <div class="sayings" role="radiogroup" aria-label="What they say of you">{ORIGINS.map((o, i) => (
          <button type="button" key={o.id} role="radio" aria-checked={o.id === origin} class={o.id === origin ? 'on' : ''} onClick={() => { if (spin.current) clearInterval(spin.current); setOrigin(o.id); }}><Side n={i + 1} /><span>{o.says}</span><span class="worths"><Worth o={o.gift} /><Worth o={o.flaw} bad /></span></button>))}
        </div>
        {p.shared && <div class="you-table"><label><span>The others call you</span><input type="text" value={player} maxLength={30} placeholder="Your own name" onInput={e => setPlayer((e.target as HTMLInputElement).value)} /></label>{p.locked && <label><span>The word</span><input type="text" value={word} maxLength={60} placeholder="Ask the host" onInput={e => setWord((e.target as HTMLInputElement).value)} /></label>}</div>}
        <footer>
          <button type="button" class="bigseal" disabled={!ready} onClick={() => p.onBegin({ arch: p.arch, faction, house: house.trim(), lead: { name: name.trim(), look, origin }, player: player.trim(), word: word.trim() })}><i class="wax"><Charge name={`House ${house.trim() || 'Lewilyn'}`} faction={faction} /></i><b>{door.call}</b></button>
          {p.err && <p class="warn">{p.err}</p>}
          {p.how && <p class="you-how"><span>{p.how}</span>{p.onHow && <Btn small kind="quiet" onClick={p.onHow}>Change</Btn>}</p>}
        </footer>
      </aside>
    </div>
  );
}
