/* 🌳 Admin → Referrals (Ryan 2026-10-14): a visual tree of who invited whom, with each branch's size, how many
   qualified, what the referrer earned, and warning flags (same device as the referrer). Click a name for the full
   player insight. Server: game-api referrals.js GET /admin/referrals/tree */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {}, GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString(); }
  function ago(t) { var ms = Date.now() - (Date.parse(t || '') || 0); if (!t) return '—'; var m = Math.round(ms / 6e4); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
  async function ga(path) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session; if (!ses) throw new Error('Sign in again.');
    var r = await fetch(GA + path + (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent('sb_' + ses.user.id), { headers: { apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token } });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  var T = null, byId = {}, kids = {}, open = {}, opt = { hideHouse: false, onlyQualified: false, focus: null };

  function css() {
    if ($('rf-css')) return; var s = d.createElement('style'); s.id = 'rf-css';
    s.textContent = '.rf-tree,.rf-tree ul{list-style:none;margin:0;padding:0}.rf-tree ul{margin-left:18px;border-left:1px dashed rgba(255,215,0,.25);padding-left:10px}'
      + '.rf-tree li{position:relative;margin:3px 0}.rf-tree ul>li:before{content:"";position:absolute;left:-10px;top:15px;width:9px;border-top:1px dashed rgba(255,215,0,.25)}'
      + '.rf-n{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 9px;border-radius:9px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);font-size:12.5px}'
      + '.rf-n.q{border-color:rgba(124,255,155,.45)}.rf-n.h{border-color:#ffd700;background:rgba(255,215,0,.08)}.rf-n.f{outline:2px solid #7cc8ff}.rf-n.w{border-color:#ff6b6b}'
      + '.rf-t{cursor:pointer;width:18px;text-align:center;color:#ffd86b;font-weight:800;user-select:none}.rf-nm{font-weight:800;color:#ffd700;cursor:pointer}'
      + '.rf-c{font-size:10.5px;color:#aaa}.rf-b{font-size:10px;font-weight:800;border-radius:5px;padding:1px 5px}.rf-g{background:#1f6b3a;color:#bfffd4}.rf-y{background:#444;color:#ccc}.rf-r{background:#6b1f1f;color:#ffd0d0}.rf-p{background:#3b2a6b;color:#e0d4ff}'
      + '#rf-bars{display:flex;flex-direction:column;gap:3px}#rf-bars div{display:flex;align-items:center;gap:6px;font-size:12px}#rf-bars i{display:block;height:10px;background:linear-gradient(90deg,#c9a24a,#ffd86b);border-radius:3px}';
    d.head.appendChild(s);
  }
  function inject() {
    var tabs = d.querySelector('.adm-tabs'); if (!tabs || $('tab-referrals') || !$('tab-overview')) return !!$('tab-referrals');
    css();
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'referrals'; b.textContent = '🌳 Referrals';
    (tabs.querySelector('[data-tab="players"]') || tabs.lastChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-referrals'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><div style="display:flex;align-items:center;gap:8px"><h3 style="margin:0;flex:1">🌳 Referral tree</h3><button class="adm-btn small" id="rf-r">↻ Refresh</button></div><div id="rf-sum" style="margin-top:8px;color:#888">Loading…</div></div>'
      + '<div class="adm-card"><h3 style="margin:0 0 8px">🏆 Top referrers</h3><div id="rf-bars"></div></div>'
      + '<div class="adm-card"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px">'
      + '<input class="adm-input" id="rf-q" placeholder="Find a player — shows who invited them and their whole team" style="max-width:340px;margin:0">'
      + '<label style="font-size:12px"><input type="checkbox" id="rf-hh"> hide the house team (players auto-joined to AgentR)</label>'
      + '<label style="font-size:12px"><input type="checkbox" id="rf-oq"> qualified only</label>'
      + '<button class="adm-btn small" id="rf-ex">Expand all</button><button class="adm-btn small" id="rf-co">Collapse</button></div>'
      + '<div style="font-size:11px;color:#888;margin-bottom:8px"><span class="rf-b rf-g">✓ qualified</span> reached the payout level · <span class="rf-b rf-y">pending</span> not yet · <span class="rf-b rf-p">👑</span> member · <span class="rf-b rf-r">📱 same device</span> as the person who invited them (check for self-referral) · numbers = direct invites / whole team / gold earned from the team</div>'
      + '<ul class="rf-tree" id="rf-tree"></ul></div>';
    $('tab-overview').parentNode.insertBefore(t, $('tab-players'));
    function show() { d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); t.classList.add('active'); if (!T) load(); }
    b.addEventListener('click', show); $('rf-r').onclick = load;
    $('rf-hh').onchange = function () { opt.hideHouse = this.checked; draw(); };
    $('rf-oq').onchange = function () { opt.onlyQualified = this.checked; draw(); };
    $('rf-ex').onclick = function () { Object.keys(kids).forEach(function (k) { open[k] = true; }); draw(); };
    $('rf-co').onclick = function () { open = {}; opt.focus = null; $('rf-q').value = ''; draw(); };
    var deb; $('rf-q').oninput = function () { var v = this.value.trim().toLowerCase(); clearTimeout(deb); deb = setTimeout(function () { focus(v); }, 250); };
    if (/#referrals/.test(location.hash)) setTimeout(show, 700);
    return true;
  }
  function load() {
    $('rf-sum').textContent = 'Loading…';
    return ga('/admin/referrals/tree').then(function (j) {
      T = j; byId = {}; kids = {};
      j.nodes.forEach(function (n) { byId[n.id] = n; });
      j.nodes.forEach(function (n) { if (n.up && byId[n.up]) (kids[n.up] = kids[n.up] || []).push(n.id); });
      Object.keys(kids).forEach(function (k) { kids[k].sort(function (a, b) { return (byId[b].team - byId[a].team) || (byId[b].direct - byId[a].direct) || String(byId[a].name).localeCompare(byId[b].name); }); });
      var S = j.summary, k = function (v, l, c) { return '<div style="padding:8px 10px;background:rgba(255,255,255,.04);border-radius:8px"><div style="font:800 18px system-ui;color:' + (c || '#ffd86b') + '">' + v + '</div><div style="font-size:11px;color:#999">' + l + '</div></div>'; };
      $('rf-sum').innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px">'
        + k(fmt(S.referred), 'players with a referrer') + k(fmt(S.byInvite), 'joined by invite link') + k(fmt(S.viaHouse), 'auto-joined house team') + k(fmt(S.qualified), 'qualified (paid out)', '#7cff9b')
        + k(fmt(S.last7), 'referred this week') + k(fmt(S.referrers), 'active referrers') + k(S.maxDepth, 'deepest chain (levels)') + k(fmt(S.paidGold) + ' 🪙', 'gold paid to referrers') + k(S.paidEnergy + ' ⚡', 'Energy paid to referrers')
        + k(S.sameDevice, 'same-device referrals', S.sameDevice ? '#ff7070' : '#7cff9b') + k(fmt(j.nodes.filter(function (n) { return !n.up && !n.house; }).length), 'not referred yet', '#9cc8ff') + '</div>'
        + '<div style="font-size:12px;color:#999;margin-top:6px">All ' + S.players + ' players are in the tree below. Players who signed up without an invite link show under “Not referred yet”; the game moves them into the house team automatically when they reach level 5.</div>';
      var top = j.nodes.filter(function (n) { return n.direct > 0 && !(opt.hideHouse && n.house); }).sort(function (a, b) { return b.team - a.team || b.direct - a.direct; }).slice(0, 12), mx = Math.max.apply(null, top.map(function (n) { return n.team; }).concat([1]));
      $('rf-bars').innerHTML = top.length ? top.map(function (n) { return '<div><b class="rf-nm" data-insight="' + esc(n.id) + '" style="min-width:130px;display:inline-block">' + esc(n.name) + (n.house ? ' 🏠' : '') + '</b><i style="width:' + Math.max(4, Math.round(260 * n.team / mx)) + 'px"></i><span style="color:#aaa">' + n.direct + ' direct · ' + n.team + ' team · ' + n.directQualified + ' qualified · ' + fmt(n.earned) + ' 🪙</span> <a href="#" data-rf-focus="' + esc(n.id) + '" style="font-size:11px">view tree →</a></div>'; }).join('') : '<div style="color:#888">No referrals yet.</div>';
      $('rf-bars').querySelectorAll('[data-rf-focus]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); var n = byId[a.getAttribute('data-rf-focus')]; $('rf-q').value = n.name; focus(n.name.toLowerCase()); $('rf-tree').scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
      // open the first level of every root by default
      roots().forEach(function (r) { open[r] = true; }); open.__loners = true;
      draw();
    }).catch(function (e) { $('rf-sum').innerHTML = '<span style="color:#f88">' + esc(e.message) + '</span>'; });
  }
  function roots() { return Object.keys(byId).filter(function (id) { var n = byId[id]; return !n.up && (kids[id] || []).length; }).sort(function (a, b) { return byId[b].team - byId[a].team; }); }
  function visible(id) { var n = byId[id]; if (opt.onlyQualified && !n.qualified && !(kids[id] || []).some(visible)) return false; if (opt.hideHouse && n.via === 'house') return false; return true; }
  function node(id, depth) {
    var n = byId[id], ch = (kids[id] || []).filter(visible), isOpen = !!open[id];
    var cls = 'rf-n' + (n.qualified ? ' q' : '') + (n.house ? ' h' : '') + (opt.focus === id ? ' f' : '') + (n.sameDeviceAsReferrer ? ' w' : '');
    var h = '<li><span class="' + cls + '">'
      + (ch.length ? '<span class="rf-t" data-rf-t="' + esc(id) + '">' + (isOpen ? '▾' : '▸') + '</span>' : '<span class="rf-t" style="opacity:.3">•</span>')
      + '<span class="rf-nm" data-insight="' + esc(id) + '" title="Open player insight">' + esc(n.name) + '</span>'
      + (n.house ? '<span class="rf-b rf-p">🏠 house</span>' : '') + (n.member ? '<span class="rf-b rf-p">👑</span>' : '')
      + (n.up ? (n.qualified ? '<span class="rf-b rf-g" title="Qualified ' + esc(n.qualifiedAt ? new Date(n.qualifiedAt).toLocaleDateString() : '') + '">✓ qualified</span>' : '<span class="rf-b rf-y">pending</span>') : '')
      + (n.sameDeviceAsReferrer ? '<span class="rf-b rf-r" title="Signed in on the same device as the player who invited them">📱 same device</span>' : '')
      + (n.new24 ? '<span class="rf-b rf-g">🆕</span>' : '') + (n.banned ? '<span class="rf-b rf-r">⛔</span>' : '')
      + '<span class="rf-c">Lv ' + n.level + (n.up ? ' · via ' + esc(n.via || 'link') + ' ' + esc(ago(n.at || n.created)) : ' · joined ' + esc(ago(n.created))) + '</span>'
      + (n.direct ? '<span class="rf-c" title="direct invites / whole team / gold earned from the team">👥 ' + n.direct + ' / ' + n.team + ' · ' + fmt(n.earned) + ' 🪙' + (n.earnedEnergy ? ' + ' + n.earnedEnergy + ' ⚡' : '') + '</span>' : '')
      + '</span>';
    if (ch.length && isOpen) { var max = depth === 0 ? 400 : 200; h += '<ul>' + ch.slice(0, max).map(function (k) { return node(k, depth + 1); }).join('') + (ch.length > max ? '<li class="rf-c">… ' + (ch.length - max) + ' more (use search)</li>' : '') + '</ul>'; }
    return h + '</li>';
  }
  function loners() { return Object.keys(byId).filter(function (id) { var n = byId[id]; return !n.up && !(kids[id] || []).length && !n.house; }).sort(function (a, b) { return (Date.parse(byId[b].created || '') || 0) - (Date.parse(byId[a].created || '') || 0); }); }
  function draw() {
    var el = $('rf-tree'); if (!el || !T) return;
    var R = opt.focus ? [chainRoot(opt.focus)] : roots().filter(function (r) { return !(opt.hideHouse && byId[r].house); });
    var html = R.length ? R.map(function (r) { return node(r, 0); }).join('') : '';
    if (!opt.focus) {
      var L = loners().filter(function (id) { return !opt.onlyQualified; });
      if (L.length) html += '<li style="margin-top:10px"><span class="rf-n" style="border-color:rgba(124,200,255,.45)"><span class="rf-t" data-rf-t="__loners">' + (open.__loners ? '▾' : '▸') + '</span><b style="color:#9cc8ff">🧍 Not referred yet</b><span class="rf-c">' + L.length + ' players who signed up without an invite link and haven’t invited anyone — they join the house team at level 5</span></span>'
        + (open.__loners ? '<ul>' + L.map(function (id) { return node(id, 1); }).join('') + '</ul>' : '') + '</li>';
    }
    el.innerHTML = html || '<li style="color:#888">No players yet.</li>';
    el.querySelectorAll('[data-rf-t]').forEach(function (t) { t.onclick = function () { var id = t.getAttribute('data-rf-t'); open[id] = !open[id]; draw(); }; });
  }
  function chainRoot(id) { var cur = id, seen = {}; while (byId[cur] && byId[cur].up && !seen[cur]) { seen[cur] = 1; open[byId[cur].up] = true; cur = byId[cur].up; } return cur; }
  function focus(q) {
    if (!T) return; if (!q) { opt.focus = null; draw(); return; }
    var hit = T.nodes.find(function (n) { return String(n.name).toLowerCase() === q; }) || T.nodes.find(function (n) { return String(n.name).toLowerCase().indexOf(q) >= 0 || n.id.toLowerCase() === q; });
    if (!hit) { opt.focus = null; draw(); return; }
    opt.focus = hit.id; open[hit.id] = true; draw();
    var f = d.querySelector('.rf-n.f'); if (f) f.scrollIntoView({ block: 'center' });
  }
  var tries = 0; (function boot() { if (!inject() && ++tries < 60) setTimeout(boot, 1000); })();
  w.TMReferralTree = { load: load, focus: focus };
})(window, document);
