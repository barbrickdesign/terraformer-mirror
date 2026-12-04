/* 🛡️ Admin → Players: new-player highlighting, sorting and duplicate / fake-account flags, plus
   🧮 Agents & Health: capacity & upgrade check (Ryan 2026-10-14). Server: game-api integrity.js */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {}, GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  async function ga(method, path, body) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session;
    if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, url = GA + path + (method === 'GET' ? (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent(uid) : '');
    var r = await fetch(url, { method: method, headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token }, body: method === 'GET' ? undefined : JSON.stringify(Object.assign({ userId: uid }, body || {})) });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  function ago(t) { var ms = Date.now() - (Date.parse(t || '') || 0); if (!t || ms < 0) return ''; var m = Math.round(ms / 6e4); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }

  // ───────────────────────── Players tab: sort, highlight, flags
  var INT = null, sortBy = 'new', view = 'all', lastData = null, lastFilter = '';
  var SORTS = [['new', '🆕 Newest first'], ['old', 'Oldest first'], ['risk', '🛡️ Most suspicious first'], ['active', 'Recently active'], ['name', 'Name A–Z'], ['level', 'Level'], ['gold', 'Gold']];
  function css() {
    if ($('ai-css')) return; var s = d.createElement('style'); s.id = 'ai-css';
    s.textContent = '#adm-players-tbody tr.ai-new24{background:rgba(124,255,155,.13)!important;box-shadow:inset 4px 0 0 #3fdc7a}#adm-players-tbody tr.ai-new7{background:rgba(124,255,155,.05)!important;box-shadow:inset 4px 0 0 rgba(63,220,122,.45)}'
      + '#adm-players-tbody tr.ai-high{box-shadow:inset 4px 0 0 #ff5a5a!important}#adm-players-tbody tr.ai-medium{box-shadow:inset 4px 0 0 #ffb340!important}#adm-players-tbody tr.ai-banned{opacity:.55}'
      + '.ai-b{display:inline-block;font-size:10px;font-weight:800;border-radius:6px;padding:1px 6px;margin:2px 3px 0 0;cursor:default;white-space:nowrap}.ai-bn{background:#1f6b3a;color:#bfffd4}.ai-bw{background:#2a3d2f;color:#9fe6b4}.ai-bh{background:#6b1f1f;color:#ffd0d0}.ai-bm{background:#6b4a10;color:#ffe2a8}.ai-bl{background:#333;color:#ccc}.ai-bx{background:#000;color:#f88;border:1px solid #f55}'
      + '#ai-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}#ai-bar .chip{border:1px solid rgba(255,215,0,.25);border-radius:999px;padding:4px 10px;font-size:12px;cursor:pointer;background:rgba(255,255,255,.03)}#ai-bar .chip.on{background:rgba(255,215,0,.15);border-color:#ffd700;color:#ffd700}'
      + '#ai-trend{display:flex;align-items:flex-end;gap:2px;height:34px}#ai-trend i{display:block;width:9px;background:#3fdc7a;border-radius:2px 2px 0 0;min-height:2px}';
    d.head.appendChild(s);
  }
  function inject() {
    var tab = $('tab-players'); if (!tab || $('ai-bar')) return !!$('ai-bar');
    css();
    var bar = d.createElement('div'); bar.id = 'ai-bar';
    bar.innerHTML = '<label style="font-size:12px;color:#aaa">Sort <select id="ai-sort" class="adm-input" style="width:auto;margin:0;display:inline-block">' + SORTS.map(function (s) { return '<option value="' + s[0] + '">' + s[1] + '</option>'; }).join('') + '</select></label>'
      + '<span class="chip on" data-v="all">All</span><span class="chip" data-v="new24">🆕 Joined today</span><span class="chip" data-v="new7">Joined this week</span><span class="chip" data-v="flag">🛡️ Flagged</span>'
      + '<span id="ai-sum" style="font-size:12px;color:#aaa;flex:1;min-width:200px"></span><div id="ai-trend" title="New players per day (last 14 days)"></div>';
    tab.insertBefore(bar, tab.firstChild);
    var panel = d.createElement('div'); panel.id = 'ai-panel'; panel.className = 'adm-card'; panel.style.cssText = 'display:none;margin-bottom:10px';
    tab.insertBefore(panel, bar.nextSibling);
    $('ai-sort').onchange = function () { sortBy = this.value; rerender(); };
    bar.querySelectorAll('.chip').forEach(function (c) { c.onclick = function () { view = c.getAttribute('data-v'); bar.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', x === c); }); rerender(); }; });
    return true;
  }
  function rerender() { if (typeof w.renderPlayersTable === 'function' && lastData) w.renderPlayersTable(lastData, lastFilter); }
  function wrap() {
    if (typeof w.renderPlayersTable !== 'function' || w.renderPlayersTable.__ai) return;
    var orig = w.renderPlayersTable;
    var fn = function (data, filter) {
      lastData = data; lastFilter = filter || ''; if (!data) return orig(data, filter);
      var I = (INT && INT.players) || {}, list = (data.players || []).slice();
      var risk = function (p) { return (I[p.userId] && I[p.userId].score) || 0; };
      var t = function (p) { return Date.parse(p.createdAt || '') || 0; };
      if (view === 'new24') list = list.filter(function (p) { return Date.now() - t(p) < 864e5; });
      else if (view === 'new7') list = list.filter(function (p) { return Date.now() - t(p) < 7 * 864e5; });
      else if (view === 'flag') list = list.filter(function (p) { return risk(p) >= 30; });
      var S = { new: function (a, b) { return t(b) - t(a); }, old: function (a, b) { return t(a) - t(b); }, risk: function (a, b) { return risk(b) - risk(a) || t(b) - t(a); },
        active: function (a, b) { return (Date.parse(b.lastActive || '') || 0) - (Date.parse(a.lastActive || '') || 0); }, name: function (a, b) { return String(a.displayName || '').localeCompare(String(b.displayName || '')); },
        level: function (a, b) { return (b.level || 0) - (a.level || 0); }, gold: function (a, b) { return (b.gold || 0) - (a.gold || 0); } };
      list.sort(S[sortBy] || S.new);
      orig(Object.assign({}, data, { players: list }), filter);
      decorate(list);
    };
    fn.__ai = 1; w.renderPlayersTable = fn;
  }
  function decorate(list) {
    var tb = $('adm-players-tbody'); if (!tb) return; var I = (INT && INT.players) || {}, byId = {};
    (list || []).forEach(function (p) { byId[p.userId] = p; });
    tb.querySelectorAll('tr').forEach(function (tr) {
      var btn = tr.querySelector('[data-uid]'); if (!btn) return; var uid = btn.getAttribute('data-uid'), p = byId[uid] || {}, x = I[uid], age = Date.now() - (Date.parse(p.createdAt || '') || 0);
      tr.classList.remove('ai-new24', 'ai-new7', 'ai-high', 'ai-medium', 'ai-banned');
      if (age < 864e5) tr.classList.add('ai-new24'); else if (age < 7 * 864e5) tr.classList.add('ai-new7');
      var cell = tr.querySelector('td'); if (!cell) return; var old = cell.querySelector('.ai-tags'); if (old) old.remove();
      var tags = '';
      if (age < 864e5) tags += '<span class="ai-b ai-bn" title="Joined ' + esc(new Date(p.createdAt).toLocaleString()) + '">🆕 NEW · ' + esc(ago(p.createdAt)) + '</span>';
      else if (age < 7 * 864e5) tags += '<span class="ai-b ai-bw">new this week</span>';
      if (x) {
        if (x.level === 'high' || x.level === 'medium') tr.classList.add(x.level === 'high' ? 'ai-high' : 'ai-medium');
        if (x.sharedWith && x.sharedWith.length) tags += '<span class="ai-b ' + (x.level === 'high' ? 'ai-bh' : 'ai-bm') + '" title="' + esc(x.reasons.join('\n')) + '">📱 ' + (x.sharedWith.length + 1) + ' accounts on 1 device</span>';
        else if (x.score >= 30) tags += '<span class="ai-b ' + (x.level === 'high' ? 'ai-bh' : 'ai-bm') + '" title="' + esc(x.reasons.join('\n')) + '">🛡️ ' + esc(x.reasons[0].split(':')[0]) + '</span>';
        else if (x.score > 0) tags += '<span class="ai-b ai-bl" title="' + esc(x.reasons.join('\n')) + '">ℹ️ check</span>';
        tags += '<span class="ai-b ai-bl" title="Devices this account used · networks in the last 7 days">💻 ' + x.devices + ' · 🌐 ' + x.nets7 + '</span>';
        if (x.review) tags += '<span class="ai-b ai-bl" title="' + esc(x.review.note || '') + '">reviewed: ' + esc(x.review.verdict) + '</span>';
        if (x.banned) { tr.classList.add('ai-banned'); tags += '<span class="ai-b ai-bx">⛔ banned</span>'; }
        if (x.score >= 30 || (x.sharedWith && x.sharedWith.length)) tags += '<span class="ai-b ai-bl" style="cursor:pointer;background:#24324a;color:#cfe3ff" data-ai-review="' + esc(uid) + '">Review…</span>';
      }
      var div = d.createElement('div'); div.className = 'ai-tags'; div.innerHTML = tags; cell.appendChild(div);
    });
    tb.querySelectorAll('[data-ai-review]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); review(b.getAttribute('data-ai-review')); }; });
  }
  function summary() {
    if (!INT || !$('ai-sum')) return; var S = INT.summary;
    $('ai-sum').innerHTML = '<b style="color:#ffd700">' + S.players + '</b> players · <b style="color:#7cff9b">🆕 ' + S.new24 + '</b> today · <b>' + S.new7 + '</b> this week · '
      + (S.flagged ? '<a href="#" id="ai-flag-link" style="color:' + (S.high ? '#ff7070' : '#ffb340') + ';font-weight:800">🛡️ ' + S.flagged + ' flagged</a>' : '<a href="#" id="ai-flag-link" style="color:#7cff9b">🛡️ nothing suspicious · 💰 earnings check</a>')
      + (S.sharedDevices ? ' · 📱 ' + S.sharedDevices + ' shared devices' : '') + (S.networkBursts ? ' · 🌐 ' + S.networkBursts + ' sign-up bursts' : '');
    var mx = Math.max.apply(null, INT.trend.map(function (x) { return x.n; }).concat([1]));
    $('ai-trend').innerHTML = INT.trend.map(function (x) { return '<i style="height:' + Math.max(2, Math.round(32 * x.n / mx)) + 'px" title="' + x.day + ': ' + x.n + ' new"></i>'; }).join('');
    if ($('ai-flag-link')) $('ai-flag-link').onclick = function (e) { e.preventDefault(); panel(); };
  }
  /** flagged list + clusters */
  function panel() {
    var P = $('ai-panel'); if (!P || !INT) return; P.style.display = 'block';
    var fl = Object.values(INT.players).filter(function (x) { return x.score >= 30; }).sort(function (a, b) { return b.score - a.score; });
    P.innerHTML = '<div style="display:flex;align-items:center"><h3 style="margin:0;flex:1">🛡️ Account integrity</h3><button class="adm-btn small" id="ai-x">Hide</button></div>'
      + '<div style="font-size:12px;color:#999;margin:4px 0 8px">One player per device. A PC and a phone on the same home network is normal. Flags: several accounts on one device, many new accounts from one network, an account hopping between unrelated networks and time zones, and referrals from the same device. IP addresses are never stored, only scrambled network fingerprints. Hover a badge for details; mark an account <b>OK</b> (for example, family members) to clear it.</div>'
      + (fl.length ? '<table><thead><tr><th>Account</th><th>Risk</th><th>Why</th><th></th></tr></thead><tbody>' + fl.map(function (x) {
        return '<tr><td><b data-insight="' + esc(x.id) + '" style="cursor:pointer;color:#ffd700">' + esc(x.name) + '</b><br><span style="font-size:10px;color:#777">joined ' + esc(ago(x.created)) + '</span></td><td style="color:' + (x.level === 'high' ? '#ff7070' : '#ffb340') + ';font-weight:800">' + x.score + '</td><td style="font-size:12px">' + x.reasons.map(esc).join('<br>') + '</td><td><button class="adm-btn small" data-ai-review="' + esc(x.id) + '">Review…</button></td></tr>';
      }).join('') + '</tbody></table>' : '<div style="color:#7cff9b">Nothing flagged right now.</div>')
      + (INT.devClusters.length ? '<h4 style="margin:12px 0 4px">📱 Devices with more than one account</h4>' + INT.devClusters.map(function (c) { return '<div style="font-size:12px;padding:4px 0;border-top:1px solid #222">' + esc(c.label) + ' <span style="color:#666">#' + esc(c.device) + '</span> → ' + c.accounts.map(function (a) { return '<b data-insight="' + esc(a.id) + '" style="cursor:pointer;color:#ffd700">' + esc(a.name) + '</b> <span style="color:#777">(joined ' + esc(ago(a.created)) + ')</span>'; }).join(', ') + '</div>'; }).join('') : '')
      + (INT.netClusters.length ? '<h4 style="margin:12px 0 4px">🌐 Many new accounts from one network (3 days)</h4>' + INT.netClusters.map(function (c) { return '<div style="font-size:12px;padding:4px 0;border-top:1px solid #222">' + c.newAccounts + ' new accounts: ' + c.accounts.map(function (a) { return '<b data-insight="' + esc(a.id) + '" style="cursor:pointer;color:#ffd700">' + esc(a.name) + '</b>'; }).join(', ') + '</div>'; }).join('') : '');
    P.insertAdjacentHTML('beforeend', '<h4 style="margin:14px 0 4px">💰 Earnings outliers (last 24 h)</h4><div style="font-size:12px;color:#999;margin-bottom:4px">Players who gained far more gold or Energy than everyone else (10× the median, or 5× the top 10%), with where it came from. A legitimate whale can show up here too, so check the sources.</div><div id="ai-earn" style="font-size:12px">Checking the ledgers…</div>');
    ga('GET', '/admin/integrity/earnings').then(function (j) {
      var e = $('ai-earn'); if (!e) return;
      e.innerHTML = '<div style="color:#aaa;margin-bottom:4px">Gold earned per player: median ' + Number(j.gold.median).toLocaleString() + ' · top 10% ' + Number(j.gold.p90).toLocaleString() + ' · max ' + Number(j.gold.max).toLocaleString() + ' &nbsp;|&nbsp; Energy: median ' + j.energy.median + ' · top 10% ' + j.energy.p90 + ' · max ' + j.energy.max + '</div>'
        + (j.flags.length ? j.flags.map(function (f) { return '<div style="padding:5px 0;border-top:1px solid #222"><b data-insight="' + esc(f.id) + '" style="cursor:pointer;color:#ffd700">' + esc(f.name) + '</b> gained <b style="color:#ff9a7a">' + Number(f.total).toLocaleString() + ' ' + (f.kind === 'gold' ? 'gold' : '⚡') + '</b> (' + f.timesMedian + '× median) — ' + f.top.map(function (t) { return esc(t.source) + ' ' + Number(t.amount).toLocaleString(); }).join(' · ') + '</div>'; }).join('') : '<div style="color:#7cff9b">Nobody stands out — earnings look normal.</div>');
    }).catch(function (er) { var e = $('ai-earn'); if (e) e.textContent = 'Could not check: ' + er.message; });
    $('ai-x').onclick = function () { P.style.display = 'none'; };
    P.querySelectorAll('[data-ai-review]').forEach(function (b) { b.onclick = function () { review(b.getAttribute('data-ai-review')); }; });
  }
  function review(uid) {
    var x = INT && INT.players[uid]; if (!x) return;
    var v = prompt('Review ' + x.name + ' (risk ' + x.score + '):\n\n' + x.reasons.join('\n') + '\n\nType one of:  ok  ·  watch  ·  ban  ·  unban\n(“ok” clears the flag for 60 days, “ban” blocks sign-in AND new sign-ups from this account’s devices + network for 90 days; “unban” lifts both)', x.banned ? 'unban' : 'ok');
    if (!v) return; v = v.trim().toLowerCase(); if (['ok', 'watch', 'ban', 'unban'].indexOf(v) < 0) return alert('Please type ok, watch, ban or unban.');
    var note = prompt('Note (optional):', v === 'ok' ? 'Family / same household' : v === 'ban' ? 'Duplicate account' : '') || '';
    if (v === 'ban' && !confirm('Ban ' + x.name + '? They will not be able to sign in.')) return;
    ga('POST', '/admin/integrity/review', { target: uid, verdict: v, note: note }).then(function () { load(); }).catch(function (e) { alert(e.message); });
  }
  function load() {
    return ga('GET', '/admin/integrity').then(function (j) { INT = j; summary(); rerender(); if (/#integrity/.test(location.hash)) panel(); }).catch(function (e) { if ($('ai-sum')) $('ai-sum').textContent = 'Integrity check unavailable: ' + e.message; });
  }

  // ───────────────────────── Agents & Health: capacity card
  function capCard() {
    var host = $('ag-metrics-card'); if (!host || $('ai-cap')) return;
    var c = d.createElement('div'); c.className = 'adm-card'; c.id = 'ai-cap';
    c.innerHTML = '<div style="display:flex;align-items:center;gap:8px"><h3 style="margin:0;flex:1">🧮 Capacity &amp; upgrade check</h3><button class="adm-btn small" id="ai-cap-r">↻</button></div><div id="ai-cap-b" style="margin-top:8px;color:#888">Loading…</div>';
    host.parentNode.insertBefore(c, host); $('ai-cap-r').onclick = cap; cap();
  }
  function cap() {
    var b = $('ai-cap-b'); if (!b) return; b.textContent = 'Checking…';
    ga('GET', '/admin/capacity').then(function (j) {
      var P = j.players, T = j.traffic, k = function (v, l, col) { return '<div style="padding:8px 10px;background:rgba(255,255,255,.04);border-radius:8px"><div style="font:800 18px system-ui;color:' + (col || '#ffd86b') + '">' + v + '</div><div style="font-size:11px;color:#999">' + l + '</div></div>'; };
      var col = { warn: '#ffb35c', good: '#7cff9b', info: '#9cc8ff' };
      b.innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px">'
        + k(P.total.toLocaleString(), 'real players') + k(P.new24, 'joined today', '#7cff9b') + k(P.new7, 'joined this week') + k(P.active24, 'active today') + k(P.perDay, 'sign-ups / day (7-day avg)') + k(P.projected30.toLocaleString(), 'players in 30 days (at this rate)') + k(P.projected90.toLocaleString(), 'players in 90 days')
        + (T ? k(T.requests24h.toLocaleString(), 'requests (24 h)') + k(T.perMinute, 'requests / minute') + k(T.errorRate + '%', 'errors (24 h)', T.errorRate >= 1 ? '#ff7070' : '#7cff9b') + k(T.avgMs + ' ms', 'average response') + k((T.worstP95Ms / 1000).toFixed(1) + ' s', 'slowest busy route (p95)', T.worstP95Ms >= 2000 ? '#ff7070' : T.worstP95Ms >= 800 ? '#ffb340' : '#7cff9b') : '')
        + (j.memory ? k(j.memory.heapMB + ' MB', 'server memory (this instance)') : '') + (j.store ? k(esc(j.store.mode || '?'), 'storage mode', j.store.mode === 'rows' ? '#7cff9b' : '#ffb340') : '') + '</div>'
        + '<div style="margin-top:10px">' + j.advice.map(function (a) { return '<div style="padding:5px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:13px"><b style="color:' + col[a.level] + '">' + (a.level === 'warn' ? '⚠️' : a.level === 'good' ? '✅' : 'ℹ️') + '</b> ' + esc(a.text) + '</div>'; }).join('') + '</div>'
        + (j.docs && j.docs.length ? '<details style="margin-top:8px"><summary style="cursor:pointer;color:#ccc;font-size:13px">Data sizes</summary><table><thead><tr><th>Data</th><th>Size</th><th>Kind</th></tr></thead><tbody>' + j.docs.map(function (x) { return '<tr><td>' + esc(x.key) + '</td><td>' + (x.bytes / 1024).toFixed(0) + ' kB' + (x.rows ? ' · ' + x.rows + ' rows' : '') + '</td><td>' + esc(x.kind) + '</td></tr>'; }).join('') + '</tbody></table></details>' : '')
        + (T && T.slowest && T.slowest.length ? '<details style="margin-top:6px"><summary style="cursor:pointer;color:#ccc;font-size:13px">Slowest busy routes (24 h)</summary>' + T.slowest.map(function (r) { return '<div style="font-size:12px">' + esc(r.route) + ' · p95 ' + r.p95 + ' ms · ' + r.n + ' calls</div>'; }).join('') + '</details>' : '')
        + '<div style="font-size:11px;color:#777;margin-top:6px">Checked ' + new Date(j.at).toLocaleString() + '. Plan limits and billing are in the Supabase dashboard → Usage.</div>';
    }).catch(function (e) { b.textContent = 'Could not load: ' + e.message; });
  }

  var tries = 0;
  (function boot() {
    wrap(); var ok = inject(); capCard();
    if (ok && !INT && w.adminSb && !boot.busy && tries % 5 === 0) { boot.busy = true; load().then(function () { boot.busy = false; }); }
    if (/#integrity/.test(location.hash)) { var t = d.querySelector('.adm-tab[data-tab="players"]'); if (t && !t.classList.contains('active')) t.click(); }
    if ((!ok || !INT || !$('ai-cap')) && ++tries < 60) setTimeout(boot, 1000);
  })();
  setInterval(function () { if (INT && d.visibilityState === 'visible') load(); }, 5 * 60000);   // refresh flags every 5 min
  w.TMIntegrity = { load: load, panel: panel, capacity: cap };
})(window, document);
