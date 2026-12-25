// The chat's half of the practice page. It holds no game: it reaches the frame beside it with the Model Context
// Protocol, as an assistant reaches a game server, and it draws the cards the game's tools bring along the way a chat
// that speaks MCP Apps does. Claude answers when the page may ask it. Otherwise a short script does (script.js).
{
  const $ = id => document.getElementById(id), game = $('game'), log = $('log');
  const KEEP = 'lewilyn-practice-chat', QUIET = ['send_letter', 'read_letters', 'suggest_improvement'];
  const DOING = {
    sit_down: 'Sat down at the table', turn_to: 'Turned your screen', show: 'Showed you something', propose: 'Laid out plans', decide: 'Put it on the desk', fill_in: 'Left the rest to your people', tell: 'Played a scene on your screen', listen: 'Listened', show_round: 'Showed you round',
    forecast: 'Reckoned the months ahead', seal_orders: 'Saw to the seal', set_strategy: 'Wrote down the strategy', look_at_table: 'Looked at your screen', read_report: 'Read the report', write_orders: 'Wrote orders', remove_orders: 'Took orders back',
  };

  // ---------- the wire to the game
  let next = 1; const waiting = new Map(); let ready; const opened = new Promise(ok => { ready = ok; });
  const rpc = (method, params) => new Promise((ok, no) => { const id = next++; waiting.set(id, { ok, no }); game.contentWindow.postMessage({ jsonrpc: '2.0', id, method, params }, '*'); });
  /** Calls one of the game's tools. A refusal comes back as an error in the game's own words. */
  async function call(name, args = {}) {
    const r = await rpc('tools/call', { name, arguments: args }), text = (r.content || []).map(c => c.text).join('\n');
    if (r.isError) throw new Error(text);
    if (narrow() && !document.body.classList.contains('on-game') && ['turn_to', 'show', 'propose', 'tell'].includes(name)) $('tab-game').querySelector('i').hidden = false;
    return { text, card: r.structuredContent || null, data: (() => { try { return JSON.parse(r.content[0].text); } catch { return null; } })() };
  }

  // ---------- day and night
  const night = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
  const cards = new Set();
  function dress() {
    const mode = night() ? 'dark' : 'light';
    game.contentWindow?.postMessage({ method: 'practice/theme', mode }, '*');
    for (const c of cards) c.contentWindow?.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { theme: mode } }, '*');
  }
  new MutationObserver(dress).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', dress);

  // ---------- the cards
  let cardPage = null;
  async function drawCard(into, data, args) {
    cardPage ||= (await rpc('resources/read', { uri: 'ui://lewilyn/plans' })).contents[0].text;
    const f = document.createElement('iframe'); f.className = 'card'; f.title = 'The plans side by side'; f.setAttribute('sandbox', 'allow-scripts');
    f.plans = { data, args }; cards.add(f); into.append(f); f.srcdoc = cardPage;
  }
  async function fromCard(f, m) {
    const answer = result => f.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result }, '*');
    if (m.method === 'ui/initialize') return answer({ protocolVersion: '2026-01-26', hostInfo: { name: 'practice', version: '1' }, hostCapabilities: { serverTools: {}, message: {} }, hostContext: { theme: night() ? 'dark' : 'light' } });
    if (m.method === 'ui/notifications/initialized') return f.contentWindow.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { content: [], structuredContent: f.plans.data } }, '*');
    if (m.method === 'ui/notifications/size-changed') { const low = near(); f.style.height = `${Math.min(900, Math.ceil(+m.params?.height || 0) + 2)}px`; if (low) down(); return; }
    if (m.method === 'tools/call') { try { answer(await rpc('tools/call', m.params)); } catch (e) { f.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: String(e.message || e) } }, '*'); } return; }
    if (m.method === 'ui/message') { answer({}); const text = (m.params?.content || []).map(c => c.text || '').join(' '); if (text) said(text); return; }
    if (m.id !== undefined) f.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Not here.' } }, '*');
  }
  addEventListener('message', e => {
    const m = e.data; if (!m || typeof m !== 'object') return;
    if (e.source === game.contentWindow) {
      if (m.method === 'practice/ready') { dress(); game.contentWindow.postMessage({ method: 'practice/beside', on: true }, '*'); ready(); return; }
      // what is said to somebody on the screen is said here, too
      if (m.method === 'practice/said') { said(String(m.text || '').slice(0, 300)); return; }
      const w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
      return;
    }
    for (const f of cards) if (f.contentWindow === e.source && m.jsonrpc === '2.0') { fromCard(f, m); return; }
  });

  // ---------- the talk
  let talk = [], busy = false, stop = null, sample = null, tools = [], instructions = '', opening = '';
  try { talk = JSON.parse(localStorage.getItem(KEEP) || '[]'); } catch { /* a new talk */ }
  const save = () => { try { localStorage.setItem(KEEP, JSON.stringify(talk.slice(-40))); } catch { /* it lasts as long as the page is open */ } };
  const near = () => log.scrollHeight - log.scrollTop - log.clientHeight < 90, down = () => { log.scrollTop = log.scrollHeight; };
  const narrow = () => matchMedia('(max-width: 600px)').matches;

  /** A few marks of Markdown, set as text and never as markup. */
  function words(into, text) {
    into.replaceChildren(); let list = null;
    for (const raw of text.split('\n')) {
      const row = raw.trim(); if (!row) { list = null; continue; }
      const item = /^[-*•]\s+|^\d+[.)]\s+/.exec(row), el = document.createElement(item ? 'li' : 'p');
      row.slice(item ? item[0].length : 0).replace(/^#+\s*/, '').split(/(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/).forEach(s => {
        const b = /^\*\*(.+)\*\*$/.exec(s), i = /^[*_](.+)[*_]$/.exec(s);
        if (b || i) { const t = document.createElement(b ? 'b' : 'i'); t.textContent = (b || i)[1]; el.append(t); } else el.append(s);
      });
      if (item) { if (!list) { list = document.createElement('ul'); into.append(list); } list.append(el); } else { list = null; into.append(el); }
    }
  }
  function draw(t) {
    const el = document.createElement('div');
    if (t.role === 'you') { el.className = 'mine'; el.textContent = t.text; log.append(el); down(); return null; }
    el.className = 'theirs';
    const steps = document.createElement('div'), card = document.createElement('div'), body = document.createElement('div');
    body.className = 'theirs'; el.append(steps, card, body); log.append(el);
    for (const d of t.did || []) step(steps, d);
    if (t.card) drawCard(card, t.card, null);
    words(body, t.text || ''); down();
    return { steps, card, body };
  }
  function step(into, name) { const d = document.createElement('div'); d.className = 'did'; d.textContent = DOING[name] || 'Looked something up'; if (into.lastChild?.textContent === d.textContent) return into.lastChild; into.append(d); return d; }

  // ---------- Claude, when this page may ask it
  const MANNER = `You are in a narrow chat pane on a practice page, with the game in a frame beside you. Answer in plain, short prose: at most 110 words, no headings, no tables. A few **bold** words are fine. When you propose plans a card with the figures appears above your words, so do not repeat its numbers. Use one to three tool calls in a turn and then answer. The sitting is already open, so call sit_down only after a month has been sealed. Never invent figures.`;
  function thread() {
    const past = talk.slice(0, -1).slice(-14), now = talk[talk.length - 1], out = [];
    past.forEach((t, i) => {
      if (t.role === 'you') out.push({ role: 'user', content: t.text });
      else { out.push({ role: 'assistant', content: t.text || '(nothing said)' }); if (t.facts && i >= past.length - 4) out.push({ role: 'user', content: `<what_your_tools_said>\n${t.facts}\n</what_your_tools_said>` }); }
    });
    out.push({ role: 'user', content: now.text });
    const head = `${instructions}\n\n${MANNER}${opening ? `\n\n<sit_down_when_this_talk_began>\n${opening}\n</sit_down_when_this_talk_began>` : ''}`;
    // the talk opens with a user's turn that carries the instructions, and turns of the same speaker are joined
    const all = [{ role: 'user', content: head }, ...out], joined = [];
    for (const m of all) { const l = joined[joined.length - 1]; if (l && l.role === m.role) l.content += `\n\n${m.content}`; else joined.push({ ...m }); }
    return joined;
  }
  async function askClaude(t, on) {
    const facts = [];
    const hands = tools.map(q => ({
      name: q.name, description: q.description.slice(0, 1000), inputSchema: q.inputSchema,
      execute: async args => {
        const d = on.step(q.name); t.did.push(q.name);
        try {
          const r = await call(q.name, args || {}); if (r.card) { t.card = r.card; on.card(r.card); }
          facts.push(`${q.name} ${JSON.stringify(args || {})}: ${r.text.slice(0, 3500)}`);
          return r.text.slice(0, 30000);
        } finally { d.classList.remove('now'); }
      },
    }));
    stop = new AbortController();
    const r = await sample(thread(), { tools: hands, signal: stop.signal, modelTier: 'default', cache: false, onText: ({ text }) => on.text(text) });
    t.facts = facts.join('\n').slice(0, 9000); t.text = r.text;
  }

  let kept = '';
  async function said(text) {
    text = text.trim(); if (!text) return; if (busy) { kept = text; return; }
    busy = true; $('send').disabled = true; chips([]);
    talk.push({ role: 'you', text }); draw(talk[talk.length - 1]);
    const t = { role: 'them', text: '', did: [], card: null }, el = draw(t);
    const wait = document.createElement('div'); wait.className = 'did now'; wait.textContent = 'Thinking'; el.steps.append(wait);
    const on = {
      step: name => { wait.remove(); const d = step(el.steps, name); d.classList.add('now'); down(); return d; },
      card: c => { el.card.replaceChildren(); drawCard(el.card, c); },
      text: s => { if (!s) return; wait.remove(); const low = near(); words(el.body, s); if (low) down(); },
    };
    try {
      await opened;
      if (sample) {
        if (!opening) opening = (await call('sit_down')).text;
        await askClaude(t, on);
      } else Object.assign(t, await window.practiceScript(text, async (name, args) => { const d = on.step(name); t.did.push(name); try { const r = await call(name, args); if (r.card) { t.card = r.card; on.card(r.card); } return r.data || r.text; } finally { d.classList.remove('now'); } }));
      on.text(t.text);
    } catch (e) {
      const code = e && e.code, why = code === 'not_granted' ? 'Claude was not allowed to answer here, so the short script answers from now on. Say it once more.' : code === 'rate_limited' ? 'Claude needs a short rest. Try again in a minute.' : `That did not work: ${String(e?.message || e).slice(0, 200)}`;
      if (code === 'not_granted') { sample = null; who(); }
      t.text = t.text || why; on.text(t.text);
    }
    if (t.did.includes('seal_orders')) opening = '';
    wait.remove(); talk.push(t); save(); busy = false; stop = null; $('send').disabled = false; suggest(t); down();
    if (kept) { const next = kept; kept = ''; said(next); }
  }

  // ---------- what one might say
  function chips(list) { $('chips').replaceChildren(...list.map(s => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.onclick = () => said(s); return b; })); }
  function suggest(t) {
    if (!t) return chips(['Just the big question', 'Walk me through it', 'Take the month for me', 'Freestyle: what should worry me?']);
    if (t.did.includes('propose')) return chips(['Which would you take?', 'Do plan A', 'Hear the officers argue it out', 'Do the rest and seal it']);
    if (t.did.includes('seal_orders')) return chips(['What happened?', 'Just the big question', 'Walk me through it']);
    chips(['Go on', 'Do the rest', 'What if we saved every crown?', 'Seal it']);
  }
  const who = () => { $('who').textContent = sample ? 'Claude' : 'a script, not Claude'; };

  $('say').onsubmit = e => { e.preventDefault(); const w = $('words'), s = w.value; if (busy || !s.trim()) return; w.value = ''; w.style.height = ''; said(s); };
  $('words').oninput = e => { e.target.style.height = 'auto'; e.target.style.height = `${e.target.scrollHeight}px`; };
  $('words').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('say').requestSubmit(); } };
  $('fresh').onclick = () => { stop?.abort(); talk = []; opening = ''; try { localStorage.removeItem(KEEP); } catch { /* nothing kept */ } game.contentWindow.postMessage({ method: 'practice/fresh' }, '*'); log.replaceChildren(); cards.clear(); greet(); };
  for (const k of ['chat', 'game']) $(`tab-${k}`).onclick = () => { document.body.classList.toggle('on-game', k === 'game'); for (const q of ['chat', 'game']) $(`tab-${q}`).setAttribute('aria-pressed', String(q === k)); if (k === 'game') $('tab-game').querySelector('i').hidden = true; };

  function greet() {
    const el = document.createElement('div'); el.className = 'note';
    el.textContent = 'This is a practice chronicle of its own. You are the captain of House Brackwater, in the third month, and this is your squire. The chat and the game share one table: say what you want here, or say it or click it there. How shall we play the month?';
    log.append(el); suggest(null);
  }
  greet(); talk.forEach(draw); if (talk.length) suggest(talk[talk.length - 1]);

  (async () => {
    await opened;
    const init = await rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'practice', version: '1' } }); instructions = init.instructions || '';
    tools = (await rpc('tools/list')).tools.filter(t => !QUIET.includes(t.name));
  })();
  (async () => { who(); const s = window.claude?.use ? await window.claude.use('sample') : null; if (s) { sample = s; who(); } })();
}
