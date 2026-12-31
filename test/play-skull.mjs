// Skull's rules (play/skull.js) on their own: no server needed. node test/play-skull.mjs
import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), H = require('../play/skull.js'); let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12;
function game(ids = ['a', 'b', 'c', 'd'], opts = {}) { // they sit a, b, c, d and a begins
  const g = H.create(), x = { g, now: T0 };
  x.safe = () => {
    assert.deepEqual(JSON.parse(JSON.stringify(g)), g); if (g.phase === 'setup') return; const v = H.view(g), d = v.data; for (const id of g.cast) { assert.equal(d.pile[id], g.pile[id].length); assert.ok(g.pile[id].length <= g.own[id].f + g.own[id].s || ['lost', 'starter', 'over'].includes(g.phase)); }
    // the public part is the same whatever lies face down, and whichever disc was lost
    const h = JSON.parse(JSON.stringify(g)); for (const id of h.cast) h.pile[id] = h.pile[id].map((s, i) => h.found.some(f => f.id === id && f.i === i) ? s : 1 - s); for (const id of h.order) { const o = h.own[id], k = o.f + o.s; h.own[id] = { f: k, s: 0 }; } if (h.lost) h.lost.s = 1 - h.lost.s; assert.deepEqual(H.view(h), v);
    for (const p of g.players) { const m = H.mine(g, p.id); if (m && g.lost && g.lost.id !== p.id) assert.equal(m.lost, null); }
  };
  x.ok = (id, move, b = {}, host = true) => { assert.equal(H.act(g, P(id), { move, ...b }, host, x.now), null, move + ' by ' + id); x.safe(); };
  x.no = (id, move, b = {}, host = true) => { const was = JSON.stringify(g); assert.equal(typeof H.act(g, P(id), { move, ...b }, host, x.now), 'string', move + ' by ' + id); assert.equal(JSON.stringify(g), was); };
  x.step = () => { x.now = g.endsAt; assert.equal(H.tick(g, x.now), true); x.safe(); }; x.tick = () => { x.step(); if (g.up) x.step(); }; x.turn = (id, of) => { x.ok(id, 'flip', { id: of }); x.step(); }; // a disc is picked, then shown
  x.lay = s => [...s].forEach((c, i) => x.ok(g.cast[i], 'put', { s: c === 's' })); // everyone's first disc: 'rrsr'
  ids.forEach(id => x.ok(id, 'join')); x.ok('a', 'opts', opts); x.ok('a', 'start'); g.order = ids.slice(); g.cast = ids.slice(); g.first = 'a'; return x;
}
const total = g => H.total(g), skip = x => ({ from: x.g.phase, round: x.g.round, turn: x.g.turn });
test('first discs: all at once, and you can change your mind until the last one is down', () => {
  const x = game(); assert.deepEqual(H.view(x.g).active, ['a', 'b', 'c', 'd']); x.no('a', 'bid', { n: 1 }); x.no('a', 'put', {}); x.ok('c', 'put', { s: true }); assert.deepEqual(H.mine(x.g, 'c').pile, [1]); x.ok('c', 'put', { s: false }); assert.deepEqual(x.g.pile.c, [0]);
  x.ok('a', 'put', { s: false }); x.ok('b', 'put', { s: false }); assert.equal(x.g.phase, 'place'); x.ok('d', 'put', { s: true }); assert.equal(x.g.phase, 'turn'); assert.equal(x.g.turn, 'a'); assert.equal(total(x.g), 4);
});
test('your turn: another disc or a bid; no disc you don\'t have, and nobody else\'s turn', () => {
  const x = game(); x.lay('srrr'); x.no('b', 'put', { s: false }); x.no('a', 'put', { s: true }); x.ok('a', 'put', { s: false }); assert.deepEqual(x.g.pile.a, [1, 0]); assert.equal(x.g.turn, 'b'); x.no('b', 'pass'); for (const n of [0, 6, 1.5, '2', null]) x.no('b', 'bid', { n });
  for (const id of ['b', 'c', 'd', 'a', 'b', 'c', 'd', 'a', 'b', 'c', 'd']) x.ok(id, 'put', { s: ['b', 'c', 'd'].includes(id) && x.g.pile[id].length === 1 }); assert.equal(total(x.g), 16); assert.equal(x.g.turn, 'a'); x.no('a', 'put', { s: false }); x.no('a', 'put', { s: true }); x.ok('a', 'bid', { n: 1 });
});
test('bidding: higher or pass, passed is passed, the last one left turns over', () => {
  const x = game(); x.lay('rrrr'); x.ok('a', 'bid', { n: 1 }); x.no('b', 'put', { s: false }); x.no('b', 'bid', { n: 1 }); x.ok('b', 'bid', { n: 2 }); x.ok('c', 'pass'); x.ok('d', 'pass'); x.ok('a', 'bid', { n: 3 }); assert.equal(x.g.turn, 'b'); x.ok('b', 'pass');
  assert.equal(x.g.phase, 'flip'); assert.equal(x.g.bid.id, 'a'); x.no('b', 'flip', { id: 'b' }); x.no('a', 'flip', { id: 'b' }); x.tick(); assert.equal(x.g.found.length, 1); assert.equal(x.g.endsAt, null); x.no('a', 'flip', { id: 'a' }); x.no('a', 'flip', { id: 'zz' }); x.no('a', 'flip', { id: '__proto__' });
  x.turn('a', 'c'); x.no('a', 'flip', { id: 'c' }); x.turn('a', 'b'); assert.equal(x.g.phase, 'made'); assert.equal(x.g.wins.a, 1); x.tick(); assert.equal(x.g.phase, 'place'); assert.equal(x.g.first, 'a'); assert.equal(x.g.round, 2);
});
test('a picked disc lies face down for a moment: nobody is told what it is, nothing else can be picked, and the last one takes longer', () => {
  const x = game(), wait = () => x.g.endsAt - x.now; x.lay('rrsr'); x.ok('a', 'bid', { n: 4 }); x.step(); assert.deepEqual(H.view(x.g).data.up, { id: 'a', i: 0 }); assert.deepEqual(H.view(x.g).data.found, []); const first = wait(); x.step(); assert.equal(H.view(x.g).data.up, null); assert.equal(x.g.found.length, 1);
  x.ok('a', 'flip', { id: 'b' }); assert.equal(wait(), first); for (const id of ['b', 'c']) x.no('a', 'flip', { id }); assert.equal(x.g.found.length, 1); x.step(); assert.equal(x.g.found.length, 2); x.ok('a', 'flip', { id: 'd' }); x.step();
  x.ok('a', 'flip', { id: 'c' }); assert.ok(wait() > first); assert.equal(x.g.phase, 'flip'); for (const id of 'abcd') assert.ok(!JSON.stringify(H.mine(x.g, id)).includes('up')); const j = JSON.parse(JSON.stringify(x.g)); H.tick(j, x.g.endsAt); assert.equal(j.phase, 'lose'); // (saved and loaded meanwhile)
  x.step(); assert.equal(x.g.phase, 'lose'); assert.equal(x.g.hit.of, 'c');
  const y = game(); y.lay('rrsr'); y.ok('a', 'bid', { n: 4 }); y.tick(); y.ok('a', 'flip', { id: 'c' }); y.ok('c', 'out'); assert.equal(y.g.phase, 'place'); assert.equal(H.view(y.g).data.up, null);
});
test('saying every disc on the table starts the turning at once', () => { const x = game(); x.lay('rrrr'); x.ok('a', 'bid', { n: 2 }); x.ok('b', 'bid', { n: 4 }); assert.equal(x.g.phase, 'flip'); assert.equal(x.g.bid.id, 'b'); });
test('own discs from the top down, and no more than the bid', () => { const x = game(['a', 'b', 'c']); x.lay('srr'); x.ok('a', 'put', { s: false }); x.ok('b', 'put', { s: false }); x.ok('c', 'put', { s: false }); x.ok('a', 'bid', { n: 1 }); x.ok('b', 'pass'); x.ok('c', 'pass'); x.tick(); assert.deepEqual(x.g.found, [{ id: 'a', i: 1, s: 0 }]); assert.equal(x.g.phase, 'made'); });
test('two bids won wins the game (or as many as the host set)', () => {
  for (const wins of [1, 2, 3]) { const x = game(['a', 'b', 'c'], { wins }); for (let i = 1; i <= wins; i++) { x.lay('rrr'); x.ok('a', 'bid', { n: 3 }); x.tick(); x.turn('a', 'b'); x.turn('a', 'c'); assert.equal(x.g.wins.a, i); x.tick(); } assert.equal(x.g.phase, 'over'); assert.deepEqual(H.view(x.g).result.map(p => p.rank), [1, 2, 2]); }
});
test('your own skull: you choose which disc goes, and nobody is told', () => {
  const x = game(); x.lay('srrr'); x.ok('a', 'bid', { n: 4 }); x.tick(); assert.equal(x.g.phase, 'lose'); assert.deepEqual(H.view(x.g).active, ['a']); x.no('a', 'lose', { s: true }); x.now += 3000; x.no('b', 'lose', { s: true }); x.no('a', 'lose', { i: 0 }); x.ok('a', 'lose', { s: true });
  assert.deepEqual(x.g.own.a, { f: 3, s: 0 }); assert.equal(H.mine(x.g, 'a').lost, 1); assert.equal(H.view(x.g).data.lost.left, 3); assert.ok(!('s' in H.view(x.g).data.lost)); x.tick(); assert.equal(x.g.first, 'a'); x.no('a', 'put', { s: true }); x.ok('a', 'put', { s: false });
});
test('somebody else\'s skull: they take one, blind', () => {
  const seen = new Set(); for (let k = 0; k < 60; k++) { const x = game(); x.lay('rsrr'); x.ok('a', 'bid', { n: 4 }); x.tick(); x.turn('a', 'b'); assert.deepEqual(H.view(x.g).active, ['b']); x.now += 3000; x.no('a', 'lose', { s: false }); for (const i of [-1, 4, '1', undefined]) x.no('b', 'lose', { i }); x.ok('b', 'lose', { i: 2 }); assert.equal(x.g.own.a.f + x.g.own.a.s, 3); seen.add(x.g.own.a.s); assert.equal(H.mine(x.g, 'b').lost, null); }
  assert.equal(seen.size, 2);
});
test('out of discs: whoever\'s skull it was begins; out by your own, you say who', () => {
  let x = game(); x.g.own.a = { f: 1, s: 0 }; x.lay('rrsr'); x.ok('a', 'bid', { n: 4 }); x.tick(); x.turn('a', 'c'); x.now += 3000; x.ok('c', 'lose', { i: 0 }); assert.equal(x.g.lost.left, 0); x.tick(); assert.equal(x.g.first, 'c'); assert.deepEqual(x.g.cast, ['b', 'c', 'd']); x.no('a', 'put', { s: false });
  x = game(); x.g.own.a = { f: 0, s: 1 }; x.lay('srrr'); x.ok('a', 'bid', { n: 4 }); x.tick(); x.now += 3000; x.ok('a', 'lose', { s: true }); x.tick(); assert.equal(x.g.phase, 'starter'); x.no('b', 'starter', { id: 'b' }); x.no('a', 'starter', { id: 'a' }); x.ok('a', 'starter', { id: 'd' }); assert.equal(x.g.first, 'd');
});
test('the last one with any discs wins', () => { const x = game(['a', 'b', 'c']); x.g.own.c = { f: 0, s: 0 }; x.g.cast = ['a', 'b']; x.g.own.a = { f: 1, s: 0 }; x.lay('rs'); x.ok('a', 'bid', { n: 2 }); x.tick(); x.turn('a', 'b'); x.now += 3000; x.ok('b', 'lose', { i: 0 }); x.tick(); assert.equal(x.g.phase, 'over'); assert.equal(H.view(x.g).result.find(p => p.rank === 1).id, 'b'); });
test('viewers see the skulls, unless the host says not', () => { let x = game(); x.lay('rsrr'); assert.deepEqual(H.stream(x.g).pile.b, [1]); x = game(undefined, { air: 'none' }); x.lay('rsrr'); assert.equal(H.stream(x.g), null); });
test('somebody leaves, in every phase', () => {
  let x = game(); for (const id of ['a', 'b', 'c']) x.ok(id, 'put', { s: false }); x.ok('d', 'out'); assert.equal(x.g.phase, 'turn'); x.ok('a', 'out'); assert.equal(x.g.phase, 'place'); assert.match(x.g.note, /A left/); assert.deepEqual(x.g.cast, ['b', 'c']); assert.equal(x.g.first, 'b'); x.ok('b', 'out'); assert.equal(x.g.phase, 'over'); assert.equal(x.g.champ, 'c');
  const bid = l => { const y = game(); y.lay(l); y.ok('a', 'bid', { n: 4 }); return y; };
  x = game(); x.lay('rrrr'); x.ok('a', 'bid', { n: 1 }); x.ok('a', 'out'); assert.equal(x.g.phase, 'place'); assert.equal(x.g.bid, null); x = bid('rsrr'); x.ok('c', 'out'); assert.equal(x.g.phase, 'place'); assert.equal(x.g.round, 1);
  x = bid('rsrr'); x.tick(); x.turn('a', 'b'); x.ok('b', 'out'); assert.equal(x.g.phase, 'lost'); x.tick(); assert.equal(x.g.first, 'a'); x = bid('rsrr'); x.tick(); x.turn('a', 'b'); x.ok('a', 'out'); assert.equal(x.g.phase, 'place');
  x = bid('srrr'); x.tick(); x.now += 3000; x.ok('d', 'out'); assert.equal(x.g.phase, 'lose'); x.ok('a', 'lose', { s: false }); x.ok('a', 'out'); x.tick(); assert.equal(x.g.first, 'b'); x = game(); x.g.own.a = { f: 0, s: 1 }; x.lay('srrr'); x.ok('a', 'bid', { n: 4 }); x.tick(); x.now += 3000; x.ok('a', 'lose', { s: true }); x.tick(); x.ok('a', 'out'); assert.equal(x.g.phase, 'place');
});
test('coming in: from the next round, no better off than the one with least; back again with what you had', () => { const x = game(); x.g.own.b = { f: 1, s: 1 }; x.ok('z', 'join'); assert.deepEqual(x.g.own.z, { f: 1, s: 1 }); x.no('z', 'put', { s: false }); x.lay('rrrr'); x.ok('b', 'out'); assert.ok(x.g.cast.includes('z')); x.ok('b', 'join'); assert.deepEqual(x.g.own.b, { f: 1, s: 1 }); });
test('the host can move any phase along, once', () => {
  const x = game(); let s = skip(x); x.no('b', 'skip', s, false); x.ok('a', 'skip', s); assert.equal(x.g.phase, 'turn'); x.no('a', 'skip', s); s = skip(x); x.ok('a', 'skip', s); assert.equal(x.g.turn, 'b'); x.no('a', 'skip', s); x.ok('b', 'bid', { n: 5 }); x.g.pile = { a: [0, 0], b: [0], c: [0], d: [0] }; x.no('a', 'skip', skip(x)); x.tick(); x.ok('a', 'skip', skip(x)); assert.ok(x.g.up); x.no('a', 'skip', skip(x)); x.step(); assert.equal(x.g.found.length, 2);
});
test('everybody keeps their colour when somebody leaves', () => { const x = game(), was = H.view(x.g).data.hue; assert.equal(new Set(Object.values(was)).size, 4); x.ok('b', 'out'); assert.deepEqual(H.view(x.g).data.hue, was); assert.ok(!H.view(x.g).data.order.includes('b')); });
test('hundreds of whole games by chance, players dropping out now and then', () => {
  const rnd = k => Math.floor(Math.random() * k), ends = { bids: 0, last: 0 };
  for (let k = 0; k < 400; k++) {
    const ids = 'abcdefgh'.slice(0, 3 + k % 6).split(''), x = game(ids, { wins: 1 + k % 3 }), { g } = x; let steps = 0;
    while (g.phase !== 'over') {
      assert.ok(++steps < 5000, 'stuck in ' + g.phase); if (k % 5 === 0 && !rnd(150)) { const l = ids.filter(id => !g.players.find(p => p.id === id).out); if (l.length > 1) { x.ok(l[rnd(l.length)], 'out'); continue; } }
      const who = H.view(g).active[0]; if (!who) { x.tick(); continue; } const m = H.mine(g, who); x.now += 3000;
      if (g.phase === 'place') x.ok(who, 'put', { s: !m.own.f || !!m.own.s && !rnd(3) }); else if (g.phase === 'turn') { const c = m.hand; if (c.f + c.s && rnd(3)) x.ok(who, 'put', { s: !c.f || !!c.s && !rnd(3) }); else x.ok(who, 'bid', { n: 1 + rnd(Math.min(3, total(g))) }); }
      else if (g.phase === 'bid') { if (rnd(3)) x.ok(who, 'pass'); else x.ok(who, 'bid', { n: g.bid.n + 1 }); } else if (g.phase === 'flip') { const d = H.view(g).data; if (g.endsAt) x.tick(); else { const l = g.cast.filter(id => d.down[id]); x.turn(who, l[rnd(l.length)]); } }
      else if (g.phase === 'lose') x.ok(who, 'lose', g.hit.by === who ? { s: !m.own.f } : { i: 0 }); else if (g.phase === 'starter') { const l = g.order.filter(id => g.own[id].f + g.own[id].s && !g.players.find(p => p.id === id).out); x.ok(who, 'starter', { id: l[rnd(l.length)] }); }
    }
    assert.ok(g.champ); g.wins[g.champ] >= g.opts.wins ? ends.bids++ : ends.last++; assert.equal(H.view(g).result.filter(p => p.rank === 1).length, 1);
  }
  assert.ok(ends.bids && ends.last, JSON.stringify(ends)); console.log('  ', ends);
});
console.log(n, 'passed');
