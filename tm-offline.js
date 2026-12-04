/* ─────────────────────────────────────────────────────────────────────────────
   tm-offline.js — keep playing when the server is slow or down.

   1. Last-known data: every successful read from the game server is cached on
      this device (IndexedDB). If a later read fails or times out, the game gets
      the cached copy instead of an error, marked as offline data.
   2. Signed public snapshot: the server publishes a signed copy of the public
      world (plots, market, prices) to the storage CDN every ~10 minutes. The
      game verifies the ECDSA signature with the public key below, so offline
      data can come from the CDN but can never be forged.
   3. Outbox: game actions that can't reach the server are saved with a unique
      idempotency key and sent automatically, in order, when it recovers. The
      server recognises the key, so an action is never applied twice.
   4. Status pill: a small banner says when you're on saved data and how many
      actions are waiting, with a "Retry now" button.
   Your balances, inventory and 3D mines already keep working locally; they sync
   through the outbox and the camp settlement once the server is healthy again.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';
  if (w.TMOffline) return;
  var PUBLIC_KEY = { kty: 'EC', crv: 'P-256', x: '1AKvzG9lHjtqv-cdKboWyBtRdCtil9u57AsZhJwfoKA', y: 'xcjcOv9PhvflLnCIzLvr_eV0_cwABZrT-e_8tJP274I' };
  var OUTBOX_KEY = 'tmOutbox', MAX_OUTBOX = 60;
  // routes that already have their own retry/dedupe, or must never be replayed later
  var NO_QUEUE = /^\/(camp\/settle|plot\/camp-report|client-error|admin\/|auth|login|register|verify|forgot|reset)/;
  var SHORT_TTL = /^\/(market2\/|buy-plot|claim|list-plot|unlist-plot|merchant\/|invest|vault\/)/;   // price-sensitive: expire after 30 min

  /* ── IndexedDB cache ── */
  var dbp = null;
  function idb() {
    if (dbp) return dbp;
    dbp = new Promise(function (res) {
      try { var r = indexedDB.open('terramine-offline', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('cache'); };
        r.onsuccess = function () { res(r.result); }; r.onerror = function () { res(null); };
      } catch (_) { res(null); }
    });
    return dbp;
  }
  function cachePut(key, data) {
    return idb().then(function (db) { if (!db) return; try { db.transaction('cache', 'readwrite').objectStore('cache').put({ at: Date.now(), data: data }, key); } catch (_) {} });
  }
  function cacheGet(key) {
    return idb().then(function (db) { if (!db) return null; return new Promise(function (res) {
      try { var q = db.transaction('cache', 'readonly').objectStore('cache').get(key); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; } catch (_) { res(null); } }); });
  }

  /* ── health ── */
  var H = { degraded: false, fails: 0, since: null, lastOk: Date.now(), probeT: null, flushing: false };
  var sender = null;            // set by the game: function(path, body, idem) → Promise(json) (raw, never queued)
  var prober = null;            // function() → Promise (resolves when the server answers)
  function ok() { H.fails = 0; H.lastOk = Date.now(); if (H.degraded) recovered(); }
  function fail() { H.fails++; if (!H.degraded && H.fails >= 1) { H.degraded = true; H.since = Date.now(); pill(); schedule(); } else pill(); }
  function schedule() { clearTimeout(H.probeT); H.probeT = setTimeout(probe, 10000); }
  function probe() {
    if (!H.degraded || !prober) return;
    prober().then(function () { recovered(); }).catch(function () { schedule(); pill(); });
  }
  function recovered() { H.degraded = false; H.fails = 0; H.lastOk = Date.now(); clearTimeout(H.probeT); pill(); flush(); try { w.cfgGame && w.cfgGame._syncPlayer && w.cfgGame._syncPlayer(); } catch (_) {} }

  /* ── outbox ── */
  function readBox() { try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]') || []; } catch (_) { return []; } }
  function writeBox(b) { try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(b.slice(-MAX_OUTBOX))); } catch (_) {} pill(); }
  function newIdem() { return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6); }
  function canQueue(path) { return !NO_QUEUE.test(path); }
  function enqueue(path, body, idem, label) {
    var b = readBox();
    if (b.some(function (x) { return x.idem === idem; })) return;
    b.push({ path: path, body: body, idem: idem, label: label || labelFor(path), at: Date.now(), ttl: SHORT_TTL.test(path) ? 30 * 60000 : 24 * 3600000 });
    writeBox(b);
  }
  function labelFor(path) {
    var p = path.replace(/^\//, '').split('?')[0];
    var map = { 'buy-plot': 'Buy plot', 'claim-with-gold': 'Claim plot', 'market2/buy-asset': 'Market purchase', 'market2/buy-plot': 'Plot purchase', 'market2/list-asset': 'Market listing',
      'market2/list-plot': 'Plot listing', 'market2/bid': 'Auction bid', 'market2/offer': 'Plot offer', 'merchant/buy': 'Merchant purchase', 'mine': 'Mining', 'pan': 'Panning', 'social/chat': 'Chat message', 'vault/deposit': 'Ship to market' };
    return map[p] || p.replace(/[\/-]/g, ' ');
  }
  function flush() {
    if (H.flushing || !sender) return;
    var b = readBox(); if (!b.length) return;
    H.flushing = true;
    var toast = function (m, t) { try { w.cfgGame && w.cfgGame._toast ? w.cfgGame._toast(m, t) : console.log(m); } catch (_) {} };
    (function next() {
      var box = readBox(); if (!box.length || H.degraded) { H.flushing = false; pill(); return; }
      var it = box[0];
      if (Date.now() - it.at > it.ttl) { box.shift(); writeBox(box); toast('⌛ "' + it.label + '" was not sent — it waited too long (prices may have changed). Please try again.', 'error'); return next(); }
      sender(it.path, it.body, it.idem).then(function (j) {
        box = readBox(); box = box.filter(function (x) { return x.idem !== it.idem; }); writeBox(box);
        toast('✅ Synced: ' + it.label + (j && j.replayed ? ' (already done)' : ''), 'success'); next();
      }).catch(function (e) {
        if (e && e._offline) { H.flushing = false; fail(); return; }          // still down — keep it for later
        if (e && (e.status === 401 || /session has expired|sign in again|authRequired/i.test(String(e.message || '')))) { H.flushing = false; pill(); return; }   // signed out: keep it quietly, it goes through after sign-in
        box = readBox(); box = box.filter(function (x) { return x.idem !== it.idem; }); writeBox(box);
        toast('⚠️ "' + it.label + '" could not be completed: ' + ((e && e.message) || 'rejected'), 'error'); next();
      });
    })();
  }

  /* ── signed snapshot ── */
  var snap = null, snapAt = 0, snapP = null, snapFailAt = 0;
  function b64d(s) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function snapshotUrl() { var c = w.RUNTIME_CONFIG || w.CFG_CONFIG || {}; var base = (c.SUPABASE_URL || c.supabaseUrl || w.SUPABASE_URL || '').replace(/\/$/, ''); return base ? base + '/storage/v1/object/public/tm-public/snapshot/latest.json' : null; }
  function verify(doc) {
    if (!doc || !doc.payload || !doc.sig || !(w.crypto && w.crypto.subtle)) return Promise.resolve(null);
    return w.crypto.subtle.importKey('jwk', PUBLIC_KEY, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
      .then(function (k) { return w.crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, b64d(doc.sig), new TextEncoder().encode(doc.payload)); })
      .then(function (good) { return good ? JSON.parse(doc.payload) : null; }).catch(function () { return null; });
  }
  function loadSnapshot(force) {
    if (snap && !force && Date.now() - snapAt < 5 * 60000) return Promise.resolve(snap);
    if (snapP) return snapP;
    var url = snapshotUrl();
    if (Date.now() - snapFailAt < 60000) url = null;            // the CDN just failed (e.g. 429) — use the device copy, retry in a minute
    snapP = (url ? fetch(url + '?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(verify).catch(function () { return null; }) : Promise.resolve(null))
      .then(function (s) {
        if (s) { snap = s; snapAt = Date.now(); cachePut('snapshot', s); return s; }
        if (url) snapFailAt = Date.now();
        return cacheGet('snapshot').then(function (c) { if (c && c.data) { snap = c.data; snapAt = Date.now(); } return snap; });   // last verified copy on this device
      }).then(function (s) { snapP = null; return s; });
    return snapP;
  }
  function fromSnapshot(path, s) {
    if (!s) return null;
    var q = {}; try { new URL('http://x' + path).searchParams.forEach(function (v, k) { q[k] = v; }); } catch (_) {}
    var p = path.split('?')[0];
    var meta = { _offline: true, _asOf: s.at, _source: 'signed snapshot' };
    if (p === '/market2') return Object.assign({ ok: true, plots: [], assets: [], auctions: [], catalog: [], recent: [], myOffers: [], incomingOffers: [], vault: [], myPlots: [], notifications: [], balances: null, rules: { feePct: 2.5, assetBand: [0.5, 2.5], plotBand: [0.5, 5], goldPerTm: 1 } }, s.market2 || {}, meta);
    if (p === '/market2/history') {
      var ch = (s.charts || {})[q.item];
      return ch ? Object.assign({ ok: true, item: q.item, days: 30, fairTm: ch.fairTm, series: ch.series || [] }, meta) : null;
    }
    if (p === '/market') return Object.assign({ ok: true, listings: (s.market && s.market.listings) || [] }, meta);
    if (p === '/economy/public') return Object.assign({ ok: true }, s.economy || {}, meta);
    if (p === '/world-plots') {
      var lat = Number(q.lat), lng = Number(q.lng), rad = Number(q.radius) || 0.05;
      var plots = (s.plots || []).filter(function (x) { return isFinite(lat) ? Math.abs(x.lat - lat) <= rad * 1.5 && Math.abs(x.lng - lng) <= rad * 1.5 : true; });
      return Object.assign({ ok: true, plots: plots }, meta);
    }
    return null;
  }
  /** Data to use when a GET failed: the device cache first, else the signed snapshot. */
  function fallback(path) {
    return cacheGet('GET ' + path).then(function (c) {
      if (c && c.data) return Object.assign({}, c.data, { _offline: true, _asOf: new Date(c.at).toISOString(), _source: 'saved on this device' });
      return loadSnapshot(false).then(function (s) { return fromSnapshot(path, s); });
    });
  }

  /* ── server status: a small dot on the ☰ MORE button + a line in the drawer ──
     A short label appears next to the dot when the state changes, then fades. */
  var lastShown = null, labelT = null;
  function statusInfo() {
    var n = readBox().length;
    if (H.degraded) return { k: 'slow', color: '#ffb340', short: 'Server slow', long: '📶 Server is slow — playing on saved data' + (snap ? ' from ' + new Date(snap.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '') + (n ? ' · ' + n + ' action' + (n > 1 ? 's' : '') + ' waiting to sync' : '') };
    if (n) return { k: 'sync', color: '#5ab0ff', short: 'Syncing ' + n, long: '🔄 Sending ' + n + ' saved action' + (n > 1 ? 's' : '') + '…' };
    return { k: 'ok', color: '#3ddc84', short: 'Online', long: '🟢 Connected to the game server' };
  }
  function css() {
    if (document.getElementById('tm-srv-css')) return;
    var st = document.createElement('style'); st.id = 'tm-srv-css';
    st.textContent = '.tm-srv-dot{display:inline-block;width:9px;height:9px;border-radius:50%;box-shadow:0 0 0 2px rgba(0,0,0,.45),0 0 8px currentColor;vertical-align:middle;}'
      + '#tm-drawer-handle .tm-srv-dot{position:absolute;top:5px;left:5px;}'
      + '#tm-srv-float{position:fixed;top:calc(8px + env(safe-area-inset-top));right:10px;z-index:2147483000;display:flex;align-items:center;gap:6px;pointer-events:none;}'
      + '.tm-srv-lbl{font:700 11px system-ui;color:#fff;background:rgba(10,10,14,.82);border-radius:999px;padding:3px 8px;transition:opacity .6s;white-space:nowrap;}'
      + '#tm-srv-row{display:flex;align-items:center;gap:8px;padding:8px 14px;border-bottom:1px solid rgba(255,255,255,.08);font:600 12px system-ui;color:#e9dcc0;}'
      + '#tm-srv-row button{margin-left:auto;border:0;border-radius:999px;padding:4px 10px;background:#c8a84b;color:#1a1200;font-weight:800;cursor:pointer;}';
    document.head.appendChild(st);
  }
  function pill() {
    css(); var si = statusInfo();
    // 1) dot on the MORE handle (or a tiny floating dot when the handle is hidden, e.g. inside a 3D mine)
    var handle = document.getElementById('tm-drawer-handle'), handleShown = handle && handle.offsetParent !== null;
    var dot = document.getElementById('tm-srv-dot');
    if (handleShown) { if (!dot || dot.parentNode !== handle) { if (dot) dot.remove(); dot = document.createElement('span'); dot.id = 'tm-srv-dot'; dot.className = 'tm-srv-dot'; handle.style.position = handle.style.position || 'fixed'; handle.appendChild(dot); } }
    var fl = document.getElementById('tm-srv-float');
    if (!handleShown && si.k !== 'ok') {
      if (!fl) { fl = document.createElement('div'); fl.id = 'tm-srv-float'; fl.innerHTML = '<span class="tm-srv-lbl"></span><span class="tm-srv-dot"></span>'; document.body.appendChild(fl); }
      fl.querySelector('.tm-srv-dot').style.background = si.color; fl.querySelector('.tm-srv-dot').style.color = si.color;
    } else if (fl && si.k === 'ok') fl.remove();
    if (dot) { dot.style.background = si.color; dot.style.color = si.color; dot.title = si.long; }
    // 2) status line in the drawer under "Explore"
    var drawer = document.getElementById('tm-drawer');
    if (drawer) {
      var row = document.getElementById('tm-srv-row');
      if (!row) { row = document.createElement('div'); row.id = 'tm-srv-row'; var head = drawer.querySelector('.tm-dr-head'); if (head && head.parentNode) head.parentNode.insertBefore(row, head.nextSibling); else drawer.insertBefore(row, drawer.firstChild); }
      row.innerHTML = '<span class="tm-srv-dot" style="background:' + si.color + ';color:' + si.color + '"></span><span>' + si.long + '</span>' + (si.k !== 'ok' ? '<button type="button">Retry</button>' : '');
      var rb = row.querySelector('button'); if (rb) rb.onclick = function () { if (H.degraded) probe(); else flush(); };
    }
    // 3) short label when the state changes, fading after a few seconds
    if (si.k !== lastShown) {
      var host = handleShown ? handle : fl;
      if (host && !(si.k === 'ok' && lastShown === null)) {
        var lbl = host.querySelector('.tm-srv-lbl');
        if (!lbl) { lbl = document.createElement('span'); lbl.className = 'tm-srv-lbl'; if (handleShown) { lbl.style.cssText = 'position:absolute;right:100%;top:50%;transform:translateY(-50%);margin-right:6px;'; handle.appendChild(lbl); } }
        lbl.textContent = si.short; lbl.style.opacity = '1';
        clearTimeout(labelT); labelT = setTimeout(function () { lbl.style.opacity = '0'; }, 4000);
      }
      lastShown = si.k;
    }
  }
  // keep the dot attached when the drawer/handle are (re)built
  setInterval(function () { try { pill(); } catch (_) {} }, 5000);

  w.TMOffline = {
    ok: ok, fail: fail, isDegraded: function () { return H.degraded; },
    cachePut: cachePut, cacheGet: cacheGet, fallback: fallback, loadSnapshot: loadSnapshot, verify: verify,
    newIdem: newIdem, canQueue: canQueue, enqueue: enqueue, flush: flush, outbox: readBox,
    setSender: function (fn) { sender = fn; }, setProber: function (fn) { prober = fn; },
  };
  // warm the verified snapshot so it's there if the server goes down later; flush leftovers from last time
  setTimeout(function () { loadSnapshot(false); if (readBox().length) { pill(); setTimeout(flush, 4000); } }, 3000);
  w.addEventListener('online', function () { if (H.degraded) probe(); else flush(); });
})(window);
