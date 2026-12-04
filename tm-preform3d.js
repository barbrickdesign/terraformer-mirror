/* ─────────────────────────────────────────────────────────────────────────────
   tm-preform3d.js — preforming the sawn rough by hand, in 3D (Ryan 2026-10-21)

   What a cutter really does before dopping: the outline of the finished stone is SCRIBED onto the sawn rough with an
   aluminium pencil, then each face is ground on a coarse (260-grit) lap — you press the stone down onto the turning lap
   and the face grinds flat, the stone sinking a little lower with every second of contact — until the ground face
   reaches the scribed line. Stop on the line. Short of it, the face isn't done; past it, the stone is smaller than it
   had to be — and every face you overshoot costs weight, and weight is value.

   Faces, in order: the TABLE (top) → the OUTLINE sides (8 for a round, 4 for an emerald cut, 3 for a triangle) →
   the PAVILION roughed to 45° (4 faces) — or for a cabochon, the flat BASE.

   Controls: press & HOLD anywhere (or Space) to press the stone into the lap. Pressure builds the longer you hold,
   so it grinds faster and faster — ease off near the line. Release to lift it off. The brass depth gauge and the
   silver scribe line show how much is left.
   Heat: grinding warms the stone (heat-sensitive species crack); lift it and let the water cool it.

     TMPreform3D.play(host, { color, outline:'round'|'rect'|'tri'|'oval'|'cab', hardness, tolerance, heatSens, seed })
       → Promise<{ score, retention, onLine, faces:[{name, err}], heat:{max, cracks} }>
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMPreform3D) return;
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rnd(seed) { var s = (seed || 1234567) % 2147483647; if (s <= 0) s += 2147483646; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function play(host, o) { o = o || {}; var F = w.TMFacet3D; return F.load().then(function (T) { return new Promise(function (res) { run(T, F, host, o || {}, res); }); }); }

  function plan(outline) {   // [name, normal, target distance]
    var P = [['Table', [0, 1, 0], 0.5]], k, n;
    if (outline === 'rect') [[1, 0, 0, 0.98], [-1, 0, 0, 0.98], [0, 0, 1, 0.7], [0, 0, -1, 0.7]].forEach(function (q, i) { P.push(['Side ' + (i + 1), [q[0], q[1], q[2]], q[3]]); });
    else if (outline === 'tri') for (k = 0; k < 3; k++) { var a = k / 3 * TAU + Math.PI / 2; P.push(['Side ' + (k + 1), [Math.cos(a), 0, Math.sin(a)], 0.52]); }
    else for (k = 0; k < 8; k++) { var b = k / 8 * TAU; n = [Math.cos(b), 0, Math.sin(b)]; P.push(['Outline ' + (k + 1), n, outline === 'oval' && Math.abs(n[2]) > 0.6 ? 0.72 : 0.9]); }
    if (outline === 'cab') P.push(['Base', [0, -1, 0], 0.45]);
    else for (k = 0; k < 4; k++) { var c = k / 4 * TAU + Math.PI / 4, t = 45 * Math.PI / 180; P.push(['Pavilion ' + (k + 1), [Math.sin(t) * Math.cos(c), -Math.cos(t), Math.sin(t) * Math.sin(c)], 0.62]); }
    return P;
  }

  function run(T, F, host, o, resolve) {
    var R0 = rnd(Math.floor((Number(o.seed) || 7) * 7919) + 3), hard = clamp(Number(o.hardness) || 7, 2, 10), tol = clamp(Number(o.tolerance) || 1, 0.6, 2.4), HS = clamp(o.heatSens == null ? 0.4 : +o.heatSens, 0, 1);
    var TOL = 0.022 * tol, outline = o.outline || 'round', P = plan(outline), MM = 6;   // 1 unit ≈ 6 mm on a ~10 mm stone
    // the sawn rough: a block, sawn flat on two sides, natural crystal skin elsewhere, a few broken corners
    var faces = F.box(1), sc = [1.25, 0.95, 1.12]; faces.forEach(function (f) { f.v = f.v.map(function (p) { return [p[0] * sc[0], p[1] * sc[1], p[2] * sc[2]]; }); f.m = 'rough'; });
    faces.forEach(function (f) { if (Math.abs(f.n[1]) > 0.9) f.m = 'sawn'; });
    for (var cc = 0; cc < 6; cc++) { var dv = [R0() * 2 - 1, R0() * 2 - 1, R0() * 2 - 1], L = Math.hypot(dv[0], dv[1], dv[2]) || 1; dv = dv.map(function (x) { return x / L; }); faces = F.clip(faces, dv, F.support(faces, dv) - 0.12 - R0() * 0.18, 'rough', 'br' + cc); }
    P.forEach(function (q) { var s0 = F.support(faces, q[1]); if (s0 < q[2] + 0.08) q[2] = s0 - 0.08 - R0() * 0.05; });   // every face has real material to grind
    var ideal = (function () { var G = faces; P.forEach(function (q) { G = F.clip(G, q[1], q[2], 'x', 'i'); }); return F.volume(G); })();
    var col = new T.Color(o.color || '#6fb3e8'); if (col.convertSRGBToLinear) col.convertSRGBToLinear();

    /* ── scene ── */
    host.innerHTML = ''; host.style.position = 'relative';
    var cv = d.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;border-radius:12px;background:#0a0908;cursor:pointer'; host.appendChild(cv);
    var ui = d.createElement('div'); ui.style.cssText = 'position:absolute;inset:0;pointer-events:none;font:13px system-ui,sans-serif;color:#eee';
    ui.innerHTML = '<div id="p3-top" style="position:absolute;left:8px;right:8px;top:8px;display:flex;flex-wrap:wrap;gap:6px;text-shadow:0 1px 3px #000"></div>'
      + '<div id="p3-msg" style="position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);font-weight:900;font-size:18px;text-align:center;text-shadow:0 2px 6px #000;opacity:0;transition:opacity .2s"></div>'
      + '<canvas id="p3-gauge" style="position:absolute;left:10px;top:52px;width:70px;height:210px"></canvas>'
      + '<div id="p3-heat" style="position:absolute;right:10px;top:74px;width:22px;height:120px;border-radius:11px;background:linear-gradient(90deg,#7a5418,#f3d58c 45%,#8a5f1c);padding:3px"><div style="position:relative;width:100%;height:100%;border-radius:8px;background:#1b130b;overflow:hidden"><div id="p3-hf" style="position:absolute;left:0;right:0;bottom:0;height:0;background:linear-gradient(0deg,#3a7bd5,#e8a33a 60%,#e04545)"></div></div></div>'
      + '<div id="p3-hint" style="position:absolute;left:90px;right:44px;bottom:10px;text-align:center;font-size:12.5px;color:#e8dcc0;text-shadow:0 1px 3px #000"></div>';
    host.appendChild(ui);
    var $ = function (id) { return ui.querySelector('#' + id); };
    var Rr = new T.WebGLRenderer({ canvas: cv, antialias: true }); Rr.setPixelRatio(Math.min(/Mobile|Android|iPhone/i.test(navigator.userAgent) ? 1.5 : 2, w.devicePixelRatio || 1));
    if (T.sRGBEncoding !== undefined) Rr.outputEncoding = T.sRGBEncoding; Rr.toneMapping = T.ACESFilmicToneMapping; Rr.toneMappingExposure = 1; Rr.physicallyCorrectLights = true;
    var S = new T.Scene(); S.background = new T.Color(0x0b0a09); var stu = F.studio ? F.studio(T, Rr) : null; if (stu) S.environment = stu.env;
    var cam = new T.PerspectiveCamera(34, 1, 0.05, 60); cam.position.set(-0.3, 1.2, 5.6); cam.lookAt(0.2, -0.85, 0);
    S.add(new T.HemisphereLight(0xfff2dc, 0x221a10, 0.65)); var key = new T.DirectionalLight(0xffffff, 2.4); key.position.set(3, 5, 4); S.add(key); var rim = new T.DirectionalLight(0x9fc4ff, 1); rim.position.set(-4, 2, -3); S.add(rim);
    var LAP_TOP = -1.25, LC = new T.Vector3(0.9, 0, -1.8);
    var lapTex = (function () { var c = d.createElement('canvas'); c.width = c.height = 512; var x = c.getContext('2d'), r = rnd(91); x.fillStyle = '#5c5f64'; x.fillRect(0, 0, 512, 512);
      for (var i = 0; i < 9000; i++) { x.fillStyle = 'rgba(' + (r() > 0.5 ? '230,235,240' : '20,22,26') + ',' + (0.1 + r() * 0.3) + ')'; x.fillRect(r() * 512, r() * 512, 1.2, 1.2); }   // bonded diamond grit
      for (var k = 24; k < 256; k += 4) { x.strokeStyle = 'rgba(0,0,0,' + (0.03 + r() * 0.05) + ')'; x.beginPath(); x.arc(256, 256, k, 0, TAU); x.stroke(); }
      x.fillStyle = '#2a2c30'; x.beginPath(); x.arc(256, 256, 26, 0, TAU); x.fill(); var t2 = new T.CanvasTexture(c); if (T.sRGBEncoding !== undefined) t2.encoding = T.sRGBEncoding; return t2; })();
    var lap = new T.Mesh(new T.CylinderGeometry(3.4, 3.4, 0.12, 96), [new T.MeshStandardMaterial({ color: 0x6a6d72, metalness: 0.8, roughness: 0.5 }), new T.MeshStandardMaterial({ map: lapTex, metalness: 0.6, roughness: 0.7 }), new T.MeshStandardMaterial({ color: 0x3a3c40 })]);
    lap.position.set(LC.x, LAP_TOP - 0.06, LC.z); S.add(lap);
    var water = new T.Mesh(new T.CircleGeometry(3.38, 96), new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, roughness: 0.05, clearcoat: 1 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.065; lap.add(water);
    var pan = new T.Mesh(new T.TorusGeometry(3.6, 0.12, 12, 96), new T.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.6, roughness: 0.45 })); pan.rotation.x = Math.PI / 2; lap.add(pan);
    var bench = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: 0x2b1d12, roughness: 0.9 })); bench.rotation.x = -Math.PI / 2; bench.position.y = LAP_TOP - 0.6; S.add(bench);
    // the drip can over the lap
    var can = new T.Mesh(new T.CylinderGeometry(0.35, 0.3, 0.6, 24), new T.MeshStandardMaterial({ color: 0xb7c2cc, metalness: 0.8, roughness: 0.3 })); can.position.set(LC.x - 1.6, LAP_TOP + 2.6, LC.z + 0.4); S.add(can);
    var SC = 0.55, holder = new T.Group(); S.add(holder); var stone = new T.Group(); stone.scale.setScalar(SC); holder.add(stone);   // a ~10 mm piece of rough
    var body = col.clone().multiplyScalar(0.7);
    var MAT = { rough: new T.MeshPhysicalMaterial({ color: body.clone().lerp(new T.Color(0x6a6050), 0.3), roughness: 0.85, transmission: 0.05, envMapIntensity: 0.6 }),   // natural skin: dull, a little weathered
      sawn: new T.MeshPhysicalMaterial({ color: body.clone().lerp(new T.Color(0xffffff), 0.1), roughness: 0.45, transmission: 0.12, envMapIntensity: 0.8 }),   // saw-cut: semi-clear
      grd: new T.MeshPhysicalMaterial({ color: body.clone().lerp(new T.Color(0xffffff), 0.28), roughness: 0.7, transmission: 0.06, envMapIntensity: 0.7 }),   // freshly ground: frosted
      hot: new T.MeshPhysicalMaterial({ color: col.clone().lerp(new T.Color(0xfff2c0), 0.5), roughness: 0.4, emissive: new T.Color(0x3a2a00), transparent: true, opacity: 0.97 }) };
    var ORDER = ['rough', 'sawn', 'grd', 'hot'], mats = ORDER.map(function (k) { return MAT[k]; });
    var gem = new T.Mesh(new T.BufferGeometry(), mats); stone.add(gem); var edges = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 })); stone.add(edges);
    var scribe = null, shadowM = (function () { var c = d.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      var m = new T.Mesh(new T.PlaneGeometry(2.4, 2.4), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = LAP_TOP + 0.012; S.add(m); return m; })();
    var DROPS = 70, dg = new T.BufferGeometry(), dpos = new Float32Array(DROPS * 3), dvel = []; for (var q = 0; q < DROPS; q++) { dpos[q * 3 + 1] = -99; dvel.push([0, 0, 0, 0]); }
    dg.setAttribute('position', new T.BufferAttribute(dpos, 3)); S.add(new T.Points(dg, new T.PointsMaterial({ color: 0xc8d4dc, size: 0.035, transparent: true, opacity: 0.8, depthWrite: false })));

    /* ── state ── */
    var fi = 0, pressing = false, hold = 0, coast = 0, results = [], heat = 0, heatMax = 0, cracks = 0, warned = false, inspectUntil = 0, done = false, t0 = performance.now();
    var qCut = new T.Quaternion(), qLook = new T.Quaternion();
    function cur() { return P[fi]; }
    function sup() { return F.support(faces, cur()[1]); }
    function rebuild() { var hotK = pressing || coast > 0 ? 'p' + fi : null; var view = faces.map(function (f) { return f.k === hotK ? { n: f.n, v: f.v, m: 'hot', k: f.k } : f; });
      var G = F.toGeometry(T, view, ORDER); gem.geometry.dispose(); gem.geometry = G.mesh; edges.geometry.dispose(); edges.geometry = G.edges; }
    function drawScribe() { if (scribe) { stone.remove(scribe); scribe.traverse(function (x) { if (x.geometry) x.geometry.dispose(); }); scribe = null; } if (done) return; var c = cur(), cap = F.clip(faces, c[1], c[2], 'x', '__s').filter(function (f) { return f.k === '__s'; })[0]; if (!cap) return;
      var pts = [], n = c[1]; cap.v.forEach(function (p, i) { var q2 = cap.v[(i + 1) % cap.v.length]; pts.push(p[0] + n[0] * 0.005, p[1] + n[1] * 0.005, p[2] + n[2] * 0.005, q2[0] + n[0] * 0.005, q2[1] + n[1] * 0.005, q2[2] + n[2] * 0.005); });
      scribe = new T.Group(); var sm = new T.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 0.9, roughness: 0.25, emissive: 0x404448 });   // an aluminium-pencil line: a fine silver ridge on the surface
      for (var i = 0; i < pts.length; i += 6) { var A = new T.Vector3(pts[i], pts[i + 1], pts[i + 2]), B = new T.Vector3(pts[i + 3], pts[i + 4], pts[i + 5]), L = A.distanceTo(B); if (L < 1e-4) continue;
        var seg = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, L, 6), sm); seg.position.copy(A).add(B).multiplyScalar(0.5); seg.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize()); scribe.add(seg); }
      stone.add(scribe); }
    function aim() { var n = new T.Vector3().fromArray(cur()[1]); qCut.setFromUnitVectors(n, new T.Vector3(0, -1, 0)); qLook.setFromUnitVectors(n, new T.Vector3(0, -0.55, 0.83).normalize()); drawScribe(); }
    function flash(t, c) { var m = $('p3-msg'); m.innerHTML = t; m.style.color = c || '#fff'; m.style.opacity = '1'; clearTimeout(flash._t); flash._t = setTimeout(function () { m.style.opacity = '0'; }, 1200); }
    function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {} }
    function hud() {
      var c = cur(); if (!c) return; var left = (sup() - c[2]) * MM;
      $('p3-top').innerHTML = '<span style="background:rgba(0,0,0,.55);border:1px solid rgba(255,216,107,.5);border-radius:8px;padding:3px 8px;color:#ffd86b;font-weight:800">' + c[0] + '</span>'
        + '<span style="background:rgba(0,0,0,.55);border-radius:8px;padding:3px 8px">face ' + (fi + 1) + '/' + P.length + ' · 260-grit lap</span>'
        + '<span style="background:rgba(0,0,0,.55);border-radius:8px;padding:3px 8px">' + (left > TOL * MM ? (left.toFixed(2) + ' mm to the line') : left >= -TOL * MM ? '<b style="color:#7cff9b">on the line</b>' : '<b style="color:#ff8a7a">' + (-left).toFixed(2) + ' mm past it</b>') + '</span>'
        + (F.volume(faces) < ideal * 0.999 ? '<span style="background:rgba(120,20,20,.75);border-radius:8px;padding:3px 8px">over-ground −' + Math.round((1 - F.volume(faces) / ideal) * 100) + '% weight</span>' : '');
      $('p3-hint').innerHTML = pressing ? 'Grinding… pressure builds the longer you hold — <b>ease off</b> as the face nears the <b style="color:#e8eef6">silver scribe line</b>'
        : '<b>Press &amp; hold</b> (or Space) to press the stone onto the lap · release to lift · stop <b style="color:#7cff9b">on the line</b>';
    }
    function gaugeDraw() {
      var gc = $('p3-gauge'), c = cur(); if (!gc || !c) return; var dpr = Math.min(2, w.devicePixelRatio || 1), W0 = 70, H0 = 210; if (gc.width !== W0 * dpr) { gc.width = W0 * dpr; gc.height = H0 * dpr; }
      var x = gc.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W0, H0);
      var br = x.createLinearGradient(0, 0, W0, 0); br.addColorStop(0, '#5a3d12'); br.addColorStop(0.35, '#f6dc94'); br.addColorStop(0.55, '#c8973f'); br.addColorStop(1, '#4a3210'); x.fillStyle = br; x.beginPath(); x.roundRect ? x.roundRect(2, 2, W0 - 4, H0 - 4, 10) : x.rect(2, 2, W0 - 4, H0 - 4); x.fill();
      x.fillStyle = '#f2e6c8'; x.fillRect(12, 18, 30, H0 - 36);
      var span = 0.45, left = sup() - c[2], Y = function (v) { return 18 + (1 - clamp((v + 0.08) / (span + 0.08), 0, 1)) * (H0 - 36); };
      x.fillStyle = 'rgba(184,50,42,.85)'; x.fillRect(12, Y(-TOL), 30, H0 - 18 - Y(-TOL)); x.fillStyle = '#3fae5a'; x.fillRect(12, Y(TOL), 30, Y(-TOL) - Y(TOL));
      x.strokeStyle = '#3a2408'; for (var i = 0; i <= 10; i++) { var yy = 18 + i * (H0 - 36) / 10; x.beginPath(); x.moveTo(42, yy); x.lineTo(i % 5 ? 47 : 52, yy); x.stroke(); }
      var py = Y(left); x.fillStyle = '#1a1208'; x.beginPath(); x.moveTo(8, py); x.lineTo(46, py - 5); x.lineTo(46, py + 5); x.closePath(); x.fill();
      x.fillStyle = '#2a1806'; x.font = '700 9px Georgia,serif'; x.save(); x.translate(62, H0 / 2); x.rotate(-Math.PI / 2); x.textAlign = 'center'; x.fillText('DEPTH TO LINE', 0, 0); x.restore();
    }
    function grind(amt) { var c = cur(), cut = sup() - amt; faces = F.clip(faces, c[1], cut, 'grd', 'p' + fi); heat = Math.min(1.5, heat + amt * (1.6 + 2.2 * HS)); }
    function finishFace() {
      var c = cur(), err = (sup() - c[2]); results.push({ name: c[0], err: Math.round(err * MM * 100) / 100 });
      flash(Math.abs(err) <= TOL ? '✓ On the line' : err < 0 ? '⚠ Past the line — weight lost' : '✓', Math.abs(err) <= TOL ? '#7cff9b' : '#ffb35c'); buzz(15);
      faces.forEach(function (f) { if (f.k === 'p' + fi) f.m = 'grd'; });
      if (fi + 1 >= P.length) return finishAll();
      fi++; inspectUntil = performance.now() + 900; setTimeout(aim, 450); hud();
    }
    function finishAll() {
      done = true; drawScribe(); var ret = clamp(F.volume(faces) / ideal, 0.3, 1), on = results.filter(function (r) { return Math.abs(r.err) <= TOL * MM; }).length;
      var acc = results.reduce(function (t, r) { return t + clamp(1 - Math.abs(r.err) / (TOL * MM * 4), 0, 1); }, 0) / results.length;
      var score = clamp(0.62 * acc + 0.3 * ret + 0.08 - cracks * 0.08, 0, 1);
      flash('Preform done — ' + on + '/' + results.length + ' faces on the line · weight kept ' + Math.round(ret * 100) + '%', '#ffd86b');
      setTimeout(function () { stop(); resolve({ score: score, retention: Math.round(ret * 1000) / 1000, onLine: on, faces: results, heat: { max: Math.round(heatMax * 100) / 100, cracks: cracks }, secs: Math.round((performance.now() - t0) / 1000) }); }, 2200);
    }
    function release() { if (!pressing) return; pressing = false; coast = Math.min(0.03, hold * 0.02); hold = 0; }
    var settleT = 0;
    cv.addEventListener('pointerdown', function (e) { if (done || performance.now() < inspectUntil) return; try { cv.setPointerCapture(e.pointerId); } catch (_) {} pressing = true; hold = 0; });
    cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
    var kd = function (e) { if (e.code === 'Space') { e.preventDefault(); if (!pressing && !done && performance.now() >= inspectUntil) { pressing = true; hold = 0; } } }, ku = function (e) { if (e.code === 'Space') release(); };
    w.addEventListener('keydown', kd); w.addEventListener('keyup', ku);
    host.__preform = { P: P, state: function () { return { fi: fi, left: sup() - (cur() ? cur()[2] : 0), done: done, results: results }; }, press: function () { pressing = true; hold = 0; }, release: release, TOL: TOL };   // (tests)

    function resize() { var r = host.getBoundingClientRect(), W2 = Math.max(200, r.width), H2 = Math.max(200, r.height); Rr.setSize(W2, H2, false); cam.aspect = W2 / H2; cam.updateProjectionMatrix(); }
    resize(); var ro = w.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(host);
    var alive = true, raf = 0, last = performance.now();
    function stop() { if (!alive) return; alive = false; cancelAnimationFrame(raf); w.removeEventListener('keydown', kd); w.removeEventListener('keyup', ku); if (ro) ro.disconnect(); try { S.traverse(function (x) { if (x.geometry) x.geometry.dispose(); }); mats.forEach(function (m) { m.dispose(); }); if (stu) stu.dispose(); Rr.dispose(); } catch (_) {} }
    aim(); stone.quaternion.copy(qCut); rebuild(); hud();
    function frame(t) {
      if (!alive) return; raf = requestAnimationFrame(frame); if (!host.isConnected) { stop(); return; }
      var dt = Math.min(0.1, (t - last) / 1000); last = t; lap.rotation.y += dt * 6;
      var c = cur(), now = performance.now(), inspecting = done || now < inspectUntil;
      if (!done && c) {
        if (pressing) { hold += dt; var rate = (0.08 + 0.42 * Math.min(1, hold / 1.4)) * Math.pow(7 / hard, 0.6) * dt; grind(rate); rebuild(); spray(3); }
        else if (coast > 0) { var a2 = Math.min(coast, dt * 0.25); coast -= a2; grind(a2); rebuild(); if (coast <= 0) rebuild(); }
        else { var e = sup() - c[2]; if (e <= TOL && !inspecting) { settleT += dt; if (settleT > 0.35) { settleT = 0; finishFace(); } } else settleT = 0; }
        if (!pressing && coast <= 0) heat = Math.max(0, heat - dt * 0.12);
        heatMax = Math.max(heatMax, heat);
        if (heat > 0.8 && !warned) { warned = true; flash('🌡 Hot — lift it and let the water cool it', '#ffb35c'); } if (heat < 0.5) warned = false;
        if (heat > 1 && cracks < 2 && Math.random() < dt * HS * 0.9 * (heat - 0.95) / 0.3) { cracks++; heat -= 0.25; buzz([60, 40, 60]); flash('💥 Thermal shock — the stone cracked', '#ff7070'); }
        $('p3-hf').style.height = Math.round(heat / 1.5 * 100) + '%';
        if (Math.floor(t / 250) !== frame._s) { frame._s = Math.floor(t / 250); hud(); }
        gaugeDraw();
      }
      stone.quaternion.slerp(inspecting ? qLook : qCut, Math.min(1, dt * (inspecting ? 5 : 8)));
      var s0 = (c ? sup() : 1) * SC, yT = inspecting ? 0.1 : LAP_TOP + s0 + (pressing || coast > 0 ? 0.002 : 0.2);
      holder.position.y += (yT - holder.position.y) * Math.min(1, dt * (pressing ? 20 : 7));
      var hgt = Math.max(0, holder.position.y - s0 - LAP_TOP); shadowM.scale.setScalar(0.7 + hgt * 0.6); shadowM.material.opacity = Math.max(0.12, 1 - hgt * 0.8);
      if (done) stone.rotateOnWorldAxis(new T.Vector3(0, 1, 0), dt * 0.8);
      for (var k = 0; k < DROPS; k++) { var vv = dvel[k]; if (!vv[3]) continue; vv[1] -= 6 * dt; dpos[k * 3] += vv[0] * dt; dpos[k * 3 + 1] += vv[1] * dt; dpos[k * 3 + 2] += vv[2] * dt; if (dpos[k * 3 + 1] < LAP_TOP - 0.4) { vv[3] = 0; dpos[k * 3 + 1] = -99; } }
      dg.attributes.position.needsUpdate = true;
      Rr.render(S, cam);
    }
    function spray(n) { for (var i = 0; i < n; i++) { var k = (spray.i = ((spray.i || 0) + 1) % DROPS), cx = (Math.random() - 0.5) * 0.3, cz = (Math.random() - 0.5) * 0.3, tx = -(cz - LC.z), tz = cx - LC.x, tl = Math.hypot(tx, tz) || 1;
      dpos[k * 3] = cx; dpos[k * 3 + 1] = LAP_TOP + 0.03; dpos[k * 3 + 2] = cz; dvel[k] = [tx / tl * (1.2 + Math.random() * 1.6), 0.4 + Math.random(), tz / tl * (1.2 + Math.random() * 1.6), 1]; } }
    raf = requestAnimationFrame(frame);
  }
  w.TMPreform3D = { play: play, plan: plan };
})(window, document);
