/* ─────────────────────────────────────────────────────────────────────────────
   🎪 tm-festival3d.js — the Vendor Festival (Ryan 2026-10-21)
   An evening art-and-mineral fair laid out in permanent numbered LOTS along aisles (A-01, A-02 …). Every occupied
   lot is a walk-in tent: you step in from the aisle and browse tables on your left and right; vendors who extend
   their tent (+6 items a section) get a deeper hall. Canvas billows gently in the wind. Vendors and visitors are
   👽 aliens — pick your own look with the 👽 button. Every lot keeps its lifetime sales and every vendor who ever
   sold there; tap a lot's sign to see its memory. Front-row lots (by the entrance) are rented per day.
   Walk with WASD / arrows or the joystick, drag to look; tap a table item to see and buy it.
   Other visitors appear live (Supabase Realtime broadcast — no database writes).
   Server: GET /vendors/festival · /vendors/lot · POST /player/alien.  Opened from 🏪 Vendor shops.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMFestival) return;
  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', _thr = null;
  function loadThree() { if (w.THREE) return Promise.resolve(w.THREE); if (!_thr) _thr = new Promise(function (ok, no) { var s = d.createElement('script'); s.src = THREE_URL; s.onload = function () { ok(w.THREE); }; s.onerror = function () { _thr = null; no(new Error('3D engine could not load')); }; d.head.appendChild(s); }); return _thr; }
  function loadFX() { if (w.TMRealism) return Promise.resolve(w.TMRealism); return new Promise(function (ok) { var s = d.createElement('script'); s.src = './tm-realism.js?v=' + (w.CFG_BUILD || '1'); s.onload = function () { ok(w.TMRealism || null); }; s.onerror = function () { ok(null); }; d.head.appendChild(s); }); }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function me() { try { return w.cfgGame.getPlayer(); } catch (_) { return null; } }
  function toast(m, t) { try { w.cfgGame._toast(m, t); } catch (_) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function usd(n) { return '$' + (Number(n) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function fmt(n) { return (Number(n) || 0).toLocaleString(); }
  function rnd(seed) { var s = (seed >>> 0) || 1234567; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function hash(str) { var h = 2166136261; str = String(str || ''); for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  var GEM_COL = [[/ruby|rhodonite|red/i, 0xe0115f], [/sapphire|yogo|blue|benitoite|kyanite/i, 0x2a5bff], [/emerald|green|peridot|jade|malachite/i, 0x12c463], [/amethyst|purple|fluorite/i, 0x9b4dff], [/topaz|citrine|orange|sunstone|amber|gold/i, 0xffa22e],
    [/diamond|quartz|crystal|zircon|silver/i, 0xf2fbff], [/garnet|almandine|pyrope/i, 0x9b111e], [/tourmaline|rubellite|pink|morganite|kunzite/i, 0xff5fa2], [/opal|moonstone/i, 0xcfeeff], [/aquamarine|turquoise|larimar/i, 0x5fd8e8], [/agate|jasper|copper/i, 0xc08850]];
  function gemColor(s) { for (var i = 0; i < GEM_COL.length; i++) if (GEM_COL[i][0].test(s)) return GEM_COL[i][1]; return 0x9fd8ff; }
  var ALIEN = { skin: ['#9aa7b8', '#b5bfc4', '#8fa39a', '#a7b59a', '#c9c4b6', '#7d8a9c', '#9cb4a8', '#b8a9c9', '#8a9a7a', '#d0d6da'], eyes: [2, 1, 3, 5], head: ['bulb', 'round', 'tall', 'wide'], antennae: [0, 1, 2, 3], outfit: ['#0d0d10', '#2b2f36', '#1c2440', '#e8e8ea', '#3a2a1a', '#4a1020', '#0f2a1f', '#5a5a62'], pattern: ['shades', 'none', 'earpiece', 'badge'] };
  function randAlien(seed) { var r = rnd(seed); var p = function (k) { return ALIEN[k][Math.floor(r() * ALIEN[k].length)]; }; return { skin: p('skin'), eyes: p('eyes'), head: p('head'), antennae: p('antennae'), outfit: p('outfit'), pattern: p('pattern') }; }

  var S = null;
  // layout (metres): aisles run along −z; lots alternate left (odd) / right (even); each lot is LOT_W wide
  var LOT_W = 7, AISLE_HALF = 3, BASE_D = 3.4, SEC_D = 3.2, MAX_SEC = 8, TENT_W = 5.2, H = 2.6;
  var AISLE_GAP = 2 * (AISLE_HALF + BASE_D + SEC_D * MAX_SEC + 1.5);

  function open(opts) {
    if (S) close(); opts = opts || {};
    var el = d.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;z-index:100700;background:#1a1426;font-family:system-ui,sans-serif;color:#fff;touch-action:none;user-select:none;-webkit-user-select:none';
    el.innerHTML = '<style>#fe-top{position:absolute;top:max(8px,env(safe-area-inset-top));left:8px;right:max(8px,env(safe-area-inset-right));display:flex;gap:6px;align-items:center;pointer-events:none}'
      + '#fe-top button{pointer-events:auto;min-width:44px;min-height:44px;border-radius:12px;border:1px solid rgba(255,216,107,.6);background:rgba(30,18,40,.8);color:#fff;font-weight:800;font-size:15px;padding:0 10px;cursor:pointer}'
      + '#fe-title{flex:1;min-width:0;font-weight:900;color:#ffd86b;text-shadow:0 1px 4px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:16px}'
      + '#fe-card{display:none;position:absolute;right:8px;top:64px;width:min(360px,calc(100vw - 16px));max-height:calc(100% - 200px);overflow:auto;background:rgba(24,16,34,.95);border:1px solid rgba(255,216,107,.5);border-radius:14px;padding:12px;font-size:13px;line-height:1.45;pointer-events:auto}'
      + '#fe-card .fb{display:block;width:100%;min-height:44px;margin-top:8px;border-radius:10px;border:1px solid #ffd86b;background:linear-gradient(#ffd86b,#e0a92a);color:#1a1200;font-weight:900;font-size:14px;cursor:pointer}#fe-card .fb.alt{background:rgba(255,255,255,.08);color:#fff;border-color:rgba(255,255,255,.3)}'
      + '#fe-card .fi{display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08);cursor:pointer}#fe-card .fi img,#fe-card .fi .ph{width:46px;height:46px;border-radius:8px;object-fit:cover;background:#2a2038;flex:none;display:flex;align-items:center;justify-content:center;font-size:22px}'
      + '#fe-card .st{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}#fe-card .st div{background:rgba(255,255,255,.05);border-radius:8px;padding:6px 8px}#fe-card .st b{display:block;color:#7cff9b;font-size:15px}'
      + '#fe-card .sw{display:inline-block;width:34px;height:34px;border-radius:9px;border:2px solid transparent;margin:2px;cursor:pointer;vertical-align:middle}#fe-card .sw.on{border-color:#fff;box-shadow:0 0 0 2px #ffd86b}'
      + '#fe-card .op{display:inline-block;min-width:44px;min-height:38px;line-height:38px;text-align:center;border-radius:9px;border:1px solid rgba(255,255,255,.25);margin:2px;padding:0 8px;cursor:pointer;background:rgba(255,255,255,.05)}#fe-card .op.on{background:#ffd86b;color:#1a1200;font-weight:900}'
      + '#fe-hud{position:absolute;left:8px;right:8px;bottom:max(8px,env(safe-area-inset-bottom));background:rgba(24,16,34,.8);border:1px solid rgba(255,216,107,.35);border-radius:12px;padding:8px 10px;font-size:12.5px;pointer-events:none;text-align:center}'
      + '#fe-joy{position:absolute;left:18px;bottom:calc(max(8px,env(safe-area-inset-bottom)) + 70px);width:124px;height:124px;border-radius:50%;background:rgba(255,216,107,.12);border:2px solid rgba(255,216,107,.45);touch-action:none}'
      + '#fe-joy>div{position:absolute;left:40px;top:40px;width:44px;height:44px;border-radius:50%;background:rgba(255,216,107,.55)}'
      + '@media (pointer:fine){#fe-joy{display:none}}@media (max-width:600px){#fe-top{flex-wrap:wrap;justify-content:flex-end;gap:4px}#fe-top button{min-width:40px;min-height:40px}#fe-title{flex-basis:100%;font-size:14px}#fe-card{top:auto;bottom:calc(max(8px,env(safe-area-inset-bottom)) + 66px);max-height:56%}#fe-top button{padding:0 8px}}</style>'
      + '<canvas style="position:absolute;inset:0;width:100%;height:100%;display:block"></canvas>'
      + '<div id="fe-c3d" style="position:absolute;inset:0;overflow:hidden;pointer-events:none;display:none"><div class="cm" style="position:absolute;inset:0;transform-style:preserve-3d;pointer-events:none"><div id="fe-vid" style="position:absolute;left:0;top:0;width:960px;height:540px;background:#000;pointer-events:none"><video id="fe-vcam" playsinline autoplay style="width:100%;height:100%;object-fit:cover;display:none;background:#000"></video><iframe id="fe-vfr" title="Tent big screen" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen style="width:100%;height:100%;border:0;display:block"></iframe><div id="fe-vbar" style="position:absolute;left:0;right:0;bottom:0;padding:10px 16px;background:linear-gradient(transparent,rgba(110,20,20,.92) 35%);color:#fff;font:800 26px system-ui,sans-serif;display:none;pointer-events:none"></div></div></div></div><canvas id="fe-kfx" style="position:absolute;inset:0;width:100%;height:100%;display:none;pointer-events:none"></canvas>'
      + '<div id="fe-top"><div id="fe-title">🎪 Vendor Festival</div><button id="fe-me" title="Your alien look">👽</button><button id="fe-q" title="Graphics quality (tap to change)">✨</button><button id="fe-mic" title="Voice: talk to the people near you (tap to turn your microphone on/off)">🎙️</button><button id="fe-chatb" title="Chat">💬</button><button id="fe-tr" title="Card trades (ARAYA Energy held in escrow)">🤝</button><button id="fe-zap" title="Fire your laser (F) — zap other visitors for fun">🔫</button><button id="fe-help" title="How the festival works">❔</button><button id="fe-shield" title="Shield: block other visitors\' zaps from shaking your screen">🛡️</button><button id="fe-map" title="Bird\'s-eye view">🗺️</button><button id="fe-x" title="Leave the festival" aria-label="Leave" style="background:rgba(160,40,55,.92)">✕</button></div>'
      + '<div id="fe-chat" style="position:absolute;left:8px;bottom:calc(max(8px,env(safe-area-inset-bottom)) + 40px);width:min(300px,calc(100vw - 16px));background:rgba(24,16,34,.86);border:1px solid rgba(255,216,107,.4);border-radius:12px;padding:6px 8px;font-size:12.5px;pointer-events:auto;display:none"><div id="fe-chatlog" style="max-height:150px;overflow:auto;line-height:1.35"></div><div style="display:flex;gap:4px;margin-top:4px"><input id="fe-chatin" maxlength="160" placeholder="Say something to the festival…" style="flex:1;min-width:0;padding:7px 8px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#151020;color:#fff"><button id="fe-chatgo" style="min-height:34px;border-radius:8px;border:1px solid #ffd86b;background:#ffd86b;color:#1a1200;font-weight:900;padding:0 10px">Send</button></div></div>'
      + '<div id="fe-card"></div><div id="fe-hud">Setting up the tents…</div><div id="fe-joy"><div></div></div>';
    d.body.appendChild(el);
    S = { el: el, opts: opts, tents: [], lots: [], others: {}, wander: [], cloth: [], t0: performance.now(), keys: {}, joy: { x: 0, y: 0 }, windU: { value: 0 } };
    el.querySelector('#fe-x').onclick = close;
    el.querySelector('#fe-zap').onclick = function () { shoot(); };
    el.querySelector('#fe-mic').onclick = function () { micToggle(); };
    el.querySelector('#fe-chatb').onclick = function () { var c = S.el.querySelector('#fe-chat'); c.style.display = c.style.display === 'none' ? 'block' : 'none'; if (c.style.display === 'block') { chatPull(); S.el.querySelector('#fe-chatin').focus(); } };
    el.querySelector('#fe-chatgo').onclick = function () { chatSend(); };
    el.querySelector('#fe-chatin').onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') chatSend(); };
    el.querySelector('#fe-tr').onclick = function () { tradesCard(); };
    el.querySelector('#fe-help').onclick = function () { tour(0); };
    var shB = el.querySelector('#fe-shield'), shOn = function () { shB.style.background = S && S.shield ? 'rgba(60,140,255,.55)' : ''; shB.title = S && S.shield ? 'Shield ON — zaps can\'t shake your screen' : 'Shield: block other visitors\' zaps from shaking your screen'; };
    shB.onclick = function () { if (!S) return; S.shield = !S.shield; try { localStorage.setItem('tmFestShield', S.shield ? '1' : ''); } catch (_) {} shOn(); toast(S.shield ? '🛡️ Shield on — zaps bounce off you' : '🛡️ Shield off', 'info'); };
    try { S.shield = localStorage.getItem('tmFestShield') === '1'; } catch (_) {} shOn();
    var hf = d.createElement('div'); hf.id = 'fe-hit'; hf.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .35s;background:radial-gradient(circle at 50% 50%,rgba(255,40,40,0) 40%,rgba(255,30,30,.55) 100%);z-index:3'; el.appendChild(hf);
    el.querySelector('#fe-q').onclick = function () { if (!w.TMRealism) return; w.TMRealism.cycle(); toast('Graphics: ' + w.TMRealism.label(), 'info'); var o = S.opts, me0 = S.me && { x: S.me.x, z: S.me.z, yaw: S.me.yaw }; close(); o.at = me0; open(o); };
    el.querySelector('#fe-map').onclick = function () { if (S) { S.over = !S.over; this.textContent = S.over ? '🚶' : '🗺️'; } };
    el.querySelector('#fe-me').onclick = function () { if (S && S.T) alienCard(); };
    var data = opts.data ? Promise.resolve(opts.data) : (api() ? api().get('/vendors/festival' + (me() ? '?userId=' + encodeURIComponent(me().userId) : '')) : Promise.reject(new Error('Game not loaded')));
    Promise.all([loadThree(), data, loadFX()]).then(function (R) { if (S) build(R[0], R[1]); })
      .catch(function (e) { if (S) S.el.querySelector('#fe-hud').textContent = 'The festival could not open: ' + (e && e.message || e); });
  }
  function close() {
    if (!S) return; var s = S; S = null;
    cancelAnimationFrame(s.raf); try { liveStop(s); } catch (_) {} clearInterval(s.near); clearInterval(s.rot); try { if (s.kfx) s.kfx.R.dispose(); } catch (_) {} clearInterval(s.aucPoll); if (s.rtOff) s.rtOff(); try { if (s.post) s.post.dispose(); } catch (_) {} if (s.unkeys) s.unkeys(); w.removeEventListener('resize', s.resize); if (s.prev) s.prev.stop();
    try { if (s.chan) { s.chan.send({ type: 'broadcast', event: 'pos', payload: { id: s.myId, bye: 1 } }); s.chan.unsubscribe(); } } catch (_) {}
    try { s.sc.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); }); } }); s.R.dispose(); } catch (_) {}
    s.el.remove();
  }

  /* ── canvas helpers ── */
  function cvs(w0, h0) { var c = d.createElement('canvas'); c.width = w0; c.height = h0; return c; }
  function texOf(T, c) { var t = new T.CanvasTexture(c); t.anisotropy = 4; t.encoding = T.sRGBEncoding; return t; }
  function repTex(T, c) { var t = texOf(T, c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; }
  function grassTex(T) { var c = cvs(256, 256), x = c.getContext('2d'), r = rnd(7); x.fillStyle = '#4f7a35'; x.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 2600; i++) { var g = 90 + Math.floor(r() * 70); x.fillStyle = 'rgba(' + Math.floor(g * 0.55) + ',' + g + ',' + Math.floor(g * 0.35) + ',' + (0.3 + r() * 0.5).toFixed(2) + ')'; x.fillRect(r() * 256, r() * 256, 1 + r() * 2, 2 + r() * 4); }
    return repTex(T, c); }
  function dirtTex(T) { var c = cvs(256, 256), x = c.getContext('2d'), r = rnd(11); x.fillStyle = '#9a7b55'; x.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 1800; i++) { var v = 120 + Math.floor(r() * 70); x.fillStyle = 'rgba(' + v + ',' + Math.floor(v * 0.8) + ',' + Math.floor(v * 0.55) + ',' + (0.25 + r() * 0.5).toFixed(2) + ')'; x.beginPath(); x.arc(r() * 256, r() * 256, 0.6 + r() * 2.2, 0, 7); x.fill(); }
    return repTex(T, c); }
  function rugTex(T, col) { var c = cvs(128, 256), x = c.getContext('2d'); x.fillStyle = '#5a2a1a'; x.fillRect(0, 0, 128, 256); x.strokeStyle = col; x.lineWidth = 10; x.strokeRect(10, 10, 108, 236); x.strokeStyle = '#d8b46a'; x.lineWidth = 3; x.strokeRect(22, 22, 84, 212);
    for (var i = 0; i < 6; i++) { x.fillStyle = i % 2 ? col : '#d8b46a'; x.beginPath(); x.moveTo(64, 40 + i * 32); x.lineTo(80, 56 + i * 32); x.lineTo(64, 72 + i * 32); x.lineTo(48, 56 + i * 32); x.fill(); } var t = texOf(T, c); t.wrapT = T.RepeatWrapping; return t; }
  function luminance(hex) { var n = parseInt(String(hex).replace('#', ''), 16); return ((n >> 16 & 255) * 0.299 + (n >> 8 & 255) * 0.587 + (n & 255) * 0.114) / 255; }
  /* ── 🔤 3D text panels that always fit (Ryan 2026-10-21): text is measured first, wrapped onto up to `lines` lines,
        and the font shrinks until every line fits its box — nothing is clipped or cut off. Canvases are drawn at 2×
        for crisp edges up close; the panel's world size follows the text's real aspect ratio. ── */
  function fitLines(x, text, maxW, px, minPx, maxLines, weight, family) {
    var words = String(text || '').split(/\s+/).filter(Boolean), out;
    for (var size = px; size >= minPx; size -= 2) { x.font = weight + ' ' + size + 'px ' + family; out = []; var cur = '';
      for (var i = 0; i < words.length; i++) { var tryS = cur ? cur + ' ' + words[i] : words[i]; if (x.measureText(tryS).width <= maxW || !cur) cur = tryS; else { out.push(cur); cur = words[i]; } }
      if (cur) out.push(cur);
      if (out.length <= maxLines && out.every(function (l) { return x.measureText(l).width <= maxW; })) return { lines: out, px: size };
    }
    x.font = weight + ' ' + minPx + 'px ' + family; var all = out || [String(text || '')], keep = all.slice(0, maxLines);   // last resort: ellipsis on the final line
    var last = keep[keep.length - 1] || ''; while (last.length > 1 && x.measureText(last + '…').width > maxW) last = last.slice(0, -1); if (all.length > maxLines || last !== keep[keep.length - 1]) keep[keep.length - 1] = last + '…';
    return { lines: keep, px: minPx };
  }
  /** a camera-facing label that sizes itself to its text (opt.w ≈ old width → sets the height) */
  function labelSprite(T, text, opt) {
    opt = opt || {}; var px = (opt.px || 40) * 2, pad = 28 * 2, meas = cvs(8, 8).getContext('2d'); meas.font = '800 ' + px + 'px system-ui';
    var maxW = (opt.maxChars ? opt.maxChars * px * 0.55 : 1600), f = fitLines(meas, text, maxW, px, Math.round(px * 0.6), opt.lines || 2, '800', 'system-ui');
    meas.font = '800 ' + f.px + 'px system-ui'; var tw = Math.max.apply(0, f.lines.map(function (l) { return meas.measureText(l).width; })), lh = f.px * 1.18;
    var cw = Math.ceil(tw + pad * 2), ch = Math.ceil(lh * f.lines.length + pad * 1.1), c = cvs(cw, ch), x = c.getContext('2d');
    x.fillStyle = opt.bg || 'rgba(20,12,30,.82)'; roundRect(x, 4, 4, cw - 8, ch - 8, Math.min(36, ch / 3)); x.fill(); x.strokeStyle = opt.border || 'rgba(255,216,107,.55)'; x.lineWidth = 4; x.stroke();
    x.fillStyle = opt.fg || '#fff'; x.font = '800 ' + f.px + 'px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
    f.lines.forEach(function (l, i) { x.fillText(l, cw / 2, ch / 2 + (i - (f.lines.length - 1) / 2) * lh); });
    var tex = texOf(T, c), sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    var hWorld = (opt.w || 2.6) * 96 / 512 * (f.lines.length > 1 ? 1.55 : 1) * (f.px / px), wWorld = hWorld * cw / ch;
    if (opt.maxW && wWorld > opt.maxW) { hWorld *= opt.maxW / wWorld; wWorld = opt.maxW; }
    sp.scale.set(wWorld, hWorld, 1); sp.userData.c = c; return sp;
  }
  /** redraw a live label in place (auction clocks) */
  function relabel(T, sp, text, opt) { var n = labelSprite(T, text, opt), old = sp.material.map; sp.material.map = n.material.map; sp.material.needsUpdate = true; sp.scale.copy(n.scale); if (old) old.dispose(); n.material.dispose(); }
  function signTex(T, col, text, sub, logoImg) {
    var W = 2048, Hh = 400, c = cvs(W, Hh), x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, W, 300);
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 284, W, 16);
    for (var i = 0; i < 16; i++) { x.fillStyle = col; x.beginPath(); x.arc(i * 128 + 64, 300, 64, 0, Math.PI); x.fill(); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 6; x.beginPath(); x.arc(i * 128 + 64, 300, 56, 0, Math.PI); x.stroke(); }
    var light = luminance(col) > 0.62; x.textAlign = 'center'; x.textBaseline = 'middle';
    var left = 60, right = W - 60; if (logoImg) { try { x.save(); x.beginPath(); x.arc(180, 144, 112, 0, 7); x.clip(); x.drawImage(logoImg, 68, 32, 224, 224); x.restore(); x.strokeStyle = '#ffd86b'; x.lineWidth = 10; x.beginPath(); x.arc(180, 144, 112, 0, 7); x.stroke(); left = 330; } catch (_) {} }
    var maxW = right - left, cx = (left + right) / 2, f = fitLines(x, text, maxW, 128, 56, sub ? 1 : 2, '900', 'Georgia, serif');
    x.fillStyle = light ? '#2a1a08' : '#fff'; if (!light) { x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 12; } x.font = '900 ' + f.px + 'px Georgia, serif';
    var top = sub ? 112 : 150, lh = f.px * 1.05; f.lines.forEach(function (l, i) { x.fillText(l, cx, top + (i - (f.lines.length - 1) / 2) * lh); }); x.shadowBlur = 0;
    if (sub) { var f2 = fitLines(x, sub, maxW, 60, 34, 1, '700', 'system-ui'); x.font = '700 ' + f2.px + 'px system-ui'; x.fillStyle = light ? 'rgba(40,26,8,.85)' : 'rgba(255,255,255,.92)'; x.fillText(f2.lines[0], cx, 236); }
    return texOf(T, c);
  }
  function roundRect(x, a, b, w0, h0, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w0, b, a + w0, b + h0, r); x.arcTo(a + w0, b + h0, a, b + h0, r); x.arcTo(a, b + h0, a, b, r); x.arcTo(a, b, a + w0, b, r); x.closePath(); }
  function priceTex(T, L) { var c = cvs(256, 96), x = c.getContext('2d'); x.fillStyle = '#f7f0dc'; roundRect(x, 4, 4, 248, 88, 12); x.fill(); x.strokeStyle = '#8a6a2a'; x.lineWidth = 4; x.stroke();
    x.fillStyle = '#2a1a08'; x.font = '900 38px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
    var pt = L.kind === 'real' ? usd(L.priceUsd) : L.priceTm ? '⚡' + fmt(L.priceTm) : '💰' + fmt(L.priceGold), f = fitLines(x, pt, 228, 38, 18, 1, '900', 'system-ui'); x.font = '900 ' + f.px + 'px system-ui'; x.fillText(f.lines[0], 128, 50); return texOf(T, c); }
  function plaqueTex(T, lot) { var c = cvs(512, 320), x = c.getContext('2d'); x.fillStyle = '#2b1a0e'; roundRect(x, 4, 4, 504, 312, 26); x.fill(); x.strokeStyle = '#d8b46a'; x.lineWidth = 8; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffd86b'; x.font = '900 86px Georgia, serif'; x.fillText(lot.id, 256, 82);
    x.fillStyle = '#7cff9b'; var fv = fitLines(x, usd(lot.value.usd), 470, 46, 24, 1, '800', 'system-ui'); x.font = '800 ' + fv.px + 'px system-ui'; x.fillText(fv.lines[0], 256, 168); x.fillStyle = '#e8dcc0'; x.font = '600 30px system-ui';
    x.fillText(fmt(lot.value.sales) + ' sale' + (lot.value.sales === 1 ? '' : 's') + ' · ' + (lot.vendorsEver || 0) + ' vendor' + (lot.vendorsEver === 1 ? '' : 's'), 256, 222);
    x.fillText(lot.vendorId ? (lot.front ? '★ front row' : 'lifetime sales') : 'AVAILABLE', 256, 270); return texOf(T, c); }
  function emojiTex(T, e, bg) { var c = cvs(256, 256), x = c.getContext('2d'); x.fillStyle = bg || '#2a2038'; x.fillRect(0, 0, 256, 256); x.font = '150px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 128, 140); return texOf(T, c); }
  function loadImg(url) { return new Promise(function (ok) { if (!url) return ok(null); var im = new Image(); im.crossOrigin = 'anonymous'; im.onload = function () { ok(im); }; im.onerror = function () { ok(null); }; im.src = url; setTimeout(function () { ok(null); }, 9000); }); }

  /* ── 🌬️ wind: canvas billows on the GPU (all tents share one clock; pinned edges stay put) ── */
  function windify(T, mat, mode, amp) {
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uWind = S.windU;
      sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        'vec4 wpW = modelMatrix * vec4(position, 1.0);',
        'float ph = uWind * 1.7 + wpW.x * 0.45 + wpW.z * 0.31;',
        'float gust = 0.6 + 0.4 * sin(uWind * 0.37 + wpW.x * 0.05);',
        mode === 'flap' ? 'float pin = clamp(1.0 - uv.y, 0.0, 1.0);'      // valance: hangs from its top edge
          : 'float pin = sin(3.14159 * uv.x) * sin(3.14159 * uv.y);',   // panels: pinned all round, billow in the middle
        'transformed += normal * (sin(ph) * 0.6 + sin(ph * 2.3 + 1.7) * 0.4) * ' + amp.toFixed(3) + ' * pin * gust;'
      ].join('\n'));
    };
    mat.customProgramCacheKey = function () { return 'wind-' + mode + amp; };
    return mat;
  }
  function panel(T, w0, h0, mat, segW, segH) { return new T.Mesh(new T.PlaneGeometry(w0, h0, segW || 8, segH || 6), mat); }

  /* ── 👽 aliens on hover-saucers (Ryan 2026-10-21): sculpted grey ETs with big heads, riding little UFOs ──
        Head: a high-resolution sphere sculpted vertex by vertex — huge cranium swelling at the back, temples pinched in,
        deep eye sockets, a soft brow ridge, cheekbones, a tiny nose and mouth, tapering to a small chin. Skin: physical
        material with a procedural pore/wrinkle bump map (forehead furrows, crow's feet, under-eye creases) and a faint
        subsurface glow. Eyes: big glossy almond lenses set into the sockets, each with a catch-light. Arms are jointed
        (shoulder → elbow → wrist) with three long two-jointed fingers and bulb fingertips, so a wave bends the elbow
        outward instead of swinging through the body. The saucer: a lathe-turned metal hull, glowing rim lights,
        a windshield, a control yoke and a faint tractor beam to the ground. ── */
  var _skinBump = null;
  function skinBump(T) {
    if (_skinBump) return _skinBump; var c = cvs(1024, 512), x = c.getContext('2d'), r = rnd(4242);
    x.fillStyle = '#808080'; x.fillRect(0, 0, 1024, 512);
    for (var i = 0; i < 26000; i++) { var v = 104 + Math.floor(r() * 48); x.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',.38)'; var s0 = 0.8 + r() * 1.6; x.fillRect(r() * 1024, r() * 512, s0, s0); }   // pores
    x.lineCap = 'round';
    var line = function (u0, u1, yy, wv, lw, a) { x.strokeStyle = 'rgba(38,38,38,' + a + ')'; x.lineWidth = lw; x.beginPath(); for (var u = u0; u <= u1 + 1e-6; u += 0.004) { var px = u * 1024, py = yy * 512 + Math.sin(u * 60 + yy * 40) * wv + Math.pow((u - (u0 + u1) / 2) * 8, 2) * 2.2; if (u === u0) x.moveTo(px, py); else x.lineTo(px, py); } x.stroke(); };
    for (var k = 0; k < 6; k++) line(0.12 + k * 0.006, 0.38 - k * 0.006, 0.25 + k * 0.024, 1.6, 3.2 - k * 0.35, 0.5 - k * 0.05);   // forehead furrows (front of the head is u ≈ 0.25)
    [0.12, 0.38].forEach(function (u) { for (var k2 = 0; k2 < 4; k2++) { x.strokeStyle = 'rgba(40,40,40,.4)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(u * 1024, 250 + k2 * 6); x.lineTo(u * 1024 + (u < 0.25 ? -38 : 38), 238 + k2 * 14); x.stroke(); } });   // crow's feet
    for (var k3 = 0; k3 < 3; k3++) { line(0.17, 0.235, 0.555 + k3 * 0.014, 0.6, 1.6, 0.35); line(0.265, 0.33, 0.555 + k3 * 0.014, 0.6, 1.6, 0.35); }   // under-eye creases
    line(0.2, 0.3, 0.7, 0.4, 2, 0.3);   // mouth line
    var g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0.9, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,60,60,.4)'); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    _skinBump = new T.CanvasTexture(c); _skinBump.wrapS = T.RepeatWrapping; _skinBump.anisotropy = 8; return _skinBump;
  }
  /** the sculpted head (unit-ish sphere; scaled by the caller) — eye centres are returned for placing the lenses */
  function headGeo(T, kind) {
    var g = new T.SphereGeometry(1, 96, 72), P = g.attributes.position, v = new T.Vector3();
    var G = function (dx, dy, s) { return Math.exp(-(dx * dx + dy * dy) / (2 * s * s)); };
    var back = kind === 'tall' ? 0.1 : kind === 'wide' ? 0.22 : 0.18, EX = 0.37, EY = -0.04;
    for (var i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); var x = v.x, y = v.y, z = v.z, ax = Math.abs(x), front = Math.max(0, z);
      var rr = 1
        - 0.085 * G(ax - EX, y - EY, 0.17) * front                       // deep eye sockets
        + 0.022 * Math.exp(-Math.pow((y - 0.17) / 0.05, 2)) * Math.max(0, z - 0.55) * 2.2   // soft brow ridge
        + 0.03 * G(ax - 0.45, y + 0.3, 0.12) * front                       // cheekbones
        - 0.04 * G(ax - 0.86, y - 0.12, 0.16)                              // pinched temples
        + 0.018 * G(x, y + 0.4, 0.045) * Math.max(0, z - 0.75) * 4          // tiny nose bridge
        - 0.012 * Math.exp(-Math.pow((y + 0.62) / 0.022, 2)) * G(x, 0, 0.09) * front;   // mouth slit
      var sx = y < 0 ? 1 - Math.pow(-y, 1.45) * 0.62 : 1 + y * 0.04, sz = y < 0 ? 1 - Math.pow(-y, 1.3) * 0.34 : 1 + y * 0.06;
      x *= sx * rr; y *= rr; z *= sz * rr;
      if (v.z < 0 && v.y > -0.2) z *= 1 + back * (v.y + 0.2) * (-v.z);       // the cranium swells out at the back
      if (v.y < -0.55) z += 0.07 * (-v.y - 0.55) * Math.max(0, v.z);         // small chin, a touch forward
      P.setXYZ(i, x, y, z); }
    g.computeVertexNormals();
    var eyes = [-1, 1].map(function (s) { var ex = s * EX, ey = EY, ez = Math.sqrt(Math.max(0, 1 - ex * ex - ey * ey)), sxx = 1 - 0, k = 0.86; return new T.Vector3(ex * k * sxx, ey * k, ez * k); });
    return { geo: g, eyes: eyes };
  }
  var _geoCache = {};
  function cachedHead(T, kind) { return _geoCache[kind] || (_geoCache[kind] = headGeo(T, kind)); }
  function finger(T, m, len) { var f = new T.Group(), a = new T.Mesh(new T.CylinderGeometry(0.0085, 0.0095, len, 8), m); a.position.y = -len / 2; f.add(a);
    var j = new T.Group(); j.position.y = -len; f.add(j); var kn = new T.Mesh(new T.SphereGeometry(0.0105, 8, 6), m); j.add(kn);
    var b = new T.Mesh(new T.CylinderGeometry(0.0072, 0.0085, len * 0.85, 8), m); b.position.y = -len * 0.425; j.add(b);
    var tip = new T.Mesh(new T.SphereGeometry(0.0135, 10, 8), m); tip.scale.set(1, 1.15, 0.9); tip.position.y = -len * 0.85 - 0.006; j.add(tip); f.userData.j = j; return f; }
  /** one jointed arm: shoulder group → elbow → wrist with a 3-fingered hand + thumb */
  function arm(T, s, suitM, shirtM, skinM) {
    var sh = new T.Group(), up = new T.Mesh(new T.CylinderGeometry(0.042, 0.036, 0.25, 12), suitM); up.position.y = -0.125; sh.add(up);
    var el = new T.Group(); el.position.y = -0.25; sh.add(el); var ej = new T.Mesh(new T.SphereGeometry(0.037, 10, 8), suitM); el.add(ej);
    var fo = new T.Mesh(new T.CylinderGeometry(0.034, 0.03, 0.24, 12), suitM); fo.position.y = -0.12; el.add(fo);
    var cuff = new T.Mesh(new T.CylinderGeometry(0.031, 0.031, 0.025, 12), shirtM); cuff.position.y = -0.245; el.add(cuff);
    var wr = new T.Group(); wr.position.y = -0.26; el.add(wr);
    var wrist = new T.Mesh(new T.CylinderGeometry(0.016, 0.02, 0.04, 8), skinM); wrist.position.y = -0.01; wr.add(wrist);
    var palm = new T.Mesh(new T.SphereGeometry(0.03, 12, 10), skinM); palm.scale.set(1.05, 1.25, 0.55); palm.position.y = -0.045; wr.add(palm);
    var fingers = [];
    for (var i = -1; i <= 1; i++) { var f = finger(T, skinM, 0.075 + (i === 0 ? 0.012 : 0)); f.position.set(i * 0.017, -0.075, 0); f.rotation.z = i * 0.12; wr.add(f); fingers.push(f); }
    var th = finger(T, skinM, 0.05); th.position.set(-s * 0.026, -0.05, 0.012); th.rotation.z = -s * 0.7; th.rotation.x = 0.4; wr.add(th);
    var gavel = null; if (s > 0) { gavel = new T.Group(); var gw = new T.MeshStandardMaterial({ color: 0x5a3216, roughness: 0.4 }); var hd = new T.Mesh(new T.CylinderGeometry(0.008, 0.009, 0.2, 8), gw); hd.rotation.x = Math.PI / 2; hd.position.z = 0.09; gavel.add(hd);
      var hm = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.1, 14), gw); hm.rotation.z = Math.PI / 2; hm.position.z = 0.19; gavel.add(hm); var bnd = new T.Mesh(new T.CylinderGeometry(0.031, 0.031, 0.012, 14), new T.MeshStandardMaterial({ color: 0xd8b46a, metalness: 1, roughness: 0.25 })); bnd.rotation.z = Math.PI / 2; bnd.position.z = 0.19; gavel.add(bnd);
      gavel.position.y = -0.07; gavel.visible = false; wr.add(gavel); }
    sh.userData = { el: el, wr: wr, fingers: fingers, s: s, gavel: gavel }; return sh;
  }
  /** pose an arm: 'rest' (hands on the yoke), 'wave', 'gavel' — t in ms */
  function poseArm(a, mode, t, k) {
    var u = a.userData, s = u.s; k = k == null ? 1 : k;
    if (u.gavel) u.gavel.visible = mode === 'gavel';
    if (mode === 'wave') { a.rotation.set(0, 0, s * (2.25 + Math.sin(t / 900) * 0.05) * k + s * 0.18 * (1 - k)); u.el.rotation.set(0, 0, s * (0.35 + Math.sin(t / 170) * 0.45) * k); u.wr.rotation.set(0, 0, 0); u.fingers.forEach(function (f, i) { f.userData.j.rotation.x = 0.05; f.rotation.x = 0; }); return; }
    if (mode === 'gavel') { var bang = Math.max(0, Math.sin(t / 160)); a.rotation.set(-1.2 - bang * 0.5, 0, s * 0.3); u.el.rotation.set(-0.9 + bang * 0.5, 0, 0); u.wr.rotation.set(0.3, 0, 0); u.fingers.forEach(function (f) { f.userData.j.rotation.x = 1.1; }); return; }
    a.rotation.set(-0.55, 0, s * 0.16); u.el.rotation.set(-0.95, 0, -s * 0.05); u.wr.rotation.set(0.15, 0, 0);
    u.fingers.forEach(function (f, i) { f.userData.j.rotation.x = 0.5 + Math.sin(t / 700 + i) * 0.08; });   // idle finger tapping on the yoke
  }
  function saucer(T, hull, scale) {
    var g = new T.Group(), FX = S && S.FX;
    var prof = [[0, -0.17], [0.2, -0.165], [0.46, -0.115], [0.66, -0.055], [0.79, -0.005], [0.82, 0.018], [0.77, 0.05], [0.58, 0.085], [0.38, 0.11], [0.31, 0.125], [0.3, 0.13]].map(function (p) { return new T.Vector2(p[0], p[1]); });
    var hullM = new T.MeshPhysicalMaterial({ color: new T.Color(hull || '#c9ced6'), metalness: 0.92, roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.15, envMapIntensity: 1.3 });
    if (FX && FX.q !== 'low') FX.proc(hullM, 'metal');
    var hullMesh = new T.Mesh(new T.LatheGeometry(prof, 64), hullM); g.add(hullMesh);
    var seamM = new T.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.8, roughness: 0.4 });
    var band = new T.Mesh(new T.TorusGeometry(0.805, 0.016, 8, 64), seamM); band.rotation.x = Math.PI / 2; band.position.y = 0.012; g.add(band);
    var lip = new T.Mesh(new T.TorusGeometry(0.305, 0.022, 8, 40), seamM); lip.rotation.x = Math.PI / 2; lip.position.y = 0.13; g.add(lip);
    var floor = new T.Mesh(new T.CircleGeometry(0.3, 32), new T.MeshStandardMaterial({ color: 0x15171c, roughness: 0.6, metalness: 0.4 })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.09; g.add(floor);
    var lights = [], cols = [0xff4040, 0xffd040, 0x40ff90, 0x40c8ff, 0xd060ff];
    for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2, L = new T.Mesh(new T.SphereGeometry(0.026, 10, 8), new T.MeshBasicMaterial({ color: cols[i % cols.length] })); L.position.set(Math.cos(a) * 0.79, 0.022, Math.sin(a) * 0.79); g.add(L); lights.push(L); }
    var under = new T.Mesh(new T.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new T.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x4fd8ff, emissiveIntensity: 1.6, roughness: 0.3 })); under.position.y = -0.16; g.add(under);
    var ring = new T.Mesh(new T.RingGeometry(0.3, 0.42, 48), new T.MeshBasicMaterial({ color: 0x6fe0ff, transparent: true, opacity: 0.55, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false })); ring.rotation.x = Math.PI / 2; ring.position.y = -0.135; g.add(ring);
    var beam = new T.Mesh(new T.CylinderGeometry(0.14, 0.62, 1, 32, 1, true), new T.MeshBasicMaterial({ color: 0x8feaff, transparent: true, opacity: 0.07, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false })); beam.position.y = -0.67; g.add(beam);
    var glass = new T.Mesh(new T.SphereGeometry(0.4, 40, 14, Math.PI / 2 - 0.85, 1.7, 0.35, 0.95), new T.MeshPhysicalMaterial({ color: 0xbfe8ff, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.22, clearcoat: 1, envMapIntensity: 2.2, side: T.DoubleSide, depthWrite: false })); glass.position.y = 0.05; g.add(glass);
    var yoke = new T.Mesh(new T.BoxGeometry(0.22, 0.05, 0.08), seamM); yoke.position.set(0, 0.23, 0.2); yoke.rotation.x = -0.35; g.add(yoke);
    var scr = new T.Mesh(new T.PlaneGeometry(0.17, 0.035), new T.MeshBasicMaterial({ color: 0x5fffb0 })); scr.position.set(0, 0.255, 0.215); scr.rotation.x = -0.35 - Math.PI / 2 + Math.PI / 2; scr.rotation.x = -0.35; g.add(scr);
    var col = new T.Mesh(new T.CylinderGeometry(0.018, 0.022, 0.16, 8), seamM); col.position.set(0, 0.15, 0.22); g.add(col);
    if (scale) g.scale.setScalar(scale);
    g.userData = { lights: lights, beam: beam, ring: ring, hullM: hullM }; return g;
  }
  /** a festival alien riding its hover-saucer. opts: { hover (m), hull, scale } */
  function alien(T, a, scale, opts) {
    a = a || randAlien(1); opts = opts || {}; var root = new T.Group(), hover = opts.hover == null ? 0.95 : opts.hover;
    var skinC = new T.Color(a.skin), suitC = new T.Color(a.outfit), acc = a.pattern;
    var skinM = new T.MeshPhysicalMaterial({ color: skinC, roughness: 0.52, metalness: 0, clearcoat: 0.22, clearcoatRoughness: 0.55, envMapIntensity: 0.55, bumpMap: skinBump(T), bumpScale: 0.006, emissive: skinC.clone().multiplyScalar(0.06) });
    var suitM = new T.MeshStandardMaterial({ color: suitC, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.5 }), shirtM = new T.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.7 }), tieM = new T.MeshStandardMaterial({ color: suitC.getHex() > 0xaaaaaa ? 0x111114 : 0x0b0b0d, roughness: 0.35 });
    if (S && S.FX && S.FX.q !== 'low') S.FX.proc(suitM, 'canvas', { scale: 4 });
    var ship = saucer(T, opts.hull, 1); ship.position.y = hover; root.add(ship);
    var rider = new T.Group(); rider.position.y = 0.09; ship.add(rider);
    // torso: a lathe-turned jacket, narrow waist to square shoulders, with lapels, a white shirt and a black tie
    var tp = [[0.001, 0], [0.13, 0], [0.145, 0.08], [0.165, 0.2], [0.18, 0.31], [0.17, 0.37], [0.12, 0.42], [0.05, 0.445], [0.001, 0.45]].map(function (p) { return new T.Vector2(p[0], p[1]); });
    var torso = new T.Mesh(new T.LatheGeometry(tp, 32), suitM); torso.scale.set(1.3, 1, 0.78); rider.add(torso);
    var fz = 0.18 * 0.78 - 0.004;
    var shirt = new T.Mesh(new T.PlaneGeometry(0.09, 0.2), shirtM); shirt.position.set(0, 0.31, fz + 0.002); shirt.rotation.x = -0.08; rider.add(shirt);
    [-1, 1].forEach(function (s) { var lap = new T.Mesh(new T.PlaneGeometry(0.055, 0.22), suitM); lap.position.set(s * 0.045, 0.3, fz + 0.006); lap.rotation.z = s * 0.3; lap.rotation.x = -0.08; rider.add(lap); });
    var tie = new T.Mesh(new T.PlaneGeometry(0.03, 0.18), tieM); tie.position.set(0, 0.29, fz + 0.008); tie.rotation.x = -0.08; rider.add(tie);
    var knot = new T.Mesh(new T.BoxGeometry(0.034, 0.026, 0.016), tieM); knot.position.set(0, 0.395, fz); rider.add(knot);
    if (acc === 'badge') { var bd = new T.Mesh(new T.CircleGeometry(0.024, 18), new T.MeshStandardMaterial({ color: 0xd8b46a, metalness: 1, roughness: 0.25 })); bd.position.set(-0.11, 0.32, fz - 0.01); bd.rotation.y = -0.45; rider.add(bd); }
    // arms (jointed) — shoulders sit at the outer edge of the jacket so nothing swings through the body
    var armL = arm(T, -1, suitM, shirtM, skinM), armR = arm(T, 1, suitM, shirtM, skinM);
    armL.position.set(-0.245, 0.38, 0); armR.position.set(0.245, 0.38, 0); rider.add(armL); rider.add(armR);
    [-1, 1].forEach(function (s) { var cap = new T.Mesh(new T.SphereGeometry(0.06, 14, 10), suitM); cap.scale.set(1, 0.7, 0.85); cap.position.set(s * 0.215, 0.39, 0); rider.add(cap); });
    poseArm(armL, 'rest', 0); poseArm(armR, 'rest', 0);
    // a thin neck and the big sculpted head
    var neck = new T.Mesh(new T.CylinderGeometry(0.03, 0.04, 0.16, 12), skinM); neck.position.y = 0.52; rider.add(neck);
    var hs = { bulb: [1.18, 1.08, 1.12], round: [1.04, 1.0, 1.04], tall: [0.94, 1.26, 1.0], wide: [1.3, 0.94, 1.08] }[a.head] || [1.15, 1.08, 1.1], R0 = 0.27;
    var hg = new T.Group(); hg.position.y = 0.6 + R0 * 0.82 * hs[1]; rider.add(hg);
    var H0 = cachedHead(T, a.head), head = new T.Mesh(H0.geo, skinM); head.scale.set(R0 * hs[0], R0 * hs[1], R0 * hs[2]); hg.add(head);
    var eyeM = new T.MeshPhysicalMaterial({ color: 0x030306, roughness: 0.04, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.6 });
    var glintM = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    var n = a.eyes || 2, centres = n === 2 ? H0.eyes : n === 1 ? [new T.Vector3(0, -0.04 * 0.86, 0.86)] : n === 3 ? [H0.eyes[0], new T.Vector3(0, 0.2 * 0.86, 0.9 * 0.86), H0.eyes[1]] : [H0.eyes[0], new T.Vector3(-0.17, 0.2, 0.84), new T.Vector3(0, 0.26, 0.84), new T.Vector3(0.17, 0.2, 0.84), H0.eyes[1]];
    centres.forEach(function (c0, k) {
      var big = n <= 2 ? 1 : (k === 0 || k === centres.length - 1) ? 0.85 : 0.45, p = new T.Vector3(c0.x * R0 * hs[0], c0.y * R0 * hs[1], c0.z * R0 * hs[2]);
      var e = new T.Mesh(new T.SphereGeometry(1, 28, 18), eyeM); e.scale.set(0.105 * big, 0.052 * big, 0.04 * big); e.position.copy(p);
      e.lookAt(p.clone().multiplyScalar(3)); e.rotateZ(c0.x === 0 ? 0 : (c0.x < 0 ? 0.48 : -0.48)); hg.add(e);
      var gl = new T.Mesh(new T.SphereGeometry(0.012 * big, 8, 6), glintM); gl.position.set(0.35, 0.45, 0.85); e.add(gl);   // catch-light (in the lens' own space)
    });
    if (acc === 'shades') { var glM = new T.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.04, metalness: 0.65, clearcoat: 1, envMapIntensity: 2.8 });
      [-1, 1].forEach(function (s) { var c1 = H0.eyes[s < 0 ? 0 : 1], p2 = new T.Vector3(c1.x * R0 * hs[0] * 1.06, c1.y * R0 * hs[1], c1.z * R0 * hs[2] * 1.12); var lens = new T.Mesh(new T.SphereGeometry(1, 20, 12), glM); lens.scale.set(0.115, 0.058, 0.018); lens.position.copy(p2); lens.lookAt(p2.clone().multiplyScalar(3)); lens.rotateZ(s < 0 ? 0.42 : -0.42); hg.add(lens); });
      var br = new T.Mesh(new T.BoxGeometry(0.05, 0.008, 0.008), glM); br.position.set(0, -0.0, R0 * hs[2] * 0.97); hg.add(br); }
    if (acc === 'earpiece') { var ep = new T.Mesh(new T.TorusGeometry(0.028, 0.004, 6, 16, Math.PI * 1.3), new T.MeshStandardMaterial({ color: 0xd8d8e0, roughness: 0.3 })); ep.position.set(R0 * hs[0] * 0.93, -0.05, 0.02); ep.rotation.y = Math.PI / 2; hg.add(ep);
      var wire = new T.Mesh(new T.CylinderGeometry(0.002, 0.002, 0.2, 4), new T.MeshStandardMaterial({ color: 0xd8d8e0 })); wire.position.set(R0 * hs[0] * 0.8, -0.16, -0.02); wire.rotation.z = 0.25; hg.add(wire); }
    var na = a.antennae || 0, tipM = new T.MeshStandardMaterial({ color: 0xffffff, emissive: skinC, emissiveIntensity: 1.4 });
    for (var j = 0; j < na; j++) { var ax = na === 1 ? 0 : (j / (na - 1) - 0.5) * 0.24, stalk = new T.Mesh(new T.CylinderGeometry(0.005, 0.009, 0.2, 6), skinM); stalk.position.set(ax, R0 * hs[1] * 0.98 + 0.08, -0.03); stalk.rotation.z = -ax * 1.4; hg.add(stalk);
      var tip = new T.Mesh(new T.SphereGeometry(0.022, 10, 8), tipM); tip.position.set(ax - Math.sin(-ax * 1.4) * 0.1, R0 * hs[1] * 0.98 + 0.18, -0.03); hg.add(tip); }
    if (scale) root.scale.setScalar(scale);
    root.userData = { head: hg, armL: armL, armR: armR, body: torso, ship: ship, hover: hover, alien: a, ph: Math.random() * 6.28 };
    return root;
  }
  /** per-frame life: bob and bank the saucer, blink the rim lights, pose the arms */
  function animAlien(g, t, mode, vel) {
    var u = g.userData; if (!u.ship) return; var sh = u.ship, L = sh.userData.lights;
    sh.position.y = u.hover + Math.sin(t / 620 + u.ph) * 0.045; sh.rotation.z += ((vel ? -vel.x * 0.12 : 0) + Math.sin(t / 1300 + u.ph) * 0.02 - sh.rotation.z) * 0.1; sh.rotation.x += ((vel ? vel.z * 0.12 : 0) - sh.rotation.x) * 0.1;
    var on = Math.floor(t / 110 + u.ph * 3) % L.length; for (var i = 0; i < L.length; i++) L[i].scale.setScalar(i === on || i === (on + 6) % L.length ? 1.45 : 1);
    sh.userData.beam.scale.y = Math.max(0.2, sh.position.y - 0.17); sh.userData.beam.position.y = -0.17 - sh.userData.beam.scale.y / 2; sh.userData.beam.material.opacity = 0.05 + Math.sin(t / 300 + u.ph) * 0.02;
    poseArm(u.armL, mode === 'gavel' ? 'rest' : 'rest', t); poseArm(u.armR, mode === 'wave' ? 'wave' : mode === 'gavel' ? 'gavel' : 'rest', t);
  }

  /* ── one lot: a walk-in tent (occupied) or a roped-off empty plot (vacant) ── */
  function lotFrame(lot) {
    var ax = lot.aisleIdx * AISLE_GAP, row = Math.floor((lot.n - 1) / 2), side = lot.n % 2 ? -1 : 1, z = -8 - row * LOT_W;
    // the tent's local +z faces the aisle; it extends away from the aisle (local −z)
    return { x: ax + side * AISLE_HALF, z: z, side: side, face: side < 0 ? Math.PI / 2 : -Math.PI / 2 };
  }
  function toWorld(f, lx, lz) { var c = Math.cos(f.face), s = Math.sin(f.face); return [f.x + lx * c + lz * s, f.z - lx * s + lz * c]; }
  function addBox(f, lx0, lz0, lx1, lz1) { var a = toWorld(f, lx0, lz0), b = toWorld(f, lx1, lz1); S.obstacles.push([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]); }
  function buildLot(T, sc, lot) {
    var f = lotFrame(lot), g = new T.Group(); g.position.set(f.x, 0, f.z); g.rotation.y = f.face; sc.add(g);
    var poleM = new T.MeshStandardMaterial({ color: 0xd8d2c4, metalness: 0.85, roughness: 0.35 }), FX = S.FX;
    // the lot plaque on a post at the aisle edge (lot id + lifetime sales)
    var post = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 1.4, 8), new T.MeshStandardMaterial({ color: 0x5a3a1e, roughness: 0.8 })); post.position.set(TENT_W / 2 + 0.35, 0.7, 0.2); g.add(post);
    var plq = new T.Mesh(new T.PlaneGeometry(0.8, 0.5), new T.MeshBasicMaterial({ map: plaqueTex(T, lot), side: T.DoubleSide })); plq.position.set(TENT_W / 2 + 0.35, 1.55, 0.21); g.add(plq);
    var L0 = { lot: lot, g: g, f: f, plaque: plq, items: [], loaded: false };
    if (!lot.shop) {   // vacant: rope + stakes + an "available" sign
      var ropeM = new T.MeshStandardMaterial({ color: 0xc8a86a, roughness: 0.9 }), D0 = BASE_D + 1;
      [[-TENT_W / 2, 0], [TENT_W / 2, 0], [TENT_W / 2, -D0], [-TENT_W / 2, -D0]].forEach(function (q) { var s0 = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 0.7, 6), ropeM); s0.position.set(q[0], 0.35, q[1]); g.add(s0); });
      [[0, 0, TENT_W, 0], [TENT_W / 2, -D0 / 2, D0, Math.PI / 2], [0, -D0, TENT_W, 0], [-TENT_W / 2, -D0 / 2, D0, Math.PI / 2]].forEach(function (q) { var r0 = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, q[2], 4), ropeM); r0.rotation.z = Math.PI / 2; r0.rotation.y = q[3]; r0.position.set(q[0], 0.6, q[1]); g.add(r0); });
      var em = labelSprite(T, (lot.front ? '★ Front row · ' : '') + 'Lot ' + lot.id + ' · available', { w: 3.2, fg: lot.front ? '#ffd86b' : '#cfe' }); em.position.set(0, 1.6, -D0 / 2); g.add(em);
      if (FX) FX.shade(g, true, false); S.lots.push(L0); return L0;
    }
    var shop = lot.shop, t = shop.tent || {}, col = t.color || '#c0392b', style = t.style || 'peak', admin = shop.admin;
    var secs = Math.max(0, Math.min(MAX_SEC, shop.sections || 0)), D0 = BASE_D + secs * SEC_D, W = TENT_W, colN = parseInt(col.replace('#', ''), 16);
    var mk = function (c, mode, amp) { var m = new T.MeshStandardMaterial({ color: c, roughness: 0.85, side: T.DoubleSide, envMapIntensity: 0.55 }); if (FX) { m.bumpMap = FX.clothBump(); m.bumpScale = 0.015; } return windify(T, m, mode, amp); };
    var clothM = mk(colN, 'panel', 0.07), wallM = mk(new T.Color(colN).multiplyScalar(0.6).getHex(), 'panel', 0.05), lightC = luminance(col) > 0.8;
    if (FX) { clothM.bumpMap = wallM.bumpMap = null; FX.proc(clothM, 'canvas'); FX.proc(wallM, 'canvas'); FX.proc(poleM, 'metal'); }
    if (style === 'striped') { var sc0 = cvs(256, 64), sx = sc0.getContext('2d'); for (var i = 0; i < 8; i++) { sx.fillStyle = i % 2 ? '#f6f1e6' : col; sx.fillRect(i * 32, 0, 32, 64); } var stx = repTex(T, sc0); stx.repeat.set(Math.max(2, Math.round(D0 / 1.6)), 1); clothM.map = stx; clothM.color.set(0xffffff); }
    // poles every section along both sides
    for (var zp = 0; zp >= -D0 - 0.01; zp -= Math.min(SEC_D, D0)) [-W / 2, W / 2].forEach(function (x0) { var p = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, H, 8), poleM); p.position.set(x0, H / 2, zp); g.add(p); });
    [-W / 2, W / 2].forEach(function (x0) { var p = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, H, 8), poleM); p.position.set(x0, H / 2, -D0); g.add(p); });
    // roof: a gable (two sloped canvas panels) — flat canopy style is one gently sagging sheet; pavilion has a raised crown
    var rise = style === 'canopy' ? 0.25 : style === 'pavilion' || admin ? 1.5 : 1.1, half = W / 2 + 0.25, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half), segZ = Math.max(4, Math.round(D0 / 0.8));
    [-1, 1].forEach(function (s) { var pv = new T.Group(); pv.position.set(s * half / 2, H + rise / 2, -D0 / 2); pv.rotation.z = -s * ang; var rp = panel(T, slope, D0 + 0.4, clothM, 6, segZ); rp.rotation.x = -Math.PI / 2; pv.add(rp); g.add(pv); });
    // gable ends: a triangle of cloth front and back
    var tri = new T.BufferGeometry(); tri.setAttribute('position', new T.Float32BufferAttribute([-half, 0, 0, half, 0, 0, 0, rise, 0], 3)); tri.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); tri.computeVertexNormals();
    [0.2, -D0 - 0.2].forEach(function (zz) { var gm = new T.Mesh(tri, wallM); gm.position.set(0, H, zz); g.add(gm); });
    if (style === 'pavilion' || admin) { var fin = new T.Mesh(new T.SphereGeometry(0.14, 12, 8), FX ? FX.metal(0xffd86b, 0.18) : new T.MeshStandardMaterial({ color: 0xffd86b, metalness: 0.9, roughness: 0.25 })); fin.position.set(0, H + rise + 0.18, 0.2); g.add(fin);
      var fin2 = fin.clone(); fin2.position.z = -D0 - 0.2; g.add(fin2); }
    // side walls (full length) and the back wall, billowing a little
    [-1, 1].forEach(function (s) { var sw = panel(T, D0, H, wallM, Math.max(4, Math.round(D0)), 4); sw.rotation.y = s * Math.PI / 2; sw.position.set(s * W / 2, H / 2, -D0 / 2); g.add(sw); addBox(f, s * W / 2 - 0.12, -D0, s * W / 2 + 0.12, 0.05); });
    var bw = panel(T, W, H, wallM, 6, 4); bw.position.set(0, H / 2, -D0); g.add(bw); addBox(f, -W / 2, -D0 - 0.15, W / 2, -D0 + 0.15);
    // front valance with the shop's sign — flaps from its top edge
    var vM = windify(T, new T.MeshBasicMaterial({ map: signTex(T, col, t.sign || shop.shopName, 'Lot ' + lot.id + (shop.location ? ' · ' + shop.location : ''), null), transparent: true, side: T.DoubleSide }), 'flap', 0.05);
    var val = panel(T, W + 0.1, (W + 0.1) * 200 / 1024, vM, 12, 3); val.position.set(0, H - 0.4, 0.06); g.add(val);
    if (shop.logo) loadImg(shop.logo).then(function (im) { if (!im || !S) return; var old = vM.map; vM.map = signTex(T, col, t.sign || shop.shopName, 'Lot ' + lot.id + (shop.location ? ' · ' + shop.location : ''), im); vM.needsUpdate = true; old.dispose(); });
    // rug down the middle
    var rugT = rugTex(T, col); rugT.repeat.set(1, Math.max(1, D0 / 3)); var rug = new T.Mesh(new T.PlaneGeometry(1.4, D0 - 0.3), new T.MeshStandardMaterial({ map: rugT, roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.015, -D0 / 2); rug.receiveShadow = true; g.add(rug);
    // tables down the left and right, the full length of the tent
    var tabM = new T.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.38, envMapIntensity: 0.9 }), skirtM = new T.MeshStandardMaterial({ color: lightC ? 0x2c3e50 : 0xf4efe2, roughness: 0.95 }), tl = D0 - 0.9;
    if (FX) { FX.proc(tabM, 'wood'); FX.proc(skirtM, 'canvas'); }
    [-1, 1].forEach(function (s) { var tx = s * (W / 2 - 0.55); var top = new T.Mesh(new T.BoxGeometry(0.8, 0.06, tl), tabM); top.position.set(tx, 0.8, -D0 / 2 - 0.15); g.add(top);
      var sk = new T.Mesh(new T.BoxGeometry(0.82, 0.72, tl + 0.02), skirtM); sk.position.set(tx, 0.42, -D0 / 2 - 0.15); g.add(sk);
      var run = new T.Mesh(new T.BoxGeometry(0.34, 0.012, tl * 0.96), clothM); run.position.set(tx - s * 0.12, 0.835, -D0 / 2 - 0.15); g.add(run);
      addBox(f, tx - 0.45, -D0 / 2 - 0.15 - tl / 2, tx + 0.45, -D0 / 2 - 0.15 + tl / 2); });
    // the vendor (their own alien) at the back, waving
    /* 📺 the big screen on the back wall, behind the hovering vendor: their live show / video, or their live auction */
    var scrW = style === 'canopy' ? 2.2 : 2.6, scrH = scrW * 9 / 16, scrY = (style === 'canopy' ? 1.25 : 1.6) + scrH / 2, scrZ = -D0 + 0.12;
    var scrFrame = new T.Mesh(new T.BoxGeometry(scrW + 0.16, scrH + 0.16, 0.08), new T.MeshStandardMaterial({ color: 0x15151c, roughness: 0.4, metalness: 0.5 })); scrFrame.position.set(0, scrY, scrZ - 0.05); g.add(scrFrame);
    var scrCv = cvs(1024, 576), scrMat = new T.MeshBasicMaterial({ map: texOf(T, scrCv), toneMapped: false }), scr = new T.Mesh(new T.PlaneGeometry(scrW, scrH), scrMat); scr.position.set(0, scrY, scrZ); g.add(scr);
    var scrAnchor = new T.Object3D(); scrAnchor.position.set(0, scrY, scrZ + 0.005); scrAnchor.scale.setScalar(scrW / 960); g.add(scrAnchor);
    var keeper = alien(T, shop.alien || randAlien(hash(shop.id)), 0.85, { hover: 0.62, hull: shop.ufoHull }); keeper.position.set(0, 0, -D0 + 1.05); g.add(keeper); addBox(f, -0.7, -D0 + 0.3, 0.7, -D0 + 1.8);
    // 🔨 the auction block: a carved podium the vendor's saucer docks on while one of their pieces is under the hammer
    var blk = new T.Group(); blk.position.set(0, 0, -D0 + 1.05); blk.visible = false; g.add(blk);
    var bw0 = new T.MeshStandardMaterial({ color: 0x6a3f1e, roughness: 0.45 }); if (FX) FX.proc(bw0, 'wood', { scale: 2 });
    var base = new T.Mesh(new T.CylinderGeometry(0.62, 0.7, 0.5, 8), bw0); base.position.y = 0.25; blk.add(base);
    var trim = new T.Mesh(new T.TorusGeometry(0.63, 0.025, 8, 8), FX ? FX.metal(0xffd86b, 0.2) : new T.MeshStandardMaterial({ color: 0xffd86b, metalness: 0.9, roughness: 0.25 })); trim.rotation.x = Math.PI / 2; trim.rotation.z = Math.PI / 8; trim.position.y = 0.5; blk.add(trim);
    var aucSign = labelSprite(T, '🔨 LIVE AUCTION', { w: 2.2, fg: '#ffd86b', bg: 'rgba(110,20,20,.9)', border: '#ffd86b' }); aucSign.position.set(0, 2.45, 0.1); blk.add(aucSign); if (!shop.screen || shop.screen.auctions !== false) aucSign.visible = false;
    var nm = labelSprite(T, (lot.front || admin ? '★ ' : '') + shop.shopName, { fg: lot.front || admin ? '#ffd86b' : '#fff', w: 3.4 }); nm.position.set(0, H + rise + 0.75, 0.2); g.add(nm);
    if (lot.front || admin) { var flagM = windify(T, new T.MeshBasicMaterial({ color: 0xffd86b, side: T.DoubleSide }), 'panel', 0.08); [-1, 1].forEach(function (s) { var fp = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1.2, 6), poleM); fp.position.set(s * (W / 2), H + 0.6, 0.1); g.add(fp);
      var fl = panel(T, 0.6, 0.38, flagM, 6, 3); fl.position.set(s * (W / 2) + 0.3, H + 1.02, 0.1); g.add(fl); }); }
    if (FX) FX.shade(g, true, true);
    // slots: half the items down each table, front to back
    var cap = Math.min(shop.items.length, shop.capacity || 6), perSide = Math.ceil(cap / 2), slots = [];
    for (var k = 0; k < cap; k++) { var s2 = k % 2 ? 1 : -1, idx = Math.floor(k / 2), zz = -0.85 - (idx + 0.5) * (tl / Math.max(1, perSide)); slots.push({ L: shop.items[k], x: s2 * (W / 2 - 0.55), z: zz, s: s2 }); }
    L0.screen = { mesh: scr, mat: scrMat, cv: scrCv, anchor: scrAnchor, w: scrW, h: scrH, y: scrY, z: scrZ, key: '' }; drawScreen(T, L0);
    L0.slots = slots; L0.keeper = keeper; L0.block = blk; L0.aucSign = aucSign; L0.auc = []; L0.depth = D0; S.tents.push(L0); S.lots.push(L0); return L0;
  }
  function fillTables(T, L0) {
    if (L0.loaded || !L0.slots) return; L0.loaded = true;
    L0.slots.forEach(function (sl) { sl.it = makeItem(T, L0, sl); });
  }
  /* 🔄 rotation: every ~45 s the unpinned spots swap to the next pieces of the vendor's inventory, so the whole stock cycles across the tables */
  var PIC_MS = 6000, PIC_ROUNDS = 2;
  function picsOf(L) { var a = (L.pics || []).slice(); var f = L.photos && (L.photos.front || L.photos.back); if (f && a.indexOf(f) < 0) a.unshift(f); return a.slice(0, 8); }
  function dwellOf(L) { return Math.max(30000, Math.min(120000, PIC_ROUNDS * Math.max(1, picsOf(L).length) * PIC_MS)); }
  /* ═════════ 📺 tent big screens ═════════ */
  function ytId(u) { var m = /(?:youtube\.com\/(?:embed\/|watch\?v=|live\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/.exec(String(u || '')); return m ? m[1] : null; }
  function liveAuction(L0) { var shop = L0.lot.shop || {}, best = null; (shop.items || []).concat(shop.pool || []).forEach(function (L) { if (L.auction && aucOpen(syncOff(L.auction)) && (!best || Date.parse(L.auction.endsAt) < Date.parse(best.auction.endsAt))) best = L; }); return best; }
  function embedOf(sc) { if (!sc) return null; if (sc.twitch) return 'https://player.twitch.tv/?channel=' + encodeURIComponent(sc.twitch) + '&parent=' + encodeURIComponent(location.hostname) + '&muted=true&autoplay=true';
    if (sc.embed) return sc.embed + (/youtube\.com\/embed\//.test(sc.embed) ? (sc.embed.indexOf('?') >= 0 ? '&' : '?') + 'playsinline=1&rel=0' : ''); return null; }
  /** what the WebGL screen shows (also what you see from far away, or when the video can't play in a page) */
  function drawScreen(T, L0) {
    var Sc = L0.screen; if (!Sc) return; var shop = L0.lot.shop || {}, sc = shop.screen || {}, A = sc.auctions !== false ? liveAuction(L0) : null;
    var key = A ? 'a|' + A.id + '|' + aucText(A) + '|' + (A.auction.bids || 0) : (sc.kind || '') + '|' + (sc.embed || sc.twitch || sc.link || '') + '|' + (sc.title || '') + '|' + (sc.locked ? 1 : 0); if (key === Sc.key) return; Sc.key = key;
    var c = Sc.cv, x = c.getContext('2d'), W0 = c.width, H0 = c.height, P = PLAT[(sc.platform || '').toLowerCase()] || PLAT.link;
    x.fillStyle = '#07070c'; x.fillRect(0, 0, W0, H0); var gr = x.createLinearGradient(0, 0, W0, H0); gr.addColorStop(0, 'rgba(255,216,107,.10)'); gr.addColorStop(1, 'rgba(255,61,242,.08)'); x.fillStyle = gr; x.fillRect(0, 0, W0, H0);
    var put = function () { var old = Sc.mat.map; Sc.mat.map = texOf(T, c); Sc.mat.needsUpdate = true; if (old) old.dispose(); };
    var txt = function (t, y, size, col, wt) { x.fillStyle = col || '#fff'; x.font = (wt || 800) + ' ' + size + 'px system-ui,sans-serif'; x.textAlign = 'center'; var s0 = String(t); while (x.measureText(s0).width > W0 - 80 && s0.length > 4) s0 = s0.slice(0, -2); if (s0 !== String(t)) s0 = s0.slice(0, -1) + '…'; x.fillText(s0, W0 / 2, y); };
    if (A) {   // 🔨 live auction board
      x.fillStyle = 'rgba(110,20,20,.9)'; x.fillRect(0, 0, W0, 92); txt('🔨 LIVE AUCTION', 64, 52, '#ffd86b', 900);
      var ph = A.photos && A.photos.front; txt(A.title || 'Auction', 160, 46, '#fff', 800);
      txt(A.auction.topUsd ? 'Top bid ' + usd(A.auction.topUsd) + (A.auction.topName ? ' · ' + A.auction.topName : '') : 'Starts at ' + usd(A.auction.startUsd), 250, 50, '#7cff9b', 900);
      txt('⏱️ ' + aucLeft(A.auction) + ' · ' + (A.auction.bids || 0) + ' bid' + ((A.auction.bids || 0) === 1 ? '' : 's'), 330, 56, '#ffd86b', 900);
      txt('Walk up to the piece (or tap it) and fire your laser to bid!', 520, 30, '#ccc', 600); put();
      if (ph) loadImg(ph).then(function (im) { if (!im || !S || Sc.key !== key) return; var s0 = Math.min(150 / im.width, 150 / im.height); x.drawImage(im, 40, 380 - im.height * s0 / 2 + 40, im.width * s0, im.height * s0); put(); });
      return; }
    if (sc.kind === 'cam') { txt('🎥 LIVE IN THE TENT', 140, 64, '#ff5050', 900); txt(sc.title || shop.shopName || '', 240, 44, '#fff'); txt('Walk inside the tent to watch', 430, 34, '#ccc', 600); put(); return; }
    if (sc.kind && (sc.embed || sc.twitch)) {   // a real video: the in-page player covers this when you're inside; this is the poster
      txt(P.icon + ' ' + (sc.kind === 'live' ? 'LIVE NOW' : P.name), 120, 64, sc.kind === 'live' ? '#ff5050' : '#ffd86b', 900); txt(sc.title || shop.shopName || '', 230, 46, '#fff', 800); txt('▶ Walk inside the tent to watch', 470, 34, '#ccc', 600); put();
      var yt = ytId(sc.embed); if (yt) loadImg('https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg').then(function (im) { if (!im || !S || Sc.key !== key) return; x.globalAlpha = 0.55; x.drawImage(im, 0, 0, W0, H0); x.globalAlpha = 1; txt(P.icon + ' ' + (sc.kind === 'live' ? 'LIVE NOW' : P.name), 120, 64, sc.kind === 'live' ? '#ff5050' : '#ffd86b', 900); txt(sc.title || shop.shopName || '', 230, 46, '#fff', 800); txt('▶ Walk inside the tent to watch', 470, 34, '#fff', 700); put(); });
      return; }
    if (sc.kind && sc.locked) { txt('🔴 LIVE NOW', 150, 70, '#ff5050', 900); txt(sc.title || '', 250, 44, '#fff'); txt('🔒 Members-only show — tap the screen to open the shop', 420, 34, '#ffd86b', 700); put(); return; }
    if (sc.kind && sc.link) { txt(P.icon + ' ' + (sc.kind === 'live' ? 'LIVE NOW on ' : 'Watch on ') + P.name, 160, 62, sc.kind === 'live' ? '#ff5050' : '#ffd86b', 900); txt(sc.title || shop.shopName || '', 260, 44, '#fff'); txt('👆 Tap the screen to watch', 420, 40, '#7cff9b', 800); put(); return; }
    txt(shop.shopName || 'Vendor', 230, 58, '#ffd86b', 900); txt('📺 No show on right now', 320, 38, '#aaa', 700); txt('Browse the tables — tap any piece to see it', 420, 30, '#888', 600); put();
  }
  var PLAT = { youtube: { icon: '▶️', name: 'YouTube' }, facebook: { icon: '📘', name: 'Facebook' }, instagram: { icon: '📸', name: 'Instagram' }, twitch: { icon: '🟣', name: 'Twitch' }, kick: { icon: '🟢', name: 'Kick' }, link: { icon: '🔗', name: 'the web' } };
  /** the real video, laid exactly over the screen with CSS 3D, while you're inside that tent looking at it */
  function screenCss() {
    var L = S.el.querySelector('#fe-c3d'); if (!L) return; var T = S.T, cam = S.cam, best = null;
    if (!S.over) S.tents.forEach(function (L0) { var Sc = L0.screen, sc = L0.lot.shop && L0.lot.shop.screen; if (!Sc || !sc || !(embedOf(sc) || camFor(L0))) return;
      var wp = new T.Vector3(); Sc.anchor.getWorldPosition(wp); var dx = wp.x - cam.position.x, dz = wp.z - cam.position.z, dist = Math.hypot(dx, dz); if (dist > L0.depth + 3) return;
      var lc = L0.g.worldToLocal(cam.position.clone()); if (Math.abs(lc.x) > TENT_W / 2 + 0.3 || lc.z > 1.5 || lc.z < -L0.depth) return;
      var fwd = new T.Vector3(); cam.getWorldDirection(fwd); if ((fwd.x * dx + fwd.z * dz) / (dist || 1) < 0.55) return; if (!best || dist < best.dist) best = { L0: L0, dist: dist }; });
    var fr = S.el.querySelector('#fe-vfr'); if (!best) { if (L.style.display !== 'none') { L.style.display = 'none'; } keeperFront(null); S.vidFor = null; return; }
    var L0 = best.L0, sc = L0.lot.shop.screen, cs = camFor(L0), vc = S.el.querySelector('#fe-vcam');
    if (cs) { if (vc.srcObject !== cs) { vc.srcObject = cs; vc.muted = !!(S.camLive && S.camLive.lot === L0) || !S.soundOk; vc.play().catch(function () { vc.muted = true; vc.play().catch(function () {}); }); } vc.style.display = 'block'; fr.style.display = 'none'; if (fr.getAttribute('data-src')) { fr.removeAttribute('data-src'); fr.src = 'about:blank'; } }
    else { vc.style.display = 'none'; fr.style.display = 'block'; var src = embedOf(sc); if (fr.getAttribute('data-src') !== src) { fr.setAttribute('data-src', src); fr.src = src; } }
    L.style.display = 'block'; S.vidFor = L0; S.el.querySelector('#fe-vid').style.pointerEvents = best.dist < 7 ? 'auto' : 'none';
    var W2 = L.clientWidth / 2, H2 = L.clientHeight / 2, fov = cam.projectionMatrix.elements[5] * H2, e = cam.matrixWorldInverse.elements, o = L0.screen.anchor.matrixWorld.elements, ep = function (v) { return Math.abs(v) < 1e-10 ? 0 : v; };
    L.style.perspective = fov + 'px';
    L.querySelector('.cm').style.transform = 'translateZ(' + fov + 'px) matrix3d(' + [e[0], -e[1], e[2], e[3], e[4], -e[5], e[6], e[7], e[8], -e[9], e[10], e[11], e[12], -e[13], e[14], e[15]].map(ep).join(',') + ') translate(' + W2 + 'px,' + H2 + 'px)';
    S.el.querySelector('#fe-vid').style.transform = 'translate(-50%,-50%) matrix3d(' + [o[0], o[1], o[2], o[3], -o[4], -o[5], -o[6], -o[7], o[8], o[9], o[10], o[11], o[12], o[13], o[14], o[15]].map(ep).join(',') + ')';
    keeperFront(L0);
  }
  /** the vendor's alien keeps hovering in front of the video: while a video plays it is drawn on a see-through layer above it */
  function keeperFront(L0) {
    var T = S.T, K = S.kfx, cvk = S.el.querySelector('#fe-kfx');
    if (K && K.L0 && K.L0 !== L0) { K.L0.g.add(K.L0.keeper); K.L0 = null; }   // put the previous one back in its tent
    if (!L0 || !L0.keeper) { if (cvk) cvk.style.display = 'none'; return; }
    if (!K) { K = S.kfx = { R: new T.WebGLRenderer({ canvas: cvk, alpha: true, antialias: true }), sc: new T.Scene(), hold: new T.Object3D() }; K.R.setPixelRatio(Math.min(1.5, w.devicePixelRatio || 1)); K.R.setClearColor(0x000000, 0); if (T.sRGBEncoding) K.R.outputEncoding = T.sRGBEncoding; if (T.ACESFilmicToneMapping) K.R.toneMapping = T.ACESFilmicToneMapping;
      K.sc.add(new T.HemisphereLight(0xffe6cc, 0x552222, 0.75)); var dl = new T.DirectionalLight(0xffe0c0, 0.85); dl.position.set(-2, 6, 4); K.sc.add(dl); K.hold.matrixAutoUpdate = false; K.sc.add(K.hold); }
    if (K.L0 !== L0) { K.L0 = L0; K.hold.add(L0.keeper); }
    K.hold.matrix.copy(L0.g.matrixWorld); K.hold.updateMatrixWorld(true);
    var cw = cvk.clientWidth, ch = cvk.clientHeight; if (K.w !== cw || K.h !== ch) { K.w = cw; K.h = ch; K.R.setSize(cw, ch, false); }
    cvk.style.display = 'block'; K.R.render(K.sc, S.cam);
  }
  /** once a second: redraw boards, and the auction bar under a playing video */
  function screenTick(T) {
    S.tents.forEach(function (L0) { if (L0.screen && Math.hypot(L0.f.x - S.me.x, L0.f.z - S.me.z) < 80) drawScreen(T, L0); });
    var bar = S.el.querySelector('#fe-vbar'); if (!bar) return; var L0 = S.vidFor, A = L0 && (L0.lot.shop.screen || {}).auctions !== false ? liveAuction(L0) : null;
    if (!A) { bar.style.display = 'none'; return; } bar.style.display = 'block'; bar.textContent = '🔨 ' + (A.title || 'Auction') + ' — ' + (A.auction.topUsd ? 'top ' + usd(A.auction.topUsd) : 'from ' + usd(A.auction.startUsd)) + ' · ⏱️ ' + aucLeft(A.auction) + ' · ' + (A.auction.bids || 0) + ' bids';
  }


  /* 🧭 the festival tour — first visit, and any time from ❔ */
  var TOUR = [
    ['🎪', 'Welcome to the Vendor Festival', 'Real minerals, gems and jewelry from real vendors — in 3D. Walk with WASD or the stick (drag to look). Tap 🗺️ for a bird\'s-eye view.'],
    ['⛺', 'Walk into a tent', 'Every tent has tables of real pieces (they rotate so you see the whole shop) and a big screen on the back wall with the vendor\'s live show or video. Tap any piece to see it, buy it or bid.'],
    ['🔨', 'Bid with your laser', 'Live auctions show on the big screen with a timer. When you bid, your saucer fires its laser at the piece — everyone sees bidding wars.'],
    ['💬', 'Talk to people', '💬 text chat pops up as bubbles over your alien. 🎙️ turns your microphone on so the people near you can hear you (and you hear them). 🔫 / F zaps other visitors for fun — 🛡️ blocks zaps.'],
    ['🤝', 'Trade your mineral cards', 'Tap another visitor → offer one of your Specimen Cards for ARAYA Energy. The game holds the payment in escrow until the buyer gets the real piece and enters the code from the back of its card. Good trades raise your trust score. 🤝 shows your trades.'],
    ['🏪', 'Have your own tent', 'Vendors get a tent here. Tap your own big screen to put on a video or live show, go live with your camera, or put a piece on the auction block with a timer. Apply in Market → Vendor shops.']];
  function tour(i) {
    if (!S) return; if (i >= TOUR.length) { showCard(null); try { localStorage.setItem('tmFestTour', '2'); } catch (_) {} return; } var t = TOUR[i];
    var c = showCard('<div style="font-size:12px;color:#bbb">Festival guide · ' + (i + 1) + ' of ' + TOUR.length + '</div><div style="font-size:40px;line-height:1.1;margin-top:4px">' + t[0] + '</div><b style="font-size:17px;color:#ffd86b">' + esc(t[1]) + '</b><div style="margin-top:6px">' + esc(t[2]) + '</div>'
      + '<div style="display:flex;gap:4px;margin-top:8px">' + TOUR.map(function (_, k) { return '<span style="flex:1;height:4px;border-radius:2px;background:' + (k <= i ? '#ffd86b' : 'rgba(255,255,255,.15)') + '"></span>'; }).join('') + '</div>'
      + '<button class="fb" data-n>' + (i === TOUR.length - 1 ? '🎉 Let\'s go!' : 'Next →') + '</button>' + (i === TOUR.length - 1 && me() ? '<button class="fb alt" data-v>🏪 Become a vendor</button>' : '') + '<button class="fb alt" data-s>Skip the guide</button>');
    c.querySelector('[data-n]').onclick = function () { tour(i + 1); }; c.querySelector('[data-s]').onclick = function () { tour(TOUR.length); };
    var bv = c.querySelector('[data-v]'); if (bv) bv.onclick = function () { tour(TOUR.length); close(); try { if (w.TMShop) w.TMShop.view('vme'); } catch (_) {} };
  }
  /* ═════════════ 🎬 live in the tent: owner controls, camera, voice, chat bubbles, card trades ═════════════ */
  var ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
  function post(path, body) { var p = me(); return api().post(path, Object.assign({ userId: p && p.userId }, body || {})); }
  function getq(path) { var p = me(); return api().get(path + (path.indexOf('?') >= 0 ? '&' : '?') + 'userId=' + encodeURIComponent((p && p.userId) || '')); }
  function sig(x) { if (!S || !S.chan) return; try { S.chan.send({ type: 'broadcast', event: 'rtc', payload: Object.assign({ from: S.myId }, x) }); } catch (_) {} }
  function tentAt(x, z) { var hit = null; S.tents.forEach(function (L0) { if (hit || !L0.screen) return; var lc = L0.g.worldToLocal(new S.T.Vector3(x, 1, z)); if (Math.abs(lc.x) < TENT_W / 2 + 0.2 && lc.z < 1.2 && lc.z > -L0.depth - 0.2) hit = L0; }); return hit; }
  function camFor(L0) { if (!L0 || !L0.lot.shop) return null; if (S.camLive && S.camLive.lot === L0) return S.camLive.stream; var v = (S.camIn || {})[L0.lot.shop.id]; return v && v.stream ? v.stream : null; }

  /* 🎛️ the owner's control panel (tap your own screen) */
  function ownerPanel(L0) {
    var shop = L0.lot.shop, sc = shop.screen || {}, pieces = (shop.items || []).concat(shop.pool || []).filter(function (L) { return L.kind === 'real'; });
    var live = pieces.filter(function (L) { return L.auction && aucOpen(syncOff(L.auction)); });
    var c = showCard('<b style="font-size:16px;color:#ffd86b">🎛️ Your big screen</b><div style="color:#bbb;font-size:12px">You are live inside your tent with your visitors. Everything here updates for everyone at once.</div>'
      + '<div style="margin-top:8px;font-weight:800">📺 Feed</div><input id="op-url" placeholder="YouTube / Facebook / Twitch / Kick / Instagram link" value="' + esc(sc.link || '') + '" style="width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#151020;color:#fff;margin-top:4px"><input id="op-title" maxlength="80" placeholder="Caption" value="' + esc(sc.title || '') + '" style="width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#151020;color:#fff;margin-top:4px">'
      + '<div style="display:flex;gap:6px"><button class="fb" data-op="video">💾 Play this</button><button class="fb alt" data-op="golive">🔴 Go live with it</button></div>' + (sc.kind === 'live' ? '<button class="fb alt" data-op="endlive">⏹ End the live show</button>' : '')
      + '<div style="margin-top:10px;font-weight:800">🎥 Your camera</div><div style="color:#bbb;font-size:12px">Stream straight from this device\'s camera and microphone to everyone inside your tent (no other app needed).</div>' + (S.camLive ? '<button class="fb alt" data-op="camoff">⏹ Stop my camera</button>' : '<button class="fb" data-op="camon">🎥 Go live with my camera</button>')
      + '<div style="margin-top:10px;font-weight:800">🔨 Auction block</div>' + (live.length ? live.map(function (L) { return '<div style="margin-top:4px;padding:6px;border-radius:8px;background:rgba(110,20,20,.5)">🔨 ' + esc(L.title) + ' — ' + aucText(L) + '<button class="fb alt" data-stop="' + esc(L.id) + '" style="min-height:34px">Stop (only if no bids)</button></div>'; }).join('') : '')
      + '<select id="op-piece" style="width:100%;padding:8px;border-radius:8px;background:#151020;color:#fff;border:1px solid rgba(255,255,255,.25);margin-top:4px">' + pieces.slice(0, 400).map(function (L) { return '<option value="' + esc(L.id) + '" data-p="' + (L.priceUsd || 1) + '">' + esc(String(L.title || '').slice(0, 50)) + (L.priceUsd ? ' · ' + usd(L.priceUsd) : '') + '</option>'; }).join('') + '</select>'
      + '<div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap"><select id="op-mode" style="flex:1;padding:8px;border-radius:8px;background:#151020;color:#fff;border:1px solid rgba(255,255,255,.25)"><option value="quick">⚡ 60 seconds</option><option value="m5">5 minutes</option><option value="m15">15 minutes</option><option value="m60">1 hour</option></select><input id="op-start" type="number" min="1" step="0.01" placeholder="Start $" style="width:80px;padding:8px;border-radius:8px;background:#151020;color:#fff;border:1px solid rgba(255,255,255,.25)"><input id="op-res" type="number" min="0" step="0.01" placeholder="Reserve $" style="width:84px;padding:8px;border-radius:8px;background:#151020;color:#fff;border:1px solid rgba(255,255,255,.25)"></div>'
      + '<button class="fb" data-op="auction">🔨 Put it on the block — start the timer</button>'
      + '<label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="op-show"' + (sc.auctions !== false ? ' checked' : '') + ' style="width:auto"> Show live auctions on the big screen</label><button class="fb alt" data-x>Close</button>');
    var $ = function (q) { return c.querySelector(q); }, after = function (msg) { if (msg) toast(msg, 'success'); ownerPanel(L0); }, err = function (e) { toast(e.message || String(e), 'error'); };
    var pc0 = $('#op-piece'), st0 = $('#op-start'); var fillStart = function () { var o = pc0.options[pc0.selectedIndex]; if (o && !st0.value) st0.placeholder = 'Start $ (e.g. ' + Math.max(1, Math.round(+o.getAttribute('data-p') * 0.5)) + ')'; }; if (pc0) { pc0.onchange = fillStart; fillStart(); }
    c.querySelector('[data-x]').onclick = function () { showCard(null); };
    c.querySelectorAll('[data-op]').forEach(function (b) { b.onclick = function () { var op = b.getAttribute('data-op'), url = $('#op-url').value.trim(), title = $('#op-title').value.trim(); b.disabled = true;
      var done = function (x, patch, msg) { Object.assign(shop.screen = shop.screen || {}, patch || {}); L0.screen.key = ''; drawScreen(S.T, L0); after(msg || (x && x.message)); };
      if (op === 'video') post('/vendors/settings', { tentScreen: { url: url, title: title } }).then(function () { return api().get('/vendors/festival'); }).then(function (r) { var lot = (r.lots || []).filter(function (l) { return l.shop && l.shop.id === shop.id; })[0]; done(null, lot ? lot.shop.screen : {}, '📺 Playing on your big screen'); }).catch(function (e) { b.disabled = false; err(e); });
      else if (op === 'golive') post('/vendors/stream', { url: url, title: title || 'Live now', announce: true }).then(function (x) { return api().get('/vendors/festival').then(function (r) { var lot = (r.lots || []).filter(function (l) { return l.shop && l.shop.id === shop.id; })[0]; done(x, lot ? lot.shop.screen : {}); }); }).catch(function (e) { b.disabled = false; err(e); });
      else if (op === 'endlive') post('/vendors/stream', { off: true }).then(function (x) { return api().get('/vendors/festival').then(function (r) { var lot = (r.lots || []).filter(function (l) { return l.shop && l.shop.id === shop.id; })[0]; done(x, lot ? lot.shop.screen : {}); }); }).catch(function (e) { b.disabled = false; err(e); });
      else if (op === 'camon') camStart(L0, title).then(function () { done(null, { kind: 'cam', title: title || 'Live in the tent' }); }).catch(function (e) { b.disabled = false; err(e); });
      else if (op === 'camoff') { camStop(true); done(null, { kind: null }, 'Camera off'); }
      else if (op === 'auction') { var id = pc0.value, mode = $('#op-mode').value, sv = +st0.value || Math.max(1, Math.round(+(pc0.options[pc0.selectedIndex] || { getAttribute: function () { return 1; } }).getAttribute('data-p') * 0.5)), rv = +$('#op-res').value || undefined;
        post('/vendors/auction', { id: id, mode: mode === 'quick' ? 'quick' : 'custom', seconds: mode === 'quick' ? 60 : undefined, minutes: mode === 'm5' ? 5 : mode === 'm15' ? 15 : mode === 'm60' ? 60 : undefined, startUsd: sv, reserveUsd: rv, live: true }).then(function (x) {
          var L = pieces.filter(function (y) { return y.id === id; })[0]; if (L) L.auction = syncOff(x.auction || { mode: mode === 'quick' ? 'quick' : 'custom', startUsd: sv, endsAt: x.endsAt, bids: 0, topUsd: null, live: true });
          if (L && pieces.indexOf(L) >= 0 && !L0.slots.some(function (sl) { return sl.L === L; })) { var free = L0.slots.filter(function (sl) { return !sl.L.auction; })[0]; if (free) { L0.queue = (L0.queue || (shop.pool || []).slice()).filter(function (y) { return y !== L; }); L0.queue.unshift(L); swapSlot(S.T, L0, free); } }   // the piece goes on a table so bidders can laser it
          L0.screen.key = ''; drawScreen(S.T, L0); after(x.message); }).catch(function (e) { b.disabled = false; err(e); }); }
    }; });
    c.querySelectorAll('[data-stop]').forEach(function (b) { b.onclick = function () { post('/vendors/auction', { id: b.getAttribute('data-stop'), cancel: true }).then(function (x) { var L = pieces.filter(function (y) { return y.id === b.getAttribute('data-stop'); })[0]; if (L) L.auction = null; L0.screen.key = ''; drawScreen(S.T, L0); after(x.message || 'Auction stopped'); }).catch(err); }; });
    var shw = $('#op-show'); shw.onchange = function () { post('/vendors/settings', { tentScreen: { auctions: shw.checked } }).then(function () { (shop.screen = shop.screen || {}).auctions = shw.checked; L0.screen.key = ''; drawScreen(S.T, L0); toast('Saved', 'success'); }).catch(err); };
  }

  /* 🎥 camera: the owner streams peer-to-peer to visitors inside the tent; viewers check with the server that it really is the owner */
  function camStart(L0, title) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('This browser can\'t use a camera here.'));
    return navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true }).then(function (stream) {
      return post('/vendors/cam', { title: title || '' }).then(function (x) { S.camLive = { lot: L0, stream: stream, tok: x.token, peers: {} }; toast(x.message, 'success'); sig({ t: 'cam-on', lot: L0.lot.id }); return x; })
        .catch(function (e) { stream.getTracks().forEach(function (t) { t.stop(); }); throw e; }); });
  }
  function camStop(tell) { var C = S.camLive; if (!C) return; Object.keys(C.peers).forEach(function (k) { try { C.peers[k].close(); } catch (_) {} sig({ t: 'bye', to: k, k: 'cam' }); }); C.stream.getTracks().forEach(function (t) { t.stop(); }); S.camLive = null; if (tell) post('/vendors/cam', { off: true }).catch(function () {}); }
  function newPc(key, peer, k) { var pc = new RTCPeerConnection(ICE); pc.onicecandidate = function (e) { if (e.candidate) sig({ t: 'ice', to: peer, k: k, c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate, key: key }); };
    pc.onconnectionstatechange = function () { if (/failed|closed|disconnected/.test(pc.connectionState)) dropPc(key); }; (S.pcs = S.pcs || {})[key] = { pc: pc, peer: peer, k: k }; return pc; }
  function dropPc(key) { var P0 = S.pcs && S.pcs[key]; if (!P0) return; try { P0.pc.close(); } catch (_) {} delete S.pcs[key]; if (P0.k === 'cam' && S.camIn && S.camIn[P0.peer] && S.camIn[P0.peer].key === key) delete S.camIn[P0.peer]; if (P0.audio) { P0.audio.srcObject = null; P0.audio.remove(); } if (S.camLive) delete S.camLive.peers[P0.peer]; }
  function rtcIn(q) {
    if (q.to && q.to !== S.myId) return; var key = q.key || (q.k + ':' + q.from);
    if (q.t === 'cam-on') { (S.camSeen = S.camSeen || {})[q.from] = Date.now(); return; }
    if (q.t === 'want' && q.k === 'cam' && S.camLive && Object.keys(S.camLive.peers).length < 12 && !S.camLive.peers[q.from]) {   // a visitor in my tent wants my camera
      var k2 = 'cam:' + S.myId + '>' + q.from, pc = newPc(k2, q.from, 'cam'); S.camLive.peers[q.from] = pc; S.camLive.stream.getTracks().forEach(function (t) { pc.addTrack(t, S.camLive.stream); });
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () { sig({ t: 'offer', to: q.from, k: 'cam', key: k2, sdp: pc.localDescription.sdp, tok: S.camLive.tok }); }).catch(function () { dropPc(k2); }); return; }
    if (q.t === 'offer' && q.k === 'cam') {   // only accept a camera that the server confirms belongs to the owner of the tent I'm in
      var L0 = tentAt(S.me.x, S.me.z); if (!L0 || L0.lot.shop.id !== q.from) return; var ck = q.from + '|' + q.tok, C2 = S.camOk = S.camOk || {};
      (C2[ck] != null ? Promise.resolve(C2[ck]) : api().get('/vendors/cam/check?id=' + encodeURIComponent(q.from) + '&t=' + encodeURIComponent(q.tok || '')).then(function (r) { return (C2[ck] = !!(r && r.valid)); })).then(function (ok) { if (!ok || !S) return;
        var pc = newPc(q.key, q.from, 'cam'); pc.ontrack = function (e) { (S.camIn = S.camIn || {})[q.from] = { stream: e.streams[0], key: q.key }; };
        pc.setRemoteDescription({ type: 'offer', sdp: q.sdp }).then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); }).then(function () { sig({ t: 'answer', to: q.from, k: 'cam', key: q.key, sdp: pc.localDescription.sdp }); }).catch(function () { dropPc(q.key); }); }); return; }
    if (q.t === 'offer' && q.k === 'mic') {   // someone near me is talking — listen (unless I muted voices)
      if (S.voiceOff) return; var o = S.others[q.from]; if (!o || Math.hypot(o.g.position.x - S.me.x, o.g.position.z - S.me.z) > 18) return;
      var pm = newPc(q.key, q.from, 'mic'); pm.ontrack = function (e) { var a = d.createElement('audio'); a.autoplay = true; a.srcObject = e.streams[0]; a.style.display = 'none'; S.el.appendChild(a); S.pcs[q.key].audio = a; a.play().catch(function () {}); };
      pm.setRemoteDescription({ type: 'offer', sdp: q.sdp }).then(function () { return pm.createAnswer(); }).then(function (a2) { return pm.setLocalDescription(a2); }).then(function () { sig({ t: 'answer', to: q.from, k: 'mic', key: q.key, sdp: pm.localDescription.sdp }); }).catch(function () { dropPc(q.key); }); return; }
    var P0 = S.pcs && S.pcs[q.key]; if (!P0) return;
    if (q.t === 'answer') P0.pc.setRemoteDescription({ type: 'answer', sdp: q.sdp }).catch(function () {});
    else if (q.t === 'ice' && q.c) P0.pc.addIceCandidate(q.c).catch(function () {});
    else if (q.t === 'bye') dropPc(q.key);
  }
  /* 🎙️ voice: proximity talk — your microphone goes to the visitors near you (in your tent / within a few steps) */
  function micToggle() {
    var b = S.el.querySelector('#fe-mic');
    if (S.mic) { S.mic.getTracks().forEach(function (t) { t.stop(); }); S.mic = null; Object.keys(S.pcs || {}).forEach(function (k) { if (/^mic:/.test(k) && S.pcs[k].peer && k.indexOf('mic:' + S.myId + '>') === 0) { sig({ t: 'bye', to: S.pcs[k].peer, k: 'mic', key: k }); dropPc(k); } }); b.style.background = ''; toast('🎙️ Microphone off', 'info'); return; }
    if (!S.chan || !me()) { toast('Sign in to talk', 'info'); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('This browser can\'t use a microphone here.', 'error'); return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (m) { S.mic = m; S.soundOk = true; b.style.background = 'rgba(60,200,120,.6)'; toast('🎙️ You\'re on the air — people near you can hear you', 'success'); liveTick(); })
      .catch(function () { toast('Microphone permission was blocked.', 'error'); });
  }
  function liveTick() {
    if (!S || !S.T) return; var now = Date.now(), here = tentAt(S.me.x, S.me.z);
    // camera: owner keeps announcing; visitors in a tent with a live camera ask for it
    if (S.camLive && now - (S._camAnn || 0) > 4000) { S._camAnn = now; sig({ t: 'cam-on', lot: S.camLive.lot.lot.id }); }
    if (here && here.lot.shop && (here.lot.shop.screen || {}).kind === 'cam' && here.lot.shop.id !== S.myId && !(S.camIn || {})[here.lot.shop.id] && now - (S._camWant || 0) > 6000) { S._camWant = now; sig({ t: 'want', to: here.lot.shop.id, k: 'cam' }); }
    Object.keys(S.camIn || {}).forEach(function (oid) { if (!here || here.lot.shop.id !== oid) { var k = S.camIn[oid].key; sig({ t: 'bye', to: oid, k: 'cam', key: k }); dropPc(k); } });
    // voice: offer my microphone to visitors near me; hang up on those who walked away; volume by distance
    Object.keys(S.others).forEach(function (id) { var o = S.others[id], dist = Math.hypot(o.g.position.x - S.me.x, o.g.position.z - S.me.z), key = 'mic:' + S.myId + '>' + id;
      if (S.mic && dist < 14 && !(S.pcs || {})[key]) { var pc = newPc(key, id, 'mic'); S.mic.getTracks().forEach(function (t) { pc.addTrack(t, S.mic); }); pc.createOffer().then(function (of) { return pc.setLocalDescription(of); }).then(function () { sig({ t: 'offer', to: id, k: 'mic', key: key, sdp: pc.localDescription.sdp }); }).catch(function () { dropPc(key); }); }
      if ((S.pcs || {})[key] && (!S.mic || dist > 20)) { sig({ t: 'bye', to: id, k: 'mic', key: key }); dropPc(key); }
      var inK = 'mic:' + id + '>' + S.myId, IN = (S.pcs || {})[inK]; if (IN && IN.audio) IN.audio.volume = Math.max(0, Math.min(1, 1.15 - dist / 16)); if (IN && dist > 22) dropPc(inK);
      var talking = IN && IN.audio; if (o.tag && o._talk !== !!talking) { o._talk = !!talking; }
    });
    // chat bubbles fade out
    Object.keys(S.others).forEach(function (id) { var o = S.others[id]; if (o.bub && now > o.bubUntil) { o.g.remove(o.bub); o.bub = null; } });
    if (now - (S._chatAt || 0) > 8000 && S.el.querySelector('#fe-chat').style.display !== 'none') chatPull();
  }
  function liveStop(s) { try { if (s.camLive) { s.camLive.stream.getTracks().forEach(function (t) { t.stop(); }); post('/vendors/cam', { off: true }).catch(function () {}); } } catch (_) {} try { if (s.mic) s.mic.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} Object.keys(s.pcs || {}).forEach(function (k) { try { s.pcs[k].pc.close(); } catch (_) {} }); try { if (s.chatCh) s.chatCh.unsubscribe(); } catch (_) {} }

  /* 💬 festival chat — messages go through the server (names, rate limits, no emails/phones) and pop up as bubbles over the speaker */
  function chatSend() { var inp = S.el.querySelector('#fe-chatin'), t = inp.value.trim(); if (!t) return; if (!me()) { toast('Sign in to chat', 'info'); return; }
    post('/city/chat', { room: 'fest', text: t }).then(function (r) { inp.value = ''; chatAdd([r.message]); sig({ t: 'said' }); }).catch(function (e) { toast(e.message || String(e), 'error'); }); }
  function chatPull() { if (!S) return; S._chatAt = Date.now(); api().get('/city/chat?room=fest' + (S._chatSince ? '&since=' + encodeURIComponent(S._chatSince) : '')).then(function (r) { if (S && r && r.messages) chatAdd(r.messages); }).catch(function () {}); }
  function chatAdd(list) { var log = S.el.querySelector('#fe-chatlog'); (S._chatIds = S._chatIds || {}); (list || []).forEach(function (m) { if (!m || S._chatIds[m.id]) return; S._chatIds[m.id] = 1; if (!S._chatSince || m.at > S._chatSince) S._chatSince = m.at;
      var row = d.createElement('div'); row.innerHTML = '<b style="color:#ffd86b">' + esc(m.name) + ':</b> ' + esc(m.text); log.appendChild(row); while (log.children.length > 60) log.removeChild(log.firstChild); log.scrollTop = log.scrollHeight;
      var o = S.others[m.uid]; if (o && Date.now() - Date.parse(m.at) < 20000) { if (o.bub) o.g.remove(o.bub); var bub = labelSprite(S.T, '💬 ' + String(m.text).slice(0, 60), { w: Math.min(3.4, 0.9 + String(m.text).slice(0, 60).length * 0.05), fg: '#fff', bg: 'rgba(20,20,30,.88)', border: '#ffd86b' }); bub.position.y = 3.25; o.g.add(bub); o.bub = bub; o.bubUntil = Date.now() + 7000; } }); }

  /* 👤 another visitor: trade a card with them, or zap them */
  function visitorCard(oid) { var o = S.others[oid]; if (!o) return; var nm = (o.name || 'Visitor');
    var c = showCard('<b style="font-size:16px;color:#7cff9b">👽 ' + esc(nm) + '</b><div style="color:#bbb;font-size:12px">Another visitor at the festival.</div><button class="fb" data-of>🤝 Offer them one of my mineral cards</button><button class="fb alt" data-zp>🔫 Zap them</button><button class="fb alt" data-x>Close</button>');
    c.querySelector('[data-x]').onclick = function () { showCard(null); }; c.querySelector('[data-zp]').onclick = function () { showCard(null); S.me.yaw = Math.atan2(o.g.position.x - S.me.x, -(o.g.position.z - S.me.z)); S.me.pitch = -0.05; S._shot = 0; shoot(); };
    c.querySelector('[data-of]').onclick = function () { offerCard(oid, nm); }; }
  function offerCard(oid, nm) { if (!me()) { toast('Sign in to trade', 'info'); return; }
    getq('/escrow/mine').then(function (r) { var cards = (r.cards || []).filter(function (x) { return !x.inTrade; });
      var c = showCard('<b style="font-size:16px;color:#ffd86b">🤝 Offer a card to ' + esc(nm) + '</b><div style="color:#bbb;font-size:12px">They pay in ARAYA Energy: you get half of the price + all of the shipping right away, the other half is held by the game until the piece arrives. You ship the real piece with its ID card; they enter the 9-digit code from the back of the card to receive it — that releases the held half to you automatically. Your trade record (trust) goes up with every completed trade.</div>'
        + (cards.length ? '<select id="of-card" style="width:100%;padding:8px;border-radius:8px;background:#151020;color:#fff;border:1px solid rgba(255,255,255,.25);margin-top:8px">' + cards.map(function (x) { return '<option value="' + esc(x.cardId) + '">' + esc(x.name) + ' (' + esc(x.cardId) + ')</option>'; }).join('') + '</select><input id="of-price" type="number" min="1" step="1" placeholder="Price in ⚡ ARAYA Energy" style="width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#151020;color:#fff;margin-top:6px"><input id="of-ship" type="number" min="0" step="0.5" placeholder="Shipping in ⚡ (0 if handed over in person)" style="width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#151020;color:#fff;margin-top:6px"><input id="of-note" maxlength="200" placeholder="Note (optional — no emails/phone numbers)" style="width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#151020;color:#fff;margin-top:6px"><button class="fb" data-go>🤝 Send the offer</button>' : '<div style="margin-top:8px">You have no Specimen Cards to trade yet — buy a real piece from a vendor or Merlin\'s shop first.</div>') + '<button class="fb alt" data-x>Close</button>');
      c.querySelector('[data-x]').onclick = function () { showCard(null); }; var go = c.querySelector('[data-go]'); if (go) go.onclick = function () { go.disabled = true; post('/escrow/offer', { toId: oid, cardId: c.querySelector('#of-card').value, priceTm: +c.querySelector('#of-price').value, shipTm: +((c.querySelector('#of-ship') || {}).value || 0), note: c.querySelector('#of-note').value }).then(function (x) { toast(x.message, 'success'); tradesCard(); }).catch(function (e) { go.disabled = false; toast(e.message || String(e), 'error'); }); };
    }).catch(function (e) { toast(e.message || String(e), 'error'); }); }
  var TSTAT = { offered: '📨 offered', funded: '💰 paid — half to the seller, half held — waiting to ship', shipped: '🚚 shipped', done: '✅ done', cancelled: 'cancelled', declined: 'declined', disputed: '⚖️ in dispute', refunded: '↩️ refunded', released: '💸 paid by the admin' };
  function tradesCard() { if (!me()) { toast('Sign in to trade', 'info'); return; }
    getq('/escrow/mine').then(function (r) { var L = r.trades || [], rep = r.rep || { done: 0, lost: 0 }, inp = 'width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#151020;color:#fff;margin-top:4px';
      var c = showCard('<b style="font-size:16px;color:#ffd86b">🤝 My card trades</b><div style="color:#bbb;font-size:12px">The seller is paid half (+ shipping) when the buyer pays; the other half is held by the game until the buyer enters the code from the back of the real card. Your record: ✅ ' + rep.done + ' completed' + (rep.lost ? ' · ⚠️ ' + rep.lost + ' lost dispute' + (rep.lost > 1 ? 's' : '') : '') + '. Tap another visitor to offer them a card.</div>'
        + (L.length ? L.map(function (T) { var me2 = T.role, other = me2 === 'seller' ? T.buyer : T.seller, a = '';
          if (T.status === 'offered' && me2 === 'buyer') a = '<button class="fb" data-a="accept" data-id="' + T.id + '">💰 Accept — pay ⚡' + (T.totalTm || T.priceTm) + (T.shipTm ? ' (incl. ⚡' + T.shipTm + ' shipping)' : '') + '</button><button class="fb alt" data-a="decline" data-id="' + T.id + '">Decline</button>';
          if (T.status === 'offered' && me2 === 'seller') a = '<button class="fb alt" data-a="cancel" data-id="' + T.id + '">Withdraw the offer</button>';
          if (T.status === 'funded' && me2 === 'seller') a = '<input id="tr-c-' + T.id + '" placeholder="Carrier (USPS, UPS…)" style="' + inp + '"><input id="tr-t-' + T.id + '" placeholder="Tracking number" style="' + inp + '"><button class="fb" data-a="ship" data-id="' + T.id + '">🚚 Shipped (with its ID card)</button><button class="fb alt" data-a="inperson" data-id="' + T.id + '">🤝 Handed over in person</button><button class="fb alt" data-a="cancel" data-id="' + T.id + '">Cancel & refund the buyer</button>';
          if (T.status === 'funded' && me2 === 'buyer') a = '<button class="fb alt" data-a="cancel" data-id="' + T.id + '">Cancel & get my ⚡ back</button>';
          if ((T.status === 'shipped' || T.status === 'funded') && me2 === 'buyer') a += '<input id="tr-k-' + T.id + '" inputmode="numeric" maxlength="11" placeholder="9-digit code from the back of the card" style="' + inp + '"><button class="fb" data-a="receive" data-id="' + T.id + '">✅ I have it — release the held ⚡' + T.held + '</button>';
          if (T.status === 'shipped' || (T.status === 'funded' && me2 === 'buyer')) a += '<input id="tr-w-' + T.id + '" maxlength="400" placeholder="Problem? (never arrived, not as described…)" style="' + inp + '"><button class="fb alt" data-a="dispute" data-id="' + T.id + '">⚖️ Ask the admin to decide</button>';
          return '<div style="margin-top:8px;padding:8px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12)"><div style="display:flex;gap:8px;align-items:center">' + (T.card.photo ? '<img src="' + esc(T.card.photo) + '" style="width:44px;height:44px;object-fit:cover;border-radius:8px">' : '<span style="font-size:26px">📦</span>') + '<div><b>' + esc(T.card.name) + '</b> · ⚡' + T.priceTm + '<div style="font-size:11.5px;color:#bbb">' + (me2 === 'seller' ? 'to ' : 'from ') + esc(other.name) + ' (✅ ' + other.rep.done + (other.rep.lost ? ' · ⚠️ ' + other.rep.lost : '') + ') · ' + (TSTAT[T.status] || T.status) + (T.ship && T.ship.tracking ? ' · ' + esc((T.ship.carrier || '') + ' ' + T.ship.tracking) : '') + '</div></div></div>' + (T.note ? '<div style="font-size:12px;color:#ccc;margin-top:4px">“' + esc(T.note) + '”</div>' : '') + a + '</div>'; }).join('') : '<div style="margin-top:8px;color:#bbb">No trades yet.</div>') + '<button class="fb alt" data-x>Close</button>');
      c.querySelector('[data-x]').onclick = function () { showCard(null); };
      c.querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { var a = b.getAttribute('data-a'), id = b.getAttribute('data-id'), body = { id: id }, path = '/escrow/' + a; b.disabled = true;
        if (a === 'ship') { body.carrier = (c.querySelector('#tr-c-' + id) || {}).value; body.tracking = (c.querySelector('#tr-t-' + id) || {}).value; }
        if (a === 'inperson') { path = '/escrow/ship'; body.inPerson = true; }
        if (a === 'receive') body.code = (c.querySelector('#tr-k-' + id) || {}).value;
        if (a === 'dispute') body.why = (c.querySelector('#tr-w-' + id) || {}).value;
        if (a === 'accept' && !confirm('Pay now? The seller gets half (+ shipping) to ship it; the game holds the other half until you enter the code from the real card.')) { b.disabled = false; return; }
        post(path, body).then(function (x) { toast(x.message || 'Done', 'success'); tradesCard(); }).catch(function (e) { b.disabled = false; toast(e.message || String(e), 'error'); }); }; });
    }).catch(function (e) { toast(e.message || String(e), 'error'); }); }
  /** every second: flip photos on the pieces near you, and swap out pieces whose time on the table is up */
  function tableTick(T) {
    var now = performance.now();
    S.tents.forEach(function (L0) { if (!L0.loaded || !L0.slots || Math.hypot(L0.f.x - S.me.x, L0.f.z - S.me.z) > 70) return;
      var shop = L0.lot.shop || {}, pinned = shop.pinned || [], pool = (shop.pool || []).length;
      L0.slots.forEach(function (sl) {
        var P = sl.pics || []; if (P.length > 1 && now - (sl.picAt || 0) >= PIC_MS && sl.pm) { sl.pi = ((sl.pi || 0) + 1) % P.length; sl.picAt = now; showPic(T, sl, P[sl.pi]); }
        if (pool && !sl.L.auction && pinned.indexOf(sl.L.id) < 0 && now >= (sl.until || 0)) swapSlot(T, L0, sl);
      }); });
  }
  function showPic(T, sl, url) { var pm = sl.pm, tok = sl.picTok = (sl.picTok || 0) + 1; loadImg(url).then(function (im) { if (!im || !S || sl.picTok !== tok || sl.pm !== pm) return; var c = cvs(256, 256), x = c.getContext('2d'), s0 = Math.max(256 / im.width, 256 / im.height); x.fillStyle = '#1a1424'; x.fillRect(0, 0, 256, 256); x.drawImage(im, (256 - im.width * s0) / 2, (256 - im.height * s0) / 2, im.width * s0, im.height * s0); var old = pm.map; pm.map = texOf(T, c); pm.needsUpdate = true; if (old) old.dispose(); }); }
  function swapSlot(T, L0, sl) {
    var shop = L0.lot.shop; L0.queue = L0.queue || shop.pool.slice(); if (!L0.queue.length) return false;
    var nx = L0.queue.shift(); L0.queue.push(sl.L);   // what leaves the table goes to the back of the line
    if (sl.it) { L0.g.remove(sl.it); L0.items = L0.items.filter(function (x) { return x !== sl.it; }); L0.auc = L0.auc.filter(function (a) { return a.L !== sl.L; }); sl.it.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map && o.material.map.dispose) o.material.map.dispose(); }); }
    sl.L = nx; sl.it = makeItem(T, L0, sl); sl.it.scale.setScalar(0.01); sl.pop = performance.now();
    shop.items = L0.slots.map(function (x) { return x.L; }); L0.swaps = (L0.swaps || 0) + 1; return true;
  }
  /** swap every free spot at once (test hook / manual refresh) */
  function rotateTent(T, L0) {
    var shop = L0.lot.shop; if (!L0.loaded || !shop || !(shop.pool || []).length) return 0; var pinned = shop.pinned || [], n = 0;
    L0.slots.forEach(function (sl) { if (pinned.indexOf(sl.L.id) < 0 && !sl.L.auction && swapSlot(T, L0, sl)) n++; }); L0.rotations = (L0.rotations || 0) + 1; return n;
  }
  function makeItem(T, L0, sl) {
    {
      var L = sl.L, it = new T.Group(); it.position.set(sl.x, 0.83, sl.z); it.rotation.y = sl.s < 0 ? Math.PI / 2 : -Math.PI / 2; L0.g.add(it);
      var ph = L.photos && (L.photos.front || L.photos.back);
      if (L.kind === 'real' || ph) {
        var frame = new T.Mesh(new T.BoxGeometry(0.6, 0.6, 0.03), new T.MeshStandardMaterial({ color: 0x3a2412, roughness: 0.6 })); frame.position.set(0, 0.36, -0.12); frame.rotation.x = -0.2; it.add(frame);
        var pm = new T.MeshBasicMaterial({ map: emojiTex(T, L.kind === 'real' ? '📦' : '💎', '#30263f') }), pic = new T.Mesh(new T.PlaneGeometry(0.54, 0.54), pm); pic.position.set(0, 0.36, -0.1); pic.rotation.x = -0.2; it.add(pic);
        sl.pm = pm; sl.pics = picsOf(L); sl.pi = 0; sl.picAt = performance.now() + Math.random() * 2500;
        if (ph) loadImg(ph).then(function (im) { if (!im || !S) return; var c = cvs(256, 256), x = c.getContext('2d'), s = Math.max(256 / im.width, 256 / im.height); x.drawImage(im, (256 - im.width * s) / 2, (256 - im.height * s) / 2, im.width * s, im.height * s); var old = pm.map; pm.map = texOf(T, c); pm.needsUpdate = true; old.dispose(); });
      } else {
        var col = gemColor((L.assetId || '') + ' ' + L.title), stand = new T.Mesh(new T.CylinderGeometry(0.11, 0.14, 0.07, 16), S.FX ? S.FX.metal(0x2a2a38, 0.3) : new T.MeshStandardMaterial({ color: 0x222233, metalness: 0.6, roughness: 0.3 })); stand.position.y = 0.035; it.add(stand);
        var gem = new T.Mesh(new T.OctahedronGeometry(0.13, 0), S.FX ? S.FX.gem(col) : new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.08 })); gem.scale.y = 1.35; gem.position.y = 0.28; it.add(gem); it.userData.spin = gem;
      }
      var tag = new T.Mesh(new T.PlaneGeometry(0.42, 0.16), new T.MeshBasicMaterial({ map: priceTex(T, L) })); tag.position.set(0, 0.09, 0.2); tag.rotation.x = -0.6; it.add(tag);
      /* the piece's own name over it (e.g. "Veracruz Amethyst"); a 🔗 marks a partner vendor's piece */
      var nm0 = String(L.title || L.species || '').replace(/[\u2600-\u27BF\uFE0F]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/g, '').replace(/\s+/g, ' ').trim() || L.species || 'Specimen';
      if (nm0.length > 26) nm0 = nm0.slice(0, 25).replace(/\s+\S*$/, '') + '…';
      var tl0 = labelSprite(T, (L.linkedFrom ? '🔗 ' : '') + nm0, { w: Math.min(1.5, 0.45 + nm0.length * 0.042), px: 34, fg: L.linkedFrom ? '#7cff9b' : '#ffd86b' }); tl0.position.set(0, 0.85, -0.1); it.add(tl0);
      if (!sl.until || sl.L !== sl._dwellFor) { sl.until = performance.now() + dwellOf(L) + Math.random() * 8000; sl._dwellFor = sl.L; }
      if (S.FX) S.FX.shade(it, true, false);
      if (L.auction) { var al = labelSprite(T, aucText(L), { w: 1.1, px: 34, fg: '#ffd86b', bg: 'rgba(110,20,20,.88)' }); al.position.set(0, 1.2, -0.1); it.add(al); L0.auc.push({ L: L, sp: al, last: '' }); }
      it.userData.L = L; L0.items.push(it); return it;
    }
  }

  function build(T, D) {
    S.T = T; S.data = D; S.myAlien = (D.me && D.me.alien) || randAlien(hash((me() || {}).userId || 'guest')); S.ufo = (D.me && D.me.ufo) || { engine: 0, laser: 0, hull: UFO_HULLS[0] };
    var lots = D.lots || [];
    var cv = S.el.querySelector('canvas'), mob = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    var R = new T.WebGLRenderer({ canvas: cv, antialias: !mob, preserveDrawingBuffer: !!S.opts.snap }); R.setPixelRatio(Math.min(mob ? 1 : 1.75, w.devicePixelRatio || 1)); S.R = R;
    var sc = new T.Scene(); S.sc = sc;
    S.FX = w.TMRealism ? w.TMRealism.apply(T, R, sc, { sky: [[0, '#26285a'], [0.28, '#5f4a8c'], [0.44, '#e89a68'], [0.495, '#ffd6a0'], [0.5, '#7a7a52'], [1, '#2c3320']], sunDir: [-0.5, 0.32, -0.8], sunIntensity: 2.4, exposure: 1.0 }) : null;
    var qb = S.el.querySelector('#fe-q'); if (qb) qb.textContent = w.TMRealism ? w.TMRealism.label() : '✨';
    if (!S.FX) { var sky = cvs(16, 256), sx = sky.getContext('2d'), gr = sx.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#2b2a5c'); gr.addColorStop(0.45, '#8b5a8c'); gr.addColorStop(0.75, '#f0a060'); gr.addColorStop(1, '#ffd29a'); sx.fillStyle = gr; sx.fillRect(0, 0, 16, 256); sc.background = texOf(T, sky); }
    sc.fog = new T.Fog(0xc8968c, 50, 190);
    var cam = new T.PerspectiveCamera(60, 1, 0.1, 500); S.cam = cam;
    sc.add(new T.HemisphereLight(0xffe2c0, 0x3a4a2a, S.FX ? 0.45 : 0.75));
    if (!S.FX) { var sun = new T.DirectionalLight(0xffc890, 0.75); sun.position.set(-30, 25, -40); sc.add(sun); }
    var aisles = Math.max(1, D.aisles || 1), rows = Math.max(3, Math.ceil(Math.max.apply(0, [1].concat(lots.map(function (l) { return l.n; }))) / 2));
    var len = 14 + rows * LOT_W, cx = (aisles - 1) * AISLE_GAP / 2, width = (aisles - 1) * AISLE_GAP + 2 * (AISLE_HALF + BASE_D + SEC_D * MAX_SEC) + 20;
    S.bounds = { x0: cx - width / 2, x1: cx + width / 2, z0: -len - 8, z1: 9 };
    var grass = grassTex(T); grass.repeat.set((width + 260) / 4, (len + 260) / 4);
    var ground = new T.Mesh(new T.PlaneGeometry(width + 260, len + 260), (S.FX && S.FX.q !== 'low' ? S.FX.proc(new T.MeshStandardMaterial({ color: 0x4f7a35, roughness: 1 }), 'grass') : new T.MeshStandardMaterial({ map: grass, roughness: 1 }))); ground.receiveShadow = true; ground.rotation.x = -Math.PI / 2; ground.position.set(cx, 0, -len / 2 + 4); sc.add(ground);
    var dirt = dirtTex(T);
    for (var a = 0; a < aisles; a++) { var dt0 = dirt.clone(); dt0.needsUpdate = true; dt0.repeat.set(1.5, (len + 6) / 4); var path = new T.Mesh(new T.PlaneGeometry(AISLE_HALF * 2 - 0.4, len + 6), S.FX && S.FX.q !== 'low' ? S.FX.proc(new T.MeshStandardMaterial({ color: 0x9a7b55, roughness: 1 }), 'soil') : new T.MeshStandardMaterial({ map: dt0, roughness: 1 })); path.receiveShadow = true; path.rotation.x = -Math.PI / 2; path.position.set(a * AISLE_GAP, 0.01, -len / 2 + 3); sc.add(path);
      var al = labelSprite(T, 'Aisle ' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[a], { w: 3, fg: '#ffd86b' }); al.position.set(a * AISLE_GAP, 3.4, -1.5); sc.add(al); }
    if (aisles > 1) { var dt1 = dirt.clone(); dt1.needsUpdate = true; dt1.repeat.set((aisles - 1) * AISLE_GAP / 4, 1.5); var cross = new T.Mesh(new T.PlaneGeometry((aisles - 1) * AISLE_GAP + 6, 5), S.FX && S.FX.q !== 'low' ? S.FX.proc(new T.MeshStandardMaterial({ color: 0x9a7b55, roughness: 1 }), 'soil') : new T.MeshStandardMaterial({ map: dt1, roughness: 1 })); cross.receiveShadow = true; cross.rotation.x = -Math.PI / 2; cross.position.set(cx, 0.012, 3); sc.add(cross); }
    // entrance arch
    var arch = new T.Group(); arch.position.set(0, 0, 7); sc.add(arch);
    var woodM = new T.MeshStandardMaterial({ color: 0x7a4a24, roughness: 0.75 }); if (S.FX) S.FX.proc(woodM, 'wood', { scale: 2 });
    [-3.2, 3.2].forEach(function (x) { var p = new T.Mesh(new T.CylinderGeometry(0.22, 0.26, 5.2, 10), woodM); p.position.set(x, 2.6, 0); arch.add(p); });
    var bc = cvs(1024, 200), bx = bc.getContext('2d'); bx.fillStyle = '#5b2a86'; roundRect(bx, 6, 6, 1012, 188, 30); bx.fill(); bx.strokeStyle = '#ffd86b'; bx.lineWidth = 10; bx.stroke();
    bx.fillStyle = '#ffd86b'; bx.font = '900 76px Georgia, serif'; bx.textAlign = 'center'; bx.textBaseline = 'middle'; bx.fillText('✦ Vendor Festival ✦', 512, 80); bx.fillStyle = '#fff'; bx.font = '700 40px system-ui'; bx.fillText('TerraFormer.Online · minerals · gems · art', 512, 150);
    var banM = windify(T, new T.MeshBasicMaterial({ map: texOf(T, bc), side: T.DoubleSide }), 'panel', 0.06), ban = panel(T, 7, 1.37, banM, 12, 3); ban.position.set(0, 5, 0); arch.add(ban);
    // string lights + lamp posts down every aisle
    var bulbG = new T.SphereGeometry(0.07, 6, 5), bulbCols = [0xfff1b0, 0xffd27a, 0xffb0d0, 0xb0e0ff];
    for (var s3 = 0; s3 < aisles; s3++) {
      for (var zz = 2; zz > -len; zz -= LOT_W * 1.5) { [-AISLE_HALF + 0.3, AISLE_HALF - 0.3].forEach(function (x) { var p = new T.Mesh(new T.CylinderGeometry(0.05, 0.06, 4.4, 6), woodM); p.position.set(s3 * AISLE_GAP + x, 2.2, zz); sc.add(p); }); }
      for (var zl = 2; zl - LOT_W * 1.5 > -len; zl -= LOT_W * 1.5) for (var k = 1; k < 10; k++) { var u = k / 10, b = new T.Mesh(bulbG, new T.MeshBasicMaterial({ color: bulbCols[k % 4] })); b.position.set(s3 * AISLE_GAP + (k % 2 ? -1 : 1) * (AISLE_HALF - 0.3) * (1 - Math.sin(u * Math.PI) * 0.15), 4.25 - Math.sin(u * Math.PI) * 0.55, zl - u * LOT_W * 1.5); sc.add(b); }
      var lamp = new T.PointLight(0xffc477, 0.6, 30); lamp.position.set(s3 * AISLE_GAP, 4, -len / 2); sc.add(lamp);
    }
    // trees around the edge
    var trunkM = new T.MeshStandardMaterial({ color: 0x5a3a1e, roughness: 0.9 }), leafM = new T.MeshStandardMaterial({ color: 0x2f5d2a, roughness: 0.9 }), tr = rnd(99);
    if (S.FX) { S.FX.proc(trunkM, 'bark'); S.FX.proc(leafM, 'foliage'); }
    for (var ti = 0; ti < 26; ti++) { var side = ti % 2 ? 1 : -1, tx2 = cx + side * (width / 2 + 4 + tr() * 10), tz = 6 - tr() * (len + 14), tg = new T.Group(); tg.position.set(tx2, 0, tz);
      var trunk = new T.Mesh(new T.CylinderGeometry(0.25, 0.35, 3, 8), trunkM); trunk.position.y = 1.5; tg.add(trunk); var crown = new T.Group(); crown.position.y = 3.8; tg.add(crown); for (var cl = 0; cl < 6; cl++) { var lump = new T.Mesh(new T.IcosahedronGeometry(0.9 + tr() * 0.7, 2), leafM); lump.position.set((tr() - 0.5) * 2.2, (tr() - 0.3) * 1.6, (tr() - 0.5) * 2.2); lump.scale.y = 0.85; crown.add(lump); } tg.userData.sway = crown; S.wander.push({ tree: crown, ph: tr() * 6 }); sc.add(tg); }
    // lots
    S.obstacles = [];
    lots.forEach(function (lot) { buildLot(T, sc, lot); });
    // festival-goers (random aliens) strolling the aisles
    for (var wi = 0; wi < Math.min(14, 4 + S.tents.length); wi++) { var wr = rnd(1000 + wi), pp = alien(T, randAlien(5000 + wi), 1, { hover: 0.85 + wr() * 0.5, hull: UFO_HULLS[Math.floor(wr() * UFO_HULLS.length)] }), ax2 = Math.floor(wr() * aisles) * AISLE_GAP;
      pp.position.set(ax2 + (wr() - 0.5) * 2, 0, -wr() * len); sc.add(pp); S.wander.push({ g: pp, sx: ax2, tz: -wr() * len, wait: wr() * 3, sp: 0.8 + wr() * 0.6 }); }
    // 🌾 grass blades everywhere grass can grow (not on the paths or inside a lot)
    if (S.FX && S.FX.grass) { var B0 = S.bounds, mc = cvs(512, Math.max(64, Math.round(512 * (B0.z1 - B0.z0) / (B0.x1 - B0.x0)))), mx = mc.getContext('2d'), sxm = mc.width / (B0.x1 - B0.x0), szm = mc.height / (B0.z1 - B0.z0);
      var rectW = function (x0, z0, x1, z1) { mx.fillRect((Math.min(x0, x1) - B0.x0) * sxm, (B0.z1 - Math.max(z0, z1)) * szm, Math.abs(x1 - x0) * sxm, Math.abs(z1 - z0) * szm); };
      mx.fillStyle = '#fff'; mx.fillRect(0, 0, mc.width, mc.height); mx.fillStyle = '#000';
      for (var am = 0; am < aisles; am++) rectW(am * AISLE_GAP - AISLE_HALF, 6, am * AISLE_GAP + AISLE_HALF, -len - 4);
      if (aisles > 1) rectW(-3, 5.5, (aisles - 1) * AISLE_GAP + 3, 0.5); rectW(-3.6, 9.5, 3.6, 4.5);
      S.lots.forEach(function (L1) { var dep = L1.depth || BASE_D + 1, a1 = toWorld(L1.f, -TENT_W / 2 - 0.4, 0.4), a2 = toWorld(L1.f, TENT_W / 2 + 0.6, -dep - 0.5); rectW(a1[0], a1[1], a2[0], a2[1]); });
      S.grass = S.FX.grass({ mask: mc, maskBounds: [B0.x0, B0.z0, B0.x1, B0.z1] }); }
    if (S.FX && S.FX.post) { S.post = S.FX.post(cam, { bloom: 0.4 }); }
    if (S.FX && S.FX.shadows) sc.traverse(function (m) { if (m.isMesh && !m.receiveShadow && !(m.material && m.material.isMeshBasicMaterial) && !m.castShadow) m.castShadow = true; });
    S.me = S.opts.at ? { x: S.opts.at.x, z: S.opts.at.z, yaw: S.opts.at.yaw, pitch: -0.05 } : { x: 0, z: 8.2, yaw: 0, pitch: -0.05 }; S.opts.at = null; S.over = false; S.cam_ = { yaw: 0.6, pitch: 0.8, dist: Math.max(40, len * 0.75) };
    var open0 = S.tents.length, vac = lots.length - open0;
    S.el.querySelector('#fe-title').textContent = '🎪 Vendor Festival · ' + open0 + ' tent' + (open0 === 1 ? '' : 's') + (vac ? ' · ' + vac + ' free lot' + (vac === 1 ? '' : 's') : '');
    hud(); controls(T, cv); if (lots.some(function (l) { return l.shop && (l.shop.items || []).some(function (x) { return x.auction; }); })) S.aucPoll = setInterval(pollAuctions, 4000);
    if (w.TMRT) S.rtOff = w.TMRT.on('a', rtAuction);
    S.resize = function () { var r = S.el.getBoundingClientRect(); R.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); if (S.post) S.post.setSize(); }; S.resize(); w.addEventListener('resize', S.resize);
    S.rot = setInterval(function () { if (!S || d.hidden) return; tableTick(T); screenTick(T); try { liveTick(); } catch (e) { console.warn('[festival live]', e); } }, 1000);
    /* opened from a profile: walk straight to that player's tent */
    if (S.opts.visit) { var vt = S.tents.filter(function (t0) { return t0.lot.shop && t0.lot.shop.id === S.opts.visit; })[0]; if (vt) { walkTo(vt); fillTables(T, vt); toast('🎪 Welcome to ' + vt.lot.shop.shopName, 'info'); } S.opts.visit = null; }
    try { if (localStorage.getItem('tmFestTour') !== '2') setTimeout(function () { if (S) tour(0); }, 1600); } catch (_) {}
    S.near = setInterval(function () { if (!S) return; S.tents.forEach(function (t) { if (!t.loaded && Math.hypot(t.f.x - S.me.x, t.f.z - S.me.z) < (S.over ? 400 : 32)) fillTables(T, t); }); }, 400);
    presence();
    var last = performance.now();
    (function loop(t) { if (!S) return; S.raf = requestAnimationFrame(loop); var dt = Math.min(0.05, (t - last) / 1000); last = t; tick(t, dt); if (!S) return; if (S.grass) { S.grass.mesh.visible = !S.over; S.grass.update(S.cam.position.x, S.cam.position.z, t / 1000); } if (S.post) S.post.render(t); else R.render(sc, cam); try { screenCss(); } catch (e) { } })(last);
    if (S.opts.snap) S.opts.snap(S);
  }
  function hud(extra) { if (!S) return; var n = Object.keys(S.others).length; S.el.querySelector('#fe-hud').innerHTML = (extra || 'Walk into a tent to browse its tables · tap an item to see it · tap a lot sign for its history' + (('ontouchstart' in w) ? ' · 🔫 to zap' : ' · WASD to walk, drag to look, F to zap')) + (n ? ' · 👽 ' + n + ' other visitor' + (n > 1 ? 's' : '') + ' here' : ''); }

  function controls(T, cv) {
    var kd = function (e) { if (!S || /INPUT|SELECT|TEXTAREA/.test((d.activeElement || {}).tagName || '')) return; S.keys[e.key.toLowerCase()] = true; if (/^arrow| /.test(e.key.toLowerCase())) e.preventDefault(); if (e.key === 'Escape') close(); if (e.key.toLowerCase() === 'f' && !e.repeat) shoot(); },
      ku = function (e) { if (S) S.keys[e.key.toLowerCase()] = false; };
    w.addEventListener('keydown', kd); w.addEventListener('keyup', ku); S.unkeys = function () { w.removeEventListener('keydown', kd); w.removeEventListener('keyup', ku); };
    var jz = S.el.querySelector('#fe-joy'), knob = jz.firstChild, jid = null, c0 = null;
    var jm = function (e) { if (e.pointerId !== jid) return; var dx = e.clientX - c0.x, dy = e.clientY - c0.y, l = Math.hypot(dx, dy), m = 46; if (l > m) { dx *= m / l; dy *= m / l; } S.joy.x = dx / m; S.joy.y = dy / m; knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; };
    jz.addEventListener('pointerdown', function (e) { e.stopPropagation(); jid = e.pointerId; jz.setPointerCapture(jid); var r = jz.getBoundingClientRect(); c0 = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; jm(e); });
    jz.addEventListener('pointermove', jm); var ju = function (e) { if (e.pointerId !== jid) return; jid = null; S.joy.x = S.joy.y = 0; knob.style.transform = ''; }; jz.addEventListener('pointerup', ju); jz.addEventListener('pointercancel', ju);
    var pts = {};
    cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; });
    cv.addEventListener('pointermove', function (e) { var q = pts[e.pointerId]; if (!q || !S) return;
      if (S.over) { S.cam_.yaw -= (e.clientX - q.x) * 0.006; S.cam_.pitch = Math.max(0.25, Math.min(1.35, S.cam_.pitch + (e.clientY - q.y) * 0.004)); }
      else { S.me.yaw += (e.clientX - q.x) * 0.005; S.me.pitch = Math.max(-0.8, Math.min(0.6, S.me.pitch - (e.clientY - q.y) * 0.004)); }
      q.x = e.clientX; q.y = e.clientY; });
    cv.addEventListener('pointerup', function (e) { var q = pts[e.pointerId]; delete pts[e.pointerId]; if (q && Math.hypot(e.clientX - q.x0, e.clientY - q.y0) < 8) pick(T, cv, e); });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); if (S.over) S.cam_.dist = Math.max(10, Math.min(260, S.cam_.dist * (e.deltaY > 0 ? 1.1 : 0.9))); else S.me.pitch = Math.max(-0.8, Math.min(0.6, S.me.pitch - e.deltaY * 0.001)); }, { passive: false });
  }
  function pick(T, cv, e) {
    var r = cv.getBoundingClientRect(), v = new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), ray = new T.Raycaster(); ray.setFromCamera(v, S.cam);
    var items = []; S.tents.forEach(function (t) { t.items.forEach(function (it) { items.push(it); }); });
    var hi = ray.intersectObjects(items, true); if (hi.length && hi[0].distance < 12) { var o = hi[0].object; while (o && !o.userData.L) o = o.parent; if (o) { itemCard(o.userData.L); return; } }
    var og = Object.keys(S.others).map(function (id) { return S.others[id].g; }), ho = ray.intersectObjects(og, true); if (ho.length && ho[0].distance < 30) { var oo = ho[0].object; while (oo && og.indexOf(oo) < 0) oo = oo.parent; var oid = Object.keys(S.others).filter(function (id) { return S.others[id].g === oo; })[0]; if (oid) { visitorCard(oid); return; } }
    var scrs = S.tents.filter(function (l) { return l.screen; }), hs = ray.intersectObjects(scrs.map(function (l) { return l.screen.mesh; }), false);
    if (hs.length && hs[0].distance < 25) { var L1 = scrs[scrs.map(function (l) { return l.screen.mesh; }).indexOf(hs[0].object)], sc1 = L1 && L1.lot.shop.screen;
      if (L1 && me() && me().userId === L1.lot.shop.id) { ownerPanel(L1); return; }
      if (sc1 && sc1.locked) { if (confirm('This live show is members-only. Open ' + (L1.lot.shop.shopName || 'the shop') + ' to watch with the password?')) { var id1 = L1.lot.shop.id; close(); try { if (w.TMShop) w.TMShop.view('vshop:' + id1); } catch (_) {} } return; }
      if (sc1 && sc1.link && !embedOf(sc1) && /^https:\/\//.test(sc1.link)) { if (confirm('Open ' + (PLAT[(sc1.platform || '').toLowerCase()] || PLAT.link).name + ' in a new tab to watch?')) w.open(sc1.link, '_blank', 'noopener'); return; } }
    var plaques = S.lots.map(function (l) { return l.plaque; }), hp = ray.intersectObjects(plaques, false); if (hp.length && hp[0].distance < 30) { lotCard(S.lots[plaques.indexOf(hp[0].object)].lot); return; }
    var gs = S.lots.map(function (l) { return l.g; }), ht = ray.intersectObjects(gs, true);
    if (ht.length) { var g = ht[0].object; while (g && gs.indexOf(g) < 0) g = g.parent; var L0 = S.lots[gs.indexOf(g)]; if (L0) { if (L0.lot.shop) { fillTables(T, L0); tentCard(L0.lot); } else lotCard(L0.lot); if (S.over) { S.over = false; S.el.querySelector('#fe-map').textContent = '🗺️'; walkTo(L0); } return; } }
    showCard(null);
  }
  function walkTo(L0) { var p = toWorld(L0.f, 0, 1.6); S.me.x = p[0]; S.me.z = p[1]; S.me.yaw = L0.f.side < 0 ? -Math.PI / 2 : Math.PI / 2; S.me.pitch = -0.1; }
  function showCard(html) { var c = S.el.querySelector('#fe-card'); if (!html) { c.style.display = 'none'; if (S.prev) { S.prev.stop(); S.prev = null; } return; } if (S.prev) { S.prev.stop(); S.prev = null; } c.innerHTML = html; c.style.display = 'block'; c.scrollTop = 0; return c; }
  function priceLine(L) { return L.kind === 'real' ? usd(L.priceUsd) + (L.shippingUsd ? ' + ' + usd(L.shippingUsd) + ' shipping' : ' · free shipping') + (L.priceTmNow ? ' · ≈ ⚡' + fmt(L.priceTmNow) : '') : [L.priceTm ? '⚡' + fmt(L.priceTm) : '', L.priceGold ? '💰' + fmt(L.priceGold) : ''].filter(Boolean).join(' or '); }
  function stats(v) { return '<div class="st"><div>Lifetime sales<b>' + usd(v.usd) + '</b></div><div>ARAYA Energy<b>⚡' + fmt(v.tm) + '</b></div><div>Gold<b>💰' + fmt(v.gold) + '</b></div><div>Sales<b>' + fmt(v.sales) + '</b></div></div>'; }
  function tentCard(lot) {
    var shop = lot.shop;
    var c = showCard('<div style="display:flex;gap:10px;align-items:center">' + (shop.logo ? '<img src="' + esc(shop.logo) + '" style="width:52px;height:52px;border-radius:12px;object-fit:cover">' : '<span style="font-size:36px">🏪</span>')
      + '<div><b style="font-size:16px;color:#ffd86b">' + esc(shop.shopName) + '</b><div style="color:#bbb;font-size:12px">Lot ' + esc(lot.id) + ' · by ' + esc(shop.owner) + (shop.location ? ' · 📍 ' + esc(shop.location) : '') + (lot.front ? ' · ★ front row' : '') + '</div></div></div>'
      + (shop.bio ? '<div style="margin-top:8px;color:#ddd">' + esc(shop.bio) + '</div>' : '') + stats(lot.value)
      + '<div style="margin-top:4px">' + (shop.items || []).map(function (L, i) { var ph = L.photos && L.photos.front; return '<div class="fi" data-i="' + i + '">' + (ph ? '<img src="' + esc(ph) + '">' : '<span class="ph">' + (L.kind === 'real' ? '📦' : '💎') + '</span>') + '<div style="flex:1;min-width:0"><b>' + esc(L.title) + '</b><div style="color:#7cff9b;font-size:12px">' + priceLine(L) + '</div></div></div>'; }).join('')
      + (shop.total > (shop.items || []).length ? '<div style="color:#aaa;font-size:12px;padding-top:6px">+ ' + (shop.total - shop.items.length) + ' more in the online shop — each piece shows its photos twice, then hands its spot to the next one, so all ' + shop.total + ' pieces take turns on display (this tent shows ' + shop.capacity + ' at a time)</div>' : '') + (!(shop.items || []).length ? '<div style="color:#aaa">Nothing on the tables right now.</div>' : '') + '</div>'
      + '<button class="fb" data-go>🏪 Visit the full shop</button><button class="fb alt" data-lot>📜 Lot ' + esc(lot.id) + ' history</button><button class="fb alt" data-who>👤 ' + esc(shop.owner) + '\'s profile</button><button class="fb alt" data-x>Close</button>');
    c.querySelectorAll('[data-i]').forEach(function (r) { r.onclick = function () { itemCard(shop.items[+r.getAttribute('data-i')], lot); }; });
    c.querySelector('[data-go]').onclick = function () { var id = shop.id; close(); try { if (w.TMShop) w.TMShop.view('vshop:' + id); } catch (_) {} };
    c.querySelector('[data-lot]').onclick = function () { lotCard(lot); };
    c.querySelector('[data-who]').onclick = function () { var id = shop.id; close(); try { w.cfgGame._showSocialProfile(id); } catch (_) {} };
    c.querySelector('[data-x]').onclick = function () { showCard(null); };
  }
  /** 📜 a lot's memory: lifetime sales, every vendor who sold here, who held it and when */
  function lotCard(lot) {
    var c = showCard('<b style="font-size:16px;color:#ffd86b">📜 Lot ' + esc(lot.id) + '</b>' + (lot.front ? ' <span style="color:#ffd86b">★ front row</span>' : '') + '<div style="color:#bbb;font-size:12px">' + (lot.shopName ? 'Now: ' + esc(lot.shopName) : 'Available') + '</div>' + stats(lot.value) + '<div style="color:#888">Loading the lot\'s history…</div>');
    var get = api() ? api().get('/vendors/lot?id=' + encodeURIComponent(lot.id)) : Promise.resolve({ lot: Object.assign({ byVendor: [], history: [], recent: [] }, lot) });
    get.then(function (r) { var Lx = r.lot; if (!S) return;
      var h = '<b style="font-size:16px;color:#ffd86b">📜 Lot ' + esc(Lx.id) + '</b>' + (Lx.front ? ' <span style="color:#ffd86b">★ front row</span>' : '') + '<div style="color:#bbb;font-size:12px">' + (Lx.shopName ? 'Now: ' + esc(Lx.shopName) + (Lx.since ? ' since ' + esc(String(Lx.since).slice(0, 10)) : '') : 'Available — open vendor shops can move their tent here') + '</div>' + stats(Lx.value)
        + '<div style="font-weight:800;margin-top:6px">Vendors who have sold here</div>' + ((Lx.byVendor || []).map(function (v) { return '<div class="fi" style="cursor:default"><span class="ph">👽</span><div style="flex:1"><b>' + esc(v.shopName) + '</b> <span style="color:#aaa;font-size:11px">' + esc(v.name) + '</span><div style="font-size:12px;color:#7cff9b">' + usd(v.usd) + ' · ⚡' + fmt(v.tm) + ' · 💰' + fmt(v.gold) + ' · ' + v.sales + ' sale' + (v.sales === 1 ? '' : 's') + '</div></div></div>'; }).join('') || '<div style="color:#888">No sales yet.</div>')
        + ((Lx.recent || []).length ? '<div style="font-weight:800;margin-top:8px">Recent sales</div>' + Lx.recent.slice(0, 10).map(function (s) { return '<div style="font-size:12px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.06)">' + esc(String(s.at).slice(0, 10)) + ' · ' + esc(s.title) + ' · ' + (s.usd ? usd(s.usd) : '') + (s.tm ? ' ⚡' + fmt(s.tm) : '') + (s.gold ? ' 💰' + fmt(s.gold) : '') + ' <span style="color:#aaa">(' + esc(s.shop) + ')</span></div>'; }).join('') : '')
        + ((Lx.history || []).length ? '<div style="font-weight:800;margin-top:8px">Tenants</div>' + Lx.history.map(function (x) { return '<div style="font-size:12px;padding:3px 0">' + esc(x.shopName) + ' · ' + esc(String(x.from).slice(0, 10)) + ' → ' + (x.to ? esc(String(x.to).slice(0, 10)) : 'now') + (x.why ? ' <span style="color:#888">(' + esc(x.why) + ')</span>' : '') + '</div>'; }).join('') : '')
        + (!Lx.vendorId && me() ? '<button class="fb" data-claim>🎪 Move my tent here' + (Lx.front ? ' (front row)' : '') + '</button>' : '') + '<button class="fb alt" data-x>Close</button>';
      var c2 = showCard(h); c2.querySelector('[data-x]').onclick = function () { showCard(null); };
      var cl = c2.querySelector('[data-claim]'); if (cl) cl.onclick = function () { var days = 0; if (Lx.front) { var n = prompt('Front-row lots are rented by the day. How many days?', '3'); if (!n) return; days = +n; }
        api().post('/vendors/lot/claim', { userId: me().userId, lotId: Lx.id, days: days }).then(function (x) { toast(x.message, 'success'); var o = S.opts; close(); open(o); }).catch(function (e) { toast(e.message, 'error'); }); };
    }).catch(function (e) { if (S) showCard('<div>' + esc(e.message || e) + '</div><button class="fb alt" data-x>Close</button>').querySelector('[data-x]').onclick = function () { showCard(null); }; });
  }
  function itemCard(L, lot) {
    var ph = L.photos && (L.photos.front || L.photos.back), fv = L.fairValue;
    var c = showCard((ph ? '<img src="' + esc(ph) + '" style="width:100%;max-height:220px;object-fit:contain;border-radius:10px;background:#120c1a">' : '<div style="font-size:60px;text-align:center">' + (L.kind === 'real' ? '📦' : '💎') + '</div>')
      + '<b style="display:block;font-size:16px;color:#ffd86b;margin-top:6px">' + esc(L.title) + '</b><div style="color:#bbb;font-size:12px">' + (L.linkedFrom ? '🔗 shown here by this tent · from ' : '') + (L.source === 'merlin' ? '🏛️ ' : '🏪 ') + esc(L.shopName) + ' · ' + (L.kind === 'real' ? 'real item, shipped to you' : 'in-game · ' + (L.qty || 1) + '× ' + esc(L.assetId || '')) + '</div>'
      + '<div style="color:#7cff9b;font-weight:800;margin-top:6px">' + priceLine(L) + '</div>'
      + (fv && fv.usd ? '<div style="font-size:12px;color:#ccc;margin-top:4px">⚖️ Fair market value ≈ <b>' + usd(fv.usd) + '</b> (' + fv.n + ' sales' + (fv.usdLow != null ? ', ' + usd(fv.usdLow) + '–' + usd(fv.usdHigh) : '') + (fv.trend != null ? ', ' + (fv.trend >= 0 ? '▲' : '▼') + Math.abs(fv.trend) + '%' : '') + ')</div>' : '')
      + (L.desc ? '<div style="margin-top:6px;color:#ddd;white-space:pre-wrap;max-height:120px;overflow:auto">' + esc(L.desc) + '</div>' : '')
      + (L.auction && aucOpen(L.auction) ? '<div id="fe-auc" style="margin-top:8px;padding:8px;border-radius:10px;border:1px solid #ffd86b;background:rgba(110,20,20,.45)"></div>' : '')
      + '<button class="fb" data-buy>' + (me() ? (L.auction ? '🔨 Open the auction' : '🛒 View &amp; buy') : '🔑 Sign in to buy') + '</button><button class="fb alt" data-x>Back</button>');
    if (L.auction && aucOpen(L.auction)) aucCardBox(c.querySelector('#fe-auc'), L);
    c.querySelector('[data-buy]').onclick = function () { if (!w.TMVendors) { toast('Loading the shop…', 'info'); return; } w.TMVendors.openListing(L); var m = d.getElementById('tms-modal'); if (m) m.style.zIndex = '100800'; };
    c.querySelector('[data-x]').onclick = function () { var t = lot || (S.tents.find(function (x) { return x.lot.shop.id === L.vendorId; }) || {}).lot; if (t) tentCard(t); else showCard(null); };
  }
  /** 👽 your alien: pick skin, eyes, head, antennae, outfit, pattern — with a live 3D preview */
  function alienCard() {
    var A = Object.assign({}, S.myAlien), T = S.T;
    var row = function (k, label, fn) { return '<div style="margin-top:8px"><div style="font-weight:800;font-size:12px;color:#ffd86b">' + label + '</div>' + ALIEN[k].map(function (v) { return fn(v); }).join('') + '</div>'; };
    var html = '<b style="font-size:16px;color:#ffd86b">👽 Your festival look</b><div style="color:#bbb;font-size:12px">Everyone at the festival sees you like this.</div><canvas id="fe-prev" width="300" height="240" style="width:100%;height:200px;border-radius:12px;background:radial-gradient(#3a2a50,#120c1a);margin-top:8px"></canvas>'
      + row('skin', 'Skin', function (v) { return '<span class="sw" data-k="skin" data-v="' + v + '" style="background:' + v + '"></span>'; })
      + row('eyes', 'Eyes', function (v) { return '<span class="op" data-k="eyes" data-v="' + v + '">' + v + ' 👁</span>'; })
      + row('head', 'Head', function (v) { return '<span class="op" data-k="head" data-v="' + v + '">' + v + '</span>'; })
      + row('antennae', 'Antennae', function (v) { return '<span class="op" data-k="antennae" data-v="' + v + '">' + v + '</span>'; })
      + row('outfit', 'Suit', function (v) { return '<span class="sw" data-k="outfit" data-v="' + v + '" style="background:' + v + '"></span>'; })
      + row('pattern', 'Agent gear', function (v) { return '<span class="op" data-k="pattern" data-v="' + v + '">' + v + '</span>'; })
      + '<div id="fe-ufo" style="margin-top:10px"></div>'
      + (me() ? '<button class="fb" data-save>💾 Save my look</button>' : '<div style="color:#aaa;margin-top:8px">Sign in to save your look.</div>') + '<button class="fb alt" data-x>Close</button>';
    var c = showCard(html);
    function mark() { c.querySelectorAll('[data-k]').forEach(function (e) { var k = e.getAttribute('data-k'), v = e.getAttribute('data-v'); e.classList.toggle('on', String(A[k]) === v); }); }
    // live preview: a tiny second renderer, stopped when the card closes
    var pc = c.querySelector('#fe-prev'), PR = new T.WebGLRenderer({ canvas: pc, antialias: true, alpha: true }), ps = new T.Scene(), pcam = new T.PerspectiveCamera(32, 300 / 240, 0.1, 20), fig = null, run = true;
    PR.setPixelRatio(Math.min(2, w.devicePixelRatio || 1)); PR.outputEncoding = T.sRGBEncoding; PR.toneMapping = T.ACESFilmicToneMapping; pcam.position.set(0, 1.75, 3.4); pcam.lookAt(0, 1.45, 0);
    ps.add(new T.HemisphereLight(0xffeedd, 0x332244, 0.9)); var kl = new T.DirectionalLight(0xffffff, 1.6); kl.position.set(2, 3, 3); ps.add(kl); if (S.FX && S.FX.env) ps.environment = S.FX.env;
    function rebuild() { if (fig) { ps.remove(fig); fig.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); } fig = alien(T, A, 1, { hover: 0.75, hull: (S.ufo || {}).hull }); ps.add(fig); mark(); }
    rebuild(); var t0 = performance.now();
    (function spin() { if (!run) return; requestAnimationFrame(spin); var t = (performance.now() - t0) / 1000; if (fig) { fig.rotation.y = Math.sin(t * 0.8) * 0.7; animAlien(fig, t * 1000, Math.sin(t * 0.5) > 0 ? 'wave' : 'rest'); } PR.render(ps, pcam); })();
    S.prev = { stop: function () { run = false; try { PR.dispose(); } catch (_) {} } };
    c.querySelectorAll('[data-k]').forEach(function (e) { e.onclick = function () { var k = e.getAttribute('data-k'), v = e.getAttribute('data-v'); A[k] = (k === 'eyes' || k === 'antennae') ? +v : v; rebuild(); }; });
    c.querySelector('[data-x]').onclick = function () { showCard(null); };
    ufoPanel(c.querySelector('#fe-ufo'), rebuild);
    var sv = c.querySelector('[data-save]'); if (sv) sv.onclick = function () { api().post('/player/alien', { userId: me().userId, alien: A }).then(function (r) { S.myAlien = r.alien; toast(r.message || 'Saved', 'success'); send(true); showCard(null); }).catch(function (e) { toast(e.message, 'error'); }); };
  }

  /* ── 👥 other visitors: Supabase Realtime broadcast (positions + alien look; a few times a second while moving) ── */
  function presence() {
    var sb = w.__cfgSupabase, p = me(); if (!sb || !sb.channel || !p) return;
    try {
      var ch = sb.channel('tm-festival', { config: { broadcast: { self: false } } }); S.chan = ch; S.myId = p.userId; S.myName = (p.displayName || p.username || 'Miner').slice(0, 24);
      ch.on('broadcast', { event: 'pos' }, function (m) { var q = m && m.payload; if (!q || !q.id || q.id === S.myId || !S.T) return; var o = S.others[q.id];
        if (q.bye) { if (o) { S.sc.remove(o.g); delete S.others[q.id]; hud(); } return; }
        var look = q.a && typeof q.a === 'object' ? { skin: ALIEN.skin.indexOf(q.a.skin) >= 0 ? q.a.skin : '#9aa7b8', eyes: ALIEN.eyes.indexOf(+q.a.eyes) >= 0 ? +q.a.eyes : 2, head: ALIEN.head.indexOf(q.a.head) >= 0 ? q.a.head : 'bulb', antennae: ALIEN.antennae.indexOf(+q.a.antennae) >= 0 ? +q.a.antennae : 0, outfit: ALIEN.outfit.indexOf(q.a.outfit) >= 0 ? q.a.outfit : '#0d0d10', pattern: ALIEN.pattern.indexOf(q.a.pattern) >= 0 ? q.a.pattern : 'shades' } : randAlien(hash(q.id));
        var hull = UFO_HULLS.indexOf(q.u) >= 0 ? q.u : UFO_HULLS[0], key = JSON.stringify(look) + hull;
        if (o && o.key !== key) { S.sc.remove(o.g); o = null; delete S.others[q.id]; }
        if (!o) { var T = S.T, g = alien(T, look, 1, { hull: hull }), tag = labelSprite(T, String(q.n || 'Visitor').slice(0, 24), { w: 1.8, fg: '#7cff9b' }); tag.position.y = 2.75; g.add(tag); if (S.FX) S.FX.shade(g, true, false); S.sc.add(g); o = S.others[q.id] = { g: g, x: q.x, z: q.z, yaw: q.yaw, key: key, tag: tag }; g.position.set(q.x, 0, q.z); hud(); }
        o.name = String(q.n || 'Visitor').slice(0, 24);
        o.x = +q.x || 0; o.z = +q.z || 0; o.yaw = +q.yaw || 0; o.seen = Date.now(); });
      ch.on('broadcast', { event: 'rtc' }, function (m) { var q = m && m.payload; if (!q || !q.from || q.from === S.myId || !S.T) return; try { rtcIn(q); } catch (e) { console.warn('[festival rtc]', e); } });
      try { var cc = sb.channel('tm-city:fest', { config: { broadcast: { self: false } } }); cc.on('broadcast', { event: 'chat' }, function () { chatPull(); }); cc.subscribe(); S.chatCh = cc; } catch (_) {}
      ch.on('broadcast', { event: 'zap' }, function (m) { var q = m && m.payload; if (!q || !q.id || q.id === S.myId || !S.T) return; gotZap(q); });
      ch.subscribe(function (st) { if (st === 'SUBSCRIBED') send(true); });
    } catch (e) { console.warn('[festival] presence', e); }
  }
  function send(force) { if (!S || !S.chan) return; var now = Date.now(), m = S.me, moved = !S._lp || Math.hypot(m.x - S._lp.x, m.z - S._lp.z) > 0.15 || Math.abs(m.yaw - S._lp.yaw) > 0.1;
    if (!force && (now - (S._ls || 0) < (moved ? 250 : 3000))) return; S._ls = now; S._lp = { x: m.x, z: m.z, yaw: m.yaw };
    try { S.chan.send({ type: 'broadcast', event: 'pos', payload: { id: S.myId, n: S.myName, x: Math.round(m.x * 100) / 100, z: Math.round(m.z * 100) / 100, yaw: Math.round(m.yaw * 100) / 100, a: S.myAlien, u: (S.ufo || {}).hull } }); } catch (_) {} }

  /* ── 🔨 live auctions in the tents: clocks over the pieces, the vendor on the block, one-tap bids with a laser ── */
  var UFO_HULLS = ['#c9ced6', '#e8c66a', '#9aa3ad', '#7a2a2a', '#1f3a5f', '#2f5a3a', '#5a3a7a', '#141418'];
  function aucOpen(A) { return A && !A.won && !A.noSale && Date.parse(A.endsAt) - (A._off || 0) > Date.now(); }
  function aucLeft(A) { var ms = Date.parse(A.endsAt) - Date.now() - (A._off || 0); if (!(ms > 0)) return 'ended'; var s = Math.ceil(ms / 1000); if (s < 120) return s + 's'; var h = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(x).padStart(2, '0'); }
  function aucText(L) { var A = L.auction; if (!A) return ''; if (A.won) return '🔨 SOLD ' + usd(A.won.usd); if (A.noSale || !aucOpen(A)) return '🔨 ended'; return '🔨 ' + aucLeft(A) + ' · ' + (A.topUsd ? usd(A.topUsd) : 'from ' + usd(A.startUsd)); }
  function syncOff(A) { if (A && A.serverNow && A._off == null) A._off = Date.parse(A.serverNow) - Date.now(); return A; }
  function aucTick() {
    if (!S || !S.T) return;
    S.tents.forEach(function (tn) { var live = false;
      (tn.auc || []).forEach(function (a) { syncOff(a.L.auction); var txt = aucText(a.L); if (aucOpen(a.L.auction)) live = true; if (txt !== a.last) { a.last = txt; relabel(S.T, a.sp, txt, { w: 1.1, px: 34, fg: '#ffd86b', bg: 'rgba(110,20,20,.88)' }); } });
      if (!tn.auc || !tn.auc.length) (tn.lot.shop && tn.lot.shop.items || []).forEach(function (L) { if (L.auction && aucOpen(syncOff(L.auction))) live = true; });
      if (tn.block) tn.block.visible = live; });
    var box = S.el.querySelector('#fe-auc'); if (box && box._L) { var cl = box.querySelector('.cl'); if (cl) { cl.textContent = '⏱️ ' + aucLeft(box._L.auction); cl.style.color = Date.parse(box._L.auction.endsAt) - Date.now() - (box._L.auction._off || 0) < 10000 ? '#ff5050' : '#ffd86b'; } }
  }
  /* ⚡ Realtime: pushed bids move the clocks, top bids and the auction block at once; the 4 s poll becomes a 60 s safety net */
  function rtAuction(p) { if (!S || !w.TMRT) return; var u = w.TMRT.auction(p); if (!u) return;
    S.tents.forEach(function (tn) { (tn.lot.shop && tn.lot.shop.items || []).forEach(function (L) { if (L.id !== u.id) return; if (u.gone) { L.auction = null; return; } var was = (L.auction && L.auction.bids) || 0; L.auction = syncOff(Object.assign({}, L.auction || {}, u.a, { serverNow: null }));
      if ((L.auction.bids || 0) > was && Date.now() - ((S.zapAt || {})[L.id] || 0) > 2500) { var it = itemMesh(L.id); if (it) { var to = itemPos(it); beam(to.clone().add(new S.T.Vector3(0, 9, 0)), to, 1); } } }); });
    var box = S.el.querySelector('#fe-auc'); if (box && box._L && box._L.id === u.id && !box.contains(d.activeElement)) aucCardBox(box, box._L); aucTick(); }
  function pollAuctions() { if (!S || !api()) return; if (w.TMRT && w.TMRT.ok() && Date.now() - (S._aucPollAt || 0) < 60000) return; S._aucPollAt = Date.now(); api().get('/vendors/listings').then(function (r) { if (!S) return; var by = {}; (r.listings || []).forEach(function (x) { by[x.id] = x; });
    S.tents.forEach(function (tn) { (tn.lot.shop && tn.lot.shop.items || []).forEach(function (L) { var x = by[L.id]; if (x && x.auction) L.auction = syncOff(Object.assign({}, x.auction)); }); });
    var box = S.el.querySelector('#fe-auc'); if (box && box._L && !box.contains(d.activeElement)) aucCardBox(box, box._L); }).catch(function () {}); }
  function nextBid(A) { return A.nextUsd || (A.topUsd ? Math.max(A.topUsd + 1, Math.round(A.topUsd * 105) / 100) : A.startUsd); }
  function aucCardBox(box, L) {
    var A = syncOff(L.auction); box._L = L; if (!A) return; var open1 = aucOpen(A), mine = me() && me().userId === L.vendorId;
    box.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b style="color:#ffd86b">' + ({ quick: '⚡ Quick auction', show: '📺 Show auction' }[A.mode] || '🔨 Live auction') + '</b><b class="cl" style="font-variant-numeric:tabular-nums;font-size:18px;color:#ffd86b">⏱️ ' + aucLeft(A) + '</b></div>'
      + '<div style="font-size:12.5px;margin-top:4px">' + (A.topUsd ? 'Top bid <b style="color:#7cff9b">' + usd(A.topUsd) + '</b> · ' + esc(A.topName || '') : 'Starts at ' + usd(A.startUsd)) + ' · ' + (A.bids || 0) + ' bids' + (A.hasReserve ? (A.reserveMet ? ' · ✅ reserve met' : ' · 🔒 reserve not met') : '') + '</div>'
      + (open1 && me() && !mine ? '<button class="fb" data-qb style="margin-top:6px">🔨 Bid ' + usd(nextBid(A)) + ' — fire!</button>' : '');
    var qb = box.querySelector('[data-qb]'); if (qb) qb.onclick = function () { qb.disabled = true; var v = nextBid(A);
      (L.source === 'merlin' ? api().post('/shop/bid', { userId: me().userId, id: L.specimenId, usd: v }).then(function (x) { var a = (x.specimen || {}).auction || {}; return Object.assign(x, { auction: { topUsd: a.top ? a.top.usd : v, topName: a.top ? a.top.name : '', bids: a.bids, endsAt: a.endsAt, nextUsd: a.nextMin } }); }) : api().post('/vendors/bid', { userId: me().userId, id: L.id, usd: v })).then(function (x) { toast(x.message, 'success'); L.auction = syncOff(Object.assign({}, A, x.auction, { _off: undefined })); fireAt(L); aucCardBox(box, L); aucTick(); })
        .catch(function (e) { qb.disabled = false; toast(e.message || String(e), 'error'); }); };
  }
  /** your saucer's laser cannon fires at the piece you bid on (colour + beams by laser level) */
  var LASER = [[0xff3030], [0x30ff7a], [0x30d8ff, 0x30d8ff], [0xff40ff, 0xffd040, 0x40ffff]];
  function itemMesh(id) { var it = null; S.tents.forEach(function (tn) { tn.items.forEach(function (x) { if (x.userData.L && x.userData.L.id === id) it = x; }); }); return it; }
  function itemPos(it) { var to = new S.T.Vector3(); it.getWorldPosition(to); to.y += 0.4; return to; }
  /** one laser: beams (colour + count by laser level) from → to, and a flash where it lands */
  function beam(from, to, lv, life) {
    var T = S.T; lv = Math.max(0, Math.min(3, lv | 0)); life = (life || 650) * (S.slowFx || 1);
    LASER[lv].forEach(function (col, k) { var off = (k - (LASER[lv].length - 1) / 2) * 0.12, a = from.clone().add(new T.Vector3(off, 0, 0)), len = a.distanceTo(to); if (len < 0.05) return;
      [[0.02 + lv * 0.007, 0.95], [0.07 + lv * 0.015, 0.28]].forEach(function (cw) {   // a bright core and a soft glow around it
        var bm = new T.Mesh(new T.CylinderGeometry(cw[0], cw[0], len, 10, 1, true), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: cw[1], blending: T.AdditiveBlending, depthWrite: false }));
        bm.position.copy(a).add(to).multiplyScalar(0.5); bm.lookAt(to); bm.rotateX(Math.PI / 2); S.sc.add(bm); (S.lasers = S.lasers || []).push({ m: bm, t0: performance.now(), life: life, o0: cw[1] }); }); });
    var flash = new T.Sprite(new T.SpriteMaterial({ color: LASER[lv][0], transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false })); flash.position.copy(to); flash.scale.setScalar(0.6); S.sc.add(flash); S.lasers.push({ m: flash, t0: performance.now(), life: Math.min(500, life), grow: 1 });
    if (S.lasers.length > 160) S.lasers.splice(0, S.lasers.length - 160).forEach(function (z) { S.sc.remove(z.m); if (z.m.geometry) z.m.geometry.dispose(); z.m.material.dispose(); });
  }
  var myLv = function () { return Math.max(0, Math.min(3, (S.ufo && S.ufo.laser) || 0)); };
  var gunAt = function () { var y = S.me.yaw; return S.cam.position.clone().add(new S.T.Vector3(Math.cos(y) * 0.42, -0.42, Math.sin(y) * 0.42)); };
  /** your saucer fires at the piece you bid on — and everyone in the festival sees the beam come from your saucer */
  function fireAt(L) {
    if (!S || !S.T) return; var it = itemMesh(L.id); if (!it) return; beam(gunAt(), itemPos(it), myLv(), 900); (S.zapAt = S.zapAt || {})[L.id] = Date.now();
    zapSend({ it: L.id });
  }
  function zapSend(x) { if (!S.chan) return; try { S.chan.send({ type: 'broadcast', event: 'zap', payload: Object.assign({ id: S.myId, n: S.myName, lv: myLv() }, x) }); } catch (_) {} }
  /* 🔫 free-fire lasers between visitors: F / 🔫 fires where you look (a little aim help toward visitors in front of you) */
  function shoot() {
    if (!S || !S.T || S.over) return; var now = performance.now(); if (now - (S._shot || 0) < 320) return; S._shot = now;
    var T = S.T, m = S.me, dir = new T.Vector3(Math.sin(m.yaw) * Math.cos(m.pitch), Math.sin(m.pitch), -Math.cos(m.yaw) * Math.cos(m.pitch)).normalize(), from = gunAt(), best = null;
    Object.keys(S.others).forEach(function (id) { var o = S.others[id], p = new T.Vector3(o.g.position.x, 1.45, o.g.position.z), v = p.clone().sub(S.cam.position), dist = v.length(); if (dist > 40 || dist < 0.4) return;
      var ang = v.normalize().angleTo(dir); if (ang < Math.max(0.12, 0.6 / dist) && (!best || dist < best.dist)) best = { id: id, p: p, dist: dist }; });
    var to = best ? best.p : from.clone().add(dir.multiplyScalar(30)); beam(from, to, myLv(), 420);
    if (best) hitSpark(best.p);
    zapSend(best ? { to: best.id } : { ex: Math.round(to.x * 10) / 10, ey: Math.round(to.y * 10) / 10, ez: Math.round(to.z * 10) / 10 });
  }
  function hitSpark(p) { var T = S.T, sp = new T.Sprite(new T.SpriteMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false })); sp.position.copy(p); sp.scale.setScalar(0.9); S.sc.add(sp); (S.lasers = S.lasers || []).push({ m: sp, t0: performance.now(), life: 420, grow: 1 }); }
  /** someone else fired: at a piece (a bid), at a visitor, or into the air */
  function gotZap(q) {
    var now = Date.now(), R = S.zapRate = S.zapRate || {}, r = R[q.id] = (R[q.id] || []).filter(function (t) { return now - t < 1000; }); if (r.length >= 5) return; r.push(now);
    var T = S.T, o = S.others[q.id], lv = Math.max(0, Math.min(3, +q.lv || 0)), from = o ? new T.Vector3(o.g.position.x, 1.55, o.g.position.z) : null;
    if (q.it) { var it = itemMesh(String(q.it)); if (!it) return; var to = itemPos(it); beam(from || to.clone().add(new T.Vector3(0, 9, 0)), to, lv, 900); (S.zapAt = S.zapAt || {})[q.it] = now; return; }
    if (!from) return;
    if (q.to === S.myId) { beam(from, S.cam.position.clone().add(new T.Vector3(0, -0.2, 0)), lv, 420); gotHit(q.n); return; }
    var t2 = q.to && S.others[q.to]; if (t2) { var p = new T.Vector3(t2.g.position.x, 1.45, t2.g.position.z); beam(from, p, lv, 420); hitSpark(p); t2.hitAt = performance.now(); return; }
    if (isFinite(q.ex) && isFinite(q.ez)) beam(from, new T.Vector3(+q.ex, isFinite(q.ey) ? +q.ey : 1.5, +q.ez), lv, 420);
  }
  function gotHit(name) {
    if (S.shield) { hitSpark(S.cam.position.clone().add(new S.T.Vector3(0, -0.3, -0.6))); return; }
    var calm = false; try { calm = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}
    S.shake = { t0: performance.now(), dur: 520, amp: calm ? 0 : 0.14 };
    var hf = S.el.querySelector('#fe-hit'); if (hf) { hf.style.transition = 'none'; hf.style.opacity = '1'; setTimeout(function () { hf.style.transition = 'opacity .45s'; hf.style.opacity = '0'; }, 60); }
    var now = Date.now(); if (now - (S._hitToast || 0) > 3000) { S._hitToast = now; toast('⚡ ' + String(name || 'A visitor').replace(/[<>&"'`]/g, '').slice(0, 24) + ' zapped you! (🛡️ blocks zaps)', 'info'); }
  }
  function tickLasers() { if (!S.lasers || !S.lasers.length) return; var now = performance.now();
    S.lasers = S.lasers.filter(function (z) { var k = (now - z.t0) / z.life; if (k >= 1) { S.sc.remove(z.m); if (z.m.geometry) z.m.geometry.dispose(); z.m.material.dispose(); return false; } z.m.material.opacity = (z.o0 || 1) * (1 - k * k); if (z.grow) z.m.scale.setScalar(0.6 + k * 1.4); return true; }); }
  /** 🛸 saucer upgrades in the alien designer */
  function ufoPanel(el, rebuild) {
    if (!el) return; var U = S.ufo || { engine: 0, laser: 0, hull: UFO_HULLS[0] };
    var draw = function (costs) { var E = costs.engine, Lz = costs.laser;
      el.innerHTML = '<div style="font-weight:800;font-size:12px;color:#ffd86b">🛸 Your saucer</div>'
        + '<div style="font-size:12px;color:#ccc;margin:2px 0 4px">Engine level ' + U.engine + '/5 (fly ' + Math.round(U.engine * 18) + '% faster) · Laser level ' + U.laser + '/3 (fires when you bid) — looks and speed only; bidding is the same for everyone.</div>'
        + UFO_HULLS.map(function (h) { return '<span class="sw" data-hull="' + h + '" style="background:' + h + '"' + (h === U.hull ? ' class="sw on"' : '') + '></span>'; }).join('')
        + (me() ? '<button class="fb alt" data-up="engine"' + (U.engine >= E.length ? ' disabled' : '') + '>🚀 Engine → level ' + Math.min(5, U.engine + 1) + (U.engine < E.length ? ' · 💰' + fmt(E[U.engine]) : ' (max)') + '</button>'
          + '<button class="fb alt" data-up="laser"' + (U.laser >= Lz.length ? ' disabled' : '') + '>🔫 Laser cannons → level ' + Math.min(3, U.laser + 1) + (U.laser < Lz.length ? ' · 💰' + fmt(Lz[U.laser]) : ' (max)') + '</button>' : '');
      el.querySelectorAll('[data-hull]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-hull') === U.hull); b.onclick = function () { var h = b.getAttribute('data-hull'); if (h === U.hull || !me()) return; if (!confirm('Repaint your saucer for 💰' + costs.hullGold + ' gold?')) return;
        api().post('/festival/ufo', { userId: me().userId, part: 'hull', color: h }).then(function (r) { U = S.ufo = r.ufo; toast(r.message, 'success'); draw(costs); rebuild(); send(true); }).catch(function (e) { toast(e.message, 'error'); }); }; });
      el.querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { b.disabled = true; api().post('/festival/ufo', { userId: me().userId, part: b.getAttribute('data-up') }).then(function (r) { U = S.ufo = r.ufo; toast(r.message, 'success'); draw(costs); }).catch(function (e) { b.disabled = false; toast(e.message, 'error'); }); }; });
    };
    var def = { engine: [1500, 4000, 9000, 18000, 36000], laser: [1200, 6000, 20000], hullGold: 500 };
    if (api() && me()) api().get('/festival/ufo?userId=' + encodeURIComponent(me().userId)).then(function (r) { U = S.ufo = r.ufo || U; draw(r.costs || def); }).catch(function () { draw(def); }); else draw(def);
  }

  function tick(t, dt) {
    S.windU.value = t / 1000;
    var m = S.me, K = S.keys, fw = (K.w || K.arrowup ? 1 : 0) - (K.s || K.arrowdown ? 1 : 0) - S.joy.y, st = (K.d ? 1 : 0) - (K.a ? 1 : 0) + S.joy.x;
    if (K.arrowleft || K.q) m.yaw -= dt * 1.8; if (K.arrowright || K.e) m.yaw += dt * 1.8;
    if (!S.over) {
      var bm = 1; try { var cu = w.__tmCampUpgrades; if (cu && cu.boots > 1) bm = 1 + (cu.boots - 1) * 0.18; } catch (_) {}   // General Store boots work here too
      var sp = (K.shift ? 7.5 : 4.4) * bm * (1 + ((S.ufo && S.ufo.engine) || 0) * 0.18) * dt, l = Math.hypot(fw, st); if (l > 1) { fw /= l; st /= l; }
      var mx = (Math.sin(m.yaw) * fw + Math.cos(m.yaw) * st) * sp, mz = (-Math.cos(m.yaw) * fw + Math.sin(m.yaw) * st) * sp, B = S.bounds;
      var free = function (x, z) { if (x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1) return false; return !S.obstacles.some(function (o) { return x > o[0] - 0.25 && x < o[2] + 0.25 && z > o[1] - 0.25 && z < o[3] + 0.25; }); };
      if (free(m.x + mx, m.z)) m.x += mx; if (free(m.x, m.z + mz)) m.z += mz;
      var bob = 0;   // you hover in your saucer — no footstep bob
      var eye = 1.78 + Math.sin(t / 620) * 0.03; S.cam.position.set(m.x, eye + bob, m.z); S.cam.lookAt(m.x + Math.sin(m.yaw) * Math.cos(m.pitch), eye + bob + Math.sin(m.pitch), m.z - Math.cos(m.yaw) * Math.cos(m.pitch));
      if (S.shake) { var sk = (performance.now() - S.shake.t0) / S.shake.dur; if (sk >= 1) S.shake = null; else { var amp = S.shake.amp * (1 - sk); S.cam.position.x += (Math.random() - 0.5) * 2 * amp; S.cam.position.y += (Math.random() - 0.5) * 2 * amp; S.cam.rotation.z += (Math.random() - 0.5) * amp * 0.9; } }
      if (m.z > 9.4 && fw > 0.3 && !S._leaving) { S._leaving = true; toast('You left the festival', 'info'); setTimeout(close, 200); return; }
    } else { var C = S.cam_, cxm = (S.bounds.x0 + S.bounds.x1) / 2, czm = (S.bounds.z0 + S.bounds.z1) / 2; S.cam.position.set(cxm + Math.sin(C.yaw) * Math.cos(C.pitch) * C.dist, Math.sin(C.pitch) * C.dist, czm + Math.cos(C.yaw) * Math.cos(C.pitch) * C.dist); S.cam.lookAt(cxm, 0, czm); }
    if (S.FX) { if (S.over) S.FX.follow((S.bounds.x0 + S.bounds.x1) / 2, Math.max(S.bounds.z0 + 20, -20)); else S.FX.follow(m.x + Math.sin(m.yaw) * 10, m.z - Math.cos(m.yaw) * 10); }
    // items spin, vendors wave and look around, trees sway, festival-goers stroll
    Object.keys(S.others).forEach(function (id) { var o = S.others[id]; if (!o.hitAt) return; var hk = (performance.now() - o.hitAt) / 450; if (hk >= 1) { o.hitAt = 0; o.g.rotation.z = 0; } else o.g.rotation.z = Math.sin(hk * 30) * 0.18 * (1 - hk); });
    S.tents.forEach(function (tn) { (tn.slots || []).forEach(function (sl) { if (sl.pop && sl.it) { var k = Math.min(1, (performance.now() - sl.pop) / 600); sl.it.scale.setScalar(0.01 + 0.99 * (1 - Math.pow(1 - k, 3))); if (k >= 1) sl.pop = 0; } }); });
    S.tents.forEach(function (tn) { tn.items.forEach(function (it) { if (it.userData.spin) { it.userData.spin.rotation.y += dt * 1.2; it.userData.spin.position.y = 0.28 + Math.sin(t / 500 + it.position.z) * 0.03; } });
      var k = tn.keeper; if (k) { var near = Math.hypot(tn.f.x - m.x, tn.f.z - m.z) < 14, live = tn.block && tn.block.visible; if (k.userData.head) k.userData.head.rotation.y = Math.sin(t / 1600 + tn.f.z) * 0.5;
        k.userData.hover = live ? 0.62 + 0.5 : 0.62; animAlien(k, t, live ? 'gavel' : near ? 'wave' : 'rest'); } });
    if (t - (S._aucT || 0) > 250) { S._aucT = t; aucTick(); }
    tickLasers(t);
    S.wander.forEach(function (q) {
      if (q.g && q.wait > 0) animAlien(q.g, t, 'rest');
      if (q.tree) { q.tree.rotation.z = Math.sin(t / 1300 + q.ph) * 0.03; q.tree.rotation.x = Math.sin(t / 1700 + q.ph) * 0.02; return; }
      if (q.wait > 0) { q.wait -= dt; return; } var g = q.g, dz = q.tz - g.position.z;
      if (Math.abs(dz) < 0.3) { q.tz = S.bounds.z0 + 6 + Math.random() * (S.bounds.z1 - S.bounds.z0 - 14); q.wait = 1 + Math.random() * 4; return; }
      g.position.z += Math.sign(dz) * q.sp * dt; g.position.x = q.sx + Math.sin(g.position.z * 0.35 + q.sp * 9) * 1.1; g.rotation.y = dz > 0 ? 0 : Math.PI; animAlien(g, t, 'rest', { x: Math.cos(g.position.z * 0.35 + q.sp * 9) * 0.35 * q.sp, z: q.sp }); });
    var now = Date.now();
    Object.keys(S.others).forEach(function (id) { var o = S.others[id]; if (now - (o.seen || now) > 12000) { S.sc.remove(o.g); delete S.others[id]; hud(); return; }
      var vx = (o.x - o.g.position.x), vz = (o.z - o.g.position.z); o.g.position.x += vx * Math.min(1, dt * 6); o.g.position.z += vz * Math.min(1, dt * 6); o.g.rotation.y = -o.yaw + Math.PI; animAlien(o.g, t, 'rest', { x: vx, z: vz }); });
    send(false);
  }

  w.TMFestival = { open: open, close: close, _walk: function (i) { if (S && S.tents[i]) { walkTo(S.tents[i]); fillTables(S.T, S.tents[i]); return true; } return false; }, _zap: function (q) { if (!S || !S.T) return false; if (q.toMe) { S.myId = S.myId || 'me-test'; q.to = S.myId; } if (q.firstItem) { var f0 = null; S.tents.forEach(function (tn) { if (!f0 && tn.items[0]) f0 = tn.items[0].userData.L.id; }); q.it = f0; } gotZap(q); return { shake: !!S.shake, lasers: (S.lasers || []).length }; }, _shoot: function () { if (!S) return 0; S._shot = 0; var n0 = (S.lasers || []).length; shoot(); return (S.lasers || []).length - n0; }, _fake: function (id, x, z) { var T = S && S.T; if (!T) return false; var g = alien(T, randAlien(hash(id)), 1, {}); g.position.set(x, 0, z); S.sc.add(g); S.others[id] = { g: g, x: x, z: z, yaw: 0, key: 'x' }; return true; }, _bidView: function () { if (!S || !S.T || !S.tents[0]) return false; var tn = S.tents[0]; walkTo(tn); fillTables(S.T, tn); var it = tn.items[2] || tn.items[0]; if (!it) return false; var p = itemPos(it), m = S.me; S.me.yaw = Math.atan2(p.x - m.x, -(p.z - m.z)); var px = m.x + Math.sin(m.yaw) * 1.5 + Math.cos(m.yaw) * 1.6, pz = m.z - Math.cos(m.yaw) * 1.5 + Math.sin(m.yaw) * 1.6; if (S.others['peer-2']) S.sc.remove(S.others['peer-2'].g); var g = alien(S.T, randAlien(7), 1, {}); g.position.set(px, 0, pz); S.sc.add(g); S.others['peer-2'] = { g: g, x: px, z: pz, yaw: 0, key: 'y' }; return it.userData.L.id; }, _me: function () { return S ? { x: S.me.x, z: S.me.z, yaw: S.me.yaw } : null; }, _lasers: function () { return S && S.lasers ? S.lasers.map(function (z) { return { p: z.m.position.toArray().map(function (v) { return Math.round(v * 10) / 10; }), o: Math.round(z.m.material.opacity * 100) / 100, s: z.m.scale.x, par: !!z.m.parent, len: z.m.geometry && z.m.geometry.parameters ? z.m.geometry.parameters.height : null }; }) : []; }, _cam: function () { return S ? S.cam.position.toArray() : null; }, _screen: function (i, sc) { if (!S || !S.tents[i]) return null; if (sc && sc.fakeAuction) { var it0 = S.tents[i].lot.shop.items[0]; if (it0) it0.auction = { mode: 'custom', startUsd: 20, topUsd: 35, topName: 'Bob', bids: 3, endsAt: new Date(Date.now() + 95000).toISOString() }; } if (sc) { S.tents[i].lot.shop.screen = sc; S.tents[i].screen.key = ''; drawScreen(S.T, S.tents[i]); } var L = S.el.querySelector('#fe-c3d'), fr = S.el.querySelector('#fe-vfr'); return { has: !!S.tents[i].screen, key: S.tents[i].screen.key, video: L.style.display === 'block', src: fr.getAttribute('data-src') || '', bar: S.el.querySelector('#fe-vbar').style.display === 'block' ? S.el.querySelector('#fe-vbar').textContent : '' }; }, _faceScreen: function (i) { var L0 = S && S.tents[i]; if (!L0) return false; var p = toWorld(L0.f, 0, -L0.depth + 2.6), q = new S.T.Vector3(); L0.screen.anchor.getWorldPosition(q); S.me.x = p[0]; S.me.z = p[1]; S.me.yaw = Math.atan2(q.x - p[0], -(q.z - p[1])); S.me.pitch = 0.12; return true; }, _tour: function (i) { tour(i || 0); return !!S.el.querySelector('#fe-card [data-n]'); }, _owner: function (i) { if (!S || !S.tents[i]) return false; ownerPanel(S.tents[i]); return !!S.el.querySelector('#op-piece'); }, _chat: function (list) { chatAdd(list); return S.el.querySelector('#fe-chatlog').children.length; }, _bubble: function (id) { var o = S && S.others[id]; return !!(o && o.bub); }, _visitor: function (id) { visitorCard(id); return !!S.el.querySelector('[data-of]'); }, _trades: function () { tradesCard(); return true; }, _tentAt: function () { var t = tentAt(S.me.x, S.me.z); return t ? t.lot.id : null; }, _slow: function (k) { if (S) S.slowFx = k; return !!S; }, _tick: function () { if (!S) return false; tableTick(S.T); return true; }, _age: function (i, ms) { if (!S || !S.tents[i]) return false; (S.tents[i].slots || []).forEach(function (sl) { sl.picAt -= ms; sl.until -= ms; }); return true; }, _rotate: function (i) { return S && S.tents[i] ? rotateTent(S.T, S.tents[i]) : 0; }, _stats: function () { return S ? S.tents.map(function (t) { return { lot: t.lot.id, shop: t.lot.shop && t.lot.shop.shopName, items: (t.lot.shop && t.lot.shop.items || []).length, slots: (t.slots || []).length, drawn: t.items.length, loaded: !!t.loaded, pool: (t.lot.shop && t.lot.shop.pool || []).length, rotations: t.rotations || 0, onTable: (t.slots || []).map(function (sl) { return sl.L.id; }), pics: (t.slots || []).map(function (sl) { return (sl.pics || []).length; }), picIdx: (t.slots || []).map(function (sl) { return sl.pi || 0; }), swaps: t.swaps || 0 }; }) : null; }, _tentCard: function (i) { if (S && S.tents[i]) tentCard(S.tents[i].lot); }, _alien: function () { if (S && S.T) alienCard(); }, _lotCard: function (i) { if (S && S.lots[i]) lotCard(S.lots[i].lot); } };
})(window, document);
