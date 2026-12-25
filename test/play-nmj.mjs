// No More Jockeys' rules (play/nmj.js) on their own: no server needed. node test/play-nmj.mjs
import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const N = createRequire(import.meta.url)('../play/nmj.js'), T0 = 1e12, P = id => ({ id, name: id.toUpperCase() });
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
function game(ids = ['a', 'b', 'c', 'd'], opts = {}, start = true) {
  const g = N.create(), ok = (id, move, x, host = true, now = T0) => assert.equal(N.act(g, P(id), { move, ...x }, host, now), null, move + JSON.stringify(x)), no = (id, move, x, host = true) => { const was = JSON.stringify(g); assert.equal(typeof N.act(g, P(id), { move, ...x }, host, T0), 'string', move + JSON.stringify(x)); assert.equal(JSON.stringify(g), was); };
  ids.forEach(id => ok(id, 'join')); ok('a', 'opts', opts); if (start) { ok('a', 'start'); g.order = ids.slice(); g.turn = ids[0]; }
  let k = 0; const x = { g, ok, no, view: () => N.view(g).data, say: (nm = 'Person ' + ++k, cat = 'cat ' + k) => ok(g.turn, 'say', { name: nm, cat }), all: () => { for (const id of N.view(g).active) if (g.phase === 'respond') ok(id, 'accept'); },
    turn(nm, cat) { x.say(nm, cat); x.all(); }, chal(by, claim = 'cat 1') { ok(by, 'challenge', { claim }); }, votes(v) { for (const [id, y] of Object.entries(v)) ok(id, 'vote', { v: y }); }, shown() { assert.equal(g.phase, 'verdict'); assert.ok(N.tick(g, g.endsAt)); } };
  return x;
}
const phases = { // a game with one ban (cat 1, by a) and b to move, stopped in each phase
  turn: x => x.turn(), respond: x => { x.turn(); x.say(); }, another: x => { x.turn(); x.say(); x.ok('c', 'another'); }, vote: x => { x.turn(); x.say(); x.chal('c'); },
  verdict: x => { phases.vote(x); x.votes({ a: 'out', b: 'safe', c: 'out', ...(x.g.order.includes('d') ? { d: 'safe' } : {}) }); },
};
const at = (ph, ids, opts) => { const x = game(ids, opts); phases[ph](x); assert.equal(x.g.phase, ph); return x; };

