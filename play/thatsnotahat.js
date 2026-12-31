// That's Not a Hat: gifts go round the table face down. Say what you're giving, even if you've no idea; the other one says thank you, or "that's not a hat".
// Page: assets/game-thatsnotahat.js (the table: GAME_KIT.seats), gifts: play/thatsnotahat-gifts.js.
// phase: show (a new gift from the shop, for everyone to see) | give (face down: say what it is, pass it the way its arrow points) | answer (the other one: thanks, or no)
//   | judge (turned over: is it what they said?) | verdict (who takes it: a few seconds to put a slip right)
// Nobody may look at a face-down gift, so there's nothing in mine(): data() just leaves its picture out. Viewers may know (opts.air).
'use strict';
const { game, shuffle, playing, inIt, draw } = require('./_kit');
const GIFTS = require('./thatsnotahat-gifts');
const MIN = 3, SHOW_MS = 5e3, LOOK_MS = 2500, VERDICT_MS = 7e3;

const here = g => g.order.filter(id => inIt(g, id));
// the neighbour a card goes to: 1 = to the left (clockwise), -1 = to the right
function next(g, id, dir) { const n = g.order.length; let i = g.order.indexOf(id); for (let k = 0; k < n; k++) { i = (i + dir + n) % n; if (g.order[i] !== id && inIt(g, g.order[i])) return g.order[i]; } return null; }
function fresh(g) { // a card from the shop: none that is on the table now
  const on = [...Object.values(g.hand), g.gift].filter(Boolean).map(c => c.i), all = GIFTS.map(x => x[0]); let i; do i = all.indexOf(draw(g, 'gifts', all)[0]); while (on.includes(i));
  return { k: 'c' + ++g.n, i, a: Math.random() < .5 ? 1 : -1, up: true };
}
// nothing given yet: time to look round the whole table, more of it with more gifts (also when the first player leaves meanwhile)
function shop(g, id, now) { g.gift = null; g.gift = fresh(g); Object.assign(g, { phase: 'show', from: id, to: null, said: null, old: false, endsAt: now + (g.passed ? SHOW_MS : LOOK_MS * (here(g).length + 1)) }); }
function wrap(g) { g.gift.up = false; Object.assign(g, { phase: 'give', to: null, said: null, endsAt: null }); }
function give(g) { g.to = next(g, g.from, g.gift.a); g.phase = 'answer'; g.endsAt = null; g.passed++; }
function thanks(g) { // the new one stays, the old one goes on
  const old = g.hand[g.to]; g.hand[g.to] = g.gift; g.gift = old; g.from = g.to; g.run++; g.best = Math.max(g.best, g.run); g.old = true; wrap(g); // old: what goes on now was lying there before
}
const loser = g => g.said.yes ? g.to : g.from;
function settle(g, now) {
  const id = loser(g), i = g.gift.i; g.run = 0;
  if (inIt(g, id)) { g.piles[id].push(i); if (g.piles[id].length >= g.opts.limit) { g.phase = 'over'; g.endsAt = null; g.gift = null; return; } }
  shop(g, inIt(g, id) ? id : inIt(g, g.to) ? g.to : here(g)[0], now);
}
const points = g => Object.fromEntries(g.order.map(id => [id, g.piles[id].length]));

