// The card an assistant's chat draws when plans are compared: how crowns and food run over the months under each plan,
// one plan to look at closely, and a button to take it. It is one page with nothing to fetch, shown by any client that
// speaks MCP Apps (https://modelcontextprotocol.io/extensions/apps). A client that does not still gets the numbers as text.

export const CARD_URI = 'ui://lewilyn/plans';
export const CARD_MIME = 'text/html;profile=mcp-app';

const STYLE = `
:root { color-scheme: light dark; --a: #2456cc; --b: #c27c0c; --c: #9a3fa0;
  --ink: var(--color-text-primary, light-dark(#151a28, #eceee4)); --soft: var(--color-text-secondary, light-dark(#56607a, #a8b0c0));
  --line: var(--color-border-tertiary, light-dark(#dfe3ea, #3a4050)); --bg: var(--color-background-primary, light-dark(#ffffff, #1f1e1d)); --bad: light-dark(#b3222a, #f0675b); }
:root[data-theme="light"] { color-scheme: light; }
:root[data-theme="dark"] { color-scheme: dark; --a: #5a8bf0; --b: #d08a12; --c: #c06ac8; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --a: #5a8bf0; --b: #d08a12; --c: #c06ac8; } }
* { box-sizing: border-box; }
body { margin: 0; padding: 14px 16px 16px; background: var(--bg); color: var(--ink); font: 14px/1.45 var(--font-sans, system-ui, sans-serif); }
h1 { margin: 0 0 12px; font-size: 16px; line-height: 1.3; font-weight: 600; text-wrap: balance; }
.charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px 20px; }
figure { margin: 0; min-width: 0; position: relative; }
figcaption { font-size: 12px; color: var(--soft); margin-bottom: 2px; }
svg { display: block; width: 100%; height: auto; overflow: visible; }
svg text { fill: var(--soft); font-size: 11px; font-variant-numeric: tabular-nums; }
svg .end { fill: var(--ink); font-weight: 600; }
.grid { stroke: var(--line); stroke-width: 1; }
.now { fill: none; stroke: var(--soft); stroke-width: 1.5; stroke-dasharray: 6 4; }
.run { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; transition: opacity .15s; }
.dim { opacity: .28; }
.tip { position: absolute; top: 18px; pointer-events: none; padding: 6px 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--bg); font-size: 12px; line-height: 1.5; white-space: nowrap; font-variant-numeric: tabular-nums; }
.key { display: inline-block; width: 10px; height: 3px; border-radius: 2px; margin-right: 6px; vertical-align: 3px; }
.seg { display: flex; margin: 14px 0 10px; border: 1px solid var(--line); border-radius: var(--border-radius-md, 8px); overflow: hidden; }
.seg button { flex: 1; min-height: 44px; min-width: 0; padding: 6px 10px; border: 0; border-left: 1px solid var(--line); background: none; color: var(--soft); font: inherit; font-weight: 600; cursor: pointer; overflow-wrap: anywhere; }
.seg button:first-child { border-left: 0; }
.seg button[aria-pressed="true"] { color: var(--ink); background: color-mix(in srgb, var(--ink) 8%, transparent); }
.said { margin: 0 0 8px; } .said b { font-weight: 600; }
ul { margin: 0 0 12px; padding: 0; list-style: none; color: var(--soft); font-size: 13px; }
.bad { color: var(--bad); }
.acts { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.take { min-height: 44px; padding: 0 18px; border: 0; border-radius: var(--border-radius-md, 8px); background: var(--ink); color: var(--bg); font: inherit; font-weight: 600; cursor: pointer; }
.take:disabled { opacity: .5; cursor: default; }
button:focus-visible, summary:focus-visible { outline: 2px solid var(--a); outline-offset: 2px; }
details { font-size: 12px; color: var(--soft); margin-top: 12px; } summary { cursor: pointer; }
table { border-collapse: collapse; width: 100%; margin-top: 6px; font-variant-numeric: tabular-nums; } th, td { text-align: right; padding: 3px 6px; border-top: 1px solid var(--line); font-weight: 400; } th:first-child { text-align: left; }
`;

