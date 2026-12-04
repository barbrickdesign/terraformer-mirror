/* ─────────────────────────────────────────────────────────────────────────────
   tm-lapidary.js — the hands-on gem cutting simulator.

   Takes a rough stone through the real lapidary process, each step played by hand:
     1  Extract   — chisel & pick the crystal out of its host rock, without hitting it
     2  Clean     — scrub the matrix and dirt off the rough
     3  Preform   — grind a flat table on the 600-grit lap, turning the stone as you go
     4  Dop       — centre the stone on the dop stick and hold it while the wax sets
     5  Set up    — fit the lap, mount the quill, set 90°, lower the mast, wheel on, drip on
     6  Girdle    — spin the stone at 90° and lower the mast until it is round and to size
     7  Pavilion cone — 42°, spin it into a cone that comes to a sharp point
     8  Pavilion facets — set each index, lower, sweep the stone across the lap until it meets
     9  Pavilion polish — 1200 → 3000 → polish laps over every facet
    10  Transfer  — transfer jig: line up the second dop on the table side and move the stone
    11  Crown facets — mains and stars at their angles and indexes
    12  Crown polish
    13  Table     — 0° with the table adapter, cut and polish the top
    14  Remove    — warm the wax and lift the finished gem off the dop
   A dopped stone can wait on the PEG BOARD and be cut later. The server keeps every
   stone's progress, enforces the order and the time each step takes, and grades the gem.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMLapidary) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function me() { try { return w.cfgGame.getPlayer(); } catch (_) { return null; } }
  function toast(m, t) { try { w.cfgGame._toast(m, t); } catch (_) { console.log(m); } }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var TAU = Math.PI * 2;
  var GRITS = { 600: '#7d7f86', 1200: '#9aa0a8', 3000: '#b8bcc4', 8000: '#d8dce2', polish: '#e9e2c8' };
  var GRIT_LABEL = { 600: '600 steel-bond (cutting)', 1200: '1200 (pre-polish)', 3000: '3000 (fine)', 8000: '8000 (pre-polish)', polish: 'Oxide polish lap' };
  var STAGE_TITLES = { extract: 'Extract from the ore', clean: 'Clean the rough', appraise: 'Appraise the rough under the loupe', orient: 'Orient the stone in the crystal', saw: 'Saw the rough on the diamond saw', preform: 'Preform the outline & grind the table', dop: 'Dop the stone (mark · wax · set · collar)', setup: 'Set up the faceting machine', girdle: 'Cut the girdle round (90°)', pavilion_cone: 'Cone the pavilion (42°)', pavilion_facets: 'Cut the pavilion facets', pavilion_polish: 'Polish the pavilion', transfer: 'Transfer to the crown side', crown_facets: 'Cut the crown facets', crown_polish: 'Polish the crown', table: 'Cut & polish the table (0°)', remove: 'Remove from the dop' };
  var CAB_TITLES = { preform: 'Grind the base flat (600 grit)', girdle: 'Cut the outline (90°)', cab_dome: 'Grind the dome (rings 75° → 15°)', cab_sand: 'Smooth the dome (1200 → 3000)', cab_polish: 'Polish the dome', remove: 'Remove from the dop' };
  var CAB_REAL = {
    saw: 'Opal is soft (Mohs 5.5–6.5) and holds water — saw slowly with plenty of coolant, and trim along the colour bar so the brightest colour ends up on top.',
    preform: 'The back of a cabochon is flat: grind it level by hand on the 600 lap. That flat base is what gets waxed to the dop — the colour face points away from it.',
    girdle: 'With the quill at 90° the stone spins against the lap to cut the outline — a circle for a round cab; for an oval the index stops at set positions and the sides are blended between them.',
    cab_dome: 'A faceting machine cuts a dome as a series of rings: start steep near the edge (75°) and work up towards the top (15°), each ring a few degrees apart, spinning the stone the whole time. The rings blend into a smooth curve.',
    cab_sand: 'Run the same rings again on the finer 1200 and then 3000 laps. Each grit removes the scratches of the one before, until the dome is smooth and evenly curved with no flat spots.',
    cab_polish: 'A light, cool polish brings out the play-of-colour. Keep the stone wet and go easy on pressure — heat can craze (crack) opal.',
  };
  var REAL = {
    extract: 'Gem crystals sit in a host rock. A lapidary chips the rock away around the crystal with a small chisel and pick, working from the outside in — never striking the crystal itself.',
    clean: 'The freed rough is scrubbed of clay and matrix so you can see inclusions and cracks before deciding how to cut it.',
    appraise: 'Under a 10× loupe and a strong lamp a cutter reads the rough: feathers and fractures, included crystals, needles and fluid inclusions, and the shimmer of cleavage planes. Hardness, toughness, cleavage and heat sensitivity decide how it may be cut — and the true grade often differs from the first look.',
    orient: 'Before sawing, the cutter decides where the finished stone will sit inside the crystal: fractures go in the waste, and the table is kept well off any perfect cleavage (topaz, fluorite, kyanite, spodumene) — a facet polished within a few degrees of it can split the stone.',
    preform: 'The sawn rough is ground by hand on a coarse wheel into a rough version of the finished outline, then a flat table is ground on top on a 600-grit lap — that flat is what gets dopped. Turn it often so it stays even and flat, not lopsided or wedge-shaped.',
    dop: 'A dop stick is a metal rod. The stone is centred exactly on its tip and held with warm dop wax (or epoxy) until it sets. Off-centre stones cut lopsided.',
    setup: 'Fit the cutting lap on the wheel, lock the dop into the quill, set the angle, lower the mast until the stone just touches the lap, start the wheel and open the drip — water keeps the lap and stone cool and clears the swarf.',
    girdle: 'At 90° the stone is spun against the lap while the mast is lowered a little at a time, until the outline is round and the right width. That edge is the girdle.',
    pavilion_cone: 'At about 42° the stone is spun again, grinding the bottom into a cone that meets in a sharp point (the culet). This is the rough shape of the pavilion.',
    pavilion_facets: 'Each facet is cut at the angle and index (the position on the 96-tooth index gear) the design calls for. Lower to the stop and sweep the stone across the lap until the facet meets its neighbours — no further, or you over-cut.',
    pavilion_polish: 'The same facets are run again on finer and finer laps (1200, 3000, then the polish lap) until every scratch is gone and the facets shine.',
    transfer: 'A transfer jig holds two dops in perfect line. A second dop is waxed onto the pavilion, the first is warmed off, and the stone now shows its crown side to the lap.',
    crown_facets: 'The crown has more facets at shallower angles — mains near 37° and stars near 22° — each at its own index.',
    crown_polish: 'Crown facets are polished through the grits exactly like the pavilion.',
    table: 'The quill can\'t stand straight up over the lap, so the quill is set to 90° and a 90° brass dop adapter turns the dop square to it — the stone now sits flat (0°) on the lap. The quill rides a little higher to make up the adapter\'s offset. The table is cut and polished last — the big window on top.',
    remove: 'Warm the wax (or soak in solvent) until the stone releases, clean it, and the gem is finished.',
  };
  var box = null, ST = null, raf = 0;

  function css() {
    if (d.getElementById('tmlp-css')) return;
    var s = d.createElement('style'); s.id = 'tmlp-css';
    s.textContent = '#tmlp{position:fixed;inset:0;z-index:100560;background:rgba(4,5,8,.86);display:flex;align-items:flex-start;justify-content:center;padding:max(6px,env(safe-area-inset-top)) 6px max(6px,env(safe-area-inset-bottom));font-family:system-ui,sans-serif;touch-action:none}' +
      '#tmlp .w{display:flex;flex-direction:column;width:min(760px,100%);height:calc(var(--cfg-vh,1vh) * 100 - 12px);height:calc(var(--cfg-vh,1vh) * 100 - 12px - env(safe-area-inset-top) - env(safe-area-inset-bottom));background:repeating-linear-gradient(92deg,rgba(255,255,255,.012) 0 2px,rgba(0,0,0,.05) 2px 5px),radial-gradient(ellipse at 30% 0%,rgba(255,170,80,.16),rgba(0,0,0,0) 60%),linear-gradient(180deg,#24160c,#120a05);border:2px solid #c9a24a;box-shadow:0 0 0 3px #2a1a0e,0 0 0 4px rgba(201,162,74,.45),0 18px 50px rgba(0,0,0,.7);border-radius:14px;color:#f3e6c4;overflow:hidden}' +
      '#tmlp .hd{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid rgba(255,215,0,.15)}#tmlp .hd h3{margin:0;flex:1;font:700 15px Georgia,serif;color:#ffd86b;line-height:1.2;text-shadow:0 1px 2px #000}#tmlp .hd{background:linear-gradient(180deg,rgba(201,162,74,.22),rgba(0,0,0,0));border-bottom:1px solid rgba(201,162,74,.5)!important}#tmlp .ins,#tmlp .card b{font-family:Georgia,serif}' +
      '#tmlp .x{min-width:42px;min-height:42px;border-radius:10px;border:1px solid rgba(255,215,0,.3);background:rgba(255,255,255,.05);color:#ffe39a;font-size:18px;cursor:pointer}' +
      '#tmlp .bd{flex:1 1 auto;min-height:0;overflow:auto;padding:8px 10px;touch-action:pan-y}#tmlp canvas{display:block;width:100%;max-width:520px;margin:0 auto;border-radius:12px;background:#0a0907;touch-action:none}' +
      '#tmlp .real{font-size:12px;color:#cbbd9c;background:rgba(255,255,255,.04);border-left:3px solid #c9971c;padding:6px 8px;border-radius:6px;margin:6px 0}#tmlp .ins{font-size:13px;color:#fff;margin:6px 0;font-weight:600}' +
      '#tmlp .prog{height:9px;border-radius:5px;background:rgba(255,255,255,.08);overflow:hidden;margin:6px 0}#tmlp .prog span{display:block;height:100%;background:linear-gradient(90deg,#c9971c,#ffd86b)}' +
      '#tmlp .ctl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center;margin:6px 0}#tmlp button.b{padding:9px 12px;border-radius:10px;border:1px solid #c9a24a;background:linear-gradient(180deg,#5a3a14,#2e1d0a);color:#ffe9b0;font:700 13px Georgia,serif;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,240,200,.3),0 2px 4px rgba(0,0,0,.4)}' +
      '#tmlp button.b.on{background:rgba(46,160,90,.35);border-color:#7cff9b;color:#d8ffe4}#tmlp button.b:disabled{opacity:.4}#tmlp .knob{width:74px;height:74px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#6d6a66,#2a2826);border:3px solid #9a8f80;position:relative;touch-action:none;cursor:grab}' +
      '#tmlp .knob i{position:absolute;left:50%;top:6px;width:4px;height:18px;margin-left:-2px;background:#ffd86b;border-radius:2px}#tmlp .kl{font-size:10px;color:#a99d84;text-align:center}' +
      '#tmlp .card{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:8px;margin:6px 0;font-size:13px}#tmlp .row{display:flex;align-items:center;gap:8px}' +
      '#tmlp input[type=range]{width:180px}@keyframes tmlpP{0%,100%{box-shadow:0 0 0 0 rgba(124,255,155,.7)}50%{box-shadow:0 0 0 6px rgba(124,255,155,0)}}#tmlp .hl{animation:tmlpP 1.1s infinite;outline:2px solid #7cff9b;border-radius:10px}#tmlp .stp{display:flex;gap:3px;flex-wrap:wrap;margin:4px 0}#tmlp .stp span{flex:1;min-width:14px;height:6px;border-radius:3px;background:rgba(255,255,255,.12)}#tmlp .stp span.d{background:#7cff9b}#tmlp .stp span.c{background:#ffd86b}';
    d.head.appendChild(s);
  }
  function close() { cancelAnimationFrame(raf); if (box) { box.remove(); box = null; } ST = null; }
  function shell(title) {
    css(); cancelAnimationFrame(raf); if (box) box.remove();
    box = d.createElement('div'); box.id = 'tmlp';
    box.innerHTML = '<div class="w"><div class="hd"><h3 id="tmlp-t">' + title + '</h3><button class="x" id="tmlp-how" aria-label="How it is done" title="How it is done">❓</button><button class="x" aria-label="Close">✕</button></div><div class="bd" id="tmlp-b"></div></div>';
    box.querySelector('#tmlp-how').onclick = function () { if (ST && ST.sim) coach(stageName(), true); else toast('Start cutting a stone to see how each step is done', 'info'); };
    box.querySelector('.x[aria-label="Close"]').onclick = function () { if (ST && ST.sim && !confirm('Leave the bench? This stone keeps its progress on your peg board.')) return; close(); };
    d.body.appendChild(box); return box.querySelector('#tmlp-b');
  }

  /* ── 🗄️ Display cabinet (Ryan 2026-10-20): show your best pieces in the workshop — appeal → small bonuses ── */
  function loadCabinet(box) {
    var p = me(); if (!box || !p) return;
    api().get('/lapidary/cabinet?userId=' + encodeURIComponent(p.userId)).then(function (r) {
      if (!box.isConnected) return; var B = r.bonus || {};
      var img = function (it) { return (w.tmGemImg && w.tmGemImg(it, 34, it.kind === 'rough' ? { bare: 1 } : {})) || esc(it.icon || '💎'); };
      var shelf = '';
      for (var i = 0; i < r.slots; i++) { var it = r.items[i];
        shelf += it ? '<div style="position:relative;background:linear-gradient(180deg,rgba(255,240,200,.06),rgba(0,0,0,.25));border:1px solid rgba(255,216,107,.35);border-radius:10px;padding:6px 4px;text-align:center;font-size:10.5px">' + img(it)
          + '<div style="color:#f3e6c4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(it.name) + '</div><div style="color:#ffd86b">✨ ' + it.appeal + '</div>'
          + '<button class="b" data-take="' + esc(it.instanceId) + '" style="padding:3px 8px;font-size:11px;margin-top:3px">Take out</button></div>'
          : '<div style="border:1px dashed rgba(255,255,255,.18);border-radius:10px;min-height:96px;display:flex;align-items:center;justify-content:center;color:#665f50;font-size:11px">empty shelf</div>'; }
      box.innerHTML = '<div class="row"><b>🗄️ Display cabinet</b><span style="flex:1"></span><span style="font-size:12px;color:#ffd86b">✨ appeal ' + (B.appeal || 0) + '</span></div>'
        + '<div style="font-size:11px;color:#a99d84;margin:3px 0 6px">Pieces on display stay yours. Appeal gives the workshop <b style="color:#7cff9b">+' + (B.xpPct || 0) + '% lapidary XP</b> per stone and a <b style="color:#7cff9b">' + Math.round((B.tol || 0) * 100) + '% wider</b> sweet spot on the bench (up to +25% / +25%).</div>'
        + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px;padding:6px;border-radius:12px;background:linear-gradient(180deg,#2a1d12,#1a120b);box-shadow:inset 0 0 18px rgba(0,0,0,.6)">' + shelf + '</div>'
        + '<div class="row" style="margin-top:6px;flex-wrap:wrap;gap:6px">' + (r.items.length < r.slots && r.candidates.length ? '<select id="tmlp-cabsel" style="flex:1;min-width:180px;padding:8px;border-radius:8px;background:#1a1712;color:#f3e6c4;border:1px solid rgba(255,216,107,.35)">'
          + r.candidates.map(function (c) { return '<option value="' + esc(c.kind + '|' + c.instanceId) + '">' + esc(({ cut: '💎 ', rough: '🪨 ', spec: '🏛️ ', jewel: '💍 ' })[c.kind] + c.name) + ' — ✨' + c.appeal + '</option>'; }).join('') + '</select><button class="b" id="tmlp-cabput">Put on display</button>' : '')
          + (r.nextSlotGold ? '<button class="b" id="tmlp-cabshelf">➕ Add a shelf (' + r.nextSlotGold.toLocaleString() + ' gold)</button>' : '') + '</div>';
      var put = box.querySelector('#tmlp-cabput'); if (put) put.onclick = function () { var v = box.querySelector('#tmlp-cabsel').value.split('|'); put.disabled = true;
        api().post('/lapidary/cabinet/place', { userId: p.userId, kind: v[0], instanceId: v.slice(1).join('|') }).then(function (x) { if (!x.ok) throw new Error(x.error); toast(x.message, 'success'); loadCabinet(box); }).catch(function (e) { put.disabled = false; toast(e.message, 'error'); }); };
      Array.prototype.forEach.call(box.querySelectorAll('[data-take]'), function (bt) { bt.onclick = function () { bt.disabled = true;
        api().post('/lapidary/cabinet/take', { userId: p.userId, instanceId: bt.getAttribute('data-take') }).then(function (x) { if (!x.ok) throw new Error(x.error); toast(x.message, 'success'); loadCabinet(box); }).catch(function (e) { bt.disabled = false; toast(e.message, 'error'); }); }; });
      var sh = box.querySelector('#tmlp-cabshelf'); if (sh) sh.onclick = function () { if (!confirm('Add a shelf for ' + r.nextSlotGold.toLocaleString() + ' gold?')) return; sh.disabled = true;
        api().post('/lapidary/cabinet/shelf', { userId: p.userId }).then(function (x) { if (!x.ok) throw new Error(x.error); toast(x.message, 'success'); try { w.cfgGame._syncPlayer(); } catch (_) {} loadCabinet(box); }).catch(function (e) { sh.disabled = false; toast(e.message, 'error'); }); };
    }).catch(function (e) { if (box.isConnected) box.innerHTML = '<b>🗄️ Display cabinet</b><div style="color:#ff9a9a;font-size:12px">' + esc(e.message || e) + '</div>'; });
  }

  /* ── The bench: skill, rough stones, peg board ─────────────────────────── */
  function open() {
    var p = me(); if (!p || !api()) return;
    var b = shell('💎 Lapidary bench'); b.innerHTML = '<div style="color:#a99d84">Loading your bench…</div>';
    api().get('/lapidary/state?userId=' + encodeURIComponent(p.userId)).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'Could not load');
      var sk = r.skill, pct = Math.min(100, sk.xp / Math.max(1, sk.nextLevelXp) * 100);
      var h = '<div class="card"><div class="row"><b style="color:#ffd86b;font-size:16px">Lapidary Lv ' + sk.level + '</b><span style="flex:1"></span><span style="color:#a99d84;font-size:12px">' + sk.cuts + ' stones cut · ' + sk.breaks + ' broken</span></div>'
        + '<div class="prog"><span style="width:' + pct.toFixed(1) + '%"></span></div><div style="font-size:11px;color:#a99d84">' + sk.xp + ' / ' + sk.nextLevelXp + ' XP · tolerance ×' + sk.params.tolerance + ' · steps ' + Math.round((1 - sk.params.speed) * 100) + '% faster · chip risk ' + Math.round(sk.params.chipRisk * 100) + '% · you can charge ~' + sk.params.servicePricePerCarat + ' gold/ct for cutting</div></div>';
      h += '<div class="card"><b>🪵 Peg board</b> <span style="color:#a99d84;font-size:12px">— stones in progress (' + sk.sessions.length + '/12)</span>' + (sk.sessions.map(function (s) {
        var stg = ((s.cab || /^cab_/.test(s.design || '')) && r.cabStages ? r.cabStages : r.stages)[s.stage] || 'done';
        return '<div class="row" style="margin-top:6px"><span>' + ((w.tmGemImg && w.tmGemImg(s.rough, 28, { bare: 1 })) || esc(s.name.icon || '💎')) + '</span><span style="flex:1">' + esc(s.name.name) + ' <span style="color:#888;font-size:11px">· ' + s.rough.roughCarats + ' ct ' + esc(s.rough.quality || '') + ' · ' + esc((DES[s.design || 'round_brilliant'] || {}).name || '') + ' · next: ' + esc(STAGE_TITLES[stg] || stg) + (s.chips ? ' · ' + s.chips + ' chip' + (s.chips > 1 ? 's' : '') : '') + '</span></span><button class="b" data-resume="' + s.id + '">Continue</button></div>';
      }).join('') || '<div style="color:#777;font-size:12px;margin-top:4px">Empty — dop a stone and park it here to cut later.</div>') + '</div>';
      h += '<button class="b" style="width:100%;margin:4px 0" onclick="window.TMInspect&&TMInspect.open()">🔎 Inspection table — examine stones &amp; finished gems in 3D</button>';
      h += '<div class="card" id="tmlp-cab"><b>🗄️ Display cabinet</b> <span style="color:#a99d84;font-size:12px">— loading…</span></div>';
      h += '<div class="card"><b>🪨 Rough stones</b>' + (r.rough.map(function (g) {
        return '<div class="row" style="margin-top:6px"><span>' + ((w.tmGemImg && w.tmGemImg(g, 28, { bare: 1 })) || esc((g.name && g.name.icon) || '💎')) + '</span><span style="flex:1">' + esc((g.name && g.name.name) || g.specId) + (g.piece ? ' <span style="color:#9fd0ff;font-size:11px">(sawn ' + esc(g.piece === 'bar' ? 'bar' : g.piece + ' piece') + ')</span>' : '') + '<span style="color:#888;font-size:11px">· ' + g.roughCarats + ' ct · grade ' + esc(g.quality) + (g.locked ? ' · needs Lv ' + g.needLevel : '') + '</span></span><button class="b" data-start="' + esc(g.instanceId) + '"' + (g.locked ? ' disabled' : '') + '>Start cutting</button></div>';
      }).join('') || '<div style="color:#777;font-size:12px;margin-top:4px">No rough stones. Find them while mining and panning, or import rough gems from your Market Vault (My Camps & Vault tab).</div>')
        + '<div style="margin-top:8px"><button class="b" id="tmlp-practice">🎓 Get today\'s practice quartz</button></div></div>';
      h += '<div class="card" style="font-size:12px;color:#cbbd9c">Your 3D camps\' faceting machine and GEM BOT cut stones automatically while you\'re away. Here you cut them yourself — the real lapidary process, step by step. Higher lapidary levels unlock rarer stones, wider tolerances, fewer chips and faster steps.</div>';
      b.innerHTML = h;
      Array.prototype.forEach.call(b.querySelectorAll('[data-start]'), function (bt) { bt.onclick = function () { var rg = (r.rough || []).find(function (x) { return x.instanceId === bt.getAttribute('data-start'); }) || {}, all = r.designs || [{ id: 'tri_step', name: 'Triangle step cut', facets: 19, level: 1, valueMult: 1 }]; if (isOpal(rg.specId) || (r.opals || []).indexOf(rg.specId) >= 0) { all = all.filter(function (x) { return x.cab; }); toast(isOpal(rg.specId) ? '🌈 Opal is cut as a cabochon — a smooth dome shows its play-of-colour.' : /tourmaline/.test(rg.specId || '') ? '🖤 Schorl is opaque black tourmaline — no light passes back through facets, so it is cut as a cabochon to show its glassy lustre.' : 'This stone is cut as a cabochon.', 'info'); } pickDesign(all, sk.level, rg.piece, function (design) { bt.disabled = true; api().post('/lapidary/start', { userId: p.userId, roughId: bt.getAttribute('data-start'), design: design }).then(function (x) { if (!x.ok) throw new Error(x.error); sim(x.session, x.skill); }).catch(function (e) { toast(e.message || 'Could not start', 'error'); bt.disabled = false; }); }); }; });
      Array.prototype.forEach.call(b.querySelectorAll('[data-resume]'), function (bt) { bt.onclick = function () { var s = sk.sessions.find(function (x) { return x.id === bt.getAttribute('data-resume'); }); sim(s, sk); }; });
      loadCabinet(b.querySelector('#tmlp-cab'));
      b.querySelector('#tmlp-practice').onclick = function () { api().post('/lapidary/practice', { userId: p.userId }).then(function (x) { if (!x.ok) throw new Error(x.error); toast('🎓 Practice quartz added to your rough stones', 'success'); open(); }).catch(function (e) { toast(e.message, 'error'); }); };
    }).catch(function (e) { b.innerHTML = '<div style="color:#ff9a9a">' + esc(e.message || e) + '</div>'; });
  }

  function pickDesign(designs, level, piece, cb) {
    if (typeof piece === 'function') { cb = piece; piece = null; }
    var rec = piece === 'bar' ? 'emerald_step' : piece === 'tip' || piece === 'end' ? (designs.some(function (g) { return g.id === 'round_brilliant' && g.level <= level; }) ? 'round_brilliant' : 'tri_step') : null;
    var ov = d.createElement('div'); ov.style.cssText = 'position:absolute;inset:0;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;z-index:5;padding:12px';
    ov.innerHTML = '<div class="card" style="background:#1a1712;max-width:420px;width:100%"><b style="color:#ffd86b">Choose a cut design</b>' + designs.map(function (g) {
      var lock = g.level > level;
      return '<div class="row" style="margin-top:8px"><span style="font-size:22px">' + (g.id === 'tri_step' ? '🔺' : g.id === 'cab_oval' ? '🥚' : g.id === 'cab_round' ? '🔵' : g.id === 'emerald_step' ? '▭' : '⚪') + '</span><span style="flex:1">' + esc(g.name) + (g.id === rec ? ' <b style="color:#7cff9b;font-size:11px">⭐ best for this ' + (piece === 'bar' ? 'long bar' : piece + ' piece') + '</b>' : '') + '<br><span style="font-size:11px;color:#a99d84">' + (g.cab ? 'cabochon (smooth dome)' : g.facets + ' facets') + ' · value ×' + g.valueMult + (lock ? ' · unlocks at Lv ' + g.level : '') + '</span></span><button class="b" data-d="' + g.id + '"' + (lock ? ' disabled' : '') + '>Cut</button></div>';
    }).join('') + '<div style="margin-top:10px;text-align:right"><button class="b" data-x>Cancel</button></div></div>';
    box.querySelector('.w').style.position = 'relative'; box.querySelector('.w').appendChild(ov);
    ov.querySelector('[data-x]').onclick = function () { ov.remove(); };
    Array.prototype.forEach.call(ov.querySelectorAll('[data-d]'), function (b2) { b2.onclick = function () { ov.remove(); cb(b2.getAttribute('data-d')); }; });
  }
  /* ── The simulator ─────────────────────────────────────────────────────── */
  var ORDER_F = ['extract', 'clean', 'appraise', 'orient', 'saw', 'preform', 'dop', 'setup', 'girdle', 'pavilion_cone', 'pavilion_facets', 'pavilion_polish', 'transfer', 'crown_facets', 'crown_polish', 'table', 'remove'];
  var ORDER_CAB = ['extract', 'clean', 'appraise', 'saw', 'preform', 'dop', 'setup', 'girdle', 'cab_dome', 'cab_sand', 'cab_polish', 'remove'];
  function isCab() { return !!(ST && ST.s && (ST.s.cab || /^cab_/.test(ST.s.design || ''))); }
  function ORD() { return isCab() ? ORDER_CAB : ORDER_F; }
  function isOpal(id) { return /_opal$/.test(id || ''); }
  var MIN_SECS = { appraise: 8, orient: 6, extract: 18, clean: 8, saw: 10, preform: 16, dop: 8, setup: 8, girdle: 10, pavilion_cone: 10, pavilion_facets: 24, pavilion_polish: 14, transfer: 8, crown_facets: 28, crown_polish: 14, table: 10, remove: 3 };
  // a standard round brilliant on a 96-tooth index gear
  var PAV = [{ g: 'Pavilion mains', a: 41, idx: [96, 12, 24, 36, 48, 60, 72, 84] }, { g: 'Pavilion girdle facets (pairs)', a: 42, idx: [3, 15, 27, 39, 51, 63, 75, 87] }];
  // triangle step cut on a 96 gear: three sides at 96 / 32 / 64, two steps on each side of the girdle
  var TRI = [96, 32, 64];
  var DES = {
    tri_step: { name: 'Triangle step cut', girdle: [{ g: 'Girdle outline — 3 sides', a: 90, idx: TRI }], cone: [{ g: 'Preform the pavilion', a: 50, idx: TRI }],
      pav: [{ g: 'Pavilion step 1', a: 48, idx: TRI }, { g: 'Pavilion step 2 (keel)', a: 40, idx: TRI }], crn: [{ g: 'Crown step 1', a: 40, idx: TRI }, { g: 'Crown step 2', a: 26, idx: TRI }] },
    round_brilliant: { name: 'Standard round brilliant' },
    emerald_step: { name: 'Emerald step cut', rect: true, girdle: [{ g: 'Girdle — the 4 sides', a: 90, idx: [96, 24, 48, 72] }, { g: 'Cut the corners', a: 90, idx: [12, 36, 60, 84] }], cone: [{ g: 'Preform the pavilion', a: 50, idx: [96, 24, 48, 72] }],
      pav: [{ g: 'Pavilion step 1', a: 52, idx: [96, 24, 48, 72, 12, 36, 60, 84] }, { g: 'Pavilion step 2', a: 44, idx: [96, 24, 48, 72] }, { g: 'Pavilion step 3 (keel)', a: 38, idx: [96, 48] }],
      crn: [{ g: 'Crown step 1', a: 42, idx: [96, 24, 48, 72, 12, 36, 60, 84] }, { g: 'Crown step 2', a: 30, idx: [96, 24, 48, 72] }] },
    cab_round: { name: 'Round cabochon', cab: true },
    cab_oval: { name: 'Oval cabochon', cab: true, oval: true, girdle: [{ g: 'Oval outline — 16 stops', a: 90, idx: [96, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90] }] },
  };
  function D() { var d0 = DES[(ST && ST.s && ST.s.design) || 'round_brilliant'] || DES.round_brilliant; return { name: d0.name, tri: !!d0.girdle && !d0.cab && !d0.rect, rect: !!d0.rect, cab: !!d0.cab, oval: !!d0.oval, girdle: d0.girdle, cone: d0.cone, pav: d0.pav || PAV, crn: d0.crn || CRN }; }
  var CRN = [{ g: 'Crown mains', a: 37, idx: [96, 12, 24, 36, 48, 60, 72, 84] }, { g: 'Star facets', a: 22, idx: [6, 18, 30, 42, 54, 66, 78, 90] }, { g: 'Crown girdle facets (pairs)', a: 42, idx: [3, 15, 27, 39, 51, 63, 75, 87] }];

  function sim(session, skill) {
    var b = shell('💎 ' + esc((session.rough && session.rough.specId || 'stone').replace(/_/g, ' ')));
    var prm = (skill && skill.params) || { tolerance: 1, speed: 1, workScale: 1 };
    ST = { sim: true, s: session, prm: prm, level: (skill && skill.level) || 1, t0: performance.now(), stageT0: performance.now(), ptr: null, m: machineDefault(), facetsDone: { pav: 0, crn: 0 }, cut: { girdle: 0, cone: 0, table: 0 }, polish: { pav: 0, crn: 0 } };
    restoreStageVisuals();
    b.innerHTML = '<div class="stp" id="tmlp-steps"></div><div class="ins" id="tmlp-ins"></div><canvas id="tmlp-cv" width="520" height="400"></canvas><div class="prog"><span id="tmlp-pg" style="width:0%"></span></div><div class="ctl" id="tmlp-ctl"></div><div class="real" id="tmlp-real"></div>';
    var cv = b.querySelector('#tmlp-cv'); ST.cv = cv; ST.ctx = cv.getContext('2d');
    bindPointer(cv);
    beginStage();
    loop();
  }
  function machineDefault() { return { lap: null, mounted: false, angle: 45, mast: 1, mastX: 120, pressure: 0, sweep: 0, wheel: false, drip: false, index: 96, spin: 0, wheelRot: 0, contact: false }; }
  function restoreStageVisuals() {
    var k = ST.s.stage, O = ORD(), past = function (n) { var i = O.indexOf(n); return i >= 0 && k > i; };
    if (isCab()) { ST.m.mounted = past('setup'); if (past('setup')) { ST.m.lap = 600; ST.m.wheel = true; ST.m.drip = true; } if (past('girdle')) ST.cut.girdle = 1; if (past('cab_dome')) ST.cut.dome = 1; if (past('cab_sand')) ST.polish.cab = 0.6; if (past('cab_polish')) ST.polish.cab = 1; ST.side = 'pavilion'; return; } ST.m.mounted = k > ORD().indexOf('setup'); if (k > ORD().indexOf('setup')) { ST.m.lap = 600; ST.m.wheel = true; ST.m.drip = true; }
    if (k > ORD().indexOf('girdle')) ST.cut.girdle = 1; if (k > ORD().indexOf('pavilion_cone')) ST.cut.cone = 1;
    if (k > ORD().indexOf('pavilion_facets')) ST.facetsDone.pav = 24; if (k > ORD().indexOf('pavilion_polish')) ST.polish.pav = 1;
    if (k > ORD().indexOf('crown_facets')) ST.facetsDone.crn = 32; if (k > ORD().indexOf('crown_polish')) ST.polish.crn = 1; if (k > ORD().indexOf('table')) ST.cut.table = 1;
    ST.side = k > ORD().indexOf('transfer') ? 'crown' : 'pavilion';
  }
  function stageName() { return ORD()[ST.s.stage]; }
  function setText(id, html) { var e = box && box.querySelector('#' + id); if (e) e.innerHTML = html; }
  function progress(f) { var e = box && box.querySelector('#tmlp-pg'); if (e) e.style.width = clamp(f * 100, 0, 100).toFixed(1) + '%'; }
  function steps() { setText('tmlp-steps', ORD().map(function (o, i) { return '<span title="' + esc((isCab() && CAB_TITLES[o]) || STAGE_TITLES[o]) + '" class="' + (i < ST.s.stage ? 'd' : i === ST.s.stage ? 'c' : '') + '"></span>'; }).join('')); }

  /* pointer: taps, drags and swipes over the canvas */
  function bindPointer(cv) {
    function pos(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; }
    cv.onpointerdown = function (e) { cv.setPointerCapture(e.pointerId); var p = pos(e); ST.ptr = { x0: p.x, y0: p.y, x: p.x, y: p.y, lx: p.x, ly: p.y, t: performance.now() }; if (ST.H && ST.H.down) ST.H.down(p); };
    cv.onpointermove = function (e) { if (!ST || !ST.ptr) return; var p = pos(e); var dx = p.x - ST.ptr.lx, dy = p.y - ST.ptr.ly; ST.ptr.lx = p.x; ST.ptr.ly = p.y; ST.ptr.x = p.x; ST.ptr.y = p.y; if (ST.H && ST.H.move) ST.H.move(p, dx, dy); };
    cv.onpointerup = cv.onpointercancel = function (e) { if (!ST || !ST.ptr) return; var p = pos(e), q = ST.ptr; ST.ptr = null; var dist = Math.hypot(p.x - q.x0, p.y - q.y0);
      if (ST.H && ST.H.up) ST.H.up(p, p.x - q.x0, p.y - q.y0); if (dist < 12 && performance.now() - q.t < 400 && ST.H && ST.H.tap) ST.H.tap(p); };
  }
  /* a turnable knob: drag around it; returns accumulated degrees via cb(deltaDeg) */
  function knob(label, cb) {
    var wrap = d.createElement('div'); wrap.innerHTML = '<div class="knob"><i></i></div><div class="kl">' + label + '</div>';
    var k = wrap.firstChild, rot = 0, last = null;
    function ang(e) { var r = k.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; }
    k.onpointerdown = function (e) { k.setPointerCapture(e.pointerId); last = ang(e); };
    k.onpointermove = function (e) { if (last == null) return; var a = ang(e), dlt = a - last; if (dlt > 180) dlt -= 360; if (dlt < -180) dlt += 360; last = a; rot += dlt; k.style.transform = 'rotate(' + rot + 'deg)'; cb(dlt); };
    k.onpointerup = k.onpointercancel = function () { last = null; };
    return wrap;
  }
  function btn(label, fn, cls) { var b = d.createElement('button'); b.className = 'b' + (cls ? ' ' + cls : ''); b.innerHTML = label; b.onclick = fn; return b; }
  function controls(nodes) { var c = box.querySelector('#tmlp-ctl'); c.innerHTML = ''; nodes.forEach(function (n) { if (n) c.appendChild(n); }); }
  function angleSlider(target, onSet) {
    var wrap = d.createElement('div'); wrap.className = 'row';
    wrap.innerHTML = '<span style="font-size:12px">Quill angle</span><input type="range" min="0" max="90" step="0.5" value="' + ST.m.angle + '"><b style="min-width:52px">' + ST.m.angle + '°</b>';
    var inp = wrap.querySelector('input'), lab = wrap.querySelector('b');
    ST.angTarget = target; ST.angLab = lab; wrap.setAttribute('data-k', 'angle');
    inp.oninput = function () { ST.m.angle = Number(inp.value); lab.textContent = ST.m.angle + '°'; paintAngle(); if (onSet) onSet(); };
    paintAngle();
    return wrap;
  }
  function paintAngle() { if (ST.angLab) ST.angLab.style.color = Math.abs(ST.m.angle - ST.angTarget) <= 0.5 ? '#7cff9b' : '#ffd86b'; }
  function indexWheel(onSet) {
    var wrap = d.createElement('div'); wrap.className = 'row';
    wrap.innerHTML = '<span style="font-size:12px">Index</span>';
    var dn = btn('◀', function () { ST.m.index = ST.m.index <= 1 ? 96 : ST.m.index - 1; lab.textContent = pad(ST.m.index); onSet && onSet(); }), up = btn('▶', function () { ST.m.index = ST.m.index >= 96 ? 1 : ST.m.index + 1; lab.textContent = pad(ST.m.index); onSet && onSet(); });
    var dn3 = btn('◀◀', function () { ST.m.index = ((ST.m.index - 4 + 96) % 96) + 1; lab.textContent = pad(ST.m.index); onSet && onSet(); }), up3 = btn('▶▶', function () { ST.m.index = (ST.m.index + 2) % 96 + 1; lab.textContent = pad(ST.m.index); onSet && onSet(); });
    var lab = d.createElement('b'); lab.style.cssText = 'min-width:34px;text-align:center;font-size:16px;color:#ffd86b'; lab.textContent = pad(ST.m.index);
    [dn3, dn, lab, up, up3].forEach(function (n) { wrap.appendChild(n); }); wrap._lab = lab;
    return wrap;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* finish a step: wait out the minimum time, then report the score */
  function complete(score, note, extra) {
    if (ST.completing) return; ST.completing = true;
    var stg = stageName(), minMs = MIN_SECS[stg] * (ST.prm.speed || 1) * 1000 * 0.55, el = performance.now() - ST.stageT0, wait = Math.max(0, minMs - el);
    if (wait > 200) setText('tmlp-ins', '⏳ Let it settle… (' + Math.ceil(wait / 1000) + 's)');
    setTimeout(function () {
      var p = me();
      api().post('/lapidary/stage', Object.assign({ userId: p.userId, sessionId: ST.s.id, stage: stg, score: clamp(score, 0, 1) }, extra || {})).then(function (r) {
        if (!r || !r.ok) throw new Error((r && r.error) || 'Could not save this step');
        if (r.broken) { toast('💔 ' + r.message, 'error'); ST.sim = false; setTimeout(open, 600); return; }
        if (r.best && r.best.isNew) setTimeout(function () { toast('🏆 New personal best on ' + ((isCab() && CAB_TITLES[stg]) || STAGE_TITLES[stg]) + ': ' + Math.round(r.best.score * 100) + '% (was ' + Math.round(r.best.prev * 100) + '%)', 'success'); }, 700);
        if (r.event) toast('⚠️ ' + r.event, 'error');
        else toast('✅ ' + STAGE_TITLES[stg] + ' — ' + Math.round(score * 100) + '%', 'success');
        ST.s = r.session; ST.completing = false; if (r.pieces && r.pieces.length) toast('🪨 ' + r.pieces.length + ' more rough piece' + (r.pieces.length > 1 ? 's' : '') + ' added to your rough stones', 'success');
        if (r.appraisal && w.TMAppraise) { var nm0 = (ST.s.name && ST.s.name.name) || String(ST.s.rough.specId || '').replace(/_/g, ' ');
          setText('tmlp-ins', '📜 Appraisal complete.'); var hostA = d.createElement('div'); hostA.innerHTML = w.TMAppraise.reportCard(r.appraisal, nm0); ST.cv.style.display = 'none'; ST.cv.parentNode.insertBefore(hostA, ST.cv);
          controls([btn('🧭 Continue', function () { hostA.remove(); ST.cv.style.display = ''; if (r.done) finish(); else beginStage(); }, 'on')]); return; }
        if (stg === 'dop') { pegChoice(); return; }
        if (r.done) { finish(); return; }
        beginStage();
      }).catch(function (e) { ST.completing = false; toast(e.message || 'Could not save', 'error'); });
    }, wait);
  }
  function pegChoice() {
    setText('tmlp-ins', '🪵 The stone is dopped. Cut it now, or hang it on the peg board for later?');
    controls([btn('🪵 Peg board — cut later', function () { ST.sim = false; toast('🪵 Stone hung on your peg board', 'success'); open(); }), btn('⚙️ Continue to the machine', function () { beginStage(); }, 'on')]);
  }
  function finish() {
    var p = me();
    api().post('/lapidary/finish', { userId: p.userId, sessionId: ST.s.id }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'Could not finish');
      ST.sim = false; ST.H = { draw: function (c, t) { drawGemTop(c, 260, 190, 120, 1, t, true); c.fillStyle = '#ffd86b'; c.font = '700 20px system-ui'; c.textAlign = 'center'; c.fillText('Finished!', 260, 360); } };
      var g = r.gem;
      if (w.TMAppraise && (r.breakdown || g.breakdown)) { ST.H = { draw: function () {} }; ST.cv.style.display = 'none'; var hostF = d.createElement('div'); hostF.innerHTML = w.TMAppraise.finishCard(r); ST.cv.parentNode.insertBefore(hostF, ST.cv); }
      setText('tmlp-ins', '✨ ' + esc(g.name || 'Gem') + ' (' + esc(g.designName || '') + ') — ' + g.carats + ' ct, grade ' + esc(g.quality) + ' (' + esc(g.qualityLabel || '') + '), craftsmanship ' + g.craftsmanship + '% · worth ~' + (g.goldValue || 0).toLocaleString() + ' gold · +' + r.xpGained + ' lapidary XP');
      setText('tmlp-real', 'Your cut stone is in Gems → 💎 Cut Gems. Set it into jewelry, sell it, or send it to the Market Vault to trade.');
      controls([btn('🪨 Cut another', open, 'on')]); progress(1);
    }).catch(function (e) { toast(e.message || 'Could not finish', 'error'); });
  }

  /* ── 🎓 How it's done (Ryan 2026-10-21): every step opens with what a real cutter does, what you do, and what good looks like ── */
  var COACH = {
    extract: ['A miner trims the host rock away from the crystal with a chisel and hammer, working from the outside in. The rock nearest the crystal is struck gently, because one hard blow can chip the gem.', 'Press &amp; hold on a piece of rock to set the chisel, then release in the <b style="color:#7cff9b">green</b>. Outer pieces come off first. Never strike the crystal.', 'Clean breaks, no chips. Every chip drops the grade one step.'],
    clean: ['The freed rough is scrubbed of clay and iron stain so you can see into it.', 'Drag the brush over the crust; tap 🔄 to turn it.', '92% clean, done quickly.'],
    appraise: ['Under a 10× loupe the cutter maps every fracture, inclusion and cleavage plane, and judges hardness, toughness and heat sensitivity. These decide how the stone can be cut and what it is really worth.', 'Sweep the brass loupe over the whole stone. Hover over anything that catches the light to log it.', '75% or more examined and every feature logged gives the full appraisal report (+3% value).'],
    orient: ['Before sawing, decide where the finished stone sits inside the crystal: put fractures in the waste and keep the table well off any perfect cleavage.', 'Drag ↔ to slide the stone along the crystal. Drag ↕ (or use the slider) to turn the table.', 'At least 5° off a perfect cleavage (10°+ is safer), with no fractures inside the stone.'],
    preform: ['The outline is scribed on the sawn rough with an aluminium pencil, then each face is ground on a coarse lap down to the line, with plenty of water.', 'Press &amp; hold to press the face onto the lap. The stone sinks as it grinds, and pressure builds the longer you hold. Release <b>on the silver line</b>. Lift it when it gets hot.', 'Every face on the line. Grinding past the line costs weight, and weight is value.'],
    pavilion_facets: ['Each facet is cut at the exact angle and index on the faceting machine. The stone is lowered onto the turning lap and ground until the facet meets its neighbours, then no further.', 'Watch the brass depth gauge and tap (or Space) when the needle is in the <b style="color:#7cff9b">green</b>, three passes per facet: coarse, fine, then cut to the meet. The stone comes down onto the lap and sinks as it grinds. Stop at the <b style="color:#ff6b5b">red cut line</b>. The brass <b>cutting indicator</b> shows the load the stone puts on the lap. It falls as the facet comes down to the stop, and reads ~0 g when the facet is fully cut.', 'Sharp meets with no over-cuts. Every facet in a tier is brought to the same near-zero reading (facets matched ±0.x g). An over-cut makes the whole tier come down.'],
    crown_facets: ['The crown facets are cut the same way, at shallower angles, after transferring the stone to a second dop.', 'Same gauge: three passes per facet. Stop at the red cut line.', 'Sharp meets, no over-cuts, and keep it cool.'],
    pavilion_polish: ['Each facet is run again on finer and finer laps until it shines.', 'Swipe ↔ on the polish lap and lift in the green. Past it, the edges round off.', 'Mirror-bright facets with crisp edges.'],
    crown_polish: ['Polish the crown facets through the grits.', 'Swipe ↔ on the polish lap and lift in the green.', 'Mirror-bright, crisp edges.'],
    table: ['The table is cut last, flat at 0°, with a 90° brass adapter on the dop.', 'Swipe ↔ and lift in the green.', 'A flat, mirror-bright table.'],
  };
  function coach(stg, force) {
    var C = COACH[stg]; if (!C || !box) return; var K = 'tmlp:coach:' + stg; try { if (!force && w.localStorage.getItem(K)) return; w.localStorage.setItem(K, '1'); } catch (_) {}
    var ov = d.createElement('div'); ov.style.cssText = 'position:absolute;inset:0;z-index:6;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:12px';
    ov.innerHTML = '<div class="card" style="max-width:440px;background:linear-gradient(180deg,#2a1a0e,#160d06);border:2px solid #c9a24a;font-family:Georgia,serif;line-height:1.5"><b style="color:#ffd86b;font-size:16px">🎓 ' + esc(STAGE_TITLES[stg] || stg) + '</b>'
      + '<div style="margin-top:8px"><b style="color:#e8d3a0">What a cutter does</b><br>' + C[0] + '</div><div style="margin-top:8px"><b style="color:#e8d3a0">What you do</b><br>' + C[1] + '</div><div style="margin-top:8px"><b style="color:#e8d3a0">What good looks like</b><br>' + C[2] + '</div>'
      + '<div style="text-align:right;margin-top:10px"><button class="b on" data-ok>Got it</button></div></div>';
    var wv = box.querySelector('.w'); wv.style.position = 'relative'; wv.appendChild(ov); ov.querySelector('[data-ok]').onclick = function () { ov.remove(); };
  }

  /* ── stage definitions ─────────────────────────────────────────────────── */
  function beginStage() {
    var stg = stageName(); ST.stageT0 = performance.now(); ST.completing = false; steps(); progress(0);
    var TRI_T = { girdle: 'Cut the girdle outline (90°)', pavilion_cone: 'Preform the pavilion (50°)' };
    var TRI_R = { girdle: 'For a step cut the girdle is cut flat, one side at a time: at 90° on index 96, 32 and 64 the outline becomes a triangle.', pavilion_cone: 'A steep pass at 50° on each side roughs the pavilion into shape before the finished step facets are cut.', pavilion_facets: 'Step cuts have rows of long facets parallel to each side. Each step is cut at its own angle on the same three indexes — the lower step (the keel) is the shallowest.', crown_facets: 'Two steps on each side of the crown, steep to shallow, leaving a triangular table on top.' };
    var tri = D().tri;
    var cab = isCab();
    setText('tmlp-t', '💎 ' + (ST.s.stage + 1) + '/' + ORD().length + ' · ' + ((cab && CAB_TITLES[stg]) || (tri && TRI_T[stg]) || STAGE_TITLES[stg]) + ' · ' + esc(D().name));
    setText('tmlp-real', '📚 <b>Real world:</b> ' + ((cab && CAB_REAL[stg]) || (tri && TRI_R[stg]) || REAL[stg]));
    (STAGE[stg] || STAGE.remove)();
    coach(stg);
  }
  var W = function (n) { return Math.max(2, Math.round(n * (ST.prm.workScale || 1))); };
  var TOL = function (v) { return v * (ST.prm.tolerance || 1); };
  var STAGE = {
    extract: extract3dStage('extract', function () {
      // the real specimen (from the gem art): the crystal still growing on / in its host rock. The rock is split into
      // chunks (an outer ring and an inner ring); chip each one off at its crack to free the bare crystal underneath.
      var A = stoneArt(), cx = 260, cy = 196, S = 300, loose = A.loose, n1 = W(7), n2 = W(5), chunks = [], frags = [], dust = [], bad = 0, shake = 0, sparks = [], tool = 'chisel';
      function ring(n, r0, r1, rot) { for (var i = 0; i < n; i++) { var a0 = i / n * TAU + rot, a1 = (i + 1) / n * TAU + rot, pts = [], st = 6;
        for (var k = 0; k <= st; k++) { var a = a0 + (a1 - a0) * k / st, j = 1 + 0.06 * Math.sin(a * 7 + i); pts.push([cx + Math.cos(a) * r1 * j, cy + Math.sin(a) * r1 * 0.9 * j]); }
        for (var k2 = st; k2 >= 0; k2--) { var b = a0 + (a1 - a0) * k2 / st, j2 = 1 + 0.08 * Math.sin(b * 5 + i * 2); pts.push(r0 ? [cx + Math.cos(b) * r0 * j2, cy + Math.sin(b) * r0 * 0.9 * j2] : [cx, cy]); }
        var am = (a0 + a1) / 2, rm = (r0 + r1) / 2 || r1 * 0.45; chunks.push({ pts: pts, gone: false, hx: cx + Math.cos(am) * rm, hy: cy + Math.sin(am) * rm * 0.9, am: am, inner: !r0 }); } }
      ring(n1, 92, 168, 0.2); ring(n2, 0, 92, 0.55);
      var n = chunks.length;
      setText('tmlp-ins', loose ? 'This stone was found loose in river gravel. Tap the clumps of gravel and clay stuck to it to pick them free — don\'t strike the stone! (' + n + ' clumps)'
        : 'The crystal is still in its host rock. Tap the glowing cracks to chip the rock away — <b>outer ring first</b>, then the pieces right against the crystal. Never strike the crystal itself! (' + n + ' chips)');
      if (loose) setText('tmlp-real', '📚 <b>Real world:</b> Garnets and Montana sapphires weather out of their host rock and wash into rivers. Water tumbles them into rounded pebbles that settle in the gravel with the gold — prospectors find them in the pan or on the sluice, and only have to pick them free.');
      else setText('tmlp-real', '📚 <b>Real world:</b> ' + REAL.extract + (A.mx ? ' This one grew in <b>' + esc(A.mx) + '</b>.' : ''));
      controls([btn('🔨 Chisel', function () { tool = 'chisel'; }, 'on'), btn('⛏️ Pick (loosen)', function () { tool = 'pick'; })]);
      ST.H = {
        tap: function (p) {
          var ch = chunks.filter(function (q) { return !q.gone && Math.hypot(q.hx - p.x, q.hy - p.y) < TOL(30); })[0];
          if (ch && ch.inner && chunks.some(function (q) { return !q.gone && !q.inner; })) { shake = 3; ST.flash = { t: 40, c: '#ffd86b', m: 'Work from the outside in — clear the outer ring first' }; return; }
          if (!ch) { if (A.bareHit && A.bareHit(p.x - cx, p.y - cy, S) && !coveredAt(p)) { bad++; shake = 10; toast('⚠️ You struck the crystal!', 'error'); for (var s = 0; s < 8; s++) sparks.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 5, t: 0 }); return; }
            shake = 3; for (var d1 = 0; d1 < 5; d1++) dust.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 1.5, vy: -Math.random(), r: 3, t: 0 }); return; }
          ch.gone = true; shake = 6;
          for (var f = 0; f < 6; f++) { var q = ch.pts[(f * 3) % ch.pts.length], sz = 7 + Math.random() * 13, fp = []; for (var v = 0; v < 5; v++) { var aa = v / 5 * TAU + Math.random() * 0.5; fp.push([Math.cos(aa) * sz * (0.6 + Math.random() * 0.5), Math.sin(aa) * sz * (0.6 + Math.random() * 0.5)]); }
            frags.push({ x: (q[0] + ch.hx) / 2, y: (q[1] + ch.hy) / 2, vx: Math.cos(ch.am) * (1 + Math.random() * 3), vy: Math.sin(ch.am) * 2 - 2 - Math.random() * 3, rot: 0, vr: (Math.random() - 0.5) * 0.3, p: fp, sx: q[0], sy: q[1] }); }
          for (var d2 = 0; d2 < 14; d2++) dust.push({ x: ch.hx, y: ch.hy, vx: (Math.random() - 0.5) * 2.5, vy: -Math.random() * 1.5, r: 3 + Math.random() * 6, t: 0 });
          var done = chunks.filter(function (q) { return q.gone; }).length; progress(done / n);
          if (done === n) { ST.flash = { t: 90, c: '#7cff9b', m: 'Free! The rough crystal is out of its matrix ✓' }; complete(clamp(1 - bad * 0.22, 0, 1)); }
        },
        draw: function (c, t) {
          c.save(); if (shake > 0) { c.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.8; if (shake < 0.3) shake = 0; }
          var bg = c.createLinearGradient(0, 0, 0, 400); bg.addColorStop(0, '#1b1712'); bg.addColorStop(1, '#0d0b08'); c.fillStyle = bg; c.fillRect(0, 0, 520, 400);
          c.fillStyle = '#4a3622'; c.beginPath(); c.ellipse(260, 345, 210, 42, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.05)'; c.beginPath(); c.ellipse(240, 335, 150, 20, 0, 0, TAU); c.fill();   // leather sandbag
          // the bare crystal underneath (revealed as the rock comes off)
          if (A.bare) c.drawImage(A.bare, cx - S / 2, cy - S / 2, S, S); else drawCrystal(c, cx, cy, 1, 0.6, t, 0.35);
          // the specimen (rock + crystal) still covering wherever a chunk remains
          chunks.forEach(function (ch) { if (ch.gone) return;
            c.save(); poly(c, ch.pts); c.clip();
            if (A.spec && !loose) c.drawImage(A.spec, cx - S * 0.62, cy - S * 0.62, S * 1.24, S * 1.24); else c.drawImage(A.tex, 0, 0);
            if (A.spec && !loose) { c.globalAlpha = 0.55; c.drawImage(A.tex, 0, 0); c.globalAlpha = 1; }   // the rock grain over the picture
            var sh = c.createRadialGradient(cx - 60, cy - 70, 20, cx, cy, 190); sh.addColorStop(0, 'rgba(255,255,255,.06)'); sh.addColorStop(1, 'rgba(0,0,0,.4)'); c.fillStyle = sh; c.fillRect(0, 0, 520, 400); c.restore();
            c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 1.2; poly(c, ch.pts); c.stroke();
            var avail = !ch.inner || !chunks.some(function (q) { return !q.gone && !q.inner; });
            var gl = (avail ? 0.45 : 0.12) + Math.sin(t / 220 + ch.am * 3) * 0.25; c.strokeStyle = 'rgba(255,215,140,' + Math.max(0.05, gl) + ')'; c.lineWidth = 2; c.beginPath(); c.moveTo(ch.hx - Math.cos(ch.am) * 15, ch.hy - Math.sin(ch.am) * 15); c.lineTo(ch.hx + 3, ch.hy - 4); c.lineTo(ch.hx + Math.cos(ch.am) * 15, ch.hy + Math.sin(ch.am) * 15); c.stroke(); c.lineWidth = 1;
          });
          frags.forEach(function (f) { f.vy += 0.35; f.x += f.vx; f.y += f.vy; f.rot += f.vr; if (f.y > 350) { f.y = 350; f.vy *= -0.3; f.vx *= 0.7; f.vr *= 0.5; }
            c.save(); c.translate(f.x, f.y); c.rotate(f.rot); c.save(); poly(c, f.p); c.clip(); c.drawImage(A.tex, -f.sx, -f.sy); c.restore(); c.strokeStyle = 'rgba(0,0,0,.5)'; poly(c, f.p); c.stroke(); c.restore(); });
          frags = frags.slice(-90);
          dust.forEach(function (p) { p.t++; p.x += p.vx; p.y += p.vy; p.r += 0.25; c.fillStyle = 'rgba(190,175,150,' + Math.max(0, 0.35 - p.t / 120) + ')'; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); }); dust = dust.filter(function (p) { return p.t < 45; });
          sparks.forEach(function (p) { p.t++; p.x += p.vx; p.y += p.vy; c.fillStyle = 'rgba(255,230,160,' + (1 - p.t / 20) + ')'; c.fillRect(p.x, p.y, 2, 2); }); sparks = sparks.filter(function (p) { return p.t < 20; });
          c.restore();
          flashText(c);
          if (ST.ptr) { c.font = '30px serif'; c.fillText(tool === 'chisel' ? '🔨' : '⛏️', ST.ptr.x - 4, ST.ptr.y - 6); }
        },
      };
      function coveredAt(p) { return chunks.some(function (q) { if (q.gone) return false; c0.beginPath(); q.pts.forEach(function (v, i) { i ? c0.lineTo(v[0], v[1]) : c0.moveTo(v[0], v[1]); }); c0.closePath(); return c0.isPointInPath(p.x, p.y); }); }
      var c0 = d.createElement('canvas').getContext('2d');
    }),
    clean: extract3dStage('clean', function () {
      // the freed crystal sits in a tray of water caked in clay and iron-stained matrix: scrub it off with the brush
      var cx = 260, cy = 200, mud = d.createElement('canvas'); mud.width = 520; mud.height = 400; var mc = mud.getContext('2d');
      mc.save(); mc.translate(cx, cy); crystalPath(mc, 1.08); mc.restore(); mc.save(); mc.clip();
      // a realistic coating: wet clay with soft lumps, iron-oxide staining, embedded sand grains and a damp sheen
      var mg = mc.createLinearGradient(cx - 90, cy - 110, cx + 90, cy + 110); mg.addColorStop(0, '#8a6a43'); mg.addColorStop(0.5, '#6d5133'); mg.addColorStop(1, '#4a3622'); mc.fillStyle = mg; mc.fillRect(0, 0, 520, 400);
      for (var i = 0; i < 140; i++) { var x = cx + (Math.random() - 0.5) * 220, y = cy + (Math.random() - 0.5) * 220, r = 8 + Math.random() * 24, lg2 = mc.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
        var tone = [[150, 112, 70], [104, 76, 46], [128, 72, 38], [90, 70, 52]][i % 4]; lg2.addColorStop(0, 'rgba(' + (tone[0] + 30) + ',' + (tone[1] + 25) + ',' + (tone[2] + 20) + ',.55)'); lg2.addColorStop(0.7, 'rgba(' + tone.join(',') + ',.45)'); lg2.addColorStop(1, 'rgba(' + tone.join(',') + ',0)');
        mc.fillStyle = lg2; mc.beginPath(); mc.arc(x, y, r, 0, TAU); mc.fill(); }
      for (var q2 = 0; q2 < 26; q2++) { var ix = cx + (Math.random() - 0.5) * 180, iy = cy + (Math.random() - 0.5) * 180, ir = 10 + Math.random() * 22, ig = mc.createRadialGradient(ix, iy, 1, ix, iy, ir); ig.addColorStop(0, 'rgba(176,84,34,.55)'); ig.addColorStop(1, 'rgba(176,84,34,0)'); mc.fillStyle = ig; mc.beginPath(); mc.arc(ix, iy, ir, 0, TAU); mc.fill(); }   // iron stain
      for (var g2 = 0; g2 < 700; g2++) { var gx = cx + (Math.random() - 0.5) * 220, gy2 = cy + (Math.random() - 0.5) * 220; mc.fillStyle = ['rgba(225,215,190,.7)', 'rgba(40,32,24,.7)', 'rgba(190,160,120,.6)'][g2 % 3]; mc.fillRect(gx, gy2, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5); }   // grit
      for (var h2 = 0; h2 < 40; h2++) { var hx = cx + (Math.random() - 0.5) * 160, hy = cy + (Math.random() - 0.5) * 160; mc.fillStyle = 'rgba(255,245,220,.12)'; mc.beginPath(); mc.ellipse(hx, hy, 3 + Math.random() * 7, 1.5 + Math.random() * 2, Math.random() * 3, 0, TAU); mc.fill(); }   // wet sheen
      mc.restore();
      var scrubs = 0, cloud = 0, bubbles = [], clouds = [], drips = [], last = null;
      setText('tmlp-ins', 'Scrub the clay and iron stain off the crystal — rub back and forth with the brush. The water clouds as the dirt comes off.');
      controls([btn('🚿 Rinse', function () { for (var k = 0; k < 40; k++) drips.push({ x: 200 + Math.random() * 120, y: 40, vy: 4 + Math.random() * 3 }); cloud = Math.max(0, cloud - 0.35); })]);
      function cleared() { var data = mc.getImageData(cx - 70, cy - 90, 140, 180).data, a = 0, n = 0; for (var i = 3; i < data.length; i += 24) { n++; if (data[i] < 40) a++; } return a / n; }
      var base = cleared(), dirty = 1 - base;
      ST.H = {
        move: function (p) { if (!ST.ptr) return;
          var g = mc.createRadialGradient(p.x, p.y, 2, p.x, p.y, 18); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          mc.globalCompositeOperation = 'destination-out'; mc.fillStyle = g; mc.beginPath(); mc.arc(p.x, p.y, 18, 0, TAU); mc.fill(); mc.globalCompositeOperation = 'source-over';
          scrubs++; cloud = Math.min(1, cloud + 0.004);
          if (Math.random() < 0.6) bubbles.push({ x: p.x + (Math.random() - 0.5) * 20, y: p.y + (Math.random() - 0.5) * 14, r: 1 + Math.random() * 3, t: 0 });
          if (Math.random() < 0.3) clouds.push({ x: p.x, y: p.y + 10, r: 6, t: 0 });
          if (scrubs % 8 === 0) { var f = (cleared() - base) / Math.max(0.01, dirty); progress(f / 0.9); if (f >= 0.9) complete(0.95); } },
        draw: function (c, t) {
          var bg = c.createLinearGradient(0, 0, 0, 400); bg.addColorStop(0, '#1b1712'); bg.addColorStop(1, '#0d0b08'); c.fillStyle = bg; c.fillRect(0, 0, 520, 400);
          // plastic tray
          c.fillStyle = '#2b3a44'; c.beginPath(); c.roundRect ? c.roundRect(60, 70, 400, 280, 26) : c.rect(60, 70, 400, 280); c.fill();
          c.fillStyle = '#16232b'; c.beginPath(); c.roundRect ? c.roundRect(74, 84, 372, 252, 20) : c.rect(74, 84, 372, 252); c.fill();
          drawCrystal(c, cx, cy, 1, 0.9, t, 1);
          c.drawImage(mud, 0, 0);
          // water over everything: tinted by the mud that's come off, with moving caustics and ripples
          c.save(); c.beginPath(); c.roundRect ? c.roundRect(74, 84, 372, 252, 20) : c.rect(74, 84, 372, 252); c.clip();
          c.fillStyle = 'rgba(' + Math.round(70 + 60 * cloud) + ',' + Math.round(110 + 10 * cloud) + ',' + Math.round(140 - 70 * cloud) + ',' + (0.22 + 0.25 * cloud) + ')'; c.fillRect(74, 84, 372, 252);
          c.strokeStyle = 'rgba(200,230,255,.10)'; c.lineWidth = 2; for (var k = 0; k < 9; k++) { c.beginPath(); for (var x = 74; x <= 446; x += 12) { var y = 100 + k * 28 + Math.sin(x / 30 + t / 600 + k) * 4; x === 74 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); } c.lineWidth = 1;
          clouds.forEach(function (q) { q.t++; q.r += 0.5; c.fillStyle = 'rgba(120,85,45,' + Math.max(0, 0.25 - q.t / 260) + ')'; c.beginPath(); c.arc(q.x + Math.sin(q.t / 20) * 6, q.y + q.t * 0.15, q.r, 0, TAU); c.fill(); }); clouds = clouds.filter(function (q) { return q.t < 65; });
          bubbles.forEach(function (b) { b.t++; b.y -= 0.4; c.strokeStyle = 'rgba(235,245,255,' + Math.max(0, 0.8 - b.t / 60) + ')'; c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.stroke(); c.fillStyle = 'rgba(255,255,255,' + Math.max(0, 0.5 - b.t / 60) + ')'; c.fillRect(b.x - b.r * 0.4, b.y - b.r * 0.5, 1, 1); }); bubbles = bubbles.filter(function (b) { return b.t < 60; });
          if (ST.ptr) for (var rr = 0; rr < 2; rr++) { var ra = ((t / 8) % 40) + rr * 20; c.strokeStyle = 'rgba(220,240,255,' + (0.35 - ra / 120) + ')'; c.beginPath(); c.ellipse(ST.ptr.x, ST.ptr.y, ra, ra * 0.6, 0, 0, TAU); c.stroke(); }
          c.restore();
          drips.forEach(function (q) { q.y += q.vy; q.vy += 0.3; c.strokeStyle = 'rgba(190,225,255,.7)'; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.x, q.y - 8); c.stroke(); }); drips = drips.filter(function (q) { return q.y < 300; });
          c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 3; c.beginPath(); c.moveTo(90, 92); c.lineTo(430, 92); c.stroke(); c.lineWidth = 1;   // rim highlight
          if (ST.ptr) { c.font = '30px serif'; c.fillText('🪥', ST.ptr.x - 12, ST.ptr.y + 10); }
        },
      };
    }),
    saw: function () {
      // top view of a trim saw: the diamond blade stands up through a slot in the table (you see its edge).
      // Line the planned cut up with the blade, then push the stone slowly across it. Long crystals can be cut
      // into three stones — the pointed tip, the bar from the middle and the end piece — or just trimmed.
      var A = stoneArt(), BX = 300, BY0 = 70, BY1 = 230, LPX = 280, cuts = [], ci = 0, phase = 'plan', plan = null, fast = 0, aimErr = 0, pos = [], slurry = [], parts = [], fallen = [];
      var long = A.el >= 1.55 && !A.loose, sy0 = 300, st = { x: 0, y: sy0 }, HPX = Math.max(40, Math.min(120, LPX / Math.max(1.2, A.el || 2)));
      function layout() { var u = cuts[ci] != null ? cuts[ci] : 0.5, pt = parts.length ? partOf(u) : null; st.x = BX - LPX * u - (pt ? pt.dx : 0) - 160; st.y = sy0; }   // starts off to the left: slide it over to line the cut up
      function begin(pl) { plan = pl; cuts = pl === 'three' ? [0.1, 0.4, 0.68] : [long ? 0.1 : 0.14];
        parts = [{ u0: 0, u1: 1, dx: 0, dy: 0 }]; ci = 0; phase = 'align'; layout(); controls([]);
        setText('tmlp-ins', instr()); }
      function instr() { var nm = plan === 'three' ? ['trim the broken base off', 'cut off the end piece', 'cut off the pointed tip'][ci] : 'trim off the broken base / chipped side';
        return '✂️ Cut ' + (ci + 1) + ' of ' + cuts.length + ': ' + nm + '. ' + (phase === 'align' ? 'Drag the stone <b>left / right</b> until the red cut line sits on the blade.' : 'Now push it <b>up</b> across the blade — slowly, or it chips.'); }
      if (long) {
        setText('tmlp-ins', 'A long crystal can give more than one stone. Plan your cuts: just trim the broken base and cut one big stone, or cut it into <b>three</b> — the pointed tip (its cut face is already a table), the bar from the middle (perfect for a long step cut) and the end piece.');
        controls([btn('✂️ Trim the base — 1 stone', function () { begin('one'); }), btn('✂️✂️✂️ Three stones: tip · bar · end', function () { begin('three'); }, 'on')]);
      } else begin('one');
      setText('tmlp-real', '📚 <b>Real world:</b> A trim saw has a thin steel blade with diamonds bonded into its rim, running through oil or water coolant. Mark the cuts on the crystal first, line each mark up with the blade, then feed the stone slowly and evenly — let the blade do the work. Cutting a long quartz or tourmaline across gives two or three stones instead of one.');
      function partOf(u) { return parts.filter(function (q) { return u > q.u0 && u < q.u1; })[0]; }
      function cutX() { var u = cuts[ci], pt = partOf(u); return st.x + (pt ? pt.dx : 0) + u * LPX; }
      ST.H = {
        down: function () { pos = []; },
        move: function (p, dx, dy) {
          if (!ST.ptr || phase === 'plan' || phase === 'done') return;
          if (phase === 'align') { st.x += dx; var e = Math.abs(cutX() - BX); if (e < TOL(5) && Math.abs(dy) > 0.5 && dy < 0) { aimErr += e; phase = 'feed'; setText('tmlp-ins', instr()); } return; }
          var now = performance.now(); pos.push([now, p.y]); while (pos.length && now - pos[0][0] > 300) pos.shift();
          var spd = pos.length > 1 ? (pos[0][1] - pos[pos.length - 1][1]) / Math.max(1, pos[pos.length - 1][0] - pos[0][0]) * 1000 : 0; ST.sawSpd = spd;
          if (dy < 0) { var inBlade = st.y - HPX / 2 < BY1; st.y += inBlade ? Math.max(dy, -2.2) : dy;
            if (inBlade) { if (spd > 150 * (ST.prm.tolerance || 1)) { fast++; ST.flash = { t: 25, c: '#ff8080', m: 'Too fast — the blade is grabbing!' }; } for (var k = 0; k < 2; k++) slurry.push({ x: BX + (Math.random() - 0.5) * 6, y: Math.max(BY0, st.y - HPX / 2) + Math.random() * 10, vx: (Math.random() - 0.5) * 4, vy: -1 - Math.random() * 2, t: 0 }); } }
          var prog = clamp((BY1 - (st.y - HPX / 2)) / HPX, 0, 1); progress((ci + prog) / cuts.length);
          if (prog >= 1) { var u = cuts[ci], pt = partOf(u); if (pt) { var nw = { u0: u, u1: pt.u1, dx: pt.dx + 14, dy: 0 }; pt.u1 = u; parts.push(nw); parts.forEach(function (q) { if (q.u0 >= u) q.dx += 0; });
              if (ci === 0) { var waste = parts.filter(function (q) { return q.u0 === 0; })[0]; if (waste) { parts.splice(parts.indexOf(waste), 1); fallen.push({ u0: waste.u0, u1: waste.u1, x: st.x, y: st.y, vy: 0, r: 0 }); } } }
            ci++; ST.flash = { t: 45, c: '#7cff9b', m: 'Clean cut ✓' };
            if (ci >= cuts.length) { phase = 'done'; st.y = sy0; parts.sort(function (a, b) { return a.u0 - b.u0; }); parts.forEach(function (q, i) { q.dx = i * 22; }); return choose(); }
            phase = 'align'; layout(); setText('tmlp-ins', instr()); }
        },
        draw: function (c, t) {
          var bg = c.createLinearGradient(0, 0, 0, 400); bg.addColorStop(0, '#16130f'); bg.addColorStop(1, '#0b0a08'); c.fillStyle = bg; c.fillRect(0, 0, 520, 400);
          // the saw table (cast aluminium) with its blade slot and the coolant tank showing below
          c.fillStyle = metal(c, 0, 40, 0, 380, ALU); c.fillRect(30, 40, 460, 340); c.fillStyle = 'rgba(0,0,0,.25)'; for (var g = 0; g < 9; g++) c.fillRect(30, 56 + g * 38, 460, 1);
          c.fillStyle = '#0c1014'; c.fillRect(BX - 7, BY0 - 20, 14, BY1 - BY0 + 40);
          // the blade seen edge-on, spinning: a bright line with a blur of diamond grit
          var bl = c.createLinearGradient(BX - 3, 0, BX + 3, 0); bl.addColorStop(0, '#4a4e54'); bl.addColorStop(0.5, '#d8dde2'); bl.addColorStop(1, '#4a4e54'); c.fillStyle = bl; c.fillRect(BX - 2, BY0 - 14, 4, BY1 - BY0 + 28);
          for (var s = 0; s < 18; s++) { var yy = BY0 - 14 + ((t / 2 + s * 17) % (BY1 - BY0 + 28)); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(BX - 2.5, yy, 5, 2); }
          // blade guard (yellow) seen from above
          c.fillStyle = 'rgba(210,180,60,.85)'; c.fillRect(BX - 16, BY0 - 36, 32, 16); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(BX - 16, BY0 - 22, 32, 2);
          if (phase === 'plan' && A.horiz) { drawPiece(c, A, 0, 1, 260 - LPX / 2, 250, LPX, HPX, t); var mk = [0.1, 0.4, 0.68]; mk.forEach(function (u, i) { c.strokeStyle = i ? 'rgba(255,90,90,.85)' : 'rgba(255,200,90,.85)'; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(260 - LPX / 2 + u * LPX, 250 - HPX / 2 - 10); c.lineTo(260 - LPX / 2 + u * LPX, 250 + HPX / 2 + 10); c.stroke(); c.setLineDash([]); });
            c.fillStyle = '#ffd86b'; c.font = '700 11px system-ui'; c.textAlign = 'center'; c.fillText('end piece', 260 - LPX / 2 + 0.25 * LPX, 250 + HPX / 2 + 26); c.fillText('bar', 260 - LPX / 2 + 0.54 * LPX, 250 + HPX / 2 + 26); c.fillText('tip', 260 - LPX / 2 + 0.84 * LPX, 250 + HPX / 2 + 26); c.fillStyle = '#c8a070'; c.fillText('waste', 260 - LPX / 2 + 0.05 * LPX, 250 - HPX / 2 - 16); c.textAlign = 'left'; }
          else if (A.horiz) {
            parts.forEach(function (q) { drawPiece(c, A, q.u0, q.u1, st.x + q.dx, st.y + q.dy, LPX, HPX, t); });
            // the planned cut line and the kerf already cut
            if (phase === 'align' || phase === 'feed') { var cxp = cutX(), ok = Math.abs(cxp - BX) < TOL(5);
              c.strokeStyle = ok ? 'rgba(124,255,155,.9)' : 'rgba(255,80,80,.9)'; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(cxp, st.y - HPX / 2 - 8); c.lineTo(cxp, st.y + HPX / 2 + 8); c.stroke(); c.setLineDash([]);
              if (phase === 'feed') { var top = st.y - HPX / 2; if (top < BY1) { c.fillStyle = 'rgba(0,0,0,.7)'; c.fillRect(BX - 1.5, Math.max(top, BY0), 3, Math.min(BY1, st.y + HPX / 2) - Math.max(top, BY0)); } }
              if (phase === 'align') { c.font = '20px serif'; c.fillText(ok ? '👆' : '↔️', st.x + LPX / 2 - 10, st.y + HPX / 2 + 34); if (ok) { c.fillStyle = '#7cff9b'; c.font = '700 12px system-ui'; c.fillText('Lined up — now push it up across the blade', 140, 370); } }
              else { c.font = '20px serif'; c.fillText('⬆️', st.x + LPX / 2 - 10, st.y + HPX / 2 + 34); } }
          }
          fallen.forEach(function (f) { f.vy += 0.5; f.y += f.vy; f.r += 0.05; c.save(); c.globalAlpha = Math.max(0, 1 - f.y / 520); drawPiece(c, A, f.u0, f.u1, f.x - 20, f.y, LPX, HPX, t); c.restore(); }); fallen = fallen.filter(function (f) { return f.y < 520; });
          slurry.forEach(function (q) { q.t++; q.x += q.vx; q.y += q.vy; q.vy += 0.1; c.fillStyle = 'rgba(170,200,215,' + Math.max(0, 0.8 - q.t / 40) + ')'; c.fillRect(q.x, q.y, 2, 2); }); slurry = slurry.filter(function (q) { return q.t < 40; });
          var sp = clamp((ST.sawSpd || 0) / 240, 0, 1), lim = 150 * (ST.prm.tolerance || 1) / 240; c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(470, 60, 16, 160); c.fillStyle = 'rgba(124,255,155,.4)'; c.fillRect(470, 60 + 160 * (1 - lim), 16, 160 * lim);
          c.fillStyle = sp > lim ? '#ff6b6b' : '#7cff9b'; c.fillRect(466, 60 + 160 * (1 - sp) - 2, 24, 4); c.fillStyle = '#a99d84'; c.font = '10px system-ui'; c.textAlign = 'center'; c.fillText('FEED', 478, 52); c.textAlign = 'left';
          if (phase !== 'plan') { c.fillStyle = '#a99d84'; c.font = '12px system-ui'; c.fillText(phase === 'done' ? 'All cuts done' : 'Cut ' + Math.min(cuts.length, ci + 1) + ' of ' + cuts.length, 40, 30); }
          if (phase === 'done' && plan === 'three') { c.fillStyle = '#ffd86b'; c.font = '700 12px system-ui'; c.textAlign = 'center'; parts.forEach(function (q) { var mid = st.x + q.dx + (q.u0 + q.u1) / 2 * LPX; c.fillText(q.u0 >= 0.6 ? 'tip' : q.u0 >= 0.35 ? 'bar' : 'end piece', mid, st.y - HPX / 2 - 10); }); c.textAlign = 'left'; }
          flashText(c);
        },
      };
      function choose() {
        var score = clamp(1 - fast * 0.04 - aimErr / Math.max(1, cuts.length) * 0.02, 0, 1);
        if (plan !== 'three') { ST.piece = { u: [cuts[0], 1], kind: 'whole' }; return complete(score, null, { plan: 'one', u0: cuts[0] }); }
        setText('tmlp-ins', 'Three rough stones! Choose which one to keep cutting now — the other two go back to your rough stones to cut later.');
        var names = { end: 'End piece', bar: 'Bar (long, flat ends)', tip: 'Tip (point + flat table)' };
        controls(['tip', 'bar', 'end'].map(function (k) { return btn('💎 ' + names[k], function () { ST.piece = { u: k === 'tip' ? [0.68, 1] : k === 'bar' ? [0.4, 0.68] : [0.1, 0.4], kind: k }; complete(score, null, { plan: 'three', keep: k }); }, k === 'tip' ? 'on' : ''); }));
      }
    },
    preform: preform3dStage(function () { STAGE.preform2d(); }),
    preform2d: function () {
      // 1) shape the rough piece on the coarse grinding wheel towards the outline of the design (round, triangle, rectangle, oval);
      // 2) grind the top flat on the 600 lap — the table that gets dopped.
      var A = stoneArt(), pc = pieceU(), need = W(14), sw = 0, sinceTurn = 0, lop = 0, phase = 'shape', need2 = W(14), sw2 = 0, tilt = 0, tiltSum = 0, sparks = [];
      var outline = D().cab ? (D().oval ? 'oval' : 'round') : D().rect ? 'rect' : D().tri ? 'tri' : 'round';
      setText('tmlp-ins', 'Grind the rough piece to its <b>preform outline</b> on the coarse wheel: swipe left / right to grind, tap <b>Turn</b> every few strokes so it stays even. The green line is the ' + ({ round: 'round', oval: 'oval', rect: 'rectangle (step cut)', tri: 'triangle' })[outline] + ' you are aiming for.');
      setText('tmlp-real', '📚 <b>Real world:</b> Before dopping, the sawn rough is ground by hand on a coarse wheel into a rough version of the finished outline (the preform) — round for a brilliant, a rectangle for a step cut — then a flat table is ground on top. This saves hours of cutting on the faceting machine.');
      var turnB = btn('🔄 Turn', function () { sinceTurn = 0; lop = Math.max(0, lop - 0.5); tilt = Math.max(0, tilt - 0.6); });
      controls([turnB]);
      function target(u) { return u; }
      ST.H = {
        up: function (p, dx) { if (Math.abs(dx) < 50) return; sinceTurn++;
          if (phase === 'shape') { sw++; if (sinceTurn > Math.round(4 * (ST.prm.tolerance || 1))) lop = Math.min(1, lop + 0.25); for (var k = 0; k < 14; k++) sparks.push({ x: 260 + (Math.random() - 0.5) * 120, y: 300, vx: (Math.random() - 0.5) * 5, vy: -2 - Math.random() * 3, t: 0 }); progress(sw / need * 0.5);
            if (sw >= need) { phase = 'table'; sinceTurn = 0; ST.flash = { t: 60, c: '#7cff9b', m: 'Preform outline done ✓ — now grind the table flat' }; setText('tmlp-ins', 'Now grind the <b>table flat</b> on the 600 lap: swipe left and right, tap <b>Turn</b> every few strokes so it stays level and not wedge-shaped.'); } return; }
          sw2++; if (sinceTurn > Math.round(4 * (ST.prm.tolerance || 1))) tilt = Math.min(3, tilt + 0.5); tiltSum += tilt; progress(0.5 + sw2 / need2 * 0.5);
          if (sw2 >= need2) complete(clamp(1 - lop * 0.25 - tiltSum / need2 / 3, 0, 1)); },
        draw: function (c, t) {
          var bg = c.createLinearGradient(0, 0, 0, 400); bg.addColorStop(0, '#16130f'); bg.addColorStop(1, '#0b0a08'); c.fillStyle = bg; c.fillRect(0, 0, 520, 400);
          var ox = ST.ptr ? clamp(ST.ptr.x - 260, -110, 110) : Math.sin(t / 600) * 8;
          if (phase === 'shape') {
            // coarse wheel seen from the front: a fat grey disc spinning towards you
            c.fillStyle = '#3a3c40'; c.beginPath(); c.ellipse(260, 330, 200, 40, 0, 0, TAU); c.fill();
            var wg = c.createLinearGradient(0, 290, 0, 360); wg.addColorStop(0, '#9a9ca0'); wg.addColorStop(1, '#4a4c50'); c.fillStyle = wg; c.fillRect(60, 300, 400, 30); c.fillStyle = 'rgba(255,255,255,.12)'; for (var s2 = 0; s2 < 12; s2++) c.fillRect(60 + ((t / 3 + s2 * 34) % 400), 300, 3, 30);
            var f = clamp(sw / need, 0, 1); drawPreformTop(c, A, pc, 260 + ox, 190, 150, f, outline, lop, t);
            sparks.forEach(function (q) { q.t++; q.x += q.vx; q.y += q.vy; q.vy += 0.25; c.fillStyle = 'rgba(200,215,225,' + Math.max(0, 0.8 - q.t / 30) + ')'; c.fillRect(q.x, q.y, 2, 2); }); sparks = sparks.filter(function (q) { return q.t < 30; });
            c.fillStyle = lop > 0.5 ? '#ff9a9a' : '#a99d84'; c.font = '12px system-ui'; c.fillText(lop > 0.5 ? 'Lopsided — turn the stone!' : 'Grinding evenly', 16, 24);
          } else {
            drawLap(c, 260, 300, 600, true, t);
            c.save(); c.translate(260 + ox, 238); c.rotate(tilt * 0.05);
            drawPreformSide(c, A, pc, 0, 0, 170, clamp(sw2 / need2, 0, 1), outline, t); c.restore();
            c.font = '26px serif'; c.fillText('✋', 260 + ox - 14, 190);
            c.fillStyle = tilt > 1.5 ? '#ff9a9a' : '#a99d84'; c.font = '12px system-ui'; c.fillText(tilt > 1.5 ? 'Grinding a wedge — turn the stone!' : 'Table flat & level', 16, 24);
            drawPreformTop(c, A, pc, 440, 70, 70, 1, outline, lop, t, clamp(sw2 / need2, 0, 1));
          }
          flashText(c);
        },
      };
    },
    dop: function () {
      // the real dopping routine: mark the centre of the table, put a drop of wax (or glue) on the dop, seat the stone
      // dead-centre and hold it square, let it set on the peg board, then build up a second collar of wax/glue and let that set too.
      var A = stoneArt(), pc = pieceU(), outline = D().cab ? (D().oval ? 'oval' : 'round') : D().rect ? 'rect' : D().tri ? 'tri' : 'round';
      var phase = 'mark', mark = null, kind = null, amt = 0, heat = 0, sx = 0, tiltA = 0, hold = 0, errSum = 0, nErr = 0, cure = 0, coats = 0, collar = [], score = { mark: 1, amt: 1, seat: 1 };
      var cx = 260, cy = 180, R = 92, holdNeed = 2.2 / (ST.prm.speed || 1), cureNeed = [6, 4][0] / (ST.prm.speed || 1);
      setText('tmlp-real', '📚 <b>Real world:</b> Find the centre of the table and mark it with a fine pen. Warm the dop and put a dab of dop wax (or a drop of epoxy / CA glue) on its tip, press the stone on with the mark dead-centre and the table square to the dop, and let it set — on the peg board for wax, or until the glue cures. Then build a second collar of wax or glue around the joint and let that set too, so the stone can\'t shift while it\'s being cut.');
      function step() {
        if (phase === 'mark') { setText('tmlp-ins', '🖊️ <b>Mark the centre</b> of the table — tap exactly where the middle of the stone is.'); controls([]); }
        if (phase === 'adhesive') { setText('tmlp-ins', 'Choose what holds the stone on the dop.'); controls([btn('🕯️ Dop wax (heat on the spirit lamp)', function () { kind = 'wax'; phase = 'apply'; step(); }, 'on'), btn('🧴 Epoxy / CA glue', function () { kind = 'glue'; phase = 'apply'; step(); })]); }
        if (phase === 'apply') { setText('tmlp-ins', kind === 'wax' ? '🔥 <b>Hold</b> the heat button to warm the dop wax on the lamp until it softens and glistens — stop in the green band (too hot and it smokes and runs).' : '🧴 <b>Hold</b> the button to squeeze a drop of glue onto the dop tip — stop in the green band (too little won\'t hold, too much floods the table).');
          var hb = btn(kind === 'wax' ? '🔥 Hold to heat' : '🧴 Hold to squeeze', function () {}, 'on'); hb.onpointerdown = function () { ST.applying = true; }; hb.onpointerup = hb.onpointerleave = hb.onpointercancel = function () { if (!ST.applying) return; ST.applying = false; var v = kind === 'wax' ? heat : amt; if (v < 0.45) { toast(kind === 'wax' ? 'Not soft enough yet — keep heating' : 'Too little glue — squeeze a bit more', 'error'); return; } score.amt = v > 0.78 ? clamp(1 - (v - 0.78) * 3, 0.3, 1) : 1; phase = 'seat'; sx = 70 + Math.random() * 30; tiltA = 0.18; step(); };
          controls([hb]); }
        if (phase === 'seat') { setText('tmlp-ins', '🎯 <b>Seat the stone:</b> drag it so the centre mark sits right on the dop, keep the table square (use ⟲ ⟳ to level it), then <b>Press & hold</b> while it sets.');
          var pb = btn('✋ Press & hold', function () {}, 'on'); pb.onpointerdown = function () { ST.pressing = true; }; pb.onpointerup = pb.onpointerleave = pb.onpointercancel = function () { ST.pressing = false; };
          controls([btn('⟲', function () { tiltA -= 0.05; }), btn('⟳', function () { tiltA += 0.05; }), pb]); }
        if (phase === 'cure') { setText('tmlp-ins', '🪵 The dop stands in the <b>peg board</b> while the ' + (kind === 'wax' ? 'wax cools and hardens' : 'glue cures') + (coats ? ' — second collar' : '') + '…'); controls([]); }
        if (phase === 'collar') { setText('tmlp-ins', (kind === 'wax' ? '🕯️' : '🧴') + ' Build a <b>second collar</b> of ' + (kind === 'wax' ? 'wax' : 'glue') + ' around the joint: tap all the way round where the stone meets the dop (' + collar.length + '/6).'); controls([]); }
      }
      step();
      ST.H = {
        tap: function (p) {
          if (phase === 'mark') { mark = { x: p.x, y: p.y }; var e = Math.hypot(p.x - cx, p.y - cy); score.mark = clamp(1 - e / TOL(30), 0, 1); ST.flash = { t: 50, c: e < TOL(10) ? '#7cff9b' : '#ffd86b', m: e < TOL(10) ? 'Dead centre ✓' : 'A little off centre (' + Math.round(e) + ' px)' }; phase = 'adhesive'; setTimeout(step, 500); return; }
          if (phase === 'collar') { var a = Math.atan2(p.y - 250, p.x - 260), d0 = Math.abs(Math.hypot((p.x - 260) / 1.6, p.y - 250) - 26); if (d0 > TOL(22)) { toast('Tap right where the stone meets the dop', 'error'); return; }
            if (collar.some(function (q) { return Math.abs(((q - a + Math.PI * 3) % TAU) - Math.PI) < 0.45; })) return; collar.push(a);
            if (collar.length >= 6) { phase = 'cure'; cure = 0; coats = 1; step(); } else step(); }
        },
        move: function (p, dx) { if (phase === 'seat' && ST.ptr && !ST.pressing) sx += dx; },
        draw: function (c, t, dt) {
          var bg = c.createLinearGradient(0, 0, 0, 400); bg.addColorStop(0, '#16130f'); bg.addColorStop(1, '#0b0a08'); c.fillStyle = bg; c.fillRect(0, 0, 520, 400);
          c.fillStyle = '#3b2a1c'; c.fillRect(0, 352, 520, 48);   // bench
          if (phase === 'mark' || phase === 'adhesive') {   // the stone table-up under a loupe light
            drawPreformTop(c, A, pc, cx, cy, R * 2, 1, outline, 0, t, 1);
            c.strokeStyle = 'rgba(255,255,255,.15)'; c.beginPath(); c.arc(cx, cy, R * 1.12, 0, TAU); c.stroke();
            if (mark) { c.fillStyle = '#16181c'; c.beginPath(); c.arc(mark.x, mark.y, 3, 0, TAU); c.fill(); c.strokeStyle = '#ff5a5a'; c.beginPath(); c.moveTo(mark.x - 8, mark.y); c.lineTo(mark.x + 8, mark.y); c.moveTo(mark.x, mark.y - 8); c.lineTo(mark.x, mark.y + 8); c.stroke(); }
            if (ST.ptr && phase === 'mark') { c.font = '26px serif'; c.fillText('🖊️', ST.ptr.x - 2, ST.ptr.y - 4); }
          } else {
            // side view: the dop stick standing in its holder, the stone above it
            var dopX = 260, dopTop = 250;
            if (phase === 'cure' || phase === 'collar') {   // in the peg board
              c.fillStyle = '#6a4a2a'; c.fillRect(150, 300, 220, 52); for (var hI = 0; hI < 6; hI++) { c.fillStyle = '#2a1a0c'; c.beginPath(); c.ellipse(170 + hI * 36, 304, 6, 2.5, 0, 0, TAU); c.fill(); }
              for (var o2 = 0; o2 < 3; o2++) { var px = 170 + [0, 2, 4][o2] * 36; if (px === 242) continue; rod(c, px, 300, px, 262, 6, BRASS); c.fillStyle = '#7a1f17'; c.beginPath(); c.ellipse(px, 258, 7, 4, 0, 0, TAU); c.fill(); }   // other stones on the board
            } else { c.fillStyle = metal(c, 230, 0, 290, 0, STEEL); c.fillRect(230, 300, 60, 52); }
            rod(c, dopX, 340, dopX, dopTop, 10, BRASS);
            // adhesive on the dop tip
            var blobR = kind === 'wax' ? 9 + 7 * Math.min(1, heat) : 4 + 9 * Math.min(1, amt);
            c.fillStyle = kind === 'wax' ? (heat > 0.85 ? '#a8261a' : '#7a1f17') : 'rgba(225,235,240,.75)'; c.beginPath(); c.ellipse(dopX, dopTop - 2, blobR, blobR * 0.55, 0, 0, TAU); c.fill();
            if (kind === 'wax' && phase === 'apply') {   // the spirit lamp under the dop tip
              c.fillStyle = 'rgba(180,200,230,.25)'; c.fillRect(220, 330, 80, 22); var fl = 0.7 + Math.sin(t / 60) * 0.15 + (ST.applying ? 0.4 : 0);
              var fg = c.createRadialGradient(dopX, 300, 2, dopX, 290, 30 * fl); fg.addColorStop(0, 'rgba(160,200,255,.9)'); fg.addColorStop(0.5, 'rgba(255,200,90,.6)'); fg.addColorStop(1, 'rgba(255,140,40,0)'); c.fillStyle = fg; c.beginPath(); c.ellipse(dopX, 300, 12 * fl, 32 * fl, 0, 0, TAU); c.fill();
              if (heat > 0.85) for (var sm = 0; sm < 3; sm++) { c.fillStyle = 'rgba(200,200,200,' + (0.2 * (heat - 0.85) * 6) + ')'; c.beginPath(); c.arc(dopX + Math.sin(t / 200 + sm) * 10, dopTop - 20 - ((t / 20 + sm * 15) % 50), 6, 0, TAU); c.fill(); } }
            if (kind === 'glue' && phase === 'apply' && ST.applying) { c.fillStyle = '#e8e8e0'; c.fillRect(dopX - 5, dopTop - 70, 10, 40); c.fillStyle = '#ff5050'; c.fillRect(dopX - 3, dopTop - 30, 6, 10); }
            if (phase === 'apply') { if (ST.applying) { if (kind === 'wax') heat = Math.min(1.2, heat + dt * 0.45); else amt = Math.min(1.2, amt + dt * 0.5); }
              var v = kind === 'wax' ? heat : amt; c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(470, 60, 16, 200); c.fillStyle = 'rgba(124,255,155,.4)'; c.fillRect(470, 60 + 200 * (1 - 0.78), 16, 200 * 0.33); c.fillStyle = v > 0.78 ? '#ff6b6b' : v > 0.45 ? '#7cff9b' : '#9fd0ff'; c.fillRect(466, 60 + 200 * (1 - Math.min(1, v)) - 2, 24, 4);
              c.fillStyle = '#a99d84'; c.font = '10px system-ui'; c.textAlign = 'center'; c.fillText(kind === 'wax' ? 'WAX' : 'GLUE', 478, 52); c.textAlign = 'left'; }
            // the stone: side view of the preform, table down onto the dop
            var stoneY = phase === 'seat' ? dopTop - 34 - (ST.pressing ? 0 : 12) : dopTop - 30, stoneX = phase === 'seat' ? dopX + sx : dopX;
            if (phase !== 'apply') { c.save(); c.translate(stoneX, stoneY); c.rotate(phase === 'seat' ? tiltA : 0); c.scale(1, -1); drawPreformSide(c, A, pc, 0, 0, 120, 1, outline, t); c.restore();
              if (mark && phase === 'seat') { c.fillStyle = '#ff5a5a'; c.fillRect(stoneX - 1, stoneY + 12, 2, 6); } }
            if (phase === 'seat') { if (!ST.pressing) sx += Math.sin(t / 700) * 0.15;
              var e = Math.abs(sx) + Math.abs(tiltA) * 60; c.strokeStyle = e < TOL(6) ? 'rgba(124,255,155,.8)' : 'rgba(255,215,107,.6)'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(dopX, 60); c.lineTo(dopX, dopTop); c.stroke(); c.setLineDash([]);
              if (ST.pressing) { sx += (Math.random() - 0.5) * 0.8; errSum += e; nErr++; hold += dt; progress(0.35 + 0.25 * hold / holdNeed); if (hold >= holdNeed) { score.seat = clamp(1 - (errSum / nErr) / TOL(18), 0, 1); phase = 'cure'; cure = 0; step(); } }
              c.font = '24px serif'; c.fillText('✋', stoneX - 12, stoneY - 40); }
            if (phase === 'collar' || coats) { collar.forEach(function (a) { c.fillStyle = kind === 'wax' ? '#8a261a' : 'rgba(230,240,245,.8)'; c.beginPath(); c.ellipse(dopX + Math.cos(a) * 18, dopTop - 6 + Math.sin(a) * 4, 7, 4, 0, 0, TAU); c.fill(); }); }
            if (phase === 'collar') { c.strokeStyle = 'rgba(255,215,107,.35)'; c.beginPath(); c.ellipse(dopX, dopTop - 6, 30, 8, 0, 0, TAU); c.stroke(); }
            if (phase === 'cure') { cure += dt; var need = coats ? cureNeed * 0.7 : cureNeed; progress(coats ? 0.85 + 0.15 * cure / need : 0.6 + 0.2 * cure / need);
              c.fillStyle = '#a99d84'; c.font = '12px system-ui'; c.fillText((kind === 'wax' ? '❄️ Wax cooling' : '⏳ Glue curing') + ' — ' + Math.max(0, Math.ceil(need - cure)) + ' s', 16, 24);
              c.strokeStyle = '#7cff9b'; c.lineWidth = 4; c.beginPath(); c.arc(80, 90, 26, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, cure / need)); c.stroke(); c.lineWidth = 1;
              if (cure >= need) { if (!coats) { phase = 'collar'; step(); } else { phase = 'done'; complete(clamp(score.mark * 0.35 + score.amt * 0.2 + score.seat * 0.45, 0, 1)); } } }
          }
          if (phase === 'mark' || phase === 'adhesive') progress(phase === 'mark' ? 0 : 0.1);
          flashText(c);
        },
      };
    },
    setup: function () {
      var st = { lap: false, mount: false, angle: false, pos: false, lower: false, wheel: false, drip: false }, wrong = 0;
      ST.m.mast = 1; ST.m.angle = 45; ST.m.mastX = 120;
      function check() {
        st.angle = Math.abs(ST.m.angle - 90) <= 0.5; st.pos = st.angle && !rig().collide && rig().onLap;
        progress(Object.values(st).filter(Boolean).length / 7);
        setText('tmlp-ins', ['1. Fit the 600 cutting lap', '2. Mount the dop in the quill', '3. Set the quill to 90°', '4. Slide the mast LEFT until the quill clears the splash pan', '5. Lower to the stop', '6. Wheel on', '7. Open the drip'].map(function (t, i) { return t + (st[['lap', 'mount', 'angle', 'pos', 'lower', 'wheel', 'drip'][i]] ? ' ✅' : ''); }).join('<br>'));
        if (Object.values(st).every(Boolean)) complete(clamp(1 - wrong * 0.15, 0, 1));
      }
      var laps = d.createElement('div'); laps.className = 'row'; [600, 1200, 3000, 'polish'].forEach(function (g) { laps.appendChild(btn(g === 'polish' ? 'Polish' : g, function () { if (g !== 600) { wrong++; toast('Too fine to shape a stone — cutting starts on the coarse 600 lap', 'error'); return; } ST.m.lap = 600; st.lap = true; check(); })); });
      controls([laps, btn('🔩 Mount dop', function () { ST.m.mounted = true; st.mount = true; check(); }), angleSlider(90, check), mastSlider(check),
        btn('⬇ Lower to stop', function () { if (!ST.m.mounted) { toast('Mount the dop first', 'error'); return; } if (lowerToStop()) { st.lower = true; check(); } else wrong++; }),
        btn('⚡ Wheel', function () { if (!ST.m.lap) { wrong++; toast('Fit a lap first', 'error'); return; } ST.m.wheel = !ST.m.wheel; this.classList.toggle('on', ST.m.wheel); st.wheel = ST.m.wheel; check(); }),
        knob('Drip valve', function (dd) { if (dd > 0 && !st.drip) { ST.m.drip = true; st.drip = true; check(); } })]);
      check();
      ST.H = { draw: function (c, t) { drawMachine(c, t); } };
    },
    girdle: strokeStage({ kind: 'girdle', title: 'Girdle', angle: 90, strokes: 8, spin: true, ins: 'Swipe LEFT/RIGHT across the wheel — each stroke turns the stone a little. Keep the pressure needle in the green.' }),
    pavilion_cone: strokeStage({ kind: 'cone', title: 'Pavilion cone', angle: 42, strokes: 8, spin: true, ins: 'Set 42°, slide the mast toward the wheel, lower to the stop, then swipe to grind the cone until its side lies flat on the lap.' }),
    pavilion_facets: facet3dStage('pavilion', strokeStage({ kind: 'pav', facets: true })),
    cab_dome: strokeStage({ kind: 'dome', passes: [[75, 3, 600], [60, 3, 600], [45, 3, 600], [30, 3, 600], [15, 2, 600]].map(function (q) { return { label: 'Dome ring at ' + q[0] + '°', angle: q[0], strokes: q[1], lap: q[2] }; }), spin: true }),
    cab_sand: strokeStage({ kind: 'cab', spin: true, passes: [[1200, false], [3000, true]].reduce(function (a, g) { return a.concat([70, 50, 30].map(function (an) { return { label: (g[0]) + ' grit — ring at ' + an + '°', angle: an, strokes: 2, lap: g[0], polish: g[1] }; })); }, []), sandTo: 0.6 }),
    cab_polish: strokeStage({ kind: 'cab', spin: true, passes: [70, 50, 30, 12].map(function (an) { return { label: 'Polish ring at ' + an + '°', angle: an, strokes: 2, lap: 'polish', polish: true }; }), sandFrom: 0.6 }),
    pavilion_polish: facet3dStage('pavilion', strokeStage({ kind: 'pav', polish: true }), 'polish'),
    transfer: function () {
      // the transfer jig stands upright: the first dop holds the stone from below (table down),
      // the second dop slides down the V-block from above onto the pavilion point
      var off = -70, phase = 'align', hold = 0, errSum = 0, n = 0;
      setText('tmlp-ins', 'Drag the top dop DOWN the transfer jig until it seats on the pavilion point, press "Heat & join", then hold steady while the wax sets.');
      var joinB = btn('🔥 Heat & join', function () { if (Math.abs(off) > TOL(6)) { toast('Seat the dop on the point first', 'error'); return; } phase = 'hold'; joinB.disabled = true; });
      controls([joinB]);
      ST.H = { move: function (p, dx, dy) { if (ST.ptr && phase === 'align') off = clamp(off + dy * 0.6, -90, 20); },
        draw: function (c, t, dt) {
          if (phase === 'hold') { off += (Math.random() - 0.5) * 1.4; errSum += Math.abs(off); n++; hold += dt; progress(hold / 2); if (hold >= 2) { phase = 'done'; ST.side = 'crown'; complete(clamp(1 - (errSum / n) / TOL(10), 0, 1)); } }
          var cx = 260, gy = 230;
          c.fillStyle = '#3d3a36'; c.fillRect(cx - 70, 370, 140, 16); c.fillRect(cx + 40, 40, 16, 340);          // base + upright V-block
          c.fillStyle = '#555'; c.fillRect(cx + 30, 40, 10, 340);
          c.fillStyle = metal(c, cx - 5, 0, cx + 5, 0, BRASS); c.fillRect(cx - 5, gy + 18, 10, 150); c.fillStyle = '#7a1f17'; c.fillRect(cx - 9, gy + 14, 18, 6);   // first dop (below, on the table)
          // stone upright: table down on the dop, pavilion point up
          var R = 22, tp = Math.tan(42 * Math.PI / 180) * R;
          // profile top→point→bottom, as the facet renderer expects (one side, then the other reversed)
          var side1 = [[cx - R * 0.62, gy + 14], [cx - R, gy + 4], [cx - R, gy], [cx - 0.01, gy - tp]], side2 = [[cx + R * 0.62, gy + 14], [cx + R, gy + 4], [cx + R, gy], [cx + 0.01, gy - tp]];
          stoneFill(c, side1.concat(side2.slice().reverse()), ST.polish.pav || 0, 0, 0, 0, 0);
          var topY = gy - tp + off;
          c.fillStyle = metal(c, cx - 5, 0, cx + 5, 0, BRASS); c.fillRect(cx - 5, 40, 10, topY - 40 - 14);           // second dop rod, from above
          // cone dop: a brass cup with a conical hollow that the pavilion point seats into
          c.fillStyle = metal(c, cx - 15, 0, cx + 15, 0, BRASS); c.beginPath(); c.moveTo(cx - 6, topY - 16); c.lineTo(cx + 6, topY - 16); c.lineTo(cx + 15, topY + 7); c.lineTo(cx - 15, topY + 7); c.closePath(); c.fill(); c.strokeStyle = 'rgba(60,40,5,.7)'; c.stroke();
          c.fillStyle = 'rgba(30,20,5,.85)'; c.beginPath(); c.moveTo(cx - 12, topY + 7); c.lineTo(cx, topY - 4); c.lineTo(cx + 12, topY + 7); c.closePath(); c.fill();   // the cone hollow
          c.fillStyle = 'rgba(255,240,190,.35)'; c.fillRect(cx - 4, topY - 15, 2, 20);
          if (phase !== 'align') { c.fillStyle = 'rgba(122,31,23,.85)'; c.beginPath(); c.moveTo(cx - 15, topY + 7); c.quadraticCurveTo(cx, topY + 14, cx + 15, topY + 7); c.lineTo(cx + 11, topY + 3); c.lineTo(cx - 11, topY + 3); c.closePath(); c.fill(); }   // wax fillet
          c.strokeStyle = Math.abs(off) <= TOL(6) ? '#7cff9b' : '#ffd86b'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(cx - 40, gy - tp); c.lineTo(cx + 30, gy - tp); c.stroke(); c.setLineDash([]);
          c.fillStyle = '#a99d84'; c.font = '12px system-ui'; c.fillText('Transfer jig (upright) — drag the cone dop down onto the pavilion point', 16, 24);
        } };
    },
    crown_facets: facet3dStage('crown', strokeStage({ kind: 'crn', facets: true })),
    crown_polish: facet3dStage('crown', strokeStage({ kind: 'crn', polish: true }), 'polish'),
    table: facet3dStage('table', strokeStage({ kind: 'table', title: 'Table (90° quill + 90° dop adapter = 0°)', angle: 90, adapter: true, strokes: 6, tablePolish: true }), 'cut'),
    appraise: appraiseStage('appraise'),
    orient: appraiseStage('orient'),
    remove: function () {
      var heat = 0;
      setText('tmlp-ins', 'Press and hold to warm the dop wax until the gem lets go.');
      controls([]);
      ST.H = { draw: function (c, t, dt) { if (ST.ptr) heat += dt; progress(heat / 2.2); if (heat >= 2.2 && !ST.completing) complete(1);
        c.fillStyle = metal(c, 250, 0, 270, 0, BRASS); c.fillRect(250, 220, 20, 150); c.fillStyle = '#7a1f17'; c.fillRect(244, 210, 32, 14); drawGemTop(c, 260, 160 - Math.max(0, heat - 2) * 40, 54, 1, t, true);
        if (ST.ptr) { c.font = '30px serif'; c.fillText('🔥', 246, 260); } } };
    },
  };
  /* One mechanic for every cutting step: set the angle, place the mast, lower to the stop,
     sweep the stone across the lap (finger height = pressure), RAISE when the facet meets —
     the index then turns to the next facet — and lower again. */
  /* (Ryan 2026-10-20) the facets are cut on the 3D bench (tm-facet3d.js): watch each facet grow and meet its
     neighbours; swipe to grind, lift in the green sweet spot, over-cut and the whole tier has to be re-cut.
     Falls back to the 2D bench if 3D can't start on this device. */
  /* (Ryan 2026-10-20) extract & clean in 3D (tm-extract3d.js): chisel real rock chunks off with a timed strike meter,
     then scrub the crust off the crystal. Falls back to the 2D screens. */
  function extract3dStage(mode, fallback) {
    return function () {
      var cv = ST.cv, host = d.createElement('div'), started = false;
      host.style.cssText = 'width:100%;max-width:640px;margin:0 auto;height:min(62vh,560px);min-height:320px;border-radius:12px;overflow:hidden';
      cv.style.display = 'none'; cv.parentNode.insertBefore(host, cv); ST.H = { draw: function () {} };
      setText('tmlp-ins', mode === 'clean' ? 'Scrub the clay and iron crust off the crystal with the brush — drag over it. Turn it to reach the back.'
        : (isLoose() ? 'Pick the gravel and clay off the stone: ' : 'Chisel the host rock away, outer pieces first: ') + '<b>press &amp; hold</b> on a piece and <b>release in the green</b>. Too hard next to the crystal and it chips.');
      controls([btn('↩️ Use the classic 2D bench', function () { if (started && !confirm('Switch to the 2D bench? This step restarts there.')) return; host.remove(); cv.style.display = ''; fallback(); })]);
      var e = w.TMGemData && w.TMGemData.get(ST.s.rough.specId), hard = e && e.H ? parseFloat(String(e.H).replace(/[^0-9.].*$/, '')) : 7, A = null; try { A = stoneArt(); } catch (_) {}
      var go = function () {
        started = true;
        var CX = crystalOf() || {}; w.TMExtract3D.play(host, { mode: mode, color: gemHex(), habit: CX.habit || habit3d(), striation: CX.striation, host: CX.host, cluster: CX.cluster, zone: CX.zone, opaque: CX.opaque, loose: isLoose() || CX.loose, matrix: (A && A.mxCol) || null, hardness: isFinite(hard) ? hard : 7, tolerance: ST.prm.tolerance || 1, seed: (ST.s.id || '').length }).then(function (r) {
          if (!ST) return; host.remove(); cv.style.display = ''; complete(r.score, null, { chips: r.chips || 0 });
        }).catch(function (err) { if (!ST) return; toast('3D bench unavailable (' + ((err && err.message) || err) + ') — using the 2D screen', 'error'); host.remove(); cv.style.display = ''; fallback(); });
      };
      var need = [];
      if (!w.TMFacet3D) need.push('./tm-facet3d.js?v=' + (w.CFG_BUILD || Date.now()));   // shares its lighting studio
      if (!w.TMExtract3D) need.push('./tm-extract3d.js?v=' + (w.CFG_BUILD || Date.now()));
      if (!w.TMCrystal) need.push('./tm-crystal.js?v=' + (w.CFG_BUILD || Date.now()));
      (function next() { if (!need.length) return go(); var sc = d.createElement('script'); sc.src = need.shift(); sc.onload = next; sc.onerror = function () { host.remove(); cv.style.display = ''; fallback(); }; d.head.appendChild(sc); })();
    };
  }
  /* (Ryan 2026-10-21) 🔎 the appraiser's bench (tm-appraise.js): the brass loupe over the rough, then orienting the cut */
  function appraiseStage(mode) {
    return function () {
      var cv = ST.cv, host = d.createElement('div');
      host.style.cssText = 'width:100%;max-width:680px;margin:0 auto';
      cv.style.display = 'none'; cv.parentNode.insertBefore(host, cv); ST.H = { draw: function () {} }; controls([]);
      setText('tmlp-ins', mode === 'orient' ? 'Place the finished stone inside the crystal: keep the <b style="color:#7cff9b">table</b> at least <b>5°</b> off the <b style="color:#ffd86b">cleavage</b> and slide the fractures into the waste.'
        : 'Sweep the <b>brass loupe</b> over the whole stone. Hold it over anything that catches the light to log it — fractures, inclusions, cleavage. Examine at least 75%, then write the report.');
      var A = null; try { A = stoneArt(); } catch (_) {}
      var feats = ST.s.features || {};
      var go = function () {
        var o = { img: A && A.bare, color: gemHex(), features: feats, seed: ST.s.id };
        (mode === 'orient' ? w.TMAppraise.orient(host, o) : w.TMAppraise.appraise(host, o)).then(function (r) {
          if (!ST) return; host.remove(); cv.style.display = '';
          complete(mode === 'orient' ? 1 : 0.9, null, r);
        });
      };
      if (w.TMAppraise) go();
      else { var sc = d.createElement('script'); sc.src = './tm-appraise.js?v=' + (w.CFG_BUILD || Date.now()); sc.onload = go; sc.onerror = function () { host.remove(); cv.style.display = ''; toast('Could not load the appraiser\'s bench', 'error'); }; d.head.appendChild(sc); }
    };
  }
  /* (Ryan 2026-10-21) 🪨 the preform in 3D (tm-preform3d.js): the outline is scribed on the sawn rough; press each face onto the
     coarse lap and grind it down to the scribed line — the stone sinks as it grinds; overshoot and the stone (and its value) is smaller */
  function preform3dStage(fallback) {
    return function () {
      var cv = ST.cv, host = d.createElement('div'), started = false, DZ = D();
      host.style.cssText = 'width:100%;max-width:640px;margin:0 auto;height:min(62vh,560px);min-height:320px;border-radius:12px;overflow:hidden';
      cv.style.display = 'none'; cv.parentNode.insertBefore(host, cv); ST.H = { draw: function () {} };
      var outline = DZ.cab ? 'cab' : DZ.rect ? 'rect' : DZ.tri ? 'tri' : 'round';
      setText('tmlp-ins', 'The preform outline is scribed on the rough (the <b style="color:#e8eef6">silver line</b>). <b>Press &amp; hold</b> to press each face onto the coarse lap — it grinds and the stone sinks — and <b>release on the line</b>. Pressure builds the longer you hold: ease off near the line. Past it, you lose weight (and value).');
      setText('tmlp-real', '📚 <b>Real world:</b> ' + (DZ.cab ? CAB_REAL.preform : REAL.preform) + ' Cutters scribe the outline with an aluminium pencil and grind to it on a 180–260 grit wheel or lap with plenty of water. Every bit ground past the line is weight the finished stone will not have.');
      controls([btn('↩️ Use the classic 2D bench', function () { if (started && !confirm('Switch to the 2D bench? This step restarts there.')) return; host.remove(); cv.style.display = ''; fallback(); })]);
      var e = w.TMGemData && w.TMGemData.get(ST.s.rough.specId), hard = e && e.H ? parseFloat(String(e.H).replace(/[^0-9.].*$/, '')) : 7;
      var go = function () { started = true;
        w.TMPreform3D.play(host, { color: gemHex(), outline: outline, hardness: isFinite(hard) ? hard : 7, tolerance: ST.prm.tolerance || 1, heatSens: ST.s.features ? ST.s.features.heat : 0.4, seed: (ST.s.id || '').length + 3 }).then(function (r) {
          if (!ST) return; host.remove(); cv.style.display = '';
          complete(r.score, null, { retention: r.retention, heat: r.heat || null, onLine: r.onLine, faces: (r.faces || []).length });
        }).catch(function (err) { if (!ST) return; toast('3D bench unavailable (' + ((err && err.message) || err) + ') — using the 2D screen', 'error'); host.remove(); cv.style.display = ''; fallback(); });
      };
      var need = []; if (!w.TMFacet3D) need.push('./tm-facet3d.js?v=' + (w.CFG_BUILD || Date.now())); if (!w.TMPreform3D) need.push('./tm-preform3d.js?v=' + (w.CFG_BUILD || Date.now()));
      (function next() { if (!need.length) return go(); var sc = d.createElement('script'); sc.src = need.shift(); sc.onload = next; sc.onerror = function () { host.remove(); cv.style.display = ''; fallback(); }; d.head.appendChild(sc); })();
    };
  }
  function facet3dStage(phase, fallback, mode) {
    return function () {
      var DZ = D(), cv = ST.cv, host = d.createElement('div'), started = false;
      host.style.cssText = 'width:100%;max-width:640px;margin:0 auto;height:min(62vh,560px);min-height:320px;border-radius:12px;overflow:hidden';
      cv.style.display = 'none'; cv.parentNode.insertBefore(host, cv);
      ST.H = { draw: function () {} };
      var PL = mode === 'polish', nm = phase === 'table' ? 'Table' : phase === 'crown' ? 'Crown' : 'Pavilion';
      setText('tmlp-ins', PL ? nm + ' polish — <b>swipe ↔ on the polish lap</b>: each frosted facet turns satin, then mirror-bright. Lift in the <b style="color:#7cff9b">green</b>; past it the edges round off.'
        : phase === 'table' ? 'Table — cut the big top facet flat at 0° (90° quill + 90° adapter). <b>Swipe ↔</b>, lift in the <b style="color:#7cff9b">green</b>.'
        : nm + ' facets — each facet takes <b>three passes</b> (coarse, fine, meet). Tap or press <b>Space</b> when the brass gauge\'s needle is in the <b style="color:#7cff9b">green</b>. Amber on the right grinds away weight; red gouges the facet and the tier must be re-cut. Higher levels sweep faster; small facets are quicker still.');
      controls([btn('↩️ Use the classic 2D bench', function () { if (started && !confirm('Switch to the 2D bench? This stage restarts there.')) return; host.remove(); cv.style.display = ''; fallback(); })]);
      var gird = null;
      if (DZ.tri) gird = [96, 32, 64].map(function (i) { return { idx: i, dist: 0.5 }; });
      else if (DZ.rect) gird = [96, 24, 48, 72].map(function (i) { return { idx: i, dist: 0.72 }; }).concat([12, 36, 60, 84].map(function (i) { return { idx: i, dist: 0.93 }; }));
      var e = w.TMGemData && w.TMGemData.get(ST.s.rough.specId), hard = e && e.H ? parseFloat(String(e.H).replace(/[^0-9.].*$/, '')) : 7;
      var go = function () {
        started = true;
        var G0 = ST.s.geom || {};
        w.TMFacet3D.play(host, { phase: phase, mode: PL ? 'polish' : 'cut', tiers: phase === 'crown' ? DZ.crn : DZ.pav, pavTiers: DZ.pav, pavTargets: G0.pavilion_facets, crnTiers: DZ.crn, crnTargets: G0.crown_facets,
          shifts: phase === 'crown' ? G0.crown_facets : G0.pavilion_facets, girdle: gird,
          color: gemHex(), hardness: isFinite(hard) ? hard : 7, tolerance: ST.prm.tolerance || 1, level: ST.level || 1, heatSens: ST.s.features ? ST.s.features.heat : 0.4 }).then(function (r) {
          if (!ST) return; host.remove(); cv.style.display = '';
          if (PL) ST.polish[phase === 'crown' ? 'crn' : 'pav'] = 1; else if (phase === 'table') { ST.cut.table = 1; ST.polish.crn = 1; } else if (phase === 'crown') ST.facetsDone.crn = 32; else ST.facetsDone.pav = 24;
          complete(r.score, null, { retention: r.retention, geom: r.targets, overcuts: r.overcuts, heat: r.heat || null });
        }).catch(function (err) { if (!ST) return; toast('3D bench unavailable (' + ((err && err.message) || err) + ') — using the 2D bench', 'error'); host.remove(); cv.style.display = ''; fallback(); });
      };
      if (w.TMFacet3D) go();
      else { var sc = d.createElement('script'); sc.src = './tm-facet3d.js?v=' + (w.CFG_BUILD || Date.now()); sc.onload = go; sc.onerror = function () { host.remove(); cv.style.display = ''; fallback(); }; d.head.appendChild(sc); }
    };
  }
  function strokeStage(O) {
    return function () {
      var o = Object.assign({}, O);
      var plan = [], DZ = D(), facetsOf = o.kind === 'crn' ? DZ.crn : DZ.pav;
      if ((o.kind === 'girdle' && DZ.girdle) || (o.kind === 'cone' && DZ.cone)) { o = Object.assign({}, o, { facetList: o.kind === 'girdle' ? DZ.girdle : DZ.cone, spin: false }); }
      function tag(b, k) { b.setAttribute('data-k', k); return b; }
      if (o.passes) o.passes.forEach(function (q) { plan.push({ label: q.label, angle: q.angle, idx: new Array(W(q.strokes)).fill(0), lap: q.lap, polish: !!q.polish }); });
      else if (o.facetList) o.facetList.forEach(function (g) { plan.push({ label: g.g, angle: g.a, idx: g.idx, lap: 600, facet: true }); });
      else if (o.facets) facetsOf.forEach(function (g) { plan.push({ label: g.g, angle: g.a, idx: g.idx, lap: 600, facet: true }); });
      else if (o.polish) [3000, 'polish'].forEach(function (l) { facetsOf.forEach(function (g) { plan.push({ label: g.g + ' — ' + (l === 'polish' ? 'polish lap' : '3000 pre-polish'), angle: g.a, idx: g.idx, lap: l, polish: true, facet: true }); }); });
      else { plan.push({ label: o.title, angle: o.angle, idx: new Array(W(o.strokes)).fill(0), lap: 600 }); if (o.tablePolish) plan.push({ label: 'Polish the table', angle: o.angle, idx: [0, 0, 0], lap: 'polish', polish: true }); }
      var total = plan.reduce(function (a, p) { return a + p.idx.length; }, 0), doneN = 0, gi = 0, k = 0, over = 0, light = 0, needRaise = false;
      ST.m.mast = 1; ST.m.adapter = false; ST.ready = false;
      var HT = { v: 0, max: 0, cracks: 0, warned: false }, HS = ST.s.features && ST.s.features.heat != null ? ST.s.features.heat : 0.4;   // 🌡 grinding heat (opal & fluorite crack easily)
      function cur() { return plan[gi]; }
      function needs() {
        var p = cur(), n = [];
        if (needRaise) return [['raise', 'facet done — <b>raise the quill</b> off the lap']];
        if (p.idx[k] && ST.m.index !== p.idx[k]) return ST.m.mast <= 0.05 ? [['raise', '<b>raise the quill</b> before turning the index']] : [['index', 'tap the <b>index gear</b> to click round to <b>' + pad(p.idx[k]) + '</b>']];
        if (ST.m.lap !== p.lap) n.push(['lap', 'fit the <b>' + (p.lap === 'polish' ? 'polish' : p.lap) + '</b> lap']);
        if (o.adapter && !ST.m.adapter) n.push(['adapter', 'fit the <b>90° brass dop adapter</b>']);
        if (Math.abs(ST.m.angle - p.angle) > 0.5) n.push(['angle', 'set the quill to <b>' + p.angle + '°</b>']);
        var r = rig(); if (r.collide || !r.onLap) n.push(['mast', 'slide the <b>mast</b> ' + (r.collide || r.cx > LAP.rr ? 'left' : 'right') + ' until the stone is over the lap']);
        if (ST.m.mast > 0.05) n.push(['lower', '<b>lower to the stop</b>']);
        return n;
      }
      function brief() {
        var p = cur();
        ST.angTarget = p.angle; paintAngle();
        var n = needs(); ST.ready = !n.length;
        setText('tmlp-ins', '<b>' + esc(p.label) + '</b> — ' + (p.idx[k] ? 'facet ' + (k + 1) + '/' + p.idx.length + ' at index <b>' + pad(p.idx[k]) + '</b>' : 'stroke ' + (k + 1) + '/' + p.idx.length)
          + (n.length ? '<br>👉 ' + n[0][1] : '<br>👉 Follow the dotted line: swipe across the lap with your finger in the <span style="color:#7cff9b">green</span> pressure band.'));
        Array.prototype.forEach.call(box.querySelectorAll('#tmlp-ctl [data-k]'), function (e) { e.classList.toggle('hl', !!n.length && e.getAttribute('data-k') === n[0][0]); });
        progress(doneN / total);
      }
      ST.brief = brief;
      var lapRow = tag(d.createElement('div'), 'lap'); lapRow.className = 'row';
      [600, 1200, 3000, 'polish'].forEach(function (g) { lapRow.appendChild(btn(g === 'polish' ? 'Polish' : g, function () { ST.m.lap = g; ST.m.mast = 1; brief(); })); });
      var nodes = [lapRow];
      if (o.adapter) nodes.push(tag(btn('🔶 90° dop adapter', function () { ST.m.adapter = !ST.m.adapter; this.classList.toggle('on', ST.m.adapter); ST.m.mast = 1; brief(); }), 'adapter'));
      nodes.push(angleSlider(cur().angle, function () { ST.m.mast = 1; brief(); }), tag(mastSlider(brief), 'mast'),
        tag(btn('⬇ Lower to stop', function () { if (needRaise) { toast('Raise the quill first', 'error'); return; } if (lowerToStop()) brief(); }), 'lower'),
        tag(btn('⬆ Raise', function () { ST.m.mast = 1; needRaise = false; brief(); }), 'raise'),
        tag(btn('⚙ Index gear', turnIndex), 'index'));
      function turnIndex() {
        var p = cur(); if (!p || !p.idx[k]) return;
        if (ST.m.mast <= 0.05) { toast('Raise the quill first — never turn the index with the stone on the lap', 'error'); return; }
        if (ST.m.index === p.idx[k]) return;
        ST.m.index = p.idx[k]; ST.gearSpin = 1; ST.flash = { t: 40, c: '#ffd86b', m: '⚙ click… index ' + pad(p.idx[k]) }; brief();
      }
      controls(nodes);
      brief();
      var pres = [];
      ST.H = {
        down: function () { pres = []; },
        tap: function (q) { if (ST.gearPos && Math.hypot(q.x - ST.gearPos[0], q.y - ST.gearPos[1]) < 34) turnIndex(); },
        move: function (p) { if (!ST.ptr) return; ST.m.pressure = clamp((p.y - 90) / 270, 0, 1); ST.m.sweep = clamp((p.x - ST.ptr.x0) * 0.6, -70, 70); if (ST.m.mast <= 0.05 && ST.m.wheel) pres.push(ST.m.pressure); },
        up: function (p, dx) {
          ST.m.sweep = 0; var P = cur(); if (Math.abs(dx) < 50) { ST.m.pressure = 0; return; }
          var n = needs(); if (n.length) { toast('First: ' + n[0][1].replace(/<[^>]+>/g, ''), 'error'); ST.m.pressure = 0; brief(); return; }
          var avg = pres.length ? pres.reduce(function (a, b) { return a + b; }, 0) / pres.length : 0; ST.m.pressure = 0;
          var z = zone(P.polish);
          if (avg < z[0]) { light++; ST.flash = { t: 40, c: '#9fd0ff', m: 'Too light — barely touched it' }; return; }
          if (avg > z[1]) { over++; ST.flash = { t: 40, c: '#ff8080', m: 'Too much pressure — cut too deep!' }; } else ST.flash = { t: 30, c: '#7cff9b', m: P.facet ? 'Facet meets ✓' : 'Clean cut ✓' };
          if (o.spin) ST.m.spin += TAU / 6;
          HT.v = Math.min(1.5, HT.v + 0.07 + 0.16 * HS + (avg > z[1] ? 0.12 : 0) + (o.spin ? 0.03 : 0)); HT.max = Math.max(HT.max, HT.v);
          if (HT.v > 0.8 && !HT.warned) { HT.warned = true; toast('🌡 The stone is running hot — pause a moment to let it cool', 'info'); }
          if (HT.v > 1 && HT.cracks < 2 && Math.random() < HS * 0.55 * (HT.v - 0.95) / 0.3) { HT.cracks++; HT.v -= 0.25; ST.flash = { t: 70, c: '#ff7070', m: '💥 Thermal shock — the stone cracked' }; }
          k++; doneN++;
          var frac = (gi + k / P.idx.length) / plan.length;
          if (o.kind === 'dome') ST.cut.dome = frac; else if (o.kind === 'cab') ST.polish.cab = o.sandTo ? frac * o.sandTo : (o.sandFrom || 0) + frac * (1 - (o.sandFrom || 0)); else
          if (o.kind === 'girdle') ST.cut.girdle = frac; else if (o.kind === 'cone') ST.cut.cone = frac; else if (o.kind === 'table') { if (P.polish) ST.polish.crn = 1; ST.cut.table = frac; }
          else if (P.polish) ST.polish[o.kind] = frac; else ST.facetsDone[o.kind] = Math.round(frac * (o.kind === 'pav' ? 24 : 32));
          if (k >= P.idx.length) { k = 0; gi++; if (gi >= plan.length) { ST.m.mast = 1; ST.ready = false; complete(clamp(1 - over * 0.04 - light * 0.01, 0, 1), null, { heat: { max: Math.round(HT.max * 100) / 100, cracks: HT.cracks } }); return; } }
          if (P.facet) needRaise = true;   // every facet: raise → index turns → lower
          brief();
        },
        draw: function (c, t, dt) {
          if (!ST.ptr) { HT.v = Math.max(0, HT.v - (dt || 0) * 0.06); if (HT.v < 0.55) HT.warned = false; }
          drawMachine(c, t); drawGemTop(c, 400, 52, 28, ST.polish[o.kind] || (o.kind === 'table' ? ST.polish.crn : 0), t); thermo(c, 498, 60, 120, HT.v);
          var z = zone(cur() && cur().polish); drawGauge(c, z);
          if (ST.ready && !ST.ptr && !ST.completing) {   // guide: where and how to swipe
            var gy = 90 + (z[0] + z[1]) / 2 * 270, ph = (t / 1400) % 1, fx = 150 + Math.sin(ph * TAU) * 120 + 120;
            c.strokeStyle = 'rgba(124,255,155,.75)'; c.setLineDash([6, 6]); c.lineWidth = 2; c.beginPath(); c.moveTo(150, gy); c.lineTo(390, gy); c.stroke(); c.setLineDash([]); c.lineWidth = 1;
            c.fillStyle = 'rgba(124,255,155,.75)'; [[150, -1], [390, 1]].forEach(function (q) { c.beginPath(); c.moveTo(q[0] + q[1] * 10, gy); c.lineTo(q[0], gy - 6); c.lineTo(q[0], gy + 6); c.closePath(); c.fill(); });
            c.fillStyle = 'rgba(124,255,155,.35)'; c.beginPath(); c.arc(fx, gy, 14, 0, TAU); c.fill(); c.font = '22px serif'; c.fillText('👆', fx - 10, gy + 22);
          }
        },
      };
    };
  }
  /* 🌡 a brass bench thermometer (v: 0 … 1.5, cracks above 1) */
  function thermo(c, x, y, h, v) {
    c.save(); c.fillStyle = metal(c, x - 9, 0, x + 9, 0, BRASS); c.beginPath(); c.roundRect ? c.roundRect(x - 9, y - 6, 18, h + 26, 9) : c.rect(x - 9, y - 6, 18, h + 26); c.fill();
    c.fillStyle = '#1b130b'; c.fillRect(x - 4, y, 8, h); var f = Math.min(1, v / 1.5), g = c.createLinearGradient(0, y + h, 0, y); g.addColorStop(0, '#3a7bd5'); g.addColorStop(0.55, '#e8a33a'); g.addColorStop(1, '#e04545');
    c.fillStyle = g; c.fillRect(x - 4, y + h * (1 - f), 8, h * f); c.strokeStyle = 'rgba(255,120,100,.9)'; c.setLineDash([3, 2]); c.beginPath(); c.moveTo(x - 6, y + h * (1 - 1 / 1.5)); c.lineTo(x + 6, y + h * (1 - 1 / 1.5)); c.stroke(); c.setLineDash([]);
    c.fillStyle = v > 1 ? '#e04545' : '#c98a1a'; c.beginPath(); c.arc(x, y + h + 10, 7, 0, TAU); c.fill(); c.restore();
  }
  function zone(polish) { var tol = ST.prm.tolerance || 1, c = polish ? 0.38 : 0.55, h = 0.09 * tol; return [c - h, c + h]; }
  function mastSlider(cb) {
    var wrap = d.createElement('div'); wrap.className = 'row';
    wrap.innerHTML = '<span style="font-size:12px">Mast ◀▶</span><input type="range" min="20" max="' + MAST_MAX + '" step="1" value="' + ST.m.mastX + '">';
    var inp = wrap.querySelector('input'); inp.oninput = function () { ST.m.mastX = Number(inp.value); ST.m.mast = Math.max(ST.m.mast, 0.4); cb && cb(); };
    return wrap;
  }
  function lowerToStop() {
    var r = rig(); if (r.collide) { toast('The quill would hit the splash pan — slide the mast left (low angles need the mast far from the wheel)', 'error'); return false; }
    if (!r.onLap) { toast('The stone is not over the lap — slide the mast ' + (r.cx < LAP.l ? 'right' : 'left'), 'error'); return false; }
    ST.m.mast = 0; return true;
  }
  /* ── the real stone from the gem art: the specimen (crystal on its host rock) and the bare rough crystal ──
     The bare crystal is turned so its long axis lies left→right with the termination (tip) on the right; its
     outline (alpha) is used for hits, for sawing into pieces and for the preform. */
  function stoneArt() {
    if (ST.art) return ST.art;
    var id = ST.s.rough.specId, Ga = w.TMGemArt, LC = w.TMGemLoc, D0 = w.TMGemData, HB = w.TMGemHab, v = LC && LC.get(id), e = null;
    var a = ST.art = { spec: null, bare: null, horiz: null, el: 2, loose: isLoose(), tex: null, mx: '', data: null };
    if (v) { e = v.e; if ((v.look.arr || (e && e.arr)) === 'float') a.loose = true; }
    else if (D0) { e = D0.get((HB && HB.GAMEHAB[id]) || id); if (/^idaho_zircon$/.test(id)) a.loose = true; }
    a.mx = e && e.mxName || '';
    var pal = e && HB && HB.MX[e.matrix] ? HB.MX[e.matrix].c.map(function (q) { return q[0]; }) : null;
    a.tex = a.loose ? gravelTexture(520, 400, 7) : rockTexture(520, 400, 7, pal);
    var it = { specId: id, name: (ST.s.name && ST.s.name.name) || id }, u1 = null, u2 = null;
    try { u1 = Ga && Ga.url(it, 256); u2 = Ga && Ga.url(it, 256, { bare: 1 }); } catch (_) {}
    function load(u, cb) { if (!u) return; var im = new Image(); im.onload = function () { cb(im); }; im.src = u; }
    load(u1, function (im) { a.spec = im; });
    load(u2 || u1, function (im) { a.bare = im; horizontal(a, im); });
    a.bareHit = function (x, y, S) { if (!a.data) return Math.hypot(x, y) < S * 0.18; var px = Math.round((x + S / 2) / S * 256), py = Math.round((y + S / 2) / S * 256); return px >= 0 && py >= 0 && px < 256 && py < 256 && a.data[(py * 256 + px) * 4 + 3] > 60; };
    return a;
  }
  function horizontal(a, im) {
    var N = 256, c0 = d.createElement('canvas'); c0.width = c0.height = N; var x = c0.getContext('2d'); x.drawImage(im, 0, 0, N, N);
    var ID = x.getImageData(0, 0, N, N), D2 = ID.data; for (var q = 3; q < D2.length; q += 4) if (D2[q] < 115) D2[q] = 0; x.putImageData(ID, 0, 0); a.data = D2;   // drop the soft ground shadow: keep only the crystal
    var n = 0, mx = 0, my = 0, i, j; for (j = 0; j < N; j += 2) for (i = 0; i < N; i += 2) if (D2[(j * N + i) * 4 + 3] > 60) { n++; mx += i; my += j; }
    if (!n) return; mx /= n; my /= n; var cxx = 0, cyy = 0, cxy = 0;
    for (j = 0; j < N; j += 2) for (i = 0; i < N; i += 2) if (D2[(j * N + i) * 4 + 3] > 60) { cxx += (i - mx) * (i - mx); cyy += (j - my) * (j - my); cxy += (i - mx) * (j - my); }
    var ang = 0.5 * Math.atan2(2 * cxy, cxx - cyy), M = Math.ceil(N * 1.45), r = d.createElement('canvas'); r.width = r.height = M; var rx = r.getContext('2d');
    rx.translate(M / 2, M / 2); rx.rotate(-ang); rx.drawImage(c0, -mx, -my);
    var R2 = rx.getImageData(0, 0, M, M).data, x0 = M, x1 = 0, y0 = M, y1 = 0;
    for (j = 0; j < M; j++) for (i = 0; i < M; i++) if (R2[(j * M + i) * 4 + 3] > 60) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    if (x1 <= x0 || y1 <= y0) return;
    var W2 = x1 - x0 + 1, H2 = y1 - y0 + 1;
    function colH(cx) { var h = 0; for (var jj = y0; jj <= y1; jj++) if (R2[(jj * M + cx) * 4 + 3] > 60) h++; return h; }
    var left = colH(Math.round(x0 + W2 * 0.07)), right = colH(Math.round(x1 - W2 * 0.07)), flip = left < right;   // the narrower end is the termination: put it on the right
    var out = d.createElement('canvas'); out.width = W2; out.height = H2; var ox = out.getContext('2d');
    if (flip) { ox.translate(W2, 0); ox.scale(-1, 1); }
    ox.drawImage(r, x0, y0, W2, H2, 0, 0, W2, H2);
    a.horiz = out; a.el = W2 / H2;
  }
  // which part of the crystal this session is cutting (after the saw): u = [from, to] along the crystal, base (0) → tip (1)
  function pieceU() { var A = stoneArt(), u = (ST.piece && ST.piece.u) || (ST.s.rough && ST.s.rough.u) || (A.el >= 1.55 && !A.loose ? [0.1, 1] : [0, 1]); return { u: u, kind: (ST.piece && ST.piece.kind) || (ST.s.rough && ST.s.rough.piece) || 'whole' }; }
  // a sawn piece seen from above (left = base side), with frosted sawn faces where it was cut
  function drawPiece(c, A, u0, u1, x, y, LPX, HPX, t) {
    c.save(); c.beginPath(); c.rect(x + u0 * LPX, y - HPX / 2 - 6, (u1 - u0) * LPX, HPX + 12); c.clip();
    if (A.horiz) c.drawImage(A.horiz, x, y - HPX / 2, LPX, HPX); else { c.fillStyle = gemHex(); c.beginPath(); c.ellipse(x + LPX / 2, y, LPX / 2, HPX / 2, 0, 0, TAU); c.fill(); }
    c.restore();
    [[u0, u0 > 0.001], [u1, u1 < 0.999]].forEach(function (q) { if (!q[1]) return; var sx = x + q[0] * LPX + (q[0] === u0 ? 0 : -3);
      var g = c.createLinearGradient(0, y - HPX / 2, 0, y + HPX / 2); g.addColorStop(0, 'rgba(235,238,242,.15)'); g.addColorStop(0.5, 'rgba(235,238,242,.55)'); g.addColorStop(1, 'rgba(235,238,242,.15)'); c.fillStyle = g; c.fillRect(sx, y - HPX * 0.42, 3, HPX * 0.84); });
  }
  // the outline the preform is ground towards
  function targetR(th, R, outline) {
    if (outline === 'oval') { var a = R * 1.25, b = R * 0.82; return a * b / Math.sqrt(Math.pow(b * Math.cos(th), 2) + Math.pow(a * Math.sin(th), 2)); }
    if (outline === 'rect') { var hx = R * 1.32, hy = R * 0.84, cc = Math.abs(Math.cos(th)) || 1e-6, ss = Math.abs(Math.sin(th)) || 1e-6, r0 = Math.min(hx / cc, hy / ss), k = 1.72 / (cc / hx + ss / hy); return Math.min(r0, k); }   // rectangle with cut corners
    if (outline === 'tri') { var p = ((th + Math.PI / 2) % (TAU / 3) + TAU / 3) % (TAU / 3); return R * 0.5 / Math.cos(p - Math.PI / 3) * 1.25; }
    return R;
  }
  function preformPath(c, x, y, size, f, outline, lop, pc, A) {
    var span = pc.u[1] - pc.u[0], ar = Math.max(0.6, Math.min(2.6, (A.el || 1.6) * span)), rw = size * 0.5, rh = rw / ar, R = Math.min(rw, rh * 1.25) * 0.82;
    if (outline === 'rect' && ar > 1.1) R = Math.min(rw / 1.32, rh / 0.84) * 0.96;
    c.beginPath();
    for (var i = 0; i <= 72; i++) { var th = i / 72 * TAU, cs = Math.cos(th), sn = Math.sin(th);
      var rough = 1 / Math.sqrt(cs * cs / (rw * rw) + sn * sn / (rh * rh)) * (1 + 0.06 * Math.sin(th * 5 + pc.u[0] * 9) + 0.04 * Math.sin(th * 3));
      var r = rough + (targetR(th, R, outline) - rough) * f + lop * R * 0.12 * Math.cos(th - 0.6);
      i ? c.lineTo(x + cs * r, y + sn * r) : c.moveTo(x + cs * r, y + sn * r); }
    c.closePath(); return { rw: rw, rh: rh, R: R };
  }
  // top view of the piece being preformed: the real crystal piece, ground towards the design outline, frosted where ground
  function drawPreformTop(c, A, pc, x, y, size, f, outline, lop, t, tableF) {
    c.save(); var g = preformPath(c, x, y, size, f, outline, lop, pc, A); c.save(); c.clip();
    if (A.horiz) { var span = pc.u[1] - pc.u[0], iw = A.horiz.width, ih = A.horiz.height; c.drawImage(A.horiz, pc.u[0] * iw, 0, span * iw, ih, x - g.rw * 1.05, y - g.rh * 1.05, g.rw * 2.1, g.rh * 2.1); }
    else { c.fillStyle = gemHex(); c.fillRect(x - g.rw, y - g.rh, g.rw * 2, g.rh * 2); }
    c.fillStyle = 'rgba(232,236,240,' + (0.12 + 0.3 * f) + ')'; c.fillRect(x - g.rw * 1.2, y - g.rh * 1.2, g.rw * 2.4, g.rh * 2.4);   // ground (frosted) surface
    if (tableF) { c.beginPath(); for (var i = 0; i <= 48; i++) { var th = i / 48 * TAU, r = targetR(th, g.R, outline) * 0.62; i ? c.lineTo(x + Math.cos(th) * r, y + Math.sin(th) * r) : c.moveTo(x + Math.cos(th) * r, y + Math.sin(th) * r); } c.closePath();
      c.fillStyle = 'rgba(255,255,255,' + (0.08 + 0.22 * tableF) + ')'; c.fill(); c.strokeStyle = 'rgba(255,255,255,' + (0.2 + 0.4 * tableF) + ')'; c.stroke(); }
    c.restore(); preformPath(c, x, y, size, f, outline, lop, pc, A); c.strokeStyle = 'rgba(255,255,255,.35)'; c.stroke();
    if (f < 1) { c.strokeStyle = 'rgba(124,255,155,.8)'; c.setLineDash([5, 4]); c.beginPath(); for (var k = 0; k <= 72; k++) { var tt = k / 72 * TAU, rr = targetR(tt, g.R, outline); k ? c.lineTo(x + Math.cos(tt) * rr, y + Math.sin(tt) * rr) : c.moveTo(x + Math.cos(tt) * rr, y + Math.sin(tt) * rr); } c.closePath(); c.stroke(); c.setLineDash([]); }
    c.restore();
  }
  // side view of the preform: the rough top is ground off to a flat table (f = 0 → 1)
  function drawPreformSide(c, A, pc, x, y, width, f, outline, t) {
    var hh = width * 0.42, top = -hh * 0.5, cut = top + hh * 0.22 * f;
    c.save(); c.translate(x, y);
    c.beginPath(); c.moveTo(-width / 2, hh * 0.5); c.lineTo(width / 2, hh * 0.5); c.lineTo(width / 2 * 0.86, cut + hh * 0.1); for (var i = 0; i <= 10; i++) { var xx = width / 2 * 0.86 - i / 10 * width * 0.86, bump = (1 - f) * Math.sin(i * 1.7 + pc.u[0] * 9) * hh * 0.12; c.lineTo(xx, Math.max(cut, top + Math.abs(bump))); } c.lineTo(-width / 2, cut + hh * 0.1); c.closePath();
    c.save(); c.clip();
    if (A.horiz) { var span = pc.u[1] - pc.u[0], iw = A.horiz.width, ih = A.horiz.height; c.drawImage(A.horiz, pc.u[0] * iw, 0, span * iw, ih, -width / 2, -hh / 2, width, hh); } else { c.fillStyle = gemHex(); c.fillRect(-width / 2, -hh / 2, width, hh); }
    c.fillStyle = 'rgba(232,236,240,.28)'; c.fillRect(-width / 2, -hh / 2, width, hh); c.restore();
    c.strokeStyle = 'rgba(255,255,255,.3)'; c.stroke();
    if (f > 0.05) { c.strokeStyle = 'rgba(255,255,255,' + (0.3 + 0.5 * f) + ')'; c.lineWidth = 2; c.beginPath(); c.moveTo(-width / 2 * 0.84, cut); c.lineTo(width / 2 * 0.84, cut); c.stroke(); c.lineWidth = 1; }   // the flat table
    c.restore();
  }
  function flashText(c) { if (ST.flash && ST.flash.t-- > 0) { c.fillStyle = ST.flash.c; c.font = '700 15px system-ui'; c.textAlign = 'center'; c.fillText(ST.flash.m, 260, 120); c.textAlign = 'left'; } }
  // step-cut rectangle: rings of cut-corner rectangles
  function rectRing(r, s) { var hx = r * 1.3 * s, hy = r * 0.85 * s, k = Math.min(hx, hy) * 0.3; return [[-hx + k, -hy], [hx - k, -hy], [hx, -hy + k], [hx, hy - k], [hx - k, hy], [-hx + k, hy], [-hx, hy - k], [-hx, -hy + k]]; }
  function rectFacets(r, crownStage, pavStage) {
    var F = [], rings = crownStage > 0 ? [1, 0.8, 0.6] : (pavStage > 0.5 ? [1, 0.7, 0.42, 0.001] : [1, 0.6, 0.001]);
    for (var j = 0; j < rings.length - 1; j++) { var A0 = rectRing(r, rings[j]), B0 = rectRing(r, rings[j + 1]);
      for (var i = 0; i < 8; i++) { var i2 = (i + 1) % 8, mx = (A0[i][0] + A0[i2][0]) / 2, my = (A0[i][1] + A0[i2][1]) / 2; F.push({ p: [A0[i], A0[i2], B0[i2], B0[i]], th: Math.atan2(my, mx), tier: j + 1 }); } }
    if (crownStage > 0) F.push({ p: rectRing(r, rings[rings.length - 1]), th: 0, tier: 0 });
    return F;
  }
  /* ── drawing ───────────────────────────────────────────────────────────── */
  /* ── a natural crystal: hexagonal prism with a pointed termination, lying at an angle ── */
  /* ── natural rough shapes: each mineral grows (or weathers) its own way ─────────
     quartz/tourmaline/emerald: hexagonal prisms with a point · garnet: rhombic dodecahedra, river-rounded into pebbles
     sapphire: flat hexagonal tablets, water-worn in the gravel · fluorite: cubes · kyanite: long flat blades
     zircon & diamond: double-ended pyramids (bipyramids/octahedra) · rhodonite: massive rounded chunks */
  var SHAPE = { lightning_quartz: 'prism', cabinet_tourmaline: 'prism', camp_emerald: 'prism', camp_amethyst: 'prism', camp_topaz: 'prism',
    rock_creek_garnet: 'pebble', flint_creek_rhodonite: 'pebble', montana_fluorite: 'cube', sapphire_mtn_kyanite: 'blade',
    idaho_zircon: 'bipyramid', camp_diamond: 'bipyramid', bitterroot_sapphire: 'tabular', yogo_sapphire: 'tabular', camp_ruby: 'tabular', camp_alexandrite: 'tabular' };
  // found loose in river gravel rather than locked in host rock
  var LOOSE = { rock_creek_garnet: 1, bitterroot_sapphire: 1 };
  function shapeOf() { var id = ST && ST.s && ST.s.rough && ST.s.rough.specId; return SHAPE[id] || 'prism'; }
  /** the 3D crystal habit: like shapeOf, but beryl gets its flat-ended prism and tourmaline its rounded-triangle prism */
  function habit3d() { var id = String(ST && ST.s && ST.s.rough && ST.s.rough.specId || ''), sh = shapeOf(); if (sh !== 'prism') return sh; if (/emerald|aquamarine|beryl|morganite|heliodor|goshenite/i.test(id)) return 'beryl'; if (/tourmaline|rubellite|indicolite|paraiba/i.test(id)) return 'trigonal'; return 'prism'; }
  function isLoose() { var id = ST && ST.s && ST.s.rough && ST.s.rough.specId; return !!LOOSE[id]; }
  function shapeRot(sh) { return sh === 'prism' || sh === 'blade' ? -0.45 : sh === 'cube' ? 0 : -0.2; }
  // faces in local (unrotated) coordinates; f = lightness of the face
  function shapeFaces(sh, s) {
    var F = [];
    function P(a, r) { return [Math.cos(a) * r, Math.sin(a) * r]; }
    if (sh === 'pebble') {
      var R = 50 * s, outer = [], inner = [];
      for (var i = 0; i < 6; i++) { outer.push(P(i / 6 * TAU + 0.3, R * (0.92 + ((i * 7) % 5) * 0.03))); inner.push(P(i / 6 * TAU + 0.3 + Math.PI / 6, R * 0.5)); }
      for (var j = 0; j < 6; j++) F.push({ p: [inner[j], outer[(j + 1) % 6], inner[(j + 1) % 6], [0, 0]].slice(0, 3).concat([[0, 0]]), f: -0.35 + (j % 3) * 0.2 });
      for (var k = 0; k < 6; k++) F.push({ p: [outer[k], outer[(k + 1) % 6], inner[k]], f: -0.5 + (k % 2) * 0.2 });
      F.round = R; return F;
    }
    if (sh === 'cube') { var a = 42 * s, h = a * 0.55;
      F.push({ p: [[0, -a - h * 0.2], [a, -h * 0.6], [0, -h * 0.05 + 0], [-a, -h * 0.6]], f: 0.35 });
      F.push({ p: [[-a, -h * 0.6], [0, 0], [0, a * 1.15], [-a, a * 0.6]], f: -0.4 });
      F.push({ p: [[0, 0], [a, -h * 0.6], [a, a * 0.6], [0, a * 1.15]], f: -0.05 }); return F; }
    if (sh === 'blade') { var w = 16 * s, L = 92 * s;
      F.push({ p: [[-w, L], [-w * 0.9, -L], [0, -L - 6 * s], [0, L + 4 * s]], f: 0.15 });
      F.push({ p: [[0, L + 4 * s], [0, -L - 6 * s], [w * 0.9, -L + 4 * s], [w, L]], f: -0.3 }); return F; }
    if (sh === 'bipyramid') { var r = 38 * s, hh = 62 * s;
      F.push({ p: [[0, -hh], [-r, 0], [-r * 0.2, 6 * s]], f: -0.4 }); F.push({ p: [[0, -hh], [-r * 0.2, 6 * s], [r, 0]], f: 0.3 });
      F.push({ p: [[0, hh], [-r, 0], [-r * 0.2, 6 * s]], f: -0.6 }); F.push({ p: [[0, hh], [-r * 0.2, 6 * s], [r, 0]], f: -0.1 }); return F; }
    if (sh === 'tabular') { var R2 = 48 * s, tk = 12 * s, top = [];
      for (var q = 0; q < 6; q++) top.push(P(q / 6 * TAU, R2 * (0.9 + ((q * 5) % 4) * 0.04)));
      for (var z = 2; z <= 4; z++) F.push({ p: [top[z % 6], top[(z + 1) % 6], [top[(z + 1) % 6][0], top[(z + 1) % 6][1] + tk], [top[z % 6][0], top[z % 6][1] + tk]], f: -0.5 + (z - 2) * 0.12 });
      F.push({ p: top, f: 0.2 }); F.round = 1; return F; }
    var w2 = 34 * s, L2 = 70 * s, tip = 36 * s;   // prism
    F.push({ p: [[-w2, L2], [-w2, -L2 + 6], [-w2 * 0.33, -L2], [-w2 * 0.33, L2 + 4]], f: -0.45, st: 1 }, { p: [[-w2 * 0.33, L2 + 4], [-w2 * 0.33, -L2], [w2 * 0.33, -L2], [w2 * 0.33, L2 + 4]], f: 0.15, st: 1 }, { p: [[w2 * 0.33, L2 + 4], [w2 * 0.33, -L2], [w2, -L2 + 6], [w2, L2]], f: -0.15, st: 1 },
      { p: [[-w2, -L2 + 6], [0, -L2 - tip], [-w2 * 0.33, -L2]], f: -0.1 }, { p: [[-w2 * 0.33, -L2], [0, -L2 - tip], [w2 * 0.33, -L2]], f: 0.35 }, { p: [[w2 * 0.33, -L2], [0, -L2 - tip], [w2, -L2 + 6]], f: 0.05 });
    return F;
  }
  function hullOf(F) { var pts = []; F.forEach(function (f) { pts = pts.concat(f.p); }); pts.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = []; pts.forEach(function (p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
    for (var i = pts.length - 1; i >= 0; i--) { var p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1)); }
  function crystalPath(c, s) { var sh = shapeOf(), H = hullOf(shapeFaces(sh, s)); c.save(); c.rotate(shapeRot(sh)); c.beginPath(); H.forEach(function (q, i) { i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); c.restore(); }
  function inCrystal(x, y, s) { var sh = shapeOf(), a = -shapeRot(sh), u = x * Math.cos(a) - y * Math.sin(a), v = x * Math.sin(a) + y * Math.cos(a), H = hullOf(shapeFaces(sh, s * 1.04)), inside = false;
    for (var i = 0, j = H.length - 1; i < H.length; j = i++) { if (((H[i][1] > v) !== (H[j][1] > v)) && (u < (H[j][0] - H[i][0]) * (v - H[i][1]) / (H[j][1] - H[i][1]) + H[i][0])) inside = !inside; } return inside; }
  function drawCrystal(c, x, y, s, clear, t, gloss) {
    var col = gemHex(), sh = shapeOf(), F = shapeFaces(sh, s), worn = sh === 'pebble' || isLoose();
    c.save(); c.translate(x, y); c.rotate(shapeRot(sh));
    c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 10; c.shadowOffsetY = 6; var H = hullOf(F); c.fillStyle = shade(col, -0.6); poly(c, H); c.fill(); c.restore();
    F.forEach(function (fc) {
      var g = c.createLinearGradient(fc.p[0][0], fc.p[0][1], fc.p[fc.p.length > 2 ? 2 : 1][0], fc.p[fc.p.length > 2 ? 2 : 1][1]); g.addColorStop(0, shade(col, fc.f + 0.15)); g.addColorStop(1, shade(col, fc.f - 0.25));
      c.globalAlpha = 0.6 + 0.4 * clear; c.fillStyle = g; poly(c, fc.p); c.fill(); c.globalAlpha = 1;
      if (fc.st) { c.strokeStyle = 'rgba(255,255,255,' + (0.06 + 0.06 * clear) + ')'; var ys = fc.p.map(function (q) { return q[1]; }); for (var k = Math.min.apply(null, ys) + 8; k < Math.max.apply(null, ys); k += 7) { c.beginPath(); c.moveTo(fc.p[0][0], k); c.lineTo(fc.p[2][0], k + 1); c.stroke(); } }
      c.strokeStyle = 'rgba(255,255,255,' + (worn ? 0.08 + 0.12 * clear : 0.22 + 0.3 * clear) + ')'; poly(c, fc.p); c.stroke();
    });
    if (worn) {   // water-worn: rounded silhouette, matte frosted skin, a soft highlight
      var rg = c.createRadialGradient(-14 * s, -18 * s, 3, 0, 0, 55 * s); rg.addColorStop(0, 'rgba(255,255,255,' + (0.25 + 0.2 * clear) + ')'); rg.addColorStop(0.5, 'rgba(255,255,255,0)'); rg.addColorStop(1, 'rgba(0,0,0,.25)');
      c.fillStyle = rg; poly(c, H); c.fill();
      c.fillStyle = 'rgba(235,235,230,' + (0.18 * (1 - clear * 0.5)) + ')'; poly(c, H); c.fill();
    }
    var gy = ((t / 18) % 300) - 150; if (gloss > 0.5) { c.save(); poly(c, H); c.clip(); var lg = c.createLinearGradient(0, gy - 20, 0, gy + 20); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,' + (0.3 * clear) + ')'); lg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = lg; c.fillRect(-100, -150, 200, 300); c.restore(); }
    c.restore();
  }
  // river gravel: rounded pebbles of many rock types in sand
  function gravelTexture(W2, H2, seed) {
    var cv = d.createElement('canvas'); cv.width = W2; cv.height = H2; var c = cv.getContext('2d'), rnd = (function (a) { return function () { a = (a * 16807) % 2147483647; return a / 2147483647; }; })(seed * 77 + 3);
    c.fillStyle = '#8d7a5c'; c.fillRect(0, 0, W2, H2);
    for (var i = 0; i < 2200; i++) { c.fillStyle = 'rgba(' + (140 + rnd() * 60 | 0) + ',' + (120 + rnd() * 50 | 0) + ',' + (90 + rnd() * 40 | 0) + ',.6)'; c.fillRect(rnd() * W2, rnd() * H2, 1.5, 1.5); }
    for (var j = 0; j < 420; j++) { var x = rnd() * W2, y = rnd() * H2, r = 3 + rnd() * 11, tones = ['#6f6a64', '#8a7f72', '#a39987', '#5d5148', '#9b8a6a', '#7a6f61', '#b5aa96'];
      var g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r); var base = tones[(rnd() * tones.length) | 0]; g.addColorStop(0, '#d8d0c0'); g.addColorStop(0.25, base); g.addColorStop(1, 'rgba(30,25,20,.9)');
      c.fillStyle = g; c.beginPath(); c.ellipse(x, y, r, r * (0.65 + rnd() * 0.3), rnd() * 3, 0, TAU); c.fill(); }
    return cv;
  }
  function hexA(h, a) { var n = parseInt(String(h).slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function rockTexture(W2, H2, seed, pal) {
    var cv = d.createElement('canvas'); cv.width = W2; cv.height = H2; var c = cv.getContext('2d'), rnd = (function (a) { return function () { a = (a * 16807) % 2147483647; return a / 2147483647; }; })(seed * 999 + 7);
    if (pal && pal.length) {   // the mineral's real host rock: its own grain colours
      c.fillStyle = pal[0]; c.fillRect(0, 0, W2, H2);
      for (var pi = 0; pi < 3200; pi++) { var px = rnd() * W2, py = rnd() * H2, pr = 0.8 + rnd() * 3.2; c.fillStyle = hexA(pal[(rnd() * pal.length) | 0], 0.85); c.beginPath(); c.moveTo(px, py); c.lineTo(px + pr * 1.6, py + pr * 0.4); c.lineTo(px + pr, py + pr * 1.5); c.lineTo(px - pr * 0.4, py + pr); c.closePath(); c.fill(); }
      for (var ps = 0; ps < 140; ps++) { c.fillStyle = 'rgba(0,0,0,' + (0.05 + rnd() * 0.1) + ')'; c.beginPath(); c.arc(rnd() * W2, rnd() * H2, 8 + rnd() * 26, 0, TAU); c.fill(); }
      return cv; }
    c.fillStyle = '#6d6259'; c.fillRect(0, 0, W2, H2);
    for (var i = 0; i < 260; i++) { var g = c.createRadialGradient(0, 0, 0, 0, 0, 1); c.fillStyle = ['rgba(120,105,92,.5)', 'rgba(80,70,62,.5)', 'rgba(140,120,100,.4)'][i % 3]; c.beginPath(); c.arc(rnd() * W2, rnd() * H2, 8 + rnd() * 26, 0, TAU); c.fill(); }
    for (var j = 0; j < 2600; j++) { var x = rnd() * W2, y = rnd() * H2, r = 0.6 + rnd() * 2.4, k = rnd(); c.fillStyle = k < 0.3 ? 'rgba(200,150,130,.75)' : k < 0.55 ? 'rgba(225,225,220,.7)' : k < 0.8 ? 'rgba(25,22,20,.8)' : 'rgba(150,140,130,.6)';
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + r * 1.6, y + r * 0.4); c.lineTo(x + r, y + r * 1.5); c.lineTo(x - r * 0.4, y + r); c.closePath(); c.fill(); }
    for (var q = 0; q < 60; q++) { c.fillStyle = 'rgba(160,90,40,.18)'; c.beginPath(); c.arc(rnd() * W2, rnd() * H2, 10 + rnd() * 30, 0, TAU); c.fill(); }   // iron staining
    return cv;
  }
  function drawRough(c, x, y, r, clean) {
    var g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r);
    var gc = ST && ST.s ? gemHex() : '#6fb3e8'; g.addColorStop(0, shade(gc, 0.5 - (1 - clean) * 0.3)); g.addColorStop(1, shade(gc, -0.35 - (1 - clean) * 0.3));
    c.fillStyle = g; c.beginPath(); for (var i = 0; i < 9; i++) { var a = i / 9 * TAU, rr = r * (0.82 + ((i * 37) % 10) / 50); i ? c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill();
  }
  function drawLap(c, x, y, grit, on, t) {
    c.fillStyle = '#2a2826'; c.beginPath(); c.ellipse(x, y + 8, 190, 34, 0, 0, TAU); c.fill();
    c.fillStyle = GRITS[grit] || '#777'; c.beginPath(); c.ellipse(x, y, 180, 30, 0, 0, TAU); c.fill();
    if (on) { c.strokeStyle = 'rgba(255,255,255,.18)'; for (var i = 0; i < 6; i++) { var a = t / 120 + i; c.beginPath(); c.ellipse(x, y, 40 + i * 22, 6 + i * 4, 0, a % TAU, (a % TAU) + 0.8); c.stroke(); } }
  }
  var MAST_MAX = 138;
  var LAP = { cx: 330, y: 300, r: 150, l: 180, rr: 480 }, QL = 110, DL = 22;
  // stone outline along its axis (u = distance from the dop face, h = half-width)
  // side profile of the stone along the dop axis: [u, half-width above, half-width below].
  // It starts as the rough crystal (long, lumpy, broken end) and loses material step by step:
  // the girdle rounds it, the cone/pavilion facets bring the point in, the crown and table finish the top.
  function stoneProfile() {
    if (isCab()) {   // a cabochon on its flat base: outline, then a dome ground in rings
      var c0 = ST.cut, gg = c0.girdle || 0, dm = c0.dome || 0, R0 = 17 + (1 - gg) * 6, out0 = [];
      function hs(i, k) { var x = Math.sin((i + 1) * 12.9898 + k * 78.233 + ((ST.s && ST.s.id || 'x').length) * 3.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }
      var ampR = (1 - gg) * 6, H = R0 * (0.55 + 0.25 * (1 - dm)), base = R0 * 0.25;
      out0.push([0, R0 * 0.95, R0 * 0.95]); out0.push([base, R0 + hs(1, 1) * ampR, R0 + hs(1, 2) * ampR]);
      for (var i0 = 1; i0 <= 8; i0++) { var f0 = i0 / 8, dome = R0 * Math.sqrt(Math.max(0, 1 - f0 * f0)), lump = R0 * (1 - f0 * 0.55) + hs(i0 + 2, 1) * 5; var rr = dm * dome + (1 - dm) * lump, rings = dm > 0 && dm < 1 ? Math.sin(f0 * 18) * 0.6 * (1 - (ST.polish.cab || 0)) : 0;
        out0.push([base + H * f0, Math.max(0.5, rr + rings + hs(i0, 1) * (1 - dm) * 3), Math.max(0.5, rr + rings + hs(i0, 2) * (1 - dm) * 3)]); }
      return { pts: out0, R: R0 };
    }
    var cut = ST.cut, g = cut.girdle || 0, cn = cut.cone || 0, pf = Math.min(1, (ST.facetsDone.pav || 0) / 24), cf = Math.min(1, (ST.facetsDone.crn || 0) / 32), tb = cut.table || 0;
    function hsh(i, k) { var x = Math.sin((i + 1) * 12.9898 + k * 78.233 + ((ST.s && ST.s.id || 'x').length) * 3.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }
    var R = 17 + (1 - g) * 6, gt = 3 * g + 1, tp = Math.tan(42 * Math.PI / 180);
    var roughP = Math.max(1 - cn, 0) * 0.7 + (1 - pf) * 0.3;               // how un-cut the pavilion still is
    var depth = R * tp * cn + R * 1.5 * (1 - cn), tipW = R * 0.6 * (1 - cn) + 0.5;
    var crown = R * 0.42, tbl = R * (0.85 - 0.3 * cf);
    var out = [];
    function pt(u, h, amp, i) { out.push([u, Math.max(0.5, h + hsh(i, 1) * amp), Math.max(0.5, h + hsh(i, 2) * amp)]); }
    var ampG = (1 - g) * 6, ampP = roughP * 5, ampC = (1 - cf) * (ST.side === 'crown' ? 3 : 0);
    if (ST.side !== 'crown') {
      pt(0, R * 0.62, 0, 0);                                                     // the preformed flat table on the dop
      pt(crown * 0.5, R * 0.85, ampG * 0.7, 1);
      pt(crown, R, ampG, 2); pt(crown + gt, R, ampG, 3);
      for (var k = 1; k <= 4; k++) { var f = k / 5; pt(crown + gt + depth * f, R + (tipW - R) * f + (1 - cn) * R * 0.2 * Math.sin(f * 3), ampP, 3 + k); }
      pt(crown + gt + depth, tipW, ampP * 0.6, 9);
    } else {
      var top = depth + gt + crown - tb * 2;
      pt(0, 1.5, 0, 0);                                                          // pavilion point in the cone dop
      for (var k2 = 1; k2 <= 3; k2++) { var f2 = k2 / 4; pt(depth * f2, R * f2, 0, k2); }
      pt(depth, R, 0, 4); pt(depth + gt, R, 0, 5);
      pt(depth + gt + crown * 0.5, R * 0.9 - cf * R * 0.05, ampC, 6);
      pt(top, tbl + (1 - cf) * R * 0.1, ampC + (1 - tb) * 1.5, 7);
    }
    return { pts: out, R: R };
  }
  function rig() {
    // quill axis at the set angle; with the 90° brass dop adapter the dop turns down square to the quill (stone at 0°)
    var m = ST.m, a = m.angle * Math.PI / 180, qx = Math.sin(a), qy = Math.cos(a);
    var ad = !!m.adapter, s = ad ? Math.max(0, a - Math.PI / 2) : a, dx = Math.sin(s), dy = Math.cos(s), px = Math.cos(s), py_ = -Math.sin(s);
    var ADX = ad ? 12 : 0;                                   // adapter elbow length along the quill
    var bx = qx * (QL + ADX), by = qy * (QL + ADX);          // where the dop starts, relative to the pivot
    var prof = stoneProfile().pts, yaw = (m.sweep || 0) / 70 * 0.55, cy = Math.cos(yaw);
    function W2(u, v) { return [m.mastX + (bx + dx * (DL + u) + px * v) * cy, by + dy * (DL + u) + py_ * v]; }
    var poly = prof.map(function (q) { return W2(q[0], -q[1]); }).concat(prof.slice().reverse().map(function (q) { return W2(q[0], q[2] != null ? q[2] : q[1]); }));
    var ext = -1e9, cx = 0; poly.forEach(function (q) { if (q[1] > ext) { ext = q[1]; cx = q[0]; } });
    var contactY = LAP.y - ext, pyv = contactY - (m.mast || 0) * 60 + (m.mast <= 0.05 ? (m.pressure || 0) * 3 : 0);
    var qEnd = [m.mastX + qx * QL * cy, pyv + qy * QL], collide = false;
    for (var i = 0; i <= 10; i++) { var x = m.mastX + qx * QL * i / 10, y = contactY + qy * QL * i / 10; if (x > LAP.l - 6 && x < LAP.rr + 6 && y + 8 > LAP.y - 14) collide = true; }
    var dopStart = [m.mastX + bx * cy, pyv + by];
    return { yaw: yaw, cy: cy, a: a, qdx: qx * cy, qdy: qy, dx: dx * cy, dy: dy, adapter: ad, dopStart: dopStart, pivotY: pyv, qEnd: qEnd, poly: poly.map(function (q) { return [q[0], q[1] + pyv]; }), cx: cx, onLap: cx > LAP.l + 4 && cx < LAP.rr - 4, collide: collide };
  }
  /* ── realistic materials ───────────────────────────────────────────────── */
  var GEM_COLORS = { lightning_ridge_opal: '#1b2340', boulder_opal: '#6b4a2b', coober_pedy_opal: '#e6ebf1', lightning_quartz: '#e9eef4', montana_fluorite: '#9b7fd1', rock_creek_garnet: '#9a1f2e', flint_creek_rhodonite: '#d9677f', sapphire_mtn_kyanite: '#3d6fc4', cabinet_tourmaline: '#2f8f6a', idaho_zircon: '#d9a441', bitterroot_sapphire: '#5b8fd6', yogo_sapphire: '#2347b8' };
  function stoneName() { var id = ST && ST.s && ST.s.rough && ST.s.rough.specId, e = w.TMGemData && w.TMGemData.get(id); return (ST && ST.s && ST.s.name && ST.s.name.name) || (e && e.name) || String(id || '').replace(/_/g, ' '); }
  function crystalOf() { var id = ST && ST.s && ST.s.rough && ST.s.rough.specId; return w.TMCrystal ? w.TMCrystal.of(id, stoneName()) : null; }
  function gemHex() { var C = crystalOf(); if (C && C.color) return C.color;   /* (2026-10-21) the stone's own body colour — the same one the design picker & inspection table render */
    var id = ST && ST.s && ST.s.rough && ST.s.rough.specId, lv = w.TMGemLoc && w.TMGemLoc.get(id), lk = lv && lv.look; return GEM_COLORS[id] || (lk && (lk.fc || lk.c || (lk.cols && lk.cols[0]))) || '#6fb3e8'; }   // famous-locality stones use their own colour
  function shade(hex, f) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; function m(v) { return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)); } return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')'; }
  function metal(c, x0, y0, x1, y1, base) { var g = c.createLinearGradient(x0, y0, x1, y1); var b = base || '#9aa1a9'; g.addColorStop(0, shade(b, -0.45)); g.addColorStop(0.35, shade(b, 0.35)); g.addColorStop(0.55, b); g.addColorStop(1, shade(b, -0.55)); return g; }
  var BRASS = '#c9a24a', STEEL = '#9aa1a9', ALU = '#b9bec4';
  function bolt(c, x, y, r) { c.fillStyle = metal(c, x - r, y - r, x + r, y + r, STEEL); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.strokeStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.moveTo(x - r * 0.6, y); c.lineTo(x + r * 0.6, y); c.stroke(); }
  function hexNut(c, x, y, r, col) { c.fillStyle = metal(c, x - r, y - r, x + r, y + r, col || STEEL); c.beginPath(); for (var i = 0; i < 6; i++) { var a = i / 6 * TAU + Math.PI / 6; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.55); } c.closePath(); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.stroke(); }
  // a stick of metal along a line (rods, quill, dop) with a rounded cylindrical sheen
  function rod(c, x0, y0, x1, y1, w, base) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w / 2, ny = dx / L * w / 2;
    c.fillStyle = metal(c, x0 + nx, y0 + ny, x0 - nx, y0 - ny, base); c.beginPath(); c.moveTo(x0 + nx, y0 + ny); c.lineTo(x1 + nx, y1 + ny); c.lineTo(x1 - nx, y1 - ny); c.lineTo(x0 - nx, y0 - ny); c.closePath(); c.fill(); c.strokeStyle = 'rgba(0,0,0,.4)'; c.stroke();
  }
  // frosted (ground) vs polished stone fill
  // side view: the profile is split into its real facet bands (crown, girdle, pavilion), each half lit on its own
  function stoneFill(c, pts, polish, ax, ay, bx, by) {
    var t = performance.now(), n = pts.length / 2, pol = clamp(polish || 0, 0, 1), F = [];
    for (var i = 0; i < n - 1; i++) {
      var a = pts[i], b = pts[i + 1], b2 = pts[2 * n - 2 - i], a2 = pts[2 * n - 1 - i];
      var ma = [(a[0] + a2[0]) / 2, (a[1] + a2[1]) / 2], mb = [(b[0] + b2[0]) / 2, (b[1] + b2[1]) / 2];
      F.push({ p: [a, b, mb, ma], th: i * 1.3, tier: i }); F.push({ p: [ma, mb, b2, a2], th: i * 1.3 + Math.PI, tier: i + 0.5 });
    }
    c.save(); var cx = 0, cy = 0; pts.forEach(function (q) { cx += q[0]; cy += q[1]; }); cx /= pts.length; cy /= pts.length;
    c.translate(cx, cy); F.forEach(function (f) { f.p = f.p.map(function (q) { return [q[0] - cx, q[1] - cy]; }); });
    var rr = Math.max.apply(null, pts.map(function (q) { return Math.hypot(q[0] - cx, q[1] - cy); }));
    paintFacets(c, F, rr, pol, t, 1 - pol);
    c.restore();
  }
  function stagePolish() { var k = ST.s.stage, iC = ORD().indexOf('crown_polish'), iP = ORD().indexOf('pavilion_polish'); return ST.side === 'crown' ? (ST.polish.crn || 0) : (ST.polish.pav || 0) * (k >= iP ? 1 : 1); }
  function drawMachine(c, t) {
    var m = ST.m; if (m.mastX == null) m.mastX = 120; var r = rig();
    // bench + machine base (cast aluminium)
    var bg = c.createLinearGradient(0, 0, 0, 400); bg.addColorStop(0, '#15130f'); bg.addColorStop(1, '#0b0a08'); c.fillStyle = bg; c.fillRect(0, 0, 520, 400);
    c.fillStyle = '#3b2a1c'; c.fillRect(0, 352, 520, 48); c.fillStyle = 'rgba(255,255,255,.04)'; for (var w = 0; w < 6; w++) c.fillRect(0, 356 + w * 8, 520, 1);   // wooden bench
    c.fillStyle = metal(c, 0, 318, 0, 352, '#5d646c'); c.fillRect(8, 318, 500, 34); [24, 160, 300, 494].forEach(function (x) { bolt(c, x, 335, 4); });
    // mast slide rail
    c.fillStyle = metal(c, 0, 306, 0, 318, STEEL); c.fillRect(14, 306, 270, 12);
    // splash pan (black ABS) + lap with its centre nut
    c.fillStyle = '#1b1d20'; c.beginPath(); c.ellipse(LAP.cx, LAP.y + 10, LAP.r + 14, 22, 0, 0, TAU); c.fill();
    c.fillStyle = '#26292d'; c.fillRect(LAP.l - 14, LAP.y - 14, 10, 30); c.fillRect(LAP.rr + 4, LAP.y - 14, 10, 30);
    var lg = c.createLinearGradient(LAP.l, 0, LAP.rr, 0), lc = GRITS[m.lap] || '#555'; lg.addColorStop(0, shade(lc, -0.4)); lg.addColorStop(0.45, shade(lc, 0.25)); lg.addColorStop(1, shade(lc, -0.35));
    c.fillStyle = metal(c, 0, LAP.y, 0, LAP.y + 8, ALU); c.beginPath(); c.ellipse(LAP.cx, LAP.y + 4, LAP.r, 12, 0, 0, TAU); c.fill();   // master lap (alu platen)
    c.fillStyle = lg; c.beginPath(); c.ellipse(LAP.cx, LAP.y, LAP.r - 2, 10, 0, 0, TAU); c.fill();
    if (m.drip) { c.fillStyle = 'rgba(150,200,230,.18)'; c.beginPath(); c.ellipse(LAP.cx, LAP.y - 1, LAP.r - 8, 7, 0, 0, TAU); c.fill(); }
    if (m.wheel) { c.strokeStyle = 'rgba(255,255,255,.22)'; for (var i = 0; i < 7; i++) { var s = (t / 90 + i * 0.9) % TAU; c.beginPath(); c.ellipse(LAP.cx, LAP.y, 26 + i * 18, 1.5 + i * 1.2, 0, s, s + 0.7); c.stroke(); } }
    hexNut(c, LAP.cx, LAP.y - 3, 11, BRASS); c.fillStyle = metal(c, LAP.cx - 3, 0, LAP.cx + 3, 0, STEEL); c.fillRect(LAP.cx - 3, LAP.y - 10, 6, 6);   // brass lap nut on the spindle
    c.fillStyle = '#bbb'; c.font = '11px system-ui'; c.fillText(m.lap ? GRIT_LABEL[m.lap] : 'No lap fitted', LAP.cx - 50, 378);
    // drip tank on a stand with a clear tube and valve over the lap
    c.fillStyle = metal(c, 438, 0, 446, 0, STEEL); c.fillRect(440, 150, 6, 170);
    c.fillStyle = 'rgba(200,225,240,.25)'; c.fillRect(420, 112, 46, 54); c.strokeStyle = 'rgba(220,235,245,.6)'; c.strokeRect(420, 112, 46, 54);
    c.fillStyle = 'rgba(110,170,220,.55)'; c.fillRect(422, 128, 42, 36); c.fillStyle = metal(c, 0, 106, 0, 114, BRASS); c.fillRect(418, 106, 50, 7);
    c.strokeStyle = 'rgba(210,235,250,.75)'; c.lineWidth = 3; c.beginPath(); c.moveTo(430, 166); c.quadraticCurveTo(428, 200, 420, 206); c.lineTo(410, 214); c.stroke(); c.lineWidth = 1;
    c.fillStyle = metal(c, 404, 0, 418, 0, BRASS); c.fillRect(404, 210, 14, 9); c.fillStyle = m.drip ? '#3fbf6f' : '#b33'; c.beginPath(); c.arc(411, 207, 3, 0, TAU); c.fill();   // valve
    if (m.drip) for (var dd = 0; dd < 2; dd++) { var yy = (t / 5 + dd * 40) % 76; c.fillStyle = 'rgba(170,215,245,.9)'; c.beginPath(); c.ellipse(410, 222 + yy, 2, 3, 0, 0, TAU); c.fill(); }
    // mast (ground steel column) on its sliding base, with height wheel on top
    var mx = m.mastX; c.fillStyle = metal(c, mx - 22, 0, mx + 22, 0, '#5d646c'); c.fillRect(mx - 22, 296, 44, 14); bolt(c, mx - 15, 303, 3); bolt(c, mx + 15, 303, 3);
    c.fillStyle = metal(c, mx - 9, 0, mx + 9, 0, STEEL); c.fillRect(mx - 9, 40, 18, 258);
    c.fillStyle = metal(c, mx - 20, 0, mx + 20, 0, ALU); c.beginPath(); c.ellipse(mx, 34, 20, 6, 0, 0, TAU); c.fill(); c.fillRect(mx - 20, 28, 40, 6); c.beginPath(); c.ellipse(mx, 28, 20, 6, 0, 0, TAU); c.fill();
    for (var kk = 0; kk < 10; kk++) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(mx - 18 + kk * 4, 29, 1, 5); }   // knurled fine-height wheel
    // height carriage clamped on the mast, quill pivots in it
    var py = r.pivotY; c.fillStyle = metal(c, mx - 17, 0, mx + 17, 0, '#6b737b'); c.fillRect(mx - 17, py - 18, 34, 36); bolt(c, mx - 10, py - 11, 3); bolt(c, mx + 10, py + 11, 3);
    // index gear on the back end of the quill (behind the pivot), set square to the quill
    var bx = mx - r.qdx * 30, by = py - r.qdy * 30, gx = -r.qdy, gy = r.qdx; ST.gearPos = [bx, by];
    if (ST.gearSpin) ST.gearSpin = Math.max(0, ST.gearSpin - 0.04);
    var hlIdx = box && box.querySelector('#tmlp-ctl [data-k=index].hl');
    if (hlIdx) { c.strokeStyle = 'rgba(124,255,155,' + (0.5 + 0.5 * Math.sin(t / 150)) + ')'; c.lineWidth = 3; c.beginPath(); c.arc(bx, by, 30, 0, TAU); c.stroke(); c.lineWidth = 1; c.fillStyle = '#7cff9b'; c.font = '700 11px system-ui'; c.fillText('TAP', bx - 11, by - 34); }
    rod(c, mx, py, bx, by, 12, ALU);
    c.save(); c.translate(bx, by); c.rotate(Math.atan2(gy, gx)); c.fillStyle = metal(c, -24, -5, 24, 5, BRASS); c.fillRect(-24, -5, 48, 10);
    for (var ti = -22; ti <= 22; ti += 3) { var tt = ((ti + 22 + (ST.gearSpin || 0) * 30) % 45) - 22; c.fillStyle = 'rgba(80,55,10,.8)'; c.fillRect(tt, -6, 1.5, 12); } c.restore();
    c.fillStyle = '#e8d38a'; c.font = '700 10px system-ui'; c.fillText('96', bx - 6 + gx * 30, by + gy * 30 + 3);
    // quill body (anodised aluminium) with angle protractor at the pivot
    rod(c, mx, py, r.qEnd[0], r.qEnd[1], 13, r.collide ? '#c0504d' : ALU);
    c.strokeStyle = 'rgba(255,216,107,.5)'; c.beginPath(); c.arc(mx, py, 24, Math.PI / 2 - r.a, Math.PI / 2); c.stroke();
    c.fillStyle = metal(c, mx - 8, py - 8, mx + 8, py + 8, STEEL); c.beginPath(); c.arc(mx, py, 8, 0, TAU); c.fill(); bolt(c, mx, py, 4);
    c.fillStyle = '#ffd86b'; c.font = '12px system-ui'; c.fillText(m.angle + '°' + (m.adapter ? ' + 90° adapter = 0°' : '') + ' · idx ' + pad(m.index), Math.min(mx + 22, 300), py - 22);
    if (m.mounted) {
      if (r.adapter) {   // 90° brass dop adapter: plugs into the quill, turns the dop square to it
        rod(c, r.qEnd[0], r.qEnd[1], r.dopStart[0], r.dopStart[1], 13, BRASS);
        c.fillStyle = metal(c, r.dopStart[0] - 9, 0, r.dopStart[0] + 9, 0, BRASS); c.fillRect(r.dopStart[0] - 9, r.dopStart[1] - 9, 18, 18); bolt(c, r.dopStart[0], r.dopStart[1] - 2, 3);
      }
      var o0 = r.adapter ? r.dopStart : r.qEnd;
      var cEx = o0[0] + r.dx * 6, cEy = o0[1] + r.dy * 6; rod(c, o0[0], o0[1], cEx, cEy, 15, STEEL);
      var dEx = o0[0] + r.dx * DL, dEy = o0[1] + r.dy * DL; rod(c, cEx, cEy, dEx, dEy, 6, BRASS);
      if (ST.side === 'crown') { var nx = -r.dy, ny = r.dx; c.fillStyle = metal(c, dEx - 8, dEy - 8, dEx + 8, dEy + 8, BRASS); c.beginPath(); c.moveTo(dEx - r.dx * 10 + nx * 4, dEy - r.dy * 10 + ny * 4); c.lineTo(dEx + nx * 11, dEy + ny * 11); c.lineTo(dEx - nx * 11, dEy - ny * 11); c.lineTo(dEx - r.dx * 10 - nx * 4, dEy - r.dy * 10 - ny * 4); c.closePath(); c.fill(); }   // cone dop
      c.fillStyle = '#7a1f17'; c.beginPath(); c.arc(dEx - r.dx * 1, dEy - r.dy * 1, 6, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,150,120,.35)'; c.beginPath(); c.arc(dEx - r.dx * 2, dEy - r.dy * 2 - 1, 2.5, 0, TAU); c.fill();
      stoneFill(c, r.poly, stagePolish(), r.poly[0][0], r.poly[0][1], r.cx, LAP.y);
      var touching = m.mast <= 0.05 && r.onLap && !r.collide;
      if (touching && m.wheel && ST.ptr) { var n = 2 + Math.round((m.pressure || 0) * 8); for (var s2 = 0; s2 < n; s2++) { c.fillStyle = m.drip ? 'rgba(170,200,220,.8)' : 'rgba(255,220,150,.9)'; c.fillRect(r.cx + (Math.random() - 0.3) * 40, LAP.y - Math.random() * 12, 2, 2); } }
    }
    if (r.collide) { c.fillStyle = '#ff9a9a'; c.font = '700 12px system-ui'; c.fillText('⚠ Quill hits the splash pan — slide the mast left', 16, 44); }
    else if (m.mounted && !r.onLap) { c.fillStyle = '#ffd86b'; c.font = '700 12px system-ui'; c.fillText('Stone is off the lap — move the mast', 16, 44); }
    // top-down inset: mast, quill swinging in its arc, lap with brass centre nut
    c.save(); c.translate(300, 64); c.beginPath(); c.rect(-116, -56, 172, 112); c.clip(); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(-116, -56, 172, 112);
    c.fillStyle = '#1b1d20'; c.beginPath(); c.arc(0, 0, 52, 0, TAU); c.fill();
    var tg = c.createRadialGradient(-10, -10, 4, 0, 0, 46); tg.addColorStop(0, shade(lc, 0.25)); tg.addColorStop(1, shade(lc, -0.3)); c.fillStyle = tg; c.beginPath(); c.arc(0, 0, 46, 0, TAU); c.fill();
    if (m.wheel) { c.strokeStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(0, 0, 30, t / 200, t / 200 + 1.2); c.stroke(); c.beginPath(); c.arc(0, 0, 18, t / 200 + 3, t / 200 + 4); c.stroke(); }
    hexNut(c, 0, 0, 7, BRASS);
    var sc = 46 / LAP.r, mxT = (m.mastX - LAP.cx) * sc, reach = (r.cx - m.mastX) / Math.max(0.2, r.cy) * sc;
    var sx = mxT + reach * Math.cos(r.yaw), sy = reach * Math.sin(r.yaw);
    c.strokeStyle = 'rgba(255,255,255,.18)'; c.setLineDash([3, 3]); c.beginPath(); c.arc(mxT, 0, Math.abs(reach), -0.6, 0.6); c.stroke(); c.setLineDash([]);
    ST.trail = (ST.trail || []).concat(ST.ptr ? [[sx, sy]] : []).slice(-25);
    c.strokeStyle = 'rgba(124,255,155,.5)'; c.beginPath(); ST.trail.forEach(function (q, i) { i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.stroke();
    rod(c, mxT, 0, sx, sy, 5, ALU); c.fillStyle = metal(c, mxT - 6, -6, mxT + 6, 6, STEEL); c.beginPath(); c.arc(mxT, 0, 6, 0, TAU); c.fill();
    c.fillStyle = gemHex(); c.beginPath(); c.arc(sx, sy, 4.5, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.stroke();
    c.fillStyle = '#a99d84'; c.font = '10px system-ui'; c.fillText('from above', -112, 52); c.restore();
    if (ST.flash && ST.flash.t-- > 0) { c.fillStyle = ST.flash.c; c.font = '700 15px system-ui'; c.textAlign = 'center'; c.fillText(ST.flash.m, 260, 150); c.textAlign = 'left'; }
  }
  function drawGauge(c, z) {
    var x = 498, y0 = 120, h = 170, p = ST.m.pressure || 0;
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(x - 8, y0, 16, h);
    c.fillStyle = 'rgba(124,255,155,.45)'; c.fillRect(x - 8, y0 + h * z[0], 16, h * (z[1] - z[0]));
    c.fillStyle = 'rgba(255,100,100,.3)'; c.fillRect(x - 8, y0 + h * z[1], 16, h * (1 - z[1]));
    c.fillStyle = p < z[0] ? '#9fd0ff' : p > z[1] ? '#ff6b6b' : '#7cff9b'; c.fillRect(x - 12, y0 + h * p - 2, 24, 4);
    c.fillStyle = '#a99d84'; c.font = '10px system-ui'; c.textAlign = 'center'; c.fillText('PRESSURE', x - 4, y0 - 6); c.textAlign = 'left';
  }
  function drawGemSide(c, x, y, r) {
    var prof = stoneProfile().pts, s = r / 20, poly = [];
    prof.forEach(function (q) { poly.push([x + (q[0] - 20) * s, y - q[1] * s]); }); prof.slice().reverse().forEach(function (q) { poly.push([x + (q[0] - 20) * s, y + (q[2] != null ? q[2] : q[1]) * s]); });
    stoneFill(c, poly, stagePolish(), x - r, y - r, x + r, y + r);
  }
  // top view: girdle outline, pavilion/crown facets as they're cut, sparkle with polish
  /* ── gem rendering: real facet layouts, light moving through the stone ───────────
     Each facet is lit from a light that slowly circles the stone (as if you tilt it in your
     hand): facets facing the light flash bright, the ones opposite go dark (extinction).
     Polished facets get hard specular flashes with star-shaped glints and a little spectral
     fire; ground facets stay soft and frosted until they're polished. */
  function poly(c, pts) { c.beginPath(); pts.forEach(function (q, i) { i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); }
  function P(a, rr) { return [Math.cos(a) * rr, Math.sin(a) * rr]; }
  function facetLight(theta, tier, t) {
    var L = t * 0.00055, tilt = Math.sin(t * 0.0009) * 0.9;
    var d = Math.cos(theta - L) * (0.55 + 0.45 * Math.cos(tier * 1.7 + tilt * 2));
    var d2 = Math.cos(theta * 2 + L * 1.6 + tier) * 0.35;      // internal reflections off the pavilion
    return clamp(0.5 + 0.5 * (d * 0.75 + d2), 0, 1);
  }
  function drawGlint(c, x, y, s, a) {
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a;
    var g = c.createRadialGradient(x, y, 0, x, y, s * 0.5); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, s * 0.5, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1;
    [[s, 0], [0, s], [s * 0.45, s * 0.45], [s * 0.45, -s * 0.45]].forEach(function (v, i) { var k = i < 2 ? 1 : 0.55; var lg = c.createLinearGradient(x - v[0] * k, y - v[1] * k, x + v[0] * k, y + v[1] * k); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); c.strokeStyle = lg; c.beginPath(); c.moveTo(x - v[0] * k, y - v[1] * k); c.lineTo(x + v[0] * k, y + v[1] * k); c.stroke(); });
    c.restore();
  }
  function paintFacets(c, facets, r, polish, t, frost) {
    var col = gemHex(), glints = [];
    facets.forEach(function (f, i) {
      var b = facetLight(f.th, f.tier, t + i * 37);
      var spec = Math.pow(b, 7) * polish;                        // hard flash only when polished
      var base = -0.62 + b * (0.75 + 0.35 * polish);              // dark extinction → bright body colour
      c.fillStyle = shade(col, clamp(base, -0.85, 0.65)); poly(c, f.p); c.fill();
      if (spec > 0.05) { c.fillStyle = 'rgba(255,255,255,' + (spec * 0.85) + ')'; poly(c, f.p); c.fill(); }
      if (spec > 0.55) { var cx = 0, cy = 0; f.p.forEach(function (q) { cx += q[0]; cy += q[1]; }); glints.push([cx / f.p.length, cy / f.p.length, spec]); }
      if (frost > 0.02) { c.fillStyle = 'rgba(232,236,240,' + (0.5 * frost) + ')'; poly(c, f.p); c.fill(); }
      c.strokeStyle = 'rgba(255,255,255,' + (0.18 + 0.35 * polish) + ')'; c.lineWidth = 0.7; poly(c, f.p); c.stroke();
    });
    // spectral fire: tiny flecks of colour where light splits inside a polished stone
    if (polish > 0.6) for (var k = 0; k < 5; k++) { var a = t * 0.0013 + k * 2.4, rr = r * (0.25 + 0.5 * Math.abs(Math.sin(t * 0.0007 + k))); var al = Math.pow(Math.max(0, Math.sin(t * 0.004 + k * 1.9)), 6) * polish;
      if (al > 0.05) { c.fillStyle = 'hsla(' + ((t * 0.05 + k * 70) % 360) + ',100%,65%,' + al + ')'; c.beginPath(); c.arc(Math.cos(a) * rr, Math.sin(a) * rr, 1.6, 0, TAU); c.fill(); } }
    glints.sort(function (a, b) { return b[2] - a[2]; }).slice(0, 3).forEach(function (g) { drawGlint(c, g[0], g[1], r * 0.5 * g[2], Math.min(1, g[2])); });
  }
  function roundFacets(r, crownStage, pavStage) {
    var F = [], E = Math.PI / 4, rt = r * 0.56, rs = r * 0.8;
    if (crownStage > 0) {
      var tv = []; for (var i = 0; i < 8; i++) tv.push(P(i * E + E / 2, rt));
      F.push({ p: tv, th: 0, tier: 0 });                                                   // table
      for (var j = 0; j < 8; j++) {
        var a0 = j * E + E / 2, a1 = a0 + E, am = a0 + E / 2;
        F.push({ p: [tv[j], tv[(j + 1) % 8], P(am, rs)], th: am, tier: 1 });                // star
        F.push({ p: [P(a0 - E / 2, rs), tv[j], P(a0 + E / 2, rs), P(a0, r)], th: a0, tier: 2 });   // bezel (kite)
        F.push({ p: [P(am, rs), P(am, r), P(am - E / 2, r)], th: am - 0.2, tier: 3 });       // upper girdle pair
        F.push({ p: [P(am, rs), P(am + E / 2, r), P(am, r)], th: am + 0.2, tier: 3 });
      }
    } else {
      // looking through the table at the pavilion: mains meet in the culet, girdle facets around the edge
      var n = Math.max(1, Math.round(8 * Math.min(1, pavStage)));
      for (var k = 0; k < 8; k++) { var b0 = k * E, b1 = b0 + E, bm = b0 + E / 2;
        if (k < n) { F.push({ p: [[0, 0], P(b0, r * 0.82), P(bm, r), P(b1, r * 0.82)], th: bm, tier: 1 }); F.push({ p: [P(b0, r * 0.82), P(b0, r), P(bm, r)], th: bm - 0.3, tier: 2 }); F.push({ p: [P(b1, r * 0.82), P(bm, r), P(b1, r)], th: bm + 0.3, tier: 2 }); }
        else F.push({ p: [[0, 0], P(b0, r), P(b1, r)], th: bm, tier: 0 });
      }
    }
    return F;
  }
  function triFacets(r, crownStage, pavStage) {
    var F = [], V = function (k, s) { return [0, 1, 2].map(function (i) { return P(-Math.PI / 2 + i * TAU / 3, r * s); }); };
    var rings = crownStage > 0 ? [1, 0.8, 0.6] : (pavStage > 0.5 ? [1, 0.72, 0.45, 0.0001] : [1, 0.6, 0.0001]);
    for (var j = 0; j < rings.length - 1; j++) { var A = V(0, rings[j]), B = V(0, rings[j + 1]);
      for (var i = 0; i < 3; i++) { var i2 = (i + 1) % 3; F.push({ p: [A[i], A[i2], B[i2], B[i]], th: -Math.PI / 2 + (i + 0.5) * TAU / 3, tier: j + 1 }); } }
    if (crownStage > 0) F.push({ p: V(0, rings[rings.length - 1]), th: 0, tier: 0 });   // triangular table
    return F;
  }
  function drawGemTop(c, x, y, r, polish, t, final) {
    if (ST && isCab()) return drawCabTop(c, x, y, r, polish, t, final);
    c.save(); c.translate(x, y);
    var tri = ST && ST.s && D().tri, rect = ST && ST.s && D().rect, shape = ST && ST.cut ? (ST.cut.girdle || 0) : 1; if (final) shape = 1;
    var crn = final ? 1 : (ST && ST.facetsDone ? (ST.facetsDone.crn || 0) / 32 : 0), pav = final ? 1 : (ST && ST.facetsDone ? (ST.facetsDone.pav || 0) / 24 : 0);
    var pol = final ? 1 : clamp(polish || 0, 0, 1);
    c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 8; c.fillStyle = shade(gemHex(), -0.6);
    if (rect) poly(c, rectRing(r, 1)); else if (tri) poly(c, [0, 1, 2].map(function (i) { return P(-Math.PI / 2 + i * TAU / 3, r); })); else { c.beginPath(); c.arc(0, 0, r, 0, TAU); }
    c.fill(); c.restore();
    if (shape < 0.98 && !final) {    // still rough-shaped: a lumpy, frosted crystal
      var col = gemHex(), g = c.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r * 1.1); g.addColorStop(0, shade(col, 0.35)); g.addColorStop(1, shade(col, -0.5));
      c.fillStyle = g; c.beginPath(); for (var i = 0; i < 11; i++) { var a = i / 11 * TAU, rr = r * (0.88 + (1 - shape) * (((i * 37) % 10) / 35)); i ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); c.fill();
      c.fillStyle = 'rgba(232,236,240,.35)'; c.fill(); c.restore(); return;
    }
    var F = rect ? rectFacets(r, crn, pav) : tri ? triFacets(r, crn, pav) : roundFacets(r, crn, pav);
    paintFacets(c, F, r, pol, t, final ? 0 : 1 - pol);
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; if (rect) { poly(c, rectRing(r, 1)); c.stroke(); } else if (tri) { poly(c, [0, 1, 2].map(function (i) { return P(-Math.PI / 2 + i * TAU / 3, r); })); c.stroke(); } else { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); }
    c.restore();
  }
  function drawCabTop(c, x, y, r, polish, t, final) {   // a cabochon seen from above; opal shows play-of-colour
    var shape = final ? 1 : (ST.cut.girdle || 0), dm = final ? 1 : (ST.cut.dome || 0), pol = final ? 1 : clamp(ST.polish.cab || 0, 0, 1), oval = D().oval, opal = isOpal(ST.s.rough && ST.s.rough.specId), col = gemHex();
    var rx = r * (oval ? 1.25 : 1), ry = r * (oval ? 0.85 : 1);
    c.save(); c.translate(x, y);
    c.beginPath(); if (shape < 0.98) { for (var i = 0; i < 12; i++) { var a = i / 12 * TAU, k = 0.88 + (1 - shape) * (((i * 37) % 10) / 30); i ? c.lineTo(Math.cos(a) * rx * k, Math.sin(a) * ry * k) : c.moveTo(Math.cos(a) * rx * k, Math.sin(a) * ry * k); } c.closePath(); } else c.ellipse(0, 0, rx, ry, 0, 0, TAU);
    var g = c.createRadialGradient(-rx * 0.35, -ry * 0.4, 1, 0, 0, Math.max(rx, ry) * 1.05); g.addColorStop(0, shade(col, 0.25 + 0.3 * dm)); g.addColorStop(1, shade(col, -0.55)); c.fillStyle = g; c.fill();
    c.save(); c.clip();
    if (opal) {   // play-of-colour: patches of spectral colour that shift with the light (stronger as it's polished)
      var seed = (ST.s.id || 'o').length, n = 22, lt = t / 1500;
      for (var j = 0; j < n; j++) { var px = Math.sin(j * 12.9 + seed) * rx * 0.85, py = Math.cos(j * 7.3 + seed * 2) * ry * 0.85, hue = (j * 47 + lt * 60 + px * 2) % 360, al = (0.18 + 0.55 * pol) * (0.5 + 0.5 * Math.sin(lt * 2 + j));
        var pr = r * (0.18 + ((j * 13) % 7) / 30); var pg = c.createRadialGradient(px, py, 0, px, py, pr); pg.addColorStop(0, 'hsla(' + hue + ',95%,60%,' + al.toFixed(2) + ')'); pg.addColorStop(1, 'hsla(' + hue + ',95%,60%,0)'); c.fillStyle = pg; c.fillRect(-rx, -ry, rx * 2, ry * 2); }
    }
    if (dm > 0 && dm < 1 || (dm >= 1 && pol < 0.6)) { c.strokeStyle = 'rgba(255,255,255,' + (0.18 * (1 - pol)).toFixed(2) + ')'; for (var q = 1; q <= 5; q++) { c.beginPath(); c.ellipse(0, 0, rx * q / 6, ry * q / 6, 0, 0, TAU); c.stroke(); } }   // grinding rings until smoothed
    if (pol < 1) { c.fillStyle = 'rgba(230,234,240,' + (0.38 * (1 - pol)).toFixed(2) + ')'; c.fillRect(-rx, -ry, rx * 2, ry * 2); }   // frosted until polished
    var hl = c.createRadialGradient(-rx * 0.35, -ry * 0.45, 0, -rx * 0.35, -ry * 0.45, r * 0.5); hl.addColorStop(0, 'rgba(255,255,255,' + (0.15 + 0.6 * pol * dm).toFixed(2) + ')'); hl.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = hl; c.fillRect(-rx, -ry, rx * 2, ry * 2);
    c.restore(); c.strokeStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.stroke(); c.restore();
  }
  var lastT = 0;
  function loop(t) {
    raf = requestAnimationFrame(loop); if (!ST || !ST.ctx) return; t = t || performance.now();
    var dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0; lastT = t;
    var c = ST.ctx; c.clearRect(0, 0, 520, 400); c.fillStyle = '#0a0907'; c.fillRect(0, 0, 520, 400);
    if (ST.H && ST.H.draw) ST.H.draw(c, t, dt);
    var el = Math.round((t - ST.stageT0) / 1000); c.fillStyle = '#665f52'; c.font = '11px system-ui'; c.fillText('⏱ ' + el + 's', 470, 392);
  }

  function colorOf(id) { var lv = w.TMGemLoc && w.TMGemLoc.get(id), lk = lv && lv.look; var e = w.TMGemData && w.TMGemData.get(id), hx = e && /#[0-9a-f]{6}/i.exec(String(e.art || '')); return GEM_COLORS[id] || (lk && (lk.fc || lk.c || (lk.cols && lk.cols[0]))) || (hx && hx[0]) || '#6fb3e8'; }
  w.TMLapidary = { colorOf: colorOf, open: open, close: close, _sim: sim, _st: function () { return ST; } };
})(window, document);
