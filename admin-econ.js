/* 📊 Admin → Economy lab (Ryan 2026-10-14): live player-base analysis with plain-English recommendations, the retention
   simulation calibrated to the live player mix (tweak any number and run it), and the daily auto-tuner. Server: econlab.js */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {}, GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return n == null ? '—' : Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 }); }
  async function ga(method, path, body) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session;
    if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, url = GA + path + (method === 'GET' ? (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent(uid) : '');
    var r = await fetch(url, { method: method, headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token }, body: method === 'GET' ? undefined : JSON.stringify(Object.assign({ userId: uid }, body || {})) });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  var FIELDS = [
    ['days', 'Days to simulate', 120], ['startPlayers', 'Players at start (live: monthly actives)', ''], ['signupsMin', 'New sign-ups/day (min)', ''], ['signupsMax', 'New sign-ups/day (max)', ''],
    ['founderBuyUsd', 'Your ARAYA buy ($)', 50], ['membershipUsd', 'Membership price ($/month)', 9.99], ['startMcapUsd', 'Market cap now ($)', ''], ['solUsd', 'SOL price ($)', 150],
    ['workerBase', 'Worker price base (⚡)', 200], ['workerExp', 'Worker price curve (exponent)', 1.25], ['workerPriceMult', 'Worker price multiplier', ''],
    ['comebackMult', 'Welcome-back chest ×', 1], ['novelty', 'Novelty fade per day', 0.02], ['patienceMult', 'Player patience ×', 1], ['seed', 'Random seed', 7],
  ];
  var MIX = ['casual', 'regular', 'grinder', 'whale'];
  function inject() {
    var tabs = d.querySelector('.adm-tabs'); if (!tabs || $('tab-econlab') || !$('tab-overview')) return;
    var host = $('tab-overview').parentNode;
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'econlab'; b.textContent = '📊 Economy lab';
    (tabs.querySelector('[data-tab="videos"]') || tabs.lastChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-econlab'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><h3>🩺 Live player base <button class="adm-btn small" id="el-ref" style="float:right">↻ Refresh</button></h3><div id="el-live">Loading…</div></div>'
      + '<div class="adm-card"><h3>💡 What to change</h3><div id="el-rec"></div></div>'
      + '<div class="adm-card"><h3>🤖 Auto-tuner</h3><div style="color:#888;font-size:12px;margin-bottom:6px">Once a day the server simulates your live player mix at a few worker-price levels and nudges the price multiplier toward the one that keeps the most players while growth still takes months (±5%/day, kept between 0.6× and 1.5×). The engagement regulator (reward boost when activity dips) and welcome-back chests run on their own.</div><div id="el-tuner"></div></div>'
      + '<div class="adm-card"><h3>🧪 Simulation</h3><div style="color:#888;font-size:12px;margin-bottom:8px">Bot players play day by day against the real regulator and a pump.fun-style price curve. Empty boxes use your live numbers (player mix, sign-ups, market cap, current multipliers). Change anything and press Run; “Compare” also runs cheaper/pricier worker prices and no regulator.</div>'
      + '<div id="el-form" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px"></div>'
      + '<div style="margin-top:8px;font-size:12px">Player mix %: ' + MIX.map(function (k) { return '<label style="margin-right:8px">' + k + ' <input class="adm-input" id="el-mix-' + k + '" style="width:60px;display:inline-block;margin:0" placeholder="live"></label>'; }).join('') + ' <label><input type="checkbox" id="el-engage" checked> engagement regulator</label> <label><input type="checkbox" id="el-live" checked> calibrate to live players</label></div>'
      + '<div style="margin-top:10px"><button class="adm-btn" id="el-run">▶ Run</button> <button class="adm-btn" id="el-cmp">⚖️ Compare variants</button> <span id="el-busy" style="color:#888;font-size:12px"></span></div><div id="el-out" style="margin-top:12px"></div></div>';
    host.insertBefore(t, $('tab-players'));
    $('el-form').innerHTML = FIELDS.map(function (f) { return '<label style="font-size:12px;color:#aaa">' + esc(f[1]) + '<input class="adm-input" id="el-f-' + f[0] + '" placeholder="' + (f[2] === '' ? 'live' : f[2]) + '" style="margin:2px 0 0"></label>'; }).join('');
    function show() { d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); t.classList.add('active'); load(); }
    b.addEventListener('click', show); $('el-ref').onclick = load;
    $('el-run').onclick = function () { run(false); }; $('el-cmp').onclick = function () { run(true); };
    if (/#econ/.test(location.hash)) setTimeout(show, 600);
  }
  function params() { var p = {}; FIELDS.forEach(function (f) { var v = $('el-f-' + f[0]).value.trim(); if (v !== '') p[f[0]] = Number(v); });
    var mix = {}, any = false; MIX.forEach(function (k) { var v = $('el-mix-' + k).value.trim(); if (v !== '') { mix[k] = Number(v); any = true; } }); if (any) p.mix = mix;
    p.engage = $('el-engage').checked; return p; }
  async function load() {
    try { var r = await ga('GET', '/admin/econ/live'), L = r.live, E = L.economy || {};
      var k = function (v, l) { return '<div style="padding:8px 10px;background:rgba(255,255,255,.04);border-radius:8px"><div style="font:800 18px system-ui;color:#ffd86b">' + v + '</div><div style="font-size:11px;color:#999">' + l + '</div></div>'; };
      $('el-live').innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:6px">'
        + k(fmt(L.players), 'real players') + k(fmt(L.dau), 'active today') + k(fmt(L.wau), 'active this week') + k(fmt(L.mau), 'active this month') + k((L.stickiness == null ? '—' : L.stickiness + '%'), 'daily ÷ monthly')
        + k(fmt(L.new7), 'new this week') + k(fmt(L.churned), 'went quiet (7–30 d)') + k((L.retention.week1to4 == null ? '—' : L.retention.week1to4 + '%'), 'joined 1–4 wk ago, still playing') + k((L.retention.month1to3 == null ? '—' : L.retention.month1to3 + '%'), 'joined 1–3 mo ago, still playing')
        + k(L.medianMinsPerDay + ' min', 'median playtime/day') + k(fmt(L.crews.avgWorkers), 'avg workers per crew') + k(fmt(L.members), 'members') + k(fmt(L.avgLoyaltyDays), 'avg loyalty days') + k(fmt(L.upset.count), 'upset chat msgs (7 d)') + '</div>'
        + '<div style="margin-top:8px;font-size:12px;color:#aaa">Play styles (last 14 days): ' + MIX.map(function (m) { return m + ' <b>' + (L.mixPct[m] || 0) + '%</b>'; }).join(' · ') + ' &nbsp;|&nbsp; Economy: reward ×' + fmt(E.rewardMult) + ' · engagement boost ×' + fmt(E.engageBoost) + ' · player cap ' + fmt(E.userCap) + ' ⚡/day · price index ×' + fmt(E.priceIndex) + ' · worker price ×' + fmt(E.workerPriceMult) + ' · market cap $' + fmt(E.mcapUsd) + '</div>'
        + (L.upset.recent.length ? '<div style="margin-top:8px;font-size:12px">' + L.upset.recent.map(function (u) { return '😠 <b>' + esc(u.name) + '</b>: ' + esc(u.text); }).join('<br>') + '</div>' : '');
      var col = { warn: '#ffb35c', good: '#7cff9b', info: '#9cc8ff' };
      $('el-rec').innerHTML = L.recommendations.map(function (x) { return '<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,.06)"><b style="color:' + (col[x.level] || '#ccc') + '">' + (x.level === 'warn' ? '⚠️' : x.level === 'good' ? '✅' : 'ℹ️') + '</b> ' + esc(x.text) + (x.action && x.action.workerPriceMult ? ' <button class="adm-btn small" data-wpm="' + x.action.workerPriceMult + '">Apply (worker price ' + (x.action.workerPriceMult > 0 ? '+' : '') + Math.round(x.action.workerPriceMult * 100) + '%)</button>' : '') + '</div>'; }).join('');
      $('el-rec').querySelectorAll('[data-wpm]').forEach(function (bt) { bt.onclick = async function () { var nv = (Number(E.workerPriceMult) || 1) * (1 + Number(bt.getAttribute('data-wpm'))); try { await ga('POST', '/admin/econ/tuner', { workerPriceMult: nv }); load(); } catch (e) { alert(e.message); } }; });
      drawTuner(r.tuner, E);
    } catch (e) { $('el-live').innerHTML = '<span style="color:#f99">' + esc(e.message) + '</span>'; }
  }
  function drawTuner(T, E) {
    T = T || {}; var L = T.last;
    $('el-tuner').innerHTML = '<label><input type="checkbox" id="el-auto"' + (T.auto !== false ? ' checked' : '') + '> Auto-tune daily</label> &nbsp; Worker price × <input class="adm-input" id="el-wpm" value="' + (E.workerPriceMult || 1) + '" style="width:70px;display:inline-block;margin:0"> &nbsp; Welcome-back chest × <input class="adm-input" id="el-cbm" value="' + (E.comebackMult == null ? 1 : E.comebackMult) + '" style="width:70px;display:inline-block;margin:0"> <button class="adm-btn small" id="el-save">Save</button> <button class="adm-btn small" id="el-now">Run tuner now</button>'
      + (L ? '<div style="margin-top:8px;font-size:12px;color:#aaa">Last run ' + esc(new Date(L.at).toLocaleString()) + ': worker price ×' + L.from + ' → ×' + L.to + (L.applied ? '' : ' (not applied — auto off)') + ' · best ×' + L.best.m + ' (90-day retention ' + L.best.D90 + '%, avg crew ' + L.best.avgWorkers + ')<br>' + (L.results || []).map(function (x) { return '×' + x.m + ': score ' + x.score + ', D30 ' + x.D30 + '%, D90 ' + x.D90 + '%, crew ' + x.avgWorkers; }).join(' · ') + '</div>' : '<div style="margin-top:6px;font-size:12px;color:#888">No tuner run yet — it runs with the daily cron, or press “Run tuner now”.</div>')
      + ((T.log || []).length > 1 ? '<div style="margin-top:6px;font-size:11px;color:#777">History: ' + T.log.slice(0, 14).map(function (x) { return x.at.slice(5, 10) + ' ×' + x.to; }).join(' · ') + '</div>' : '');
    $('el-save').onclick = async function () { try { await ga('POST', '/admin/econ/tuner', { auto: $('el-auto').checked, workerPriceMult: Number($('el-wpm').value), comebackMult: Number($('el-cbm').value) }); load(); } catch (e) { alert(e.message); } };
    $('el-now').onclick = async function () { this.disabled = true; try { await ga('POST', '/admin/econ/tuner', { auto: $('el-auto').checked, runNow: true }); load(); } catch (e) { alert(e.message); } this.disabled = false; };
  }
  async function run(compare) {
    $('el-busy').textContent = 'Simulating…';
    try { var p = params(), body = { params: p, useLive: $('el-live').checked };
      if (compare) body.compare = [{ label: 'Workers 20% cheaper', params: { workerPriceMult: (p.workerPriceMult || 1) * 0.8 } }, { label: 'Workers 20% pricier', params: { workerPriceMult: (p.workerPriceMult || 1) * 1.2 } }, { label: 'No engagement regulator', params: { engage: false } }, { label: 'Membership $4.99', params: { membershipUsd: 4.99 } }];
      var r = await ga('POST', '/admin/econ/sim', body);
      $('el-out').innerHTML = '<table style="width:100%;font-size:12px"><thead><tr><th style="text-align:left">Scenario</th><th>Still playing D7</th><th>D30</th><th>D90</th><th>Active/day start→end</th><th>Players left</th><th>Stuck (next goal too far)</th><th>Avg crew</th><th>Grinders’ crew</th><th>Market cap end</th><th>Membership $</th></tr></thead><tbody>'
        + r.runs.map(function (x) { return '<tr><td>' + esc(x.label) + '</td><td>' + x.D7 + '%</td><td>' + x.D30 + '%</td><td><b>' + x.D90 + '%</b></td><td>' + x.dauStart + '→' + x.dauEnd + '</td><td>' + x.alive + '</td><td>' + x.stuckEnd + '</td><td>' + x.avgWorkers + '</td><td>' + x.grinderWorkers + '</td><td>$' + fmt(x.mcapEnd) + '</td><td>$' + fmt(x.memberRevenue) + '</td></tr>'; }).join('') + '</tbody></table>'
        + '<div style="margin-top:8px;font-size:12px;color:#aaa">' + esc(r.runs[0].label) + ' over time: ' + r.runs[0].series.filter(function (s, i) { return i % 3 === 0; }).map(function (s) { return 'day ' + s.d + ': ' + s.dau + ' active, boost ×' + s.boost + ', mcap $' + fmt(s.mcap); }).join(' · ') + '</div>'
        + '<div style="margin-top:6px;font-size:11px;color:#777">Bots are more rational than people: trust the differences between scenarios more than the exact percentages.</div>';
    } catch (e) { $('el-out').innerHTML = '<span style="color:#f99">' + esc(e.message) + '</span>'; }
    $('el-busy').textContent = '';
  }
  var iv = setInterval(function () { if (d.querySelector('.adm-tabs') && $('tab-overview')) { inject(); if ($('tab-econlab')) clearInterval(iv); } }, 800);
})(window, document);
