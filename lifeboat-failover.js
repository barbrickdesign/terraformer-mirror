/* 🛟 lifeboat-failover.js — keeps players playing when the main servers are down.
   On terraformer.online: watches the live backend (Supabase). If it stops answering 3 checks in a row, it looks for a running
   Lifeboat (addresses in /lifeboat.json, the last one that worked, and https://lifeboat.terraformer.online) and moves the
   player there with a clear notice. On a Lifeboat: tells players when the main servers are back.
   (If the web host itself is down, this page never loads — that case is handled by the Cloudflare failover worker, see
   LIFEBOAT.md → "Automatic failover".) */
(function (w, d) {
  'use strict';
  if (w.__tmFailover) return; w.__tmFailover = true;
  var SB = 'https://iadptixzmckbetwpoycq.supabase.co', HEALTH = SB + '/functions/v1/game-api/ops/status', DEFAULT_LB = ['https://lifeboat.terraformer.online'];
  var onLifeboat = !!(w.__lifeboat || (w.RUNTIME_CONFIG && w.RUNTIME_CONFIG.LIFEBOAT));
  var fails = 0, shown = false;
  function ping(url, ms) { var c = w.AbortController ? new AbortController() : null, t = setTimeout(function () { c && c.abort(); }, ms || 6000);
    return fetch(url, { cache: 'no-store', signal: c && c.signal, mode: 'cors' }).then(function (r) { clearTimeout(t); return r.ok; }, function () { clearTimeout(t); return false; }); }
  function banner(html, btnText, href, auto) {
    if (shown) return; shown = true;
    var b = d.createElement('div'); b.setAttribute('role', 'alert');
    b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:2147483000;background:#0b2233;color:#e8fbff;border:1px solid #3ef0ff;border-radius:14px;padding:14px 16px;font:15px/1.4 system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5);display:flex;gap:12px;align-items:center;flex-wrap:wrap';
    var p = d.createElement('div'); p.style.flex = '1 1 240px'; p.innerHTML = html; b.appendChild(p);
    var a = d.createElement('a'); a.href = href; a.textContent = btnText; a.style.cssText = 'min-height:44px;display:inline-flex;align-items:center;padding:8px 16px;border-radius:12px;background:#3ef0ff;color:#04121c;font-weight:700;text-decoration:none'; b.appendChild(a);
    var x = d.createElement('button'); x.type = 'button'; x.textContent = 'Stay'; x.style.cssText = 'min-height:44px;padding:8px 14px;border-radius:12px;border:1px solid #3ef0ff;background:transparent;color:#e8fbff;cursor:pointer';
    var timer = null; x.onclick = function () { clearTimeout(timer); b.remove(); shown = false; fails = -10; }; b.appendChild(x); d.body.appendChild(b);
    if (auto) { var n = auto; var span = d.createElement('small'); span.style.cssText = 'display:block;opacity:.75'; p.appendChild(span); (function tick() { span.textContent = 'Switching automatically in ' + n + ' s…'; if (n-- <= 0) location.href = href; else timer = setTimeout(tick, 1000); })(); }
  }
  function candidates() {
    var list = []; try { var l = localStorage.getItem('tm.lifeboat.last'); if (l) list.push(l); } catch (_) {}
    return fetch('/lifeboat.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }, function () { return {}; })
      .then(function (j) { return list.concat((j && j.origins) || [], DEFAULT_LB).filter(function (v, i, a) { return /^https:\/\//.test(v) && a.indexOf(v) === i; }); });
  }
  function findLifeboat() {
    return candidates().then(function (L) { var i = 0; return (function next() { if (i >= L.length) return null; var o = L[i++].replace(/\/$/, '');
      return ping(o + '/__lifeboat/status', 5000).then(function (ok) { return ok ? o : next(); }); })(); });
  }
  function checkMain() {
    if (d.hidden) return;
    ping(HEALTH, 7000).then(function (ok) {
      if (ok) { fails = Math.max(0, fails); fails = 0; return; }
      if (!navigator.onLine) return; // the player's own internet is down — nothing to switch to
      if (++fails < 3) return;
      findLifeboat().then(function (o) { if (!o) return; try { localStorage.setItem('tm.lifeboat.last', o); } catch (_) {}
        banner('<b>The main game servers are not answering.</b> A backup server (Lifeboat) is running, so you can keep playing there. Progress made on the backup is kept and moved back when the main servers return.', 'Continue on backup', o + location.pathname + location.search, 15); });
    });
  }
  function checkBack() {
    ping(HEALTH, 7000).then(function (ok) { if (ok) banner('<b>The main servers are back online.</b> Keep playing here until the admin moves the backup progress back — you will be told when to switch.', 'Open terraformer.online', 'https://terraformer.online/', 0); });
  }
  function boot() { if (onLifeboat) { setTimeout(checkBack, 20000); setInterval(checkBack, 5 * 60e3); } else { setTimeout(checkMain, 8000); setInterval(checkMain, 60e3); w.addEventListener('online', checkMain); } }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
  w.TMFailover = { check: checkMain, find: findLifeboat };
})(window, document);
