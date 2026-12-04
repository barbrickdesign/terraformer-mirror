/* ─────────────────────────────────────────────────────────────────────────────
   tm-gemart.js — real-looking gemstone, crystal and mineral pictures for every item in the game,
   instead of emoji coloured circles.

   • Rough crystals are grown the way crystallographers draw them: each mineral's real crystal system
     and its common forms (faces given as plane normals from the Miller indices, e.g. quartz = hexagonal
     prism {10-10} + rhombohedra {10-11}/{01-11}; garnet = dodecahedron {110} + trapezohedron {211};
     zircon = tetragonal prism {100} + bipyramid {101}; topaz = orthorhombic prisms {110}/{120} + {111}/{021}
     + basal {001}; calcite = cleavage rhombohedron {10-14}; tetrahedrite = tetrahedron {111}; stibnite =
     striated orthorhombic needles…). The solid is the intersection of those half-spaces, shaded with an
     environment light: glassy stones show internal facets, metals reflect their colour, worn river
     pebbles get a frosted skin, striations are drawn on the faces that really carry them.
   • Cut stones are ray-traced through real Gem Bot design tables (TMGemRender) with each gem's real
     refractive index, dispersion and body colour; opaque stones are domed cabochons.
   • Opals (black, white, crystal, boulder, fire, matrix, jelly, Welo, hyalite, …), agates (fortification,
     Montana moss, blue lace, Botswana, Laguna, Lake Superior, crazy lace, dendritic, fire, eye, onyx,
     carnelian, thunder egg, geode agate), geodes, nuggets, native copper/silver wire, ores, ingots.

     TMGemArt.url(itemOrKey, px, opts)  → data: URL (cached)
     TMGemArt.html(itemOrKey, px, opts) → <img …> (or the item's emoji if it isn't a stone/mineral)
     TMGemArt.resolve(item)             → { key, cut, … } description, or null
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMGemArt) return;
  var TAU = Math.PI * 2;

  /* ── small helpers ── */
  function rng(seed) { var h = 2166136261; seed = String(seed); for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () { h += 0x6D2B79F5; var t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  function col(c) { return typeof c === 'string' ? hex(c) : c; }
  function rgba(c, a) { return 'rgba(' + Math.round(Math.max(0, Math.min(1, c[0])) * 255) + ',' + Math.round(Math.max(0, Math.min(1, c[1])) * 255) + ',' + Math.round(Math.max(0, Math.min(1, c[2])) * 255) + ',' + (a == null ? 1 : a) + ')'; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function smooth(e0, e1, x) { var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
  function hsl(h, s, l) { h = ((h % 1) + 1) % 1; function f(n) { var k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); } return [f(0), f(8), f(4)]; }
  function canvas(S) { var c = d.createElement('canvas'); c.width = c.height = S; return c; }

  /* ── a convex crystal = intersection of half-spaces  n·x ≤ d  (n unit, d = distance from centre) ── */
  function P(n, dd, tag) { return { n: norm(n), d: dd, tag: tag }; }
  function solid(planes) {
    var N = planes.length, V = [];
    for (var i = 0; i < N; i++) for (var j = i + 1; j < N; j++) for (var k = j + 1; k < N; k++) {
      var a = planes[i], b = planes[j], c = planes[k], bc = cross(b.n, c.n), det = dot(a.n, bc); if (Math.abs(det) < 1e-9) continue;
      var ca = cross(c.n, a.n), ab = cross(a.n, b.n), x = [(a.d * bc[0] + b.d * ca[0] + c.d * ab[0]) / det, (a.d * bc[1] + b.d * ca[1] + c.d * ab[1]) / det, (a.d * bc[2] + b.d * ca[2] + c.d * ab[2]) / det], ok = true;
      for (var q = 0; q < N && ok; q++) if (dot(planes[q].n, x) > planes[q].d + 1e-7) ok = false;
      if (ok && !V.some(function (v) { return Math.abs(v[0] - x[0]) + Math.abs(v[1] - x[1]) + Math.abs(v[2] - x[2]) < 1e-6; })) V.push(x);
    }
    var F = [];
    planes.forEach(function (p) {
      var on = V.filter(function (v) { return Math.abs(dot(p.n, v) - p.d) < 1e-6; }); if (on.length < 3) return;
      var c = [0, 0, 0]; on.forEach(function (v) { c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; }); c = mul(c, 1 / on.length);
      var u = norm(Math.abs(p.n[1]) < 0.9 ? cross(p.n, [0, 1, 0]) : cross(p.n, [1, 0, 0])), vv = cross(p.n, u);
      on.sort(function (A, B) { var a1 = Math.atan2(dot([A[0] - c[0], A[1] - c[1], A[2] - c[2]], vv), dot([A[0] - c[0], A[1] - c[1], A[2] - c[2]], u)), b1 = Math.atan2(dot([B[0] - c[0], B[1] - c[1], B[2] - c[2]], vv), dot([B[0] - c[0], B[1] - c[1], B[2] - c[2]], u)); return a1 - b1; });
      F.push({ n: p.n, pts: on, tag: p.tag, c: c });
    });
    return F;
  }
  // crystal-form builders (y = the c axis)
  function ring(n, az0, tilt, dd, tag, sign) {   // n faces round the c axis, normals tilted `tilt` from the c axis (90° = prism)
    var out = [], th = tilt * Math.PI / 180; for (var i = 0; i < n; i++) { var a = (az0 + i * 360 / n) * Math.PI / 180; out.push(P([Math.sin(th) * Math.cos(a), (sign || 1) * Math.cos(th), Math.sin(th) * Math.sin(a)], typeof dd === 'function' ? dd(i) : dd, tag)); } return out; }
  function termAt(n, az0, tilt, r, h, tag, sign, k) {   // termination faces that start where the prism (inradius r) reaches height h
    var th = tilt * Math.PI / 180; return ring(n, az0, tilt, function (i) { return (Math.sin(th) * r + Math.cos(th) * Math.abs(h)) * (k ? k(i) : 1); }, tag, sign); }
  function perms(v) { var out = [], s = {}; [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].forEach(function (p) { [1, -1].forEach(function (a) { [1, -1].forEach(function (b) { [1, -1].forEach(function (c) {
    var x = [v[p[0]] * a, v[p[1]] * b, v[p[2]] * c], k = x.join(','); if (!s[k]) { s[k] = 1; out.push(x); } }); }); }); }); return out; }
  function form(v, dd, tag) { return perms(v).map(function (n) { return P(n, dd, tag); }); }
  function tetra(dd, neg, tag) { var s = neg ? -1 : 1; return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(function (n) { return P(mul(n, s), dd, tag); }); }
  function blob(R, n, rough, seed) { var r = rng(seed), out = []; for (var i = 0; i < n; i++) { var z = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - z * z); out.push(P([s * Math.cos(a), z, s * Math.sin(a)], R * (1 - rough * r()), 'b')); } return out; }
  function scaleP(planes, sx, sy, sz) { return planes.map(function (p) { var n = [p.n[0] / sx, p.n[1] / sy, p.n[2] / sz], l = Math.hypot(n[0], n[1], n[2]); return { n: [n[0] / l, n[1] / l, n[2] / l], d: p.d / l, tag: p.tag }; }); }

  /* ── shading: a soft studio environment (bright sky, a soft box upper-left, dark ground) ── */
  var LIGHT = norm([-0.5, 0.75, 0.55]), BOX = norm([-0.45, 0.6, 0.65]);
  function env(r) { var sky = 0.1 + 0.75 * smooth(-0.25, 0.6, r[1]), box = Math.pow(Math.max(0, dot(r, BOX)), 24) * 2.2, rim = Math.pow(Math.max(0, dot(r, norm([0.7, 0.2, -0.3]))), 8) * 0.5; return sky + box + rim; }
  /* lustre: how a surface returns light (k = highlight strength, p = sharpness, t = threshold, amb = shadow fill, sh = face gradient) */
  var LUS = {
    adamantine: { k: 1.5, p: 2.6, t: 0.45, amb: 0.22, sh: 1.14, tint: [1, 1, 1], fire: 1 },   // diamond, zircon, cerussite: hard bright flashes with fire
    vitreous: { k: 1, p: 1.8, t: 0.5, amb: 0.26, sh: 1.1, tint: [1, 1, 1] },                // glass-like: quartz, beryl, topaz
    resinous: { k: 0.7, p: 1.2, t: 0.45, amb: 0.3, sh: 1.06, tint: [1, 0.9, 0.7] },         // amber-like warm sheen: sphalerite, sulphur
    pearly: { k: 0.55, p: 0.9, t: 0.3, amb: 0.36, sh: 1.05, tint: [1, 1, 1], irid: 1 },      // mica, talc, apophyllite basal faces: soft pastel shimmer
    silky: { k: 0.8, p: 1.1, t: 0.35, amb: 0.32, sh: 1.12, tint: [1, 0.98, 0.92] },          // fibrous: satin spar, tiger's eye
    waxy: { k: 0.35, p: 0.8, t: 0.4, amb: 0.4, sh: 1.03, tint: [1, 1, 0.96] },               // chalcedony, turquoise, jade
    greasy: { k: 0.45, p: 0.9, t: 0.4, amb: 0.38, sh: 1.04, tint: [1, 1, 0.95] },            // nepheline, serpentine
    dull: { k: 0.05, p: 1, t: 0.8, amb: 0.42, sh: 1.0, tint: [1, 1, 1] },                    // earthy: clay, chalk
  };
  function lusOf(str) { str = String(str || '').toLowerCase(); if (/^metallic|^metallic/.test(str)) return 'metallic'; if (/submetallic/.test(str) && !/adamantine/.test(str)) return 'submetallic'; if (/adamantine/.test(str)) return 'adamantine';
    if (/resinous/.test(str)) return 'resinous'; if (/pearly/.test(str) && !/vitreous/.test(str.split(' to ')[0])) return 'pearly'; if (/silky|satin/.test(str)) return 'silky'; if (/waxy/.test(str)) return 'waxy'; if (/greasy/.test(str)) return 'greasy'; if (/dull|earthy/.test(str)) return 'dull'; return 'vitreous'; }
  function rot(v, R) {   // R = [rx, ry, rz] (applied y, then x, then z)
    var x = v[0], y = v[1], z = v[2], c, s;
    c = Math.cos(R[1]); s = Math.sin(R[1]); var x1 = x * c + z * s, z1 = -x * s + z * c;
    c = Math.cos(R[0]); s = Math.sin(R[0]); var y2 = y * c - z1 * s, z2 = y * s + z1 * c;
    c = Math.cos(R[2]); s = Math.sin(R[2]); return [x1 * c - y2 * s, x1 * s + y2 * c, z2]; }
  /* draw a set of crystals: items = [{F: faces, m: material, R: rotation, at: [x,y,z], s: scale}] */
  function drawCrystals(ctx, S, items, opt) {
    opt = opt || {}; var all = [];
    items.forEach(function (it) {
      var R = it.R || [0.35, 0.5, -0.2], sc = it.s || 1, at = it.at || [0, 0, 0]; it._vr = null;
      it._f = it.F.map(function (f) { return { n: rot(f.n, R), p: f.pts.map(function (p) { var q = rot(p, R); return [q[0] * sc + at[0], q[1] * sc + at[1], q[2] * sc + at[2]]; }), tag: f.tag, n0: f.n, c0: f.c }; });
      it._f.forEach(function (f) { f.p.forEach(function (p) { all.push(p); }); });
      it._z = at[2];
    });
    var VW = w.__TMGA && w.__TMGA.VIEW, tl = (opt.tilt || 0) - (VW ? 0.25 : 0), yw = opt.yaw || 0;
    if (tl || yw) {   // look down onto a specimen (its rock base) instead of side-on
      var ct = Math.cos(tl), stt = Math.sin(tl), cy0 = Math.cos(yw), sy0 = Math.sin(yw), vt = function (v) { var x1 = v[0] * cy0 + v[2] * sy0, z1 = -v[0] * sy0 + v[2] * cy0; return [x1, v[1] * ct - z1 * stt, v[1] * stt + z1 * ct]; };
      all.length = 0; items.forEach(function (it) { var zs = 0, nz = 0; it._vr = vt; it._f.forEach(function (f) { f.n = vt(f.n); f.p = f.p.map(function (p) { var q = vt(p); all.push(q); zs += q[2]; nz++; return q; }); }); it._z = zs / Math.max(1, nz); }); }
    if (VW) {   // 360° viewer: turn the whole scene about its centre (lights stay put, so the stone sparkles as it turns)
      w.__TMGA.VIEW_USED = true; var C = [0, 0, 0]; all.forEach(function (p) { C[0] += p[0]; C[1] += p[1]; C[2] += p[2]; }); C = mul(C, 1 / Math.max(1, all.length));
      var cyw = Math.cos(VW.yaw), syw = Math.sin(VW.yaw), cp = Math.cos(VW.pitch), sp = Math.sin(VW.pitch);
      var vr = function (v) { var x1 = v[0] * cyw + v[2] * syw, z1 = -v[0] * syw + v[2] * cyw; return [x1, v[1] * cp - z1 * sp, v[1] * sp + z1 * cp]; };
      var rmax = 0; all.forEach(function (p) { rmax = Math.max(rmax, Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2])); });
      items.forEach(function (it) { var zs = 0, nz = 0, pv = it._vr; it._vr = pv ? function (v) { return vr(pv(v)); } : vr; it._f.forEach(function (f) { f.n = vr(f.n); f.p = f.p.map(function (p) { var q = vr([p[0] - C[0], p[1] - C[1], p[2] - C[2]]); zs += q[2]; nz++; return q; }); }); it._z = zs / Math.max(1, nz); }); layer(items);
      var fitV = (opt.fit || 0.84) * S / (2 * rmax || 1);
      var X = function (p) { return S / 2 + p[0] * fitV; }, Y = function (p) { return S / 2 - p[1] * fitV; };
      if (opt.shadow !== false) shadowEllipse(ctx, S, S / 2 + rmax * fitV * 1.02, rmax * fitV * 0.8);
      return paintItems(ctx, S, items, X, Y);
    }
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; all.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var fit = (opt.fit || 0.84) * S / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    function X(p) { return S / 2 + (p[0] - cx) * fit; } function Y(p) { return S / 2 - (p[1] - cy) * fit + (opt.dy || 0) * S; }
    if (opt.shadow !== false) shadowEllipse(ctx, S, S / 2 - (y0 - cy) * fit + S * 0.015, (x1 - x0) * fit * 0.55);
    layer(items); paintItems(ctx, S, items, X, Y);
  }
  // specimens: the host rock (base) is one layer; a crystal growing out of the side facing us is drawn in front of it, one on the far side behind it
  function layer(items) { if (!items.some(function (it) { return it.base; })) return;
    items.forEach(function (it) { if (it.base) it._z = 0; else if (it.up) { var u = it._vr ? it._vr(it.up) : it.up; it._z = (u[2] > -0.28 ? 1000 : -1000) + it._z; } }); }
  function paintItems(ctx, S, items, X, Y) {
    items.slice().sort(function (a, b) { return (a._z + (a.zb || 0)) - (b._z + (b.zb || 0)); }).forEach(function (it) {
      var m = it.m, base = col(m.c), clar = m.clear || 0, lw = Math.max(0.6, S / 240);
      function path(f) { ctx.beginPath(); f.p.forEach(function (p, i) { if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); }); ctx.closePath(); }
      function faceCol(f) {
        var n = f.n, V = [0, 0, 1], ndv = dot(n, V), R = [2 * ndv * n[0], 2 * ndv * n[1], 2 * ndv * n[2] - 1], e = env(R), dif = Math.max(0, dot(n, LIGHT));
        var c = m.zone ? col(m.zone(f, base)) : base, out;
        var lt = m.lusType || (w.__TMGA && w.__TMGA.LUS) || (m.metal ? 'metallic' : null), L = LUS[lt] || LUS.vitreous, et = e / (1 + 0.45 * e) * 1.35;   // tone-mapped reflection: bright faces never blow out to white
        if (m.metal || lt === 'metallic') out = mul(c, 0.2 + 0.95 * et + 0.18 * dif);
        else if (lt === 'submetallic') out = mix(mul(c, 0.25 + 0.6 * dif), mul(c, 0.1 + 0.8 * et), 0.5);
        else { out = mul(c, L.amb + (1 - L.amb) * 0.8 * dif); if (clar) out = mix(out, mul(c, 0.45 + 0.6 * ((Math.sin((f.c0 ? f.c0[0] * 7 + f.c0[1] * 5 + f.c0[2] * 3 : 0)) + 1) / 2)), clar * 0.4); }
        if (lt !== 'metallic' && !m.metal) {
          var sp = Math.min(0.62, (m.lus == null ? 0.5 : m.lus) * L.k * Math.pow(Math.max(0, e - L.t), L.p) * 0.5), tint = L.tint;
          if (L.irid) { var hh = (Math.atan2(n[2], n[0]) / (2 * Math.PI) + n[1] * 0.4 + 1) % 1; tint = mix([1, 1, 1], hsl(hh, 0.7, 0.75), 0.6); }
          if (L.fire && sp > 0.15) { var hf = ((f.c0 ? f.c0[0] * 3.1 + f.c0[1] * 1.7 : 0) % 1 + 1) % 1; tint = mix([1, 1, 1], hsl(hf, 0.9, 0.6), 0.35); }
          out = mix(out, tint, sp); }
        return { c: out, e: e, sh: L.sh };
      }
      if (clar > 0 && !m.ghost) it._f.forEach(function (f) { if (f.n[2] >= 0 || f.tag === 'cut') return; path(f); ctx.fillStyle = rgba(mul(base, 0.55 + 0.4 * Math.max(0, -f.n[1])), 0.9); ctx.fill(); });
      it._f.forEach(function (f) {
        if (f.n[2] < 1e-3 || f.tag === 'cut') return; var s = faceCol(f), pts = f.p.map(function (p) { return [X(p), Y(p)]; }), a = m.ghost || 1 - clar * 0.5;   // ghost = a clear outer growth zone you can see the inner zones through
        var mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9; pts.forEach(function (q) { mnx = Math.min(mnx, q[0]); mxx = Math.max(mxx, q[0]); mny = Math.min(mny, q[1]); mxy = Math.max(mxy, q[1]); });
        var gr = ctx.createLinearGradient(mnx, mny, mxx, mxy); gr.addColorStop(0, rgba(mul(s.c, s.sh || 1.1), a)); gr.addColorStop(0.55, rgba(s.c, a)); gr.addColorStop(1, rgba(mul(s.c, m.metal ? 0.6 : 0.82), a));
        path(f); ctx.fillStyle = gr; ctx.fill();
        if (m.stri && m.stri(f)) { var sd = rot(m.stri(f), it.R || [0.35, 0.5, -0.2]); if (it._vr) sd = it._vr(sd); var dx = sd[0], dy = -sd[1], L = Math.hypot(dx, dy); if (L > 0.05) { dx /= L; dy /= L;
          ctx.save(); path(f); ctx.clip(); var nx = -dy, ny = dx, span = Math.hypot(mxx - mnx, mxy - mny), cxm = (mnx + mxx) / 2, cym = (mny + mxy) / 2, gap = S / (m.striGap || 46);
          for (var o = -span; o <= span; o += gap) { ctx.beginPath(); ctx.moveTo(cxm + nx * o - dx * span, cym + ny * o - dy * span); ctx.lineTo(cxm + nx * o + dx * span, cym + ny * o + dy * span);
            ctx.strokeStyle = (Math.round(o / gap) % 2) ? 'rgba(255,255,255,' + (m.striA || 0.16) + ')' : 'rgba(0,0,0,' + ((m.striA || 0.16) * 1.25) + ')'; ctx.lineWidth = lw; ctx.stroke(); } ctx.restore(); } }
        if (m.frost) { ctx.save(); path(f); ctx.clip(); var rr = rng(f.c0 ? f.c0.join(',') : 'x'); for (var k = 0; k < S * m.frost * 1.6; k++) { ctx.fillStyle = rr() < 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)'; ctx.fillRect(mnx + rr() * (mxx - mnx), mny + rr() * (mxy - mny), lw * 1.3, lw * 1.3); } ctx.restore(); }
        if (s.e > 1.55 && !m.frost && (m.lusType || '') !== 'dull' && (m.lusType || '') !== 'waxy') { var gx = pts.reduce(function (t, q) { return t + q[0]; }, 0) / pts.length, gy = pts.reduce(function (t, q) { return t + q[1]; }, 0) / pts.length, gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, S * 0.09);
          gg.addColorStop(0, 'rgba(255,255,255,' + Math.min(0.75, (s.e - 1.2) * 0.8) + ')'); gg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.save(); path(f); ctx.clip(); ctx.fillStyle = gg; ctx.fillRect(0, 0, S, S); ctx.restore(); }
        path(f); ctx.strokeStyle = m.metal ? rgba(mul(s.c, 0.55), 0.6) : (m.edge || 'rgba(255,255,255,' + (0.12 + 0.3 * (m.lus == null ? 0.5 : m.lus)) + ')'); ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
      });
      if (m.after) { if (w.__TMGA) w.__TMGA.AFTER_USED = true; m.after(ctx, it, X, Y, S); }
    });
  }

  /* ── crystal habits (mindat / Dana: crystal system + common forms) ── */
  var H = {};
  // quartz, trigonal: hexagonal prism m{10-10} + major r{10-11} and minor z{01-11} rhombohedra (52° from c); prism faces striated across
  H.quartz = function (o) { o = o || {}; var r = o.r || 0.42, h = o.h == null ? 0.9 : o.h, b = o.b == null ? -1.0 : o.b;
    return solid(ring(6, 0, 90, r, 'm').concat(termAt(6, 0, 51.8, r, h, 'r', 1, function (i) { return i % 2 ? 1.06 : 1; }), [P([0.18, -1, 0.1], -b, 'base')])); };
  // beryl, hexagonal: prism m{10-10} + basal pinacoid c{0001} + small bevels p{10-11}
  H.beryl = function (o) { o = o || {}; var r = 0.42, h = o.h || 0.95; return solid(ring(6, 0, 90, r, 'm').concat([P([0, 1, 0], h, 'c'), P([0, -1, 0], h, 'c')], termAt(6, 0, 45, r, h - 0.08, 'p', 1), termAt(6, 0, 45, r, h - 0.08, 'p', -1))); };
  // corundum, trigonal: flat hexagonal tablets — basal c{0001}, prism a{11-20}, rhombohedron r{10-11} (57.6° from c)
  H.corundum = function (o) { o = o || {}; var r = o.r || 0.8, t = o.t || 0.18;
    var pl = ring(6, 30, 90, r, 'a').concat([P([0, 1, 0], t, 'c'), P([0, -1, 0], t, 'c')], termAt(3, 0, 57.6, r * 0.93, t * 0.6, 'r', 1), termAt(3, 60, 57.6, r * 0.93, t * 0.6, 'r', -1));
    if (o.barrel) pl = pl.concat(termAt(6, 30, 72, r * 0.98, t * 0.4, 'w', 1), termAt(6, 30, 72, r * 0.98, t * 0.4, 'w', -1));
    if (o.worn) pl = pl.concat(blob(r * 1.02, 26, 0.06, 'cw' + r));
    return solid(pl); };
  // garnet, cubic: rhombic dodecahedron d{110} with trapezohedron n{211} on the edges
  H.garnet = function (o) { o = o || {}; var pl = form([1, 1, 0], 1, 'd').concat(form([2, 1, 1], o.trap || 1.06, 'n')); if (o.worn) pl = pl.concat(form([1, 0, 0], 1.18, 'w'), form([1, 1, 1], 1.13, 'w'), blob(1.1, 30, 0.04, 'gw')); return solid(pl); };
  H.cube = function (o) { o = o || {}; return solid(form([1, 0, 0], 1, 'a').concat(form([1, 1, 1], o.oct || 1.6, 'o'))); };
  H.pyrite = function () { return solid(form([1, 0, 0], 1, 'a').concat(form([2, 1, 0], 1.12, 'e'))); };
  H.octa = function (o) { o = o || {}; return solid(form([1, 1, 1], 1, 'o').concat(form([1, 1, 0], o.dod || 1.12, 'd'))); };
  H.cubocta = function () { return solid(form([1, 0, 0], 1, 'a').concat(form([1, 1, 1], 1.3, 'o'))); };
  H.tetra = function () { return solid(tetra(1, 0, 't').concat(tetra(2.2, 1, 't2'), form([1, 0, 0], 1.1, 'a'))); };
  // calcite, trigonal: the cleavage rhombohedron {10-14} (faces 44.6° from c)
  H.rhomb = function (o) { o = o || {}; var t = o.tilt || 44.6; return solid(ring(3, 90, t, 1, 'r', 1).concat(ring(3, 30, t, 1, 'r', -1), o.c ? [P([0, 1, 0], o.c, 'c'), P([0, -1, 0], o.c, 'c')] : [])); };
  // tourmaline, trigonal: curved triangular prism (trigonal {10-10} + hexagonal {11-20}), striated lengthwise, rhombohedral top, flat base
  H.tourmaline = function (o) { o = o || {}; var r = 0.4, h = o.h || 1.1; return solid(ring(3, 90, 90, r, 'm').concat(ring(6, 30, 90, r * 1.12, 'a'), ring(3, 270, 90, r * 1.45, 'm2'), termAt(3, 90, 47, r, h, 'r', 1), [P([0, -1, 0], h * 0.9, 'c'), P([0, 1, 0], h + 0.16, 'c')])); };
  // zircon, tetragonal: prism {100} (+{110}) capped by the bipyramid {101} (42° from c)
  H.zircon = function (o) { o = o || {}; var r = 0.42, h = o.h || 0.55; return solid(ring(4, 0, 90, r, 'a').concat(ring(4, 45, 90, r * 1.18, 'm'), termAt(4, 0, 47.8, r, h, 'p', 1), termAt(4, 0, 47.8, r, h, 'p', -1))); };
  // topaz, orthorhombic: prisms m{110} & l{120} (striated lengthwise), basal cleavage c{001}, pyramids o{111}, f{021}
  H.topaz = function () { var a = 4.65, b = 8.8, c = 8.39, r = 0.45, h = 0.75, pl = [];
    [[1 / a, 1 / b], [2 / a, 1 / b]].forEach(function (q, i) { [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (s) { pl.push(P([s[0] * q[0], 0, s[1] * q[1]], r * (i ? 1.03 : 1), 'm')); }); });
    pl.push(P([0, 0, 1], r * 1.45, 'b'), P([0, 0, -1], r * 1.45, 'b'), P([0, 1, 0], h + 0.32, 'c'), P([0, -1, 0], h, 'x'));
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (s) { pl.push(P([s[0] / a, 1 / c, s[1] / b], 0.62, 'o')); }); pl.push(P([0, 1 / c, 2 / b], 0.72, 'f'), P([0, 1 / c, -2 / b], 0.72, 'f'));
    return solid(pl); };
  // kyanite, triclinic: long flattened blades
  H.blade = function (o) { o = o || {}; return solid([P([1, 0, 0], 0.32, 'a'), P([-1, 0, 0], 0.32, 'a'), P([0, 0, 1], 0.08, 'b'), P([0, 0, -1], 0.08, 'b'), P([0.25, 1, 0.05], o.h || 1.4, 'e'), P([-0.15, -1, 0], o.h || 1.4, 'e'), P([0.6, 0, 1], 0.3, 'k'), P([-0.6, 0, -1], 0.3, 'k')]); };
  // stibnite, orthorhombic: long striated prisms {110}, steep pyramids
  H.needle = function (o) { o = o || {}; var r = o.r || 0.06, h = o.h || 1.6; return solid(ring(4, 45, 90, r, 'm').concat(ring(2, 0, 90, r * 1.25, 'b'), termAt(4, 45, 72, r, h, 'p', 1), [P([0, -1, 0], h * 0.2, 'x')])); };
  // muscovite, monoclinic (pseudo-hexagonal): a "book" of cleavage sheets
  H.book = function () { return solid(ring(6, 30, 90, 0.8, 'm').concat([P([0, 1, 0], 0.24, 'c'), P([0, -1, 0], 0.24, 'c')], ring(6, 30, 83, 0.82, 'm'))); };
  // orthoclase feldspar / monazite, monoclinic: b{010}, m{110}, c{001} and x{-101} tilted by β
  H.mono = function (o) { o = o || {}; var b = 116 * Math.PI / 180; return solid([P([0, 0, 1], o.w || 0.42, 'b'), P([0, 0, -1], o.w || 0.42, 'b'), P([Math.cos(0.5), 0, Math.sin(0.5)], 0.62, 'm'), P([Math.cos(0.5), 0, -Math.sin(0.5)], 0.62, 'm'), P([-Math.cos(0.5), 0, Math.sin(0.5)], 0.62, 'm'), P([-Math.cos(0.5), 0, -Math.sin(0.5)], 0.62, 'm'),
    P([-Math.cos(b), Math.sin(b), 0], 0.75, 'c'), P([Math.cos(b), -Math.sin(b), 0], 0.75, 'c'), P([0.7, 0.75, 0], 0.85, 'x'), P([-0.7, -0.75, 0], 0.85, 'x')]); };
  // chrysoberyl, orthorhombic: thick tablets (often twinned into pseudo-hexagonal "trillings")
  H.chryso = function () { return solid(ring(6, 0, 90, 0.75, 'a').concat([P([0, 1, 0], 0.22, 'c'), P([0, -1, 0], 0.22, 'c')], termAt(6, 0, 62, 0.75, 0.1, 'o', 1), termAt(6, 0, 62, 0.75, 0.1, 'o', -1))); };
  H.lump = function (o) { o = o || {}; return solid(scaleP(blob(1, o.n || 34, o.rough || 0.18, o.seed || 'lump'), o.sx || 1.15, o.sy || 0.8, o.sz || 1)); };
  H.ingot = function () { return solid([P([0, 1, 0], 0.3, 't'), P([0, -1, 0], 0.3, 'b'), P([0, 0.35, 1], 0.55, 's'), P([0, 0.35, -1], 0.55, 's'), P([1, 0.3, 0], 1.0, 'e'), P([-1, 0.3, 0], 1.0, 'e')]); };

  /* ── 2-D painters for things that aren't crystals ── */
  function noisePath(ctx, cx, cy, rx, ry, amp, seed, n) { var r = rng(seed), k = n || 48, ph = [r() * TAU, r() * TAU, r() * TAU]; ctx.beginPath();
    for (var i = 0; i <= k; i++) { var a = i / k * TAU, f = 1 + amp * (0.5 * Math.sin(a * 2 + ph[0]) + 0.3 * Math.sin(a * 3 + ph[1]) + 0.2 * Math.sin(a * 5 + ph[2])); var x = cx + Math.cos(a) * rx * f, y = cy + Math.sin(a) * ry * f; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.closePath(); }
  function shadowEllipse(ctx, S, y, rx) { var g = ctx.createRadialGradient(S / 2, y, 1, S / 2, y, rx); g.addColorStop(0, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.save(); ctx.translate(S / 2, y); ctx.scale(1, 0.22); ctx.translate(-S / 2, -y); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(S / 2, y, rx, 0, TAU); ctx.fill(); ctx.restore(); }
  function sphere(ctx, x, y, r, c, metal) { c = col(c); var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
    g.addColorStop(0, rgba(mix(c, [1, 1, 1], metal ? 0.75 : 0.55))); g.addColorStop(0.35, rgba(mul(c, metal ? 1.05 : 1))); g.addColorStop(0.85, rgba(mul(c, metal ? 0.35 : 0.55))); g.addColorStop(1, rgba(mul(c, metal ? 0.6 : 0.4)));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  function gloss(ctx, cx, cy, rx, ry, k) { ctx.save(); var g = ctx.createRadialGradient(cx - rx * 0.35, cy - ry * 0.45, 0, cx - rx * 0.35, cy - ry * 0.45, rx * 0.7); g.addColorStop(0, 'rgba(255,255,255,' + (0.75 * (k || 1)) + ')'); g.addColorStop(0.35, 'rgba(255,255,255,' + (0.18 * (k || 1)) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fill(); ctx.restore(); }
  function domeShade(ctx, cx, cy, rx, ry) { var g = ctx.createRadialGradient(cx, cy - ry * 0.2, rx * 0.2, cx, cy, Math.max(rx, ry) * 1.02); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.75, 'rgba(0,0,0,.12)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = g; ctx.fill(); }
  /* play-of-color: patches of pure spectral colour (diffraction from silica spheres) */
  function playOfColor(ctx, S, o, r) {
    if (!o.round) return mosaic(ctx, S, o, r);
    var n = o.cells || 60, sz = (o.size || 0.12) * S, hues = o.hues || [0, 0.08, 0.16, 0.33, 0.5, 0.62, 0.75];
    ctx.save();
    for (var i = 0; i < n; i++) { var x = r() * S, y = r() * S, s = sz * (0.4 + r() * 0.9), h = hues[Math.floor(r() * hues.length)] + (r() - 0.5) * 0.04, c = hsl(h, 0.95, o.light || 0.55), al = o.alpha || 0.95;
      var g = ctx.createRadialGradient(x - s * 0.3, y - s * 0.3, 0, x, y, s); g.addColorStop(0, rgba(mix(c, [1, 1, 1], 0.2), al)); g.addColorStop(0.7, rgba(c, al * 0.85)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill(); }
    ctx.restore(); }
  /* harlequin / broad-flash / pinfire: a Voronoi mosaic of colour grains, each with its own hue and a rolling flash streak */
  function mosaic(ctx, S, o, r) {
    var L = Math.max(32, Math.min(200, Math.round(S / 2.5))), cv = canvas(L), x = cv.getContext('2d'), img = x.createImageData(L, L), D = img.data, n = o.cells || 80, hues = o.hues || [0, 0.06, 0.13, 0.3, 0.36, 0.5, 0.58, 0.66, 0.75], seeds = [];
    for (var i = 0; i < n; i++) { var h = hues[Math.floor(r() * hues.length)] + (r() - 0.5) * 0.05, on = r() < (o.cover || 0.82), a = r() * TAU;
      seeds.push({ x: r() * L, y: r() * L, c: hsl(h, 1, (o.light || 0.52) + (r() - 0.5) * 0.12), on: on, b: 0.55 + r() * 0.45, dx: Math.cos(a), dy: Math.sin(a), f: 0.25 + r() * 0.6, ph: r() * TAU }); }
    var cell = L / Math.sqrt(n), al = o.alpha || 0.95;
    for (var py = 0; py < L; py++) for (var px = 0; px < L; px++) { var d1 = 1e9, d2 = 1e9, k1 = null;
      for (var j = 0; j < n; j++) { var q = seeds[j], ddx = q.x - px, ddy = q.y - py, dd = ddx * ddx + ddy * ddy; if (dd < d1) { d2 = d1; d1 = dd; k1 = q; } else if (dd < d2) d2 = dd; }
      var p = (py * L + px) * 4; if (!k1.on) { D[p + 3] = 0; continue; }
      var edge = (Math.sqrt(d2) - Math.sqrt(d1)) / cell, v = k1.b * smooth(0.02, 0.22, edge) * (0.55 + 0.45 * Math.sin((px * k1.dx + py * k1.dy) * k1.f + k1.ph));
      D[p] = Math.round(k1.c[0] * 255); D[p + 1] = Math.round(k1.c[1] * 255); D[p + 2] = Math.round(k1.c[2] * 255); D[p + 3] = Math.round(255 * al * Math.max(0, Math.min(1, v * 1.25))); }
    x.putImageData(img, 0, 0); ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = o.blend || 'source-over'; ctx.drawImage(cv, 0, 0, S, S); ctx.restore(); }

  // 2-D painting on top of a crystal can't turn with it in the 360° viewer — record when it's used
  function flag(fn) { return function () { if (w.__TMGA) w.__TMGA.FLAT_USED = true; return fn.apply(this, arguments); }; }
  w.__TMGA = { rng: rng, norm: norm, dot: dot, hex: hex, col: col, rgba: rgba, mix: mix, mul: mul, hsl: hsl, canvas: canvas, P: P, solid: solid, ring: ring, termAt: termAt, form: form, blob: blob, scaleP: scaleP,
    drawCrystals: drawCrystals, LUS: LUS, lusOf: lusOf, H: H, noisePath: flag(noisePath), shadowEllipse: shadowEllipse, sphere: flag(sphere), gloss: flag(gloss), domeShade: domeShade, playOfColor: flag(playOfColor), TAU: TAU, smooth: smooth };
})(window, document);

/* ── part 2: the catalogue — what every stone and mineral in the game looks like ── */
(function (w, d) {
  'use strict';
  var G = w.__TMGA; if (!G || w.TMGemArt) return;
  var H = G.H, TAU = G.TAU, rng = G.rng, col = G.col, rgba = G.rgba, mix = G.mix, mul = G.mul, cross = function (a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; };
  var DZ = {"round":{"n":"12-20 Round Brilliant","t":{"pavilion":[["1",43.0,"02-08-12-16-22-26-32-36-40-46-50-56-60-64-70-74-80-84-88-94"],["g1",90.0,"02-08-12-16-22-26-32-36-40-46-50-56-60-64-70-74-80-84-88-94"],["2",41.0,"96-10-14-24-34-38-48-58-62-72-82-86"]],"crown":[["1",39.0,"02-08-12-16-22-26-32-36-40-46-50-56-60-64-70-74-80-84-88-94"],["2",37.0,"96-10-14-24-34-38-48-58-62-72-82-86"],["3",27.0,"96-10-14-24-34-38-48-58-62-72-82-86"],["4",0.0,"Table"]]}},"cushion":{"n":"Basic Barion Cushion","t":{"crown":[["a",44.0,"02-22-26-46-50-70-74-94"],["b",44.0,"08-16-32-40-56-64-80-88"],["c",34.0,"02-22-26-46-50-70-74-94"],["d",34.0,"08-16-32-40-56-64-80-88"],["e",24.0,"02-22-26-46-50-70-74-94"],["f",24.0,"08-16-32-40-56-64-80-88"],["g",0.0,"Table"]],"pavilion":[["1",41.0,"96-24-48-72"],["2",42.74,"03-21-27-45-51-69-75-93"],["3",43.33,"06-18-30-42-54-66-78-90"],["4",43.0,"08-16-32-40-56-64-80-88"],["5",60.0,"02-22-26-46-50-70-74-94"],["G1",90.0,"02-22-26-46-50-70-74-94"],["G2",90.0,"08-16-32-40-56-64-80-88"]]}},"oldmine":{"n":"Bold Mine Cut","t":{"pavilion":[["1",90.0,"02-22-26-46-50-70-74-94"],["2",65.77,"02-22-26-46-50-70-74-94"],["3",53.54,"96-24-48-72"],["4",41.0,"96-06-12-18-24-30-36-42-48-54-60-66-72-78-84-90"]],"crown":[["a",40.0,"02-22-26-46-50-70-74-94"],["b",30.0,"04-20-28-44-52-68-76-92"],["c",20.0,"08-16-32-40-56-64-80-88"],["d",0.0,"Table"]]}},"octagon":{"n":"BCA","t":{"pavilion":[["1",41.97,"96-12-24-36-48-60-72-84"],["g",90.0,"96-12-24-36-48-60-72-84"],["2",39.0,"02-14-26-38-50-62-74-86"]],"crown":[["a",30.0,"96-12-24-36-48-60-72-84"],["b",25.64,"08-20-32-44-56-68-80-92"],["T",0.0,"Table"]]}},"hexagon":{"n":"Barion Hex Mix","t":{"crown":[["1",34.0,"96-16-32-48-64-80"],["2",24.0,"02-14-34-46-66-78"],["3",7.4,"17-31-49-63-81-95"],["4",0.0,"Table"],["5",90.0,"96-16-32-48-64-80"]],"pavilion":[["6",66.88,"16-48-80"],["7",57.43,"96-32-64"],["8",55.3,"12-20-44-52-76-84"],["9",52.45,"10-22-42-54-74-86"],["10",55.3,"01-31-33-63-65-95"],["11",54.17,"02-30-34-62-66-94"],["12",55.77,"96-32-64"],["13",28.0,"16-48-80"],["14",39.77,"12-20-44-52-76-84"],["15",42.18,"14-18-46-50-78-82"]]}},"triangle":{"n":"Equilateral Barion Triangle","t":{"pavilion":[["g1",90.0,"16-48-80"],["2",75.0,"16-48-80"],["1",44.0,"04-12-20-28-36-44-52-60-68-76-84-92"],["3",41.0,"08-24-40-56-72-88"]],"crown":[["b",18.0,"04-28-36-60-68-92"],["d",0.0,"Table"],["c",18.0,"15-17-47-49-79-81"],["e",25.19,"16-48-80"],["a",40.0,"16-48-80"]]}},"square":{"n":"Glorion Square C","t":{"pavilion":[["",90.0,"96-24-48-72"],["",61.3,"96-24-48-72"],["",56.2,"96-24-48-72"],["",51.0,"96-24-48-72"],["",46.0,"96-24-48-72"],["",41.0,"96-24-48-72"]],"crown":[["",49.9,"96-24-48-72"],["2",35.0,"96-24-48-72"],["3",25.3,"01-49"],["4",15.8,"04-52"],["5",22.8,"22-70"],["6",0.0,"Table"]]}},"dodecagon":{"n":"BARION DODECA 3","t":{"pavilion":[["1",48.13,"04-12-20-28-36-44-52-60-68-76-84-92"],["2",90.0,"04-12-20-28-36-44-52-60-68-76-84-92"],["3",43.79,"05-11-21-27-37-43-53-59-69-75-85-91"],["4",41.06,"96-16-32-48-64-80"],["5",42.32,"08-24-40-56-72-88"]],"crown":[["A",42.0,"04-12-20-28-36-44-52-60-68-76-84-92"],["B",35.0,"96-16-32-48-64-80"],["C",20.0,"96-16-32-48-64-80"],["D",0.0,"Table"]]}},"emerald":{"n":"Cut Corner Rectangle","t":{"pavilion":[["G1",90.0,"24-72"],["G2",90.0,"96-48"],["G3",90.0,"12-36-60-84"],["1",79.0,"96-48"],["2",59.0,"46-94"],["3",79.0,"12-60"],["4",51.0,"44-92"],["5",47.0,"42-90"],["6",50.0,"36-84"],["7",57.41,"26-74"],["8",47.0,"36-84"],["9",34.68,"36-84"],["10",35.6,"12-60"],["11",65.86,"24-72"]],"crown":[["a",70.0,"96-48"],["b",65.0,"12-36-60-84"],["c",65.0,"24-72"],["d",45.0,"02-50"],["e",35.0,"06-54"],["f",35.0,"18-66"],["g",35.0,"42-90"],["h",0.0,"Table"],["i",35.0,"30-78"],["j",26.07,"26-74"]]}},"star":{"n":"Six Pointed Star","t":{"pavilion":[["1",41.0,"96-16-32-48-64-80"],["2",41.85,"03-13-19-29-35-45-51-61-67-77-83-93"],["G1",90.0,"08-24-40-56-72-88"],["3",53.65,"08-24-40-56-72-88"]],"crown":[["a",40.0,"08-24-40-56-72-88"],["b",28.0,"03-13-19-29-35-45-51-61-67-77-83-93"],["c",24.45,"96-16-32-48-64-80"],["d",0.0,"Table"]]}}};   // real Gem Bot design tables (TMGemRender ray-traces them)

  /* striation helpers (only on the faces that really carry them) */
  function striAcross(tag) { return function (f) { return f.tag === tag ? cross(f.n0, [0, 1, 0]) : null; }; }      // quartz prism: horizontal
  function striAlong(tags) { return function (f) { return tags.indexOf(f.tag) >= 0 ? [0, 1, 0] : null; }; }        // tourmaline/topaz/stibnite: lengthwise
  function striPyrite(f) { if (f.tag !== 'a') return null; var n = f.n0; return Math.abs(n[0]) > 0.9 ? [0, 1, 0] : Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [1, 0, 0]; }
  function zoneY(top, bottom, y0, y1) { return function (f) { return mix(col(bottom), col(top), G.smooth(y0, y1, f.c0[1])); }; }
  function one(F, m, R, opt) { var f = function (ctx, S) { G.drawCrystals(ctx, S, [{ F: F, m: m, R: R }], opt); }; f.F = F; f.m = m; f.R = R; return f; }   // F/m kept so specimens can grow the same crystal on its host rock
  function veins(ctx, S, seed, c, n) { var r = rng(seed); ctx.save(); ctx.globalCompositeOperation = 'source-atop'; for (var k = 0; k < n; k++) { ctx.beginPath(); var x = S * r(), y = S * r(), a = r() * TAU; ctx.moveTo(x, y); for (var i = 0; i < 10; i++) { a += (r() - 0.5) * 1.2; x += Math.cos(a) * S * 0.05; y += Math.sin(a) * S * 0.05; ctx.lineTo(x, y); } ctx.strokeStyle = c; ctx.globalAlpha = 0.85; ctx.lineWidth = S * (0.006 + r() * 0.014); ctx.stroke(); } ctx.restore(); }
  function dendrites(ctx, S, seed, c, n) { var r = rng(seed); ctx.save(); ctx.strokeStyle = c; ctx.lineCap = 'round';
    function br(x, y, a, len, wdt, dep) { if (dep > 5 || len < S * 0.01) return; var x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; ctx.lineWidth = wdt; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
      var k = 2 + Math.floor(r() * 2); for (var i = 0; i < k; i++) br(x2, y2, a + (r() - 0.5) * 1.6, len * (0.55 + r() * 0.2), wdt * 0.7, dep + 1); }
    for (var i = 0; i < n; i++) br(S * (0.2 + r() * 0.6), S * (0.75 + r() * 0.1), -Math.PI / 2 + (r() - 0.5) * 0.8, S * (0.08 + r() * 0.06), S * 0.012, 0); ctx.restore(); }

  var ART = {};
  // ── quartz family (trigonal) ──
  var Q = H.quartz(), QR = [0.25, 0.55, -0.42];
  ART.quartz = one(Q, { c: '#e9eff6', clear: 0.85, lus: 0.85, stri: striAcross('m') }, QR);
  ART.citrine = one(Q, { c: '#e9a13a', clear: 0.7, lus: 0.8, stri: striAcross('m'), zone: zoneY('#d9821f', '#f3d38a', -0.6, 0.9) }, QR);
  ART.smoky = one(Q, { c: '#6b5646', clear: 0.6, lus: 0.85, stri: striAcross('m'), zone: zoneY('#4a382c', '#8a7464', -0.8, 0.9) }, QR);
  ART.amethyst = function (ctx, S) {   // a cluster of points on a druzy base, colour deepest at the tips
    var Qs = H.quartz({ h: 0.38, b: -0.75, r: 0.4 }), m = { c: '#7c43c4', clear: 0.6, lus: 0.85, stri: striAcross('m'), zone: zoneY('#4c1a96', '#cdb6ea', -0.5, 0.45) };
    G.drawCrystals(ctx, S, [{ F: H.lump({ seed: 'amb', sy: 0.35, sx: 1.6, sz: 1 }), m: { c: '#8f8a92', frost: 0.6, lus: 0.1 }, R: [0.3, 0.2, 0], at: [0, -0.85, -0.3], s: 0.9 },
      { F: Qs, m: m, R: [0.2, 0.5, 0.45], at: [-0.5, -0.1, 0], s: 0.75 }, { F: Qs, m: m, R: [0.3, 0.9, -0.35], at: [0.48, -0.05, 0.1], s: 0.8 }, { F: Qs, m: m, R: [0.35, 0.2, -0.02], at: [0, 0.15, 0.3], s: 1 }]); };
  ART.amethyst.F = H.quartz({ h: 0.38, b: -0.75, r: 0.4 }); ART.amethyst.m = { c: '#7c43c4', clear: 0.6, lus: 0.85, stri: striAcross('m'), zone: zoneY('#4c1a96', '#cdb6ea', -0.5, 0.45) };
  ART.rose_quartz = function (ctx, S) { G.drawCrystals(ctx, S, [{ F: H.lump({ seed: 'rq', n: 22, rough: 0.25 }), m: { c: '#f0b8c4', clear: 0.5, lus: 0.4, frost: 0.25 } }]); };
  ART.rose_quartz.F = H.lump({ seed: 'rq', n: 22, rough: 0.25 }); ART.rose_quartz.m = { c: '#f0b8c4', clear: 0.5, lus: 0.4, frost: 0.25 };
  // ── beryl (hexagonal) ──
  var B = H.beryl(), BR = [0.3, 0.45, -0.38];
  ART.emerald = one(B, { c: '#1d9a5c', clear: 0.55, lus: 0.75, zone: zoneY('#127a45', '#3fbf7a', -0.9, 0.9) }, BR);
  ART.aquamarine = one(B, { c: '#8fd6f0', clear: 0.75, lus: 0.8 }, BR);
  ART.morganite = one(H.beryl({ h: 0.45 }), { c: '#f2b7c2', clear: 0.75, lus: 0.75 }, [0.55, 0.45, -0.2]);
  ART.heliodor = one(B, { c: '#f1d15a', clear: 0.75, lus: 0.8 }, BR);
  ART.beryl = one(B, { c: '#eef3f0', clear: 0.8, lus: 0.8 }, BR);
  ART.apatite = one(H.quartz({ r: 0.4, h: 0.75 }), { c: '#3fc6cc', clear: 0.6, lus: 0.75 }, BR);
  // ── corundum (trigonal): Yogo = thin flat tablets; Rock Creek / Bitterroot = water-worn hexagonal barrels & pebbles ──
  ART.sapphire_yogo = one(H.corundum({ r: 0.8, t: 0.11 }), { c: '#2a3dcf', clear: 0.5, lus: 0.9 }, [0.42, 0.3, -0.12]);
  ART.sapphire_mt = one(H.corundum({ r: 0.62, t: 0.36, barrel: 1, worn: 1 }), { c: '#7fb5c4', clear: 0.55, lus: 0.35, frost: 0.55, zone: function (f) { return f.c0 && Math.abs(f.c0[1]) < 0.15 ? '#9fc9a8' : '#73a9c9'; } }, [0.75, 0.4, -0.2]);
  ART.sapphire = one(H.corundum({ r: 0.62, t: 0.42, barrel: 1 }), { c: '#2347b8', clear: 0.5, lus: 0.85 }, [0.7, 0.4, -0.2]);
  ART.ruby = one(H.corundum({ r: 0.75, t: 0.3 }), { c: '#c3163c', clear: 0.5, lus: 0.85 }, [0.85, 0.35, -0.15]);
  ART.padparadscha = one(H.corundum({ r: 0.62, t: 0.42, barrel: 1 }), { c: '#f08a6e', clear: 0.5, lus: 0.85 }, [0.7, 0.4, -0.2]);
  ART.corundum_y = one(H.corundum({ r: 0.62, t: 0.42, barrel: 1 }), { c: '#f2c84a', clear: 0.55, lus: 0.85 }, [0.7, 0.4, -0.2]);
  // ── garnet (cubic): dodecahedra; Rock Creek stones come water-worn from the gravel ──
  ART.garnet = one(H.garnet(), { c: '#7a1020', clear: 0.35, lus: 0.85 }, [0.5, 0.6, 0.1]);
  ART.garnet_worn = one(H.garnet({ worn: 1 }), { c: '#7e1424', clear: 0.35, lus: 0.35, frost: 0.5 }, [0.5, 0.6, 0.1]);
  ART.tsavorite = one(H.garnet(), { c: '#2ea851', clear: 0.45, lus: 0.85 }, [0.5, 0.6, 0.1]);
  ART.spessartite = one(H.garnet(), { c: '#e2661c', clear: 0.45, lus: 0.85 }, [0.5, 0.6, 0.1]);
  // ── cubic ──
  ART.fluorite = one(H.cube({ oct: 1.62 }), { c: '#7a4fc6', clear: 0.6, lus: 0.6, zone: function (f) { var y = f.c0[1] + f.c0[0] * 0.3; return y > 0.3 ? '#5a2fa6' : y > -0.3 ? '#9a7ad8' : '#b9e3cf'; } }, [0.55, 0.65, 0.05]);
  ART.pyrite = one(H.pyrite(), { c: '#cfae55', metal: 1, stri: striPyrite, striGap: 60, striA: 0.08 }, [0.5, 0.6, 0.05]);
  ART.diamond = one(H.octa({ dod: 1.08 }), { c: '#f0f4f8', clear: 0.75, lus: 1, frost: 0.18 }, [0.35, 0.55, 0.12]);
  ART.spinel = one(H.octa({ dod: 1.3 }), { c: '#c41e3a', clear: 0.45, lus: 0.9 }, [0.35, 0.55, 0.12]);
  ART.chromite = one(H.octa({ dod: 1.25 }), { c: '#1d1c1f', lus: 0.6 }, [0.35, 0.55, 0.12]);
  ART.magnetite = one(H.octa({ dod: 1.3 }), { c: '#2a2b2e', metal: 1 }, [0.35, 0.55, 0.12]);
  ART.sperrylite = one(H.cubocta(), { c: '#c9ccd2', metal: 1 }, [0.5, 0.6, 0.05]);
  ART.tetrahedrite = one(H.tetra(), { c: '#6e7379', metal: 1 }, [0.55, 0.75, -0.2]);
  // ── other trigonal / hexagonal ──
  ART.calcite = one(H.rhomb(), { c: '#f2e3bf', clear: 0.75, lus: 0.6 }, [0.3, 0.5, 0.2]);
  ART.cinnabar = function (ctx, S) { G.drawCrystals(ctx, S, [{ F: H.lump({ seed: 'cq', sy: 0.5, sx: 1.4 }), m: { c: '#e8e4dc', lus: 0.3, frost: 0.4 }, R: [0.3, 0.3, 0], at: [0, -0.6, -0.2], s: 0.9 },
    { F: H.rhomb({ tilt: 52, c: 0.62 }), m: { c: '#c8222e', lus: 0.95, clear: 0.25 }, R: [0.3, 0.6, 0.15], at: [-0.25, 0.05, 0.3], s: 0.5 }, { F: H.rhomb({ tilt: 52, c: 0.62 }), m: { c: '#b51d28', lus: 0.95, clear: 0.25 }, R: [0.5, 0.2, -0.3], at: [0.4, -0.1, 0.2], s: 0.38 }]); };
  ART.cinnabar.F = H.rhomb({ tilt: 52, c: 0.62 }); ART.cinnabar.m = { c: '#c8222e', lus: 0.95, clear: 0.25 };
  var TS = striAlong(['m', 'a', 'm2']), TR = [0.25, 0.4, -0.35];
  ART.schorl = one(H.tourmaline(), { c: '#18191c', lus: 0.95, stri: TS, striGap: 40 }, TR);
  ART.tourmaline_green = one(H.tourmaline(), { c: '#2f8f5a', clear: 0.55, lus: 0.85, stri: TS, zone: zoneY('#1e6a40', '#4fb57a', -1, 1) }, TR);
  ART.tourmaline_pink = one(H.tourmaline(), { c: '#e0457e', clear: 0.55, lus: 0.85, stri: TS, zone: zoneY('#2f9a5a', '#e0457e', 0.5, 0.75) }, TR);   // pink with a green cap, like watermelon tourmaline
  ART.muscovite = one(H.book(), { c: '#b8a582', lus: 0.85, clear: 0.25, stri: function (f) { return f.tag === 'm' ? cross(f.n0, [0, 1, 0]) : null; }, striGap: 60 }, [0.55, 0.4, -0.08]);
  // ── tetragonal / orthorhombic / monoclinic / triclinic ──
  ART.zircon = one(H.zircon(), { c: '#c7843a', clear: 0.55, lus: 1 }, [0.3, 0.6, -0.3]);
  ART.topaz = one(H.topaz(), { c: '#e99a4c', clear: 0.7, lus: 0.85, stri: striAlong(['m']) }, [0.25, 0.5, -0.3]);
  ART.topaz_blue = one(H.topaz(), { c: '#8ec9f0', clear: 0.75, lus: 0.85, stri: striAlong(['m']) }, [0.25, 0.5, -0.3]);
  ART.tanzanite = one(H.topaz(), { c: '#4b3fb5', clear: 0.6, lus: 0.85, stri: striAlong(['m']) }, [0.25, 0.5, -0.3]);
  ART.peridot = one(H.zircon({ h: 0.4 }), { c: '#97c43a', clear: 0.65, lus: 0.8 }, [0.35, 0.6, -0.2]);
  ART.alexandrite = one(H.chryso(), { c: '#2f7a55', clear: 0.5, lus: 0.85, zone: function (f) { return f.n[1] > 0.25 ? '#2f7f58' : '#86305a'; } }, [0.85, 0.3, -0.1]);   // colour change shown as pleochroism
  ART.chrysoberyl = one(H.chryso(), { c: '#c9c440', clear: 0.55, lus: 0.85 }, [0.85, 0.3, -0.1]);
  ART.kyanite = function (ctx, S) { var m = { c: '#3a6cc6', lus: 0.7, clear: 0.3, zone: function (f) { return Math.abs(f.c0[0]) < 0.15 ? '#24489e' : '#6d94d6'; }, stri: striAlong(['a']) };
    G.drawCrystals(ctx, S, [{ F: H.blade(), m: m, R: [0.15, 0.4, -0.5], at: [-0.15, 0, 0] }, { F: H.blade({ h: 1.1 }), m: m, R: [0.2, -0.3, 0.55], at: [0.25, -0.1, 0.25], s: 0.8 }]); };
  ART.kyanite.F = H.blade(); ART.kyanite.m = { c: '#3a6cc6', lus: 0.7, clear: 0.3, zone: function (f) { return Math.abs(f.c0[0]) < 0.15 ? '#24489e' : '#6d94d6'; }, stri: striAlong(['a']) };
  ART.stibnite = function (ctx, S) { var m = { c: '#8b9199', metal: 1, stri: striAlong(['m', 'b']), striGap: 70 }, items = [];
    [[-0.6, 0.05, 1.5], [-0.3, 0.35, 1.8], [0, 0.2, 2], [0.3, -0.25, 1.7], [0.6, 0.1, 1.4], [0.15, 0.6, 1.3]].forEach(function (q) { items.push({ F: H.needle({ h: q[2] * 0.8 }), m: m, R: [0.15, q[1], q[0] * 0.75], at: [0, -0.6, q[1] * 0.3] }); });
    G.drawCrystals(ctx, S, items); };
  ART.stibnite.F = H.needle({ h: 1.4, r: 0.07 }); ART.stibnite.m = { c: '#8b9199', metal: 1, stri: striAlong(['m', 'b']), striGap: 70 };
  ART.feldspar = one(H.mono({ w: 0.55 }), { c: '#e7b49a', lus: 0.4, frost: 0.15 }, [0.45, 0.95, -0.1]);
  ART.monazite = one(H.mono({ w: 0.45 }), { c: '#9a4b2a', lus: 0.7, clear: 0.15 }, [0.45, 0.95, -0.1]);

  // ── native metals, ores and rocks ──
  function nugget(c, seed) { return function (ctx, S) { var F = H.lump({ seed: seed, n: 60, rough: 0.12, sx: 1.25, sy: 0.75 });
    G.drawCrystals(ctx, S, [{ F: F, m: { c: c, metal: 1, after: function (cx, it, X, Y, S2) { var r = rng(seed + 'p'); for (var i = 0; i < 14; i++) { var x = S2 * (0.25 + r() * 0.5), y = S2 * (0.35 + r() * 0.3); cx.fillStyle = 'rgba(60,35,0,.28)'; cx.beginPath(); cx.ellipse(x, y, S2 * 0.012 + r() * S2 * 0.02, S2 * 0.008 + r() * S2 * 0.012, r() * 3, 0, TAU); cx.fill(); } } }, R: [0.4, 0.3, 0.1] }]); }; }
  ART.gold_nugget = nugget('#e7b528', 'gn');
  ART.platinum = nugget('#c8ccd3', 'pt');
  ART.gold_flakes = function (ctx, S) { var items = [], r = rng('gf'); for (var i = 0; i < 6; i++) items.push({ F: H.lump({ seed: 'gf' + i, n: 18, rough: 0.3, sy: 0.12, sx: 1.2 }), m: { c: '#eab72a', metal: 1 }, R: [0.5 + r() * 0.6, r() * 3, r() - 0.5], at: [(r() - 0.5) * 2.4, (r() - 0.5) * 1.4, r()], s: 0.35 + r() * 0.35 });
    G.drawCrystals(ctx, S, items, { shadow: false }); };
  ART.gold_dust = function (ctx, S) { var r = rng('gd'); G.shadowEllipse(ctx, S, S * 0.74, S * 0.36); for (var i = 0; i < 220; i++) { var a = r() * TAU, q = Math.sqrt(r()), x = S / 2 + Math.cos(a) * q * S * 0.34, y = S * 0.66 + Math.sin(a) * q * S * 0.12 - (1 - q) * S * 0.16; G.sphere(ctx, x, y, S * (0.008 + r() * 0.012), r() < 0.85 ? '#e9b62a' : '#8a6a2a', 1); } };
  ART.gold_vein = function (ctx, S) { G.drawCrystals(ctx, S, [{ F: H.lump({ seed: 'qv', n: 26, rough: 0.25 }), m: { c: '#ece9e1', lus: 0.4, frost: 0.3, after: function (cx, it, X, Y, S2) { var r = rng('vein');
    cx.save(); cx.globalCompositeOperation = 'source-atop';
    for (var k = 0; k < 3; k++) { cx.beginPath(); var x = S2 * 0.2, y = S2 * (0.35 + k * 0.12); cx.moveTo(x, y); for (var i = 0; i < 9; i++) { x += S2 * 0.07; y += (r() - 0.5) * S2 * 0.08; cx.lineTo(x, y); }
      var g = cx.createLinearGradient(0, S2 * 0.3, 0, S2 * 0.7); g.addColorStop(0, '#fff2a8'); g.addColorStop(0.5, '#e2a91d'); g.addColorStop(1, '#8a5f05'); cx.strokeStyle = g; cx.lineWidth = S2 * (0.025 - k * 0.006); cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.stroke(); }
    for (var j = 0; j < 10; j++) G.sphere(cx, S2 * (0.25 + r() * 0.5), S2 * (0.3 + r() * 0.4), S2 * (0.01 + r() * 0.015), '#e8b42a', 1); cx.restore(); } } }]); };
  function ingot(c) { return one(H.ingot(), { c: c, metal: 1 }, [0.55, 0.5, 0]); }
  ART.gold_bar = ingot('#e8b22a'); ART.silver_bar = ingot('#d4d8de'); ART.copper_bar = ingot('#c8703a'); ART.platinum_bar = ingot('#bfc4cb');
  function wires(c, seed, knobs) { return function (ctx, S) { var r = rng(seed); G.shadowEllipse(ctx, S, S * 0.8, S * 0.35);
    for (var k = 0; k < (knobs ? 5 : 7); k++) { var x = S * (0.3 + r() * 0.4), y = S * 0.78, a = -Math.PI / 2 + (r() - 0.5) * 1.4, pts = [[x, y]];
      for (var i = 0; i < 12; i++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * S * 0.045; y += Math.sin(a) * S * 0.045; pts.push([x, y]); }
      [[mul(col(c), 0.35), S * 0.034], [col(c), S * 0.026], [mix(col(c), [1, 1, 1], 0.6), S * 0.008]].forEach(function (L, j) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0] - j * S * 0.004, p[1] - j * S * 0.004); else ctx.moveTo(p[0], p[1]); }); ctx.strokeStyle = rgba(L[0]); ctx.lineWidth = L[1]; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); });
      if (knobs) pts.forEach(function (p, i) { if (i % 2 === 0) G.sphere(ctx, p[0], p[1], S * (0.02 + r() * 0.018), c, 1); }); } }; }
  ART.silver = wires('#d9dde3', 'ag', 0);       // native silver: curled wires
  ART.copper = wires('#c46a32', 'cu', 1);       // native copper: branching (arborescent) knobbly crystals
  ART.iron = function (ctx, S) {   // hematite "kidney ore": botryoidal, metallic grey over red-brown
    G.drawCrystals(ctx, S, [{ F: H.lump({ seed: 'hm', sy: 0.55, sx: 1.4 }), m: { c: '#6b3a2c', lus: 0.2, frost: 0.4 }, R: [0.3, 0.2, 0], at: [0, -0.3, 0] }], { fit: 0.86, dy: 0.1 });
    var r = rng('hb'); for (var i = 0; i < 9; i++) G.sphere(ctx, S * (0.28 + r() * 0.44), S * (0.38 + r() * 0.16), S * (0.07 + r() * 0.06), '#4b4d53', 1); };
  ART.coal = one(H.lump({ seed: 'coal', n: 16, rough: 0.35 }), { c: '#1b1b1d', lus: 0.75 }, [0.4, 0.3, 0.1]);
  ART.clay = function (ctx, S) { G.shadowEllipse(ctx, S, S * 0.76, S * 0.38); G.noisePath(ctx, S / 2, S * 0.55, S * 0.38, S * 0.24, 0.12, 'clay'); ctx.fillStyle = '#a0704a'; ctx.fill(); G.domeShade(ctx, S / 2, S * 0.55, S * 0.38, S * 0.24); G.gloss(ctx, S / 2, S * 0.55, S * 0.38, S * 0.24, 0.25);
    ctx.strokeStyle = 'rgba(60,35,15,.5)'; ctx.lineWidth = S / 160; var r = rng('ck'); for (var i = 0; i < 6; i++) { ctx.beginPath(); var x = S * (0.3 + r() * 0.4), y = S * (0.42 + r() * 0.24); ctx.moveTo(x, y); for (var j = 0; j < 4; j++) { x += (r() - 0.5) * S * 0.08; y += (r() - 0.5) * S * 0.05; ctx.lineTo(x, y); } ctx.stroke(); } };
  ART.gravel = function (ctx, S) { var r = rng('gv'), cs = ['#8c8478', '#6f6a63', '#a89c88', '#5d544c', '#b7a990', '#7d6a58', '#9a8f80']; G.shadowEllipse(ctx, S, S * 0.78, S * 0.42);
    for (var i = 0; i < 9; i++) { var x = S * (0.22 + r() * 0.56), y = S * (0.5 + r() * 0.24), rx = S * (0.07 + r() * 0.07), ry = rx * (0.6 + r() * 0.3); G.noisePath(ctx, x, y, rx, ry, 0.08, 'p' + i, 24); ctx.fillStyle = cs[i % cs.length]; ctx.fill(); G.domeShade(ctx, x, y, rx, ry); G.noisePath(ctx, x, y, rx, ry, 0.08, 'p' + i, 24); G.gloss(ctx, x, y, rx, ry, 0.35); } };
  ART.rhodonite = function (ctx, S) { G.drawCrystals(ctx, S, [{ F: H.lump({ seed: 'rh', n: 22, rough: 0.25 }), m: { c: '#d8657c', lus: 0.35, frost: 0.3, after: function (cx, it, X, Y, S2) { veins(cx, S2, 'rhv', '#1b1416', 5); } } }]); };
  ART.jasper = one(H.lump({ seed: 'js', n: 22, rough: 0.25 }), { c: '#a33427', lus: 0.35, frost: 0.25 }, [0.4, 0.3, 0]);
  ART.chalcedony = function (ctx, S) { var r = rng('ch'); G.shadowEllipse(ctx, S, S * 0.78, S * 0.38); for (var i = 0; i < 12; i++) G.sphere(ctx, S * (0.25 + r() * 0.5), S * (0.35 + r() * 0.35), S * (0.07 + r() * 0.07), '#bcc9de'); };

  /* ── opal: amorphous silica; the colour is diffraction (play-of-color) over a body tone ── */
  var OPAL = {
    black: { body: '#0c111f', poc: { cells: 70 } }, semi_black: { body: '#26303f', poc: { cells: 60, alpha: 0.85, cover: 0.7 } },
    white: { body: '#e8ebee', poc: { cells: 140, light: 0.66, alpha: 0.6, cover: 0.6 } }, crystal: { body: '#cad8e4', poc: { cells: 110, light: 0.58, alpha: 0.8, cover: 0.7 }, clear: 1 },
    jelly: { body: '#b4c6d8', poc: { cells: 7, size: 0.22, round: 1, alpha: 0.55, hues: [0.55, 0.6, 0.33] }, clear: 1 }, contraluz: { body: '#d6e2ea', poc: { cells: 9, size: 0.2, round: 1, alpha: 0.75 }, clear: 1 },
    boulder: { body: '#5a3a22', boulder: 1, poc: { cells: 60, hues: [0.5, 0.55, 0.6, 0.33, 0.42, 0.62] } }, matrix: { body: '#5e4632', poc: { cells: 420, alpha: 0.85, cover: 0.45 } },
    fire: { body: '#e8501a', grad: '#f7a030', clear: 1, glow: '#ffd060', poc: { cells: 14, alpha: 0.3, cover: 0.15, hues: [0.33, 0.12] } }, welo: { body: '#ecdcbd', poc: { cells: 160, alpha: 0.85, cover: 0.75 } },
    hyalite: { body: '#87e85a', clear: 1, glow: '#b9ff7a' }, pink: { body: '#efc0ca' }, blue: { body: '#77c4d6' }, prase: { body: '#58c48a' }, honey: { body: '#d79e3c', clear: 1 }, girasol: { body: '#e2ebf3', glow: '#a9c8ff', clear: 1 },
    dendritic: { body: '#f0efe9', dend: 1 }, chocolate: { body: '#4a2e1c', poc: { cells: 110, alpha: 0.8, cover: 0.6 } }, morado: { body: '#6c5b8f', swirl: 1 }, hydrophane: { body: '#e6d7b8', poc: { cells: 130, alpha: 0.75, cover: 0.65 } },
  };
  function opalCab(type) { return function (ctx, S) { var o = OPAL[type] || OPAL.white, cx = S / 2, cy = S * 0.5, rx = S * 0.42, ry = S * 0.33, r = rng('op' + type);
    G.shadowEllipse(ctx, S, cy + ry * 0.92, rx * 0.95); ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.clip();
    var g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry); g.addColorStop(0, rgba(mix(col(o.body), [1, 1, 1], o.clear ? 0.25 : 0.08))); g.addColorStop(1, o.grad || rgba(mul(col(o.body), 0.8))); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    if (o.boulder) { veins(ctx, S, 'bo', '#3a2414', 4); ctx.save(); ctx.beginPath(); for (var k = 0; k < 4; k++) { var bx = S * (0.3 + r() * 0.4), by = S * (0.35 + r() * 0.3); ctx.moveTo(bx + S * 0.12, by); ctx.ellipse(bx, by, S * (0.08 + r() * 0.1), S * (0.04 + r() * 0.06), r() * 3, 0, TAU); } ctx.clip(); ctx.fillStyle = '#10213a'; ctx.fillRect(0, 0, S, S); G.playOfColor(ctx, S, o.poc, r); ctx.restore(); }
    else if (o.poc) G.playOfColor(ctx, S, o.poc, r);
    if (o.glow) { var gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx * 0.7); gg.addColorStop(0, rgba(col(o.glow), 0.8)); gg.addColorStop(1, rgba(col(o.glow), 0)); ctx.fillStyle = gg; ctx.fillRect(0, 0, S, S); }
    if (o.dend) dendrites(ctx, S, 'od', '#1a1a1a', 4);
    if (o.swirl) { for (var s = 0; s < 6; s++) { ctx.beginPath(); ctx.ellipse(cx + (r() - 0.5) * rx, cy + (r() - 0.5) * ry, rx * (0.3 + r() * 0.5), ry * 0.12, r() * 3, 0, TAU); ctx.strokeStyle = 'rgba(230,220,255,.25)'; ctx.lineWidth = S * 0.02; ctx.stroke(); } }
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); G.domeShade(ctx, cx, cy, rx, ry); G.gloss(ctx, cx, cy, rx, ry, o.clear ? 1 : 0.9); ctx.restore();
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = S / 160; ctx.stroke(); }; }
  function opalRough(type) { return function (ctx, S) { var r = rng('or' + type), cx = S / 2, cy = S * 0.55;
    if (type === 'black') {   // Lightning Ridge "nobby": dark potch base, white crockery cap, a rubbed window showing the colour bar
      G.shadowEllipse(ctx, S, S * 0.8, S * 0.38);
      G.noisePath(ctx, cx, cy, S * 0.36, S * 0.27, 0.12, 'nob'); ctx.fillStyle = '#1d1d22'; ctx.fill(); ctx.save(); ctx.clip();
      ctx.fillStyle = '#cfc9bd'; G.noisePath(ctx, cx, cy - S * 0.22, S * 0.42, S * 0.14, 0.15, 'cap'); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + S * 0.05, cy + S * 0.02, S * 0.2, S * 0.11, -0.2, 0, TAU); ctx.save(); ctx.clip(); ctx.fillStyle = '#0c111f'; ctx.fillRect(0, 0, S, S); G.playOfColor(ctx, S, OPAL.black.poc, r); ctx.restore();
      for (var i = 0; i < 300; i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.1)'; ctx.fillRect(cx + (r() - 0.5) * S * 0.7, cy + (r() - 0.5) * S * 0.55, 2, 2); }
      ctx.beginPath(); ctx.ellipse(cx, cy, S * 0.36, S * 0.27, 0, 0, TAU); G.domeShade(ctx, cx, cy, S * 0.36, S * 0.27); ctx.restore(); return; }
    if (type === 'boulder') {   // Queensland ironstone with opal in the cracks
      G.drawCrystals(ctx, S, [{ F: H.lump({ seed: 'bou', n: 24, rough: 0.2 }), m: { c: '#6b4426', lus: 0.25, frost: 0.45, after: function (cx2, it, X, Y, S2) { cx2.save(); cx2.globalCompositeOperation = 'source-atop';
        for (var k = 0; k < 4; k++) { cx2.save(); cx2.beginPath(); cx2.ellipse(S2 * (0.32 + r() * 0.36), S2 * (0.38 + r() * 0.24), S2 * (0.12 + r() * 0.1), S2 * (0.025 + r() * 0.03), (r() - 0.5) * 0.8, 0, TAU); cx2.clip(); cx2.fillStyle = '#0f1a2a'; cx2.fillRect(0, 0, S2, S2); G.playOfColor(cx2, S2, OPAL.boulder.poc, r); cx2.restore(); } cx2.restore(); } } }]); return; }
    if (type === 'fire') {   // Mexican fire opal: a glassy orange-red nodule breaking out of pinkish rhyolite
      G.drawCrystals(ctx, S, [{ F: H.lump({ seed: 'rhy', n: 24, rough: 0.2 }), m: { c: '#b58a76', lus: 0.2, frost: 0.5, lusType: 'dull' }, R: [0.35, 0.3, 0.1], at: [-0.3, -0.2, -0.3], s: 0.85 },
        { F: H.lump({ seed: 'fop', n: 30, rough: 0.12, sx: 1, sy: 0.85, sz: 0.9 }), m: { c: '#ef5a14', clear: 0.75, lus: 0.9, lusType: 'vitreous', zone: function (f) { return f.n0[1] > 0.2 ? '#ffb030' : f.n0[1] < -0.3 ? '#b8300a' : '#f06a18'; } }, R: [0.3, 0.6, 0], at: [0.3, 0.15, 0.35], s: 0.85 }]); return; }
    // seam opal (Coober Pedy / Andamooka): a flat slab of milky opal with sandstone on the edges
    G.shadowEllipse(ctx, S, S * 0.74, S * 0.4);
    G.noisePath(ctx, cx, cy, S * 0.4, S * 0.2, 0.18, 'seam'); ctx.fillStyle = '#c9a77c'; ctx.fill(); ctx.save(); ctx.clip();
    G.noisePath(ctx, cx, cy - S * 0.02, S * 0.36, S * 0.13, 0.18, 'seam2'); ctx.save(); ctx.clip(); var o = OPAL[type] || OPAL.white; ctx.fillStyle = o.body; ctx.fillRect(0, 0, S, S); if (o.poc) G.playOfColor(ctx, S, o.poc, r); ctx.restore();
    ctx.beginPath(); ctx.ellipse(cx, cy, S * 0.4, S * 0.2, 0, 0, TAU); G.gloss(ctx, cx, cy, S * 0.4, S * 0.2, 0.6); ctx.restore(); }; }

  /* ── agate: banded chalcedony that filled a cavity from the walls inward ── */
  var AGATE = {
    fortification: { m: '#5b4636', b: ['#c9b9a6', '#efe6da', '#b0472f', '#e8dccb', '#8f6a55', '#f4efe8', '#c46a3a'], core: 'druzy', ang: 1, n: 22 },
    dryhead: { m: '#4a3424', b: ['#b03a2e', '#e67e22', '#f4d03f', '#fbeee0', '#a04000', '#f5cba7', '#d9774a'], core: 'druzy', ang: 1, n: 22 },          // Dryhead, Big Horn County, Montana
    blue_lace: { m: '#7fa8cf', b: ['#9ec5e8', '#eef5fb', '#7fb0dc', '#ffffff', '#b9d6ef'], wavy: 1, n: 26 },
    botswana: { m: '#7b6a6f', b: ['#c9a3a6', '#f1e4e4', '#8f7b80', '#e8c9cb', '#ffffff', '#a88a90'], n: 30 },
    laguna: { m: '#7a2318', b: ['#d4473a', '#ee9a3a', '#f2d36b', '#fff4e8', '#922b21', '#f5b7b1', '#c0392b'], ang: 1, n: 28 },
    lake_superior: { m: '#6e2c1f', b: ['#b03a2e', '#e59866', '#fdebd0', '#ca6f1e', '#ffffff'], n: 18 },
    crazy_lace: { m: '#8a5a3c', b: ['#e8d5b0', '#c0392b', '#f5f0e6', '#7d4e2a', '#f0b27a', '#5d4037'], wavy: 2, n: 28 },
    moss: { m: '#9aa4ab', body: '#d3dade', moss: 1 },          // Montana moss agate (Yellowstone River): clear chalcedony with black Mn / red-brown Fe dendrites
    dendritic: { m: '#bdbab0', body: '#f2f1ec', dend: 1 },
    fire: { m: '#3a2010', body: '#4b2a14', fire: 1 },
    eye: { m: '#5d4a3a', b: ['#d7ccc8', '#8d6e63', '#ffffff', '#a1887f'], eyes: 1, n: 10 },
    onyx: { m: '#111', b: ['#111111', '#f5f5f5', '#222222', '#e0e0e0'], flat: 1, n: 10 },
    sardonyx: { m: '#5a1f0f', b: ['#8e2a12', '#f5efe6', '#b5451b', '#fff8ee'], flat: 1, n: 10 },
    carnelian: { m: '#b9471a', body: '#e2652a', clear: 1 },
    geode: { m: '#7b6a58', b: ['#bdc3c7', '#ecf0f1', '#95a5a6', '#dfe6e9'], core: 'hollow', n: 8 },
    thunder_egg: { m: '#8a6b55', b: ['#7fa0b8', '#d8e2ea', '#5f7d96', '#b9c9d6'], core: 'star', n: 10 },
  };
  function agate(type, shape) { return function (ctx, S) { var a = AGATE[type] || AGATE.fortification, r = rng('ag' + type), cx = S / 2, cy = S * 0.5, rx = S * 0.42, ry = S * 0.36;
    G.shadowEllipse(ctx, S, cy + ry * 0.95, rx);
    function outline(s) { if (shape === 'cab') { ctx.beginPath(); ctx.ellipse(cx, cy, rx * s, ry * 0.86 * s, 0, 0, TAU); return; } G.noisePath(ctx, cx, cy, rx * s, ry * s, a.ang ? 0.16 : 0.1, 'ago' + type, a.ang ? 11 : 40); }
    outline(1); ctx.fillStyle = a.m; ctx.fill(); ctx.save(); outline(0.97); ctx.clip();
    if (a.b) { var n = a.n || 16, core = a.core === 'hollow' ? 0.45 : a.core === 'star' ? 0.05 : 0.2;
      var wts = [], tot = 0; for (var q0 = 0; q0 < n; q0++) { var wq = 0.35 + r() * r() * 2.2; wts.push(wq); tot += wq; } var acc = 0;
      for (var i = 0; i < n; i++) { var s = 0.95 - acc / tot * (0.95 - core); acc += wts[i];
        if (a.flat) { ctx.fillStyle = a.b[i % a.b.length]; ctx.beginPath(); var y0 = S * (0.05 + acc / tot * 0.9) - S * 0.9 * wts[i] / tot; ctx.moveTo(0, y0); for (var xx = 0; xx <= S; xx += S / 16) ctx.lineTo(xx, y0 + Math.sin(xx / S * 6 + i) * S * 0.012); ctx.lineTo(S, S); ctx.lineTo(0, S); ctx.closePath(); ctx.fill(); continue; }
        if (a.wavy) G.noisePath(ctx, cx + (r() - 0.5) * S * 0.05 * a.wavy, cy + (r() - 0.5) * S * 0.05 * a.wavy, rx * s, ry * s, 0.12 + 0.1 * a.wavy, 'w' + type + i, 40);
        else if (a.ang) G.noisePath(ctx, cx + (1 - s) * S * 0.04, cy, rx * s, ry * s, 0.16, 'ago' + type, 13); else G.noisePath(ctx, cx, cy, rx * s, ry * s, 0.1, 'ago' + type, 40);
        ctx.fillStyle = a.b[i % a.b.length]; ctx.fill(); }
      if (a.core === 'druzy' || a.core === 'hollow') { var rr = a.core === 'hollow' ? 0.45 : 0.2; G.noisePath(ctx, cx, cy, rx * rr, ry * rr, 0.1, 'ago' + type, 40); ctx.fillStyle = a.core === 'hollow' ? '#3d3a45' : '#e9edf2'; ctx.fill();
        for (var j = 0; j < 70; j++) { var aa = r() * TAU, q = 0.4 + r() * 0.6, x = cx + Math.cos(aa) * rx * rr * q, y = cy + Math.sin(aa) * ry * rr * q, sz = S * (0.012 + r() * 0.018); ctx.beginPath(); ctx.moveTo(x, y - sz); ctx.lineTo(x + sz * 0.6, y + sz * 0.5); ctx.lineTo(x - sz * 0.6, y + sz * 0.5); ctx.closePath(); ctx.fillStyle = r() < 0.5 ? '#ffffff' : '#c9d1db'; ctx.fill(); } }
      if (a.core === 'star') { ctx.beginPath(); for (var k = 0; k < 10; k++) { var ak = k / 10 * TAU, rk = (k % 2 ? 0.08 : 0.22) * S; if (k) ctx.lineTo(cx + Math.cos(ak) * rk, cy + Math.sin(ak) * rk); else ctx.moveTo(cx + Math.cos(ak) * rk, cy + Math.sin(ak) * rk); } ctx.closePath(); ctx.fillStyle = '#c9d6e2'; ctx.fill(); ctx.strokeStyle = '#6f8ba3'; ctx.lineWidth = S / 120; ctx.stroke(); }
      if (a.eyes) for (var e = 0; e < 4; e++) { var ex = cx + (r() - 0.5) * rx, ey = cy + (r() - 0.5) * ry; for (var q2 = 4; q2 > 0; q2--) { ctx.beginPath(); ctx.arc(ex, ey, S * 0.018 * q2, 0, TAU); ctx.fillStyle = a.b[q2 % a.b.length]; ctx.fill(); } }
    } else { var bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx); bg.addColorStop(0, rgba(mix(col(a.body), [1, 1, 1], 0.15))); bg.addColorStop(1, a.body); ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
      if (a.moss) { dendrites(ctx, S, 'mo1', '#1b1b1b', 5); dendrites(ctx, S, 'mo2', '#7a3a1a', 3); }
      if (a.dend) dendrites(ctx, S, 'de', '#151515', 6);
      if (a.fire) G.playOfColor(ctx, S, { cells: 90, alpha: 0.8, cover: 0.7, light: 0.45, hues: [0.08, 0.12, 0.3, 0.45, 0.02] }, r); }
    outline(0.97); G.gloss(ctx, cx, cy, rx, ry, shape === 'cab' ? 1 : 0.55); if (shape === 'cab') { outline(0.97); G.domeShade(ctx, cx, cy, rx, ry * 0.86); }
    ctx.restore(); }; }

  /* ── geodes: a rind, a few agate bands and a cavity lined with crystals pointing inward ── */
  var GEODE = { quartz: { rock: '#9b8a72', cry: '#f2f5f8', tip: '#ffffff', band: ['#c9ced3', '#eef1f4'] }, amethyst: { rock: '#5e6159', cry: '#8a52cf', tip: '#5a22a8', band: ['#bfc3c9', '#e8ebef'] },
    calcite: { rock: '#a8957a', cry: '#f0c46a', tip: '#ffe7a8', band: ['#d8cbb3', '#f2ead8'] }, citrine: { rock: '#8f7d66', cry: '#f2b43c', tip: '#ffd98a', band: ['#ddd2bd', '#f5efe2'] } };
  function geode(type) { if (type === 'thunder') return agate('thunder_egg'); return function (ctx, S) { var g = GEODE[type] || GEODE.quartz, r = rng('ge' + type), cx = S / 2, cy = S * 0.52, rx = S * 0.42, ry = S * 0.36;
    G.shadowEllipse(ctx, S, cy + ry * 0.95, rx); G.noisePath(ctx, cx, cy, rx, ry, 0.08, 'gr' + type); ctx.fillStyle = g.rock; ctx.fill(); ctx.save(); ctx.clip();
    for (var i = 0; i < 500; i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.12)'; ctx.fillRect(r() * S, r() * S, 2, 2); }
    [0.84, 0.78, 0.74].forEach(function (s, k) { G.noisePath(ctx, cx, cy, rx * s, ry * s, 0.08, 'gr' + type); ctx.fillStyle = g.band[k % 2]; ctx.fill(); });
    var ir = 0.7; G.noisePath(ctx, cx, cy, rx * ir, ry * ir, 0.08, 'gr' + type); ctx.fillStyle = rgba(mul(col(g.cry), 0.35)); ctx.fill();
    for (var j = 0; j < 140; j++) { var a = r() * TAU, q = 0.45 + r() * 0.55, x = cx + Math.cos(a) * rx * ir * q, y = cy + Math.sin(a) * ry * ir * q, len = S * (0.04 + r() * 0.07) * (1.2 - q * 0.4), wd = len * 0.35, ta = a + Math.PI + (r() - 0.5) * 0.6;
      var tx = x + Math.cos(ta) * len, ty = y + Math.sin(ta) * len, px = -Math.sin(ta) * wd, py = Math.cos(ta) * wd, gr = ctx.createLinearGradient(x, y, tx, ty);
      gr.addColorStop(0, rgba(mul(col(g.cry), 0.7))); gr.addColorStop(0.7, g.cry); gr.addColorStop(1, g.tip); ctx.beginPath(); ctx.moveTo(x + px, y + py); ctx.lineTo(tx, ty); ctx.lineTo(x - px, y - py); ctx.closePath(); ctx.fillStyle = gr; ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = S / 400; ctx.stroke(); }
    for (var k2 = 0; k2 < 6; k2++) { var sx = cx + (r() - 0.5) * rx, sy = cy + (r() - 0.5) * ry, sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, S * 0.04); sg.addColorStop(0, 'rgba(255,255,255,.9)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sg; ctx.fillRect(sx - S * 0.05, sy - S * 0.05, S * 0.1, S * 0.1); }
    ctx.restore(); }; }

  /* ── cabochons for opaque stones ── */
  function cab(body, extra) { return function (ctx, S) { var cx = S / 2, cy = S * 0.5, rx = S * 0.42, ry = S * 0.32; G.shadowEllipse(ctx, S, cy + ry * 0.92, rx * 0.95); ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.clip();
    var g = ctx.createRadialGradient(cx - rx * 0.2, cy - ry * 0.3, 0, cx, cy, rx); g.addColorStop(0, rgba(mix(col(body), [1, 1, 1], 0.2))); g.addColorStop(1, rgba(mul(col(body), 0.75))); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S); if (extra) extra(ctx, S, cx, cy, rx, ry);
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); G.domeShade(ctx, cx, cy, rx, ry); G.gloss(ctx, cx, cy, rx, ry); ctx.restore(); }; }
  ART.cab_rhodonite = cab('#d8657c', function (ctx, S) { veins(ctx, S, 'crh', '#1b1416', 6); });
  ART.cab_jasper = cab('#a63a2a', function (ctx, S) { var r = rng('cj'); for (var i = 0; i < 10; i++) { var x = r() * S, y = r() * S; for (var k = 3; k > 0; k--) { ctx.beginPath(); ctx.arc(x, y, S * 0.02 * k, 0, TAU); ctx.fillStyle = k % 2 ? '#c96b4a' : '#7a2418'; ctx.fill(); } } });
  ART.cab_chalcedony = cab('#b9c8e0'); ART.cab_rose = cab('#f2bccb'); ART.cab_prase = cab('#5cc98a');
  ART.cab_stargarnet = cab('#4a0f22', function (ctx, S, cx, cy) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (var k = 0; k < 2; k++) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(k * Math.PI / 2 + 0.3); ctx.translate(-cx, -cy); var g = ctx.createLinearGradient(0, 0, S, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,230,240,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, cy - S * 0.008, S, S * 0.016); ctx.restore(); } ctx.restore(); });   // 4-ray star (asterism) of star garnet
  Object.keys(OPAL).forEach(function (k) { ART['opalcab_' + k] = opalCab(k); ART['opal_' + k] = opalRough(k); });
  Object.keys(AGATE).forEach(function (k) { ART['agate_' + k] = agate(k); ART['agatecab_' + k] = agate(k, 'cab'); });
  ['quartz', 'amethyst', 'calcite', 'citrine', 'thunder'].forEach(function (k) { ART['geode_' + k] = geode(k); });

  /* ── cut gems: ray-traced through a real Gem Bot design with the gem's optics ── */
  var CUT_FAMILY = { emerald_step: 'octagon', round_srb: 'round', round_brilliant: 'round', brilliant: 'round', round_atop: 'round', cushion: 'cushion', square_cushion: 'cushion', old_mine: 'oldmine', emerald: 'octagon', square_emerald: 'octagon', rectangle: 'octagon', long_octagon: 'octagon',
    square: 'square', triangle: 'triangle', cushion_triangle: 'triangle', cut_corner_triangle: 'triangle', hexagon: 'hexagon', long_hexagon: 'hexagon', octagon: 'octagon', dodecagon: 'dodecagon', decagon: 'dodecagon',
    undecagon: 'dodecagon', nonagon: 'dodecagon', heptagon: 'dodecagon', pentagon: 'hexagon', star: 'star' };
  var CUT_DEFAULT = [[/diamond|zircon|zirconia|moissanite|garnet|peridot|demantoid|sphene/i, 'round'], [/sapphire|ruby|spinel|alexandrite|tanzanite|padparadscha|chrysoberyl/i, 'cushion'],
    [/emerald|aquamarine|beryl|goshenite|morganite|heliodor|tourmaline|schorl|kyanite|topaz/i, 'octagon'], [/amethyst|citrine|quartz|ametrine|prasiolite/i, 'hexagon'], [/fluorite|apatite/i, 'triangle']];
  function cutUrl(gem, dz, px, key) { var R = w.TMGemRender; if (!R) return null; var t = (DZ[dz] || DZ.round).t;
    return R.thumb(t, gem, px * 2, 'ga|' + key + '|' + dz, { bg: -1, tilt: 0.08, rot: 0.42 }); }
  function cut2d(gem, px) {   // no WebGL: a face-up brilliant drawn facet by facet
    var g = typeof gem === 'string' && w.TMGemRender ? w.TMGemRender.gemFromName(gem) : gem && gem.color ? gem : { color: [0.6, 0.7, 0.9] }, c = g.color, S = px * 2, cv = G.canvas(S), ctx = cv.getContext('2d'), cx = S / 2, cy = S / 2, R = S * 0.44, r = R * 0.55;
    for (var i = 0; i < 16; i++) { var a0 = i / 16 * TAU, a1 = (i + 1) / 16 * TAU, am = (a0 + a1) / 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R); ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R); ctx.lineTo(cx + Math.cos(am) * r, cy + Math.sin(am) * r); ctx.closePath();
      ctx.fillStyle = rgba(mul(c, 0.45 + 0.6 * ((Math.sin(i * 2.3) + 1) / 2))); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = S / 200; ctx.stroke(); }
    ctx.beginPath(); for (var k = 0; k < 8; k++) { var a = k / 8 * TAU + TAU / 32; ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } ctx.closePath(); ctx.fillStyle = rgba(mix(c, [1, 1, 1], 0.25)); ctx.fill(); ctx.stroke();
    return cv.toDataURL('image/png'); }

  /* ── which picture belongs to which item ── [rough look, cut gem (TMGemRender name or optics), cabochon look, bar look] */
  var SCHORL = { name: 'Schorl', ri: 1.63, disp: 0.017, color: [0.2, 0.22, 0.24], depth: 3.2 };
  var SPEC = {   // MINDAT_SPECIMENS, camp gems and geode types
    yogo_sapphire: ['sapphire_yogo', 'Yogo Sapphire'], bitterroot_sapphire: ['sapphire_mt', 'Montana Sapphire'], rock_creek_garnet: ['garnet_worn', 'Almandine Garnet', 'cab_stargarnet'],
    gold_creek_nugget: ['gold_nugget'], blackfoot_gold: ['gold_flakes'], butte_copper: ['copper'], flint_creek_rhodonite: ['rhodonite', null, 'cab_rhodonite'],
    cabinet_tourmaline: ['schorl', SCHORL], montana_fluorite: ['fluorite', 'Fluorite'], idaho_stibnite: ['stibnite'],
    clark_fork_pyrite: ['pyrite'], lightning_quartz: ['quartz', 'Quartz'], stillwater_chromite: ['chromite'], stillwater_pge: ['sperrylite'], flint_creek_tetrahedrite: ['tetrahedrite'],
    sapphire_mtn_kyanite: ['kyanite', 'Kyanite'], noxon_cinnabar: ['cinnabar'], bitterroot_muscovite: ['muscovite'], helena_calcite: ['calcite'],
    idaho_zircon: ['zircon', { name: 'Zircon', ri: 1.95, disp: 0.039, color: [1, 0.66, 0.32], depth: 1.2 }],
    lightning_ridge_opal: ['opal_black', null, 'opalcab_black'], boulder_opal: ['opal_boulder', null, 'opalcab_boulder'], coober_pedy_opal: ['opal_white', null, 'opalcab_white'],
    camp_tourmaline: ['tourmaline_pink', 'Watermelon Tourmaline'], camp_emerald: ['emerald', 'Emerald'], camp_ruby: ['ruby', 'Ruby'], camp_amethyst: ['amethyst', 'Amethyst'], camp_diamond: ['diamond', 'Diamond'], camp_topaz: ['topaz', 'Imperial Topaz'], camp_alexandrite: ['alexandrite', 'Alexandrite'],
    sedimentary_geode: ['geode_quartz'], volcanic_geode: ['geode_amethyst'], thunder_egg: ['geode_thunder'],
  };
  var IDS = {   // resource / market / crystal ids
    gravel: ['gravel'], river_gravel: ['gravel'], quartz: ['quartz', 'Quartz'], pyrite: ['pyrite'], clay: ['clay'], goldflk: ['gold_flakes'], gold_dust: ['gold_dust'], silver: ['silver', null, null, 'silver_bar'], copper: ['copper', null, null, 'copper_bar'],
    iron: ['iron'], iron_ore: ['iron'], coal: ['coal'], garnet: ['garnet', 'Almandine Garnet'], goldnug: ['gold_nugget', null, null, 'gold_bar'], gold_nugget: ['gold_nugget'], gold: ['gold_nugget', null, null, 'gold_bar'], sapphire: ['sapphire_mt', 'Montana Sapphire'], goldvein: ['gold_vein', null, null, 'gold_bar'],
    emerald: ['emerald', 'Emerald'], ruby: ['ruby', 'Ruby'], amethyst: ['amethyst', 'Amethyst'], diamond: ['diamond', 'Diamond'], topaz: ['topaz', 'Imperial Topaz'], alexandrite: ['alexandrite', 'Alexandrite'], platinum: ['platinum', null, null, 'platinum_bar'],
    palladium: ['platinum', null, null, 'platinum_bar'], ree: ['monazite'], tourmaline: ['tourmaline_pink', 'Rubellite Tourmaline'], feldspar: ['feldspar'], mica: ['muscovite'], calcite: ['calcite'], agate: ['agate_fortification', null, 'agatecab_fortification'],
    citrine: ['citrine', 'Citrine'], chalcedony: ['chalcedony', null, 'cab_chalcedony'], jasper: ['jasper', null, 'cab_jasper'], opal: ['opal_black', null, 'opalcab_black'],
  };
  var NAMES = [
    [/black opal|lightning ridge/i, ['opal_black', null, 'opalcab_black']], [/semi.?black|dark opal|grey opal|gray opal/i, ['opal_black', null, 'opalcab_semi_black']], [/boulder opal|koroit|yowah/i, ['opal_boulder', null, 'opalcab_boulder']],
    [/matrix opal|andamooka/i, ['opal_white', null, 'opalcab_matrix']], [/fire opal|mexican/i, ['opal_fire', null, 'opalcab_fire']], [/welo|ethiopian/i, ['opal_white', null, 'opalcab_welo']], [/crystal opal/i, ['opal_crystal', null, 'opalcab_crystal']],
    [/jelly opal|water opal/i, ['opal_crystal', null, 'opalcab_jelly']], [/contraluz/i, ['opal_crystal', null, 'opalcab_contraluz']], [/hyalite/i, ['opal_crystal', null, 'opalcab_hyalite']], [/pink opal/i, ['opal_white', null, 'opalcab_pink']],
    [/peruvian|blue opal/i, ['opal_white', null, 'opalcab_blue']], [/prase opal/i, ['opal_white', null, 'opalcab_prase']], [/dendritic opal/i, ['opal_white', null, 'opalcab_dendritic']], [/morado/i, ['opal_white', null, 'opalcab_morado']],
    [/hydrophane/i, ['opal_white', null, 'opalcab_hydrophane']], [/girasol/i, ['opal_crystal', null, 'opalcab_girasol']], [/honey opal/i, ['opal_white', null, 'opalcab_honey']], [/precious opal|opal/i, ['opal_white', null, 'opalcab_white']],
    [/blue lace/i, ['agate_blue_lace', null, 'agatecab_blue_lace']], [/botswana/i, ['agate_botswana', null, 'agatecab_botswana']], [/laguna/i, ['agate_laguna', null, 'agatecab_laguna']], [/lake superior/i, ['agate_lake_superior', null, 'agatecab_lake_superior']],
    [/crazy lace/i, ['agate_crazy_lace', null, 'agatecab_crazy_lace']], [/moss agate|montana agate/i, ['agate_moss', null, 'agatecab_moss']], [/dendritic agate|tree agate/i, ['agate_dendritic', null, 'agatecab_dendritic']], [/fire agate/i, ['agate_fire', null, 'agatecab_fire']],
    [/eye agate|tube agate/i, ['agate_eye', null, 'agatecab_eye']], [/sardonyx/i, ['agate_sardonyx', null, 'agatecab_sardonyx']], [/onyx/i, ['agate_onyx', null, 'agatecab_onyx']], [/carnelian|\bsard\b/i, ['agate_carnelian', null, 'agatecab_carnelian']],
    [/dryhead|fortification|banded/i, ['agate_dryhead', null, 'agatecab_dryhead']], [/thunder ?egg/i, ['geode_thunder']], [/agate/i, ['agate_fortification', null, 'agatecab_fortification']],
    [/amethyst geode|volcanic geode/i, ['geode_amethyst']], [/calcite geode/i, ['geode_calcite']], [/geode/i, ['geode_quartz']],
    [/star garnet/i, ['garnet_worn', null, 'cab_stargarnet']], [/yogo/i, ['sapphire_yogo', 'Yogo Sapphire']], [/montana sapphire|bitterroot|rock creek sapphire|missouri river/i, ['sapphire_mt', 'Montana Sapphire']], [/padparadscha/i, ['padparadscha', 'Padparadscha']],
    [/pink sapphire/i, ['ruby', 'Pink Sapphire']], [/yellow sapphire/i, ['corundum_y', 'Yellow Sapphire']], [/blue sapphire|ceylon|kashmir/i, ['sapphire', 'Sapphire']], [/sapphire|corundum/i, ['sapphire_mt', 'Sapphire']], [/ruby/i, ['ruby', 'Ruby']], [/red beryl/i, ['morganite', 'Red Beryl']],
    [/emerald/i, ['emerald', 'Emerald']], [/aquamarine/i, ['aquamarine', 'Aquamarine']], [/morganite/i, ['morganite', 'Morganite']], [/heliodor|golden beryl/i, ['heliodor', 'Heliodor']], [/goshenite|beryl/i, ['beryl', 'Goshenite']],
    [/tsavorite/i, ['tsavorite', 'Tsavorite Garnet']], [/demantoid/i, ['tsavorite', 'Demantoid Garnet']], [/spessart|hessonite/i, ['spessartite', 'Spessartite Garnet']], [/rhodolite/i, ['garnet', 'Rhodolite Garnet']], [/pyrope/i, ['garnet', 'Pyrope Garnet']], [/garnet|almandine/i, ['garnet', 'Almandine Garnet']],
    [/ametrine/i, ['amethyst', 'Ametrine']], [/amethyst/i, ['amethyst', 'Amethyst']], [/citrine/i, ['citrine', 'Citrine']], [/smoky/i, ['smoky', 'Smoky Quartz']], [/rose quartz/i, ['rose_quartz', 'Rose Quartz']], [/prasiolite/i, ['quartz', 'Prasiolite']], [/quartz|rock crystal/i, ['quartz', 'Quartz']],
    [/imperial topaz/i, ['topaz', 'Imperial Topaz']], [/blue topaz/i, ['topaz_blue', 'Blue Topaz']], [/topaz/i, ['topaz', 'Topaz']],
    [/schorl|black tourmaline/i, ['schorl', SCHORL]], [/rubellite|pink tourmaline|watermelon/i, ['tourmaline_pink', 'Rubellite Tourmaline']], [/indicolite/i, ['tourmaline_green', 'Indicolite Tourmaline']],
    [/paraiba/i, ['tourmaline_green', 'Paraiba Tourmaline']], [/green tourmaline|verdelite/i, ['tourmaline_green', 'Tourmaline']], [/tourmaline/i, ['tourmaline_pink', 'Rubellite Tourmaline']],
    [/zircon/i, ['zircon', 'Zircon']], [/diamond/i, ['diamond', 'Diamond']], [/alexandrite/i, ['alexandrite', 'Alexandrite']], [/chrysoberyl/i, ['chrysoberyl', 'Chrysoberyl']], [/spinel/i, ['spinel', 'Spinel']], [/peridot|olivine/i, ['peridot', 'Peridot']],
    [/tanzanite|zoisite/i, ['tanzanite', 'Tanzanite']], [/kyanite/i, ['kyanite', 'Kyanite']], [/fluorite/i, ['fluorite', 'Fluorite']], [/apatite/i, ['apatite', 'Apatite']], [/iolite/i, ['tanzanite', 'Iolite']],
    [/stibnite/i, ['stibnite']], [/tetrahedrite/i, ['tetrahedrite']], [/chromite/i, ['chromite']], [/sperrylite|\bpge\b|platinum|palladium/i, ['platinum', null, null, 'platinum_bar']], [/cinnabar/i, ['cinnabar']], [/muscovite|mica/i, ['muscovite']],
    [/pyrite|fool/i, ['pyrite']], [/calcite/i, ['calcite']], [/feldspar|orthoclase|microcline|sunstone|labradorite/i, ['feldspar']], [/monazite|rare earth/i, ['monazite']], [/rhodonite/i, ['rhodonite', null, 'cab_rhodonite']], [/rhodochrosite/i, ['rhodonite', 'Rhodochrosite']],
    [/jasper/i, ['jasper', null, 'cab_jasper']], [/chalcedony/i, ['chalcedony', null, 'cab_chalcedony']], [/magnetite/i, ['magnetite']], [/hematite|iron ore|\biron\b/i, ['iron']], [/\bcoal\b/i, ['coal']], [/\bclay\b/i, ['clay']], [/gravel/i, ['gravel']],
    [/gold dust/i, ['gold_dust']], [/gold (flake|fines)|placer gold|flour gold|flakes/i, ['gold_flakes']], [/lode|gold vein|gold in quartz|gold ore/i, ['gold_vein', null, null, 'gold_bar']], [/nugget|\bgold\b/i, ['gold_nugget', null, null, 'gold_bar']], [/silver/i, ['silver', null, null, 'silver_bar']], [/copper/i, ['copper', null, null, 'copper_bar']],
  ];

  var NOT_STONE = /chest|coffer|strongbox|\bbox\b|vault|\bpan\b|sluice|dredge|drone|tool|\bkey\b|ticket|badge|map|plot|claim|pass|creek placers|river|trail|camp\b|ring\b|necklace|pendant|earring|bracelet|crown|steel|wood|plank|fuel|oil/i;
  function resolve(item, opts) {
    opts = opts || {}; if (item == null || item === '') return null; var o = typeof item === 'string' ? { name: item } : item;
    var id = String(o.specId || o.typeId || o.id || o.key || '').toLowerCase(), name = String(o.gemName || o.name || o.label || ''), ent = null, pre = '';
    var m = /^(cut_|jewel_|bar_|rough_)/.exec(id); if (m) { pre = m[1]; id = id.slice(pre.length); }
    if (typeof item === 'string' && ART[item]) return { key: item, kind: 'art' };
    ent = SPEC[id] || IDS[id] || (o.specId && SPEC[o.specId]);
    var isCut0 = opts.cut != null ? !!opts.cut : (pre === 'cut_' || pre === 'jewel_' || o.type === 'cut_gem' || o.kind === 'cut' || /^(cut|polished|faceted|jewelry)\b|\bjewel(le)?ry\b/i.test(name) || !!(o.cutGrade || o.designName || o.cutBy || o.cutAt || o.polishGrade || o.cutQuality));
    var wantCab0 = opts.cab || /^cab/.test(String(o.design || '')) || o.cut === 'cabochon';
    if (!ent && G.locResolve) { var lr = G.locResolve(id, name, isCut0, wantCab0, opts.bare); if (lr) return lr; }   // a famous-locality specimen (TMGemLoc)
    if (!ent && G.fromData && !/\b(bar|ingot)\b/i.test(name) && pre !== 'bar_') { var dr = G.fromData(o, id, name, isCut0, wantCab0, opts.bare); if (dr) return dr; }
    if (!ent && NOT_STONE.test(name)) return null;
    if (!ent) { var nm = name.replace(/^(rough|cut|polished|faceted|jewelry:|bar:)\s*/i, ''); for (var i = 0; i < NAMES.length; i++) if (NAMES[i][0].test(nm) || (o.species && NAMES[i][0].test(o.species))) { ent = NAMES[i][1]; break; } }
    if (!ent) return null;
    var isCut = opts.cut != null ? !!opts.cut : (pre === 'cut_' || pre === 'jewel_' || o.type === 'cut_gem' || o.kind === 'cut' || /^(cut|polished|faceted|jewelry)\b|\bjewel(le)?ry\b/i.test(name) || !!(o.cutGrade || o.designName || o.cutBy || o.cutAt || o.polishGrade || o.cutQuality));
    var isBar = pre === 'bar_' || /\b(bar|ingot)\b/i.test(name);
    if (isBar && ent[3]) return { key: ent[3], kind: 'bar' };
    if (isCut && (ent[1] || ent[2])) {
      var wantCab = opts.cab || /^cab/.test(String(o.design || '')) || o.cut === 'cabochon';
      if (ent[1] && !(wantCab && ent[2])) { var dz = CUT_FAMILY[String(o.design || '').replace(/-/g, '_')] || null, gname = typeof ent[1] === 'string' ? ent[1] : ent[1].name;
        if (!dz) for (var k = 0; k < CUT_DEFAULT.length; k++) if (CUT_DEFAULT[k][0].test(gname)) { dz = CUT_DEFAULT[k][1]; break; }
        return { key: 'cut:' + gname, kind: 'cut', gem: ent[1], dz: dz || 'round' }; }
      return { key: ent[2], kind: 'cab' }; }
    if (!opts.bare && G.gameSpecimen) { var gk = G.gameSpecimen(id); if (gk) return { key: gk, kind: 'rough' }; }   // in-game specimens: the crystal on its real host rock
    return { key: ent[0], kind: 'rough' };
  }
  var CACHE = {};
  function paint(key, px) { var f = ART[key]; if (!f) return null; var S = Math.round(px * 2), cv = G.canvas(S), ctx = cv.getContext('2d'); try { f(ctx, S); } catch (e) { console.warn('[gemart]', key, e); return null; } return cv.toDataURL('image/png'); }
  function url(item, px, opts) { px = Math.max(16, Math.min(256, Math.round(px || 48))); var r = resolve(item, opts); if (!r) return null; var k = r.key + '|' + (r.dz || '') + '|' + px; if (CACHE[k]) return CACHE[k];
    var u = null; if (r.kind === 'cut') { try { u = cutUrl(r.gem, r.dz, px, r.key); } catch (_) {} if (!u) u = cut2d(r.gem, px); } else u = paint(r.key, px);
    if (u) CACHE[k] = u; return u; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function html(item, px, opts) { opts = opts || {}; px = px || 40; var u = null; try { u = url(item, px, opts); } catch (e) { console.warn('[gemart]', e); }
    var o = item && typeof item === 'object' ? item : { name: item };
    if (!u) return opts.fallback != null ? opts.fallback : esc(o.icon || ''); var alt = esc(o.gemName || o.name || '');
    var r0 = resolve(item, opts) || {};
    return '<img class="tmga" src="' + u + '" width="' + px + '" height="' + px + '" alt="' + alt + '" data-gn="' + esc(o.gemName || o.name || '') + '"' + (o.specId ? ' data-gs="' + esc(o.specId) + '"' : '') + (o.id && !o.specId ? ' data-gi="' + esc(o.id) + '"' : '') + ' data-gc="' + (r0.kind === 'cut' || r0.kind === 'cab' ? 1 : 0) + '" title="' + alt + ' — tap for a 360° view" draggable="false" style="cursor:zoom-in;width:' + px + 'px;height:' + px + 'px;object-fit:contain;vertical-align:middle;display:inline-block;' + (opts.style || '') + '">'; }
  /* drop-in for UI code: returns an <img> for stones/minerals, '' for anything else */
  G.ART = ART; G.nugget = nugget; G.wires = wires; G.cab = cab; G.agate = agate; G.opalCab = opalCab; G.OPAL = OPAL; G.dendrites = dendrites; G.veins = veins; G.one = one; G.CUT_DEFAULT = CUT_DEFAULT; G.CUT_FAMILY = CUT_FAMILY; G.DZ = DZ;
  /** (2026-10-21) what a cut stone really is in its picture: optics (RI, dispersion, body colour, colour depth) + its design's facet table */
  w.tmGemOptics = function (item) { try { var r = resolve(item, { cut: true }); if (!r || r.kind !== 'cut') return null; var R2 = w.TMGemRender, g = typeof r.gem === 'string' ? (R2 ? R2.gemFromName(r.gem) : null) : r.gem, dz = DZ[r.dz] || DZ.round;
    return { gem: g, tiers: dz.t, design: r.dz, designName: dz.n }; } catch (_) { return null; } };
  w.tmGemImg = function (item, px, opts) { try { return url(item, px, opts) ? html(item, px, opts) : ''; } catch (_) { return ''; } };
  w.TMGemArt = { url: url, html: html, resolve: resolve, keys: function () { return Object.keys(ART); }, paint: paint, DZ: DZ };
})(window, document);

