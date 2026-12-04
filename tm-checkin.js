/* ─────────────────────────────────────────────────────────────────────────────
   tm-checkin.js — daily check-in.
   Once a day when you open the game: a gold bonus that grows with your streak,
   your idle clocks restart, and a report of what you earned and spent since your
   last visit, what your idle machines brought in, and what to focus on next.
   Non-members can buy an Idle Autopilot (Energy + gold) so idle income keeps running
   for days without checking in; members' idle income runs for as long as they're
   members.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMCheckin) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n, dp) { n = Number(n) || 0; var a = Math.abs(n); if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M'; if (a >= 1e4) return (n / 1e3).toFixed(1) + 'k'; return n.toLocaleString(undefined, { maximumFractionDigits: dp == null ? 0 : dp }); }
  function sgn(n, dp) { return (n >= 0 ? '+' : '−') + fmt(Math.abs(n), dp); }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function player() { try { return w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); } catch (_) { return null; } }
  function toast(m, t) { try { w.cfgGame && w.cfgGame._toast ? w.cfgGame._toast(m, t) : console.log(m); } catch (_) {} }
  function hrs(h) { return h >= 48 ? Math.round(h / 24) + ' days' : h + ' h'; }
  var box = null;

  function css() {
    if (d.getElementById('tmci-css')) return;
    var s = d.createElement('style'); s.id = 'tmci-css';
    s.textContent = '#tmci{position:fixed;inset:0;z-index:100600;background:rgba(5,6,10,.74);display:flex;align-items:center;justify-content:center;padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom));font-family:system-ui,sans-serif}' +
      '#tmci .hd{flex:0 0 auto;display:flex;justify-content:flex-end;padding:8px 8px 0}' +
      '#tmci .bd{flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:0 16px 16px}' +
      '#tmci .xb{min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(255,215,0,.35);background:#1d1810;color:#ffe39a;font-size:18px;cursor:pointer}' +
      '#tmci .w{display:flex;flex-direction:column;width:min(560px,100%);max-height:calc(var(--cfg-vh,1vh) * 100 - 24px);max-height:calc(var(--cfg-vh,1vh) * 100 - max(12px,env(safe-area-inset-top)) - max(12px,env(safe-area-inset-bottom)));overflow:hidden;background:linear-gradient(180deg,#1d1810,#13110c);border:1px solid rgba(255,215,0,.35);border-radius:16px;color:#f3e6c4;box-shadow:0 10px 50px rgba(0,0,0,.6)}' +
      '#tmci h3{margin:0 0 2px;color:#ffd86b;font-size:19px}#tmci .sub{font-size:12px;color:#a99d84}' +
      '#tmci .g{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin:10px 0}#tmci .c{background:rgba(255,255,255,.045);border-radius:10px;padding:8px}' +
      '#tmci .k{font-size:10px;color:#a99d84;text-transform:uppercase;letter-spacing:.4px}#tmci .v{font:800 16px system-ui}' +
      '#tmci .sec{margin:12px 0 4px;font-size:12px;color:#cbbd9c;font-weight:700}#tmci .tip{display:flex;gap:8px;font-size:12.5px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.06)}' +
      '#tmci button.b{padding:9px 12px;border-radius:10px;border:1px solid rgba(255,215,0,.4);background:rgba(255,215,0,.12);color:#ffe39a;font-weight:700;cursor:pointer}' +
      '#tmci button.b:disabled{opacity:.45;cursor:not-allowed}#tmci .ap{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:12px}' +
      '#tmci .streak{display:flex;gap:4px;margin:8px 0}#tmci .streak span{flex:1;height:8px;border-radius:4px;background:rgba(255,255,255,.1)}#tmci .streak span.on{background:linear-gradient(90deg,#c9971c,#ffd86b)}';
    d.head.appendChild(s);
  }
  function close() { if (box) { box.remove(); box = null; } }
  function shell(inner) {
    css(); close();
    box = d.createElement('div'); box.id = 'tmci';
    box.innerHTML = '<div class="w"><div class="hd"><button class="xb" id="tmci-x" aria-label="Close">✕</button></div><div class="bd">' + inner + '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px"><button class="b" id="tmci-gold">💰 Gold ledger</button><button class="b" id="tmci-ok">Let\'s mine ⛏️</button></div></div></div>';
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    if (!shell._esc) { shell._esc = true; d.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); }); }
    d.body.appendChild(box);
    box.querySelector('#tmci-ok').onclick = close; box.querySelector('#tmci-x').onclick = close;
    box.querySelector('#tmci-gold').onclick = function () { close(); if (w.TMGoldLedger) w.TMGoldLedger.open(); };
    return box;
  }

  function autopilotHtml(st) {
    if (!st) return '';
    if (st.member) return '<div class="sec">⏱️ Idle clock</div><div class="sub">⭐ Member: your camps and map auto-mining keep earning for as long as you are a member — no check-ins needed.</div>';
    var h = '<div class="sec">⏱️ Idle clock — ' + (st.active ? '<span style="color:#7cff9b">' + esc(st.name) + ' active until ' + new Date(st.until).toLocaleDateString() + '</span>' : 'runs ' + hrs(st.windowHours) + ' after each check-in') + '</div>' +
      '<div class="sub" style="margin-bottom:4px">Keep your idle income running longer without checking in. An automated operation needs upkeep, paid in Energy and gold. Members get this for free, for as long as they are members.</div>';
    (st.tiers || []).forEach(function (t) {
      var on = st.active && st.tier === t.tier;
      h += '<div class="ap"><span style="flex:1"><b>' + esc(t.name) + '</b> — idle for ' + hrs(t.hours) + ' without checking in<br><span class="sub">' + t.days + '-day lease · ' + fmt(t.tm) + ' Energy + ' + fmt(t.gold) + ' gold' + (t.locked ? ' · 🔒 ' + esc(t.locked) : '') + '</span></span>' +
        '<button class="b" data-ap="' + t.tier + '"' + (t.locked ? ' disabled' : '') + '>' + (on ? 'Extend' : 'Hire') + '</button></div>';
    });
    return h;
  }
  function wireAutopilot(root) {
    Array.prototype.forEach.call(root.querySelectorAll('button[data-ap]'), function (b) {
      b.onclick = function () {
        var p = player(); if (!p) return;
        var tier = Number(b.getAttribute('data-ap'));
        if (!confirm('Hire this Idle Autopilot? It is paid now in Energy and gold, and keeps your idle income running without daily check-ins for the lease.')) return;
        b.disabled = true;
        api().post('/idle/autopilot', { userId: p.userId, tier: tier }).then(function (r) {
          if (!r || !r.ok) throw new Error((r && r.error) || 'Could not hire the autopilot');
          p.gold = r.gold; p.arayaEnergyBalance = r.tm; try { w.cfgGame._refreshTmBalance && w.cfgGame._refreshTmBalance(); } catch (_) {}
          toast('⏱️ ' + r.name + ' hired — idle income runs ' + hrs(r.windowHours) + ' without check-ins (until ' + new Date(r.until).toLocaleDateString() + ').', 'success');
          var sec = root.querySelector('#tmci-ap'); if (sec) { sec.innerHTML = autopilotHtml(r); wireAutopilot(sec); }
        }).catch(function (e) { toast(e.message || String(e), 'error'); b.disabled = false; });
      };
    });
  }

  function report(r, idle) {
    var g = r.gold || { in: 0, out: 0, net: 0 }, t = r.tm || { in: 0, out: 0, net: 0 };
    var since = r.since ? new Date(r.since) : null, away = since ? Math.max(0, (Date.now() - since.getTime()) / 36e5) : 0;
    if (!r.already && r.streak >= 7 && r.streak % 7 === 0 && !r.member) setTimeout(function () { try { w.cfgGame && w.cfgGame._memberOffer && w.cfgGame._memberOffer('streak'); } catch (_) {} }, 9000);   // a streak is a good moment to show what membership adds
    var h = '<h3>' + (r.already ? '📅 Today\'s report' : '☀️ Welcome back — day ' + r.streak + ' streak!') + '</h3>' +
      '<div class="sub">' + (r.already ? 'You already checked in today. Next check-in after midnight UTC.' : (r.comeback ? '🎁 <b style="color:#7cff9b">Welcome back!</b> +' + fmt(r.comeback) + ' gold for coming back — your crew kept the camp running. ' : '') + 'Check-in bonus <b style="color:#ffd86b">+' + fmt(r.bonus) + ' gold</b> and +' + r.xp + ' XP' + (r.member ? ' (×2 member bonus)' : '') + ' · your idle clock restarted.') + '</div>';
    if (!r.already) {
      h += '<div class="streak">' + [1, 2, 3, 4, 5, 6, 7].map(function (i) { return '<span class="' + (Math.min(r.streak, 7) >= i ? 'on' : '') + '" title="Day ' + i + '"></span>'; }).join('') + '</div>' +
        '<div class="sub">The bonus grows every day you check in, for up to 7 days. Best streak: ' + (r.best || r.streak) + ' days.</div>';
      h += '<div class="sec">Since your last check-in' + (away ? ' (' + (away >= 48 ? Math.round(away / 24) + ' days' : away.toFixed(1) + ' h') + ' ago)' : '') + '</div>';
      h += '<div class="g">' +
        '<div class="c"><div class="k">Gold net</div><div class="v" style="color:' + (g.net >= 0 ? '#7cff9b' : '#ff9a9a') + '">' + sgn(g.net) + '</div><div class="sub">+' + fmt(g.in) + ' in · −' + fmt(g.out) + ' out</div></div>' +
        '<div class="c"><div class="k">Energy net</div><div class="v" style="color:' + (t.net >= 0 ? '#7cff9b' : '#ff9a9a') + '">' + sgn(t.net, 2) + '</div><div class="sub">+' + fmt(t.in, 2) + ' in · −' + fmt(t.out, 2) + ' out</div></div>' +
        '<div class="c"><div class="k">Idle camps (while away)</div><div class="v" style="color:#9effc2">' + (idle && idle.paid ? '+' + fmt(idle.paid, 2) + ' Energy' : '—') + '</div><div class="sub">' + (idle && idle.plots ? idle.plots.length + ' camp' + (idle.plots.length === 1 ? '' : 's') : 'no camps earning yet') + (idle && idle.owed > 0 ? ' · ' + fmt(idle.owed) + ' banked' : '') + '</div></div>' +
        '<div class="c"><div class="k">Map auto-mining today</div><div class="v" style="color:#ffd86b">' + (r.autoMine && r.autoMine.day === new Date().toISOString().slice(0, 10) ? '+' + fmt(r.autoMine.todayGold) + ' gold' : '—') + '</div><div class="sub">' + (r.autoMine && r.autoMine.day === new Date().toISOString().slice(0, 10) ? '+' + fmt(r.autoMine.todayTm, 2) + ' Energy' : 'switch plots on in Auto-mine') + '</div></div></div>';
      var cats = Object.keys(g.by || {}).map(function (k) { return { k: k, n: g.by[k].in - g.by[k].out }; }).sort(function (a, b) { return Math.abs(b.n) - Math.abs(a.n); }).slice(0, 5);
      if (cats.length) h += '<div class="sub">' + cats.map(function (c) { return esc(c.k) + ' <b style="color:' + (c.n >= 0 ? '#7cff9b' : '#ff9a9a') + '">' + sgn(c.n) + '</b>'; }).join(' · ') + '</div>';
    }
    if (r.tips && r.tips.length) h += '<div class="sec">🎯 Where to focus</div>' + r.tips.map(function (x) { return '<div class="tip"><span>' + x.icon + '</span><span>' + esc(x.text) + '</span></div>'; }).join('');
    if (r.tip) h += '<div class="sec">💡 Tip of the day</div><div class="sub" style="font-size:12.5px;color:#f3e6c4">' + esc(r.tip) + '</div>';
    h += '<div id="tmci-ap"></div>';
    return h;
  }

  function show(r, idle) {
    var root = shell(report(r, idle));
    var p = player(); if (!p) return;
    api().get('/idle/status?userId=' + encodeURIComponent(p.userId)).then(function (st) {
      var sec = root.querySelector('#tmci-ap'); if (sec && st && st.ok) { sec.innerHTML = autopilotHtml(st); wireAutopilot(sec); }
    }).catch(function () {});
  }

  /** Check in (once a day) and show the report. force=true shows today's report even if already checked in. */
  function run(idle, force) {
    var p = player(); if (!p || !api() || !/^sb_/.test(String(p.userId || ''))) return Promise.resolve(null);
    return api().post('/checkin', { userId: p.userId }).then(function (r) {
      if (!r || !r.ok) return r;
      if (!r.already) { p.gold = r.goldBalance != null ? r.goldBalance : p.gold; try { w.cfgGame._refreshTmBalance && w.cfgGame._refreshTmBalance(); } catch (_) {} }
      if (!r.already || force) show(r, idle);
      return r;
    }).catch(function (e) { if (force) toast(e.message || 'Could not load the daily report', 'error'); return null; });
  }
  w.TMCheckin = { run: run, open: function () { return run(null, true); }, close: close };
})(window, document);
