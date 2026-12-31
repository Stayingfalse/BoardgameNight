// Skull: everyone has three roses and a skull. Lay them face down, then bid on how many roses you can turn over without meeting a skull.
// Page: assets/game-skull.js (the table: GAME_KIT.seats).
// phase: place (everybody's first disc, at the same time) | turn (add a disc, or open the bidding) | bid (more, or pass) | flip (the highest bidder turns discs over: their own first, by itself)
//     Each one is first picked (up: it slides to the middle, still face down, and nobody's page knows what it is) and shown a moment later; the one that could win the bid lies there longer
//   | lose (met a skull: a disc goes) | starter (out by their own skull: they say who begins) | made / lost (a few seconds to take it in)
// What lies face down and what's in a hand is only in mine() and, for viewers, stream(). data() says how many, never which. No disc has an identity: one that was seen last round can't be recognised.
'use strict';
const { game, pick, shuffle, playing, inIt, rank, winners } = require('./_kit');
const MIN = 3, OWN_MS = 900, UP_MS = 1300, LAST_MS = 2300, MADE_MS = 6500, LOST_MS = 5000, HIT_MS = 1500;

// own[id] = {f, s}: roses and skulls they still have. pile[id] = [0 rose | 1 skull], bottom first. found = discs turned over: {id, i (place in the pile), s}
const size = o => o ? o.f + o.s : 0;
const alive = g => g.order.filter(id => inIt(g, id) && size(g.own[id]) > 0);
const inHand = (g, id) => { const p = g.pile[id] || [], s = p.filter(Boolean).length; return { f: Math.max(0, g.own[id].f - (p.length - s)), s: Math.max(0, g.own[id].s - s) }; }; // (a disc that is lost may still be on the mat for a moment)
const total = g => g.cast.reduce((n, id) => n + g.pile[id].length, 0);
const down = (g, id) => (g.pile[id] || []).length - g.found.filter(x => x.id === id).length;
const after = (g, id, ok) => { const n = g.order.length, i = g.order.indexOf(id); for (let k = 1; k <= n; k++) { const x = g.order[(i + k + n) % n]; if (ok(x)) return x; } return null; };
const blank = () => ({ cast: [], pile: {}, turn: null, bid: null, said: {}, passed: [], found: [], up: null, hit: null, lost: null, endsAt: null });

function round(g, first, now, note = '') {
  const l = alive(g); if (l.length < 2) return finish(g, l[0]);
  Object.assign(g, blank(), { phase: 'place', cast: l, first: l.includes(first) ? first : after(g, first, id => l.includes(id)) || l[0], note }); g.round++;
  for (const id of l) g.pile[id] = [];
}
function finish(g, id) { g.phase = 'over'; g.endsAt = null; g.champ = id || null; }
const placed = g => { if (g.cast.every(id => g.pile[id].length)) { g.phase = 'turn'; g.turn = g.first; g.note = ''; } };
function say(g, id, n, now) {
  g.bid = { id, n }; g.said[id] = n; if (n === total(g)) return flipping(g, now); g.phase = 'bid'; g.turn = after(g, id, x => g.cast.includes(x) && !g.passed.includes(x));
}
function pass(g, id, now) { g.passed.push(id); const next = after(g, id, x => g.cast.includes(x) && !g.passed.includes(x)); if (next === g.bid.id) flipping(g, now); else g.turn = next; }
function flipping(g, now) { g.phase = 'flip'; g.turn = null; g.up = null; g.endsAt = now + OWN_MS + 700; }
function lift(g, id, now) { g.up = { id, i: down(g, id) - 1 }; g.endsAt = now + (g.found.length + 1 === g.bid.n ? LAST_MS : UP_MS); } // the top one, still face down
function turnOver(g, now) {
  const { id, i } = g.up, s = g.pile[id][i], me = g.bid.id; g.up = null; g.found.push({ id, i, s }); g.endsAt = null;
  if (s) { g.hit = { by: me, of: id }; g.phase = 'lose'; g.readyAt = now + HIT_MS; return; }
  if (g.found.length === g.bid.n) { g.wins[me]++; g.phase = 'made'; g.endsAt = now + MADE_MS; return; }
  if (down(g, me)) g.endsAt = now + OWN_MS; // your own first
}
const chooser = g => g.phase === 'starter' ? g.hit.by : g.phase === 'lose' ? inIt(g, g.hit.of) ? g.hit.of : null : null; // your own skull: you pick what goes. Somebody else's: they pick, without seeing
function lose(g, s, now) { const id = g.hit.by, o = g.own[id]; if (s) o.s--; else o.f--; g.lost = { id, s: s ? 1 : 0, left: size(o), own: g.hit.of === id }; g.phase = 'lost'; g.endsAt = now + LOST_MS; }
const blind = o => Math.random() * size(o) < o.s;
function on(g, now) { // after made / lost
  if (g.phase === 'made') { const id = g.bid.id; return g.wins[id] >= g.opts.wins ? finish(g, id) : round(g, id, now); }
  const { by, of } = g.hit; if (alive(g).length < 2) return finish(g, alive(g)[0]);
  if (size(g.own[by]) || !inIt(g, by)) return round(g, by, now);
  if (of !== by) return round(g, of, now); g.phase = 'starter'; g.endsAt = null;
}
const whole = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

