/* ─────────────────────────────────────────────────────────────────────────────
   tm-login-showcase.js — six 3D "info" panels around the sign-in box.
   Things anyone can look at before signing in: Rankings, Tokenomics and Membership on the left;
   the Gem Bot Mini, Game Updates and Tutorial & Help on the right. Each panel tilts toward the
   sign-in box, follows the pointer in 3D and opens its page without leaving the sign-in screen.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMLoginShowcase) return;
  var GA = ((w.RUNTIME_CONFIG || {}).SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return (Number(n) || 0).toLocaleString(); }
  function getJSON(path) { var a = w.cfgGame && w.cfgGame._api; return a ? a.get(path) : fetch(GA + path).then(function (r) { return r.json(); }); }

  var CARDS = [
    { side: 'L', id: 'rank', icon: '🏆', k: 'LIVE · TOP MINERS BY XP, GOLD & CLAIMS', title: 'Rankings', sub: 'Top miners, live from the leaderboard', hue: '#ffcf4a' },
    { side: 'L', id: 'token', icon: '<img src="images/brand/energy-coin-128.webp" alt="" onerror="this.outerHTML=\'⚡\'">', k: 'Energy COIN · SUPPLY, BURN & PAYOUTS', title: 'Tokenomics', sub: 'How the Energy coin works', hue: '#3ee6c8' },
    { side: 'L', id: 'member', icon: '👑', k: '$20/MO · $200/YR · BUY LAND ANYWHERE', title: 'Membership', sub: 'Perks, prices & free with Energy', hue: '#b07cff' },
    { side: 'R', id: 'gembot', icon: '🤖', k: 'TRY THE SIMULATOR · REAL MACHINE $4,200', title: 'Gem Bot Mini', sub: 'Try the real machine (tutorial) & order one', hue: '#4f9dff' },
    { side: 'R', id: 'updates', icon: '🛰️', k: 'WHAT\'S NEW · NEWEST FIRST', title: 'Game Updates', sub: 'Everything new, newest first', hue: '#5dff9b' },
    { side: 'R', id: 'help', icon: '🎓', k: 'HOW TO PLAY · STEP BY STEP · FAQ', title: 'Tutorial & Help', sub: 'How to play, step by step', hue: '#ff9d4a' }
  ];

  function css() {
    if (d.getElementById('tm-ls-css')) return;
    var s = d.createElement('style'); s.id = 'tm-ls-css';
    s.textContent = [
      '#tm-ls-row{display:flex;align-items:center;justify-content:center;gap:clamp(18px,3.2vw,52px);perspective:1500px;width:100%;margin:auto;padding:10px 0}',
      '.tm-ls-col{display:flex;flex-direction:column;gap:clamp(22px,4.5vh,46px);width:clamp(200px,17vw,250px);transform-style:preserve-3d}',
      '.tm-ls-card{--rx:0deg;--ry:0deg;--lift:0px;--hue:#4f9dff;position:relative;height:128px;border-radius:18px;padding:16px 16px 14px;cursor:pointer;color:#e8f0ff;text-align:left;font:inherit;width:100%;',
      ' background:linear-gradient(150deg,rgba(18,30,58,.94),rgba(6,10,22,.94) 70%);border:1px solid rgba(110,170,255,.22);transform-style:preserve-3d;',
      ' transform:rotateX(var(--rx)) rotateY(var(--ry)) translateZ(var(--lift));transition:transform .28s cubic-bezier(.2,.8,.2,1),box-shadow .28s;',
      ' box-shadow:0 22px 44px rgba(0,0,0,.6),0 0 0 1px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.07);animation:tm-ls-in .8s cubic-bezier(.2,.8,.2,1) both;overflow:visible}',
      '.tm-ls-col.L .tm-ls-card{--ry:16deg}.tm-ls-col.R .tm-ls-card{--ry:-16deg}',
      '.tm-ls-card::before{content:"";position:absolute;inset:-1px;border-radius:19px;padding:1px;background:conic-gradient(from var(--a,0deg),transparent 0 62%,var(--hue) 75%,transparent 88%);',
      ' -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:tm-ls-spin 6s linear infinite;opacity:.85;pointer-events:none}',
      '.tm-ls-card::after{content:"";position:absolute;inset:0;border-radius:18px;background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.09) 45%,transparent 60%);background-size:250% 100%;background-position:120% 0;transition:background-position .7s;pointer-events:none}',
      '.tm-ls-card:hover,.tm-ls-card:focus-visible{--lift:26px;outline:none;box-shadow:0 30px 60px rgba(0,0,0,.65),0 0 34px color-mix(in srgb,var(--hue) 35%,transparent),inset 0 1px 0 rgba(255,255,255,.1)}',
      '.tm-ls-card:hover::after{background-position:-20% 0}',
      '.tm-ls-orb{position:absolute;right:14px;top:14px;width:54px;height:54px;border-radius:16px;display:grid;place-items:center;font-size:28px;transform:translateZ(38px);',
      ' background:radial-gradient(circle at 30% 25%,rgba(255,255,255,.28),transparent 55%),linear-gradient(145deg,color-mix(in srgb,var(--hue) 55%,#0b1430),#0a1226);',
      ' box-shadow:0 10px 24px rgba(0,0,0,.55),0 0 22px color-mix(in srgb,var(--hue) 45%,transparent);border:1px solid color-mix(in srgb,var(--hue) 60%,transparent)}',
      '.tm-ls-orb img{width:34px;height:34px}',
      '.tm-ls-t{position:relative;transform:translateZ(28px);font-weight:800;font-size:17px;letter-spacing:.3px;margin-top:44px;color:#fff;text-shadow:0 0 14px color-mix(in srgb,var(--hue) 45%,transparent)}',
      '.tm-ls-s{position:relative;transform:translateZ(18px);font-size:12px;color:#9fb3d9;margin-top:3px;line-height:1.3;padding-right:4px}',
      '.tm-ls-k{position:absolute;left:16px;right:80px;top:12px;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;transform:translateZ(22px);font:700 10px/1 ui-monospace,Consolas,monospace;letter-spacing:2px;color:var(--hue);opacity:.85}',
      '.tm-ls-line{position:absolute;left:16px;right:80px;top:41px;height:1px;transform:translateZ(14px);background:linear-gradient(90deg,var(--hue),transparent);opacity:.55}',
      '@keyframes tm-ls-spin{to{--a:360deg}}@property --a{syntax:"<angle>";inherits:false;initial-value:0deg}',
      '@keyframes tm-ls-in{from{opacity:0;transform:rotateX(var(--rx)) rotateY(var(--ry)) translateZ(-120px) translateY(18px)}to{opacity:1}}',
      '@media (max-width:980px){#tm-ls-row{flex-wrap:wrap;gap:12px;perspective:900px}#tm-ls-row>#cfg-login-modal{order:2}.tm-ls-col{flex-direction:row;width:min(560px,100%);gap:10px}.tm-ls-col.L{order:1}.tm-ls-col.R{order:3}',
      ' .tm-ls-card{height:96px;padding:10px;--ry:0deg!important;--rx:8deg}.tm-ls-col.R .tm-ls-card{--rx:-8deg}.tm-ls-orb{width:36px;height:36px;font-size:19px;border-radius:11px;right:8px;top:8px}.tm-ls-orb img{width:22px;height:22px}',
      ' .tm-ls-t{font-size:13px;margin-top:38px}.tm-ls-s{display:none}.tm-ls-k{left:10px;right:50px;top:8px;font-size:8.5px;letter-spacing:.5px}.tm-ls-line{left:10px;right:50px;top:33px}}',
      // info window
      '#tm-ls-win{position:fixed;inset:0;z-index:3000;background:rgba(2,5,12,.72);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:max(10px,env(safe-area-inset-top)) 10px 10px;animation:tm-ls-fade .2s both}',
      '#tm-ls-win .p{width:min(860px,100%);max-height:calc(var(--cfg-vh,1vh) * 100 - 24px);display:flex;flex-direction:column;border-radius:18px;overflow:hidden;background:linear-gradient(180deg,#0c1424,#070a12);border:1px solid color-mix(in srgb,var(--hue) 55%,transparent);box-shadow:0 30px 80px rgba(0,0,0,.7),0 0 40px color-mix(in srgb,var(--hue) 22%,transparent)}',
      '#tm-ls-win .h{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(110,170,255,.18)}#tm-ls-win .h b{flex:1;font-size:17px;color:#fff}#tm-ls-win .h a{color:#9fc4ff;font-size:12px}',
      '#tm-ls-win .x{width:34px;height:34px;border-radius:50%;border:0;background:rgba(160,40,55,.9);color:#fff;font-weight:800;cursor:pointer}',
      '#tm-ls-win .b{overflow:auto;padding:12px 14px;color:#dfe9ff;font-size:14px;line-height:1.5}#tm-ls-win iframe{width:100%;height:min(74dvh,760px);border:0;display:block;background:#05070d}',
      '#tm-ls-win .rk{display:grid;grid-template-columns:42px 1fr auto auto auto;gap:6px 10px;align-items:center;font-size:13px}#tm-ls-win .rk .n{font-weight:700;color:#fff}#tm-ls-win .rk .m{color:#9fb3d9;font-size:11px}',
      '#tm-ls-win .rk .r{font-weight:800;text-align:center}#tm-ls-win .tabs{display:flex;gap:6px;margin-bottom:10px}#tm-ls-win .tabs button,#tm-ls-win .go{border:1px solid color-mix(in srgb,var(--hue) 60%,transparent);background:color-mix(in srgb,var(--hue) 16%,transparent);color:#fff;border-radius:10px;padding:7px 12px;font-weight:700;cursor:pointer}',
      '#tm-ls-win .tabs button.on{background:color-mix(in srgb,var(--hue) 40%,transparent)}#tm-ls-win ul{margin:6px 0 10px 18px;padding:0}#tm-ls-win li{margin:4px 0}',
      '#tm-ls-win .pr{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}#tm-ls-win .pr div{flex:1;min-width:180px;border:1px solid rgba(176,124,255,.4);border-radius:14px;padding:12px;background:rgba(176,124,255,.08);text-align:center}#tm-ls-win .pr b{font-size:24px;display:block;color:#fff}',
      // the centred atlas button under the sign-in box
      // a slim banner (like the “Now launching” bar, a little taller) under “New here?” — the logo above stays as it is
      '#tm-ls-atlas{display:block;width:100%;margin:8px 0 2px;padding:8px 10px;border-radius:10px;cursor:pointer;text-align:center;font:inherit;color:#bff3ff;background:linear-gradient(90deg,rgba(70,224,255,.16),rgba(120,90,255,.16));border:1px solid rgba(70,224,255,.45);transition:filter .15s,transform .15s}',
      '#tm-ls-atlas:hover,#tm-ls-atlas:focus-visible{filter:brightness(1.18);transform:translateY(-1px);outline:none}',
      '#tm-ls-shop{display:block;width:100%;margin:8px 0 2px;padding:8px 10px;border-radius:10px;cursor:pointer;text-align:center;font:inherit;color:#ffe9b0;background:linear-gradient(90deg,rgba(255,200,90,.18),rgba(170,90,255,.16));border:1px solid rgba(255,216,107,.55);transition:filter .15s,transform .15s}',
      '#tm-ls-shop:hover,#tm-ls-shop:focus-visible{filter:brightness(1.18);transform:translateY(-1px);outline:none}',
      '#tm-ls-shop .t{display:block;font-weight:800;font-size:12.5px;color:#ffe2a0}#tm-ls-shop .s{display:block;font-size:10.5px;color:#d9c79f;margin-top:2px;font-weight:600;line-height:1.35}',
      '#tm-ls-atlas .t{display:block;font-weight:800;font-size:12.5px;color:#d8f8ff}#tm-ls-atlas .s{display:block;font-size:10.5px;color:#9fc8dd;margin-top:2px;font-weight:600}',
      '@keyframes tm-ls-fade{from{opacity:0}}'
    ].join('\n');
    d.head.appendChild(s);
  }

  function card(c, i) {
    var b = d.createElement('button'); b.type = 'button'; b.className = 'tm-ls-card'; b.setAttribute('data-id', c.id); b.style.setProperty('--hue', c.hue); b.style.animationDelay = (0.08 * i + 0.1) + 's';
    b.innerHTML = '<span class="tm-ls-k" title="' + c.k + '">' + c.k + '</span><span class="tm-ls-line"></span><span class="tm-ls-orb">' + c.icon + '</span><div class="tm-ls-t">' + c.title + '</div><div class="tm-ls-s">' + c.sub + '</div>';
    var base = c.side === 'L' ? 16 : -16;
    b.addEventListener('pointermove', function (e) { if (w.innerWidth <= 980) return; var r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; b.style.setProperty('--ry', (base + x * 16).toFixed(1) + 'deg'); b.style.setProperty('--rx', (-y * 14).toFixed(1) + 'deg'); });
    b.addEventListener('pointerleave', function () { b.style.removeProperty('--ry'); b.style.removeProperty('--rx'); });
    b.onclick = function () { openInfo(c); };
    return b;
  }

  /* ── the info window ── */
  function win(c, head, bodyHtml) {
    var old = d.getElementById('tm-ls-win'); if (old) old.remove();
    var el = d.createElement('div'); el.id = 'tm-ls-win'; el.style.setProperty('--hue', c.hue);
    el.innerHTML = '<div class="p"><div class="h"><span style="font-size:22px">' + c.icon + '</span><b>' + c.title + '</b>' + (head || '') + '<button class="x" aria-label="Close">✕</button></div><div class="b">' + bodyHtml + '</div></div>';
    d.body.appendChild(el);
    var shut = function () { el.remove(); d.removeEventListener('keydown', esc1); }, esc1 = function (e) { if (e.key === 'Escape') shut(); };
    el.querySelector('.x').onclick = shut; el.addEventListener('click', function (e) { if (e.target === el) shut(); }); d.addEventListener('keydown', esc1);
    return el;
  }
  function page(c, url) { var el = win(c, '<a href="' + url + '" target="_blank" rel="noopener">Open full page ↗</a>', ''); var b = el.querySelector('.b'); b.style.padding = '0'; b.innerHTML = '<iframe src="' + url + '" title="' + esc(c.title) + '"></iframe>';
    var fr = b.querySelector('iframe'); fr.onload = function () { try { fr.contentDocument.querySelectorAll('a[href]').forEach(function (a) { var h = a.getAttribute('href') || ''; if (h.charAt(0) !== '#') a.target = '_blank'; }); } catch (_) {} };   // links inside open in a new tab, not inside this window
  }
  function signIn() { var el = d.getElementById('tm-ls-win'); if (el) el.remove(); var e = d.getElementById('cfg-login-email'); if (e) e.focus(); }

  function openInfo(c) {
    if (c.id === 'token') return page(c, './tokenomics.html');
    if (c.id === 'updates') return page(c, './updates.html');
    if (c.id === 'help') return page(c, './help.html');
    if (c.id === 'gembot') { if (w.TMGemBot) { w.TMGemBot.open('machine', { zTop: true, guide: true }); return; } return page(c, './gembot-manual.html'); }   // straight into the simulation with the guided tutorial
    if (c.id === 'rank') {
      var el = win(c, '', '<div class="tabs"><button class="on" data-k="xp">⭐ Experience</button><button data-k="gold">💰 Gold</button><button data-k="claims">🗺️ Claims</button></div><div id="tm-ls-rk">Loading the leaderboard…</div>');
      getJSON('/leaderboard').then(function (r) {
        var lists = { xp: (r.global && r.global.xp) || r.leaderboard || [], claims: (r.global && r.global.claims) || [] };
        lists.gold = (r.leaderboard || []).slice().sort(function (a, b) { return (b.gold || 0) - (a.gold || 0); });
        var medal = ['🥇', '🥈', '🥉'], draw = function (k) {
          el.querySelectorAll('[data-k]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-k') === k); });
          el.querySelector('#tm-ls-rk').innerHTML = '<div class="rk">' + lists[k].slice(0, 25).map(function (p, i) {
            return '<div class="r">' + (medal[i] || '#' + (i + 1)) + '</div><div><div class="n">' + esc(p.displayName || 'Miner') + '</div><div class="m">' + esc(p.levelName || '') + (p.level ? ' · level ' + p.level : '') + '</div></div>'
              + '<div>⭐ ' + fmt(p.xp) + '</div><div>💰 ' + fmt(p.gold) + '</div><div>🗺️ ' + fmt(p.plotCount) + '</div>'; }).join('') + '</div>'
            + '<div style="margin-top:12px"><button class="go" data-si>🔑 Sign in and climb the rankings</button></div>';
          var si = el.querySelector('[data-si]'); if (si) si.onclick = signIn;
        };
        el.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { draw(b.getAttribute('data-k')); }; });
        draw('xp');
      }).catch(function () { el.querySelector('#tm-ls-rk').textContent = 'Could not load the rankings right now.'; });
      return;
    }
    if (c.id === 'member') {
      var el2 = win(c, '', '<p style="margin-top:0">A <b>TerraMine Membership</b> opens the whole world and speeds everything up:</p><ul>'
        + ['📍 All US &amp; global rivers unlocked — claim anywhere on Earth', '⭐ +50% gold &amp; mineral yield on every mine and pan', '📈 +25% XP — level up faster', '⚡ 20% faster mining cooldowns',
          '🏷️ Buy &amp; sell in members-only river plots', '💎 Gem Mine access — the Crystal Cavern with emeralds, rubies &amp; diamonds', '👑 Crown badge on the map and in the rankings'].map(function (x) { return '<li>' + x + '</li>'; }).join('')
        + '</ul><div class="pr" id="tm-ls-pr"><div><span>Monthly</span><b>$20</b><span style="color:#9fb3d9;font-size:12px">per month</span></div><div><span>Yearly</span><b>$200</b><span style="color:#9fb3d9;font-size:12px">two months free</span></div><div><span>Hold Energy</span><b>Free</b><span style="color:#9fb3d9;font-size:12px">with $20+ of Energy in your linked wallet</span></div></div>'
        + '<p style="color:#9fb3d9;font-size:13px">Pay with PayPal from your Profile after you sign in, or link a Phantom or Solflare wallet holding $20 or more of ARAYA Energy (⚡) and membership switches on automatically.</p>'
        + '<button class="go" data-si>🔑 Sign in to become a member</button>');
      el2.querySelector('[data-si]').onclick = signIn;
      getJSON('/paypal/config').then(function (r) { var p = (r && r.products) || {}, m = p.membership_monthly, y = p.membership_yearly, box = el2.querySelector('#tm-ls-pr'); if (!box) return;
        if (m && m.usd) box.children[0].querySelector('b').textContent = '$' + Number(m.usd).toLocaleString(undefined, { maximumFractionDigits: 2 });
        if (y && y.usd) box.children[1].querySelector('b').textContent = '$' + Number(y.usd).toLocaleString(undefined, { maximumFractionDigits: 2 }); }).catch(function () {});
    }
  }

  /* ── put the panels around the sign-in box ── */
  function inject() {
    var ov = d.getElementById('cfg-login-overlay'), modal = d.getElementById('cfg-login-modal');
    if (!ov || !modal || d.getElementById('tm-ls-row')) return;
    css();
    var row = d.createElement('div'); row.id = 'tm-ls-row';
    var L = d.createElement('div'); L.className = 'tm-ls-col L'; var R = d.createElement('div'); R.className = 'tm-ls-col R';
    CARDS.forEach(function (c, i) { (c.side === 'L' ? L : R).appendChild(card(c, i)); });
    modal.parentNode.insertBefore(row, modal); row.appendChild(L); row.appendChild(modal); row.appendChild(R);
    // the Gem & Mineral Atlas — open to everyone, right under “New here?”
    if (!d.getElementById('tm-ls-atlas')) { var D0 = w.TMGemData, LC = w.TMGemLoc, nMin = D0 ? D0.list.length : 300, nLoc = LC ? LC.list.length : 100;
      var ab = d.createElement('button'); ab.type = 'button'; ab.id = 'tm-ls-atlas';
      ab.innerHTML = '<span class="t">💎 Explore the Gem &amp; Mineral Atlas &rarr;</span><span class="s">' + nMin + ' minerals · ' + nLoc + ' famous localities · free, no sign-in needed</span>';
      ab.onclick = function () { if (w.tmOpenAtlas) w.tmOpenAtlas(''); else page({ icon: '💎', title: 'Gem & Mineral Atlas', hue: '#46e0ff' }, './gem-atlas.html'); };
      var info = d.getElementById('cfg-auth-info'); if (info && info.parentNode === modal) info.insertAdjacentElement('afterend', ab); else { var em = d.getElementById('cfg-email-login-box'); if (em) em.parentNode.insertBefore(ab, em); else modal.appendChild(ab); } }
    // 🏛️ Merlin's Gem & Mineral Shop (Ryan 2026-10-20) — just above the Atlas: anyone can browse; bidding / buying needs an account
    if (!d.getElementById('tm-ls-shop')) { var sb = d.createElement('button'); sb.type = 'button'; sb.id = 'tm-ls-shop';
      sb.innerHTML = '<span class="t">🏛️ Merlin\'s Gem &amp; Mineral Shop &rarr;</span><span class="s">Real specimens from our collection, shipped to you — each comes with a one-of-one digital card and becomes a mineable resource in the game that pays you royalties. Browse free · sign in to bid or buy</span>';
      sb.onclick = function () { page({ icon: '🏛️', title: 'Merlin\'s Gem & Mineral Shop', hue: '#ffd86b' }, './specimen.html?view=shop'); };
      var at = d.getElementById('tm-ls-atlas'); if (at && at.parentNode) at.parentNode.insertBefore(sb, at); else modal.appendChild(sb); }
    liveKeys();
  }
  // live details in each card's top line: the current #1 miner and the newest game update
  function setKey(id, txt) { var b = d.querySelector('#tm-ls-row .tm-ls-card[data-id="' + id + '"] .tm-ls-k'); if (b && txt) { b.textContent = txt; b.title = txt; } }
  function liveKeys() {
    getJSON('/leaderboard').then(function (r) { var top = ((r.global && r.global.xp) || r.leaderboard || [])[0]; if (top) setKey('rank', '#1 ' + String(top.displayName || 'Miner').toUpperCase() + ' · LV ' + (top.level || 1)); }).catch(function () {});
    fetch('./updates.html', { cache: 'no-cache' }).then(function (r) { return r.text(); }).then(function (t) {
      var m = t.match(/<div class="rel">\s*<h2>([^<]+)<\/h2>\s*<div class="date">([^<]+)</); if (!m) return;
      var title = m[1].replace(/&amp;/g, '&').replace(/^[^A-Za-z0-9]+/, '').trim(), date = m[2].replace(/,?\s*\d{4}$/, '').trim();
      setKey('updates', 'NEW ' + date.toUpperCase() + ' · ' + title.toUpperCase());
    }).catch(function () {});
  }
  var mo = new MutationObserver(function () { if (d.getElementById('cfg-login-overlay') && !d.getElementById('tm-ls-row')) inject(); });
  function boot() { inject(); mo.observe(d.body, { childList: true, subtree: false }); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
  w.TMLoginShowcase = { inject: inject, open: function (id) { var c = CARDS.filter(function (x) { return x.id === id; })[0]; if (c) openInfo(c); } };
})(window, document);
