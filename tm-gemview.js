/* ─────────────────────────────────────────────────────────────────────────────
   tm-gemview.js — a 360° viewer for every stone in the game.
     • rough crystals & nuggets: the same crystal solids as the icons, turned in real time (lights stay put,
       so faces flash as they pass the light)
     • faceted gems: TMGemRender ray-traces the real Gem Bot design live — drag to rock and spin it
     • cabochons, slabs, geodes, opal & agate, aggregates (botryoidal, druzy, needles, wires, coral, gravel):
       real 3D models in Three.js with the stone's own painted pattern as the surface
   Drag to rotate · wheel / pinch to zoom · it turns slowly on its own.
     TMGemView.mount(el, item, { cut })   → { stop() }
     TMGemView.open(item, { cut })        — modal with the viewer, key data and a link to the atlas
   Tap any gem picture in the game (or long-press one inside a button) to open it.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMGemView) return;
  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', _thr = null;
  function loadThree() { if (w.THREE) return Promise.resolve(w.THREE); if (!_thr) _thr = new Promise(function (ok, no) { var s = d.createElement('script'); s.src = THREE_URL; s.onload = function () { ok(w.THREE); }; s.onerror = no; d.head.appendChild(s); }); return _thr; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function GA() { return w.TMGemArt; } function G() { return w.__TMGA; }

  /* shared pointer controls: drag = rotate, wheel/pinch = zoom, idle = slow turn */
  function controls(el, st) {
    var pts = {}, last = null, pinch = 0;
    el.style.touchAction = 'none'; el.style.cursor = 'grab';
    el.addEventListener('pointerdown', function (e) { pts[e.pointerId] = [e.clientX, e.clientY]; last = [e.clientX, e.clientY]; st.drag = true; st.idle = 0; el.setPointerCapture && el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
    el.addEventListener('pointermove', function (e) { if (!pts[e.pointerId]) return; var ids = Object.keys(pts);
      if (ids.length === 2) { pts[e.pointerId] = [e.clientX, e.clientY]; var a = pts[ids[0]], b = pts[ids[1]], dd = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) st.zoom = Math.max(0.6, Math.min(2.6, st.zoom * dd / pinch)); pinch = dd; return; }
      st.yaw += (e.clientX - last[0]) * 0.012; st.pitch = Math.max(-1.35, Math.min(1.35, st.pitch + (e.clientY - last[1]) * 0.01)); last = [e.clientX, e.clientY]; pts[e.pointerId] = last; st.dirty = true; });
    function up(e) { delete pts[e.pointerId]; pinch = 0; if (!Object.keys(pts).length) { st.drag = false; el.style.cursor = 'grab'; } }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', function (e) { e.preventDefault(); st.zoom = Math.max(0.6, Math.min(2.6, st.zoom * (e.deltaY > 0 ? 0.92 : 1.08))); st.dirty = true; }, { passive: false });
  }

  /* ── engine 1: the crystal solids, re-drawn each frame from a turning viewpoint ── */
  function crystalEngine(el, painter) {
    var cv = d.createElement('canvas'); cv.style.cssText = 'width:100%;height:100%;display:block'; el.appendChild(cv);
    var ctx = cv.getContext('2d'), st = { yaw: 0.4, pitch: 0.25, zoom: 1, drag: false, idle: 0, alive: true }, raf = 0, lastT = 0; controls(cv, st);
    function frame(t) { if (!st.alive || !cv.isConnected) return; raf = requestAnimationFrame(frame); var dt = Math.min(0.05, (t - lastT) / 1000 || 0); lastT = t;
      if (!st.drag) st.yaw += dt * 0.5;
      var dpr = Math.min(2, w.devicePixelRatio || 1), Wc = Math.min(560, Math.round(cv.clientWidth * dpr)) || 300; if (cv.width !== Wc || cv.height !== Wc) { cv.width = cv.height = Wc; }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, Wc, Wc); ctx.translate(Wc / 2, Wc / 2); ctx.scale(st.zoom, st.zoom); ctx.translate(-Wc / 2, -Wc / 2);
      var g = G(); g.VIEW = { yaw: st.yaw, pitch: st.pitch }; try { painter(ctx, Wc); } catch (e) { console.warn('[gemview]', e); } g.VIEW = null; }
    raf = requestAnimationFrame(frame);
    return { stop: function () { st.alive = false; cancelAnimationFrame(raf); } };
  }

  /* ── engine 2: faceted stones, ray-traced live ── */
  function cutEngine(el, r) {
    var cv = d.createElement('canvas'); cv.style.cssText = 'width:100%;height:100%;display:block;border-radius:12px'; el.appendChild(cv);
    var R = w.TMGemRender, G2 = G(); if (!R) return null; var t = (G2.DZ[r.dz] || G2.DZ.round).t;
    var v = R.view(cv, { design: t, gem: r.gem, bg: -1 }); return v ? { stop: function () { v.stop(); } } : null;
  }

  /* ── engine 3: Three.js models for stones that aren't single crystals ── */
  function hexRgb(h) { var n = parseInt(String(h || '#888888').slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  function specOf(key) { var m = /^s:(\S+)\s+(#[0-9a-f]{6})/i.exec(key); if (m) return { habit: m[1], c: m[2], metal: / m(\s|$)/.test(key) };
    var map = { chalcedony: ['botry', '#bcc9de'], gravel: ['gravel', '#8c8478'], gold_dust: ['dust', '#e9b62a', 1], silver: ['wire', '#d9dde3', 1], copper: ['dendrite', '#c46a32', 1], clay: ['pebble', '#a0704a'] };
    if (map[key]) return { habit: map[key][0], c: map[key][1], metal: !!map[key][2] }; return null; }
  function threeEngine(el, key) {
    var host = d.createElement('div'); host.style.cssText = 'width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#889;font-size:12px'; host.textContent = 'Loading 3D…'; el.appendChild(host);
    var ctl = { alive: true, stop: function () { ctl.alive = false; if (ctl._stop) ctl._stop(); } };
    loadThree().then(function (T) { if (!ctl.alive || !host.isConnected) return; host.textContent = ''; ctl._stop = build(T, host, key); }).catch(function () { host.textContent = '3D view needs a connection to load.'; });
    return ctl;
  }
  function build(T, host, key) {
    var ck = String(key).replace(/^lus:[a-z]+\|(mx:[a-z_]+\|)?/, '');   // the habit behind the lustre / host-rock wrapper decides the model
    var mxm = /\|mx:([a-z_]+)\|/.exec(String(key)), HBm = mxm && w.TMGemHab && w.TMGemHab.MX[mxm[1]], mxc = HBm ? parseInt(HBm.c[0][0].slice(1), 16) : 0x6e665c;   // the mineral's real host rock
    var Wp = host.clientWidth || 320, Hp = host.clientHeight || Wp;
    var R = new T.WebGLRenderer({ antialias: true, alpha: true }); R.setPixelRatio(Math.min(2, w.devicePixelRatio || 1)); R.setSize(Wp, Hp);
    if ('outputEncoding' in R) R.outputEncoding = T.sRGBEncoding; if (T.ACESFilmicToneMapping) { R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.92; }
    R.domElement.style.cssText = 'width:100%;height:100%;display:block'; host.appendChild(R.domElement);
    var sc = new T.Scene(), cam = new T.PerspectiveCamera(32, Wp / Hp, 0.05, 40); cam.position.set(0, 0, 4.6);
    try { var es = new T.Scene(), g = new T.SphereGeometry(10, 32, 16), cl = [], p = g.attributes.position; for (var i = 0; i < p.count; i++) { var y = p.getY(i) / 10, c = new T.Color().setHSL(0.6, 0.2, 0.05 + Math.max(0, y) * 0.42); cl.push(c.r, c.g, c.b); }
      g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); es.add(new T.Mesh(g, new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true })));
      [[4, 5, 5], [-5, 3, 2], [0, -4, 6]].forEach(function (q, k) { var b = new T.Mesh(new T.PlaneGeometry(k === 2 ? 2 : 4, 3), new T.MeshBasicMaterial({ color: k === 2 ? 0x8899aa : 0xffffff, side: T.DoubleSide })); b.position.set(q[0], q[1], q[2]); b.lookAt(0, 0, 0); es.add(b); });
      var pm = new T.PMREMGenerator(R); sc.environment = pm.fromScene(es, 0.03).texture; pm.dispose(); } catch (_) {}
    sc.add(new T.HemisphereLight(0xe8eeff, 0x2a2018, 0.32)); var key1 = new T.DirectionalLight(0xfff6ea, 1.0); key1.position.set(2, 3, 4); sc.add(key1); var rim = new T.DirectionalLight(0x9ab8ff, 0.45); rim.position.set(-3, 1, -3); sc.add(rim);
    var grp = new T.Group(); sc.add(grp);
    var spec = specOf(ck), tex = null;
    function texFor(k, px) { var u = w.TMGemArt.paint(k, px || 256); if (!u) return null; var im = new Image(); var t = new T.Texture(im); im.onload = function () { t.needsUpdate = true; }; im.src = u; if ('encoding' in t) t.encoding = T.sRGBEncoding; t.anisotropy = 4; return { t: t, url: u }; }
    function mat(c, o) { o = o || {}; var C = new T.Color().fromArray(hexRgb(c)); if (C.convertSRGBToLinear) C.convertSRGBToLinear(); return new T.MeshPhysicalMaterial(Object.assign({ color: C, roughness: o.metal ? 0.28 : 0.35, metalness: o.metal ? 1 : 0, clearcoat: o.metal ? 0 : 0.45, clearcoatRoughness: 0.2, envMapIntensity: 0.85 }, o.extra || {})); }
    function rockMat() { var C = new T.Color(mxc); if (C.convertSRGBToLinear) C.convertSRGBToLinear(); return new T.MeshStandardMaterial({ color: C, roughness: 0.95, flatShading: true }); }   // host rock, colour-managed like the minerals
    var rnd = (function () { var s = 1234567; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
    if (/^(opalcab_|agatecab_|cb:|cab_)/.test(ck) && !/^cb:pearl/.test(ck)) {   // a domed cabochon: painted top, flat polished back
      var tx = texFor(key, 256); var dome = new T.SphereGeometry(1, 72, 36, 0, Math.PI * 2, 0, Math.PI / 2), uv = dome.attributes.uv, pp = dome.attributes.position;
      for (var j = 0; j < pp.count; j++) uv.setXY(j, 0.5 + pp.getX(j) * 0.42, 0.5 - pp.getZ(j) * 0.32);
      var top = new T.Mesh(dome, new T.MeshPhysicalMaterial({ map: tx && tx.t, roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.06, envMapIntensity: 0.7 })); top.scale.set(1, 0.42, 0.76); grp.add(top);
      var base = new T.Mesh(new T.CircleGeometry(1, 72), new T.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.6 })); base.rotation.x = Math.PI / 2; base.scale.set(1, 0.76, 1); grp.add(base);
      grp.rotation.x = 0.55;
    } else if (/^cb:pearl|^s:pearl/.test(ck)) {
      var pc = (/(#[0-9a-f]{6})/i.exec(key) || [0, '#f2ece4'])[1]; grp.add(new T.Mesh(new T.SphereGeometry(0.95, 64, 32), mat(pc, { extra: { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 } })));
    } else if (spec && spec.habit === 'botry') {   // grape-like crust over its host rock
      if (HBm) { var rb = new T.Mesh(new T.IcosahedronGeometry(0.9, 2), rockMat()); rb.scale.set(1.35, 0.5, 1.05); rb.position.y = -0.35; grp.add(rb); }
      for (var b = 0; b < 16; b++) { var s = new T.Mesh(new T.SphereGeometry(0.22 + rnd() * 0.22, 32, 16), mat(spec.c, { metal: spec.metal })); s.position.set((rnd() - 0.5) * 1.5, (HBm ? 0.1 : 0) + (rnd() - 0.5) * (HBm ? 0.4 : 0.8), (rnd() - 0.5) * 1.1); grp.add(s); }
    } else if (spec && (spec.habit === 'sheaf' || spec.habit === 'radial')) {   // bow-tie sheaves / radiating balls of needles on a rock
      var rk = new T.Mesh(new T.IcosahedronGeometry(0.9, 2), rockMat()); rk.scale.set(1.3, 0.4, 1); rk.position.y = -0.45; grp.add(rk);
      var nm = mat(spec.c, { extra: { roughness: 0.25, clearcoat: 0.3 } }), ng = spec.habit === 'sheaf' ? new T.BoxGeometry(0.035, 1, 0.008) : new T.CylinderGeometry(0.008, 0.016, 1, 5); ng.translate(0, 0.5, 0);
      var hubs = spec.habit === 'sheaf' ? [[-0.4, 0.25, 0, 0.5], [0.35, 0.2, 0.2, 0.42], [0.05, 0.3, -0.3, 0.38]] : [[-0.35, 0.02, 0.1, 0.32], [0.3, 0.06, -0.1, 0.38], [0.05, -0.05, 0.4, 0.22], [0.55, -0.08, 0.35, 0.18]];
      var per = spec.habit === 'sheaf' ? 70 : 160, im = new T.InstancedMesh(ng, nm, hubs.length * per), m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), k = 0;
      hubs.forEach(function (h) { for (var i = 0; i < per; i++) { var dir;
          if (spec.habit === 'sheaf') { var sgn = i % 2 ? 1 : -1; dir = new T.Vector3((rnd() - 0.5) * 0.7, sgn, (rnd() - 0.5) * 0.35).normalize(); }
          else { do { dir = new T.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); } while (dir.lengthSq() > 1 || dir.lengthSq() < 0.05); dir.normalize(); if (dir.y < -0.3) dir.y = -dir.y * 0.3; dir.normalize(); }
          q.setFromUnitVectors(up, dir); m4.compose(new T.Vector3(h[0], h[1], h[2]), q, new T.Vector3(1, h[3] * (0.85 + rnd() * 0.3), 1)); im.setMatrixAt(k++, m4); }
        if (spec.habit === 'radial') { var core = new T.Mesh(new T.SphereGeometry(h[3] * 0.8, 24, 16), mat(spec.c, { extra: { roughness: 0.6, clearcoat: 0 } })); core.position.set(h[0], h[1], h[2]); grp.add(core); } });
      grp.add(im);
    } else if (spec && (spec.habit === 'druzy' || spec.habit === 'acicular')) {
      var rock = new T.Mesh(new T.IcosahedronGeometry(0.9, 2), rockMat()); rock.scale.set(1.3, 0.45, 1); grp.add(rock);
      var n = spec.habit === 'druzy' ? 700 : 260, cg = spec.habit === 'druzy' ? new T.ConeGeometry(0.035, 0.09, 6) : new T.CylinderGeometry(0.006, 0.012, 0.6, 5); cg.translate(0, spec.habit === 'druzy' ? 0.045 : 0.3, 0); if (spec.habit === 'acicular') grp.position.y = -0.35;
      var im = new T.InstancedMesh(cg, mat(spec.c, { metal: spec.metal, extra: { roughness: 0.15 } }), n), m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
      for (var k = 0; k < n; k++) { var a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()), pos = new T.Vector3(Math.cos(a) * rr * 1.15, 0.38 * (1 - rr * rr * 0.7), Math.sin(a) * rr * 0.85);
        var dir = spec.habit === 'druzy' ? new T.Vector3(pos.x * 0.6, 1, pos.z * 0.6).normalize() : new T.Vector3((rnd() - 0.5) * 1.6, 1, (rnd() - 0.5) * 1.6).normalize();
        if (spec.habit === 'acicular') { var hub = [[-0.45, 0.3], [0.1, -0.15], [0.5, 0.25]][k % 3]; pos.set(hub[0], 0.3, hub[1]); }
        q.setFromUnitVectors(up, dir); m4.compose(pos, q, new T.Vector3(1, 0.6 + rnd() * 0.8, 1)); im.setMatrixAt(k, m4); } grp.add(im);
    } else if (spec && (spec.habit === 'wire' || spec.habit === 'dendrite' || spec.habit === 'coral')) {
      var M = spec.habit === 'coral' ? mat(spec.c, { extra: { roughness: 0.6, clearcoat: 0.2 } }) : mat(spec.c, { metal: 1 });
      var branch = function (p0, dir, len, rad, dep) { if (dep > (spec.habit === 'wire' ? 0 : 4)) return; var pts = [p0.clone()], p1 = p0.clone(), dv = dir.clone();
        for (var s2 = 0; s2 < 8; s2++) { dv.add(new T.Vector3((rnd() - 0.5) * (spec.habit === 'wire' ? 0.9 : 0.25), (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.4)).normalize(); p1 = p1.clone().addScaledVector(dv, len / 8); pts.push(p1); }
        grp.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, rad, 8, false), M));
        if (spec.habit !== 'wire') { if (spec.habit === 'dendrite') pts.forEach(function (pt, i) { if (i % 2 === 0) { var kn = new T.Mesh(new T.SphereGeometry(rad * 1.8, 12, 8), M); kn.position.copy(pt); grp.add(kn); } });
          for (var c2 = 0; c2 < 2; c2++) branch(p1, dv.clone().applyAxisAngle(new T.Vector3(0, 0, 1), (c2 ? 1 : -1) * (0.5 + rnd() * 0.4)), len * 0.68, rad * 0.75, dep + 1); } };
      var nb = spec.habit === 'wire' ? 7 : 2; for (var w2 = 0; w2 < nb; w2++) branch(new T.Vector3((rnd() - 0.5) * 0.8, -0.9, (rnd() - 0.5) * 0.5), new T.Vector3((rnd() - 0.5) * 0.6, 1, (rnd() - 0.5) * 0.4).normalize(), spec.habit === 'wire' ? 1.9 : 0.85, spec.habit === 'wire' ? 0.035 : 0.07, 0);
    } else if (spec && (spec.habit === 'gravel' || spec.habit === 'dust')) {
      var cs = ['#8c8478', '#6f6a63', '#a89c88', '#5d544c', '#b7a990', '#7d6a58'], nn = spec.habit === 'dust' ? 320 : 9;
      for (var gk = 0; gk < nn; gk++) { var rr2 = spec.habit === 'dust' ? 0.03 + rnd() * 0.03 : 0.22 + rnd() * 0.18, peb = new T.Mesh(new T.SphereGeometry(rr2, spec.habit === 'dust' ? 8 : 24, spec.habit === 'dust' ? 6 : 16), spec.habit === 'dust' ? mat('#e9b62a', { metal: 1 }) : mat(cs[gk % cs.length], { extra: { roughness: 0.55, clearcoat: 0.3 } }));
        var a2 = rnd() * Math.PI * 2, q2 = Math.sqrt(rnd()); peb.position.set(Math.cos(a2) * q2 * 1.1, spec.habit === 'dust' ? (1 - q2) * 0.45 - 0.2 : (rnd() - 0.5) * 0.3, Math.sin(a2) * q2 * 0.8); peb.scale.set(1, spec.habit === 'dust' ? 1 : 0.6, 0.85); peb.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); grp.add(peb); }
    } else {   // a slab, slice or rounded lump: its painted face on the front, extruded from its silhouette
      var tx2 = texFor(key, 256); if (!tx2) return function () {};
      var im2 = new Image(); im2.src = tx2.url;
      var make = function () { var c = d.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d'); x.drawImage(im2, 0, 0, 256, 256); var D = x.getImageData(0, 0, 256, 256).data, pts2 = [], edge = [0, 0, 0], ne = 0;
        for (var k2 = 0; k2 < 120; k2++) { var a3 = k2 / 120 * Math.PI * 2, rr3 = 0; for (var rad = 127; rad > 4; rad--) { var px = Math.round(128 + Math.cos(a3) * rad), py = Math.round(128 + Math.sin(a3) * rad), o = (py * 256 + px) * 4; if (D[o + 3] > 200) { rr3 = rad; var o2 = (Math.round(128 + Math.cos(a3) * (rad - 4)) + 256 * Math.round(128 + Math.sin(a3) * (rad - 4))) * 4; edge[0] += D[o2]; edge[1] += D[o2 + 1]; edge[2] += D[o2 + 2]; ne++; break; } }
          pts2.push(new T.Vector2(Math.cos(a3) * rr3 / 128, -Math.sin(a3) * rr3 / 128)); }
        var slab = /^(agate_|geode_|opal_white|opal_crystal)/.test(ck);
        tx2.t.wrapS = tx2.t.wrapT = T.ClampToEdgeWrapping; tx2.t.needsUpdate = true;
        if (!slab) {   // a rounded lump: a sphere pushed out to the stone's outline, its painted face projected front and back
          var rad = pts2.map(function (v) { return Math.hypot(v.x, v.y); }), sg = new T.SphereGeometry(1, 96, 64), sp2 = sg.attributes.position, suv = sg.attributes.uv;
          for (var q3 = 0; q3 < sp2.count; q3++) { var vx = sp2.getX(q3), vy = sp2.getY(q3), vz = sp2.getZ(q3), an = Math.atan2(-vy, vx); if (an < 0) an += Math.PI * 2; var fi = an / (Math.PI * 2) * 120, i0 = Math.floor(fi) % 120, i1 = (i0 + 1) % 120, rf = rad[i0] + (rad[i1] - rad[i0]) * (fi - Math.floor(fi));
            var X = vx * rf, Y = vy * rf; sp2.setXYZ(q3, X, Y, vz * 0.5 * Math.max(0.35, rf)); suv.setXY(q3, 0.5 + X * 0.5, 0.5 + Y * 0.5); }
          sg.computeVertexNormals();
          var metalLump = /gold|platinum|nugget|pyrite|silver|copper|iron/.test(ck); grp.add(new T.Mesh(sg, new T.MeshPhysicalMaterial({ map: tx2.t, roughness: metalLump ? 0.35 : 0.45, metalness: metalLump ? 0.55 : 0, clearcoat: metalLump ? 0 : 0.3, clearcoatRoughness: 0.25, envMapIntensity: metalLump ? 1 : 0.6 }))); grp.rotation.x = -0.2; return; }
        var shp = new T.Shape(pts2), depth = 0.32;
        var geo = new T.ExtrudeGeometry(shp, { depth: depth, bevelEnabled: true, bevelThickness: slab ? 0.06 : 0.2, bevelSize: slab ? 0.03 : 0.12, bevelSegments: slab ? 3 : 8, curveSegments: 1 }); geo.translate(0, 0, -depth / 2);
        tx2.t.repeat.set(0.5, 0.5); tx2.t.offset.set(0.5, 0.5); tx2.t.wrapS = tx2.t.wrapT = T.ClampToEdgeWrapping; tx2.t.needsUpdate = true;
        var ec = ne ? '#' + [edge[0] / ne, edge[1] / ne, edge[2] / ne].map(function (v) { return ('0' + Math.round(v * 0.7).toString(16)).slice(-2); }).join('') : '#666666';
        grp.add(new T.Mesh(geo, [new T.MeshPhysicalMaterial({ map: tx2.t, roughness: 0.3, clearcoat: slab ? 0.8 : 0.3, clearcoatRoughness: 0.1, envMapIntensity: 0.65 }), mat(ec, { extra: { roughness: 0.8, clearcoat: 0 } })]));
        grp.rotation.x = -0.25; };
      if (im2.complete) make(); else im2.onload = make;
    }
    var st = { yaw: grp.rotation.y, pitch: grp.rotation.x, zoom: 1, drag: false, alive: true }, raf = 0, lt = 0, el = R.domElement; controls(el, st);
    (function loop(t) { if (!st.alive || !el.isConnected) return; raf = requestAnimationFrame(loop); var dt = Math.min(0.05, (t - lt) / 1000 || 0); lt = t; if (!st.drag) st.yaw += dt * 0.5;
      grp.rotation.y = st.yaw; grp.rotation.x = st.pitch; cam.position.z = 4.6 / st.zoom; var Wn = host.clientWidth, Hn = host.clientHeight; if (Wn && (Wn !== Wp || Hn !== Hp)) { Wp = Wn; Hp = Hn; R.setSize(Wp, Hp); cam.aspect = Wp / Hp; cam.updateProjectionMatrix(); } R.render(sc, cam); })(0);
    return function () { st.alive = false; cancelAnimationFrame(raf); sc.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); }); }); R.dispose(); if (R.forceContextLoss) R.forceContextLoss(); };
  }

  function mount(el, item, opts) {
    opts = opts || {}; el.innerHTML = ''; var A = GA(), g = G(); if (!A || !g) return null; var r = A.resolve(item, opts); if (!r) return null;
    if (r.kind === 'cut') { var c = cutEngine(el, r); if (c) return c; }
    var painter = g.ART[r.key]; if (!painter) return null;
    // does this picture come from crystal solids? then turn them; otherwise build a 3D model
    // (pure crystal solids turn on the canvas; anything with painted-on detail — opal veins, nugget pits, gold in quartz — becomes a 3D model so the detail turns with the stone)
    var probe = g.canvas(64); g.VIEW = { yaw: 0, pitch: 0 }; g.VIEW_USED = false; g.AFTER_USED = false; g.FLAT_USED = false; try { painter(probe.getContext('2d'), 64); } catch (_) {} g.VIEW = null;
    return g.VIEW_USED && !g.AFTER_USED && !g.FLAT_USED ? crystalEngine(el, painter) : threeEngine(el, painter.keyFor3D || r.key);
  }

  /* ── the pop-up: viewer + the key facts + a link to the atlas ── */
  function locFor(item) { var o = typeof item === 'string' ? { name: item } : item || {}, LC = w.TMGemLoc; if (!LC) return null; var v = LC.get(o.specId) || LC.get(o.id); if (v) return v; var n = String(o.gemName || o.name || '').replace(/^(rough|cut|polished)\s+/i, '').toLowerCase(); return n ? LC.list.filter(function (x) { return x.name.toLowerCase() === n; })[0] || null : null; }
  function dataFor(item) { var D = w.TMGemData; if (!D) return null; var lv0 = locFor(item); if (lv0 && lv0.e) return lv0.e; var o = typeof item === 'string' ? { name: item } : item || {}, c = [o.specId, o.id, o.gemName, o.name, o.species];
    for (var i = 0; i < c.length; i++) { if (!c[i]) continue; var s = String(c[i]).replace(/^(rough|cut|polished|faceted|jewelry:|bar:)\s*/i, ''), e = D.get(s) || D.get(s.replace(/\s*\(.*\)\s*$/, '')) || D.get((/\(([^)]+)\)/.exec(s) || [])[1]); if (e) return e; }
    var sp = o.species && String(o.species).split(/[\s(,]/)[0]; return sp ? D.get(sp) : null; }
  var cur = null;
  function close() { var m = d.getElementById('tmgv'); if (m) m.remove(); if (cur && cur.stop) cur.stop(); cur = null; }
  function open(item, opts) {
    close(); opts = opts || {}; if (!GA()) return; var e = dataFor(item), A = GA(), lv = locFor(item);
    if (typeof item === 'string') item = { name: item }; if (!item || (!item.name && !item.specId && !item.id)) item = e ? { name: e.name } : item;
    var rr = A.resolve(item, { cut: false }), rc = A.resolve(item, { cut: true }); if (!rr && !rc) return;
    var canCut = !!(rc && rr && rc.kind !== 'rough' && rc.key !== rr.key), canRough = !!rr;
    var cutMode = opts.cut != null ? !!opts.cut : !!(A.resolve(item) && A.resolve(item).kind !== 'rough');
    var m = d.createElement('div'); m.id = 'tmgv';
    m.innerHTML = '<style>#tmgv{position:fixed;inset:0;z-index:99999;background:rgba(2,4,10,.82);display:flex;align-items:center;justify-content:center;padding:10px;font:14px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#eaf0ff}'
      + '#tmgv .p{background:radial-gradient(ellipse at 50% 0%,#18264a,#0a0f1e 70%);border:1px solid rgba(120,160,255,.3);border-radius:16px;width:min(460px,100%);max-height:calc(var(--cfg-vh,1vh) * 94);overflow:auto;padding:12px 14px;position:relative;box-shadow:0 20px 60px rgba(0,0,0,.6)}'
      + '#tmgv .x{position:absolute;right:10px;top:10px;width:34px;height:34px;border-radius:50%;border:0;background:rgba(160,40,55,.9);color:#fff;font-weight:800;cursor:pointer;z-index:2}'
      + '#tmgv .tmgv-v{width:100%;aspect-ratio:1;border-radius:12px;background:radial-gradient(circle at 50% 40%,#1c2846,#070b16);margin:6px 0;overflow:hidden}'
      + '#tmgv .tg{display:flex;gap:6px;justify-content:center;margin:4px 0}#tmgv .tg button{padding:6px 12px;border-radius:9px;border:1px solid #4f86ff;background:rgba(40,90,220,.18);color:#dfe9ff;font-weight:700;cursor:pointer}#tmgv .tg button.on{background:#ffd86b;color:#1a1300;border-color:#ffd86b}'
      + '#tmgv table{width:100%;border-collapse:collapse;font-size:13px}#tmgv td{padding:3px 5px;border-bottom:1px solid rgba(255,255,255,.06)}#tmgv td:first-child{color:#9aa8c8;width:42%}#tmgv a{color:#8fb8ff}</style>'
      + '<div class="p"><button class="x" aria-label="Close">✕</button><div style="font-weight:800;font-size:18px;color:#ffd86b;padding-right:40px">' + esc((item && item.name) || (e && e.name) || '') + '</div>'
      + (e && item && item.name && item.name.replace(/^(rough|cut)\s+/i, '') !== e.name ? '<div style="font-size:12.5px;color:#cfe0ff">' + esc(e.name) + '</div>' : '')
      + '<div style="font-size:11.5px;color:#9aa8c8">Drag to turn it · pinch or scroll to zoom</div>'
      + (canCut && canRough ? '<div class="tg"><button data-m="0">Rough / crystal</button><button data-m="1">' + (e && !/f/.test(e.cut) ? 'Polished' : 'Cut') + '</button></div>' : '')
      + '<div class="tmgv-v"></div>'
      + (lv ? '<div style="font-size:13px;margin:4px 0 2px;color:#ffe9a8">📍 <b>' + esc(lv.place) + '</b> · ×' + lv.prem + ' trade premium</div><div style="font-size:13px;margin:0 0 6px">' + esc(lv.trait) + '</div>' : '')
      + (e ? '<div style="font-size:13px;margin:4px 0 6px">' + esc(e.note) + '</div><table>' + [['Formula', e.formula], ['Crystal system', e.sys], ['Mohs hardness', e.H], ['Refractive index', e.RI], ['Specific gravity', e.SG], ['Lustre', e.luster], ['Colours', e.colors]].concat(e.habit ? [['Crystal habit', e.habit]] : []).concat(e.cleave ? [['Cleavage / fracture', e.cleave]] : [])
          .concat(e.mxName && w.TMGemHab ? [['Grows in (host rock)', e.mxName + (w.TMGemHab.ENV[e.env] ? ' · ' + w.TMGemHab.ENV[e.env][0] : '')]] : []).concat(e.ore && w.TMGemHab && w.TMGemHab.ORE[e.ore] ? [['Ore type', w.TMGemHab.ORE[e.ore][0]]] : []).concat(e.ph ? [['Phenomena', e.ph]] : []).concat(e.tr ? [['Treatment', e.tr]] : [])
          .concat(e.rarity && w.TMGemData.geo ? [['Rarity', w.TMGemData.geo.RAR[e.rarity] + (e.rnote ? ' — ' + e.rnote : '')]] : []).concat(e.uses ? [['Industrial uses', e.uses + (e.crit ? ' (U.S. critical mineral)' : '')]] : []).concat(e.price ? [['Reference value', '≈ $' + Number(e.price[0]).toLocaleString() + ' ' + e.price[1]]] : []).concat(e.value ? [['Real-world value index', e.value + ' / 100']] : [])
          .map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>'
        + (e.locs && e.locs.length ? '<div style="margin-top:6px;font-size:12.5px"><b style="color:#9fd0ff">Where it\'s found</b><br>' + e.locs.slice(0, 5).map(function (l) { return esc(l[0]) + ' · <a href="./?lat=' + l[2] + '&lng=' + l[3] + '&z=12" data-fly="' + l[2] + ',' + l[3] + '">📍 plots here</a>'; }).join('<br>') + '</div>' : '')
        + '<div style="margin-top:8px;display:flex;gap:12px;flex-wrap:wrap"><a href="./gem-atlas.html#' + esc(lv ? lv.id : e.id) + '" target="_blank" rel="noopener">📖 Open in the Gem &amp; Mineral Atlas</a><a href="' + (w.TMGemData.mindat(e)) + '" target="_blank" rel="noopener">Mindat ↗</a></div>' : '')
      + '</div>';
    d.body.appendChild(m);
    var view = m.querySelector('.tmgv-v');
    function show(cut) { if (cur && cur.stop) cur.stop(); cur = mount(view, item, { cut: cut }); Array.prototype.forEach.call(m.querySelectorAll('.tg button'), function (b) { b.classList.toggle('on', (b.getAttribute('data-m') === '1') === !!cut); }); }
    m.querySelector('.x').onclick = close;
    // 📍 in the game: fly the map to the locality instead of reloading the page
    Array.prototype.forEach.call(m.querySelectorAll('[data-fly]'), function (a) { a.onclick = function (ev) { var p = a.getAttribute('data-fly').split(','), top = w.top && w.top.tmFlyTo ? w.top : w; if (!top.tmFlyTo && !(w.cfgMap && w.cfgMap.setView)) return; ev.preventDefault(); close(); if (top.tmFlyTo) top.tmFlyTo(+p[0], +p[1], 12); else { try { if (w.cfgGame && w.cfgGame._showPanel) w.cfgGame._showPanel('map'); } catch (_) {} w.cfgMap.setView([+p[0], +p[1]], 12); } }; });   // in the game (or the in-game atlas): fly the map; elsewhere the link opens the game m.addEventListener('click', function (ev) { if (ev.target === m) close(); });
    Array.prototype.forEach.call(m.querySelectorAll('.tg button'), function (b) { b.onclick = function () { show(b.getAttribute('data-m') === '1'); }; });
    d.addEventListener('keydown', function esc2(ev) { if (ev.key === 'Escape') { close(); d.removeEventListener('keydown', esc2); } });
    show(cutMode && (canCut || !canRough));
  }

  /* tap a gem picture anywhere in the game → 360° view (inside buttons/links, use a long-press so the button still works) */
  function itemOf(img) { return { name: img.getAttribute('data-gn') || img.getAttribute('alt') || '', specId: img.getAttribute('data-gs') || undefined, id: img.getAttribute('data-gi') || undefined }; }
  function interactive(el) { for (var i = 0; el && i < 6; i++, el = el.parentElement) { if (el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'SELECT' || el.tagName === 'LABEL' || el.hasAttribute('onclick') || el.hasAttribute('data-it') || el.hasAttribute('data-a') || el.hasAttribute('data-open') || el.hasAttribute('data-resume') || el.getAttribute('role') === 'button') return true; } return false; }
  d.addEventListener('click', function (ev) { var t = ev.target; if (!t || t.tagName !== 'IMG' || !t.classList.contains('tmga') || t.closest('#tmgv')) return; if (interactive(t)) return; ev.preventDefault(); ev.stopPropagation(); open(itemOf(t), { cut: t.getAttribute('data-gc') === '1' }); }, true);
  var lp = null; d.addEventListener('pointerdown', function (ev) { var t = ev.target; if (!t || t.tagName !== 'IMG' || !t.classList.contains('tmga')) return; clearTimeout(lp); lp = setTimeout(function () { open(itemOf(t), { cut: t.getAttribute('data-gc') === '1' }); }, 550); }, true);
  ['pointerup', 'pointercancel', 'pointermove'].forEach(function (k) { d.addEventListener(k, function (ev) { if (k === 'pointermove' && !(Math.abs(ev.movementX) + Math.abs(ev.movementY) > 6)) return; clearTimeout(lp); }, true); });
  d.addEventListener('contextmenu', function (ev) { var t = ev.target; if (t && t.tagName === 'IMG' && t.classList.contains('tmga')) ev.preventDefault(); }, true);

  w.TMGemView = { mount: mount, open: open, close: close, dataFor: dataFor };
})(window, document);
