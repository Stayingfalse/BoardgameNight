// Insider's rules (play/insider.js) on their own: no server needed. node test/play-insider.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), I = require('../play/insider.js'), WORDS = require('../play/insider-words.js');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12;
// a game with a fixed cast: a is the Master, b the Insider, unless a test says otherwise
function game(ids = ['a', 'b', 'c', 'd', 'e'], opts = {}) {
  const g = I.create(), x = { g, now: T0 };
  x.ok = (id, move, b = {}, host = true) => { assert.equal(I.act(g, P(id), { move, ...b }, host, x.now), null, move + ' by ' + id); x.safe(); if (!x.slow && (g.phase === 'found' || g.closing && ['accuse', 'suspect'].includes(g.phase))) x.tick(); }; // slow: stop at the few seconds to take something back
  x.no = (id, move, b = {}, host = true) => { const was = JSON.stringify(g); assert.equal(typeof I.act(g, P(id), { move, ...b }, host, x.now), 'string', move + ' by ' + id); assert.equal(JSON.stringify(g), was); };
  x.tick = () => { x.now = g.endsAt; assert.equal(I.tick(g, x.now), true); x.safe(); };
  // after every move: nothing public says who the Insider is, or the word before it's guessed; it saves and loads
  x.safe = () => {
    assert.deepEqual(JSON.parse(JSON.stringify(g)), g); const v = I.view(g), d = v.data, live = !['setup', 'reveal', 'scores', 'over'].includes(g.phase); if (!live) return;
    assert.ok(!/insider|common/.test(JSON.stringify(v))); assert.equal(d.found, null); assert.equal(d.last, null); assert.equal(d.rounds, null);
    const early = ['word', 'look', 'ask', 'late', 'found'].includes(g.phase), str = JSON.stringify(v), st = JSON.stringify(I.stream(g));
    if (early) { assert.ok(!str.includes('ZEBRA')); assert.deepEqual(I.stream(g), { word: g.word }); } else assert.equal(I.stream(g), null);
    g.opts.air = 'all'; assert.deepEqual(I.stream(g), early || g.insider && !['reveal', 'scores', 'over'].includes(g.phase) ? { ...(early ? { word: g.word } : {}), ...(g.insider ? { insider: g.insider } : {}) } : null); g.opts.air = 'none'; assert.equal(I.stream(g), null); g.opts.air = 'word';
    if (g.phase !== 'ask' && g.phase !== 'late' && g.phase !== 'found' && g.insider && v.active.length && g.phase !== 'tie') assert.ok(g.phase === 'look' || v.active.every(i => !Object.hasOwn(g.votes, i)));
    assert.ok(!st.includes('insider'));
    for (const p of g.players) { const m = I.mine(g, p.id), s = JSON.stringify(m); if (p.id !== g.insider) { assert.ok(!s.includes('insider')); if (p.id !== g.master) assert.ok(!s.includes('ZEBRA') && !(m && 'word' in m)); } if (p.out || !g.cast.includes(p.id)) assert.equal(m, null); }
  };
  x.fix = (m = 'a', i = 'b') => { g.master = m; g.word = 'ZEBRA'; x.ok(m, 'use'); g.insider = i; x.safe(); };
  x.look = () => { for (const id of g.cast) if (id !== g.master) x.ok(id, 'look'); x.tick(); assert.equal(g.phase, 'ask'); };
  x.found = (who = 'c', after = 120e3) => { x.fix(); x.look(); x.now += after; x.ok('a', 'got', { id: who }); assert.equal(g.phase, 'talk'); };
  x.votes = o => { for (const [id, v] of Object.entries(o)) x.ok(id, 'vote', { v }); };
  ids.forEach(id => x.ok(id, 'join')); x.ok('a', 'opts', opts); x.ok('a', 'start'); return x;
}
const pts = x => I.totals(x.g);

