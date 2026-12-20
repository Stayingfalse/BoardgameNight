// Codenames board art, shared by the overlay and the room page (window.CN_ART). All of it is our own: a dossier-style word card,
// and for a revealed card a figure drawn here in SVG: secret agents for the teams, passers-by for the bystanders, the hooded assassin.
// Fonts: Oswald (SIL OFL 1.1) for the words, Special Elite (Apache 2.0) for typed labels, in assets/cn/ with their licences.
(function () {
  const PAL = { // body, face, accessories, highlight
    red: ['#4a0f0b', '#6e1c15', '#2a0705', '#ffb1a6'], blue: ['#0c2250', '#183a7a', '#061232', '#a9c9ff'],
    neutral: ['#6b5b3e', '#8a7752', '#463a24', '#fbf0d2'],
  };
  const bust = ([b, f, a, h], back, front) => `${back || ''}<path d="M14 100C16 80 30 72 50 70C70 72 84 80 86 100Z" fill="${b}"/>
<path d="M43 60h14v12H43Z" fill="${f}"/><ellipse cx="50" cy="48" rx="15" ry="18" fill="${f}"/>
<path d="M14 100C16 80 30 72 50 70C70 72 84 80 86 100" fill="none" stroke="${h}" stroke-width="1.1" opacity=".55"/>${front || ''}`;
  const P = { // pieces, given a palette
    fedora: ([, , a, h]) => `<path d="M24 37Q50 30 76 37Q50 43 24 37Z" fill="${a}"/><path d="M37 36Q36 18 50 18Q64 18 63 36Z" fill="${a}"/><path d="M37 31.5h26v3.5H37Z" fill="${h}" opacity=".5"/>`,
    bowler: ([, , a, h]) => `<path d="M29 37Q50 32 71 37Q50 41 29 37Z" fill="${a}"/><path d="M38 36Q38 21 50 21Q62 21 62 36Z" fill="${a}"/><path d="M41 27Q45 23 50 23" stroke="${h}" stroke-width="1" fill="none" opacity=".6"/>`,
    beret: ([, , a]) => `<path d="M32 39Q36 23 56 25Q72 27 67 37Q50 31 32 39Z" fill="${a}"/><circle cx="57" cy="24" r="1.8" fill="${a}"/>`,
    cap: ([, , a]) => `<path d="M35 42Q35 27 50 27Q65 27 65 42Z" fill="${a}"/><path d="M60 40Q73 39 78 43Q67 45 60 43Z" fill="${a}"/>`,
    bob: ([, , a]) => `<path d="M33 52Q31 28 50 28Q69 28 67 52L67 63Q60 57 60 44Q50 39 40 44Q40 57 33 63Z" fill="${a}"/>`,
    bun: ([, , a]) => `<circle cx="50" cy="27" r="6.5" fill="${a}"/><path d="M35 47Q35 30 50 30Q65 30 65 47Q58 38 50 38Q42 38 35 47Z" fill="${a}"/>`,
    shades: ([, , a, h]) => `<rect x="36.5" y="44.5" width="12" height="6.5" rx="2.6" fill="${a}"/><rect x="51.5" y="44.5" width="12" height="6.5" rx="2.6" fill="${a}"/><path d="M48 47h4" stroke="${a}" stroke-width="1.6"/><path d="M39 46.3h4M54 46.3h4" stroke="${h}" stroke-width=".9" opacity=".75"/>`,
    specs: ([, , a]) => `<circle cx="44" cy="48" r="4.3" fill="none" stroke="${a}" stroke-width="1.5"/><circle cx="56" cy="48" r="4.3" fill="none" stroke="${a}" stroke-width="1.5"/><path d="M48.3 48h3.4" stroke="${a}" stroke-width="1.5"/>`,
    tache: ([, , a]) => `<path d="M42 57.5Q46 54 50 56Q54 54 58 57.5Q54 56.5 50 58Q46 56.5 42 57.5Z" fill="${a}"/>`,
    headset: ([, , a]) => `<path d="M33.5 47Q33.5 28 50 28Q66.5 28 66.5 47" fill="none" stroke="${a}" stroke-width="3"/><rect x="30.5" y="44" width="6" height="10" rx="2" fill="${a}"/><path d="M33.5 54Q35 62 45 61" fill="none" stroke="${a}" stroke-width="1.6"/><circle cx="45.5" cy="61" r="1.6" fill="${a}"/>`,
    coat: ([, , a]) => `<path d="M33 74L50 92L43 100H24ZM67 74L50 92L57 100H76Z" fill="${a}" opacity=".9"/>`,
    tie: ([, , , h]) => `<path d="M41 70.5L50 83L59 70.5Z" fill="#ece5d6" opacity=".9"/><path d="M48 72h4l1.6 4-1.6 15-2 3-2-3-1.6-15Z" fill="${h}"/>`,
    scarf: ([, , , h]) => `<path d="M37 65Q50 73 63 65L63 71Q50 79 37 71Z" fill="${h}" opacity=".65"/><path d="M56 70l3 16-5 1-1-15Z" fill="${h}" opacity=".55"/>`,
  };
  const pieces = (pal, ...ks) => ks.map(k => P[k](pal)).join('');
  const AGENTS = [ // [behind the head, in front]
    pal => bust(pal, '', pieces(pal, 'coat', 'shades', 'fedora')),
    pal => bust(pal, '', pieces(pal, 'tie', 'bob', 'shades', 'beret')),
    pal => bust(pal, '', pieces(pal, 'tie', 'headset', 'shades')),
    pal => bust(pal, '', pieces(pal, 'coat', 'tache', 'bowler')),
    pal => bust(pal, '', pieces(pal, 'scarf', 'bun', 'shades')),
  ];
  const FOLK = [
    pal => bust(pal, '', pieces(pal, 'cap')),
    pal => bust(pal, '', pieces(pal, 'scarf', 'bun', 'specs')),
    pal => bust(pal, '', pieces(pal, 'tache', 'specs', 'bowler')),
    pal => bust(pal, '', pieces(pal, 'bob')),
    pal => bust(pal, '', pieces(pal, 'scarf', 'beret')),
  ];
  const HOOD = `<path d="M50 6C26 6 15 30 17 54c1 14-5 30-13 46h92c-8-16-14-32-13-46C85 30 74 6 50 6Z" fill="#0d0b0c" stroke="#c93c33" stroke-width="1.8"/>
<path d="M50 24c-14 0-22 13-21 29 1 15 10 26 21 26s20-11 21-26c1-16-7-29-21-29Z" fill="#000"/><path d="M35 50l13 4-2 3.5-12-3ZM65 50l-13 4 2 3.5 12-3Z" fill="#ff3b30"/>`;
  const svg = inner => `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${inner}</svg>`;
  // the picture on a revealed card: c = red|blue|neutral|black, i = the card's place (picks the figure, so a board never repeats in a row)
  const face = (c, i) => c === 'black' ? svg(HOOD) : svg((c === 'neutral' ? FOLK : AGENTS)[(i * 3 + (c === 'blue' ? 2 : 0)) % 5](PAL[c] || PAL.neutral));
  const icon = c => svg(c === 'black' ? HOOD : AGENTS[0](PAL[c] || PAL.neutral)); // small team mark (score pills)
  const CSS = `@font-face{font-family:'Oswald';src:url(/assets/cn/oswald.woff2) format('woff2');font-weight:200 700;font-display:swap}
@font-face{font-family:'Special Elite';src:url(/assets/cn/special-elite.woff2) format('woff2');font-display:swap}
.cnk{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;text-align:center;border-radius:9px;
 background:radial-gradient(120% 90% at 30% 20%,#f6ead0,#e2cfa6 60%,#cdb586);color:#2a2418;font-family:Oswald,system-ui,sans-serif;font-weight:600;
 letter-spacing:.04em;text-transform:uppercase;line-height:1.05;box-shadow:inset 0 0 0 1px rgba(90,66,24,.3),inset 0 -5px 0 rgba(90,66,24,.2),0 2px 5px rgba(0,0,0,.35)}
.cnk:before{content:'';position:absolute;inset:6% 4%;border:1.5px solid rgba(110,82,34,.3);border-radius:5px;pointer-events:none}
.cnk:after{content:'';position:absolute;left:6%;top:9%;width:13%;aspect-ratio:1;opacity:.22;pointer-events:none;
 background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12Z' fill='none' stroke='%235a4218' stroke-width='2'/%3E%3Ccircle cx='12' cy='12' r='3.5' fill='%235a4218'/%3E%3C/svg%3E") center/contain no-repeat}
.cnk>span{position:relative;z-index:2;display:block;max-width:86%;padding:.14em .45em;background:rgba(255,250,236,.78);border-radius:3px;box-shadow:0 1px 0 rgba(90,66,24,.25);white-space:nowrap;overflow:hidden;text-overflow:clip}
.cnk>.art{position:absolute;inset:0;z-index:1;display:block}.cnk>.art svg{position:absolute;left:0;right:0;bottom:0;height:92%;width:100%;display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
.cnk.rv:before,.cnk.rv:after{display:none}
.cnk.rv>span{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);max-width:92%;font-family:'Special Elite',monospace;font-weight:400;letter-spacing:.02em;font-size:.6em;
 padding:.12em .5em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:rgba(250,244,228,.92);color:#2a2418;box-shadow:0 1px 3px rgba(0,0,0,.35)}
.cnk.c-red{background:radial-gradient(rgba(0,0,0,.13) 18%,transparent 21%) 0 0/7px 7px,radial-gradient(70% 90% at 50% 35%,#ef6a5d,#b52d24 65%,#86190f)}
.cnk.c-blue{background:radial-gradient(rgba(0,0,0,.13) 18%,transparent 21%) 0 0/7px 7px,radial-gradient(70% 90% at 50% 35%,#6b9df0,#2f62c0 65%,#1a3e85)}
.cnk.c-neutral{background:radial-gradient(rgba(80,60,20,.1) 18%,transparent 21%) 0 0/7px 7px,radial-gradient(70% 90% at 50% 35%,#efe1bd,#cbb889 65%,#a8955f)}
.cnk.c-black{background:radial-gradient(60% 80% at 50% 40%,#3a0e0c,#0a0909 70%);box-shadow:inset 0 0 0 2px #c93c33,0 2px 5px rgba(0,0,0,.5)}
.cnk.c-black>span{background:#c93c33;color:#fff}
.cnk.key{box-shadow:inset 0 0 0 5px var(--k),0 2px 5px rgba(0,0,0,.35)}.cnk.key>span{opacity:.6}
.cnmini{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-top:10px}.cnmini .cnk{aspect-ratio:1.55;font-size:clamp(8px,1.6cqw,13px);border-radius:6px}
.cnmini .cnk>span{padding:.1em .3em}.cnmini .cnk.rv>span{font-size:.75em}.cnmini .cnk.last{box-shadow:0 0 0 2px #f2b84b}`;
  // a small read-only board (room page): the public cards only, as everyone sees them on codenames.game
  // long words get a smaller size instead of breaking in the middle (fit(word) → a CSS font-size relative to the card's)
  const fit = (w, n) => { const L = String(w || '').length; return L > n ? (n / L).toFixed(2) + 'em' : ''; };
  const KC = { red: '#e0463c', blue: '#3f7fe0', neutral: '#b9aa83', black: '#151515' };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function mini(cn, over) {
    if (!cn || !cn.board || cn.board.length !== 25) return '';
    return '<div class=cnmini>' + cn.board.map((k, i) => {
      const rv = k.r && k.c, ky = !k.r && k.c && over;
      return `<div class="cnk${rv ? ' rv c-' + k.c : ''}${ky ? ' key' : ''}${i === cn.last && k.r ? ' last' : ''}"${ky ? ` style="--k:${KC[k.c] || '#888'}"` : ''}>${rv ? `<i class=art>${face(k.c, i)}</i>` : ''}<span${fit(k.w, 6) ? ` style="font-size:${fit(k.w, 6)}"` : ''}>${esc(k.w)}</span></div>`;
    }).join('') + '</div>';
  }
  if (!document.getElementById('cnArtCss')) { const st = document.createElement('style'); st.id = 'cnArtCss'; st.textContent = CSS; document.head.append(st); }
  window.CN_ART = { face, icon, mini, fit, KC };
})();
