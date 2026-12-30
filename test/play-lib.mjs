// Helpers for testing games played in the room (docs/GAMES.md). A room with players over the API, their live events, and (shots) real pages.
//   const r = await room(['Ann', 'Bob', 'Cat']); await r.open('wavelength'); await r.join(); await r.move(0, 'start');
//   r.my(1) = player 1's private part, r.pub() = the public state, r.stream() = what the overlay got for viewers, r.seen = every byte a page without a key got
//   const s = await shots(r); await s.page(1, {phone: true}); await s.overlay(); await s.snap('name'); await s.close();
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { spawn } from 'child_process'; import os from 'os';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..');
export const sleep = ms => new Promise(r => setTimeout(r, ms));
let B = process.env.APP || '';
// its own server on a free port (below 32768: above it the system gives ports to browsers) with its own data folder, unless APP names one. Returns stop(). restart() keeps the data.
export async function server(env = {}) {
  if (process.env.APP) return { stop() {}, base: B };
  const port = 10000 + Math.floor(Math.random() * 20000), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bgn-play-')); B = 'http://127.0.0.1:' + port; let p;
  const go = async () => {
    p = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: port, HOST: '127.0.0.1', DATA_DIR: dir, MAX_ROOMS_PER_IP: '100', BREAK_DELAY: '600', BGA_USERNAME: '', BGA_PASSWORD: '', ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
    for (let i = 0; i < 250; i++) { try { if ((await fetch(B + '/health')).ok) return; } catch {} await sleep(100); } throw new Error('server did not start');
  };
  const kill = () => new Promise(r => { p.once('exit', r); p.kill('SIGTERM'); });
  await go(); process.on('exit', () => { try { p.kill(); } catch {} });
  return { base: B, dir, async restart() { await kill(); await go(); }, async stop() { await kill(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
let ipN = 0; const post = async (u, b, ip) => { const r = await fetch(B + u, { method: 'POST', headers: { 'X-Forwarded-For': ip || '10.0.0.1' }, body: JSON.stringify(b) }); return { code: r.status, ...(await r.json().catch(() => ({}))) }; };
function events(url, on) { // a small EventSource
  const ac = new AbortController(); (async () => { const r = await fetch(B + url, { signal: ac.signal }), d = new TextDecoder(); let buf = '';
    for await (const c of r.body) { buf += d.decode(c, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const m = buf.slice(0, i); buf = buf.slice(i + 2); const ev = /^event: (.*)$/m.exec(m), da = /^data: (.*)$/m.exec(m); if (ev && da) on(ev[1], JSON.parse(da[1]), m); } } })().catch(() => {}); return () => ac.abort();
}
export async function room(names) {
  const h = await post('/rooms', { name: 'Test night', hostName: names[0] }, '10.1.0.' + (++ipN)), code = h.slug, U = '/r/' + code, people = [{ id: h.id, key: h.key, name: names[0] }];
  if (!h.key) throw new Error('no room: ' + JSON.stringify(h));
  for (const n of names.slice(1)) { const j = await post(U + '/join', { name: n }, '10.2.' + ipN + '.' + people.length); const a = await post(U + '/host', { key: h.key, action: 'admit', id: j.id }); if (a.error) throw new Error(a.error); people.push({ id: j.id, key: j.key, name: n }); }
  const R = { code, base: B, people, seen: '', lives: [] }, box = people.map(() => ({})), st = {}, stops = [];
  const listen = () => { people.forEach((p, i) => stops.push(events(`${U}/events?k=${p.key}&back=1`, (ev, d) => { if (ev === 'state') box[i] = { S: d, my: d.my || null }; if (ev === 'my') box[i].my = d; if (ev === 'live') R.lives.push([i, d]); })));
    stops.push(events(`${U}/events?overlay=1`, (ev, d) => { if (ev === 'state') st.my = d.my || null; if (ev === 'my') st.my = d; }), events(`${U}/events`, (ev, d, raw) => { R.seen += raw; })); };
  listen(); await sleep(150);
  return Object.assign(R, { U, listen, host: (action, extra) => post(U + '/host', { key: h.key, action, ...extra }), open: kind => post(U + '/host', { key: h.key, action: 'playNew', kind }),
    async move(who, move, args) { const p = typeof who === 'number' ? people[who] : people.find(x => x.id === who || x.name === who), r = await post(U + '/act', { key: p.key, action: 'play', move, ...args }); await sleep(50); return r.error || null; }, // the error, or null
    async join() { for (let i = 1; i < people.length; i++) await R.move(i, 'join'); }, my: who => box[typeof who === 'number' ? who : people.findIndex(x => x.id === who || x.name === who)].my, stream: () => st.my,
    pub: async () => (await fetch(B + U + '/state')).json(), close() { stops.splice(0).forEach(f => f()); } });
}
// real pages in Chromium with the test video SDK. SHOTS = folder for the pictures.
export async function shots(R) {
  const require = createRequire(import.meta.url), { chromium, devices } = require('playwright'), dir = process.env.SHOTS || path.join(os.tmpdir(), 'bgn-shots'); fs.mkdirSync(dir, { recursive: true });
  const stub = fs.readFileSync(path.join(HERE, 'sdk-stub.js'), 'utf8'), br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }), pages = [], errors = [];
  const ctx = async (name, opts) => { const c = await br.newContext({ permissions: ['camera', 'microphone'], ...opts }); if (!process.env.TOURS) await c.addInitScript(() => localStorage.setItem('bgn.tours', JSON.stringify(Object.fromEntries('articulate cheesethief thatsnotahat fakeartist huesclues insider justone liarsdice nmj onenight secrethitler skull spyfall tworooms wavelength werewords'.split(' ').map(k => [k, 1]))))); await c.route(/cdn\.jsdelivr\.net/, r => r.fulfill({ contentType: 'application/javascript', body: r.request().url().includes('vdoninja-sdk') ? stub : '' })); const p = await c.newPage(); p.on('pageerror', e => errors.push(name + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(name + ': ' + m.text()); }); pages.push([name, p]); return p; };
  await R.host('scene', { scene: 'game' });
  return { errors, dir,
    async page(i, o = {}) { const w = R.people[i], p = await ctx(w.name, o.phone ? devices['iPhone 13'] : { viewport: { width: 1400, height: 860 } }); if (o.before) await o.before(p); await p.goto(`${R.base}/r/${R.code}#k=${w.key}`); await p.click('#wGo'); await p.click('#sGo'); await p.waitForSelector('#pGame .gkp'); return p; },
    async overlay(o = {}) { const p = await ctx(o.portrait ? 'overlay-portrait' : 'overlay', { viewport: o.portrait ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 } }); await p.goto(`${R.base}/r/${R.code}/overlay${o.portrait ? '/portrait' : ''}`); await sleep(500); return p; },
    async snap(name) { for (const [n, p] of pages) await p.screenshot({ path: path.join(dir, `${name}-${n}.png`) }); }, async close() { await br.close(); } };
}
