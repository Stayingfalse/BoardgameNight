// Articulate's rules (play/articulate.js) on their own: no server needed. node test/play-articulate.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const A = createRequire(import.meta.url)('../play/articulate.js'), T0 = 1e12;
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const P = id => ({ id, name: id.toUpperCase() });
// a game with teams dealt in order (a red, b blue, c red…), red to begin
function game(N = 4, opts = {}, started = true) {
  const g = A.create(), ids = 'abcdefghijkl'.slice(0, N).split(''), G = { g, ids,
    ok: (id, move, b = {}, host = true, now = T0) => assert.equal(A.act(g, P(id), { move, ...b }, host, now), null, move),
    no: (id, move, b = {}, host = true, now = T0) => assert.equal(typeof A.act(g, P(id), { move, ...b }, host, now), 'string', move + ' should be refused'),
    of: t => g.players.filter(p => p.team === t && !p.out).map(p => p.id), get d() { return g.describers[0]; }, get opp() { return g.players.find(p => !p.out && p.team !== g.at)?.id; }, get mate() { return g.players.find(p => !p.out && p.team === g.at && !g.describers.includes(p.id)).id; },
    turn(words, now = T0) { this.ok(this.d, 'go', {}, false, now); for (let i = 0; i < words; i++) this.ok(this.d, 'got', { n: g.n }, false, now); },
    time() { assert.equal(A.tick(g, g.endsAt - 1), false); assert.equal(A.tick(g, g.endsAt), true); }, secret() { return g.card && g.card.word; }, clean };
  // the word under way is nowhere public, and only with the right people
  function clean() {
    A.view(g); const w = g.card && g.card.word; if (!w) { for (const id of [...ids, 'zz']) assert.equal(A.mine(g, id), null); assert.equal(A.stream(g), null); return; }
    assert.ok(!JSON.stringify(A.view(g)).includes(JSON.stringify(w)), 'no word in view'); assert.equal(A.stream(g).word, w);
    for (const id of [...ids, 'zz']) { const p = g.players.find(q => q.id === id), m = A.mine(g, id), may = p && !p.out && (g.describers.includes(id) || p.team !== g.at && !['control', 'review'].includes(g.phase) && (g.opts.see || g.phase === 'foul')); assert.equal(!!m, !!may, `${id} ${g.phase}`); if (m) assert.equal(m.word, w); }
  }
  G.ok('a', 'join'); G.ok('a', 'opts', opts); for (const id of ids.slice(1)) G.ok(id, 'join');
  if (started) { do { if (g.phase !== 'setup') { G.ok('a', 'end'); G.ok('a', 'again'); } G.ok('a', 'start'); } while (g.at !== 'red'); assert.equal(g.phase, 'ready'); }
  return G;
}

