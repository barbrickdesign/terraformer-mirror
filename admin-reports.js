/* 📈 Admin → Daily reports (Ryan 2026-10-27)
   • 🐟 Swarm simulation (game-api swarmsim.js): the MiroFish-style daily report — live seed, personas, every scenario vs today,
     the winner, and plain notes on what to enhance. "Run now" re-simulates; history shows the last 30 days.
   • 📜 Quests (game-api samquests.js): the SAM.gov funnel (fetched → open → remote desk work → text read → picked), open quests
     with mini-game progress, packages ready to send (view, copy, download .md, email the contact, mark sent), missed quests,
     players' 👍/👎, and the bid settings (labor rate, margin). "Scan now" (max 2 a day — SAM.gov keys allow few calls). */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {}, GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function usd(n) { return '$' + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 }); }
  function sign(n, u) { n = Number(n || 0); return (n > 0 ? '+' : '') + n + (u || ''); }
  function when(s) { try { return s ? new Date(s).toLocaleString() : '—'; } catch (_) { return s; } }
  async function ga(path, body) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session; if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, h = { apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token, 'Content-Type': 'application/json' };
    var r = body ? await fetch(GA + path, { method: 'POST', headers: h, body: JSON.stringify(Object.assign({ userId: uid }, body)) })
      : await fetch(GA + path + (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent(uid), { headers: h });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  function inject() {
    var tabs = d.querySelector('.adm-tabs'); if (!tabs || $('tab-reports') || !$('tab-overview')) return !!$('tab-reports');
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'reports'; b.textContent = '📈 Daily reports';
    (tabs.querySelector('[data-tab="overview"]') || tabs.firstChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-reports'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><h3 style="margin:0;flex:1">🐟 Swarm simulation — what to enhance</h3><button class="adm-btn small" id="rp-run">▶ Run now</button><button class="adm-btn small" id="rp-r">↻ Refresh</button></div><div id="rp-swarm" style="margin-top:8px;color:#aaa">Loading…</div></div>'
      + '<div class="adm-card" style="font-size:13px;color:#ccc">📜 Quests have their own tab now: <b>📜 Quests</b> (all fetched notices, drafts, publishing, packages, outcomes and ⚡ Energy payouts).</div>';
    $('tab-overview').parentNode.insertBefore(t, $('tab-overview').nextSibling);
    function show() { d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); t.classList.add('active'); load(); }
    b.addEventListener('click', show);
    $('rp-r').onclick = load;
    $('rp-run').onclick = function () { $('rp-run').disabled = true; ga('/admin/swarm/run', {}).then(load).catch(function (e) { alert(e.message); }).then(function () { $('rp-run').disabled = false; }); };
    if (/#reports/.test(location.hash)) setTimeout(show, 700);
    return true;
  }
  function swarmHtml(R, H) {
    if (!R) return 'No report yet — it runs once a day with the cron, or press ▶ Run now.';
    var s = R.seed || {}, B = R.baseline || {};
    var seed = '<div style="display:flex;flex-wrap:wrap;gap:6px;font-size:12px">' + [['Players', s.players], ['DAU / WAU / MAU', s.dau + ' / ' + s.wau + ' / ' + s.mau], ['New this week', s.new7], ['Week 1→4 kept', s.retentionWeek1to4 == null ? '—' : s.retentionWeek1to4 + '%'], ['Members', s.members], ['Vendors', s.vendors], ['Specimens live/sold', (s.specimens || {}).live + ' / ' + (s.specimens || {}).sold], ['Bonded pieces', (s.bonds || {}).pieces], ['Contracts open', (s.contracts || {}).open], ['Upset msgs (7d)', s.upset]]
      .map(function (x) { return '<div style="background:rgba(255,255,255,.05);border-radius:8px;padding:5px 8px"><span style="color:#888">' + x[0] + '</span><br><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>';
    var rows = [B].concat(R.scenarios || []).map(function (x, i) { var v = x.vsBaseline || {};
      return '<tr' + (R.best && x.key === R.best.key ? ' style="background:rgba(124,255,155,.08)"' : '') + '><td>' + (i ? '' : '<b>') + esc(x.label) + (i ? '' : '</b>') + (R.best && x.key === R.best.key ? ' 🏆' : '') + '</td><td>' + usd(x.revenue30) + (i ? ' <span style="color:' + (v.revenuePct >= 0 ? '#7cff9b' : '#f99') + '">' + sign(v.revenuePct, '%') + '</span>' : '') + '</td><td>' + x.retainedNew + '%' + (i ? ' <span style="color:' + (v.retentionPts >= 0 ? '#7cff9b' : '#f99') + '">' + sign(v.retentionPts, ' pts') + '</span>' : '') + '</td><td>' + x.excitement + (i ? ' <span style="color:#999">' + sign(v.excitementPct, '%') + '</span>' : '') + '</td><td>' + x.goldInflation + '</td><td>' + Math.round(x.avgDau) + '</td><td>' + (i ? x.score : '—') + '</td></tr>'; }).join('');
    var notes = (R.notes || []).map(function (n) { var c = n.priority === 'high' ? '#ffb35c' : n.priority === 'medium' ? '#ffd86b' : '#9fb0c8'; return '<li style="margin:4px 0"><b style="color:' + c + '">' + esc(n.area) + '</b> <span style="color:#888;font-size:11px">' + esc(n.priority) + '</span> — ' + esc(n.text) + '</li>'; }).join('');
    var hist = (H || []).slice(0, 14).map(function (h) { return '<span style="display:inline-block;margin:2px 6px 2px 0;font-size:11px;color:#9fb0c8">' + esc(h.day.slice(5)) + ' ' + (h.best ? '🏆 ' + esc(h.best.key) : '') + ' · ' + usd(h.baseline.revenue30) + '</span>'; }).join('');
    return '<div style="color:#999;font-size:12px;margin-bottom:6px">' + esc(R.method) + ' Updated ' + esc(when(R.at)) + '.</div>' + seed
      + '<h4 style="margin:12px 0 4px">What to enhance</h4><ul style="margin:0;padding-left:18px;font-size:13px;color:#ddd">' + notes + '</ul>'
      + '<h4 style="margin:12px 0 4px">Scenarios — 30 simulated days</h4><div style="overflow-x:auto"><table><thead><tr><th>Scenario</th><th>Revenue (30d)</th><th>New players kept</th><th>Excitement</th><th>Gold faucet ÷ sink</th><th>Avg DAU</th><th>Score</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
      + (hist ? '<div style="margin-top:8px">' + hist + '</div>' : '');
  }
  function load() {
    ga('/admin/reports/daily').then(function (j) { $('rp-swarm').innerHTML = swarmHtml(j.swarm, j.history); }).catch(function (e) { $('rp-swarm').innerHTML = '<span style="color:#f99">' + esc(e.message) + '</span>'; });
  }
  var tries = 0; (function boot() { if (inject() || ++tries > 40) return; setTimeout(boot, 500); })();
})(window, document);
