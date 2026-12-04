/* ─────────────────────────────────────────────────────────────────────────────
   🏛️ Merlin's Mineral & Gem Shop — real specimens from Ryan's collection (Market → 🏛️ Real Specimens).
   Buy it now or bid; pay with PayPal (PayPal collects the shipping address); the stone is shipped to you.
   You also get a permanent one-of-one Specimen Card, the specimen becomes a mineable "master deposit"
   around its real locality, and you earn a royalty every time it's mined, traded or cut in the game.
   Server: game-api mineralshop.js (/shop/specimens, /shop/specimen, /shop/my, /shop/bid, /shop/hold).
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMShop) return;
  var S = { view: 'shop', list: null, my: null, el: null, timer: null, open: null };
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
  function left(ts) { var s = Math.max(0, (Date.parse(ts) - Date.now()) / 1000), dd = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = Math.floor(s % 60); return dd ? dd + 'd ' + h + 'h' : h ? h + 'h ' + m + 'm' : m + 'm ' + x + 's'; }
  function rar(r) { return { common: '#aaa', uncommon: '#2ecc71', rare: '#3498db', very_rare: '#b36bff', legendary: '#ffd700' }[r] || '#aaa'; }
  function q() { var p = me(); return p ? '?userId=' + encodeURIComponent(p.userId) : ''; }
  function regUrl(id) { return 'specimen.html?id=' + encodeURIComponent(id); }

  var CSS = '#tms-root{color:#eee;padding-bottom:calc(40px + env(safe-area-inset-bottom))}#tms-root .tms-nav{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}#tms-root .tms-nav button{padding:8px 12px;border-radius:10px;border:1px solid rgba(255,216,107,.3);background:rgba(255,255,255,.04);color:#eee;font-weight:700;font-size:12.5px;cursor:pointer}'
    + '#tms-root .tms-nav button.on{background:rgba(255,216,107,.16);border-color:#ffd86b;color:#ffd86b}'
    + '#tms-root .tms-hero{border:1px solid rgba(255,216,107,.35);border-radius:14px;padding:12px 14px;margin:0 0 12px;background:linear-gradient(135deg,rgba(80,50,120,.35),rgba(30,20,10,.5))}'
    + '#tms-root .tms-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}'
    + '#tms-root .tms-card{border:1px solid rgba(255,255,255,.12);border-radius:14px;overflow:hidden;background:#0d0b14;display:flex;flex-direction:column}'
    + '#tms-root .tms-ph{position:relative;aspect-ratio:4/3;background:#151220 center/cover no-repeat;cursor:pointer}'
    + '#tms-root .tms-ph .tms-badge{position:absolute;left:8px;top:8px;background:rgba(0,0,0,.7);border:1px solid rgba(255,216,107,.5);color:#ffd86b;font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:8px}'
    + '#tms-root .tms-b{padding:10px 12px;display:flex;flex-direction:column;gap:4px;flex:1}#tms-root .tms-n{font-weight:800;font-size:14.5px;color:#fff}#tms-root .tms-id{font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#cbbd9c}'
    + '#tms-root .tms-m{font-size:12px;color:#aaa}#tms-root .tms-p{font-size:17px;font-weight:900;color:#7cff9b}.tms-btn{margin-top:auto;min-height:44px;padding:10px 16px;border-radius:8px;border:1px solid rgba(50,205,50,.6);background:rgba(50,205,50,.12);color:#5ee05e;font-weight:700;cursor:pointer;font-size:14px;line-height:1.2;display:inline-flex;align-items:center;justify-content:center;gap:6px;text-decoration:none;box-sizing:border-box}'
    + '.tms-btn.alt{border-color:rgba(255,215,0,.5);color:#ffd700;background:rgba(255,215,0,.08)}.tms-btn:hover{filter:brightness(1.15)}.tms-btn:disabled{opacity:.45;cursor:not-allowed}'
    + '#tms-modal{position:fixed;inset:0;z-index:2000000;background:rgba(0,0,0,.78);display:flex;align-items:center;justify-content:center;padding:10px}'
    + '#tms-modal .tms-dlg{background:#0d0b14;border:1px solid rgba(255,216,107,.4);border-radius:16px;width:min(760px,100%);min-width:0;max-width:100vw;box-sizing:border-box;max-height:calc(var(--cfg-vh,1vh) * 94);display:flex;flex-direction:column;overflow:hidden;color:#eee;position:relative}'
    + '#tms-modal .tms-top{flex:none;display:flex;align-items:center;gap:8px;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top));background:#14111d;border-bottom:1px solid rgba(255,216,107,.25)}'
    + '#tms-modal .tms-top b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#ffd86b;font-size:15px}'
    + '#tms-modal .tms-top button{min-height:44px;min-width:44px;padding:8px 14px;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;border:1px solid rgba(255,215,0,.5);color:#ffd700;background:rgba(255,215,0,.08)}'
    + '#tms-modal .tms-top .tms-close{border-color:rgba(220,70,80,.7);color:#fff;background:rgba(160,40,55,.9)}'
    + '#tms-modal #tms-dbody{flex:1;min-width:0;overflow-y:auto;overflow-x:hidden;overflow-wrap:anywhere;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:12px 16px calc(28px + env(safe-area-inset-bottom))}'
    + '#tms-modal .tms-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}#tms-modal .tms-acts .tms-btn{flex:1 1 180px}'
    + '@media (max-width:640px){#tms-modal{padding:0;align-items:stretch}#tms-modal .tms-dlg{width:100%;max-height:none;height:calc(var(--cfg-vh,1vh) * 100);border-radius:0;border:0}#tms-modal #tms-dbody{padding:10px 12px calc(40px + env(safe-area-inset-bottom))}#tms-modal .tms-big{max-height:42vh}}'
    + '#tms-modal .tms-gal{display:flex;gap:6px;overflow-x:auto;margin:8px 0}#tms-modal .tms-gal img{height:74px;border-radius:8px;cursor:pointer;border:2px solid transparent}#tms-modal .tms-gal img.on{border-color:#ffd86b}'
    + '#tms-modal .tms-big{width:100%;max-height:52vh;object-fit:contain;border-radius:12px;background:#000}#tms-modal table{width:100%;border-collapse:collapse;font-size:13px;table-layout:fixed}#tms-modal td{padding:4px 6px;border-bottom:1px solid rgba(255,255,255,.07);vertical-align:top}#tms-modal td:first-child{color:#aaa;width:38%}'
    + '#tms-modal .tms-note{font-size:12px;color:#cbbd9c;line-height:1.45}#tms-modal input{padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:#151220;color:#fff;width:120px}';
  function css() { if (d.getElementById('tms-css')) return; var s = d.createElement('style'); s.id = 'tms-css'; s.textContent = CSS; d.head.appendChild(s); }

  /* ── mount into a container (the Market tab) ── */
  function mount(el) {
    css(); S.el = el;
    if (!el.querySelector('#tms-root')) el.innerHTML = '<div id="tms-root"><div class="tms-hero"><div style="font-size:17px;font-weight:900;color:#ffd86b">🏛️ Merlin\'s Mineral &amp; Gem Shop</div>'
      + '<div style="font-size:12.5px;color:#ddd;margin-top:4px;line-height:1.5">Real mineral specimens and gemstones from the TerraFormer collection — <b>shipped to your door</b>. Every one comes with a permanent one-of-one <b>Specimen Card</b>, '
      + 'becomes a new <b>mineable resource</b> near where it was really found, and pays you a <b>royalty</b> every time it\'s mined, traded or cut in the game.</div></div>'
      + '<div class="tms-nav"><button data-v="shop">🛍️ For sale</button><button data-v="registry">📜 Registry</button><button data-v="my">🪪 My cards</button><button data-v="custody">🤝 Hand-overs</button><button data-v="bonded">⚡ Most bonded</button><button data-v="cards">🗂️ All cards</button><button data-v="trade">🧭 Trade</button><button data-v="vshops">🏪 Vendor shops</button><button data-v="vme">🧑‍💼 My vendor shop</button></div><div id="tms-body"><div class="tmm-empty">Loading specimens…</div></div></div>';
    el.querySelector('.tms-nav').onclick = function (e) { var b = e.target.closest('button[data-v]'); if (b) { S.view = b.dataset.v; draw(true); } };
    draw(true);
    clearInterval(S.timer); S.timer = setInterval(function () { if (!d.getElementById('tms-root')) { clearInterval(S.timer); return; } tick(); }, 1000);
  }
  function tick() { d.querySelectorAll('[data-tms-left]').forEach(function (x) { x.textContent = left(x.getAttribute('data-tms-left')); }); }
  function draw(fetch) {
    var root = d.getElementById('tms-root'); if (!root) return;
    root.querySelectorAll('.tms-nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === S.view || (b.dataset.v === 'vshops' && /^vshop:/.test(S.view))); });
    // 🏪 vetted vendors' shops (tm-vendors.js)
    if (S.view === 'vshops' || S.view === 'vme' || /^vshop:/.test(S.view)) { var vb = d.getElementById('tms-body');
      if (w.TMVendors) { w.TMVendors.render(vb, S.view, function (v) { S.view = v; draw(true); }); return; }
      vb.innerHTML = '<div class="tmm-empty">Loading vendor shops…</div>'; var sc = d.createElement('script'); sc.src = './tm-vendors.js?v=' + (w.CFG_BUILD || Date.now()); sc.onload = function () { draw(true); }; d.head.appendChild(sc); return; }
    if (S.view === 'bonded') { var bb = d.getElementById('tms-body');   // ⚡ the most-bonded real pieces (tm-bonds.js)
      if (w.TMBonds) { w.TMBonds.top(bb); return; }
      bb.innerHTML = '<div class="tmm-empty">Loading…</div>'; var b2 = d.createElement('script'); b2.src = './tm-bonds.js?v=' + (w.CFG_BUILD || Date.now()); b2.onload = function () { if (S.view === 'bonded') draw(true); }; d.head.appendChild(b2); return; }
    if (S.view === 'custody') { var hb = d.getElementById('tms-body');   // 🤝 person-to-person hand-overs with the rotating 9-digit card code (tm-custody.js)
      if (w.TMCustody) { w.TMCustody.render(hb); return; }
      hb.innerHTML = '<div class="tmm-empty">Loading…</div>'; var h2 = d.createElement('script'); h2.src = './tm-custody.js?v=' + (w.CFG_BUILD || Date.now()); h2.onload = function () { if (S.view === 'custody') draw(true); }; d.head.appendChild(h2); return; }
    if (S.view === 'trade') { var tb = d.getElementById('tms-body');   // 🧭 trade routes, price history & provenance (tm-traderoutes.js)
      if (w.TMTrade) { w.TMTrade.render(tb); return; }
      tb.innerHTML = '<div class="tmm-empty">Loading…</div>'; var t2 = d.createElement('script'); t2.src = './tm-traderoutes.js?v=' + (w.CFG_BUILD || Date.now()); t2.onload = function () { if (S.view === 'trade') draw(true); }; d.head.appendChild(t2); return; }
    if (S.view === 'cards') { var cb = d.getElementById('tms-body');   // 🗂️ every held Specimen Card (tm-collection.js)
      if (w.TMCollection) { w.TMCollection.renderCards(cb); return; }
      cb.innerHTML = '<div class="tmm-empty">Loading…</div>'; var c2 = d.createElement('script'); c2.src = './tm-collection.js?v=' + (w.CFG_BUILD || Date.now()); c2.onload = function () { if (S.view === 'cards') draw(true); }; d.head.appendChild(c2); return; }
    var body = d.getElementById('tms-body');
    if (S.view === 'my') {
      if (!me()) { body.innerHTML = '<div class="tmm-empty">Sign in to see your specimen cards.</div>'; return; }
      if (fetch || !S.my) { if (!S.my) body.innerHTML = '<div class="tmm-empty">Loading your cards…</div>'; api().get('/shop/my' + q()).then(function (r) { S.my = r; if (S.view === 'my') renderMy(); }).catch(function (e) { body.innerHTML = '<div class="tmm-empty">' + esc(e.message || e) + '</div>'; }); }
      if (S.my) renderMy(); return;
    }
    if (fetch || !S.list || S.list.view !== S.view) {
      if (!S.list || S.list.view !== S.view) body.innerHTML = '<div class="tmm-empty">Loading specimens…</div>';
      api().get('/shop/specimens' + (q() ? q() + '&' : '?') + 'status=' + S.view).then(function (r) { S.list = { view: S.view, items: r.specimens || [] }; renderList(); }).catch(function (e) { body.innerHTML = '<div class="tmm-empty">Could not load the shop: ' + esc(e.message || e) + '</div>'; });
    } else renderList();
  }
  function priceLine(s) {
    if (s.owner) return '<div class="tms-m">🪪 Owned by <b style="color:#ffd86b">' + esc(s.owner.name) + '</b></div><div class="tms-m">💰 Royalties earned: <b>' + fmt(s.royalties.gold) + '</b> gold' + (s.royalties.tm ? ' · ' + s.royalties.tm + ' ⚡' : '') + '</div>';
    if (s.mode === 'auction' && s.auction) {
      var A = s.auction;
      if (A.ended) return '<div class="tms-p">' + (A.winner ? 'Won at ' + usd(A.winner.usd) : A.closedNoSale ? 'Ended — no sale' : 'Ended') + '</div>' + (A.winner && A.winner.mine ? '<div class="tms-m" style="color:#7cff9b">🏆 You won! Pay within <span data-tms-left="' + esc(A.winner.payBy) + '">' + left(A.winner.payBy) + '</span></div>' : '');
      return '<div class="tms-p">' + (A.top ? usd(A.top.usd) : usd(A.startBidUsd)) + ' <span style="font-size:11px;color:#aaa;font-weight:600">' + (A.top ? 'top bid · ' + A.bids + ' bid' + (A.bids === 1 ? '' : 's') : 'starting bid') + '</span></div>'
        + '<div class="tms-m">🔨 Ends in <b data-tms-left="' + esc(A.endsAt) + '">' + left(A.endsAt) + '</b>' + (A.top && A.top.mine ? ' · <b style="color:#7cff9b">you\'re winning</b>' : '') + '</div>';
    }
    return '<div class="tms-p">' + usd(s.priceUsd) + '</div><div class="tms-m">' + (s.shippingUsd ? '+ ' + usd(s.shippingUsd) + ' shipping' : 'Free shipping') + ' · ' + esc(s.shipsTo) + '</div>';
  }
  function card(s) {
    var ph = (s.photos && s.photos.front) || '';
    var btn = s.owner ? '<button class="tms-btn alt" data-open="' + esc(s.id) + '">📜 View in the registry</button>'
      : s.mode === 'auction' ? (s.auction && s.auction.ended ? (s.youCanPay ? '<button class="tms-btn" data-open="' + esc(s.id) + '">💳 Pay ' + usd(s.youCanPay) + '</button>' : '<button class="tms-btn alt" data-open="' + esc(s.id) + '">Details</button>') : '<button class="tms-btn" data-open="' + esc(s.id) + '">🔨 Bid</button>')
      : s.held ? '<button class="tms-btn alt" disabled>⏳ Someone is checking out</button>' : '<button class="tms-btn" data-open="' + esc(s.id) + '">🛒 Buy it now</button>';
    return '<div class="tms-card"><div class="tms-ph" data-open="' + esc(s.id) + '" style="background-image:url(\'' + esc(ph) + '\')"><span class="tms-badge">1 of 1 · ' + esc(s.cardId) + '</span></div>'
      + '<div class="tms-b"><div class="tms-n">' + esc(s.icon || '') + ' ' + esc(s.name) + '</div><div class="tms-id">' + esc(s.id) + '</div>'
      + '<div class="tms-m">📍 ' + esc(s.locality || '—') + (s.country ? ' · ' + esc(s.country) : '') + '</div>'
      + '<div class="tms-m">' + (s.weightG ? '⚖️ ' + esc(s.weightG) + ' g · ' : '') + '<span style="color:' + rar(s.rarity) + '">' + esc(String(s.rarity || '').replace('_', ' ')) + '</span> · ' + s.royaltyPct + '% royalties</div>'
      + (w.TMRarity && s.trueRarity ? '<div style="margin:4px 0">' + w.TMRarity.chip(s.trueRarity) + '</div>' : '') + priceLine(s) + bondLine(s.bond, 'spc:' + s.id) + btn + '</div></div>';
  }
  /* ⚡ (Ryan 2026-10-21) Energy bonded to the piece, right on the listing: how much, and the USD it adds today */
  function bondLine(b, key) { var has = b && b.tm > 0; return '<div class="tms-m" data-bond-key="' + esc(key || '') + '" style="color:#7cff9b;font-weight:700;' + (has ? '' : 'display:none') + '" title="Energy players have bonded to this specimen. Its USD value moves with the Energy price until the next sale locks it.">' + (has ? '⚡ ' + (Math.round(b.tm * 100) / 100).toLocaleString() + ' Energy bonded · ' + usd(b.todayUsd != null ? b.todayUsd : b.valueUsd) + ' today' : '') + '</div>'; }
  function renderList() {
    var body = d.getElementById('tms-body'); if (!body) return; var L = (S.list && S.list.items) || [];
    if (!L.length) { body.innerHTML = '<div class="tmm-empty">' + (S.view === 'shop' ? 'No specimens are for sale right now — new pieces from the collection are added regularly. Check back soon!' : 'No specimens have found an owner yet. The first buyer becomes the Original Discoverer of a brand-new resource.') + '</div>'; return; }
    if (S.sortBond) L = L.slice().sort(function (a, b) { return ((b.bond && b.bond.tm) || 0) - ((a.bond && a.bond.tm) || 0); });
    body.innerHTML = '<div style="text-align:right;margin:0 0 6px"><label style="font-size:12px;color:#cbd"><input type="checkbox" id="tms-sortb"' + (S.sortBond ? ' checked' : '') + '> ⚡ Most bonded first</label></div><div class="tms-grid">' + L.map(card).join('') + '</div>';
    var sb = d.getElementById('tms-sortb'); if (sb) sb.onchange = function () { S.sortBond = sb.checked; renderList(); };
    body.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { open(b.getAttribute('data-open')); }; });
  }
  function renderMy() {
    var body = d.getElementById('tms-body'), M = S.my || {}, C = M.cards || [], R = M.royalties || {};
    var h = '<div class="tms-hero" style="background:rgba(255,255,255,.03)">🪪 <b>' + C.length + '</b> specimen card' + (C.length === 1 ? '' : 's') + ' · 💰 royalties earned: <b>' + fmt(R.gold || 0) + '</b> gold' + (R.tm ? ' · <b>' + R.tm + '</b> ⚡' : '') + '</div>';
    if (!C.length) h += '<div class="tmm-empty">You don\'t own a real specimen yet. Each one ships to you and earns you royalties in the game forever.</div>';
    else h += '<div class="tms-grid">' + C.map(function (c) { var s = c.live || {}; return '<div class="tms-card"><div class="tms-ph" data-open="' + esc(c.specimenId) + '" style="background-image:url(\'' + esc(c.photo || '') + '\')"><span class="tms-badge">' + esc(c.cardId) + '</span></div>'
      + '<div class="tms-b"><div class="tms-n">' + esc(c.name) + '</div><div class="tms-id">' + esc(c.specimenId) + '</div><div class="tms-m">📍 ' + esc(c.locality || '') + '</div><div class="tms-m">Acquired ' + esc(String(c.acquiredAt || '').slice(0, 10)) + (c.priceUsd ? ' · ' + usd(c.priceUsd) : '') + '</div>'
      + (s.royalties ? '<div class="tms-m">💰 ' + fmt(s.royalties.gold) + ' gold' + (s.royalties.tm ? ' + ' + s.royalties.tm + ' ⚡' : '') + ' from ' + s.royalties.events + ' event' + (s.royalties.events === 1 ? '' : 's') + ' (⛏️ ' + s.royalties.mined + ' · 🔄 ' + s.royalties.traded + ' · 💎 ' + s.royalties.crafted + ')</div>' : '')
      + (s.status ? '<div class="tms-m">📦 ' + esc({ sold: 'Being packed for shipping', shipped: 'Shipped', delivered: 'Delivered' }[s.status] || s.status) + '</div>' : '')
      + '<a class="tms-btn alt" style="text-align:center;text-decoration:none" target="_blank" rel="noopener" href="' + regUrl(c.specimenId) + '">📜 Certificate &amp; registry page</a></div></div>'; }).join('') + '</div>';
    if ((M.bids || []).length) h += '<h4 style="margin:14px 0 6px;color:#ffd86b">🔨 Auctions you bid on</h4><div class="tms-grid">' + M.bids.map(card).join('') + '</div>';
    body.innerHTML = h;
    body.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { open(b.getAttribute('data-open')); }; });
  }

  /* ── detail dialog: gallery, facts, provenance, buy / bid / pay ── */
  function close() { var m = d.getElementById('tms-modal'); if (m) m.remove(); S.open = null; }
  function open(id) {
    css(); close(); S.open = id;
    var m = d.createElement('div'); m.id = 'tms-modal'; m.innerHTML = '<div class="tms-dlg" role="dialog" aria-modal="true"><div class="tms-top"><button class="tms-back" aria-label="Back to the shop">← Back</button><b id="tms-dtitle">🏛️ Specimen</b><button class="tms-close" aria-label="Close">✕</button></div><div id="tms-dbody">Loading…</div></div>';
    d.body.appendChild(m); m.onclick = function (e) { if (e.target === m) close(); }; m.querySelector('.tms-close').onclick = close; m.querySelector('.tms-back').onclick = close;
    api().get('/shop/specimen' + (q() ? q() + '&' : '?') + 'id=' + encodeURIComponent(id)).then(function (r) { if (S.open === id) detail(r.specimen); }).catch(function (e) { var b = d.getElementById('tms-dbody'); if (b) b.textContent = e.message || e; });
  }
  function bondBox(el, key, title) { if (!el) return; if (w.TMBonds) return w.TMBonds.box(el, key, title); var sc = d.createElement('script'); sc.src = './tm-bonds.js?v=' + (w.CFG_BUILD || '1'); sc.onload = function () { w.TMBonds && w.TMBonds.box(el, key, title); }; d.head.appendChild(sc); }
  function lightStudio(o) { if (w.TMLight) return w.TMLight.open(o); var sc = d.createElement('script'); sc.src = './tm-specimen-light.js?v=' + (w.CFG_BUILD || '1'); sc.onload = function () { w.TMLight && w.TMLight.open(o); }; sc.onerror = function () { toast('The lighting studio could not load — check your connection.', 'error'); }; d.head.appendChild(sc); }
  function detail(s) {
    var b = d.getElementById('tms-dbody'); if (!b) return;
    var P = s.photos || {}, slots = [['front', 'Front'], ['back', 'Back'], ['scale', 'With scale'], ['uv', 'Under UV'], ['extra1', 'Detail'], ['extra2', 'Detail'], ['extra3', 'Detail']].filter(function (x) { return P[x[0]]; });
    var A = s.auction || null, act = '';
    if (s.owner) act = '<div class="tms-note">🪪 This specimen belongs to <b>' + esc(s.owner.name) + '</b> (since ' + esc(String(s.owner.since || '').slice(0, 10)) + '). It is a master deposit in the game — anyone who mines it near ' + esc(s.locality || 'its locality') + ' pays the owner a ' + s.royaltyPct + '% royalty.</div>';
    else if (s.mode === 'auction' && A) {
      if (!A.ended) act = '<div style="font-size:15px;margin:6px 0"><b style="color:#7cff9b;font-size:20px">' + usd(A.top ? A.top.usd : A.startBidUsd) + '</b> ' + (A.top ? 'by ' + esc(A.top.name) + (A.top.mine ? ' (you)' : '') : 'starting bid') + ' · ' + A.bids + ' bid' + (A.bids === 1 ? '' : 's') + ' · ends in <b data-tms-left="' + esc(A.endsAt) + '">' + left(A.endsAt) + '</b></div>'
        + (A.reserveMet ? '' : '<div class="tms-note">Reserve price not met yet.</div>')
        + (me() ? '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0">$ <input id="tms-bid" type="number" min="' + A.nextMin + '" step="1" value="' + A.nextMin + '"><button class="tms-btn" id="tms-bidgo" style="margin:0">🔨 Place bid</button><span class="tms-note">Minimum ' + usd(A.nextMin) + '</span></div>' : '<div class="tms-note">Sign in to bid.</div>')
        + '<div class="tms-note">A bid is a promise to buy. If you win, you have 72 hours to pay with PayPal' + (s.shippingUsd ? ' (plus ' + usd(s.shippingUsd) + ' shipping)' : '') + '; then it goes to the next bidder. A bid in the last 5 minutes extends the auction to 5 minutes.</div>';
      else if (s.youCanPay) act = '<div style="font-size:15px;margin:6px 0">🏆 You won! Pay <b style="color:#7cff9b">' + usd(s.youCanPay) + '</b> within <b data-tms-left="' + esc(A.winner.payBy) + '">' + left(A.winner.payBy) + '</b>.</div><div id="tms-pay"></div>';
      else act = '<div class="tms-note">' + (A.winner ? 'Auction won by ' + esc(A.winner.name) + ' at ' + usd(A.winner.usd) + '.' : 'This auction has ended.') + '</div>';
    } else if (s.youCanPay != null) act = '<div style="font-size:15px;margin:6px 0"><b style="color:#7cff9b;font-size:22px">' + usd(s.priceUsd) + '</b> ' + (s.shippingUsd ? '+ ' + usd(s.shippingUsd) + ' shipping' : '· free shipping') + '</div>'
      + (me() ? '<button class="tms-btn" id="tms-buy" style="width:100%">🛒 Buy it now — ' + usd(s.youCanPay) + '</button><div id="tms-pay" style="margin-top:8px"></div>' : '<div class="tms-note">Sign in to buy.</div>')
      + '<div class="tms-note" style="margin-top:6px">Pay with PayPal or with ⚡ ARAYA Energy at today\'s USD price. Ships to: ' + esc(s.shipsTo) + '. Tapping Buy reserves it for you for 15 minutes.</div>';
    else act = '<div class="tms-note">⏳ Someone is checking out this specimen right now. If they don\'t finish within 15 minutes it\'s available again.</div>';
    b.innerHTML = '<div style="font-size:19px;font-weight:900;color:#ffd86b;padding-right:40px">' + esc(s.icon || '🏛️') + ' ' + esc(s.name) + '</div><div style="font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#cbbd9c">' + esc(s.id) + ' · card ' + esc(s.cardId) + ' · one of one</div>'
      + (slots.length ? '<img class="tms-big" id="tms-big" src="' + esc(P[slots[0][0]]) + '" alt=""><div class="tms-gal">' + slots.map(function (x, i) { return '<img src="' + esc(P[x[0]]) + '" title="' + x[1] + '" data-src="' + esc(P[x[0]]) + '" class="' + (i ? '' : 'on') + '" alt="' + x[1] + '">'; }).join('') + '</div>' : '')
      + act + (w.TMRarity && s.trueRarity ? w.TMRarity.panel(s.trueRarity) : '') + '<div id="tms-bond"></div>'
      + '<table style="margin-top:10px">' + [['Species', s.species + (s.variety ? ' (' + s.variety + ')' : '')], ['Locality', s.locality], ['Region', [s.region, s.country].filter(Boolean).join(', ')], ['Type', FORMS[s.form] || ''], ['Weight', wtText(s)], ['Size', szText(s)], ['⚡ Energy bond', s.bond && s.bond.tm > 0 ? (Math.round(s.bond.tm * 100) / 100).toLocaleString() + ' Energy · adds ' + usd(s.bond.valueUsd) + ' today' : ''],
        ['Rarity', String(s.rarity || '').replace('_', ' ')], ['Royalty to owner', s.royaltyPct + '% of every in-game mine, trade and cut'], ['In-game value per find', fmt(s.goldValue) + ' gold'], ['Royalties paid so far', s.owner ? fmt(s.royalties.gold) + ' gold' + (s.royalties.tm ? ' + ' + s.royalties.tm + ' ⚡' : '') + ' (' + s.royalties.events + ' events)' : '—']]
        .filter(function (r) { return r[1]; }).map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>'
      + (s.description ? '<p class="tms-note" style="margin-top:10px">' + esc(s.description) + '</p>' : '') + (s.provenance ? '<p class="tms-note"><b>Provenance:</b> ' + esc(s.provenance) + '</p>' : '')
      + '<div class="tms-note" style="margin-top:10px;border-top:1px solid rgba(255,255,255,.1);padding-top:8px">🪪 <b>What you get:</b> the real specimen shipped to you with its printed ID tag · a permanent one-of-one Specimen Card in your profile · the specimen becomes a new mineable resource within ~25 km of its locality — you are its Original Discoverer · '
      + s.royaltyPct + '% of every in-game sale, mine and cut of that resource, paid to you forever · titles: Prospector, Regional Discoverer, Mineral Baron (3), Mine Founder (5).</div>'
      + '<div class="tms-acts">' + (s.lat != null ? '<button class="tms-btn alt" id="tms-map">🗺️ Show the locality on the map</button>' : '') + '<a class="tms-btn alt" target="_blank" rel="noopener" href="' + regUrl(s.id) + '">📜 Registry page</a>'
      + (slots.length ? '<button class="tms-btn alt" id="tms-light">💡 Lighting studio (daylight · UV)</button>' : '') + '<button class="tms-btn alt" id="tms-back2">← Back to the shop</button></div>';
    b.querySelectorAll('.tms-gal img').forEach(function (im) { im.onclick = function () { b.querySelectorAll('.tms-gal img').forEach(function (x) { x.classList.remove('on'); }); im.classList.add('on'); d.getElementById('tms-big').src = im.getAttribute('data-src'); }; });
    var t2 = d.getElementById('tms-dtitle'); if (t2) t2.textContent = (s.icon || '🏛️') + ' ' + s.name;
    var bk2 = d.getElementById('tms-back2'); if (bk2) bk2.onclick = close;
    bondBox(d.getElementById('tms-bond'), 'spc:' + s.id, s.name);
    var lt = d.getElementById('tms-light'); if (lt) lt.onclick = function () { lightStudio({ name: s.name, species: s.species, variety: s.variety, photos: P, attributes: s.attributes || [] }); };
    var mp = d.getElementById('tms-map'); if (mp) mp.onclick = function () { close(); try { var mk = d.getElementById('tmm-close'); if (mk) mk.click(); } catch (_) {} try { if (w.tmTravel && w.tmTravel.show) w.tmTravel.show(s.lat, s.lng); } catch (_) {} };
    var bg = d.getElementById('tms-bidgo'); if (bg) bg.onclick = function () { var v = Number(d.getElementById('tms-bid').value); if (!(v > 0)) return; bg.disabled = true;
      api().post('/shop/bid', { userId: me().userId, id: s.id, usd: v }).then(function (r) { toast(r.message, 'success'); detail(r.specimen); S.list = null; }).catch(function (e) { bg.disabled = false; toast(e.message || String(e), 'error'); }); };
    var by = d.getElementById('tms-buy'); if (by) by.onclick = function () { by.disabled = true; by.textContent = 'Reserving…'; pay(s, by); };
    if (s.youCanPay && s.mode === 'auction' && A && A.ended) pay(s, null);
  }
  function pay(s, btn) {
    api().post('/shop/hold', { userId: me().userId, id: s.id }).then(function (r) {
      if (btn) btn.textContent = '🔒 Reserved for you — choose how to pay';
      var box = d.getElementById('tms-pay'); if (!box) return;
      box.innerHTML = '<div style="display:grid;gap:10px;margin-top:6px"><div style="border:1px solid rgba(255,255,255,.15);border-radius:12px;padding:10px"><b>💳 PayPal</b> <span class="tms-note">(card or PayPal balance · PayPal asks for your delivery address)</span><div id="tms-pp" style="margin-top:6px"></div></div>'
        + '<div style="border:1px solid rgba(255,216,107,.35);border-radius:12px;padding:10px"><b>⚡ ARAYA Energy</b> <span class="tms-note" id="tms-eq">checking today\'s Energy price…</span><div id="tms-ef" style="margin-top:6px"></div></div></div>';
      if (w.TMPay) w.TMPay.mount(d.getElementById('tms-pp'), ['specimen'], { ref: s.id, price: { usd: r.due, label: r.label }, physical: true, collectShipping: true, noChips: true, onSuccess: function (x) { if (x && x.ok) done(x); } });
      else d.getElementById('tms-pp').textContent = 'PayPal is not available right now.';
      energyForm(s, r.due);
    }).catch(function (e) { if (btn) { btn.disabled = false; btn.textContent = '🛒 Buy it now'; } toast(e.message || String(e), 'error'); });
  }
  function done(x) { toast(x.message || 'Specimen purchased!', 'success'); S.list = null; S.my = null; setTimeout(function () { close(); S.view = 'my'; draw(true); }, 2500); try { g()._syncPlayer(); } catch (_) {} }
  /** pay from the in-game Energy balance at the live USD price of Energy (same dollar amount as PayPal) */
  function energyForm(s, dueUsd) {
    var eq = d.getElementById('tms-eq'), ef = d.getElementById('tms-ef'), p = me(); if (!ef || !p) return;
    api().get('/shop/quote' + q() + '&id=' + encodeURIComponent(s.id)).then(function (Q) {
      if (!Q.tm) { eq.textContent = 'the Energy price is unavailable right now — use PayPal or try again shortly.'; return; }
      var bal = Number(p.arayaEnergyBalance) || 0, enough = bal >= Q.tm;
      eq.innerHTML = usd(Q.usd) + ' = <b style="color:#ffd86b">⚡' + Number(Q.tm).toLocaleString() + '</b> at $' + Q.usdPerTm + ' per Energy right now · you have ⚡' + Math.floor(bal).toLocaleString();
      var f = function (k, ph, wide) { return '<input data-sh="' + k + '" placeholder="' + ph + '" style="width:' + (wide ? '100%' : '48%') + ';margin:2px 0;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:#151220;color:#fff">'; };
      ef.innerHTML = enough ? '<div class="tms-note">Delivery address for the real specimen:</div>' + f('name', 'Full name', 1) + f('line1', 'Street address', 1) + f('line2', 'Apt / suite (optional)', 1) + f('city', 'City') + ' ' + f('state', 'State / province') + f('postal', 'Postal code') + ' ' + f('country', 'Country') + f('email', 'Email for shipping updates (optional)', 1)
        + '<button class="tms-btn" id="tms-epay" style="width:100%;margin-top:6px;background:#8a6a14">⚡ Pay ' + Number(Q.tm).toLocaleString() + ' Energy</button>'
        : '<div class="tms-note">Not enough Energy — top up in the Wallet, or pay with PayPal.</div>';
      var bt = d.getElementById('tms-epay'); if (!bt) return;
      bt.onclick = function () {
        var sh = {}; ef.querySelectorAll('[data-sh]').forEach(function (x) { sh[x.getAttribute('data-sh')] = x.value.trim(); });
        if (!sh.name || !sh.line1 || !sh.city || !sh.postal || !sh.country) { toast('Enter your full delivery address.', 'error'); return; }
        if (!confirm('Pay ⚡' + Number(Q.tm).toLocaleString() + ' Energy (' + usd(Q.usd) + ') for ' + s.name + '? It will be shipped to ' + sh.name + ', ' + sh.line1 + ', ' + sh.city + '.')) return;
        bt.disabled = true; bt.textContent = 'Paying…';
        var em = sh.email; delete sh.email;
        api().post('/shop/pay-energy', { userId: p.userId, id: s.id, shipping: sh, email: em, quoteTm: Q.tm }).then(function (x) { try { p.arayaEnergyBalance = x.arayaEnergyBalance; } catch (_) {} done(x); })
          .catch(function (e) { bt.disabled = false; bt.textContent = '⚡ Pay Energy'; toast(e.message || String(e), 'error'); if (/price moved/i.test(e.message || '')) energyForm(s, dueUsd); });
      };
    }).catch(function () { eq.textContent = 'could not get the Energy price.'; });
  }

  w.TMShop = { mount: mount, open: open, view: function (v) { S.view = v; if (d.getElementById('tms-root')) draw(true); }, refresh: function () { draw(true); } };
})(window, document);
