// Stand-in for the VDO.Ninja SDK in tests (served in place of the CDN scripts): viewing a stream id gives a canvas video with the id
// written on it plus a quiet audio track, so pages show "video" without any network.
(function () {
  const streams = {};
  function fake(sid) {
    if (streams[sid]) return streams[sid];
    const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); let h = 0;
    for (const ch of sid) h = (h * 31 + ch.charCodeAt(0)) % 360;
    const draw = () => { g.fillStyle = `hsl(${h},40%,30%)`; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.fillText('camera ' + sid.slice(-4), 40, 190); g.fillRect(40 + (Date.now() / 10 % 500), 250, 60, 20); };
    draw(); setInterval(draw, 100);
    const ms = c.captureStream(10);
    try { const ac = new AudioContext(), o = ac.createOscillator(), gn = ac.createGain(), d = ac.createMediaStreamDestination(); gn.gain.value = 0; o.connect(gn); gn.connect(d); o.start(); ms.addTrack(d.stream.getAudioTracks()[0]); } catch {}
    return streams[sid] = ms;
  }
  class VDONinjaSDK extends EventTarget {
    constructor() { super(); this.state = { roomJoined: false }; this.connections = new Map(); }
    async connect() {}
    async joinRoom() { this.state.roomJoined = true; setTimeout(() => this.dispatchEvent(new CustomEvent('listing', { detail: {} })), 50); }
    async view(sid) {
      const uuid = 'u' + sid, ms = fake(sid);
      this.connections.set(uuid, { viewer: { streamID: sid, pc: { connectionState: 'connected' } } });
      setTimeout(() => ms.getTracks().forEach(track => this.dispatchEvent(new CustomEvent('track', { detail: { streamID: sid, uuid, track } }))), 100);
    }
    stopViewing(sid) { this.connections.delete('u' + sid); }
    async publish(ms, o) { (window.__pub = window.__pub || []).push({ ...o, ms }); } stopPublishing() {} async replaceTrack() {} async updatePublisherMedia() {} disconnect() {}
  }
  class Stub extends EventTarget { constructor() { super(); } async publish() {} async view() {} async stop() {} }
  window.VDONinjaSDK = VDONinjaSDK; window.WHIPClient = Stub; window.WHEPClient = Stub;
})();
