/* 2D map coin flow (Ryan 2026-10-13): when your gold or Energy goes up while the map is showing, little coins
   fly from your producing plots to the balance chips — gold → 💰 chip, Energy → ⚡ chip — staggered so they
   don't all leave at once, with a +amount on arrival (and a red −amount when a balance drops).
   Toggle in More → Map views; the choice is remembered on this device. */
(function (w, d) {
  'use strict';
  if (w.TMCoinFlow) return;
  var KEY = 'tmCoinFlow', on = true; try { on = localStorage.getItem(KEY) !== '0'; } catch (_) {}
  var last = { g: null, e: null, uid: null }, live = 0, MAX_LIVE = 24;
  function G() { return w.cfgGame || null; }
  function P() { var g = G(); return g && g.getPlayer ? g.getPlayer() : null; }
  function map() { return w.cfgMap || null; }
  function mapVisible() { var m = d.getElementById('map'); if (!m || !m.getBoundingClientRect().width) return false;
    if (w.CFGMine3D && w.CFGMine3D.isOpen && w.CFGMine3D.isOpen()) return false; return d.visibilityState === 'visible'; }
  function fmt(n) { n = Math.abs(n); return n >= 1000 ? Math.round(n).toLocaleString() : n >= 10 ? Math.round(n) : n >= 1 ? n.toFixed(1) : n.toFixed(2); }
  var LAT_STEP = 0.00045, LNG_STEP = 0.00060;
  function llFromId(pid) { var m = /^CFG-(-?\d+)-(-?\d+)$/.exec(String(pid || '')); return m ? [(+m[1] + 0.5) * LAT_STEP, (+m[2] + 0.5) * LNG_STEP] : null; }
  function ll(p) { if (!p) return null; var fromId = llFromId(p.plotId || p.id); if (fromId) return fromId; var a = p.lat != null ? p.lat : p.latitude != null ? p.latitude : p.center ? p.center[0] : null, b = p.lng != null ? p.lng : p.lon != null ? p.lon : p.longitude != null ? p.longitude : p.center ? p.center[1] : null;
    return a != null && b != null && isFinite(a) && isFinite(b) ? [+a, +b] : null; }
  /** screen points of my plots that are on screen (producing ones first) */
  function sources() {
    var g = G(), st = g && g.getState ? g.getState() : null, p = P(), m = map(); if (!st || !p || !m) return [];
    var raw = Array.isArray(p.myPlots) ? p.myPlots : Array.isArray(p.plots) ? p.plots : [], seen = {}, ids = [], out = [];
    raw.forEach(function (x) { var id = typeof x === 'string' ? x : x && (x.plotId || x.id); if (id && !seen[id]) { seen[id] = 1; ids.push(id); } });
    Object.keys(st.plots || {}).forEach(function (id) { var q = st.plots[id]; if (q && !seen[id] && String(q.owner || q.ownerId || '') === String(p.userId)) { seen[id] = 1; ids.push(id); } });
    var r = d.getElementById('map').getBoundingClientRect();
    ids.slice(0, 3000).forEach(function (id) { var pl = Object.assign({}, (st.plots || {})[id] || {}), own = raw.find(function (x) { return x && (x.plotId || x.id) === id; }); if (own && typeof own === 'object') Object.assign(pl, own);
      pl.plotId = pl.plotId || id; var c = ll(pl); if (!c) return; var pt; try { pt = m.latLngToContainerPoint(c); } catch (_) { return; }
      if (pt.x < 0 || pt.y < 0 || pt.x > r.width || pt.y > r.height) return;
      out.push({ x: r.left + pt.x, y: r.top + pt.y, prod: !!(pl.autoMining || pl.autoMine || pl.idle || pl.workers || pl.tool) }); });
    out.sort(function (a, b) { return (b.prod ? 1 : 0) - (a.prod ? 1 : 0); });
    return out;
  }
  function vis(e) { if (!e) return null; var r = e.getBoundingClientRect(); return r.width && r.height ? e : null; }
  function target(kind) { var e = kind === 'g' ? vis(d.getElementById('cfg-gold-chip'))
      : (vis(d.getElementById('cfg-town-chip')) || vis(d.querySelector('#cfg-hud .tm-energy-chip')) || vis(d.getElementById('cfg-okk-val')));   // ⚡ Energy chip on the right of the header
    if (!e) return null; if (!e) return null; var r = e.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }
  // 🟡 in-game gold = a shiny gold orb; ⚡ Energy = the ARAYA Energy coin art (falls back to ⚡)
  var ORB = 'display:inline-block;width:15px;height:15px;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fffbe0 0 12%,#ffe066 26%,#f5b800 55%,#a86b00 88%);box-shadow:0 0 6px rgba(255,200,40,.85),inset -2px -2px 3px rgba(120,70,0,.5);';
  function coinSrc() { var i = d.querySelector('img.tm-coin'); return i ? i.src : null; }
  function glyph(c, kind) { var gold = kind === 'g';
    if (gold) c.innerHTML = '<span style="' + ORB + '"></span>';
    else { var src = coinSrc(); c.innerHTML = src ? '<img src="' + src + '" alt="" style="width:17px;height:17px;display:block">' : '⚡'; }
    c.style.filter = 'drop-shadow(0 0 4px ' + (gold ? 'rgba(255,210,80,.9)' : 'rgba(124,255,155,.9)') + ')'; }
  // with a panel open the coins travel BEHIND it (just above the map), so the open tab stays clean
  function panelOpen() { var ps = d.querySelectorAll('.cfg-panel'); for (var i = 0; i < ps.length; i++) { var cs = getComputedStyle(ps[i]); if (cs.display !== 'none' && cs.visibility !== 'hidden' && ps[i].getBoundingClientRect().height > 40) return true; } return false; }
  function layerZ() { return panelOpen() ? 1000 : 100700; }
  /** one coin along a curved path; opts.morph = 'g'|'e' turns it into the other coin halfway (a conversion), opts.neg pops a red −label */
  function fly(from, to, kind, amt, delay, label, opts) {
    opts = opts || {}; if (live >= MAX_LIVE) return; live++;
    setTimeout(function () {
      var c = d.createElement('div'), cur = kind;
      c.style.cssText = 'position:fixed;left:0;top:0;z-index:' + layerZ() + ';pointer-events:none;font-size:16px;line-height:0;will-change:transform,opacity;';
      glyph(c, kind); d.body.appendChild(c);
      var t0 = performance.now(), dur = (opts.morph ? 3200 : 900) + Math.random() * (opts.morph ? 500 : 350), mx = opts.morph ? (from.x + to.x) / 2 : (from.x + to.x) / 2 + (Math.random() - 0.5) * 120, my = opts.morph ? Math.max(from.y, to.y) + 120 + Math.random() * 60 : Math.min(from.y, to.y) - 60 - Math.random() * 80;
      (function step(t) { var u = Math.min(1, (t - t0) / dur), e = u * u * (3 - 2 * u), a = 1 - e;
        var x = a * a * from.x + 2 * a * e * mx + e * e * to.x, y = a * a * from.y + 2 * a * e * my + e * e * to.y, sc = 1 - 0.35 * e;
        if (opts.morph && cur !== opts.morph && u >= 0.5) { cur = opts.morph; glyph(c, cur); spark(x, y); }
        if (opts.morph) sc *= 1 + 0.6 * Math.max(0, 1 - Math.abs(u - 0.5) * 8);   // little "pop" as it changes
        c.style.transform = 'translate(' + (x - 8) + 'px,' + (y - 9) + 'px) scale(' + sc + ')'; c.style.opacity = u > 0.9 ? (1 - u) * 10 : 1;
        if (u < 1) requestAnimationFrame(step); else { c.remove(); live--; if (label) pop(to, label, (opts.morph || kind) === 'g', !!opts.neg); } })(t0);
    }, delay);
  }
  function spark(x, y) { var f = d.createElement('div'); f.textContent = '✨'; f.style.cssText = 'position:fixed;z-index:' + (layerZ() + 50) + ';pointer-events:none;font-size:18px;left:' + (x - 9) + 'px;top:' + (y - 10) + 'px;transition:transform .5s ease-out,opacity .5s;opacity:1';
    d.body.appendChild(f); requestAnimationFrame(function () { f.style.transform = 'scale(1.8)'; f.style.opacity = '0'; }); setTimeout(function () { f.remove(); }, 550); }
  // where spending goes: the plot you last tapped on the map (buying / investing), else the map centre
  var lastTap = null;
  function hookMap() { var m = map(); if (!m || m._tmCfHook) return; m._tmCfHook = true; m.on('click', function (ev) { lastTap = { ll: ev.latlng, at: Date.now() }; }); }
  setInterval(hookMap, 2000);
  function screenOf(latlng) { var m = map(), r = d.getElementById('map') && d.getElementById('map').getBoundingClientRect(); if (!m || !r || !r.width) return null;
    try { var pt = m.latLngToContainerPoint(latlng); return { x: r.left + pt.x, y: r.top + pt.y, on: pt.x >= 0 && pt.y >= 0 && pt.x <= r.width && pt.y <= r.height }; } catch (_) { return null; } }
  var actPid = null, actAt = 0;
  setInterval(function () { var pe = d.getElementById('cfg-plot-info-panel'), pid = pe && pe.getAttribute('data-pid'); if (pid && pe.getBoundingClientRect().width) { actPid = pid; actAt = Date.now(); } }, 400);
  function spendPoint() { var m = map(), r = d.getElementById('map') && d.getElementById('map').getBoundingClientRect(); if (!r || !r.width) return null;
    if (actPid && Date.now() - actAt < 180000) { var c = llFromId(actPid); if (c) { var sp = screenOf(c); if (sp) return sp; } }
    if (m && lastTap && Date.now() - lastTap.at < 180000) { try { var pt = m.latLngToContainerPoint(lastTap.ll); if (pt.x >= 0 && pt.y >= 0 && pt.x <= r.width && pt.y <= r.height) return { x: r.left + pt.x, y: r.top + pt.y }; } catch (_) {} }
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  /** spending: coins leave the balance and fly out to the plot being bought / invested in */
  function spend(kind, amt) { var from = target(kind), to = spendPoint(); if (!from || !to) return;
    var n = Math.max(3, Math.min(8, Math.round(Math.log10(Math.abs(amt) + 1) * 2)));
    pop(from, '−' + fmt(amt) + (kind === 'g' ? ' 💰' : ' ⚡'), kind === 'g', true);
    for (var i = 0; i < n; i++) fly(from, to, kind, amt / n, i * 120, null); }
  /** conversion: coins leave one balance, change into the other coin halfway across, and land in the other balance */
  function convert(fromKind, toKind, gotAmt) { var a = target(fromKind), b = target(toKind); if (!a || !b) return;
    for (var i = 0; i < 7; i++) fly(a, b, fromKind, 0, i * 320, i === 6 ? '+' + fmt(gotAmt) + (toKind === 'g' ? ' 💰' : ' ⚡') : null, { morph: toKind }); }
  function pop(at, text, gold, neg) {
    var f = d.createElement('div'); f.textContent = text;
    f.style.cssText = 'position:fixed;z-index:100800;pointer-events:none;font:800 13px system-ui;color:' + (neg ? '#ff6b6b' : gold ? '#ffd86b' : '#7cff9b') + ';text-shadow:0 0 6px rgba(0,0,0,.9);left:' + Math.round(at.x) + 'px;top:' + Math.round(at.y + 12) + 'px;transform:translate(-50%,0);transition:transform 1.5s ease-out,opacity 1.5s ease-in;opacity:1';
    d.body.appendChild(f); requestAnimationFrame(function () { f.style.transform = 'translate(-50%,' + (neg ? 22 : -26) + 'px)'; f.style.opacity = '0'; }); setTimeout(function () { f.remove(); }, 1600);
  }
  function burst(kind, delta) {
    var to = target(kind); if (!to) return;
    if (delta < 0) { pop(to, '−' + fmt(delta) + (kind === 'g' ? ' 💰' : ' ⚡'), kind === 'g', true); return; }
    var src = sources();
    if (actPid && Date.now() - actAt < 15000) { var c1 = llFromId(actPid), p1 = c1 && screenOf(c1); if (p1 && p1.on) src = [p1]; }
    if (!src.length) { var mr = d.getElementById('map') && d.getElementById('map').getBoundingClientRect(); if (mr && mr.width) src = [{ x: mr.left + mr.width / 2, y: mr.top + mr.height / 2 }]; }
    if (!src.length) { pop(to, '+' + fmt(delta) + (kind === 'g' ? ' 💰' : ' ⚡'), kind === 'g', false); return; }
    var n = Math.min(src.length, 8, MAX_LIVE - live); if (n <= 0) return;
    for (var i = 0; i < n; i++) fly(src[i % src.length], to, kind, delta / n, i * 160 + Math.random() * 90, i === n - 1 ? '+' + fmt(delta) + (kind === 'g' ? ' 💰' : ' ⚡') : null);
  }
  setInterval(function () {
    var p = P(); if (!p || !p.userId) return;
    var g = Number(p.gold) || 0, e = Number(p.arayaEnergyBalance) || 0;
    if (last.uid !== p.userId) { last = { g: g, e: e, uid: p.userId }; return; }
    var dg = g - last.g, de = e - last.e; last.g = g; last.e = e;
    if (!on || !mapVisible()) return;
    if (de <= -0.01 && dg >= 1) { pop(target('e') || { x: 0, y: 0 }, '−' + fmt(de) + ' ⚡', false, true); convert('e', 'g', dg); return; }   // Energy → gold
    if (dg <= -1 && de >= 0.01) { pop(target('g') || { x: 0, y: 0 }, '−' + fmt(dg) + ' 💰', true, true); convert('g', 'e', de); return; }   // gold → Energy
    if (dg <= -1) spend('g', dg); else if (dg >= 1) burst('g', dg);
    if (de <= -0.01) setTimeout(function () { spend('e', de); }, 250); else if (de >= 0.01) setTimeout(function () { burst('e', de); }, 350);
  }, 1500);
  // ambient trickle: every few seconds a couple of coins leave random earning plots on screen, so you can see
  // every plot working between pay-outs (the real +amount pops when the balance actually changes)
  var _src = null, _srcAt = 0;
  setInterval(function () {
    if (!on || !mapVisible() || !P() || live > 6) return;
    if (!_src || Date.now() - _srcAt > 1200) { _src = sources(); _srcAt = Date.now(); }
    if (!_src.length) return;
    var to = target('g'), toE = target('e'); if (!to) return;
    var k = Math.min(_src.length, 1 + Math.floor(Math.random() * 3));
    for (var i = 0; i < k; i++) { var s0 = _src[Math.floor(Math.random() * _src.length)], energy = toE && Math.random() < 0.3; fly(s0, energy ? toE : to, energy ? 'e' : 'g', 0, i * 220, null); }
  }, 4000);
  // old floating map button → the toggle now lives in More → Map views
  try { var ob = d.getElementById('tm-coinflow-btn'); if (ob) ob.remove(); } catch (_) {}
  w.TMCoinFlow = { burst: burst, spend: spend, convert: convert, set: function (v) { on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) {} }, isOn: function () { return on; } };
})(window, document);
