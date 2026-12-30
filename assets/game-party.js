// Party games shared from a host's screen (server: party.js): Jackbox, Big Potato, any other. That host shares the game's window or tab from their computer;
// everybody in the room sees it here, and Join opens the game's own join page: beside it (on a phone: under it), or in a small window when that site can't be
// shown inside another. The screen travels like a camera does, as one more stream: `vid` (the page's video layer) shows it, and the sharing page sends it with
// a second nmjVideo. Looks shared with Game.City (its css: .gc).
(() => {
  const K = window.GAME_KIT, esc = K.esc;
  // join: where players join ('' = the host gives a link); frame: may be shown inside our page; open: where the host starts it; tab: it runs in a browser tab; setup: what the host reads first
  const GAMES = {
    jackbox: { join: 'https://jackbox.tv/', frame: true, img: '/assets/logo-jackbox.png', setup: '<b>Open your Jackbox game on this computer</b>, in a window or borderless, not full screen. Then share it: pick the game\'s window and turn on <b>Also share audio</b>. Wear headphones, so your mic doesn\'t pick the game up.',
      titles: ['Quiplash 3', 'Fibbage 4', 'Drawful 2', 'Trivia Murder Party 2', 'Tee K.O. 2', 'Mad Verse City', 'Job Job', 'Champ\'d Up', 'Blather \'Round', 'Talking Points', 'Survive the Internet', 'Split the Room', 'Patently Stupid', 'Push the Button', 'Joke Boat', 'Role Models', 'Dictionarium', 'The Devils and the Details', 'Weapons Drawn', 'The Poll Mine', 'The Wheel of Enormous Proportions', 'Junktopia', 'Nonsensory', 'Roomerang', 'Bidiots', 'Guesspionage', 'Bracketeering', 'Fakin\' It', 'Earwax'] },
    bigpotato: { join: 'https://bigpotato.tv/join/', frame: false, open: 'https://bigpotato.tv/host/', tab: true, img: '/assets/logo-bigpotato.png', setup: '<b>Open Big Potato and sign in</b> with the account that has your games. When its room code shows, come back here and share it: pick its <b>tab</b> and leave <b>Also share tab audio</b> on.',
      titles: ['Herd Mentality', 'Scrawl', 'What Colour Is It?', 'The Chameleon', 'You Can\'t Say Umm', 'Dumb Questions'] },
    party: { join: '', frame: true, img: '/assets/party.svg', setup: '<b>Any game that runs on your screen and has a page where players join.</b> Say what it is, open it on this computer, then share its window or tab with its sound.', titles: [] },
  };
  const G = () => GAMES[P.c.S.table.kind], siteOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const QUALITY = { res: 1080, kbps: 3500, liteKbps: 1000, liteH: 720, audioKbps: 96 }; // OBS gets the full picture; players 720p, so a home connection can send them all one
  const css = `.ps .bar{background:#12355b}.ps .bar form{flex:1 1 100%;flex-wrap:wrap}.ps .bar form input{flex:1 1 200px;width:auto;text-transform:none}.ps .bar p{color:#d5e0ec}.ps .go{background:#e4572e}.ps .alt{background:#2b5582}.ps .alt.on{background:#e5534b}
.ps .tv video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000}.ps .tv .none{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:20px;color:#9aa0ab}
.ps label.v{display:inline-flex;align-items:center;gap:8px}.ps label.v input{width:120px}`;
  const store = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const canVolume = (() => { const v = document.createElement('video'); v.volume = .5; return v.volume === .5; })(); // not on iPhones
  let P = null; // the panel: {id, el, top, row, tv, pad, foot, bot, c, won, open (controller), hide (big screen)}
  let L = null; // sharing from this page: {id (table), ms, sid, v (nmjVideo), whole (a whole screen), seen (the server has it)}

  // ---- sharing
  const conf = S => ({ vdo: { ...S.vdo, ...QUALITY, mode: S.vdo.mode === 'meshcast' ? 'meshcast' : 'lighter' } });
  async function share(btn) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return toast('This device can\'t share its screen', 'Use Chrome or Edge on the computer the game runs on');
    const can = navigator.mediaDevices.getSupportedConstraints(), id = P.id, stay = G().tab && window.CaptureController ? new CaptureController() : null; let ms;
    if (stay) try { stay.setFocusBehavior('no-focus-change'); } catch {} // sharing a tab: stay on this one
    try { // the game's sound as it is; and if it's the whole computer's sound, without this page's (or everybody would hear themselves)
      ms = await navigator.mediaDevices.getDisplayMedia({ video: { ...(G().tab ? { displaySurface: 'browser' } : {}), width: { max: 1920 }, height: { max: 1080 }, frameRate: { ideal: 30, max: 30 } },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(can.restrictOwnAudio ? { restrictOwnAudio: true } : {}) },
        systemAudio: 'include', windowAudio: 'window', selfBrowserSurface: 'exclude', surfaceSwitching: 'include', ...(stay ? { controller: stay } : {}) });
    } catch (e) { if (e && e.name !== 'NotAllowedError') toast('Couldn\'t share that', e.message || 'Try another window'); else toast('Nothing shared', 'You closed the window picker, or the browser isn\'t allowed to record the screen'); return; }
    if (!P || P.id !== id) return ms.getTracks().forEach(t => t.stop()); // the game changed meanwhile
    const pic = ms.getVideoTracks()[0], snd = ms.getAudioTracks()[0], whole = pic.getSettings().displaySurface === 'monitor'; let echo = false;
    if (snd && whole && !snd.getSettings().restrictOwnAudio) { snd.stop(); ms.removeTrack(snd); echo = true; }
    pic.contentHint = 'motion'; end(false);
    const sid = 'bgs' + [...crypto.getRandomValues(new Uint8Array(10))].map(x => x.toString(16).padStart(2, '0')).join(''), v = nmjVideo({ role: 'screen' }), me = L = { id, ms, sid, v, whole, seen: false };
    pic.addEventListener('ended', () => { if (L === me) end(true); }); // "Stop sharing" in the browser's own bar, or the game was closed
    draw();
    try { const S = conf(P.c.S); await v.config(S); await v.publish(ms, sid, 'Game', vdoMedia(S)); } catch (e) { if (L === me) { end(false); toast('Couldn\'t send the picture', 'Check your connection and try again'); draw(); } return; }
    if (L !== me) return;
    if (!await P.c.act('psShare', { on: true, sid, sound: !!ms.getAudioTracks().length }, btn)) { if (L === me) { end(false); draw(); } return; }
    if (echo) toast('Shared without its sound', 'This browser would send everyone\'s voices back too. Share the game\'s window instead of the whole screen.');
    else if (!snd) toast('Shared without its sound', 'Share it again and turn on "Also share audio" in the window picker');
    else toast('Everyone can see the game', 'They join with the code on it');
  }
  function end(tell) {
    if (!L) return; const l = L; L = null; l.ms.getTracks().forEach(t => t.stop()); l.v.stop();
    if (tell && P) { P.c.act('psShare', { on: false, sid: l.sid }); draw(); }
  }
  const leaving = e => { if (L) { e.preventDefault(); e.returnValue = ''; } }; // a reload stops the sharing

  // ---- the room page
  const slot = () => 'bgn.ps.' + P.id;
  function size() {
    if (!P) return; const W = P.row.clientWidth; if (!W) return; P.row.classList.toggle('tall', W < 760);
    const w = P.tv.clientWidth; if (w) P.tv.style.height = Math.round(w * 9 / 16) + 'px';
    if (!P.pad.hidden) P.pad.style.height = Math.max(W < 760 ? 500 : 540, Math.min(innerHeight - 250, 760)) + 'px';
  }
  // the picture: this page's own while it shares, else what the video layer has
  function picture(mine) {
    const sid = P.c.S.my && P.c.S.my.sid, ms = mine ? L.ms : sid && vid.live.get(sid) || null, v = P.v, none = P.none;
    if (v._ms !== ms) { v._ms = ms; if (ms) playInto(v, ms, mine, () => { const b = document.querySelector('#sound'); if (b) b.hidden = false; }); else v.srcObject = null; }
    v.hidden = !ms || mine && L.whole; none.hidden = !v.hidden; none.textContent = mine ? 'You\'re sharing your whole screen, so it isn\'t shown here too.' : 'Waiting for the picture…';
    volume();
  }
  function volume() { const x = store('bgn.psvol', 60); P.v.volume = x / 100; if (!canVolume && P.v._ms && P.v._ms !== (L && L.ms)) P.v.muted = !x; }
  function click(e) {
    const b = e.target.closest('[data-ps]'); if (!b) return; const c = P.c, k = b.dataset.ps, g = c.S.table.ps;
    if (k === 'share' && (g.host === c.me.id || !g.shared || confirm('Share your screen instead? Everyone stops seeing the one shared now.'))) share(b);
    if (k === 'stop') end(true);
    if (k === 'join' || k === 'leave') { if (k === 'leave' && !confirm('Close the controller? You can usually come back with the same code and name.')) return; P.open = k === 'join'; sessionStorage.setItem(slot(), P.open ? '1' : ''); draw(); if (P.open && P.row.classList.contains('tall')) P.row.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    if (k === 'edit') { P.edit = !P.edit; draw(); }
    if (k === 'hide') { P.hide = !P.hide; render(); }
    if (k === 'full' && P.v.requestFullscreen) P.v.requestFullscreen().catch(() => {}); else if (k === 'full' && P.v.webkitEnterFullscreen) P.v.webkitEnterFullscreen();
    if (k === 'mute') { keep('bgn.psvol', store('bgn.psvol', 60) ? 0 : 60); draw(); }
    if (k === 'air') c.act('psAir', { on: !g.air }, b);
    if (k === 'pop' && matchMedia('(min-width:900px)').matches) { e.preventDefault(); window.open(b.href, 'bgnjoin', 'popup,width=430,height=820'); } // on a phone: a new tab
    if (k === 'won') { const id = b.dataset.id; P.won.has(id) ? P.won.delete(id) : P.won.add(id); draw(); }
    if (k === 'save') { const i = P.el.querySelector('[name=title]'); c.act('psResult', { name: i.value, winners: [...P.won] }, b).then(r => { if (r) { P.won.clear(); i.value = ''; draw(); toast('Added to tonight\'s list'); } }); }
  }
  // what a host fills in for any other game; the last one on this device is suggested
  async function info(f, btn) {
    const name = f.elements.name.value.trim(), url = f.elements.url.value.trim();
    if (await P.c.act('psInfo', { name, url }, btn)) { keep('bgn.party', { name, url }); P.edit = false; draw(); }
  }
  function form(S) {
    const was = store('bgn.party', {}), set = S.table.gameName !== 'Party game' || S.my && S.my.join, name = set ? S.table.gameName : was.name || '', url = set ? S.my.join : was.url || '';
    return `<form><input class=field name=name aria-label="Game" placeholder="What's it called?" maxlength=40 autocomplete=off value="${esc(name)}"><input class=field name=url aria-label="Join link" placeholder="Join link, like example.com/ABCD" maxlength=300 autocomplete=off autocapitalize=off spellcheck=false inputmode=url value="${esc(url)}"><button class=alt>Save</button></form>`;
  }
  function draw() {
    if (!P) return; const c = P.c, S = c.S, g = S.table.ps, sid = S.my && S.my.sid || '', any = S.table.kind === 'party', join = any ? S.my && S.my.join || '' : G().join, site = siteOf(join), inside = G().frame && !!join && new URL(join).origin !== location.origin;
    const setUp = !any || S.table.gameName !== 'Party game' || !!join; // any other game has a name or a link
    if (L) { if (L.sid === sid) L.seen = true; else if (L.seen) { end(false); if (sid) toast('Your screen isn\'t shared any more', 'Another host is sharing theirs'); } else if (L.id !== P.id) end(false); if (L) L.v.config(conf(S)); }
    const mine = !!L, boss = S.people.find(p => p.id === g.host), who = boss ? boss.name : 'The host', runs = g.host === c.me.id, lost = runs && g.shared && !mine; // lost: this host reloaded the page
    let h = '';
    if (mine) h = `<p><b>You're sharing the game.</b> ${G().tab ? 'Keep its tab open.' : 'Keep its window open: if it\'s minimised, the picture stops.'}${g.sound ? '' : ' <b>Its sound isn\'t shared.</b>'}</p>`;
    else if (lost) h = '<p><b>Your screen isn\'t being shared from this page.</b> If you reloaded it, share the game again.</p><button class=go data-ps=share>Share it again</button>';
    else if (g.shared) h = join ? `<p>Join with the code on the game's screen, and your name.${inside ? '' : ` ${esc(site)} opens in its own window: keep this page open too.`}</p>` : '<p>Join the way the game\'s screen says.</p>';
    else if (runs) h = `<p>${G().setup}</p>${any && (!setUp || P.edit) ? form(S) : ''}${G().open ? `<a class=alt href="${G().open}" target=bgnhost rel=noopener style="text-decoration:none">Open ${esc(siteOf(G().open))}</a>` : ''}${setUp ? '<button class=go data-ps=share>Share the game</button>' : ''}`;
    else h = `<p><b>${esc(who)} is opening ${any ? setUp ? esc(S.table.gameName) : 'a party game' : esc(S.table.gameName)}.</b> You'll see it here.</p>`;
    if (g.shared && any && P.edit && c.host) h += form(S);
    if (g.shared && join && !inside) h += `<a class="${lost ? 'alt' : 'go'}" data-ps=pop href="${esc(join)}" target=bgnjoin rel=noopener style="text-decoration:none">Join the game</a>`;
    else if (g.shared && join && !P.open) h += `<button class="${lost ? 'alt' : 'go'}" data-ps=join>Join the game</button>`;
    if (c.host && g.shared) h += `<button class="alt${g.air ? ' on' : ''}" data-ps=air>${g.air ? 'Take it off the stream' : 'Show it on the stream'}</button>`;
    K.patch(P.top, h);
    P.tv.hidden = !g.shared && !mine || P.hide || lost; if (g.shared || mine) picture(mine); else if (P.v._ms) { P.v._ms = null; P.v.srcObject = null; }
    const open = inside && P.open && (g.shared || !!P.f); // once it's open it stays, also while the picture is away
    if (P.f && P.f._u !== join) { P.f.remove(); P.f = null; } // the host changed the link
    if (open && !P.f) { const f = P.f = document.createElement('iframe'); f.allow = 'autoplay; fullscreen; camera; screen-wake-lock'; f.title = site; f._u = join; if (any) f.sandbox = 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox'; f.src = join; // a link a host typed can't send this page elsewhere
      P.pad.append(f); } else if (!open && P.f) { P.f.remove(); P.f = null; }
    P.pad.hidden = !open; P.row.hidden = P.tv.hidden && P.pad.hidden; size();
    const note = [], x = store('bgn.psvol', 60);
    if (g.shared && !mine && !lost) {
      if (!P.hide && g.sound) note.push(canVolume ? `<label class=v>Game volume, just for you <input type=range min=0 max=100 name=vol value=${x}></label>` : `<button class=link data-ps=mute>${x ? 'Mute the game' : 'Turn its sound on'}</button>`);
      if (!P.hide) note.push('<button class=link data-ps=full>Full screen</button>');
      note.push(`<button class=link data-ps=hide>${P.hide ? 'Show the game\'s screen' : 'Hide the game\'s screen'}</button>`);
    }
    if (open) note.push(`<button class=link data-ps=leave>Close the controller</button><a class=link data-ps=pop href="${esc(join)}" target=bgnjoin rel=noopener>${any ? 'Nothing showing? ' : ''}Open ${esc(site)} in its own window</a>`);
    if (any && c.host && setUp) note.push(`<button class=link data-ps=edit>${P.edit ? 'Leave it as it is' : 'Change the name or join link'}</button>`);
    if (mine) note.push('<button class=link data-ps=share>Share another window</button><button class=link data-ps=stop>Stop sharing</button>');
    else if (c.host && !runs) note.push('<button class=link data-ps=share>Share it from my computer</button>');
    if (c.host && g.shared && g.sound) note.push(`<label class=v>Game volume on the stream <input type=range min=0 max=100 name=svol value=${g.vol}></label>`);
    if (c.host && g.shared && !g.air) note.push('<span class=muted>The lobby shows its code, so the stream sees a holding screen until you show it.</span>');
    if (mine && S.vdo.mode !== 'meshcast') note.push('<span class=muted>Your computer sends a copy to every person and overlay. If it stutters, choose Meshcast under Stream → video.</span>');
    K.patch(P.foot, note.join(''));
    K.patch(P.bot, c.host && g.shared ? `<b>Who won?</b> <span class="small muted">We can't read the game's scores, so add each game here.</span>
      <div class=who>${S.people.filter(p => !p.away).map(p => `<button data-ps=won data-id="${esc(p.id)}" class="${P.won.has(p.id) ? 'on' : ''}" aria-pressed=${P.won.has(p.id)}>${P.won.has(p.id) ? '🏆 ' : ''}${esc(p.name)}</button>`).join('')}</div>
      <div class=row><input class=field name=title list=psTitles aria-label="Game played" placeholder="${any ? 'Name in the list (optional)' : 'Which game?'}" maxlength=40 autocomplete=off><datalist id=psTitles>${G().titles.map(t => `<option value="${esc(t)}"></option>`).join('')}</datalist><button class="btn" data-ps=save>Add to tonight's list</button></div>` : '');
  }
  function panel(c) {
    const id = c.S.table.id + c.S.table.t;
    if (!P || P.id !== id) {
      stop(); if (!document.getElementById('css-ps')) { const s = document.createElement('style'); s.id = 'css-ps'; s.textContent = window.GAME_UI.gamecity.panelCss + css; document.head.append(s); }
      const el = document.createElement('div'); el.className = 'gc ps'; el.innerHTML = '<div class=bar></div><div class=duo hidden><div class=tv hidden><video playsinline autoplay></video><div class=none></div></div><div class=pad hidden></div></div><div class=foot></div><div class=res></div>';
      const [top, row, foot, bot] = el.children, [tv, pad] = row.children;
      P = { id, el, top, row, tv, pad, foot, bot, v: tv.children[0], none: tv.children[1], won: new Set(), hide: false, edit: false, c }; P.open = !!sessionStorage.getItem(slot());
      el.onclick = click; el.onsubmit = e => { e.preventDefault(); info(e.target, e.target.querySelector('button')); }; el.oninput = e => { if (e.target.name === 'vol') { keep('bgn.psvol', +e.target.value); volume(); } }; el.onchange = e => { if (e.target.name === 'svol') P.c.act('psVol', { vol: +e.target.value }); };
      P.ro = new ResizeObserver(size); P.ro.observe(el); addEventListener('resize', size); addEventListener('beforeunload', leaving);
    }
    P.c = c; draw(); return P.el;
  }
  function stop() { end(false); if (!P) return; P.ro.disconnect(); removeEventListener('resize', size); removeEventListener('beforeunload', leaving); P.el.remove(); P = null; }

  // ---- the overlay: the shared screen in the hole, or a holding screen until a host shows it (or while there's no picture). hole null = another scene
  function board(el, S, t, hole) {
    const sid = S.my && S.my.sid || '', ms = sid && vid.live.get(sid) || null;
    if (!el.querySelector('.pstv')) el.innerHTML = '<video class=pstv playsinline autoplay></video><div class=pswait><img alt=""><div><b></b><span></span></div></div>';
    const v = el.querySelector('video'), w = el.querySelector('.pswait'); v.hidden = !ms; w.hidden = !!ms; v.volume = t.ps.vol / 100;
    { const i = w.querySelector('img'), src = GAMES[t.kind].img; if (i.getAttribute('src') !== src) i.src = src; w.querySelector('b').textContent = t.gameName; }
    w.querySelector('span').textContent = t.ps.air && t.ps.shared ? 'Waiting for the picture' : t.ps.shared ? 'The players are joining' : 'Coming up next';
    if (v._ms !== ms) { v._ms = ms; if (ms) gameSound(v, ms); else v.srcObject = null; }
  }
  for (const [kind, name] of [['jackbox', 'Jackbox'], ['bigpotato', 'Big Potato'], ['party', 'Party game']]) window.GAME_UI[kind] = {
    native: true, inApp: true, wide: true, keep: true, name, site: name, picking: 'Setting up', go: 'Show me', label: name, noSeats: '',
    chip: S => ['Playing ' + (S && S.table ? S.table.gameName : name), ''], banner: () => '', line: () => '', panel, stop, board,
    want: S => S.my && S.my.sid && !(L && (L.sid === S.my.sid || !L.seen)) && !(P && P.hide) ? [S.my.sid] : [], // the streams this page watches besides the cameras
    media: () => { if (P) draw(); }, // one of them started or stopped
    unmute: () => { if (P && P.v._ms && !L) { P.v.muted = false; volume(); P.v.play().catch(() => {}); } }, // the first click on the page allows sound
    css: `#gmb .pstv{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}#gmb .pswait{margin:auto;display:flex;align-items:center;gap:34px;font-size:30px;color:#d5e0ec}#gmb .pswait img{width:170px;border-radius:26px}#gmb .pswait b{display:block;font-size:64px;line-height:1.15;color:#fff}#gmb .pswait span{display:block}`,
  };
})();
