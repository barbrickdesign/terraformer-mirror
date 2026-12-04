/* 🎟️ Golden Ticket & member milestones (Ryan 2026-10-15)
   • A live progress bar to the next community milestone: "347 / 500 members — next unlock: Founder Crate for everyone".
   • This month's Golden Ticket draw: the prize pool (5% of membership revenue), the five prizes, your entry, the odds.
   • Free entry for non-members (no purchase necessary), past winners and a link to the official rules.
   Shown as a 🎟️ chip in the top bar (tap for the full card) and as a card in Profile and the membership offer.
   Server: game-api giveaway.js */
(function (w, d) {
  'use strict';
  if (w.TMGiveaway) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString(); }
  function usd(v) { v = Number(v) || 0; return '$' + (v >= 100 ? Math.round(v).toLocaleString() : v.toFixed(2)); }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function me() { try { return w.cfgGame && w.cfgGame.getState && w.cfgGame.getState().player; } catch (_) { return null; } }
  var G = null, at = 0, busy = null;
  function load(force) {
    var A = api(); if (!A) return Promise.resolve(null);
    if (!force && G && Date.now() - at < 60000) return Promise.resolve(G);
    if (busy) return busy;
    var p = me();
    busy = A.get('/giveaway' + (p ? '?userId=' + encodeURIComponent(p.userId) : '')).then(function (j) { busy = null; if (j && j.ok) { G = j; at = Date.now(); chip(); } return G; }, function () { busy = null; return G; });
    return busy;
  }
  function left(iso) { var ms = Date.parse(iso) - Date.now(); if (!(ms > 0)) return 'now'; var dd = Math.floor(ms / 864e5), hh = Math.floor(ms % 864e5 / 36e5); return dd ? dd + 'd ' + hh + 'h' : hh + 'h ' + Math.floor(ms % 36e5 / 6e4) + 'm'; }
  function progressHtml(j) {
    var nx = j.next, from = j.from || 0, pct = nx ? Math.max(2, Math.min(100, (j.members - from) / Math.max(1, nx.n - from) * 100)) : 100;
    return '<div style="font-size:12.5px;color:#f3e6c4;margin-bottom:3px"><b style="color:#ffd700;font-size:15px">' + fmt(j.members) + (nx ? ' / ' + fmt(nx.n) : '') + '</b> members'
      + (nx ? ' — next unlock: <b>' + esc(nx.crate ? 'Founder Crate + ' + fmt(nx.gold) + ' gold' : fmt(nx.gold) + ' gold') + ' for every member</b>' : ' — every milestone unlocked! 🎉') + '</div>'
      + '<div style="height:12px;border-radius:7px;background:rgba(255,255,255,.08);overflow:hidden;border:1px solid rgba(255,215,0,.3)"><div style="height:100%;width:' + pct.toFixed(1) + '%;background:linear-gradient(90deg,#c9971c,#ffd86b,#fff3b0);box-shadow:0 0 10px rgba(255,215,0,.6)"></div></div>'
      + (nx ? '<div style="font-size:11px;color:#aaa;margin-top:3px">' + fmt(Math.max(0, nx.n - j.members)) + ' more members to go. Every member gets it when we pass ' + fmt(nx.n) + '.</div>' : '');
  }
  function cardHtml(j) {
    var P = j.pool || {}, M = j.me, medal = ['🥇', '🥈', '🥈', '🥈', '🥈'];
    var h = '<div class="tmgv" style="padding:12px 14px;border-radius:14px;background:linear-gradient(160deg,rgba(255,215,0,.12),rgba(20,14,4,.6));border:1px solid rgba(255,215,0,.45);color:#f3e6c4;font-family:system-ui">'
      + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span style="font-size:26px">🎟️</span><div style="flex:1"><b style="color:#ffd700;font-size:16px">Golden Ticket</b><div style="font-size:11px;color:#aaa">Community milestones & the monthly draw</div></div></div>'
      + progressHtml(j)
      + '<div style="display:flex;flex-wrap:wrap;gap:4px;margin:8px 0 10px">' + (j.milestones || []).map(function (m) {
        var done = !!m.unlockedAt; return '<span title="' + esc(m.label) + '" style="font-size:11px;padding:3px 8px;border-radius:10px;border:1px solid ' + (done ? '#7cff9b' : 'rgba(255,255,255,.15)') + ';background:' + (done ? 'rgba(124,255,155,.12)' : 'rgba(0,0,0,.25)') + '">' + (done ? '✅' : '🔒') + ' ' + fmt(m.n) + ' · ' + (m.crate ? '📦 + ' : '') + fmt(m.gold) + ' 💰</span>'; }).join('') + '</div>'
      + '<div style="padding:9px 10px;border-radius:11px;background:rgba(0,0,0,.3);border:1px solid rgba(255,215,0,.2)">'
      + '<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap"><b>🎲 ' + esc(j.month) + ' draw</b><span style="font-size:12px;color:#7cc8ff">draws in ' + left(j.drawAt) + '</span></div>'
      + '<div style="font-size:12px;margin:4px 0">Prize pool: <b style="color:#ffd700;font-size:15px">' + fmt(P.energy) + ' ⚡</b> <span style="color:#8fe3a3">≈ ' + usd(P.usd) + '</span> <span style="color:#999">(' + (P.pct || 5) + '% of this month\'s ' + usd(P.revenueUsd) + ' membership revenue — it grows with every new membership)</span></div>'
      + '<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin:6px 0">' + (P.prizes || []).map(function (z, i) {
        return '<div style="text-align:center;padding:5px 2px;border-radius:8px;background:rgba(255,215,0,' + (i ? '.06' : '.16') + ')"><div style="font-size:16px">' + medal[i] + '</div><div style="font:800 12px system-ui;color:#ffd86b">' + fmt(z.energy) + '</div><div style="font-size:10px;color:#8fe3a3">≈' + usd(z.usd) + '</div></div>'; }).join('') + '</div>'
      + '<div style="font-size:11.5px;color:#ccc">' + fmt(j.entries) + ' entries so far' + (j.odds ? ' · your chance to win a prize ≈ ' + Math.min(100, Math.round(j.odds * 1000) / 10) + '%' : '') + '. One ticket per player — everyone has the same odds.</div>';
    if (M && M.eligible) {
      h += M.entered ? '<div style="margin-top:7px;padding:7px 9px;border-radius:9px;background:rgba(124,255,155,.12);color:#9effc2;font-weight:700;font-size:12.5px">✅ You\'re in this month\'s draw' + (M.via === 'member' ? ' (members are entered automatically)' : ' (free entry)') + '.</div>'
        : '<button class="cfg-btn green" data-gv-enter style="width:100%;margin-top:7px;padding:9px;font-weight:800">🎟️ Enter free — no purchase necessary</button><div style="font-size:10.5px;color:#999;margin-top:3px">Members are entered automatically every month. Anyone can enter free once a month here, with the same odds.</div>';
    } else if (M && !M.eligible) h += '<div style="font-size:11px;color:#999;margin-top:6px">This account can\'t enter (staff and house accounts are excluded).</div>';
    h += '</div>';
    if (j.history && j.history.length) h += '<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:700;color:#ffd86b">🏆 Past winners</summary>' + j.history.map(function (x) {
      return '<div style="font-size:12px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.06)"><b>' + esc(x.month) + '</b> · pool ' + usd(x.poolUsd) + ' · ' + fmt(x.entries) + ' entries<br>' + ((x.winners || []).map(function (w2) { return (w2.place === 1 ? '🥇 ' : '🥈 ') + esc(w2.name) + ' ' + fmt(w2.energy) + ' ⚡'; }).join(' · ') || '<span style="color:#888">no winners</span>') + '</div>'; }).join('') + '</details>';
    h += '<div style="font-size:10.5px;color:#888;margin-top:8px">Prizes are paid in ARAYA Energy valued at the $100k market-cap price. <a href="./giveaway-rules.html" target="_blank" rel="noopener" style="color:#7cc8ff">Official rules</a> · No purchase necessary · Void where prohibited.</div></div>';
    return h;
  }
  function wire(el) {
    var b = el.querySelector('[data-gv-enter]'); if (!b) return;
    b.onclick = function () { var A = api(), p = me(); if (!A || !p) return; b.disabled = true; b.textContent = 'Entering…';
      A.post('/giveaway/enter', { userId: p.userId }).then(function (r) { try { w.cfgGame._toast && w.cfgGame._toast(r.message || 'Entered', 'success'); } catch (_) {} return load(true); }).then(function () { render(el); })
        .catch(function (e) { b.disabled = false; b.textContent = '🎟️ Enter free — no purchase necessary'; alert((e && e.message) || 'Could not enter'); }); };
  }
  function render(el) {
    if (typeof el === 'string') el = d.getElementById(el); if (!el) return;
    if (G) { el.innerHTML = cardHtml(G); wire(el); }
    else el.innerHTML = '<div style="font-size:12px;color:#888">Loading the Golden Ticket…</div>';
    load().then(function (j) { if (j && el.isConnected) { el.innerHTML = cardHtml(j); wire(el); } });
  }
  function open() {
    var ov = d.getElementById('tmgv-ov'); if (ov) ov.remove();
    ov = d.createElement('div'); ov.id = 'tmgv-ov';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100500;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:14px';
    ov.innerHTML = '<div style="width:min(460px,100%);max-height:92vh;overflow:auto;position:relative"><button aria-label="Close" style="position:absolute;right:8px;top:8px;z-index:2;width:32px;height:32px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;font-size:16px;cursor:pointer">✕</button><div id="tmgv-body"></div></div>';
    d.body.appendChild(ov);
    ov.querySelector('button').onclick = function () { ov.remove(); };
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    render(d.getElementById('tmgv-body'));
  }
  /** The 🎟️ progress chip in the top bar. */
  function chip() {
    var hud = d.getElementById('cfg-hud'); if (!hud || !G) return;
    var c = d.getElementById('tmgv-chip');
    if (!c) { c = d.createElement('div'); c.id = 'tmgv-chip'; c.className = 'cfg-chip'; c.style.cssText = 'cursor:pointer;font-size:11px;border-color:rgba(255,215,0,.5)'; c.onclick = open; hud.appendChild(c); }
    var nx = G.next;
    c.title = nx ? G.members + ' / ' + nx.n + ' members — next unlock: ' + nx.label + '. Tap for the Golden Ticket draw.' : 'Golden Ticket draw';
    c.innerHTML = '🎟️ <b>' + fmt(G.members) + (nx ? '/' + fmt(nx.n) : '') + '</b>';
  }
  setTimeout(function () { load(); }, 4000); setInterval(function () { load(true); }, 5 * 60000);
  w.TMGiveaway = { load: load, render: render, open: open, progressHtml: function () { return G ? progressHtml(G) : ''; } };
})(window, document);
