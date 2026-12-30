// Game.City on the pages (server: gamecity.js). The host signs in and opens a lobby in the frame here, then shares its code: everybody else gets the
// code, and once they press Join the host's big screen (Game.City Connect) with their controller beside it (on a phone: the controller, the big screen on request).
// The stream's big screen is OBS's "BGA table" source (tv.html); without that the overlay shows it itself.
// The frames are another site's: we can't see their address or what's in them. Moving or redrawing a frame reloads it, so each is made once and left alone.
(() => {
  const K = window.GAME_KIT, esc = K.esc, SITE = 'https://game.city', ALLOW = 'autoplay; fullscreen; clipboard-write; screen-wake-lock';
  const TITLES = ['The 1% Club', 'Catchphrase', 'Pointless', 'The Chase', 'Tenable', 'Deal or No Deal', 'Million Dollar Money Drop', 'Doodly', 'Herd Mentality', 'The Chameleon', 'Colourbrain'];
  const joinUrl = code => `${SITE}/join?qrCode=${encodeURIComponent(code)}`, tvUrl = code => `${SITE}/connect?code=${encodeURIComponent(code)}`;
  const codeIn = v => { const s = String(v || '').trim(), m = /^[a-z0-9]{4}$/i.exec(s) || /[?&](?:code|qrCode|mirror)=([a-z0-9]{4})(?![a-z0-9])/i.exec(s); return m ? (m[1] || m[0]).toUpperCase() : ''; };
  function frame(src) { const f = document.createElement('iframe'); f.allow = ALLOW; f.title = 'Game.City'; f.src = src; return f; }
  // a television: the page inside always thinks it's 1280 wide, and is shrunk to fit
  function tv(f, w, h) { const k = Math.min(w / 1280, h / 720); Object.assign(f.style, { width: '1280px', height: '720px', transform: `scale(${k})`, left: (w - 1280 * k) / 2 + 'px', top: (h - 720 * k) / 2 + 'px' }); }

  // ---- the room page
  let P = null; // {el, top, row, tv, pad, foot, bot, c, won:Set, asked, edit}; tv and pad hold a frame each (._k = which, ._f)
  const css = `.gc{display:flex;flex-direction:column;gap:10px;color:var(--ink)}
.gc .bar{background:#3d0b66;border-radius:12px;padding:12px 14px;display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px}.gc .bar:empty,.gc .res:empty{display:none}
.gc .bar p{margin:0;flex:1 1 240px;font-size:14px;line-height:1.45;color:#e6d9f5}.gc .bar p b{color:#fff}
.gc .code{font:800 30px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.16em;color:#fff;user-select:all}.gc .code small{display:block;font:600 12px/1.6 system-ui;letter-spacing:0;color:#cdb6e6}
.gc .go{display:inline-block;background:#12b53a;color:#fff;font-weight:800;border:0;border-radius:10px;padding:11px 18px;text-decoration:none;cursor:pointer;font-size:15px}.gc .go:disabled{opacity:.5}
.gc .alt{background:#5b2a86;color:#fff;font-weight:700;border:0;border-radius:10px;padding:10px 14px;cursor:pointer;font-size:14px}.gc .alt.on{background:#e5534b}
.gc .bar form{display:flex;gap:8px}.gc .bar form input{width:9.5em;text-transform:uppercase}.gc .bar form input::placeholder{text-transform:none}
.gc .duo{display:flex;gap:10px;align-items:flex-start}.gc .duo.tall{flex-direction:column}.gc .tv,.gc .pad{position:relative;overflow:hidden;background:#12141a;border-radius:12px;flex:1 1 0;min-width:0}.gc .duo.tall>*{flex:none;width:100%}.gc .duo:not(.tall) .tv:not([hidden])+.pad{flex:0 0 clamp(300px,34%,390px)}.gc .pad iframe{width:100%;height:100%}.gc .tv iframe,.gc .pad iframe{position:absolute;border:0;transform-origin:0 0;left:0;top:0}
.gc .res{border-top:1px solid var(--line);padding-top:10px}.gc .res .who{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.gc .res .who button{border:1px solid var(--line);background:var(--bg3);color:var(--ink);border-radius:99px;padding:7px 13px;font-weight:700;cursor:pointer}
.gc .res .who button.on{background:var(--amber);border-color:var(--amber);color:#1b1404}.gc .res .row{display:flex;gap:8px;flex-wrap:wrap}.gc .res input{flex:1 1 180px}
.gc .foot{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px}`;
  const wide = () => matchMedia('(min-width:900px)').matches; // room for both side by side; a phone shows the controller first
  // what this person has open: '' (nothing yet), 'play' (controller, with the big screen on a computer), 'both' (a phone that asked for the big screen too), 'tv' (big screen only: they play on another device)
  const slot = code => P.id + ':' + code, mode = code => { const v = code && load('bgn.gc', null); return v && v.k === slot(code) ? v.m : ''; }, setMode = m => { const code = P.c.S.my.code; sessionStorage.setItem('bgn.gc', JSON.stringify({ k: slot(code), m })); P.asked = ''; draw(); };
  const load = (k, d) => { try { return JSON.parse(sessionStorage.getItem(k)) || d; } catch { return d; } };
  const hosting = c => c.S.table.gc.host === c.me.id && !c.S.table.gc.tab; // the lobby is in the frame on this page
  const leaving = e => { if (P && P.tv._k === 'host' && P.c.S.table.gc.shared) { e.preventDefault(); e.returnValue = ''; } }; // reloading would lose the lobby
  function size() {
    if (!P) return; const W = P.row.clientWidth; if (!W) return;
    P.row.classList.toggle('tall', W < 760); const w = P.tv.clientWidth, room = innerHeight - 250;
    if (P.pad._f) P.pad.style.height = Math.max(W < 760 ? 500 : 540, Math.min(room, 760)) + 'px';
    if (!P.tv._f || !w) return;
    if (P.tv._k === 'host' && !P.c.S.table.gc.shared) { P.tv.style.height = Math.max(420, Math.min(room, 760)) + 'px'; Object.assign(P.tv._f.style, { width: '100%', height: '100%', transform: 'none', left: 0, top: 0 }); return; } // signing in: full size, easy to type in
    const h = Math.round(w * 9 / 16); P.tv.style.height = h + 'px'; tv(P.tv._f, w, h);
  }
  function setFrame(box, key, src) {
    if (box._k !== key) { box._k = key; box._f = null; box.innerHTML = ''; if (key) { box._f = frame(src); box.append(box._f); } }
    box.hidden = !key;
  }
  async function share(v, btn) {
    const code = codeIn(v); if (!code) { toast('That isn\'t a room code', 'It\'s the four letters or numbers in the Game.City lobby'); const i = P.el.querySelector('[name=code]'); if (i) i.focus(); return; }
    if (await P.c.act('gcCode', { code }, btn)) { P.edit = false; draw(); toast('Shared with everyone', 'They can join now'); }
  }
  function click(e) {
    const b = e.target.closest('[data-gc]'); if (!b) return; const c = P.c, k = b.dataset.gc, g = c.S.table.gc;
    if (k === 'paste') { const t = navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText() : Promise.reject(); t.then(v => share(v, b), () => { const i = P.el.querySelector('[name=code]'); if (i) i.focus(); toast('Your browser won\'t let us read the clipboard', 'Type the code or paste it in the box'); }); }
    if (k === 'join') setMode('play');
    if (k === 'tv') setMode(mode(c.S.my.code) === 'play' ? 'both' : 'tv');
    if (k === 'tvoff') { c.act('gcScreen', { on: false }, b); setMode('play'); }
    if (k === 'close' && (mode(c.S.my.code) === 'tv' || confirm('Close the game here? You can join again with the same name.'))) { if (g.screens.includes(c.me.id)) c.act('gcScreen', { on: false }, b); setMode(''); }
    if (k === 'air') c.act('gcAir', { on: !g.air }, b);
    if (k === 'edit') { P.edit = !P.edit; draw(); }
    if (k === 'tab') { if (!g.tab && g.shared && !confirm('Close the lobby on this page? Do this only if you\'ve opened it somewhere else.')) return; if (!g.tab) window.open(SITE + '/lobby', 'gchost'); c.act('gcTab', { on: !g.tab }, b); }
    if (k === 'host' && confirm(g.shared ? 'Start a new lobby on your page? The one everybody is in now will be let go.' : 'Host Game.City from your page instead?')) c.act('gcHost', {}, b);
    if (k === 'won') { const id = b.dataset.id; P.won.has(id) ? P.won.delete(id) : P.won.add(id); draw(); }
    if (k === 'save') { const i = P.el.querySelector('[name=title]'); c.act('gcResult', { name: i.value, winners: [...P.won] }, b).then(r => { if (r) { P.won.clear(); i.value = ''; draw(); toast('Added to tonight\'s list'); } }); }
  }
  // a place among the Connect screens: asked for by itself, once for each code (and again when one frees up)
  function ask(c, g, code) {
    const sig = code + ':' + (g.screens.length >= g.max); if (P.asked === sig) return; P.asked = sig;
    fetch(`/r/${c.S.code}/act`, { method: 'POST', body: JSON.stringify({ key: c.me.key || mineR.key, action: 'gcScreen', on: true }) }).catch(() => { P.asked = ''; });
  }
  function draw() {
    const c = P.c, S = c.S, g = S.table.gc, code = S.my && S.my.code || '', here = hosting(c), mineToRun = g.host === c.me.id, boss = S.people.find(p => p.id === g.host), who = boss ? boss.name : 'The host', got = g.screens.includes(c.me.id);
    const form = `<form><input class=field name=code aria-label="Game.City room code" placeholder="Code or link" autocomplete=off spellcheck=false maxlength=300><button class=go>Share</button></form>`;
    const m = mode(code), pad = m === 'play' || m === 'both', big = m === 'both' || m === 'tv' || m === 'play' && wide();
    let h = '';
    if (!code) h = mineToRun ? `<p><b>Sign in${g.tab ? '' : ' below'} and open a lobby.</b> Then press <b>Copy Link</b> under its room code and come back here.${g.tab ? '' : ' If Google or Apple sign-in won\'t open, scan the code on the sign-in page with your phone.'}</p><button class=go data-gc=paste>Paste and share</button>${form}`
      : `<p><b>${esc(who)} is opening a Game.City lobby.</b> You can join here as soon as it's ready.</p>`;
    else h = `<div class=code><small>Room code</small>${esc(code)}</div>` + (m ? `<p>${pad ? 'Type your name in the controller to join.' : 'Play on your phone: go to <b>game.city/join</b> and type the code.'}</p>`
      : `<p>${here ? 'Everyone can join now, you too.' : 'The lobby is open.'} ${wide() ? here ? 'Your controller opens beside the lobby.' : 'The game and your controller open side by side.' : 'Your controller opens here.'}</p>`) + (pad ? '' : '<button class=go data-gc=join>Join the game</button>')
      + (m || here ? '' : `<button class=alt data-gc=tv>${wide() ? 'I\'ll play on my phone' : 'Just show the big screen'}</button>`) + (P.edit ? form : '');
    if (code && c.host) h += `<button class="alt${g.air ? ' on' : ''}" data-gc=air>${g.air ? 'Take it off the stream' : 'Show it on the stream'}</button>`;
    K.patch(P.top, h);
    if (here) setFrame(P.tv, 'host', SITE + '/lobby');
    else { setFrame(P.tv, big && got ? 'tv:' + code : '', tvUrl(code)); if (big && !got) ask(c, g, code); }
    setFrame(P.pad, pad ? 'pad:' + code : '', joinUrl(code)); P.row.hidden = P.tv.hidden && P.pad.hidden; size();
    const note = [];
    if (big && !here && !got && g.screens.length >= g.max) note.push(`<span class=muted>All ${g.max} big screens are taken, so it can't show here. You can still play.</span>`);
    if (pad && !here && !wide()) note.push(m === 'both' ? '<button class=link data-gc=tvoff>Hide the big screen</button>' : '<button class=link data-gc=tv>Show the big screen too</button>');
    if (m) note.push(`<button class=link data-gc=close>${here ? 'Close my controller' : 'Close the game here'}</button>`);
    if (c.host && code) note.push(`<button class=link data-gc=edit>${P.edit ? 'Keep this code' : 'Change the code'}</button>`);
    if (mineToRun) note.push(`<button class=link data-gc=tab>${g.tab ? 'Host it on this page instead' : 'Host it in another tab instead'}</button>`);
    else if (c.host) note.push('<button class=link data-gc=host>Host it from my page</button>');
    if (c.host && code && !g.air) note.push('<span class=muted>The lobby shows its code, so the stream sees a holding screen until you show it.</span>');
    if (c.host && g.air) note.push(`<span class=muted>${g.tv ? 'On stream through OBS\'s BGA source. For a portrait scene, add the same source there (Add Existing) at X 16, Y 840, size 1048×590.' : 'OBS isn\'t showing it through the BGA source, so each overlay you have open uses one of the 8 screens. See the Stream tab for setting that source up.'}</span>`);
    K.patch(P.foot, note.join(''));
    K.patch(P.bot, c.host && code ? `<b>Who won?</b> <span class="small muted">We can't read Game.City's scores, so add each game here.</span>
      <div class=who>${S.people.filter(p => !p.away).map(p => `<button data-gc=won data-id="${esc(p.id)}" class="${P.won.has(p.id) ? 'on' : ''}" aria-pressed=${P.won.has(p.id)}>${P.won.has(p.id) ? '🏆 ' : ''}${esc(p.name)}</button>`).join('')}</div>
      <div class=row><input class=field name=title list=gcTitles aria-label="Game played" placeholder="Which game?" maxlength=40 autocomplete=off><datalist id=gcTitles>${TITLES.map(t => `<option value="${esc(t)}"></option>`).join('')}</datalist><button class="btn" data-gc=save>Add to tonight's list</button></div>` : '');
  }
  function panel(c) {
    const id = c.S.table.id + c.S.table.t;
    if (!P || P.id !== id) {
      stop(); if (!document.getElementById('css-gc')) { const s = document.createElement('style'); s.id = 'css-gc'; s.textContent = css; document.head.append(s); }
      const el = document.createElement('div'); el.className = 'gc'; el.innerHTML = '<div class=bar></div><div class=duo hidden><div class=tv hidden></div><div class=pad hidden></div></div><div class=foot></div><div class=res></div>';
      P = { id, el, top: el.children[0], row: el.children[1], tv: el.children[1].children[0], pad: el.children[1].children[1], foot: el.children[2], bot: el.children[3], won: new Set(), asked: '', edit: false, c };
      el.onclick = click; el.onsubmit = e => { e.preventDefault(); share(e.target.elements.code.value, e.target.querySelector('button')); };
      P.ro = new ResizeObserver(size); P.ro.observe(el); addEventListener('resize', size); addEventListener('beforeunload', leaving);
    }
    P.c = c; draw(); return P.el;
  }
  function stop() { if (!P) return; P.ro.disconnect(); removeEventListener('resize', size); removeEventListener('beforeunload', leaving); P.el.remove(); P = null; }

  // ---- the overlay. Once a host shows the game: a window over OBS's source, which has the big screen (t.gc.tv: it's running /r/CODE/bga); if there's
  // no such source after a few seconds, the big screen itself. A holding screen before that. hole null = another scene: leave the page running
  const WAIT = 6000; // a source that's just being opened, or reconnecting
  function board(el, S, t, hole) {
    const code = S.my && S.my.code || '', now = Date.now(); if (!code || t.gc.tv) el._no = 0; else if (!el._no) { el._no = now; setTimeout(() => { if (window.render) window.render(); }, WAIT + 50); }
    const how = !code ? 'wait' : t.gc.tv ? 'win' : now - el._no >= WAIT || el._how === 'tv:' + code ? 'tv:' + code : 'wait';
    if (el._how !== how || !el.firstChild) {
      el._how = how; el.innerHTML = '';
      if (how === 'win') el.innerHTML = '<div class=gcwin></div>';
      else if (how === 'wait') el.innerHTML = '<div class=gcwait><img src="/assets/logo-gamecity.png" alt=""><div><b>Game.City</b><span></span></div></div>';
      else { const f = frame(tvUrl(code)); f.className = 'gctv'; el.append(f); }
    }
    el.classList.toggle('gcopen', how === 'win');
    const s = el.querySelector('.gcwait span'); if (s) s.textContent = t.gc.shared ? 'The players are joining' : 'Coming up next';
    if (!hole) return; const f = el.querySelector('.gctv'), w = el.querySelector('.gcwin'); if (f) tv(f, hole.w, hole.h);
    if (w) { // portrait: at the bottom of its area, so it stays put however many cameras there are
      const k = Math.min(hole.w / 1280, hole.h / 720), ww = Math.round(1280 * k), hh = Math.round(720 * k); Object.assign(w.style, { width: ww + 'px', height: hh + 'px', left: Math.round((hole.w - ww) / 2) + 'px', top: (hole.h > hole.w * .6 ? hole.h - hh : Math.round((hole.h - hh) / 2)) + 'px' }); }
  }
  window.GAME_UI = window.GAME_UI || {};
  window.GAME_UI.gamecity = {
    native: true, inApp: true, wide: true, keep: true, name: 'Game.City', site: 'Game.City', picking: 'Setting up', go: 'Show me', label: 'Game.City', noSeats: '',
    panelCss: css, chip: () => ['Playing Game.City', ''], banner: () => '', line: () => '', panel, stop, board,
    css: `#gmb.gcopen{background:none;overflow:hidden}#gmb .gcwin{position:absolute;box-shadow:0 0 0 2000px var(--bg)}#gmb iframe.gctv{position:absolute;border:0;transform-origin:0 0}#gmb .gcwait{margin:auto;display:flex;align-items:center;gap:34px;font-size:30px;color:#e6d9f5}#gmb .gcwait img{width:170px;border-radius:26px}#gmb .gcwait b{display:block;font-size:64px;line-height:1.15;color:#fff}#gmb .gcwait span{display:block}`,
  };
})();
