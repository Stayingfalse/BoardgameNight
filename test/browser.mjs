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
// ---- Codenames: same journey with a codenames.game room; cameras split by team with team-coloured borders, the board drawn by the overlay
const CR = 'tango-' + Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 6);
const cnc = o => fetch(F + '/_cn', { method: 'POST', body: JSON.stringify(o) });
const post = (u, o) => fetch(B + u, { method: 'POST', body: JSON.stringify(o) }).then(r => r.json());
const hk = await host.evaluate(() => mineR.key), extra = {};
for (const n of ['Dan', 'Erin', 'Finn']) { const r = await post(`/r/${code}/join`, { name: n }); await post(`/r/${code}/host`, { key: hk, action: 'admit', id: r.id }); extra[n] = r.id; }
await cnc({ room: CR, players: [{ id: 0, name: 'Cez' }, { id: 1, name: 'Alice' }, { id: 2, name: 'Dan' }, { id: 3, name: 'Erin' }, { id: 4, name: 'Finn' }, { id: 5, name: 'Gus' }] });
await host.click('[data-t=game]');
await post(`/r/${code}/host`, { key: hk, action: 'nextGame' });
await host.fill('#hLink', 'https://codenames.game/r/' + CR); await host.click('#hSend');
await phone.waitForSelector('[data-claim="1"]'); ok((await phone.textContent('#pGame')).includes('Open Codenames'), 'phone sees Open Codenames');
await phone.click('[data-claim="1"]');
await host.locator('[data-claim="0"]').click(); await host.waitForSelector('.seat.mine');
for (const [n, id] of [['Dan', '2'], ['Erin', '3'], ['Finn', '4']]) await post(`/r/${code}/host`, { key: hk, action: 'assign', bgaId: id, personId: extra[n] });
await cnc({ room: CR, teams: { 0: 'red/spymasters', 1: 'red/operatives', 2: 'blue/spymasters', 3: 'blue/operatives' } });
await cnc({ room: CR, phase: 'game', active: 'red/spymasters' });
await cnc({ room: CR, active: 'red/operatives', clue: { word: 'castle', number: 2 } });
for (const i of [0, 2, 4, 8]) await cnc({ room: CR, reveal: i });
for (const [i, pid] of [[1, 1], [1, 5], [6, 1]]) await cnc({ room: CR, tip: { i, pid } });
await host.click('[data-t=stream]'); await host.click('#pStream [data-scene=game]');
await ov.waitForFunction(() => document.querySelector('#cnb.on') && document.querySelectorAll('#cnb .card').length === 25 && document.querySelectorAll('.cam.tm').length === 5); await sleep(1300);
const tiles = await ov.evaluate(() => [...document.querySelectorAll('.cam')].map(d => ({ n: d.querySelector('.tag .n').textContent, x: d.getBoundingClientRect().x, c: getComputedStyle(d).borderTopColor })));
const tx = n => tiles.find(t => t.n === n);
ok(tx('Cez').x < 300 && tx('Alice').x < 300 && tx('Dan').x > 1500 && tx('Erin').x > 1500, 'overlay: red team left, blue team right');
ok(tx('Cez').c === 'rgb(224, 70, 60)' && tx('Dan').c === 'rgb(63, 127, 224)' && tx('Finn').c === 'rgb(216, 199, 163)', 'overlay: red, blue and beige borders');
ok(/castle · 2/i.test(await ov.textContent('#cnb .mid')), 'overlay shows the clue');
await ov.waitForFunction(() => document.querySelectorAll('#cnb .tip').length === 3);
{ const b = await ov.evaluate(() => { const cs = [...document.querySelectorAll('#cnb .card')]; return { t1: [...cs[1].querySelectorAll('.tip')].map(e => e.textContent), last: cs.findIndex(e => e.hasAttribute('data-last')), ring: getComputedStyle(cs[8]).boxShadow }; });
  ok(b.t1.join() === 'Alice,Gus' && b.last === 8 && /242, 184, 75/.test(b.ring), 'overlay: marks on cards, last flip ringed: ' + JSON.stringify(b)); }
