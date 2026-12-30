// Host tools inside the room app (room.html). Loaded for everyone, but only does anything while this person is the owner or a host
// (room.html calls these hooks; the server checks the role on every call). Everything goes through POST /r/CODE/host {key, action, ...}.
(function () {
  const H = () => amHost();
  async function hostCall(action, extra, btn) {
    if (btn) btn.disabled = true;
    try {
      const r = await fetch(API + '/host', { method: 'POST', body: JSON.stringify({ key: mineR.key, action, ...extra }) }), d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Something went wrong'); return d;
    } catch (e) { toast('Hmm', e.message); return null; } finally { if (btn) btn.disabled = false; }
  }
  window.hostCall = hostCall;
  const sceneNames = { starting: 'Starting', hosts: 'Hosts', game: 'Game', break: 'Break', ending: 'Ending' };
  const css = document.createElement('style');
  css.textContent = `.seg{display:inline-flex;background:var(--bg3);border-radius:10px;padding:3px;gap:2px}.seg button{border:0;background:none;color:var(--dim);font-weight:700;font-size:13px;padding:6px 10px;border-radius:7px;cursor:pointer}
.seg button.on{background:var(--amber);color:#1b1404}.seg button[data-armed]{outline:2px solid var(--red)}
#hostBar{display:none;align-items:center;gap:8px}body.host #hostBar{display:flex}@media(max-width:980px){#hostBar .seg{display:none}}
.jr{display:flex;gap:10px;align-items:center;padding:10px;border-radius:12px;background:var(--bg2);border:1px solid var(--line)}
.jr .pv{width:120px;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:var(--bg3);position:relative;flex:none}.jr .pv video{width:100%;height:100%;object-fit:cover}
.jr .pv .face{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}.jr .pv .face img,.jr .pv .face .ini{height:70%;aspect-ratio:1;border-radius:50%;object-fit:cover;display:flex;align-items:center;justify-content:center;font-weight:800;color:#fff}
.jr .pv.has .face{display:none}.jr .nm{flex:1;min-width:0}.jr .nm b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kv{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center}.row2{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.copyrow{display:flex;gap:6px}.copyrow input{flex:1;min-width:0;font-size:12px}
.chk{display:flex;gap:8px;align-items:flex-start;font-size:14px;cursor:pointer}.chk input{margin-top:3px}
.gphead{display:flex;align-items:center;gap:12px;margin-bottom:12px}.gphead>img{width:44px;height:44px;border-radius:10px;flex:none}.gphead>div{flex:1;min-width:0;overflow-wrap:anywhere}.gphead>:last-child:not(h3){margin-left:auto;flex:none}
.gpick{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}
.gpick button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:16px 8px 12px;border:1px solid var(--line);border-radius:14px;background:var(--bg3);cursor:pointer;text-align:center;min-width:0}
.gpick button:hover:not(:disabled),.gpick button:focus-visible{border-color:var(--amber);outline:0;filter:brightness(1.1)}.gpick button:disabled{opacity:.5;cursor:default}
.gsec{margin:22px 0 2px;font-size:16px}
.gpick img{width:72px;height:72px;border-radius:16px;margin-bottom:6px}.gpick b{line-height:1.2}.gpick span{font-size:12px;color:var(--dim)}
label.lb{display:block;font-size:12px;color:var(--dim);margin:8px 0 4px}`;
  document.head.append(css);

  // ---- top bar: what's on stream, join requests
  let barSig = '';
  function drawBar() {
    const n = lobby.length, sig = S.scene + ':' + n;
    if (sig === barSig) return; barSig = sig;
    $('#hostBar').innerHTML = `<span class=seg data-seg>${Object.entries(sceneNames).map(([k, v]) => `<button data-scene=${k} class="${S.scene === k ? 'on' : ''}"${k === 'hosts' ? ' title="Only the hosts on stream: they hear each other, players hear each other"' : ''}>${v}</button>`).join('')}</span>
      <button class=tb id=hBan title="Show a banner on stream">🏳</button><button class=tb id=hJoin title="Join requests">👋${n ? `<span class=badge>${n}</span>` : ''}</button>`;
    wireScenes($('#hostBar')); $('#hJoin').onclick = () => tab('join'); $('#hBan').onclick = e => bannerMenu(e.currentTarget);
    const b = $('#jBadge'); b.hidden = !n; b.textContent = n;
  }
  // Ending ends the stream: it takes a second click
  function wireScenes(root) {
    root.querySelectorAll('[data-scene]').forEach(b => b.onclick = () => {
      const sc = b.dataset.scene; if (sc === S.scene) return;
      if (sc === 'ending' && !b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Sure?'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Ending'; }, 3000); return; }
      hostCall('scene', { scene: sc }, b);
    });
  }

  // ---- Game tab: the link box, seat pickers, tonight's list
  const loginOn = () => !!S.obsLogin && Date.now() - S.obsLogin < 20 * 60e3; // the server's limit too
  // The games a host can pick. link: played on another site, so it asks for a link; start: the host action that opens it right here.
  // A game module's tile shows once the server offers it (S.gm). BGA is always there.
  const PICK = [
    { kind: 'bga', name: 'Board Game Arena', icon: '/assets/logo-bga.webp', hint: 'Paste a table link', link: { ph: 'boardgamearena.com/table?table=…', site: 'https://boardgamearena.com/gamelist', open: 'Open Board Game Arena',
      how: 'Create the table on BGA, then paste the address of its page here (or the link from its share button).' } },
    { kind: 'codenames', name: 'Codenames', icon: '/assets/logo-codenames.png', hint: 'Paste a room link', link: { ph: 'codenames.game/r/…', site: 'https://codenames.game/', open: 'Open Codenames',
      how: 'Create a room on codenames.game, then paste its link here. A spectator called <b>🤖 Boardgame Night</b> joins to follow the game: leave it off the teams.' } },
    { kind: 'secrethitler', name: 'Secret Hitler', icon: '/assets/secrethitler.svg', hint: 'Played here · 5–10', start: 'shNew' },
    // party games: one host's screen, everyone joins on the game's own page. Shown under their own heading
    { kind: 'gamecity', party: true, name: 'Game.City', icon: '/assets/logo-gamecity.png', hint: 'Game shows · up to 8', start: 'gcNew' },
    { kind: 'jackbox', party: true, name: 'Jackbox', icon: '/assets/logo-jackbox.png', hint: 'Share your screen · up to 8', start: 'psNew', args: { kind: 'jackbox' } },
    { kind: 'bigpotato', party: true, name: 'Big Potato', icon: '/assets/logo-bigpotato.png', hint: 'Share your screen · up to 8', start: 'psNew', args: { kind: 'bigpotato' } },
    { kind: 'party', party: true, name: 'Another party game', icon: '/assets/party.svg', hint: 'Share your screen · any join link', start: 'psNew', args: { kind: 'party' } },
  ];
  // games played in the room (play/*.js on the server) come with the state: nothing to add here
  const picks = () => [...PICK.filter(offered), ...(S.gm || []).filter(m => m.native).map(m => ({ kind: m.kind, name: m.name, icon: `/assets/${m.kind}.svg`, hint: m.hint, start: 'playNew', args: { kind: m.kind } }))];
  const offered = g => g.kind === 'bga' || (S.gm || []).some(m => m.kind === g.kind), kindOf = t => t ? t.kind || 'bga' : '';
  let pick = '', pickT = ''; // '' = the current game (or the tiles when there's none), 'menu' = the tiles, or the kind whose link we're asking for
  const setPick = k => { pick = k; $('#pGame')._sig = ''; drawGame(); const i = $('#hLink'); if (i) i.focus(); };
  const tiles = l => `<div class=gpick>${l.map(x => `<button data-pick=${x.kind}><img src="${x.icon}" alt=""><b>${x.name}</b><span>${x.hint}</span></button>`).join('')}</div>`;
  window.hostGameTop = () => {
    if (!H()) return '';
    const t = S.table, tid = t ? t.id + ':' + t.t : ''; if (tid !== pickT) { pickT = tid; pick = ''; } // a new table (or none): start over
    const back = t => `<button class="link small" data-pick="${t}">← ${t ? 'All games' : 'Back'}</button>`, g = picks().find(x => x.kind === pick && x.link);
    if (g) return `<div class=card><div class=gphead><img src="${g.icon}" alt=""><h3>${g.name}</h3>${back('menu')}</div>
      <div class="small muted" style="margin:0 0 10px">${g.link.how} <a href="${g.link.site}" target=_blank rel=noopener>${g.link.open} ↗</a></div>
      <div class=copyrow><input class=field id=hLink aria-label="${g.name} link" placeholder="${g.link.ph}" autocomplete=off spellcheck=false><button class="btn pri" id=hSend>Send to players</button></div></div>`;
    if (!t || pick === 'menu') return `<div class=card><div class=gphead><h3>What are you playing?</h3>${t ? back('') : ''}</div>
      ${tiles(picks().filter(x => !x.party))}<h4 class=gsec>Party games</h4><p class="small muted" style="margin:0 0 10px">One host runs the game on their screen. Everyone sees it here and joins with its code.</p>${tiles(picks().filter(x => x.party))}</div>`;
    const cnT = t.kind === 'codenames', gu = window.GAME_UI && GAME_UI[t.kind], src = gu ? gu.site : cnT ? 'Codenames' : 'BGA', cur = picks().find(x => x.kind === kindOf(t));
    return `<div class=card><div class=gphead>${cur ? `<img src="${cur.icon}" alt="">` : ''}<div><h3>${cur && t.kind !== 'party' ? cur.name : esc(t.gameName)}</h3><div class="small muted">${gu && gu.inApp ? 'Played here, in the Game tab' : cnT ? 'Room ' + esc(t.id.slice(3)) : 'Table ' + esc(t.id)}${t.url ? ` · <a href="${esc(t.url)}" target=bga rel=noopener>open</a>` : ''}</div></div>
        <button class="btn sm" data-pick=menu title="Pick another game, or send another link">Change</button></div>
      ${cnT ? `<div class="small muted" style="margin-bottom:10px">A spectator called <b>🤖 Boardgame Night</b> joins the room to follow the game. Leave it off the teams.</div>` : ''}
      ${gu && gu.native ? '' : `<div class=row2><button class="btn sm" id=hNext title="Clears the table and seats; tonight's list stays">Next game</button>
        ${!t.ended ? `<button class="btn sm ghost" id=hFinish title="Use this if the result didn't come through from ${src}">Record result…</button>` : ''}<button class="btn sm ghost" id=hRefresh title="Read the game from ${src} again now">Refresh</button></div>`}</div>`;
  };
  window.hostWireGame = box => {
    if (!H()) return;
    const inp = box.querySelector('#hLink');
    if (inp) {
      const go = async () => { const v = inp.value.trim(); if (!v) { inp.focus(); return; } const r = await hostCall('table', { url: v }, box.querySelector('#hSend')); if (r) { inp.value = ''; setPick(''); toast('Table sent', 'Everyone can open it now'); } };
      box.querySelector('#hSend').onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); };
    }
    const nx = box.querySelector('#hNext'); if (nx) nx.onclick = () => { if (confirm('Clear this table and its seats for the next game? Tonight\'s list is kept.')) hostCall('nextGame', {}, nx); };
    box.querySelectorAll('[data-pick]').forEach(b => b.onclick = async () => {
      const g = picks().find(x => x.kind === b.dataset.pick); if (!g || g.link) return setPick(b.dataset.pick);
      const now = kindOf(S.table); if (now && !confirm(now === g.kind ? `Start a new ${g.name} game? Everyone joins again.` : `Replace the current game with ${g.name}?`)) return;
      if (await hostCall(g.start, g.args || {}, b)) setPick('');
    });
    const rf = box.querySelector('#hRefresh'); if (rf) rf.onclick = () => hostCall('refresh', {}, rf);
    const fi = box.querySelector('#hFinish'); if (fi) fi.onclick = () => {
      const gu = S.table && window.GAME_UI && GAME_UI[S.table.kind];
      if (gu && gu.teams) { // a game module won by a team (Secret Hitler)
        menuAt(fi, `<div class=mh>Who won?</div>${gu.teams.map(([k, l]) => `<button data-t=${k}>🏆 ${esc(l)}</button>`).join('')}<div class=sep></div><button data-t="">No winner</button>`,
          m => m.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; closeMenu(); hostCall('finish', { team: b.dataset.t || null }); });
        return;
      }
      if (S.table && S.table.kind === 'codenames') { // Codenames is won by a team
        menuAt(fi, `<div class=mh>Which team won?</div><button data-t=red>🏆 Red team</button><button data-t=blue>🏆 Blue team</button><div class=sep></div><button data-t="">No winner</button>`,
          m => m.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; closeMenu(); hostCall('finish', { team: b.dataset.t || null }); });
        return;
      }
      if (!S.seats.length) { if (confirm('Record this game with no winner?')) hostCall('finish', {}, fi); return; }
      menuAt(fi, `<div class=mh>Who won?</div>${S.seats.map(x => `<button data-w="${esc(x.bgaId)}">🏆 ${esc(x.bgaName)}</button>`).join('')}<div class=sep></div><button data-w="">No winner</button>`,
        m => m.onclick = e => { const b = e.target.closest('[data-w]'); if (!b) return; closeMenu(); hostCall('finish', { winners: b.dataset.w ? [b.dataset.w] : [] }); });
    };
    box.querySelectorAll('[data-assign]').forEach(s => s.onchange = () => hostCall('assign', { bgaId: s.dataset.assign, personId: s.value || null }));
    box.querySelectorAll('[data-delgame]').forEach(b => b.onclick = () => { const g = S.games[+b.dataset.delgame]; if (g && confirm(`Remove ${g.gameName || 'this game'} from tonight's list?`)) hostCall('delGame', { i: +b.dataset.delgame }); });
  };

  // ---- camera tile menu
  window.hostTile = (id, el, top, wireTop) => {
    if (!H()) return;
    const p = byId(id), m = mine(); if (!p) return;
    const seat = seatOf(p.id), isMe = p.id === m.id;
    const seatSel = S.seats.length && !(S.table && S.table.play) ? `<div class=small style="padding:6px 10px 0;color:var(--dim)">BGA seat</div><select class=field id=tSeat><option value="">None</option>${S.seats.map(x => {
      const o = x.personId && x.personId !== p.id && byId(x.personId); return `<option value="${esc(x.bgaId)}"${seat && seat.bgaId === x.bgaId ? ' selected' : ''}>${esc(x.bgaName)}${o ? ' (' + esc(o.name) + ')' : ''}</option>`; }).join('')}</select>` : '';
    menuAt(el, `<div class=mh>${esc(p.name)}${p.role === 'owner' ? ' · owner' : p.role === 'host' ? ' · host' : ''}</div>${top || ''}${top ? '<div class=sep></div>' : ''}${seatSel}
      <button data-t=away>${p.away ? '✅ Playing this game' : '💤 Not playing this game'}</button>
      <button data-t=mute>${p.muted ? '🔊 Unmute on stream' : '🔇 Mute on stream'}</button>
      ${p.role === 'owner' ? '' : `<button data-t=role>${p.role === 'host' ? '⬇ Remove co-host' : '⭐ Make co-host'}</button>`}
      ${m.role === 'owner' && !isMe ? '<button data-t=owner>👑 Make owner</button>' : ''}
      ${p.role === 'owner' || isMe ? '' : '<div class=sep></div><button data-t=remove class=danger>Remove from room</button>'}`, menu => {
      if (wireTop) wireTop(menu);
      const ss = menu.querySelector('#tSeat');
      if (ss) ss.onchange = () => {
        if (ss.value) hostCall('assign', { bgaId: ss.value, personId: p.id }); else if (seat) hostCall('assign', { bgaId: seat.bgaId, personId: null });
        closeMenu();
      };
      menu.onclick = e => {
        const b = e.target.closest('[data-t]'); if (!b) return; const t = b.dataset.t; closeMenu();
        if (t === 'away') hostCall('away', { id: p.id, away: !p.away });
        if (t === 'mute') hostCall('mute', { id: p.id, muted: !p.muted });
        if (t === 'role') hostCall('role', { id: p.id, role: p.role === 'host' ? 'player' : 'host' });
        if (t === 'owner' && confirm(`Make ${p.name} the owner? You stay a host.`)) hostCall('owner', { id: p.id });
        if (t === 'remove' && confirm(`Remove ${p.name} from the room?`)) hostCall('remove', { id: p.id });
      };
    });
  };

  // ---- ⋯ menu extras
  window.hostMenu = () => H() ? `<div class=sep></div><button data-a=sum>⬇ Download tonight's summary</button><button data-a=obsreload>↻ Reload the BGA source in OBS</button>${mine().role === 'owner' ? '<button data-a=close class=danger>Close the room…</button>' : ''}` : '';
  window.hostMenuAct = async k => {
    closeMenu();
    if (k === 'sum') {
      const d = await hostCall('summary'); if (!d) return;
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
      a.download = `boardgame-night-${CODE}-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    if (k === 'obsreload') { await hostCall('obs', { cmd: 'reload' }); toast('Sent to OBS', S.obs && S.obs.ok ? '' : "The overlay hasn't reported an OBS connection, so this may do nothing"); }
    if (k === 'close') {
      if (!confirm(`Close ${S.name} for everyone? The room, tonight's list and pictures are deleted. Download the summary first if you want it.`)) return;
      if (await hostCall('close')) { delete rooms[CODE]; keep('bgn.rooms', rooms); location.href = '/'; }
    }
  };

  // ---- Join requests tab (with camera previews, viewed only while the tab is open)
  let known = new Set(), first = true;
  window.hostLobby = list => {
    if (!H()) return;
    const fresh = list.filter(e => !known.has(e.id)); known = new Set(list.map(e => e.id));
    if (!first && fresh.length && phase === 'game') toast('👋 ' + fresh.map(e => e.name).join(', '), 'wants to join · Join requests tab', 6000);
    first = false; barSig = ''; drawBar(); drawJoin(); render();
  };
  extraWant = () => H() && curTab === 'join' ? lobby.map(e => e.sid) : [];
  const previews = new Map();
  extraStream = (sid, ms) => { if (ms) previews.set(sid, ms); else previews.delete(sid); const v = document.querySelector(`.jr[data-sid="${sid}"] video`); if (v) attach(v, ms); };
  function attach(v, ms) { const pv = v.parentElement; if (ms) { v.muted = true; v.srcObject = ms; v.play().catch(() => {}); } else v.srcObject = null; pv.classList.toggle('has', !!ms && ms.getVideoTracks().length > 0); }
  let joinSig = '';
  function drawJoin() {
    const box = $('#pJoin'), sig = JSON.stringify(lobby) + people().length;
    if (sig === joinSig) return; joinSig = sig;
    box.innerHTML = !lobby.length ? `<div class="card muted" style="text-align:center">Nobody is waiting.<br><span class=small>Share ${S.named ? 'the room name' : 'the code'} <b class=code>${esc(SHOW)}</b> or the link: <a href="#" id=jCopy>copy</a></span></div>`
      : lobby.map(e => `<div class=jr data-sid="${esc(e.sid)}"><div class=pv><video autoplay playsinline muted></video><div class=face>${faceHTML(e)}</div></div>
        <div class=nm><b>${esc(e.name)}</b><span class="small muted">${e.on ? 'waiting' : 'page closed'}${e.micOff ? ' · mic off' : ''}${e.match ? ' · same name as someone here' : ''}</span>
        <div class=row2 style="margin-top:6px"><button class="btn sm green" data-in="${e.id}">Let in</button><button class="btn sm ghost" data-no="${e.id}">Deny</button></div></div></div>`).join('');
    box.querySelectorAll('.jr').forEach(r => { const ms = previews.get(r.dataset.sid) || vid.live.get(r.dataset.sid); if (ms) attach(r.querySelector('video'), ms); });
    box.querySelectorAll('[data-in]').forEach(b => b.onclick = () => hostCall('admit', { id: b.dataset.in }, b));
    box.querySelectorAll('[data-no]').forEach(b => b.onclick = () => hostCall('deny', { id: b.dataset.no }, b));
    const c = box.querySelector('#jCopy'); if (c) c.onclick = e => { e.preventDefault(); copyText(location.origin + '/r/' + LINK, 'Join link for ' + SHOW); };
  }
  window.hostTab = t => { if (t === 'join') drawJoin(); if (t === 'stream') { streamSig = ''; drawStream(); } };

  // ---- banner: a big message over the stream for a few seconds (also a toast on everyone's page)
  let lastBan = { title: '', sub: '', color: 'blue', sec: 6 };
  function bannerMenu(anchor) {
    const b = lastBan, col = { blue: 'Blue', amber: 'Amber', green: 'Green', red: 'Red' };
    menuAt(anchor, `<div class=mh>Banner on stream</div><div style="padding:6px 10px;display:flex;flex-direction:column;gap:8px;min-width:280px">
      <input class=field id=bnT maxlength=60 placeholder="Banner" value="${esc(b.title)}"><input class=field id=bnS maxlength=120 placeholder="Smaller line (optional)" value="${esc(b.sub)}">
      <div class=kv><select class=field id=bnC>${Object.entries(col).map(([k, v]) => `<option value=${k}${b.color === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
       <select class=field id=bnD>${[4, 6, 10, 20].map(n => `<option value=${n}${b.sec === n ? ' selected' : ''}>${n} s</option>`).join('')}</select></div>
      <button class="btn pri" id=bnGo style="justify-content:center">Show</button></div>`, m => {
      const go = async () => {
        lastBan = { title: m.querySelector('#bnT').value.trim(), sub: m.querySelector('#bnS').value.trim(), color: m.querySelector('#bnC').value, sec: +m.querySelector('#bnD').value };
        if (await hostCall('banner', lastBan, m.querySelector('#bnGo'))) closeMenu();
      };
      m.querySelector('#bnGo').onclick = go; m.querySelectorAll('input').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') go(); });
      m.querySelector('#bnT').focus();
    });
  }
  // ---- music: "Listen here" plays the same as the overlay in this tab, so a host can check it
  let preview = null;
  function listen(btn) {
    if (preview) { preview.set(Object.assign({}, MUSIC0, S.music, { src: '' }), false); preview = null; btn.textContent = 'Listen here'; return; }
    let box = document.getElementById('musicPrev'); if (!box) { box = document.createElement('div'); box.id = 'musicPrev'; box.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:200px;opacity:0;pointer-events:none;overflow:hidden'; document.body.append(box); }
    preview = nmjMusic(box, { onTitle: t => { const n = document.getElementById('muNow'); if (n) n.textContent = t ? '♪ ' + t : ''; } });
    preview.set(Object.assign({}, MUSIC0, S.music, { paused: false }), true); btn.textContent = 'Stop listening';
  }
  function musicHTML() {
    const m = Object.assign({}, MUSIC0, S.music), pr = MUSIC_PRESETS.find(p => p.id === m.src);
    return `<div class=sec><h3>Sounds from games</h3><label class=chk><input type=checkbox data-mu=games ${m.games !== false ? 'checked' : ''}> Play them on the stream (Articulate\'s buzzers)</label></div><div class=sec><h3>Music</h3>
      <select class=field id=muSrc><option value="">Off</option>${MUSIC_PRESETS.map(p => `<option value="${p.id}"${m.src === p.id ? ' selected' : ''}>${esc(p.name)} · ${esc(p.genre)}</option>`).join('')}<option value=custom${m.src === 'custom' ? ' selected' : ''}>Custom link…</option></select>
      ${pr ? `<p class="small muted" style="margin:6px 0 0">${esc(pr.terms)} <a href="${esc(pr.more)}" target=_blank rel=noopener>More</a></p>` : ''}
      ${m.src === 'custom' ? `<label class=lb>YouTube video, playlist or /channel/UC… link, or a direct audio URL</label><input class=field id=muUrl maxlength=300 value="${esc(m.url)}" placeholder="https://…">
        <label class=lb>Credit shown with it</label><input class=field id=muCred maxlength=120 value="${esc(m.credit)}"><div style="margin-top:6px"><button class="btn sm" id=muSave>Save link</button></div>
        ${m.url && !musicSource(m) ? '<p class="err small" style="margin:6px 0 0">That link can\'t be played. For a channel use its /channel/UC… link.</p>' : ''}` : ''}
      ${m.src ? `<label class=lb>Volume ${m.vol}</label><input type=range min=0 max=100 step=5 id=muVol value=${m.vol} style="width:100%">
      <div class=row2 style="margin-top:4px">${[['starting', 'Starting'], ['hosts', 'Hosts (quieter)'], ['brk', 'Break'], ['ending', 'Ending']].map(([k, n]) => `<label class=chk><input type=checkbox data-mu=${k}${m[k] !== false ? ' checked' : ''}> ${n}</label>`).join('')}</div>
      <label class=chk style="margin-top:6px"><input type=checkbox data-mu=shuffle${m.shuffle ? ' checked' : ''}> Shuffle playlists</label>
      <label class=chk style="margin-top:6px"><input type=checkbox data-mu=show${m.show ? ' checked' : ''}> Show "now playing" on stream</label>
      <label class=chk style="margin-top:6px"><input type=checkbox data-mu=paused${m.paused ? ' checked' : ''}> Paused (everywhere)</label>
      <div class=row2 style="margin-top:8px"><button class="btn sm ghost" id=muPrev>${preview ? 'Stop listening' : 'Listen here'}</button><span class="small muted" id=muNow></span></div>` : ''}
      <p class="small muted" style="margin:6px 0 0">Plays in the overlay on the scenes ticked, never during the game. Add <span class=code>?nomusic</span> to an overlay URL to keep it quiet there.</p></div>`;
  }
  function wireMusic(box) {
    const q = s => box.querySelector(s);
    q('#muSrc').onchange = e => hostCall('music', { src: e.target.value });
    if (q('#muSave')) q('#muSave').onclick = e => hostCall('music', { url: q('#muUrl').value, credit: q('#muCred').value }, e.target);
    if (q('#muVol')) q('#muVol').onchange = e => { hostCall('music', { vol: +e.target.value }); e.target.blur(); };
    box.querySelectorAll('[data-mu]').forEach(c => c.onchange = () => hostCall('music', { [c.dataset.mu]: c.checked }));
    if (q('#muPrev')) q('#muPrev').onclick = e => listen(e.target);
  }
  // ---- background picture: default glow, drifting gradient or a picture (link or upload), with zoom/position/darken/blur
  const BG0 = { mode: 'default', url: '', zoom: 1, x: 50, y: 50, dim: 0, blur: 0, game: false };
  const bgSliders = [['zoom', 'Zoom', 1, 2.5, .05], ['x', 'Left ↔ right', 0, 100, 1], ['y', 'Top ↕ bottom', 0, 100, 1], ['dim', 'Darken', 0, .85, .05], ['blur', 'Blur', 0, 20, 1]];
  function bgHTML() {
    const g = Object.assign({}, BG0, S.bg), own = /^\/r\/[A-Z0-9]{3,20}\/av\/bg-/.test(g.url);
    return `<div class=sec><h3>Background</h3>
      <select class=field id=bgMode><option value=default>Boardgame Night glow</option><option value=gradient>Drifting gradient</option><option value=custom>Picture</option></select>
      ${g.mode === 'custom' ? `${g.url ? `<div class=bgprev style="background-image:url(${esc(JSON.stringify(g.url))});background-position:${g.x}% ${g.y}%"></div>` : ''}
        <label class=lb>Picture link${own ? ' (uploaded)' : ''}</label><div class=copyrow><input class=field id=bgUrl maxlength=500 value="${own ? '' : esc(g.url)}" placeholder="${own ? 'Uploaded picture' : 'https://…'}"><button class="btn sm" id=bgSave>Use link</button></div>
        <div class=row2 style="margin-top:6px"><label class="btn sm ghost" style="cursor:pointer">Upload a picture<input type=file id=bgFile accept="image/jpeg,image/png,image/webp" hidden></label><span class="small muted">JPEG, PNG or WebP, 8 MB at most. 1920×1080 or bigger looks best.</span></div>` : ''}
      ${bgSliders.filter(([k]) => g.mode === 'custom' || k === 'dim').map(([k, n, lo, hi, st]) => `<label class=lb>${n} <span id=bgv_${k}>${k === 'dim' ? Math.round(g[k] * 100) + '%' : g[k]}</span></label><input type=range data-bg=${k} min=${lo} max=${hi} step=${st} value=${g[k]} style="width:100%">`).join('')}
      <label class=chk style="margin-top:8px"><input type=checkbox id=bgGame${g.game ? ' checked' : ''}> Also round the table during the game</label>
      ${g.mode === 'custom' ? '<div style="margin-top:8px"><button class="btn sm ghost" id=bgReset>Reset zoom and position</button></div>' : ''}
      <p class="small muted" style="margin:6px 0 0">Shows behind the Starting, Break and Ending screens.</p></div>`;
  }
  function wireBg(box) {
    const q = s => box.querySelector(s);
    q('#bgMode').value = (S.bg && S.bg.mode) || 'default';
    q('#bgMode').onchange = e => hostCall('bg', { mode: e.target.value });
    q('#bgGame').onchange = e => hostCall('bg', { game: e.target.checked });
    let t = 0;
    box.querySelectorAll('[data-bg]').forEach(r => {
      const k = r.dataset.bg, show = () => { const v = box.querySelector('#bgv_' + k); if (v) v.textContent = k === 'dim' ? Math.round(r.value * 100) + '%' : r.value; };
      r.oninput = () => { show(); clearTimeout(t); t = setTimeout(() => hostCall('bg', { [k]: +r.value }), 150); }; // the overlay follows while dragging
      r.onchange = () => { clearTimeout(t); hostCall('bg', { [k]: +r.value }); r.blur(); };
    });
    if (q('#bgSave')) q('#bgSave').onclick = e => hostCall('bg', { url: q('#bgUrl').value.trim(), mode: 'custom' }, e.target);
    if (q('#bgReset')) q('#bgReset').onclick = e => hostCall('bg', { zoom: 1, x: 50, y: 50, blur: 0 }, e.target);
    if (q('#bgFile')) q('#bgFile').onchange = async e => {
      const f = e.target.files[0]; if (!f) return; if (f.size > 8e6) return toast('Picture too big', '8 MB at most');
      try {
        const r = await fetch(API + '/bgimg', { method: 'POST', headers: { 'X-Key': mineR.key, 'Content-Type': 'application/octet-stream' }, body: f }), j = await r.json().catch(() => ({}));
        if (!r.ok) return toast('Upload failed', j.error || '');
        toast('Background set');
      } catch { toast('Upload failed'); }
    };
  }
  // ---- Stream tab: scene, countdown, automatic switching, OBS links and status, texts, video, room
  let streamSig = '';
  function drawStream() {
    const box = $('#pStream'); if (box.hidden) return;
    const sig = JSON.stringify([S.scene, S.start, S.end, S.auto, S.obs, S.obsLogin, S.vdo, S.name, mine().role, S.store, S.music, S.bg]);
    if (sig === streamSig) return;
    if (box.contains(document.activeElement) && document.activeElement.matches('input:not([type]),input[type=text],input[type=range],textarea')) return; // don't redraw under someone typing or dragging
    streamSig = sig;
    const base = location.origin + '/r/' + LINK, v = S.vdo, obsSeen = S.obs && S.obs.t && Date.now() - S.obs.t < 120e3;
    const cp = (id, val) => `<div class=copyrow><input class=field readonly value="${esc(val)}" id=${id}><button class="btn sm" data-copy=${id}>Copy</button></div>`;
    box.innerHTML = `
     ${S.store && (S.store.err || S.store.warn) ? `<div class="card err small">${esc(S.store.err || S.store.warn)}</div>` : ''}
     <div class=sec><h3>On stream</h3><span class=seg data-seg>${Object.entries(sceneNames).map(([k, n]) => `<button data-scene=${k} class="${S.scene === k ? 'on' : ''}">${n}</button>`).join('')}</span></div>
     <div class=sec><h3>Countdown</h3><div class="small muted" style="margin-bottom:6px">${S.start.at ? 'Starts at ' + new Date(S.start.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'No countdown set'}</div>
      <div class=row2>${[5, 10, 15, 30].map(n => `<button class="btn sm" data-min=${n}>${n} min</button>`).join('')}<button class="btn sm ghost" data-add=-1>−1</button><button class="btn sm ghost" data-add=1>+1</button><button class="btn sm ghost" data-clear>Clear</button></div>
      <label class=chk style="margin-top:8px"><input type=checkbox id=sAuto ${S.start.auto ? 'checked' : ''}> Go live (Game) when it reaches zero</label></div>
     <div class=sec><h3>Automatic</h3>
      <label class=chk><input type=checkbox id=sBrk ${S.auto.brk ? 'checked' : ''}> Show Break 20 s after a game ends</label>
      <label class=chk style="margin-top:6px"><input type=checkbox id=sGame ${S.auto.game ? 'checked' : ''}> Back to Game when the next table starts</label></div>
     <div class=sec><h3>OBS</h3>
      <label class=lb>Overlay (Browser source, 1920×1080, on top)</label>${cp('oL', base + '/overlay')}
      <label class=lb>Portrait overlay (1080×1920)</label>${cp('oP', base + '/overlay/portrait')}
      <p class="small muted" style="margin:6px 0 0">What viewers get to see in each game is one of its settings, on the Game tab before you start.</p>
      <label class=lb>Table: BGA and Game.City (Browser source under the overlay, named BGA table)</label>${cp('oB', base + '/bga')}
      <p class="small muted" style="margin:8px 0 0">To switch tables by itself, turn on OBS's WebSocket server (Tools → WebSocket Server Settings), name the BGA source <b>BGA table</b>, and add <span class=code>#obs=PASSWORD</span> to the end of the overlay's URL. Without it, tick "Refresh browser when scene becomes active" on the BGA source.</p>
      <p class="small muted" style="margin:8px 0 0">Using a portrait scene too? Add the <b>same</b> source there (Add → Browser → Add Existing), under the portrait overlay. OBS then runs it once, so Game.City counts it as one screen. For Game.City put it at X 16, Y 840, size 1048×590.</p>
      <div style="margin-top:8px">${obsSeen ? (S.obs.ok ? '<span class="pill green">OBS connected</span>' : `<span class="pill red">OBS: ${esc(S.obs.msg || 'not connected')}</span>`) : '<span class=pill>No overlay with an OBS password running</span>'}
       <button class="btn sm ghost" id=sReload>Reload BGA source</button></div>${obsSeen && S.obs.hole && S.obs.hole.w ? `<p class="small muted" style="margin:6px 0 0">Table area: ${S.obs.hole.w}×${S.obs.hole.h} at ${S.obs.hole.x},${S.obs.hole.y}</p>` : ''}
      <label class=lb style="margin-top:14px">Sign OBS in to BGA</label>
      <p class="small muted" style="margin:0">BGA only shows a table to signed-in visitors, so OBS's BGA source needs an account. Use a spare BGA account that doesn't play tonight (it shows up as a spectator). Sign in once: OBS remembers it, also after a restart.</p>
      ${loginOn() ? `<div class=box style="margin-top:8px;padding:10px 12px;border-radius:10px;background:var(--bg3)"><span class="pill amber">BGA's sign-in page is in OBS</span>
        <ol class=small style="margin:8px 0 8px 18px;padding:0">
         <li>In OBS, right-click the <b>BGA table</b> source → <b>Interact</b>.</li>
         <li>Sign in with the spare account (tick "Remember me"). If you see BGA's home page, you're already signed in.</li>
         <li>Close the Interact window and click Done.</li></ol>
        <p class="small muted" style="margin:0 0 8px">${obsSeen && S.obs.ok ? 'The sign-in page is in the BGA source now. On the Game scene viewers see it in the table area, so do this on Starting or Break, or before you go live.' : 'No overlay with an OBS password is running, so OBS won\'t switch by itself: in the BGA source\'s properties click "Refresh cache of current page" (it opens the sign-in page), then sign in as above.'}</p>
        <button class="btn sm pri" id=sLoginDone>Done</button></div>`
        : `<div style="margin-top:8px"><button class="btn sm" id=sLogin>Sign OBS in to BGA…</button></div>`}</div>
     ${bgHTML()}
     ${musicHTML()}
     <div class=sec><h3>Screens</h3>
      <label class=lb>Starting screen title</label><input class=field id=sT1 maxlength=60 value="${esc(S.start.title)}" placeholder="${esc(S.name)}">
      <label class=lb>Starting screen line</label><input class=field id=sS1 maxlength=120 value="${esc(S.start.sub)}" placeholder="Board games with friends">
      <label class=lb>Ending screen title</label><input class=field id=sT2 maxlength=60 value="${esc(S.end.title)}" placeholder="Thanks for watching!">
      <label class=lb>Ending screen line</label><input class=field id=sS2 maxlength=120 value="${esc(S.end.sub)}" placeholder="">
      <div style="margin-top:8px"><button class="btn sm pri" id=sSave>Save texts</button></div></div>
     <div class=sec><h3>Video</h3>
      <label class=lb>Routing</label><select class=field id=vMode><option value=default>Full quality to everyone (browser to browser)</option><option value=lighter>Lighter: smaller copies to players, full to OBS</option><option value=meshcast>Meshcast relay: one upload each</option></select>
      <div class=kv style="margin-top:8px"><select class=field id=vRes>${[360, 480, 540, 720, 1080].map(h => `<option value=${h}${+v.res === h ? ' selected' : ''}>${h}p</option>`).join('')}</select>
       <select class=field id=vKbps>${[600, 1000, 1500, 2500, 4000].map(k => `<option value=${k}${+v.kbps === k ? ' selected' : ''}>${k} kbps</option>`).join('')}</select></div></div>
     <div class=sec><h3>Room</h3><div class=copyrow><input class=field id=rN maxlength=40 value="${esc(S.name)}"><button class="btn sm" id=rSave>Rename</button></div>
      <p class="small muted" style="margin:6px 0 0">Join link: ${esc(base)} · ${S.named ? 'room' : 'code'} <b class=code>${esc(SHOW)}</b></p></div>`;
    $('#vMode').value = v.mode || 'default';
    wireScenes(box);
    box.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copyText($('#' + b.dataset.copy).value));
    box.querySelectorAll('[data-min]').forEach(b => b.onclick = () => hostCall('countdown', { min: +b.dataset.min }, b));
    box.querySelectorAll('[data-add]').forEach(b => b.onclick = () => hostCall('countdown', { add: +b.dataset.add }, b));
    box.querySelector('[data-clear]').onclick = e => hostCall('countdown', { clear: true }, e.target);
    $('#sAuto').onchange = e => hostCall('countdown', { auto: e.target.checked });
    $('#sBrk').onchange = e => hostCall('stream', { brk: e.target.checked });
    $('#sGame').onchange = e => hostCall('stream', { game: e.target.checked });
    $('#sReload').onclick = e => hostCall('obs', { cmd: 'reload' }, e.target);
    const li = $('#sLogin'), ld = $('#sLoginDone');
    if (li) li.onclick = e => hostCall('obs', { cmd: 'login', on: true }, e.target);
    if (ld) ld.onclick = async e => { if (await hostCall('obs', { cmd: 'login', on: false }, e.target)) { await hostCall('obs', { cmd: 'reload' }); toast('OBS is back on the table', 'If the table still asks you to sign in, try again'); } };
    $('#sSave').onclick = async e => { if (await hostCall('stream', { title: $('#sT1').value, sub: $('#sS1').value, endTitle: $('#sT2').value, endSub: $('#sS2').value }, e.target)) { e.target.blur(); toast('Saved'); } };
    $('#vMode').onchange = e => hostCall('vdo', { mode: e.target.value });
    $('#vRes').onchange = e => hostCall('vdo', { res: +e.target.value });
    $('#vKbps').onchange = e => hostCall('vdo', { kbps: +e.target.value });
    $('#rSave').onclick = e => hostCall('room', { name: $('#rN').value }, e.target);
    wireMusic(box); wireBg(box);
  }
  window.hostRender = () => { if (preview) preview.set(Object.assign({}, MUSIC0, S.music, { paused: false }), true); if (!H()) return; drawBar(); if (curTab === 'join') drawJoin(); if (curTab === 'stream') drawStream(); };
})();
