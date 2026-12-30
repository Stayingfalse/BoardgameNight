// Video layer. Three routings, picked by a host (S.vdo.mode):
//  - 'default': VDO.Ninja SDK, browser to browser. Every player sends each viewer (other players + each OBS source) a full-quality copy.
//  - 'lighter': same connections, but copies going to other players' small tiles (and the host's previews) are capped at S.vdo.liteKbps
//    and ~360p; OBS still gets full quality. Viewers say who they are with a view label ('bgnplayer' / 'bgnobs').
//  - 'meshcast': each player uploads ONE copy to VDO.Ninja's free Meshcast relay over WHIP and everyone pulls it over WHEP
//    (S.vdo.mcBase, default https://cae1.meshcast.io). Needs whip-client.js / whep-client.js from the same SDK package.
// Sharing a screen (game-jackbox.js): the page that shares makes a second nmjVideo just to send it, with its own quality in config: players' copies capped
// at liteKbps and liteH lines, sound at audioKbps. Everyone else watches it with the instance that has the cameras (one more id in setWant).
// The SDK scripts load from the CDN before this file. In the SDK routings every page joins the room's VDO.Ninja room (state.vdo.room), so a viewer
// is told when a camera starts after it connected. salt 'vdo.ninja' + the default password keep streams viewable on vdo.ninja itself:
// https://vdo.ninja/?view=SID&room=ROOM&solo
const VDO_LITE_LABELS = ['bgnplayer'];
function nmjVideo({ onStream, onGone, role = 'obs' } = {}) {
  let sdk = null, room = '', ready = null, pubSid = '', pubArgs = null, mode = '', cfg = {};
  const want = new Set(), live = new Map(), bySid = new Map(), label = 'bgn' + role;
  const gone = sid => { if (!live.has(sid)) return; live.delete(sid); onGone && onGone(sid); };
  // one MediaStream per remote player; a fresh one each time a track arrives so <video> elements pick up late or replaced tracks
  const addTrack = (sid, track) => {
    const old = live.get(sid), keep = old ? old.getTracks().filter(t => t.kind !== track.kind && t.readyState === 'live') : [];
    const ms = new MediaStream([...keep, track]); live.set(sid, ms); onStream && onStream(sid, ms);
  };
  const p2p = () => mode !== 'meshcast';

  // ---------- SDK (default / lighter)
  const viewing = sid => {
    if (!sdk) return false;
    for (const [, c] of sdk.connections) { const v = c.viewer; if (v && v.streamID === sid && v.pc && !/failed|closed/.test(v.pc.connectionState)) return true; }
    return false;
  };
  const view = sid => { if (sdk && sdk.state.roomJoined && want.has(sid) && !viewing(sid)) sdk.view(sid, { audio: true, video: true, label }).catch(() => {}); };
  function sdkStart() {
    const s = sdk = new VDONinjaSDK({ salt: 'vdo.ninja' });
    s.addEventListener('track', ({ detail: d }) => { const sid = d.streamID; if (s !== sdk || !sid || !want.has(sid)) return; bySid.set(d.uuid, sid); addTrack(sid, d.track); });
    s.addEventListener('peerDisconnected', ({ detail: d }) => {
      const sid = bySid.get(d.uuid); if (s !== sdk || !sid || d.type === 'publisher') return; // 'publisher' = someone stopped viewing us
      setTimeout(() => { if (!viewing(sid)) { bySid.delete(d.uuid); gone(sid); } }, 1500);
    });
    s.addEventListener('videoaddedtoroom', ({ detail: d }) => { if (s === sdk && d && d.streamID) setTimeout(() => view(d.streamID), 300); });
    s.addEventListener('listing', () => { if (s === sdk) want.forEach(view); });
    s.addEventListener('peerInfo', () => { if (s === sdk) setTimeout(capViewers, 200); }); // a viewer told us who it is
    ready = (async () => { await s.connect(); await s.joinRoom({ room }); want.forEach(view); })();
    ready.catch(e => console.warn('VDO.Ninja connection failed:', e));
  }
  function sdkStop() { if (sdk) { const s = sdk; sdk = null; s.disconnect(); } ready = null; bySid.clear(); }
  // 'lighter': cap the video going to player/host viewers. The SDK applies the full-quality settings to every connection; this
  // overrides the player ones, and runs again on a timer because renegotiation re-applies the SDK's settings.
  const capped = new Set();
  function capViewers() {
    if (!sdk || !pubSid) return;
    const lite = mode === 'lighter', bps = (+cfg.liteKbps || 350) * 1000, full = (+cfg.kbps || 1500) * 1000;
    for (const [, c] of sdk.connections) {
      const p = c.publisher; if (!p || !p.pc) continue;
      const small = lite && p.info && VDO_LITE_LABELS.includes(p.info.label);
      for (const snd of p.pc.getSenders()) {
        if (!snd.track || snd.track.kind !== 'video' || (!small && !capped.has(snd))) continue;
        const prm = snd.getParameters(); if (!prm.encodings || !prm.encodings.length) continue;
        const h = snd.track.getSettings().height || 720, e = prm.encodings[0];
        const w = small ? { maxBitrate: bps, scaleResolutionDownBy: Math.max(1, h / (+cfg.liteH || 360)) } : { maxBitrate: full, scaleResolutionDownBy: 1 }; // un-cap after leaving 'lighter'
        if (small) capped.add(snd); else capped.delete(snd);
        if (e.maxBitrate === w.maxBitrate && Math.abs((e.scaleResolutionDownBy || 1) - w.scaleResolutionDownBy) < .01) continue;
        Object.assign(e, w); snd.setParameters(prm).catch(() => {});
      }
    }
  }
  const capT = setInterval(capViewers, 5000);

  // ---------- Meshcast (WHIP up, WHEP down)
  let mcPub = null, mcPubTimer = null; const mcViews = new Map();
  const mcURL = (kind, sid) => (cfg.mcBase || 'https://cae1.meshcast.io').trim().replace(/\/+$/, '') + '/' + kind + '/' + encodeURIComponent(sid);
  function mcPublish() {
    clearTimeout(mcPubTimer); if (mcPub) { mcPub.stop().catch(() => {}); mcPub = null; }
    if (!pubArgs || mode !== 'meshcast') return;
    const c = mcPub = new WHIPClient(mcURL('whip', pubArgs.sid), { videoBitrate: +cfg.kbps || 1500, ...(cfg.audioKbps ? { audioBitrate: +cfg.audioKbps } : {}) });
    const retry = () => { if (mcPub !== c) return; mcPub = null; c.stop().catch(() => {}); mcPubTimer = setTimeout(mcPublish, 4000); };
    c.addEventListener('connectionstate', ({ detail }) => { if (/failed|closed/.test(detail.state)) retry(); });
    c.addEventListener('error', retry);
    c.publish(pubArgs.stream).catch(retry);
  }
  function mcView(sid) {
    if (mcViews.has(sid)) return;
    const v = { c: null, t: null, wait: 3000 }; mcViews.set(sid, v);
    const go = () => {
      if (mcViews.get(sid) !== v) return;
      const c = v.c = new WHEPClient(mcURL('whep', sid));
      // not published yet (or dropped): try again, backing off to every 30s for seats nobody is using
      const fail = () => { if (v.c !== c) return; v.c = null; c.stop().catch(() => {}); gone(sid); v.t = setTimeout(go, v.wait); v.wait = Math.min(30e3, v.wait * 2); };
      c.addEventListener('track', ({ detail: d }) => { if (v.c === c) { v.wait = 3000; addTrack(sid, d.track); } });
      c.addEventListener('connectionstate', ({ detail }) => { if (/failed|closed/.test(detail.state)) fail(); });
      c.addEventListener('disconnected', () => setTimeout(() => { if (v.c === c && c.pc && /disconnected|failed/.test(c.pc.iceConnectionState)) fail(); }, 4000));
      c.addEventListener('error', fail);
      c.view().catch(fail);
    };
    go();
  }
  function mcUnview(sid) { const v = mcViews.get(sid); if (!v) return; mcViews.delete(sid); clearTimeout(v.t); if (v.c) { const c = v.c; v.c = null; c.stop().catch(() => {}); } gone(sid); }
  function mcStop() { clearTimeout(mcPubTimer); if (mcPub) { mcPub.stop().catch(() => {}); mcPub = null; } [...mcViews.keys()].forEach(mcUnview); }

  // ---------- public API
  // call with the state on every update: (re)connects when the room or routing changes, and applies quality changes live
  function config(S) {
    const v = S.vdo || {}, m = ['lighter', 'meshcast'].includes(v.mode) ? v.mode : 'default';
    const prev = mode, wasP2P = prev && p2p(), prevCfg = cfg; cfg = v; mode = m;
    const media = vdoMedia(S);
    if (!prev || wasP2P !== p2p() || (p2p() && v.room !== room)) { // first call, or switching between SDK and Meshcast, or new room
      if (prev) { if (wasP2P) sdkStop(); else mcStop(); live.forEach((_, sid) => gone(sid)); }
      room = v.room || '';
      const again = pubArgs; pubSid = '';
      if (p2p()) { if (room) sdkStart(); want.forEach(view); if (again) api.publish(again.stream, again.sid, again.label, media, true).catch(() => {}); }
      else { want.forEach(mcView); if (again) { pubSid = again.sid; mcPublish(); } }
      return ready || Promise.resolve();
    }
    if (p2p() && pubSid && (prev !== m || prevCfg.kbps !== v.kbps || prevCfg.res !== v.res || prevCfg.liteKbps !== v.liteKbps)) {
      sdk.updatePublisherMedia({ media }).then(() => capViewers()).catch(() => {}); // lighter -> default puts the full settings back
    }
    if (!p2p() && pubArgs && (prevCfg.kbps !== v.kbps || prevCfg.mcBase !== v.mcBase)) mcPublish();
    if (!p2p() && prevCfg.mcBase !== v.mcBase) [...mcViews.keys()].forEach(sid => { mcUnview(sid); if (want.has(sid)) mcView(sid); });
    return ready || Promise.resolve();
  }
  const api = {
    config,
    live,
    get mode() { return mode; },
    setWant(sids) {
      const next = new Set(sids.filter(Boolean));
      for (const sid of want) if (!next.has(sid)) { want.delete(sid); if (p2p()) { if (sdk) try { sdk.stopViewing(sid); } catch {} gone(sid); } else mcUnview(sid); }
      for (const sid of next) if (!want.has(sid)) { want.add(sid); if (p2p()) view(sid); else mcView(sid); }
    },
    // publish (or re-publish under a new sid, e.g. after asking to join again); a no-op if already publishing that sid unless
    // force (needed when a camera is added or removed, since replaceTrack only swaps one track for another)
    async publish(stream, sid, lbl, media, force) {
      pubArgs = { stream, sid, label: lbl };
      if (!p2p()) { if (pubSid === sid && mcPub && !force) return; pubSid = sid; mcPublish(); return; }
      await ready; if (pubSid === sid && !force) return;
      if (pubSid) sdk.stopPublishing();
      await sdk.publish(stream, { streamID: sid, label: lbl, media }); pubSid = sid; setTimeout(capViewers, 1000);
    },
    get published() { return !!pubSid; },
    stop() { clearInterval(capT); pubArgs = null; pubSid = ''; want.clear(); sdkStop(); mcStop(); }, // for good (a screen that isn't shared any more)
    async replaceTrack(oldT, newT) {
      if (p2p()) { await sdk.replaceTrack(oldT, newT); capViewers(); return; }
      const snd = mcPub && mcPub.pc && mcPub.pc.getSenders().find(x => x.track === oldT); if (snd) await snd.replaceTrack(newT);
    },
  };
  return api;
}
// camera quality from the control panel: S.vdo.res (video height) and S.vdo.kbps (max video bitrate per viewer)
const vdoQ = S => { const v = S.vdo || {}, h = +v.res || 720; return { h, w: Math.round(h * 16 / 9), kbps: +v.kbps || 1500 }; };
const vdoMedia = S => { const q = vdoQ(S); return { video: { maxBitrate: q.kbps, resolution: { width: q.w, height: q.h }, frameRate: 30 }, ...(S.vdo && S.vdo.audioKbps ? { audio: { maxBitrate: +S.vdo.audioKbps } } : {}) }; };
// attach a stream to a <video>; if the browser blocks sound before a click, play muted and report it so the page can ask for a click
// Browsers only allow sound once the page has had a click/tap/key; after that every stream may play with sound (sticky activation).
// Only NotAllowedError means blocked: an AbortError just means a newer stream replaced this one (audio and video arrive one after
// the other, and each makes a fresh MediaStream), and treating that as blocked used to mute every new player until another click.
function playInto(el, stream, muted, onBlocked) {
  if (el.srcObject !== stream) el.srcObject = stream;
  el.muted = !!muted;
  const p = el.play(); if (!p) return;
  p.catch(e => {
    if (el.muted || (e && e.name !== 'NotAllowedError')) return;
    el.muted = true; el.play().catch(() => {}); onBlocked && onBlocked(el);
  });
}
// calls fn on every click/tap/key anywhere on the page (the gesture browsers want before sound), so no particular button is needed
function onGesture(fn) { ['pointerdown', 'keydown', 'touchend'].forEach(ev => addEventListener(ev, fn, { capture: true, passive: true })); }
// Speaking indicator: watches audio tracks with a Web Audio analyser (nothing is played through it) and calls
// onLevel(key, level 0..1, talking) about 12 times a second. talking stays true for a moment after speech so it doesn't flicker.
function nmjVoice(onLevel) {
  let ctx = null; const w = new Map();
  const ensure = () => { try { ctx = ctx || new AudioContext(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch { ctx = null; } return ctx; };
  function unwatch(key) { const c = w.get(key); if (c) { c.src.disconnect(); w.delete(key); onLevel(key, 0, false); } }
  function watch(key, stream) {
    const t = stream && stream.getAudioTracks().find(x => x.readyState === 'live'), cur = w.get(key);
    if (cur && cur.track === t) return;
    unwatch(key); if (!t || !ensure()) return;
    const src = ctx.createMediaStreamSource(new MediaStream([t])), an = ctx.createAnalyser(); an.fftSize = 512; src.connect(an);
    w.set(key, { track: t, src, an, buf: new Uint8Array(512), lvl: 0, until: 0 });
  }
  setInterval(() => {
    const now = performance.now();
    for (const [k, c] of w) {
      c.an.getByteTimeDomainData(c.buf); let s = 0; for (const v of c.buf) { const x = (v - 128) / 128; s += x * x; }
      const l = Math.min(1, Math.sqrt(s / c.buf.length) * 5); c.lvl = Math.max(l, c.lvl * .7);
      if (l > .07) c.until = now + 400; onLevel(k, c.lvl, now < c.until);
    }
  }, 80);
  addEventListener('pointerdown', () => ctx && ctx.state === 'suspended' && ctx.resume().catch(() => {}), { passive: true });
  return { watch, unwatch };
}
// What a tile shows when there's no video: the player's picture, or their initials on a colour picked from their name.
function faceHTML(p) {
  const n = String(p.name || '?'), esc1 = s => s.replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  if (p.avatar && /^\/r\/[A-Z0-9]{3,20}\/av\/av-[\w]+\.(jpg|png|webp)$/.test(p.avatar)) return `<img src="${esc1(p.avatar)}" alt="">`;
  const ini = n.trim().split(/\s+/).slice(0, 2).map(w => [...w][0] || '').join('').toUpperCase() || '?';
  let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `<span class=ini style="background:hsl(${h},45%,38%)">${esc1(ini)}</span>`;
}
