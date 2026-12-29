// Werewords' rules (play/werewords.js) on their own: no server needed. node test/play-werewords.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), W = require('../play/werewords.js');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12, IDS = 'abcdefghijkl'.split('');
function game(k = 6, opts = {}) {
  const g = W.create(), ok = (id, b, host = true, now = T0) => assert.equal(W.act(g, P(id), b, host, now), null, JSON.stringify(b)), no = (id, b, host = true, now = T0) => assert.equal(typeof W.act(g, P(id), b, host, now), 'string', JSON.stringify(b));
  IDS.slice(0, k).forEach(id => ok(id, { move: 'join' })); ok('a', { move: 'opts', ...opts });
  return { g, ok, no,
    // a is the Mayor; roles by letter: f wolf, o seer, . townsfolk
    set(s) { ok('a', { move: 'start' }); g.mayor = 'a'; g.roles = Object.fromEntries([...s].map((x, i) => [IDS[i], { f: 'werewolf', o: 'seer', '.': 'townsfolk' }[x]])); return this; },
    ask(s) { this.set(s); ok('a', { move: 'own', word: 'Zebra' }); for (const id of Object.keys(g.roles)) if (g.phase === 'look') ok(id, { move: 'ready' }); assert.equal(g.phase, 'ask'); return this; },
    found(by) { ok('a', { move: 'answer', a: 'correct', by }); assert.equal(g.phase, 'found'); return this.tick(); }, tick(stay) { assert.equal(W.tick(g, g.endsAt), true); return g.phase === 'late' && !stay ? this.tick() : this; } /* late: nobody got it */, vote(...l) { for (const [v, id] of l) ok(v, { move: 'vote', id }); if (g.closing) this.tick(); return this; } }; // closing: everyone has voted, a few seconds left
}
const won = g => W.view(g).result.filter(r => r.rank === 1).map(r => r.id).join('');

