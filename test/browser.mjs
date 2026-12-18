// Browser smoke test (Playwright + fake camera/mic + SDK stub): host creates a room, a player joins on a phone, the host lets them in,
// posts a table, seats get claimed, a turn shows, the game ends, and the overlay shows each scene. Screenshots go to $SHOTS.
// Start test/fake-bga.js and the server first (see CLAUDE.md), then: node test/browser.mjs
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), { chromium, devices } = require('playwright');
const B = process.env.APP || 'http://127.0.0.1:3100', F = process.env.FAKE || 'http://127.0.0.1:4100', SHOTS = process.env.SHOTS || '/tmp/bgn-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const stub = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'sdk-stub.js'), 'utf8');
const ctl = o => fetch(F + '/_ctl', { method: 'POST', body: JSON.stringify(o) });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) fails++; };
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
async function ctx(opts) {
  const c = await browser.newContext({ permissions: ['camera', 'microphone'], ...opts });
  await c.route(/cdn\.jsdelivr\.net\/npm\/@vdoninja\/sdk/, r => r.fulfill({ contentType: 'application/javascript', body: r.request().url().includes('vdoninja-sdk') ? stub : '' }));
  await c.route(/youtube\.com|youtube-nocookie\.com/, r => r.fulfill({ contentType: 'text/html', body: '<html></html>' }));
  await c.route(/x\.boardgamearena\.net/, r => r.fulfill({ status: 404, body: '' }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.errs = errs; return p;
}
const host = await ctx({ viewport: { width: 1400, height: 860 } });
await host.goto(B + '/');
await host.click('[data-t=host]'); await host.fill('#roomIn', 'Friday Games'); await host.fill('#hostIn', 'Cez'); await host.click('#hostGo');
await host.waitForSelector('#made:not([hidden])'); const code = (await host.textContent('#mCode')).replace('-', '');
ok(/^[A-Z2-9]{6}$/.test(code), 'room created ' + code); await host.screenshot({ path: SHOTS + '/1-room-created.png' });
await host.click('#mGo'); await host.waitForSelector('#welcome:not([hidden])'); await host.click('#wGo');
await host.waitForSelector('#setup:not([hidden])'); await sleep(500); await host.click('#sGo');
await host.waitForFunction(() => phase === 'game');
ok(await host.evaluate(() => document.body.classList.contains('host')), 'owner has host tools');

const phone = await ctx({ ...devices['iPhone 13'] });
await phone.goto(B + '/r/' + code); await phone.fill('#nameIn', 'Alice'); await phone.click('#wGo');
await phone.waitForSelector('#setup:not([hidden])'); await sleep(500); await phone.click('#sGo');
await phone.waitForSelector('#wait:not([hidden])'); ok(true, 'player waiting');
await host.waitForSelector('#jBadge:not([hidden])'); await host.click('[data-t=join]'); await host.waitForSelector('[data-in]');
await sleep(400); await host.screenshot({ path: SHOTS + '/2-join-request.png' });
await host.click('[data-in]'); await phone.waitForFunction(() => phase === 'game'); ok(true, 'player let in');
// table
await ctl({ id: '555555', status: 'open', game: 'carcassonne', server: '8', players: [{ id: '11', name: 'AliceBGA', order: 1 }, { id: '22', name: 'Cez', order: 2 }, { id: '33', name: 'Guest42', order: 3 }] });
await host.click('[data-t=game]'); await host.fill('#hLink', 'https://boardgamearena.com/table?table=555555'); await host.click('#hSend');
await phone.waitForSelector('[data-claim="11"]'); await phone.click('[data-claim="11"]');
await host.waitForSelector('.seat.mine, [data-claim="22"]');
const hostClaim = host.locator('[data-claim="22"]'); ok((await hostClaim.getAttribute('class')).includes('pri'), 'host seat pre-selected by name');
await hostClaim.click(); await host.waitForSelector('.seat.mine');
await ctl({ id: '555555', status: 'play', active: ['11'] });
await phone.waitForSelector('#turnBan:not([hidden])', { timeout: 8000 }); ok(true, 'player sees Your turn');
await sleep(500); await phone.screenshot({ path: SHOTS + '/3-phone-your-turn.png' });
await host.waitForFunction(() => document.querySelector('#chip').textContent.includes('Alice')); ok(true, 'host chip shows Alice is playing');
await host.screenshot({ path: SHOTS + '/4-host-game.png' });
// overlay (its own context: every page holds an SSE connection)
const ov = await ctx({ viewport: { width: 1920, height: 1080 } });
await ov.goto(B + '/r/' + code + '/overlay'); await ov.waitForFunction(() => S && document.querySelectorAll('.cam').length === 2);
await host.click('[data-t=stream]'); await host.click('#pStream [data-scene=game]');
await ov.waitForFunction(() => S.scene === 'game' && document.querySelector('.cam.turn')); await sleep(1200);
ok(await ov.evaluate(() => document.querySelector('#tbar').classList.contains('on')), 'overlay turn bar'); await ov.screenshot({ path: SHOTS + '/5-overlay-game.png' });
await host.screenshot({ path: SHOTS + '/6-host-stream-tab.png' });
// banner from the host's top bar shows on the overlay and as a toast on the phone
await host.click('#hBan'); await host.fill('#bnT', 'Back in 5'); await host.fill('#bnS', 'Grab a drink'); await host.click('#bnGo');
await ov.waitForSelector('#banner.on'); await sleep(600); ok((await ov.textContent('#banner .t')) === 'Back in 5', 'overlay banner'); await ov.screenshot({ path: SHOTS + '/5b-overlay-banner.png' });
await phone.waitForFunction(() => document.querySelector('#toast.on .t')?.textContent === 'Back in 5'); ok(true, 'phone banner toast');
// music settings in the Stream tab
await host.selectOption('#muSrc', 'streambeats'); await host.waitForSelector('#muVol'); ok(true, 'music settings');
await host.evaluate(() => document.querySelector('#muSrc').scrollIntoView({ block: 'start' })); await sleep(300); await host.screenshot({ path: SHOTS + '/6b-host-music.png' });
// background: upload a picture, then show it round the table during the game
const pic = await ov.evaluate(() => { const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 1920, 1080);
  g.addColorStop(0, '#3b2a6b'); g.addColorStop(.5, '#a8452f'); g.addColorStop(1, '#1f5d6b'); x.fillStyle = g; x.fillRect(0, 0, 1920, 1080);
  for (let i = 0; i < 40; i++) { x.fillStyle = `hsla(${i * 37},70%,60%,.35)`; x.beginPath(); x.arc((i * 211) % 1920, (i * 137) % 1080, 40 + (i % 5) * 30, 0, 7); x.fill(); }
  return c.toDataURL('image/jpeg', .85).split(',')[1]; });
await host.selectOption('#bgMode', 'custom'); await host.waitForSelector('#bgFile', { state: 'attached' });
await host.setInputFiles('#bgFile', { name: 'bg.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(pic, 'base64') });
await ov.waitForFunction(() => /\/av\/bg-/.test(document.querySelector('#bgi').style.backgroundImage)); ok(true, 'overlay shows the uploaded background');
await host.waitForSelector('.bgprev'); await host.check('#bgGame');
await ov.waitForFunction(() => document.querySelector('#bgl.on') && document.querySelector('#bgl').style.clipPath.includes('evenodd')); await sleep(1000);
ok(await ov.evaluate(() => getComputedStyle(document.querySelector('#bTop')).opacity === '0'), 'background round the table in Game');
await ov.screenshot({ path: SHOTS + '/5c-overlay-game-bg.png' });
await host.evaluate(() => document.querySelector('#bgMode').scrollIntoView({ block: 'start' })); await sleep(300); await host.screenshot({ path: SHOTS + '/6c-host-background.png' });
// game ends -> Break (BREAK_DELAY), tonight's list, ending
await ctl({ id: '555555', status: 'finished', result: [{ id: '11', name: 'AliceBGA', rank: 1, score: 99 }, { id: '22', name: 'Cez', rank: 2, score: 80 }, { id: '33', name: 'Guest42', rank: 3, score: 3 }] });
await ov.waitForFunction(() => S.scene === 'break', null, { timeout: 15000 }); await sleep(1200); ok(true, 'overlay went to Break');
ok(await ov.evaluate(() => !!document.querySelector('#music iframe[src*="youtube"]')), 'music player loaded on Break');
await ov.screenshot({ path: SHOTS + '/7-overlay-break.png' });
await host.click('[data-t=game]'); await host.waitForSelector('.tn .w'); ok((await host.textContent('.tn .w')).includes('Alice'), 'tonight shows Alice won');
await host.click('[data-t=stream]'); await host.click('#pStream [data-scene=ending]'); await host.click('#pStream [data-scene=ending]');
await ov.waitForFunction(() => S.scene === 'ending'); await sleep(1200); await ov.screenshot({ path: SHOTS + '/8-overlay-ending.png' });
const ovp = await ctx({ viewport: { width: 540, height: 960 } });
await ovp.goto(B + '/r/' + code + '/overlay/portrait'); await host.click('#pStream [data-scene=starting]'); await host.click('#pStream [data-min="10"]');
await ovp.waitForFunction(() => S && S.scene === 'starting' && S.start.at); await sleep(1200); await ovp.screenshot({ path: SHOTS + '/9-overlay-portrait-starting.png' });
for (const [n, p] of [['host', host], ['phone', phone], ['overlay', ov], ['portrait', ovp]]) ok(!p.errs.length, n + ' page errors: ' + p.errs.join(' | '));
await browser.close();
console.log(fails ? fails + ' FAILED' : 'all passed', '· screenshots in', SHOTS);
process.exit(fails ? 1 : 0);
