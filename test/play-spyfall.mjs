// Spyfall's rules (play/spyfall.js) on their own: no server needed. node test/play-spyfall.mjs
import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), W = require('../play/spyfall.js'), PLACES = require('../play/spyfall-places.js');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12, IDS = 'abcdefghij'.split('');
// a started game with a known spy (b unless said), dealer a, place Chippy
function game(k = 4, opts = {}, spies = ['b']) {
  const g = W.create(), act = (id, b, host = true, now = T0) => W.act(g, P(id), b, host, now);
  const ok = (...a) => assert.equal(act(...a), null, JSON.stringify(a)) || g.phase === 'vote' && g.closing && !x.slow && W.tick(g, g.endsAt = (a[3] || T0)), no = (...a) => assert.equal(typeof act(...a), 'string', JSON.stringify(a));
  IDS.slice(0, k).forEach(id => ok(id, { move: 'join' })); ok('a', { move: 'opts', ...opts }); ok('a', { move: 'start' });
  const x = { g, ok, no, view: () => W.view(g), rig(sp = spies) { const ids = g.dealt; assert.equal(g.phase, 'ask'); Object.assign(g, { dealer: ids[0], asker: ids[0], spies: sp, place: 'Chippy', jobs: Object.fromEntries(ids.filter(i => !sp.includes(i)).map(i => [i, 'job-' + i])) }); return x; },
    tick(phase) { assert.equal(W.tick(g, g.endsAt - 1), false); assert.equal(W.tick(g, g.endsAt), true); if (phase) assert.equal(g.phase, phase); return x; },
    all(yes = true, now = T0) { for (const id of g.dealt) if (id !== g.acc.who && !Object.hasOwn(g.acc.cast, id)) ok(id, { move: 'vote', yes }, false, now); assert.equal(g.phase, 'tally'); return x; },
    catch(by, who) { ok(by, { move: 'accuse', id: who }); return x.all().tick('reveal'); } };
  return x.rig();
}
test('places: 30+, 7+ different jobs each, names fit the card', () => { assert.ok(PLACES.length >= 30); assert.equal(new Set(PLACES.map(p => p.name)).size, PLACES.length); for (const p of PLACES) { assert.ok(p.jobs.length >= 7 && p.name.length <= 18); assert.equal(new Set(p.jobs).size, p.jobs.length); } });
test('the deal: 3 to 10 players, one spy, everyone else a job of their own; two spies only from 8', () => {
  for (let k = 3; k <= 10; k++) for (const s of [1, 2]) { const g = W.create(); IDS.slice(0, k).forEach(i => W.act(g, P(i), { move: 'join' }, true)); W.act(g, P('a'), { move: 'opts', spies: s }, true); assert.equal(W.act(g, P('a'), { move: 'start' }, true, T0), null);
    const m = g.dealt.map(i => W.mine(g, i)), sp = m.filter(x => x.spy); assert.equal(sp.length, s === 2 && k >= 8 ? 2 : 1); assert.equal(W.view(g).data.spies, sp.length); assert.ok(sp.every(x => !x.place && !x.job));
    const rest = m.filter(x => !x.spy); assert.equal(new Set(rest.map(x => x.place)).size, 1); assert.equal(new Set(rest.map(x => x.job)).size, rest.length); assert.equal(g.asker, g.dealer); }
  const g = W.create(); IDS.concat('k').forEach((i, x) => assert.equal(W.act(g, P(i), { move: 'join' }, true) === null, x < 10)); const h = W.create(); ['a', 'b'].forEach(i => W.act(h, P(i), { move: 'join' }, true)); assert.ok(W.act(h, P('a'), { move: 'start' }, true));
});
test('questions: only the asker, not yourself, not straight back; the last tap can be taken back', () => {
  const { g, ok, no, view } = game(); assert.deepEqual(view().active, ['a']); no('b', { move: 'ask', id: 'c' }); for (const id of ['a', 'zz', undefined, 'constructor']) no('a', { move: 'ask', id });
  no('a', { move: 'undo' }); ok('a', { move: 'ask', id: 'b' }); assert.deepEqual(view().active, ['b']); assert.deepEqual(view().data.last, ['a', 'b']); no('b', { move: 'ask', id: 'a' }); no('b', { move: 'undo' });
  ok('a', { move: 'undo' }); assert.equal(g.asker, 'a'); assert.equal(g.last, null); no('a', { move: 'undo' }); ok('a', { move: 'ask', id: 'c' }); ok('c', { move: 'ask', id: 'b' }); no('a', { move: 'undo' }); ok('b', { move: 'ask', id: 'a' });
  const y = game(3); y.ok('a', { move: 'ask', id: 'b' }); y.ok('b', { move: 'ask', id: 'c' }); // three players: always someone left to ask
});
test('an accusation stops the clock, once each; one no and it runs on from where it was', () => {
  const { g, ok, no, view } = game(4, { clock: 5 }); assert.equal(g.endsAt, T0 + 300e3); no('c', { move: 'accuse', id: 'c' }); no('c', { move: 'accuse', id: 'x' }); assert.equal(g.phase, 'ask');
  ok('c', { move: 'accuse', id: 'a' }, false, T0 + 100e3); assert.equal(g.phase, 'vote'); assert.equal(g.left, 200e3); assert.deepEqual(view().active.sort(), ['b', 'd']);
  no('a', { move: 'vote', yes: true }); no('c', { move: 'vote', yes: false }); no('b', { move: 'vote', yes: 'yes' }); no('b', { move: 'guess', place: 'Chippy' }); no('d', { move: 'accuse', id: 'b' }); no('a', { move: 'ask', id: 'b' });
  ok('b', { move: 'vote', yes: false }, false, T0 + 110e3); assert.equal(g.phase, 'vote'); no('c', { move: 'vote', yes: false }); ok('d', { move: 'vote', yes: true }, false, T0 + 110e3);
  assert.equal(g.phase, 'tally'); assert.deepEqual(view().data.acc.votes.at(-1), ['b', false]); const t = g.endsAt; W.tick(g, t); assert.equal(g.phase, 'ask'); assert.equal(g.endsAt, t + 200e3); assert.equal(g.asker, 'a');
  no('c', { move: 'accuse', id: 'b' }); ok('d', { move: 'accuse', id: 'b' });
});
test('a vote can be changed until a few seconds after the last one', () => {
  const x = game(4), { g, ok, view } = x; x.slow = true; ok('c', { move: 'accuse', id: 'b' }); const end = g.endsAt; ok('a', { move: 'vote', yes: false }); assert.equal(g.endsAt, end); ok('d', { move: 'vote', yes: true }); assert.equal(g.phase, 'vote'); assert.equal(view().data.closing, true); assert.equal(view().data.acc.votes, null); assert.equal(g.endsAt, T0 + 5e3);
  ok('a', { move: 'vote', yes: false }, false, T0 + 4e3); assert.equal(g.endsAt, T0 + 5e3); ok('a', { move: 'vote', yes: true }, false, T0 + 4e3); assert.equal(g.endsAt, T0 + 9e3); assert.equal(W.mine(g, 'a').vote, true); x.tick('tally').tick('reveal'); assert.equal(g.found.why, 'caught');
});
test('Global places: nine jobs each, both names, and a guess from that list', () => {
  assert.equal(W.GLOBAL.length, PLACES.length); assert.equal(new Set(W.GLOBAL.map(p => p.name)).size, PLACES.length); for (const p of W.GLOBAL) { assert.equal(new Set(p.jobs).size, 9); assert.ok(p.name.length <= 32 && p.jobs.every(j => j && j.length <= 40), p.name); }
  const x = game(4, { deck: 'global' }), l = x.view().data.places; assert.ok(l.includes('Launderette / Laundromat') && !l.includes('Launderette')); x.no('b', { move: 'guess', place: 'Launderette' }); x.g.place = 'Launderette / Laundromat'; x.ok('b', { move: 'guess', place: 'Launderette / Laundromat' }); assert.equal(x.g.found.why, 'guessed');
});
test('no vote in time is a no', () => { const x = game(); x.ok('c', { move: 'accuse', id: 'b' }); x.ok('a', { move: 'vote', yes: true }); x.tick('tally'); assert.deepEqual(x.g.acc.votes.at(-1), ['d', false]); x.tick('ask'); });
test('scoring: caught 1 each, 2 for the accuser', () => { const x = game(); x.catch('c', 'b'); assert.equal(x.g.found.why, 'caught'); assert.deepEqual(x.view().data.totals, { a: 0, b: 0, c: 0, d: 0 }); x.tick('scores'); assert.deepEqual(x.view().data.totals, { a: 1, b: 0, c: 2, d: 1 }); });
test('scoring: someone else convicted 4', () => { const x = game(); x.catch('b', 'c'); assert.equal(x.g.found.why, 'wrong'); assert.deepEqual(x.g.found.got, { b: 4 }); });
test('scoring: the spy names the place 4, or gets it wrong', () => {
  const x = game(); x.no('a', { move: 'guess', place: 'Chippy' }); for (const place of ['Nowhere', null, {}]) x.no('b', { move: 'guess', place }); x.ok('b', { move: 'guess', place: 'Chippy' }); assert.equal(x.g.found.why, 'guessed'); assert.deepEqual(x.g.found.got, { b: 4 });
  const y = game(); y.ok('b', { move: 'guess', place: 'The tip' }); assert.equal(y.g.found.why, 'missed'); assert.deepEqual(y.g.found.got, { a: 1, c: 1, d: 1 });
});
test('time\'s up: one accusation each from the dealer on, used or not; nobody convicted: spy 2', () => {
  const x = game(), { g, ok, no } = x; ok('a', { move: 'accuse', id: 'c' }); x.all(false).tick('ask'); x.tick('final'); assert.deepEqual(g.final.order, ['a', 'b', 'c', 'd']); no('b', { move: 'accuse', id: 'a' }); no('b', { move: 'pass' }); no('b', { move: 'guess', place: 'Chippy' }); no('a', { move: 'ask', id: 'b' });
  ok('a', { move: 'accuse', id: 'b' }); x.all(false).tick('final'); assert.deepEqual(x.view().active, ['b']); ok('b', { move: 'pass' }); x.tick('final'); assert.deepEqual(x.view().active, ['d']); ok('d', { move: 'pass' }); assert.equal(g.phase, 'reveal'); assert.equal(g.found.why, 'time'); assert.deepEqual(g.found.got, { b: 2 });
  const y = game(); y.g.dealer = 'c'; y.tick('final'); assert.deepEqual(y.g.final.order, ['c', 'd', 'a', 'b']); y.catch('c', 'b'); assert.deepEqual(y.g.found.got, { a: 1, c: 2, d: 1 });
});
test('two spies: catching one is enough; they win together; a spy who turns the other in gets nothing', () => {
  const x = game(8, { spies: 2 }, ['b', 'h']); x.catch('h', 'b'); assert.equal(x.g.found.why, 'caught'); assert.equal(Object.keys(x.g.found.got).length, 6); assert.ok(!x.g.found.got.h);
  const y = game(8, { spies: 2 }, ['b', 'h']); y.ok('h', { move: 'guess', place: 'Chippy' }); assert.deepEqual(y.g.found.got, { b: 4, h: 4 });
});
test('the spy deals next, and asks first; places don\'t repeat', () => { const x = game(4, { rounds: 5 }), seen = new Set(); for (let i = 0; i < 4; i++) { x.rig(); x.catch('c', 'b').tick('scores'); assert.equal(x.g.dealer, 'b'); x.no('c', { move: 'next' }, false); x.ok('a', { move: 'next' }); assert.equal(x.g.asker, 'b'); assert.ok(!seen.has(x.g.place)); seen.add(x.g.place); } });
test('a whole game: three rounds, totals, the standings, play again', () => {
  const x = game(); for (let i = 0; i < 3; i++) { x.rig(); x.catch('c', 'b'); if (i < 2) { x.tick('scores'); x.ok('a', { move: 'next' }); } else x.tick('over'); }
  const r = x.view().result; assert.equal(r.find(p => p.rank === 1).id, 'c'); assert.equal(r.find(p => p.id === 'c').score, 6); assert.equal(r.find(p => p.id === 'b').score, 0); x.ok('a', { move: 'again' }); assert.equal(x.g.phase, 'setup'); x.ok('a', { move: 'start' });
  const y = game(4, { rounds: 0 }); for (let i = 0; i < 7; i++) { y.rig(); y.catch('c', 'b').tick('scores'); y.ok('a', { move: 'next' }); } assert.equal(y.g.round, 8);
});
test('ending early: a finished round counts, an unfinished one doesn\'t', () => {
  const x = game(); x.ok('a', { move: 'end' }); assert.equal(x.view().result, null); assert.equal(x.view().data.found.why, 'stopped');
  const y = game(); y.catch('c', 'b'); y.ok('a', { move: 'end' }); assert.equal(y.view().result.find(p => p.id === 'c').score, 2);
  const z = game(); z.ok('c', { move: 'accuse', id: 'b' }); z.all(); z.ok('a', { move: 'end' }); assert.equal(z.view().result.find(p => p.id === 'c').score, 2);
});
test('secrets: never in the public view or someone else\'s page, in any phase', () => {
  const x = game(5), { g, ok } = x; let k = 0;
  const check = () => { k++; const v = JSON.parse(JSON.stringify(x.view())), d = v.data; delete d.places; assert.ok(!/Chippy|job-/.test(JSON.stringify(v)), g.phase); assert.equal(d.spies, 1); assert.equal(d.found, null); assert.ok(!('place' in d) && !('jobs' in d));
    const others = { ...d }; assert.ok(!/"cast"|"spy"/.test(JSON.stringify(others))); assert.ok(!/Chippy|job-/.test(JSON.stringify(W.mine(g, 'b')))); assert.deepEqual(Object.keys(W.mine(g, 'b')), Object.keys(W.mine(g, 'a')));
    for (const id of ['a', 'c']) { const m = JSON.stringify(W.mine(g, id)); assert.ok(!new RegExp('job-[^' + id + ']').test(m)); assert.equal(W.mine(g, id).spy, false); } assert.equal(W.mine(g, 'zz'), null);
    assert.deepEqual(W.stream(g), { place: 'Chippy' }); g.opts.air = 'all'; assert.deepEqual(W.stream(g), { place: 'Chippy', spies: ['b'] }); g.opts.air = 'none'; assert.equal(W.stream(g), null); g.opts.air = 'place'; };
  check(); ok('a', { move: 'ask', id: 'b' }); check(); ok('c', { move: 'accuse', id: 'd' }); ok('a', { move: 'vote', yes: false }); check(); assert.equal(x.view().data.acc.votes, null); assert.equal(W.mine(g, 'a').vote, false); assert.equal(W.mine(g, 'e').vote, null);
  x.all(); check(); x.tick('ask'); check(); x.tick('final'); check(); assert.equal(k, 6); W.act(g, P('q'), { move: 'join' }, false, T0); assert.equal(W.mine(g, 'q'), null); assert.ok(W.act(g, P('q'), { move: 'accuse', id: 'a' }, false, T0));
  const y = game(); y.catch('c', 'b'); assert.equal(y.view().data.found.place, 'Chippy'); assert.equal(W.mine(y.g, 'a'), null); assert.equal(W.stream(y.g), null);
});
test('leaving: the asker, the one who asked, the spy, too few', () => {
  const x = game(5); x.ok('a', { move: 'ask', id: 'c' }); W.drop(x.g, 'a', T0); assert.equal(x.g.from, null); W.drop(x.g, 'c', T0); assert.equal(x.g.asker, 'd'); assert.equal(x.g.phase, 'ask'); W.drop(x.g, 'e', T0); assert.equal(x.g.phase, 'scores'); assert.equal(x.g.found.why, 'few'); assert.equal(x.g.round, 0); x.no('b', { move: 'next' });
  const y = game(5); W.drop(y.g, 'b', T0); assert.equal(y.g.found.why, 'gone'); assert.deepEqual(y.view().data.totals, { a: 0, c: 0, d: 0, e: 0 }); y.ok('a', { move: 'next' }); assert.equal(y.g.round, 1);
  const z = game(8, { spies: 2 }, ['b', 'h']); W.drop(z.g, 'h', T0); assert.equal(z.g.phase, 'ask'); assert.equal(z.view().data.spies, 2); z.catch('a', 'b'); assert.equal(z.g.found.why, 'caught');
  const q = game(5); W.drop(q.g, 'c', T0); q.ok('c', { move: 'join' }); assert.equal(W.mine(q.g, 'c'), null); q.no('a', { move: 'ask', id: 'c' }); // back again: from the next round
});
test('leaving during a vote: the accused, the accuser, the last voter, the spy', () => {
  let x = game(5); x.ok('c', { move: 'accuse', id: 'd' }); W.drop(x.g, 'd', T0); assert.equal(x.g.phase, 'ask'); x.ok('c', { move: 'accuse', id: 'b' }); // may accuse again
  x = game(5); x.ok('c', { move: 'accuse', id: 'd' }); W.drop(x.g, 'c', T0); assert.equal(x.g.phase, 'ask'); assert.ok(x.g.endsAt > T0);
  x = game(5); x.ok('c', { move: 'accuse', id: 'b' }); x.ok('a', { move: 'vote', yes: true }); x.ok('d', { move: 'vote', yes: true }); W.drop(x.g, 'e', T0); assert.equal(x.g.closing, true); x.tick('tally'); x.tick('reveal'); assert.equal(x.g.found.why, 'caught');
  x = game(5); x.ok('c', { move: 'accuse', id: 'b' }); W.drop(x.g, 'b', T0); assert.equal(x.g.found.why, 'gone');
});
test('leaving while votes are shown, in the last round of accusations, in the reveal and between rounds', () => {
  let x = game(5); x.ok('c', { move: 'accuse', id: 'b' }); x.all(); W.drop(x.g, 'b', T0); x.tick('reveal'); assert.equal(x.g.found.why, 'caught'); W.drop(x.g, 'a', T0); x.tick('scores'); W.drop(x.g, 'd', T0); x.no('c', { move: 'next' });
  x = game(5); x.ok('c', { move: 'accuse', id: 'd' }); x.all(false); W.drop(x.g, 'a', T0); x.tick('ask'); assert.ok(x.g.dealt.includes(x.g.asker)); W.drop(x.g, 'b', T0); assert.equal(x.g.found.why, 'gone');
  x = game(5); x.tick('final'); W.drop(x.g, 'a', T0); assert.deepEqual(x.view().active, ['b']); W.drop(x.g, 'c', T0); x.ok('b', { move: 'pass' }); assert.deepEqual(x.view().active, ['d']); x.ok('d', { move: 'accuse', id: 'e' }); W.drop(x.g, 'e', T0); assert.equal(x.g.phase, 'scores');
  x = game(6); x.tick('final'); x.ok('a', { move: 'accuse', id: 'f' }); W.drop(x.g, 'f', T0); assert.deepEqual(x.view().active, ['a']); x.ok('a', { move: 'accuse', id: 'e' }); W.drop(x.g, 'a', T0); assert.deepEqual(x.view().active, ['b']); W.drop(x.g, 'e', T0); for (const i of 'bcd') x.ok(i, { move: 'pass' }); assert.equal(x.g.found.why, 'time');
});
test('scrapping a round', () => { const x = game(); x.no('b', { move: 'scrap' }, false); x.ok('a', { move: 'accuse', id: 'b' }); x.ok('a', { move: 'scrap' }); assert.equal(x.g.phase, 'scores'); assert.equal(x.g.acc, null); x.no('a', { move: 'scrap' }); x.ok('a', { move: 'next' }); assert.equal(x.g.round, 1); assert.equal(x.g.deal, 2); });
test('random games, saved and loaded at every step, with people coming and going: never stuck', () => {
  for (let s = 0; s < 400; s++) {
    let g = W.create(), now = T0; const k = 3 + s % 8, R = l => l[Math.floor(Math.random() * l.length)]; IDS.slice(0, k).forEach(i => W.act(g, P(i), { move: 'join' }, true)); W.act(g, P('a'), { move: 'opts', spies: 1 + s % 2 }, true); W.act(g, P('a'), { move: 'start' }, true, now);
    for (let i = 0; i < 600 && g.phase !== 'over'; i++) {
      g = JSON.parse(JSON.stringify(g)); const id = R(IDS.slice(0, k)), o = R(IDS.slice(0, k)); now += 1000;
      if (Math.random() < .02) W.drop(g, id, now); else W.act(g, P(id), R([{ move: 'ask', id: o }, { move: 'ask', id: o }, { move: 'accuse', id: o }, { move: 'vote', yes: true }, { move: 'vote', yes: Math.random() < .8 }, { move: 'pass' }, { move: 'next' }, { move: 'join' }, { move: 'undo' }, ...(Math.random() < .05 ? [{ move: 'guess', place: g.place }] : [])]), true, now);
      if (Math.random() < .3 && W.due(g)) { now = Math.max(now, W.due(g)); W.tick(g, now); }
      const v = W.view(g); if (['ask', 'vote', 'tally', 'final', 'reveal'].includes(g.phase)) { assert.ok(g.endsAt, g.phase); if (g.phase === 'ask' || g.phase === 'final') assert.equal(v.active.length, 1, g.phase); if (g.phase !== 'reveal' && g.phase !== 'tally') { assert.ok(g.dealt.length >= 3); assert.ok(g.dealt.some(i => g.spies.includes(i))); } }
    }
  }
});
console.log(n + ' passed');
