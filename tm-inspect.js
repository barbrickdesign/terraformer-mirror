/* ─────────────────────────────────────────────────────────────────────────────
   tm-inspect.js — 🔎 the inspection table (Ryan 2026-10-20).

   Everything you own laid out on a felt-topped table: rough crystals, specimens and cut gems. Swipe the
   carousel to pick one; it comes up into the light on a turntable in real 3D. Drag to turn it, pinch to zoom.
   Tap 🔍 Loupe to examine it at 10×:
     • cut gems  — every MEET POINT (where facets come together) is marked: green = sharp meet, amber = slightly
                   off, red = a gap or overrun; plus polish, inclusions (feathers, crystals, needles) and an
                   overall fineness grade;
     • rough & specimens — hardness, lustre, refractive index, habit, colour, and how clean the crystal is.
   The cut gem is the same true 3D solid as on the faceting bench (tm-facet3d.js), cut with the accuracy of the
   lapidary who made it (craftsmanship → how far the facets miss their meets).
     TMInspect.open({ select?: instanceId })
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMInspect) return;
  function api() { return w.cfgGame && w.cfgGame._api; }
  function me() { try { return w.cfgGame.getPlayer(); } catch (_) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var S = { items: [], i: 0, filter: 'all', view: null, loupe: false };

  function css() {
    if (d.getElementById('tmin-css')) return;
    var s = d.createElement('style'); s.id = 'tmin-css';
    s.textContent = '#tmin{position:fixed;inset:0;z-index:100650;background:radial-gradient(ellipse at 50% 20%,#2a2116,#0b0907 70%);color:#f2e6c8;font:13px system-ui,sans-serif;display:flex;flex-direction:column;touch-action:none}'
      + '#tmin .top{flex:none;display:flex;align-items:center;gap:8px;padding:max(8px,env(safe-area-inset-top)) 10px 8px;border-bottom:1px solid rgba(255,216,107,.2)}'
      + '#tmin .top b{flex:1;color:#ffd86b;font-size:16px}#tmin button{font:inherit}'
      + '#tmin .tb{min-height:42px;min-width:42px;padding:8px 12px;border-radius:9px;border:1px solid rgba(255,215,0,.5);background:rgba(255,215,0,.08);color:#ffd700;font-weight:700;cursor:pointer}'
      + '#tmin .tb.on{background:rgba(124,255,155,.18);border-color:#7cff9b;color:#bfffd0}#tmin .x{border-color:rgba(220,70,80,.7);background:rgba(160,40,55,.9);color:#fff}'
      + '#tmin .flt{flex:none;display:flex;gap:6px;padding:6px 10px;overflow-x:auto;scrollbar-width:none}#tmin .flt::-webkit-scrollbar{display:none}#tmin .flt button{padding:6px 12px;border-radius:999px;border:1px solid rgba(255,216,107,.3);background:rgba(255,255,255,.04);color:#e9dcb8;cursor:pointer;white-space:nowrap;min-height:36px}#tmin .flt button.on{background:rgba(255,216,107,.18);color:#ffd86b;border-color:#ffd86b}'
      + '#tmin .stage{flex:1;min-height:0;position:relative}#tmin .stage canvas{display:block;width:100%;height:100%}'
      + '#tmin .card{position:absolute;right:10px;top:10px;width:min(300px,46%);max-height:calc(100% - 20px);overflow:auto;background:rgba(14,11,8,.82);border:1px solid rgba(255,216,107,.35);border-radius:12px;padding:10px 12px;backdrop-filter:blur(4px)}'
      + '#tmin .card h4{margin:0 0 4px;color:#ffd86b;font-size:15px}#tmin .card table{width:100%;border-collapse:collapse;font-size:12px}#tmin .card td{padding:3px 2px;border-bottom:1px solid rgba(255,255,255,.07);vertical-align:top}#tmin .card td:first-child{color:#a99d84;width:45%}'
      + '#tmin .grade{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:900;margin:4px 0}'
      + '#tmin .table{flex:none;position:relative;padding:10px 44px calc(12px + env(safe-area-inset-bottom));background:linear-gradient(180deg,#2f4a2f 0,#1f331f 60%,#152515);border-top:6px solid #5a3a20;box-shadow:inset 0 10px 18px rgba(0,0,0,.5)}'
      + '#tmin .row{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding:6px 2px 4px;scrollbar-width:none;touch-action:pan-x}#tmin .row::-webkit-scrollbar{display:none}'
      + '#tmin .it{flex:0 0 84px;scroll-snap-align:center;height:104px;border-radius:12px;background:radial-gradient(circle at 50% 35%,rgba(255,255,255,.12),rgba(0,0,0,.25));border:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;cursor:pointer;transition:transform .2s,box-shadow .2s;padding:4px;text-align:center}'
      + '#tmin .it.on{transform:translateY(-8px) scale(1.06);border-color:#ffd86b;box-shadow:0 10px 18px rgba(0,0,0,.55),0 0 14px rgba(255,216,107,.45)}#tmin .it .n{font-size:10.5px;line-height:1.15;color:#e9dcb8;max-height:2.3em;overflow:hidden}#tmin .it .k{font-size:9px;color:#a99d84}'
      + '#tmin .arr{position:absolute;top:50%;transform:translateY(-50%);width:36px;height:52px;border-radius:10px;border:1px solid rgba(255,216,107,.4);background:rgba(0,0,0,.45);color:#ffd86b;font-size:22px;cursor:pointer}'
      + '#tmin .hint{position:absolute;left:10px;bottom:10px;font-size:11px;color:#cbbd9c;text-shadow:0 1px 3px #000;pointer-events:none}'
      + '#tmin .card.min table,#tmin .card.min .tb,#tmin .card.min > div{display:none}@media (max-width:640px){#tmin .card{left:8px;right:8px;top:auto;bottom:8px;width:auto;max-height:36%;font-size:12px}#tmin .it{flex-basis:76px;height:96px}}';
    d.head.appendChild(s);
  }
  function close() { stopView(); var o = d.getElementById('tmin'); if (o) o.remove(); }
  function stopView() { if (S.view && S.view.stop) try { S.view.stop(); } catch (_) {} S.view = null; }

  function open(opts) {
    opts = opts || {}; var p = me(); if (!p || !api()) return;
    css(); close(); S.loupe = false;
    var o = d.createElement('div'); o.id = 'tmin';
    o.innerHTML = '<div class="top"><b>🔎 Inspection table</b><button class="tb" id="tmin-loupe">🔍 Loupe</button><button class="tb x" id="tmin-x" aria-label="Close">✕</button></div>'
      + '<div class="flt" id="tmin-f"></div><div class="stage" id="tmin-st"><div class="hint" id="tmin-h">Loading your stones…</div></div>'
      + '<div class="table"><button class="arr" id="tmin-l" style="left:6px">‹</button><div class="row" id="tmin-row"></div><button class="arr" id="tmin-r" style="right:6px">›</button></div>';
    d.body.appendChild(o);
    o.querySelector('#tmin-x').onclick = close;
    o.querySelector('#tmin-l').onclick = function () { pick(S.i - 1); };
    o.querySelector('#tmin-r').onclick = function () { pick(S.i + 1); };
    o.querySelector('#tmin-loupe').onclick = function () { S.loupe = !S.loupe; this.classList.toggle('on', S.loupe); show(); };
    d.addEventListener('keydown', key);
    var q = '?userId=' + encodeURIComponent(p.userId);
    Promise.all([api().get('/gems/cut' + q).catch(function () { return {}; }), api().get('/gems/rough' + q).catch(function () { return {}; }), api().get('/specimens' + q).catch(function () { return {}; })]).then(function (R) {
      var L = [];
      (R[0].cutGems || []).forEach(function (g) { L.push({ kind: 'cut', id: g.instanceId, name: g.gemName || g.name || g.specId, raw: g }); });
      (R[1].roughGems || []).forEach(function (g) { L.push({ kind: 'rough', id: g.instanceId, name: (g.gemName || g.specId) + ' rough', raw: g }); });
      (R[2].specimens || []).forEach(function (g) { L.push({ kind: 'spec', id: g.instanceId, name: g.name || g.specId, raw: g }); });
      S.items = L; renderFilters(); renderRow();
      var at = opts.select ? list().findIndex(function (x) { return x.id === opts.select; }) : 0; pick(at < 0 ? 0 : at);
    });
  }
  function key(e) { if (!d.getElementById('tmin')) { d.removeEventListener('keydown', key); return; } if (e.key === 'ArrowRight') pick(S.i + 1); else if (e.key === 'ArrowLeft') pick(S.i - 1); else if (e.key === 'Escape') close(); }
  function list() { return S.items.filter(function (x) { return S.filter === 'all' || x.kind === S.filter; }); }
  function renderFilters() {
    var c = function (k) { return S.items.filter(function (x) { return k === 'all' || x.kind === k; }).length; };
    var f = d.getElementById('tmin-f'); f.innerHTML = [['all', '🗃️ All'], ['cut', '💎 Cut gems'], ['rough', '🪨 Rough'], ['spec', '🏛️ Specimens']].map(function (q) { return '<button data-f="' + q[0] + '" class="' + (S.filter === q[0] ? 'on' : '') + '">' + q[1] + ' (' + c(q[0]) + ')</button>'; }).join('');
    f.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { S.filter = b.getAttribute('data-f'); renderFilters(); renderRow(); pick(0); }; });
  }
  function thumb(x) { var h = ''; try { h = w.tmGemImg ? w.tmGemImg(x.raw, 56) : ''; } catch (_) {} return h || '<span style="font-size:34px">' + esc(x.raw.icon || (x.kind === 'cut' ? '💎' : '🪨')) + '</span>'; }
  function renderRow() {
    var row = d.getElementById('tmin-row'), L = list();
    row.innerHTML = L.length ? L.map(function (x, i) { return '<div class="it" data-i="' + i + '">' + thumb(x) + '<div class="n">' + esc(x.name) + '</div><div class="k">' + (x.kind === 'cut' ? (x.raw.carats || '?') + ' ct · ' + esc(x.raw.quality || '') : x.kind === 'rough' ? (x.raw.roughCarats || '?') + ' ct rough' : 'specimen') + '</div></div>'; }).join('')
      : '<div style="color:#cbbd9c;padding:20px">Nothing here yet — mine rough gems, cut them on the bench, or find specimens.</div>';
    row.querySelectorAll('[data-i]').forEach(function (e) { e.onclick = function () { pick(Number(e.getAttribute('data-i'))); }; });
  }
  function pick(i) {
    var L = list(); if (!L.length) { stopView(); var h0 = d.getElementById('tmin-h'); if (h0) h0.textContent = 'No stones to inspect yet.'; return; }
    S.i = (i + L.length) % L.length;
    var row = d.getElementById('tmin-row'); row.querySelectorAll('.it').forEach(function (e, k) { e.classList.toggle('on', k === S.i); });
    var el = row.children[S.i]; if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    show();
  }

  /* ── what's on the turntable ── */
  function show() {
    var x = list()[S.i], st = d.getElementById('tmin-st'); if (!x || !st) return; S.curX = x;
    stopView(); st.innerHTML = '<div class="hint">Drag to turn · pinch / wheel to zoom' + (S.loupe ? ' · 🔍 10× loupe' : '') + '</div><div class="card" id="tmin-card"></div>';
    var holder = d.createElement('div'); holder.style.cssText = 'position:absolute;inset:0'; st.insertBefore(holder, st.firstChild);
    if (x.kind === 'cut') cutView(holder, x); else rawView(holder, x);
  }
  function grade(score) { return score >= 0.93 ? ['Exceptional', '#7cff9b'] : score >= 0.85 ? ['Excellent', '#9be29b'] : score >= 0.74 ? ['Very good', '#ffd86b'] : score >= 0.6 ? ['Good', '#ffb35c'] : ['Fair', '#ff8a8a']; }
  var INCL = { AAA: 0, AA: 1, A: 2, B: 4, C: 7 }, KINDS = ['feather', 'crystal', 'needle', 'cloud', 'fingerprint'];
  function cutView(host, x) {
    var g = x.raw, cs = Number(g.craftsmanship) || (g.cutBy === 'gem_bot' || g.cutBy === 'gembot' ? 92 : 80), err = clamp((100 - cs) / 50, 0, 1) * (g.cutBy === 'gem_bot' || g.cutBy === 'gembot' ? 0.35 : 1);   // a Gem Bot indexes far more precisely than a hand
    var design = /emerald|step/i.test(g.design || g.designName || '') ? (/tri/i.test(g.design || '') ? 'tri_step' : 'emerald_step') : 'round_brilliant';
    var nIncl = INCL[g.quality] != null ? INCL[g.quality] : 2, color = (w.TMLapidary && w.TMLapidary.colorOf) ? w.TMLapidary.colorOf(g.specId) : '#6fb3e8';
    // (2026-10-21) the same stone as its picture: its real design's facet table and its real optics (body colour deepened
    // by colour depth, Beer–Lambert, like the ray tracer) — not a generic round brilliant in a flat colour
    var OP = w.tmGemOptics ? w.tmGemOptics(Object.assign({ kind: 'cut' }, g, { name: x.name })) : null, optic = OP && OP.gem && OP.gem.color ? OP.gem : null;
    var bench = /^(round_brilliant|emerald_step|tri_step)$/.test(String(g.design || '')) && !(g.cutBy === 'gembot' || g.cutBy === 'gem_bot');
    if (bench) design = g.design;
    loadF3().then(function (F3) { if (!host.isConnected) return; var custom = null;
      if (!bench && OP && OP.tiers && w.TMGemRender && w.TMGemRender.planes && F3.buildFromPlanes) { var PL = w.TMGemRender.planes(OP.tiers); if (PL) custom = { planes: PL, name: OP.designName }; }
      var o3 = { design: design, custom: custom, optic: optic, err: err, seed: g.instanceId, color: color, incl: nIncl, polish: clamp(cs / 100, 0.5, 1), loupe: S.loupe };
      // (Ryan 2026-10-21) the normal view is the same ray-traced stone as the design picker — refraction, total internal
      // reflection, dispersion fire and Beer–Lambert colour; the 🔍 loupe switches to the technical view with the meet points
      var RT = !S.loupe && w.TMGemRender && w.TMGemRender.view && OP && OP.tiers ? true : false, cvR = null, vR = null;
      if (RT) { cvR = d.createElement('canvas'); cvR.style.cssText = 'display:block;width:100%;height:100%;cursor:grab;background:#0d0a07'; host.appendChild(cvR);
        vR = w.TMGemRender.view(cvR, { design: OP.tiers, gem: optic || x.name, bg: 0.06, maxPx: /Mobile|Android|iPhone/i.test(navigator.userAgent) ? 640 : 900 }); if (!vR) { cvR.remove(); RT = false; } }
      var onInfo = function (info) {
      var meetsPct = info.meets ? info.good / info.meets : 1, polish = clamp(cs / 100, 0, 1), clarity = 1 - nIncl * 0.08;
      var score = clamp(meetsPct * 0.45 + polish * 0.3 + clarity * 0.25, 0, 1), gr = grade(score);
      card('💎 ' + esc(x.name), '<span class="grade" style="background:' + gr[1] + '22;color:' + gr[1] + ';border:1px solid ' + gr[1] + '">Fineness: ' + gr[0] + '</span>', [
        ['Cut', (g.designName || info.name) + ' · ' + info.facets + ' facets'], ['Weight', (g.carats || '?') + ' ct' + (g.weightKept ? ' (kept ' + g.weightKept + '% of the planned weight)' : '')],
        ['Colour grade', (g.quality || '?') + (g.qualityLabel ? ' — ' + g.qualityLabel : '')],
        ['Meet points', info.good + ' of ' + info.meets + ' sharp (' + Math.round(meetsPct * 100) + '%)' + (info.bad ? ' · ' + info.bad + ' open / overrun' : '')],
        ['Polish', Math.round(polish * 100) + '% — ' + (polish > 0.92 ? 'mirror, no lap marks' : polish > 0.8 ? 'fine, faint lap lines under the loupe' : 'visible scratches on some facets')],
        ['Inclusions', nIncl ? nIncl + ' — ' + KINDS.slice(0, Math.min(nIncl, 5)).join(', ') + (nIncl <= 1 ? ' (eye-clean)' : nIncl <= 3 ? ' (slightly included)' : ' (included)') : 'none seen at 10× (loupe clean)'],
        ['Cut by', g.cutBy === 'gem_bot' || g.cutBy === 'gembot' ? '🤖 Gem Bot' : g.cutBy === 'lapidary' ? '🧑‍🔧 hand cut (' + cs + '% craftsmanship)' : 'camp jeweler'], ['Value', (g.goldValue || 0).toLocaleString() + ' gold']],
        S.loupe ? '<div style="font-size:11px;color:#cbbd9c;margin-top:6px">🔍 Loupe: <span style="color:#7cff9b">●</span> sharp meet · <span style="color:#ffd86b">●</span> slightly off · <span style="color:#ff6b6b">●</span> gap / overrun · dark specks = inclusions</div>' : '<div style="font-size:11px;color:#a99d84;margin-top:6px">Ray-traced face-up view — drag to rock the stone and watch it light up. Tap 🔍 Loupe to examine the meets, polish and inclusions at 10×.</div>');
      };
      if (RT) { S.view = { stop: function () { vR.stop(); } }; onInfo(infoOf(F3, o3)); }
      else S.view = gemScene(host, F3, o3, onInfo);
    }).catch(function (e) { card('💎 ' + esc(x.name), '', [['3D', 'not available on this device (' + esc(e.message || e) + ')']]); });
  }
  function rawView(host, x) {
    var g = x.raw, e = w.TMGemData && w.TMGemData.get(g.specId || g.name);
    try { if (w.TMGemView && w.TMGemView.mount) S.view = w.TMGemView.mount(host, g, {}); } catch (_) {}
    var q = g.quality, rows = [['Kind', x.kind === 'spec' ? 'Mineral specimen' : 'Rough gem crystal'], ['Weight', g.roughCarats ? g.roughCarats + ' ct rough' : (g.weightG ? g.weightG + ' g' : '—')]];
    if (q) rows.push(['Rough grade', q + (g.qualityLabel ? ' — ' + g.qualityLabel : '')]);
    if (e) { rows.push(['Mineral', e.name + (e.formula ? ' · ' + e.formula : '')], ['Hardness (Mohs)', e.H || '—'], ['Refractive index', e.RI || '—'], ['Lustre', e.luster || '—'], ['Colours', e.colors || '—']); if (e.sys) rows.push(['Crystal system', String(e.sys)]); }
    if (g.foundLat != null) rows.push(['Found at', Number(g.foundLat).toFixed(3) + ', ' + Number(g.foundLng).toFixed(3)]);
    if (S.loupe) rows.push(['Under the loupe', q === 'AAA' ? 'Clean, sharp crystal faces — top cutting rough' : q === 'AA' ? 'A few tiny inclusions, good colour' : q === 'A' ? 'Some inclusions — cut around them' : q ? 'Fractured / included — best as a cabochon or specimen' : 'Natural faces with growth marks and matrix contact']);
    card((x.kind === 'spec' ? '🏛️ ' : '🪨 ') + esc(x.name), '', rows, x.kind === 'rough' ? '<button class="tb" style="margin-top:8px;width:100%" onclick="TMInspect.close();window.TMLapidary&&TMLapidary.open()">💎 Cut it on the lapidary bench</button>' : '');
  }
  function card(title, badge, rows, extra) {
    var c = d.getElementById('tmin-card'); if (!c) return;
    var small = (w.innerWidth || 800) < 640; if (S.cardOpen == null) S.cardOpen = !small;
    c.classList.toggle('min', !S.cardOpen);
    c.innerHTML = '<h4 style="cursor:pointer;display:flex;gap:6px;align-items:center" id="tmin-ch"><span style="flex:1">' + title + '</span><span style="font-size:12px;color:#cbbd9c">' + (S.cardOpen ? '▾ less' : '▸ details') + '</span></h4>' + (badge || '') + '<table>' + rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>' + (extra || '');
    d.getElementById('tmin-ch').onclick = function () { S.cardOpen = !S.cardOpen; card(title, badge, rows, extra); };
    // 🔗 a piece from a Specimen Card's deposit holds a slice of the Energy burned into that card
    var X = S.curX, it = X && (X.item || X.g || X.raw || X); if (it && /^reg_/.test(String(it.specId || '')) && it.instanceId && w.cfgGame && w.cfgGame._api) {
      w.cfgGame._api.get('/bonds/backing?specId=' + encodeURIComponent(it.specId) + '&id=' + encodeURIComponent(it.instanceId)).then(function (r) { var bk = r && r.backing; if (!bk || !c.isConnected) return;
        var e = d.createElement('div'); e.style.cssText = 'margin-top:8px;padding:6px 8px;border:1px solid rgba(124,255,155,.45);border-radius:8px;font-size:12px;color:#d8ffe4';
        e.innerHTML = '🔗 Holds <b>⚡' + bk.tm + '</b> of burned Energy (≈ $' + (Number(bk.usd) || 0).toFixed(2) + ') — its share of the bond on <b>' + esc(bk.card || 'its Specimen Card') + '</b>. It can\'t be sold for less.'; c.appendChild(e); }).catch(function () {}); }
  }
  var _f3 = null;
  function loadF3() { if (w.TMFacet3D) return w.TMFacet3D.load().then(function () { return w.TMFacet3D; }); if (!_f3) _f3 = new Promise(function (ok, no) { var s = d.createElement('script'); s.src = './tm-facet3d.js?v=' + (w.CFG_BUILD || Date.now()); s.onload = function () { w.TMFacet3D.load().then(function () { ok(w.TMFacet3D); }, no); }; s.onerror = function () { _f3 = null; no(new Error('could not load the 3D bench')); }; d.head.appendChild(s); }); return _f3; }

  /** the meet-point audit without drawing anything (for the ray-traced view) */
  function infoOf(F3, o) {
    var gem = o.custom ? F3.buildFromPlanes(o.custom.planes, o.err, o.seed, o.custom.name) : F3.buildGem(o.design, o.err, o.seed), meets = F3.meetPoints(gem.faces), good = 0, bad = 0;
    if (o.custom) { var base = F3.meetPoints(F3.buildFromPlanes(o.custom.planes, 0, o.seed).faces);
      meets.forEach(function (m) { var b = null, bd = 0.05; base.forEach(function (q) { var dd = Math.hypot(q.p[0] - m.p[0], q.p[1] - m.p[1], q.p[2] - m.p[2]); if (dd < bd) { bd = dd; b = q; } }); if (b) m.spread = Math.max(0, m.spread - b.spread); }); }
    meets.forEach(function (m) { if (m.spread < 0.006) good++; else if (m.spread >= 0.016) bad++; });
    return { meets: meets.length, good: good, bad: bad, facets: gem.facets, name: gem.name };
  }
  /* ── the cut gem on its turntable, with the loupe overlays ── */
  function gemScene(host, F3, o, onInfo) {
    var T = w.THREE, cv = d.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab'; host.appendChild(cv);
    var R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); R.setPixelRatio(Math.min(/Mobile|Android|iPhone/i.test(navigator.userAgent) ? 1.5 : 2, w.devicePixelRatio || 1));
    if (T.sRGBEncoding !== undefined) R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.92; R.physicallyCorrectLights = true;
    var sc = new T.Scene(), stu = F3.studio(T, R); sc.environment = stu.env; sc.background = new T.Color(0x120e0a);   // opaque: the gem refracts the room, not the page
    var FOV = o.loupe ? 20 : 30, cam = new T.PerspectiveCamera(FOV, 1, 0.05, 50); cam.position.set(0, 1.4, 4.2); cam.lookAt(0, 0, 0);
    sc.add(new T.HemisphereLight(0xfff4e0, 0x1a1208, 0.5)); var k = new T.DirectionalLight(0xffffff, 2.6); k.position.set(2, 4, 3); sc.add(k);
    var sp = new T.PointLight(0xffffff, 5, 10, 2); sp.position.set(-1.5, 2, 2.4); sc.add(sp);
    // a velvet turntable
    var tt = new T.Mesh(new T.CylinderGeometry(1.5, 1.6, 0.12, 64), new T.MeshStandardMaterial({ color: 0x0e121a, roughness: 0.95 })); tt.position.y = -1.0; sc.add(tt);
    var gem = o.custom ? F3.buildFromPlanes(o.custom.planes, o.err, o.seed, o.custom.name) : F3.buildGem(o.design, o.err, o.seed), geo = F3.toGeometry(T, gem.faces, ['pol', 'gir']);
    var col;
    if (o.optic) { var oc = o.optic.color, dep = Math.max(0.35, (o.optic.depth || 0) * 3.2); /* light crosses a faceted stone ~2–3× (internal reflections) */ col = new T.Color(Math.pow(Math.max(0.03, oc[0]), dep), Math.pow(Math.max(0.03, oc[1]), dep), Math.pow(Math.max(0.03, oc[2]), dep)); if (!(o.optic.depth > 0)) col = new T.Color(oc[0], oc[1], oc[2]); }   // linear, as the ray tracer sees it through the stone
    else { col = new T.Color(o.color); if (col.convertSRGBToLinear) col.convertSRGBToLinear(); }
    var tint = o.optic && o.optic.depth > 0;   // coloured stones: body colour carries; colourless: bright and see-through
    var pol = new T.MeshPhysicalMaterial({ color: col, roughness: clamp(0.18 - o.polish * 0.17, 0.01, 0.2), metalness: 0, transmission: tint ? 0.06 : 0.55, transparent: !tint, opacity: tint ? 1 : 0.98, envMapIntensity: tint ? 0.75 : 1.15, reflectivity: tint ? 0.3 : 0.55, emissive: col.clone().multiplyScalar(tint ? 0.5 : 0.12), clearcoat: 0.35, clearcoatRoughness: clamp(0.2 - o.polish * 0.19, 0.01, 0.2) });
    var gir = new T.MeshPhysicalMaterial({ color: col.clone().lerp(new T.Color(0xffffff), 0.35), roughness: 0.6, transmission: 0.3, transparent: true, opacity: 0.95, envMapIntensity: 0.8 });
    var grp = new T.Group(); sc.add(grp);
    var mesh = new T.Mesh(geo.mesh, [pol, gir]); grp.add(mesh);
    var edges = new T.LineSegments(geo.edges, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: o.loupe ? 0.45 : 0.18 })); grp.add(edges);
    // meet points + inclusions
    var meets = F3.meetPoints(gem.faces), good = 0, bad = 0, rnd = F3.seeded(o.seed + 'inc');
    if (o.custom) {   // grade each meet against the same design cut flawlessly, so only the cutter's error shows (some designs never close perfectly)
      var base = F3.meetPoints(F3.buildFromPlanes(o.custom.planes, 0, o.seed).faces);
      meets.forEach(function (m) { var b = null, bd = 0.05; base.forEach(function (q) { var dd = Math.hypot(q.p[0] - m.p[0], q.p[1] - m.p[1], q.p[2] - m.p[2]); if (dd < bd) { bd = dd; b = q; } }); if (b) m.spread = Math.max(0, m.spread - b.spread); }); }
    meets.forEach(function (m) { var c = m.spread < 0.006 ? 0x58e07e : m.spread < 0.016 ? 0xffd86b : 0xff5c5c; if (m.spread < 0.006) good++; else if (m.spread >= 0.016) bad++;
      if (o.loupe) { var s = new T.Mesh(new T.SphereGeometry(0.018 + Math.min(0.03, m.spread), 10, 8), new T.MeshBasicMaterial({ color: c })); s.position.set(m.p[0], m.p[1], m.p[2]); grp.add(s); } });
    for (var i = 0; i < o.incl; i++) {
      var r = 0.12 + rnd() * 0.4, a = rnd() * Math.PI * 2, y = -0.35 + rnd() * 0.55, kind = i % 3;
      var inc = new T.Mesh(kind === 2 ? new T.CylinderGeometry(0.004, 0.004, 0.12 + rnd() * 0.15, 4) : kind === 1 ? new T.OctahedronGeometry(0.018 + rnd() * 0.02) : new T.PlaneGeometry(0.08 + rnd() * 0.08, 0.05 + rnd() * 0.05),
        new T.MeshStandardMaterial({ color: kind === 0 ? 0xf2f2f2 : 0x202020, roughness: 0.6, transparent: kind === 0, opacity: kind === 0 ? 0.55 : 1, side: T.DoubleSide }));
      inc.position.set(Math.cos(a) * r, y, Math.sin(a) * r); inc.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); grp.add(inc);
    }
    onInfo({ meets: meets.length, good: good, bad: bad, facets: gem.facets, name: gem.name });
    // drag to turn, pinch / wheel to zoom
    var rotY = 0.6, rotX = 0.35, dist = 4.6, userZoom = false, auto = true, pts = {}, pinch = 0;
    cv.addEventListener('pointerdown', function (e) { pts[e.pointerId] = [e.clientX, e.clientY]; auto = false; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
    cv.addEventListener('pointermove', function (e) { var p0 = pts[e.pointerId]; if (!p0) return; var ids = Object.keys(pts);
      if (ids.length === 2) { pts[e.pointerId] = [e.clientX, e.clientY]; var a2 = pts[ids[0]], b2 = pts[ids[1]], dd = Math.hypot(a2[0] - b2[0], a2[1] - b2[1]); if (pinch) { dist = clamp(dist * pinch / dd, 1.4, 12); userZoom = true; } pinch = dd; return; }
      rotY += (e.clientX - p0[0]) * 0.01; rotX = clamp(rotX + (e.clientY - p0[1]) * 0.008, -1.3, 1.3); pts[e.pointerId] = [e.clientX, e.clientY]; });
    var up = function (e) { delete pts[e.pointerId]; pinch = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (e) { e.preventDefault(); dist = clamp(dist * (e.deltaY > 0 ? 1.08 : 0.92), 1.4, 12); userZoom = true; }, { passive: false });
    function resize() { var r2 = host.getBoundingClientRect(); R.setSize(Math.max(100, r2.width), Math.max(100, r2.height), false); cam.aspect = Math.max(100, r2.width) / Math.max(100, r2.height); cam.updateProjectionMatrix();
      // frame the gem (Ø2) so it fits the narrow side, a little closer under the loupe
      if (!userZoom) dist = (o.loupe ? 1.25 : 1.95) / Math.tan(FOV * Math.PI / 360) / Math.min(1, cam.aspect); }
    resize(); var ro = w.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(host);
    var alive = true, raf = 0, last = performance.now();
    (function frame(t) { if (!alive) return; raf = requestAnimationFrame(frame); if (!cv.isConnected) { stop(); return; } var dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (auto) rotY += dt * 0.35; grp.rotation.set(rotX, rotY, 0); tt.rotation.y = rotY;
      cam.position.set(0, Math.sin(0.3) * dist, Math.cos(0.3) * dist); cam.lookAt(0, -0.05, 0); sp.position.x = -1.5 + Math.sin(t / 1100) * 1.2;
      R.render(sc, cam); })(last);
    function stop() { if (!alive) return; alive = false; cancelAnimationFrame(raf); if (ro) ro.disconnect(); try { sc.traverse(function (q) { if (q.geometry) q.geometry.dispose(); if (q.material && q.material.dispose) q.material.dispose(); }); stu.dispose(); R.dispose(); } catch (_) {} }
    return { stop: stop };
  }

  w.TMInspect = { open: open, close: close };
})(window, document);