await ov.screenshot({ path: SHOTS + '/10-overlay-codenames.png' });
await ovp.waitForFunction(() => document.querySelector('#cnb.on')); await sleep(1200); await ovp.screenshot({ path: SHOTS + '/10b-overlay-codenames-portrait.png' });
await phone.waitForSelector('#turnBan:not([hidden])'); ok((await phone.textContent('#turnBan')).includes('guess'), 'Alice: your turn to guess');
await sleep(400); await phone.screenshot({ path: SHOTS + '/11-phone-codenames.png' });
await host.click('[data-t=game]'); await sleep(600);
const hx = await host.evaluate(() => [...document.querySelectorAll('#cams .cam')].map(d => ({ n: d.querySelector('.nm').textContent, x: d.getBoundingClientRect().x })));
ok(hx.find(t => t.n.startsWith('Cez')).x < hx.find(t => t.n.startsWith('Dan')).x, 'room app: red left, blue right');
await host.screenshot({ path: SHOTS + '/11b-host-codenames.png' });
await cnc({ room: CR, reveal: 5 }); // FIRE, red: lifts, turns, lands; the score waits for it
await ov.waitForSelector('#cnb .card.lift');
{ const f = await ov.evaluate(() => { const cs = [...document.querySelectorAll('#cnb .card')]; return { i: cs.indexOf(document.querySelector('#cnb .card.lift')), dim: !!document.querySelector('#cnb .grid.focus'), red: document.querySelector('#cnb .sc.r').firstChild.textContent }; });
  ok(f.i === 5 && f.dim && f.red === '7', 'flip: FIRE lifts, board dims, score held back: ' + JSON.stringify(f)); }
await sleep(450); await ov.screenshot({ path: SHOTS + '/13-overlay-codenames-flip.png' });
await ov.waitForFunction(() => !document.querySelector('#cnb .card.busy') && !document.querySelector('#cnb .grid.focus'), null, { timeout: 5000 });
{ const f = await ov.evaluate(() => { const cs = [...document.querySelectorAll('#cnb .card')]; return { rv: cs[5].className, last: cs.findIndex(e => e.hasAttribute('data-last')), red: document.querySelector('#cnb .sc.r').firstChild.textContent }; });
  ok(/c-red/.test(f.rv) && f.last === 5 && f.red === '6', 'flip: FIRE lands red and ringed, score now 6: ' + JSON.stringify(f)); }
