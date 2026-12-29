// Two Rooms and a Boom's rules (play/tworooms.js) on their own: no server needed. node test/play-tworooms.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), W = require('../play/tworooms.js');
let n = 0; const test = (name, f) => { f(); n++; console.log('ok', name); };
const ALL = 'abcdefghijkl'.split('').map(x => 'p' + x), P = id => ({ id, name: id.toUpperCase() }), T0 = 1e12, eq = assert.equal;
function game(k = 6, opts = {}) {
  const g = W.create(), ids = ALL.slice(0, k), ok = (id, move, a, host = true, now = T0) => eq(W.act(g, P(id), { move, ...a }, host, now), null, move + JSON.stringify(a || '')), no = (id, move, a, host = true) => eq(typeof W.act(g, P(id), { move, ...a }, host, T0), 'string', move);
  ids.forEach(id => ok(id, 'join')); ok('pa', 'opts', opts); ok('pa', 'start');
  const x = { g, ids, ok, no, room: r => W.inRoom(g, r), next: () => ok(g.players.find(p => !p.out).id, 'next', { from: g.phase + g.round }), tick: () => eq(W.tick(g, g.endsAt), true), role: r => W.holder(g, r),
    // a fixed deal: the first ids blue (pa the President), then red, then the Gambler; rooms take turns, a first
    fix() { const h = Math.floor(k / 2); ids.forEach((id, i) => { g.card[id] = i < h ? { team: 'blue', role: i ? null : 'president' } : i < 2 * h ? { team: 'red', role: i === h ? 'bomber' : null } : { team: 'grey', role: 'gambler' }; g.where[id] = i % 2 ? 'b' : 'a'; }); return x; },
    to(phase, round) { for (let i = 0; i < 30 && !(g.phase === phase && (!round || g.round === round)); i++) x.tick(); eq(g.phase, phase); return x; } };
  return x;
}
const inv = g => { // what must always hold
  if (g.phase === 'over' || g.phase === 'setup') return; const l = W.dealt(g);
  for (const role of ['president', 'bomber']) eq(l.filter(p => g.card[p.id].role === role).length, g.phase === 'reveal' ? l.filter(p => g.card[p.id].role === role).length : 1, role);
  if (g.phase === 'pick') for (const r of ['a', 'b']) { const m = W.inRoom(g, r); assert.ok(m.length ? m.includes(g.leader[r]) : !g.leader[r]); assert.ok(g.picks[r].every(id => m.includes(id) && id !== g.leader[r])); }
};

