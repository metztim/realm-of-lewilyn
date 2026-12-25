import type { Entry, Ev, Game, Position, Report, Roll } from '../engine';
import { fightsIn, type Fight } from './fights';

// A month's report, sorted into stops for the tour: the purse, each battle, each force, each holding, the people,
// what the watchers saw, what travellers told of far places, and the tidings. Every number and line here is read from the report itself, so the tour
// of an old month tells that month, not the present one.

export interface Line { t: string; tone?: 'good' | 'bad' | 'info'; /** The throw of the die that decided it. */ roll?: Roll }
export type Row = Record<string, string | number>;
interface Base { key: string; title: string; kicker: string; tone?: 'good' | 'bad' | 'info' }
export type Slide = Base & (
  | { k: 'purse'; crowns: number; income: number | null; pay: number; made: { name: string; n: number }[]; renown: number; rank: number; lines: Line[]; story: string[] }
  | { k: 'failed'; lines: Line[] }
  | { k: 'battle'; i: number; fight: Fight }
  | { k: 'force'; id: number; row: Row; prev?: Row; lines: Line[]; march: number[][] | null; at: [number, number] | null; marks: Ev[]; fights: number[] }
  | { k: 'holding'; id: number; row: Row; prev?: Row; lines: Line[]; made: { what: string; n: number }[]; eaten: number; grew: number; work: { what: string; pct: number } | null; labour: number; at: [number, number] | null }
  | { k: 'people'; folk: { id: number; row: Row; lines: Line[] }[]; lines: Line[] }
  | { k: 'watch'; rows: Row[]; marches: Ev[]; marks: Ev[] }
  | { k: 'word'; id: number }
  | { k: 'news'; cries: Line[]; standing: Row[] });

/** A report's words without the clerks' marks: no "(F12)" after a name, no unseen mark before a province. */
export const plain = (t: string) => t.replace(/ \((?:F|C)\d+\)/g, '').replace(/⁠/g, '');
const num = (v: string | number | undefined) => (typeof v === 'number' ? v : parseInt(String(v ?? '').replace(/[^\d-]/g, ''), 10) || 0);
const idIn = (v: string | number | undefined, kind: 'F' | 'C') => +(new RegExp(`\\(${kind}(\\d+)\\)`).exec(String(v ?? ''))?.[1] || 0);
export const spotOf = (v: string | number | undefined): [number, number] | null => { const m = /(\d+),(\d+)/.exec(String(v ?? '').replace(/⁠/g, '')); return m ? [+m[1], +m[2]] : null; };
const sec = (r: Report | undefined, id: string) => r?.sections.find(s => s.id === id)?.entries || [];
const paras = (es: Entry[]) => es.filter((e): e is Extract<Entry, { k: 'p' }> => e.k === 'p');
function table(es: Entry[], first: string): Row[] {
  const t = es.find(e => e.k === 'tbl' && e.head[0] === first);
  return t && t.k === 'tbl' ? t.rows.map(r => Object.fromEntries(t.head.map((h, i) => [h, r[i]]))) : [];
}
const worst = (ls: Line[]): Base['tone'] => (ls.some(l => l.tone === 'bad') ? 'bad' : ls.some(l => l.tone === 'good') ? 'good' : undefined);
const line = (e: { t: string; tone?: Line['tone'] }): Line => ({ t: plain(e.t), tone: e.tone });

const DEED = /^The heralds record that (.+) of (House .+) has earned the deed (.+?)(, and close its roll)?\.$/;
/** The heralds cry every name alone. People of one house who earned the same deed are told in one breath. */
function together(cries: Line[]): Line[] {
  const out: Line[] = [], seen = new Map<string, { at: number; names: string[]; house: string; deed: string }>();
  for (const l of cries) {
    const m = DEED.exec(l.t); if (!m) { out.push(l); continue; }
    const had = seen.get(`${m[2]}|${m[3]}`);
    if (!had) { seen.set(`${m[2]}|${m[3]}`, { at: out.length, names: [m[1]], house: m[2], deed: m[3] }); out.push(l); continue; }
    had.names.push(m[1]);
    out[had.at] = { ...l, t: `${had.names.slice(0, -1).join(', ')} and ${had.names[had.names.length - 1]} of ${had.house} earned the deed ${had.deed}.` };
  }
  return out;
}

