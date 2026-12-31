// Liar's Dice (Dudo): everyone rolls under a cup and looks at their own. Bid how many of a number there are under all the cups, or call the last one a liar.
// Page: assets/game-liarsdice.js (the table: GAME_KIT.seats).
// phase: bid (raise, or call) | count (the cups are up, the dice are counted one by one) | verdict (who loses a die: a few seconds)
// Whoever is out of dice may guess whether the bid on the table is true (g.hunch, private until the count is done): it changes nothing in the game, right ones are counted in g.seer.
// What's under a cup is only in mine() and, for viewers, stream(), until the cups are up. data() has how many dice, never which.
'use strict';
const { game, pick, shuffle, playing, inIt, rank, winners } = require('./_kit');
const MIN = 2, LIFT_MS = 1500, STEP_MS = 520, REST_MS = 1000, VERDICT_MS = 6000;

const alive = g => g.order.filter(id => inIt(g, id) && g.left[id] > 0);
const total = g => g.cast.reduce((n, id) => n + g.dice[id].length, 0);
const after = (g, id, ok) => { const n = g.order.length, i = g.order.indexOf(id); for (let k = 1; k <= n; k++) { const x = g.order[(i + k + n) % n]; if (ok(x)) return x; } return null; };
const wild = g => g.opts.ones === 'wild' && !g.single;
// the fewest somebody may say of each number now, [ones … sixes], null = not at all
function lowest(g) {
  const b = g.bid, all = total(g); return [1, 2, 3, 4, 5, 6].map(f => {
    let q; if (!b) q = f === 1 && wild(g) ? null : 1; // no opening on ones while they're wild
    else if (g.single) q = f === b.f ? b.q + 1 : null; // somebody's last die: the number stays
    else if (wild(g) && f === 1 && b.f !== 1) q = Math.ceil(b.q / 2); else if (wild(g) && f !== 1 && b.f === 1) q = b.q * 2 + 1;
    else q = f > b.f ? b.q : b.q + 1;
    return q && q <= all ? q : null;
  });
}
const matches = (g, d) => d === g.bid.f || d === 1 && wild(g);
const found = g => g.cast.reduce((n, id) => n + g.dice[id].filter(d => matches(g, d)).length, 0);
const step = n => Math.min(STEP_MS, Math.round(7000 / Math.max(1, n)));

function round(g, first, now, note = '') {
  const l = alive(g); if (l.length < 2) return finish(g, l[0]);
  Object.assign(g, { phase: 'bid', cast: l, first: l.includes(first) ? first : after(g, first, id => l.includes(id)) || l[0], bid: null, bids: [], hunch: {}, call: null, res: null, note, endsAt: null, ms: 0, dice: {} }); g.turn = g.first; g.round++;
  if (g.single && (l.length < 3 || !l.includes(g.single))) g.single = null; // not with two left: it would never end differently
  for (const id of l) g.dice[id] = Array.from({ length: g.left[id] }, () => 1 + Math.floor(Math.random() * 6)).sort();
}
function finish(g, id) { g.phase = 'over'; g.endsAt = null; g.champ = id || null; }
function call(g, by, how, now) { const n = found(g); g.call = { by, how }; g.phase = 'count'; g.turn = null; g.ms = LIFT_MS + n * step(n) + REST_MS; g.endsAt = now + g.ms; }
function settle(g, now) {
  const { by, how } = g.call, b = g.bid, n = found(g); let id, d;
  if (how === 'exact') { id = by; d = n === b.q ? Math.min(1, g.opts.dice - g.left[by]) : -1; } else { id = n >= b.q ? by : b.id; d = -(g.opts.loss === 'gap' ? Math.max(1, Math.abs(n - b.q)) : 1); }
  if (inIt(g, id)) g.left[id] = Math.max(0, g.left[id] + d); g.res = { n, id, d, hit: how === 'exact' && n === b.q, left: g.left[id], seers: Object.keys(g.hunch || {}).filter(x => inIt(g, x) && g.hunch[x].n === g.bids.length && g.hunch[x].yes === n >= b.q) }; g.seer = g.seer || {}; for (const x of g.res.seers) g.seer[x] = (g.seer[x] || 0) + 1; g.phase = 'verdict'; g.endsAt = now + VERDICT_MS;
}
function on(g, now) { const id = g.res.id; g.single = g.opts.last === 'on' && g.res.d < 0 && g.left[id] === 1 && !g.had.includes(id) ? id : null; if (g.single) g.had.push(id); round(g, id, now); }

