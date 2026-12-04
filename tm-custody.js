/* 🤝 tm-custody.js — hand real pieces over person to person (Ryan 2026-10-21)
   Every Specimen Card has a secret 9-digit CARD CODE written on the back of its ID card.
   • My pieces: write down a newly issued code · set your own code · start a hand-over (enter the current code) · see the ledger
   • Receive a piece: enter the Card ID + the code from the back of the card → the card, its Energy bond and its history
     move to you, and you get a NEW code at once (the old owner's code stops working).
   TMCustody.render(el) */
(function (w, d) {
  'use strict';
  if (w.TMCustody) return;
  function g() { return w.cfgGame || null; }
  function api() { return g() && g()._api; }
  function me() { return g() && g().getPlayer && g().getPlayer(); }
  function toast(m, t) { try { g()._toast(m, t); } catch (_) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtCode(c) { c = String(c || ''); return c.slice(0, 3) + ' ' + c.slice(3, 6) + ' ' + c.slice(6, 9); }
  function digits(v) { return String(v || '').replace(/\D/g, '').slice(0, 9); }
  var CSS = '.tmc-wrap{font-size:13px;color:#e6e6e6;line-height:1.5}.tmc-box{border:1px solid rgba(255,215,0,.3);border-radius:12px;padding:10px 12px;margin:8px 0;background:rgba(255,255,255,.03)}'
    + '.tmc-box h4{margin:0 0 6px;color:#ffd86b;font-size:15px}.tmc-code{font:900 26px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:3px;color:#7cff9b;background:#0c1a12;border:1px dashed #7cff9b;border-radius:10px;padding:8px 12px;text-align:center;margin:6px 0}'
    + '.tmc-wrap input{padding:9px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:#151220;color:#fff;font-size:15px}.tmc-wrap input.pin{font-family:ui-monospace,Menlo,Consolas,monospace;letter-spacing:2px;width:150px}'
    + '.tmc-wrap button{min-height:38px;padding:7px 12px;border-radius:9px;border:1px solid rgba(255,215,0,.5);background:rgba(255,215,0,.12);color:#ffe39a;font-weight:800;cursor:pointer}.tmc-wrap button.go{border-color:#7cff9b;color:#7cff9b;background:rgba(124,255,155,.12)}'
    + '.tmc-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}.tmc-q{font-size:11.5px;color:#aaa}.tmc-chain div{padding:3px 0;border-bottom:1px dotted rgba(255,255,255,.1);font-size:12px}';
  function css() { if (d.getElementById('tmc-css')) return; var s = d.createElement('style'); s.id = 'tmc-css'; s.textContent = CSS; d.head.appendChild(s); }

  function render(el) {
    css(); var p = me(); if (!p) { el.innerHTML = '<div class="tmm-empty">Sign in to hand pieces over.</div>'; return; }
    el.innerHTML = '<div class="tmc-wrap"><div class="tmc-box"><h4>📥 Receive a piece</h4><div class="tmc-q">Got a real piece from another player? Enter the <b>Card ID</b> from the front of its ID card and the <b>9-digit card code</b> written on the back. The digital Specimen Card, its Energy bond and its history move to you, and you get a new code that only you know.</div>'
      + '<div class="tmc-row"><input class="cid" placeholder="Card ID (e.g. TFV-…)" style="width:190px"><input class="pin rc" inputmode="numeric" maxlength="11" placeholder="9-digit code"><input class="place" placeholder="Where (city) — optional" style="width:170px"><button class="go rcv">📥 Receive</button></div>'
      + '<div class="rres"></div></div><div class="tmc-mine"><div class="tmm-empty">Loading your pieces…</div></div>'
      + '<div class="tmc-q" style="margin-top:8px">🔐 How it works: the owner starts a hand-over by entering the card\'s current code (it is never sent to the buyer — it travels on the back of the card). The buyer enters the same code to receive it, and a new code is issued at once, so the previous owner can\'t take it back. Each hand-over is a link in a tamper-evident hash chain: who, where, when, the price, and the Energy bond at that moment. Energy bonded to a piece is out of circulation for good — it is locked into the piece and travels with it.</div></div>';
    var pin = el.querySelector('.rc'); pin.oninput = function () { pin.value = digits(pin.value); };
    el.querySelector('.rcv').onclick = function () {
      var cid = el.querySelector('.cid').value.trim(), code = digits(pin.value); if (!cid || code.length !== 9) { toast('Enter the Card ID and the 9-digit code', 'error'); return; }
      var bt = this; bt.disabled = true;
      api().post('/custody/claim', { userId: p.userId, cardId: cid, code: code, place: el.querySelector('.place').value.trim() }).then(function (r) {
        bt.disabled = false; if (!r || !r.ok) throw new Error((r && r.error) || 'Could not receive it');
        el.querySelector('.rres').innerHTML = '<div class="tmc-box" style="border-color:#7cff9b"><b style="color:#7cff9b">🤝 It\'s yours.</b> Your NEW card code — write it on the back of the ID card now (cross out the old one):<div class="tmc-code">' + fmtCode(r.newCode) + '</div>'
          + (r.bond ? '<div class="tmc-q">⚡ ' + r.bond.tm + ' Energy bonded to this piece came with it (adds $' + (Number(r.bond.valueUsd) || 0).toFixed(2) + ').</div>' : '') + '</div>';
        toast(r.message, 'success'); loadMine(el, p);
      }).catch(function (e) { bt.disabled = false; toast(e.message || String(e), 'error'); });
    };
    loadMine(el, p);
  }

  function loadMine(el, p) {
    var box = el.querySelector('.tmc-mine');
    api().get('/custody/mine?userId=' + encodeURIComponent(p.userId)).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'Could not load');
      if (!r.cards.length) { box.innerHTML = '<div class="tmm-empty">You don\'t hold any real pieces yet. Buy one in Merlin\'s shop or a vendor shop, or receive one from another player above.</div>'; return; }
      box.innerHTML = '<h4 style="color:#ffd86b;margin:12px 0 4px">🪪 My pieces (' + r.cards.length + ')</h4>' + r.cards.map(function (c) {
        return '<div class="tmc-box" data-c="' + esc(c.cardId) + '"><div style="display:flex;gap:10px;align-items:center">' + (c.photo ? '<img src="' + esc(c.photo) + '" style="width:54px;height:54px;object-fit:cover;border-radius:8px">' : '<div style="font-size:30px">🪨</div>')
          + '<div style="flex:1"><b>' + esc(c.name) + '</b><div class="tmc-q">Card ID <b>' + esc(c.cardId) + '</b> · owner #' + c.owners + (c.locked ? ' · <b style="color:#ff8a7a">locked after wrong codes — set a new code</b>' : '') + '</div></div></div>'
          + (c.newCode ? '<div style="margin-top:6px">✍️ <b>Write this code on the back of the ID card</b> — you\'ll need it to hand the piece over, and whoever receives it enters it:<div class="tmc-code">' + fmtCode(c.newCode) + '</div><button class="ack">✓ I\'ve written it on the card</button></div>' : '')
          + (c.pending ? '<div style="margin-top:6px;color:#ffd86b">🤝 Hand-over open' + (c.pending.toName ? ' to ' + esc(c.pending.toName) : '') + (c.pending.priceUsd ? ' · $' + c.pending.priceUsd : '') + ' · until ' + esc(String(c.pending.expiresAt).slice(0, 10)) + '. Give the buyer the piece and its card.</div><div class="tmc-row"><button class="cancel">✖ Cancel hand-over</button></div>'
            : '<div class="tmc-row"><button class="go hand">🤝 Hand over…</button><button class="setc">🔁 New / own code…</button><button class="chain">📜 Ledger</button></div>')
          + '<div class="form"></div><div class="chainbox"></div></div>';
      }).join('');
      Array.prototype.forEach.call(box.querySelectorAll('[data-c]'), function (cel) {
        var cid = cel.getAttribute('data-c'), form = cel.querySelector('.form');
        function q(s) { return cel.querySelector(s); }
        if (q('.ack')) q('.ack').onclick = function () { api().post('/custody/ack', { userId: p.userId, cardId: cid }).then(function () { loadMine(el, p); }); };
        if (q('.cancel')) q('.cancel').onclick = function () { api().post('/custody/cancel', { userId: p.userId, cardId: cid }).then(function (r) { toast(r.message || 'Cancelled', 'success'); loadMine(el, p); }); };
        if (q('.hand')) q('.hand').onclick = function () {
          form.innerHTML = '<div class="tmc-q" style="margin-top:6px">Enter this card\'s <b>current code</b> to start the hand-over (it proves you hold the card). Do not send the code to the buyer — it goes with the piece, on the back of the card.</div>'
            + '<div class="tmc-row"><input class="pin cur" inputmode="numeric" maxlength="11" placeholder="current code"><input class="usd" type="number" min="0" step="0.01" placeholder="price $ (optional)" style="width:130px"><input class="who" placeholder="buyer\'s name (optional)" style="width:150px"><input class="where" placeholder="where (city)" style="width:130px"><button class="go start">Start hand-over</button></div>';
          var ci = form.querySelector('.cur'); ci.oninput = function () { ci.value = digits(ci.value); };
          form.querySelector('.start').onclick = function () { var code = digits(ci.value); if (code.length !== 9) { toast('Enter the 9-digit code', 'error'); return; }
            if (!w.confirm('Start handing over this piece? Whoever enters the card code next will become its owner.')) return;
            api().post('/custody/release', { userId: p.userId, cardId: cid, code: code, priceUsd: Math.max(0, Number(form.querySelector('.usd').value) || 0), toName: form.querySelector('.who').value.trim(), place: form.querySelector('.where').value.trim() }).then(function (r) {
              if (!r || !r.ok) throw new Error((r && r.error) || 'Could not start it'); toast(r.message, 'success'); loadMine(el, p); }).catch(function (e) { toast(e.message || String(e), 'error'); }); };
        };
        if (q('.setc')) q('.setc').onclick = function () {
          form.innerHTML = '<div class="tmc-q" style="margin-top:6px">Set your own 9-digit code (not a simple pattern), or leave it empty for a random one. The old code stops working, so update the back of the card.</div><div class="tmc-row"><input class="pin own" inputmode="numeric" maxlength="11" placeholder="your code (optional)"><button class="save">Set code</button></div>';
          var oi = form.querySelector('.own'); oi.oninput = function () { oi.value = digits(oi.value); };
          form.querySelector('.save').onclick = function () { api().post('/custody/code', { userId: p.userId, cardId: cid, newCode: digits(oi.value) || undefined }).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'Could not set it'); toast(r.message, 'success'); loadMine(el, p); }).catch(function (e) { toast(e.message || String(e), 'error'); }); };
        };
        if (q('.chain')) q('.chain').onclick = function () { var cb = q('.chainbox'); cb.innerHTML = '<div class="tmc-q">Loading…</div>';
          api().get('/custody/chain?cardId=' + encodeURIComponent(cid)).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'No ledger yet');
            cb.innerHTML = '<div class="tmc-chain" style="margin-top:6px"><b>📜 Ledger</b> ' + (r.verified ? '<span style="color:#7cff9b">✓ chain verified</span>' : '<span style="color:#ff8a7a">⚠ chain does not verify</span>') + r.chain.map(function (x) {
              return '<div>#' + x.seq + ' · ' + esc(String(x.at).slice(0, 10)) + ' · ' + (x.kind === 'issued' ? 'issued to <b>' + esc(x.to) + '</b>' + (x.note ? ' — ' + esc(x.note) : '') : '<b>' + esc(x.from) + '</b>' + (x.fromPlace ? ' (' + esc(x.fromPlace) + ')' : '') + ' → <b>' + esc(x.to) + '</b>' + (x.toPlace ? ' (' + esc(x.toPlace) + ')' : '') + (x.priceUsd ? ' · $' + x.priceUsd : '') + (x.bond ? ' · ⚡' + x.bond.tm + ' bonded' : ''))
                + ' <span class="tmc-q">' + esc(x.hash) + '…</span></div>'; }).join('') + '</div>'; }).catch(function (e) { cb.innerHTML = '<div class="tmc-q">' + esc(e.message) + '</div>'; }); };
      });
    }).catch(function (e) { box.innerHTML = '<div class="tmm-empty">' + esc(e.message || e) + '</div>'; });
  }
  w.TMCustody = { render: render };
})(window, document);
