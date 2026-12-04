/* ─────────────────────────────────────────────────────────────────────────────
   tm-trade.js — player-to-player trading, side by side.
   Left: what you give (gold, Energy, Market Vault items, plots). Right: what you get from
   them. The bar in the middle shows both sides' value (server-priced) and whether the
   trade is fair — the two sides must be within 25% of each other. Offers can be
   accepted, declined or countered; every completed trade is on the public ledger and
   announced in the chat.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMTrade) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n, dp) { n = Number(n) || 0; return n.toLocaleString(undefined, { maximumFractionDigits: dp == null ? 0 : dp }); }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function me() { try { return w.cfgGame.getPlayer(); } catch (_) { return null; } }
  function toast(m, t) { try { w.cfgGame._toast(m, t); } catch (_) { console.log(m); } }
  var box = null, S = null, qT = null;

  function css() {
    if (d.getElementById('tmtr-css')) return;
    var s = d.createElement('style'); s.id = 'tmtr-css';
    s.textContent = '#tmtr{position:fixed;inset:0;z-index:100550;background:rgba(5,6,10,.78);display:flex;align-items:flex-start;justify-content:center;padding:max(8px,env(safe-area-inset-top)) 6px max(8px,env(safe-area-inset-bottom));font-family:system-ui,sans-serif}' +
      '#tmtr .w{display:flex;flex-direction:column;width:min(980px,100%);height:calc(var(--cfg-vh,1vh) * 100 - 16px);height:calc(var(--cfg-vh,1vh) * 100 - 16px - env(safe-area-inset-top) - env(safe-area-inset-bottom));max-height:calc(var(--cfg-vh,1vh) * 100 - 16px);background:#14120e;border:1px solid rgba(255,215,0,.3);border-radius:14px;color:#f3e6c4;overflow:hidden}' +
      '#tmtr .hd{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid rgba(255,215,0,.15)}#tmtr .hd h3{margin:0;flex:1;font-size:16px;color:#ffd86b}' +
      '#tmtr .x{min-width:42px;min-height:42px;border-radius:10px;border:1px solid rgba(255,215,0,.3);background:rgba(255,255,255,.05);color:#ffe39a;font-size:18px;cursor:pointer}' +
      '#tmtr .bd{flex:1 1 auto;min-height:0;overflow:auto;padding:10px}' +
      '#tmtr .cols{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:640px){#tmtr .cols{grid-template-columns:1fr}}' +
      '#tmtr .col{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px;min-width:0}#tmtr .col h4{margin:0 0 6px;font-size:13px;color:#ffd86b}' +
      '#tmtr .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:5px;max-height:190px;overflow:auto;margin:4px 0}' +
      '#tmtr .it{position:relative;border:1px solid rgba(255,255,255,.12);border-radius:8px;padding:5px;font-size:10.5px;text-align:center;cursor:pointer;background:rgba(0,0,0,.25)}#tmtr .it.on{border-color:#7cff9b;background:rgba(124,255,155,.12)}' +
      '#tmtr .it .ic{font-size:20px}#tmtr .it .q{position:absolute;top:2px;right:4px;font-weight:800;color:#7cff9b}#tmtr .it .v{color:#a99d84}' +
      '#tmtr .pl{display:flex;align-items:center;gap:6px;padding:4px 6px;border-bottom:1px solid rgba(255,255,255,.06);font-size:11px;cursor:pointer}#tmtr .pl.on{background:rgba(124,255,155,.12)}' +
      '#tmtr input.n{width:100%;box-sizing:border-box;background:rgba(255,255,255,.06);border:1px solid rgba(255,215,0,.25);border-radius:7px;color:#fff;padding:6px;font-size:12px;margin:2px 0}' +
      '#tmtr .row2{display:grid;grid-template-columns:1fr 1fr;gap:5px}#tmtr .lbl{font-size:10px;color:#a99d84;text-transform:uppercase;letter-spacing:.4px;margin-top:6px}' +
      '#tmtr .fair{margin:10px 0;padding:8px;border-radius:10px;background:rgba(255,255,255,.04);font-size:12px}#tmtr .bar{position:relative;height:12px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden;margin:6px 0}' +
      '#tmtr .bar span{position:absolute;top:0;bottom:0}#tmtr button.b{padding:9px 14px;border-radius:10px;border:1px solid rgba(255,215,0,.45);background:rgba(255,215,0,.14);color:#ffe39a;font-weight:700;cursor:pointer}' +
      '#tmtr button.b.g{background:rgba(46,160,90,.3);border-color:#7cff9b;color:#d8ffe4}#tmtr button.b:disabled{opacity:.45;cursor:not-allowed}' +
      '#tmtr .ft{position:sticky;bottom:-10px;background:#14120e;padding:8px 0 10px;border-top:1px solid rgba(255,215,0,.15);z-index:2}#tmtr .of{border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:8px;margin-bottom:8px;font-size:12px}';
    d.head.appendChild(s);
  }
  function close() { if (box) { box.remove(); box = null; } }
  function shell(title) {
    css(); close();
    box = d.createElement('div'); box.id = 'tmtr';
    box.innerHTML = '<div class="w"><div class="hd"><h3>' + title + '</h3><button class="b" id="tmtr-inbox" style="padding:6px 10px;font-size:12px">📥 Offers</button><button class="x" aria-label="Close">✕</button></div><div class="bd" id="tmtr-b"><div style="color:#a99d84">Loading…</div></div></div>';
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    box.querySelector('.x').onclick = close; box.querySelector('#tmtr-inbox').onclick = inbox;
    d.body.appendChild(box); return box.querySelector('#tmtr-b');
  }
  function emptySide() { return { gold: 0, tm: 0, items: {}, plots: [] }; }

  /** Open the trade editor with another player. prefill: { give, get, counterOf } */
  function open(otherId, otherName, prefill) {
    var p = me(); if (!p || !api()) return;
    var b = shell('🤝 Trade with ' + esc(otherName || 'player'));
    S = { other: otherId, otherName: otherName || 'player', give: (prefill && prefill.give) || emptySide(), get: (prefill && prefill.get) || emptySide(), counterOf: prefill && prefill.counterOf, q: { me: '', them: '' }, quote: null };
    api().get('/trade/inventory?userId=' + encodeURIComponent(p.userId) + '&with=' + encodeURIComponent(otherId)).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'Could not load inventories');
      S.inv = r; draw(); requote();
    }).catch(function (e) { b.innerHTML = '<div style="color:#ff9a9a">' + esc(e.message || e) + '</div>'; });
  }
  function sideCol(which) {
    var inv = which === 'give' ? S.inv.me : S.inv.them, side = S[which], key = which === 'give' ? 'me' : 'them', q = (S.q[key] || '').toLowerCase();
    var h = '<div class="col"><h4>' + (which === 'give' ? '📤 You give' : '📥 You get from ' + esc(S.otherName)) + '</h4>';
    h += '<div class="row2"><div><div class="lbl">Gold' + (which === 'give' && inv.gold != null ? ' (you have ' + fmt(inv.gold) + ')' : '') + '</div><input class="n" type="number" min="0" data-f="' + which + ':gold" value="' + (side.gold || '') + '" placeholder="0"></div>'
      + '<div><div class="lbl">Energy' + (which === 'give' && inv.tm != null ? ' (you have ' + fmt(inv.tm, 2) + ')' : '') + '</div><input class="n" type="number" min="0" step="any" data-f="' + which + ':tm" value="' + (side.tm || '') + '" placeholder="0"></div></div>';
    h += '<input class="n" placeholder="🔎 Search items & plots" data-q="' + key + '" value="' + esc(S.q[key] || '') + '">';
    // (bug report 2026-10-18) what's picked on this side, each with − / number / + and ✕ to take it off again
    var picked = Object.keys(side.items).filter(function (id) { return side.items[id] > 0; });
    if (picked.length) h += '<div class="lbl">Selected</div>' + picked.map(function (id) { var it = inv.items.find(function (x) { return x.id === id; }) || { name: id, qty: side.items[id] };
      return '<div style="display:flex;align-items:center;gap:5px;margin:3px 0;padding:4px 6px;border-radius:8px;background:rgba(255,216,107,.08);font-size:12px"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(it.name) + ' <span style="color:#888">(max ' + fmt(it.qty) + ')</span></span>'
        + '<button class="b" data-qm="' + which + ':' + esc(id) + '" style="padding:2px 9px">−</button><input class="n" type="number" min="0" max="' + it.qty + '" data-qn="' + which + ':' + esc(id) + '" value="' + side.items[id] + '" style="width:64px;margin:0;padding:4px">'
        + '<button class="b" data-qp="' + which + ':' + esc(id) + '" style="padding:2px 9px">+</button><button class="b" data-qx="' + which + ':' + esc(id) + '" title="Remove" style="padding:2px 8px">✕</button></div>'; }).join('');
    var items = inv.items.filter(function (it) { return !q || (it.name + ' ' + it.id).toLowerCase().indexOf(q) >= 0; });
    h += '<div class="lbl">Items (Market Vault) — tap to add one, or set the amount under Selected</div><div class="grid">' + (items.map(function (it) {
      var n = side.items[it.id] || 0;
      return '<div class="it' + (n ? ' on' : '') + '" data-it="' + which + ':' + esc(it.id) + '" title="' + esc(it.name) + ' · ' + fmt(it.unitTm, 2) + ' Energy each">' + (n ? '<span class="q">' + n + '</span>' : '') + '<div class="ic">' + ((window.tmGemImg && window.tmGemImg(it, 30)) || esc(it.icon || '📦')) + '</div>' + esc(it.name) + '<div class="v">×' + it.qty + ' · ' + fmt(it.unitTm, 2) + ' Energy</div></div>';
    }).join('') || '<div style="color:#777;font-size:11px">No items in the Market Vault.</div>') + '</div>';
    var plots = inv.plots.filter(function (pl) { return !q || (pl.plotId + ' ' + pl.region + ' ' + pl.type).toLowerCase().indexOf(q) >= 0; }).slice(0, 80);
    h += '<div class="lbl">Plots (' + inv.plots.length + ')</div><div style="max-height:170px;overflow:auto">' + (plots.map(function (pl) {
      var on = side.plots.indexOf(pl.plotId) >= 0;
      return '<div class="pl' + (on ? ' on' : '') + '" data-pl="' + which + ':' + esc(pl.plotId) + '"><span>' + (on ? '✅' : '🗺️') + '</span><span style="flex:1;min-width:0">' + esc(pl.region || pl.plotId) + '<br><span style="color:#888;font-size:10px">' + esc(pl.plotId) + ' · ' + esc(pl.type) + ' · score ' + pl.score + '</span></span><b style="color:#ffd86b">' + fmt(pl.valueGold) + ' 💰</b></div>';
    }).join('') || '<div style="color:#777;font-size:11px">No tradeable plots.</div>') + '</div></div>';
    return h;
  }
  function fairHtml() {
    var q = S.quote; if (!q) return '<div class="fair">Pick what goes on each side — the value check appears here.</div>';
    var g = q.give.tm, t = q.get.tm, mx = Math.max(g, t, 0.0001), gp = w.cfgGame && w.cfgGame._economy ? 0 : 0;
    var col = q.ok ? '#7cff9b' : '#ff9a9a';
    var lines = function (L) { return L.lines.map(function (l) { return '<div style="display:flex;justify-content:space-between;gap:6px"><span>' + esc(l.label) + '</span><span style="color:#cbbd9c">' + fmt(l.valueTm, 2) + ' Energy</span></div>'; }).join('') || '<span style="color:#777">—</span>'; };
    return '<div class="fair"><div style="display:flex;justify-content:space-between;font-weight:700"><span>📤 You give: ' + fmt(g, 2) + ' Energy (' + fmt(q.give.gold) + ' gold)</span><span>📥 You get: ' + fmt(t, 2) + ' Energy (' + fmt(q.get.gold) + ' gold)</span></div>'
      + '<div class="bar"><span style="left:0;width:' + (g / mx * 50).toFixed(1) + '%;background:#e2b04a"></span><span style="right:0;width:' + (t / mx * 50).toFixed(1) + '%;background:#4fd17a"></span></div>'
      + '<div style="color:' + col + ';font-weight:700">' + (q.ok ? '✅ Fair trade — within ' + Math.round(q.fair.band * 100) + '% (ratio ' + q.fair.ratio + ')' : '⚠️ ' + esc(q.message || q.give.problems.concat(q.get.problems).join(' · '))) + '</div>'
      + (q.give.problems.length || q.get.problems.length ? '<div style="color:#ff9a9a;font-size:11px">' + esc(q.give.problems.concat(q.get.problems).join(' · ')) + '</div>' : '')
      + '<details style="margin-top:4px"><summary style="cursor:pointer;color:#a99d84;font-size:11px">How each piece is valued</summary><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:11px;margin-top:4px"><div>' + lines(q.give) + '</div><div>' + lines(q.get) + '</div></div>'
      + '<div style="color:#888;font-size:10px;margin-top:4px">Items at market fair value, plots at their full valuation, gold at the regulated exchange rate. Some room for profit, no rip-offs.</div></details></div>';
  }
  function draw() {
    var b = box && box.querySelector('#tmtr-b'); if (!b || !S || !S.inv) return;
    b.innerHTML = '<div class="cols">' + sideCol('give') + sideCol('get') + '</div><div id="tmtr-fair">' + fairHtml() + '</div>'
      + '<input class="n" id="tmtr-msg" maxlength="200" placeholder="Message (optional)" value="' + esc(S.msg || '') + '">'
      + '<div class="ft" style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button class="b" id="tmtr-clear">Clear</button><button class="b g" id="tmtr-send"' + (S.quote && S.quote.ok ? '' : ' disabled') + '>' + (S.counterOf ? '🔁 Send counter-offer' : '📤 Send trade offer') + '</button></div>';
    Array.prototype.forEach.call(b.querySelectorAll('input[data-f]'), function (i) { i.oninput = function () { var f = i.getAttribute('data-f').split(':'); S[f[0]][f[1]] = Math.max(0, Number(i.value) || 0); requote(); }; });
    Array.prototype.forEach.call(b.querySelectorAll('input[data-q]'), function (i) { i.oninput = function () { S.q[i.getAttribute('data-q')] = i.value; var pos = i.selectionStart; draw(); var ni = box.querySelector('input[data-q="' + i.getAttribute('data-q') + '"]'); if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (_) {} } }; });
    Array.prototype.forEach.call(b.querySelectorAll('[data-it]'), function (el) {
      var f = el.getAttribute('data-it').split(':'), side = S[f[0]], inv = (f[0] === 'give' ? S.inv.me : S.inv.them).items.find(function (x) { return x.id === f[1]; });
      var timer = null, long = false;
      el.onpointerdown = function () { long = false; timer = setTimeout(function () { long = true; delete side.items[f[1]]; draw(); requote(); }, 550); };
      el.onpointerup = el.onpointerleave = function () { clearTimeout(timer); };
      el.onclick = function () { if (long) return; var n = (side.items[f[1]] || 0) + 1; if (inv && n > inv.qty) n = inv.qty; side.items[f[1]] = n; draw(); requote(); };
      el.oncontextmenu = function (e) { e.preventDefault(); delete side.items[f[1]]; draw(); requote(); };
    });
    var qset = function (key, fn) { var f = key.split(':'), side = S[f[0]], inv = (f[0] === 'give' ? S.inv.me : S.inv.them).items.find(function (x) { return x.id === f[1]; }), mx = inv ? inv.qty : Infinity;
      var n = Math.max(0, Math.min(mx, Math.floor(fn(side.items[f[1]] || 0)))); if (n > 0) side.items[f[1]] = n; else delete side.items[f[1]]; draw(); requote(); };
    Array.prototype.forEach.call(b.querySelectorAll('[data-qm]'), function (el) { el.onclick = function () { qset(el.getAttribute('data-qm'), function (n) { return n - 1; }); }; });
    Array.prototype.forEach.call(b.querySelectorAll('[data-qp]'), function (el) { el.onclick = function () { qset(el.getAttribute('data-qp'), function (n) { return n + 1; }); }; });
    Array.prototype.forEach.call(b.querySelectorAll('[data-qx]'), function (el) { el.onclick = function () { qset(el.getAttribute('data-qx'), function () { return 0; }); }; });
    Array.prototype.forEach.call(b.querySelectorAll('[data-qn]'), function (el) { el.onchange = function () { var v = Number(el.value); qset(el.getAttribute('data-qn'), function () { return v || 0; }); }; });
    Array.prototype.forEach.call(b.querySelectorAll('[data-pl]'), function (el) { el.onclick = function () { var f = el.getAttribute('data-pl').split(':'), L = S[f[0]].plots, i = L.indexOf(f[1]); if (i >= 0) L.splice(i, 1); else L.push(f[1]); draw(); requote(); }; });
    b.querySelector('#tmtr-msg').oninput = function () { S.msg = this.value; };
    b.querySelector('#tmtr-clear').onclick = function () { S.give = emptySide(); S.get = emptySide(); S.quote = null; draw(); };
    b.querySelector('#tmtr-send').onclick = send;
  }
  function requote() {
    clearTimeout(qT); qT = setTimeout(function () {
      var p = me(); if (!p || !S) return;
      api().post('/trade/quote', { userId: p.userId, toUserId: S.other, give: S.give, get: S.get }).then(function (r) {
        S.quote = r && r.quote; var f = box && box.querySelector('#tmtr-fair'); if (f) f.innerHTML = fairHtml();
        var sb = box && box.querySelector('#tmtr-send'); if (sb) sb.disabled = !(S.quote && S.quote.ok);
      }).catch(function () {});
    }, 300);
  }
  function send() {
    var p = me(); if (!p || !S) return;
    var bt = box.querySelector('#tmtr-send'); bt.disabled = true;
    var call = S.counterOf ? api().post('/trade/respond', { userId: p.userId, offerId: S.counterOf, action: 'counter', give: S.give, get: S.get, message: S.msg || '' })
      : api().post('/trade/offer', { userId: p.userId, toUserId: S.other, give: S.give, get: S.get, message: S.msg || '' });
    call.then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'Could not send'); toast('🤝 ' + (S.counterOf ? 'Counter-offer' : 'Trade offer') + ' sent to ' + S.otherName, 'success'); inbox(); })
      .catch(function (e) { toast(e.message || 'Could not send the offer', 'error'); bt.disabled = false; });
  }
  function sideTxt(s) {
    var parts = []; Object.keys(s.items || {}).forEach(function (k) { parts.push(s.items[k] + '× ' + k.replace(/_/g, ' ')); });
    (s.plots || []).forEach(function (pid) { parts.push('🗺️ ' + pid); });
    if (s.gold) parts.push(fmt(s.gold) + ' gold'); if (s.tm) parts.push(fmt(s.tm, 2) + ' Energy');
    return esc(parts.join(', ') || 'nothing');
  }
  /** Pick a player: search, preview their plots and Market Vault items, then start a trade. */
  function pickerHtml() {
    return '<div class="col" style="margin-bottom:10px"><h4>🔎 Start a new trade</h4><input class="n" id="tmtr-ps" placeholder="Search players by name"><div id="tmtr-pl" style="max-height:200px;overflow:auto;margin-top:4px;color:#a99d84;font-size:12px">Loading players…</div><div id="tmtr-pv"></div></div>';
  }
  function wirePicker(root) {
    var p = me(), T = null;
    function load(q) {
      api().get('/trade/players?userId=' + encodeURIComponent(p.userId) + '&q=' + encodeURIComponent(q || '')).then(function (r) {
        var L = (r && r.players) || [], box2 = root.querySelector('#tmtr-pl'); if (!box2) return;
        box2.innerHTML = L.map(function (x) { return '<div class="pl" data-u="' + esc(x.userId) + '" data-n="' + esc(x.displayName) + '"><span>👤</span><span style="flex:1"><b style="color:#ffd86b">' + esc(x.displayName) + '</b> <span style="color:#888;font-size:10px">Lv ' + x.level + (x.lastActive ? ' · active ' + new Date(x.lastActive).toLocaleDateString() : '') + '</span></span><span style="color:#cbbd9c;font-size:11px">' + x.plots + ' plots · ' + x.items + ' items</span></div>'; }).join('') || 'No players found.';
        Array.prototype.forEach.call(box2.querySelectorAll('[data-u]'), function (el) { el.onclick = function () { preview(el.getAttribute('data-u'), el.getAttribute('data-n')); }; });
      }).catch(function () {});
    }
    function preview(uid, name) {
      var pv = root.querySelector('#tmtr-pv'); pv.innerHTML = '<div style="color:#a99d84;margin-top:6px">Loading ' + esc(name) + '\'s inventory…</div>';
      api().get('/trade/inventory?userId=' + encodeURIComponent(p.userId) + '&with=' + encodeURIComponent(uid)).then(function (r) {
        var t = r && r.them; if (!t) throw new Error('Not found');
        pv.innerHTML = '<div style="margin-top:8px;border-top:1px solid rgba(255,255,255,.1);padding-top:6px"><b style="color:#ffd86b">' + esc(name) + '</b> has ' + t.plots.length + ' tradeable plot' + (t.plots.length === 1 ? '' : 's') + ' and ' + t.items.length + ' kinds of items'
          + '<div class="grid" style="max-height:130px">' + (t.items.slice(0, 24).map(function (it) { return '<div class="it"><div class="ic">' + ((window.tmGemImg && window.tmGemImg(it, 30)) || esc(it.icon || '📦')) + '</div>' + esc(it.name) + '<div class="v">×' + it.qty + '</div></div>'; }).join('') || '<span style="color:#777;font-size:11px">No items in their vault.</span>') + '</div>'
          + (t.plots.length ? '<div style="font-size:11px;color:#cbbd9c">Top plots: ' + t.plots.slice(0, 5).map(function (pl) { return esc(pl.region || pl.plotId) + ' (' + fmt(pl.valueGold) + ' 💰)'; }).join(' · ') + '</div>' : '')
          + '<button class="b g" style="margin-top:6px" id="tmtr-go">🤝 Start a trade with ' + esc(name) + '</button></div>';
        pv.querySelector('#tmtr-go').onclick = function () { open(uid, name); };
      }).catch(function (e) { pv.innerHTML = '<div style="color:#ff9a9a">' + esc(e.message || e) + '</div>'; });
    }
    var inp = root.querySelector('#tmtr-ps'); if (inp) inp.oninput = function () { clearTimeout(T); T = setTimeout(function () { load(inp.value); }, 250); };
    load('');
  }
  /** Your trade offers: incoming (accept / counter / decline), outgoing (cancel), history. */
  function inbox() {
    var p = me(); if (!p || !api()) return;
    var b = shell('📥 Trade offers');
    api().get('/trade/offers?userId=' + encodeURIComponent(p.userId)).then(function (r) {
      var L = (r && r.offers) || [];
      if (!L.length) { b.innerHTML = pickerHtml() + '<div style="color:#a99d84">No trade offers yet — pick a player above to start one.</div>'; wirePicker(b); return; }
      b.innerHTML = pickerHtml() + '<h4 style="color:#ffd86b;margin:6px 0">Your offers</h4>' + L.map(function (o) {
        var mine = o.fromUserId === p.userId, other = mine ? o.toName : o.fromName;
        var st = { pending: '⏳ pending', accepted: '✅ accepted', declined: '❌ declined', countered: '🔁 countered', cancelled: '🚫 cancelled', expired: '⌛ expired' }[o.status] || o.status;
        var acts = '';
        if (o.status === 'pending' && !mine) acts = '<button class="b g" data-a="accept" data-o="' + o.offerId + '">Accept</button> <button class="b" data-a="counter" data-o="' + o.offerId + '">Counter</button> <button class="b" data-a="decline" data-o="' + o.offerId + '">Decline</button>';
        if (o.status === 'pending' && mine) acts = '<button class="b" data-a="cancel" data-o="' + o.offerId + '">Cancel</button>';
        return '<div class="of"><div style="display:flex;justify-content:space-between"><b>' + (mine ? 'You → ' : '') + esc(other) + (mine ? '' : ' → you') + (o.round > 1 ? ' · round ' + o.round : '') + '</b><span style="color:#a99d84">' + st + ' · ' + new Date(o.createdAt).toLocaleString() + '</span></div>'
          + '<div style="margin:4px 0"><span style="color:#e2b04a">' + (mine ? 'You give' : esc(o.fromName) + ' gives') + ':</span> ' + sideTxt(o.give) + (o.valueTm ? ' <span style="color:#888">(' + fmt(o.valueTm.give, 2) + ' Energy)</span>' : '') + '<br><span style="color:#4fd17a">' + (mine ? 'You get' : 'You give') + ':</span> ' + sideTxt(o.get) + (o.valueTm ? ' <span style="color:#888">(' + fmt(o.valueTm.get, 2) + ' Energy)</span>' : '') + '</div>'
          + (o.message ? '<div style="color:#cbbd9c;font-style:italic">“' + esc(o.message) + '”</div>' : '') + (acts ? '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' + acts + '</div>' : '') + '</div>';
      }).join('');
      wirePicker(b);
      Array.prototype.forEach.call(b.querySelectorAll('button[data-a]'), function (bt) {
        bt.onclick = function () {
          var a = bt.getAttribute('data-a'), id = bt.getAttribute('data-o'), o = L.find(function (x) { return x.offerId === id; });
          if (a === 'counter') { open(o.fromUserId, o.fromName, { give: JSON.parse(JSON.stringify(o.get)), get: JSON.parse(JSON.stringify(o.give)), counterOf: id }); return; }
          if (a === 'accept' && !confirm('Accept this trade? Everything moves straight away.')) return;
          bt.disabled = true;
          api().post('/trade/respond', { userId: p.userId, offerId: id, action: a }).then(function (r) {
            if (!r || !r.ok) throw new Error((r && r.error) || 'Failed');
            toast(a === 'accept' ? '🤝 Trade complete!' : 'Done', 'success');
            try { w.cfgGame._syncPlayer && w.cfgGame._syncPlayer(); } catch (_) {}
            inbox();
          }).catch(function (e) { toast(e.message || 'Failed', 'error'); bt.disabled = false; });
        };
      });
    }).catch(function (e) { b.innerHTML = '<div style="color:#ff9a9a">' + esc(e.message || e) + '</div>'; });
  }
  w.TMTrade = { open: open, inbox: inbox, close: close };
})(window, document);
