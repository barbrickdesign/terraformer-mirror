/* ─────────────────────────────────────────────────────────────────────────────
   tm-gembot.js — Merlin's Gem Bot Mini in TerraFormer.Online.
   • A 3D Gem Bot Mini (shared with the 3D factory) driven like the real machine: X / Y / P axes,
     a 96-tooth index, calibration → Preform → Cut → Polish, with the touch-screen menu and
     20×4 LCD read-outs mirrored from the firmware.
   • Live link: owners can connect their real Gem Bot over USB (Web Serial, 9600 baud) and watch
     its Serial output drive the in-game machine.
   • Factory dashboard, the design catalogue, owner licence linking and "Buy a Gem Bot Mini".
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMGemBot) return;
  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  function api() { return w.cfgGame && w.cfgGame._api; }
  function me() { try { return w.cfgGame.getPlayer(); } catch (_) { return null; } }
  function toast(m, t) { try { w.cfgGame._toast(m, t); } catch (_) { console.log(m); } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString(); }
  function dur(ms) { ms = Math.max(0, ms); var h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3), s = Math.floor(ms % 60e3 / 1e3); return h ? h + 'h ' + m + 'm' : m ? m + 'm ' + s + 's' : s + 's'; }
  function loadThree() { return w.THREE ? Promise.resolve(w.THREE) : new Promise(function (ok, no) { var s = d.createElement('script'); s.src = THREE_URL; s.onload = function () { ok(w.THREE); }; s.onerror = no; d.head.appendChild(s); }); }

  /* ── The Gem Bot Mini model — built from photos of the real machine (units = meters, +Z = front).
     Black 2020-extrusion cube frame with printed corner blocks and gussets, stainless deck and lower
     cabinet, white splash pan with an 8" lap on the left, blue Loc-Line coolant with an orange nozzle,
     gooseneck lamp; on the right the X gantry (top lead screw + floor rails with BK12 supports) carrying
     the vertical Y column and the head: P (angle) stepper on the front, spindle housing with the 96-step
     index dial, blue coupler and silver index stepper, ER collet, dop and stone. 7" Nextion touch screen
     front-right, blue 20×4 LCD front-left, red switches and blue under-glow. Shared with tm-factory3d.js. ── */
  var D2R = Math.PI / 180;
  var GB = { lapX: -0.12, lapZ: -0.005, lapTop: 0.275, lapR: 0.1, colX: 0.12, pivZ: -0.005, stoneOut: 0.127, girdleOut: 0.118, girdleR: 0.009, parkX: 0.13, parkY: 0.46 };
  var TODO_DEFAULT = ['1.Switch Test: Incomplete', '2.Select Shape: Not Selected', '3.Select Design: Not Selected', '4.Calibrate: Complete (by technician)', '5.Preform: Incomplete', '6.Cut: Incomplete', '7.Polish: Incomplete'];
  function canvasTex(T, cw, ch, draw) { var c = d.createElement('canvas'); c.width = cw; c.height = ch; var x = c.getContext('2d'); draw(x, cw, ch); var t = new T.CanvasTexture(c); t.userData = { c: c, x: x }; return t; }
  function drawDial(x, W) {
    x.fillStyle = '#f2f2ee'; x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 1, 0, 7); x.fill();
    x.strokeStyle = '#1a1a1a'; x.fillStyle = '#1a1a1a'; x.font = 'bold ' + Math.round(W * 0.055) + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (var i = 0; i < 96; i++) { var a = i / 96 * Math.PI * 2 - Math.PI / 2, r1 = W / 2 - 4, r2 = r1 - (i % 8 === 0 ? W * 0.09 : i % 4 === 0 ? W * 0.06 : W * 0.035); x.lineWidth = i % 8 === 0 ? 2 : 1; x.beginPath(); x.moveTo(W / 2 + Math.cos(a) * r1, W / 2 + Math.sin(a) * r1); x.lineTo(W / 2 + Math.cos(a) * r2, W / 2 + Math.sin(a) * r2); x.stroke(); if (i % 8 === 0) x.fillText(String(i), W / 2 + Math.cos(a) * W * 0.31, W / 2 + Math.sin(a) * W * 0.31); }
    x.fillStyle = '#4a4d52'; x.beginPath(); x.arc(W / 2, W / 2, W * 0.16, 0, 7); x.fill();
  }
  function drawLap(x, W) {
    var g = x.createRadialGradient(W / 2, W / 2, 4, W / 2, W / 2, W / 2); g.addColorStop(0, '#dfe3e7'); g.addColorStop(1, '#9ea5ac'); x.fillStyle = g; x.fillRect(0, 0, W, W);
    for (var i = 0; i < 2200; i++) { var a = Math.random() * 7, r = Math.sqrt(Math.random()) * W / 2; x.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,255,255' : '50,52,60') + ',' + (Math.random() * 0.55).toFixed(2) + ')'; x.fillRect(W / 2 + Math.cos(a) * r, W / 2 + Math.sin(a) * r, 1.6, 1.6); }
    x.strokeStyle = 'rgba(30,30,40,.30)'; x.lineWidth = 4; for (var k = 0; k < 3; k++) { var b = k * 2.1; x.beginPath(); x.moveTo(W / 2, W / 2); x.lineTo(W / 2 + Math.cos(b) * W / 2, W / 2 + Math.sin(b) * W / 2); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 2; [0.28, 0.4].forEach(function (f) { x.beginPath(); x.arc(W / 2, W / 2, W * f, 0, 7); x.stroke(); });
  }
  function drawNextion(x, W, H, rows, active) {
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d2156'); g.addColorStop(1, '#040b20'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#9fb3d9'; x.font = '13px sans-serif'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText('Version 3.10.2024', 8, 17);
    x.strokeStyle = '#2d8cff'; x.lineWidth = 3; x.beginPath(); x.moveTo(44, 36); x.lineTo(W - 44, 36); x.lineTo(W - 22, 56); x.lineTo(W - 22, H - 66); x.lineTo(W - 44, H - 48); x.lineTo(44, H - 48); x.lineTo(22, H - 66); x.lineTo(22, 56); x.closePath(); x.fillStyle = 'rgba(45,140,255,.10)'; x.fill(); x.stroke();
    x.strokeStyle = '#8fd0ff'; x.lineWidth = 2; x.beginPath(); x.moveTo(22, 90); x.lineTo(12, 100); x.lineTo(12, H - 110); x.lineTo(22, H - 100); x.stroke(); x.beginPath(); x.moveTo(W - 22, 90); x.lineTo(W - 12, 100); x.lineTo(W - 12, H - 110); x.lineTo(W - 22, H - 100); x.stroke();
    var run = rows && rows[0] && rows[0].charAt(0) === '#'; if (run) rows = [rows[0].slice(1)].concat(rows.slice(1));
    x.fillStyle = '#eaf2ff'; x.font = 'bold 22px sans-serif'; x.textAlign = 'center'; x.fillText(run ? 'CUT' : 'TO DO', W / 2, 28);
    x.fillStyle = '#2d8cff'; x.beginPath(); x.moveTo(W / 2 - 58, 37); x.lineTo(W / 2, 50); x.lineTo(W / 2 + 58, 37); x.closePath(); x.fill();
    x.fillStyle = '#e8312f'; x.beginPath(); x.arc(W - 20, 18, 9, 0, 7); x.fill();
    x.textAlign = 'left'; x.font = 'bold 19px monospace';
    if (run) { x.font = 'bold 24px monospace'; rows.forEach(function (r, i) { x.fillStyle = i ? '#cfe0ff' : '#ffd86b'; x.fillText(String(r || ''), 42, 92 + i * 34); }); }
    else (rows || TODO_DEFAULT).forEach(function (r, i) { x.fillStyle = /Incomplete|Not Selected/.test(r) ? '#ffffff' : /Running/.test(r) ? '#ffd86b' : '#7dff9a'; x.fillText(r, 42, 80 + i * 25); });
    // the real menu: left / right arrows cycle through the menu items
    var mid = String(active || 'MENU').toUpperCase();
    [[10, 70, '<'], [90, W - 180, mid], [W - 80, 70, '>']].forEach(function (q, i) { x.fillStyle = i === 1 ? '#0f3a8a' : '#1d6fe0'; x.fillRect(q[0], H - 40, q[1], 30); x.strokeStyle = '#59c8ff'; x.lineWidth = 2; x.strokeRect(q[0], H - 40, q[1], 30); x.fillStyle = '#fff'; x.font = 'bold ' + (i === 1 ? 16 : 20) + 'px sans-serif'; x.textAlign = 'center'; x.fillText(q[2], q[0] + q[1] / 2, H - 18); });
  }
  function drawLcd(x, W, H, lines) {
    x.fillStyle = '#1838e0'; x.fillRect(0, 0, W, H); var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(0,0,0,.18)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#eef3ff'; x.font = 'bold ' + Math.floor(H / 4.7) + 'px monospace'; x.textBaseline = 'top'; x.textAlign = 'left';
    (lines || []).slice(0, 4).forEach(function (l, i) { x.fillText(String(l || '').slice(0, 20), 6, 3 + i * H / 4); });
  }

  function buildModel(T, opts) {
    opts = opts || {}; var lite = !!opts.lite;
    var g = new T.Group(), P = { lite: lite };
    var M = {
      black: new T.MeshStandardMaterial({ color: 0x17181c, metalness: 0.5, roughness: 0.5 }),
      print: new T.MeshStandardMaterial({ color: 0x1c1d21, roughness: 0.85 }),
      accent: new T.MeshStandardMaterial({ color: opts.accent || 0x7b3fe4, roughness: 0.7 }),
      steel: new T.MeshStandardMaterial({ color: 0xd4d8dd, metalness: 0.92, roughness: 0.22 }),
      stainless: new T.MeshStandardMaterial({ color: 0xd2d6da, metalness: 0.45, roughness: 0.38 }),
      alu: new T.MeshStandardMaterial({ color: 0xe0e3e6, metalness: 0.9, roughness: 0.2 }),
      dark: new T.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.8, roughness: 0.35 }),
      brass: new T.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.85, roughness: 0.3 }),
      blueAno: new T.MeshStandardMaterial({ color: 0x1f7fe0, metalness: 0.7, roughness: 0.3 }),
      pan: new T.MeshStandardMaterial({ color: 0xf1f0f4, roughness: 0.5, side: T.DoubleSide }),
      locline: new T.MeshStandardMaterial({ color: 0x3340c8, roughness: 0.45 }),
      orange: new T.MeshStandardMaterial({ color: 0xf2a516, roughness: 0.5 }),
      red: new T.MeshBasicMaterial({ color: 0xff2a2a }),
      led: new T.MeshBasicMaterial({ color: 0x2a5bff }),
      lampFace: new T.MeshBasicMaterial({ color: 0xfffbe8 }),
      label: new T.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.8 }),
      water: new T.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.75 }),
    };
    M.screw = lite ? M.steel : new T.MeshStandardMaterial({ map: canvasTex(T, 8, 32, function (x) { x.fillStyle = '#d6dade'; x.fillRect(0, 0, 8, 32); x.fillStyle = '#6d7278'; for (var i = 0; i < 32; i += 4) x.fillRect(0, i, 8, 1.5); }), metalness: 0.9, roughness: 0.3 });
    if (!lite) { M.screw.map.wrapS = M.screw.map.wrapT = T.RepeatWrapping; M.screw.map.repeat.set(1, 40); }
    P.M = M;
    var SEG = lite ? 10 : 24;
    function add(o, par) { (par || g).add(o); return o; }
    function box(wd, h, dp, m, x, y, z, par) { var o = new T.Mesh(new T.BoxGeometry(wd, h, dp), m); o.position.set(x, y, z); return add(o, par); }
    function cyl(r1, r2, h, m, x, y, z, par, seg, ax) { var o = new T.Mesh(new T.CylinderGeometry(r1, r2, h, Math.max(3, lite ? Math.min(seg || SEG, 12) : (seg || SEG))), m); o.position.set(x, y, z); if (ax === 'x') o.rotation.z = Math.PI / 2; else if (ax === 'z') o.rotation.x = Math.PI / 2; return add(o, par); }
    function grp(x, y, z, par, name) { var o = new T.Group(); o.position.set(x, y, z); if (name) { o.name = name; o.userData.keep = true; } return add(o, par); }
    function nema(par, x, y, z, rot, body) {   // NEMA 17 stepper; its local +Y is the shaft
      var s = 0.042, q = grp(x, y, z, par); q.rotation.set(rot[0], rot[1], rot[2]);
      box(s, 0.024, s, body || M.black, 0, 0, 0, q); box(s + 0.001, 0.008, s + 0.001, M.dark, 0, 0.016, 0, q); box(s + 0.001, 0.008, s + 0.001, M.dark, 0, -0.016, 0, q);
      cyl(0.011, 0.011, 0.002, M.dark, 0, 0.021, 0, q, 16); cyl(0.0025, 0.0025, 0.02, M.steel, 0, 0.03, 0, q, 8);
      if (!lite) { box(0.028, 0.018, 0.001, M.label, 0, 0, s / 2 + 0.0008, q); box(0.012, 0.006, 0.008, M.label, 0.012, -0.022, s / 2 - 0.004, q); cyl(0.0022, 0.0022, 0.03, M.dark, 0.012, -0.034, s / 2 - 0.004, q, 6); }
      return q;
    }
    /* limit switches: red endstop board, black micro-switch, steel lever. Clickable in the Switch Test. */
    P.sw = {};
    function limitSw(key, par, x, y, z) {
      var q = grp(x, y, z, par), body = new T.MeshStandardMaterial({ color: 0x1b1c20, emissive: 0x000000, roughness: 0.5 });
      box(0.022, 0.003, 0.014, new T.MeshStandardMaterial({ color: 0xb3262a, roughness: 0.6 }), 0, 0, 0, q);
      box(0.013, 0.0065, 0.0065, body, 0, 0.0047, 0, q);
      var lv = box(0.016, 0.0009, 0.004, M.steel, -0.004, 0.0088, 0, q); lv.rotation.z = 0.18;
      q.userData.label = ({ x: 'X limit switch', y: 'Y limit switch', angle: 'Angle limit switch', index: 'Index switch (old — not used)' })[key];
      if (key === 'index') { q.visible = false; return; }   // the index switch was from old firmware; kept hidden so saved part keys don't shift
      P.sw[key] = { g: q, m: body, lever: lv };
    }
    var W2 = 0.3, D2 = 0.17, DECK = 0.19, TOP = 0.625, E = 0.02;
    /* frame */
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { var f = cyl(0.032, 0.036, 0.012, M.print, s[0] * (W2 + 0.006), 0.006, s[1] * (D2 + 0.006), g, 3); f.rotation.y = Math.atan2(s[0], s[1]) + Math.PI; });
    var extH = M.black, extV = M.black, extZ = M.black;
    if (!lite) {
      var slot = function (vert) { return canvasTex(T, 32, 32, function (x) { x.fillStyle = '#1b1c21'; x.fillRect(0, 0, 32, 32); var a = vert ? [13, 0, 6, 32] : [0, 13, 32, 6]; x.fillStyle = '#07080a'; x.fillRect(a[0], a[1], a[2], a[3]); x.fillStyle = '#2c2e35'; if (vert) { x.fillRect(12, 0, 1, 32); x.fillRect(19, 0, 1, 32); } else { x.fillRect(0, 12, 32, 1); x.fillRect(0, 19, 32, 1); } }); };
      var mH = new T.MeshStandardMaterial({ map: slot(false), metalness: 0.5, roughness: 0.5 }), mV = new T.MeshStandardMaterial({ map: slot(true), metalness: 0.5, roughness: 0.5 });
      extH = mH; extV = mV; extZ = [mH, mH, mV, mV, mH, mH];
    }
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { box(E, TOP - 0.002, E, extV, s[0] * W2, 0.012 + (TOP - 0.002) / 2, s[1] * D2); if (!lite) box(E + 0.001, 0.003, E + 0.001, M.print, s[0] * W2, TOP + 0.024, s[1] * D2); });
    [0.024, DECK - 0.012, TOP].forEach(function (y) { [-D2, D2].forEach(function (z) { box(2 * W2 - E, E, E, extH, 0, y, z); }); [-W2, W2].forEach(function (x) { box(E, E, 2 * D2 - E, extZ, x, y, 0); }); });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { box(0.044, 0.044, 0.044, M.print, s[0] * W2, TOP, s[1] * D2); if (!lite) box(0.03, 0.006, 0.03, M.label, s[0] * W2, TOP + 0.025, s[1] * D2); });
    /* the base: a VEVOR 180 W faceting machine (brushed stainless box, inverter speed control, red rocker),
       its stock mast removed — the Gem Bot upper frame is built around it and its top is the deck */
    var VX = -0.04, VL = 0.4, VD = 0.26, VH = DECK - 0.014;
    var brushed = lite ? M.stainless : new T.MeshStandardMaterial({ map: canvasTex(T, 64, 256, function (x, W, H) { x.fillStyle = '#d9dde1'; x.fillRect(0, 0, W, H); for (var i = 0; i < 260; i++) { x.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,255,255' : '90,95,100') + ',' + (Math.random() * 0.18).toFixed(2) + ')'; x.fillRect(0, Math.random() * H, W, 1); } }), metalness: 0.4, roughness: 0.42 });
    box(VL, VH, VD, brushed, VX, 0.012 + VH / 2, 0);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { cyl(0.012, 0.014, 0.012, M.dark, VX + q[0] * (VL / 2 - 0.03), 0.006, q[1] * (VD / 2 - 0.03), g, 10); });
    box(0.06, 0.09, 0.006, M.print, VX + 0.1, 0.012 + VH * 0.52, VD / 2 + 0.003);                 // inverter panel
    box(0.034, 0.014, 0.003, M.red, VX + 0.1, 0.012 + VH * 0.52 + 0.025, VD / 2 + 0.0065);          // speed read-out
    cyl(0.009, 0.009, 0.01, M.dark, VX + 0.1, 0.012 + VH * 0.52 - 0.02, VD / 2 + 0.008, g, 14, 'z'); // speed knob
    box(0.022, 0.03, 0.008, M.print, VX + 0.165, 0.012 + VH * 0.52, VD / 2 + 0.004); box(0.014, 0.02, 0.006, M.red, VX + 0.165, 0.012 + VH * 0.52, VD / 2 + 0.009);  // red rocker
    box(0.08, 0.018, 0.001, M.label, VX - 0.12, 0.012 + VH * 0.75, VD / 2 + 0.0006);               // maker's plate
    box(2 * W2 - E, 0.004, 2 * D2 - E, M.stainless, 0, DECK + 0.002, 0);                            // Gem Bot deck plate on top
    box(2 * W2 - E - VL - 0.04, VH, 0.004, M.print, (VX + VL / 2 + W2) / 2, 0.012 + VH / 2, -D2 + 0.01);   // back filler right of the base
    /* corner joining plates on the 2020 frame: black anodized 5-hole L plates with the outer corner chamfered,
       3 holes along each leg (20 mm pitch) and silver button-head screws into T-nuts */
    var cpShape = new T.Shape([new T.Vector2(0, 0), new T.Vector2(0.06, 0), new T.Vector2(0.06, 0.024), new T.Vector2(0.024, 0.06), new T.Vector2(0, 0.06)]);
    var cpGeo = new T.ExtrudeGeometry(cpShape, { depth: 0.003, bevelEnabled: false }), cpMat = new T.MeshStandardMaterial({ color: 0x141518, metalness: 0.55, roughness: 0.6, side: T.DoubleSide });
    function cornerPlate(o, ux, uy, out) {   // o = outer corner of the joint; ux, uy = the two legs; out = outward face normal
      var U = new T.Vector3().fromArray(ux), V = new T.Vector3().fromArray(uy), Wn = new T.Vector3().crossVectors(U, V), sg = Wn.dot(new T.Vector3().fromArray(out)) > 0 ? 1 : -1;
      var q = grp(o[0], o[1], o[2], g); q.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(U, V, Wn));
      var m = new T.Mesh(cpGeo, cpMat); m.position.z = sg > 0 ? 0 : -0.003; q.add(m);
      if (!lite) [[0.01, 0.01], [0.03, 0.01], [0.05, 0.01], [0.01, 0.03], [0.01, 0.05]].forEach(function (h) { var sc = cyl(0.0034, 0.0034, 0.0016, M.steel, h[0], h[1], sg * 0.0038, q, 10, 'z'); });
    }
    var cy = [[0.014, 1], [DECK - 0.002, -1], [TOP + 0.01, -1]];   // [outer edge of the rail, leg along the post: +1 up, -1 down]
    [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) { cy.forEach(function (c) {
      cornerPlate([sx * (W2 + 0.01), c[0], sz * (D2 + 0.01)], [-sx, 0, 0], [0, c[1], 0], [0, 0, sz]);   // front / back faces
      cornerPlate([sx * (W2 + 0.01), c[0], sz * (D2 + 0.01)], [0, 0, -sz], [0, c[1], 0], [sx, 0, 0]);   // side faces
    }); }); });
    // switch panel (red rockers) on the cabinet front, blue under-glow strip
    box(2 * W2 - 0.04, 0.004, 0.006, M.led, 0, 0.014, D2 + 0.013);
    if (!lite) {
      var glowTex = canvasTex(T, 128, 128, function (x, W) { var r = x.createRadialGradient(W / 2, W / 2, 2, W / 2, W / 2, W / 2); r.addColorStop(0, 'rgba(60,90,255,.85)'); r.addColorStop(1, 'rgba(60,90,255,0)'); x.fillStyle = r; x.fillRect(0, 0, W, W); });
      var gp = new T.Mesh(new T.PlaneGeometry(1.4, 0.9), new T.MeshBasicMaterial({ map: glowTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0.55 })); gp.rotation.x = -Math.PI / 2; gp.position.set(0, 0.002, 0.08); g.add(gp); P.glowPlane = gp;
      if (!opts.noLights) { var ul = new T.PointLight(0x3355ff, 0.5, 0.9); ul.position.set(0, 0.03, 0.3); g.add(ul); P.glowLight = ul; }
    }
    /* 20×4 LCD box (front-left, on its stand) */
    box(0.018, DECK - 0.02, 0.018, M.black, -0.23, 0.012 + (DECK - 0.02) / 2, D2 + 0.05);
    var lcdG = grp(-0.23, DECK + 0.015, D2 + 0.05, g); lcdG.rotation.x = -0.35; lcdG.userData.label = '20×4 LCD';
    box(0.11, 0.058, 0.032, M.print, 0, 0, 0, lcdG); box(0.006, 0.006, 0.004, M.red, 0.046, 0.021, 0.017, lcdG);
    var lcdTex = lite ? null : canvasTex(T, 320, 88, function (x, W, H) { drawLcd(x, W, H, ['  Merlins Gem Bot', '     Main Menu', '<     Preform     >', '']); });
    var lcdM = lite ? new T.MeshBasicMaterial({ color: 0x1838e0 }) : new T.MeshBasicMaterial({ map: lcdTex }); lcdM.userData.avg = 0x1838e0;
    var lcdS = new T.Mesh(new T.PlaneGeometry(0.086, 0.026), lcdM); lcdS.position.set(0, -0.004, 0.0165); lcdG.add(lcdS);
    /* 7" Nextion touch screen (front-right) */
    var scrG = grp(0.19, DECK + 0.075, D2 + 0.055, g); scrG.rotation.x = -0.18; scrG.userData.label = '7" Nextion touch screen';
    box(0.196, 0.124, 0.02, M.print, 0, 0, -0.004, scrG);                                   // printed case
    box(0.188, 0.116, 0.004, new T.MeshStandardMaterial({ color: 0x050608, metalness: 0.4, roughness: 0.08 }), 0, 0, 0.0075, scrG);   // black glass
    box(0.03, 0.03, 0.07, M.black, 0, -0.07, -0.04, scrG);
    var nxTex = lite ? null : canvasTex(T, 512, 320, function (x, W, H) { drawNextion(x, W, H, TODO_DEFAULT); });
    var nxM = lite ? new T.MeshBasicMaterial({ color: 0x15307a }) : new T.MeshBasicMaterial({ map: nxTex }); nxM.userData.avg = 0x15307a;
    var nxS = new T.Mesh(new T.PlaneGeometry(0.155, 0.088), nxM); nxS.position.set(0, 0.002, 0.0098); scrG.add(nxS);
    P.screen = scrG; P.screenFace = nxS;
    /* the electronics box: a black weatherproof enclosure beside the machine (Arduino, stepper drivers,
       motor shields, power supplies / inverter for the pump), cables running into the frame */
    var EB = grp(W2 + 0.15, 0.012, 0.0, g); EB.rotation.y = -Math.PI / 2; EB.userData.label = 'Electronics box';
    box(0.36, 0.085, 0.22, M.print, 0, 0.0425, 0, EB);                       // base tub
    box(0.365, 0.045, 0.225, M.black, 0, 0.11, 0, EB);                       // lid
    if (!lite) {
      [-0.12, -0.04, 0.04, 0.12].forEach(function (lx) { box(0.03, 0.004, 0.18, M.print, lx, 0.1345, 0, EB); });   // lid ribs
      var warn = canvasTex(T, 128, 112, function (x) { x.fillStyle = '#f7c600'; x.beginPath(); x.moveTo(64, 4); x.lineTo(124, 108); x.lineTo(4, 108); x.closePath(); x.fill(); x.strokeStyle = '#111'; x.lineWidth = 6; x.stroke(); x.fillStyle = '#111'; x.beginPath(); x.moveTo(70, 30); x.lineTo(48, 72); x.lineTo(64, 72); x.lineTo(56, 100); x.lineTo(82, 58); x.lineTo(66, 58); x.lineTo(76, 30); x.closePath(); x.fill(); });
      var wm = new T.Mesh(new T.PlaneGeometry(0.06, 0.052), new T.MeshBasicMaterial({ map: warn, transparent: true })); wm.rotation.x = -Math.PI / 2; wm.position.set(0.12, 0.1338, -0.06); EB.add(wm);
      [-0.13, 0.13].forEach(function (lx) { [-1, 1].forEach(function (sd) { box(0.03, 0.04, 0.008, M.dark, lx, 0.09, sd * 0.114, EB); }); });   // latches
      [-0.05, 0, 0.05].forEach(function (lx, i) { var cab = new T.CatmullRomCurve3([new T.Vector3(lx, 0.06, 0.112), new T.Vector3(lx, 0.05, 0.16), new T.Vector3(lx * 0.6, 0.12 + i * 0.02, 0.2)]); EB.add(new T.Mesh(new T.TubeGeometry(cab, 8, 0.004, 6), M.dark)); });
    }
    /* splash pan + lap */
    var PX = GB.lapX, PZ = GB.lapZ, PR = 0.13, PB = DECK + 0.004, PH = 0.1, gap = 0.36;
    var wall = new T.Mesh(new T.CylinderGeometry(PR, PR - 0.006, PH, lite ? 18 : 56, 1, true, Math.PI / 2 + gap, Math.PI * 2 - gap * 2), M.pan); wall.position.set(PX, PB + PH / 2, PZ); g.add(wall);
    var low = new T.Mesh(new T.CylinderGeometry(PR, PR - 0.003, 0.03, 6, 1, true, Math.PI / 2 - gap, gap * 2), M.pan); low.position.set(PX, PB + 0.015, PZ); g.add(low);
    cyl(PR - 0.002, PR - 0.002, 0.004, M.pan, PX, PB + 0.002, PZ, g, lite ? 18 : 48);
    var splash = new T.Mesh(new T.CylinderGeometry(PR + 0.004, PR + 0.004, 0.075, lite ? 10 : 30, 1, true, Math.PI * 0.95, Math.PI * 0.75), M.pan); splash.position.set(PX, PB + PH + 0.032, PZ); g.add(splash);
    if (!lite) { var rim = new T.Mesh(new T.TorusGeometry(PR, 0.005, 6, 56, Math.PI * 2 - gap * 2), M.pan); rim.rotation.set(Math.PI / 2, 0, gap); rim.position.set(PX, PB + PH, PZ); g.add(rim); }
    cyl(0.028, 0.028, GB.lapTop - PB - 0.006, M.dark, PX, (PB + GB.lapTop - 0.006) / 2, PZ, g, 16);
    var lap = grp(PX, GB.lapTop - 0.003, PZ, g, 'lap'); P.lap = lap;
    cyl(GB.lapR, GB.lapR, 0.006, M.alu, 0, 0, 0, lap, lite ? 20 : 64);
    if (lite) box(0.09, 0.0008, 0.008, M.dark, 0.045, 0.0034, 0, lap);
    else { var lapTex = canvasTex(T, 256, 256, drawLap); var lt = new T.Mesh(new T.CircleGeometry(GB.lapR - 0.0005, 64), new T.MeshStandardMaterial({ map: lapTex, metalness: 0.75, roughness: 0.32 })); lt.rotation.x = -Math.PI / 2; lt.position.y = 0.0031; lap.add(lt); P.lapTopMat = lt.material; }
    cyl(0.016, 0.016, 0.004, M.steel, 0, 0.005, 0, lap, 20); cyl(0.009, 0.009, 0.009, M.steel, 0, 0.01, 0, lap, 6);
    /* Loc-Line coolant with orange nozzle + drips */
    var cp = [new T.Vector3(PX + 0.075, PB + PH + 0.005, PZ - 0.112), new T.Vector3(PX + 0.08, PB + PH + 0.07, PZ - 0.095), new T.Vector3(PX + 0.05, PB + PH + 0.1, PZ - 0.06), new T.Vector3(PX + 0.022, PB + PH + 0.075, PZ - 0.03), new T.Vector3(PX + 0.012, PB + PH + 0.04, PZ - 0.02)];
    var curve = new T.CatmullRomCurve3(cp);
    box(0.024, 0.02, 0.024, M.dark, cp[0].x, cp[0].y - 0.006, cp[0].z); if (!lite) { var lev = box(0.03, 0.004, 0.006, M.brass, cp[0].x + 0.018, cp[0].y - 0.002, cp[0].z + 0.006); lev.rotation.y = -0.5; }
    if (lite) g.add(new T.Mesh(new T.TubeGeometry(curve, 10, 0.0065, 6), M.locline));
    else for (var li = 0; li <= 18; li++) { var lp = curve.getPoint(li / 18), sp = new T.Mesh(new T.SphereGeometry(0.0085, 10, 8), M.locline); sp.position.copy(lp); g.add(sp); }
    var tip = curve.getPoint(1); cyl(0.0025, 0.0068, 0.024, M.orange, tip.x, tip.y - 0.013, tip.z, g, 10);
    P.nozzle = new T.Vector3(tip.x, tip.y - 0.026, tip.z);
    if (!lite) { P.drops = []; for (var di = 0; di < 4; di++) { var dr = new T.Mesh(new T.SphereGeometry(0.0022, 6, 5), M.water); dr.position.copy(P.nozzle); g.add(dr); P.drops.push(dr); } }
    /* gooseneck lamp from the front-left post */
    var lb = new T.Vector3(VX - VL / 2 + 0.03, DECK + 0.004, -0.11);   // the VEVOR's own lamp, back-left
    var lc = new T.CatmullRomCurve3([lb, new T.Vector3(lb.x - 0.005, DECK + 0.16, lb.z + 0.01), new T.Vector3(lb.x + 0.01, DECK + 0.26, lb.z + 0.06), new T.Vector3(lb.x + 0.05, DECK + 0.28, lb.z + 0.11), new T.Vector3(lb.x + 0.075, DECK + 0.235, lb.z + 0.15)]);
    cyl(0.014, 0.016, 0.014, M.steel, lb.x, DECK + 0.011, lb.z, g, 14);
    g.add(new T.Mesh(new T.TubeGeometry(lc, lite ? 6 : 32, 0.0045, lite ? 5 : 8), M.steel));
    var le = lc.getPoint(1), lamp = grp(le.x, le.y, le.z, g); lamp.lookAt(PX, GB.lapTop, PZ); lamp.userData.label = 'Lamp head';
    cyl(0.014, 0.012, 0.055, M.steel, 0, 0, 0.024, lamp, 16, 'z'); cyl(0.0145, 0.0145, 0.012, M.red, 0, 0, 0.004, lamp, 16, 'z'); cyl(0.011, 0.011, 0.002, M.lampFace, 0, 0, 0.048, lamp, 16, 'z');
    if (!lite && !opts.noLights) { var spot = new T.SpotLight(0xfff3dc, 1.3, 1.0, 0.65, 0.5); spot.position.copy(le); spot.target.position.set(PX, GB.lapTop, PZ); g.add(spot); spot.target.userData.lt = 1; g.add(spot.target); P.lampLight = spot; }
    /* X axis (centered in the frame): two guide rails on top under 2020 cross members, two spread wide on the
       deck; the top carriage is driven by a ball screw (BK12/BF12) from a stepper through a brass coupler.
       Column (from the printed parts): "the upper" bar with a bearing block at each end, two 8 mm vertical
       rods + the Y ball screw down the center, the J-shaped 8 mm mid platform, and the wide bottom plate. */
    var XZ = 0, TRZ = 0.09, BRZ = 0.1, VRZ = 0.05, scrZ = -0.06, cx = GB.colX;
    function rail(len, x, y, z) { return box(len, 0.008, 0.012, M.steel, x, y, z); }
    [-TRZ, TRZ].forEach(function (z) { box(2 * W2 - E, E, E, extH, 0, TOP, z); rail(2 * W2 - E - 0.01, 0, TOP - 0.014, z); });
    var bsY = TOP + 0.03;
    [-1, 1].forEach(function (sg) { box(E, E, 2 * D2 - E, extZ, sg * (W2 - 0.06), TOP + 0.02, 0); });   // cross members carrying the screw
    cyl(0.006, 0.006, 2 * W2 - 0.08, M.screw, -0.005, bsY, scrZ, g, 10, 'x');                     // X ball screw
    box(0.034, 0.03, 0.03, M.black, W2 - 0.06, bsY - 0.006, scrZ); box(0.03, 0.028, 0.026, M.black, -W2 + 0.06, bsY - 0.006, scrZ);   // BK12 / BF12
    cyl(0.0095, 0.0095, 0.026, M.brass, W2 - 0.026, bsY, scrZ, g, 16, 'x');                        // brass coupler
    nema(g, W2 + 0.008, bsY, scrZ, [0, 0, Math.PI / 2]).userData.label = 'X stepper motor';
    var fx0 = GB.lapX + PR + 0.02, fx1 = W2 - 0.012, fl = fx1 - fx0, fcx = (fx0 + fx1) / 2;
    [-BRZ, BRZ].forEach(function (z) { rail(fl, fcx, DECK + 0.008, z); box(0.012, 0.016, 0.02, M.accent, fx0 - 0.004, DECK + 0.01, z); box(0.012, 0.016, 0.02, M.accent, fx1, DECK + 0.01, z); });   // bottom rails, spread wide
    if (!lite) {
      limitSw('x', g, W2 - 0.075, TOP - 0.026, -TRZ + 0.016);   // X limit switch
      var tj = grp(W2 - 0.07, DECK + 0.004, D2 - 0.045, g); tj.userData.label = 'Transfer jig'; P.jig = tj; box(0.07, 0.022, 0.05, M.print, 0, 0.011, 0, tj); box(0.02, 0.03, 0.02, M.accent, -0.02, 0.037, 0, tj); cyl(0.009, 0.009, 0.012, M.orange, 0.024, 0.028, 0, tj, 12); cyl(0.0035, 0.0035, 0.045, M.steel, -0.02, 0.05, 0, tj, 8, 'x');   // transfer jig
    }
    var xCar = grp(GB.parkX, 0, XZ, g, 'xCar'); P.xCar = xCar;
    var rodTop = TOP - 0.034, rodBot = DECK + 0.03, rodLen = rodTop - rodBot, rodMid = (rodTop + rodBot) / 2;
    /* Column layout from the photos (top view, +x = away from the lap, +z = front): the two 8 mm rods sit
       on a diagonal — one at the back near the index box, one at the front of the platform — and the Y ball
       screw is at the back-right, with the Y stepper + brass coupler straight above it. */
    var RB = [0.052, -0.068], RF = [0.092, 0.072], SC = [0.132, -0.048];
    // the upper: a bar across the two top rails with a bearing block at each end, plus the plate the rods and Y motor hang from
    box(0.03, 0.016, 2 * TRZ + 0.02, M.accent, cx, TOP - 0.03, 0, xCar);
    [-TRZ, TRZ].forEach(function (z) { box(0.04, 0.04, 0.032, M.accent, cx, TOP - 0.03, z, xCar); box(0.03, 0.012, 0.022, M.steel, cx, TOP - 0.016, z, xCar); });
    box(0.115, 0.008, 0.18, M.print, 0.102, TOP - 0.042, 0, xCar);                               // upper plate under the bar
    box(0.026, 0.05, 0.02, M.accent, cx - 0.004, bsY - 0.022, scrZ, xCar); cyl(0.012, 0.012, 0.016, M.steel, cx - 0.004, bsY, scrZ, xCar, 16, 'x');   // ball-nut bracket on the X screw
    box(0.05, 0.03, 0.05, M.print, SC[0], TOP - 0.008, SC[1], xCar);                              // Y motor mount
    cyl(0.009, 0.009, 0.024, M.brass, SC[0], TOP - 0.058, SC[1], xCar, 16);                       // brass coupler
    nema(xCar, SC[0], TOP + 0.03, SC[1], [Math.PI, 0, 0]).userData.label = 'Y stepper motor';
    // the two 8 mm vertical rods and the ball screw
    [RB, RF].forEach(function (r) { cyl(0.004, 0.004, rodLen, M.steel, r[0], rodMid, r[1], xCar, 12); });
    cyl(0.006, 0.006, rodLen - 0.04, M.screw, SC[0], rodMid - 0.01, SC[1], xCar, 10);
    box(0.02, rodLen, 0.02, M.black, 0.19, rodMid, -0.03, xCar);                                 // 2020 spine just off the platform's right edge
    // the wide bottom plate on the two deck rails, BK12 holding the bottom of the ball screw, SK8 rod supports
    box(0.14, 0.01, 2 * BRZ + 0.04, M.accent, 0.1, DECK + 0.03, 0, xCar);
    [-BRZ, BRZ].forEach(function (z) { box(0.04, 0.03, 0.036, M.accent, cx, DECK + 0.02, z, xCar); box(0.03, 0.012, 0.022, M.steel, cx, DECK + 0.016, z, xCar); });
    box(0.034, 0.028, 0.03, M.black, SC[0], DECK + 0.05, SC[1], xCar);                            // BK12
    [RB, RF].forEach(function (r) { box(0.016, 0.022, 0.04, M.steel, r[0], DECK + 0.046, r[1], xCar); });   // SK8 rod supports
    if (!lite) { limitSw('y', xCar, RB[0] + 0.014, rodTop - 0.024, RB[1] - 0.014);   // Y limit switch
      var cab = new T.CatmullRomCurve3([new T.Vector3(cx + 0.03, TOP - 0.01, -0.08), new T.Vector3(cx + 0.06, TOP + 0.04, -0.02), new T.Vector3(cx + 0.05, TOP + 0.06, 0.05), new T.Vector3(cx + 0.02, TOP + 0.02, 0.09)]);
      xCar.add(new T.Mesh(new T.TubeGeometry(cab, 16, 0.006, 6), M.dark)); }
    /* Y carriage = the mid platform (from the photos): one flat black printed plate lying horizontal just
       above the angle stepper. Flanged LMK8 bearings sit on top at the two rods, the flanged ball nut at the
       back-right. It is J-shaped from above — a back strip, the big right-hand section with the rods and nut,
       and a front-left tongue over the angle motor — leaving an opening where the upright index box swings.
       The angle stepper hangs underneath pointing to the front, the planetary gearbox behind it, and the
       index box behind that; a short wall drops from the right edge and the purple Y-endstop flag rides on it. */
    var yCar = grp(0, GB.parkY, 0, xCar, 'yCar'); P.yCar = yCar;
    var PZ = GB.pivZ, armY = 0.03, pt = 0.008, pTop = armY + pt / 2;
    function plate(x0, x1, z0, z1) { return box(x1 - x0, pt, z1 - z0, M.print, (x0 + x1) / 2, armY, (z0 + z1) / 2, yCar); }
    plate(-0.065, 0.172, -0.095, -0.053);                 // back strip
    plate(0.037, 0.172, -0.053, 0.106);                   // right-hand section (rods + nut)
    plate(-0.065, 0.037, 0.048, 0.106);                   // front-left tongue over the angle motor
    if (!lite) box(0.002, pt + 0.001, 0.058, M.dark, 0.037, armY, 0.077, yCar);   // seam between the two printed pieces
    [RB, RF].forEach(function (r) { box(0.03, 0.005, 0.03, M.steel, r[0], pTop + 0.0025, r[1], yCar); cyl(0.0078, 0.0078, 0.03, M.steel, r[0], pTop + 0.02, r[1], yCar, 14);   // LMK8 flanged bearings
      if (!lite) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { cyl(0.0022, 0.0022, 0.002, M.dark, r[0] + s[0] * 0.011, pTop + 0.006, r[1] + s[1] * 0.011, yCar, 6); }); });
    cyl(0.024, 0.024, 0.008, M.steel, SC[0], pTop + 0.004, SC[1], yCar, 24); cyl(0.0115, 0.0115, 0.026, M.steel, SC[0], pTop + 0.021, SC[1], yCar, 18);   // flanged ball nut
    box(0.006, 0.046, 0.19, M.print, 0.169, armY - 0.026, 0.005, yCar);                           // right side wall
    box(0.004, 0.09, 0.03, M.accent, 0.175, armY - 0.005, -0.065, yCar);                           // purple Y-endstop flag
    box(0.06, 0.052, 0.006, M.print, 0, armY - 0.03, PZ + 0.093, yCar);                           // motor plate under the tongue
    if (!lite) {
      [[0.06, -0.074], [0.1, -0.074], [0.14, 0.02], [0.14, 0.05], [0.07, 0.02], [-0.03, 0.08], [0.005, 0.068]].forEach(function (q, i) { box(i % 2 ? 0.022 : 0.006, 0.0012, i % 2 ? 0.006 : 0.022, M.black, q[0], pTop + 0.0006, q[1], yCar); });   // slotted holes
      box(0.004, 0.026, 0.03, M.print, 0.046, pTop + 0.013, -0.018, yCar); cyl(0.009, 0.009, 0.01, M.print, 0.04, pTop + 0.016, -0.018, yCar, 16, 'x'); cyl(0.003, 0.003, 0.012, M.steel, 0.046, pTop + 0.016, -0.018, yCar, 8, 'x');   // thumb-screw tab
      box(0.016, 0.002, 0.022, M.blueAno, 0.07, pTop + 0.003, -0.035, yCar); box(0.008, 0.008, 0.006, M.label, 0.07, pTop + 0.008, -0.04, yCar);   // limit-switch board
    }
    cyl(0.011, 0.011, 0.012, M.blueAno, 0, 0, PZ + 0.054, yCar, 16, 'z');                          // blue coupler
    cyl(0.02, 0.02, 0.03, M.alu, 0, 0, PZ + 0.075, yCar, 24, 'z'); cyl(0.022, 0.022, 0.004, M.dark, 0, 0, PZ + 0.091, yCar, 24, 'z');   // planetary gearbox
    nema(yCar, 0, 0, PZ + 0.113, [-Math.PI / 2, 0, 0], M.alu).userData.label = 'Angle stepper motor';
    /* pivot (P axis): the black index box (index stepper inside), dial and collet on its lap-side face */
    var pivot = grp(0, 0, PZ, yCar, 'pivot'); P.pivot = pivot;
    box(0.05, 0.068, 0.095, M.print, -0.013, 0.004, 0, pivot);                                     // index box (wide side faces the gearbox)
    cyl(0.008, 0.008, 0.008, M.steel, 0, 0, 0.051, pivot, 10, 'z');
    if (!lite) { [[0.032, 0.04], [-0.024, 0.04], [0.032, -0.04], [-0.024, -0.04]].forEach(function (q) { cyl(0.0022, 0.0022, 0.002, M.steel, -0.0385, q[0], q[1], pivot, 6, 'x'); }); }   // face screws
    cyl(0.016, 0.016, 0.006, M.blueAno, -0.038, 0, 0, pivot, 20, 'x');
    box(0.006, 0.012, 0.006, M.accent, -0.036, 0.038, 0, pivot); box(0.003, 0.006, 0.002, M.red, -0.0395, 0.0315, 0, pivot);   // 96-tooth pointer
    if (!lite) { limitSw('angle', pivot, -0.01, 0.045, -0.035); limitSw('index', pivot, -0.03, -0.036, 0.03); }   // angle (P) switch; index-set switch by the gear
    /* index (spindle): 96-step dial, ER collet, dop and stone */
    var index = grp(-0.041, 0, 0, pivot, 'index'); P.index = index;
    var dialM = lite ? M.label : new T.MeshStandardMaterial({ map: canvasTex(T, 256, 256, drawDial), roughness: 0.6 }); dialM.userData.avg = 0xeeeeee;
    cyl(0.033, 0.033, 0.003, dialM, 0, 0, 0, index, 48, 'x');
    if (!lite) { cyl(0.03, 0.03, 0.005, M.print, 0.0045, 0, 0, index, 48, 'x'); for (var ti = 0; ti < 96; ti++) { var ta = ti / 96 * Math.PI * 2, tt = box(0.005, 0.0022, 0.0016, M.print, 0.0045, Math.cos(ta) * 0.031, Math.sin(ta) * 0.031, index); tt.rotation.x = ta; } }
    cyl(0.01, 0.01, 0.014, M.steel, -0.009, 0, 0, index, 16, 'x');
    cyl(0.012, 0.012, 0.012, M.dark, -0.022, 0, 0, index, 8, 'x'); cyl(0.0075, 0.0075, 0.002, M.brass, -0.029, 0, 0, index, 12, 'x');
    P.dopParts = [cyl(0.0028, 0.0028, 0.042, M.steel, -0.05, 0, 0, index, 10, 'x'), cyl(0.0045, 0.0035, 0.004, M.brass, -0.073, 0, 0, index, 10, 'x')];   // the dop (travels with the stone at the transfer)
    var stoneM = new T.MeshStandardMaterial({ color: opts.stoneColor || 0x6fb3e8, metalness: 0.15, roughness: 0.08, transparent: true, opacity: 0.88, emissive: 0x0a1a2a, flatShading: true });
    var stone = grp(-0.075, 0, 0, index); P.stone = stone;
    function buildStone(sides, sx, rough) {
      while (stone.children.length) stone.remove(stone.children[0]);
      if (rough) { var rg = new T.IcosahedronGeometry(0.0105, 0), pa = rg.attributes ? rg.attributes.position : null; if (pa) { for (var i = 0; i < pa.count; i++) { var hk = Math.abs(Math.round(pa.getX(i) * 9e3) * 73856093 ^ Math.round(pa.getY(i) * 9e3) * 19349663 ^ Math.round(pa.getZ(i) * 9e3) * 83492791), f = 0.78 + (hk % 97) / 97 * 0.45; pa.setXYZ(i, pa.getX(i) * f, pa.getY(i) * f, pa.getZ(i) * f); } rg.computeVertexNormals(); } var rm = new T.Mesh(rg, stoneM); rm.position.x = -0.008; stone.add(rm); return; }
      var cr = new T.Mesh(new T.CylinderGeometry(GB.girdleR, GB.girdleR * 0.8, 0.003, sides), stoneM); cr.rotation.z = Math.PI / 2; cr.position.x = -0.0015; cr.scale.set(1, 1, sx); stone.add(cr);
      var gd = new T.Mesh(new T.CylinderGeometry(GB.girdleR, GB.girdleR, 0.0008, sides), stoneM); gd.rotation.z = Math.PI / 2; gd.position.x = -0.0034; gd.scale.set(1, 1, sx); stone.add(gd);
      var pv = new T.Mesh(new T.CylinderGeometry(0, GB.girdleR, 0.008, sides), stoneM); pv.rotation.z = Math.PI / 2; pv.position.x = -0.0078; pv.scale.set(1, 1, sx); stone.add(pv);
    }
    var SIDES = { triangle: 3, 'cushion-triangle': 3, 'cut-corner-triangle': 6, square: 4, 'square-emerald': 8, emerald: 8, rectangle: 4, 'square-antique-cushion': 12, 'antique-cushion': 12, 'old-mine': 12, pentagon: 5, 'tapered-pentagon': 5, hexagon: 6, 'long-hexagon': 6, heptagon: 7, octagon: 8, 'long-octagon': 8, nonagon: 9, decagon: 10, undecagon: 11, dodecagon: 12, kite: 4, lozenge: 4, rhomboid: 4, trapeze: 4, keystone: 4, shield: 5, coffin: 6, barrel: 8, star: 10 };
    var STRETCH = { emerald: 1.4, rectangle: 1.45, 'antique-cushion': 1.35, oval: 1.35, pear: 1.5, navette: 1.9, 'navette-oval': 1.6, 'long-hexagon': 1.5, 'long-octagon': 1.5, lozenge: 1.6, kite: 1.3, barrel: 1.4, coffin: 1.5 };
    P._shape = 'round';
    /* ── Full model: the stone is carved for real. It is a convex solid and the spinning lap grinds away whatever
       reaches below its surface, so the rough becomes a round preform (90°), then a pavilion cone, then the
       facets appear one by one as they are cut; at the transfer it is turned end-for-end onto the crown side.
       Because the lap removes anything below it, the stone can never sit inside the wheel. ── */
    var CV = { bite: 0.00002, faces: null, flip: 0, mesh: null, carved: false, dirty: false, last: 0, crownA: 35 };
    function cvCube(x0, x1, h) { var v = [[x0, -h, -h], [x1, -h, -h], [x1, h, -h], [x0, h, -h], [x0, -h, h], [x1, -h, h], [x1, h, h], [x0, h, h]];
      return [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]].map(function (f) { return f.map(function (i) { return v[i].slice(); }); }); }
    function cvClip(F, n, d) {   // keep n·p <= d
      var out = [], cap = [], E = 1e-10;
      for (var fi = 0; fi < F.length; fi++) {
        var f = F[fi], res = [], m = f.length;
        for (var i = 0; i < m; i++) {
          var A = f[i], B = f[(i + 1) % m], da = A[0] * n[0] + A[1] * n[1] + A[2] * n[2] - d, db = B[0] * n[0] + B[1] * n[1] + B[2] * n[2] - d;
          if (da <= E) res.push(A);
          if (Math.abs(da) <= E) cap.push(A);
          else if ((da < 0 && db > E) || (da > 0 && db < -E)) { var t = da / (da - db), Q = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; res.push(Q); cap.push(Q); }
        }
        if (res.length >= 3) out.push(res);
      }
      var C = []; cap.forEach(function (p) { if (!C.some(function (q) { return (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) + (p[2] - q[2]) * (p[2] - q[2]) < 1e-14; })) C.push(p); });
      if (C.length >= 3) {
        var cx = 0, cy = 0, cz = 0; C.forEach(function (p) { cx += p[0]; cy += p[1]; cz += p[2]; }); cx /= C.length; cy /= C.length; cz /= C.length;
        var u = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], k = u[0] * n[0] + u[1] * n[1] + u[2] * n[2]; u = [u[0] - k * n[0], u[1] - k * n[1], u[2] - k * n[2]]; var ul = Math.hypot(u[0], u[1], u[2]); u = [u[0] / ul, u[1] / ul, u[2] / ul];
        var vv = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
        C.sort(function (p, q) { var px = p[0] - cx, py = p[1] - cy, pz = p[2] - cz, qx = q[0] - cx, qy = q[1] - cy, qz = q[2] - cz;
          return Math.atan2(px * vv[0] + py * vv[1] + pz * vv[2], px * u[0] + py * u[1] + pz * u[2]) - Math.atan2(qx * vv[0] + qy * vv[1] + qz * vv[2], qx * u[0] + qy * u[1] + qz * u[2]); });
        out.push(C);
      }
      return out;
    }
    function cvMesh() {
      var pos = [], nor = [];
      CV.faces.forEach(function (f) { if (f.length < 3) return; var a = f[0], nx = 0, ny = 0, nz = 0;
        for (var i = 1; i < f.length - 1; i++) { var b = f[i], c = f[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; nx += uy * vz - uz * vy; ny += uz * vx - ux * vz; nz += ux * vy - uy * vx; }
        var l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        for (var j = 1; j < f.length - 1; j++) [a, f[j], f[j + 1]].forEach(function (p) { pos.push(p[0], p[1], p[2]); nor.push(nx, ny, nz); }); });
      var g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g2.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      if (CV.mesh.geometry) CV.mesh.geometry.dispose(); CV.mesh.geometry = g2; CV.dirty = false; CV.last = performance.now();
    }
    function cvRough() {   // an irregular rough: a block chipped by random planes, a little larger than the finished stone all round
      var F = cvCube(-0.0195, 0.0012, 0.0125), c = [-0.0092, 0, 0];
      for (var k = 0; k < 18; k++) { var u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, sq = Math.sqrt(1 - u * u), n = [sq * Math.cos(th), sq * Math.sin(th), u];
        F = cvClip(F, n, n[0] * c[0] + n[1] * c[1] + n[2] * c[2] + 0.0098 + Math.random() * 0.0028); }
      CV.faces = F; CV.carved = false; cvMesh();
    }
    function cvTransfer() {   // turn the stone end-for-end onto the crown dop: the pavilion goes into the dop, the crown side faces out
      var V = []; CV.faces.forEach(function (f) { f.forEach(function (p) { V.push(p); }); });
      var rmax = 0; V.forEach(function (p) { rmax = Math.max(rmax, Math.hypot(p[1], p[2])); });
      var xpg = 0; V.forEach(function (p) { if (Math.hypot(p[1], p[2]) >= rmax * 0.97) xpg = Math.min(xpg, p[0]); });
      var xG = -(LG - 0.116), sh = xG + 0.0003 + xpg;   // the old girdle edge lands just past the girdle plane, so the crown facets meet it
      CV.faces = CV.faces.map(function (f) { return f.map(function (p) { return [-p[0] + sh, -p[1], p[2]]; }); }); CV.lastSh = sh; cvMesh();
    }
    var _lw = new T.Vector3(), _sw = new T.Vector3();
    P.carve = function (s) {
      if (lite || !CV.faces) return;
      if ((s.flip ? 1 : 0) !== CV.flip) { CV.flip = s.flip ? 1 : 0; if (CV.carved) cvTransfer(); }
      if (s.lap) {
        stone.updateWorldMatrix(true, false); P.lap.getWorldPosition(_lw); stone.getWorldPosition(_sw);
        if (Math.hypot(_sw.x - _lw.x, _sw.z - _lw.z) < GB.lapR + 0.03) {
          var e = stone.matrixWorld.elements, n = [-e[1], -e[5], -e[9]], d = e[13] - (_lw.y + 0.003);
          // the index spins while rounding: grind at every in-between turn of the stone (snapped to the 96 index
          // positions so the round stays light), not just at this frame's position
          var dS = CV.spin == null ? 0 : s.spin - CV.spin, NB = 96, step = Math.PI * 2 / NB, rho = Math.hypot(n[1], n[2]), th0 = Math.atan2(n[2], n[1]), bins = {};
          if (Math.abs(dS) < 1e-6 || rho < 1e-6) bins.x = n;
          else { var full = Math.abs(dS) >= Math.PI * 2, cnt = full ? NB : Math.ceil(Math.abs(dS) / step) + 1;
            for (var j = 0; j < cnt; j++) { var th = full ? j * step : th0 + dS * j / Math.max(1, cnt - 1), q = Math.round(th / step); bins[q] = [n[0], rho * Math.cos(q * step), rho * Math.sin(q * step)]; } }
          Object.keys(bins).forEach(function (kk) { var nn = bins[kk], m2 = -1;
            CV.faces.forEach(function (f) { f.forEach(function (p) { var q = p[0] * nn[0] + p[1] * nn[1] + p[2] * nn[2] - d; if (q > m2) m2 = q; }); });
            if (m2 > 3e-6) { var dd = d + Math.max(0, m2 - CV.bite);   // grind a little at a time (~1 mm/s) — never the whole preform in one turn
              CV.faces = cvClip(CV.faces, nn, dd); CV.carved = true; CV.dirty = true; } });
        }
      }
      CV.spin = s.spin;
      if (CV.dirty && performance.now() - CV.last > 40) cvMesh();
    };
    P._cv = CV; P.setCrownAngle = function (a) { if (a > 5 && a < 60) CV.crownA = a; };
    if (!lite) { CV.mesh = new T.Mesh(new T.BufferGeometry(), stoneM); stone.add(CV.mesh); cvRough(); }
    P.setStone = function (st) { st = st || {}; if (st.shape) P._shape = st.shape;
      if (!lite) { if (st.rough && (CV.carved || st.fresh)) { CV.flip = 0; cvRough(); } }
      else { var key = P._shape + '|' + !!st.rough; if (key !== P._stoneKey) { P._stoneKey = key; buildStone(SIDES[P._shape] || 16, STRETCH[P._shape] || 1, !!st.rough); } }
      stoneM.roughness = st.rough ? 0.85 : st.polished ? 0.04 : 0.55; stoneM.opacity = st.rough ? 0.97 : st.polished ? 0.86 : 0.93; stoneM.needsUpdate = true; };
    P.setStone({ shape: 'round', polished: true });
    P.setStoneColor = function (rgb) { if (!rgb) { stoneM.color.setHex(opts.stoneColor || 0x6fb3e8); return; } stoneM.color.setRGB(rgb[0], rgb[1], rgb[2]); stoneM.needsUpdate = true; };
    /* live screen helpers (full model only) */
    P.setLcd = function (lines) { if (!lcdTex) return; var key = (lines || []).join('|'); if (key === P._lcdKey) return; P._lcdKey = key; var u = lcdTex.userData; drawLcd(u.x, u.c.width, u.c.height, lines); lcdTex.needsUpdate = true; };
    P.setTodo = function (rows, active) { if (!nxTex) return; var key = (rows || []).join('|') + active; if (key === P._nxKey) return; P._nxKey = key; var u = nxTex.userData; drawNextion(u.x, u.c.width, u.c.height, rows, active); nxTex.needsUpdate = true; };
    P.setNight = function (on) { M.pan.emissive.setHex(on ? 0x4a1590 : 0x000000); if (P.glowPlane) P.glowPlane.material.opacity = on ? 1 : 0.55; if (P.glowLight) P.glowLight.intensity = on ? 1.4 : 0.5; };
    (function () {   // names shown in the admin editor (labels only — structure unchanged so saved layouts keep their keys)
      var Lb = function (o, t) { if (o && !o.userData.label) o.userData.label = t; };
      Lb(P.xCar, 'X carriage (moves left/right)'); Lb(P.yCar, 'Y mid platform (moves up/down)'); Lb(P.pivot, 'Angle pivot / index box'); Lb(P.index, 'Index spindle, dial, collet & dop');
      Lb(P.lap, 'Lap (grinding wheel)'); Lb(P.stone, 'Stone'); Lb(P.jig, 'Transfer jig'); if (P.screenFace) Lb(P.screenFace, 'Touch screen display');
    })();
    P._T = T; g.userData.parts = P;
    return g;
  }
  // Collapse a lite model into a few vertex-colored meshes per moving part (≈6–9 draw calls per Gem Bot).
  function mergeGeos(T, list) {
    var n = 0; list.forEach(function (e) { n += e.g.attributes.position.count; });
    var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), o = 0;
    list.forEach(function (e) { var p = e.g.attributes.position, q = e.g.attributes.normal; pos.set(p.array, o * 3); if (q) nor.set(q.array, o * 3); for (var i = 0; i < p.count; i++) { col[(o + i) * 3] = e.c.r; col[(o + i) * 3 + 1] = e.c.g; col[(o + i) * 3 + 2] = e.c.b; } o += p.count; e.g.dispose(); });
    var gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(pos, 3)); gg.setAttribute('normal', new T.BufferAttribute(nor, 3)); gg.setAttribute('color', new T.BufferAttribute(col, 3)); gg.computeBoundingSphere(); return gg;
  }
  function bake(T, root) {
    root.updateMatrixWorld(true);
    var stdM = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.42, side: T.DoubleSide }), basicM = new T.MeshBasicMaterial({ vertexColors: true });
    function colorOf(m) { return new T.Color(m.userData && m.userData.avg != null ? m.userData.avg : m.color ? m.color.getHex() : 0xffffff); }
    function bakeNode(node) {
      var out = new T.Group(); out.name = node.name; out.userData.keep = !!node.userData.keep; out.position.copy(node.position); out.quaternion.copy(node.quaternion); out.scale.copy(node.scale);
      var inv = new T.Matrix4().copy(node.matrixWorld).invert(), B = { s: [], b: [], t: [] };
      (function walk(o) { o.children.forEach(function (c) {
        if (c.userData.keep) { var bn = bakeNode(c); new T.Matrix4().multiplyMatrices(inv, c.matrixWorld).decompose(bn.position, bn.quaternion, bn.scale); out.add(bn); return; }
        if (c.isMesh) { var g0 = c.geometry.isBufferGeometry ? c.geometry : new T.BufferGeometry().fromGeometry(c.geometry), gm = g0.index ? g0.toNonIndexed() : g0.clone(); gm.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, c.matrixWorld)); var m = c.material; (m.transparent ? B.t : m.isMeshBasicMaterial ? B.b : B.s).push({ g: gm, c: colorOf(m), m: m }); }
        walk(c); }); })(node);
      if (B.s.length) out.add(new T.Mesh(mergeGeos(T, B.s), stdM));
      if (B.b.length) out.add(new T.Mesh(mergeGeos(T, B.b), basicM));
      if (B.t.length) out.add(new T.Mesh(mergeGeos(T, B.t), B.t[0].m));
      return out;
    }
    var res = bakeNode(root); res.position.set(0, 0, 0); res.quaternion.identity(); res.scale.set(1, 1, 1); return res;
  }
  var _lite = null;
  function buildLite(T) { if (!_lite) _lite = bake(T, buildModel(T, { lite: true, noLights: true })); return _lite.clone(); }
  function liteParts(o) { var P = {}; ['lap', 'xCar', 'yCar', 'pivot', 'index'].forEach(function (n) { P[n] = o.getObjectByName(n); }); o.userData.parts = P; return P; }

  /* ── Motion engine — mirrors the real machine: ONE axis moves at a time, in straight linear moves,
       in the order the firmware (settingsHome, preformGRound, closeTo) and the Nextion cut loop run them.
       Units: meters / degrees / index teeth (1–96). Speeds are the real machine's (1× = real time). ── */
  var MOT = { xHome: 0.16, yHome: 0.476, rc: 0.06, lift: 0.0009, off: 0.0108, travel: 0.00144, step: 0.000018,   // 1 X/Y step = 0.018 mm (manual)
    vx: 0.008, vxSwipe: 0.0005, vy: 0.004, vyJog: 0.002, va: 6, vi: 8 };
  // where the stone meets the lap for a given facet angle (90° = dop level/girdle, 0° = dop vertical/table)
  /* how far from the pivot the lap plane meets the stone's axis at angle a: every facet is cut until it reaches the
     girdle (radius girdleR, a fixed distance out), so steeper facets meet the axis further out; the table is cut
     a quarter of the girdle radius above the girdle */
  var LG = 0.127 - 0.009 * Math.tan(41 * Math.PI / 180);
  function reach(a) { return a < 0.5 ? LG + GB.girdleR * 0.25 : LG + GB.girdleR * 0.975 * Math.tan(Math.min(a, 86) * D2R); }   // facets cut just inside the round girdle so they meet each other
  function contact(a, stock) {
    if (stock) { var c0 = contact(a); return { x: c0.x + (a >= 89.5 ? 0 : stock * 0.7), y: c0.y + stock }; }
    if (a >= 89.5) return { x: GB.lapX + MOT.rc + GB.girdleOut, y: GB.lapTop + GB.girdleR };
    var r = (90 - a) * D2R, L = reach(a); return { x: GB.lapX + MOT.rc + L * Math.cos(r), y: GB.lapTop + L * Math.sin(r) + 0.0004 };
  }
  var GRIT = { g600: { name: '600 grit lap', swipes: 8, tint: 0xffffff }, g1200: { name: '1200 grit lap', swipes: 4, tint: 0xdfe6ee }, g3000: { name: '3000 grit lap', swipes: 2, tint: 0xeef2f6 }, pol: { name: 'polishing copper lap', swipes: 7, tint: 0xc0703a, oil: true } };
  /* transfer-jig animation: before half-way the dop + stone travel from the collet to the jig; at half-way the stone is
     turned end-for-end (the carved solid flips at the same moment, so it doesn't jump) and rides back crown side out */
  var _xm = {};
  function xferPose(P, s) {
    var T = P.stone.position.constructor, M4 = P.index.matrixWorld.constructor, Q = P.stone.quaternion.constructor;
    if (!_xm.m) _xm = { m: new M4(), a: new M4(), b: new M4(), inv: new M4(), p: new T(), q: new Q(), sc: new T(1, 1, 1), p2: new T(), q2: new Q(), j: new T() };
    var X = _xm, dops = P.dopParts || [];
    if (!(s.xf > 0)) { if (P._xfOn) { P._xfOn = false; P.stone.position.set(-0.075, 0, 0); P.stone.quaternion.set(0, 0, 0, 1); dops.forEach(function (o, i) { o.position.set(i ? -0.073 : -0.05, 0, 0); o.rotation.set(0, 0, Math.PI / 2); }); } return; }
    P._xfOn = true; P.index.updateWorldMatrix(true, false); P.jig.updateWorldMatrix(true, false);
    var rest = X.a.copy(P.index.matrixWorld).multiply(X.b.makeTranslation(-0.075, 0, 0)), restP = new T().setFromMatrixPosition(rest), restQ = new Q().setFromRotationMatrix(rest);
    P.jig.getWorldPosition(X.j); X.j.y += 0.052; X.j.x += 0.02;
    var f = s.xf, ez = function (u) { return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; }, u = f < 0.5 ? ez(f / 0.5) : ez((f - 0.5) / 0.5), lift = Math.sin(Math.PI * u) * 0.09;
    var carry = function (pos, quat) {   // dop + stone frame in the world
      X.inv.copy(P.index.matrixWorld).invert();
      dops.forEach(function (o, i) { var off = i ? 0.002 : 0.025; X.m.compose(pos, quat, X.sc).multiply(X.b.makeTranslation(off, 0, 0)).multiply(new M4().makeRotationZ(Math.PI / 2)); X.m.premultiply(X.inv); X.m.decompose(o.position, o.quaternion, X.p2); });
    };
    var pos = new T(), quat = new Q();
    if (f < 0.5) { pos.lerpVectors(restP, X.j, u); pos.y += lift; quat.copy(restQ); carry(pos, quat); X.m.compose(pos, quat, X.sc); }
    else {
      pos.lerpVectors(X.j, restP, u); pos.y += lift; quat.copy(restQ); carry(pos, quat);
      var sh = (P._cv && P._cv.lastSh) || 0, flipM = new M4().makeTranslation(sh, 0, 0).multiply(new M4().makeRotationZ(Math.PI));   // undo the carved solid's flip so it doesn't jump
      var start = new M4().compose(X.j, restQ, X.sc).multiply(flipM), sp = new T(), sq = new Q(), ss = new T(); start.decompose(sp, sq, ss);
      quat.copy(sq).slerp(restQ, u); var sp2 = new T().lerpVectors(sp, restP, u); sp2.y += lift; X.m.compose(sp2, quat, X.sc);
    }
    X.m.premultiply(X.inv.copy(P.index.matrixWorld).invert()); X.m.decompose(P.stone.position, P.stone.quaternion, X.p2);
  }
  function Motion(P) { this.P = P; this.q = []; this.jq = []; this.cur = null; this.jcur = null; this.speed = 1; this.done = 0; this.total = 0; this.L = {};
    this.s = { x: MOT.xHome, y: MOT.yHome, a: 90, i: 96, spin: 0, flip: 0, lap: false, grit: 'g600', stock: 0 }; }
  Motion.prototype.on = function (k, f) { this.L[k] = f; return this; };
  Motion.prototype.emit = function (k, v) { if (this.L[k]) this.L[k](v); };
  Motion.prototype.push = function (c) { this.q = this.q.concat(c); this.total += c.length; return this; };
  Motion.prototype.clear = function () { this.q = []; this.jq = []; this.cur = this.jcur = null; this.done = this.total = 0; if (this.prompt) { this.prompt = null; this.emit('prompt', null); } };
  Motion.prototype.busy = function () { return !!(this.cur || this.q.length); };
  Motion.prototype.jog = function (c) { this.jq = this.jq.concat(c); };
  Motion.prototype.resolve = function () { if (this.prompt) this.prompt.done = true; };
  Motion.prototype._move = function (c, dt) {   // advance one linear move; returns leftover time
    var s = this.s;
    if (c.t === 'wait') { c._t = (c._t || 0) + dt; return c._t >= c.s ? (c._t - c.s) : -1; }
    if (c.t === 'xfer') {   // the transfer jig: the dop & stone go to the jig, the stone is re-dopped end-for-end, and comes back crown side out
      c._t = (c._t || 0) + dt; s.xf = Math.min(1, c._t / c.dur);
      if (s.xf >= 0.5 && !c._fl) { c._fl = true; s.flip = c.to != null ? c.to : (s.flip ? 0 : 1); }
      if (c._t >= c.dur) { s.xf = 0; return c._t - c.dur; } return -1;
    }
    if (c.t === 'round') {   // girdle/pavilion rounding: index spins while Y steps down in small steps (preformGRound)
      if (c.y0 == null) c.y0 = s.y; c._t = c._t || 0; var use = Math.min(dt, c.dur - c._t); c._t += use; s.spin += use * c.rps * Math.PI * 2;
      var f = c._t / c.dur, n = c.steps || 60, q = Math.floor(f * n) / n; s.y = c.y0 - c.drop * q; if (c.s0 == null) c.s0 = s.stock; s.stock = Math.max(0, c.s0 - c.drop * q); this.emit('round', { f: f, c: c });
      return c._t >= c.dur ? dt - use : -1;
    }
    var key = c.t === 'x' ? 'x' : c.t === 'y' ? 'y' : c.t === 'a' ? 'a' : 'i';
    if (c.to == null) c.to = s[key] + (c.by || 0);
    var v = c.v || (key === 'x' ? MOT.vx : key === 'y' ? MOT.vy : key === 'a' ? MOT.va : MOT.vi), dist = c.to - s[key], need = Math.abs(dist) / v;
    if (c.spin) s.spin += Math.min(dt, need) * c.spin * Math.PI * 2;
    if (need <= dt) { s[key] = c.to; return dt - need; }
    s[key] += (dist > 0 ? 1 : -1) * v * dt; return -1;
  };
  Motion.prototype.update = function (ms) {
    var dt = ms / 1000 * this.speed, g = 0;
    while (g++ < 400) {
      if (this.prompt) {   // waiting for the operator — only their jog moves run
        if (this.prompt.done) { this.prompt = null; this.emit('prompt', null); this.cur = null; this.done++; continue; }
        if (!this.jcur && this.jq.length) this.jcur = this.jq.shift();
        if (!this.jcur) break;
        var jc = this.jcur, jl = this._move(jc, ms / 1000 * Math.max(1, this.speed / 4)); if (jl < 0) break; this.jcur = null; if (jc.then) jc.then(); continue;
      }
      if (!this.cur) { if (!this.q.length) break; this.cur = this.q.shift(); }
      var c = this.cur;
      if (c.t === 'prompt') { c.done = false; this.prompt = c; this.emit('prompt', c); continue; }
      if (c.t === 'lcd') { this.emit('lcd', c.l); this.cur = null; this.done++; continue; }
      if (c.t === 'todo') { this.emit('todo', c.r); this.cur = null; this.done++; continue; }
      if (c.t === 'lap') { this.s.lap = c.on; if (c.grit) this.s.grit = c.grit; this.emit('lap', this.s); this.cur = null; this.done++; continue; }
      if (c.t === 'stone') { this.emit('stone', c.st); this.cur = null; this.done++; continue; }
      if (c.t === 'set') { for (var k in c.v) this.s[k] = c.v[k]; this.cur = null; this.done++; continue; }
      if (c.t === 'fn') { c.f(this); this.cur = null; this.done++; continue; }
      if (c.t === 'a' && !c._clear) {   // before any angle change over the lap, lift Y so the stone's tip clears the wheel through the whole swing
        c._clear = true; var s0 = this.s, a1 = c.to != null ? c.to : s0.a + (c.by || 0), need = -1;
        var sw = []; for (var k = 0; k <= 24; k++) sw.push(s0.a + (a1 - s0.a) * k / 24); sw.forEach(function (aa) { var rr = (90 - Math.min(89.99, aa)) * D2R, tipX = s0.x - (aa >= 89.5 ? GB.girdleOut : GB.stoneOut * Math.cos(rr));
          if (Math.abs(tipX - GB.lapX) < GB.lapR + 0.012) need = Math.max(need, contact(aa, s0.stock).y + 0.0025); });
        if (need > s0.y) { this.q.unshift(c); this.cur = { t: 'y', to: need, v: MOT.vy }; this.total++; continue; }
      }
      if (dt <= 0) break;
      var left = this._move(c, dt); if (left < 0) { dt = 0; break; } dt = left; this.cur = null; this.done++;
    }
    this.apply(ms);
  };
  Motion.prototype.apply = function (ms) {
    var P = this.P, s = this.s; if (!P || !P.xCar) return;
    P.xCar.position.x = s.x; P.yCar.position.y = s.y; P.pivot.rotation.z = (90 - s.a) * D2R;
    P.index.rotation.x = -((s.i % 96) / 96) * Math.PI * 2 + s.spin + (s.flip ? Math.PI : 0);
    if (s.lap) P.lap.rotation.y -= 0.5 * (ms || 16) / 16;
    var oil = !!(GRIT[s.grit] && GRIT[s.grit].oil);   // polishing: copper lap is oiled with diamond paste, no water drip
    if (P.lap && P._oilMesh === undefined) { try { P._oilMesh = null; var Tm = P._T; if (Tm) { var om = new Tm.Mesh(new Tm.RingGeometry(GB.lapR * 0.25, GB.lapR * 0.95, 48), new Tm.MeshStandardMaterial({ color: 0x8a5a14, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.3 })); om.rotation.x = -Math.PI / 2; om.position.y = GB.lapTop - P.lap.position.y + 0.0006; om.visible = false; P.lap.add(om); P._oilMesh = om; } } catch (_) { P._oilMesh = null; } }
    if (P._oilMesh) P._oilMesh.visible = s.lap && oil;
    if (P.drops) { var ny = P.nozzle.y, fall = ny - GB.lapTop, t = performance.now(); P.drops.forEach(function (dr, i) { dr.visible = s.lap && !oil; if (s.lap) dr.position.y = ny - ((t / 650 + i / 4) % 1) * fall; }); }
    if (P.stone && P.lite) P.stone.scale.setScalar(1 + s.stock / GB.girdleR);
    if (P.stone && P.jig && !P.lite) xferPose(P, s);
    if (P.lapTopMat && this._grit !== s.grit) { this._grit = s.grit; P.lapTopMat.color.setHex((GRIT[s.grit] || GRIT.g600).tint); }
  };
  Motion.prototype.atContact = function () { var c = contact(this.s.a, this.s.stock); return Math.abs(this.s.x - c.x) < 0.005 && Math.abs(this.s.y - c.y) < 0.0012; };

  /* sequences, straight from the code on the machine */
  function L4(a, b, c, d) { return { t: 'lcd', l: [a || '', b || '', c || '', d || ''] }; }
  function T4(a, b, c, d) { return { t: 'todo', r: [a || '', b || '', c || '', d || ''] }; }
  function seqHome() {   // settingsHome(): Y up to its switch (back off 100 µsteps) → X right to its switch (back off 50) → P to the 90° switch
    return [L4('', 'Homing Y'), T4('HOMING'), { t: 'y', to: MOT.yHome + 0.0025 }, L4('', 'Home Y Set'), { t: 'y', to: MOT.yHome, v: 0.002 },
      L4('', 'Homing X'), { t: 'x', to: MOT.xHome + 0.0025 }, L4('', 'Home X Set'), { t: 'x', to: MOT.xHome, v: 0.004 },
      L4('P Axis Check'), L4('Setting Home', 'Homing P Angle'), { t: 'a', to: 88 }, { t: 'a', to: 90, v: 4 }, L4('', 'Home P Angle Set to 90')];
  }
  function seqCloseTo(a) { var c = contact(a); return [L4('Close to wheel'), { t: 'x', to: c.x + 0.03 }, { t: 'y', to: c.y + 0.02 }]; }   // closeTo(): X first, then Y
  function touch(text, a, btn) { return { t: 'prompt', kind: 'touch', text: text, a: a, btn: btn || 'Stone is set' }; }
  function ok(text, btn) { return { t: 'prompt', kind: 'ok', text: text, btn: btn || 'Done' }; }
  function idxMoves(from, to) { if (from === to) return []; return [T4(to > from ? 'moving index up' : 'moving index down'), { t: 'i', to: to }]; }
  // one side (pavilion or crown) on one lap: the Nextion "Start Cut / Start Polish" loop
  function seqSide(name, F, gritId, st) {
    var G = GRIT[gritId], out = [], pol = gritId === 'pol';
    out.push(T4('Make sure first', 'angle and index', 'are correct.', 'Press Start ' + (pol ? 'Polish' : 'Cut')), ok('Start ' + (pol ? 'polishing' : 'cutting') + ' the ' + name + ' on the ' + G.name + '. Check the angle and index first.', pol ? 'Start Polish' : 'Start Cut'), T4('Watch the magic!'));
    F.forEach(function (f, k) {
      if (Math.abs(f.angle - st.a) > 0.001 || !st.touched) {
        // angle change: stone right off the wheel → angle → index → operator sets the stone back to the wheel
        out.push(T4('moving stone up', 'and away'), { t: 'y', to: MOT.yHome });   // lift all the way up first, then away — the stone never swings through the wheel
        out.push(T4('moving stone right'), { t: 'x', by: MOT.off }, T4(f.angle > st.a ? 'moving angle up' : 'moving angle down'), { t: 'a', to: f.angle });
        out = out.concat(idxMoves(st.i, f.n)); st.i = f.n; st.a = f.angle;
        out.push(T4('Set stone back', 'to wheel and', 'press', 'Stone Reset'), touch('Set the stone back to the wheel (' + name + ' tier ' + f.tier + ', ' + f.angle.toFixed(2) + '°) — jog it left and down until it just touches the lap.', f.angle, 'Stone Reset'), T4('Continue Cut?'));
        st.atWheel = true; st.touched = true;
      } else {
        out = out.concat(idxMoves(st.i, f.n)); st.i = f.n;
        if (!st.atWheel) { out.push(T4('moving stone down'), { t: 'y', by: -MOT.lift }); st.atWheel = true; }
      }
      out.push(L4(pol ? '<    Polish Gem     ' : '<      Cut Gem     >', (name === 'pavilion' ? 'Pavilion' : 'Crown') + ' tier ' + f.tier, 'Index ' + f.idx + '  ' + (k + 1) + '/' + F.length, 'Angle: ' + f.angle.toFixed(2) + ' deg'));
      for (var sw = 0; sw < G.swipes; sw++) {   // swipes: step down once, then one swipe left & right
        out.push(T4('step stone down'), { t: 'y', by: -MOT.step }, T4('moving stone left'), { t: 'x', by: -MOT.travel, v: MOT.vxSwipe, spin: f.angle < 0.5 ? 0.25 : 0 }, T4('moving stone right'), { t: 'x', by: MOT.travel, v: MOT.vxSwipe, spin: f.angle < 0.5 ? 0.25 : 0 });
      }
      out.push(T4('moving stone up', 'for swipes down'), { t: 'y', by: MOT.step * G.swipes, v: 0.002 }, { t: 'y', by: MOT.lift }); st.atWheel = false;
    });
    out.push(T4(pol ? 'Polishing complete!' : 'Cutting complete!', 'Setting Angle to 90', 'Setting Index to 96', 'Resetting Page'));
    out = out.concat(seqHome()); out.push(T4('Homing index to 96')); out = out.concat(idxMoves(st.i, 96)); st.i = 96; st.a = 90; st.touched = false; st.atWheel = false;
    out.push(T4('Reset complete!', '', 'Index to 96'));
    return out;
  }
  // the whole stone, as the operator and machine really do it
  function seqStone(D, opts) {
    opts = opts || {}; var st = { a: 90, i: 96, atWheel: false, touched: false }, out = [];
    var girdle = contact(90), cone = contact(45);
    out = out.concat(seqHome());
    out.push(ok('Glue the rough stone on a dop, lock it in the ER collet and put the 600 grit lap on the wheel.', 'Ready'), { t: 'lap', on: true, grit: 'g600' }, { t: 'stone', st: { rough: true } }, { t: 'set', v: { stock: 0.0015, flip: 0 } });
    // preformGRound(): girdle round at 90°
    out = out.concat(seqCloseTo(90));
    out.push(L4('600 Grit Lap', 'Position stone to', 'wheel', 'Press Start'), touch('Preform: set the stone to the wheel at 90° — jog it left and down until the side of the rough touches the lap.', 90, 'Start'));
    out.push(L4('Rounding', 'Cycle # 1'), { t: 'round', dur: (opts.preformMin || 20) * 60, rps: 1.2, drop: 0.0015, steps: 60, lcd: 538 }, { t: 'stone', st: { rough: false, polished: false } });
    out.push(L4('Raising quill'), { t: 'y', by: 0.006, spin: 0.4 }, L4('Press X'));
    // preformPRound(): pavilion cone at 45°
    out.push({ t: 'x', by: MOT.off }, L4('Round Pavilion by .5mm', 'PRESS 1 TO START', 'Position stone', 'Set angle to 45* deg'), { t: 'a', to: 45 }, { t: 'set', v: { stock: 0.0008 } });
    out.push(touch('Pavilion preform: set the stone to the wheel at 45° so it cuts a cone to a center point.', 45, 'Start'));
    out.push(L4('Rounding Girdle', 'Cycle # 1', '', 'Rotation: 1 of 2'), { t: 'round', dur: (opts.coneMin || 8) * 60, rps: 0.6, drop: 0.0008, steps: 2 }, { t: 'y', by: MOT.lift }, { t: 'x', by: MOT.off }, L4('FINISHED CUTTING', 'X & Y Axis Released', 'Cut Again?', 'Press 1 to cut again'));
    st.a = 45;
    ['g600', 'g1200', 'pol'].forEach(function (g, gi) {
      if (gi) out.push(ok('Swap the lap: put the ' + GRIT[g].name + ' on the wheel.', 'Lap is on'), { t: 'lap', on: true, grit: g });
      out = out.concat(seqSide('pavilion', D.pav, g, st));
      if (g === 'pol') out.push({ t: 'stone', st: { polished: true } });
    });
    out.push({ t: 'lap', on: false }, ok('Transfer: take the dop out and put it in the transfer jig. A new dop is glued to the pavilion, the old one comes off, and the stone goes back in crown side out.', 'Start transfer'), L4('Transfer jig', 'Re-dopping the stone'), { t: 'xfer', dur: 30, to: 1 }, ok('Stone transferred — the crown side now faces out. Put the 600 grit lap back on.', 'Transferred'), { t: 'stone', st: { polished: false } }, { t: 'lap', on: true, grit: 'g600' });
    ['g600', 'g1200', 'pol'].forEach(function (g, gi) {
      if (gi) out.push(ok('Swap the lap: put the ' + GRIT[g].name + ' on the wheel.', 'Lap is on'), { t: 'lap', on: true, grit: g });
      out = out.concat(seqSide('crown', D.crown, g, st));
    });
    out.push({ t: 'stone', st: { polished: true } }, { t: 'lap', on: false }, L4('Finished!', 'Remove dop', 'Press X'), ok('Done! Warm the dop, remove the finished stone and clean it.', 'Finish'));
    return out;
  }
  // a quick built-in round brilliant if the design library can't be reached
  function fallbackDesign() {
    var ix = function (list) { return list.split('-'); }, F = function (tier, ang, list) { return ix(list).map(function (x) { return { tier: tier, angle: ang, idx: x, n: +x % 96 || 96 }; }); };
    return { name: 'Standard Round Brilliant', pav: F('1', 41, '96-12-24-36-48-60-72-84').concat(F('2', 42, '03-09-15-21-27-33-39-45-51-57-63-69-75-81-87-93')),
      crown: F('1', 35, '96-12-24-36-48-60-72-84').concat(F('2', 42, '03-09-15-21-27-33-39-45-51-57-63-69-75-81-87-93'), F('3', 20, '06-18-30-42-54-66-78-90'), [{ tier: 'T', angle: 0, idx: 'Table', n: 96 }]) };
  }
  function designFacets(t) {   // the library's facet table → cutting order (pavilion, crown incl. table)
    var pav = facetList(t, true), crown = facetList(t, false);
    Object.keys(t || {}).forEach(function (k) { if (k.indexOf('pav') === 0) return; (t[k] || []).forEach(function (r) { if (r[1] != null && r[1] < 0.5) crown.push({ tier: r[0], angle: 0, idx: 'Table', n: 96 }); }); });
    pav.forEach(function (f) { if (!f.n) f.n = 96; }); crown.forEach(function (f) { if (!f.n) f.n = 96; });
    return { pav: pav, crown: crown };
  }

  /* Factory / showcase bots: the same engine, fed a looping real cycle for what the server says the bot is doing. */
  function driveBot(model, job, ms) {
    var P = model.userData.parts; if (!P || !P.xCar) return;
    var M = model.userData.motion || (model.userData.motion = new Motion(P)), key = job ? (job.state + '|' + job.anim) : 'idle';
    if (M._key !== key) { M._key = key; M.clear(); M.s.lap = false;
      if (job && job.state === 'running') {
        if (job.anim === 'home') M.push(seqHome());
        else if (job.anim === 'preform') M.push([{ t: 'set', v: { lap: true } }].concat(seqCloseTo(90), [{ t: 'x', to: contact(90).x }, { t: 'y', to: contact(90).y }]));
        else if (/cut|polish/.test(job.anim)) M.push([{ t: 'set', v: { lap: true, grit: /polish/.test(job.anim) ? 'pol' : 'g600', flip: /crown/.test(job.anim) ? 1 : 0 } }]);
      } else if (job && (job.state === 'waiting' || job.state === 'tech')) M.push([{ t: 'y', to: Math.min(MOT.yHome, M.s.y + MOT.lift) }]);
      else M.push(seqHome());
    }
    if (!M.busy() && job && job.state === 'running') {   // keep the real cycle going
      if (job.anim === 'preform') M.push([{ t: 'round', dur: 60, rps: 1.2, drop: 0, steps: 1 }]);
      else if (/cut|polish/.test(job.anim)) {
        var a = /crown/.test(job.anim) ? 35 : 41, c = contact(a), n = 8, k = (M._fk = ((M._fk || 0) + 1) % n), idx = (k * 12) || 96, sw = /polish/.test(job.anim) ? 7 : 8, cyc = [];
        if (Math.abs(M.s.a - a) > 0.01) cyc.push({ t: 'x', by: MOT.off }, { t: 'a', to: a }, { t: 'x', to: c.x, v: MOT.vyJog }, { t: 'y', to: c.y, v: MOT.vyJog });
        cyc.push({ t: 'i', to: idx }, { t: 'y', to: c.y });
        for (var s2 = 0; s2 < sw; s2++) cyc.push({ t: 'y', by: -MOT.step }, { t: 'x', by: -MOT.travel, v: MOT.vxSwipe }, { t: 'x', by: MOT.travel, v: MOT.vxSwipe });
        cyc.push({ t: 'y', to: c.y + MOT.lift });
        M.push(cyc);
      }
    }
    M.speed = 1; M.update(ms);
  }
  // back-compat for callers that pass a stage name
  function animate(model, stage, t, dt) { driveBot(model, stage === 'idle' ? null : { state: 'running', anim: stage === 'calibrate' ? 'home' : stage }, dt || 16); }

  var ui = null, raf = 0, sim = null, live = null;
  function css() {
    if (d.getElementById('tmgb-css')) return;
    var s = d.createElement('style'); s.id = 'tmgb-css';
    s.textContent = '#tmgb{position:fixed;inset:0;z-index:100600;background:rgba(3,6,14,.92);display:flex;align-items:flex-start;justify-content:center;padding:max(6px,env(safe-area-inset-top)) 6px 6px;font-family:system-ui,sans-serif;color:#e6ecff}'
      + '#tmgb .w{width:min(900px,100%);height:calc(var(--cfg-vh,1vh) * 100 - 12px);display:flex;flex-direction:column;background:linear-gradient(180deg,#0c1424,#070b14);border:1px solid rgba(80,140,255,.45);border-radius:14px;overflow:hidden}'
      + '#tmgb .hd{display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid rgba(80,140,255,.25)}#tmgb .hd b{flex:1;color:#8fb8ff;font-size:16px}'
      + '#tmgb .x{min-width:40px;min-height:40px;border-radius:10px;border:1px solid rgba(80,140,255,.4);background:transparent;color:#9fc0ff;font-size:18px;cursor:pointer}'
      + '#tmgb .tabs{display:flex;gap:4px;padding:6px 10px;overflow-x:auto;border-bottom:1px solid rgba(80,140,255,.15)}#tmgb .tabs button{white-space:nowrap;border:1px solid rgba(80,140,255,.3);background:rgba(40,80,180,.12);color:#cfe0ff;border-radius:999px;padding:6px 11px;cursor:pointer;font-size:12.5px}#tmgb .tabs button.on{background:#1f4fd0;color:#fff;border-color:#6f9cff}'
      + '#tmgb .bd{flex:1;overflow:auto;padding:10px 12px}#tmgb .card{background:rgba(255,255,255,.04);border:1px solid rgba(80,140,255,.18);border-radius:10px;padding:10px;margin:8px 0}'
      + '#tmgb .btn{border:1px solid #4f86ff;background:rgba(40,90,220,.25);color:#dfe9ff;border-radius:9px;padding:8px 12px;font-weight:700;cursor:pointer;font-size:13px}#tmgb .btn.go{background:#1f6f3a;border-color:#4fd07a}#tmgb .btn:disabled{opacity:.45}'
      + '#tmgb .lcd{font:600 13px/1.35 ui-monospace,Menlo,Consolas,monospace;background:#0a1f0a;color:#9dff8a;border:3px solid #1c1c1c;border-radius:6px;padding:6px 8px;white-space:pre;min-height:76px;box-shadow:inset 0 0 12px rgba(0,0,0,.8)}'
      + '#tmgb .nx{background:#081a44;border:2px solid #2a3c66;border-radius:10px;padding:8px;display:grid;grid-template-columns:repeat(3,1fr);gap:6px}#tmgb .nx button{background:linear-gradient(180deg,#1f4fd0,#12318a);border:1px solid #6f9cff;color:#fff;border-radius:8px;padding:9px 4px;font-weight:700;font-size:12px;cursor:pointer}#tmgb .nx button.red{background:linear-gradient(180deg,#c0262d,#7a1116);border-color:#ff7a7a}'
      + '#tmgb canvas{display:block;width:100%;height:340px;border-radius:10px;background:#05070d}#tmgb .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#tmgb .mut{color:#8a9bc4;font-size:12px}'
      + '#tmgb .bar{height:8px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden}#tmgb .bar span{display:block;height:100%;background:linear-gradient(90deg,#2a6bff,#7cf)}'
      + '#tmgb input,#tmgb select,#tmgb textarea{width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid rgba(80,140,255,.35);background:#0b1426;color:#e6ecff;margin:3px 0}'
      + '#tmgb table{width:100%;border-collapse:collapse;font-size:12px}#tmgb td,#tmgb th{padding:5px;border-bottom:1px solid rgba(255,255,255,.06);text-align:left}';
    d.head.appendChild(s);
  }
  function close() { cancelAnimationFrame(raf); if (ui) ui.remove(); ui = null; sim = null; }
  var openOpts = {};
  function open(tab, opts) {
    var guest = !me();   // signed out: the Gem Bot store and design library can still be browsed (from the sign-in page)
    if (guest && !/^(buy|designs|machine)$/.test(tab || 'machine')) { toast('Sign in first', 'error'); return; }   // guests: the store, the designs and the machine simulation + tutorial
    css(); close(); openOpts = opts || {}; openOpts.guest = guest;
    ui = d.createElement('div'); ui.id = 'tmgb'; if (openOpts.zTop) ui.style.zIndex = '100700';
    ui.innerHTML = '<div class="w"><div class="hd"><b>🤖 Merlin\'s Gem Bot Mini</b><button class="x">✕</button></div>'
      + '<div class="tabs">' + [['machine', '🖥️ Machine'], ['factory', '🏭 Factory'], ['designs', '📐 Designs'], ['buy', '🛒 Buy a Gem Bot Mini'], ['owner', '🔌 Owners & live link']].map(function (t) { return '<button data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div class="bd" id="tmgb-b"></div></div>';
    d.body.appendChild(ui);
    ui.querySelector('.x').onclick = close;
    ui.querySelectorAll('.tabs button').forEach(function (b) { if (guest && !/^(buy|designs|machine)$/.test(b.getAttribute('data-t'))) { b.style.display = 'none'; return; } b.onclick = function () { show(b.getAttribute('data-t')); }; });
    show(tab || 'machine');
  }
  /* Machine tab layout: the 3D machine with its touch screen docked beside it (PC) or under a sticky 3D view
     (phone); tapping the 3D machine's own screen flies the camera to it and the touch screen opens right on it. */
  function stageCss() {
    if (d.getElementById('tmgb-css2')) return; var s = d.createElement('style'); s.id = 'tmgb-css2';
    s.textContent = '#tmgb .w.wide{width:min(1440px,100%)}#tmgb .stg{display:flex;gap:10px;align-items:flex-start}#tmgb .cvw{position:relative;flex:1 1 auto;min-width:0}'
      + '#tmgb .stg canvas{height:min(64vh,600px)}#tmgb .dock{flex:0 0 460px;max-width:460px;max-height:min(64vh,600px);overflow:auto}#tmgb .dockh{font-size:11.5px;margin:0 0 4px}'
      + '#tmgb .cvb{position:absolute;right:8px;bottom:8px;z-index:2;background:rgba(10,20,50,.85)}#tmgb .ovl{display:none;position:absolute;inset:0;z-index:3;pointer-events:none}#tmgb .ovl>*{pointer-events:auto}#tmgb .ovl.on{display:block}'
      + '#tmgb .ovs{position:absolute;left:0;top:0;width:640px;transform-origin:0 0}#tmgb .ovs .nxwrap{box-shadow:0 0 0 3px #10151f,0 0 0 5px #1e3f8a,0 0 30px rgba(60,140,255,.5)}#tmgb .ovh{display:none}#tmgb .ovs .nxfs{display:none}#tmgb .ovx{position:absolute;top:-13px;right:-13px;z-index:6;width:34px;height:34px;padding:0;border-radius:50%;border:2px solid #fff;background:#d81b1b;color:#fff;font:900 17px/1 system-ui;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.7)}#tmgb .ovx:hover{background:#ff2a2a}'
      + '.tmco-mark{position:absolute;z-index:6;pointer-events:none;transform:translate(-50%,-100%);background:#ffd84a;color:#1a1300;font:800 12px/1.2 system-ui;padding:4px 8px;border-radius:8px;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,.5)}.tmco-mark::after{content:"";position:absolute;left:50%;bottom:-7px;margin-left:-7px;border:7px solid transparent;border-bottom:0;border-top-color:#ffd84a}'
      + '#tmgb .cvw.scr .cvb{display:none}#tmgb .dock.empty .dockh::after{content:" (open on the 3D screen now)"}'
      + '@media (max-width:980px){#tmgb .stg{display:block}#tmgb .cvw{position:sticky;top:-10px;z-index:5;background:#05070d;border-radius:10px}#tmgb .stg canvas{height:calc(var(--cfg-vh,1vh) * 38)}#tmgb .dock{max-width:none;max-height:none;overflow:visible;margin-top:6px}'
      + '#tmgb .cvw.scr canvas{height:calc(var(--cfg-vh,1vh) * 72)}#tmgb .cvw.scr .ovs{position:absolute;left:4px!important;right:4px;top:auto!important;width:auto!important;bottom:4px;transform:none!important;height:auto!important}}';
    d.head.appendChild(s);
  }
  function show(t) {
    cancelAnimationFrame(raf); sim = null; var Ww = ui && ui.querySelector('.w'); if (Ww) Ww.classList.remove('wide');
    ui.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-t') === t); });
    var b = ui.querySelector('#tmgb-b'); b.innerHTML = '<div class="mut">Loading…</div>';
    if (t === 'machine' && openOpts.bot) { var bid = openOpts.bot; openOpts.bot = null; return machineTab(b, bid); }
    ({ machine: machineTab, factory: factoryTab, designs: designsTab, buy: buyTab, owner: ownerTab })[t](b);
  }

  var DISCLAIMER = '<b>⚠️ The real Gem Bot Mini vs. this simulation.</b> The 3D machine runs the same sequence as the real firmware and touch screen — one axis at a time, in straight moves, in the same order (home: Y up → X right → angle to 90°; for each facet: index, lower, ≈8 swipes stepping down once between swipes, lift). '
    + 'A real cut needs more hands-on work than a game can show: <b>you set the stone to the wheel yourself</b> at the start of every tier (that step isn\'t automated on the machine), you swap the laps for each grit and the polishing copper lap, you transfer the stone between dops, and you keep watch — stones can come off the dop and the cut needs checking. '
    + '<b>The real machine currently cuts designs with a 1:1 length-to-width ratio</b> (round, square and regular-polygon outlines); designs with other ratios are in the library for reference and for in-game cutting. Speeds, depths and times here are close to the real machine but approximate — real results depend on the stone, the laps and your setup.';
  function swWant(NS) { if (!NS || NS.page !== 'switch' || !NS.switches) return null; var o = ['angle', 'y', 'x']; for (var i = 0; i < o.length; i++) if (!NS.switches[o[i]]) return o[i]; return null; }
  var ONE_TO_ONE = { 'round': 1, 'square': 1, 'square-emerald': 1, 'square-antique-cushion': 1, 'triangle': 1, 'cushion-triangle': 1, 'cut-corner-triangle': 1, 'pentagon': 1, 'hexagon': 1, 'heptagon': 1, 'octagon': 1, 'nonagon': 1, 'decagon': 1, 'undecagon': 1, 'dodecagon': 1, 'star': 1, 'old-mine': 1 };

  /* ── Machine: run a stone on the 3D Gem Bot Mini exactly the way the real one runs ── */
  function machineTab(b, fbot) {
    stageCss(); var W0 = b.closest('.w'); if (W0) W0.classList.add('wide');
    b.innerHTML = '<div class="stg" id="tmgb-stg"><div class="cvw" id="tmgb-cvw"><canvas id="tmgb-cv"></canvas><button class="btn cvb" id="tmgb-scr">📟 Use the touch screen</button>'
      + '<div class="ovl" id="tmgb-ovl"><div class="ovs" id="tmgb-ovs"><button class="ovx" id="tmgb-ovx" title="Back to the machine view" aria-label="Back to the machine view">✕</button></div><button class="btn ovh" id="tmgb-back3d">↩ Machine view</button></div></div>'
      + '<div class="dock" id="tmgb-dock"><div id="tmgb-np" style="display:none;background:#081a44;border:2px solid #2a3c66;border-radius:10px;padding:8px;min-height:60px;margin-bottom:6px"></div><div id="tmgb-coach"></div><div class="mut dockh">📟 The machine\'s touch screen — or tap the screen on the 3D machine to zoom in and use it there.</div><div id="tmgb-nxs"></div></div></div>'
      + '<div class="row" id="tmgb-tools" style="margin-top:6px;gap:6px"></div>'
      + '<div class="row" style="margin-top:8px;align-items:stretch"><div style="flex:1;min-width:250px"><div class="lcd" id="tmgb-lcd"></div><div class="bar" style="margin-top:6px"><span id="tmgb-pg" style="width:0"></span></div><div class="mut" id="tmgb-st" style="margin-top:4px">Use the touch screen exactly like the real one — start with SETTINGS → Switch Test and Home.</div><div class="mut" id="tmgb-ax" style="font-family:ui-monospace,Consolas,monospace;margin-top:2px"></div></div>'
      + '<div style="flex:1;min-width:250px"><div class="mut" style="font-size:12px">📖 New to the Gem Bot? Read the <a href="./gembot-manual.html" target="_blank" style="color:#8fb8ff">Gem Bot User Manual</a> — this screen works the same way.</div></div></div>'
      + '<div class="card" id="tmgb-prod" style="margin-top:8px"></div>'
      + '<div class="nx" id="tmgb-nx" style="display:none"></div>'
      + '<div class="card mut" style="font-size:12px;line-height:1.45">' + DISCLAIMER + '</div>';
    sim = { M: null, D: null, name: 'Loading design…', tech: false, todo: ['', '', '', ''], prog: null, shape: 'round', lap: 'g600', marks: null };
    if (fbot) {   // opened from a machine in the 3D warehouse: its live status on top, then the same machine view and touch screen
      var hd = d.createElement('div'); hd.innerHTML = '<div class="row"><button class="btn" id="bt-back">⬅ Back to the factory</button><b style="color:#8fb8ff;font-size:15px">🤖 ' + esc(fbot) + ' · Gem Bot Mini in your factory</b></div><div class="card" id="bt-info" style="margin:6px 0">Loading…</div>';
      b.insertBefore(hd, b.firstChild); sim.bot = fbot; factoryStatus(b, fbot); var pc0 = b.querySelector('#tmgb-prod'); if (pc0) pc0.style.display = 'none';
    }
    var lcd = b.querySelector('#tmgb-lcd'), nx = b.querySelector('#tmgb-nx'), np = b.querySelector('#tmgb-np'), st = b.querySelector('#tmgb-st'), pg = b.querySelector('#tmgb-pg'), ax = b.querySelector('#tmgb-ax');
    var model3d = null, lastLcd = ['  Merlins Gem Bot', '     Main Menu', '<     Preform     >', ''];
    function setLcd(lines) { lastLcd = lines; if (lines && /^Homing Y/.test(String(lines[1] || '')) && sim && sim.onHome) sim.onHome(); lcd.textContent = lines.map(function (l) { return (String(l || '') + '                    ').slice(0, 20); }).join('\n'); if (model3d) model3d.userData.parts.setLcd(lines); }
    setLcd(lastLcd);
    // the design to cut: one picked in 📐 Designs, else the first Round design in the library
    function crownAngle() { var m = 0; ((sim.D && sim.D.crown) || []).forEach(function (f) { if (f.angle > 5 && f.angle < 60) m = Math.max(m, f.angle); }); if (m && sim.PP && sim.PP.setCrownAngle) sim.PP.setCrownAngle(m); }
    function useDesign(slug, shape, d) { sim.shape = slug; sim.D = designFacets(d.t); sim.name = shape + ' — ' + d.n; crownAngle(); drawPanel(); }
    if (practice) useDesign(practice.slug, practice.shape, practice.d);
    else getJSON(DZ + 'round.json').then(function (S) { if (!practice && S.designs && S.designs[0]) useDesign('round', 'Round', S.designs[0]); }).catch(function () { var f = fallbackDesign(); sim.D = { pav: f.pav, crown: f.crown }; sim.name = 'Round — ' + f.name; drawPanel(); });
    var jogStep = 0.0005;
    function drawPanel() {
      var M = sim.M, pr = M && M.prompt;
      var h = '<div style="font:700 12px/1.3 system-ui;color:#9fb3d9">Touch screen · ' + esc(sim.name) + '</div><div style="font:600 13px/1.4 ui-monospace,Consolas,monospace;color:#eaf2ff;white-space:pre;margin:4px 0">' + sim.todo.map(function (x) { return esc(x || ' '); }).join('\n') + '</div>';
      if (pr) {
        h += '<div style="background:rgba(255,216,107,.12);border:1px solid #ffd86b;border-radius:8px;padding:6px;color:#ffe9a8;font-size:12.5px">👤 ' + esc(pr.text) + '</div>';
        if (pr.kind === 'touch' || pr.kind === 'manual') h += '<div class="row" style="margin-top:6px;gap:4px"><button class="btn" data-j="x-">◀ Left</button><button class="btn" data-j="x+">Right ▶</button><button class="btn" data-j="y+">▲ Up</button><button class="btn" data-j="y-">▼ Down</button><select id="tmgb-js" style="width:auto;margin:0"><option value="0.002">2 mm</option><option value="0.0005" selected>0.5 mm</option><option value="0.0001">0.1 mm</option></select></div>';
        h += '<div class="row" style="margin-top:6px;gap:6px">' + (pr.kind !== 'manual' ? '<button class="btn go" id="tmgb-ok"' + (pr.kind === 'touch' && !M.atContact() ? ' disabled' : '') + '>✔ ' + esc(pr.btn) + '</button>' : '<button class="btn go" id="tmgb-ok">✔ Exit manual</button>') + (pr.kind === 'touch' ? '<button class="btn" id="tmgb-auto">🤖 Let a technician set it</button>' : '') + '</div>'
          + (pr.kind === 'touch' ? '<div class="mut" id="tmgb-ct" style="margin-top:3px">' + (M.atContact() ? '🟢 Stone is touching the lap' : '⚪ Not touching yet — bring it left and down to the lap') + '</div>' : '');
      }
      np.innerHTML = h; np.style.display = pr ? 'block' : 'none';
      np.querySelectorAll('[data-j]').forEach(function (x) { x.onclick = function () { var j = x.getAttribute('data-j'), sg = j[1] === '+' ? 1 : -1, ax2 = j[0], M2 = sim.M, c = contact(M2.s.a, M2.s.stock);
        var by = sg * (ax2 === 'x' ? Math.max(jogStep * 4, 0.0005) : jogStep), to = M2.s[ax2] + by;
        if (ax2 === 'y' && Math.abs(M2.s.x - c.x) < 0.01 && to < c.y) to = c.y;   // the lap stops the stone
        if (ax2 === 'x' && sg < 0 && M2.s.y < c.y + 0.0012 && to < c.x) { to = c.x; if (M2.s.y < c.y) M2.jog([{ t: 'y', to: c.y, v: MOT.vyJog }]); }   // low and coming in from the side: the lap edge stops it, resting on the lap
        if (ax2 === 'y' && sg < 0 && Math.abs(M2.s.x - c.x) < 0.005 && to < c.y + 0.0012) to = c.y;   // last step settles onto the lap
        if (ax2 === 'x' && Math.abs(to - c.x) < Math.abs(by) * 0.6) to = c.x;   // snap to the touch line
        M2.jog([{ t: ax2, to: to, v: MOT.vyJog, then: drawPanel }]); }; });
      var js = np.querySelector('#tmgb-js'); if (js) { js.value = String(jogStep); js.onchange = function () { jogStep = +js.value; }; }
      var okb = np.querySelector('#tmgb-ok'); if (okb) okb.onclick = function () { sim.M.resolve(); };
      var au = np.querySelector('#tmgb-auto'); if (au) au.onclick = autoTouch;
    }
    function autoTouch() { var M = sim.M, c = contact(M.s.a, M.s.stock); M.jog([{ t: 'y', to: Math.max(M.s.y, c.y + 0.004), v: MOT.vyJog }, { t: 'x', to: c.x, v: MOT.vyJog }, { t: 'y', to: c.y, v: 0.0015, then: function () { drawPanel(); if (sim.M && sim.M.prompt && sim.M.prompt.kind === 'touch') setTimeout(function () { if (sim && sim.M && sim.M.prompt) sim.M.resolve(); }, 400); } }]); }
    function start(seq, label) {
      if (!sim.M) return; if (!sim.D && seq !== 'home' && seq !== 'manual') { st.textContent = 'Loading the design…'; return; }
      var M = sim.M; M.clear(); sim.prog = label; st.textContent = '▶️ ' + label;
      if (seq === 'home') M.push(seqHome());
      else if (seq === 'manual') M.push([{ t: 'prompt', kind: 'manual', text: 'Manual control: jog X and Y like the joystick on the real machine.', btn: 'Exit' }]);
      else if (seq === 'preform') M.push(seqHome().concat( [ok('Glue the rough on a dop, mount it, 600 grit lap on.', 'Ready'), { t: 'lap', on: true, grit: 'g600' }, { t: 'stone', st: { rough: true } }, { t: 'set', v: { stock: 0.0015, flip: 0 } }], seqCloseTo(90), [touch('Set the stone to the wheel at 90° (girdle).', 90, 'Start'), L4('Rounding', 'Cycle # 1'), { t: 'round', dur: 1200, rps: 1.2, drop: 0.0015, steps: 60, lcd: 538 }, { t: 'stone', st: { rough: false } }, { t: 'y', by: 0.006, spin: 0.4 }, { t: 'lap', on: false }, L4('Press X')]));
      else if (seq === 'cut') { var s0 = { a: 90, i: 96, atWheel: false, touched: false }; M.push(seqHome().concat([{ t: 'lap', on: true, grit: 'g600' }, { t: 'stone', st: { rough: false } }], seqSide('pavilion', sim.D.pav, 'g600', s0), [{ t: 'lap', on: false }])); }
      else M.push(seqStone(sim.D));
    }
    function estop() { if (!sim.M) return; sim.M.clear(); sim.M.s.lap = false; setLcd(['!!! E-STOP !!!', 'Motors released', '', 'Press X']); st.textContent = '🛑 Stopped — motors released.'; sim.todo = ['E-STOP', '', '', '']; drawPanel(); pg.style.width = '0'; }
    function menuShow() {}
    /* ── Simulation vs production. Simulation is free and changes nothing in the game. Production puts a real
       rough stone from your inventory on a Gem Bot you own; you run it from the touch screen and each finished
       pass (pavilion cut/polish, crown cut/polish) is reported, then you collect the cut gem. ── */
    var prodEl = b.querySelector('#tmgb-prod'), WSt = null; sim.mode = openOpts && openOpts.prod ? 'prod' : 'sim'; sim.run = null; sim.simRough = '';
    function stoneLook(name) { var g = name && w.TMGemRender ? w.TMGemRender.gemFromName(name) : null; if (sim.PP) sim.PP.setStoneColor(g ? g.color : null); }
    function curDesign() { var NS = sim.NX && sim.NX.state; return NS && NS.design; }
    function wsLoad() { var p = me(); if (!p || !p.userId || !api()) { WSt = { anon: true }; return prodDraw(); }
      api().get('/gembot/workshop?userId=' + encodeURIComponent(p.userId)).then(function (r) { WSt = r; if (!sim.run && r.runs && r.runs.length) { sim.run = r.runs[0]; sim.mode = 'prod'; stoneLook(sim.run.stone); } prodDraw(); }).catch(function (e) { WSt = { err: e.message }; prodDraw(); }); }
    function wsPost(path, body, then) { var p = me(); api().post(path, Object.assign({ userId: p.userId }, body || {})).then(function (r) { WSt = r; if (r.message) toast(r.message, 'success'); try { w.cfgGame._updateHUD(); } catch (_) {} if (then) then(r); prodDraw(); }).catch(function (e) { toast(e.message || 'Failed', 'error'); }); }
    function roughLabel(g) { return g.name + (g.roughCarats ? ' · ' + g.roughCarats + ' ct' : '') + (g.quality ? ' · ' + g.quality : ''); }
    function prodDraw() {
      if (!prodEl) return; if (openOpts.guest) { prodEl.innerHTML = '<div class="mut">🎮 This is a free simulation of the real Gem Bot Mini — nothing here changes your game. <b>Sign in</b> to cut real in-game stones on a Gem Bot of your own.</div>'; return; }
      var S2 = WSt || {}, des = curDesign(), h = '';
      h += '<div class="row" style="gap:6px;align-items:center"><b style="margin-right:4px">Mode</b><button class="btn" data-m="sim"' + (sim.mode === 'sim' ? ' style="border-color:#ffd86b"' : '') + '>🎮 Simulation (free — changes nothing)</button><button class="btn" data-m="prod"' + (sim.mode === 'prod' ? ' style="border-color:#ffd86b"' : '') + '>💎 Production (real in-game stone)</button></div>';
      var rough = S2.rough || [];
      if (sim.mode === 'sim') {
        h += '<div class="row" style="margin-top:6px;gap:6px;align-items:center"><span class="mut">Practice stone:</span><span id="tmgb-ri" style="width:40px;height:40px;flex:none"></span><select id="tmgb-sr" style="flex:1;min-width:180px"><option value="">Clear quartz (practice)</option>' + rough.map(function (g) { return '<option value="' + esc(g.name) + '"' + (sim.simRough === g.name ? ' selected' : '') + '>' + esc(roughLabel(g)) + '</option>'; }).join('') + '</select></div><div class="mut" style="font-size:12px;margin-top:4px">Pick any rough you own to see it on the dop — in simulation nothing is used up.</div>';
      } else if (S2.anon) h += '<div class="mut" style="margin-top:6px">Sign in to run real stones on your Gem Bot.</div>';
      else if (S2.err) h += '<div class="mut" style="margin-top:6px">' + esc(S2.err) + '</div>';
      else if (!WSt) h += '<div class="mut" style="margin-top:6px">Loading your Gem Bots…</div>';
      else if (sim.run) {
        var r = sim.run, ps = r.passes || {}, mark = function (k, l) { return (ps[k] ? '✅ ' : '⬜ ') + l; }, ready = ['pavilionC', 'pavilionP', 'crownC', 'crownP'].every(function (k) { return ps[k]; });
        h += '<div style="margin-top:6px"><b>On the dop:</b> ' + esc(r.stone) + (r.rough && r.rough.roughCarats ? ' · ' + r.rough.roughCarats + ' ct' : '') + ' · ' + esc(r.pattern || r.design) + ' · ' + r.facets + ' facets</div>'
          + '<div class="mut" style="margin-top:4px">' + [mark('pavilionC', 'Pavilion cut'), mark('pavilionP', 'Pavilion polish'), mark('crownC', 'Crown cut'), mark('crownP', 'Crown polish')].join(' &nbsp; ') + '</div>'
          + '<div class="mut" style="font-size:12px;margin-top:4px">Run it on the touch screen: PREFORM, then CUT and POLISH with Load Pavilion Data, transfer, then Load Crown Data. Each finished pass is saved to your run.</div>'
          + '<div class="row" style="margin-top:6px;gap:6px"><button class="btn go" id="tmgb-fin"' + (ready ? '' : ' disabled') + '>💎 Take it off the dop & collect</button><button class="btn" id="tmgb-can">Cancel run (stone back to rough)</button></div>';
      } else if (!S2.owned) {
        var BP = S2.botPrice || { gold: S2.price || 4200 };
        h += '<div style="margin-top:6px">To produce real stones you need a Gem Bot of your own. It costs <b>' + (BP.tm != null ? '⚡' + BP.tm.toLocaleString() + ' Energy</b> ($' + BP.usd + ' at today\'s Energy price) or <b>' + BP.gold.toLocaleString() + ' gold' : BP.gold.toLocaleString() + ' gold') + '</b> — you have ' + (S2.energy != null ? '⚡' + S2.energy.toLocaleString() + ' · ' : '') + (S2.gold || 0).toLocaleString() + ' gold. Its automated cut functions take gold for each run.</div>'
          + '<div class="row" style="margin-top:6px;gap:6px">' + (BP.tm != null ? '<button class="btn go" id="tmgb-buy">🤖 Buy with ⚡' + BP.tm.toLocaleString() + ' Energy</button><button class="btn" id="tmgb-buyg">💰 ' + BP.gold.toLocaleString() + ' gold</button>' : '<button class="btn go" id="tmgb-buyg">🤖 Buy a Gem Bot — ' + BP.gold.toLocaleString() + ' gold</button>') + '</div>';
      } else {
        var sel = rough.length ? '<select id="tmgb-pr" style="flex:1;min-width:200px">' + rough.map(function (g) { return '<option value="' + esc(g.instanceId) + '">' + esc(roughLabel(g)) + '</option>'; }).join('') + '</select>' : '<span class="mut">No rough stones — mine some, or get a practice quartz in the Lapidary.</span>';
        var nF = des && des.d ? des.d.f : 0, cost = nF ? 150 + 6 * nF : null, sid = des ? SHAPE_ID[des.slug] : null;
        h += '<div class="mut" style="margin-top:6px">🤖 You own ' + S2.owned + ' Gem Bot' + (S2.owned === 1 ? '' : 's') + ' · ' + (S2.gold || 0).toLocaleString() + ' gold</div>'
          + '<div class="row" style="margin-top:6px;gap:6px;align-items:center"><span class="mut">Rough:</span><span id="tmgb-ri" style="width:40px;height:40px;flex:none"></span>' + sel + '</div>'
          + '<div class="mut" style="margin-top:4px">Design: ' + (des ? esc(des.shape + ' — ' + des.name) : 'pick one on the touch screen (DESIGN page)') + (cost ? ' · run cost <b>' + cost.toLocaleString() + ' gold</b>' : '') + '</div>'
          + '<div class="row" style="margin-top:6px"><button class="btn go" id="tmgb-go"' + (rough.length && des && sid ? '' : ' disabled') + '>💎 Mount the stone & start the run</button></div>'
          + (des && !sid ? '<div class="mut" style="font-size:12px">This shape can\'t be produced in the game yet — pick another.</div>' : '');
      }
      if (sim.mode === 'prod' && sim.lastGem) h += '<div id="tmgb-last"></div>';
      prodEl.innerHTML = h;
      prodEl.querySelectorAll('[data-m]').forEach(function (x) { x.onclick = function () { if (sim.run && x.getAttribute('data-m') === 'sim') { toast('A production run is on the dop — finish or cancel it first.', 'error'); return; } sim.mode = x.getAttribute('data-m'); if (sim.mode === 'sim') stoneLook(sim.simRough); prodDraw(); }; });
      var riEl = prodEl.querySelector('#tmgb-ri'), roughPic = function (g) { if (riEl) riEl.innerHTML = (w.tmGemImg && w.tmGemImg(g || { name: 'Quartz' }, 40, { bare: 1 })) || ''; };   // the real rough, tap for 360°
      var sr = prodEl.querySelector('#tmgb-sr'); if (sr) { sr.onchange = function () { sim.simRough = sr.value; stoneLook(sr.value); roughPic(rough.find(function (q) { return q.name === sr.value; })); }; roughPic(rough.find(function (q) { return q.name === sr.value; })); }
      var pr2 = prodEl.querySelector('#tmgb-pr'); if (pr2) { var lookPr = function () { var g = rough.find(function (q) { return q.instanceId === pr2.value; }); stoneLook(g && g.name); roughPic(g); }; pr2.onchange = lookPr; lookPr(); }
      var bu = prodEl.querySelector('#tmgb-buy'); if (bu) bu.onclick = function () { wsPost('/gembot/workshop/buy', { currency: 'tm' }); };
      var bug = prodEl.querySelector('#tmgb-buyg'); if (bug) bug.onclick = function () { wsPost('/gembot/workshop/buy', { currency: 'gold' }); };
      var gob = prodEl.querySelector('#tmgb-go'); if (gob) gob.onclick = function () { var d0 = curDesign(); wsPost('/gembot/run/start', { roughId: pr2 && pr2.value, design: SHAPE_ID[d0.slug], pattern: d0.name }, function (r) { sim.run = r.run; stoneLook(r.run.stone); var NS = sim.NX && sim.NX.state; if (NS) { NS.passes = {}; NS.done.preform = false; } if (sim.PP) sim.PP.setStone({ shape: d0.slug, rough: true }); }); };
      var cb = prodEl.querySelector('#tmgb-can'); if (cb) cb.onclick = function () { if (confirm('Take the stone off? It goes back to your rough; the run\'s gold is spent.')) wsPost('/gembot/run/cancel', { runId: sim.run.id }, function () { sim.run = null; }); };
      var fb = prodEl.querySelector('#tmgb-fin'); if (fb) fb.onclick = function () { wsPost('/gembot/run/finish', { runId: sim.run.id }, function (r) { sim.run = null; var d2 = curDesign(); sim.lastGem = { g: r.gem, t: d2 && d2.d ? d2.d.t : null }; }); };
      var lg = prodEl.querySelector('#tmgb-last'); if (lg && sim.lastGem) { var G = sim.lastGem.g, url = w.TMGemRender && sim.lastGem.t ? w.TMGemRender.thumb(sim.lastGem.t, G.name, 200) : null;
        lg.innerHTML = '<div class="row" style="margin-top:8px;gap:10px;align-items:center">' + (url ? '<img alt="" src="' + url + '" width="120" height="120" style="border-radius:10px;background:#111216;cursor:zoom-in" title="Tap for a 360° view" onclick="window.TMGemView&&window.TMGemView.open(' + esc(JSON.stringify({ specId: G.specId, name: G.name, type: 'cut_gem', design: G.design })) + ',{cut:true})">' : '') + '<div><b>Last stone: ' + esc(G.name) + '</b><br>' + esc(G.designName || '') + '<br>' + (G.carats ? G.carats + ' ct · ' : '') + (G.goldValue ? Number(G.goldValue).toLocaleString() + ' gold value' : '') + '<div class="mut">Saved in your cut gems.</div></div></div>'; }
    }
    function onPass(pk) { if (sim.mode !== 'prod' || !sim.run) return; sim.run.passes = sim.run.passes || {}; sim.run.passes[pk] = Date.now(); prodDraw(); var p = me(); if (p && api()) api().post('/gembot/run/pass', { userId: p.userId, runId: sim.run.id, pass: pk }).catch(function (e) { toast(e.message || 'Could not save the pass', 'error'); }); }
    prodDraw(); wsLoad();
    loadThree().then(function (T) {
      var cv = b.querySelector('#tmgb-cv'); if (!cv) return;
      var R = new T.WebGLRenderer({ canvas: cv, antialias: true }); R.setPixelRatio(Math.min(2, w.devicePixelRatio || 1));
      var sc = new T.Scene(); sc.background = new T.Color(0x05070d);
      var cam = new T.PerspectiveCamera(38, 1, 0.01, 12);
      var hemi = new T.HemisphereLight(0xdfe8ff, 0x101018, 0.75); sc.add(hemi); var dl = new T.DirectionalLight(0xffffff, 0.9); dl.position.set(1, 2, 1.5); sc.add(dl); var fl = new T.DirectionalLight(0xbfd0ff, 0.35); fl.position.set(-1.5, 1, -1); sc.add(fl);
      var floor = new T.Mesh(new T.CircleGeometry(1.2, 40), new T.MeshStandardMaterial({ color: 0x0c1220, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; sc.add(floor);
      var model = buildModel(T); sc.add(model); model3d = model; var PP = sim.PP = model.userData.parts; getLayout().then(function (L) { if (L && model3d === model) applyLayout(T, model, L); });   // the admin's hand-arranged look
      PP.setLcd(lastLcd); PP.setStone({ shape: sim.shape, rough: true });
      var M = sim.M = new Motion(PP); M.speed = 1; crownAngle();
      M.on('lcd', setLcd).on('todo', function (r) { sim.todo = r; if (sim.NX && sim.NX.state) { var NS = sim.NX.state; if (/cutting|moving/.test(NS.phase) || NS.homing || M.prompt) NS.info = r.filter(Boolean).join(' · '); } else PP.setTodo(['#' + (r[0] || '')].concat(r.slice(1)), ''); drawPanel(); })
        .on('prompt', function (p) { drawPanel(); if (p && sim.tech) { if (p.kind === 'touch') autoTouch(); else if (p.kind === 'ok') setTimeout(function () { if (sim && sim.M && sim.M.prompt === p) sim.M.resolve(); }, 1200 / Math.max(1, M.speed / 10)); } })
        .on('stone', function (o) { o.shape = sim.shape; PP.setStone(o); }).on('round', function (r) { if (r.c.lcd) setLcd(['Rounding', 'Cycle # 1', '', 'Steps: ' + Math.floor(r.f * r.c.lcd) + ' of ' + r.c.lcd]); });
      M.apply(16); drawPanel();
      if (w.TMNextion) sim.NX = w.TMNextion.mount(b.querySelector('#tmgb-nxs'), { M: M, PP: PP, setLcd: setLcd, GB: GB, MOT: MOT, contact: contact, seqHome: seqHome, getJSON: getJSON, DZ: DZ, lap: function () { return sim.lap; }, toast: function (m) { toast(m, 'info'); }, oneToOne: function (sl) { return !!ONE_TO_ONE[sl]; },
        design: practice ? { slug: practice.slug, shape: practice.shape, name: practice.d.n, d: practice.d } : null, onPass: onPass, onDesign: function (des) { sim.shape = des.slug; sim.D = designFacets(des.d.t); sim.name = des.shape + ' — ' + des.name; crownAngle(); PP.setStone({ shape: des.slug, rough: !(sim.NX && sim.NX.state.done.preform) }); prodDraw(); } });
      stoneLook(sim.run ? sim.run.stone : sim.simRough);
      var tools = b.querySelector('#tmgb-tools');
      tools.innerHTML = '<button class="btn" id="tmgb-guide">🎓 Guided practice: a whole stone</button><button class="btn" id="tmgb-estop" style="border-color:#ff7a7a;background:rgba(192,38,45,.35)">🛑 E-STOP</button><button class="btn" data-v="head">🔍 Head close-up</button><button class="btn" data-v="all">🖥️ Whole machine</button><button class="btn" data-v="night">🌙 Night lights</button><span class="mut" style="margin-left:4px">Speed</span>'
        + [1, 5, 20, 60].map(function (s) { return '<button class="btn" data-sp="' + s + '"' + (s === 1 ? ' style="border-color:#ffd86b"' : '') + '>' + (s === 1 ? '1× real speed' : s + '×') + '</button>'; }).join('') + '<label class="mut" style="display:flex;align-items:center;gap:4px"><input type="checkbox" id="tmgb-tech" style="width:auto;margin:0"> 🤖 Technician does the hands-on steps</label>'
        + '<label class="mut" style="display:flex;align-items:center;gap:5px">🛞 Lap on the wheel <select id="tmgb-lap" style="width:auto;margin:0;padding:5px"><option value="g600">600 grit</option><option value="g1200">1200 grit</option><option value="g3000">3000 grit (pre-polish)</option><option value="pol">Copper polishing lap</option></select></label>';
      var lapSel = tools.querySelector('#tmgb-lap');
      function setLap(v) { sim.lap = v; M.s.grit = v; lapSel.value = v; }
      lapSel.onchange = function () { setLap(lapSel.value); toast('🛞 ' + (GRIT[lapSel.value] || {}).name + ' is on the wheel', 'info'); };
      var yaw = 0.5, pitch = 0.3, dist = 1.45, drag = null, pinch = null, night = false, focus = { x: 0.06, y: 0.32, z: 0.02 }, follow = false;
      if (openOpts.view) { var V0 = openOpts.view; focus = V0.focus || focus; dist = V0.dist || dist; yaw = V0.yaw != null ? V0.yaw : yaw; pitch = V0.pitch != null ? V0.pitch : pitch; }
      tools.querySelectorAll('[data-v]').forEach(function (bt) { bt.onclick = function () { var v = bt.getAttribute('data-v');
        if (v === 'night') { night = !night; PP.setNight(night); hemi.intensity = night ? 0.12 : 0.75; dl.intensity = night ? 0.08 : 0.9; fl.intensity = night ? 0.05 : 0.35; sc.background.setHex(night ? 0x020208 : 0x05070d); bt.textContent = night ? '☀️ Day lights' : '🌙 Night lights'; }
        else if (v === 'head') { exitScreen(); tgt = null; cutMode = false; cutResume = false; follow = true; var hf = frameTarget(-1.45, 0.5); dist = hf.dist * 0.83; pitch = hf.pitch; yaw = hf.yaw; }
        else { exitScreen(); tgt = null; cutMode = false; cutResume = false; follow = false; focus = { x: 0.06, y: 0.32, z: 0.02 }; dist = 1.45; pitch = 0.3; yaw = 0.5; } }; });
      function setSpeed(n) { M.speed = n; tools.querySelectorAll('[data-sp]').forEach(function (x) { x.style.borderColor = +x.getAttribute('data-sp') === n ? '#ffd86b' : ''; }); }
      tools.querySelectorAll('[data-sp]').forEach(function (bt) { bt.onclick = function () { setSpeed(+bt.getAttribute('data-sp')); }; });
      tools.querySelector('#tmgb-guide').onclick = function () {
        if (!w.TMGemBotCoach || !sim.NX) { start('full', 'Guided practice: preform → pavilion (3 laps) → transfer → crown (3 laps)'); return; }
        if (sim.mode === 'prod' && sim.run) { toast('A production run is on the dop — switch to 🎮 Simulation (finish or cancel the run) to practise.', 'error'); return; }
        if (sim.coach) sim.coach.end();
        dock.style.maxHeight = 'none';
        sim.coach = w.TMGemBotCoach.start(coachEnv());
      };
      tools.querySelector('#tmgb-estop').onclick = estop;
      if (openOpts.guide) { openOpts.guide = false; setTimeout(function () { var g = tools.querySelector('#tmgb-guide'); if (g && sim && sim.NX) g.click(); }, 700); }   // opened as "try the tutorial"
      tools.querySelector('#tmgb-tech').onchange = function (e) { sim.tech = e.target.checked; if (sim.tech && M.prompt) { if (M.prompt.kind === 'touch') autoTouch(); else if (M.prompt.kind === 'ok') M.resolve(); } };
      cv.style.touchAction = 'none';
      /* the machine's own touch screen: tap it in 3D (or press 📟) and the camera flies to it; the touch screen opens on it */
      var cvw = b.querySelector('#tmgb-cvw'), ovl = b.querySelector('#tmgb-ovl'), ovs = b.querySelector('#tmgb-ovs'), dock = b.querySelector('#tmgb-dock'), nxsEl = b.querySelector('#tmgb-nxs'), scrMode = false, saved = null, tgt = null, down = null;
      var ray = new T.Raycaster(), v2 = new T.Vector2(), cn = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
      /* screen mode keeps the machine in view: the camera frames the lap, head and screen together, and the touch
         screen opens at about half the view, anchored over the machine's own screen (lower right) */
      /* using the touch screen: look from the front-left of the machine towards the right, at the stone meeting the wheel
         with the index head behind it; the view follows the stone as it moves, and the screen sits in the lower right */
      var _stW = new T.Vector3(), _lpW = new T.Vector3(), _ixW = new T.Vector3();
      function narrowView() { return cv.clientWidth < 560 || cv.clientWidth <= 980 && w.innerWidth <= 980; }
      // frame the index head, the stone and the spot on the wheel under the stone; zooms in as the stone nears the wheel
      function frameTarget(yw, pt) { PP.stone.getWorldPosition(_stW); PP.lap.getWorldPosition(_lpW); PP.index.getWorldPosition(_ixW);
        var lx = Math.max(_lpW.x - GB.lapR * 0.85, Math.min(_lpW.x + GB.lapR * 0.85, _stW.x)), ly = _lpW.y + 0.004;
        var x0 = Math.min(_stW.x, _ixW.x, lx), x1 = Math.max(_stW.x, _ixW.x, lx), y0 = Math.min(_stW.y, _ixW.y, ly), y1 = Math.max(_stW.y, _ixW.y, ly), spread = Math.max(x1 - x0, y1 - y0);
        return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (_stW.z + _lpW.z) / 2, yaw: yw, pitch: pt, dist: Math.max(0.3, spread * 2.1 + 0.12) * (narrowView() ? 1.3 : 1) }; }
      function ovFrac() { var H0 = cv.clientHeight || 1; return narrowView() ? Math.min(0.7, (ovs.offsetHeight || 0) / H0) : 0; }   // phones: the screen covers the bottom of the view
      function screenTarget() { var t0 = frameTarget(-0.82, narrowView() ? 0.34 : 0.27); t0.dist = t0.dist / Math.max(0.4, 1 - ovFrac()) * (narrowView() ? 0.8 : 1); return t0; }
      function enterScreen() { if (scrMode) return; cutMode = false; scrMode = true; saved = { x: focus.x, y: focus.y, z: focus.z, yaw: yaw, pitch: pitch, dist: dist, back: follow }; follow = false; cvw.classList.add('scr'); ovs.appendChild(nxsEl); ovl.classList.add('on'); dock.classList.add('empty'); setTimeout(function () { tgt = screenTarget(); }, 30); }
      function exitScreen() { if (!scrMode) return; scrMode = false; cvw.classList.remove('scr'); ovl.classList.remove('on'); dock.appendChild(nxsEl); dock.classList.remove('empty'); tgt = saved; }
      b.querySelector('#tmgb-scr').onclick = enterScreen; b.querySelector('#tmgb-back3d').onclick = exitScreen; b.querySelector('#tmgb-ovx').onclick = exitScreen;
      function placeOverlay() {
        if (!scrMode || w.innerWidth <= 980) return; PP.screenFace.updateMatrixWorld();
        var W = cv.clientWidth, H = cv.clientHeight, c = new T.Vector3(0, 0, 0).applyMatrix4(PP.screenFace.matrixWorld).project(cam), cx = (c.x + 1) / 2 * W, cy = (1 - c.y) / 2 * H;
        var sc2 = Math.max(0.5, Math.min(1, 0.5 * W / 640, 0.62 * H / 384)), ow = 640 * sc2, oh = 384 * sc2;   // the screen keeps the real 5:3 shape
        var x0 = Math.max(6, W - ow - 10), y0 = Math.max(16, H - oh - 10);   // lower right, leaving the stone and the wheel in view
        ovs.style.left = x0.toFixed(1) + 'px'; ovs.style.top = y0.toFixed(1) + 'px'; ovs.style.width = ow.toFixed(1) + 'px'; ovs.style.transform = 'none'; ovs.style.height = 'auto';
      }
      /* 🎓 guided practice: what the coach can point at and do on the 3D machine */
      function partObj(key) { if (!key) return null; if (key.indexOf('sw.') === 0) return PP.sw && PP.sw[key.slice(3)] ? PP.sw[key.slice(3)].g : null; return { chuck: PP.index, jig: PP.jig, lap: PP.lap, screen: PP.screenFace, stone: PP.stone }[key] || null; }
      function partPos(key) { var o = partObj(key), v = new T.Vector3(); if (!o) return null; o.updateWorldMatrix(true, false); if (key === 'chuck') v.set(-0.024, 0, 0).applyMatrix4(o.matrixWorld); else o.getWorldPosition(v); return v; }
      function look(key, dist0) { var p = partPos(key); if (!p) return; exitScreen(); cutMode = false; cutResume = false; follow = false; tgt = { x: p.x, y: p.y, z: p.z, yaw: 0.55, pitch: 0.3, dist: dist0 || 0.6 }; }
      var markEls = [], markBox = null;
      function markParts(list) { sim.marks = list && list.length ? list : null; if (!sim.marks) { markEls.forEach(function (e) { e.style.display = 'none'; }); if (markBox) { sc.remove(markBox); markBox = null; } } }
      function drawMarks(t) {
        var L = sim.marks || [], rc = cv.getBoundingClientRect();
        while (markEls.length < L.length) { var e = d.createElement('div'); e.className = 'tmco-mark'; cvw.appendChild(e); markEls.push(e); }
        markEls.forEach(function (e, i) { var m = L[i], p = m && partPos(m[0]); if (!p) { e.style.display = 'none'; return; } var q = p.clone().project(cam); if (q.z > 1) { e.style.display = 'none'; return; }
          e.style.display = 'block'; e.textContent = m[1]; e.style.left = ((q.x + 1) / 2 * rc.width).toFixed(0) + 'px'; e.style.top = ((1 - q.y) / 2 * rc.height - 16 - 4 * Math.sin(t / 200)).toFixed(0) + 'px'; });
        var o = L[0] && L[0][0].indexOf('sw.') !== 0 ? partObj(L[0][0]) : null;   // a pulsing box around the part (the switches glow on their own)
        if (o) { if (!markBox || markBox.userData.o !== o) { if (markBox) sc.remove(markBox); markBox = new T.BoxHelper(o, 0xffd84a); markBox.userData.o = o; sc.add(markBox); } markBox.update(); markBox.material.color.setHSL(0.13, 1, 0.5 + 0.25 * Math.sin(t / 180)); }
        else if (markBox) { sc.remove(markBox); markBox = null; }
      }
      var DOP0 = [-0.05, -0.073], dopAnim = null;
      function hideDop(on) { sim.dopHidden = !!on; (PP.dopParts || []).forEach(function (o) { o.visible = !on; }); if (PP.stone) PP.stone.visible = !on; }
      function insertDop() { if (!sim.dopHidden) return; sim.dopHidden = false; (PP.dopParts || []).forEach(function (o) { o.visible = true; }); if (PP.stone) PP.stone.visible = true; dopAnim = { t0: performance.now() }; setLcd(['Dop inserted', 'Collet tightened', '', '']); if (sim.coachEnv && sim.coachEnv.onDopIn) sim.coachEnv.onDopIn(); }
      function stepDop(t) { if (!dopAnim) return; var u = Math.min(1, (t - dopAnim.t0) / 900), off = -0.07 * (1 - u) * (1 - u); (PP.dopParts || []).forEach(function (o, i) { o.position.x = DOP0[i] + off; }); if (PP.stone) PP.stone.position.x = -0.075 + off; if (u >= 1) dopAnim = null; }
      function coachEnv() {
        var env = sim.coachEnv = { host: b.querySelector('#tmgb-coach'), NX: sim.NX, M: M, MOT: MOT, look: look, markParts: markParts, hideDop: hideDop, insertDop: insertDop, lap: function () { return sim.lap; }, setSpeed: setSpeed,
          cutView: function () { cutView(); }, showScreen: function () { if (!scrMode) { cutMode = false; cutResume = false; machineOut(); } },
          autoTouch: function () { var c = contact(M.s.a, M.s.stock); if (M.busy()) return; M.push([{ t: 'y', to: Math.max(M.s.y, c.y + 0.004), v: MOT.vyJog }, { t: 'x', to: c.x, v: MOT.vyJog }, { t: 'y', to: c.y, v: 0.0015 }]); },
          reset: function () { M.clear(); Object.assign(M.s, { x: MOT.xHome, y: MOT.yHome, a: 90, i: 96, spin: 0, flip: 0, lap: false, grit: 'g600', stock: 0.0015, xf: 0 }); setSpeed(1); setLap('g600'); sim.NX.reset();
            PP.setStone({ shape: sim.shape, rough: true }); setLcd(['  Merlins Gem Bot', '     Main Menu', '<     Preform     >', '']); M.apply(16); },
          onEnd: function () { sim.coach = null; dock.style.maxHeight = ''; } };
        return env;
      }
      cv.onpointerdown = function (e) { drag = { x: e.clientX, y: e.clientY }; down = { x: e.clientX, y: e.clientY }; }; cv.onpointerleave = function () { drag = null; down = null; };
      cv.onpointerup = function (e) { drag = null; if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; } down = null;
        var rc = cv.getBoundingClientRect(); v2.set((e.clientX - rc.left) / rc.width * 2 - 1, -(e.clientY - rc.top) / rc.height * 2 + 1); ray.setFromCamera(v2, cam);
        var hs = ray.intersectObject(model, true), pt = hs.length ? hs[0].point : null, sw = new T.Vector3(), lw = new T.Vector3();
        var NS = sim.NX && sim.NX.state, hitSw = null, best = 26, want = swWant(NS);
        if (sim.dopHidden) { var cp = partPos('chuck'), cq = cp.clone().project(cam), cpx = Math.hypot((cq.x - v2.x) * rc.width / 2, (cq.y - v2.y) * rc.height / 2); if (cpx < 60 || (pt && pt.distanceTo(cp) < 0.06)) { insertDop(); return; } }
        if (PP.sw) Object.keys(PP.sw).forEach(function (k) { var wp = new T.Vector3(); PP.sw[k].g.getWorldPosition(wp); var near = !!pt && pt.distanceTo(wp) < 0.02; wp.project(cam);   // within ~26 px on screen counts (the switch you should press next: ~44 px)
          var px = Math.hypot((wp.x - v2.x) * rc.width / 2, (wp.y - v2.y) * rc.height / 2), lim = k === want ? 44 : best; if (near || (NS && NS.page === 'switch' && px < lim)) { if (near || px < best || k === want) { best = near ? 0 : Math.min(best, px); hitSw = k; } } });
        if (hitSw) {   // a limit switch: click it during the Switch Test (SETTINGS → Switch Test) to prove it works
          var L0 = PP.sw[hitSw].lever; L0.rotation.z = 0; setTimeout(function () { L0.rotation.z = 0.18; }, 250);
          if (NS && NS.page === 'switch') { sim.NX.act('sw:' + hitSw); var NSa = sim.NX.state; if (NSa.swMsg && /first/.test(NSa.swMsg)) toast(NSa.swMsg + ' — the program checks them in order: Angle Set, then Y, then X.', 'error'); } else toast('That\'s the ' + hitSw + ' limit switch — open SETTINGS → Switch Test on the touch screen to test it.');
          return;
        }
        if (!pt) return;
        PP.screenFace.getWorldPosition(sw); PP.lap.getWorldPosition(lw);
        if (pt.distanceTo(sw) < 0.11) enterScreen();                                                                  // tapped the touch screen
        else if (Math.hypot(pt.x - lw.x, pt.z - lw.z) < GB.lapR + 0.035 && Math.abs(pt.y - lw.y) < 0.05) cutView(); };   // tapped the lap
      /* tap the lap: the camera closes in on the stone where it meets the wheel and follows it; a home move pulls
         back out so you can watch the axes travel, and the close-up comes back when the lap starts again */
      var stoneW = new T.Vector3(), lapW = new T.Vector3(), cutMode = false, cutResume = false, cutT = 0;
      // the close-up remembers how you last framed it (drag / zoom while in it); default a little to the left
      function cutPref() { try { var v = JSON.parse(localStorage.getItem('tmgb.cutView') || 'null'); if (v && isFinite(v.yaw)) return v; } catch (_) {} return { yaw: 0.35, pitch: 0.3, dist: 0.2 }; }
      function saveCut() { if (!cutMode || cutT < 90) return; try { localStorage.setItem('tmgb.cutView', JSON.stringify({ yaw: yaw, pitch: pitch, dist: dist })); } catch (_) {} }
      function cutView() { exitScreen(); tgt = null; follow = false; cutMode = true; cutResume = true; cutT = 0; }
      function machineOut() { cutMode = false; follow = false; tgt = { x: 0.06, y: 0.32, z: 0.02, yaw: 0.5, pitch: 0.3, dist: 1.45 }; }
      sim.onHome = function () { if ((cutMode || follow) && !scrMode) machineOut(); };
      M.on('lap', function (s) { if (s.lap && cutResume && !cutMode && !scrMode) cutView(); });
      cv.onpointermove = function (e) { if (!drag || scrMode) return; yaw -= (e.clientX - drag.x) * 0.008; pitch = Math.max(-0.1, Math.min(1.3, pitch + (e.clientY - drag.y) * 0.006)); drag = { x: e.clientX, y: e.clientY }; if (cutMode) { cutT = 90; saveCut(); } };
      cv.addEventListener('wheel', function (e) { e.preventDefault(); dist = Math.max(0.1, Math.min(2.2, dist * (e.deltaY > 0 ? 1.1 : 0.9))); if (cutMode) { cutT = 90; saveCut(); } }, { passive: false });
      cv.addEventListener('touchstart', function (e) { if (e.touches.length === 2) pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }, { passive: true });
      cv.addEventListener('touchmove', function (e) { if (e.touches.length === 2 && pinch) { var q = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); dist = Math.max(0.1, Math.min(2.2, dist * pinch / Math.max(1, q))); pinch = q; drag = null; if (cutMode) { cutT = 90; saveCut(); } } }, { passive: true });
      var last = performance.now(), lastUi = 0, lastLive = null;
      (function loop(t) {
        raf = requestAnimationFrame(loop); if (!sim || !cv.isConnected) { cancelAnimationFrame(raf); return; }
        var dt = Math.min(100, t - last); last = t;
        var r = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.floor(r * R.getPixelRatio()) || cv.height !== Math.floor(h * R.getPixelRatio())) { R.setSize(r, h, false); cam.aspect = r / h; cam.updateProjectionMatrix(); if (scrMode) tgt = screenTarget(); }
        if (cutMode && PP.stone) { PP.stone.getWorldPosition(stoneW); PP.lap.getWorldPosition(lapW);   // the cutting zone on the lap, under the stone
          var fx = Math.max(lapW.x - 0.085, Math.min(lapW.x + 0.085, stoneW.x)) - 0.03, fy = lapW.y + 0.008 + Math.max(0, Math.min(0.02, stoneW.y - lapW.y));
          focus.x += (fx - focus.x) * 0.12; focus.y += (fy - focus.y) * 0.12; focus.z += (lapW.z - focus.z) * 0.12;
          var CP = cutPref(); if (cutT++ < 90) { dist += (CP.dist - dist) * 0.07; pitch += (CP.pitch - pitch) * 0.07; yaw += (Math.atan2(Math.sin(CP.yaw - yaw), Math.cos(CP.yaw - yaw))) * 0.07; } }
        if (tgt) { var kk = 0.14; focus.x += (tgt.x - focus.x) * kk; focus.y += (tgt.y - focus.y) * kk; focus.z += (tgt.z - focus.z) * kk; yaw += (Math.atan2(Math.sin(tgt.yaw - yaw), Math.cos(tgt.yaw - yaw))) * kk; pitch += (tgt.pitch - pitch) * kk; dist += (tgt.dist - dist) * kk;
          if (Math.abs(tgt.dist - dist) < 0.002 && Math.abs(tgt.x - focus.x) < 0.001 && Math.abs(tgt.y - focus.y) < 0.001) { if (tgt.back) follow = true; if (!scrMode) tgt = null; } }
        if (follow) { var hf2 = frameTarget(yaw, pitch);   // the head close-up: over the wheel, at the front of the index head — wheel, index gear and stone together
          focus.x += (hf2.x - focus.x) * 0.1; focus.y += (hf2.y - focus.y) * 0.1; focus.z += (hf2.z - focus.z) * 0.1; }
        if (scrMode) tgt = screenTarget();
        cam.position.set(focus.x + Math.sin(yaw) * Math.cos(pitch) * dist, focus.y + Math.sin(pitch) * dist, focus.z + Math.cos(yaw) * Math.cos(pitch) * dist); cam.lookAt(focus.x, focus.y, focus.z);
        if (live && live.stage && live.stage !== lastLive) { lastLive = live.stage; liveDrive(M, live.stage); }
        M.update(dt); if (PP.carve) PP.carve(M.s);
        if (t - lastUi > 250) { lastUi = t; var s = M.s, c = contact(s.a);
          ax.textContent = 'X ' + Math.round((MOT.xHome - s.x) * 21000) + '  Y ' + Math.round((MOT.yHome - s.y) * 40000) + '  P ' + s.a.toFixed(2) + '°  Index ' + Math.round(s.i) + '  ' + (s.lap ? (GRIT[s.grit] || {}).name : 'lap stopped');
          pg.style.width = (M.total ? Math.min(100, M.done / M.total * 100) : 0).toFixed(1) + '%';
          if (M.prompt && M.prompt.kind === 'touch') { var okb = np.querySelector('#tmgb-ok'), ct = np.querySelector('#tmgb-ct'), on = M.atContact(); if (okb) okb.disabled = !on; if (ct) ct.textContent = on ? '🟢 Stone is touching the lap' : '⚪ Not touching yet — bring it left and down to the lap'; }
          if (!M.busy() && !M.prompt && sim.prog) { st.textContent = '✔ ' + sim.prog + ' — done.'; sim.prog = null; menuShow(); }
        }
        if (PP.sw && sim.NX && sim.NX.state) { var NS2 = sim.NX.state, on = NS2.page === 'switch', pulse = 0.5 + 0.5 * Math.sin(t / 220);
          var want = swWant(NS2);
          if (on && !sim._swView) { sim._swView = true; exitScreen(); cutMode = false; follow = false; tgt = { x: 0.08, y: 0.42, z: 0.02, yaw: 0.55, pitch: 0.32, dist: 1.25 }; toast('Switch Test: press START TEST, then click the glowing switch — Angle Set, then Y, then X', 'info'); }
          if (!on) { sim._swView = false; sim._swWant = null; }
          if (on && want && sim._swWant !== want) { sim._swWant = want; look('sw.' + want, 0.42); }
          if (on && !sim.coach) sim.marks = want ? [['sw.' + want, '👆 ' + ({ angle: '1. Angle Set switch', y: '2. Y axis switch', x: '3. X axis switch' })[want]]] : null; else if (!on && !sim.coach && sim.marks && /^sw\./.test(sim.marks[0][0])) sim.marks = null;
          Object.keys(PP.sw).forEach(function (k) { var mm = PP.sw[k].m, ok2 = NS2.switches && NS2.switches[k]; mm.emissive.setHex(on && ok2 ? 0x22aa44 : 0x000000); if (on && k === want) mm.emissive.setRGB(1.3, 0.75, 0); PP.sw[k].g.scale.setScalar(1); }); }   // switches just light up (no growing/pulsing)
        stepDop(t); drawMarks(t);
        if (scrMode) { var VW = cv.clientWidth, VH = cv.clientHeight, nv = narrowView(); cam.setViewOffset(VW, VH, nv ? 0 : VW * 0.2, nv ? VH * ovFrac() / 2 : VH * 0.03, VW, VH); }   // the stone sits up and left of the screen
        else if (cam.view && cam.view.enabled) cam.clearViewOffset();
        R.render(sc, cam); placeOverlay();
      })(performance.now());
    }).catch(function () { b.querySelector('#tmgb-cv').replaceWith(Object.assign(d.createElement('div'), { className: 'mut', textContent: '3D view unavailable.' })); });
  }
  /* One machine in your factory — the same 3D Gem Bot Mini, driven live by that bot's real job (real speed). */
  /* Factory machine status (job, hands-on step, mount a stone) shown above the same Machine view + touch screen */
  function factoryStatus(b, botId) {
    var job = null, info = b.querySelector('#bt-info');
    b.querySelector('#bt-back').onclick = function () { close(); if (w.TMFactory3D && !w.__tmFactoryOpen) w.TMFactory3D.open(); };
    function tend(a, body) { var p = me(); api().post('/factory/' + a, Object.assign({ userId: p.userId }, body)).then(function (r) { toast('🧑‍🔧 On it', 'success'); render(r); }).catch(function (e) { toast(e.message || 'Failed', 'error'); }); }
    function render(st) {
      var bt = (st.bots || []).find(function (x) { return x.id === botId; }); if (!bt) { info.textContent = 'This Gem Bot is not in your factory.'; return; }
      job = bt.job; var now = Date.now();
      var stTxt = !job ? '💤 Idle' : job.state === 'waiting' ? '<span style="color:#ffb020">⏳ Needs a person</span>' : job.state === 'tech' ? '<span style="color:#30ff70">👷 Someone is on it</span>' : '<span style="color:#2bd4ff">⚙️ Running on its own</span>';
      info.innerHTML = stTxt + (job ? '<br>Stone: <b>' + esc(job.stone) + '</b> (' + (job.carats || '?') + ' ct)' + (job.pattern ? ' · ' + esc(job.pattern) : '') + '<br>Step ' + (job.step + 1) + ' of ' + job.steps + ': <b>' + esc(job.stageLabel) + '</b>' + (job.state !== 'waiting' && job.stageEnd ? '<br>This step done in ' + dur(job.stageEnd - now) : '') + '<br>Stone done in about ' + dur(job.end - now) : '<br>' + (st.roughWaiting || 0) + ' rough stones waiting.')
        + '<div class="row" style="margin-top:6px">' + (job && job.state === 'waiting' ? '<button class="btn go" id="bt-tend">🧑‍🔧 Do it yourself</button>' : '') + (!job ? '<button class="btn go" id="bt-cut">💎 Mount a rough stone & start</button>' : '') + '</div>';
      var tb = info.querySelector('#bt-tend'); if (tb) tb.onclick = function () { tend('tend', { machineId: botId }); };
      var cb = info.querySelector('#bt-cut'); if (cb) cb.onclick = function () { tend('cut', { botId: botId }); };
      if (sim && sim.PP) { var L = job ? String(job.stageLabel) : 'Idle'; sim.PP.setLcd([botId.slice(0, 20), L.slice(0, 20), L.slice(20, 40), job ? (job.state === 'waiting' ? 'Waiting for operator' : job.state === 'tech' ? 'Operator working' : 'Running') : 'Ready']); sim.PP.setTodo(['#' + (job ? (job.state === 'waiting' ? 'NEEDS A PERSON' : 'RUNNING') : 'IDLE'), L.slice(0, 28), L.slice(28, 56), job ? 'Step ' + (job.step + 1) + ' of ' + job.steps : ''], ''); }
    }
    function poll() { var p = me(); api().get('/factory/state?userId=' + encodeURIComponent(p.userId)).then(render).catch(function () {}); }
    poll(); var iv = setInterval(function () { if (!sim || !info.isConnected) { clearInterval(iv); return; } poll(); }, 10000);
  }
  function botTab(b, botId) {
    b.innerHTML = '<div class="row"><button class="btn" id="bt-back">⬅ Back to the factory</button><b style="color:#8fb8ff;font-size:15px">🤖 ' + esc(botId) + ' · Gem Bot Mini</b></div><canvas id="tmgb-cv" style="margin-top:6px"></canvas><div class="card" id="bt-info">Loading…</div><div class="card mut" style="font-size:12px;line-height:1.45">' + DISCLAIMER + '</div>';
    sim = { bot: botId }; var job = null, info = b.querySelector('#bt-info');
    b.querySelector('#bt-back').onclick = function () { close(); if (w.TMFactory3D && !w.__tmFactoryOpen) w.TMFactory3D.open(); };
    function tend(a, body) { var p = me(); api().post('/factory/' + a, Object.assign({ userId: p.userId }, body)).then(function (r) { toast('🧑‍🔧 On it', 'success'); render(r); }).catch(function (e) { toast(e.message || 'Failed', 'error'); }); }
    function render(st) {
      var bt = (st.bots || []).find(function (x) { return x.id === botId; }); if (!bt) { info.textContent = 'This Gem Bot is not in your factory.'; return; }
      job = bt.job; var now = Date.now();
      var stTxt = !job ? '💤 Idle' : job.state === 'waiting' ? '<span style="color:#ffb020">⏳ Needs a person</span>' : job.state === 'tech' ? '<span style="color:#30ff70">👷 Someone is on it</span>' : '<span style="color:#2bd4ff">⚙️ Running on its own</span>';
      info.innerHTML = stTxt + (job ? '<br>Stone: <b>' + esc(job.stone) + '</b> (' + (job.carats || '?') + ' ct)' + (job.pattern ? ' · ' + esc(job.pattern) : '') + '<br>Step ' + (job.step + 1) + ' of ' + job.steps + ': <b>' + esc(job.stageLabel) + '</b>' + (job.state !== 'waiting' && job.stageEnd ? '<br>This step done in ' + dur(job.stageEnd - now) : '') + '<br>Stone done in about ' + dur(job.end - now) : '<br>' + (st.roughWaiting || 0) + ' rough stones waiting.')
        + '<div class="row" style="margin-top:6px">' + (job && job.state === 'waiting' ? '<button class="btn go" id="bt-tend">🧑‍🔧 Do it yourself</button>' : '') + (!job ? '<button class="btn go" id="bt-cut">💎 Mount a rough stone & start</button>' : '') + '</div>';
      var tb = info.querySelector('#bt-tend'); if (tb) tb.onclick = function () { tend('tend', { machineId: botId }); };
      var cb = info.querySelector('#bt-cut'); if (cb) cb.onclick = function () { tend('cut', { botId: botId }); };
      if (sim && sim.PP) { var L = job ? String(job.stageLabel) : 'Idle'; sim.PP.setLcd([botId.slice(0, 20), L.slice(0, 20), L.slice(20, 40), job ? (job.state === 'waiting' ? 'Waiting for operator' : job.state === 'tech' ? 'Operator working' : 'Running') : 'Ready']); sim.PP.setTodo(['#' + (job ? (job.state === 'waiting' ? 'NEEDS A PERSON' : 'RUNNING') : 'IDLE'), L.slice(0, 28), L.slice(28, 56), job ? 'Step ' + (job.step + 1) + ' of ' + job.steps : ''], ''); }
    }
    function poll() { var p = me(); api().get('/factory/state?userId=' + encodeURIComponent(p.userId)).then(render).catch(function () {}); }
    poll(); var iv = setInterval(function () { if (!sim || !info.isConnected) { clearInterval(iv); return; } poll(); }, 10000);
    loadThree().then(function (T) {
      var cv = b.querySelector('#tmgb-cv'); if (!cv) return;
      var R = new T.WebGLRenderer({ canvas: cv, antialias: true }); R.setPixelRatio(Math.min(2, w.devicePixelRatio || 1));
      var sc = new T.Scene(); sc.background = new T.Color(0x05070d); var cam = new T.PerspectiveCamera(38, 1, 0.01, 12);
      sc.add(new T.HemisphereLight(0xdfe8ff, 0x101018, 0.75)); var dl = new T.DirectionalLight(0xffffff, 0.9); dl.position.set(1, 2, 1.5); sc.add(dl);
      var floor = new T.Mesh(new T.CircleGeometry(1.2, 40), new T.MeshStandardMaterial({ color: 0x0c1220, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; sc.add(floor);
      var model = buildModel(T); sc.add(model); sim.PP = model.userData.parts; sim.PP.setStone({ shape: 'round' });
      var yaw = 0.5, pitch = 0.3, dist = 1.45, drag = null; cv.style.touchAction = 'none';
      cv.onpointerdown = function (e) { drag = { x: e.clientX, y: e.clientY }; }; cv.onpointerup = cv.onpointerleave = function () { drag = null; };
      cv.onpointermove = function (e) { if (!drag) return; yaw -= (e.clientX - drag.x) * 0.008; pitch = Math.max(-0.1, Math.min(1.3, pitch + (e.clientY - drag.y) * 0.006)); drag = { x: e.clientX, y: e.clientY }; };
      cv.addEventListener('wheel', function (e) { e.preventDefault(); dist = Math.max(0.35, Math.min(2.2, dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
      var last = performance.now();
      (function loop(t) { raf = requestAnimationFrame(loop); if (!sim || !cv.isConnected) { cancelAnimationFrame(raf); return; }
        var dt = Math.min(100, t - last); last = t; var r = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.floor(r * R.getPixelRatio())) { R.setSize(r, h, false); cam.aspect = r / h; cam.updateProjectionMatrix(); }
        cam.position.set(0.06 + Math.sin(yaw) * Math.cos(pitch) * dist, 0.32 + Math.sin(pitch) * dist, 0.02 + Math.cos(yaw) * Math.cos(pitch) * dist); cam.lookAt(0.06, 0.32, 0.02);
        driveBot(model, job, dt); R.render(sc, cam); })(performance.now());
    }).catch(function () {});
  }
  // Live link: what the real machine prints on USB drives the same engine
  function liveDrive(M, stage) {
    M.clear();
    if (stage === 'home') M.push(seqHome());
    else if (stage === 'preform') M.push(seqCloseTo(90).concat([{ t: 'lap', on: true, grit: 'g600' }, { t: 'x', to: contact(90).x }, { t: 'y', to: contact(90).y }, { t: 'round', dur: 1200, rps: 1.2, drop: 0, steps: 60 }]));
    else if (/cut|polish/.test(stage)) { var a = /crown/.test(stage) ? 35 : 41, c = contact(a); M.push([{ t: 'lap', on: true, grit: /polish/.test(stage) ? 'pol' : 'g600' }, { t: 'a', to: a }, { t: 'x', to: c.x }, { t: 'y', to: c.y }]); }
    else if (stage === 'idle') M.push([{ t: 'lap', on: false }]);
  }

  /* ── Factory dashboard (the 3D walk-through lives in tm-factory3d.js) ── */
  function factoryTab(b) {
    var p = me();
    api().get('/factory/state?userId=' + encodeURIComponent(p.userId)).then(function (s) {
      if (!s.unlocked) {
        b.innerHTML = '<div class="card"><b style="color:#8fb8ff;font-size:16px">🏭 The Gem Bot Factory</b><p>A futuristic warehouse: a <b>3D print farm</b> prints the parts for Gem Bot Minis, your <b>technicians</b> assemble them, and a hall of <b>Gem Bots</b> cuts your rough stones around the clock — in real time.</p>'
          + '<ul class="mut"><li>Up to ' + s.rules.maxPrinters + ' printers and ' + s.rules.maxBots + ' Gem Bots, all run from one control system.</li><li>Each technician runs ' + s.rules.perNpc + ' machines at a time.</li><li>One Gem Bot needs ' + s.bomTotal.pieces + ' printed parts (' + Math.round(s.bomTotal.minutes / 60) + ' printer-hours, ' + (s.bomTotal.grams / 1000).toFixed(2) + ' kg of filament) plus an electronics kit, then 6 h of assembly.</li><li>Printers are built from copper and aluminum bars.</li></ul>'
          + '<p>Opens at <b>level ' + s.rules.levelReq + '</b> for <b>' + fmt(s.rules.unlockGold) + ' gold + ' + fmt(s.rules.unlockTm) + ' Energy</b>' + (s.owner ? ' (half price — you own a real Gem Bot!)' : '') + '.</p>' + '<p class="mut">👑 Members only — the factory is a long-term, multi-month build: printers, technicians and every Gem Bot are earned over time.' + (s.member === false ? ' <b style="color:#ffb020">Become a member to open it.</b>' : '') + '</p>'
          + '<button class="btn go" id="fx-unlock">🏭 Open my factory</button></div>';
        b.querySelector('#fx-unlock').onclick = function () { act('unlock'); };
        return;
      }
      var printing = s.printers.filter(function (x) { return x.job; }).length, cutting = s.bots.filter(function (x) { return x.job; }).length;
      var stBadge = function (j) { return j.state === 'waiting' ? '<span title="Waiting for a technician" style="color:#ffb020">⏳</span>' : j.state === 'tech' ? '<span title="A technician is working on it" style="color:#30ff70">👷</span>' : '<span title="Running on its own" style="color:#2bd4ff">⚙️</span>'; };
      var h = '<div class="card mut" style="font-size:12px">👷 <b style="color:#dfe9ff">' + (s.techniciansBusy || 0) + ' of ' + (s.technicians || 0) + '</b> technicians busy · ⏳ <b style="color:#ffb020">' + (s.waitingForTech || 0) + '</b> machines waiting for a person. Like the real thing, every Gem Bot needs a person to set the stone to the wheel for each tier, swap laps, transfer the stone and re-glue it if it comes off the dop; every printer needs someone to start prints, take parts off the plate and clear failed prints or clogged nozzles. One technician can mind up to 10 machines — hire more if machines are waiting.</div>'
        + '<div class="row"><button class="btn go" id="fx-3d">🚪 Enter the 3D factory</button><span class="mut">Technicians ' + s.npcs + ' · capacity ' + s.npcCapacity + ' machines · busy ' + s.busy + '</span></div>'
        + '<div class="card"><div class="row" style="justify-content:space-between"><div>🖨️ <b>' + s.printers.length + '</b>/' + s.rules.maxPrinters + ' printers (' + printing + ' printing)</div><div>🤖 <b>' + s.bots.length + '</b>/' + s.rules.maxBots + ' Gem Bots (' + cutting + ' cutting)</div><div>🧵 ' + (s.filamentG / 1000).toFixed(2) + ' kg filament</div><div>🟠 ' + s.mats.copper + ' copper · ⚪ ' + s.mats.aluminum + ' aluminum bars</div></div>'
        + '<div class="mut" style="margin-top:4px">Made so far: ' + fmt(s.made.parts) + ' parts · ' + s.made.bots + ' Gem Bots · ' + fmt(s.made.gems) + ' gems · ' + s.roughWaiting + ' rough stones waiting</div></div>'
        + museumCards(s) + productionCards(s)
        + '<div class="card row" style="justify-content:space-between"><div>💎 Gem Bots are cutting: <b>' + esc(s.pattern ? s.pattern.n + ' (' + s.pattern.f + ' facets)' : s.design) + '</b></div><button class="btn" id="fx-dz">📐 Choose a design</button></div>'
        + '<div class="card"><b>Actions</b><div class="row" style="margin-top:6px">'
        + '<button class="btn" data-a="hire">👷 Hire technician (' + fmt(s.rules.npcHire) + ' gold)</button>'
        + '<button class="btn" data-a="buy-filament" data-kg="10">🧵 Buy 10 kg filament (' + fmt(s.rules.filamentKgGold * 10) + ')</button>'
        + '<button class="btn" data-a="buy-bars" data-kind="copper" data-qty="10">🟠 Buy 10 copper bars (' + fmt(s.rules.barGold.copper * 10) + ')</button>'
        + '<button class="btn" data-a="buy-bars" data-kind="aluminum" data-qty="10">⚪ Buy 10 aluminum bars (' + fmt(s.rules.barGold.aluminum * 10) + ')</button>'
        + '<button class="btn" data-a="deposit-bars" data-kind="copper">⬇️ Copper bars from vault</button>'
        + '<button class="btn" data-a="build-printer"' + (s.building ? ' disabled' : '') + '>🔩 Build a printer (' + s.rules.printer.copper + ' Cu + ' + s.rules.printer.aluminum + ' Al + ' + fmt(s.rules.printer.gold) + ' gold)</button></div>'
        + (s.building ? '<div class="mut">🔩 Printer being built — ready in ' + dur(s.building.end - s.now) + '</div>' : '')
        + (s.assembly ? '<div class="mut">🔧 Gem Bot on the assembly bench — ready in ' + dur(s.assembly.end - s.now) + '</div>' : '')
        + '<div class="row" style="margin-top:6px"><label class="mut"><input type="checkbox" id="fx-ap" ' + (s.auto.print ? 'checked' : '') + ' style="width:auto"> auto-print parts</label><label class="mut"><input type="checkbox" id="fx-aa" ' + (s.auto.assemble ? 'checked' : '') + ' style="width:auto"> auto-assemble</label><label class="mut"><input type="checkbox" id="fx-ac" ' + (s.auto.cut ? 'checked' : '') + ' style="width:auto"> auto-cut rough stones</label></div></div>'
        + '<div class="card"><b>Parts for the next Gem Bot</b><table><tr><th>Part</th><th>Have</th><th>Print time</th></tr>' + s.bom.map(function (pt) { var have = s.parts[pt.id] || 0; return '<tr><td>' + esc(pt.name) + '</td><td style="color:' + (have >= pt.qty ? '#7cff9b' : '#ffd86b') + '">' + have + '/' + pt.qty + '</td><td>' + dur(pt.minutes * 60000) + ' each</td></tr>'; }).join('') + '</table><div class="mut">Plus a kit: ' + s.rules.botKit.copper + ' copper bars (wiring), ' + s.rules.botKit.aluminum + ' aluminum bars (extrusions & lap plate) and ' + fmt(s.rules.botKit.gold) + ' gold (steppers, Arduino Mega, touch screen, lap motor).</div></div>'
        + '<div class="card"><b>Gem Bots</b>' + (s.bots.length ? '<table>' + s.bots.map(function (m) { return '<tr><td>' + esc(m.id) + '</td><td>' + (m.job ? stBadge(m.job) + ' ' + esc(m.job.stone) + ' ' + (m.job.carats || '') + 'ct — ' + esc(m.job.stageLabel) + '<div class="bar"><span style="width:' + ((m.job.step / m.job.steps) * 100).toFixed(0) + '%"></span></div>' : '<span class="mut">idle</span>') + '</td><td>' + (m.job ? 'done in ~' + dur(m.job.end - s.now) : '') + '</td></tr>'; }).join('') + '</table>' : '<div class="mut">No Gem Bots yet — the printers are making the first set of parts.</div>') + '</div>'
        + '<div class="card"><b>Printers</b><table>' + s.printers.slice(0, 40).map(function (m) { return '<tr><td>' + esc(m.id) + '</td><td>' + (m.job ? stBadge(m.job) + ' ' + esc(m.job.label) + '<div class="bar"><span style="width:' + (m.job.pct * 100).toFixed(0) + '%"></span></div>' : '<span class="mut">idle</span>') + '</td><td>' + (m.job && m.job.state !== 'waiting' && m.job.stepEnd ? dur(m.job.stepEnd - s.now) : '') + '</td></tr>'; }).join('') + '</table></div>'
        + '<div class="card"><b>Factory log</b>' + s.log.map(function (l) { return '<div class="mut">' + new Date(l.at).toLocaleString() + ' — ' + esc(l.m) + '</div>'; }).join('') + '</div>';
      b.innerHTML = h;
      var fdz = b.querySelector('#fx-dz'); if (fdz) fdz.onclick = function () { show('designs'); };
      b.querySelector('#fx-3d').onclick = function () { if (w.TMFactory3D) { close(); w.TMFactory3D.open(); } else toast('3D factory loading…'); };
      b.querySelectorAll('[data-a]').forEach(function (x) { x.onclick = function () { act(x.getAttribute('data-a'), { kg: x.getAttribute('data-kg'), kind: x.getAttribute('data-kind'), qty: x.getAttribute('data-qty') }); }; });
      ['ap', 'aa', 'ac'].forEach(function (k, i) { b.querySelector('#fx-' + k).onchange = function () { var o = {}; o[['print', 'assemble', 'cut'][i]] = this.checked; act('auto', o); }; });
      wireProduction(b, s);
      if (s.showroom && s.showroom.pendingTm >= 1 && !factoryTab._auto) { factoryTab._auto = 1; setTimeout(function () { factoryTab._auto = 0; }, 60000); var col = b.querySelector('#fx-collect'); if (col) col.click(); }   // showroom pays out when you check on your factory
    }).catch(function (e) { b.innerHTML = '<div class="card">' + esc(e.message || 'Could not load the factory') + '</div>'; });
  }
  /* ── production: electricity, rough supply, Merlin's jewelry and the showroom (game-api gembot.js) ── */
  function productionCards(s) {
    var P = s.power || {}, SR = s.showroom || { pieces: [] }, cut = s.cutGems || [];
    var running = s.bots.filter(function (x) { return x.job; }).length;
    var h = '<div class="card"><b>⚡ Power & rough</b><div class="mut" style="margin:4px 0">Every Gem Bot runs a lap motor, three steppers and lights: about <b>' + fmt(P.perHourPerBot) + ' gold an hour</b> of electricity while it cuts (≈' + fmt(P.perStone) + ' gold per stone in the current design), paid from the power reserve when a cut starts. Rough stones come from your Gems inventory' + (s.feedVault ? ', then from gem rough in your <b>Market Vault</b> (' + fmt(s.vaultRough) + ' there)' : '') + '.</div>'
      + '<div class="row"><div>🔋 Reserve <b style="color:' + (P.out ? '#ff8a80' : '#7cff9b') + '">' + fmt(P.gold) + '</b> gold · ' + running + ' cutting now · ' + fmt(P.used) + ' used so far</div></div>'
      + '<div class="row" style="margin-top:6px"><button class="btn" data-pw="5000">⚡ +5,000 gold</button><button class="btn" data-pw="25000">⚡ +25,000</button><button class="btn" data-pw="100000">⚡ +100,000</button></div>'
      + '<div class="row" style="margin-top:6px"><label class="mut"><input type="checkbox" id="fx-apw" ' + (P.auto ? 'checked' : '') + ' style="width:auto"> auto-power (buy 24 h of electricity from my gold when it runs out)</label><label class="mut"><input type="checkbox" id="fx-afv" ' + (s.feedVault ? 'checked' : '') + ' style="width:auto"> take rough from my Market Vault</label></div>'
      + (P.out ? '<div style="color:#ff8a80;margin-top:4px">⚡ Out of power — Gem Bots are waiting.</div>' : '') + (s.roughWaiting || s.vaultRough || !s.bots.length ? '' : '<div style="color:#ffb020;margin-top:4px">💎 No rough stones — mine gems, ship gem rough to your Market Vault, or buy rough from other players.</div>') + '</div>';
    var BO = SR.boosts || {}, AB = SR.abilities || [], CP = SR.casePrice || {};
    h += '<div class="card"><b>🧙 Merlin\'s jewelry & the showroom</b><div class="mut" style="margin:4px 0">Finished cut stones go to your <b>Gems</b> inventory, or to <b>Merlin</b>. For ' + Math.round(SR.feePct * 100) + '% of the stone\'s value (min ' + fmt(SR.feeMin) + ' gold) he crafts it into a piece worth ' + SR.valueMult + '× the loose stone. That takes time on his bench: <b>' + (SR.craftHours || []).map(function (hh, i) { return (TIERN[i] || '') + ' ' + (hh < 1 ? hh * 60 + ' min' : hh + ' h'); }).join(' · ') + '</b>. Finished pieces float on lit pedestals around the factory walls. Each earns Energy every day by its rarity and lends the factory a <b>special ability</b>. The rarer the stone, the finer and more complex the cut, the more it earns, so put your best pieces on display. A piece can also go to your Market Vault, back to storage, or to a camp worker.</div>'
      + '<div class="row" style="flex-wrap:wrap;gap:6px;margin:4px 0">' + AB.map(function (a) { return '<span style="border:1px solid rgba(124,255,155,.35);border-radius:10px;padding:3px 8px">' + a.icon + ' ' + esc(a.name) + ' <b style="color:#7cff9b">+' + (BO[a.id] || 0) + '%</b> <span class="mut">/ ' + a.cap + '%</span></span>'; }).join('') + '</div>'
      + '<div class="row" style="justify-content:space-between;margin-top:4px"><div>🕯️ <b>' + SR.pieces.length + '</b>/' + SR.cases + ' pedestals (' + (SR.maxCases || 72) + ' max)</div>' + (SR.cases < (SR.maxCases || 72) ? '<button class="btn" id="fx-case">🕯️ Add a pedestal — ' + fmt(CP.gold) + ' gold + ' + fmt(CP.tm) + ' Energy</button>' : '') + '</div>'
      + ((SR.queue || []).length ? '<div style="margin-top:6px"><b>On Merlin\'s bench</b></div>' + SR.queue.map(function (q, i) { var left = Math.max(0, q.end - Date.now()), tot = Math.max(1, q.end - q.start), pct = i === 0 ? Math.max(0, Math.min(100, (1 - left / tot) * 100)) : 0; return '<div class="mut">' + (q.icon || '💎') + ' ' + esc(q.stone) + ' ' + (q.carats || '?') + ' ct → <b style="color:' + q.tierColor + '">' + esc(q.tierName) + '</b> · ' + (i === 0 ? 'ready in ' + dur(left) : 'waiting (' + dur(q.end - Math.max(Date.now(), q.start)) + ')') + '<div class="bar"><span style="width:' + pct.toFixed(0) + '%"></span></div></div>'; }).join('') : '')
      + '<div class="row"><label class="mut"><input type="radio" name="fx-out" value="inventory" ' + (s.output !== 'merlin' ? 'checked' : '') + ' style="width:auto"> cut stones → my Gems</label><label class="mut"><input type="radio" name="fx-out" value="merlin" ' + (s.output === 'merlin' ? 'checked' : '') + ' style="width:auto"> cut stones → Merlin → showroom (automatic, pays his fee)</label></div>'
      + '<div class="row" style="margin-top:6px;justify-content:space-between"><div>💍 <b>' + SR.pieces.length + '</b>/' + SR.cases + ' on display · earning <b style="color:#7cff9b">' + fmt(SR.tmPerDay, 2) + ' Energy/day</b> · ready <b style="color:#ffd86b">' + fmt(SR.pendingTm, 2) + ' Energy</b></div><button class="btn go" id="fx-collect"' + (SR.pendingTm > 0 ? '' : ' disabled') + '>⚡ Collect</button></div>';
    if (SR.pieces.length) h += '<table style="margin-top:6px"><tr><th>Piece</th><th>Value</th><th>Energy/day</th><th></th></tr>' + SR.pieces.map(function (pc) { return '<tr><td>' + (pc.icon || '💍') + ' <b style="color:' + pc.tierColor + '">' + esc(pc.tierName) + '</b> ' + esc(pc.name) + ' <span class="mut">' + (pc.carats ? pc.carats + ' ct ' : '') + esc(pc.quality || '') + (pc.metal ? ' · ' + esc(pc.metal) : '') + (pc.by === 'you' ? ' · your workshop' : '') + '</span><div class="mut">' + (pc.abilities || []).map(function (a) { return a.icon + ' ' + esc(a.text); }).join(' · ') + '</div></td><td>' + fmt(pc.valueGold) + '</td><td style="color:#7cff9b">' + fmt(pc.tmPerDay, 2) + '</td><td><button class="btn" title="To storage" data-store="' + esc(pc.id) + '">🗄️</button>' + (pc.toVault ? '<button class="btn" title="' + (pc.by === 'you' ? 'Back to jewelry box' : 'To Market Vault') + '" data-rm="' + esc(pc.id) + '">📦</button>' : '') + '</td></tr>'; }).join('') + '</table>';
    if ((SR.storage || []).length) h += '<div style="margin-top:6px"><b>Factory storage</b> <span class="mut">— not on display, not earning</span></div><table>' + SR.storage.map(function (pc) { return '<tr><td>' + (pc.icon || '💍') + ' <b style="color:' + pc.tierColor + '">' + esc(pc.tierName) + '</b> ' + esc(pc.name) + '</td><td>' + fmt(pc.valueGold) + '</td><td><button class="btn" data-sd="' + esc(pc.id) + '">🕯️ Display</button></td></tr>'; }).join('') + '</table>';
    var WJ = s.workshopJewelry || [];
    if (WJ.length) h += '<div style="margin-top:8px"><b>Your Gem Workshop jewelry</b> <span class="mut">— put it on display</span></div><table>' + WJ.slice(0, 10).map(function (j) { return '<tr><td>' + j.icon + ' <b style="color:' + j.tierColor + '">' + esc(j.tierName) + '</b> ' + esc(j.name) + '</td><td>' + fmt(j.valueGold) + ' gold</td><td><button class="btn" data-show="' + esc(j.instanceId) + '">💍 Display</button></td></tr>'; }).join('') + '</table>';
    if (cut.length) h += '<div style="margin-top:8px"><b>Your cut stones</b> <span class="mut">— ask Merlin to set one</span></div><table>' + cut.slice(0, 12).map(function (g) { return '<tr><td>' + (g.icon || '💎') + ' ' + esc(g.name) + ' <span class="mut">' + (g.carats || '?') + ' ct ' + esc(g.quality || '') + '</span></td><td>' + fmt(g.goldValue) + ' gold<div class="mut">→ ' + esc(g.makesTier || '') + ' · ' + (g.craftMin >= 60 ? (g.craftMin / 60).toFixed(1) + ' h' : g.craftMin + ' min') + '</div></td><td><button class="btn" data-set="' + esc(g.instanceId) + '">🧙 Craft (' + fmt(g.fee) + ')</button></td></tr>'; }).join('') + '</table>';
    return h + '</div>';
  }
  function museumCards(s) {
    var M = s.museum || { pieces: [], collection: [] }, PR = s.prestige || { trophies: [] }, W = s.wages || {}, TI = s.tiers || [];
    var h = '<div class="card" style="border-color:rgba(255,182,39,.5)"><b style="color:#ffd86b">👑 Prestige ' + (PR.level || 0) + '</b> <span class="mut">· ' + fmt(PR.points) + ' points · reward share ×' + (PR.mult || 1).toFixed(2) + '</span>'
      + '<div class="mut" style="margin:4px 0">The Gem Bot Factory is the top of the game. Prestige comes from the factory itself, every Gem Bot and printer, every piece in the showroom and every specimen in the museum (rarer = more), and every trophy. It raises your share of the daily Energy rewards from <b>everything</b> you do, up to ×1.6.</div>'
      + (PR.trophies.length ? '<div class="row" style="flex-wrap:wrap;gap:6px">' + PR.trophies.map(function (t) { return '<span title="' + esc(t.desc) + '" style="border:1px solid rgba(255,216,107,.5);border-radius:10px;padding:4px 8px;background:rgba(255,216,107,.08)">' + t.icon + ' ' + esc(t.name) + '</span>'; }).join('') + '</div>' : '<div class="mut">No trophies yet — build Gem Bots, cut stones, fill the showroom and the museum.</div>')
      + '<div class="mut" style="margin-top:6px">Running costs: technicians\' wages ' + fmt(W.perDay) + ' gold/day (' + fmt(W.perTechPerDay) + ' each)' + (W.owed ? ' — <b style="color:#ff8a80">' + fmt(W.owed) + ' owed: technicians have stopped work</b>' : '') + ' + electricity while the Gem Bots cut.</div>'
      + '<div class="mut">Display earnings by rarity: ' + TI.map(function (t) { return '<span style="color:' + t.color + '">' + t.name + ' ' + (t.showRate * 100).toFixed(1) + '%</span>'; }).join(' · ') + ' of value per day, in Energy.</div></div>';
    h += '<div class="card"><b>🏛️ The museum</b> <span class="mut">· ' + M.pieces.length + '/' + M.cases + ' cases (6 + 1 per 3D printer) · ' + fmt(M.tmPerDay, 2) + ' Energy/day</span>'
      + '<div class="mut" style="margin:4px 0">Put the rare specimens you\'ve found on display: trophies of your hard work. Each earns Energy by its rarity and adds prestige. Take any back to your collection at any time.</div>';
    if (M.pieces.length) h += '<table>' + M.pieces.map(function (x) { return '<tr><td>' + (x.icon || '💎') + ' <b style="color:' + x.tierColor + '">' + esc(x.tierName) + '</b> ' + esc(x.name) + '</td><td>' + fmt(x.valueGold) + '</td><td style="color:#7cff9b">' + fmt(x.tmPerDay, 2) + ' Energy/d</td><td><button class="btn" data-mrm="' + esc(x.id) + '">↩️</button></td></tr>'; }).join('') + '</table>';
    if (M.collection.length) h += '<div style="margin-top:6px"><b>Your collection</b></div><table>' + M.collection.slice(0, 12).map(function (x) { return '<tr><td>' + (x.icon || '💎') + ' ' + esc(x.name) + ' <span class="mut">' + esc(x.rarity) + '</span></td><td>' + fmt(x.valueGold) + ' gold</td><td><button class="btn" data-madd="' + esc(x.instanceId) + '">🏛️ Display</button></td></tr>'; }).join('') + '</table>';
    else if (!M.pieces.length) h += '<div class="mut">No specimens yet — rare specimens turn up while digging and panning on real-world localities.</div>';
    return h + '</div>';
  }
  var TIERN = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
  function wireProduction(b, s) {
    var bc = b.querySelector('#fx-case'); if (bc) bc.onclick = function () { act('buy-case'); };
    b.querySelectorAll('[data-store]').forEach(function (x) { x.onclick = function () { act('showroom-store', { pieceId: x.getAttribute('data-store') }); }; });
    b.querySelectorAll('[data-sd]').forEach(function (x) { x.onclick = function () { act('storage-display', { pieceId: x.getAttribute('data-sd') }); }; });
    b.querySelectorAll('[data-show]').forEach(function (x) { x.onclick = function () { act('showroom-add', { jewelryId: x.getAttribute('data-show') }); }; });
    b.querySelectorAll('[data-madd]').forEach(function (x) { x.onclick = function () { act('museum-add', { specimenId: x.getAttribute('data-madd') }); }; });
    b.querySelectorAll('[data-mrm]').forEach(function (x) { x.onclick = function () { act('museum-remove', { caseId: x.getAttribute('data-mrm') }); }; });
    b.querySelectorAll('[data-pw]').forEach(function (x) { x.onclick = function () { act('power', { gold: x.getAttribute('data-pw') }); }; });
    var apw = b.querySelector('#fx-apw'); if (apw) apw.onchange = function () { act('auto', { power: this.checked }); };
    var afv = b.querySelector('#fx-afv'); if (afv) afv.onchange = function () { act('auto', { feedVault: this.checked }); };
    b.querySelectorAll('input[name="fx-out"]').forEach(function (x) { x.onchange = function () { if (this.checked) act('auto', { output: this.value }); }; });
    b.querySelectorAll('[data-set]').forEach(function (x) { x.onclick = function () { act('merlin-set', { gemId: x.getAttribute('data-set') }); }; });
    b.querySelectorAll('[data-rm]').forEach(function (x) { x.onclick = function () { act('showroom-remove', { pieceId: x.getAttribute('data-rm') }); }; });
    var col = b.querySelector('#fx-collect'); if (col) col.onclick = function () { var p = me(); api().post('/factory/showroom/collect', { userId: p.userId }).then(function (r) { if (r.paid > 0 && isFinite(r.tm)) {} var bk = Number(r.banked) || 0, pd = Number(r.paid) || 0;   // (Ryan 2026-10-15) banked Energy is earned too — say where it went
          toast(pd > 0 && bk > 0 ? '⚡ +' + fmt(pd, 2) + ' Energy to your balance + ⚡' + fmt(bk, 2) + ' added to your 🏦 banked Energy (daily allowance reached — pays out first when it resets)'
            : pd > 0 ? '⚡ +' + fmt(pd, 2) + ' Energy from the showroom'
            : bk > 0 ? '🏦 ⚡' + fmt(bk, 2) + ' from the showroom was added to your banked Energy — today\'s payout allowance is used up; it pays into your balance first when the allowance resets (00:00 UTC)'
            : 'Nothing to collect yet', pd > 0 || bk > 0 ? 'success' : 'info'); try { w.cfgGame._syncPlayer && w.cfgGame._syncPlayer(); } catch (_) {} show('factory'); }).catch(function (e) { toast(e.message || 'Failed', 'error'); }); };
  }
  function act(a, body) {
    var p = me();
    api().post('/factory/' + a, Object.assign({ userId: p.userId }, body || {})).then(function () { toast('✔ Done', 'success'); try { w.cfgGame._updateHUD(); } catch (_) {}
      if (a === 'unlock') { var cb = openOpts.onUnlock; if (cb) try { cb(); } catch (_) {} toast('🏭 Your factory is open — teleporting you there…', 'success'); close(); if (w.TMFactory3D) w.TMFactory3D.open(); return; }
      show('factory'); }).catch(function (e) { toast(e.message || 'Failed', 'error'); });
  }

  /* ── Designs: the Gem Bot design library (Shapes → Designs) (41 shapes, every design with its
       facet diagram and the real pavilion/crown angle + index table from the design library) ── */
  var SHAPE_ID = { 'antique-cushion': 'cushion', 'round': 'round_srb', 'emerald': 'emerald', 'square-emerald': 'square_emerald', 'square-antique-cushion': 'square_cushion', 'oval': 'oval', 'pear': 'pear', 'navette': 'navette', 'navette-oval': 'navette_oval', 'heart': 'heart', 'triangle': 'triangle', 'cushion-triangle': 'cushion_triangle', 'cut-corner-triangle': 'cut_corner_triangle', 'square': 'square', 'rectangle': 'rectangle', 'pentagon': 'pentagon', 'tapered-pentagon': 'tapered_pentagon', 'hexagon': 'hexagon', 'long-hexagon': 'long_hexagon', 'heptagon': 'heptagon', 'octagon': 'octagon', 'long-octagon': 'long_octagon', 'nonagon': 'nonagon', 'decagon': 'decagon', 'undecagon': 'undecagon', 'dodecagon': 'dodecagon', 'barrel': 'barrel', 'coffin': 'coffin', 'calfs-head': 'calfs_head', 'epaulette': 'epaulette', 'fan': 'fan', 'keystone': 'keystone', 'kite': 'kite', 'lozenge': 'lozenge', 'rhomboid': 'rhomboid', 'shield': 'shield', 'trapeze': 'trapeze', 'old-mine': 'old_mine', 'star': 'star', 'freeform-large': 'freeform_large' };
  var DZ = './designs/', practice = null, KEEP = {}, _dIndex = null, _dShape = {};
  function getJSON(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }
  function idxList(txt) { return String(txt || '').split(/[-\s]+/).filter(Boolean); }
  // every facet in cutting order: [{tier, angle, idx, n}] — pavilion (girdle tiers are the preform) or crown (table is its own stage)
  function facetList(t, pav) {
    var out = []; Object.keys(t || {}).forEach(function (k) { if ((k.indexOf('pav') === 0) !== pav) return;
      t[k].forEach(function (r) { var ang = r[1]; if (ang == null) return; if (/^g/i.test(r[0]) && Math.abs(ang - 90) < 0.01) return; if (!pav && ang < 0.5) return;
        idxList(r[2]).forEach(function (ix) { var n = parseInt(ix, 10); out.push({ tier: r[0], angle: ang, idx: ix, n: isFinite(n) ? n % 96 : 0 }); }); }); });
    return out;
  }
  function dzCss() {
    if (d.getElementById('tmgb-dz')) return; var c = d.createElement('style'); c.id = 'tmgb-dz';
    c.textContent = '#tmgb .dg{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:12px;margin-top:10px}#tmgb .dc{background:#fff;color:#111;border-radius:10px;overflow:hidden;cursor:pointer;border:1px solid rgba(80,140,255,.25);display:flex;flex-direction:column}#tmgb .dc img{width:100%;aspect-ratio:3/2;object-fit:contain;background:#fff;display:block}#tmgb .dc .t{padding:7px 9px 9px;font-size:13px;font-weight:700;line-height:1.25}#tmgb .dc .s{font-size:11px;color:#555;font-weight:500;margin-top:3px}#tmgb .dc .paid{display:inline-block;margin-top:5px;font-size:10px;font-weight:800;color:#b21;letter-spacing:.3px}#tmgb .dc .sd{display:inline-block;margin-top:4px;font-size:10px;font-weight:800;color:#06792f}#tmgb .dc:hover{box-shadow:0 0 0 2px #4f86ff}#tmgb .dh{display:flex;align-items:center;gap:8px;flex-wrap:wrap}#tmgb .dh h2{flex:1;margin:4px 0;color:#8fb8ff}#tmgb .ft{width:auto;font:13px/1.3 system-ui}#tmgb .ft td{padding:2px 8px 2px 0;border:0}#tmgb .ft td.a{text-align:right}#tmgb .ft td.i{font-family:ui-monospace,Consolas,monospace;font-size:12px}';
    d.head.appendChild(c);
  }
  function designsTab(b, slug) {
    dzCss(); var p = me();
    Promise.all([_dIndex ? Promise.resolve(_dIndex) : getJSON(DZ + 'index.json'), p && api() ? api().get('/factory/state?userId=' + encodeURIComponent(p.userId)).catch(function () { return {}; }) : Promise.resolve({})]).then(function (r) {
      _dIndex = r[0]; var fs = r[1] || {};
      if (slug) return shapePage(b, slug, fs);
      var cur = fs.unlocked ? '<div class="card mut">🏭 Your Factory is cutting: <b style="color:#dfe9ff">' + esc(fs.pattern ? fs.pattern.n : (fs.design || 'round_srb')) + '</b></div>' : '';
      b.innerHTML = '<div class="dh"><h2>Shapes</h2></div>'
        + '<div class="card mut" style="font-size:12px">ℹ️ The real Gem Bot currently cuts designs with a 1:1 length-to-width ratio (✅). Shapes marked 🎮 can be cut in the game; on a physical machine they need features that are still coming. Every real cut also needs hands-on steps — see the Machine tab.</div><div class="mut">The Gem Bot design library — ' + _dIndex.shapes.length + ' shapes, ' + Number(_dIndex.total).toLocaleString() + ' designs, each with its facet diagram and the exact angles and index stops the machine cuts.</div>' + cur
        + '<div class="dg">' + _dIndex.shapes.map(function (x) { return '<div class="dc" data-s="' + x.slug + '"><img loading="lazy" alt="" src="' + DZ + 'img/' + x.cover + '.webp"><div class="t">' + esc(x.shape) + '<div class="s">' + x.count + ' design' + (x.count === 1 ? '' : 's') + (x.sd ? ' · 💾 ' + x.sd + ' on the SD card' : '') + '</div><div class="s" style="color:' + (ONE_TO_ONE[x.slug] ? '#06792f">✅ 1:1 — cuttable on the real Gem Bot' : '#8a5a00">🎮 L/W ≠ 1 — in-game only for now') + '</div><div class="paid" style="color:#1f4fd0">Designs →</div></div></div>'; }).join('') + '</div>';
      b.querySelectorAll('[data-s]').forEach(function (x) { x.onclick = function () { shapePage(b, x.getAttribute('data-s'), fs); }; });
    }).catch(function (e) { b.innerHTML = '<div class="mut">Design library unavailable (' + esc(e.message) + ').</div>'; });
  }
  function shapePage(b, slug, fs) {
    var list = _dIndex.shapes, i = list.findIndex(function (x) { return x.slug === slug; }), meta = list[i];
    b.innerHTML = '<div class="mut">Loading ' + esc(meta.shape) + '…</div>';
    (_dShape[slug] ? Promise.resolve(_dShape[slug]) : getJSON(DZ + slug + '.json')).then(function (S) {
      _dShape[slug] = S; b.scrollTop = 0;
      var prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
      b.innerHTML = '<div class="dh"><button class="btn" id="dz-back">&lt; Back</button><h2>' + esc(S.shape) + '</h2><button class="btn" id="dz-prev">Previous</button><button class="btn" id="dz-next">Next</button></div>'
        + '<h3 style="margin:10px 0 0;color:#cfe0ff">Designs</h3>'
        + '<div class="dg">' + S.designs.map(function (x, k) { return '<div class="dc" data-k="' + k + '"><div class="t" style="padding-bottom:4px">' + esc(x.n) + '</div><img loading="lazy" alt="" src="' + DZ + 'img/' + x.id + '.webp"><div class="t" style="padding-top:4px"><span class="paid">PAID DESIGN BUNDLE!</span><div class="s">' + x.f + ' facets' + (x.g ? ' + ' + x.g + ' girdles' : '') + '</div>' + (x.sd ? '<span class="sd">💾 On the Gem Bot SD card</span>' : '') + '</div></div>'; }).join('') + '</div>';
      b.querySelector('#dz-back').onclick = function () { designsTab(b); };
      b.querySelector('#dz-prev').onclick = function () { shapePage(b, prev.slug, fs); };
      b.querySelector('#dz-next').onclick = function () { shapePage(b, next.slug, fs); };
      b.querySelectorAll('[data-k]').forEach(function (x) { x.onclick = function () { designDetail(b, S, slug, +x.getAttribute('data-k'), fs); }; });
    }).catch(function (e) { b.innerHTML = '<div class="mut">Could not load ' + esc(meta.shape) + ' (' + esc(e.message) + ').</div>'; });
  }
  function designDetail(b, S, slug, k, fs) {
    var x = S.designs[k], sid = SHAPE_ID[slug];
    function table(title, rows) { return rows && rows.length ? '<div style="flex:1;min-width:230px"><b>' + title + '</b><table class="ft">' + rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="a">' + (r[1] == null ? '' : r[1].toFixed(2) + '°') + '</td><td class="i">' + esc(r[2]) + '</td><td>' + esc(r[3] || '') + '</td></tr>'; }).join('') + '</table></div>' : ''; }
    var T = x.t || {}, keys = Object.keys(T);
    b.innerHTML = '<div class="dh"><button class="btn" id="dz-back">&lt; ' + esc(S.shape) + '</button><h2 style="font-size:17px">' + esc(x.n) + '</h2>' + (k > 0 ? '<button class="btn" id="dz-p">Previous</button>' : '') + (k < S.designs.length - 1 ? '<button class="btn" id="dz-n">Next</button>' : '') + '</div>'
      + '<div class="row" style="align-items:stretch;margin-top:6px;gap:8px"><div style="flex:1 1 260px;background:#fff;border-radius:10px;padding:6px"><img alt="" src="' + DZ + 'img/' + x.id + '.webp" style="width:100%;display:block"></div>'
      + (w.TMGemRender ? '<div style="flex:1 1 260px;background:#111216;border-radius:10px;padding:6px;display:flex;flex-direction:column"><canvas id="dz-ray" style="width:100%;aspect-ratio:1;display:block;cursor:grab;border-radius:8px"></canvas>'
        + '<div class="row" style="margin-top:6px;gap:6px;align-items:center"><select id="dz-gem" style="flex:1">' + Object.keys(w.TMGemRender.GEMS).map(function (n) { return '<option' + (n === (S._gem || 'Amethyst') ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></div>'
        + '<div class="mut" id="dz-opt" style="font-size:11px;margin-top:4px"></div></div>' : '') + '</div>'
      + '<div class="row" style="margin-top:8px">' + (sid && !openOpts.guest ? '<button class="btn go" id="dz-try">▶️ Practice it on the Gem Bot Mini</button>' : '') + (sid && fs.unlocked ? '<button class="btn" id="dz-fac">🏭 Cut this in my Factory</button>' : '') + '</div>'
      + (ONE_TO_ONE[slug] ? '' : '<div class="card mut" style="font-size:12px;border-color:#8a5a00">🎮 This shape isn\'t 1:1 in length and width — the real Gem Bot can\'t auto cut this outline yet. You can use the manual controls though to achieve the cut. You can still practice it and cut it in the game.</div>')
      + '<div class="card"><div class="mut" style="margin-bottom:6px">' + x.f + ' facets' + (x.g ? ' + ' + x.g + ' girdles' : '') + ' · 96 index' + (x.sd ? ' · 💾 loaded on the Gem Bot SD card' : '') + '</div><div class="row" style="align-items:flex-start">' + keys.map(function (q) { return table(q.charAt(0).toUpperCase() + q.slice(1), T[q]); }).join('') + '</div>'
      + '<div class="mut" style="font-size:11px;margin-top:6px">Diagram ' + esc(x.id) + ' from the Facet Diagrams database (facetdiagrams.org), as used in the Gem Bot design library.</div></div>';
    b.scrollTop = 0;
    var cvR = b.querySelector('#dz-ray');
    if (cvR) {
      var rv = w.TMGemRender.view(cvR, { design: T, gem: S._gem || 'Amethyst' }), gs = b.querySelector('#dz-gem'), go = b.querySelector('#dz-opt');
      var showOpt = function () { var g = w.TMGemRender.gemFromName(gs.value); go.textContent = 'Raytraced live: ' + g.name + ' · RI ' + g.ri.toFixed(3) + ' · dispersion ' + g.disp.toFixed(3) + '. Light refracts in, reflects inside (total internal reflection), splits into colors and exits — drag to rock the stone.'; };
      if (!rv) cvR.parentNode.style.display = 'none'; else { showOpt(); gs.onchange = function () { S._gem = gs.value; rv.set({ gem: gs.value }); showOpt(); }; }
    }
    b.querySelector('#dz-back').onclick = function () { shapePage(b, slug, fs); };
    var pv = b.querySelector('#dz-p'), nx = b.querySelector('#dz-n'); if (pv) pv.onclick = function () { designDetail(b, S, slug, k - 1, fs); }; if (nx) nx.onclick = function () { designDetail(b, S, slug, k + 1, fs); };
    var tr = b.querySelector('#dz-try'); if (tr) tr.onclick = function () { practice = { slug: slug, shape: S.shape, d: x }; show('machine'); toast('Loaded ' + x.n + ' — press ▶️ Full stone', 'success'); };
    var fc = b.querySelector('#dz-fac'); if (fc) fc.onclick = function () { act('design', { design: sid, pattern: x.n }); };
  }

  /* ── Buy a real Gem Bot Mini ── */
  function buyTab(b) {
    var p = me(), info0 = api() ? api().get('/gembot/info') : fetch(((w.RUNTIME_CONFIG || {}).SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api/gembot/info').then(function (r) { return r.json(); });
    Promise.all([info0, p ? api().get('/gembot/my-orders?userId=' + encodeURIComponent(p.userId)).catch(function () { return { orders: [] }; }) : Promise.resolve({ orders: [] })]).then(function (r) {
      var i = r[0], mine = (r[1] && r[1].orders) || [];
      var ph = i.photos || [];
      var STL = { awaiting_payment: '⏳ Awaiting payment', paid: '✅ Paid — in the build queue', building: '🔧 Being built', ready: '📦 Built — ready to ship (shipping to be paid)', shipped: '🚚 Shipped', delivered: '🎉 Delivered', cancelled: '✗ Cancelled' };
      b.innerHTML = '<div class="card"><div class="row" style="align-items:flex-start"><div style="flex:1;min-width:250px">'
        + (ph.length ? '<img id="gb-ph" src="' + ph[0].full + '" alt="Gem Bot Mini" style="width:100%;max-height:420px;object-fit:contain;border-radius:10px;background:#000"><div class="row" style="gap:4px;margin-top:4px;flex-wrap:nowrap;overflow-x:auto">' + ph.map(function (x, k) { return '<img data-ph="' + k + '" src="' + x.thumb + '" alt="" loading="lazy" style="width:54px;height:72px;object-fit:cover;border-radius:6px;cursor:pointer;border:2px solid ' + (k ? 'transparent' : '#4f86ff') + '">'; }).join('') + '</div>' : '')
        + '</div><div style="flex:1;min-width:250px"><b style="font-size:18px;color:#8fb8ff">🤖 ' + esc(i.model) + '</b>'
        + '<p style="margin:6px 0">The complete Gem Bot upper assembly on its stainless-steel faceting base — the same touch-screen-controlled automated faceting as the full-size machines. Built and tested by Barbrick Design.</p>'
        + '<div style="font-size:24px;font-weight:800">$' + fmt(i.priceUsd) + ' USD</div>'
        + '<div class="mut">⏱️ Lead time today: <b style="color:#dfe9ff">about ' + i.leadMonths + ' months</b> (' + i.baseLeadMonths + ' months + 1 for each of the ' + i.inQueue + ' machine' + (i.inQueue === 1 ? '' : 's') + ' already in the build queue)</div>'
        + '<div class="mut">📦 ' + esc(i.shipping) + '</div><div class="mut">Options: ' + i.options.map(esc).join(' · ') + '</div>'
        + '<div class="mut" style="margin-top:4px">Questions? ' + esc(i.contact) + '</div></div></div></div>'
        + (mine.length ? '<div class="card"><b>📋 Your Gem Bot orders</b>' + mine.map(function (o) { return '<div style="border-top:1px solid rgba(255,255,255,.08);padding:6px 0"><b>' + esc(o.id) + '</b> · ' + new Date(o.at).toLocaleDateString() + ' · ' + (STL[o.status] || esc(o.status))
          + (o.queuePosition ? ' · #' + o.queuePosition + ' in the queue · about ' + o.leadMonths + ' months' : '') + (o.paid ? ' · paid by ' + esc(o.payment.method === 'tm' ? 'Energy' : o.payment.method === 'paypal' ? 'PayPal' : o.payment.method) : '')
          + (o.status === 'ready' && o.shippingUsd ? '<div class="mut">Shipping quote: $' + fmt(o.shippingUsd) + (o.shippingPaid ? ' — paid ✓' : ' — we\'ll email you how to pay it') + '</div>' : '')
          + (o.status === 'awaiting_payment' ? '<div><button class="btn go" data-pay="' + esc(o.id) + '">💳 Pay for this order</button></div>' : '') + '</div>'; }).join('') + '</div>' : '')
        + '<div class="card" id="gb-orderc"><b>🛒 Order a Gem Bot Mini</b><div class="mut">Your order is saved to your profile. Once it is paid it joins the build queue, and Barbrick Design emails you with a build timeframe. Shipping is quoted when your machine is finished and paid before it ships.</div>'
        + '<input id="go-name" placeholder="Full name"><input id="go-email" placeholder="Email" value="' + esc((p && p.email) || '') + '"><input id="go-phone" placeholder="Phone (optional)"><textarea id="go-addr" rows="2" placeholder="Shipping address"></textarea><input id="go-country" placeholder="Country">'
        + '<select id="go-opt"><option>' + i.options.map(esc).join('</option><option>') + '</option></select><textarea id="go-notes" rows="2" placeholder="Notes (stones you cut, questions…)"></textarea>'
        + '<button class="btn go" id="go-send">🛒 Buy it now — $' + fmt(i.priceUsd) + '</button><div class="mut" id="go-msg"></div></div>'
        + '<div class="card" id="gb-payc" style="display:none"></div>';
      if (!p) { var oc = b.querySelector('#gb-orderc'); oc.innerHTML = '<b>🛒 Order a Gem Bot Mini</b><div class="mut" style="margin:4px 0 8px">Sign in (or create a free account) to order — your order and its build-queue place are saved to your profile, and you can pay with PayPal or Energy.</div><button class="btn go" id="go-signin">🔑 Sign in to order</button>'; oc.querySelector('#go-signin').onclick = close; }
      b.querySelectorAll('[data-ph]').forEach(function (t) { t.onclick = function () { b.querySelector('#gb-ph').src = ph[+t.getAttribute('data-ph')].full; b.querySelectorAll('[data-ph]').forEach(function (x) { x.style.borderColor = x === t ? '#4f86ff' : 'transparent'; }); }; });
      b.querySelectorAll('[data-pay]').forEach(function (x) { x.onclick = function () { payPanel(b, x.getAttribute('data-pay'), i); }; });
      if (b.querySelector('#go-send')) b.querySelector('#go-send').onclick = function () {
        var v = function (id) { return b.querySelector('#' + id).value; };
        var m = b.querySelector('#go-msg'); m.textContent = 'Saving your order…';
        api().post('/gembot/order', { userId: p.userId, name: v('go-name'), email: v('go-email'), phone: v('go-phone'), address: v('go-addr'), country: v('go-country'), options: v('go-opt'), notes: v('go-notes') })
          .then(function (r) { m.textContent = '✅ ' + r.message; payPanel(b, r.orderId, i); }).catch(function (e) { m.textContent = '✗ ' + (e.message || e); });
      };
    }).catch(function (e) { b.innerHTML = '<div class="mut">Could not load the Gem Bot store (' + esc(e.message || e) + ').</div>'; });
  }
  // pay an order: PayPal (same checkout as gold packs) or Energy from the Energy Wallet (same on-chain check as a deposit)
  function payPanel(b, orderId, info) {
    var c = b.querySelector('#gb-payc'); c.style.display = 'block'; c.scrollIntoView({ behavior: 'smooth', block: 'center' });
    c.innerHTML = '<b>💳 Pay for order ' + esc(orderId) + ' — $' + fmt(info.priceUsd) + ' USD</b><div class="row" style="align-items:flex-start;margin-top:6px"><div style="flex:1;min-width:240px"><div class="mut">PayPal</div><div id="gb-pp"></div></div>'
      + '<div style="flex:1;min-width:240px"><div class="mut">Crypto — ARAYA Energy from your linked wallet</div><button class="btn" id="gb-tmq">⚡ Get a Energy quote</button><div class="mut" id="gb-tmm" style="margin-top:4px"></div></div></div>';
    var done = function () { toast('✅ Payment received — your Gem Bot Mini is in the build queue!', 'success'); setTimeout(function () { show('buy'); }, 1500); };
    if (w.TMPay) w.TMPay.mount(c.querySelector('#gb-pp'), ['gembot_mini'], { ref: orderId, physical: true, noChips: true, onSuccess: function (r) { if (r && r.ok) done(); } });
    else c.querySelector('#gb-pp').innerHTML = '<div class="mut">PayPal is unavailable here.</div>';
    var q = null, msg = c.querySelector('#gb-tmm'), btn = c.querySelector('#gb-tmq');
    btn.onclick = function () {
      if (!w.TMWallet) { msg.textContent = 'The Energy Wallet is unavailable.'; return; }
      if (!q) {
        msg.textContent = 'Getting the live Energy price…';
        w.TMWallet.quoteOrder(orderId).then(function (r) { q = r; msg.innerHTML = '$' + fmt(r.usd) + ' = <b>' + fmt(r.amount) + ' Energy</b> at $' + Number(r.priceUsd).toPrecision(4) + ' per Energy. Quote good for 30 minutes.'; btn.textContent = '⚡ Pay ' + fmt(r.amount) + ' Energy'; })
          .catch(function (e) { msg.textContent = '✗ ' + (e.message || e); });
        return;
      }
      btn.disabled = true; msg.textContent = 'Approve the transfer in your wallet…';
      w.TMWallet.payOrder(orderId, q, function (n) { msg.textContent = 'Waiting for the network to confirm… (' + (n + 1) + ')'; })
        .then(function () { msg.textContent = 'Confirmed on chain — updating your order…'; return api().post('/gembot/order/sync', { userId: me().userId, orderId: orderId }); })
        .then(function () { msg.textContent = '✅ Paid.'; done(); })
        .catch(function (e) { btn.disabled = false; msg.textContent = '✗ ' + (e.message || e); });
    };
  }

  /* ── Owners: licence link + live mirror of a real Gem Bot over USB (Web Serial) ── */
  function ownerTab(b) {
    var p = me(), owner = p && p.gemBotOwner && p.gemBotOwner.verified;
    b.innerHTML = '<div class="card"><b>🤖 Own a real Gem Bot?</b><div class="mut">Enter the licence key from your purchase email (the same key your machine\'s firmware uses) to unlock owner perks: the Gem Bot Owner badge, the Factory at half price at any level, a free technician, 10% faster factory cutting and every design.</div>'
      + (owner ? '<div style="color:#7cff9b;margin-top:6px">✔ Linked — owner perks active.</div>' : '<input id="gb-key" placeholder="GEMBOT-XXXX-XXXX-XXXX-XXXXXXXX" autocomplete="off"><button class="btn go" id="gb-link">Link my Gem Bot</button>') + '</div>'
      + '<div class="card"><b>🔌 Live link (mirror your machine)</b><div class="mut">Plug your Gem Bot\'s Arduino into this computer by USB and press Connect (Chrome or Edge on desktop). The game listens to the machine\'s Serial output at 9600 baud and mirrors what it is doing on the in-game Gem Bot. It only listens — it never sends commands to your machine.</div>'
      + '<div class="row" style="margin-top:6px"><button class="btn go" id="gb-conn">Connect</button><button class="btn" id="gb-disc">Disconnect</button><span class="mut" id="gb-ls">' + (('serial' in navigator) ? 'Not connected' : 'This browser has no Web Serial — use Chrome/Edge on a computer.') + '</span></div>'
      + '<div class="lcd" id="gb-log" style="margin-top:6px;max-height:220px;overflow:auto;white-space:pre-wrap"></div></div>';
    var lk = b.querySelector('#gb-link'); if (lk) lk.onclick = function () {
      api().post('/gembot/link-license', { userId: p.userId, key: b.querySelector('#gb-key').value }).then(function (r) { toast(r.message, 'success'); p.gemBotOwner = { verified: true }; ownerTab(b); }).catch(function (e) { toast(e.message, 'error'); });
    };
    b.querySelector('#gb-conn').onclick = connectSerial; b.querySelector('#gb-disc').onclick = disconnectSerial;
    function logLine(t) { var el = b.querySelector('#gb-log'); if (!el) return; el.textContent += t + '\n'; el.scrollTop = el.scrollHeight; }
    async function connectSerial() {
      if (!('serial' in navigator)) return;
      try {
        var port = await navigator.serial.requestPort(); await port.open({ baudRate: 9600 });
        live = { port: port, stage: null }; b.querySelector('#gb-ls').textContent = '🟢 Connected — listening';
        var dec = new TextDecoderStream(); port.readable.pipeTo(dec.writable).catch(function () {}); var rd = dec.readable.getReader(); live.reader = rd; var buf = '';
        while (live && live.reader === rd) { var x = await rd.read(); if (x.done) break; buf += x.value; var lines = buf.split(/\r?\n/); buf = lines.pop(); lines.forEach(function (l) { if (!l.trim()) return; logLine(l); live.stage = stageFromSerial(l, live.stage); }); }
      } catch (e) { toast('Could not open the port: ' + (e.message || e), 'error'); }
    }
    async function disconnectSerial() { if (!live) return; try { await live.reader.cancel(); await live.port.close(); } catch (_) {} live = null; b.querySelector('#gb-ls').textContent = 'Disconnected'; }
  }
  // What the real firmware prints → which motion the in-game machine shows
  function stageFromSerial(l, prev) {
    if (/settingsHome|Homing|home\(\)/i.test(l)) return 'home';
    if (/Calibration|chuckCalibration|dopCalibration|roughCalibration/i.test(l)) return 'calibrate';
    if (/preformGRound|Rounding|600 Grit/i.test(l)) return 'preform';
    if (/Polish/i.test(l)) return /crown/i.test(l) ? 'crown_polish' : 'pavilion_polish';
    if (/cut\(\)|Cut Girdle|Cut Gem|pavilion/i.test(l)) return 'pavilion_cut';
    if (/crown/i.test(l)) return 'crown_cut';
    if (/table/i.test(l)) return 'table';
    if (/E-STOP|released|Press X/i.test(l)) return 'idle';
    return prev;
  }

  /* ── Hand-arranged layout (admin → 🤖 Gem Bot editor). Every object in the built model has a key (its path of
       child indexes) and a signature (what it is), so saved moves / turns / resizes / hides land on the right part
       even if the code adds parts later. Added parts are STL files from gembot-parts/ (compact .gbp) or clones of
       a built-in part, attached to the frame or to one of the moving carriages. ── */
  var LOCKED = { xCar: 1, yCar: 1, pivot: 1, index: 1, lap: 1, stone: 1 };
  var PARENT_OF = function (P, model) { return { frame: model, xCar: P.xCar, yCar: P.yCar, pivot: P.pivot, index: P.index }; };
  function r4(x) { return Math.round(x * 1e4) / 1e4; }
  function sigOf(o) {   // what a part is: shape, size (mm) and colour — the same in every three.js version
    if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); var bs = o.geometry.boundingBox.getSize(new o.position.constructor());
      return 'B:' + o.geometry.type + ':' + [bs.x, bs.y, bs.z].map(function (v) { return Math.round(v * 10000) / 10; }).join(',') + ':' + (o.material && o.material.color ? o.material.color.getHexString() : ''); }
    return 'G:' + (o.name || '') + ':' + o.children.length;
  }
  function sigEq(a, b) {   // older saves: shape + parameters + colour; blank parameters (defaults in some three.js versions) match anything
    if (a === b) return true; if (!a || !b) return false; var A = a.split(':'), B = b.split(':'); if (A.length !== B.length || A[0] !== B[0] || A[1] !== B[1] || A[A.length - 1] !== B[B.length - 1]) return false;
    var pa = (A[2] || '').split(','), pb = (B[2] || '').split(','); if (pa.length !== pb.length) return false;
    return pa.every(function (v, i) { return v === '' || pb[i] === '' || Math.abs(parseFloat(v) - parseFloat(pb[i])) < 1e-3 || v === pb[i]; });
  }
  function sigLegacy(o) {
    if (o.isMesh) { var gp = o.geometry && o.geometry.parameters, pr = gp ? Object.keys(gp).sort().map(function (k) { var v = gp[k]; return typeof v === 'number' ? r4(v) : ''; }).join(',') : '';
      var c = o.material && o.material.color ? o.material.color.getHexString() : ''; return 'M:' + (o.geometry ? o.geometry.type : '') + ':' + pr + ':' + c; }
    return 'G:' + (o.name || '') + ':' + o.children.length;
  }
  function partKeys(model) {   // key every built-in object (added parts are skipped)
    var map = {};
    // lights (only in the game's model, not the editor's) and added parts are not counted, so keys match everywhere
    (function walk(o, path) { var i = 0; o.children.forEach(function (c) { if (c.userData.added || c.isLight || c.userData.lt) return; var k = path + '/' + (i++); c.userData.k = k; map[k] = c; walk(c, k); }); })(model, '');
    return map;
  }
  var _gbp = {};
  function loadGBP(T, url) {   // gembot-parts/*.gbp → BufferGeometry in millimetres, centred
    if (_gbp[url]) return _gbp[url];
    return (_gbp[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url); return r.arrayBuffer(); }).then(function (buf) {
      var dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x31504247) throw new Error('Not a .gbp part');
      var nV = dv.getUint32(4, true), nT = dv.getUint32(8, true), big = dv.getUint8(12), lo = [], sz = [];
      for (var i = 0; i < 3; i++) { lo.push(dv.getFloat32(16 + i * 4, true)); sz.push(dv.getFloat32(28 + i * 4, true)); }
      var q = new Uint16Array(buf.slice(40, 40 + nV * 6)), pos = new Float32Array(nV * 3);
      for (var j = 0; j < nV * 3; j++) pos[j] = lo[j % 3] + q[j] / 65535 * sz[j % 3];
      var off = 40 + nV * 6, idx = big ? new Uint32Array(buf.slice(off, off + nT * 12)) : new Uint16Array(buf.slice(off, off + nT * 6));
      var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setIndex(new T.BufferAttribute(idx, 1)); geo.computeVertexNormals(); geo.computeBoundingSphere();
      return geo; }));
  }
  function addedPart(T, model, a) {   // a saved added part → an Object3D (geometry streams in for STL parts)
    var P = model.userData.parts, par = PARENT_OF(P, model)[a.parent] || model, g = new T.Group();
    g.userData.added = a.id; g.userData.spec = a; g.name = a.name || a.id;
    if (a.clone) { var src = partKeys(model)[a.clone]; if (src) { var cl = src.clone(true); cl.position.set(0, 0, 0); cl.rotation.set(0, 0, 0); cl.scale.set(1, 1, 1); cl.visible = true; cl.traverse(function (x) { x.userData = {}; }); g.add(cl); } }
    else if (a.file) {
      var mat = new T.MeshStandardMaterial({ color: a.color || '#1c1d21', roughness: 0.75, metalness: 0.1, flatShading: true });
      loadGBP(T, a.file).then(function (geo) { var m = new T.Mesh(geo, mat); m.userData.addedMesh = true; g.add(m); }).catch(function (e) { console.warn('[gembot layout]', e.message); });
    }
    g.position.fromArray(a.p || [0, 0, 0]); g.rotation.set((a.r || [])[0] || 0, (a.r || [])[1] || 0, (a.r || [])[2] || 0); g.scale.fromArray(a.s || [1, 1, 1]); g.visible = !a.hide;
    par.add(g); return g;
  }
  function applyLayout(T, model, L) {
    if (!L || !model || (model.userData.parts || {}).lite) return model;
    var map = partKeys(model);
    model.traverse(function (o) { if (o.userData.k && !o.userData.orig) o.userData.orig = { p: o.position.toArray(), r: [o.rotation.x, o.rotation.y, o.rotation.z], s: o.scale.toArray(), v: o.visible, sig: sigOf(o), lsig: sigLegacy(o) }; });
    var miss = model.userData.layoutMiss = [];
    (L.overrides || []).forEach(function (o) { var obj = map[o.k]; if (!obj || (o.sig && obj.userData.orig.sig !== o.sig && !sigEq(o.sig, obj.userData.orig.lsig))) { miss.push(o); return; }
      if (o.p) obj.position.fromArray(o.p); if (o.r) obj.rotation.set(o.r[0], o.r[1], o.r[2]); if (o.s) obj.scale.fromArray(o.s); obj.visible = !o.hide; });
    (L.added || []).forEach(function (a) { addedPart(T, model, a); });
    return model;
  }
  var _layout = null;
  function getLayout(force) {   // the saved layout, fetched once per page
    if (_layout && !force) return _layout;
    var a = api(); if (!a) return Promise.resolve(null);
    return (_layout = a.get('/gembot/layout').then(function (r) { return r && r.ok ? r : null; }).catch(function () { return null; }));
  }

  w.TMGemBot = { MOT: MOT, open: open, layout: { keys: partKeys, sig: sigOf, loadGBP: loadGBP, added: addedPart, apply: applyLayout, get: getLayout, LOCKED: LOCKED, parents: PARENT_OF }, buildModel: buildModel, buildLite: buildLite, liteParts: liteParts, animate: animate, driveBot: driveBot, Motion: Motion, contact: contact, seq: { stone: seqStone, home: seqHome, side: seqSide, fallback: fallbackDesign, facets: designFacets }, loadThree: loadThree, GB: GB };
})(window, document);