test('the deck: Werewolves and the Seer at every size', () => { for (let k = 3; k <= 10; k++) for (const seer of [true, false]) { const d = W.deck(k, seer), c = r => d.filter(x => x === r).length; assert.equal(d.length, k); assert.equal(c('werewolf'), k >= 6 ? 2 : 1); assert.equal(c('seer'), k >= 5 && seer ? 1 : 0); } });
test('three to ten players; hosts start', () => {
  const x = game(2); x.no('a', { move: 'start' }); x.ok('c', { move: 'join' }); x.no('b', { move: 'start' }, false); x.ok('a', { move: 'start' }); assert.equal(x.g.phase, 'word'); assert.equal(Object.keys(x.g.roles).length, 3); assert.ok(x.g.roles[x.g.mayor]);
  const y = game(10); y.no('k', { move: 'join' }); y.no('b', { move: 'toString' }); y.ok('a', { move: 'start' }); y.no('a', { move: 'opts', mins: 3 });
});
test('the Mayor picks one of three words, or types one', () => {
  const x = game(4).set('f...'), { g, ok, no } = x; assert.equal(new Set(g.choices).size, 3); no('b', { move: 'pick', i: 0 }); no('b', { move: 'own', word: 'x' }); for (const i of [3, -1, '0', null, 'length']) no('a', { move: 'pick', i }); no('a', { move: 'own', word: ' \n' }); no('a', { move: 'own', word: { a: 1 } });
  const w = g.choices[1]; ok('a', { move: 'pick', i: 1 }); assert.equal(g.word, w); assert.equal(g.phase, 'look'); no('a', { move: 'pick', i: 0 });
  const y = game(4).set('f...'); y.ok('a', { move: 'own', word: 'q'.repeat(99) }); assert.equal(y.g.word.length, 40); const z = game(4).set('f...'); z.tick(); assert.ok(z.g.choices.includes(z.g.word));
});
test('the clock starts when everyone is ready, by itself, or when a host says so', () => {
  for (const mins of [3, 4, 5]) { const x = game(4, { mins }).ask('f...'); assert.equal(x.g.endsAt, T0 + mins * 60e3); }
  const y = game(4).set('f...'); y.ok('a', { move: 'pick', i: 0 }); y.ok('b', { move: 'ready' }); assert.equal(y.g.phase, 'look'); y.tick(); assert.equal(y.g.phase, 'ask');
  const z = game(4).set('f...'); z.ok('a', { move: 'pick', i: 0 }); z.no('b', { move: 'on', at: 'look' }, false); z.ok('a', { move: 'on', at: 'word' }); assert.equal(z.g.phase, 'look'); z.ok('a', { move: 'on', at: 'look' }); assert.equal(z.g.phase, 'ask');
});
test('answers: only the Mayor, each from its own pile, undo gives it back', () => {
  const x = game(4).ask('.f..'), { g, ok, no } = x; no('b', { move: 'answer', a: 'yes' }); for (const a of ['nope', 'toString', null, ['yes']]) no('a', { move: 'answer', a });
  ok('a', { move: 'answer', a: 'yes' }); ok('a', { move: 'answer', a: 'no' }); assert.equal(g.tokens.yn, 34); ok('a', { move: 'answer', a: 'close' }); ok('a', { move: 'answer', a: 'off' }); no('a', { move: 'answer', a: 'close' }); assert.equal(g.tokens.near, 0);
  no('b', { move: 'undo' }); ok('a', { move: 'undo' }); assert.equal(g.tokens.near, 1); for (let i = 0; i < 12; i++) ok('a', { move: 'answer', a: 'maybe' }); no('a', { move: 'answer', a: 'maybe' }); assert.equal(g.phase, 'ask');
  for (let i = 0; i < 34; i++) ok('a', { move: 'answer', a: 'no' }); assert.equal(g.phase, 'late'); no('a', { move: 'answer', a: 'yes' }); no('b', { move: 'undo' }); // the last Yes / No ends it, unless that was a slip
  g.left = 90e3; ok('a', { move: 'undo' }); assert.equal(g.phase, 'ask'); assert.equal(g.tokens.yn, 1); assert.equal(g.endsAt, T0 + 90e3); ok('a', { move: 'answer', a: 'yes' }); assert.equal(W.view(g).data.end, 'answers'); ok('a', { move: 'nobody' }); assert.equal(g.phase, 'vote'); no('a', { move: 'undo' });
  const y = game(4).ask('.f..'); y.no('a', { move: 'undo' });
});
test('answers say who they were for, and one taken back is announced', () => {
  const x = game(4).ask('.f..'), { g, ok, no } = x, d = () => W.view(g).data; ok('a', { move: 'answer', a: 'yes', to: 'c' }); assert.equal(d().log[0].to, 'c');
  for (const to of ['a', 'zz', 'constructor', { a: 1 }, undefined]) { ok('a', { move: 'answer', a: 'no', to }); assert.equal(d().log.at(-1).to, null); }
  ok('a', { move: 'undo' }); assert.equal(d().undone.a, 'no'); assert.equal(d().undone.i, 6); assert.equal(d().news.k, 'undo'); assert.equal(d().news.i, 6); ok('a', { move: 'answer', a: 'maybe', to: 'b' }); assert.equal(d().undone, null); assert.equal(d().news.k, 'undo'); // still said for a few seconds after the next answer
  no('b', { move: 'correct' });
});
test('Correct! stops the clock; the Mayor says who, takes it back, or leaves it', () => {
  const x = game(5).ask('.fo..'), { g, ok, no } = x; g.opts.air = 'word'; no('a', { move: 'back' }); ok('a', { move: 'correct', to: 'd' }, true, g.endsAt - 7000); assert.equal(g.phase, 'found'); assert.equal(W.view(g).data.word, undefined); assert.ok(!JSON.stringify(W.view(g)).includes('Zebra')); assert.equal(W.stream(g).word, 'Zebra'); assert.deepEqual(W.view(g).active, ['a']);
  no('a', { move: 'answer', a: 'yes' }); no('b', { move: 'back' }); no('b', { move: 'answer', a: 'correct', by: 'b' }); ok('a', { move: 'back' }, true, T0); assert.equal(g.phase, 'ask'); assert.equal(g.endsAt, T0 + 7000); assert.deepEqual(W.view(g).data.news, { k: 'false', at: T0, n: 1 }); // everybody hears it was a false alarm
  assert.equal(g.log.length, 0);
  ok('a', { move: 'correct' }, true, T0 + 6999); ok('a', { move: 'answer', a: 'correct', by: 'e' }); assert.equal(g.by, 'e'); assert.equal(g.phase, 'found'); x.tick(); assert.equal(g.phase, 'hunt'); assert.equal(g.log.length, 1);
  const y = game(4).ask('.f..'); y.ok('a', { move: 'correct' }); y.tick(); assert.equal(y.g.side, 'town'); assert.equal(y.g.by, null); // nobody picked: still found
  const z = game(4).ask('.f..'); z.ok('a', { move: 'correct' }); z.ok('a', { move: 'out' }); assert.equal(z.g.side, 'town'); const w = game(4).ask('.f..'); w.ok('a', { move: 'correct' }); w.ok('b', { move: 'out' }); assert.equal(w.g.how, 'gone');
});
test('time runs out: did somebody just get it? And a name can be put right or taken back before the word comes out', () => {
  const x = game(5).ask('.fo..'), { g, ok, no } = x, pub = () => JSON.stringify(W.view(g)); g.opts.air = 'word'; x.tick(true); assert.equal(g.phase, 'late'); assert.equal(W.view(g).data.end, 'time'); assert.ok(!pub().includes('Zebra')); assert.equal(W.stream(g).word, 'Zebra'); assert.deepEqual(W.view(g).active, ['a']);
  no('a', { move: 'answer', a: 'yes' }); no('a', { move: 'undo' }); no('b', { move: 'nobody' }); no('b', { move: 'vote', id: 'a' }); ok('a', { move: 'answer', a: 'correct', by: 'd' }); assert.equal(g.phase, 'found'); assert.equal(W.view(g).data.sure, true); assert.equal(g.by, 'd'); assert.ok(!pub().includes('Zebra')); assert.deepEqual(W.view(g).active, []);
  ok('a', { move: 'answer', a: 'correct', by: 'e' }, true, T0 + 1000); assert.equal(g.by, 'e'); assert.equal(g.endsAt, T0 + 7000); ok('a', { move: 'answer', a: 'correct', by: 'e' }, true, T0 + 3000); assert.equal(g.endsAt, T0 + 7000); no('b', { move: 'back' }); ok('a', { move: 'back' }); assert.equal(g.phase, 'late'); assert.equal(g.by, null); assert.equal(g.log.length, 0); ok('a', { move: 'nobody' }); assert.equal(g.phase, 'vote');
  const y = game(4).ask('.f..'); y.ok('a', { move: 'answer', a: 'correct', by: 'c' }, true, y.g.endsAt - 8000); y.ok('a', { move: 'back' }); assert.equal(y.g.phase, 'ask'); assert.equal(y.g.endsAt, T0 + 8000);
  const z = game(4).ask('.f..'); z.tick(true); z.ok('a', { move: 'out' }); assert.equal(z.g.phase, 'vote'); const w = game(4).ask('.f..'); w.tick(true); w.ok('b', { move: 'out' }); assert.equal(w.g.how, 'gone');
});
test('the vote stays open a few seconds after the last one, and starts them again when someone changes', () => {
  const x = game(3).ask('.f.'), { g, ok } = x; x.tick(); const end = g.endsAt, at = end - 30e3; ok('a', { move: 'vote', id: 'b' }, true, at); ok('b', { move: 'vote', id: 'a' }, true, at); assert.equal(g.endsAt, end); ok('c', { move: 'vote', id: 'a' }, true, at); assert.equal(g.phase, 'vote'); assert.equal(W.view(g).data.closing, true); assert.equal(g.endsAt, at + 5000);
  ok('c', { move: 'vote', id: 'a' }, true, at + 4000); assert.equal(g.endsAt, at + 5000); ok('c', { move: 'vote', id: 'b' }, true, at + 4000); assert.equal(g.endsAt, at + 9000); ok('c', { move: 'vote', id: 'a' }, true, end - 1000); assert.equal(g.endsAt, end); ok('c', { move: 'vote', id: 'b' }, true, end - 900); x.tick(); assert.equal(g.phase, 'tally'); assert.deepEqual(g.named, ['b']);
  const y = game(4).ask('.f..'); y.tick(); const e = y.g.endsAt; for (const v of 'bcd') y.ok(v, { move: 'vote', id: 'a' }); assert.equal(y.g.closing, false); y.ok('a', { move: 'out' }); assert.equal(y.g.closing, true); y.ok('a', { move: 'join' }); assert.equal(y.g.closing, false); assert.equal(y.g.endsAt, e);
});
test('everybody is Mayor once before anyone is again, over several games; rounds are counted', () => {
  const x = game(4), { g, ok } = x, was = []; for (let i = 1; i <= 12; i++) { ok('a', { move: 'start' }); assert.equal(g.round, i); if (i % 3 === 0) ok('a', { move: 'redeal' }); was.push(g.mayor); ok(g.mayor, { move: 'pick', i: 0 }); for (const id of 'abcd') ok(id, { move: 'ready' }); ok(g.mayor, { move: 'answer', a: 'correct' }); x.tick(); ok('a', { move: 'end' }); ok('a', { move: 'again' }); }
  for (let i = 0; i < 12; i += 4) assert.equal(new Set(was.slice(i, i + 4)).size, 4); for (let i = 1; i < 12; i++) assert.notEqual(was[i], was[i - 1]);
});
test('the Mayor is told when the game picked the word, and looks at their card like everyone else', () => {
  const x = game(4).set('f...'), { g } = x; x.tick(); assert.equal(W.view(g).data.auto, true); /* everybody is told */  for (const id of 'bcd') x.ok(id, { move: 'ready' }); assert.equal(g.phase, 'look'); x.ok('a', { move: 'ready' }); assert.equal(g.phase, 'ask'); x.ok('a', { move: 'redeal' }); assert.equal(g.why, 'redeal'); assert.equal(g.auto, false);
});
test('found without a Seer: the Townsfolk win at once', () => { const x = game(4).ask('.f..').found('c'); assert.equal(x.g.phase, 'reveal'); assert.equal(x.g.by, 'c'); x.tick(); assert.equal(x.g.phase, 'over'); assert.equal(W.view(x.g).data.winner, 'town'); assert.equal(won(x.g), 'acd'); const y = game(4).ask('.f..').found('a'); assert.equal(y.g.by, null); });
test('the hunt: naming the Seer steals it, anyone else doesn\'t, nobody named neither', () => {
  const x = game(5).ask('.fo..').found(), { g, ok, no } = x; assert.equal(g.phase, 'hunt'); no('c', { move: 'name', id: 'd' }); no('b', { move: 'name', id: 'b' }); no('b', { move: 'name', id: 'zz' }); no('b', { move: 'name', id: 'constructor' }); ok('b', { move: 'name', id: 'c' }); assert.equal(g.phase, 'tally'); assert.equal(W.view(g).data.roles, undefined); x.tick().tick(); assert.equal(W.view(g).data.winner, 'werewolf'); assert.equal(won(g), 'b');
  const y = game(5).ask('.fo..').found(); y.ok('b', { move: 'name', id: 'a' }); y.tick(); assert.equal(y.g.how, 'miss'); assert.equal(y.g.side, 'town'); const z = game(5).ask('.fo..').found(); z.tick(); assert.equal(z.g.phase, 'reveal'); assert.equal(z.g.side, 'town');
  const k = game(5).ask('of...').found(); k.ok('b', { move: 'name', id: 'a' }); k.tick(); assert.equal(k.g.side, 'werewolf'); // the Mayor may be the Seer
});
test('two Werewolves must agree; when time runs out the last name counts', () => {
  const x = game(6).ask('.ffo..').found(), { g, ok, no } = x; no('b', { move: 'name', id: 'c' }); ok('b', { move: 'name', id: 'd' }); assert.equal(g.phase, 'hunt'); ok('c', { move: 'name', id: 'e' }); assert.equal(g.phase, 'hunt'); assert.equal(W.mine(g, 'b').hunt.c, 'e'); x.tick(); assert.deepEqual(g.named, ['e']);
  const y = game(6).ask('.ffo..').found(); y.ok('b', { move: 'name', id: 'd' }); y.ok('c', { move: 'name', id: 'd' }); assert.equal(y.g.phase, 'tally');
});
test('the vote: a Werewolf caught, the wrong one, a tie, nobody', () => {
  const v = (...l) => { const x = game(4).ask('.f..'); x.tick(); assert.equal(x.g.phase, 'vote'); x.vote(...l); if (x.g.phase === 'vote') x.tick(); assert.equal(x.g.phase, 'tally'); x.tick(); return [x.g.side, x.g.how].join(); };
  assert.equal(v(['a', 'b'], ['b', 'a'], ['c', 'b'], ['d', 'b']), 'town,caught'); assert.equal(v(['a', 'c'], ['b', 'c']), 'werewolf,wrong'); assert.equal(v(['a', 'b'], ['b', 'a']), 'werewolf,tie'); assert.equal(v(), 'werewolf,none');
  const x = game(4).ask('.f..'), { ok, no, g } = x; no('b', { move: 'vote', id: 'a' }); ok('a', { move: 'on', at: 'ask' }); ok('a', { move: 'on', at: 'late' }); no('b', { move: 'vote', id: 'b' }); no('b', { move: 'vote', id: 'zz' }); no('b', { move: 'vote', id: '__proto__' }); ok('b', { move: 'vote', id: 'a' }); ok('b', { move: 'vote', id: 'c' }); assert.equal(g.votes.b, 'c');
});
test('secrets: roles, the word, choices, votes and the hunt', () => {
  const x = game(6).set('.ffo..'), { g, ok } = x, pub = () => JSON.stringify(W.view(g)), S = /wolf"|"seer"|townsfolk|Zebra|Quokka/; g.choices = ['Quokka1', 'Quokka2', 'Quokka3'];
  assert.ok(!S.test(pub())); assert.equal(W.stream(g), null); assert.equal(W.mine(g, 'a').choices.length, 3); for (const id of 'bcdef') assert.ok(!/Quokka/.test(JSON.stringify(W.mine(g, id)))); assert.deepEqual(W.view(g).active, ['a']);
  ok('a', { move: 'own', word: 'Zebra' }); const look = () => { assert.ok(!S.test(pub())); for (const id of 'abcd') assert.equal(W.mine(g, id).word, 'Zebra'); for (const id of 'ef') assert.ok(!/Zebra|wolf|seer/.test(JSON.stringify(W.mine(g, id)))); assert.ok(!/wolf|seer/.test(JSON.stringify(W.mine(g, 'a')))); assert.ok(!/wolf|"c"/.test(JSON.stringify(W.mine(g, 'd')))); assert.deepEqual(W.mine(g, 'b').pals, ['c']); assert.equal(W.mine(g, 'zz'), null); assert.deepEqual(W.stream(g), { word: 'Zebra' }); };
  look(); for (const id of 'abcdef') ok(id, { move: 'ready' }); look(); assert.deepEqual(W.view(g).active, ['a']);
  x.found('e'); ok('b', { move: 'name', id: 'd' }); assert.deepEqual(W.view(g).active, []); const R = /wolf"|"seer"|townsfolk|"hunt":\{|lastHunt|prey/; assert.ok(!R.test(pub())); for (const id of 'adef') assert.equal(W.mine(g, id).hunt, undefined); assert.equal(W.stream(g), null); g.opts.air = 'all'; assert.deepEqual(W.stream(g), { roles: g.roles }); g.opts.air = 'word';
  const y = game(6).ask('.ffo..'); y.tick(); y.ok('e', { move: 'vote', id: 'b' }); const v = W.view(y.g).data; assert.equal(v.votes, undefined); assert.equal(v.roles, undefined); assert.deepEqual(v.voted, ['e']); assert.equal(W.mine(y.g, 'f').vote, null); y.tick(); assert.equal(W.view(y.g).data.roles, undefined); assert.equal(W.view(y.g).data.side, undefined); assert.equal(W.view(y.g).data.votes.e, 'b');
});
test('leaving or joining before the clock starts: new cards for everyone', () => {
  for (const look of [false, true]) { const x = game(6).set('.ffo..'), { g, ok } = x; if (look) ok('a', { move: 'pick', i: 0 }); ok('f', { move: 'out' }); assert.equal(g.phase, 'word'); assert.equal(Object.keys(g.roles).length, 5); assert.equal(g.word, null); assert.equal(g.why, 'left'); ok('g', { move: 'join' }); assert.equal(Object.keys(g.roles).length, 6); assert.equal(g.why, 'joined'); }
  const y = game(3).set('.f.'); y.ok('c', { move: 'out' }); assert.equal(y.g.phase, 'over'); assert.equal(W.view(y.g).cancelled, true); W.view(y.g);
});
test('leaving while the clock runs', () => {
  const x = game(6).ask('.ffo..'), { g, ok, no } = x; ok('d', { move: 'out' }); ok('b', { move: 'out' }); assert.equal(g.phase, 'ask'); ok('b', { move: 'join' }); assert.equal(W.mine(g, 'b').role, 'werewolf'); // back with the same card
  ok('g', { move: 'join' }); assert.equal(W.mine(g, 'g'), null); ok('a', { move: 'on', at: 'ask' }); ok('a', { move: 'on', at: 'late' }); no('g', { move: 'vote', id: 'b' }); no('a', { move: 'vote', id: 'g' }); x.vote(['a', 'b'], ['b', 'a'], ['c', 'b'], ['e', 'b'], ['f', 'b']); assert.equal(g.phase, 'tally'); x.tick().tick(); assert.ok(!W.view(g).result.some(r => r.id === 'g')); assert.equal(won(g), 'adef');
  const y = game(6).ask('.ffo..'); y.ok('a', { move: 'out' }); assert.equal(y.g.phase, 'word'); assert.equal(y.g.why, 'mayor'); assert.equal(Object.keys(y.g.roles).length, 5);
  const z = game(5).ask('.fo..'); z.ok('b', { move: 'out' }); assert.equal(z.g.how, 'gone'); assert.equal(z.g.side, 'town'); const s = game(3).ask('.f.'); s.ok('c', { move: 'out' }); assert.equal(W.view(s.g).cancelled, true);
});
test('leaving in the hunt, the vote and the reveal', () => {
  const x = game(6).ask('.ffo..').found(); x.ok('b', { move: 'name', id: 'd' }); x.ok('d', { move: 'out' }); assert.equal(x.g.phase, 'hunt'); x.ok('c', { move: 'out' }); assert.equal(x.g.phase, 'tally'); x.tick(); assert.equal(x.g.side, 'werewolf'); x.ok('e', { move: 'out' }); x.tick(); assert.equal(x.g.phase, 'over'); assert.equal(won(x.g), 'bc');
  const y = game(5).ask('.fo..').found(); y.ok('b', { move: 'out' }); assert.equal(y.g.side, 'town');
  const z = game(4).ask('.f..'); z.tick(); z.vote(['a', 'b'], ['c', 'b'], ['b', 'c']); z.ok('d', { move: 'out' }); assert.equal(z.g.closing, true); z.tick(); assert.equal(z.g.phase, 'tally'); z.ok('b', { move: 'out' }); z.tick().tick(); assert.equal(W.view(z.g).data.winner, 'town');
});
test('hosts: new cards, ending early, playing again', () => {
  const x = game(4).ask('.f..'), { g, ok, no } = x; ok('a', { move: 'redeal' }); assert.equal(g.phase, 'word'); assert.equal(g.log.length, 0); assert.equal(g.tokens.yn, 36); ok('a', { move: 'end' }); assert.equal(W.view(g).cancelled, true); ok('a', { move: 'again' }); assert.equal(g.phase, 'setup'); ok('a', { move: 'start' }); assert.equal(g.phase, 'word');
  const y = game(4).ask('.f..'); y.tick(); y.no('a', { move: 'redeal' });
});
test('words: no repeats until all have been out; the list is clean', () => { assert.equal(new Set(W.WORDS).size, W.WORDS.length); assert.ok(W.WORDS.every(w => w && w.length <= 40)); const x = game(4), seen = []; x.ok('a', { move: 'start' }); for (let i = 0; i < 60; i++) { seen.push(...x.g.choices); x.ok('a', { move: 'redeal' }); } assert.equal(new Set(seen).size, seen.length); });
test('a game survives saving and loading in every phase', () => { const x = game(6).ask('.ffo..'), same = () => assert.deepEqual(JSON.parse(JSON.stringify(x.g)), x.g); same(); x.found('e'); same(); x.ok('b', { move: 'name', id: 'e' }); x.tick(); same(); x.tick(); same(); x.tick(); same(); });
console.log(n + ' passed');
