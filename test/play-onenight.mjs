// One Night Werewolf's rules (play/onenight.js) on their own: no server needed. node test/play-onenight.mjs
import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const O = createRequire(import.meta.url)('../play/onenight.js'); let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12, ALL = 'abcdefghij'.split(''), FULL = { w: 'werewolf', m: 'minion', M: 'mason', s: 'seer', r: 'robber', t: 'troublemaker', d: 'drunk', i: 'insomniac', h: 'hunter', x: 'tanner', v: 'villager' };
const NIGHT = ['werewolf', 'minion', 'mason', 'seer', 'robber', 'troublemaker', 'drunk', 'insomniac'];
// cards: one letter each, the players' and then the three in the middle
function game(cards, opts = {}) {
  const g = O.create(), x = { g, now: T0 }, ids = ALL.slice(0, cards.length - 3), R = [...cards].map(l => FULL[l]);
  x.ok = (id, move, b = {}, host = true) => { assert.equal(O.act(g, P(id), { move, ...b }, host, x.now), null, move + ' by ' + id); x.safe(); };
  x.no = (id, move, b = {}, host = true) => { const was = JSON.stringify(g); assert.equal(typeof O.act(g, P(id), { move, ...b }, host, x.now), 'string', move + ' by ' + id); assert.equal(JSON.stringify(g), was); };
  x.tick = () => { x.now = O.due(g); assert.equal(O.tick(g, x.now), true); x.safe(); }; x.until = f => { for (let i = 0; i < 60 && !f(); i++) x.tick(); assert.ok(f()); };
  x.my = id => O.mine(g, id); x.role = p => g.roles[g.at[p]]; x.call = r => x.until(() => g.phase === 'night' && g.steps[g.step] === r);
  x.safe = () => { // saves and loads; until the cards turn over, the public part is the same whatever the cards are and whatever was done with them
    assert.deepEqual(JSON.parse(JSON.stringify(g)), g); if (['setup', 'turn', 'replay', 'scores', 'over'].includes(g.phase)) return; const v = O.view(g), h = JSON.parse(JSON.stringify(g));
    h.roles = [...h.roles.slice(1), h.roles[0]]; h.notes = Object.fromEntries(h.cast.map(id => [id, []])); h.swaps = []; h.marks = []; h.at = { ...h.first }; h.auto = null; if (h.found) h.found = { ...h.found, roles: h.roles, at: h.at, swaps: [], sides: [], got: {}, dead: [], shot: null, hunter: null, wolves: 0 }; const w = O.view(h); assert.deepEqual(w, v);
    if (g.phase === 'night') assert.deepEqual(v.active, []); if (g.opts.air === 'none') assert.equal(O.stream(g), null); assert.equal(x.my('nobody'), null);
  };
  ids.forEach(id => x.ok(id, 'join')); x.ok('a', 'opts', opts); x.ok('a', 'start'); assert.deepEqual(g.cast, ids); assert.equal(g.roles.length, cards.length); g.roles = R; g.steps = NIGHT.filter(r => R.includes(r));
  x.day = () => x.until(() => g.phase === 'day'); x.vote = o => { x.day(); if (g.phase === 'day') x.ok('a', 'skip', { from: 'day' }); for (const [id, v] of Object.entries(o)) x.ok(id, 'vote', { v }); x.until(() => g.phase === 'tally'); return g.found; }; return x;
}
test('the cards: always three more than players, two Werewolves, Masons in pairs, for every setting', () => {
  for (let k = 3; k <= 10; k++) for (const o of [{ deck: 'easy' }, { deck: 'mix' }, { deck: 'wild' }, { deck: 'own', minion: true, mason: true, drunk: true, insomniac: true, hunter: true, tanner: true }, { deck: 'own', tanner: true }, { deck: 'own' }]) { const l = O.deck(k, o), c = r => l.filter(x => x === r).length; assert.equal(l.length, k + 3); assert.equal(c('werewolf'), 2); assert.ok([0, 2].includes(c('mason'))); for (const r of ['seer', 'robber', 'troublemaker']) assert.equal(c(r), 1); for (const r of ['minion', 'drunk', 'insomniac', 'hunter', 'tanner']) assert.ok(c(r) <= 1); }
  assert.deepEqual(O.deck(5, { deck: 'easy' }).slice(5), ['villager', 'villager', 'villager']); assert.ok(O.deck(3, { deck: 'own', tanner: true }).includes('tanner'));
});
test('two Werewolves see each other and look at nothing; one alone may look at one card in the middle', () => {
  let x = game('wwsrtv'); x.no('a', 'see', { at: 'c0' }); x.call('werewolf'); assert.deepEqual(x.my('a').with, ['b']); assert.deepEqual(x.my('a').can, {}); x.no('a', 'see', { at: 'c0' }); assert.equal(x.my('c').up, undefined); x.no('c', 'see', { at: 'a' });
  x = game('wvsrtw'); x.call('werewolf'); assert.deepEqual(x.my('a').can, { move: 'see', mid: true }); x.no('a', 'see', { at: 'b' }); x.no('a', 'see', { at: 'c3' }); x.no('a', 'see'); x.ok('a', 'see', { at: 'c2' }); assert.equal(x.my('a').notes[1].role, 'werewolf'); x.no('a', 'see', { at: 'c1' });
});
test('the Minion sees the Werewolves, they don\'t see the Minion; Masons see each other', () => {
  let x = game('mwwMMsrt'); x.call('werewolf'); assert.deepEqual(x.my('b').with, ['c']); x.call('minion'); assert.deepEqual(x.my('a').with, ['b', 'c']); assert.equal(x.my('b').up, undefined); x.call('mason'); assert.deepEqual(x.my('d').with, ['e']);
  x = game('mMvsrtwwM'); x.call('minion'); assert.deepEqual(x.my('a').with, []); x.call('mason'); assert.deepEqual(x.my('b').with, []);
});
test('the Seer: one player, or two in the middle, never both', () => {
  let x = game('swwrtv'); x.call('seer'); x.no('a', 'see', { at: 'a' }); x.no('a', 'see', { at: 'z' }); x.ok('a', 'see', { at: 'b' }); assert.equal(x.my('a').notes[0].role, 'werewolf'); x.no('a', 'see', { at: 'c' }); x.no('a', 'see', { at: 'c0' });
  x = game('swwrtv'); x.call('seer'); x.ok('a', 'see', { at: 'c1' }); assert.equal(x.my('a').can.not, 'c1'); x.no('a', 'see', { at: 'c1' }); x.no('a', 'see', { at: 'b' }); x.ok('a', 'see', { at: 'c0' }); x.no('a', 'see', { at: 'c2' }); assert.deepEqual(x.my('a').notes.map(z => z.role), ['troublemaker', 'robber']);
});
test('the Robber takes a card, sees it, and doesn\'t wake again as what it is', () => {
  const x = game('rivwwst'); x.no('a', 'rob', { at: 'b' }); x.call('robber'); x.no('b', 'rob', { at: 'a' }); x.no('a', 'rob', { at: 'a' }); x.no('a', 'rob', { at: 'c0' }); x.ok('a', 'rob', { at: 'b' }); x.no('a', 'rob', { at: 'c' }); assert.equal(x.role('a'), 'insomniac'); assert.equal(x.role('b'), 'robber'); assert.equal(x.my('a').notes[0].role, 'insomniac'); assert.equal(x.my('a').role, 'robber');
  x.call('insomniac'); assert.equal(x.my('a').up, undefined); assert.equal(x.my('b').notes[0].role, 'robber');
});
test('the Troublemaker swaps two others, unseen; the first can be taken back', () => {
  const x = game('twsvrwv'); x.call('troublemaker'); x.no('a', 'mix', { at: 'a' }); x.no('a', 'mix', { at: 'c0' }); x.ok('a', 'mix', { at: 'b' }); x.ok('a', 'mix', { at: 'b' }); assert.deepEqual(x.my('a').marks, []); x.ok('a', 'mix', { at: 'b' }); x.ok('a', 'mix', { at: 'c' }); x.no('a', 'mix', { at: 'd' }); assert.equal(x.role('b'), 'seer'); assert.equal(x.role('c'), 'werewolf'); assert.ok(!JSON.stringify(x.my('a')).includes('werewolf')); assert.deepEqual(x.my('b'), { role: 'werewolf', notes: x.g.notes.b });
});
test('the Drunk has to swap, and never sees what for', () => {
  let x = game('dvsrtww'); x.call('drunk'); x.no('a', 'drink', { at: 'b' }); x.ok('a', 'drink', { at: 'c1' }); x.no('a', 'drink', { at: 'c0' }); assert.equal(x.role('a'), 'werewolf'); assert.equal(x.role('c1'), 'drunk'); assert.ok(!JSON.stringify(x.my('a')).includes('werewolf'));
  x = game('dvsrtww'); x.call('drunk'); const end = x.g.endsAt; x.tick(); assert.equal(x.g.steps[x.g.step], 'drunk'); assert.equal(x.g.endsAt, end); assert.notEqual(x.role('a'), 'drunk'); assert.equal(x.g.swaps.length, 1);
});
test('swaps add up in the order of the night', () => { const x = game('rtdiwsw'); x.call('robber'); x.ok('a', 'rob', { at: 'b' }); x.call('troublemaker'); x.ok('b', 'mix', { at: 'a' }); x.ok('b', 'mix', { at: 'c' }); x.call('drunk'); x.ok('c', 'drink', { at: 'c0' }); x.call('insomniac'); assert.deepEqual(['a', 'b', 'c', 'd', 'c0', 'c1', 'c2'].map(x.role), ['drunk', 'robber', 'werewolf', 'insomniac', 'troublemaker', 'seer', 'werewolf']); });
test('every role takes the same time, held by somebody or not, acted or not', () => {
  const times = (cards, night, act) => { const x = game(cards, { night }), l = []; let s = -2, t = 0; x.until(() => { if (x.g.phase === 'night' && x.g.step !== s || x.g.phase === 'day' && s !== 99) { l.push(x.now - t); s = x.g.phase === 'day' ? 99 : x.g.step; t = x.now; if (act && x.g.steps[s] === 'robber') x.ok('b', 'rob', { at: 'a' }); } return x.g.phase === 'day'; }); return l.slice(1); };
  const d = times('drsitww', 'dark', true); assert.deepEqual(times('wwtdrsi', 'dark'), d); const e = times('drsitww', 'eyes', true); assert.deepEqual(times('wwtdrsi', 'eyes'), e); e.slice(1).forEach((t, i) => assert.equal(t, d[i + 1] + 5000));
});
test('who dies, who wins', () => {
  const go = (cards, votes, dead, sides, got) => { const f = game(cards).vote(votes); assert.deepEqual([f.dead, f.sides, f.got], [dead, sides, got], cards + JSON.stringify(votes)); };
  go('wvvvsrt', { a: 'b', b: 'a', c: 'a', d: 'a' }, ['a'], ['village'], { b: 1, c: 1, d: 1 }); go('wvvvsrt', { a: 'b', b: 'a', c: 'b', d: 'a' }, ['a', 'b'], ['village'], { b: 1, c: 1, d: 1 }); // level: both die
  go('wvvvsrt', { a: 'b', b: 'c', c: 'b', d: 'a' }, ['b'], ['wolves'], { a: 2 }); go('wvvvsrt', { a: 'b', b: 'c', c: 'd', d: 'a' }, [], ['wolves'], { a: 2 }); go('wvvvsrt', {}, [], ['wolves'], { a: 2 }); go('wvvvsrt', { b: 'a' }, [], ['wolves'], { a: 2 });
  go('wmvvsrt', { a: 'b', b: 'c', c: 'b', d: 'a' }, ['b'], ['wolves'], { a: 2, b: 2 }); go('wmvvsrt', { a: 'b', b: 'c', c: 'a', d: 'a' }, ['a'], ['village'], { c: 1, d: 1 });
  go('vvvvwwt', { a: 'b', b: 'c', c: 'd', d: 'a' }, [], ['village'], { a: 1, b: 1, c: 1, d: 1 }); go('vvvvwwt', { a: 'b', b: 'c', c: 'b', d: 'a' }, ['b'], [], {}); go('mvvvwwt', { a: 'b', b: 'c', c: 'b', d: 'a' }, ['b'], ['wolves'], { a: 2 }); go('mvvvwwt', { a: 'b', b: 'a', c: 'a', d: 'a' }, ['a'], ['village'], { b: 1, c: 1, d: 1 });
  go('mvvvwwt', { a: 'b', b: 'a', c: 'b', d: 'a' }, ['a', 'b'], ['wolves'], { a: 2 }); go('mvvvwwt', { a: 'b', b: 'c', c: 'd', d: 'a' }, [], ['village'], { b: 1, c: 1, d: 1 });
});
test('the Tanner wins by dying, and takes the win from the Werewolves', () => {
  let f = game('xwvvsrt').vote({ a: 'b', b: 'a', c: 'a', d: 'a' }); assert.deepEqual([f.sides, f.got], [['tanner'], { a: 3 }]); f = game('xwvvsrt').vote({ a: 'b', b: 'a', c: 'b', d: 'a' }); assert.deepEqual([f.sides, f.got], [['tanner', 'village'], { a: 3, c: 1, d: 1 }]);
  f = game('xmvvwwt').vote({ a: 'b', b: 'a', c: 'a', d: 'a' }); assert.deepEqual([f.sides, f.got], [['tanner'], { a: 3 }]); f = game('xwvvsrt').vote({ a: 'c', b: 'c', c: 'b', d: 'a' }); assert.deepEqual([f.sides, f.got], [['wolves'], { b: 2 }]);
});
test('the Hunter takes somebody along', () => {
  let f = game('hwvvsrt').vote({ a: 'b', b: 'a', c: 'a', d: 'c' }); assert.deepEqual([f.top, f.shot, f.dead, f.sides], [['a'], 'b', ['a', 'b'], ['village']]); f = game('hwvvsrt').vote({ a: 'c', b: 'a', c: 'a', d: 'c' }); assert.deepEqual([f.top, f.shot, f.sides], [['a', 'c'], null, ['wolves']]); f = game('hwvvsrt').vote({ b: 'a', c: 'a' }); assert.deepEqual([f.shot, f.dead], [null, ['a']]); f = game('hxwvsrt').vote({ a: 'b', b: 'a', c: 'a' }); assert.deepEqual(f.sides, ['tanner']);
});
test('what counts is the card in front of you now', () => { const x = game('rwvvstw'); x.call('robber'); x.ok('a', 'rob', { at: 'b' }); const f = x.vote({ a: 'b', b: 'a', c: 'b', d: 'b' }); assert.deepEqual([f.dead, f.sides, f.got], [['b'], ['wolves'], { a: 2 }]); });
test('votes: not yourself, changing your mind, a last few seconds', () => { const x = game('wvvsrtv'); x.no('b', 'vote', { v: 'a' }); x.day(); x.ok('a', 'skip', { from: 'day' }); x.no('a', 'skip', { from: 'day' }); x.no('b', 'vote', { v: 'b' }); x.no('b', 'vote', { v: 'c0' }); x.no('b', 'vote'); for (const id of 'abcd') x.ok(id, 'vote', { v: id === 'a' ? 'b' : 'a' }); assert.equal(x.g.closing, true); assert.equal(x.g.endsAt, x.now + 5e3); x.ok('b', 'vote', { v: 'c' }); assert.equal(x.my('b').vote, 'c'); x.tick(); assert.equal(x.g.phase, 'tally'); assert.equal(x.g.found.votes.b, 'c'); assert.equal(O.view(x.g).data.found.roles, undefined); });
test('saying who you are: any card that\'s in the game, only by day', () => { const x = game('wvvsrtv'); x.no('a', 'claim', { role: 'seer' }); x.day(); x.no('a', 'claim', { role: 'tanner' }); x.ok('a', 'claim', { role: 'seer' }); assert.deepEqual(O.view(x.g).data.claims, { a: 'seer' }); x.ok('a', 'claim', { role: '' }); assert.deepEqual(x.g.claims, {}); x.ok('a', 'ready'); x.ok('a', 'ready'); x.ok('a', 'ready'); x.ok('b', 'ready'); assert.equal(x.g.phase, 'day'); x.ok('c', 'ready'); assert.equal(x.g.phase, 'vote'); });
test('the replay: a beat for every swap, then the scores; viewers know as much as the host allows', () => {
  let x = game('rtdwsvw', { rounds: 1 }); assert.deepEqual(O.stream(x.g).roles, x.g.roles); x.call('robber'); assert.deepEqual(O.stream(x.g).up, ['a']); x.ok('a', 'rob', { at: 'd' }); assert.deepEqual(O.stream(x.g).does.map(z => [z.by, z.at, z.role]), [['a', 'd', 'werewolf']]); x.vote({ a: 'b', b: 'a', c: 'a', d: 'a' }); assert.deepEqual(x.g.swaps.map(z => z.k), ['robber', 'drunk']);
  x.tick(); assert.equal(x.g.phase, 'turn'); assert.deepEqual(O.view(x.g).data.found.dead, ['a']); x.tick(); for (const b of [0, 1, 2]) { assert.deepEqual([x.g.phase, x.g.beat], ['replay', b]); x.tick(); } assert.equal(x.g.phase, 'over'); const f = x.g.history[0]; assert.deepEqual(O.view(x.g).result.filter(p => p.rank === 1).map(p => p.id), Object.keys(f.got)); assert.ok(f.got.b && !f.got.a);
  x = game('rtdwsvw', { air: 'none' }); assert.equal(O.stream(x.g), null); x.vote({}); x.tick(); x.ok('a', 'skip', { from: 'turn', beat: 0 }); x.ok('a', 'skip', { from: 'replay', beat: 0 }); assert.equal(x.g.phase, 'scores'); x.no('a', 'skip', { from: 'replay', beat: 0 }); x.no('b', 'next', {}, false); x.ok('a', 'next'); assert.equal(x.g.round, 2);
});
test('the replay tells everything done with a card, looks too, and keeps what people said', () => {
  const x = game('wsriwtv', { rounds: 1 }); x.call('werewolf'); x.ok('a', 'see', { at: 'c1' }); x.call('seer'); x.ok('b', 'see', { at: 'c2' }); x.ok('b', 'see', { at: 'c0' }); x.call('robber'); x.ok('c', 'rob', { at: 'd' }); x.day(); assert.ok(!('log' in O.view(x.g).data)); x.ok('a', 'claim', { role: 'seer' });
  const f = x.vote({ a: 'b', b: 'a', c: 'a', d: 'a' }), want = [{ by: 'a', k: 'peek', at: ['c1'], roles: ['troublemaker'] }, { by: 'b', k: 'seer', at: ['c2', 'c0'], roles: ['villager', 'werewolf'] }, { by: 'c', k: 'robber', a: 'c', b: 'd' }, { by: 'd', k: 'insomniac', at: ['d'], roles: ['robber'] }];
  assert.deepEqual(f.log, want); assert.deepEqual(Object.keys(O.view(x.g).data.found).sort(), ['cast', 'top', 'votes']); x.tick(); x.tick(); for (let b = 0; b <= 4; b++) { assert.deepEqual([x.g.phase, x.g.beat], ['replay', b]); x.tick(); } assert.equal(x.g.phase, 'over'); assert.deepEqual(x.g.history[0].claims, { a: 'seer' }); assert.deepEqual(O.view(x.g).data.recap.log, want); // the last round is told at the end of the game too
  const y = game('swwrtv'); y.call('seer'); y.ok('a', 'see', { at: 'b' }); y.vote({}); y.tick(); y.ok('a', 'skip', { from: 'turn', beat: 0 }); assert.deepEqual(y.g.found.log.map(z => z.k), ['seer']); y.g.found.swaps = []; delete y.g.found.log; y.tick(); assert.equal(y.g.phase, 'scores'); // a round begun before there was a log
});
test('leaving and coming in', () => {
  let x = game('wvvsrtvw'); x.ok('e', 'out'); assert.equal(x.g.cast.length, 4); assert.equal(x.g.why, 'e'); assert.equal(x.g.phase, 'cards'); x.until(() => x.g.phase === 'night' && x.g.step > 0); x.ok('e', 'join'); assert.equal(x.my('e'), null); x.ok('d', 'out'); assert.equal(x.g.phase, 'cards'); assert.ok(x.g.cast.includes('e')); assert.equal(x.g.round, 1);
  x = game('wvvsrtv'); x.day(); x.ok('a', 'out'); assert.equal(x.g.phase, 'day'); x.ok('b', 'ready'); x.ok('c', 'ready'); assert.equal(x.g.phase, 'vote'); x.ok('b', 'vote', { v: 'a' }); x.ok('c', 'vote', { v: 'a' }); x.ok('d', 'vote', { v: 'a' }); assert.equal(x.g.closing, true); x.tick(); assert.deepEqual(x.g.found.sides, ['village']); assert.deepEqual(x.g.found.got, { b: 1, c: 1, d: 1 });
  x = game('wvvsrt'); x.call('seer'); x.ok('b', 'out'); assert.equal(x.g.phase, 'scores'); assert.ok(x.g.dropped); x.no('a', 'next'); x.ok('b', 'join'); x.ok('a', 'next'); assert.equal(x.g.round, 1); x = game('wvvsrt'); x.day(); x.ok('b', 'out'); assert.equal(x.g.phase, 'scores'); x.ok('a', 'end'); assert.equal(O.view(x.g).cancelled, true);
});
test('hundreds of whole games by chance', () => {
  const rnd = k => Math.floor(Math.random() * k), won = {};
  for (let k = 0; k < 400; k++) {
    const size = 3 + k % 8, g = O.create(), ids = ALL.slice(0, size); let now = T0; const act = (id, move, b = {}) => O.act(g, P(id), { move, ...b }, true, now); ids.forEach(id => act(id, 'join')); act('a', 'opts', { deck: ['easy', 'mix', 'wild', 'own'][k % 4], night: ['dark', 'eyes'][k % 2], rounds: 1 }); assert.equal(act('a', 'start'), null);
    for (let i = 0; g.phase !== 'over'; i++) {
      assert.ok(i < 500, 'stuck in ' + g.phase); if (g.phase === 'night') for (const id of g.cast) { const m = O.mine(g, id); if (!m || !m.can) continue; for (let j = 0; j < 2; j++) { const q = O.mine(g, id).can; if (q.move && rnd(5)) { const l = [...(q.mid ? ['c0', 'c1', 'c2'].filter(c => c !== q.not) : []), ...(q.players ? g.cast.filter(z => z !== id && !(j && g.marks.includes(z))) : [])]; assert.equal(act(id, q.move, { at: l[rnd(l.length)] }), null); } } }
      if (g.phase === 'vote') for (const id of g.cast) if (rnd(9)) act(id, 'vote', { v: g.cast.filter(z => z !== id)[rnd(size - 1)] }); if (k % 9 === 0 && !rnd(30) && ids.length > 4) act(ids.pop(), 'out');
      const cards = Object.values(g.at); assert.equal(new Set(cards).size, cards.length); if (g.phase === 'over') break; now = O.due(g) || now; if (g.phase === 'scores') { if (act('a', 'next')) break; } else if (g.phase !== 'over') assert.equal(O.tick(g, now), true);
    }
    for (const r of g.history) won[r.sides.join('+')] = (won[r.sides.join('+')] || 0) + 1;
  }
  assert.ok(won.village && won.wolves && won.tanner && won['']);
});
console.log(n + ' passed');
