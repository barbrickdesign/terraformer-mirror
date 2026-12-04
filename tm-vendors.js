/* ─────────────────────────────────────────────────────────────────────────────
   🏪 Vendor shops (Ryan 2026-10-20) — vetted vendors in Merlin's market space (Market → 🏛️ Real Specimens tabs).
     • 🏪 Vendor shops — every open shop + every vendor listing (search), each shop with its partners' shared items
       and featured (premium) spots at the top;
     • 🧑‍💼 My vendor shop — apply → (admin approves) → subscribe ($25/mo in Energy) → settings, partners, premium
       spots, listings (real items you ship, or in-game items from your Market Vault), orders to ship.
   Buy with ARAYA Energy (live USD price) or gold (game items); real items can also be paid with the vendor's PayPal.
   5% of every sale goes to the 🔒 lock-up stability reserve. Server: game-api vendors.js.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMVendors) return;
  function g() { return w.cfgGame || null; }
  function api() { return g() && g()._api; }
  function me() { return g() && g().getPlayer && g().getPlayer(); }
  function toast(m, t) { try { g()._toast(m, t); } catch (_) { alert(m); } }
  var FORMS = { cluster_matrix: 'On-matrix cluster', point_cluster: 'Cluster of points', single_point: 'Single crystal point', floater: 'Floater (doubly terminated)', twin: 'Twinned crystal', phantom: 'Phantom', scepter: 'Scepter', cube: 'Cube / octahedron', druzy: 'Druzy / geode / vug', slab: 'Slab / polished face', tumbled: 'Tumbled / polished stone', rough: 'Gem rough', cut: 'Cut gem (faceted)', cab: 'Cabochon', jewelry: 'Jewelry', fossil: 'Fossil', meteorite: 'Meteorite', other: 'Other' };
  function wtText(x) { var g = Number(x.weightG) || 0, ct = Number(x.weightCt) || (g ? g / 0.2 : 0); if (!g && !ct) return ''; if (!g) g = ct * 0.2; var gem = /^(rough|cut|cab|jewelry)$/.test(x.form || '');
    var gs = (g < 10 ? Math.round(g * 100) / 100 : Math.round(g * 10) / 10) + ' g', cs = (ct < 100 ? Math.round(ct * 100) / 100 : Math.round(ct)).toLocaleString() + ' ct'; return gem ? cs + ' (' + gs + ')' : gs + ' (' + cs + ')'; }
  function szText(x) { if (x.dims) { var a = [x.dims.l, x.dims.w, x.dims.h].filter(function (v) { return v > 0; }); if (a.length) return a.join(' × ') + ' mm (' + a.map(function (v) { return Math.round(v / 25.4 * 100) / 100; }).join(' × ') + ' in)'; } return x.sizeMm ? x.sizeMm + ' mm' : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function usd(n) { return '$' + (Number(n) || 0).toFixed(2); }
  function fmt(n) { return (Number(n) || 0).toLocaleString(); }
  function uq() { var p = me(); return p ? 'userId=' + encodeURIComponent(p.userId) : ''; }
  function post(path, body) { var p = me(); if (!p) { toast('Sign in first', 'error'); return Promise.reject(new Error('Sign in first')); } return api().post(path, Object.assign({ userId: p.userId }, body)); }
  var CSS = '.tmv-cd{font-variant-numeric:tabular-nums;font-weight:900;color:#ffd86b;white-space:nowrap}.tmv-cd.hot{color:#ff4d4d;animation:tmvPulse .5s infinite alternate}@keyframes tmvPulse{to{opacity:.45}}.tmv-auc{border-color:#ffd86b!important;background:linear-gradient(135deg,rgba(80,50,10,.35),rgba(20,10,30,.5))!important}' + '.tmv-h{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}.tmv-h input{flex:1;min-width:160px;padding:9px;border-radius:8px;border:1px solid rgba(255,216,107,.35);background:#151220;color:#fff}'
    + '.tmv-shop{border:1px solid rgba(255,216,107,.3);border-radius:14px;padding:12px;background:linear-gradient(135deg,rgba(80,50,120,.22),rgba(30,20,10,.4));cursor:pointer}.tmv-shop b{color:#ffd86b;font-size:15px}'
    + '.tmv-f{display:grid;gap:6px;margin:6px 0}.tmv-f label{font-size:12px;color:#aaa}.tmv-f input,.tmv-f textarea,.tmv-f select{width:100%;box-sizing:border-box;padding:9px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:#151220;color:#fff;font:inherit}'
    + '.tmv-box{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:12px;margin:0 0 12px;background:rgba(255,255,255,.03)}.tmv-box h4{margin:0 0 8px;color:#ffd86b}'
    + '.tmv-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.07);font-size:13px}.tmv-tag{font-size:11px;padding:2px 7px;border-radius:8px;background:rgba(255,255,255,.08)}'
    + '.tmv-feat{outline:2px solid #ffd86b;box-shadow:0 0 14px rgba(255,216,107,.35)}'
    + '.tmv-logo{width:46px;height:46px;border-radius:12px;background:#221a33 center/cover no-repeat;flex:none;display:inline-flex;align-items:center;justify-content:center;font-size:24px;border:1px solid rgba(255,216,107,.35)}'
    + '.tmv-banner{height:130px;border-radius:14px 14px 0 0;background:#221a33 center/cover no-repeat;margin:-12px -12px 10px}.tmv-soc a{color:#8cf;margin-right:10px;font-size:12px}'
    + '.tmv-fest{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:54px;margin:0 0 12px;border-radius:14px;border:1px solid #ffd86b;background:linear-gradient(90deg,#5b2a86,#b0451f,#d8a020);color:#fff;font-weight:900;font-size:16px;cursor:pointer;text-shadow:0 1px 2px #000}'
    + '.tmv-sw{display:inline-block;width:30px;height:30px;border-radius:8px;border:2px solid transparent;cursor:pointer;margin:2px}.tmv-sw.on{border-color:#fff;box-shadow:0 0 0 2px #ffd86b}';
  function trustBadge(t) { if (t == null) return ''; var c = t >= 90 ? '#7cff9b' : t >= 70 ? '#b9ff6b' : t >= 40 ? '#ffd86b' : '#ff8a8a'; return '<span class="tmv-tag" title="Trust score" style="border:1px solid ' + c + ';color:' + c + '">🛡️ ' + t + '</span>'; }
  function logoHtml(s) { return '<span class="tmv-logo"' + (s.logo ? ' style="background-image:url(\'' + esc(s.logo) + '\')"' : '') + '>' + (s.logo ? '' : '🏪') + '</span>'; }
  var ATTR_NAMES = { fluor_lw: 'LW UV fluorescent', fluor_sw: 'SW UV fluorescent', phosphor: 'Phosphorescent', type_loc: 'Type locality', loc_ver: 'Locality documented', ex_coll: 'Ex-collection', self_coll: 'Self-collected', matrix: 'On matrix', twinned: 'Twinned', pseudo: 'Pseudomorph', gem_grade: 'Gem grade', untreated: 'Untreated', rare_col: 'Rare colour', xl: 'Large crystal', rare_sp: 'Rare species' };
  var SOC = { website: ['🌐', ''], instagram: ['📸', 'https://instagram.com/'], facebook: ['📘', 'https://facebook.com/'], etsy: ['🧶', 'https://etsy.com/shop/'], youtube: ['▶️', 'https://youtube.com/@'], tiktok: ['🎵', 'https://tiktok.com/@'] };
  function socHtml(S) { S = S || {}; var h = Object.keys(SOC).filter(function (k) { return S[k]; }).map(function (k) { var u = /^https?:/.test(S[k]) ? S[k] : SOC[k][1] + S[k]; return '<a href="' + esc(u) + '" target="_blank" rel="noopener nofollow">' + SOC[k][0] + ' ' + esc(k) + '</a>'; }).join(''); return h ? '<div class="tmv-soc" style="margin-top:6px">' + h + '</div>' : ''; }
  function festival() { if (w.TMFestival) { w.TMFestival.open(); return; } var sc = d.createElement('script'); sc.src = './tm-festival3d.js?v=' + (w.CFG_BUILD || Date.now()); sc.onload = function () { if (w.TMFestival) w.TMFestival.open(); }; sc.onerror = function () { toast('The festival could not load — check your connection.', 'error'); }; d.head.appendChild(sc); }
  function css() { if (d.getElementById('tmv-css')) return; var s = d.createElement('style'); s.id = 'tmv-css'; s.textContent = CSS; d.head.appendChild(s); }

  function render(body, view, go) {
    css(); body.innerHTML = '<div class="tmm-empty">Loading…</div>';
    if (view === 'vme') return renderMe(body, go);
    if (/^vshop:/.test(view)) return renderShop(body, view.slice(6), go);
    return renderDir(body, go);
  }

  /* ── directory + all vendor listings ── */
  function bondBox(el, key, title) { if (!el) return; if (w.TMBonds) return w.TMBonds.box(el, key, title); var sc = d.createElement('script'); sc.src = './tm-bonds.js?v=' + (w.CFG_BUILD || '1'); sc.onload = function () { w.TMBonds && w.TMBonds.box(el, key, title); }; d.head.appendChild(sc); }
  function card(L, featured) {
    var ph = (L.photos && L.photos.front) || '';
    var price = L.kind === 'real' ? usd(L.priceUsd) + (L.shippingUsd ? ' <span class="tms-m">+ ' + usd(L.shippingUsd) + ' ship</span>' : '') + (L.priceTmNow ? '<div class="tms-m">≈ ⚡' + fmt(L.priceTmNow) + ' Energy now</div>' : '') + (L.kind === 'real' ? '<div class="tms-m" data-bond-key="' + esc(L.source === 'merlin' ? 'spc:' + L.specimenId : 'vl:' + L.id) + '" style="color:#7cff9b;font-weight:700;' + (L.bond && L.bond.tm > 0 ? '' : 'display:none') + '" title="Energy bonded to this piece — its USD value moves with the Energy price until the next sale locks it">' + (L.bond && L.bond.tm > 0 ? '⚡ ' + (Math.round(L.bond.tm * 100) / 100).toLocaleString() + ' Energy bonded · ' + usd(L.bond.todayUsd != null ? L.bond.todayUsd : L.bond.valueUsd) + ' today' : '') + '</div>' : '')
      : [L.priceTm ? '⚡' + fmt(L.priceTm) : '', L.priceGold ? '💰' + fmt(L.priceGold) : ''].filter(Boolean).join(' or ');
    return '<div class="tms-card' + (featured ? ' tmv-feat' : '') + '"><div class="tms-ph" data-l="' + esc(L.id) + '" style="background-image:url(\'' + esc(ph) + '\')">' + (ph ? '' : '<div style="display:flex;height:100%;align-items:center;justify-content:center;font-size:40px">' + (L.kind === 'real' ? '📦' : '💎') + '</div>')
      + '<span class="tms-badge">' + (featured ? '⭐ Featured · ' : '') + (L.kind === 'real' ? 'Real item' : 'In-game') + '</span></div>'
      + '<div class="tms-b"><div class="tms-n">' + esc(L.title) + '</div><div class="tms-m">' + (L.source === 'merlin' ? '🏛️ ' : '🏪 ') + esc(L.shopName) + (L.vendorTrust != null ? ' · 🛡️' + L.vendorTrust : '') + (L.auction && !L.auction.won ? ' · 🔨 auction' : '') + (L.kind === 'game' && L.qty ? ' · ' + L.qty + '× ' + esc(L.assetId) : '') + '</div>' + (w.TMRarity && L.trueRarity ? '<div style="margin:3px 0">' + w.TMRarity.chip(L.trueRarity) + '</div>' : '') + '<div class="tms-p">' + price + '</div>'
      + (L.auction && !L.auction.won && !L.auction.noSale && Date.parse(L.auction.endsAt) > Date.now() ? '<div class="tms-m" style="display:flex;justify-content:space-between;gap:6px"><span class="tmv-atop">' + (L.auction.topUsd ? 'Top ' + usd(L.auction.topUsd) + ' · ' + L.auction.bids + ' bids' : 'Starts ' + usd(L.auction.startUsd)) + '</span>' + cdSpan(L.auction) + '</div>'
        + (me() && me().userId !== L.vendorId ? '<button class="tms-btn" data-qb="' + esc(L.id) + '" style="margin:0 0 6px">🔨 ' + usd(nextOf(L.auction)) + '</button>' : '') : '')
      + '<button class="tms-btn" data-l="' + esc(L.id) + '">View</button></div></div>';
  }
  /* ── 🔨 live auctions: countdown in seconds (synced to the server clock) + one-tap bids (Ryan 2026-10-21) ── */
  function cdText(ms) { if (!(ms > 0)) return 'ended'; var s = Math.ceil(ms / 1000); if (s < 120) return s + ' s'; var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }
  function cdSpan(A) { var off = A.serverNow ? Date.parse(A.serverNow) - Date.now() : 0; return '<span class="tmv-cd" data-end="' + esc(A.endsAt) + '" data-off="' + off + '">⏱️ ' + cdText(Date.parse(A.endsAt) - Date.now() - off) + '</span>'; }
  if (!w.__tmvCdT) w.__tmvCdT = setInterval(function () { var L = d.querySelectorAll('.tmv-cd'); for (var i = 0; i < L.length; i++) { var e = L[i], ms = Date.parse(e.getAttribute('data-end')) - (Date.now() + Number(e.getAttribute('data-off') || 0)); e.textContent = '⏱️ ' + cdText(ms); e.classList.toggle('hot', ms > 0 && ms < 10000); } }, 250);
  var AUC_NAME = { quick: '⚡ Quick auction', show: '📺 Whole-show auction', custom: '🔨 Auction' };
  function nextOf(A) { return A.nextUsd || (A.topUsd ? Math.max(A.topUsd + 1, Math.round(A.topUsd * 105) / 100) : A.startUsd); }
  function auctionBox(B, L, mine) {
    var A = L.auction, done = A.won || A.noSale || A.ended || Date.parse(A.endsAt) <= Date.now(), nx = nextOf(A);
    B.innerHTML = '<div class="tmv-box tmv-auc"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b>' + (AUC_NAME[A.mode] || '🔨 Auction') + '</b>' + cdSpan(A) + '</div>'
      + '<div class="tms-m" style="margin-top:4px">' + (A.topUsd ? 'Top bid <b style="color:#7cff9b;font-size:16px">' + usd(A.topUsd) + '</b> · ' + esc(A.topName || '') : 'Starts at <b>' + usd(A.startUsd) + '</b>') + ' · ' + A.bids + ' bid' + (A.bids === 1 ? '' : 's')
      + (A.hasReserve ? (A.reserveMet ? ' · ✅ reserve met' : ' · 🔒 reserve not met yet') : '') + '</div>'
      + (A.noSale ? '<div class="tms-note">Ended — the reserve wasn\'t met, so there\'s no sale.</div>' : done ? '<div class="tms-note">Bidding has ended.</div>'
        : mine ? '<div class="tms-note">Your auction — bids show up here live.</div>'
        : '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><button class="tms-btn" id="tmv-qbid" style="margin:0;flex:1 1 150px">🔨 Bid ' + usd(nx) + '</button><input id="tmv-bidv" type="number" step="0.01" min="' + nx + '" value="' + nx + '" style="width:110px;padding:10px;border-radius:10px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)"><button class="tms-btn alt" id="tmv-bidgo" style="margin:0">Bid</button></div>'
          + '<div class="tms-note">A bid in the last ' + (A.mode === 'quick' ? '10 seconds adds 10 seconds' : 'minute adds a minute') + '. The winner pays with Energy or PayPal when it ends.</div>') + '</div>';
    var bid = function (v, btn) { btn.disabled = true; post('/vendors/bid', { id: L.id, usd: v }).then(function (x) { toast(x.message, 'success'); L.auction = Object.assign({}, L.auction, x.auction); auctionBox(B, L, mine); })
      .catch(function (e) { btn.disabled = false; toast(e.message, 'error'); refresh(); }); };
    var q = B.querySelector('#tmv-qbid'), g2 = B.querySelector('#tmv-bidgo');
    if (q) q.onclick = function () { bid(nx, q); }; if (g2) g2.onclick = function () { bid(+B.querySelector('#tmv-bidv').value, g2); };
    // live: refresh the bids every 3 s while this listing is open
    function refresh() { api().get('/vendors/listings?' + uq()).then(function (r) { var x = (r.listings || []).find(function (y) { return y.id === L.id; }); if (x && x.auction && B.isConnected) { var focus = d.activeElement && d.activeElement.id === 'tmv-bidv'; if (!focus) { L.auction = x.auction; auctionBox(B, L, mine); } } }).catch(function () {}); }
    clearTimeout(w.__tmvAucT); if (!done) w.__tmvAucT = setTimeout(function () { if (B.isConnected) refresh(); }, w.TMRT ? w.TMRT.every(3000, 30000) : 3000);
    w.__tmvAucOpen = { id: L.id, apply: function (a) { if (!B.isConnected) return; var focus = d.activeElement && d.activeElement.id === 'tmv-bidv'; L.auction = Object.assign({}, L.auction, a, { serverNow: null }); if (!focus) auctionBox(B, L, mine); } };
  }
  /* ⚡ Realtime: a pushed bid updates the open listing and every card showing that auction, with no extra request */
  if (w.TMRT && !w.__tmvRtHooked) { w.__tmvRtHooked = true;
    w.TMRT.on('a', function (p) { var u = w.TMRT.auction(p); if (!u || u.gone) return;
      if (w.__tmvAucOpen && w.__tmvAucOpen.id === u.id) w.__tmvAucOpen.apply(u.a);
      d.querySelectorAll('[data-qb="' + u.id + '"]').forEach(function (b) { b.textContent = '🔨 ' + usd(u.a.nextUsd); var t = b.closest('.tms-card'), tl = t && t.querySelector('.tmv-atop'); if (tl && u.a.topUsd) tl.textContent = 'Top ' + usd(u.a.topUsd) + ' · ' + u.a.bids + ' bids'; var cd = t && t.querySelector('.tmv-cd'); if (cd && u.a.endsAt) cd.setAttribute('data-end', u.a.endsAt); });
      if (w.__tmvLiveRefresh) w.__tmvLiveRefresh(); });
    w.TMRT.on('s', function () { if (w.__tmvLiveRefresh) w.__tmvLiveRefresh(); }); }
  function quickBid(btn, L) { var A = L.auction, v = nextOf(A); btn.disabled = true;
    post('/vendors/bid', { id: L.id, usd: v }).then(function (x) { toast(x.message, 'success'); L.auction = Object.assign({}, A, x.auction); btn.disabled = false; btn.textContent = '🔨 ' + usd(nextOf(L.auction)); var t = btn.closest('.tms-card'); var tl = t && t.querySelector('.tmv-atop'); if (tl) tl.textContent = 'Top ' + usd(L.auction.topUsd) + ' · ' + L.auction.bids + ' bids'; })
      .catch(function (e) { btn.disabled = false; toast(e.message, 'error'); }); }
  function bindCards(root, list) { root.querySelectorAll('[data-l]').forEach(function (b) { b.onclick = function () { var L = list.find(function (x) { return x.id === b.getAttribute('data-l'); }); if (L) openListing(L); }; });
    root.querySelectorAll('[data-qb]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); var L = list.find(function (x) { return x.id === b.getAttribute('data-qb'); }); if (L && L.auction) quickBid(b, L); }; }); }
  function renderDir(body, go) {
    var sort = w.__tmvSort || 'trust';
    Promise.all([api().get('/vendors/shops?sort=' + sort), api().get('/vendors/listings?' + uq())]).then(function (R) {
      var shops = R[0].shops || [], L = R[1].listings || [];
      body.innerHTML = '<button class="tmv-fest" id="tmv-fest">🎪 Walk the vendor festival — tents, tables &amp; treasures</button><div class="tms-hero" style="background:rgba(255,255,255,.03)"><b style="color:#ffd86b">🏪 Vendor shops</b> — real items they ship to you, and in-game gems, jewelry and materials. '
        + R[0].poolPct + '% of every sale goes to the 🔒 lock-up stability reserve. <a href="#" id="tmv-join" style="color:#7cff9b">Apply for a shop →</a><div style="margin:8px 0 0;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,216,107,.45);background:rgba(255,216,107,.07);font-size:12.5px;line-height:1.45">🤝 <b>By invitation only.</b> Vendor shops are reserved for sellers Ryan (TerraFormer\'s founder) has <b>personally done business with</b> and knows to be <b>fair and trusted to deliver</b>. Every vendor is reviewed and approved by hand.</div></div>'
        + '<div class="tmv-h"><b style="color:#ffd86b">Shops</b><select id="tmv-sort" style="padding:8px;border-radius:8px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)"><option value="trust"' + (sort === 'trust' ? ' selected' : '') + '>🛡️ Most trusted</option><option value="sales"' + (sort === 'sales' ? ' selected' : '') + '>🏆 Most sales</option><option value="items"' + (sort === 'items' ? ' selected' : '') + '>📦 Most items</option></select></div>'
        + (shops.length ? '<div class="tms-grid" style="margin-bottom:14px">' + shops.map(function (s) { return '<div class="tmv-shop" data-s="' + esc(s.id) + '"><div style="display:flex;gap:10px;align-items:center">' + logoHtml(s) + '<b style="flex:1">' + esc(s.shopName) + '</b>' + trustBadge(s.trust) + (s.live ? '<span class="tmv-tag" style="background:#c0392b;color:#fff">🔴 LIVE</span>' : '') + '</div><div class="tms-m" style="margin-top:6px">by ' + esc(s.owner) + (s.location ? ' · 📍 ' + esc(s.location) : '') + ' · ' + s.items + ' item' + (s.items === 1 ? '' : 's') + (s.partners ? ' · 🤝 ' + s.partners + ' partner' + (s.partners > 1 ? 's' : '') : '') + (s.spots ? ' · ⭐ premium spots' : '') + '</div><div class="tms-m" style="margin-top:4px">' + esc((s.bio || '').slice(0, 140)) + '</div></div>'; }).join('') + '</div>' : '<div class="tmm-empty">No vendor shops are open yet — be the first!</div>')
        + '<div class="tmv-h"><b style="color:#ffd86b">All vendor items</b><input id="tmv-q" placeholder="Search vendor items…"></div><div class="tms-grid" id="tmv-all">' + (L.length ? L.map(function (x) { return card(x); }).join('') : '<div class="tmm-empty">No vendor items yet.</div>') + '</div>';
      body.querySelectorAll('[data-s]').forEach(function (e) { e.onclick = function () { go('vshop:' + e.getAttribute('data-s')); }; });
      bindCards(body.querySelector('#tmv-all'), L);
      body.querySelector('#tmv-join').onclick = function (e) { e.preventDefault(); go('vme'); };
      body.querySelector('#tmv-fest').onclick = festival;
      body.querySelector('#tmv-sort').onchange = function () { w.__tmvSort = this.value; renderDir(body, go); };
      var q = body.querySelector('#tmv-q'); q.oninput = function () { var t = q.value.toLowerCase(), F = L.filter(function (x) { return (x.title + ' ' + (x.desc || '') + ' ' + x.shopName).toLowerCase().indexOf(t) >= 0; });
        var g2 = body.querySelector('#tmv-all'); g2.innerHTML = F.map(function (x) { return card(x); }).join('') || '<div class="tmm-empty">Nothing matches.</div>'; bindCards(g2, F); };
    }).catch(function (e) { body.innerHTML = '<div class="tmm-empty">' + esc(e.message || e) + '</div>'; });
  }
  /* ── one shop ── */
  function renderShop(body, id, go) {
    api().get('/vendors/shop?id=' + encodeURIComponent(id) + '&' + uq()).then(function (r) {
      var S = r.shop, all = (r.featured || []).concat(r.listings || [], r.shared || []), meP = me();
      body.innerHTML = '<div class="tmv-h"><button class="tms-btn alt" id="tmv-back" style="margin:0">← All shops</button></div>'
        + (S.stream ? '<div class="tmv-box" id="tmv-live" style="border-color:#c0392b"><h4>🔴 LIVE · ' + esc(S.stream.title || S.shopName) + '</h4><div id="tmv-livebody" class="tms-note">' + (S.stream.locked ? '🔒 Enter the stream password: <input id="tmv-lpw" style="padding:8px;border-radius:8px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)"> <button class="tms-btn" id="tmv-lgo" style="margin:0">Watch</button>' : 'Loading the stream…') + '</div></div>' : '')
        + '<div class="tms-hero">' + (S.banner ? '<div class="tmv-banner" style="background-image:url(\'' + esc(S.banner) + '\')"></div>' : '') + '<div style="display:flex;gap:10px;align-items:center">' + logoHtml(S) + '<div style="font-size:18px;font-weight:900;color:#ffd86b">' + esc(S.shopName) + '</div></div><div class="tms-m" style="margin-top:4px">by <a href="#" id="tmv-owner" style="color:#7cff9b">' + esc(S.owner) + '</a>' + (S.location ? ' · 📍 ' + esc(S.location) : '') + (S.sales ? ' · ' + S.sales + ' sale' + (S.sales > 1 ? 's' : '') : '') + (S.since ? ' · since ' + esc(String(S.since).slice(0, 10)) : '') + (S.active ? '' : ' · <b style="color:#ff8a8a">closed</b>') + '</div>'
        + '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' + trustBadge(S.trust) + (S.delivered ? '<span class="tmv-tag">📬 ' + S.delivered + ' delivered</span>' : '') + '<a href="#" id="tmv-revs" class="tmv-tag" style="color:#ffd86b">⭐ Reviews</a>' + (S.shipFrom ? '<span class="tmv-tag">📫 ships from plot ' + esc(S.shipFrom.plotId) + '</span>' : '') + '</div><div id="tmv-revbox"></div>'
        + (S.bio ? '<div style="font-size:13px;margin-top:6px;color:#ddd;white-space:pre-wrap">' + esc(S.bio) + '</div>' : '') + socHtml(S.socials)
        + (S.shipPolicy || S.returnPolicy ? '<details style="margin-top:8px;font-size:12.5px"><summary style="cursor:pointer;color:#ffd86b">📦 Shipping &amp; returns</summary>' + (S.shipPolicy ? '<p style="white-space:pre-wrap;margin:6px 0"><b>Shipping:</b> ' + esc(S.shipPolicy) + '</p>' : '') + (S.returnPolicy ? '<p style="white-space:pre-wrap;margin:6px 0"><b>Returns:</b> ' + esc(S.returnPolicy) + '</p>' : '') + '</details>' : '')
        + (S.partners.length ? '<div style="margin-top:8px;font-size:12px">🤝 Partners: ' + S.partners.map(function (p) { return '<a href="#" data-ps="' + esc(p.id) + '" style="color:#7cff9b">' + esc(p.shopName) + '</a>'; }).join(' · ') + '</div>' : '')
        + (S.spots ? '<div style="margin-top:8px;font-size:12px">⭐ Premium spots: ' + S.spots.free + ' of ' + S.spots.count + ' free · ' + [S.spots.priceGold ? '💰' + fmt(S.spots.priceGold) + '/day' : '', S.spots.priceTm ? '⚡' + S.spots.priceTm + '/day' : ''].filter(Boolean).join(' or ') + (S.spots.free && meP && meP.userId !== id ? ' <button class="tms-btn alt" id="tmv-rent" style="margin:0 0 0 6px;min-height:34px;padding:4px 10px">Feature one of my listings here</button>' : '') + '</div>' : '') + '</div>'
        + ((r.featured || []).length ? '<h4 style="color:#ffd86b;margin:8px 0">⭐ Featured</h4><div class="tms-grid">' + r.featured.map(function (x) { return card(x, true); }).join('') + '</div>' : '')
        + '<h4 style="color:#ffd86b;margin:12px 0 8px">Items</h4><div class="tms-grid" id="tmv-own">' + ((r.listings || []).map(function (x) { return card(x); }).join('') || '<div class="tmm-empty">No items listed right now.</div>') + '</div>'
        + ((r.shared || []).length ? '<h4 style="color:#7cff9b;margin:12px 0 8px">🤝 From partner shops</h4><div class="tms-grid">' + r.shared.map(function (x) { return card(x); }).join('') + '</div>' : '');
      body.querySelector('#tmv-back').onclick = function () { go('vshops'); };
      var ow = body.querySelector('#tmv-owner'); if (ow) ow.onclick = function (e) { e.preventDefault(); try { g()._showSocialProfile(S.id); } catch (_) {} };
      body.querySelectorAll('[data-ps]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); go('vshop:' + a.getAttribute('data-ps')); }; });
      bindCards(body, all);
      var rb = body.querySelector('#tmv-rent'); if (rb) rb.onclick = function () { rentSpot(S); };
      var rvl = body.querySelector('#tmv-revs'); if (rvl) rvl.onclick = function (e) { e.preventDefault(); var bx = body.querySelector('#tmv-revbox'); bx.innerHTML = '<div class="tms-note">Loading…</div>';
        api().get('/vendors/reviews?vendorId=' + encodeURIComponent(S.id)).then(function (x) { bx.innerHTML = (x.reviews || []).map(function (q) { return '<div class="tmv-row"><span style="color:#ffd86b">' + '★★★★★'.slice(0, q.stars) + '</span><span style="flex:1">' + esc(q.text || '') + '</span><span class="tms-m">' + esc(q.fromName || '') + ' · ' + esc(String(q.at).slice(0, 10)) + '</span></div>'; }).join('') || '<div class="tms-note">No reviews yet.</div>'; }).catch(function () {}); };
      if (S.stream) liveStream(body, S, '');
    }).catch(function (e) { body.innerHTML = '<div class="tmv-h"><button class="tms-btn alt" id="tmv-back" style="margin:0">← All shops</button></div><div class="tmm-empty">' + esc(e.message || e) + '</div>'; body.querySelector('#tmv-back').onclick = function () { go('vshops'); }; });
  }
  /** 📺 the vendor's live stream + its live auctions (bid right next to the video) */
  function liveStream(body, S, pw) {
    var box = body.querySelector('#tmv-livebody'); if (!box) return;
    if (S.stream.locked && !pw) { var lg = body.querySelector('#tmv-lgo'); if (lg) lg.onclick = function () { liveStream(body, S, body.querySelector('#tmv-lpw').value); }; return; }
    api().get('/vendors/stream?id=' + encodeURIComponent(S.id) + (pw ? '&pw=' + encodeURIComponent(pw) : '')).then(function (x) {
      if (!x.live) { box.textContent = 'The stream has ended.'; return; } if (x.locked) { toast('Wrong password', 'error'); return; }
      var host = location.hostname || 'localhost', v = x.embed ? '<iframe src="' + esc(x.embed) + '" style="width:100%;aspect-ratio:16/9;border:0;border-radius:10px" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>'
        : x.twitch ? '<iframe src="https://player.twitch.tv/?channel=' + encodeURIComponent(x.twitch) + '&parent=' + encodeURIComponent(host) + '&muted=true" style="width:100%;aspect-ratio:16/9;border:0;border-radius:10px" allowfullscreen></iframe>'
        : '<a class="tms-btn" href="' + esc(x.link) + '" target="_blank" rel="noopener" style="display:block;text-align:center;text-decoration:none">▶️ Open the live stream (' + esc(x.platform) + ')</a>';
      box.innerHTML = v + ((x.auctions || []).length ? '<h4 style="color:#ffd86b;margin:10px 0 6px">🔨 Live auctions</h4>' + x.auctions.map(function (a) { var A = a.auction;
        return '<div class="tmv-row">' + (a.photo ? '<img src="' + esc(a.photo) + '" style="width:48px;height:48px;object-fit:cover;border-radius:8px">' : '') + '<span style="flex:1"><b>' + esc(a.title) + '</b><div class="tms-m">' + (A.topUsd ? 'Top bid ' + usd(A.topUsd) + ' (' + esc(A.topName || '') + ')' : 'Starts at ' + usd(A.startUsd)) + ' · ends ' + esc(String(A.endsAt).slice(11, 16)) + '</div></span>'
          + cdSpan(A) + ' <button class="tms-btn" data-bid="' + esc(a.id) + '" data-min="' + nextOf(A) + '" style="min-height:36px;padding:4px 10px">🔨 Bid ' + usd(nextOf(A)) + '</button></div>'; }).join('') : '');
      box.querySelectorAll('[data-bid]').forEach(function (b) { b.onclick = function () { var v2 = b.getAttribute('data-min'); b.disabled = true;
        post('/vendors/bid', { id: b.getAttribute('data-bid'), usd: +v2 }).then(function (y) { toast(y.message, 'success'); liveStream(body, S, pw); }).catch(function (e) { b.disabled = false; toast(e.message, 'error'); }); }; });
      clearTimeout(w.__tmvLiveT); w.__tmvLiveT = setTimeout(function () { if (body.querySelector('#tmv-livebody')) liveStream(body, S, pw); }, w.TMRT && w.TMRT.ok() ? 60000 : (x.auctions || []).length ? 3000 : 15000);
      w.__tmvLiveRefresh = function () { clearTimeout(w.__tmvLiveRT); w.__tmvLiveRT = setTimeout(function () { if (body.querySelector('#tmv-livebody')) liveStream(body, S, pw); else w.__tmvLiveRefresh = null; }, 150); };
    }).catch(function (e) { box.textContent = e.message; });
  }
  function rentSpot(S) {
    api().get('/vendors/me?' + uq()).then(function (r) {
      var mine = (r.listings || []).filter(function (x) { return x.status === 'live'; }); if (!r.vendor || !r.vendor.active) { toast('Only vendors with an open shop can rent spots.', 'error'); return; } if (!mine.length) { toast('List something in your shop first.', 'error'); return; }
      modal('⭐ Feature a listing in ' + S.shopName, '<div class="tmv-f"><label>Which listing</label><select id="tmv-rl">' + mine.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.title) + '</option>'; }).join('') + '</select>'
        + '<label>Days</label><input id="tmv-rd" type="number" min="1" max="30" value="3"><label>Pay with</label><select id="tmv-rc">' + (S.spots.priceTm ? '<option value="tm">⚡ Energy (' + S.spots.priceTm + '/day)</option>' : '') + (S.spots.priceGold ? '<option value="gold">💰 Gold (' + fmt(S.spots.priceGold) + '/day)</option>' : '') + '</select></div>'
        + '<button class="tms-btn" id="tmv-rgo" style="width:100%">⭐ Rent the spot</button>', function (b) {
          b.querySelector('#tmv-rgo').onclick = function () { post('/vendors/spot/rent', { hostId: S.id, listingId: b.querySelector('#tmv-rl').value, days: b.querySelector('#tmv-rd').value, currency: b.querySelector('#tmv-rc').value }).then(function (x) { toast(x.message, 'success'); closeModal(); }).catch(function (e) { toast(e.message, 'error'); }); }; });
    });
  }

  /* ── a listing: details + buy ── */
  function modal(title, html, bind) {
    closeModal(); var m = d.createElement('div'); m.id = 'tms-modal';
    m.innerHTML = '<div class="tms-dlg" role="dialog" aria-modal="true"><div class="tms-top"><button class="tms-back">← Back</button><b>' + esc(title) + '</b><button class="tms-close">✕</button></div><div id="tms-dbody">' + html + '</div></div>';
    d.body.appendChild(m); m.onclick = function (e) { if (e.target === m) closeModal(); }; m.querySelector('.tms-close').onclick = closeModal; m.querySelector('.tms-back').onclick = closeModal; if (bind) bind(m.querySelector('#tms-dbody'));
  }
  function closeModal() { var m = d.getElementById('tms-modal'); if (m) m.remove(); }
  function addrForm() { var f = function (k, ph, wide) { return '<input data-sh="' + k + '" placeholder="' + ph + '" style="width:' + (wide ? '100%' : '48%') + ';margin:2px 0;padding:9px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:#151220;color:#fff;box-sizing:border-box">'; };
    return '<div class="tms-note" style="margin-top:8px">Delivery address:</div>' + f('name', 'Full name', 1) + f('line1', 'Street address', 1) + f('line2', 'Apt / suite (optional)', 1) + f('city', 'City') + ' ' + f('state', 'State / province') + f('postal', 'Postal code') + ' ' + f('country', 'Country') + f('email', 'Email for shipping updates (optional)', 1); }
  function readAddr(b) { var sh = {}; b.querySelectorAll('[data-sh]').forEach(function (x) { sh[x.getAttribute('data-sh')] = x.value.trim(); }); var em = sh.email; delete sh.email; return { sh: sh, em: em, ok: !!(sh.name && sh.line1 && sh.city && sh.postal && sh.country) }; }
  /** PayPal Smart Buttons for a server-made order paid to the vendor; the server captures + verifies (webhook backs it up) */
  function ppButtons(L, box, note) {
    if (!w.TMPay || !w.TMPay.sdk) { box.textContent = 'PayPal is not available right now.'; return; }
    w.TMPay.sdk().then(function (paypal) {
      box.innerHTML = '';
      paypal.Buttons({ style: { layout: 'vertical', shape: 'rect', label: 'pay', height: 44 },
        createOrder: function () { note.textContent = ''; return post('/vendors/paypal/order', { id: L.id }).then(function (r) { return r.orderId; }); },
        onApprove: function (data) { note.textContent = 'Confirming with PayPal…';
          return w.TMPay.api('/paypal/capture', { userId: me().userId, orderId: data.orderID }).then(function (r) { note.innerHTML = '✅ ' + esc(r.message || 'Paid!'); toast(r.message || 'Paid with PayPal!', 'success'); setTimeout(function () { closeModal(); try { w.TMShop && w.TMShop.view('vme'); } catch (_) {} }, 2200); })
            .catch(function (e) { note.innerHTML = '⚠️ ' + esc(e.message) + ' — if PayPal took the payment it will be confirmed automatically (order <b>' + esc(data.orderID) + '</b>).'; }); },
        onCancel: function () { note.textContent = 'Checkout cancelled — the item is held for you for a few minutes.'; },
        onError: function (err) { note.textContent = 'PayPal: ' + ((err && err.message) || err); } }).render(box);
    }).catch(function (e) { box.textContent = e.message || 'PayPal is not available right now.'; });
  }
  (function () { if (w.TMTrade || d.querySelector('script[data-tmt]')) return; var sc = d.createElement('script'); sc.setAttribute('data-tmt', '1'); sc.src = './tm-traderoutes.js?v=' + (w.CFG_BUILD || '1'); d.head.appendChild(sc); })();
  function openListing(L) {
    // Merlin's own specimens (the admin's inventory) open in Merlin's shop with its own checkout + Specimen Card
    if (L && L.source === 'merlin' && L.specimenId) { closeModal(); try { if (w.TMShop && w.TMShop.open) { w.TMShop.open(L.specimenId); var mm = d.getElementById('tms-modal'); if (mm) mm.style.zIndex = '100800'; return; } } catch (_) {} w.open('./specimen.html?id=' + encodeURIComponent(L.specimenId), '_blank'); return; }
    var P = L.photos || {}, pics = ['front', 'back', 'scale', 'uv', 'extra1', 'extra2', 'extra3'].filter(function (k) { return P[k]; }), mine = me() && me().userId === L.vendorId;
    var html = (pics.length ? '<img class="tms-big" id="tmv-big" src="' + esc(P[pics[0]]) + '"><div class="tms-gal">' + pics.map(function (k, i) { return '<img src="' + esc(P[k]) + '" data-src="' + esc(P[k]) + '" class="' + (i ? '' : 'on') + '">'; }).join('') + '</div>' : '')
      + '<div style="font-size:18px;font-weight:900;color:#ffd86b;margin-top:6px">' + esc(L.title) + '</div><div class="tms-note">🏪 ' + esc(L.shopName) + ' · ' + (L.kind === 'real' ? 'real item — shipped to you by the vendor' + (L.shipsTo ? ' · ships to ' + esc(L.shipsTo) : '') : 'in-game: ' + L.qty + '× ' + esc(L.assetId) + ' → your Market Vault') + '</div>'
      + (L.species || L.origin || L.form || L.weightG ? '<div class="tms-note" style="margin-top:4px">' + (L.species ? '🪨 ' + esc(L.species) + (L.variety ? ' (' + esc(L.variety) + ')' : '') : '') + (L.origin ? ' · 📍 ' + esc(L.origin) : '') + (FORMS[L.form] ? ' · ' + esc(FORMS[L.form]) : '') + (wtText(L) ? ' · ⚖️ ' + esc(wtText(L)) : '') + (szText(L) ? ' · 📏 ' + esc(szText(L)) : '') + '</div>' : '')
      + ((L.attributes || []).length ? '<div style="margin-top:6px;display:flex;gap:4px;flex-wrap:wrap">' + L.attributes.map(function (a) { return '<span class="tmv-tag">✨ ' + esc(ATTR_NAMES[a] || a) + '</span>'; }).join('') + (L.rarity ? '<span class="tmv-tag">rarity ' + L.rarity + '</span>' : '') + '</div>' : '')
      + '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' + trustBadge(L.vendorTrust) + (L.verifiedBy ? '<span class="tmv-tag">✅ verified by ' + L.verifiedBy + '</span>' : '') + (L.source !== 'merlin' && me() && me().userId !== L.vendorId ? '<a href="#" id="tmv-vfy" class="tmv-tag" style="color:#7cff9b">✅ Looks accurate? Verify</a>' : '') + '</div>'
      + (L.provenance ? '<div class="tms-note" style="margin-top:4px">📜 ' + esc(L.provenance) + '</div>' : '')
      + (L.fairValue && w.TMTrade ? '<div class="tms-note" style="margin-top:4px">' + w.TMTrade.fairLine(L.fairValue) + '</div>' : L.fairValue ? '<div class="tms-note" style="margin-top:4px">⚖️ Fair market value ≈ ' + (L.fairValue.usd ? usd(L.fairValue.usd) : '⚡' + fmt(L.fairValue.tm)) + ' (' + L.fairValue.n + ' sales)</div>' : '')
      + (L.provenanceOf ? '<div class="tms-note" style="margin-top:4px">📜 Resold piece — it has a recorded chain of owners (Merlin\'s shop → 🧭 Trade → Provenance: ' + esc(L.id) + ')</div>' : '')
      + (L.desc ? '<p class="tms-note" style="margin-top:8px;white-space:pre-wrap">' + esc(L.desc) + '</p>' : '') + '<div id="tmv-buy" style="margin-top:10px"></div>' + (L.kind === 'real' ? '' + (w.TMRarity && L.trueRarity ? w.TMRarity.panel(L.trueRarity) : '') + '<div id="tmv-bond"></div>' : '')
      + '<div class="tms-acts">' + (pics.length && L.kind === 'real' ? '<button class="tms-btn alt" id="tmv-light">💡 Lighting studio (daylight · UV)</button>' : '') + '<button class="tms-btn alt" id="tmv-shop">🏪 Visit ' + esc(L.shopName) + '</button></div>';
    modal(L.title, html, function (b) {
      b.querySelectorAll('.tms-gal img').forEach(function (im) { im.onclick = function () { b.querySelectorAll('.tms-gal img').forEach(function (x) { x.classList.remove('on'); }); im.classList.add('on'); b.querySelector('#tmv-big').src = im.getAttribute('data-src'); }; });
      if (L.kind === 'real') bondBox(b.querySelector('#tmv-bond'), L.source === 'merlin' ? 'spc:' + L.specimenId : 'vl:' + L.id, L.title);
      var lt = b.querySelector('#tmv-light'); if (lt) lt.onclick = function () { var o = { name: L.title, species: L.species, variety: L.variety, photos: P, attributes: L.attributes || [] }; if (w.TMLight) return w.TMLight.open(o); var sc = d.createElement('script'); sc.src = './tm-specimen-light.js?v=' + (w.CFG_BUILD || '1'); sc.onload = function () { w.TMLight && w.TMLight.open(o); }; sc.onerror = function () { toast('The lighting studio could not load.', 'error'); }; d.head.appendChild(sc); };
      b.querySelector('#tmv-shop').onclick = function () { closeModal(); try { w.TMShop && w.TMShop.view('vshop:' + L.vendorId); } catch (_) {} };
      var vf = b.querySelector('#tmv-vfy'); if (vf) vf.onclick = function (e) { e.preventDefault(); post('/vendors/verify', { id: L.id }).then(function (x) { toast(x.message, 'success'); vf.textContent = '✅ verified'; }).catch(function (er) { toast(er.message, 'error'); }); };
      var B = b.querySelector('#tmv-buy');
      if (L.auction && !L.auction.won && (mine || me())) { auctionBox(B, L, mine); return; }
      if (mine) { B.innerHTML = '<div class="tms-note">This is your listing — manage it in 🧑‍💼 My vendor shop.</div>'; return; }
      if (!me()) { B.innerHTML = '<div class="tms-note">Sign in (or create a free account) to buy.</div>'; return; }
      if (L.status !== 'live') { B.innerHTML = '<div class="tms-note">No longer for sale.</div>'; return; }
      if (L.kind === 'game') {
        B.innerHTML = (L.priceTm ? '<button class="tms-btn" id="tmv-bt" style="width:100%;margin-bottom:6px">⚡ Buy for ' + fmt(L.priceTm) + ' Energy</button>' : '') + (L.priceGold ? '<button class="tms-btn alt" id="tmv-bg" style="width:100%">💰 Buy for ' + fmt(L.priceGold) + ' gold</button>' : '');
        var bt = B.querySelector('#tmv-bt'), bg = B.querySelector('#tmv-bg');
        var buy = function (cur, btn) { btn.disabled = true; post('/vendors/buy', { id: L.id, currency: cur }).then(function (x) { toast(x.message, 'success'); closeModal(); try { g()._syncPlayer(); } catch (_) {} try { w.TMShop && w.TMShop.refresh(); } catch (_) {} }).catch(function (e) { btn.disabled = false; toast(e.message, 'error'); }); };
        if (bt) bt.onclick = function () { buy('tm', bt); }; if (bg) bg.onclick = function () { buy('gold', bg); }; return;
      }
      var total = (L.priceUsd || 0) + (L.shippingUsd || 0);
      B.innerHTML = '<div style="font-size:20px;font-weight:900;color:#7cff9b">' + usd(total) + '</div>'
        + (L.checkout ? '<div style="border:1px solid rgba(255,255,255,.15);border-radius:12px;padding:10px;margin-top:8px"><b>💳 PayPal</b> <span class="tms-note">— paid straight to ' + esc(L.shopName) + '\'s PayPal · PayPal asks for your delivery address · confirmed automatically</span><div id="tmv-ppb" style="margin-top:8px;min-height:48px"></div><div class="tms-note" id="tmv-ppn"></div></div>'
          + '<div class="tms-note" style="margin-top:10px"><b>⚡ Or pay with ARAYA Energy</b> at today\'s USD price:</div>' : '')
        + addrForm()
        + '<button class="tms-btn" id="tmv-be" style="width:100%;margin-top:8px">⚡ Pay ' + (L.priceTmNow ? fmt(L.priceTmNow) : '') + ' Energy</button>'
        + (!L.checkout && L.paypalUrl ? '<div class="tms-note" style="margin-top:8px">…or pay the vendor directly with PayPal, then tell us:</div><div class="tms-acts" style="margin-top:4px"><button class="tms-btn alt" id="tmv-pp">💳 Open the vendor\'s PayPal</button><button class="tms-btn alt" id="tmv-ppd">✅ I\'ve paid with PayPal</button></div>' : '');
      B.querySelector('#tmv-be').onclick = function () { var A = readAddr(B); if (!A.ok) { toast('Enter your full delivery address.', 'error'); return; } if (!confirm('Pay ⚡' + L.priceTmNow + ' Energy (' + usd(total) + ') for ' + L.title + '?')) return;
        post('/vendors/buy', { id: L.id, shipping: A.sh, email: A.em, quoteTm: L.priceTmNow }).then(function (x) { toast(x.message, 'success'); closeModal(); try { g()._syncPlayer(); } catch (_) {} }).catch(function (e) { toast(e.message, 'error'); }); };
      if (L.checkout) ppButtons(L, B.querySelector('#tmv-ppb'), B.querySelector('#tmv-ppn'));
      var pp = B.querySelector('#tmv-pp'); if (pp) pp.onclick = function () { if (!L.paypalUrl) return; toast('Opening the vendor\'s PayPal — pay ' + usd(total) + ', then tap "I\'ve paid".', 'info'); w.open(L.paypalUrl, '_blank', 'noopener'); };
      var ppd = B.querySelector('#tmv-ppd'); if (ppd) ppd.onclick = function () { var A = readAddr(B); if (!A.ok) { toast('Enter your full delivery address.', 'error'); return; }
        post('/vendors/paypal/claim', { id: L.id, shipping: A.sh, note: A.em }).then(function (x) { toast(x.message, 'success'); closeModal(); }).catch(function (e) { toast(e.message, 'error'); }); };
    });
  }

  /* ── 🧑‍💼 my vendor shop ── */
  function renderMe(body, go) {
    if (!me()) { body.innerHTML = '<div class="tmm-empty">Sign in to open a vendor shop.</div>'; return; }
    api().get('/vendors/me?' + uq()).then(function (r) {
      var V = r.vendor, A = r.application, C = r.cfg || {};
      if (!V || V.status !== 'approved') {
        body.innerHTML = bought(r) + '<div class="tmv-box"><h4>🏪 Apply for a vendor shop</h4><div style="margin:8px 0 0;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,216,107,.45);background:rgba(255,216,107,.07);font-size:12.5px;line-height:1.45">🤝 <b>By invitation only.</b> Vendor shops are reserved for sellers Ryan (TerraFormer\'s founder) has <b>personally done business with</b> and knows to be <b>fair and trusted to deliver</b>. Every vendor is reviewed and approved by hand.</div><div class="tms-note" style="margin-top:8px">Approved vendors sell real minerals, gems, jewelry and collectibles they ship themselves — and in-game items — to every TerraFormer player, in the same market as Merlin\'s shop. '
          + 'If we haven\'t traded before, tell us how we know each other in your application. Once approved you pay for your slot by the day — about <b>' + usd(C.dailyUsd || 0.85) + '/day</b> in ARAYA Energy (higher levels get up to 50% off); ' + C.poolPct + '% of each sale goes to the lock-up stability reserve.</div>'
          + (A && A.status === 'pending' ? '<div class="tms-note" style="margin-top:8px;color:#ffd86b">⏳ Your application for <b>' + esc(A.shopName) + '</b> is waiting for review.</div>'
            : (V && V.status !== 'approved' ? '<div class="tms-note" style="color:#ff8a8a;margin-top:8px">Your shop is ' + esc(V.status) + '. Contact the team.</div>' : '')
              + (A && A.status === 'rejected' ? '<div class="tms-note" style="color:#ff8a8a;margin-top:8px">Your last application wasn\'t approved' + (A.note ? ': ' + esc(A.note) : '') + '.</div>' : '')
              + '<div class="tmv-box" style="margin-top:10px;background:rgba(255,255,255,.03)"><b>How selling here works</b><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:8px;font-size:12.5px;line-height:1.35">'
                + [['📝', 'Apply', 'Two minutes — your shop name and what you sell.'], ['✅', 'Get approved', 'Ryan reviews every vendor by hand.'], ['📸', 'List your pieces', 'Photos + price — or ⚡ bring them in from your website, or your Etsy / eBay listings file.'], ['🎪', 'Sell live in 3D', 'Your own festival tent: tables, a big screen, live auctions, your camera.']].map(function (x, i) { return '<div style="padding:8px;border-radius:10px;background:rgba(255,216,107,.06);border:1px solid rgba(255,216,107,.25)"><div style="font-size:22px">' + x[0] + '</div><b>' + (i + 1) + '. ' + x[1] + '</b><div class="tms-m">' + x[2] + '</div></div>'; }).join('')
                + '</div><button class="tms-btn alt" id="tmv-peek" style="width:100%;margin-top:8px">🎪 Walk the festival first</button></div>'
              + '<div class="tmv-f"><label>Shop name</label><input id="tmv-an" maxlength="40" placeholder="e.g. Rocky Mountain Minerals"><label>What will you sell, and how do we know each other? (past deals with Ryan, where your stock comes from)</label><textarea id="tmv-ap" rows="4" maxlength="800"></textarea>'
              + '<label>Website / social (optional)</label><input id="tmv-aw" maxlength="160"></div><button class="tms-btn" id="tmv-apply" style="width:100%">📝 Apply</button>') + '</div>';
        bindBought(body);
        var pk = body.querySelector('#tmv-peek'); if (pk) pk.onclick = festival;
        var ab = body.querySelector('#tmv-apply'); if (ab) ab.onclick = function () { ab.disabled = true; post('/vendors/apply', { shopName: body.querySelector('#tmv-an').value, pitch: body.querySelector('#tmv-ap').value, website: body.querySelector('#tmv-aw').value }).then(function (x) { toast(x.message, 'success'); renderMe(body, go); }).catch(function (e) { ab.disabled = false; toast(e.message, 'error'); }); };
        return;
      }
      var Hh = helpers(body, go);
      if (w.TMVendorsMe) { w.TMVendorsMe.render(body, r, go, Hh); return; }
      body.innerHTML = '<div class="tmm-empty">Loading your dashboard…</div>'; var sc = d.createElement('script'); sc.src = './tm-vendors-me.js?v=' + (w.CFG_BUILD || Date.now());
      sc.onload = function () { if (w.TMVendorsMe) w.TMVendorsMe.render(body, r, go, Hh); }; sc.onerror = function () { body.innerHTML = '<div class="tmm-empty">Could not load the vendor dashboard — check your connection.</div>'; }; d.head.appendChild(sc);
    }).catch(function (e) { body.innerHTML = '<div class="tmm-empty">' + esc(e.message || e) + '</div>'; });
  }

  /** the shop look / lot / settings panels (shown in 🏪 Shop & slot) */
  function legacySettings(box, r) {
    var V = r.vendor, C = r.cfg || {}, L = r.listings || [], live = L.filter(function (x) { return x.status === 'live'; }), body = box, go = function () {};
    var reload = function () { try { w.TMShop && w.TMShop.view('vme'); } catch (_) {} };
    var renderMe = function () { reload(); };
    box.innerHTML = lotBox(V, C)
        + '<div class="tmv-box"><h4>🖼️ Shop look</h4><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">' + logoHtml(V)
          + '<label class="tms-btn alt" style="cursor:pointer;min-height:40px">Upload logo<input type="file" accept="image/*" data-img="logo" style="display:none"></label>' + (V.logo ? '<button class="tms-btn alt" data-imgx="logo" style="min-height:40px">Remove</button>' : '')
          + '<label class="tms-btn alt" style="cursor:pointer;min-height:40px">Upload banner<input type="file" accept="image/*" data-img="banner" style="display:none"></label>' + (V.banner ? '<button class="tms-btn alt" data-imgx="banner" style="min-height:40px">Remove banner</button>' : '') + '</div>'
          + (V.banner ? '<div class="tmv-banner" style="margin:10px 0 0;border-radius:12px;background-image:url(\'' + esc(V.banner) + '\')"></div>' : '')
          + '<h4 style="margin-top:14px">🎪 Festival tent</h4><div class="tms-note">Canopy colour</div><div>' + (r.tentColors || []).map(function (c) { return '<span class="tmv-sw' + (V.tent.color === c ? ' on' : '') + '" data-tc="' + c + '" style="background:' + c + '"></span>'; }).join('') + '</div>'
          + '<div class="tmv-f"><label>Tent style</label><select id="tmv-ts">' + (r.tentStyles || []).map(function (t) { return '<option value="' + t + '"' + (V.tent.style === t ? ' selected' : '') + '>' + ({ peak: '⛺ Peaked tent', striped: '🎪 Striped circus tent', canopy: '⛱️ Flat market canopy', pavilion: '🏛️ Grand pavilion' }[t] || t) + '</option>'; }).join('') + '</select>'
          + '<label>Sign over the tent (optional)</label><input id="tmv-tsg" maxlength="40" value="' + esc(V.tent.sign || '') + '" placeholder="' + esc(V.shopName || '') + '"></div>'
          + (V.admin ? '<div class="tms-note">🛡️ Your tent is always first in the front row.</div>' : '<div class="tms-note" style="margin-top:6px">⭐ Front-row tent by the festival entrance: ' + (V.front ? '<b style="color:#7cff9b">yours until ' + esc(String(V.front.until).slice(0, 10)) + '</b>' : 'not rented') + ' · ⚡' + (C.frontRowPriceTm || 0) + '/day (to the stability reserve) <button class="tms-btn alt" id="tmv-front" style="min-height:34px;padding:4px 10px">Rent / extend</button></div>')
          + '<button class="tms-btn alt" id="tmv-festgo" style="width:100%;margin-top:8px">🎪 Walk the festival</button></div>'
        + '<div class="tmv-box"><h4>⚙️ Shop settings</h4><div class="tmv-f"><label>Shop name</label><input id="tmv-sn" maxlength="40" value="' + esc(V.shopName || '') + '"><label>About the shop</label><textarea id="tmv-sb" rows="3" maxlength="600">' + esc(V.bio || '') + '</textarea>'
        + '<label>📍 Location shown on your shop (city / region — your street address is never shown)</label><input id="tmv-loc" maxlength="80" placeholder="Missoula, Montana" value="' + esc(V.location || '') + '">'
        + '<label>💳 Your PayPal account email — buyers pay you directly with PayPal checkout and sales confirm automatically</label><input id="tmv-ppe" type="email" maxlength="200" placeholder="you@example.com" value="' + esc(V.paypalEmail || '') + '">' + (r.ppEnabled === false ? '<div class="tms-note" style="color:#ff8a8a">PayPal checkout is switched off on the server right now.</div>' : '')
        + '<label>PayPal.Me link (optional, older manual way — only used if you leave the email empty)</label><input id="tmv-pp" maxlength="120" placeholder="paypal.me/YourName" value="' + esc(V.paypal || '') + '">'
        + '<label>📦 Shipping policy</label><textarea id="tmv-shp" rows="2" maxlength="600" placeholder="Ships within 3 business days with tracking…">' + esc(V.shipPolicy || '') + '</textarea>'
        + '<label>↩️ Return policy</label><textarea id="tmv-rtp" rows="2" maxlength="600" placeholder="Returns accepted within 14 days…">' + esc(V.returnPolicy || '') + '</textarea>'
        + '<label>Links (optional)</label>' + ['website', 'instagram', 'facebook', 'etsy', 'youtube', 'tiktok'].map(function (k) { return '<input data-soc="' + k + '" maxlength="160" placeholder="' + (k === 'website' ? 'https://your-site.com' : k + ' handle or link') + '" value="' + esc((V.socials || {})[k] || '') + '">'; }).join('')
        + '<label>🤝 Partners — friends whose shareable items show in your shop (and yours in theirs, when they tick you too)</label><div>' + ((r.friends || []).filter(function (f) { return f.vendor; }).map(function (f) { return '<label style="display:flex;gap:6px;align-items:center;color:#ddd"><input type="checkbox" data-pt="' + esc(f.id) + '" style="width:auto"' + ((V.partners || []).indexOf(f.id) >= 0 ? ' checked' : '') + '> ' + esc(f.name) + (f.listsYou ? ' <span class="tmv-tag">lists you</span>' : '') + '</label>'; }).join('') || '<span class="tms-note">None of your friends have a vendor shop yet.</span>') + '</div>'
        + '<label>⭐ Premium spots other vendors can rent at the top of your shop (0–' + C.maxSpots + ')</label><input id="tmv-sc" type="number" min="0" max="' + C.maxSpots + '" value="' + ((V.spots && V.spots.count) || 0) + '">'
        + '<label>Price per day — Energy (optional)</label><input id="tmv-sp" type="number" min="0" step="0.01" value="' + ((V.spots && V.spots.priceTm) || '') + '"><label>Price per day — gold (optional)</label><input id="tmv-sg" type="number" min="0" value="' + ((V.spots && V.spots.priceGold) || '') + '"></div>'
        + '<button class="tms-btn" id="tmv-save" style="width:100%">Save settings</button></div>';
      var $ = function (q) { return box.querySelector(q); };
      box.querySelectorAll('[data-tc]').forEach(function (sw) { sw.onclick = function () { box.querySelectorAll('[data-tc]').forEach(function (x) { x.classList.remove('on'); }); sw.classList.add('on'); }; });
      box.querySelectorAll('[data-img]').forEach(function (inp) { inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f) return; var k = inp.getAttribute('data-img');
        shrink(f, k === 'logo' ? 512 : 1600, 0.86).then(function (u) { return post('/vendors/shop/image', { kind: k, dataUrl: u }); }).then(function (x) { toast(x.message, 'success'); reload(); }).catch(function (e) { toast(e.message, 'error'); }); }; });
      box.querySelectorAll('[data-imgx]').forEach(function (b) { b.onclick = function () { post('/vendors/shop/image', { kind: b.getAttribute('data-imgx'), remove: true }).then(function () { reload(); }).catch(function (e) { toast(e.message, 'error'); }); }; });
      var fr = $('#tmv-front'); if (fr) fr.onclick = function () { var n = prompt('How many days in the front row? (⚡' + (C.frontRowPriceTm || 0) + ' per day)', '3'); if (!n) return; post('/vendors/festival/front', { days: n }).then(function (x) { toast(x.message, 'success'); try { g()._syncPlayer(); } catch (_) {} reload(); }).catch(function (e) { toast(e.message, 'error'); }); };
      $('#tmv-festgo').onclick = festival;
      var xg = $('#tmv-xgo'); if (xg) xg.onclick = function () { var n = +$('#tmv-xs').value, mo = +$('#tmv-xm').value, cur = $('#tmv-xc').value; if (!confirm(n ? 'Extend your tent to ' + ((C.sectionItems || 6) * (1 + n)) + ' items for ' + mo + ' month(s)? ($' + (n * (C.sectionUsd || 3) * mo) + ' + any extra sections for time already paid)' : 'Remove your extensions?')) return;
        post('/vendors/lot/extend', { sections: n, months: mo, currency: cur }).then(function (x) { toast(x.message, 'success'); try { g()._syncPlayer(); } catch (_) {} reload(); }).catch(function (e) { toast(e.message, 'error'); }); };
      var ls = $('#tmv-lots'); if (ls) ls.onclick = function () { lotList($('#tmv-lotlist'), V.lot && V.lot.id); };
      $('#tmv-save').onclick = function () { var pt = []; box.querySelectorAll('[data-pt]').forEach(function (c) { if (c.checked) pt.push(c.getAttribute('data-pt')); });
        var soc = {}; box.querySelectorAll('[data-soc]').forEach(function (i) { soc[i.getAttribute('data-soc')] = i.value.trim(); });
        var tc = box.querySelector('.tmv-sw.on');
        post('/vendors/settings', { shopName: $('#tmv-sn').value, bio: $('#tmv-sb').value, paypal: $('#tmv-pp').value, paypalEmail: $('#tmv-ppe').value, location: $('#tmv-loc').value, shipPolicy: $('#tmv-shp').value, returnPolicy: $('#tmv-rtp').value, socials: soc,
          tent: { color: tc ? tc.getAttribute('data-tc') : undefined, style: $('#tmv-ts').value, sign: $('#tmv-tsg').value }, partners: pt, spots: { count: $('#tmv-sc').value, priceTm: $('#tmv-sp').value, priceGold: $('#tmv-sg').value } })
          .then(function (x) { toast(x.message, 'success'); reload(); }).catch(function (e) { toast(e.message, 'error'); }); };
  }
  /** helpers handed to the dashboard (tm-vendors-me.js) */
  function helpers(body, go) {
    return { esc: esc, usd: usd, fmt: fmt, post: post, toast: toast, api: api, me: me, uq: uq, g: g, shrink: shrink, festival: festival, logoHtml: logoHtml, bought: bought, bindBought: bindBought,
      reviewDialog: reviewDialog, legacySettings: legacySettings, reload: function () { renderMe(body, go); } };
  }
  /** 🎪 my festival lot: lifetime value, tent size (extensions) and moving lots */
  function lotBox(V, C) {
    var lot = V.lot, cap = V.capacity || 6, per = C.sectionItems || 6, mx = C.maxSections || 8, price = C.sectionUsd || 3;
    return '<div class="tmv-box"><h4>🎪 My festival lot</h4>' + (lot ? '<div style="display:flex;gap:10px;flex-wrap:wrap;font-size:13px"><span style="font-size:20px;font-weight:900;color:#ffd86b">' + esc(lot.id) + '</span>' + (lot.front ? '<span class="tmv-tag">★ front row' + (lot.frontUntil ? ' until ' + esc(String(lot.frontUntil).slice(0, 10)) : '') + '</span>' : '')
        + '<span>Lifetime at this lot: <b style="color:#7cff9b">' + usd(lot.value.usd) + '</b> · ⚡' + fmt(lot.value.tm) + ' · 💰' + fmt(lot.value.gold) + ' · ' + lot.value.sales + ' sales · ' + lot.vendorsEver + ' vendor' + (lot.vendorsEver === 1 ? '' : 's') + ' ever</span></div>'
        + '<div class="tms-note" style="margin-top:4px">A lot keeps its sales history forever — even after its vendors move on.</div>' : '<div class="tms-note">Your tent gets a lot as soon as your shop is open.</div>')
      + (V.admin ? '<div class="tms-note" style="margin-top:8px">🛡️ Your tent is full size (' + cap + ' items) at A-01.</div>' : '<div style="margin-top:10px;font-size:13px">⛺ Your tent shows <b>' + cap + '</b> items (' + per + ' + ' + per + ' per extension). ' + (V.sectionsActive ? V.sectionsActive + ' extension' + (V.sectionsActive > 1 ? 's' : '') + ' until ' + esc(String(V.sectionsUntil || '').slice(0, 10)) + '.' : '') + '</div>'
        + '<div class="tmv-f" style="grid-template-columns:1fr 1fr 1fr;align-items:end"><div><label>Extensions</label><select id="tmv-xs">' + Array.from({ length: mx + 1 }, function (_, i) { return '<option value="' + i + '"' + (i === (V.sectionsActive || 0) ? ' selected' : '') + '>' + i + ' → ' + (per * (1 + i)) + ' items · $' + (i * price) + '/mo</option>'; }).join('') + '</select></div>'
        + '<div><label>Months</label><select id="tmv-xm"><option>1</option><option>3</option><option>6</option><option>12</option></select></div><div><label>Pay with</label><select id="tmv-xc"><option value="tm">⚡ Energy</option><option value="gold">💰 Gold</option></select></div></div>'
        + '<button class="tms-btn" id="tmv-xgo" style="width:100%">⛺ Extend my tent</button><div class="tms-note">$' + price + ' a month per extension, paid at today\'s Energy price (Energy goes to the stability reserve). Bigger tents keep the festival\'s lots valuable.</div>'
        + '<button class="tms-btn alt" id="tmv-lots" style="width:100%;margin-top:8px">🗺️ See all lots / move my tent</button><div id="tmv-lotlist"></div>') + '</div>';
  }
  function lotList(box, mine) {
    box.innerHTML = '<div class="tms-note">Loading lots…</div>';
    api().get('/vendors/lots').then(function (r) {
      var L = r.lots.slice().sort(function (a, b) { return a.aisleIdx - b.aisleIdx || a.n - b.n; });
      box.innerHTML = '<div style="max-height:320px;overflow:auto;margin-top:8px">' + L.map(function (l) { var free = !l.vendorId && !l.reserved;
        return '<div class="tmv-row"><b style="width:52px">' + esc(l.id) + '</b><span style="flex:1;min-width:120px">' + (l.vendorId ? esc(l.shopName || '') : l.reserved ? 'reserved' : '<span style="color:#7cff9b">free</span>') + (l.front ? ' <span class="tmv-tag">★ front</span>' : '') + '<div class="tms-m">' + usd(l.value.usd) + ' lifetime · ' + l.value.sales + ' sales</div></span>'
          + (free && l.id !== mine ? '<button class="tms-btn alt" data-mv="' + esc(l.id) + '" data-fr="' + (l.front ? 1 : 0) + '" style="min-height:34px;padding:4px 10px">Move here' + (l.front ? ' (⚡' + r.cfg.frontRowPriceTm + '/day)' : '') + '</button>' : '') + '</div>'; }).join('') + '</div>';
      box.querySelectorAll('[data-mv]').forEach(function (b) { b.onclick = function () { var days = 0; if (b.getAttribute('data-fr') === '1') { var n = prompt('Front-row lots are rented by the day. How many days?', '3'); if (!n) return; days = +n; }
        post('/vendors/lot/claim', { lotId: b.getAttribute('data-mv'), days: days }).then(function (x) { toast(x.message, 'success'); try { w.TMShop && w.TMShop.view('vme'); } catch (_) {} }).catch(function (e) { toast(e.message, 'error'); }); }; });
    }).catch(function (e) { box.innerHTML = '<div class="tms-note">' + esc(e.message) + '</div>'; });
  }
  function bought(r) { var B = (r.bought || []).slice().reverse(); if (!B.length) return '';
    var lab = { sold: '✅ paid — the vendor is shipping it', pending_paypal: '💳 waiting for the vendor to confirm PayPal', shipped: '📦 on its way', received: '📬 received', done: '✅ delivered to your vault', pending_checkout: '💳 in checkout' };
    return '<div class="tmv-box"><h4>🛍️ My vendor purchases</h4>' + B.map(function (x) { var rv = (x.reviews || []).filter(function (y) { return y.role === 'buyer'; })[0];
      return '<div class="tmv-row"><b style="flex:1;min-width:160px">' + esc(x.title) + '</b><span class="tms-m">🏪 ' + esc(x.shopName) + '</span><span class="tmv-tag">' + (lab[x.status] || esc(x.status)) + '</span>' + (x.trackingNo ? '<span class="tms-m">Tracking: ' + esc((x.carrier ? x.carrier + ' ' : '') + x.trackingNo) + '</span>' : '')
        + ((x.status === 'sold' || x.status === 'shipped') && x.kind === 'real' ? '<button class="tms-btn" data-rcv="' + esc(x.id) + '" style="min-height:34px;padding:4px 10px">📬 It arrived — enter the PIN</button>' : '')
        + (x.status === 'received' && !rv ? '<button class="tms-btn alt" data-brv="' + esc(x.id) + '" style="min-height:34px;padding:4px 10px">⭐ Review the vendor</button>' : '') + '</div>'; }).join('')
      + '<div class="tms-note">The vendor writes a 9-digit PIN on the back of the paper specimen tag. Entering it when the piece arrives moves its Specimen Card to you and logs the delivery. Lost or damaged in transit? Use the tracking number with the carrier to trace it or file a claim.</div></div>'; }
  function bindBought(root) {
    root.querySelectorAll('[data-rcv]').forEach(function (b) { b.onclick = function () { var pin = prompt('Enter the 9-digit PIN written on the back of the specimen tag:', ''); if (!pin) return;
      post('/vendors/receive', { id: b.getAttribute('data-rcv'), pin: pin }).then(function (x) { toast(x.message, 'success'); try { w.TMShop && w.TMShop.view('vme'); } catch (_) {} }).catch(function (e) { toast(e.message, 'error'); }); }; });
    root.querySelectorAll('[data-brv]').forEach(function (b) { b.onclick = function () { reviewDialog(b.getAttribute('data-brv'), 'the vendor', function () { try { w.TMShop && w.TMShop.view('vme'); } catch (_) {} }); }; });
  }
  function reviewDialog(id, who, done) {
    modal('⭐ Review ' + who, '<div class="tmv-f"><label>Stars</label><div id="tmv-stars" style="font-size:34px;cursor:pointer;color:#ffd86b">★★★★★</div><label>A few words (optional)</label><textarea id="tmv-rt" rows="3" maxlength="600"></textarea></div><button class="tms-btn" id="tmv-rgo2" style="width:100%">Post review (+gold)</button>', function (bx) {
      var n = 5, st = bx.querySelector('#tmv-stars'); st.onclick = function (e) { var r0 = st.getBoundingClientRect(); n = Math.max(1, Math.min(5, Math.ceil((e.clientX - r0.left) / (r0.width / 5)))); st.innerHTML = '★★★★★'.slice(0, n) + '<span style="color:#555">' + '★★★★★'.slice(n) + '</span>'; };
      bx.querySelector('#tmv-rgo2').onclick = function () { post('/vendors/review', { id: id, stars: n, text: bx.querySelector('#tmv-rt').value }).then(function (x) { toast(x.message, 'success'); closeModal(); if (done) done(); }).catch(function (e) { toast(e.message, 'error'); }); }; });
  }
  function shrink(file, max, q) {
    return new Promise(function (res, rej) { var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () { var s = Math.min(1, max / Math.max(img.width, img.height)), c = d.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); var o = c.toDataURL('image/jpeg', q); if (o.length > 1500000) o = c.toDataURL('image/jpeg', 0.7); res(o); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Not an image this browser can read')); }; img.src = url; });
  }
  w.TMVendors = { render: render, openListing: openListing, festival: festival };
})(window, document);
