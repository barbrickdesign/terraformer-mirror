/* ─────────────────────────────────────────────────────────────────────────────
   tm-guide.js — interactive guided tours.
   A step spotlights a real button or area, explains it, and (optionally) waits for the player to
   actually use it before moving on. Used by the first-time game tour (terramine-game.js) and the
   3D-mine tour (terramine-mine3d.js).

   TMGuide.run(steps, { key, onDone(skipped), z })
   step = { title, body, target: 'css selector' | () => Element,
            wait: 'click' | () => boolean,       // advance when the target is clicked / the condition becomes true
            next: 'Button label', before: fn, after: fn, pad: px, place: 'top'|'bottom'|'auto', skipAfter: ms }
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMGuide) return;
  var cur = null;
  function css() {
    if (d.getElementById('tmg-css')) return;
    var s = d.createElement('style'); s.id = 'tmg-css';
    s.textContent = '.tmg-spot{position:fixed;border-radius:12px;pointer-events:none;box-shadow:0 0 0 9999px rgba(3,5,10,.62);border:2px solid #ffd86b;transition:all .25s ease;animation:tmgP 1.3s infinite}'
      + '@keyframes tmgP{0%,100%{outline:0 solid rgba(255,216,107,.7)}50%{outline:8px solid rgba(255,216,107,0)}}'
      + '.tmg-dim{position:fixed;inset:0;background:rgba(3,5,10,.62);pointer-events:none}'
      + '.tmg-card{position:fixed;left:50%;transform:translateX(-50%);width:min(380px,calc(100vw - 20px));background:linear-gradient(180deg,#151b2b,#0b0e17);border:1px solid rgba(255,215,0,.5);border-radius:14px;padding:12px 14px;color:#eee;font:14px/1.45 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.6);pointer-events:auto}'
      + '.tmg-card h4{margin:0 0 4px;color:#ffd86b;font-size:15px}.tmg-card .b{font-size:13px;color:#d7d2c4}.tmg-card .b b{color:#fff}.tmg-card ul{margin:4px 0;padding-left:18px}'
      + '.tmg-row{display:flex;align-items:center;gap:8px;margin-top:10px}.tmg-row .n{flex:1;font-size:11px;color:#888}'
      + '.tmg-btn{border:0;border-radius:10px;padding:8px 14px;font-weight:800;cursor:pointer}.tmg-next{background:linear-gradient(180deg,#ffd86b,#c9971c);color:#1a1205}.tmg-skip{background:transparent;color:#999;padding:8px 6px}'
      + '.tmg-do{display:inline-block;margin-top:6px;padding:3px 9px;border-radius:999px;background:rgba(124,255,155,.15);border:1px solid rgba(124,255,155,.5);color:#9dffb6;font-size:12px;font-weight:700;animation:tmgB 1s infinite}'
      + '@keyframes tmgB{50%{opacity:.55}}'
      + '.tmg-arrow{position:fixed;font-size:28px;pointer-events:none;filter:drop-shadow(0 2px 3px #000);animation:tmgA .8s infinite alternate}@keyframes tmgA{to{transform:translateY(6px)}}';
    d.head.appendChild(s);
  }
  function el(t) { try { return typeof t === 'function' ? t() : (t ? d.querySelector(t) : null); } catch (_) { return null; } }
  function visible(e) { if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight; }
  function stop(skipped) {
    if (!cur) return; var c = cur; cur = null;
    clearInterval(c.iv); d.removeEventListener('click', c.onClick, true);
    [c.spot, c.dim, c.card, c.arrow].forEach(function (x) { if (x) x.remove(); });
    try { if (c.opts.key) localStorage.setItem(c.opts.key, '1'); } catch (_) {}
    try { c.opts.onDone && c.opts.onDone(!!skipped); } catch (_) {}
  }
  function go(i) {
    var c = cur; if (!c) return;
    var prev = c.steps[c.i]; if (prev && prev.after && i > c.i) { try { prev.after(); } catch (_) {} }
    c.i = i; if (i >= c.steps.length) return stop(false);
    var st = c.steps[i]; c.t0 = Date.now(); c.done = false;
    try { st.before && st.before(); } catch (_) {}
    var waiting = !!st.wait;
    c.card.innerHTML = '<h4>' + (st.title || '') + '</h4><div class="b">' + (st.body || '') + '</div>'
      + (waiting ? '<div class="tmg-do">👉 ' + (st.doText || (st.wait === 'click' ? 'Tap the highlighted button' : 'Try it now')) + '</div>' : '')
      + '<div class="tmg-row"><span class="n">' + (i + 1) + ' / ' + c.steps.length + '</span><button class="tmg-btn tmg-skip">Skip tour</button>'
      + '<button class="tmg-btn tmg-next" style="' + (waiting ? 'display:none' : '') + '">' + (st.next || (i === c.steps.length - 1 ? 'Finish 🎉' : 'Next →')) + '</button></div>';
    c.card.querySelector('.tmg-skip').onclick = function () { stop(true); };
    c.card.querySelector('.tmg-next').onclick = function () { go(c.i + 1); };
    place();
  }
  function place() {
    var c = cur; if (!c) return; var st = c.steps[c.i]; var t = el(st.target);
    var has = t && visible(t);
    c.spot.style.display = has ? 'block' : 'none'; c.dim.style.display = has ? 'none' : 'block'; c.arrow.style.display = has ? 'block' : 'none';
    var r = has ? t.getBoundingClientRect() : null, pad = st.pad == null ? 6 : st.pad;
    if (has) { c.spot.style.left = (r.left - pad) + 'px'; c.spot.style.top = (r.top - pad) + 'px'; c.spot.style.width = (r.width + pad * 2) + 'px'; c.spot.style.height = (r.height + pad * 2) + 'px'; }
    var ch = c.card.offsetHeight || 160, below = has ? r.bottom + 14 : 0, above = has ? r.top - 14 - ch : 0;
    var pl = st.place || 'auto', top;
    if (!has) top = Math.max(12, (innerHeight - ch) / 2);
    else if (pl === 'top' || (pl === 'auto' && (below + ch > innerHeight - 8) && above > 8)) top = Math.max(8, above);
    else top = Math.min(innerHeight - ch - 8, below);
    if (has && top < r.bottom && top + ch > r.top) top = r.top > innerHeight / 2 ? 12 : innerHeight - ch - 12;   // never cover the target
    c.card.style.top = top + 'px';
    if (has) { var ax = Math.min(innerWidth - 30, Math.max(4, r.left + r.width / 2 - 14)); var up = top > r.top; c.arrow.textContent = up ? '👆' : '👇'; c.arrow.style.left = ax + 'px'; c.arrow.style.top = (up ? r.bottom + 2 : r.top - 36) + 'px'; }
    // a waiting step that can't be done (button gone, already done…) can be skipped after a while
    if (st.wait && Date.now() - c.t0 > (st.skipAfter || 12000)) { var nb = c.card.querySelector('.tmg-next'); if (nb && nb.style.display === 'none') { nb.style.display = ''; nb.textContent = 'Skip this step →'; place(); } }
  }
  function run(steps, opts) {
    css(); if (cur) stop(false);
    cur = { steps: steps.filter(Boolean), opts: opts || {}, i: -1 };
    var z = (opts && opts.z) || 100900;
    cur.dim = d.createElement('div'); cur.dim.className = 'tmg-dim'; cur.dim.style.zIndex = z;
    cur.spot = d.createElement('div'); cur.spot.className = 'tmg-spot'; cur.spot.style.zIndex = z;
    cur.arrow = d.createElement('div'); cur.arrow.className = 'tmg-arrow'; cur.arrow.style.zIndex = z + 2;
    cur.card = d.createElement('div'); cur.card.className = 'tmg-card'; cur.card.style.zIndex = z + 1;
    [cur.dim, cur.spot, cur.arrow, cur.card].forEach(function (x) { d.body.appendChild(x); });
    cur.onClick = function (e) {
      var c = cur; if (!c) return; var st = c.steps[c.i]; if (!st || st.wait !== 'click' || c.done) return;
      var t = el(st.target); if (t && (t === e.target || t.contains(e.target))) { c.done = true; setTimeout(function () { if (cur === c) go(c.i + 1); }, st.delay || 450); }
    };
    d.addEventListener('click', cur.onClick, true);
    cur.iv = setInterval(function () {
      var c = cur; if (!c) return; var st = c.steps[c.i];
      if (st && typeof st.wait === 'function' && !c.done) { var ok = false; try { ok = st.wait(); } catch (_) {} if (ok) { c.done = true; setTimeout(function () { if (cur === c) go(c.i + 1); }, st.delay || 500); } }
      place();
    }, 350);
    go(0);
  }
  w.TMGuide = { run: run, stop: function () { stop(true); }, active: function () { return !!cur; } };
})(window, document);
