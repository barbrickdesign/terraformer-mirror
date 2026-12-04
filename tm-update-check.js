/* 🚀 Update check (Ryan 2026-10-14): when a new version of the site is published, players who still have the old page
   open get a banner — "TerraFormer.Online was updated" — with a Refresh button that reloads the latest version
   (cache-busted). Checks the tiny build.json the build publishes: every 3 minutes, and whenever the tab comes back
   into view. Never reloads on its own, so nobody loses what they're doing mid-action. */
(function (w, d) {
  'use strict';
  if (w.TMUpdateCheck) return;
  var CUR = String(w.CFG_BUILD || (d.querySelector('meta[name="tm-build"]') || {}).content || '');
  if (!CUR || CUR === 'dev' || /^(localhost|127\.)/.test(location.hostname)) { w.TMUpdateCheck = { check: function () {} }; return; }
  var shown = null, snoozeUntil = 0, busy = false;
  function reload(build) {
    try { sessionStorage.setItem('tm-updated-to', build); } catch (_) {}
    var q = location.search.replace(/([?&])v=[^&]*&?/, '$1').replace(/[?&]$/, '');
    location.replace(location.pathname + (q ? q + '&' : '?') + 'v=' + encodeURIComponent(build) + location.hash);
  }
  function banner(build) {
    if (shown === build || Date.now() < snoozeUntil) return; shown = build;
    var b = d.getElementById('tm-update-banner'); if (b) b.remove();
    b = d.createElement('div'); b.id = 'tm-update-banner';
    b.style.cssText = 'position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);z-index:102500;display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;max-width:94vw;padding:10px 14px;border-radius:14px;background:linear-gradient(180deg,#1d3a22,#122616);border:1px solid #3fdc7a;box-shadow:0 8px 30px rgba(0,0,0,.6);color:#e8ffe9;font:600 13.5px system-ui,sans-serif';
    b.innerHTML = '<span style="font-size:18px">🚀</span><span><b>TerraFormer.Online was updated!</b> Refresh to get the latest version.</span>'
      + '<button id="tm-upd-go" style="padding:7px 14px;border-radius:9px;border:0;background:#3fdc7a;color:#062b10;font-weight:800;cursor:pointer">Refresh now</button>'
      + '<button id="tm-upd-later" style="padding:7px 10px;border-radius:9px;border:1px solid rgba(255,255,255,.25);background:none;color:#cfe;cursor:pointer">Later</button>';
    d.body.appendChild(b);
    d.getElementById('tm-upd-go').onclick = function () { this.disabled = true; this.textContent = 'Refreshing…'; setTimeout(function () { reload(build); }, 250); };
    d.getElementById('tm-upd-later').onclick = function () { snoozeUntil = Date.now() + 10 * 60000; shown = null; b.remove(); };
  }
  function check() {
    if (busy || d.visibilityState === 'hidden') return; busy = true;
    fetch('./build.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (v) {
      busy = false; var nb = v && v.build; if (nb && nb !== CUR) banner(nb);
    }).catch(function () { busy = false; });
  }
  setTimeout(check, 20000);
  setInterval(check, 3 * 60000);
  d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'visible') check(); });
  w.addEventListener('online', check);
  // a quick "you're up to date" note after an update-reload
  try { var t = sessionStorage.getItem('tm-updated-to'); if (t && t === CUR) { sessionStorage.removeItem('tm-updated-to'); setTimeout(function () { try { (w.cfgGame && w.cfgGame._toast) ? w.cfgGame._toast('✅ You\'re on the latest version', 'success') : null; } catch (_) {} }, 4000); } } catch (_) {}
  w.TMUpdateCheck = { check: check, current: CUR };
})(window, document);