// the assassin (GHOST): turns over as a beige card, then the board goes dark, the assassin jumps out, Blue team wins
await post(`/r/${code}/host`, { key: hk, action: 'stream', brk: false }); // the test's 1 s automatic Break would hide the board mid-sequence
await cnc({ room: CR, reveal: 6 }); await cnc({ room: CR, gameover: { team: 'blue', reason: 'assassin' } });
await ov.waitForSelector('#cnb .card.lift'); await sleep(400);
ok(await ov.evaluate(() => !document.querySelector('#cnb .card.key') && !document.querySelector('#cnb .win')), 'assassin: no key and no winner while the card turns');
await ov.waitForFunction(() => document.querySelectorAll('#cnb .card')[6].classList.contains('c-neutral'), null, { timeout: 4000 });
ok(true, 'assassin: lands as a beige card first');
await ov.waitForSelector('#cnb .assn', { timeout: 4000 }); await sleep(1300); await ov.screenshot({ path: SHOTS + '/14-overlay-assassin.png' }); await ovp.screenshot({ path: SHOTS + '/14p-overlay-assassin-portrait.png' });
ok(/c-black/.test(await ov.evaluate(() => document.querySelectorAll('#cnb .card')[6].className)), 'assassin: the card turns black, the assassin jumps out');
await ov.waitForFunction(() => /Blue team wins/.test(document.querySelector('#cnb .assn .won')?.textContent || ''), null, { timeout: 5000 }); await sleep(500);
await ov.screenshot({ path: SHOTS + '/14b-overlay-assassin-won.png' });
await ov.waitForFunction(() => !document.querySelector('#cnb .assn') && /Blue team wins/.test(document.querySelector('#cnb .win')?.textContent || '') && document.querySelectorAll('#cnb .card.key').length > 0, null, { timeout: 8000 });
ok(true, 'assassin: then the header says Blue team wins and the key shows');
await sleep(400); await ov.screenshot({ path: SHOTS + '/12-overlay-codenames-won.png' });
// named room: OBS already has /r/NAME/overlay open before the room exists; the host creates it from the start page; the overlay picks it up
const NM = 'Benwell' + Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 5);
const ovw = await ctx({ viewport: { width: 1920, height: 1080 } }); await ovw.goto(B + '/r/' + NM + '/overlay'); await sleep(800);
await ovw.waitForFunction(nm => S && S.placeholder && S.name === nm, NM);
ok(await ovw.evaluate(() => document.querySelector('#lStart').classList.contains('on')), 'overlay shows the Starting scene of a room that is not open yet');
await ovw.screenshot({ path: SHOTS + '/17-overlay-no-room.png' });
const nh = await ctx({ viewport: { width: 1400, height: 860 } });
await nh.goto(B + '/'); await nh.click('[data-t=host]'); await nh.fill('#roomIn', 'Benwell nights'); await nh.fill('#slugIn', NM); await nh.fill('#hostIn', 'Cez'); await nh.click('#hostGo');
await nh.waitForSelector('#made:not([hidden])');
ok((await nh.textContent('#mCode')) === NM && (await nh.textContent('#mUrl')).endsWith('/r/' + NM), 'start page: room made with the chosen name and link');
await nh.screenshot({ path: SHOTS + '/15-named-room.png' });
await nh.click('#mGo'); await nh.waitForSelector('#welcome:not([hidden])'); ok(new URL(nh.url()).pathname === '/r/' + NM, 'room address is /r/' + NM);
await nh.click('#wGo'); await nh.waitForSelector('#setup:not([hidden])'); await sleep(400); await nh.click('#sGo'); await nh.waitForFunction(() => phase === 'game', null, { timeout: 8000 }).catch(async e => { console.log('DBG', await nh.evaluate(() => phase + ' ' + JSON.stringify(mineR) + ' ' + CODE + ' ' + document.querySelector('#msg')?.textContent), nh.errs); throw e; });
ok((await nh.textContent('#rCode')) === NM, 'room shows its name as the code');
await nh.click('[data-t=stream]'); await nh.waitForSelector('#oL'); { const v = await nh.evaluate(() => { const e = document.querySelector('#oL'); return e.value || e.textContent; }); ok(v.endsWith('/r/' + NM + '/overlay'), 'OBS link uses the name: ' + v); }
await ovw.waitForFunction(nm => S && !S.placeholder && S.slug === nm, NM, { timeout: 30000 }); ok(true, 'the overlay connects to the room once it is open');
await nh.goto(B + '/'); await nh.waitForSelector('#mineList .rejoin'); ok((await nh.getAttribute('#mineList .rejoin[data-c="' + NM.toUpperCase() + '"] .go', 'href')) === '/r/' + NM, 'Your rooms links to /r/' + NM);
// someone opens /r/NAME of a room that isn't open: told so, and offered to create it
const N3 = 'Tuesday' + Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 5), nc = await ctx({ viewport: { width: 1000, height: 800 } });
await nc.goto(B + '/r/' + N3); await nc.waitForSelector('#mk:not([hidden])');
ok((await nc.textContent('#mH')).includes("isn't open"), 'a room that is not open: warning shown');
await nc.fill('#mkName', 'Dana'); await nc.screenshot({ path: SHOTS + '/18-create-from-link.png' }); await nc.click('#mkGo');
await nc.waitForSelector('#welcome:not([hidden])'); await nc.click('#wGo'); await nc.waitForSelector('#setup:not([hidden])'); await sleep(400); await nc.click('#sGo');
await nc.waitForFunction(() => phase === 'game');
ok(await nc.evaluate(n => document.body.classList.contains('host') && S.slug === n, N3), 'room ' + N3 + ' made from its link, Dana hosts it');
for (const [n, p] of [['host', host], ['phone', phone], ['overlay', ov], ['portrait', ovp], ['waiting overlay', ovw], ['named host', nh], ['create from link', nc]]) ok(!p.errs.length, n + ' page errors: ' + p.errs.join(' | '));
await browser.close();
console.log(fails ? fails + ' FAILED' : 'all passed', '· screenshots in', SHOTS);
process.exit(fails ? 1 : 0);
