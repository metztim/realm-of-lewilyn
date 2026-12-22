// What answers when the page may not ask Claude: a short script that goes through the month with the same tools. It
// knows a handful of phrases and says so. It is there to show how the table works, not how Claude talks.
{
  const ORDER = ['past', 'course', 'host', 'people', 'land', 'seal'];
  let at = 'past', plans = [], way = '';
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1), n = x => Number(x || 0).toLocaleString('en');
  const list = xs => xs.map(x => `- ${x}`).join('\n');
  const short = s => { const w = s.replace(/^Brackwater host /, '').split(' '); return cap(w.slice(0, 5).join(' ')).slice(0, 40); };
  const seatOf = s => +(/\(C(\d+)\)/.exec(s || '')?.[1] || 0), nameOf = s => (s || '').split(', ')[1]?.replace(/ \(C\d+\)/, '') || 'The council';

  function news(s) {
    const st = s.last_month.stops, purse = st.find(x => x.crowns !== undefined), fight = st.find(x => x.sides);
    const out = [];
    if (fight) out.push(`**${fight.title}** went well: ${fight.end}`);
    if (purse) out.push(`We closed the month at ${n(purse.crowns)} crowns, ${purse.change < 0 ? `${n(-purse.change)} fewer than before. The pay of ${n(purse.pay)} is what weighs` : `${n(purse.change)} more than before`}.`);
    if (s.trouble_ahead?.length && !s.question_of_the_month?.why?.includes(s.trouble_ahead[0])) out.push(`What worries me: ${s.trouble_ahead[0]}`);
    return { text: out.join('\n\n'), fight };
  }
  async function lay(call, ask, choices) {
    plans = choices.slice(0, 3).map((c, i) => ({ key: 'ABC'[i], name: short(c.do), c }));
    await call('propose', { question: ask, plans: plans.map(p => ({ name: p.name, choices: [p.c.choice], speaker: seatOf(p.c.seat), line: p.c.why.slice(0, 138) })) });
    const best = plans.find(p => p.c.council_would) || plans[0];
    return `${plans.map(p => `**${p.key}.** ${nameOf(p.c.seat)}: “${p.c.why}”`).join('\n')}\n\nI would take ${best.key}. Which will it be?`;
  }

  async function chapter(call, ch) {
    at = ch;
    if (ch === 'past') {
      const s = await call('sit_down', way ? { way } : {}), told = news(s);
      await call('show', { what: 'past', stop: told.fight ? told.fight.stop : 0, say: told.fight ? 'The day is ours.' : 'Here is what the month brought.' });
      return `${told.text}\n\nSay **go on** for the next stop.`;
    }
    const r = await call('turn_to', { chapter: ch });
    if (ch === 'course') {
      const cs = r.courses.map(c => c.name.toLowerCase()).join(', ');
      return `${r.strategy.course && !/none/.test(r.strategy.course) ? `Our course is ${JSON.stringify(r.strategy.course)}.` : `We have set no course yet. It can be one of these: ${cs}. Pick one on the screen, or leave it open.`}\n\nThe question of the month: **${r.question_of_the_month.ask || 'nothing presses'}** ${r.question_of_the_month.why || ''}\n\nWe settle that at the next stop, the host.`;
    }
    if (ch === 'seal') return `${r.orders.length ? `On the desk:\n${list(r.orders.map(o => o.says))}` : 'The desk is empty.'}${r.council_would_add.length ? `\n\nThe council would add:\n${list(r.council_would_add)}` : ''}${r.trouble.length ? `\n\nAhead: ${r.trouble[0]}` : ''}\n\nSay **do the rest** to let the council add its part, and **seal it** when you are content.`;
    const open = r.decisions.filter(d => !d.settled);
    if (!open.length) return `Nothing is open here. Say **go on**.`;
    if (ch === 'host') return lay(call, open[open.length - 1].decision, open[open.length - 1].choices);
    const picks = open.map(d => d.choices.find(c => c.council_would)).filter(Boolean);
    if (!picks.length) return 'The council has no strong wish here. Click what you like on the screen, or say **go on**.';
    plans = [{ key: 'A', name: 'As the council would', c: null }];
    await call('propose', { question: r.asks, plans: [{ name: 'As the council would', choices: picks.map(c => c.choice), line: 'Everyone has a task, and nothing starts a fight.', speaker: seatOf(picks[0].seat) }] });
    return `This is what the council would have them do:\n${list(picks.map(c => c.do))}\n\nSay **do plan A**, change anything on the screen, or **go on**.`;
  }

  window.practiceScript = async (text, call) => {
    const q = text.toLowerCase(), pick = /\bplan ([abc])\b|^([abc])[.!]?$/.exec(q);
    if (pick && plans.length) {
      const key = (pick[1] || pick[2]).toUpperCase(), p = plans.find(x => x.key === key); if (!p) return { text: `There is no plan ${key} on the table.` };
      const r = await call('decide', { plan: key }); plans = [];
      return { text: `Done: **${p.name}** is on the desk.${r.trouble?.length ? ` Mind this, though: ${r.trouble[0]}` : ''}\n\n${way === 'brief' ? 'Say **do the rest** and the council sees to everything else.' : 'Say **go on** for the next stop.'}` };
    }
    if (/which would you|council argue/.test(q) && plans.length && plans[0].c) return { text: `${plans.map(p => `**${nameOf(p.c.seat)}** wants this: “${p.name}. ${p.c.why}”`).join('\n')}\n\nThe council as a whole leans to ${(plans.find(p => p.c.council_would) || plans[0]).key}.` };
    if (/do the rest|the rest|fill/.test(q)) {
      const r = await call('fill_in', {}), sealing = /seal/.test(q); plans = [];
      const did = r.filled_in.length ? `The council saw to it:\n${list(r.filled_in)}` : 'The council has nothing to add.';
      if (!sealing) { await call('turn_to', { chapter: 'seal', say: 'Everyone has a task.' }); at = 'seal'; return { text: `${did}\n\nShall I **seal it**?` }; }
    }
    if (/\bseal\b/.test(q)) {
      const r = await call('seal_orders', { sealed: true }); plans = [];
      if (!r.turn_now) return { text: 'The month is sealed.' };
      const s = await call('sit_down'), told = news(s); await call('show', { what: 'past', stop: told.fight ? told.fight.stop : 0 }); at = 'past';
      return { text: `The courier has ridden, and a new month begins: ${s.date}.\n\n${told.text}\n\nHow shall we play this one?` };
    }
    if (/big question/.test(q)) {
      way = 'brief'; const s = await call('sit_down', { way }), told = news(s), big = s.question_of_the_month;
      await call('turn_to', { chapter: 'course', say: told.fight ? 'The day was ours. What now?' : 'One thing needs you.' }); at = 'course';
      if (!big?.choices) return { text: `${told.text}\n\nNothing presses this month. Say **do the rest**.` };
      return { text: `${told.text}\n\n**${big.ask}** ${big.why}\n\n${await lay(call, big.ask, big.choices)}` };
    }
    if (/month for me|everything for me/.test(q)) {
      way = 'steward'; const s = await call('sit_down', { way }), r = await call('fill_in', {}); await call('turn_to', { chapter: 'seal', say: 'It is all here, for you to look over.' }); at = 'seal'; plans = [];
      return { text: `${news(s).text}\n\nI gave the council’s orders:\n${list(r.filled_in)}\n\nNothing here starts a fight. Say **seal it**, or change what you like first.` };
    }
    if (/walk me|play the month|^start/.test(q)) { way = 'guided'; plans = []; return { text: await chapter(call, 'past') }; }
    if (/go on|next|continue|skip/.test(q)) { plans = []; return { text: await chapter(call, ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(at) + 1)]) }; }
    if (/worry|trouble|ahead|crown|money|food|what if/.test(q)) {
      const r = await call('forecast', { months: 6 }), ms = r.months || [], last = ms[ms.length - 1];
      return { text: `As the desk stands, ${last ? `we hold ${n(last.crowns)} crowns by ${String(last.month || last.date || 'the sixth month').split(',')[0]}` : 'the months ahead look steady'}. ${(r.warnings || r.trouble || []).map(w => w.text || w).slice(0, 2).join(' ') || 'I see no trouble on the way.'}\n\nTrying ideas of your own takes Claude. This script only knows the chronicle as it stands.` };
    }
    return { text: 'I am only a short script, so I know a few phrases: **just the big question**, **walk me through it**, **take the month for me**, **go on**, **do plan A**, **do the rest**, and **seal it**. Claude understands the rest.' };
  };
}