test('three to twelve players; the order is shuffled; host moves are the host\'s', () => {
  const x = game(['a', 'b'], {}, false); x.no('a', 'start'); x.ok('c', 'join'); x.no('b', 'start', {}, false); x.ok('a', 'start'); assert.deepEqual([...x.g.order].sort(), ['a', 'b', 'c']); assert.deepEqual(x.g.tokens, { a: 3, b: 3, c: 3 }); x.no('b', 'skip', {}, false); x.no('b', 'go', {}, false);
  const y = game([...'abcdefghijkl'], {}, false); y.no('m', 'join'); const first = new Set(); for (let i = 0; i < 80; i++) { y.ok('a', 'start'); first.add(y.g.turn); y.ok('a', 'end'); y.ok('a', 'again'); } assert.ok(first.size > 5);
});
test('a move: whose turn, tidy text, everyone else accepts', () => {
  const x = game(), { g, ok, no } = x; no('b', 'say', { name: 'X', cat: 'y' }); no('a', 'say', { name: ' ', cat: 'y' }); no('a', 'say', { name: 'X', cat: 'No more…' }); no('a', 'say', { name: 'X' }); no('a', 'say', { name: { a: 1 }, cat: ['y'] }); no('a', 'say', { name: '?!', cat: 'y' }); no('a', 'toString');
  ok('a', 'say', { name: ' Judi\nDench ', cat: 'No More… people called Judi. ' }); assert.deepEqual(g.move, { by: 'a', names: ['Judi Dench'], cat: 'people called Judi' }); assert.deepEqual(N.view(g).active, ['b', 'c', 'd']);
  no('a', 'accept'); no('zz', 'accept'); no('a', 'say', { name: 'Z', cat: 'z' }); ok('b', 'accept'); ok('b', 'accept'); ok('c', 'accept'); assert.equal(g.phase, 'respond'); ok('d', 'accept'); assert.equal(g.turn, 'b'); assert.equal(x.view().bans, 1); assert.equal(x.view().move, null);
  no('b', 'say', { name: 'JUDI  DENCH!', cat: 'dames' }); ok('b', 'say', { name: 'Adèle', cat: 'x'.repeat(300) }); assert.equal(g.move.cat.length, 90); x.all(); no('c', 'say', { name: 'adele', cat: 'z' });
});
test('another: a second name or a new ban, then everyone answers again', () => {
  const x = at('another'), { g, ok, no } = x; no('c', 'more', { name: 'X' }); no('c', 'accept'); no('d', 'challenge', { claim: 'cat 1' }); no('b', 'more', { name: 'person 2' }); no('b', 'more', { name: 'Person 1' }); assert.deepEqual(N.view(g).active, ['b']);
  ok('b', 'more', { name: 'Someone Else' }); assert.equal(g.phase, 'respond'); assert.deepEqual(g.accepted, []); ok('d', 'accept'); ok('d', 'another'); no('b', 'recat', { cat: 'CAT 2' }); ok('b', 'recat', { cat: 'no more hats' }); assert.deepEqual(g.move, { by: 'b', names: ['Person 2', 'Someone Else'], cat: 'hats' }); x.all(); assert.equal(g.moves[1].cat, 'hats');
});
test('a challenge: costs a token, needs a claim and a ban to break', () => {
  const x = game(), { g, ok, no } = x; x.say(); no('b', 'challenge', { claim: 'cat 1' }); x.all(); x.say(); no('b', 'challenge', { claim: 'x' }); no('c', 'challenge', { claim: ' ' }); no('c', 'challenge'); ok('c', 'accept'); x.chal('c'); assert.equal(g.tokens.c, 2); assert.equal(g.vote.match, 0);
  no('zz', 'vote', { v: 'out' }); no('a', 'vote', { v: 'maybe' }); no('a', 'vote', { v: 'constructor' }); ok('a', 'vote', { v: 'safe' }); ok('a', 'vote', { v: 'out' }); assert.equal(g.vote.votes.a, 'out');
});
test('upheld: out, token back, the ban doesn\'t count, next player\'s turn', () => {
  const x = at('vote'), { g } = x; x.votes({ a: 'out', b: 'safe', c: 'out', d: 'out' }); assert.equal(g.verdict.out, true); assert.ok(x.view().alive.includes('b')); x.shown();
  assert.equal(g.tokens.c, 3); assert.deepEqual(x.view().alive, ['a', 'c', 'd']); assert.equal(g.turn, 'c'); assert.equal(x.view().bans, 1); assert.equal(g.moves[1].broke, 'cat 1'); x.no('b', 'accept'); x.no('c', 'say', { name: 'Person 2', cat: 'q' }); x.say(); assert.deepEqual(N.view(g).active, ['a', 'd']); x.no('b', 'accept');
});
test('not upheld: the token is gone and everyone answers again', () => { const x = at('vote'), { g } = x; x.ok('c', 'vote', { v: 'out' }); x.votes({ a: 'safe', b: 'safe', d: 'safe' }); assert.deepEqual([g.verdict.yes, g.verdict.no, g.verdict.out], [1, 3, false]); x.shown(); assert.equal(g.phase, 'respond'); assert.equal(g.tokens.c, 2); assert.deepEqual(N.view(g).active, ['a', 'c', 'd']);
  x.chal('c'); x.votes({ a: 'safe', b: 'safe', c: 'out', d: 'safe' }); x.shown(); x.chal('c'); x.votes({ a: 'safe', b: 'safe', c: 'out', d: 'safe' }); x.shown(); x.no('c', 'challenge', { claim: 'cat 1' }); x.all(); assert.equal(x.view().bans, 2); });
