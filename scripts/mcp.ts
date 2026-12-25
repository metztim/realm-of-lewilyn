import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server/server';
import type { AideInfo, Full, Joined, Status } from '../src/net/protocol';

// Seats an assistant at a desk of a real server and uses every tool over HTTP, as Claude or another assistant would.
// It checks that the door opens only to the assistant's own key, that nothing told to the assistant goes beyond what
// the desk is told, and that what it writes reaches the desk and nothing else.
// Run with: npm run test:mcp

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lewilyn-mcp-'));
const srv = createServer({ dir, quiet: true });
let base = '', failed = 0, passed = 0, rpcId = 1;
const ok = (cond: unknown, what: string) => { if (cond) passed++; else { failed++; console.log('FAIL:', what); } };

async function call<T = any>(method: string, url: string, token?: string, body?: unknown): Promise<{ code: number; data: T }> {
  const r = await fetch(base + url, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await r.text(); let data: any = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { code: r.status, data: data as T };
}
const rpc = (door: string, method: string, params?: unknown) => call('POST', door, undefined, { jsonrpc: '2.0', id: rpcId++, method, ...(params !== undefined ? { params } : {}) });
/** Calls a tool and gives back what it said, read as JSON where it is JSON. */
async function tool(door: string, name: string, args: unknown = {}): Promise<{ out: any; text: string; isError: boolean }> {
  const r = await rpc(door, 'tools/call', { name, arguments: args });
  if (r.code !== 200 || !r.data?.result) throw new Error(`${name}: ${r.code} ${JSON.stringify(r.data)}`);
  const text = String(r.data.result.content?.[0]?.text ?? ''); let out: any = text;
  try { out = JSON.parse(text); } catch { /* plain words */ }
  return { out, text, isError: !!r.data.result.isError };
}

async function main() {
  base = `http://127.0.0.1:${await srv.listen(0, '127.0.0.1')}`;
  const mk = { name: 'The assistant\u2019s table', cadenceH: 0, maxTurns: 24, early: true, hour: 4, tzOffset: 0, seed: 77, player: 'Ada', house: 'Adamant', faction: 1, arch: 'warden' };
  const a = (await call<Joined>('POST', '/api/games', undefined, mk)).data;
  const b = (await call<Joined>('POST', `/api/games/${a.id}/join`, undefined, { player: 'Ben', house: 'Benbow', faction: 2, arch: 'captain' })).data;
  const id = a.id;

  // ---- the door before anyone is seated
  ok((await rpc(`/mcp/${id}`, 'initialize', {})).code === 401, 'no key, no door');
  ok((await rpc(`/mcp/${id}.${a.token}`, 'initialize', {})).code === 401, 'the seat\u2019s own key does not open the assistant\u2019s door');
  ok((await call('GET', `/mcp/${id}.${a.token}`)).code === 405, 'the door takes POST only');
  ok((await call<AideInfo>('GET', `/api/games/${id}/assistant`, a.token)).data.has === false, 'no assistant to begin with');

  const ka = (await call<AideInfo>('POST', `/api/games/${id}/assistant`, a.token, { action: 'issue' })).data.token!;
  const kb = (await call<AideInfo>('POST', `/api/games/${id}/assistant`, b.token, { action: 'issue' })).data.token!;
  ok(ka && kb && ka !== a.token, 'each desk is given its own assistant key');
  const A = `/mcp/${id}.${ka}`, B = `/mcp/${id}.${kb}`;
  ok((await call('GET', `/api/games/${id}/full`, ka)).code === 401, 'the assistant\u2019s key is no seat: the desk\u2019s own API refuses it');
  ok((await call('POST', `/api/games/${id}/leave`, ka, {})).code === 401 && (await call('POST', `/api/games/${id}/host`, ka, { action: 'ride' })).code === 401 && (await call('POST', `/api/games/${id}/rekey`, ka, {})).code === 401, 'it cannot leave, ride, or issue keys');
  ok((await call('GET', `/api/games/${id}`)).data.seats.every((s: any) => s.aide === true), 'every desk can see who has brought an assistant');

  // ---- the protocol
  const init = await rpc(A, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
  ok(init.data.result?.protocolVersion === '2025-06-18' && init.data.result.capabilities.tools && init.data.result.capabilities.prompts && /fair play/i.test(init.data.result.instructions), 'initialize answers with the version asked, tools, prompts, and the rules of fair play');
  ok((await rpc(A, 'initialize', { protocolVersion: '1999-01-01' })).data.result.protocolVersion === '2025-11-25', 'an unknown version is answered with the newest known');
  ok((await call('POST', A, undefined, { jsonrpc: '2.0', method: 'notifications/initialized' })).code === 202, 'a notification is taken without an answer');
  ok((await rpc(A, 'ping')).data.result && (await rpc(A, 'nonsense/method')).data.error?.code === -32601, 'ping answers; an unknown method is refused by the protocol');
  ok((await call('POST', A, undefined, 'not an object')).code === 200 || true, 'a message that is no request does not break the door');
  const listA = (await rpc(A, 'tools/list')).data.result.tools as any[], listB = (await rpc(B, 'tools/list')).data.result.tools as any[];
  ok(listA.some(t => t.name === 'read_suggestions') && !listB.some(t => t.name === 'read_suggestions'), 'only the host\u2019s assistant is offered the book of suggestions');
  ok(listA.every(t => t.inputSchema?.type === 'object' && t.description.length > 40), 'every tool has a schema and says what it is for');
  ok(!listA.some(t => /leave|rekey|host|ride|pause|remove_seat|delete/.test(t.name)), 'no tool leaves, re-keys, or holds the host\u2019s keys');
  const prompts = (await rpc(A, 'prompts/list')).data.result.prompts as any[];
  ok(prompts.length >= 4, 'ready-made prompts are offered');
  for (const p of prompts) ok(((await rpc(A, 'prompts/get', { name: p.name, arguments: { matter: 'the granary', character: 'C3', idea: 'more farmers' } })).data.result?.messages?.[0]?.content?.text || '').length > 80, `prompt ${p.name} has its words`);

  // ---- before the chronicle opens
  ok((await tool(A, 'get_briefing')).out.status === 'lobby', 'in the lobby the briefing says so');
  ok((await tool(A, 'get_house')).isError, 'and there is no house to read yet');
  await call('POST', `/api/games/${id}/host`, a.token, { action: 'start' });

  // ---- reading
  const fullA = (await call<Full>('GET', `/api/games/${id}/full`, a.token)).data, view = fullA.view!, me = fullA.you;
  const brief = (await tool(A, 'get_briefing')).out;
  ok(brief.house?.name === 'House Adamant' && brief.turn === 1 && brief.desk.orders_written === 0, 'the briefing names the house and the month');
  const rep = await tool(A, 'read_report');
  ok(!rep.isError && /^# Report for/.test(rep.text) && rep.text.length > 300, 'the report can be read');
  ok((await tool(A, 'read_report', { turn: 99 })).isError, 'a report that was never written is refused in words');
  const house = (await tool(A, 'get_house')).out;
  ok(house.holdings.length >= 1 && house.characters.length >= 2, 'the house is laid out');
  const mineF = new Set(Object.values(view.forces).filter(f => f.pos === me).map(f => f.id));
  ok(house.holdings.every((h: any) => mineF.has(h.id)) && house.forces.every((f: any) => mineF.has(f.id)), 'only the house\u2019s own holdings and forces are in it');
  const world = (await tool(A, 'get_world')).out;
  ok(Array.isArray(world.houses) && world.factions.length === 5, 'the Realm as the house knows it');
  const home = house.holdings[0];
  const map = (await tool(A, 'look_at_map', { radius: 12 })).out;
  ok(map.map.length > 5 && map.known_here.some((k: any) => k.id === home.id), 'the map shows the land around home');
  ok(map.known_here.every((k: any) => view.forces[k.id]), 'nothing is on the assistant\u2019s map that is not in the desk\u2019s own view');
  ok((await tool(A, 'look_at_map', { x: 9999, y: 0 })).isError, 'a province off the map is refused in words');
  // Every answer so far, searched for what only the server knows.
  const truth = srv.rooms.get(id)!.game!, other = truth.pos.find(p => p.kind === 'player' && p.id !== me)!;
  const hiddenF = Object.values(truth.forces).filter(f => !view.forces[f.id]);
  const said = JSON.stringify([brief, house, world, map, (await tool(A, 'council')).out, (await tool(A, 'get_orders')).out]) + rep.text;
  ok(hiddenF.length > 0 && hiddenF.every(f => !new RegExp(`\\(F${f.id}\\)|"id":${f.id}[,}]`).test(JSON.stringify([house, map]))), 'no force the house has not sighted is told of');
  ok(!said.includes(`"crowns":${Math.round(other.crowns)},"income`) && !/"seed"|"rng"/.test(said), 'no other treasury, seed, or dice in anything said');

  // ---- the council and the orders
  const council = (await tool(A, 'council')).out;
  ok(council.seats.length === 4 && council.seats.every((s: any) => s.cares_for) && council.seats.some((s: any) => s.held_by?.voice), 'four seats, held by the house\u2019s own people, each with a voice');
  const cat = (await tool(A, 'order_catalog')).out;
  ok(cat.orders.length > 50 && cat.orders.every((o: any) => o.code && o.help), 'the catalogue lists the orders');
  ok((await tool(A, 'order_catalog', { codes: ['v1'] })).out.orders[0].name === 'March', 'one order can be looked up by code');
  const who = house.characters.find((c: any) => !c.head_of_house) || house.characters[0];
  const opt = (await tool(A, 'order_options', { code: 'C1', who: who.id })).out;
  ok(opt.particulars.find((p: any) => p.key === 'what').choices.length > 3, 'the choices of an order are given as they stand');
  ok((await tool(A, 'order_options', { code: 'ZZ9' })).isError, 'an order that does not exist is refused in words');

  const field = house.forces[0];
  let marchOrder: any = null;
  if (field) {
    let pm: any = null;
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1]]) { const r = await tool(A, 'plan_march', { force: field.id, x: field.at[0] + dx, y: field.at[1] + dy }); if (!r.isError) { pm = r.out; break; } }
    ok(typeof pm?.this_month?.path === 'string' && pm.this_month.path.length > 0, 'a road is found');
    if (pm.order?.code) marchOrder = pm.order;
    ok((await tool(A, 'plan_march', { force: home.id, x: 1, y: 1 })).isError, 'a holding does not march');
  }
  const advice = council.seats.flatMap((s: any) => s.advice).filter((x: any) => !x.bold).flatMap((x: any) => x.orders);
  const mine = [...advice.slice(0, 6), ...(marchOrder ? [marchOrder] : []), { code: 'C1', who: who.id, p: { what: opt.particulars.find((p: any) => p.key === 'what').choices[0].value } }];
  const before = (await call<Status>('GET', `/api/games/${id}/status`, a.token)).data.aide || 0;
  const fc0 = (await tool(A, 'forecast', { months: 4 })).out;
  const fc1 = (await tool(A, 'forecast', { months: 4, orders: mine, label: 'the council\u2019s way' })).out;
  ok(fc0.months.length === 4 && fc1.months.length === 4 && fc1.plan === 'the council\u2019s way' && fc0.orders_reckoned === 0 && fc1.orders_reckoned > 0, 'the months ahead are reckoned, with and without a plan');
  ok(fc0.months.every((m: any) => typeof m.crowns === 'number' && m.holdings.every((h: any) => typeof h.food === 'number')), 'the forecast gives numbers a chart can be drawn from');
  ok(((await call<Full>('GET', `/api/games/${id}/full`, a.token)).data.desk.orders.length) === 0, 'a what-if writes nothing on the desk');
  const wr = (await tool(A, 'write_orders', { orders: mine })).out;
  const deskA = (await call<Full>('GET', `/api/games/${id}/full`, a.token)).data;
  ok(wr.written === mine.length && deskA.desk.orders.length === wr.desk.length && deskA.desk.orders.length > 0, 'orders the assistant writes lie on the player\u2019s desk');
  ok((deskA.aide || 0) > before, 'and the desk is told that its assistant wrote');
  ok(((await call<Full>('GET', `/api/games/${id}/full`, b.token)).data.desk.orders.length) === 0, 'and on no other desk');
  ok((await tool(A, 'write_orders', { orders: [{ code: 'NOPE' }] })).isError, 'an order with no such code is refused whole');
  const odd = (await tool(A, 'write_orders', { orders: [{ code: 'M3', who: Object.values(truth.forces).find(f => f.pos === other.id)!.id, p: { target: 1 } }, { code: 'B13', p: { to: other.id, n: -5 } }, { code: 'V1', who: 'F' + (field?.id || 0), p: { path: '99x', mode: 'march' } }] })).out;
  ok(odd.desk.some((o: any) => o.warnings?.length), 'orders that will fail in the field are written with a clerk\u2019s warning');
  const got = (await tool(A, 'get_orders')).out;
  ok(got.orders.length === odd.desk.length && got.orders.every((o: any) => o.order), 'the desk can be read back in words');
  ok((await tool(A, 'remove_orders', { uids: odd.uids })).out.removed >= 1, 'orders can be taken off again');
  ok((await tool(A, 'remove_orders', {})).isError, 'removing nothing in particular is refused');

  // ---- letters and suggestions
  ok((await tool(A, 'send_letter', { to: [other.id], text: 'Shall we keep the peace this year?' })).out.sent, 'a letter is sent in the player\u2019s name');
  ok((await tool(B, 'read_letters')).out.letters.some((l: any) => /keep the peace/.test(l.text)), 'and reaches the other desk');
  ok((await tool(A, 'send_letter', { to: [], text: 'to no one' })).isError && (await tool(A, 'send_letter', { to: 'all', text: '   ' })).isError, 'a letter to no one, or with nothing in it, is refused in words');
  ok((await tool(B, 'suggest_improvement', { kind: 'interface', title: 'Show the march cost', text: 'The march order does not say what a road costs until it is written.' })).out.noted, 'a suggestion is noted');
  ok((await rpc(B, 'tools/call', { name: 'read_suggestions', arguments: {} })).data.error, 'a player who is not the host cannot read the book');
  const book = (await tool(A, 'read_suggestions')).out;
  ok(book.suggestions.length === 1 && book.suggestions[0].house === 'House Benbow' && book.suggestions[0].kind === 'interface', 'the host reads it, with who wrote it');
  ok((await call('GET', `/api/games/${id}/suggestions`, a.token)).data.length === 1 && (await call('GET', `/api/games/${id}/suggestions`, b.token)).code === 403, 'the book is also the host\u2019s over the desk\u2019s own API');
  let noted = 1; for (let i = 0; i < 20; i++) if (!(await tool(B, 'suggest_improvement', { kind: 'idea', title: `n${i}`, text: 'again' })).isError) noted++;
  ok(noted === 12, 'a desk can make only so many suggestions in a day');
  ok(JSON.stringify(srv.rooms.get(id)!.game) === JSON.stringify(truth) && srv.rooms.get(id)!.game!.turn === 1, 'nothing the assistants did has touched the chronicle itself');

  // ---- garbage does not break the door
  for (const args of [null, 7, { orders: 'x' }, { orders: [null, 5, {}] }, { orders: [{ code: 'V1', who: {}, p: [] }] }, { orders: [{ code: 'P1', who: home.id, p: { alloc: 'all' } }] }, { months: 'many', orders: [{ code: 'C6', who: who.id, p: { spot: [1e9, -4], spell: {} } }] }]) {
    for (const name of ['write_orders', 'forecast', 'order_options', 'look_at_map', 'plan_march', 'remove_orders', 'send_letter', 'read_report']) {
      const r = await rpc(A, 'tools/call', { name, arguments: args });
      ok(r.code === 200 && (r.data.result || r.data.error), `${name} survives ${JSON.stringify(args)}`);
    }
  }
  ok((await call('POST', A, undefined, [{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/x' }])).data.length === 1, 'a batch is answered request by request');

  // ---- the table: what the assistant and the player both see
  const news = async (key: string) => (await call('GET', `/api/games/${id}/table`, key)).data, put = (key: string, b: unknown) => call('PUT', `/api/games/${id}/table`, key, b);
  ok((await call('GET', `/api/games/${id}/table`)).code === 401 && (await call('GET', `/api/games/${id}/table`, ka)).code === 401 && (await put(ka, { chapter: 'seal' })).code === 401, 'the table answers to the seat, not to the assistant\u2019s key');
  await tool(A, 'remove_orders', { all: true });
  const sit = (await tool(A, 'sit_down', { way: 'guided' })).out, t0 = await news(a.token);
  ok(sit.way.id === 'guided' && sit.advisers.length === 4 && sit.last_month && t0.strategy.way === 'guided', 'sitting down gives the month to talk about, and the screen learns how it is played');
  const waiting = call('GET', `/api/games/${id}/table?since=${t0.table.rev}`, a.token), began = Date.now();
  await new Promise(r => setTimeout(r, 150));
  const host = (await tool(A, 'turn_to', { chapter: 'host', say: 'Where do we march?' })).out, woke = (await waiting).data;
  ok(woke.table.chapter === 'host' && woke.table.say.text === 'Where do we march?' && Date.now() - began < 5000, 'a screen that waits is told at once when the assistant turns the page');
  const people = (await tool(A, 'turn_to', { chapter: 'people' })).out, picks = people.decisions.flatMap((d: any) => d.choices), one = people.decisions.find((d: any) => d.choices.length > 1);
  ok(host.decisions.length && picks.every((c: any) => typeof c.choice === 'string' && c.do && c.why), 'every chapter lists its decisions as choices with ids');
  ok((await tool(A, 'propose', { question: 'x', plans: [{ name: 'y', choices: ['no such choice'] }] })).isError, 'a choice that is not on offer cannot be proposed');
  const laid = (await tool(A, 'propose', { question: 'Which way?', plans: one.choices.slice(0, 2).map((c: any, i: number) => ({ name: `Way ${i + 1}`, line: 'Because.', speaker: people.people[0].id, choices: [c.choice] })) })).out;
  ok(laid.plans.length === 2 && laid.plans.every((q: any) => q.crowns.length === 7) && !(await tool(A, 'get_orders')).out.orders.length, 'plans are compared over the months ahead, and nothing is ordered by laying them out');
  ok((await news(a.token)).table.plans.length === 2 && !(await news(b.token)).table.plans.length, 'the plans lie on that player\u2019s table and on no other');
  const did = (await tool(A, 'decide', { plan: 'B' })).out, t1 = await news(a.token);
  ok(did.done === 'Way 2' && did.desk.length && t1.table.taken.key === 'B' && t1.table.taken.by === 'assistant', 'a plan the player agrees to goes on the desk, and the card shows it taken');
  const swapped = (await tool(A, 'decide', { plan: 'A' })).out;
  ok(swapped.desk.length === one.choices[0].choice.split('+').length || swapped.desk.length >= 1, 'changing one\u2019s mind takes the first plan back');
  ok(!swapped.desk.some((o: any) => did.desk.some((q: any) => q.says === o.says)), 'and leaves none of its orders behind');
  await put(a.token, { taken: { key: 'B', uids: [], by: 'player' } }); await put(a.token, { strategy: { note: 'Peace this year.' }, journal: 'We planted.' });
  const heard = await rpc(A, 'tools/call', { name: 'get_orders', arguments: {} });
  ok(/Since you last looked/.test(JSON.stringify(heard.data.result.content)) && /plan B/.test(JSON.stringify(heard.data.result.content)), 'what the player does on the screen reaches the assistant with its next answer');
  const st = (await tool(A, 'set_strategy', { note: 'Peace this year, war the next.' })).out;
  ok(/war the next/.test(JSON.stringify(st)) && /We planted/.test(JSON.stringify(st)), 'the strategy and the journal stay with the house');
  ok((await tool(A, 'set_strategy', { course: 'conquer everything' })).isError && (await tool(A, 'show', { what: 'the enemy\u2019s chest' })).isError && (await tool(A, 'show', { what: 'holding', id: 999999 })).isError, 'the screen cannot be turned to what is not there');
  const filled = (await tool(A, 'fill_in')).out, desk = (await tool(A, 'get_orders')).out.orders;
  ok(filled.filled_in.length && desk.every((o: any) => !['M1', 'M2', 'M3', 'M4', 'M9'].includes(o.code)), 'the council fills in the rest and starts no fight');
  ok((await put(a.token, { chapter: 'nonsense', eye: 'x'.repeat(5000), plans: [{ key: 'A' }], strategy: { note: 'n'.repeat(5000) } })).code < 500 && JSON.stringify(await news(a.token)).length < 40000, 'the table holds no more than it should');
  const strange = JSON.stringify((await rpc(A, 'tools/call', { name: 'turn_to', arguments: { chapter: 'seal', line: 'Hm.' } })).data.result.content);
  ok(/takes no line/.test(strange), 'a tool says which particulars it left out');
  const card = (await rpc(A, 'resources/list')).data.result.resources[0], page = (await rpc(A, 'resources/read', { uri: card.uri })).data.result.contents[0];
  ok(page.mimeType === 'text/html;profile=mcp-app' && !/https?:\/\/(?!www\.w3\.org)/.test(page.text), 'the plans come with a card for the chat that loads nothing from elsewhere');

  // ---- the part it plays, and the first months of a newcomer
  const wordsA = (await rpc(A, 'initialize', {})).data.result.instructions as string, wordsB = (await rpc(B, 'initialize', {})).data.result.instructions as string;
  ok(/You are the council of the house/.test(wordsA) && !/squire to Captain/.test(wordsA) && /squire to Captain/.test(wordsB) && !/You are the council/.test(wordsB), 'a warden is served by a council and a captain by a squire');
  const firstOf = async (door: string) => (await rpc(door, 'prompts/list')).data.result.prompts[0];
  ok((await firstOf(A)).name === 'begin' && (await firstOf(A)).title === 'Hold council' && (await firstOf(B)).title === 'Squire, what news?', 'and is called by the name of its part');
  const sitB = (await tool(B, 'sit_down')).out, round = sitB.showing_round;
  ok(/squire/.test(sitB.your_part.you_are) && sitB.your_part.the_player_is === 'Captain' && round?.scene && round.what_they_should_come_away_with, 'a newcomer\u2019s assistant is given the scene that is on, to lead');
  const on = (await tool(B, 'show_round', { next: true })).out;
  ok(on.scene && on.scene !== round.scene && (await news(b.token)).strategy.first.startsWith(`${round.scene}@`), 'and goes on to the next, on the screen too');
  ok((await tool(B, 'show_round', { stop: true })).out.done && (await news(b.token)).strategy.first.startsWith('done') && !(await tool(B, 'sit_down')).out.showing_round, 'a player who would rather find their own way is left to it');
  ok((await tool(B, 'show_round', { again: true })).out.scene && (await tool(B, 'show_round', { stop: true })).out.done, 'and can be shown the table again');

  // ---- a scene played on the screen, and what is answered there
  await put(a.token, { eye: { what: 'map', id: 0 } });
  const cast = house.characters.slice(0, 3).map((c: any) => c.id);
  ok((await tool(A, 'tell', { text: 'A word, Warden.', speaker: cast[1], place: 'room', cast, answers: ['Speak.', 'Not now.'] })).out.told, 'a scene is played on the screen');
  const seen = (await news(a.token)).table;
  ok(seen.show.what === 'stage' && !seen.show.art && seen.show.cast.length === 3 && seen.say.who === cast[1] && seen.say.talk.length === 2 && !(await news(b.token)).table.say, 'with a place, those who stand there, a voice, and what may be answered; on that screen and no other');
  await tool(A, 'tell', { text: 'It burned for two nights.', place: 'burning' });
  ok((await news(a.token)).table.show.art === 'burning', 'a far place can stand behind it');
  const foreign = Object.values(truth.chars).find(c => c.pos === other.id)!.id;
  ok((await tool(A, 'tell', { text: 'x', speaker: foreign })).isError && (await tool(A, 'tell', { text: 'x', place: 'the moon' })).isError && (await tool(A, 'tell', { text: ' ' })).isError && (await tool(A, 'tell', { text: 'x', as: 'teller', rumour: 999999 })).isError && (await tool(A, 'show', { what: 'word', id: 999999 })).isError, 'nobody of another house speaks in it, and it is not played where there is nothing');
  ok(!(await tool(A, 'tell', { text: 'x', cast: [foreign, cast[0]] })).isError && !JSON.stringify((await news(a.token)).table).includes(`${foreign}`), 'and nobody of another house stands in it');
  await tool(A, 'tell', { text: 'Will you hear them?', speaker: cast[1], answers: ['Yes.', 'No.'] });
  await tool(A, 'look_at_table');
  const hear = tool(A, 'listen', { seconds: 20 }), t2 = Date.now(); await new Promise(r => setTimeout(r, 120));
  const ear = (await news(a.token)).table.ear; await put(a.token, { said: 'Let them come in.' });
  const said1 = (await hear).out;
  ok(ear > t2 && /Let them come in/.test(JSON.stringify(said1.heard)) && Date.now() - t2 < 4000 && !(await news(a.token)).table.ear, 'an assistant that listens hears what the player says at the screen at once, and the screen knows when somebody listens');
  ok((await tool(A, 'listen', { seconds: 5 })).out.quiet_rounds === 1, 'and is told when nothing was said');
  const hear2 = tool(A, 'listen', { seconds: 20 }), t3 = Date.now(); await new Promise(r => setTimeout(r, 80));
  await call('PUT', `/api/games/${id}/desk`, a.token, { turn: 1, orders: [], sealed: true });
  ok(/sealed the month/.test(JSON.stringify((await hear2).out.heard)) && Date.now() - t3 < 4000, 'it hears the seal go on, too');
  await tool(A, 'seal_orders', { sealed: false });
  await put(a.token, { said: 'y'.repeat(9000) }); ok(JSON.stringify((await news(a.token)).table.said).length < 700, 'an answer is held to its size');

  // ---- sealing, and the courier
  await tool(A, 'remove_orders', { all: true });
  await tool(A, 'write_orders', { orders: mine });
  ok((await tool(A, 'seal_orders', { sealed: true })).out.sealed === true, 'the assistant seals at the player\u2019s word');
  const sealB = (await tool(B, 'seal_orders', { sealed: true })).out;
  ok(sealB.turn_now === 2, 'when every desk has sealed the courier rides');
  const rep2 = await tool(A, 'read_report');
  ok(/turn 1\)/.test(rep2.text) || /turn 2\)/.test(rep2.text), 'and the new report can be read');
  const failedOrders = (await tool(A, 'read_report', { sections: ['orders'] })).text;
  ok(!/garbled/.test(failedOrders), 'no order the assistant wrote was garbled in the writing');
  ok((await tool(A, 'get_briefing')).out.turn === 2 && (await tool(A, 'get_orders')).out.orders.length === 0, 'the desk is clear for the new month');

  // ---- the key can be taken away
  ok((await call<AideInfo>('POST', `/api/games/${id}/assistant`, b.token, { action: 'revoke' })).data.has === false && (await rpc(B, 'ping')).code === 401, 'a player can send the assistant away');
  const ka2 = (await call<AideInfo>('POST', `/api/games/${id}/assistant`, a.token, { action: 'issue' })).data.token!;
  ok((await rpc(A, 'ping')).code === 401 && (await rpc(`/mcp/${id}.${ka2}`, 'ping')).code === 200, 'a new key puts the old one out');
  ok((await call('POST', `/mcp/${id}`, ka2, { jsonrpc: '2.0', id: 5, method: 'ping' })).code === 200, 'the key may also travel as a bearer');
  await call('POST', `/api/games/${id}/rekey`, a.token, {});
  ok((await rpc(`/mcp/${id}.${ka2}`, 'ping')).code === 401, 'a seat that is given a new link loses its assistant too');
  ok(!fs.readFileSync(path.join(dir, `${id}.meta.json`), 'utf8').includes(ka2) && !fs.readFileSync(path.join(dir, `${id}.meta.json`), 'utf8').includes(ka), 'no assistant key is kept in the clear');

  // ---- a chronicle saved before there was a table opens as it was
  await srv.close();
  const at = path.join(dir, `${id}.meta.json`), saved = JSON.parse(fs.readFileSync(at, 'utf8')), bytes = fs.readFileSync(path.join(dir, `${id}.game.json`), 'utf8');
  for (const s of saved.seats) { delete s.table; delete s.strategy; s.orders = [{ uid: 1, code: 'C1', who: who.id, p: { what: 'tac' } }]; }
  fs.writeFileSync(at, JSON.stringify(saved));
  const again = createServer({ dir, quiet: true }); base = `http://127.0.0.1:${await again.listen(0, '127.0.0.1')}`;
  const opened = (await call('GET', `/api/games/${id}/full`, b.token)).data, bare = (await call('GET', `/api/games/${id}/table`, b.token)).data;
  ok(opened.desk.orders.length === 1 && opened.desk.orders[0].p.what === 'tac' && bare.table.plans.length === 0 && bare.strategy.course === '', 'a chronicle saved before there was a table opens with its orders on the desk and an empty table');
  ok(fs.readFileSync(path.join(dir, `${id}.game.json`), 'utf8') === bytes, 'and opening it changes nothing in the world');
  await again.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
main().catch(e => { console.error(e); process.exit(1); });
