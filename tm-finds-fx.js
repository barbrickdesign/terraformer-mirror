/* ─────────────────────────────────────────────────────────────────────────────
   tm-finds-fx.js — the fun part of geodes and treasure chests.
   • Geode: strike it with the rock hammer (three good hits) — cracks spread, it splits open and the
     crystal-lined cavity is revealed, then the rough stones inside come out.
   • Treasure chest: put the key in the lock and turn it — the lid swings open, light pours out,
     coins and sparkles burst and the cut gemstones rise up.
   • On sign-in: a popup if you found geodes or chests today (or your free daily geode is waiting).
   TMFindsFX.geode({ name, icon, tier, request: () => Promise<result>, done(result) })
   TMFindsFX.chest({ name, icon, tier, request: () => Promise<result>, done(result) })
   TMFindsFX.notice(findsState, { open() })   — the sign-in popup
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMFindsFX) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return (Number(n) || 0).toLocaleString(); }
  function css() {
    if (d.getElementById('tmfx-css')) return; var s = d.createElement('style'); s.id = 'tmfx-css';
    s.textContent = [
      '#tmfx{position:fixed;inset:0;z-index:100950;background:radial-gradient(ellipse at 50% 40%,rgba(40,30,70,.92),rgba(3,3,8,.97));display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;color:#f3e6c4;animation:tmfxIn .25s ease-out}',
      '@keyframes tmfxIn{from{opacity:0}}',
      '#tmfx .box{width:min(520px,96vw);text-align:center;position:relative;margin:auto}',
      // phones: the overlay scrolls (never clips the top or bottom) and the Collect button stays on screen
      '#tmfx{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:max(10px,env(safe-area-inset-top)) 8px max(14px,env(safe-area-inset-bottom));box-sizing:border-box}',
      '#tmfx .out .btn{position:sticky;bottom:max(10px,env(safe-area-inset-bottom));z-index:6}',
      '@media (max-height:820px){#tmfx .stage{height:min(300px,36vh)}#tmfx h3{font-size:18px}#tmfx .card{min-width:104px;padding:7px 6px}#tmfx .card .i{font-size:28px}}',
      '@media (max-height:620px){#tmfx .stage{height:min(240px,30vh)}}',
      '#tmfx h3{margin:0 0 4px;font-size:20px;color:#ffd86b;text-shadow:0 0 14px rgba(255,216,107,.5)}#tmfx .hint{font-size:14px;color:#cfd6ff;min-height:20px;margin:4px 0 6px}',
      '#tmfx .stage{position:relative;height:300px;margin:0 auto;width:100%;user-select:none;-webkit-user-select:none;touch-action:manipulation}',
      '#tmfx .x{position:absolute;right:-6px;top:-6px;width:40px;height:40px;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:rgba(0,0,0,.4);color:#fff;font-size:18px;cursor:pointer;z-index:9}',
      '#tmfx .btn{margin-top:10px;padding:11px 22px;border-radius:12px;border:1px solid #ffd86b;background:linear-gradient(#ffd86b,#d9a520);color:#2a1b00;font-weight:900;font-size:15px;cursor:pointer;box-shadow:0 4px 18px rgba(255,200,60,.35)}',
      '#tmfx .loot{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:8px}',
      '#tmfx .card{min-width:120px;max-width:160px;padding:9px 8px;border-radius:12px;background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(0,0,0,.35));border:1px solid rgba(255,216,107,.55);box-shadow:0 0 18px rgba(255,216,107,.25);animation:tmfxCard .6s cubic-bezier(.2,1.4,.4,1) both}',
      '#tmfx .card .i{font-size:34px;filter:drop-shadow(0 0 8px rgba(255,255,255,.6))}#tmfx .card b{display:block;font-size:12.5px;color:#fff;margin:3px 0 2px}#tmfx .card span{display:block;font-size:11px;color:#c9bfa4}#tmfx .card .g{color:#ffd86b;font-weight:700}',
      '@keyframes tmfxCard{from{transform:translateY(40px) scale(.4);opacity:0}}',
      /* geode */
      '#tmfx .rock{position:absolute;left:50%;top:50%;width:210px;height:190px;margin:-95px 0 0 -105px;cursor:pointer;transition:transform .5s cubic-bezier(.3,1.2,.5,1),opacity .4s}',
      '#tmfx .rock.shake{animation:tmfxShake .28s}@keyframes tmfxShake{25%{transform:translate(-7px,3px) rotate(-3deg)}50%{transform:translate(6px,-2px) rotate(2deg)}75%{transform:translate(-3px,2px) rotate(-1deg)}}',
      '#tmfx .hammer{position:absolute;left:50%;top:50%;width:120px;height:120px;margin:-150px 0 0 40px;transform-origin:85% 85%;transform:rotate(35deg);pointer-events:none;transition:transform .12s ease-in;filter:drop-shadow(0 6px 8px rgba(0,0,0,.6))}',
      '#tmfx .hammer.hit{transform:rotate(-38deg);transition:transform .09s ease-in}',
      '#tmfx .half{position:absolute;left:50%;top:50%;width:200px;height:200px;margin:-100px 0 0 -100px;opacity:0;transition:transform .9s cubic-bezier(.2,1.2,.4,1),opacity .2s}',
      '#tmfx .split .half{opacity:1}#tmfx .split .half.l{transform:translateX(-64px) rotate(-10deg) scale(1.12)}#tmfx .split .half.r{transform:translateX(64px) rotate(10deg) scale(1.12)}#tmfx .split .rock{opacity:0;transform:scale(1.15)}#tmfx .split .hammer{opacity:0;transition:opacity .3s}',
      '#tmfx .glow{position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px;border-radius:50%;box-shadow:0 0 0 0 rgba(255,255,255,0);transition:box-shadow 1s}',
      '#tmfx .split .glow{box-shadow:0 0 120px 70px var(--gc,rgba(190,140,255,.45))}',
      '#tmfx .dust{position:absolute;width:6px;height:6px;border-radius:50%;background:#bba68a;pointer-events:none;animation:tmfxDust .7s ease-out forwards}@keyframes tmfxDust{to{transform:translate(var(--dx),var(--dy)) scale(.2);opacity:0}}',
      '#tmfx .spark{position:absolute;width:10px;height:10px;pointer-events:none;background:radial-gradient(circle,#fff 0,#fff 20%,var(--sc,#ffe680) 45%,transparent 70%);border-radius:50%;animation:tmfxSpark 1.1s ease-out forwards}',
      '@keyframes tmfxSpark{0%{transform:translate(0,0) scale(.2);opacity:1}70%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(1.3);opacity:0}}',
      '#tmfx .twinkle{position:absolute;width:14px;height:14px;pointer-events:none;animation:tmfxTw 1.6s ease-in-out infinite}#tmfx .twinkle:before,#tmfx .twinkle:after{content:"";position:absolute;left:50%;top:0;width:2px;height:100%;margin-left:-1px;background:linear-gradient(transparent,#fff,transparent)}#tmfx .twinkle:after{transform:rotate(90deg)}',
      '@keyframes tmfxTw{0%,100%{transform:scale(.2) rotate(0);opacity:0}50%{transform:scale(1) rotate(45deg);opacity:1}}',
      /* chest */
      '#tmfx .chest{position:absolute;left:50%;top:58%;width:220px;height:150px;margin:-60px 0 0 -110px;perspective:600px}',
      '#tmfx .base{position:absolute;left:0;right:0;bottom:0;height:96px;border-radius:6px 6px 10px 10px;background:repeating-linear-gradient(90deg,#7a4a22 0 22px,#6a3e1b 22px 24px),#7a4a22;box-shadow:inset 0 -14px 20px rgba(0,0,0,.45),0 14px 24px rgba(0,0,0,.6);border:3px solid #3d220c}',
      '#tmfx .band{position:absolute;top:0;bottom:0;width:16px;background:linear-gradient(90deg,#b98a2a,#ffe08a,#b98a2a);box-shadow:0 0 4px rgba(0,0,0,.6)}',
      '#tmfx .plate{position:absolute;left:50%;top:-6px;width:38px;height:46px;margin-left:-19px;border-radius:6px;background:radial-gradient(circle at 40% 30%,#fff3b0,#d9a520 55%,#8a6210);box-shadow:0 2px 6px rgba(0,0,0,.6);z-index:5}',
      '#tmfx .keyhole{position:absolute;left:50%;top:12px;width:9px;height:18px;margin-left:-4.5px;background:#1a1006;border-radius:5px 5px 2px 2px;clip-path:polygon(15% 0,85% 0,85% 45%,100% 100%,0 100%,15% 45%)}',
      '#tmfx .lid{position:absolute;left:-4px;right:-4px;top:0;height:62px;transform-origin:50% 0;transform:rotateX(0deg);transition:transform 1.1s cubic-bezier(.3,1.3,.5,1);border-radius:60px 60px 6px 6px/26px 26px 6px 6px;background:repeating-linear-gradient(90deg,#8a5428 0 22px,#74431d 22px 24px),#8a5428;border:3px solid #3d220c;box-shadow:inset 0 10px 16px rgba(255,255,255,.12),inset 0 -8px 12px rgba(0,0,0,.4);z-index:4}',
      '#tmfx .open .lid{transform:rotateX(118deg)}',
      '#tmfx .inside{position:absolute;left:8px;right:8px;top:52px;height:30px;border-radius:4px;background:radial-gradient(ellipse at 50% 100%,#fff6c8,#ffcf4a 40%,#7a4a22 80%);opacity:0;transition:opacity .6s .3s}',
      '#tmfx .open .inside{opacity:1}',
      '#tmfx .rays{position:absolute;left:50%;top:50px;width:520px;height:520px;margin:-260px 0 0 -260px;border-radius:50%;background:repeating-conic-gradient(rgba(255,230,140,.32) 0 8deg,transparent 8deg 22deg);-webkit-mask:radial-gradient(circle,#000 10%,transparent 62%);mask:radial-gradient(circle,#000 10%,transparent 62%);opacity:0;transform:scale(.3);transition:opacity .8s .2s,transform 1.2s .2s;animation:tmfxSpin 9s linear infinite;pointer-events:none}',
      '#tmfx .open .rays{opacity:1;transform:scale(1)}@keyframes tmfxSpin{to{rotate:360deg}}',
      '#tmfx .key{position:absolute;left:calc(50% + 120px);top:calc(58% + 30px);width:70px;height:28px;cursor:pointer;transition:left .7s cubic-bezier(.3,1.2,.5,1),top .7s cubic-bezier(.3,1.2,.5,1),transform .5s,opacity .4s;transform-origin:95% 50%;z-index:6;filter:drop-shadow(0 3px 6px rgba(0,0,0,.6));animation:tmfxBob 1.2s ease-in-out infinite}',
      '#tmfx .key.in{left:calc(50% - 66px);top:calc(58% - 12px);animation:none}#tmfx .key.turn{transform:perspective(200px) rotateX(78deg)}',
      '@keyframes tmfxBob{50%{transform:translateY(-6px) rotate(-6deg)}}',
      '#tmfx .coin{position:absolute;left:50%;top:52%;font-size:22px;pointer-events:none;animation:tmfxCoin 1.4s cubic-bezier(.2,.8,.4,1) forwards}',
      '@keyframes tmfxCoin{0%{transform:translate(0,0) scale(.3);opacity:0}15%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--r)) scale(1);opacity:0}}',
      /* sign-in notice */
      '#tmfx .note{background:linear-gradient(180deg,#22283d,#141826);border:1px solid rgba(255,216,107,.5);border-radius:16px;padding:18px;box-shadow:0 10px 40px rgba(0,0,0,.6)}',
      '#tmfx .note .ic{font-size:44px;animation:tmfxBob 1.4s ease-in-out infinite;display:inline-block}#tmfx .note ul{list-style:none;padding:0;margin:8px 0;font-size:14px}#tmfx .note li{margin:4px 0}',
      '#tmfx .ghost{margin-left:8px;padding:11px 18px;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:transparent;color:#ddd;font-weight:700;cursor:pointer}'
    ].join('\n');
    d.head.appendChild(s);
  }
  /* tiny sound effects with the Web Audio API (no files) */
  var AC = null;
  function snd(kind) {
    try { AC = AC || new (w.AudioContext || w.webkitAudioContext)(); var t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.connect(g); g.connect(AC.destination);
      if (kind === 'hit') { o.type = 'square'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.start(t); o.stop(t + 0.16); }
      else if (kind === 'crack') { var nb = AC.createBuffer(1, AC.sampleRate * 0.35, AC.sampleRate), ch = nb.getChannelData(0); for (var i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 3); var src = AC.createBufferSource(); src.buffer = nb; var f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; src.connect(f); f.connect(g); g.gain.setValueAtTime(0.5, t); src.start(t); return; }
      else if (kind === 'click') { o.type = 'triangle'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(300, t + 0.06); g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08); o.start(t); o.stop(t + 0.09); }
      else { [0, 0.08, 0.16, 0.26].forEach(function (dt, i) { var o2 = AC.createOscillator(), g2 = AC.createGain(); o2.connect(g2); g2.connect(AC.destination); o2.type = 'sine'; o2.frequency.value = [880, 1175, 1480, 1760][i]; g2.gain.setValueAtTime(0.12, t + dt); g2.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.35); o2.start(t + dt); o2.stop(t + dt + 0.4); }); }
    } catch (_) {}
  }
  function vib(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {} }
  var root = null;
  function close() { if (root) { if (root._dispose) try { root._dispose(); } catch (_) {} root.remove(); root = null; } }
  function shell(title, hint) {
    css(); close();
    root = d.createElement('div'); root.id = 'tmfx';
    root.innerHTML = '<div class="box"><button class="x" aria-label="Close">✕</button><h3>' + title + '</h3><div class="hint">' + hint + '</div><div class="stage"></div><div class="out"></div></div>';
    d.body.appendChild(root); root.querySelector('.x').onclick = close;
    return { stage: root.querySelector('.stage'), hint: root.querySelector('.hint'), out: root.querySelector('.out') };
  }
  function burst(stage, x, y, n, cls, colors, spread) {
    for (var i = 0; i < n; i++) { var e = d.createElement('div'); e.className = cls; var a = Math.random() * Math.PI * 2, r = (spread || 120) * (0.4 + Math.random() * 0.8);
      e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.setProperty('--dx', (Math.cos(a) * r).toFixed(0) + 'px'); e.style.setProperty('--dy', (Math.sin(a) * r - (cls === 'spark' ? 30 : 0)).toFixed(0) + 'px');
      if (colors) e.style.setProperty('--sc', colors[i % colors.length]); e.style.animationDelay = (Math.random() * 0.25).toFixed(2) + 's';
      stage.appendChild(e); setTimeout(function (el) { return function () { el.remove(); }; }(e), 1600); }
  }
  function twinkles(stage, n, w0, h0) { for (var i = 0; i < n; i++) { var t = d.createElement('div'); t.className = 'twinkle'; t.style.left = (w0 / 2 + (Math.random() - 0.5) * 300) + 'px'; t.style.top = (h0 / 2 + (Math.random() - 0.5) * 230) + 'px'; t.style.animationDelay = (Math.random() * 1.6).toFixed(2) + 's'; stage.appendChild(t); } }
  function cards(out, loot, gold) {
    out.innerHTML = '<div class="loot">' + (loot || []).map(function (l, i) {
      return '<div class="card" style="animation-delay:' + (0.15 + i * 0.25) + 's"><div class="i">' + ((w.tmGemImg && w.tmGemImg(l, 56)) || (l.icon || '💎')) + '</div><b>' + esc(l.name) + '</b><span>' + (l.roughCarats ? l.roughCarats + ' ct rough' : l.carats ? l.carats + ' ct' : '') + (l.qualityLabel ? ' · ' + esc(l.qualityLabel) : l.quality ? ' · grade ' + esc(l.quality) : '') + '</span>' + (l.goldValue ? '<span class="g">' + fmt(l.goldValue) + ' gold value</span>' : '') + '</div>';
    }).join('') + (gold ? '<div class="card" style="animation-delay:' + (0.15 + (loot || []).length * 0.25) + 's"><div class="i">💰</div><b>' + fmt(gold) + ' gold</b><span>straight to your purse</span></div>' : '') + '</div>';
  }

  /* ── the geode ── */
  var CAVITY = { 1: ['#f4f7ff', '#cfd9ea', 'rgba(220,235,255,.5)'], 2: ['#c99cff', '#7d3fd0', 'rgba(190,140,255,.55)'], 3: ['#9df0ff', '#ff8ad8', 'rgba(255,190,120,.55)'] };
  function rockSvg(cracks) {
    var c = cracks.map(function (p) { return '<polyline points="' + p + '" fill="none" stroke="#1b130a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>'; }).join('');
    return '<svg viewBox="0 0 210 190" width="210" height="190"><defs><radialGradient id="rk" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#c2ab8a"/><stop offset=".55" stop-color="#8a7356"/><stop offset="1" stop-color="#4c3d2c"/></radialGradient>'
      + '<pattern id="pk" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="3" cy="4" r="1.3" fill="rgba(0,0,0,.18)"/><circle cx="10" cy="11" r="1" fill="rgba(255,255,255,.12)"/></pattern></defs>'
      + '<path d="M38 40 C70 6 150 2 182 40 C212 76 204 140 168 168 C130 196 62 192 30 158 C2 128 6 72 38 40Z" fill="url(#rk)" stroke="#33281c" stroke-width="3"/>'
      + '<path d="M38 40 C70 6 150 2 182 40 C212 76 204 140 168 168 C130 196 62 192 30 158 C2 128 6 72 38 40Z" fill="url(#pk)"/>' + c + '</svg>'; }
  function halfSvg(side, tier) {   // a geode half seen face-on: rind, banded agate, crystals pointing to the centre
    var C = CAVITY[tier] || CAVITY[1], cr = '';
    for (var i = 0; i < 26; i++) { var a = i / 26 * Math.PI * 2, r0 = 58, r1 = 26 + (i * 37 % 13), x0 = 100 + Math.cos(a) * r0, y0 = 100 + Math.sin(a) * r0, x1 = 100 + Math.cos(a) * r1, y1 = 100 + Math.sin(a) * r1, px = -Math.sin(a) * 7, py = Math.cos(a) * 7;
      cr += '<polygon points="' + (x0 + px).toFixed(1) + ',' + (y0 + py).toFixed(1) + ' ' + x1.toFixed(1) + ',' + y1.toFixed(1) + ' ' + (x0 - px).toFixed(1) + ',' + (y0 - py).toFixed(1) + '" fill="url(#cg' + side + ')" stroke="rgba(255,255,255,.55)" stroke-width=".8"/>'; }
    var clip = side === 'l' ? 'M0 0 H104 L96 40 L108 80 L94 120 L106 160 L98 200 H0Z' : 'M104 0 H200 V200 H98 L106 160 L94 120 L108 80 L96 40Z';
    return '<svg viewBox="0 0 200 200" width="200" height="200"><defs><clipPath id="hc' + side + '"><path d="' + clip + '"/></clipPath><linearGradient id="cg' + side + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="' + C[0] + '"/><stop offset="1" stop-color="' + C[1] + '"/></linearGradient>'
      + '<radialGradient id="cv' + side + '"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="' + C[0] + '"/><stop offset="1" stop-color="' + C[1] + '"/></radialGradient></defs>'
      + '<g clip-path="url(#hc' + side + ')"><circle cx="100" cy="100" r="92" fill="#6b5a44" stroke="#3a2d1f" stroke-width="4"/><circle cx="100" cy="100" r="80" fill="#d8d2c4"/><circle cx="100" cy="100" r="74" fill="#9db3c9"/><circle cx="100" cy="100" r="68" fill="#e9eef2"/><circle cx="100" cy="100" r="62" fill="url(#cv' + side + ')"/>' + cr
      + '<circle cx="100" cy="100" r="18" fill="' + C[2] + '"/></g></svg>'; }
  function hammerSvg() { return '<svg viewBox="0 0 120 120" width="120" height="120"><rect x="58" y="34" width="10" height="82" rx="4" fill="#8b5a2b" stroke="#4a2c12" stroke-width="2" transform="rotate(-45 63 75)"/><g transform="rotate(-45 63 75)"><rect x="34" y="14" width="58" height="24" rx="4" fill="#9aa1a9" stroke="#3d4248" stroke-width="2"/><rect x="34" y="14" width="58" height="8" rx="3" fill="#c9cfd6"/><rect x="86" y="18" width="10" height="16" fill="#6f767e"/></g></svg>'; }
  function geode2d(o, ui) {
    ui.hint.textContent = 'Tap the geode to strike it with your rock hammer!';
    var stage = ui.stage, W0 = stage.clientWidth || 480, H0 = 300, hits = 0, need = 3, result = null, failed = null, busy = false, cracks = [];
    stage.innerHTML = '<div class="glow" style="--gc:' + (CAVITY[o.tier] || CAVITY[1])[2] + '"></div><div class="half l">' + halfSvg('l', o.tier) + '</div><div class="half r">' + halfSvg('r', o.tier) + '</div><div class="rock">' + rockSvg([]) + '</div><div class="hammer">' + hammerSvg() + '</div>';
    var rock = stage.querySelector('.rock'), ham = stage.querySelector('.hammer');
    var CR = ['105,4 98,40 110,70 100,96', '100,96 92,124 104,150 96,186', '100,96 70,90 44,104 20,98', '100,96 132,88 160,106 196,96', '98,40 78,30 60,40', '104,150 130,160 150,176'];
    var revealed = false;
    function reveal() {
      if (revealed) return; revealed = true;
      stage.classList.add('split'); snd('chime'); vib([30, 40, 60]);
      burst(stage, W0 / 2, H0 / 2, 26, 'spark', ['#fff7b0', (CAVITY[o.tier] || CAVITY[1])[0], '#ffffff'], 170); twinkles(stage, 10, W0, H0);
      ui.hint.innerHTML = result ? 'It was full of crystals — and these rough stones were inside!' : '';
      setTimeout(function () { if (result) { cards(ui.out, result.loot); ui.out.insertAdjacentHTML('beforeend', '<button class="btn">✨ Collect</button>'); ui.out.querySelector('.btn').onclick = function () { close(); if (o.done) o.done(result); }; } }, 650);
    }
    function strike() {
      if (busy || hits >= need) return; busy = true; hits++;
      if (hits === 1 && o.request) o.request().then(function (r) { result = r; if (hits >= need) reveal(); }).catch(function (e) { failed = e; ui.hint.innerHTML = '<span style="color:#ff9a9a">' + esc((e && e.message) || 'Could not crack it') + '</span>'; });
      ham.classList.add('hit'); snd('hit'); vib(25);
      setTimeout(function () {
        ham.classList.remove('hit'); rock.classList.remove('shake'); void rock.offsetWidth; rock.classList.add('shake');
        cracks = CR.slice(0, hits * 2); rock.innerHTML = rockSvg(cracks);
        var rr = rock.getBoundingClientRect(), sr = stage.getBoundingClientRect(); burst(stage, rr.left - sr.left + rr.width * 0.6, rr.top - sr.top + 20, 12, 'dust', null, 70);
        ui.hint.textContent = hits < need ? ['Good hit! Again!', 'It\'s cracking — one more!'][hits - 1] : 'It splits…';
        busy = false;
        if (hits >= need && !failed) { if (result) setTimeout(reveal, 250); else ui.hint.textContent = 'It splits… (opening)'; }
      }, 110);
    }
    rock.onclick = strike; stage.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') strike(); });
    if (o.auto) { var t = 0; (function step() { if (!root || hits >= need) return; strike(); t++; setTimeout(step, 500); })(); }
  }

  /* ── the treasure chest ── */
  function keySvg() { return '<svg viewBox="0 0 70 28" width="70" height="28"><defs><linearGradient id="kg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#e3b33a"/><stop offset="1" stop-color="#8a6210"/></linearGradient></defs><circle cx="13" cy="14" r="11" fill="url(#kg)" stroke="#6b4a0a" stroke-width="2"/><circle cx="13" cy="14" r="4.5" fill="#20160a"/><rect x="22" y="11" width="44" height="6" rx="2" fill="url(#kg)" stroke="#6b4a0a" stroke-width="1.5"/><rect x="52" y="17" width="5" height="8" fill="url(#kg)" stroke="#6b4a0a" stroke-width="1"/><rect x="60" y="17" width="5" height="6" fill="url(#kg)" stroke="#6b4a0a" stroke-width="1"/></svg>'; }
  var CHEST_TINT = { 1: '', 2: 'filter:saturate(.4) brightness(.85)', 3: 'filter:saturate(.2) brightness(1.25) hue-rotate(180deg)', 4: 'filter:saturate(1.6) brightness(1.15) hue-rotate(-12deg)' };
  function chest2d(o, ui) {
    ui.hint.textContent = 'Tap the key to put it in the lock.';
    var stage = ui.stage, W0 = stage.clientWidth || 480, H0 = 300, step = 0, result = null;
    stage.innerHTML = '<div class="rays"></div><div class="chest" style="' + (CHEST_TINT[o.tier] || '') + '"><div class="base"><div class="band" style="left:22px"></div><div class="band" style="right:22px"></div><div class="inside"></div></div><div class="lid"><div class="band" style="left:18px"></div><div class="band" style="right:18px"></div></div><div class="plate" style="top:44px"><div class="keyhole"></div></div></div><div class="key">' + keySvg() + '</div>';
    var key = stage.querySelector('.key'), ch = stage.querySelector('.chest');
    function open() {
      stage.classList.add('open'); ch.classList.add('open'); stage.querySelector('.rays').parentNode.classList.add('open'); snd('chime'); vib([20, 30, 80]);
      key.style.opacity = '0';
      setTimeout(function () {
        burst(stage, W0 / 2, H0 * 0.5, 30, 'spark', ['#fff7b0', '#ffd86b', '#ffffff', '#9fe7ff'], 190); twinkles(stage, 12, W0, H0);
        for (var i = 0; i < 16; i++) { var c = d.createElement('div'); c.className = 'coin'; c.textContent = i % 4 === 0 ? '💎' : '⚡'; var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, r = 120 + Math.random() * 110;
          c.style.setProperty('--dx', (Math.cos(a) * r).toFixed(0) + 'px'); c.style.setProperty('--dy', (Math.sin(a) * r).toFixed(0) + 'px'); c.style.setProperty('--r', ((Math.random() - 0.5) * 720).toFixed(0) + 'deg'); c.style.animationDelay = (Math.random() * 0.35).toFixed(2) + 's'; stage.appendChild(c); }
        ui.hint.textContent = 'Treasure!';
        cards(ui.out, result.loot, result.bonusGold);
        if (result.goldCapped) ui.out.insertAdjacentHTML('beforeend', '<div style="font-size:12px;color:#ff9a9a;margin-top:4px">Some gold didn\'t fit — your storage is full.</div>');
        ui.out.insertAdjacentHTML('beforeend', '<button class="btn">✨ Collect</button>'); ui.out.querySelector('.btn').onclick = function () { close(); if (o.done) o.done(result); };
      }, 550);
    }
    function turn() { if (step !== 1) return; step = 2; key.classList.add('turn'); snd('click'); vib(15); ui.hint.textContent = 'Click… the lock opens!';
      var go = function () { setTimeout(open, 450); }; if (result) go(); else { ui.hint.textContent = 'Click… (the lock is stiff)'; var iv = setInterval(function () { if (!root) return clearInterval(iv); if (result) { clearInterval(iv); go(); } }, 120); } }
    key.onclick = function () {
      if (step === 0) { step = 1; key.classList.add('in'); snd('click'); ui.hint.textContent = 'Now tap the key to turn it.';
        if (o.request) o.request().then(function (r) { result = r; }).catch(function (e) { step = 9; ui.hint.innerHTML = '<span style="color:#ff9a9a">' + esc((e && e.message) || 'Could not open it') + '</span>'; });
      } else turn(); };
    ch.onclick = function () { if (step === 1) turn(); else if (step === 0) key.onclick(); };
    if (o.auto) { setTimeout(function () { key.onclick(); setTimeout(function () { key.onclick(); }, 900); }, 400); }
  }

  /* ═════════════ 3D versions (Three.js): real lighting, shadows, reflections and physics ═════════════ */
  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', _thr = null;
  function loadThree(ms) {
    if (w.THREE) return Promise.resolve(w.THREE);
    if (!_thr) _thr = new Promise(function (ok, no) { var s = d.createElement('script'); s.src = THREE_URL; s.onload = function () { ok(w.THREE); }; s.onerror = no; d.head.appendChild(s); });
    return Promise.race([_thr, new Promise(function (_, no) { setTimeout(function () { no(new Error('slow')); }, ms || 4000); })]);
  }
  function webgl() { try { var c = d.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (_) { return false; } }
  // value noise + fbm (for the rock surface)
  function h3(x, y, z) { var h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; }
  function vn(x, y, z) { var X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
    function L(a, b, t) { return a + (b - a) * t; }
    return L(L(L(h3(X, Y, Z), h3(X + 1, Y, Z), sx), L(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), sx), sy), L(L(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), sx), L(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), sx), sy), sz); }
  function fbm(x, y, z, o) { var a = 0.5, f = 1, s = 0; for (var i = 0; i < (o || 4); i++) { s += a * vn(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return s; }
  function ease(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function backOut(k) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); }
  /* a small studio: renderer, camera, soft lights, a shadow on the floor and an environment for reflections */
  function studio(T, stage, H) {
    var W = stage.clientWidth || 480; stage.style.height = H + 'px'; stage.innerHTML = '';
    var R = new T.WebGLRenderer({ antialias: true, alpha: true }); R.setPixelRatio(Math.min(2, w.devicePixelRatio || 1)); R.setSize(W, H);
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.localClippingEnabled = true;
    if ('outputEncoding' in R) R.outputEncoding = T.sRGBEncoding; if (T.ACESFilmicToneMapping) { R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.1; }
    R.domElement.style.cssText = 'display:block;width:100%;height:' + H + 'px;cursor:pointer;touch-action:manipulation';
    stage.appendChild(R.domElement);
    var sc = new T.Scene(), cam = new T.PerspectiveCamera(36, W / H, 0.05, 50);
    // environment: a warm/cool gradient dome with two soft boxes, prefiltered for reflections
    try { var es = new T.Scene(), g = new T.SphereGeometry(10, 32, 16), col = [], p = g.attributes.position;
      for (var i = 0; i < p.count; i++) { var y = p.getY(i) / 10, c = new T.Color().setHSL(0.6 - y * 0.08, 0.35, 0.12 + Math.max(0, y) * 0.55); col.push(c.r, c.g, c.b); }
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); es.add(new T.Mesh(g, new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true })));
      [[4, 5, 4], [-5, 3, -2]].forEach(function (q) { var b = new T.Mesh(new T.PlaneGeometry(4, 3), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide })); b.position.set(q[0], q[1], q[2]); b.lookAt(0, 0, 0); es.add(b); });
      var pm = new T.PMREMGenerator(R); sc.environment = pm.fromScene(es, 0.04).texture; pm.dispose(); } catch (_) {}
    sc.add(new T.HemisphereLight(0xdfe6ff, 0x2a1d12, 0.55));
    var key = new T.DirectionalLight(0xfff1dc, 1.6); key.position.set(2.5, 4.2, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 4; key.shadow.bias = -0.0005;
    var sc0 = key.shadow.camera; sc0.left = sc0.bottom = -3; sc0.right = sc0.top = 3; sc0.near = 0.5; sc0.far = 12; sc.add(key);
    var rim = new T.DirectionalLight(0x9ab8ff, 0.7); rim.position.set(-3, 2, -3); sc.add(rim);
    var floor = new T.Mesh(new T.CircleGeometry(4, 48), new T.ShadowMaterial({ opacity: 0.45 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
    var tw = [], raf = 0, alive = true, last = performance.now(), frameFns = [];
    function tween(dur, fn, done, delay) { tw.push({ t0: performance.now() + (delay || 0), dur: dur, fn: fn, done: done }); }
    function loop(t) { if (!alive) return; raf = requestAnimationFrame(loop); var dt = Math.min(0.05, (t - last) / 1000); last = t;
      for (var i = tw.length - 1; i >= 0; i--) { var a = tw[i]; if (t < a.t0) continue; var k = Math.min(1, (t - a.t0) / a.dur); a.fn(k); if (k >= 1) { tw.splice(i, 1); if (a.done) a.done(); } }
      frameFns.forEach(function (f) { f(dt, t / 1000); }); R.render(sc, cam); }
    raf = requestAnimationFrame(loop);
    function dispose() { alive = false; cancelAnimationFrame(raf); sc.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(function (m) { for (var k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); }); }); R.dispose(); if (R.forceContextLoss) R.forceContextLoss(); }
    if (root) root._dispose = dispose;
    return { T: T, R: R, sc: sc, cam: cam, floor: floor, tween: tween, onFrame: function (f) { frameFns.push(f); }, W: W, H: H };
  }
  function canvasTex(T, wd, ht, draw) { var c = d.createElement('canvas'); c.width = wd; c.height = ht; draw(c.getContext('2d'), wd, ht); var t = new T.CanvasTexture(c); if ('encoding' in t) t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
  function glowTex(T, rgb) { return canvasTex(T, 128, 128, function (x, W) { var g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(' + rgb + ',.9)'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); x.fillStyle = g; x.fillRect(0, 0, W, W);
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 2; x.beginPath(); x.moveTo(64, 6); x.lineTo(64, 122); x.moveTo(6, 64); x.lineTo(122, 64); x.stroke(); }); }
  function smoothNormals(T, g) {   // averaged normals for a non-indexed mesh (shared positions → same normal)
    var p = g.attributes.position, n = new Float32Array(p.count * 3), map = {}, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), fn = new T.Vector3();
    function key(i) { return Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4); }
    for (var i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); fn.subVectors(c, b).cross(b.clone().sub(a)).normalize();
      for (var j = 0; j < 3; j++) { var k = key(i + j), m = map[k] || (map[k] = [0, 0, 0]); m[0] += fn.x; m[1] += fn.y; m[2] += fn.z; } }
    for (var q = 0; q < p.count; q++) { var v = map[key(q)], l = Math.hypot(v[0], v[1], v[2]) || 1; n[q * 3] = v[0] / l; n[q * 3 + 1] = v[1] / l; n[q * 3 + 2] = v[2] / l; }
    g.setAttribute('normal', new T.BufferAttribute(n, 3)); }
  /* physics bits: rock chips / coins that fly, spin, fall and bounce on the floor */
  function debris(S, mesh, n, opts) {
    var T = S.T, list = [], m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3();
    var im = new T.InstancedMesh(mesh.geometry, mesh.material, n); im.castShadow = true; im.frustumCulled = false; S.sc.add(im);
    for (var i = 0; i < n; i++) { var o = opts.spawn(i); list.push(o); }
    var floorY = opts.floor || 0;
    S.onFrame(function (dt) { list.forEach(function (o, i) { if (!o.rest) { o.v.y -= 9.8 * dt * (opts.g || 1); o.p.addScaledVector(o.v, dt); o.r.x += o.w.x * dt; o.r.y += o.w.y * dt; o.r.z += o.w.z * dt;
        if (o.p.y < floorY + o.s * 0.5) { o.p.y = floorY + o.s * 0.5; if (Math.abs(o.v.y) < 0.6) { o.v.set(0, 0, 0); o.w.multiplyScalar(0); o.rest = true; } else { o.v.y *= -(opts.bounce || 0.35); o.v.x *= 0.6; o.v.z *= 0.6; o.w.multiplyScalar(0.6); } } }
      e.set(o.r.x, o.r.y, o.r.z); q.setFromEuler(e); sc.setScalar(o.s); m4.compose(o.p, q, sc); im.setMatrixAt(i, m4); }); im.instanceMatrix.needsUpdate = true; });
    return im;
  }
  function V3(T, x, y, z) { return new T.Vector3(x, y, z); }
  /* the actual stones you won rise out of the geode / chest as pictures of the real minerals */
  function lootSprites(S, loot, from, spread) {
    var T = S.T, A = w.TMGemArt; if (!A || !loot || !loot.length) return; var n = loot.length;
    loot.forEach(function (l, i) { var u = null; try { u = A.url(l, 96); } catch (_) {} if (!u) return;
      var tex = new T.TextureLoader().load(u); if ('encoding' in tex) tex.encoding = T.sRGBEncoding;
      var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 })); sp.position.copy(from); sp.scale.setScalar(0.05); S.sc.add(sp);
      var tx = (i - (n - 1) / 2) * spread, ph = i * 0.9;
      S.tween(1100, function (k) { var e = 1 - Math.pow(1 - k, 3); sp.position.set(from.x + tx * e, from.y + 0.9 * e, from.z + 0.35 * e); sp.scale.setScalar(0.05 + 0.6 * e); sp.material.opacity = Math.min(1, k * 2); }, function () {
        S.onFrame(function (dt, t) { sp.position.y = from.y + 0.9 + Math.sin(t * 2 + ph) * 0.04; sp.material.rotation = Math.sin(t * 1.3 + ph) * 0.12; }); }, i * 220); });
  }
  function lin(T, hex) { var c = new T.Color(hex); return c.convertSRGBToLinear ? c.convertSRGBToLinear() : c; }

  /* ── the geode: a real-looking nodule; a geologist's hammer strikes it, it cracks around and splits open ── */
  var GEO_TIER = { 1: { cry: 0xd6e2ee, wall: 0x4a525c, emi: 0x0c1622, bands: ['#a9b1ba', '#8a949f', '#c3c9cf', '#737e8a'], light: 0xcfe4ff },
    2: { cry: 0x5a22b0, wall: 0x2a1446, emi: 0x14052c, bands: ['#a49cb3', '#827a93', '#bab3c6', '#6c6480'], light: 0xb77dff },
    3: { cry: 0x6fd6ef, wall: 0x4a2418, emi: 0x05202c, bands: ['#a8501f', '#c98a4a', '#5684a0', '#d6bf98'], light: 0xffb36b } };
  function geode3d(T, o, ui) {
    var S = studio(T, ui.stage, 330), cam = S.cam, TT = GEO_TIER[o.tier] || GEO_TIER[1];
    cam.position.set(0.4, 2.15, 4.9); cam.lookAt(0, 1.05, 0);
    var seed = Math.random() * 100, SX = 1, SY = 0.86, SZ = 0.94, RSC = 0.95;
    function rr(x, y, z) { return RSC * (1 + 0.32 * (fbm(x * 1.4 + seed, y * 1.4, z * 1.4, 3) - 0.5) + 0.07 * (fbm(x * 5 + seed, y * 5, z * 5, 3) - 0.5) + 0.025 * (vn(x * 18, y * 18 + seed, z * 18) - 0.5) + 0.008 * (vn(x * 60, y * 60, z * 60 + seed) - 0.5)); }
    var geo = new (T.IcosahedronBufferGeometry || T.IcosahedronGeometry)(1, 26), P = geo.attributes.position, cols = [], cA = new T.Color(0x8b7356), cB = new T.Color(0x5d4b38), cC = new T.Color(0xb59f80), tmp = new T.Color();
    for (var i = 0; i < P.count; i++) { var x = P.getX(i), y = P.getY(i), z = P.getZ(i), r = rr(x, y, z); P.setXYZ(i, x * r * SX, y * r * SY, z * r * SZ);
      var m = fbm(x * 3 + 7, y * 3, z * 3, 4), pit = (r - RSC) * 3; tmp.copy(cA).lerp(cB, Math.min(1, Math.max(0, m * 1.4 - 0.2 - pit))); if (vn(x * 22, y * 22, z * 22 + seed) > 0.82) tmp.lerp(cC, 0.6); if (tmp.convertSRGBToLinear) tmp.convertSRGBToLinear(); cols.push(tmp.r, tmp.g, tmp.b); }
    geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); smoothNormals(T, geo);
    var rockMat = function (plane) { return new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0, side: T.DoubleSide, clippingPlanes: [plane], clipShadows: true }); };
    var group = new T.Group(); group.position.y = 0.86; S.sc.add(group);
    function rimR(th) { var y = Math.cos(th), z = Math.sin(th); var r = rr(0, y, z); return { y: y * r * SY, z: z * r * SZ }; }
    var ri = 0.5, halves = [];
    [-1, 1].forEach(function (sgn) {
      var h = new T.Group(); group.add(h); var base = new T.Plane(new T.Vector3(sgn, 0, 0), 0.006), plane = base.clone();   // keeps the x·sgn ≥ 0 side
      var shell = new T.Mesh(geo, rockMat(plane)); shell.castShadow = shell.receiveShadow = true; h.add(shell);
      // the cut face: rind outline with the agate bands and the cavity opening
      var sh = new T.Shape(), N = 140; for (var k = 0; k <= N; k++) { var q = rimR(k / N * Math.PI * 2), u = sgn < 0 ? -q.z : q.z; if (k) sh.lineTo(u * 0.99, q.y * 0.99); else sh.moveTo(u * 0.99, q.y * 0.99); }
      var hole = new T.Path(); for (var k2 = 0; k2 <= 60; k2++) { var a = k2 / 60 * Math.PI * 2, wob = 1 + 0.06 * (vn(Math.cos(a) * 2 + seed, Math.sin(a) * 2, 3) - 0.5); if (k2) hole.lineTo(Math.cos(a) * ri * wob, Math.sin(a) * ri * wob); else hole.moveTo(Math.cos(a) * ri * wob, Math.sin(a) * ri * wob); } sh.holes.push(hole);
      var cg = new T.ShapeGeometry(sh, 64), uv = cg.attributes.uv, cp = cg.attributes.position, S2 = 1.3; for (var j = 0; j < uv.count; j++) uv.setXY(j, cp.getX(j) / (2 * S2) + 0.5, cp.getY(j) / (2 * S2) + 0.5);
      cg.rotateY(sgn < 0 ? Math.PI / 2 : -Math.PI / 2);
      var capTex = canvasTex(T, 512, 512, function (x, W) { var c = W / 2, px = W / (2 * S2); x.fillStyle = '#5a4532'; x.fillRect(0, 0, W, W);
        for (var yy = 0; yy < W; yy += 2) for (var xx = 0; xx < W; xx += 2) { var nn = vn(xx / 9, yy / 9, seed); x.fillStyle = 'rgba(30,20,10,' + (nn * 0.25).toFixed(2) + ')'; x.fillRect(xx, yy, 2, 2); }
        var bands = TT.bands, rr0 = ri * 1.2;
        x.beginPath(); x.arc(c, c, rr0 * 1.1 * px, 0, Math.PI * 2); x.fillStyle = '#3e2d1f'; x.fill();
        for (var bi = 0; bi < 12; bi++) { var rad = rr0 - bi * (rr0 - ri) / 12; x.beginPath(); for (var k3 = 0; k3 <= 90; k3++) { var a3 = k3 / 90 * Math.PI * 2, wb = 1 + 0.07 * (vn(Math.cos(a3) * 2.4 + seed, Math.sin(a3) * 2.4, bi * 0.2) - 0.5); var X = c + Math.cos(a3) * rad * wb * px, Y = c + Math.sin(a3) * rad * wb * px; if (k3) x.lineTo(X, Y); else x.moveTo(X, Y); }
          x.closePath(); x.fillStyle = bands[bi % bands.length]; x.fill(); }
        x.globalAlpha = 0.25; for (var s3 = 0; s3 < 900; s3++) { x.fillStyle = Math.random() < 0.5 ? '#fff' : '#000'; x.fillRect(Math.random() * W, Math.random() * W, 1.5, 1.5); } x.globalAlpha = 1; });
      var cap = new T.Mesh(cg, new T.MeshStandardMaterial({ map: capTex, color: 0xb8b0a8, roughness: 0.55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1 })); cap.receiveShadow = true; h.add(cap);
      // the cavity: a crystal-lined hollow
      var wall = new T.Mesh(new T.SphereGeometry(ri * 1.05, 40, 24), new T.MeshStandardMaterial({ color: TT.wall, roughness: 0.6, side: T.BackSide, clippingPlanes: [plane] })); h.add(wall);
      var crGeo = new T.ConeGeometry(1, 1, 6); crGeo.translate(0, 0.5, 0);
      var crMat = new T.MeshStandardMaterial({ color: TT.cry, emissive: TT.emi, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.6, transparent: true, opacity: 0.95, clippingPlanes: [plane] });
      var big = 150, small = 360, im = new T.InstancedMesh(crGeo, crMat, big + small), m4 = new T.Matrix4(), qq = new T.Quaternion(), up = new T.Vector3(0, 1, 0), dv = new T.Vector3(), pos = new T.Vector3(), scl = new T.Vector3(), cnt = 0;
      for (var c4 = 0; c4 < big + small && cnt < big + small; c4++) { dv.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize(); if (dv.x * sgn < -0.18) dv.x = -dv.x;
        var isBig = c4 < big; pos.copy(dv).multiplyScalar(ri * 1.03); qq.setFromUnitVectors(up, dv.clone().negate().add(V3(T, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.35)).normalize());
        var rad2 = isBig ? 0.035 + Math.random() * 0.035 : 0.012 + Math.random() * 0.012, len = isBig ? 0.12 + Math.random() * 0.17 : 0.035 + Math.random() * 0.04;
        scl.set(rad2, len, rad2); m4.compose(pos, qq, scl); im.setMatrixAt(cnt++, m4); }
      im.count = cnt; h.add(im);
      var pl = new T.PointLight(TT.light, 0, 2.2); pl.position.set(sgn * 0.25, 0, 0); h.add(pl);
      halves.push({ g: h, base: base, plane: plane, light: pl, sgn: sgn });
    });
    S.onFrame(function () { group.updateMatrixWorld(true); halves.forEach(function (H) { H.plane.copy(H.base).applyMatrix4(H.g.matrixWorld); }); });
    // the crack: a jagged line running round the middle, growing with each hit
    var crackPts = []; for (var k5 = 0; k5 <= 160; k5++) { var th = k5 / 160 * Math.PI * 2, q5 = rimR(th), jit = (vn(k5 * 0.35, seed, 1) - 0.5) * 0.09; crackPts.push(V3(T, jit, q5.y * 1.012, q5.z * 1.012)); }
    var crackGeo = new T.TubeGeometry(new T.CatmullRomCurve3(crackPts, true), 320, 0.011, 5, true), crackMat = new T.MeshBasicMaterial({ color: 0x120c06 }), crack = new T.Mesh(crackGeo, crackMat), crackIdx = crackGeo.index.count;
    crackGeo.setDrawRange(0, 0); group.add(crack);
    // the hammer: hickory handle, forged steel head with a square face and a pick
    var wood = canvasTex(T, 64, 256, function (x, W, H) { x.fillStyle = '#9a6a3c'; x.fillRect(0, 0, W, H); for (var l = 0; l < 30; l++) { x.strokeStyle = 'rgba(70,40,15,' + (0.15 + Math.random() * 0.25) + ')'; x.lineWidth = 1 + Math.random() * 2; x.beginPath(); var xx = Math.random() * W; x.moveTo(xx, 0); x.bezierCurveTo(xx + 6, H * 0.3, xx - 6, H * 0.7, xx + 3, H); x.stroke(); } });
    var hammer = new T.Group(), steel = new T.MeshStandardMaterial({ color: 0x9aa2ab, metalness: 0.95, roughness: 0.32 }), L0 = 1.1;
    var handle = new T.Mesh(new T.CylinderGeometry(0.038, 0.048, L0, 16), new T.MeshStandardMaterial({ map: wood, roughness: 0.6 })); handle.position.y = -L0 / 2; handle.castShadow = true; hammer.add(handle);
    var grip = new T.Mesh(new T.CylinderGeometry(0.052, 0.052, 0.34, 16), new T.MeshStandardMaterial({ color: 0x1f3fa8, roughness: 0.8 })); grip.position.y = -0.2; hammer.add(grip);
    var head = new T.Group(); head.position.y = -L0; hammer.add(head);
    var face = new T.Mesh(new T.BoxGeometry(0.22, 0.11, 0.11), steel); face.position.x = 0.1; face.castShadow = true; head.add(face);
    var pick = new T.Mesh(new T.ConeGeometry(0.055, 0.32, 4), steel); pick.rotation.z = Math.PI / 2; pick.position.x = -0.15; pick.castShadow = true; head.add(pick);
    // the hand (pivot) is off to the right; the head rises up-left and comes straight down onto the top of the rock
    var pivot = V3(T, 1.5, 1.6, 0.42); hammer.position.copy(pivot); S.sc.add(hammer);
    var aRest = -2.0, aUp = -2.3, aHit = -1.53; hammer.rotation.z = aRest; hammer.rotation.y = 0.12;
    // dust and chips
    var dustTex = glowTex(T, '190,170,140'), sparkTex = glowTex(T, '255,240,200');
    function dust(at, n) { for (var i2 = 0; i2 < n; i2++) { var sp = new T.Sprite(new T.SpriteMaterial({ map: dustTex, color: 0xb9a688, transparent: true, opacity: 0.55, depthWrite: false })); sp.position.copy(at); var s0 = 0.1 + Math.random() * 0.15; sp.scale.setScalar(s0); S.sc.add(sp);
      var vel = V3(T, (Math.random() - 0.4) * 1.4, Math.random() * 1.2 + 0.3, (Math.random() - 0.5) * 1.2);
      (function (sp, vel, s0) { S.tween(900 + Math.random() * 500, function (k) { sp.position.addScaledVector(vel, 0.016); vel.multiplyScalar(0.95); vel.y -= 0.02; sp.scale.setScalar(s0 * (1 + k * 2.5)); sp.material.opacity = 0.55 * (1 - k); }, function () { S.sc.remove(sp); sp.material.dispose(); }); })(sp, vel, s0); } }
    var chipGeo = new T.TetrahedronGeometry(1, 0), chipMat = new T.MeshStandardMaterial({ color: 0x2e241a, roughness: 0.95 });
    function chips(at, n) { debris(S, { geometry: chipGeo, material: chipMat }, n, { spawn: function () { return { p: at.clone(), v: V3(T, (Math.random() - 0.3) * 2.6, Math.random() * 2.6 + 0.6, (Math.random() - 0.5) * 2.2), r: V3(T, Math.random() * 6, Math.random() * 6, 0), w: V3(T, Math.random() * 18, Math.random() * 18, Math.random() * 18), s: 0.025 + Math.random() * 0.045 }; } }); }
    var shake = 0, camBase = cam.position.clone(), look = V3(T, 0, 1.05, 0);
    S.onFrame(function (dt, t) { if (shake > 0) { shake = Math.max(0, shake - dt * 3); cam.position.set(camBase.x + (Math.random() - 0.5) * shake * 0.12, camBase.y + (Math.random() - 0.5) * shake * 0.12, camBase.z); } else cam.position.lerp(camBase, 0.08); cam.lookAt(look);
      if (!split) group.rotation.y = Math.sin(t * 0.6) * 0.18; });
    var hits = 0, need = 3, busy = false, split = false, result = null, failed = null, revealed = false;
    function reveal() {
      if (revealed) return; revealed = true; split = true; snd('crack'); vib([30, 40, 70]); S.sc.remove(hammer); crack.visible = false;
      var r0 = group.rotation.y;
      S.tween(1300, function (k) { var e2 = backOut(k); group.rotation.y = r0 * (1 - k);
        halves.forEach(function (H) { H.g.rotation.y = H.sgn * 1.12 * e2; H.g.rotation.z = -H.sgn * 0.06 * e2; H.g.position.x = H.sgn * 0.66 * e2; H.g.position.z = 0.15 * e2; H.light.intensity = 1.5 * k; }); });
      S.tween(1400, function (k) { var e3 = ease(k); camBase.set(0.4 * (1 - e3), 2.15 + 0.35 * e3, 4.9 - 1.0 * e3); look.set(0, 1.05 - 0.15 * e3, 0); });
      // twinkles on the crystals
      for (var s4 = 0; s4 < 16; s4++) { (function (s4) { var H = halves[s4 % 2], sp = new T.Sprite(new T.SpriteMaterial({ map: sparkTex, color: 0xffffff, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); var a = Math.random() * Math.PI * 2, rr2 = Math.random() * ri * 0.8;
        sp.position.set(H.sgn * 0.05, Math.cos(a) * rr2, Math.sin(a) * rr2); H.g.add(sp); var ph = Math.random() * 6, sz = 0.08 + Math.random() * 0.12;
        S.onFrame(function (dt, t) { var v2 = Math.max(0, Math.sin(t * 3 + ph)); sp.material.opacity = revealed ? v2 : 0; sp.scale.setScalar(sz * (0.3 + v2)); }); })(s4); }
      ui.hint.innerHTML = result ? 'Split open — a crystal-lined cavity! These rough stones were inside:' : '';
      if (result) setTimeout(function () { lootSprites(S, result.loot, V3(T, 0, 1.15, 0.4), 0.75); }, 700);
      setTimeout(function () { if (result) { cards(ui.out, result.loot); ui.out.insertAdjacentHTML('beforeend', '<button class="btn">✨ Collect</button>'); ui.out.querySelector('.btn').onclick = function () { close(); if (o.done) o.done(result); }; } }, 900);
    }
    function strike() {
      if (busy || hits >= need || failed) return; busy = true; hits++;
      if (hits === 1 && o.request) o.request().then(function (r) { result = r; if (hits >= need && !busy) reveal(); }).catch(function (e) { failed = e; ui.hint.innerHTML = '<span style="color:#ff9a9a">' + esc((e && e.message) || 'Could not crack it') + '</span>'; });
      S.tween(170, function (k) { hammer.rotation.z = aRest + (aUp - aRest) * ease(k); });   // wind up
      S.tween(110, function (k) { hammer.rotation.z = aUp + (aHit - aUp) * (k * k); }, function () {   // swing down
        snd('hit'); vib(30); shake = 1; var at = V3(T, 0.38, 1.5, 0.42);
        dust(at, 14); chips(at, 6 + hits * 3);
        crackGeo.setDrawRange(0, Math.round(crackIdx * [0, 0.22, 0.6, 1][hits]));
        S.tween(260, function (k) { group.position.y = 0.86 - Math.sin(k * Math.PI) * 0.03; });
        S.tween(380, function (k) { hammer.rotation.z = aHit + (aRest - aHit) * ease(k); }, function () { busy = false;
          ui.hint.textContent = hits < need ? ['Good hit — it\'s cracking! Again!', 'The crack runs right round — one more!'][hits - 1] : 'It splits…';
          if (hits >= need) { if (result) reveal(); else if (!failed) ui.hint.textContent = 'It splits… (opening)'; } });
      }, 170);
    }
    S.R.domElement.addEventListener('pointerdown', function () { strike(); });
    if (o.auto) { (function step() { if (!root || hits >= need) return; strike(); setTimeout(step, 900); })(); }
  }

  /* ── the treasure chest: planked wood, iron or precious-metal bands; the key goes in, turns, the hasp lifts and the lid opens ── */
  var CHEST_METAL = { 1: { c: 0x4c4c52, r: 0.55, wood: '#7a4c26' }, 2: { c: 0x3a3a40, r: 0.45, wood: '#5f3a1d' }, 3: { c: 0xd2d6dc, r: 0.22, wood: '#4a2412' }, 4: { c: 0xffc24a, r: 0.26, wood: '#3d1d0f' } };
  function chest3d(T, o, ui) {
    var S = studio(T, ui.stage, 330), cam = S.cam, Energy = CHEST_METAL[o.tier] || CHEST_METAL[1];
    cam.position.set(1.0, 2.0, 3.6); var look = V3(T, 0, 0.55, 0), camBase = cam.position.clone(); cam.lookAt(look);
    var W0 = 1.5, D0 = 0.92, H0 = 0.68, plank = canvasTex(T, 512, 256, function (x, W, H) { x.fillStyle = Energy.wood; x.fillRect(0, 0, W, H);
      for (var row = 0; row < 4; row++) { var y0 = row * H / 4; x.fillStyle = 'rgba(255,255,255,' + (0.03 + Math.random() * 0.05) + ')'; x.fillRect(0, y0, W, H / 4);
        for (var l = 0; l < 26; l++) { x.strokeStyle = 'rgba(30,15,5,' + (0.12 + Math.random() * 0.22) + ')'; x.lineWidth = 1 + Math.random() * 1.5; x.beginPath(); var yy = y0 + Math.random() * H / 4; x.moveTo(0, yy); for (var xx = 0; xx <= W; xx += 32) x.lineTo(xx, yy + Math.sin(xx / 40 + l) * 2.5); x.stroke(); }
        x.fillStyle = 'rgba(15,6,2,.85)'; x.fillRect(0, y0, W, 3); } });
    var woodMat = new T.MeshStandardMaterial({ map: plank, bumpMap: plank, bumpScale: 0.01, roughness: 0.78, side: T.DoubleSide }), metal = new T.MeshStandardMaterial({ color: lin(T, Energy.c), metalness: 0.95, roughness: Energy.r, envMapIntensity: 1.8 });
    var lidTex = plank.clone(); lidTex.needsUpdate = true; lidTex.center.set(0.5, 0.5); lidTex.rotation = Math.PI / 2; lidTex.wrapS = lidTex.wrapT = T.RepeatWrapping; lidTex.repeat.set(1, 2);
    var lidMat = new T.MeshStandardMaterial({ map: lidTex, bumpMap: lidTex, bumpScale: 0.01, roughness: 0.78, side: T.DoubleSide });
    var inner = new T.MeshStandardMaterial({ color: 0x2a1408, roughness: 0.9, side: T.DoubleSide });
    var chest = new T.Group(); S.sc.add(chest);
    function panel(wd, ht, x, y, z, ry, mat) { var m = new T.Mesh(new T.BoxGeometry(wd, ht, 0.05), mat || woodMat); m.position.set(x, y, z); m.rotation.y = ry || 0; m.castShadow = m.receiveShadow = true; chest.add(m); return m; }
    panel(W0, H0, 0, H0 / 2, D0 / 2); panel(W0, H0, 0, H0 / 2, -D0 / 2); panel(D0, H0, -W0 / 2, H0 / 2, 0, Math.PI / 2); panel(D0, H0, W0 / 2, H0 / 2, 0, Math.PI / 2);
    var bottom = new T.Mesh(new T.BoxGeometry(W0, 0.05, D0), woodMat); bottom.position.y = 0.025; bottom.castShadow = true; chest.add(bottom);
    var lining = new T.Mesh(new T.BoxGeometry(W0 - 0.08, H0 - 0.06, D0 - 0.08), inner); lining.position.y = H0 / 2 + 0.02; lining.material = [inner, inner, new T.MeshBasicMaterial({ visible: false }), inner, inner, inner]; chest.add(lining);
    // straps and rivets
    [-0.45, 0.45].forEach(function (sx) { [[0, D0 / 2 + 0.03], [0, -D0 / 2 - 0.03]].forEach(function (q) { var s = new T.Mesh(new T.BoxGeometry(0.1, H0 + 0.02, 0.02), metal); s.position.set(sx, H0 / 2, q[1]); s.castShadow = true; chest.add(s);
      for (var rv = 0; rv < 4; rv++) { var b = new T.Mesh(new T.SphereGeometry(0.014, 8, 6), metal); b.position.set(sx, 0.1 + rv * 0.16, q[1] + Math.sign(q[1]) * 0.012); chest.add(b); } }); });
    [[W0 + 0.04, 0.07, 0, D0 / 2], [W0 + 0.04, 0.07, 0, -D0 / 2], [0.07, D0 + 0.04, -W0 / 2, 0], [0.07, D0 + 0.04, W0 / 2, 0]].forEach(function (b) {   // the metal rim round the opening
      var rim = new T.Mesh(new T.BoxGeometry(b[0], 0.06, b[1]), metal); rim.position.set(b[2], H0 - 0.03, b[3]); rim.castShadow = true; chest.add(rim); });
    var foot = new T.Mesh(new T.BoxGeometry(W0 + 0.04, 0.05, D0 + 0.04), metal); foot.position.y = 0.025; chest.add(foot);
    // treasure inside: a heap of gold coins and a few gems
    var coinGeo = new T.CylinderGeometry(0.062, 0.062, 0.014, 20), gold = new T.MeshStandardMaterial({ color: lin(T, 0xf5b52e), metalness: 1, roughness: 0.28, envMapIntensity: 1.8, emissive: lin(T, 0x2a1600) });
    var heap = new T.InstancedMesh(coinGeo, gold, 230), m4 = new T.Matrix4(), q4 = new T.Quaternion(), e4 = new T.Euler(), p4 = new T.Vector3(), s4 = new T.Vector3(1, 1, 1);
    for (var i = 0; i < 230; i++) { var x = (Math.random() * 2 - 1) * (W0 / 2 - 0.12), z = (Math.random() * 2 - 1) * (D0 / 2 - 0.1), hgt = 0.3 + 0.3 * Math.max(0, 1 - (x * x) / 0.45 - (z * z) / 0.18) + Math.random() * 0.06;
      p4.set(x, hgt, z); e4.set((Math.random() - 0.5) * 2.2, Math.random() * 6, (Math.random() - 0.5) * 2.2); q4.setFromEuler(e4); m4.compose(p4, q4, s4); heap.setMatrixAt(i, m4); }
    heap.castShadow = true; chest.add(heap);
    [[0xff3355, -0.25, 0.08], [0x33a2ff, 0.18, -0.05], [0x2cff8a, 0.36, 0.14], [0xb46bff, -0.05, -0.15]].forEach(function (g) { var gm = new T.Mesh(new T.OctahedronGeometry(0.085, 0), new T.MeshStandardMaterial({ color: lin(T, g[0]), metalness: 0.1, roughness: 0.05, envMapIntensity: 3, emissive: lin(T, g[0]), emissiveIntensity: 0.25 })); gm.position.set(g[1], 0.3 + 0.3 * Math.max(0, 1 - (g[1] * g[1]) / 0.45 - (g[2] * g[2]) / 0.18) + 0.06, g[2]); gm.scale.y = 1.4; gm.castShadow = true; gm.rotation.set(Math.random(), Math.random(), Math.random()); chest.add(gm); });
    // the lid (barrel top), hinged at the back
    var hinge = new T.Group(); hinge.position.set(0, H0, -D0 / 2); chest.add(hinge);
    var lidG = new T.Group(); lidG.position.z = D0 / 2; hinge.add(lidG);
    var arc = new T.Mesh(new T.CylinderGeometry(D0 / 2, D0 / 2, W0, 40, 1, true, -Math.PI / 2, Math.PI), lidMat); arc.rotation.z = Math.PI / 2; arc.castShadow = true; lidG.add(arc);
    [-1, 1].forEach(function (sx) { var cap = new T.Mesh(new T.CircleGeometry(D0 / 2, 40, 0, Math.PI), woodMat); cap.position.x = sx * W0 / 2; cap.rotation.y = sx * Math.PI / 2; cap.rotation.z = -Math.PI / 2 * sx; lidG.add(cap); });
    [-0.45, 0.45].forEach(function (sx) { var band = new T.Mesh(new T.TorusGeometry(D0 / 2 + 0.012, 0.016, 8, 40, Math.PI), metal); band.rotation.y = Math.PI / 2; band.position.x = sx; band.castShadow = true; lidG.add(band); });
    var lidInner = new T.Mesh(new T.PlaneGeometry(W0, D0), inner); lidInner.rotation.x = Math.PI / 2; lidG.add(lidInner);
    var hasp = new T.Mesh(new T.BoxGeometry(0.11, 0.2, 0.025), metal); hasp.geometry.translate(0, -0.1, 0); hasp.position.set(0, 0.02, D0 / 2 + 0.03); lidG.add(hasp);
    var plate = new T.Mesh(new T.BoxGeometry(0.2, 0.24, 0.03), metal); plate.position.set(0, H0 - 0.17, D0 / 2 + 0.035); plate.castShadow = true; chest.add(plate);
    var hole = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.04, 16), new T.MeshBasicMaterial({ color: 0x050302 })); hole.rotation.x = Math.PI / 2; hole.position.set(0, H0 - 0.15, D0 / 2 + 0.042); chest.add(hole);
    var slot = new T.Mesh(new T.BoxGeometry(0.012, 0.045, 0.04), hole.material); slot.position.set(0, H0 - 0.18, D0 / 2 + 0.042); chest.add(slot);
    // glow inside + light shaft + sparkles
    var glow = new T.PointLight(0xffc35a, 0, 3.5); glow.position.set(0, 1.0, 0.25); chest.add(glow);
    var shaftTex = canvasTex(T, 16, 256, function (x, W, H) { var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,230,150,0)'); g.addColorStop(0.6, 'rgba(255,220,130,.25)'); g.addColorStop(1, 'rgba(255,215,120,.6)'); x.fillStyle = g; x.fillRect(0, 0, W, H); });
    var shaft = new T.Mesh(new T.CylinderGeometry(0.85, 0.6, 1.8, 40, 1, true), new T.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); shaft.position.y = H0 + 0.9; chest.add(shaft);
    var sparkTex = glowTex(T, '255,220,120');
    // the key: gold bow, shaft and bit
    var keyM = new T.MeshStandardMaterial({ color: lin(T, 0xf0b43a), metalness: 1, roughness: 0.2, envMapIntensity: 1.8 }), key = new T.Group();
    var bow = new T.Mesh(new T.TorusGeometry(0.075, 0.022, 12, 32), keyM); bow.position.z = 0.36; key.add(bow);
    var stem = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.32, 12), keyM); stem.rotation.x = Math.PI / 2; stem.position.z = 0.18; key.add(stem);
    var bit = new T.Mesh(new T.BoxGeometry(0.014, 0.06, 0.05), keyM); bit.position.set(0, -0.035, 0.04); key.add(bit);
    key.traverse(function (m) { m.castShadow = true; }); chest.add(key);
    var keyStart = V3(T, 1.25, 1.15, 1.0), keyIn = V3(T, 0, H0 - 0.15, D0 / 2 + 0.03); key.position.copy(keyStart); key.rotation.set(0.2, -0.9, 0.3);
    var step = 0, result = null, failed = null, opened = false;
    S.onFrame(function (dt, t) { if (step === 0) { key.position.y = keyStart.y + Math.sin(t * 2.5) * 0.06; key.rotation.y = -0.9 + Math.sin(t * 1.3) * 0.2; }
      cam.position.lerp(camBase, 0.06); cam.lookAt(look); chest.rotation.y = opened ? chest.rotation.y * 0.95 : Math.sin(t * 0.5) * 0.08; });
    function open() {
      opened = true; snd('chime'); vib([20, 30, 90]);
      S.tween(350, function (k) { hasp.rotation.x = -0.5 * ease(k); key.position.z = keyIn.z + 0.3 * k; keyM.opacity = 1 - k; keyM.transparent = true; }, function () { chest.remove(key); });
      S.tween(1400, function (k) { hinge.rotation.x = -1.95 * backOut(k); glow.intensity = 1.0 * Math.min(1, k * 1.5); shaft.material.opacity = 0.13 * Math.min(1, k * 1.3); }, null, 250);
      S.tween(1600, function (k) { var e5 = ease(k); camBase.set(1.0 - 0.7 * e5, 2.0 + 0.55 * e5, 3.6 - 0.1 * e5); look.set(0, 0.55 + 0.25 * e5, 0); }, null, 250);
      // coins burst out and bounce on the floor; sparkles rise
      setTimeout(function () { debris(S, { geometry: coinGeo, material: gold }, 18, { spawn: function () { var a = Math.random() * Math.PI * 2; return { p: V3(T, (Math.random() - 0.5) * 0.6, 0.75, (Math.random() - 0.5) * 0.3), v: V3(T, Math.cos(a) * (0.5 + Math.random() * 0.9), 2.4 + Math.random() * 1.4, Math.sin(a) * 0.5 + 0.55), r: V3(T, Math.random() * 6, 0, Math.random() * 6), w: V3(T, 6 + Math.random() * 10, 0, 6 + Math.random() * 10), s: 1 }; }, bounce: 0.4 });
        for (var s5 = 0; s5 < 24; s5++) { (function () { var sp = new T.Sprite(new T.SpriteMaterial({ map: sparkTex, blending: T.AdditiveBlending, transparent: true, depthWrite: false })); sp.position.set((Math.random() - 0.5) * 1.2, 0.7, (Math.random() - 0.5) * 0.7); var sz = 0.08 + Math.random() * 0.14, vy = 0.4 + Math.random() * 0.8, ph = Math.random() * 6; S.sc.add(sp);
          S.tween(2200 + Math.random() * 1500, function (k) { sp.position.y += vy * 0.016; sp.material.opacity = Math.sin(k * Math.PI) * (0.6 + 0.4 * Math.sin(k * 20 + ph)); sp.scale.setScalar(sz); }, function () { S.sc.remove(sp); }); })(); }
        ui.hint.textContent = 'Treasure!'; lootSprites(S, result.loot, V3(T, 0, 0.85, 0.1), 0.7);
        setTimeout(function () { cards(ui.out, result.loot, result.bonusGold); if (result.goldCapped) ui.out.insertAdjacentHTML('beforeend', '<div style="font-size:12px;color:#ff9a9a;margin-top:4px">Some gold didn\'t fit — your storage is full.</div>');
          ui.out.insertAdjacentHTML('beforeend', '<button class="btn">✨ Collect</button>'); ui.out.querySelector('.btn').onclick = function () { close(); if (o.done) o.done(result); }; }, 700);
      }, 650);
    }
    function turn() { if (step !== 1) return; step = 2; snd('click'); vib(15); ui.hint.textContent = 'Click… the lock opens!';
      S.tween(420, function (k) { key.rotation.z = -Math.PI / 2 * ease(k); }, function () { var iv = setInterval(function () { if (!root) return clearInterval(iv); if (result) { clearInterval(iv); open(); } else ui.hint.textContent = 'Click… (the lock is stiff)'; }, 120); }); }
    function insert() { step = 1; snd('click'); ui.hint.textContent = 'Now tap again to turn the key.';
      var from = key.position.clone(), r0 = key.rotation.clone();
      S.tween(700, function (k) { var e6 = ease(k); key.position.lerpVectors(from, keyIn, e6); key.position.y += Math.sin(k * Math.PI) * 0.25; key.rotation.set(r0.x * (1 - e6), r0.y * (1 - e6), r0.z * (1 - e6)); });
      if (o.request) o.request().then(function (r) { result = r; }).catch(function (e) { failed = e; step = 9; ui.hint.innerHTML = '<span style="color:#ff9a9a">' + esc((e && e.message) || 'Could not open it') + '</span>'; }); }
    S.R.domElement.addEventListener('pointerdown', function () { if (step === 0) insert(); else if (step === 1) turn(); });
    if (o.auto) setTimeout(function () { insert(); setTimeout(turn, 1100); }, 500);
  }
  function geode(o) { var ui = shell(esc(o.icon || '🪨') + ' ' + esc(o.name || 'Geode'), 'Tap to strike the geode with your rock hammer — three good hits!');
    if (!webgl()) return geode2d(o, ui); ui.stage.style.height = '330px'; ui.stage.innerHTML = '<div style="padding-top:140px;color:#888">Fetching the rock hammer…</div>';
    loadThree().then(function (T) { if (root) geode3d(T, o, ui); }).catch(function () { if (root) geode2d(o, ui); }); }
  function chest(o) { var ui = shell(esc(o.icon || '🧰') + ' ' + esc(o.name || 'Treasure chest'), 'Tap to put the key in the lock.');
    if (!webgl()) return chest2d(o, ui); ui.stage.style.height = '330px'; ui.stage.innerHTML = '<div style="padding-top:140px;color:#888">Finding the key…</div>';
    loadThree().then(function (T) { if (root) chest3d(T, o, ui); }).catch(function () { if (root) chest2d(o, ui); }); }

  /* ── sign-in popup: today's finds and the daily geode ── */
  function notice(f, cb) {
    if (!f) return; var n = f.notice || {}, items = n.items || [], g = n.g || 0, c = n.c || 0, dailyReady = f.daily && f.daily.ready;
    if (!g && !c && !dailyReady) return;
    var ui = shell(g || c ? '⛏️ You found treasure today!' : '🪨 Your free geode is waiting', '');
    var lines = [];
    if (g) lines.push('🪨 <b>' + g + '</b> geode' + (g === 1 ? '' : 's') + ' from mining');
    if (c) lines.push('🧰 <b>' + c + '</b> treasure chest' + (c === 1 ? '' : 's') + ' from mining');
    items.slice(0, 4).forEach(function (it) { lines.push('<span style="color:#c9bfa4;font-size:13px">' + esc(it.icon || '') + ' ' + esc(it.name || '') + '</span>'); });
    if (dailyReady) lines.push('🎁 Today\'s <b>free daily geode</b> is ready to take');
    ui.stage.style.height = 'auto';
    ui.stage.innerHTML = '<div class="note"><div class="ic">' + (c ? '🧰' : '🪨') + '</div><ul>' + lines.map(function (l) { return '<li>' + l + '</li>'; }).join('') + '</ul>'
      + '<button class="btn" data-go>🔨 Crack &amp; open them</button><button class="ghost" data-later>Later</button></div>';
    ui.hint.textContent = 'Crack geodes with your rock hammer for rough stones. Unlock chests for cut gemstones and gold.';
    ui.stage.querySelector('[data-go]').onclick = function () { close(); if (cb && cb.open) cb.open(); };
    ui.stage.querySelector('[data-later]').onclick = close;
    if (cb && cb.seen) cb.seen();
  }
  w.TMFindsFX = { geode: geode, chest: chest, notice: notice, close: close };
})(window, document);
