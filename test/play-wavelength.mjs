// Wavelength's rules (play/wavelength.js) on their own: no server needed. node test/play-wavelength.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), W = require('../play/wavelength.js'), SPECTRA = require('../play/wavelength-spectra.js');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() });
const T0 = 1e12;
function game(ids = ['a', 'b', 'c', 'd'], opts = {}) {
  const g = W.create(), ok = (id, b, host = true, now = T0) => assert.equal(W.act(g, P(id), b, host, now), null, JSON.stringify(b));
  ids.forEach(id => ok(id, { move: 'join' })); ok('a', { move: 'opts', goal: 'endless', order: 'round', ...opts });
  return { g, ok, no: (id, b, host = true, now = T0) => assert.equal(typeof W.act(g, P(id), b, host, now), 'string', JSON.stringify(b)),
    clue(target = 40) { ok(g.giver, { move: 'pick', i: 0 }); g.target = target; ok(g.giver, { move: 'clue', clue: 'Volcano' }); },
    round(pos = 40, target = 40) { this.clue(target); for (const id of Object.keys(g.guesses)) ok(id, { move: 'lock', pos }); this.shown(); },
    shown() { assert.equal(g.phase, 'reveal'); assert.equal(W.tick(g, g.endsAt), true); } }; // the reveal plays before the points count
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
  assert.equal(g.phase, 'cluing'); assert.equal(g.round, 1); no('a', { move: 'opts', goal: 'points' }); no('q', { move: 'pick', i: 0 }); no('a', { move: 'toString' });
});
test('a round: only the clue giver clues, only guessers guess, a locked dial stays put', () => {
  const x = game(), { g, ok, no } = x; ok('a', { move: 'start' }); assert.equal(g.giver, 'a');
  no('b', { move: 'pick', i: 0 }); no('a', { move: 'clue', clue: 'early' }); no('a', { move: 'pick', i: 2 }); ok('a', { move: 'pick', i: 1 }); no('a', { move: 'pick', i: 0 });
  no('a', { move: 'clue', clue: ' \n ' }); ok('a', { move: 'clue', clue: 'x'.repeat(200) }); assert.equal(g.clue.length, 120);
  no('a', { move: 'lock', pos: 1 }); no('zz', { move: 'lock', pos: 1 }); no('constructor', { move: 'move', pos: 1 }); for (const bad of [NaN, '5', null, undefined]) no('b', { move: 'move', pos: bad });
  ok('b', { move: 'move', pos: 140 }); assert.equal(g.guesses.b.pos, 100); ok('b', { move: 'lock' }); no('b', { move: 'move', pos: 3 });
  ok('c', { move: 'lock', pos: 10 }); assert.equal(g.phase, 'guessing'); ok('d', { move: 'lock', pos: 20 }); assert.deepEqual(W.view(g).data.totals, {}); x.shown(); assert.equal(g.phase, 'scores');
  assert.deepEqual(g.history[0].guesses, { b: 100, c: 10, d: 20 });
});
test('locked in too early: change it while others are still guessing', () => {
  const x = game(), { g, ok, no } = x; ok('a', { move: 'start' }); x.clue(); no('a', { move: 'unlock' }); no('zz', { move: 'unlock' });
  ok('b', { move: 'lock', pos: 10 }); ok('b', { move: 'unlock' }); assert.deepEqual(W.view(g).data.locked, []); assert.ok(W.view(g).active.includes('b'));
  ok('c', { move: 'lock', pos: 20 }); ok('d', { move: 'lock', pos: 30 }); assert.equal(g.phase, 'guessing'); // b is guessing again
  ok('b', { move: 'lock', pos: 12 }); no('b', { move: 'unlock' }); x.shown(); assert.equal(g.history[0].guesses.b, 12);
});
test('time runs out: a moved dial counts, an untouched one sits out', () => {
  const x = game(), { g, ok } = x; ok('a', { move: 'start' }); x.clue(); ok('b', { move: 'move', pos: 44 }); ok('c', { move: 'lock' }); // locking 50 on purpose counts
  assert.equal(W.due(g), T0 + 180e3); assert.equal(W.tick(g, T0 + 179e3), false); assert.equal(W.tick(g, T0 + 180e3), true); x.shown();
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
  for (const id of ['b', 'c', 'd']) ok(id, { move: 'lock', pos: 63 }); assert.equal(W.view(g).data.found.target, 77);
});
test('clue orders: round robin, snake', () => {
  const order = (o, k) => { const x = game(['a', 'b', 'c'], { order: o }); x.ok('a', { move: 'start' }); let s = ''; for (let i = 0; i < k; i++) { s += x.g.giver; x.round(); x.ok('a', { move: 'next' }); } return s; };
  assert.equal(order('round', 7), 'abcabca'); assert.equal(order('snake', 8), 'abccbaab');
});
test('goal: X clues each; someone who joins late catches up', () => {
  const x = game(['a', 'b', 'c'], { goal: 'clues', clues: 1 }), { g, ok } = x; ok('a', { move: 'start' });
  x.round(); ok('a', { move: 'next' }); x.round(); ok('d', { move: 'join' }); ok('a', { move: 'next' }); x.round(); assert.equal(g.phase, 'scores');
  ok('a', { move: 'next' }); assert.equal(g.giver, 'd'); x.round(); assert.equal(g.phase, 'over'); assert.deepEqual(g.turns, { a: 1, b: 1, c: 1, d: 1 });
});
test('goal: first to X points; ties share first place', () => {
  const x = game(['a', 'b', 'c'], { goal: 'points', points: 30 }), { g, ok } = x; ok('a', { move: 'start' });
  let r = 0; while (g.phase !== 'over') { x.round(); r++; if (g.phase === 'scores') ok('a', { move: 'next' }); } // everyone exact: guessers 8, clue giver 13
  assert.equal(r, 4); const v = W.view(g); assert.equal(v.status, 'finished'); assert.deepEqual(v.result.map(p => [p.id, p.score, p.rank]), [['a', 37, 2], ['b', 37, 2], ['c', 42, 1]]);
});
test('dropping out and in: points kept, back from the next round', () => {
  const x = game(), { g, ok, no } = x; ok('a', { move: 'start' }); x.round(); const had = W.totals(g).b; ok('a', { move: 'next' });
  assert.equal(g.giver, 'b'); ok('b', { move: 'out' }); assert.equal(g.giver, 'c'); assert.equal(g.round, 2); // the clue giver left: the next one clues
  x.clue(); ok('b', { move: 'join' }); no('b', { move: 'lock', pos: 4 }); ok('a', { move: 'lock', pos: 40 }); ok('d', { move: 'out' }); x.shown(); // the last one still guessing left
  assert.equal(g.phase, 'scores'); assert.deepEqual(g.history[1].guesses, { a: 40 }); assert.equal(W.totals(g).b, had); assert.ok(W.view(g).data.out.includes('d'));
});
test('a locked guess stays when its owner leaves; the clue giver may leave once the clue is out', () => {
  const x = game(), { g, ok } = x; ok('a', { move: 'start' }); x.clue(); ok('b', { move: 'lock', pos: 40 }); ok('b', { move: 'out' }); ok('a', { move: 'out' });
  assert.equal(W.mine(g, 'a'), null); ok('c', { move: 'lock', pos: 40 }); ok('d', { move: 'lock', pos: 40 }); x.shown(); assert.deepEqual(Object.keys(g.history[0].guesses), ['b', 'c', 'd']); assert.ok(W.totals(g).a > 0);
});
test('fewer than three: the round is dropped and the game waits', () => {
  const x = game(['a', 'b', 'c'], { auto: true }), { g, ok, no } = x; ok('a', { move: 'start' }); x.round(); const t1 = W.due(g); assert.ok(t1); ok('c', { move: 'out' }); assert.equal(W.due(g), null);
  no('a', { move: 'next' }); ok('c', { move: 'join' }); assert.equal(W.tick(g, t1 + 12e3), true); assert.equal(g.round, 2); ok('c', { move: 'out' });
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

// ---- two teams
function teamGame(opts = {}) {
  const x = game(['a', 'b', 'c', 'd'], { mode: 'teams', ...opts }), { g, ok } = x;
  for (const [id, t] of [['a', 'red'], ['b', 'red'], ['c', 'blue'], ['d', 'blue']]) ok(id, { move: 'team', team: t }, false);
  ok('a', { move: 'start' }); g.first = g.turn = 'red'; g.giver = 'a'; g.turns = { a: 1 };
  x.mates = t => g.players.filter(p => p.team === t && !p.out && p.id !== g.giver).map(p => p.id);
  x.play = (dial, side, target = 50) => { x.clue(target); for (const id of x.mates(g.turn).slice(0, 2)) ok(id, { move: 'lock', pos: dial }); for (const id of x.mates(g.turn === 'red' ? 'blue' : 'red')) ok(id, { move: 'side', side }); x.shown(); };
  return x;
}
test('teams: wedges', () => { for (const [d, p] of [[0, 4], [2, 4], [3, 3], [7, 3], [8, 2], [12, 2], [13, 0]]) for (const s of [1, -1]) assert.equal(W.wedge(50 + d * s, 50), p); });
test('teams: who may move what', () => {
  const x = teamGame(), { g, ok, no } = x; no('b', { move: 'pick', i: 0 }); x.clue(50); no('a', { move: 'move', pos: 3 }); no('c', { move: 'move', pos: 3 }); no('c', { move: 'side', side: 'left' });
  ok('b', { move: 'move', pos: 30 }); assert.deepEqual(W.live(g, P('b'), { move: 'move' }), { dial: 30, by: 'b', agreed: [] }); assert.equal(W.view(g).data.dial, 30); assert.equal(W.view(g).data.target, undefined); assert.equal(W.mine(g, 'b'), null); assert.equal(W.mine(g, 'a').target, 50);
  ok('b', { move: 'lock', pos: 44 }); assert.equal(g.phase, 'side'); no('b', { move: 'side', side: 'left' }); no('c', { move: 'side', side: 'up' }); ok('c', { move: 'side', side: 'left' }); ok('c', { move: 'side', side: 'right' }); assert.equal(g.phase, 'side');
  ok('d', { move: 'side', side: 'left' }); x.shown(); assert.equal(g.history[0].side, 'right'); assert.deepEqual(g.history[0].got, { red: 3, blue: 1 }); // a tie: the first call (c's last word) counts
  assert.equal(g.turn, 'blue'); assert.deepEqual(W.totals(g), { red: 3, blue: 2 }); // blue went second: 1 to start with
});
test('teams: no point for the others on a 4; a 4 while still behind goes again', () => {
  const x = teamGame(), { g, ok } = x; x.play(50, 'left'); assert.deepEqual(g.history[0].got, { red: 4, blue: 0 }); assert.equal(g.turn, 'blue');
  ok('a', { move: 'next' }); x.play(90, 'left'); ok('a', { move: 'next' }); x.play(45, 'right'); // red 4+1+3
  assert.deepEqual(W.totals(g), { red: 8, blue: 2 }); ok('a', { move: 'next' }); assert.equal(g.turn, 'blue'); x.play(50, 'left'); assert.equal(g.turn, 'blue'); // 6 to 8
});
test('teams: first to 10 wins, level plays on; the winner is a team', () => {
  const x = teamGame({ to: 5 }), { g, ok } = x; x.play(50, 'left'); ok('a', { move: 'next' }); x.play(50, 'left'); assert.deepEqual(W.totals(g), { red: 4, blue: 5 }); assert.equal(g.phase, 'over');
  const v = W.view(g); assert.equal(v.data.winner, 'blue'); assert.deepEqual(v.result.filter(r => r.rank === 1).map(r => r.id), ['c', 'd']); assert.equal(v.cancelled, false);
  const y = teamGame({ to: 5 }); y.g.history.push({ got: { red: 5, blue: 4 } }); y.play(90, 'right'); assert.equal(y.g.phase, 'scores');
});
test('teams: each team needs two; people leaving', () => {
  const x = game(['a', 'b', 'c'], { mode: 'teams' }); x.no('a', { move: 'start' }); x.ok('d', { move: 'join' }); assert.equal(x.g.players.filter(p => p.team === 'red').length, 2); x.ok('a', { move: 'setteam', id: 'd', team: x.g.players[0].team }); x.no('a', { move: 'start' }); x.ok('a', { move: 'shuffle' }); x.ok('a', { move: 'start' });
  const y = teamGame(); y.clue(); y.ok('b', { move: 'out' }); assert.equal(y.g.phase, 'scores'); assert.equal(y.g.history.length, 0); y.no('a', { move: 'next' }); y.ok('b', { move: 'join' }); y.ok('a', { move: 'next' });
  y.clue(); y.ok(y.mates('red')[0], { move: 'lock' }); y.ok('c', { move: 'side', side: 'left' }); y.ok('d', { move: 'out' }); y.shown(); assert.equal(y.g.history.length, 1);
});
test('teams: two have to agree on the dial, moving it asks again', () => {
  const x = teamGame(), { g, ok, no } = x; ok('e', { move: 'join' }); ok('f', { move: 'join' }); for (const id of ['e', 'f']) g.players.find(p => p.id === id).team = 'red';
  x.clue(50); assert.equal(W.view(g).data.need, 2); no('a', { move: 'lock', pos: 40 }); no('c', { move: 'unlock' }); ok('b', { move: 'lock', pos: 40 }); ok('b', { move: 'lock', pos: 40 }); assert.equal(g.phase, 'guessing'); assert.deepEqual(W.view(g).data.agreed, ['b']);
  ok('e', { move: 'move', pos: 40 }); assert.deepEqual(g.agreed, ['b']); ok('e', { move: 'move', pos: 60 }); assert.deepEqual(W.live(g, P('e'), { move: 'move' }), { dial: 60, by: 'e', agreed: [] });
  ok('b', { move: 'lock', pos: 61 }); ok('e', { move: 'lock', pos: 62 }); assert.deepEqual(g.agreed, ['e']); ok('e', { move: 'unlock' }); assert.deepEqual(g.agreed, []); // a different place is a new proposal
  ok('e', { move: 'lock', pos: 62 }); ok('b', { move: 'lock', pos: 62 }); assert.equal(g.phase, 'side'); assert.equal(g.dial, 62);
  const y = teamGame(); y.ok('e', { move: 'join' }); y.g.players.find(p => p.id === 'e').team = 'red'; y.clue(50); y.ok('b', { move: 'lock', pos: 40 }); y.ok('e', { move: 'out' }); assert.equal(y.g.phase, 'side'); // nobody left to agree
  const z = teamGame(); z.clue(50); z.ok('b', { move: 'lock', pos: 40 }); assert.equal(z.g.phase, 'side'); // on their own
  const o = teamGame(); o.clue(50); delete o.g.agreed; o.ok('b', { move: 'move', pos: 51 }); W.view(o.g); o.ok('b', { move: 'lock' }); assert.equal(o.g.phase, 'side'); // a game from before this existed
});
test('a clue can be fixed or thrown out while people guess', () => {
  const x = game(), { g, ok, no } = x; ok('a', { move: 'start' }); no('a', { move: 'reword', clue: 'x' }); no('a', { move: 'toss' }); no('a', { move: 'scrap' }); x.clue(40); ok('b', { move: 'lock', pos: 10 });
  no('b', { move: 'reword', clue: 'x' }); no('b', { move: 'toss' }); no('a', { move: 'reword', clue: ' ' }); ok('a', { move: 'reword', clue: 'Lava' }, true, T0 + 170e3); assert.equal(g.clue, 'Lava'); assert.equal(g.endsAt, T0 + 200e3); assert.ok(W.view(g).data.fixed); assert.ok(g.guesses.b.locked);
  const t = { ...g.turns }; ok('a', { move: 'toss' }); assert.equal(g.phase, 'cluing'); assert.equal(g.giver, 'a'); assert.equal(g.clue, ''); assert.equal(g.spectrum, null); assert.deepEqual(g.turns, t); assert.equal(g.round, 1); assert.equal(g.history.length, 0); assert.equal(W.view(g).data.tossed, 'a'); assert.equal(W.due(g), null);
  x.clue(); assert.equal(W.view(g).data.tossed, 'a'); no('b', { move: 'scrap' }, false); ok('a', { move: 'out' }); ok('b', { move: 'scrap' }); assert.equal(g.phase, 'cluing'); assert.notEqual(g.giver, 'a'); assert.equal(g.round, 1); // the giver had left: someone else clues
  const y = teamGame(); y.clue(50); y.ok('b', { move: 'lock', pos: 3 }); y.no('a', { move: 'toss' }); y.ok('c', { move: 'scrap' }); assert.equal(y.g.giver, 'a'); assert.equal(y.g.turn, 'red'); assert.equal(y.g.phase, 'cluing');
});
console.log(n + ' passed');