module.exports = game({
  kind: 'liarsdice', name: 'Liar\'s Dice', hint: 'Played here · 2–8', sort: 14, min: MIN, max: 8,
  options: [
    { key: 'dice', label: 'Dice each', help: 'With 8 players, five each can take an hour; three each, about half that.', def: 5, values: [[3, '3'], [4, '4'], [5, '5']] },
    { key: 'ones', label: 'Ones', def: 'wild', values: [['wild', 'Count as any number'], ['plain', 'Are just ones']] },
    { key: 'loss', label: 'Whoever is wrong loses', def: 'one', values: [['one', 'One die'], ['gap', 'As many as they were out by']] },
    { key: 'exact', label: 'Calling “exactly right”', help: 'Anybody can. Right wins a die back, wrong loses one.', def: 'on', values: [['on', 'Allowed'], ['off', 'Not allowed']] },
    { key: 'last', label: 'Last-die rounds', help: 'When somebody first drops to one die: ones aren\'t wild, and the number bid can\'t change.', def: 'off', values: [['off', 'Off'], ['on', 'On']] },
    { key: 'air', stream: true, label: 'Viewers see', def: 'all', values: [['all', 'What\'s under every cup'], ['none', 'Only what everyone sees']] },
  ],
  start(g, now) {
    const order = shuffle(playing(g).map(p => p.id));
    Object.assign(g, { order, left: Object.fromEntries(order.map(id => [id, g.opts.dice])), round: 0, champ: null, single: null, had: [], seer: {} }); round(g, order[0], now);
  },
  moves: {
    bid(g, me, b) {
      if (g.phase !== 'bid' || g.turn !== me.id) return 'It\'s not your turn'; if (!Number.isInteger(b.f) || b.f < 1 || b.f > 6 || !Number.isInteger(b.q)) return 'How many of what?';
      const lo = lowest(g)[b.f - 1]; if (lo === null || b.q < lo || b.q > total(g)) return 'That isn\'t higher than the last bid'; g.bid = { id: me.id, q: b.q, f: b.f }; g.bids.push(g.bid); g.turn = after(g, me.id, id => g.cast.includes(id));
    },
    liar(g, me, b, now) { if (g.phase !== 'bid' || g.turn !== me.id) return 'It\'s not your turn'; if (!g.bid) return 'Nobody has bid yet'; call(g, me.id, 'liar', now); },
    exact(g, me, b, now) { // anybody in the round but the bidder; n: which bid they mean
      if (g.opts.exact !== 'on' || g.phase !== 'bid' || !g.cast.includes(me.id)) return 'Not right now'; if (!g.bid || b.n !== g.bids.length) return 'The bid has just changed'; if (g.bid.id === me.id) return 'That\'s your own bid'; call(g, me.id, 'exact', now);
    },
    guess(g, me, b) { // out of dice, still watching: is this bid true? n: which bid they mean
      if (g.phase !== 'bid' || !g.bid || g.cast.includes(me.id) || g.left[me.id] !== 0) return 'Not right now'; if (b.n !== g.bids.length) return 'The bid has just changed'; if (typeof b.yes !== 'boolean') return 'True or not?'; (g.hunch = g.hunch || {})[me.id] = { n: b.n, yes: b.yes };
    },
  },
  host: {
    skip(g, b, now) { // somebody is stuck
      if (b.from !== g.phase || b.round !== g.round || (b.turn || null) !== g.turn) return 'That has already moved on';
      if (g.phase === 'count') settle(g, now); else if (g.phase === 'verdict') on(g, now); else if (g.bid) call(g, g.turn, 'liar', now);
      else { const lo = lowest(g), f = pick([2, 3, 4, 5, 6]); g.bid = { id: g.turn, q: lo[f - 1], f }; g.bids.push(g.bid); g.turn = after(g, g.turn, id => g.cast.includes(id)); }
    },
  },
  joined(g, p) { if (g.order.includes(p.id)) return; const l = alive(g); g.left[p.id] = Math.min(...l.map(id => g.left[id])); g.order.push(p.id); }, // in from the next round, no better off than whoever has least
  left(g, p, now) {
    if (alive(g).length < 2) return finish(g, alive(g)[0]); if (g.phase !== 'bid' || !g.cast.includes(p.id)) return; // a count plays out
    g.round--; round(g, g.first, now, `${p.name} left, so this round starts again.`); // their dice were part of it
  },
  tick(g, now) { if (g.phase === 'count') settle(g, now); else if (g.phase === 'verdict') on(g, now); else g.endsAt = null; },
  active: g => g.phase === 'bid' ? [g.turn] : [],
  data: g => ({ round: g.round, order: g.order.filter(id => inIt(g, id)), cast: g.cast, first: g.first, turn: g.turn, bid: g.bid, bids: g.bids, total: total(g), low: g.phase === 'bid' ? lowest(g) : null, wild: wild(g), single: g.single, note: g.note, champ: g.champ, call: g.call,
    left: g.left, had: Object.fromEntries(g.cast.map(id => [id, g.dice[id].length])), ...(g.phase === 'bid' ? {} : { dice: g.dice, ms: g.ms, lift: LIFT_MS, step: g.bid ? step(found(g)) : 0 }), res: g.res, seer: g.seer || {} }),
  stream: g => g.opts.air === 'all' ? { dice: g.dice } : null,
  mine(g, id) { if (g.phase === 'over' || !g.cast) return null; const h = (g.hunch || {})[id]; return g.cast.includes(id) ? { dice: g.dice[id] } : h && h.n === g.bids.length ? { guess: h.yes } : null; },
  result(g) { if (g.champ) return winners(g, [g.champ]); return g.order && (g.round > 1 || g.res) ? rank(g, g.left) : null; },
  extra: { total, lowest, found, wild },
});
