// Board Game Arena spectator watcher: reads only what an anonymous spectator can see, like the BGA Discord turn bot.
// - Table info (status, players, final standings): the public tableinfos endpoint, polled. Works without a login.
// - Whose turn it is: the game page's bootstrap (spectator credentials, websocket endpoint, current game state), then BGA's
//   Centrifugo websocket on /table/t<ID> (gameStateChange / gameStateMultipleActiveUpdate). If the websocket drops, the game
//   page is polled instead. BGA sends anonymous visitors of a game page to its login page from some networks; then live
//   turns are off (info.turns = 'off') and everything else still works. BGA_COOKIE (optional, the Cookie header of a
//   separate BGA account that never plays) lets the server load game pages as that spectator.
// - Signing in: since December 2026 BGA shows nothing to visitors who aren't signed in. With BGA_USERNAME and BGA_PASSWORD (a
//   separate BGA account that never plays, like the Discord bot's) the server signs in the way BGA's own form does
//   (/account → requestToken → POST /account/auth/loginUserWithPassword.html) and every watcher shares that one session; it signs
//   in again whenever BGA sends a request to its sign-in page (an expired session). Failed sign-ins wait 1 minute, doubling up to
//   an hour, so a wrong password never hammers BGA or locks the account. The password is never logged or sent anywhere else.
// One watcher per table id, shared by every room watching it. Env: BGA_BASE, BGA_INFO_BASE, BGA_COOKIE, BGA_USERNAME,
// BGA_PASSWORD (tests point the bases at a fake server).
const BASE = (process.env.BGA_BASE || 'https://boardgamearena.com').replace(/\/+$/, '');
const INFO_BASE = (process.env.BGA_INFO_BASE || BASE.replace('://boardgamearena.com', '://en.boardgamearena.com')).replace(/\/+$/, '');
const COOKIE = process.env.BGA_COOKIE || '';
const ACCT = { user: String(process.env.BGA_USERNAME || '').trim(), pass: String(process.env.BGA_PASSWORD || '') };
const hasAcct = () => !!(ACCT.user && ACCT.pass);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36';
const K = +process.env.BGA_POLL_SCALE || 1; // tests speed the timers up
const POLL = { recruiting: 15e3 * K, playing: 45e3 * K, loading: 20e3 * K, error: 60e3 * K };

