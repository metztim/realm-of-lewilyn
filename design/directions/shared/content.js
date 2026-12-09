// The game's own words for the in-game screens, shared by all three directions so that only the
// design differs. Each page marks where a piece goes with data-fill="name"; this script fills it in,
// and the direction's kit.js then draws the arms (<i class="arms" data-f>) and the maps.
(function () {
  const b = (label, cls) => `<button class="btn ${cls || ''}" type="button"><span>${label}</span></button>`;
  const pill = (label, cls) => `<span class="pill ${cls || ''}"><span>${label}</span></span>`;
  const H = {};

  H.topbar = `
    <div class="brand mk"><span class="t">The Realm of Lewilyn</span></div>
    <div class="top-item mk"><i class="arms" data-f="1" data-size="22"></i><b class="t">House Corvane</b></div>
    <div class="top-item mk"><b class="t">Frostwane, year 414</b><span class="t soft">turn 23</span></div>
    <div class="top-item mk mid"><b class="t">10,415 crowns</b></div>
    <div class="top-item mk wide"><b class="t">0 min at the desk</b></div>
    <div class="grow"></div>
    <div class="top-item mk courier"><b class="t">The courier rides tomorrow at 09:00 PM</b><span class="t soft wide">in 1 d 4 h · 0 of 1 sealed</span></div>
    ${b('Seal the orders', 'seal')}`;

  H.tabs = ['Report', 'Orders', 'Holdings', 'World', 'Heralds (1)', 'Letters', 'Almanac']
    .map((t, i) => `<button class="tab${i ? '' : ' on'}" type="button"><span>${t}</span></button>`).join('');

  H.reportbar = `${b('Earlier', 'small')}<span class="select"><span>Turn 22 · Deepfrost, year 413</span></span>${b('Later', 'small off')}<span class="grow"></span>${b('Play the month', 'small')}${b('Print', 'small')}${b('Turn packet', 'small')}`;

  H.report = `
    <header class="rp-head">
      <div class="rp-kicker">Turn report 22</div>
      <h2>House Corvane</h2>
      <div class="rp-date">Deepfrost, year 413 · about 3 min to read</div>
    </header>
    <nav class="rp-toc"><a>The reckoning of the year</a><a>The state of your position</a><a>Your characters</a><a>Forces in the field</a><a>Holdings and production</a><a>Sightings</a><a>Contests</a><a>The faction council</a><a>Deeds and renown</a><a>Tidings of the Realm</a></nav>
    <section>
      <h3>The reckoning of the year</h3>
      <p class="rp-lead">The year 413 is ended, and the heralds have gone round the hearths. 12 houses stand in the known world. Nobody wins the world; this is how the year will be remembered.</p>
      <div class="tblwrap"><table>
        <thead><tr><th>Reckoning</th><th>First</th><th>Second</th><th>Third</th><th>Your house</th></tr></thead>
        <tbody>
          <tr><td>Realm</td><td class="me">House Corvane (12,580)</td><td>House Pencroft (11,427)</td><td>House Aldous (8,661)</td><td>12,580 people under its banner, place 1 of 12</td></tr>
          <tr><td>Arms</td><td>House Pencroft (437)</td><td class="me">House Corvane (415)</td><td>House Halwick (258)</td><td>415 foes slain this year, place 2 of 12</td></tr>
          <tr><td>Deeds</td><td>House Pencroft (249)</td><td class="me">House Corvane (99)</td><td>House Branstan (85)</td><td>99 renown won this year, place 2 of 12</td></tr>
          <tr><td>Trade</td><td>House Pencroft (488)</td><td>House Wynter (462)</td><td></td><td>0 crowns earned at market this year, place 10 of 12</td></tr>
        </tbody>
      </table></div>
      <h4>The annals of 413</h4>
      <p>The heralds have closed The Midsummer Passage of Arms at Caer Vannoch. House Isenbury took the purse with 2 bouts won, ahead of House Halwick.</p>
    </section>
    <section>
      <h3>The state of your position</h3>
      <p>House Corvane of the Lantern Court. This report covers Deepfrost, year 413 (turn 22). Treasury: 10,415 crowns (+741 this month, of which 441 went on pay). Renown: 99, ranked 3 among the houses.</p>
      <div class="tblwrap"><table>
        <thead><tr><th>Holding</th><th>Kind</th><th>At</th><th>People</th><th>Walls</th><th>Garrison</th></tr></thead>
        <tbody>
          <tr><td class="me">Ashmouth</td><td>Town</td><td><a class="coord">36,31</a></td><td>3,608</td><td>3</td><td>728</td></tr>
          <tr><td class="me">Coldmoot</td><td>Village</td><td><a class="coord">33,33</a></td><td>1,912</td><td>1</td><td>140</td></tr>
          <tr><td class="me">Colddale</td><td>Hamlet</td><td><a class="coord">40,32</a></td><td>504</td><td>0</td><td>0</td></tr>
        </tbody>
      </table></div>
    </section>
    <section>
      <h3>Forces in the field</h3>
      <p class="good">Corvane host (F244), commanded by Berolin Ashhand, attacks an Ashen warband in the hills at <a class="coord">40,31</a>. After three rounds the warband breaks and flees east. 61 of its soldiers are slain, and 14 of yours.</p>
      <p>Corvane host (F244) foraged 788 food.</p>
    </section>
    <section>
      <h3>Tidings of the Realm</h3>
      <p>Northfield has fallen to House Varrow.</p>
      <p class="bad">Smoke rises over the Ashwaste. A new warband of 142 has marched out of Cinderhold.</p>
    </section>`;

  H.orderform = `
    <h3>Write an order</h3>
    <div class="row"><label class="lbl">Given by</label><span class="select"><span>Corvane host (F244), in the field at 37,32</span></span></div>
    <div class="row"><label class="lbl">Order</label><span class="select"><span>V1 · March</span></span></div>
    <p class="help">Moves a field force along a route. A legion has 30 movement points a month (42 if every soldier is mounted), a party 40. Plains cost 5 a province, forest and moor 7, hills 9, fen and deepwood 10, mountains 15; diagonal steps cost 40% more, rivers add 2, winter adds a quarter.</p>
    <div class="row"><label class="lbl">Route</label><span class="field route">37,32 → 38,32 → 39,31 → 40,31</span></div>
    <div class="row start"><label class="lbl">Manner</label><div class="choices">
      <button class="choice on" type="button"><b>Ordinary march</b><span>The full strength arrives.</span></button>
      <button class="choice" type="button"><b>Forced march</b><span>30% farther, but the force fights at 60% this turn.</span></button>
      <button class="choice" type="button"><b>By stealth</b><span>30% shorter, and hard to sight.</span></button>
    </div></div>
    <p class="odds">The route costs 27 of 30 movement points.</p>
    <div class="actions">${b('Add to the sheet', 'primary')}${b('Plot on the map')}${b('Cancel', 'quiet')}</div>`;

  H.sheet = `
    <h3>The order sheet</h3>
    <p class="soft sheet-note">Frostwane, year 414. Four orders written, in the sequence they are carried out.</p>
    <div class="order">${pill('B19')}<div class="order-text"><b>Pledge to a contest.</b> House Corvane pledges 50 crowns to The Ash Crusade of Marrowgate.</div></div>
    <div class="order">${pill('C2')}<div class="order-text"><b>Muster soldiers.</b> Perenric musters 80 spearmen at Ashmouth, into the garrison.</div></div>
    <div class="order">${pill('V1')}<div class="order-text"><b>March.</b> Corvane host marches to 40,31 by ordinary march.</div></div>
    <div class="order">${pill('P1')}<div class="order-text"><b>Set the labour of the people.</b> Ashmouth: farmers 58, craftsmen 20, miners 6, and the rest as before.</div></div>`;

  H.holding = `
    <div class="card-head">
      <div><h3>Ashmouth <span class="soft code">F244</span></h3><div class="soft">Town at <a class="coord">36,31</a> · Marchfolk · steward: Wilenra</div></div>
      ${b('Orders', 'small')}
    </div>
    <div class="stats"><span><i>People</i> <b>3,608</b> of 8,000</span><span><i>Prosperity</i> <b>95</b></span><span><i>Unrest</i> <b>0</b></span><span><i>Walls</i> <b>3</b></span><span><i>Output</i> <b>159%</b></span></div>
    <div class="bars" role="img" aria-label="Labour: farmers 58%, craftsmen 20%, miners 6%, and six smaller trades">
      <div class="bar" style="flex-grow:58"><span>Farmers 58%</span></div><div class="bar" style="flex-grow:6"></div><div class="bar" style="flex-grow:4"></div><div class="bar" style="flex-grow:3"></div><div class="bar" style="flex-grow:20"><span>Craftsmen 20%</span></div><div class="bar" style="flex-grow:3"></div><div class="bar" style="flex-grow:2"></div><div class="bar" style="flex-grow:2"></div><div class="bar idle" style="flex-grow:2"></div>
    </div>
    <p class="fine">The land: soil rich, iron rich, timber good, stone good. Rations ordinary, taxes customary.</p>
    <p class="fine">In store: Food 68,750 · Iron 326 · Timber 257 · Stone 138 · Swords 146 · Mail 26 · Spears 104 · Shields 30 · Horses 24</p>
    <p class="fine">Garrison: 728 soldiers, strength behind the walls 13,983</p>
    <div class="slots">
      <div class="slot"><div class="slot-n">1</div><b>350</b> Militia<div class="soft">level 1 · morale 100</div></div>
      <div class="slot"><div class="slot-n">2</div><b>33</b> Swordsmen<div class="soft">level 1 · morale 100</div></div>
      <div class="slot"><div class="slot-n">3</div><b>120</b> Oathguard<div class="soft">level 5 · morale 100</div></div>
      <div class="slot"><div class="slot-n">4</div><b>42</b> Riders<div class="soft">level 1 · morale 100</div></div>
    </div>`;

  H.contest = `
    <div class="card-head">
      <div class="contest-title"><h3>The Ash Crusade of Marrowgate</h3>${pill('Crusade', 'gold')}</div>
      ${b('Pledge, 50 crowns', 'primary small')}
    </div>
    <p class="contest-call">Slay the soldiers of the Ashen Host. Every one who falls to your house is counted.</p>
    <dl class="facts">
      <div><dt>Where</dt><dd>Marrowgate (<a class="coord">21,38</a>), open to houses with a banner within 16 provinces</dd></div>
      <div><dt>Purse</dt><dd>1,400 crowns, shared 60, 25, and 15 in a hundred among the first three, and a relic your clerks cannot name for the victor</dd></div>
      <div><dt>Pledging</dt><dd>until the end of Thaw</dd></div>
      <div><dt>Ends</dt><dd>with Highsun, 6 months from now</dd></div>
    </dl>
    <p class="soft">No house has pledged yet.</p>`;

  window.REALM_HTML = H;
  for (const el of document.querySelectorAll('[data-fill]')) el.innerHTML = H[el.dataset.fill] || '';
})();
