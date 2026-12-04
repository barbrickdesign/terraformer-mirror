/* ─────────────────────────────────────────────────────────────────────────────
   TerraMine Market — full-page trading floor (Marketplace v2)
   Plots · Mined assets · Auctions · Offers · Market data & price charts.
   All prices are checked server-side against a regulated fair value, all
   trades are escrowed, and every trade is recorded (see game-api market2.js).
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  var COIN = 'images/brand/energy-coin-64.webp';
  var S = { tab: 'plots', data: null, sort: 'value', q: '', timer: null, open: false };

  function g() { return w.cfgGame || null; }
  function api() { return g() && g()._api; }
  function me() { return g() && g().getPlayer && g().getPlayer(); }
  function toast(m, t) { try { g()._toast(m, t); } catch (_) { alert(m); } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n, dp) { n = Number(n) || 0; if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(2) + 'M'; if (Math.abs(n) >= 1e4) return (n / 1e3).toFixed(1) + 'k'; return n.toLocaleString(undefined, { maximumFractionDigits: dp == null ? 2 : dp }); }
  function cur(c) { return c === 'tm' ? '<img class="tmm-coin" src="' + COIN + '" alt="Energy">' : '💰'; }
  function money(v, c) { return '<b>' + fmt(v) + '</b> ' + cur(c); }
  function ago(ts) { var s = (Date.now() - new Date(ts).getTime()) / 1000; if (s < 60) return 'now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return Math.floor(s / 86400) + 'd ago'; }
  function left(ts) { var s = Math.max(0, (new Date(ts).getTime() - Date.now()) / 1000); var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60); return h ? h + 'h ' + m + 'm' : m + 'm ' + x + 's'; }
  function titleCase(s) { return String(s || '').replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }
  function deal(p) { if (p == null) return ''; if (p >= 10) return '<span class="tmm-tag good">' + Math.round(p) + '% below fair</span>'; if (p <= -50) return '<span class="tmm-tag warn">' + Math.round(-p) + '% above fair</span>'; return '<span class="tmm-tag">fair price</span>'; }

  /* ── shell ── */
  function build() {
    if (d.getElementById('tmm')) return;
    var el = d.createElement('div'); el.id = 'tmm'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<div class="tmm-head">' +
        '<div class="tmm-title">🛒 Market <span class="tmm-sub">trade plots &amp; everything you mine</span></div>' +
        '<div class="tmm-bal" id="tmm-bal"></div>' +
        '<button class="tmm-x" id="tmm-close" aria-label="Close">✕</button>' +
      '</div>' +
      '<div class="tmm-tabs" id="tmm-tabs">' +
        ['plots:🗺️ Plots', 'realshop:🏛️ Real Specimens', 'assets:💎 Minerals & Gems', 'auctions:🔨 Auctions', 'sell:🏷️ Sell', 'data:📈 Market Data', 'activity:🧾 Activity'].map(function (t) {
          var p = t.split(':'); return '<button data-t="' + p[0] + '">' + p[1] + '</button>';
        }).join('') +
      '</div>' +
      '<div class="tmm-tools" id="tmm-tools"></div>' +
      '<div class="tmm-body" id="tmm-body"><div class="tmm-empty">Loading market…</div></div>' +
      '<div class="tmm-foot" id="tmm-foot"></div>' +
      '<div class="tmm-modal" id="tmm-modal" hidden><div class="tmm-card" id="tmm-modal-card"></div></div>';
    d.body.appendChild(el);
    el.querySelector('#tmm-close').onclick = close;
    el.querySelector('#tmm-tabs').onclick = function (e) { var b = e.target.closest('button[data-t]'); if (b) { S.tab = b.dataset.t; render(); } };
    el.querySelector('#tmm-modal').onclick = function (e) { if (e.target.id === 'tmm-modal') modal(null); };
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.open) { if (!d.getElementById('tmm-modal').hidden) modal(null); else close(); } });
  }
  function open(tab) {
    build(); S.open = true;
    if (typeof tab === 'string' && /^(plots|realshop|assets|auctions|sell|data|activity)$/.test(tab)) { S.tab = tab; if (tab === 'plots') { S.q = ''; S.sort = 'value'; } if (S.data) render(); }
    var el = d.getElementById('tmm'); el.classList.add('open'); el.setAttribute('aria-hidden', 'false');
    d.body.classList.add('tmm-lock');
    load(); clearInterval(S.timer); S.timer = setInterval(function () { if (S.open) { if (S.tab === 'auctions') render(); } }, 1000);
    S.refresh = setInterval(function () { if (S.open) load(true); }, 30000);
  }
  function close() {
    S.open = false; clearInterval(S.timer); clearInterval(S.refresh);
    var el = d.getElementById('tmm'); if (el) { el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); }
    d.body.classList.remove('tmm-lock');
    try { var nav = d.querySelector('.cfg-nav-tab.active'); if (nav) nav.classList.remove('active'); } catch (_) {}
  }
  function load(quiet) {
    var p = me(); if (!api()) return;
    if (!quiet) d.getElementById('tmm-body').innerHTML = '<div class="tmm-empty">Loading market…</div>';
    api().get('/market2' + (p ? '?userId=' + encodeURIComponent(p.userId) : '')).then(function (r) { S.data = r; render(); })
      .catch(function (e) { d.getElementById('tmm-body').innerHTML = '<div class="tmm-empty">Could not load the market: ' + esc(e.message || e) + '</div>'; });
  }
  function after(msg) { toast(msg, 'success'); try { g()._syncPlayer(); } catch (_) {} load(true); }
  function err(e) { toast((e && e.message) || String(e), 'error'); }
  function post(path, body) { var p = me(); if (!p) { toast('Sign in first', 'error'); return Promise.reject(new Error('Sign in first')); } return api().post(path, Object.assign({ userId: p.userId }, body)); }

  /* ── 🏕️ Import from camps (game-api /camps/inventory + /camps/ship) ── */
  function loadCamps() {
    var box = d.getElementById('tmm-camps'), p = me(); if (!box || !p || !api()) return;
    api().get('/camps/inventory?userId=' + encodeURIComponent(p.userId)).then(function (r) {
      var camps = (r && r.camps) || []; if (!d.getElementById('tmm-camps')) return;
      if (!camps.length) { box.innerHTML = '<div class="tmm-empty small">Nothing stored in your camps (or they haven\'t synced yet — open a camp once on this device).</div>'; return; }
      box.innerHTML = camps.map(function (c) {
        var items = (c.items || []).filter(function (it) { return it.shippable !== false; });
        return '<div class="tmm-card-i" style="margin-bottom:8px"><div class="tmm-row"><span class="tmm-kind">🏕️ ' + esc(c.name ? titleCase(c.name) + ' · ' : '') + esc(c.plotId) + ' · Mine Lv ' + (c.level || 1) + '</span><span class="tmm-tag">' + fmt(c.count, 0) + ' items</span></div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:4px;margin:6px 0">' + items.map(function (it) {
            return '<span style="display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border-radius:8px;background:rgba(255,255,255,.05);font-size:12px">' + gi(it.id, it.name, 20, it.icon) + ' ' + esc(it.name) + ' <b style="color:#ffd86b">×' + fmt(it.qty, 0) + '</b>' +
              '<button data-ci="' + esc(c.plotId) + '" data-cid="' + esc(it.id) + '" data-cq="' + it.qty + '" data-ask="1" style="font-size:10px;padding:1px 6px">Qty…</button>' + (it.qty > 1 ? '<button data-ci="' + esc(c.plotId) + '" data-cid="' + esc(it.id) + '" data-cq="' + it.qty + '" style="font-size:10px;padding:1px 6px">All</button>' : '') + '</span>';
          }).join('') + '</div>' +
          '<div class="tmm-actions"><button class="pri" data-ciall="' + esc(c.plotId) + '">📦 Import everything from this camp</button></div></div>';
      }).join('') + '<div class="tmm-muted" style="font-size:11px">Up to 500 items per trip. Each plot can only ship what its ground can still give (the same finite reserve as the merchant).</div>';
      box.querySelectorAll('button[data-ci]').forEach(function (b) { b.onclick = function () { var it = {}, mx = Number(b.dataset.cq);
        if (b.dataset.ask) { var v = prompt('Import how many? (1–' + mx + ')', String(mx)); if (v == null) return; var k = Math.floor(Number(v)); if (!(k > 0)) return; it[b.dataset.cid] = Math.min(k, mx); } else it[b.dataset.cid] = mx;
        b.disabled = true;
        post('/camps/ship', { plotId: b.dataset.ci, items: it }).then(function (r) { after(r.message || 'Imported'); }).catch(function (e) { b.disabled = false; err(e); }); }; });
      box.querySelectorAll('button[data-ciall]').forEach(function (b) { b.onclick = function () { b.disabled = true; b.textContent = 'Importing…';
        post('/camps/ship', { plotId: b.dataset.ciall, all: true }).then(function (r) { after(r.message || 'Imported'); }).catch(function (e) { b.disabled = false; b.textContent = '📦 Import everything from this camp'; err(e); }); }; });
    }).catch(function (e) { box.innerHTML = '<div class="tmm-empty small">Could not read your camps: ' + esc((e && e.message) || e) + '</div>'; });
  }

  /* ── render ── */
  function render() {
    var D = S.data; if (!D) return;
    d.querySelectorAll('#tmm-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === S.tab); });
    var b = D.balances; d.getElementById('tmm-bal').innerHTML = b ? money(b.gold, 'gold') + ' &nbsp; ' + money(b.tm, 'tm') : '<span class="tmm-muted">Sign in to trade</span>';
    d.getElementById('tmm-foot').innerHTML = '🛡️ Fair-value protection: prices must stay within ' + D.rules.assetBand[0] + '×–' + D.rules.assetBand[1] + '× of fair value for items and ' + D.rules.plotBand[0] + '×–' + D.rules.plotBand[1] + '× for plots · ' + D.rules.feePct + '% seller fee · bids &amp; offers held in escrow';
    var tools = d.getElementById('tmm-tools');
    tools.innerHTML = S.tab === 'realshop' ? '' : (S.tab === 'plots' || S.tab === 'assets' || S.tab === 'auctions' || S.tab === 'data')
      ? '<input id="tmm-q" placeholder="Search…" value="' + esc(S.q) + '">' +
        '<select id="tmm-sort"><option value="value">Most valuable</option><option value="deal">Best deals</option><option value="price">Lowest price</option><option value="new">Newest</option></select>'
      : '';
    var q = d.getElementById('tmm-q'); if (q) { q.oninput = function () { S.q = q.value; renderBody(); }; }
    var so = d.getElementById('tmm-sort'); if (so) { so.value = S.sort; so.onchange = function () { S.sort = so.value; renderBody(); }; }
    renderBody();
  }
  function match(txt) { return !S.q || String(txt).toLowerCase().indexOf(S.q.toLowerCase()) >= 0; }
  function sorted(arr, val, price, when, dl) {
    var a = arr.slice();
    if (S.sort === 'deal') a.sort(function (x, y) { return (dl(y) || -999) - (dl(x) || -999); });
    else if (S.sort === 'price') a.sort(function (x, y) { return price(x) - price(y); });
    else if (S.sort === 'new') a.sort(function (x, y) { return new Date(when(y)) - new Date(when(x)); });
    else a.sort(function (x, y) { return val(y) - val(x); });
    return a;
  }
  function renderBody() {
    var D = S.data, body = d.getElementById('tmm-body'), h = '';
    // 🏛️ Merlin's Mineral & Gem Shop (tm-mineralshop.js) draws and refreshes itself — don't rebuild it on the market's 30 s refresh
    if (S.tab === 'realshop') { if (!body.querySelector('#tms-root')) { if (w.TMShop) w.TMShop.mount(body); else body.innerHTML = '<div class="tmm-empty">The specimen shop is loading…</div>'; } return; }
    if (S.tab === 'plots') {
      var rows = sorted(D.plots.filter(function (r) { return match(r.plotId + ' ' + r.plot.type + ' ' + r.plot.region + ' ' + r.sellerName); }),
        function (r) { return r.fairTm; }, function (r) { return r.priceTm; }, function (r) { return r.listedAt; }, function (r) { return r.dealPct; });
      h = rows.length ? '<div class="tmm-grid">' + rows.map(plotCard).join('') + '</div>' : empty('No plots are for sale right now.', 'List one of yours from the Sell tab, or make an offer on any owned plot from the map.');
    } else if (S.tab === 'assets') {
      var al = sorted(D.assets.filter(function (r) { return match(r.name + ' ' + r.sellerName); }),
        function (r) { return r.totalTm; }, function (r) { return r.unitTm; }, function (r) { return r.listedAt; }, function (r) { return r.dealPct; });
      h = al.length ? '<div class="tmm-list">' + al.map(assetRow).join('') + '</div>' : empty('No minerals or gems are listed yet.', 'Ship items from your 3D mines to your Market Vault, then list them in the Sell tab.');
    } else if (S.tab === 'auctions') {
      var au = sorted(D.auctions.filter(function (a) { return match(a.title + ' ' + a.sellerName); }),
        function (a) { return a.fairTm || 0; }, function (a) { return a.minNextBid; }, function (a) { return a.startedAt; }, function () { return 0; });
      h = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 10px"><button class="tmm-btn" id="tmm-start-auction" style="padding:9px 14px;border-radius:10px;border:1px solid rgba(255,215,0,.5);background:linear-gradient(180deg,#5a4510,#3a2c08);color:#ffe9a8;font-weight:800;cursor:pointer">🔨 Start an auction</button><span style="color:#9aa;font-size:12px">Auction one of your plots or any lot from your Market Vault — pick it and press <b>Auction</b>.</span></div>'
        + (au.length ? '<div class="tmm-grid">' + au.map(auctionCard).join('') + '</div>' : empty('No live auctions right now.', 'Be the first — tap 🔨 Start an auction above.'));
    } else if (S.tab === 'sell') h = sellTab();
    else if (S.tab === 'data') h = dataTab();
    else if (S.tab === 'activity') h = activityTab();
    if (S.data && S.data._offline) {   // server busy: showing the last good copy (device cache or the signed public snapshot)
      h = '<div class="tmm-empty small" style="border:1px solid rgba(255,190,80,.5);color:#ffd88a;margin-bottom:10px">📶 The server is busy — showing market data from <b>' + (S.data._asOf ? new Date(S.data._asOf).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'earlier') + '</b> (' + esc(S.data._source || 'saved') + '). Buys and listings are saved and sent automatically when it recovers.</div>' + h;
    }
    body.innerHTML = h;
    if (S.tab === 'sell') setTimeout(loadCamps, 0);
    var sab = body.querySelector('#tmm-start-auction'); if (sab) sab.onclick = function () { S.tab = 'sell'; render(); setTimeout(function () { var t = body.querySelector('[data-a^="auction"]'); if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.style.boxShadow = '0 0 0 3px #ffd86b'; } }, 60); };
    wire(body);
  }
  function empty(a, b) { return '<div class="tmm-empty"><div>' + a + '</div><div class="tmm-muted">' + b + '</div></div>'; }

  function plotCard(r) {
    var p = r.plot, mine = me() && r.seller === me().userId;
    return '<div class="tmm-card-i">' +
      '<div class="tmm-row"><span class="tmm-kind">' + (p.isRiver ? '🌊 River' : '⛰️ Land') + ' · ' + esc(titleCase(p.type || 'plot')) + '</span>' + deal(r.dealPct) + '</div>' +
      '<div class="tmm-name">' + esc(titleCase(p.region || 'Unknown region')) + '</div>' +
      '<div class="tmm-meta">Mineral score <b>' + (p.mineralScore != null ? p.mineralScore : '?') + '</b> · Tier ' + (p.upgradeTier || 1) + ' · ' + esc(r.plotId) + '</div>' +
      '<div class="tmm-price">' + money(r.price, r.currency) + '<span class="tmm-muted"> · fair ≈ ' + fmt(r.fairTm) + ' Energy</span></div>' +
      '<div class="tmm-meta">Seller: ' + esc(r.sellerName) + ' · listed ' + ago(r.listedAt) + '</div>' +
      '<div class="tmm-actions">' +
        (mine ? '<button data-a="unlist" data-id="' + esc(r.plotId) + '">Remove listing</button>' : '<button class="pri" data-a="buyplot" data-id="' + esc(r.plotId) + '" data-p="' + r.price + '" data-c="' + r.currency + '">Buy</button>') +
        '<button data-a="map" data-lat="' + p.lat + '" data-lng="' + p.lng + '">View on map</button>' +
        '<button data-a="chart" data-item="plot:' + esc(p.type || 'standard') + '" data-name="' + esc(titleCase(p.type || 'plot')) + ' plots">Price history</button>' +
      '</div></div>';
  }
  // real stone / mineral pictures (tm-gemart.js) instead of emoji — tap one for its 360° view
  function gi(id, name, px, fb) { return (w.tmGemImg && w.tmGemImg({ id: id, name: name }, px)) || fb; }
  function assetRow(r) {
    var mine = me() && r.seller === me().userId;
    return '<div class="tmm-li"><div class="tmm-ico">' + gi(r.assetId, r.name, 36, r.icon) + '</div>' +
      '<div class="tmm-grow"><div class="tmm-name">' + esc(r.name) + ' <span class="tmm-muted">×' + fmt(r.qty, 0) + '</span> ' + (mine ? '<span class="tmm-tag good">your listing</span> ' : '') + deal(r.dealPct) + '</div>' +
      '<div class="tmm-meta">' + money(r.unitPrice, r.currency) + ' each · fair ≈ ' + fmt(r.fairTm) + ' Energy · ' + esc(r.sellerName) + ' · ' + ago(r.listedAt) + '</div></div>' +
      '<div class="tmm-actions">' + (mine ? '<button data-a="cancelasset" data-id="' + r.id + '">Cancel</button>'
        : '<button class="pri" data-a="buyasset" data-id="' + r.id + '" data-q="' + r.qty + '" data-p="' + r.unitPrice + '" data-c="' + r.currency + '" data-n="' + esc(r.name) + '">Buy</button>') +
      '<button data-a="chart" data-item="asset:' + esc(r.assetId) + '" data-name="' + esc(r.name) + '">📈</button></div></div>';
  }
  function auctionCard(a) {
    var mine = me() && a.seller === me().userId, lead = me() && a.highBid && a.highBid.userId === me().userId;
    return '<div class="tmm-card-i' + (lead ? ' lead' : '') + '">' +
      '<div class="tmm-row"><span class="tmm-kind">' + (a.kind === 'plot' ? '🗺️ Plot' : gi(a.assetId, a.title && a.title.replace(/^\d+×\s*/, ''), 22, a.icon || '📦') + ' Lot') + '</span><span class="tmm-timer">⏱ ' + left(a.endsAt) + '</span></div>' +
      '<div class="tmm-name">' + esc(a.title) + '</div>' +
      (a.kind === 'plot' ? '<div class="tmm-meta">' + esc(titleCase(a.region || '')) + ' · score ' + (a.mineralScore != null ? a.mineralScore : '?') + '</div>' : '') +
      '<div class="tmm-price">' + (a.highBid ? 'High bid ' + money(a.highBid.amount, a.currency) : 'Starts at ' + money(a.reserve, a.currency)) + '</div>' +
      '<div class="tmm-meta">' + (a.highBid ? esc(a.highBidder) + (lead ? ' (you)' : '') + ' · ' + (a.bids || []).length + ' bid(s)' : 'No bids yet') + ' · fair ≈ ' + fmt(a.fairTm) + ' Energy · by ' + esc(a.sellerName) + '</div>' +
      '<div class="tmm-actions">' + (mine ? (a.highBid ? '<span class="tmm-muted">Your auction</span>' : '<button data-a="cancelauction" data-id="' + a.id + '">Cancel</button>')
        : '<button class="pri" data-a="bid" data-id="' + a.id + '" data-min="' + a.minNextBid + '" data-c="' + a.currency + '">Bid ' + fmt(a.minNextBid) + '+</button>') + '</div></div>';
  }
  function sellTab() {
    var D = S.data, h = '';
    if (!me()) return empty('Sign in to sell.', '');
    if (D.incomingOffers.length) {
      h += '<h3>📩 Offers on your plots</h3><div class="tmm-list">' + D.incomingOffers.map(function (o) {
        return '<div class="tmm-li"><div class="tmm-ico">📩</div><div class="tmm-grow"><div class="tmm-name">' + money(o.amount, o.currency) + ' for ' + esc(o.plotId) + '</div>' +
          '<div class="tmm-meta">from ' + esc(o.buyerName) + ' · fair ≈ ' + fmt(o.fairTm) + ' Energy · expires in ' + left(o.expiresAt) + '</div></div>' +
          '<div class="tmm-actions"><button class="pri" data-a="acceptoffer" data-id="' + o.id + '">Accept</button><button data-a="declineoffer" data-id="' + o.id + '">Decline</button></div></div>';
      }).join('') + '</div>';
    }
    h += '<h3>📦 Market Vault <span class="tmm-muted">items shipped from your 3D mines</span></h3>';
    h += D.vault.length ? '<div class="tmm-grid">' + D.vault.map(function (v) {
      return '<div class="tmm-card-i">' +
        '<div class="tmm-row"><span class="tmm-kind">📦 In your vault</span><span class="tmm-tag">×' + fmt(v.qty, 0) + '</span></div>' +
        '<div class="tmm-name"><span style="font-size:22px">' + gi(v.assetId, v.name, 34, v.icon) + '</span> ' + esc(v.name) + '</div>' +
        '<div class="tmm-price">≈ ' + fmt(v.valueTm) + ' <span class="tmm-muted">Energy for the lot</span></div>' +
        '<div class="tmm-meta">Fair ≈ ' + fmt(v.fairTm) + ' Energy each</div>' +
        '<div class="tmm-actions"><button class="pri" data-a="listasset" data-id="' + esc(v.assetId) + '" data-q="' + v.qty + '" data-f="' + v.fairTm + '" data-n="' + esc(v.name) + '">List</button>' +
        '<button data-a="auctionasset" data-id="' + esc(v.assetId) + '" data-q="' + v.qty + '" data-f="' + v.fairTm + '" data-n="' + esc(v.name) + '">Auction</button>' +
        '<button data-a="sellsys" data-id="' + esc(v.assetId) + '" data-q="' + v.qty + '" data-n="' + esc(v.name) + '">Sell to system</button>' +
        '<button data-a="chart" data-item="asset:' + esc(v.assetId) + '" data-name="' + esc(v.name) + '">📈</button></div></div>';
    }).join('') + '</div>' : '<div class="tmm-empty small">Your vault is empty. Import from your camps below, or in any 3D mine open the Bank and tap <b>📦 Ship</b>.</div>';
    // (Ryan 2026-10-16) everything your 3D camps hold, ready to import into the Market Vault without opening the camp
    h += '<h3>🏕️ Import from your 3D camps <span class="tmm-muted">bank vaults &amp; backpacks — the items leave on the camp\'s train</span></h3><div id="tmm-camps"><div class="tmm-empty small">Reading your camps…</div></div>';
    h += '<h3>🗺️ Your plots</h3>';
    h += D.myPlots.length ? '<div class="tmm-grid">' + D.myPlots.map(myPlotCard).join('') + '</div>' : '<div class="tmm-empty small">You don\'t own any plots yet.</div>';
    return h;
  }
  // Your plots — same card as the market browser, with selling actions
  function myPlotCard(p) {
    var st = p.listed ? '<span class="tmm-tag good">listed</span>' : p.inAuction ? '<span class="tmm-tag">in auction</span>' : '<span class="tmm-tag">not listed</span>';
    return '<div class="tmm-card-i">' +
      '<div class="tmm-row"><span class="tmm-kind">' + (p.isRiver ? '🌊 River' : '⛰️ Land') + ' · ' + esc(titleCase(p.type || 'plot')) + '</span>' + st + '</div>' +
      '<div class="tmm-name">' + esc(titleCase(p.region || 'Unknown region')) + '</div>' +
      '<div class="tmm-meta">Mineral score <b>' + (p.mineralScore != null ? p.mineralScore : '?') + '</b> · Tier ' + (p.upgradeTier || 1) + (p.improvements ? ' · ' + p.improvements + ' improvement' + (p.improvements > 1 ? 's' : '') : '') + (p.exhausted ? ' · <span class="tmm-tag warn">mined out</span>' : '') + ' · ' + esc(p.plotId) + '</div>' +
      '<div class="tmm-price">' + (p.listing ? money(p.listing.price, p.listing.currency) + '<span class="tmm-muted"> asking · fair ≈ ' + fmt(p.fairTm) + ' Energy</span>' : '≈ ' + fmt(p.fairTm) + ' <span class="tmm-muted">Energy fair value</span>') + '</div>' +
      '<div class="tmm-meta">' + (p.listing ? 'Listed ' + ago(p.listing.listedAt) : p.inAuction ? 'Auction running' : 'Ready to list or auction') + '</div>' +
      '<div class="tmm-actions">' +
        (p.listed ? '<button data-a="unlist" data-id="' + esc(p.plotId) + '">Remove listing</button>'
          : p.inAuction ? '' : '<button class="pri" data-a="listplot" data-id="' + esc(p.plotId) + '" data-f="' + p.fairTm + '">List for sale</button><button data-a="auctionplot" data-id="' + esc(p.plotId) + '" data-f="' + p.fairTm + '">Auction</button>') +
        (p.lat != null ? '<button data-a="map" data-lat="' + p.lat + '" data-lng="' + p.lng + '">View on map</button>' : '') +
        '<button data-a="chart" data-item="plot:' + esc(p.type || 'standard') + '" data-name="' + esc(titleCase(p.type || 'plot')) + ' plots">Price history</button>' +
      '</div></div>';
  }
  function tradeCard(t) {
    var u = me() && me().userId, side = t.buyer === u ? 'Bought' : t.seller === u ? 'Sold' : 'Trade';
    var nm = t.item.replace(/^asset:|^plot:/, '').replace(/_/g, ' ');
    return '<div class="tmm-card-i">' +
      '<div class="tmm-row"><span class="tmm-kind">' + (t.kind === 'plot' ? '🗺️ Plot' : '💎 Item') + ' · ' + side + '</span><span class="tmm-tag' + (side === 'Sold' ? ' good' : '') + '">' + ago(t.ts) + '</span></div>' +
      '<div class="tmm-name">' + esc(titleCase(nm)) + (t.qty > 1 ? ' <span class="tmm-muted">×' + fmt(t.qty, 0) + '</span>' : '') + '</div>' +
      '<div class="tmm-price">' + money(t.price, t.currency) + '<span class="tmm-muted"> · ' + fmt(t.unitTm) + ' Energy each</span></div>' +
      '<div class="tmm-meta">' + (side === 'Bought' ? 'from ' + esc(t.sellerName) : side === 'Sold' ? 'to ' + esc(t.buyerName) : esc(t.sellerName) + ' → ' + esc(t.buyerName)) + ' · via ' + esc(t.via) + (t.fee ? ' · fee ' + fmt(t.fee) : '') + '</div>' +
      '<div class="tmm-actions"><button data-a="chart" data-item="' + esc(t.item) + '" data-name="' + esc(titleCase(nm)) + '">Price history</button></div></div>';
  }
  function dataTab() {
    var D = S.data;
    var rows = D.catalog.filter(function (c) { return match(c.name); });
    var h = '<h3>📈 Prices <span class="tmm-muted">fair value blends the catalog value with real trades (7-day VWAP)</span></h3>' +
      '<div class="tmm-muted" style="margin:-4px 0 8px">🧱 <b>Plots use / day</b> = materials the players\' buildings burn every day while auto-mined (bought from vaults and listings). The more plots are developed, the more these are needed.</div>' +
      '<div class="tmm-table"><div class="tmm-tr th"><span>Item</span><span>Fair (Energy)</span><span>Last</span><span>24h</span><span>Vol 24h</span><span>Plots use / day</span><span></span></div>' +
      rows.map(function (c) {
        var ch = c.stats.change24Pct; var chs = ch == null ? '—' : '<span class="' + (ch >= 0 ? 'up' : 'dn') + '">' + (ch >= 0 ? '+' : '') + ch + '%</span>';
        return '<div class="tmm-tr"><span>' + gi(c.assetId, c.name, 22, c.icon) + ' ' + esc(c.name) + '</span><span>' + fmt(c.stats.fairTm) + '</span><span>' + (c.stats.lastTm != null ? fmt(c.stats.lastTm) : '—') + '</span><span>' + chs + '</span><span>' + fmt(c.stats.volume24, 0) + '</span><span>' + (c.plotsNeedPerDay ? '🧱 ' + fmt(c.plotsNeedPerDay) : c.jewelBoost ? '💍 workers' : '—') + '</span>' +
          '<span><button data-a="chart" data-item="asset:' + esc(c.assetId) + '" data-name="' + esc(c.name) + '">Chart</button></span></div>';
      }).join('') + '</div>';
    h += '<h3>🔁 Recent trades</h3>' + tradesList(D.recent);
    return h;
  }
  function tradesList(list) {
    if (!list.length) return '<div class="tmm-empty small">No trades yet — be the first!</div>';
    return '<div class="tmm-list">' + list.map(function (t) {
      return '<div class="tmm-li small"><div class="tmm-ico">' + (t.kind === 'plot' ? '🗺️' : '💎') + '</div><div class="tmm-grow"><div class="tmm-name">' + esc(t.item.replace(/^asset:|^plot:/, '').replace(/_/g, ' ')) + (t.qty > 1 ? ' ×' + fmt(t.qty, 0) : '') + ' — ' + money(t.price, t.currency) + '</div>' +
        '<div class="tmm-meta">' + esc(t.sellerName) + ' → ' + esc(t.buyerName) + ' · ' + esc(t.via) + ' · ' + ago(t.ts) + (t.wash ? ' · <span class="tmm-tag warn">excluded from price</span>' : '') + '</div></div></div>';
    }).join('') + '</div>';
  }
  function activityTab() {
    var D = S.data, h = '';
    if (!me()) return empty('Sign in to see your activity.', '');
    var mine = D.recent.filter(function (t) { return me() && (t.buyer === me().userId || t.seller === me().userId); });
    h += '<h3>🧾 Your trades</h3>' + (mine.length ? '<div class="tmm-grid">' + mine.map(tradeCard).join('') + '</div>' : '<div class="tmm-empty small">No trades yet — list something from the Sell tab or buy from the market.</div>');
    h += '<h3>📤 Your offers</h3>' + (D.myOffers.length ? '<div class="tmm-grid">' + D.myOffers.slice().reverse().map(function (o) {
      return '<div class="tmm-card-i"><div class="tmm-row"><span class="tmm-kind">📩 Offer on a plot</span><span class="tmm-tag' + (o.status === 'accepted' ? ' good' : '') + '">' + esc(o.status) + '</span></div>' +
        '<div class="tmm-name">' + esc(o.plotId) + '</div><div class="tmm-price">' + money(o.amount, o.currency) + '</div><div class="tmm-meta">made ' + ago(o.createdAt) + (o.status === 'open' && o.expiresAt ? ' · expires in ' + left(o.expiresAt) : '') + '</div>' +
        (o.status === 'open' ? '<div class="tmm-actions"><button data-a="withdrawoffer" data-id="' + o.id + '">Withdraw</button></div>' : '') + '</div>';
    }).join('') + '</div>' : '<div class="tmm-empty small">No offers. Tap any owned plot on the map and choose <b>Make offer</b>.</div>');
    h += '<h3>🔔 Notifications</h3>' + (D.notifications.length ? '<div class="tmm-grid">' + D.notifications.map(function (n) { return '<div class="tmm-card-i"><div class="tmm-row"><span class="tmm-kind">🔔 Notice</span><span class="tmm-tag">' + ago(n.ts) + '</span></div><div class="tmm-name" style="font-size:14px">' + esc(n.text) + '</div></div>'; }).join('') + '</div>' : '<div class="tmm-empty small">Nothing yet.</div>');
    h += '<h3>🌐 Market feed <span class="tmm-muted">latest trades by everyone</span></h3>' + (D.recent.length ? '<div class="tmm-grid">' + D.recent.slice(0, 12).map(tradeCard).join('') + '</div>' : '<div class="tmm-empty small">No trades yet.</div>');
    return h;
  }

  /* ── actions ── */
  function askPrice(title, fairTm, currency, band, qty) {
    var gpt = (S.data.rules.goldPerTm || 10);
    var unitFair = currency === 'tm' ? fairTm : fairTm * gpt;
    var v = prompt(title + '\nFair value ≈ ' + fmt(unitFair) + ' ' + (currency === 'tm' ? 'Energy' : 'gold') + (qty ? ' each' : '') +
      '\nAllowed: ' + fmt(unitFair * band[0]) + ' – ' + fmt(unitFair * band[1]), String(Math.round(unitFair * 100) / 100));
    if (v == null) return null; var n = Number(String(v).replace(/[, ]/g, '')); return n > 0 ? n : null;
  }
  function askCurrency() { var c = prompt('Price in gold or Energy? Type  gold  or  tm', 'gold'); if (c == null) return null; c = String(c).trim().toLowerCase(); return c === 'tm' ? 'tm' : 'gold'; }
  function wire(root) {
    root.querySelectorAll('button[data-a]').forEach(function (b) {
      b.onclick = function () {
        var a = b.dataset.a, id = b.dataset.id;
        if (a === 'map') { close(); try { w.cfgMap.setView([Number(b.dataset.lat), Number(b.dataset.lng)], 17); } catch (_) {} return; }
        if (a === 'chart') return chart(b.dataset.item, b.dataset.name);
        if (a === 'buyplot') { if (!confirm('Buy plot ' + id + ' for ' + fmt(b.dataset.p) + ' ' + (b.dataset.c === 'tm' ? 'Energy' : 'gold') + '?')) return; return post('/market2/buy-plot', { plotId: id }).then(function () { after('🗺️ Plot purchased — it\'s yours!'); }).catch(err); }
        if (a === 'unlist') return post('/unlist-plot', { plotId: id }).then(function () { after('Listing removed'); }).catch(err);
        if (a === 'buyasset') { var q = prompt('How many ' + b.dataset.n + '? (max ' + b.dataset.q + ', ' + fmt(b.dataset.p) + ' ' + (b.dataset.c === 'tm' ? 'Energy' : 'gold') + ' each)', b.dataset.q); if (!q) return; return post('/market2/buy-asset', { listingId: id, qty: Number(q) }).then(function (r) { after('Bought ' + r.bought + '× ' + b.dataset.n + ' — in your Market Vault'); }).catch(err); }
        if (a === 'cancelasset') return post('/market2/cancel-asset', { listingId: id }).then(function () { after('Returned to your vault'); }).catch(err);
        if (a === 'bid') { var amt = prompt('Your bid (' + (b.dataset.c === 'tm' ? 'Energy' : 'gold') + '). Minimum ' + b.dataset.min + '.\nYour bid is held in escrow and refunded if you are outbid.', b.dataset.min); if (!amt) return; return post('/market2/bid', { auctionId: id, amount: Number(amt) }).then(function () { after('🔨 Bid placed — you\'re the high bidder'); }).catch(err); }
        if (a === 'cancelauction') return post('/market2/cancel-auction', { auctionId: id }).then(function () { after('Auction cancelled'); }).catch(err);
        if (a === 'acceptoffer') { if (!confirm('Accept this offer and transfer the plot?')) return; return post('/market2/offer/respond', { offerId: id, accept: true }).then(function () { after('✅ Offer accepted — plot sold'); }).catch(err); }
        if (a === 'declineoffer') return post('/market2/offer/respond', { offerId: id, accept: false }).then(function () { after('Offer declined — buyer refunded'); }).catch(err);
        if (a === 'withdrawoffer') return post('/market2/offer/respond', { offerId: id, accept: false }).then(function () { after('Offer withdrawn — refunded'); }).catch(err);
        if (a === 'listasset' || a === 'auctionasset') {
          var qty = Number(prompt('How many ' + b.dataset.n + '? (you have ' + b.dataset.q + ')', b.dataset.q)); if (!(qty > 0)) return;
          var c = askCurrency(); if (!c) return;
          if (a === 'listasset') { var up = askPrice('Price per ' + b.dataset.n, Number(b.dataset.f), c, S.data.rules.assetBand, true); if (!up) return; return post('/market2/list-asset', { assetId: id, qty: qty, currency: c, unitPrice: up }).then(function () { after('🏷️ Listed on the market'); }).catch(err); }
          var res = askPrice('Starting price for ' + qty + '× ' + b.dataset.n, Number(b.dataset.f) * qty, c, [S.data.rules.assetBand[0], 2]); if (!res) return;
          var hrs = Number(prompt('Auction length in hours (1–72)', '24')) || 24;
          return post('/market2/auction', { assetId: id, qty: qty, currency: c, reserve: res, hours: hrs }).then(function () { after('🔨 Auction started'); }).catch(err);
        }
        if (a === 'sellsys') { var sq = Number(prompt('Sell how many ' + b.dataset.n + ' to the system (catalog value, 8% assay)?', b.dataset.q)); if (!(sq > 0)) return; return post('/vault/sell-system', { assetId: id, qty: sq }).then(function (r) { after('Sold ' + r.sold + ' for ' + fmt(r.creditedTm) + ' Energy'); }).catch(err); }
        if (a === 'listplot' || a === 'auctionplot') {
          var pc = askCurrency(); if (!pc) return;
          if (a === 'listplot') { var pr = askPrice('Price for plot ' + id, Number(b.dataset.f), pc, S.data.rules.plotBand); if (!pr) return; return post('/market2/list-plot', { plotId: id, currency: pc, price: pr }).then(function () { after('🏷️ Plot listed'); }).catch(err); }
          var rs = askPrice('Starting price for plot ' + id, Number(b.dataset.f), pc, [S.data.rules.plotBand[0], 2]); if (!rs) return;
          var hh = Number(prompt('Auction length in hours (1–72)', '24')) || 24;
          return post('/market2/auction', { plotId: id, currency: pc, reserve: rs, hours: hh }).then(function () { after('🔨 Plot auction started'); }).catch(err);
        }
      };
    });
  }

  /* ── price chart (inline SVG) ── */
  function modal(html) { var m = d.getElementById('tmm-modal'); if (!html) { m.hidden = true; return; } d.getElementById('tmm-modal-card').innerHTML = html; m.hidden = false; }
  function chart(item, name) {
    modal('<div class="tmm-row"><b>📈 ' + esc(name) + '</b><button class="tmm-x" onclick="document.getElementById(\'tmm-modal\').hidden=true">✕</button></div><div class="tmm-empty small">Loading…</div>');
    var live = false;
    // Show the chart from the signed snapshot straight away (no waiting on a slow server), then swap in live data.
    try {
      if (w.TMOffline) w.TMOffline.loadSnapshot(false).then(function (sn) {
        var ch = sn && sn.charts && sn.charts[item];
        if (!ch || live) return;
        draw({ series: ch.series || [], fairTm: ch.fairTm, _offline: true, _asOf: sn.at });
      });
    } catch (_) {}
    api().get('/market2/history?item=' + encodeURIComponent(item) + '&days=30').then(function (r) {
      if (!r._offline) live = true; else if (live) return;
      draw(r);
    }).catch(function (e) { if (!live && !(d.getElementById('tmm-modal-card').querySelector('svg'))) modal('<div class="tmm-row"><b>📈 ' + esc(name) + '</b><button class="tmm-x" onclick="document.getElementById(\'tmm-modal\').hidden=true">✕</button></div><div class="tmm-empty">' + esc(e.message) + '</div>'); });
    function draw(r) {
      var s = r.series || [];
      var body = s.length ? svgChart(s, r.fairTm) : '<div class="tmm-empty small">No trades in the last 30 days' + (r.fairTm ? ' — fair value ≈ <b>' + fmt(r.fairTm) + ' Energy</b>' : '') + '.</div>';
      var stats = s.length ? '<div class="tmm-meta">Last day avg <b>' + fmt(s[s.length - 1].avg) + ' Energy</b> · 30d trades ' + s.reduce(function (t, x) { return t + x.trades; }, 0) + ' · volume ' + fmt(s.reduce(function (t, x) { return t + x.volume; }, 0), 0) + (r.fairTm ? ' · fair ≈ ' + fmt(r.fairTm) + ' Energy' : '') + '</div>' : '';
      var asOf = r._offline ? '<div class="tmm-meta" style="color:#ffb340">📶 Saved prices from ' + esc(new Date(r._asOf || Date.now()).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })) + ' — live data loads when the server answers</div>' : '';
      modal('<div class="tmm-row"><b>📈 ' + esc(name) + ' — 30 days</b><button class="tmm-x" onclick="document.getElementById(\'tmm-modal\').hidden=true">✕</button></div>' + body + stats + asOf);
    }
  }
  function svgChart(s, fair) {
    var W = 560, H = 220, P = 34;
    var vals = s.map(function (x) { return x.avg; }).concat(s.map(function (x) { return x.hi; }), s.map(function (x) { return x.lo; }));
    if (fair) vals.push(fair);
    var mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals); if (mx === mn) { mx += 1; mn = Math.max(0, mn - 1); }
    var X = function (i) { return P + (s.length === 1 ? (W - 2 * P) / 2 : i * (W - 2 * P) / (s.length - 1)); };
    var Y = function (v) { return H - P - (v - mn) / (mx - mn) * (H - 2 * P); };
    var maxVol = Math.max.apply(null, s.map(function (x) { return x.volume; })) || 1;
    var bars = s.map(function (x, i) { var bh = x.volume / maxVol * 40; return '<rect x="' + (X(i) - 4) + '" y="' + (H - P - bh) + '" width="8" height="' + bh + '" fill="rgba(120,160,255,.25)"/>'; }).join('');
    var wick = s.map(function (x, i) { return '<line x1="' + X(i) + '" x2="' + X(i) + '" y1="' + Y(x.hi) + '" y2="' + Y(x.lo) + '" stroke="rgba(255,216,107,.35)" stroke-width="2"/>'; }).join('');
    var line = s.map(function (x, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x.avg).toFixed(1); }).join(' ');
    var dots = s.map(function (x, i) { return '<circle cx="' + X(i) + '" cy="' + Y(x.avg) + '" r="3" fill="#ffd86b"><title>' + x.day + ': ' + x.avg + ' Energy (' + x.volume + ' units)</title></circle>'; }).join('');
    var fairLine = fair ? '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + Y(fair) + '" y2="' + Y(fair) + '" stroke="#7cff9b" stroke-dasharray="5 5"/><text x="' + (W - P) + '" y="' + (Y(fair) - 5) + '" fill="#7cff9b" font-size="11" text-anchor="end">fair ' + fmt(fair) + '</text>' : '';
    var axis = '<text x="' + (P - 4) + '" y="' + (Y(mx) + 4) + '" fill="#999" font-size="10" text-anchor="end">' + fmt(mx) + '</text><text x="' + (P - 4) + '" y="' + (Y(mn) + 4) + '" fill="#999" font-size="10" text-anchor="end">' + fmt(mn) + '</text>' +
      '<text x="' + P + '" y="' + (H - 8) + '" fill="#999" font-size="10">' + s[0].day.slice(5).replace('T', ' ') + '</text><text x="' + (W - P) + '" y="' + (H - 8) + '" fill="#999" font-size="10" text-anchor="end">' + s[s.length - 1].day.slice(5).replace('T', ' ') + '</text>';
    return '<svg class="tmm-chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">' + bars + wick + fairLine + '<path d="' + line + '" fill="none" stroke="#ffd86b" stroke-width="2.5"/>' + dots + axis + '</svg>';
  }

  // Make an offer on any owned plot (used from the plot popup)
  function offer(plotId) {
    var p = me(); if (!p) { toast('Sign in first', 'error'); return; }
    var c = askCurrency(); if (!c) return;
    var amt = prompt('Your offer for plot ' + plotId + ' (' + (c === 'tm' ? 'Energy' : 'gold') + ').\nIt is held in escrow and refunded if declined or after 72 h.');
    if (!amt) return;
    post('/market2/offer', { plotId: plotId, currency: c, amount: Number(amt) }).then(function () { toast('📩 Offer sent to the owner', 'success'); try { g()._syncPlayer(); } catch (_) {} })
      .catch(function (e) { toast(e.message || String(e), 'error'); });
  }

  w.TMMarket = { open: open, close: close, isOpen: function () { return S.open; }, offer: offer, reload: function () { load(true); } };
})(window, document);
