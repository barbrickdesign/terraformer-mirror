/* ─────────────────────────────────────────────────────────────────────────────
   tm-listing-kit.js — list specimens fast (Ryan 2026-10-21)
   Shared by Admin → Mineral Shop (admin-shop.js) and vendors' "My vendor shop" (tm-vendors-me.js).
     • TYPES — what kind of piece it is (on-matrix cluster, single point, cut gem, gem rough …)
     • weight in grams OR carats (1 ct = 0.2 g) and size in mm OR inches (1 in = 25.4 mm), converted live;
       listings always show both
     • recent listings of the chosen type → clone one in a tap
     • 📸 photo station: a full-screen camera that walks front → back → scale → UV → extras, one tap per shot,
       remembering your zoom / torch / grid between sessions; or drop many files at once and they fill the
       slots in order. Photos are resized in the browser (≤1600 px JPEG, camera GPS stripped).
   API: TMListKit.{ TYPES, typeName, weightUI, dimsUI, fmtWeight, fmtDims, recentSelect, photoStation, shrink, css }
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMListKit) return;
  var CT = 0.2, IN = 25.4;
  var TYPES = [
    ['cluster_matrix', 'On-matrix cluster'], ['point_cluster', 'Cluster of points'], ['single_point', 'Single crystal point'], ['floater', 'Floater (doubly terminated)'],
    ['twin', 'Twinned crystal'], ['phantom', 'Phantom'], ['scepter', 'Scepter'], ['cube', 'Cube / octahedron'], ['druzy', 'Druzy / geode / vug'],
    ['slab', 'Slab / polished face'], ['tumbled', 'Tumbled / polished stone'], ['rough', 'Gem rough'], ['cut', 'Cut gem (faceted)'], ['cab', 'Cabochon'],
    ['jewelry', 'Jewelry'], ['fossil', 'Fossil'], ['meteorite', 'Meteorite'], ['other', 'Other']];
  var GEMMY = { rough: 1, cut: 1, cab: 1, jewelry: 1 };
  function typeName(id) { var t = TYPES.find(function (x) { return x[0] === id; }); return t ? t[1] : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function r(v, n) { var p = Math.pow(10, n == null ? 2 : n); return Math.round(v * p) / p; }
  function pref(k, v) { try { if (v === undefined) return localStorage.getItem('tmlk:' + k); localStorage.setItem('tmlk:' + k, v); } catch (_) { return null; } }

  /** "12.4 g (62 ct)" — carats first for gems */
  function fmtWeight(g, ct, gemFirst) {
    g = Number(g) || (Number(ct) ? Number(ct) * CT : 0); ct = Number(ct) || (g ? g / CT : 0); if (!g) return '';
    var gs = (g < 10 ? r(g, 2) : r(g, 1)) + ' g', cs = (ct < 100 ? r(ct, 2) : Math.round(ct)).toLocaleString() + ' ct';
    return gemFirst ? cs + ' (' + gs + ')' : gs + ' (' + cs + ')';
  }
  /** "85 × 62 × 40 mm (3.35 × 2.44 × 1.57 in)" */
  function fmtDims(D) {
    if (!D) return ''; var a = [D.l, D.w, D.h].map(Number).filter(function (x) { return x > 0; }); if (!a.length) return '';
    return a.map(function (x) { return r(x, 1); }).join(' × ') + ' mm (' + a.map(function (x) { return r(x / IN, 2); }).join(' × ') + ' in)';
  }

  var CSS = '.tmlk-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.tmlk-row input{width:84px}.tmlk-u{display:inline-flex;border:1px solid rgba(255,216,107,.45);border-radius:8px;overflow:hidden}.tmlk-u button{border:0;background:transparent;color:#ccc;padding:6px 9px;font-weight:700;cursor:pointer;font-size:12px}.tmlk-u button.on{background:#ffd86b;color:#1a1200}'
    + '.tmlk-conv{font-size:11.5px;color:#9be29b;min-height:15px}'
    + '#tmlk-cam{position:fixed;inset:0;z-index:2100000;background:#000;color:#fff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;touch-action:manipulation}'
    + '#tmlk-cam video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000}'
    + '#tmlk-cam .ov{position:absolute;inset:0;pointer-events:none}#tmlk-cam .top,#tmlk-cam .bot{position:relative;z-index:2;display:flex;gap:8px;align-items:center;padding:10px;padding-top:max(10px,env(safe-area-inset-top));background:linear-gradient(rgba(0,0,0,.7),transparent)}'
    + '#tmlk-cam .bot{margin-top:auto;flex-direction:column;align-items:stretch;padding-bottom:max(12px,env(safe-area-inset-bottom));background:linear-gradient(transparent,rgba(0,0,0,.85))}'
    + '#tmlk-cam .cb{min-height:44px;min-width:44px;border-radius:12px;border:1px solid rgba(255,216,107,.6);background:rgba(20,14,30,.75);color:#fff;font-weight:800;padding:0 12px;cursor:pointer}'
    + '#tmlk-cam .cb.on{background:#ffd86b;color:#1a1200}#tmlk-cam .shut{width:78px;height:78px;border-radius:50%;border:5px solid #fff;background:#ffd86b;cursor:pointer;box-shadow:0 0 0 3px rgba(0,0,0,.4)}'
    + '#tmlk-cam .strip{display:flex;gap:6px;overflow-x:auto;justify-content:center}#tmlk-cam .sl{flex:none;width:62px;text-align:center;font-size:10.5px;cursor:pointer}#tmlk-cam .sl div{width:58px;height:58px;border-radius:10px;border:2px solid rgba(255,255,255,.3);background:#222 center/cover;margin:0 auto 2px}#tmlk-cam .sl.cur div{border-color:#ffd86b;box-shadow:0 0 10px #ffd86b}#tmlk-cam .sl.has div{border-color:#7cff9b}'
    + '#tmlk-cam .flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .25s}';
  function css() { if (d.getElementById('tmlk-css')) return; var s = d.createElement('style'); s.id = 'tmlk-css'; s.textContent = CSS; d.head.appendChild(s); }

  /** weight input with a g / ct switch and a live conversion. init: { g, ct, unit }  → { get(): {weightG, weightCt, unit} } */
  function weightUI(host, init, cls) {
    css(); init = init || {}; var unit = init.unit || (init.ct && !init.g ? 'ct' : pref('wu') || 'g');
    var val = unit === 'ct' ? (init.ct || (init.g ? r(init.g / CT, 2) : '')) : (init.g || (init.ct ? r(init.ct * CT, 3) : ''));
    host.innerHTML = '<div class="tmlk-row"><input type="number" step="any" min="0" class="' + (cls || '') + '" placeholder="' + (unit === 'ct' ? '12.5' : '324') + '" value="' + esc(val) + '"><span class="tmlk-u"><button type="button" data-u="g">g</button><button type="button" data-u="ct">ct</button></span></div><div class="tmlk-conv"></div>';
    var inp = host.querySelector('input'), conv = host.querySelector('.tmlk-conv');
    function paint() { host.querySelectorAll('[data-u]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-u') === unit); }); var v = Number(inp.value) || 0;
      conv.textContent = v ? (unit === 'ct' ? '= ' + r(v * CT, 3) + ' g' : '= ' + r(v / CT, 2) + ' ct') : ''; }
    host.querySelectorAll('[data-u]').forEach(function (b) { b.onclick = function () { var nu = b.getAttribute('data-u'); if (nu === unit) return; var v = Number(inp.value) || 0;
      if (v) inp.value = nu === 'ct' ? r(v / CT, 2) : r(v * CT, 3); unit = nu; pref('wu', unit); paint(); }; });
    inp.oninput = paint; paint();
    return { get: function () { var v = Number(inp.value) || 0; if (!v) return { weightG: '', weightCt: '', unit: unit }; return unit === 'ct' ? { weightG: r(v * CT, 3), weightCt: r(v, 2), unit: 'ct' } : { weightG: r(v, 3), weightCt: r(v / CT, 2), unit: 'g' }; },
      set: function (g, ct) { inp.value = unit === 'ct' ? (ct || (g ? r(g / CT, 2) : '')) : (g || (ct ? r(ct * CT, 3) : '')); paint(); }, input: inp };
  }
  /** L × W × H with an mm / in switch and a live conversion. init: { l, w, h } in mm → { get(): {l,w,h (mm), text} } */
  function dimsUI(host, init, cls) {
    css(); init = init || {}; var unit = pref('du') || 'mm', f = unit === 'in' ? 1 / IN : 1;
    var cell = function (k, ph) { var v = Number(init[k]) || 0; return '<input type="number" step="any" min="0" data-d="' + k + '" class="' + (cls || '') + '" placeholder="' + ph + '" value="' + (v ? r(v * f, unit === 'in' ? 2 : 1) : '') + '" style="width:72px">'; };
    host.innerHTML = '<div class="tmlk-row">' + cell('l', 'L') + '×' + cell('w', 'W') + '×' + cell('h', 'H') + '<span class="tmlk-u"><button type="button" data-u="mm">mm</button><button type="button" data-u="in">in</button></span></div><div class="tmlk-conv"></div>';
    var conv = host.querySelector('.tmlk-conv');
    function mm() { var o = {}; host.querySelectorAll('[data-d]').forEach(function (i) { var v = Number(i.value) || 0; o[i.getAttribute('data-d')] = v ? r(unit === 'in' ? v * IN : v, 1) : 0; }); return o; }
    function paint() { host.querySelectorAll('[data-u]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-u') === unit); }); conv.textContent = fmtDims(mm()); }
    host.querySelectorAll('[data-u]').forEach(function (b) { b.onclick = function () { var nu = b.getAttribute('data-u'); if (nu === unit) return; var cur = mm(); unit = nu; pref('du', unit);
      host.querySelectorAll('[data-d]').forEach(function (i) { var v = cur[i.getAttribute('data-d')]; i.value = v ? (unit === 'in' ? r(v / IN, 2) : r(v, 1)) : ''; }); paint(); }; });
    host.querySelectorAll('[data-d]').forEach(function (i) { i.oninput = paint; }); paint();
    return { get: function () { var o = mm(); o.text = fmtDims(o); return o; }, set: function (D) { D = D || {}; host.querySelectorAll('[data-d]').forEach(function (i) { var v = Number(D[i.getAttribute('data-d')]) || 0; i.value = v ? (unit === 'in' ? r(v / IN, 2) : r(v, 1)) : ''; }); paint(); } };
  }
  /** a <select> of the most recent listings of one type (newest first) → onPick(listing) */
  function recentSelect(sel, list, type, label, onPick) {
    var L = (list || []).filter(function (x) { return !type || (x.form || x.type) === type; }).sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); }).slice(0, 25);
    sel.innerHTML = '<option value="">' + (L.length ? '⧉ Clone a recent ' + esc(type ? typeName(type).toLowerCase() : 'listing') + '… (' + L.length + ')' : 'No earlier ' + esc(type ? typeName(type).toLowerCase() : 'listings') + ' yet') + '</option>'
      + L.map(function (x, i) { return '<option value="' + i + '">' + esc(label(x)) + '</option>'; }).join('');
    sel.disabled = !L.length; sel.onchange = function () { var x = L[+sel.value]; if (x) onPick(x); sel.value = ''; };
  }
  /** resize a photo / canvas in the browser → JPEG data URL (≤ max px), strips camera metadata */
  function shrink(src, max, q) {
    max = max || 1600; q = q || 0.86;
    return new Promise(function (res, rej) {
      var draw = function (img, iw, ih, done) { var s = Math.min(1, max / Math.max(iw, ih)), c = d.createElement('canvas'); c.width = Math.round(iw * s); c.height = Math.round(ih * s);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); if (done) done();
        var out = c.toDataURL('image/jpeg', q); if (out.length > 1500000) out = c.toDataURL('image/jpeg', 0.7); res(out); };
      if (src instanceof HTMLCanvasElement) return draw(src, src.width, src.height);
      var img = new Image(), url = URL.createObjectURL(src);
      img.onload = function () { draw(img, img.width, img.height, function () { URL.revokeObjectURL(url); }); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That file is not an image this browser can read (try JPEG or PNG).')); };
      img.src = url;
    });
  }

  /** 📸 the photo station. slots: [[key,label],…]; have: {key:url} already set. → Promise<{key: dataUrl}> (only new shots) */
  function photoStation(slots, have, opts) {
    css(); opts = opts || {}; have = have || {};
    return new Promise(function (resolve) {
      var shots = {}, cur = Math.max(0, slots.findIndex(function (s) { return !have[s[0]]; })), stream = null, track = null, zoom = Number(pref('zoom')) || 0, torch = pref('torch') === '1', grid = pref('grid') !== '0';
      var el = d.createElement('div'); el.id = 'tmlk-cam';
      el.innerHTML = '<video playsinline autoplay muted></video><canvas class="ov"></canvas><div class="flash"></div>'
        + '<div class="top"><b style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">📸 ' + esc(opts.title || 'Photo station') + '</b>'
        + '<button class="cb" data-a="grid">▦</button><button class="cb" data-a="torch" title="Torch / light">🔦</button><label class="cb" style="display:flex;align-items:center;gap:4px">📁<input type="file" accept="image/*" multiple style="display:none"></label><button class="cb on" data-a="done">✓ Done</button></div>'
        + '<div class="bot"><div style="display:flex;align-items:center;gap:10px;justify-content:center;margin-bottom:8px"><span id="tmlk-lab" style="font-weight:900;font-size:16px;text-shadow:0 1px 4px #000"></span></div>'
        + '<div style="display:flex;align-items:center;justify-content:center;gap:18px;margin-bottom:10px"><button class="cb" data-a="skip">Skip ›</button><button class="shut" data-a="shoot" aria-label="Take photo"></button><span id="tmlk-zw" style="display:none;align-items:center;gap:4px">🔍<input id="tmlk-z" type="range" min="1" max="1" step="0.1" style="width:110px"></span></div>'
        + '<div class="strip"></div><div id="tmlk-msg" style="text-align:center;font-size:12px;color:#ccc;margin-top:6px"></div></div>';
      d.body.appendChild(el);
      var video = el.querySelector('video'), ov = el.querySelector('.ov'), msg = el.querySelector('#tmlk-msg');
      function strip() {
        el.querySelector('.strip').innerHTML = slots.map(function (s, i) { var u = shots[s[0]] || have[s[0]]; return '<div class="sl' + (i === cur ? ' cur' : '') + (u ? ' has' : '') + '" data-i="' + i + '"><div style="' + (u ? 'background-image:url(\'' + u + '\')' : '') + '"></div>' + esc(s[1].replace(' *', '')) + '</div>'; }).join('');
        el.querySelectorAll('.sl').forEach(function (x) { x.onclick = function () { cur = +x.getAttribute('data-i'); strip(); }; });
        el.querySelector('#tmlk-lab').textContent = cur < slots.length ? (cur + 1) + '/' + slots.length + ' · ' + slots[cur][1].replace(' *', '') : 'All set — tap ✓ Done';
      }
      function drawOv() { var W = ov.clientWidth, H = ov.clientHeight; ov.width = W; ov.height = H; var c = ov.getContext('2d'); c.clearRect(0, 0, W, H); if (!grid) return;
        c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1; for (var k = 1; k < 3; k++) { c.beginPath(); c.moveTo(W * k / 3, 0); c.lineTo(W * k / 3, H); c.stroke(); c.beginPath(); c.moveTo(0, H * k / 3); c.lineTo(W, H * k / 3); c.stroke(); }
        var s = Math.min(W, H) * 0.12; c.strokeStyle = 'rgba(255,216,107,.8)'; c.beginPath(); c.moveTo(W / 2 - s, H / 2); c.lineTo(W / 2 + s, H / 2); c.moveTo(W / 2, H / 2 - s); c.lineTo(W / 2, H / 2 + s); c.stroke(); }
      function advance() { for (var j = cur + 1; j < slots.length; j++) if (!shots[slots[j][0]] && !have[slots[j][0]]) { cur = j; strip(); return; } cur = slots.length; strip(); }
      function put(key, url) { shots[key] = url; }
      function shoot() {
        if (cur >= slots.length) return; if (!stream || !video.videoWidth) { msg.textContent = 'No camera — use 📁 to pick photos.'; return; }
        var c = d.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0);
        var fl = el.querySelector('.flash'); fl.style.opacity = '0.8'; setTimeout(function () { fl.style.opacity = '0'; }, 120); try { navigator.vibrate && navigator.vibrate(20); } catch (_) {}
        var key = slots[cur][0]; shrink(c).then(function (u) { put(key, u); strip(); }); advance();
      }
      function stop() { try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {} w.removeEventListener('keydown', kd); el.remove(); }
      function done() { stop(); resolve(shots); }
      function kd(e) { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); shoot(); } else if (e.key === 'Escape') done(); else if (e.key === 'ArrowRight') { cur = Math.min(slots.length - 1, cur + 1); strip(); } else if (e.key === 'ArrowLeft') { cur = Math.max(0, cur - 1); strip(); } }
      w.addEventListener('keydown', kd);
      el.querySelector('[data-a="shoot"]').onclick = shoot; video.onclick = shoot;
      el.querySelector('[data-a="skip"]').onclick = advance; el.querySelector('[data-a="done"]').onclick = done;
      el.querySelector('[data-a="grid"]').onclick = function () { grid = !grid; pref('grid', grid ? '1' : '0'); this.classList.toggle('on', grid); drawOv(); };
      el.querySelector('[data-a="grid"]').classList.toggle('on', grid);
      var tb = el.querySelector('[data-a="torch"]'); tb.onclick = function () { torch = !torch; pref('torch', torch ? '1' : '0'); tb.classList.toggle('on', torch); applyTrack(); };
      el.querySelector('input[type=file]').onchange = function () {   // many files at once → the empty slots, in order
        var F = Array.prototype.slice.call(this.files || []); if (!F.length) return; msg.textContent = 'Adding ' + F.length + ' photo' + (F.length > 1 ? 's' : '') + '…';
        var keys = slots.map(function (s) { return s[0]; }), start = cur < slots.length ? cur : 0, order = keys.slice(start).concat(keys.slice(0, start)).filter(function (k) { return !shots[k]; });
        Promise.all(F.slice(0, order.length).map(function (f, i) { return shrink(f).then(function (u) { put(order[i], u); }); })).then(function () { msg.textContent = ''; cur = slots.length; strip(); advance(); }).catch(function (e) { msg.textContent = e.message; });
      };
      function applyTrack() { if (!track || !track.applyConstraints) return; var cap = track.getCapabilities ? track.getCapabilities() : {}, adv = {};
        if (cap.zoom && zoom) adv.zoom = Math.max(cap.zoom.min, Math.min(cap.zoom.max, zoom)); if (cap.torch) adv.torch = torch; if (cap.focusMode && cap.focusMode.indexOf('continuous') >= 0) adv.focusMode = 'continuous';
        track.applyConstraints({ advanced: [adv] }).catch(function () {}); }
      strip(); setTimeout(drawOv, 50); w.addEventListener('resize', drawOv, { once: true });
      if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { msg.textContent = 'This browser can\'t open the camera here — use 📁 to pick photos (you can select many at once).'; return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } }, audio: false }).then(function (st) {
        stream = st; video.srcObject = st; track = st.getVideoTracks()[0];
        var cap = track.getCapabilities ? track.getCapabilities() : {};
        if (cap.zoom) { var zr = el.querySelector('#tmlk-z'); el.querySelector('#tmlk-zw').style.display = 'inline-flex'; zr.min = cap.zoom.min; zr.max = cap.zoom.max; zr.step = cap.zoom.step || 0.1; zr.value = zoom || cap.zoom.min;
          zr.oninput = function () { zoom = Number(zr.value); pref('zoom', zoom); applyTrack(); }; }
        if (!cap.torch) tb.style.display = 'none'; tb.classList.toggle('on', torch);
        applyTrack(); msg.textContent = 'Tap the picture, the shutter or Space to shoot · it moves to the next shot by itself · your zoom and light are remembered';
      }).catch(function () { msg.textContent = 'Camera not available (permission or no camera) — use 📁 to pick photos; you can select many at once.'; });
    });
  }
  w.TMListKit = { TYPES: TYPES, GEMMY: GEMMY, typeName: typeName, weightUI: weightUI, dimsUI: dimsUI, fmtWeight: fmtWeight, fmtDims: fmtDims, recentSelect: recentSelect, photoStation: photoStation, shrink: shrink, css: css, CT: CT, IN: IN };
})(window, document);
