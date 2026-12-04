/* ⚡ tm-bonds.js — Energy bonds panel (Ryan 2026-10-21)
   Give ARAYA Energy to a displayed mineral: it is bonded to that piece forever, follows its Specimen Card through
   every sale, and the Energy's USD value is locked to the card each time it sells.
   • only whole, positive amounts can be typed (no minus, no exponent, no decimals); never more than your balance
   • a confirmation sheet explains exactly what happens and shows before → after (your balance, the bond, the USD it adds)
   • a one-way debit with a receipt id, logged in your Energy history and on the bond; a double tap never debits twice
   • when it succeeds the panel, your balance and every listing line for this piece refresh at once
   TMBonds.box(containerEl, key, title)   key = 'spc:<specimenId>' | 'vl:<vendorListingId>' */
(function (w, d) {
  'use strict';
  if (w.TMBonds) return;
  function g() { return w.cfgGame || null; }
  function api() { return g() && g()._api; }
  function me() { return g() && g().getPlayer && g().getPlayer(); }
  function toast(m, t) { try { g()._toast(m, t); } catch (_) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function usd(n) { return '$' + (Number(n) || 0).toFixed(2); }
  function fmt(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString(); }
  function bal() { var p = me(), v = p && Number(p.arayaEnergyBalance); return isFinite(v) && p.arayaEnergyBalance != null ? Math.max(0, v) : null; }   // null = not known on this screen (the server still checks)
  var CSS = '.tmb-box{margin-top:10px;border:1px solid rgba(124,255,155,.35);border-radius:12px;padding:10px 12px;background:linear-gradient(135deg,rgba(20,60,40,.35),rgba(10,10,20,.4));font-size:12.5px;color:#ddd;line-height:1.45}'
    + '.tmb-box b.v{color:#7cff9b;font-size:16px}.tmb-row{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;align-items:center}.tmb-row input{width:120px;padding:9px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:#151220;color:#fff;font-size:15px}'
    + '.tmb-row input.bad{border-color:#ff7a7a}.tmb-row button,.tmb-sheet button{min-height:40px;padding:8px 12px;border-radius:9px;border:1px solid rgba(124,255,155,.6);background:rgba(124,255,155,.12);color:#7cff9b;font-weight:800;cursor:pointer}.tmb-row button:disabled,.tmb-sheet button:disabled{opacity:.45;cursor:not-allowed}'
    + '.tmb-q{font-size:11.5px;color:#aaa;margin-top:4px}.tmb-hist{margin-top:6px;font-size:11.5px;color:#bbb}.tmb-hist div{padding:2px 0;border-bottom:1px dotted rgba(255,255,255,.08)}'
    + '.tmb-ov{position:fixed;inset:0;z-index:2147483640;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:12px}'
    + '.tmb-sheet{max-width:440px;width:100%;max-height:92vh;overflow:auto;background:#0f1a14;border:1px solid rgba(124,255,155,.5);border-radius:14px;padding:14px 16px;color:#e8f5ec;font-size:13px;line-height:1.5;box-shadow:0 20px 50px rgba(0,0,0,.6)}'
    + '.tmb-sheet h3{margin:0 0 6px;color:#7cff9b;font-size:17px}.tmb-sheet ul{margin:6px 0 8px 18px;padding:0}.tmb-sheet li{margin:3px 0}'
    + '.tmb-t{width:100%;border-collapse:collapse;margin:8px 0;font-size:12.5px}.tmb-t td{padding:4px 2px;border-bottom:1px dotted rgba(255,255,255,.12)}.tmb-t td:nth-child(2),.tmb-t td:nth-child(3){text-align:right;white-space:nowrap}.tmb-t td:nth-child(3){color:#7cff9b;font-weight:800}'
    + '.tmb-ack{display:flex;gap:8px;align-items:flex-start;margin:8px 0;font-size:12.5px}.tmb-ack input{margin-top:3px;width:18px;height:18px}.tmb-btns{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}.tmb-btns .no{border-color:rgba(255,255,255,.3);color:#ddd;background:transparent}';
  /** a tiny daily chart of the bond's USD value */
  function spark(pts, wd, ht, col) { pts = (pts || []).filter(function (v) { return v != null; }); if (pts.length < 2) return ''; wd = wd || 160; ht = ht || 36; var mn = Math.min.apply(null, pts), mx = Math.max.apply(null, pts), sp = mx - mn || 1;
    var P = pts.map(function (v, i) { return (i / (pts.length - 1) * wd).toFixed(1) + ',' + (ht - 3 - (v - mn) / sp * (ht - 6)).toFixed(1); }).join(' ');
    return '<svg width="' + wd + '" height="' + ht + '" viewBox="0 0 ' + wd + ' ' + ht + '" style="vertical-align:middle"><polyline fill="none" stroke="' + (col || '#7cff9b') + '" stroke-width="1.8" points="' + P + '"/></svg>'; }
  function chg(p) { if (p == null) return ''; return ' <span style="color:' + (p >= 0 ? '#7cff9b' : '#ff8a7a') + '">' + (p >= 0 ? '▲' : '▼') + Math.abs(p).toFixed(1) + '% today</span>'; }
  function css() { if (d.getElementById('tmb-css')) return; var s = d.createElement('style'); s.id = 'tmb-css'; s.textContent = CSS; d.head.appendChild(s); }

  /** parse what was typed: whole positive Energy only */
  function amount(v) { v = String(v == null ? '' : v).trim(); if (!/^\d{1,7}$/.test(v)) return 0; var n = parseInt(v, 10); return n >= 1 && n <= 1e6 ? n : 0; }
  /** let every listing line for this piece show the new bond (tm-mineralshop / tm-vendors mark them with data-bond-key) */
  function broadcast(key, B) {
    Array.prototype.forEach.call(d.querySelectorAll('[data-bond-key="' + key + '"]'), function (el) { el.innerHTML = '⚡ ' + fmt(B.tm) + ' Energy bonded · ' + usd(B.todayUsd != null ? B.todayUsd : B.valueUsd) + ' today'; el.style.display = ''; });
    try { w.dispatchEvent(new CustomEvent('tm:bond', { detail: { key: key, bond: B } })); } catch (_) {}
  }

  function confirmSheet(o, onYes) {
    var px = o.B && o.B.energyUsd || 0, tm = o.tm, b0 = bal(), t0 = (o.B && o.B.tm) || 0, v0 = (o.B && o.B.valueUsd) || 0;
    var ov = d.createElement('div'); ov.className = 'tmb-ov';
    ov.innerHTML = '<div class="tmb-sheet" role="dialog" aria-modal="true"><h3>⚡ Bond Energy to this mineral?</h3>'
      + '<div><b>' + esc(o.title || 'This specimen') + '</b></div>'
      + '<div class="tmb-q" style="color:#cfe">What an Energy bond is</div><ul>'
      + '<li><b>A one-way burn into the piece.</b> The Energy leaves your balance and the exchangeable supply for good. It is locked to this <b>physical specimen</b> and its <b>digital Specimen Card</b>, and it can never be withdrawn, refunded, sold or moved anywhere else.</li>'
      + '<li><b>It backs the piece.</b> The bonded Energy adds to the specimen\'s value. The piece is backed by its own price plus every ⚡ ever bonded to it.</li>'
      + '<li><b>It travels with it.</b> When the piece changes hands (a sale, or a hand-over confirmed with the 9-digit card code), the bond goes to the new owner with the card. Each time the piece sells, the bond\'s dollar value is locked at that day\'s Energy price.</li>'
      + '<li><b>It is recorded.</b> You get a receipt. It is logged in your Energy history and on the bond\'s public history, with your name, the amount and the price.</li></ul>'
      + '<table class="tmb-t"><tr><td></td><td>now</td><td>after</td></tr>'
      + (b0 != null ? '<tr><td>Your Energy balance</td><td>⚡' + fmt(b0) + '</td><td>⚡' + fmt(b0 - tm) + '</td></tr>' : '<tr><td>Your Energy balance</td><td colspan="2">− ⚡' + fmt(tm) + '</td></tr>')
      + '<tr><td>Energy bonded to this piece</td><td>⚡' + fmt(t0) + '</td><td>⚡' + fmt(t0 + tm) + '</td></tr>'
      + '<tr><td>USD the bond adds (today)</td><td>' + usd(v0) + '</td><td>' + usd(v0 + tm * px) + '</td></tr></table>'
      + '<div class="tmb-q">At today\'s Energy price (' + usd(px) + ' per ⚡) your ⚡' + fmt(tm) + ' ≈ <b style="color:#7cff9b">' + usd(tm * px) + '</b>. Until the next sale locks it, the unlocked part moves with the Energy price.</div>'
      + '<label class="tmb-ack"><input type="checkbox" class="tmb-ok"> <span>I understand this is permanent. ⚡' + fmt(tm) + ' leaves my balance and stays bonded to this mineral.</span></label>'
      + '<div class="tmb-btns"><button class="no">Cancel</button><button class="yes" disabled>⚡ Bond ⚡' + fmt(tm) + '</button></div></div>';
    d.body.appendChild(ov);
    var yes = ov.querySelector('.yes'), ok = ov.querySelector('.tmb-ok');
    ok.onchange = function () { yes.disabled = !ok.checked; };
    function close() { ov.remove(); }
    ov.querySelector('.no').onclick = close; ov.onclick = function (e) { if (e.target === ov) close(); };
    yes.onclick = function () { yes.disabled = true; yes.textContent = 'Bonding…'; onYes(close, function () { yes.disabled = !ok.checked; yes.textContent = '⚡ Bond ⚡' + fmt(tm); }); };
  }

  function render(el, B, key, title, receipt) {
    var has = B && B.tm > 0, p = me();
    el.innerHTML = '<div class="tmb-box"><div>⚡ <b>Energy bond</b> — ' + (has ? '<b class="v">' + fmt(B.tm) + ' ⚡</b> bonded by ' + B.givers + ' player' + (B.givers === 1 ? '' : 's') + ' · worth <b class="v">' + usd(B.todayUsd != null ? B.todayUsd : B.valueUsd) + '</b> today' + chg(B.dayChangePct) : 'no Energy bonded yet') + '</div>'
      + (has && B.daily && B.daily.length > 1 ? '<div class="tmb-q">📈 Daily value (' + B.daily.length + ' days): ' + spark(B.daily.map(function (x) { return x.usd; })) + ' ' + usd(B.daily[0].usd) + ' → ' + usd(B.daily[B.daily.length - 1].usd) + '</div>' : (has ? '<div class="tmb-q">📈 Valued every day at that day\'s Energy price — the daily chart builds from today.</div>' : ''))
      + (receipt ? '<div class="tmb-q" style="color:#7cff9b">✓ Bonded ⚡' + fmt(receipt.tm) + ' (≈' + usd(receipt.usd) + ') · receipt <b>' + esc(receipt.id) + '</b> · your balance ⚡' + fmt(receipt.balanceAfter) + '</div>' : '')
      + (has && B.lockedUsd ? '<div class="tmb-q">🔒 ' + fmt(B.lockedTm) + ' ⚡ locked at ' + usd(B.lockedPx) + '/⚡ = <b>' + usd(B.lockedUsd) + '</b> when it last sold (' + esc(String(B.lockedAt || '').slice(0, 10)) + ')' + (B.tm > B.lockedTm ? ' · +' + fmt(B.tm - B.lockedTm) + ' ⚡ since, at today\'s ' + usd(B.energyUsd) : '') + '</div>' : '')
      + (has && B.shared ? '<div class="tmb-q" style="color:#bfe8cf">🔗 Shared with the game: the card keeps <b>⚡' + fmt(B.shared.cardTm) + '</b>; <b>⚡' + fmt(B.shared.sharedTm) + '</b> (' + B.shared.sharePct + '%) is spread over <b>' + B.shared.pieces + '</b> in-game piece' + (B.shared.pieces === 1 ? '' : 's') + ' from its deposit (specimens found there, rough, cut gems, jewelry). Each holds a slice, and none can be sold below it. <a href="#" class="tmb-sh" style="color:#7cff9b">See the pieces</a><div class="tmb-shl"></div></div>' : '')
      + '<div class="tmb-q">An Energy bond is a one-way transfer of your Energy into this piece. It raises the value of the physical specimen and its digital Specimen Card, and stays with them through every sale.</div>'
      + (p ? '<div class="tmb-row"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="7" value="10" class="tmb-n" aria-label="Energy to bond"> ⚡ <button class="tmb-go">⚡ Bond Energy…</button><span class="tmb-q tmb-eq"></span></div>'
        + (bal() != null ? '<div class="tmb-q">Your balance: ⚡<b class="tmb-bal">' + fmt(bal()) + '</b></div>' : '') : '<div class="tmb-q">Sign in to bond Energy.</div>')
      + (has && B.recent && B.recent.length ? '<div class="tmb-hist"><b>Bond history</b>' + B.recent.slice(0, 5).map(function (e) { return '<div>' + esc(String(e.at || '').slice(0, 10)) + ' · ' + esc(e.name) + ' bonded ⚡' + fmt(e.tm) + ' (≈' + usd(e.usdThen) + ' then)' + (e.id ? ' · ' + esc(e.id) : '') + '</div>'; }).join('') + '</div>' : '')
      + '</div>';
    var shl = el.querySelector('.tmb-sh'); if (shl) shl.onclick = function (e) { e.preventDefault(); var L = el.querySelector('.tmb-shl'); L.innerHTML = 'Loading…';
      api().get('/bonds/shares?key=' + encodeURIComponent(key)).then(function (r) { var S = r && r.shares; if (!S) return; L.innerHTML = '<div class="tmb-hist">' + S.items.map(function (x) { return '<div>' + ({ specimen: '🏛️', rough: '🪨', cut: '💎', jewelry: '💍' }[x.kind] || '•') + ' ' + esc(x.name) + (x.owner ? ' · ' + esc(x.owner) : '') + ' · ⚡' + fmt(x.tm) + ' (≈' + usd(x.usd) + ')</div>'; }).join('') + '</div>'; }).catch(function () { L.innerHTML = ''; }); };
    var n = el.querySelector('.tmb-n'), go = el.querySelector('.tmb-go'), eq = el.querySelector('.tmb-eq');
    function upd() {
      if (!n) return; var clean = n.value.replace(/[^0-9]/g, '').slice(0, 7); if (clean !== n.value) n.value = clean;   // digits only — no "-", "e", "+" or "."
      var tm = amount(n.value), over = bal() != null && tm > bal(); n.classList.toggle('bad', !tm || over);
      if (eq) eq.textContent = !tm ? 'Enter a whole number of at least 1' : over ? 'More than your balance' : '≈ ' + usd(tm * ((B && B.energyUsd) || 0)) + ' today';
      if (go) go.disabled = !tm || over;
    }
    if (n) { n.oninput = upd; n.onkeydown = function (e) { if (['-', '+', 'e', 'E', '.', ','].indexOf(e.key) >= 0) e.preventDefault(); }; upd(); }
    if (go) go.onclick = function () {
      var tm = amount(n.value); if (!tm) { toast('Enter a whole, positive amount of Energy', 'error'); return; }
      if (bal() != null && tm > bal()) { toast('You have ⚡' + fmt(bal()) + ' Energy', 'error'); return; }
      var nonce = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      confirmSheet({ B: B, tm: tm, title: title }, function (close, undo) {
        api().post('/bonds/infuse', { userId: me().userId, key: key, tm: tm, nonce: nonce }).then(function (r) {
          if (!r || !r.ok) throw new Error((r && r.error) || 'Could not bond the Energy');
          close(); toast('⚡ ' + r.message, 'success');
          try { var pl = me(); if (pl && r.balance != null) pl.arayaEnergyBalance = r.balance; } catch (_) {}
          render(el, r.bond, key, title, r.receipt); broadcast(key, r.bond);
          try { g()._syncPlayer && g()._syncPlayer(); } catch (_) {}
        }).catch(function (e) { undo(); toast(e.message || String(e), 'error'); });
      });
    };
  }
  function box(el, key, title) {
    if (!el || !key) return; css(); el.innerHTML = '<div class="tmb-box">⚡ Loading the Energy bond…</div>';
    api().get('/bonds/of?key=' + encodeURIComponent(key)).then(function (r) { render(el, r && r.bond, key, title); }).catch(function () { el.innerHTML = ''; });
  }
  /** ⚡ the most-bonded real pieces — what players have chosen to back with burned Energy */
  function top(el) { if (!el) return; css(); el.innerHTML = '<div class="tmb-box">Loading the most-bonded pieces…</div>';
    api().get('/bonds/top').then(function (r) { if (!r || !r.ok) throw new Error('Could not load');
      el.innerHTML = '<div class="tmb-box"><div><b class="v">⚡ ' + fmt(r.totalTm) + '</b> Energy burned into real pieces — worth <b class="v">' + usd(r.totalTodayUsd != null ? r.totalTodayUsd : r.totalUsd) + '</b> at today\'s price (' + usd(r.energyUsd) + '/⚡). It\'s out of circulation for good.</div>'
        + '<div class="tmb-q">The pieces players have backed most. Anyone can bond Energy to any real piece — because they love it, think it\'s undervalued, or just because. The more that\'s bonded, the more the piece and its Specimen Card carry.</div>'
        + (r.top.length ? '<div class="tmb-hist">' + r.top.map(function (x, i) { return '<div style="display:flex;gap:8px;align-items:center;padding:4px 0"><b style="width:22px">#' + (i + 1) + '</b><span style="flex:1">' + esc(x.title || x.key) + '<br><span class="tmb-q">⚡' + fmt(x.tm) + ' from ' + x.givers + ' player' + (x.givers === 1 ? '' : 's') + '</span></span>' + spark(x.spark, 90, 26) + '<span style="text-align:right;min-width:90px"><b style="color:#7cff9b">' + usd(x.todayUsd) + '</b>' + chg(x.dayChangePct) + '</span></div>'; }).join('') + '</div>' : '<div class="tmb-q">Nothing bonded yet — be the first.</div>') + '</div>';
    }).catch(function (e) { el.innerHTML = '<div class="tmb-box">' + esc(e.message || e) + '</div>'; }); }
  w.TMBonds = { box: box, top: top, _amount: amount };
})(window, document);