/** How many travellers are heard out in one month. */
const SHOWN = 3;
/** The stops of the tour through one report. `prev` is the report before it, for what changed. */
export function slidesOf(g: Game, P: Position, r: Report, prev?: Report): Slide[] {
  const out: Slide[] = [], ov = sec(r, 'overview'), ovPrev = sec(prev, 'overview');
  const first = r.turn === 0 || !!r.briefing, month = r.date.split(',')[0];

  // ---- the purse, and the opening words of a first report
  const head = paras(ov).find(e => /Treasury: /.test(e.t)), m = head && /Treasury: ([\d,]+) crowns(?: \(([+\-−]?[\d,]+) this month, of which ([\d,]+) went on pay\))?\. Renown: (\d+), ranked (\d+)/.exec(head.t);
  const prodLines = paras(sec(r, 'holdings')).filter(e => /: produced /.test(e.t));
  const made = prodLines.map(e => ({ name: e.t.split(':')[0], n: num(/([\d,]+) crowns/.exec(e.t.split('. ')[0])?.[1]) })).filter(x => x.n > 0);
  const purseLines = paras(ov).filter(e => e !== head && e.tone && e.tone !== 'info').map(line);
  const story = first ? paras(ov).filter(e => e !== head).map(e => plain(e.t)) : [];
  out.push({ k: 'purse', key: 'purse', title: first ? (r.briefing ? 'The house you take up' : 'The house') : 'The purse', kicker: first ? 'Where you stand' : `What ${month} brought in`, crowns: num(m?.[1]), income: m?.[2] != null ? num(m[2].replace('−', '-')) : null, pay: num(m?.[3]), made, renown: num(m?.[4]), rank: num(m?.[5]), lines: first ? [] : purseLines, story, tone: worst(purseLines) });

  // ---- orders that were not carried out
  const failed = paras(sec(r, 'orders')).map(e => ({ t: plain(e.t).replace(/^[A-Z]+\d+ /, ''), tone: 'bad' as const }));
  if (failed.length) out.push({ k: 'failed', key: 'failed', title: 'Orders not carried out', kicker: `${failed.length} of your orders came to nothing`, lines: failed, tone: 'bad' });

  // ---- battles
  const fights = fightsIn(r);
  fights.forEach((f, i) => out.push({ k: 'battle', key: `b${i}`, i, fight: f.fight, title: f.fight.title, kicker: 'A battle', tone: 'info' }));

  // ---- forces in the field
  const evs = r.events || [], forceLines = paras(sec(r, 'forces')), holdLines = paras(sec(r, 'holdings')), charLines = paras(sec(r, 'chars'));
  const frows = table(ov, 'Force'), fprev = table(ovPrev, 'Force'), used = new Set<Entry>();
  for (const row of frows) {
    const id = idIn(row.Force, 'F'), name = plain(String(row.Force));
    const mine = forceLines.filter(e => e.ref === `F${id}` || e.t.includes(`(F${id})`)); mine.forEach(e => used.add(e));
    const march = (evs.find(e => e.k === 'march' && e.own && e.name === name) as Extract<Ev, { k: 'march' }> | undefined)?.pts || null, at = spotOf(row.At);
    const near = (e: Ev) => e.k !== 'march' && at && Math.max(Math.abs(e.x - at[0]), Math.abs(e.y - at[1])) <= 3;
    const lines = mine.map(line);
    out.push({ k: 'force', key: `f${id}`, id, row, prev: fprev.find(x => idIn(x.Force, 'F') === id), lines, march, at, marks: evs.filter(near), fights: fights.map((f, i) => (f.fight.names.includes(name) ? i : -1)).filter(i => i >= 0), title: name, kicker: march ? 'On the march' : 'In the field', tone: worst(lines) });
  }
  const strayForce = forceLines.filter(e => !used.has(e)).map(line);

  // ---- holdings
  const hrows = table(ov, 'Holding'), hprev = table(ovPrev, 'Holding');
  for (const row of hrows) {
    const name = String(row.Holding).replace(/ \(Seat\)$/, ''), f = Object.values(g.forces).find(x => x.type === 'location' && x.name === name);
    const mine = holdLines.filter(e => e.t.startsWith(`${name}: `) || e.t.includes(` ${name} `) || e.t.includes(` ${name}.`) || e.t.includes(` ${name}:`)); mine.forEach(e => used.add(e));
    const prod = mine.find(e => /: produced /.test(e.t)), pt = prod?.t || '';
    const goods = (/: produced (.*?)\. /.exec(pt)?.[1] || '').split(', ').map(x => /^([\d,]+) (.+)$/.exec(x)).filter(Boolean).map(x => ({ what: x![2], n: num(x![1]) }));
    const work = /days of labour went to (.+?) \((\d+)% done\)/.exec(pt);
    const lines = mine.filter(e => e !== prod).map(line);
    out.push({ k: 'holding', key: `h${name}`, id: f?.id ?? 0, row, prev: hprev.find(x => String(x.Holding).replace(/ \(Seat\)$/, '') === name), lines, made: goods, eaten: num(/([\d,]+) food eaten/.exec(pt)?.[1]), grew: num(/grew by ([\d,]+)/.exec(pt)?.[1]), work: work ? { what: work[1], pct: +work[2] } : null, labour: num(/([\d,]+) days of labour/.exec(pt)?.[1]), at: spotOf(row.At), title: name, kicker: String(row.Kind), tone: worst(lines) });
  }
  const strayHold = holdLines.filter(e => !used.has(e)).map(line);

  // ---- the people of the house, and what the die had to say about it
  const book = sec(r, 'chars'), thrown = new Map<Entry, Roll>(); for (const x of r.rolls || []) if (x.line !== undefined && book[x.line]) thrown.set(book[x.line], x);
  const told = (e: Extract<Entry, { k: 'p' }>): Line => ({ ...line(e), roll: thrown.get(e) });
  const crows = table(ov, 'Character'), deedLines = paras(sec(r, 'deeds')).filter(e => e.tone);
  const folk = crows.map(row => { const id = idIn(row.Character, 'C'), mine = [...charLines, ...deedLines].filter(e => e.ref === `C${id}` || e.t.includes(`(C${id})`)); mine.forEach(e => used.add(e)); return { id, row, lines: mine.map(told) }; });
  const strayChar = [...charLines, ...deedLines].filter(e => !used.has(e)).map(line);
  const peopleLines = [...strayChar, ...strayForce, ...strayHold];
  if (folk.some(x => x.lines.length) || peopleLines.length) out.push({ k: 'people', key: 'people', folk, lines: peopleLines, title: 'Your people', kicker: `What each of them did in ${month}`, tone: worst([...folk.flatMap(x => x.lines), ...peopleLines]) });

  // ---- what the watchers saw
  const seen = table(sec(r, 'sightings'), 'Force'), foreign = evs.filter(e => e.k === 'march' && !e.own) as Extract<Ev, { k: 'march' }>[];
  if (seen.length || foreign.length) out.push({ k: 'watch', key: 'watch', rows: seen, marches: foreign, marks: evs.filter(e => e.k !== 'march'), title: 'What the watchers saw', kicker: `${seen.length} foreign ${seen.length === 1 ? 'force' : 'forces'} in the field`, tone: seen.some(x => x.Standing === 'Hostile') ? 'bad' : 'info' });

  // ---- word from afar: the best of what was told this month stands on the stage, one tale at a time
  const words = (P.rumours || []).filter(x => x.heard === (r.turn || 1)).sort((a, b) => b.trust - a.trust || b.id - a.id).slice(0, SHOWN);
  for (const w of words) out.push({ k: 'word', key: `w${w.id}`, id: w.id, title: 'Word from afar', kicker: 'What a traveller told', tone: 'info' });

  // ---- tidings, contests, the reckoning
  const cries = [...paras(sec(r, 'reckoning')), ...paras(sec(r, 'tidings')).filter(e => !words.some(w => e.t.includes(w.t))), ...paras(sec(r, 'contests'))].map(line);
  if (cries.length) out.push({ k: 'news', key: 'news', cries: together(cries), standing: table(sec(r, 'council'), 'Faction'), title: 'Tidings', kicker: 'What the heralds cry', tone: cries.some(c => /^WAR\./.test(c.t)) ? 'bad' : 'info' });
  return out;
}

/** A number from a table of the report, and how it moved since the report before. */
export function moved(row: Row, prev: Row | undefined, col: string): { n: number; d: number | null } {
  const n = num(row[col]);
  return { n, d: prev && col in prev ? n - num(prev[col]) : null };
}