/* ── part 3: every mineral in TMGemData drawn from its data — habits, cabochon phenomena and faceted optics ── */
(function (w, d) {
  'use strict';
  var G = w.__TMGA; if (!G || !G.ART || G.fromData) return;
  var H = G.H, P = G.P, ring = G.ring, termAt = G.termAt, solid = G.solid, form = G.form, TAU = G.TAU, rng = G.rng, col = G.col, rgba = G.rgba, mix = G.mix, mul = G.mul, hsl = G.hsl, ART = G.ART;

  /* more crystal habits (y = c axis) */
  H.dt = function () { var r = 0.36; return solid(ring(6, 0, 90, r, 'm').concat(termAt(6, 0, 51.8, r, 0.75, 'r', 1), termAt(6, 0, 51.8, r, 0.75, 'r', -1))); };            // doubly terminated quartz
  H.barrel6 = function () { var r = 0.42; return solid(ring(6, 0, 90, r, 'm').concat(ring(6, 0, 80, r * 1.03, 'b'), ring(6, 0, 100, r * 1.03, 'b'), [P([0, 1, 0], 0.62, 'c'), P([0, -1, 0], 0.62, 'c')])); };
  H.bipyr = function () { return solid(ring(4, 0, 50, 1, 'p', 1).concat(ring(4, 0, 50, 1, 'p', -1), [P([0, 1, 0], 1.1, 'c'), P([0, -1, 0], 1.1, 'c')])); };      // tetragonal dipyramid (scheelite)
  H.tri_bipyr = function () { return solid(ring(3, 90, 62, 0.6, 'p', 1).concat(ring(3, 90, 62, 0.6, 'p', -1), ring(3, 270, 90, 0.75, 'm'))); };                        // trigonal dipyramid (benitoite)
  H.tetratab = function () { return solid(ring(4, 0, 90, 0.8, 'a').concat([P([0, 1, 0], 0.1, 'c'), P([0, -1, 0], 0.1, 'c')], ring(4, 0, 62, 0.78, 'e', 1), ring(4, 0, 62, 0.78, 'e', -1))); };   // wulfenite plates
  H.ortho = function () { return solid([P([1, 0, 0], 0.42, 'a'), P([-1, 0, 0], 0.42, 'a'), P([0, 0, 1], 0.3, 'b'), P([0, 0, -1], 0.3, 'b'), P([1, 0, 1.4], 0.52, 'm'), P([-1, 0, 1.4], 0.52, 'm'), P([1, 0, -1.4], 0.52, 'm'), P([-1, 0, -1.4], 0.52, 'm'),
    P([0.9, 1, 0], 0.95, 'd'), P([-0.9, 1, 0], 0.95, 'd'), P([0, 1, 0.8], 1.0, 'd'), P([0, 1, -0.8], 1.0, 'd'), P([0, -1, 0], 0.9, 'x')]); };
  H.ortab = function () { var pl = ring(2, 0, 90, 0.95, 'a').concat([P([0, 1, 0], 0.17, 'c'), P([0, -1, 0], 0.17, 'c')]); [40, 140, 220, 320].forEach(function (a) { var r = a * Math.PI / 180; pl.push(P([Math.cos(r), 0, Math.sin(r)], 0.72, 'm')); });
    [20, 160, 200, 340].forEach(function (a) { var r = a * Math.PI / 180; pl.push(P([Math.cos(r), 0.9, Math.sin(r)], 0.72, 'o'), P([Math.cos(r), -0.9, Math.sin(r)], 0.72, 'o')); }); return solid(pl); };
  H.monoprism = function () { var pl = []; [[0, 0.36], [90, 0.32], [45, 0.4], [135, 0.4], [180, 0.36], [270, 0.32], [225, 0.4], [315, 0.4]].forEach(function (q) { var r = q[0] * Math.PI / 180; pl.push(P([Math.cos(r), 0, Math.sin(r)], q[1], 'm')); });
    pl.push(P([0.55, 1, 0], 0.95, 'c'), P([-0.3, 1, 0.2], 1.0, 's'), P([-0.55, -1, 0], 0.95, 'c')); return solid(pl); };
  H.tcl = function () { return solid([P([1, 0.2, 0.1], 0.5, 'a'), P([-1, 0.15, -0.2], 0.5, 'a'), P([0.1, 0.3, 1], 0.28, 'b'), P([-0.2, -0.2, -1], 0.28, 'b'), P([0.3, 1, 0.2], 0.85, 'c'), P([-0.4, -1, 0.1], 0.85, 'c'), P([0.7, 0.6, 0.5], 0.72, 'x'), P([-0.6, -0.5, -0.6], 0.7, 'x')]); };
  H.dipyr = function () { var a = 1 / 10.47, b = 1 / 12.87, c = 1 / 24.49, pl = [];   // orthorhombic sulphur: steep {111} dipyramid + small {001}
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (s) { pl.push(P([s[0] * a, c, s[1] * b], 1, 'p'), P([s[0] * a, -c, s[1] * b], 1, 'p')); }); var t = solid(pl.concat([P([0, 1, 0], 1, 'c'), P([0, -1, 0], 1, 'c')])); return t; };
  H.scaleno = function () { return solid(ring(6, 0, 72, 1, 's', 1).concat(ring(6, 30, 72, 1, 's', -1)).map(function (p, i) { return p; }).concat(ring(6, 0, 90, 0.75, 'm'))); };
  H.cluster = null;

  /* spec strings: "habit #colour c.8 l.9 f.3 m i" (c = clarity, l = lustre, f = frosted, m = metallic, i = iridescent tarnish) */
  function parse(spec) { var t = String(spec).trim().split(/\s+/), o = { habit: t[0], c: null }; t.slice(1).forEach(function (x) { if (x[0] === '#') { if (!o.c) o.c = x; else o.c2 = x; } else if (x === 'm') o.metal = 1; else if (x === 'i') o.irid = 1; else if (/^[clf][\d.]+$/.test(x)) o[{ c: 'clear', l: 'lus', f: 'frost' }[x[0]]] = parseFloat(x.slice(1)); else o.word = x; }); return o; }
  function irid(f, base) { var n = f.n0 || f.n, h = (Math.atan2(n[2], n[0]) / TAU + n[1] * 0.35 + 1) % 1; return mix(col(base), hsl(0.55 + h * 0.6, 0.85, 0.5), 0.55); }
  var ROT = { quartz: [0.25, 0.55, -0.42], garnet: [0.5, 0.6, 0.1], barrel: [0.7, 0.4, -0.2], prism6: [0.25, 0.55, -0.42], dt: [0.2, 0.5, -0.9], beryl: [0.3, 0.45, -0.38], barrel6: [0.3, 0.45, -0.3], hexplate: [0.55, 0.4, -0.08], cube: [0.55, 0.65, 0.05], octa: [0.35, 0.55, 0.12], dodeca: [0.5, 0.6, 0.1], tetra: [0.55, 0.75, -0.2],
    rhomb: [0.3, 0.5, 0.2], scaleno: [0.25, 0.4, -0.3], zircon: [0.3, 0.6, -0.3], bipyr: [0.35, 0.5, -0.15], tri_bipyr: [0.6, 0.3, 0], tetratab: [0.7, 0.5, -0.1], topaz: [0.25, 0.5, -0.3], ortho: [0.3, 0.5, -0.25], ortab: [0.75, 0.4, -0.1],
    mono: [0.45, 0.95, -0.1], monoprism: [0.25, 0.6, -0.4], tcl: [0.35, 0.6, -0.2], lump: [0.4, 0.3, 0.1], dipyr: [0.25, 0.5, -0.25], hopper: [0.55, 0.65, 0.05], blade: [0.15, 0.4, -0.5], needles: [0.15, 0.3, 0] };
  function solidFor(h) { switch (h) { case 'prism6': return H.quartz(); case 'dt': return H.dt(); case 'beryl': return H.beryl(); case 'barrel6': return H.barrel6(); case 'hexplate': return H.book(); case 'cube': case 'hopper': return H.cube({ oct: 1.62 });
    case 'octa': return H.octa({ dod: 1.12 }); case 'dodeca': return H.garnet({ trap: 1.2 }); case 'tetra': return H.tetra(); case 'rhomb': return H.rhomb(); case 'scaleno': return H.scaleno(); case 'zircon': return H.zircon(); case 'bipyr': return H.bipyr();
    case 'tri_bipyr': return H.tri_bipyr(); case 'tetratab': return H.tetratab(); case 'topaz': return H.topaz(); case 'ortho': return H.ortho(); case 'ortab': return H.ortab(); case 'mono': return H.mono({ w: 0.5 }); case 'monoprism': return H.monoprism();
    case 'tcl': return H.tcl(); case 'quartz': return H.quartz(); case 'garnet': return H.garnet(); case 'barrel': return H.corundum({ r: 0.62, t: 0.42, barrel: 1 }); case 'dipyr': return H.dipyr(); case 'blade': return H.blade(); case 'lump': return H.lump({ seed: 'lp', n: 22, rough: 0.25 }); } return null; }

  /* 2-D painters for aggregates */
  function rockBase(ctx, S, c, seed) { G.shadowEllipse(ctx, S, S * 0.8, S * 0.4); G.noisePath(ctx, S / 2, S * 0.64, S * 0.4, S * 0.17, 0.15, seed || 'rb'); ctx.fillStyle = G.MXC || c || '#6e665c'; ctx.fill(); }   // G.MXC = the mineral's real host rock
  var P2 = {
    botry: function (ctx, S, o) { var r = rng('bt' + o.c); G.shadowEllipse(ctx, S, S * 0.78, S * 0.38); if (G.MXC) rockBase(ctx, S, null, 'btr'); for (var i = 0; i < 13; i++) G.sphere(ctx, S * (0.24 + r() * 0.52), S * (0.36 + r() * 0.34), S * (0.07 + r() * 0.07), o.c, o.metal); },
    druzy: function (ctx, S, o) { var r = rng('dz' + o.c); rockBase(ctx, S, '#7a6e60', 'dzr'); G.noisePath(ctx, S / 2, S * 0.5, S * 0.36, S * 0.22, 0.12, 'dz'); ctx.save(); ctx.clip(); ctx.fillStyle = rgba(mul(col(o.c), 0.6)); ctx.fillRect(0, 0, S, S);
      for (var i = 0; i < 380; i++) { var x = r() * S, y = r() * S, s = S * (0.008 + r() * 0.014), c = mix(col(o.c), [1, 1, 1], r() * 0.6); ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.7, y + s * 0.5); ctx.lineTo(x - s * 0.7, y + s * 0.5); ctx.closePath(); ctx.fillStyle = rgba(c); ctx.fill(); }
      for (var k = 0; k < 10; k++) { var sx = S * (0.2 + r() * 0.6), sy = S * (0.3 + r() * 0.4), g = ctx.createRadialGradient(sx, sy, 0, sx, sy, S * 0.03); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(sx - S * 0.03, sy - S * 0.03, S * 0.06, S * 0.06); } ctx.restore(); },
    // stilbite-style bow-tie sheaves: blades fanning up and down from a pinched waist
    sheaf: function (ctx, S, o) { var r = rng('sh' + o.c), c = col(o.c); rockBase(ctx, S, '#6a625a', 'shr');
      [[0.36, 0.5, 1], [0.62, 0.46, 0.85], [0.5, 0.6, 0.7]].forEach(function (q) { var cx = S * q[0], cy = S * q[1], k = q[2];
        for (var i = 0; i < 46; i++) { var up = i % 2 ? 1 : -1, a = -Math.PI / 2 * up + (r() - 0.5) * 0.9, L = S * (0.13 + r() * 0.06) * k; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * L, cy - Math.abs(Math.sin(a)) * L * up);
          ctx.strokeStyle = rgba(mix(c, [1, 1, 1], r() * 0.4), 0.9); ctx.lineWidth = S * (0.01 + r() * 0.008) * k; ctx.lineCap = 'round'; ctx.stroke(); }
        ctx.fillStyle = rgba(mul(c, 0.8)); ctx.fillRect(cx - S * 0.03 * k, cy - S * 0.008, S * 0.06 * k, S * 0.016); }); },
    // thomsonite / wavellite / cavansite: balls of needles radiating from a centre
    radial: function (ctx, S, o) { var r = rng('rd' + o.c), c = col(o.c); rockBase(ctx, S, '#6a625a', 'rdr');
      [[0.36, 0.56, 0.15], [0.6, 0.5, 0.18], [0.5, 0.66, 0.1], [0.72, 0.62, 0.09]].forEach(function (q) { var cx = S * q[0], cy = S * q[1], R = S * q[2];
        G.sphere(ctx, cx, cy, R, mul(c, 0.75)); for (var i = 0; i < 90; i++) { var a = r() * Math.PI * 2, L = R * (0.75 + r() * 0.3); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L);
          ctx.strokeStyle = rgba(mix(c, [1, 1, 1], r() * 0.5), 0.55); ctx.lineWidth = S * 0.004; ctx.stroke(); }
        var g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, 0, cx, cy, R); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); }); },
    acicular: function (ctx, S, o) { var r = rng('ac' + o.c), c = col(o.c); rockBase(ctx, S, '#6a625a', 'acr'); for (var k = 0; k < 3; k++) { var cx = S * (0.35 + k * 0.15), cy = S * 0.66;
      for (var i = 0; i < 42; i++) { var a = -Math.PI / 2 + (r() - 0.5) * 2.2, L = S * (0.18 + r() * 0.2), x2 = cx + Math.cos(a) * L, y2 = cy + Math.sin(a) * L; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x2, y2); ctx.strokeStyle = rgba(mix(c, [1, 1, 1], r() * 0.45), 0.85); ctx.lineWidth = S * (0.004 + r() * 0.006); ctx.stroke(); } } },
    fibrous: function (ctx, S, o) { var r = rng('fb' + o.c), c = col(o.c); G.shadowEllipse(ctx, S, S * 0.78, S * 0.4); G.noisePath(ctx, S / 2, S * 0.55, S * 0.4, S * 0.24, 0.1, 'fbo', 9); ctx.fillStyle = rgba(mul(c, 0.6)); ctx.fill(); ctx.save(); ctx.clip();
      for (var i = 0; i < 70; i++) { var y = S * (0.28 + i / 70 * 0.55); ctx.beginPath(); ctx.moveTo(0, y); for (var x = 0; x <= S; x += S / 12) ctx.lineTo(x, y + Math.sin(x / S * 5 + i * 0.3) * S * 0.02); ctx.strokeStyle = rgba(mix(c, [1, 0.9, 0.6], r() * 0.5), 0.6); ctx.lineWidth = S * 0.006; ctx.stroke(); } ctx.restore(); },
    resin: function (ctx, S, o) { var c = col(o.c), cx = S / 2, cy = S * 0.55; G.shadowEllipse(ctx, S, S * 0.8, S * 0.36); G.noisePath(ctx, cx, cy, S * 0.36, S * 0.28, 0.14, 'am'); ctx.save(); ctx.clip();
      var g = ctx.createRadialGradient(cx - S * 0.08, cy - S * 0.1, S * 0.02, cx, cy, S * 0.4); g.addColorStop(0, rgba(mix(c, [1, 0.95, 0.7], 0.6))); g.addColorStop(0.6, rgba(c)); g.addColorStop(1, rgba(mul(c, 0.45))); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      var r = rng('amb'); for (var i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(S * (0.3 + r() * 0.4), S * (0.4 + r() * 0.3), S * (0.006 + r() * 0.012), 0, TAU); ctx.fillStyle = 'rgba(255,240,200,.6)'; ctx.fill(); } ctx.restore(); G.noisePath(ctx, cx, cy, S * 0.36, S * 0.28, 0.14, 'am'); G.gloss(ctx, cx, cy, S * 0.36, S * 0.28, 0.9); },
    pearl: function (ctx, S, o) { var c = col(o.c), x = S / 2, y = S * 0.5, R = S * 0.34; G.shadowEllipse(ctx, S, y + R * 0.95, R); var g = ctx.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.05, x, y, R);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, rgba(c)); g.addColorStop(0.85, rgba(mix(c, [0.75, 0.68, 0.72], 0.6))); g.addColorStop(1, rgba(mul(c, 0.7))); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
      var o2 = ctx.createRadialGradient(x, y, R * 0.6, x, y, R); o2.addColorStop(0, 'rgba(255,180,220,0)'); o2.addColorStop(1, 'rgba(160,220,200,.28)'); ctx.fillStyle = o2; ctx.fill(); },
    coral: function (ctx, S, o) { var r = rng('co'), c = col(o.c); G.shadowEllipse(ctx, S, S * 0.84, S * 0.32);
      function br(x, y, a, L, wd, dep) { if (dep > 4) { G.sphere(ctx, x, y, wd * 0.8, o.c); return; } var x2 = x + Math.cos(a) * L, y2 = y + Math.sin(a) * L; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.strokeStyle = rgba(c); ctx.lineWidth = wd; ctx.lineCap = 'round'; ctx.stroke(); br(x2, y2, a - 0.45 - r() * 0.3, L * 0.72, wd * 0.75, dep + 1); br(x2, y2, a + 0.45 + r() * 0.3, L * 0.72, wd * 0.75, dep + 1); }
      br(S / 2, S * 0.86, -Math.PI / 2, S * 0.2, S * 0.07, 0); },
    glass: function (ctx, S, o) { G.drawCrystals(ctx, S, [{ F: H.lump({ seed: 'obs', n: 22, rough: 0.55, sx: 1.25, sy: 0.85 }), m: { c: o.c, lus: 1, lusType: 'vitreous', clear: 0.12 }, R: [0.45, 0.35, 0.15] }]); },
    tektite: function (ctx, S, o) { var c = col(o.c), cx = S / 2, cy = S * 0.55; G.shadowEllipse(ctx, S, S * 0.82, S * 0.34); G.noisePath(ctx, cx, cy, S * 0.38, S * 0.24, 0.3, 'mol', 60); ctx.save(); ctx.clip();
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.4); g.addColorStop(0, rgba(mix(c, [0.9, 1, 0.6], 0.35))); g.addColorStop(1, rgba(mul(c, 0.55))); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      var r = rng('mo'); for (var i = 0; i < 26; i++) { ctx.beginPath(); ctx.ellipse(S * (0.2 + r() * 0.6), S * (0.35 + r() * 0.4), S * (0.01 + r() * 0.03), S * (0.006 + r() * 0.015), r() * 3, 0, TAU); ctx.fillStyle = 'rgba(10,30,5,.35)'; ctx.fill(); } ctx.restore(); G.noisePath(ctx, cx, cy, S * 0.38, S * 0.24, 0.3, 'mol', 60); G.gloss(ctx, cx, cy, S * 0.38, S * 0.24, 0.6); },
    needles: function (ctx, S, o) { var m = { c: o.c, metal: o.metal, clear: o.clear || 0, lus: o.lus == null ? 0.8 : o.lus, stri: function (f) { return f.tag === 'm' ? [0, 1, 0] : null; }, striGap: 70 }, items = [];
      [[-0.6, 0.05, 1.5], [-0.3, 0.35, 1.8], [0, 0.2, 2], [0.3, -0.25, 1.7], [0.6, 0.1, 1.4], [0.15, 0.6, 1.3], [-0.45, -0.3, 1.2]].forEach(function (q) { items.push({ F: H.needle({ h: q[2] * 0.8, r: 0.08 }), m: m, R: [0.15, q[1], q[0] * 0.75], at: [0, -0.6, q[1] * 0.3] }); }); G.drawCrystals(ctx, S, items); },
  };
  P2.nugget = function (ctx, S, o) { G.nugget(o.c, 'n' + o.c)(ctx, S); };
  P2.wire = function (ctx, S, o) { G.wires(o.c, 'w' + o.c, 0)(ctx, S); };
  P2.dendrite = function (ctx, S, o) { G.wires(o.c, 'd' + o.c, 1)(ctx, S); };
  function crystalOf(spec) { var a = ART[spec]; if (a && a.F) return { F: a.F, m: a.m, R: a.R };
    var o = parse(spec); if (o.habit === 'needles') return { F: H.needle({ r: 0.08, h: 1.4 }), m: { c: o.c, metal: o.metal, clear: o.clear || 0, lus: o.lus == null ? 0.8 : o.lus, stri: function (f) { return f.tag === 'm' ? [0, 1, 0] : null; }, striGap: 70 } };
    if (P2[o.habit]) return null; var F = solidFor(o.habit); if (!F) return null; var m = { c: o.c || '#aaaaaa', clear: o.clear || 0, lus: o.lus == null ? 0.6 : o.lus, frost: o.frost, metal: o.metal };
    if (o.irid) m.zone = function (f) { return irid(f, o.c); }; if (o.habit === 'prism6' || o.habit === 'dt' || o.habit === 'quartz') m.stri = function (f) { return f.tag === 'm' ? [f.n0[2], 0, -f.n0[0]] : null; };
    if (o.habit === 'monoprism' || o.habit === 'ortho') m.stri = function (f) { return f.tag === 'm' || f.tag === 'a' ? [0, 1, 0] : null; };
    return { F: F, m: m, R: ROT[o.habit], habit: o.habit }; }
  function painterFor(spec) {
    if (ART[spec]) return ART[spec];
    var key = 's:' + spec; if (ART[key]) return ART[key];
    var o = parse(spec), fn = null;
    if (P2[o.habit]) fn = function (ctx, S) { P2[o.habit](ctx, S, o); };
    else { var F = solidFor(o.habit); if (!F) return null; var m = { c: o.c || '#aaaaaa', clear: o.clear || 0, lus: o.lus == null ? 0.6 : o.lus, frost: o.frost, metal: o.metal };
      if (o.irid) m.zone = function (f) { return irid(f, o.c); }; if (o.habit === 'prism6' || o.habit === 'dt' || o.habit === 'quartz') m.stri = function (f) { return f.tag === 'm' ? [f.n0[2], 0, -f.n0[0]] : null; };
      if (o.habit === 'monoprism' || o.habit === 'ortho') m.stri = function (f) { return f.tag === 'm' || f.tag === 'a' ? [0, 1, 0] : null; };
      fn = function (ctx, S) { G.drawCrystals(ctx, S, [{ F: F, m: m, R: ROT[o.habit] || [0.35, 0.5, -0.2] }]); }; }
    ART[key] = fn; return fn; }

  /* cabochons: a domed stone with the phenomenon that makes it special */
  function cabPainter(spec) {
    var key = 'cb:' + spec; if (ART[key]) return key;
    var t = spec.split(/\s+/), pat = t[0], c1 = t[1], c2 = t[2], word = t[2] && t[2][0] !== '#' ? t[2] : t[3];
    if (pat === 'opal') { var k = 'opalcab_' + c1; if (!ART[k] && G.OPAL[c1]) ART[k] = G.opalCab(c1); return ART[k] ? k : null; }
    if (pat === 'agate') { var k2 = 'agatecab_' + c1; return ART[k2] ? k2 : null; }
    if (pat === 'pearl') { ART[key] = function (ctx, S) { P2.pearl(ctx, S, { c: c1 }); }; return key; }
    var C1 = col(c1 || '#888888'), C2 = col(c2 && c2[0] === '#' ? c2 : '#ffffff'), rainbow = word === 'rainbow';
    ART[key] = G.cab(c1 || '#888888', function (ctx, S, cx, cy, rx, ry) { var r = rng('cab' + spec), i, k;
      switch (pat) {
        case 'cat': { var g = ctx.createLinearGradient(cx - rx * 0.14, 0, cx + rx * 0.14, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,240,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.12, ry * 1.05, 0, 0, TAU); ctx.fill(); break; }
        case 'star6': case 'star4': { var n = pat === 'star6' ? 3 : 2; ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (i = 0; i < n; i++) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(i * Math.PI / n + 0.2); var g2 = ctx.createLinearGradient(-rx, 0, rx, 0); g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(0.5, 'rgba(255,255,255,.75)'); g2.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g2; ctx.fillRect(-rx, -S * 0.007, rx * 2, S * 0.014); ctx.restore(); }
          var gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.06); gg.addColorStop(0, 'rgba(255,255,255,.7)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = gg; ctx.fillRect(cx - S * 0.06, cy - S * 0.06, S * 0.12, S * 0.12); ctx.restore(); break; }
        case 'adul': { var ga = ctx.createRadialGradient(cx - rx * 0.1, cy - ry * 0.25, 0, cx, cy - ry * 0.1, rx * 0.75); ga.addColorStop(0, rainbow ? 'rgba(150,200,255,.85)' : 'rgba(170,205,255,.9)'); ga.addColorStop(0.6, rainbow ? 'rgba(220,160,255,.35)' : 'rgba(150,190,255,.3)'); ga.addColorStop(1, 'rgba(150,190,255,0)'); ctx.fillStyle = ga; ctx.fillRect(0, 0, S, S); break; }
        case 'labr': G.playOfColor(ctx, S, { cells: 14, alpha: 0.85, cover: 0.65, light: 0.45, hues: rainbow ? [0, 0.08, 0.15, 0.3, 0.5, 0.6, 0.75] : [0.55, 0.6, 0.5, 0.33, 0.12] }, r); break;
        case 'aven': for (i = 0; i < 160; i++) { ctx.fillStyle = rgba(mix(C2, [1, 1, 1], r() * 0.4), 0.5 + r() * 0.5); ctx.fillRect(r() * S, r() * S, S * (0.006 + r() * 0.01), S * (0.006 + r() * 0.01)); } break;
        case 'band': for (i = 14; i > 0; i--) { G.noisePath(ctx, cx + rx * 0.3, cy + ry * 0.2, rx * i / 9, ry * i / 9, 0.12, 'bd' + spec, 40); ctx.fillStyle = rgba(i % 2 ? C1 : C2); ctx.fill(); } break;
        case 'vein': ctx.strokeStyle = rgba(C2, 0.85); for (i = 0; i < 14; i++) { ctx.beginPath(); var x = r() * S, y = r() * S; ctx.moveTo(x, y); for (k = 0; k < 6; k++) { x += (r() - 0.5) * S * 0.18; y += (r() - 0.5) * S * 0.18; ctx.lineTo(x, y); } ctx.lineWidth = S * (0.004 + r() * 0.008); ctx.stroke(); } break;
        case 'mottle': for (i = 0; i < 26; i++) { G.noisePath(ctx, r() * S, r() * S, S * (0.03 + r() * 0.07), S * (0.02 + r() * 0.05), 0.4, 'mt' + i, 20); ctx.fillStyle = rgba(C2, 0.35 + r() * 0.45); ctx.fill(); } break;
        case 'speck': for (i = 0; i < 46; i++) { ctx.beginPath(); ctx.ellipse(r() * S, r() * S, S * (0.006 + r() * 0.022), S * (0.005 + r() * 0.016), r() * 3, 0, TAU); ctx.fillStyle = rgba(C2, 0.8); ctx.fill(); } break;
        case 'orb': for (i = 0; i < 9; i++) { var ox = r() * S, oy = r() * S; for (k = 3; k > 0; k--) { ctx.beginPath(); ctx.arc(ox, oy, S * 0.022 * k, 0, TAU); ctx.fillStyle = rgba(k % 2 ? C2 : C1); ctx.fill(); } } break;
        case 'tiger': for (i = 0; i < 22; i++) { var yy = cy - ry + i * ry * 2 / 22; ctx.beginPath(); ctx.moveTo(0, yy); for (var xx = 0; xx <= S; xx += S / 14) ctx.lineTo(xx, yy + Math.sin(xx / S * 6 + i * 0.7) * S * 0.025); ctx.lineTo(S, yy + S * 0.05); ctx.lineTo(0, yy + S * 0.05); ctx.closePath(); ctx.fillStyle = rgba(i % 3 === 0 ? C2 : mix(C1, [1, 0.9, 0.6], (i % 2) * 0.25)); ctx.fill(); }
          var gt = ctx.createLinearGradient(0, cy - ry * 0.15, 0, cy + ry * 0.15); gt.addColorStop(0, 'rgba(255,240,200,0)'); gt.addColorStop(0.5, 'rgba(255,240,200,.55)'); gt.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = gt; ctx.fillRect(0, cy - ry * 0.15, S, ry * 0.3); break;
        case 'storm': for (i = 0; i < 30; i++) { ctx.beginPath(); var sx = r() * S, sy = r() * S, a = r() * TAU; ctx.moveTo(sx, sy); for (k = 0; k < 8; k++) { a += (r() - 0.5) * 1.4; sx += Math.cos(a) * S * 0.05; sy += Math.sin(a) * S * 0.05; ctx.lineTo(sx, sy); } ctx.strokeStyle = rgba(r() < 0.4 ? C2 : mix(C1, [0.6, 0.75, 1], 0.4), 0.7); ctx.lineWidth = S * (0.01 + r() * 0.025); ctx.lineCap = 'round'; ctx.stroke(); } break;
        case 'swirl': for (i = 0; i < 20; i++) { ctx.beginPath(); var a0 = r() * TAU, rr = S * (0.05 + r() * 0.3); ctx.arc(cx + (r() - 0.5) * rx, cy + (r() - 0.5) * ry, rr, a0, a0 + 1.5 + r() * 2); ctx.strokeStyle = rgba(C2, 0.3 + r() * 0.4); ctx.lineWidth = S * (0.006 + r() * 0.02); ctx.stroke(); } break;
        case 'feather': for (i = 0; i < 8; i++) { var fx = r() * S, fy = r() * S, fa = r() * TAU; for (k = -8; k <= 8; k++) { ctx.beginPath(); ctx.moveTo(fx + Math.cos(fa) * k * S * 0.012, fy + Math.sin(fa) * k * S * 0.012); ctx.lineTo(fx + Math.cos(fa) * k * S * 0.012 + Math.cos(fa + 1.2) * S * 0.06, fy + Math.sin(fa) * k * S * 0.012 + Math.sin(fa + 1.2) * S * 0.06); ctx.strokeStyle = rgba(C2, 0.45); ctx.lineWidth = S * 0.004; ctx.stroke(); } } break;
        case 'druzy': for (i = 0; i < 300; i++) { ctx.fillStyle = rgba(mix(C1, [1, 1, 1], r() * 0.7), 0.9); var dx = r() * S, dy = r() * S, ds = S * (0.006 + r() * 0.012); ctx.beginPath(); ctx.moveTo(dx, dy - ds); ctx.lineTo(dx + ds * 0.7, dy + ds * 0.5); ctx.lineTo(dx - ds * 0.7, dy + ds * 0.5); ctx.closePath(); ctx.fill(); } break;
        case 'irid': case 'nacre': case 'ammo': { var cells = pat === 'ammo' ? 30 : 16; G.playOfColor(ctx, S, { cells: cells, alpha: pat === 'nacre' ? 0.35 : 0.8, cover: 0.9, light: pat === 'nacre' ? 0.75 : 0.5, hues: pat === 'ammo' ? [0, 0.05, 0.1, 0.3, 0.35] : [0.5, 0.6, 0.75, 0.9, 0.12, 0.3] }, r);
          if (pat === 'ammo') { ctx.strokeStyle = 'rgba(20,10,5,.7)'; for (i = 0; i < 12; i++) { ctx.beginPath(); var ax = r() * S, ay = r() * S; ctx.moveTo(ax, ay); ctx.lineTo(ax + (r() - 0.5) * S * 0.3, ay + (r() - 0.5) * S * 0.3); ctx.lineWidth = S * 0.006; ctx.stroke(); } } break; }
        case 'metal': { var gm = ctx.createLinearGradient(0, cy - ry, 0, cy + ry); gm.addColorStop(0, rgba(mix(C1, [1, 1, 1], 0.7))); gm.addColorStop(0.35, rgba(C1)); gm.addColorStop(0.6, rgba(mul(C1, 0.35))); gm.addColorStop(1, rgba(mul(C1, 0.8))); ctx.fillStyle = gm; ctx.fillRect(0, 0, S, S); break; }
        case 'amber': { var gb = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx); gb.addColorStop(0, rgba(mix(C1, [1, 0.95, 0.6], 0.5))); gb.addColorStop(1, rgba(mul(C1, 0.6))); ctx.fillStyle = gb; ctx.fillRect(0, 0, S, S); for (i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(cx + (r() - 0.5) * rx, cy + (r() - 0.5) * ry, S * 0.01, 0, TAU); ctx.fillStyle = 'rgba(255,240,200,.5)'; ctx.fill(); } break; }
        case 'glass': { var gl = ctx.createRadialGradient(cx, cy + ry * 0.3, 0, cx, cy, rx); gl.addColorStop(0, rgba(mix(C1, [1, 1, 1], 0.35))); gl.addColorStop(1, rgba(mul(C1, 0.6))); ctx.fillStyle = gl; ctx.fillRect(0, 0, S, S); break; }
        case 'needle': for (i = 0; i < 30; i++) { ctx.beginPath(); var nx = r() * S, ny = r() * S, na = (r() - 0.5) * 0.8 + 0.8; ctx.moveTo(nx, ny); ctx.lineTo(nx + Math.cos(na) * S * 0.2, ny + Math.sin(na) * S * 0.2); ctx.strokeStyle = rgba(C2, 0.8); ctx.lineWidth = S * 0.004; ctx.stroke(); } break;
        case 'melon': ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fillStyle = rgba(C2); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.78, ry * 0.78, 0, 0, TAU); ctx.fillStyle = '#f4f0ea'; ctx.fill(); ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.7, ry * 0.7, 0, 0, TAU); ctx.fillStyle = rgba(C1); ctx.fill(); break;
        case 'cross': ctx.fillStyle = rgba(C2); ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); ctx.fillRect(-rx, -S * 0.03, rx * 2, S * 0.06); ctx.fillRect(-S * 0.03, -rx, S * 0.06, rx * 2); ctx.restore(); ctx.fillRect(cx - S * 0.06, cy - S * 0.06, S * 0.12, S * 0.12); break;
        case 'dend': G.dendrites(ctx, S, 'cd' + spec, rgba(C2), 5); break;
      } });
    return key; }

  /* faceted gems: optics straight from the data */
  function gemOf(e) { var ri = parseFloat(String(e.RI).replace(/[^\d.]/g, ' ').trim().split(/\s+/)[0]) || 1.55, c = col(e.fc || (/#[0-9a-f]{6}/i.exec(e.art || '') || ['#cccccc'])[0]); return { name: e.name, ri: ri, disp: e.d || 0.015, color: c, depth: e.dp == null ? 1.2 : e.dp }; }
  function dzOf(e, o) { var fam = G.CUT_FAMILY[String(o.design || '').replace(/-/g, '_')]; if (fam) return fam; if (e.dz) return e.dz; var n = e.name + ' ' + (e.p || ''); for (var k = 0; k < G.CUT_DEFAULT.length; k++) if (G.CUT_DEFAULT[k][0].test(n)) return G.CUT_DEFAULT[k][1];
    var m = { cubic: 'round', tetragonal: 'square', hexagonal: 'hexagon', trigonal: 'cushion', orthorhombic: 'octagon', monoclinic: 'oldmine', triclinic: 'cushion', amorphous: 'round' }; return m[e.sys] || 'round'; }
  G.fromData = function (o, id, name, isCut, wantCab, bare) {
    var D = w.TMGemData; if (!D) return null;
    var nm = String(name || '').replace(/^(rough|cut|polished|faceted|jewelry:)\s*/i, '').replace(/\s*\((standard|oval|round|cushion|emerald|cabochon)[^)]*\)\s*$/i, '');
    var e = (id && D.get(id)) || D.get(nm) || (o.species && D.get(o.species)); if (!e) return null;
    if (isCut) {
      if (/f/.test(e.cut) && !(wantCab && e.cb) && (e.fc || /#[0-9a-f]{6}/i.test(e.art || ''))) return { key: 'cut:' + e.id, kind: 'cut', gem: gemOf(e), dz: dzOf(e, o) };
      if (e.cb) { var k = cabPainter(e.cb); if (k) return { key: k, kind: 'cab' }; }
    }
    if (!bare && G.specimen) { var sk = G.specimen(e); if (sk) return { key: sk, kind: 'rough' }; }   // part 4: the crystal habit growing on its host rock
    if (painterFor(e.art)) { var base = ART[e.art] ? e.art : 's:' + e.art, lt = G.lusOf(e.luster), mk = !bare && e.arr === 'keep' && e.matrix && e.matrix !== 'none' && G.MXcol ? e.matrix : '', lk = 'lus:' + lt + '|' + (mk ? 'mx:' + mk + '|' : '') + base;   // the mineral's own lustre (and host rock) from the data
      if (!ART[lk]) ART[lk] = function (ctx, S) { var prev = G.LUS, pm = G.MXC; G.LUS = lt; G.MXC = mk ? G.MXcol(mk) : pm; try { ART[base](ctx, S); } finally { G.LUS = prev; G.MXC = pm; } };
      return { key: lk, kind: 'rough' }; }
    return null;
  };
  G.painterFor = painterFor; G.crystalOf = crystalOf; G.solidFor = solidFor; G.ROT = ROT; G.cabPainter = cabPainter; G.gemOf = gemOf; G.dzOf = dzOf;
})(window, document);

/* ── part 4: specimens — each mineral drawn in its real habit, growing from (or embedded in) its real host rock (TMGemHab) ──
   grp: a group of prisms rising from the rock · spray: a radiating spray · eq: intergrown equant crystals · emb: crystals half-buried in the rock
   tab: plates standing on edge · blade: blades lying across the rock · book: mica books · ret: a reticulated lattice · cross: a cruciform twin
   mass: a massive chunk veined with its host rock. Everything is built from crystal solids, so the 360° viewer turns it for real. */
(function (w) {
  'use strict';
  var G = w.__TMGA, HB = w.TMGemHab; if (!G || !G.fromData || G.specimen || !HB) return;
  var H = G.H, solid = G.solid, rng = G.rng, norm = G.norm, dot = G.dot, ART = G.ART;
  var A = 1.3, B = 0.58, C = 0.98;   // host-rock lump semi-axes (x wide, y tall, z deep)
  function hash3(c, k) { var x = Math.sin(c[0] * 127.1 + c[1] * 311.7 + c[2] * 74.7 + (k || 0) * 17.3) * 43758.5453; return x - Math.floor(x); }
  function pal(cs) { var tot = 0; cs.forEach(function (q) { tot += q[1]; }); return function (h) { var a = h * tot; for (var i = 0; i < cs.length; i++) { a -= cs[i][1]; if (a <= 0) return cs[i][0]; } return cs[0][0]; }; }
  G.MXcol = function (mk) { var M = HB.MX[mk]; return M ? M.c[0][0] : null; };
  var MXM = {};
  function mxMat(mk) { if (MXM[mk]) return MXM[mk]; var M = HB.MX[mk] || HB.MX.granite, pick = pal(M.c);
    return (MXM[mk] = { c: M.c[0][0], lus: M.lus === 'vitreous' ? 0.3 : M.lus === 'pearly' ? 0.45 : M.lus === 'submetallic' ? 0.5 : 0.12, lusType: M.lus || 'dull', frost: 0.1, edge: 'rgba(0,0,0,.18)',
      zone: function (f) { var c0 = f.c0 || [0, 0, 0]; if (M.band) { var b = Math.floor((c0[1] + 0.35 * c0[0] + 0.06 * Math.sin(c0[0] * 4.1 + c0[2] * 3.3)) * M.band + 50); return pick(hash3([b, 0, 0], 3) * 0.65 + hash3(c0, 1) * 0.35); } return pick(hash3(c0, 1)); } }); }
  var SOL = {};
  function lump(key, o) { return SOL[key] || (SOL[key] = H.lump(o)); }
  function rockF(seed) { return lump('mx|' + seed, { seed: 'mx' + seed, n: 96, rough: 0.16, sx: A, sy: B, sz: C }); }
  function rotInv(v, R) { var x = v[0], y = v[1], z = v[2], c, s;   // undo G.rot (y, then x, then z)
    c = Math.cos(-R[2]); s = Math.sin(-R[2]); var x1 = x * c - y * s, y1 = x * s + y * c;
    c = Math.cos(-R[0]); s = Math.sin(-R[0]); var y2 = y1 * c - z * s, z2 = y1 * s + z * c;
    c = Math.cos(-R[1]); s = Math.sin(-R[1]); return [x1 * c + z2 * s, y2, -x1 * s + z2 * c]; }
  function ext(F) { var y0 = 1e9, y1 = -1e9, r = 0; F.forEach(function (f) { f.pts.forEach(function (p) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); r = Math.max(r, Math.hypot(p[0], p[2])); }); }); return { y0: y0, y1: y1, r: r, len: y1 - y0 }; }
  // a point on the top of the rock (x, z in −1…1) and the surface normal there; k < 1 sits just inside the rough surface
  function surf(x, z, k) { var r2 = x * x + z * z; if (r2 > 0.9) { var q = Math.sqrt(0.9 / r2); x *= q; z *= q; r2 = 0.9; } var y = Math.sqrt(1 - r2); k = k || 0.84; return { p: [A * x * k, B * y * k, C * z * k], n: norm([x / A, y / B, z / C]) }; }
  function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function rotZ(F, ang) { var c = Math.cos(ang), s = Math.sin(ang), rz = function (v) { return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };
    return F.map(function (f) { return { n: rz(f.n), pts: f.pts.map(rz), tag: f.tag, c: rz(f.c) }; }); }
  // the crystal, truncated where it enters the rock (the open end is hidden inside it)
  function cutAt(F, R, s, at, p0, n) { var nn = rotInv(n, R), d = (n[0] * (at[0] - p0[0]) + n[1] * (at[1] - p0[1]) + n[2] * (at[2] - p0[2])) / s;
    var pl = F.map(function (f) { return { n: f.n, d: dot(f.n, f.pts[0]), tag: f.tag }; }).concat([{ n: [-nn[0], -nn[1], -nn[2]], d: d, tag: 'cut' }]);
    var out = solid(pl); return out.length >= 4 ? out : F; }   // the 'cut' face (inside the rock) is kept for later clipping but never drawn
  // place a crystal whose c axis points along dir, base sunk `bury` (× its length) below surface point sp
  function grow(F, m, sp, dir, len, spin, bury, X) { X = X || ext(F); dir = norm(dir); var s = len / X.len, R = [Math.asin(Math.max(-1, Math.min(1, dir[2]))), spin, Math.atan2(-dir[0], dir[1])];
    var at = add(sp.p, dir, -X.y0 * s - bury * len); return { F: cutAt(F, R, s, at, sp.p, sp.n), m: m, R: R, at: at, s: s, up: sp.n }; }
  // place a crystal centred on the surface (embedded), any orientation
  function embed(F, m, sp, dir, size, spin, sink, X) { X = X || ext(F); dir = norm(dir); var s = size / Math.max(X.len, 2 * X.r), R = [Math.asin(Math.max(-1, Math.min(1, dir[2]))), spin, Math.atan2(-dir[0], dir[1])];
    var c = rot0([0, (X.y0 + X.y1) / 2, 0], R), at = add(add(sp.p, sp.n, size * (0.5 - sink)), c, -s); return { F: cutAt(F, R, s, at, sp.p, sp.n), m: m, R: R, at: at, s: s, up: sp.n }; }
  function rot0(v, R) { var x = v[0], y = v[1], z = v[2], c, s; c = Math.cos(R[1]); s = Math.sin(R[1]); var x1 = x * c + z * s, z1 = -x * s + z * c;
    c = Math.cos(R[0]); s = Math.sin(R[0]); var y2 = y * c - z1 * s, z2 = y * s + z1 * c; c = Math.cos(R[2]); s = Math.sin(R[2]); return [x1 * c - y2 * s, x1 * s + y2 * c, z2]; }
  function stretch(F, sx, sy, sz) { return solid(G.scaleP(F.map(function (f) { return { n: f.n, d: dot(f.n, f.pts[0]), tag: f.tag }; }), sx, sy, sz)); }
  function jit(r, k) { return [(r() - 0.5) * 2 * k, 0, (r() - 0.5) * 2 * k]; }
  var ACC = { lapis_lazuli: '#c8a848', ruby_zoisite: '#a8203a', maw_sit_sit: '#141414', snowflake_obsidian: '#e8e8e4', bloodstone: '#a8281e', larimar: '#f2f4f2' };   // massive rocks with a third mineral sprinkled through (pyrite in lapis)

  function build(e, cr) {
    var r = rng('sp' + e.id), mk = e.matrix && HB.MX[e.matrix] ? e.matrix : 'granite', items = [], X = cr ? ext(cr.F) : null, el = X ? X.len / (2 * X.r) : 1, m = cr && cr.m;
    var rock = { F: rockF(mk + (e.id.length % 3)), m: mxMat(mk), R: [0, 0, 0], at: [0, 0, 0], base: true }, i, sp, a;
    switch (e.arr) {
      case 'grp': { var short = e.short, n = short ? 6 + Math.floor(r() * 3) : 3 + Math.floor(r() * 3), L0 = short ? 1.0 : el > 1.6 ? 1.6 : 1.3;
        for (i = 0; i < n; i++) { a = r() * 6.283; var rr = i ? 0.3 + r() * 0.35 : 0.05; sp = surf(Math.cos(a) * rr, Math.sin(a) * rr * 0.8);
          var len = (i ? 0.5 + r() * 0.35 : 1) * L0; if (X.r * 2 * len / X.len > 0.85) len = 0.85 * X.len / (2 * X.r);
          items.push(grow(cr.F, m, sp, add(add([0, 1, 0], sp.n, 0.6), jit(r, 0.3), 1), len, r() * 6.283, 0.1, X)); } break; }
      case 'spray': { sp = surf(0.05, 0.1); var n2 = 7 + Math.floor(r() * 5), Fs = el > 2.5 ? cr.F : H.needle({ r: 0.1, h: 1.3 }), Xs = ext(Fs);   // stubby crystals still grow as slender prisms in a spray
        for (i = 0; i < n2; i++) { a = (i / (n2 - 1) - 0.5) * 2.0 + (r() - 0.5) * 0.25; var d2 = [Math.sin(a), Math.cos(a) * 1.1, (r() - 0.5) * 0.8];
          items.push(grow(Fs, m, sp, d2, (1.3 + r() * 0.6) * (1 - Math.abs(a) * 0.18), r() * 6.283, 0.04, Xs)); } break; }
      case 'eq': { var n3 = 4 + Math.floor(r() * 3);
        for (i = 0; i < n3; i++) { a = r() * 6.283; var r3 = i ? 0.25 + r() * 0.45 : 0.08; sp = surf(Math.cos(a) * r3, Math.sin(a) * r3 * 0.85);
          items.push(embed(cr.F, m, sp, add(sp.n, [(r() - 0.5) * 1.6, 0, (r() - 0.5) * 1.6], 1), (i ? 0.6 + r() * 0.35 : 1.2) * (el > 1.4 ? 1.3 : 1), r() * 6.283, 0.3, X)); } break; }
      case 'emb': { var n4 = 1 + Math.floor(r() * 2.6);
        for (i = 0; i < n4; i++) { a = r() * 6.283; var r4 = i ? 0.45 + r() * 0.3 : 0.06; sp = surf(Math.cos(a) * r4, Math.sin(a) * r4 * 0.7);
          var dir4 = el > 1.8 ? add([Math.cos(a + 1.3), 0.25, Math.sin(a + 1.3) * 0.5], sp.n, 0.2) : [r() - 0.5, r() * 0.8 + 0.2, r() - 0.5];
          items.push(embed(cr.F, m, sp, dir4, (i ? 0.6 + r() * 0.25 : 1.35) * (el > 1.8 ? 1.4 : 1), r() * 6.283, el > 1.8 ? 0.28 : 0.38, X)); } break; }
      case 'tab': { if (el > 0.7) return build(Object.assign({}, e, { arr: 'grp' }), cr); var n5 = 3 + Math.floor(r() * 2);
        for (i = 0; i < n5; i++) { a = r() * 6.283; var r5 = i ? 0.3 + r() * 0.35 : 0.05; sp = surf(Math.cos(a) * r5, Math.sin(a) * r5 * 0.7); var b5 = (i * 1.9 + r()) % 6.283;
          items.push(embed(cr.F, m, sp, [Math.cos(b5), 0.2 + r() * 0.3, Math.sin(b5) * 0.6], (i ? 0.75 + r() * 0.3 : 1.3), r() * 6.283, 0.15, X)); } break; }
      case 'blade': { var n6 = 3 + Math.floor(r() * 2), Fb = el > 1.6 ? cr.F : H.blade(), Xb = ext(Fb);
        for (i = 0; i < n6; i++) { a = (i / n6) * 2.4 - 1.2 + (r() - 0.5) * 0.4; sp = surf(-0.35 + i * 0.22, (r() - 0.5) * 0.4);
          items.push(grow(Fb, m, sp, [Math.sin(a) * 1.2, 0.45 + r() * 0.3, -0.25 + r() * 0.2], 1.4 + r() * 0.5, (r() - 0.5) * 0.6, 0.12, Xb)); } break; }
      case 'book': { var n7 = 1 + Math.floor(r() * 2);
        for (i = 0; i < n7; i++) { a = r() * 6.283; sp = surf(i ? Math.cos(a) * 0.5 : -0.05, i ? Math.sin(a) * 0.35 : 0.05);
          items.push(embed(cr.F, m, sp, add(sp.n, [Math.cos(a) * 0.7, 0, Math.sin(a) * 0.4], 1), i ? 0.8 : 1.4, r() * 6.283, 0.3, X)); } break; }
      case 'ret': { var Fn = H.needle({ r: 0.07, h: 1.4 }), Xn = ext(Fn), pn = norm([0, 0.55, 0.85]), u = [1, 0, 0], vv = [0, pn[2], -pn[1]], n8 = 10 + Math.floor(r() * 4);
        for (i = 0; i < n8; i++) { var th = [0, 1.047, 2.094][i % 3] + (r() - 0.5) * 0.08, pa = (r() - 0.5) * 1.3, pb = r() * 0.55, cpos = add(add([0, B * 0.75, 0.1], u, pa), vv, pb), dd = [Math.cos(th) * u[0] + Math.sin(th) * vv[0], Math.cos(th) * u[1] + Math.sin(th) * vv[1], Math.cos(th) * u[2] + Math.sin(th) * vv[2]];
          var l8 = 0.9 + r() * 0.6, s8 = l8 / Xn.len, R8 = [Math.asin(dd[2]), r() * 6.283, Math.atan2(-dd[0], dd[1])], sp8 = surf(cpos[0] / A, cpos[2] / C);
          items.push({ F: cutAt(Fn, R8, s8, cpos, sp8.p, sp8.n), m: m, R: R8, at: cpos, s: s8, up: [0, 1, 0] }); } break; }
      case 'cross': { sp = surf(0, 0.1); var Fc = stretch(cr.F, 0.75, 1.35, 0.75), Xc = ext(Fc), sc = 2.0 / Xc.len, Rc = [-0.3, 0, 0], ctr = add(sp.p, sp.n, 0.5);
        [Fc, rotZ(Fc, Math.PI / 2)].forEach(function (FF) { var at = add(ctr, rot0([0, (Xc.y0 + Xc.y1) / 2, 0], Rc), -sc); items.push({ F: cutAt(FF, Rc, sc, at, sp.p, sp.n), m: m, R: Rc, at: at, s: sc, up: sp.n }); }); break; }
      case 'mass': { var base = col0(e, cr), mp = pal(HB.MX[mk] ? HB.MX[mk].c : [['#777777', 1]]), acc = ACC[e.id], LK = e._look || {}, vein = LK.vein != null ? LK.vein : mk === 'none' ? 0 : 0.2, lusM = cr && cr.m && cr.m.lus != null ? cr.m.lus : 0.4;
        var mm = { c: base, lus: lusM, frost: cr && cr.m ? cr.m.frost : 0.2, metal: cr && cr.m && cr.m.metal, zone: function (f) { var c0 = f.c0 || [0, 0, 0], h = hash3(c0, 2), vb = Math.abs(Math.sin(c0[0] * 3.3 + c0[1] * 5.1 - c0[2] * 2.2));
          if (LK.z === 'band') { var bi = Math.floor((c0[1] * 1.1 + 0.18 * Math.sin(c0[0] * 2.2 + c0[2] * 1.7)) * 12 + 20); return G.mix(G.col(bi % 2 ? LK.c2 || '#ffffff' : base), [1, 1, 1], (hash3(c0, 6) - 0.5) * 0.1); }   // banded massive (Blue John, Inca Rose)
          if (acc && h > 0.9) return acc; if (vb < vein || h < vein * 0.4) return LK.c2 ? LK.c2 : mp(hash3(c0, 4)); var bc = cr && cr.m && cr.m.zone ? G.mix(G.col(base), G.col(cr.m.zone(f, base)), 0.35) : base; return G.mix(G.col(bc), [1, 1, 1], (hash3(c0, 5) - 0.5) * 0.16); } };
        return [{ F: lump('ms|' + e.id, { seed: 'ms' + e.id, n: 64, rough: 0.22, sx: 1.3, sy: 0.85, sz: 1 }), m: mm, R: [0.3, 0.6, 0.1] }]; }
      case 'float': { if (!e._look) return null; return [{ F: cr.F, m: m, R: cr.R || [0.35, 0.5, -0.2] }]; }   // a loose crystal (locality looks)
      default: return null;
    }
    items.unshift(rock); return items;
  }
  function col0(e, cr) { var m = /#[0-9a-f]{6}/i.exec(e.art || ''); return m ? m[0] : cr && cr.m && typeof cr.m.c === 'string' ? cr.m.c : e.fc || '#888888'; }
  G._specBuild = build;
  G.specimen = function (e) {
    if (!e || !e.arr || e.arr === 'keep' || e.arr === 'float') return null;
    var k = 'hab:' + e.id; if (ART[k]) return k;
    var cr = e.arr === 'mass' ? (G.crystalOf(e.art) || null) : G.crystalOf(e.art); if (!cr && e.arr !== 'mass') return null;
    var lt = G.lusOf(e.luster), items = null;
    ART[k] = function (ctx, S) { if (!items) items = build(e, cr) || []; if (!items.length) return; var prev = G.LUS; G.LUS = lt;
      try { G.drawCrystals(ctx, S, items, { tilt: e.arr === 'mass' ? 0 : 0.42, yaw: 0.25, fit: 0.9 }); } finally { G.LUS = prev; } };
    return k; };
  // in-game specimen / resource ids that should show their crystal on its host rock
  G.gameSpecimen = function (id) { var t = HB.GAMEHAB[id], D = w.TMGemData; if (!t || !D) return null; return G.specimen(D.get(t)); };
})(window);

/* ── part 5: locality signatures (TMGemLoc) — the same mineral drawn the way it looks from one famous place:
   its colour, colour bands (parti sapphire), sectors (ametrine, liddicoatite), trapiche spokes, coloured tips, phantoms,
   banded massive material, the crystal form and host rock of that deposit. Pieces are separate convex solids, so the
   zoning is real geometry and turns correctly in the 360° viewer. */
(function (w) {
  'use strict';
  var G = w.__TMGA, LOC = w.TMGemLoc; if (!G || !G._specBuild || G.locResolve || !LOC) return;
  var H = G.H, solid = G.solid, dot = G.dot, col = G.col, mix = G.mix, ART = G.ART;
  function ext(F) { var y0 = 1e9, y1 = -1e9; F.forEach(function (f) { f.pts.forEach(function (p) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); }); return { y0: y0, y1: y1, len: y1 - y0 }; }
  function planes(F) { return F.map(function (f) { return { n: f.n, d: dot(f.n, f.pts[0]), tag: f.tag }; }); }
  function clip(F, extra) { var out = solid(planes(F).concat(extra)); return out.length >= 4 ? out : null; }
  function rot0(v, R) { var x = v[0], y = v[1], z = v[2], c, s; c = Math.cos(R[1]); s = Math.sin(R[1]); var x1 = x * c + z * s, z1 = -x * s + z * c;
    c = Math.cos(R[0]); s = Math.sin(R[0]); var y2 = y * c - z1 * s, z2 = y * s + z1 * c; c = Math.cos(R[2]); s = Math.sin(R[2]); return [x1 * c - y2 * s, x1 * s + y2 * c, z2]; }
  function solidOf(h) { if (h === 'cubocta') return H.cubocta(); if (h === 'cube') return H.cube({ oct: 1.62 }); return G.solidFor(h); }
  // split one placed crystal into coloured pieces (bands along the c axis, or sectors round it)
  function pieces(it, lk) {
    if (!it.at) it.at = [0, 0, 0]; if (!it.s) it.s = 1;
    var F = it.F, X = ext(F), out = [], cols = lk.cols || [lk.c, lk.c2 || lk.c], i, k;
    function piece(F2, c, zb) { if (!F2) return; out.push({ F: F2, m: Object.assign({}, it.m, { c: c, zone: null }), R: it.R, at: it.at, s: it.s, up: it.up, zb: zb || 0 }); }
    if (lk.z === 'parti' || lk.z === 'bands') { var n = cols.length, h = X.len / n;
      for (i = 0; i < n; i++) { var lo = X.y0 + i * h, hi = X.y0 + (i + 1) * h, ex = []; if (i > 0) ex.push({ n: [0, -1, 0], d: -lo, tag: 'zb' }); if (i < n - 1) ex.push({ n: [0, 1, 0], d: hi, tag: 'zb' }); piece(clip(F, ex), cols[i]); } return out; }
    if (lk.z === 'sector' || lk.z === 'trapiche') {   // wedges between rays round the c axis
      var W = []; if (lk.z === 'trapiche') { for (k = 0; k < 6; k++) { var a0 = (k * 60 + 30) * Math.PI / 180; W.push([a0 - 1.0472 + 0.105, a0 - 0.105, lk.c]); W.push([a0 - 0.105, a0 + 0.105, lk.c2 || '#1a1c18']); } }
      else { var ns = 6; for (k = 0; k < ns; k++) W.push([k / ns * 2 * Math.PI, (k + 1) / ns * 2 * Math.PI, cols[k % cols.length]]); }
      W.forEach(function (wd) { var a = wd[0], b = wd[1]; piece(clip(F, [{ n: [Math.sin(a), 0, -Math.cos(a)], d: 0, tag: 'w' }, { n: [-Math.sin(b), 0, Math.cos(b)], d: 0, tag: 'w' }]), wd[2]); }); return out; }
    if (lk.z === 'rings') {   // concentric zones of a polished cross-section slice (liddicoatite): nested slices, the inner ones on top from either side
      var cy2 = (X.y0 + X.y1) / 2; cols.forEach(function (c, j) { var sc = it.s * (1 - j * 0.3), cc = rot0([0, cy2, 0], it.R); out.push({ F: F, m: Object.assign({}, it.m, { c: c, zone: null }), R: it.R, at: [it.at[0] + cc[0] * (it.s - sc), it.at[1] + cc[1] * (it.s - sc), it.at[2] + cc[2] * (it.s - sc)], s: sc, up: it.up, zb: j * 0.3 }); }); return out; }
    if (lk.z === 'layers') {   // several growth zones nested like phantoms (La Barre: blue core, purple lines, golden skin); listed core → outside
      var cyL = (X.y0 + X.y1) / 2, nL = cols.length; cols.forEach(function (c, j) { var f = nL > 1 ? j / (nL - 1) : 1, sc = it.s * (0.55 + 0.45 * f), cc = rot0([0, cyL, 0], it.R);
        out.push({ F: F, m: Object.assign({}, it.m, { c: c, zone: null, clear: j === nL - 1 ? Math.max(0.75, it.m.clear || 0) : 0.35 + 0.35 * f, ghost: j ? 0.52 + 0.1 * (1 - f) : 0 }), R: it.R, at: [it.at[0] + cc[0] * (it.s - sc), it.at[1] + cc[1] * (it.s - sc), it.at[2] + cc[2] * (it.s - sc)], s: sc, up: it.up, zb: -0.5 + j * 0.3 }); }); return out; }
    if (lk.z === 'phantom') {   // a coloured ghost of an earlier crystal inside a clearer one
      var cy = (X.y0 + X.y1) / 2, sIn = it.s * 0.62, c0 = rot0([0, cy, 0], it.R), atIn = [it.at[0] + c0[0] * (it.s - sIn), it.at[1] + c0[1] * (it.s - sIn), it.at[2] + c0[2] * (it.s - sIn)];
      out.push({ F: F, m: Object.assign({}, it.m, { c: lk.c2, clear: 0.2, zone: null }), R: it.R, at: atIn, s: sIn, up: it.up, zb: -0.4 });
      out.push(Object.assign({}, it, { m: Object.assign({}, it.m, { clear: Math.max(0.75, it.m.clear || 0), ghost: 0.55 }), zb: 0.4 })); return out; }
    return [it];
  }
  function lookMat(base, lk, X) { var m = Object.assign({}, base); if (lk.c) m.c = lk.c; if (lk.clear != null) m.clear = lk.clear; if (lk.lus != null) m.lus = lk.lus; if (lk.frost != null) m.frost = lk.frost;
    if (lk.c && !lk.z) m.zone = null;
    if (lk.z === 'tip') m.zone = function (f) { var n = f.n0 || f.n; return n[1] > 0.3 ? lk.c2 : lk.c; };   // coloured terminations
    if (lk.z === 'zone') m.zone = function (f) { var y = f.c0 ? f.c0[1] : 0; return mix(col(lk.c2), col(lk.c), G.smooth(X.y0, X.y1, y)); };
    return m; }
  var DONE = {};
  function locKey(v, bare) { var k = (bare ? 'locb:' : 'loc:') + v.id; if (DONE[k] !== undefined) return DONE[k]; var e = v.e, lk = v.look; if (!e) return (DONE[k] = null);
    var lt = G.lusOf(e.luster);
    if (lk.art || (e.arr === 'keep' && !lk.arr)) {   // agates, opals, amber, botryoidal crusts: their own painter, locality colour + host rock
      var spec = lk.art ? (ART[lk.art] ? lk.art : lk.art + ' ' + (lk.c || (/#[0-9a-f]{6}/i.exec(e.art || '') || ['#e8901c'])[0])) : lk.c ? String(e.art).replace(/#[0-9a-f]{6}/i, lk.c) : e.art, f = G.painterFor(spec); if (!f) return (DONE[k] = null);
      var mk = lk.mx || e.matrix, mxc = mk && mk !== 'none' && G.MXcol ? G.MXcol(mk) : null;
      ART[k] = function (ctx, S) { var pl = G.LUS, pm = G.MXC; G.LUS = lt; G.MXC = mxc || pm; try { f(ctx, S); } finally { G.LUS = pl; G.MXC = pm; } }; ART[k].keyFor3D = 'lus:' + lt + '|' + (mxc ? 'mx:' + mk + '|' : '') + (ART[spec] ? spec : 's:' + spec);
      return (DONE[k] = k); }
    var cr = lk.h ? { F: solidOf(lk.h), m: (G.crystalOf(e.art) || {}).m || { c: lk.c || '#aaaaaa', lus: 0.6 }, R: G.ROT[lk.h] } : G.crystalOf(e.art), arr = lk.arr || e.arr;
    if (!cr && arr !== 'mass') return (DONE[k] = null);
    if (cr && lk.slice) { var Xs = ext(cr.F), mid = (Xs.y0 + Xs.y1) / 2, th = Xs.len * (parseFloat(lk.slice) > 0.01 && parseFloat(lk.slice) < 1 ? parseFloat(lk.slice) : 0.06); cr = { F: clip(cr.F, [{ n: [0, 1, 0], d: mid + th, tag: 'c' }, { n: [0, -1, 0], d: -(mid - th), tag: 'c' }]) || cr.F, m: cr.m, R: [1.35, 0.3, 0] }; }   // a polished slice across the crystal
    else if (cr && lk.z === 'trapiche') cr = { F: cr.F, m: cr.m, R: [1.05, 0.35, 0.1] };   // look down the c axis at the spokes
    var X = cr ? ext(cr.F) : null, cr2 = cr ? { F: cr.F, m: lookMat(cr.m, lk, X), R: cr.R } : null;
    if (bare) arr = 'float';   // just the rough crystal, out of its host rock (the lapidary bench)
    var e2 = Object.assign({}, e, { id: v.id, arr: arr, matrix: lk.mx || e.matrix, _look: lk, art: lk.c ? String(e.art).replace(/#[0-9a-f]{6}/i, lk.c) : e.art });
    var items = null;
    ART[k] = function (ctx, S) { if (!items) { items = []; (G._specBuild(e2, cr2) || []).forEach(function (it) { if (it.base || !lk.z || lk.z === 'tip' || lk.z === 'zone' || lk.z === 'band') items.push(it); else items.push.apply(items, pieces(it, lk)); }); }
      if (!items.length) return; var pl = G.LUS; G.LUS = lt; try { G.drawCrystals(ctx, S, items, { tilt: arr === 'mass' || arr === 'float' ? 0.15 : 0.42, yaw: 0.25, fit: 0.9 }); } finally { G.LUS = pl; } };
    return (DONE[k] = k); }
  // resolve hook (called from TMGemArt.resolve): rough → locality specimen; cut → the species' optics in the locality's colour
  G.locResolve = function (id, name, isCut, wantCab, bare) {
    var v = LOC.get(id); if (!v && name) { var nm = String(name).replace(/^(rough|cut|polished|faceted|jewelry:)\s*/i, '').toLowerCase(); v = LOC.list.filter(function (x) { return x.name.toLowerCase() === nm; })[0]; }
    if (!v || !v.e) return null; var e = v.e, lk = v.look;
    if (isCut) { if (/f/.test(e.cut) && !(wantCab && e.cb)) { var g = G.gemOf(e), cl = LOC.cutLook ? LOC.cutLook(v) : null, c = (cl && cl.color) || lk.fc || lk.c || (lk.cols && lk.cols[0]); if (c) g.color = col(c); if (cl && cl.zone) g.zone = cl.zone; g.name = v.name; return { key: 'cut:' + v.id, kind: 'cut', gem: g, dz: G.dzOf(e, {}) }; }
      if (e.cb) { var cb = e.cb, hx = 0; if (lk.c || lk.cols) cb = cb.replace(/#[0-9a-f]{6}/gi, function (m0) { hx++; return hx === 1 ? (lk.c || lk.cols[0]) : hx === 2 && lk.vein === 0 ? (lk.c || lk.cols[0]) : hx === 2 && lk.c2 ? lk.c2 : m0; });   // cabochon in the locality's colours
        var ck = G.cabPainter(cb); if (ck) return { key: ck, kind: 'cab' }; } }
    var k = locKey(v, !!bare && !(v.look && (v.look.arr === 'mass'))); return k ? { key: k, kind: 'rough' } : null; };
  G.locKey = function (id) { var v = LOC.get(id); return v ? locKey(v) : null; };
})(window);
