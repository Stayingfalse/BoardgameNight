// Whole turns with real taps, on a computer and a phone, in the games round a table. Its own file: a server lets one address join 20 times a minute. node test/play-taps.mjs
import assert from 'node:assert';
import { server, room, shots, sleep } from './play-lib.mjs';
// a page may still be drawing or sliding its cameras: the check has to hold within 10 s, and the last failure is the one reported
const soon = async f => { for (const t = Date.now(); ;) try { return await f(); } catch (e) { if (Date.now() - t > 1e4) throw e; await sleep(250); } };
const sv = await server(); let n = 0; const ok = s => { n++; console.log('ok ' + s); };
try {
  { // Skull: discs laid, bid on and turned over with real taps, on the table and in the panel; only the overlay is told where the skulls are
    const r = await room(['Ann', 'Bob', 'Cat']), s = await shots(r), ids = r.people.map(p => p.id), at = id => ids.indexOf(id), d = async () => (await r.pub()).table.play; await r.open('skull'); await r.join(); const [a, b, o] = await Promise.all([s.page(0), s.page(1, { phone: true }), s.overlay()]); await r.move(0, 'start');
    await a.click('.skpick:has-text("rose")'); await b.click('.skpick:has-text("skull")'); await r.move(2, 'put', { s: false }); await soon(async () => assert.equal(await o.locator('.skpeek').count(), 3)); assert.equal(await a.locator('.skpeek').count(), 0);
    let x = await d(); while (x.turn !== ids[0]) { await r.move(at(x.turn), 'put', { s: false }); x = await d(); } const n0 = x.total; await soon(async () => assert.equal(await a.locator('.skbids button').count(), n0)); await a.locator('.skbids button').last().click(); await a.locator('.skbids button').last().click(); await soon(async () => assert.equal((await d()).phase, 'flip'));
    await soon(async () => assert((await a.locator('.sktap').count()) >= 1)); for (let k = 0; k < 9 && (await d()).phase === 'flip'; k++) { const f = (await d()).found.length; const t = a.locator(`.sktap[aria-label$="Bob"]`); await (await t.count() ? t : a.locator('.sktap')).first().click({ force: true }); await soon(async () => assert((await d()).found.length > f)); }
    assert.equal((await d()).phase, 'lose'); await soon(async () => { for (const p of [a, b, o]) assert.equal(await p.locator('.skd.bad').count(), 1); }); await sleep(2700); await b.locator('.skbacks button').first().click(); await soon(async () => assert.equal((await d()).own[ids[0]], 3)); await soon(async () => assert.match(await a.locator('.gkp.card').innerText(), /It was (your skull|a rose)/)); assert.doesNotMatch(await b.locator('.gkp.card').innerText(), /It was (your skull|a rose)/);
    assert.deepEqual(s.errors.filter(e => !/AudioContext/.test(e)), []); ok('Skull with real taps: lay, bid, turn over, meet a skull, lose a disc'); await s.close(); r.close();
  }
  { // Liar's Dice with real taps: bid, call, the cups go up and somebody loses a die; until then nobody's page has anybody else's dice
    const r = await room(['Ann', 'Bob']), s = await shots(r), ids = r.people.map(p => p.id), d = async () => (await r.pub()).table.play; await r.open('liarsdice'); await r.join(); const [a, b, o] = await Promise.all([s.page(0), s.page(1, { phone: true }), s.overlay()]); await r.move(0, 'start');
    let x = await d(); const [first, next] = x.turn === ids[0] ? [a, b] : [b, a]; await soon(async () => assert.equal(await o.locator('.ldpeek svg').count(), 10)); for (const p of [a, b]) assert.equal(await p.locator('.ldpeek').count(), 0); await first.click('.ldown summary'); assert.equal(await first.locator('.ldown p svg:visible').count(), 5);
    const bid = first.locator('.ldgrid [aria-label="3 fours"]'); await bid.click(); assert.equal((await d()).bid, null, 'asks once more'); await bid.click(); await soon(async () => assert.deepEqual([(await d()).bid.q, (await d()).bid.f], [3, 4])); await soon(async () => assert.match(await next.locator('.gkp.card').innerText(), /says 3/));
    await next.click('.ldcalls .red'); await next.click('.ldcalls .red'); await soon(async () => { for (const p of [a, b, o]) assert.equal(await p.locator('.lddice i').count(), 10); }); await soon(async () => assert.equal((await d()).phase, 'verdict')); x = await d(); assert.equal(x.left[ids[0]] + x.left[ids[1]], 9); await soon(async () => assert.match(await o.locator('.ldsm').innerText(), /loses a die/));
    assert.deepEqual(s.errors.filter(e => !/AudioContext/.test(e)), []); ok('Liar\'s Dice with real taps: look, bid, call, count, lose a die'); await s.close(); r.close();
  }
  console.log(n + ' passed');
} finally { await sv.stop(); }
process.exit(0);
