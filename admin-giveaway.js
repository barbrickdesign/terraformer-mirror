/* 🎟️ Admin → Golden Ticket (Ryan 2026-10-15): member milestones, this month's prize pool (5% of membership revenue),
   every entry (members + free entries) and a "Draw now" button. The draw also runs on its own on the 1st of each month.
   Server: game-api giveaway.js GET /admin/giveaway, POST /admin/giveaway/draw */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {}, GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString(); }
  async function ga(path, body) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session; if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, h = { apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token, 'Content-Type': 'application/json' };
    var r = body ? await fetch(GA + path, { method: 'POST', headers: h, body: JSON.stringify(Object.assign({ userId: uid }, body)) })
      : await fetch(GA + path + (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent(uid), { headers: h });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  function inject() {
    var tabs = d.querySelector('.adm-tabs'); if (!tabs || $('tab-giveaway') || !$('tab-overview')) return !!$('tab-giveaway');
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'giveaway'; b.textContent = '🎟️ Golden Ticket';
    (tabs.querySelector('[data-tab="referrals"]') || tabs.querySelector('[data-tab="players"]') || tabs.lastChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-giveaway'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><h3 style="margin:0;flex:1">🎟️ Golden Ticket draw</h3>'
      + '<input class="adm-input" id="gv-m" placeholder="2026-10" style="max-width:110px;margin:0"><button class="adm-btn small" id="gv-r">↻ Load</button><button class="adm-btn small" id="gv-d" style="background:#8a6a14">🎲 Draw this month now</button></div>'
      + '<div id="gv-sum" style="margin-top:8px;font-size:13px;color:#ccc">Loading…</div></div>'
      + '<div class="adm-card"><h3 style="margin:0 0 8px">🎉 Member milestones</h3><div id="gv-ms"></div></div>'
      + '<div class="adm-card"><h3 style="margin:0 0 8px">📜 Draw history</h3><div id="gv-h"></div></div>'
      + '<div class="adm-card"><h3 style="margin:0 0 8px">🎟️ Entries</h3><div id="gv-e" style="max-height:360px;overflow:auto;font-size:12px"></div></div>';
    ($('tab-players') || $('tab-overview')).parentNode.insertBefore(t, $('tab-players'));
    function show() { d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); t.classList.add('active'); load(); }
    b.addEventListener('click', show); $('gv-r').onclick = load;
    $('gv-d').onclick = function () {
      var m = ($('gv-m').value || '').trim() || new Date().toISOString().slice(0, 7);
      if (!confirm('Draw the ' + m + ' Golden Ticket now? This pays the winners and can only be done once for this month.')) return;
      ga('/admin/giveaway/draw', { month: m, early: m === new Date().toISOString().slice(0, 7) }).then(function (j) { alert(j.message || 'Done'); load(); }).catch(function (e) { alert(e.message); });
    };
    if (/#giveaway/.test(location.hash)) setTimeout(show, 700);
    return true;
  }
  function load() {
    var m = ($('gv-m') && $('gv-m').value || '').trim();
    $('gv-sum').textContent = 'Loading…';
    ga('/admin/giveaway' + (m ? '?month=' + encodeURIComponent(m) : '')).then(function (j) {
      var P = j.pool || {};
      $('gv-sum').innerHTML = '<b>' + esc(j.month) + '</b> · active members <b>' + fmt(j.members) + '</b> · membership revenue <b>$' + fmt(P.usd) + '</b> (' + fmt(P.monthly) + ' monthly, ' + fmt(P.yearly) + ' yearly)'
        + '<br>Prize pool (5%): <b style="color:#ffd700">$' + fmt(P.poolUsd) + ' = ' + fmt(P.poolEnergy) + ' ⚡</b> at $' + Number(P.priceUsd || 0).toPrecision(2) + ' per Energy · split 50% / 4 × 12.5% · entries <b>' + fmt((j.entries || []).length) + '</b>';
      $('gv-ms').innerHTML = [100, 250, 500, 1000].map(function (n) { var x = (j.milestones || {})[n];
        return '<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,.06)">' + (x ? '✅' : (j.members >= n ? '⏳' : '🔒')) + ' <b>' + n + ' members</b>' + (x ? ' — unlocked ' + esc(new Date(x.at).toLocaleString()) + ', paid ' + fmt(x.paid) + ' members ' + fmt(x.gold) + ' gold' + (x.crate ? ' + Founder Crate' : '') : ' — ' + fmt(Math.max(0, n - j.members)) + ' to go') + '</div>'; }).join('');
      var H = Object.entries(j.draws || {}).sort(function (a, b) { return b[0].localeCompare(a[0]); });
      $('gv-h').innerHTML = H.length ? H.map(function (e) { var x = e[1];
        return '<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,.06)"><b>' + esc(e[0]) + '</b> · ' + esc(new Date(x.at).toLocaleString()) + ' · ' + esc(x.by || '') + ' · pool $' + fmt(x.poolUsd) + ' (' + fmt(x.poolEnergy) + ' ⚡) · ' + fmt(x.entries) + ' entries'
          + '<div style="font-size:12px;color:#ccc">' + ((x.winners || []).map(function (w2) { return '#' + w2.place + ' ' + esc(w2.name) + ' — ' + fmt(w2.energy) + ' ⚡ (' + esc(w2.via) + ')'; }).join(' · ') || esc(x.note || 'no winners')) + '</div></div>'; }).join('') : '<div style="color:#888">No draws yet.</div>';
      $('gv-e').innerHTML = (j.entries || []).map(function (e) { return '<div>' + (e.via === 'member' ? '👑' : '🆓') + ' ' + esc(e.name) + ' <span style="color:#777">' + esc(e.id) + '</span></div>'; }).join('') || '<div style="color:#888">No entries yet.</div>';
    }).catch(function (e) { $('gv-sum').textContent = 'Could not load: ' + e.message; });
  }
  var tries = 0; (function boot() { if (!inject() && ++tries < 60) setTimeout(boot, 1000); })();
  w.TMAdminGiveaway = { load: load };
})(window, document);