test('the track: six categories in order, Control every eighth square', () => {
  const t = A.track(48); assert.equal(t.length, 49); assert.equal(t.slice(0, 18), 'snawpron#awprona#w'); assert.equal(t[48], 'f'); for (const i of [8, 16, 24, 32, 40]) assert.equal(t[i], '#'); assert.equal(A.track(24), t.slice(0, 24) + 'f');
  assert.equal(A.WHEEL.reduce((a, x) => a + x[0], 0), 360); for (const l of Object.values(A.WORDS)) { assert.ok(l.length > 100); assert.equal(new Set(l).size, l.length); }
});
test('to start: two in every team, as many teams as chosen', () => {
  const { g, ok, no } = game(3, {}, false); no('a', 'start'); ok('d', 'join'); no('b', 'start', {}, false); ok('a', 'setteam', { id: 'd', team: 'red' }); no('a', 'start'); ok('a', 'shuffle'); ok('a', 'start');
  const x = game(7, { teams: 4 }, false); x.no('a', 'start'); x.ok('h', 'join'); x.ok('a', 'start'); assert.deepEqual(Object.values(x.g.pos), [0, 0, 0, 0]); x.no('m', 'got', { n: 1 });
  const y = game(12, { teams: 3 }); y.no('m', 'join'); assert.equal(y.of('green').length, 4);
});
test('a turn: a square a word, one pass, one count for two taps', () => {
  const G = game(6), { g, ok, no } = G; assert.equal(g.describers.length, 2); assert.equal(g.cat, 'object'); G.clean(); const [d1, d2] = g.describers;
  no(G.mate, 'go'); no(G.opp, 'go'); no(d1, 'got', { n: 0 }); ok(d2, 'go'); no(d1, 'go'); G.clean(); assert.equal(g.card.cat, 'object'); assert.ok(A.WORDS.object.includes(g.card.word));
  const w = g.card.word; ok(d1, 'got', { n: 1 }); ok(d2, 'got', { n: 1 }); assert.deepEqual(g.got, [w]); assert.equal(A.view(g).data.pos.red, 1); ok(d1, 'got', {}); assert.equal(g.got.length, 1); no(G.mate, 'got', { n: 2 }); no(G.opp, 'pass', { n: 2 });
  const p = g.card.word; ok(d2, 'pass', { n: 2 }); assert.ok(!JSON.stringify(A.view(g)).includes(JSON.stringify(p))); no(d2, 'pass', { n: 3 }); no(d1, 'undo', { n: 3 }); ok(d1, 'got', { n: 3 }); assert.equal(A.mine(g, d1).undo, g.got[1]); ok(d1, 'undo', { n: 4 }); assert.equal(g.got.length, 1); no(d1, 'undo', { n: 4 }); G.clean();
  assert.equal(g.until, T0 + 30e3); ok(d1, 'got', { n: 4 }, false, T0 + 31e3); const cut = g.card.word; G.time(); assert.equal(g.pos.red, 2);
  assert.equal(g.phase, 'spin'); G.clean(); ok(d1, 'spin'); G.time(); if (g.phase === 'bonus') G.time(); assert.equal(g.phase, 'recap'); assert.deepEqual(A.view(g).data.last.passed, [p]); assert.equal(g.last.cut, cut);
  no(d1, 'got', { n: 5 }); no(d1, 'next'); ok(G.opp, 'next'); assert.equal(g.at, 'blue');
});
test('describers take turns, one or two at a time', () => {
  const G = game(6), { g } = G, seen = {}; for (let i = 0; i < 6; i++) { for (const id of g.describers) seen[id] = (seen[id] || 0) + 1; assert.equal(g.describers.length, 2); G.turn(0); G.time(); G.time(); }
  assert.deepEqual(Object.values(seen), [2, 2, 2, 2, 2, 2]); assert.equal(game(6, { pair: false }).g.describers.length, 1); assert.equal(game(4).g.describers.length, 1);
});
test('fouls: the clock stops, somebody else has to agree', () => {
  const G = game(8), { g, ok, no } = G; no(G.opp, 'foul'); G.turn(3); no(G.d, 'foul'); no(G.mate, 'foul'); const [x, y] = G.of('blue');
  ok(x, 'foul', {}, false, T0 + 10e3); assert.equal(g.phase, 'foul'); G.clean(); no(G.d, 'got', { n: g.n }); no(x, 'agree'); no(G.d, 'playon'); no(y, 'foul'); no('a', 'rule', {}, false);
  ok(y, 'playon', {}, false, T0 + 15e3); assert.equal(g.phase, 'describing'); assert.equal(g.until, T0 + 35e3); assert.equal(g.got.length, 3); no(x, 'foul');
  ok(y, 'foul', {}, false, T0 + 20e3); G.time(); assert.equal(g.phase, 'describing', 'nobody agreed: play on'); assert.equal(g.foul, null);
  const z = G.of('blue')[2]; ok(z, 'foul'); ok(y, 'agree'); assert.equal(g.phase, 'recap'); assert.equal(g.pos.red, 0); assert.deepEqual(g.last.foul, { by: z, agreed: y }); assert.equal(g.last.got.length, 3); assert.equal(g.next, 'blue');
  const H = game(4); H.turn(1); H.ok(H.opp, 'foul'); H.ok(H.d, 'agree'); assert.equal(H.g.phase, 'recap'); // owning up
  const I = game(4); I.turn(1); I.ok(I.opp, 'foul'); I.ok('a', 'rule', { foul: true }); assert.equal(I.g.pos.red, 0); assert.equal(I.g.phase, 'recap');
});
test('who sees the word: never the guessers; the other teams unless switched off; a Control word only the describers', () => {
  const G = game(8, { see: false }), { g } = G; G.turn(1); assert.equal(A.mine(g, G.opp), null); G.clean(); G.ok(G.opp, 'foul'); G.clean(); assert.ok(A.mine(g, G.opp)); assert.equal(A.mine(g, G.mate), null);
  const H = game(6); H.g.pos.red = 7; H.g.from = 7; H.turn(1); H.clean(); H.time(); assert.equal(H.g.phase, 'control'); H.clean(); H.ok(H.d, 'won', { n: H.g.n, team: 'blue' }); H.clean(); assert.ok(H.g.last.control.word);
});
test('Spin squares: forward, or another team back; no bonus chains', () => {
  let two = 0, none = 0;
  for (let i = 0; i < 60; i++) {
    const G = game(4), { g, ok, no } = G; g.pos.blue = 2; G.turn(2); G.time(); assert.equal(g.phase, 'spin'); no(G.opp, 'spin'); if (i % 2) ok(G.mate, 'spin'); else G.time(); assert.equal(g.phase, 'spinning'); no(G.d, 'spin');
    let a = 0, k = 0; while (a + A.WHEEL[k][0] <= g.spin.angle) a += A.WHEEL[k++][0]; assert.equal(A.WHEEL[k][1], g.spin.steps, 'the arrow points at what was won');
    G.time(); if (!g.spin.steps) { none++; assert.equal(g.phase, 'recap'); continue; } two++; const s = g.spin.steps; no(G.opp, 'bonus', { team: 'blue' }); no(G.d, 'bonus', { team: 'green' }); no(G.d, 'bonus', { team: 'constructor' });
    if (i % 3) { ok(G.d, 'bonus', { team: 'red' }); assert.equal(g.pos.red, 2 + s); } else { ok(G.d, 'bonus', { team: 'blue' }); assert.equal(g.pos.blue, 0); } assert.equal(g.phase, 'recap');
  }
  assert.ok(two && none); const H = game(4); H.turn(2); H.time(); H.ok(H.d, 'spin'); H.g.spin.steps = 2; H.time(); H.no(H.d, 'bonus', { team: 'blue' }); H.time(); assert.equal(H.g.pos.red, 4);
});
test('Control squares: the winner plays next; too close means a new word', () => {
  const G = game(6, { teams: 3 }), { g, ok, no } = G; g.from = g.pos.red = 5; G.turn(3); G.time(); assert.equal(g.phase, 'control'); assert.equal(g.control.why, 'square'); assert.equal(g.endsAt, null); const w = g.card.word, n0 = g.n;
  no(G.mate, 'won', { n: n0, team: 'red' }); no(G.d, 'won', { n: n0, team: 'yellow' }); no(G.d, 'foul'); ok(G.d, 'tie', { n: n0 }); assert.notEqual(g.card.word, w); ok(G.d, 'won', { n: n0, team: 'red' }); assert.equal(g.phase, 'control');
  ok(G.d, 'won', { n: g.n, team: 'green' }); assert.equal(g.next, 'green'); assert.equal(g.win, null); G.time(); assert.equal(g.at, 'green'); g.pos.red = 8; ok('a', 'skip'); assert.equal(g.at, 'red'); assert.equal(g.cat, null, 'on a Control square: any category'); G.turn(1); G.clean();
});
test('the finish: win the Control round there, or try again next turn', () => {
  const G = game(4, { size: 24 }), { g, ok } = G; g.from = g.pos.red = 22; G.turn(2); assert.equal(g.phase, 'control', 'no need to wait for the clock'); assert.equal(g.pos.red, 24); assert.equal(g.control.why, 'finish');
  ok(G.d, 'won', { n: g.n, team: 'blue' }); assert.equal(g.win, null); G.time(); G.turn(1); G.time(); assert.equal(g.phase, 'recap'); G.time(); assert.equal(g.at, 'red'); assert.equal(g.phase, 'control'); G.clean();
  ok(G.d, 'won', { n: g.n, team: 'red' }); assert.equal(g.phase, 'recap'); G.no('a', 'skip'); G.time(); assert.equal(g.phase, 'over'); const v = A.view(g); assert.equal(v.data.winner, 'red'); assert.deepEqual(v.result.filter(r => r.rank === 1).map(r => r.team), ['red', 'red']); G.clean();
  ok('a', 'again'); ok('a', 'start'); assert.deepEqual(g.pos, { red: 0, blue: 0 }); assert.equal(g.win, null); assert.equal(g.last, null);
});
test('a bonus onto the finish waits for the next turn', () => { const G = game(4, { size: 24 }), { g } = G; g.from = g.pos.red = 20; G.turn(2); G.time(); assert.equal(g.phase, 'spin'); G.ok(G.d, 'spin'); g.spin.steps = 3; G.time(); G.time(); assert.equal(g.pos.red, 24); assert.equal(g.phase, 'recap'); assert.equal(g.win, null); });
test('ending early: whoever is ahead, or nothing', () => {
  const G = game(4); G.ok('a', 'end'); assert.equal(A.view(G.g).result, null); assert.equal(A.view(G.g).cancelled, true);
  const H = game(4); H.turn(1); H.time(); H.ok('a', 'end'); assert.equal(A.view(H.g).data.winner, 'red'); H.ok('b', 'out'); assert.equal(A.view(H.g).result.length, 3);
  const I = game(4); I.turn(1); I.time(); I.g.pos.blue = 1; I.ok('a', 'end'); assert.equal(A.view(I.g).data.winner, null); assert.ok(A.view(I.g).result.every(r => r.rank === 1));
});
test('a host can skip in any phase', () => {
  const G = game(4), { g, ok } = G; ok('a', 'skip'); assert.equal(g.at, 'blue'); assert.equal(g.phase, 'ready'); G.turn(3); ok('a', 'skip'); assert.equal(g.pos.blue, 0); assert.equal(g.phase, 'recap'); ok('a', 'skip'); assert.equal(g.at, 'red');
  G.turn(2); G.time(); ok('a', 'skip'); assert.equal(g.phase, 'recap'); assert.equal(g.pos.red, 2); const H = game(4); H.g.from = H.g.pos.red = 7; H.turn(1); H.time(); H.ok('a', 'skip'); assert.equal(H.g.phase, 'recap'); assert.equal(H.g.next, 'blue');
});
test('leaving: every phase carries on', () => {
  let G = game(6), g = G.g; const [d1, d2] = g.describers; G.ok(d1, 'out', {}, false); assert.equal(g.describers.length, 1); assert.equal(g.phase, 'ready'); G.ok(G.d, 'out'); assert.equal(g.phase, 'wait', 'one left in red'); G.clean();
  G.no('a', 'skip'); const spare = G.of('blue')[0]; G.no(spare, 'shift', { id: spare, team: 'red' }, false); G.ok('b', 'shift', { id: spare, team: 'red' }); assert.equal(g.phase, 'ready'); assert.equal(g.at, 'red');
  G.ok(G.d, 'out'); assert.equal(g.phase, 'wait'); G.ok(d1, 'join', {}, false); assert.equal(g.phase, 'ready');
  G = game(6); g = G.g; G.turn(2); G.ok(G.d, 'out'); assert.equal(g.phase, 'describing'); G.clean(); G.ok(G.d, 'out'); assert.equal(g.phase, 'spin'); assert.equal(g.pos.red, 2); // no describers: what they have counts
  G.ok(G.of('red')[0], 'out'); assert.equal(g.phase, 'recap'); G.time(); assert.equal(g.phase, 'wait'); assert.equal(g.pos.red, 2);
  G = game(4); g = G.g; G.turn(1); G.ok(G.mate, 'out'); assert.equal(g.phase, 'recap', 'nobody to guess');
  G = game(6); g = G.g; G.turn(1); let x = G.opp; G.ok(x, 'foul'); G.ok(x, 'out'); assert.equal(g.phase, 'describing'); x = G.opp; G.ok(x, 'foul'); G.ok(G.d, 'out'); G.ok(G.d, 'out'); assert.equal(g.phase, 'recap'); assert.equal(g.foul, null);
  G = game(4); g = G.g; g.from = g.pos.red = 7; G.turn(1); G.time(); const w = g.card.word, old = G.d; G.ok(old, 'out'); assert.equal(g.phase, 'control'); assert.notEqual(g.card.word, w); G.clean(); G.ok(G.d, 'out'); assert.equal(g.phase, 'recap'); G.time(); assert.equal(g.phase, 'wait');
  G = game(4); g = G.g; G.turn(2); G.time(); G.ok(G.d, 'spin'); g.spin.steps = 2; G.ok(G.d, 'out'); G.time(); assert.equal(g.phase, 'bonus'); G.time(); assert.equal(g.pos.red, 4);
  G = game(6, { teams: 3 }); g = G.g; G.ok(G.d, 'out'); assert.equal(g.at, 'blue', 'a team of one is passed over'); G.ok(G.of('blue')[0], 'out'); assert.equal(g.phase, 'wait');
  G = game(4); for (const id of G.ids) G.ok(id, 'out'); assert.equal(G.g.phase, 'wait'); G.ok('a', 'end');
});
test('joining late: into the smaller team, no more turns than the others', () => { const G = game(4), { g, ok } = G; for (let i = 0; i < 4; i++) { G.turn(0); G.time(); G.time(); } ok('e', 'join', {}, false); assert.equal(g.turns.e, 1); const p = g.players.at(-1); assert.ok(p.team); G.turn(1); G.clean(); });
test('pass, then back to the passed word: the pass stays used, and the new word is the one that was passed', () => {
  const G = game(4), { g, ok, no } = G; G.turn(0); const w = g.card.word; no(G.d, 'back', { n: g.n }); ok(G.d, 'pass', { n: g.n }); const w2 = g.card.word; assert.equal(A.mine(g, G.d).back, w); assert.ok(!JSON.stringify([A.view(g), A.mine(g, G.mate), A.mine(g, G.opp)]).includes(JSON.stringify(w)));
  no(G.mate, 'back', { n: g.n }); ok(G.d, 'back', { n: g.n - 1 }); assert.equal(g.card.word, w2, 'a stale tap'); ok(G.d, 'back', { n: g.n }); assert.equal(g.card.word, w); assert.deepEqual(g.passed, [w2]); no(G.d, 'pass', { n: g.n }); no(G.d, 'back', { n: g.n }); ok(G.d, 'got', { n: g.n }); assert.deepEqual(g.got, [w]);
  const H = game(4); H.turn(0); H.ok(H.d, 'pass', { n: H.g.n }); H.ok(H.d, 'got', { n: H.g.n }); H.no(H.d, 'back', { n: H.g.n });
});
test('Feels Bad during a turn: a host sets the score before the piece moves', () => {
  const G = game(4), { g, ok, no } = G; no('b', 'bad'); G.turn(3); ok(G.mate, 'bad', {}, false); no(G.mate, 'bad'); ok(G.opp, 'bad', {}, false); assert.equal(g.phase, 'describing', 'the clock runs on'); assert.equal(g.bad.by, G.mate); G.time(); assert.equal(g.phase, 'review'); assert.equal(g.pos.red, 0); assert.equal(A.view(g).data.pos.red, 3);
  no('b', 'count', { n: 2 }, false); no('b', 'done', {}, false); for (const n of [-1, 1.5, '2', 99]) ok('a', 'count', { n }); assert.equal(g.review.n, 3); ok('a', 'count', { n: 2 }); assert.equal(A.view(g).data.pos.red, 2); ok('a', 'done'); assert.equal(g.pos.red, 2); assert.equal(g.phase, 'spin', 'the square it really landed on'); G.time(); G.time(); if (g.phase === 'bonus') G.time(); assert.equal(g.last.n, 2); assert.equal(g.last.was, 3);
  const H = game(4); H.turn(1); H.ok(H.opp, 'bad'); H.time(); H.time(); assert.equal(H.g.phase, 'recap', 'no host: play goes on'); assert.equal(H.g.pos.red, 1); assert.equal(H.g.last.was, null);
});
test('Feels Bad afterwards: the turn is scored again, up to the next team\'s start', () => {
  const G = game(4), { g, ok, no } = G; G.turn(2); G.time(); ok(G.mate, 'spin'); g.spin.steps = 2; G.no('a', 'bad'); G.time(); G.time(); assert.equal(g.pos.red, 4); assert.equal(g.phase, 'recap'); const left = g.endsAt;
  ok('b', 'bad', {}, false, left - 5000); assert.equal(g.phase, 'review'); ok('a', 'done', {}, true, left); assert.equal(g.phase, 'recap'); assert.equal(g.pos.red, 4, 'nothing changed: spin and all'); assert.equal(g.endsAt, left + 5000);
  no('b', 'bad'); ok('a', 'bad'); ok('a', 'count', { n: 1 }); ok('a', 'done'); assert.equal(g.pos.red, 1); assert.equal(g.phase, 'recap'); assert.equal(g.spin, null); G.time(); assert.equal(g.at, 'blue'); assert.equal(g.no, 2);
  ok('c', 'bad'); ok('a', 'count', { n: 2 }); ok('a', 'done'); assert.equal(g.phase, 'spin'); assert.equal(g.at, 'red'); assert.equal(g.no, 1); ok('a', 'skip'); G.time(); assert.equal(g.at, 'blue'); assert.equal(g.no, 2); assert.equal(g.pos.red, 2); G.turn(0); assert.equal(g.phase, 'describing');
  const F = game(4); F.turn(2); F.ok(F.opp, 'foul'); F.ok('a', 'rule', { foul: true }); assert.equal(F.g.last.n, 0); F.ok(F.d, 'bad'); F.ok('a', 'count', { n: 1 }); F.ok('a', 'done'); assert.equal(F.g.pos.red, 1); assert.equal(F.g.last.foul, null);
  const H = game(4); H.turn(1); H.time(); H.ok('a', 'check'); H.ok('a', 'count', { n: 4 }); H.ok('a', 'skip'); assert.equal(H.g.pos.red, 1, 'skip leaves it alone'); H.no('b', 'check', {}, false); H.ok('b', 'bad'); H.ok(H.d, 'out'); H.ok('a', 'done'); assert.equal(H.g.phase, 'recap');
});
test('Feels Bad: who won a Control round, the winning one too', () => {
  const G = game(4), { g, ok } = G; g.from = g.pos.red = 7; G.turn(1); G.time(); ok(G.d, 'won', { n: g.n, team: 'red' }); assert.equal(g.next, 'red'); const w = g.last.control.word; ok('b', 'bad'); ok('a', 'count', { team: 'green' }); assert.equal(g.review.team, 'red'); ok('a', 'count', { team: 'blue' }); ok('a', 'done'); assert.equal(g.next, 'blue'); assert.equal(g.pos.red, 8); assert.equal(g.last.control.word, w); G.time(); assert.equal(g.at, 'blue');
  const H = game(4, { size: 24 }); H.g.from = H.g.pos.red = 22; H.turn(2); H.ok(H.d, 'won', { n: H.g.n, team: 'red' }); assert.equal(H.g.win, 'red'); H.ok('b', 'bad'); H.ok('a', 'count', { team: 'blue' }); H.ok('a', 'done'); assert.equal(H.g.win, null); assert.equal(H.g.next, 'blue'); assert.equal(H.g.pos.red, 24);
  H.time(); H.turn(0); H.time(); H.time(); assert.equal(H.g.phase, 'control'); H.ok(H.d, 'won', { n: H.g.n, team: 'blue' }); H.ok('c', 'bad'); assert.ok(A.view(H.g).data.review.stuck); H.ok('a', 'count', { team: 'red' }); H.ok('a', 'done'); assert.equal(H.g.win, 'red'); H.time(); assert.equal(H.g.phase, 'over');
  const I = game(4); I.g.from = I.g.pos.red = 7; I.turn(1); I.time(); const c = I.g.card.word; I.ok('b', 'bad'); I.ok('a', 'done'); assert.equal(I.g.phase, 'control'); assert.equal(I.g.card.word, c); assert.equal(I.g.endsAt, null); I.ok('b', 'check'); I.ok('a', 'count', { n: 0 }); I.ok('a', 'done'); assert.equal(I.g.pos.red, 7); assert.equal(I.g.phase, 'recap');
});
test('buzzers: first one in gets one guess, then the describer says', () => {
  const G = game(6, { buzz: true, pair: false }), { g, ok, no } = G; no('b', 'buzz'); g.from = g.pos.red = 7; G.turn(1); G.time(); const [x, y] = G.of('blue'); no(G.d, 'buzz'); no(G.d, 'won', { n: g.n, team: 'blue' }); no(G.d, 'wrong'); ok(x, 'buzz', {}, false); no(G.mate, 'buzz'); ok(x, 'buzz'); assert.deepEqual(A.view(g).data.buzz, { by: x, team: 'blue' }); G.clean();
  no(G.mate, 'wrong', { by: x }); no(G.d, 'won', { n: g.n, team: 'red' }); ok(G.d, 'wrong', { by: y }); assert.ok(g.buzz); ok(G.d, 'wrong', { by: x }); no(y, 'buzz'); ok(G.mate, 'buzz'); assert.equal(g.endsAt, null); ok(G.d, 'wrong', { by: G.mate }); G.time(); assert.equal(g.hold, null); assert.equal(g.phase, 'control'); ok(G.mate, 'buzz');
  ok(G.mate, 'out'); assert.equal(g.buzz, null, 'left: open again'); ok(y, 'buzz'); ok(G.d, 'tie', { n: g.n }); assert.equal(g.buzz, null); ok(y, 'buzz'); ok(G.d, 'won', { n: g.n, team: 'blue' }); assert.equal(g.next, 'blue'); const H = game(4); H.g.from = H.g.pos.red = 7; H.turn(1); H.time(); H.no(H.opp, 'buzz');
});
test('the Global deck: without the very British words, with others', () => {
  const { BOTH, OUT, IN } = createRequire(import.meta.url)('../play/articulate-global.js'); for (const k of Object.keys(A.WORDS)) { for (const w of OUT[k]) assert.ok(A.WORDS[k].includes(w), 'not in the list: ' + w); for (const w of BOTH[k]) { const n = w.split(' / '); assert.ok(n.length > 1 && A.WORDS[k].includes(n[0]) && !OUT[k].includes(n[0]), w); assert.ok(A.GLOBAL[k].includes(w)); for (const x of n) assert.ok(!A.GLOBAL[k].includes(x), 'also on its own: ' + x); } for (const w of IN[k]) assert.ok(!A.WORDS[k].includes(w), 'twice: ' + w); assert.equal(new Set(OUT[k]).size, OUT[k].length, k); assert.equal(new Set(A.GLOBAL[k]).size, A.GLOBAL[k].length, k); assert.ok(A.GLOBAL[k].length >= 120, k + A.GLOBAL[k].length); }
  assert.ok(!A.GLOBAL.random.includes('Punch and Judy')); assert.ok(A.GLOBAL.object.includes('Nappy / Diaper')); const all = deck => { const G = game(4, { deck, size: 48 }), s = new Set(); for (let i = 0; i < 12; i++) { G.turn(0); for (let k = 0; k < 40; k++) { s.add(G.g.card.word); G.g.got = []; G.g.from = 0; G.ok(G.d, 'got', { n: G.g.n }); } G.ok('a', 'skip'); G.ok('a', 'skip'); } return s; };
  const gl = all('global'), base = all('base'); assert.ok(OUT.object.every(w => !gl.has(w))); assert.ok(IN.object.some(w => gl.has(w))); assert.ok(IN.object.every(w => !base.has(w)));
});
test('whole random games, saved and loaded, people coming and going', () => {
  for (let k = 0; k < 150; k++) {
    const G = game(4 + k % 9, { teams: 2 + k % Math.min(3, Math.floor((4 + k % 9) / 2) - 1), size: 24, see: k % 2 === 0, buzz: k % 3 === 0, deck: k % 5 ? 'base' : 'global' }); let { g } = G, now = T0, i = 0; const R = l => l[Math.floor(Math.random() * l.length)];
    while (g.phase !== 'over' && i++ < 4000) {
      if (i % 50 === 0) assert.deepEqual(JSON.parse(JSON.stringify(g)), g);
      const t = g.at, d = g.describers[0], act = (id, move, b) => A.act(g, P(id), { move, ...b }, true, now), r = Math.random(); G.clean();
      if (r < .01) act(R(G.ids), 'out'); else if (r < .04) act(R(G.ids), 'join'); else if (r < .06) act(R(G.ids), 'bad'); else if (g.phase === 'review') { act('a', 'count', { n: Math.max(0, g.review.was + R([-1, 0, 0, 1])), team: R(['red', 'blue']) }); act('a', 'done'); }
      else if (g.phase === 'ready') act(d, 'go'); else if (g.phase === 'describing') { if (r < .1 && G.opp) act(G.opp, 'foul'); else if (r < .7) act(d, 'got', { n: g.n }); else if (r < .8) { act(d, 'pass', { n: g.n }); if (r < .75) act(d, 'back', { n: g.n }); } else A.tick(g, now = g.endsAt); }
      else if (g.phase === 'control' && g.opts.buzz) { act(R(G.ids), 'buzz'); if (g.buzz) act(d, r < .4 ? 'wrong' : 'won', { n: g.n, by: g.buzz.by, team: g.buzz.team }); }
      else if (g.phase === 'control') act(d, 'won', { n: g.n, team: R([t, t, G.opp && g.players.find(p => p.id === G.opp).team]) }); else if (g.phase === 'bonus') act(R(G.of(t)), 'bonus', { team: R(Object.keys(g.pos)) }); else if (g.phase === 'wait') act(R(G.ids), 'join'); else A.tick(g, now = g.endsAt);
      for (const p of Object.values(g.pos)) assert.ok(p >= 0 && p <= 24); if (g.phase !== 'wait' && g.phase !== 'over' && !['recap', 'review'].includes(g.phase)) assert.ok(G.of(g.at).length, g.phase); if (['ready', 'describing', 'control'].includes(g.phase)) assert.ok(g.describers.length);
    }
    assert.equal(g.phase, 'over'); assert.ok(A.view(g).data.winner); assert.equal(g.pos[g.win], 24);
  }
});
console.log(n + ' tests passed');
