/* Playtime tracker: how long the game is actually played, on which screen, at what hour, on which device,
   and the errors a player runs into. Sent every few minutes to game-api POST /activity/beat; the admin
   sees it in Player Insight. Only counts time while the tab is visible AND the player did something in the
   last 2 minutes (or a 3D camp / God's Eye view is open). No keystrokes or personal data are recorded. */
(function (w, d) {
  'use strict';
  if (w.TMActivity) return;
  var TICK = 5, FLUSH = 300, IDLE = 120000;   // (2026-10-20) report playtime every 5 min (was 2.5)
  var sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  var lastInput = Date.now(), acc = {}, hrs = {}, errs = [], total = 0, lastFlush = Date.now(), busy = false;
  function G() { return w.cfgGame || null; }
  function me() { var g = G(); return g && g.getPlayer ? g.getPlayer() : null; }
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function (ev) { w.addEventListener(ev, function () { lastInput = Date.now(); }, { passive: true, capture: true }); });
  function vis(id) { var e = d.getElementById(id); if (!e) return false; var cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && e.getBoundingClientRect().width > 0; }
  function screen() {
    try {
      if (w.CFGMine3D && w.CFGMine3D.isOpen && w.CFGMine3D.isOpen()) return 'camp';
      if (vis('tm-gev-ov')) return 'godseye';
      if (vis('tm-globe-ov')) return 'globe';
      if (vis('tm-atlas-ov')) return 'atlas';
      if (vis('tmgb')) return 'gembot';
      if (vis('tmlp')) return 'lapidary';
      if (vis('tmv')) return 'videos';
      if (vis('tmm') || (w.TMMarket && w.TMMarket.isOpen && w.TMMarket.isOpen())) return 'market';
      var g = G(), st = g && g.getState ? g.getState() : null, p = st && st.activePanel;
      var map = { mine: 'mine', market: 'market', profile: 'profile', social: 'social', investments: 'invest', travel: 'travel', drones: 'drones', okk: 'wallet', specimens: 'lapidary', rankings: 'social', prospects: 'drones', 'auto-mine': 'mine', 'plot-info': 'map' };
      if (p && map[p]) { var pe = d.getElementById('cfg-' + p + '-panel'); if (!pe || pe.classList.contains('open')) return map[p]; }
      return 'map';
    } catch (_) { return 'other'; }
  }
  function device() { var mob = /iPhone|iPod|Android.*Mobile|Mobile/i.test(navigator.userAgent), tab = /iPad|Tablet|Android(?!.*Mobile)/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || '')); return mob ? 'mobile' : tab ? 'tablet' : 'desktop'; }
  setInterval(function () {
    if (d.visibilityState !== 'visible' || !me()) return;
    var sc = screen();
    if (Date.now() - lastInput > IDLE && sc !== 'camp' && sc !== 'godseye') return;
    acc[sc] = (acc[sc] || 0) + TICK; total += TICK;
    var h = new Date().getHours(); hrs[h] = (hrs[h] || 0) + TICK;
    if (Date.now() - lastFlush >= FLUSH * 1000) flush();
  }, TICK * 1000);
  function flush() {
    var p = me(), g = G(); if (!p || !p.userId || !g || !g._api || busy) return;
    if (!total && !errs.length) { lastFlush = Date.now(); return; }
    var body = { userId: p.userId, sid: sid, tz: new Date().getTimezoneOffset(), dev: device(), sec: acc, hours: hrs, errs: errs.slice(0, 10), build: w.CFG_BUILD || '' };
    var keep = { acc: acc, hrs: hrs, errs: errs, total: total };
    acc = {}; hrs = {}; errs = []; total = 0; lastFlush = Date.now(); busy = true;
    g._api.post('/activity/beat', body).then(function () { busy = false; }).catch(function () {
      busy = false;   // keep it for the next try
      for (var k in keep.acc) acc[k] = (acc[k] || 0) + keep.acc[k];
      for (var hh in keep.hrs) hrs[hh] = (hrs[hh] || 0) + keep.hrs[hh];
      errs = keep.errs.concat(errs).slice(0, 20); total += keep.total;
    });
  }
  d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden') flush(); });
  w.addEventListener('pagehide', flush);
  /** An error the player saw (red toast, failed action, crash). */
  function err(msg, kind) {
    msg = String(msg || '').slice(0, 240); if (!msg) return;
    if (errs.length && errs[errs.length - 1].m === msg) return;
    errs.push({ t: Date.now(), m: msg, sc: screen(), k: kind || 'toast' });
    if (errs.length > 20) errs.shift();
  }
  w.addEventListener('error', function (e) { if (e && (e.message || e.error)) err(e.message || (e.error && e.error.message), 'crash'); });
  w.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; if (r && !/Failed to fetch|NetworkError|Load failed|AbortError/i.test(String(r.message || r))) err(r.message || String(r), 'crash'); });
  w.TMActivity = { err: err, flush: flush, screen: screen };
})(window, document);