module.exports = game({
  kind: 'thatsnotahat', name: 'That\'s Not a Hat', hint: 'Played here · 3–8', sort: 12, min: MIN, max: 8,
  options: [
    { key: 'limit', label: 'The game ends when someone has', def: 3, values: [[2, '2 cards'], [3, '3 cards'], [5, '5 cards']] },
    { key: 'air', stream: true, label: 'Viewers see', def: 'all', values: [['all', 'What every gift really is'], ['none', 'Only what everyone sees']] },
  ],
  start(g, now) {
    Object.assign(g, { order: shuffle(playing(g).map(p => p.id)), hand: {}, piles: {}, gift: null, from: null, to: null, said: null, n: 0, passed: 0, run: 0, best: 0 });
    for (const id of g.order) { g.hand[id] = fresh(g); g.piles[id] = []; } shop(g, g.order[0], now);
  },
  moves: {
    wrap(g, me) { if (g.phase !== 'show' || g.from !== me.id) return 'It\'s not your gift'; wrap(g); },
    give(g, me) { if (g.phase !== 'give' || g.from !== me.id) return 'It\'s not your turn to give'; give(g); },
    thanks(g, me) { if (g.phase !== 'answer' || g.to !== me.id) return 'It\'s not for you'; thanks(g); },
    refuse(g, me) { if (g.phase !== 'answer' || g.to !== me.id) return 'It\'s not for you'; g.gift.up = true; g.phase = 'judge'; g.endsAt = null; },
    said(g, me, b, now) { // anybody at the table: was it what the giver said? Can be put right while the verdict is up
      if (g.phase !== 'judge' && g.phase !== 'verdict') return 'Not right now'; if (typeof b.yes !== 'boolean') return 'Yes or no?'; if (g.phase === 'verdict' && g.said.yes === b.yes) return 'That\'s how it stands';
      g.said = { yes: b.yes, by: me.id }; g.phase = 'verdict'; g.endsAt = now + VERDICT_MS;
    },
  },
  host: {
    skip(g, b, now) { // somebody is stuck: the gift goes on, is taken, or goes in the bin
      if (b.from !== g.phase) return 'That has already moved on';
      if (g.phase === 'show') wrap(g); else if (g.phase === 'give') give(g); else if (g.phase === 'answer') thanks(g); else if (g.phase === 'judge') { g.run = 0; shop(g, inIt(g, g.to) ? g.to : here(g)[0], now); } else settle(g, now);
    },
  },
  joined(g, p) {
    const back = g.order.includes(p.id); if (!back) { g.piles[p.id] = Array(Math.min(...here(g).map(id => g.piles[id].length), g.opts.limit - 1)).fill(-1); g.order.push(p.id); } // no better off than the best
    g.hand[p.id] = fresh(g);
  },
  left(g, p, now) {
    delete g.hand[p.id]; const l = here(g); if (l.length < MIN) { g.phase = 'over'; g.endsAt = null; g.gift = null; return; }
    if (['show', 'give'].includes(g.phase) && g.from === p.id) shop(g, next(g, p.id, 1), now);
    else if (g.phase === 'answer' && g.to === p.id) { g.to = next(g, p.id, g.gift.a); if (g.to === g.from) shop(g, g.from, now); } // on to the next one along
    else if (g.phase === 'judge' && g.to === p.id) shop(g, next(g, p.id, 1), now);
  },
  tick(g, now) { if (g.phase === 'show') wrap(g); else if (g.phase === 'verdict') settle(g, now); else g.endsAt = null; },
  active: g => g.phase === 'show' || g.phase === 'give' ? [g.from] : g.phase === 'answer' ? [g.to] : [],
  data(g) {
    const card = c => c && { k: c.k, a: c.a, up: c.up, ...(c.up ? { g: GIFTS[c.i] } : {}) };
    return { order: here(g), hand: Object.fromEntries(here(g).map(id => [id, card(g.hand[id])])), gift: card(g.gift), from: g.from, to: g.phase === 'show' || g.phase === 'give' ? next(g, g.from, g.gift.a) : g.to, said: g.said, old: !!g.old, first: g.phase === 'show' && !g.passed,
      loser: g.phase === 'verdict' ? loser(g) : null, piles: Object.fromEntries(g.order.map(id => [id, g.piles[id].map(i => GIFTS[i] || null)])), points: points(g), passed: g.passed, run: g.run, best: g.best };
  },
  stream(g) { if (g.opts.air !== 'all' || !g.gift) return null; return { real: Object.fromEntries([...here(g).map(id => g.hand[id]), g.gift].map(c => [c.k, GIFTS[c.i]])) }; },
  result(g) { // the fewest cards wins
    if (!g.order) return null; const pts = points(g), l = g.players.filter(p => g.order.includes(p.id) && (!p.out || pts[p.id])); if (!l.some(p => pts[p.id])) return null;
    const on = l.filter(p => !p.out); return l.map(p => ({ id: p.id, name: p.name, team: undefined, score: pts[p.id], rank: p.out ? on.length + 1 : 1 + on.filter(q => pts[q.id] < pts[p.id]).length }));
  },
  extra: { next },
});
