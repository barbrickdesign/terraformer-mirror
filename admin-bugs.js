/* 🐞 Admin → Bugs (Ryan 2026-10-14): player bug reports with screenshots and automatic triage (likely duplicate,
   "probably how the game works", recent errors). Pick the ones worth patching, mark fixed to pay the gold reward,
   and reply — the reply arrives as a direct message from you. Server: bugs.js */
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
  var ST = ['new', 'confirmed', 'fixed', 'not-a-bug', 'duplicate', 'wontfix'], LAB = { new: '🕐 New', confirmed: '🔧 Confirmed', fixed: '✅ Fixed', 'not-a-bug': 'ℹ️ Not a bug', duplicate: '🔁 Duplicate', wontfix: '— Won\'t fix' };
  var filter = '', btn = null, defReward = 5000, cache = [];
  function inject() {
    var tabs = d.querySelector('.adm-tabs'); if (!tabs || $('tab-bugs') || !$('tab-overview')) return;
    var host = $('tab-overview').parentNode;
    btn = d.createElement('button'); btn.className = 'adm-tab'; btn.dataset.tab = 'bugs'; btn.textContent = '🐞 Bugs';
    (tabs.querySelector('[data-tab="econlab"]') || tabs.querySelector('[data-tab="videos"]') || tabs.lastChild).after(btn);
    var t = d.createElement('div'); t.id = 'tab-bugs'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><h3>🐞 Bug reports <button class="adm-btn small" id="bg-ref" style="float:right">↻ Refresh</button></h3>'
      + '<div style="color:#888;font-size:12px;margin-bottom:8px">Each report is checked automatically: 💡 = probably how the game works (the player already saw that answer), 🔁 = looks like an earlier report, ⚠️ = errors the player hit. Mark <b>Fixed</b> to pay the reward once (default <span id="bg-def">5,000</span> gold) and notify the player. A reply is sent to them as a direct message from you.</div>'
      + '<div id="bg-filt" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px"></div><div id="bg-list">Loading…</div></div>';
    host.insertBefore(t, $('tab-players'));
    function show() { d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); }); btn.classList.add('active'); t.classList.add('active'); load(); }
    btn.addEventListener('click', show); $('bg-ref').onclick = load;
    if (/#bugs/.test(location.hash)) setTimeout(show, 600);
    count();
  }
  async function count() { try { var r = await ga('GET', '/admin/bugs?status=new'); var n = (r.counts && r.counts.new) || 0; btn.textContent = '🐞 Bugs' + (n ? ' (' + n + ')' : ''); } catch (_) {} }
  function when(s) { var t = Date.parse(s); if (!t) return ''; var m = Math.round((Date.now() - t) / 6e4); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
  async function load() {
    try {
      var r = await ga('GET', '/admin/bugs' + (filter ? '?status=' + filter : '')); defReward = r.defaultReward || 5000; $('bg-def').textContent = defReward.toLocaleString(); cache = r.bugs || [];
      $('bg-filt').innerHTML = ['', ...ST].map(function (s) { return '<button class="adm-btn small" data-f="' + s + '" style="' + (s === filter ? 'outline:2px solid #ffd86b' : 'opacity:.75') + '">' + (s ? LAB[s] : 'All') + ' ' + (s ? (r.counts[s] || 0) : '') + '</button>'; }).join('');
      $('bg-filt').querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { filter = b.getAttribute('data-f'); load(); }; });
      btn.textContent = '🐞 Bugs' + (r.counts.new ? ' (' + r.counts.new + ')' : '');
      $('bg-list').innerHTML = cache.length ? cache.map(card).join('') : '<div style="color:#888">Nothing here.</div>';
      cache.forEach(wire);
    } catch (e) { $('bg-list').innerHTML = '<span style="color:#f99">' + esc(e.message) + '</span>'; }
  }
  function card(x) {
    var tri = '';
    if (x.hint) tri += '<div style="margin-top:6px;padding:6px 8px;border-radius:6px;background:rgba(124,200,255,.08);font-size:12px;color:#cfe7ff">💡 Probably how it works' + (x.hint.q ? ' (“' + esc(x.hint.q) + '”)' : '') + ': ' + esc(String(x.hint.answer).slice(0, 300)) + '</div>';
    if (x.dups && x.dups.length) tri += '<div style="margin-top:6px;font-size:12px;color:#ffcf8a">🔁 Looks like: ' + x.dups.map(function (u) { return esc(u.title) + ' (' + u.sim + '%)'; }).join(' · ') + '</div>';
    if (x.errors && x.errors.length) tri += '<details style="margin-top:6px;font-size:12px;color:#ffb3b3"><summary>⚠️ ' + x.errors.length + ' recent error(s)</summary><pre style="white-space:pre-wrap;font-size:11px;margin:4px 0">' + esc(x.errors.join('\n')) + '</pre></details>';
    return '<div class="adm-card" id="bg-' + x.id + '" style="margin:0 0 10px;padding:10px">'
      + '<div style="display:flex;gap:8px;align-items:baseline;flex-wrap:wrap"><b style="font-size:14px">' + esc(x.title || '(no title)') + '</b><span style="font-size:11px;color:#999">' + LAB[x.status] + ' · ' + esc(x.name) + (x.member ? ' ⭐' : '') + ' · ' + when(x.at) + '</span></div>'
      + '<div style="font-size:13px;margin-top:4px;white-space:pre-wrap">' + esc(x.desc) + '</div>'
      + '<div style="font-size:11px;color:#888;margin-top:4px">Screen: ' + esc(x.screen) + ' · ' + esc(x.device) + ' · build ' + esc(x.build) + ' · ' + esc(x.url) + '</div>'
      + tri + (x.hasShot ? '<button class="adm-btn small" data-shot style="margin-top:6px">🖼 View screenshot</button><div data-img></div>' : '')
      + (x.reward ? '<div style="font-size:12px;color:#ffd86b;margin-top:6px">Paid +' + x.reward.toLocaleString() + ' gold</div>' : '')
      + (x.reply ? '<div style="font-size:12px;color:#cfe7ff;margin-top:4px">💬 You replied: ' + esc(x.reply) + '</div>' : '')
      + ((x.log && x.log.length) ? '<details style="margin-top:6px;font-size:12px"><summary style="cursor:pointer;color:#aaa">🕘 Timeline (' + x.log.length + ')</summary>' + x.log.map(function (l) { return '<div style="padding:3px 0;border-top:1px solid rgba(255,255,255,.05)"><span style="color:#888">' + new Date(l.at).toLocaleString() + '</span> — ' + esc(l.text) + '</div>'; }).join('') + '</details>' : '')
      + '<div style="font-size:12px;color:#aaa;margin-top:10px">Status — tap one, then Save:</div>'
      + '<div data-sts style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">' + ST.map(function (s) { return '<button type="button" class="adm-btn small" data-stv="' + s + '" style="' + (s === x.status ? 'outline:2px solid #ffd86b;background:#3d2f08' : 'opacity:.7') + '">' + LAB[s] + '</button>'; }).join('') + '</div>'
      + '<div data-fixbox style="display:' + (x.status === 'fixed' || x.status === 'confirmed' ? 'block' : 'none') + ';margin-top:8px;padding:8px;border:1px solid rgba(124,255,155,.25);border-radius:8px;background:rgba(124,255,155,.04)">'
      + '<div style="font-size:12px;color:#7cff9b;margin-bottom:4px">🔧 Fix details — shown to ' + esc(x.name) + ' in “My reports” (what was wrong and what changed in the game)</div>'
      + '<textarea class="adm-input" data-fix rows="3" placeholder="e.g. Smelted bars now appear on the furnace table right after each batch. The table had been left out of the furnace model." style="margin:0">' + esc((x.fix && x.fix.notes) || '') + '</textarea>'
      + '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px;align-items:center;font-size:12px"><label>Fixed in update <input class="adm-input" data-fixb style="width:170px;display:inline-block;margin:0" placeholder="e.g. Oct 14 update" value="' + esc((x.fix && x.fix.build) || '') + '"></label>'
      + (x.rewardedAt ? '<span style="color:#ffd86b">Paid +' + (x.reward || 0).toLocaleString() + ' gold · ' + new Date(x.rewardedAt).toLocaleString() + '</span>' : '<label>Reward when fixed <input class="adm-input" data-rw style="width:90px;display:inline-block;margin:0" value="' + defReward + '"> gold</label>') + '</div></div>'
      + '<div style="margin-top:6px"><button class="adm-btn small" data-hint style="' + (x.hint ? '' : 'display:none') + '">Use 💡 answer as reply</button></div>'
      + '<textarea class="adm-input" data-reply rows="2" placeholder="Reply to ' + esc(x.name) + ' (sent as a direct message from you — optional)" style="margin:6px 0 0"></textarea>'
      + '<input class="adm-input" data-note placeholder="Private note" value="' + esc(x.note || '') + '" style="margin:6px 0 0">'
      + '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:6px;font-size:12px">' + (x.hasShot ? '<label><input type="checkbox" data-rmshot> Delete screenshot (not a game screenshot)</label>' : '') + '<label style="color:#ff9a9a"><input type="checkbox" data-block' + (x.misuse ? ' checked' : '') + '> Misuse — block ' + esc(x.name) + ' from reporting</label></div>'
      + '<button class="adm-btn" data-save style="margin-top:6px">Save</button> <span data-msg style="font-size:12px;color:#888"></span></div>';
  }
  function wire(x) {
    var c = $('bg-' + x.id); if (!c) return; var q = function (s) { return c.querySelector('[' + s + ']'); };
    if (q('data-shot')) q('data-shot').onclick = async function () { this.disabled = true; try { var r = await ga('GET', '/admin/bugs/shot?id=' + x.id); q('data-img').innerHTML = r.shot ? '<a href="' + r.shot + '" target="_blank"><img src="' + r.shot + '" style="max-width:100%;margin-top:6px;border-radius:6px;border:1px solid #333"></a>' : '(missing)'; } catch (e) { q('data-img').textContent = e.message; } };
    var cur = x.status;
    function pick(s) { cur = s; c.querySelectorAll('[data-stv]').forEach(function (b) { var on = b.getAttribute('data-stv') === s; b.style.outline = on ? '2px solid #ffd86b' : ''; b.style.background = on ? '#3d2f08' : ''; b.style.opacity = on ? '1' : '.7'; }); q('data-fixbox').style.display = (s === 'fixed' || s === 'confirmed') ? 'block' : 'none'; }
    c.querySelectorAll('[data-stv]').forEach(function (b) { b.onclick = function () { pick(b.getAttribute('data-stv')); }; });
    if (q('data-hint')) q('data-hint').onclick = function () { q('data-reply').value = 'Thanks for reporting! This one is actually how the game works: ' + String(x.hint.answer).slice(0, 700); pick('not-a-bug'); };
    q('data-save').onclick = async function () {
      var st = cur, body = { id: x.id, status: st, note: q('data-note').value, reply: q('data-reply').value.trim(), fix: q('data-fix').value.trim(), fixBuild: q('data-fixb').value.trim() };
      if (st === 'fixed' && !body.fix && !confirm('No fix details written. The player will only see “Fixed”. Save anyway?')) return;
      if (q('data-rw')) body.reward = Number(q('data-rw').value) || 0;
      if (q('data-block').checked !== !!x.misuse) { if (q('data-block').checked && !confirm('Block ' + x.name + ' from sending bug reports? They get a notice that further misuse may lead to a ban.')) return; body.blockReporter = q('data-block').checked; }
      if (q('data-rmshot') && q('data-rmshot').checked) body.removeShot = true;
      if (st === 'fixed' && !x.rewardedAt && !confirm('Mark fixed and pay ' + (body.reward || 0).toLocaleString() + ' gold to ' + x.name + '?')) return;
      this.disabled = true; q('data-msg').textContent = 'Saving…';
      try { var r = await ga('POST', '/admin/bugs/update', body); q('data-msg').textContent = 'Saved — ' + LAB[st] + (r.paid ? ' · paid ' + r.paid.toLocaleString() + ' gold' : '') + (body.reply ? ' · reply sent' : '') + (filter && filter !== st ? ' · moved to “' + LAB[st] + '”' : ''); setTimeout(load, 1400); }
      catch (e) { this.disabled = false; q('data-msg').textContent = e.message; }
    };
  }
  var iv = setInterval(function () { inject(); if ($('tab-bugs')) clearInterval(iv); }, 800);
})(window, document);