module.exports = game({
  kind: 'skull', name: 'Skull', hint: 'Played here · 3–8', sort: 13, min: MIN, max: 8,
  options: [
    { key: 'wins', label: 'To win the game', help: 'Or be the last one with any discs left.', def: 2, values: [[1, 'Win 1 bid'], [2, 'Win 2 bids'], [3, 'Win 3 bids']] },
    { key: 'air', stream: true, label: 'Viewers see', def: 'all', values: [['all', 'Where every skull is'], ['none', 'Only what everyone sees']] },
  ],
  start(g, now) {
    const order = shuffle(playing(g).map(p => p.id)), all = v => Object.fromEntries(order.map(id => [id, v()]));
    Object.assign(g, blank(), { order, own: all(() => ({ f: 3, s: 1 })), wins: all(() => 0), round: 0, champ: null, note: '', first: null, readyAt: 0 }); round(g, order[0], now);
  },
  moves: {
    put(g, me, b) { // s: is it the skull?
      if (typeof b.s !== 'boolean') return 'Which disc?'; const first = g.phase === 'place';
      if (first ? !g.cast.includes(me.id) : g.phase !== 'turn' || g.turn !== me.id) return 'It\'s not your turn';
      const had = g.pile[me.id].slice(); if (first) g.pile[me.id] = []; // you can still change it while others are choosing
      if (!inHand(g, me.id)[b.s ? 's' : 'f']) { g.pile[me.id] = had; return b.s ? 'You don\'t have your skull any more' : 'You have no roses left'; }
      g.pile[me.id].push(b.s ? 1 : 0); if (first) placed(g); else g.turn = after(g, me.id, id => g.cast.includes(id));
    },
    bid(g, me, b, now) {
      if (!['turn', 'bid'].includes(g.phase) || g.turn !== me.id) return 'It\'s not your turn'; const lo = g.bid ? g.bid.n + 1 : 1;
      if (!whole(b.n, lo, total(g))) return `Say a number from ${lo} to ${total(g)}`; say(g, me.id, b.n, now);
    },
    pass(g, me, b, now) { if (g.phase !== 'bid' || g.turn !== me.id) return 'It\'s not your turn'; pass(g, me.id, now); },
    flip(g, me, b, now) {
      if (g.phase !== 'flip' || g.bid.id !== me.id) return 'It\'s not your turn'; if (g.up) return 'One moment'; if (down(g, me.id)) return 'Your own discs come first';
      if (!g.cast.includes(b.id) || !down(g, b.id)) return 'Whose disc?'; lift(g, b.id, now);
    },
    lose(g, me, b, now) { // s: my own choice, after my own skull. i: which of the face-down discs, for somebody else (they're shuffled, so it's luck)
      if (g.phase !== 'lose' || chooser(g) !== me.id) return 'It\'s not your turn'; if (now < g.readyAt) return 'One moment'; const o = g.own[g.hit.by];
      if (g.hit.by === me.id) { if (typeof b.s !== 'boolean' || !o[b.s ? 's' : 'f']) return 'Which disc?'; return lose(g, b.s, now); }
      if (!whole(b.i, 0, size(o) - 1)) return 'Which disc?'; lose(g, blind(o), now);
    },
    starter(g, me, b, now) { if (g.phase !== 'starter' || g.hit.by !== me.id) return 'It\'s not your turn'; if (!alive(g).includes(b.id)) return 'Who begins?'; round(g, b.id, now); },
  },
  host: {
    skip(g, b, now) { // somebody is stuck
      if (b.from !== g.phase || b.round !== g.round || (b.turn || null) !== g.turn) return 'That has already moved on'; const p = g.phase;
      if (p === 'place') { for (const id of g.cast) if (!g.pile[id].length) g.pile[id].push(blind(g.own[id]) ? 1 : 0); placed(g); }
      else if (p === 'turn') { const h = inHand(g, g.turn); if (!size(h)) return say(g, g.turn, 1, now); g.pile[g.turn].push(blind(h) ? 1 : 0); g.turn = after(g, g.turn, id => g.cast.includes(id)); }
      else if (p === 'bid') pass(g, g.turn, now); else if (p === 'flip') { if (g.endsAt) return 'One moment'; lift(g, pick(g.cast.filter(id => down(g, id))), now); }
      else if (p === 'lose') lose(g, blind(g.own[g.hit.by]), now); else if (p === 'starter') round(g, pick(alive(g)), now); else on(g, now);
    },
  },
  joined(g, p) { // in from the next round, no better off than whoever has least. Back again: with what they had
    if (g.order.includes(p.id)) return; const least = Math.min(...alive(g).map(id => size(g.own[id])), 4); g.order.push(p.id); g.own[p.id] = { f: Math.max(0, least - 1), s: 1 }; g.wins[p.id] = 0;
  },
  left(g, p, now) {
    if (alive(g).length < 2) { g.found = []; return finish(g, alive(g)[0]); }
    if (g.phase === 'starter') { if (g.hit.by === p.id) round(g, pick(alive(g)), now); return; }
    if (g.phase === 'made' || g.phase === 'lost' || !g.cast.includes(p.id)) return; // a finished round plays out
    if (g.phase === 'lose' && g.hit.by !== p.id) { if (g.hit.of === p.id) lose(g, blind(g.own[g.hit.by]), now); return; }
    if (g.phase === 'place') { g.cast = g.cast.filter(id => id !== p.id); delete g.pile[p.id]; if (g.cast.length < 2) { g.round--; round(g, g.first, now); return; } if (g.first === p.id) g.first = after(g, p.id, id => g.cast.includes(id)); placed(g); return; }
    g.round--; round(g, g.first, now, `${p.name} left, so this round starts again.`); // their discs were part of it
  },
  tick(g, now) { if (g.phase === 'flip') { if (g.up) turnOver(g, now); else lift(g, g.bid.id, now); } else if (g.phase === 'made' || g.phase === 'lost') on(g, now); else g.endsAt = null; },
  active: g => ({ place: () => g.cast.filter(id => !g.pile[id].length), turn: () => [g.turn], bid: () => [g.turn], flip: () => [g.bid.id], lose: () => [chooser(g)], starter: () => [g.hit.by] }[g.phase] || (() => []))().filter(Boolean),
  data: g => ({ round: g.round, order: g.order.filter(id => inIt(g, id)), hue: Object.fromEntries(g.order.map((id, i) => [id, i])), cast: g.cast, first: g.first, turn: g.turn, bid: g.bid, said: g.said, passed: g.passed, wins: g.wins, note: g.note, champ: g.champ, total: total(g),
    own: Object.fromEntries(g.order.map(id => [id, size(g.own[id])])), pile: Object.fromEntries(g.cast.map(id => [id, g.pile[id].length])), down: Object.fromEntries(g.cast.map(id => [id, down(g, id)])),
    found: g.found, up: g.up || null, hit: g.hit, chooser: chooser(g), readyAt: g.phase === 'lose' ? g.readyAt : null, lost: g.lost && { id: g.lost.id, left: g.lost.left, own: g.lost.own } }),
  stream: g => g.opts.air === 'all' ? { pile: g.pile, lost: g.lost && g.lost.s } : null,
  mine(g, id) { if (g.phase === 'over' || !g.own || !g.own[id]) return null; return { own: g.own[id], hand: g.cast.includes(id) ? inHand(g, id) : g.own[id], pile: g.pile[id] || [], lost: g.lost && g.lost.id === id ? g.lost.s : null }; },
  result(g) { if (g.champ) return winners(g, [g.champ]); return g.wins && Object.values(g.wins).some(Boolean) ? rank(g, g.wins) : null; },
  extra: { total, inHand },
});
