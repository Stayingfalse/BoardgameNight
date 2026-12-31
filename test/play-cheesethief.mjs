// Cheese Thief's rules (play/cheesethief.js) on their own: no server needed. node test/play-cheesethief.mjs
import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../play/cheesethief.js'); let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12, ALL = 'abcdefgh'.split('');
// a is the thief; dice as given, one per player (4 players: pairs)
function game(k, dice, opts = {}) {
  const g = C.create(), x = { g, now: T0 };
  x.ok = (id, move, b = {}, host = true) => { assert.equal(C.act(g, P(id), { move, ...b }, host, x.now), null, move + ' by ' + id); x.safe(); };
  x.no = (id, move, b = {}, host = true) => { const was = JSON.stringify(g); assert.equal(typeof C.act(g, P(id), { move, ...b }, host, x.now), 'string', move + ' by ' + id); assert.equal(JSON.stringify(g), was); };
  x.tick = () => { x.now = C.due(g); assert.equal(C.tick(g, x.now), true); x.safe(); };
  x.until = f => { for (let i = 0; i < 40 && !f(); i++) x.tick(); assert.ok(f()); }; x.hour = h => x.until(() => g.phase === 'night' && g.hour === h);
  x.my = id => C.mine(g, id);
  x.safe = () => { // saves and loads; before the reveal nothing public gives anybody away
    assert.deepEqual(JSON.parse(JSON.stringify(g)), g); if (['setup', 'reveal', 'scores', 'over'].includes(g.phase)) return; const v = C.view(g), d = v.data, s = JSON.stringify(d);
    assert.ok(!/thief"|helper|awake|dice|wake|stolen|peek|notes/.test(s), s); if (g.phase === 'night' || g.phase === 'hands') { assert.deepEqual(v.active, []); for (const [id, m] of g.cast.map(i => [i, x.my(i)])) if (m && !m.awake && g.phase === 'night') assert.ok(!('gone' in m) && !('took' in m), id); }
    for (const id of g.cast) { const m = x.my(id); if (!m || id === g.thief) continue; const seen = m.notes.some(z => z.thief); if (!seen && !(m.helper && g.size !== 7)) assert.ok(m.thief === undefined && !m.took, id + ' knows the thief'); }
    if (g.opts.air === 'none') assert.equal(C.stream(g), null);
  };
  ALL.slice(0, k).forEach(id => x.ok(id, 'join')); x.ok('a', 'opts', opts); x.ok('a', 'start');
  g.thief = 'a'; if (g.mouse) g.mouse = 'b'; g.cast.forEach((id, i) => { g.dice[id] = k === 4 ? dice[i] : [dice[i]]; g.wake[id] = k === 4 ? id === 'a' ? [...new Set(dice[i])] : [dice[i][0]] : [dice[i]]; });
  x.night = () => { for (const id of g.cast) x.ok(id, 'look', k === 4 && id !== 'a' ? { h: g.wake[id][0] } : {}); x.tick(); assert.equal(g.phase, 'night'); }; x.votes = o => { for (const [id, v] of Object.entries(o)) x.ok(id, 'vote', { v }); if (g.phase === 'vote') x.until(() => g.phase === 'reveal'); };
  x.day = () => x.until(() => g.phase === 'day'); x.vote = () => { x.day(); for (const id of g.cast) if (g.phase === 'day') x.ok(id, 'ready'); assert.equal(g.phase, 'vote'); }; return x;
}
test('4 to 8 players, one thief, a die each', () => {
  const g = C.create(); for (const id of 'abc') C.act(g, P(id), { move: 'join' }, true, T0); assert.ok(C.act(g, P('a'), { move: 'start' }, true, T0)); for (const id of 'defgh') assert.equal(C.act(g, P(id), { move: 'join' }, false, T0), null); assert.ok(C.act(g, P('i'), { move: 'join' }, false, T0));
  assert.equal(C.act(g, P('a'), { move: 'start' }, true, T0), null); assert.equal(ALL.filter(id => C.mine(g, id).role === 'thief').length, 1); assert.ok(ALL.every(id => C.mine(g, id).dice.length === 1 && C.mine(g, id).dice[0] >= 1 && C.mine(g, id).dice[0] <= 6));
});
test('the night: alone you may look under one cup; the cheese goes at the thief\'s hour', () => {
  const x = game(6, [3, 1, 3, 5, 5, 6]), { g, ok, no, my } = x; no('b', 'peek', { id: 'a' }); x.night(); no('b', 'peek', { id: 'a' }); x.hour(1); assert.deepEqual(my('b').awake, ['b']); assert.equal(my('b').gone, false); assert.equal(my('c').awake, undefined);
  no('c', 'peek', { id: 'a' }); no('b', 'peek', { id: 'b' }); no('b', 'peek', { id: 'z' }); no('a', 'take'); ok('b', 'peek', { id: 'a' }); assert.equal(my('b').notes[0].die, 3); no('b', 'peek', { id: 'c' });
  assert.deepEqual(C.stream(g).peek, { by: 'b', of: 'a', die: 3 }); x.hour(2); assert.deepEqual(C.stream(g).awake, []); x.hour(3); assert.deepEqual(my('c').awake, ['a', 'c']); no('c', 'peek', { id: 'b' }); no('c', 'take'); no('a', 'peek', { id: 'b' }); assert.equal(my('c').took, null);
  ok('a', 'take'); no('a', 'take'); assert.equal(my('c').took, 'a'); assert.equal(C.stream(g).took, true); x.hour(5); assert.equal(my('d').gone, true); assert.equal(my('d').canPeek, false); assert.equal(my('d').took, null); x.hour(6); ok('f', 'peek', { id: 'd' }); assert.equal(my('f').notes[0].die, 5);
});
test('a thief who does nothing still takes it; every hour lasts the same', () => { const x = game(6, [3, 1, 2, 5, 5, 6]); x.night(); x.hour(2); const t = [x.g.endsAt]; x.hour(3); t.push(x.g.endsAt); x.tick(); assert.equal(x.g.stolen, 3); assert.equal(x.g.hour, 3); assert.equal(x.g.endsAt, t[1]); x.tick(); assert.equal(x.g.hour, 4); t.push(x.g.endsAt); assert.equal(t[2] - t[1], t[1] - t[0]); });
test('5 players: whoever sees the thief is the helper, the thief picks when there are more', () => {
  let x = game(5, [2, 2, 4, 5, 6]); x.night(); x.hour(2); x.ok('a', 'take'); assert.deepEqual(x.g.helpers, ['b']); assert.equal(x.my('b').helper, true); assert.equal(x.my('b').thief, 'a'); x.day(); assert.deepEqual(x.my('a').helpers, ['b']); assert.equal(x.my('c').helper, undefined);
  x = game(5, [2, 2, 2, 5, 6]); x.night(); x.hour(2); x.no('a', 'help', { id: 'b' }); x.ok('a', 'take'); assert.deepEqual(x.my('a').pickFrom, ['b', 'c']); x.no('a', 'help', { id: 'd' }); x.no('b', 'help', { id: 'c' }); x.ok('a', 'help', { id: 'c' }); x.day(); assert.deepEqual(x.g.helpers, ['c']);
  x = game(5, [2, 2, 2, 5, 6]); x.night(); x.hour(2); x.ok('a', 'take'); x.day(); assert.equal(x.g.helpers.length, 1); assert.ok('bc'.includes(x.g.helpers[0])); x = game(5, [1, 2, 3, 5, 6]); x.night(); x.day(); assert.deepEqual(x.g.helpers, []);
});
test('6 to 8: helpers are picked after the night, and who knows whom', () => {
  let x = game(6, [1, 2, 3, 4, 5, 6]); x.night(); x.until(() => x.g.phase === 'hands'); assert.equal(x.my('a').need, 1); x.no('b', 'help', { id: 'c' }); x.no('a', 'help', { id: 'a' }); x.ok('a', 'help', { id: 'b' }); x.ok('a', 'help', { id: 'c' }); assert.deepEqual(x.g.helpers, ['c']); assert.equal(x.my('c').helper, undefined); x.day(); assert.equal(x.my('c').thief, 'a');
  x = game(7, [1, 2, 3, 4, 5, 6, 6]); x.night(); x.until(() => x.g.phase === 'hands'); x.ok('a', 'help', { id: 'b' }); x.ok('a', 'help', { id: 'c' }); x.no('a', 'help', { id: 'd' }); x.ok('a', 'help', { id: 'c' }); x.ok('a', 'help', { id: 'd' }); x.day(); assert.deepEqual(x.my('b').helpers, ['d']); assert.equal(x.my('b').thief, undefined); assert.deepEqual(x.my('a').helpers, ['b', 'd']);
  x = game(8, [1, 2, 3, 4, 5, 6, 6, 6]); x.night(); x.day(); assert.equal(x.g.helpers.length, 2); assert.equal(x.my(x.g.helpers[0]).thief, 'a'); assert.equal(C.stream(x.g).helpers.length, 2);
});
test('4 players: two dice, the others choose their hour, nobody peeks, no helpers', () => {
  const x = game(4, [[2, 5], [1, 3], [2, 4], [6, 6]]); x.no('b', 'look'); x.no('b', 'look', { h: 5 }); x.ok('b', 'look', { h: 3 }); x.ok('a', 'look'); x.ok('c', 'look', { h: 2 }); x.ok('d', 'look', { h: 6 }); x.tick(); x.hour(1); assert.equal(x.my('b').awake, undefined); x.hour(2); assert.deepEqual(x.my('c').awake, ['a', 'c']);
  x.hour(3); assert.equal(x.g.stolen, 0); x.no('b', 'peek', { id: 'a' }); x.hour(5); assert.equal(x.my('a').canTake, true); x.hour(6); assert.equal(x.g.stolen, 5); assert.equal(x.my('d').gone, true); x.day(); assert.deepEqual(x.g.helpers, []);
});
test('votes: caught, away, level, nobody, changing your mind', () => {
  const go = (v, how, got, k = 6, o) => { const x = game(k, [1, 2, 3, 4, 5, 6], o); x.night(); x.until(() => x.g.phase === 'hands'); x.ok('a', 'help', { id: 'f' }); x.vote(); x.no('b', 'vote', { v: 'b' }); x.no('b', 'vote', { v: 'z' }); x.votes(v); if (x.g.phase === 'vote') x.tick(); assert.equal(x.g.found.how, how); assert.deepEqual(x.g.found.got, got); return x; };
  go({ a: 'b', b: 'a', c: 'a', d: 'a', e: 'b', f: 'b' }, 'caught', { b: 1, c: 1, d: 1, e: 1 }); go({ a: 'b', b: 'a', c: 'b', d: 'f', e: 'b', f: 'b' }, 'away', { a: 2, f: 2 }); go({ a: 'f', b: 'f', c: 'f' }, 'away', { a: 2, f: 2 });
  const x = game(5, [1, 2, 3, 4, 5]); x.night(); x.vote(); x.tick(); assert.equal(x.g.found.how, 'away'); assert.deepEqual(x.g.found.top, []);
  const y = game(5, [1, 2, 3, 4, 5]); y.night(); y.vote(); for (const id of 'bcde') y.ok(id, 'vote', { v: 'a' }); y.ok('a', 'vote', { v: 'b' }); assert.equal(y.g.closing, true); assert.equal(y.g.endsAt, y.now + 5e3); y.ok('b', 'vote', { v: 'c' }); y.tick(); assert.deepEqual(y.g.found.votes.b, 'c');
});
test('the Fall Mouse wins alone with the most votes, level or helping', () => {
  const x = game(6, [1, 2, 3, 4, 5, 6], { mouse: true }); assert.equal(x.my('b').role, 'mouse'); x.night(); x.until(() => x.g.phase === 'hands'); x.ok('a', 'help', { id: 'b' }); x.vote(); x.votes({ a: 'b', b: 'a', c: 'b', d: 'a', e: 'c', f: 'c' }); assert.equal(x.g.found.how, 'mouse'); assert.deepEqual(x.g.found.got, { b: 3 });
  const y = game(6, [1, 2, 3, 4, 5, 6], { mouse: true }); y.night(); y.until(() => y.g.phase === 'hands'); y.ok('a', 'help', { id: 'b' }); y.vote(); y.votes({ a: 'c', b: 'c', c: 'd', d: 'c', e: 'c', f: 'c' }); assert.deepEqual(y.g.found.got, { a: 2 }); assert.equal(game(5, [1, 2, 3, 4, 5], { mouse: true }).g.mouse, null);
});
test('more than half ready starts the vote; ready can be taken back', () => { const x = game(5, [1, 2, 3, 4, 5]); x.night(); x.day(); x.ok('a', 'ready'); x.ok('b', 'ready'); x.ok('b', 'ready'); assert.deepEqual(x.g.ready, ['a']); x.ok('b', 'ready'); assert.equal(x.g.phase, 'day'); x.ok('c', 'ready'); assert.equal(x.g.phase, 'vote'); });
test('leaving and joining in every phase', () => {
  let x = game(5, [1, 2, 3, 4, 5]); x.ok('b', 'out'); assert.equal(x.g.phase, 'cards'); assert.equal(x.g.size, 4); x.ok('c', 'out'); assert.equal(x.g.phase, 'scores'); assert.ok(x.g.dropped); x.no('a', 'next'); x.ok('b', 'join'); x.ok('a', 'next'); assert.equal(x.g.round, 1);
  x = game(5, [3, 2, 3, 4, 5]); x.night(); x.ok('z', 'join'); assert.equal(x.my('z'), null); x.hour(2); x.ok('b', 'out'); x.ok('a', 'out'); assert.match(x.g.dropped, /thief/); x = game(6, [1, 2, 3, 4, 5, 6]); x.night(); x.until(() => x.g.phase === 'hands'); x.ok('a', 'help', { id: 'b' }); x.ok('b', 'out'); assert.deepEqual(x.g.helpers, []); x.day(); assert.equal(x.g.helpers.length, 1);
  x.ok('f', 'ready'); x.ok('f', 'out'); if (x.g.phase === 'day') { x.ok('a', 'ready'); x.ok('c', 'ready'); x.ok('d', 'ready'); } assert.equal(x.g.phase, 'vote'); x.ok('c', 'vote', { v: 'd' }); x.ok('d', 'out'); assert.equal(x.g.votes.c, undefined); x.no('c', 'vote', { v: 'd' }); x.ok('c', 'out'); assert.equal(x.g.phase, 'scores');
});
test('out and back in the middle of your hour: you sleep through it', () => { const x = game(5, [1, 3, 3, 4, 5]); x.night(); x.hour(2); x.ok('b', 'out'); x.hour(3); x.ok('b', 'join'); assert.ok(C.stream(x.g)); assert.deepEqual(C.stream(x.g).awake, ['c']); assert.ok(!x.my('b').awake); x.no('b', 'peek', { id: 'c' }); });
test('eyes closed: longer hours, all the same length, and still nothing for sleepers', () => {
  const x = game(6, [2, 1, 3, 4, 5, 6], { night: 'eyes' }); x.night(); const len = []; let h = 0, t = 0; x.until(() => { if (x.g.phase === 'night' && x.g.hour !== h) { if (h) len.push(x.now - t); h = x.g.hour; t = x.now; } return x.g.phase === 'hands'; });
  assert.deepEqual([...new Set(len)], [16e3]); assert.equal(x.my('c').awake, undefined); assert.equal(C.view(x.g).data.opts.night, 'eyes'); assert.ok(!JSON.stringify(C.view(x.g)).includes('stolen'));
});
test('rounds, points and the result', () => {
  const x = game(5, [1, 2, 3, 4, 5], { rounds: 1 }); x.night(); x.vote(); x.votes({ a: 'b', b: 'a', c: 'a', d: 'a', e: 'a' }); const f = C.view(x.g).data.found; assert.equal(f.thief, 'a'); assert.equal(f.stolen, 1); x.tick(); assert.equal(x.g.phase, 'over'); const r = C.view(x.g).result; assert.deepEqual(r.filter(p => p.rank === 1).map(p => p.id), ['b', 'c', 'd', 'e']); assert.equal(r[0].rank, 5);
  const y = game(5, [1, 2, 3, 4, 5], { air: 'none' }); y.night(); y.no('b', 'skip', { from: 'night' }); y.no('b', 'skip', { from: 'day' }, false); y.day(); y.ok('a', 'skip', { from: 'day' }); y.no('a', 'skip', { from: 'day' }); y.ok('a', 'skip', { from: 'vote' }); y.ok('a', 'skip', { from: 'reveal' }); assert.equal(y.g.phase, 'scores'); y.ok('a', 'next'); assert.equal(y.g.round, 2); y.ok('a', 'end'); assert.equal(C.view(y.g).result.length, 5);
});
test('the hour you say you woke at: true or not, changed, taken back, shown again at the reveal', () => {
  const x = game(6, [1, 2, 3, 4, 5, 6]), { g, ok, no } = x; no('b', 'claim', { h: 2 }); x.night(); x.hour(2); no('b', 'claim', { h: 2 }); x.day(); assert.deepEqual(C.view(g).data.claims, {});
  for (const h of [7, -1, 1.5, '2', null, undefined]) no('b', 'claim', { h }); ok('z', 'join'); no('z', 'claim', { h: 2 }); ok('a', 'claim', { h: 4 }); ok('b', 'claim', { h: 2 }); ok('c', 'claim', { h: 3 }); ok('c', 'claim', { h: 5 }); ok('b', 'claim', { h: 0 }); ok('b', 'claim', { h: 0 }); assert.deepEqual(C.view(g).data.claims, { a: 4, c: 5 });
  ok('c', 'out'); assert.deepEqual(C.view(g).data.claims, { a: 4 }); ok('a', 'skip', { from: 'day' }); no('b', 'claim', { h: 2 }); assert.deepEqual(C.view(g).data.claims, { a: 4 }); x.until(() => g.phase === 'reveal'); assert.deepEqual(g.found.claims, { a: 4 }); x.until(() => g.phase === 'scores'); ok('a', 'next'); assert.deepEqual(C.view(g).data.claims, {});
  const y = game(5, [1, 2, 3, 4, 5]); y.night(); y.day(); delete y.g.claims; assert.deepEqual(C.view(y.g).data.claims, {}); y.ok('b', 'claim', { h: 1 }); assert.equal(y.g.claims.b, 1); // a game saved before there were any
});
test('helpers picked: morning comes a few seconds later, not with eyes closed', () => {
  const x = game(7, [1, 2, 3, 4, 5, 6, 6]); x.night(); x.until(() => x.g.phase === 'hands'); const end = x.g.endsAt; x.ok('a', 'help', { id: 'b' }); assert.equal(x.g.endsAt, end); x.ok('a', 'help', { id: 'c' }); assert.equal(x.g.endsAt, x.now + 5e3); x.ok('a', 'help', { id: 'c' }); assert.equal(x.g.endsAt, end); x.ok('a', 'help', { id: 'd' }); x.ok('d', 'out'); assert.equal(x.g.endsAt, end); x.ok('a', 'help', { id: 'e' });
  x.tick(); assert.equal(x.g.phase, 'day'); assert.deepEqual(x.g.helpers, ['b', 'e']); assert.equal(C.view(x.g).data.closing, false);
  const y = game(6, [1, 2, 3, 4, 5, 6], { night: 'eyes' }); y.night(); y.until(() => y.g.phase === 'hands'); const e = y.g.endsAt; y.ok('a', 'help', { id: 'b' }); assert.equal(y.g.endsAt, e);
});
test('only the thief sees when their paw goes by itself', () => { const x = game(6, [3, 3, 2, 5, 5, 6]); x.night(); x.hour(3); assert.equal(x.my('a').auto, x.g.auto); assert.ok(x.g.auto); assert.equal(x.my('b').auto, null); assert.ok(!('auto' in C.view(x.g).data)); });
console.log(n + ' passed');