// ---- links: table ids from anything BGA uses (table?table=, tableview?table=, /11/carcassonne?table=, #table_id=, /table/123),
// bga.li short links are resolved by following their redirect
function parseLink(s) {
  s = String(s || '').trim(); if (!s) return null;
  if (/^\d{4,}$/.test(s)) return { id: s };
  let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (host === 'bga.li' || host.endsWith('.bga.li')) return { short: u.href };
  if (!(host === 'boardgamearena.com' || host.endsWith('.boardgamearena.com'))) return null;
  const all = u.pathname + u.search + u.hash;
  const m = all.match(/[?&#;]table(?:_?id)?=(\d{4,})/i) || u.pathname.match(/\/(?:t|table)\/(\d{4,})/i);
  if (!m) return null;
  const g = u.pathname.match(/^\/(\d+)\/([a-z0-9_]+)\/?$/);
  return g ? { id: m[1], server: g[1], game: g[2] } : { id: m[1] };
}
// the links in pasted text, whole text first ("Play Celestia for free with me: https://bga.li/t/966194000" → the bga.li link)
function linksIn(text) {
  const s = String(text || '').trim(), out = s ? [s] : [];
  for (let t of s.split(/\s+/)) {
    t = t.replace(/^[(<\["'“‘]+/, '').replace(/[)>\]"'”’.,;:!?]+$/, '');
    if (t && t !== s && /^(https?:\/\/)?[\w-]+(\.[\w-]+)+\/\S*/i.test(t) && !out.includes(t)) out.push(t);
  }
  return out;
}
async function resolveLink(s) {
  const p = parseLink(s); if (!p || !p.short) return p;
  try {
    let u = p.short;
    for (let i = 0; i < 5; i++) {
      const r = await fetch(u, { redirect: 'manual', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      const loc = r.headers.get('location'); if (!loc) break;
      u = new URL(loc, u).href; const q = parseLink(u); if (q && q.id) return q;
    }
  } catch {}
  const t = p.short.match(/^https?:\/\/[^/]+\/t\/(\d{4,})(?:[/?#]|$)/i); // bga.li/t/<table id> (it redirects to table?table=<the same id>)
  return t ? { id: t[1] } : null;
}
const box = game => game && /^[a-z0-9_]+$/.test(game) ? `https://x.boardgamearena.net/data/gamemedia/${game}/box/en.png` : '';
const tableUrl = id => `${BASE}/table?table=${id}`;
const spectUrl = i => i && i.server && i.game ? `${BASE}/${i.server}/${i.game}?table=${i.id}` : i ? tableUrl(i.id) : '';
const statusOf = s => ['open', 'new', 'pending', 'setup', 'asyncinit', 'init'].includes(s) ? 'recruiting'
  : ['play', 'asyncplay'].includes(s) ? 'playing' : ['finished', 'archive', 'end'].includes(s) ? 'finished' : 'loading';

// ---- HTTP with a cookie jar (BGA needs the session cookie it sets on the first page for the XHR endpoint)
// Plain node:http(s), not fetch: fetch always adds "Sec-Fetch-Mode: cors", which no browser sends when it opens a page, and
// BGA sent our game-page requests to its login page while the Discord bot (Python requests: no Sec-Fetch headers) got the
// spectator page from the same server. The headers below are the bot's, in its order. HTTPS_PROXY is honoured (CONNECT).
const http_ = require('http'), https_ = require('https'), zlib = require('zlib'), net = require('net');
function tunnel(host, port) {
  const px = process.env.HTTPS_PROXY || process.env.https_proxy; if (!px) return null;
  const no = (process.env.NO_PROXY || process.env.no_proxy || '').split(',').map(x => x.trim().replace(/^\./, '')).filter(Boolean);
  if (no.some(n => n === '*' || host === n || host.endsWith('.' + n))) return null;
  const pu = new URL(px);
  return new Promise((ok, bad) => {
    const auth = pu.username ? { 'Proxy-Authorization': 'Basic ' + Buffer.from(decodeURIComponent(pu.username) + ':' + decodeURIComponent(pu.password)).toString('base64') } : {};
    const q = (pu.protocol === 'https:' ? https_ : http_).request({ host: pu.hostname, port: pu.port || (pu.protocol === 'https:' ? 443 : 80), method: 'CONNECT', path: host + ':' + port, headers: { Host: host + ':' + port, ...auth } });
    q.on('connect', (r, sock) => r.statusCode === 200 ? ok(sock) : (sock.destroy(), bad(new Error('proxy ' + r.statusCode))));
    q.on('error', bad); q.setTimeout(15000, () => q.destroy(new Error('proxy timeout'))); q.end();
  });
}
async function request(u, headers, method = 'GET', data = null) {
  const url = new URL(u), sec = url.protocol === 'https:', port = +url.port || (sec ? 443 : 80);
  const sock = sec ? await tunnel(url.hostname, port) : null;
  return new Promise((ok, bad) => {
    const q = (sec ? https_ : http_).request({ host: url.hostname, port, path: url.pathname + url.search, method, headers, servername: url.hostname, ...(sock ? { socket: sock, agent: false } : {}) }, r => {
      const enc = String(r.headers['content-encoding'] || '').toLowerCase();
      const body = enc === 'gzip' ? r.pipe(zlib.createGunzip()) : enc === 'deflate' ? r.pipe(zlib.createInflate()) : enc === 'br' ? r.pipe(zlib.createBrotliDecompress()) : r;
      const parts = []; body.on('data', c => parts.push(c)); body.on('error', bad);
      body.on('end', () => { const buf = Buffer.concat(parts).toString('utf8'); ok({ status: r.statusCode, headers: r.headers, text: async () => buf, json: async () => JSON.parse(buf) }); });
    });
    q.on('error', bad); q.setTimeout(15000, () => q.destroy(new Error('timeout'))); q.end(data || undefined);
  });
}
const sharedJar = {}; // the signed-in session, shared by every watcher
function client() {
  const jar = hasAcct() ? sharedJar : {};
  const ck = () => [COOKIE, ...Object.entries(jar).map(([k, v]) => k + '=' + v)].filter(Boolean).join('; ');
  const take = r => { let sc = r.headers['set-cookie'] || []; if (!Array.isArray(sc)) sc = [sc]; for (const c of sc) { const kv = String(c).split(';')[0], i = kv.indexOf('='); if (i > 0) jar[kv.slice(0, i).trim()] = kv.slice(i + 1); } };
  async function get(u, h = {}) {
    for (let i = 0; i < 6; i++) {
      const host = new URL(u).host, c = ck();
      const r = await request(u, { Host: host, 'User-Agent': UA, 'Accept-Encoding': 'gzip, deflate', Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        Connection: 'close', 'Accept-Language': 'en,en-US;q=0.9,fr;q=0.8,fr-FR;q=0.7', 'Cache-Control': 'no-cache', Pragma: 'no-cache', ...(c ? { Cookie: c } : {}), ...h });
      take(r);
      const loc = r.status >= 300 && r.status < 400 && r.headers.location;
      if (loc) { u = new URL(loc, u).href; continue; }
      r.finalUrl = u; return r;
    }
    throw new Error('too many redirects');
  }
  async function post(u, data, h = {}) {
    const c = ck(), r = await request(u, { Host: new URL(u).host, 'User-Agent': UA, 'Accept-Encoding': 'gzip, deflate', Connection: 'close', 'Accept-Language': 'en,en-US;q=0.9',
      'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(data), ...(c ? { Cookie: c } : {}), ...h }, 'POST', data);
    take(r); r.finalUrl = u; return r;
  }
  return { get, post, jar };
}
const isWall = u => /\/account|\/welcome|\/login/.test(new URL(u).pathname);

// ---- signing in with the server's BGA account (one session for every watcher)
const acct = { as: '', error: '', at: 0, fails: 0, next: 0, gen: 0, p: null };
function signIn() {
  if (!hasAcct()) return Promise.resolve(false);
  if (acct.p) return acct.p; // a sign-in is already under way: wait for it
  if (acct.as && Date.now() - acct.at < 60e3 * K) return Promise.resolve(true); // just signed in: whatever this is, signing in again won't help
  if (Date.now() < acct.next) return Promise.resolve(false); // failed a moment ago: wait before trying again
  acct.p = (async () => {
    const h = client();
    try {
      const pg = await h.get(`${INFO_BASE}/account`), tok = ((await pg.text()).match(/requestToken:\s*'([0-9a-fA-F]+)'/) || [])[1];
      if (!tok) throw new Error('BGA\'s sign-in page had no request token');
      const r = await h.post(`${new URL(pg.finalUrl).origin}/account/auth/loginUserWithPassword.html`,
        new URLSearchParams({ username: ACCT.user, password: ACCT.pass, remember_me: 'true', request_token: tok }).toString(),
        { 'X-Request-Token': tok, 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' });
      const j = await r.json().catch(() => null), d = j && j.data;
      if (!(d && d.success)) throw new Error(String((d && d.message) || (j && j.error) || 'BGA said no (HTTP ' + r.status + ')').slice(0, 200));
      Object.assign(acct, { as: String(d.username || ACCT.user), error: '', fails: 0, at: Date.now(), gen: acct.gen + 1 });
      console.log(`bga: signed in as ${acct.as}`); return true;
    } catch (e) {
      acct.as = ''; acct.error = String(e.message || e); acct.fails++; acct.next = Date.now() + Math.min(60e3 * 2 ** (acct.fails - 1), 3600e3) * K;
      console.log(`bga: signing in as ${ACCT.user} failed: ${acct.error} (next try in ${Math.round((acct.next - Date.now()) / 1000)} s)`); return false;
    } finally { acct.p = null; }
  })();
  return acct.p;
}
// what the operator sees (/admin): never the password
const account = () => ({ configured: hasAcct(), user: ACCT.user, as: acct.as, error: acct.error, at: acct.at, retry: acct.next > Date.now() ? acct.next : 0 });
if (hasAcct()) setTimeout(signIn, 500);

// ---- parsing (patterns from the bot's client)
function parseInfo(d) {
  const players = Object.entries(d.players || {}).map(([id, p]) => ({ id: String(p.id || id), name: String(p.fullname || p.name || ''), order: +p.table_order || 0 }))
    .sort((a, b) => a.order - b.order);
  const res = d.result && Array.isArray(d.result.player) ? d.result.player : [];
  const result = res.map(p => ({ id: String(p.player_id || p.id), name: String(p.name || ''), rank: +p.gamerank || 0, score: p.score === undefined || p.score === null ? '' : String(p.score) }))
    .sort((a, b) => (a.rank || 99) - (b.rank || 99));
  return { status: statusOf(String(d.status || '')), raw: String(d.status || ''), game: String(d.game_name || ''), gameName: String(d.game_display_name || d.game_name_display || ''),
    server: d.gameserver ? String(d.gameserver) : '', players, result: result.length ? result : null, cancelled: !!+d.cancelled };
}
function parsePage(html) {
  const cs = html.match(/gameui\.completesetup\(\s*"([^"]+)"\s*,\s*"([^"]*)"\s*,\s*(\d+)\s*,\s*(-?\d+)\s*,\s*(?:\/\*archivemask_begin\*\/)?"([0-9a-fA-F]{32,64})"/);
  const nm = html.match(/gameui\.current_player_name\s*=\s*"([^"]+)"/);
  if (!cs || !nm) return null;
  const ws = (html.match(/"transport"\s*:\s*"websocket"\s*,\s*"endpoint"\s*:\s*"(wss[^"]+)"/) || [])[1];
  return { game: cs[1], label: cs[2], user: cs[4], name: nm[1], cred: cs[5], ws: ws ? ws.replace(/\\\//g, '/') : '', active: activeFromPage(html) };
}
// The table page (table?table=ID, where tableview leads) also carries what the turn websocket needs for the visitor viewing it:
// user_infos {id, fullname}, centrifuge_cred and the websocket endpoints. Anonymous visitors get it even when BGA sends them from
// the game page to its login page, so it's the fallback: it has no game state, so whose turn it is shows from the next move on.
function parseTablePage(html) {
  const u = html.match(/"user_infos"\s*:\s*\{\s*"id"\s*:\s*"?(-?\d+)"?\s*,\s*"fullname"\s*:\s*"([^"]+)"/);
  const cred = (html.match(/"centrifuge_cred"\s*:\s*"([0-9a-fA-F]{16,})"/) || [])[1], alt = (html.match(/"centrifuge_username_cred"\s*:\s*"([0-9a-fA-F]{16,})"/) || [])[1];
  const ws = (html.match(/"transport"\s*:\s*"websocket"\s*,\s*"endpoint"\s*:\s*"(wss[^"]+)"/) || [])[1];
  if (!u || !cred || !ws) return null;
  return { user: u[1], name: u[2], cred, alt: alt || '', ws: ws.replace(/\\\//g, '/'), active: null, table: true };
}
function activeFromPage(html) {
  const gs = html.match(/"gamestate":\{"id":"?(\d+)"?.*?"active_player":"?(\d+)"?/s); if (!gs) return null;
  const block = (html.match(/"gamestates":\{(.*?)\},"notifications"/s) || [])[1] || '';
  const type = ((block.match(new RegExp('"' + gs[1] + '":\\{.*?"type":"([^"]+)"', 's')) || [])[1]) || '';
  if (type === 'multipleactiveplayer') { const m = html.match(/"multiactive"\s*:\s*\[([^\]]*)\]/); return m ? (m[1].match(/\d+/g) || []) : []; }
  if (type === 'game') return [];
  return [gs[2]];
}

// ---- watchers
const watchers = new Map();
function watch(id, cb) {
  id = String(id); let w = watchers.get(id);
  if (!w) { w = makeWatcher(id); watchers.set(id, w); }
  w.subs.add(cb); setTimeout(() => cb(w.info), 0);
  return () => { w.subs.delete(cb); if (!w.subs.size) { w.stop(); watchers.delete(id); } };
}
function makeWatcher(id) {
  const info = { id, status: 'loading', game: '', gameName: '', server: '', players: [], result: null, active: null, turns: 'waiting', note: '', error: '' };
  const subs = new Set(); let http = client(), token = '', tokGen = -1, pollT = null, stopped = false, ws = null, wsTry = 0, pageT = null, sig = '', fails = 0, loginLogged = false;
  const emit = () => { const s = JSON.stringify(info); if (s === sig) return; sig = s; for (const f of subs) try { f(info); } catch (e) { console.error('bga watcher callback', e); } };
  // a page BGA sends to its sign-in page: sign in (or again, if the session expired) and ask once more
  async function getIn(u, h) {
    let r = await http.get(u, h);
    if (isWall(r.finalUrl) && !isWall(u) && hasAcct() && await signIn()) { token = ''; r = await http.get(u, h); }
    return r;
  }
  async function fetchInfo(again) {
    if (tokGen !== acct.gen) { token = ''; tokGen = acct.gen; } // a new session needs a new request token
    if (!token) {
      const html = await (await getIn(`${INFO_BASE}/tableview?table=${id}`)).text();
      token = (html.match(/requestToken:\s*'([0-9a-fA-F]+)'/) || [])[1] || '';
      if (!token) throw new Error('BGA did not answer as expected');
    }
    const r = await http.get(`${INFO_BASE}/table/table/tableinfos.html?id=${id}&nosuggest=true&table=${id}&noerrortracking=true&dojo.preventCache=${Date.now()}`,
      { 'X-Requested-With': 'XMLHttpRequest', 'X-Request-Token': token, Accept: 'application/json' });
    const j = await r.json().catch(() => null);
    if (!j || +j.status !== 1) {
      token = ''; http = client();
      if (!again && hasAcct() && await signIn()) return fetchInfo(true); // signed out (expired session): sign in and ask again
      throw new Error(hasAcct() && acct.error ? 'BGA sign-in failed: ' + acct.error : (j && j.error) || 'BGA table info unavailable');
    }
    return j.data || {};
  }
  async function poll() {
    if (stopped) return;
    try {
      const d = await fetchInfo(); fails = 0;
      if (!d.id) { info.status = 'gone'; info.error = 'No table with this number on BGA'; info.active = null; emit(); stopWs(); return; } // unknown or deleted table
      const p = parseInfo(d), was = info.status;
      Object.assign(info, { status: p.status, game: p.game || info.game, gameName: p.gameName || info.gameName, server: p.server || info.server, players: p.players.length ? p.players : info.players, result: p.result || info.result, error: '' });
      if (p.cancelled && p.status === 'finished') info.cancelled = true;
      if (info.status === 'finished') { info.active = []; stopWs(); info.turns = 'done'; }
      else if (info.status === 'playing' && !ws && !pageT && info.turns !== 'off') startTurns();
      emit();
      if (was !== info.status && info.status === 'finished') return; // done: nothing more will change
    } catch (e) { fails++; info.error = fails > 2 ? String(e.message || e) : info.error; emit(); }
    if (stopped || info.status === 'finished' || info.status === 'gone') return;
    clearTimeout(pollT); pollT = setTimeout(poll, info.status === 'playing' && info.turns === 'live' ? 90e3 * K : (POLL[info.status] || POLL.error) * (fails > 3 ? 2 : 1));
  }
  // live turns: load the game page as a spectator, take the current state from it, then follow the websocket
  async function loadPage() {
    if (!info.server || !info.game) await poll();
    const r = await getIn(`${INFO_BASE}/${info.server}/${info.game}?table=${id}`); const html = await r.text(); // same host and session as tableview, like the bot
    if (/\/account|\/welcome|\/login/.test(new URL(r.finalUrl).pathname)) {
      // the login wall: the table page still has the visitor's websocket credentials
      const t = await http.get(`${INFO_BASE}/table?table=${id}`), tb = !/\/account|\/welcome|\/login/.test(new URL(t.finalUrl).pathname) && parseTablePage(await t.text());
      if (!loginLogged) { loginLogged = true; console.log(`bga ${id}: game page sent to ${new URL(r.finalUrl).pathname} (login wall); ${tb ? 'following turns with the table page\'s visitor credentials' : 'the table page has no visitor credentials either'}`); }
      if (tb) return tb;
      const e = new Error('login'); e.login = true; throw e;
    }
    const b = parsePage(html); if (!b) throw new Error('This table has no spectator view (spectators may be off)');
    return b;
  }
  async function startTurns() {
    if (stopped || info.status === 'finished') return;
    info.turns = 'connecting'; emit();
    let b;
    try { b = await loadPage(); }
    catch (e) {
      if (e.login) return loginWall();
      info.turns = 'retry'; info.note = String(e.message || e); emit(); pageT = setTimeout(() => { pageT = null; startTurns(); }, 60e3 * K); return;
    }
    info.note = b.table && !info.active ? 'Whose turn it is shows from the next move on.' : ''; if (b.active) info.active = b.active; emit();
    if (typeof WebSocket !== 'function' || !b.ws) return pagePoll();
    connect(b);
  }
  function connect(b) {
    if (stopped) return;
    let open = false;
    try { ws = new WebSocket(process.env.BGA_WS || b.ws, { headers: { Origin: INFO_BASE, 'User-Agent': UA } }); } catch { ws = null; return pagePoll(); }
    const sock = ws, send = o => { try { sock.send(JSON.stringify(o) + '\n'); } catch {} };
    sock.onopen = () => {
      open = true; wsTry = 0; info.turns = 'live'; emit();
      send({ id: 1, connect: { data: { user_id: b.user, username: b.name, credentials: b.cred }, name: 'js' } });
      [[2, 'bgamsg'], [3, '/general/emergency'], [4, '/player/p' + b.user], [5, '/table/t' + id]].forEach(([i, c]) => send({ id: i, subscribe: { channel: c } }));
    };
    sock.onmessage = e => {
      for (const line of String(e.data).split('\n')) {
        const t = line.trim(); if (!t) continue;
        if (t === '{}') { try { sock.send('{}\n'); } catch {} continue; }
        let o; try { o = JSON.parse(t); } catch { continue; }
        if (o.id === 1 && o.error && b.alt && b.cred !== b.alt) { console.log(`bga ${id}: websocket refused the visitor credentials (${JSON.stringify(o.error).slice(0, 120)}), trying the other one`); b.cred = b.alt; ws = null; try { sock.close(); } catch {} return connect(b); }
        if (o.id === 1 && o.error) console.log(`bga ${id}: websocket refused the connection: ${JSON.stringify(o.error).slice(0, 160)}`);
        if (o.push && b.table && info.note) { info.note = ''; }
        const evs = o.push && o.push.pub && o.push.pub.data && o.push.pub.data.data;
        if (Array.isArray(evs)) evs.forEach(onEvent);
      }
    };
    sock.onclose = () => {
      if (ws !== sock) return; ws = null;
      if (stopped || info.status === 'finished') return;
      wsTry++; info.turns = 'retry'; emit();
      if (wsTry > 4) return b.table ? loginWall() : pagePoll(); // keeps failing: read the game page every 30s instead (behind the login wall there's nothing to read)
      pageT = setTimeout(async () => { pageT = null; try { connect(await loadPage()); } catch { startTurns(); } }, Math.min(60e3, 2000 * 2 ** wsTry) * K);
    };
    sock.onerror = () => { if (!open) try { sock.close(); } catch {} };
  }
  function onEvent(ev) {
    const a = ev && ev.args, type = ev && ev.type;
    if (type === 'gameStateChange' && a) {
      if (a.type === 'multipleactiveplayer') info.active = Array.isArray(a.multiactive) ? a.multiactive.map(String) : (info.active || []);
      else if (a.type === 'gameEnd' || a.name === 'gameEnd') { info.active = []; setTimeout(poll, 3000); }
      else if (a.active_player !== undefined && a.active_player !== null && String(a.active_player) !== '0') info.active = [String(a.active_player)];
      else if (a.type === 'game') info.active = [];
      emit();
    } else if (type === 'gameStateMultipleActiveUpdate' && Array.isArray(a)) { info.active = a.map(String); emit(); }
    else if (type === 'tableInfosChanged' || (type === 'simpleNote' && /end of game/i.test(JSON.stringify(a || '')))) setTimeout(poll, 2000);
  }
  // BGA sent the game page to its login page: no live turns for now, try again in 10 minutes (it isn't always the same answer)
  function loginWall() {
    info.turns = 'off'; info.active = null;
    info.note = !hasAcct() ? 'BGA only shows games to signed-in visitors: the server needs a BGA account (BGA_USERNAME and BGA_PASSWORD) to follow turns. Trying again every 10 minutes.'
      : acct.error ? `The server couldn't sign in to BGA as ${ACCT.user} (${acct.error}), so live turns are off for now. Trying again every 10 minutes.`
      : 'BGA won\'t show this game to the server\'s account (spectators may be off), so live turns are off for now. Trying again every 10 minutes.';
    emit();
    clearTimeout(pageT); pageT = setTimeout(() => { pageT = null; if (!stopped && info.status === 'playing' && !ws) startTurns(); }, 600e3 * K);
  }
  function pagePoll() {
    if (stopped || info.status === 'finished') return;
    info.turns = 'polling'; emit();
    const tick = async () => {
      pageT = null; if (stopped || info.status === 'finished') return;
      try { const b = await loadPage(); if (b.active) info.active = b.active; info.turns = 'polling'; emit(); }
      catch (e) { if (e.login) return loginWall(); }
      pageT = setTimeout(tick, 30e3 * K);
    };
    pageT = setTimeout(tick, 30e3 * K);
  }
  function stopWs() { clearTimeout(pageT); pageT = null; if (ws) { const s = ws; ws = null; try { s.close(); } catch {} } }
  poll();
  return { info, subs, refresh: () => { clearTimeout(pollT); poll(); }, stop() { stopped = true; clearTimeout(pollT); stopWs(); } };
}
const refresh = id => { const w = watchers.get(String(id)); if (w) w.refresh(); };

module.exports = { account, signIn, parseLink, linksIn, resolveLink, box, tableUrl, spectUrl, statusOf, parseInfo, parsePage, parseTablePage, activeFromPage, watch, refresh };
