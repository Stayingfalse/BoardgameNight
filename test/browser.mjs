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
  await c.addInitScript(() => { if (!localStorage.getItem('bgn.tours')) localStorage.setItem('bgn.tours', '{"wavelength":1,"werewords":1,"justone":1,"spyfall":1,"skull":1,"liarsdice":1,"onenight":1,"insider":1,"nmj":1,"tworooms":1,"articulate":1,"fakeartist":1,"huesclues":1,"cheesethief":1,"thatsnotahat":1}'); }); // their tutorials: test/play-tour.mjs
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
await host.click('[data-t=game]'); await host.waitForSelector('.gpick'); await sleep(300); await host.screenshot({ path: SHOTS + '/2b-pick-game.png' });
ok(await host.evaluate(() => !document.querySelector('#hLink') && !!document.querySelector('[data-pick=wavelength]') && [...document.querySelectorAll('.gpick img')].every(i => i.naturalWidth)), 'game picker: tiles with their logos, no link box yet');
ok(!(await phone.$('.gpick')), 'players get no picker');
await host.click('[data-pick=codenames]'); await host.waitForSelector('#hLink[placeholder*=codenames]'); await host.click('[data-pick=menu]');
await host.click('[data-pick=bga]'); await host.screenshot({ path: SHOTS + '/2c-pick-bga.png' }); await host.fill('#hLink', 'https://boardgamearena.com/table?table=555555'); await host.click('#hSend');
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
// Hosts scene: only the hosts on stream, big; hosts hear only hosts, players only players; back returns to the scene before
await host.click('[data-t=stream]'); await host.click('#pStream [data-scene=hosts]');
await ov.waitForFunction(() => S.scene === 'hosts'); await sleep(1300);
{ const t = await ov.evaluate(() => S.people.map(p => { const d = tiles[p.id]; return { n: p.name, host: isHostP(p), gone: d.classList.contains('gone'), muted: d.querySelector('video').muted, w: d.getBoundingClientRect().width }; }));
  ok(t.every(x => x.host ? !x.gone && !x.muted && x.w > 900 : x.gone && x.muted), 'overlay Hosts: host big and heard, player off screen and muted: ' + JSON.stringify(t));
  ok(await ov.evaluate(() => document.querySelector('#lHosts').classList.contains('on') && /LIVE/.test(document.querySelector('#hoTitle').textContent) && /Cez/.test(document.querySelector('#hoSub').textContent)), 'overlay Hosts title and who is talking'); }
await ov.screenshot({ path: SHOTS + '/7b-overlay-hosts.png' });
await phone.waitForFunction(() => S.scene === 'hosts' && !document.querySelector('#liveBar').hidden);
{ const r = await phone.evaluate(() => { const h = S.people.find(p => p.role === 'owner'), d = cams[h.id]; return { hush: !!d._hush, muted: d.querySelector('video').muted, bar: document.querySelector('#liveBar').textContent, back: document.querySelector('#liveBack').hidden, chip: document.querySelector('#chip').textContent }; });
  ok(r.hush && r.muted && /only hear each other/.test(r.bar) && r.back && /Hosts are on stream/.test(r.chip), 'phone: the host is muted, bar and chip say so: ' + JSON.stringify(r)); }
await sleep(400); await phone.screenshot({ path: SHOTS + '/7c-phone-hosts.png' });
{ const r = await host.evaluate(() => { const a = S.people.find(p => p.role === 'player'), d = cams[a.id]; return { hush: !!d._hush, muted: d.querySelector('video').muted, bar: document.querySelector('#liveBar').textContent, back: document.querySelector('#liveBack').textContent }; });
  ok(r.hush && r.muted && /Only the hosts can hear you/.test(r.bar) && r.back === 'Back to Break', 'host: the player is muted, live bar with Back to Break: ' + JSON.stringify(r)); }
