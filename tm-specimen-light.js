/* ─────────────────────────────────────────────────────────────────────────────
   💡 tm-specimen-light.js — the Specimen Lighting Studio (Ryan 2026-10-21)
   See a real specimen the way it looks under different lamps — before you buy it.
     • The listing photo becomes a 3D relief: brightness → height (blurred), so the light rakes across the surface
       and the highlights move as you drag the lamp around (bump + displacement on a finely divided surface).
     • Visible lamps by colour temperature (Kelvin → RGB white balance): candle 1900 K, incandescent 2700 K,
       warm LED 3000 K, halogen 3200 K, cool LED 5000 K, daylight 6500 K, overcast 7500 K.
     • Ultraviolet: longwave 365 nm, midwave 302 nm, shortwave 254 nm. If the vendor uploaded a real UV photo it is
       shown glowing; otherwise the fluorescence is SIMULATED from mineralogical data for the species (e.g. calcite
       red under SW, willemite green, fluorite blue, scheelite blue-white, hyalite opal green, sodalite orange) and the
       specimen's ✨ LW/SW-fluorescent attributes — always labelled "simulated".
   TMLight.open({ name, species, variety, photos: { front, back, scale, uv, … }, attributes: ['fluor_sw', …] })
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMLight) return;
  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', _thr = null;
  function loadThree() { if (w.THREE) return Promise.resolve(w.THREE); if (!_thr) _thr = new Promise(function (ok, no) { var s = d.createElement('script'); s.src = THREE_URL; s.onload = function () { ok(w.THREE); }; s.onerror = function () { _thr = null; no(new Error('3D engine could not load')); }; d.head.appendChild(s); }); return _thr; }
  function loadFX() { if (w.TMRealism) return Promise.resolve(w.TMRealism); return new Promise(function (ok) { var s = d.createElement('script'); s.src = './tm-realism.js?v=' + (w.CFG_BUILD || '1'); s.onload = function () { ok(w.TMRealism || null); }; s.onerror = function () { ok(null); }; d.head.appendChild(s); }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // visible lamps (colour temperature) and UV lamps
  var LAMPS = [
    { id: 'day', name: '☀️ Daylight', k: 6500, lux: 1.0 }, { id: 'overcast', name: '☁️ Overcast', k: 7500, lux: 0.85 }, { id: 'coolled', name: '💡 Cool LED', k: 5000, lux: 1.0 },
    { id: 'halogen', name: '🔦 Halogen', k: 3200, lux: 1.0 }, { id: 'warmled', name: '🏠 Warm LED', k: 3000, lux: 0.95 }, { id: 'incan', name: '🕯️ Incandescent', k: 2700, lux: 0.9 }, { id: 'candle', name: '🔥 Candle', k: 1900, lux: 0.55 },
    { id: 'lw', name: '🟣 Longwave UV 365 nm', uv: 'lw' }, { id: 'mw', name: '🟪 Midwave UV 302 nm', uv: 'mw' }, { id: 'sw', name: '🔵 Shortwave UV 254 nm', uv: 'sw' }];
  /** Kelvin → linear-ish RGB white balance (Tanner Helland's fit, normalised to 6500 K = white) */
  function kelvin(k) { var t = k / 100, r, g, b;
    if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; }
    else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); b = 255; }
    var c = function (v) { return Math.max(0, Math.min(255, v)) / 255; }, ref = [1, 0.9921, 0.9762];   // 6500 K ≈ (255, 253, 249)
    return [c(r) / ref[0], c(g) / ref[1], c(b) / ref[2]]; }
  // fluorescence by species — [longwave, midwave, shortwave] colours (null = inert); sources: standard mineralogy references
  var FLUOR = [
    [/calcite/i, ['#ff6a2a', '#ff5a24', '#ff3b1f']], [/fluorite/i, ['#4a6bff', '#5a62ff', '#6a5bff']], [/willemite/i, ['#2fd060', '#36ee5c', '#3dff5a']],
    [/scheelite/i, [null, '#b8ccff', '#a8c8ff']], [/hyalite|opal/i, ['#5cff6a', '#5cff6a', '#5cff6a']], [/autunite|uranin|uranium|meta-?autunite/i, ['#c8ff2a', '#c8ff2a', '#c8ff2a']],
    [/hackmanite|sodalite/i, ['#ff8a1e', '#ff8a1e', '#ff9a2e']], [/aragonite/i, ['#fff2a0', '#d8f0ff', '#a0e0ff']], [/ruby|corundum|sapphire/i, ['#ff2040', '#ff2a46', null]],
    [/diamond/i, ['#5a8aff', '#5a8aff', null]], [/hydrozincite/i, [null, '#b0d8ff', '#b0d8ff']], [/scapolite|wernerite/i, ['#ffe23a', '#ffd83a', '#ffcf3a']],
    [/amber/i, ['#6ab0ff', '#7ab8ff', '#7ab8ff']], [/benitoite/i, [null, '#4a7aff', '#4a7aff']], [/zircon/i, [null, '#ffe060', '#ffe060']],
    [/agate|chalcedony/i, [null, '#5aff7a', '#5aff7a']], [/esperite/i, [null, '#ffee30', '#ffee30']], [/wollastonite/i, ['#ffaa30', '#ffaa30', '#ffaa30']],
    [/apatite/i, ['#ffd84a', '#ffc84a', null]], [/halite/i, [null, '#ff7a3a', '#ff7a3a']], [/gypsum|selenite/i, ['#e8e0ff', '#e0e8ff', null]],
    [/tremolite|hardystonite/i, [null, '#6a8aff', '#6a8aff']], [/clinohedrite/i, [null, '#ffa040', '#ffa040']], [/powellite/i, [null, '#ffe08a', '#ffe08a']]];
  function fluorFor(o, mode) {
    var idx = { lw: 0, mw: 1, sw: 2 }[mode], hit = null;
    [o.species, o.variety, o.name].some(function (t) { if (!t) return false; hit = FLUOR.find(function (f) { return f[0].test(t); }) || null; return !!hit; });   // species first — a title like "Fluorite on calcite" must not win
    var c = hit ? hit[1][idx] : null, attrs = o.attributes || [];
    if (!c && ((mode === 'lw' && attrs.indexOf('fluor_lw') >= 0) || ((mode === 'sw' || mode === 'mw') && attrs.indexOf('fluor_sw') >= 0))) c = '#7cff9b';
    return c; }

  var S = null;
  function open(o) {
    o = o || {}; if (S) close();
    var P = o.photos || {}, slots = [['front', 'Front'], ['back', 'Back'], ['scale', 'Scale'], ['uv', 'UV photo'], ['extra1', 'Detail'], ['extra2', 'Detail 2'], ['extra3', 'Detail 3']].filter(function (s) { return P[s[0]]; });
    var el = d.createElement('div'); el.id = 'tml-root';
    el.style.cssText = 'position:fixed;inset:0;z-index:100900;background:#08060c;color:#fff;font-family:system-ui,sans-serif;touch-action:none';
    el.innerHTML = '<style>#tml-top{position:absolute;top:max(8px,env(safe-area-inset-top));left:8px;right:8px;display:flex;gap:8px;align-items:center;pointer-events:none}#tml-top b{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#ffd86b;text-shadow:0 1px 3px #000}'
      + '#tml-top button{pointer-events:auto;min-width:44px;min-height:44px;border-radius:12px;border:1px solid rgba(255,216,107,.6);background:rgba(30,18,40,.85);color:#fff;font-weight:800;cursor:pointer}'
      + '#tml-ctl{position:absolute;left:8px;right:8px;bottom:max(8px,env(safe-area-inset-bottom));background:rgba(16,10,24,.88);border:1px solid rgba(255,216,107,.35);border-radius:14px;padding:8px;max-height:46%;overflow:auto}'
      + '#tml-ctl .row{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;scrollbar-width:thin;scrollbar-color:#ffd86b55 transparent}#tml-ctl button{flex:none;min-height:40px;padding:6px 10px;border-radius:20px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#ddd;cursor:pointer;font-size:12.5px}#tml-ctl button.on{background:#ffd86b;color:#1a1200;border-color:#ffd86b;font-weight:800}'
      + '#tml-ctl label{font-size:11.5px;color:#bbb;display:flex;align-items:center;gap:6px}#tml-note{font-size:11.5px;color:#ccc;margin-top:4px}</style>'
      + '<canvas style="position:absolute;inset:0;width:100%;height:100%;display:block"></canvas>'
      + '<div id="tml-top"><b>💡 ' + esc(o.name || 'Specimen') + '</b><button id="tml-x" title="Close">✕</button></div>'
      + '<div id="tml-ctl"><div class="row" id="tml-lamps">' + LAMPS.map(function (l) { return '<button data-lamp="' + l.id + '">' + l.name + '</button>'; }).join('') + '</div>'
      + (slots.length > 1 ? '<div class="row" id="tml-photos" style="margin-top:4px">' + slots.map(function (s) { return '<button data-ph="' + s[0] + '">📷 ' + s[1] + '</button>'; }).join('') + '</div>' : '')
      + '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px"><label>Lamp brightness <input id="tml-int" type="range" min="0.2" max="2.5" step="0.05" value="1"></label><label>Relief <input id="tml-rel" type="range" min="0" max="0.25" step="0.005" value="0.08"></label><label><input id="tml-spin" type="checkbox"> Turn the lamp</label></div>'
      + '<div id="tml-note">Drag to move the lamp · pinch / wheel to zoom.</div></div>';
    d.body.appendChild(el);
    S = { el: el, o: o, P: P, lamp: 'day', photo: slots.length ? slots[0][0] : null, az: 0.7, el2: 0.65, zoom: 2.3 };
    el.querySelector('#tml-x').onclick = close;
    if (!slots.length) { el.querySelector('#tml-note').textContent = 'This listing has no photos yet — the studio needs at least a front photo.'; return; }
    Promise.all([loadThree(), loadFX()]).then(function (R) { if (S) build(R[0]); }).catch(function (e) { if (S) el.querySelector('#tml-note').textContent = 'The studio could not load: ' + (e && e.message || e); });
  }
  function close() { if (!S) return; var s = S; S = null; cancelAnimationFrame(s.raf); w.removeEventListener('resize', s.resize); try { s.R.dispose(); } catch (_) {} s.el.remove(); }

  /** photo → (texture canvas, height canvas): luminance, blurred, contrast-stretched */
  function prep(img) {
    var N = 512, s = Math.min(N / img.width, N / img.height), W = Math.max(8, Math.round(img.width * s)), H = Math.max(8, Math.round(img.height * s));
    var c = d.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H);
    var h = d.createElement('canvas'); h.width = W; h.height = H; var hx = h.getContext('2d'); hx.filter = 'blur(3px) grayscale(1) contrast(1.4)'; hx.drawImage(c, 0, 0);
    if (hx.filter === 'none' || !('filter' in hx)) { var id = x.getImageData(0, 0, W, H), q = id.data; for (var i = 0; i < q.length; i += 4) { var l = q[i] * 0.299 + q[i + 1] * 0.587 + q[i + 2] * 0.114; q[i] = q[i + 1] = q[i + 2] = l; } hx.putImageData(id, 0, 0); }
    return { tex: c, height: h, aspect: W / H };
  }
  function loadImg(u) { return new Promise(function (ok, no) { var im = new Image(); im.crossOrigin = 'anonymous'; im.onload = function () { ok(im); }; im.onerror = function () { no(new Error('The photo could not be loaded for 3D (the image host must allow it).')); }; im.src = u; }); }

  function build(T) {
    var cv = S.el.querySelector('canvas'), R = new T.WebGLRenderer({ canvas: cv, antialias: true }); R.setPixelRatio(Math.min(2, w.devicePixelRatio || 1)); S.R = R;
    R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.85;
    var sc = new T.Scene(); sc.background = new T.Color(0x07060a); S.sc = sc;
    var cam = new T.PerspectiveCamera(35, 1, 0.01, 50); S.cam = cam;
    var FX = w.TMRealism ? w.TMRealism.apply(T, R, sc, { sunDir: [0.3, 0.8, 0.5], sunIntensity: 0.0001, background: false }) : null;
    if (FX && FX.sun) { FX.sun.intensity = 0; FX.sun.castShadow = false; } R.toneMappingExposure = 0.85;
    sc.background = new T.Color(0x07060a);
    var amb = new T.HemisphereLight(0xffffff, 0x202028, 0.25); sc.add(amb); S.amb = amb;
    var key = new T.PointLight(0xffffff, 1.6, 0, 2); sc.add(key); S.key = key;
    var fill = new T.DirectionalLight(0xffffff, 0.25); fill.position.set(-1, 0.4, 1); sc.add(fill); S.fill = fill;
    var bulb = new T.Mesh(new T.SphereGeometry(0.03, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff })); sc.add(bulb); S.bulb = bulb;
    var U = { uTint: { value: new T.Vector3(1, 1, 1) }, uUV: { value: 0 }, uFluor: { value: new T.Color(0x000000) }, uFluorStr: { value: 0 }, uUvPhoto: { value: 0 } };
    var mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.0, envMapIntensity: 0.9 });
    mat.onBeforeCompile = function (sh) { Object.assign(sh.uniforms, U);
      sh.fragmentShader = 'uniform vec3 uTint; uniform float uUV; uniform vec3 uFluor; uniform float uFluorStr; uniform float uUvPhoto;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\n  vec3 tmBase = diffuseColor.rgb; float tmLum = dot(tmBase, vec3(0.299, 0.587, 0.114));\n'
          + '  if (uUV > 0.5) { if (uUvPhoto > 0.5) { diffuseColor.rgb = tmBase * 0.25; } else { diffuseColor.rgb = tmBase * 0.05 + vec3(0.025, 0.0, 0.06); } } else { diffuseColor.rgb = tmBase * uTint; }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (uUV > 0.5) { if (uUvPhoto > 0.5) totalEmissiveRadiance += tmBase * 0.85; else { float tmMask = smoothstep(0.18, 0.62, tmLum) * (0.88 + 0.12 * fract(sin(dot(floor(vUv * 700.0), vec2(12.9898, 78.233))) * 43758.5453)); totalEmissiveRadiance += uFluor * tmMask * uFluorStr; } }');
    };
    mat.customProgramCacheKey = function () { return 'tm-light-studio'; };
    S.mat = mat; S.U = U;
    var mesh = null, geo = null;
    function setPhoto(slot) {
      S.photo = slot; S.el.querySelectorAll('[data-ph]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-ph') === slot); });
      S.el.querySelector('#tml-note').textContent = 'Loading the photo…';
      loadImg(S.P[slot]).then(function (img) { if (!S) return; var pr = prep(img);
        var tex = new T.CanvasTexture(pr.tex); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8; var hm = new T.CanvasTexture(pr.height);
        if (mesh) { sc.remove(mesh); geo.dispose(); } var Wd = pr.aspect >= 1 ? 1 : pr.aspect, Ht = pr.aspect >= 1 ? 1 / pr.aspect : 1;
        geo = new T.PlaneGeometry(Wd, Ht, 320, Math.max(64, Math.round(320 * Ht / Wd)));
        if (mat.map) mat.map.dispose(); mat.map = tex; mat.displacementMap = hm; mat.bumpMap = hm; mat.bumpScale = 0.02; mat.displacementScale = +S.el.querySelector('#tml-rel').value; mat.displacementBias = -mat.displacementScale / 2; mat.needsUpdate = true;
        mesh = new T.Mesh(geo, mat); sc.add(mesh); S.mesh = mesh; setLamp(S.lamp); })
        .catch(function (e) { if (S) S.el.querySelector('#tml-note').textContent = e.message; });
    }
    function setLamp(id) {
      S.lamp = id; var L = LAMPS.find(function (x) { return x.id === id; }) || LAMPS[0], gain = +S.el.querySelector('#tml-int').value;
      S.el.querySelectorAll('[data-lamp]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-lamp') === id); });
      var note = '';
      if (L.uv) {
        var hasPhoto = S.P.uv && S.photo === 'uv', col = fluorFor(S.o, L.uv);
        U.uUV.value = 1; U.uUvPhoto.value = hasPhoto ? 1 : 0;
        key.color.setHex(0x5a2bff); key.intensity = 0.25 * gain; amb.intensity = 0.04; fill.intensity = 0.02; bulb.material.color.setHex(0x7a4bff);
        U.uFluor.value.set(col || '#000000'); U.uFluorStr.value = col ? 0.75 * gain : 0;
        note = hasPhoto ? '📷 Real UV photo from the seller, under ' + L.name + '.' : col ? '✨ Simulated ' + L.name.replace(/^\S+ /, '') + ' fluorescence for ' + (S.o.species || S.o.name || 'this mineral') + ' — based on mineral data' + ((S.o.attributes || []).some(function (a) { return /^fluor/.test(a); }) ? ' and the seller\'s fluorescence attribute' : '') + '. Real response varies by locality and activator; ' + (S.P.uv ? 'tap 📷 UV photo for the seller\'s real photo.' : 'ask the seller for a UV photo.') : 'This species is usually inert (no visible fluorescence) under ' + L.name.replace(/^\S+ /, '') + '.' + (S.P.uv ? ' Tap 📷 UV photo for the seller\'s real photo.' : '');
      } else {
        var c = kelvin(L.k); U.uUV.value = 0; U.uUvPhoto.value = 0; U.uFluorStr.value = 0;
        U.uTint.value.set(0.55 + 0.45 * c[0], 0.55 + 0.45 * c[1], 0.55 + 0.45 * c[2]);   // the camera already balanced the photo — apply the lamp's shift, not a full cast
        key.color.setRGB(c[0], c[1], c[2]); key.intensity = 1.0 * L.lux * gain; amb.color.setRGB(c[0], c[1], c[2]); amb.intensity = 0.18 * L.lux; fill.intensity = 0.15 * L.lux; bulb.material.color.setRGB(c[0], c[1], c[2]);
        note = L.name + ' · ' + L.k + ' K colour temperature. Drag to move the lamp across the surface.';
      }
      S.el.querySelector('#tml-note').textContent = note;
    }
    S.el.querySelectorAll('[data-lamp]').forEach(function (b) { b.onclick = function () { setLamp(b.getAttribute('data-lamp')); }; });
    S.el.querySelectorAll('[data-ph]').forEach(function (b) { b.onclick = function () { setPhoto(b.getAttribute('data-ph')); }; });
    S.el.querySelector('#tml-int').oninput = function () { setLamp(S.lamp); };
    S.el.querySelector('#tml-rel').oninput = function () { mat.displacementScale = +this.value; mat.displacementBias = -mat.displacementScale / 2; };
    // drag = move the lamp; wheel / pinch = zoom
    var pts = {}, pinch = 0;
    cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY }; });
    cv.addEventListener('pointermove', function (e) { var q = pts[e.pointerId]; if (!q) return; var ids = Object.keys(pts);
      if (ids.length === 2) { var a = pts[ids[0]], b = pts[ids[1]], d0 = Math.hypot(a.x - b.x, a.y - b.y); q.x = e.clientX; q.y = e.clientY; var d1 = Math.hypot(pts[ids[0]].x - pts[ids[1]].x, pts[ids[0]].y - pts[ids[1]].y); if (pinch) S.zoom = Math.max(0.9, Math.min(5, S.zoom * pinch / Math.max(1, d1))); pinch = d1; void d0; return; }
      S.az += (e.clientX - q.x) * 0.008; S.el2 = Math.max(0.08, Math.min(1.45, S.el2 - (e.clientY - q.y) * 0.006)); q.x = e.clientX; q.y = e.clientY; });
    var up = function (e) { delete pts[e.pointerId]; pinch = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (e) { e.preventDefault(); S.zoom = Math.max(0.9, Math.min(5, S.zoom * (e.deltaY > 0 ? 1.08 : 0.92))); }, { passive: false });
    S.resize = function () { var r = S.el.getBoundingClientRect(); R.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); }; S.resize(); w.addEventListener('resize', S.resize);
    setPhoto(S.photo);
    var t0 = performance.now();
    (function loop(t) { if (!S) return; S.raf = requestAnimationFrame(loop);
      if (S.el.querySelector('#tml-spin').checked) S.az += 0.008;
      var r = 0.9, lx = Math.cos(S.az) * Math.cos(S.el2) * r, ly = Math.sin(S.az) * Math.cos(S.el2) * r, lz = Math.sin(S.el2) * r + 0.05;
      key.position.set(lx, ly, lz); bulb.position.copy(key.position);
      cam.position.set(Math.sin((t - t0) / 9000) * 0.06, -0.12, S.zoom * 0.55); cam.lookAt(0, 0, 0);
      R.render(sc, cam); })(t0);
  }
  w.TMLight = { open: open, close: close, _state: function () { return S; }, _fluorFor: fluorFor, _kelvin: kelvin };
})(window, document);
