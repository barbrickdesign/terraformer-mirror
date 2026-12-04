/* ─────────────────────────────────────────────────────────────────────────────
   tm-workshop.js — 🔧 The Quest Workshop (Ryan 2026-10-28)

   "Workshop builder — players working solo, everyone working collectively as one to win the bid and complete all
   tasks… top tier, next level graphics."

   A real 3D workshop (three.js r128 + tm-realism: ACES tone mapping, soft shadows, sky reflections, bloom):
     • 🔧 Workbench — each task of a real request is a brass MACHINE with four sockets. Drag parts from the bin
       (⚙️ HOW gear · 🔩 PROOF gauge · ⏱ WHEN timer · 💎 INTEL crystal) onto the glowing sockets, engrave a detail,
       and ▶ RUN it: gears spin, steam hisses, the core glows — and what failed sparks red with the reason.
     • 🔭 Expedition — one-tap search trails; a find becomes a crystal. 📦 Salvage crates hold other scouts' finds
       — and tricksters' fakes. Inspect with 🔍 before you install.
     • ⚡ Crew Engine — the camera flies to the shared engine hall: one pedestal per task, lit by the best machine
       any player has built. Beat a machine to take its bay. When every gauge passes 70 the bid goes to the team.
   The server is the referee (POST /quests/ws/run · /install · /crate). Falls back to a flat view without WebGL.

     TMWorkshop.open(questId) · TMWorkshop.preview(viewData)   (admin: drafts, nothing saved)
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', _thr = null;
  function loadThree() { if (w.THREE) return Promise.resolve(w.THREE); if (!_thr) _thr = new Promise(function (ok, no) { var s = d.createElement('script'); s.src = THREE_URL; s.onload = function () { ok(w.THREE); }; s.onerror = function () { _thr = null; no(new Error('3D engine could not load')); }; d.head.appendChild(s); }); return _thr; }
  function loadFX() { if (w.TMRealism) return Promise.resolve(w.TMRealism); return new Promise(function (ok) { var s = d.createElement('script'); s.src = './tm-realism.js?v=' + (w.CFG_BUILD || '1'); s.onload = function () { ok(w.TMRealism || null); }; s.onerror = function () { ok(null); }; d.head.appendChild(s); }); }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function uid() { var p = w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); return p && p.userId; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var $ = function (q, r) { return (r || d).querySelector(q); }, $$ = function (q, r) { return [].slice.call((r || d).querySelectorAll(q)); };
  var SOCKS = [['how', '⚙️', 'Drive gear', 'HOW the crew does it'], ['proof', '🔩', 'Gauge', 'PROOF the Council can check'], ['when', '⏱', 'Timer', 'WHEN in the year'], ['intel', '💎', 'Crystal', 'INTEL from an expedition']];
  var SEASON = { q1: ['🌱', 'Spring', 'months 1–3'], q2: ['☀️', 'Summer', 'months 4–6'], q3: ['🍂', 'Autumn', 'months 7–9'], q4: ['❄️', 'Winter', 'months 10–12'] };
  var HTYPE = { competitor: '🏚️ Rival', standard: '📜 Rule', segment: '🏘️ Customers', risk: '⚠️ Hazard', venue: '📯 Venue' };
  var S = null;

  /* ═════════ styles: a modern glass HUD over the 3D workshop ═════════ */
  var CSS = '#tmw{position:fixed;inset:0;z-index:100600;background:#07060a;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#f4ecdc;overflow:hidden;user-select:none}'
    + '#tmw canvas.gl{position:absolute;inset:0;width:100%;height:100%;display:block}'
    + '#tmw .glass{background:linear-gradient(160deg,rgba(32,26,20,.72),rgba(12,10,14,.62));backdrop-filter:blur(14px) saturate(1.3);-webkit-backdrop-filter:blur(14px) saturate(1.3);border:1px solid rgba(255,214,140,.16);border-radius:18px;box-shadow:0 10px 40px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.06)}'
    + '#tmw .top{position:absolute;left:12px;right:12px;top:10px;display:flex;gap:10px;align-items:center;padding:8px 12px}#tmw .ttl{flex:1;min-width:0}#tmw .ttl b{font:800 16px inherit;letter-spacing:.2px;background:linear-gradient(90deg,#ffe2a0,#ffb35c);-webkit-background-clip:text;background-clip:text;color:transparent;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#tmw .ttl span{font-size:11px;color:#bfae90}'
    + '#tmw .chip{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);font:700 12px inherit;white-space:nowrap}'
    + '#tmw .tabs{position:absolute;left:50%;transform:translateX(-50%);bottom:12px;display:flex;gap:4px;padding:5px}#tmw .tab{padding:9px 16px;border-radius:13px;font:800 13px inherit;cursor:pointer;color:#d8c8a8;transition:all .2s}#tmw .tab.on{background:linear-gradient(180deg,#ffcf7a,#d48a2a);color:#24160a;box-shadow:0 4px 18px rgba(255,170,60,.35)}'
    + '#tmw .left{position:absolute;left:12px;top:72px;bottom:72px;width:268px;display:flex;flex-direction:column;padding:10px}#tmw .right{position:absolute;right:12px;top:72px;bottom:72px;width:330px;display:flex;flex-direction:column;padding:12px;overflow-y:auto;overflow-x:hidden}#tmw .right .chip{max-width:100%;overflow:hidden;text-overflow:ellipsis}#tmw ::-webkit-scrollbar{height:6px;width:6px}#tmw ::-webkit-scrollbar-track{background:transparent}#tmw ::-webkit-scrollbar-thumb{background:rgba(255,214,140,.25);border-radius:6px}#tmw *{scrollbar-width:thin;scrollbar-color:rgba(255,214,140,.3) transparent}#tmw .rbub{display:none;position:absolute;left:50%;transform:translateX(-50%);bottom:262px;padding:8px 12px;font-size:12px;max-width:min(520px,90vw);text-align:center}'
    + '#tmw h4{margin:2px 0 8px;font:800 12px inherit;letter-spacing:1.2px;text-transform:uppercase;color:#ffcf7a}#tmw .scroll{overflow:auto;flex:1;padding-right:4px}#tmw .scroll::-webkit-scrollbar{width:6px}#tmw .scroll::-webkit-scrollbar-thumb{background:rgba(255,214,140,.25);border-radius:6px}'
    + '#tmw .part{display:flex;gap:10px;align-items:center;padding:8px 10px;margin:0 0 6px;border-radius:12px;background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.02));border:1px solid rgba(255,255,255,.08);cursor:grab;touch-action:none;font-size:12.5px;line-height:1.3;transition:transform .15s,border-color .15s}#tmw .part:hover{transform:translateX(3px);border-color:rgba(255,207,122,.5)}#tmw .part .ic{font-size:20px;filter:drop-shadow(0 2px 4px #000)}#tmw .part small{display:block;color:#a8987a;font-size:10.5px}#tmw .part.sel{border-color:#ffcf7a;box-shadow:0 0 0 1px #ffcf7a,0 0 18px rgba(255,207,122,.35)}#tmw .part.made{border-left:3px solid #ffcf7a}#tmw .part.cry{background:linear-gradient(180deg,rgba(90,190,255,.14),rgba(40,90,140,.08));border-color:rgba(120,200,255,.25)}#tmw .part .lp{margin-left:auto;padding:3px 7px;border-radius:8px;background:rgba(0,0,0,.35);cursor:pointer}'
    + '#tmw .grp{font:800 10.5px inherit;letter-spacing:1px;color:#9d8c6c;text-transform:uppercase;margin:10px 0 6px}'
    + '#tmw .mrow{position:absolute;left:292px;right:354px;top:72px;display:flex;gap:6px;overflow-x:auto;padding:2px 2px 6px}#tmw .mbtn{flex:0 0 auto;padding:7px 11px;border-radius:12px;font:700 12px inherit;cursor:pointer;color:#e8dcc4}#tmw .mbtn.on{border-color:#ffcf7a;box-shadow:0 0 0 1px #ffcf7a}#tmw .mbtn i{font-style:normal;color:#ffcf7a;margin-left:4px}#tmw .mbtn .bty{color:#7cff9b}'
    + '#tmw .hot{position:absolute;transform:translate(-50%,-50%);width:150px;padding:8px 8px 9px;border-radius:14px;text-align:center;font-size:11.5px;pointer-events:auto;cursor:pointer;transition:box-shadow .2s,transform .2s;line-height:1.25}#tmw .hot .k{font:800 10px inherit;letter-spacing:1px;text-transform:uppercase;color:#ffcf7a}#tmw .hot .v{color:#fff;margin-top:3px;font-weight:600}#tmw .hot .e{color:#9d8c6c}'
    + '#tmw .hot.drop{box-shadow:0 0 0 2px #ffcf7a,0 0 30px rgba(255,207,122,.6);transform:translate(-50%,-50%) scale(1.06)}#tmw .hot.ok{box-shadow:0 0 0 2px #5dffa0,0 0 28px rgba(93,255,160,.45)}#tmw .hot.mid{box-shadow:0 0 0 2px #ffd34d,0 0 24px rgba(255,211,77,.4)}#tmw .hot.bad{box-shadow:0 0 0 2px #ff5a5a,0 0 28px rgba(255,90,90,.55);animation:tmwshake .35s 2}'
    + '@keyframes tmwshake{25%{transform:translate(calc(-50% - 5px),-50%)}75%{transform:translate(calc(-50% + 5px),-50%)}}'
    + '#tmw .run{position:absolute;left:50%;transform:translateX(-50%);bottom:74px;display:flex;gap:8px;align-items:center}#tmw .bigbtn{border:0;cursor:pointer;padding:13px 30px;border-radius:16px;font:900 16px inherit;letter-spacing:.5px;color:#24160a;background:linear-gradient(180deg,#ffd98a,#e08a26);box-shadow:0 8px 30px rgba(255,160,50,.45),inset 0 1px 0 rgba(255,255,255,.5);transition:transform .15s}#tmw .bigbtn:hover{transform:translateY(-2px)}#tmw .bigbtn:disabled{filter:grayscale(.7);opacity:.6;cursor:default;transform:none}'
    + '#tmw .btn{border:0;cursor:pointer;padding:9px 13px;border-radius:12px;font:800 12.5px inherit;color:#f4ecdc;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1)}#tmw .btn.go{background:linear-gradient(180deg,#5de39a,#25a35e);color:#062012;border:0;box-shadow:0 6px 22px rgba(60,220,140,.35)}#tmw .btn:disabled{opacity:.45;cursor:default}'
    + '#tmw .score{font:900 46px inherit;text-align:center;line-height:1;background:linear-gradient(180deg,#fff2c8,#ffb35c);-webkit-background-clip:text;background-clip:text;color:transparent}#tmw .stars{text-align:center;font-size:26px;letter-spacing:6px;color:#ffcf7a;text-shadow:0 0 14px rgba(255,207,122,.6)}#tmw .stars s{text-decoration:none;color:rgba(255,255,255,.15);text-shadow:none}'
    + '#tmw .jb{display:flex;align-items:center;gap:8px;font-size:12px;margin:5px 0}#tmw .jb .bar{flex:1;height:8px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden}#tmw .jb .bar i{display:block;height:100%;border-radius:6px;transition:width 1.1s cubic-bezier(.2,.8,.2,1)}'
    + '#tmw .msg{font-size:12.5px;padding:8px 10px;border-radius:11px;margin:5px 0;line-height:1.35}#tmw .msg.b{background:rgba(255,80,80,.14);border:1px solid rgba(255,80,80,.3)}#tmw .msg.y{background:rgba(255,200,60,.12);border:1px solid rgba(255,200,60,.25)}#tmw .msg.g{background:rgba(80,255,150,.12);border:1px solid rgba(80,255,150,.25)}'
    + '#tmw .letter{background:linear-gradient(180deg,#f6ead0,#e8d6ae);color:#2a1a08;border-radius:10px;padding:11px 13px;font:14px Georgia,"Times New Roman",serif;line-height:1.5;box-shadow:0 6px 20px rgba(0,0,0,.4);margin:8px 0}#tmw .letter .gap{color:#a08a62;border-bottom:2px dotted #a08a62}'
    + '#tmw .req{font-size:12px;color:#cdbd9c;line-height:1.45;margin:6px 0 2px}#tmw .mname{font:900 19px inherit;color:#fff3d6}#tmw .head{font:600 13px inherit;color:#ffcf7a;margin-top:2px}'
    + '#tmw input,#tmw textarea,#tmw select{width:100%;box-sizing:border-box;background:rgba(0,0,0,.35);color:#f4ecdc;border:1px solid rgba(255,214,140,.2);border-radius:10px;padding:9px;font:13px inherit;margin-top:4px;user-select:text}'
    + '#tmw .guide{display:flex;gap:10px;align-items:flex-start;padding:9px 11px;border-radius:14px;background:linear-gradient(90deg,rgba(80,140,60,.22),rgba(30,40,30,.2));border:1px solid rgba(140,220,110,.22);font-size:12.5px;line-height:1.4;margin-bottom:8px}#tmw .guide .av{font-size:24px}#tmw .guide b{color:#c9f0a8;font-size:11px;letter-spacing:.4px}'
    + '#tmw .toast{position:absolute;left:50%;top:76px;transform:translateX(-50%);padding:11px 18px;border-radius:14px;font:800 14px inherit;z-index:5;animation:tmwpop .45s cubic-bezier(.2,1.4,.4,1);white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}@keyframes tmwpop{0%{transform:translateX(-50%) scale(.5);opacity:0}100%{transform:translateX(-50%) scale(1);opacity:1}}'
    + '#tmw .panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(720px,94vw);max-height:78vh;overflow:auto;padding:16px}#tmw .trail{display:inline-flex;align-items:center;gap:6px;margin:3px 4px 3px 0;padding:8px 12px;border-radius:12px;background:linear-gradient(180deg,rgba(90,170,255,.22),rgba(40,80,140,.18));border:1px solid rgba(120,190,255,.3);color:#e6f3ff;text-decoration:none;font:700 12.5px inherit}'
    + '#tmw .bay{position:absolute;transform:translate(-50%,-100%);text-align:center;font-size:10.5px;padding:5px 8px;border-radius:11px;pointer-events:auto;cursor:pointer;max-width:118px}#tmw .bay b{display:block;font-size:11px;color:#fff3d6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#tmw .bay.lit{box-shadow:0 0 0 1px rgba(93,255,160,.6),0 0 24px rgba(93,255,160,.3)}#tmw .bay.weak{box-shadow:0 0 0 1px rgba(255,211,77,.6)}'
    + '#tmw .gauges{position:absolute;left:50%;transform:translateX(-50%);top:72px;width:min(980px,94vw);padding:10px 14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:4px 16px}'
    + '#tmw .ghost{position:fixed;z-index:9;pointer-events:none;transform:translate(-50%,-50%) rotate(-3deg);opacity:.92}'
    + '#tmw .info-t{display:none}@media (max-width:1150px){#tmw .left{top:auto;bottom:66px;left:6px;right:6px;width:auto;height:132px}#tmw .left .scroll{display:flex;gap:6px;overflow-x:auto;overflow-y:hidden}#tmw .left .part{flex:0 0 170px;margin:0}#tmw .left .grp{display:none}#tmw .right{top:118px;left:auto;right:6px;width:min(360px,70vw);bottom:206px;display:none;z-index:3}#tmw .right.show{display:flex}#tmw .rbub{display:block}#tmw .info-t{display:inline-block}#tmw .mrow{left:6px;right:6px;top:66px}#tmw .run{bottom:208px}#tmw .hot{width:118px;font-size:10.5px}#tmw .tabs{bottom:6px}}';

  /* ═════════ open / data ═════════ */
  function open(qid, o) { return start({ qid: qid, consent: !!(o && o.consent) }); }
  function preview(view) { return start({ qid: view.questId, view: view, preview: true }); }
  function start(o) {
    close(); if (!d.getElementById('tmw-css')) { var st = d.createElement('style'); st.id = 'tmw-css'; st.textContent = CSS; d.head.appendChild(st); }
    var el = d.createElement('div'); el.id = 'tmw'; el.innerHTML = '<div class="glass" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:18px 26px;font-weight:800">🔧 Lighting the workshop lamps…</div>'; d.body.appendChild(el);
    S = { el: el, qid: o.qid, consent: !!o.consent, preview: !!o.preview, tab: 'bench', mid: null, builds: {}, sel: null, res: {}, gl: null };
    var data = o.view ? Promise.resolve(o.view) : api().get('/quests/ws?userId=' + encodeURIComponent(uid()) + '&questId=' + encodeURIComponent(o.qid));
    return Promise.all([data, loadThree().catch(function () { return null; }), loadFX()]).then(function (R) {
      if (!S || S.el !== el) return; var v = R[0]; if (!v || !v.ok) throw new Error((v && v.error) || 'Could not open the workshop');
      S.v = v; S.mid = pickMachine(v); v.kit.machines.forEach(function (m) { var mine = v.mine && v.mine[m.id]; S.builds[m.id] = mine && mine.build ? JSON.parse(JSON.stringify(mine.build)) : {}; });
      shell(); try { if (R[1]) build3d(R[1]); } catch (e) { console.warn('[workshop] 3D off', e); S.gl = null; } render();
      if (!S.preview && !sessionStorageGet('tmw-howto')) howTo();
    }).catch(function (e) { if (S && S.el === el) { el.innerHTML = '<div class="glass" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:18px 22px">' + esc(e.message) + ' <button class="btn" id="tmw-x0">Close</button></div>'; $('#tmw-x0', el).onclick = close; } });
  }
  function sessionStorageGet(k) { try { return w.sessionStorage.getItem(k); } catch (_) { return '1'; } }
  function pickMachine(v) { var M = v.kit.machines, b = M.filter(function (m) { return m.bounty; })[0]; if (b) return b.id; var e = M.filter(function (m) { return !v.bays[m.id]; })[0]; return (e || M[0]).id; }
  function reload() { if (S.preview) return Promise.resolve(); return api().get('/quests/ws?userId=' + encodeURIComponent(uid()) + '&questId=' + encodeURIComponent(S.qid)).then(function (v) { if (v && v.ok) { S.v = v; } }); }
  function close() { if (!S) return; var s = S; S = null; if (s.gl) { cancelAnimationFrame(s.gl.raf); try { s.gl.R.dispose(); } catch (_) {} w.removeEventListener('resize', s.gl.onResize); } s.el.remove(); }
  function machine(id) { return S.v.kit.machines.filter(function (m) { return m.id === (id || S.mid); })[0]; }
  function toast(t, kind) { var e = d.createElement('div'); e.className = 'toast glass'; e.style.borderColor = kind === 'bad' ? 'rgba(255,90,90,.6)' : kind === 'good' ? 'rgba(93,255,160,.6)' : 'rgba(255,207,122,.5)'; e.innerHTML = t; S.el.appendChild(e); setTimeout(function () { e.remove(); }, 2600); }

  /* ═════════ the HUD shell ═════════ */
  function shell() {
    var v = S.v; S.el.innerHTML = '<canvas class="gl"></canvas><div id="tmw-hots"></div>'
      + '<div class="top glass"><div style="font-size:24px">🔧</div><div class="ttl"><b>' + esc(v.title) + '</b><span>' + esc(v.giver || '') + ' · Quest Workshop' + (S.preview ? ' · <b style="color:#ffb35c;-webkit-text-fill-color:#ffb35c">ADMIN PREVIEW</b>' : '') + '</span></div>'
      + '<span class="chip" id="tmw-eng">⚡ ' + v.engine.strength + '%</span><span class="chip">⭐ <span id="tmw-pts">' + (v.myPts || 0) + '</span></span><span class="chip" title="Inspired by a real-world request">📎 Real request</span><button class="btn" id="tmw-help" title="How to play">?</button><button class="btn" id="tmw-x">✕</button></div>'
      + '<div id="tmw-body"></div><div class="tabs glass">' + [['bench', '🔧 Workbench'], ['exp', '🔭 Expedition'], ['engine', '⚡ Crew Engine']].map(function (t) { return '<div class="tab" data-tab="' + t[0] + '">' + t[1] + '</div>'; }).join('') + '</div>';
    $('#tmw-x', S.el).onclick = close; $('#tmw-help', S.el).onclick = howTo;
    $$('[data-tab]', S.el).forEach(function (t) { t.onclick = function () { S.tab = t.getAttribute('data-tab'); render(); }; });
    if (v.orch && v.orch.call) setTimeout(function () { if (S) toast('🎼 ' + esc(v.orch.call)); }, 900);
  }
  function render() {
    if (!S) return; $$('[data-tab]', S.el).forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-tab') === S.tab); });
    $('#tmw-eng', S.el).textContent = '⚡ ' + S.v.engine.strength + '%'; $('#tmw-pts', S.el).textContent = S.v.myPts || 0;
    if (S.gl) S.gl.view(S.tab === 'engine' ? 'engine' : 'bench');
    ({ bench: bench, exp: expedition, engine: engine })[S.tab]();
  }
  function howTo() {
    var b = $('#tmw-body', S.el), keep = b.innerHTML; try { w.sessionStorage.setItem('tmw-howto', '1'); } catch (_) {}
    var p = d.createElement('div'); p.className = 'panel glass'; p.style.zIndex = 6;
    p.innerHTML = '<div class="guide"><div class="av">🧑‍🔧</div><div><b>GUILD ENGINEER · YOUR GUIDE</b><br>' + esc(S.v.hook || '') + '</div></div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;font-size:13px;line-height:1.45">'
      + '<div class="glass" style="padding:12px"><div style="font-size:26px">🔧</div><b>Build machines</b><br>Every task the Council asked for is a machine. Drag a gear, a gauge, a timer and a crystal onto its sockets, then hit <b>▶ RUN</b>. It tells you exactly what broke.</div>'
      + '<div class="glass" style="padding:12px"><div style="font-size:26px">🔭</div><b>Go on expeditions</b><br>Tap a trail — the search is ready. Bring back one real find: it becomes a 💎 crystal. Crates hold other scouts\' finds… and fakes.</div>'
      + '<div class="glass" style="padding:12px"><div style="font-size:26px">⚡</div><b>Power the Crew Engine</b><br>The best machine for each task powers its bay. Beat it to take over. When every gauge passes 70, your crew\'s bid goes to the team — and if it wins, the whole world gets a 🌟 boon.</div></div>'
      + '<div style="font-size:11.5px;color:#a8987a;margin-top:10px">📎 ' + esc(S.v.disclosure || 'Inspired by a real-world request.') + '</div><div style="text-align:center;margin-top:12px"><button class="bigbtn" id="tmw-go">Let\'s build</button></div>';
    S.el.appendChild(p); $('#tmw-go', p).onclick = function () { p.remove(); }; void keep;
  }

  /* ═════════ 🔧 the workbench ═════════ */
  function partInfo(sock, id) {
    var K = S.v.kit.parts; if (!id) return null;
    if (sock === 'how') { var h = K.how.filter(function (x) { return x.id === id; })[0]; return h && { ic: '⚙️', t: h.text }; }
    if (sock === 'proof') { var p = K.proof.filter(function (x) { return x.id === id; })[0]; return p && { ic: '🔩', t: p.text }; }
    if (sock === 'when') { var s = SEASON[id]; return s && { ic: s[0], t: s[1] + ' · ' + s[2] }; }
    var c = S.v.crystals.filter(function (x) { return x.id === id; })[0]; return c && { ic: '💎', t: c.name };
  }
  function kindOf(id) { if (SEASON[id]) return 'when'; if (/^H\d+$/.test(id)) return 'how'; if (/^P\d+$/.test(id)) return 'proof'; return 'intel'; }
  function bench() {
    var v = S.v, m = machine(), b = S.builds[m.id], mine = v.mine[m.id], bay = v.bays[m.id], R = S.res[m.id];
    var made = v.kit.parts.how.filter(function (h) { return (h.mids || []).indexOf(m.id) >= 0; }), other = v.kit.parts.how.filter(function (h) { return (h.mids || []).indexOf(m.id) < 0; });
    var pc = function (id, ic, t, sub, cls, lp) { return '<div class="part ' + (cls || '') + (S.sel === id ? ' sel' : '') + '" data-part="' + esc(id) + '"><span class="ic">' + ic + '</span><span style="flex:1">' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + (lp ? '<span class="lp" data-lp="' + esc(id) + '" title="Inspect">🔍</span>' : '') + '</div>'; };
    $('#tmw-body', S.el).innerHTML = '<div class="mrow">' + v.kit.machines.map(function (x) { var mn = v.mine[x.id], by = v.bays[x.id]; return '<div class="mbtn glass' + (x.id === m.id ? ' on' : '') + '" data-m="' + esc(x.id) + '">' + x.icon + ' ' + esc(x.name) + (mn ? '<i>' + '★'.repeat(mn.stars) + '</i>' : '') + (by ? ' <span title="Bay powered">⚡</span>' : '') + (x.bounty ? ' <span class="bty">🎯×1.5</span>' : '') + '</div>'; }).join('') + '</div>'
      + '<div class="left glass"><h4>🧰 Parts bin</h4><div style="font-size:11px;color:#a8987a;margin:-4px 0 6px">Drag onto a glowing socket — or tap a part, then a socket.</div><div class="scroll">'
      + '<div class="grp">⚙️ Gears made for this machine</div>' + made.map(function (h) { return pc(h.id, '⚙️', h.text, 'drive gear', 'made'); }).join('')
      + '<div class="grp">🔩 Gauges</div>' + v.kit.parts.proof.map(function (p) { return pc(p.id, '🔩', p.text, 'proof gauge'); }).join('')
      + '<div class="grp">⏱ Timers</div>' + v.kit.parts.when.map(function (q) { var s = SEASON[q]; return pc(q, s[0], s[1], s[2]); }).join('')
      + '<div class="grp">💎 Crystals <a href="#" id="tmw-goexp" style="color:#8fd0ff;text-decoration:none">＋ get more</a></div>' + (v.crystals.length ? v.crystals.map(function (c) { return pc(c.id, '💎', c.name, (HTYPE[c.type] || c.type) + (c.checked ? ' · ✅ verified' : c.mine ? ' · your find' : ' · ❔ unchecked'), 'cry', c.inspect); }).join('') : '<div style="font-size:12px;color:#a8987a">None yet — take an 🔭 expedition.</div>')
      + '<div class="grp">⚙️ Other gears</div>' + other.map(function (h) { var mm = (h.mids || [])[0] && machine(h.mids[0]); return pc(h.id, '⚙️', h.text, mm ? 'made for ' + mm.name : 'general gear'); }).join('') + '</div></div>'
      + (R ? '<div class="rbub glass"><b style="font-size:16px;color:#ffcf7a">' + '★'.repeat(R.stars) + '<span style="opacity:.25">' + '★'.repeat(3 - R.stars) + '</span> ' + R.score + '</b> · ' + esc((R.msgs.filter(function (x) { return x[0] === 'b'; })[0] || R.msgs[0] || ['', 'Tap 📜 for details'])[1]) + '</div>' : '') + '<div class="right glass' + (R && w.innerWidth >= 1150 ? ' show' : '') + '"><div class="guide"><div class="av">🧑‍🔧</div><div><b>GUILD ENGINEER</b><br>Fit all four sockets, then ▶ RUN. Watch what sparks red — fix it and run again.</div></div>'
      + '<div class="mname">' + m.icon + ' ' + esc(m.name) + '</div><div class="head">' + esc(m.head) + '</div><details><summary style="cursor:pointer;font-size:11.5px;color:#a8987a;margin-top:6px">📜 The Council\'s exact words</summary><div class="req">' + esc(m.req) + '</div></details>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">' + Object.keys(m.judges).map(function (j) { var J = S.v.kit.judges.filter(function (x) { return x.id === j; })[0]; return J ? '<span class="chip" title="This machine is judged on it">' + J.icon + ' ' + esc(J.title) + '</span>' : ''; }).join('') + '</div>'
      + '<div style="font-size:11px;color:#a8987a">📜 What this machine writes into the Council letter</div><div class="letter" id="tmw-letter">' + letterLive(m, b) + '</div>'
      + '<label style="font-size:11.5px;color:#cdbd9c">✏️ Engrave a detail of your own <span style="color:#7cff9b">(+10)</span><input id="tmw-eng-in" maxlength="160" placeholder="a tool, a number, a partner…" value="' + esc(b.engrave || '') + '"></label>'
      + '<div id="tmw-res">' + (R ? resultHtml(R) : '') + '</div>'
      + '<div style="font-size:11.5px;color:#a8987a;margin-top:8px">' + (mine ? 'Your best: <b style="color:#ffcf7a">' + mine.score + '</b> ' + '★'.repeat(mine.stars) : 'Not built yet') + ' · ' + (bay ? '⚡ Bay: <b>' + esc(bay.by) + '</b> (' + bay.score + ')' : '⚡ Bay empty — the first good machine takes it!') + '</div></div>'
      + '<div class="run"><button class="btn info-t" id="tmw-info" title="Machine details">📜</button><button class="bigbtn" id="tmw-run">▶ RUN THE MACHINE</button><button class="btn" id="tmw-strip" title="Strip the machine">↺</button></div>';
    $$('[data-m]', S.el).forEach(function (e) { e.onclick = function () { S.mid = e.getAttribute('data-m'); S.sel = null; if (S.gl) S.gl.setBuild(); bench(); }; });
    $('#tmw-goexp', S.el).onclick = function (e) { e.preventDefault(); S.tab = 'exp'; render(); };
    $('#tmw-run', S.el).onclick = run; $('#tmw-info', S.el).onclick = function () { var r = $('.right', S.el); r.classList.toggle('show'); }; $('#tmw-strip', S.el).onclick = function () { S.builds[m.id] = {}; delete S.res[m.id]; if (S.gl) S.gl.setBuild(); bench(); };
    $('#tmw-eng-in', S.el).oninput = function () { b.engrave = this.value; $('#tmw-letter', S.el).innerHTML = letterLive(m, b); };
    $$('.part', S.el).forEach(dragify); $$('[data-lp]', S.el).forEach(function (e) { e.onclick = function (ev) { ev.stopPropagation(); inspect(e.getAttribute('data-lp')); }; });
    var inst = $('#tmw-inst', S.el); if (inst) inst.onclick = install;
    hotspots(); if (S.gl) S.gl.setBuild();
  }
  function letterLive(m, b) {
    var g = function (t) { return '<span class="gap">' + t + '</span>'; }, h = partInfo('how', b.how), p = partInfo('proof', b.proof), s = b.when && SEASON[b.when];
    var c = b.intel && S.v.crystals.filter(function (x) { return x.id === b.intel; })[0];
    return 'To ' + esc(m.head.replace(/…$/, '').replace(/^(\w)/, function (x) { return x.toLowerCase(); })) + ', our crew will ' + (h ? '<b>' + esc(h.t) + '</b>' : g('how')) + ' in ' + (s ? '<b>' + s[2] + '</b>' : g('when')) + ', and prove it with ' + (p ? '<b>' + esc(p.t) + '</b>' : g('proof')) + '.' + (b.engrave ? ' <b>' + esc(b.engrave) + '</b>' : '') + (c ? ' <i>Backed by: ' + esc(c.name) + '</i>' : '');
  }
  /* the four socket hotspots, pinned over the 3D sockets every frame (or a 2×2 grid without 3D) */
  function hotspots() {
    var H = $('#tmw-hots', S.el), b = S.builds[S.mid], R = S.res[S.mid]; if (S.tab !== 'bench') { H.innerHTML = ''; return; }
    H.innerHTML = SOCKS.map(function (k, i) { var p = partInfo(k[0], b[k[0]]); return '<div class="hot glass ' + (R && R.sock[k[0]] ? R.sock[k[0]] : '') + '" data-sock="' + k[0] + '" style="left:' + (S.gl ? -999 : (i % 2 ? 62 : 38)) + '%;top:' + (S.gl ? -999 : (i < 2 ? 42 : 62)) + '%"><div class="k">' + k[1] + ' ' + k[2] + '</div>' + (p ? '<div class="v">' + p.ic + ' ' + esc(p.t) + '</div>' : '<div class="e">' + k[3] + '</div>') + '</div>'; }).join('');
    $$('[data-sock]', H).forEach(function (e) { e.onclick = function () { if (S.sel) install1(S.sel, e.getAttribute('data-sock')); else if (b[e.getAttribute('data-sock')]) { delete b[e.getAttribute('data-sock')]; delete S.res[S.mid]; bench(); } }; });
  }
  function install1(id, sock) {
    var k = kindOf(id); if (k !== sock) { toast('That part fits the ' + SOCKS.filter(function (x) { return x[0] === k; })[0][2].toLowerCase() + ' socket', 'bad'); return; }
    S.builds[S.mid][sock] = id; S.sel = null; delete S.res[S.mid]; if (S.gl) S.gl.snap(sock); bench();
  }
  function dragify(el) {
    var id = el.getAttribute('data-part'), ghost = null, moved = false, sx = 0, sy = 0;
    el.addEventListener('pointerdown', function (e) { if (e.target.hasAttribute('data-lp')) return; sx = e.clientX; sy = e.clientY; moved = false; try { el.setPointerCapture(e.pointerId); } catch (_) {} });
    el.addEventListener('pointermove', function (e) { if (!el.hasPointerCapture || !el.hasPointerCapture(e.pointerId)) return; if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 7) return;
      if (!moved) { moved = true; ghost = el.cloneNode(true); ghost.classList.add('ghost'); ghost.style.width = el.offsetWidth + 'px'; S.el.appendChild(ghost); }
      ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; $$('[data-sock]', S.el).forEach(function (s) { var r = s.getBoundingClientRect(); s.classList.toggle('drop', e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom); }); });
    el.addEventListener('pointerup', function (e) {
      if (!moved) { S.sel = S.sel === id ? null : id; $$('.part', S.el).forEach(function (p) { p.classList.toggle('sel', p.getAttribute('data-part') === S.sel); }); if (S.sel) toast('Now tap a socket on the machine'); return; }
      if (ghost) ghost.remove(); var hit = $$('[data-sock]', S.el).filter(function (s) { var r = s.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; })[0];
      $$('[data-sock]', S.el).forEach(function (s) { s.classList.remove('drop'); }); if (hit) install1(id, hit.getAttribute('data-sock')); });
  }
  function resultHtml(R) {
    var m = machine(), J = S.v.kit.judges;
    return '<div style="margin-top:10px"><div class="stars">' + '★'.repeat(R.stars) + '<s>' + '★'.repeat(3 - R.stars) + '</s></div><div class="score" id="tmw-sc">' + R.score + '</div><div style="text-align:center;font-size:11px;color:#a8987a;letter-spacing:1px">POWER' + (R.points ? ' · +' + R.points + ' ⭐' : '') + (R.newBest ? ' · NEW BEST' : '') + '</div>'
      + Object.keys(m.judges).map(function (j) { var x = J.filter(function (y) { return y.id === j; })[0], v = R.judge[j] || 0; return x ? '<div class="jb"><span style="width:150px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + x.icon + ' ' + esc(x.title) + '</span><div class="bar"><i style="width:' + v + '%;background:' + (v >= 70 ? 'linear-gradient(90deg,#3fd98a,#9dffc4)' : v >= 40 ? 'linear-gradient(90deg,#e0a92a,#ffe08a)' : 'linear-gradient(90deg,#d63a3a,#ff8a7a)') + '"></i></div><b style="width:26px;text-align:right">' + v + '</b></div>' : ''; }).join('')
      + R.msgs.map(function (x) { return '<div class="msg ' + x[0] + '">' + esc(x[1]) + '</div>'; }).join('')
      + (R.canInstall && !S.preview ? '<button class="btn go" id="tmw-inst" style="width:100%;margin-top:6px">⚡ Install in the Crew Engine' + (R.bay ? ' — beats ' + esc(R.bay.by) + ' (' + R.bay.score + ')' : ' — the bay is empty!') + '</button>' : R.bay && R.score >= 45 && !S.preview ? '<div class="msg y">⚡ ' + esc(R.bay.by) + '\'s machine (' + R.bay.score + ') still powers this bay — beat it to take over.</div>' : '') + '</div>';
  }
  function run() {
    var m = machine(), b = S.builds[m.id], bt = $('#tmw-run', S.el); bt.disabled = true; if (S.gl) S.gl.run(true);
    var go = S.preview ? api().post('/admin/quests/ws/run', { userId: uid(), questId: S.qid, machine: m.id, build: b }) : api().post('/quests/ws/run', { userId: uid(), questId: S.qid, machine: m.id, build: b, consent: !!S.consent });
    var t0 = Date.now();
    go.then(function (R) { if (!R || !R.ok) throw new Error((R && R.error) || 'The machine would not start');
      setTimeout(function () { if (!S) return; S.res[m.id] = R; if (R.myPts != null) S.v.myPts = R.myPts; if (!S.preview && R.score >= (S.v.mine[m.id] ? S.v.mine[m.id].score : -1)) S.v.mine[m.id] = { score: R.best, stars: R.stars, build: JSON.parse(JSON.stringify(b)) };
        if (S.gl) S.gl.result(R); bench(); var sc = $('#tmw-sc', S.el); if (sc) rollUp(sc, R.score);
        if (R.fake) toast('💥 Fake crystal! Inspect crystals with 🔍 before you install them', 'bad'); else if (R.stars === 3) toast('✨ Three stars — it purrs!', 'good'); else if (R.newBest) toast('⭐ New best: ' + R.score, 'good');
      }, Math.max(0, 1500 - (Date.now() - t0)));
    }).catch(function (e) { if (S && S.gl) S.gl.run(false); toast(esc(e.message), 'bad'); bt.disabled = false; });
  }
  function rollUp(el, to) { var t0 = performance.now(); (function f(t) { var k = Math.min(1, (t - t0) / 700); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1 && S) requestAnimationFrame(f); })(t0); }
  function install() {
    var m = machine(), bt = $('#tmw-inst', S.el); bt.disabled = true;
    api().post('/quests/ws/install', { userId: uid(), questId: S.qid, machine: m.id, consent: !!S.consent }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'Could not install'); S.v.engine = r.engine; return reload().then(function () {
        toast('⚡ Your ' + esc(m.name) + ' now powers the Crew Engine!' + (r.took ? ' (took it from ' + esc(r.took) + ')' : ''), 'good'); S.tab = 'engine'; S.flash = m.id; render();
        if (r.status === 'complete') setTimeout(function () { if (S) toast('🎉 The Crew Engine roars — the bid goes to the team!', 'good'); }, 1600); }); })
      .catch(function (e) { bt.disabled = false; toast(esc(e.message), 'bad'); });
  }
  function inspect(id) {
    var c = S.v.crystals.filter(function (x) { return x.id === id; })[0]; if (!c) return; if (S.gl) S.gl.crystal(true);
    var p = d.createElement('div'); p.className = 'panel glass'; p.style.zIndex = 6; p.style.width = 'min(460px,92vw)';
    p.innerHTML = '<h4>🔍 Inspect the crystal</h4><div style="font:800 18px inherit">' + esc(c.name) + '</div><div style="font-size:12px;color:#a8987a;margin:4px 0">' + (HTYPE[c.type] || c.type) + (c.url ? ' · <a href="' + esc(c.url) + '" target="_blank" rel="noopener nofollow" style="color:#8fd0ff">' + esc(c.url) + ' ↗</a>' : '') + '</div><div style="font-size:14px;line-height:1.45">' + esc(c.note) + '</div>'
      + '<div class="guide" style="margin-top:10px"><div class="av">📸</div><div><b>EVIDENCE COLLECTOR</b><br>Does this really belong in this quest? Peek at the link. Fakes crack machines — scrap them for a sharp-eyes bonus.</div></div>'
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn go" data-ans="solid">✅ It\'s real</button><button class="btn" data-ans="weak" style="background:linear-gradient(180deg,#ff7a6a,#c23a2a);border:0;color:#fff">🗑 Fake — scrap it</button></div><div style="text-align:center;margin-top:8px"><button class="btn" id="tmw-pc">Later</button></div>';
    S.el.appendChild(p); $('#tmw-pc', p).onclick = function () { p.remove(); if (S.gl) S.gl.crystal(false); };
    $$('[data-ans]', p).forEach(function (bt) { bt.onclick = function () { var ans = bt.getAttribute('data-ans');
      (S.preview ? Promise.resolve({ ok: true }) : api().post('/quests/answer', { userId: uid(), questId: S.qid, item: 'hrev:' + id, answer: ans, consent: !!S.consent })).then(function (r) {
        if (!r || !r.ok) throw new Error((r && r.error) || 'Not counted'); p.remove(); if (S.gl) S.gl.crystal(false);
        if (r.decoy) toast(esc(r.reveal || ''), r.correct ? 'good' : 'bad'); else toast(ans === 'weak' ? '🗳️ Flagged — the crew decides. +2 if you are right.' : '🗳️ Vouched — the crew decides. +2 if you are right.');
        Object.keys(S.builds).forEach(function (k) { if (S.builds[k].intel === id && (ans === 'weak' || r.decoy && !r.correct)) { if (ans === 'weak') delete S.builds[k].intel; } });
        return reload().then(render); }).catch(function (e) { toast(esc(e.message), 'bad'); }); }; });
  }

  /* ═════════ 🔭 expedition ═════════ */
  function expedition() {
    var v = S.v; $('#tmw-hots', S.el).innerHTML = '';
    $('#tmw-body', S.el).innerHTML = '<div class="panel glass"><div class="guide"><div class="av">🧭</div><div><b>TRAIL SCOUT</b><br>Pick a trail — the Guild already wrote the search. Bring back ONE good find: it becomes a 💎 crystal that powers machines. Verified crystals give full power.</div></div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:10px">' + v.hunts.map(function (h, i) { return '<div class="glass" style="padding:10px;cursor:pointer" data-h="' + i + '"><div style="font-size:24px">' + h.icon + '</div><b style="font-size:13px">' + esc(h.title) + '</b><div style="font-size:11px;color:#a8987a">' + h.found + ' / ' + h.need + ' verified</div><div style="height:5px;border-radius:4px;background:rgba(255,255,255,.08);margin-top:5px;overflow:hidden"><i style="display:block;height:100%;width:' + Math.min(100, Math.round(100 * h.found / Math.max(1, h.need))) + '%;background:#8fd0ff"></i></div></div>'; }).join('') + '</div>'
      + '<div id="tmw-hunt"></div>'
      + '<div class="glass" style="padding:12px;margin-top:10px;display:flex;align-items:center;gap:12px"><div style="font-size:42px;cursor:pointer;transition:transform .2s" id="tmw-crate">📦</div><div style="flex:1"><b>Salvage crate</b> <span class="chip">' + v.crates.left + ' / ' + v.crates.per + ' today</span><div style="font-size:12px;color:#a8987a">Crystals other scouts brought back wash up here — and tricksters plant fakes. Open one, then 🔍 inspect it at your bench.</div></div></div></div>';
    $$('[data-h]', S.el).forEach(function (e) { e.onclick = function () { hunt(v.hunts[Number(e.getAttribute('data-h'))]); }; });
    var first = v.hunts.filter(function (h) { return h.found < h.need; })[0] || v.hunts[0]; if (first) hunt(first);
    $('#tmw-crate', S.el).onclick = function () { var c = this; if (S.preview) return toast('Crates open for players'); c.style.transform = 'rotate(-12deg) scale(1.2)';
      api().post('/quests/ws/crate', { userId: uid(), questId: S.qid, consent: !!S.consent }).then(function (r) { c.style.transform = ''; if (!r || !r.ok) throw new Error((r && r.error) || 'Empty');
        if (S.gl) S.gl.crystal(true, 1800); toast('📦 A ' + esc(HTYPE[r.crystal.type] || r.crystal.type) + ' crystal: “' + esc(r.crystal.name) + '” — inspect it before you trust it!'); return reload().then(function () { if (S && S.tab === 'exp') expedition(); }); })
        .catch(function (e) { c.style.transform = ''; toast(esc(e.message), 'bad'); }); };
  }
  function hunt(h) {
    var el = $('#tmw-hunt', S.el); if (!el) return;
    el.innerHTML = '<div class="glass" style="padding:12px"><b style="font-size:15px">' + h.icon + ' ' + esc(h.title) + '</b><div style="font-size:12.5px;color:#cdbd9c;margin:4px 0 8px">' + esc(h.lore || '') + '</div>'
      + '<div style="font:800 11px inherit;letter-spacing:1px;color:#8fd0ff;margin-bottom:4px">🗺️ TRAILS — TAP ONE</div>' + (h.search || []).map(function (l) { return '<a class="trail" href="' + esc(l.url) + '" target="_blank" rel="noopener nofollow">' + esc(l.label) + ' ↗</a>'; }).join('')
      + ((h.chips || []).length ? '<div style="font:800 11px inherit;letter-spacing:1px;color:#ffcf7a;margin:8px 0 4px">🎲 HAZARD CHIPS</div>' + h.chips.map(function (c, i) { return '<span class="chip" style="cursor:pointer;margin:2px" data-chip="' + i + '">' + esc(c.risk) + '</span>'; }).join('') : '')
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px"><label style="font-size:11.5px;color:#cdbd9c">' + esc(h.fields[0]) + '<input id="tmw-h0"></label><label style="font-size:11.5px;color:#cdbd9c">' + esc(h.fields[1]) + '<input id="tmw-h1" placeholder="https://…"></label></div>'
      + '<label style="font-size:11.5px;color:#cdbd9c">' + esc(h.fields[2]) + '<textarea id="tmw-h2" rows="2"></textarea></label><div style="text-align:right;margin-top:8px"><button class="btn go" id="tmw-hs">💎 Forge it into a crystal</button></div></div>';
    $$('[data-chip]', el).forEach(function (c) { c.onclick = function () { var x = h.chips[Number(c.getAttribute('data-chip'))]; $('#tmw-h0', el).value = x.risk.replace(/^\S+\s/, ''); $('#tmw-h2', el).value = x.fix; }; });
    $('#tmw-hs', el).onclick = function () { var bt = this; if (S.preview) return toast('Finds are saved for players'); bt.disabled = true;
      api().post('/quests/answer', { userId: uid(), questId: S.qid, item: 'hunt:' + h.type, answer: { name: $('#tmw-h0', el).value.trim(), url: $('#tmw-h1', el).value.trim(), note: $('#tmw-h2', el).value.trim() }, consent: !!S.consent }).then(function (r) {
        if (!r || !r.ok) throw new Error((r && r.error) || 'Not quite yet'); if (S.gl) S.gl.crystal(true, 1800); toast('💎 New crystal! It powers machines now — full power once the crew verifies it.', 'good'); return reload().then(function () { S.tab = 'bench'; render(); }); })
        .catch(function (e) { bt.disabled = false; toast(esc(e.message), 'bad'); }); };
  }

  /* ═════════ ⚡ the crew engine ═════════ */
  function engine() {
    var v = S.v, E = v.engine; $('#tmw-hots', S.el).innerHTML = '';
    $('#tmw-body', S.el).innerHTML = '<div class="gauges glass"><div style="grid-column:1/-1;display:flex;align-items:center;gap:12px"><div class="score" style="font-size:38px">' + E.strength + '%</div><div style="flex:1"><b style="font-size:15px">⚡ The Crew Engine</b><div style="font-size:12px;color:#a8987a">' + E.lit + ' / ' + E.bays + ' bays powered · ' + E.strong + ' running strong (70+)' + (E.ready ? ' · <b style="color:#7cff9b">READY — the bid goes to the team</b>' : ' · every gauge must pass 70') + '</div></div>' + (v.orch && v.orch.bounty ? '<span class="chip" style="color:#7cff9b">🎯 Bounty: ' + esc(v.orch.bounty.icon + ' ' + v.orch.bounty.name) + ' ×1.5</span>' : '') + '</div>'
      + E.gauges.map(function (g) { return '<div class="jb"><span style="width:170px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + g.icon + ' ' + esc(g.title) + '</span><div class="bar"><i style="width:' + g.pct + '%;background:' + (g.pct >= 70 ? 'linear-gradient(90deg,#3fd98a,#9dffc4)' : g.pct >= 40 ? 'linear-gradient(90deg,#e0a92a,#ffe08a)' : 'linear-gradient(90deg,#d63a3a,#ff8a7a)') + '"></i></div><b style="width:28px;text-align:right">' + g.pct + '</b></div>'; }).join('') + '</div>'
      + '<div id="tmw-bays"></div>' + (S.gl ? '' : '<div class="panel glass" style="top:62%"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">' + v.kit.machines.map(bayHtml).join('') + '</div></div>');
    if (S.gl) { S.gl.engine(v); $('#tmw-bays', S.el).innerHTML = v.kit.machines.map(function (m) { return bayHtml(m).replace('style="position:relative;transform:none"', 'style="left:-999px;top:-999px"'); }).join(''); }
    $$('[data-bay]', S.el).forEach(function (e) { e.onclick = function () { S.mid = e.getAttribute('data-bay'); S.tab = 'bench'; render(); }; });
  }
  function bayHtml(m) { var b = S.v.bays[m.id]; return '<div class="bay glass ' + (b ? (b.score >= 70 ? 'lit' : 'weak') : '') + '" data-bay="' + esc(m.id) + '" style="position:relative;transform:none">' + m.icon + '<b>' + esc(m.name) + '</b>' + (b ? '⚡ ' + b.score + ' · ' + esc(b.by) : '<span style="color:#ff9a8a">empty — build it!</span>') + '</div>'; }

  /* ═════════ the 3D workshop ═════════ */
  function build3d(T) {
    var cv = $('canvas.gl', S.el), R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); R.setSize(w.innerWidth, w.innerHeight, false);
    var sc = new T.Scene(), cam = new T.PerspectiveCamera(42, w.innerWidth / w.innerHeight, 0.05, 120);
    var FX = w.TMRealism ? w.TMRealism.apply(T, R, sc, { sky: [[0, '#140f14'], [0.4, '#3a2a22'], [0.5, '#c9884a'], [0.53, '#3a2a1a'], [1, '#100c08']], sunDir: [-0.35, 0.9, 0.45], sunIntensity: 1.6, sunColor: 0xffd7a8, exposure: 1.1, background: false, shadowSpan: 8 }) : null;
    if (!FX) { R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; sc.add(new T.DirectionalLight(0xffd7a8, 1.6)); }
    sc.background = new T.Color(0x09070a); sc.fog = new T.Fog(0x09070a, 9, 30);
    var metal = function (c, r) { return FX ? FX.metal(c, r) : new T.MeshStandardMaterial({ color: c, metalness: 1, roughness: r == null ? 0.25 : r }); };
    var brass = metal(0xd9a441, 0.28), darkBrass = metal(0x7a5520, 0.4), steel = metal(0x9aa3ad, 0.32), copper = metal(0xc8703a, 0.3);
    var shade = function (o, c, r) { if (FX) FX.shade(o, c, r); else o.traverse(function (x) { if (x.isMesh) { x.castShadow = c; x.receiveShadow = r; } }); return o; };
    /* room: plank floor, brick-ish back wall, warm hanging lamps */
    var woodM = new T.MeshStandardMaterial({ color: 0x5a3720, roughness: 0.62 }); if (FX && FX.q !== 'low') FX.proc(woodM, 'wood', { scale: 1.6 });
    var floorM = new T.MeshStandardMaterial({ color: 0x2c1d14, roughness: 0.85 }); if (FX && FX.q !== 'low') FX.proc(floorM, 'wood', { scale: 0.7 });
    var floor = new T.Mesh(new T.PlaneGeometry(60, 60), floorM); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
    var wallM = new T.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.95 }); if (FX && FX.q !== 'low') FX.proc(wallM, 'rock', { scale: 3 });
    var wall = new T.Mesh(new T.PlaneGeometry(60, 14), wallM); wall.position.set(0, 7, -4.2); wall.receiveShadow = true; sc.add(wall);
    var bench = new T.Group(), top = new T.Mesh(new T.BoxGeometry(4.6, 0.16, 2.2), woodM); top.position.y = 0.92; bench.add(top);
    [[-2.1, -0.95], [2.1, -0.95], [-2.1, 0.95], [2.1, 0.95]].forEach(function (p) { var l = new T.Mesh(new T.BoxGeometry(0.16, 0.92, 0.16), woodM); l.position.set(p[0], 0.46, p[1]); bench.add(l); });
    sc.add(shade(bench, true, true));
    var lamp = function (x, z, c, i) { var g = new T.Group(), shadeM = new T.Mesh(new T.ConeGeometry(0.34, 0.3, 24, 1, true), darkBrass); shadeM.material = darkBrass; shadeM.position.y = 0; g.add(shadeM);
      var bulb = new T.Mesh(new T.SphereGeometry(0.09, 16, 12), new T.MeshBasicMaterial({ color: c })); bulb.position.y = -0.1; g.add(bulb); var cord = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 3, 6), steel); cord.position.y = 1.6; g.add(cord);
      var L = new T.PointLight(c, i, 9, 2); L.position.y = -0.15; if (FX && FX.q === 'high' && x === 0) { L.castShadow = true; L.shadow.mapSize.set(1024, 1024); L.shadow.bias = -0.002; } g.add(L); g.position.set(x, 3.0, z); sc.add(g); return L; };
    lamp(0, 0.2, 0xffc98a, 2.6); lamp(-3.4, -1.5, 0xff9a55, 1.2); lamp(3.4, -1.5, 0xff9a55, 1.2);
    sc.add(new T.HemisphereLight(0x8a6a50, 0x120c08, 0.35));
    /* shelves with jars and tools on the back wall (set dressing) */
    for (var sh = 0; sh < 2; sh++) { var shelf = new T.Mesh(new T.BoxGeometry(5.5, 0.08, 0.4), woodM); shelf.position.set(0, 2.2 + sh * 0.9, -3.9); sc.add(shade(shelf, true, true));
      for (var j = 0; j < 9; j++) { var jar = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.26 + (j % 3) * 0.06, 14), new T.MeshPhysicalMaterial({ color: [0x7ad0ff, 0xffb35c, 0x9dffc4, 0xff7a9a][(j + sh) % 4], roughness: 0.1, transmission: 0.5, transparent: true, opacity: 0.85, emissive: [0x113344, 0x442200, 0x114422, 0x441122][(j + sh) % 4] })); jar.position.set(-2.4 + j * 0.6, 2.4 + sh * 0.9, -3.85); sc.add(jar); } }

    /* ── the machine: base plate, central core, four socket rings joined by glowing pipes ── */
    var M = new T.Group(); M.position.set(0, 1.0, 0.1); sc.add(M);
    var base = new T.Mesh(new T.CylinderGeometry(1.25, 1.35, 0.12, 64), darkBrass); base.position.y = 0.06; M.add(base);
    var rim = new T.Mesh(new T.TorusGeometry(1.3, 0.035, 12, 96), brass); rim.rotation.x = Math.PI / 2; rim.position.y = 0.12; M.add(rim);
    for (var r0 = 0; r0 < 16; r0++) { var bolt = new T.Mesh(new T.SphereGeometry(0.035, 10, 8), brass); var a0 = r0 / 16 * Math.PI * 2; bolt.position.set(Math.cos(a0) * 1.18, 0.13, Math.sin(a0) * 1.18); M.add(bolt); }
    var coreGlass = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.9, 40, 1, true), new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transmission: 0.9, transparent: true, opacity: 0.35, side: T.DoubleSide, clearcoat: 1 })); coreGlass.position.y = 0.6; M.add(coreGlass);
    var capM = brass; [0.15, 1.05].forEach(function (y) { var cap = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.08, 40), capM); cap.position.y = y; M.add(cap); });
    var orbM = new T.MeshStandardMaterial({ color: 0x331a08, emissive: 0xff8a2a, emissiveIntensity: 0.6, roughness: 0.3 }), orb = new T.Mesh(new T.IcosahedronGeometry(0.17, 3), orbM); orb.position.y = 0.6; M.add(orb);
    var orbL = new T.PointLight(0xff8a2a, 1.2, 4, 2); orbL.position.y = 0.6; M.add(orbL);
    var POS = { how: [-0.82, 0.45], proof: [0.82, 0.45], when: [-0.82, -0.55], intel: [0.82, -0.55] }, sockets = {};
    Object.keys(POS).forEach(function (k) { var p = POS[k], g = new T.Group(); g.position.set(p[0], 0.14, p[1]);
      var ped = new T.Mesh(new T.CylinderGeometry(0.2, 0.25, 0.22, 32), darkBrass); ped.position.y = 0.11; g.add(ped);
      var ringM = new T.MeshStandardMaterial({ color: 0x302010, emissive: 0xffb35c, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.35 }), ring = new T.Mesh(new T.TorusGeometry(0.28, 0.03, 12, 64), ringM); ring.rotation.x = Math.PI / 2; ring.position.y = 0.23; g.add(ring);
      var pipe = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0, 0.12, 0), new T.Vector3(-p[0] * 0.45, 0.32, -p[1] * 0.45), new T.Vector3(-p[0] * 0.78, 0.4, -p[1] * 0.78)]), 24, 0.035, 10), new T.MeshStandardMaterial({ color: 0x40220f, emissive: 0x2a6aff, emissiveIntensity: 0, metalness: 0.8, roughness: 0.3 })); g.add(pipe);
      var holder = new T.Group(); holder.position.y = 0.42; g.add(holder); M.add(g); sockets[k] = { g: g, ring: ring, ringM: ringM, pipe: pipe, holder: holder, part: null, state: null }; });
    shade(M, true, true);
    /* part models */
    function gearGeo(teeth, r1, r2, hole) { var s = new T.Shape(), n = teeth * 4; for (var i = 0; i <= n; i++) { var a = i / n * Math.PI * 2, rr = (i % 4 < 2) ? r2 : r1; var x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (i === 0) s.moveTo(x, y); else s.lineTo(x, y); } var h = new T.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h); return new T.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2, curveSegments: 6 }); }
    var MODELS = {
      how: function () { var g = new T.Group(), a = new T.Mesh(gearGeo(14, 0.17, 0.21, 0.05), brass); a.rotation.x = -Math.PI / 2; g.add(a); var b = new T.Mesh(gearGeo(9, 0.09, 0.12, 0.03), copper); b.rotation.x = -Math.PI / 2; b.position.set(0.2, 0.07, 0.12); g.add(b); g.userData.spin = [a, b]; return g; },
      proof: function () { var g = new T.Group(), body = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.08, 40), brass); body.rotation.x = Math.PI / 2.4; g.add(body);
        var face = new T.Mesh(new T.CircleGeometry(0.15, 40), new T.MeshStandardMaterial({ color: 0xf2e6c8, roughness: 0.6 })); face.position.set(0, 0.035, 0.03); face.rotation.x = -Math.PI / 2 + Math.PI / 2.4 - Math.PI / 2 + Math.PI / 2; face.lookAt(0, 1, 0.45); g.add(face);
        var needle = new T.Mesh(new T.BoxGeometry(0.012, 0.13, 0.008), new T.MeshStandardMaterial({ color: 0xaa1a1a })); needle.position.copy(face.position); needle.quaternion.copy(face.quaternion); needle.translateZ(0.01); needle.translateY(0.05); g.add(needle); g.userData.needle = needle; return g; },
      when: function () { var g = new T.Group(), body = new T.Mesh(new T.CylinderGeometry(0.16, 0.18, 0.1, 40), steel); g.add(body); var face = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 0.012, 40), new T.MeshStandardMaterial({ color: 0x1a1a22, emissive: 0x3a5aff, emissiveIntensity: 0.25 })); face.position.y = 0.056; g.add(face);
        for (var i = 0; i < 12; i++) { var t = new T.Mesh(new T.BoxGeometry(0.012, 0.01, 0.03), brass); var a = i / 12 * Math.PI * 2; t.position.set(Math.cos(a) * 0.11, 0.066, Math.sin(a) * 0.11); t.rotation.y = -a; g.add(t); }
        var hand = new T.Mesh(new T.BoxGeometry(0.1, 0.012, 0.014), brass); hand.position.set(0.04, 0.07, 0); var hp = new T.Group(); hp.position.y = 0; hp.add(hand); g.add(hp); g.userData.hand = hp; return g; },
      intel: function (fake) { var g = new T.Group(), col = fake ? 0xff5aa0 : 0x5ac8ff, gem = new T.Mesh(new T.OctahedronGeometry(0.13, 0), FX ? FX.gem(col) : new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.05 })); gem.scale.y = 1.6; gem.position.y = 0.1; g.add(gem);
        var L = new T.PointLight(col, 0.8, 1.6, 2); L.position.y = 0.1; g.add(L); g.userData.gem = gem; return g; } };
    /* steam + sparks */
    var puffTex = (function () { var c = d.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
    var puffs = []; for (var pi = 0; pi < 26; pi++) { var sp = new T.Sprite(new T.SpriteMaterial({ map: puffTex, transparent: true, opacity: 0, depthWrite: false, color: 0xfff0e0 })); sp.scale.set(0.3, 0.3, 0.3); M.add(sp); puffs.push({ s: sp, life: 0 }); }
    var SPN = 160, spG = new T.BufferGeometry(), spP = new Float32Array(SPN * 3), spV = []; for (var si = 0; si < SPN; si++) spV.push({ x: 0, y: 0, z: 0, life: 0 });
    spG.setAttribute('position', new T.BufferAttribute(spP, 3)); var sparks = new T.Points(spG, new T.PointsMaterial({ color: 0xffb04a, size: 0.035, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); sc.add(sparks);
    function burst(pos, col, n) { sparks.material.color.setHex(col || 0xffb04a); for (var i = 0, k = 0; i < SPN && k < (n || 40); i++) { var p = spV[i]; if (p.life > 0) continue; p.x = pos.x; p.y = pos.y; p.z = pos.z; p.vx = (Math.random() - 0.5) * 2.2; p.vy = Math.random() * 2.4 + 0.6; p.vz = (Math.random() - 0.5) * 2.2; p.life = 0.6 + Math.random() * 0.5; k++; } }
    /* the engine hall: a semicircle of pedestals behind a sliding wall */
    var hall = new T.Group(); hall.position.set(0, 0, -16); sc.add(hall); var hallLight = new T.PointLight(0x9ad0ff, 1.4, 22, 2); hallLight.position.set(0, 5, -14); sc.add(hallLight);
    var boiler = new T.Mesh(new T.CylinderGeometry(1.1, 1.3, 3.2, 48), copper); boiler.position.set(0, 1.6, -2.4); hall.add(boiler); var dome = new T.Mesh(new T.SphereGeometry(1.1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), brass); dome.position.set(0, 3.2, -2.4); hall.add(dome);
    var hallFloor = new T.Mesh(new T.CircleGeometry(9, 64), metal(0x1a1612, 0.6)); hallFloor.rotation.x = -Math.PI / 2; hallFloor.position.y = 0.01; hall.add(hallFloor);
    var pedestals = []; shade(hall, true, true);
    function engineBuild(v) {
      pedestals.forEach(function (p) { hall.remove(p.g); }); pedestals = []; var n = v.kit.machines.length;
      v.kit.machines.forEach(function (m, i) { var a = Math.PI * (0.08 + 0.84 * (n === 1 ? 0.5 : i / (n - 1))), x = -Math.cos(a) * 6.6, z = -Math.sin(a) * 3.6 + 1.6, g = new T.Group(); g.position.set(x, 0, z);
        var B = v.bays[m.id], lit = !!B, col = !B ? 0x332222 : B.score >= 70 ? 0x5dffa0 : 0xffd34d;
        var ped = new T.Mesh(new T.CylinderGeometry(0.55, 0.7, 0.9, 32), darkBrass); ped.position.y = 0.45; g.add(ped);
        var core = new T.Mesh(new T.IcosahedronGeometry(0.28, 2), new T.MeshStandardMaterial({ color: 0x111111, emissive: col, emissiveIntensity: lit ? 1.6 : 0.15, roughness: 0.3 })); core.position.y = 1.35; g.add(core);
        var cage = new T.Mesh(new T.TorusGeometry(0.42, 0.025, 8, 48), brass); cage.position.y = 1.35; g.add(cage); var cage2 = cage.clone(); cage2.rotation.y = Math.PI / 2; g.add(cage2);
        if (lit) { var L = new T.PointLight(col, 1.2, 3.5, 2); L.position.y = 1.4; g.add(L); var col2 = new T.Mesh(new T.CylinderGeometry(0.06, 0.2, 2.6, 16, 1, true), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); col2.position.y = 2.6; g.add(col2); }
        g.userData = { core: core, cage: cage, cage2: cage2, lit: lit, id: m.id, spin: 0.4 + i * 0.05 }; hall.add(shade(g, true, false)); pedestals.push({ g: g, m: m });
        if (S.flash === m.id) { setTimeout(function () { burst(new T.Vector3(x, 1.35, z - 16), 0x9dffc4, 120); }, 900); } });
      S.flash = null; boilerGlow = v.engine.strength / 100;
    }
    var boilerGlow = 0, viewT = { pos: new T.Vector3(0, 3.0, 4.6), look: new T.Vector3(0, 1.15, 0) }, camPos = viewT.pos.clone(), camLook = viewT.look.clone(), mode = 'bench', running = 0, crystalShow = 0;
    function view(m0) { mode = m0; if (m0 === 'engine') { viewT.pos.set(0, 4.6, -5.2); viewT.look.set(0, 1.3, -16.2); } else { var wide = w.innerWidth >= 1150; viewT.pos.set(wide ? -0.15 : 0, wide ? 3.0 : 3.4, wide ? 4.6 : 5.6); viewT.look.set(wide ? -0.15 : 0, 1.15, 0); } }
    function setBuild() { var b = S.builds[S.mid] || {}; Object.keys(sockets).forEach(function (k) { var s = sockets[k], want = b[k] ? k + ':' + b[k] : null; if (s.key === want) return; if (s.part) { s.holder.remove(s.part); s.part = null; } s.key = want; s.state = null;
        if (want) { var fake = k === 'intel' && false; s.part = MODELS[k](fake); s.part.scale.setScalar(0.001); s.part.userData.grow = 0; s.holder.add(s.part); } }); applyStates(S.res[S.mid]); }
    function snap(k) { var s = sockets[k]; if (!s) return; var p = new T.Vector3(); s.ring.getWorldPosition(p); burst(p, 0xffd98a, 30); }
    function applyStates(Rz) { Object.keys(sockets).forEach(function (k) { var s = sockets[k], st = Rz && Rz.sock[k]; s.state = st || null; s.ringM.emissive.setHex(st === 'ok' ? 0x2aff8a : st === 'mid' ? 0xffc23a : st === 'bad' ? 0xff3a2a : 0xffb35c); s.ringM.emissiveIntensity = st ? 1.4 : 0.35; s.pipe.material.emissiveIntensity = st === 'ok' ? 1.2 : st === 'mid' ? 0.5 : 0; s.pipe.material.emissive.setHex(st === 'ok' ? 0x3aa0ff : 0xffa030); }); }
    function result(Rz) { running = 0; applyStates(Rz); var c = Rz.score >= 70 ? 0x2aff8a : Rz.score >= 45 ? 0xffc23a : 0xff3a2a; orbM.emissive.setHex(c); orbL.color.setHex(c); orbM.emissiveIntensity = 1.2 + Rz.score / 50; orbL.intensity = 1 + Rz.score / 30;
      Object.keys(sockets).forEach(function (k) { if (sockets[k].state === 'bad') { var p = new T.Vector3(); sockets[k].ring.getWorldPosition(p); burst(p, 0xff6a3a, 60); } }); if (Rz.score >= 90) burst(new T.Vector3(0, 1.9, 0.1), 0x9dffc4, 120); shake = Rz.fake ? 0.5 : Rz.stars === 0 ? 0.25 : 0; }
    var shake = 0;
    /* hotspots follow the sockets on screen */
    var v3 = new T.Vector3();
    function pinBays() { pedestals.forEach(function (p) { var e = S.el.querySelector('[data-bay="' + p.m.id + '"]'); if (!e) return; p.g.getWorldPosition(v3); v3.y += 1.95 + (pedestals.indexOf(p) % 2) * 0.55; v3.project(cam); e.style.left = ((v3.x * 0.5 + 0.5) * w.innerWidth) + 'px'; e.style.top = ((-v3.y * 0.5 + 0.5) * w.innerHeight) + 'px'; }); }
    function pinHots() { if (S.tab === 'engine') return pinBays(); if (S.tab !== 'bench') return; Object.keys(sockets).forEach(function (k) { var e = S.el.querySelector('[data-sock="' + k + '"]'); if (!e) return; sockets[k].ring.getWorldPosition(v3); v3.y += (k === 'how' || k === 'proof') ? 0.55 : -0.05; v3.project(cam);
        var x = (v3.x * 0.5 + 0.5) * w.innerWidth, y = (-v3.y * 0.5 + 0.5) * w.innerHeight; if (k === 'when' || k === 'intel') y += 70; e.style.left = x + 'px'; e.style.top = y + 'px'; }); }
    var post = FX && FX.post ? FX.post(cam, { bloom: 0.9, threshold: 0.75 }) : null;
    function onResize() { R.setSize(w.innerWidth, w.innerHeight, false); cam.aspect = w.innerWidth / w.innerHeight; cam.updateProjectionMatrix(); if (post) post.setSize(); }
    w.addEventListener('resize', onResize);
    var t0 = performance.now(), last = t0, gl = { R: R, raf: 0, onResize: onResize, view: view, setBuild: setBuild, snap: snap, result: result, run: function (on) { running = on ? 1 : 0; if (on) { orbM.emissive.setHex(0xffb35c); orbM.emissiveIntensity = 2.2; } }, engine: engineBuild, crystal: function (on, ms) { crystalShow = on ? 1 : 0; if (ms) setTimeout(function () { crystalShow = 0; }, ms); } };
    var showGem = MODELS.intel(false); showGem.position.set(0, 2.3, 0.6); showGem.scale.setScalar(0.001); sc.add(showGem);
    function loop(now) {
      if (!S || S.gl !== gl) return; gl.raf = requestAnimationFrame(loop); var rdt = Math.min(0.5, (now - last) / 1000), dt = Math.min(0.05, rdt), t = (now - t0) / 1000; last = now;
      camPos.lerp(viewT.pos, 1 - Math.pow(0.02, rdt)); camLook.lerp(viewT.look, 1 - Math.pow(0.02, rdt)); wall.visible = mode === 'bench';
      var sway = mode === 'bench' ? Math.sin(t * 0.25) * 0.12 : Math.sin(t * 0.2) * 0.5; cam.position.set(camPos.x + sway + (shake ? (Math.random() - 0.5) * shake * 0.1 : 0), camPos.y + (shake ? (Math.random() - 0.5) * shake * 0.08 : 0), camPos.z); cam.lookAt(camLook); shake = Math.max(0, shake - dt * 0.6);
      Object.keys(sockets).forEach(function (k) { var s = sockets[k], p = s.part; if (p) { if (p.userData.grow < 1) { p.userData.grow = Math.min(1, p.userData.grow + dt * 3.5); var e = p.userData.grow; p.scale.setScalar(1 + Math.sin(e * Math.PI) * 0.25 - (1 - e)); }
          var sp = running ? 7 : s.state === 'ok' ? 1.4 : 0.25; if (p.userData.spin) { p.userData.spin[0].rotation.z += dt * sp; p.userData.spin[1].rotation.z -= dt * sp * 1.6; } if (p.userData.hand) p.userData.hand.rotation.y -= dt * (running ? 6 : 0.4); if (p.userData.needle) p.userData.needle.rotation.z = Math.sin(t * (running ? 14 : 1.2)) * (running ? 0.9 : 0.15);
          if (p.userData.gem) { p.userData.gem.rotation.y += dt * 0.8; p.userData.gem.position.y = 0.1 + Math.sin(t * 2 + 1) * 0.02; } if (s.state === 'bad' && Math.random() < dt * 4) { s.ring.getWorldPosition(v3); burst(v3, 0xff6a3a, 6); } }
        if (running) s.pipe.material.emissiveIntensity = 0.6 + Math.sin(t * 18 + k.length) * 0.6; });
      orb.rotation.y += dt * (running ? 6 : 0.6); orb.scale.setScalar(1 + Math.sin(t * (running ? 20 : 2)) * (running ? 0.12 : 0.04));
      puffs.forEach(function (p, i) { if (p.life <= 0 && (running ? Math.random() < dt * 30 : Math.random() < dt * 0.6)) { p.life = 1; p.s.position.set((Math.random() - 0.5) * 0.3, 1.1, (Math.random() - 0.5) * 0.3); p.s.material.opacity = 0; }
        if (p.life > 0) { p.life -= dt * 0.7; p.s.position.y += dt * (0.5 + (1 - p.life) * 0.6); p.s.position.x += Math.sin(t + i) * dt * 0.1; var sz = 0.2 + (1 - p.life) * 0.9; p.s.scale.set(sz, sz, sz); p.s.material.opacity = Math.sin(p.life * Math.PI) * 0.32; } });
      for (var i = 0; i < SPN; i++) { var q = spV[i]; if (q.life > 0) { q.life -= dt; q.vy -= 6 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.95 && q.y > 0.9 && Math.abs(q.x) < 2.3 && Math.abs(q.z) < 1.1) q.vy *= -0.4; } spP[i * 3] = q.life > 0 ? q.x : 0; spP[i * 3 + 1] = q.life > 0 ? q.y : -50; spP[i * 3 + 2] = q.life > 0 ? q.z : 0; }
      spG.attributes.position.needsUpdate = true;
      var gs = showGem.scale.x + ((crystalShow ? 2.2 : 0.001) - showGem.scale.x) * Math.min(1, dt * 6); showGem.scale.setScalar(Math.max(0.001, gs)); showGem.rotation.y += dt * 1.2;
      pedestals.forEach(function (p) { var u = p.g.userData; u.cage.rotation.x += dt * u.spin; u.cage2.rotation.z += dt * u.spin * 0.8; u.core.rotation.y += dt * (u.lit ? 1.4 : 0.1); if (u.lit) u.core.material.emissiveIntensity = 1.3 + Math.sin(t * 3 + u.spin * 10) * 0.35; });
      boiler.material.emissive = boiler.material.emissive || new T.Color(); hallLight.intensity = 0.8 + boilerGlow * 1.6 + Math.sin(t * 2) * 0.1;
      pinHots(); if (post) post.render(t); else R.render(sc, cam);
    }
    S.gl = gl; view(S.tab === 'engine' ? 'engine' : 'bench'); camPos.copy(viewT.pos).add(new T.Vector3(0, 1.2, 3)); gl.raf = requestAnimationFrame(loop);
  }

  w.TMWorkshop = { open: open, preview: preview, close: close };
})(window, document);