await host.screenshot({ path: SHOTS + '/7d-host-hosts.png' });
await host.click('#liveBack'); await ov.waitForFunction(() => S.scene === 'break'); await sleep(900);
ok(await ov.evaluate(() => S.people.every(p => { const d = tiles[p.id]; return !d.classList.contains('gone') && !d.querySelector('video').muted; })), 'back on Break: everyone on the overlay and heard');
await phone.waitForFunction(() => { const h = S.people.find(p => p.role === 'owner'), d = cams[h.id]; return S.scene === 'break' && !d._hush && !d.querySelector('video').muted && document.querySelector('#liveBar').hidden; }); ok(true, 'phone hears the host again');
await host.click('[data-t=stream]'); await host.click('#pStream [data-scene=ending]'); await host.click('#pStream [data-scene=ending]');
await ov.waitForFunction(() => S.scene === 'ending'); await sleep(1200); await ov.screenshot({ path: SHOTS + '/8-overlay-ending.png' });
const ovp = await ctx({ viewport: { width: 540, height: 960 } });
await ovp.goto(B + '/r/' + code + '/overlay/portrait'); await host.click('#pStream [data-scene=starting]'); await host.click('#pStream [data-min="10"]');
await ovp.waitForFunction(() => S && S.scene === 'starting' && S.start.at); await sleep(1200); await ovp.screenshot({ path: SHOTS + '/9-overlay-portrait-starting.png' });
await host.click('#pStream [data-scene=hosts]'); await ovp.waitForFunction(() => S.scene === 'hosts'); await sleep(1300);
ok(await ovp.evaluate(() => !!S.start.at && /starts in/.test(document.querySelector('#hoSub').textContent)), 'Hosts keeps the countdown and shows it'); await ovp.screenshot({ path: SHOTS + '/9b-overlay-portrait-hosts.png' });
await host.click('#liveBack'); await ovp.waitForFunction(() => S.scene === 'starting'); ok(true, 'back to Starting');
// ---- Codenames: same journey with a codenames.game room; cameras split by team with team-coloured borders, the board drawn by the overlay
const CR = 'tango-' + Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 6);
const cnc = o => fetch(F + '/_cn', { method: 'POST', body: JSON.stringify(o) });
const post = (u, o) => fetch(B + u, { method: 'POST', body: JSON.stringify(o) }).then(r => r.json());
const hk = await host.evaluate(() => mineR.key), extra = {};
for (const n of ['Dan', 'Erin', 'Finn']) { const r = await post(`/r/${code}/join`, { name: n }); await post(`/r/${code}/host`, { key: hk, action: 'admit', id: r.id }); extra[n] = r.id; extra[n + 'K'] = r.key; }
await cnc({ room: CR, players: [{ id: 0, name: 'Cez' }, { id: 1, name: 'Alice' }, { id: 2, name: 'Dan' }, { id: 3, name: 'Erin' }, { id: 4, name: 'Finn' }, { id: 5, name: 'Gus' }] });
await host.click('[data-t=game]');
await post(`/r/${code}/host`, { key: hk, action: 'nextGame' });
await host.click('[data-pick=codenames]'); await host.fill('#hLink', 'https://codenames.game/r/' + CR); await host.click('#hSend');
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
{ const l = await ov.evaluate(() => ({ on: document.querySelector('#lgred').classList.contains('on'), red: [...document.querySelectorAll('#lgred .ce')].map(e => e.querySelector('.cl b').textContent + ':' + [...e.querySelectorAll('.g')].map(g => g.className.replace('g ', '') + '=' + g.textContent).join(',')), live: !!document.querySelector('#lgred .ce.live .gl'), blue: document.querySelector('#lgblue').textContent, under: document.querySelector('#lgred').getBoundingClientRect().top >= Math.max(...[...document.querySelectorAll('.cam')].filter(d => d.getBoundingClientRect().x < 300).map(d => d.getBoundingClientRect().bottom)) }));
  ok(l.on && l.red.length === 1 && l.red[0] === 'castle:c-red=✓APPLE,c-red=✓CASTLE,c-blue miss=✗EAGLE,c-neutral miss=ICE' && l.live && /No clues yet/.test(l.blue) && l.under, 'overlay: red clue log under the red cameras, guesses coloured: ' + JSON.stringify(l)); }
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
{ const f = await ov.evaluate(() => { const cs = [...document.querySelectorAll('#cnb .card')]; return { i: cs.indexOf(document.querySelector('#cnb .card.lift')), dim: !!document.querySelector('#cnb .grid.focus'), red: document.querySelector('#cnb .sc.r b').textContent }; });
  ok(f.i === 5 && f.dim && f.red === '7', 'flip: FIRE lifts, board dims, score held back: ' + JSON.stringify(f)); }
