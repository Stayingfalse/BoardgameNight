// A Fake Artist's rules (play/fakeartist.js) on their own: no server needed. node test/play-fakeartist.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), F = require('../play/fakeartist.js'), WORDS = require('../play/fakeartist-words.js');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12, LINE = [100, 100, 300, 120, 500, 400], WORD = 'Zebracorn';
function game(ids = ['a', 'b', 'c', 'd', 'e'], opts = {}) {
  const g = F.create(), ok = (id, move, x, now = T0) => assert.equal(F.act(g, P(id), { move, ...x }, true, now), null, `${id} ${move} ${JSON.stringify(x)}`), no = (id, move, x, host = true) => { const was = JSON.stringify(g); assert.equal(typeof F.act(g, P(id), { move, ...x }, host, T0), 'string', `${id} ${move} ${JSON.stringify(x)}`); assert.equal(JSON.stringify(g), was); };
  ids.forEach(id => ok(id, 'join')); ok('a', 'opts', { goal: 'endless', ...opts });
  const x = { g, ok, no, start() { ok('a', 'start'); this.fix(); }, fix() { if (g.phase === 'look') { g.words = [WORD, 'Stripy horse']; g.cat = 'Beasts'; } },
    look() { for (const id of g.art.slice()) ok(id, 'ready'); }, draw() { while (g.phase === 'draw') ok(g.queue[0], 'line', { turn: g.turn, pts: LINE }); },
    vote(to) { for (const id of g.art.slice()) if (g.phase === 'vote') ok(id, 'vote', { id: id === to ? g.art.find(q => q !== to) : to }); }, tick() { assert.equal(F.tick(g, g.endsAt - 1), false); assert.equal(F.tick(g, g.endsAt), true); },
    to(phase) { const o = ['look', 'draw', 'vote', 'count', 'unmask', 'guess', 'judge', 'scores']; for (const p of o.slice(0, o.indexOf(phase))) ({ look: () => this.look(), draw: () => this.draw(), vote: () => this.vote(g.fake), count: () => this.tick(), unmask: () => this.tick(), guess: () => ok(g.fake, 'guess', { guess: 'moggy' }), judge: () => this.tick() })[p](); assert.equal(g.phase, phase); } };
  return x;
}
const real = g => g.art.filter(i => i !== g.fake), leave = (g, id) => assert.equal(F.drop(g, id, T0), null);

