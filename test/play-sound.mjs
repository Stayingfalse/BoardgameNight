// Sounds of games played in the room (K.hear, assets/game-ui.js), on real pages: Articulate's buzzers, who hears them, and the two switches.
import assert from 'assert'; import { server, room, shots, sleep } from './play-lib.mjs';
const sv = await server(), r = await room(['Ann', 'Bob', 'Cat', 'Dan']), s = await shots(r); let n = 0; const ok = m => { n++; console.log('ok', m); };
await r.open('articulate'); await r.move(0, 'opts', { buzz: true, pair: false }); await r.join();
const A = await s.page(0), B = await s.page(1, { phone: true }), ov = await s.overlay(), D = async () => (await r.pub()).table.play, ix = id => r.people.findIndex(p => p.id === id);
// how loud it gets at the speakers
for (const p of [A, B, ov]) await p.evaluate(() => { const c = AudioNode.prototype.connect; window.peak = 0; AudioNode.prototype.connect = function (to, ...a) { if (this instanceof GainNode && to === this.context.destination) { const an = this.context._an = this.context._an || (() => { const x = this.context.createAnalyser(), b = new Float32Array(x.fftSize = 2048); setInterval(() => { x.getFloatTimeDomainData(b); for (const v of b) window.peak = Math.max(window.peak, Math.abs(v)); }, 15); return x; })(); c.call(this, an); } return c.call(this, to, ...a); }; });
const got = async p => { await sleep(350); return p.evaluate(() => { const l = (GAME_KIT.sounded || []).join(' '); GAME_KIT.sounded = []; return l; }); }, all = async (want, m) => { const l = await Promise.all([A, B, ov].map(got)); assert.deepEqual(l, [want, want, want], m); ok(m); };
// a turn that ends on a Control square: 8 words from the start
let d = await (async () => { await r.move(0, 'start'); const d0 = await D(), i = ix(d0.describers[0]); await r.move(i, 'go'); for (let k = 0; k < 8; k++) await r.move(i, 'got', { n: r.my(i).n }); await r.move((i + 1) % 4, 'bad'); await r.move(0, 'skip'); for (let k = 0; k < 9 && (await D()).phase === 'review'; k++) { await r.move(0, 'count', { n: 8 }); await r.move(0, 'done'); } return D(); })();
assert.equal(d.phase, 'control', 'a Control round'); await all('', 'no sound before anyone buzzes');
const desc = ix(d.describers[0]), seats = (await r.pub()).seats, teamOf = i => seats.find(x => x.bgaId === r.people[i].id).team, no = i => d.teams.indexOf(teamOf(i)), other = [0, 1, 2, 3].find(i => teamOf(i) !== teamOf(desc)), mate = [0, 1, 2, 3].find(i => i !== desc && teamOf(i) === teamOf(desc));
await r.move(other, 'buzz'); await all('buzz' + no(other), 'everybody and the stream hear the buzz');
await r.move(desc, 'wrong', { by: r.people[other].id }); await all('no0', 'No: the low double buzz');
await r.move(mate, 'buzz'); await all('buzz' + no(mate), 'the other team buzzes in its own pitch'); assert.notEqual(no(mate), no(other));
await B.locator('[data-gs]').click(); assert.equal(await B.locator('[data-gs]').textContent(), 'Sounds are off'); await r.host('music', { games: false });
await r.move(desc, 'wrong', { by: r.people[mate].id }); assert.deepEqual(await Promise.all([A, B, ov].map(got)), ['no0', '', '']); ok('off on one phone and on the stream, still on for the rest');
await r.host('music', { games: true }); await B.locator('[data-gs]').click(); assert.equal(await got(B), 'yes0'); ok('turning it on plays one');
await sleep(3000); await r.move(other, 'buzz'); await Promise.all([A, B, ov].map(got)); await r.move(desc, 'won', { n: r.my(desc).n, team: teamOf(other) }); await all('yes0', 'Yes: the ding');
for (const [p, w] of [[A, 'host'], [B, 'phone'], [ov, 'overlay']]) { const k = await p.evaluate(() => window.peak); console.log('  loudest,', w, k.toFixed(2)); assert.ok(k > .1 && k < .9, w + ' ' + k); } ok('it can be heard and doesn\'t distort');
await r.open('spyfall'); await all('', 'another game: silent'); assert.equal(await B.locator('[data-gs]').count(), 0);
await s.close(); r.close(); await sv.stop(); console.log(`${n} passed`); process.exit(0);
