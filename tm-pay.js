/* ─────────────────────────────────────────────────────────────────────────────
   TerraMine PayPal checkout (memberships + gold packs) — pays BarbrickDesign.
   Same flow as X3S.tech: PayPal Smart Buttons create an order carrying our
   account id + product in custom_id; after the buyer approves, the SERVER
   re-reads the order from PayPal and grants the product (never the browser).
   Falls back to a classic PayPal checkout link if no client id is configured.
     TMPay.mount(el, ['membership_monthly','membership_yearly'])
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMPay) return;
  var cfg = w.RUNTIME_CONFIG || {};
  var API = cfg.GAME_API || ((cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api');
  var _conf = null, _sdk = null;

  function player() { try { return w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); } catch (_) { return null; } }
  async function token() {
    var c = w.__cfgSupabase;
    if (c && c.auth) { try { var r = await c.auth.getSession(); var t = r && r.data && r.data.session && r.data.session.access_token; if (t) return t; } catch (_) {} }
    var p = player(); return p && p.token;
  }
  async function api(path, body) {
    var h = { apikey: cfg.SUPABASE_ANON_KEY || '' };
    var t = await token(); if (t) h.Authorization = 'Bearer ' + t;
    if (body) h['Content-Type'] = 'application/json';
    var r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
    var j = await r.json().catch(function () { return { ok: false, error: 'server error ' + r.status }; });
    if (!r.ok || j.ok === false) throw new Error(j.error || ('request failed ' + r.status));
    return j;
  }
  function config() { if (!_conf) _conf = api('/paypal/config').catch(function (e) { _conf = null; throw e; }); return _conf; }
  function loadSdk(clientId) {
    if (_sdk) return _sdk;
    _sdk = new Promise(function (res, rej) {
      var s = d.createElement('script');
      s.src = 'https://www.paypal.com/sdk/js?client-id=' + encodeURIComponent(clientId) + '&currency=USD&intent=capture&components=buttons';
      s.onload = function () { w.paypal && w.paypal.Buttons ? res(w.paypal) : rej(new Error('PayPal did not initialise')); };
      s.onerror = function () { _sdk = null; rej(new Error('PayPal could not be loaded')); };
      d.head.appendChild(s);
    });
    return _sdk;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function classicLink(productId, product, p) {
    // Legacy PayPal Payments Standard link (IPN → /membership/webhook/paypal).
    var itemName = productId === 'membership_monthly' ? 'cfg_membership_monthly' : productId === 'membership_yearly' ? 'cfg_membership_yearly' : 'tm_' + productId;
    return 'https://www.paypal.com/cgi-bin/webscr?cmd=_xclick&business=' + encodeURIComponent('barbrickdesign@gmail.com') +
      '&currency_code=USD&amount=' + product.usd.toFixed(2) + '&item_name=' + encodeURIComponent(itemName) +
      '&custom=' + encodeURIComponent(p.userId) + '&notify_url=' + encodeURIComponent(API + '/membership/webhook/paypal') +
      '&return=' + encodeURIComponent(location.origin + '/?membership=success') + '&cancel_return=' + encodeURIComponent(location.origin + '/?membership=cancel');
  }

  async function mount(el, productIds, opts) {
    opts = opts || {};
    if (!el) return;
    var p = player();
    if (!p) { el.innerHTML = '<div class="tm-muted">Sign in to purchase.</div>'; return; }
    el.innerHTML = '<div class="tm-muted">Loading PayPal…</div>';
    var c;
    try { c = await config(); } catch (e) { el.innerHTML = '<div class="tm-muted">PayPal is unavailable right now (' + esc(e.message) + ').</div>'; return; }
    // one-off price (a real specimen from Merlin's shop): the server re-checks the amount against the listing
    if (opts.price && productIds.length === 1) { c = Object.assign({}, c, { products: Object.assign({}, c.products) }); c.products[productIds[0]] = { usd: Number(opts.price.usd), label: String(opts.price.label || productIds[0]).slice(0, 120) }; }
    var ids = productIds.filter(function (id) { return c.products && c.products[id]; });
    var sel = ids[0];
    var chips = ids.map(function (id) {
      var pr = c.products[id];
      return '<button type="button" class="cfg-btn tm-pp-chip" data-id="' + id + '" style="flex:1 1 45%;min-height:44px;font-size:12px;">' +
        esc(pr.label) + '<br><b>$' + pr.usd.toFixed(2) + '</b></button>';
    }).join('');
    el.innerHTML = (opts.noChips ? '' : '<div class="tm-wallet-row" style="gap:6px">' + chips + '</div>') +
      '<div class="tm-pp-btns" style="margin-top:8px;min-height:50px"></div>' +
      '<div class="tm-muted tm-pp-note">Secure checkout by PayPal · paid to BarbrickDesign (TerraMine)</div>';
    var btnBox = el.querySelector('.tm-pp-btns'), note = el.querySelector('.tm-pp-note');
    function highlight() {
      el.querySelectorAll('.tm-pp-chip').forEach(function (b) {
        var on = b.getAttribute('data-id') === sel;
        b.style.borderColor = on ? '#ffd86b' : ''; b.style.boxShadow = on ? '0 0 0 2px rgba(255,216,107,.35)' : '';
      });
      if (!c.clientId) {
        var pr = c.products[sel];
        btnBox.innerHTML = '<a class="cfg-btn green" style="display:block;text-align:center;text-decoration:none;padding:12px" target="_blank" rel="noopener" href="' +
          esc(classicLink(sel, pr, p)) + '">Pay $' + pr.usd.toFixed(2) + ' with PayPal</a>';
      }
    }
    el.querySelectorAll('.tm-pp-chip').forEach(function (b) { b.onclick = function () { sel = b.getAttribute('data-id'); highlight(); }; });
    highlight();
    if (!c.clientId) return;

    try {
      var paypal = await loadSdk(c.clientId);
      btnBox.innerHTML = '';
      paypal.Buttons({
        style: { layout: 'vertical', shape: 'rect', label: 'pay', height: 44 },
        createOrder: function (data, actions) {
          var pr = c.products[sel];
          return actions.order.create({
            intent: 'CAPTURE',
            application_context: { shipping_preference: opts.collectShipping ? 'GET_FROM_FILE' : 'NO_SHIPPING', brand_name: 'TerraFormer.Online' },
            purchase_units: [{
              custom_id: p.userId + '|' + sel + (opts.ref ? '|' + opts.ref : ''),
              description: pr.label,
              amount: { value: pr.usd.toFixed(2), currency_code: 'USD' },
              items: [{ name: pr.label, quantity: '1', unit_amount: { value: pr.usd.toFixed(2), currency_code: 'USD' }, category: opts.physical ? 'PHYSICAL_GOODS' : 'DIGITAL_GOODS' }].map(function (it) {
                return it; })
            }].map(function (u) { u.amount.breakdown = { item_total: { value: u.amount.value, currency_code: 'USD' } }; return u; })
          });
        },
        onApprove: async function (data, actions) {
          note.textContent = 'Confirming with PayPal…';
          try {
            await actions.order.capture();
            var r = await api('/paypal/capture', { userId: p.userId, orderId: data.orderID });
            note.innerHTML = r.already ? '✅ Already applied.' : r.specimen ? '✅ ' + esc(r.message || 'Specimen purchased!') : r.order ? '✅ Payment received — order ' + esc(r.order.id) + ' is in the build queue.' : (r.gold ? '✅ +' + Number(r.gold).toLocaleString() + ' gold added!' : '✅ Membership active — thank you!');
            if (r.membership) { try { p.membership = r.membership; } catch (_) {} }
            if (r.goldBalance != null) { try { p.gold = r.goldBalance; } catch (_) {} }
            if (opts.onSuccess) opts.onSuccess(r);
            try { if (w.cfgGame && w.cfgGame._fetchMembership) w.cfgGame._fetchMembership(); } catch (_) {}
          } catch (e) {
            note.innerHTML = '⚠️ Paid, but the confirmation failed: ' + esc(e.message) + '. Your order id is <b>' + esc(data.orderID) + '</b> — it will be applied automatically, or contact support.';
          }
        },
        onError: function (err) { note.textContent = 'PayPal error: ' + (err && err.message || err); }
      }).render(btnBox);
    } catch (e) {
      var pr = c.products[sel];
      btnBox.innerHTML = '<a class="cfg-btn green" style="display:block;text-align:center;text-decoration:none;padding:12px" target="_blank" rel="noopener" href="' + esc(classicLink(sel, pr, p)) + '">Pay with PayPal</a>';
    }
  }
  /** the PayPal JS SDK (for server-created orders, e.g. vendor checkout straight to the vendor) */
  function sdk() { return config().then(function (c) { if (!c.clientId) throw new Error('PayPal checkout is not available right now'); return loadSdk(c.clientId); }); }
  w.TMPay = { mount: mount, config: config, sdk: sdk, api: api };
})(window, document);
