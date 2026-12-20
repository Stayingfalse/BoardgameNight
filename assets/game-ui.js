// Helpers shared by the room page and the overlay for game page modules (assets/game-<kind>.js, window.GAME_UI[kind]).
// Load before the modules. Nothing here knows about a particular game.
(function () {
  const K = window.GAME_KIT = {};
  let css = false;
  const CSS = `.gcard{position:absolute;z-index:4;right:6px;top:6px;height:min(44cqh,40cqw);aspect-ratio:730/539;perspective:700px;pointer-events:none}
.cam:has(>.gcard:not([hidden])) :is(.playing,.pl){display:none!important}
.gcard[hidden]{display:none}.gcard.pop{animation:gcpop .45s cubic-bezier(.3,1.5,.6,1)}@keyframes gcpop{from{transform:scale(.3);opacity:0}}
.gcard>i{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .7s cubic-bezier(.4,1.3,.6,1);transform:rotateY(180deg)}.gcard.up>i{transform:none}
.gcard img,.gcard b{position:absolute;inset:0;width:100%;height:100%;backface-visibility:hidden;-webkit-backface-visibility:hidden;filter:drop-shadow(0 3px 8px rgba(0,0,0,.6))}
.gcard img{object-fit:contain}
.gcard b{transform:rotateY(180deg);border-radius:9%/12%;background:var(--gcb,#3b2f27);box-shadow:inset 0 0 0 max(2px,.6cqh) rgba(0,0,0,.25),inset 0 0 0 max(3px,1.4cqh) var(--gcl,#e9dcc2);
 display:flex;align-items:center;justify-content:center;color:var(--gcl,#e9dcc2);font:800 max(9px,6cqh)/1 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase}`;
  // a card in the corner of a camera tile. card = null (none), {back:true, label, color, ink} (face down), or {src, alt} (face up).
  // Going from face down to face up turns the card over; a new card pops in.
  K.card = function (tile, card) {
    if (!css) { css = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
    let el = tile.querySelector(':scope>.gcard');
    if (!card) { if (el) { el.hidden = true; el._k = ''; } return; }
    if (!el) { el = document.createElement('div'); el.className = 'gcard'; el.innerHTML = '<i><img alt=""><b></b></i>'; el.hidden = true; tile.append(el); }
    const k = card.back ? 'back:' + (card.label || '') : 'up:' + card.src;
    if (el._k === k) return;
    const fresh = el.hidden || !el._k, img = el.querySelector('img'), b = el.querySelector('b');
    if (card.back) { b.textContent = card.label || ''; el.style.setProperty('--gcb', card.color || ''); el.style.setProperty('--gcl', card.ink || ''); el.classList.remove('up'); }
    else { img.src = card.src; img.alt = card.alt || ''; el.classList.add('up'); }
    el.title = card.alt || card.label || '';
    if (fresh) { el.hidden = false; const i = el.firstChild; i.style.transition = 'none'; void i.offsetWidth; i.style.transition = ''; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
    el._k = k;
  };
  // whether a game asks for more of the room page (module.wide: true, or a function of (S, table))
  K.wide = (g, S) => !!(g && g.wide && (typeof g.wide !== 'function' || g.wide(S, S.table)));
})();
