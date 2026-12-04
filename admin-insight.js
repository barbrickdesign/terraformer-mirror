/* 🔎 Admin — Player Insight. A sortable list of every real player with their playtime, and a deep profile per
   player: stats, playtime & schedule (when they play), what they focus on, play style + motivation (written
   description), money (PayPal, deposits, cash-outs, gold/Energy P&L), plots & camps, chat & trades, errors they
   hit, and one merged timeline of everything they did.
   Server: game-api insight.js  (GET /admin/insight-list, GET /admin/insight/:pid). Click any player name in
   Site Users / Players to open their profile. */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {};
  var GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n, dp) { n = Number(n) || 0; return n.toLocaleString(undefined, { maximumFractionDigits: dp == null ? 0 : dp }); }
  function when(s) { if (!s) return '—'; try { return new Date(s).toLocaleString(); } catch (_) { return s; } }
  function ago(s) { if (!s) return '—'; var m = (Date.now() - Date.parse(s)) / 60000; if (m < 2) return 'now'; if (m < 60) return Math.round(m) + ' min ago'; if (m < 1440) return Math.round(m / 60) + ' h ago'; return Math.round(m / 1440) + ' d ago'; }
  function hm(sec) { sec = Math.round(Number(sec) || 0); var h = Math.floor(sec / 3600), m = Math.round(sec % 3600 / 60); return h ? h + 'h ' + m + 'm' : m + 'm'; }
  async function ga(method, path) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session;
    if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, url = GA + path + (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent(uid);
    var r = await fetch(url, { method: method, headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token } });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  async function gp(path, body) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session;
    if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, r = await fetch(GA + path, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token }, body: JSON.stringify(Object.assign({ userId: uid }, body || {})) });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  // 🏅 special badges (titles.js): give / remove one-of-a-kind honours from a player's Overview
  var SPECIAL_IDS = [['og_first_member', '👑 OG · First Paying Member'], ['early_member', '💎 Early Supporter'], ['contest_winner', '🏆 Referral Champion'], ['community_hero', '🦸 Community Hero'], ['beta_tester', '🧪 Beta Tester']];
  w.__piBadge = async function (pid, act) { var sel = d.getElementById('pi-sb-sel'); if (!sel) return; try { var r = await gp('/admin/special-badge', { pid: pid, badge: sel.value, action: act, pin: act === 'give' }); var o = d.getElementById('pi-sb-out'); if (o) o.textContent = 'Now: ' + ((r.special || []).map(function (b) { return b.icon + ' ' + b.name; }).join(', ') || 'none'); } catch (e) { alert(e.message); } };
  function css() {
    if ($('pi-css')) return;
    var s = d.createElement('style'); s.id = 'pi-css';
    s.textContent = ''
      + '.pi-name{color:#ffd86b;cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}.pi-name:hover{color:#fff}'
      + '#pi-ov{position:fixed;inset:0;z-index:99990;background:rgba(2,4,10,.86);display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:16px 10px}'
      + '#pi-ov .pw{width:min(1180px,100%);background:#0b0f16;border:1px solid rgba(255,216,107,.35);border-radius:14px;color:#ddd;font:13px/1.45 system-ui,sans-serif;box-shadow:0 20px 70px rgba(0,0,0,.6)}'
      + '#pi-ov .ph{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.08);position:sticky;top:0;background:#0b0f16;border-radius:14px 14px 0 0;z-index:2}'
      + '#pi-ov .ph h2{margin:0;color:#ffd86b;font-size:20px}#pi-ov .ph .sub{color:#8a93a8;font-size:12px;margin-top:2px}'
      + '#pi-ov .x{margin-left:auto;background:none;border:1px solid #444;color:#ccc;border-radius:9px;padding:6px 11px;cursor:pointer;font-size:15px}'
      + '#pi-ov .tabs{display:flex;gap:4px;flex-wrap:wrap;padding:8px 16px 0}#pi-ov .tabs button{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.12);color:#bbb;border-radius:8px;padding:6px 11px;cursor:pointer;font-weight:700;font-size:12px}'
      + '#pi-ov .tabs button.on{background:rgba(255,216,107,.15);border-color:rgba(255,216,107,.55);color:#ffe9a8}'
      + '#pi-ov .pb{padding:12px 16px 18px}#pi-ov .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:8px 0}'
      + '#pi-ov .k{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);border-radius:9px;padding:8px 10px}#pi-ov .k b{display:block;font-size:17px;color:#fff}#pi-ov .k span{font-size:11px;color:#8a93a8}'
      + '#pi-ov .card{background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.07);border-radius:11px;padding:11px 13px;margin:10px 0}#pi-ov .card h3{margin:0 0 8px;font-size:14px;color:#ffd86b}'
      + '#pi-ov .desc{font-size:14px;line-height:1.6;color:#e8e8ee}#pi-ov .bar{display:flex;align-items:center;gap:8px;margin:3px 0;font-size:12px}#pi-ov .bar .l{width:170px;flex:0 0 auto;color:#ccc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '#pi-ov .bar .t{flex:1;height:9px;border-radius:5px;background:rgba(255,255,255,.07);overflow:hidden}#pi-ov .bar .t i{display:block;height:100%;background:linear-gradient(90deg,#c9971c,#ffd86b)}#pi-ov .bar .v{width:70px;text-align:right;color:#aaa}'
      + '#pi-ov table{width:100%;border-collapse:collapse;font-size:12px}#pi-ov th{text-align:left;color:#8a93a8;font-weight:600;padding:5px;border-bottom:1px solid rgba(255,255,255,.1)}#pi-ov td{padding:5px;border-bottom:1px solid rgba(255,255,255,.05);vertical-align:top}'
      + '#pi-ov .flag{display:inline-block;margin:2px 4px 2px 0;padding:3px 8px;border-radius:12px;background:rgba(255,120,80,.12);border:1px solid rgba(255,120,80,.35);color:#ffb59a;font-size:12px}'
      + '#pi-ov .chip{display:inline-block;margin:2px;padding:3px 9px;border-radius:12px;border:1px solid rgba(255,255,255,.15);color:#bbb;font-size:11px;cursor:pointer;background:none}#pi-ov .chip.on{border-color:#ffd86b;color:#ffd86b}'
      + '#pi-ov .tl{max-height:65vh;overflow:auto}#pi-ov .tl div.r{display:flex;gap:8px;padding:5px 2px;border-bottom:1px solid rgba(255,255,255,.04)}#pi-ov .tl .ts{width:132px;flex:0 0 auto;color:#777;font-size:11px}#pi-ov .tl .am{margin-left:auto;color:#aaa;white-space:nowrap;padding-left:8px}'
      + '#pi-ov .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:800px){#pi-ov .two{grid-template-columns:1fr}#pi-ov .bar .l{width:110px}}'
      + '#pi-ov pre{white-space:pre-wrap;word-break:break-all;font-size:11px;color:#9aa;max-height:60vh;overflow:auto}';
    d.head.appendChild(s);
  }
  function bars(list, max, label, val) { max = max || Math.max.apply(null, list.map(function (x) { return x.v; }).concat([1])); return list.map(function (x) { return '<div class="bar"><span class="l" title="' + esc(x.l) + '">' + label(x) + '</span><span class="t"><i style="width:' + Math.max(1, Math.round(x.v / max * 100)) + '%"></i></span><span class="v">' + val(x) + '</span></div>'; }).join(''); }
  function svgBars(vals, labels, h, color) {
    var n = vals.length, W = 900, H = h || 120, mx = Math.max.apply(null, vals.concat([1])), bw = W / n;
    return '<svg viewBox="0 0 ' + W + ' ' + (H + 18) + '" style="width:100%;height:auto">' + vals.map(function (v, i) { var bh = Math.round(v / mx * H); return '<rect x="' + (i * bw + 1) + '" y="' + (H - bh) + '" width="' + Math.max(1, bw - 2) + '" height="' + bh + '" rx="2" fill="' + (color || '#ffd86b') + '"><title>' + esc(labels[i]) + ': ' + hm(v) + '</title></rect>'; }).join('')
      + labels.map(function (l, i) { return (n <= 24 || i % Math.ceil(n / 12) === 0) ? '<text x="' + (i * bw + bw / 2) + '" y="' + (H + 14) + '" fill="#777" font-size="11" text-anchor="middle">' + esc(l) + '</text>' : ''; }).join('') + '</svg>';
  }
  var cur = null, tab = 'overview', tlCat = 'all', tlQ = '';
  async function open(uid) {
    css(); close();
    var ov = d.createElement('div'); ov.id = 'pi-ov';
    ov.innerHTML = '<div class="pw"><div class="ph"><div><h2>Loading…</h2><div class="sub">' + esc(uid) + '</div></div><button class="x" type="button">✕</button></div><div class="pb">Gathering everything about this player…</div></div>';
    d.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    ov.querySelector('.x').onclick = close;
    try { cur = await ga('GET', '/admin/insight/' + encodeURIComponent(uid)); tab = 'overview'; tlCat = 'all'; tlQ = ''; render(); }
    catch (e) { ov.querySelector('.pb').innerHTML = '<span style="color:#f99">' + esc(e.message) + '</span>'; }
  }
  function close() { var o = $('pi-ov'); if (o) o.remove(); }
  function render() {
    var ov = $('pi-ov'); if (!ov || !cur) return;
    var P = cur.player, A = cur.analysis, PT = A.playtime;
    var head = '<div><h2>' + esc(P.name) + (P.member && P.member.active ? ' <span style="font-size:13px;color:#ffd700">👑 ' + esc(P.member.type || 'member') + '</span>' : '') + (P.banned ? ' <span style="color:#f55;font-size:13px">BANNED</span>' : '') + '</h2>'
      + '<div class="sub">' + esc(P.email) + ' · ' + esc(P.userId) + ' · level ' + P.level + ' ' + esc(P.levelName || '') + ' · joined ' + esc(when(P.createdAt)) + ' · last active ' + esc(ago(P.lastActive || PT.last)) + '</div>'
      + '<div class="sub">💰 ' + fmt(P.gold) + ' gold · ⚡ ' + fmt(P.energy, 2) + ' Energy · ' + (P.referredBy ? 'referred by <b>' + esc(P.referredBy.name) + '</b>' + (P.referredBy.via ? ' (' + esc(P.referredBy.via) + ')' : '') : 'no referrer') + ' · ' + P.referrals + ' referral' + (P.referrals === 1 ? '' : 's') + ' (earned ' + fmt(P.refEarned) + ' gold)</div></div>'
      + '<button class="x" type="button">✕</button>';
    var tabs = [['overview', '📋 Overview'], ['activity', '⏱️ Playtime & schedule'], ['timeline', '📜 Timeline'], ['money', '💳 Money'], ['plots', '🗺️ Plots & camps'], ['social', '💬 Chat & trades'], ['errors', '🐞 Errors (' + (cur.errors.game.length + cur.errors.logged.length) + ')'], ['raw', '{ } Raw']];
    var b = '';
    if (tab === 'overview') {
      b += '<div class="card"><h3>🏅 Special badge</h3><select id="pi-sb-sel">' + SPECIAL_IDS.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('') + '</select> <button onclick="__piBadge(\'' + esc(cur.player.userId) + '\',\'give\')">Give (and show by name)</button> <button onclick="__piBadge(\'' + esc(cur.player.userId) + '\',\'remove\')">Remove</button> <span id="pi-sb-out" style="color:#aaa;font-size:12px"></span><div style="color:#888;font-size:11px;margin-top:4px">“OG · First Paying Member” and “Early Supporter” are also given automatically from payment history.</div></div>';
      b += '<div class="card"><h3>How this player plays</h3><div class="desc">' + A.lines.map(esc).join('<br>') + '</div>' + (A.flags.length ? '<div style="margin-top:8px">' + A.flags.map(function (f) { return '<span class="flag">' + esc(f) + '</span>'; }).join('') + '</div>' : '') + '</div>';
      b += '<div class="grid">' + [[hm(PT.total), 'total playtime'], [hm(PT.last7), 'last 7 days'], [hm(PT.last30), 'last 30 days'], [PT.activeDays30 + ' / 30', 'active days'], [PT.bestStreak + ' d', 'best daily streak'], [PT.sessions, 'sessions tracked'], [hm(PT.avgSession), 'average session'],
        [cur.plots.length, 'plots'], [cur.camps.length, '3D camps'], [fmt(A.focus.goldSpent), 'gold spent'], [fmt(A.focus.goldEarned), 'gold earned'], ['$' + fmt(A.money.paypalUsd, 2), 'paid (PayPal)'], [fmt(A.money.depositedEnergy, 2), 'Energy deposited'], [fmt(A.money.withdrawnEnergy, 2), 'Energy cashed out'],
        [P.gems.cut + P.gems.jewelry, 'gems & jewelry'], [P.friends, 'friends'], [P.devices, 'devices'], [P.trustScore == null ? '—' : P.trustScore, 'trust score']].map(function (k) { return '<div class="k"><b>' + esc(k[0]) + '</b><span>' + esc(k[1]) + '</span></div>'; }).join('') + '</div>';
      var DL = P.deviceList || [], SH = P.sharedDevices || [];
      b += '<div class="card"><h3>📱 Devices (' + DL.length + ')</h3>' + (DL.length ? '<table><thead><tr><th>Device</th><th>Type</th><th>First seen</th><th>Last seen</th><th>Visits</th></tr></thead><tbody>' + DL.map(function (x) { return '<tr><td>' + esc(x.label) + '</td><td>' + esc(x.type) + '</td><td>' + esc(when(x.first)) + '</td><td>' + esc(ago(x.last)) + '</td><td>' + (x.n || 1) + '</td></tr>'; }).join('') + '</tbody></table>' : '<span style="color:#777">No devices recorded yet — they are recorded from the player\'s next visit.</span>')
        + (SH.length ? '<div style="margin-top:8px"><b style="color:#ffb59a">👥 Other accounts seen on the same device:</b>' + SH.map(function (x) { return '<div style="margin-top:3px"><span class="pi-name" data-insight="' + esc(x.userId) + '">' + esc(x.name) + '</span> <span style="color:#888">' + esc(x.email) + ' · ' + esc(x.devices.join(', ')) + '</span></div>'; }).join('') + '</div>' : '') + '</div>';
      b += '<div class="two"><div class="card"><h3>Play style</h3>' + bars(A.styles.slice(0, 8).map(function (s) { return { l: s.icon + ' ' + s.name, v: s.score, what: s.what }; }), 100, function (x) { return esc(x.l); }, function (x) { return x.v + '/100'; })
        + '<div style="font-size:11px;color:#888;margin-top:6px">' + esc(A.styles[0].name) + ': ' + esc(A.styles[0].what) + '.</div></div>'
        + '<div class="card"><h3>What drives them</h3>' + bars(A.motives.map(function (m) { return { l: m.label.split(' — ')[0], v: m.score }; }), 100, function (x) { return esc(x.l); }, function (x) { return x.v + '/100'; })
        + '<div style="font-size:11px;color:#888;margin-top:6px">' + esc(A.motives[0].label) + '</div></div></div>';
      b += '<div class="two"><div class="card"><h3>Where their time goes</h3>' + (PT.screens.length ? bars(PT.screens.slice(0, 10).map(function (s) { return { l: s.k, v: s.s, p: s.pct }; }), null, function (x) { return esc(x.l); }, function (x) { return hm(x.v) + ' · ' + x.p + '%'; }) : '<span style="color:#777">No tracked playtime yet.</span>') + '</div>'
        + '<div class="card"><h3>Where their gold goes</h3>' + (A.focus.goldSpend.length ? bars(A.focus.goldSpend.slice(0, 10).map(function (s) { return { l: s.c, v: s.v, p: s.pct }; }), null, function (x) { return esc(x.l); }, function (x) { return fmt(x.v) + ' · ' + x.p + '%'; }) : '<span style="color:#777">No gold spending recorded.</span>') + '</div></div>';
    } else if (tab === 'activity') {
      var S = A.schedule, H = S.hours || [];
      b += '<div class="card"><h3>Daily playtime (last 60 days)</h3>' + (PT.daily.length ? svgBars(PT.daily.map(function (x) { return x.s; }), PT.daily.map(function (x) { return x.d.slice(5); }), 110) : '<span style="color:#777">No tracked playtime yet — it is recorded from the player\'s next visit.</span>') + '</div>';
      b += '<div class="two"><div class="card"><h3>Hour of day (their local time' + (S.tz != null ? ', UTC' + (S.tz > 0 ? '−' : '+') + Math.abs(S.tz / 60) : '') + ')</h3>' + svgBars(H, H.map(function (_, i) { return String(i); }), 90, '#9cc8ff')
        + '<div style="font-size:12px;color:#aaa">' + S.bands.filter(function (x) { return x.pct; }).map(function (x) { return esc(x.name) + ' ' + x.pct + '%'; }).join(' · ') + '</div></div>'
        + '<div class="card"><h3>Day of week</h3>' + svgBars(S.weekdays, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], 90, '#7cff9b') + '<div style="font-size:12px;color:#aaa">' + (S.weekendPct != null ? 'Weekend ' + S.weekendPct + '%' : '') + (S.mobilePct != null ? ' · on phone/tablet ' + S.mobilePct + '%' : '') + '</div></div></div>';
      var sess = (cur.timeline || []).filter(function (t) { return t.cat === 'session'; });
      b += '<div class="card"><h3>Recent sessions</h3>' + (sess.length ? '<table><thead><tr><th>Started</th><th>Session</th></tr></thead><tbody>' + sess.slice(0, 40).map(function (t) { return '<tr><td>' + esc(when(t.ts)) + '</td><td>' + esc(t.text) + '</td></tr>'; }).join('') + '</tbody></table>' : '<span style="color:#777">None yet.</span>') + '</div>';
    } else if (tab === 'timeline') {
      var cats = ['all', 'session', 'gold', 'energy', 'purchase', 'plot', 'trade', 'payment', 'cashout', 'chat', 'referral', 'error', 'event'];
      b += '<div style="margin:4px 0 8px">' + cats.map(function (c) { return '<button class="chip' + (c === tlCat ? ' on' : '') + '" data-cat="' + c + '">' + c + '</button>'; }).join('') + ' <input id="pi-q" placeholder="search…" value="' + esc(tlQ) + '" style="background:#05070c;border:1px solid #333;color:#ddd;border-radius:8px;padding:5px 8px;margin-left:6px"></div>';
      var T = cur.timeline.filter(function (t) { return (tlCat === 'all' || t.cat === tlCat) && (!tlQ || (t.text + ' ' + (t.amt || '')).toLowerCase().indexOf(tlQ.toLowerCase()) >= 0); });
      b += '<div class="tl">' + (T.length ? T.map(function (t) { return '<div class="r"><span class="ts">' + esc(when(t.ts)) + '</span><span>' + t.icon + '</span><span>' + esc(t.text) + '</span>' + (t.amt ? '<span class="am">' + esc(t.amt) + '</span>' : '') + '</div>'; }).join('') : '<div style="color:#777;padding:10px">Nothing here.</div>') + '</div>';
    } else if (tab === 'money') {
      var M = A.money;
      b += '<div class="grid">' + [['$' + fmt(M.paypalUsd, 2), 'PayPal payments'], [fmt(M.depositedEnergy, 2), 'Energy deposited'], [fmt(M.withdrawnEnergy, 2), 'Energy cashed out'], [fmt(A.focus.goldEarned), 'gold earned'], [fmt(A.focus.goldSpent), 'gold spent']].map(function (k) { return '<div class="k"><b>' + esc(k[0]) + '</b><span>' + esc(k[1]) + '</span></div>'; }).join('') + '</div>';
      b += '<div class="two"><div class="card"><h3>💳 PayPal payments</h3>' + (M.payments.length ? '<table><thead><tr><th>When</th><th>Product</th><th>Amount</th><th>Applied</th></tr></thead><tbody>' + M.payments.map(function (x) { return '<tr><td>' + esc(when(x.created_at)) + '</td><td>' + esc(x.product) + '</td><td>$' + ((Number(x.cents) || 0) / 100).toFixed(2) + '</td><td>' + (x.applied ? '✅' : '⏳') + '</td></tr>'; }).join('') + '</tbody></table>' : '<span style="color:#777">None.</span>') + '</div>'
        + '<div class="card"><h3>🏦 Cash-outs</h3>' + (M.withdrawals.length ? '<table><thead><tr><th>When</th><th>Energy</th><th>Status</th></tr></thead><tbody>' + M.withdrawals.map(function (x) { return '<tr><td>' + esc(when(x.created_at)) + '</td><td>' + fmt(x.amount, 2) + '</td><td>' + esc(x.status) + (x.tx_sig ? ' <a target="_blank" rel="noopener" href="https://solscan.io/tx/' + esc(x.tx_sig) + '">tx↗</a>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<span style="color:#777">None.</span>') + '</div></div>';
      b += '<div class="two"><div class="card"><h3>Gold earned by source</h3>' + (A.focus.goldEarn.length ? bars(A.focus.goldEarn.map(function (s) { return { l: s.c, v: s.v, p: s.pct }; }), null, function (x) { return esc(x.l); }, function (x) { return fmt(x.v); }) : '<span style="color:#777">—</span>') + '</div>'
        + '<div class="card"><h3>Energy by kind (net)</h3><table><tbody>' + (Object.keys(A.focus.energyByKind).map(function (k) { var v = A.focus.energyByKind[k]; return '<tr><td>' + esc(k) + '</td><td style="text-align:right;color:' + (v >= 0 ? '#7cff9b' : '#ff9a7a') + '">' + fmt(v, 2) + '</td></tr>'; }).join('') || '<tr><td style="color:#777">—</td></tr>') + '</tbody></table></div></div>';
      b += '<div class="card"><h3>🛒 Purchases</h3>' + (M.purchases.length ? '<table><thead><tr><th>When</th><th>What</th><th>Kind</th><th>Gold</th><th>Energy</th></tr></thead><tbody>' + M.purchases.map(function (x) { return '<tr><td>' + esc(when(x.created_at)) + '</td><td>' + esc(x.name || x.item) + '</td><td>' + esc(x.kind) + '</td><td>' + fmt(x.gold) + '</td><td>' + fmt(x.tm, 2) + '</td></tr>'; }).join('') + '</tbody></table>' : '<span style="color:#777">None.</span>') + '</div>';
    } else if (tab === 'plots') {
      b += '<div class="card"><h3>🗺️ Plots (' + cur.plots.length + ')</h3>' + (cur.plots.length ? '<table><thead><tr><th>Plot</th><th>Type</th><th>Score</th><th>Region</th><th>Auto</th><th>Dev steps</th><th>Tier</th></tr></thead><tbody>' + cur.plots.map(function (x) { return '<tr><td><code>' + esc(x.id) + '</code></td><td>' + esc(x.type) + '</td><td>' + x.score + '</td><td>' + esc(x.region) + '</td><td>' + (x.auto ? '✅' : '—') + '</td><td>' + x.dev + '/15</td><td>' + x.tier + '</td></tr>'; }).join('') + '</tbody></table>' : '<span style="color:#777">No plots.</span>') + '</div>';
      b += '<div class="card"><h3>⛏️ 3D camps & mine audit (' + cur.camps.length + ')</h3>' + (cur.campSummary ? '<div style="color:#aaa;font-size:12px;margin-bottom:6px">Workers now: <b>' + cur.campSummary.workersNow + '</b> · worker hires in the Energy ledger: <b>' + cur.campSummary.hiresLogged + '</b> · camps with flags: <b style="color:' + (cur.campSummary.flagged ? '#ff8a8a' : '#7cff9b') + '">' + cur.campSummary.flagged + '</b></div>' : '')
        + (cur.camps.length ? '<table><thead><tr><th>Plot</th><th>Lvl</th><th>Workers (jobs)</th><th>Beds</th><th>Drills</th><th>Sand left</th><th>Rock left</th><th>Crystal left</th><th>Ran out</th><th>Last played</th></tr></thead><tbody>' + cur.camps.map(function (x) {
          var J = x.jobs || {}, M = x.mines || {}, R = x.ranOut || {}, cell = function (v) { return v == null ? '—' : v === 0 ? '<b style="color:#ff8a8a">0</b>' : fmt(v); };
          var out = ['sand', 'rock', 'gem'].filter(function (k) { return R[k]; }).map(function (k) { return k + ' ' + esc(when(R[k])); }).join('<br>') || '—';
          var row = '<tr><td><code>' + esc(x.plotId) + '</code></td><td>' + x.level + '</td><td>' + x.workers + ' <span style="color:#888;font-size:11px">(⛏️' + (J.mine || 0) + ' 💍' + (J.jeweler || 0) + ' 🛠️' + (J.drill || 0) + ')</span></td><td>' + (2 + 2 * x.houses) + ' <span style="color:#888;font-size:11px">(' + x.houses + ' 🏠)</span></td><td>' + (x.drills || 0) + '</td><td>' + cell(M.sand) + '</td><td>' + cell(M.rock) + (x.rockOpen ? '' : ' <span style="color:#888;font-size:11px">(boarded)</span>') + '</td><td>' + cell(M.gem) + '</td><td style="font-size:11px">' + out + '</td><td>' + esc(when(x.updatedAt)) + '</td></tr>';
          if (x.flags && x.flags.length) row += '<tr><td colspan="10" style="background:rgba(255,80,80,.07);font-size:12px">' + x.flags.map(function (f) { return '🚩 <b>' + esc(f.kind) + '</b> ' + esc(f.text) + ' <span style="color:#888">' + esc(when(f.at)) + '</span>'; }).join('<br>') + '</td></tr>';
          if (x.timeline && x.timeline.length > 1) row += '<tr><td colspan="10" style="font-size:11px;color:#999">Depletion timeline: ' + x.timeline.slice(-12).map(function (p) { return esc(when(p.at)) + ' — sand ' + (p.sand == null ? '?' : p.sand) + ' / rock ' + (p.rock == null ? '?' : p.rock) + ' / crystal ' + (p.gem == null ? '?' : p.gem) + ' · ' + p.workers + 'w'; }).join(' → ') + '</td></tr>';
          return row; }).join('') + '</tbody></table>' : '<span style="color:#777">No camps played.</span>') + '</div>';
      b += '<div class="card"><h3>🧰 Kit</h3>Tools: ' + esc((P.tools || []).join(', ') || '—') + ' (using ' + esc(P.activeTool || '—') + ') · storage tier ' + P.storageLevel + ' · global upgrades: ' + esc((P.globalUpgrades || []).join(', ') || 'none') + ' · gems: ' + P.gems.rough + ' rough, ' + P.gems.cut + ' cut, ' + P.gems.jewelry + ' jewelry, ' + P.gems.specimens + ' specimens · badges: ' + esc((P.badges || []).join(', ') || 'none') + '</div>';
    } else if (tab === 'social') {
      b += '<div class="two"><div class="card"><h3>💬 Chat messages (' + cur.chat.length + ')</h3><div class="tl">' + (cur.chat.length ? cur.chat.map(function (m) { return '<div class="r"><span class="ts">' + esc(when(m.ts)) + '</span><span>[' + esc(m.room) + '] ' + esc(m.message) + '</span></div>'; }).join('') : '<span style="color:#777">No messages.</span>') + '</div></div>'
        + '<div class="card"><h3>💱 Trades (' + cur.trades.length + ')</h3><div class="tl">' + (cur.trades.length ? cur.trades.map(function (t) { return '<div class="r"><span class="ts">' + esc(when(t.ts)) + '</span><span>' + (t.side === 'buy' ? 'Bought' : 'Sold') + ' ' + esc(t.ref || t.item) + ' · ' + esc(t.via) + (t.wash ? ' <span class="flag">wash?</span>' : '') + '</span><span class="am">' + fmt(t.price, 2) + ' ' + esc(t.currency) + '</span></div>'; }).join('') : '<span style="color:#777">No trades.</span>') + '</div></div></div>';
    } else if (tab === 'errors') {
      b += '<div class="card"><h3>🐞 Errors the player saw in the game</h3>' + (cur.errors.game.length ? '<table><thead><tr><th>When</th><th>Where</th><th>Device</th><th>Type</th><th>Message</th></tr></thead><tbody>' + cur.errors.game.map(function (e) { return '<tr><td>' + esc(when(e.t)) + '</td><td>' + esc(e.sc) + '</td><td>' + esc(e.dv || '—') + '</td><td>' + esc(e.k) + '</td><td>' + esc(e.m) + '</td></tr>'; }).join('') + '</tbody></table>' : '<span style="color:#777">None recorded.</span>') + '</div>';
      b += '<div class="card"><h3>🧾 Logged errors (server & browser)</h3>' + (cur.errors.logged.length ? '<table><thead><tr><th>Last seen</th><th>Source</th><th>Where</th><th>Message</th><th>×</th></tr></thead><tbody>' + cur.errors.logged.map(function (e) { return '<tr><td>' + esc(when(e.last_seen)) + '</td><td>' + esc(e.source) + '</td><td>' + esc(e.route || '') + '</td><td>' + esc(e.message) + '</td><td>' + (e.count || 1) + '</td></tr>'; }).join('') + '</tbody></table>' : '<span style="color:#777">None.</span>') + '</div>';
    } else if (tab === 'raw') {
      b += '<div class="card"><h3>Raw data</h3><pre>' + esc(JSON.stringify({ player: cur.player, analysis: cur.analysis, ledgers: cur.ledgers }, null, 1)) + '</pre></div>';
    }
    ov.querySelector('.pw').innerHTML = '<div class="ph">' + head + '</div><div class="tabs">' + tabs.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div><div class="pb">' + b + '</div>';
    ov.querySelector('.x').onclick = close;
    ov.querySelectorAll('.tabs button').forEach(function (bt) { bt.onclick = function () { tab = bt.dataset.tab; render(); }; });
    ov.querySelectorAll('[data-cat]').forEach(function (bt) { bt.onclick = function () { tlCat = bt.dataset.cat; render(); }; });
    var qi = $('pi-q'); if (qi) { qi.oninput = function () { tlQ = qi.value; var pos = qi.selectionStart; render(); var n = $('pi-q'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} } }; }
  }

  /* ── the list tab ── */
  var rows = [], sortK = 'lastActive', sortDir = -1;
  function injectTab() {
    var tabs = d.querySelector('.adm-tabs'); if (!tabs || $('tab-insight')) return !!$('tab-insight');
    var host = ($('tab-overview') || {}).parentNode; if (!host) return false;
    css();
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'insight'; b.textContent = '🔎 Player Insight';
    (tabs.querySelector('[data-tab="tmusers"]') || tabs.querySelector('[data-tab="overview"]') || tabs.lastChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-insight'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input class="adm-input" id="pi-search" placeholder="Search name, email, id…" style="max-width:320px;margin:0"><button class="adm-btn small" id="pi-ref">↻ Refresh</button><span id="pi-count" style="color:#888;font-size:12px"></span></div>'
      + '<div style="color:#888;font-size:12px;margin-top:6px">Click a player for their full profile: playtime & when they play, play style and motivation, money, plots & camps, chat & trades, errors and a full timeline. Playtime is measured while the game is open and in use.</div></div>'
      + '<div style="overflow-x:auto"><table><thead><tr id="pi-head"></tr></thead><tbody id="pi-body"><tr><td style="color:#888;padding:16px">Loading…</td></tr></tbody></table></div>';
    host.insertBefore(t, $('tab-players') || null);
    b.addEventListener('click', function () { d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); t.classList.add('active'); load(); });
    $('pi-ref').onclick = load; $('pi-search').oninput = renderList;
    return true;
  }
  var COLS = [['name', 'Player'], ['level', 'Lv'], ['plots', 'Plots'], ['playtime', 'Playtime'], ['last7', '7 days'], ['sessions', 'Sessions'], ['lastActive', 'Last active'], ['topScreen', 'Mostly in'], ['devices', 'Devices'], ['errors', 'Errors'], ['energy', 'Energy'], ['gold', 'Gold'], ['createdAt', 'Joined']];
  async function load() { try { var r = await ga('GET', '/admin/insight-list'); rows = r.players || []; renderList(); } catch (e) { $('pi-body').innerHTML = '<tr><td style="color:#f99">' + esc(e.message) + '</td></tr>'; } }
  function renderList() {
    var q = String(($('pi-search') || {}).value || '').toLowerCase();
    var list = rows.filter(function (u) { return !q || (u.name + ' ' + u.email + ' ' + u.userId).toLowerCase().indexOf(q) >= 0; });
    list.sort(function (a, b) { var x = a[sortK], y = b[sortK]; if (sortK === 'lastActive' || sortK === 'createdAt') { x = (Date.parse(x || '') || 0); y = (Date.parse(y || '') || 0); } if (typeof x === 'string') return sortDir * x.localeCompare(y); return sortDir * ((x || 0) - (y || 0)); });
    $('pi-count').textContent = list.length + ' players';
    $('pi-head').innerHTML = COLS.map(function (c) { return '<th data-k="' + c[0] + '" style="cursor:pointer">' + c[1] + (sortK === c[0] ? (sortDir < 0 ? ' ▼' : ' ▲') : '') + '</th>'; }).join('');
    $('pi-head').querySelectorAll('th').forEach(function (th) { th.onclick = function () { var k = th.dataset.k; if (sortK === k) sortDir = -sortDir; else { sortK = k; sortDir = -1; } renderList(); }; });
    $('pi-body').innerHTML = list.map(function (u) {
      return '<tr><td><span class="pi-name" data-insight="' + esc(u.userId) + '">' + esc(u.name) + '</span>' + (u.member ? ' 👑' : '') + (u.flags ? ' <span style="color:#f90">⚠️</span>' : '') + '<br><span style="color:#777;font-size:11px">' + esc(u.email) + '</span></td><td>' + u.level + '</td><td>' + u.plots + '</td><td>' + hm(u.playtime) + '</td><td>' + hm(u.last7) + '</td><td>' + u.sessions + '</td><td>' + esc(ago(u.lastActive)) + '</td><td>' + esc(u.topScreen || '—') + '</td><td>' + (u.devices || 0) + '</td><td>' + (u.errors || '') + '</td><td>' + fmt(u.energy, 2) + '</td><td>' + fmt(u.gold) + '</td><td style="font-size:11px">' + esc(u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—') + '</td></tr>';
    }).join('') || '<tr><td style="color:#888;padding:16px">No players.</td></tr>';
  }

  // any player name anywhere in the admin page: click → profile
  d.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-insight]'); if (!t) return; e.preventDefault(); open(t.getAttribute('data-insight')); });
  // make names in the existing tables clickable (Players tab: the id is in the edit button; Site Users: added by admin-tm.js)
  function linkPlayersTable() {
    var tb = $('adm-players-tbody'); if (!tb) return;
    tb.querySelectorAll('tr').forEach(function (tr) { var btn = tr.querySelector('[data-uid]'), st = tr.querySelector('td strong'); if (btn && st && !st.hasAttribute('data-insight')) { st.setAttribute('data-insight', btn.getAttribute('data-uid')); st.classList.add('pi-name'); st.title = 'Open player insight'; } });
  }
  var tries = 0; (function boot() { css(); var ok = injectTab(); linkPlayersTable(); if (!ok && ++tries < 60) setTimeout(boot, 1000); })();
  new MutationObserver(function () { linkPlayersTable(); }).observe(d.documentElement, { childList: true, subtree: true });
  if (/#insight=([\w-]+)/.test(location.hash)) setTimeout(function () { open(RegExp.$1); }, 1500);
  w.TMPlayerInsight = { open: open, close: close };
})(window, document);
