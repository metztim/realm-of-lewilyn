import type { Entry, Report } from '../engine';

// The battles told in a report, read back out of the clerks' lines. Nothing here draws anything.

export interface Unit { side: 0 | 1; slot: number; n: number; what: string; lvl: string; leader: string }
interface Step { label: string; text: string; loss: [number, number]; gone: [number, number][]; ran: [number, number][]; up: [number, number][]; /** What each company threw, as side, slot and number. Reports from before the die came to the field have none. */ dice: [number, number, number][]; /** Leaders whose state changed, as side, slot and quarters of health left. */ hearts: [number, number, number][]; /** What is left in a few great beasts, as side and hundredths. */ vigour: [number, number][] }
export interface Fight { title: string; intro: string; units: Unit[]; steps: Step[]; names: [string, string]; n0: [number, number]; left: [number, number]; end: string; walls: number; atkWon: boolean; /** Who commanded each side, if the clerks name them. */ cmd: [string, string]; /** How whole the leaders came to the field; empty in older reports. */ hearts: [number, number, number][] }

const START = /^(The storming of|The assault on|The battle at) /;
/** The clerks' line without what only clerks need: the numbers of forces and of places in the line. */
const told = (t: string) => t.replace(/ \([FL]\d+\)/g, '').replace(/ \([^()]*slot \d+\)/g, '').replace(/ in slot \d+/g, '').replace(/ at \u2060?\d+,\d+/g, '').replace(/ \(\u2060?\d+,\u2060?\d+\)/g, '');
/** Every battle told in a report, with where its account begins. */
export function fightsIn(r: Report | undefined): { sec: number; at: number; fight: Fight }[] {
  const out: { sec: number; at: number; fight: Fight }[] = [];
  if (!r) return out;
  r.sections.forEach((s, si) => {
    for (let i = 0; i < s.entries.length; i++) {
      const h = s.entries[i]; if (h.k !== 'h' || !START.test(h.t)) continue;
      let j = i + 1; const body = [];
      for (; j < s.entries.length && s.entries[j].k !== 'h'; j++) { body.push(s.entries[j]); const e = s.entries[j]; if (e.k === 'tbl' && e.head[1] === 'Began with') break; }
      const line = body.find(e => e.k === 'tbl' && e.head[0] === 'Side'), tally = body.find(e => e.k === 'tbl' && e.head[1] === 'Began with');
      if (!line || line.k !== 'tbl' || !tally || tally.k !== 'tbl' || tally.rows.length < 2) continue;
      const names: [string, string] = [String(tally.rows[0][0]), String(tally.rows[1][0])];
      const units: Unit[] = line.rows.map(row => { const m = /^(\d+)\s+(.*)$/.exec(String(row[2])); return { side: row[0] === 'Attacker' ? 0 : 1, slot: parseInt(String(row[1]), 10) || 1, n: m ? +m[1] : 0, what: m ? m[2] : String(row[5] || 'no soldiers'), lvl: String(row[3] ?? ''), leader: String(row[5] || '') }; });
      const lines = body.filter(e => e.k === 'p') as Extract<Entry, { k: 'p' }>[], intro = lines[0]?.t || '';
      const steps: Step[] = []; let end = '';
      const sideOf = (name: string) => name === names[0] ? 0 : name === names[1] ? 1 : -1;
      for (const { t, dice, hearts, vigour } of lines.slice(1)) {
        const m = /^(Round \d+[^:]*|The missile exchange|Before the lines meet|Surprise!)[:]?\s*(.*)$/.exec(t);
        if (!m) { end += (end ? ' ' : '') + t; continue; }
        const st: Step = { label: m[1].replace('!', ''), text: m[2], loss: [0, 0], gone: [], ran: [], up: [], dice: dice || [], hearts: hearts || [], vigour: vigour || [] };
        const l = /^(.+?) loses (\d+), (.+?) loses (\d+)\.\s*(.*)$/.exec(m[2]);
        if (l) { st.loss = [+l[2], +l[4]]; st.text = l[5]; }
        // what a spell or a first volley from ambush has done is told in words
        for (const x of t.matchAll(/(\S[^.]*?) (?:calls a firestorm on|smites) (?:the )?(.+?) in slot (\d+), (?:killing|felling) (\d+)/g)) {
          const whom = units.filter(u => u.slot === +x[3] && u.what.toLowerCase().endsWith(x[2])), by = units.find(u => u.leader && x[1].endsWith(u.leader)); const sd = whom.length === 1 ? whom[0].side : by ? 1 - by.side : -1;
          if (sd >= 0) st.loss[sd] += +x[4];
        }
        if (/^Surprise/.test(t)) st.loss[1] += +(/a first volley fells (\d+)/.exec(t)?.[1] || 0);
        for (const x of t.matchAll(/in slot (\d+) of (.+?) (are destroyed|break and run)/g)) { const sd = sideOf(x[2]); if (sd >= 0) (x[3] === 'are destroyed' ? st.gone : st.ran).push([sd, +x[1]]); }
        // whoever fights without soldiers leaves the field alone, on their feet or not
        for (const u of units) if (u.n === 0 && u.leader) { if (t.includes(`${u.leader} withdraws, bleeding`)) st.ran.push([u.side, u.slot]); else if (t.includes(`${u.leader} falls and does not rise`)) st.gone.push([u.side, u.slot]); }
        for (const x of t.matchAll(/The reserve \([^)]*?slot (\d+)\) of (.+?) moves up/g)) { const sd = sideOf(x[2]); if (sd >= 0) st.up.push([sd, +x[1]]); }
        steps.push({ ...st, text: told(st.text) });
      }
      const walls = +(/walls of level (\d+)/.exec(intro)?.[1] || 0);
      const [fore, aft = ''] = intro.split(' attacks '), named = (t: string) => /, commanded by ([^,.]+?)(?:,| in the |$)/.exec(t)?.[1] || '';
      out.push({ sec: si, at: i, fight: { title: told(h.t), intro: told(intro), units, steps, names, n0: [+tally.rows[0][1] || 0, +tally.rows[1][1] || 0], left: [+tally.rows[0][3] || 0, +tally.rows[1][3] || 0], end: told(end), walls, hearts: lines[0]?.hearts || [], cmd: [named(fore), named(aft)], atkWon: new RegExp(`${names[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} holds the field|without a blow`).test(end) } });
      i = j;
    }
  });
  return out;
}
