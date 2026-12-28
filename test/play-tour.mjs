// The quick tutorial on real pages (phone and computer): every game played in the room has one, it opens on joining, once per device, and again from its button.
process.env.TOURS = '1'; import fs from 'fs'; import assert from 'node:assert/strict';
const { server, room, shots, sleep } = await import('./play-lib.mjs');
const kinds = fs.readdirSync(new URL('../play', import.meta.url)).filter(f => /^[a-z0-9]+\.js$/.test(f)).map(f => f.slice(0, -3)), sv = await server(), r = await room(['Ada', 'Ben', 'Cleo']), s = await shots(r); let host, p;
const open = q => q.locator('.gktour').count(), errs = [];
for (const k of kinds) {
  await r.open(k); if (!p) { host = await s.page(0); p = await s.page(1, { phone: true }); } await sleep(300);
  assert.equal(await open(p), 0, k + ': not before joining'); assert.equal(await open(host), 1, k + ': the host is in it already');
  await p.locator('[data-m=join]').first().tap(); await p.waitForSelector('.gktour'); let n = 0;
  for (;; n++) {
    const o = await p.evaluate(() => { const g = document.querySelector('.gtmain'); return { over: g.scrollHeight - g.clientHeight, wide: [...g.querySelectorAll('*')].some(e => { const b = e.getBoundingClientRect(); return b.right > innerWidth + 1 || b.left < -1; }), rules: g.querySelectorAll('li').length }; });
    if (process.env.SHOTS) await p.screenshot({ path: `${s.dir}/${k}-${n}.png` });
    assert.ok(!o.wide && (o.rules || o.over <= 1), `${k} page ${n + 1} fits a phone: ${JSON.stringify(o)}`); if (o.rules) { assert.ok(o.rules > 2 && n > 3, k + ': pages, then the rules'); break; } await p.locator('.gtnext').tap();
  }
  await host.keyboard.press('Escape'); assert.equal(await open(host), 0);
  if (k === 'wavelength') { await r.move(2, 'join'); assert.equal(await r.move(0, 'start'), null); await p.waitForSelector('.gtnote'); await p.locator('.gtnext').tap(); assert.equal(await open(p), 0); await p.reload(); await p.click('#wGo'); await p.click('#sGo'); await p.waitForSelector('#pGame .gkp'); await sleep(400);
    assert.equal(await open(p), 0, 'only once'); await p.locator('[data-gt]').tap(); assert.equal(await open(p), 1, 'again from the button'); }
  await p.locator('.gtskip').tap(); assert.equal(await open(p), 0); console.log('ok', k, n + 1, 'pages');
}
errs.push(...s.errors.filter(e => !/AudioContext/.test(e))); await s.close(); r.close(); await sv.stop(); assert.deepEqual(errs, []); console.log(kinds.length + ' passed'); process.exit(0);
