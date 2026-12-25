// What every game played in the room must get right, whatever its rules (play/*.js; docs/GAMES.md). No server. node test/play-all.mjs
// Starts each one with random settings and player counts, then has people leave and come back while the clock runs: it may never throw,
// stop its own clock from moving on, or hold something JSON can't save.
import assert from 'node:assert/strict'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url), ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), kinds = fs.readdirSync(path.join(ROOT, 'play')).filter(f => /^[a-z0-9]+\.js$/.test(f)).map(f => f.slice(0, -3)), P = i => ({ id: 'p' + i, name: 'Player ' + i });
const listed = require('../games.js').list.filter(g => g.native).map(g => g.kind); assert.deepEqual([...listed].sort(), [...kinds].sort(), 'games.js loads them all');
let n = 0; const rnd = k => Math.floor(Math.random() * k);
for (const k of kinds) {
  const M = require('../play/' + k + '.js');
  for (const f of [`assets/game-${k}.js`, `assets/${k}.svg`, `test/play-${k}.mjs`]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  execFileSync('node', ['--check', path.join(ROOT, 'assets', `game-${k}.js`)]); assert.ok(M.name && /^Played here · /.test(M.hint), k + ' hint');
  const same = g => { const s = JSON.stringify(g); assert.deepEqual(JSON.parse(s), JSON.parse(JSON.stringify(JSON.parse(s)))); return JSON.parse(s); };
  const air = (M.view(M.create(null, null)).data.options || []).find(o => o.key === 'air'); assert.ok(air && air.stream && air.values.some(([v]) => v === 'none'), k + ': a setting for what viewers see'); const told = {};
  for (let round = 0; round < 60; round++) {
    let g = M.create(null, null), now = 1e12, host = P(0); M.act(g, host, { move: 'join' }, true, now);
    for (const o of M.view(g).data.options || []) M.act(g, host, { move: 'opts', [o.key]: o.values[rnd(o.values.length)][0] }, true, now);
    const v = M.view(g).data, N = v.min + rnd(v.max - v.min + 1); for (let i = 1; i < N; i++) assert.equal(M.act(g, P(i), { move: 'join' }, false, now), null, k);
    if (M.view(g).data.teams) M.act(g, host, { move: 'shuffle' }, true, now);
    if (M.view(g).data.short) continue; assert.equal(M.act(g, host, { move: 'start' }, true, now), null, k + ' start');
    for (let step = 0; step < 40 && g.phase !== 'over'; step++) {
      g = same(g); const w = M.view(g); same(w); for (let i = 0; i < N; i++) M.mine(g, 'p' + i); M.mine(g, 'nobody'); if (M.stream(g)) told[g.opts.air] = 1;
      const r = rnd(10), i = rnd(N); now += 1000;
      if (r < 2) M.act(g, P(i), { move: 'out' }, false, now); else if (r < 4) M.act(g, P(i), { move: 'join' }, false, now);
      else { const t = M.due(g); if (t) { now = Math.max(now, t); assert.ok(M.tick(g, now)); const u = M.due(g); assert.ok(!u || u > now - 1, k + ' deadline moves on from ' + g.phase); } }
      for (const bad of [{}, { move: 'x' }, { move: '__proto__' }, { move: 'opts' }]) M.act(g, P(1), bad, false, now);
    }
    M.act(g, host, { move: 'end' }, true, now); assert.equal(M.view(g).status, 'finished'); same(M.view(g)); const e = M.act(g, host, { move: 'again' }, true, now); assert.equal(e, null, k + ' again'); assert.equal(g.phase, 'setup'); n++;
  }
  assert.ok(!told.none, k + ': none means viewers are told nothing');
  console.log('ok ' + k);
}
console.log(`all passed (${kinds.length} games, ${n} run through)`);
