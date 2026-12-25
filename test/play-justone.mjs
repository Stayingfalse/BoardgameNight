// Just One's rules (play/justone.js) on their own: no server needed. node test/play-justone.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), J = require('../play/justone.js');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12, LATER = T0 + 30e3;
function game(ids = ['a', 'b', 'c', 'd'], opts = {}) {
  const g = J.create(), ok = (id, move, x, now = T0) => assert.equal(J.act(g, P(id), { move, ...x }, true, now), null, move);
  const no = (id, move, x, now = T0) => assert.equal(typeof J.act(g, P(id), { move, ...x }, true, now), 'string', move + ' ' + JSON.stringify(x));
  ids.forEach(id => ok(id, 'join')); ok(ids[0], 'opts', opts); ok(ids[0], 'start');
  const x = { g, ok, no, set(id) { g.guesser = id; g.seat = g.players.findIndex(p => p.id === id); return x; }, // who guesses
    write(word = 'Volcano') { g.card[2] = word; ok(g.guesser, 'number', { n: 3 }); return x; },
    clues(o) { for (const [id, c] of Object.entries(o)) { const [clue, clue2] = [].concat(c); ok(id, 'clue', { clue, clue2 }); } return x; },
    toGuess(word = 'Volcano') { x.write(word); let i = 0; for (const id of g.givers.slice()) ok(id, 'clue', { clue: 'zeb' + i++, clue2: 'yak' + i++ }); ok(g.givers[0], 'show', {}, LATER); assert.equal(g.phase, 'guess'); return x; },
    round(how = 'right') { x.toGuess(); if (how === 'pass') ok(g.guesser, 'pass'); else ok(g.guesser, 'guess', { guess: how === 'right' ? 'volcano' : 'teapot' }); return x; },
    next() { ok(g.players.find(p => !p.out).id, 'next', {}, LATER); return x; } };
  return x;
}
const on = g => Object.fromEntries(g.list.map(c => [c.k, c.on]));

