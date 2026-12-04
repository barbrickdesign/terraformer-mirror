/* 🐞 Report a bug (Ryan 2026-10-14): a bug button next to the 🔔 bell. Takes a screenshot of the page you're on, lets you
   describe what happened, and sends it to the team with your device and recent errors. If the team fixes it, you get a
   gold reward (notification + "My reports"). Server: game-api bugs.js */
(function (w, d) {
  'use strict';
  if (w.TMBugs) return;
  function G() { return w.cfgGame || null; }
  function me() { try { var p = G() && G().getPlayer(); if (p && p.userId) return p; } catch (_) {} return ME; }
  // Pages without the game API (the rock / crystal mine page) talk to the server directly with the signed-in session.
  var ME = null, cfg = w.RUNTIME_CONFIG || {}, GA = cfg.GAME_API || ((cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api');
  function token() { var sc = w.__cfgSupabase; return sc ? sc.auth.getSession().then(function (r) { return r && r.data && r.data.session; }) : Promise.resolve(null); }
  function ident() {
    if (me()) return Promise.resolve(me());
    return token().then(function (ses) { if (ses && ses.user) ME = { userId: 'sb_' + ses.user.id }; return ME; });
  }
  function direct(method, path, body) {
    return token().then(function (ses) {
      return fetch(GA + path, { method: method, headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + (ses ? ses.access_token : (cfg.SUPABASE_ANON_KEY || '')) }, body: body ? JSON.stringify(body) : undefined })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok || j.ok === false) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); });
    });
  }
  function api() { if (G() && G()._api) return G()._api; return { get: function (u) { return direct('GET', u); }, post: function (u, b) { return direct('POST', u, b); } }; }
  function toast(m, t) { try { if (G() && G()._toast) return G()._toast(m, t); } catch (_) {} var x = d.createElement('div'); x.textContent = m; x.style.cssText = 'position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:101600;background:rgba(0,0,0,.85);color:#ffd86b;padding:8px 14px;border-radius:16px;font:600 13px system-ui'; d.body.appendChild(x); setTimeout(function () { x.remove(); }, 2600); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var H2C = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', h2cP = null;
  function loadH2C() { if (w.html2canvas) return Promise.resolve(w.html2canvas); if (h2cP) return h2cP; h2cP = new Promise(function (res, rej) { var s = d.createElement('script'); s.src = H2C; s.onload = function () { res(w.html2canvas); }; s.onerror = rej; d.head.appendChild(s); }); return h2cP; }
  /** screenshot of what's on screen right now (3D views are copied straight from their canvas) → small JPEG data URL */
  function grab3d() {
    // render a fresh frame of any open 3D view, then copy every visible canvas right away (WebGL clears after each frame)
    try { var H = w.__tmSnapHooks || {}; Object.keys(H).forEach(function (k) { try { if (typeof H[k] === 'function') H[k](); } catch (_) {} }); } catch (_) {}
    var out = [];
    d.querySelectorAll('canvas').forEach(function (c) { var r = c.getBoundingClientRect(); if (r.width < 40 || r.height < 40 || r.bottom < 0 || r.top > innerHeight) return; var st = w.getComputedStyle(c); if (st.display === 'none' || st.visibility === 'hidden') return;
      try { var k = d.createElement('canvas'), sc = Math.min(1, 1280 / Math.max(1, c.width)); k.width = Math.max(1, Math.round(c.width * sc)); k.height = Math.max(1, Math.round(c.height * sc)); k.getContext('2d').drawImage(c, 0, 0, k.width, k.height); out.push({ k: k, r: r }); } catch (_) {} });
    return out;
  }
  function isPhone() { try { return /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && w.matchMedia('(pointer:coarse)').matches); } catch (_) { return false; } }
  function shrink(src, maxSide) { // any canvas → JPEG data URL under the server's size limit
    var sc = Math.min(1, maxSide / Math.max(src.width, src.height)), c = d.createElement('canvas'); c.width = Math.max(1, Math.round(src.width * sc)); c.height = Math.max(1, Math.round(src.height * sc));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    var q = [0.7, 0.55, 0.4, 0.3], out = null; for (var i = 0; i < q.length; i++) { out = c.toDataURL('image/jpeg', q[i]); if (out.length < 850000) return out; } return null;
  }
  /** PC: full-page screenshot (html2canvas, with the live 3D view painted on top). Gives up after 8 s. */
  function snap() {
    var W = Math.min(innerWidth, 1280), scale = W / innerWidth, shots = grab3d();
    var job = loadH2C().then(function (h2c) {
      return h2c(d.body, { x: scrollX, y: scrollY, width: innerWidth, height: innerHeight, windowWidth: innerWidth, windowHeight: innerHeight, scale: Math.min(1, scale), useCORS: true, logging: false, imageTimeout: 2500, backgroundColor: '#0b0d14',
        ignoreElements: function (el) { return el.id === 'tm-bug-modal' || el.id === 'tm-bug-btn' || el.id === 'tm-bug-busy' || el.tagName === 'CANVAS'; } });
    }).then(function (cv) {
      try { var g = cv.getContext('2d'); shots.forEach(function (x) { var r = x.r; g.drawImage(x.k, r.left * cv.width / innerWidth, r.top * cv.height / innerHeight, r.width * cv.width / innerWidth, r.height * cv.height / innerHeight); }); } catch (_) {}
      return shrink(cv, 1280);
    });
    var only3d = function () { try { if (!shots.length) return null; return shrink(shots.sort(function (a, b) { return b.r.width * b.r.height - a.r.width * a.r.height; })[0].k, 1280); } catch (_) { return null; } };
    return Promise.race([job, new Promise(function (res) { setTimeout(function () { res('timeout'); }, 8000); })]).then(function (r) { return r === 'timeout' || !r ? only3d() : r; }, only3d);
  }
  function busy(on, text) {
    var b = d.getElementById('tm-bug-busy');
    if (!on) { if (b) b.remove(); return; }
    if (!b) { b = d.createElement('div'); b.id = 'tm-bug-busy'; b.style.cssText = 'position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);z-index:101600;background:rgba(10,12,20,.94);border:1px solid rgba(255,216,107,.5);color:#ffe9a8;padding:14px 20px;border-radius:14px;font:700 14px system-ui;box-shadow:0 8px 30px rgba(0,0,0,.6);text-align:center'; d.body.appendChild(b); }
    b.innerHTML = text;
  }
  function nextPaint() { return new Promise(function (res) { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(res, 30); }); }); }); }
  function screenName() {
    if (w.__tmFactoryOpen) return 'gembot-factory';
    if (/cave-experience/.test(location.pathname)) return /mineType=crystal/.test(location.search) ? 'crystal-mine' : 'rock-mine';
    if (d.getElementById('cfg-mine3d')) return 'camp-3d';
    try { return (w.TMActivity && w.TMActivity.screen && w.TMActivity.screen()) || 'map'; } catch (_) { return 'map'; }
  }
  function device() { var ua = navigator.userAgent, m = /iPhone|iPad|Android[^;)]*|Windows NT [\d.]+|Mac OS X [\d_]+|CrOS|Linux/.exec(ua); var b = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'; return (m ? m[0].replace(/_/g, '.') : 'Device') + ' · ' + b + ' · ' + innerWidth + '×' + innerHeight; }
  var lastErrors = [];
  w.addEventListener('error', function (e) { lastErrors.push(String(e.message || 'error').slice(0, 200)); if (lastErrors.length > 8) lastErrors.shift(); });
  var opening = false;
  function open() {
    if (opening || d.getElementById('tm-bug-modal')) return; opening = true;
    var where = screenName(), phone = isPhone();
    ident().then(function (p) {
      if (!p || !p.userId) { opening = false; toast('Sign in to report a bug', 'error'); return; }
      if (phone) { opening = false; show(p, where, null, true); return; }   // phones: no automatic capture (it can freeze the page) — they attach their own screenshot
      busy(true, '📸 Capturing screenshot…<div style="font-weight:400;font-size:12px;color:#bbb;margin-top:4px">The game may pause for a moment.</div>');
      nextPaint().then(snap).then(function (shot) { busy(false); opening = false; show(p, where, shot, false); }, function () { busy(false); opening = false; show(p, where, null, false); });
    }, function () { opening = false; });
  }
  function show(p, where, shot0, phone) {
    var shot = shot0, has3d = !!(w.__tmFactoryOpen || d.getElementById('cfg-mine3d') || /cave-experience/.test(location.pathname));
    var m = d.createElement('div'); m.id = 'tm-bug-modal';
    m.style.cssText = 'position:fixed;inset:0;z-index:101500;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);padding:12px;';
    m.innerHTML = '<div style="width:min(440px,100%);max-height:92vh;overflow:auto;background:#12141c;border:1px solid rgba(255,216,107,.45);border-radius:14px;padding:14px;color:#eee;font-family:system-ui;-webkit-user-select:text;user-select:text">'
      + '<div style="display:flex;align-items:center;gap:8px"><b style="flex:1;font-size:16px;color:#ffd86b">🐞 Report a bug</b><button id="tmb-mine" style="background:none;border:1px solid #444;color:#ccc;border-radius:8px;padding:4px 8px;font-size:12px">My reports</button><button id="tmb-x" style="background:none;border:0;color:#bbb;font-size:20px">✕</button></div>'
      + '<div style="font-size:12px;color:#aaa;margin:6px 0 10px">Found something broken? Tell us what happened. If the team confirms it and fixes it, you\'ll get a <b style="color:#ffd86b">gold reward</b>.</div>'
      + '<input id="tmb-title" maxlength="120" placeholder="Short title, e.g. “Bars don\'t appear on the furnace table”" style="width:100%;box-sizing:border-box;padding:9px;border-radius:8px;border:1px solid #333;background:#0a0b10;color:#eee;margin-bottom:8px;font-size:16px">'
      + '<textarea id="tmb-desc" rows="5" maxlength="3000" placeholder="What did you do, what did you expect, and what happened instead?" style="width:100%;box-sizing:border-box;padding:9px;border-radius:8px;border:1px solid #333;background:#0a0b10;color:#eee;font-family:inherit;font-size:16px"></textarea>'
      + '<div style="margin-top:8px;font-size:12px;color:#ccc"><b>Screenshot</b> <span style="color:#888">(optional, but it helps a lot)</span></div>'
      + (phone ? '<div style="font-size:11px;color:#999;margin:3px 0 6px">Take a screenshot with your phone\'s buttons first, then add it here from your photos.</div>' : '')
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0"><label style="display:inline-flex;align-items:center;gap:5px;padding:7px 10px;border:1px solid #444;border-radius:8px;font-size:12px;cursor:pointer;background:#1a1d27">📷 ' + (phone ? 'Add a screenshot' : 'Use an image file instead') + '<input id="tmb-file" type="file" accept="image/*" style="display:none"></label>'
      + (phone && has3d ? '<button id="tmb-3d" style="padding:7px 10px;border:1px solid #444;border-radius:8px;font-size:12px;background:#1a1d27;color:#eee">🎥 Capture the 3D view</button>' : '')
      + '<button id="tmb-rm" style="display:none;padding:7px 10px;border:1px solid #444;border-radius:8px;font-size:12px;background:#1a1d27;color:#ccc">Remove</button></div>'
      + '<div id="tmb-prev"></div>'
      + '<div style="font-size:11px;color:#ffb35c;margin-top:6px;padding:6px 8px;border:1px solid rgba(255,179,92,.35);border-radius:8px;background:rgba(255,179,92,.06)">⚠️ Only attach screenshots of the game. Uploading anything else, or misusing bug reports (spam, fake reports, abuse), may result in a ban or termination of your account.</div>'
      + '<div style="font-size:11px;color:#777;margin-top:6px">We also send: the screen you were on (' + esc(where) + '), your device and any recent error messages.</div>'
      + '<button id="tmb-send" style="width:100%;margin-top:10px;padding:11px;border:0;border-radius:10px;background:linear-gradient(180deg,#5a4510,#3a2c08);color:#ffe9a8;font-weight:800;border:1px solid rgba(255,215,0,.5)">Send report</button><div id="tmb-out" style="font-size:12px;margin-top:8px"></div></div>';
    d.body.appendChild(m);
    // keep game controls from reacting to taps/typing inside the form
    ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointermove', 'pointerup', 'mousedown', 'wheel', 'contextmenu', 'keydown', 'keyup'].forEach(function (t) { m.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    function q(id) { return d.getElementById(id); }
    function preview() { q('tmb-prev').innerHTML = shot ? '<img src="' + shot + '" style="width:100%;border-radius:8px;border:1px solid #333;margin-top:4px">' : (phone ? '' : '<div style="font-size:11px;color:#888">(No screenshot — you can add an image file.)</div>'); q('tmb-rm').style.display = shot ? 'inline-block' : 'none'; }
    preview();
    q('tmb-x').onclick = function () { m.remove(); };
    q('tmb-mine').onclick = function () { reports(); };
    q('tmb-rm').onclick = function () { shot = null; preview(); };
    q('tmb-file').onchange = function () {
      var f = this.files && this.files[0]; if (!f) return; q('tmb-prev').innerHTML = '<div style="font-size:12px;color:#aaa">Adding…</div>';
      var url = URL.createObjectURL(f), img = new Image();
      img.onload = function () { try { shot = shrink(img, 1280); } catch (_) { shot = null; } URL.revokeObjectURL(url); preview(); if (!shot) q('tmb-prev').innerHTML = '<div style="font-size:12px;color:#ff9a9a">That image could not be used — try another.</div>'; };
      img.onerror = function () { URL.revokeObjectURL(url); q('tmb-prev').innerHTML = '<div style="font-size:12px;color:#ff9a9a">That file is not an image we can read.</div>'; };
      img.src = url;
    };
    if (q('tmb-3d')) q('tmb-3d').onclick = function () { var bt = this; bt.disabled = true; bt.textContent = 'Capturing…'; setTimeout(function () { try { var x = grab3d().sort(function (a, b) { return b.r.width * b.r.height - a.r.width * a.r.height; })[0]; shot = x ? shrink(x.k, 960) : null; } catch (_) { shot = null; } bt.disabled = false; bt.textContent = '🎥 Capture the 3D view'; preview(); }, 30); };
    q('tmb-send').onclick = function () {
      var bt = this, title = q('tmb-title').value.trim(), desc = q('tmb-desc').value.trim();
      if (title.length < 4 && desc.length < 10) { q('tmb-out').innerHTML = '<span style="color:#ff9a9a">Please add a short title or describe what happened.</span>'; return; }
      bt.disabled = true; bt.textContent = 'Sending…';
      api().post('/bugs/submit', { userId: p.userId, title: title, desc: desc, screen: where, device: device(), build: w.CFG_BUILD || '', url: location.pathname + location.hash, errors: lastErrors.slice(), shot: shot || null }).then(function (r) {
        m.remove(); thanks(r);
      }).catch(function (e) { bt.disabled = false; bt.textContent = 'Send report'; q('tmb-out').innerHTML = '<span style="color:#ff9a9a">' + esc((e && e.message) || 'Could not send — try again') + '</span>'; });
    };
  }
  function mine() { reports(); }
  var LAB = { new: '🕐 Waiting for review', confirmed: '🔧 Confirmed — being fixed', fixed: '✅ Fixed', 'not-a-bug': 'ℹ️ Not a bug', duplicate: '🔁 Already reported', wontfix: '— Not changing' };
  var COL = { new: '#bbb', confirmed: '#ffcf8a', fixed: '#7cff9b', 'not-a-bug': '#9cc8ff', duplicate: '#c9b8ff', wontfix: '#999' };
  function when(t) { try { return new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (_) { return ''; } }
  function sheet(id, inner) {
    var m = d.getElementById(id); if (m) m.remove();
    m = d.createElement('div'); m.id = id;
    m.style.cssText = 'position:fixed;inset:0;z-index:101550;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);padding:12px;';
    m.innerHTML = '<div style="width:min(460px,100%);max-height:90vh;overflow:auto;background:#12141c;border:1px solid rgba(255,216,107,.45);border-radius:14px;padding:14px;color:#eee;font-family:system-ui;-webkit-user-select:text;user-select:text">' + inner + '</div>';
    ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointermove', 'pointerup', 'mousedown', 'wheel', 'keydown', 'keyup'].forEach(function (t) { m.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    m.addEventListener('click', function (e) { if (e.target === m) m.remove(); });
    d.body.appendChild(m); return m;
  }
  /** after sending: thank-you note, then close */
  function thanks(r) {
    var m = sheet('tm-bug-thanks', '<div style="text-align:center"><div style="font-size:40px">🐞🙏</div><b style="font-size:17px;color:#ffd86b">Thank you — report sent!</b>'
      + '<div style="font-size:13px;color:#ccc;margin:8px 0 4px;line-height:1.5">The team will look at it. You can follow it any time in <b>🐞 → My reports</b>: tap a report to see where it is in the process, messages from the team, and — once it is fixed — what changed in the game and your gold reward.</div>'
      + (r && r.hint ? '<div style="text-align:left;margin-top:8px;padding:8px;border-radius:8px;background:rgba(124,200,255,.08);border:1px solid rgba(124,200,255,.3);color:#cfe7ff;font-size:12px">💡 This might be how the game works: ' + esc(r.hint) + '</div>' : '')
      + '<div style="display:flex;gap:8px;margin-top:12px"><button id="tmb-t-rep" style="flex:1;padding:10px;border-radius:10px;border:1px solid #555;background:#1a1d27;color:#eee;font-weight:700">📋 My reports</button><button id="tmb-t-ok" style="flex:1;padding:10px;border-radius:10px;border:1px solid rgba(255,215,0,.5);background:linear-gradient(180deg,#5a4510,#3a2c08);color:#ffe9a8;font-weight:800">OK</button></div></div>');
    d.getElementById('tmb-t-ok').onclick = function () { m.remove(); };
    d.getElementById('tmb-t-rep').onclick = function () { m.remove(); reports(); };
    if (!(r && r.hint)) setTimeout(function () { if (d.body.contains(m)) m.remove(); }, 9000);
  }
  /** list of my reports — tap one for the full story */
  function reports() {
    ident().then(function (p) {
      if (!p || !p.userId) { toast('Sign in to see your reports', 'error'); return; }
      var bm = d.getElementById('tm-bug-modal'); if (bm) bm.remove();
      var m = sheet('tm-bug-reports', '<div style="display:flex;align-items:center;gap:8px"><b style="flex:1;font-size:16px;color:#ffd86b">📋 My bug reports</b><button id="tmr-new" style="background:none;border:1px solid #444;color:#ccc;border-radius:8px;padding:4px 8px;font-size:12px">🐞 New report</button><button id="tmr-x" style="background:none;border:0;color:#bbb;font-size:20px">✕</button></div><div id="tmr-body" style="margin-top:8px;font-size:13px">Loading…</div>');
      d.getElementById('tmr-x').onclick = function () { m.remove(); };
      d.getElementById('tmr-new').onclick = function () { m.remove(); open(); };
      api().get('/bugs/mine?userId=' + encodeURIComponent(p.userId)).then(function (r) {
        var L = (r && r.reports) || [], body = d.getElementById('tmr-body'); if (!body) return;
        body.innerHTML = L.length ? '<div style="font-size:11px;color:#888;margin-bottom:4px">Tap a report for details.</div>' + L.map(function (x) {
          return '<div data-rid="' + esc(x.id) + '" style="cursor:pointer;padding:9px 8px;border:1px solid #23263a;border-radius:9px;margin-bottom:6px;background:#161925"><div style="display:flex;gap:6px;align-items:baseline"><b style="flex:1">' + esc(x.title || '(no title)') + '</b><span style="font-size:11px;color:#777">' + when(x.at) + '</span></div>'
            + '<div style="font-size:12px;margin-top:2px;color:' + (COL[x.status] || '#bbb') + '">' + (LAB[x.status] || x.status) + (x.reward ? ' · <span style="color:#ffd86b">+' + Number(x.reward).toLocaleString() + ' gold paid</span>' : '') + (x.reply ? ' · 💬' : '') + ' ›</div></div>';
        }).join('') : '<div style="color:#888">No reports yet. Found something broken? Tap 🐞 New report.</div>';
        body.querySelectorAll('[data-rid]').forEach(function (el) { el.onclick = function () { detail(p, el.getAttribute('data-rid')); }; });
      }).catch(function () { var b = d.getElementById('tmr-body'); if (b) b.textContent = 'Could not load your reports — try again.'; });
    });
  }
  var STEPS = ['new', 'confirmed', 'fixed'];
  function detail(p, id) {
    var body = d.getElementById('tmr-body'); if (!body) return; body.innerHTML = 'Loading…';
    api().get('/bugs/detail?userId=' + encodeURIComponent(p.userId) + '&id=' + encodeURIComponent(id)).then(function (r) {
      var x = r.report, b = d.getElementById('tmr-body'); if (!b || !x) return;
      var closed = ['not-a-bug', 'duplicate', 'wontfix'].indexOf(x.status) >= 0, si = STEPS.indexOf(x.status);
      var track = closed ? '<div style="padding:7px 9px;border-radius:8px;background:#1a1d27;color:' + COL[x.status] + ';font-weight:700">' + LAB[x.status] + '</div>'
        : '<div style="display:flex;gap:4px">' + [['new', 'Received'], ['confirmed', 'Being fixed'], ['fixed', 'Fixed & paid']].map(function (s, i) { var on = i <= si; return '<div style="flex:1;text-align:center;font-size:11px;padding:6px 2px;border-radius:7px;background:' + (on ? 'rgba(124,255,155,.14)' : '#1a1d27') + ';color:' + (on ? '#7cff9b' : '#777') + ';border:1px solid ' + (on ? 'rgba(124,255,155,.4)' : '#2a2d3a') + '">' + (on ? '✓ ' : '') + s[1] + '</div>'; }).join('') + '</div>';
      b.innerHTML = '<button id="tmr-back" style="display:block;background:none;border:0;color:#9cc8ff;padding:0;margin-bottom:6px;font-size:13px">‹ All reports</button>'
        + '<b style="font-size:15px">' + esc(x.title || '(no title)') + '</b><div style="font-size:11px;color:#888;margin:2px 0 8px">Sent ' + when(x.at) + ' · ' + esc(x.screen || '') + ' · #' + esc(x.id) + '</div>'
        + track
        + (x.rewardedAt ? '<div style="margin-top:10px;padding:10px;border-radius:9px;background:rgba(255,216,107,.08);border:1px solid rgba(255,216,107,.4)"><b style="color:#ffd86b">💰 +' + Number(x.reward).toLocaleString() + ' gold paid</b><div style="font-size:12px;color:#ccc">Added to your balance on ' + new Date(x.rewardedAt).toLocaleString() + '. Thank you for helping improve the game!</div></div>' : '')
        + (x.fix ? '<div style="margin-top:10px;padding:10px;border-radius:9px;background:rgba(124,255,155,.06);border:1px solid rgba(124,255,155,.3)"><b style="color:#7cff9b">🔧 What was fixed</b>' + (x.fix.build ? ' <span style="font-size:11px;color:#999">· ' + esc(x.fix.build) + '</span>' : '') + '<div style="font-size:13px;margin-top:4px;white-space:pre-wrap;line-height:1.5">' + esc(x.fix.notes) + '</div><div style="font-size:11px;color:#888;margin-top:4px">' + new Date(x.fix.at).toLocaleString() + '</div></div>' : '')
        + (x.reply ? '<div style="margin-top:10px;padding:10px;border-radius:9px;background:rgba(124,200,255,.07);border:1px solid rgba(124,200,255,.3)"><b style="color:#9cc8ff">💬 Message from the team</b><div style="font-size:13px;margin-top:4px;white-space:pre-wrap">' + esc(x.reply) + '</div></div>' : '')
        + (x.hint && x.status === 'new' ? '<div style="margin-top:10px;font-size:12px;color:#cfe7ff">💡 Possibly how the game works: ' + esc(x.hint) + '</div>' : '')
        + '<div style="margin-top:12px;font-weight:700;color:#ccc;font-size:13px">🕘 Progress</div>'
        + (x.log || []).slice().reverse().map(function (l) { var ic = { received: '📨', status: '🔄', fix: '🔧', paid: '💰', reply: '💬' }[l.kind] || '•'; return '<div style="display:flex;gap:8px;padding:6px 0;border-top:1px solid #1f2230;font-size:12px"><span>' + ic + '</span><div style="flex:1"><div style="white-space:pre-wrap">' + esc(l.text) + '</div><div style="color:#777;font-size:11px">' + new Date(l.at).toLocaleString() + '</div></div></div>'; }).join('')
        + '<div style="margin-top:10px;font-size:12px;color:#aaa"><b>What you wrote</b><div style="white-space:pre-wrap;color:#ccc;margin-top:3px">' + esc(x.desc || '') + '</div></div>'
        + (x.shot ? '<img src="' + x.shot + '" style="width:100%;margin-top:8px;border-radius:8px;border:1px solid #333">' : '');
      d.getElementById('tmr-back').onclick = function () { reports(); };
    }).catch(function () { var b = d.getElementById('tmr-body'); if (b) b.textContent = 'Could not load this report.'; });
  }
  function button() {
    if (d.getElementById('tm-bug-btn')) return; var hud = d.getElementById('cfg-hud'), bell = d.getElementById('tm-bell'); if (!hud || !bell) return;
    var b = d.createElement('div'); b.id = 'tm-bug-btn'; b.className = 'cfg-chip'; b.title = 'Report a bug (get rewarded if we fix it)'; b.setAttribute('role', 'button');
    b.style.cssText = 'cursor:pointer;flex-shrink:0;font-size:16px;padding:4px 8px!important'; b.textContent = '🐞';
    b.onclick = function (e) { e.stopPropagation(); open(); };
    bell.parentNode.insertBefore(b, bell);
  }
  setInterval(button, 1500);
  w.TMBugs = { open: open, mine: reports, reports: reports };
})(window, document);
