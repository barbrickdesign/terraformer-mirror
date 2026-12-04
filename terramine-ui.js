/* ─────────────────────────────────────────────────────────────────────────────
   TerraFormer.Online — UI layer
   • Splash screen (logo + "Earn real money in the virtual mining world")
   • Energy coin artwork everywhere a ⚡ appears (HUD, panels, toasts, 3D HUD)
   • Compact HUD with the TerraMine logo
   • Side drawer ("More") holding Travel, Drones, Social, Rankings, Energy wallet,
     map views, prospecting layers, legend, pins and field notes — so the
     bottom bar only needs Map · Mine · Market · Profile.
   Safe on any page: every feature checks for the elements it needs.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  var BRAND = 'images/brand/';
  var COIN_SRC = BRAND + 'energy-coin-64.webp';
  var LOGO_SRC = BRAND + 'terramine-logo-480.webp';

  /* ── Error reporter → Admin › Agents & Health › Error Log ───────────────
     Uncaught errors and rejected promises in players' browsers are sent
     (deduplicated, max 5 per page load) so bugs show up before anyone
     reports them. No personal data beyond the game user id. */
  (function () {
    var sent = {}, count = 0;
    function report(message, stack) {
      try {
        message = String(message || '').slice(0, 500);
        if (!message || count >= 5 || sent[message]) return;
        if (/ResizeObserver loop|Script error\.?$|extension:\/\/|Non-Error promise rejection|Failed to fetch|NetworkError|Load failed|AbortError|User rejected/i.test(message + ' ' + (stack || ''))) return;
        sent[message] = 1; count++;
        var rc = w.RUNTIME_CONFIG || {};
        var api = rc.GAME_API || ((rc.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api');
        if (!api || api.indexOf('http') !== 0) return;
        var uid = null; try { var _pl = w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); uid = (_pl && _pl.userId) || (w.CFGGame && w.CFGGame.userId) || w.cfgUserId || null; } catch (_) {}
        fetch(api + '/client-error', {
          method: 'POST', keepalive: true,
          headers: { 'content-type': 'application/json', apikey: rc.SUPABASE_ANON_KEY || '' },
          body: JSON.stringify({ message: message, stack: String(stack || '').slice(0, 2000), page: location.pathname + location.hash.slice(0, 40), build: w.CFG_BUILD || '', reporter: uid }),
        }).catch(function () {});
      } catch (_) {}
    }
    w.addEventListener('error', function (e) {
      if (!e || (!e.message && !e.error)) return;   // resource load errors (img/script 404) carry no message
      report(e.message || (e.error && e.error.message), (e.error && e.error.stack) || (e.filename + ':' + e.lineno + ':' + e.colno));
    });
    w.addEventListener('unhandledrejection', function (e) {
      var r = e && e.reason;
      report('Unhandled promise: ' + ((r && r.message) || r), r && r.stack);
    });
    w.TMReportError = report;
  })();

  /* ── Splash ─────────────────────────────────────────────────────────── */
  var splashShownAt = Date.now();
  var SPLASH_MIN_MS = 1600;
  function hideSplash() {
    var s = d.getElementById('cfg-auth-wall');
    if (!s) return;
    var wait = Math.max(0, SPLASH_MIN_MS - (Date.now() - splashShownAt));
    setTimeout(function () {
      s.classList.add('tm-hide');
      setTimeout(function () { try { s.remove(); } catch (_) {} }, 700);
    }, wait);
  }
  // Safety net: never leave the splash up if the engine fails to boot.
  setTimeout(hideSplash, 12000);

  /* ── Energy coin artwork ─────────────────────────────────────────────────── */
  var COIN_CHARS = /⚡/;   // ⚡
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, OPTION: 1, SELECT: 1, TITLE: 1 };
  function coinImg() {
    var i = d.createElement('img');
    i.className = 'tm-coin'; i.src = COIN_SRC; i.alt = 'Energy'; i.draggable = false; i.decoding = 'async';
    return i;
  }
  function swapTextNode(t) {
    var s = t.nodeValue;
    if (!s || !COIN_CHARS.test(s)) return;
    var p = t.parentNode;
    if (!p || SKIP[p.nodeName]) return;
    if (p.closest && p.closest('[data-tm-no-coin]')) return;
    var parts = s.split('⚡');
    var frag = d.createDocumentFragment();
    parts.forEach(function (part, i) {
      if (part) frag.appendChild(d.createTextNode(part));
      if (i < parts.length - 1) frag.appendChild(coinImg());
    });
    p.replaceChild(frag, t);
  }
  function swapIn(root) {
    if (!root) return;
    if (root.nodeType === 3) { swapTextNode(root); return; }
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    var walker = d.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var list = [], n;
    while ((n = walker.nextNode())) if (COIN_CHARS.test(n.nodeValue || '')) list.push(n);
    list.forEach(swapTextNode);
  }
  function watchCoins() {
    swapIn(d.body);
    var pending = [], scheduled = false;
    var mo = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.type === 'characterData') pending.push(m.target);
        else m.addedNodes.forEach(function (x) { pending.push(x); });
      });
      if (!scheduled) {
        scheduled = true;
        (w.requestAnimationFrame || setTimeout)(function () {
          scheduled = false;
          var batch = pending.splice(0, pending.length);
          batch.forEach(swapIn);
        });
      }
    });
    mo.observe(d.body, { childList: true, subtree: true, characterData: true });
  }

  /* ── Helpers into the game engine ────────────────────────────────────── */
  function game() { return w.cfgGame || null; }
  function show(panel) { var g = game(); if (g && g._showPanel) { closeDrawer(); g._showPanel(panel); } }
  function isAdmin() {
    try {
      var p = game() && game().getPlayer && game().getPlayer();
      return !!(p && p.isAdmin === true);   // set by the server
    } catch (_) { return false; }
  }

  /* ── HUD logo ────────────────────────────────────────────────────────── */
  function brandHud() {
    var logo = d.querySelector('#cfg-hud .cfg-logo');
    if (logo && !logo.querySelector('img')) {
      logo.innerHTML = '<img src="' + LOGO_SRC + '" alt="TerraFormer.Online">';
      logo.title = 'TerraFormer.Online';
      logo.style.cursor = 'pointer';
      logo.onclick = function () { var g = game(); if (g && g._hidePanel) g._hidePanel(); };
    }
    var hud = d.getElementById('cfg-hud');
    if (hud && !hud.querySelector('.tm-hud-spacer')) {
      // keep chips left-aligned and let the Energy chip sit at the right edge
      var sp = d.createElement('div'); sp.className = 'tm-hud-spacer';
      var flex = hud.querySelector('div[style*="flex:1"]');
      if (flex) flex.remove();
      hud.appendChild(sp);
    }
    var town = d.getElementById('cfg-town-chip');
    if (hud && town && town.previousElementSibling !== hud.querySelector('.tm-hud-spacer')) {
      hud.appendChild(town);  // Energy balance chip always last (right edge)
    }
  }

  /* ── Side drawer ─────────────────────────────────────────────────────── */
  var drawer, overlay, handle;
  function openDrawer() {
    if (!drawer) return;
    refreshDrawer();
    drawer.classList.add('open'); overlay.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
  }
  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove('open'); overlay.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
  }
  function sec(id, title, open) {
    var s = d.createElement('details');
    s.className = 'tm-dr-sec'; s.id = id; if (open) s.open = true;
    s.innerHTML = '<summary>' + title + '</summary><div class="tm-dr-sec-body"></div>';
    return s;
  }
  function moveInto(target, el) { if (el && target && el.parentNode !== target) { el.classList.add('tm-in-drawer'); target.appendChild(el); } }

  function buildDrawer() {
    if (d.getElementById('tm-drawer') || !d.getElementById('cfg-nav')) return;
    handle = d.createElement('button');
    handle.id = 'tm-drawer-handle'; handle.type = 'button'; handle.setAttribute('aria-label', 'Open menu');
    handle.innerHTML = '<span class="tm-ham">&#9776;</span><span>MORE</span>';
    handle.onclick = openDrawer;

    overlay = d.createElement('div'); overlay.id = 'tm-drawer-ov'; overlay.onclick = closeDrawer;

    drawer = d.createElement('aside'); drawer.id = 'tm-drawer'; drawer.setAttribute('aria-hidden', 'true');
    drawer.innerHTML =
      '<div class="tm-dr-head"><img src="' + LOGO_SRC + '" alt=""><div class="tm-dr-title">Explore</div>' +
      '<button class="tm-dr-close" type="button" aria-label="Close">&#x2715;</button></div>' +
      '<div class="tm-dr-body">' +
        '<div class="tm-dr-grid" id="tm-dr-grid"></div>' +
      '</div>';
    d.body.appendChild(overlay); d.body.appendChild(drawer); d.body.appendChild(handle);
    drawer.querySelector('.tm-dr-close').onclick = closeDrawer;
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

    var grid = drawer.querySelector('#tm-dr-grid');
    var items = [
      ['🧭', 'Travel', function () { show('travel'); }],
      ['🛸', 'Drones', function () { show('drones'); }],
      ['💬', 'Social', function () { show('social'); }],
      ['🏆', 'Rankings', function () { show('rankings'); }],
      ['<img src="' + COIN_SRC + '" alt="">', 'Energy Wallet', function () { show('okk'); }],
      ['🤖', 'Gem Bot & Factory', function () { closeDrawer(); if (w.TMGemBot) w.TMGemBot.open(); }],
      ['🐞', 'Report a bug', function () { closeDrawer(); if (w.TMBugs) w.TMBugs.open(); }],
      ['✉️', 'Messages', function () { closeDrawer(); if (w.TMChat && w.TMChat.inbox) w.TMChat.inbox(); }],
      ['🎬', 'Video Tutorials', function () { closeDrawer(); if (w.TMVideos) w.TMVideos.open(); }],
      ['📅', 'Daily report & idle clock', function () { if (w.TMCheckin) w.TMCheckin.open(); }],
      ['💰', 'Gold ledger (profit & loss)', function () { if (w.TMGoldLedger) w.TMGoldLedger.open(); }],
      ['⚡', 'Energy ledger (profit & loss)', function () { if (w.TMLedgerView) w.TMLedgerView.open('tm'); }],
      ['🤝', 'Trade offers', function () { if (w.TMTrade) w.TMTrade.inbox(); }],
      ['📜', 'Tokenomics (Energy coin)', function () { window.open('./tokenomics.html', '_blank'); }],
      ['📈', 'Investments', function () { show('investments'); }],
      ['💎', 'Specimens', function () { show('specimens'); }],
      ['🏠', 'Home Base', function () { var g = game(); closeDrawer(); if (g && g._goHomeBase) g._goHomeBase(); }],
      ['📍', 'My Location', function () { var g = game(); closeDrawer(); if (g && g._locatePlayer) g._locatePlayer(); }]
    ];
    items.forEach(function (it) {
      var b = d.createElement('button'); b.type = 'button'; b.className = 'tm-dr-btn';
      b.innerHTML = '<span class="i">' + it[0] + '</span><span>' + it[1] + '</span>';
      b.onclick = it[2]; grid.appendChild(b);
    });

    var body = drawer.querySelector('.tm-dr-body');
    var sViews = sec('tm-sec-views', '🗺️ Map views', true);
    var sLayers = sec('tm-sec-layers', '⛰️ Prospecting layers', false);
    var sLegend = sec('tm-sec-legend', '🎨 Map legend', false);
    var sPins = sec('tm-sec-pins', '📌 Map pins', false);
    var sNotes = sec('tm-sec-notes', 'ℹ️ Field notes', false);
    [sViews, sLayers, sLegend, sPins, sNotes].forEach(function (s) { body.appendChild(s); });
    (function () {   // 🪙 coin-flow animation toggle (Ryan 2026-10-13: lives here instead of floating on the map)
      var row = d.createElement('label'); row.style.cssText = 'display:flex;gap:10px;align-items:flex-start;padding:10px 4px 4px;cursor:pointer;font-size:13px;color:#dfe6f5;';
      row.innerHTML = '<input type="checkbox" id="tm-coinflow-toggle" style="margin-top:2px;width:18px;height:18px;flex-shrink:0"><span><b>🪙 Coin flow animation</b><br><span style="color:#8a9bc4;font-size:12px">Coins fly from your earning plots on the map into your 💰 gold and ⚡ Energy balances whenever they pay out.</span></span>';
      var cb = row.querySelector('input'); cb.checked = !w.TMCoinFlow || w.TMCoinFlow.isOn();
      cb.onchange = function () { if (w.TMCoinFlow) w.TMCoinFlow.set(cb.checked); };
      var sb = sViews.querySelector('.tm-dr-sec-body') || sViews; sb.appendChild(row);
    })();

    var foot = d.createElement('div'); foot.className = 'tm-dr-foot'; foot.id = 'tm-dr-foot';
    body.appendChild(foot);

    relocateMapChrome();
  }

  function relocateMapChrome() {
    if (!drawer) return;
    var b = function (id) { return drawer.querySelector('#' + id + ' .tm-dr-sec-body'); };
    moveInto(b('tm-sec-views'), d.querySelector('.view-switcher'));
    moveInto(b('tm-sec-pins'), d.getElementById('pinToolbar'));
    moveInto(b('tm-sec-legend'), d.querySelector('.cfg-map-legend'));
    moveInto(b('tm-sec-legend'), d.getElementById('legend'));
    moveInto(b('tm-sec-notes'), d.getElementById('infoPanel'));
    var lc = w.tmLayersControl && w.tmLayersControl.getContainer ? w.tmLayersControl.getContainer() : d.querySelector('.leaflet-control-layers');
    if (lc) {
      moveInto(b('tm-sec-layers'), lc);
      try { if (w.tmLayersControl && w.tmLayersControl.expand) w.tmLayersControl.expand(); } catch (_) {}
    }
    // view buttons should close the drawer so the map is visible
    var vs = drawer.querySelector('.view-switcher');
    if (vs && !vs._tmWired) {
      vs._tmWired = true;
      vs.addEventListener('click', function (e) {
        var t = e.target.closest('button,a'); if (!t) return;
        if (t.id === 'mindatToggleBtn') { setTimeout(closeDrawer, 50); return; }
        if (t.tagName === 'BUTTON') setTimeout(closeDrawer, 120);
      });
    }
  }

  function refreshDrawer() {
    relocateMapChrome();
    var foot = d.getElementById('tm-dr-foot'); if (!foot) return;
    var html = '';
    if (isAdmin()) html += '<a href="admin.html" target="_blank" rel="noopener">🛡️ Admin</a>';
    html += '<a class="tm-gev-link" href="godseye.html">🛰️ God\'s Eye View (real Earth)</a>';
    html += '<a href="globe.html">🌍 Mineral Globe</a>';
    html += '<div class="tm-dr-build">Build ' + String(w.CFG_BUILD || 'dev').replace(/[<>&]/g, '') + '</div>';
    var p = game() && game().getPlayer && game().getPlayer();
    if (p) html = '<div id="tm-dr-ref" style="margin:0 0 8px;padding:9px 10px;border-radius:10px;border:1px solid rgba(124,255,155,.4);background:rgba(124,255,155,.08);font-size:12px;">'
      + '<div style="font-weight:800;color:#bff5cf;">🤝 Invite &amp; earn gold</div><div id="tm-dr-ref-link" style="font:600 11px monospace;color:#fff;word-break:break-all;margin:3px 0 6px;">…</div>'
      + '<div style="display:flex;gap:6px;"><button type="button" id="tm-dr-ref-copy" style="flex:1">🔗 Copy link</button>'
      + (navigator.share ? '<button type="button" id="tm-dr-ref-share" style="flex:1">📤 Share</button>' : '')
      + '<button type="button" id="tm-dr-ref-more" style="flex:1">Details</button></div></div>' + html;
    if (p) html += '<button type="button" id="tm-dr-logout">↩ Sign out</button>';
    foot.innerHTML = html;
    var g0 = game();
    if (p && g0 && g0._getRefInfo) {
      g0._getRefInfo().then(function (r) { var e = d.getElementById('tm-dr-ref-link'); if (e) e.textContent = r.link; }).catch(function () {});
      var bc = d.getElementById('tm-dr-ref-copy'); if (bc) bc.onclick = function () { g0._copyRefLink(); };
      var bs = d.getElementById('tm-dr-ref-share'); if (bs) bs.onclick = function () { g0._shareRefLink(); };
      var bm = d.getElementById('tm-dr-ref-more'); if (bm) bm.onclick = function () { closeDrawer(); g0._showPanel('profile'); setTimeout(function () { var e = d.getElementById('cfg-referral'); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 900); };
    }
    var lo = d.getElementById('tm-dr-logout');
    if (lo) lo.onclick = function () { closeDrawer(); var g = game(); if (g && g._logout) g._logout(); };
  }

  /* ── Login modal logo ────────────────────────────────────────────────── */
  function brandLogin() {
    var t = d.getElementById('cfg-auth-title');
    if (t && !t.querySelector('img')) {
      t.innerHTML = '<img class="tm-login-logo" src="' + LOGO_SRC + '" alt="TerraFormer.Online">';
    }
    // Mobile browser without an injected wallet: real <a href> deep links
    // (iOS only hands https links to an installed app on a genuine tap).
    var box = d.getElementById('cfg-wallet-login-box');
    if (box && !box.querySelector('.tm-wallet-links') && w.TMWallet && w.TMWallet.isMobile() && !w.TMWallet.hasProvider()) {
      var dl = w.TMWallet.deepLinks();
      var links = d.createElement('div'); links.className = 'tm-wallet-links'; links.style.margin = '8px 0';
      links.innerHTML = '<a class="phantom" href="' + dl.phantom + '">Open in Phantom</a><a class="solflare" href="' + dl.solflare + '">Open in Solflare</a>';
      var ob = d.getElementById('cfg-wallet-open-phantom');
      if (ob) ob.style.display = 'none';
      var note = d.getElementById('cfg-wallet-open-phantom-note'); if (note) note.style.display = 'none';
      var connectBtn = d.getElementById('cfg-wallet-connect-login');
      box.insertBefore(links, connectBtn ? connectBtn : box.firstChild);
    }
    var sub = d.getElementById('cfg-auth-sub');
    if (sub && !sub._tm) { sub._tm = 1; sub.textContent = 'Earn real money in the virtual mining world'; sub.style.color = '#ffd86b'; sub.style.fontWeight = '700'; }
  }

  /* ── Boot ────────────────────────────────────────────────────────────── */
  function tick() {
    brandHud(); buildDrawer(); brandLogin();
  }
  function boot() {
    watchCoins();
    tick();
    // The engine builds HUD/nav/login asynchronously — keep branding in sync.
    var n = 0, iv = setInterval(function () { tick(); if (++n > 40) clearInterval(iv); }, 500);
    setInterval(brandHud, 5000);
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();

  w.TMUI = { hideSplash: hideSplash, openDrawer: openDrawer, closeDrawer: closeDrawer, coinImgHtml: function (cls) {
    return '<img class="tm-coin' + (cls ? ' ' + cls : '') + '" src="' + COIN_SRC + '" alt="Energy">'; } };
})(window, document);