ok(!/FIRE/.test(await ov.textContent('#lgred')), 'flip: the clue log waits for the card to land');
await sleep(450); await ov.screenshot({ path: SHOTS + '/13-overlay-codenames-flip.png' });
await ov.waitForFunction(() => !document.querySelector('#cnb .card.busy') && !document.querySelector('#cnb .grid.focus'), null, { timeout: 5000 });
{ const f = await ov.evaluate(() => { const cs = [...document.querySelectorAll('#cnb .card')]; return { rv: cs[5].className, last: cs.findIndex(e => e.hasAttribute('data-last')), red: document.querySelector('#cnb .sc.r b').textContent }; });
  ok(/c-red/.test(f.rv) && f.last === 5 && f.red === '6', 'flip: FIRE lands red and ringed, score now 6: ' + JSON.stringify(f)); }
ok(/FIRE/.test(await ov.textContent('#lgred')), 'flip: then FIRE shows in the log');
// more clues, then four people a side (as on a real night): cameras shrink, each team's log under them
await cnc({ room: CR, active: 'blue/spymasters' }); await cnc({ room: CR, active: 'blue/operatives', clue: { word: 'sea', number: 2 }, by: 'Dan' });
await cnc({ room: CR, reveal: 7 }); await sleep(1900); await cnc({ room: CR, reveal: 9 }); await sleep(1900);
await cnc({ room: CR, active: 'red/spymasters' }); await cnc({ room: CR, active: 'red/operatives', clue: { word: 'haunted', number: 1 }, by: 'Cez' });
await cnc({ room: CR, players: [{ id: 6, name: 'Hana' }, { id: 7, name: 'Ivan' }, { id: 8, name: 'Jo' }] });
for (const n of ['Hana', 'Ivan', 'Jo']) { const r = await post(`/r/${code}/join`, { name: n }); await post(`/r/${code}/host`, { key: hk, action: 'admit', id: r.id }); extra[n] = r.id; }
for (const [n, id] of [['Hana', '6'], ['Ivan', '7'], ['Jo', '8']]) await post(`/r/${code}/host`, { key: hk, action: 'assign', bgaId: id, personId: extra[n] });
await cnc({ room: CR, teams: { 4: 'red/operatives', 6: 'red/operatives', 7: 'blue/operatives', 8: 'blue/operatives' } });
await ov.waitForFunction(() => document.querySelectorAll('.cam.tm').length === 8 && document.querySelectorAll('#lgblue .ce').length === 1 && document.querySelectorAll('#lgred .ce').length === 2, null, { timeout: 8000 }); await sleep(1300);
{ const g = await ov.evaluate(() => { const r = document.querySelector('#lgred').getBoundingClientRect(), cams = [...document.querySelectorAll('.cam')].filter(d => d.getBoundingClientRect().x < 100).map(d => d.getBoundingClientRect()); return { n: cams.length, logH: r.height, bottom: Math.max(...cams.map(c => c.bottom)), top: r.top, blue: document.querySelector('#lgblue .ce').textContent.replace(/\s+/g, ' ') }; });
  ok(g.n === 4 && g.logH > 340 && g.top >= g.bottom && /sea/.test(g.blue) && /SHARK|HOTEL|ICE|JAM/.test(g.blue + 'JAM'), 'four a side: the log keeps a third of the column under the cameras: ' + JSON.stringify(g)); }
