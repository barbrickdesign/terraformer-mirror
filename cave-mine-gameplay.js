/*
 * cave-mine-gameplay.js — TerraMine Cave Mining Gameplay
 * ─────────────────────────────────────────────────────────────
 * Loaded by cave-experience.html after the Three.js scene is ready.
 * Reads/writes state via localStorage using the same cfgMine_<uid>_<plotId>
 * key as terramine-mine3d.js, plus cfgCaveEntry (input) / cfgCaveReturn (output).
 *
 * Features:
 *  • Ore vein dig spots embedded in cave walls (glowing nodes)
 *  • First-person DIG interaction (proximity + button)
 *  • Ore nugget spawning + auto-collect on approach
 *  • Merchant NPC (glowing campfire marker) — sell inventory via mine-settle edge fn
 *  • HUD overlay (energy, inventory, depth, exit)
 *  • State saved back to localStorage on exit; cfgCaveReturn written for game.js
 */
(function () {
  'use strict';

  /* ── Constants ── */
  var DIG_RANGE        = 4.0;   // metres — must be within this to dig a vein
  var COLLECT_RANGE    = 1.8;   // metres — auto-collect nuggets within this radius
  var MERCHANT_RANGE   = 5.0;   // metres — show sell panel within this radius
  /* Backpack cap + dig cost are DERIVED FROM THE SHARED SAVE'S UPGRADES in
     loadEntry() — same formulas as terramine-mine3d.js, so the cave feels like
     the same game as the sand camp (GAME_LOOP_SPEC §3 controls/variable parity).
     These are the defaults for a fresh save. */
  var MAX_INVENTORY    = 40;    // 30 + backpack(1)*10 — overwritten in loadEntry
  var DIG_COST_STAMINA = 6;     // max(3, 6-(shovel-1)) — overwritten in loadEntry
  var STAMINA_MAX      = 100;   // 100 + (stamina-1)*25 — overwritten in loadEntry
  var DIG_YIELD        = 1;     // 1 + floor((shovel-1)/2) — same as the camp, overwritten in loadEntry
  var AUTO_SAVE_MS     = 30000; // auto-save every 30 s

  /* Mineral catalog (kept in sync with terramine-mine3d.js / mine-settle) */
  var CATALOG = {
    gravel:      { id:'gravel',      name:'Gravel',        emoji:'🪨', color:0x9c9488, value:1   },
    quartz:      { id:'quartz',      name:'Quartz',        emoji:'⚪', color:0xe8e8ee, value:3   },
    pyrite:      { id:'pyrite',      name:'Pyrite',        emoji:'🟡', color:0xc9a227, value:5   },
    goldflk:     { id:'goldflk',     name:'Gold Flakes',   emoji:'✨', color:0xffd24a, value:12  },
    silver:      { id:'silver',      name:'Silver',        emoji:'⚙️', color:0xcfd6dc, value:18  },
    copper:      { id:'copper',      name:'Copper',        emoji:'🟠', color:0xb87333, value:15  },
    iron:        { id:'iron',        name:'Iron Ore',      emoji:'⚒️', color:0x747b84, value:14  },
    coal:        { id:'coal',        name:'Coal',          emoji:'⚫', color:0x2f2f35, value:7   },
    garnet:      { id:'garnet',      name:'Garnet',        emoji:'🔴', color:0x9b1c31, value:28  },
    goldnug:     { id:'goldnug',     name:'Gold Nugget',   emoji:'🥇', color:0xffbf00, value:60  },
    sapphire:    { id:'sapphire',    name:'Sapphire',      emoji:'🔷', color:0x2a6cf0, value:130 },
    goldvein:    { id:'goldvein',    name:'Gold Vein',     emoji:'🟨', color:0xf5c400, value:180 },
    // Gem Mine minerals
    emerald:     { id:'emerald',     name:'Emerald',       emoji:'💚', color:0x00c04a, value:240 },
    ruby:        { id:'ruby',        name:'Ruby',          emoji:'❤️', color:0xd91040, value:260 },
    amethyst:    { id:'amethyst',    name:'Amethyst',      emoji:'💜', color:0x9b30d4, value:40 },
    diamond:     { id:'diamond',     name:'Diamond',       emoji:'💎', color:0xcceeff, value:400 },
    topaz:       { id:'topaz',       name:'Topaz',         emoji:'💛', color:0xffd060, value:90  },
    alexandrite: { id:'alexandrite', name:'Alexandrite',   emoji:'🌟', color:0x6ab04c, value:450 }
  };

  /* Rock mine mineral pool; crystal mine uses gem pool */
  // dig-table weights (same as the camp CATALOG): common rock is common, gold and gems are rare
  var RARITY = { gravel: 100, quartz: 70, clay: 60, pyrite: 55, coal: 46, goldflk: 40, copper: 34, silver: 32, iron: 30, garnet: 22, goldnug: 14, sapphire: 8, goldvein: 5, platinum: 3, ree: 2, emerald: 6, ruby: 5, amethyst: 9, topaz: 10, diamond: 2, alexandrite: 3 };
  var ROCK_POOL    = ['gravel','quartz','pyrite','coal','goldflk','copper','iron','garnet','goldnug','silver'];
  var CRYSTAL_POOL = ['amethyst','topaz','emerald','ruby','diamond','alexandrite'];

  /* ── State ── */
  var G = {
    entry:      null,   // from localStorage cfgCaveEntry
    saved:      null,   // loaded cfgMine_ save
    inventory:  {},
    invCount:   0,
    stamina:    100,
    reserve:    400,
    localEnergy:0,      // energy earned this cave session
    isGem:      false,
    digSpots:   [],     // { mesh, light, pos:{x,y,z}, depleted, minId }
    nuggets:    [],     // { mesh, minId, value, collected }
    wallSections:[],    // { mesh, cracksGroup, health, maxHealth, pos, angle, depleted, savedIdx }
    nearWall:   null,   // nearest intact wall section within chip range
    merchantPos:null,   // THREE.Vector3
    nearMerchant:false,
    nearDig:    null,   // nearest depleted=false dig spot within range, or null
    panel:      null,   // sell panel DOM
    hud:        {},     // DOM refs
    saveKey:    '',
    autoSaveT:  null,
    THREE:      null,
    scene:      null,
    camera:     null
  };

  /* ── Wait for CaveExp to be ready ── */
  function init() {
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      if (window.CaveExp && window.CaveExp.scene) {
        clearInterval(t);
        G.THREE   = window.CaveExp.THREE;
        G.scene   = window.CaveExp.scene;
        G.camera  = window.CaveExp.camera;
        G.isGem   = window.CaveExp.IS_CRYSTAL;
        loadEntry();
        window.CaveMine = { G: G, CATALOG: CATALOG, ROCK_POOL: ROCK_POOL, CRYSTAL_POOL: CRYSTAL_POOL, spawnNugget: spawnNugget, toast: toast, onSectionDug: function () { if (G.reserve > 0) unsealNextSpot(true); },
          refreshHUD: refreshHUD, autoSave: autoSave, spendTm: spendTm, tmNow: tmNow, digCost: function () { return DIG_COST_STAMINA; }, maxInventory: function () { return MAX_INVENTORY; },
          lsGet: lsGet, lsSet: lsSet, collectNugget: collectNugget };
        if (window.CaveTunnels) window.CaveTunnels.init(window.CaveMine);
        buildDigSpots();
        buildWallSections();
        restoreLooseOre();
        spawnCaveWorkers();
        buildMerchant();
        buildHUD();
        window.CaveExp.onUpdate = tick;
        window.CaveExp.onAction = onAction;
        G.autoSaveT = setInterval(autoSave, AUTO_SAVE_MS);
        console.info('[CaveMine] gameplay loaded — mineType=' + (G.isGem ? 'crystal' : 'rock') + ' plot=' + (G.entry && G.entry.plotId));
      } else if (tries > 50) {
        clearInterval(t);
        console.error('[CaveMine] CaveExp not ready after 5 s — gameplay not loaded');
      }
    }, 100);
  }

  /* ── Helpers ── */
  // Professional floating label (auto-sized so text never overflows); falls back to a canvas plate.
  function makeLabel(text, color, height) {
    var THREE = G.THREE;
    if (window.TM3D) return window.TM3D.label(text, { height: height || 0.62, color: color });
    var c = document.createElement('canvas'), x = c.getContext('2d'); x.font = 'bold 40px system-ui';
    var w = Math.ceil(x.measureText(text).width) + 60; c.width = w; c.height = 72; x = c.getContext('2d');
    x.fillStyle = 'rgba(0,0,0,0.75)'; x.fillRect(0, 0, w, 72); x.font = 'bold 40px system-ui'; x.fillStyle = color || '#ffd86b'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, 38);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    var h = height || 0.62; sp.scale.set(h * w / 72, h, 1); return sp;
  }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    if (String(k).indexOf('cfgMine_') === 0) mirrorMineSave(k, v);
  }
  /* Cave progress is mirrored to Supabase (cfg_player_state.inventory.mineSaves)
     so it follows the player to other devices even if they never return to the
     map on this one. Merges into the existing inventory (never overwrites plots
     or home base). Debounced: at most one write every 8 s. */
  // Cloud save (tm-cloudsave.js): changed saves are pushed every 20 s, on exit and when the tab hides.
  var _mirrorTimer = null;
  function mirrorMineSave() {
    if (_mirrorTimer) return;
    _mirrorTimer = setTimeout(function () { _mirrorTimer = null; if (window.TMCloud) window.TMCloud.push(); }, 4000);
  }
  function countMap(m) { return Object.keys(m || {}).reduce(function (s, k) { return s + (m[k] || 0); }, 0); }
  function rnd() { return Math.random(); }
  function distSq(a, b) { var dx=a.x-b.x, dy=(a.y||0)-(b.y||0), dz=a.z-b.z; return dx*dx+dy*dy+dz*dz; }

  /* ── Load entry & mine state ── */
  function loadEntry() {
    G.entry = lsGet('cfgCaveEntry', {});
    var uid    = (G.entry && G.entry.userId)  || 'guest';
    var plotId = (G.entry && G.entry.plotId)  || (window.CaveExp.PLOT_ID) || 'demo';
    G.saveKey = 'cfgMine_' + uid + '_' + plotId;
    G.saved   = lsGet(G.saveKey, {});
    G.inventory = G.saved.inventory || {};
    // items carried down from the camp (bank → backpack) that the cave's own list doesn't know: take their names & prices from the camp
    try { var xc = (G.entry && G.entry.catalog) || {}; Object.keys(xc).forEach(function (id) { if (!CATALOG[id] && xc[id]) CATALOG[id] = { id: id, name: String(xc[id].name || id), emoji: xc[id].emoji || '🪨', color: 0xb0a080, value: Math.max(1, Number(xc[id].value) || 1) }; }); } catch (_) {}
    G.invCount  = countMap(G.inventory);
    // Parity with the sand camp: same upgrade-driven caps and costs (mine3d formulas)
    var upg = G.saved.upgrades || {};
    var upB = upg.backpack || 1, upW = upg.wheelbarrow || 1, upS = upg.shovel || 1, upSt = upg.stamina || 1;
    MAX_INVENTORY    = 30 + upB * 10 + (upW - 1) * 20;
    DIG_COST_STAMINA = Math.max(3, 6 - (upS - 1));
    STAMINA_MAX      = 100 + (upSt - 1) * 25;
    // (Ryan 2026-10-20) the camp's General Store upgrades follow you underground: boots = walk speed, shovel = finds per dig
    window.__caveSpeedMult = 1 + ((upg.boots || 1) - 1) * 0.18;
    DIG_YIELD = 1 + Math.floor((upS - 1) / 2);
    G.stamina   = (G.saved.stamina != null) ? Math.min(G.saved.stamina, STAMINA_MAX) : STAMINA_MAX;
    if (G.isGem) {
      G.reserve = (G.saved.gemReserve != null) ? G.saved.gemReserve : 500;
    } else {
      G.reserve = (G.saved.rockReserve != null) ? G.saved.rockReserve : 400;
    }
    G.localEnergy = 0; G.sessionSold = 0; G.sessionSpent = 0;
    { var en = G.entry || {}; G.gold = Number(en.gold) || 0;
      // server balance at entry: newer camps pass it directly; older ones passed balance + camp pending
      G.serverTm = en.serverTm != null ? Number(en.serverTm) || 0 : Math.max(0, (Number(en.tm) || 0) - campPending()); }
    G.wood = Number(G.saved.wood) || 0;          // planks chopped in the sand camp
  }

  /* ── Mineral selection (deterministic, same as mine3d.js) ── */
  function mulberry32(a) {
    return function () { a|=0; a=(a+0x6D2B79F5)|0; var t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; };
  }
  function hashStr(s) { var h=2166136261>>>0; for(var i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }
  function pickMineral(spotIdx) {
    var pool = G.isGem ? CRYSTAL_POOL : ROCK_POOL;
    var rnd2 = mulberry32(hashStr((G.entry&&G.entry.plotId||'demo')+'|spot'+spotIdx));
    return pool[Math.floor(rnd2() * pool.length)];
  }

  /* ── Build ore vein dig spots — THE MAZE THAT ENDS (spec §3) ─────────────────
   * Veins form a serpentine tunnel run through the cave and unlock IN SEQUENCE:
   * each vein holds a finite yield; mining it out breaks through to the next
   * section deeper in. When the reserve is gone the final chamber is spent and
   * the whole mine goes dark — progression pushes you to the next mine. */
  var SPOT_YIELD = 30;   // digs per vein before breakthrough to the next
  // The cavern's own veins are FINITE and REMEMBERED (they used to refill on every visit):
  //  • 3 veins are open at the start; every further vein in the cavern opens only as you
  //    push the side tunnels deeper (1 per SECTIONS_PER_VEIN tunnel sections dug);
  //  • a mined-out vein regrows a little crystal/ore slowly: REGROW_DIGS after REGROW_HOURS.
  var SECTIONS_PER_VEIN = 4, REGROW_HOURS = 12, REGROW_DIGS = 6;
  function veinState() { var s = G.saved || {}; s.caveVeins = s.caveVeins || {}; var k = G.isGem ? 'gem' : 'rock'; return s.caveVeins[k] = s.caveVeins[k] || { v: [], opened: 3 }; }
  function veinsAllowed() { var dug = window.CaveTunnels && window.CaveTunnels.sectionsDug ? window.CaveTunnels.sectionsDug() : 0; return 3 + Math.floor(dug / SECTIONS_PER_VEIN); }
  function buildDigSpots() {
    var THREE = G.THREE, scene = G.scene;
    var R = 28;
    var N = G.isGem ? 16 : 12;
    // Record the full seam size on first visit so reveal progress survives reloads.
    if (G.saved && G.saved.caveInitReserve == null) { G.saved.caveInitReserve = G.reserve; autoSave(); }
    var initFull  = Math.max(G.reserve, (G.saved && G.saved.caveInitReserve) || G.reserve, 1);
    var consumed  = Math.max(0, initFull - G.reserve);
    var VS = veinState(), now0 = Date.now();
    var unlocked  = Math.min(N, Math.max(3, VS.opened || 3));   // veins opened so far (remembered)

    for (var i = 0; i < N; i++) {
      // Serpentine tunnel path: alternate sides, push deeper with each section
      var a = 0.35 + (i / N) * Math.PI * 1.55 * (i % 2 === 0 ? 1 : -1) * 0.5 + (i / N) * Math.PI * 1.1;
      var r = R - 3 - ((i * 7) % 7);
      var hgt = 0.8 + ((i * 11) % 4) * 0.6;
      var x = Math.cos(a) * r, z = Math.sin(a) * r;
      var sealed   = (i >= unlocked) && G.reserve > 0;   // not yet revealed — dark rock
      var rec = VS.v[i] || (VS.v[i] = { y: SPOT_YIELD, at: 0 });
      if (rec.y <= 0 && rec.at && now0 - rec.at >= REGROW_HOURS * 3600e3) { rec.y = REGROW_DIGS; rec.at = 0; rec.regrown = (rec.regrown || 0) + 1; }   // slow regrowth
      var depleted = G.reserve <= 0 || (!sealed && rec.y <= 0);
      var minId = pickMineral(i);
      var m = CATALOG[minId] || CATALOG.gravel;
      var dark = sealed || depleted;

      var mat = new THREE.MeshStandardMaterial({
        color: dark ? 0x333333 : m.color,
        emissive: dark ? 0x111111 : m.color,
        emissiveIntensity: dark ? 0 : (G.isGem ? 0.7 : 0.5),
        metalness: 0.7, roughness: 0.3, transparent: true, opacity: dark ? 0.3 : 0.92
      });
      var geo = new THREE.IcosahedronGeometry(0.24 + ((i * 13) % 6) * 0.04, 1);
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, hgt, z);
      scene.add(mesh);
      if (window.TM3D) {   // the vein sits in a real rock outcrop instead of floating
        var _vr = window.TM3D.tex.rock({ base: G.isGem ? '#3a2d52' : '#7a6e62', repeat: [1, 1] });
        var boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 1), new THREE.MeshStandardMaterial({ map: _vr.map, bumpMap: _vr.bump, bumpScale: 0.1, roughness: 1, flatShading: true }));
        boulder.scale.set(1.25, Math.max(0.6, hgt * 0.75), 1.05); boulder.position.set(x * 1.03, hgt * 0.45, z * 1.03); boulder.rotation.y = i; boulder.castShadow = boulder.receiveShadow = true; scene.add(boulder);
        if (window.CaveExp && window.CaveExp.obstacles) window.CaveExp.obstacles.push({ x: x * 1.03, z: z * 1.03, r: 1.0 });
        if (!G.isGem) { geo = new THREE.OctahedronGeometry(0.2 + ((i * 13) % 6) * 0.03, 0); mesh.geometry.dispose(); mesh.geometry = geo; }
        else { mesh.geometry.dispose(); mesh.geometry = window.TM3D.crystalGeometry(0.1, 0.45); mesh.rotation.z = 0.4; }
      }

      // Every spot gets its light up front (dark ones at 0). Adding lights later forces
      // three.js to recompile every shader — that was the freeze when digging.
      // (2026-10-20) phones: no light per vein — the glowing ore is emissive already, and every point light costs every pixel
      var pl = null;
      if (!window.__caveMobile) { pl = new THREE.PointLight(m.color, dark ? 0 : 0.7, 4); pl.position.set(x, hgt + 0.2, z); scene.add(pl); }

      G.digSpots.push({ mesh: mesh, light: pl, pos: { x: x, y: hgt, z: z }, depleted: depleted, sealed: sealed, yield: Math.max(0, rec.y), minId: minId, phase: i * 0.55, vi: i });
    }
  }
  /* Breakthrough: reveal the next sealed vein deeper in the tunnel run */
  function unsealNextSpot(fromTunnels) {
    var VS = veinState(), open = G.digSpots.filter(function (s) { return !s.sealed; }).length;
    if (open >= veinsAllowed()) {
      if (!fromTunnels) toast('🪨 This vein is mined out. The cavern\'s veins are finite — dig deeper into the side tunnels: every ' + SECTIONS_PER_VEIN + ' tunnel sections expose a new vein here. Mined-out veins regrow a little after ' + REGROW_HOURS + ' h.');
      return false;
    }
    for (var i = 0; i < G.digSpots.length; i++) {
      var sp = G.digSpots[i];
      if (sp.sealed) {
        VS.opened = Math.max(VS.opened || 3, i + 1); var rv = VS.v[i] || (VS.v[i] = {}); rv.y = SPOT_YIELD; rv.at = 0;
        sp.sealed = false; sp.depleted = false; sp.yield = SPOT_YIELD;
        var m = CATALOG[sp.minId] || CATALOG.gravel;
        sp.mesh.material.color.setHex(m.color);
        sp.mesh.material.emissive.setHex(m.color);
        sp.mesh.material.emissiveIntensity = G.isGem ? 0.7 : 0.5;
        sp.mesh.material.opacity = 0.92;
        if (sp.light) { sp.light.visible = true; sp.light.intensity = 0.7; }
        toast('⛏️ TUNNEL BREAKTHROUGH! A new ' + m.name + ' vein glows deeper in the maze…');
        return true;
      }
    }
    return false;
  }

  /* ── Merchant NPC (glowing campfire marker at cave entrance area) ── */
  function buildMerchant() {
    var THREE = G.THREE, scene = G.scene;
    var mx = 6, my = 0, mz = 20;
    G.merchantPos = new THREE.Vector3(mx, my, mz);

    /* Rest fire: stone pit + flames. Standing beside it restores stamina (free), with green energy sparks. */
    var K0 = window.TM3D, fpx = mx - 2.4, fpz = mz + 1.6;
    var fl = new THREE.PointLight(0xff9a22, 2.2, 12); fl.position.set(fpx, my + 0.8, fpz); scene.add(fl);
    if (K0 && K0.firePit) {
      var pit = K0.firePit({ size: 1 }); pit.position.set(fpx, my, fpz); scene.add(pit); G.restFire = pit.userData.flame;
      G.restSparks = K0.energySparks(scene, fpx, my + 0.5, fpz);
    } else {
      var flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 8), new THREE.MeshBasicMaterial({ color: 0xff7a20 })); flame.position.set(fpx, my + 0.3, fpz); scene.add(flame);
    }
    G.restFirePos = new THREE.Vector3(fpx, my, fpz); G.restFireLight = fl;
    if (window.CaveExp && window.CaveExp.obstacles) window.CaveExp.obstacles.push({ x: fpx, z: fpz, r: 0.95 });
    var flb = makeLabel('🔥 REST FIRE', '#9effc2', 0.4); flb.position.set(fpx, my + 2.7, fpz); scene.add(flb);

    /* Ore buyer's stall: plank counter, scale, lantern, awning */
    if (window.TM3D) {
      var K = window.TM3D, wood = K.mat(K.tex.planks({ base: '#6f5130', boards: 6 }), { roughness: 0.9 });
      var stall = new THREE.Group();
      var counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.7), wood); counter.position.set(0, 0.5, 0); counter.castShadow = counter.receiveShadow = true; stall.add(counter);
      var top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.85), wood); top.position.y = 1.04; stall.add(top);
      [-1.05, 1.05].forEach(function (px) { var post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), wood); post.position.set(px, 1.2, -0.3); stall.add(post); });
      var aw = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 1.2), K.mat(K.tex.corrugated({ base: '#7c8288', rust: 0.7 }), { metalness: 0.6, roughness: 0.5 })); aw.position.set(0, 2.42, 0.1); aw.rotation.x = 0.12; stall.add(aw);
      var brass = new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 0.95, roughness: 0.3 });
      var sBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.35, 12), brass); sBase.position.set(0.55, 1.25, 0); stall.add(sBase);
      var beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.03), brass); beam.position.set(0.55, 1.43, 0); stall.add(beam);
      [-0.28, 0.28].forEach(function (o) { var pan = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.03, 16), brass); pan.position.set(0.55 + o, 1.3, 0); stall.add(pan); });
      var lan = K.hangingLantern(0xffb060, 1.4, 9); lan.position.set(-0.7, 2.15, 0.2); stall.add(lan);
      var nug = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: 0xffc640, metalness: 1, roughness: 0.25 })); nug.position.set(-0.3, 1.14, 0.1); stall.add(nug);
      stall.position.set(mx + 1.8, my, mz - 0.6); stall.rotation.y = -0.6; scene.add(stall);
      if (window.CaveExp && window.CaveExp.obstacles) window.CaveExp.obstacles.push({ x: mx + 1.8, z: mz - 0.6, r: 1.3 });
    }
    var lbl = makeLabel('💰 ORE BUYER'); lbl.position.set(mx, my + 2.6, mz); scene.add(lbl);

    /* Exit marker at the cave mouth (far south, near camera start) */
    /* The way out: a timbered adit in the south wall with daylight spilling down it. Walk in to return to camp. */
    var dayC = document.createElement('canvas'); dayC.width = 64; dayC.height = 128; var dx2 = dayC.getContext('2d');
    var dg = dx2.createLinearGradient(0, 0, 0, 128); dg.addColorStop(0, '#fff6dc'); dg.addColorStop(0.45, '#e9c98e'); dg.addColorStop(1, '#6b5234'); dx2.fillStyle = dg; dx2.fillRect(0, 0, 64, 128);
    var rg2 = dx2.createRadialGradient(32, 40, 2, 32, 40, 70); rg2.addColorStop(0, 'rgba(255,255,255,0.9)'); rg2.addColorStop(1, 'rgba(0,0,0,0.35)'); dx2.fillStyle = rg2; dx2.fillRect(0, 0, 64, 128);
    var ex = buildAdit(Math.PI, 97, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dayC) }));
    G.exitAdit = ex.fr;
    var em = new THREE.PointLight(0xffe7b8, 1.3, 9); var ep = new THREE.Vector3(0, 2.2, 2.4); ex.g.localToWorld(ep); em.position.copy(ep); scene.add(em);
    var elbl = makeLabel('☀️ EXIT TO CAMP — walk in', '#ffe7b8', 0.62); var lp2 = new THREE.Vector3(0, 3.0, 3.1); ex.g.localToWorld(lp2); elbl.position.copy(lp2);
    elbl.material.depthTest = false; elbl.renderOrder = 50; scene.add(elbl);   // always readable, never hidden by the lintel rock
    G.exitMarkerPos = new THREE.Vector3(ex.fr.dir.x * ex.fr.rStand, 2.2, ex.fr.dir.z * ex.fr.rStand);
  }

  /* ── Breakable wall sections — chip to reveal deeper maze passages ──────────
   * Six rock-slab panels are embedded in the cave wall at different angles.
   * Each has a finite health (WALL_HEALTH hits). Mining them chips away rubble;
   * at zero health the slab crumbles and a glowing tunnel passage opens behind it,
   * containing 2-3 fresh ore nodes (winding maze progression).
   * Sections are saved/restored so progress persists across sessions. */
  var WALL_HEALTH     = 4;          // hits to break through one wall
  var WALL_CHIP_RANGE = 3.5;        // metres — must be within to chip
  /* Six wall angles evenly around the cave (avoiding the entrance at z=+26) */
  var WALL_ANGLES = [-2.0, -1.1, -0.3, 0.6, 1.5, 2.4];

  /* Where each boarded entrance sits: flush against the real cavern wall */
  function wallKey() { return G.isGem ? 'caveWallsGem' : 'caveWallsRock'; }
  function savedWallArr() { var sv = G.saved || {}; return sv[wallKey()] || (!G.isGem ? sv.caveWalls : null) || []; }
  function entranceFrame(angle) {
    var CE = window.CaveExp, wr = (CE && CE.wallRadius) ? CE.wallRadius(angle) : 31;
    var rVoid = wr - 0.2;                                // the dark mouth touches the rock
    return { wr: wr, rVoid: rVoid, rBoards: rVoid - 1.55, rStand: rVoid - 2.5,
             dir: { x: Math.sin(angle), z: -Math.cos(angle) } };
  }
  /* Player clamp near entrances: stand at the boards; walk into the mouth once it is open */
  function maxRadiusAt(x, z) {
    var CE = window.CaveExp, R = (CE && CE.R) || 34, a = Math.atan2(x, -z);
    var base = Math.min(R - 4, (CE && CE.wallRadius ? CE.wallRadius(a) : R) - 1.5);
    for (var i = 0; i < G.wallSections.length; i++) {
      var ws = G.wallSections[i], f = ws.frame, lat = Math.abs(x * f.dir.z - z * f.dir.x), along = x * f.dir.x + z * f.dir.z;
      if (along < 0 || lat > 2.6) continue;
      if (ws.depleted && lat < 0.95) return f.rVoid - 0.1;          // inside the open mouth
      base = Math.min(base, f.rStand);                              // stop in front of the boards / rock cheeks
    }
    var ef = G.exitAdit;
    if (ef) { var lat2 = Math.abs(x * ef.dir.z - z * ef.dir.x), al2 = x * ef.dir.x + z * ef.dir.z;
      if (al2 > 0 && lat2 < 2.6) { if (lat2 < 0.95) return ef.rVoid - 0.1; base = Math.min(base, ef.rStand); } }
    return base;
  }

  var _aditM = null;
  function aditMats() {
    if (_aditM) return _aditM;
    var THREE = G.THREE, K = window.TM3D;
    var rt = K ? K.tex.rock({ base: G.isGem ? '#3a2d52' : '#6f655a', flecks: G.isGem ? ['#9b6ad4', '#44aaff'] : ['#c9a24a', '#8a7a55'], strata: !G.isGem, repeat: [1, 1] }) : null;
    var wg = K ? K.tex.woodGrain({ base: '#6a4a2c', repeat: [3, 1] }) : null;
    return (_aditM = {
      rock: new THREE.MeshStandardMaterial({ map: rt ? rt.map : null, bumpMap: rt ? rt.bump : null, bumpScale: 0.25, color: G.isGem ? 0x8a78b0 : 0xa89c90, roughness: 1, metalness: G.isGem ? 0.15 : 0.02 }),
      plank: new THREE.MeshStandardMaterial({ map: wg ? wg.map : null, bumpMap: wg ? wg.bump : null, bumpScale: 0.02, color: wg ? 0xc9b8a4 : 0x6a4a2c, roughness: 0.92 }),
      nail: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.7, roughness: 0.4 }),
      dark: new THREE.MeshBasicMaterial({ color: 0x000000 }),
      hit: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    });
  }
  function aditBoulder(parent, x, y, z, sx, sy, sz, seedN) {
    var THREE = G.THREE, g = new THREE.DodecahedronGeometry(1, 1), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var f = 0.82 + Math.abs(Math.sin(p.getX(i) * 4.1 + p.getY(i) * 2.7 + p.getZ(i) * 3.3 + seedN)) * 0.3; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); }
    g.computeVertexNormals(); var m = new THREE.Mesh(g, aditMats().rock); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(seedN, seedN * 1.7, seedN * 0.6); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  }
  /* A timbered adit cut into the cavern wall at `angle` (rock cheeks + lintel, two timber sets, mouth).
     Local +z points into the cavern. */
  function buildAdit(angle, seedN, mouthMat) {
    var THREE = G.THREE, K = window.TM3D, M = aditMats(), fr = entranceFrame(angle);
    var g = new THREE.Group(); g.position.set(fr.dir.x * fr.rVoid, 0, fr.dir.z * fr.rVoid); g.lookAt(0, 0, 0); G.scene.add(g);
    var mouth = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.9), mouthMat || M.dark); mouth.position.set(0, 1.4, 0.02); g.add(mouth);
    [-1, 1].forEach(function (sd) {
      var side = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.0), M.rock); side.position.set(sd * 1.25, 1.45, 0.8); side.rotation.y = -sd * Math.PI / 2; g.add(side);
      aditBoulder(g, sd * 2.0, 1.2, 0.9, 0.85, 1.6, 1.0, seedN * 3 + sd);
      aditBoulder(g, sd * 2.3, 2.9, 0.5, 0.9, 1.1, 0.9, seedN * 5 + sd * 2);
      aditBoulder(g, sd * 1.75, 0.25, 1.75, 0.45, 0.3, 0.4, seedN + sd * 7);
    });
    var roof = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.6), M.rock); roof.rotation.x = Math.PI / 2; roof.position.set(0, 2.95, 0.8); g.add(roof);
    aditBoulder(g, 0, 3.55, 0.8, 2.2, 0.75, 1.1, seedN * 11);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.7), M.rock); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.01, 0.8); g.add(floor);
    if (K) { var ts = K.timberSet(2.45, 2.75); ts.position.z = 1.45; g.add(ts); var ts2 = K.timberSet(2.35, 2.7); ts2.position.z = 0.35; g.add(ts2); }
    return { g: g, fr: fr };
  }

  /* ── Hired workers who moved down here once the sand pit ran dry ──
     They dig by the open tunnel and the veins, and every ~35 s bank a haul. The haul is added
     to the camp's pending balance (tmCampPending_<uid>), which the camp settles with the
     server — the same path as camp income, so nothing is lost or double-counted. */
  function spawnCaveWorkers() {
    G.caveWorkers = [];
    var sv = G.saved || {}, K = window.TM3D, THREE = G.THREE;
    var n = Math.min(4, Number(sv.workerJobs && sv.workerJobs.mine != null ? sv.workerJobs.mine : sv.workers) || 0);
    if (G.isGem || !K || !K.skeleton || n <= 0 || !(sv.reserve != null && sv.reserve <= 0)) return;
    var spots = [];
    G.wallSections.forEach(function (ws) { if (ws.depleted) { var f = ws.frame, r = f.rStand + 0.4; [-1.6, 1.6].forEach(function (lat) { spots.push({ x: f.dir.x * r + f.dir.z * lat, z: f.dir.z * r - f.dir.x * lat, face: Math.atan2(f.dir.x, f.dir.z) }); }); } });
    G.digSpots.forEach(function (sp) { if (!sp.sealed) spots.push({ x: sp.pos.x * 0.92, z: sp.pos.z * 0.92, face: Math.atan2(sp.pos.x, sp.pos.z) }); });
    if (!spots.length) spots.push({ x: 4, z: 6, face: 0 });
    for (var i = 0; i < n; i++) {
      var sp = spots[i % spots.length], sk = K.skeleton({ coatColor: '#5b4a36', hatColor: '#3a2614', bandana: '#8a2a22' });
      var pick = new THREE.Group();
      var handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.62, 6), new THREE.MeshStandardMaterial({ color: 0x7b5632, roughness: 0.9 })); handle.position.y = -0.3; pick.add(handle);
      var head = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.42, 6), new THREE.MeshStandardMaterial({ color: 0x5b6168, metalness: 0.8, roughness: 0.4 })); head.rotation.z = Math.PI / 2; head.position.y = -0.58; pick.add(head);
      if (sk.rig && sk.rig.rHand) sk.rig.rHand.add(pick);
      sk.group.position.set(sp.x, 0, sp.z); sk.group.rotation.y = sp.face; G.scene.add(sk.group);
      var lb = makeLabel('👷 Worker ' + (i + 1) + ' · digging', '#ffd86b', 0.32); lb.position.set(0, 2.35, 0); sk.group.add(lb);
      if (window.CaveExp && window.CaveExp.obstacles) window.CaveExp.obstacles.push({ x: sp.x, z: sp.z, r: 0.55 });
      G.caveWorkers.push({ g: sk.group, rig: sk.rig, ph: i * 1.3, t: 10 + i * 7 });
    }
    toast('👷 ' + n + ' of your workers ' + (n > 1 ? 'are' : 'is') + ' down here working the rock seam');
  }
  function tickCaveWorkers(dt, now) {
    if (!G.caveWorkers || !G.caveWorkers.length) return;
    var econ = lsGet('tmEconomy', null), mm = econ && econ.rewardMult > 0 ? Number(econ.rewardMult) : 1;
    G.caveWorkers.forEach(function (w, i) {
      var r = w.rig, u = ((now * 0.001 + w.ph) / 1.2) % 1, sw = u < 0.55 ? u / 0.55 : 1 - (u - 0.55) / 0.45;   // raise slowly, strike fast
      sw = sw * sw;
      if (r) {
        r.torso.rotation.x = 0.12 + (1 - sw) * 0.28; r.hips.position.y = (r.hipsY || 0.82) - (1 - sw) * 0.06;
        r.rArmUpper.rotation.x = -0.4 - sw * 1.9; r.rArmLower.rotation.x = -0.3 - sw * 0.5; r.rArmUpper.rotation.z = 0.12;
        r.lArmUpper.rotation.x = -0.35 - sw * 1.6; r.lArmLower.rotation.x = -0.45 - sw * 0.4; r.lArmUpper.rotation.z = -0.25;
        r.lLegUpper.rotation.x = -0.25; r.lLegLower.rotation.x = 0.35; r.rLegUpper.rotation.x = 0.2; r.rLegLower.rotation.x = 0.1;
        if (r.head) r.head.rotation.x = 0.2;
      }
      w.t -= dt;
      if (w.t <= 0) {
        w.t = 60;
        if (G.reserve <= 0) return;
        G.reserve = Math.max(0, G.reserve - 1);
        // weighted by rarity, like the camp's dig table (common rock is common)
        var tot = 0, pool = (G.isGem ? CRYSTAL_POOL : ROCK_POOL).filter(function (k) { return CATALOG[k]; });
        pool.forEach(function (k) { tot += (RARITY[k] || 10); });
        var roll = Math.random() * tot, id = pool[0];
        for (var pi = 0; pi < pool.length; pi++) { roll -= (RARITY[pool[pi]] || 10); if (roll <= 0) { id = pool[pi]; break; } }
        var m = CATALOG[id];
        if (!m || id === 'gravel') return;
        var v = Math.round(m.value * 1.25 * mm * 0.9 * 100) / 100;   // deeper seam bonus, market multiplier, 10% wage
        var uid = G.entry && G.entry.userId, key = uid ? 'tmCampPending_' + uid : null;
        if (key) { var pd = lsGet(key, {}) || {}; pd.pending = Math.round(((Number(pd.pending) || 0) + v) * 100) / 100; pd.at = Date.now(); lsSet(key, pd); }
        toast('👷 Worker ' + (i + 1) + ' found ' + m.emoji + ' ' + m.name + ' — ⚡' + v.toFixed(2) + ' added to your camp earnings');
        refreshHUD();
      }
    });
  }

  function restoreLooseOre() {
    var list = (G.saved && G.saved.caveLoose && G.saved.caveLoose[G.isGem ? 'gem' : 'rock']) || [];
    list.forEach(function (e) { var m = CATALOG[e[3]]; if (!m) return; spawnNugget(e[0], e[1], e[2], m, true); var n = G.nuggets[G.nuggets.length - 1]; n.loose = true; });
  }

  function buildWallSections() {
    var THREE = G.THREE, scene = G.scene, K = window.TM3D, AM = aditMats();
    var savedWalls = savedWallArr();
    var rockMat = AM.rock, plankMat = AM.plank, nailMat = AM.nail, hitMat = AM.hit;
    WALL_ANGLES.forEach(function (angle, idx) {
      var fr = entranceFrame(angle), savedH = (savedWalls[idx] != null) ? savedWalls[idx] : WALL_HEALTH, isDepleted = savedH <= 0;
      var ad = buildAdit(angle, idx), g = ad.g;
      /* Boards nailed across the frame — one pried off per hit */
      var boards = new THREE.Group(); boards.position.z = 1.62; g.add(boards);
      for (var b = 0; b < WALL_HEALTH; b++) {
        var pl = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.3, 0.06), plankMat); pl.position.set((Math.sin(idx + b * 2.3) * 0.08), 0.55 + b * 0.62, 0); pl.rotation.z = Math.sin(idx * 3 + b * 1.7) * 0.07; pl.castShadow = true;
        [-1.15, 1.15].forEach(function (nx) { var n = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.02), nailMat); n.position.set(nx, 0.05, 0.04); pl.add(n); var n2 = n.clone(); n2.position.y = -0.06; pl.add(n2); });
        pl.visible = b < savedH; boards.add(pl);
      }
      var hit = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.8, 0.5), hitMat); hit.position.set(0, 1.4, 1.65); g.add(hit);
      /* Leftover pried boards leaning by an open mouth */
      var leftovers = new THREE.Group(); g.add(leftovers); leftovers.visible = isDepleted;
      for (var lb2 = 0; lb2 < 2; lb2++) { var lp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 0.06), plankMat); lp.position.set(1.2 + lb2 * 0.15, 0.04 + lb2 * 0.065, 2.3 + lb2 * 0.25); lp.rotation.set(Math.PI / 2, 0, 0.35 + lb2 * 0.3); leftovers.add(lp); }

      var glowLight = { intensity: 0 };   // phones: no extra light at each boarded tunnel
      if (!window.__caveMobile) { glowLight = new THREE.PointLight(G.isGem ? 0xcc77ff : 0xffb060, isDepleted ? 0 : 0.35, 7);
        var gp = new THREE.Vector3(0, 2.3, 2.6); g.localToWorld(gp); glowLight.position.copy(gp); scene.add(glowLight); }

      var isTouch = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || ('ontouchstart' in window);
      var lblSprite = makeLabel(isTouch ? '🪵 BOARDED TUNNEL — tap to pry' : '🪵 BOARDED TUNNEL — pry planks [E]', '#ffd86b', 0.5);
      var lpos = new THREE.Vector3(0, 4.3, 2.8); g.localToWorld(lpos); lblSprite.position.copy(lpos);
      if (!isDepleted) scene.add(lblSprite);
      var bp = new THREE.Vector3(0, 1.4, 1.62); g.localToWorld(bp);

      var ws = { mesh: hit, group: g, boards: boards, leftovers: leftovers, glowLight: glowLight, label: lblSprite,
                 pos: { x: bp.x, y: bp.y, z: bp.z }, angle: angle, frame: fr, health: savedH, maxHealth: WALL_HEALTH, depleted: isDepleted, savedIdx: idx };
      G.wallSections.push(ws);
      if (isDepleted) revealTunnelOpening(fr.dir.x * fr.rVoid, 1.4, fr.dir.z * fr.rVoid, angle, idx, false);
    });
    if (window.CaveExp) window.CaveExp.maxRadiusAt = maxRadiusAt;
  }

  /* Pry one plank off the nearest boarded entrance */
  function chipWall() {
    var ws = G.nearWall;
    if (!ws || ws.depleted) { toast('Move closer to a boarded-up tunnel to pry the planks off'); return; }
    if (G.stamina < DIG_COST_STAMINA) { toast('💪 Too tired — rest at the Ore Buyer to recover'); return; }
    G.stamina = Math.max(0, G.stamina - DIG_COST_STAMINA);
    ws.health = Math.max(0, ws.health - 1);
    var pl = ws.boards.children[ws.health];
    if (pl && pl.visible) {                  // the plank swings loose and drops
      var t0 = performance.now(), sx = pl.position.x, sy = pl.position.y, dirS = ws.health % 2 ? 1 : -1;
      (function fall() { var k = Math.min(1, (performance.now() - t0) / 650); pl.position.set(sx + dirS * k * 0.9, sy - (sy - 0.1) * k * k, 0.2 + k * 0.9); pl.rotation.z = dirS * k * 1.3; pl.rotation.x = k * 0.5;
        if (k < 1) requestAnimationFrame(fall); else pl.visible = false; })();
    }
    G.wood = (G.wood || 0) + (Math.random() < 0.5 ? 1 : 0);   // salvaged timber
    refreshHUD();

    if (ws.health <= 0) {
      G.scene.remove(ws.label); ws.glowLight.intensity = 0; ws.depleted = true; ws.leftovers.visible = true;
      toast('🪵 The last board comes away — the old tunnel is open!');
      revealTunnelOpening(ws.frame.dir.x * ws.frame.rVoid, 1.4, ws.frame.dir.z * ws.frame.rVoid, ws.angle, ws.savedIdx, true);
    } else {
      toast('🪵 Pried a plank loose (' + ws.health + ' left)');
      ws.glowLight.intensity = 0.35 + (1 - ws.health / ws.maxHealth) * 0.8;
    }
    saveWallState(); autoSave();
  }

  /* Save wall health array to localStorage */
  function saveWallState() {
    if (!G.saveKey) return;
    var saved = lsGet(G.saveKey, {});
    saved[wallKey()] = G.wallSections.map(function (ws) { return ws.health; });
    lsSet(G.saveKey, saved);
  }

  /* Open the tunnel: dark passage visual + fresh ore veins inside */
  function revealTunnelOpening(wx, wy, wz, angle, idx, withToast) {
    // The broken wall becomes a timbered tunnel mouth; walking into it enters the branching tunnel system (cave-tunnels.js)
    if (window.CaveTunnels) window.CaveTunnels.openEntrance(idx, wx, wy, wz, angle, withToast);
  }

  function buildHUD() {
    var hud = document.createElement('div');
    hud.id = 'cme-hud';
    hud.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:999;font-family:system-ui,sans-serif;';
    hud.innerHTML =
      /* Top bar */
      '<div id="cme-top" style="position:absolute;top:10px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
        '<div style="background:rgba(0,0,0,.78);border:1px solid rgba(255,200,80,.4);border-radius:10px;padding:6px 14px;color:#ffd86b;font-weight:800;font-size:13px;">' +
          '<span id="cme-mine-label">' + (G.isGem ? '💎 Crystal Cavern' : '⛰️ Rock Mine') + '</span>' +
        '</div>' +
        '<div style="display:flex;gap:8px;">' +
          '<div title="Your Energy balance (same as your profile and the map)" style="background:rgba(0,0,0,.78);border:1px solid rgba(100,220,160,.3);border-radius:10px;padding:6px 14px;color:#9effc2;font-weight:800;font-size:13px;">⚡<span id="cme-energy">0</span></div>' +
          '<div title="Your gold balance" style="background:rgba(0,0,0,.78);border:1px solid rgba(255,200,80,.3);border-radius:10px;padding:6px 14px;color:#ffd86b;font-weight:800;font-size:13px;">💰<span id="cme-gold">0</span></div>' +
          '<div id="cme-bag-chip" title="Open your backpack" style="pointer-events:auto;cursor:pointer;background:rgba(0,0,0,.78);border:1px solid rgba(255,200,80,.5);border-radius:10px;padding:6px 14px;color:#ffd86b;font-weight:800;font-size:13px;">🎒<span id="cme-inv">0/' + MAX_INVENTORY + '</span></div>' +
          '<div style="background:rgba(0,0,0,.78);border:1px solid rgba(255,200,80,.3);border-radius:10px;padding:6px 14px;color:#e8c65a;font-weight:800;font-size:13px;">💪<span id="cme-stam">100</span></div>' +
          '<div style="background:rgba(0,0,0,.78);border:1px solid rgba(200,150,90,.3);border-radius:10px;padding:6px 14px;color:#d9a86a;font-weight:800;font-size:13px;">🪵<span id="cme-wood">0</span> 🏮<span id="cme-lanterns">0</span></div>' +
        '</div>' +
        '<div id="cme-corner" style="pointer-events:auto;display:flex;gap:6px;align-items:center;">' +
          '<button id="cme-bug-btn" title="Report a bug (get rewarded if we fix it)" aria-label="Report a bug" onclick="window.TMBugs&&window.TMBugs.open()" style="width:36px;height:36px;border-radius:50%;background:rgba(0,0,0,.78);border:1px solid rgba(255,200,80,.4);font-size:16px;cursor:pointer;padding:0;line-height:1;">🐞</button>' +
          '<button id="cme-exit-btn" style="background:rgba(160,40,55,.9);color:#fff;border:0;border-radius:10px;padding:8px 18px;font-weight:800;font-size:14px;cursor:pointer;">✕ Exit</button>' +
        '</div>' +
      '</div>' +
      /* Toast */
      '<div id="cme-toast" style="position:absolute;top:60px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.75);color:#ffd86b;padding:7px 16px;border-radius:18px;font-size:13px;pointer-events:none;opacity:0;transition:opacity .3s;text-align:center;max-width:80%;"></div>' +
      /* Bottom action bar */
      '<div style="position:absolute;bottom:20px;left:50%;transform:translateX(-50%);display:flex;gap:12px;pointer-events:auto;">' +
        '<button id="cme-dig-btn" style="display:none;width:80px;height:80px;border-radius:50%;background:radial-gradient(circle at 40% 33%,#e6bd52,#8a5a00);color:#2a1200;border:3px solid #ffd86b;font-size:28px;cursor:pointer;pointer-events:auto;">⛏️</button>' +
        '<button id="cme-lantern-btn" title="Hang a lantern" style="width:64px;height:64px;border-radius:50%;background:radial-gradient(circle at 40% 33%,#ffcf7a,#7a4a10);color:#2a1200;border:3px solid #ffd86b;font-size:24px;cursor:pointer;pointer-events:auto;">🏮</button>' +
        '<button id="cme-sell-btn" style="display:none;width:80px;height:80px;border-radius:50%;background:radial-gradient(circle at 40% 33%,#4adc8a,#1a6030);color:#001a0a;border:3px solid #5cff9a;font-size:28px;cursor:pointer;pointer-events:auto;">💰</button>' +
      '</div>' +
      /* Sell panel */
      '<div id="cme-panel" style="display:none;position:absolute;left:0;right:0;bottom:0;max-height:65%;overflow:auto;background:linear-gradient(180deg,#12110e,#0a0906);border-top:2px solid #c8a84b;border-radius:16px 16px 0 0;padding:14px 16px 24px;color:#eee;box-shadow:0 -8px 30px rgba(0,0,0,.6);pointer-events:auto;">' +
        '<div style="display:flex;align-items:center;margin-bottom:10px;"><b id="cme-panel-title" style="font-size:16px;color:#ffd86b;flex:1;">💰 Ore Buyer</b><button id="cme-panel-close" style="background:#333;color:#fff;border:0;border-radius:16px;padding:5px 12px;cursor:pointer;">Close</button></div>' +
        '<div id="cme-panel-body"></div>' +
      '</div>';
    document.body.appendChild(hud);

    G.hud = {
      energy:   document.getElementById('cme-energy'),
      inv:      document.getElementById('cme-inv'),
      stam:     document.getElementById('cme-stam'),
      toast:    document.getElementById('cme-toast'),
      digBtn:   document.getElementById('cme-dig-btn'),
      sellBtn:  document.getElementById('cme-sell-btn'),
      panel:    document.getElementById('cme-panel'),
      panelTitle: document.getElementById('cme-panel-title'),
      panelBody:  document.getElementById('cme-panel-body')
    };
    refreshHUD();
    syncFromServer(); setInterval(syncFromServer, 60000);
    setInterval(refreshHUD, 2000);   // worker hauls and camp settlements change the pending tab

    document.getElementById('cme-exit-btn').addEventListener('click', exitOrRescue);
    // the ✕ button turns into a paid rescue lift while you're inside a tunnel
    setInterval(function () {
      var b = document.getElementById('cme-exit-btn'), CT = window.CaveTunnels; if (!b) return;
      var inT = CT && CT.inTunnel && CT.inTunnel(), d = inT && CT.currentDepth ? CT.currentDepth() : 0;
      var txt = inT ? '🚑 Rescue ⚡' + Math.min(RESCUE_MAX_TM, RESCUE_BASE_TM + RESCUE_PER_SECTION_TM * d) : '✕ Exit';
      if (b.textContent !== txt) { b.textContent = txt; b.title = inT ? 'Emergency rescue lift straight to camp (paid in Energy). Walking out through the cavern is free.' : 'Back to camp'; }
    }, 800);
    document.getElementById('cme-dig-btn').addEventListener('click',  doDig);
    document.getElementById('cme-sell-btn').addEventListener('click', openSellPanel);
    document.getElementById('cme-bag-chip').addEventListener('click', function () { openBag(!!G.nearMerchant); });
    document.getElementById('cme-lantern-btn').addEventListener('click', function () { if (window.CaveTunnels) window.CaveTunnels.placeLantern(); });
    document.getElementById('cme-panel-close').addEventListener('click', closeSellPanel);

    /* Keyboard shortcut: E=dig, F=sell */
    window.addEventListener('keydown', function (e) {
      if (/INPUT|SELECT|TEXTAREA/.test((document.activeElement||{}).tagName||'')) return;
      if (e.key === 'e' || e.key === 'E') doDig();
      if (e.key === 'f' || e.key === 'F') openSellPanel();
      if ((e.key === 'l' || e.key === 'L') && window.CaveTunnels) window.CaveTunnels.placeLantern();
    });
  }

  /* ── Real balances, kept in step with the camp, the profile and the 2D map ──
     Energy shown here = your server balance + whatever the camp still has to settle (tmCampPending_<uid>).
     • Ore sold here is paid by the server straight away (mine-settle); its reply carries the new balance.
     • Energy spent here (rest, lanterns, rescue lift) goes on the camp's pending tab with a label, and the
       camp settles it with the server (/camp/settle) exactly like spending in the camp itself.
     • Nothing is credited locally, so leaving the cave never adds anything twice. */
  function _pendKey() { var uid = G.entry && G.entry.userId; return uid && uid !== 'guest' ? 'tmCampPending_' + uid : null; }
  function campPending() { var k = _pendKey(); if (!k) return 0; var pd = lsGet(k, null); return pd ? Number(pd.pending) || 0 : 0; }
  function tmNow() { return Math.max(0, (Number(G.serverTm) || 0) + campPending()); }
  function spendTm(amount, label) {
    amount = Math.round((Number(amount) || 0) * 100) / 100; if (!(amount > 0)) return true;
    if (tmNow() < amount) { toast('Need ⚡' + amount + ' Energy — you have ⚡' + Math.floor(tmNow()) + '. Sell some ore first.'); return false; }
    var k = _pendKey();
    if (k) { var pd = lsGet(k, {}) || {}; pd.pending = Math.round(((Number(pd.pending) || 0) - amount) * 100) / 100; pd.bk = pd.bk || {}; pd.bk[label] = Math.round(((Number(pd.bk[label]) || 0) - amount) * 100) / 100; pd.at = Date.now(); lsSet(k, pd); }
    else G.serverTm = (Number(G.serverTm) || 0) - amount;   // guests: local only
    G.sessionSpent = (G.sessionSpent || 0) + amount; refreshHUD(); return true;
  }
  /* Pull the real balances from the server (on arrival and every minute) so the cave always shows
     what your profile and the 2D map show. */
  function syncFromServer() {
    var cfg = window.RUNTIME_CONFIG || {}, api = cfg.GAME_API || ((cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api');
    var en = G.entry || {}, sc = window.__cfgSupabase;
    if (!sc || !en.userId || en.userId === 'guest' || !api) return;
    sc.auth.getSession().then(function (r) {
      var tok = r && r.data && r.data.session && r.data.session.access_token; if (!tok) return null;
      return fetch(api + '/player/' + encodeURIComponent(en.userId), { headers: { apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + tok } }).then(function (res) { return res.ok ? res.json() : null; });
    }).then(function (j) {
      var pl = j && (j.player || j); if (!pl || pl.userId !== en.userId) return;
      if (isFinite(Number(pl.arayaEnergyBalance))) G.serverTm = Number(pl.arayaEnergyBalance);
      if (isFinite(Number(pl.gold))) G.gold = Number(pl.gold);
      refreshHUD();
    }).catch(function () {});
  }
  function refreshHUD() {
    if (G.hud.energy) G.hud.energy.textContent = tmNow() >= 1000 ? Math.floor(tmNow()).toLocaleString() : tmNow().toFixed(tmNow() < 10 ? 2 : 1);
    if (G.hud.energy && window.TMUsd) { var ue = document.getElementById('cme-usd'); if (!ue) { ue = document.createElement('span'); ue.id = 'cme-usd'; ue.title = 'Value when withdrawals open at a $100k market cap'; ue.style.cssText = 'color:#8fe3a3;font-size:.8em;margin-left:4px'; G.hud.energy.parentNode.appendChild(ue); } ue.textContent = '≈' + window.TMUsd.fmt(tmNow()); }
    var ge = document.getElementById('cme-gold'); if (ge) ge.textContent = Math.floor(Number(G.gold) || 0).toLocaleString();
    if (G.hud.inv)    G.hud.inv.textContent    = G.invCount + '/' + MAX_INVENTORY;
    if (G.hud.stam)   G.hud.stam.textContent   = Math.round(G.stamina);
    var we = document.getElementById('cme-wood'), le = document.getElementById('cme-lanterns');
    if (we) we.textContent = Math.floor(G.wood || 0);
    if (le) le.textContent = window.CaveTunnels ? window.CaveTunnels.lanternsLeft() : 0;
  }

  function toast(msg) {
    var t = G.hud.toast; if (!t) return;
    t.textContent = msg; t.style.opacity = '1';
    clearTimeout(t._t); t._t = setTimeout(function () { t.style.opacity = '0'; }, 3000);
  }

  /* ── Per-frame update (called from cave-experience.html loop) ── */
  function tick(dt, now, camPos) {
    if (!camPos) return;
    dt = dt || 0;
    var pos = { x: camPos.x, y: camPos.y, z: camPos.z };

    /* Pulse dig spot lights */
    for (var i = 0; i < G.digSpots.length; i++) {
      var sp = G.digSpots[i];
      if (sp.depleted || !sp.light) continue;
      var pulse = 0.5 + 0.5 * Math.sin(now * 0.002 + sp.phase);
      sp.light.intensity = 0.4 + 0.5 * pulse;
      sp.mesh.material.emissiveIntensity = 0.3 + 0.5 * pulse;
    }

    /* Rotate + gently bob nuggets so they read as pick-ups */
    for (var ni = 0; ni < G.nuggets.length; ni++) {
      var nug = G.nuggets[ni];
      if (nug.collected) continue;
      nug.mesh.rotation.y += dt * 1.2;
      nug.mesh.position.y = nug.baseY + Math.sin(now * 0.004 + ni) * 0.05;
    }
    if (window.CaveTunnels) window.CaveTunnels.tick(dt, now, camPos);
    tickCaveWorkers(dt, now);

    /* Auto-collect nearby nuggets */
    for (var nj = 0; nj < G.nuggets.length; nj++) {
      var nug2 = G.nuggets[nj];
      if (nug2.collected) continue;
      if (nug2.pickupAfter && now < nug2.pickupAfter) continue;
      if (nug2.hidden) continue;   // lying in the dark — hang a lantern to see it
      if (distSq(pos, nug2.mesh.position) < COLLECT_RANGE * COLLECT_RANGE) {
        collectNugget(nj);
      }
    }

    /* Find nearest active dig spot */
    var nearDig = null, nearDist = DIG_RANGE * DIG_RANGE;
    for (var si = 0; si < G.digSpots.length; si++) {
      var sp2 = G.digSpots[si];
      if (sp2.depleted || sp2.sealed) continue;   // sealed veins aren't revealed yet
      var d2 = distSq(pos, sp2.pos);
      if (d2 < nearDist) { nearDist = d2; nearDig = sp2; }
    }
    G.nearDig = nearDig;

    /* Find nearest intact wall section to chip */
    var nearWall = null, nearWallDist = WALL_CHIP_RANGE * WALL_CHIP_RANGE;
    for (var wi = 0; wi < G.wallSections.length; wi++) {
      var ws2 = G.wallSections[wi];
      if (ws2.depleted) continue;
      var wd2 = distSq(pos, ws2.pos);
      if (wd2 < nearWallDist) { nearWallDist = wd2; nearWall = ws2; }
    }
    G.nearWall = nearWall;

    if (G.hud.digBtn) G.hud.digBtn.style.display = (nearDig || nearWall) ? 'block' : 'none';

    /* Check merchant proximity */
    var nearMerchant = G.merchantPos && distSq(pos, G.merchantPos) < MERCHANT_RANGE * MERCHANT_RANGE;
    if (nearMerchant !== G.nearMerchant) {
      G.nearMerchant = nearMerchant;
      if (nearMerchant && !G.panelOpen) {
        toast('💰 Ore Buyer is here — press F or tap 💰 to sell your haul');
      }
    }
    if (G.hud.sellBtn) G.hud.sellBtn.style.display = nearMerchant ? 'block' : 'none';

    /* Stamina slowly recovers when you're not digging */
    var atFire = G.restFirePos && ((pos.x - G.restFirePos.x) * (pos.x - G.restFirePos.x) + (pos.z - G.restFirePos.z) * (pos.z - G.restFirePos.z)) < 2.8 * 2.8;
    var resting = atFire && G.stamina < STAMINA_MAX;
    if (resting && !G._restMsg) { G._restMsg = true; toast('🔥 Resting by the fire — energy flowing back in'); }
    if (!atFire) G._restMsg = false;
    if (G.restSparks) G.restSparks.update(dt, resting, pos, now);
    if (G.restFire && window.TM3D) window.TM3D.fireTick(G.restFire, now);
    if (G.restFireLight) G.restFireLight.intensity = 1.9 + Math.sin(now * 0.013) * 0.25 + Math.sin(now * 0.041) * 0.15;
    if (resting) G.stamina = Math.min(STAMINA_MAX, G.stamina + dt * 7);
    if (G.stamina < STAMINA_MAX) { G.stamina = Math.min(STAMINA_MAX, G.stamina + dt * 1.5); if (Math.floor(now / 500) !== G._stamTick) { G._stamTick = Math.floor(now / 500); refreshHUD(); } }
    /* Check exit marker proximity (tell the player once, not every frame) */
    var nearExit = G.exitMarkerPos && distSq(pos, G.exitMarkerPos) < 4.0 * 4.0;
    if (nearExit && !G._nearExit) toast('☀️ Walk into the timbered adit to climb back up to your camp');
    G._nearExit = nearExit;
    /* Walking into the exit adit returns to camp */
    var ef = G.exitAdit;
    if (ef && !G._exiting && !(window.CaveTunnels && window.CaveTunnels.inTunnel())) {
      var al = pos.x * ef.dir.x + pos.z * ef.dir.z, lat = Math.abs(pos.x * ef.dir.z - pos.z * ef.dir.x);
      if (al > ef.rVoid - 1.3 && lat < 1.1) {
        G._exiting = true;
        try { var hv = document.documentElement; hv.setAttribute('data-veil', '\u2600\uFE0F  Heading up to camp\u2026'); hv.classList.add('tm-boot-veil'); } catch (_) {}
        setTimeout(exitCave, 150);
      }
    }
  }

  /* ── Click / tap action: ore → pick up, vein → dig, cracked wall → chip ── */
  var _ray = null;
  function onAction(nx, ny) {
    var THREE = G.THREE; _ray = _ray || new THREE.Raycaster(); _ray.far = 7;
    _ray.setFromCamera({ x: nx || 0, y: ny || 0 }, G.camera);
    var live = G.nuggets.filter(function (n) { return !n.collected && !n.hidden; }).map(function (n) { return n.mesh; });
    var hit = live.length ? _ray.intersectObjects(live, false) : [];
    if (hit.length) { var idx = G.nuggets.findIndex(function (n) { return n.mesh === hit[0].object; }); if (idx >= 0) { collectNugget(idx); return; } }
    if (window.CaveTunnels && window.CaveTunnels.onAction(_ray)) return;
    var spots = G.digSpots.filter(function (sp) { return !sp.depleted && !sp.sealed; }).map(function (sp) { return sp.mesh; });
    var hs = spots.length ? _ray.intersectObjects(spots, false) : [];
    if (hs.length) { G.nearDig = G.digSpots.find(function (sp) { return sp.mesh === hs[0].object; }) || G.nearDig; doDig(); return; }
    var walls = G.wallSections.filter(function (w) { return !w.depleted; }).map(function (w) { return w.mesh; });
    var hw = walls.length ? _ray.intersectObjects(walls, false) : [];
    if (hw.length) { G.nearWall = G.wallSections.find(function (w) { return w.mesh === hw[0].object; }); chipWall(); return; }
    doDig();
  }

  /* ── Dig action — handles both ore veins and wall chipping ── */
  function doDig() {
    if (window.CaveTunnels && window.CaveTunnels.inTunnel()) { window.CaveTunnels.dig(); return; }
    /* Prioritise wall chipping when near a wall and no closer vein */
    if (G.nearWall && !G.nearDig) { chipWall(); return; }
    if (!G.nearDig) {
      if (G.nearWall) { chipWall(); return; }
      toast('Move closer to a glowing ore vein or cracked wall to dig');
      return;
    }
    if (G.reserve <= 0) {
      toast(G.isGem ? '💎 Crystal seam exhausted — all gems mined out' : '⛰️ Rock mine seam exhausted');
      return;
    }
    if (G.invCount >= MAX_INVENTORY) { toast('🎒 Backpack full — sell at the Ore Buyer first'); return; }
    if (G.stamina < DIG_COST_STAMINA) { toast('💪 Too tired — rest or move around to recover stamina'); return; }

    var sp = G.nearDig;
    var minId = sp.minId;
    var m = CATALOG[minId] || CATALOG.gravel;

    /* Reduce stamina + reserve */
    G.stamina = Math.max(0, G.stamina - DIG_COST_STAMINA);
    var nDrop = Math.max(1, Math.min(DIG_YIELD, G.reserve, MAX_INVENTORY - G.invCount));   // better shovel → more finds per dig (camp parity)
    G.reserve = Math.max(0, G.reserve - nDrop);

    /* The find drops at the dig spot — walk over it (or tap it) to pick it up into the backpack */
    refreshHUD();

    /* Finite vein: mining it out breaks through to the next section (the maze advances) */
    sp.yield = Math.max(0, (sp.yield == null ? SPOT_YIELD : sp.yield) - 1);
    var VSd = veinState(); if (sp.vi != null) { var rd = VSd.v[sp.vi] || (VSd.v[sp.vi] = {}); rd.y = sp.yield; if (sp.yield <= 0) rd.at = Date.now(); }
    if (sp.yield <= 0 && G.reserve > 0) {
      depleteDig(sp);
      unsealNextSpot();
    }

    /* Reserve exhausted → the mine is COMPLETE. Big celebration + progression prompt. */
    if (G.reserve <= 0) {
      G.digSpots.forEach(function (s) { depleteDig(s); });
      if (G.isGem) {
        celebrateMineComplete('PLOT FULLY DEVELOPED!', '💎 The Crystal Cavern is mined out — every mine on this plot is complete.', '🏆 Max plot value (×4). Hold for peak idle income, or cash in your investment.');
      } else {
        celebrateMineComplete('ROCK MINE COMPLETE!', '⛰️ The rock seam is exhausted — the maze is conquered.', '💎 The Crystal Cavern has unsealed for members — exit to the surface camp to enter.');
      }
    }

    /* Spawn a floating nugget 3D object near the dig spot */
    for (var nd = 0; nd < nDrop; nd++) {
      spawnNugget(sp.pos.x + (nd ? (nd % 2 ? 0.35 : -0.35) : 0), sp.pos.y + 0.4, sp.pos.z + (nd ? 0.25 : 0), m);
      G.nuggets[G.nuggets.length - 1].loose = true;
      G.nuggets[G.nuggets.length - 1].pickupAfter = performance.now() + 450;   // let it land before it can be grabbed
    }
    toast(m.emoji + ' ' + (nDrop > 1 ? nDrop + '× ' : '') + m.name + ' broke loose — walk over it to pick it up');
    autoSave();
  }

  /* ── Mine-complete celebration (same treatment as the surface camp) ── */
  function celebrateMineComplete(title, subtitle, nextHint) {
    try {
      var old = document.getElementById('cfg-mine-celebrate'); if (old) old.remove();
      var ov = document.createElement('div'); ov.id = 'cfg-mine-celebrate';
      ov.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(4,8,18,0.72);overflow:hidden;';
      if (!document.getElementById('cfg-celebrate-css')) {
        var st = document.createElement('style'); st.id = 'cfg-celebrate-css';
        st.textContent = '@keyframes cfgConfFall{0%{transform:translateY(-6vh) rotate(0deg)}100%{transform:translateY(108vh) rotate(720deg)}}'
          + '@keyframes cfgCardPop{0%{transform:scale(0.4);opacity:0}60%{transform:scale(1.06);opacity:1}100%{transform:scale(1)}}'
          + '@keyframes cfgFw{0%{transform:scale(0);opacity:1}70%{opacity:0.9}100%{transform:scale(1);opacity:0}}';
        document.head.appendChild(st);
      }
      var colors = ['#ffd700', '#39c0ff', '#ff5f6d', '#7cff6b', '#c79bff', '#ff9d3a', '#fff'];
      for (var i = 0; i < 90; i++) { var c = document.createElement('div');
        c.style.cssText = 'position:absolute;top:-6vh;left:' + (Math.random() * 100) + 'vw;width:' + (6 + Math.random() * 8) + 'px;height:' + (10 + Math.random() * 10) + 'px;'
          + 'background:' + colors[i % colors.length] + ';opacity:0.95;border-radius:2px;'
          + 'animation:cfgConfFall ' + (2.4 + Math.random() * 2.6) + 's linear ' + (Math.random() * 1.6) + 's infinite;';
        ov.appendChild(c); }
      for (var f = 0; f < 6; f++) { (function (fi) { setTimeout(function () {
        if (!document.body.contains(ov)) return;
        var fw = document.createElement('div'), fx = 10 + Math.random() * 80, fy = 12 + Math.random() * 50, fc = colors[fi % colors.length];
        fw.style.cssText = 'position:absolute;left:' + fx + 'vw;top:' + fy + 'vh;width:26vmin;height:26vmin;margin:-13vmin 0 0 -13vmin;border-radius:50%;pointer-events:none;'
          + 'background:radial-gradient(circle,' + fc + ' 0%,' + fc + '55 18%,transparent 62%);animation:cfgFw 1.15s ease-out forwards;';
        ov.appendChild(fw); setTimeout(function () { fw.remove(); }, 1300);
      }, 250 + fi * 450); })(f); }
      var card = document.createElement('div');
      card.style.cssText = 'position:relative;max-width:min(480px,88vw);text-align:center;padding:34px 30px;border-radius:18px;'
        + 'background:linear-gradient(160deg,#101a2e,#1a1230);border:1px solid rgba(255,215,0,0.55);box-shadow:0 0 60px rgba(255,215,0,0.25),0 20px 60px rgba(0,0,0,0.6);'
        + 'animation:cfgCardPop 0.55s cubic-bezier(.2,1.4,.4,1) both;color:#fff;';
      card.innerHTML = '<div style="font-size:52px;line-height:1;">🎆⛏️🎆</div>'
        + '<div style="font-size:26px;font-weight:900;margin:12px 0 6px;color:#ffd700;text-shadow:0 0 18px rgba(255,215,0,0.6);">' + title + '</div>'
        + '<div style="font-size:14px;color:#cdd6e4;margin-bottom:6px;">' + subtitle + '</div>'
        + (nextHint ? '<div style="font-size:13px;color:#7ce0ff;margin-bottom:16px;">' + nextHint + '</div>' : '')
        + '<button id="cfg-celebrate-ok" style="margin-top:8px;padding:12px 34px;border:0;border-radius:12px;font-weight:800;font-size:15px;cursor:pointer;'
        + 'background:linear-gradient(90deg,#ffd700,#ff9d3a);color:#1a1230;">Onward! ⛏️</button>';
      ov.appendChild(card);
      document.body.appendChild(ov);
      var btn = card.querySelector('#cfg-celebrate-ok');
      if (btn) btn.onclick = function () { ov.remove(); };
      setTimeout(function () { if (document.body.contains(ov)) ov.remove(); }, 12000);
    } catch (e) {}
  }

  function depleteDig(sp) {
    if (sp.depleted) return;
    sp.depleted = true;
    sp.mesh.material.emissive.setHex(0x111111);
    sp.mesh.material.emissiveIntensity = 0;
    sp.mesh.material.color.setHex(0x333333);
    sp.mesh.material.opacity = 0.3;
    if (sp.light) { sp.light.intensity = 0; }
  }

  function spawnNugget(x, y, z, m, exact) {
    var THREE = G.THREE;
    var geo = new THREE.DodecahedronGeometry(0.14 + Math.random() * 0.08, 0);
    var mat = new THREE.MeshStandardMaterial({
      color: m.color, emissive: m.color, emissiveIntensity: 0.4,
      metalness: 0.8, roughness: 0.3
    });
    var mesh = new THREE.Mesh(geo, mat);
    if (exact) mesh.position.set(x, y, z); else mesh.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
    mesh.userData.nuggetIdx = G.nuggets.length;
    G.scene.add(mesh);
    G.nuggets.push({ mesh: mesh, light: null, minId: m.id, value: m.value, collected: false, born: performance.now(), baseY: mesh.position.y });
  }

  function collectNugget(idx) {
    var nug = G.nuggets[idx];
    if (!nug || nug.collected) return;
    if (nug.loose) {   // tunnel/wall finds go into the backpack when picked up
      if (G.invCount >= MAX_INVENTORY) { if (performance.now() - (G._fullToast || 0) > 4000) { G._fullToast = performance.now(); toast('🎒 Backpack full — sell at the Ore Buyer, the ore will stay here'); } return; }
      G.inventory[nug.minId] = (G.inventory[nug.minId] || 0) + 1; G.invCount++; G._bagTouched = true; refreshHUD();
      var mm = CATALOG[nug.minId]; if (mm) toast(mm.emoji + ' +1 ' + mm.name);
    }
    nug.collected = true;
    G.scene.remove(nug.mesh);
    if (nug.loose) autoSave();
    if (nug.light) nug.light.intensity = 0;
  }

  /* ── Sell panel ── */
  /* (Ryan 2026-10-15) The backpack, like the camp merchant: every item you carry — including ore you took out of the
     camp bank — with its value. At the Ore Buyer you pick what to sell (one, all of a kind, or a ticked selection);
     everything else stays in the backpack. */
  function openSellPanel() {
    if (!G.nearMerchant) { toast('Move to the 💰 Ore Buyer campfire to sell'); openBag(false); return; }
    openBag(true);
  }
  function _reloadBag() {   // the camp may have changed the backpack (bank → backpack) since this page loaded
    try { var sv = lsGet(G.saveKey, null); if (sv && sv.inventory && !G._bagTouched) { G.inventory = sv.inventory; G.invCount = countMap(G.inventory); } } catch (_) {}
  }
  function openBag(atBuyer) {
    _reloadBag();
    G.panelOpen = true;
    var body = G.hud.panelBody; body.innerHTML = '';
    if (G.hud.panelTitle) G.hud.panelTitle.textContent = atBuyer ? '💰 Ore Buyer — your backpack' : '🎒 Your backpack';
    var ids = Object.keys(G.inventory).filter(function (k) { return G.inventory[k] > 0; });
    var sellable = ids.filter(function (k) { return !!CATALOG[k]; }), other = ids.filter(function (k) { return !CATALOG[k]; });
    var pick = {};
    var head = document.createElement('div'); head.style.cssText = 'font-size:12px;color:#bba;margin-bottom:8px;';
    head.innerHTML = '🎒 <b>' + G.invCount + '</b> of ' + MAX_INVENTORY + ' slots used' + (G.invCount > MAX_INVENTORY ? ' <span style="color:#ff9a7a">(over the limit — sell or drop some to keep digging)</span>' : '')
      + (atBuyer ? '<br>Pick what you want to sell, or use <b>Sell 1</b> / <b>Sell all</b> on a row. Anything you don\'t sell stays in your backpack.' : '<br>Walk to the 💰 Ore Buyer campfire to sell. Items you took out of the camp bank are here too.');
    body.appendChild(head);
    if (!ids.length) { var e = document.createElement('div'); e.style.cssText = 'color:#998;padding:10px 0;'; e.textContent = 'Your backpack is empty. Dig the glowing veins to find ore, or take ore out of the camp bank before you come down.'; body.appendChild(e); }
    var totalEl = document.createElement('div');
    function recalc() {
      var n = 0, v = 0; Object.keys(pick).forEach(function (k) { if (pick[k] > 0) { n += pick[k]; v += CATALOG[k].value * pick[k]; } });
      totalEl.innerHTML = n ? 'Selected: <b>' + n + '</b> item' + (n === 1 ? '' : 's') + ' worth ⚡' + v.toLocaleString() + ' <span style="color:#998">(you receive ≈ ⚡' + Math.round(v * 0.92).toLocaleString() + ' after the 8% assay fee)</span>' : 'Nothing selected yet.';
      if (sellSel) { sellSel.disabled = !n; sellSel.style.opacity = n ? '1' : '.45'; }
    }
    var btnCss = 'border:0;border-radius:8px;padding:6px 9px;font-weight:800;font-size:12px;cursor:pointer;';
    sellable.forEach(function (id) {
      var cnt = G.inventory[id], m = CATALOG[id];
      var row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid #222;';
      row.innerHTML = (atBuyer ? '<input type="checkbox" style="width:18px;height:18px;flex:0 0 auto">' : '') + '<span style="font-size:20px">' + m.emoji + '</span>'
        + '<span style="flex:1;min-width:0;color:#eee">' + m.name + ' <b>×' + cnt + '</b><br><span style="font-size:11px;color:#998">⚡' + m.value + ' each · ⚡' + (m.value * cnt).toLocaleString() + ' for all</span></span>';
      if (atBuyer) {
        var cb = row.querySelector('input'); cb.onchange = function () { pick[id] = cb.checked ? cnt : 0; recalc(); };
        var b1 = document.createElement('button'); b1.style.cssText = btnCss + 'background:#2b3350;color:#fff;'; b1.textContent = 'Sell 1'; b1.onclick = function () { var o = {}; o[id] = 1; doSell(o); };
        var ba = document.createElement('button'); ba.style.cssText = btnCss + 'background:#2a8a4a;color:#fff;'; ba.textContent = 'Sell all'; ba.onclick = function () { var o = {}; o[id] = cnt; doSell(o); };
        row.appendChild(b1); row.appendChild(ba);
      }
      body.appendChild(row);
    });
    other.forEach(function (id) {
      var row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid #222;color:#bbb;font-size:13px;';
      row.innerHTML = '<span style="font-size:18px">📦</span><span style="flex:1">' + String(id).replace(/^(bar_|cut_|jewel_)/, function (p) { return { bar_: '🧱 bar: ', cut_: '💠 cut ', jewel_: '💍 ' }[p]; }).replace(/_/g, ' ') + ' ×' + G.inventory[id] + '<br><span style="font-size:11px;color:#887">Sell this at the 💰 Merchant or 🏦 Bank in camp</span></span>';
      body.appendChild(row);
    });
    var sellSel = null;
    if (atBuyer && sellable.length) {
      totalEl.style.cssText = 'margin-top:10px;font-size:13px;color:#9effc2;';
      body.appendChild(totalEl);
      sellSel = document.createElement('button');
      sellSel.style.cssText = 'margin-top:10px;width:100%;background:#2a8a4a;color:#fff;border:0;border-radius:12px;padding:12px;font-weight:800;font-size:15px;cursor:pointer;';
      sellSel.textContent = '💰 Sell selected';
      sellSel.onclick = function () { var o = {}; Object.keys(pick).forEach(function (k) { if (pick[k] > 0) o[k] = pick[k]; }); if (Object.keys(o).length) doSell(o); };
      body.appendChild(sellSel);
      var all = document.createElement('button');
      all.style.cssText = 'margin-top:8px;width:100%;background:#1f5a34;color:#cfe;border:1px solid #2a8a4a;border-radius:12px;padding:10px;font-weight:800;font-size:14px;cursor:pointer;';
      var tv = sellable.reduce(function (t, k) { return t + CATALOG[k].value * G.inventory[k]; }, 0);
      all.textContent = '💰 Sell everything (⚡' + tv.toLocaleString() + ', ≈ ⚡' + Math.round(tv * 0.92).toLocaleString() + ' after fee)';
      all.onclick = doSellAll;
      body.appendChild(all);
      recalc();
    }
    if (atBuyer) {
      var shipBtn = document.createElement('button');
      shipBtn.style.cssText = 'margin-top:8px;width:100%;background:#1d3b64;color:#9cc8ff;border:1px solid #3a78c8;border-radius:12px;padding:11px;font-weight:800;font-size:14px;cursor:pointer;';
      shipBtn.textContent = '📦 Ship to Market Vault (trade with players)';
      shipBtn.onclick = shipToMarket;
      body.appendChild(shipBtn);
      _appendMerchantExtras(body);
    }
    G.hud.panel.style.display = 'block';
  }

  /* Rest + buy-energy at the skeletal Ore Buyer — parity with the surface camp */
  function _appendMerchantExtras(body) {
    var lanBtn = document.createElement('button');
    lanBtn.style.cssText = 'margin-top:8px;width:100%;background:#4a3212;color:#ffd88a;border:1px solid #a8742a;border-radius:12px;padding:11px;font-weight:800;font-size:14px;cursor:pointer;';
    lanBtn.textContent = '🏮 Buy a lantern → ⚡8  (you have ' + (window.CaveTunnels ? window.CaveTunnels.lanternsLeft() : 0) + ')';
    lanBtn.onclick = function () { if (window.CaveTunnels && window.CaveTunnels.buyLantern()) lanBtn.textContent = '🏮 Buy a lantern → ⚡8  (you have ' + window.CaveTunnels.lanternsLeft() + ')'; };
    body.appendChild(lanBtn);
    var restBtn = document.createElement('button');
    restBtn.style.cssText = 'margin-top:8px;width:100%;background:#2b3350;color:#fff;border:0;border-radius:12px;padding:11px;font-weight:800;font-size:14px;cursor:pointer;';
    restBtn.textContent = '💪 Full rest → ⚡10';
    restBtn.onclick = function () {
      if (!spendTm(10, 'Rest (cave)')) return;
      G.stamina = STAMINA_MAX; refreshHUD(); autoSave();
      toast('💪 Fully rested — back to the veins!');
    };
    body.appendChild(restBtn);
    var buyBtn = document.createElement('button');
    buyBtn.style.cssText = 'margin-top:8px;width:100%;background:#173a5c;color:#7ce0ff;border:1px solid #2a6cf0;border-radius:12px;padding:11px;font-weight:800;font-size:14px;cursor:pointer;';
    buyBtn.textContent = '⚡ Buy ARAYA Energy (⚡) (Goldback Vault)';
    buyBtn.onclick = function () {
      autoSave();
      var ret = (G.entry && G.entry.returnUrl) || 'index.html';
      toast('⚡ Heading to the Goldback Vault…');
      setTimeout(function () { window.location.href = ret + (ret.indexOf('#') < 0 ? '#vault' : ''); }, 600);
    };
    body.appendChild(buyBtn);
  }

  /* Move the backpack into the player's Market Vault (game-api /vault/deposit) */
  function shipToMarket() {
    var items = Object.keys(G.inventory).filter(function (k) { return G.inventory[k] > 0; });
    if (!items.length) { toast('Nothing to ship'); return; }
    var cfg = window.RUNTIME_CONFIG || {}, api = cfg.GAME_API || ((cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api');
    var entry = G.entry || {}, sc = window.__cfgSupabase;
    if (!sc || !entry.userId || entry.userId === 'guest') { toast('Sign in to use the market'); return; }
    sc.auth.getSession().then(function (r) {
      var tok = r && r.data && r.data.session && r.data.session.access_token;
      if (!tok) throw new Error('Session expired — sign in again');
      return fetch(api + '/vault/deposit', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + tok },
        body: JSON.stringify({ userId: entry.userId, plotId: entry.plotId, region: entry.region, mineralScore: entry.mineralScore, items: items.map(function (id) { return { mineralId: id, count: G.inventory[id] }; }) }) });
    }).then(function (res) { return res.json().then(function (j) { if (!res.ok) throw new Error(j.error || 'Shipping failed'); return j; }); })
      .then(function (j) {
        var total = 0; Object.keys(j.shipped || {}).forEach(function (id) { var q = j.shipped[id]; total += q; G.inventory[id] = Math.max(0, (G.inventory[id] || 0) - q); if (!G.inventory[id]) delete G.inventory[id]; });
        G.invCount = Object.keys(G.inventory).reduce(function (t, k) { return t + G.inventory[k]; }, 0);
        if (j.reserveLeft != null) G.reserve = Math.min(G.reserve, j.reserveLeft);
        refreshHUD(); autoSave(); closeSellPanel();
        toast('📦 Shipped ' + total + ' items to your Market Vault — list them in Market → Sell');
      }).catch(function (e) { toast('❌ ' + (e.message || e)); });
  }

  function closeSellPanel() {
    G.panelOpen = false;
    G.hud.panel.style.display = 'none';
  }

  function doSellAll() {
    var o = {}; Object.keys(G.inventory).forEach(function (k) { if (G.inventory[k] > 0 && CATALOG[k]) o[k] = G.inventory[k]; });
    doSell(o);
  }
  /** Sell just these items { mineralId: count }; the rest of the backpack is untouched. */
  function doSell(sel) {
    var items = Object.keys(sel || {}).filter(function (k) { return sel[k] > 0 && (G.inventory[k] || 0) > 0; });
    if (!items.length) { toast('Nothing to sell'); return; }
    if (G._selling) { toast('⏳ Sale in progress…'); return; } G._selling = true; setTimeout(function () { G._selling = false; }, 15000);
    var payload = items.map(function (id) { return { mineralId: id, count: Math.min(sel[id], G.inventory[id]) }; });
    var cfg = window.RUNTIME_CONFIG || {};
    var supaUrl  = (cfg.SUPABASE_URL || '').replace(/\/$/, '');
    var supaKey  = cfg.SUPABASE_ANON_KEY || '';
    var entry    = G.entry || {};
    var plotId   = entry.plotId || window.CaveExp.PLOT_ID || 'demo';
    var mineType = G.isGem ? 'gem' : 'ore';

    /* Sales are settled by the server only (mine-settle), which pays your real Energy balance. If it can't be
       reached, the ore stays in your backpack — nothing is credited locally that the server doesn't know about. */
    function localSettle(msg) { toast('⚠️ ' + (msg || 'Could not reach the ore buyer\'s bank') + ' — your ore is safe in the backpack. Try again in a moment.'); }
    if (!supaUrl || !supaKey) { localSettle(); return; }

    var token = null;
    try {
      var sc = window.__cfgSupabase;
      if (sc && sc.auth && sc.auth.getSession) {
        sc.auth.getSession().then(function (r) {
          token = r && r.data && r.data.session ? r.data.session.access_token : null;
          settle(token);
        }).catch(settle);
        return;
      }
    } catch (e) {}
    settle(null);

    function settle(tok) {
      var headers = { 'Content-Type': 'application/json', 'apikey': supaKey, 'Authorization': 'Bearer ' + (tok || supaKey) };
      fetch(supaUrl + '/functions/v1/mine-settle', {
        method: 'POST', headers: headers,
        body: JSON.stringify({ plotId: plotId, region: entry.region || '', mineralScore: entry.mineralScore || 50, items: payload, mode: mineType })
      })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (r && r.ok) {
          var cr = Number(r.credited) || 0;
          if (r.energy != null && isFinite(Number(r.energy))) G.serverTm = Number(r.energy); else G.serverTm = (Number(G.serverTm) || 0) + cr;
          G.sessionSold = Math.round(((G.sessionSold || 0) + cr) * 100) / 100; G.localEnergy = G.sessionSold;
          G._selling = false; G._bagTouched = true;
          // only what the buyer actually took leaves the backpack (newer servers list it; older ones took everything sent)
          var acc = r.accepted || null, kept = [];
          payload.forEach(function (it) { var n = acc ? Math.min(it.count, Number(acc[it.mineralId]) || 0) : it.count; if (acc && n < it.count) kept.push((CATALOG[it.mineralId] || {}).name || it.mineralId);
            G.inventory[it.mineralId] = Math.max(0, (G.inventory[it.mineralId] || 0) - n); if (!G.inventory[it.mineralId]) delete G.inventory[it.mineralId]; });
          if (kept.length) setTimeout(function () { toast('ℹ️ The buyer here doesn\'t take ' + kept.join(', ') + ' from this claim — kept in your backpack. Sell it at the camp Merchant or ship it to the Market.'); }, 3200);
          G.invCount = countMap(G.inventory);
          refreshHUD(); if (countMap(G.inventory) > 0 && G.nearMerchant) openBag(true); else closeSellPanel();
          // (Ryan 2026-10-15) say plainly where the money went — never "+0 Energy" when it was banked
          var bk = Math.round(Number(r.banked) || 0);
          if (bk > 0 && cr <= 0) toast('💰 Sold for ⚡' + bk.toLocaleString() + ' — today\'s payout allowance is used up, so it was all added to your 🏦 banked Energy. Banked Energy pays into your balance first when the allowance resets (00:00 UTC).');
          else if (bk > 0) toast('💰 Sold for ⚡' + Math.round(cr + bk).toLocaleString() + ': ⚡' + cr + ' to your balance now + ⚡' + bk.toLocaleString() + ' added to your 🏦 banked Energy (daily allowance reached) — balance ⚡' + tmNow().toFixed(2));
          else toast('⚡ +' + cr + ' Energy — now ⚡' + tmNow().toFixed(2));
          autoSave();
        } else {
          G._selling = false; localSettle(r && r.error ? r.error : null);
        }
      })
      .catch(function () { G._selling = false; localSettle(); });
    }
  }

  /* ── Save state ── */
  function autoSave() {
    if (!G.saveKey) return;
    var saved = lsGet(G.saveKey, {});
    saved.inventory = G.inventory;
    saved.stamina   = G.stamina;
    if (G.saved && G.saved.caveVeins) saved.caveVeins = G.saved.caveVeins;   // cavern veins stay mined out between visits
    saved.idleAt    = Date.now();
    if (G.wood != null) saved.wood = G.wood;
    if (window.CaveTunnels) window.CaveTunnels.save(saved);
    /* Ore left lying on the ground stays there until it is picked up (across sessions and devices) */
    saved.caveLoose = saved.caveLoose || {};
    saved.caveLoose[G.isGem ? 'gem' : 'rock'] = G.nuggets.filter(function (n) { return n.loose && !n.collected; }).slice(-120)
      .map(function (n) { return [+n.mesh.position.x.toFixed(2), +n.baseY.toFixed(2), +n.mesh.position.z.toFixed(2), n.minId]; });
    if (G.isGem) saved.gemReserve  = G.reserve;
    else         saved.rockReserve = G.reserve;
    if (G.wallSections.length) saved[wallKey()] = G.wallSections.map(function (ws) { return ws.health; });
    lsSet(G.saveKey, saved);
  }

  /* ── Exit cave — save everything and navigate back ── */
  /* ── ✕ Exit: free from the cavern; deep in a tunnel it's an emergency rescue lift, paid in Energy ──
     The walk back out is always free. Calling the lift from inside a tunnel costs a base fee plus a
     little per section of depth (it's a life-saver, not a shortcut). */
  var RESCUE_BASE_TM = 5, RESCUE_PER_SECTION_TM = 2, RESCUE_MAX_TM = 80;
  function exitOrRescue() {
    var CT = window.CaveTunnels;
    if (!CT || !CT.inTunnel || !CT.inTunnel()) { exitCave(); return; }
    var depth = CT.currentDepth ? CT.currentDepth() : 1;
    var fee = Math.min(RESCUE_MAX_TM, RESCUE_BASE_TM + RESCUE_PER_SECTION_TM * Math.max(0, depth));
    var have = tmNow();
    if (have < fee) { toast('🚑 The rescue lift costs ⚡' + fee + ' Energy — you have ⚡' + Math.floor(have) + '. Walk back to the tunnel entrance (follow your lanterns) and out through the cavern exit for free.'); return; }
    if (!confirm('🚑 Emergency rescue lift\n\nYou are ' + depth + ' section' + (depth === 1 ? '' : 's') + ' deep in the tunnels. The crew can winch you straight up to camp for ⚡' + fee + ' Energy.\n\nWalking back out through the cavern is free.\n\nCall the lift?')) return;
    if (!spendTm(fee, 'Rescue lift')) return;
    try { var L = lsGet('tmCaveRescues', []); L.push({ at: Date.now(), fee: fee, depth: depth, plotId: G.entry && G.entry.plotId }); lsSet('tmCaveRescues', L.slice(-20)); } catch (_) {}
    toast('🚑 Rescue lift on its way — ⚡' + fee + ' Energy'); refreshHUD();
    setTimeout(exitCave, 400);
  }
  function exitCave() {
    try { sessionStorage.setItem('tmVeilCamp', String(Date.now())); } catch (_) {}
    try { var hv = document.documentElement; hv.setAttribute('data-veil', '\u2600\uFE0F  Heading up to camp\u2026'); hv.classList.add('tm-boot-veil'); } catch (_) {}
    autoSave();
    /* Write return record so game.js can apply earned energy on reload */
    lsSet('cfgCaveReturn', {
      energy:  0,                       // sales were paid by the server already; spending is on the camp's tab
      sold:    G.sessionSold || 0, spent: G.sessionSpent || 0,
      plotId:  G.entry && G.entry.plotId,
      mineType: G.isGem ? 'crystal' : 'rock',
      reopenCamp: true,              // game.js reopens this plot's 3D surface camp on return
      at: Date.now()
    });
    if (G.autoSaveT) clearInterval(G.autoSaveT);
    /* Navigate back to the game */
    var returnUrl = (G.entry && G.entry.returnUrl) || window.CaveExp.RETURN_URL || './index.html';
    window.location.href = returnUrl;
  }

  /* ── Mobile joystick (nipplejs, optional) ── */
  function setupMobileJoystick() {
    if (typeof nipplejs === 'undefined') return;
    var zone = document.createElement('div');
    var smallScr = Math.min(innerWidth, innerHeight) < 520 || innerWidth < 760;
    zone.style.cssText = 'position:fixed;left:'+(smallScr?10:18)+'px;bottom:'+(smallScr?16:24)+'px;width:'+(smallScr?100:120)+'px;height:'+(smallScr?100:120)+'px;z-index:1000;';
    document.body.appendChild(zone);
    var joy = nipplejs.create({ zone: zone, mode: 'static', position: { left: (smallScr?50:60)+'px', bottom: (smallScr?50:60)+'px' }, color: 'rgba(255,255,255,0.7)', size: smallScr?84:100 });
    joy.on('move', function (evt, data) {
      var dx = data.vector ? data.vector.x : 0;
      var dy = data.vector ? data.vector.y : 0;
      /* Inject into CaveExp key state — we simulate key presses */
      window._caveJoyDx = dx; window._caveJoyDy = dy;   // up on the stick = walk forward
    });
    joy.on('end', function () { window._caveJoyDx = 0; window._caveJoyDy = 0; });
  }
  /* Try to load nipplejs for mobile */
  (function () {
    if (typeof nipplejs === 'undefined') {
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/nipplejs/0.10.1/nipplejs.min.js';
      s.onload = setupMobileJoystick; document.head.appendChild(s);
    } else { setupMobileJoystick(); }
  })();

  /* ── Start ── */
  init();
})();
