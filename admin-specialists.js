/* 🤖 Admin → Specialists (Ryan 2026-10-27) — The Agency's 247 specialists as automated workers on the game server.
   Health panel (uptime checks), alerts, the 8 duties, every specialist with its current task and last result, and the activity
   log. "Run now" runs one world tick of every duty. Server: game-api specialists.js (/admin/specialists…). */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {}, GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  var S = { data: null, div: '', duty: '', st: '', q: '' };
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ago(s) { if (!s) return '—'; var m = Math.round((Date.now() - Date.parse(s)) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
  async function ga(path, body) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session; if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, h = { apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token, 'Content-Type': 'application/json' };
    var r = body ? await fetch(GA + path, { method: 'POST', headers: h, body: JSON.stringify(Object.assign({ userId: uid }, body)) }) : await fetch(GA + path + (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent(uid), { headers: h });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  var STC = { ok: '#7cff9b', warn: '#ffd86b', alert: '#ff8f8f', standby: '#888' }, HC = { healthy: '#7cff9b', degraded: '#ffd86b', down: '#ff6b6b', unknown: '#888' };
  function inject() {
    var tabs = d.querySelector('.adm-tabs'); if (!tabs || $('tab-specialists') || !$('tab-overview')) return !!$('tab-specialists');
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'specialists'; b.textContent = '🤖 Specialists';
    (tabs.querySelector('[data-tab="quests"]') || tabs.querySelector('[data-tab="overview"]') || tabs.firstChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-specialists'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><h3 style="margin:0;flex:1">🤖 The Specialists\' Guild</h3><button class="adm-btn small" id="sp-run" style="background:#2f7d43">▶ Run all duties now</button><button class="adm-btn small" id="sp-r">↻ Refresh</button></div><div id="sp-head" style="margin-top:8px;font-size:13px;color:#aaa">Loading…</div></div>'
      + '<div class="adm-card"><div style="display:flex;gap:8px;align-items:center"><h3 style="margin:0;flex:1">🚨 Alerts</h3><button class="adm-btn small" id="sp-ackall">✔ Mark all read</button></div><div id="sp-alerts"></div></div>'
      + '<div class="adm-card"><h3 style="margin:0">Duties</h3><div id="sp-duties" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;margin-top:8px"></div></div>'
      + '<div class="adm-card"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><h3 style="margin:0;flex:1">All specialists</h3><select id="sp-div" class="adm-input" style="margin:0;width:auto"></select><select id="sp-duty" class="adm-input" style="margin:0;width:auto"></select><select id="sp-st" class="adm-input" style="margin:0;width:auto"><option value="">any status</option><option value="ok">✅ ok</option><option value="warn">⚠️ warn</option><option value="alert">🚨 alert</option><option value="standby">💤 standby</option></select><input id="sp-q" class="adm-input" placeholder="Search…" style="margin:0;max-width:200px"></div><div id="sp-list" style="margin-top:8px"></div></div>'
      + '<div class="adm-card"><h3 style="margin:0">📜 Activity log</h3><div id="sp-log" style="margin-top:8px;font-size:12px;max-height:420px;overflow:auto"></div></div>';
    $('tab-overview').parentNode.insertBefore(t, $('tab-overview').nextSibling);
    function show() { d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); t.classList.add('active'); load(); }
    b.addEventListener('click', show); $('sp-r').onclick = load;
    $('sp-run').onclick = function () { var bt = this; bt.disabled = true; bt.textContent = '▶ Working…'; ga('/admin/specialists/run', {}).then(load).catch(function (e) { alert(e.message); }).then(function () { bt.disabled = false; bt.textContent = '▶ Run all duties now'; }); };
    $('sp-ackall').onclick = function () { ga('/admin/specialists/ack', { all: true }).then(load).catch(function (e) { alert(e.message); }); };
    ['sp-div', 'sp-duty', 'sp-st'].forEach(function (id) { $(id).onchange = function () { S[{ 'sp-div': 'div', 'sp-duty': 'duty', 'sp-st': 'st' }[id]] = this.value; list(); }; });
    $('sp-q').oninput = function () { S.q = this.value.toLowerCase(); list(); };
    if (/#specialists/.test(location.hash)) setTimeout(show, 700);
    return true;
  }
  function list() {
    var A = (S.data && S.data.agents) || [], L = A.filter(function (a) { return (!S.div || a.div === S.div) && (!S.duty || a.duty === S.duty) && (!S.st || a.status === S.st) && (!S.q || (a.name + ' ' + a.spec + ' ' + a.task).toLowerCase().indexOf(S.q) >= 0); });
    $('sp-list').innerHTML = '<div style="font-size:12px;color:#888;margin-bottom:4px">' + L.length + ' of ' + A.length + '</div><div style="overflow-x:auto"><table style="font-size:12px"><thead><tr><th></th><th>Specialist</th><th>Division</th><th>Duty</th><th>Working on</th><th>Last result</th><th>When</th><th>Jobs</th></tr></thead><tbody>'
      + L.map(function (a) { return '<tr><td style="color:' + (STC[a.status] || '#888') + '">●</td><td><b>' + esc(a.icon) + ' ' + esc(a.name) + '</b><br><span style="color:#888">' + esc(a.spec) + '</span></td><td>' + esc(a.div) + '</td><td>' + esc(a.dutyName) + '</td><td>' + esc(a.task) + '</td><td style="max-width:260px">' + esc(a.result || '—') + '</td><td>' + esc(ago(a.at)) + '</td><td>' + a.done + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function load() {
    ga('/admin/specialists').then(function (j) {
      S.data = j; var H = j.health || {}, G = j.growth || {};
      $('sp-head').innerHTML = '<div style="color:#999;font-size:12px;margin-bottom:6px">' + esc(j.note) + ' Last tick: ' + esc(ago(j.lastTick)) + '.</div>'
        + '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><div style="font-size:20px;font-weight:800;color:' + (HC[H.status] || '#888') + '">● ' + esc((H.status || 'unknown').toUpperCase()) + '</div>'
        + (H.history ? '<div style="display:flex;gap:2px">' + H.history.slice(0, 48).reverse().map(function (x) { return '<span title="' + esc(x.at + ' ' + x.status) + '" style="width:6px;height:16px;border-radius:2px;background:' + (HC[x.status] || '#555') + '"></span>'; }).join('') + '</div>' : '') + '</div>'
        + '<div style="margin-top:6px">' + (H.checks || []).map(function (c) { return '<span style="display:inline-block;margin:2px 8px 2px 0">' + (c.ok ? '✅' : '⚠️') + ' ' + esc(c.name) + ': <b>' + esc(c.value) + '</b></span>'; }).join('') + '</div>'
        + (G.at ? '<div style="margin-top:6px">📣 ' + G.players + ' players · ' + G.new24 + ' new in 24 h · ' + G.questersToday + ' questing today · ' + G.openQuests + ' live quests' + (G.suggestions && G.suggestions.length ? '<br>💡 ' + G.suggestions.map(esc).join('<br>💡 ') : '') + '</div>' : '');
      var al = (j.alerts || []).filter(function (a) { return !a.ack; });
      $('sp-alerts').innerHTML = al.length ? al.map(function (a) { return '<div style="display:flex;gap:8px;align-items:flex-start;margin-top:6px;font-size:13px;padding:6px;border-radius:8px;background:' + (a.level === 'critical' ? 'rgba(255,80,80,.12)' : a.level === 'warn' ? 'rgba(255,216,107,.08)' : 'rgba(255,255,255,.03)') + '"><span>' + (a.level === 'critical' ? '🚨' : a.level === 'warn' ? '⚠️' : 'ℹ️') + '</span><div style="flex:1">' + esc(a.text) + '<div style="color:#888;font-size:11px">' + esc(a.duty) + ' · ' + esc(ago(a.at)) + (a.count > 1 ? ' · seen ' + a.count + '×' : '') + '</div></div><button class="adm-btn small" data-ack="' + esc(a.id) + '">✔</button></div>'; }).join('') : '<div style="color:#7cff9b;margin-top:6px">No open alerts.</div>';
      $('sp-alerts').querySelectorAll('[data-ack]').forEach(function (b) { b.onclick = function () { ga('/admin/specialists/ack', { id: b.getAttribute('data-ack') }).then(load); }; });
      $('sp-duties').innerHTML = (j.duties || []).map(function (u) { return '<div style="border:1px solid #333;border-radius:10px;padding:8px;font-size:12px"><b style="font-size:14px">' + u.icon + ' ' + esc(u.name) + '</b><br>' + u.count + ' specialists · ' + u.working + ' have worked' + (u.error ? '<br><span style="color:#f99">⚠️ ' + esc(u.error) + '</span>' : '') + '<br><span style="color:#888">last run ' + esc(ago(u.at)) + '</span></div>'; }).join('');
      var divs = {}, duties = {}; (j.agents || []).forEach(function (a) { divs[a.div] = 1; duties[a.duty] = a.dutyName; });
      $('sp-div').innerHTML = '<option value="">all divisions</option>' + Object.keys(divs).sort().map(function (x) { return '<option' + (S.div === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('');
      $('sp-duty').innerHTML = '<option value="">all duties</option>' + Object.keys(duties).map(function (k) { return '<option value="' + k + '"' + (S.duty === k ? ' selected' : '') + '>' + esc(duties[k]) + '</option>'; }).join('');
      list();
      $('sp-log').innerHTML = (j.log || []).map(function (l) { return '<div style="padding:3px 0;border-bottom:1px solid #222"><span style="color:' + (STC[l.status] || '#888') + '">●</span> <span style="color:#888">' + esc(ago(l.at)) + '</span> ' + esc(l.icon) + ' <b>' + esc(l.name) + '</b> — ' + esc(l.task) + ': <span style="color:#ccc">' + esc(l.result) + '</span></div>'; }).join('') || '<span style="color:#888">Nothing yet — press ▶ Run all duties now.</span>';
    }).catch(function (e) { $('sp-head').innerHTML = '<span style="color:#f99">' + esc(e.message) + '</span>'; });
  }
  var tries = 0; (function boot() { if (inject() || ++tries > 40) return; setTimeout(boot, 500); })();
})(window, document);
