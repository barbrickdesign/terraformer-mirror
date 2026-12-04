/* ─────────────────────────────────────────────────────────────────────────────
   tm-session.js — one active device per account.

   • Every browser gets a device id (localStorage 'tmDeviceId').
   • On sign-in the device claims the account (RPC tm_session_claim).
   • If another device is playing, that device gets a 5-second countdown:
     it saves the game and signs out, unless the player taps
     "Don't log me out" — then this sign-in is refused (for 10 minutes).
   • If the other device is gone or never answers, this one takes over.
   • The active device heartbeats every 2 s (tm_session_poll). If it finds it
     has been replaced, it saves and shows a "signed in elsewhere" screen.
   Pages can listen for the 'tm-save-now' event to flush state before sign-out.
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  if (window.TMSession) return;
  var POLL_MS = 12000, WAIT_POLL_MS = 4000, COUNTDOWN = 5;   // light on the database: one tiny call per player every 12 s
  // A stable id for this browser. Safari (private mode, ITP, Lockdown) can refuse localStorage —
  // a new random id on every page load made the phone look like a *different* iPhone after each
  // reload and kicked itself out in a loop. Fall back to a cookie, then sessionStorage.
  var deviceId = (function () {
    var d = null;
    try { d = localStorage.getItem('tmDeviceId'); } catch (_) {}
    if (!d) { try { var m = /(?:^|; )tmDeviceId=([^;]+)/.exec(document.cookie); if (m) d = decodeURIComponent(m[1]); } catch (_) {} }
    if (!d) { try { d = sessionStorage.getItem('tmDeviceId'); } catch (_) {} }
    if (!d) d = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem('tmDeviceId', d); } catch (_) {}
    try { sessionStorage.setItem('tmDeviceId', d); } catch (_) {}
    try { document.cookie = 'tmDeviceId=' + encodeURIComponent(d) + '; max-age=31536000; path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (_) {}
    return d;
  })();
  function deviceLabel() {
    var ua = navigator.userAgent || '', os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows PC' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Device';
    var br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    return os + ' · ' + br;
  }
  var sb = null, state = 'idle', timer = null, modal = null, countdownT = null, handlingRequestAt = null;

  function rpc(name, args) {
    return sb.rpc(name, args).then(function (r) { if (r.error) throw r.error; return r.data || {}; });
  }
  function saveEverything() {
    try { window.dispatchEvent(new CustomEvent('tm-save-now')); } catch (_) {}
    try { if (window.CaveMine && window.CaveMine.autoSave) window.CaveMine.autoSave(); } catch (_) {}
    try { if (window.CFGMine3D && window.CFGMine3D.persist) window.CFGMine3D.persist(); } catch (_) {}
    try { if (window.cfgGame && window.cfgGame._saveNow) window.cfgGame._saveNow(); } catch (_) {}
  }

  /* ── UI ── */
  var CSS = '#tm-sess{position:fixed;inset:0;z-index:2147483600;background:rgba(5,6,10,.86);display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:18px;box-sizing:border-box;}'
    + '#tm-sess .c{max-width:400px;width:100%;background:linear-gradient(180deg,#1b1610,#0f0c08);border:1px solid rgba(255,210,120,.45);border-radius:16px;padding:22px 20px;color:#eadcc0;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.6);}'
    + '#tm-sess h3{margin:0 0 8px;color:#ffd86b;font-size:18px;}#tm-sess p{margin:6px 0;font-size:14px;line-height:1.45;}'
    + '#tm-sess .n{font-size:44px;font-weight:900;color:#ffd86b;margin:8px 0;}'
    + '#tm-sess button{display:block;width:100%;margin-top:10px;border:0;border-radius:10px;padding:12px;font-weight:800;font-size:15px;cursor:pointer;}'
    + '#tm-sess .keep{background:#2f9e5a;color:#fff;}#tm-sess .go{background:#3a3226;color:#eadcc0;}#tm-sess .sm{font-size:12px;color:#a8977a;}';
  function show(html) {
    hide();
    if (!document.getElementById('tm-sess-css')) { var st = document.createElement('style'); st.id = 'tm-sess-css'; st.textContent = CSS; document.head.appendChild(st); }
    modal = document.createElement('div'); modal.id = 'tm-sess'; modal.innerHTML = '<div class="c">' + html + '</div>';
    (document.body || document.documentElement).appendChild(modal); return modal;
  }
  function hide() { if (countdownT) { clearInterval(countdownT); countdownT = null; } if (modal) { modal.remove(); modal = null; } }
  function esc(s) { return String(s || 'another device').replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

  /* ── this device is being replaced ── */
  function onRequest(req) {
    if (handlingRequestAt === req.at) return; handlingRequestAt = req.at;
    var left = Math.max(1, Math.min(COUNTDOWN, req.seconds_left == null ? COUNTDOWN : req.seconds_left));
    var m = show('<h3>🔐 New sign-in detected</h3><p>Your account was just signed in on <b>' + esc(req.label) + '</b>.</p>'
      + '<p>This device will save your game and sign out in</p><div class="n" id="tm-sess-n">' + left + '</div>'
      + '<button class="keep" id="tm-sess-keep">🛡️ Don\'t log me out</button><button class="go" id="tm-sess-go">Sign out now</button>'
      + '<p class="sm">If that wasn\'t you, tap “Don\'t log me out” and change your password.</p>');
    m.querySelector('#tm-sess-keep').onclick = function () {
      rpc('tm_session_respond', { p_device: deviceId, p_allow: false }).catch(function () {});
      hide(); toast('🛡️ Sign-in on ' + (req.label || 'the other device') + ' was blocked. Consider changing your password.');
    };
    m.querySelector('#tm-sess-go').onclick = function () { handOver(); };
    countdownT = setInterval(function () { left -= 1; var n = document.getElementById('tm-sess-n'); if (n) n.textContent = Math.max(0, left); if (left <= 0) { clearInterval(countdownT); countdownT = null; handOver(); } }, 1000);
  }
  // Save locally, push every changed camp save to the cloud (wait up to 5 s), THEN hand over —
  // so the other device opens exactly where this one stopped.
  function cloudFlush() {
    var p = (window.TMCloud && window.TMCloud.flush) ? window.TMCloud.flush() : Promise.resolve();
    return Promise.race([p, new Promise(function (r) { setTimeout(r, 5000); })]);
  }
  function handOver() {
    if (state === 'out') return;
    saveEverything();
    setTimeout(function () {
      cloudFlush().then(function () {
        rpc('tm_session_respond', { p_device: deviceId, p_allow: true }).catch(function () {}).then(signedOutHere);
      });
    }, 500);
  }
  function signedOutHere(other) {
    state = 'out'; stop();
    try { sb.auth.signOut({ scope: 'local' }); } catch (_) {}
    var m = show('<h3>📱 Playing on another device</h3><p>Your game was saved and this device was signed out' + (other ? ' because your account is now active on <b>' + esc(other) + '</b>' : '') + '.</p>'
      + '<button class="keep" id="tm-sess-back">Sign in on this device</button>');
    m.querySelector('#tm-sess-back').onclick = function () { try { sessionStorage.setItem('tm_sess_takeover', '1'); } catch (_) {} location.reload(); };
  }
  function toast(t) {
    var d = document.createElement('div'); d.textContent = t;
    d.style.cssText = 'position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:2147483601;background:rgba(10,10,14,.92);color:#ffd86b;border:1px solid rgba(255,216,107,.5);padding:10px 16px;border-radius:12px;font:600 13px system-ui;max-width:90%;text-align:center;';
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 6000);
  }

  /* ── this device is waiting to take over ── */
  function waiting(other) {
    if (state !== 'waiting') {
      show('<h3>⏳ Switching devices…</h3><p>Your account is active on <b>' + esc(other) + '</b>.</p><p>That device gets a 5-second countdown to save and sign out — you\'ll be in within about half a minute.</p><p class="sm">Waiting for the other device…</p>');
    }
    state = 'waiting'; schedule(WAIT_POLL_MS);
  }
  function denied(other) {
    state = 'denied'; stop();
    var m = show('<h3>🛡️ Sign-in blocked</h3><p>The player on <b>' + esc(other) + '</b> chose to stay signed in, so this sign-in was refused.</p><p class="sm">You can try again in 10 minutes. If you don\'t recognise this, change your password.</p>'
      + '<button class="go" id="tm-sess-out">Sign out</button>');
    m.querySelector('#tm-sess-out').onclick = function () { try { sb.auth.signOut({ scope: 'local' }); } catch (_) {} location.reload(); };
  }

  function handle(r) {
    if (!r || state === 'out') return;
    if (r.status === 'active') {
      var wasWaiting = state === 'waiting'; state = 'active';
      if (wasWaiting) {   // we're in: reload the player's saved state WITHOUT reloading the page
        hide(); toast('✅ You\'re now playing on this device.');
        try { if (window.cfgGame && window.cfgGame._syncPlayer) window.cfgGame._syncPlayer(); } catch (_) {}
        try { window.dispatchEvent(new CustomEvent('tm-session-active')); } catch (_) {}
      }
      if (r.request) onRequest(r.request);
      else if (modal && !countdownT) { /* keep other messages */ }
      schedule(POLL_MS);
    } else if (r.status === 'pending') waiting(r.other);
    else if (r.status === 'denied') denied(r.other);
    else if (r.status === 'kicked') {
      if (state === 'active') { saveEverything(); cloudFlush().then(function () { signedOutHere(r.other); }); }
      else { state = 'idle'; start(); }                    // we never were the active device — ask to take over instead
    }
    else schedule(POLL_MS * 3);
  }
  function schedule(ms) { stop(); timer = setTimeout(tick, ms); }
  function stop() { if (timer) { clearTimeout(timer); timer = null; } }
  function tick() { rpc('tm_session_poll', { p_device: deviceId }).then(handle).catch(function () { schedule(POLL_MS * 2); }); }
  function start() {
    if (state === 'active' || state === 'waiting' || state === 'out') return;
    rpc('tm_session_claim', { p_device: deviceId, p_label: deviceLabel() }).then(handle).catch(function (e) { console.warn('[TMSession] claim failed', e && e.message); schedule(POLL_MS * 3); });
  }

  function boot() {
    sb = window.__cfgSupabase; if (!sb) { setTimeout(boot, 400); return; }
    sb.auth.getSession().then(function (r) { if (r && r.data && r.data.session) start(); }).catch(function () {});
    try {
      sb.auth.onAuthStateChange(function (evt, session) {
        if (evt === 'SIGNED_IN' && session && state === 'idle') start();
        if (evt === 'SIGNED_OUT' && state !== 'out') { stop(); state = 'idle'; }
      });
    } catch (_) {}
    // flush state when the tab is closed so the next device starts from the latest save
    window.addEventListener('pagehide', function () { if (state === 'active') saveEverything(); });
  }
  /* ── idle timeout: 20 minutes without any interaction → save, release the session, sign out ──
     A one-minute "Still there?" warning comes first. Idle income in your camps keeps accruing
     while you're away (up to the usual 8 h), so nothing is lost by being signed out. */
  var IDLE_MS = 20 * 60 * 1000, WARN_MS = 60 * 1000, lastAct = Date.now(), idleWarn = false;
  function activity() { lastAct = Date.now(); if (idleWarn) { idleWarn = false; hide(); } }
  ['pointerdown', 'keydown', 'touchstart', 'wheel', 'mousemove'].forEach(function (ev) { window.addEventListener(ev, activity, { passive: true, capture: true }); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkIdle(); });
  function idleSignOut() {
    if (state === 'out') return;
    saveEverything();
    setTimeout(function () {
      var done = function () {
        state = 'out'; stop();
        // A real sign-out: the game's own session is cleared too (otherwise the page just carried on
        // as if nothing happened). The game shows its sign-in screen underneath this message.
        try { if (window.cfgGame && window.cfgGame._logout) window.cfgGame._logout(); else sb.auth.signOut({ scope: 'local' }); } catch (_) { try { sb.auth.signOut({ scope: 'local' }); } catch (__) {} }
        try { if (window.CFGMine3D && window.CFGMine3D.isOpen && window.CFGMine3D.isOpen() && window.CFGMine3D.exit) window.CFGMine3D.exit(); } catch (_) {}
        var m = show('<h3>💤 Signed out for inactivity</h3><p>You were inactive for 20 minutes, so your game was saved and you were signed out to keep your account safe.</p><p class="sm">Your camps keep earning idle income while you\'re away.</p>'
          + '<button class="keep" id="tm-sess-back2">Sign in again</button>');
        // fresh start: clear every trace of the old session and reload straight onto the sign-in screen
        m.querySelector('#tm-sess-back2').onclick = function () {
          try { sb && sb.auth.signOut({ scope: 'local' }); } catch (_) {}
          try { Object.keys(localStorage).forEach(function (k) { if (/^sb-.*-auth-token$|cfg_session|cfgSession|tm_player_session/i.test(k)) localStorage.removeItem(k); }); } catch (_) {}
          try { sessionStorage.setItem('tm_show_signin', '1'); } catch (_) {}
          location.reload();
        };
      };
      var rel = function () { if (!sb) return done(); rpc('tm_session_release', { p_device: deviceId }).then(done, done); };
      cloudFlush().then(rel, rel);
    }, 600);
  }
  function checkIdle() {
    if (state === 'out') return;
    var signedIn = false; try { signedIn = !!(window.cfgGame && window.cfgGame.getPlayer && window.cfgGame.getPlayer()); } catch (_) {}
    if (!signedIn && state !== 'active') return;      // nobody signed in — nothing to time out
    var idle = Date.now() - lastAct;
    if (idle >= IDLE_MS) { idleSignOut(); return; }
    if (idle >= IDLE_MS - WARN_MS && !idleWarn && !modal) {
      idleWarn = true;
      var left = Math.ceil((IDLE_MS - idle) / 1000);
      var m = show('<h3>💤 Still there?</h3><p>You\'ll be signed out for inactivity in</p><div class="n" id="tm-idle-n">' + left + '</div><button class="keep" id="tm-idle-stay">I\'m still here</button>');
      m.querySelector('#tm-idle-stay').onclick = function () { activity(); };
      countdownT = setInterval(function () { left -= 1; var n = document.getElementById('tm-idle-n'); if (n) n.textContent = Math.max(0, left); if (left <= 0) { clearInterval(countdownT); countdownT = null; idleSignOut(); } }, 1000);
    }
  }
  setInterval(checkIdle, 15000);

  window.TMSession = {
    deviceId: deviceId,
    // The game server answered "account active on another device". Only a device that WAS the
    // active one gets signed out; a device that is just signing in (idle / waiting) keeps waiting
    // for the hand-over instead of being thrown into a sign-out loop.
    kicked: function (other) {
      try { console.info('[TMSession] server says another device is active — this device', deviceId, 'state', state); } catch (_) {}
      if (state === 'active') { tick(); return; }          // confirm with the session server before signing out
      if (state === 'idle' || state === 'denied') { state = 'idle'; start(); return; }
      /* waiting / denied / out: nothing to do — the waiting screen is already showing */
    },
    release: function () { if (sb) return rpc('tm_session_release', { p_device: deviceId }).catch(function () {}); },
    state: function () { return state; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
