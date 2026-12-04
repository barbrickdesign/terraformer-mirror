/* ─────────────────────────────────────────────────────────────────────────────
   tm-ticker.js — live activity ticker under the header.
   Scrolls the newest game activity (plot claims, buys, sales, listings, auctions,
   trades, hand-cut gems, jewelry, bars, nugget finds, updates) — the same feed the
   Social Hub's Activity room shows. Polls /activity?since= every 12 s; tap an item
   with a plot to open that plot.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMTicker) return;
  var items = [], since = '', bar = null, track = null, x = 0, last = 0, paused = false, timer = 0;
  var COL = { plot: '#7cff9b', market: '#ffd86b', trade: '#8fd3ff', craft: '#e0a8ff', find: '#ffcf5a', update: '#ff9ac1', invest: '#5fe0c8', achieve: '#ffb347', system: '#ddd' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function ago(ts) { var s = Math.max(0, (Date.now() - Date.parse(ts)) / 1000); return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : Math.floor(s / 86400) + 'd'; }
  function build() {
    if (bar || !d.body) return;
    var st = d.createElement('style');
    st.textContent = '#tm-ticker{position:fixed;top:48px;left:0;right:0;height:24px;z-index:1090;background:linear-gradient(90deg,rgba(8,9,12,.92),rgba(20,16,8,.92));border-bottom:1px solid rgba(255,215,0,.18);overflow:hidden;display:flex;align-items:center;font:600 12px system-ui,sans-serif;color:#e8dcc0}'
      + '#tm-ticker .lbl{flex:0 0 auto;padding:0 8px;height:100%;display:flex;align-items:center;gap:5px;background:rgba(255,215,0,.12);color:#ffd86b;font-size:11px;letter-spacing:.5px;z-index:2;cursor:pointer}'
      + '#tm-ticker .lbl i{width:7px;height:7px;border-radius:50%;background:#ff4d4d;box-shadow:0 0 6px #ff4d4d;animation:tmtkP 1.4s infinite}@keyframes tmtkP{50%{opacity:.3}}'
      + '#tm-ticker .vp{position:relative;flex:1;height:100%;overflow:hidden;mask-image:linear-gradient(90deg,transparent,#000 4%,#000 96%,transparent)}'
      + '#tm-ticker .tr{position:absolute;top:0;left:0;height:100%;display:flex;align-items:center;white-space:nowrap;will-change:transform}'
      + '#tm-ticker .it{padding:0 18px;cursor:default}#tm-ticker .it.p{cursor:pointer}#tm-ticker .it.p:hover{text-decoration:underline}#tm-ticker .it b{font-weight:500;color:#8a7f6a;margin-left:6px;font-size:10px}'
      + '#tm-ticker .it.new{animation:tmtkN 2.5s}@keyframes tmtkN{0%{background:rgba(255,215,0,.35)}100%{background:transparent}}'
      + '.leaflet-control-zoom{margin-top:82px!important}.leaflet-top.leaflet-right .leaflet-control-layers{margin-top:78px!important}.map-title{top:80px!important}.view-switcher{top:78px!important}.mindat-panel{top:72px!important}'
      + '@media (max-width:600px){#tm-ticker{font-size:11px;height:22px}#tm-ticker .lbl span{display:none}}';
    d.head.appendChild(st);
    bar = d.createElement('div'); bar.id = 'tm-ticker'; bar.setAttribute('role', 'marquee'); bar.setAttribute('aria-label', 'Live game activity');
    bar.innerHTML = '<div class="lbl" title="Open the Activity feed in the Social Hub"><i></i><span>LIVE</span></div><div class="vp"><div class="tr"></div></div>';
    d.body.appendChild(bar); track = bar.querySelector('.tr');
    bar.addEventListener('mouseenter', function () { paused = true; }); bar.addEventListener('mouseleave', function () { paused = false; });
    bar.addEventListener('touchstart', function () { paused = true; setTimeout(function () { paused = false; }, 4000); }, { passive: true });
    bar.querySelector('.lbl').onclick = function () { try { w.cfgGame._showPanel('social'); } catch (_) {} };
    track.addEventListener('click', function (e) { var t = e.target.closest('[data-plot]'); if (t && w.cfgGame && w.cfgGame._openPlotById) w.cfgGame._openPlotById(t.getAttribute('data-plot')); });
    requestAnimationFrame(step);
  }
  function render(fresh) {
    if (!track) return;
    var list = items.slice(-25).reverse();
    if (!list.length) list = [{ kind: 'system', message: '⛏️ Welcome to TerraFormer — live claims, sales, trades and finds appear here', ts: new Date().toISOString() }];
    var html = list.map(function (e) {
      return '<span class="it' + (e.plotId ? ' p' : '') + (fresh && fresh[e.ts + e.message] ? ' new' : '') + '"' + (e.plotId ? ' data-plot="' + esc(e.plotId) + '"' : '') + ' style="color:' + (COL[e.kind] || '#e8dcc0') + '">' + esc(e.message) + '<b>' + ago(e.ts) + '</b></span>';
    }).join('');
    track.innerHTML = html + html;      // doubled for a seamless loop
  }
  function poll() {
    if (!api()) { timer = setTimeout(poll, 3000); return; }
    api().get('/activity' + (since ? '?since=' + encodeURIComponent(since) : '')).then(function (r) {
      var got = (r && r.items) || [], fresh = {};
      if (got.length) {
        got.forEach(function (e) { if (!items.some(function (q) { return q.ts === e.ts && q.message === e.message; })) { items.push(e); if (since) fresh[e.ts + e.message] = 1; } });
        items = items.slice(-60); since = items[items.length - 1].ts;
        if (Object.keys(fresh).length) x = 0;    // jump back so the newest item is in view
      }
      render(fresh);
    }).catch(function () {}).then(function () { timer = setTimeout(poll, d.hidden ? 180000 : 45000); /* (2026-10-20) big moments only now */ });
  }
  function step(t) {
    requestAnimationFrame(step);
    var dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
    if (!track || paused) return;
    var half = track.scrollWidth / 2; if (!half) return;
    x -= dt * 55; if (-x >= half) x += half;
    track.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
  }
  function start() { build(); render(); poll(); setInterval(function () { render(); }, 60000); }
  d.addEventListener('visibilitychange', function () { if (!d.hidden) { clearTimeout(timer); poll(); } });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
  w.TMTicker = { refresh: function () { clearTimeout(timer); poll(); } };
})(window, document);
