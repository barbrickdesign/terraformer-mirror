/* ─────────────────────────────────────────────────────────────────────────────
   🧑‍💼 My vendor shop — the vendor dashboard (Ryan 2026-10-21). Only approved vendors see it (others see the
   invitation-only application in tm-vendors.js). Tabs:
     📦 Orders      — paid orders with the 9-digit PIN to write on the back of the specimen tag, ship + tracking,
                      PayPal confirmations, delivered sales, reviews to leave for buyers
     ➕ New listing — the same specimen schema as the admin Mineral Shop (species, variety, locality, region,
                      country, coordinates, weight, size, provenance), photos (front / back / scale / UV / extras),
                      ✨ special attributes (paid once, raise rarity + value), price + shipping, live auction option
     ⚡ Import      — paste a link to your website / Etsy / Shopify / any product page; pick what to bring in
     🧾 Listings    — everything you've listed: review status, photos, auctions, withdraw
     ⛺ Tent layout — choose what sits in each spot on your festival tables, incl. linked items from other vendors
     📺 Live        — embed your YouTube / Twitch / Kick / Facebook / Instagram live stream (optional password)
     🏪 Shop & slot — daily slot budget (level discount, lot popularity), lot, extensions, look, post office, settings
     ⭐ Trust       — your trust score, reviews, community verifications
     🏛️ Merlin     — (admin) Merlin's Mineral Shop inventory shown in your vendor shop / tent
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMVendorsMe) return;
  var TABS = [['orders', '📦 Orders'], ['new', '➕ New listing'], ['import', '⚡ Import'], ['list', '🧾 Listings'], ['tent', '⛺ Tent layout'], ['live', '📺 Live'], ['shop', '🏪 Shop & slot'], ['trust', '⭐ Trust']];
  var SLOTS = [['front', 'Front *'], ['back', 'Back'], ['scale', 'With scale'], ['uv', 'Under UV'], ['extra1', 'Extra 1'], ['extra2', 'Extra 2'], ['extra3', 'Extra 3']];
  var CSS = '.tvm-tabs{display:flex;gap:6px;overflow-x:auto;margin:0 0 12px;padding-bottom:4px}.tvm-tabs button{flex:none;min-height:42px;padding:6px 12px;border-radius:20px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.05);color:#ddd;cursor:pointer;font-size:13px}.tvm-tabs button.on{background:#ffd86b;color:#1a1200;border-color:#ffd86b;font-weight:800}'
    + '.tvm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.tvm-attr{display:flex;gap:8px;align-items:flex-start;padding:8px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);cursor:pointer;font-size:12.5px}.tvm-attr.on{border-color:#ffd86b;background:rgba(255,216,107,.1)}'
    + '.tvm-pin{font:900 26px ui-monospace,Consolas,monospace;letter-spacing:4px;color:#ffd86b;background:#120c1a;border:2px dashed #ffd86b;border-radius:10px;padding:6px 12px;display:inline-block;margin:4px 0}'
    + '.tvm-slot{border:1px dashed rgba(255,216,107,.4);border-radius:10px;padding:6px;min-height:58px;font-size:12px;display:flex;flex-direction:column;gap:4px}.tvm-slot select{width:100%;padding:6px;border-radius:8px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)}'
    + '.tvm-ph{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px}.tvm-ph label{display:flex;flex-direction:column;align-items:center;justify-content:center;height:96px;border-radius:10px;border:1px dashed rgba(255,255,255,.3);background:#151220 center/cover no-repeat;cursor:pointer;font-size:11px;color:#ccc;text-align:center}'
    + '.tvm-two{display:grid;grid-template-columns:1fr 1fr;gap:6px}@media(max-width:520px){.tvm-two{grid-template-columns:1fr}}';
  function css() { if (d.getElementById('tvm-css')) return; var s = d.createElement('style'); s.id = 'tvm-css'; s.textContent = CSS; d.head.appendChild(s); }
  var S = { tab: 'orders', draft: null, imp: null };

  function render(body, r, go, H) {
    css(); var V = r.vendor, C = r.cfg || {}, esc = H.esc;
    if (V.admin && !TABS.some(function (t) { return t[0] === 'merlin'; })) TABS.push(['merlin', '🏛️ Merlin inventory']);
    var L = r.listings || [], orders = L.filter(function (x) { return ['sold', 'pending_paypal', 'shipped'].indexOf(x.status) >= 0; });
    var head = '<div class="tmv-box" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' + H.logoHtml(V) + '<div style="flex:1;min-width:160px"><b style="color:#ffd86b;font-size:16px">' + esc(V.shopName || 'My shop') + '</b>'
      + '<div class="tms-m">' + (V.admin ? '🛡️ Admin shop — always open' : V.active ? '✅ Open until <b>' + esc(String(V.paidUntil).slice(0, 10)) + '</b>' : '<b style="color:#ff8a8a">Closed</b> — buy days in 🏪 Shop &amp; slot') + ' · 🛡️ trust <b style="color:' + (r.trust >= 70 ? '#7cff9b' : r.trust >= 40 ? '#ffd86b' : '#ff8a8a') + '">' + (r.trust == null ? '—' : r.trust) + '</b>'
      + (r.pending ? ' · 🧾 ' + r.pending + ' awaiting review' : '') + (orders.length ? ' · 📦 ' + orders.length + ' to handle' : '') + '</div></div><button class="tms-btn alt" id="tvm-view" style="margin:0">View my shop →</button><button class="tms-btn alt" id="tvm-fest" style="margin:0">🎪 Festival</button></div>';
    var tabs = '<div class="tvm-tabs">' + TABS.map(function (t) { return '<button data-t="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '">' + t[1] + (t[0] === 'orders' && orders.length ? ' (' + orders.length + ')' : '') + '</button>'; }).join('') + '</div>';
    /* 🚀 quick start: the few steps from approved to selling live in the festival — each opens the right tab */
    var tq = r.tentScreen || {}, steps = [
      ['shop', '🏷️ Name your shop & add a logo', !!(V.shopName && V.logo)],
      [V.admin ? 'merlin' : 'new', '📸 List your first piece', L.some(function (x) { return x.status === 'live'; }) || !!(V.admin && (r.merlin || []).length)],
      ['shop', '📅 Open your shop slot', !!(V.active || V.admin)],
      ['tent', '⛺ Choose what is on your tent tables', !!(V.tent && Array.isArray(V.tent.slots) && V.tent.slots.some(Boolean))],
      ['live', '📺 Put a video or live show on your big screen', !!(tq.url || (V.stream && V.stream.live))],
      ['fest', '🎪 Walk into your tent (tap your screen there to go live or start an auction)', (function () { try { return localStorage.getItem('tmvFestSeen') === '1'; } catch (_) { return false; } })()]];
    var left = steps.filter(function (x) { return !x[2]; }).length, hideQs = (function () { try { return localStorage.getItem('tmvQsHide') === '1'; } catch (_) { return false; } })();
    var qs = left && !hideQs ? '<div class="tmv-box" style="border-color:#7cff9b"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="color:#7cff9b">🚀 Quick start — ' + (steps.length - left) + ' of ' + steps.length + ' done</b><button class="tms-btn alt" id="tvm-qsx" style="margin:0;min-height:30px;padding:2px 10px">Hide</button></div>'
      + steps.map(function (x) { return '<div class="tmv-row" style="cursor:pointer" data-qs="' + x[0] + '"><span style="font-size:18px">' + (x[2] ? '✅' : '⬜') + '</span><span style="flex:1' + (x[2] ? ';opacity:.6' : '') + '">' + x[1] + '</span>' + (x[2] ? '' : '<span class="tms-m">→</span>') + '</div>'; }).join('') + '</div>' : '';
    body.innerHTML = H.bought(r) + head + qs + tabs + '<div id="tvm-body"></div>';
    body.querySelectorAll('[data-qs]').forEach(function (b) { b.onclick = function () { var t = b.getAttribute('data-qs'); if (t === 'fest') { try { localStorage.setItem('tmvFestSeen', '1'); } catch (_) {} H.festival(); return; } S.tab = t; render(body, r, go, H); }; });
    var qx = body.querySelector('#tvm-qsx'); if (qx) qx.onclick = function () { try { localStorage.setItem('tmvQsHide', '1'); } catch (_) {} render(body, r, go, H); };
    body.querySelectorAll('.tvm-tabs [data-t]').forEach(function (b) { b.onclick = function () { S.tab = b.getAttribute('data-t'); render(body, r, go, H); }; });
    body.querySelector('#tvm-view').onclick = function () { go('vshop:' + H.me().userId); };
    body.querySelector('#tvm-fest').onclick = function () { try { localStorage.setItem('tmvFestSeen', '1'); } catch (_) {} H.festival(); };
    H.bindBought(body);
    var tb = body.querySelector('#tvm-body'), again = function () { H.reload(); };
    ({ orders: tabOrders, new: tabNew, import: tabImport, list: tabList, tent: tabTent, live: tabLive, shop: tabShop, trust: tabTrust, merlin: tabMerlin }[S.tab] || tabOrders)(tb, r, H, again, go);
  }

  /* ── 📦 orders ── */
  function tabOrders(tb, r, H, again) {
    var esc = H.esc, L = (r.listings || []), O = L.filter(function (x) { return ['sold', 'pending_paypal', 'shipped', 'received'].indexOf(x.status) >= 0; });
    if (!O.length) { tb.innerHTML = '<div class="tmv-box"><div class="tms-note">No orders yet. When something sells you\'ll see the buyer\'s address and a 9-digit PIN here — write the PIN on the back of the paper specimen tag you ship with it. The buyer enters it when the piece arrives, and that moves the Specimen Card to them.</div></div>'; return; }
    tb.innerHTML = '<div class="tmv-box"><h4>📦 Orders</h4>' + O.map(function (o) { var s = o.shipping || {}, rv = (o.reviews || []).filter(function (x) { return x.role === 'seller'; })[0];
      return '<div class="tmv-row" style="align-items:flex-start"><div style="flex:1;min-width:200px"><b>' + esc(o.title) + '</b> <span class="tmv-tag">' + ({ sold: '✅ paid — ship it', pending_paypal: '💳 PayPal to confirm', shipped: '📦 shipped', received: '📬 delivered' }[o.status] || esc(o.status)) + '</span>'
        + '<div class="tms-m">To: ' + esc([s.name, s.line1, s.line2, s.city, s.state, s.postal, s.country].filter(Boolean).join(', ')) + ' · buyer ' + esc(o.buyerName || '') + (o.payment ? ' · ' + esc(o.payment.method) : '') + '</div>'
        + (o.escrow ? '<div class="tms-m" style="margin-top:4px">💰 ⚡' + o.escrow.paidNowTm + ' paid to you at the sale (½ + shipping) · ' + (o.escrow.status === 'held' ? '<b style="color:#ffcf7a">⚡' + o.escrow.heldTm + ' held in escrow</b> — released automatically when the buyer confirms delivery' : o.escrow.status === 'released' ? '<span style="color:#7cff9b">✅ ⚡' + o.escrow.releasedTm + ' escrow released</span>' : '↩️ refunded') + '</div>' : '')
        + (o.pin ? '<div class="tms-m" style="margin-top:4px">🔐 Write this PIN on the back of the specimen tag:</div><div class="tvm-pin">' + esc(o.pin.replace(/(\d{3})(?=\d)/g, '$1 ')) + '</div>' : '')
        + (o.trackingNo ? '<div class="tms-m">Tracking: ' + esc((o.carrier ? o.carrier + ' ' : '') + o.trackingNo) + '</div>' : '') + (o.receivedAt ? '<div class="tms-m">Delivered ' + esc(String(o.receivedAt).slice(0, 10)) + '</div>' : '') + '</div>'
        + '<div style="display:flex;gap:6px;flex-wrap:wrap">' + (o.status === 'pending_paypal' ? '<button class="tms-btn" data-ppok="' + esc(o.id) + '" style="min-height:36px;padding:4px 10px">Payment received</button><button class="tms-btn alt" data-ppno="' + esc(o.id) + '" style="min-height:36px;padding:4px 10px">Not received</button>' : '')
        + (o.status === 'sold' ? '<button class="tms-btn" data-ship="' + esc(o.id) + '" style="min-height:36px;padding:4px 10px">📦 Mark shipped</button>' : '')
        + (/^(sold|shipped)$/.test(o.status) ? '<button class="tms-btn alt" data-oed="' + esc(o.id) + '" style="min-height:36px;padding:4px 10px">✏️ Address / tracking</button>' : '')
        + (o.status === 'shipped' ? '<button class="tms-btn alt" data-unship="' + esc(o.id) + '" style="min-height:36px;padding:4px 10px">↩️ Not shipped yet</button>' : '')
        + (o.status === 'received' && !rv ? '<button class="tms-btn alt" data-rv="' + esc(o.id) + '" style="min-height:36px;padding:4px 10px">⭐ Review the buyer</button>' : '') + '</div></div>'; }).join('') + '</div>';
    tb.querySelectorAll('[data-ppok],[data-ppno]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-ppok') || b.getAttribute('data-ppno'); H.post('/vendors/paypal/confirm', { id: id, reject: b.hasAttribute('data-ppno') }).then(function (x) { H.toast(x.message, 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); }; });
    tb.querySelectorAll('[data-ship]').forEach(function (b) { b.onclick = function () { var cr = prompt('Carrier (USPS, UPS, FedEx…):', 'USPS'); if (cr === null) return; var t = prompt('Tracking number (optional):', ''); if (t === null) return; H.post('/vendors/shipped', { id: b.getAttribute('data-ship'), carrier: cr, trackingNo: t }).then(function (x) { H.toast(x.message, 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); }; });
    tb.querySelectorAll('[data-oed]').forEach(function (b) { b.onclick = function () { var o = O.find(function (x) { return x.id === b.getAttribute('data-oed'); }) || {}, s = o.shipping || {}, ask = function (l, v) { return prompt(l, v || ''); };
      var nm = ask('Ship to — name:', s.name); if (nm === null) return; var l1 = ask('Address line 1:', s.line1); if (l1 === null) return; var l2 = ask('Address line 2:', s.line2); if (l2 === null) return;
      var ci = ask('City:', s.city); if (ci === null) return; var st = ask('State / region:', s.state); if (st === null) return; var pc = ask('ZIP / postal code:', s.postal); if (pc === null) return; var co = ask('Country:', s.country || 'US'); if (co === null) return;
      var cr = ask('Carrier (USPS, UPS, FedEx…):', o.carrier); if (cr === null) return; var tn = ask('Tracking number:', o.trackingNo); if (tn === null) return;
      H.post('/vendors/order', { id: o.id, shipping: { name: nm, line1: l1, line2: l2, city: ci, state: st, postal: pc, country: co }, carrier: cr, trackingNo: tn }).then(function (x) { H.toast(x.message, 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); }; });
    tb.querySelectorAll('[data-unship]').forEach(function (b) { b.onclick = function () { if (!confirm('Put this order back to "paid — to ship"?')) return; H.post('/vendors/order', { id: b.getAttribute('data-unship'), unship: true }).then(function (x) { H.toast(x.message, 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); }; });
    tb.querySelectorAll('[data-rv]').forEach(function (b) { b.onclick = function () { H.reviewDialog(b.getAttribute('data-rv'), 'the buyer', again); }; });
  }

  /* ── ➕ new listing (same schema as the admin Mineral Shop) ── */
  function tabNew(tb, r, H, again) {
    if (!w.TMListKit && !S._kitLoading) { S._kitLoading = true; var ks = d.createElement('script'); ks.src = './tm-listing-kit.js?v=' + (w.CFG_BUILD || '1'); ks.onload = ks.onerror = function () { again(); }; d.head.appendChild(ks); tb.innerHTML = '<div class="tms-note">Loading…</div>'; return; }
    var K = w.TMListKit, esc = H.esc, A = r.attrs || {}, D = S.draft || { attributes: [] }, edit = !!D.id;
    var f = function (k, label, type, ph, extra) { return '<label>' + label + '<input data-f="' + k + '" type="' + (type || 'text') + '"' + (type === 'number' ? ' step="any"' : '') + ' placeholder="' + esc(ph || '') + '" value="' + esc(D[k] == null ? '' : D[k]) + '"' + (extra || '') + '></label>'; };
    tb.innerHTML = '<div class="tmv-box"><h4>' + (edit ? '✏️ Edit listing' : '➕ New real specimen') + '</h4><div class="tms-note">Real specimens only — they ship from you. Listings from new vendors are checked by the team before they go live; trusted vendors (trust ' + ((r.cfg || {}).autoApproveTrust || 70) + '+) go live straight away.</div>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:8px 0;padding:8px;border-radius:10px;border:1px solid rgba(124,255,155,.3);background:rgba(124,255,155,.06)"><b style="color:#7cff9b">Type</b><select id="tvm-type" style="padding:8px;border-radius:8px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)"><option value="">— choose —</option>' + (K ? K.TYPES.map(function (t) { return '<option value="' + t[0] + '"' + ((D.form || S.lastForm) === t[0] ? ' selected' : '') + '>' + esc(t[1]) + '</option>'; }).join('') : '') + '</select>'
      + (edit ? '' : '<select id="tvm-clone" style="flex:1;min-width:200px;padding:8px;border-radius:8px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)"></select>') + '<span class="tms-note" style="flex-basis:100%">Pick the type, then clone one of your recent listings of it — usually only the weight, size, locality and photos change.</span></div>'
      + '<div class="tmv-f">' + f('title', 'Name *', 'text', 'Veracruz Amethyst cluster') + '<div class="tvm-two">' + f('species', 'Species', 'text', 'Quartz (amethyst)') + f('variety', 'Variety', 'text', 'phantom') + '</div>'
      + '<div class="tvm-two">' + f('locality', 'Locality', 'text', 'Las Vigas, Veracruz') + f('region', 'State / region', 'text', 'Veracruz') + '</div><div class="tvm-two">' + f('country', 'Country', 'text', 'Mexico') + '<label>Size (L × W × H)<div id="tvm-dim"></div></label>' + '</div>'
      + '<div class="tvm-two">' + f('lat', 'Locality latitude (optional)', 'number', '19.64') + f('lng', 'Locality longitude (optional)', 'number', '-97.1') + '</div>'
      + '<div class="tvm-two">' + '<label>Weight<div id="tvm-wt"></div></label>' + f('shipsTo', 'Ships to', 'text', 'United States') + '</div>'
      + '<div class="tvm-two">' + f('priceUsd', 'Price (USD) *', 'number', '49.99') + f('shippingUsd', 'Shipping (USD, 0 = free)', 'number', '0') + '</div>'
      + '<label>Description<textarea data-f="desc" rows="4" maxlength="2000">' + esc(D.desc || '') + '</textarea></label><label>Provenance (where it came from, ex-collections…)<textarea data-f="provenance" rows="2" maxlength="600">' + esc(D.provenance || '') + '</textarea></label>'
      + '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="tvm-share" style="width:auto"' + (D.shareable === false ? '' : ' checked') + '> Shareable — partner &amp; linking vendors may show it in their tents</label></div>'
      + '<h4 style="margin-top:12px">✨ Special attributes</h4><div class="tms-note">Each one costs a one-off fee (paid in Energy, goes to the stability reserve) and raises the piece\'s rarity and value. Only claim what is true — buyers and other vendors can verify listings, and false claims cost trust.</div>'
      + '<div class="tvm-grid" style="margin-top:6px">' + Object.keys(A).map(function (k) { var a = A[k], on = D.attributes.indexOf(k) >= 0, had = (D._had || []).indexOf(k) >= 0;
          return '<div class="tvm-attr' + (on ? ' on' : '') + '" data-a="' + k + '"><span style="font-size:20px">' + a.icon + '</span><span><b>' + esc(a.name) + '</b><br><span class="tms-m">' + (had ? 'already paid' : '$' + a.usd) + ' · +' + Math.round(a.value * 100) + '% value · rarity +' + a.rarity + '</span></span></div>'; }).join('') + '</div>'
      + '<div class="tms-note" id="tvm-acost" style="margin-top:6px"></div>'
      + '<h4 style="margin-top:12px">📷 Photos</h4><div class="tms-note">' + (edit ? 'Tap a slot to add or replace a photo (resized in your browser).' : 'Save the listing first, then add photos here (front is required to go live in the festival).') + '</div>'
      + (edit ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button class="tms-btn" id="tvm-cam" style="margin:0;background:rgba(107,63,160,.5)">📸 Photo station</button><label class="tms-btn alt" style="margin:0;cursor:pointer">📁 Add many<input type="file" accept="image/*" multiple id="tvm-many" style="display:none"></label></div>' : '')
      + (edit ? '<div class="tvm-ph" style="margin-top:6px">' + SLOTS.map(function (s) { var u = (D.photos || {})[s[0]]; return '<label style="' + (u ? 'background-image:url(\'' + esc(u) + '\');' : '') + '">' + (u ? '' : '📷<br>') + s[1] + '<input type="file" accept="image/*" data-slot="' + s[0] + '" style="display:none"></label>'; }).join('') + '</div>' : '')
      + '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="tms-btn" id="tvm-save" style="flex:1">' + (edit ? '💾 Save changes' : '➕ Create listing') + '</button><button class="tms-btn alt" id="tvm-snext" title="Save, then start the next one with the same details">💾 Save &amp; next</button>' + (edit ? '<button class="tms-btn alt" id="tvm-newd">New blank listing</button>' : '') + '</div></div>';
    var cost = function () { var add = D.attributes.filter(function (k) { return (D._had || []).indexOf(k) < 0; }), usd = add.reduce(function (t, k) { return t + A[k].usd; }, 0), val = D.attributes.reduce(function (t, k) { return t + A[k].value; }, 0);
      tb.querySelector('#tvm-acost').innerHTML = D.attributes.length ? '✨ ' + D.attributes.length + ' attribute' + (D.attributes.length > 1 ? 's' : '') + ' · value ×' + (1 + val).toFixed(2) + (usd ? ' · to pay now: <b>$' + usd + '</b>' : '') : 'No attributes selected.'; };
    cost();
    tb.querySelectorAll('[data-a]').forEach(function (el) { el.onclick = function () { var k = el.getAttribute('data-a'), i = D.attributes.indexOf(k); if (i >= 0) D.attributes.splice(i, 1); else D.attributes.push(k); el.classList.toggle('on'); cost(); }; });
    var WT = K ? K.weightUI(tb.querySelector('#tvm-wt'), { g: D.weightG, ct: D.weightCt, unit: D.weightUnit || (K.GEMMY[D.form] ? 'ct' : null) }) : null, DM = K ? K.dimsUI(tb.querySelector('#tvm-dim'), D.dims || {}) : null;
    var read = function () { var o = {}; tb.querySelectorAll('[data-f]').forEach(function (i) { o[i.getAttribute('data-f')] = i.value; }); o.shareable = tb.querySelector('#tvm-share').checked; o.attributes = D.attributes.slice();
      o.form = tb.querySelector('#tvm-type').value || ''; if (WT) { var wt = WT.get(); o.weightG = wt.weightG; o.weightCt = wt.weightCt; o.weightUnit = wt.unit; } if (DM) { var dm = DM.get(); o.dims = { l: dm.l, w: dm.w, h: dm.h }; } return o; };
    var KEEPV = ['title', 'species', 'variety', 'locality', 'region', 'country', 'lat', 'lng', 'shipsTo', 'priceUsd', 'shippingUsd', 'desc', 'provenance', 'form', 'shareable'];
    var cloneV = function (x) { var o = { attributes: [] }; KEEPV.forEach(function (k) { if (x[k] != null) o[k] = x[k]; }); return o; };
    var ty = tb.querySelector('#tvm-type'), cl = tb.querySelector('#tvm-clone');
    var paintClone = function () { if (!cl || !K) return; K.recentSelect(cl, (r.listings || []).filter(function (x) { return x.kind === 'real'; }), ty.value || null, function (x) { return x.title + (x.locality ? ' · ' + x.locality : '') + (x.weightG ? ' · ' + K.fmtWeight(x.weightG, x.weightCt, K.GEMMY[x.form]) : ''); },
      function (x) { S.lastForm = ty.value; S.draft = Object.assign(cloneV(x), { form: ty.value || x.form }); again(); H.toast('Cloned — set the weight, size and photos', 'success'); }); };
    ty.onchange = function () { S.lastForm = ty.value; D.form = ty.value; S.draft = D; paintClone(); }; paintClone();
    var snext = tb.querySelector('#tvm-snext'); if (snext) snext.onclick = function () { var b = read(), btn = this; btn.disabled = true; if (D.id) b.id = D.id; b.kind = 'real';
      H.post('/vendors/listing', b).then(function (x) { H.toast(x.message + ' — next one ready', 'success'); S.lastForm = b.form; S.draft = cloneV(Object.assign({}, b, x.listing)); delete S.draft.id; again(); }).catch(function (e) { btn.disabled = false; H.toast(e.message, 'error'); }); };
    var upMany = function (map) { var keys = Object.keys(map || {}); return keys.reduce(function (p, k) { return p.then(function () { return H.post('/vendors/listing/photo', { id: D.id, slot: k, dataUrl: map[k] }).then(function (x) { D.photos = D.photos || {}; D.photos[k] = x.url; }); }); }, Promise.resolve())
      .then(function () { if (keys.length) { H.toast('📷 ' + keys.length + ' photo' + (keys.length > 1 ? 's' : '') + ' added', 'success'); S.draft = D; again(); } }); };
    var cam = tb.querySelector('#tvm-cam'); if (cam) cam.onclick = function () { K.photoStation(SLOTS, D.photos || {}, { title: D.title }).then(upMany).catch(function (e) { H.toast(e.message, 'error'); }); };
    var many = tb.querySelector('#tvm-many'); if (many) many.onchange = function () { var F = Array.prototype.slice.call(this.files || []), P = D.photos || {}, empty = SLOTS.map(function (q) { return q[0]; }).filter(function (k) { return !P[k]; }); this.value = '';
      Promise.all(F.slice(0, empty.length).map(function (fl, i) { return K.shrink(fl).then(function (u) { return [empty[i], u]; }); })).then(function (pairs) { var m = {}; pairs.forEach(function (q) { m[q[0]] = q[1]; }); return upMany(m); }).catch(function (e) { H.toast(e.message, 'error'); }); };
    tb.querySelectorAll('[data-f]').forEach(function (i) { i.oninput = function () { D[i.getAttribute('data-f')] = i.value; S.draft = D; }; });
    tb.querySelector('#tvm-save').onclick = function () { var b = read(), btn = this; btn.disabled = true; if (D.id) b.id = D.id; b.kind = 'real';
      H.post('/vendors/listing', b).then(function (x) { H.toast(x.message, 'success'); S.draft = Object.assign({}, x.listing, { attributes: (x.listing.attributes || []).slice(), _had: (x.listing.attributes || []).slice(), title: x.listing.title }); again(); })
        .catch(function (e) { btn.disabled = false; H.toast(e.message, 'error'); }); };
    var nd = tb.querySelector('#tvm-newd'); if (nd) nd.onclick = function () { S.draft = null; again(); };
    tb.querySelectorAll('[data-slot]').forEach(function (inp) { inp.onchange = function () { var fl = inp.files && inp.files[0]; if (!fl) return; var slot = inp.getAttribute('data-slot');
      H.shrink(fl, 1600, 0.86).then(function (u) { return H.post('/vendors/listing/photo', { id: D.id, slot: slot, dataUrl: u }); }).then(function (x) { D.photos = D.photos || {}; D.photos[slot] = x.url; H.toast('📷 Photo added', 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); }; });
  }

  /* ── ⚡ quick import: from a link, or from the listings file Etsy / eBay / any spreadsheet gives you ── */
  /** a small CSV reader (quoted fields, commas and line breaks inside quotes) */
  function parseCsv(t) { var rows = [], row = [], f = '', q = false, i = 0, c; t = String(t || '').replace(/^﻿/, '');
    var sep = (t.split('\n')[0].match(/\t/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? '\t' : ',';
    for (; i < t.length; i++) { c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === sep) { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(function (x) { return x.trim(); })) rows.push(row); row = []; } else f += c; }
    row.push(f); if (row.some(function (x) { return x.trim(); })) rows.push(row); return rows; }
  var SPECIES = ['amethyst', 'quartz', 'citrine', 'fluorite', 'calcite', 'pyrite', 'garnet', 'tourmaline', 'beryl', 'emerald', 'aquamarine', 'agate', 'jasper', 'opal', 'malachite', 'azurite', 'chrysocolla', 'turquoise', 'sapphire', 'ruby', 'topaz', 'labradorite', 'obsidian', 'selenite', 'gypsum', 'barite', 'celestite', 'apatite', 'wulfenite', 'vanadinite', 'rhodochrosite', 'smithsonite', 'galena', 'sphalerite', 'hematite', 'magnetite', 'kyanite', 'jade', 'peridot', 'moonstone', 'sodalite', 'lapis', 'carnelian', 'chalcedony', 'geode', 'petrified wood', 'meteorite'];
  function guessSp(t) { var l = String(t || '').toLowerCase(), h = SPECIES.filter(function (x) { return l.indexOf(x) >= 0; })[0]; return h ? h.replace(/\b\w/g, function (c) { return c.toUpperCase(); }) : ''; }
  /** turn a listings file into import rows — Etsy (TITLE, PRICE, IMAGE1…), eBay (Title, Start price / Current price, Item photo URL), or any sheet with title / price / photo columns */
  function itemsFromCsv(text) { var R = parseCsv(text); if (R.length < 2) return { items: [], error: 'That file has no rows.' };
    var H0 = R[0].map(function (h) { return h.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); });
    function col(re) { for (var i = 0; i < H0.length; i++) if (re.test(H0[i])) return i; return -1; }
    var cT = col(/^(title|name|item title|product name|listing title)$/), cD = col(/^(description|body html|body|details|item description)$/), cP = col(/^(price|start price|current price|buy it now price|variant price|sale price|price usd|amount)$/),
      cC = col(/^(currency code|currency)$/), cS = col(/^(sku|custom label sku|custom label|item number)$/), cSp = col(/^(species|mineral)$/), cL = col(/^(locality|location|origin)$/), cSh = col(/^(shipping|shipping usd|shipping cost)$/);
    var cI = []; H0.forEach(function (h, i) { if (/^(image ?\d*|image src|image url|photo ?\d*|photo url|picture url|item photo url|pic ?url|images)$/.test(h)) cI.push(i); });
    if (cT < 0) return { items: [], error: 'I could not find a “Title” column in that file. The first row should name the columns (for example: Title, Price, Description, Image1).' };
    var out = R.slice(1).map(function (r) { var title = (r[cT] || '').trim(); if (!title) return null; var desc = cD >= 0 ? String(r[cD] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
      var imgs = []; cI.forEach(function (i) { String(r[i] || '').split(/[|\s]+/).forEach(function (u) { if (/^https?:\/\//i.test(u) && imgs.indexOf(u) < 0) imgs.push(u); }); });
      return { title: title.slice(0, 90), desc: desc.slice(0, 2000), priceUsd: cP >= 0 ? Number(String(r[cP] || '').replace(/[^0-9.]/g, '')) || null : null, currency: cC >= 0 && r[cC] ? String(r[cC]).trim().toUpperCase() : 'USD', images: imgs.slice(0, 6),
        species: (cSp >= 0 && r[cSp]) || guessSp(title + ' ' + desc), locality: cL >= 0 ? String(r[cL] || '').trim().slice(0, 120) : '', shippingUsd: cSh >= 0 ? Number(String(r[cSh] || '').replace(/[^0-9.]/g, '')) || 0 : undefined, sku: cS >= 0 ? r[cS] : null }; }).filter(Boolean);
    return { items: out.slice(0, 300) }; }
  function tabImport(tb, r, H, again) {
    var esc = H.esc, I = S.imp;
    tb.innerHTML = '<div class="tmv-box"><h4>⚡ Fill your shop in minutes</h4><div class="tms-note" style="font-size:14px;line-height:1.55">You don\'t have to type every piece in again. Pick <b>one</b> of the two easy ways:</div>'
      + '<div class="tmv-box" style="margin-top:8px"><h4 style="font-size:15px">1️⃣ Paste a link</h4><div class="tms-note">Copy the web address of one of your pieces — or of your whole shop page — from <b>your own website or a Shopify / Square / WooCommerce shop</b>, and paste it here. Then press <b>Read the page</b>.</div>'
      + '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><input id="tvm-url" placeholder="https://yourshop.com/products/…" style="flex:1;min-width:220px;padding:12px;font-size:15px;border-radius:10px;border:1px solid rgba(255,216,107,.35);background:#151220;color:#fff" value="' + esc((I && I.url) || '') + '"><button class="tms-btn" id="tvm-go" style="margin:0;min-height:46px;font-size:15px">🔎 Read the page</button></div></div>'
      + '<div class="tmv-box"><h4 style="font-size:15px">2️⃣ Sell on Etsy or eBay? Upload your listings file</h4><div class="tms-note">Etsy and eBay don\'t let other websites read their pages, but they give you a file of all your listings:<br>• <b>Etsy:</b> Shop Manager → Settings → Options → <b>Download Data</b> → “Download CSV” (Currently for sale listings).<br>• <b>eBay:</b> Seller Hub → Reports → Downloads → <b>Active listings</b>.<br>• <b>Any spreadsheet</b> saved as CSV with a Title and Price column (and photo links if you have them).</div>'
      + '<label class="tms-btn alt" style="display:inline-flex;align-items:center;gap:6px;margin-top:8px;min-height:46px;font-size:15px;cursor:pointer">📄 Choose my listings file<input id="tvm-csv" type="file" accept=".csv,.tsv,.txt,text/csv" style="display:none"></label></div>'
      + '<div id="tvm-found" style="margin-top:10px"></div></div>';
    var found = tb.querySelector('#tvm-found');
    function show() { if (!I || !I.items) return; var n = I.items.filter(function (x) { return x._on !== false; }).length;
      found.innerHTML = '<div class="tms-note" style="font-size:14px">✅ Found <b>' + I.items.length + '</b> piece' + (I.items.length === 1 ? '' : 's') + '. Check each title and the price in US dollars, untick anything you don\'t want, then press the gold button at the bottom.</div>' + I.items.map(function (it, i) {
        return '<div class="tmv-row"><input type="checkbox" data-pick="' + i + '" style="width:22px;height:22px"' + (it._on !== false ? ' checked' : '') + '>' + (it.images && it.images[0] ? '<img src="' + esc(it.images[0]) + '" style="width:54px;height:54px;object-fit:cover;border-radius:8px">' : '<span style="font-size:30px">📦</span>')
          + '<div style="flex:1;min-width:160px"><input data-it="' + i + '" data-k="title" value="' + esc(it.title) + '" style="width:100%;padding:6px;border-radius:8px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)"><div class="tms-m">' + esc((it.desc || '').slice(0, 120)) + (it.currency && it.currency !== 'USD' ? ' · listed in ' + esc(it.currency) + ' — enter USD' : '') + (it.images && it.images.length > 1 ? ' · ' + it.images.length + ' photos' : '') + '</div></div>'
          + '<input data-it="' + i + '" data-k="species" value="' + esc(it.species || '') + '" placeholder="mineral" style="width:110px;padding:6px;border-radius:8px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)"><input data-it="' + i + '" data-k="priceUsd" type="number" step="0.01" value="' + esc(it.priceUsd || '') + '" placeholder="$ price" style="width:90px;padding:6px;border-radius:8px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)">' + (it.priceUsd ? '' : '<span class="tms-m" style="color:#ffcf7a">needs a price</span>') + '</div>'; }).join('')
        + '<button class="tms-btn" id="tvm-imp" style="width:100%;margin-top:8px;min-height:52px;font-size:16px">⚡ Add ' + n + ' piece' + (n === 1 ? '' : 's') + ' to my shop</button><div id="tvm-prog" class="tms-note"></div>';
      found.querySelectorAll('[data-it]').forEach(function (inp) { inp.oninput = function () { I.items[+inp.getAttribute('data-it')][inp.getAttribute('data-k')] = inp.value; }; });
      found.querySelectorAll('[data-pick]').forEach(function (c) { c.onchange = function () { I.items[+c.getAttribute('data-pick')]._on = c.checked; show(); }; });
      found.querySelector('#tvm-imp').onclick = function () { var pick = I.items.filter(function (x) { return x._on !== false; }), btn = this, prog = found.querySelector('#tvm-prog'); if (!pick.length) return;
        var noPrice = pick.filter(function (x) { return !(Number(x.priceUsd) >= 1); }).length; if (noPrice && !confirm(noPrice + ' piece' + (noPrice > 1 ? 's have' : ' has') + ' no price and will be skipped. Continue?')) return;
        btn.disabled = true; var done = 0, made = 0, msgs = [];
        (function next() { var batch = pick.slice(done, done + 12); if (!batch.length) { H.toast('⚡ ' + made + ' piece' + (made === 1 ? '' : 's') + ' added to your shop.' + (msgs.length ? ' ' + msgs[msgs.length - 1] : ''), 'success'); S.imp = null; S.tab = 'list'; again(); return; }
          btn.textContent = 'Copying pieces and photos… ' + done + ' of ' + pick.length; prog.textContent = 'Please keep this window open — photos are copied into your shop.';
          H.post('/vendors/import/commit', { items: batch }).then(function (x) { done += batch.length; made += (x.ids || []).length; if (x.message) msgs.push(x.message); next(); })
            .catch(function (e) { btn.disabled = false; btn.textContent = '⚡ Try again'; prog.textContent = ''; H.toast(e.message, 'error'); }); })(); };
    }
    show();
    tb.querySelector('#tvm-go').onclick = function () { var u = tb.querySelector('#tvm-url').value.trim(), btn = this; if (!u) { H.toast('Paste a link first.', 'error'); return; } if (!/^https?:\/\//i.test(u)) u = 'https://' + u; btn.disabled = true; found.innerHTML = '<div class="tms-note">Reading the page… (a few seconds)</div>';
      H.post('/vendors/import/analyze', { url: u }).then(function (x) { I = S.imp = { url: u, items: x.items }; btn.disabled = false; show(); }).catch(function (e) { btn.disabled = false; found.innerHTML = '<div class="tms-note" style="color:#ff8a8a;font-size:14px">' + esc(e.message) + '</div>'; }); };
    tb.querySelector('#tvm-csv').onchange = function () { var f = this.files && this.files[0]; if (!f) return; if (f.size > 8 * 1024 * 1024) { H.toast('That file is too big (over 8 MB).', 'error'); return; }
      var rd = new FileReader(); rd.onload = function () { var o = itemsFromCsv(rd.result); if (o.error) { found.innerHTML = '<div class="tms-note" style="color:#ff8a8a;font-size:14px">' + esc(o.error) + '</div>'; return; } I = S.imp = { url: '', file: f.name, items: o.items }; show(); }; rd.readAsText(f); };
  }
  if (typeof window !== 'undefined') window.__tmvCsv = itemsFromCsv;   // test hook

  /* ── 🧾 listings ── */
  function tabList(tb, r, H, again) {
    var esc = H.esc, L = (r.listings || []).filter(function (x) { return ['live', 'pending_review', 'rejected', 'withdrawn', 'pending_checkout'].indexOf(x.status) >= 0; });
    var tag = { live: '🟢 live', pending_review: '🧾 awaiting review', rejected: '⛔ not approved', withdrawn: 'withdrawn', pending_checkout: '💳 in checkout' };
    var M = (r.merlin || []).filter(function (x) { return !x.hidden; }), cap = (r.vendor && r.vendor.capacity) || 6;
    tb.innerHTML = (r.merlin ? '<div class="tmv-box" style="border-color:#ffd86b"><h4>🏛️ From Merlin\'s Gem &amp; Mineral Shop</h4><div class="tms-note"><b>' + M.length + '</b> live specimen' + (M.length === 1 ? '' : 's') + ' from your Admin → Mineral Shop ' + (M.length === 1 ? 'is' : 'are') + ' already in your vendor shop and the directory automatically' + (M.length > cap ? ' — your festival tent shows ' + cap + ' of them at a time (pick which in ⛺ Tent layout; the rest are in the online shop)' : ' and on your festival tent tables') + '. They are managed in the Mineral Shop, so they don\'t appear in the list below.</div>'
      + (M.length ? '<div style="display:flex;gap:6px;overflow-x:auto;margin-top:8px">' + M.slice(0, 12).map(function (x) { return x.photo ? '<img src="' + esc(x.photo) + '" title="' + esc(x.name) + '" style="width:56px;height:56px;object-fit:cover;border-radius:8px;flex:none">' : ''; }).join('') + '</div>' : '')
      + '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><button class="tms-btn alt" id="tvm-gomerlin" style="min-height:34px">🏛️ See / hide them</button><button class="tms-btn alt" id="tvm-gotent" style="min-height:34px">⛺ Choose what is on the tables</button></div></div>' : '')
      + '<div class="tmv-box"><h4>🧾 My listings' + (r.merlin ? ' <span class="tms-m">(listed here in the vendor shop)</span>' : '') + '</h4>' + (L.map(function (x) { var ph = x.photos && x.photos.front;
      return '<div class="tmv-row">' + (ph ? '<img src="' + esc(ph) + '" style="width:48px;height:48px;object-fit:cover;border-radius:8px">' : '<span style="font-size:28px">📦</span>') + '<span style="flex:1;min-width:160px"><b>' + esc(x.title) + '</b> <span class="tmv-tag">' + (tag[x.status] || esc(x.status)) + '</span>'
        + (x.attributes && x.attributes.length ? ' <span class="tmv-tag">✨ ' + x.attributes.length + '</span>' : '') + (x.verifiedBy ? ' <span class="tmv-tag">✅ ' + x.verifiedBy + '</span>' : '') + (x.auction ? ' <span class="tmv-tag">🔨 ' + (x.auction.won ? 'won $' + x.auction.won.usd : x.auction.bids + ' bids · top $' + (x.auction.topUsd || x.auction.startUsd)) + '</span>' : '')
        + '<div class="tms-m">' + H.usd(x.priceUsd) + (x.species ? ' · ' + esc(x.species) : '') + (x.locality ? ' · ' + esc(x.locality) : '') + '</div></span>'
        + (x.status === 'live' || x.status === 'pending_review' || x.status === 'rejected' ? '<button class="tms-btn alt" data-ed="' + esc(x.id) + '" style="min-height:34px;padding:4px 10px">✏️ Edit / photos</button>' : '')
        + (x.status === 'live' && !x.auction ? '<button class="tms-btn alt" data-au="' + esc(x.id) + '" style="min-height:34px;padding:4px 10px">🔨 Auction</button>' : '')
        + (x.status === 'live' && x.auction && !x.auction.bids ? '<button class="tms-btn alt" data-auc="' + esc(x.id) + '" style="min-height:34px;padding:4px 10px">Cancel auction</button>' : '')
        + (x.status === 'live' ? '<button class="tms-btn alt" data-wd="' + esc(x.id) + '" style="min-height:34px;padding:4px 10px">Withdraw</button>' : '') + '</div>'; }).join('') || '<div class="tms-note">Nothing listed yet — use ➕ New listing or ⚡ Import.</div>') + '</div>';
    var gm = tb.querySelector('#tvm-gomerlin'); if (gm) gm.onclick = function () { S.tab = 'merlin'; again(); }; var gt = tb.querySelector('#tvm-gotent'); if (gt) gt.onclick = function () { S.tab = 'tent'; again(); };
    tb.querySelectorAll('[data-ed]').forEach(function (b) { b.onclick = function () { var x = (r.listings || []).find(function (y) { return y.id === b.getAttribute('data-ed'); }); S.draft = Object.assign({}, x, { attributes: (x.attributes || []).slice(), _had: (x.attributes || []).slice() }); S.tab = 'new'; again(); }; });
    tb.querySelectorAll('[data-wd]').forEach(function (b) { b.onclick = function () { if (!confirm('Withdraw this listing?')) return; H.post('/vendors/listing/withdraw', { id: b.getAttribute('data-wd') }).then(function (x) { H.toast(x.message, 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); }; });
    tb.querySelectorAll('[data-au]').forEach(function (b) { b.onclick = function () {   // 🔨 auction setup: ⚡ quick 1-minute · 📺 whole show · ⏱️ custom, optional hidden reserve
      var id = b.getAttribute('data-au'), row = b.closest('.tmv-row'), x = (r.listings || []).find(function (y) { return y.id === id; }) || {}, old = tb.querySelector('#tvm-aform'); if (old) old.remove();
      var live = !!(r.vendor.stream && r.vendor.stream.live), f = d.createElement('div'); f.id = 'tvm-aform'; f.className = 'tmv-box'; f.style.cssText = 'border-color:#ffd86b;margin:6px 0';
      var inp = 'padding:8px;border-radius:8px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)';
      f.innerHTML = '<b>🔨 Auction: ' + esc(x.title || '') + '</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center"><select id="tvm-amode" style="' + inp + '"><option value="quick">⚡ Quick — 60 seconds (live sales)</option><option value="show"' + (live ? '' : ' disabled') + '>📺 Whole show — ends when your stream ends' + (live ? '' : ' (go live first)') + '</option><option value="custom" selected>⏱️ Custom length</option></select>'
        + '<label class="tms-m" id="tvm-aminl">minutes <input id="tvm-amin" type="number" min="1" max="10080" value="30" style="width:80px;' + inp + '"></label>'
        + '<label class="tms-m">start $ <input id="tvm-astart" type="number" min="1" step="0.01" value="' + (Math.max(1, Math.round((x.priceUsd || 10) * 0.5))) + '" style="width:90px;' + inp + '"></label>'
        + '<label class="tms-m">reserve $ <input id="tvm-areserve" type="number" min="0" step="0.01" placeholder="none" style="width:90px;' + inp + '"></label></div>'
        + '<div class="tms-note" style="margin-top:4px">The reserve stays secret — bidders only see whether it\'s been met. If it isn\'t, nothing sells and you can run it again. A late bid adds time (10 s in quick auctions, 1 min otherwise).</div>'
        + '<div style="display:flex;gap:6px;margin-top:8px"><button class="tms-btn" id="tvm-ago" style="flex:1;margin:0">🔨 Start auction</button><button class="tms-btn alt" id="tvm-acx" style="margin:0">Cancel</button></div>';
      row.parentNode.insertBefore(f, row.nextSibling);
      var mode = f.querySelector('#tvm-amode'), ml = f.querySelector('#tvm-aminl'); mode.onchange = function () { ml.style.display = mode.value === 'custom' ? '' : 'none'; };
      f.querySelector('#tvm-acx').onclick = function () { f.remove(); };
      f.querySelector('#tvm-ago').onclick = function () { var bt = this, rs = f.querySelector('#tvm-areserve').value; bt.disabled = true;
        H.post('/vendors/auction', { id: id, mode: mode.value, minutes: +f.querySelector('#tvm-amin').value, startUsd: +f.querySelector('#tvm-astart').value, reserveUsd: rs ? +rs : undefined, live: true })
          .then(function (y) { H.toast(y.message, 'success'); again(); }).catch(function (e) { bt.disabled = false; H.toast(e.message, 'error'); }); };
    }; });
    tb.querySelectorAll('[data-auc]').forEach(function (b) { b.onclick = function () { H.post('/vendors/auction', { id: b.getAttribute('data-auc'), cancel: true }).then(function (x) { H.toast(x.message, 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); }; });
  }

  /* ── ⛺ tent layout: what sits in each spot, incl. linked items from other vendors ── */
  function tabTent(tb, r, H, again) {
    var esc = H.esc, V = r.vendor, cap = V.capacity || 6, slots = (V.tent && V.tent.slots) || [];
    tb.innerHTML = '<div class="tmv-box"><h4>⛺ Tent layout — ' + cap + ' spots</h4><div class="tms-note">Each table spot shows one piece — the 3D card on the table opens it. Spots are numbered from the entrance (odd = left table, even = right table). You can also place a piece from another vendor: it carries a 🔗 and opens their shop, so every sale here lifts the whole festival.</div><div class="tms-note" id="tvm-tload">Loading your items and the market…</div></div>';
    H.api().get('/vendors/listings?' + H.uq()).then(function (all) {
      var mineL = (all.listings || []).filter(function (x) { return x.vendorId === H.me().userId; }), others = (all.listings || []).filter(function (x) { return x.vendorId !== H.me().userId && x.shareable !== false; });
      var opt = function (cur) { return '<option value="">— empty —</option><optgroup label="My items">' + mineL.map(function (x) { return '<option value="' + esc(x.id) + '"' + (cur === x.id ? ' selected' : '') + '>' + esc(x.title) + ' · ' + H.usd(x.priceUsd) + '</option>'; }).join('') + '</optgroup>'
        + '<optgroup label="🔗 Link another vendor\'s item">' + others.map(function (x) { return '<option value="link:' + esc(x.id) + '"' + (cur === 'link:' + x.id ? ' selected' : '') + '>🔗 ' + esc(x.title) + ' (' + esc(x.shopName) + ')</option>'; }).join('') + '</optgroup>'; };
      var box = tb.querySelector('.tmv-box');
      box.querySelector('#tvm-tload').outerHTML = '<div class="tvm-grid" style="grid-template-columns:repeat(2,1fr);margin-top:8px">' + Array.from({ length: cap }, function (_, i) { return '<div class="tvm-slot"><b>' + (i % 2 ? '➡️ Right' : '⬅️ Left') + ' · spot ' + (i + 1) + '</b><select data-sl="' + i + '">' + opt(slots[i] || '') + '</select></div>'; }).join('') + '</div>'
        + '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="tms-btn" id="tvm-tsave" style="flex:1">💾 Save layout</button><button class="tms-btn alt" id="tvm-tauto">Auto-fill with my newest</button></div><div class="tms-note" style="margin-top:6px">Need more spots? Extend your tent in 🏪 Shop &amp; slot (+6 spots per extension).</div>';
      box.querySelector('#tvm-tsave').onclick = function () { var sl = []; box.querySelectorAll('[data-sl]').forEach(function (s) { sl[+s.getAttribute('data-sl')] = s.value || null; });
        H.post('/vendors/settings', { tent: { slots: sl } }).then(function (x) { H.toast('⛺ Layout saved', 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); };
      box.querySelector('#tvm-tauto').onclick = function () { var sels = box.querySelectorAll('[data-sl]'); sels.forEach(function (s, i) { s.value = mineL[i] ? mineL[i].id : ''; }); };
    }).catch(function (e) { tb.querySelector('#tvm-tload').textContent = e.message; });
  }

  /* ── 📺 live stream ── */
  function tabLive(tb, r, H, again) {
    var esc = H.esc, st = r.vendor.stream || null;
    tb.innerHTML = '<div class="tmv-box"><h4>📺 Go live in your shop</h4><div class="tms-note">Paste the link of your public live stream — YouTube, Twitch, Kick or a Facebook video play right inside your shop; Instagram lives open in a new tab. Add a password to keep it to your buyers. Start a 🔨 auction on any listing (🧾 Listings) and viewers can bid right next to the stream.</div>'
      + '<div class="tmv-f"><label>Stream link<input id="tvm-su" placeholder="https://www.youtube.com/watch?v=… · https://twitch.tv/yourname" value="' + esc(st && st.url || '') + '"></label><label>Title<input id="tvm-st" maxlength="100" placeholder="Tuesday night rock show" value="' + esc(st && st.title || '') + '"></label>'
      + '<label>Password (optional — viewers need it to watch)<input id="tvm-sp" type="text" maxlength="40" placeholder="leave empty for everyone"></label></div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="tms-btn" id="tvm-golive" style="flex:1">📺 ' + (st && st.live ? 'Update stream' : 'Go live') + '</button>' + (st && st.live ? '<button class="tms-btn alt" id="tvm-off">End stream</button>' : '') + '</div>'
      + (st && st.live ? '<div class="tms-note" style="margin-top:8px;color:#7cff9b">🔴 Live since ' + esc(String(st.since || '').slice(11, 16)) + ' (' + esc(st.platform) + ')' + (st.pw ? ' · 🔒 password protected' : '') + '</div>' : '') + '</div>'
      + (function () { var TS = r.tentScreen || { url: '', title: '', auctions: true };
        return '<div class="tmv-box"><h4>🎪 Your tent\'s big screen</h4><div class="tms-note">The back wall of your festival tent is a big screen, right behind your hovering alien. While you are live (above) it shows your live show. The rest of the time it plays the video you set here — a YouTube video or YouTube live, a Facebook video or live, or an Instagram live (Instagram can\'t be shown inside other sites, so visitors get a big “Watch on Instagram” card instead).</div>'
          + '<div class="tmv-f"><label>Video or live link for the big screen<input id="tvm-tsu" placeholder="https://www.youtube.com/watch?v=… · https://www.facebook.com/…/videos/… · https://www.instagram.com/yourname/live" value="' + esc(TS.url || '') + '"></label><label>Caption (optional)<input id="tvm-tst" maxlength="80" placeholder="Our mine in Arkansas" value="' + esc(TS.title || '') + '"></label>'
          + '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="tvm-tsa" style="width:auto"' + (TS.auctions ? ' checked' : '') + '> 🔨 Show my live auctions on the big screen (piece, top bid and countdown)</label></div>'
          + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="tms-btn" id="tvm-tss" style="flex:1">💾 Save big screen</button>' + (TS.url ? '<button class="tms-btn alt" id="tvm-tsx">Clear video</button>' : '') + '</div></div>'; })();
    tb.querySelector('#tvm-golive').onclick = function () { H.post('/vendors/stream', { url: tb.querySelector('#tvm-su').value, title: tb.querySelector('#tvm-st').value, password: tb.querySelector('#tvm-sp').value || undefined }).then(function (x) { H.toast(x.message, 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); };
    var tss = tb.querySelector('#tvm-tss'); if (tss) tss.onclick = function () { H.post('/vendors/settings', { tentScreen: { url: tb.querySelector('#tvm-tsu').value.trim(), title: tb.querySelector('#tvm-tst').value, auctions: tb.querySelector('#tvm-tsa').checked } }).then(function () { H.toast('🎪 Big screen saved', 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); };
    var tsx = tb.querySelector('#tvm-tsx'); if (tsx) tsx.onclick = function () { H.post('/vendors/settings', { tentScreen: { url: '' } }).then(function () { H.toast('Big screen video cleared', 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); };
    var off = tb.querySelector('#tvm-off'); if (off) off.onclick = function () { H.post('/vendors/stream', { off: true }).then(function (x) { H.toast(x.message, 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); };
  }

  /* ── 🏪 shop & slot: daily budget, lot, look, post office, settings (reuses the original settings panel) ── */
  function tabShop(tb, r, H, again) {
    var esc = H.esc, V = r.vendor, P = r.price || null;
    var slot = V.admin ? '<div class="tmv-box"><h4>📅 Vendor slot</h4><div class="tms-note">🛡️ The admin shop never expires.</div></div>'
      : '<div class="tmv-box"><h4>📅 Vendor slot — pay by the day</h4>' + (P ? '<div class="tms-note">Today: <b style="color:#7cff9b">' + H.usd(P.perDayUsd) + '/day</b>' + (P.perDayTm ? ' ≈ ⚡' + P.perDayTm : '') + ' = ' + H.usd(P.baseUsd) + ' base'
        + (P.popularity > 1 ? ' × ' + P.popularity + ' for your lot\'s popularity (' + esc(P.lot) + ')' : '') + (P.levelDiscountPct ? ' − ' + P.levelDiscountPct + '% level discount' : '') + '. Higher levels earn up to 50% off; busy lots cost a little more, and paying consistently keeps your high-traffic lot.</div>' : '')
        + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' + [7, 30, 90, 365].map(function (n) { return '<button class="tms-btn" data-days="' + n + '">' + n + ' days' + (P ? ' · ' + H.usd(P.perDayUsd * n) : '') + '</button>'; }).join('') + '<input id="tvm-days" type="number" min="1" max="365" placeholder="days" style="width:90px;padding:8px;border-radius:8px;background:#151220;color:#fff;border:1px solid rgba(255,255,255,.2)"><button class="tms-btn alt" id="tvm-dgo">Buy</button></div>'
        + '<div class="tms-note" style="margin-top:6px">' + (V.active ? 'Open until <b>' + esc(String(V.paidUntil).slice(0, 10)) + '</b> — days you buy are added on.' : 'Your shop is closed until you buy days.') + '</div></div>';
    var po = '<div class="tmv-box"><h4>📫 Ship-from post office</h4><div class="tms-note">Ship from one of your plots instead of showing your home address. That plot glows gold on everyone\'s map with a 📫 that opens your shop, and trade routes start there.</div>'
      + '<div style="display:flex;gap:6px;margin-top:8px"><input id="tvm-po" placeholder="Plot ID, e.g. CFG-88777--143802" value="' + esc(V.shipFrom ? V.shipFrom.plotId : '') + '" style="flex:1;padding:10px;border-radius:10px;border:1px solid rgba(255,216,107,.35);background:#151220;color:#fff"><button class="tms-btn" id="tvm-pogo" style="margin:0">Set</button>' + (V.shipFrom ? '<button class="tms-btn alt" id="tvm-pox" style="margin:0">Remove</button>' : '') + '</div>'
      + (V.shipFrom ? '<div class="tms-note" style="margin-top:6px;color:#ffd86b">📫 Shipping from plot ' + esc(V.shipFrom.plotId) + (V.shipFrom.region ? ' (' + esc(V.shipFrom.region) + ')' : '') + '</div>' : '') + '</div>';
    tb.innerHTML = slot + po + '<div id="tvm-legacy"></div>';
    tb.querySelectorAll('[data-days]').forEach(function (b) { b.onclick = function () { buy(+b.getAttribute('data-days')); }; });
    var dg = tb.querySelector('#tvm-dgo'); if (dg) dg.onclick = function () { var n = +tb.querySelector('#tvm-days').value; if (n > 0) buy(n); };
    function buy(n) { if (!confirm('Buy ' + n + ' day(s) for about ' + (P ? H.usd(P.perDayUsd * n) : '') + ' in Energy?')) return; H.post('/vendors/subscribe', { days: n }).then(function (x) { H.toast(x.message, 'success'); try { H.g()._syncPlayer(); } catch (_) {} again(); }).catch(function (e) { H.toast(e.message, 'error'); }); }
    tb.querySelector('#tvm-pogo').onclick = function () { H.post('/vendors/shipfrom', { plotId: tb.querySelector('#tvm-po').value.trim() }).then(function (x) { H.toast(x.message, 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); };
    var px = tb.querySelector('#tvm-pox'); if (px) px.onclick = function () { H.post('/vendors/shipfrom', { plotId: '' }).then(function (x) { H.toast(x.message, 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); };
    H.legacySettings(tb.querySelector('#tvm-legacy'), r);
  }

  /* ── ⭐ trust ── */
  function tabTrust(tb, r, H) {
    var esc = H.esc, R = r.reviewsIn || [];
    tb.innerHTML = '<div class="tmv-box"><h4>🛡️ Trust score: <span style="color:' + (r.trust >= 70 ? '#7cff9b' : '#ffd86b') + '">' + (r.trust == null ? '—' : r.trust) + '/100</span></h4><div class="tms-note">Trust grows with completed sales, deliveries confirmed with the PIN, good reviews and verifications from other players — and drops with disputes. At ' + ((r.cfg || {}).autoApproveTrust || 70) + '+ your new listings go live without waiting for review. The most trusted vendors lead the vendor directory.</div></div>'
      + '<div class="tmv-box"><h4>⭐ Reviews (' + R.length + ')</h4>' + (R.map(function (x) { return '<div class="tmv-row"><span style="color:#ffd86b">' + '★★★★★'.slice(0, x.stars) + '<span style="color:#555">' + '★★★★★'.slice(x.stars) + '</span></span><span style="flex:1">' + esc(x.text || '') + '</span><span class="tms-m">' + esc(x.fromName || '') + ' · ' + esc(String(x.at).slice(0, 10)) + '</span></div>'; }).join('') || '<div class="tms-note">No reviews yet.</div>') + '</div>';
  }

  /* ── 🏛️ Merlin's inventory in the admin's vendor shop ── */
  function tabMerlin(tb, r, H, again) {
    var esc = H.esc, M = r.merlin || [], hide = M.filter(function (x) { return x.hidden; }).map(function (x) { return x.id; });
    tb.innerHTML = '<div class="tmv-box"><h4>🏛️ Merlin\'s Mineral Shop inventory</h4><div class="tms-note">Every live specimen from your Admin → 🏛️ Mineral Shop shows in your vendor shop, the vendor directory and your festival tent automatically (bought through Merlin\'s own checkout, with its Specimen Card). Untick any you don\'t want on the vendor side. Add new specimens in the admin page (same photos, tags and data).</div>'
      + (M.length ? '<div class="tvm-grid" style="margin-top:8px">' + M.map(function (x) { return '<label class="tvm-attr' + (x.hidden ? '' : ' on') + '" style="flex-direction:column"><span style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-mh="' + esc(x.id) + '" style="width:auto"' + (x.hidden ? '' : ' checked') + '> <b>' + esc(x.name) + '</b></span>' + (x.photo ? '<img src="' + esc(x.photo) + '" style="width:100%;height:90px;object-fit:cover;border-radius:8px">' : '') + '<span class="tms-m">' + (x.priceUsd ? H.usd(x.priceUsd) : '') + (x.mode === 'auction' ? ' · 🔨 auction' : '') + '</span></label>'; }).join('') + '</div><button class="tms-btn" id="tvm-msave" style="width:100%;margin-top:8px">💾 Save</button>'
        : '<div class="tms-note" style="margin-top:8px">No live specimens in Merlin\'s shop right now.</div>') + '<a class="tms-btn alt" href="./admin.html#mshop" target="_blank" style="display:block;text-align:center;text-decoration:none;margin-top:8px">🛡️ Open Admin → Mineral Shop</a></div>';
    var sv = tb.querySelector('#tvm-msave'); if (sv) sv.onclick = function () { var h = []; tb.querySelectorAll('[data-mh]').forEach(function (c) { if (!c.checked) h.push(c.getAttribute('data-mh')); });
      H.post('/vendors/settings', { merlinHide: h }).then(function () { H.toast('Saved', 'success'); again(); }).catch(function (e) { H.toast(e.message, 'error'); }); };
  }

  w.TMVendorsMe = { render: render, tab: function (t) { S.tab = t; } };
})(window, document);
