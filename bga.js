// Board Game Arena spectator watcher: reads only what an anonymous spectator can see, like the BGA Discord turn bot.
// - Table info (status, players, final standings): the public tableinfos endpoint, polled. Works without a login.
// - Whose turn it is: the game page's bootstrap (spectator credentials, websocket endpoint, current game state), then BGA's
//   Centrifugo websocket on /table/t<ID> (gameStateChange / gameStateMultipleActiveUpdate). If the websocket drops, the game
//   page is polled instead. BGA sends anonymous visitors of a game page to its login page from some networks; then live
//   turns are off (info.turns = 'off') and everything else still works. BGA_COOKIE (optional, the Cookie header of a
//   separate BGA account that never plays) lets the server load game pages as that spectator.
// One watcher per table id, shared by every room watching it. Env: BGA_BASE, BGA_INFO_BASE, BGA_COOKIE (tests point the
// bases at a fake server).
const BASE = (process.env.BGA_BASE || 'https://boardgamearena.com').replace(/\/+$/, '');
const INFO_BASE = (process.env.BGA_INFO_BASE || BASE.replace('://boardgamearena.com', '://en.boardgamearena.com')).replace(/\/+$/, '');
const COOKIE = process.env.BGA_COOKIE || '';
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
  return null;
}
const box = game => game && /^[a-z0-9_]+$/.test(game) ? `https://x.boardgamearena.net/data/gamemedia/${game}/box/en.png` : '';
const tableUrl = id => `${BASE}/table?table=${id}`;
const spectUrl = i => i && i.server && i.game ? `${BASE}/${i.server}/${i.game}?table=${i.id}` : i ? tableUrl(i.id) : '';
const statusOf = s => ['open', 'new', 'pending', 'setup', 'asyncinit', 'init'].includes(s) ? 'recruiting'
  : ['play', 'asyncplay'].includes(s) ? 'playing' : ['finished', 'archive', 'end'].includes(s) ? 'finished' : 'loading';

// ---- HTTP with a cookie jar (BGA needs the session cookie it sets on the first page for the XHR endpoint)
function client() {
  const jar = {};
  const ck = () => [COOKIE, ...Object.entries(jar).map(([k, v]) => k + '=' + v)].filter(Boolean).join('; ');
  const take = r => { for (const c of (r.headers.getSetCookie ? r.headers.getSetCookie() : [])) { const kv = c.split(';')[0], i = kv.indexOf('='); if (i > 0) jar[kv.slice(0, i).trim()] = kv.slice(i + 1); } };
  async function get(u, h = {}) {
    for (let i = 0; i < 6; i++) {
      const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'en', 'Cache-Control': 'no-cache', Cookie: ck(), ...h }, redirect: 'manual', signal: AbortSignal.timeout(15000) });
      take(r);
      const loc = r.status >= 300 && r.status < 400 && r.headers.get('location');
      if (loc) { u = new URL(loc, u).href; continue; }
      r.finalUrl = u; return r;
    }
    throw new Error('too many redirects');
  }
  return { get, jar };
}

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
  const subs = new Set(); let http = client(), token = '', pollT = null, stopped = false, ws = null, wsTry = 0, pageT = null, sig = '', fails = 0;
  const emit = () => { const s = JSON.stringify(info); if (s === sig) return; sig = s; for (const f of subs) try { f(info); } catch (e) { console.error('bga watcher callback', e); } };
  async function fetchInfo() {
    if (!token) {
      const html = await (await http.get(`${INFO_BASE}/tableview?table=${id}`)).text();
      token = (html.match(/requestToken:\s*'([0-9a-fA-F]+)'/) || [])[1] || '';
      if (!token) throw new Error('BGA did not answer as expected');
    }
    const r = await http.get(`${INFO_BASE}/table/table/tableinfos.html?id=${id}&nosuggest=true&table=${id}&noerrortracking=true&dojo.preventCache=${Date.now()}`,
      { 'X-Requested-With': 'XMLHttpRequest', 'X-Request-Token': token, Accept: 'application/json' });
    const j = await r.json().catch(() => null);
    if (!j || +j.status !== 1) { token = ''; http = client(); throw new Error((j && j.error) || 'BGA table info unavailable'); }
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
    const r = await http.get(spectUrl(info)); const html = await r.text();
    if (/\/account|\/welcome|\/login/.test(new URL(r.finalUrl).pathname)) { const e = new Error('login'); e.login = true; throw e; }
    const b = parsePage(html); if (!b) throw new Error('This table has no spectator view (spectators may be off)');
    return b;
  }
  async function startTurns() {
    if (stopped || info.status === 'finished') return;
    info.turns = 'connecting'; emit();
    let b;
    try { b = await loadPage(); }
    catch (e) {
      if (e.login) { info.turns = 'off'; info.note = 'BGA asks this server to log in before it can watch the game, so live turns are off.'; info.active = null; emit(); return; }
      info.turns = 'retry'; info.note = String(e.message || e); emit(); pageT = setTimeout(() => { pageT = null; startTurns(); }, 60e3 * K); return;
    }
    info.note = ''; if (b.active) info.active = b.active; emit();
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
        const evs = o.push && o.push.pub && o.push.pub.data && o.push.pub.data.data;
        if (Array.isArray(evs)) evs.forEach(onEvent);
      }
    };
    sock.onclose = () => {
      if (ws !== sock) return; ws = null;
      if (stopped || info.status === 'finished') return;
      wsTry++; info.turns = 'retry'; emit();
      if (wsTry > 4) return pagePoll(); // keeps failing: read the game page every 30s instead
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
  function pagePoll() {
    if (stopped || info.status === 'finished') return;
    info.turns = 'polling'; emit();
    const tick = async () => {
      pageT = null; if (stopped || info.status === 'finished') return;
      try { const b = await loadPage(); if (b.active) info.active = b.active; info.turns = 'polling'; emit(); }
      catch (e) { if (e.login) { info.turns = 'off'; info.note = 'BGA asks this server to log in before it can watch the game, so live turns are off.'; info.active = null; emit(); return; } }
      pageT = setTimeout(tick, 30e3 * K);
    };
    pageT = setTimeout(tick, 30e3 * K);
  }
  function stopWs() { clearTimeout(pageT); pageT = null; if (ws) { const s = ws; ws = null; try { s.close(); } catch {} } }
  poll();
  return { info, subs, refresh: () => { clearTimeout(pollT); poll(); }, stop() { stopped = true; clearTimeout(pollT); stopWs(); } };
}
const refresh = id => { const w = watchers.get(String(id)); if (w) w.refresh(); };

module.exports = { parseLink, resolveLink, box, tableUrl, spectUrl, statusOf, parseInfo, parsePage, activeFromPage, watch, refresh };
