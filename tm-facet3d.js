/* ─────────────────────────────────────────────────────────────────────────────
   tm-facet3d.js — the 3D faceting bench (Ryan 2026-10-20: "see it incrementally cut away").

   A real stone on a real lap, in 3D. The stone is a true convex solid: every facet is a plane that cuts
   the solid a little deeper with each stroke, so you watch the facet grow and its edges walk towards the
   neighbouring facets until they MEET. Freshly cut facets are frosted (600-grit); the rest is preform.

   How to cut a facet
     • press on the lap and SWIPE left ↔ right — every stroke grinds the facet deeper;
     • the depth meter has a narrow green SWEET SPOT where this facet meets its neighbours — lift your finger
       in the green and the index clicks round to the next facet;
     • push into the RED and the facet is cut too deep: the whole stone gets smaller and every other facet of
       that tier now sits proud — you have to go back round the tier and re-cut them until they meet again;
     • the stone keeps grinding for a moment after you lift (the lap keeps turning) — so lift a touch early.
   Harder stones cut slower; softer stones cut fast and are easy to over-cut. Higher skill = wider green.
   Results: meet accuracy, time, over-cuts and the weight kept (a smaller stone is worth less).

   ⚙️ Gauge cutting (Ryan 2026-10-21, the default for cutting): every facet is cut in THREE passes — coarse, fine and
   the meet. A brass depth gauge sweeps a needle left ↔ right; tap (or press Space) to cut. You must land in the
   GREEN three times to finish a facet:
     • left of green = too shallow — the lap barely touches, nothing gained (try again);
     • amber on the right = a little too deep — extra weight ground away (and on the meet pass the facet overshoots);
     • red on the right = a gouge — the facet is over-cut, the stone shrinks and the tier has to be re-cut.
   The needle sweeps faster and the green narrows as your lapidary level rises; small facets (stars, halves, girdle
   facets) sweep faster than the big mains, and the meet pass is the tightest of the three.

     TMFacet3D.play(host, { phase:'pavilion'|'crown', tiers:[{g,a,idx}], color, hardness, tolerance,
                            pavTargets?, onMsg }) → Promise<{ score, retention, overcuts, accuracy, secs, targets }>
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMFacet3D) return;
  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', _thr = null;
  function loadThree() { if (w.THREE) return Promise.resolve(w.THREE); if (!_thr) _thr = new Promise(function (ok, no) { var s = d.createElement('script'); s.src = THREE_URL; s.onload = function () { ok(w.THREE); }; s.onerror = function () { _thr = null; no(new Error('3D engine failed to load')); }; d.head.appendChild(s); }); return _thr; }
  var TAU = Math.PI * 2, EPS = 1e-7, G = 0.022;   // G = half the girdle thickness (girdle radius = 1)
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ── convex solid: faces are planar polygons with an outward normal and a material tag ── */
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function box(s) {
    var P = function (x, y, z) { return [x * s, y * s, z * s]; };
    return [
      { n: [1, 0, 0], v: [P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], m: 'pre' },
      { n: [-1, 0, 0], v: [P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1)], m: 'pre' },
      { n: [0, 1, 0], v: [P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1)], m: 'pre' },
      { n: [0, -1, 0], v: [P(-1, -1, 1), P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1)], m: 'pre' },
      { n: [0, 0, 1], v: [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], m: 'pre' },
      { n: [0, 0, -1], v: [P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)], m: 'pre' }];
  }
  /** keep n·x ≤ dist; the new cap face gets material m and facet key */
  function clip(faces, n, dist, m, key) {
    var out = [], cap = [];
    faces.forEach(function (f) {
      var v = f.v, nv = [], L = v.length;
      for (var i = 0; i < L; i++) {
        var a = v[i], b = v[(i + 1) % L], da = dot(n, a) - dist, db = dot(n, b) - dist;
        if (da <= EPS) nv.push(a); if (Math.abs(da) <= EPS) cap.push(a);
        if ((da < -EPS && db > EPS) || (da > EPS && db < -EPS)) { var t = da / (da - db), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; nv.push(p); cap.push(p); }
      }
      if (nv.length >= 3) out.push({ n: f.n, v: nv, m: f.m, k: f.k });
    });
    var u = []; cap.forEach(function (p) { if (!u.some(function (q) { return Math.abs(q[0] - p[0]) < 1e-6 && Math.abs(q[1] - p[1]) < 1e-6 && Math.abs(q[2] - p[2]) < 1e-6; })) u.push(p); });
    if (u.length >= 3) {
      var c = [0, 0, 0]; u.forEach(function (p) { c[0] += p[0] / u.length; c[1] += p[1] / u.length; c[2] += p[2] / u.length; });
      var ax = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], e1 = norm(cross(n, ax)), e2 = cross(n, e1);
      u.sort(function (p, q) { var a1 = Math.atan2(dot(sub(p, c), e2), dot(sub(p, c), e1)), a2 = Math.atan2(dot(sub(q, c), e2), dot(sub(q, c), e1)); return a1 - a2; });
      out.push({ n: n.slice(), v: u, m: m, k: key });
    }
    return out;
  }
  function volume(faces) { var V = 0; faces.forEach(function (f) { var v = f.v; for (var i = 1; i < v.length - 1; i++) V += dot(v[0], cross(v[i], v[i + 1])) / 6; }); return Math.abs(V); }
  function support(faces, n) { var m = -1e9; faces.forEach(function (f) { f.v.forEach(function (p) { var s = dot(n, p); if (s > m) m = s; }); }); return m; }
  /* facet normal for angle a (degrees from the girdle plane) on index i (96-tooth gear); up = crown side */
  function fnorm(a, idx, up) { var t = a * Math.PI / 180, ph = (idx % 96) / 96 * TAU; return [Math.sin(t) * Math.cos(ph), (up ? 1 : -1) * Math.cos(t), Math.sin(t) * Math.sin(ph)]; }
  /* the round preform after girdling and the pavilion cone: girdle cylinder, pavilion cone (43°) and the rough crown (34° + top) */
  function preform(gird) {
    var F = box(2), N = 48, i;
    for (i = 0; i < N; i++) { var ph = i / N * TAU, n = [Math.cos(ph), 0, Math.sin(ph)]; F = clip(F, n, 1, 'gir', 'g' + i); }
    (gird || []).forEach(function (q, j) { F = clip(F, [Math.cos(q.ph), 0, Math.sin(q.ph)], q.dist, 'gir', 'go' + j); });   // step cuts: the flat outline
    for (i = 0; i < N; i++) { var n2 = fnorm(46, i * 2, false); F = clip(F, n2, dot(n2, [Math.cos(i / N * TAU), -G, Math.sin(i / N * TAU)]), 'pre', 'pc' + i); }
    for (i = 0; i < N; i++) { var n3 = fnorm(47, i * 2, true); F = clip(F, n3, dot(n3, [Math.cos(i / N * TAU), G, Math.sin(i / N * TAU)]), 'pre', 'cc' + i); }
    F = clip(F, [0, 1, 0], 0.4, 'pre', 'top');
    return F;
  }
  /* where each tier must reach: the point its facets touch when they meet the girdle / the facets before them */
  /* outline radius of the girdle at azimuth ph — round (1) or the flat sides of a step cut's outline */
  function girdleR(gird, ph) { var r = 1; (gird || []).forEach(function (q) { var c = Math.cos(ph - q.ph); if (c > 1e-3) r = Math.min(r, q.dist / c); }); return r; }
  function tierTargets(tiers, up, gird) {
    return tiers.map(function (t, k) {
      var star = /star/i.test(t.g), step = k > 0 && /step|keel/i.test(t.g), pa = k > 0 ? tiers[k - 1].a * Math.PI / 180 : 0, sg = up ? 1 : -1;
      return function (idx) {
        var n = fnorm(t.a, idx, up), ph = (idx % 96) / 96 * TAU, gr = girdleR(gird, ph), rr = gr, y = sg * G;
        if (star) { rr = 0.6 * gr; y = 0.3; }
        else if (step) { rr = gr * (1 - 0.3 * k); y = sg * (G + Math.tan(pa) * (gr - rr)); }
        return dot(n, [rr * Math.cos(ph), y, rr * Math.sin(ph)]);
      };
    });
  }


  function play(host, o) {
    o = o || {};
    return loadThree().then(function (T) { return new Promise(function (resolve) { run(T, host, o, resolve); }); });
  }

  function run(T, host, o, resolve) {
    // modes: 'cut' (grind facets to their meets), 'polish' (bring frosted facets to a mirror), phase 'table' (cut the table)
    var POL = o.mode === 'polish', TABLE = o.phase === 'table';
    var up = o.phase === 'crown' || TABLE, tiers = (TABLE ? [{ g: 'Table', a: 0, idx: [96] }] : (o.tiers || [])).map(function (t) { return { g: t.g, a: t.a, idx: t.idx.slice() }; });
    var hard = clamp(Number(o.hardness) || 7, 2, 10), tolSkill = clamp(Number(o.tolerance) || 1, 0.6, 2.4);
    var TOL = clamp(0.045 * tolSkill * (1 + (7 - hard) * -0.04 + 0.12), 0.03, 0.11);          // half-width of the green sweet spot (fraction of the facet's cut)
    var RATE = clamp(1.25 * Math.pow(7 / hard, 0.9), 0.6, 2.2);                                   // how fast a stroke cuts (soft stones fast)
    // step cuts: the girdle outline is flat-sided (triangle / rectangle) — { idx, dist } per side
    var gird = (o.girdle || []).map(function (q) { return { ph: (q.idx % 96) / 96 * TAU, dist: q.dist }; });
    var tFn = TABLE ? [function () { return 0.355; }] : tierTargets(tiers, up, gird);
    // the stone: preform, plus whatever has been cut before this stage — from the saved tier depths
    var faces = preform(gird);
    function addTiers(list, isUp, shifts, mat, pref) { var TT = tierTargets(list || [], isUp, gird);
      (list || []).forEach(function (t, k) { var shift = (shifts && shifts[k] != null) ? shifts[k] : 0;
        t.idx.forEach(function (ix) { var n = fnorm(t.a, ix, isUp); faces = clip(faces, n, TT[k](ix) - shift, mat, pref + k + '_' + ix); }); }); }
    if (up) addTiers(o.pavTiers, false, o.pavTargets, 'pol', 'p');
    if (TABLE) addTiers(o.crnTiers, true, o.crnTargets, 'pol', 'c');
    if (POL) addTiers(tiers, up, o.shifts, 'cut', 'f');   // polish: the facets of this side are cut (frosted) already
    var ideal = (function () { var F = faces; tiers.forEach(function (t, k) { t.idx.forEach(function (ix) { var n = fnorm(t.a, ix, up); F = clip(F, n, tFn[k](ix), 'cut', 'x'); }); }); return volume(F); })();
    // facet state
    var TI = tiers.map(function (t, k) { return { shift: POL && o.shifts && o.shifts[k] ? o.shifts[k] : 0, facets: t.idx.map(function (ix) { var n = fnorm(t.a, ix, up); return { idx: ix, n: n, start: support(faces, n), dist: null, st: 'todo', err: 0, pol: 0 }; }) }; });
    // 🌡 (2026-10-21) heat: grinding warms the stone and the dop wax; pause to let it cool. Heat-sensitive stones (opal, fluorite, tanzanite…) crack when they run hot
    var HS = clamp(o.heatSens == null ? 0.4 : Number(o.heatSens) || 0, 0, 1), HEAT = { v: 0, max: 0, cracks: 0, warned: false };
    var overpol = 0, GAUGE = !POL && o.gauge !== false, LV = clamp(Number(o.level) || 1, 1, 60), G3 = { pass: 0, x: 0, dir: 1, anim: 0, misses: 0, hits: 0, deepLoss: 0, cool: 0 };
    var ti = 0, fi = 0, cutting = false, ptr = null, overcuts = 0, t0 = performance.now(), tierT0 = t0, lastV = 0, coast = 0, msg = null, done = false, sweep = 0;
    function F() { return TI[ti].facets[fi]; }
    function target(k, f) { return tFn[k](f.idx) - TI[k].shift; }
    function depthP(f, k) { if (POL) return f.pol; var tg = target(k, f), cur = f.dist == null ? f.start : f.dist; return (f.start - cur) / Math.max(1e-4, f.start - tg); }

    /* ── scene ── */
    host.innerHTML = '';
    host.style.position = 'relative';
    var cv = d.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab;border-radius:12px;background:#0a0908';
    host.appendChild(cv);
    var ui = d.createElement('div'); ui.style.cssText = 'position:absolute;inset:0;pointer-events:none;font:13px system-ui,sans-serif;color:#eee';
    ui.innerHTML = '<div id="f3-top" style="position:absolute;left:8px;right:8px;top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;text-shadow:0 1px 3px #000"></div>'
      + '<div id="f3-chips" style="position:absolute;left:8px;right:8px;top:40px;display:flex;flex-wrap:wrap;gap:4px"></div>'
      + '<div id="f3-msg" style="position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font-weight:900;font-size:18px;text-align:center;text-shadow:0 2px 6px #000;opacity:0;transition:opacity .2s"></div>'
      + '<canvas id="f3-dial" title="Cutting indicator — the load the stone puts on the lap. It falls as the facet comes down to the stop; near 0 the facet is fully cut." style="position:absolute;right:4px;top:226px;width:104px;height:116px;display:' + (POL ? 'none' : 'block') + '"></canvas>'
      + '<div id="f3-heat" title="Stone temperature — pause to let it cool" style="position:absolute;right:10px;top:74px;width:26px;height:132px;border-radius:13px;background:linear-gradient(90deg,#7a5418,#f3d58c 45%,#8a5f1c);padding:3px;box-shadow:0 2px 8px rgba(0,0,0,.6)">'
      + '<div style="position:relative;width:100%;height:100%;border-radius:10px;background:#1b130b;overflow:hidden"><div id="f3-hfill" style="position:absolute;left:0;right:0;bottom:0;height:0%;background:linear-gradient(0deg,#3a7bd5,#e8a33a 60%,#e04545)"></div>'
      + '<div style="position:absolute;left:0;right:0;top:' + (100 - 100 / 1.5) + '%;border-top:2px dashed rgba(255,120,100,.9)"></div></div>'
      + '<div style="position:absolute;left:-6px;right:-6px;bottom:-20px;text-align:center;font:700 13px Georgia,serif;color:#ffd86b;text-shadow:0 1px 3px #000">🌡</div></div>'
      + '<div style="position:absolute;left:10px;right:10px;bottom:10px">'
      + '<div id="f3-hint" style="text-align:center;font-size:12px;color:#d8cba8;margin-bottom:6px;text-shadow:0 1px 3px #000"></div>'
      + '<canvas id="f3-gauge" style="display:' + (!POL && o.gauge !== false ? 'block' : 'none') + ';width:100%;height:78px;margin-bottom:4px;pointer-events:none"></canvas>'
      + '<div id="f3-meter" style="' + (!POL && o.gauge !== false ? 'display:none;' : '') + 'position:relative;height:22px;border-radius:11px;overflow:hidden;background:#1d1a14;border:1px solid rgba(255,216,107,.45)">'
      + '<div id="f3-under" style="position:absolute;top:0;bottom:0;left:0;background:linear-gradient(90deg,#3a3326,#7a6a40)"></div>'
      + '<div id="f3-green" style="position:absolute;top:0;bottom:0;background:linear-gradient(90deg,#2a8f45,#58e07e,#2a8f45);box-shadow:0 0 10px rgba(88,224,126,.6)"></div>'
      + '<div id="f3-red" style="position:absolute;top:0;bottom:0;right:0;background:linear-gradient(90deg,#8a1f1f,#e04545)"></div>'
      + '<div id="f3-mark" style="position:absolute;top:-3px;bottom:-3px;width:4px;margin-left:-2px;background:#fff;box-shadow:0 0 8px #fff;border-radius:2px"></div></div>'
      + '<div style="display:flex;justify-content:space-between;font-size:10px;color:#a99d84;margin-top:2px"><span>' + (POL ? 'frosted' : 'not touching yet') + '</span><span>' + (POL ? '✓ mirror polish' : '✓ meets') + '</span><span>' + (POL ? 'edges rounding' : 'over-cut') + '</span></div></div>';
    host.appendChild(ui);
    var $ = function (id) { return ui.querySelector('#' + id); };
    var R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: false }), mob = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    R.setPixelRatio(Math.min(mob ? 1.5 : 2, w.devicePixelRatio || 1));
    if (T.sRGBEncoding !== undefined) R.outputEncoding = T.sRGBEncoding;
    R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.physicallyCorrectLights = true;
    var sc = new T.Scene(); sc.background = new T.Color(0x0b0a09);
    // studio environment for the reflections: soft boxes over a dark bench (makes facets flash as they turn)
    var envScene = new T.Scene(); envScene.background = new T.Color(0x151210);
    [[0, 6, 0, 8, 0.2, 8, 2.2], [6, 2, 3, 0.2, 4, 6, 1.4], [-6, 3, -2, 0.2, 3, 5, 1.0], [0, 1, -7, 6, 3, 0.2, 0.8], [2, -4, 5, 4, 0.2, 3, 0.35]].forEach(function (q) {
      var m = new T.Mesh(new T.BoxGeometry(q[3], q[4], q[5]), new T.MeshBasicMaterial({ color: new T.Color(q[6], q[6] * 0.97, q[6] * 0.9) })); m.position.set(q[0], q[1], q[2]); envScene.add(m); });
    var pm = new T.PMREMGenerator(R), env = pm.fromScene(envScene, 0.02).texture; sc.environment = env;
    var cam = new T.PerspectiveCamera(34, 1, 0.05, 60); cam.position.set(-0.6, 1.9, 8.4); cam.lookAt(0.5, -0.75, 0);
    var LAP_TOP = -1.25, LAPC = new T.Vector3(0.9, 0, -1.8);   // (2026-10-21) the lap lies flat; the stone comes DOWN onto it and sinks as the facet grinds in
    sc.add(new T.HemisphereLight(0xfff2dc, 0x221a10, 0.6));
    var key = new T.DirectionalLight(0xffffff, 2.4); key.position.set(3, 5, 4); sc.add(key);
    var rim = new T.DirectionalLight(0x9fc4ff, 1.2); rim.position.set(-4, 2, -3); sc.add(rim);
    var spark = new T.PointLight(0xffffff, 6, 9, 2); spark.position.set(1.2, 1.6, 2.6); sc.add(spark);
    // the lap: copper, turning, wet — below and behind the stone
    var lapTex = (function () { var c = d.createElement('canvas'); c.width = c.height = 512; var x = c.getContext('2d'), g = x.createRadialGradient(256, 256, 20, 256, 256, 256);
      g.addColorStop(0, '#d79a6a'); g.addColorStop(0.6, '#b8734a'); g.addColorStop(1, '#7c4a2c'); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
      for (var r = 24; r < 256; r += 3) { x.strokeStyle = 'rgba(' + (r % 2 ? '255,220,190' : '60,30,10') + ',' + (0.05 + Math.random() * 0.08) + ')'; x.beginPath(); x.arc(256, 256, r, 0, TAU); x.stroke(); }
      x.fillStyle = '#444'; x.beginPath(); x.arc(256, 256, 24, 0, TAU); x.fill(); x.fillStyle = '#999'; x.beginPath(); x.arc(256, 256, 9, 0, TAU); x.fill();
      var t2 = new T.CanvasTexture(c); if (T.sRGBEncoding !== undefined) t2.encoding = T.sRGBEncoding; t2.anisotropy = 8; return t2; })();
    var lap = new T.Mesh(new T.CylinderGeometry(3.4, 3.4, 0.12, 96), [new T.MeshStandardMaterial({ color: 0x8a5a3a, metalness: 0.9, roughness: 0.4 }), new T.MeshStandardMaterial({ map: lapTex, metalness: 0.85, roughness: 0.3 }), new T.MeshStandardMaterial({ color: 0x5a3a22, metalness: 0.9, roughness: 0.5 })]);
    lap.position.set(LAPC.x, LAP_TOP - 0.06, LAPC.z); sc.add(lap);
    var water = new T.Mesh(new T.CircleGeometry(3.38, 96), new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0.065; lap.add(water);
    var pan = new T.Mesh(new T.TorusGeometry(3.6, 0.12, 12, 96), new T.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.6, roughness: 0.45 })); pan.rotation.x = Math.PI / 2; lap.add(pan);
    var bench = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: 0x2b1d12, roughness: 0.9 })); bench.rotation.x = -Math.PI / 2; bench.position.y = LAP_TOP - 0.6; sc.add(bench);
    // the machine: mast (with its depth stop) and the quill arm that holds the dop — they move with the stone
    var mMat = new T.MeshStandardMaterial({ color: 0x9aa1a9, metalness: 0.9, roughness: 0.35 }), mast = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 4.2, 20), mMat); mast.position.set(3.1, LAP_TOP + 1.4, -0.4); sc.add(mast);
    var stopRing = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.14, 24), new T.MeshStandardMaterial({ color: 0xc9a24a, metalness: 1, roughness: 0.3 })); sc.add(stopRing);
    var arm = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 1, 12), mMat); sc.add(arm);
    // a soft contact shadow on the lap under the stone — darker and tighter as the stone comes down onto the lap
    var shTex = (function () { var c = d.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
    var shadow = new T.Mesh(new T.PlaneGeometry(2.4, 2.4), new T.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = LAP_TOP + 0.012; sc.add(shadow);
    // the stone on its dop, in the quill
    var holder = new T.Group(); sc.add(holder);
    var stone = new T.Group(); holder.add(stone);
    var col = new T.Color(o.color || '#6fb3e8'); if (col.convertSRGBToLinear) col.convertSRGBToLinear();
    var MAT = {
      pre: new T.MeshPhysicalMaterial({ color: col.clone().lerp(new T.Color(0xffffff), 0.18), roughness: 0.62, metalness: 0, transmission: 0.25, transparent: true, opacity: 0.94, envMapIntensity: 0.7, side: T.FrontSide }),
      gir: new T.MeshPhysicalMaterial({ color: col.clone().lerp(new T.Color(0xffffff), 0.3), roughness: 0.75, metalness: 0, transmission: 0.15, transparent: true, opacity: 0.95, envMapIntensity: 0.5 }),
      cut: new T.MeshPhysicalMaterial({ color: col.clone().lerp(new T.Color(0xffffff), 0.42), roughness: 0.48, metalness: 0, transmission: 0.3, transparent: true, opacity: 0.95, envMapIntensity: 1.0, clearcoat: 0.2 }),
      pol: new T.MeshPhysicalMaterial({ color: col, roughness: 0.02, metalness: 0, transmission: 0.82, transparent: true, opacity: 0.97, envMapIntensity: 2.2, reflectivity: 0.9, clearcoat: 1, clearcoatRoughness: 0.02 }),
      semi: new T.MeshPhysicalMaterial({ color: col.clone().lerp(new T.Color(0xffffff), 0.18), roughness: 0.2, metalness: 0, transmission: 0.6, transparent: true, opacity: 0.96, envMapIntensity: 1.6, clearcoat: 0.5 }),
      hot: new T.MeshPhysicalMaterial({ color: col.clone().lerp(new T.Color(0xfff2c0), 0.55), roughness: 0.35, metalness: 0, emissive: new T.Color(0x3a2a00), envMapIntensity: 1.4, transparent: true, opacity: 0.97 }) };
    var MI = { pre: 0, gir: 1, cut: 2, pol: 3, hot: 4, semi: 5 }, mats = [MAT.pre, MAT.gir, MAT.cut, MAT.pol, MAT.hot, MAT.semi];
    var gemMesh = new T.Mesh(new T.BufferGeometry(), mats); stone.add(gemMesh);
    var edges = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })); stone.add(edges);
    var dop = new T.Group(); stone.add(dop);
    var dopMat = new T.MeshStandardMaterial({ color: 0xc9a24a, metalness: 1, roughness: 0.28 });
    var rod = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 2.6, 24), dopMat); rod.position.y = (up ? -1 : 1) * 1.65; dop.add(rod);
    var cup = new T.Mesh(new T.CylinderGeometry(0.42, 0.16, 0.34, 32, 1, true), dopMat); cup.position.y = (up ? -1 : 1) * 0.42; if (up) cup.rotation.x = Math.PI; dop.add(cup);
    var wax = new T.Mesh(new T.SphereGeometry(0.4, 24, 12, 0, TAU, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0x5a1a10, roughness: 0.6 })); wax.position.y = (up ? -1 : 1) * 0.3; if (up) wax.rotation.x = Math.PI; wax.scale.y = 0.45; dop.add(wax);
    // slurry droplets
    var DROPS = 60, dg = new T.BufferGeometry(), dpos = new Float32Array(DROPS * 3), dvel = []; for (var q = 0; q < DROPS; q++) { dpos[q * 3 + 1] = -99; dvel.push([0, 0, 0, 0]); }
    dg.setAttribute('position', new T.BufferAttribute(dpos, 3));
    var drops = new T.Points(dg, new T.PointsMaterial({ color: 0xd8e6ee, size: 0.035, transparent: true, opacity: 0.8, depthWrite: false })); sc.add(drops);

    function rebuild() {
      var pos = [], nor = [], groups = {}, idxs = [], cur = F(), eg = [];
      var hotKey = cutting && !POL ? 'f' + ti + '_' + cur.idx : null;
      var byMat = {}; faces.forEach(function (f) { var m = f.k === hotKey ? 'hot' : f.m; (byMat[m] = byMat[m] || []).push(f); });
      var vi = 0, g = new T.BufferGeometry(); Object.keys(MI).forEach(function (m) { var L = byMat[m]; if (!L) return; var st0 = vi;
        L.forEach(function (f) { var v = f.v; for (var i = 1; i < v.length - 1; i++) { [v[0], v[i], v[i + 1]].forEach(function (p) { pos.push(p[0], p[1], p[2]); nor.push(f.n[0], f.n[1], f.n[2]); vi++; }); }
          if (m !== 'pre' && m !== 'gir') for (var j = 0; j < v.length; j++) { var a = v[j], b = v[(j + 1) % v.length]; eg.push(a[0], a[1], a[2], b[0], b[1], b[2]); } });   // facet edges only — that's where you read the meets
        g.addGroup(st0, vi - st0, MI[m]); });
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      gemMesh.geometry.dispose(); gemMesh.geometry = g;
      var eg2 = new T.BufferGeometry(); eg2.setAttribute('position', new T.Float32BufferAttribute(eg, 3)); edges.geometry.dispose(); edges.geometry = eg2;
    }
    function applyCut(f, newDist) {
      f.dist = newDist;
      faces = clip(faces, f.n, newDist, 'cut', 'f' + ti + '_' + f.idx);
      supNow = newDist; lastGrind = performance.now();
    }
    // turn the stone so the facet being cut faces the lap (down-front) — eased
    var qWant = new T.Quaternion(), qCut = new T.Quaternion(), qTmp = new T.Quaternion(), inspectUntil = 0, lastGrind = -1e9, supNow = 1, cutLine = null;
    function aim() { var f = F(); var nv = new T.Vector3(f.n[0], f.n[1], f.n[2]); var tgt = new T.Vector3(0, -0.62, 0.78).normalize(); qWant.setFromUnitVectors(nv, tgt);
      // cut pose: this facet flat on the lap (its normal straight down), the dop leaning back toward the mast — as on a real faceting machine
      var q1 = new T.Quaternion().setFromUnitVectors(nv, new T.Vector3(0, -1, 0)), dopW = new T.Vector3(0, up ? -1 : 1, 0).applyQuaternion(q1), az = Math.atan2(dopW.z, dopW.x);
      qCut.setFromAxisAngle(new T.Vector3(0, 1, 0), az).multiply(q1); scribe(); }
    /* the scribed cut line: where this facet will end when it meets — grind down to it, no further */
    function scribe() { if (cutLine) { stone.remove(cutLine); cutLine.geometry.dispose(); cutLine = null; } if (POL) return;
      var f = F(); if (!f || f.st === 'ok') return; var cap = clip(faces, f.n, target(ti, f), 'x', '__tgt').filter(function (q) { return q.k === '__tgt'; })[0]; if (!cap) return;
      var pts = []; cap.v.forEach(function (p, i) { var q = cap.v[(i + 1) % cap.v.length]; pts.push(p[0] + f.n[0] * 0.004, p[1] + f.n[1] * 0.004, p[2] + f.n[2] * 0.004, q[0] + f.n[0] * 0.004, q[1] + f.n[1] * 0.004, q[2] + f.n[2] * 0.004); });
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); cutLine = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xff4d3d, transparent: true, opacity: 0.95 })); stone.add(cutLine); }
    aim(); stone.quaternion.copy(qCut);
    function resize() { var r = host.getBoundingClientRect(), W2 = Math.max(200, r.width), H2 = Math.max(200, r.height); R.setSize(W2, H2, false); cam.aspect = W2 / H2; cam.updateProjectionMatrix(); }
    resize(); var ro = w.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(host);

    /* ── HUD ── */
    function fmtT(ms) { var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
    function hud() {
      var t = tiers[ti], f = F(), p = depthP(f, ti);
      $('f3-top').innerHTML = '<span style="background:rgba(0,0,0,.55);border:1px solid rgba(255,216,107,.5);border-radius:8px;padding:3px 8px;color:#ffd86b;font-weight:800">' + esc(t.g) + '</span>'
        + '<span style="background:rgba(0,0,0,.55);border-radius:8px;padding:3px 8px">facet ' + (TI[ti].facets.filter(function (x) { return x.st === 'ok'; }).length + 1) + '/' + t.idx.length + ' · index <b>' + ('0' + f.idx).slice(-2) + '</b> · <b>' + t.a + '°</b></span>'
        + '<span style="background:rgba(0,0,0,.55);border-radius:8px;padding:3px 8px">⏱ ' + fmtT(performance.now() - t0) + '</span>'
        + (overcuts ? '<span style="background:rgba(120,20,20,.7);border-radius:8px;padding:3px 8px">over-cuts ' + overcuts + '</span>' : '')
        + '<span style="background:rgba(0,0,0,.55);border-radius:8px;padding:3px 8px">tier ' + (ti + 1) + '/' + tiers.length + '</span>';
      $('f3-chips').innerHTML = TI[ti].facets.map(function (x, i) { var c = x.st === 'ok' ? '#58e07e' : x.st === 'recut' ? '#ff6b6b' : '#6a6050';
        return '<span title="index ' + x.idx + '" style="width:16px;height:16px;border-radius:50%;background:' + c + ';' + (i === fi ? 'outline:2px solid #ffd86b;outline-offset:1px;' : '') + 'display:inline-block;box-shadow:0 1px 3px #000"></span>'; }).join('');
      var span = 1 + TOL * 3, toX = function (v) { return clamp(v / span, 0, 1) * 100; };
      $('f3-under').style.width = toX(1 - TOL) + '%'; $('f3-green').style.left = toX(1 - TOL) + '%'; $('f3-green').style.width = (toX(1 + TOL) - toX(1 - TOL)) + '%'; $('f3-red').style.left = toX(1 + TOL) + '%';
      $('f3-mark').style.left = toX(Math.max(0, p)) + '%';
      var recut = TI[ti].facets.filter(function (x) { return x.st === 'recut'; }).length;
      if (GAUGE) { $('f3-hint').innerHTML = (recut ? '⚠ The stone is smaller — re-cut the <b style="color:#ff8a8a">' + recut + ' red</b> facet' + (recut > 1 ? 's' : '') + ' of this tier · ' : '') + '<b>' + ['Coarse cut', 'Fine cut', 'Cut to the meet'][G3.pass] + '</b> — tap (or Space) when the needle is in the <b style="color:#7cff9b">green</b> · pass ' + (G3.pass + 1) + '/3 · indicator <b>' + loadOf(F()).toFixed(1) + ' g</b> (cut to ~0)'; return; }
      $('f3-hint').innerHTML = recut ? '⚠ The stone is smaller now — re-cut the <b style="color:#ff8a8a">' + recut + ' red</b> facet' + (recut > 1 ? 's' : '') + ' of this tier until they meet again'
        : p >= 1 - TOL ? '<b style="color:#7cff9b">In the sweet spot — lift your finger now</b>' : POL ? 'Swipe ↔ on the <b>polish lap</b> — the frosted facet turns satin, then mirror-bright. Lift in the <b style="color:#7cff9b">green</b>; keep going into the red and the edges round off.'
        : 'Press on the lap and <b>swipe left ↔ right</b> to grind the facet — lift in the <b style="color:#7cff9b">green</b> (the lap keeps turning a moment after you lift)';
    }
    function flash(t, c) { var m = $('f3-msg'); m.innerHTML = t; m.style.color = c || '#fff'; m.style.opacity = '1'; clearTimeout(flash._t); flash._t = setTimeout(function () { m.style.opacity = '0'; }, 1100); }
    function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {} }

    /* ── the cut ── */
    function grind(amount) {   // amount in fractions of this facet's full cut
      HEAT.v = Math.min(1.5, HEAT.v + amount * (0.2 + 0.42 * HS) * (POL ? 1.15 : 1));
      if (POL) { var fp = F(), before = fp.pol; fp.pol += amount * 1.15;
        var key = 'f' + ti + '_' + fp.idx, m = fp.pol >= 0.82 ? 'pol' : fp.pol >= 0.35 ? 'semi' : 'cut';
        if (m !== (before >= 0.82 ? 'pol' : before >= 0.35 ? 'semi' : 'cut')) { faces.forEach(function (x) { if (x.k === key) x.m = m; }); rebuild(); }
        if (fp.pol > 1 + TOL) { cutting = false; ptr = null; coast = 0; overpol++; fp.st = 'ok'; fp.err = TOL * 1.6; buzz([30, 30]); flash('⚠ Over-polished — the edges are rounding off', '#ff9a5c'); setTimeout(nextFacet, 650); }
        hud(); return; }
      var f = F(), tg = target(ti, f), span0 = Math.max(1e-4, f.start - tg), cur = f.dist == null ? f.start : f.dist;
      var nd = cur - amount * span0;
      if (f.dist == null || nd < f.dist - 1e-6) { applyCut(f, nd); rebuild(); }
      var p = depthP(f, ti);
      if (p > 1 + TOL) overcut(f);
      hud();
    }
    function overcut(f) {
      cutting = false; ptr = null; coast = 0; overcuts++; buzz([40, 40, 80]); if (GAUGE) { G3.anim = 0; G3.pass = 0; G3.amber = G3.red = false; G3.cool = performance.now() + 700; }
      var tg = target(ti, f), extra = tg - f.dist;           // how much deeper than it should be
      TI[ti].shift += extra;                                 // the whole tier has to come down to this depth now
      var ntg = target(ti, f); f.st = 'ok'; f.err = TOL;     // this facet now defines the new meet
      TI[ti].facets.forEach(function (x) { if (x !== f && x.st === 'ok' && x.dist != null && (x.start - x.dist) / Math.max(1e-4, x.start - target(ti, x)) < 1 - TOL) x.st = 'recut'; });
      flash('✖ Over-cut! The stone just got smaller', '#ff7070'); setTimeout(scribe, 700);
      setTimeout(nextFacet, 650);
    }
    function accept() {
      var f = F(), p = depthP(f, ti);
      if (p < 1 - TOL) { if (p > 0.6) flash('A little more…', '#ffd86b'); return; }
      f.load = loadOf(f); f.st = 'ok'; f.err = Math.abs(p - 1); buzz(15);
      flash(f.err < TOL * 0.35 ? '✨ Perfect meet' : '✓ Meets', '#7cff9b');
      setTimeout(nextFacet, 380);
    }
    function nextFacet() {
      if (done) return; inspectUntil = performance.now() + 1100;   // lift it off the lap and look at the facet you just cut
      var L = TI[ti].facets, n = L.length;
      for (var s = 1; s <= n; s++) { var j = (fi + s) % n; if (L[j].st !== 'ok') { fi = j; aim(); hud(); return; } }
      if (L[fi].st !== 'ok') { aim(); hud(); return; }
      // tier done
      var errs = L.map(function (x) { return x.err; }), acc = 1 - errs.reduce(function (a, b) { return a + b; }, 0) / L.length / (TOL * 2);
      var lds = L.map(function (x) { return x.load || 0; }), lm = lds.reduce(function (a, b) { return a + b; }, 0) / lds.length, lsd = Math.sqrt(lds.reduce(function (a, b) { return a + (b - lm) * (b - lm); }, 0) / lds.length);
      TI[ti].matched = lsd; flash('Tier done — meets ' + Math.round(clamp(acc, 0, 1) * 100) + '% · facets matched ±' + lsd.toFixed(1) + ' g', '#ffd86b');
      faces.forEach(function (x) { if (x.k && x.k.indexOf('f' + ti + '_') === 0) x.m = POL ? 'pol' : 'cut'; });
      if (ti + 1 < tiers.length) { ti++; fi = 0; tierT0 = performance.now(); TI[ti].facets.forEach(function (x) { x.start = support(faces, x.n); }); setTimeout(function () { aim(); hud(); }, 500); return; }
      finish();
    }
    function finish() {
      done = true; cutting = false;
      var all = []; TI.forEach(function (t) { t.facets.forEach(function (x) { all.push(x.err); }); });
      var acc = clamp(1 - all.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, all.length) / (TOL * 2), 0, 1);
      var secs = (performance.now() - t0) / 1000, par = all.length * 7 * (hard / 7);
      var tb = clamp((par * 1.8 - secs) / (par * 0.9), 0, 1) * 0.1;
      var retention = clamp(volume(faces) / Math.max(1e-6, ideal), 0.3, 1);
      if (POL) retention = 1;
      var mt = TI.map(function (t) { return t.matched == null ? 1 : t.matched; }), mavg = mt.reduce(function (a, b) { return a + b; }, 0) / mt.length, matchB = POL ? 0 : clamp(1 - mavg / 3, 0, 1) * 0.05;
      var score = clamp(0.8 * acc + 0.06 + matchB + tb - 0.07 * overcuts - 0.04 * overpol - (1 - retention) * 0.5 - (GAUGE ? Math.min(0.15, G3.misses * 0.008) : 0), 0, 1);
      flash('💎 ' + (TABLE ? 'Table' : up ? 'Crown' : 'Pavilion') + (POL ? ' polished — finish ' + Math.round(acc * 100) + '%' : ' cut — meets ' + Math.round(acc * 100) + '% · weight kept ' + Math.round(retention * 100) + '%'), '#ffd86b');
      setTimeout(function () { stop(); resolve({ heat: { max: Math.round(HEAT.max * 100) / 100, cracks: HEAT.cracks }, matchedG: POL ? null : Math.round(mavg * 10) / 10, score: score, retention: retention, overcuts: overcuts, accuracy: acc, secs: Math.round(secs), gauge: GAUGE ? { hits: G3.hits, misses: G3.misses, deep: G3.deepLoss, level: LV } : null, targets: TI.map(function (t) { return Math.round(t.shift * 10000) / 10000; }) }); }, 1600);
    }

    /* ── ⚙️ the brass depth gauge (gauge cutting) ── */
    var PASS_TO = [0.6, 0.9, 1.0];
    function sizeF() { var n = tiers[ti] ? tiers[ti].idx.length : 8, a = tiers[ti] ? tiers[ti].a : 40; return (n >= 24 ? 1.6 : n >= 16 ? 1.35 : n >= 12 ? 1.15 : 1) * (a >= 80 ? 1.3 : 1) * (/star|half|girdle|upper|lower/i.test(tiers[ti] ? tiers[ti].g : '') ? 1.15 : 1); }
    function gaugeSpec() { var sf = sizeF(), meet = G3.pass === 2;
      var gw = clamp(0.24 / (1 + 0.06 * (LV - 1)) * Math.sqrt(tolSkill) / Math.sqrt(sf) * (meet ? 0.7 : 1), 0.045, 0.32);   // width of the green (fraction of the dial)
      var speed = 0.55 * (1 + 0.07 * (LV - 1)) * sf * (meet ? 1.2 : 1) * clamp(Math.pow(7 / hard, 0.35), 0.8, 1.3);       // sweeps across per second
      return { gw: gw, aw: gw * 0.85, speed: Math.min(speed, 3.2), c: 0.5 }; }
    function gaugeTap() {
      if (done || G3.anim > 0 || G3.cool > performance.now()) return; var f = F();
      if (f.st === 'ok') return;   // between facets
      while (G3.pass < 2 && depthP(f, ti) >= PASS_TO[G3.pass] - 1e-3) G3.pass++;   // a re-cut facet is already past the early passes
      var g = gaugeSpec(), off = G3.x - g.c, half = g.gw / 2;
      if (Math.abs(off) <= half) {   // ✓ green: cut this pass to its depth (the meet pass lands exactly where you hit inside the green)
        G3.f = f; G3.hits++; var to = PASS_TO[G3.pass] + (G3.pass === 2 ? (off / half) * TOL * 0.9 : 0); G3.anim = Math.max(0, to - depthP(f, ti)); buzz(12);
        flash(G3.pass === 2 ? (Math.abs(off) < half * 0.3 ? '✨ Perfect meet' : '✓ Meets') : (G3.pass === 0 ? '⚙️ Coarse cut' : '⚙️ Fine cut'), '#7cff9b'); if (G3.anim <= 1e-6) { G3.anim = 0; settlePass(); } return; }
      G3.misses++; G3.cool = performance.now() + 380;
      if (off < 0) { flash(off < -(half + g.aw) ? 'Missed the lap' : 'Too shallow — barely touched', '#ffd86b'); buzz(8); return; }
      if (off <= half + g.aw) {   // amber, deep side: ground a little too far
        var extra = G3.pass === 2 ? TOL * 1.4 : G3.pass === 1 ? 0.06 + (off - half) / g.aw * 0.12 : 0.22 + (off - half) / g.aw * 0.13; G3.deepLoss++; G3.f = f;
        flash(G3.pass === 0 ? '⚠ The coarse lap bit deep' : '⚠ A touch too deep — weight lost', '#ffb35c'); buzz([20, 20]); HEAT.v = Math.min(1.5, HEAT.v + 0.08);
        G3.anim = Math.max(0, Math.min(PASS_TO[G3.pass] + extra, 1 + TOL * 1.4) - depthP(f, ti)); G3.amber = true; if (G3.anim <= 1e-6) { G3.anim = 0; settlePass(); } return; }
      // red: a gouge
      G3.f = f; flash('✖ Gouged it!', '#ff7070'); HEAT.v = Math.min(1.5, HEAT.v + 0.18); G3.anim = Math.max(0, 1 + TOL * 1.6 - depthP(f, ti)); G3.red = true;
    }
    function settlePass() {   // a pass has been ground in: next pass, next facet, or (after a deep miss) the same pass again
      if (done) return; var f = F();
      if (f !== G3.f || f.st === 'ok') { G3.pass = 0; G3.amber = G3.red = false; hud(); return; }   // an over-cut already settled this facet
      if (G3.amber || G3.red) { G3.amber = G3.red = false; hud(); return; }   // a miss on the deep side: same pass again, but the material is gone
      while (G3.pass < 2 && depthP(f, ti) >= PASS_TO[G3.pass + 1] - 1e-3) G3.pass++;
      if (G3.pass < 2) { G3.pass++; hud(); return; }
      G3.pass = 0; var p = depthP(f, ti); f.load = loadOf(f); f.st = 'ok'; f.err = Math.abs(p - 1); G3.cool = performance.now() + 450; setTimeout(nextFacet, 300);
    }
    function gaugeStep(dt) {
      if (!GAUGE || done) return; var g = gaugeSpec();
      if (G3.anim > 0) {   // the lap grinds this pass in
        var a = Math.min(G3.anim, dt * 1.6); G3.anim -= a; cutting = true; grind(a); spray(2);
        if (G3.anim <= 1e-6) { G3.anim = 0; cutting = false; rebuild(); settlePass(); }
        return; }
      G3.x += G3.dir * g.speed * dt; if (G3.x > 1) { G3.x = 2 - G3.x; G3.dir = -1; } if (G3.x < 0) { G3.x = -G3.x; G3.dir = 1; }
    }
    function drawGauge() {
      var gc = $('f3-gauge'); if (!GAUGE || !gc) return; var W = gc.clientWidth || 400, H = 78, dpr = Math.min(2, w.devicePixelRatio || 1);
      if (gc.width !== Math.round(W * dpr)) { gc.width = Math.round(W * dpr); gc.height = Math.round(H * dpr); }
      var c = gc.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      var g = gaugeSpec(), x0 = 18, x1 = W - 18, y0 = 14, y1 = 50, X = function (v) { return x0 + (x1 - x0) * v; };
      // brass bezel + riveted plate
      var br = c.createLinearGradient(0, 0, 0, H); br.addColorStop(0, '#f3d58c'); br.addColorStop(0.35, '#b8862f'); br.addColorStop(0.6, '#7a5418'); br.addColorStop(1, '#c99a45');
      c.fillStyle = br; rr(c, 2, 2, W - 4, H - 4, 12); c.fill(); c.strokeStyle = 'rgba(60,35,5,.9)'; c.lineWidth = 2; c.stroke();
      for (var k = 0; k < 4; k++) { var rx = k % 2 ? W - 10 : 10, ry = k < 2 ? 10 : H - 10; var rg = c.createRadialGradient(rx - 1, ry - 1, 0.5, rx, ry, 4); rg.addColorStop(0, '#fff3c4'); rg.addColorStop(1, '#6b4612'); c.fillStyle = rg; c.beginPath(); c.arc(rx, ry, 3.4, 0, TAU); c.fill(); }
      // dial face (aged ivory) with zones
      var face = c.createLinearGradient(0, y0, 0, y1); face.addColorStop(0, '#f6ecd2'); face.addColorStop(1, '#d9c79c'); c.fillStyle = face; rr(c, x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8, 6); c.fill();
      c.fillStyle = 'rgba(90,70,30,.25)'; c.fillRect(X(0), y0, X(g.c - g.gw / 2 - g.aw) - X(0), y1 - y0);
      c.fillStyle = '#e8a33a'; c.fillRect(X(g.c - g.gw / 2 - g.aw), y0, X(g.c - g.gw / 2) - X(g.c - g.gw / 2 - g.aw), y1 - y0);
      c.fillStyle = '#3fae5a'; c.fillRect(X(g.c - g.gw / 2), y0, X(g.c + g.gw / 2) - X(g.c - g.gw / 2), y1 - y0);
      c.fillStyle = '#e8a33a'; c.fillRect(X(g.c + g.gw / 2), y0, X(g.c + g.gw / 2 + g.aw) - X(g.c + g.gw / 2), y1 - y0);
      c.fillStyle = '#b8322a'; c.fillRect(X(g.c + g.gw / 2 + g.aw), y0, X(1) - X(g.c + g.gw / 2 + g.aw), y1 - y0);
      // engraved ticks + labels
      c.strokeStyle = 'rgba(40,25,5,.75)'; for (var i = 0; i <= 40; i++) { var tx = X(i / 40); c.lineWidth = i % 5 ? 0.8 : 1.6; c.beginPath(); c.moveTo(tx, y1); c.lineTo(tx, y1 - (i % 5 ? 5 : 10)); c.stroke(); }
      c.font = '700 9px Georgia,serif'; c.fillStyle = '#3a2408'; c.textAlign = 'left'; c.fillText('SHALLOW', X(0) + 2, y0 + 9); c.textAlign = 'right'; c.fillText('GOUGE', X(1) - 2, y0 + 9); c.textAlign = 'center'; c.fillText('MEET', X(g.c), y0 + 9);
      // glass sheen
      var gl = c.createLinearGradient(0, y0, 0, y1); gl.addColorStop(0, 'rgba(255,255,255,.35)'); gl.addColorStop(0.45, 'rgba(255,255,255,0)'); c.fillStyle = gl; c.fillRect(x0 - 4, y0 - 4, x1 - x0 + 8, (y1 - y0) / 2);
      // the needle
      var nx = X(G3.x); c.strokeStyle = '#1a1208'; c.lineWidth = 3; c.beginPath(); c.moveTo(nx, y0 - 6); c.lineTo(nx, y1 + 6); c.stroke(); c.strokeStyle = '#ffde7a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(nx, y0 - 5); c.lineTo(nx, y1 + 5); c.stroke();
      c.fillStyle = '#b8862f'; c.beginPath(); c.arc(nx, y1 + 7, 4, 0, TAU); c.fill();
      // three pass lamps
      ['Coarse', 'Fine', 'Meet'].forEach(function (nm, i2) { var lx = W / 2 + (i2 - 1) * 70, ly = H - 11, on = i2 < G3.pass, cur = i2 === G3.pass;
        var lg = c.createRadialGradient(lx - 2, ly - 2, 1, lx, ly, 7); lg.addColorStop(0, on ? '#d8ffd8' : cur ? '#fff1b0' : '#5a4a30'); lg.addColorStop(1, on ? '#2a8f45' : cur ? '#c98a1a' : '#2a2014'); c.fillStyle = lg; c.beginPath(); c.arc(lx - 20, ly, 5.5, 0, TAU); c.fill();
        c.fillStyle = '#2a1806'; c.font = '700 10px Georgia,serif'; c.textAlign = 'left'; c.fillText(nm, lx - 12, ly + 3.5); });
    }
    function rr(c, x, y, w0, h0, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w0, y, x + w0, y + h0, r); c.arcTo(x + w0, y + h0, x, y + h0, r); c.arcTo(x, y + h0, x, y, r); c.arcTo(x, y, x + w0, y, r); c.closePath(); }
    host.__gauge = { st: G3, spec: gaugeSpec, tap: gaugeTap, facet: function () { return { ti: ti, fi: fi, done: done, overcuts: overcuts }; } };   // (tests)
    if (GAUGE) { cv.addEventListener('pointerdown', function (e) { e.preventDefault(); gaugeTap(); }); var kd = function (e) { if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); gaugeTap(); } }; w.addEventListener('keydown', kd); run._kd = kd; }

    /* ── input: press on the lap and swipe ── */
    cv.addEventListener('pointerdown', function (e) { if (done || GAUGE) return; try { cv.setPointerCapture(e.pointerId); } catch (_) {} ptr = { id: e.pointerId, x: e.clientX, t: performance.now() }; cutting = true; coast = 0; cv.style.cursor = 'grabbing'; rebuild(); hud(); });
    cv.addEventListener('pointermove', function (e) {
      if (!ptr || e.pointerId !== ptr.id || done) return;
      var now = performance.now(), dx = e.clientX - ptr.x, dt = Math.max(1, now - ptr.t), wpx = cv.clientWidth || 400;
      ptr.x = e.clientX; ptr.t = now; sweep = clamp(sweep + dx / wpx * 1.6, -0.5, 0.5);
      var amt = Math.abs(dx) / wpx * RATE * 0.36; lastV = amt / dt * 1000;   // fraction per second
      if (amt > 0) { grind(amt); spray(Math.min(6, 1 + Math.abs(dx) / 8)); }
    });
    function lift(e) { if (!ptr || (e && e.pointerId !== ptr.id)) return; ptr = null; cv.style.cursor = 'grab'; if (!cutting) return; cutting = false; rebuild();
      coast = Math.min(0.12, lastV * 0.08); lastV = 0; if (coast <= 0.002) { coast = 0; accept(); } }
    cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
    /* where the facet meets the lap (world): the middle of the stone's lowest points along this facet's normal */
    var _cp = new T.Vector3(), _cpT = 0;
    function contactPoint() { var now = performance.now(); if (now - _cpT < 60) return _cp; _cpT = now; var f = F(); if (!f) return _cp; var sx = 0, sy = 0, sz = 0, n = 0, top = support(faces, f.n);
      faces.forEach(function (q) { q.v.forEach(function (p) { if (dot(f.n, p) > top - 0.02) { sx += p[0]; sy += p[1]; sz += p[2]; n++; } }); });
      if (n) { stone.updateMatrixWorld(true); _cp.set(sx / n, sy / n, sz / n).applyMatrix4(stone.matrixWorld); } return _cp; }
    function spray(n) { var cpt = contactPoint(); for (var i = 0; i < n; i++) { var k = (spray.i = ((spray.i || 0) + 1) % DROPS), cx = cpt.x + (Math.random() - 0.5) * 0.3, cz = cpt.z + (Math.random() - 0.5) * 0.3, tx = -(cz - LAPC.z), tz = cx - LAPC.x, tl = Math.hypot(tx, tz) || 1;
      dpos[k * 3] = cx; dpos[k * 3 + 1] = LAP_TOP + 0.03; dpos[k * 3 + 2] = cz; dvel[k] = [tx / tl * (1.2 + Math.random() * 1.5), 0.5 + Math.random() * 1.1, tz / tl * (1.2 + Math.random() * 1.5), 1]; } dg.attributes.position.needsUpdate = true; }

    /* ── render loop ── */
    var raf = 0, last = performance.now(), alive = true;
    function frame(t) {
      if (!alive) return; raf = requestAnimationFrame(frame); var dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (!host.isConnected) { stop(); return; }
      lap.rotation.y += dt * (cutting || coast > 0 ? 9 : 5); gaugeStep(dt); drawGauge(); heatStep(dt); drawDial(dt);
      if (coast > 0) { var c2 = Math.min(coast, dt * 0.9); coast -= c2; grind(c2); if (coast <= 0 && !cutting && !done) accept(); }
      var now2 = performance.now(), grinding = cutting || coast > 0 || G3.anim > 0; if (grinding) lastGrind = now2;
      var mode = done || now2 < inspectUntil ? 'inspect' : now2 - lastGrind < 260 ? 'cut' : 'hover', fN = F();
      if (fN && mode !== 'inspect') supNow = support(faces, fN.n);
      stone.quaternion.slerp(mode === 'inspect' ? qWant : qCut, Math.min(1, dt * (mode === 'inspect' ? 5 : 7)));
      // in contact: the facet plane sits ON the lap top, so as material comes off the stone sinks lower — no grinding in mid-air
      var yT = mode === 'inspect' ? 0.15 : LAP_TOP + supNow + (mode === 'hover' ? 0.22 : 0.002);
      holder.position.y += (yT - holder.position.y) * Math.min(1, dt * (mode === 'cut' ? 18 : 6));
      sweep *= cutting ? 0.98 : 0.9; holder.position.x = sweep * 0.25;
      // the quill arm from the dop to the mast, and the depth stop riding the mast
      var dopTip = new T.Vector3(0, up ? -2.9 : 2.9, 0).applyQuaternion(stone.quaternion).add(holder.position), mTop = new T.Vector3(mast.position.x, Math.max(LAP_TOP + 0.5, dopTip.y), mast.position.z);
      arm.position.copy(dopTip).add(mTop).multiplyScalar(0.5); arm.scale.y = dopTip.distanceTo(mTop); arm.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), mTop.clone().sub(dopTip).normalize());
      stopRing.position.set(mast.position.x, mTop.y - 0.2, mast.position.z);
      var hgt = Math.max(0, holder.position.y - supNow - LAP_TOP), cp = contactPoint(); shadow.position.x = cp.x; shadow.position.z = cp.z; shadow.scale.setScalar(0.7 + hgt * 0.6); shadow.material.opacity = Math.max(0.15, 1 - hgt * 0.7);
      for (var k = 0; k < DROPS; k++) { var vv = dvel[k]; if (!vv[3]) continue; vv[1] -= 6 * dt; dpos[k * 3] += vv[0] * dt; dpos[k * 3 + 1] += vv[1] * dt; dpos[k * 3 + 2] += vv[2] * dt; if (dpos[k * 3 + 1] < LAP_TOP - 0.5) { vv[3] = 0; dpos[k * 3 + 1] = -99; } }
      dg.attributes.position.needsUpdate = true;
      spark.position.x = 1.2 + Math.sin(t / 900) * 0.8;
      if (!cutting && !ptr && !done) stone.rotateOnWorldAxis(new T.Vector3(0, 1, 0), 0);   // (held still while indexing)
      if (Math.floor(t / 500) !== frame._s) { frame._s = Math.floor(t / 500); if (!done) hud(); }
      R.render(sc, cam);
    }
    /* ⚖️ cutting indicator (Ryan 2026-10-21): with the stop set, the quill's load on the lap falls as the facet grinds down to the
       stop — a cutter cuts until it reads ~0 and matches facets by bringing each one to the same near-zero reading */
    var LOAD_MAX = 30;   // grams of load at the first touch
    function loadOf(f) { if (!f || POL) return 0; var pp = depthP(f, ti); return Math.max(0, 1 - pp) * LOAD_MAX; }
    var dialShown = 0;
    function drawDial(dt) {
      var dc = $('f3-dial'); if (!dc || POL) return; var dpr = Math.min(2, w.devicePixelRatio || 1), W0 = 104, H0 = 116; if (dc.width !== W0 * dpr) { dc.width = W0 * dpr; dc.height = H0 * dpr; }
      var c = dc.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W0, H0);
      var f = F(), want = f && f.st !== 'ok' ? loadOf(f) : 0; dialShown += (want - dialShown) * Math.min(1, dt * 8);
      var cx = 52, cy = 54, R0 = 46, A0 = Math.PI * 0.75, A1 = Math.PI * 2.25, ang = function (g) { return A0 + Math.sqrt(Math.min(LOAD_MAX, g) / LOAD_MAX) * (A1 - A0); };   // square-root scale: the last gram is wide
      var br = c.createLinearGradient(0, 0, W0, H0); br.addColorStop(0, '#5a3d12'); br.addColorStop(0.35, '#f6dc94'); br.addColorStop(0.6, '#c8973f'); br.addColorStop(1, '#4a3210');
      c.fillStyle = br; c.beginPath(); c.arc(cx, cy, R0 + 5, 0, TAU); c.fill(); var fc = c.createRadialGradient(cx - 10, cy - 12, 4, cx, cy, R0); fc.addColorStop(0, '#fffaf0'); fc.addColorStop(1, '#e2d6b8'); c.fillStyle = fc; c.beginPath(); c.arc(cx, cy, R0, 0, TAU); c.fill();
      c.strokeStyle = '#3fae5a'; c.lineWidth = 6; c.beginPath(); c.arc(cx, cy, R0 - 6, ang(0), ang(0.6)); c.stroke();   // ✓ the stop: under ~0.6 g
      c.strokeStyle = '#2a1806'; c.lineWidth = 1; c.fillStyle = '#2a1806'; c.font = '700 8px Georgia,serif'; c.textAlign = 'center';
      [0, 0.5, 1, 2, 3, 5, 8, 12, 20, 30].forEach(function (g) { var a = ang(g); c.beginPath(); c.moveTo(cx + Math.cos(a) * (R0 - 2), cy + Math.sin(a) * (R0 - 2)); c.lineTo(cx + Math.cos(a) * (R0 - 9), cy + Math.sin(a) * (R0 - 9)); c.stroke(); if (g === 0 || g === 1 || g === 3 || g === 8 || g === 30) c.fillText(String(g), cx + Math.cos(a) * (R0 - 17), cy + Math.sin(a) * (R0 - 17) + 3); });
      var a2 = ang(dialShown); c.strokeStyle = '#b8322a'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx - Math.cos(a2) * 8, cy - Math.sin(a2) * 8); c.lineTo(cx + Math.cos(a2) * (R0 - 6), cy + Math.sin(a2) * (R0 - 6)); c.stroke();
      c.fillStyle = '#c8973f'; c.beginPath(); c.arc(cx, cy, 4, 0, TAU); c.fill();
      c.fillStyle = '#2a1806'; c.font = '700 9px Georgia,serif'; c.fillText('LOAD g', cx, cy + 20);
      c.fillStyle = dialShown < 0.6 ? '#7cff9b' : '#ffe9b0'; c.font = '700 12px Georgia,serif'; c.fillText(dialShown < 0.05 ? '0.0 g ✓' : dialShown.toFixed(1) + ' g', cx, H0 - 3);
    }
    host.__load = function () { return loadOf(F()); };   // (tests)
    function heatStep(dt) {
      if (done) return; var busy = cutting || ptr || coast > 0 || G3.anim > 0;
      if (!busy) HEAT.v = Math.max(0, HEAT.v - dt * (HEAT.v > 1 ? 0.11 : 0.08));   // resting on the wet lap cools the stone
      HEAT.max = Math.max(HEAT.max, HEAT.v);
      if (HEAT.v > 0.8 && !HEAT.warned) { HEAT.warned = true; flash('🌡 Running hot — pause to let it cool', '#ffb35c'); }
      if (HEAT.v < 0.55) HEAT.warned = false;
      if (HEAT.v > 1 && HEAT.cracks < 2 && Math.random() < dt * HS * 0.9 * (HEAT.v - 0.95) / 0.3) { HEAT.cracks++; HEAT.v = Math.max(0.7, HEAT.v - 0.25); buzz([60, 40, 60]); flash('💥 Thermal shock — a crack ran through the stone', '#ff7070'); }
      var hf = $('f3-hfill'); if (hf) { hf.style.height = Math.round(HEAT.v / 1.5 * 100) + '%'; hf.parentNode.style.boxShadow = HEAT.v > 1 ? '0 0 12px rgba(255,80,60,' + (0.4 + 0.3 * Math.sin(performance.now() / 120)) + ')' : 'none'; }
    }
    host.__heat = HEAT;   // (tests)
    function stop() { if (!alive) return; alive = false; if (run._kd) { w.removeEventListener('keydown', run._kd); run._kd = null; } cancelAnimationFrame(raf); if (ro) ro.disconnect(); try { sc.traverse(function (x) { if (x.geometry) x.geometry.dispose(); }); mats.forEach(function (m) { m.dispose(); }); env.dispose(); pm.dispose(); R.dispose(); } catch (_) {} }
    rebuild(); hud(); raf = requestAnimationFrame(frame);
  }

  /* ── finished gems (shared with the inspection table, tm-inspect.js) ── */
  var PAV = [{ g: 'Pavilion mains', a: 41, idx: [96, 12, 24, 36, 48, 60, 72, 84] }, { g: 'Pavilion girdle facets (pairs)', a: 42, idx: [3, 15, 27, 39, 51, 63, 75, 87] }];
  var CRN = [{ g: 'Crown mains', a: 37, idx: [96, 12, 24, 36, 48, 60, 72, 84] }, { g: 'Star facets', a: 22, idx: [6, 18, 30, 42, 54, 66, 78, 90] }, { g: 'Crown girdle facets (pairs)', a: 42, idx: [3, 15, 27, 39, 51, 63, 75, 87] }];
  var TRI = [96, 32, 64];
  var DESIGNS = {
    // the full 57-facet brilliant for display: 16 lower / upper girdle facets (a pair beside every main)
    round_brilliant: { name: 'Round brilliant', pav: [PAV[0], { g: 'Pavilion halves', a: 42, idx: [3, 9, 15, 21, 27, 33, 39, 45, 51, 57, 63, 69, 75, 81, 87, 93] }],
      crn: [CRN[0], CRN[1], { g: 'Upper girdle facets', a: 42, idx: [3, 9, 15, 21, 27, 33, 39, 45, 51, 57, 63, 69, 75, 81, 87, 93] }] },
    tri_step: { name: 'Triangle step cut', girdle: TRI.map(function (i) { return { idx: i, dist: 0.5 }; }), pav: [{ g: 'Pavilion step 1', a: 48, idx: TRI }, { g: 'Pavilion step 2 (keel)', a: 40, idx: TRI }], crn: [{ g: 'Crown step 1', a: 40, idx: TRI }, { g: 'Crown step 2', a: 26, idx: TRI }] },
    emerald_step: { name: 'Emerald step cut', girdle: [96, 24, 48, 72].map(function (i) { return { idx: i, dist: 0.72 }; }).concat([12, 36, 60, 84].map(function (i) { return { idx: i, dist: 0.93 }; })),
      pav: [{ g: 'Pavilion step 1', a: 52, idx: [96, 24, 48, 72, 12, 36, 60, 84] }, { g: 'Pavilion step 2', a: 44, idx: [96, 24, 48, 72] }, { g: 'Pavilion step 3 (keel)', a: 38, idx: [96, 48] }],
      crn: [{ g: 'Crown step 1', a: 42, idx: [96, 24, 48, 72, 12, 36, 60, 84] }, { g: 'Crown step 2', a: 30, idx: [96, 24, 48, 72] }] } };
  function seeded(seed) { var h = 2166136261; String(seed || 'x').split('').forEach(function (c) { h = Math.imul(h ^ c.charCodeAt(0), 16777619); }); return function () { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
  /** a finished, polished gem as a solid. err (0..1) = how far facets miss their meets (0 = perfect). */
  function buildGem(designId, err, seed) {
    var D0 = DESIGNS[designId] || DESIGNS.round_brilliant, gird = (D0.girdle || []).map(function (q) { return { ph: (q.idx % 96) / 96 * TAU, dist: q.dist }; });
    var rnd = seeded(seed), F = preform(gird), e = clamp(Number(err) || 0, 0, 1) * 0.035;
    [[D0.pav, false], [D0.crn, true]].forEach(function (pp) { var T2 = tierTargets(pp[0], pp[1], gird);
      pp[0].forEach(function (t, k) { t.idx.forEach(function (ix) { var n = fnorm(t.a, ix, pp[1]); F = clip(F, n, T2[k](ix) - (rnd() - 0.35) * e, 'pol', (pp[1] ? 'c' : 'p') + k + '_' + ix); }); }); });
    var top = support(F, [0, 1, 0]); F = clip(F, [0, 1, 0], Math.min(0.355, top - 0.035) - rnd() * e * 0.3, 'pol', 'table');
    F.forEach(function (f) { if (f.m === 'gir' || f.m === 'pre') f.m = 'gir'; });
    return { faces: F, name: D0.name, facets: F.filter(function (f) { return f.m === 'pol'; }).length };
  }
  /** (2026-10-21) the exact cut a gem was given, from its design's facet table (TMGemRender.planes → half-spaces):
      the same solid the gem's picture is ray-traced from, with the cutter's accuracy (err) applied to every facet */
  function buildFromPlanes(P, err, seed, name) {
    var rnd = seeded(seed), e = clamp(Number(err) || 0, 0, 1) * 0.035, F = box(1.7), pol = 0;
    (P || []).forEach(function (q, i) { if (q.d >= 2.9) return; var gir = Math.abs(q.n[1]) < 1e-4, d = q.d - (gir ? 0 : (rnd() - 0.35) * e);
      F = clip(F, q.n, d, gir ? 'gir' : 'pol', (gir ? 'g' : 'x') + i); });
    F.forEach(function (f) { if (f.m === 'pre') f.m = 'gir'; if (f.m === 'pol') pol++; });
    return { faces: F, name: name || 'Custom design', facets: pol };
  }
  /** where 3+ facets come together: clusters of corners; spread = how far apart the corners sit (0 = a perfect meet) */
  function meetPoints(faces) {
    var pts = []; faces.forEach(function (f) { if (f.m !== 'pol') return; f.v.forEach(function (p) { pts.push(p); }); });
    var cl = []; pts.forEach(function (p) { var c = cl.find(function (q) { return Math.hypot(q.c[0] - p[0], q.c[1] - p[1], q.c[2] - p[2]) < 0.03; });
      if (!c) cl.push({ c: p.slice(), pts: [p], n: 1 }); else { c.pts.push(p); c.n++; } });
    return cl.filter(function (c) { return c.n >= 3; }).map(function (c) { var s = 0; c.pts.forEach(function (a) { c.pts.forEach(function (b) { s = Math.max(s, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }); });
      var cx = [0, 0, 0]; c.pts.forEach(function (a) { cx[0] += a[0] / c.n; cx[1] += a[1] / c.n; cx[2] += a[2] / c.n; }); return { p: cx, spread: s }; });
  }
  /** a lit studio environment for reflections (shared) */
  function studio(T, R) {
    var envScene = new T.Scene(); envScene.background = new T.Color(0x151210);
    [[0, 6, 0, 8, 0.2, 8, 2.2], [6, 2, 3, 0.2, 4, 6, 1.4], [-6, 3, -2, 0.2, 3, 5, 1.0], [0, 1, -7, 6, 3, 0.2, 0.8], [2, -4, 5, 4, 0.2, 3, 0.35]].forEach(function (q) {
      var m = new T.Mesh(new T.BoxGeometry(q[3], q[4], q[5]), new T.MeshBasicMaterial({ color: new T.Color(q[6], q[6] * 0.97, q[6] * 0.9) })); m.position.set(q[0], q[1], q[2]); envScene.add(m); });
    var pm = new T.PMREMGenerator(R), env = pm.fromScene(envScene, 0.02).texture; return { env: env, dispose: function () { env.dispose(); pm.dispose(); } };
  }
  /** a BufferGeometry from faces, grouped by material key order */
  function toGeometry(T, faces, order) {
    var pos = [], nor = [], vi = 0, g = new T.BufferGeometry(), eg = [];
    order.forEach(function (m, mi) { var st0 = vi; faces.forEach(function (f) { if (f.m !== m) return; var v = f.v;
      for (var i = 1; i < v.length - 1; i++) { [v[0], v[i], v[i + 1]].forEach(function (p) { pos.push(p[0], p[1], p[2]); nor.push(f.n[0], f.n[1], f.n[2]); vi++; }); }
      if (m !== 'gir' && m !== 'pre') for (var j = 0; j < v.length; j++) { var a = v[j], b = v[(j + 1) % v.length]; eg.push(a[0], a[1], a[2], b[0], b[1], b[2]); } });
      if (vi > st0) g.addGroup(st0, vi - st0, mi); });
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    var e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(eg, 3)); return { mesh: g, edges: e };
  }
  w.TMFacet3D = { clip: clip, volume: volume, support: support, box: box, fnorm: fnorm, play: play, load: loadThree, DESIGNS: DESIGNS, buildGem: buildGem, buildFromPlanes: buildFromPlanes, meetPoints: meetPoints, studio: studio, toGeometry: toGeometry, seeded: seeded,
    _geo: { preform: preform, clip: clip, volume: volume, fnorm: fnorm, tierTargets: tierTargets, girdleR: girdleR } };
})(window, document);
