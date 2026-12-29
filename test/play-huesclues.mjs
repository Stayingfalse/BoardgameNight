// Hues & Clues' rules (play/huesclues.js) on their own: no server needed. node test/play-huesclues.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), H = require('../play/huesclues.js');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12, at = s => 'ABCDEFGHIJKLMNOP'.indexOf(s[0]) * 30 + +s.slice(1) - 1;
function game(ids = ['a', 'b', 'c', 'd'], opts = {}) {
  const g = H.create(), act = (id, b, host, now) => H.act(g, P(id), b, host, now), ok = (id, move, a = {}, host = true, now = T0) => assert.equal(act(id, { move, ...a }, host, now), null, id + ' ' + move + JSON.stringify(a));
  ids.forEach(id => ok(id, 'join')); ok(ids[0], 'opts', { goal: 'endless', ...opts });
  return { g, ok, no: (id, move, a = {}, host = true) => assert.equal(typeof act(id, { move, ...a }, host, T0), 'string', id + ' ' + move + JSON.stringify(a)),
    start() { ok(ids[0], 'start'); g.order = ids.slice(); g.seat = 1; g.giver = ids[0]; g.turns = { [ids[0]]: 1 }; return this; }, // a known order
    clue(t = at('H15'), clue = 'Moss') { ok(g.giver, 'pick', { i: 2 }); g.card[2] = t; ok(g.giver, 'clue', { clue }); },
    all(cells) { for (const id of Object.keys(g.tokens).filter(i => !g.tokens[i].gone)) ok(id, 'lock', { cell: at(typeof cells === 'string' ? cells : cells[id]) }); },
    turn(one, two, t) { this.clue(t); this.all(one); ok(g.giver, 'nomore'); this.all(two); this.shown(); }, shown() { assert.equal(g.phase, 'reveal'); assert.equal(H.tick(g, g.endsAt), true); } };
}
const pub = g => JSON.stringify(H.view(g));

