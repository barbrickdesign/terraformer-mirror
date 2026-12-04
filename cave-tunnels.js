/* ─────────────────────────────────────────────────────────────────────────────
   cave-tunnels.js — branching tunnel mazes behind the cavern's cracked walls.

   • Each cracked wall slab in the cavern is the entrance to its own tunnel
     system. Chip the slab open, walk into the timbered mouth, and you are in
     the tunnels.
   • Tunnels are a seeded maze per plot and entrance, with forks and dead ends.
     Only the part you have dug exists. The rock face at the end of every
     passage can be chipped (click / tap / E) to push the tunnel one section
     further, left or right at every fork.
   • Every new section has to be shored up with timber: 2 wood planks, chopped
     from the trees in the sand camp (shared with the camp's wood pile).
   • It is dark down there. Hang lanterns (🏮 button or L) to light the way;
     they stay where you put them. Buy more from the Ore Buyer.
     Lanterns matter:
       – ore that falls in the dark can't be seen (or picked up) until a lantern
         lights that spot — hang one and the light reveals it;
       – past the first sections you can't dig without light: a lantern must hang
         within ~2 sections of where you stand;
       – a well-lit face is worked more carefully: a better chance of an extra find.
   • Deeper sections hold richer ore (and gems in the crystal cavern). Finds
     drop at the new face; pick them up by clicking/tapping or walking over them.

   Performance: all lights are created once at start (a fixed pool that follows
   the nearest lanterns) — adding lights at runtime makes three.js recompile
   every shader, which is what froze the old cave when digging.
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  var API, G, THREE, scene, K;
  var C = 3.0, H = 3.2, N = 15, MID = 7, ZONE_X = 400, ZONE_STEP = 140, FACE_HP = 3, WOOD_PER_SECTION = 2;
  var POOL = ((/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 760) ? 3 : 6), LIT_R = 7.0, DARK_DEPTH = 3, _litTick = 0, _darkWarnAt = 0;
  var st = null;                       // saved state { tunnels:{idx:{dug:{},hp:{},lanterns:[]}}, lanterns:n }
  var mazes = {}, tiles = {}, entrances = {}, zone = null, pool = [], lanternMeshes = [], lastTeleport = 0;
  var mats = null, faceMeshes = [];

  function seed(s) { var h = 2166136261 >>> 0; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function key(x, z) { return x + '_' + z; }
  function origin(idx) { return { x: ZONE_X + idx * ZONE_STEP, z: 0 }; }
  function tileWorld(idx, x, z) { var o = origin(idx); return { x: o.x + (x - MID) * C, z: o.z - z * C }; }

  /* ── maze (recursive backtracker on odd cells + a few extra openings for forks/loops) ── */
  function maze(idx) {
    if (mazes[idx]) return mazes[idx];
    var r = rng(seed((G.entry && G.entry.plotId || 'demo') + '|tunnel|' + idx + '|' + (G.isGem ? 'gem' : 'rock')));
    var open = {}; open[key(MID, 0)] = 1;
    var stack = [[MID, 1]]; open[key(MID, 1)] = 1;
    while (stack.length) {
      var c = stack[stack.length - 1], nb = [];
      [[2, 0], [-2, 0], [0, 2], [0, -2]].forEach(function (d) { var nx = c[0] + d[0], nz = c[1] + d[1]; if (nx > 0 && nx < N - 1 && nz > 0 && nz < N - 1 && !open[key(nx, nz)]) nb.push([nx, nz, d]); });
      if (!nb.length) { stack.pop(); continue; }
      var n = nb[Math.floor(r() * nb.length)];
      open[key(c[0] + n[2][0] / 2, c[1] + n[2][1] / 2)] = 1; open[key(n[0], n[1])] = 1; stack.push([n[0], n[1]]);
    }
    for (var e = 0; e < 8; e++) {   // extra openings → more forks and loops
      var x = 1 + Math.floor(r() * (N - 2)), z = 1 + Math.floor(r() * (N - 2));
      if ((x + z) % 2 === 1 && !open[key(x, z)]) {
        var horiz = open[key(x - 1, z)] && open[key(x + 1, z)], vert = open[key(x, z - 1)] && open[key(x, z + 1)];
        if (horiz || vert) open[key(x, z)] = 1;
      }
    }
    // depth = BFS steps from the entrance (deeper → richer)
    var depth = {}, q = [[MID, 0]]; depth[key(MID, 0)] = 0;
    while (q.length) { var cur = q.shift(), dk = depth[key(cur[0], cur[1])];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var k2 = key(cur[0] + d[0], cur[1] + d[1]); if (open[k2] && depth[k2] == null) { depth[k2] = dk + 1; q.push([cur[0] + d[0], cur[1] + d[1]]); } }); }
    return (mazes[idx] = { open: open, depth: depth, maxDepth: Math.max.apply(null, Object.values(depth)) });
  }
  function T(idx) { st.tunnels[idx] = st.tunnels[idx] || { dug: {}, hp: {}, lanterns: [] }; var t = st.tunnels[idx]; t.dug[key(MID, 0)] = 1; t.dug[key(MID, 1)] = 1; return t; }

  /* ── materials ── */
  function materials() {
    if (mats) return mats;
    var rk = K ? K.tex.rock({ base: G.isGem ? '#3a2d52' : '#6f655a', flecks: G.isGem ? ['#9b6ad4', '#44aaff'] : ['#c9a24a', '#8a7a55'], strata: !G.isGem, repeat: [1, 1] }) : null;
    function rockMat(rep, bump) { var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: G.isGem ? 0.15 : 0.02 }); if (rk) { var s2 = K.tex.setRepeat(rk, rep[0], rep[1]); m.map = s2.map; m.bumpMap = s2.bump; m.bumpScale = bump; } else m.color.setHex(0x5a5048); return m; }
    mats = {
      wall: rockMat([1.2, 1.3], 0.12), floor: rockMat([1.4, 1.4], 0.08), ceil: rockMat([1.2, 1.2], 0.1),
      face: (function () { var m = rockMat([1, 1], 0.2); m.emissive = new THREE.Color(G.isGem ? 0x5a1a9a : 0x6a3a10); m.emissiveIntensity = 0.07; return m; })(),
      crack: new THREE.MeshBasicMaterial({ color: G.isGem ? 0xc07aff : 0xffb054, transparent: true, opacity: 0.8 }),
      exit: (function () {   // warm light glowing from the cavern: bright at the floor, fading up into the dark
        var c = document.createElement('canvas'); c.width = 64; c.height = 128; var x = c.getContext('2d');
        var gr = x.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, G.isGem ? 'rgba(160,100,230,0.5)' : 'rgba(230,140,60,0.5)'); gr.addColorStop(0.5, G.isGem ? 'rgba(60,30,110,0.25)' : 'rgba(110,55,20,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = gr; x.fillRect(0, 0, 64, 128);
        var rg = x.createRadialGradient(32, 90, 4, 32, 90, 60); rg.addColorStop(0, 'rgba(255,200,130,0.22)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rg; x.fillRect(0, 0, 64, 128);
        return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      })(),
    };
    mats.wallGeo = new THREE.PlaneGeometry(C, H, 6, 6);
    (function jitter(g) { var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i); var edge = Math.abs(x) > C / 2 - 0.05 || Math.abs(y) > H / 2 - 0.05; if (!edge) p.setZ(i, (Math.sin(x * 3.1 + y * 2.3) + Math.sin(x * 7.7 - y * 5.1) * 0.5) * 0.09); } g.computeVertexNormals(); })(mats.wallGeo);
    mats.faceGeo = (function () { var gg = new THREE.DodecahedronGeometry(1, 1), p = gg.attributes.position; for (var i = 0; i < p.count; i++) { var f = 0.8 + Math.abs(Math.sin(p.getX(i) * 5.1 + p.getY(i) * 3.7 + p.getZ(i) * 2.3)) * 0.35; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } gg.computeVertexNormals(); return gg; })();
    mats.floorGeo = new THREE.PlaneGeometry(C, C); mats.floorGeo.rotateX(-Math.PI / 2);
    mats.ceilGeo = new THREE.PlaneGeometry(C, C); mats.ceilGeo.rotateX(Math.PI / 2);
    return mats;
  }

  /* ── build one dug tile (floor, ceiling, walls/faces, timbering) ── */
  function buildTile(idx, x, z) {
    var k = idx + ':' + key(x, z);
    if (tiles[k]) { scene.remove(tiles[k]); faceMeshes = faceMeshes.filter(function (f) { return f.userData.tileKey !== k; }); }
    var m = maze(idx), t = T(idx), w = tileWorld(idx, x, z), M = materials(), g = new THREE.Group();
    g.position.set(w.x, 0, w.z);
    var fl = new THREE.Mesh(M.floorGeo, M.floor); fl.receiveShadow = true; g.add(fl);
    var ce = new THREE.Mesh(M.ceilGeo, M.ceil); ce.position.y = H; g.add(ce);
    var sides = [[0, 1, 0, -C / 2, 0], [0, -1, 0, C / 2, Math.PI], [1, 0, C / 2, 0, -Math.PI / 2], [-1, 0, -C / 2, 0, Math.PI / 2]];  // [dx,dz(grid), localX, localZ, rotY]
    var openNS = false, openEW = false;
    sides.forEach(function (s) {
      var nx = x + s[0], nz = z + s[1], nk = key(nx, nz);
      var isOpen = !!m.open[nk], isDug = !!t.dug[nk];
      if (isOpen && isDug) { if (s[0]) openEW = true; else openNS = true; return; }
      if (z === 0 && s[1] === -1 && x === MID) {       // entrance: the way back out to the cavern
        // way out: a heavy timber portal with warm cavern light spilling through it
        var ex = new THREE.Mesh(new THREE.PlaneGeometry(C - 0.45, H - 0.35), M.exit); ex.position.set(s[2], (H - 0.35) / 2, s[3] - 0.02); ex.rotation.y = s[4]; g.add(ex);
        if (K) { var pt = K.timberSet(C - 0.35, H - 0.3); pt.position.set(s[2], 0, s[3] - 0.15); g.add(pt);
                 var lbx = K.label('↩ BACK TO CAVERN', { height: 0.34 }); lbx.position.set(s[2], H - 0.75, s[3] - 0.5); g.add(lbx); }
        [-1, 1].forEach(function (sd) { var cheek = new THREE.Mesh(M.wallGeo, M.wall); cheek.scale.set(0.12, 1, 1); cheek.position.set(sd * (C / 2 - 0.1), H / 2, s[3] - 0.08); cheek.rotation.y = Math.PI; g.add(cheek); });
        openNS = true; return;
      }
      var wall = new THREE.Mesh(M.wallGeo, isOpen ? M.face : M.wall); wall.position.set(s[2], H / 2, s[3]); wall.rotation.y = s[4]; wall.receiveShadow = true; g.add(wall);
      if (isOpen) {
        // chippable rock face: bulging rubble + glowing cracks
        // unworked rock: a jagged, bulging face with loose rubble heaped at its foot
        var bump = new THREE.Group(); bump.position.set(s[2], 0, s[3]); bump.rotation.y = s[4];
        var rr = rng(seed(nk + '|' + idx));
        for (var q = 0; q < 9; q++) {
          var chunk = new THREE.Mesh(M.faceGeo, M.wall), sz = 0.18 + rr() * 0.32;
          chunk.scale.set(sz * (1 + rr()), sz * (0.8 + rr() * 0.6), sz);
          chunk.position.set((rr() - 0.5) * C * 0.85, q < 5 ? sz * 0.6 : 0.6 + rr() * (H - 1.2), 0.12 + rr() * 0.25);
          chunk.rotation.set(rr() * 3, rr() * 3, rr() * 3); chunk.castShadow = true; bump.add(chunk);
        }
        g.add(bump);
        for (var c = 0; c < 3; c++) { var cr = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6 + c * 0.35, 0.02), M.crack); cr.position.set(s[2] * 0.88 + (s[0] ? 0 : (c - 1) * 0.5), H * 0.45 + (c % 2 ? 0.25 : -0.2), s[3] * 0.88 + (s[0] ? (c - 1) * 0.5 : 0)); cr.rotation.y = s[4]; cr.rotation.z = (c - 1) * 0.35; g.add(cr); }
        var hp = t.hp[nk] == null ? FACE_HP : t.hp[nk];
        wall.userData = { face: true, idx: idx, x: nx, z: nz, tileKey: k };
        bump.children.forEach(function (ch) { ch.userData = wall.userData; faceMeshes.push(ch); });
        faceMeshes.push(wall);
        if (hp < FACE_HP) bump.children.forEach(function (ch, ci) { if (ci % 3 === 0) ch.visible = false; });
      }
      if (G.isGem && K && z <= 1 && ((x * 7 + z * 13 + s[0] * 3 + s[1] * 5) % 9 === 0)) {  // a few crystals by the tunnel mouth only (phones lagged with one every few metres)
        var cc = K.crystalCluster({ color: [0x9b30d4, 0x2255cc, 0x00c04a, 0xd91040, 0x44aaff][(x + z) % 5], seed: x * 31 + z * 7, size: 0.35, count: 5, glow: 0.6 });
        cc.position.set(s[2] * 0.8, 0.02, s[3] * 0.8); cc.rotation.y = s[4]; g.add(cc);
      }
    });
    if (K) {   // timber set shores up the section
      var ts = K.timberSet(C - 0.55, H - 0.35); if (openEW && !openNS) ts.rotation.y = Math.PI / 2; g.add(ts);
    }
    scene.add(g); tiles[k] = g; return g;
  }
  function buildZone(idx) { var t = T(idx); Object.keys(t.dug).forEach(function (k2) { var p = k2.split('_'); buildTile(idx, +p[0], +p[1]); }); t.lanterns.forEach(function (l) { addLanternMesh(idx, l[0], l[1]); }); }

  /* ── entering / leaving ── */
  function openEntrance(idx, wx, wy, wz, angle, withToast) {
    entrances[idx] = { x: wx, z: wz };
    // the adit itself (rock cheeks, timbers, dark mouth) is built by the cavern; this just labels it
    var r0 = Math.hypot(wx, wz) || 1, k0 = (r0 - 2.9) / r0;
    var lb = K ? K.label('⛏️ TUNNEL ' + (idx + 1) + ' — walk in', { height: 0.5 }) : null;
    if (lb) { lb.position.set(wx * k0, 4.4, wz * k0); scene.add(lb); }
    if (withToast) API.toast('🪨 The wall gives way — a tunnel opens! Walk in, bring 🪵 planks and 🏮 lanterns.');
  }
  function fade(cb) {
    var f = document.getElementById('ct-fade');
    if (!f) { f = document.createElement('div'); f.id = 'ct-fade'; f.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .25s;z-index:900'; document.body.appendChild(f); }
    f.style.opacity = '1'; setTimeout(function () { cb(); f.style.opacity = '0'; }, 260);
  }
  function enter(idx) {
    lastTeleport = performance.now();
    fade(function () {
      if (!st.built || !st.built[idx]) { st.built = st.built || {}; st.built[idx] = true; buildZone(idx); }
      zone = idx; var w = tileWorld(idx, MID, 0);
      G.camera.position.set(w.x, 2.2, w.z + C * 0.2); window.CaveExp.setYaw(0);
      window.CaveExp.torchScale = 0.28;
      API.toast('⛏️ Tunnel ' + (idx + 1) + ' — chip the rock faces to dig deeper (' + WOOD_PER_SECTION + ' 🪵 planks per section). Past the entrance it is dark: hang 🏮 lanterns (L) as you go — you can only dig and see ore where there is light. You have ' + st.lanterns + '.');
    });
  }
  function leave() {
    var idx = zone; lastTeleport = performance.now();
    fade(function () {
      zone = null; window.CaveExp.torchScale = 1;
      var e = entrances[idx] || { x: 0, z: 22 }, r = Math.hypot(e.x, e.z) || 1, k = (r - 3.2) / r;
      G.camera.position.set(e.x * k, 2.2, e.z * k); window.CaveExp.setYaw(Math.atan2(e.x, e.z));
      API.toast('Back in the cavern.');
    });
  }

  /* ── collision inside tunnels ── */
  function inside(x, z) {
    var t = T(zone), o = origin(zone), pad = 0.45;
    var gx = Math.round((x - o.x) / C) + MID, gz = Math.round((o.z - z) / C);
    for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++) {
      var tx = gx + dx, tz = gz + dz; if (!t.dug[key(tx, tz)]) continue;
      var w = tileWorld(zone, tx, tz);
      var mW = t.dug[key(tx - 1, tz)] ? 0 : pad, mE = t.dug[key(tx + 1, tz)] ? 0 : pad;
      var mN = t.dug[key(tx, tz + 1)] ? 0 : pad, mS = (t.dug[key(tx, tz - 1)] || (tx === MID && tz === 0)) ? 0 : pad;
      if (x >= w.x - C / 2 + mW && x <= w.x + C / 2 - mE && z >= w.z - C / 2 + mN && z <= w.z + C / 2 - mS + (tz === 0 ? 0.6 : 0)) return true;
    }
    return false;
  }
  function constrain(prevX, prevZ) {
    if (zone == null) return false;
    var p = G.camera.position;
    if (!inside(p.x, p.z)) {
      var nx = p.x, nz = p.z; p.x = prevX; p.z = prevZ;
      if (inside(nx, prevZ)) p.x = nx; else if (inside(prevX, nz)) p.z = nz;
    }
    return true;
  }

  /* ── digging ── */
  function faceInFront() {
    var cam = G.camera, fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), best = null, bd = 9;
    faceMeshes.forEach(function (m) {
      if (!m.userData.face || m.geometry.type !== 'PlaneGeometry') return;
      var wp = new THREE.Vector3(); m.getWorldPosition(wp); var d = wp.distanceTo(cam.position);
      var dir = wp.clone().sub(cam.position).normalize(); if (d < 3.2 && dir.dot(fwd) > 0.35 && d < bd) { bd = d; best = m; }
    });
    return best;
  }
  function chip(target) {
    var u = target.userData, t = T(u.idx), k = key(u.x, u.z);
    var mz = maze(u.idx), faceDepth = mz.depth[k] || 1, here = G.camera.position, lit = isLit(here.x, here.z);
    if (faceDepth >= DARK_DEPTH && !lit) { API.toast('🌑 Too dark to dig this deep — hang a 🏮 lantern (L) within 2 sections of you. ' + (st.lanterns > 0 ? 'You have ' + st.lanterns + '.' : 'Buy more from the Ore Buyer.')); return; }
    if (G.stamina < API.digCost()) { API.toast('💪 Too tired — rest a moment'); return; }
    var hp = t.hp[k] == null ? FACE_HP : t.hp[k];
    if (hp <= 1 && (G.wood || 0) < WOOD_PER_SECTION) { API.toast('🪵 You need ' + WOOD_PER_SECTION + ' wood planks to shore up the next section — chop trees in the sand camp.'); return; }
    G.stamina = Math.max(0, G.stamina - API.digCost());
    hp -= 1; t.hp[k] = hp;
    var wp = new THREE.Vector3(); target.getWorldPosition(wp);
    if (Math.random() < 0.35) dropOre(wp.x, wp.z, u.idx, u.x, u.z, 'gravel');
    if (hp > 0) { API.toast('⛏️ Chipping… ' + hp + ' more hit' + (hp === 1 ? '' : 's')); API.refreshHUD(); buildTile(target.userData.idx, +target.userData.tileKey.split(':')[1].split('_')[0], +target.userData.tileKey.split(':')[1].split('_')[1]); return; }
    // break through: new section, timbered with planks
    G.wood = (G.wood || 0) - WOOD_PER_SECTION; delete t.hp[k]; t.dug[k] = 1;
    buildTile(u.idx, u.x, u.z);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { if (t.dug[key(u.x + d[0], u.z + d[1])]) buildTile(u.idx, u.x + d[0], u.z + d[1]); });
    var m = maze(u.idx), depth = m.depth[k] || 1, nw = tileWorld(u.idx, u.x, u.z);
    var finds = G.reserve > 0 ? 1 + (Math.random() < 0.5 ? 1 : 0) + (depth > m.maxDepth * 0.6 && Math.random() < 0.5 ? 1 : 0) + (lit && depth >= DARK_DEPTH && Math.random() < 0.3 ? 1 : 0) : 0;
    for (var f = 0; f < finds; f++) dropOre(nw.x, nw.z, u.idx, u.x, u.z, null, depth / Math.max(1, m.maxDepth));
    var branches = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(function (d) { var nk = key(u.x + d[0], u.z + d[1]); return m.open[nk] && !t.dug[nk]; }).length;
    API.toast(finds ? '⛏️ Broke through! Ore spotted in the rubble' + (branches > 1 ? ' — the tunnel forks here.' : '.') : (G.reserve > 0 ? '⛏️ Broke through.' + (branches > 1 ? ' The tunnel forks here.' : '') : '⛏️ Broke through — this seam is worked out.'));
    API.refreshHUD(); API.autoSave();
    if (API.onSectionDug) try { API.onSectionDug(sectionsDug()); } catch (_) {}
  }
  function dropOre(x, z, idx, gx, gz, forceId, richness) {
    var pool = G.isGem ? API.CRYSTAL_POOL : API.ROCK_POOL, id = forceId;
    if (!id) { var r = Math.random() * (0.35 + (richness || 0) * 0.65); id = pool[Math.min(pool.length - 1, Math.floor(r * pool.length) + (richness > 0.7 && Math.random() < 0.4 ? 2 : 0))]; }
    var m = API.CATALOG[id] || API.CATALOG.gravel;
    if (!forceId) G.reserve = Math.max(0, G.reserve - 1);
    API.spawnNugget(x + (Math.random() - 0.5) * 1.2, 0.35, z + (Math.random() - 0.5) * 1.2, m);
    var n = G.nuggets[G.nuggets.length - 1]; if (n) n.loose = true;
  }
  function dig() { var f = faceInFront(); if (f) chip(f); else API.toast(zone != null ? 'Face a rock face (glowing cracks) to dig — or hang a 🏮 lantern (L).' : 'Move closer to a glowing vein or cracked wall.'); }
  function onAction(ray) {
    if (zone == null) return false;
    var hits = ray.intersectObjects(faceMeshes, false);
    if (hits.length && hits[0].distance < 4) { chip(hits[0].object); return true; }
    return false;
  }

  /** How deep (sections from the entrance) the player is right now; 0 in the cavern. */
  function currentDepth() {
    if (zone == null || !st) return 0;
    var p = G.camera.position, g = gridOf(zone, p.x, p.z), d = maze(zone).depth[key(g.x, g.z)];
    return d == null ? 1 : d;
  }
  /** Tunnel sections dug in total across every tunnel (the two entrance tiles don't count). */
  function sectionsDug() {
    if (!st) return 0; var n = 0;
    Object.keys(st.tunnels || {}).forEach(function (i) { n += Math.max(0, Object.keys(st.tunnels[i].dug || {}).length - 2); });
    return n;
  }
  /* ── lanterns ── */
  function lanternsLeft() { return st ? st.lanterns : 0; }
  function zoneOf(x) { if (x < ZONE_X - ZONE_STEP / 2) return -1; return Math.round((x - ZONE_X) / ZONE_STEP); }
  function gridOf(idx, x, z) { var o = origin(idx); return { x: Math.round((x - o.x) / C) + MID, z: Math.round((o.z - z) / C) }; }
  /** Is this spot lit? The cavern is lit; in a tunnel, the first sections catch the cavern's glow, beyond that only lanterns light it. */
  function isLit(x, z) {
    var idx = zoneOf(x); if (idx < 0) return true;
    var g = gridOf(idx, x, z), m = maze(idx), d = m.depth[key(g.x, g.z)];
    if (d != null && d < DARK_DEPTH) return true;
    var L = (st.tunnels[idx] && st.tunnels[idx].lanterns) || [];
    for (var i = 0; i < L.length; i++) { var dx = L[i][0] - x, dz = L[i][1] - z; if (dx * dx + dz * dz < LIT_R * LIT_R) return true; }
    return false;
  }
  /** Ore lying in the dark is invisible and can't be picked up until a lantern lights it. */
  function updateDarkOre(announce) {
    var nugs = (G && G.nuggets) || [], revealed = 0;
    for (var i = 0; i < nugs.length; i++) {
      var n = nugs[i]; if (n.collected || !n.loose || !n.mesh) continue;
      var dark = !isLit(n.mesh.position.x, n.mesh.position.z);
      if (n.hidden && !dark) revealed++;
      n.hidden = dark; n.mesh.visible = !dark;
    }
    if (announce && revealed) API.toast('🏮 The light reveals ' + revealed + ' piece' + (revealed === 1 ? '' : 's') + ' of ore lying in the dark!');
    return revealed;
  }
  function addLanternMesh(idx, x, z) {
    if (!K) return;
    var l = K.hangingLantern(0xffa24a, 0, 0, { noLight: true }); l.position.set(x, H - 0.45, z); scene.add(l);
    var hook = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 4), new THREE.MeshStandardMaterial({ color: 0x222222 })); hook.position.set(x, H - 0.22, z); scene.add(hook);
    lanternMeshes.push({ idx: idx, x: x, z: z, mesh: l });
  }
  function placeLantern() {
    if (st.lanterns <= 0) { API.toast('🏮 No lanterns left — buy more from the Ore Buyer.'); return; }
    var p = G.camera.position, idx = zone == null ? -1 : zone;
    st.lanterns -= 1;
    if (idx >= 0) T(idx).lanterns.push([+p.x.toFixed(2), +p.z.toFixed(2)]); else (st.cavernLanterns = st.cavernLanterns || []).push([+p.x.toFixed(2), +p.z.toFixed(2)]);
    addLanternMesh(idx, p.x, p.z);
    var rev = updateDarkOre(false);
    API.toast('🏮 Lantern hung (' + st.lanterns + ' left)' + (rev ? ' — the light reveals ' + rev + ' piece' + (rev === 1 ? '' : 's') + ' of ore!' : ' — this stretch is lit, dig on.')); API.refreshHUD(); API.autoSave();
  }
  function buyLantern() {
    if (API.spendTm) { if (!API.spendTm(8, 'Lanterns (cave)')) return false; }
    else { if ((G.localEnergy || 0) < 8) { API.toast('Need ⚡8 Energy — sell some ore first'); return false; } G.localEnergy -= 8; }
    st.lanterns += 1; API.refreshHUD(); API.autoSave(); API.toast('🏮 Lantern bought (' + st.lanterns + ')'); return true;
  }

  /* ── per frame ── */
  var _v = null;
  function tick(dt, now, camPos) {
    if (!st) return;
    // light pool follows the closest lanterns
    var near = lanternMeshes.map(function (l) { var dx = l.x - camPos.x, dz = l.z - camPos.z; return { l: l, d: dx * dx + dz * dz }; }).sort(function (a, b) { return a.d - b.d; });
    for (var i = 0; i < pool.length; i++) {
      var e = near[i];
      if (e && e.d < 900) { pool[i].position.set(e.l.x, H - 0.55, e.l.z); pool[i].intensity = 1.9 * (0.9 + Math.sin(now * 0.012 + i * 1.7) * 0.06 + Math.sin(now * 0.037 + i) * 0.04); }
      else pool[i].intensity = 0;
    }
    if (now - _litTick > 250) {
      _litTick = now; updateDarkOre(false);
      if (zone != null && !isLit(camPos.x, camPos.z) && now - _darkWarnAt > 25000) { _darkWarnAt = now; API.toast('🌑 It\'s dark here — ore you dig can\'t be seen and deeper faces can\'t be worked. Hang a 🏮 lantern (L).'); }
    }
    if (performance.now() - lastTeleport < 900) return;
    if (zone == null) {
      for (var idx in entrances) { var en = entrances[idx], dx2 = camPos.x - en.x, dz2 = camPos.z - en.z; if (dx2 * dx2 + dz2 * dz2 < 1.3 * 1.3) { enter(+idx); return; } }
    } else {
      var w = tileWorld(zone, MID, 0);
      if (camPos.z > w.z + C / 2 + 0.25 && Math.abs(camPos.x - w.x) < C / 2) leave();
    }
  }
  function save(saved) { if (st) { saved.caveTunnels = saved.caveTunnels || {}; saved.caveTunnels[G.isGem ? 'gem' : 'rock'] = { tunnels: st.tunnels, lanterns: st.lanterns, cavernLanterns: st.cavernLanterns || [] }; } }

  function init(api) {
    API = api; G = api.G; THREE = G.THREE; scene = G.scene; K = window.TM3D || null;
    var saved = (G.saved && G.saved.caveTunnels && G.saved.caveTunnels[G.isGem ? 'gem' : 'rock']) || {};
    st = { tunnels: saved.tunnels || {}, lanterns: saved.lanterns == null ? 4 : saved.lanterns, cavernLanterns: saved.cavernLanterns || [], built: {} };
    for (var i = 0; i < POOL; i++) { var pl = new THREE.PointLight(0xffa24a, 0, 11, 1.6); pl.position.set(0, -50, 0); scene.add(pl); pool.push(pl); }
    st.cavernLanterns.forEach(function (l) { addLanternMesh(-1, l[0], l[1]); });
    // lanterns already hung in every tunnel count for lighting even before that tunnel is visited
    setTimeout(function () { try { updateDarkOre(false); } catch (_) {} }, 0);
    window.CaveExp.constrain = constrain;
    API.refreshHUD();
  }

  window.CaveTunnels = { init: init, openEntrance: openEntrance, tick: tick, dig: dig, onAction: onAction, inTunnel: function () { return zone != null; },
    placeLantern: placeLantern, buyLantern: buyLantern, lanternsLeft: lanternsLeft, save: save, isLit: function (x, z) { return st ? isLit(x, z) : true; }, currentDepth: currentDepth, sectionsDug: sectionsDug };
})();
