/* 🏛️ Admin → Mineral Shop (Ryan 2026-10-20): list real specimens from the collection in Merlin's Mineral & Gem Shop.
   Create / edit listings (buy-it-now or auction), upload front / back / scale / UV photos (resized in the browser),
   go live, see buyers + PayPal shipping addresses, mark shipped with tracking, print the black-and-white ID tags.
   Server: game-api mineralshop.js — GET /admin/shop, POST /admin/shop/save|status|photo|delete|next-bidder|mark-paid */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {}, GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  var S = { list: [], edit: null, sel: {}, queue: {}, lastForm: '' };
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function usd(n) { return n ? '$' + Number(n).toFixed(2) : '—'; }
  function when(s) { try { return s ? new Date(s).toLocaleString() : '—'; } catch (_) { return s; } }
  function toast(m, t) { try { w.toast ? w.toast(m, t) : alert(m); } catch (_) {} }
  async function ga(path, body) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session; if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, h = { apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token, 'Content-Type': 'application/json' };
    var r = body ? await fetch(GA + path, { method: 'POST', headers: h, body: JSON.stringify(Object.assign({ userId: uid }, body)) })
      : await fetch(GA + path + (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent(uid), { headers: h });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  var SLOTS = [['front', 'Front *'], ['back', 'Back'], ['scale', 'With scale'], ['uv', 'Under UV'], ['extra1', 'Extra 1'], ['extra2', 'Extra 2'], ['extra3', 'Extra 3']];
  var FIELDS = [
    ['name', 'Name *', 'text', 'Lake Superior Agate'], ['species', 'Species', 'text', 'Agate (chalcedony)'], ['variety', 'Variety', 'text', 'fortification'],
    ['locality', 'Locality', 'text', 'Duluth, St. Louis County, Minnesota'], ['region', 'State / region', 'text', 'Minnesota'], ['regionCode', 'Region code for the ID (2–3 letters)', 'text', 'MN'],
    ['country', 'Country (2 letters)', 'text', 'US'], ['code', 'Species code for the ID (2–4 letters)', 'text', 'LSA'],
    ['lat', 'Locality latitude *', 'number', '46.79'], ['lng', 'Locality longitude *', 'number', '-92.10'], ['radiusDeg', 'Spawn radius (degrees, 0.25 ≈ 25 km)', 'number', '0.25'],
    ['priceUsd', 'Buy-it-now price (USD)', 'number', '149.99'], ['shippingUsd', 'Shipping (USD, 0 = free)', 'number', '0'], ['shipsTo', 'Ships to', 'text', 'United States (ask about international)'],
    ['startBidUsd', 'Auction: starting bid (USD)', 'number', '50'], ['reserveUsd', 'Auction: reserve (optional)', 'number', ''], ['minIncUsd', 'Auction: min increment (optional)', 'number', ''], ['endsAt', 'Auction: ends at', 'datetime-local', ''],
    ['royaltyPct', 'Owner royalty % (0–100, can be changed any time)', 'number', '5'], ['goldValue', 'In-game value per find (gold, blank = auto)', 'number', ''], ['icon', 'Icon (emoji)', 'text', '🪨']
  ];
  function inject() {
    var tabs = d.querySelector('.adm-tabs'); if (!tabs || $('tab-mshop') || !$('tab-overview')) return !!$('tab-mshop');
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'mshop'; b.textContent = '🏛️ Mineral Shop';
    (tabs.querySelector('[data-tab="gborders"]') || tabs.querySelector('[data-tab="players"]') || tabs.lastChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-mshop'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><h3 style="margin:0;flex:1">🏛️ Merlin\'s Mineral &amp; Gem Shop — real specimens</h3>'
      + '<button class="adm-btn small" id="ms-new" style="background:#2f7d43">＋ New specimen</button><button class="adm-btn small" id="ms-print">🏷️ Print selected tags</button><button class="adm-btn small" id="ms-r">↻ Refresh</button>'
      + '<a class="adm-btn small" href="./specimen.html" target="_blank" style="text-decoration:none">📜 Public registry</a></div>'
      + '<div style="color:#999;font-size:12px;margin-top:6px">Each listing gets a permanent Mineral ID (TFM-CODE-REGION-000001) and NFT card id when created — those go on the printed tag, so they never change once it\'s live. '
      + 'Buyers pay with PayPal (it collects the shipping address). On payment the buyer gets the card, the specimen becomes a mineable resource around its coordinates, and they earn the royalty % on every mine / trade / cut.</div></div>'
      + '<div class="adm-card" id="ms-form" style="display:none"></div>'
      + '<div style="overflow-x:auto"><table><thead><tr><th></th><th>Specimen</th><th>Status</th><th>Price / auction</th><th>Buyer &amp; shipping</th><th>Royalties</th><th>Actions</th></tr></thead><tbody id="ms-body"><tr><td colspan="7" style="color:#888;padding:16px;text-align:center">Loading…</td></tr></tbody></table></div>';
    ($('tab-players') || $('tab-overview')).parentNode.insertBefore(t, $('tab-players'));
    function show() { d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); t.classList.add('active'); load(); }
    b.addEventListener('click', show);
    $('ms-r').onclick = load; $('ms-new').onclick = function () { form(null); };
    $('ms-print').onclick = function () { var L = S.list.filter(function (x) { return S.sel[x.id]; }); if (!L.length) { alert('Tick the specimens to print first (checkbox at the left of each row).'); return; } printTags(L); };
    if (/#mshop/.test(location.hash)) setTimeout(show, 700);
    return true;
  }
  function printTags(L) { try { localStorage.setItem('tmTagPrint', JSON.stringify(L)); } catch (_) {} w.open('./specimen-tag.html', '_blank'); }
  function load() {
    ga('/admin/shop').then(function (j) { S.list = j.listings || []; rows(); }).catch(function (e) { $('ms-body').innerHTML = '<tr><td colspan="7" style="color:#f99">' + esc(e.message) + '</td></tr>'; });
  }
  function rows() {
    if (!S.list.length) { $('ms-body').innerHTML = '<tr><td colspan="7" style="color:#888;padding:16px;text-align:center">No specimens yet — tap ＋ New specimen.</td></tr>'; return; }
    $('ms-body').innerHTML = S.list.map(function (L) {
      var P = L.photos || {}, sh = L.shipping || {}, R = L.royalties || {}, top = (L.bids || []).slice().sort(function (a, b) { return b.usd - a.usd; })[0];
      var price = (L.mode === 'auction' ? '🔨 start ' + usd(L.startBidUsd) + '<br>top ' + (top ? usd(top.usd) + ' (' + esc(top.name) + ')' : '—') + ' · ' + (L.bids || []).length + ' bids<br><span style="color:#888">ends ' + esc(when(L.endsAt)) + '</span>'
        + (L.winner ? '<br>🏆 ' + esc(L.winner.name) + ' ' + usd(L.winner.usd) + ' · pay by ' + esc(when(L.winner.payBy)) : '') : '🛒 ' + usd(L.priceUsd)) + (L.shippingUsd ? '<br>+ ' + usd(L.shippingUsd) + ' ship' : '');
      var buyer = L.ownerId ? '<b style="color:#7cff9b">' + esc(L.ownerName) + '</b> <span style="color:#888">' + esc(L.ownerId) + '</span><br>' + (L.payment ? usd(L.payment.usd) + ' · ' + esc(L.payment.method) + ' · ' + esc(when(L.payment.at)) + '<br><span style="color:#888">' + esc(L.payment.ref || '') + (L.payment.payerEmail ? ' · ' + esc(L.payment.payerEmail) : '') + '</span>' : '')
        + '<div style="margin-top:4px;font-size:12px;background:rgba(255,255,255,.05);padding:4px 6px;border-radius:6px">📦 ' + esc([sh.name, sh.line1, sh.line2, sh.city, sh.state, sh.postal, sh.country].filter(Boolean).join(', ') || 'address: see PayPal') + '</div>'
        + (L.trackingNo || L.carrier ? '<div style="font-size:12px">🚚 ' + esc(L.carrier || '') + ' ' + (L.trackingNo ? '<a href="' + esc(trackUrl(L.carrier, L.trackingNo)) + '" target="_blank" style="color:#8cf">' + esc(L.trackingNo) + '</a>' : '') + '</div>' : '')
        + (L.labelCostUsd ? '<div style="font-size:12px;color:#aaa">🏷️ label ' + usd(L.labelCostUsd) + (L.labelVia ? ' · ' + esc(L.labelVia) : '') + '</div>' : '')
        + (L.orderNotes ? '<div style="font-size:12px;color:#ccc">📝 ' + esc(L.orderNotes) + '</div>' : '')
        + codeBox(L) : '—';
      if ((L.conflicts || []).length) buyer += '<div style="color:#f99;font-size:12px;margin-top:4px">⚠️ ' + L.conflicts.length + ' extra payment(s) to refund: ' + L.conflicts.map(function (c) { return usd(c.usd) + ' ' + esc(c.ref || '') + ' (' + esc(c.why || 'sold already') + ')'; }).join('; ') + '</div>';
      var a = '<button class="adm-btn small" data-e="' + esc(L.id) + '">✏️ Edit / photos</button> <button class="adm-btn small" data-p="' + esc(L.id) + '">🏷️ Tag</button>';
      if (!L.ownerId && L.status !== 'live') a += ' <button class="adm-btn small" style="background:#2f7d43" data-s="live" data-id="' + esc(L.id) + '">🚀 Go live</button>';
      if (L.status === 'live' && !L.ownerId) a += ' <button class="adm-btn small" data-s="withdrawn" data-id="' + esc(L.id) + '">⏸ Withdraw</button> <button class="adm-btn small" data-mp="' + esc(L.id) + '">💵 Sold offline…</button>';
      if (L.winner) a += ' <button class="adm-btn small" data-nb="' + esc(L.id) + '">⏭ Next bidder</button>';
      if (L.ownerId) {   // (Ryan 2026-10-27) full order management: any status can be corrected, every detail edited
        a += ' <button class="adm-btn small" style="background:#3a5a8a" data-ord="' + esc(L.id) + '">📋 Order…</button>';
        a += ' <select class="adm-input" data-st="' + esc(L.id) + '" style="margin:4px 0 0;padding:3px 6px;font-size:12px;width:auto">' + [['sold', '💰 Paid — to ship'], ['shipped', '📦 Shipped'], ['delivered', '✅ Delivered']].map(function (o) { return '<option value="' + o[0] + '"' + (L.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>';
        if (L.status === 'sold') a += ' <button class="adm-btn small" data-code="' + esc(L.id) + '">🔁 New card code</button>';
        a += ' <button class="adm-btn small danger" data-void="' + esc(L.id) + '">↩️ Cancel sale</button>';
      }
      if (L.status === 'draft' && !L.idLocked) a += ' <button class="adm-btn small danger" data-del="' + esc(L.id) + '">🗑</button>';
      a += ' <a class="adm-btn small" style="text-decoration:none" target="_blank" href="./specimen.html?id=' + encodeURIComponent(L.id) + '">📜</a>';
      return '<tr><td><input type="checkbox" data-sel="' + esc(L.id) + '"' + (S.sel[L.id] ? ' checked' : '') + '></td>'
        + '<td style="min-width:220px"><div style="display:flex;gap:8px;align-items:center">' + (P.front ? '<img src="' + esc(P.front) + '" style="width:56px;height:56px;object-fit:cover;border-radius:8px">' : '<div style="width:56px;height:56px;border-radius:8px;background:#222;display:flex;align-items:center;justify-content:center;color:#666;font-size:10px">no photo</div>')
        + '<div><b>' + esc(L.name) + '</b><br><code>' + esc(L.id) + '</code> · <code>' + esc(L.cardId) + '</code><br><span style="color:#888;font-size:12px">' + esc(L.locality || '') + (w.TMListKit && L.form ? ' · ' + esc(w.TMListKit.typeName(L.form)) : '') + (L.weightG ? ' · ' + esc(w.TMListKit ? w.TMListKit.fmtWeight(L.weightG, L.weightCt, w.TMListKit.GEMMY[L.form]) : L.weightG + ' g') : '') + '</span></div></div></td>'
        + '<td>' + esc(L.status) + (L.idLocked ? ' 🔒' : '') + '</td><td style="font-size:12px">' + price + '</td><td style="font-size:12px;min-width:200px">' + buyer + '</td>'
        + '<td style="font-size:12px">' + (L.ownerId ? Number(R.gold || 0).toLocaleString() + ' gold' + (R.tm ? ' + ' + R.tm + ' ⚡' : '') + '<br>' + (R.count || 0) + ' events' : '—') + '</td><td style="font-size:12px">' + a + '</td></tr>';
    }).join('');
    var B = $('ms-body');
    B.querySelectorAll('[data-sel]').forEach(function (x) { x.onchange = function () { S.sel[x.getAttribute('data-sel')] = x.checked; }; });
    B.querySelectorAll('[data-e]').forEach(function (x) { x.onclick = function () { form(S.list.find(function (L) { return L.id === x.getAttribute('data-e'); })); }; });
    B.querySelectorAll('[data-p]').forEach(function (x) { x.onclick = function () { printTags([S.list.find(function (L) { return L.id === x.getAttribute('data-p'); })]); }; });
    B.querySelectorAll('[data-s]').forEach(function (x) { x.onclick = function () {
      var st = x.getAttribute('data-s'), body = { id: x.getAttribute('data-id'), status: st };
      if (st === 'shipped') { var tn = prompt('Tracking number (optional):', ''); if (tn === null) return; body.trackingNo = tn; }
      if (st === 'live' && !confirm('Put this specimen on sale now? Its Mineral ID is locked from here on (print the tag with this ID).')) return;
      ga('/admin/shop/status', body).then(function () { toast('Saved', 'ok'); load(); }).catch(function (e) { alert(e.message); }); }; });
    B.querySelectorAll('[data-nb]').forEach(function (x) { x.onclick = function () { if (!confirm('The winner has not paid — offer it to the next-highest bidder now?')) return; ga('/admin/shop/next-bidder', { id: x.getAttribute('data-nb') }).then(load).catch(function (e) { alert(e.message); }); }; });
    B.querySelectorAll('[data-mp]').forEach(function (x) { x.onclick = function () { orderSheet(S.list.find(function (L) { return L.id === x.getAttribute('data-mp'); }), true); }; });
    B.querySelectorAll('[data-ord]').forEach(function (x) { x.onclick = function () { orderSheet(S.list.find(function (L) { return L.id === x.getAttribute('data-ord'); }), false); }; });
    B.querySelectorAll('[data-st]').forEach(function (x) { x.onchange = function () {
      var id = x.getAttribute('data-st'), L = S.list.find(function (q) { return q.id === id; }), st = x.value, body = { id: id, status: st };
      var rank = { sold: 1, shipped: 2, delivered: 3 };
      if (rank[st] < rank[L.status] && !confirm('Change the status back from "' + L.status + '" to "' + st + '"? (It is noted in the specimen history.)')) { x.value = L.status; return; }
      if (st === 'shipped' && rank[L.status] < 2) { var car = prompt('Carrier (USPS, UPS, FedEx, DHL…):', L.carrier || 'USPS'); if (car === null) { x.value = L.status; return; } var tn = prompt('Tracking number:', L.trackingNo || ''); if (tn === null) { x.value = L.status; return; } body.carrier = car; body.trackingNo = tn; }
      ga('/admin/shop/status', body).then(function () { toast('Status: ' + st, 'ok'); load(); }).catch(function (e) { alert(e.message); x.value = L.status; }); }; });
    B.querySelectorAll('[data-code]').forEach(function (x) { x.onclick = function () { if (!confirm('Issue a NEW 9-digit card code? The old one stops working. Write the new one on the back of the ID card before shipping.')) return;
      ga('/admin/shop/card-code', { id: x.getAttribute('data-code') }).then(function (r) { alert('New card code: ' + fmtCode(r.code) + '\n\nWrite it on the back of the ID card.'); load(); }).catch(function (e) { alert(e.message); }); }; });
    B.querySelectorAll('[data-void]').forEach(function (x) { x.onclick = function () { var why = prompt('Cancel this sale (refund / recorded by mistake)? The card is removed from the buyer.\n\nReason:', 'refunded'); if (why === null) return;
      var relist = confirm('Put the specimen straight back on sale? (Cancel = keep it withdrawn)');
      ga('/admin/shop/unsell', { id: x.getAttribute('data-void'), reason: why, relist: relist }).then(function () { toast('Sale cancelled', 'ok'); load(); }).catch(function (e) { alert(e.message); }); }; });
    B.querySelectorAll('[data-del]').forEach(function (x) { x.onclick = function () { if (!confirm('Delete this draft?')) return; ga('/admin/shop/delete', { id: x.getAttribute('data-del') }).then(load).catch(function (e) { alert(e.message); }); }; });
  }

  /* ── 📋 order sheet (Ryan 2026-10-27): record an offline / PayPal-invoice sale, or fix any detail of a sale ── */
  function fmtCode(c) { c = String(c || ''); return c.length === 9 ? c.slice(0, 3) + ' ' + c.slice(3, 6) + ' ' + c.slice(6) : c; }
  function trackUrl(car, tn) { var c = String(car || '').toLowerCase(), t = encodeURIComponent(tn);
    if (/ups/.test(c)) return 'https://www.ups.com/track?tracknum=' + t; if (/fedex/.test(c)) return 'https://www.fedex.com/fedextrack/?trknbr=' + t; if (/dhl/.test(c)) return 'https://www.dhl.com/us-en/home/tracking.html?tracking-id=' + t;
    return 'https://tools.usps.com/go/TrackConfirmAction?tLabels=' + t; }
  function codeBox(L) { var c = L.custody; if (!c) return '';
    if (c.code) return '<div style="margin-top:5px;padding:6px 8px;border-radius:8px;background:rgba(255,216,107,.12);border:1px dashed #ffd86b;font-size:12px">🔐 Card code <b style="font:700 15px monospace;letter-spacing:1px;color:#ffd86b">' + esc(fmtCode(c.code)) + '</b><br><span style="color:#cba">Write it on the back of the ID card before it ships. The buyer sees it too until they confirm it.</span></div>';
    return '<div style="margin-top:5px;font-size:12px;color:#9c9">🔐 Card code set ' + esc(when(c.setAt)) + ' — held by the owner' + (c.handOvers ? ' · ' + c.handOvers + ' hand-over(s)' : '') + (c.pending ? ' · hand-over open' : '') + '</div>'; }
  function orderSheet(L, offline) {
    if (!L) return; var old = $('ms-order'); if (old) old.remove();
    var sh = L.shipping || {}, pm = L.payment || {}, ov = d.createElement('div'); ov.id = 'ms-order';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.6);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:30px 10px';
    var inp = function (id, lab, val, ph, type) { return '<label style="font-size:12px;color:#aaa;display:block">' + lab + '<input class="adm-input" id="mo-' + id + '" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" placeholder="' + esc(ph || '') + '" style="margin:2px 0 0"></label>'; };
    var carriers = ['USPS', 'UPS', 'FedEx', 'DHL', 'Pirate Ship (USPS)', 'Pirate Ship (UPS)', 'Hand delivered', 'Other'];
    ov.innerHTML = '<div style="background:#14171c;border:1px solid #333;border-radius:14px;max-width:720px;width:100%;padding:16px;color:#eee">'
      + '<h3 style="margin:0 0 4px">' + (offline ? '💵 Record a sale — ' : '📋 Order — ') + esc(L.name) + '</h3><div style="color:#888;font-size:12px;margin-bottom:10px"><code>' + esc(L.id) + '</code> · card <code>' + esc(L.cardId) + '</code>' + (offline ? ' · use this for PayPal invoices / Goods &amp; Services payments, cash at a show, bank transfer…' : ' · every change is noted in the specimen history') + '</div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px">'
      + '<div style="grid-column:1/-1;color:#7cff9b;font-weight:700">Buyer</div>'
      + inp('buyer', 'Buyer\'s player id (sb_…)' + (offline ? ' *' : ''), L.ownerId || '', 'sb_…')
      + '<div style="grid-column:1/-1;color:#7cff9b;font-weight:700;margin-top:4px">Payment</div>'
      + '<label style="font-size:12px;color:#aaa;display:block">Method<select class="adm-input" id="mo-method" style="margin:2px 0 0">' + ['PayPal', 'PayPal invoice', 'cash', 'card (in person)', 'bank transfer', 'Venmo', 'Zelle', 'trade', 'other'].map(function (m) { return '<option' + (String(pm.method || (offline ? 'PayPal' : '')).toLowerCase() === m.toLowerCase() ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></label>'
      + inp('usd', 'Amount paid (USD)', pm.usd || (offline ? ((Number(L.priceUsd) || 0) + (Number(L.shippingUsd) || 0)) || '' : ''), '', 'number')
      + inp('ref', 'PayPal transaction id / reference', pm.ref && !/^manual-/.test(pm.ref) ? pm.ref : '', 'e.g. 8AB12345CD678901E')
      + inp('payer', 'Payer email', pm.payerEmail || '', 'buyer@email.com')
      + '<div style="grid-column:1/-1;color:#7cff9b;font-weight:700;margin-top:4px">Ship to</div>'
      + inp('name', 'Name', sh.name, '') + inp('line1', 'Address line 1', sh.line1, '') + inp('line2', 'Address line 2', sh.line2, '') + inp('city', 'City', sh.city, '')
      + inp('state', 'State / region', sh.state, '') + inp('postal', 'ZIP / postal code', sh.postal, '') + inp('country', 'Country', sh.country, 'US') + inp('phone', 'Phone (for the carrier)', sh.phone, '')
      + '<div style="grid-column:1/-1;color:#7cff9b;font-weight:700;margin-top:4px">Shipping</div>'
      + '<label style="font-size:12px;color:#aaa;display:block">Carrier<select class="adm-input" id="mo-carrier" style="margin:2px 0 0"><option value="">—</option>' + carriers.map(function (c) { return '<option' + (L.carrier === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label>'
      + inp('track', 'Tracking number', L.trackingNo, '') + inp('label', 'Label cost (USD)', L.labelCostUsd, '', 'number') + inp('via', 'Label bought on', L.labelVia, 'Pirate Ship, PayPal, USPS.com…')
      + '<label style="font-size:12px;color:#aaa;display:block;grid-column:1/-1">Notes<textarea class="adm-input" id="mo-notes" rows="2" style="margin:2px 0 0">' + esc(L.orderNotes || '') + '</textarea></label>'
      + '</div>' + (offline ? '' : codeBox(L))
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="adm-btn small" id="mo-x">Close</button><button class="adm-btn small" style="background:#2f7d43" id="mo-ok">' + (offline ? '💵 Record sale' : '💾 Save order') + '</button></div></div>';
    d.body.appendChild(ov);
    var g = function (id) { var e = $('mo-' + id); return e ? e.value.trim() : ''; };
    $('mo-x').onclick = function () { ov.remove(); }; ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    $('mo-ok').onclick = function () {
      var ship = { name: g('name'), line1: g('line1'), line2: g('line2'), city: g('city'), state: g('state'), postal: g('postal'), country: g('country'), phone: g('phone') };
      var p, body;
      if (offline) { if (!/^sb_/.test(g('buyer'))) { alert('Enter the buyer\'s player id (sb_…) — find it in Admin → Players.'); return; }
        body = { id: L.id, buyerId: g('buyer'), method: g('method'), usd: g('usd'), ref: g('ref'), payerEmail: g('payer'), shipping: ship, carrier: g('carrier'), trackingNo: g('track'), orderNotes: g('notes') };
        p = ga('/admin/shop/mark-paid', body).then(function (r) { if (!r.ok) throw new Error(r.error || 'failed'); var c = r.listing && r.listing.custody && r.listing.custody.code; alert((r.message || 'Sale recorded') + (c ? '\n\n🔐 Card code: ' + fmtCode(c) + '\nWrite it on the back of the ID card before shipping.' : '')); }); }
      else { body = { id: L.id, shipping: ship, payment: { method: g('method'), usd: g('usd'), ref: g('ref'), payerEmail: g('payer') }, carrier: g('carrier'), trackingNo: g('track'), labelCostUsd: g('label'), labelVia: g('via'), orderNotes: g('notes') };
        if (g('buyer') && g('buyer') !== L.ownerId) { if (!confirm('Change the buyer to ' + g('buyer') + '? The Specimen Card moves to them.')) return; body.buyerId = g('buyer'); }
        p = ga('/admin/shop/order', body).then(function (r) { toast(r.message || 'Saved', 'ok'); }); }
      p.then(function () { ov.remove(); load(); }).catch(function (e) { alert(e.message); }); };
  }
  function localDT(iso) { if (!iso) return ''; var t = new Date(iso); var p = function (n) { return String(n).padStart(2, '0'); }; return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()) + 'T' + p(t.getHours()) + ':' + p(t.getMinutes()); }
  /* ── create / edit form (Ryan 2026-10-21: list a whole flat fast) ──
       • pick the TYPE at the top → clone one of your recent listings of that type in a tap
       • weight in g or ct, size in mm or in (converted live; the listing shows both)
       • 📸 photo station: one tap per shot, it walks front → back → scale → UV → extras; or 📁 drop many photos at once
       • photos can be taken before the first save — they upload with it
       • 💾 Save & next: saves, then opens the same details ready for the next specimen (weight, size and photos cleared)
       • ⚡ Batch: a row per specimen (type, locality, weight, size, price, photos) → create them all in one go */
  function KIT() { return w.TMListKit; }
  var KEEP = ['name', 'species', 'variety', 'locality', 'region', 'regionCode', 'country', 'code', 'lat', 'lng', 'radiusDeg', 'priceUsd', 'shippingUsd', 'shipsTo', 'startBidUsd', 'reserveUsd', 'minIncUsd', 'goldValue', 'icon'];
  function cloneOf(L) {
    var o = { _clone: L.id }; KEEP.forEach(function (k) { if (L[k] != null && L[k] !== '') o[k] = L[k]; });
    if (L.royaltyBp != null) o.royaltyPct = L.royaltyBp / 100;
    ['mode', 'rarity', 'cuttable', 'description', 'provenance', 'form'].forEach(function (k) { if (L[k] != null) o[k] = L[k]; });
    return o;
  }
  function label(L) { var K = KIT(); return (L.name || L.id) + (L.locality ? ' · ' + L.locality : '') + (L.weightG ? ' · ' + (K ? K.fmtWeight(L.weightG, L.weightCt, K.GEMMY[L.form]) : L.weightG + ' g') : '') + ' · ' + String(L.createdAt || '').slice(0, 10); }
  function form(L, preset) {
    S.edit = L; S.queue = {}; var f = $('ms-form'); f.style.display = 'block'; var P0 = preset || {}, K = KIT();
    var v = function (k) {
      if (!L) { if (k === 'royaltyPct') return P0.royaltyPct != null ? P0.royaltyPct : 5; if (k === 'endsAt') return localDT(P0.endsAt); return P0[k] == null ? '' : P0[k]; }
      if (k === 'royaltyPct') return L.royaltyBp != null ? L.royaltyBp / 100 : 5; if (k === 'endsAt') return localDT(L.endsAt); return L[k] == null ? '' : L[k]; };
    var sold = !!(L && L.ownerId), locked = !!(L && L.idLocked), src = L || P0, form0 = src.form || (S.lastForm || '');
    var lab = function (t) { return '<label style="font-size:12px;color:#aaa">' + t + '</label>'; }; void lab;
    f.innerHTML = '<h3 style="margin:0 0 6px">' + (L ? '✏️ ' + esc(L.id) : P0._clone ? '⧉ New specimen (from ' + esc(P0._clone) + ')' : '＋ New specimen') + '</h3>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:rgba(124,255,155,.07);border:1px solid rgba(124,255,155,.3);padding:8px;border-radius:10px;margin-bottom:8px">'
      + '<b style="color:#7cff9b">Type</b><select class="adm-input" id="ms-type" style="margin:0;max-width:220px"><option value="">— choose —</option>' + (K ? K.TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (form0 === t[0] ? ' selected' : '') + '>' + esc(t[1]) + '</option>'; }).join('') : '') + '</select>'
      + (L ? '' : '<select class="adm-input" id="ms-clone" style="margin:0;flex:1;min-width:220px"></select>')
      + '<span style="color:#9a9;font-size:12px;flex-basis:100%">' + (L ? 'Editing — change anything and save.' : 'Pick the type, then clone one of your recent listings of it: usually only the weight, size, locality and photos change.') + '</span></div>'
      + (sold ? '<div style="color:#ffd86b;font-size:12px;margin-bottom:6px">Sold — price and mode are fixed now (the owner royalty can still be changed).</div>' : '')
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px">'
      + '<label style="font-size:12px;color:#aaa">Sale type<br><select class="adm-input" id="ms-mode" style="margin:0"' + (sold ? ' disabled' : '') + '><option value="buy">Buy it now</option><option value="auction">Auction</option></select></label>'
      + '<label style="font-size:12px;color:#aaa">Rarity<br><select class="adm-input" id="ms-rarity" style="margin:0">' + ['common', 'uncommon', 'rare', 'very_rare', 'legendary'].map(function (r) { return '<option' + ((src.rarity || 'rare') === r ? ' selected' : '') + ' value="' + r + '">' + r.replace('_', ' ') + '</option>'; }).join('') + '</select></label>'
      + '<div style="font-size:12px;color:#aaa">Weight<div id="ms-wt"></div></div><div style="font-size:12px;color:#aaa">Size (L × W × H)<div id="ms-dim"></div></div>'
      + FIELDS.map(function (F) { var dis = (locked && (F[0] === 'code' || F[0] === 'regionCode')) || (sold && /priceUsd|shippingUsd|startBidUsd|reserveUsd|minIncUsd|endsAt|goldValue/.test(F[0]));
        return '<label style="font-size:12px;color:#aaa">' + esc(F[1]) + '<br><input class="adm-input" style="margin:0" data-f="' + F[0] + '" type="' + F[2] + '" step="any" placeholder="' + esc(F[3]) + '" value="' + esc(v(F[0])) + '"' + (dis ? ' disabled' : '') + '></label>'; }).join('')
      + '<label style="font-size:12px;color:#aaa;display:flex;align-items:center;gap:6px"><input type="checkbox" id="ms-cut"' + (src.cuttable ? ' checked' : '') + '> Gem rough — mined copies can be faceted</label>'
      + '</div>'
      + '<label style="font-size:12px;color:#aaa;display:block;margin-top:8px">Description (shown to players)<textarea class="adm-input" id="ms-desc" rows="3" style="width:100%">' + esc(v('description')) + '</textarea></label>'
      + '<label style="font-size:12px;color:#aaa;display:block">Story / provenance (where and when it was collected, previous collections…)<textarea class="adm-input" id="ms-prov" rows="3" style="width:100%">' + esc(v('provenance')) + '</textarea></label>'
      + '<label style="font-size:12px;color:#aaa;display:block">Private notes (admin only)<textarea class="adm-input" id="ms-notes" rows="2" style="width:100%">' + esc(L ? v('notes') : '') + '</textarea></label>'
      + (locked ? '' : '<div style="color:#888;font-size:12px">The Mineral ID is made from the species code + region code + serial when you first save. Leave the codes blank to use the name\'s initials and the country.</div>')
      + '<h4 style="margin:14px 0 6px">📷 Photos <span style="color:#888;font-weight:400;font-size:12px">(resized to 1600 px JPEG in the browser; the front photo is required to go live' + (L ? '' : ' — photos taken now upload when you save') + ')</span></h4>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><button class="adm-btn" id="ms-cam" style="background:#6b3fa0">📸 Photo station</button><label class="adm-btn" style="cursor:pointer">📁 Add many photos<input type="file" accept="image/*" multiple id="ms-many" style="display:none"></label><span style="color:#888;font-size:12px;align-self:center">Many photos fill the empty slots in order: front, back, scale, UV, extras.</span></div>'
      + '<div id="ms-slots" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px"></div>'
      + '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="adm-btn" id="ms-save" style="background:#2f7d43">💾 Save</button>'
      + '<button class="adm-btn" id="ms-next" style="background:#2f6f7d" title="Save, then start the next specimen with the same details">💾 Save &amp; next</button>'
      + '<button class="adm-btn" id="ms-batch" style="background:#8a6a14" title="A row per specimen — create a whole flat at once">⚡ Batch from these details</button><button class="adm-btn" id="ms-cancel">Close</button>'
      + (L && !locked ? '<label style="font-size:12px;color:#aaa;display:flex;align-items:center;gap:6px"><input type="checkbox" id="ms-regen"> rebuild the ID from the codes</label>' : '') + '</div><div id="ms-batchbox"></div>';
    $('ms-mode').value = src.mode || 'buy';
    var WT = K ? K.weightUI($('ms-wt'), { g: L ? L.weightG : '', ct: L ? L.weightCt : '', unit: (L && L.weightUnit) || (K.GEMMY[form0] ? 'ct' : null) }, 'adm-input') : null;
    var DM = K ? K.dimsUI($('ms-dim'), L ? (L.dims || {}) : {}, 'adm-input') : null;
    if (!K) { $('ms-wt').innerHTML = '<input class="adm-input" data-f="weightG" type="number" step="any" value="' + esc(v('weightG')) + '">'; $('ms-dim').innerHTML = '<input class="adm-input" data-f="sizeMm" value="' + esc(v('sizeMm')) + '">'; }
    var slotsEl = $('ms-slots');
    function $$(k) { var x = f.querySelector('[data-f="' + k + '"]'); return x ? x.value : ''; }
    function photosNow() { return Object.assign({}, (L && L.photos) || {}, S.queue); }
    function paintSlots() {
      var P = photosNow();
      slotsEl.innerHTML = SLOTS.map(function (s) { var u = P[s[0]], q = !!S.queue[s[0]];
        return '<div style="border:1px solid ' + (u ? (q ? '#c9a24a' : '#2f7d43') : '#333') + ';border-radius:10px;padding:6px;text-align:center;font-size:12px"><b>' + s[1] + '</b>' + (q ? ' <span style="color:#ffd86b">· not saved yet</span>' : '')
          + '<div style="height:96px;margin:4px 0;background:#111 center/contain no-repeat;border-radius:6px;' + (u ? 'background-image:url(\'' + u + '\')' : '') + '"></div>'
          + '<label class="adm-btn small" style="cursor:pointer;display:inline-block">' + (u ? 'Replace' : 'Add') + '<input type="file" accept="image/*" data-up="' + s[0] + '" style="display:none"></label>' + (u ? ' <button class="adm-btn small danger" data-rm="' + s[0] + '">✕</button>' : '') + '</div>'; }).join('');
      slotsEl.querySelectorAll('[data-up]').forEach(function (inp) { inp.onchange = function () { var file = inp.files && inp.files[0]; if (!file) return; var k = inp.getAttribute('data-up');
        shrink(file, 1600, 0.86).then(function (u) { var m = {}; m[k] = u; return addPhotos(m); }).catch(function (e) { alert(e.message); }); }; });
      slotsEl.querySelectorAll('[data-rm]').forEach(function (x) { x.onclick = function () { var k = x.getAttribute('data-rm'); if (S.queue[k]) { delete S.queue[k]; paintSlots(); return; }
        if (L) ga('/admin/shop/photo', { id: L.id, slot: k, remove: true }).then(function (r) { L = r.listing; S.edit = L; S.list = S.list.map(function (y) { return y.id === L.id ? L : y; }); paintSlots(); rows(); }).catch(function (e) { alert(e.message); }); }; });
    }
    /** new photos: a saved listing uploads them straight away; a new one keeps them until Save */
    function addPhotos(map) {
      var keys = Object.keys(map || {}); if (!keys.length) return Promise.resolve();
      keys.forEach(function (k) { S.queue[k] = map[k]; }); paintSlots(); if (!L) return Promise.resolve();
      return uploadQueue(L).then(function (L2) { L = L2; S.edit = L; paintSlots(); rows(); toast('📷 ' + keys.length + ' photo' + (keys.length === 1 ? '' : 's') + ' uploaded', 'ok'); });
    }
    paintSlots();
    $('ms-cam').onclick = function () { if (!K) return alert('Photo station not loaded — refresh the page.'); K.photoStation(SLOTS, photosNow(), { title: $$('name') || 'New specimen' }).then(addPhotos).catch(function (e) { alert(e.message); }); };
    $('ms-many').onchange = function () {
      var F = Array.prototype.slice.call(this.files || []), P = photosNow(), empty = SLOTS.map(function (s) { return s[0]; }).filter(function (k) { return !P[k]; }); this.value = '';
      if (!F.length) return; if (F.length > empty.length) toast('Only ' + empty.length + ' empty slot' + (empty.length === 1 ? '' : 's') + ' — the rest were skipped', 'warn');
      Promise.all(F.slice(0, empty.length).map(function (fl, i) { return shrink(fl, 1600, 0.86).then(function (u) { return [empty[i], u]; }); }))
        .then(function (pairs) { var m = {}; pairs.forEach(function (p) { m[p[0]] = p[1]; }); return addPhotos(m); }).catch(function (e) { alert(e.message); });
    };
    // type → recent listings of that type to clone
    function paintClone() { var cs = $('ms-clone'); if (!cs || !K) return;
      K.recentSelect(cs, S.list, $('ms-type').value || null, label, function (x) { S.lastForm = $('ms-type').value; form(null, Object.assign(cloneOf(x), { form: $('ms-type').value || x.form })); toast('Cloned ' + x.id + ' — set the weight, size and photos', 'ok'); }); }
    $('ms-type').onchange = function () { S.lastForm = this.value; paintClone(); if (WT && K.GEMMY[this.value] && !WT.get().weightG) { var cb = $('ms-wt').querySelector('[data-u="ct"]'); if (cb) cb.click(); } };
    paintClone();
    $('ms-cancel').onclick = function () { f.style.display = 'none'; S.edit = null; };
    function bodyOf() {
      var body = { id: L ? L.id : undefined, mode: $('ms-mode').value, rarity: $('ms-rarity').value, cuttable: $('ms-cut').checked, description: $('ms-desc').value, provenance: $('ms-prov').value, notes: $('ms-notes').value, form: $('ms-type').value || '' };
      f.querySelectorAll('[data-f]').forEach(function (x) { if (x.disabled) return; var k = x.getAttribute('data-f'); body[k] = k === 'endsAt' ? (x.value ? new Date(x.value).toISOString() : '') : x.value; });
      if (WT) { var wt = WT.get(); body.weightG = wt.weightG; body.weightCt = wt.weightCt; body.weightUnit = wt.unit; }
      if (DM) { var dm = DM.get(); body.dims = { l: dm.l, w: dm.w, h: dm.h }; }
      if ($('ms-regen') && $('ms-regen').checked) body.regenId = true;
      return body;
    }
    function saveThen(next) {
      var bs = [$('ms-save'), $('ms-next')]; bs.forEach(function (b) { b.disabled = true; });
      return ga('/admin/shop/save', bodyOf()).then(function (r) { return uploadQueue(r.listing).then(function (L2) { return { r: r, L: L2 }; }); })
        .then(function (o) { load();
          if (next) { S.lastForm = $('ms-type').value; form(null, Object.assign(cloneOf(o.L), { form: o.L.form })); toast('Saved ' + o.L.id + ' — the next one is ready: set its weight, size and photos', 'ok'); }
          else { toast(o.r.message || 'Saved', 'ok'); form(o.L); } f.scrollIntoView({ behavior: 'smooth' }); })
        .catch(function (e) { bs.forEach(function (b) { b.disabled = false; }); alert(e.message); });
    }
    $('ms-save').onclick = function () { saveThen(false); };
    $('ms-next').onclick = function () { saveThen(true); };
    $('ms-batch').onclick = function () { batch($('ms-batchbox'), bodyOf()); };
    f.scrollIntoView({ behavior: 'smooth' });
  }
  /** upload the queued photos of a listing, one by one → the updated listing */
  function uploadQueue(L) {
    var Q = S.queue || {}, keys = Object.keys(Q), cur = L;
    return keys.reduce(function (p, k) { return p.then(function () { return ga('/admin/shop/photo', { id: cur.id, slot: k, dataUrl: Q[k] }).then(function (r) { cur = r.listing; delete Q[k]; }); }); }, Promise.resolve())
      .then(function () { S.list = S.list.map(function (x) { return x.id === cur.id ? cur : x; }); return cur; });
  }
  /* ── ⚡ batch: one row per specimen; everything else comes from the form above ── */
  function batch(box, tpl) {
    var K = KIT(), R = [], wu = (K && K.GEMMY[tpl.form]) ? 'ct' : 'g', du = 'mm';
    function row(prev) { var x = { form: tpl.form || '', locality: tpl.locality || '', lat: tpl.lat || '', lng: tpl.lng || '', w: '', l: '', wd: '', h: '', price: tpl.priceUsd || '', name: tpl.name || '', photos: {}, st: '' };
      if (prev) ['form', 'locality', 'lat', 'lng', 'price', 'name'].forEach(function (k) { x[k] = prev[k]; }); return x; }
    for (var i = 0; i < 3; i++) R.push(row());
    function paint() {
      var inp = 'class="adm-input" style="margin:0;width:100%;min-width:56px"';
      box.innerHTML = '<div class="adm-card" style="margin-top:12px;border:1px solid #8a6a14"><h4 style="margin:0 0 6px">⚡ Batch — ' + R.length + ' specimen' + (R.length === 1 ? '' : 's') + ' from these details</h4>'
        + '<div style="color:#aaa;font-size:12px;margin-bottom:6px">Each row becomes its own listing with the form\'s details (species, region, codes, shipping, description…) — set only what differs per piece. Rows are saved as drafts; go live from the list once the photos are in.</div>'
        + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:6px;font-size:12px;color:#aaa;align-items:center">Weight in <span class="tmlk-u"><button type="button" data-wu="g"' + (wu === 'g' ? ' class="on"' : '') + '>g</button><button type="button" data-wu="ct"' + (wu === 'ct' ? ' class="on"' : '') + '>ct</button></span> · Size in <span class="tmlk-u"><button type="button" data-du="mm"' + (du === 'mm' ? ' class="on"' : '') + '>mm</button><button type="button" data-du="in"' + (du === 'in' ? ' class="on"' : '') + '>in</button></span></div>'
        + '<div style="overflow-x:auto"><table style="min-width:960px"><thead><tr><th>#</th><th>Name</th><th>Type</th><th>Locality</th><th>Lat</th><th>Lng</th><th>Weight (' + wu + ')</th><th>L</th><th>W</th><th>H (' + du + ')</th><th>Price $</th><th>Photos</th><th></th></tr></thead><tbody>'
        + R.map(function (x, i) { return '<tr data-r="' + i + '"><td>' + (i + 1) + '</td><td><input ' + inp + ' data-k="name" value="' + esc(x.name) + '"></td>'
          + '<td><select ' + inp + ' data-k="form"><option value="">—</option>' + (K ? K.TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (x.form === t[0] ? ' selected' : '') + '>' + esc(t[1]) + '</option>'; }).join('') : '') + '</select></td>'
          + '<td><input ' + inp + ' data-k="locality" value="' + esc(x.locality) + '"></td><td><input ' + inp + ' data-k="lat" type="number" step="any" value="' + esc(x.lat) + '"></td><td><input ' + inp + ' data-k="lng" type="number" step="any" value="' + esc(x.lng) + '"></td>'
          + '<td><input ' + inp + ' data-k="w" type="number" step="any" value="' + esc(x.w) + '"></td><td><input ' + inp + ' data-k="l" type="number" step="any" value="' + esc(x.l) + '"></td><td><input ' + inp + ' data-k="wd" type="number" step="any" value="' + esc(x.wd) + '"></td><td><input ' + inp + ' data-k="h" type="number" step="any" value="' + esc(x.h) + '"></td>'
          + '<td><input ' + inp + ' data-k="price" type="number" step="any" value="' + esc(x.price) + '"></td>'
          + '<td style="white-space:nowrap"><button class="adm-btn small" data-cam="' + i + '">📸 ' + Object.keys(x.photos).length + '/' + SLOTS.length + '</button></td><td style="font-size:12px;white-space:nowrap">' + (x.st || '<button class="adm-btn small danger" data-del="' + i + '">✕</button>') + '</td></tr>'; }).join('')
        + '</tbody></table></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="adm-btn" data-add="1">＋ Row</button><button class="adm-btn" data-add="5">＋ 5 rows</button><button class="adm-btn" id="ms-ball" style="background:#2f7d43">💾 Create all ' + R.filter(function (x) { return !x.id; }).length + '</button><button class="adm-btn" id="ms-bx">Close batch</button></div></div>';
      box.querySelectorAll('[data-k]').forEach(function (e) { var i = +e.closest('tr').getAttribute('data-r'); e.oninput = e.onchange = function () { R[i][e.getAttribute('data-k')] = e.value; }; });
      box.querySelectorAll('[data-wu]').forEach(function (b) { b.onclick = function () { wu = b.getAttribute('data-wu'); paint(); }; });
      box.querySelectorAll('[data-du]').forEach(function (b) { b.onclick = function () { du = b.getAttribute('data-du'); paint(); }; });
      box.querySelectorAll('[data-add]').forEach(function (b) { b.onclick = function () { for (var k = 0; k < +b.getAttribute('data-add'); k++) R.push(row(R[R.length - 1])); paint(); }; });
      box.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { R.splice(+b.getAttribute('data-del'), 1); paint(); }; });
      box.querySelectorAll('[data-cam]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-cam'); if (!K) return;
        K.photoStation(SLOTS, R[i].photos, { title: '#' + (i + 1) + ' ' + (R[i].name || '') }).then(function (m) { Object.assign(R[i].photos, m); paint(); }); }; });
      $('ms-bx').onclick = function () { box.innerHTML = ''; };
      $('ms-ball').onclick = function () { this.disabled = true;
        R.filter(function (x) { return !x.id; }).reduce(function (p, x) { return p.then(function () { x.st = '⏳'; paint();
          var cv = function (v) { var n = Number(v) || 0; return n ? (du === 'in' ? Math.round(n * 25.4 * 10) / 10 : n) : 0; }, wv = Number(x.w) || 0;
          var body = Object.assign({}, tpl, { id: undefined, regenId: undefined, name: x.name || tpl.name, form: x.form || '', locality: x.locality, lat: x.lat, lng: x.lng, priceUsd: x.price, dims: { l: cv(x.l), w: cv(x.wd), h: cv(x.h) },
            weightG: wv ? (wu === 'ct' ? Math.round(wv * 0.2 * 1000) / 1000 : wv) : '', weightCt: wv ? (wu === 'ct' ? wv : Math.round(wv / 0.2 * 100) / 100) : '', weightUnit: wu, notes: '' });
          return ga('/admin/shop/save', body).then(function (r) { S.queue = Object.assign({}, x.photos); return uploadQueue(r.listing); })
            .then(function (L2) { x.id = L2.id; x.st = '✅ ' + L2.id; S.queue = {}; paint(); })
            .catch(function (e) { x.st = '❌ ' + esc(e.message); paint(); }); }); }, Promise.resolve())
          .then(function () { load(); var ok = R.filter(function (x) { return x.id; }).length; toast('⚡ ' + ok + ' specimen' + (ok === 1 ? '' : 's') + ' created as drafts', 'ok'); }); };
    }
    if (K) K.css(); paint(); box.scrollIntoView({ behavior: 'smooth' });
  }
  /** resize a photo in the browser (keeps uploads small and strips camera metadata such as GPS) */
  function shrink(file, max, q) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () { var s = Math.min(1, max / Math.max(img.width, img.height)), c = d.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        var out = c.toDataURL('image/jpeg', q); if (out.length > 1500000) out = c.toDataURL('image/jpeg', 0.7); res(out); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That file is not an image this browser can read (try JPEG or PNG).')); };
      img.src = url;
    });
  }
  var tries = 0; (function wait() { if (inject() || ++tries > 60) return; setTimeout(wait, 500); })();
})(window, document);
