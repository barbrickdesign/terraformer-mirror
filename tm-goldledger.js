/* ─────────────────────────────────────────────────────────────────────────────
   tm-goldledger.js — tap your gold balance (map header or 3D camp) to see where
   your gold comes from and where it goes: profit & loss by category, a daily
   chart, your biggest earners and costs, and every entry.
   Data: game-api GET /gold/ledger (public.tm_gold_ledger).
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMGoldLedger) return;
  var CAT_ICON = { Mining: '⛏️', Land: '🗺️', Tools: '🛠️', Upgrades: '🏗️', Camps: '🏕️', Market: '📈', Fuel: '⛽', Investments: '💼', Drones: '🚁',
    Prospectors: '🧭', 'Gems & specimens': '💎', Conversion: '🔁', Purchases: '🛒', 'Referrals & trades': '🤝', Admin: '🔧', Other: '•', 'Check-in': '📅',
    'Wallet deposits': '⬇️', 'Wallet withdrawals': '⬆️', 'Idle camps': '💤', 'Idle Autopilot': '⏱️', '3D camps (live)': '🏕️', Merchant: '🛒', 'Map auto-mining': '🗺️', 'Mining & sales': '⛏️' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { if (state.mode === 'tm') { var t = Number(n) || 0, ta = Math.abs(t); if (ta >= 1e6) return (t / 1e6).toFixed(2) + 'M'; if (ta >= 1e4) return (t / 1e3).toFixed(1) + 'k'; return t.toLocaleString(undefined, { maximumFractionDigits: 2 }); }
    n = Math.round(Number(n) || 0); var a = Math.abs(n); if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M'; if (a >= 1e4) return (n / 1e3).toFixed(1) + 'k'; return n.toLocaleString(); }
  function sgn(n) { return (n >= 0 ? '+' : '−') + fmt(Math.abs(n)); }
  function col(n) { return n >= 0 ? '#7cff9b' : '#ff9a9a'; }
  var box = null, state = { mode: 'gold', days: 30, filter: 'all', cat: null, data: null };
  function unit() { return state.mode === 'tm' ? 'Energy' : 'gold'; }

  function css() {
    if (d.getElementById('tmgl-css')) return;
    var s = d.createElement('style'); s.id = 'tmgl-css';
    // fits any phone: the panel never goes above the top of the screen (safe areas included), and the
    // header with the ✕ stays pinned while the content scrolls underneath
    s.textContent = '#tmgl{position:fixed;inset:0;z-index:100500;background:rgba(5,6,10,.72);display:flex;align-items:flex-end;justify-content:center;font-family:system-ui,sans-serif;padding-top:max(10px,env(safe-area-inset-top))}' +
      // the header (title + ✕) is OUTSIDE the scrolling area, so it can never scroll off-screen
      '#tmgl .hd{flex:0 0 auto;background:#14120e;padding:10px 14px 8px;border-bottom:1px solid rgba(255,215,0,.15);display:flex;justify-content:space-between;align-items:center;gap:8px;border-radius:16px 16px 0 0}' +
      '#tmgl #tmgl-b{flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:8px 14px 22px;margin:0!important}' +
      '#tmgl .x{min-width:44px;min-height:44px;border-radius:10px;background:rgba(255,255,255,.06)!important}' +
      '#tmgl .w{display:flex;flex-direction:column;width:min(720px,100%);max-height:calc(var(--cfg-vh,1vh) * 100 - max(14px,env(safe-area-inset-top)) - 6px);max-height:calc(var(--cfg-vh,1vh) * 100 - max(14px,env(safe-area-inset-top)) - 6px);overflow:hidden;background:#14120e;border:1px solid rgba(255,215,0,.28);border-radius:16px 16px 0 0;color:#f3e6c4;box-shadow:0 -10px 40px rgba(0,0,0,.6)}' +
      '@media(min-width:760px){#tmgl{align-items:center}#tmgl .w{border-radius:16px}}' +
      '#tmgl h3{margin:0;font-size:16px;color:#ffd86b;min-width:0}#tmgl .x{flex:0 0 auto;border:1px solid rgba(255,215,0,.3);color:#ffe39a;font-size:20px;cursor:pointer}' +
      '#tmgl .g{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:10px 0}#tmgl .c{background:rgba(255,255,255,.04);border-radius:10px;padding:8px}' +
      '#tmgl .k{font-size:10px;color:#a99d84;text-transform:uppercase;letter-spacing:.4px}#tmgl .v{font:800 16px system-ui}' +
      '#tmgl .sec{margin-top:12px;font-size:12px;color:#cbbd9c;font-weight:700}#tmgl .seg button{flex:1;padding:5px 0;border-radius:8px;border:1px solid rgba(255,215,0,.25);background:rgba(255,255,255,.04);color:#f3e6c4;font-size:12px;cursor:pointer}' +
      '#tmgl .seg button.on{background:rgba(255,215,0,.18);border-color:#ffd86b}#tmgl .row{display:flex;align-items:center;gap:8px;font-size:12px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.06)}' +
      '#tmgl .bar{height:7px;border-radius:4px}#tmgl .cat{cursor:pointer}#tmgl .cat:hover{background:rgba(255,255,255,.03)}';
    d.head.appendChild(s);
  }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function player() { try { return w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); } catch (_) { return null; } }

  function open(mode) {
    var p = player(); if (!p || !api()) return;
    var m = mode === 'tm' ? 'tm' : 'gold'; if (m !== state.mode) { state.cat = null; state.filter = 'all'; } state.mode = m;
    css(); close();
    box = d.createElement('div'); box.id = 'tmgl';
    box.innerHTML = '<div class="w"><div class="hd"><h3>' + (state.mode === 'tm' ? '⚡ Energy ledger — profit &amp; loss' : '💰 Gold ledger — profit &amp; loss') + '</h3><button class="x" aria-label="Close">✕</button></div><div id="tmgl-b" style="margin-top:8px;color:#a99d84">Loading your history…</div></div>';
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    box.querySelector('.x').onclick = close;
    if (!open._esc) { open._esc = true; d.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); }); }
    d.body.appendChild(box);
    load();
  }
  function close() { if (box) { box.remove(); box = null; } }
  function load() {
    var p = player(); if (!p) return;
    var mode = state.mode;
    var calls = [api().get((mode === 'tm' ? '/tm/ledger' : '/gold/ledger') + '?userId=' + encodeURIComponent(p.userId) + '&days=' + state.days)];
    if (mode === 'tm') calls.push(api().get('/tm/allowance?userId=' + encodeURIComponent(p.userId)).catch(function () { return null; }));
    Promise.all(calls).then(function (rs) {
      var r = rs[0];
      if (!r || !r.ok) throw new Error((r && r.error) || 'Ledger unavailable');
      if (mode !== state.mode) return;
      r.allowance = rs[1] && rs[1].ok ? rs[1] : null;
      state.data = r; draw();
    }).catch(function (e) { var b = box && box.querySelector('#tmgl-b'); if (b) b.innerHTML = '<span style="color:#ff9a9a">Could not load: ' + esc(e.message || e) + '</span>'; });
  }

  function chart(series) {
    var W = 680, H = 120, n = series.length || 1, bw = W / n, max = 1;
    series.forEach(function (s) { max = Math.max(max, s.in, s.out); });
    var mid = H / 2, svg = '<svg viewBox="0 0 ' + W + ' ' + (H + 16) + '" style="width:100%;height:auto;display:block">';
    svg += '<line x1="0" y1="' + mid + '" x2="' + W + '" y2="' + mid + '" stroke="rgba(255,255,255,.15)"/>';
    series.forEach(function (s, i) {
      var x = i * bw + bw * 0.15, wdt = Math.max(1, bw * 0.7), hi = s.in / max * (mid - 4), ho = s.out / max * (mid - 4);
      if (hi > 0) svg += '<rect x="' + x.toFixed(1) + '" y="' + (mid - hi).toFixed(1) + '" width="' + wdt.toFixed(1) + '" height="' + hi.toFixed(1) + '" fill="#4fd17a" rx="1"><title>' + s.day + ': +' + fmt(s.in) + ' in</title></rect>';
      if (ho > 0) svg += '<rect x="' + x.toFixed(1) + '" y="' + mid + '" width="' + wdt.toFixed(1) + '" height="' + ho.toFixed(1) + '" fill="#e2686a" rx="1"><title>' + s.day + ': −' + fmt(s.out) + ' out</title></rect>';
      if (s.net !== 0) { var ny = mid - s.net / max * (mid - 4); svg += '<circle cx="' + (x + wdt / 2).toFixed(1) + '" cy="' + ny.toFixed(1) + '" r="2" fill="#ffd86b"><title>' + s.day + ': net ' + sgn(s.net) + '</title></circle>'; }
    });
    var first = series[0], last = series[series.length - 1];
    if (first) svg += '<text x="0" y="' + (H + 13) + '" fill="#8a8070" font-size="10">' + first.day.slice(5) + '</text><text x="' + W + '" y="' + (H + 13) + '" fill="#8a8070" font-size="10" text-anchor="end">' + last.day.slice(5) + '</text>';
    return svg + '</svg>';
  }

  function draw() {
    var r = state.data, b = box && box.querySelector('#tmgl-b'); if (!r || !b) return;
    var T = r.totals, h = '';
    h += '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap"><div style="font:800 22px system-ui;color:#ffd86b">' + fmt(r.balance != null ? r.balance : r.gold) + ' ' + unit() + '</div>' +
      '<div class="seg" style="display:flex;gap:4px;min-width:200px">' + [7, 30, 90].map(function (n) { return '<button data-days="' + n + '" class="' + (state.days === n ? 'on' : '') + '">' + n + ' days</button>'; }).join('') + '</div></div>';
    h += '<div class="g">' + [['Last 24 h', T.h24], ['Last 7 days', T.d7], ['Last ' + r.days + ' days', T.all]].map(function (x) {
      return '<div class="c"><div class="k">' + x[0] + '</div><div class="v" style="color:' + col(x[1].net) + '">' + sgn(x[1].net) + '</div><div style="font-size:11px;color:#a99d84"><span style="color:#7cff9b">+' + fmt(x[1].in) + '</span> in · <span style="color:#ff9a9a">−' + fmt(x[1].out) + '</span> out</div></div>';
    }).join('') + '</div>';
    var days = Math.max(1, r.days), avg = T.all.net / days;
    // Estimated monthly: the last 7 days' pace (or the whole period if that's all there is), × 30
    var span = 7, base = T.d7; if (!(T.d7.in || T.d7.out)) { span = days; base = T.all; }
    var mNet = base.net / span * 30, mIn = base.in / span * 30, mOut = base.out / span * 30;
    h += '<div style="margin:10px 0 4px;padding:10px 12px;border-radius:12px;background:linear-gradient(90deg,rgba(255,216,107,.12),rgba(124,255,155,.06));border:1px solid rgba(255,216,107,.3)">' +
      '<div class="k">Estimated per month (at your last ' + (span === 7 ? '7 days\'' : span + ' days\'') + ' pace)</div>' +
      '<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="v" style="font-size:22px;color:' + col(mNet) + '">' + sgn(mNet) + ' ' + unit() + '</span>' +
      '<span style="font-size:12px;color:#a99d84">earning <b style="color:#7cff9b">+' + fmt(mIn) + '</b> · spending <b style="color:#ff9a9a">−' + fmt(mOut) + '</b></span></div></div>';
    h += '<div style="font-size:12px;color:#cbbd9c">Average <b style="color:' + col(avg) + '">' + sgn(avg) + ' ' + unit() + '/day</b>' + (T.all.out > 0 ? ' · you keep <b>' + Math.round(Math.max(0, T.all.net) / Math.max(1, T.all.in) * 100) + '%</b> of what you earn' : '') + (r.truncated ? ' · showing the latest 5,000 entries' : '') + '</div>';
    if (state.mode === 'tm' && r.allowance) {
      var A = r.allowance, pct = Math.min(100, A.used / Math.max(1, A.cap) * 100);
      h += '<div class="sec">Today\'s mining payout allowance</div><div style="font-size:12px;color:#cbbd9c"><b style="color:#ffd86b">' + fmt(A.used) + ' / ' + fmt(A.cap) + ' Energy</b> used' + (A.owed > 0 ? ' · <b>' + fmt(A.owed) + ' Energy banked</b>, paid first as new allowance opens' : '') + '</div>' +
        '<div style="height:7px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden;margin:4px 0"><div style="height:100%;width:' + pct.toFixed(1) + '%;background:linear-gradient(90deg,#c9971c,#ffd86b)"></div></div>';
    }
    h += '<div class="sec">Daily ' + unit() + ' — in (green) · out (red) · net (dot)</div>' + chart(r.series || []);
    // categories
    var maxC = 1; (r.categories || []).forEach(function (c) { maxC = Math.max(maxC, c.in, c.out); });
    h += '<div class="sec">Profit &amp; loss by activity <span style="font-weight:400;color:#8a8070">(tap one to filter)</span></div>';
    h += (r.categories || []).map(function (c) {
      return '<div class="row cat" data-cat="' + esc(c.category) + '" style="' + (state.cat === c.category ? 'background:rgba(255,215,0,.08)' : '') + '"><span style="width:20px;text-align:center">' + (CAT_ICON[c.category] || '•') + '</span>' +
        '<span style="flex:0 0 120px">' + esc(c.category) + '</span><span style="flex:1;display:flex;flex-direction:column;gap:2px">' +
        '<span class="bar" style="width:' + (c.in / maxC * 100).toFixed(1) + '%;background:#4fd17a"></span><span class="bar" style="width:' + (c.out / maxC * 100).toFixed(1) + '%;background:#e2686a"></span></span>' +
        '<span style="flex:0 0 90px;text-align:right;font-weight:800;color:' + col(c.net) + '">' + sgn(c.net) + '</span></div>';
    }).join('') || '<div style="color:#8a8070;font-size:12px;padding:6px 0">No gold activity in this period yet.</div>';
    // top earners / spends
    function tops(list, plus) {
      return (list || []).slice(0, 6).map(function (t) { return '<div class="row"><span style="width:20px;text-align:center">' + (CAT_ICON[t.category] || '•') + '</span><span style="flex:1">' + esc(t.label) + ' <span style="color:#8a8070">×' + t.n + '</span></span><b style="color:' + (plus ? '#7cff9b' : '#ff9a9a') + '">' + (plus ? '+' : '−') + fmt(t.total) + '</b></div>'; }).join('') || '<div style="color:#8a8070;font-size:12px">—</div>';
    }
    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px"><div><div class="sec">Biggest sources of gold</div>' + tops(r.topEarners, true) + '</div><div><div class="sec">Biggest costs</div>' + tops(r.topSpends, false) + '</div></div>';
    if (r.plots && r.plots.length) {
      h += '<div class="sec">By plot</div>' + r.plots.map(function (q) {
        return '<div class="row"><span style="width:20px;text-align:center">📍</span><span style="flex:1">' + esc(q.plotId) + ' <span style="color:#8a8070">×' + q.n + '</span></span><span style="color:#7cff9b;margin-right:8px">+' + fmt(q.in) + '</span><span style="color:#ff9a9a;margin-right:8px">−' + fmt(q.out) + '</span><b style="flex:0 0 80px;text-align:right;color:' + col(q.net) + '">' + sgn(q.net) + '</b></div>';
      }).join('');
    }
    if (r.campParts && r.campParts.length) {
      var maxP = 1; r.campParts.forEach(function (q) { maxP = Math.max(maxP, q.in, q.out); });
      h += '<div class="sec">Inside your 3D camps — what earned and what cost Energy</div>' + r.campParts.map(function (q) {
        return '<div class="row"><span style="flex:0 0 150px">' + esc(q.item) + '</span><span style="flex:1;display:flex;flex-direction:column;gap:2px"><span class="bar" style="width:' + (q.in / maxP * 100).toFixed(1) + '%;background:#4fd17a"></span><span class="bar" style="width:' + (q.out / maxP * 100).toFixed(1) + '%;background:#e2686a"></span></span><span style="flex:0 0 80px;text-align:right;font-weight:800;color:' + col(q.net) + '">' + sgn(q.net) + '</span></div>';
      }).join('');
    }
    // entries
    h += '<div class="sec" style="display:flex;justify-content:space-between;align-items:center">Entries' + (state.cat ? ' — ' + esc(state.cat) + ' <a href="#" data-clear="1" style="color:#ffd86b;font-weight:400">show all</a>' : '') +
      '<span class="seg" style="display:flex;gap:4px;min-width:170px">' + [['all', 'All'], ['in', 'In'], ['out', 'Out']].map(function (f) { return '<button data-f="' + f[0] + '" class="' + (state.filter === f[0] ? 'on' : '') + '">' + f[1] + '</button>'; }).join('') + '</span></div>';
    var rows = (r.rows || []).filter(function (x) { var dd = Number(x.delta) || 0; if (state.filter === 'in' && dd <= 0) return false; if (state.filter === 'out' && dd >= 0) return false; if (state.cat && (x.category || 'Other') !== state.cat) return false; return true; });
    var lastDay = '';
    h += '<div style="max-height:320px;overflow:auto">' + (rows.slice(0, 250).map(function (x) {
      var dt = new Date(x.at), day = dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }), dd = Number(x.delta) || 0, out = '';
      if (day !== lastDay) { out += '<div style="font-size:10px;color:#8a8070;margin:8px 0 2px;text-transform:uppercase">' + esc(day) + '</div>'; lastDay = day; }
      return out + '<div class="row"><span style="width:20px;text-align:center">' + (CAT_ICON[x.category] || '•') + '</span><span style="flex:1;min-width:0">' + esc(x.label || x.category) +
        '<br><span style="font-size:10px;color:#8a8070">' + dt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + ' · ' + esc(x.category || 'Other') + (x.detail && x.detail.plotId ? ' · 📍 plot ' + esc(x.detail.plotId) : '') + (x.balance != null ? ' · balance ' + fmt(x.balance) : '') + (x.detail && x.detail.backfill ? ' · from history' : '') + (x.detail && x.detail.tx ? ' · <a target="_blank" rel="noopener" href="https://solscan.io/tx/' + esc(x.detail.tx) + '" style="color:#7fd8ff">tx ↗</a>' : '') + '</span></span>' +
        '<b style="color:' + col(dd) + '">' + sgn(dd) + '</b></div>';
    }).join('') || '<div style="color:#8a8070;font-size:12px;padding:6px 0">No entries.</div>') + '</div>';
    h += '<div style="font-size:10px;color:#8a8070;margin-top:8px">' + (state.mode === 'tm' ? 'Every Energy in and out — earned and spent in the game, deposited from or withdrawn to your crypto wallet. 3D camp settlements list what they were made of.' : 'Every change to your gold is recorded from now on, with its activity. Older purchases and plot trades are filled in from history.') + '</div>';
    b.innerHTML = h;
    Array.prototype.forEach.call(b.querySelectorAll('button[data-days]'), function (x) { x.onclick = function () { state.days = Number(x.getAttribute('data-days')); b.innerHTML = '<span style="color:#a99d84">Loading…</span>'; load(); }; });
    Array.prototype.forEach.call(b.querySelectorAll('button[data-f]'), function (x) { x.onclick = function () { state.filter = x.getAttribute('data-f'); draw(); }; });
    Array.prototype.forEach.call(b.querySelectorAll('.cat'), function (x) { x.onclick = function () { var c = x.getAttribute('data-cat'); state.cat = state.cat === c ? null : c; draw(); }; });
    var clr = b.querySelector('[data-clear]'); if (clr) clr.onclick = function (e) { e.preventDefault(); state.cat = null; draw(); };
  }

  // Tap the gold balance anywhere (map header, 3D camp HUD) to open it.
  d.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest('#cfg-gold-chip, #cfg-m3d-goldpill');
    if (t) { e.preventDefault(); open('gold'); }
    var tt = e.target && e.target.closest && e.target.closest('#cfg-m3d-energy');   // 3D camp Energy balance (the + button still buys Energy)
    if (tt) { e.preventDefault(); open('tm'); }
  }, true);
  w.TMGoldLedger = { open: function () { open('gold'); }, close: close };
  w.TMLedgerView = { open: open, close: close };   // open('tm') | open('gold')
})(window, document);
