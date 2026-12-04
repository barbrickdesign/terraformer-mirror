/* ─────────────────────────────────────────────────────────────────────────────
   tm-factory3d.js — the Gem Bot Factory in 3D.
   A futuristic warehouse: racks of 3D printers on the left (up to 100), a hall of Gem Bot Minis
   on the right (up to 100), the central control system in the middle, and robot technicians
   walking between the machines they run (10 each). Everything shown is the player's real,
   server-side factory: prints and cuts finish on real timers.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMFactory3D) return;
  function api() { return w.cfgGame && w.cfgGame._api; }
  function me() { try { return w.cfgGame.getPlayer(); } catch (_) { return null; } }
  function toast(m, t) { try { w.cfgGame._toast(m, t); } catch (_) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dur(ms) { ms = Math.max(0, ms); var h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3); return h ? h + 'h ' + m + 'm' : m + 'm'; }

  var S = null;

  /* ── Merlin: the factory's wizard (white beard, pointed hat, starry robe, staff with a glowing crystal) ── */
  function starTex(T, base, star) { var c = d.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 128, 128);
    for (var i = 0; i < 26; i++) { var px = Math.random() * 128, py = Math.random() * 128, r = 1.5 + Math.random() * 3; x.fillStyle = star; x.beginPath(); for (var k = 0; k < 10; k++) { var a = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; x.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr); } x.closePath(); x.fill(); }
    x.strokeStyle = 'rgba(255,215,90,.55)'; x.lineWidth = 2; x.beginPath(); for (var j = 0; j < 128; j += 32) { x.moveTo(0, j + 8); x.bezierCurveTo(40, j, 88, j + 16, 128, j + 8); } x.stroke();
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 2); return t; }
  /* ── Merlin's beard: a flowing, layered white beard (not a cone) ──
     A lathe-turned body shaped like a real long beard (full at the jaw, narrowing to a wavy, forked
     tip) that lies on his chest and follows the robe, with vertical locks, tapered strands on top,
     a drooping moustache, sideburns and long hair down the back. Hair texture: fine strands. */
  function hairTex(T) { var c = d.createElement('canvas'); c.width = 64; c.height = 256; var x = c.getContext('2d'); x.fillStyle = '#e4e4e8'; x.fillRect(0, 0, 64, 256);
    var R = function (a, b) { return a + Math.random() * (b - a); };
    for (var i = 0; i < 260; i++) { var px = Math.random() * 64, v = Math.floor(R(205, 255)); x.strokeStyle = 'rgba(' + v + ',' + v + ',' + Math.min(255, v + 6) + ',' + R(0.35, 0.9).toFixed(2) + ')'; x.lineWidth = R(0.5, 1.8);
      x.beginPath(); x.moveTo(px, R(-30, 20)); x.bezierCurveTo(px + R(-5, 5), 80, px + R(-7, 7), 170, px + R(-6, 6), R(236, 280)); x.stroke(); }
    for (var j = 0; j < 40; j++) { var qx = Math.random() * 64; x.strokeStyle = 'rgba(140,140,155,' + R(0.15, 0.35).toFixed(2) + ')'; x.lineWidth = R(0.6, 1.4); x.beginPath(); x.moveTo(qx, 0); x.bezierCurveTo(qx + R(-4, 4), 90, qx + R(-6, 6), 180, qx + R(-4, 4), 256); x.stroke(); }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(3, 1); return t; }
  function taperTube(T, pts, r0, r1, mat) {
    var curve = new T.CatmullRomCurve3(pts), segs = 18, rad = 7, geo = new T.TubeGeometry(curve, segs, 1, rad, false), pos = geo.attributes.position, v = new T.Vector3();
    for (var i = 0; i <= segs; i++) { var u = i / segs, c = curve.getPointAt(u), r = r0 + (r1 - r0) * Math.pow(u, 0.8);
      for (var k = 0; k <= rad; k++) { var idx = i * (rad + 1) + k; v.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(r).add(c); pos.setXYZ(idx, v.x, v.y, v.z); } }
    pos.needsUpdate = true; geo.computeVertexNormals(); return new T.Mesh(geo, mat); }
  function buildBeard(T, hairM) {
    var bg = new T.Group(), Y0 = 1.64; bg.position.set(0, Y0, 0);
    var prof = [[0.15, 0.03], [0.205, -0.04], [0.228, -0.14], [0.222, -0.27], [0.195, -0.4], [0.155, -0.52], [0.11, -0.62], [0.065, -0.7], [0.03, -0.76], [0.004, -0.79]];
    var Rof = function (y) { for (var i = 1; i < prof.length; i++) if (y >= prof[i][1]) { var a = prof[i - 1], b = prof[i], f = (y - a[1]) / (b[1] - a[1]); return a[0] + (b[0] - a[0]) * f; } return 0.004; };
    // where the chest is under the beard: neck/chin at the top, the robe (widening downwards) below
    var body = function (Y) { var robe = 0.28 + 0.34 * Math.max(0, 1.55 - Y) / 1.55, f = Math.max(0, Math.min(1, (1.68 - Y) / 0.22)), sm = f * f * (3 - 2 * f); return 0.15 + (robe - 0.15) * sm; };
    var DEPTH = 0.5;   // beard is flatter front-to-back than side-to-side
    var surf = function (y, a, out) { var R = Rof(y), zc = body(Y0 + y) + R * DEPTH - 0.035; return new T.Vector3(Math.sin(a) * R * (out || 1), y, zc + Math.cos(a) * R * DEPTH * (out || 1)); };
    var lathe = new T.LatheGeometry(prof.map(function (p) { return new T.Vector2(p[0], p[1]); }), 64), pos = lathe.attributes.position, v = new T.Vector3();
    for (var i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); var a = Math.atan2(v.x, v.z), y = v.y, R = Math.hypot(v.x, v.z);
      var depthIn = Math.min(1, -y * 3.2), lock = 1 + 0.045 * Math.sin(a * 11 + y * 5) * depthIn + 0.018 * Math.sin(a * 23 - y * 9) * depthIn;   // vertical locks
      var tipWave = y < -0.5 ? 0.05 * Math.sin(a * 4 + 0.6) * ((-0.5 - y) / 0.29) : 0;                                                      // uneven, forked tip
      var zc = body(Y0 + y) + Rof(y) * DEPTH - 0.035;
      pos.setXYZ(i, Math.sin(a) * R * lock, y + tipWave, zc + Math.cos(a) * R * lock * DEPTH); }
    pos.needsUpdate = true; lathe.computeVertexNormals();
    var main = new T.Mesh(lathe, hairM); bg.add(main);
    // loose strands lying over the front, curling a little at the ends
    var rnd = (function () { var sd = 7; return function () { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; })();
    for (var k = 0; k < 18; k++) {
      var a0 = -1.15 + 2.3 * (k + rnd() * 0.6) / 18, y0 = -0.02 - rnd() * 0.3, len = 0.32 + rnd() * 0.42, drift = (rnd() - 0.5) * 0.35, pts = [];
      for (var q = 0; q <= 5; q++) { var u = q / 5, yy = Math.max(-0.77, y0 - len * u), aa = a0 + drift * u * u; var p = surf(yy, aa, 1.03 + 0.03 * Math.sin(u * 3 + k)); if (q === 5) { p.x += Math.sin(a0) * 0.03; p.z += 0.025; } pts.push(p); }
      bg.add(taperTube(T, pts, 0.016 + rnd() * 0.01, 0.003, hairM)); }
    // forked tip locks
    [-1, 0, 1].forEach(function (s2) { var a = s2 * 0.35; bg.add(taperTube(T, [surf(-0.6, a, 0.9), surf(-0.72, a * 1.3, 0.85), new T.Vector3(Math.sin(a) * 0.06 + s2 * 0.025, -0.86 - (s2 ? 0 : 0.03), surf(-0.76, a).z + 0.01)], 0.035, 0.004, hairM)); });
    // drooping moustache (two tapered locks from under the nose, sweeping out and down into the beard)
    [-1, 1].forEach(function (s2) {
      bg.add(taperTube(T, [new T.Vector3(s2 * 0.01, 0.075, 0.236), new T.Vector3(s2 * 0.07, 0.066, 0.232), new T.Vector3(s2 * 0.13, 0.06, 0.212), new T.Vector3(s2 * 0.175, 0.085, 0.19), new T.Vector3(s2 * 0.185, 0.125, 0.17)], 0.03, 0.006, hairM));   // moustache curls up at the ends — a smiling wizard
      // sideburns from in front of the ears down the jaw
      bg.add(taperTube(T, [new T.Vector3(s2 * 0.225, 0.2, 0.0), new T.Vector3(s2 * 0.225, 0.1, 0.06), new T.Vector3(s2 * 0.2, 0.0, 0.13), new T.Vector3(s2 * 0.19, -0.1, 0.19)], 0.05, 0.07, hairM)); });
    // long hair down the back of the head, under the hat
    var back = new T.Mesh(new T.CylinderGeometry(0.245, 0.3, 0.6, 18, 1, true, Math.PI * 0.5, Math.PI), hairM); back.position.set(0, 0.06, -0.02); bg.add(back);
    return bg; }
  function buildMerlin(T) {
    var g = new T.Group(), robeTex = starTex(T, '#1d2a78', '#ffe27a'), robe = new T.MeshStandardMaterial({ map: robeTex, emissive: 0x1a1a55, emissiveMap: robeTex, emissiveIntensity: 0.55, roughness: 0.7 }), hatM = new T.MeshStandardMaterial({ map: starTex(T, '#22308a', '#ffe27a'), emissive: 0x141450, emissiveIntensity: 0.4, roughness: 0.75 });
    var skin = new T.MeshStandardMaterial({ color: 0xf3cba8, roughness: 0.65 }), hairM = new T.MeshStandardMaterial({ map: hairTex(T), color: 0xffffff, roughness: 0.85, side: T.DoubleSide }), wood = new T.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.8 });
    var to = function (par, geo, m, x, y, z) { var o = new T.Mesh(geo, m); o.position.set(x, y, z); par.add(o); return o; };
    var body = new T.Group(); g.add(body);
    to(body, new T.CylinderGeometry(0.28, 0.62, 1.55, 20), robe, 0, 0.78, 0);                                                   // robe
    to(body, new T.CylinderGeometry(0.62, 0.66, 0.06, 20), new T.MeshStandardMaterial({ color: 0x141c55, emissive: 0x2a2a90, emissiveIntensity: 0.4 }), 0, 0.03, 0);
    to(body, new T.TorusGeometry(0.3, 0.035, 8, 24), new T.MeshStandardMaterial({ color: 0xd4a52c, metalness: 0.6, roughness: 0.4, emissive: 0x553300, emissiveIntensity: 0.4 }), 0, 1.0, 0).rotation.x = Math.PI / 2;   // gold belt
    // sparkles drifting over the robe (two twinkling layers)
    var spk = [0, 1].map(function (k) {
      var n = 46, pos = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) { var y = Math.random() * 1.5 + 0.05, r = 0.3 + (0.64 - 0.3) * (1 - y / 1.55) + 0.015, a = Math.random() * Math.PI * 2; pos[i * 3] = Math.sin(a) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = Math.cos(a) * r; }
      var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      var pts = new T.Points(geo, new T.PointsMaterial({ color: k ? 0xfff3a6 : 0xbfe9ff, size: 0.055, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false }));
      body.add(pts); return pts; });
    // arms (pivot at the shoulder); the right hand holds the staff
    var arms = [-1, 1].map(function (s2) { var piv = new T.Group(); piv.position.set(s2 * 0.27, 1.46, 0.02); g.add(piv);
      var arm = to(piv, new T.CylinderGeometry(0.1, 0.16, 0.75, 10), robe, s2 * 0.1, -0.3, 0.03); arm.rotation.z = s2 * 0.5;
      to(piv, new T.SphereGeometry(0.08, 10, 8), skin, s2 * 0.28, -0.58, 0.1); return piv; });
    // head (pivot at the neck) — a cheerful face: bright eyes with highlights, raised brows, rosy cheeks, a smile, an up-curled moustache
    var head = new T.Group(); head.position.set(0, 1.56, 0); g.add(head);
    to(head, new T.SphereGeometry(0.24, 18, 14), skin, 0, 0.22, 0);
    to(head, new T.SphereGeometry(0.045, 8, 6), skin, 0, 0.2, 0.23);
    var eyeM = new T.MeshBasicMaterial({ color: 0x24345e }), shineM = new T.MeshBasicMaterial({ color: 0xffffff }), cheekM = new T.MeshStandardMaterial({ color: 0xf29a9a, roughness: 0.8, transparent: true, opacity: 0.85 });
    var eyes = [];
    [-1, 1].forEach(function (s2) {
      var ew = to(head, new T.SphereGeometry(0.036, 12, 10), shineM, s2 * 0.08, 0.272, 0.2); ew.scale.set(1, 1.1, 0.55);           // whites
      var e = to(head, new T.SphereGeometry(0.024, 10, 8), eyeM, s2 * 0.08, 0.27, 0.214); e.scale.set(1, 1.1, 0.6); eyes.push(e, ew);   // bright, open eyes
      to(head, new T.SphereGeometry(0.008, 6, 5), shineM, s2 * 0.08 + 0.008, 0.281, 0.229);                                          // twinkle
      var brow = to(head, new T.TorusGeometry(0.045, 0.014, 5, 12, Math.PI), hairM, s2 * 0.085, 0.322, 0.205); brow.scale.set(1.15, 0.9, 1);   // high, round, arched brows — a friendly face
      var ch = to(head, new T.SphereGeometry(0.045, 10, 8), cheekM, s2 * 0.13, 0.195, 0.175); ch.scale.set(1, 0.7, 0.45);
    });
    var smile = to(head, new T.TorusGeometry(0.07, 0.016, 6, 18, Math.PI), new T.MeshBasicMaterial({ color: 0x8a2a35 }), 0, 0.13, 0.29); smile.rotation.z = Math.PI;   // a big smile showing through the beard
    var mouth = to(head, new T.CircleGeometry(0.06, 16, Math.PI, Math.PI), new T.MeshBasicMaterial({ color: 0x5a1820 }), 0, 0.13, 0.287);
    var beard = buildBeard(T, hairM); beard.position.set(0, 0.08, 0); head.add(beard);   // (beard was built in body coordinates at y 1.64)
    to(head, new T.CylinderGeometry(0.56, 0.56, 0.04, 24), hatM, 0, 0.41, 0);
    var hat = to(head, new T.ConeGeometry(0.3, 0.95, 20), hatM, 0, 0.89, -0.03); hat.rotation.x = -0.18;
    var hatStar = to(head, new T.OctahedronGeometry(0.05), new T.MeshBasicMaterial({ color: 0xffe27a }), 0, 1.3, -0.18);
    // staff (pivot at the right hand) with a glowing crystal, orbiting wisps and energy rising from the tip
    var staffG = new T.Group(); staffG.position.set(0.58, 0.95, 0.16); g.add(staffG);
    to(staffG, new T.CylinderGeometry(0.035, 0.045, 2.1, 8), wood, 0.04, 0.1, 0.02);
    var crown = to(staffG, new T.TorusGeometry(0.1, 0.018, 6, 16), new T.MeshStandardMaterial({ color: 0xd4a52c, metalness: 0.7, roughness: 0.3 }), 0.04, 1.12, 0.02); crown.rotation.x = Math.PI / 2;
    var gem = to(staffG, new T.OctahedronGeometry(0.12), new T.MeshBasicMaterial({ color: 0x8ff8ff }), 0.04, 1.25, 0.02);
    var halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T), color: 0x7ff6ff, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false })); halo.scale.set(0.8, 0.8, 1); halo.position.copy(gem.position); staffG.add(halo);
    var glow = new T.PointLight(0x7ff6ff, 1.1, 7); glow.position.copy(gem.position); staffG.add(glow);
    var wispM = new T.MeshBasicMaterial({ color: 0xc8fbff, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false });
    var wisps = [0, 1, 2].map(function () { return to(staffG, new T.SphereGeometry(0.025, 6, 5), wispM, 0, 1.25, 0); });
    var NR = 28, rpos = new Float32Array(NR * 3), rise = [];
    for (var i = 0; i < NR; i++) rise.push({ y: Math.random(), a: Math.random() * 6.3, r: 0.03 + Math.random() * 0.08, sp: 0.4 + Math.random() * 0.6 });
    var rgeo = new T.BufferGeometry(); rgeo.setAttribute('position', new T.BufferAttribute(rpos, 3));
    var riseP = new T.Points(rgeo, new T.PointsMaterial({ color: 0x9ffcff, size: 0.05, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false })); staffG.add(riseP);
    // floating name tag
    var tc = d.createElement('canvas'); tc.width = 256; tc.height = 64; var tx = tc.getContext('2d'); tx.fillStyle = 'rgba(10,14,40,.85)'; tx.fillRect(0, 0, 256, 64); tx.strokeStyle = '#ffd86b'; tx.lineWidth = 3; tx.strokeRect(2, 2, 252, 60); tx.fillStyle = '#ffe9a8'; tx.font = 'bold 30px system-ui'; tx.textAlign = 'center'; tx.textBaseline = 'middle'; tx.fillText('🧙 Merlin', 128, 33);
    var tag = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(tc), transparent: true, depthTest: false })); tag.scale.set(1.2, 0.3, 1); tag.position.set(0, 3.15, 0); g.add(tag);
    g.userData.merlin = { T: T, body: body, head: head, arms: arms, staff: staffG, gem: gem, halo: halo, glow: glow, wisps: wisps, rise: rise, riseP: riseP, sparkles: spk, hat: hat, hatStar: hatStar, beard: beard, eyes: eyes, casts: [] };
    return g;
  }
  function glowTex(T) { if (glowTex._t) return glowTex._t; var c = d.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(200,250,255,.6)'); gr.addColorStop(1, 'rgba(120,220,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); glowTex._t = new T.CanvasTexture(c); return glowTex._t; }
  /** Merlin casts a spell: an energy bolt from the staff crystal to `target` (world position). `root` = the scene to draw in.
   *  onHit runs when the bolt lands (e.g. poof a ghost). */
  function merlinCast(g, target, root, onHit, opts) {
    var m = g.userData.merlin; if (!m || !root) return; var T = m.T; opts = opts || {};
    var N = 26, pos = new Float32Array(N * 3), geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    var col = opts.color || 0x9ffcff;
    var line = new T.Line(geo, new T.LineBasicMaterial({ color: col, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false })); line.frustumCulled = false; root.add(line);
    var core = new T.Line(geo, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false })); core.frustumCulled = false; root.add(core);
    var flash = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T), color: col, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); flash.position.copy(target); root.add(flash);
    m.casts.push({ t0: performance.now(), dur: opts.dur || 900, target: target.clone ? target.clone() : new T.Vector3(target.x, target.y, target.z), line: line, core: core, flash: flash, root: root, onHit: onHit, hit: false });
  }
  var _v = null;
  function animMerlin(g, t) {
    var m = g.userData.merlin; if (!m) return; var T = m.T; _v = _v || new T.Vector3();
    if (g.userData.baseY == null) g.userData.baseY = g.position.y;
    var casting = m.casts.length > 0;
    // bubbly: a little hop and sway, a cheerful head-bob, the free arm waving now and then
    g.position.y = g.userData.baseY + Math.abs(Math.sin(t / 330)) * (casting ? 0.015 : 0.045);
    m.body.rotation.z = Math.sin(t / 660) * 0.035; m.body.scale.y = 1 + Math.sin(t / 900) * 0.01;
    m.head.rotation.z = Math.sin(t / 520) * 0.11; m.head.rotation.x = -0.06 + Math.sin(t / 760) * 0.06; m.head.rotation.y = Math.sin(t / 1900) * 0.25;
    var wave = Math.pow(Math.max(0, Math.sin(t / 2600)), 3); m.arms[0].rotation.z = -wave * 2.3 + Math.sin(t / 150) * wave * 0.3; m.arms[0].rotation.x = -wave * 0.25;   // a happy wave now and then
    var blink = (t % 3700) < 120; m.eyes.forEach(function (e) { e.scale.y = blink ? 0.12 : 1.1; });
    // staff: tip forward while casting
    var tgtX = casting ? -0.75 : -0.05 + Math.sin(t / 1100) * 0.05; m.staff.rotation.x += (tgtX - m.staff.rotation.x) * 0.15; m.arms[1].rotation.x = m.staff.rotation.x * 0.8;
    // crystal & energy
    m.gem.rotation.y = t / 380; m.gem.position.y = 1.25 + Math.sin(t / 400) * 0.03;
    m.glow.intensity = (casting ? 2.2 : 1.0) + Math.sin(t / 220) * 0.3; m.halo.material.opacity = (casting ? 1 : 0.65) + Math.sin(t / 180) * 0.15; var hs = (casting ? 1.3 : 0.75) + Math.sin(t / 300) * 0.08; m.halo.scale.set(hs, hs, 1);
    m.wisps.forEach(function (w2, i) { var a = t / 420 + i * 2.09; w2.position.set(0.04 + Math.cos(a) * 0.2, 1.25 + Math.sin(a * 1.7) * 0.08, 0.02 + Math.sin(a) * 0.2); });
    var rp = m.riseP.geometry.attributes.position;
    m.rise.forEach(function (q, i) { q.y += 0.006 * q.sp * (casting ? 2.5 : 1); if (q.y > 1) { q.y = 0; q.a = Math.random() * 6.3; } var r = q.r * (1 + q.y); rp.setXYZ(i, 0.04 + Math.cos(q.a + q.y * 3) * r, 1.3 + q.y * 0.8, 0.02 + Math.sin(q.a + q.y * 3) * r); });
    rp.needsUpdate = true; m.riseP.material.opacity = 0.85;
    // robe sparkle: twinkle and drift
    m.sparkles.forEach(function (sp, k) { sp.material.opacity = 0.35 + 0.55 * Math.abs(Math.sin(t / (k ? 230 : 310) + k)); sp.rotation.y = t / (k ? 5200 : -6100); });
    m.hatStar.rotation.y = t / 500;
    // spell bolts
    if (casting) { m.gem.getWorldPosition(_v); }
    for (var i = m.casts.length - 1; i >= 0; i--) {
      var c = m.casts[i], u = (performance.now() - c.t0) / c.dur, P = c.line.geometry.attributes.position, n = P.count;
      if (u >= 1) { c.root.remove(c.line); c.root.remove(c.core); c.root.remove(c.flash); c.line.geometry.dispose(); m.casts.splice(i, 1); continue; }
      var reach = Math.min(1, u / 0.35), sx = _v.x, sy = _v.y, sz = _v.z, ex = c.target.x, ey = c.target.y, ez = c.target.z;
      for (var k = 0; k < n; k++) { var f = k / (n - 1) * reach, j = (k > 0 && k < n - 1) ? 0.18 * Math.sin(f * Math.PI) : 0;
        P.setXYZ(k, sx + (ex - sx) * f + (Math.random() - 0.5) * j, sy + (ey - sy) * f + Math.sin(f * Math.PI) * 0.6 + (Math.random() - 0.5) * j, sz + (ez - sz) * f + (Math.random() - 0.5) * j); }
      P.needsUpdate = true;
      var fade = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3; c.line.material.opacity = fade; c.core.material.opacity = fade * 0.9;
      if (reach >= 1) { var fl = Math.min(1, (u - 0.35) / 0.15); c.flash.material.opacity = fade * fl; var fs = 0.6 + fl * 1.4; c.flash.scale.set(fs, fs, 1); if (!c.hit) { c.hit = true; if (c.onHit) try { c.onHit(); } catch (_) {} } }
    }
  }
  var MERLIN_LINES = {
    hello: 'Welcome, traveller! I am Merlin, keeper of this factory. Here printers make every part of the Gem Bot Mini, and the Gem Bots cut your rough into gems. Ask me anything.',
    factory: 'The 3D printers on the left make the 29 printed parts of a Gem Bot. When a full set is ready, plus an electronics kit, a Gem Bot is assembled on the bench by the entrance. Each technician minds up to 10 machines — the hands-on steps (setting the stone to the wheel, swapping laps, the transfer) wait for a person.',
    cut: 'A stone goes: preform round at 90°, then the pavilion cone at 45°, then the pavilion facets on the 600 lap, 1200 lap and polish, then the transfer jig turns it crown side out, and the crown is cut the same way. Tap a Gem Bot to open it and run it from its touch screen.',
    real: 'The real Merlin\'s Gem Bot Mini is built by hand for $4,200. Every machine is calibrated by a technician before it ships, so it\'s ready to cut. You can order one from the Gem Bot menu.',
    tip: 'A wizard\'s tip: hire technicians before you build lots of machines. One technician keeps 10 machines busy, and machines waiting for a person do no work.'
  };
  function merlinTalk(where) {
    var old = d.getElementById('merlin-talk'); if (old) old.remove();
    var el = d.createElement('div'); el.id = 'merlin-talk';
    el.style.cssText = 'position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(560px,94vw);z-index:100700;background:linear-gradient(180deg,rgba(24,30,80,.97),rgba(10,12,40,.97));border:2px solid #ffd86b;border-radius:16px;padding:12px 14px;color:#f2ecff;font:14px/1.45 system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.6)';
    var say = function (k) { el.querySelector('#mt-say').textContent = MERLIN_LINES[k]; };
    el.innerHTML = '<div style="display:flex;gap:10px;align-items:flex-start"><div style="font-size:40px;line-height:1">🧙</div><div style="flex:1"><b style="color:#ffd86b">Merlin</b><div id="mt-say" style="margin-top:3px"></div></div><button id="mt-x" style="border:0;background:none;color:#fff;font-size:20px;cursor:pointer">✕</button></div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">' + [['factory', '🏭 How does the factory work?'], ['cut', '💎 How is a stone cut?'], ['real', '🤖 The real Gem Bot Mini'], ['tip', '✨ A tip, please']].map(function (q) { return '<button data-q="' + q[0] + '" style="border:1px solid #ffd86b;background:rgba(255,216,107,.12);color:#ffe9a8;border-radius:10px;padding:6px 10px;cursor:pointer;font-weight:600">' + q[1] + '</button>'; }).join('')
      + (where && where.mine ? '<button data-go="enter" style="border:1px solid #7cf;background:rgba(40,120,220,.3);color:#fff;border-radius:10px;padding:6px 10px;cursor:pointer;font-weight:700">🏭 Take me inside</button>' : '<button data-go="ctl" style="border:1px solid #7cf;background:rgba(40,120,220,.3);color:#fff;border-radius:10px;padding:6px 10px;cursor:pointer;font-weight:700">🖥️ Open the control system</button>')
      + '<button data-go="manual" style="border:1px solid #7cf;background:rgba(40,120,220,.3);color:#fff;border-radius:10px;padding:6px 10px;cursor:pointer;font-weight:700">📖 Gem Bot manual</button></div>';
    d.body.appendChild(el); say('hello');
    el.querySelector('#mt-x').onclick = function () { el.remove(); };
    el.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { say(b.getAttribute('data-q')); }; });
    el.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { var g2 = b.getAttribute('data-go'); el.remove();
      if (g2 === 'ctl' && w.TMGemBot) w.TMGemBot.open('factory', { zTop: true }); else if (g2 === 'manual') w.open('./gembot-manual.html', '_blank'); else if (g2 === 'enter' && where && where.enter) where.enter(); }; });
    return el;
  }
  function close() { if (!S) return; var oc = S.opts && S.opts.onClose; cancelAnimationFrame(S.raf); if (S.unkeys) S.unkeys(); var mt = d.getElementById('merlin-talk'); if (mt) mt.remove(); clearInterval(S.poll); try { S.R.dispose(); } catch (_) {} S.el.remove(); S = null; w.__tmFactoryOpen = false; if (oc) try { oc(); } catch (_) {} }

  function open(opts) {
    var p = me(); if (!p) return; if (S) close(); w.__tmFactoryOpen = true;
    var el = d.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;z-index:100650;background:#03060c;font-family:system-ui,sans-serif;color:#dfe9ff;touch-action:none';
    el.innerHTML = '<style>#f3-top{position:absolute;top:max(8px,env(safe-area-inset-top));left:8px;right:max(8px,env(safe-area-inset-right));display:flex;gap:8px;align-items:center;pointer-events:none}#f3-top>*{flex-shrink:0}#f3-title{flex:1 1 auto!important;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '#f3-bug{pointer-events:auto;width:40px;height:40px;border-radius:50%;border:1px solid rgba(120,190,255,.45);background:rgba(6,14,30,.8);font-size:17px;padding:0;line-height:1}'
      + '@media (max-width:600px){#f3-top{gap:5px}#f3-title{font-size:13px}#f3-top .f3l{display:none}#f3-mode,#f3-ctl{padding:7px 9px!important}#f3-x,#f3-bug{width:34px!important;height:34px!important}}</style>'
      + '<canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas>'
      + '<div id="f3-top">'
      + '<div id="f3-title" style="font-weight:800;color:#8fd8ff;text-shadow:0 0 8px #0af">🏭 Gem Bot Factory</div>'
      + '<button id="f3-mode" title="Switch between overview and walking" style="pointer-events:auto;border:1px solid #4f86ff;background:rgba(20,50,140,.6);color:#fff;border-radius:10px;padding:8px 12px;font-weight:700">🛰️<span class="f3l"> Overview</span></button>'
      + '<button id="f3-ctl" title="Control system" style="pointer-events:auto;border:1px solid #4f86ff;background:rgba(20,50,140,.6);color:#fff;border-radius:10px;padding:8px 12px;font-weight:700">🖥️<span class="f3l"> Control system</span></button>'
      + '<button id="f3-bug" title="Report a bug (get rewarded if we fix it)" aria-label="Report a bug">🐞</button>'
      + '<button id="f3-x" title="Back to your camp" aria-label="Exit" style="pointer-events:auto;width:40px;height:40px;border-radius:50%;border:0;background:rgba(160,40,55,.9);color:#fff;font-weight:800">✕</button></div>'
      + '<div id="f3-hud" style="position:absolute;left:8px;right:8px;bottom:max(8px,env(safe-area-inset-bottom));background:rgba(6,14,30,.82);border:1px solid rgba(80,160,255,.35);border-radius:12px;padding:8px 10px;font-size:12.5px;pointer-events:none">Loading your factory…</div>'
      + '<div id="f3-joy" style="position:absolute;left:18px;bottom:calc(max(8px,env(safe-area-inset-bottom)) + 96px);width:120px;height:120px;border-radius:50%;background:rgba(80,160,255,.12);border:2px solid rgba(120,190,255,.45);touch-action:none"><div style="position:absolute;left:38px;top:38px;width:44px;height:44px;border-radius:50%;background:rgba(140,200,255,.55)"></div></div>'
      + '<div id="f3-card" style="display:none;position:absolute;top:60px;right:8px;width:min(300px,80vw);background:rgba(6,14,30,.92);border:1px solid rgba(80,160,255,.45);border-radius:12px;padding:10px;font-size:12.5px"></div>';
    d.body.appendChild(el);
    S = { el: el, data: null, printers: [], bots: [], npcs: [], t0: performance.now(), opts: opts || {} };
    el.querySelector('#f3-x').onclick = close;
    el.querySelector('#f3-bug').onclick = function (e) { e.stopPropagation(); if (w.TMBugs) w.TMBugs.open(); };
    el.querySelector('#f3-mode').onclick = function () { if (!S || !S.cam_) return; S.walk = !S.walk; this.innerHTML = S.walk ? '🛰️<span class="f3l"> Overview</span>' : '🚶<span class="f3l"> Walk</span>'; S.el.querySelector('#f3-joy').style.display = S.walk ? 'block' : 'none'; };
    el.querySelector('#f3-ctl').onclick = function () { if (w.TMGemBot) w.TMGemBot.open('factory', { zTop: true }); };
    (w.TMGemBot ? w.TMGemBot.loadThree() : Promise.reject(new Error('Gem Bot module missing'))).then(function (T) { if (S) build(T); }).catch(function (e) { console.error('[factory3d]', e); if (S) S.el.querySelector('#f3-hud').textContent = '3D factory failed to load: ' + (e && e.message || e); });
  }

  function build(T) {
    S.T = T;
    var cv = S.el.querySelector('canvas');
    var mob = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    var R = new T.WebGLRenderer({ canvas: cv, antialias: !mob }); R.setPixelRatio(Math.min(mob ? 1 : 2, w.devicePixelRatio || 1)); S.R = R; (w.__tmSnapHooks = w.__tmSnapHooks || []).f3d = function () { try { if (S && S.R) S.R.render(sc, cam); } catch (_) {} };
    var sc = new T.Scene(); sc.background = new T.Color(0x03060c); sc.fog = new T.Fog(0x03060c, 30, 90); S.sc = sc;
    var cam = new T.PerspectiveCamera(55, 1, 0.1, 200); S.cam = cam;
    sc.add(new T.HemisphereLight(0x8fb8ff, 0x0a0f1a, 0.55));
    var key = new T.DirectionalLight(0xffffff, 0.6); key.position.set(10, 30, 10); sc.add(key);
    // ── hall ──
    var floorTex = (function () { var c = d.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d'); x.fillStyle = '#0b1220'; x.fillRect(0, 0, 256, 256); x.strokeStyle = 'rgba(80,170,255,.35)'; x.lineWidth = 2; x.strokeRect(1, 1, 254, 254); x.strokeStyle = 'rgba(80,170,255,.12)'; x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 256); x.moveTo(0, 128); x.lineTo(256, 128); x.stroke(); var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(30, 20); return t; })();
    var floor = new T.Mesh(new T.PlaneGeometry(64, 44), new T.MeshStandardMaterial({ map: floorTex, metalness: 0.6, roughness: 0.35 })); floor.rotation.x = -Math.PI / 2; sc.add(floor);
    var wallM = new T.MeshStandardMaterial({ color: 0x0d1626, metalness: 0.4, roughness: 0.6 });
    [[0, 6, -22, 64, 12, 0.4], [0, 6, 22, 64, 12, 0.4], [-32, 6, 0, 0.4, 12, 44], [32, 6, 0, 0.4, 12, 44]].forEach(function (q) { var m = new T.Mesh(new T.BoxGeometry(q[3], q[4], q[5]), wallM); m.position.set(q[0], q[1], q[2]); sc.add(m); });
    var strip = new T.MeshBasicMaterial({ color: 0x19c6ff });
    for (var i = -28; i <= 28; i += 8) { var l = new T.Mesh(new T.BoxGeometry(5, 0.08, 0.3), strip); l.position.set(i, 11.5, 0); sc.add(l); var pl = new T.PointLight(0x5ad0ff, 0.5, 22); pl.position.set(i, 10, 0); sc.add(pl); }
    [-21.7, 21.7].forEach(function (z) { var s = new T.Mesh(new T.BoxGeometry(63, 0.15, 0.05), strip); s.position.set(0, 0.6, z); sc.add(s); });
    // signs
    function sign(text, x, z, ry, col) { var c = d.createElement('canvas'); c.width = 512; c.height = 96; var g = c.getContext('2d'); g.fillStyle = 'rgba(5,12,28,.9)'; g.fillRect(0, 0, 512, 96); g.strokeStyle = col; g.lineWidth = 4; g.strokeRect(2, 2, 508, 92); g.fillStyle = col; g.font = 'bold 44px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50); var m = new T.Mesh(new T.PlaneGeometry(8, 1.5), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true })); m.position.set(x, 8, z); m.rotation.y = ry; sc.add(m); }
    sign('3D PRINT FARM', -16, -21.7, 0, '#7cf'); sign('GEM BOT HALL', 16, -21.7, 0, '#9cf'); sign('ASSEMBLY', 0, 21.7, Math.PI, '#ffd86b');
    // ── central control system ──
    var desk = new T.Mesh(new T.CylinderGeometry(3.2, 3.4, 1, 40, 1, true, -Math.PI * 0.75, Math.PI * 1.5), new T.MeshStandardMaterial({ color: 0x14203a, metalness: 0.6, roughness: 0.4, side: T.DoubleSide })); desk.position.set(0, 0.5, 2); sc.add(desk); S.desk = desk;
    var ctlC = d.createElement('canvas'); ctlC.width = 1024; ctlC.height = 512; S.ctlC = ctlC; S.ctlTex = new T.CanvasTexture(ctlC);
    var screen = new T.Mesh(new T.PlaneGeometry(5, 2.5), new T.MeshBasicMaterial({ map: S.ctlTex })); screen.position.set(0, 3, -0.4); sc.add(screen); S.screen = screen;
    var holo = new T.Mesh(new T.TorusGeometry(1, 0.02, 8, 64), new T.MeshBasicMaterial({ color: 0x19c6ff })); holo.position.set(0, 1.6, 2); holo.rotation.x = Math.PI / 2; sc.add(holo); S.holo = holo;
    // assembly bench
    var bench = new T.Mesh(new T.BoxGeometry(6, 0.9, 2), new T.MeshStandardMaterial({ color: 0x2a3446, metalness: 0.5, roughness: 0.5 })); bench.position.set(0, 0.45, 17); sc.add(bench); S.benchG = bench;
    var showcase = w.TMGemBot.buildModel(T, { noLights: true }); showcase.scale.setScalar(2.2); showcase.position.set(0, 0.9, 17); sc.add(showcase); S.showcase = showcase; showcase.visible = false;
    // ── printer + gem bot slots ──
    var frameM = new T.MeshStandardMaterial({ color: 0x1a1d24, metalness: 0.6, roughness: 0.4 }), bedOn = S.bedOn = new T.MeshBasicMaterial({ color: 0x2bd4ff }), bedOff = S.bedOff = new T.MeshStandardMaterial({ color: 0x24303f }), partM = new T.MeshStandardMaterial({ color: 0xff8a2a, roughness: 0.6 }), ghostM = new T.MeshBasicMaterial({ color: 0x2a4a7a, wireframe: true, transparent: true, opacity: 0.22 });
    var rackM = new T.MeshStandardMaterial({ color: 0x313b4c, metalness: 0.7, roughness: 0.4 });
    for (var r = 0; r < 10; r++) {   // 10 racks × (5 printers × 2 shelves)
      var rx = -28 + (r % 5) * 5.5, rz = r < 5 ? 6 : -4;   // first racks nearest the entrance
      [0.9, 2.3].forEach(function (y) { var sh = new T.Mesh(new T.BoxGeometry(5, 0.08, 1.4), rackM); sh.position.set(rx + 1.9, y, rz); sc.add(sh); });
      [0, 3.8].forEach(function (dx) { var up = new T.Mesh(new T.BoxGeometry(0.08, 3.2, 1.4), rackM); up.position.set(rx + dx, 1.6, rz); sc.add(up); });
      for (var k = 0; k < 10; k++) {
        var g = new T.Group(); g.position.set(rx + 0.35 + (k % 5) * 0.78, k < 5 ? 0.94 : 2.34, rz);
        var fr = new T.Mesh(new T.BoxGeometry(0.62, 0.7, 0.62), ghostM); fr.position.y = 0.35; g.add(fr);
        var body = new T.Group(); body.visible = false; g.add(body);
        [[-0.29, -0.29], [0.29, -0.29], [-0.29, 0.29], [0.29, 0.29]].forEach(function (q) { var post = new T.Mesh(new T.BoxGeometry(0.04, 0.7, 0.04), frameM); post.position.set(q[0], 0.35, q[1]); body.add(post); });
        var top = new T.Mesh(new T.BoxGeometry(0.62, 0.04, 0.62), frameM); top.position.y = 0.7; body.add(top);
        var bed = new T.Mesh(new T.BoxGeometry(0.5, 0.02, 0.5), bedOff); bed.position.y = 0.08; body.add(bed);
        var head = new T.Mesh(new T.BoxGeometry(0.1, 0.08, 0.08), new T.MeshStandardMaterial({ color: 0x6af, emissive: 0x1144aa })); head.position.y = 0.4; body.add(head);
        var part = new T.Mesh(new T.BoxGeometry(0.18, 0.15, 0.18), partM); part.position.y = 0.1; part.scale.y = 0.01; body.add(part);
        var lt = new T.Mesh(new T.BoxGeometry(0.1, 0.05, 0.05), new T.MeshBasicMaterial({ color: 0x0a1a3a })); lt.position.set(0.22, 0.75, 0.29); body.add(lt);   // status light
        sc.add(g); S.printers.push({ g: g, body: body, ghost: fr, bed: bed, head: head, part: part, light: lt, idx: r * 10 + k });
      }
    }
    var botTpl = w.TMGemBot.buildLite(T), ledOff = new T.MeshBasicMaterial({ color: 0x0a1a3a });   // photo-accurate Gem Bot Mini, baked to a few draw calls
    for (var b = 0; b < 100; b++) {   // 10 rows × 10 Gem Bot Minis on benches
      var bx = 6 + (b % 10) * 2.4, bz = 14 - Math.floor(b / 10) * 3.4;   // first Gem Bots nearest the entrance
      var gb = new T.Group(); gb.position.set(bx, 0, bz);
      var tbl = new T.Mesh(new T.BoxGeometry(2.0, 0.75, 1.2), rackM); tbl.position.y = 0.375; gb.add(tbl);
      var ghost = new T.Mesh(new T.BoxGeometry(1.3, 1.45, 0.8), ghostM); ghost.position.set(-0.2, 1.48, 0); gb.add(ghost);
      var bot = botTpl.clone(); bot.scale.setScalar(2.2); bot.position.set(-0.25, 0.75, -0.06); bot.visible = false; gb.add(bot); w.TMGemBot.liteParts(bot);
      var led = new T.Mesh(new T.BoxGeometry(0.9, 0.035, 0.03), ledOff.clone()); led.position.set(0, 0.7, 0.61); gb.add(led);   // bench status strip
      sc.add(gb); S.bots.push({ g: gb, bot: bot, ghost: ghost, led: led, i: b });
    }
    // ── the entrance (the tunnel from your camp) with Merlin waiting, and Merlin by the central supercomputer ──
    var door = new T.Group(); door.position.set(-12, 0, 21.6); sc.add(door); S.door = door;
    var archM = new T.MeshBasicMaterial({ color: 0x19c6ff });
    [-1.8, 1.8].forEach(function (x) { var p = new T.Mesh(new T.BoxGeometry(0.3, 4.4, 0.3), archM); p.position.set(x, 2.2, 0); door.add(p); });
    var lintel = new T.Mesh(new T.BoxGeometry(3.9, 0.3, 0.3), archM); lintel.position.y = 4.4; door.add(lintel);
    var fieldM = new T.MeshBasicMaterial({ color: 0x2a7bff, transparent: true, opacity: 0.28, side: T.DoubleSide }), field = new T.Mesh(new T.PlaneGeometry(3.3, 4.2), fieldM); field.position.set(0, 2.1, 0.05); door.add(field); S.doorField = fieldM;
    (function () { var c = d.createElement('canvas'); c.width = 512; c.height = 96; var g2 = c.getContext('2d'); g2.fillStyle = 'rgba(5,12,28,.9)'; g2.fillRect(0, 0, 512, 96); g2.strokeStyle = '#7cf'; g2.lineWidth = 4; g2.strokeRect(2, 2, 508, 92); g2.fillStyle = '#7cf'; g2.font = 'bold 40px system-ui'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('ENTRANCE · TUNNEL TO CAMP', 256, 50);
      var m = new T.Mesh(new T.PlaneGeometry(5, 0.95), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true })); m.position.set(0, 5.2, -0.05); m.rotation.y = Math.PI; door.add(m); })();
    S.merlins = [];
    // one Merlin, at the head of the Gem Bot hall, casting spells on the machines to keep them cutting
    var m1 = buildMerlin(T); m1.position.set(3.6, 0, 11.6); m1.rotation.y = Math.PI / 2; sc.add(m1); S.merlins.push(m1);
    // things you can't walk through (x0, z0, x1, z1)
    var OB = S.obstacles = [[-3.6, -1.6, 3.6, 5.6], [-3.2, 16, 3.2, 18.1]];
    for (var rr = 0; rr < 10; rr++) { var ox = -28 + (rr % 5) * 5.5, oz = rr < 5 ? 6 : -4; OB.push([ox - 0.2, oz - 0.8, ox + 4, oz + 0.8]); }
    for (var bb = 0; bb < 100; bb++) { var qx = 6 + (bb % 10) * 2.4, qz = 14 - Math.floor(bb / 10) * 3.4; OB.push([qx - 1.05, qz - 0.65, qx + 1.05, qz + 0.65]); }
    buildShowroom(T, sc, OB);   // lit pedestals around the walls, the museum cases and the trophy wall
    // ── controls: you walk the floor like in the 3D mine (WASD / arrows or the joystick, drag to look);
    //    🛰️ Overview switches to the orbiting bird's-eye view. Tap a machine, Merlin or the desk to use it. ──
    S.walk = true; S.me = { x: -12, z: 19.4, yaw: 0.45, pitch: -0.08 }; S.keys = {}; S.joy = { x: 0, y: 0 };
    S.cam_ = { yaw: -0.5, pitch: 0.55, dist: 34, tx: 0, tz: 0 };
    var kd = function (e) { if (!S || /INPUT|SELECT|TEXTAREA/.test((d.activeElement || {}).tagName || '')) return; S.keys[e.key.toLowerCase()] = true; if (/^arrow/.test(e.key.toLowerCase())) e.preventDefault(); },
      ku = function (e) { if (S) S.keys[e.key.toLowerCase()] = false; };
    w.addEventListener('keydown', kd); w.addEventListener('keyup', ku); S.unkeys = function () { w.removeEventListener('keydown', kd); w.removeEventListener('keyup', ku); };
    (function () { var jz = S.el.querySelector('#f3-joy'), knob = jz.firstChild, id = null, c0 = null;
      var mv = function (e) { if (e.pointerId !== id) return; var dx = e.clientX - c0.x, dy = e.clientY - c0.y, l = Math.hypot(dx, dy), m = 46; if (l > m) { dx *= m / l; dy *= m / l; } S.joy.x = dx / m; S.joy.y = dy / m; knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; };
      jz.addEventListener('pointerdown', function (e) { e.stopPropagation(); id = e.pointerId; jz.setPointerCapture(id); var r = jz.getBoundingClientRect(); c0 = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; mv(e); });
      jz.addEventListener('pointermove', mv);
      var up = function (e) { if (e.pointerId !== id) return; id = null; S.joy.x = S.joy.y = 0; knob.style.transform = ''; }; jz.addEventListener('pointerup', up); jz.addEventListener('pointercancel', up); })();
    var pts = {}, lastTap = 0;
    cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; });
    cv.addEventListener('pointermove', function (e) { var q = pts[e.pointerId]; if (!q) return; var ids = Object.keys(pts);
      if (ids.length === 2) { var a = pts[ids[0]], b2 = pts[ids[1]], d0 = Math.hypot(a.x - b2.x, a.y - b2.y); q.x = e.clientX; q.y = e.clientY; var d1 = Math.hypot(pts[ids[0]].x - pts[ids[1]].x, pts[ids[0]].y - pts[ids[1]].y); S.cam_.dist = Math.max(6, Math.min(60, S.cam_.dist * d0 / Math.max(1, d1))); return; }
      if (S.walk) { S.me.yaw += (e.clientX - q.x) * 0.005; S.me.pitch = Math.max(-0.9, Math.min(0.7, S.me.pitch - (e.clientY - q.y) * 0.004)); q.x = e.clientX; q.y = e.clientY; return; }
      S.cam_.yaw -= (e.clientX - q.x) * 0.006; S.cam_.pitch = Math.max(0.15, Math.min(1.35, S.cam_.pitch + (e.clientY - q.y) * 0.004)); q.x = e.clientX; q.y = e.clientY; });
    cv.addEventListener('pointerup', function (e) { var q = pts[e.pointerId]; delete pts[e.pointerId]; if (q && Math.hypot(e.clientX - q.x0, e.clientY - q.y0) < 8) pick(e); });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); if (S.walk) { S.me.pitch = Math.max(-0.9, Math.min(0.7, S.me.pitch - e.deltaY * 0.001)); return; } S.cam_.dist = Math.max(6, Math.min(60, S.cam_.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
    var ray = new T.Raycaster();
    function pick(e) {
      var r = cv.getBoundingClientRect(), v = new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(v, cam);
      var objs = [];
      S.printers.forEach(function (m) { objs.push({ o: m.g, m: m, k: m.body.visible ? 'printer' : 'printerSlot' }); });
      S.bots.forEach(function (m) { objs.push({ o: m.g, m: m, k: m.bot.visible ? 'bot' : 'botSlot' }); });
      objs.push({ o: S.desk, m: { g: S.desk }, k: 'desk' }); if (S.screen) objs.push({ o: S.screen, m: { g: S.desk }, k: 'desk' });
      if (S.benchG) objs.push({ o: S.benchG, m: { g: S.benchG }, k: 'bench' });
      (S.merlins || []).forEach(function (m) { objs.push({ o: m, m: { g: m }, k: 'merlin' }); }); if (S.door) objs.push({ o: S.door, m: { g: S.door }, k: 'door' });
      (S.peds || []).forEach(function (q) { if (q.piece) objs.push({ o: q.g, m: q, k: 'jewel' }); });
      (S.mus || []).forEach(function (q) { if (q.piece) objs.push({ o: q.g, m: q, k: 'specimen' }); });
      if (S.trophyWall) objs.push({ o: S.trophyWall, m: { g: S.trophyWall }, k: 'trophies' });
      var hits = ray.intersectObjects(objs.map(function (x) { return x.o; }), true); if (!hits.length) { card(null); return; }
      var hit = hits[0].object; var found = objs.find(function (x) { var o = hit; while (o) { if (o === x.o) return true; o = o.parent; } return false; });
      if (found && found.k === 'merlin') { card(null); merlinTalk('factory'); return; }
      if (found && found.k === 'door') { card(null); if (confirm('Go back through the tunnel to your camp?')) close(); return; }
      if (found && (found.k === 'jewel' || found.k === 'specimen' || found.k === 'trophies')) { S.sel = found; card(found); return; }
      if (found) { S.sel = found; card(found); if (found.k !== 'desk' && !S.walk) { S.cam_.tx = found.m.g.position.x; S.cam_.tz = found.m.g.position.z; S.cam_.dist = 9; } }
    }
    function act(a, body, okMsg) {
      var p = me(); return api().post('/factory/' + a, Object.assign({ userId: p.userId }, body || {})).then(function (r) { if (okMsg) toast(okMsg, 'success'); apply(r); if (S.sel) card(S.sel); return r; }).catch(function (e) { toast(e.message || 'Failed', 'error'); });
    }
    S.act = act; S.card = function (f) { card(f); };
    function card(f) {
      var c = S.el.querySelector('#f3-card'); if (!f || !S.data) { c.style.display = 'none'; S.sel = null; return; }
      var now = Date.now(), html = '', btns = [], D = S.data;
      var stTxt = function (j) { return j.state === 'waiting' ? '<span style="color:#ffb020">⏳ Needs a person</span>' : j.state === 'tech' ? '<span style="color:#30ff70">👷 Someone is on it</span>' : '<span style="color:#2bd4ff">⚙️ Running on its own</span>'; };
      var B = function (label, fn) { btns.push([label, fn]); };
      if (f.k === 'printerSlot') { var pc = D.rules.printer; html = '<b>🖨️ Empty printer bay</b><br>Build a 3D printer here: ' + pc.copper + ' copper bars + ' + pc.aluminum + ' aluminum bars + ' + Number(pc.gold).toLocaleString() + ' gold · ' + Math.round(pc.buildMinutes / 60) + ' h.<br>You have ' + D.mats.copper + ' Cu · ' + D.mats.aluminum + ' Al.' + (D.building ? '<br>🔩 A printer is already being built — ' + dur(D.building.end - now) : '');
        if (!D.building) B('🔩 Build a printer', function () { act('build-printer', {}, '🔩 Building a printer (2 h)'); });
        B('🟠 Buy 6 copper bars', function () { act('buy-bars', { kind: 'copper', qty: 6 }); }); B('⚪ Buy 10 aluminum bars', function () { act('buy-bars', { kind: 'aluminum', qty: 10 }); }); }
      else if (f.k === 'printer') { var pr = D.printers[f.m.idx]; html = '<b>🖨️ ' + esc(pr.id) + '</b><br>';
        if (!pr.job) { html += 'Idle.'; var need = D.bom.filter(function (b) { return (D.parts[b.id] || 0) < b.qty; });
          html += '<br><select id="f3-part" style="width:100%;margin-top:4px;background:#0b1426;color:#e6ecff;border:1px solid #4f86ff;border-radius:6px;padding:4px">' + (need.length ? need : D.bom).map(function (b) { return '<option value="' + b.id + '">' + esc(b.name) + ' · ' + Math.round(b.minutes / 60 * 10) / 10 + ' h · ' + b.grams + ' g</option>'; }).join('') + '</select>';
          B('▶️ Start this print (you load it)', function () { var sel = S.el.querySelector('#f3-part'); act('print', { printerId: pr.id, part: sel && sel.value }, '🖨️ Print started'); }); }
        else { html += stTxt(pr.job) + '<br>' + esc(pr.job.label) + (pr.job.state === 'running' ? '<br>' + Math.round(pr.job.pct * 100) + '% · done in ' + dur(pr.job.stepEnd - now) : pr.job.state === 'tech' && pr.job.stepEnd ? '<br>done in ' + dur(pr.job.stepEnd - now) : '');
          if (pr.job.state === 'waiting') B(/off the build plate/.test(pr.job.label) ? '📦 Collect the part (you)' : /Failed|Clogged/.test(pr.job.label) ? '🧹 Clear it & restart (you)' : '▶️ Start it (you)', function () { act('tend', { machineId: pr.id }, '🧑‍🔧 On it'); }); } }
      else if (f.k === 'jewel' || f.k === 'specimen') { html = showcaseCard(f.k, f.m.piece);
        if (f.k === 'jewel') { var pid0 = f.m.piece.id; B('🗄️ Take it off display (storage)', function () { act('showroom-store', { pieceId: pid0 }, '🗄️ Moved to storage'); card(null); });
          if (f.m.piece.toVault) B(f.m.piece.by === 'you' ? '📦 Back to my jewelry box' : '📦 To my Market Vault', function () { act('showroom-remove', { pieceId: pid0 }, '📦 Moved'); card(null); }); }
        else { var cid0 = f.m.piece.id; B('↩️ Back to my collection', function () { act('museum-remove', { caseId: cid0 }, '↩️ Back in your collection'); card(null); }); }
        B('📋 Showroom & museum controls', function () { if (w.TMGemBot) w.TMGemBot.open('factory', { zTop: true }); }); }
      else if (f.k === 'trophies') { var PR = D.prestige || { trophies: [] }; html = '<b style="color:#ffd86b">👑 Prestige ' + (PR.level || 0) + '</b> · ' + Number(PR.points || 0).toLocaleString() + ' points<br>Your share of the daily Energy rewards: <b style="color:#7cff9b">×' + (PR.mult || 1).toFixed(2) + '</b><br>' + (PR.trophies.length ? PR.trophies.map(function (x) { return x.icon + ' <b>' + esc(x.name) + '</b> <span style="color:#8a9bc4">' + esc(x.desc) + '</span>'; }).join('<br>') : 'No trophies yet.'); }
      else if (f.k === 'bot') { var bt = D.bots[f.m.i]; html = '<b>🤖 ' + esc(bt.id) + '</b> Gem Bot Mini<br>';
        if (bt.job) { var J = bt.job, tot = Math.max(1, J.end - (J.startedAt || J.end)), pc0 = Math.max(0, Math.min(1, 1 - (J.end - now) / tot));
          html += (J.stoneIcon || '💎') + ' <b>' + esc(J.stone) + '</b> (' + (J.carats || '?') + ' ct rough)<br>📐 <b>' + esc(J.pattern || J.designName || J.design) + '</b> · ' + (J.facets || '?') + ' facets · design level ' + (J.designLevel || 1) + '<br>✨ Magic ' + (J.magic || 0) + ' · value ×' + (J.complexity || 1) + ' for the cut<br>'
            + '⏱ <b style="color:#ffd86b">' + dur(J.end - now) + '</b> left<div style="height:6px;border-radius:3px;background:rgba(255,255,255,.1);margin:3px 0"><span style="display:block;height:100%;width:' + (pc0 * 100).toFixed(0) + '%;background:#19c6ff;border-radius:3px"></span></div>';
          html += stTxt(bt.job) + '<br>Step ' + (bt.job.step + 1) + ' of ' + bt.job.steps + ': ' + esc(bt.job.stageLabel) + (bt.job.state !== 'waiting' && bt.job.stageEnd ? '<br>This step done in ' + dur(bt.job.stageEnd - now) : '') + '<br>Stone done in about ' + dur(bt.job.end - now);
          if (bt.job.state === 'waiting') B('🧑‍🔧 Do it yourself: ' + bt.job.stageLabel.replace(/ — .*/, ''), function () { act('tend', { machineId: bt.id }, '🧑‍🔧 On it'); }); }
        // (the card refreshes every second while open — see tickShowroom)
        else { html += 'Idle · ' + (D.roughWaiting || 0) + ' rough stones waiting.'; B('💎 Mount a rough stone & start', function () { act('cut', { botId: bt.id }, '💎 Stone mounted'); }); }
        B('🔍 Open this machine', function () { if (w.TMGemBot) w.TMGemBot.open('machine', { bot: bt.id, zTop: true }); }); }
      else if (f.k === 'botSlot') { var ready = D.partsReady; html = '<b>🤖 Empty Gem Bot bench</b><br>A Gem Bot is assembled from a full set of printed parts (' + D.bomTotal.pieces + ' pieces) + an electronics kit (' + D.rules.botKit.copper + ' Cu, ' + D.rules.botKit.aluminum + ' Al, ' + Number(D.rules.botKit.gold).toLocaleString() + ' gold) — 6 h on the bench.<br>Parts: ' + (ready ? '✅ ready' : 'still printing') + (D.assembly ? '<br>🔧 Assembly under way — ' + dur(D.assembly.end - now) : '');
        if (ready && !D.assembly) B('🔧 Assemble a Gem Bot (you)', function () { act('assemble', {}, '🔧 Assembly started'); }); }
      else if (f.k === 'bench') { html = '<b>🔧 Assembly bench</b><br>' + (D.assembly ? 'A Gem Bot is being assembled — ' + dur(D.assembly.end - now) : 'Empty. ' + (D.partsReady ? 'All parts are ready.' : 'Waiting for printed parts.'));
        if (D.partsReady && !D.assembly) B('🔧 Assemble a Gem Bot (you)', function () { act('assemble', {}, '🔧 Assembly started'); }); }
      else if (f.k === 'desk') { var printing = D.printers.filter(function (x) { return x.job && x.job.state === 'running'; }).length, cutting = D.bots.filter(function (x) { return x.job && x.job.state === 'running'; }).length;
        html = '<b>🖥️ Central command</b><br>👷 Technicians: <b>' + D.npcs + '</b>' + (D.owner ? ' (+1 owner bonus)' : '') + ' · busy ' + (D.techniciansBusy || 0) + ' · ⏳ ' + (D.waitingForTech || 0) + ' machines need a person<br>🖨️ ' + D.printers.length + ' printers (' + printing + ' printing) · 🤖 ' + D.bots.length + ' Gem Bots (' + cutting + ' cutting)<br>🧵 ' + (D.filamentG / 1000).toFixed(1) + ' kg filament · 🟠 ' + D.mats.copper + ' Cu · ⚪ ' + D.mats.aluminum + ' Al · 🪨 ' + D.roughWaiting + ' rough<br>Made: ' + D.made.parts + ' parts · ' + D.made.bots + ' bots · ' + D.made.gems + ' gems'
          + '<br><label style="font-size:11px"><input type="checkbox" id="f3-ap"' + (D.auto.print ? ' checked' : '') + '> technicians start prints</label> <label style="font-size:11px"><input type="checkbox" id="f3-ac"' + (D.auto.cut ? ' checked' : '') + '> technicians start cuts</label> <label style="font-size:11px"><input type="checkbox" id="f3-aa"' + (D.auto.assemble ? ' checked' : '') + '> technicians assemble</label>';
        B('👷 Hire a technician (' + Number(D.rules.npcHire).toLocaleString() + ' gold)', function () { act('hire', {}, '👷 Technician hired'); });
        B('🧵 Buy 10 kg filament', function () { act('buy-filament', { kg: 10 }, '🧵 +10 kg filament'); });
        B('📐 Choose the design to cut', function () { if (w.TMGemBot) w.TMGemBot.open('designs', { zTop: true }); });
        B('📋 Full control system', function () { if (w.TMGemBot) w.TMGemBot.open('factory', { zTop: true }); });
        B('💎 Buy a Gem Bot for your own runs (4,200 gold) & cut rough', function () { if (w.TMGemBot) w.TMGemBot.open('machine', { prod: true, zTop: true }); }); }
      c.innerHTML = html + '<div style="display:flex;flex-direction:column;gap:5px;margin-top:8px">' + btns.map(function (x, i) { return '<button data-b="' + i + '" style="border:1px solid #4f86ff;background:rgba(40,90,220,.3);color:#fff;border-radius:8px;padding:7px 8px;font-weight:700;font-size:12px;text-align:left;cursor:pointer">' + esc(x[0]) + '</button>'; }).join('') + '</div><div style="margin-top:6px;color:#8a9bc4;font-size:11px">Tap empty floor to close.</div>';
      c.style.display = 'block'; c.style.pointerEvents = 'auto';
      c.querySelectorAll('[data-b]').forEach(function (x) { x.onclick = function () { btns[+x.getAttribute('data-b')][1](); }; });
      ['ap:print', 'ac:cut', 'aa:assemble'].forEach(function (q) { var k = q.split(':'), el = c.querySelector('#f3-' + k[0]); if (el) el.onchange = function () { var o = {}; o[k[1]] = el.checked; act('auto', o); }; });
    }
    // ── robot technicians ──
    S.mkNpc = function () { var g = new T.Group(); var body = new T.Mesh(new T.CylinderGeometry(0.22, 0.28, 1.0, 12), new T.MeshStandardMaterial({ color: 0xdfe6f0, metalness: 0.5, roughness: 0.3 })); body.position.y = 0.75; g.add(body);
      var head = new T.Mesh(new T.SphereGeometry(0.22, 16, 12), new T.MeshStandardMaterial({ color: 0xdfe6f0, metalness: 0.5, roughness: 0.3 })); head.position.y = 1.45; g.add(head);
      var visor = new T.Mesh(new T.BoxGeometry(0.3, 0.08, 0.05), new T.MeshBasicMaterial({ color: 0x19c6ff })); visor.position.set(0, 1.47, 0.2); g.add(visor);
      var wheel = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.12, 16), new T.MeshStandardMaterial({ color: 0x222 })); wheel.position.y = 0.12; g.add(wheel);
      sc.add(g); return { g: g, target: null, wait: 0 }; };
    resize(); w.addEventListener('resize', resize);
    refresh(); S.poll = setInterval(refresh, 20000);
    var last = performance.now();
    (function loop(t) { if (!S) return; S.raf = requestAnimationFrame(loop); var dt = Math.min(0.05, (t - last) / 1000); last = t; tick(t, dt); R.render(sc, cam); })(last);
  }
  /* ── Showroom & museum: lit pedestals around the walls with floating, turning jewelry; museum cases;
        the trophy wall; "+Energy" floaters as the displays earn; Gem Bot screens with their cut timers ── */
  var GEM_COL = [[/ruby|rhodonite|red/i, 0xe0115f], [/sapphire|yogo|blue|benitoite|kyanite/i, 0x2a5bff], [/emerald|green|peridot|jade|malachite/i, 0x12c463], [/amethyst|purple|fluorite/i, 0x9b4dff], [/topaz|citrine|orange|sunstone|amber/i, 0xffa22e],
    [/diamond|quartz|crystal|moissanite|zircon/i, 0xf2fbff], [/garnet|almandine|pyrope/i, 0x9b111e], [/tourmaline|rubellite|pink|morganite|kunzite/i, 0xff5fa2], [/alexandrite/i, 0x7a3fa0], [/opal|moonstone/i, 0xcfeeff], [/aquamarine|turquoise|larimar/i, 0x5fd8e8], [/agate|jasper/i, 0xc08850]];
  var METAL_COL = { gold: 0xffcf4a, 'white gold': 0xe9edf2, platinum: 0xdfe6ee, silver: 0xc9ced6 };
  var TIER_COL = { common: 0xc9c9c9, uncommon: 0x7cff9b, rare: 0x5ab0ff, epic: 0xc77dff, legendary: 0xffb627 };
  function gemColor(name) { for (var i = 0; i < GEM_COL.length; i++) if (GEM_COL[i][0].test(name || '')) return GEM_COL[i][1]; return 0x8ce8ff; }
  function pedestalSpots() {
    var L = [], z, x;
    for (x = -28; x <= -16; x += 2.4) L.push([x, 20.85, Math.PI]);                       // south wall (by the entrance), left of the door
    for (x = -7.6; x <= 28.5; x += 2.4) L.push([x, 20.85, Math.PI]);                     // south wall, right of the door
    for (z = 18; z >= -18; z -= 2.4) L.push([-30.85, z, Math.PI / 2]);                    // west wall
    for (z = 18; z >= -18; z -= 2.4) L.push([30.85, z, -Math.PI / 2]);                    // east wall
    for (x = -27.6; x <= 27.7; x += 2.4) L.push([x, -20.85, 0]);                          // north wall
    return L;
  }
  function buildShowroom(T, sc, OB) {
    S.peds = []; S.mus = []; S.floaters = [];
    var baseM = new T.MeshStandardMaterial({ color: 0x1a2232, metalness: 0.7, roughness: 0.35 }), capM = new T.MeshStandardMaterial({ color: 0x0e1420, metalness: 0.8, roughness: 0.2 });
    pedestalSpots().slice(0, 72).forEach(function (sp, i) {
      var g = new T.Group(); g.position.set(sp[0], 0, sp[1]); g.rotation.y = sp[2]; sc.add(g);
      var col = new T.Mesh(new T.CylinderGeometry(0.32, 0.4, 1.05, 16), baseM); col.position.y = 0.525; g.add(col);
      var cap = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.06, 20), capM); cap.position.y = 1.08; g.add(cap);
      var ring = new T.Mesh(new T.TorusGeometry(0.4, 0.025, 6, 28), new T.MeshBasicMaterial({ color: 0x223044 })); ring.rotation.x = Math.PI / 2; ring.position.y = 1.1; g.add(ring);
      var beam = new T.Mesh(new T.CylinderGeometry(0.28, 0.4, 1.6, 16, 1, true), new T.MeshBasicMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); beam.position.y = 1.9; g.add(beam);
      var glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T), color: 0x6fd0ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); glow.position.y = 1.65; glow.scale.set(1.1, 1.1, 1); g.add(glow);
      var holder = new T.Group(); holder.position.y = 1.65; g.add(holder);
      S.peds.push({ g: g, ring: ring, beam: beam, glow: glow, holder: holder, piece: null, key: '', ph: i * 0.7, next: 0 });
      OB.push([sp[0] - 0.45, sp[1] - 0.45, sp[0] + 0.45, sp[1] + 0.45]);
    });
    // museum: three rows of glass cases inside the entrance (left of the door)
    var glassM = new T.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.16, metalness: 0.1, roughness: 0.05, depthWrite: false }), plinthM = new T.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.7 });
    for (var r = 0; r < 3; r++) for (var c = 0; c < 10; c++) {
      var mx = -28 + c * 1.4, mz = 11.2 + r * 2.2, g2 = new T.Group(); g2.position.set(mx, 0, mz); sc.add(g2);
      var pl = new T.Mesh(new T.BoxGeometry(1, 0.9, 1), plinthM); pl.position.y = 0.45; g2.add(pl);
      var gl = new T.Mesh(new T.BoxGeometry(0.9, 0.8, 0.9), glassM); gl.position.y = 1.31; g2.add(gl);
      var lbl = new T.Mesh(new T.PlaneGeometry(0.8, 0.2), new T.MeshBasicMaterial({ color: 0x111111 })); lbl.position.set(0, 0.6, 0.505); g2.add(lbl);
      var hold = new T.Group(); hold.position.y = 0.95; g2.add(hold);
      S.mus.push({ g: g2, holder: hold, label: lbl, piece: null, key: '', ph: (r * 10 + c) * 0.9, next: 0, glass: gl });
      OB.push([mx - 0.55, mz - 0.55, mx + 0.55, mz + 0.55]);
    }
    // museum sign
    (function () { var cc = d.createElement('canvas'); cc.width = 512; cc.height = 96; var g3 = cc.getContext('2d'); g3.fillStyle = 'rgba(28,18,8,.92)'; g3.fillRect(0, 0, 512, 96); g3.strokeStyle = '#ffd86b'; g3.lineWidth = 4; g3.strokeRect(2, 2, 508, 92); g3.fillStyle = '#ffd86b'; g3.font = 'bold 44px Georgia,serif'; g3.textAlign = 'center'; g3.fillText('THE MUSEUM', 256, 62);
      var m = new T.Mesh(new T.PlaneGeometry(4, 0.75), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cc), transparent: true })); m.position.set(-21.7, 3.6, 10.2); sc.add(m); })();
    // trophy wall (west wall, above the pedestals)
    var tc = d.createElement('canvas'); tc.width = 1024; tc.height = 512; S.trophyC = tc; S.trophyTex = new T.CanvasTexture(tc);
    var tw = new T.Mesh(new T.PlaneGeometry(10, 5), new T.MeshBasicMaterial({ map: S.trophyTex })); tw.position.set(-31.7, 6.4, 0); tw.rotation.y = Math.PI / 2; sc.add(tw); S.trophyWall = tw;
    // Gem Bot screens: a little timer screen floats over each working Gem Bot
    S.botScreens = [];
  }
  function jewelMesh(T, pc) {
    var g = new T.Group(), metal = new T.MeshStandardMaterial({ color: METAL_COL[pc.metal] || 0xffcf4a, metalness: 1, roughness: 0.22, emissive: METAL_COL[pc.metal] || 0xffcf4a, emissiveIntensity: 0.12 });
    var gc = gemColor((pc.stone || '') + ' ' + (pc.name || '')), gemM = new T.MeshStandardMaterial({ color: gc, emissive: gc, emissiveIntensity: 0.45, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.92 });
    var tier = pc.tier || 'common', sz = { common: 0.8, uncommon: 0.9, rare: 1, epic: 1.12, legendary: 1.25 }[tier] || 1, kind = pc.kind || 'pendant';
    var gem = function (r, x, y, z) { var m = new T.Mesh(new T.OctahedronGeometry(r, 0), gemM); m.position.set(x, y, z); m.scale.set(1, 1.25, 1); g.add(m); return m; };
    if (kind === 'ring' || kind === 'charm') { var band = new T.Mesh(new T.TorusGeometry(0.16, 0.035, 10, 32), metal); g.add(band); var mount = new T.Mesh(new T.CylinderGeometry(0.05, 0.035, 0.07, 8), metal); mount.position.y = 0.19; g.add(mount); gem(kind === 'ring' ? 0.075 : 0.06, 0, 0.27, 0); }
    else if (kind === 'necklace') { var ch = new T.Mesh(new T.TorusGeometry(0.3, 0.012, 6, 40, Math.PI), metal); ch.rotation.z = Math.PI; g.add(ch); for (var k = 1; k < 8; k++) { var a = Math.PI + k / 8 * Math.PI; gem(0.035, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0); } gem(0.1, 0, -0.42, 0); }
    else if (kind === 'tiara') { var arc = new T.Mesh(new T.TorusGeometry(0.3, 0.025, 8, 40, Math.PI), metal); g.add(arc); for (var q = 0; q < 5; q++) { var aa = (q + 0.5) / 5 * Math.PI, hgt = q === 2 ? 0.26 : 0.16; var sp2 = new T.Mesh(new T.ConeGeometry(0.03, hgt, 6), metal); sp2.position.set(Math.cos(aa) * 0.3, Math.sin(aa) * 0.3 + hgt / 2, 0); g.add(sp2); gem(q === 2 ? 0.07 : 0.04, Math.cos(aa) * 0.3, Math.sin(aa) * 0.3 + hgt + 0.03, 0); } g.position.y = -0.15; }
    else { var loop = new T.Mesh(new T.TorusGeometry(0.22, 0.01, 6, 40), metal); loop.position.y = 0.2; g.add(loop); var bail = new T.Mesh(new T.TorusGeometry(0.03, 0.012, 6, 14), metal); bail.position.y = -0.03; g.add(bail); var frame = new T.Mesh(new T.TorusGeometry(0.1, 0.018, 8, 24), metal); frame.position.y = -0.17; g.add(frame); gem(0.09, 0, -0.17, 0); }
    var sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T), color: gc, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false })); sp.scale.set(0.6, 0.6, 1); g.add(sp);
    g.scale.setScalar(sz * 1.4); return g;
  }
  function specimenMesh(T, sp) {
    var g = new T.Group(), gc = gemColor(sp.name), rock = new T.Mesh(new T.DodecahedronGeometry(0.2, 0), new T.MeshStandardMaterial({ color: 0x5a4a3c, roughness: 1, flatShading: true })); rock.scale.set(1.3, 0.55, 1); g.add(rock);
    var cm = new T.MeshStandardMaterial({ color: gc, emissive: gc, emissiveIntensity: 0.3, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.88, flatShading: true });
    var n = { common: 3, uncommon: 4, rare: 5, epic: 6, legendary: 7 }[sp.rarity] || 4;
    for (var i = 0; i < n; i++) { var hgt = 0.16 + ((i * 37) % 10) / 40, r = 0.035 + ((i * 13) % 5) / 200; var c = new T.Mesh(new T.CylinderGeometry(r, r, hgt, 6), cm); var tip = new T.Mesh(new T.ConeGeometry(r, r * 2.2, 6), cm); tip.position.y = hgt / 2 + r * 1.1; c.add(tip);
      var a = i / n * Math.PI * 2; c.position.set(Math.cos(a) * 0.08, 0.06 + hgt / 2, Math.sin(a) * 0.08); c.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45); g.add(c); }
    return g;
  }
  function syncShowroom(s) {
    var T = S.T; if (!T || !S.peds) return;
    var pieces = (s.showroom && s.showroom.pieces) || [], specs = (s.museum && s.museum.pieces) || [], cases = (s.showroom && s.showroom.cases) || 0;
    S.peds.forEach(function (q, i) {
      var pc = pieces[i] || null, key = pc ? pc.id + '|' + pc.tier : (i < cases ? 'empty' : 'off');
      q.piece = pc; if (q.key === key) return; q.key = key;
      while (q.holder.children.length) q.holder.remove(q.holder.children[0]);
      var col = pc ? (TIER_COL[pc.tier] || 0x6fd0ff) : 0x223044;
      q.ring.material.color.setHex(i < cases ? (pc ? col : 0x3a6a9a) : 0x1a2230);
      q.beam.material.color.setHex(col); q.beam.material.opacity = pc ? 0.1 : 0; q.glow.material.color.setHex(col); q.glow.material.opacity = pc ? 0.45 : 0;
      q.g.visible = i < Math.max(cases, pieces.length) || i < 8;
      if (pc) q.holder.add(jewelMesh(T, pc));
    });
    S.mus.forEach(function (q, i) {
      var sp = specs[i] || null, key = sp ? sp.id : 'empty'; q.piece = sp; if (q.key === key) return; q.key = key;
      while (q.holder.children.length) q.holder.remove(q.holder.children[0]);
      q.g.visible = i < ((s.museum && s.museum.cases) || 0) || !!sp;
      if (sp) { q.holder.add(specimenMesh(T, sp)); q.label.material.color.setHex(TIER_COL[{ common: 'common', uncommon: 'uncommon', rare: 'rare', epic: 'epic', legendary: 'legendary' }[sp.rarity] || 'common'] || 0xc9c9c9); }
      else q.label.material.color.setHex(0x111111);
    });
    drawTrophies(s);
  }
  function drawTrophies(s) {
    var c = S.trophyC; if (!c) return; var g = c.getContext('2d'), PR = s.prestige || { trophies: [] };
    var gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#2a1c08'); gr.addColorStop(1, '#120c04'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    g.strokeStyle = '#ffd86b'; g.lineWidth = 10; g.strokeRect(5, 5, 1014, 502); g.lineWidth = 2; g.strokeRect(18, 18, 988, 476);
    g.fillStyle = '#ffd86b'; g.font = 'bold 54px Georgia,serif'; g.textAlign = 'center'; g.fillText('👑 HALL OF PRESTIGE — LEVEL ' + (PR.level || 0), 512, 80);
    g.font = '28px Georgia,serif'; g.fillStyle = '#f6e6c0'; g.fillText(Number(PR.points || 0).toLocaleString() + ' prestige points · reward share ×' + (PR.mult || 1).toFixed(2), 512, 124);
    g.textAlign = 'left'; g.font = '30px system-ui';
    (PR.trophies || []).slice(0, 16).forEach(function (t, i) { var col = i % 2, row = Math.floor(i / 2); g.fillStyle = '#ffe9a8'; g.fillText(t.icon + ' ' + t.name, 60 + col * 480, 178 + row * 40); });
    if (!(PR.trophies || []).length) { g.textAlign = 'center'; g.fillStyle = '#b8a888'; g.fillText('Your trophies will hang here.', 512, 280); }
    S.trophyTex.needsUpdate = true;
  }
  function floaterTex(text) { var c = d.createElement('canvas'); c.width = 256; c.height = 64; var g = c.getContext('2d'); g.font = 'bold 40px system-ui'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,30,10,.85)'; g.strokeText(text, 128, 46); g.fillStyle = '#5dff8a'; g.fillText(text, 128, 46); return new S.T.CanvasTexture(c); }
  function spawnFloater(pos, amount) {
    var T = S.T; if (!T || S.floaters.length > 40) return;
    var txt = '+' + (amount >= 1 ? amount.toFixed(2) : amount.toFixed(amount >= 0.01 ? 3 : 4)) + ' Energy';
    var sp = new T.Sprite(new T.SpriteMaterial({ map: floaterTex(txt), transparent: true, depthTest: false })); sp.scale.set(1.3, 0.33, 1); sp.position.copy(pos); S.sc.add(sp);
    S.floaters.push({ sp: sp, t0: performance.now(), y0: pos.y });
  }
  var _wp = null;
  function tickShowroom(t, dt) {
    var T = S.T; if (!T || !S.peds) return; _wp = _wp || new T.Vector3();
    S.peds.forEach(function (q) { if (!q.piece) return; var h = q.holder.children[0]; if (h) { h.rotation.y += dt * 0.8; h.position.y = Math.sin(t / 700 + q.ph) * 0.06; }
      q.glow.material.opacity = 0.35 + 0.15 * Math.sin(t / 500 + q.ph);
      if (t > q.next) { if (q.next) { q.g.getWorldPosition(_wp); _wp.y += 2.35; spawnFloater(_wp, (q.piece.tmPerDay || 0) * 15 / 86400); } q.next = t + 15000 + (q.ph * 997 % 4000); } });
    S.mus.forEach(function (q) { if (!q.piece) return; var h = q.holder.children[0]; if (h) h.rotation.y += dt * 0.4;
      if (t > q.next) { if (q.next) { q.g.getWorldPosition(_wp); _wp.y += 2.0; spawnFloater(_wp, (q.piece.tmPerDay || 0) * 20 / 86400); } q.next = t + 20000 + (q.ph * 769 % 5000); } });
    for (var i = S.floaters.length - 1; i >= 0; i--) { var f = S.floaters[i], u = (performance.now() - f.t0) / 2400; if (u >= 1) { S.sc.remove(f.sp); f.sp.material.map.dispose(); f.sp.material.dispose(); S.floaters.splice(i, 1); continue; } f.sp.position.y = f.y0 + u * 1.1; f.sp.material.opacity = u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25; }
    // Gem Bot timer screens (refreshed a few at a time)
    if (S.data && S.bots) {
      var D = S.data, now = Date.now();
      if (!S._scrAt || t - S._scrAt > 250) { S._scrAt = t; var n = 0;
        for (var k = 0; k < S.bots.length && n < 8; k++) { var idx = (S._scrI = ((S._scrI || 0) + 1) % S.bots.length), m = S.bots[idx], bt = D.bots[idx];
          if (!bt || !bt.job) { if (m.scr) m.scr.visible = false; continue; }
          if (!m.scr) { var c = d.createElement('canvas'); c.width = 256; c.height = 96; m.scrC = c; m.scrT = new T.CanvasTexture(c); m.scr = new T.Sprite(new T.SpriteMaterial({ map: m.scrT, transparent: true })); m.scr.scale.set(1.5, 0.56, 1); m.scr.position.set(-0.2, 2.55, 0); m.g.add(m.scr); }
          m.scr.visible = true; var g = m.scrC.getContext('2d'), J = bt.job, col = J.state === 'waiting' ? '#ffb020' : J.state === 'tech' ? '#30ff70' : '#2bd4ff';
          g.clearRect(0, 0, 256, 96); g.fillStyle = 'rgba(4,12,26,.88)'; g.fillRect(0, 0, 256, 96); g.strokeStyle = col; g.lineWidth = 4; g.strokeRect(2, 2, 252, 92);
          g.fillStyle = '#fff'; g.font = 'bold 30px system-ui'; g.textAlign = 'center'; g.fillText('⏱ ' + dur(J.end - now), 128, 38);
          g.font = '19px system-ui'; g.fillStyle = col; g.fillText(((J.stone || '') + ' · ' + (J.facets || '') + 'f').slice(0, 26), 128, 64);
          var tot = Math.max(1, J.end - (J.startedAt || J.end)), pc = Math.max(0, Math.min(1, 1 - (J.end - now) / tot)); g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(18, 74, 220, 10); g.fillStyle = col; g.fillRect(18, 74, 220 * pc, 10);
          m.scrT.needsUpdate = true; n++; }
      }
      if (!S._prAt || t - S._prAt > 500) { S._prAt = t;   // ⏱ timers above printers
        S.printers.forEach(function (m, i) { var pr = D.printers[i], J = pr && pr.job;
          if (!J) { if (m.scr) m.scr.visible = false; return; }
          if (!m.scr) { var c = d.createElement('canvas'); c.width = 256; c.height = 72; m.scrC = c; m.scrT = new T.CanvasTexture(c); m.scr = new T.Sprite(new T.SpriteMaterial({ map: m.scrT, transparent: true, depthTest: false })); m.scr.scale.set(1.1, 0.31, 1); m.scr.position.set(0, 2.2, 0); m.g.add(m.scr); }
          m.scr.visible = true; var g = m.scrC.getContext('2d'), col = J.failed ? '#ff3030' : J.state === 'waiting' ? '#ffb020' : J.state === 'tech' ? '#30ff70' : '#2bd4ff', end = J.stepEnd || J.end;
          g.clearRect(0, 0, 256, 72); g.fillStyle = 'rgba(4,12,26,.88)'; g.fillRect(0, 0, 256, 72); g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(2, 2, 252, 68);
          g.fillStyle = '#fff'; g.font = 'bold 24px system-ui'; g.textAlign = 'center'; g.fillText(J.state === 'waiting' ? '⏳ needs a technician' : '⏱ ' + dur((end || now) - now), 128, 30);
          g.font = '16px system-ui'; g.fillStyle = col; g.fillText(String(J.name || J.label || '').slice(0, 28), 128, 50);
          var pc = Math.max(0, Math.min(1, J.pct || 0)); g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(18, 58, 220, 7); g.fillStyle = col; g.fillRect(18, 58, 220 * pc, 7); m.scrT.needsUpdate = true; });
        // checklist + progress over the first empty Gem Bot bench
        var slot = null; for (var si = 0; si < S.bots.length; si++) if (!D.bots[si]) { slot = S.bots[si]; break; }
        S.bots.forEach(function (m) { if (m !== slot && m.chk) m.chk.visible = false; });
        if (slot) { if (!slot.chk) { var c2 = d.createElement('canvas'); c2.width = 320; c2.height = 200; slot.chkC = c2; slot.chkT = new T.CanvasTexture(c2); slot.chk = new T.Sprite(new T.SpriteMaterial({ map: slot.chkT, transparent: true, depthTest: false })); slot.chk.scale.set(1.8, 1.12, 1); slot.chk.position.set(0, 2.6, 0); slot.g.add(slot.chk); }
          slot.chk.visible = true; var g2 = slot.chkC.getContext('2d'), bom = D.bom || [], parts = D.parts || {}, need = 0, have = 0;
          bom.forEach(function (b) { var q = b.qty || 1; need += q; have += Math.min(q, parts[b.id] || 0); });
          var kit = D.rules && D.rules.botKit || {}, mats = D.mats || {}, rows = [
            ['Printed parts ' + have + '/' + need, need && have >= need],
            ['Kit: ' + (kit.copper || 0) + ' Cu bars (' + (mats.copper || 0) + ')', (mats.copper || 0) >= (kit.copper || 0)],
            ['Kit: ' + (kit.aluminum || 0) + ' Al bars (' + (mats.aluminum || 0) + ')', (mats.aluminum || 0) >= (kit.aluminum || 0)],
            ['Kit: ' + Number(kit.gold || 0).toLocaleString() + ' gold', ((D.balances || {}).gold || 0) >= (kit.gold || 0)],
            [D.assembly ? 'Assembling… ' + dur(D.assembly.end - now) : 'Assembly bench free', !D.assembly]];
          g2.clearRect(0, 0, 320, 200); g2.fillStyle = 'rgba(4,12,26,.9)'; g2.fillRect(0, 0, 320, 200); g2.strokeStyle = '#6fd0ff'; g2.lineWidth = 3; g2.strokeRect(2, 2, 316, 196);
          g2.fillStyle = '#ffd86b'; g2.font = 'bold 20px system-ui'; g2.textAlign = 'left'; g2.fillText('🤖 Next Gem Bot', 14, 28);
          g2.font = '16px system-ui'; rows.forEach(function (r, ri) { g2.fillStyle = r[1] ? '#7cff9b' : '#c9d3ea'; g2.fillText((r[1] ? '✔ ' : '☐ ') + r[0], 14, 56 + ri * 24); });
          var done = need ? have / need : 0; g2.fillStyle = 'rgba(255,255,255,.15)'; g2.fillRect(14, 180, 292, 10); g2.fillStyle = '#6fd0ff'; g2.fillRect(14, 180, 292 * done, 10); slot.chkT.needsUpdate = true; }
      }
      if (S.sel && S.sel.k === 'bot' && (!S._cardAt || t - S._cardAt > 1000)) { S._cardAt = t; var cEl = S.el.querySelector('#f3-card'); if (cEl && cEl.style.display !== 'none' && !cEl.contains(d.activeElement)) card2(S.sel); }
    }
  }
  function showcaseCard(k, pc) {
    var row = function (a, b) { return '<div style="display:flex;justify-content:space-between;gap:8px"><span style="color:#8a9bc4">' + a + '</span><b style="text-align:right">' + b + '</b></div>'; };
    if (k === 'specimen') return '<b style="color:' + (pc.tierColor || '#ccc') + '">' + esc(pc.tierName || pc.rarity) + '</b> specimen<br><b style="font-size:15px">' + (pc.icon || '💎') + ' ' + esc(pc.name) + '</b><br>'
      + row('Worth', Number(pc.valueGold || 0).toLocaleString() + ' gold') + row('Earns on display', '<span style="color:#7cff9b">' + (pc.tmPerDay || 0) + ' Energy/day</span>') + (pc.locality ? row('From', esc(pc.locality)) : '') + (pc.foundAt ? row('Found', new Date(pc.foundAt).toLocaleDateString()) : '') + row('Displayed since', new Date(pc.placedAt).toLocaleDateString());
    return '<b style="color:' + (pc.tierColor || '#ccc') + '">' + esc(pc.tierName || '') + '</b> ' + esc(pc.kind || 'jewel') + '<br><b style="font-size:15px">' + (pc.icon || '💍') + ' ' + esc(pc.name) + '</b><br>'
      + row('Stone', esc(pc.stone || '—') + (pc.carats ? ' · ' + pc.carats + ' ct' : '') + (pc.quality ? ' · ' + esc(pc.quality) : ''))
      + (pc.design ? row('Cut', esc(pc.design) + (pc.facets ? ' · ' + pc.facets + ' facets' : '') + (pc.designLevel ? ' · lvl ' + pc.designLevel : '')) : '')
      + row('Setting', esc(pc.metal || 'gold')) + (pc.magic ? row('Magic', '✨ ' + pc.magic + ' / 100') : '')
      + row('Worth', Number(pc.valueGold || 0).toLocaleString() + ' gold') + row('Earns on display', '<span style="color:#7cff9b">' + (pc.tmPerDay || 0) + ' Energy/day</span>')
      + '<div style="margin-top:6px;color:#ffd86b;font-weight:700">Special abilities</div>' + (pc.abilities || []).map(function (a) { return '<div>' + a.icon + ' <b>' + esc(a.name) + '</b>: ' + esc(a.text) + '</div>'; }).join('')
      + '<div style="margin-top:6px;color:#8a9bc4;font-size:11.5px">On a camp worker instead: +' + (pc.boostPct || 0) + '% crew output for ' + (pc.days || 0) + ' days. Made by ' + esc(pc.by || 'Merlin') + (pc.madeAt ? ' on ' + new Date(pc.madeAt).toLocaleDateString() : '') + '.</div>';
  }
  /* ── Merlin walks the hall: to a working Gem Bot, zaps it with a few bolts, then on to the next ── */
  function merlinAI(t, dt) {
    var m = S.merlins && S.merlins[0]; if (!m || !S.data) return;
    var A = S.mAI || (S.mAI = { st: 'pick', path: [], until: 0, zaps: 0, target: null });
    var nearMe = S.walk && Math.hypot(S.me.x - m.position.x, S.me.z - m.position.z) < 3.5;
    if (nearMe && A.st !== 'zap') { A.pausedFor = (A.pausedFor || 0) + dt; return; }   // stops for a chat when you're next to him
    if (A.st === 'pick') {
      var run = []; (S.data.bots || []).forEach(function (b, i) { if (b.job && S.bots[i]) run.push(i); });
      // now and then (or when no Gem Bot is cutting) he goes to admire — and charge — a piece on the south or east wall
      var pd = (S.peds || []).filter(function (q) { return q.piece && (q.g.position.z > 20 && q.g.position.x > -8 || q.g.position.x > 30); });
      if (!run.length || (pd.length && Math.random() < 0.25)) {
        if (pd.length) { var q = pd[Math.floor(Math.random() * pd.length)], south = q.g.position.z > 20; A.target = { x: south ? q.g.position.x : 29.6, z: south ? 19.6 : q.g.position.z, ped: q, east: !south }; }
        else A.target = { x: 3.6, z: 4 + Math.random() * 12 };
        A.path = route(m.position, A.target); A.st = 'walk'; return; }
      var bi = run[Math.floor(Math.random() * run.length)], bg = S.bots[bi].g;
      A.target = { x: bg.position.x, z: bg.position.z + 1.6, bot: bi }; A.path = route(m.position, A.target); A.st = 'walk'; return;
    }
    if (A.st === 'walk') {
      var wp = A.path[0]; if (!wp) { A.st = 'zap'; A.zaps = A.target && (A.target.bot != null || A.target.ped) ? 3 : 0; A.until = t + 600; return; }
      var dx = wp.x - m.position.x, dz = wp.z - m.position.z, dist = Math.hypot(dx, dz), sp = 1.6 * dt;
      if (dist < 0.08) { A.path.shift(); return; }
      m.position.x += dx / dist * Math.min(sp, dist); m.position.z += dz / dist * Math.min(sp, dist);
      var want = Math.atan2(dx, dz), df = Math.atan2(Math.sin(want - m.rotation.y), Math.cos(want - m.rotation.y)); m.rotation.y += df * Math.min(1, dt * 6);
      return;
    }
    if (A.st === 'zap') {
      var tgt = A.target && A.target.bot != null ? S.bots[A.target.bot].g : A.target && A.target.ped ? A.target.ped.g : null;
      if (tgt) { var tw = new S.T.Vector3(); tgt.getWorldPosition(tw); var want2 = Math.atan2(tw.x - m.position.x, tw.z - m.position.z), df2 = Math.atan2(Math.sin(want2 - m.rotation.y), Math.cos(want2 - m.rotation.y)); m.rotation.y += df2 * Math.min(1, dt * 5);
        if (t > A.until && A.zaps > 0) { tw.y += A.target.ped ? 1.7 : 1.3; merlinCast(m, tw, S.sc, null, { dur: 1000, color: A.target.ped ? 0xffd86b : (Math.random() < 0.5 ? 0x9ffcff : 0xd9a8ff) }); A.zaps--; A.until = t + 1400; } }
      if (A.zaps <= 0 && t > A.until + 600) { A.st = 'pick'; }
    }
  }
  /** A walkable route through the hall: out to the west aisle (x 3.6), along it, then along the row's aisle. */
  function route(from, to) {
    var P = [], AX = 3.6, SZ = 19.2, EX = 29.6;
    // first get back to the west aisle (x 3.6) along whichever aisle/corridor he's in
    if (Math.abs(from.x - EX) < 0.3 && Math.abs(from.x - AX) > 0.3) P.push({ x: EX, z: SZ }), P.push({ x: AX, z: SZ });
    else if (Math.abs(from.x - AX) > 0.3) P.push({ x: AX, z: from.z });
    if (to.ped) { P.push({ x: AX, z: SZ }); if (to.east) { P.push({ x: EX, z: SZ }); P.push({ x: EX, z: to.z }); } else P.push({ x: to.x, z: SZ }), P.push({ x: to.x, z: to.z }); }
    else { P.push({ x: AX, z: to.z }); if (Math.abs(to.x - AX) > 0.1) P.push({ x: to.x, z: to.z }); }
    return P;
  }
  function resize() { if (!S || !S.R) return; var cv = S.el.querySelector('canvas'); S.R.setSize(cv.clientWidth, cv.clientHeight, false); S.cam.aspect = cv.clientWidth / Math.max(1, cv.clientHeight); S.cam.updateProjectionMatrix(); }

  function refresh() {
    var p = me(); if (!p || !S) return;
    api().get('/factory/state?userId=' + encodeURIComponent(p.userId)).then(apply).catch(function () {});
  }
  function card2(f) { if (S && S.card) S.card(f); }
  function apply(s) {
    { if (!S || !s) return; S.data = s; S.dataAt = Date.now();
      if (!s.unlocked) { S.el.querySelector('#f3-hud').innerHTML = '🔒 Your factory isn\'t open yet — tap <b>Control system</b> to open it.'; return; }
      S.printers.forEach(function (m, i) { var pr = s.printers[i]; m.body.visible = !!pr; m.ghost.visible = !pr; m.job = pr && pr.job; if (m.bed.material.color) m.bed.material = m.job && m.job.state === 'running' ? S.bedOn : S.bedOff; m.light.material.color.setHex(!m.job ? 0x0a1a3a : m.job.failed ? 0xff3030 : m.job.state === 'waiting' ? 0xffb020 : m.job.state === 'tech' ? 0x30ff70 : 0x2bd4ff); });
      S.bots.forEach(function (m, i) { var bt = s.bots[i]; m.bot.visible = !!bt; m.ghost.visible = !bt; m.job = bt && bt.job; m.led.material.color.setHex(!m.job ? 0x0a1a3a : m.job.state === 'waiting' ? 0xffb020 : m.job.state === 'tech' ? 0x30ff70 : 0x2bd4ff); });
      S.showcase.visible = !!s.assembly;
      var want = Math.min(s.npcs + (s.owner ? 1 : 0), 20); while (S.npcs.length < want) S.npcs.push(S.mkNpc());
      var printing = s.printers.filter(function (x) { return x.job; }).length, cutting = s.bots.filter(function (x) { return x.job; }).length;
      var BAL = s.balances || {}; S.el.querySelector('#f3-hud').innerHTML = '<div style="display:flex;gap:14px;font-weight:800;margin-bottom:3px"><span style="color:#ffd86b">💰 ' + Number(BAL.gold || 0).toLocaleString() + ' gold</span><span style="color:#7cff9b">⚡ ' + Number(BAL.energy || 0).toLocaleString() + ' Energy</span><span style="color:#8a9bc4;font-weight:400">— the factory runs until either runs out</span></div>' + '🖨️ <b>' + s.printers.length + '</b> printers (' + printing + ' printing) · 🤖 <b>' + s.bots.length + '</b> Gem Bots (' + cutting + ' cutting) · 👷 ' + (s.techniciansBusy || 0) + '/' + (s.technicians || want) + ' technicians busy · ⏳ ' + (s.waitingForTech || 0) + ' machines waiting for a person (one technician minds up to 10 machines) · 🧵 ' + (s.filamentG / 1000).toFixed(1) + ' kg · 🪨 ' + s.roughWaiting + ' rough waiting'
        + (s.assembly ? '<br>🔧 Gem Bot on the assembly bench — ' + dur(s.assembly.end - Date.now()) : '') + (s.building ? '<br>🔩 New printer being built — ' + dur(s.building.end - Date.now()) : '') + '<br><span style="color:#8a9bc4">' + (S.walk ? 'Walk with WASD / arrows or the joystick (Shift to run) · drag to look · ' : 'Drag to look around · pinch / scroll to zoom · ') + 'tap a printer, Gem Bot, empty bay, the command desk or 🧙 Merlin</span>';
      drawControl(s); syncShowroom(s);
      if (S.sel) { var c = S.el.querySelector('#f3-card'); if (c && c.style.display !== 'none' && !c.contains(d.activeElement)) card2(S.sel); }
    }
  }
  // the big control-system screen
  function drawControl(s) {
    var c = S.ctlC, g = c.getContext('2d'); g.fillStyle = '#04101f'; g.fillRect(0, 0, 1024, 512);
    g.strokeStyle = '#19c6ff'; g.lineWidth = 6; g.strokeRect(3, 3, 1018, 506);
    g.fillStyle = '#8fd8ff'; g.font = 'bold 44px system-ui'; g.fillText('CENTRAL CONTROL — GEM BOT FACTORY', 30, 64);
    g.font = '32px system-ui'; g.fillStyle = '#dfe9ff';
    var lines = ['3D printers: ' + s.printers.length + ' / ' + s.rules.maxPrinters + '   printing: ' + s.printers.filter(function (x) { return x.job; }).length,
      'Gem Bots: ' + s.bots.length + ' / ' + s.rules.maxBots + '   cutting: ' + s.bots.filter(function (x) { return x.job; }).length,
      'Technicians: ' + s.npcs + '   machine capacity: ' + s.npcCapacity,
      'Filament: ' + (s.filamentG / 1000).toFixed(1) + ' kg   Copper: ' + s.mats.copper + '   Aluminum: ' + s.mats.aluminum,
      'Made: ' + s.made.parts + ' parts · ' + s.made.bots + ' bots · ' + s.made.gems + ' gems'];
    lines.forEach(function (l, i) { g.fillText(l, 30, 130 + i * 52); });
    var have = 0, need = 0; s.bom.forEach(function (b) { have += Math.min(b.qty, s.parts[b.id] || 0); need += b.qty; });
    g.fillStyle = '#123'; g.fillRect(30, 420, 960, 40); g.fillStyle = '#19c6ff'; g.fillRect(30, 420, 960 * have / need, 40); g.fillStyle = '#fff'; g.font = 'bold 26px system-ui'; g.fillText('Parts for next Gem Bot: ' + have + ' / ' + need, 40, 449);
    S.ctlTex.needsUpdate = true;
  }

  function tick(t, dt) {
    if (S.walk) {   // first person, eye height 1.7 m, bumping into walls, racks, benches, the desk and Merlin
      var me = S.me, K = S.keys, fw = (K.w || K.arrowup ? 1 : 0) - (K.s || K.arrowdown ? 1 : 0) - S.joy.y, st2 = (K.d ? 1 : 0) - (K.a ? 1 : 0) + S.joy.x;
      if (K.arrowleft) me.yaw -= dt * 1.8; if (K.arrowright) me.yaw += dt * 1.8; if (K.q) me.yaw -= dt * 1.8; if (K.e) me.yaw += dt * 1.8;
      var bm = 1; try { var cu = w.__tmCampUpgrades; if (cu && cu.boots > 1) bm = 1 + (cu.boots - 1) * 0.18; } catch (_) {}   // the camp's General Store boots work in here too
      var sp = (K.shift ? 8.7 : 6.2) * bm * dt, l = Math.hypot(fw, st2); if (l > 1) { fw /= l; st2 /= l; }
      var mx = (Math.sin(me.yaw) * fw + Math.cos(me.yaw) * st2) * sp, mz = (-Math.cos(me.yaw) * fw + Math.sin(me.yaw) * st2) * sp;
      var free = function (x, z) { if (x < -31.4 || x > 31.4 || z < -21.4 || z > 21.2) return false; return !S.obstacles.some(function (o) { return x > o[0] - 0.35 && x < o[2] + 0.35 && z > o[1] - 0.35 && z < o[3] + 0.35; }); };
      if (free(me.x + mx, me.z)) me.x += mx; if (free(me.x, me.z + mz)) me.z += mz;
      if (me.z > 20.6 && Math.abs(me.x + 12) < 1.6 && fw > 0.2 && !S._leaving) { S._leaving = true; toast('Back to camp through the tunnel', 'info'); setTimeout(close, 250); }
      S.cam.position.set(me.x, 1.7, me.z); S.cam.lookAt(me.x + Math.sin(me.yaw) * Math.cos(me.pitch), 1.7 + Math.sin(me.pitch), me.z - Math.cos(me.yaw) * Math.cos(me.pitch));
      (S.merlins || []).forEach(function (m) { var dx = me.x - m.position.x, dz = me.z - m.position.z; if (Math.hypot(dx, dz) < 7 && (!S.mAI || S.mAI.st !== 'walk')) { var df = Math.atan2(Math.sin(Math.atan2(dx, dz) - m.rotation.y), Math.cos(Math.atan2(dx, dz) - m.rotation.y)); m.rotation.y += Math.max(-dt * 2, Math.min(dt * 2, df)); } });   // Merlin turns to face you
    } else { var C = S.cam_; S.cam.position.set(C.tx + Math.sin(C.yaw) * Math.cos(C.pitch) * C.dist, Math.sin(C.pitch) * C.dist + 1, C.tz + Math.cos(C.yaw) * Math.cos(C.pitch) * C.dist); S.cam.lookAt(C.tx, 1, C.tz); }
    merlinAI(t, dt);
    tickShowroom(t, dt);
    (S.merlins || []).forEach(function (m) { animMerlin(m, t); }); if (S.doorField) S.doorField.opacity = 0.22 + Math.sin(t / 300) * 0.08;
    if (S.merlins && S.walk && !S._greeted) { var m0 = S.merlins[0]; if (Math.hypot(S.me.x - m0.position.x, S.me.z - m0.position.z) < 4.6 && t - (S.t0 || 0) > 1500) { S._greeted = true; merlinTalk('factory'); } }
    S.holo.rotation.z += dt * 0.8; S.holo.position.y = 1.6 + Math.sin(t / 600) * 0.1;
    var now = Date.now();
    S.printers.forEach(function (m) { if (!m.body.visible) return; if (m.job && (m.job.state === 'running' || m.job.pct > 0)) { m.head.position.x = Math.sin(t / 180 + m.idx) * 0.18; m.head.position.z = Math.cos(t / 230 + m.idx) * 0.18; var pct = m.job.state === 'running' && m.job.stepEnd ? Math.min(1, m.job.pct + (now - (S.dataAt || now)) / Math.max(1, m.job.stepEnd - (S.dataAt || now)) * (1 - m.job.pct)) : m.job.pct; m.part.scale.y = Math.max(0.02, pct); m.part.position.y = 0.09 + 0.075 * pct; m.head.position.y = 0.12 + 0.15 * pct; m.part.visible = true; } else { m.part.visible = false; m.head.position.y = 0.4; } });
    S.bots.forEach(function (m) { if (!m.bot.visible) return; w.TMGemBot.driveBot(m.bot, m.job, dt * 1000); });   // the real one-axis-at-a-time cycle
    var blink = Math.floor(t / 400) % 2; S.bots.forEach(function (m) { if (m.job && m.job.state === 'waiting') m.led.visible = !!blink; else m.led.visible = true; }); S.printers.forEach(function (m) { if (m.job && m.job.state === 'waiting') m.light.visible = !!blink; else m.light.visible = true; });
    if (S.showcase.visible) w.TMGemBot.animate(S.showcase, 'calibrate', t, dt * 1000);
    // technicians wander to busy machines and "work" at them
    S.npcs.forEach(function (n, i) {
      if (!n.target || n.wait <= 0 && n.arrived) {
        var pool = [], need = [];
        S.printers.concat(S.bots).forEach(function (m) { if (!m.job) return; if (m.job.state === 'waiting' && !m.claimed) need.push(m); else pool.push(m.g.position); });
        if (n.claim) { n.claim.claimed = false; n.claim = null; }
        if (need.length) { var mm = need[0]; mm.claimed = true; n.claim = mm; pool = [mm.g.position]; }
        if (!pool.length) pool.push(new (n.g.position.constructor)((i % 5) * 2 - 4, 0, 6));
        var tp = pool[Math.floor(Math.random() * pool.length)]; n.target = { x: tp.x + 0.9, z: tp.z + 1.1 }; n.arrived = false;
      }
      var dx = n.target.x - n.g.position.x, dz = n.target.z - n.g.position.z, dd = Math.hypot(dx, dz);
      if (dd > 0.2) { var sp = Math.min(dd, dt * 2.4); n.g.position.x += dx / dd * sp; n.g.position.z += dz / dd * sp; n.g.rotation.y = Math.atan2(dx, dz); }
      else if (!n.arrived) { n.arrived = true; n.wait = 3 + Math.random() * 5; } else n.wait -= dt;
    });
  }

  w.TMFactory3D = { open: open, close: close, buildMerlin: buildMerlin, animMerlin: animMerlin, merlinCast: merlinCast, merlinTalk: merlinTalk, _jewelMesh: jewelMesh, _specimenMesh: specimenMesh };
})(window, document);
