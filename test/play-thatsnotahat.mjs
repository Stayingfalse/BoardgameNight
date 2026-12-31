// That's Not a Hat's rules (play/thatsnotahat.js) on their own: no server needed. node test/play-thatsnotahat.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), H = require('../play/thatsnotahat.js'), GIFTS = require('../play/thatsnotahat-gifts.js'); let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12;
function game(ids = ['a', 'b', 'c', 'd'], opts = {}) { // they sit a, b, c, d: b is on a's left
  const g = H.create(), x = { g, now: T0 };
  x.safe = () => { assert.deepEqual(JSON.parse(JSON.stringify(g)), g); if (g.phase === 'setup' || g.phase === 'over') return; const d = H.view(g).data; for (const [id, c] of [...Object.entries(d.hand), ['gift', d.gift]]) assert.equal(!!c.g, c.up, id); assert.equal(H.mine(g, 'a'), null);
    const down = [...Object.values(g.hand), g.gift].filter(c => !c.up).map(c => GIFTS[c.i][0]), lost = Object.values(g.piles).flat().filter(i => i >= 0).map(i => GIFTS[i][0]); for (const k of down) if (!lost.includes(k)) assert.ok(!JSON.stringify(d).includes(`"${k}"`), 'a face-down gift is named'); assert.equal(!!H.stream(g), g.opts.air === 'all'); };
  x.ok = (id, move, b = {}, host = true) => { assert.equal(H.act(g, P(id), { move, ...b }, host, x.now), null, move + ' by ' + id); x.safe(); };
  x.no = (id, move, b = {}, host = true) => { const was = JSON.stringify(g); assert.equal(typeof H.act(g, P(id), { move, ...b }, host, x.now), 'string', move + ' by ' + id); assert.equal(JSON.stringify(g), was); };
  x.tick = () => { x.now = g.endsAt; assert.equal(H.tick(g, x.now), true); x.safe(); };
  ids.forEach(id => x.ok(id, 'join')); x.ok('a', 'opts', opts); x.ok('a', 'start'); g.order = ids.slice(); g.from = 'a'; return x;
}
test('gifts: plenty, no doubles, each with a picture', () => { const svg = fs.readFileSync(new URL('../assets/thatsnotahat-cards.svg', import.meta.url), 'utf8'); assert.ok(GIFTS.length >= 90); assert.equal(new Set(GIFTS.map(x => x[1])).size, GIFTS.length); for (const [k, t] of GIFTS) assert.ok(t && svg.includes(`<symbol id="${k}"`), k); assert.ok(GIFTS.some(x => x[1] === 'Hat')); });
test('everybody starts with a gift face up; the first from the shop is shown, then given on', () => {
  const { g, ok, no, tick } = game(); assert.ok(Object.values(g.hand).every(c => c.up)); assert.equal(g.phase, 'show'); no('b', 'wrap'); no('a', 'give'); ok('a', 'wrap'); assert.equal(g.gift.up, false); g.gift.a = 1; no('b', 'give'); const k = g.gift.k, old = g.hand.b.k; ok('a', 'give'); assert.equal(g.to, 'b'); assert.deepEqual(H.view(g).active, ['b']);
  no('a', 'thanks'); no('c', 'refuse'); ok('b', 'thanks'); assert.equal(g.hand.b.k, k); assert.equal(g.gift.k, old, 'the old one goes on'); assert.equal(g.gift.up, false); assert.equal(g.from, 'b'); assert.equal(g.phase, 'give');
});
test('the arrow says which way: left is clockwise, right the other, round the end', () => { for (const [a, from, to] of [[1, 'a', 'b'], [-1, 'a', 'd'], [1, 'd', 'a'], [-1, 'b', 'a']]) { const { g, ok } = game(); g.from = from; ok(from, 'wrap'); g.gift.a = a; assert.equal(H.view(g).data.to, to); ok(from, 'give'); assert.equal(g.to, to); } });
const refuse = (x, yes) => { x.ok('a', 'wrap'); x.g.gift.a = 1; x.ok('a', 'give'); x.ok('b', 'refuse'); assert.equal(x.g.phase, 'judge'); assert.equal(x.g.gift.up, true); x.ok('c', 'said', { yes }); };
test('refused: whoever was wrong takes the card and gets the next one from the shop', () => {
  let x = game(); refuse(x, true); assert.equal(H.view(x.g).data.loser, 'b'); x.no('c', 'said', { yes: true }); x.no('c', 'said', {}); x.tick(); assert.equal(x.g.piles.b.length, 1); assert.equal(x.g.from, 'b'); assert.equal(x.g.phase, 'show'); assert.ok(x.g.hand.b.up, 'keeps the old one');
  x = game(); refuse(x, false); x.tick(); assert.equal(x.g.piles.a.length, 1); assert.equal(x.g.from, 'a'); x = game(); refuse(x, false); x.ok('d', 'said', { yes: true }); x.tick(); assert.deepEqual([x.g.piles.a.length, x.g.piles.b.length], [0, 1]);
});
test('three cards end it, and the fewest wins', () => { const x = game(); x.g.piles.b = [1, 2]; x.g.piles.c = [3]; refuse(x, true); x.tick(); assert.equal(x.g.phase, 'over'); const r = Object.fromEntries(H.view(x.g).result.map(p => [p.id, p.rank])); assert.deepEqual(r, { a: 1, d: 1, c: 3, b: 4 }); });
test('leaving at every point, and coming in', () => {
  let x = game(); x.ok('a', 'out'); assert.equal(x.g.from, 'b'); assert.equal(x.g.phase, 'show'); x = game(); x.ok('a', 'wrap'); x.g.gift.a = 1; x.ok('a', 'give'); x.ok('b', 'out'); assert.equal(x.g.to, 'c'); x.ok('a', 'out'); assert.equal(x.g.phase, 'over'); assert.equal(H.view(x.g).result, null);
  x = game(); refuse(x, false); x.ok('a', 'out'); x.tick(); assert.equal(x.g.from, 'b'); assert.equal(x.g.piles.a.length, 0); x = game(['a', 'b', 'c', 'd', 'e']); x.ok('a', 'wrap'); x.g.gift.a = 1; x.ok('a', 'give'); x.ok('b', 'refuse'); x.ok('b', 'out'); assert.equal(x.g.from, 'c'); x.ok('b', 'join'); assert.ok(x.g.hand.b.up); assert.equal(x.g.order.length, 5);
  x.g.piles = { a: [1], b: [2], c: [3], d: [4, 5], e: [6] }; x.ok('z', 'join'); assert.equal(x.g.piles.z.length, 1); assert.equal(H.next(x.g, 'e', 1), 'z'); assert.equal(H.next(x.g, 'z', 1), 'a');
});
test('hosts can move it along', () => { const { g, ok, no } = game(); no('a', 'skip', { from: 'give' }); no('b', 'skip', { from: 'show' }, false); ok('a', 'skip', { from: 'show' }); ok('a', 'skip', { from: 'give' }); ok('a', 'skip', { from: 'answer' }); ok('a', 'skip', { from: 'give' }); const t = g.to; ok(t, 'refuse'); ok('a', 'skip', { from: 'judge' }); assert.equal(g.phase, 'show'); });
test('the first look is longer with more gifts, also when the first player leaves; later ones are short', () => {
  for (const ids of ['abc', 'abcdefgh']) { const x = game([...ids]); assert.equal(x.g.endsAt - x.now, 2500 * (ids.length + 1)); assert.equal(H.view(x.g).data.first, true); }
  const x = game(); x.ok('a', 'out'); assert.equal(x.g.endsAt - x.now, 1e4); x.ok('b', 'wrap'); assert.equal(H.view(x.g).data.first, false); x.ok('b', 'give'); x.ok(x.g.to, 'refuse'); x.ok('b', 'said', { yes: false }); x.tick(); assert.equal(x.g.phase, 'show'); assert.equal(x.g.endsAt - x.now, 5e3); assert.equal(H.view(x.g).data.first, false);
});
test('everybody can see whether a gift was lying there before or comes from the shop', () => { const { g, ok, tick } = game(), old = () => H.view(g).data.old; ok('a', 'wrap'); assert.equal(old(), false); ok('a', 'give'); ok(g.to, 'thanks'); assert.equal(old(), true); ok(g.from, 'give'); ok(g.to, 'refuse'); ok('a', 'said', { yes: true }); tick(); assert.equal(old(), false); });
test('a refused gift nobody judges still ends the row of believed ones', () => { const { g, ok } = game(); ok('a', 'wrap'); ok('a', 'give'); ok(g.to, 'thanks'); ok(g.from, 'give'); ok(g.to, 'refuse'); assert.equal(g.run, 1); ok('a', 'skip', { from: 'judge' }); assert.equal(g.run, 0); assert.equal(g.best, 1); });
test('a long game never puts the same gift on the table twice', () => { const x = game('abcdefgh'.split(''), { limit: 5 }), { g } = x; for (let i = 0; i < 400 && g.phase !== 'over'; i++) { const ks = [...Object.values(g.hand), g.gift].map(c => c.i); assert.equal(new Set(ks).size, ks.length); if (g.phase === 'show') x.tick(); else if (g.phase === 'give') x.ok(g.from, 'give'); else if (Math.random() < .8) x.ok(g.to, 'thanks'); else { x.ok(g.to, 'refuse'); x.ok('a', 'said', { yes: Math.random() < .5 }); x.tick(); } } assert.equal(g.phase, 'over'); });
console.log(n + ' passed');
