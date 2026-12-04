/* ─────────────────────────────────────────────────────────────────────────────
   🧭 Trade routes, price history & provenance (Ryan 2026-10-21)
     TMTrade.render(el)        — inside Merlin's shop (🧭 Trade tab): minerals with sales, fair value + price chart,
                                  recent routes, a provenance lookup, and "show routes on the world map"
     TMTrade.showOnMap(key)    — draws every shipment as an arc on the main map (find locality → buyer's city)
     TMTrade.fairLine(fv)      — a one-line "fair market value" for listings
   Server: GET /trade/routes · /trade/prices · /trade/provenance (game-api trade.js / vendors.js)
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMTrade) return;
  var cfg = w.RUNTIME_CONFIG || {}, API = cfg.GAME_API || ((cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api');
  function get(path) { var a = w.cfgGame && w.cfgGame._api; if (a && a.get) return a.get(path); return fetch(API + path, { headers: { apikey: cfg.SUPABASE_ANON_KEY || '' } }).then(function (r) { return r.json(); }).then(function (j) { if (j.ok === false) throw new Error(j.error || 'failed'); return j; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function usd(n) { return n == null ? '—' : '$' + Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function fmt(n) { return (Number(n) || 0).toLocaleString(); }
  function day(s) { return s ? String(s).slice(0, 10) : '—'; }
  function title(k) { return String(k || '').replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }
  function fairLine(fv) { if (!fv || !fv.n) return ''; return '⚖️ Fair market value ≈ <b>' + (fv.usd ? usd(fv.usd) : fv.tm ? '⚡' + fmt(fv.tm) : '💰' + fmt(fv.gold)) + '</b> from ' + fv.n + ' sale' + (fv.n === 1 ? '' : 's') + (fv.usdLow != null && fv.usdHigh != null && fv.usdLow !== fv.usdHigh ? ' (' + usd(fv.usdLow) + '–' + usd(fv.usdHigh) + ')' : '') + (fv.trend != null ? ' · ' + (fv.trend >= 0 ? '▲ ' : '▼ ') + Math.abs(fv.trend) + '%' : ''); }
  var CSS = '.tmt-box{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:12px;margin:0 0 12px;background:rgba(255,255,255,.03)}.tmt-box h4{margin:0 0 8px;color:#ffd86b}'
    + '.tmt-row{display:flex;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.07);font-size:13px;cursor:pointer}.tmt-row:hover{background:rgba(255,255,255,.04)}.tmt-m{color:#aaa;font-size:12px}'
    + '.tmt-in{width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid rgba(255,216,107,.35);background:#151220;color:#fff;margin:0 0 8px}';
  function css() { if (d.getElementById('tmt-css')) return; var s = d.createElement('style'); s.id = 'tmt-css'; s.textContent = CSS; d.head.appendChild(s); }

  /** a small price chart (USD; Energy when there's no USD) */
  function chart(hist) {
    var H = hist.slice().reverse(), pts = H.map(function (x) { return { t: Date.parse(x.at), v: x.usd || 0, tm: x.tm || 0, g: x.gold || 0 }; }), useUsd = pts.some(function (p) { return p.v > 0; });
    var vals = pts.map(function (p) { return useUsd ? p.v : (p.tm || p.g); }).filter(function (v) { return v > 0; }); if (vals.length < 2) return '<div class="tmt-m">Not enough sales for a chart yet.</div>';
    var W = 560, Hh = 170, pad = 30, t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1, lo = Math.min.apply(0, vals), hi = Math.max.apply(0, vals); if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
    var X = function (t) { return pad + (t - t0) / Math.max(1, t1 - t0) * (W - pad * 2); }, Y = function (v) { return Hh - pad + 6 - (v - lo) / (hi - lo) * (Hh - pad * 1.6); };
    var P = pts.filter(function (p) { return (useUsd ? p.v : (p.tm || p.g)) > 0; }), path = P.map(function (p, i) { return (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(useUsd ? p.v : (p.tm || p.g)).toFixed(1); }).join(' ');
    var lab = function (v) { return useUsd ? '$' + Math.round(v).toLocaleString() : fmt(Math.round(v)); };
    return '<svg viewBox="0 0 ' + W + ' ' + Hh + '" style="width:100%;height:auto;background:rgba(0,0,0,.25);border-radius:10px">'
      + '<line x1="' + pad + '" y1="' + Y(hi) + '" x2="' + (W - pad) + '" y2="' + Y(hi) + '" stroke="rgba(255,255,255,.1)"/><line x1="' + pad + '" y1="' + Y(lo) + '" x2="' + (W - pad) + '" y2="' + Y(lo) + '" stroke="rgba(255,255,255,.1)"/>'
      + '<text x="4" y="' + (Y(hi) + 4) + '" fill="#aaa" font-size="11">' + lab(hi) + '</text><text x="4" y="' + (Y(lo) + 4) + '" fill="#aaa" font-size="11">' + lab(lo) + '</text>'
      + '<path d="' + path + '" fill="none" stroke="#7cff9b" stroke-width="2.5"/>' + P.map(function (p) { return '<circle cx="' + X(p.t).toFixed(1) + '" cy="' + Y(useUsd ? p.v : (p.tm || p.g)).toFixed(1) + '" r="3.5" fill="#ffd86b"/>'; }).join('')
      + '<text x="' + pad + '" y="' + (Hh - 6) + '" fill="#888" font-size="11">' + day(H[0].at) + '</text><text x="' + (W - pad) + '" y="' + (Hh - 6) + '" fill="#888" font-size="11" text-anchor="end">' + day(H[H.length - 1].at) + '</text>'
      + '<text x="' + (W - pad) + '" y="16" fill="#aaa" font-size="11" text-anchor="end">' + (useUsd ? 'USD' : 'Energy / gold') + '</text></svg>';
  }

  function render(el) {
    css(); el.innerHTML = '<div class="tmm-empty">Loading trade data…</div>';
    Promise.all([get('/trade/prices'), get('/trade/routes?limit=60')]).then(function (R) {
      var M = R[0].minerals || [], routes = R[1].routes || [];
      el.innerHTML = '<div class="tmt-box"><h4>🧭 Trade routes &amp; fair market value</h4><div class="tmt-m">Every mineral sold here — in Merlin\'s shop and the vendor shops — is logged: where it came from, where it shipped (city level), and what it sold for. That history sets a fair market value for each mineral and keeps every piece\'s chain of owners.</div>'
        + '<button class="tms-btn" id="tmt-map" style="width:100%;margin-top:10px">🗺️ Show all trade routes on the world map</button></div>'
        + '<div class="tmt-box"><h4>📈 Prices by mineral</h4><input class="tmt-in" id="tmt-q" placeholder="Search a mineral…"><div id="tmt-list"></div><div id="tmt-detail"></div></div>'
        + '<div class="tmt-box"><h4>📦 Recent shipments</h4>' + (routes.length ? routes.slice(0, 25).map(function (r) { return '<div class="tmt-row" style="cursor:default"><span style="flex:1;min-width:0"><b>' + esc(r.title) + '</b><div class="tmt-m">' + esc((r.from && r.from.label) || '?') + ' → ' + esc((r.to && r.to.label) || '?') + ' · ' + day(r.at) + (r.shipped ? ' · 📦 shipped' + (r.shipped.carrier ? ' by ' + esc(r.shipped.carrier) : '') : '') + '</div></span><span style="color:#7cff9b">' + (r.usd ? usd(r.usd) : r.tm ? '⚡' + fmt(r.tm) : '') + '</span></div>'; }).join('') : '<div class="tmt-m">No shipments yet.</div>') + '</div>'
        + '<div class="tmt-box"><h4>📜 Provenance</h4><div class="tmt-m">Paste a vendor listing id (VL-…) to see every time that piece changed hands here.</div><div style="display:flex;gap:6px;margin-top:6px"><input class="tmt-in" id="tmt-pid" placeholder="VL-…" style="margin:0"><button class="tms-btn" id="tmt-pgo" style="margin:0">Look up</button></div><div id="tmt-prov"></div></div>';
      var list = el.querySelector('#tmt-list'), q = el.querySelector('#tmt-q');
      function draw() { var t = q.value.toLowerCase(), F = M.filter(function (m) { return !t || m.key.indexOf(t) >= 0; }).slice(0, 60);
        list.innerHTML = F.map(function (m) { var f = m.fair || {}; return '<div class="tmt-row" data-k="' + esc(m.key) + '"><span style="flex:1"><b>' + esc(title(m.key)) + '</b><div class="tmt-m">' + m.n + ' sale' + (m.n === 1 ? '' : 's') + ' · last ' + day(m.last) + '</div></span><span style="text-align:right">' + (f.usd ? '<b style="color:#7cff9b">' + usd(f.usd) + '</b>' : f.tm ? '⚡' + fmt(f.tm) : f.gold ? '💰' + fmt(f.gold) : '<span class="tmt-m">—</span>') + (f.trend != null ? '<div class="tmt-m">' + (f.trend >= 0 ? '▲' : '▼') + Math.abs(f.trend) + '%</div>' : '') + '</span></div>'; }).join('') || '<div class="tmt-m">No sales recorded yet.</div>';
        list.querySelectorAll('[data-k]').forEach(function (r) { r.onclick = function () { detail(el, r.getAttribute('data-k')); }; }); }
      q.oninput = draw; draw();
      el.querySelector('#tmt-map').onclick = function () { showOnMap(''); };
      el.querySelector('#tmt-pgo').onclick = function () { prov(el, el.querySelector('#tmt-pid').value.trim()); };
    }).catch(function (e) { el.innerHTML = '<div class="tmm-empty">' + esc(e.message || e) + '</div>'; });
  }
  function detail(el, key) {
    var box = el.querySelector('#tmt-detail'); box.innerHTML = '<div class="tmt-m">Loading…</div>';
    get('/trade/prices?key=' + encodeURIComponent(key)).then(function (r) {
      box.innerHTML = '<div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,216,107,.3)"><b style="color:#ffd86b;font-size:15px">' + esc(title(key)) + '</b><div style="font-size:13px;margin:4px 0 8px">' + (fairLine(r.fair) || 'Not enough sales for a fair value yet.') + '</div>' + chart(r.history || [])
        + '<div style="max-height:200px;overflow:auto;margin-top:8px">' + (r.history || []).slice(0, 40).map(function (x) { return '<div class="tmt-m" style="padding:3px 0">' + day(x.at) + ' · ' + (x.usd ? usd(x.usd) : '') + (x.tm ? ' ⚡' + fmt(x.tm) : '') + (x.gold ? ' 💰' + fmt(x.gold) : '') + ' · ' + (x.kind === 'real' ? 'real piece' : 'in-game') + ' (' + esc(x.src) + ')</div>'; }).join('') + '</div>'
        + '<button class="tms-btn alt" id="tmt-mk" style="width:100%;margin-top:8px">🗺️ Show ' + esc(title(key)) + ' routes on the map</button></div>';
      box.querySelector('#tmt-mk').onclick = function () { showOnMap(key); };
    }).catch(function (e) { box.innerHTML = '<div class="tmt-m">' + esc(e.message) + '</div>'; });
  }
  function prov(el, id) {
    var box = el.querySelector('#tmt-prov'); if (!id) return; box.innerHTML = '<div class="tmt-m">Looking it up…</div>';
    get('/trade/provenance?id=' + encodeURIComponent(id)).then(function (r) {
      box.innerHTML = '<div style="margin-top:8px">' + r.chain.map(function (c, i) { return '<div style="padding:8px 0 8px 14px;border-left:3px solid ' + (i ? 'rgba(255,216,107,.4)' : '#7cff9b') + ';margin-left:6px"><b>' + esc(c.title) + '</b>' + (c.species ? ' <span class="tmt-m">(' + esc(c.species) + ')</span>' : '')
        + '<div class="tmt-m">' + esc(c.seller) + (c.from ? ' · from ' + esc(c.from) : '') + ' · listed ' + day(c.listedAt) + '</div>'
        + (c.soldAt ? '<div class="tmt-m">Sold ' + day(c.soldAt) + ' to ' + esc(c.buyer || '?') + (c.to ? ' (' + esc(c.to) + ')' : '') + (c.paid ? ' · ' + esc(c.paid.method) + (c.paid.usd ? ' ' + usd(c.paid.usd) : c.paid.tm ? ' ⚡' + fmt(c.paid.tm) : '') : '') + (c.shippedAt ? ' · shipped ' + day(c.shippedAt) : '') + '</div>' : '<div class="tmt-m">' + esc(c.status) + '</div>') + '</div>'; }).join('')
        + (r.resold && r.resold.length ? '<div class="tmt-m" style="margin-top:6px">Resold since as: ' + r.resold.map(esc).join(', ') + '</div>' : '') + '</div>';
    }).catch(function (e) { box.innerHTML = '<div class="tmt-m">' + esc(e.message) + '</div>'; });
  }

  /* ── 🗺️ arcs on the main Leaflet map ── */
  var layer = null, ctl = null;
  function arc(a, b) { var la1 = a[0], lo1 = a[1], la2 = b[0], lo2 = b[1]; if (Math.abs(lo2 - lo1) > 180) lo2 += lo2 > lo1 ? -360 : 360;
    var mx = (la1 + la2) / 2, my = (lo1 + lo2) / 2, dx = la2 - la1, dy = lo2 - lo1, len = Math.hypot(dx, dy), k = Math.min(18, len * 0.22), cx = mx + (-dy / (len || 1)) * k, cy = my + (dx / (len || 1)) * k, pts = [];
    for (var i = 0; i <= 32; i++) { var t = i / 32, u = 1 - t; pts.push([u * u * la1 + 2 * u * t * cx + t * t * la2, u * u * lo1 + 2 * u * t * cy + t * t * lo2]); } return pts; }
  function hide() { var map = w.cfgMap; if (map && layer) { map.removeLayer(layer); layer = null; } if (map && ctl) { map.removeControl(ctl); ctl = null; } }
  function showOnMap(key) {
    var map = w.cfgMap, L = w.L; if (!map || !L) { alert('Open the world map first.'); return; }
    get('/trade/routes?limit=400' + (key ? '&key=' + encodeURIComponent(key) : '')).then(function (r) {
      hide(); layer = L.layerGroup().addTo(map); var bounds = [], n = 0;
      (r.routes || []).forEach(function (x) { var f = x.from, t = x.to; if (!f || !t || f.lat == null || t.lat == null) return; n++;
        var col = x.source === 'merlin' ? '#ffd86b' : '#7cff9b', pts = arc([f.lat, f.lng], [t.lat, t.lng]);
        L.polyline(pts, { color: col, weight: 2.5, opacity: 0.8, dashArray: x.shipped ? null : '6 6' }).addTo(layer)
          .bindPopup('<b>' + esc(x.title) + '</b><br>' + esc(f.label) + ' → ' + esc(t.label) + '<br>' + day(x.at) + ' · ' + (x.usd ? usd(x.usd) : x.tm ? '⚡' + fmt(x.tm) : '') + (x.vendorName ? '<br>🏪 ' + esc(x.vendorName) : '') + (x.shipped ? '<br>📦 shipped ' + day(x.shipped.at) : '<br>⏳ not shipped yet'));
        L.circleMarker([f.lat, f.lng], { radius: 4, color: col, fillOpacity: 1 }).addTo(layer); L.circleMarker([t.lat, t.lng], { radius: 3, color: '#fff', fillColor: col, fillOpacity: 1, weight: 1 }).addTo(layer);
        bounds.push([f.lat, f.lng], [t.lat, t.lng]); });
      var Ctl = L.Control.extend({ onAdd: function () { var dv = L.DomUtil.create('div'); dv.style.cssText = 'background:rgba(20,14,30,.92);color:#fff;padding:8px 10px;border-radius:10px;border:1px solid #ffd86b;font:600 12px system-ui;max-width:220px';
        dv.innerHTML = '🧭 <b>' + (key ? esc(title(key)) : 'All') + ' trade routes</b> · ' + n + '<br><span style="color:#ffd86b">━</span> Merlin\'s shop <span style="color:#7cff9b">━</span> vendors · dashed = not shipped yet<br><button style="margin-top:6px;min-height:36px;width:100%;border-radius:8px;border:0;background:#a02838;color:#fff;font-weight:800">✕ Hide routes</button>';
        L.DomEvent.disableClickPropagation(dv); dv.querySelector('button').onclick = hide; return dv; } });
      ctl = new Ctl({ position: 'topright' }); ctl.addTo(map);
      try { var m = d.getElementById('tms-modal'); if (m) m.remove(); if (w.TMMarket && w.TMMarket.close) w.TMMarket.close(); if (w.cfgGame && w.cfgGame._hidePanel) w.cfgGame._hidePanel(); } catch (_) {}
      if (bounds.length) try { map.fitBounds(bounds, { padding: [40, 40], maxZoom: 6 }); } catch (_) {}
      if (!n) alert('No routes with map locations yet — they appear as places are looked up (city level).');
    }).catch(function (e) { alert(e.message || e); });
  }
  w.TMTrade = { render: render, showOnMap: showOnMap, hide: hide, fairLine: fairLine };
})(window, document);