// Plain script, on purpose: it is sent as text, and runs in the client's own frame.
const SCRIPT = String.raw`
var id = 0, wait = {}, data = null, at = 0, busy = false, done = '';
function send(m) { parent.postMessage(Object.assign({ jsonrpc: '2.0' }, m), '*'); }
function ask(method, params) { return new Promise(function (ok, no) { var n = ++id; wait[n] = { ok: ok, no: no }; send({ id: n, method: method, params: params }); }); }
function tell(method, params) { send({ method: method, params: params || {} }); }
function theme(c) {
  if (!c) return; if (c.theme) document.documentElement.dataset.theme = c.theme;
  var v = c.styles && c.styles.variables; if (v) for (var k in v) if (v[k]) document.documentElement.style.setProperty(k, v[k]);
  var f = c.styles && c.styles.css && c.styles.css.fonts; if (f && !document.getElementById('f')) { var s = document.createElement('style'); s.id = 'f'; s.textContent = f; document.head.appendChild(s); }
}
addEventListener('message', function (e) {
  if (e.source !== parent) return; var m = e.data; if (!m || m.jsonrpc !== '2.0') return;
  if (m.id !== undefined && !m.method) { var w = wait[m.id]; delete wait[m.id]; if (w) m.error ? w.no(m.error) : w.ok(m.result); return; }
  if (m.method === 'ui/notifications/tool-result') read(m.params);
  else if (m.method === 'ui/notifications/host-context-changed') theme(m.params);
  else if (m.id !== undefined) send({ id: m.id, result: {} });
});
function read(r) {
  var d = r && r.structuredContent; if (!d) { try { d = JSON.parse(r.content[0].text); } catch (e) { return; } }
  if (!d || d.card !== 'plans') return; data = d; done = d.taken || ''; at = 0; draw();
}
function el(tag, attrs, kids) {
  var svg = /^(svg|g|path|line|text|circle|rect)$/.test(tag), n = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (var k in attrs || {}) { if (k === 'on') for (var ev in attrs.on) n.addEventListener(ev, attrs.on[ev]); else if (attrs[k] !== undefined && attrs[k] !== false) n.setAttribute(k, attrs[k]); }
  (Array.isArray(kids) ? kids : kids === undefined ? [] : [kids]).forEach(function (c) { n.append(c); }); return n;
}
var HUE = ['var(--a)', 'var(--b)', 'var(--c)'];
function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
function steps(lo, hi) { var raw = (hi - lo) / 3 || 1, p = Math.pow(10, Math.floor(Math.log10(raw))), s = [1, 2, 2.5, 5, 10].map(function (x) { return x * p; }).filter(function (x) { return x >= raw; })[0]; var out = []; for (var v = Math.floor(lo / s) * s; v < hi + s * 0.999; v += s) out.push(v); return out; }
function chart(key, name) {
  var W = 320, H = 150, L = 44, R = 26, T = 8, B = 20, rows = data.plans.map(function (p) { return p[key]; }), base = data.as_it_stands[key], all = rows.concat([base]).reduce(function (a, b) { return a.concat(b); }, []);
  var ticks = steps(Math.min(0, Math.min.apply(0, all)), Math.max.apply(0, all)), lo = ticks[0], hi = ticks[ticks.length - 1], n = data.months.length;
  var X = function (i) { return L + i * (W - L - R) / (n - 1); }, Y = function (v) { return T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1)); }, line = function (r) { return r.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' '); };
  var s = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': name + ' by month under each plan' });
  ticks.forEach(function (v) { s.append(el('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'grid' }), el('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, fmt(v))); });
  [0, Math.floor((n - 1) / 2), n - 1].forEach(function (i, k) { s.append(el('text', { x: X(i), y: H - 4, 'text-anchor': k === 0 ? 'start' : k === 1 ? 'middle' : 'end' }, data.months[i])); });
  s.append(el('path', { d: line(base), class: 'now' }));
  var ends = [];
  rows.map(function (r, i) { return i; }).sort(function (a, b) { return (a === at ? 1 : 0) - (b === at ? 1 : 0); }).forEach(function (i) {
    s.append(el('path', { d: line(rows[i]), class: 'run' + (i === at ? '' : ' dim'), style: 'stroke:' + HUE[i] }), el('circle', { cx: X(n - 1), cy: Y(rows[i][n - 1]), r: 4, style: 'fill:' + HUE[i] + ';stroke:var(--bg);stroke-width:2', class: i === at ? '' : 'dim' }));
    ends.push({ i: i, y: Y(rows[i][n - 1]) });
  });
  ends.sort(function (a, b) { return a.i === at ? -1 : b.i === at ? 1 : 0; }); var put = [];
  if (data.plans[0].key) ends.forEach(function (e) { if (put.every(function (y) { return Math.abs(y - e.y) >= 12; })) { put.push(e.y); s.append(el('text', { x: X(n - 1) + 9, y: e.y + 4, class: 'end' }, data.plans[e.i].key)); } });
  var cross = el('line', { y1: T, y2: H - B, class: 'grid', style: 'visibility:hidden' }), tip = el('div', { class: 'tip', hidden: '' }); s.append(cross);
  var fig = el('figure', {}, [el('figcaption', {}, name), s, tip]);
  var move = function (e) {
    var b = s.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - b.left) / b.width * W - L) / ((W - L - R) / (n - 1)))));
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.style.visibility = 'visible'; tip.hidden = false; tip.replaceChildren(el('div', {}, data.months[i]));
    data.plans.forEach(function (p, k) { tip.append(el('div', {}, [el('span', { class: 'key', style: 'background:' + HUE[k] }), (p.key ? p.key + '  ' : p.name + '  ') + fmt(p[key][i])])); });
    tip.append(el('div', {}, [el('span', { class: 'key', style: 'background:var(--soft)' }), 'As it stands  ' + fmt(base[i])]));
    var x = X(i) / W * b.width; tip.style.left = x > b.width / 2 ? '' : x + 10 + 'px'; tip.style.right = x > b.width / 2 ? b.width - x + 10 + 'px' : '';
  };
  s.addEventListener('pointermove', move); s.addEventListener('pointerdown', move); s.addEventListener('pointerleave', function () { tip.hidden = true; cross.style.visibility = 'hidden'; });
  return fig;
}
function take() {
  var p = data.plans[at]; if (busy || done === p.key) return; busy = true; draw();
  ask('tools/call', { name: 'decide', arguments: { plan: p.key } }).then(function (r) {
    busy = false; if (r && r.isError) { note = r.content && r.content[0] ? r.content[0].text : 'That could not be done.'; draw(); return; }
    note = ''; done = p.key; draw();
    ask('ui/message', { role: 'user', content: [{ type: 'text', text: 'I took plan ' + p.key + ', ' + p.name + ', on the card. Its orders are on the desk. Go on.' }] }).catch(function () {});
  }, function (e) { busy = false; note = (e && e.message) || 'That could not be done here. Tell the assistant which plan you want.'; draw(); });
}
var note = '';
function draw() {
  var p = data.plans[at], root = document.getElementById('root'), many = data.plans.length > 1; root.replaceChildren();
  if (data.question) root.append(el('h1', {}, data.question));
  root.append(el('div', { class: 'charts' }, [chart('crowns', 'Crowns in the treasury'), chart('food', 'Food in the granaries')]));
  if (many) root.append(el('div', { class: 'seg', role: 'group', 'aria-label': 'Plans' }, data.plans.map(function (q, i) { return el('button', { type: 'button', 'aria-pressed': i === at ? 'true' : 'false', on: { click: function () { at = i; note = ''; draw(); } } }, [el('span', { class: 'key', style: 'background:' + HUE[i] }), (q.key ? q.key + '. ' : '') + q.name]); })));
  if (p.line) root.append(el('p', { class: 'said', style: many ? '' : 'margin-top:12px' }, p.speaker ? [el('b', {}, p.speaker + ': '), p.line] : p.line));
  var ls = (p.changes || []).slice(0, 4).map(function (t) { return el('li', {}, t); }).concat((p.trouble || []).slice(0, 2).map(function (t) { return el('li', { class: 'bad' }, t.text); }));
  if (ls.length) root.append(el('ul', { style: p.line || many ? '' : 'margin-top:12px' }, ls));
  if (p.key) root.append(el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'take', disabled: busy || done === p.key ? '' : undefined, on: { click: take } }, done === p.key ? 'On the desk' : busy ? 'Writing…' : 'Take plan ' + p.key), el('span', { class: note ? 'bad' : '', role: 'status' }, note)]));
  var head = el('tr', {}, [el('th', {}, 'Crowns / food')].concat(data.months.map(function (m) { return el('th', { scope: 'col' }, m); })));
  var row = function (n, r) { return el('tr', {}, [el('th', { scope: 'row' }, n)].concat(r.crowns.map(function (v, i) { return el('td', {}, [fmt(v), el('br'), fmt(r.food[i])]); }))); };
  root.append(el('details', { on: { toggle: size } }, [el('summary', {}, 'The numbers'), el('table', {}, [head].concat(data.plans.map(function (q) { return row(q.key || q.name, q); }), [row('As it stands', data.as_it_stands)]))]));
  size();
}
var last = 0;
function size() { requestAnimationFrame(function () { var h = Math.ceil(document.body.getBoundingClientRect().height); if (h !== last) { last = h; tell('ui/notifications/size-changed', { width: document.documentElement.clientWidth, height: h }); } }); }
new ResizeObserver(size).observe(document.body);
ask('ui/initialize', { protocolVersion: '2026-01-26', appCapabilities: {}, appInfo: { name: 'lewilyn-plans', version: '1' }, clientInfo: { name: 'lewilyn-plans', version: '1' } }).then(function (r) { theme(r && r.hostContext); tell('ui/notifications/initialized'); }, function () {});
`;

export const CARD_HTML = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Plans</title><style>${STYLE}</style></head>
<body><div id="root"></div><script>${SCRIPT}</script></body></html>`;
