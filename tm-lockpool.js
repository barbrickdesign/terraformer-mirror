/* 🔒 Community Lock-up Pool view (Ryan 2026-10-14) — shown in the Energy Wallet.
   A donut chart of all Energy locked in the in-game Lock-up Pool: one slice per player per pool (weekly / monthly /
   yearly), sized by its share of the pool. Each slice fills outward like a progress bar as its unlock clock runs.
   Below: every lock with its owner, amount, share and time left, and a log of deposits to the pool.
   Server: game-api lockup.js GET /lockup/pool */
(function (w, d) {
  'use strict';
  if (w.TMLockPool) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n, dp) { return Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: dp == null ? 2 : dp }); }
  function ago(t) { var m = Math.round((Date.now() - (Date.parse(t || '') || 0)) / 6e4); if (!t) return ''; return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function color(i) { return 'hsl(' + Math.round((i * 137.508 + 42) % 360) + ',78%,58%)'; }
  // annulus sector path from angle a0 to a1 (radians, 0 = top, clockwise), radii r0..r1, centre c
  function sector(c, r0, r1, a0, a1) {
    if (a1 - a0 >= Math.PI * 2 - 1e-6) a1 = a0 + Math.PI * 2 - 1e-4;
    var p = function (r, a) { return [c + r * Math.sin(a), c - r * Math.cos(a)]; }, big = a1 - a0 > Math.PI ? 1 : 0;
    var A = p(r1, a0), B = p(r1, a1), C = p(r0, a1), D = p(r0, a0);
    return 'M' + A[0].toFixed(2) + ',' + A[1].toFixed(2) + 'A' + r1 + ',' + r1 + ' 0 ' + big + ' 1 ' + B[0].toFixed(2) + ',' + B[1].toFixed(2)
      + 'L' + C[0].toFixed(2) + ',' + C[1].toFixed(2) + 'A' + r0 + ',' + r0 + ' 0 ' + big + ' 0 ' + D[0].toFixed(2) + ',' + D[1].toFixed(2) + 'Z';
  }
  function status(x, P) {
    if (x.done) return '<span style="color:#7cff9b">✅ unlocked — can be released</span>';
    if (!P.clockStarted) return '🔒 locked · the unlock clock starts at a $' + fmt((P.gateMcapUsd || 100000) / 1000, 0) + 'k market cap, then ' + fmt(x.daysLeft, 1) + ' active days';
    return '🔒 ' + fmt(x.daysLeft, 1) + ' of ' + x.termDays + ' active days left';
  }
  function render(el) {
    if (!el) return; var A = api(); if (!A) { el.innerHTML = '<div class="tm-muted">Pool unavailable.</div>'; return; }
    el.innerHTML = '<h4>🔒 Community Lock-up Pool</h4><div class="tm-muted">Loading the pool…</div>';
    A.get('/lockup/pool').then(function (P) {
      if (!P || !P.ok) throw new Error((P && P.error) || 'pool unavailable');
      var S = P.slices || [], C = 110, R1 = 104, R0 = 50, a = 0, svg = '';
      S.forEach(function (x, i) {
        var span = Math.max(0.004, (x.pct / 100) * Math.PI * 2), col = color(i), fill = R0 + (R1 - R0) * Math.max(0.04, x.progressPct / 100);
        svg += '<g data-lp="' + i + '" style="cursor:pointer"><path d="' + sector(C, R0, R1, a, a + span) + '" fill="' + col + '" fill-opacity=".22" stroke="#0b0d14" stroke-width="1.2"/>'
          + '<path d="' + sector(C, R0, fill, a, a + span) + '" fill="' + col + '" stroke="#0b0d14" stroke-width="1.2"/></g>';
        a += span;
      });
      if (!S.length) svg = '<circle cx="110" cy="110" r="77" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="54"/>';
      var mc = Number(P.mcapUsd) || 0, gate = P.gateMcapUsd || 100000, gp = Math.min(100, mc / gate * 100);
      var h = '<h4>🔒 Community Lock-up Pool</h4>'
        + '<div class="tm-muted" style="margin-bottom:6px">ARAYA Energy that players have locked in the game. Locked Energy can’t be spent, converted or cashed out until its unlock clock finishes, and the clock only starts once Energy reaches a <b>$' + fmt(gate / 1000, 0) + 'k market cap</b>. Each slice is one lock, sized by its share of the pool, and it fills outward as its time runs down.</div>'
        + '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center">'
        + '<div style="position:relative;width:220px;height:220px;flex:0 0 auto;margin:auto"><svg viewBox="0 0 220 220" width="220" height="220" id="lp-svg">' + svg + '</svg>'
        + '<div id="lp-mid" style="position:absolute;left:55px;top:55px;width:110px;height:110px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none">'
        + '<div style="font:800 17px system-ui;color:#ffd86b">' + fmt(P.total, 0) + ' ⚡</div>' + (w.TMUsd ? '<div style="font-size:11px;color:#8fe3a3;font-weight:700">≈' + w.TMUsd.fmt(P.total) + '</div>' : '') + '<div class="tm-muted" style="font-size:10.5px">locked by ' + P.holders + ' player' + (P.holders === 1 ? '' : 's') + '</div></div></div>'
        + '<div style="flex:1;min-width:180px;font-size:12px">'
        + '<div style="margin-bottom:6px"><b>Market cap</b> ' + (mc ? '$' + fmt(mc, 0) : '—') + ' of $' + fmt(gate, 0) + (P.clockStarted ? ' · <span style="color:#7cff9b">unlock clocks running</span>' : ' · <span style="color:#ffcf8a">unlock clocks not started yet</span>')
        + '<div style="height:8px;background:rgba(255,255,255,.08);border-radius:5px;overflow:hidden;margin-top:3px"><div style="height:100%;width:' + gp.toFixed(1) + '%;background:linear-gradient(90deg,#c9a24a,#ffd86b)"></div></div></div>'
        + '<div>Still locked: <b>' + fmt(P.lockedNow, 0) + ' ⚡</b>' + (P.matured ? ' · ready to release: ' + fmt(P.matured, 0) + ' ⚡' : '') + '</div>'
        + '<div class="tm-muted" style="margin-top:4px">Tap a slice or a row to highlight it. Lock your own Energy in Profile → 🔒 Energy Lock-Up.</div></div></div>'
        + '<div id="lp-rows" style="margin-top:10px;max-height:300px;overflow:auto">' + (S.length ? S.map(function (x, i) {
          return '<div data-lpr="' + i + '" style="display:flex;gap:8px;align-items:center;padding:6px 4px;border-top:1px solid rgba(255,255,255,.06);border-radius:6px;cursor:pointer">'
            + '<span style="width:12px;height:12px;border-radius:3px;background:' + color(i) + ';flex:0 0 auto"></span>'
            + '<div style="flex:1;min-width:0"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:baseline"><b style="color:#ffd86b">' + esc(x.name) + '</b><span class="tm-muted" style="font-size:11px">' + esc(x.tierName) + ' pool · ' + x.termDays + ' days</span><span style="margin-left:auto;font-weight:800">' + fmt(x.amount) + ' ⚡' + (w.TMUsd ? w.TMUsd.tag(x.amount) : '') + ' <span class="tm-muted" style="font-weight:400">(' + fmt(x.pct, 1) + '%)</span></span></div>'
            + '<div style="height:6px;background:rgba(255,255,255,.08);border-radius:4px;overflow:hidden;margin:3px 0"><div style="height:100%;width:' + x.progressPct + '%;background:' + color(i) + '"></div></div>'
            + '<div class="tm-muted" style="font-size:11px">' + status(x, P) + (x.lockedAt ? ' · locked ' + esc(ago(x.lockedAt)) : '') + '</div></div></div>';
        }).join('') : '<div class="tm-muted">Nothing is locked yet. Be the first: Profile → 🔒 Energy Lock-Up.</div>') + '</div>'
        + '<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:700">📜 Pool deposit log (' + (P.log || []).length + ')</summary><div style="max-height:240px;overflow:auto;font-size:12px;margin-top:4px">'
        + ((P.log || []).map(function (x) {
          var ic = { lock: '🔒', topup: '➕', renew: '🔁', release: '🔓' }[x.kind] || '•', verb = { lock: 'locked', topup: 'added', renew: 'renewed', release: 'released' }[x.kind] || x.kind;
          return '<div style="padding:4px 0;border-top:1px solid rgba(255,255,255,.05)">' + ic + ' <b>' + esc(x.name) + '</b> ' + verb + ' <b>' + fmt(x.amount) + ' ⚡</b>' + (x.tier ? ' · ' + esc(x.tier) + 'ly pool' : '') + ' <span class="tm-muted">· ' + esc(new Date(x.at).toLocaleString()) + (x.note ? ' · ' + esc(x.note) : '') + '</span></div>';
        }).join('') || '<div class="tm-muted">No deposits yet.</div>') + '</div></details>';
      el.innerHTML = h;
      var hi = function (i) {
        el.querySelectorAll('[data-lp]').forEach(function (g) { g.style.opacity = i == null || g.getAttribute('data-lp') == i ? '1' : '.35'; });
        el.querySelectorAll('[data-lpr]').forEach(function (r) { r.style.background = r.getAttribute('data-lpr') == i ? 'rgba(255,216,107,.1)' : ''; });
        var m = el.querySelector('#lp-mid'), x = S[i];
        if (m) m.innerHTML = x ? '<div style="font:800 13px system-ui;color:#ffd86b">' + esc(x.name) + '</div><div style="font-size:12px;font-weight:800">' + fmt(x.amount, 0) + ' ⚡' + (w.TMUsd ? ' ≈' + w.TMUsd.fmt(x.amount) : '') + '</div><div class="tm-muted" style="font-size:10.5px">' + fmt(x.pct, 1) + '% · ' + x.progressPct + '% of term</div>'
          : '<div style="font:800 17px system-ui;color:#ffd86b">' + fmt(P.total, 0) + ' ⚡</div>' + (w.TMUsd ? '<div style="font-size:11px;color:#8fe3a3;font-weight:700">≈' + w.TMUsd.fmt(P.total) + '</div>' : '') + '<div class="tm-muted" style="font-size:10.5px">locked by ' + P.holders + ' player' + (P.holders === 1 ? '' : 's') + '</div>';
      };
      var cur = null, pick = function (i) { cur = cur === i ? null : i; hi(cur); var r = el.querySelector('[data-lpr="' + i + '"]'); if (cur != null && r) r.scrollIntoView({ block: 'nearest' }); };
      el.querySelectorAll('[data-lp]').forEach(function (g) { var i = g.getAttribute('data-lp'); g.onmouseenter = function () { if (cur == null) hi(i); }; g.onmouseleave = function () { if (cur == null) hi(null); }; g.onclick = function () { pick(i); }; });
      el.querySelectorAll('[data-lpr]').forEach(function (r) { r.onclick = function () { pick(r.getAttribute('data-lpr')); }; });
    }).catch(function (e) { el.innerHTML = '<h4>🔒 Community Lock-up Pool</h4><div class="tm-muted">Could not load the pool: ' + esc(e.message || e) + '</div>'; });
  }
  w.TMLockPool = { render: render };
})(window, document);