test('a level vote: the challenged player\'s own vote decides', () => { for (const [v, out] of [['out', true], ['safe', false]]) { const x = at('vote'); x.votes(v === 'out' ? { a: 'safe', b: v, c: 'out', d: 'safe' } : { a: 'out', b: v, c: 'out', d: 'safe' }); assert.equal(x.g.verdict.tie, true); assert.equal(x.g.verdict.out, out); } });
test('the last one standing wins; the rest by how long they lasted', () => {
  const x = game(['a', 'b', 'c']), { g } = x; x.turn(); x.say(); x.chal('c'); x.votes({ a: 'out', b: 'safe', c: 'out' }); x.shown(); x.say(); x.chal('a'); x.votes({ a: 'out', b: 'out', c: 'out' }); x.shown(); assert.equal(g.phase, 'over');
  const v = N.view(g); assert.deepEqual(v.result.map(r => [r.id, r.rank]), [['a', 1], ['c', 2], ['b', 3]]); assert.equal(v.cancelled, false); assert.equal(v.data.list.length, 3); assert.equal(v.data.list[2].broke, 'cat 1'); assert.equal(N.mine(g, 'b'), null);
  x.ok('a', 'again'); assert.equal(g.moves, undefined); x.ok('a', 'start'); assert.equal(g.moves.length, 0); assert.deepEqual(g.down, []);
});
test('two left: the knocked out vote too, but not whoever left', () => {
  const fin = () => { const x = game(['a', 'b', 'c', 'd']); x.turn(); x.say(); x.chal('c'); x.votes({ a: 'out', b: 'safe', c: 'out', d: 'out' }); x.shown(); x.say(); x.chal('d'); x.no('b', 'vote', { v: 'out' }); // three left: b has no vote
    x.votes({ a: 'out', c: 'safe', d: 'out' }); x.shown(); assert.deepEqual(x.view().alive, ['a', 'd']); x.say(); x.chal('a'); return x; };
  let x = fin(); assert.deepEqual(N.view(x.g).active, ['a', 'b', 'c', 'd']); assert.deepEqual(x.view().vote.voters, ['a', 'b', 'c', 'd']); x.ok('b', 'vote', { v: 'out' }); assert.equal(N.mine(x.g, 'b').vote, 'out'); assert.ok(N.mine(x.g, 'b').list); assert.equal(N.mine(x.g, 'a').list, undefined); assert.ok(!/"votes"/.test(JSON.stringify(N.view(x.g))));
  x.votes({ a: 'out', c: 'out', d: 'safe' }); assert.equal(x.g.verdict.out, true); x.shown(); assert.equal(N.view(x.g).result[0].id, 'a'); // d's own vote no longer saves them
  x = fin(); x.votes({ a: 'out', b: 'out', c: 'safe', d: 'safe' }); assert.deepEqual([x.g.verdict.tie, x.g.verdict.out], [true, false]);
  x = fin(); x.votes({ a: 'out', c: 'out', d: 'safe' }); x.ok('b', 'out'); assert.equal(x.g.phase, 'verdict'); assert.equal(x.g.verdict.out, true); // b went to bed: nobody waits
  x = fin(); x.ok('b', 'vote', { v: 'safe' }); x.ok('b', 'out'); x.no('b', 'vote', { v: 'safe' }); assert.deepEqual(x.g.vote.votes, {}); x.ok('b', 'join'); assert.ok(x.view().vote.voters.includes('b'));
  x = at('turn', ['a', 'b', 'c']); x.ok('a', 'out'); x.ok('a', 'join'); x.say(); x.chal('c'); x.no('a', 'vote', { v: 'out' }); assert.deepEqual(x.view().vote.voters, ['b', 'c']);
});
test('the timer: a token each time, out with none left; it stops while people answer', () => {
  const x = game(['a', 'b', 'c'], { timer: 60 }), { g } = x; assert.equal(N.due(g), T0 + 60e3); assert.equal(N.tick(g, T0 + 59e3), false); assert.ok(N.tick(g, T0 + 60e3)); assert.equal(g.turn, 'b'); assert.equal(g.tokens.a, 2); assert.equal(N.due(g), T0 + 120e3);
  x.turn(); x.say(); assert.equal(N.due(g), null); x.ok('b', 'another'); assert.equal(N.due(g), T0 + 60e3); N.tick(g, T0 + 60e3); assert.equal(g.tokens.c, 2); assert.equal(g.turn, 'a'); assert.equal(g.move, null); assert.equal(x.view().bans, 1);
  g.tokens.a = 0; N.tick(g, N.due(g)); assert.deepEqual(g.down, [{ id: 'a', why: 'time' }]); assert.equal(g.turn, 'b'); g.tokens.b = 0; N.tick(g, N.due(g)); assert.equal(g.phase, 'over'); assert.equal(N.view(g).result[0].id, 'c'); assert.equal(N.due(game().g), null);
});
test('hosts move things along', () => {
  let x = at('turn'); x.ok('a', 'skip'); assert.equal(x.g.turn, 'c'); assert.equal(x.g.tokens.b, 3); x.no('a', 'go'); x = at('another'); x.ok('a', 'skip'); assert.equal(x.g.turn, 'c'); assert.equal(x.view().bans, 1); x.ok('c', 'say', { name: 'Person 2', cat: 'q' }); // a skipped name is free again
  x = at('respond'); x.no('a', 'skip'); x.ok('a', 'go'); assert.equal(x.view().bans, 2); x = at('vote'); x.ok('a', 'go'); assert.equal(x.g.verdict.out, false); x = at('vote'); x.votes({ a: 'out' }); x.ok('a', 'go'); assert.equal(x.g.verdict.out, true); x.no('a', 'go');
});
test('leaving in every phase: out of this game, and nobody waits for them', () => {
  for (const ph of Object.keys(phases)) for (const id of ['a', 'b', 'c', 'd']) {
    const x = at(ph), { g } = x; x.ok(id, 'out'); assert.ok(!x.view().alive.includes(id), ph + id); x.ok(id, 'join'); assert.ok(!x.view().alive.includes(id)); x.no(id, 'accept'); assert.ok(N.mine(g, id).list);
    for (let i = 0; i < 40 && g.phase !== 'over'; i++) { // it still plays to the end
      const act = N.view(g).active; assert.ok(!act.includes(id)); if (g.phase === 'verdict') { x.shown(); continue; } assert.ok(act.length, ph + id + g.phase);
      if (g.phase === 'turn') x.say('New ' + i, 'new ' + i); else if (g.phase === 'another') x.ok(g.turn, 'more', { name: 'More ' + i }); else if (g.phase === 'respond') x.chal(act.find(a => g.tokens[a]) || assert.fail()); else act.forEach(a => g.phase === 'vote' && x.ok(a, 'vote', { v: 'out' }));
    }
    assert.equal(g.phase, 'over', ph + id); assert.equal(N.view(g).result.filter(r => r.rank === 1).length, 1);
  }
});
test('leaving: what happens to the move, the challenge and the votes', () => {
  let x = at('respond'); x.ok('b', 'out'); assert.equal(x.g.turn, 'c'); assert.equal(x.view().bans, 1); x = at('respond'); x.ok('a', 'accept'); x.ok('c', 'accept'); x.ok('d', 'out'); assert.equal(x.view().bans, 2);
  x = at('vote'); x.ok('b', 'out'); assert.equal(x.g.tokens.c, 3); assert.equal(x.g.turn, 'c'); x = at('vote'); x.votes({ a: 'out', b: 'safe', d: 'out' }); x.ok('c', 'out'); assert.equal(x.g.verdict.out, true); x = at('vote'); x.votes({ a: 'out' }); x.ok('a', 'out'); assert.deepEqual(x.g.vote.votes, {});
  x = at('verdict'); x.ok('b', 'out'); x.shown(); assert.equal(x.g.phase, 'turn'); assert.equal(x.g.turn, 'c'); assert.equal(x.g.down.length, 1);
});
test('two left: whoever stays has won, but a verdict already given comes first', () => {
  let x = at('turn', ['a', 'b', 'c']); x.ok('a', 'out'); x.ok('b', 'out'); assert.equal(x.g.phase, 'over'); assert.equal(N.view(x.g).result[0].id, 'c');
  x = at('vote', ['a', 'b', 'c']); x.ok('a', 'out'); x.votes({ b: 'out', c: 'out' }); x.ok('c', 'out'); assert.equal(N.view(x.g).result[0].id, 'c'); x = at('vote', ['a', 'b', 'c']); x.ok('a', 'out'); x.votes({ b: 'safe', c: 'out' }); x.ok('c', 'out'); assert.equal(N.view(x.g).result[0].id, 'b');
  x = game(['a', 'b', 'c']); x.ok('a', 'out'); x.ok('b', 'out'); assert.equal(N.view(x.g).cancelled, true); // nobody said a thing
});
test('someone new mid-game watches until the next one', () => { const x = at('respond'), { g } = x; x.ok('e', 'join'); assert.deepEqual(N.mine(g, 'e').list.length, 1); x.no('e', 'accept'); x.all(); assert.equal(g.phase, 'turn'); x.ok('e', 'out'); x.ok('e', 'join'); x.ok('a', 'end'); x.ok('a', 'again'); assert.equal(g.players.length, 5); });
test('ended by a host: those still in share it if anybody was knocked out, else it isn\'t listed', () => {
  let x = at('respond'); x.ok('a', 'end'); assert.equal(N.view(x.g).cancelled, true); assert.equal(N.view(x.g).data.list.length, 1); assert.equal(N.view(x.g).data.move, null); x = at('turn'); x.ok('d', 'out'); x.ok('a', 'end'); assert.equal(N.view(x.g).cancelled, true);
  x = at('vote'); x.votes({ a: 'out', b: 'out', c: 'out', d: 'out' }); x.ok('a', 'end'); assert.deepEqual(N.view(x.g).result.map(r => [r.id, r.rank]), [['a', 1], ['c', 1], ['d', 1], ['b', 4]]);
});
test('secrets: past bans, their names and the votes are never public', () => {
  for (const ph of Object.keys(phases)) { const x = game(), { g, ok } = x; ok('a', 'say', { name: 'Zebedee', cat: 'quokkas' }); x.all(); ok('b', 'say', { name: 'Second', cat: 'wombats' }); x.all(); // c to move, and a wrong claim, so the real ban never comes up
    if (ph !== 'turn') ok('c', 'say', { name: 'Third', cat: 'thing' }); if (ph === 'another') ok('d', 'another'); if (ph === 'vote' || ph === 'verdict') { ok('d', 'challenge', { claim: 'quokka' }); ok('a', 'vote', { v: 'safe' }); }
    if (ph === 'vote') { const v = JSON.stringify(N.view(g)); assert.ok(!/safe|"votes"|match":0/.test(v)); assert.deepEqual(N.mine(g, 'a'), { vote: 'safe' }); assert.deepEqual(N.mine(g, 'b'), { vote: null }); assert.equal(N.stream(g).match, 0); } if (ph === 'verdict') x.votes({ b: 'out', c: 'safe', d: 'out' });
    assert.equal(g.phase, ph); assert.ok(!/quokkas|Zebedee|Second|wombats/.test(JSON.stringify(N.view(g)))); for (const id of g.order) assert.ok(!/quokka|Zebedee|Second/.test(JSON.stringify(N.mine(g, id)))); assert.equal(x.view().bans, 2);
    for (const l of [N.mine(g, 'nobody'), N.stream(g)]) assert.deepEqual(l.list.map(m => [m.by, m.names[0], m.cat]), [['a', 'Zebedee', 'quokkas'], ['b', 'Second', 'wombats']]); ok('d', 'out'); assert.ok(N.mine(g, 'd').list); assert.equal(N.view(g).data.list, undefined); }
});
test('which ban was meant', () => { const l = ['people who have won an Oscar', 'knights of the realm', 'x']; assert.equal(N.meant('won an oscar', l), 0); assert.equal(N.meant('No more nights of the realm', l), 1); assert.equal(N.meant('footballers', l), null); assert.equal(N.meant('a', l), null); assert.equal(N.meant('oscar', []), null); });
test('a game survives saving and loading in every phase', () => { for (const ph of Object.keys(phases)) { const x = at(ph, undefined, { timer: 90 }); assert.deepEqual(JSON.parse(JSON.stringify(x.g)), x.g); } });
console.log(n + ' passed');
