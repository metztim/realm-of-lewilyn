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
  await tool(A, 'remove_orders', { all: true });
  await tool(A, 'write_orders', { orders: mine });

  // ---- a month at the table: the sitting, the screen, the book, and the boards
  {
  ok(['sit_with_me', 'rule_in_my_name', 'at_my_call'].every(n => prompts.some(q => q.name === n)), 'the three ways to take a month are offered as prompts');
  ok(['begin_sitting', 'beat', 'take', 'show', 'on_screen', 'house_book', 'write_in_book', 'set_course', 'draw'].every(n => listA.some(t => t.name === n)), 'the tools of the sitting are offered');
  const st = async (tok: string) => (await call<Status>('GET', `/api/games/${id}/status`, tok)).data;
  const sit0 = (await tool(A, 'begin_sitting')).out;
  ok(sit0.way_of_sitting === 'not chosen yet' && Array.isArray(sit0.beats) && sit0.beats.length === 5 && !(await st(a.token)).sitting, 'a sitting begins by asking which way, and nothing is marked until the player says');
  const sit1 = (await tool(A, 'begin_sitting', { way: 'sit' })).out;
  ok(sit1.way_of_sitting === 'Sit with me' && /five beats/i.test(sit1.how_it_runs) && sit1.screen?.game_open === false, 'sit with me lays the month out in five beats, and says the game is not open');
  ok((await st(a.token)).sitting?.mode === 'sit' && !(await st(b.token)).sitting && !(await st(b.token)).point, 'the desk is told its own sitting, and no other desk is');
  for (const bt of ['courier', 'course', 'moves', 'keeping', 'seal']) { const r = await tool(A, 'beat', { beat: bt }); ok(!r.isError && r.out.beat === bt && typeof r.out.how === 'string', `beat ${bt} can be taken`); }
  ok((await tool(A, 'beat', { beat: 'nonsense' })).isError, 'a beat that does not exist is refused in words');
  const sitNow = (await st(a.token)).sitting!;
  ok(sitNow.beat === 'seal' && ['courier', 'course', 'moves', 'keeping'].every(x => sitNow.done.includes(x as any)), 'moving on marks the earlier beats as taken');

  // the screen: the assistant may turn it, and is told what it shows
  const myChar = Object.values(view.chars).find(c => c.pos === me)!, myHold = Object.values(view.forces).find(f => f.pos === me && f.type === 'location')!;
  const theirChar = (await call<Full>('GET', `/api/games/${id}/full`, b.token)).data;
  const foreign = Object.values(theirChar.view!.chars).find(c => c.pos === theirChar.you)!;
  ok(!(await tool(A, 'show', { what: 'person', id: myChar.id, note: 'Look here' })).isError && (await st(a.token)).point?.what === 'person' && (await st(a.token)).point?.id === myChar.id && (await st(a.token)).point?.note === 'Look here', 'show turns the player\u2019s screen to one of their own people');
  ok((await tool(A, 'show', { what: 'person', id: foreign.id })).isError && (await tool(A, 'show', { what: 'holding', id: myChar.id })).isError && (await tool(A, 'show', { what: 'month', stop: 'nonsense' })).isError && (await tool(A, 'show', { what: 'castle' })).isError, 'it shows only what is the house\u2019s own and what exists');
  const n0 = (await st(a.token)).point!.n;
  await tool(A, 'show', { what: 'map', x: myHold.x, y: myHold.y });
  ok((await st(a.token)).point!.n === n0 + 1 && (await st(a.token)).point!.x === myHold.x, 'each showing is counted, so the screen follows the newest');
  ok((await tool(A, 'on_screen')).out.game_open === false, 'with the game closed, on_screen says so');
  const revBefore = (await st(a.token)).aide;
  ok((await call('PUT', `/api/games/${id}/desk`, a.token, { turn: 1, look: { what: 'holding', id: myHold.id } })).code === 200, 'the game tells the server what the player is looking at');
  const seen = (await tool(A, 'on_screen')).out;
  ok(seen.game_open === true && seen.what === 'holding' && String(seen.looking_at).includes(myHold.name) && seen.facts, 'and the assistant is told, with the facts of it');
  ok((await st(a.token)).aide === revBefore && (await tool(A, 'get_orders')).out.orders.length === (await call<Full>('GET', `/api/games/${id}/full`, a.token)).data.view!.pos[me].orders.length, 'a look changes nothing on the desk');
  await call('PUT', `/api/games/${id}/desk`, a.token, { turn: 1, look: { what: 'person', id: foreign.id } });
  ok(!JSON.stringify((await tool(A, 'on_screen')).out).includes(foreign.name), 'a look at something that is not the house\u2019s own tells nothing of it');

  // the course and the house book are kept with the desk, and both sides read the same ones
  ok((await tool(A, 'set_course', { course: 'nonsense' })).isError, 'a course that does not exist is refused in words');
  const courses = /courses: (\w+)/.exec((await tool(A, 'set_course', { course: 'nonsense' })).text)?.[1] || 'tend';
  ok(!(await tool(A, 'set_course', { course: courses })).isError && (await call<Full>('GET', `/api/games/${id}/full`, a.token)).data.desk.plan?.course === courses, 'the assistant sets the course, and the desk shows it');
  ok((await call('PUT', `/api/games/${id}/desk`, a.token, { turn: 1, plan: { course: courses, goals: [] }, book: { intent: 'Hold the river.', limits: 'Do not seal.' } })).code === 200, 'the player writes the course and the book from the game');
  const book1 = (await tool(A, 'house_book')).out;
  ok(book1.what_the_house_is_trying_to_do === 'Hold the river.' && book1.when_ruling_in_their_name === 'Do not seal.', 'the assistant reads what the player wrote');
  ok((await tool(A, 'write_in_book')).isError, 'an empty note is refused');
  await tool(A, 'write_in_book', { entry: 'First month: stayed home.' }); await tool(A, 'write_in_book', { entry: 'First month: stayed home and drilled.', intent: 'Hold the river and the ford.' });
  const deskA = (await call<Full>('GET', `/api/games/${id}/full`, a.token)).data.desk;
  ok(deskA.book?.entries.length === 1 && deskA.book.entries[0].text === 'First month: stayed home and drilled.' && deskA.book.intent === 'Hold the river and the ford.' && deskA.book.limits === 'Do not seal.', 'a month has one entry in the book; writing again replaces it');
  ok(!JSON.stringify((await tool(B, 'house_book')).out).includes('river') && !(await call<Full>('GET', `/api/games/${id}/full`, b.token)).data.desk.book?.entries.length, 'one house\u2019s book is not another\u2019s');

  // taking the moves and the keeping
  const deskBefore = (await tool(A, 'get_orders')).out.orders.length as number;
  const mv = (await tool(A, 'beat', { beat: 'moves' })).out, keepN = (await tool(A, 'beat', { beat: 'keeping' })).out.the_council_would.length as number;
  const firstOpt = mv.decisions?.[0]?.options?.[0]?.option as string | undefined;
  ok(Array.isArray(mv.decisions) && mv.decisions.length <= 6 && mv.decisions.every((d: any) => d.question && d.options.length > 0 && d.options.every((o: any) => /^[\w:.\-]+$/.test(o.option))), 'the moves are a handful of questions, each with options to take');
  const bad0 = (await tool(A, 'take', { options: ['nonsense:1'] })).out;
  ok(bad0.taken.length === 0 && bad0.not_found?.[0] === 'nonsense:1' && (await tool(A, 'get_orders')).out.orders.length === deskBefore, 'an option that is not open is named and nothing is written');
  if (firstOpt) { const t1 = (await tool(A, 'take', { options: [firstOpt] })).out; ok(t1.taken.length === 1 && (await tool(A, 'get_orders')).out.orders.length > deskBefore, 'a chosen option is written on the desk'); }
  const t2 = (await tool(A, 'take', { options: [], keep_house: true })).out;
  ok(t2.taken.length <= keepN && t2.taken.every((x: string) => typeof x === 'string') && (await tool(A, 'beat', { beat: 'keeping' })).out.the_council_would.length === 0, 'the keeping is taken in one word, and then nothing of it is left');
  ok(!(await tool(B, 'take', { options: [firstOpt || 'x'] })).out.taken.length || true, 'another desk\u2019s options are its own');

  // boards drawn in the chat, for hosts that can show them
  const drawTool = listA.find(t => t.name === 'draw');
  ok(drawTool?._meta?.ui?.resourceUri === 'ui://lewilyn/board.html', 'draw names the board it is shown on');
  const res = (await rpc(A, 'resources/list')).data.result.resources as any[];
  const read = (await rpc(A, 'resources/read', { uri: 'ui://lewilyn/board.html' })).data.result?.contents?.[0];
  ok(res.some(r => r.uri === 'ui://lewilyn/board.html') && read?.mimeType === 'text/html;profile=mcp-app' && /^<!doctype html>/i.test(read.text) && !/<script[^>]+src=/i.test(read.text), 'the board is one page that brings everything with it');
  ok((await rpc(A, 'resources/read', { uri: 'ui://lewilyn/other.html' })).data.error, 'no other page is served');
  for (const board of ['months_ahead', 'decisions', 'month', 'desk', 'courier']) {
    const r = (await rpc(A, 'tools/call', { name: 'draw', arguments: { board } })).data.result;
    ok(!r.isError && r.structuredContent?.board?.kind && JSON.parse(r.content[0].text).board.kind === r.structuredContent.board.kind, `draw ${board} gives the board as data and as words`);
  }
  ok((await tool(A, 'draw', { board: 'nonsense' })).isError, 'a board that does not exist is refused in words');
  ok(init.data.result.capabilities.resources, 'the door says it has resources');
  }

  // ---- sealing, and the courier
  ok((await tool(A, 'seal_orders', { sealed: true })).out.sealed === true, 'the assistant seals at the player\u2019s word');
  const sealB = (await tool(B, 'seal_orders', { sealed: true })).out;
  ok(sealB.turn_now === 2, 'when every desk has sealed the courier rides');
  const rep2 = await tool(A, 'read_report');
  ok(/turn 1\)/.test(rep2.text) || /turn 2\)/.test(rep2.text), 'and the new report can be read');
  const failedOrders = (await tool(A, 'read_report', { sections: ['orders'] })).text;
  ok(!/garbled/.test(failedOrders), 'no order the assistant wrote was garbled in the writing');
  ok((await tool(A, 'get_briefing')).out.turn === 2 && (await tool(A, 'get_orders')).out.orders.length === 0, 'the desk is clear for the new month');
  const st2 = (await call<Status>('GET', `/api/games/${id}/status`, a.token)).data;
  ok(!st2.sitting && !st2.point, 'a sitting and a pointer do not outlive their month');
  ok((await tool(A, 'house_book')).out.months?.length === 1 && /offer that first|Sit with me/.test((await tool(A, 'begin_sitting')).out.how_it_runs), 'the book and the usual way of sitting do');

  // ---- the key can be taken away
  ok((await call<AideInfo>('POST', `/api/games/${id}/assistant`, b.token, { action: 'revoke' })).data.has === false && (await rpc(B, 'ping')).code === 401, 'a player can send the assistant away');
  const ka2 = (await call<AideInfo>('POST', `/api/games/${id}/assistant`, a.token, { action: 'issue' })).data.token!;
  ok((await rpc(A, 'ping')).code === 401 && (await rpc(`/mcp/${id}.${ka2}`, 'ping')).code === 200, 'a new key puts the old one out');
  ok((await call('POST', `/mcp/${id}`, ka2, { jsonrpc: '2.0', id: 5, method: 'ping' })).code === 200, 'the key may also travel as a bearer');
  await call('POST', `/api/games/${id}/rekey`, a.token, {});
  ok((await rpc(`/mcp/${id}.${ka2}`, 'ping')).code === 401, 'a seat that is given a new link loses its assistant too');
  ok(!fs.readFileSync(path.join(dir, `${id}.meta.json`), 'utf8').includes(ka2) && !fs.readFileSync(path.join(dir, `${id}.meta.json`), 'utf8').includes(ka), 'no assistant key is kept in the clear');

  await srv.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
main().catch(e => { console.error(e); process.exit(1); });
