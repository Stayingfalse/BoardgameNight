// Wavelength's rules (wavelength.js) on their own: no server needed. node test/wavelength.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), W = require('../wavelength.js'), SPECTRA = require('../wavelength-spectra.js');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() });
const T0 = 1e12;
function game(ids = ['a', 'b', 'c', 'd'], opts = {}) {
  const g = W.create(), ok = (id, b, host = true, now = T0) => assert.equal(W.act(g, P(id), b, host, now), null, JSON.stringify(b));
  ids.forEach(id => ok(id, { move: 'join' })); ok('a', { move: 'opts', goal: 'endless', order: 'round', ...opts });
  return { g, ok, no: (id, b, host = true, now = T0) => assert.equal(typeof W.act(g, P(id), b, host, now), 'string', JSON.stringify(b)),
    clue(target = 40) { ok(g.giver, { move: 'pick', i: 0 }); g.target = target; ok(g.giver, { move: 'clue', clue: 'Volcano' }); },
    round(pos = 40, target = 40) { this.clue(target); for (const id of Object.keys(g.guesses)) ok(id, { move: 'lock', pos }); } };
}

test('scoring: tiers at every edge, both sides', () => {
  for (const [d, p] of [[0, 4], [1, 3], [5, 3], [6, 2], [10, 2], [11, 1], [20, 1], [21, 0]]) for (const s of [1, -1]) assert.equal(W.score({ x: 50 + d * s }, 50).guessers.x.own, p, 'distance ' + d * s);
});
test('scoring: group bonus, clue giver, spread', () => {
  const s = W.score({ a: 40, b: 60 }, 50); // each 10 away (2), average exact (4), deviation 10 (5)
  assert.deepEqual(s, { guessers: { a: { own: 2, bonus: 4, total: 6 }, b: { own: 2, bonus: 4, total: 6 } }, giver: { sum: 4, together: 5, total: 9 }, avg: 50, dev: 10 });
  assert.equal(W.score({ a: 35, b: 65 }, 50).giver.together, 3); assert.equal(W.score({ a: 34, b: 66 }, 50).giver.together, 0);
  assert.deepEqual(W.score({}, 50), { guessers: {}, giver: { sum: 0, together: 0, total: 0 }, avg: null, dev: 0 });
});
test('three players to start; host moves are the host\'s', () => {
  const { g, ok, no } = game(['a', 'b']); no('a', { move: 'start' }); ok('c', { move: 'join' }); no('b', { move: 'start' }, false); ok('a', { move: 'start' });
  assert.equal(g.phase, 'cluing'); assert.equal(g.round, 1); no('a', { move: 'opts', goal: 'points' });
});
test('a round: only the clue giver clues, only guessers guess, locked is final', () => {
  const x = game(), { g, ok, no } = x; ok('a', { move: 'start' }); assert.equal(g.giver, 'a');
  no('b', { move: 'pick', i: 0 }); no('a', { move: 'clue', clue: 'early' }); no('a', { move: 'pick', i: 2 }); ok('a', { move: 'pick', i: 1 }); no('a', { move: 'pick', i: 0 });
  no('a', { move: 'clue', clue: ' \n ' }); ok('a', { move: 'clue', clue: 'x'.repeat(200) }); assert.equal(g.clue.length, 120);
  no('a', { move: 'lock', pos: 1 }); no('zz', { move: 'lock', pos: 1 }); no('constructor', { move: 'move', pos: 1 }); for (const bad of [NaN, '5', null, undefined]) no('b', { move: 'move', pos: bad });
  ok('b', { move: 'move', pos: 140 }); assert.equal(g.guesses.b.pos, 100); ok('b', { move: 'lock' }); no('b', { move: 'move', pos: 3 });
  ok('c', { move: 'lock', pos: 10 }); assert.equal(g.phase, 'guessing'); ok('d', { move: 'lock', pos: 20 }); assert.equal(g.phase, 'scores');
  assert.deepEqual(g.history[0].guesses, { b: 100, c: 10, d: 20 });
});
test('time runs out: a moved dial counts, an untouched one sits out', () => {
  const x = game(), { g, ok } = x; ok('a', { move: 'start' }); x.clue(); ok('b', { move: 'move', pos: 44 }); ok('c', { move: 'lock' }); // locking 50 on purpose counts
  assert.equal(W.due(g), T0 + 180e3); assert.equal(W.tick(g, T0 + 179e3), false); assert.equal(W.tick(g, T0 + 180e3), true);
  assert.deepEqual(g.history[0].guesses, { b: 44, c: 50 }); assert.deepEqual(g.history[0].missed, ['d']);
  const y = game(undefined, { timer: false }); y.ok('a', { move: 'start' }); y.clue(); assert.equal(W.due(y.g), null);
});
test('secrets: who sees the target and the dials, and when', () => {
  const x = game(), { g, ok } = x; ok('a', { move: 'start' });
  assert.equal(W.stream(g), null); assert.equal(W.mine(g, 'a').target, null); // nothing until a spectrum is picked
  ok('a', { move: 'pick', i: 0 }); g.target = 77; g.options = [['Left', 'Right'], ['Up', 'Down']]; g.spectrum = g.options[0];
  assert.deepEqual(W.stream(g), { spectrum: ['Left', 'Right'], target: 77 }); assert.equal(W.mine(g, 'a').target, 77); assert.equal(W.mine(g, 'b'), null);
  assert.ok(!/77|Left|Up/.test(JSON.stringify(W.view(g))));
  ok('a', { move: 'clue', clue: 'Volcano' }); ok('b', { move: 'move', pos: 63 });
  assert.equal(W.stream(g), null); assert.ok(!/77|63/.test(JSON.stringify(W.view(g)))); // guessing: hidden on stream too
  assert.deepEqual(W.mine(g, 'b'), { giver: false, pos: 63, moved: true, locked: false }); assert.ok(!/77|63/.test(JSON.stringify(W.mine(g, 'c')))); assert.equal(W.mine(g, 'zz'), null);
  assert.equal(W.mine(g, 'a').target, 77); assert.equal(W.mine(g, 'a').guesses.b.pos, 63); // the clue giver watches the dials
  for (const id of ['b', 'c', 'd']) ok(id, { move: 'lock', pos: 63 }); assert.equal(W.view(g).wl.last.target, 77);
});
test('clue orders: round robin, snake', () => {
  const order = (o, k) => { const x = game(['a', 'b', 'c'], { order: o }); x.ok('a', { move: 'start' }); let s = ''; for (let i = 0; i < k; i++) { s += x.g.giver; x.round(); x.ok('a', { move: 'next' }); } return s; };
  assert.equal(order('round', 7), 'abcabca'); assert.equal(order('snake', 8), 'abccbaab');
});
test('goal: X clues each; someone who joins late catches up', () => {
  const x = game(['a', 'b', 'c'], { goal: 'clues', clues: 1 }), { g, ok } = x; assert.equal(g.opts.order, 'round'); ok('a', { move: 'start' });
  x.round(); ok('a', { move: 'next' }); x.round(); ok('d', { move: 'join' }); ok('a', { move: 'next' }); x.round(); assert.equal(g.phase, 'scores');
  ok('a', { move: 'next' }); assert.equal(g.giver, 'd'); x.round(); assert.equal(g.phase, 'over'); assert.deepEqual(g.turns, { a: 1, b: 1, c: 1, d: 1 });
});
test('goal: first to X points; ties share first place', () => {
  const x = game(['a', 'b', 'c'], { goal: 'points', points: 30 }), { g, ok } = x; assert.equal(g.opts.order, 'snake'); ok('a', { move: 'start' });
  let r = 0; while (g.phase !== 'over') { x.round(); r++; if (g.phase === 'scores') ok('a', { move: 'next' }); } // everyone exact: guessers 8, clue giver 13
  assert.equal(r, 4); const v = W.view(g); assert.equal(v.status, 'finished'); assert.deepEqual(v.result.map(p => [p.id, p.score, p.rank]), [['a', 37, 2], ['b', 37, 2], ['c', 42, 1]]);
});
test('dropping out and in: points kept, back from the next round', () => {
  const x = game(), { g, ok, no } = x; ok('a', { move: 'start' }); x.round(); const had = W.totals(g).b; ok('a', { move: 'next' });
  assert.equal(g.giver, 'b'); ok('b', { move: 'out' }); assert.equal(g.giver, 'c'); assert.equal(g.round, 2); // the clue giver left: the next one clues
  x.clue(); ok('b', { move: 'join' }); no('b', { move: 'lock', pos: 4 }); ok('a', { move: 'lock', pos: 40 }); ok('d', { move: 'out' }); // the last one still guessing left
  assert.equal(g.phase, 'scores'); assert.deepEqual(g.history[1].guesses, { a: 40 }); assert.equal(W.totals(g).b, had); assert.ok(W.view(g).wl.out.includes('d'));
});
test('a locked guess stays when its owner leaves; the clue giver may leave once the clue is out', () => {
  const x = game(), { g, ok } = x; ok('a', { move: 'start' }); x.clue(); ok('b', { move: 'lock', pos: 40 }); ok('b', { move: 'out' }); ok('a', { move: 'out' });
  assert.equal(W.mine(g, 'a'), null); ok('c', { move: 'lock', pos: 40 }); ok('d', { move: 'lock', pos: 40 }); assert.deepEqual(Object.keys(g.history[0].guesses), ['b', 'c', 'd']); assert.ok(W.totals(g).a > 0);
});
test('fewer than three: the round is dropped and the game waits', () => {
  const x = game(['a', 'b', 'c'], { auto: true }), { g, ok, no } = x; ok('a', { move: 'start' }); x.round(); assert.equal(W.due(g), T0 + 12e3); ok('c', { move: 'out' }); assert.equal(W.due(g), null);
  no('a', { move: 'next' }); ok('c', { move: 'join' }); assert.equal(W.tick(g, T0 + 12e3), true); assert.equal(g.round, 2); ok('c', { move: 'out' });
  assert.equal(g.phase, 'scores'); assert.equal(g.round, 1); assert.equal(g.history.length, 1); ok('d', { move: 'join' }); ok('a', { move: 'next' }); assert.equal(g.round, 2);
  const y = game(['a', 'b', 'c']); y.ok('a', { move: 'start' }); y.clue(); y.ok('b', { move: 'out' }); y.ok('c', { move: 'out' }); assert.equal(y.g.phase, 'scores'); assert.equal(y.g.history.length, 0);
});
test('skip: nobody scores, someone else clues', () => { for (const order of ['round', 'snake', 'random']) for (let i = 0; i < 50; i++) { const x = game(['a', 'b', 'c'], { order }); x.ok('a', { move: 'start' }); for (let k = 0; k < 6; k++) { const was = x.g.giver; x.ok('a', { move: 'skip' }); assert.notEqual(x.g.giver, was); } assert.equal(x.g.round, 1); assert.equal(x.g.history.length, 0); } });
test('ending: a round under way isn\'t scored; nothing played = cancelled; again keeps people and settings', () => {
  const x = game(), { g, ok } = x; ok('a', { move: 'start' }); ok('a', { move: 'end' }); assert.equal(W.view(g).cancelled, true); ok('a', { move: 'again' });
  assert.equal(g.phase, 'setup'); assert.equal(g.match, 2); assert.equal(g.players.length, 4); assert.equal(g.opts.order, 'round'); ok('a', { move: 'start' }); x.round(); ok('a', { move: 'next' }); x.clue(); ok('a', { move: 'end' }); assert.equal(g.history.length, 1); assert.equal(W.view(g).cancelled, false);
});
test('spectra: none repeats until all have been shown, across games too', () => {
  const x = game(), { g, ok } = x, seen = []; ok('a', { move: 'start' });
  for (let i = 0; i < SPECTRA.length / 2; i++) { seen.push(...g.options.map(String)); if (i === 5) { ok('a', { move: 'end' }); ok('a', { move: 'again' }); ok('a', { move: 'start' }); } else ok('a', { move: 'skip' }); }
  assert.equal(new Set(seen).size, SPECTRA.length); assert.equal(SPECTRA.length % 2, 0); assert.notDeepEqual(g.options[0], g.options[1]);
});
test('a game survives saving and loading', () => { const x = game(); x.ok('a', { move: 'start' }); x.clue(); assert.deepEqual(JSON.parse(JSON.stringify(x.g)), x.g); });
console.log(n + ' passed');
