/* ─────────────────────────────────────────────────────────────────────────────
   tm-promo.js — TerraFormer.Online launch promotion.
   • "Now launching" poster: shown once per device (and any time from window.TMPromo.open()).
   • Tells a new player their 10,000-gold launch bonus has landed (granted by the server on first sign-in).
   • Founder badge (first 30 days) and the Level-5 referral bonus (2,000 gold each) are explained here
     and handled by the server (referrals.js).
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMPromo) return;
  var SEEN = 'tm_promo_launch_2026', LAUNCH = Date.parse('2026-10-04T00:00:00Z'), FOUNDER_DAYS = 30;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (_) { return null; } }
  function player() { try { return w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); } catch (_) { return null; } }
  function css() {
    if (d.getElementById('tmpromo-css')) return;
    var s = d.createElement('style'); s.id = 'tmpromo-css';
    s.textContent = '#tmpromo{position:fixed;inset:0;z-index:100800;display:flex;align-items:center;justify-content:center;padding:10px;background:radial-gradient(ellipse at center,rgba(20,30,70,.85),rgba(0,0,0,.92))}'
      + '#tmpromo .card{position:relative;width:auto;max-width:100%;overflow:hidden;border-radius:18px;background:#05070f;border:1px solid rgba(255,215,0,.45);box-shadow:0 0 40px rgba(255,170,0,.25),0 0 90px rgba(60,120,255,.18)}'
      + '#tmpromo img{display:block;width:auto;max-width:min(460px,calc(100vw - 20px));max-height:calc(var(--cfg-vh,1vh) * 100 - 20px);max-height:calc(var(--cfg-vh,1vh) * 100 - 20px);height:auto;border-radius:18px}'
      + '#tmpromo .x{position:absolute;top:8px;right:8px;width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,215,0,.5);background:rgba(0,0,0,.6);color:#ffd86b;font-size:18px;cursor:pointer}'
      + '#tmpromo .bd{padding:12px 16px 16px;font-family:system-ui,sans-serif;color:#e9e1c8;text-align:center}'
      + '#tmpromo .tag{font-weight:800;font-size:15px;background:linear-gradient(180deg,#fff2b0,#e3a720 60%,#9a6a10);-webkit-background-clip:text;background-clip:text;color:transparent}'
      + '#tmpromo .row{font-size:12px;color:#c8bfa6;margin:6px 0}'
      + '#tmpromo .play{display:block;width:100%;margin-top:10px;padding:13px;border-radius:12px;border:2px solid #9fd2ff;background:linear-gradient(180deg,#3b8cff,#1556c9);color:#fff;font:900 18px system-ui;letter-spacing:1px;cursor:pointer;box-shadow:0 0 18px rgba(80,160,255,.55);animation:tmpP 1.6s infinite}'
      + '@keyframes tmpP{50%{box-shadow:0 0 30px rgba(120,190,255,.9)}}'
      + '#tmpromo .inv{margin-top:8px;padding:9px;border-radius:10px;border:1px solid rgba(255,215,0,.5);background:rgba(255,215,0,.1);color:#ffe39a;font-weight:700;width:100%;cursor:pointer}';
    d.head.appendChild(s);
  }
  // just the poster — it already says everything. Tap it to go to sign-in (or close if already signed in).
  function open() {
    css(); var old = d.getElementById('tmpromo'); if (old) old.remove();
    var o = d.createElement('div'); o.id = 'tmpromo';
    o.innerHTML = '<div class="card" style="cursor:pointer"><button class="x" aria-label="Close">✕</button><img src="images/brand/terraformer-promo.jpg" alt="TerraFormer.Online — now launching: claim 10,000 free gold, exclusive Founder badge, refer friends for more gold. Play now."></div>';
    d.body.appendChild(o);
    var close = function () { o.remove(); ls(SEEN, '1'); };
    o.querySelector('.x').onclick = function (e) { e.stopPropagation(); close(); };
    o.addEventListener('click', function (e) { if (e.target === o) { close(); return; }
      close(); if (!player()) { try { var a = d.getElementById('cfg-login-overlay'); if (a) a.style.display = 'flex'; var em = d.querySelector('#cfg-login-modal input[type=email]'); if (em) em.focus(); } catch (_) {} } });
  }
  // the welcome bonus is granted by the server on first sign-in — tell the player once
  function checkWelcome() {
    var p = player(); if (!p || !p.userId) return;
    var k = 'tm_welcome_told_' + p.userId; if (ls(k)) return;
    if (p.welcomeBonusAt && Date.now() - Date.parse(p.welcomeBonusAt) < 30 * 60000) {
      ls(k, '1');
      try { w.cfgGame._toast('🎁 Launch bonus: 10,000 gold added to your account!' + (p.founder ? ' You\'re a 🤠 Founder, too.' : ''), 'success'); } catch (_) {}
    } else if (p.welcomeBonusAt) ls(k, '1');
  }
  function start() {
    if (!ls(SEEN)) setTimeout(open, 1800);
    setInterval(checkWelcome, 4000);
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
  w.TMPromo = { open: open };
})(window, document);
