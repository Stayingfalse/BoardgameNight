// The round table on real pages (K.seats, def.table): the games that use it, phone, computer and both overlays. PORTs are its own: node test/play-table.mjs
import assert from 'node:assert';
import { server, room, shots, sleep } from './play-lib.mjs';
// a page may still be drawing or sliding its cameras: the check has to hold within 10 s, and the last failure is the one reported
const soon = async f => { for (const t = Date.now(); ;) try { return await f(); } catch (e) { if (Date.now() - t > 1e4) throw e; await sleep(250); } };
const sv = await server(); let n = 0; const ok = s => { n++; console.log('ok ' + s); };
try {
  for (const [kind, people, thing] of [['thatsnotahat', 3, '.thc'], ['thatsnotahat', 8, '.thc'], ['cheesethief', 4, '.ctcup'], ['cheesethief', 8, '.ctcup'], ['skull', 3, '.skmat'], ['skull', 8, '.skmat'], ['liarsdice', 2, '.ldcup'], ['liarsdice', 8, '.ldcup']]) {
    const r = await room(['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal'].slice(0, people)), s = await shots(r);
    await r.open(kind); await r.join(); const pages = await Promise.all([s.page(0), s.page(1, { phone: true }), s.overlay(), s.overlay({ portrait: true })]); await r.move(0, 'start'); await sleep(1500);
    for (const [i, p] of pages.entries()) await soon(async () => {
      const at = await p.evaluate(sel => { const b = e => { const { left, top, right, bottom } = e.getBoundingClientRect(); return { left, top, right, bottom }; };
        const cams = [...document.querySelectorAll('.cam')].filter(e => e.offsetWidth && !e.hidden).map(b); return { cams, things: [...document.querySelectorAll('.gkt ' + sel)].map(b), W: innerWidth, H: innerHeight }; }, thing);
      const what = `${kind} ${people}, page ${i}`; assert(at.things.length >= people, `${what}: something in front of everyone (${at.things.length})`); assert(at.cams.length >= people, what + ': cameras');
      for (const [a, c] of at.cams.entries()) { assert(c.left > -4 && c.top > -4 && c.right < at.W + 4 && c.bottom < at.H + 4, what + ': camera on screen'); for (const d of at.cams.slice(a + 1)) assert(c.right <= d.left + 2 || d.right <= c.left + 2 || c.bottom <= d.top + 2 || d.bottom <= c.top + 2, what + ': cameras apart'); }
    });
    assert.deepEqual(s.errors.filter(e => !/AudioContext/.test(e)), []); ok(`${kind}: ${people} round the table, on a computer, a phone and both overlays`); await s.close(); r.close();
  }
  { // the night: covered completely, or everyone in view with their eyes closed
    for (const night of ['dark', 'eyes']) {
      const r = await room(['Ann', 'Bob', 'Cat', 'Dan', 'Eve']), s = await shots(r); await r.open('cheesethief'); await r.join(); const p = await s.page(0); await r.move(0, 'opts', { night }); await r.move(0, 'start'); await sleep(500);
      for (let i = 0; i < 5; i++) await r.move(i, 'look', { h: r.my(i).dice[0] }); for (let k = 0; k < 60 && (await r.pub()).table.play.phase !== 'night'; k++) await sleep(150); assert.match(await p.evaluate(() => (document.querySelector('.ctnote') || {}).innerText || ''), /Viewers still see and hear you/); await soon(async () => { const l = await p.evaluate(() => [...document.querySelectorAll('.cam:not(.me)')].map(e => [...e.querySelectorAll('video, .face')].some(x => getComputedStyle(x).visibility !== 'hidden' && x.offsetWidth))); assert.deepEqual(l, Array(4).fill(night === 'eyes'), night); });
      ok(night === 'eyes' ? 'eyes closed: everyone stays in view at night' : 'screens go dark: nothing of the others\' cameras shows at night'); await s.close(); r.close();
    }
  }
  console.log(n + ' passed');
} finally { await sv.stop(); }
process.exit(0);
