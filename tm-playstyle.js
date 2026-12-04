/* ─────────────────────────────────────────────────────────────────────────────
   tm-playstyle.js — 🎭 play-style cards (Ryan 2026-10-28): play style, what drives a player, where their time and
   gold go — in the leaderboard and the profile Stats, so players can analyse themselves and fine-tune how they play.
   Others never see money, devices, trust or schedule (server enforces it); anyone can hide their card.

     TMPlayStyle.open(userId)        — a player's card (yours shows tips, your schedule and a privacy switch)
     TMPlayStyle.board(container)    — the 🎭 Play styles leaderboard, filterable by style
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  function api() { return w.cfgGame && w.cfgGame._api; }
  function me() { var p = w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); return p && p.userId; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function hm(sec) { sec = Math.round(sec || 0); var h = Math.floor(sec / 3600), m = Math.round(sec % 3600 / 60); return h ? h + 'h ' + m + 'm' : m + 'm'; }
  function fmt(n) { n = Math.round(Number(n) || 0); return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n.toLocaleString(); }
  var SCREEN = { map: '🗺️ Map', camp: '⛏️ Camps', cave: '🕳️ Caves', social: '💬 Social', market: '💱 Market', mine: '⚙️ Mining', profile: '👤 Profile', lapidary: '💎 Lapidary', wallet: '⚡ Wallet', gembot: '🤖 Gem Bots', invest: '📈 Investments', godseye: '👁️ God\'s Eye', globe: '🌍 Globe', atlas: '📚 Atlas', travel: '🚗 Travel', drones: '🛸 Drones', factory: '🏭 Factory', festival: '🎪 Festival', quests: '📜 Quests', city: '🌃 Terra Prime' };
  var CSS = '#tmps{position:fixed;inset:0;z-index:100650;background:rgba(4,6,14,.78);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:16px 8px;font-family:system-ui,sans-serif;color:#e8eef8}'
    + '#tmps .bx,.tmps-b{background:linear-gradient(160deg,#141c2e,#0c111c);border:1px solid #2c3d5c;border-radius:14px;max-width:640px;width:100%;padding:14px 16px;box-shadow:0 10px 40px #0008}'
    + '.tmps-h{font:800 19px system-ui;color:#ffd86b;margin:0}.tmps-m{color:#9fb0c8;font-size:12px}.tmps-sec{font:800 12px system-ui;letter-spacing:1.5px;text-transform:uppercase;color:#8fd0ff;margin:14px 0 6px}'
    + '.tmps-bar{display:flex;align-items:center;gap:8px;font-size:13px;margin:4px 0}.tmps-bar .l{width:170px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tmps-bar .t{flex:1;height:9px;border-radius:5px;background:#1d2a40;overflow:hidden}.tmps-bar .t i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#3fb27f,#ffd86b)}.tmps-bar b{width:42px;text-align:right;font-size:12px}'
    + '.tmps-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:6px}.tmps-tile{background:#101828;border:1px solid #24324c;border-radius:10px;padding:8px;text-align:center}.tmps-tile b{display:block;font-size:17px;color:#fff}.tmps-tile span{font-size:11px;color:#9fb0c8}'
    + '.tmps-top{display:flex;gap:12px;align-items:center;background:linear-gradient(90deg,#2a2210,#132036);border:1px solid #6a5a2a;border-radius:12px;padding:10px 12px;margin:10px 0}.tmps-top .ic{font-size:40px}'
    + '.tmps-tip{background:#14261a;border:1px solid #2f5a3a;border-radius:10px;padding:8px 10px;font-size:13px;margin:5px 0}.tmps-btn{cursor:pointer;border:0;border-radius:9px;padding:7px 12px;font-weight:700;background:#2a3446;color:#fff;font-size:13px}'
    + '.tmps-row{display:flex;gap:10px;align-items:center;padding:8px 6px;border-bottom:1px solid #1d2a40;cursor:pointer}.tmps-row:hover{background:#141e30}.tmps-chip{display:inline-block;font-size:11px;background:#1b2a44;border-radius:999px;padding:2px 8px;margin:2px 3px 0 0;color:#cfe0f0;cursor:pointer}.tmps-chip.on{background:#6a5a1a;color:#ffe2a0}';
  function css() { if (d.getElementById('tmps-css')) return; var s = d.createElement('style'); s.id = 'tmps-css'; s.textContent = CSS; d.head.appendChild(s); }
  function bar(label, pct, val) { return '<div class="tmps-bar"><span class="l">' + label + '</span><span class="t"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></span><b>' + (val != null ? val : pct) + '</b></div>'; }

  function card(c, uid) {
    if (c.private) return '<div class="tmps-h">🔒 ' + esc(c.name) + '</div><div class="tmps-m" style="margin-top:8px">This player keeps their play style private.</div>';
    var top = c.styles[0] || {}, sec = c.styles[1] || {};
    return '<div class="tmps-h">🎭 ' + esc(c.name) + (c.self ? ' — your play style' : '') + '</div>'
      + '<div class="tmps-top"><div class="ic">' + (top.icon || '🌱') + '</div><div><b style="font-size:17px;color:#ffe2a0">' + esc(top.name || 'Still forming') + '</b>' + (sec.name && sec.score >= 20 ? ' <span class="tmps-m">with a ' + sec.icon + ' ' + esc(sec.name) + ' side</span>' : '') + '<div style="font-size:13px;margin-top:3px">' + esc(top.what || 'Play a little more and your style will show here.') + '</div></div></div>'
      + '<div class="tmps-tiles">' + [['⏱️', hm(c.playtime.total), 'total play'], ['📅', hm(c.playtime.last7), 'last 7 days'], ['🔥', c.playtime.bestStreak + ' d', 'best streak'], ['🗓️', c.playtime.activeDays30 + '/30', 'active days'], ['⌛', hm(c.playtime.avgSession), 'avg session']].map(function (t) { return '<div class="tmps-tile"><b>' + t[0] + ' ' + t[1] + '</b><span>' + t[2] + '</span></div>'; }).join('') + '</div>'
      + '<div class="tmps-sec">Play style</div>' + c.styles.slice(0, 8).map(function (x) { return bar(x.icon + ' ' + esc(x.name), x.score, x.score + '/100'); }).join('')
      + '<div class="tmps-sec">What drives ' + (c.self ? 'you' : 'them') + '</div>' + c.motives.slice(0, 6).map(function (m) { return bar(esc(m.label.split(' — ')[0]), m.score, m.score + '/100'); }).join('')
      + (c.time.length ? '<div class="tmps-sec">Where ' + (c.self ? 'your' : 'their') + ' time goes</div>' + c.time.map(function (t) { return bar(SCREEN[t.k] || esc(t.k), t.pct, hm(t.s)); }).join('') : '')
      + (c.gold.spend.length ? '<div class="tmps-sec">Where ' + (c.self ? 'your' : 'their') + ' gold goes <span class="tmps-m" style="letter-spacing:0;text-transform:none">· spent ' + fmt(c.gold.spent) + ' · earned ' + fmt(c.gold.earned) + '</span></div>' + c.gold.spend.map(function (g) { return bar(esc(g.c), g.pct, g.pct + '%'); }).join('') : '')
      + (c.summary ? '<div class="tmps-m" style="margin-top:10px;font-size:12.5px">' + esc(c.summary) + '</div>' : '')
      + (c.tips && c.tips.length ? '<div class="tmps-sec">' + (c.self ? 'Fine-tune your play' : 'What you can learn from them') + '</div>' + c.tips.map(function (t) { return '<div class="tmps-tip">💡 ' + esc(t) + '</div>'; }).join('') : '')
      + (c.self && c.schedule && c.schedule.bands ? '<div class="tmps-sec">When you play (only you see this)</div>' + c.schedule.bands.slice(0, 4).map(function (b) { return bar(esc(b.name), b.pct, b.pct + '%'); }).join('') : '')
      + (c.self ? '<label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-size:13px"><input type="checkbox" id="tmps-priv"' + (c.private ? ' checked' : '') + '> Hide my play style from other players</label><div class="tmps-m">Others never see your money, devices, trust score or play times — only styles, time split and gold split.</div>' : '');
  }
  function open(uid) {
    css(); uid = uid || me(); var old = d.getElementById('tmps'); if (old) old.remove();
    var ov = d.createElement('div'); ov.id = 'tmps'; ov.innerHTML = '<div class="bx"><div class="tmps-m">Reading the play log…</div></div>'; d.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    api().get('/players/' + encodeURIComponent(uid) + '/playstyle' + (me() ? '?userId=' + encodeURIComponent(me()) : '')).then(function (c) {
      ov.querySelector('.bx').innerHTML = '<div style="text-align:right"><button class="tmps-btn" id="tmps-x">✕</button></div>' + card(c, uid) + '<div style="margin-top:12px;text-align:right"><button class="tmps-btn" id="tmps-lb">🎭 Compare on the play-style leaderboard</button></div>';
      ov.querySelector('#tmps-x').onclick = function () { ov.remove(); };
      ov.querySelector('#tmps-lb').onclick = function () { ov.querySelector('.bx').innerHTML = '<div style="text-align:right"><button class="tmps-btn" id="tmps-x2">✕</button></div><div id="tmps-board"></div>'; ov.querySelector('#tmps-x2').onclick = function () { ov.remove(); }; board(ov.querySelector('#tmps-board')); };
      var pv = ov.querySelector('#tmps-priv'); if (pv) pv.onchange = function () { api().post('/players/stats-privacy', { userId: me(), private: pv.checked }).catch(function (e) { alert(e.message); pv.checked = !pv.checked; }); };
    }).catch(function (e) { ov.querySelector('.bx').innerHTML = '<div style="color:#f99">' + esc(e.message) + '</div>'; });
  }
  function board(el, style) {
    css(); el.innerHTML = '<div class="tmps-m">Loading play styles…</div>';
    api().get('/leaderboard/styles' + (style ? '?style=' + encodeURIComponent(style) : '')).then(function (r) {
      el.innerHTML = '<div class="tmps-h" style="font-size:16px">🎭 Play styles</div><div class="tmps-m" style="margin:4px 0 6px">How the most active players play — tap one to see their full card and learn from it.</div>'
        + '<div><span class="tmps-chip' + (!style ? ' on' : '') + '" data-st="">All</span>' + r.distribution.map(function (x) { return '<span class="tmps-chip' + (style === x.id ? ' on' : '') + '" data-st="' + x.id + '">' + x.icon + ' ' + esc(x.name) + ' · ' + x.n + '</span>'; }).join('') + '</div>'
        + (r.players.length ? r.players.map(function (x, i) { var t = x.styles[0] || {}; return '<div class="tmps-row" data-u="' + esc(x.userId) + '"><div style="width:22px;color:#9fb0c8">' + (i + 1) + '</div><div style="font-size:26px">' + (t.icon || '🌱') + '</div><div style="flex:1;min-width:0"><b>' + esc(x.name) + '</b> <span class="tmps-m">Lv ' + x.level + '</span><div style="font-size:12px;color:#cfe0f0">' + x.styles.map(function (s) { return s.icon + ' ' + esc(s.name) + ' ' + s.score; }).join(' · ') + '</div>' + (x.motive ? '<div class="tmps-m">driven by ' + esc(x.motive.label.toLowerCase()) + '</div>' : '') + '</div><div style="text-align:right;font-size:12px">⏱️ ' + hm(x.last7) + '<div class="tmps-m">last 7 days</div></div></div>'; }).join('') : '<div class="tmps-m" style="padding:12px">No cards yet — they appear as players play.</div>');
      el.querySelectorAll('[data-st]').forEach(function (c) { c.onclick = function () { board(el, c.getAttribute('data-st')); }; });
      el.querySelectorAll('[data-u]').forEach(function (rw) { rw.onclick = function () { open(rw.getAttribute('data-u')); }; });
    }).catch(function (e) { el.innerHTML = '<div style="color:#f99">' + esc(e.message) + '</div>'; });
  }
  w.TMPlayStyle = { open: open, board: board };
})(window, document);