test('the board has the bot\'s colours', () => {
  let def; vm.runInNewContext(fs.readFileSync(new URL('../assets/game-huesclues.js', import.meta.url), 'utf8'), { GAME_KIT: { esc: String, scene: () => null, play(d) { def = d; } } });
  for (const [c, hex] of [[0, '#f2a6a6'], [161, '#3fef62'], [224, '#13f1c5'], [479, '#500b19'], [320, '#0f0fb6']]) assert.equal(def.color(c), hex);
  assert.equal(def.ref(161), 'F12'); assert.equal(at('F12'), 161); assert.equal(def.ref(479), 'P30');
});
test('points by distance, every edge; the cue giver counts the frame', () => {
  const t = at('H15'); for (const [s, p] of [['H15', 3], ['G14', 2], ['I16', 2], ['H16', 2], ['F13', 1], ['J17', 1], ['H17', 1], ['E15', 0], ['H18', 0], ['K15', 0]]) assert.equal(H.points(at(s), t), p, s);
  assert.equal(H.points(null, t), 0); assert.equal(H.points(at('B1'), at('A30')), 0); // the end of one row isn't next to the start of the next
  assert.deepEqual(H.score({ a: [at('H15'), at('G14')], b: [at('F13'), null] }, t), { guessers: { a: { points: [3, 2], total: 5 }, b: { points: [1, 0], total: 1 } }, giver: 2 });
});
test('clues: words, colour names, squares', () => {
  for (const c of ['Moss', 'sky', 'blackberry', 'redwood', 'Sunset', 'crème', "Ogre's", 'candy-floss', '🍌', 'q12', 'Shred']) assert.equal(H.badClue(c, 1), '', c);
  for (const c of ['', 'two words', 'sky/sea', 'red', 'RED', 'Reddish', 'blues', 'bluish', 'purplish', 'orangey', 'whitish', 'greenest', 'sky-blue', 'r.e-d-red', 'ｒｅｄ', 'réd', 'F12', '12f', 'f-12', 'p3!']) assert.ok(H.badClue(c, 1), c);
  assert.equal(H.badClue('wet moss', 2), ''); for (const c of ['a wet moss', 'dark green', 'F 12', '12 f']) assert.ok(H.badClue(c, 2), c);
});
test('cards: four colours, well apart', () => { for (let i = 0; i < 300; i++) { const l = H.drawCard(); assert.equal(l.length, 4); l.forEach((a, j) => l.slice(j + 1).forEach(b => assert.ok(H.far(a, b) >= 3))); } });
test('who may do what, and bad input', () => {
  game(['a']).no('a', 'start'); const y = game().start(), g = y.g; assert.equal(g.phase, 'picking'); assert.equal(g.round, 1);
  y.no('b', 'pick', { i: 0 }); for (const i of [4, -1, '1', null, 1.5]) y.no('a', 'pick', { i }); y.no('a', 'clue', { clue: 'Moss' }); y.ok('a', 'pick', { i: 0 }); y.ok('a', 'pick', { i: 3 }); assert.equal(g.pick, 3);
  y.no('b', 'clue', { clue: 'Moss' }); for (const clue of ['green', ' \n', 7, null, 'two words']) y.no('a', 'clue', { clue }); y.no('a', 'nomore'); y.no('b', 'lock', { cell: 3 }); y.ok('a', 'clue', { clue: ' Moss ' }); assert.deepEqual(g.clues, ['Moss']);
  y.no('a', 'pick', { i: 1 }); y.no('a', 'clue', { clue: 'Fern' }); y.no('a', 'lock', { cell: 3 }); y.no('zz', 'lock', { cell: 3 }); y.no('constructor', 'aim', { cell: 3 });
  for (const cell of [-1, 480, 1.5, '3', null, NaN]) { y.no('b', 'aim', { cell }); y.no('b', 'lock', { cell }); } y.no('b', 'lock'); y.ok('b', 'aim', { cell: 40 }); y.ok('b', 'lock'); assert.deepEqual(g.tokens.b.cells, [40]);
  y.no('b', 'lock', { cell: 41 }); y.ok('b', 'aim', { cell: 41 }); assert.equal(g.tokens.b.aim, null); y.no('b', 'next', {}, false); y.no('b', 'close', {}, false); y.no('b', 'skip', {}, false);
  const f = game('abcdefghij'.split('')); f.no('k', 'join'); // ten at most
});
test('a whole round: two tokens, a second clue, points', () => {
  const x = game().start(), { g, ok, no } = x; x.clue(); x.all({ b: 'H15', c: 'H15', d: 'A1' }); assert.equal(g.phase, 'followup'); no('b', 'nomore'); no('a', 'clue', { clue: 'three whole words' }); ok('a', 'clue', { clue: 'wet forest' });
  assert.equal(g.phase, 'guessing'); no('b', 'lock', { cell: at('H15') }); no('b', 'lock', { cell: at('A1') }); ok('b', 'lock', { cell: at('H16') }); ok('c', 'lock', { cell: at('H16') }); ok('d', 'lock', { cell: at('F15') }); // second tokens may share
  assert.equal(g.phase, 'reveal'); assert.deepEqual(g.found.clues, ['Moss', 'wet forest']); assert.deepEqual(H.view(g).data.totals, {}); x.shown();
  assert.deepEqual(H.totals(g), { a: 4, b: 5, c: 5, d: 1 }); assert.equal(g.phase, 'scores'); no('a', 'close'); ok('a', 'next'); assert.equal(g.giver, 'b'); assert.equal(g.round, 2);
});
test('time: a lined-up square counts, unless it\'s taken; none is no token', () => {
  const x = game().start(), { g, ok } = x; x.clue(); ok('b', 'aim', { cell: 7 }); ok('c', 'lock', { cell: 8 }); assert.equal(H.tick(g, T0 + 119e3), false); assert.equal(H.tick(g, T0 + 120e3), true);
  assert.equal(g.phase, 'followup'); assert.deepEqual([g.tokens.b.cells, g.tokens.c.cells, g.tokens.d.cells], [[7], [8], [null]]); assert.equal(H.tick(g, g.endsAt), true); assert.deepEqual(g.clues, ['Moss', null]);
  ok('b', 'aim', { cell: 8 }); ok('c', 'aim', { cell: 9 }); ok('a', 'close'); assert.deepEqual(g.found.tokens, { b: [7, null], c: [8, 9], d: [null, null] });
  const y = game(undefined, { timer: false }).start(); y.clue(); assert.equal(H.due(y.g), null); y.ok('a', 'close'); assert.equal(H.due(y.g), null); y.ok('a', 'skip'); assert.equal(y.g.n, 2); y.ok('a', 'close'); assert.equal(y.g.phase, 'reveal');
});
test('secrets: who sees the colour and the tokens, and when', () => {
  const x = game().start(), { g, ok } = x; g.card = [101, 202, 303, 404]; const none = (o, re) => assert.ok(!re.test(typeof o === 'string' ? o : JSON.stringify(o)), JSON.stringify(o)), COLS4 = /\b(101|202|303|404)\b/;
  none(pub(g), COLS4); assert.deepEqual(H.stream(g), { card: g.card, pick: null }); assert.equal(H.mine(g, 'b'), null); ok('a', 'pick', { i: 1 }); none(pub(g), /"pick"|"card"|\b202\b/); assert.deepEqual(H.mine(g, 'a'), { giver: true, card: g.card, pick: 1 });
  ok('a', 'clue', { clue: 'Moss' }); ok('b', 'aim', { cell: 333 }); ok('c', 'lock', { cell: 444 }); assert.equal(H.stream(g), null); none(pub(g), /\b(202|333|444)\b/); assert.deepEqual(H.view(g).data.locked, ['c']);
  none(H.mine(g, 'c'), /202|333/); none(H.mine(g, 'b'), /202|444/); none(H.mine(g, 'd'), /202|333|444/); assert.equal(H.mine(g, 'zz'), null); assert.equal(H.mine(g, 'a').target, 202); assert.equal(H.mine(g, 'a').tokens.b.aim, 333);
  ok('b', 'lock', { cell: 333 }); none(pub(g), /\b(333|444)\b/); ok('d', 'lock', { cell: 1 }); assert.deepEqual(H.view(g).data.first, { b: 333, c: 444, d: 1 }); none(pub(g), /\b202\b/); none(H.mine(g, 'b') || '', /202/); assert.deepEqual(H.stream(g), { target: 202 });
  ok('a', 'nomore'); assert.equal(H.stream(g), null); ok('b', 'lock', { cell: 222 }); none(pub(g), /\b(222|202)\b/); none(H.mine(g, 'c'), /222|202/); ok('c', 'lock', { cell: 5 }); ok('d', 'lock', { cell: 6 }); assert.equal(H.view(g).data.found.target, 202);
});
test('leaving while the colour is picked', () => {
  const x = game(['a', 'b', 'c']).start(), { g, ok } = x; ok('c', 'out'); assert.equal(g.giver, 'a'); ok('a', 'out'); assert.equal(g.phase, 'scores'); assert.ok(g.dropped); x.no('b', 'next'); ok('a', 'join'); ok('b', 'next', {}); assert.equal(g.phase, 'picking'); assert.equal(g.round, 1);
  const y = game(['a', 'b', 'c']).start(); y.ok('a', 'out'); assert.equal(y.g.phase, 'picking'); assert.equal(y.g.giver, 'b');
});
test('leaving while tokens are placed', () => {
  const x = game().start(), { g, ok } = x; x.clue(); ok('b', 'lock', { cell: at('H15') }); ok('c', 'lock', { cell: 0 }); ok('d', 'out'); assert.equal(g.phase, 'followup'); // nobody left to wait for
  ok('d', 'join'); assert.deepEqual(g.tokens.d, { cells: [null], aim: null, gone: false }); ok('e', 'join'); assert.deepEqual(g.tokens.e.cells, [null]); ok('a', 'nomore'); ok('b', 'out'); x.all({ c: 'H16', d: 'A5', e: 'A6' }); x.shown();
  assert.deepEqual(g.history[0].tokens.b, [at('H15'), null]); assert.equal(g.history[0].scores.guessers.b.total, 3); assert.equal(H.totals(g).a, 2); // what was placed stays
  const y = game(['a', 'b', 'c']).start(); y.clue(); y.ok('b', 'out'); y.ok('b', 'join'); assert.deepEqual(y.g.tokens.b.cells, []); y.ok('b', 'out'); y.ok('c', 'out'); assert.equal(y.g.phase, 'scores'); assert.ok(y.g.dropped); assert.equal(y.g.history.length, 0);
  const z = game(['a', 'b', 'c']).start(); z.clue(); z.ok('b', 'lock', { cell: 3 }); z.ok('b', 'out'); z.ok('c', 'out'); assert.equal(z.g.phase, 'reveal'); // the token that was placed counts
});
test('the cue giver leaves: the round is played out', () => {
  const x = game(['a', 'b', 'c']).start(), { g, ok } = x; x.clue(); ok('a', 'out'); assert.equal(g.phase, 'guessing'); x.all('H15'); assert.equal(g.phase, 'guessing'); assert.equal(g.n, 2); assert.deepEqual(g.clues, ['Moss', null]); assert.equal(H.mine(g, 'a'), null); x.all('H16'); x.shown(); assert.equal(H.totals(g).a, 4);
  const y = game(['a', 'b', 'c']).start(); y.clue(); y.all('H15'); y.ok('a', 'out'); assert.equal(y.g.n, 2); assert.equal(y.g.phase, 'guessing');
  const z = game(['a', 'b', 'c']).start(); z.clue(); z.all('H15'); z.ok('b', 'out'); assert.equal(z.g.phase, 'followup'); z.ok('c', 'out'); assert.equal(z.g.phase, 'reveal'); z.ok('a', 'out'); z.shown(); assert.equal(z.g.phase, 'scores');
});
test('leaving between rounds stops the clock', () => { const x = game(['a', 'b'], { auto: true }).start(), { g, ok } = x; x.turn('H15', 'H16'); assert.ok(g.endsAt); ok('b', 'out'); assert.equal(g.endsAt, null); ok('b', 'join'); assert.ok(g.endsAt); assert.equal(H.tick(g, g.endsAt), true); assert.equal(g.phase, 'picking'); assert.equal(g.giver, 'b'); });
test('skipping a cue giver', () => { const x = game(['a', 'b', 'c']).start(), { g, ok, no } = x; ok('a', 'skip'); assert.equal(g.giver, 'b'); assert.equal(g.turns.a, 1); assert.equal(g.round, 1); x.clue(); no('a', 'skip'); });
test('X clues each: ends after everyone\'s turn, late joiners catch up, leavers don\'t hold it up', () => {
  const x = game(['a', 'b', 'c'], { goal: 'clues', clues: 1 }).start(), { g, ok } = x; x.turn('H15', 'H16'); ok('a', 'next'); ok('d', 'join'); x.turn('A1', 'A2'); ok('a', 'next'); assert.equal(g.giver, 'c'); x.turn('A1', 'A2'); ok('a', 'next'); assert.equal(g.giver, 'd'); x.turn('A1', 'A2');
  assert.equal(g.phase, 'over'); const v = H.view(g); assert.equal(v.status, 'finished'); assert.deepEqual(v.result.filter(r => r.rank === 1).map(r => r.id), ['b', 'c']); assert.equal(v.result.length, 4); ok('a', 'again'); assert.equal(g.phase, 'setup'); assert.equal(g.opts.clues, 1);
  const y = game(['a', 'b', 'c'], { goal: 'clues', clues: 1 }).start(); y.turn('A1', 'A2'); y.ok('a', 'next'); y.turn('A1', 'A2'); y.ok('c', 'out'); assert.equal(y.g.phase, 'scores'); y.ok('a', 'next'); assert.equal(y.g.phase, 'over');
});
test('first to X points', () => { const x = game(['a', 'b'], { goal: 'points', points: 25 }).start(), { g, ok } = x; let k = 0; while (g.phase !== 'over') { x.turn('H15', 'H16'); if (g.phase === 'scores') ok('a', 'next'); assert.ok(++k < 20); } const t = H.totals(g); assert.ok(Math.max(t.a, t.b) >= 25); assert.equal(k, 7); }); // 5 or 2 a round, turn about: 26
test('ended early: scored rounds count, otherwise nothing is listed', () => { const x = game().start(); x.ok('a', 'end'); assert.equal(H.view(x.g).cancelled, true); const y = game().start(); y.turn('H15', 'H16'); y.ok('a', 'next'); y.ok('a', 'end'); assert.equal(H.view(y.g).result[0].rank, 1); });
test('saved and loaded in every phase', () => {
  const x = game(['a', 'b']).start(); let g = x.g; const step = b => { g = JSON.parse(JSON.stringify(g)); assert.deepEqual(H.view(g), H.view(JSON.parse(JSON.stringify(g)))); assert.equal(H.act(g, P(b.id), b, true, T0), null); };
  for (const b of [{ id: 'a', move: 'pick', i: 0 }, { id: 'a', move: 'clue', clue: 'Moss' }, { id: 'b', move: 'lock', cell: 5 }, { id: 'a', move: 'clue', clue: 'damp cave' }, { id: 'b', move: 'lock', cell: 6 }]) step(b); g = JSON.parse(JSON.stringify(g)); assert.equal(H.tick(g, g.endsAt), true); assert.equal(g.history.length, 1);
});
test('a clue can be fixed or thrown out while tokens are placed, and a token taken back', () => {
  const x = game().start(), { g, ok, no } = x; no('a', 'reword', { clue: 'Fern' }); no('a', 'toss'); x.clue(); no('b', 'reword', { clue: 'Fern' }); no('a', 'reword', { clue: 'green' }); no('a', 'reword', { clue: 'two words' }); ok('b', 'lock', { cell: 7 });
  ok('a', 'reword', { clue: 'Fern' }, true, T0 + 119e3); assert.deepEqual(g.clues, ['Fern']); assert.equal(g.endsAt, T0 + 149e3); assert.ok(H.view(g).data.fixed); ok('b', 'unlock'); assert.deepEqual(g.tokens.b, { cells: [], aim: 7, gone: false }); assert.deepEqual(H.view(g).data.locked, []);
  x.all({ b: 'A1', c: 'A2', d: 'A3' }); no('b', 'unlock'); no('a', 'reword', { clue: 'Moss' }); ok('a', 'clue', { clue: 'wet moss' }); assert.ok(!H.view(g).data.fixed); ok('b', 'lock', { cell: 9 }); ok('b', 'unlock'); assert.deepEqual(g.tokens.b.cells, [0]); ok('a', 'reword', { clue: 'damp moss' }); assert.deepEqual(g.clues, ['Fern', 'damp moss']);
  const t = { ...g.turns }; ok('a', 'toss'); assert.equal(g.phase, 'picking'); assert.equal(g.giver, 'a'); assert.deepEqual(g.turns, t); assert.equal(g.pick, null); assert.equal(g.history.length, 0); assert.deepEqual(g.tokens, {}); assert.equal(H.view(g).data.tossed, 'a');
  x.clue(); x.all('A1'); no('b', 'scrap', {}, false); ok('b', 'scrap'); assert.equal(g.phase, 'picking'); x.clue(); x.all('A1'); ok('a', 'nomore'); no('a', 'reword', { clue: 'Fern' }); ok('a', 'out'); ok('b', 'scrap'); assert.equal(g.giver, 'b'); assert.equal(g.round, 1);
});
console.log(n + ' passed');