test('the word list: 150+, 10+ categories, no doubles, no word given away by its category', () => {
  assert.ok(WORDS.length >= 150); assert.ok(new Set(WORDS.map(w => w[0])).size >= 10); assert.equal(new Set(WORDS.map(w => w[1].toLowerCase())).size, WORDS.length);
  for (const w of WORDS) { assert.ok(w.every(s => typeof s === 'string' && s && s === s.trim() && s.length <= 30), w.join()); assert.ok(!w[0].toLowerCase().includes(w[1].toLowerCase())); }
});
test('four to ten players, only hosts start', () => {
  const x = game(['a', 'b', 'c']); x.no('a', 'start'); x.ok('d', 'join'); x.no('b', 'start', {}, false); x.start(); assert.equal(x.g.phase, 'look');
  const y = game([...'abcdefghij']); y.no('k', 'join'); y.start(); assert.equal(new Set(Object.values(y.g.col)).size, 10);
});
test('a round: look, two lines each in turn, vote, unmask', () => {
  const x = game(), { g, ok, no } = x; no('a', 'ready'); x.start(); no('zz', 'ready'); assert.deepEqual([...g.art].sort(), ['a', 'b', 'c', 'd', 'e']); assert.ok(g.art.includes(g.fake));
  no('a', 'line', { turn: g.turn, pts: LINE }); no('a', 'vote', { id: 'b' }); x.look(); assert.equal(g.phase, 'draw'); const order = g.art.slice(), who = [];
  while (g.phase === 'draw') { const me = g.queue[0], other = order.find(i => i !== me); who.push(me); no(other, 'line', { turn: g.turn, pts: LINE }); no(me, 'line', { turn: g.turn - 1, pts: LINE }); ok(me, 'line', { turn: g.turn, pts: LINE }); }
  assert.deepEqual(who, [...order, ...order]); assert.equal(g.strokes.length, 10); assert.deepEqual(F.dec(g.strokes[0].p), LINE); assert.equal(g.phase, 'vote');
  no('a', 'vote', { id: 'a' }); no('a', 'vote', { id: 'zz' }); no('a', 'vote', {}); no('a', 'vote', { id: '__proto__' }); ok('a', 'vote', { id: 'b' }); ok('a', 'vote', { id: 'c' }); assert.equal(g.votes.a, 'c'); // may change
  x.vote(g.fake); assert.equal(g.phase, 'count'); x.tick(); assert.equal(g.phase, 'unmask'); x.tick(); assert.equal(g.phase, 'guess');
});
test('the line being drawn: in batches, undone, checked, and only from the one whose turn it is', () => {
  const x = game(), { g, ok, no } = x; x.start(); x.look(); const me = g.queue[0], o = g.queue[1], ink = (id, at, pts, turn = g.turn) => { ok(id, 'ink', { turn, at, pts }); return F.live(g, P(id), { move: 'ink', turn, at, pts }); };
  assert.deepEqual(ink(me, 0, [1, 2, 3, 4]), { by: me, turn: g.turn, at: 0, p: '01020304' }); assert.equal(ink(me, 2, [1000, 750]).p, 'rsku'); assert.deepEqual(F.dec(F.view(g).data.pen.p), [1, 2, 3, 4, 1000, 750]);
  assert.equal(ink(o, 0, [9, 9]), null); assert.equal(ink(me, 0, [9, 9], g.turn - 1), null); assert.equal(ink(me, 7, [9, 9]), null); assert.equal(g.pen.p.length, 12); // someone else, too late, a gap: dropped quietly
  for (const bad of [null, 'x', [1], [1, 'a'], [-1, 0], [1001, 0], [0, 751], [NaN, 1], [1, null], [Infinity, 1], Array(1202).fill(1)]) { no(me, 'ink', { turn: g.turn, at: 0, pts: bad }); no(me, 'line', { turn: g.turn, pts: bad }); }
  for (const at of [-1, .5, '0', undefined, 600]) no(me, 'ink', { turn: g.turn, at, pts: [1, 1] });
  assert.equal(ink(me, 0, []).p, ''); assert.equal(g.pen.p, ''); no(me, 'line', { turn: g.turn, pts: [] }); no(me, 'line', { turn: g.turn, pts: [5, 5, 8, 9, 5, 5] }); assert.equal(g.queue[0], me);
  const long = Array.from({ length: 1200 }, (_, i) => i % 2 ? Math.round(375 + 370 * Math.sin(i)) : Math.round(i / 1.21)); ok(me, 'line', { turn: g.turn, pts: long }); assert.ok(g.strokes[0].p.length <= 600);
  const s = F.dec(g.strokes[0].p); assert.deepEqual([s[0], s.at(-1)], [long[0], long.at(-1)]); assert.equal(g.pen.p, '');
  assert.deepEqual(F.thin([0, 0, 50, 0, 100, 0, 100, 100]), [0, 0, 100, 0, 100, 100]); assert.deepEqual(F.thin([0, 0, 100, 0, 100, 100, 0, 100, 0, 0]), [0, 0, 100, 0, 100, 100, 0, 100, 0, 0]); // a closed shape stays
});
test('the turn timer: what\'s drawn counts, a dot or nothing doesn\'t', () => {
  const x = game(undefined, { timer: 30 }), { g, ok } = x; x.start(); x.look(); assert.equal(g.endsAt, T0 + 30e3); const [a, b, c] = g.queue;
  ok(a, 'ink', { turn: g.turn, at: 0, pts: LINE }); x.tick(); assert.equal(g.strokes.length, 1); assert.equal(g.strokes[0].by, a); assert.equal(g.queue[0], b); x.tick(); ok(c, 'ink', { turn: g.turn, at: 0, pts: [5, 5] }); x.tick(); assert.equal(g.strokes.length, 1); assert.equal(g.pen.p, '');
  const y = game(undefined, { timer: 0 }); y.start(); y.look(); assert.equal(F.due(y.g), null); y.draw(); assert.equal(F.due(y.g), null);
});
test('scoring: caught and wrong, caught and right, not caught, a tie, no votes', () => {
  let x = game(), g = x.g; x.start(); x.to('guess'); const f = g.fake; x.no(real(g)[0], 'guess', { guess: 'x' }); x.no(f, 'guess', { guess: ' ' }); x.ok(f, 'guess', { guess: 'moggy' }); assert.equal(g.phase, 'judge'); x.no(f, 'judge', { ok: true }); const [p, q, r] = real(g); x.no(p, 'judge', { ok: 'yes' });
  x.ok(p, 'judge', { ok: false }); assert.equal(g.phase, 'judge'); x.ok(q, 'judge', { ok: false }); assert.equal(g.phase, 'scores'); assert.deepEqual(g.pts, Object.fromEntries(g.art.filter(i => i !== f).map(i => [i, 1]))); // half say no: it can't pass
  x = game(); g = x.g; x.start(); x.to('judge'); for (const i of real(g).slice(0, 3)) x.ok(i, 'judge', { ok: true }); assert.equal(g.phase, 'scores'); assert.deepEqual(g.pts, { [g.fake || g.last.fake]: 2 }); assert.equal(g.last.right, true);
  x = game(); g = x.g; x.start(); x.to('guess'); x.ok(g.fake, 'guess', { guess: 'the stripey horses' }); assert.equal(g.phase, 'scores'); assert.deepEqual(g.pts, { [g.last.fake]: 2 });
  x = game(); g = x.g; x.start(); x.to('vote'); x.vote(real(g)[0]); assert.equal(g.caught, false); x.tick(); x.tick(); assert.equal(g.phase, 'scores'); assert.deepEqual(g.last.got, { [g.last.fake]: 2 });
  x = game(); g = x.g; x.start(); x.to('vote'); const [u, v, w, z] = real(g), k = g.fake; x.ok(u, 'vote', { id: k }); x.ok(v, 'vote', { id: k }); x.ok(w, 'vote', { id: u }); x.ok(z, 'vote', { id: u }); x.ok(k, 'vote', { id: v }); assert.equal(g.tally.accused, null); x.tick(); x.tick(); assert.deepEqual(g.pts, { [k]: 2 });
  x = game(); g = x.g; x.start(); x.to('vote'); x.ok('a', 'skip'); assert.equal(g.tally.accused, null); assert.equal(g.caught, false);
});
test('the guess is read kindly, but not too kindly', () => {
  for (const [a, w, r] of [['Hedge hog', ['hedgehog'], 1], ['a HEDGEHOGS!', ['hedgehog'], 1], ['hegdehog', ['hedgehog'], 1], ['mouse', ['house'], 0], ['cat', ['bat'], 0], ['plane', ['aeroplane', 'airplane', 'plane'], 1], ['cafe', ['Café'], 1], ['fish & chips', ['fish and chips'], 1], ['the', ['the'], 1], ['', ['x'], 0], ['?!', ['x'], 0],
    ['birds nest', ['bird\'s nest'], 1], ['strawberries', ['strawberry'], 1], ['drum', ['drums'], 1], ['buses', ['bus'], 1], ['foxes', ['fox'], 1], ['horses', ['horse'], 1], ['cap', ['cape'], 0], ['hog', ['hedgehog'], 0]]) assert.equal(F.same(a, w), !!r, a + ' / ' + w);
  for (const w of WORDS) for (const v of WORDS) if (v !== w) assert.ok(!F.same(v[1], w.slice(1)), v[1] + ' / ' + w[1]); // no word passes for another
});
test('a Question Master sets the word, doesn\'t draw or vote, scores with the fake, and passes it on', () => {
  const x = game(undefined, { words: 'qm' }), { g, ok, no } = x; ok('a', 'start'); const qm = g.qm, o = ['a', 'b', 'c', 'd', 'e'].filter(i => i !== qm); assert.equal(g.phase, 'topic'); assert.deepEqual(F.view(g).active, [qm]);
  no(o[0], 'topic', { cat: 'Beasts', word: WORD }); no(o[0], 'idea'); no(qm, 'topic', { cat: 'x', word: ' ' }); no(qm, 'topic', { cat: 'Zebracorns', word: WORD }); no(qm, 'topic', { cat: 'x', word: '!!' }); no(qm, 'topic', { cat: {}, word: 3 });
  ok(qm, 'idea'); const idea = F.mine(g, qm).idea; assert.equal(idea.length, 2); assert.equal(F.mine(g, o[0]), null); assert.ok(!JSON.stringify(F.view(g)).includes(idea[1])); assert.equal(F.stream(g), null);
  ok(qm, 'topic', { cat: 'Beasts', word: WORD }); assert.deepEqual([...g.art].sort(), o); assert.notEqual(g.fake, qm); assert.deepEqual(F.mine(g, qm), { word: WORD, qm: true }); no(qm, 'ready');
  x.to('vote'); no(qm, 'vote', { id: o[0] }); x.vote(real(g)[0]); x.tick(); x.tick(); assert.deepEqual(g.pts, { [g.last.fake]: 2, [qm]: 2 });
  ok('a', 'next'); assert.notEqual(g.qm, qm); const q2 = g.qm; ok(g.qm, 'topic', { cat: 'Beasts', word: 'Hedgehog' }); assert.equal(g.phase, 'look');
  ok('a', 'redeal'); assert.equal(g.qm, q2); assert.equal(g.round, 2); x.tick(); assert.equal(g.phase, 'look'); assert.ok(WORDS.some(w => w[1] === g.words[0])); // out of time: the site finds a word
  x.to('judge'); assert.deepEqual(F.view(g).active, [g.qm]); no(real(g)[0], 'judge', { ok: true }); ok(g.qm, 'judge', { ok: true }); assert.equal(g.last.right, true);
});
test('everyone is Question Master in turn', () => { const x = game(undefined, { words: 'qm' }), s = []; x.start(); for (let i = 0; i < 5; i++) { s.push(x.g.qm); x.ok('a', 'skip'); x.to('scores'); x.ok('a', 'next'); } assert.equal(new Set(s).size, 5); assert.equal(x.g.qm, s[0]); });
test('secrets: word, fake and votes, in every phase', () => {
  const x = game(), { g } = x; x.start(); g.fake = 'c'; const has = (o, w) => JSON.stringify(o).toLowerCase().includes(w.toLowerCase()), W = WORD, seen = new Set();
  const check = () => { seen.add(g.phase); const v = F.view(g), hid = !['judge', 'scores'].includes(g.phase), masked = ['look', 'draw', 'vote', 'count'].includes(g.phase);
    if (hid) { assert.ok(!has(v, W) && !has(v, 'stripy'), g.phase); assert.ok(!has(F.mine(g, 'c'), W), 'the fake'); assert.deepEqual(F.stream(g), { word: W }); g.opts.air = 'all'; assert.deepEqual(F.stream(g), { word: W, fake: g.fake }); g.opts.air = 'none'; assert.equal(F.stream(g), null); g.opts.air = 'word'; assert.equal(F.mine(g, 'a').word, W); } else assert.equal(F.stream(g), null);
    if (masked) { assert.ok(!has(v, '"fake"') && !has(v, '"caught"')); for (const i of 'abde') assert.ok(!has(F.mine(g, i), 'fake')); assert.equal(F.mine(g, 'c').fake, true); } assert.equal(F.mine(g, 'zz'), null); assert.ok(!has(v, 'memo') && !has(v, 'kept')); };
  check(); x.look(); check(); x.ok(g.queue[0], 'ink', { turn: g.turn, at: 0, pts: LINE }); check(); x.draw(); check(); x.ok('a', 'vote', { id: 'b' }); check();
  assert.deepEqual(F.view(g).data.voted, ['a']); assert.equal(F.view(g).data.tally, null); assert.equal(F.mine(g, 'a').vote, 'b'); for (const i of 'bcde') assert.equal(F.mine(g, i).vote, undefined); assert.ok(!has(F.view(g), '"votes"'));
  if (g.phase === 'vote') x.ok('a', 'vote', { id: 'c' }); x.vote('c'); check(); assert.equal(F.view(g).data.tally.votes.a, 'c'); x.tick(); check(); x.tick(); check(); x.ok('c', 'guess', { guess: 'moggy' }); check(); x.tick(); check(); assert.equal(seen.size, 8);
  x.ok('f', 'join'); x.ok('a', 'next'); x.fix(); assert.ok(g.art.includes('f')); x.ok('g', 'join'); assert.equal(F.mine(g, 'g'), null); x.no('g', 'ready'); // late: from the next round
});
test('leaving: the fake artist, before and after the unmasking', () => {
  for (const ph of ['look', 'draw', 'vote']) { const x = game(), { g } = x; x.start(); x.to(ph); const f = g.fake; leave(g, f); assert.equal(g.phase, 'scores', ph); assert.deepEqual(g.last, { none: 'fake', who: f }); assert.deepEqual(g.pts, {}); assert.equal(g.round, 0); x.ok(real(g)[0], 'next'); assert.equal(g.round, 1); assert.equal(g.art.length, 4); }
  for (const ph of ['count', 'unmask', 'guess', 'judge']) { const x = game(), { g } = x; x.start(); x.to(ph); const f = g.fake; leave(g, f); while (g.phase !== 'scores') x.tick(); assert.equal(g.last.caught, true, ph); assert.equal(Object.keys(g.pts).length, 4); assert.equal(g.pts[f], undefined); }
});
test('leaving: a real artist, in every phase', () => {
  for (const ph of ['look', 'draw', 'vote', 'count', 'unmask', 'guess', 'judge', 'scores']) { const x = game([...'abcdef']), { g } = x; x.start(); x.to(ph); leave(g, real(g)[0]); assert.equal(g.phase, ph); for (let i = 0; i < 40 && g.phase !== 'scores'; i++) x.tick(); assert.equal(g.phase, 'scores', ph); assert.ok(g.last.fake); }
  let x = game([...'abcdef']), g = x.g; x.start(); const [p, q] = real(g); for (const id of g.art.filter(i => i !== p)) x.ok(id, 'ready'); leave(g, p); assert.equal(g.phase, 'draw'); // the last one to look
  while (g.queue[0] !== q) x.ok(g.queue[0], 'line', { turn: g.turn, pts: LINE }); x.ok(q, 'ink', { turn: g.turn, at: 0, pts: LINE }); leave(g, q); assert.equal(g.pen.p, ''); assert.ok(!g.queue.includes(q)); x.draw(); assert.equal(g.phase, 'vote');
  const [r, s, u] = real(g); x.ok(s, 'vote', { id: r }); x.ok(u, 'vote', { id: s }); x.ok(g.fake, 'vote', { id: r }); leave(g, r); assert.deepEqual(g.votes, { [u]: s }); assert.equal(g.phase, 'vote'); // whoever voted for them votes again
  leave(g, s); assert.deepEqual(g.last, { none: 'few', who: undefined }); assert.ok(F.view(g).data.short); x.no('a', 'next'); assert.equal(F.act(g, P('zz'), { move: 'join' }, false, T0), null);
});
test('leaving: the last voter, the last judge, the Question Master', () => {
  let x = game([...'abcdef']), g = x.g; x.start(); x.to('vote'); const [p, ...l] = real(g); for (const i of [...l, g.fake]) x.ok(i, 'vote', { id: i === l[0] ? l[1] : l[0] }); leave(g, p); assert.equal(g.phase, 'count');
  x = game([...'abcdef']); g = x.g; x.start(); x.to('judge'); const [j, ...k] = real(g); x.ok(k[0], 'judge', { ok: true }); x.ok(k[1], 'judge', { ok: true }); x.ok(k[2], 'judge', { ok: false }); assert.equal(g.phase, 'judge'); leave(g, k[3]); assert.equal(g.phase, 'judge'); leave(g, j); assert.equal(g.last.right, true);
  x = game(undefined, { words: 'qm' }); g = x.g; x.ok('a', 'start'); const q = g.qm; leave(g, q); assert.equal(g.phase, 'topic'); assert.notEqual(g.qm, q); assert.equal(g.round, 1); leave(g, g.qm); assert.equal(g.phase, 'scores'); assert.equal(g.last.none, 'few');
  x = game([...'abcdef'], { words: 'qm' }); g = x.g; x.ok('a', 'start'); x.ok(g.qm, 'topic', { cat: 'x', word: 'y' }); x.to('judge'); leave(g, g.qm); assert.deepEqual(F.view(g).active.sort(), real(g).sort()); const w = game(undefined, { words: 'qm' }); w.ok('a', 'start'); w.ok(w.g.qm, 'topic', { cat: 'x', word: 'y' }); w.to('vote'); leave(w.g, w.g.qm); w.vote(real(w.g)[0]); w.tick(); w.tick(); assert.deepEqual(Object.values(w.g.pts), [2]);
});
test('everyone leaves, one by one, whenever: never stuck, never a crash', () => {
  for (const qm of ['site', 'qm']) for (let i = 0; i < 300; i++) { const x = game([...'abcdefgh'], { words: qm }), { g } = x; x.start(); for (const id of [...'abcdefgh'].sort(() => Math.random() - .5)) { for (let k = Math.floor(Math.random() * 9); k > 0 && g.phase !== 'scores'; k--) F.act(g, P(id), { move: 'skip' }, true, T0); leave(g, id); F.view(g); for (const p of g.players) F.mine(g, p.id); for (const a of F.view(g).active) assert.ok(g.players.some(p => p.id === a && !p.out)); } for (let k = 0; k < 2 && g.phase !== 'scores'; k++) x.tick(); assert.equal(g.phase, 'scores'); }
});
test('the end: 5 points, X rounds, or the host; ties share; nothing played isn\'t listed', () => {
  let x = game(undefined, { goal: 'points' }), g = x.g; x.start(); for (let i = 0; i < 5; i++) { x.fix(); x.to('guess'); g.words = ['q']; x.ok('a', 'skip'); if (i < 4) { g.pts = { a: i }; x.ok('a', 'next'); } else g.pts = { a: 5, b: 5, c: 4 }; }
  g.pts = { a: 5, b: 5, c: 4 }; assert.equal(F.view(g).data.final, true); x.ok('a', 'next'); assert.equal(g.phase, 'over'); const r = F.view(g).result; assert.deepEqual(r.map(p => p.rank), [1, 1, 3, 4, 4]); assert.equal(F.view(g).data.pics.length, 5); x.ok('a', 'again'); assert.equal(g.phase, 'setup');
  x = game(undefined, { goal: 'rounds', rounds: 1 }); g = x.g; x.start(); x.to('scores'); x.tick(); assert.equal(g.phase, 'over'); assert.ok(JSON.stringify(F.view(g)).length < 40e3);
  x = game(); g = x.g; x.start(); x.ok('a', 'end'); assert.equal(F.view(g).cancelled, true); assert.ok(!JSON.stringify(F.view(g)).includes(WORD));
});
test('next round by itself; hosts only; a double tap on skip does nothing', () => {
  const x = game(undefined, { auto: true }), { g, no, ok } = x; x.start(); no('b', 'skip', {}, false); no('b', 'next', {}, false); no('a', 'next'); const was = g.phase + g.turn; ok('a', 'skip', { was }); no('a', 'skip', { was }); while (g.phase !== 'scores') ok('a', 'skip'); assert.ok(g.endsAt); no('a', 'skip'); no('a', 'redeal'); x.tick(); assert.equal(g.round, 2);
  while (g.phase !== 'scores') ok('a', 'skip'); ok('a', 'auto', { on: false }); assert.equal(g.endsAt, null); ok('a', 'auto', { on: true }); assert.ok(g.endsAt);
});
test('saved and loaded in the middle of every phase; colours stay put', () => {
  const x = game(); x.start(); const col = { ...x.g.col }; for (const ph of ['look', 'draw', 'vote', 'count', 'unmask', 'guess', 'judge', 'scores']) { const y = game(); y.start(); y.to(ph); const c = JSON.parse(JSON.stringify(y.g)); assert.equal(JSON.stringify(F.view(c)), JSON.stringify(F.view(y.g))); for (let i = 0; i < 40 && c.phase !== 'scores'; i++) F.act(c, P('a'), { move: 'skip' }, true, T0); assert.equal(c.phase, 'scores'); }
  x.to('scores'); leave(x.g, 'b'); x.ok('a', 'next'); for (const i of 'acde') assert.equal(x.g.col[i], col[i]); x.ok('q', 'join'); x.to('scores'); x.ok('a', 'next'); assert.equal(x.g.col.q, col.b);
});
console.log(n + ' tests passed');