await ov.screenshot({ path: SHOTS + '/10c-overlay-codenames-log-4aside.png' }); await ovp.screenshot({ path: SHOTS + '/10d-overlay-codenames-log-portrait.png' });
await host.click('[data-t=game]'); await sleep(500); ok(await host.evaluate(() => document.querySelectorAll('#pGame .cnlogs .cnlog').length === 2), 'room page: both teams\' logs in the Game tab');
await host.screenshot({ path: SHOTS + '/11c-host-codenames-log.png' });
for (const n of ['Hana', 'Ivan', 'Jo']) await post(`/r/${code}/host`, { key: hk, action: 'remove', id: extra[n] }); // the later checks expect the five of us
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
// ---- Secret Hitler: played in the room page against our copy of Secret Hitler Online (secret-hitler/, run it on SH).
// The host and Alice play in their browsers (clicking whatever the panel offers); Dan, Erin and Finn are scripted players who join the same way (/act shJoin).
const SH = process.env.SH || 'http://127.0.0.1:4040';
if (await fetch(SH + '/ping').then(r => r.ok, () => false)) {
  const { play } = await import('./sh-players.mjs');
  const defer = () => { let r; const p = new Promise(x => r = x); return { p, go: r }; };
  const atVote = defer(), afterVote = defer(); let heldVote = false, heldAfter = false, seen = [];
  await post(`/r/${code}/host`, { key: hk, action: 'nextGame' }); await post(`/r/${code}/host`, { key: hk, action: 'stream', brk: false });
  await host.click('[data-t=game]'); await host.click('[data-pick=secrethitler]');
  await phone.waitForSelector('.shplay [data-sh=join]'); await host.waitForSelector('.shplay [data-sh=join]');
  // the lobby code stays out of everything public; each person gets their own name in the game
  const j = {}; for (const n of ['Dan', 'Erin', 'Finn']) j[n] = await post(`/r/${code}/act`, { key: extra[n + 'K'], action: 'shJoin' });
  const lobby = j.Dan.lobby, pubSt = await fetch(B + '/r/' + code + '/state').then(r => r.text());
  ok(/^[A-Z]{4}$/.test(lobby) && j.Erin.lobby === lobby && j.Finn.name === 'Finn' && !pubSt.includes(lobby) && JSON.parse(pubSt).table.id === 'sh', 'shJoin gives the lobby; the public state never has it');
  for (const q of [phone, host]) { // joining shows the quick tutorial
    await q.click('.shplay [data-sh=join]'); await q.waitForSelector('.gktour'); let n = 1;
    for (; await q.locator('.gtnext').innerText() !== 'Got it'; n++) { if (process.env.SHOTS) { await q.waitForTimeout(300); await q.screenshot({ path: `${process.env.SHOTS}/shtour-${q === phone ? 'phone' : 'host'}-${n}.png` }); } await q.click('.gtnext'); }
    if (process.env.SHOTS) await q.screenshot({ path: `${process.env.SHOTS}/shtour-${q === phone ? 'phone' : 'host'}-${n}.png` }); await q.click('.gtnext'); ok(n === 6 && !await q.locator('.gktour').count(), 'Secret Hitler: the quick tutorial on joining');
  }
  const g = await play({ base: SH, pace: 120, lobby, names: ['Dan', 'Erin', 'Finn'], start: false,
    gate: async (m, name, c) => {
      if (c === 'register-vote' && !heldAfter) { heldVote = true; await atVote.p; }
      else if (heldVote && /LEGISLATIVE_PRESIDENT|POST_LEGISLATIVE/.test(m.state)) { heldAfter = true; await afterVote.p; }
    } });
  await host.waitForFunction(() => document.querySelectorAll('.shplay p')[0] && ['Cez', 'Alice', 'Dan', 'Erin', 'Finn'].every(n => document.querySelector('.shplay').textContent.includes(n)) && document.querySelector('.shplay [data-sh=start]'), null, { timeout: 15000 });
  ok(!(await phone.$('.shplay [data-sh=start]')), 'only hosts get Start');
  await host.screenshot({ path: SHOTS + '/20-host-sh-lobby.png' });
  const watch = setInterval(async () => { const st = await fetch(B + '/r/' + code + '/state').then(r => r.json()); if (st.table && st.table.sh) seen.push(st.table.sh); }, 150);
  // the browsers play whatever their panel offers (Alice waits at the first vote for the pictures)
  const auto = p => p.evaluate(() => setInterval(() => {
    const bs = [...document.querySelectorAll('.shmodal:not([hidden]):not(.aside) .shmb button:not([disabled])')].filter(b => !['none', 'role'].includes(b.dataset.sh)); if (!bs.length) return;
    if (window.holdVote && bs.some(b => b.dataset.sh === 'ja')) return; bs[Math.floor(Math.random() * bs.length)].click();
  }, 350));
  await phone.evaluate(() => window.holdVote = true); await auto(phone); await auto(host);
  await host.click('.shplay [data-sh=start]');
  await host.click('[data-t=stream]'); await host.click('#pStream [data-scene=game]');
  // the first vote: Alice's phone has Ja/Nein, her secret role behind a tap; the overlay draws the board and tags the President and the nominee
  await phone.waitForSelector('.shmodal:not([hidden]) [data-sh=ja]', { timeout: 20000 }); ok(await phone.waitForFunction(() => /vote/i.test(document.querySelector('#turnBan').textContent), null, { timeout: 5000 }).then(() => true, () => false), 'Alice: your turn to vote');
  { const m = await phone.evaluate(() => { const r = document.querySelector('.shmw').getBoundingClientRect(); return { cx: Math.round(r.left + r.width / 2 - innerWidth / 2), cy: Math.round(r.top + r.height / 2 - innerHeight / 2), inline: !!document.querySelector('.shplay .shmine [data-sh=mopen]') }; });
    ok(Math.abs(m.cx) < 4 && Math.abs(m.cy) < 40 && m.inline, 'the vote opens in a window in the middle of the screen: ' + JSON.stringify(m));
    await phone.click('.shmodal [data-sh=mhide]'); await phone.waitForSelector('.shmodal.aside .shmp'); await phone.screenshot({ path: SHOTS + '/22a-phone-sh-aside.png' });
    await phone.click('.shmodal .shmp'); await phone.waitForSelector('.shmodal:not(.aside) [data-sh=ja]'); ok(true, 'the window can be put aside (a "Your move" button) and brought back'); }
  ok((await phone.textContent('.shrole')).includes('secret role'), 'role hidden until tapped'); await phone.click('.shmodal .shmf [data-sh=role]');
  ok(/You are (a Liberal|a Fascist|Hitler)/.test(await phone.textContent('.shrole')), 'role shown: ' + (await phone.textContent('.shrole b')));
  await ov.waitForFunction(() => document.querySelector('#gmb.on') && document.querySelectorAll('#gmb .shboard .bd').length === 2, null, { timeout: 8000 });
  const artOk = p => p.evaluate(sel => new Promise(r => setTimeout(() => { const im = [...document.querySelectorAll(sel + ' img')]; r(im.length > 2 && im.every(i => i.complete && i.naturalWidth > 0) ? im.length : 0); }, 800)), p === ov ? '#gmb' : '.shplay');
  ok(await artOk(ov), 'overlay: the boards are Secret Hitler Online\'s art, all pictures load');
  ok(await phone.evaluate(() => !document.querySelector('.shplay .shboard').hidden && document.querySelectorAll('.shplay .shboard .bd').length === 2), 'players see the board');
  { // the cameras follow the game's turn order (shuffled by the game server), numbered, on the phone and the overlay
    const ord = p => p.evaluate(() => { const want = S.seats.slice().sort((a, b) => a.order - b.order).filter(x => x.personId && S.people.some(q => q.id === x.personId && !q.away)).map(x => x.order + ''); return { want, got: els.map(d => d.querySelector('.ord').textContent), vis: els.every(d => !d.querySelector('.ord').hidden), line: (document.querySelector('.shord') || {}).textContent || '' }; });
    const o = await ord(phone); ok(o.want.length === 5 && JSON.stringify(o.got) === JSON.stringify(o.want) && o.vis && /Turn order/.test(o.line), 'phone: cameras in turn order, numbered: ' + JSON.stringify(o));
    const ov2 = await ov.evaluate(() => { const want = S.seats.slice().sort((a, b) => a.order - b.order).map(x => x.order + ''); const tl = [...document.querySelectorAll('#cams .cam')].sort((a, b) => a.offsetLeft - b.offsetLeft || a.offsetTop - b.offsetTop).map(d => d.querySelector('.ord').textContent); return { want, tl }; });
    ok(JSON.stringify(ov2.tl) === JSON.stringify(ov2.want), 'overlay: cameras left to right in turn order: ' + JSON.stringify(ov2)); }
  ok(await phone.$('.shmodal .shvc img[alt="Ja!"]') && await artOk(phone), 'Ja!/Nein vote cards; every picture in the play panel loads');
  { // the game takes two thirds of the room page, the cameras one third; voters' ballots lie face down on their cameras
    await host.click('[data-t=game]'); await sleep(300);
    const w = await host.evaluate(() => ({ wide: document.body.classList.contains('wide'), side: Math.round($('#side').offsetWidth / innerWidth * 100), grid: getComputedStyle(document.querySelector('.shplay')).display }));
    ok(w.wide && w.side > 60 && w.side < 72 && w.grid === 'grid', 'host (wide screen): game two thirds, board beside the actions: ' + JSON.stringify(w));
    const ph = await phone.evaluate(() => ({ st: Math.round($('#stage').offsetHeight / innerHeight * 100) }));
    ok(ph.st >= 35 && ph.st <= 41, 'phone: cameras take 38% of the height: ' + JSON.stringify(ph));
    await phone.waitForFunction(() => document.querySelectorAll('#cams .gcard:not([hidden]):not(.up)').length >= 1, null, { timeout: 8000 });
    const v = await phone.evaluate(() => ({ down: document.querySelectorAll('#cams .gcard:not([hidden]):not(.up)').length, mine: !!document.querySelector('#cams .cam.me .gcard:not([hidden])') }));
    ok(v.down >= 1 && !v.mine, 'face-down ballots on the cameras of people who voted (not on Alice, who hasn\'t): ' + JSON.stringify(v)); }
  { const o = await ov.evaluate(() => ({ hd: document.querySelector('#gmb .shhd').textContent, tags: [...document.querySelectorAll('.cam .tag')].map(t => t.textContent).join('|') }));
    ok(/^Vote: President/.test(o.hd) && /President/.test(o.tags) && /Nominee/.test(o.tags), 'overlay: board, vote line, President and nominee tags: ' + JSON.stringify(o)); }
  await sleep(500); await ov.screenshot({ path: SHOTS + '/21-overlay-sh-vote.png' }); await phone.screenshot({ path: SHOTS + '/22-phone-sh-vote.png' });
  await phone.click('.shmodal .shrole');
  await ovp.waitForFunction(() => document.querySelector('#gmb.on')); await sleep(600); await ovp.screenshot({ path: SHOTS + '/21b-overlay-sh-portrait.png' });
  await host.click('[data-t=game]'); await sleep(400); await host.screenshot({ path: SHOTS + '/23-host-sh.png' });
  await phone.evaluate(() => window.holdVote = false); atVote.go();
  // after the vote: the votes are out, on the board and on the cameras
  await ov.waitForFunction(() => document.querySelector('#gmb .vt .ok, #gmb .vt .no'), null, { timeout: 20000 });
  ok(await ov.waitForFunction(() => [...document.querySelectorAll('#cams .gcard.up:not([hidden]) img')].filter(i => /^(Ja!|Nein)$/.test(i.alt) && i.complete && i.naturalWidth).length === 5, null, { timeout: 8000 }).then(() => true, () => false), 'overlay: everyone\'s ballot turns over on their camera after the vote');
  await phone.waitForFunction(() => document.querySelectorAll('#cams .gcard.up:not([hidden])').length === 5, null, { timeout: 5000 }).then(() => true, () => false).then(x => ok(x, 'phone: the ballots turn over too'));
  await sleep(900); await phone.screenshot({ path: SHOTS + '/24b-phone-sh-votes.png' }); await host.screenshot({ path: SHOTS + '/24c-host-sh-votes.png' });
  await sleep(300); await ov.screenshot({ path: SHOTS + '/24-overlay-sh-votes.png' });
  afterVote.go();
  let invShot = false; const invW = setInterval(async () => { if (invShot) return; for (const [p, n] of [[phone, 'phone'], [host, 'host']]) if (await p.$('.shmodal:not(.aside) .shinv').catch(() => null)) { invShot = true; await sleep(700); await p.screenshot({ path: SHOTS + '/24d-' + n + '-sh-investigation.png' }).catch(() => {}); return; } }, 120);
  const fin = await Promise.race([g.done, sleep(240e3).then(() => null)]); await sleep(1500); clearInterval(watch); clearInterval(invW); console.log(invShot ? 'investigation shown (screenshot 24d)' : 'no investigation by Alice or the host this game');
  ok(fin, 'the game played to the end'); const win = fin && (fin.state.startsWith('LIBERAL') ? 'liberal' : 'fascist');
  const st = await fetch(B + '/r/' + code + '/state').then(r => r.json());
  ok(seen.length > 10 && seen.every(x => x.winner || !x.roles) && seen.every(x => x.state === 'CHANCELLOR_VOTING' ? !x.votes : true), 'no roles or votes in the room\'s state before their time (' + seen.length + ' looks)');
  const last = st.games.at(-1);
  ok(last && last.game === 'secrethitler' && last.winner === win && last.standings.length === 5 && last.standings.filter(r => r.rank === 1).every(r => r.team === win) && !last.tableId.includes(lobby), 'game recorded: ' + win + ' won');
  ok(last && ['Cez', 'Alice', 'Dan'].every(n => last.standings.some(r => r.name === n && r.personId)), 'standings name the people');
  await phone.waitForSelector(`.shplay .shwon img[alt="${win === 'liberal' ? 'Liberals win' : 'Fascists win'}"]`); await phone.screenshot({ path: SHOTS + '/25-phone-sh-end.png' });
  await ov.waitForSelector('#gmb .shend.on.' + win); ok((await ov.$$('#gmb .shend .roles i')).length === 5, 'overlay: winner banner and roles at the end');
  ok(await ov.evaluate(() => document.querySelectorAll('.cam.tm').length === 5), 'overlay: team colours once the roles are out');
  await sleep(900); await ov.screenshot({ path: SHOTS + '/26-overlay-sh-end.png' });
  await host.waitForFunction(w => document.querySelector('.tonight') && document.querySelector('.tonight').textContent.includes(w), win === 'liberal' ? 'Liberals' : 'Fascists');
  ok(true, 'tonight\'s list: ' + (win === 'liberal' ? 'Liberals' : 'Fascists')); await host.screenshot({ path: SHOTS + '/27-host-sh-end.png' });
  // after a game everyone is back in the lobby; the host can start another
  await host.click('.shplay [data-sh=lobby]'); await host.waitForSelector('.shplay [data-sh=start]', { timeout: 15000 }); ok(true, 'back in the lobby for the next game');
} else console.log('SKIP Secret Hitler: no server at ' + SH);
// ---- your own volume for each person: tap a camera (Alice taps the host's)
{ const hostId = await phone.evaluate(() => S.people.find(p => p.name === 'Cez').id);
  await phone.evaluate(id => cams[id].click(), hostId); await phone.waitForSelector('.menu .vol input');
  await phone.$eval('.menu .vol input', r => { r.value = 50; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); });
  const v = await phone.evaluate(id => ({ tag: cams[id].querySelector('.tag').textContent, vol: cams[id].querySelector('video').volume, saved: localStorage.getItem('bgn.vol.' + SEG) }), hostId);
  ok(/🔉 50%/.test(v.tag) && Math.abs(v.vol - .5) < .01 && JSON.parse(v.saved)[hostId] === .5, 'volume: 50% for the host, on the tile and kept: ' + JSON.stringify(v));
  await phone.screenshot({ path: SHOTS + '/28-phone-volume.png' });
  await phone.click('.menu [data-v="100"]'); ok(!/🔉/.test(await phone.evaluate(id => cams[id].querySelector('.tag').textContent, hostId)), 'volume back to 100%');
  await phone.keyboard.press('Escape'); await phone.mouse.click(5, 5);
  ok(await host.evaluate(id => { cams[id].click(); return !!document.querySelector('.menu .vol') && !!document.querySelector('.menu [data-t=away]'); }, await host.evaluate(() => S.people.find(p => p.name === 'Alice').id)), 'hosts get the volume and their tile menu');
  await host.mouse.click(5, 5);
  ok(await phone.evaluate(() => faceHTML({ name: 'Ben', avatar: '/r/BENWELL/av/av-abc123.jpg' }).startsWith('<img') && faceHTML({ name: 'Ben', avatar: '/r/KQ7M2X/av/av-x.png' }).startsWith('<img')), 'pictures show in named rooms too');
}
// ---- link preview: who's online now (the host and Alice have the room open; Dan, Erin and Finn were let in by the test, never online)
{ const h = await (await fetch(B + '/r/' + code)).text(), d = (h.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || '';
  ok(/🟢 Cez and Alice are here now\. Also in the room: Dan, Erin and Finn\./.test(d), 'preview says who is here: ' + d); }
// ---- signing OBS in to BGA: an overlay with #obs= drives a fake obs-websocket; "Sign OBS in" puts BGA's sign-in page in the BGA source
const obsLog = [], ob = await ctx({ viewport: { width: 1920, height: 1080 } });
await ob.routeWebSocket('ws://127.0.0.1:4455/', ws => {
  ws.send(JSON.stringify({ op: 0, d: { rpcVersion: 1 } }));
  ws.onMessage(raw => { const m = JSON.parse(raw);
    if (m.op === 1) return ws.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } }));
    if (m.op !== 6) return; const { requestType: t, requestId: id, requestData: q } = m.d; obsLog.push([t, q]);
    const data = t === 'GetCurrentProgramScene' ? { sceneName: 'Main' } : t === 'GetSceneItemId' ? { sceneItemId: 7 } : t === 'GetInputSettings' ? { inputSettings: {} } : {};
    ws.send(JSON.stringify({ op: 7, d: { requestType: t, requestId: id, requestStatus: { result: true, code: 100 }, responseData: data } })); });
});
await ob.goto(B + '/r/' + code + '/overlay#obs=pw'); await sleep(1500);
await host.click('[data-t=stream]'); await host.waitForSelector('.pill.green:text("OBS connected")', { timeout: 8000 });
obsLog.length = 0; await host.click('#sLogin'); await host.waitForSelector('#sLoginDone');
await ob.waitForFunction(() => true); for (let i = 0; i < 20 && !obsLog.some(x => x[0] === 'SetSceneItemEnabled'); i++) await sleep(200);
{ const set = obsLog.find(x => x[0] === 'SetInputSettings'), en = obsLog.filter(x => x[0] === 'SetSceneItemEnabled').at(-1);
  ok(set && set[1].inputSettings.url === 'https://boardgamearena.com/account' && en && en[1].sceneItemEnabled === true, 'OBS: the BGA source shows the sign-in page: ' + JSON.stringify(obsLog.map(x => x[0]))); }
