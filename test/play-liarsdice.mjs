// Liar's Dice's rules (play/liarsdice.js) on their own: no server needed. node test/play-liarsdice.mjs
import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), H = require('../play/liarsdice.js'); let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12;
function game(ids = ['a', 'b', 'c'], opts = {}) { // they sit a, b, c and a begins
  const g = H.create(), x = { g, now: T0 };
  x.safe = () => {
    assert.deepEqual(JSON.parse(JSON.stringify(g)), g); if (g.phase !== 'bid') return; const v = H.view(g), h = JSON.parse(JSON.stringify(g)); // while bidding, the public part is the same whatever was rolled
    for (const id of h.cast) h.dice[id] = h.dice[id].map(d => d % 6 + 1); assert.deepEqual(H.view(h), v); assert.ok(!('dice' in v.data)); for (const id of g.cast) assert.deepEqual(Object.keys(H.mine(g, id)), ['dice']); assert.equal(H.mine(g, 'nobody'), null);
  };
  x.ok = (id, move, b = {}, host = true) => { assert.equal(H.act(g, P(id), { move, ...b }, host, x.now), null, move + ' by ' + id); x.safe(); };
  x.no = (id, move, b = {}, host = true) => { const was = JSON.stringify(g); assert.equal(typeof H.act(g, P(id), { move, ...b }, host, x.now), 'string', move + ' by ' + id); assert.equal(JSON.stringify(g), was); };
  x.tick = () => { x.now = g.endsAt; assert.equal(H.tick(g, x.now), true); x.safe(); };
  x.bid = (id, q, f) => x.ok(id, 'bid', { q, f }); x.nobid = (id, q, f) => x.no(id, 'bid', { q, f });
  x.dice = o => { for (const [id, l] of Object.entries(o)) { g.dice[id] = [...l].map(Number); g.left[id] = l.length; } };
  x.exact = id => x.ok(id, 'exact', { n: g.bids.length });
  ids.forEach(id => x.ok(id, 'join')); x.ok('a', 'opts', opts); x.ok('a', 'start'); g.order = ids.slice(); g.cast = ids.slice(); g.first = g.turn = 'a'; return x;
}
const low = g => H.lowest(g);
test('everybody has their dice, seen by nobody else', () => { for (const dice of [3, 4, 5]) { const { g } = game(undefined, { dice }); assert.equal(H.total(g), 3 * dice); for (const l of Object.values(g.dice)) assert.ok(l.every(d => d >= 1 && d <= 6)); } });
test('bids: higher only, in turn, and never more than there are dice', () => {
  const x = game(); assert.deepEqual(low(x.g), [null, 1, 1, 1, 1, 1]); x.no('a', 'liar'); x.nobid('b', 1, 2); x.nobid('a', 1, 1); for (const [q, f] of [[0, 3], [16, 3], [1.5, 3], ['2', 3], [2, 7], [2, 0], [2, 2.5], [2, '3'], [null, 3]]) x.nobid('a', q, f);
  x.bid('a', 3, 4); assert.deepEqual(low(x.g), [2, 4, 4, 4, 3, 3]); x.nobid('b', 3, 4); x.nobid('b', 3, 3); x.nobid('a', 5, 5); x.bid('b', 3, 5); x.bid('c', 4, 2); assert.equal(x.g.turn, 'a'); x.bid('a', 15, 6); assert.deepEqual(low(x.g), [8, null, null, null, null, null]);
});
test('wild ones: half as many to go to them, double and one to go back', () => {
  const x = game(); x.bid('a', 5, 6); x.nobid('b', 2, 1); x.bid('b', 3, 1); assert.deepEqual(low(x.g), [4, 7, 7, 7, 7, 7]); x.nobid('c', 6, 6); x.bid('c', 7, 2); x.bid('a', 4, 1); x.bid('b', 5, 1); x.bid('c', 7, 1); assert.deepEqual(low(x.g), [8, 15, 15, 15, 15, 15]); x.bid('a', 8, 1); assert.deepEqual(low(x.g), [9, null, null, null, null, null]);
});
test('plain ones are just the lowest number', () => { const x = game(undefined, { ones: 'plain' }); assert.deepEqual(low(x.g), [1, 1, 1, 1, 1, 1]); x.bid('a', 2, 1); assert.deepEqual(low(x.g), [3, 2, 2, 2, 2, 2]); x.dice({ a: '11111', b: '22222', c: '33333' }); x.bid('b', 6, 2); x.ok('c', 'liar'); x.tick(); assert.equal(x.g.res.n, 5); assert.equal(x.g.res.id, 'b'); });
test('liar: too few and the bidder loses, enough and the caller does; the loser begins', () => {
  for (const [q, id] of [[6, 'b'], [7, 'b'], [5, 'c'], [4, 'c']]) { const x = game(); x.dice({ a: '11444', b: '23456', c: '22333' }); assert.equal(x.g.dice.b.length, 5); x.bid('a', 3, 2); x.dice({ a: '11446', b: '22666', c: '33333' }); x.bid('b', q - 0, 6); x.no('a', 'liar'); x.ok('c', 'liar'); assert.equal(x.g.phase, 'count'); assert.equal(H.view(x.g).data.res, null); x.no('c', 'liar'); x.tick(); assert.equal(x.g.res.n, 6);
    const want = q > 6 ? 'b' : 'c'; assert.equal(x.g.res.id, want); assert.equal(x.g.left[want], 4); x.tick(); assert.equal(x.g.phase, 'bid'); assert.equal(x.g.turn, want); assert.equal(H.total(x.g), 14); assert.equal(x.g.round, 2); }
});
test('losing as many as you were out by, never below none', () => { for (const [q, f, id, left] of [[9, 6, 'a', 2], [4, 6, 'b', 3], [6, 6, 'b', 4], [15, 6, 'a', 0]]) { const x = game(undefined, { loss: 'gap' }); x.dice({ a: '11446', b: '22666', c: '33333' }); x.bid('a', q, f); x.ok('b', 'liar'); x.tick(); assert.equal(x.g.res.id, id); assert.equal(x.g.left[id], left); } });
test('exactly right: anybody but the bidder, for this bid; a die back or one lost', () => {
  let x = game(); x.no('b', 'exact', { n: 0 }); x.dice({ a: '6446', b: '22666', c: '33' }); x.g.left.c = 2; x.bid('a', 5, 6); x.no('a', 'exact', { n: 1 }); x.no('c', 'exact', { n: 0 }); x.no('c', 'exact', {}); x.no('z', 'exact', { n: 1 }); x.exact('c'); x.tick(); assert.deepEqual([x.g.res.hit, x.g.res.d, x.g.left.c], [true, 1, 3]); x.tick(); assert.equal(x.g.turn, 'c');
  x = game(); x.dice({ a: '66446', b: '22266', c: '33333' }); x.bid('a', 5, 6); x.exact('b'); x.tick(); assert.deepEqual([x.g.res.hit, x.g.res.d, x.g.left.b], [true, 0, 5], 'never more than you began with'); x = game(); x.dice({ a: '66446', b: '22266', c: '33333' }); x.bid('a', 4, 6); x.exact('c'); x.tick(); assert.deepEqual([x.g.res.hit, x.g.left.c], [false, 4]);
  x = game(undefined, { exact: 'off' }); x.bid('a', 1, 6); x.no('b', 'exact', { n: 1 });
});
test('last-die rounds: once each, ones aren\'t wild, the number stays; not with two left', () => {
  const x = game(undefined, { last: 'on' }); x.dice({ a: '22', b: '33333', c: '44444' }); x.bid('a', 9, 6); x.ok('b', 'liar'); x.tick(); assert.equal(x.g.left.a, 1); x.tick(); assert.equal(x.g.single, 'a'); assert.equal(H.wild(x.g), false); assert.deepEqual(low(x.g), [1, 1, 1, 1, 1, 1]); x.bid('a', 1, 1); assert.deepEqual(low(x.g), [2, null, null, null, null, null]); x.nobid('b', 2, 2);
  x.dice({ a: '1', b: '33333', c: '44444' }); x.exact('c'); x.tick(); x.tick(); assert.equal(x.g.single, null); x.g.left.a = 2; x.g.turn = 'a'; x.bid('a', 9, 6); x.ok('b', 'liar'); x.g.dice = { a: [2, 2], b: [3, 3], c: [4, 4] }; x.tick(); x.tick(); assert.equal(x.g.left.a, 1); assert.equal(x.g.single, null, 'only the first time');
  const y = game(['a', 'b'], { last: 'on' }); y.dice({ a: '22', b: '33' }); y.bid('a', 4, 6); y.ok('b', 'liar'); y.tick(); y.tick(); assert.equal(y.g.left.a, 1); assert.equal(y.g.single, null);
});
test('out of dice: the next one along begins; the last with dice wins', () => {
  const x = game(); x.dice({ a: '2', b: '3', c: '4' }); x.bid('a', 3, 6); x.ok('b', 'liar'); x.tick(); x.tick(); assert.equal(x.g.turn, 'b'); assert.deepEqual(x.g.cast, ['b', 'c']); assert.equal(H.mine(x.g, 'a'), null); x.no('a', 'bid', { q: 1, f: 2 }); x.no('a', 'exact', { n: 0 }); x.dice({ b: '3', c: '4' }); x.bid('b', 2, 6); x.ok('c', 'liar'); x.tick(); x.tick(); assert.equal(x.g.phase, 'over'); assert.equal(x.g.champ, 'c'); assert.deepEqual(H.view(x.g).result.map(p => [p.id, p.rank]), [['a', 2], ['b', 2], ['c', 1]]);
});
test('viewers see under the cups, unless the host says not', () => { let x = game(); assert.deepEqual(H.stream(x.g).dice, x.g.dice); x = game(undefined, { air: 'none' }); assert.equal(H.stream(x.g), null); });
test('leaving and coming in', () => {
  let x = game(); x.bid('a', 2, 3); x.ok('c', 'out'); assert.equal(x.g.bid, null); assert.match(x.g.note, /C left/); assert.equal(x.g.round, 1); assert.deepEqual(x.g.cast, ['a', 'b']); x.g.left.b = 2; x.ok('z', 'join'); assert.equal(x.g.left.z, 2); assert.ok(!x.g.cast.includes('z')); x.no('z', 'exact', { n: 0 }); x.g.turn = 'a'; x.bid('a', 1, 2); x.ok('b', 'liar'); x.tick(); x.tick(); assert.ok(x.g.cast.includes('z')); x.ok('c', 'join'); assert.equal(x.g.left.c, 5);
  x = game(); x.bid('a', 9, 6); x.ok('b', 'liar'); x.ok('a', 'out'); assert.equal(x.g.phase, 'count'); x.tick(); x.tick(); assert.deepEqual(x.g.cast, ['b', 'c']); x.ok('b', 'out'); assert.equal(x.g.phase, 'over'); assert.equal(x.g.champ, 'c');
});
test('the host can move any phase along, once', () => { const x = game(), s = () => ({ from: x.g.phase, round: x.g.round, turn: x.g.turn }); let k = s(); x.no('b', 'skip', k, false); x.ok('a', 'skip', k); assert.ok(x.g.bid); assert.equal(x.g.turn, 'b'); x.no('a', 'skip', k); x.ok('a', 'skip', s()); assert.equal(x.g.phase, 'count'); x.ok('a', 'skip', s()); x.ok('a', 'skip', s()); assert.equal(x.g.round, 2); });
test('out of dice: guess whether the bid is true; private until the count is done, and it changes nothing', () => {
  const x = game(['a', 'b', 'c', 'e']), { g } = x; g.left.c = g.left.e = 0; g.cast = ['a', 'b']; x.dice({ a: '22222', b: '33331' }); x.no('c', 'guess', { n: 0, yes: true }); x.bid('a', 4, 3); // five threes, with the one
  x.no('b', 'guess', { n: 1, yes: true }); x.no('z', 'guess', { n: 1, yes: true }); x.no('c', 'guess', { n: 0, yes: true }); x.no('c', 'guess', { n: 1, yes: 'yes' }); x.no('c', 'guess', { n: 1 });
  const was = JSON.stringify([H.view(g), H.stream(g), H.mine(g, 'e')]); x.ok('c', 'guess', { n: 1, yes: false }); assert.equal(JSON.stringify([H.view(g), H.stream(g), H.mine(g, 'e')]), was, 'nobody else can tell'); assert.deepEqual(H.mine(g, 'c'), { guess: false }); x.ok('c', 'guess', { n: 1, yes: true }); x.ok('e', 'guess', { n: 1, yes: false });
  x.ok('b', 'liar'); x.no('c', 'guess', { n: 1, yes: true }); assert.deepEqual(H.view(g).data.seer, {}); x.tick(); assert.deepEqual(g.res.seers, ['c']); assert.deepEqual(H.view(g).data.seer, { c: 1 }); assert.deepEqual([g.left.b, g.left.c, g.left.e], [4, 0, 0]);
  x.tick(); g.turn = 'a'; x.dice({ a: '22', b: '33' }); x.bid('a', 1, 6); x.ok('c', 'guess', { n: 1, yes: false }); x.bid('b', 2, 6); assert.equal(H.mine(g, 'c'), null, 'a new bid asks again'); x.ok('a', 'liar'); x.tick(); assert.deepEqual(g.res.seers, []); assert.deepEqual(g.seer, { c: 1 });
});
test('a game saved before there were guesses carries on', () => { const x = game(); delete x.g.hunch; delete x.g.seer; x.bid('a', 1, 2); x.g.left.c = 0; x.g.cast = ['a', 'b']; assert.deepEqual(H.view(x.g).data.seer, {}); assert.equal(H.mine(x.g, 'c'), null); x.ok('b', 'liar'); x.tick(); assert.deepEqual(x.g.res.seers, []); });
test('hundreds of whole games by chance, players dropping out now and then', () => {
  const rnd = k => Math.floor(Math.random() * k); let exact = 0;
  for (let k = 0; k < 400; k++) {
    const ids = 'abcdefgh'.slice(0, 2 + k % 7).split(''), x = game(ids, { dice: 3 + k % 3, ones: ['wild', 'plain'][k % 2], loss: ['one', 'gap'][rnd(2)], last: ['on', 'off'][rnd(2)] }), { g } = x; let steps = 0;
    while (g.phase !== 'over') {
      assert.ok(++steps < 20000, 'stuck in ' + g.phase); if (k % 5 === 0 && !rnd(200)) { const l = ids.filter(id => !g.players.find(p => p.id === id).out); if (l.length > 1) { x.ok(l[rnd(l.length)], 'out'); continue; } }
      if (g.phase !== 'bid') { x.tick(); continue; } const lo = low(g), f = [1, 2, 3, 4, 5, 6].filter(i => lo[i - 1]), other = g.cast.filter(id => g.bid && id !== g.bid.id);
      if (g.bid && !rnd(12)) { x.exact(other[rnd(other.length)]); if (H.found(g) === g.bid.q) exact++; } else if (g.bid && (!f.length || !rnd(4))) x.ok(g.turn, 'liar'); else { const i = f[rnd(f.length)]; x.bid(g.turn, Math.min(H.total(g), lo[i - 1] + rnd(2)), i); }
      for (const id of g.order) assert.ok(g.left[id] >= 0 && g.left[id] <= g.opts.dice);
    }
    assert.ok(g.champ); assert.equal(H.view(g).result.filter(p => p.rank === 1).length, 1);
  }
  assert.ok(exact > 10);
});
console.log(n, 'passed');
