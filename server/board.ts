// The board: what the council lays on the table inside the chat itself. One small page, handed to an assistant's
// client as an MCP App (the ui:// resource below). It draws what the draw tool sends: the months ahead as charts,
// a decision as cards to choose from, the month's five beats, the desk, or the courier's month at a glance.
// It talks to the chat by postMessage only, loads nothing from anywhere, and a client that cannot show it
// simply gets the same numbers as text.

export const BOARD_URI = 'ui://lewilyn/board.html';
export const BOARD_MIME = 'text/html;profile=mcp-app';

export const BOARD_HTML = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Realm of Lewilyn</title>
<style>
  :root {
    color-scheme: light;
    --surface: #ffffff; --plane: #f6f3ea; --ink: #191919; --ink2: #666666; --grid: #e7e7e7; --axis: #c2c2c2; --ring: rgba(11,11,11,.12);
    --s1: #257de0; --s2: #f47230; --s3: #00b894; --s4: #f2a600;
    --good: #0aac23; --goodtext: #006c10; --crit: #dc3c3d; --warn: #fbb315;
    --gold: #b97f0a; --goldbg: #fff2c7; --lead: #151a28;
    --serif: Georgia, "Iowan Old Style", "Times New Roman", serif;
    --sans: var(--font-sans, system-ui, -apple-system, "Segoe UI", sans-serif);
  }
  :root[data-theme="dark"] {
    color-scheme: dark;
    --surface: #191919; --plane: #0b0b0b; --ink: #efefef; --ink2: #9c9c9c; --grid: #303030; --axis: #474747; --ring: rgba(255,255,255,.12);
    --s1: #338ced; --s2: #e76624; --s3: #00a888; --s4: #d28e05;
    --good: #0aac23; --goodtext: #53c556; --crit: #eb6263; --warn: #fbb315;
    --gold: #f7d774; --goldbg: #2a2413; --lead: #efefef;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: transparent; }
  body { font: 14px/1.45 var(--sans); color: var(--ink); padding: 2px; }
  .board { background: var(--surface); border: 1px solid var(--ring); border-top: 3px solid var(--gold); border-radius: 10px; padding: 14px 16px 12px; max-width: 760px; }
  .eyebrow { font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: var(--ink2); font-weight: 600; }
  h1 { font: 600 20px/1.2 var(--serif); margin: 2px 0 2px; }
  h2 { font: 600 15px/1.25 var(--serif); margin: 0; }
  .sub { color: var(--ink2); margin: 0 0 10px; }
  .wait { color: var(--ink2); padding: 8px 2px; }
  .chart { margin-top: 12px; }
  .chart-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
  .legend { display: flex; gap: 14px; flex-wrap: wrap; color: var(--ink2); font-size: 12.5px; margin: 4px 0 2px; }
  .key { display: inline-flex; align-items: center; gap: 6px; }
  .key i { width: 16px; height: 0; border-top: 2px solid; display: inline-block; }
  .key i.dash { border-top: 1.5px dashed; }
  svg { display: block; width: 100%; height: auto; overflow: visible; }
  svg text { font: 11.5px var(--sans); fill: var(--ink2); }
  svg text.val { fill: var(--ink); font-weight: 600; }
  .plot { position: relative; }
  .tip { position: absolute; pointer-events: none; background: var(--surface); border: 1px solid var(--ring); border-radius: 8px; box-shadow: 0 6px 18px rgba(0,0,0,.14); padding: 7px 9px; font-size: 12.5px; min-width: 130px; display: none; z-index: 2; }
  .tip b { display: block; margin-bottom: 3px; }
  .tip .row { display: flex; align-items: center; gap: 6px; color: var(--ink2); white-space: nowrap; }
  .tip .row strong { color: var(--ink); margin-left: auto; padding-left: 10px; }
  .tip .row i { width: 12px; border-top: 2px solid; }
  .tip .row i.dash { border-top: 1.5px dashed; }
  details { margin-top: 6px; color: var(--ink2); font-size: 12.5px; }
  summary { cursor: pointer; }
  table { border-collapse: collapse; margin-top: 6px; width: 100%; font-size: 12.5px; }
  th, td { text-align: right; padding: 3px 8px; border-bottom: 1px solid var(--grid); color: var(--ink); font-variant-numeric: tabular-nums; }
  th:first-child, td:first-child { text-align: left; }
  th { color: var(--ink2); font-weight: 600; }
  ul.notes { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 5px; }
  ul.notes li { display: flex; gap: 8px; align-items: flex-start; }
  .ico { flex: 0 0 auto; width: 16px; height: 16px; border-radius: 50%; display: inline-grid; place-items: center; font: 700 11px/1 var(--sans); color: #fff; margin-top: 2px; }
  .ico.bad { background: var(--crit); } .ico.good { background: var(--good); } .ico.info { background: var(--ink2); }
  .lbl { font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; margin-right: 4px; }
  .lbl.bad { color: var(--crit); } .lbl.good { color: var(--goodtext); }
  .decision { border-top: 1px solid var(--grid); padding-top: 12px; margin-top: 12px; }
  .decision:first-of-type { border-top: 0; margin-top: 6px; padding-top: 0; }
  .yours { color: var(--ink2); margin: 2px 0 8px; font-size: 13px; }
  .opt { border: 1px solid var(--ring); border-radius: 8px; padding: 9px 11px; margin-top: 7px; display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; align-items: start; }
  .opt.pick { border-color: var(--gold); background: var(--goldbg); }
  .opt.chosen { outline: 2px solid var(--gold); }
  .opt b { font: 600 14.5px/1.3 var(--serif); }
  .opt .who { color: var(--ink2); font-size: 12px; text-transform: uppercase; letter-spacing: .06em; }
  .opt p { margin: 2px 0 0; grid-column: 1; }
  .opt ul.notes { margin-top: 5px; grid-column: 1; font-size: 13px; }
  .tag { display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; border: 1px solid currentColor; border-radius: 99px; padding: 0 7px; margin-left: 6px; vertical-align: 2px; }
  .tag.venture { color: var(--crit); } .tag.council { color: var(--gold); }
  button { font: 600 13px var(--sans); border-radius: 7px; border: 1px solid var(--lead); background: var(--surface); color: var(--ink); padding: 6px 12px; cursor: pointer; grid-row: 1 / span 2; grid-column: 2; white-space: nowrap; }
  .opt.pick button { background: var(--gold); border-color: var(--gold); color: #191919; }
  button:hover { filter: brightness(.96); } button:disabled { opacity: .55; cursor: default; }
  button.plain { grid-row: auto; grid-column: auto; margin-top: 8px; border-color: var(--axis); color: var(--ink2); }
  ol.beats { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 0; }
  ol.beats li { display: grid; grid-template-columns: 26px 1fr; gap: 10px; padding: 7px 0; position: relative; }
  ol.beats li + li::before { content: ""; position: absolute; left: 12px; top: -9px; height: 18px; border-left: 2px solid var(--grid); }
  .dot { width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--axis); display: grid; place-items: center; font: 700 12px var(--sans); color: var(--ink2); background: var(--surface); position: relative; z-index: 1; }
  li.taken .dot { background: var(--good); border-color: var(--good); color: #fff; }
  li.hand .dot { border-color: var(--gold); background: var(--goldbg); color: var(--ink); }
  .beat-n { font: 600 14.5px/1.2 var(--serif); } .beat-a { color: var(--ink2); font-size: 12.5px; margin-left: 6px; }
  .beat-g { color: var(--ink2); font-size: 13px; }
  .group { margin-top: 10px; } .group h2 { margin-bottom: 3px; }
  .group ul { margin: 0; padding-left: 18px; } .group li { margin: 1px 0; }
  .book { margin-top: 10px; padding: 8px 10px; border-left: 3px solid var(--gold); background: var(--plane); border-radius: 0 6px 6px 0; font: italic 13.5px/1.45 var(--serif); }
  .book span { display: block; font: 600 11px var(--sans); letter-spacing: .1em; text-transform: uppercase; color: var(--ink2); margin-bottom: 2px; }
  .foot { color: var(--ink2); font-size: 12px; margin-top: 10px; }
</style>
</head>
<body>
<div class="board" id="root"><div class="eyebrow">The Realm of Lewilyn</div><div class="wait">The council is laying out the table…</div></div>
<script>
(function () {
  'use strict';
  var root = document.getElementById('root'), nextId = 1, waiting = {}, canMessage = true;
  function post(msg) { try { window.parent.postMessage(msg, '*'); } catch (e) { /* no host */ } }
  function request(method, params) { var id = nextId++; post({ jsonrpc: '2.0', id: id, method: method, params: params || {} }); return new Promise(function (ok, no) { waiting[id] = [ok, no]; setTimeout(function () { if (waiting[id]) { delete waiting[id]; no(new Error('no answer')); } }, 15000); }); }
  function notify(method, params) { post({ jsonrpc: '2.0', method: method, params: params || {} }); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; }
  function svg(tag, attrs) { var e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function theme(t) { if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t); }
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) theme('dark');
  function vars(v) { if (!v) return; for (var k in v) if (k === '--font-sans' && v[k]) document.documentElement.style.setProperty(k, v[k]); }

  window.addEventListener('message', function (ev) {
    var m = ev.data; if (!m || m.jsonrpc !== '2.0') return;
    if (m.id !== undefined && (m.result !== undefined || m.error !== undefined) && waiting[m.id]) { var w = waiting[m.id]; delete waiting[m.id]; if (m.error) w[1](new Error(m.error.message || 'refused')); else w[0](m.result); return; }
    if (m.method === 'ui/notifications/tool-result') show(m.params);
    else if (m.method === 'ui/notifications/host-context-changed') { if (m.params) { theme(m.params.theme); vars(m.params.styles && m.params.styles.variables); } }
    else if (m.method === 'ui/notifications/tool-cancelled') { root.textContent = ''; root.appendChild(el('div', 'wait', 'Nothing was laid out.')); }
    else if (m.method === 'ui/resource-teardown' && m.id !== undefined) post({ jsonrpc: '2.0', id: m.id, result: {} });
    else if (m.method === 'ping' && m.id !== undefined) post({ jsonrpc: '2.0', id: m.id, result: {} });
  });

  function resize() { notify('ui/notifications/size-changed', { height: Math.ceil(document.documentElement.getBoundingClientRect().height) }); }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(document.documentElement);

  request('ui/initialize', { protocolVersion: '2026-01-26', appInfo: { name: 'lewilyn-board', version: '1.0.0' }, appCapabilities: {} }).then(function (r) {
    var c = (r && r.hostContext) || {}; theme(c.theme); vars(c.styles && c.styles.variables);
    notify('ui/notifications/initialized', {});
    resize();
  }, function () { /* shown outside a chat: the board waits for data it will not get */ });

  function say(text, btn) {
    if (!canMessage) return;
    if (btn) btn.disabled = true;
    request('ui/message', { role: 'user', content: [{ type: 'text', text: text }] }).catch(function () { if (btn) { btn.disabled = false; btn.textContent = 'Say it in the chat'; } });
  }

  function show(res) {
    var data = res && res.structuredContent;
    if (!data && res && res.content) { for (var i = 0; i < res.content.length; i++) { try { data = JSON.parse(res.content[i].text); break; } catch (e) { /* words */ } } }
    var b = data && data.board;
    root.textContent = '';
    root.appendChild(el('div', 'eyebrow', (b && b.eyebrow) || 'The Realm of Lewilyn'));
    if (!b) { root.appendChild(el('div', 'wait', 'There is nothing to lay out.')); resize(); return; }
    if (b.title) root.appendChild(el('h1', '', b.title));
    if (b.sub) root.appendChild(el('p', 'sub', b.sub));
    if (b.kind === 'months') months(b); else if (b.kind === 'decisions') decisions(b); else if (b.kind === 'month') month(b); else if (b.kind === 'desk') desk(b); else if (b.kind === 'courier') courier(b);
    if (b.foot) root.appendChild(el('p', 'foot', b.foot));
    resize();
  }

  function notes(list, into) {
    if (!list || !list.length) return;
    var ul = el('ul', 'notes');
    list.forEach(function (n) {
      var tone = n.tone || 'info', li = el('li');
      li.appendChild(el('span', 'ico ' + tone, tone === 'bad' ? '!' : tone === 'good' ? '\u2713' : '\u2022'));
      var s = el('span');
      if (tone !== 'info') s.appendChild(el('span', 'lbl ' + tone, tone === 'bad' ? 'Trouble' : 'Good'));
      s.appendChild(document.createTextNode(n.text));
      li.appendChild(s); ul.appendChild(li);
    });
    (into || root).appendChild(ul);
  }

  // ---------------------------------------------------------------- charts: lines over months, one axis, a crosshair that reads every line
  var SERIES = ['--s1', '--s2', '--s3', '--s4'];
  function ticks(lo, hi) {
    var span = hi - lo || 1, raw = span / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p, step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p, out = [];
    for (var v = Math.floor(lo / step) * step; v <= hi + step * 0.001; v += step) out.push(Math.round(v * 1000) / 1000);
    return out;
  }
  function chart(c) {
    var wrap = el('section', 'chart'), head = el('div', 'chart-head');
    head.appendChild(el('h2', '', c.title)); wrap.appendChild(head);
    var series = (c.series || []).slice(0, 5), solid = 0;
    series.forEach(function (s) { s.color = s.dashed ? 'var(--ink2)' : 'var(' + SERIES[Math.min(solid++, SERIES.length - 1)] + ')'; });
    if (series.length > 1) {
      var lg = el('div', 'legend');
      series.forEach(function (s) { var k = el('span', 'key'), i = el('i', s.dashed ? 'dash' : ''); i.style.borderTopColor = s.color; k.appendChild(i); k.appendChild(document.createTextNode(s.name)); lg.appendChild(k); });
      wrap.appendChild(lg);
    }
    var W = 720, H = 220, L = 52, R = 64, T = 12, B = 26, n = c.months.length;
    var all = []; series.forEach(function (s) { s.values.forEach(function (v) { all.push(v); }); });
    var lo = Math.min(0, Math.min.apply(null, all)), hi = Math.max.apply(null, all); if (hi <= lo) hi = lo + 1;
    var tk = ticks(lo, hi); lo = Math.min(lo, tk[0]); hi = Math.max(hi, tk[tk.length - 1]);
    var x = function (i) { return L + (n > 1 ? i * (W - L - R) / (n - 1) : 0); }, y = function (v) { return T + (H - T - B) * (1 - (v - lo) / (hi - lo)); };
    var plot = el('div', 'plot'), s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': c.title + ', by month' });
    tk.forEach(function (v) {
      s.appendChild(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? 'var(--axis)' : 'var(--grid)', 'stroke-width': 1 }));
      var t = svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }); t.textContent = Math.abs(hi) >= 10000 && v ? (v / 1000) + 'K' : fmt(v); s.appendChild(t);
    });
    c.months.forEach(function (m, i) { var t = svg('text', { x: x(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }); t.textContent = m; s.appendChild(t); });
    (c.marks || []).forEach(function (m) { if (m.month >= 0 && m.month < n) s.appendChild(svg('line', { x1: x(m.month), x2: x(m.month), y1: T, y2: H - B, stroke: 'var(--crit)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' })); });
    var ends = [];
    series.forEach(function (sr) {
      var d = sr.values.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' ');
      s.appendChild(svg('path', { d: d, fill: 'none', stroke: sr.color, 'stroke-width': sr.dashed ? 1.5 : 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': sr.dashed ? '6 4' : '' }));
      var last = sr.values.length - 1;
      if (!sr.dashed) s.appendChild(svg('circle', { cx: x(last), cy: y(sr.values[last]), r: 4.5, fill: sr.color, stroke: 'var(--surface)', 'stroke-width': 2 }));
      ends.push({ y: y(sr.values[last]), v: sr.values[last] });
    });
    // a number at the end of each line, only where the ends sit apart
    var apart = ends.every(function (a, i) { return ends.every(function (b, j) { return i === j || Math.abs(a.y - b.y) >= 14; }); });
    if (apart) ends.forEach(function (e) { var t = svg('text', { x: W - R + 10, y: e.y + 4, class: 'val' }); t.textContent = fmt(e.v); s.appendChild(t); });
    var hair = svg('line', { y1: T, y2: H - B, stroke: 'var(--axis)', 'stroke-width': 1, visibility: 'hidden' }); s.appendChild(hair);
    var hit = svg('rect', { x: L - 10, y: 0, width: W - L - R + 20, height: H, fill: 'transparent', tabindex: 0 }); s.appendChild(hit);
    plot.appendChild(s);
    var tip = el('div', 'tip'); plot.appendChild(tip);
    function at(i) {
      hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); hair.setAttribute('visibility', 'visible');
      tip.textContent = ''; tip.appendChild(el('b', '', c.months[i]));
      series.forEach(function (sr) { var r = el('div', 'row'), k = el('i', sr.dashed ? 'dash' : ''); k.style.borderTopColor = sr.color; r.appendChild(k); r.appendChild(document.createTextNode(sr.name)); r.appendChild(el('strong', '', fmt(sr.values[i]))); tip.appendChild(r); });
      (c.marks || []).forEach(function (m) { if (m.month === i) tip.appendChild(el('div', 'row', m.text)); });
      tip.style.display = 'block';
      var box = plot.getBoundingClientRect(), px = x(i) / W * box.width, left = px + 12; if (left + tip.offsetWidth > box.width) left = px - tip.offsetWidth - 12;
      tip.style.left = Math.max(0, left) + 'px'; tip.style.top = '8px';
    }
    function off() { hair.setAttribute('visibility', 'hidden'); tip.style.display = 'none'; }
    var cur = n - 1;
    hit.addEventListener('pointermove', function (e) { var box = s.getBoundingClientRect(), px = (e.clientX - box.left) / box.width * W; cur = Math.max(0, Math.min(n - 1, Math.round((px - L) / ((W - L - R) / Math.max(1, n - 1))))); at(cur); });
    hit.addEventListener('pointerleave', off); hit.addEventListener('blur', off); hit.addEventListener('focus', function () { at(cur); });
    hit.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') { cur = Math.max(0, cur - 1); at(cur); } else if (e.key === 'ArrowRight') { cur = Math.min(n - 1, cur + 1); at(cur); } });
    wrap.appendChild(plot);
    if ((c.marks || []).length) notes(c.marks.map(function (m) { return { tone: m.tone || 'bad', text: m.text }; }), wrap);
    var det = el('details'); det.appendChild(el('summary', '', 'The numbers'));
    var tb = el('table'), hr = el('tr'); hr.appendChild(el('th', '', c.unit ? 'In ' + c.unit : ''));
    c.months.forEach(function (m) { hr.appendChild(el('th', '', m)); }); tb.appendChild(hr);
    series.forEach(function (sr) { var tr = el('tr'); tr.appendChild(el('td', '', sr.name)); sr.values.forEach(function (v) { tr.appendChild(el('td', '', fmt(v))); }); tb.appendChild(tr); });
    det.appendChild(tb); det.addEventListener('toggle', resize); wrap.appendChild(det);
    root.appendChild(wrap);
  }

  function months(b) {
    (b.charts || []).forEach(chart);
    notes((b.trouble || []).map(function (t) { return { tone: 'bad', text: t }; }).concat((b.changes || []).map(function (t) { return { tone: 'info', text: t }; }), (b.good || []).map(function (t) { return { tone: 'good', text: t }; })));
  }

  function decisions(b) {
    (b.decisions || []).forEach(function (d) {
      var box = el('section', 'decision');
      box.appendChild(el('div', 'eyebrow', (d.urgent ? 'Urgent · ' : '') + (d.step || '') + (d.about ? ' · ' + d.about : '')));
      box.appendChild(el('h2', '', d.question));
      if (d.why) box.appendChild(el('p', 'yours', d.why));
      var cards = [];
      (d.options || []).forEach(function (o) {
        var card = el('div', 'opt' + (o.pick ? ' pick' : '')), t = el('b', '', o.title);
        if (o.pick) t.appendChild(el('span', 'tag council', 'The council\u2019s choice'));
        if (o.venture) t.appendChild(el('span', 'tag venture', 'A venture'));
        card.appendChild(t);
        var btn = el('button', '', 'Choose');
        btn.addEventListener('click', function () { cards.forEach(function (c) { c.classList.remove('chosen'); }); card.classList.add('chosen'); btn.textContent = 'Chosen'; say('On "' + d.question + '" I choose: ' + o.title + '. [option ' + o.option + ']', btn); });
        card.appendChild(btn);
        if (o.speaks) card.appendChild(el('span', 'who', o.speaks));
        if (o.why) card.appendChild(el('p', '', o.why));
        notes((o.ahead || []).map(function (t) { var bad = /^\(bad\) /.test(t), good = /^\(good\) /.test(t); return { tone: bad ? 'bad' : good ? 'good' : 'info', text: t.replace(/^\((bad|good)\) /, '') }; }), card);
        cards.push(card); box.appendChild(card);
      });
      var leave = el('button', 'plain', 'Leave it as it is');
      leave.addEventListener('click', function () { leave.textContent = 'Left as it is'; say('On "' + d.question + '": leave it as it is.', leave); });
      box.appendChild(leave);
      root.appendChild(box);
    });
  }

  function month(b) {
    if (b.book) { var bk = el('div', 'book'); bk.appendChild(el('span', '', 'The house book')); bk.appendChild(document.createTextNode(b.book)); root.appendChild(bk); }
    var ol = el('ol', 'beats');
    (b.beats || []).forEach(function (x, i) {
      var li = el('li', x.state === 'taken' ? 'taken' : x.state === 'in hand' ? 'hand' : '');
      li.appendChild(el('span', 'dot', x.state === 'taken' ? '\u2713' : String(i + 1)));
      var d = el('div'); d.appendChild(el('span', 'beat-n', x.name)); d.appendChild(el('span', 'beat-a', x.asks)); d.appendChild(el('div', 'beat-g', x.at_a_glance));
      li.appendChild(d); ol.appendChild(li);
    });
    root.appendChild(ol);
  }

  function desk(b) {
    (b.groups || []).forEach(function (gr) {
      var s = el('section', 'group'); s.appendChild(el('h2', '', gr.by));
      var ul = el('ul'); (gr.orders || []).forEach(function (o) { ul.appendChild(el('li', '', o)); }); s.appendChild(ul);
      notes((gr.warnings || []).map(function (t) { return { tone: 'bad', text: t }; }), s);
      root.appendChild(s);
    });
    if (!(b.groups || []).length) root.appendChild(el('p', 'wait', 'Nothing is written on the desk yet.'));
  }

  function courier(b) {
    notes((b.stops || []).map(function (s) { return { tone: s.tone || 'info', text: s.title + (s.line ? ': ' + s.line : '') }; }));
  }
})();
</script>
</body>
</html>
`;
