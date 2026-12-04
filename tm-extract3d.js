/* ─────────────────────────────────────────────────────────────────────────────
   tm-extract3d.js — freeing the crystal from its rock, and cleaning it, in 3D (Ryan 2026-10-20 · realism pass 2026-10-21).

   The specimen is built the way the species really grows (tm-crystal.js):
     • the crystal GROWS OUT OF its host rock — its root is locked in the matrix, its termination stands free;
     • the habit is the species' own (beryl's flat-ended hexagon, quartz's six-faced point, tourmaline's striated
       rounded triangle, corundum's barrel, garnet's rhombic dodecahedron, fluorite's cube, kyanite's blade …);
     • the faces carry their real striations (across the prism for quartz, along it for tourmaline / beryl / topaz);
     • the host rock is the real one (black mica schist for emerald & kyanite, pegmatite for aquamarine & tourmaline,
       white marble for ruby, basalt for sapphire, ironstone for boulder opal …), with smaller crystals of the
       same species scattered on it where the species grows in clusters;
     • the colour is the stone's own body colour — the same one the design picker and inspection table render —
       a little cloudier at the root, clearest at the termination, the way rough really is.

   EXTRACT: work from the outside in — press on a piece of rock to set the chisel and HOLD (the strike meter charges),
     RELEASE in the green band. Too hard on a piece touching the crystal chips it (grade drops). Never hit the crystal.
   CLEAN: scrub the clay and iron-stained crust off; turn it with 🔄. Done at 92 % clean.

     TMExtract3D.play(host, { mode:'extract'|'clean', color, habit, striation, host:rockType, cluster, matrix, hardness, tolerance, loose })
       → Promise<{ score, chips, strikes, clean }>
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMExtract3D) return;
  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', _thr = null;
  function loadThree() { if (w.THREE) return Promise.resolve(w.THREE); if (!_thr) _thr = new Promise(function (ok, no) { var s = d.createElement('script'); s.src = THREE_URL; s.onload = function () { ok(w.THREE); }; s.onerror = function () { _thr = null; no(new Error('3D engine failed to load')); }; d.head.appendChild(s); }); return _thr; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var TAU = Math.PI * 2;
  function rnd(seed) { var s = seed || 1234567; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

  function play(host, o) { o = o || {}; return loadThree().then(function (T) { return new Promise(function (res) { run(T, host, o, res); }); }); }

  /* ── the crystal by habit — built along +Y (the c-axis), root at the bottom ── */
  function cyl(T, rt, rb, h, seg, y, open) { var g = new T.CylinderGeometry(rt, rb, h, seg, 1, !!open); g.translate(0, y, 0); return g; }
  function rhombicDodeca(T, s) {   // garnet: 12 rhombic faces (normals along the 12 face-diagonals of a cube)
    var pos = [], A = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (var i = 0; i < 3; i++) for (var j = i + 1; j < 3; j++) { var k = 3 - i - j; for (var si = -1; si <= 1; si += 2) for (var sj = -1; sj <= 1; sj += 2) {
      var ai = [0, 0, 0], aj = [0, 0, 0], c1 = [0, 0, 0], c2 = [0, 0, 0]; ai[i] = 2 * si; aj[j] = 2 * sj; c1[i] = si; c1[j] = sj; c1[k] = 1; c2[i] = si; c2[j] = sj; c2[k] = -1;
      var q = [ai, c1, aj, c2], n = [0, 0, 0]; n[i] = si; n[j] = sj;
      var e1 = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], e2 = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]], cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) q = [q[0], q[3], q[2], q[1]];
      [[0, 1, 2], [0, 2, 3]].forEach(function (t) { t.forEach(function (ix) { pos.push(q[ix][0] * s, q[ix][1] * s, q[ix][2] * s); }); }); } }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); return g;
  }
  function crystalGeo(T, habit, seed, zone) {
    var g, r = rnd(seed || 5);
    switch (habit) {
      case 'quartz': g = mergeGeos(T, [cyl(T, 0.3, 0.3, 1.05, 6, 0, true), (function () { var c = new T.ConeGeometry(0.3, 0.46, 6); c.translate(0, 0.755, 0); return c; })(), cyl(T, 0.3, 0.27, 0.08, 6, -0.565)]); break;   // six prism faces + six rhombohedral faces to a point; a broken root
      case 'beryl': g = mergeGeos(T, [cyl(T, 0.3, 0.3, 1.45, 6, 0, false), cyl(T, 0.24, 0.3, 0.06, 6, 0.755)]); break;   // flat basal pinacoid, a narrow bevel
      case 'tourmaline': { var tg = cyl(T, 0.32, 0.32, 1.35, 9, 0, false), tp = tg.attributes.position;
        for (var ti = 0; ti < tp.count; ti++) { var tv = new T.Vector3().fromBufferAttribute(tp, ti), a3 = Math.atan2(tv.z, tv.x), k3 = 1 + 0.13 * Math.cos(3 * a3); tp.setXYZ(ti, tv.x * k3, tv.y, tv.z * k3); }
        var tc = new T.ConeGeometry(0.34, 0.18, 9); tc.translate(0, 0.765, 0); g = mergeGeos(T, [tg, tc]); break; }
      case 'corundum': g = mergeGeos(T, [cyl(T, 0.2, 0.34, 0.5, 6, 0.25), cyl(T, 0.34, 0.24, 0.42, 6, -0.21)]); break;   // a six-sided barrel tapering to flat ends
      case 'ruby': g = cyl(T, 0.48, 0.48, 0.3, 6, 0); g.rotateX(0.15); break;   // a flat hexagonal plate
      case 'garnet': g = rhombicDodeca(T, 0.27); break;
      case 'cube': g = new T.BoxGeometry(0.72, 0.72, 0.72); g.rotateY(0.4); break;
      case 'octahedron': g = new T.OctahedronGeometry(0.55, 0); g.scale(1, 1.1, 1); break;
      case 'topaz': { var tz = cyl(T, 0.32, 0.32, 1.0, 8, 0, false); tz.scale(1, 1, 0.68); var tt = new T.ConeGeometry(0.32, 0.34, 8); tt.scale(1, 1, 0.4); tt.translate(0, 0.67, 0); g = mergeGeos(T, [tz, tt]); break; }   // lozenge prism, chisel top
      case 'zircon': g = mergeGeos(T, [cyl(T, 0.25, 0.25, 0.75, 4, 0, true), (function () { var c = new T.ConeGeometry(0.25, 0.3, 4); c.translate(0, 0.525, 0); return c; })(), (function () { var c = new T.ConeGeometry(0.25, 0.3, 4); c.rotateX(Math.PI); c.translate(0, -0.525, 0); return c; })()]); g.rotateY(Math.PI / 4); break;
      case 'blade': g = new T.BoxGeometry(0.46, 1.55, 0.11, 1, 6, 1); { var bp = g.attributes.position; for (var bi = 0; bi < bp.count; bi++) { var by = bp.getY(bi); if (by > 0.7) bp.setX(bi, bp.getX(bi) * 0.8); } } break;
      case 'olivine': { var ol = cyl(T, 0.34, 0.34, 0.55, 8, 0, false); ol.scale(1, 1, 0.75); var ot = new T.ConeGeometry(0.34, 0.22, 8); ot.scale(1, 1, 0.5); ot.translate(0, 0.385, 0); g = mergeGeos(T, [ol, ot]); break; }
      case 'pebble': g = new T.DodecahedronGeometry(0.58, 2); break;
      case 'nodule': g = new T.SphereGeometry(0.55, 20, 14); g.scale(1.2, 0.75, 0.9); break;
      case 'massive': g = new T.IcosahedronGeometry(0.6, 1); break;
      default: g = mergeGeos(T, [cyl(T, 0.3, 0.3, 1.05, 6, 0, true), (function () { var c = new T.ConeGeometry(0.3, 0.46, 6); c.translate(0, 0.755, 0); return c; })()]);
    }
    if (habit === 'pebble' || habit === 'nodule' || habit === 'massive') { var p = g.attributes.position, salt = r() * 50; for (var i = 0; i < p.count; i++) { var v = new T.Vector3().fromBufferAttribute(p, i), hs = Math.sin(v.x * 9.1 + v.y * 7.3 + v.z * 5.7 + salt); v.multiplyScalar(1 + hs * 0.05 + Math.cos(v.y * 5) * 0.04); if (habit === 'pebble') v.y *= 0.75; p.setXYZ(i, v.x, v.y, v.z); } }
    g = g.index ? g.toNonIndexed() : g;
    if (!g.attributes.uv || g.attributes.uv.count !== g.attributes.position.count) {   // planar UVs for the polyhedra
      var pp = g.attributes.position, uv = []; for (var u = 0; u < pp.count; u++) uv.push(pp.getX(u) + pp.getZ(u) * 0.5 + 0.5, pp.getY(u) + 0.5); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); }
    g.computeBoundingBox(); var bb = g.boundingBox; g.translate(0, -bb.min.y, 0); g.computeBoundingBox();   // root at y = 0
    // rough is cloudier and paler at the root, clearest and richest at the termination
    var P = g.attributes.position, H = g.boundingBox.max.y || 1, cols = [];
    var ZA = zone ? new T.Color(zone.a) : null, ZB = zone ? new T.Color(zone.b) : null, maxR = 1e-6; if (zone) for (var m0 = 0; m0 < P.count; m0++) maxR = Math.max(maxR, Math.hypot(P.getX(m0), P.getZ(m0)));
    for (var c = 0; c < P.count; c++) { var t = P.getY(c) / H, f = 0.66 + 0.34 * Math.pow(t, 0.8);
      if (zone) { var tz = zone.type === 'radial' ? Math.hypot(P.getX(c), P.getZ(c)) / maxR : t, k2 = clamp((tz - zone.at) / 0.12 + 0.5, 0, 1), zc = ZA.clone().lerp(ZB, k2); if (zc.convertSRGBToLinear) zc.convertSRGBToLinear(); cols.push(zc.r * f, zc.g * f, zc.b * f); }   // colour zoning: watermelon core/rind, amethyst tips, bicolour ends
      else cols.push(f, f, f); }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals(); return g;
  }
  function mergeGeos(T, list) {
    var pos = [], uv = []; list.forEach(function (g) { var gg = g.index ? g.toNonIndexed() : g, p = gg.attributes.position, u = gg.attributes.uv;
      for (var i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); } });
    var out = new T.BufferGeometry(); out.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); return out;
  }
  /* growth striations as a bump map: 'across' = lines across the prism (quartz), 'along' = down its length */
  function striTex(T, kind) {
    var c = d.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d'), r = rnd(31); x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 90; i++) { var p = r() * 256, wd = 0.5 + r() * 1.8; x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.55)'; if (kind === 'across') x.fillRect(0, p, 256, wd); else x.fillRect(p, 0, wd, 256); }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  /* ── host rocks, each painted the way it really looks ── */
  var HOST = {
    schist: { base: '#34343a', tint: 0x9a9aa4, foli: true, mica: '#e9ecf4', micaN: 900, bio: '#a07a3a' },
    pegmatite: { base: '#e6d8c4', tint: 0xd8cfc2, blocks: ['#efe4d4', '#e3b9a2', '#9d9890', '#f4efe6'], mica: '#d9d3c0', micaN: 260, needles: '#151515' },
    marble: { base: '#ece8e0', tint: 0xf0ece6, grains: true, vein: 'rgba(110,110,120,.35)' },
    basalt: { base: '#3b3b3e', tint: 0x8e8e94, vesicles: true, specks: '#6d8a3a' },
    lamprophyre: { base: '#3d4a42', tint: 0x8f9a90, mica: '#b89a5a', micaN: 300 },
    kimberlite: { base: '#4e5e5c', tint: 0x9aa8a6, clasts: '#7f8c80' },
    limestone: { base: '#cbbfa8', tint: 0xd6ccbc, pores: true, calcite: '#f6f1e6' },
    geode: { base: '#6f6c68', tint: 0xa8a49e, bands: 'rgba(225,222,215,.5)', vesicles: true },
    ironstone: { base: '#6e3d1e', tint: 0xb07a50, bands: '#8a5a2a' },
    sandstone: { base: '#d6c49e', tint: 0xe2d4b6, sand: true },
    claystone: { base: '#9b9b97', tint: 0xc0c0bc, sand: true },
    manganese: { base: '#211c1c', tint: 0x6a6262, patches: '#c85f78' },
    granite: { base: '#cdc3b8', tint: 0xd8d0c8, blocks: ['#e8ddd2', '#d4a99a', '#3a3a3a', '#f2eee8'] },
    gravel: { base: '#8a7a60', tint: 0xb8aa98, sand: true },
  };
  function hostTex(T, kind, seed) {
    var H = HOST[kind] || HOST.granite, c = d.createElement('canvas'); c.width = c.height = 512; var x = c.getContext('2d'), r = rnd(seed || 99);
    x.fillStyle = H.base; x.fillRect(0, 0, 512, 512);
    if (H.blocks) for (var b = 0; b < 160; b++) { x.fillStyle = H.blocks[Math.floor(r() * H.blocks.length)]; x.globalAlpha = 0.85; x.beginPath(); var bx = r() * 512, by = r() * 512, bs = 10 + r() * 46; for (var k = 0; k < 5; k++) { var a = k / 5 * TAU + r() * 0.6; x.lineTo(bx + Math.cos(a) * bs * (0.6 + r() * 0.5), by + Math.sin(a) * bs * (0.6 + r() * 0.5)); } x.fill(); x.globalAlpha = 1; }
    if (H.grains) for (var g = 0; g < 1500; g++) { var l = 220 + Math.floor(r() * 30); x.fillStyle = 'rgb(' + l + ',' + (l - 2) + ',' + (l - 6) + ')'; x.fillRect(r() * 512, r() * 512, 3 + r() * 7, 3 + r() * 7); }
    if (H.foli) for (var f = 0; f < 70; f++) { x.strokeStyle = 'rgba(' + (r() < 0.5 ? '120,120,130' : '15,15,20') + ',' + (0.25 + r() * 0.35) + ')'; x.lineWidth = 0.6 + r() * 2.5; x.beginPath(); var fy = r() * 512; for (var fx = 0; fx <= 512; fx += 16) { var yy = fy + Math.sin(fx / 40 + f) * 4 + Math.sin(fx / 130) * 9; fx ? x.lineTo(fx, yy) : x.moveTo(fx, yy); } x.stroke(); }
    if (H.vein) for (var v = 0; v < 7; v++) { x.strokeStyle = H.vein; x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(r() * 512, 0); for (var vk = 1; vk < 8; vk++) x.lineTo(r() * 512, vk * 73); x.stroke(); }
    if (H.vesicles) for (var ve = 0; ve < 120; ve++) { var vr = 1 + r() * 5, vx = r() * 512, vy = r() * 512; x.fillStyle = 'rgba(10,10,12,.85)'; x.beginPath(); x.arc(vx, vy, vr, 0, TAU); x.fill(); x.strokeStyle = 'rgba(160,160,170,.35)'; x.beginPath(); x.arc(vx, vy - 0.6, vr, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); }
    if (H.specks) for (var sp = 0; sp < 140; sp++) { x.fillStyle = H.specks; x.fillRect(r() * 512, r() * 512, 2 + r() * 3, 2 + r() * 3); }
    if (H.clasts) for (var cl = 0; cl < 60; cl++) { x.fillStyle = H.clasts; x.globalAlpha = 0.6; x.beginPath(); x.arc(r() * 512, r() * 512, 4 + r() * 16, 0, TAU); x.fill(); x.globalAlpha = 1; }
    if (H.pores) for (var po = 0; po < 500; po++) { x.fillStyle = 'rgba(80,70,55,.35)'; x.fillRect(r() * 512, r() * 512, 1.5, 1.5); }
    if (H.calcite) for (var ca = 0; ca < 30; ca++) { x.fillStyle = H.calcite; x.globalAlpha = 0.8; x.save(); x.translate(r() * 512, r() * 512); x.rotate(r() * 3); x.transform(1, 0, 0.5, 1, 0, 0); x.fillRect(-6, -4, 12, 8); x.restore(); x.globalAlpha = 1; }
    if (H.bands) for (var bd = 0; bd < 26; bd++) { x.strokeStyle = H.bands; x.globalAlpha = 0.22; x.lineWidth = 2 + r() * 6; x.beginPath(); x.arc(256 + (r() - 0.5) * 80, 620, 300 + bd * 14, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); x.globalAlpha = 1; }
    if (H.sand) for (var sd = 0; sd < 4000; sd++) { var sl = r(); x.fillStyle = 'rgba(' + (sl > 0.5 ? '255,250,235' : '50,40,25') + ',' + (0.08 + r() * 0.15) + ')'; x.fillRect(r() * 512, r() * 512, 1.5, 1.5); }
    if (H.patches) for (var pa = 0; pa < 40; pa++) { x.fillStyle = H.patches; x.globalAlpha = 0.75; x.beginPath(); x.arc(r() * 512, r() * 512, 6 + r() * 22, 0, TAU); x.fill(); x.globalAlpha = 1; }
    if (H.needles) for (var nd = 0; nd < 26; nd++) { x.strokeStyle = H.needles; x.lineWidth = 1.5 + r() * 2.5; var nx = r() * 512, ny = r() * 512, na = r() * TAU, nl = 20 + r() * 60; x.beginPath(); x.moveTo(nx, ny); x.lineTo(nx + Math.cos(na) * nl, ny + Math.sin(na) * nl); x.stroke(); }
    if (H.mica) for (var m = 0; m < (H.micaN || 300); m++) { x.fillStyle = r() < 0.15 && H.bio ? H.bio : H.mica; x.globalAlpha = 0.5 + r() * 0.5; x.save(); x.translate(r() * 512, r() * 512); x.rotate(r() * 0.4 - 0.2); x.fillRect(-2 - r() * 3, -0.6, 4 + r() * 6, 1.2 + r()); x.restore(); x.globalAlpha = 1; }
    for (var i = 0; i < 1800; i++) { x.fillStyle = 'rgba(' + (r() > 0.5 ? '255,255,255' : '0,0,0') + ',' + (0.03 + r() * 0.07) + ')'; x.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; if (T.sRGBEncoding !== undefined) t.encoding = T.sRGBEncoding; return t;
  }
  function rockTex(T, base, seed) {
    var c = d.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d'), r = rnd(seed || 99);
    x.fillStyle = base || '#7b6c5c'; x.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 1400; i++) { var a = r(); x.fillStyle = 'rgba(' + (a > 0.5 ? '255,255,255' : '0,0,0') + ',' + (0.04 + r() * 0.1) + ')'; x.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
    for (var k = 0; k < 14; k++) { x.strokeStyle = 'rgba(30,20,10,.25)'; x.beginPath(); x.moveTo(r() * 256, r() * 256); for (var j = 0; j < 4; j++) x.lineTo(r() * 256, r() * 256); x.stroke(); }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; if (T.sRGBEncoding !== undefined) t.encoding = T.sRGBEncoding; return t;
  }
  /** an angular rock fragment (fracture faces) */
  function fragment(T, sz, r) {
    var g = new T.IcosahedronGeometry(sz, 0), pa = g.attributes.position, salt = r() * 100;
    for (var k = 0; k < pa.count; k++) { var v = new T.Vector3().fromBufferAttribute(pa, k), hsh = Math.sin(v.x * 127.1 + v.y * 311.7 + v.z * 74.7 + salt) * 43758.5453; v.multiplyScalar(0.78 + (hsh - Math.floor(hsh)) * 0.44); pa.setXYZ(k, v.x, v.y, v.z); }
    g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g;
  }
  var EQUANT = { garnet: 1, cube: 1, octahedron: 1, ruby: 1, pebble: 1, nodule: 1, massive: 1, corundum: 0 };

  function run(T, host, o, resolve) {
    var EXTRACT = o.mode !== 'clean', hard = clamp(Number(o.hardness) || 7, 2, 10), tol = clamp(Number(o.tolerance) || 1, 0.6, 2.4);
    host.innerHTML = ''; host.style.position = 'relative';
    var cv = d.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;border-radius:12px;background:#0d0b09;cursor:crosshair'; host.appendChild(cv);
    var ui = d.createElement('div'); ui.style.cssText = 'position:absolute;inset:0;pointer-events:none;font:13px system-ui,sans-serif;color:#eee';
    ui.innerHTML = '<div id="x3-top" style="position:absolute;left:8px;right:8px;top:8px;display:flex;gap:6px;flex-wrap:wrap;text-shadow:0 1px 3px #000"></div>'
      + '<div id="x3-msg" style="position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);font-weight:900;font-size:18px;text-shadow:0 2px 6px #000;opacity:0;transition:opacity .2s;text-align:center"></div>'
      + '<div id="x3-bot" style="position:absolute;left:10px;right:10px;bottom:10px"></div>';
    host.appendChild(ui);
    var $ = function (id) { return ui.querySelector('#' + id); };
    var R = new T.WebGLRenderer({ canvas: cv, antialias: true }); R.setPixelRatio(Math.min(/Mobile|Android|iPhone/i.test(navigator.userAgent) ? 1.5 : 2, w.devicePixelRatio || 1));
    if (T.sRGBEncoding !== undefined) R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.85; R.physicallyCorrectLights = true;
    R.shadowMap.enabled = true;
    var sc = new T.Scene(); sc.background = new T.Color(0x0d0b09);
    var stu = w.TMFacet3D && w.TMFacet3D.studio ? w.TMFacet3D.studio(T, R) : null; if (stu) sc.environment = stu.env;
    var cam = new T.PerspectiveCamera(36, 1, 0.05, 60); cam.position.set(0, 1.6, 4.6); cam.lookAt(0, 0, 0);
    sc.add(new T.HemisphereLight(0xfff0d8, 0x2a1a0c, 0.7)); var key = new T.DirectionalLight(0xfff4e0, 2.8); key.position.set(2.5, 5, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); sc.add(key);
    var lamp = new T.PointLight(0xffc98a, 4, 9, 2); lamp.position.set(-2, 2.2, 2); sc.add(lamp);
    // the workbench: a scarred wooden top and a rubber mat (EXTRACT) or a tray of water (CLEAN)
    var bench = new T.Mesh(new T.PlaneGeometry(20, 20), new T.MeshStandardMaterial({ map: rockTex(T, '#3b2a1a', 4), color: 0x7a5a40, roughness: 0.85 })); bench.material.map.repeat.set(6, 6); bench.rotation.x = -Math.PI / 2; bench.position.y = -1.05; bench.receiveShadow = true; sc.add(bench);
    if (EXTRACT) { var mat2 = new T.Mesh(new T.CylinderGeometry(1.9, 1.9, 0.04, 48), new T.MeshStandardMaterial({ color: 0x141416, roughness: 1 })); mat2.position.y = -1.02; mat2.receiveShadow = true; sc.add(mat2); }
    else { var tray = new T.Mesh(new T.CylinderGeometry(1.8, 1.65, 0.3, 48, 1, true), new T.MeshStandardMaterial({ color: 0x59606a, metalness: 0.6, roughness: 0.4, side: T.DoubleSide })); tray.position.y = -0.9; sc.add(tray);
      var wat = new T.Mesh(new T.CircleGeometry(1.75, 48), new T.MeshPhysicalMaterial({ color: 0x9ab8c8, transparent: true, opacity: 0.35, roughness: 0.05, clearcoat: 1 })); wat.rotation.x = -Math.PI / 2; wat.position.y = -0.82; sc.add(wat); }
    var col = new T.Color(o.color || '#6fb3e8'); if (col.convertSRGBToLinear) col.convertSRGBToLinear();
    var spec = new T.Group(); sc.add(spec); if (!EXTRACT) spec.position.y = -0.38;
    var habit = o.loose ? 'pebble' : (o.habit === 'prism' || !o.habit ? 'quartz' : o.habit), EQ = !!EQUANT[habit];
    var cgeo = crystalGeo(T, habit, Math.floor((Number(o.seed) || 7) * 97) + 11, o.zone || null), CH = cgeo.boundingBox.max.y, CR = EQ ? 0.42 : (habit === 'blade' ? 0.24 : 0.31);
    var body = o.zone ? new T.Color(0xc8c8c8) : col.clone().multiplyScalar(0.62);   // rough is a body colour seen through a thick, slightly cloudy crystal — deeper than a thin facet
    var cmat = new T.MeshPhysicalMaterial({ color: body, vertexColors: true, roughness: o.loose ? 0.5 : 0.2, metalness: 0, transmission: 0.1, transparent: true, opacity: 0.99, envMapIntensity: 0.55, reflectivity: 0.25, clearcoat: o.loose ? 0 : 0.3, clearcoatRoughness: 0.2,
      emissive: o.zone ? new T.Color(0x0a0a0a) : col.clone().multiplyScalar(0.05), bumpMap: o.striation && !o.loose ? striTex(T, o.striation) : null, bumpScale: 0.012 });   // the stone's own body colour; striations where the species has them
    if (o.opaque) { cmat.transmission = 0; cmat.opacity = 1; cmat.transparent = false; cmat.color = new T.Color(0x07080a); cmat.roughness = 0.32; cmat.clearcoat = 0.35; cmat.clearcoatRoughness = 0.25; cmat.envMapIntensity = 0.45; cmat.reflectivity = 0.35; cmat.emissive = new T.Color(0); }   // opaque (schorl …): glassy black lustre, no light through
    var crystal = new T.Mesh(cgeo, cmat); crystal.castShadow = true;
    var crys = new T.Group(); crys.add(crystal); spec.add(crys);
    if (!EXTRACT || o.loose) { crystal.position.y = -CH / 2; if (!EQ) crys.rotation.z = Math.PI / 2 - 0.25; }
    else if (EQ) { crys.position.set(0.05, -0.62, 0); crys.rotation.set(0.35, 0.3, -0.2); }   // an equant crystal half-sunk in its rock
    else { crys.position.set(-0.32, -0.9, 0.05); crys.rotation.set(0.22, 0.2, -0.62); }   // a prism growing up out of the rock at an angle
    var scars = new T.Group(); crystal.add(scars);
    function flash(t, c) { var m = $('x3-msg'); m.innerHTML = t; m.style.color = c || '#fff'; m.style.opacity = '1'; clearTimeout(flash._t); flash._t = setTimeout(function () { m.style.opacity = '0'; }, 900); }
    function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {} }
    var ray = new T.Raycaster(), mv = new T.Vector2();
    function pickAt(e, list) { var r = cv.getBoundingClientRect(); mv.x = ((e.clientX - r.left) / r.width) * 2 - 1; mv.y = -((e.clientY - r.top) / r.height) * 2 + 1; ray.setFromCamera(mv, cam); return ray.intersectObjects(list, false)[0] || null; }
    // dust & debris
    var DUST = 120, dg = new T.BufferGeometry(), dp = new Float32Array(DUST * 3), dv = []; for (var q = 0; q < DUST; q++) { dp[q * 3 + 1] = -99; dv.push([0, 0, 0, 0]); }
    dg.setAttribute('position', new T.BufferAttribute(dp, 3));
    var dust = new T.Points(dg, new T.PointsMaterial({ color: EXTRACT ? 0xc9b9a0 : 0xbcd8e8, size: 0.05, transparent: true, opacity: 0.75, depthWrite: false })); sc.add(dust);
    function puff(p, n, sp) { for (var i = 0; i < n; i++) { var k = (puff.i = ((puff.i || 0) + 1) % DUST); dp[k * 3] = p.x; dp[k * 3 + 1] = p.y; dp[k * 3 + 2] = p.z; dv[k] = [(Math.random() - 0.5) * sp, Math.random() * sp, (Math.random() - 0.5) * sp + 0.4, 1]; } }
    var flying = [];
    var alive = true, raf = 0, last = performance.now(), t0 = last, spin = 0, autoRot = 0.25;
    function resize() { var r = host.getBoundingClientRect(); R.setSize(Math.max(200, r.width), Math.max(200, r.height), false); cam.aspect = Math.max(200, r.width) / Math.max(200, r.height); cam.updateProjectionMatrix(); cam.position.z = cam.aspect < 0.9 ? 5.8 : 4.6; }
    resize(); var ro = w.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(host);
    function stop() { if (!alive) return; alive = false; cancelAnimationFrame(raf); if (ro) ro.disconnect(); try { sc.traverse(function (x) { if (x.geometry) x.geometry.dispose(); if (x.material && x.material.dispose) x.material.dispose(); }); if (stu) stu.dispose(); R.dispose(); } catch (_) {} }

    var tick = function () {}, finished = false;
    if (EXTRACT) extract(); else clean();

    /* ───────── EXTRACT ───────── */
    function extract() {
      var r = rnd(Math.floor((Number(o.seed) || 7) * 1000) + 3), hostKind = o.loose ? 'gravel' : (o.host || 'granite'), rtex = hostTex(T, hostKind, 11 + Math.floor(r() * 50));
      var rmat = new T.MeshStandardMaterial({ map: rtex, roughness: 0.92, metalness: /schist|pegmatite|lamprophyre/.test(hostKind) ? 0.12 : 0, color: (HOST[hostKind] || HOST.granite).tint, flatShading: true });
      var chunks = [];
      spec.updateMatrixWorld(true);
      var root = crys.localToWorld(new T.Vector3(0, 0, 0)), tip = crys.localToWorld(new T.Vector3(0, CH, 0)), ax = tip.clone().sub(root), axL = ax.length(), axN = ax.clone().normalize();
      var e1 = new T.Vector3(0, 0, 1).cross(axN).normalize(), e2 = axN.clone().cross(e1).normalize();
      function axisDist(p) { var t = clamp(p.clone().sub(root).dot(axN) / axL, 0, 1); return { d: p.distanceTo(root.clone().addScaledVector(axN, t * axL)), t: t }; }
      function free(p, sz) { return !chunks.some(function (c) { return c.mesh.position.distanceTo(p) < (c.sz + sz) * 0.5; }); }
      function add(p, sz, contact) { var m = new T.Mesh(fragment(T, sz, r), rmat); m.position.copy(p); m.rotation.set(r() * 3, r() * 3, r() * 3); m.castShadow = m.receiveShadow = true; spec.add(m);
        chunks.push({ mesh: m, sz: sz, d: axisDist(p).d, contact: contact, hp: hard >= 8 ? 2 : 1, gone: false }); return chunks[chunks.length - 1]; }
      if (o.loose) {   // alluvial: a clump of gravel and clay round a rolled pebble
        for (var i = 0; i < 60 && chunks.length < 13; i++) { var u = r() * 2 - 1, th = r() * TAU, rad = 0.55 + r() * 0.35, s2 = Math.sqrt(1 - u * u), p0 = new T.Vector3(Math.cos(th) * s2 * rad * 1.15, u * rad * 0.8, Math.sin(th) * s2 * rad), sz0 = 0.2 + r() * 0.16; if (free(p0, sz0)) add(p0, sz0, rad < 0.85); }
      } else {
        var bury = EQ ? 0.55 : 0.42;
        // the rind: rock grown tight against the buried part of the crystal (these touch it — strike them gently)
        for (var ri = 0; ri < 90 && chunks.length < 11; ri++) { var t0 = 0.04 + r() * bury, an = r() * TAU, szr = 0.15 + r() * 0.1, pr = root.clone().addScaledVector(axN, t0 * axL).addScaledVector(e1, Math.cos(an) * (CR + szr * 0.55)).addScaledVector(e2, Math.sin(an) * (CR + szr * 0.55));
          if (free(pr, szr)) add(pr, szr, true); }
        // the host rock mass the crystal grew from
        var cen = root.clone().add(new T.Vector3(0.1, 0.02, 0));
        for (var mi = 0; mi < 600 && chunks.length < 34; mi++) { var szm = 0.24 + r() * 0.18, pm = new T.Vector3(cen.x + (r() * 2 - 1) * 1.05, cen.y + (r() * 2 - 1) * 0.42, cen.z + (r() * 2 - 1) * 0.75);
          var q = (pm.x - cen.x) / 1.05, q2 = (pm.y - cen.y) / 0.45, q3 = (pm.z - cen.z) / 0.78; if (q * q + q2 * q2 + q3 * q3 > 1 || pm.y < -0.98 + szm * 0.4) continue;
          var ad = axisDist(pm); if (ad.d < CR + szm * 0.45 && ad.t > 0.02) continue; if (ad.t > bury + 0.1 && ad.d < CR + szm) continue;
          if (free(pm, szm)) add(pm, szm, ad.d < CR + szm * 0.75 && ad.t <= bury + 0.1); }
        // where the species grows in clusters, smaller crystals of it sit on the rock (they come away with their piece)
        if (o.cluster) { var tops = chunks.filter(function (c) { return !c.contact && c.mesh.position.y > root.y - 0.15; }).slice(0, 4);
          tops.forEach(function (c, k) { var sm = new T.Mesh(cgeo, cmat); var sc0 = 0.22 + r() * 0.16; sm.scale.setScalar(sc0); var hold = new T.Group(); hold.add(sm); c.mesh.add(hold);
            hold.position.set(0, c.sz * 0.55, 0); hold.rotation.set((r() - 0.5) * 0.9, r() * 3, (r() - 0.5) * 0.9); hold.quaternion.premultiply(c.mesh.quaternion.clone().invert()); sm.castShadow = true; }); }
      }
      chunks.sort(function (a, b) { return b.d - a.d; });
      var strikes = 0, clean = 0, chips = 0, held = null, charge = 0, dir = 1;
      var GREEN = [0.52 - 0.09 * tol, 0.52 + 0.09 * tol], WEAK = GREEN[0];
      function exposed(c) { var out = chunks.filter(function (x) { return !x.gone && x !== c && x.d > c.d + 0.12 && x.mesh.position.distanceTo(c.mesh.position) < 0.62; }); return out.length <= 1; }
      function hud() {
        var left = chunks.filter(function (c) { return !c.gone; }).length;
        $('x3-top').innerHTML = '<span style="background:rgba(0,0,0,.55);border:1px solid rgba(255,216,107,.5);border-radius:8px;padding:3px 8px;color:#ffd86b;font-weight:800">' + (o.loose ? '🪨 Gravel clump' : '⛏️ Host rock') + '</span>'
          + '<span style="background:rgba(0,0,0,.55);border-radius:8px;padding:3px 8px">' + left + ' pieces left</span><span style="background:rgba(0,0,0,.55);border-radius:8px;padding:3px 8px">strikes ' + strikes + ' · clean ' + clean + '</span>'
          + (chips ? '<span style="background:rgba(120,20,20,.75);border-radius:8px;padding:3px 8px">💔 crystal chipped ×' + chips + '</span>' : '');
        $('x3-bot').innerHTML = '<div style="text-align:center;font-size:12px;color:#d8cba8;margin-bottom:6px;text-shadow:0 1px 3px #000">' + (held ? 'Release in the <b style="color:#7cff9b">green</b> to strike' : '<b>Press &amp; hold</b> on a piece of rock (outer pieces first) — release in the <b style="color:#7cff9b">green</b>. Never hit the crystal.') + '</div>'
          + '<div style="position:relative;height:20px;border-radius:10px;overflow:hidden;background:#1d1a14;border:1px solid rgba(255,216,107,.45)"><div style="position:absolute;top:0;bottom:0;left:0;width:' + GREEN[0] * 100 + '%;background:linear-gradient(90deg,#3a3326,#7a6a40)"></div>'
          + '<div style="position:absolute;top:0;bottom:0;left:' + GREEN[0] * 100 + '%;width:' + (GREEN[1] - GREEN[0]) * 100 + '%;background:linear-gradient(90deg,#2a8f45,#58e07e,#2a8f45)"></div><div style="position:absolute;top:0;bottom:0;left:' + GREEN[1] * 100 + '%;right:0;background:linear-gradient(90deg,#8a1f1f,#e04545)"></div>'
          + '<div id="x3-mk" style="position:absolute;top:-3px;bottom:-3px;width:4px;margin-left:-2px;background:#fff;box-shadow:0 0 8px #fff;left:' + charge * 100 + '%"></div></div>'
          + '<div style="display:flex;justify-content:space-between;font-size:10px;color:#a99d84;margin-top:2px"><span>tap</span><span>✓ clean break</span><span>too hard</span></div>';
      }
      hud();
      cv.addEventListener('pointerdown', function (e) {
        var hit = pickAt(e, chunks.filter(function (c) { return !c.gone; }).map(function (c) { return c.mesh; }).concat([crystal]));
        if (hit && hit.object !== crystal && !chunks.some(function (c) { return c.mesh === hit.object; })) { var pp = hit.object; while (pp && !chunks.some(function (c) { return c.mesh === pp; })) pp = pp.parent; if (pp) hit = { object: pp, point: hit.point }; }
        if (!hit) return;
        if (hit.object === crystal) { chips++; strikes++; buzz([60, 40, 60]); flash('💔 You hit the crystal!', '#ff7070'); scar(hit.point); hud(); return; }
        var c = chunks.find(function (x) { return x.mesh === hit.object; });
        if (!exposed(c)) { flash('Work from the outside in — clear the pieces around it first', '#ffd86b'); c.mesh.position.add(new T.Vector3(0, 0.01, 0)); return; }
        held = { c: c, p: hit.point.clone() }; charge = 0; dir = 1; try { cv.setPointerCapture(e.pointerId); } catch (_) {} hud();
      });
      var release = function () { if (!held) return; var c = held.c, p = held.p, v = charge; held = null; strikes++; autoRot = 0;
        if (v < WEAK) { flash('Weak — it holds', '#ffd86b'); puff(p, 4, 0.6); c.mesh.rotation.z += 0.04; }
        else if (v <= GREEN[1]) { c.hp--; clean++; if (c.hp <= 0) pop(c, p, 1); else { flash('✓ Cracked — once more', '#7cff9b'); puff(p, 8, 0.8); } }
        else { pop(c, p, 1.8); if (c.contact) { chips++; buzz([60, 40, 60]); flash('💔 Too hard — the crystal chipped!', '#ff7070'); scar(p); } else flash('Too hard — shattered', '#ff9a5c'); }
        charge = 0; hud(); checkDone(); };
      cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
      function pop(c, p, f) { c.gone = true; buzz(20); if (f <= 1) flash('✓ Clean break', '#7cff9b'); puff(p, 18, 1.4 * f);
        var dirv = c.mesh.position.clone().normalize(); flying.push({ m: c.mesh, v: dirv.multiplyScalar(1.6 * f).add(new T.Vector3(0, 1.6, 0.6)), w: new T.Vector3(Math.random() * 6, Math.random() * 6, 0), t: 0 }); }
      function scar(p) { var local = crystal.worldToLocal(p.clone()), m = new T.Mesh(new T.CircleGeometry(0.06 + Math.random() * 0.04, 7), new T.MeshStandardMaterial({ color: 0xf4f0ea, roughness: 0.9, transparent: true, opacity: 0.85, side: T.DoubleSide }));
        m.position.copy(local); m.lookAt(local.clone().multiplyScalar(2)); scars.add(m); }
      function checkDone() {
        if (chunks.some(function (c) { return !c.gone && c.contact; })) return;
        chunks.forEach(function (c) { if (!c.gone) pop(c, c.mesh.position.clone(), 0.6); });
        var score = clamp((strikes ? clean / strikes : 1) * 1.08 - chips * 0.18, 0, 1);
        flash('✨ Free! ' + Math.round((strikes ? clean / strikes : 1) * 100) + '% clean strikes' + (chips ? ' · ' + chips + ' chip' + (chips > 1 ? 's' : '') : ''), '#ffd86b');
        held = null; finish({ score: score, chips: chips, strikes: strikes });
      }
      tick = function (dt) { if (held) { charge += dir * dt * (0.75 + hard * 0.035); if (charge >= 1) { charge = 1; dir = -1; } if (charge <= 0) { charge = 0; dir = 1; } var mk = $('x3-mk'); if (mk) mk.style.left = charge * 100 + '%'; } };
    }

    /* ───────── CLEAN ───────── */
    function clean() {
      /* (2026-10-21) Cleaning, done the way collectors do it:
         • the BRUSH (stiff nylon) scrubs off loose clay and iron-stained crust;
         • packed dirt in cracks and re-entrant angles needs the PICK — steel on hard stones (Mohs ≥ 5.5),
           a wooden pick on softer ones, because steel scratches anything below about Mohs 5;
         • TURN the stone any way — drag with ✋, or ⟲ / ⇅ flip — so the ends and the back can be reached.
         Progress counts only the crust that's really on the stone, so 100% is always reachable. */
      var SZ = 256, uvMask = d.createElement('canvas'); uvMask.width = uvMask.height = SZ; var mx = uvMask.getContext('2d'), r = rnd(77);
      // where the crystal's surface really maps onto the texture (only there can dirt be — or be scrubbed)
      (function () { var uv = cgeo.attributes.uv; mx.fillStyle = '#fff'; for (var i = 0; i < uv.count; i += 3) { mx.beginPath(); for (var j = 0; j < 3; j++) { var u0 = uv.getX(i + j) * SZ, v0 = (1 - uv.getY(i + j)) * SZ; j ? mx.lineTo(u0, v0) : mx.moveTo(u0, v0); } mx.closePath(); mx.fill(); } })();
      function layer() { var c0 = d.createElement('canvas'); c0.width = c0.height = SZ; return c0; }
      var clay = layer(), crev = layer(), xc = clay.getContext('2d'), xv = crev.getContext('2d');
      xc.fillStyle = '#fff'; for (var bl = 0; bl < 30; bl++) { var bx = r() * SZ, by = r() * SZ, brd = 18 + r() * 30; xc.beginPath(); for (var bk = 0; bk <= 12; bk++) { var ba = bk / 12 * TAU, rr2 = brd * (0.7 + r() * 0.5); xc.lineTo(bx + Math.cos(ba) * rr2, by + Math.sin(ba) * rr2); } xc.fill(); }
      xv.strokeStyle = '#fff'; xv.lineCap = 'round'; for (var cr = 0; cr < 9; cr++) { xv.lineWidth = 3 + r() * 3; xv.beginPath(); var cx0 = r() * SZ, cy0 = r() * SZ; xv.moveTo(cx0, cy0); for (var ck = 0; ck < 4; ck++) { cx0 += (r() - 0.5) * 50; cy0 += (r() - 0.5) * 50; xv.lineTo(cx0, cy0); } xv.stroke(); }   // packed dirt along cracks & re-entrants
      [xc, xv].forEach(function (x0) { x0.globalCompositeOperation = 'destination-in'; x0.drawImage(uvMask, 0, 0); x0.globalCompositeOperation = 'source-over'; });
      var c = layer(), x = c.getContext('2d'), am = new T.CanvasTexture(c);
      function compose() { x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, SZ, SZ); x.globalCompositeOperation = 'lighter'; x.drawImage(clay, 0, 0); x.drawImage(crev, 0, 0); x.globalCompositeOperation = 'source-over'; am.needsUpdate = true; }
      compose();
      var dtex = rockTex(T, o.loose ? '#8a6a4a' : '#7a5a3a', 5);
      var dmat = new T.MeshStandardMaterial({ map: dtex, alphaMap: am, transparent: true, roughness: 1, color: 0xb08a60, depthWrite: true });
      var shell = new T.Mesh(cgeo.clone(), dmat); shell.scale.setScalar(1.025); crystal.add(shell);
      function amount(cv0) { var s0 = d.createElement('canvas'); s0.width = s0.height = 64; var sx = s0.getContext('2d'); sx.drawImage(cv0, 0, 0, 64, 64); var px = sx.getImageData(0, 0, 64, 64).data, t = 0; for (var i = 3; i < px.length; i += 4) t += px[i]; return t; }   // alpha = how much dirt is left
      var clay0 = Math.max(1, amount(clay)), crev0 = Math.max(1, amount(crev)), tot0 = clay0 + crev0;
      var cleanPct = 0, clayLeft = 1, crevLeft = 1, scrubs = 0, done = false, down = false, tool = 'brush', scratches = 0, soft = hard < 5.5, last = null;
      function measure() { var a = amount(clay), b = amount(crev); clayLeft = a / clay0; crevLeft = b / crev0; cleanPct = 1 - (a + b) / tot0; }
      function hud() {
        var tb = function (id, lab, t2) { return '<button data-t="' + id + '" style="min-height:40px;padding:6px 10px;border-radius:8px;border:1px solid ' + (tool === id ? '#7cff9b' : 'rgba(255,215,0,.5)') + ';background:' + (tool === id ? 'rgba(46,160,90,.35)' : 'rgba(255,215,0,.1)') + ';color:#ffe39a;font-weight:700" title="' + t2 + '">' + lab + '</button>'; };
        $('x3-top').innerHTML = '<span style="background:rgba(0,0,0,.55);border:1px solid rgba(255,216,107,.5);border-radius:8px;padding:3px 8px;color:#ffd86b;font-weight:800">🪥 Clean the rough</span><span style="background:rgba(0,0,0,.55);border-radius:8px;padding:3px 8px">' + Math.round(cleanPct * 100) + '% clean</span>'
          + '<span style="background:rgba(0,0,0,.55);border-radius:8px;padding:3px 8px">clay ' + Math.round((1 - clayLeft) * 100) + '% · crevices ' + Math.round((1 - crevLeft) * 100) + '%</span>' + (scratches ? '<span style="background:rgba(120,20,20,.75);border-radius:8px;padding:3px 8px">scratched ×' + scratches + '</span>' : '');
        $('x3-bot').innerHTML = '<div style="text-align:center;font-size:12px;color:#d8cba8;margin-bottom:6px;text-shadow:0 1px 3px #000">' + (tool === 'turn' ? '✋ Drag to turn the stone any way: left/right spins it, up/down tips it over.' : tool === 'pick' ? (soft ? '🪵 Wooden pick (steel would scratch this soft stone): drag along the dark packed dirt in the cracks.' : '🪡 Steel pick: drag along the dark packed dirt in the cracks. The brush can\'t shift it.') : '🪥 Brush: drag over the crust to scrub it off.') + ' Done at 95%.</div>'
          + '<div style="height:12px;border-radius:6px;overflow:hidden;background:#1d1a14;border:1px solid rgba(255,216,107,.4)"><div style="height:100%;width:' + Math.round(cleanPct * 100) + '%;background:linear-gradient(90deg,#4aa0c8,#9be2ff)"></div></div>'
          + '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:6px;pointer-events:auto">' + tb('brush', '🪥 Brush', 'Scrub loose clay and crust') + tb('pick', soft ? '🪵 Pick' : '🪡 Pick', 'Pick packed dirt out of cracks') + tb('turn', '✋ Turn', 'Drag to turn the stone on any axis')
          + '<button data-r="spin" style="min-height:40px;padding:6px 10px;border-radius:8px;border:1px solid rgba(255,215,0,.5);background:rgba(255,215,0,.1);color:#ffd700;font-weight:700" title="Turn a quarter">⟲ ¼</button>'
          + '<button data-r="flip" style="min-height:40px;padding:6px 10px;border-radius:8px;border:1px solid rgba(255,215,0,.5);background:rgba(255,215,0,.1);color:#ffd700;font-weight:700" title="Flip it end over end">⇅ Flip</button></div>';
        Array.prototype.forEach.call(ui.querySelectorAll('[data-t]'), function (b0) { b0.onclick = function () { tool = b0.getAttribute('data-t'); cv.style.cursor = tool === 'turn' ? 'grab' : 'crosshair'; hud(); }; });
        Array.prototype.forEach.call(ui.querySelectorAll('[data-r]'), function (b0) { b0.onclick = function () { turnBy(b0.getAttribute('data-r') === 'flip' ? 0 : Math.PI / 2, b0.getAttribute('data-r') === 'flip' ? Math.PI : 0, true); }; });
      }
      // free rotation: spin about the vertical, tip about the camera's horizontal — the stone turns any way
      var qGoal = spec.quaternion.clone();
      function turnBy(yaw, pitch, animate) { var qy = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw), qx = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), pitch); qGoal.premultiply(qy).premultiply(qx); if (!animate) spec.quaternion.copy(qGoal); }
      measure(); hud();
      function erase(cv0, u, v, rad, strength) { var x0 = cv0.getContext('2d'); x0.globalCompositeOperation = 'destination-out'; var g = x0.createRadialGradient(u, v, 1, u, v, rad); g.addColorStop(0, 'rgba(0,0,0,' + strength + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); x0.fillStyle = g; x0.beginPath(); x0.arc(u, v, rad, 0, TAU); x0.fill(); x0.globalCompositeOperation = 'source-over'; }
      function scrub(e) {
        var hit = pickAt(e, [shell]); if (!hit || !hit.uv) return; scrubs++;
        var u = hit.uv.x * SZ, v = (1 - hit.uv.y) * SZ, rb = 16 + 6 * tol;
        if (tool === 'brush') { erase(clay, u, v, rb, 0.55); erase(crev, u, v, rb * 0.6, 0.04); }   // a brush barely touches packed crevice dirt
        else { erase(crev, u, v, soft ? 7 : 9, soft ? 0.5 : 0.8); erase(clay, u, v, 6, 0.4);
          }
        compose();
        if (scrubs % 5 === 0) { puff(hit.point, 3, 0.5); measure(); hud(); if (cleanPct >= 0.95 && !done) { done = true; shell.visible = false; cmat.roughness = Math.max(0.08, cmat.roughness - 0.08); flash('✨ Clean — you can see into the crystal now', '#7cff9b');
          var secs = (performance.now() - t0) / 1000; finish({ score: clamp(1 - Math.max(0, secs - 35) / 140 - scratches * 0.08, 0.5, 1), clean: cleanPct }); } }
      }
      cv.addEventListener('pointerdown', function (e) { down = true; autoRot = 0; spin = 0; last = { x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} if (tool !== 'turn') scrub(e); else cv.style.cursor = 'grabbing'; });
      cv.addEventListener('pointermove', function (e) { if (!down) return; if (tool === 'turn') { var w0 = cv.clientWidth || 400; turnBy((e.clientX - last.x) / w0 * 4, (e.clientY - last.y) / w0 * 4, false); last = { x: e.clientX, y: e.clientY }; } else scrub(e); });
      var up = function () { down = false; if (tool === 'turn') cv.style.cursor = 'grab'; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      tick = function (dt) { autoRot = 0; spec.quaternion.slerp(qGoal, Math.min(1, dt * 8)); };
      host.__clean = { state: function () { return { pct: cleanPct, clay: clayLeft, crev: crevLeft, tool: tool }; }, tool: function (t) { tool = t; hud(); }, turn: turnBy, scrubUV: function (u, v) { if (tool === 'brush') { erase(clay, u * SZ, v * SZ, 40, 1); erase(crev, u * SZ, v * SZ, 20, 0.04); } else { erase(crev, u * SZ, v * SZ, 30, 1); } compose(); measure(); hud(); } };   // (tests)
    }

    function finish(res) { if (finished) return; finished = true; setTimeout(function () { stop(); resolve(res); }, 1500); }
    (function frame(t) {
      if (!alive) return; raf = requestAnimationFrame(frame); if (!host.isConnected) { stop(); return; }
      var dt = Math.min(0.05, (t - last) / 1000); last = t; tick(dt);
      if (EXTRACT) { autoRot = Math.min(0.25, autoRot + dt * 0.05); spec.rotation.y += dt * autoRot + (spin > 0 ? Math.min(spin, dt * 3) : 0); } if (spin > 0) spin = Math.max(0, spin - dt * 3);
      flying.forEach(function (f) { f.t += dt; f.v.y -= 6 * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotation.x += f.w.x * dt; f.m.rotation.y += f.w.y * dt; if (f.m.position.y < -0.95) { f.m.position.y = -0.95; f.v.multiplyScalar(0.4); f.v.y = Math.abs(f.v.y) * 0.3; } if (f.t > 2.2) f.m.visible = false; });
      for (var k = 0; k < DUST; k++) { var vv = dv[k]; if (!vv[3]) continue; vv[1] -= 2.2 * dt; dp[k * 3] += vv[0] * dt; dp[k * 3 + 1] += vv[1] * dt; dp[k * 3 + 2] += vv[2] * dt; if (dp[k * 3 + 1] < -1) { vv[3] = 0; dp[k * 3 + 1] = -99; } }
      dg.attributes.position.needsUpdate = true;
      R.render(sc, cam);
    })(last);
  }

  w.TMExtract3D = { play: play };
})(window, document);
