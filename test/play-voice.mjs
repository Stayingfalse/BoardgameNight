// The narrator of Cheese Thief's night (K.hear, say in assets/game-cheesethief.js), on real pages: what is said, when, who hears it, and what happens without it. (One Night Werewolf's lines: test/play-night.mjs.)
import assert from 'node:assert'; import fs from 'node:fs'; import { server, room, shots, sleep } from './play-lib.mjs';
const sv = await server(); let n = 0; const ok = m => { n++; console.log('ok', m); };
const files = ['dusk-dark', 'dusk-eyes', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'sleep', 'thief', 'thief-sleep', 'morning'].map(x => 'ct-' + x).concat(['werewolf', 'minion', 'mason', 'seer', 'robber', 'troublemaker', 'drunk', 'insomniac', 'morning'].map(x => 'on-' + x)).sort();
assert.deepEqual(fs.readdirSync(new URL('../assets/voice', import.meta.url)).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4)).sort(), files);
for (const f of files) { const r = await fetch(sv.base + '/assets/voice/' + f + '.mp3'); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'audio/mpeg'); } ok('every line is there');
const said = p => p.evaluate(() => (GAME_KIT.said || []).map(x => ({ ...x }))), names = l => l.map(x => x.n.slice(3)), sounds = p => p.evaluate(() => (GAME_KIT.sounded || []).slice());
const until = async (f, ms, what) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) { const v = await f(); if (v) return v; } throw new Error('waited for ' + what); };
async function night(kind, block) {
  const r = await room(['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay']), s = await shots(r), D = async () => (await r.pub()).table.play; await r.open('cheesethief'); await r.join(); await r.move(0, 'opts', { night: kind });
  const A = await s.page(0, { before: block && (p => p.route('**/assets/voice/*', x => x.abort())) }), B = await s.page(1, { phone: true }), ov = await s.overlay();
  for (const p of [A, B]) await p.mouse.click(5, 5); await sleep(1500); return { r, s, D, A, B, ov, async go() { await r.move(0, 'start'); for (let i = 0; i < 6; i++) await r.move(i, 'look', {}); await until(async () => (await D()).phase === 'night', 9e3, 'the night'); } };
}
try {
  await Promise.all([(async () => { // eyes closed
    const g = await night('eyes'); await g.go(); const d = await g.D(); await sleep(400);
    for (const p of [g.A, g.B, g.ov]) { const l = await said(p); assert.deepEqual(names(l), ['dusk-eyes']); const left = d.endsAt - l[0].at; assert.ok(left > 5000 && left < 6200, 'said once they\'ve had time to read: ' + left); }
    await until(async () => (await g.D()).hour === 1, 15e3, 'one o\'clock'); await sleep(400); const e = await g.D();
    for (const p of [g.A, g.B, g.ov]) { const l = await said(p); assert.deepEqual(names(l), ['dusk-eyes', 'h1', 'sleep']); assert.ok(!l.some(x => x.cut)); const left = e.endsAt - l[2].at; assert.ok(left > 2700 && left < 3800, 'back to sleep before the next hour: ' + left); assert.equal((await sounds(p)).at(-1), 'chime1'); }
    ok('eyes closed: night falls, one o\'clock, back to sleep; the same on a computer, a phone and the stream');
    await g.B.locator('[data-gs]').click(); await sleep(1200); // Bob turns the sounds off; what was booked for later goes too
    await until(async () => (await g.D()).hour === 2, 20e3, 'two o\'clock'); await sleep(400);
    assert.deepEqual(names(await said(g.A)).slice(3), ['h2', 'sleep']); assert.equal((await sounds(g.A)).at(-1), 'chime1', 'one stroke: the voice says which hour'); assert.equal((await said(g.B)).length, 3); ok('off on one phone, still on for the rest');
    await g.s.close(); g.r.close();
  })(), (async () => { // screens go dark, and a page that can't load the voice
    const g = await night('dark', true); await g.go(); await sleep(400); assert.deepEqual(names(await said(g.B)), ['dusk-dark']); assert.deepEqual(await said(g.A), []);
    await until(async () => (await g.D()).hour === 2, 26e3, 'two o\'clock'); await sleep(400); assert.deepEqual(names(await said(g.B)), ['dusk-dark', 'h1', 'h2']); assert.equal((await sounds(g.B)).at(-1), 'chime1'); assert.equal((await sounds(g.A)).at(-1), 'chime2');
    ok('screens go dark: the hours only; without the files the clock strikes them'); await g.s.close(); g.r.close();
  })(), (async () => { // the rest of the night, without waiting for it
    const g = await night('eyes'); await g.go(); const l = await g.ov.evaluate(() => {
      const S0 = JSON.parse(JSON.stringify(S)), out = {}, say = (night, was, d) => { const s = JSON.parse(JSON.stringify(S0)), p = s.table.play; p.opts.night = night; Object.assign(p, d, { endsAt: GAME_KIT.now() + 20000 }); return GAME_UI.cheesethief.say(s, { ...S0.table.play, ...was }).map(([n, ms]) => n.slice(3) + '@' + Math.round(ms / 100) / 10); };
      for (const k of ['dark', 'eyes']) out[k] = [say(k, { phase: 'night', hour: 5 }, { phase: 'night', hour: 6 }), say(k, { phase: 'night', hour: 6 }, { phase: 'night', hour: 6 }), say(k, { phase: 'night', hour: 6 }, { phase: 'hands', hour: 6 }), say(k, { phase: 'hands' }, { phase: 'day' }), say(k, { phase: 'night' }, { phase: 'day' }), say(k, { phase: 'day' }, { phase: 'vote' }), say(k, { phase: 'night' }, { phase: 'scores' })]; return out; });
    assert.deepEqual(l.eyes, [['h6@0.7', 'sleep@16.7'], [], ['thief@0.7', 'thief-sleep@17'], ['morning@0.9'], ['morning@0.9'], [], []]); assert.deepEqual(l.dark, [['h6@0.7'], [], ['thief@0.7'], ['morning@0.9'], ['morning@0.9'], [], []]); ok('six o\'clock, the thief\'s helpers and the morning');
    // the thief leaves: the round is off, and nothing more is said
    const thief = g.r.people.findIndex((p, i) => g.r.my(i).role === 'thief'); await sleep(300); assert.equal((await said(g.ov)).at(-1).cut, undefined); await g.r.host('away', { id: g.r.people[thief].id, away: true }); await until(async () => (await g.D()).phase !== 'night', 5e3, 'the end of the round'); await sleep(400); assert.equal((await said(g.ov)).at(-1).cut, true); ok('the thief leaves: what was still to come isn\'t said');
    await g.s.close(); g.r.close();
  })()]);
  console.log(n + ' passed');
} finally { await sv.stop(); }
process.exit(0);