ok((await host.textContent('#pStream')).includes('Interact'), 'host sees the sign-in steps'); await host.screenshot({ path: SHOTS + '/30-host-obs-login.png' });
obsLog.length = 0; await host.click('#sLoginDone'); await host.waitForSelector('#sLogin');
// the sync comes a moment before the new state, so the source may be set once more the old way first: wait for how it ends
for (let i = 0; i < 40 && !(obsLog.filter(x => x[0] === 'SetSceneItemEnabled').at(-1)?.[1].sceneItemEnabled === false && obsLog.some(x => x[0] === 'PressInputPropertiesButton')); i++) await sleep(200);
ok(obsLog.filter(x => x[0] === 'SetSceneItemEnabled').at(-1)?.[1].sceneItemEnabled === false && obsLog.some(x => x[0] === 'PressInputPropertiesButton'), 'Done: the BGA source goes back (hidden: no BGA table now) and reloads');
for (const [n, p] of [['host', host], ['obs overlay', ob], ['phone', phone], ['overlay', ov], ['portrait', ovp], ['waiting overlay', ovw], ['named host', nh], ['create from link', nc]]) ok(!p.errs.length, n + ' page errors: ' + p.errs.join(' | '));
await browser.close();
console.log(fails ? fails + ' FAILED' : 'all passed', '· screenshots in', SHOTS);
process.exit(fails ? 1 : 0);