test('words: plenty, no doubles, none long', () => { assert.ok(WORDS.length >= 250); assert.equal(new Set(WORDS.map(w => w.toLowerCase())).size, WORDS.length); assert.ok(WORDS.every(w => w && w === w.trim() && w.length <= 18)); });
test('4 to 10 players, hosts start', () => {
  const g = I.create(), go = (id, b, h = true) => I.act(g, P(id), b, h, T0); for (const id of ['a', 'b', 'c']) go(id, { move: 'join' }); assert.ok(go('a', { move: 'start' })); for (const id of 'defghij') assert.equal(go(id, { move: 'join' }), null); assert.ok(go('k', { move: 'join' }));
  assert.ok(go('b', { move: 'start' }, false)); assert.equal(go('a', { move: 'start' }), null); assert.equal(g.phase, 'word');
});
test('the Master takes a word: two swaps, nobody else', () => {
  const x = game(), { g, ok, no } = x, M = g.master, o = g.cast.find(i => i !== M), w = [g.word]; no(o, 'swap'); no(o, 'use'); no(M, 'look'); ok(M, 'swap'); w.push(g.word); ok(M, 'swap'); w.push(g.word); no(M, 'swap'); assert.equal(new Set(w).size, 3);
  assert.equal(I.mine(g, M).word, g.word); assert.equal(I.mine(g, o), null); assert.equal(g.insider, null); assert.deepEqual(I.view(g).active, [M]); ok(M, 'use'); assert.ok(g.insider && g.insider !== M);
});
test('cards: the Insider gets the word, the others don\'t; everyone looks, then the questions start', () => {
  const x = game(), { g, ok, no } = x; x.fix(); assert.deepEqual(I.mine(g, 'b'), { role: 'insider', word: 'ZEBRA' }); assert.deepEqual(I.mine(g, 'c'), { role: 'common' }); assert.equal(I.mine(g, 'zz'), null); assert.equal(I.mine(g, 'a').role, 'master');
  assert.deepEqual(I.view(g).active, ['b', 'c', 'd', 'e']); no('a', 'look'); for (const i of ['b', 'c', 'd']) ok(i, 'look'); assert.equal(g.endsAt, T0 + 45e3); ok('e', 'look'); assert.equal(g.endsAt, T0 + 4e3); x.tick(); assert.equal(g.phase, 'ask'); assert.equal(g.endsAt, x.now + 300e3);
});
test('answers and the guess: only the Master, only real players', () => {
  const x = game(undefined, { min: 3 }), { g, ok, no } = x; x.fix(); no('a', 'answer', { a: 'yes' }); no('a', 'got', { id: 'c' }); x.look(); assert.equal(g.endsAt - g.asked, 180e3); no('b', 'answer', { a: 'yes' }); no('a', 'answer', { a: 'maybe' }); ok('a', 'answer', { a: 'yes' }); ok('a', 'answer', { a: 'dunno' });
  assert.deepEqual(I.view(g).data.ans, { a: 'dunno', n: 2 }); no('c', 'got', { id: 'c' }); for (const id of ['a', 'zz', undefined, '__proto__']) no('a', 'got', { id }); no('a', 'nobody'); no('c', 'vote', { v: 'yes' });
  x.now += 100e3; ok('a', 'got', { id: 'c' }); assert.equal(g.took, 100e3); assert.equal(g.endsAt, x.now + 100e3); assert.equal(I.view(g).data.word, 'ZEBRA'); ok('a', 'got', { id: 'd' }); assert.equal(g.guesser, 'd'); assert.equal(g.took, 100e3); no('c', 'go'); ok('a', 'go'); assert.equal(g.phase, 'accuse'); no('a', 'got', { id: 'c' });
});
test('who got it: a few seconds to put it right or take it back, before the word comes out', () => {
  const x = game(), { g, ok, no } = x; x.slow = true; x.fix(); x.look(); const end = g.endsAt; no('a', 'back'); x.now += 100e3; ok('a', 'got', { id: 'c' }); assert.equal(g.phase, 'found'); assert.equal(I.view(g).data.word, ''); assert.equal(I.view(g).data.guesser, 'c');
  no('a', 'answer', { a: 'yes' }); no('c', 'back'); x.now += 4e3; ok('a', 'got', { id: 'c' }); assert.equal(g.endsAt, x.now + 2e3); ok('a', 'got', { id: 'd' }); assert.equal(g.endsAt, x.now + 6e3); assert.equal(g.took, 100e3);
  ok('a', 'back'); assert.equal(g.phase, 'ask'); assert.equal(g.guesser, null); assert.equal(g.endsAt, end + 4e3); x.now += 50e3; ok('a', 'got', { id: 'e' }); assert.equal(g.took, 150e3); x.tick(); assert.equal(g.phase, 'talk'); assert.equal(g.endsAt, x.now + 150e3); no('a', 'back');
  const y = game(); y.slow = true; y.fix(); y.look(); y.tick(); y.ok('a', 'got', { id: 'c' }); y.ok('a', 'back'); assert.equal(y.g.phase, 'late'); assert.equal(y.g.endsAt, y.now + 20e3); y.ok('a', 'got', { id: 'c' }); y.ok('a', 'out'); y.tick(); assert.equal(y.g.phase, 'talk'); assert.equal(y.g.took, 300e3);
});
test('votes can be changed for a few seconds after the last one', () => {
  const x = game(), { g, ok } = x; x.found('b'); x.slow = true; ok('a', 'go'); const end = g.endsAt; x.votes({ a: 'yes', c: 'yes', d: 'yes', e: 'yes' }); assert.equal(g.phase, 'accuse'); assert.equal(I.view(g).data.closing, true); assert.equal(g.endsAt, x.now + 5e3); x.now += 4e3; ok('d', 'vote', { v: 'yes' }); assert.equal(g.endsAt, x.now + 1e3); ok('d', 'vote', { v: 'no' }); assert.equal(g.endsAt, x.now + 5e3); x.now = end - 1e3; ok('e', 'vote', { v: 'no' }); assert.equal(g.endsAt, end);
  x.tick(); assert.equal(g.phase, 'cleared'); x.tick(); assert.equal(g.closing, false); x.votes({ a: 'c', b: 'c', c: 'd', d: 'c', e: 'c' }); assert.equal(g.phase, 'suspect'); ok('e', 'vote', { v: 'd' }); x.tick(); assert.equal(g.phase, 'reveal'); assert.equal(g.found.accused, 'c');
});
test('Global words: both names, nothing twice, none too long', () => {
  const G = require('../play/insider-global.js'); assert.ok(G.BOTH.every(w => WORDS.includes(w.split(' / ')[0])) && G.OUT.every(w => WORDS.includes(w))); assert.equal(new Set(G.GLOBAL.map(w => w.toLowerCase())).size, G.GLOBAL.length); assert.ok(G.GLOBAL.length >= 250 && G.GLOBAL.every(w => w.length <= 34));
  for (let i = 0; i < 20; i++) assert.ok(G.GLOBAL.includes(game(undefined, { deck: 'global' }).g.word)); assert.ok(WORDS.includes(game().g.word));
});
test('the talk lasts at least a minute', () => { const x = game(); x.found('c', 5e3); assert.equal(x.g.endsAt, x.now + 60e3); });
test('time runs out: a last chance, then everybody loses', () => {
  const x = game(undefined, { rounds: 3 }), { g } = x; x.fix(); x.look(); x.tick(); assert.equal(g.phase, 'late'); x.no('a', 'answer', { a: 'yes' }); x.ok('a', 'nobody'); assert.equal(g.phase, 'reveal'); assert.equal(g.found.how, 'time'); assert.equal(g.found.insider, 'b'); assert.deepEqual(g.found.got, {}); x.tick(); assert.deepEqual(pts(x), { a: 0, b: 0, c: 0, d: 0, e: 0 });
  x.ok('a', 'next'); x.fix(); x.look(); x.tick(); x.ok('a', 'got', { id: 'c' }); assert.equal(g.phase, 'talk'); assert.equal(g.took, 300e3); // just in time
  const y = game(); y.fix(); y.look(); y.tick(); y.tick(); y.tick(); y.ok('a', 'end'); const v = I.view(y.g); assert.equal(v.cancelled, false); assert.ok(v.result.every(r => r.rank === 2 && r.score === 0)); // played, nobody wins
});
test('step 1: everyone but the guesser votes, secretly; more yes than no accuses', () => {
  const x = game(), { g, ok, no } = x; x.found('b'); ok('a', 'go'); assert.deepEqual(I.view(g).active, ['a', 'c', 'd', 'e']); no('b', 'vote', { v: 'yes' }); no('c', 'vote', { v: 'd' }); no('c', 'vote', {}); ok('c', 'vote', { v: 'no' }); ok('c', 'vote', { v: 'yes' });
  assert.deepEqual(I.view(g).data.voted, ['c']); assert.equal(I.view(g).data.votes, null); assert.equal(I.view(g).data.first, null); assert.equal(I.mine(g, 'c').vote, 'yes'); assert.equal(I.mine(g, 'd').vote, undefined);
  x.votes({ a: 'yes', d: 'yes', e: 'no' }); assert.equal(g.phase, 'reveal'); assert.equal(g.found.caught, true); assert.equal(I.view(g).data.found.insider, 'b'); assert.deepEqual(pts(x), {}); x.tick(); assert.deepEqual(pts(x), { a: 2, b: 0, c: 2, d: 2, e: 2 });
  const y = game(); y.found('c'); y.ok('a', 'go'); y.votes({ a: 'yes', b: 'yes', d: 'yes', e: 'no' }); assert.equal(y.g.found.caught, false); y.tick(); assert.deepEqual(pts(y), { a: 0, b: 3, c: 0, d: 0, e: 0 });
});
test('half and half isn\'t a majority; nobody voting neither', () => {
  const x = game(); x.found('b'); x.ok('a', 'go'); x.votes({ a: 'yes', c: 'yes', d: 'no', e: 'no' }); assert.equal(x.g.phase, 'cleared'); assert.deepEqual(I.view(x.g).data.first, { a: 'yes', c: 'yes', d: 'no', e: 'no' }); x.tick(); assert.equal(x.g.phase, 'suspect');
  const y = game(); y.found('b'); y.tick(); assert.equal(y.g.phase, 'accuse'); y.ok('a', 'vote', { v: 'yes' }); y.tick(); assert.equal(y.g.phase, 'reveal'); // of the votes given
  const z = game(); z.found('b'); z.tick(); z.tick(); assert.equal(z.g.phase, 'cleared');
});
const second = (g1 = 'c', ids) => { const x = game(ids); x.found(g1); x.ok('a', 'go'); for (const id of x.g.cast) if (id !== g1) x.ok(id, 'vote', { v: 'no' }); x.tick(); assert.equal(x.g.phase, 'suspect'); return x; };
test('step 2: not the Master, not the guesser, not yourself; most votes is accused', () => {
  const x = second(), { g, no } = x; assert.deepEqual(I.view(g).data.suspects, ['b', 'd', 'e']); assert.deepEqual(I.view(g).active, ['a', 'b', 'c', 'd', 'e']); no('d', 'vote', { v: 'a' }); no('d', 'vote', { v: 'c' }); no('d', 'vote', { v: 'd' }); no('d', 'vote', { v: 'yes' });
  x.votes({ a: 'b', b: 'd', c: 'b', d: 'e', e: 'd' }); assert.equal(g.phase, 'tie'); // 2 b, 2 d, 1 e
  assert.equal(g.judge, 'c'); assert.deepEqual(g.tied, ['b', 'd']); assert.deepEqual(I.view(g).active, ['c']); no('a', 'decide', { id: 'b' }); no('c', 'decide', { id: 'e' }); x.ok('c', 'decide', { id: 'b' }); assert.equal(g.found.caught, true); assert.equal(g.found.how, 'tie');
  const y = second(); y.votes({ a: 'd', b: 'd', c: 'd', d: 'b', e: 'b' }); assert.equal(y.g.found.accused, 'd'); assert.equal(y.g.found.caught, false); y.tick(); assert.equal(pts(y).b, 3); assert.equal(pts(y).a, 0);
});
test('the Insider who guessed the word and was let off wins', () => { const x = second('b'); assert.ok(!I.view(x.g).data.suspects.includes('b')); x.votes({ a: 'c', b: 'c', c: 'd', d: 'c', e: 'c' }); assert.equal(x.g.found.caught, false); assert.deepEqual(x.g.found.got, { b: 3 }); });
test('a tie: the Master when the guesser is gone or slow, then chance', () => {
  const tie = x => x.votes({ a: 'b', b: 'd', c: 'b', d: 'e', e: 'd' }); let x = second(); tie(x); x.ok('c', 'out'); assert.equal(x.g.judge, 'a'); x.ok('a', 'out'); assert.equal(x.g.phase, 'reveal'); assert.ok(['b', 'd'].includes(x.g.found.accused));
  x = second(); tie(x); x.tick(); assert.equal(x.g.judge, 'a'); assert.equal(x.g.phase, 'tie'); x.tick(); assert.equal(x.g.phase, 'reveal');
  x = second(); x.ok('c', 'out'); x.votes({ a: 'b', b: 'd', d: 'b', e: 'd' }); assert.equal(x.g.judge, 'a'); x = second(); x.tick(); assert.deepEqual(x.g.tied, ['b', 'd', 'e']);
});
test('leaving while the word is picked, or while looking at cards', () => {
  let x = game(), { g } = x; const M = g.master; x.ok(M, 'out'); assert.equal(g.phase, 'word'); assert.notEqual(g.master, M); assert.ok(!g.cast.includes(M)); x.ok(M, 'join'); assert.ok(g.cast.includes(M)); assert.equal(g.cast.length, 5);
  x = game(); g = x.g; x.fix(); for (const i of ['c', 'd']) x.ok(i, 'look'); x.ok('b', 'out'); assert.equal(g.phase, 'look'); assert.notEqual(g.insider, 'b'); assert.deepEqual(g.looked, []); x.ok('b', 'join'); assert.equal(I.mine(g, 'b'), null); // knew the word: waits for the next round
  x = game(); g = x.g; x.fix(); for (const i of ['b', 'c', 'd']) x.ok(i, 'look'); x.ok('e', 'out'); assert.equal(g.insider, 'b'); assert.equal(g.endsAt, T0 + 4e3);
  x = game(); g = x.g; x.fix(); x.ok('a', 'out'); assert.equal(g.phase, 'word'); assert.equal(g.insider, null); assert.notEqual(g.word, 'ZEBRA'); assert.equal(g.round, 1);
  for (const f of [() => {}, y => y.fix(), y => { y.fix(); y.look(); }]) { x = game(['a', 'b', 'c', 'd']); f(x); x.ok('d', 'out'); assert.equal(x.g.phase, 'scores'); assert.equal(x.g.round, 0); assert.equal(I.due(x.g), null); x.no('a', 'next'); x.ok('d', 'join'); x.ok('a', 'next'); assert.equal(x.g.round, 1); }
});
test('leaving during the questions', () => {
  let x = game(); x.fix(); x.look(); x.ok('c', 'out'); assert.equal(x.g.phase, 'ask'); x.ok('c', 'join'); assert.deepEqual(I.mine(x.g, 'c'), { role: 'common' }); x.ok('b', 'out'); assert.equal(x.g.phase, 'scores'); assert.equal(x.g.dropped, 'The Insider left.'); assert.equal(x.g.history.length, 0);
  x = game(); x.fix(); x.look(); x.tick(); x.ok('a', 'out'); assert.equal(x.g.phase, 'scores');
});
test('leaving from the talk on: still a suspect, the votes go on without them', () => {
  let x = game(); x.found(); x.ok('b', 'out'); assert.equal(x.g.phase, 'talk'); x.ok('d', 'out'); x.ok('e', 'out'); x.ok('a', 'go'); x.ok('a', 'vote', { v: 'no' }); assert.equal(x.g.phase, 'cleared'); x.ok('c', 'out'); x.tick(); assert.deepEqual(I.view(x.g).active, ['a']); x.ok('a', 'vote', { v: 'b' }); assert.equal(x.g.found.caught, true); assert.deepEqual(x.g.found.got, { a: 2 });
  x = game(); x.found(); x.ok('a', 'go'); x.votes({ a: 'yes', b: 'no', d: 'yes' }); x.ok('b', 'out'); assert.equal(x.g.phase, 'accuse'); x.ok('e', 'out'); assert.equal(x.g.phase, 'reveal'); x.ok('a', 'out'); x.tick(); assert.equal(pts(x).b, 3); // the Insider got away, gone or not
  x = game(); x.found(); for (const i of ['a', 'b', 'c', 'd', 'e']) x.ok(i, 'out'); for (let i = 0; i < 9 && x.g.phase !== 'scores'; i++) x.tick(); assert.equal(x.g.phase, 'scores'); // an empty room never gets stuck
});
test('joining late: watching until the next round', () => {
  const x = game(); x.fix(); x.ok('f', 'join'); assert.ok(!x.g.cast.includes('f')); assert.equal(I.mine(x.g, 'f'), null); x.no('f', 'look'); x.look(); x.no('a', 'got', { id: 'f' }); x.ok('a', 'got', { id: 'c' }); x.ok('a', 'go'); x.no('f', 'vote', { v: 'yes' }); x.votes({ a: 'yes', b: 'yes', d: 'yes', e: 'yes' }); x.tick(); x.ok('a', 'next'); assert.ok(x.g.cast.includes('f'));
});
test('hosts move things along', () => {
  const x = game(), { g, ok, no } = x, M = g.master; no('a', 'master', {}, false); ok('a', 'master'); assert.notEqual(g.master, M); no('a', 'skip', { from: 'word' }); x.fix(); no('a', 'master'); no('a', 'skip', { from: 'talk' }); no('b', 'skip', { from: 'look' }, false);
  for (const p of ['look', 'ask', 'late']) { assert.equal(g.phase, p); ok('a', 'skip', { from: p }); } assert.equal(g.phase, 'reveal'); no('a', 'skip', { from: 'reveal' }); no('a', 'next'); x.tick(); ok('a', 'next'); x.found('c');
  for (const p of ['talk', 'accuse', 'cleared', 'suspect', 'tie', 'tie']) { assert.equal(g.phase, p); ok('a', 'skip', { from: p }); } assert.equal(g.phase, 'reveal');
});
const quick = x => { const { g } = x, M = g.master; x.ok(M, 'use'); x.look(); x.ok(M, 'got', { id: g.insider }); x.ok(M, 'go'); for (const id of g.cast) if (id !== g.guesser) x.ok(id, 'vote', { v: 'yes' }); x.tick(); };
test('rounds: a set number, everyone Master once, or no end; the Master changes', () => {
  let x = game(undefined, { rounds: 3 }); for (let i = 0; i < 3; i++) { quick(x); if (i < 2) x.ok('a', 'next'); } assert.equal(x.g.phase, 'over'); assert.equal(new Set(x.g.history.map(r => r.master)).size, 3); const v = I.view(x.g); assert.equal(v.status, 'finished'); assert.ok(v.result.some(r => r.rank === 1 && r.score > 0)); assert.equal(v.data.rounds.length, 3);
  x = game(undefined, { rounds: 'lap' }); for (let i = 0; i < 5; i++) { quick(x); if (i < 4) x.ok('a', 'next'); } assert.equal(x.g.phase, 'over'); assert.equal(new Set(x.g.history.map(r => r.master)).size, 5);
  x = game(undefined, { rounds: 0 }); for (let i = 0; i < 12; i++) { quick(x); x.ok('a', 'next'); } assert.equal(x.g.phase, 'word');
});
test('ending: a round under way isn\'t scored or shown; one being revealed is; again keeps people, settings and used words', () => {
  let x = game(); x.found(); x.ok('a', 'end'); let v = I.view(x.g); assert.equal(v.cancelled, true); assert.ok(!/ZEBRA|"insider":"/.test(JSON.stringify(v))); assert.equal(I.mine(x.g, 'b'), null);
  x = game(undefined, { min: 4 }); x.found(); x.ok('a', 'go'); x.votes({ a: 'yes', b: 'yes', d: 'yes', e: 'yes' }); x.ok('a', 'end'); assert.equal(x.g.history.length, 1); const used = x.g.memo.words.length; x.ok('a', 'again'); assert.equal(x.g.phase, 'setup'); assert.equal(x.g.opts.min, 4); assert.equal(x.g.players.length, 5); assert.equal(x.g.memo.words.length, used);
});
test('every player count, random play with people coming and going', () => {
  for (let k = 0; k < 400; k++) {
    const ids = 'abcdefghij'.slice(0, 4 + k % 7).split(''), x = game(ids, { rounds: 3 }), { g } = x, r = l => l[Math.floor(Math.random() * l.length)];
    for (let s = 0; s < 250 && g.phase !== 'over'; s++) {
      const id = r(ids), f = r([['swap'], ['use'], ['look'], ['look'], ['answer', { a: 'no' }], ['got', { id: r(ids) }], ['back'], ['go'], ['vote', { v: r(['yes', 'no']) }], ['vote', { v: r(ids) }], ['decide', { id: r(ids) }], ['next'], ['out'], ['join'], ['join'], ['nobody']]);
      I.act(g, P(id), { move: f[0], ...f[1] }, id === 'a', x.now); x.safe(); if (Math.random() < .1 && I.due(g)) x.tick();
      const act = I.view(g).active; if (!I.due(g) && g.phase !== 'scores' && g.phase !== 'over') assert.equal(act.length, 1, g.phase); // somebody can always move it on
    }
  }
});
console.log(n + ' passed');
