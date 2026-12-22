import type { AideInfo, Desk, Full, GameInfo, JoinLobby, JoinRunning, JoinWorld, Joined, Letter, NewGame, ServerInfo, Status } from '../net/protocol';
import type { TableNews, Told } from '../net/table';
import { adopt } from '../engine';
import { BLANK } from '../engine/view';

// A desk's line to a game server, and the list of seats this desk holds in shared chronicles.

/** A seat in a shared chronicle. The token is the seat: whoever has it sits there. */
export interface SeatRef { server: string; id: string; token: string; name: string; house: string; player: string }

export class Unreachable extends Error {}
export class Refused extends Error { constructor(public code: number, msg: string) { super(msg); } }

export function cleanServer(s: string): string {
  let u = s.trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//i.test(u)) u = 'http://' + u;
  return u;
}

async function ask<T>(server: string, method: string, url: string, token?: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(server + url, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch { throw new Unreachable('The game server did not answer.'); }
  let data: any = null;
  try { data = await r.json(); } catch { /* not a game server, or a broken answer */ }
  if (!r.ok) throw new Refused(r.status, data?.error || `The server refused (${r.status}).`);
  if (data === null) throw new Unreachable('That address answers, but not as a Realm of Lewilyn server.');
  return data as T;
}

export const api = {
  info: (server: string) => ask<ServerInfo>(server, 'GET', '/api'),
  games: (server: string) => ask<GameInfo[]>(server, 'GET', '/api/games'),
  create: (server: string, b: NewGame) => ask<Joined>(server, 'POST', '/api/games', undefined, b),
  join: (server: string, id: string, b: JoinLobby | JoinRunning | JoinWorld) => ask<Joined>(server, 'POST', `/api/games/${id}/join`, undefined, b),
  status: (s: SeatRef) => ask<Status>(s.server, 'GET', `/api/games/${s.id}/status`, s.token),
  /** Unseen land travels as a zero; here it becomes blank land again, and the world's own relics join the rules. */
  full: async (s: SeatRef) => { const f = await ask<Full>(s.server, 'GET', `/api/games/${s.id}/full`, s.token); if (f.view) { f.view.map = f.view.map.map(p => p || BLANK); adopt(f.view); } return f; },
  mail: (s: SeatRef) => ask<Letter[]>(s.server, 'GET', `/api/games/${s.id}/mail`, s.token),
  desk: (s: SeatRef, d: Partial<Desk>) => ask<Status>(s.server, 'PUT', `/api/games/${s.id}/desk`, s.token, d),
  write: (s: SeatRef, l: { scope: Letter['scope']; to: number[]; text: string }) => ask<Status>(s.server, 'POST', `/api/games/${s.id}/mail`, s.token, l),
  leave: (s: SeatRef) => ask<{ ok: boolean }>(s.server, 'POST', `/api/games/${s.id}/leave`, s.token, {}),
  rekey: (s: SeatRef, pos?: number) => ask<Joined>(s.server, 'POST', `/api/games/${s.id}/rekey`, s.token, pos === undefined ? {} : { pos }),
  /** Whether this desk has an assistant's key; `issue` makes a new one and `revoke` takes it away. */
  assistant: (s: SeatRef, action?: 'issue' | 'revoke') => ask<AideInfo>(s.server, action ? 'POST' : 'GET', `/api/games/${s.id}/assistant`, s.token, action ? { action } : undefined),
  /** The table shared with an assistant. With `since`, the answer waits until something new lies on it, or for half a minute. */
  table: (s: SeatRef, since?: number) => ask<TableNews>(s.server, 'GET', `/api/games/${s.id}/table${since === undefined ? '' : `?since=${since}`}`, s.token),
  tellTable: (s: SeatRef, t: Told) => ask<TableNews>(s.server, 'PUT', `/api/games/${s.id}/table`, s.token, t),
  host: (s: SeatRef, action: string, pos?: number) => ask<Status>(s.server, 'POST', `/api/games/${s.id}/host`, s.token, { action, pos }),
};

// ---------------------------------------------------------------- seats kept on this desk
const SEATS = 'lewilyn-seats', SERVER = 'lewilyn-server', NAME = 'lewilyn-name';
const read = <T>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
export const seats = {
  list: (): SeatRef[] => read<SeatRef[]>(SEATS, []).filter(s => s && s.server && s.id && s.token),
  keep(s: SeatRef) { localStorage.setItem(SEATS, JSON.stringify([...seats.list().filter(x => !(x.server === s.server && x.id === s.id)), s])); },
  drop(s: SeatRef) { localStorage.setItem(SEATS, JSON.stringify(seats.list().filter(x => !(x.server === s.server && x.id === s.id)))); localStorage.removeItem(draftKey(s)); },
};
export const lastServer = { get: () => read<string>(SERVER, ''), set: (s: string) => localStorage.setItem(SERVER, JSON.stringify(s)) };
export const myName = { get: () => read<string>(NAME, ''), set: (s: string) => localStorage.setItem(NAME, JSON.stringify(s)) };

/** A seat written as one line, to carry to another computer. */
export const seatKey = (s: SeatRef) => `${s.server}#${s.id}.${s.token}`;
/** The same seat as a link: opened in any browser, it sits you down at once. It only works where the server also hands out the game. */
export const seatLink = (s: { server: string; id: string; token: string }) => `${s.server}/#seat=${s.id}.${s.token}`;
/** The address an assistant such as Claude is given to sit at this desk. It carries the assistant's own key, never the seat's. */
export const assistantLink = (s: { server: string; id: string }, token: string) => `${s.server}/mcp/${s.id}.${token}`;
/** Reads a return link or the older seat key. */
export function parseSeatKey(k: string): { server: string; id: string; token: string } | null {
  const m = /^(.+?)\/?#(?:seat=)?([A-Za-z0-9]{6})\.([A-Za-z0-9_-]{10,})$/.exec(k.trim());
  return m ? { server: cleanServer(m[1]), id: m[2].toUpperCase(), token: m[3] } : null;
}

// Orders the server has not yet confirmed are kept here, so a lost connection or a closed window loses nothing.
const draftKey = (s: SeatRef) => `lewilyn-draft:${s.server}#${s.id}`;
export const unsent = {
  get: (s: SeatRef) => read<Partial<Desk> | null>(draftKey(s), null),
  set: (s: SeatRef, d: Partial<Desk>) => localStorage.setItem(draftKey(s), JSON.stringify(d)),
  clear: (s: SeatRef) => localStorage.removeItem(draftKey(s)),
};

/** A return link that opened this page: the seat it names, taken out of the address bar. */
export function seatFromAddress(): SeatRef | null {
  if (!/^https?:$/.test(location.protocol)) return null;
  const m = /^#seat=([A-Za-z0-9]{6})\.([A-Za-z0-9_-]{10,})$/.exec(location.hash);
  if (!m) return null;
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the address stays */ }
  const old = seats.list().find(s => s.server === location.origin && s.id === m[1].toUpperCase());
  const seat: SeatRef = { server: location.origin, id: m[1].toUpperCase(), token: m[2], name: old?.name || '', house: old?.house || '', player: old?.player || '' };
  seats.keep(seat); saved.set(seat);
  return seat;
}
/** Whether the player has been shown, and has put away, the link back to a seat. */
export const saved = {
  has: (s: SeatRef) => { try { return localStorage.getItem(`lewilyn-saved:${s.server}#${s.id}`) === '1'; } catch { return true; } },
  set: (s: SeatRef) => { try { localStorage.setItem(`lewilyn-saved:${s.server}#${s.id}`, '1'); } catch { /* no storage */ } },
};

/** The address of the server this page came from, if it came from one. */
export async function homeServer(): Promise<string> {
  if (!/^https?:$/.test(location.protocol)) return '';
  try { const i = await api.info(location.origin); return i.name === 'The Realm of Lewilyn' ? location.origin : ''; } catch { return ''; }
}