test('deal: every player count, teams level, a Gambler when odd, rooms as even as possible', () => {
  for (let k = 6; k <= 12; k++) for (let i = 0; i < 20; i++) {
    const { g } = game(k), c = Object.values(g.card), t = x => c.filter(y => y.team === x).length;
    eq(t('blue'), Math.floor(k / 2)); eq(t('red'), Math.floor(k / 2)); eq(t('grey'), k % 2); for (const r of ['president', 'bomber']) eq(c.filter(y => y.role === r).length, 1); eq(c.filter(y => y.role === 'gambler').length, k % 2);
    assert.ok(Math.abs(W.inRoom(g, 'a').length - W.inRoom(g, 'b').length) <= 1); eq(c.find(y => y.role === 'president').team, 'blue'); eq(c.find(y => y.role === 'bomber').team, 'red');
  }
  const y = W.create(); for (const id of ALL.slice(0, 5)) W.act(y, P(id), { move: 'join' }, true, T0); eq(typeof W.act(y, P('pa'), { move: 'start' }, true, T0), 'string');
});
test('the doors close when everyone has looked, or when time is up', () => {
  const { g, ok, ids } = game(); no0(g); for (const id of ids) ok(id, 'ready'); eq(g.phase, 'talk'); eq(g.round, 1); eq(g.endsAt, T0 + 180e3); const x = game(6, { length: 'short' }); x.tick(); eq(x.g.phase, 'talk'); eq(x.g.endsAt - T0, 30e3 + 120e3);
  function no0(g) { eq(typeof W.act(g, P('pa'), { move: 'offer', id: 'pc', kind: 'card' }, true, T0), 'string'); eq(typeof W.act(g, P('pb'), { move: 'next', from: 'deal0' }, false, T0), 'string'); }
});
test('leaders: the first one pointed at, then more than half the room', () => {
  const { g, ok, no } = game(8).fix().to('talk'); // a: pa pc pe pg, b: pb pd pf ph
  no('pa', 'lead', { id: 'pa' }); no('pa', 'lead', { id: 'pb' }); no('pa', 'lead', { id: 'zz' }); no('pa', 'lead', { id: '__proto__' }); no('pa', 'lead'); ok('pa', 'lead', { id: 'pc' }); eq(g.leader.a, 'pc'); eq(g.leader.b, null);
  ok('pa', 'lead', { id: 'pe' }); ok('pe', 'lead', { id: 'pe' }); eq(g.leader.a, 'pc'); ok('pa', 'lead', { id: 'pe' }); eq(g.votes.pa, undefined); ok('pa', 'lead', { id: 'pe' }); ok('pg', 'lead', { id: 'pe' }); eq(g.leader.a, 'pe'); assert.deepEqual(g.votes, {});
  ok('pa', 'lead', { id: 'pc' }); ok('pa', 'lead', { id: 'pe' }); eq(g.votes.pa, undefined); // tapping the leader takes the vote back
  ok('pa', 'lead', { id: 'pg' }); ok('pc', 'lead', { id: 'pg' }); ok('pe', 'out'); eq(g.leader.a, null); ok('pa', 'lead', { id: 'pg' }); eq(g.leader.a, 'pg');
});
test('someone leaving can tip a vote', () => { const { g, ok } = game(8).fix().to('talk'); ok('pa', 'lead', { id: 'pc' }); ok('pa', 'lead', { id: 'pe' }); ok('pe', 'lead', { id: 'pe' }); eq(g.leader.a, 'pc'); ok('pg', 'out'); eq(g.leader.a, 'pe'); });
test('showing cards: both agree, both see, kept for the game, nobody else knows', () => {
  const { g, ok, no } = game(8).fix().to('talk'); no('pa', 'offer', { id: 'pb', kind: 'card' }); no('pa', 'offer', { id: 'pa', kind: 'card' }); no('pa', 'offer', { id: 'pc', kind: 'x' }); ok('pa', 'offer', { id: 'pe', kind: 'colour' });
  assert.deepEqual(W.mine(g, 'pe').asks, [{ id: 'pa', kind: 'colour' }]); assert.deepEqual(W.mine(g, 'pc').asks, []); no('pc', 'accept', { id: 'pa', kind: 'colour' }); no('pe', 'accept', { id: 'pa', kind: 'card' }); no('pe', 'accept', { id: '__proto__' }); eq(W.mine(g, 'pe').notes.length, 0);
  ok('pe', 'accept', { id: 'pa', kind: 'colour' }); assert.deepEqual(W.mine(g, 'pe').notes, [{ id: 'pa', kind: 'colour', team: 'blue', role: null, round: 1 }]); eq(W.mine(g, 'pa').notes[0].team, 'red'); assert.ok(!/president|bomber/.test(JSON.stringify([W.mine(g, 'pe').notes, W.mine(g, 'pa').notes])));
  ok('pa', 'offer', { id: 'pe', kind: 'card' }); ok('pe', 'offer', { id: 'pa', kind: 'card' }); assert.deepEqual(W.mine(g, 'pa').notes, [{ id: 'pe', kind: 'card', team: 'red', role: 'bomber', round: 1 }]); // both asked for the same: done
  ok('pa', 'offer', { id: 'pe', kind: 'colour' }); ok('pe', 'accept', { id: 'pa', kind: 'colour' }); eq(W.mine(g, 'pa').notes[0].kind, 'card'); eq(W.mine(g, 'pc').notes.length, 0); eq(g.shown.kind, 'colour');
  ok('pc', 'offer', { id: 'pg', kind: 'card' }); ok('pg', 'decline', { id: 'pc' }); eq(W.mine(g, 'pc').no, 'pg'); no('pg', 'accept', { id: 'pc', kind: 'card' }); ok('pc', 'cancel'); eq(W.mine(g, 'pc').no, null);
  ok('pc', 'offer', { id: 'pg', kind: 'card' }); ok('pg', 'out'); eq(W.mine(g, 'pc').offer, null); ok('pc', 'offer', { id: 'pa', kind: 'card' }); W.tick(g, g.endsAt); eq(g.phase, 'pick'); no('pa', 'accept', { id: 'pc', kind: 'card' }); eq(W.mine(g, 'pa').notes.length, 1);
});
test('hostages: published numbers, only the leaders, never themselves', () => {
  for (let k = 6; k <= 12; k++) { const x = game(k); for (let r = 1; r <= 3; r++) { x.to('pick', r); const q = k > 10 && r === 1 ? 2 : 1; eq(W.quota(x.g, 'a'), q); eq(W.quota(x.g, 'b'), q); x.to('swap', r); eq(x.g.moved.a.length, q); eq(x.g.moved.b.length, q); x.tick(); } }
  const { g, ok, no } = game(8).fix().to('talk'); ok('pa', 'lead', { id: 'pc' }); ok('pb', 'lead', { id: 'pd' }); W.tick(g, g.endsAt); assert.deepEqual(W.view(g).active.sort(), ['pc', 'pd']);
  no('pa', 'pick', { id: 'pe' }); no('pc', 'pick', { id: 'pc' }); no('pc', 'pick', { id: 'pb' }); no('pc', 'send'); ok('pc', 'pick', { id: 'pe' }); ok('pc', 'pick', { id: 'pa' }); assert.deepEqual(g.picks.a, ['pa']); no('pc', 'lead', { id: 'pa' });
  ok('pc', 'send'); no('pc', 'pick', { id: 'pe' }); eq(g.phase, 'pick'); assert.ok(!/picks/.test(JSON.stringify(W.view(g)))); eq(W.mine(g, 'pd').picks.length, 0); eq(W.mine(g, 'pa').picks, undefined); ok('pd', 'pick', { id: 'pb' }); ok('pd', 'send');
  eq(g.phase, 'swap'); eq(g.where.pa, 'b'); eq(g.where.pb, 'a'); eq(g.leader.a, 'pc'); assert.deepEqual(W.view(g).data.moved, { a: ['pa'], b: ['pb'] }); W.tick(g, g.endsAt); eq(g.round, 2);
});
test('time runs out: a leader by chance, hostages by chance, a chosen one still goes', () => {
  const x = game(8).fix().to('pick'), { g, ok } = x; assert.deepEqual(g.chance, ['a', 'b']); const l = g.leader.a, who = x.room('a').find(id => id !== l); ok(l, 'pick', { id: who }); x.tick(); eq(g.phase, 'swap'); eq(g.where[who], 'b'); assert.ok(!g.moved.b.includes(g.leader.b));
});
test('the end: same room is boom; the Gambler', () => {
  for (const same of [true, false]) for (const bet of ['red', 'blue', null]) {
    const x = game(7).fix().to('bet'), { g, ok, no } = x; g.where.pa = 'a'; g.where.pd = same ? 'a' : 'b'; no('pa', 'bet', { team: 'red' }); no('pg', 'bet', { team: 'grey' }); if (bet) ok('pg', 'bet', { team: bet }); else x.tick();
    eq(g.phase, 'reveal'); eq(W.view(g).data.end.boom, same); x.tick(); eq(g.phase, 'over'); const v = W.view(g), win = same ? 'red' : 'blue'; eq(v.data.winner, win); eq(v.cancelled, false);
    assert.deepEqual(v.result.filter(r => r.rank === 1).map(r => r.id), [...(same ? ['pd', 'pe', 'pf'] : ['pa', 'pb', 'pc']), ...(bet === win ? ['pg'] : [])]); eq(v.result.length, 7);
  }
  const y = game(6).to('reveal'); eq(y.g.round, 3); // nobody to bet
});
test('secrets: never in the public part, nor in anybody else\'s', () => {
  const x = game(7).fix(), { g, ok } = x, S = /president|bomber|gambler|"(red|blue|grey)"|"card|"team":"|notes|offers|asks|picks|shown|"bet"|news/;
  for (let i = 0; i < 30 && g.phase !== 'reveal'; i++) {
    if (g.phase === 'talk') { const [p, q] = x.room('a'); ok(p, 'offer', { id: q, kind: 'card' }); assert.ok(!S.test(JSON.stringify(W.view(g))), g.phase); ok(q, 'accept', { id: p, kind: 'card' }); }
    assert.ok(!S.test(JSON.stringify({ ...W.view(g), data: { ...W.view(g).data, phase: '' } })), g.phase + JSON.stringify(W.view(g)));
    for (const id of x.ids) { const m = W.mine(g, id), know = new Set(g.notes[id]?.map(z => z.id)); eq(m.role, g.card[id].role); eq(m.notes.length, know.size); assert.ok(!/bomber/.test(JSON.stringify(m)) || id === 'pd' || know.has('pd')); assert.ok(!/president/.test(JSON.stringify(m)) || id === 'pa' || know.has('pa')); assert.ok(!/gambler/.test(JSON.stringify(m)) || id === 'pg' || know.has('pg')); }
    eq(W.mine(g, 'zz'), null); eq(W.stream(g).pres, 'pa'); eq(W.stream(g).bomb, 'pd'); if (g.phase === 'bet') { assert.deepEqual(W.view(g).active, []); g.bet = 'red'; assert.ok(!S.test(JSON.stringify(W.view(g).data).replace('"phase":"bet"', ''))); } x.tick();
  }
  eq(g.phase, 'reveal');
});
test('the President or the Bomber leaves: a team mate takes over, quietly, in the same room if there is one', () => {
  for (const role of ['president', 'bomber']) for (const phase of ['deal', 'talk', 'pick', 'swap', 'bet']) for (let i = 0; i < 10; i++) {
    const x = game(9).to(phase), { g, ok } = x, was = x.role(role), team = g.card[was].team, near = x.room(g.where[was]).filter(id => id !== was && g.card[id].team === team); ok(was, 'out'); const now = x.role(role);
    assert.ok(now && now !== was); eq(g.card[now].team, team); if (near.length) assert.ok(near.includes(now)); eq(W.mine(g, now).news, role); eq(W.mine(g, was), null); assert.ok(!/news|president|bomber/.test(JSON.stringify(W.view(g)))); ok(now, 'ok'); eq(W.mine(g, now).news, null);
    ok(was, 'join'); if (g.phase !== 'reveal') { eq(W.mine(g, was).role, null); eq(W.mine(g, was).team, team); eq(W.mine(g, was).news, 'plain'); } inv(g);
  }
});
test('no team mate left: the game ends without a result', () => { const { g, ok } = game(6).fix().to('talk'); ok('pa', 'out'); ok('pb', 'out'); eq(g.phase, 'talk'); eq(g.card.pc.role, 'president'); ok('pc', 'out'); eq(g.phase, 'over'); eq(W.view(g).cancelled, true); eq(W.view(g).data.why, 'president'); });
test('the Gambler leaves while betting: straight to the reveal; leaving during the reveal changes nothing', () => { const { g, ok } = game(7).fix().to('bet'); ok('pg', 'out'); eq(g.phase, 'reveal'); const e = JSON.stringify(g.end); ok('pa', 'out'); eq(JSON.stringify(g.end), e); W.tick(g, g.endsAt); eq(W.view(g).cancelled, false); });
test('a leader or a hostage leaves while choosing', () => {
  const x = game(8).fix().to('talk'), { g, ok } = x; ok('pa', 'lead', { id: 'pc' }); ok('pb', 'lead', { id: 'pd' }); x.tick(); ok('pc', 'pick', { id: 'pe' }); ok('pc', 'send'); ok('pe', 'out'); eq(g.sent.a, false); eq(g.phase, 'pick'); inv(g);
  ok('pc', 'out'); assert.ok(['pa', 'pg'].includes(g.leader.a)); ok(g.leader.a, 'pick', { id: x.room('a').find(id => id !== g.leader.a) }); ok(g.leader.a, 'send'); ok('pd', 'pick', { id: 'pb' }); ok('pd', 'send'); eq(g.phase, 'swap');
});
test('a room worn thin still fills up again; an empty one too', () => {
  const x = game(8).fix().to('talk'), { g, ok } = x; for (const id of ['pc', 'pe', 'pg']) ok(id, 'out'); x.tick(); eq(W.quota(g, 'a'), 0); eq(g.sent.a, true); assert.deepEqual(W.view(g).active, [g.leader.b]); x.tick(); eq(g.phase, 'swap'); eq(x.room('a').length, 2); eq(g.moved.a.length, 0);
  const y = game(8).fix().to('talk'); for (const id of ['pa', 'pc', 'pe', 'pg']) if (y.g.phase === 'talk') y.ok(id, 'out'); inv(y.g); eq(y.room('a').length, 0); y.tick(); eq(y.g.phase, 'pick'); eq(y.g.leader.a, null); y.tick(); eq(y.room('a').length, 1); y.to('over'); eq(W.view(y.g).cancelled, false);
});
test('back in an emptied room while the leaders choose: it gets a leader', () => { const x = game(8).fix().to('talk'), { g, ok } = x; for (const id of ['pa', 'pc', 'pe', 'pg']) ok(id, 'out'); x.tick(); eq(g.leader.a, null); ok('pa', 'join'); eq(g.leader.a, 'pa'); eq(g.phase, 'pick'); inv(g); });
test('joining late: dealt in during round one, afterwards from the next game; back = same card and room', () => {
  const x = game(8).fix().to('talk'), { g, ok, no } = x; const old = { ...g.card.pb }, r = g.where.pb; ok('pb', 'out'); ok('pb', 'join'); assert.deepEqual(g.card.pb, old); eq(g.where.pb, r); ok('zz', 'join'); eq(g.card.zz.role, null); assert.ok(['red', 'blue'].includes(g.card.zz.team)); x.to('talk', 2);
  ok('yy', 'join'); eq(W.mine(g, 'yy'), null); no('yy', 'lead', { id: 'pa' }); no('yy', 'offer', { id: 'pa', kind: 'card' }); x.to('over'); eq(W.view(g).result.some(q => q.id === 'yy'), false); ok('pa', 'again'); eq(g.players.length, 10); ok('pa', 'start'); assert.ok(W.mine(g, 'yy'));
});
test('host tools: which room the stream hears, moving on once', () => { const { g, ok, no } = game(); no('pb', 'listen', { room: 'a' }, false); no('pa', 'listen', { room: 'c' }); ok('pa', 'listen', { room: 'b' }); eq(W.view(g).data.listen, 'b'); ok('pa', 'next', { from: 'deal0' }); no('pa', 'next', { from: 'deal0' }); eq(g.phase, 'talk'); ok('pa', 'end'); eq(W.view(g).cancelled, true); });
test('chaos: anyone doing anything, coming and going, saved and loaded, never gets stuck', () => {
  const pick = l => l[Math.floor(Math.random() * l.length)];
  for (let i = 0; i < 400; i++) {
    const x = game(6 + i % 7); let g = x.g, now = T0, steps = 0;
    while (g.phase !== 'over' && steps++ < 400) {
      const id = pick(ALL), q = pick(ALL), r = Math.random();
      if (r < .05) W.act(g, P(id), { move: 'out' }, false, now); else if (r < .1) W.act(g, P(id), { move: 'join' }, false, now); else if (r < .2) { assert.ok(g.endsAt > 0); now = g.endsAt; W.tick(g, now); }
      else W.act(g, P(id), pick([{ move: 'lead', id: q }, { move: 'offer', id: q, kind: pick(['card', 'colour']) }, { move: 'accept', id: q, kind: pick(['card', 'colour']) }, { move: 'pick', id: q }, { move: 'send' }, { move: 'bet', team: 'red' }, { move: 'ready' }, { move: 'decline', id: q }]), false, now);
      inv(g); const s = JSON.stringify(g); assert.deepEqual(JSON.parse(s), g); g = JSON.parse(s); W.view(g); W.stream(g); ALL.forEach(z => W.mine(g, z));
    }
    eq(g.phase, 'over'); W.view(g);
  }
});
test('the stream takes turns between the rooms, or stays where a host puts it', () => {
  const x = game(), { g, ok } = x, L = () => W.view(g).data.listen; eq(g.listen, 'auto'); x.to('talk', 1); const end = g.endsAt, on = { a: 0, b: 0 }; let t = end - 180e3, hops = 0;
  for (;;) { const d = W.due(g); on[L()] += d - t; t = d; eq(W.view(g).data.endsAt, end); if (d === end) break; const was = L(); eq(W.tick(g, d), true); eq(L(), was === 'a' ? 'b' : 'a'); eq(g.phase, 'talk'); hops++; } eq(hops, 5); eq(on.a, 90e3); eq(on.b, 90e3); // six turns of 30 s
  const last = L(); x.tick(); eq(g.phase, 'pick'); assert.notEqual(L(), last); x.to('talk', 2);
  ok('pa', 'listen', { room: 'a' }); eq(L(), 'a'); eq(W.view(g).data.auto, false); eq(W.due(g), g.endsAt); x.tick(); eq(L(), 'a'); x.to('talk', 3); eq(L(), 'a'); ok('pa', 'listen', { room: 'both' }); eq(L(), 'both');
  ok('pa', 'listen', { room: 'auto' }, true, g.endsAt - 40e3); eq(L(), 'a'); eq(W.due(g), g.endsAt - 20e3); W.tick(g, W.due(g)); eq(L(), 'b'); eq(W.due(g), g.endsAt);
  const y = game(); y.fix(); y.to('talk', 1); y.g.ear = 'a'; for (const id of y.room('b').slice(1)) y.g.where[id] = 'a'; W.tick(y.g, W.due(y.g)); eq(y.g.ear, 'a'); // nobody talks in a room of one
  const z = game(); z.to('talk', 1); z.g.listen = 'both'; for (const k of ['ear', 'hop', 'step']) delete z.g[k]; z.to('talk', 2); eq(W.view(z.g).data.listen, 'both'); z.ok('pa', 'listen', { room: 'auto' }, true, z.g.endsAt - 60e3); eq(W.view(z.g).data.listen, 'a'); // a game from before this existed
});
console.log(n + ' passed');