test('words: 400 or more, single, no doubles', () => { const W = J.WORDS; assert.ok(W.length >= 400); assert.equal(new Set(W.map(J.norm)).size, W.length); assert.ok(W.every(w => /^[a-z]+$/.test(w))); });
test('comparing: case, accents, punctuation, plurals', () => {
  for (const [a, b] of [['Café', 'cafe'], ['ice-cream', 'Icecream'], ['dog', 'Dogs'], ['bus', 'buses'], ['berry', 'berries'], ['wolf', 'wolves'], ['knife', 'knives'], ['potatoes', 'potato'], ['shoe', 'shoes'], ['Dog!', 'dog']]) assert.ok(J.same(a, b) && J.same(b, a), a + ' ' + b);
  for (const [a, b] of [['dog', 'cat'], ['a', 'as'], ['', ''], ['horse', 'house'], ['glas', 'glad']]) assert.ok(!J.same(a, b), a + ' ' + b);
  assert.ok(J.gives('volcanoes', 'volcano')); assert.ok(J.gives('Supervolcano', 'volcano')); assert.ok(!J.gives('giant', 'ant')); assert.ok(J.gives('ant-hill', 'ant')); assert.ok(!J.gives('lava', 'volcano'));
  assert.ok(J.right('The Volcanos', 'volcano') && J.right('a VOLCANO.', 'volcano')); assert.ok(!J.right('volcanic', 'volcano'));
  assert.ok(J.near('vulcano', 'volcano') && J.near('volcnao', 'volcano') && !J.near('teapot', 'volcano'));
});
test('the deck: right, pass, wrong, wrong on the last card', () => {
  const t = (total, s) => { const { won, lost, left } = J.tally({ total, log: [...s].map(c => ({ outcome: { r: 'right', w: 'wrong', p: 'pass', n: 'none' }[c] })) }); assert.equal(won + lost + left, total); return [won, lost, left]; };
  assert.deepEqual(t(13, ''), [0, 0, 13]); assert.deepEqual(t(13, 'rpn'), [1, 2, 10]); assert.deepEqual(t(13, 'rw'), [1, 2, 10]); assert.deepEqual(t(3, 'rrw'), [1, 2, 0]); assert.deepEqual(t(1, 'w'), [0, 1, 0]); assert.deepEqual(t(13, 'r'.repeat(13)), [13, 0, 0]);
});
test('three to start, ten at most; only the guesser picks', () => {
  const g = J.create(); for (const id of ['a', 'b']) J.act(g, P(id), { move: 'join' }, true, T0); assert.ok(J.act(g, P('a'), { move: 'start' }, true, T0)); for (const id of 'cdefghij') assert.equal(J.act(g, P(id), { move: 'join' }, false, T0), null); assert.ok(J.act(g, P('k'), { move: 'join' }, false, T0));
  const { g: h, ok, no } = game().set('a'); no('b', 'number', { n: 1 }); for (const bad of [0, 6, '1', 1.5, null]) no('a', 'number', { n: bad }); ok('a', 'number', { n: 5 }); no('a', 'number', { n: 5 }); assert.equal(h.phase, 'write'); assert.equal(J.mine(h, 'b').word, h.card[4]);
});
test('a round: who may do what, bad clues', () => {
  const x = game().set('a'), { g, ok, no } = x; x.write(); no('a', 'clue', { clue: 'lava' }); no('zz', 'clue', { clue: 'lava' }); for (const bad of ['', '  ', 'two words', '!!', 'x'.repeat(25), null, 7, {}]) no('b', 'clue', { clue: bad });
  no('b', 'change'); ok('b', 'clue', { clue: ' Lava ' }); ok('b', 'change'); ok('b', 'clue', { clue: 'Magma' }); no('b', 'show'); no('a', 'guess', { guess: 'volcano' }); ok('c', 'clue', { clue: 'Etna' }); assert.equal(g.phase, 'write'); ok('d', 'clue', { clue: 'Erupt' });
  assert.equal(g.phase, 'check'); no('a', 'show'); no('a', 'toggle', { k: 'b-0', on: false }); no('b', 'toggle', { k: 'nope', on: false }); no('b', 'toggle', { k: 'b-0' }); no('b', 'clue', { clue: 'x' });
  ok('c', 'show', {}, LATER); assert.equal(g.phase, 'guess'); no('b', 'guess', { guess: 'volcano' }); no('b', 'pass'); for (const bad of ['', ' . ', null]) no('a', 'guess', { guess: bad }); ok('a', 'guess', { guess: 'A Volcano' });
  assert.equal(g.phase, 'result'); assert.equal(g.found.outcome, 'right'); no('b', 'accept'); no('b', 'next'); ok('b', 'next', {}, LATER); assert.equal(g.phase, 'pick'); assert.equal(g.guesser, 'b');
});
test('matching clues cancel, the word cancels, people decide the rest', () => {
  const x = game(['a', 'b', 'c', 'd', 'e', 'f', 'h']).set('a'), { g, ok } = x; x.write().clues({ b: 'Lava', c: 'mountain', d: 'LAVAS', e: 'volcanoes', f: 'Mountains', h: 'Pompeii' });
  assert.deepEqual(on(g), { 'b-0': false, 'c-0': false, 'd-0': false, 'e-0': false, 'f-0': false, 'h-0': true }); assert.deepEqual(g.list.map(c => c.to), [0, 1, 0, null, 1, null]); assert.equal(g.list[3].why, 'word');
  ok('b', 'toggle', { k: 'b-0', on: true }); ok('h', 'toggle', { k: 'h-0', on: false }); ok('b', 'show', {}, LATER); assert.deepEqual(J.view(g).data.clues, [{ k: 'b-0', by: 'b', w: 'Lava' }]); assert.equal(J.view(g).data.hidden, 5);
});
test('showing early waits for the cards to turn over; a change of mind stops it; the deadline shows them anyway', () => {
  const x = game().set('a'), { g, ok } = x; x.write().clues({ b: 'x1', c: 'x2', d: 'x3' }); ok('b', 'show'); assert.equal(g.phase, 'check'); assert.equal(J.due(g), g.showAt); ok('c', 'toggle', { k: 'b-0', on: false }); assert.equal(g.ready, false); assert.ok(J.due(g) >= T0 + 15e3);
  assert.equal(J.tick(g, g.endsAt - 1), false); assert.equal(J.tick(g, g.endsAt), true); assert.equal(g.phase, 'guess');
});
test('every clue cancelled: the card is lost, no penalty', () => { const x = game().set('a'), { g, ok } = x; x.write().clues({ b: 'lava', c: 'lava', d: 'lava' }); ok('b', 'show', {}, LATER); assert.equal(g.phase, 'result'); assert.equal(g.found.outcome, 'none'); assert.deepEqual(J.tally(g), { won: 0, lost: 1, left: 12 }); });
test('three players write two clues each', () => {
  const x = game(['a', 'b', 'c']).set('a'), { g, ok, no } = x; x.write(); assert.equal(g.need, 2); no('b', 'clue', { clue: 'lava' }); no('b', 'clue', { clue: 'lava', clue2: 'Lavas' }); ok('b', 'clue', { clue: 'lava', clue2: 'hot' }); ok('c', 'clue', { clue: 'Hot', clue2: 'Etna' }); assert.deepEqual(on(g), { 'b-0': true, 'b-1': false, 'c-0': false, 'c-1': true });
});
test('a word nobody knows: another number, and a new card after five', () => {
  const x = game().set('a'), { g, ok, no } = x, first = g.card.slice(); ok('a', 'number', { n: 2 }); ok('b', 'clue', { clue: 'x1' }); no('a', 'unknown'); ok('c', 'unknown'); assert.equal(g.phase, 'pick'); assert.deepEqual(J.view(g).data.gone, [2]); assert.deepEqual(g.clues, {}); no('a', 'number', { n: 2 });
  for (const k of [1, 3, 4, 5]) { ok('a', 'number', { n: k }); ok('b', 'unknown'); } assert.deepEqual(g.gone, []); assert.ok(!g.card.some(w => first.includes(w))); assert.equal(g.guesser, 'a');
});
test('wrong, near and accepted', () => {
  const x = game().set('a'), { g, ok, no } = x; x.toGuess(); ok('a', 'guess', { guess: 'vulcano' }); assert.equal(g.found.near, true); assert.equal(J.view(g).data.also, 'next'); assert.deepEqual(J.tally(g), { won: 0, lost: 2, left: 11 });
  no('a', 'accept'); ok('b', 'accept'); assert.deepEqual(J.tally(g), { won: 1, lost: 0, left: 12 }); no('b', 'accept'); x.next(); assert.equal(g.phase, 'pick');
});
test('timers: writing, guessing', () => {
  const x = game(undefined, { timer: true }).set('a'), { g, ok } = x; x.write(); assert.equal(J.due(g), T0 + 60e3); ok('b', 'clue', { clue: 'lava', part: true }); J.tick(g, T0 + 60e3); assert.equal(g.phase, 'check'); assert.equal(g.list.length, 1); ok('b', 'show', {}, T0 + 90e3); assert.equal(J.due(g), T0 + 150e3); J.tick(g, T0 + 150e3); assert.equal(g.found.outcome, 'pass');
  const y = game(undefined, { timer: true }).set('a'); y.write(); J.tick(y.g, T0 + 60e3); assert.equal(y.g.phase, 'pick'); assert.equal(y.g.guesser, 'b'); assert.equal(y.g.log.length, 0); // nobody wrote: no harm
  const z = game(['a', 'b', 'c'], { timer: true }).set('a'); z.write(); z.ok('b', 'clue', { clue: 'lava', clue2: '', part: true }); assert.deepEqual(z.g.clues.b, ['lava']); const w = game().set('a'); w.write(); assert.equal(J.due(w.g), null);
});
test('secrets: nothing in the public part or the guesser\'s own; others\' clues only at the check', () => {
  const x = game().set('a'), { g, ok } = x, pub = () => JSON.stringify([J.view(g), J.mine(g, 'a'), J.mine(g, 'zz')]); g.card = ['Qone', 'Qtwo', 'Qthree', 'Qfour', 'Qfive'];
  assert.ok(!/Q/.test(pub() + JSON.stringify([J.mine(g, 'b'), J.stream(g)]))); ok('a', 'number', { n: 3 }); ok('b', 'clue', { clue: 'Wax' }); ok('c', 'clue', { clue: 'Wool' });
  assert.ok(!/Q|Wax|Wool/.test(pub())); assert.ok(!/Wax/.test(JSON.stringify(J.mine(g, 'c')) + JSON.stringify(J.stream(g)))); assert.deepEqual(J.mine(g, 'b'), { word: 'Qthree', clues: ['Wax'] }); assert.deepEqual(J.stream(g), { word: 'Qthree' });
  ok('d', 'clue', { clue: 'wax' }); assert.ok(!/Q|Wax|wax|Wool|showAt|same/.test(pub())); assert.equal(J.mine(g, 'd').list.length, 3); assert.equal(J.stream(g).list.length, 3);
  ok('d', 'show', {}, LATER); assert.ok(!/Q|Wax|wax/.test(pub())); assert.ok(/Wool/.test(pub())); assert.equal(J.mine(g, 'a'), null); ok('d', 'out'); assert.equal(J.mine(g, 'd'), null);
  ok('a', 'guess', { guess: 'candle' }); assert.ok(/Qthree/.test(pub())); assert.ok(!/Qone|Qtwo/.test(pub())); assert.equal(J.mine(g, 'b'), null);
});
test('leaving: the guesser, in every phase', () => {
  for (const ph of ['pick', 'write', 'check', 'guess', 'result']) {
    const x = game().set('a'), { g, ok } = x; if (ph === 'write') x.write(); if (ph === 'check') x.write().clues({ b: 'x1', c: 'x2', d: 'x3' }); if (ph === 'guess') x.toGuess(); if (ph === 'result') x.round(); assert.equal(g.phase, ph);
    ok('a', 'out'); if (ph === 'result') { x.next(); assert.equal(g.log.length, 1); } else assert.equal(g.log.length, 0); assert.equal(g.phase, 'pick'); assert.equal(g.guesser, 'b'); assert.equal(J.mine(g, 'c'), null);
  }
});
test('leaving: clue givers', () => {
  const x = game().set('a'), { g, ok } = x; x.write(); ok('b', 'clue', { clue: 'lava' }); ok('c', 'clue', { clue: 'hot' }); ok('d', 'out'); assert.equal(g.phase, 'check'); // was the last one writing
  const y = game().set('a'); y.write(); y.ok('b', 'clue', { clue: 'lava' }); y.ok('b', 'out'); assert.equal(y.g.phase, 'write'); y.ok('c', 'clue', { clue: 'hot' }); y.ok('d', 'clue', { clue: 'peak' }); assert.equal(y.g.list.length, 3); // what's written stays
  y.ok('c', 'show', {}, LATER); y.ok('c', 'out'); y.ok('d', 'out'); y.ok('a', 'guess', { guess: 'volcano' }); assert.equal(y.g.found.outcome, 'right'); y.next(); assert.equal(y.g.phase, 'wait'); assert.deepEqual(J.view(y.g).active, []); // the guess still counts, then it waits
  y.ok('b', 'join'); assert.equal(y.g.phase, 'wait'); y.ok('c', 'join'); assert.equal(y.g.phase, 'pick'); assert.equal(y.g.log.length, 1);
  for (const ph of ['pick', 'write', 'check']) { const z = game(['a', 'b', 'c']).set('a'); if (ph !== 'pick') z.write(); if (ph === 'check') z.clues({ b: ['x1', 'x2'], c: ['x3', 'x4'] }); assert.equal(z.g.phase, ph); z.ok('c', 'out'); assert.equal(z.g.phase, 'wait'); assert.equal(J.due(z.g), null); z.ok('c', 'join'); assert.equal(z.g.phase, 'pick'); }
});
test('joining: writes along, or waits for the next card', () => {
  const x = game().set('a'), { g, ok, no } = x; x.write(); ok('e', 'join'); assert.ok(J.mine(g, 'e').word); x.clues({ b: 'x1', c: 'x2', d: 'x3' }); assert.equal(g.phase, 'write'); ok('e', 'clue', { clue: 'x4' }); ok('f', 'join'); assert.equal(J.mine(g, 'f'), null); no('f', 'show'); ok('b', 'show', {}, LATER); ok('a', 'pass'); x.next(); for (const id of ['b', 'c', 'd', 'e', 'f', 'a']) { assert.equal(g.guesser, id); x.round().next(); }
});
test('hosts: skip costs nothing, go on with the clues there are', () => {
  const x = game().set('a'), { g, ok, no } = x; ok('b', 'skip'); assert.equal(g.guesser, 'b'); assert.equal(J.tally(g).left, 13); x.write(); no('a', 'close'); ok('a', 'clue', { clue: 'x1' }); assert.equal(typeof J.act(g, P('c'), { move: 'close' }, false, T0), 'string'); ok('a', 'close'); assert.equal(g.phase, 'check'); ok('a', 'skip'); x.round(); no('a', 'skip'); no('a', 'go'); ok('a', 'go', {}, LATER); assert.equal(g.phase, 'pick');
});
test('a full game: everyone wins, or nobody', () => {
  const x = game(undefined, { cards: 7 }), { g } = x; for (let i = 0; i < 7; i++) { x.round(i < 4 ? 'right' : 'pass'); if (i < 6) assert.equal(J.view(g).status, 'playing'); x.next(); }
  let v = J.view(g); assert.equal(v.status, 'finished'); assert.equal(v.data.won, 4); assert.equal(v.data.winner, 'win 4/7'); assert.ok(v.result.length === 4 && v.result.every(r => r.rank === 1)); assert.equal(v.data.log.length, 7);
  x.ok('a', 'again'); assert.equal(g.opts.cards, 7); x.ok('a', 'start'); assert.deepEqual(g.log, []); for (const h of ['right', 'right', 'right', 'wrong', 'wrong']) x.round(h).next(); v = J.view(g); assert.equal(v.data.winner, 'lose 3/7'); assert.ok(v.result.every(r => r.rank === 2)); // 3 right, 2 lost, then 2 more
  const y = game(undefined, { cards: 7 }); for (const h of ['right', 'pass', 'pass', 'pass', 'pass', 'pass', 'wrong']) y.round(h).next(); assert.equal(J.view(y.g).data.winner, 'lose 0/7'); // the last card wrong takes a won one
  const z = game(); z.toGuess(); z.ok('a', 'end'); assert.equal(J.view(z.g).cancelled, true); assert.equal(J.mine(z.g, 'b'), null);
});
test('saving and loading in every phase', () => {
  const x = game().set('a'), { g } = x, same = () => assert.deepEqual(JSON.parse(JSON.stringify(g)), g); same(); x.write(); same(); x.clues({ b: 'x1', c: 'x1', d: 'x3' }); same(); x.ok('b', 'show', {}, LATER); same(); x.ok('a', 'guess', { guess: 'vulcano' }); same();
  const h = JSON.parse(JSON.stringify(g)); assert.equal(J.act(h, P('b'), { move: 'accept' }, false, T0), null); assert.equal(J.tally(h).won, 1); assert.equal(h.found.outcome, 'right');
});
console.log(n + ' passed');
