/* ─────────────────────────────────────────────────────────────────────────────
   🗂️ Player collections (Ryan 2026-10-21): click any player → browse what they've collected.
     TMCollection.open(userId)        — a player's Specimen Cards, display cabinet, rare specimens, cut gems,
                                         rough stones and jewelry (public, read-only). Server: GET /social/collection/:id
     TMCollection.renderCards(el)     — 🪪 every Specimen Card that has a holder, searchable; tap a holder → their
                                         profile / collection. Server: GET /shop/cards
     💰 Your own collection also has (Ryan 2026-11-04):
       🧾 Orders & payments — every real piece you bought (vendor shops, card trades, Merlin's shop): what you paid, what the
                              game holds in escrow for you, tracking, and the button to confirm delivery
       💰 Vendor sales      — (vendors only) every sale: 50% of the item + shipping paid at once, 50% held in escrow until the
                              buyer confirms delivery, then released automatically. Server: GET /vendors/ledger
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMCollection) return;
  var cfg = w.RUNTIME_CONFIG || {}, API = cfg.GAME_API || ((cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api');
  function g() { return w.cfgGame || null; }
  function get(path) {
    var a = g() && g()._api; if (a && a.get) return a.get(path);
    return fetch(API + path, { headers: { apikey: cfg.SUPABASE_ANON_KEY || '' } }).then(function (r) { return r.json(); }).then(function (j) { if (j.ok === false) throw new Error(j.error || 'failed'); return j; });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return (Number(n) || 0).toLocaleString(); }
  var CSS = '#tmc-modal{position:fixed;inset:0;z-index:100060;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom))}'
    + '#tmc-modal .tmc-d{background:linear-gradient(160deg,#1d1730,#0f0c18);border:1px solid rgba(255,216,107,.35);border-radius:16px;width:min(980px,100%);max-height:100%;display:flex;flex-direction:column;color:#eee;overflow:hidden}'
    + '.tmc-top{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.1);position:sticky;top:0;background:#1a1528}.tmc-top b{flex:1;color:#ffd86b;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '.tmc-x{min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#fff;font-size:18px;cursor:pointer}'
    + '.tmc-tabs{display:flex;gap:6px;overflow-x:auto;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,.08)}.tmc-tabs button{flex:none;min-height:40px;padding:6px 12px;border-radius:20px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.05);color:#ddd;cursor:pointer;font-size:13px}.tmc-tabs button.on{background:#ffd86b;color:#1a1200;border-color:#ffd86b;font-weight:800}'
    + '.tmc-b{overflow:auto;padding:12px;-webkit-overflow-scrolling:touch}.tmc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}'
    + '.tmc-c{border:1px solid rgba(255,255,255,.12);border-radius:12px;background:rgba(255,255,255,.04);overflow:hidden}.tmc-ph{height:130px;background:#0b0912 center/cover no-repeat;display:flex;align-items:center;justify-content:center;font-size:42px}'
    + '.tmc-i{padding:8px 10px;font-size:12px;line-height:1.45}.tmc-i b{display:block;font-size:13px;color:#fff}.tmc-m{color:#aaa}.tmc-v{color:#ffd86b;font-weight:800}.tmc-e{text-align:center;color:#888;padding:28px}'
    + '.tmc-who{color:#7cff9b;cursor:pointer;text-decoration:underline}.tmc-sum{font-size:12.5px;color:#ccc;margin:0 0 10px}.tmc-q{width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid rgba(255,216,107,.35);background:#151220;color:#fff;margin-bottom:10px}';
  function css() { if (d.getElementById('tmc-css')) return; var s = d.createElement('style'); s.id = 'tmc-css'; s.textContent = CSS; d.head.appendChild(s); }
  function close() { var m = d.getElementById('tmc-modal'); if (m) m.remove(); }
  function profile(uid) { close(); try { g()._showSocialProfile(uid); } catch (_) {} }
  function me() { try { return g().getPlayer(); } catch (_) { return null; } }
  function toast(m, t) { try { g()._toast(m, t); } catch (_) { alert(m); } }
  function post(path, body) { var p = me(); return g()._api.post(path, Object.assign({ userId: p && p.userId }, body)); }

  /* ── 💰 money views (own collection only) ── */
  var MCSS = '.tmc-tot{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:0 0 12px}.tmc-tot div{padding:10px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);font-size:11.5px;color:#aaa}.tmc-tot b{display:block;font-size:17px;color:#ffd86b}.tmc-tot .held b{color:#ffb84d}.tmc-tot .ok b{color:#7cff9b}'
    + '.tmc-tx{border:1px solid rgba(255,255,255,.12);border-radius:12px;background:rgba(255,255,255,.04);margin:0 0 8px}.tmc-tx summary{display:flex;gap:10px;align-items:center;padding:8px 10px;cursor:pointer;list-style:none}.tmc-tx summary::-webkit-details-marker{display:none}'
    + '.tmc-tx .im{width:48px;height:48px;border-radius:8px;background:#0b0912 center/cover no-repeat;flex:none;display:flex;align-items:center;justify-content:center;font-size:24px}.tmc-tx .t{flex:1;min-width:0;font-size:12px;color:#bbb}.tmc-tx .t b{display:block;color:#fff;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.tmc-tx .amt{text-align:right;font-size:12px;white-space:nowrap}.tmc-pill{display:inline-block;font-size:11px;padding:2px 8px;border-radius:10px;background:rgba(255,255,255,.08);margin-top:2px}.tmc-pill.held{background:rgba(255,184,77,.18);color:#ffcf7a}.tmc-pill.ok{background:rgba(124,255,155,.15);color:#7cff9b}.tmc-pill.bad{background:rgba(255,90,90,.15);color:#ff9d9d}'
    + '.tmc-dt{padding:4px 12px 12px;font-size:12.5px;color:#ccc}.tmc-dt table{width:100%;border-collapse:collapse;margin:4px 0 8px}.tmc-dt td{padding:4px 2px;border-bottom:1px solid rgba(255,255,255,.06)}.tmc-dt td:last-child{text-align:right;font-variant-numeric:tabular-nums}.tmc-dt .lg{font-size:11.5px;color:#999;margin:2px 0}'
    + '.tmc-act{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.tmc-act input{flex:1;min-width:160px;padding:9px;border-radius:8px;border:1px solid rgba(255,255,255,.22);background:#151220;color:#fff}.tmc-act button{min-height:40px;padding:6px 12px;border-radius:10px;border:1px solid #ffd86b;background:rgba(255,216,107,.12);color:#ffd86b;font-weight:700;cursor:pointer}';
  function tm(n) { return '⚡' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString(); }
  function usd(n) { return '$' + (Number(n) || 0).toFixed(2); }
  function when(t) { if (!t) return ''; var x = new Date(t); return isNaN(x) ? '' : x.toLocaleDateString() + ' ' + x.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  var VST = { sold: 'paid — to ship', pending_paypal: 'PayPal to confirm', shipped: '📦 shipped', received: '📬 delivered', done: '✅ delivered', refunded: '↩️ refunded', funded: 'paid — to ship', disputed: '⚖️ admin deciding', cancelled: 'cancelled', released: '💸 paid by the admin' };
  function pill(x) { var E = x.escrow; if (x.direct) return '<span class="tmc-pill">💳 paid by PayPal</span>'; if (!E) return '<span class="tmc-pill">' + esc(VST[x.status] || x.status) + '</span>';
    return E.status === 'held' ? '<span class="tmc-pill held">🔒 ' + tm(E.heldTm) + ' in escrow</span>' : E.status === 'released' ? '<span class="tmc-pill ok">✅ escrow released</span>' : '<span class="tmc-pill bad">↩️ refunded</span>'; }
  function txRow(x, role, price) {
    var E = x.escrow, card = x.type === 'card', other = role === 'seller' ? (card ? x.buyer : x.buyer) : (card ? x.seller : null), id = esc(x.id), ph = x.photo;
    var head = '<summary><span class="im"' + (ph ? ' style="background-image:url(\'' + esc(ph) + '\')"' : '') + '>' + (ph ? '' : card ? '🪪' : '🪨') + '</span><span class="t"><b>' + esc(x.title || (x.card && x.card.name) || 'Piece') + '</b>'
      + (role === 'seller' ? 'to ' + esc((other && other.name) || 'buyer') : card ? 'from ' + esc((x.seller && x.seller.name) || 'player') + ' (card trade)' : '🏪 ' + esc(x.shopName || 'vendor')) + ' · ' + esc(VST[x.status] || x.status) + ' · ' + esc(when(x.soldAt || x.at).split(' ')[0]) + '</span>'
      + '<span class="amt">' + (E ? '<b style="color:#ffd86b">' + tm(E.grossTm) + '</b>' : x.payment && x.payment.usd ? '<b style="color:#ffd86b">' + usd(x.payment.usd) + '</b>' : x.payment && x.payment.amount ? '<b style="color:#ffd86b">' + (x.payment.method === 'gold' ? fmt(x.payment.amount) + ' gold' : tm(x.payment.amount)) + '</b>' : '') + '<br>' + pill(x) + '</span></summary>';
    var rows = [];
    if (E) {
      rows.push(['Buyer paid', tm(E.grossTm) + (E.usdAtSale ? ' <span class="tmc-m">(≈' + usd(E.usdAtSale) + ' then)</span>' : '')]);
      rows.push(['· item', tm(E.itemTm + (E.cutTm || 0))]); rows.push(['· shipping', tm(E.shipTm)]);
      if (E.cutTm) rows.push(['🔒 5% to the stability reserve', '−' + tm(E.cutTm)]);
      rows.push([(role === 'seller' ? 'Paid to you' : 'Paid to the seller') + ' at the sale (50% of the item + all shipping)', tm(E.paidNowTm)]);
      rows.push(['Held in escrow until delivery', E.status === 'held' ? '<b style="color:#ffcf7a">' + tm(E.heldTm) + '</b>' : tm(E.heldTm)]);
      if (E.releasedTm) rows.push(['✅ Released ' + (role === 'seller' ? 'to you' : 'to the seller') + (E.releasedAt ? ' · ' + esc(when(E.releasedAt)) : ''), tm(E.releasedTm)]);
      if (E.refundedTm) rows.push(['↩️ Refunded to the buyer', tm(E.refundedTm)]);
      if (role === 'seller') rows.push(['<b>You ' + (E.status === 'held' ? 'have so far' : 'received') + '</b>', '<b>' + tm(E.status === 'refunded' ? 0 : E.paidNowTm + (E.releasedTm || 0)) + '</b>' + (price ? ' <span class="tmc-m">≈' + usd((E.status === 'refunded' ? 0 : E.paidNowTm + (E.releasedTm || 0)) * price) + ' now</span>' : '')]);
    } else if (x.direct) rows.push(['Paid', usd(x.payment.usd) + ' directly to the vendor\'s PayPal (not held by the game)']);
    else if (x.payment && x.payment.amount) rows.push(['Paid', x.payment.method === 'gold' ? fmt(x.payment.amount) + ' gold' : tm(x.payment.amount)]);
    var dates = [['Sold', x.soldAt || x.createdAt], ['Shipped', x.shippedAt || (x.ship && x.ship.at)], ['Delivered', x.receivedAt || (E && E.releasedAt)]].filter(function (r) { return r[1]; }).map(function (r) { return r[0] + ' ' + esc(when(r[1])); }).join(' · ');
    var trk = x.trackingNo ? (x.carrier ? esc(x.carrier) + ' ' : '') + esc(x.trackingNo) : x.ship && x.ship.tracking ? (x.ship.carrier ? esc(x.ship.carrier) + ' ' : '') + esc(x.ship.tracking) : x.ship && x.ship.inPerson ? 'handed over in person' : '';
    var lg = (E && E.log && E.log.length ? E.log : x.history || []).slice(-6).map(function (h) { return '<div class="lg">' + esc(when(h.at)) + ' — ' + esc(h.what) + '</div>'; }).join('');
    var act = '';
    var open = E && E.status === 'held';
    if (role === 'buyer' && !card && (x.status === 'sold' || x.status === 'shipped') && x.kind === 'real') act += '<input data-pin="' + id + '" inputmode="numeric" maxlength="11" placeholder="9-digit PIN from the specimen tag"><button data-rcv="' + id + '">📬 It arrived — confirm delivery</button>';
    if (role === 'buyer' && card && (x.status === 'shipped' || x.status === 'funded')) act += '<input data-code="' + id + '" inputmode="numeric" maxlength="11" placeholder="9-digit code from the back of the card"><button data-crcv="' + id + '">✅ I have it — release the escrow</button>';
    if (open && !(E.ask) && (role === 'buyer' || x.status === 'shipped')) act += '<input data-why="' + id + '" maxlength="400" placeholder="' + (role === 'buyer' ? 'Problem? (never arrived, not as described…)' : 'Buyer never confirms? (after 21 days)') + '"><button data-ask="' + id + '" data-card="' + (card ? 1 : 0) + '">⚖️ Ask the admin</button>';
    if (E && E.ask) act += '<div class="tmc-m">⚖️ ' + (E.ask.by === 'buyer' ? 'The buyer' : 'The vendor') + ' asked the admin on ' + esc(when(E.ask.at)) + ' — the held half stays in escrow until it is decided.</div>';
    return '<details class="tmc-tx">' + head + '<div class="tmc-dt"><table>' + rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</table>'
      + (dates ? '<div class="tmc-m">' + dates + '</div>' : '') + (trk ? '<div class="tmc-m">Tracking: ' + trk + '</div>' : '') + (x.buyer && x.buyer.shipTo && role === 'seller' ? '<div class="tmc-m">Ship to: ' + esc(x.buyer.shipTo) + ' (full address in My vendor shop)</div>' : '')
      + (x.cardId ? '<div class="tmc-m">Specimen Card ' + esc(x.cardId) + '</div>' : '') + (lg ? '<div style="margin-top:6px">' + lg + '</div>' : '') + (act ? '<div class="tmc-act">' + act + '</div>' : '') + '</div></details>';
  }
  function bindMoney(body, again) {
    function q(sel) { return body.querySelector(sel); }
    body.querySelectorAll('[data-rcv]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-rcv'), pin = (q('[data-pin="' + id + '"]') || {}).value; if (!pin) { toast('Enter the 9-digit PIN from the tag.', 'error'); return; } b.disabled = true;
      post('/vendors/receive', { id: id, pin: pin }).then(function (x) { toast(x.message, 'success'); again(); }).catch(function (e) { b.disabled = false; toast(e.message, 'error'); }); }; });
    body.querySelectorAll('[data-crcv]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-crcv'), code = (q('[data-code="' + id + '"]') || {}).value; if (!code) { toast('Enter the 9-digit code from the card.', 'error'); return; } b.disabled = true;
      post('/escrow/receive', { id: id, code: code }).then(function (x) { toast(x.message, 'success'); again(); }).catch(function (e) { b.disabled = false; toast(e.message, 'error'); }); }; });
    body.querySelectorAll('[data-ask]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-ask'), why = (q('[data-why="' + id + '"]') || {}).value; b.disabled = true;
      post(b.getAttribute('data-card') === '1' ? '/escrow/dispute' : '/vendors/escrow/ask', { id: id, why: why }).then(function (x) { toast(x.message, 'success'); again(); }).catch(function (e) { b.disabled = false; toast(e.message, 'error'); }); }; });
  }
  function moneyHtml(cur, M, shop) {
    var T = M.totals || {}, price = M.price || 0, h = '';
    if (cur === 'vsales') {
      h = '<div class="tmc-sum">💰 <b>' + esc(M.shopName || 'Your shop') + '</b> — when a buyer pays in ARAYA Energy you get <b>50% of the item price + all of the shipping at once</b>. The other 50% is held in escrow and paid to you automatically the moment the buyer confirms delivery with the 9-digit PIN. PayPal sales go straight to your PayPal.</div>'
        + '<div class="tmc-tot"><div class="held"><b>' + tm(T.heldTm) + '</b>held in escrow' + (price ? ' ≈ ' + usd(T.heldTm * price) : '') + ' · ' + (T.openCount || 0) + ' open</div><div class="ok"><b>' + tm(T.paidNowTm) + '</b>paid at sale (½ + shipping)</div><div class="ok"><b>' + tm(T.releasedTm) + '</b>released on delivery</div><div><b>' + tm(T.shipTm) + '</b>shipping collected</div>'
        + (T.refundedTm ? '<div><b>' + tm(T.refundedTm) + '</b>refunded to buyers</div>' : '') + (T.owedTm ? '<div style="border-color:#ff9d9d"><b style="color:#ff9d9d">' + tm(T.owedTm) + '</b>owed (taken from your next payouts)</div>' : '') + '</div>'
        + (M.sales.length ? M.sales.map(function (x) { return txRow(x, 'seller', price); }).join('') : '<div class="tmc-e">No sales yet. List pieces in 🏪 My vendor shop.</div>');
    } else {
      h = '<div class="tmc-sum">🧾 Everything you bought with real pieces behind it. When you pay in ARAYA Energy, the seller gets half (+ shipping) to send it and the game holds the other half until <b>you</b> confirm delivery with the code on the piece\'s tag or ID card' + (T.buyerHeldTm ? ' — right now <b style="color:#ffcf7a">' + tm(T.buyerHeldTm) + '</b> is held for your orders' : '') + '.</div>'
        + (M.orders.length ? M.orders.map(function (x) { return txRow(x, 'buyer', price); }).join('') : '')
        + (shop && shop.length ? '<div class="tmc-sum" style="margin-top:12px">🏛️ <b>From Merlin\'s Mineral Shop</b></div>' + shop.map(function (c) { var L = c.live || {}; return '<details class="tmc-tx"><summary><span class="im"' + (c.photo ? ' style="background-image:url(\'' + esc(c.photo) + '\')"' : '') + '>' + (c.photo ? '' : '🏛️') + '</span><span class="t"><b>' + esc(c.name || L.name || 'Specimen') + '</b>Merlin\'s shop · ' + esc(when(L.soldAt || c.acquiredAt).split(' ')[0]) + '</span><span class="amt">' + (L.soldUsd ? '<b style="color:#ffd86b">' + usd(L.soldUsd) + '</b>' : '') + '<br><span class="tmc-pill ok">' + esc(L.status === 'sold' ? 'yours' : L.status || 'yours') + '</span></span></summary><div class="tmc-dt"><div class="tmc-m">Card ' + esc(c.cardId || '') + ' · paid to the game\'s own shop (no escrow needed)</div></div></details>'; }).join('') : '')
        + (!M.orders.length && !(shop && shop.length) ? '<div class="tmc-e">No orders yet. Visit the 🎪 festival or the vendor shops.</div>' : '');
    }
    return h;
  }
  function card(ph, icon, title, lines, value) {
    return '<div class="tmc-c"><div class="tmc-ph"' + (ph ? ' style="background-image:url(\'' + esc(ph) + '\')"' : '') + '>' + (ph ? '' : icon) + '</div><div class="tmc-i"><b>' + esc(title) + '</b>' + lines.filter(Boolean).map(function (l) { return '<div class="tmc-m">' + l + '</div>'; }).join('') + (value ? '<div class="tmc-v">' + value + '</div>' : '') + '</div></div>';
  }
  function regUrl(id) { return './specimen.html?id=' + encodeURIComponent(id); }
  var TABS = [['cards', '🪪 Specimen Cards'], ['cabinet', '🗄️ Cabinet'], ['specimens', '🪨 Specimens'], ['cut', '💎 Cut gems'], ['rough', '⛏️ Rough'], ['jewelry', '💍 Jewelry']];
  function open(uid, tab) {
    css(); close(); if (!d.getElementById('tmc-mcss')) { var ms = d.createElement('style'); ms.id = 'tmc-mcss'; ms.textContent = MCSS; d.head.appendChild(ms); }
    var self = me() && me().userId === uid, M = null, SH = null;
    var m = d.createElement('div'); m.id = 'tmc-modal';
    m.innerHTML = '<div class="tmc-d" role="dialog" aria-modal="true"><div class="tmc-top"><b>🗂️ Collection</b><button class="tmc-x" data-x>✕</button></div><div class="tmc-tabs"></div><div class="tmc-b"><div class="tmc-e">Loading…</div></div></div>';
    d.body.appendChild(m); m.onclick = function (e) { if (e.target === m || e.target.hasAttribute('data-x')) close(); };
    var money = function () { return self ? Promise.all([get('/vendors/ledger?userId=' + encodeURIComponent(uid)).catch(function () { return null; }), get('/shop/my?userId=' + encodeURIComponent(uid)).catch(function () { return null; })]).then(function (r) { M = r[0]; SH = r[1] ? (r[1].cards || []).filter(function (c) { return c.live && c.live.yours; }) : null; }) : Promise.resolve(); };
    Promise.all([get('/social/collection/' + encodeURIComponent(uid)), money()]).then(function (rr) { var C = rr[0];
      var MT = M ? [['orders', '🧾 Orders & payments']].concat(M.vendor ? [['vsales', '💰 Vendor sales']] : []) : [];
      if (M) { C.counts.orders = (M.orders || []).length + (SH || []).length; C.counts.vsales = (M.sales || []).length; }
      if (tab === 'money') tab = M ? (M.vendor ? 'vsales' : 'orders') : null;
      var cur = tab || (C.counts.cards ? 'cards' : C.counts.cabinet ? 'cabinet' : C.counts.cut ? 'cut' : C.counts.specimens ? 'specimens' : C.counts.jewelry ? 'jewelry' : 'rough');
      m.querySelector('.tmc-top b').innerHTML = '🗂️ ' + esc(C.displayName) + '\'s collection';
      var tabs = m.querySelector('.tmc-tabs'), body = m.querySelector('.tmc-b');
      function draw() {
        tabs.innerHTML = MT.concat(TABS).map(function (t) { return '<button data-t="' + t[0] + '" class="' + (t[0] === cur ? 'on' : '') + '">' + t[1] + ' (' + (C.counts[t[0]] || 0) + ')</button>'; }).join('');
        tabs.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { cur = b.getAttribute('data-t'); draw(); }; });
        if (cur === 'orders' || cur === 'vsales') { body.innerHTML = moneyHtml(cur, M, SH); bindMoney(body, function () { money().then(function () { if (M) { C.counts.orders = (M.orders || []).length + (SH || []).length; C.counts.vsales = (M.sales || []).length; } draw(); }); }); return; }
        var V = C.value || {}, Hh = C.history || [];
        var spark = (function () { if (Hh.length < 2) return ''; var vals = Hh.map(function (h) { return (h.realUsd || 0) + (h.gameUsd || 0); }), lo = Math.min.apply(0, vals), hi = Math.max.apply(0, vals); if (hi === lo) hi = lo + 1;
          var pts = vals.map(function (v, i) { return (i / (vals.length - 1) * 240).toFixed(1) + ',' + (36 - (v - lo) / (hi - lo) * 32).toFixed(1); }).join(' ');
          return '<svg viewBox="0 0 240 40" style="width:240px;height:40px;vertical-align:middle"><polyline points="' + pts + '" fill="none" stroke="#7cff9b" stroke-width="2"/></svg><span class="tmc-m"> ' + esc(Hh[0].d) + ' → today</span>'; })();
        var money = function (n) { return '$' + (Number(n) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
        var head = '<div class="tmc-sum" style="font-size:14px"><b style="color:#7cff9b;font-size:18px">' + money(V.totalUsd) + '</b> total collection value · real Specimen Cards ' + money(V.realUsd) + (V.bondUsd ? ' (incl. ⚡ bonds ' + money(V.bondUsd) + ')' : '') + ' · in-game pieces ' + fmt(V.goldAll) + ' gold ≈ ' + money(V.gameUsd) + (V.energyUsd ? ' <span class="tmc-m">(at ⚡' + V.energyUsd + ' and ' + V.goldPerTm + ' gold per ⚡)</span>' : '') + '<div style="margin-top:4px">' + spark + '</div></div>';
        var sum = head + '<div class="tmc-sum">Collection value: 💎 ' + fmt(C.value.cut) + ' · 🪨 ' + fmt(C.value.specimens) + ' · 💍 ' + fmt(C.value.jewelry) + ' gold' + (C.royalties && (C.royalties.gold || C.royalties.tm) ? ' · Specimen Card royalties earned: ' + fmt(C.royalties.gold) + ' gold' + (C.royalties.tm ? ' + ⚡' + C.royalties.tm : '') : '')
          + ' · <span class="tmc-who" data-prof>View profile</span></div>', h = '';
        if (cur === 'cards') h = C.cards.map(function (c) { return '<a href="' + regUrl(c.specimenId) + '" target="_blank" rel="noopener" style="text-decoration:none;color:inherit">' + card(c.photo, '🪪', c.name, [esc(c.species || ''), esc([c.locality, c.region, c.country].filter(Boolean).join(', ')), 'Card ' + esc(c.cardId || ''), c.royaltyPct ? 'Earns ' + c.royaltyPct + '% royalties' : '', c.bond ? '<span style="color:#7cff9b">⚡ ' + c.bond.tm + ' Energy bonded · ' + money(c.bond.valueUsd) + (c.bond.lockedUsd ? ' (🔒 ' + money(c.bond.lockedUsd) + ' locked)' : '') + '</span>' : ''], '') + '</a>'; }).join('');
        else if (cur === 'cabinet') h = C.cabinet.map(function (x) { return card(x.photo || null, x.icon || '✨', x.name || 'Piece', [esc(x.kind || ''), x.quality ? 'Grade ' + esc(x.quality) : '', x.appeal ? '✨ appeal ' + x.appeal : ''], x.goldValue ? fmt(x.goldValue) + ' gold' : ''); }).join('');
        else if (cur === 'specimens') h = C.specimens.map(function (x) { return card(null, x.icon, x.name, ['<span style="color:' + esc(x.color) + '">' + esc(x.rarity) + '</span>'], fmt(x.goldValue) + ' gold'); }).join('');
        else if (cur === 'cut') h = C.cut.map(function (x) { return card(null, '💎', x.name, [x.carats ? x.carats + ' ct' : '', x.quality ? '<span style="color:' + esc(x.color) + '">' + esc(x.quality) + '</span>' : '', x.design ? esc(x.design) : '', x.enchant ? '✨ ' + esc(x.enchant) : ''], fmt(x.goldValue) + ' gold'); }).join('');
        else if (cur === 'rough') h = C.rough.map(function (x) { return card(null, x.icon, 'Rough ' + x.name, [x.carats ? x.carats + ' ct' : '', x.quality ? esc(x.quality) : ''], x.goldValue ? fmt(x.goldValue) + ' gold' : ''); }).join('');
        else if (cur === 'jewelry') h = C.jewelry.map(function (x) { return card(null, x.icon, x.name, [x.metal ? esc(x.metal) : '', x.stones ? x.stones + ' stone' + (x.stones > 1 ? 's' : '') : '', x.equipped ? 'worn' : '', x.enchant ? '✨ ' + esc(x.enchant) : ''], fmt(x.goldValue) + ' gold'); }).join('');
        body.innerHTML = sum + (h ? '<div class="tmc-grid">' + h + '</div>' : '<div class="tmc-e">Nothing here yet.</div>') + ((C.counts[cur] || 0) > 120 ? '<div class="tmc-e">Showing the 120 most valuable.</div>' : '');
        var pf = body.querySelector('[data-prof]'); if (pf) pf.onclick = function () { profile(uid); };
      }
      draw();
    }).catch(function (e) { m.querySelector('.tmc-b').innerHTML = '<div class="tmc-e">' + esc(e.message || e) + '</div>'; });
  }
  /** 🪪 all held Specimen Cards — into any container (Merlin's shop tab) */
  function renderCards(el) {
    css(); el.innerHTML = '<div class="tmc-e">Loading every Specimen Card…</div>';
    get('/shop/cards').then(function (R) {
      var L = R.cards || [];
      el.innerHTML = '<div class="tmc-sum"><b style="color:#ffd86b">🪪 Every Specimen Card in the realm</b> — ' + R.total + ' card' + (R.total === 1 ? '' : 's') + ' held by ' + R.holders + ' collector' + (R.holders === 1 ? '' : 's') + '. Tap a holder to see their profile and collection.</div>'
        + '<input class="tmc-q" placeholder="Search name, species, place, holder…"><div class="tmc-grid"></div>';
      var grid = el.querySelector('.tmc-grid'), q = el.querySelector('.tmc-q');
      function draw() { var t = q.value.toLowerCase(), F = L.filter(function (c) { return !t || [c.name, c.species, c.locality, c.region, c.country, c.holder.name, c.cardId].join(' ').toLowerCase().indexOf(t) >= 0; });
        grid.innerHTML = F.map(function (c) { return '<div>' + card(c.photo, '🪪', c.name, [esc(c.species || ''), esc([c.locality, c.region, c.country].filter(Boolean).join(', ')),
          'Held by <span class="tmc-who" data-u="' + esc(c.holder.id) + '">' + esc(c.holder.name) + '</span> <span data-col="' + esc(c.holder.id) + '" class="tmc-who" title="Browse collection">🗂️</span>',
          c.royalties.events ? 'Royalties paid: ' + fmt(c.royalties.gold) + ' gold' + (c.royalties.tm ? ' + ⚡' + c.royalties.tm : '') : '', '<a href="' + regUrl(c.id) + '" target="_blank" rel="noopener" style="color:#8cf">📜 Registry page</a>'], '') + '</div>'; }).join('') || '<div class="tmc-e">No cards match.</div>';
        grid.querySelectorAll('[data-u]').forEach(function (a) { a.onclick = function () { profile(a.getAttribute('data-u')); }; });
        grid.querySelectorAll('[data-col]').forEach(function (a) { a.onclick = function () { open(a.getAttribute('data-col'), 'cards'); }; }); }
      q.oninput = draw; draw();
    }).catch(function (e) { el.innerHTML = '<div class="tmc-e">' + esc(e.message || e) + '</div>'; });
  }
  /** load-on-demand helper for other scripts: TMCollectionLoad().then(C => C.open(id)) */
  w.TMCollection = { open: open, renderCards: renderCards };
})(window, document);
