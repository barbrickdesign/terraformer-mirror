/* ─────────────────────────────────────────────────────────────────────────────
   tm-city.js — 🌃 TERRA PRIME (Ryan 2026-10-28): "secret agent vibes, cyberpunk future technology, city lab.
   Players go on quests — they use the vehicle to travel from place to place seeking answers."

   You are a field agent of the TerraFormer City Lab. Every open quest is a MISSION built from a real-world request.
   Each task the request asks for is a LEAD somewhere in the city. Drive your hover-car there, hear the contact out,
   and choose your answer (one tap — the Lab fills in the paperwork). The best answer the crew has found powers each
   lead; when every lead is strong, the case closes at Council Tower and the bid goes to the team.

   three.js r128 (shared with the rest of the game) + a small HDR bloom pass written here. The server is the referee:
     GET /quests (missions) · GET /quests/ws (the case) · POST /quests/ws/run {auto:true} · POST /quests/ws/install
   Admin preview: GET /admin/quests/ws + POST /admin/quests/ws/run (nothing is saved).

     TMCity.open(questId?, { consent }) · TMCity.preview(view) · TMCity.close()
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', _thr = null;
  function loadThree() { if (w.THREE) return Promise.resolve(w.THREE); if (!_thr) _thr = new Promise(function (ok, no) { var s = d.createElement('script'); s.src = THREE_URL; s.onload = function () { ok(w.THREE); }; s.onerror = function () { _thr = null; no(new Error('3D engine could not load')); }; d.head.appendChild(s); }); return _thr; }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function uid() { var p = w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); return p && p.userId; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(q, r) { return (r || d).querySelector(q); }
  function $$(q, r) { return [].slice.call((r || d).querySelectorAll(q)); }
  function hex(c) { return '#' + ('000000' + c.toString(16)).slice(-6); }
  var S = null;

  /* each lead becomes a place in the city, with a contact who asks the question */
  var PLACES = [[/Rival Radar/, '📡', 'Nyx Data Broker', '🕶️', 'Nyx', 'info broker', 0xff3df2], [/Proving Rig/, '🧪', 'Helix Test Lab', '🥼', 'Dr. Okafor', 'lab chief', 0x00f0ff],
    [/Coin Scales/, '💰', 'Ore Exchange', '🧮', 'Sato', 'exchange banker', 0xffc23a], [/Council of Experts/, '🏛️', 'Standards Guild', '⚖️', 'Elder Reyes', 'guild chair', 0x7cff6a],
    [/Control-Room Coupler/, '🔌', 'Gridline Control', '🧑‍💻', 'Kade', 'grid engineer', 0xff6a3a], [/Market Rails/, '🚄', 'Transit Syndicate', '🎩', 'Mx. Vale', 'syndicate boss', 0x9a7aff],
    [/Lantern of Access/, '♿', 'Access Lab', '🦾', 'Juno', 'access designer', 0x5ae0ff], [/Teaching Lantern/, '🎓', 'Neon Academy', '👩‍🏫', 'Prof. Lin', 'academy dean', 0xffa0e8],
    [/Scribe Engine/, '🗄️', 'Archive Vault', '📚', 'The Archivist', 'keeper of records', 0xd0b0ff], [/Data Loom/, '💾', 'Data Forge', '👨‍💻', 'Rook', 'data smith', 0x3affc8],
    [/Safeguard Bellows/, '🛡️', 'Safety Bureau', '🦺', 'Chief Mara', 'safety chief', 0xffe03a], [/Planner/, '🧭', 'Ops Center', '🎧', 'Dispatcher Ivo', 'operations', 0x6ab0ff],
    [/Blueprint Loom/, '📐', 'Design Studio', '✏️', 'Ari', 'architect', 0xff8ac8], [/Forge Press/, '🏭', 'Fab Works', '🔧', 'Brick', 'fabricator', 0xff9a3a], [/Warden Lock/, '🔐', 'Compliance Vault', '🕵️', 'Agent Kord', 'compliance', 0xa0ff8a]];
  var FALLBACK = ['🛰️', 'Signal Post', '🤖', 'Unit 7', 'contact', 0x00f0ff];
  var SPOTS = [[1, 1], [6, 1], [1, 6], [6, 6], [0, 3], [7, 4], [3, 0], [4, 7], [2, 5], [5, 2], [0, 7], [7, 0]];
  var HQ = [3, 4], TOWER = [4, 3], LABS = [5, 4], DOCKP = [2, 2];

  /* ═════════ styles ═════════ */
  var CSS = '#tmc{position:fixed;inset:0;z-index:100700;background:#02010a;font-family:"Rajdhani","Segoe UI",system-ui,sans-serif;color:#e8f7ff;overflow:hidden;user-select:none}#tmc canvas.gl{position:absolute;inset:0;width:100%;height:100%;display:block}'
    + '#tmc .g{background:linear-gradient(135deg,rgba(6,16,34,.78),rgba(28,0,40,.6));border:1px solid rgba(0,240,255,.35);box-shadow:0 0 18px rgba(0,240,255,.16),inset 0 0 24px rgba(255,0,200,.05);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-radius:10px}'
    + '#tmc .k{font-weight:800;font-size:11px;letter-spacing:3px;color:#ff3df2;text-transform:uppercase}#tmc .neo{text-shadow:0 0 10px #00f0ff}'
    + '#tmc .top{position:absolute;left:12px;right:12px;top:10px;display:flex;gap:8px;align-items:flex-start;pointer-events:none}#tmc .top>*{pointer-events:auto}'
    + '#tmc .obj{flex:1;max-width:520px;margin:0 auto;padding:8px 16px;text-align:center}#tmc .obj .t{font-weight:700;font-size:19px}#tmc .obj .s{font-size:13px;color:#8fe9ff}'
    + '#tmc .b{cursor:pointer;border:1px solid rgba(0,240,255,.6);background:linear-gradient(180deg,rgba(0,240,255,.2),rgba(0,90,140,.25));color:#fff;font-weight:800;font-size:14px;letter-spacing:1.5px;padding:9px 14px;border-radius:8px;text-shadow:0 0 8px #00f0ff;font-family:inherit}#tmc .b:hover{box-shadow:0 0 16px rgba(0,240,255,.5)}#tmc .b.m{border-color:#ff3df2;background:linear-gradient(180deg,rgba(255,61,242,.25),rgba(120,0,110,.25));text-shadow:0 0 8px #ff3df2}#tmc .b:disabled{opacity:.4;cursor:default}'
    + '#tmc .case{position:absolute;left:12px;top:64px;width:260px;padding:10px 12px;font-size:13px;max-height:calc(100% - 300px);overflow:auto}#tmc .mn{position:absolute;right:6px;top:4px;cursor:pointer;color:#8fe9ff;font-weight:900;font-size:16px;padding:0 6px;pointer-events:auto}#tmc .case.min,#tmc .hand.min{width:auto;max-height:none;padding:6px 30px 6px 10px;overflow:hidden}#tmc .case.min>*:not(.k):not(.mn),#tmc .hand.min .say,#tmc .hand.min .why,#tmc .hand.min .av{display:none}#tmc .case .r{display:flex;gap:7px;align-items:center;margin:5px 0;color:#7a9ab0;cursor:pointer}#tmc .case .r.ok{color:#9dffc8}#tmc .case .r.now{color:#fff;text-shadow:0 0 8px #ff3df2}#tmc .case .r b{margin-left:auto;font-size:12px}'
    + '#tmc .bar{height:6px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:4px}#tmc .bar i{display:block;height:100%;background:linear-gradient(90deg,#00f0ff,#ff3df2);box-shadow:0 0 10px #00f0ff;transition:width .8s}'
    + '#tmc .arrow{position:absolute;left:50%;top:132px;transform:translateX(-50%);font-size:34px;color:#ff3df2;text-shadow:0 0 12px #ff3df2,0 0 3px #000;pointer-events:none;transition:color .4s,text-shadow .4s;z-index:1}#tmc .c3d{position:absolute;inset:0;overflow:hidden;pointer-events:none;display:none}#tmc .c3d .cm{position:absolute;inset:0;transform-style:preserve-3d;pointer-events:none}#tmc .c3d iframe{position:absolute;left:0;top:0;width:1280px;height:720px;border:0;background:#fff}#tmc .box.wide{width:min(1120px,97vw);overflow-x:hidden}#tmc .emu{position:absolute;inset:0;z-index:8;background:radial-gradient(circle,rgba(16,0,36,.8),rgba(0,0,0,.92));display:flex;align-items:center;justify-content:center}#tmc .emu .box{width:min(1180px,98vw);max-height:96vh;overflow:auto;padding:12px 14px}#tmc .dl-bar{display:flex;gap:5px;flex-wrap:wrap;margin:6px 0}#tmc .dl-bar .b{font-size:12px;padding:5px 9px}#tmc .dl-bar .b.on{background:rgba(255,61,242,.25);border-color:#ff3df2}#tmc .dl-vp{position:relative;height:min(58vh,640px);background:repeating-linear-gradient(45deg,#070912,#070912 12px,#0a0d18 12px,#0a0d18 24px);border:1px solid rgba(0,240,255,.3);border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center}#tmc .dl-dev{position:relative;background:#000;border-radius:14px;box-shadow:0 0 0 6px #1a1f2e,0 0 0 7px rgba(0,240,255,.35),0 10px 40px #000;overflow:hidden}#tmc .dl-dev iframe{position:absolute;left:0;top:0;border:0;background:#fff;transform-origin:0 0}#tmc .dl-chip{display:inline-block;margin:3px 4px 0 0;padding:5px 9px;border-radius:14px;border:1px solid rgba(0,240,255,.3);font-size:12px;cursor:pointer;background:rgba(0,10,20,.6)}#tmc .dl-chip.on{background:rgba(255,61,242,.25);border-color:#ff3df2}#tmc .bt-now{font-size:14px;line-height:1.4}#tmc .bt-now b.t{color:#ff9cf6}#tmc .bt-log{max-height:190px;overflow:auto;margin-top:8px;border-top:1px solid rgba(0,240,255,.18);padding-top:4px}#tmc .bt-row{display:flex;gap:6px;align-items:flex-start;padding:4px 5px;border-radius:6px;font-size:12.5px;cursor:pointer}#tmc .bt-row:hover{background:rgba(0,240,255,.07)}#tmc .bt-row.cur{background:rgba(255,61,242,.16);outline:1px solid rgba(255,61,242,.5)}#tmc .bt-row .h{color:#8fb8c8;font-size:11.5px}#tmc .bt-what{margin:6px 0;padding:7px 9px;border-radius:7px;background:rgba(0,240,255,.07);border:1px solid rgba(0,240,255,.25);font-size:13px}#tmc .fd{padding:7px 9px;margin:5px 0;border-radius:8px;background:rgba(0,10,20,.55);border:1px solid rgba(0,240,255,.18);font-size:12.5px}#tmc .fd .sp{display:flex;gap:3px;margin:5px 0 3px}#tmc .fd .sp i{flex:1;height:5px;border-radius:3px;background:rgba(255,255,255,.12)}#tmc .fd .sp i.on{background:#5dffa0}#tmc .fd .sp i.cur{background:#ff3df2;box-shadow:0 0 6px #ff3df2}#tmc .fd .m{color:#8fb8c8;font-size:11.5px}#tmc .chat{position:absolute;right:12px;top:110px;width:260px;padding:8px 10px 8px 10px}#tmc .chat .log{max-height:150px;overflow:auto;font-size:12.5px;line-height:1.35}#tmc .chat .log b{color:#00f0ff}#tmc .chat input{margin:0;padding:6px 8px;font-size:13px}#tmc .chat.min .log,#tmc .chat.min input,#tmc .chat.min button.b{display:none}#tmc .tb-fr{width:100%;height:50vh;border:1px solid rgba(0,240,255,.45);border-radius:8px;background:#fff;display:block}#tmc .tb-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 6px}#tmc .tb-tabs .b.on{background:rgba(255,61,242,.25);border-color:#ff3df2}#tmc textarea{width:100%;box-sizing:border-box;background:rgba(0,10,20,.6);color:#e8f7ff;border:1px solid rgba(0,240,255,.3);border-radius:8px;padding:9px;font:13px/1.45 inherit;font-family:inherit;margin-top:4px;min-height:96px;resize:vertical;user-select:text}#tmc select{background:rgba(0,10,20,.8);color:#e8f7ff;border:1px solid rgba(0,240,255,.3);border-radius:8px;padding:8px;font-family:inherit;margin-top:4px;max-width:100%}#tmc .rq{padding:7px 9px;margin:5px 0;border-radius:7px;background:rgba(0,240,255,.05);border:1px solid rgba(0,240,255,.18);font-size:12.5px}#tmc .rq .st{float:right;font-size:11px;padding:1px 7px;border-radius:9px;background:rgba(255,255,255,.08)}#tmc .rq .st.fixed{background:rgba(93,255,160,.2);color:#9dffc8}#tmc .rq .st.in-progress{background:rgba(255,194,58,.2);color:#ffd27a}#tmc .rq .st.wontfix{opacity:.6}'
    + '#tmc .hand{position:absolute;left:214px;bottom:12px;max-width:min(480px,calc(100% - 420px));padding:10px 30px 10px 13px;display:flex;gap:11px;align-items:center}#tmc .hand .av{width:52px;height:52px;flex:0 0 auto;border-radius:50%;background:radial-gradient(circle at 40% 35%,#7ae8ff,#003a60);display:flex;align-items:center;justify-content:center;font-size:26px;box-shadow:0 0 16px #00f0ff}#tmc .hand .say{font-size:14.5px;line-height:1.35}#tmc .hand .why{font-size:12.5px;color:#9dffc8;margin-top:3px}'
    + '#tmc .mini{position:absolute;left:12px;bottom:12px;width:190px;height:190px;border-radius:50%;padding:0}#tmc .spd{position:absolute;left:150px;bottom:150px;z-index:2;padding:6px 12px;text-align:center}#tmc .spd b{display:block;font-size:28px;color:#00f0ff;text-shadow:0 0 12px #00f0ff;line-height:1}#tmc .spd span{font-size:10px;letter-spacing:2px;color:#ff3df2}'
    + '#tmc .modal{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle,rgba(16,0,36,.55),rgba(0,0,0,.82));z-index:5}#tmc .box{width:min(640px,94vw);max-height:90vh;overflow:auto;padding:18px 20px}'
    + '#tmc h2{margin:2px 0 0;font-size:24px;letter-spacing:1px;color:#fff;text-shadow:0 0 14px #00f0ff}#tmc .npc{display:flex;gap:12px;align-items:flex-start;margin:12px 0}#tmc .npc .av{font-size:42px;filter:drop-shadow(0 0 10px #00f0ff)}#tmc .q{font-size:16px;line-height:1.45}'
    + '#tmc .real{font-size:12px;color:#8fb8c8;border-left:2px solid #ff3df2;padding:4px 10px;margin:8px 0}#tmc .crew{font-size:12.5px;color:#9dffc8;background:rgba(0,255,150,.06);border:1px solid rgba(0,255,150,.2);border-radius:8px;padding:7px 10px;margin:8px 0}'
    + '#tmc .opt{display:flex;gap:12px;align-items:center;width:100%;text-align:left;margin:7px 0;padding:11px 14px;border-radius:9px;cursor:pointer;color:#e8f7ff;font-weight:600;font-size:15px;font-family:inherit;background:linear-gradient(90deg,rgba(0,240,255,.07),rgba(255,61,242,.05));border:1px solid rgba(0,240,255,.32);transition:all .15s}#tmc .opt:hover{border-color:#ff3df2;box-shadow:0 0 16px rgba(255,61,242,.35)}#tmc .opt.on{border-color:#ff3df2;background:linear-gradient(90deg,rgba(255,61,242,.2),rgba(0,240,255,.1));box-shadow:0 0 18px rgba(255,61,242,.45)}#tmc .opt i{font-style:normal;font-weight:900;color:#ff3df2;width:22px}'
    + '#tmc input{width:100%;box-sizing:border-box;background:rgba(0,10,20,.6);color:#e8f7ff;border:1px solid rgba(0,240,255,.3);border-radius:8px;padding:9px;font:14px inherit;margin-top:4px;user-select:text}'
    + '#tmc .score{font-size:56px;font-weight:900;text-align:center;color:#fff;text-shadow:0 0 18px #00f0ff,0 0 40px #ff3df2;line-height:1}#tmc .stars{text-align:center;font-size:24px;letter-spacing:6px;color:#00f0ff;text-shadow:0 0 10px #00f0ff}'
    + '#tmc .msg{font-size:13px;padding:7px 10px;border-radius:8px;margin:5px 0;border:1px solid}#tmc .msg.b{border-color:rgba(255,80,80,.4);background:rgba(255,40,60,.1)}#tmc .msg.y{border-color:rgba(255,200,60,.35);background:rgba(255,190,40,.08)}#tmc .msg.g{border-color:rgba(80,255,150,.35);background:rgba(60,255,140,.08)}'
    + '#tmc .toast{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-size:34px;font-weight:900;letter-spacing:3px;color:#fff;text-shadow:0 0 20px #ff3df2,0 0 40px #00f0ff;pointer-events:none;white-space:nowrap;animation:tmcf 1.8s forwards}@keyframes tmcf{0%{opacity:0;transform:translate(-50%,-30%) scale(.8)}15%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0}}'
    + '#tmc .joy{position:absolute;right:22px;bottom:22px;width:150px;height:150px;border-radius:50%;display:none;touch-action:none;pointer-events:auto}#tmc .joy .kn{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#7ae8ff,#005a80);box-shadow:0 0 18px #00f0ff;pointer-events:none}#tmc .joy .lb{position:absolute;left:0;right:0;text-align:center;font-size:10px;letter-spacing:2px;color:#8fe9ff;top:-16px}@media (pointer:coarse){#tmc .joy{display:block}}'
    + '#tmc .mis{display:flex;gap:10px;align-items:center;padding:11px 12px;margin:8px 0;cursor:pointer}#tmc .mis:hover{box-shadow:0 0 18px rgba(255,61,242,.35);border-color:#ff3df2}'
    + '@media (max-width:760px){#tmc .chat{top:auto;bottom:150px;right:12px;width:min(230px,56vw)}#tmc .chat .log{max-height:90px}#tmc .case{top:auto;bottom:146px;left:12px;width:min(260px,62vw);max-height:40vh}#tmc .mini{width:120px;height:120px}#tmc .spd{left:96px;bottom:96px;padding:3px 7px}#tmc .spd b{font-size:18px}#tmc .hand{left:12px;right:12px;top:118px;bottom:auto;max-width:none}#tmc .hand .av{display:none}#tmc .obj .t{font-size:16px}#tmc .joy{width:130px;height:130px}#tmc .arrow{top:34vh}#tmc .tb-fr{height:42vh}}';

  /* ═════════ open / data ═════════ */
  function open(qid, o) { return start({ qid: qid || null, consent: !!(o && o.consent) }); }
  function preview(view) { return start({ qid: view.questId, view: view, preview: true }); }
  function start(o) {
    close(); if (!d.getElementById('tmc-css')) { var st = d.createElement('style'); st.id = 'tmc-css'; st.textContent = CSS; d.head.appendChild(st); }
    var el = d.createElement('div'); el.id = 'tmc'; el.innerHTML = '<div class="g" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:16px 24px;font-weight:800;letter-spacing:3px" class="neo">◢ CONNECTING TO TERRA PRIME…</div>'; d.body.appendChild(el);
    S = { el: el, qid: o.qid, consent: !!o.consent, preview: !!o.preview, v: null, speed: 0, yaw: Math.PI / 2, pos: { x: 0, z: 0 }, keys: {}, frozen: true, sel: {}, at: null, missions: null };
    var data = o.view ? Promise.resolve(o.view) : o.qid ? wsGet(o.qid) : Promise.resolve(null);
    var miss = o.preview ? Promise.resolve(null) : api().get('/quests' + (uid() ? '?userId=' + encodeURIComponent(uid()) : '')).catch(function () { return null; });
    return Promise.all([data, miss, loadThree(), o.preview ? Promise.resolve([]) : loadActive()]).then(function (R) {
      if (!S || S.el !== el) return; S.v = R[0]; if (S.v && o.qid) remember('contract', o.qid, S.v.title); S.missions = R[1]; if (R[1] && R[1].consent) S.consent = true;
      shell(); build3d(R[2]); layout(); hud();
      if (!S.v) { S.mtab = (S.active && S.active.length) ? null : S.mtab || null; missionBoard(true); } else briefing();
    }).catch(function (e) { if (S && S.el === el) { el.innerHTML = '<div class="g" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:16px 20px">' + esc(e.message) + ' <button class="b" id="tmc-x0">CLOSE</button></div>'; $('#tmc-x0', el).onclick = close; } });
  }
  function wsGet(qid) { return api().get('/quests/ws?userId=' + encodeURIComponent(uid()) + '&questId=' + encodeURIComponent(qid)).then(function (v) { if (!v || !v.ok) throw new Error((v && v.error) || 'Mission unavailable'); return v; }); }
  function close() { if (!S) return; mpLeave(); if (S.poll) clearInterval(S.poll); if (S.featPoll) clearInterval(S.featPoll); var s = S; S = null; if (s.gl) { cancelAnimationFrame(s.gl.raf); try { s.gl.R.dispose(); } catch (_) {} w.removeEventListener('resize', s.gl.onResize); } w.removeEventListener('keydown', onKey); w.removeEventListener('keyup', onKey); s.el.remove(); }
  function onKey(e) { if (!S) return; var k = e.key.toLowerCase(); if (/input|textarea/i.test((e.target || {}).tagName || '')) return; if (/^(w|a|s|d|arrowup|arrowdown|arrowleft|arrowright|shift| )$/.test(k)) { S.keys[k] = e.type === 'keydown'; e.preventDefault(); } if (e.type === 'keydown' && k === 'escape' && $('.modal', S.el)) closeModal(); }
  function toast(t) { var e = d.createElement('div'); e.className = 'toast'; e.innerHTML = t; S.el.appendChild(e); setTimeout(function () { e.remove(); }, 1900); }
  function say(t, why) { var a = $('#tmc-say', S.el), b = $('#tmc-why', S.el); if (a) a.innerHTML = t; if (b) b.innerHTML = why ? '💡 ' + why : ''; }

  /* ═════════ the case: leads ↔ places ═════════ */
  function placeOf(m) { var p = PLACES.filter(function (x) { return x[0].test(m.name); })[0]; var f = p ? p.slice(1) : FALLBACK; var sfx = (m.name.match(/\s(II|III|IV|V)$/) || [])[1]; return { icon: f[0], name: f[1] + (sfx ? ' ' + sfx : ''), npc: f[2], who: f[3], role: f[4], col: f[5] }; }
  var PKIND = { load: [0x00f0ff, '🧑‍🔧', 'Tess', 'field tech'], button: [0xff3df2, '🕹️', 'Pix', 'interface tester'], mobile: [0x7cff6a, '📱', 'Moby', 'mobile scout'], threeD: [0x9a7aff, '🥽', 'Holo', 'holo-deck keeper'], errors: [0xff6a3a, '🐞', 'Bugsy', 'bug hunter'], issue: [0xffc23a, '🧯', 'Patch', 'repair chief'] };
  function pleads() { return S.pm.leads.map(function (l, i) { var K = PKIND[l.kind] || PKIND.errors; return { m: { id: l.id, head: l.question, req: l.label, name: l.place, bounty: false }, p: { icon: l.icon || '🛰️', name: (l.place || 'Checkpoint') + (l.kind === 'button' ? ' · ' + l.label : ''), npc: K[1], who: K[2], role: K[3], col: l.state === 'broken' ? 0xff3a3a : K[0] }, spot: SPOTS[i % SPOTS.length], bay: null, mine: l.mine, ok: l.state === 'works', pl: l }; }); }
  function leads() { if (S.pm) return pleads(); if (!S.v) return []; return S.v.kit.machines.map(function (m, i) { var p = placeOf(m), B = S.v.bays[m.id], mine = S.v.mine && S.v.mine[m.id]; return { m: m, p: p, spot: SPOTS[i % SPOTS.length], bay: B, mine: mine, ok: !!(S.caseDone || (B && B.score >= 70)) }; }); }
  function nextLead() { var L = leads(), open0 = L.filter(function (x) { return !x.ok; }); return open0.filter(function (x) { return x.m.bounty; })[0] || open0.filter(function (x) { return !x.mine; })[0] || open0[0] || null; }
  function target() { if (!S.v && !S.pm) return { kind: 'hq' }; var n = nextLead(); return n ? { kind: 'lead', L: n } : { kind: 'tower' }; }

  /* ═════════ HUD ═════════ */
  function shell() {
    S.el.innerHTML = '<canvas class="gl"></canvas><div class="c3d" id="tmc-c3d"><div class="cm"></div></div>'
      + '<div class="top"><button class="b" id="tmc-x" title="Leave Terra Prime">✕</button><div class="obj g"><div class="k" id="tmc-ok">Objective</div><div class="t neo" id="tmc-ot">—</div><div class="s" id="tmc-os"></div><div class="bar"><i id="tmc-ob" style="width:0"></i></div></div><button class="b m" id="tmc-mb" title="Mission board">📋 MISSIONS</button><button class="b" id="tmc-help" title="How to play">?</button></div>'
      + '<div class="arrow" id="tmc-ar">▲</div><div class="case g" id="tmc-case"></div>'
      + '<div class="hand g"><div class="av">🛰️</div><div><div class="k">CIPHER · YOUR HANDLER</div><div class="say" id="tmc-say"></div><div class="why" id="tmc-why"></div></div></div>'
      + '<div class="spd g"><b id="tmc-sp">0</b><span>KM/H</span></div><canvas class="mini g" id="tmc-mm" width="190" height="190"></canvas>'
      + '<div class="joy g" id="tmc-joy"><div class="lb">DRIVE</div><div class="kn"></div></div>'
      + '<div class="g" id="tmc-szbar" style="position:absolute;left:50%;bottom:96px;transform:translateX(-50%);padding:6px 8px;display:none;z-index:3"><span style="font-size:11px;letter-spacing:2px;color:#ffa040;margin-right:6px">📐 SCREEN SIZE</span>' + Object.keys(SIZES).map(function (k) { return '<button class="b" data-bsz="' + k + '" style="padding:4px 8px;font-size:12px">' + SIZES[k].label + '</button>'; }).join(' ') + '</div>'
      + '<div class="chat g" id="tmc-chat"><div class="k" id="tmc-chh">💬 CREW CHAT</div><div class="log" id="tmc-chl"><div style="color:#8fb8c8">Agents on the same project see each other here and can talk. Say hi!</div></div><div style="display:flex;gap:4px;margin-top:4px"><input id="tmc-chi" maxlength="160" placeholder="Message your crew…"><button class="b m" id="tmc-chs" style="padding:4px 10px">▶</button></div></div>';
    $('#tmc-x', S.el).onclick = close; $('#tmc-mb', S.el).onclick = function () { loadActive().then(function () { missionBoard(false); }); }; $('#tmc-help', S.el).onclick = briefing;
    /* 🕹️ joystick (bottom-right on phones): up = go, down = brake/reverse, left/right = steer */
    var J = $('#tmc-joy', S.el), kn = $('.kn', J); S.joy = null;
    var jmove = function (e) { var r = J.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R0 = r.width / 2 - 16, dx = e.clientX - cx, dy = e.clientY - cy, L = Math.hypot(dx, dy); if (L > R0) { dx *= R0 / L; dy *= R0 / L; }
      kn.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; S.joy = { x: dx / R0, y: dy / R0 }; };
    J.addEventListener('pointerdown', function (e) { J.setPointerCapture(e.pointerId); jmove(e); }); J.addEventListener('pointermove', function (e) { if (J.hasPointerCapture(e.pointerId)) jmove(e); });
    ['pointerup', 'pointercancel'].forEach(function (ev) { J.addEventListener(ev, function () { S.joy = null; kn.style.transform = ''; }); });
    /* minimizable panels (remembered for the session) */
    S.min = S.min || { hand: false, case: w.innerWidth < 760 };
    S.min.chat = S.min.chat == null ? w.innerWidth < 760 : S.min.chat;
    ['hand', 'case', 'chat'].forEach(function (k) { var P = $('.' + k, S.el), b = d.createElement('div'); b.className = 'mn'; b.title = 'Minimize / expand'; P.appendChild(b);
      var paint = function () { P.classList.toggle('min', !!S.min[k]); b.textContent = S.min[k] ? '▸' : '–'; }; b.onclick = function (e) { e.stopPropagation(); S.min[k] = !S.min[k]; paint(); }; P._paintMin = paint; paint(); });
    w.addEventListener('keydown', onKey); w.addEventListener('keyup', onKey);
    var chs = function () { var i0 = $('#tmc-chi', S.el), t0 = i0.value.trim(); if (!t0) return; i0.value = ''; chatSend(t0); };
    $$('[data-bsz]', S.el).forEach(function (b) { b.onclick = function () { S.devSize = b.getAttribute('data-bsz'); }; });
    $('#tmc-chs', S.el).onclick = chs; $('#tmc-chi', S.el).onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') chs(); };
    if (S.preview) $('#tmc-mb', S.el).style.display = 'none';
  }
  function hud() {
    mpRoom();
    var t = target(), L = leads(), E = S.v && S.v.engine;
    if (S.pm) { var PM = S.pm; $('#tmc-case', S.el).innerHTML = '<div class="k neo" style="color:#00f0ff">◢ PROJECT FILE</div><div style="font-weight:700;margin:3px 0 2px;font-size:14px">' + esc(PM.title) + '</div><a href="#" id="tmc-openf" style="color:#ff8af2;font-size:12px">📺 open the project (in game)</a> · <a href="#" id="tmc-dlab" style="color:#9dffc8;font-size:12px">📐 device lab</a>'
        + L.map(function (x) { var now = t.kind === 'lead' && t.L === x, st = x.pl.state; return '<div class="r ' + (x.ok ? 'ok' : now ? 'now' : '') + '" data-lead="' + esc(x.m.id) + '">' + (x.ok ? '✅' : st === 'broken' ? '❌' : now ? '▶' : '◻') + ' ' + x.p.icon + ' ' + esc(x.p.name) + '<b title="probe">' + (x.pl.probe === 'pass' ? '🤖✓' : x.pl.probe === 'fail' ? '🤖✗' : '') + (x.mine ? ' ⭐' : '') + '</b></div>'; }).join('')
        + (PM.repair ? '<div style="font-size:11.5px;color:#ffd27a;margin:4px 0">🤖 Repair Crew: ' + esc(PM.repair.label) + (PM.repair.pr ? ' · <a href="' + esc(PM.repair.pr) + '" target="_blank" rel="noopener" style="color:#8fe9ff">see the fix ↗</a>' : '') + '</div>' : '')
        + (PM.myImpact ? '<div style="font-size:11.5px;color:#9dffc8;margin:4px 0">⭐ You: ' + PM.myImpact.reports + ' checks · ' + PM.myImpact.ideas + ' ideas' + (PM.myImpact.fixed ? ' · <b>' + PM.myImpact.fixed + ' fixed thanks to you</b>' : '') + '</div>' : '')
        + ((PM.feed || []).length ? '<div style="font-size:11px;color:#8fb8c8;margin:4px 0;max-height:72px;overflow:auto">📰 ' + PM.feed.slice(0, 4).map(function (f) { return f.icon + ' ' + esc(f.text); }).join('<br>') + '</div>' : '')
        + '<div class="r ' + (t.kind === 'tower' ? 'now' : '') + '">' + (t.kind === 'tower' ? '▶' : '◻') + ' 🗄️ Project Archive — sign it off</div><div class="r" id="tmc-ideah" style="cursor:pointer;color:#ffd27a">💡 Submit an idea</div><div class="r" id="tmc-skip" style="cursor:pointer;color:#b49aff">⏭ Skip to another project</div><div class="r" id="tmc-gobay" style="cursor:pointer;color:#ffc080">📺 Big Screen — test it live &amp; log changes</div><div style="font-size:11px;color:#8fb8c8;margin-top:6px">✅ works (confirmed) · ❌ broken (sent to the fix queue) · 🤖 what the probe saw</div><div style="font-size:12px;margin-top:6px">Restored <b>' + PM.progress + '%</b><div class="bar"><i style="width:' + PM.progress + '%"></i></div></div>' + (PM.probeAt ? '<div style="font-size:10.5px;color:#7a8a98;margin-top:3px">🤖 probe ' + esc(String(PM.probeAt).slice(0, 16).replace('T', ' ')) + '</div>' : ''); }
    else $('#tmc-case', S.el).innerHTML = S.v ? '<div class="k neo" style="color:#00f0ff">◢ CASE FILE</div><div style="font-weight:700;margin:3px 0 6px;font-size:14px">' + esc(S.v.title) + '</div>'
      + L.map(function (x) { var now = t.kind === 'lead' && t.L === x; return '<div class="r ' + (x.ok ? 'ok' : now ? 'now' : '') + '" data-lead="' + esc(x.m.id) + '">' + (x.ok ? '✅' : now ? '▶' : '◻') + ' ' + x.p.icon + ' ' + esc(x.p.name) + (x.m.bounty ? ' 🎯' : '') + '<b>' + (x.bay ? x.bay.score : '') + (x.mine ? ' ⭐' : '') + '</b></div>'; }).join('')
      + '<div class="r ' + (t.kind === 'tower' ? 'now' : '') + '">' + (t.kind === 'tower' ? '▶' : '◻') + ' 🏛️ Council Tower — close the case</div><div style="font-size:11px;color:#8fb8c8;margin-top:6px">✅ = the crew has a strong answer (70+) · ⭐ = you helped</div>' + (E ? '<div style="font-size:12px;margin-top:6px">Case strength <b>' + E.strength + '%</b><div class="bar"><i style="width:' + E.strength + '%"></i></div></div>' : '')
      : '<div class="k neo" style="color:#00f0ff">◢ NO ACTIVE MISSION</div><div style="font-size:13px;margin-top:6px">🧪 <b style="color:#00f0ff">City Lab</b> — contract missions<br>🛠️ <b style="color:#b49aff">Project Labs</b> — website missions<br>🤖 <b style="color:#3dffb0">AI Agents</b> — deploy agents that earn for you<br>📺 <b style="color:#ffa040">Big Screen</b> — test the live project<br><span style="color:#8fb8c8">or tap 📋 MISSIONS</span></div>';
    var cp = $('.case', S.el); if (cp && cp._paintMin) { var mb = d.createElement('div'); mb.className = 'mn'; cp.appendChild(mb); mb.onclick = function (e) { e.stopPropagation(); S.min.case = !S.min.case; cp.classList.toggle('min', S.min.case); mb.textContent = S.min.case ? '▸' : '–'; }; cp.classList.toggle('min', !!S.min.case); mb.textContent = S.min.case ? '▸' : '–'; }
    var sk = $('#tmc-skip', S.el); if (sk) sk.onclick = nextProject; var of = $('#tmc-openf', S.el); if (of) of.onclick = function (e) { e.preventDefault(); openEmu(S.pm, {}); }; var dlb = $('#tmc-dlab', S.el); if (dlb) dlb.onclick = function (e) { e.preventDefault(); openEmu(S.pm, { layout: true, size: 'phone' }); }; var ih = $('#tmc-ideah', S.el); if (ih) ih.onclick = function () { ideaBox(null); };
    var gb = $('#tmc-gobay', S.el); if (gb) gb.onclick = function () { S.focus = 'screen'; say('Big Screen marked — there is one on <b style="color:#ffa040">every edge</b> of the city. Follow the arrow to the nearest.'); };
    $$('[data-lead]', S.el).forEach(function (r) { r.onclick = function () { S.focus = r.getAttribute('data-lead'); say('Lead marked. Follow the <b style="color:#ff3df2">arrow</b>.'); }; });
    $('#tmc-ob', S.el).style.width = (S.pm ? S.pm.progress : E ? E.strength : 0) + '%';
    if (S.pm) { if (t.kind === 'tower') say('Every check is confirmed. Follow the orbs to the <b>Project Archive</b> to sign it off.', 'Restored projects pay the whole crew in gold.'); else say('<b>1.</b> Follow the glowing orbs to <b>' + esc(t.L.p.name) + '</b>. <b>2.</b> Park in the ring. <b>3.</b> Do the short checklist and answer.', 'You can leave any time — 📋 MISSIONS → Continue brings you back here.'); return; }
    if (t.kind === 'hq') say('Welcome to <b>Terra Prime</b>, agent. Drive to the <b style="color:#00f0ff">City Lab</b> for contract missions, the <b style="color:#b49aff">Project Labs</b> for website missions, or the <b style="color:#ffa040">Big Screen</b> at the edges of the city to test the live project.', 'Missions you complete become real bids — and earn the whole world 🌟 boons.');
    else if (t.kind === 'tower') say('Every lead has a strong answer. Drive to <b>Council Tower</b> (white beacon) to close the case.', 'Closing the case sends the bid to the team.');
    else say('<b>1.</b> Follow the glowing orbs to <b>' + esc(t.L.p.name) + '</b>. <b>2.</b> Park in the ring. <b>3.</b> Pick the best answer.', 'They need to know how your crew will ' + esc(lc(t.L.m.head)) + '.');
  }
  function lc(t) { return String(t || '').replace(/…$/, '').replace(/^(\w)/, function (c) { return c.toLowerCase(); }); }

  /* ═════════ missions (City Lab) ═════════ */
  function modal(html) { closeModal(); var m = d.createElement('div'); m.className = 'modal'; m.innerHTML = '<div class="box g">' + html + '</div>'; S.el.appendChild(m); S.frozen = true; S.speed = 0; return m; }
  function closeModal() { var m = $('.modal', S.el); if (m) m.remove(); S.frozen = false; }
  function missionBoard(first) {
    var Q = (S.missions && S.missions.quests) || [], A = S.active || [];
    var cont = A.length ? '<div class="k" style="color:#9dffc8;margin-top:6px">▶ CONTINUE WHERE YOU LEFT OFF</div>' + A.map(function (a) { var pct = a.type === 'project' ? a.progress : null;
        return '<div class="mis g" data-cont="' + esc(a.type + '|' + a.id) + '" style="border-color:rgba(93,255,160,.45)"><div style="font-size:28px">' + (a.type === 'project' ? (a.done ? '🎉' : '🛠️') : '📜') + '</div><div style="flex:1;min-width:0"><b style="font-size:15px">' + esc(a.title) + '</b><div style="font-size:11.5px;color:#8fb8c8">' + (a.type === 'project' ? 'Web project · you checked ' + a.mine + ' of ' + a.total + (a.next ? ' · next: <b style="color:#ffd27a">' + esc(a.next) + '</b>' : '') + (a.repair ? ' · 🤖 ' + esc(a.repair) : '') : 'Contract · you answered ' + a.mine + ' lead' + (a.mine === 1 ? '' : 's') + (a.done ? ' · ' + esc(a.status) : '')) + '</div>' + (pct != null ? '<div class="bar"><i style="width:' + pct + '%"></i></div>' : '') + '</div><button class="b m">' + (a.done ? 'VIEW' : 'CONTINUE ▸') + '</button><button class="b" data-forget="' + esc(a.id) + '" title="Remove from this list" style="padding:4px 8px">✕</button></div>'; }).join('') : '';
    var types = '<div class="k" style="color:#8fe9ff;margin-top:10px">' + (A.length ? 'OR START SOMETHING NEW — ' : '') + 'CHOOSE YOUR MISSION TYPE</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0 8px">'
      + '<div class="mis g" data-tab="contracts" style="flex-direction:column;align-items:flex-start;cursor:pointer;' + (S.mtab === 'contracts' ? 'border-color:#ff3df2;background:rgba(255,61,242,.08)' : '') + '"><div style="font-size:26px">📜</div><b style="font-size:15px">Contracts</b><div style="font-size:12px;color:#8fb8c8">Real government requests. Drive to each lead and choose the best answer.</div></div>'
      + '<div class="mis g" data-tab="projects" style="flex-direction:column;align-items:flex-start;cursor:pointer;' + (S.mtab === 'projects' ? 'border-color:#ff3df2;background:rgba(255,61,242,.08)' : '') + '"><div style="font-size:26px">🛠️</div><b style="font-size:15px">Restore &amp; Check Web Projects</b><div style="font-size:12px;color:#8fb8c8">Test real web pages: does it load, do the buttons work, does it fit a phone?</div></div></div>';
    var tabs = cont + types;
    if (!S.mtab) { var m0 = modal('<div class="k">TerraFormer City Lab · mission board</div><h2>◢ CHOOSE YOUR MISSION</h2>' + tabs + '<div style="text-align:right;margin-top:6px"><button class="b" id="tmc-mc">' + (first ? 'EXPLORE THE CITY' : 'CLOSE') + '</button></div>'); boardWire(m0, first); return; }
    var body = S.mtab === 'contracts' ? '<div style="font-size:13px;color:#8fb8c8;margin:6px 0 10px">Every contract mission is built from a real-world request (📎). Pick one, then drive the city to answer its leads.</div>'
      + (Q.length ? Q.map(function (q) { var E = q.engine || {}; return '<div class="mis g" data-q="' + esc(q.id) + '"><div style="font-size:30px">' + esc(((q.lore && q.lore.title) || '🛰️').split(' ')[0]) + '</div><div style="flex:1"><b style="font-size:16px">' + esc(((q.lore && q.lore.title) || q.title).replace(/^\S+\s/, '')) + '</b><div style="font-size:12px;color:#8fb8c8">📎 ' + esc(q.title) + '</div><div class="bar"><i style="width:' + (E.strength || 0) + '%"></i></div><div style="font-size:11.5px;color:#9dffc8">' + (E.bays ? E.lit + '/' + E.bays + ' leads answered · ' : '') + (q.crew || 0) + ' agents on it</div></div><button class="b m">GO ▸</button></div>'; }).join('') : '<div class="g" style="padding:14px;text-align:center">No open contract missions right now — new ones arrive from real requests. Check back soon, agent.</div>')
      : '<div style="font-size:13px;color:#8fb8c8;margin:6px 0 8px">Gadgets from the <b>Barbrick Design Archive</b> need field testing. Open the project, try its buttons, report what works and what\'s broken — the 🤖 probe re-tests them live as fixes land.</div><input id="tmc-ps" placeholder="🔎 search projects…" style="margin-bottom:6px"><div id="tmc-pl"><div class="g" style="padding:12px">Loading the archive…</div></div>';
    var m = modal('<div class="k">TerraFormer City Lab · mission board</div><h2>◢ CHOOSE YOUR MISSION</h2>' + tabs + '<div class="k" style="color:#8fe9ff">' + (S.mtab === 'contracts' ? '📜 CONTRACT MISSIONS' : '🛠️ WEB PROJECTS TO RESTORE &amp; CHECK') + '</div>' + body + '<div style="text-align:right;margin-top:6px"><button class="b" id="tmc-mc">' + (first ? 'EXPLORE THE CITY' : 'CLOSE') + '</button></div>');
    boardWire(m, first);
    $$('[data-q]', m).forEach(function (el) { el.onclick = function () { var qid = el.getAttribute('data-q'); if (!S.consent) return consent(qid); pick(qid); }; });
    if (S.mtab === 'projects') { var tq = null, loadP = function (q) { api().get('/projects/missions?limit=30' + (uid() ? '&userId=' + encodeURIComponent(uid()) : '') + (q ? '&q=' + encodeURIComponent(q) : '')).then(function (r) { var el = $('#tmc-pl', m); if (!el) return;
        el.innerHTML = '<div style="font-size:11.5px;color:#9dffc8;margin-bottom:6px">' + r.open + ' projects need agents · ' + r.restored + ' restored' + (r.lastRun ? ' · 🤖 last probe ' + esc(String(r.lastRun.at).slice(0, 16).replace('T', ' ')) : '') + '</div>'
          + (r.missions.length ? r.missions.map(function (P) { return '<div class="mis g" data-p="' + esc(P.id) + '"><div style="font-size:28px">' + (P.broken ? '🧯' : '🛠️') + '</div><div style="flex:1;min-width:0"><b style="font-size:15px">' + esc(P.title) + '</b><div style="font-size:11.5px;color:#8fb8c8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(P.path) + (P.score != null ? ' · score ' + P.score : '') + '</div><div class="bar"><i style="width:' + P.progress + '%"></i></div><div style="font-size:11.5px;color:#9dffc8">' + P.leadCount + ' checks · ' + (P.broken ? '<span style="color:#ff8a8a">' + P.broken + ' broken</span> · ' : '') + P.crew + ' agents</div></div><button class="b m">GO ▸</button></div>'; }).join('') : '<div class="g" style="padding:12px">No projects match.</div>');
        $$('[data-p]', el).forEach(function (x) { x.onclick = function () { pickProject(x.getAttribute('data-p')); }; }); }).catch(function (e) { var el = $('#tmc-pl', m); if (el) el.innerHTML = '<div class="msg b">' + esc(e.message) + '</div>'; }); };
      loadP(''); $('#tmc-ps', m).oninput = function () { var v = this.value; clearTimeout(tq); tq = setTimeout(function () { loadP(v.trim()); }, 300); }; }
  }
  function boardWire(m, first) {
    $('#tmc-mc', m).onclick = closeModal; $$('[data-tab]', m).forEach(function (b) { b.onclick = function () { S.mtab = b.getAttribute('data-tab'); missionBoard(first); }; });
    $$('[data-cont]', m).forEach(function (el) { el.onclick = function (e) { var f = e.target.closest('[data-forget]'); if (f) { e.stopPropagation(); var id = f.getAttribute('data-forget'); S.active = (S.active || []).filter(function (a) { return a.id !== id; }); api().post('/city/active', { userId: uid(), id: id, remove: true }).catch(function () {}); missionBoard(first); return; }
      var p = el.getAttribute('data-cont').split('|'); if (p[0] === 'project') pickProject(p[1]); else { if (!S.consent) return consent(p[1]); pick(p[1]); } }; });
  }
  /** remember what you are working on, so you can leave and come back */
  function remember(type, id, title) { if (!uid() || S.preview) return; api().post('/city/active', { userId: uid(), type: type, id: id, title: title || '' }).catch(function () {}); var A = (S.active || []).filter(function (a) { return a.id !== id; }); A.unshift({ type: type, id: id, title: title || id, mine: 0, total: 0 }); S.active = A.slice(0, 8); }
  function loadActive() { if (!uid()) return Promise.resolve([]); return api().get('/city/active?userId=' + encodeURIComponent(uid())).then(function (r) { S.active = (r && r.missions) || []; return S.active; }).catch(function () { return []; }); }
  /* ═════════ 🛠️ project missions (barbrickdesign.github.io) ═════════ */
  function pmGet(id) { return api().get('/projects/mission?id=' + encodeURIComponent(id) + (uid() ? '&userId=' + encodeURIComponent(uid()) : '')).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'Project unavailable'); return r; }); }
  function pickProject(id) { closeModal(); S.frozen = true; say('Pulling the project file…'); pmGet(id).then(function (P) { S.v = null; S.qid = null; S.caseDone = false; S.pm = P; remember('project', P.id, P.title); layout(); hud(); paintScreen(); startPoll(); projectBriefing(); }).catch(function (e) { say('⚠️ ' + esc(e.message)); S.frozen = false; }); }
  /* live: the probe and other agents change the project while you drive */
  function startPoll() { stopPoll(); S.pollFn = function () { if (!S || !S.pm || $('.modal', S.el)) return; pmGet(S.pm.id).then(function (P) { if (!S || !S.pm || S.pm.id !== P.id) return; var ch = [];
      P.leads.forEach(function (l) { var o = S.pm.leads.filter(function (x) { return x.id === l.id; })[0]; if (o && (o.probe !== l.probe || o.state !== l.state)) ch.push(l); });
      var newFeed = (P.feed || [])[0] && (!(S.pm.feed || [])[0] || P.feed[0].at !== S.pm.feed[0].at) ? P.feed[0] : null;
      S.pm = P; paintScreen(); if (newFeed && !ch.length) { hud(); toast(newFeed.icon + ' UPDATE'); say(newFeed.icon + ' ' + esc(newFeed.text), 'Live from this project — your reports and ideas at work.'); } if (ch.length) { layout(); hud(); toast('🤖 LIVE UPDATE'); say('Live update: ' + ch.map(function (l) { return l.icon + ' ' + esc(l.label) + ' → ' + (l.state === 'works' ? '✅ works' : l.state === 'broken' ? '❌ broken' : l.probe === 'pass' ? '🤖 probe: passes' : l.probe === 'fail' ? '🤖 probe: fails' : 'changed'); }).join(' · '), 'The probe re-tests projects whenever code changes — the city updates live.'); } }).catch(function () {}); }; S.poll = setInterval(S.pollFn, 25000); }
  /** 🧭 findings → fixes: what players found, grouped, with how far each one is on its way to being fixed */
  function findingsHtml(P, max) { var F = (P && P.findings) || []; if (!F.length) return ''; var ST = ['Reported', 'Diagnosed', 'Fix to preview', 'In review', 'Live', 'Re-tested'];
    return '<div class="crew" style="margin-top:8px"><b>🧭 Findings → fixes</b> <span style="font-size:11.5px;color:#8fb8c8">(live — watch them move)</span>' + F.slice(0, max || 4).map(function (f) {
      return '<div class="fd" data-fd="' + esc(f.id) + '"><div>' + (f.kind === 'layout' ? '📐' : f.kind === 'button' ? '🔘' : f.kind === 'scanner' ? '🛰️' : f.kind === 'idea' ? '💡' : '📝') + ' ' + esc(f.title) + (f.mine ? ' <span style="color:#ffd27a;font-size:11px">· yours</span>' : '') + '</div>'
        + '<div class="sp" title="' + esc(ST.join(' → ')) + '">' + ST.map(function (x, i) { return '<i class="' + (i < f.stage || f.stage === 5 ? 'on' : i === f.stage ? 'cur' : '') + '"></i>'; }).join('') + '</div>'
        + '<div class="m"><b style="color:#e8f7ff">' + esc(f.stageLabel || '') + '</b> · ' + esc(f.note || '') + (f.sizes && f.sizes.length ? ' · seen on ' + esc(f.sizes.join(', ')) : '') + (f.n > 1 ? ' · reported ' + f.n + '×' : '') + (f.who && f.who.length ? ' · by ' + esc(f.who.slice(0, 3).join(', ')) : '') + '</div></div>'; }).join('') + (F.length > (max || 4) ? '<div class="m" style="font-size:11.5px;color:#8fb8c8">+' + (F.length - (max || 4)) + ' more</div>' : '') + '</div>'; }
  function stopPoll() { if (S && S.poll) { clearInterval(S.poll); S.poll = null; } }
  function projectBriefing() {
    var P = S.pm, m = modal('<div class="k">Project mission · Barbrick Design Archive</div><h2>🛠️ ' + esc(P.title) + '</h2><div class="npc"><div class="av">🛰️</div><div class="q">“This gadget came out of the Barbrick Design Archive' + (P.score != null ? ' with a health score of <b>' + P.score + '</b>' : '') + '. Field-test every check — open it, press the buttons, try it on a phone — and tell us what really happens. Broken things go straight to the repair crews; the probe re-tests as fixes land.”</div></div>'
      + (P.desc ? '<div class="real">' + esc(P.desc) + '</div>' : '') + '<div style="font-size:13px;color:#8fb8c8">' + P.leads.length + ' checks · ' + P.leads.filter(function (l) { return l.state === 'works'; }).length + ' confirmed working · ' + P.leads.filter(function (l) { return l.state === 'broken'; }).length + ' broken</div>'
      + (P.repair ? '<div class="crew">🤖 Repair Crew: ' + esc(P.repair.label) + (P.repair.blocked ? '<br><span style="font-size:12px;color:#ffd27a">' + esc(P.repair.blocked) + '</span>' : '') + (P.repair.diagnosis ? '<br><span style="font-size:12px">“' + esc(P.repair.diagnosis) + '”</span>' : '') + '</div>' : '') + findingsHtml(P, 3)
      + '<div style="display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap"><button class="b" id="tmc-open0">📺 OPEN THE PROJECT</button><button class="b" id="tmc-nx0">⏭ SKIP TO ANOTHER</button><button class="b m" id="tmc-go">◢ START THE ENGINE</button></div>');
    $('#tmc-go', m).onclick = function () { closeModal(); hud(); }; $('#tmc-nx0', m).onclick = nextProject; $('#tmc-open0', m).onclick = function () { openEmu(P, {}); };
  }
  /** ⏭ jump to another project that is worth testing right now (not this one, not one sitting in the repair shop) */
  function nextProject() { var cur = S.pm ? S.pm.id : ''; say('Finding another project…'); api().get('/projects/next?after=' + encodeURIComponent(cur) + (uid() ? '&userId=' + encodeURIComponent(uid()) : '')).then(function (r) { if (!r || !r.next) { say('No other project needs agents right now.'); return; } toast('NEXT PROJECT'); pickProject(r.next.id); }).catch(function (e) { say('⚠️ ' + esc(e.message)); }); }
  function arriveCheck(x) {
    var l = x.pl, P = S.pm, C = l.checklist || { intro: '', steps: [l.question], ask: 'What did you see?', options: [{ v: 'works', label: '✅ Works' }, { v: 'broken', label: '❌ Broken' }, { v: 'unsure', label: '🤷 Not sure' }], noteFor: ['broken'] }, B = P.bugs || { known: [], fixed: [] };
    var steps = (C.special || []).map(function (t) { return '<li><b>' + esc(t) + '</b></li>'; }).join('') + C.steps.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    var md = modal('<div class="k">' + x.p.icon + ' ' + esc(x.p.name) + ' · ' + esc(P.title) + '</div><div class="npc"><div class="av">' + x.p.npc + '</div><div><b style="color:#00f0ff">' + esc(x.p.who) + '</b> <span style="font-size:12px;color:#8fb8c8">· ' + esc(x.p.role) + '</span><div class="q">“' + esc(C.intro) + '”</div></div></div>'
      + '<div class="real"><b style="color:#8fe9ff">📋 What to check</b>' + (C.special && C.special.length ? ' <span style="font-size:11px;color:#9dffc8">(made for this project)</span>' : '') + '<ol style="margin:6px 0 0 18px;padding:0;line-height:1.5">' + steps + '</ol></div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0"><button class="b m" id="tmc-open">' + (l.kind === 'mobile' ? '📐 OPEN THE DEVICE LAB' : l.kind === 'button' ? '🔘 START THE BUTTON TEST' : '📺 OPEN THE PAGE') + '</button><button class="b" id="tmc-idea">💡 I HAVE AN IDEA</button></div>'
      + (l.kind === 'errors' ? '<div class="crew"><b>🐞 Known bugs</b>' + (B.known.length ? B.known.map(function (b) { return '<div style="font-size:12.5px">' + b.icon + ' ' + esc(b.text) + '</div>'; }).join('') : '<div style="font-size:12.5px">None known — be the first to find one.</div>') + '<b style="display:block;margin-top:6px">✅ Fixed</b>' + (B.fixed.length ? B.fixed.map(function (b) { return '<div style="font-size:12.5px">' + b.icon + ' ' + esc(b.text) + '</div>'; }).join('') : '<div style="font-size:12.5px">Nothing fixed yet.</div>') + '</div>' : '')
      + '<div class="real" style="font-size:12.5px">🤖 Scanner: ' + (l.probe === 'pass' ? '<b style="color:#9dffc8">passed</b>' : l.probe === 'fail' ? '<b style="color:#ff8a8a">found a problem</b>' : 'not tested yet') + (l.probeDetail ? ' — ' + esc(l.probeDetail) : '') + ' · 👥 agents: ✅ ' + l.works + ' · ❌ ' + l.brokenN + (l.mine ? ' · your last answer: ' + esc(l.mine) : '') + '</div>'
      + (P.repair ? '<div class="crew" style="font-size:12.5px">🤖 Repair Crew: ' + esc(P.repair.label) + (P.repair.blocked ? '<br><span style="color:#ffd27a">' + esc(P.repair.blocked) + '</span>' : '') + (P.repair.canPreview ? '<br>🧩 <b>A fix is ready to preview</b> — open the Device Lab and switch to “With the fix”.' : '') + '</div>' : '') + findingsHtml(P, 3)
      + '<div class="k" style="color:#8fe9ff;margin-top:10px">' + esc(C.ask) + '</div><div style="display:grid;grid-template-columns:repeat(' + Math.min(3, C.options.length) + ',1fr);gap:6px;margin-top:6px">' + C.options.map(function (o) { return '<button class="opt" data-v="' + o.v + '" style="justify-content:center;text-align:center">' + esc(o.label) + '</button>'; }).join('') + '</div>'
      + '<label style="font-size:12.5px;color:#8fe9ff;display:block;margin-top:8px" id="tmc-ntl">📝 <span id="tmc-ntq">Anything to add? (optional)</span><input id="tmc-nt" maxlength="300" placeholder="e.g. tapping Start does nothing; the title overlaps the menu on my phone"></label>'
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="b" id="tmc-lv">LEAVE</button><button class="b m" id="tmc-tx" disabled>◢ SEND</button></div><div id="tmc-res"></div>');
    var pickv = null; $$('[data-v]', md).forEach(function (b) { b.onclick = function () { pickv = b.getAttribute('data-v'); $$('[data-v]', md).forEach(function (y) { y.classList.toggle('on', y === b); }); $('#tmc-tx', md).disabled = false;
      var need = (C.noteFor || []).indexOf(pickv) >= 0; $('#tmc-ntq', md).textContent = need ? (pickv === 'polish' ? 'What should look or work better? (needed)' : 'What went wrong? (needed — it guides the fixers)') : 'Anything to add? (optional)'; if (need) $('#tmc-nt', md).focus(); }; });
    $('#tmc-lv', md).onclick = closeModal; $('#tmc-idea', md).onclick = function () { ideaBox(l.id); }; $('#tmc-open', md).onclick = function () { openEmu(P, { layout: l.kind === 'mobile', buttons: l.kind === 'button', size: l.kind === 'mobile' ? 'phone' : null }); };
    $('#tmc-tx', md).onclick = function () { var bt = this; bt.disabled = true; bt.textContent = 'SENDING…';
      api().post('/projects/report', { userId: uid(), id: P.id, lead: l.id, verdict: pickv, note: $('#tmc-nt', md).value.trim() }).then(function (r) {
        if (!r || !r.ok) throw new Error((r && r.error) || 'Report failed'); S.pm = r.mission; layout(); hud();
        var st = r.lead.state, polish = pickv === 'polish', ok = st === 'works' || pickv === 'works' || polish;
        $('.box', md).innerHTML = '<div class="k">Sent · ' + x.p.icon + ' ' + esc(x.p.name) + '</div><div class="score" style="font-size:44px;margin-top:10px">' + (polish ? '🎨' : st === 'works' ? '✅' : pickv === 'broken' ? '🧯' : '📡') + '</div>'
          + '<div class="msg ' + (ok ? 'g' : pickv === 'broken' ? 'b' : 'y') + '" style="text-align:center;font-weight:700">' + (polish ? 'Thanks! Your design idea went to the Repair Crew and the idea board.' : st === 'works' ? 'Confirmed working — this check is green for everyone.' : pickv === 'broken' ? 'Got it — this goes straight to the Repair Crew.' : pickv === 'works' ? 'Thanks! One more agent (or the scanner) confirms it.' : 'Thanks, agent — every answer helps.') + '</div>'
          + (r.repair && (pickv === 'broken' || polish) ? '<div class="crew" style="margin-top:8px">🤖 <b>Repair Crew:</b> ' + esc(r.repair.label) + '<br><span style="font-size:12px;color:#8fb8c8">Our AI reads this page\'s code, finds the cause and proposes the fix. It goes into the code as a reviewed update, then the scanner re-tests and this check turns green. You get a message when it is fixed — watch the 📰 live feed in the project file.</span></div>' : '')
          + (r.points ? '<div style="text-align:center;color:#9dffc8">+' + r.points + ' ⭐</div>' : '') + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px;flex-wrap:wrap"><button class="b" id="tmc-nx">⏭ ANOTHER PROJECT</button><button class="b m" id="tmc-dn">NEXT CHECK ▸</button></div>';
        if (r.restored) toast('PROJECT RESTORED'); else if (r.agreed) toast(st === 'works' ? 'CONFIRMED' : 'SENT TO REPAIR');
        $('#tmc-dn', md).onclick = function () { closeModal(); hud(); }; $('#tmc-nx', md).onclick = nextProject; })
        .catch(function (e) { bt.disabled = false; bt.textContent = '◢ SEND'; $('#tmc-res', md).innerHTML = '<div class="msg b">' + esc(e.message) + '</div>'; }); };
  }
  /* ═════════ 📐 the Device Lab — an in-game browser at real screen sizes (phone → desktop), never leaving the game ═════════ */
  var SIZES = { phone: { w: 390, h: 844, label: '📱 Phone' }, bigphone: { w: 430, h: 932, label: '📱 Large phone' }, tablet: { w: 820, h: 1180, label: '📟 Tablet' }, laptop: { w: 1366, h: 768, label: '💻 Laptop' }, desktop: { w: 1920, h: 1080, label: '🖥️ Desktop' } };
  var ISSUES = { overlap: '🧱 Boxes overlap', offscreen: '➡️ Text/images run off screen', sideways: '↔️ Scrolls sideways', tiny: '🔍 Text too small', tap: '👆 Buttons too small to tap', cutoff: '✂️ Something cut off', gaps: '🕳️ Gaps / broken layout', menu: '☰ Menu broken' };
  function openEmu(P, opts) { if (!P) return; var old = $('.emu', S.el); if (old) old.remove(); var ov = d.createElement('div'); ov.className = 'emu'; ov.innerHTML = '<div class="box g"></div>'; S.el.appendChild(ov); S.frozen = true;
    emuMount($('.box', ov), P, Object.assign({ close: function () { ov.remove(); if (!$('.modal', S.el)) S.frozen = false; hud(); } }, opts || {})); }
  /* CSS zoom re-lays the page out at the smaller size, so text stays sharp (a transform scale blurs it) */
  var ZOOM = (function () { try { return 'zoom' in d.documentElement.style; } catch (e) { return false; } })();
  function emuMount(el, P, opts) {
    if (!el) return; opts = opts || {}; var size = opts.size || S.devSize || (w.innerWidth < 760 ? 'phone' : 'laptop'), L = P.layouts || {}, view = 'live', BT = null;
    var paint = function () { S.devSize = size; var Z = SIZES[size], LS = L[size] || {}, R = P.repair || null, fixOk = !!(R && R.canPreview);
      el.innerHTML = (opts.compact ? '' : '<div class="k">📐 Device Lab · ' + esc(P.title) + '</div>')
        + '<div class="dl-bar">' + Object.keys(SIZES).map(function (k) { var x = L[k] || {}, mk = x.mine === 'good' ? ' ✅' : x.mine === 'bad' ? ' ❌' : ''; return '<button class="b' + (k === size ? ' on' : '') + '" data-sz="' + k + '">' + SIZES[k].label + mk + '</button>'; }).join('') + '<button class="b' + (S.dlMode === 'sharp' ? ' on' : '') + '" data-dlm title="Fit shows the whole screen; 1:1 shows real pixels (sharpest) and you scroll around">' + (S.dlMode === 'sharp' ? '🔎 1:1 sharp' : '🔍 Fit') + '</button>' + (fixOk ? '<button class="b' + (view === 'live' ? ' on' : '') + '" data-vw="live">🌐 Live page</button><button class="b' + (view === 'fix' ? ' on' : '') + '" data-vw="fix">🧩 With the fix</button>' : '') + (opts.close ? '<span style="flex:1"></span><button class="b" data-emu-rl>↻</button><button class="b m" data-emu-x>✕ BACK TO THE GAME</button>' : '') + '</div>'
        + '<div style="font-size:12px;color:#8fb8c8;margin-bottom:4px">' + Z.label + ' · ' + Z.w + ' × ' + Z.h + ' — this is exactly how the page looks on that screen, even if yours is smaller. <b style="color:#ffd27a">Scroll inside the screen</b> to see every section.' + (LS.good || LS.bad ? ' · agents: ✅ ' + (LS.good || 0) + ' · ❌ ' + (LS.bad || 0) : '') + '</div>'
        + (view === 'fix' ? '<div class="msg y" style="margin:0 0 4px;font-size:12px">🧩 <b>Preview of the Repair Crew\'s fix</b> — the page\'s code with the proposed changes, running in a safe sandbox (logins and wallets are off here). Compare it with 🌐 Live page.</div>' : '') + '<div class="dl-vp" style="' + (opts.compact ? 'height:min(46vh,520px)' : opts.buttons ? 'height:min(50vh,560px)' : '') + '"><div class="dl-dev">' + (view === 'fix' ? '<iframe id="tmc-fr" data-fix="1" title="Fix preview" sandbox="allow-scripts allow-forms allow-modals"></iframe>' : '<iframe id="tmc-fr" title="' + esc(P.title) + ' at ' + Z.w + '×' + Z.h + '" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-pointer-lock" src="' + esc(S.urlOv || P.url) + '"></iframe>') + '</div></div>'
        + (LS.issues && LS.issues.length ? '<div style="font-size:11.5px;color:#ffb3b3;margin-top:4px">Reported at this size: ' + LS.issues.map(function (x) { return esc(x.issue) + ' (' + x.n + ')'; }).join(' · ') + '</div>' : '')
        + (opts.layout ? '<div class="crew" style="margin-top:8px"><b>Does it look right on ' + Z.label + '?</b><div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="opt" data-lv="good" style="flex:1;justify-content:center">👍 Looks good at this size</button><button class="opt" data-lv="bad" style="flex:1;justify-content:center">👎 Something looks wrong</button></div>'
          + '<div id="tmc-dlbad" style="display:none;margin-top:6px"><div style="font-size:12px;color:#8fe9ff">What is wrong? (tap all that fit)</div>' + Object.keys(ISSUES).map(function (k) { return '<span class="dl-chip" data-iss="' + k + '">' + ISSUES[k] + '</span>'; }).join('') + '<input id="tmc-dlnote" maxlength="300" placeholder="Where? e.g. the menu covers the title in the second section" style="margin-top:6px"></div>'
          + '<div style="display:flex;justify-content:flex-end;margin-top:6px"><button class="b m" id="tmc-dlsend" disabled>◢ SEND FOR ' + esc(Z.label.replace(/^\S+\s/, '').toUpperCase()) + '</button></div><div id="tmc-dlres"></div></div>' : '')
        + (view === 'fix' ? '<div class="crew" style="margin-top:8px"><b>Does the fix look right?</b> <span style="font-size:12px;color:#8fb8c8">' + (R.edited && R.edited.length ? 'It changes: ' + esc(R.edited.join(' · ')) : '') + ' · 👍 ' + R.votes.good + ' · 👎 ' + R.votes.bad + (R.votes.mine ? ' · your vote: ' + (R.votes.mine === 'good' ? '👍' : '👎') : '') + '</span>'
          + '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="opt" data-fv="1" style="flex:1;justify-content:center">👍 The fix looks right</button><button class="opt" data-fv="0" style="flex:1;justify-content:center">👎 Still wrong</button></div><input id="tmc-fvn" maxlength="300" placeholder="If still wrong: what? e.g. the robot button still covers AUL on the phone" style="margin-top:6px"><div id="tmc-fvr"></div></div>' : '')
        + (opts.buttons && view === 'live' ? '<div class="crew" style="margin-top:8px" id="tmc-bt"><div class="bt-now" id="tmc-bt-now">Loading the page\'s buttons & links…</div><div id="tmc-bt-act"></div><div class="bt-log" id="tmc-bt-log"></div></div>' : '')
        + (opts.layout || opts.buttons ? findingsHtml(P, 3) : '');
      var vp = $('.dl-vp', el), dev = $('.dl-dev', el), fr = $('#tmc-fr', el), fit = function () { if (!vp.isConnected) return; var sharp = S.dlMode === 'sharp', sc = sharp ? 1 : Math.max(0.2, Math.floor(Math.min((vp.clientWidth - 24) / Z.w, (vp.clientHeight - 24) / Z.h, 1) * 100) / 100);
        fr.style.width = Z.w + 'px'; fr.style.height = Z.h + 'px'; if (ZOOM) { fr.style.zoom = sc; fr.style.transform = ''; } else fr.style.transform = 'scale(' + sc + ')'; S.dlScale = sc;
        dev.style.width = Math.round(Z.w * sc) + 'px'; dev.style.height = Math.round(Z.h * sc) + 'px'; vp.style.overflow = sharp ? 'auto' : 'hidden'; vp.style.justifyContent = sharp && Z.w + 24 > vp.clientWidth ? 'flex-start' : 'center'; vp.style.alignItems = sharp && Z.h + 24 > vp.clientHeight ? 'flex-start' : 'center'; dev.style.margin = sharp ? '10px' : ''; dev.style.flex = 'none'; }; fit(); setTimeout(fit, 50);
      var mb = $('[data-dlm]', el); if (mb) mb.onclick = function () { S.dlMode = S.dlMode === 'sharp' ? 'fit' : 'sharp'; paint(); };
      $$('[data-vw]', el).forEach(function (b) { b.onclick = function () { view = b.getAttribute('data-vw'); paint(); }; });
      if (view === 'fix') { api().get('/projects/preview?id=' + encodeURIComponent(P.id)).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'No preview'); fr.srcdoc = r.html; }).catch(function (e) { fr.srcdoc = '<p style="font:16px sans-serif;padding:20px">Preview not available: ' + esc(e.message) + '</p>'; });
        var fv = null; $$('[data-fv]', el).forEach(function (b) { b.onclick = function () { fv = b.getAttribute('data-fv') === '1'; var nt = ($('#tmc-fvn', el) || {}).value || ''; if (!fv && nt.trim().length < 6) { $('#tmc-fvr', el).innerHTML = '<div class="msg y">Say what still looks wrong (a few words), then tap 👎 again.</div>'; $('#tmc-fvn', el).focus(); return; }
          api().post('/projects/fixvote', { userId: uid(), id: P.id, ok: fv, note: nt }).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'Not sent'); P.repair = r.repair; if (r.mission) { P.findings = r.mission.findings; if (S.pm && S.pm.id === P.id) S.pm = r.mission; } toast(fv ? '👍 FIX APPROVED' : '👎 SENT BACK'); paint(); }).catch(function (e) { $('#tmc-fvr', el).innerHTML = '<div class="msg b">' + esc(e.message) + '</div>'; }); }; }); }
      if (opts.buttons && view === 'live') btMount(el, P, fr, size);
      if (!S._emuRs) { S._emuRs = true; w.addEventListener('resize', function () { var f = S && $('.dl-vp', S.el); if (f && S._emuFit) S._emuFit(); }); } S._emuFit = fit;
      $$('[data-sz]', el).forEach(function (b) { b.onclick = function () { size = b.getAttribute('data-sz'); paint(); }; });
      var xb = $('[data-emu-x]', el); if (xb) xb.onclick = function () { S._bt = null; opts.close(); }; var rb = $('[data-emu-rl]', el); if (rb) rb.onclick = function () { if (view === 'fix') paint(); else fr.src = S.urlOv || P.url; };
      if (!opts.layout) return; var pick = null, iss = {};
      $$('[data-lv]', el).forEach(function (b) { b.onclick = function () { pick = b.getAttribute('data-lv'); $$('[data-lv]', el).forEach(function (y) { y.classList.toggle('on', y === b); }); $('#tmc-dlbad', el).style.display = pick === 'bad' ? 'block' : 'none'; $('#tmc-dlsend', el).disabled = false; }; });
      $$('[data-iss]', el).forEach(function (c) { c.onclick = function () { var k = c.getAttribute('data-iss'); iss[k] = !iss[k]; c.classList.toggle('on', !!iss[k]); }; });
      $('#tmc-dlsend', el).onclick = function () { var bt = this; bt.disabled = true;
        api().post('/projects/layout', { userId: uid(), id: P.id, size: size, ok: pick === 'good', issues: Object.keys(iss).filter(function (k) { return iss[k]; }), note: ($('#tmc-dlnote', el) || {}).value || '' }).then(function (r) {
          if (!r || !r.ok) throw new Error((r && r.error) || 'Not sent'); L = P.layouts = r.layouts; if (S.pm && S.pm.id === P.id) S.pm = r.mission; toast((pick === 'good' ? '✅ ' : '🧩 ') + SIZES[size].label.replace(/^\S+\s/, '').toUpperCase() + (r.points ? ' +' + r.points + ' ⭐' : ''));
          var next = Object.keys(SIZES).filter(function (k) { return !(L[k] && L[k].mine); })[0]; if (next) { size = next; paint(); } else { paint(); $('#tmc-dlres', el).innerHTML = '<div class="msg g" style="text-align:center">🎉 You checked every screen size — thank you, agent! Problems you found went to the Repair Crew.</div>'; } })
          .catch(function (e) { bt.disabled = false; $('#tmc-dlres', el).innerHTML = '<div class="msg b">' + esc(e.message) + '</div>'; }); };
    };
    paint();
  }
  /* ═════════ 🔘 Button Bay tester: highlight each button/link, log what each tap did, players confirm ═════════
     The page's own code gives the list; when the site carries the TerraFormer bridge (js/terra-bridge.js) the page itself
     reports its live buttons, highlights the next one ("👆 TAP ME") and tells us exactly what each tap did. */
  if (!w.__tmcBtMsg) { w.__tmcBtMsg = 1; w.addEventListener('message', function (e) { if (!S || !S._bt) return; var fr = $('#tmc-fr', S.el); if (!fr || e.source !== fr.contentWindow) return; var m = e.data; if (m && m.tmb === 1) S._bt(m); }); }
  function btDescribe(o) { var p = [], bad = false;
    if (o.newTab) p.push('wants to open a new tab: ' + o.newTab + ' (kept you in the game)'); if (o.leaving || o.nav) p.push('went to ' + (o.nav || 'another page'));
    if (o.dialog) p.push('showed a pop-up: “' + o.dialog + '”'); if (o.added) p.push('showed: “' + String(o.added).slice(0, 110) + '”'); else if (o.dom > 0 && !o.leaving) p.push('changed the page (' + o.dom + ' updates)');
    (o.requests || []).forEach(function (q) { if (q.s >= 400 || q.s < 0) { p.push('a request failed: ' + q.u + ' (' + (q.s < 0 ? 'no answer' : q.s) + ')'); bad = true; } });
    if ((o.errors || []).length) { p.push('error: ' + o.errors[0]); bad = true; } if (!p.length) { p.push('nothing visible happened'); bad = true; } return { text: p.join(' · '), bad: bad }; }
  function btMount(el, P, fr, size) {
    var B = S._btState && S._btState.pid === P.id ? S._btState : (S._btState = { pid: P.id, list: [], live: false, idx: 0, res: {}, out: null, manual: null, loads: 0, src: false });
    var now = $('#tmc-bt-now', el), act = $('#tmc-bt-act', el), logEl = $('#tmc-bt-log', el), cmd = function (c, x) { try { fr.contentWindow.postMessage(Object.assign({ tmb: 'cmd', c: c }, x || {}), '*'); } catch (e) {} };
    var cur = function () { return B.list[B.idx] || null; }, nextUntested = function (from) { for (var k = 0; k < B.list.length; k++) { var j = (from + k) % B.list.length; if (!B.res[B.list[j].key]) return j; } return -1; };
    var draw = function () { var c = cur(), done = B.list.filter(function (x) { return B.res[x.key]; }).length;
      logEl.innerHTML = '<div style="font-size:11.5px;color:#8fb8c8;margin-bottom:3px">📒 Button log · ' + done + ' / ' + B.list.length + ' tested' + (B.live ? ' · 🟢 live from the page' : ' · from the page\'s code') + '</div>' + B.list.map(function (x, i) { var r = B.res[x.key];
        return '<div class="bt-row' + (i === B.idx ? ' cur' : '') + '" data-bi="' + i + '"><span>' + (r ? (r.v === 'works' ? '✅' : r.v === 'broken' ? '❌' : '⏭') : i === B.idx ? '👉' : '⬜') + '</span><span>' + (x.kind === 'link' ? '🔗' : '🔘') + '</span><span style="flex:1"><b>' + esc(x.text) + '</b>' + (x.href && x.href !== 'javascript' ? ' <span class="h">' + esc(x.href) + '</span>' : '') + (r && r.happened ? '<div class="h">→ ' + esc(r.happened) + '</div>' : x.prev ? '<div class="h">last: ' + esc(x.prev) + '</div>' : '') + '</span></div>'; }).join('');
      $$('[data-bi]', logEl).forEach(function (row) { row.onclick = function () { B.idx = +row.getAttribute('data-bi'); B.out = null; B.manual = null; aim(); draw(); }; });
      var cr = $('.bt-row.cur', logEl); if (cr && cr.scrollIntoView) try { cr.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      if (!B.list.length) { now.innerHTML = B.src === 'none' ? 'No buttons or links were found in this page\'s code.' : 'Loading the page\'s buttons & links…'; act.innerHTML = ''; return; }
      if (!c) { now.innerHTML = '🎉 <b>Every button and link is tested</b> — thank you, agent! Broken ones went to the Repair Crew; watch them in 🧭 Findings → fixes.'; act.innerHTML = ''; return; }
      now.innerHTML = '👉 ' + (B.live ? 'Tap <b class="t">“' + esc(c.text) + '”</b> — it is glowing pink in the screen' + (c.visible === false ? ' <span style="color:#ffd27a">(hidden at this size — try another size or skip)</span>' : '') + '.' : 'Find and tap <b class="t">“' + esc(c.text) + '”</b> (' + (c.kind === 'link' ? 'a link' : 'a button') + ') in the screen.') + ' <span style="font-size:12px;color:#8fb8c8">' + (B.idx + 1) + ' of ' + B.list.length + '</span>';
      var o = B.out, d = o ? btDescribe(o) : null;
      act.innerHTML = (d ? '<div class="bt-what">🔎 <b>What happened:</b> ' + esc(d.text) + '</div><div style="font-size:12.5px;color:#8fe9ff">Is that what “' + esc(c.text) + '” should do?</div>' : B.live ? '' : '<div style="font-size:12.5px;color:#8fe9ff;margin-top:6px">After you tap it, what happened?</div><div>' + [['nav', '🔗 Opened another page'], ['change', '✨ Something changed / a message'], ['none', '😶 Nothing happened'], ['error', '💥 Error or broken page']].map(function (q) { return '<span class="dl-chip' + (B.manual === q[0] ? ' on' : '') + '" data-bm="' + q[0] + '">' + q[1] + '</span>'; }).join('') + (B.loads ? '<div class="h" style="font-size:11.5px;color:#9dffc8">The screen just loaded a new page.</div>' : '') + '</div>')
        + ((d || B.manual) ? '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="opt" data-bv="works" style="flex:1;justify-content:center">✅ That\'s right</button><button class="opt' + ((d && d.bad) || B.manual === 'none' || B.manual === 'error' ? ' on' : '') + '" data-bv="broken" style="flex:1;justify-content:center">❌ That\'s wrong</button></div><input id="tmc-btn" maxlength="300" placeholder="Optional: what should it do? e.g. it should connect my wallet and show my balance" style="margin-top:6px">' : '')
        + '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;justify-content:flex-end"><button class="b" data-bk>↩ Back to the project page</button><button class="b" data-bs>⏭ Skip</button></div><div id="tmc-btr"></div>';
      $$('[data-bm]', act).forEach(function (q) { q.onclick = function () { B.manual = q.getAttribute('data-bm'); draw(); }; });
      var bk = $('[data-bk]', act); if (bk) bk.onclick = function () { fr.src = S.urlOv || P.url; };
      var bs = $('[data-bs]', act); if (bs) bs.onclick = function () { send('skip'); };
      $$('[data-bv]', act).forEach(function (b) { b.onclick = function () { send(b.getAttribute('data-bv')); }; }); };
    var aim = function () { var c = cur(); if (B.live && c && c.i != null) cmd('hl', { i: c.i }); else if (B.live) cmd('clear'); };
    var send = function (v) { var c = cur(); if (!c) return; var o = B.out, d = o ? btDescribe(o) : null, MAN = { nav: 'opened another page', change: 'something changed / showed a message', none: 'nothing happened', error: 'showed an error or a broken page' };
      var happened = d ? d.text : B.manual ? MAN[B.manual] : '', note = ($('#tmc-btn', act) || {}).value || '';
      B.res[c.key] = { v: v, happened: v === 'skip' ? 'skipped' : happened }; var after = function () { B.out = null; B.manual = null; B.loads = 0; var n = nextUntested(B.idx + 1); B.idx = n < 0 ? B.list.length : n; if ((o && (o.leaving || o.nav)) || B.away) { B.away = null; fr.src = S.urlOv || P.url; } else aim(); draw(); };
      if (v === 'skip') { api().post('/projects/buttons', { userId: uid(), id: P.id, size: size, result: { key: c.key, text: c.text, kind: c.kind, href: c.href, verdict: 'skip' } }).catch(function () {}); after(); return; }
      api().post('/projects/buttons', { userId: uid(), id: P.id, size: size, result: { key: c.key, text: c.text, kind: c.kind, href: c.href, verdict: v, happened: happened, note: note, auto: o ? { nav: o.nav, newTab: o.newTab, dialog: o.dialog, dom: o.dom, errors: o.errors, requests: o.requests, bridge: true } : { bridge: false } } }).then(function (r) {
        if (!r || !r.ok) throw new Error((r && r.error) || 'Not saved'); if (r.mission) { P.findings = r.mission.findings; P.buttons = r.mission.buttons; P.repair = r.mission.repair; if (S.pm && S.pm.id === P.id) { S.pm = r.mission; hud(); } } toast((v === 'works' ? '✅ ' : '🧯 ') + c.text.toUpperCase().slice(0, 18) + (r.points ? ' +' + r.points + ' ⭐' : '')); after(); })
        .catch(function (e) { delete B.res[c.key]; var x = $('#tmc-btr', act); if (x) x.innerHTML = '<div class="msg b">' + esc(e.message) + '</div>'; }); };
    S._bt = function (m) {
      if (m.t === 'ready') { B.live = true; cmd('arm', { on: true }); var home = ''; try { home = new URL(S.urlOv || P.url, location.href).pathname; } catch (e) {}
        /* the tap took the screen to another page: that IS the outcome — keep the project's list, offer the way back */
        if (home && m.path && decodeURIComponent(m.path) !== decodeURIComponent(home)) { B.away = m.path; if (!B.out || B.out.key !== B.tapKey) B.out = { key: B.tapKey, nav: m.path, leaving: true, dom: 0, errors: [], requests: [] }; draw(); return; }
        B.away = null; cmd('scan'); }
      else if (m.t === 'controls' && Array.isArray(m.list)) { var old = {}; B.list.forEach(function (x) { old[x.key] = x; }); var keep = cur() && cur().key;
        B.list = m.list.filter(function (x) { return x.visible || old[x.key]; }).map(function (x) { return { i: x.i, key: x.key, kind: x.kind, text: x.text, href: x.href, visible: x.visible, prev: old[x.key] && old[x.key].prev }; });
        if (!B.list.length) B.list = m.list.slice(0, 80).map(function (x) { return { i: x.i, key: x.key, kind: x.kind, text: x.text, href: x.href, visible: x.visible }; });
        var at = -1; B.list.forEach(function (x, i) { if (x.key === keep) at = i; }); B.idx = at >= 0 && !B.res[keep] ? at : Math.max(0, nextUntested(0)); if (nextUntested(0) < 0) B.idx = B.list.length; aim(); draw(); }
      else if (m.t === 'tap') { var j = -1; B.list.forEach(function (x, i) { if (x.key === m.key) j = i; }); if (j >= 0 && j !== B.idx) { B.idx = j; } B.out = null; B.tapKey = m.key; now.innerHTML = '⏳ Watching what “' + esc(m.text || '') + '” does…'; }
      else if (m.t === 'outcome') { if (B.out && B.out.leaving && !m.leaving && !m.nav) return; var k = -1; B.list.forEach(function (x, i) { if (x.key === m.key) k = i; }); if (k >= 0) B.idx = k; B.out = m; draw(); } };
    var firstLoad = true; fr.addEventListener('load', function () { if (firstLoad) firstLoad = false; else B.loads++; if (!B.live) { cmd('hello'); setTimeout(function () { if (!B.live) draw(); }, 400); } else { B.live = false; cmd('hello'); } });
    if (!B.list.length) api().get('/projects/controls?id=' + encodeURIComponent(P.id) + (uid() ? '&userId=' + encodeURIComponent(uid()) : '')).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'No list');
        var prev = {}; (((r.buttons || {}).log) || []).forEach(function (x) { prev[x.key] = x; if (x.mine) B.res[x.key] = B.res[x.key] || { v: x.mine, happened: x.last && x.last.happened }; });
        if (!B.live) { B.list = (r.controls || []).map(function (x) { return { key: x.key, kind: x.kind, text: x.text, href: x.href, prev: prev[x.key] ? (prev[x.key].broken > prev[x.key].works ? '❌ ' : '✅ ') + (prev[x.key].last.happened || '') + ' (' + prev[x.key].last.who + ')' : '' }; }); B.src = B.list.length ? 'code' : 'none'; B.idx = Math.max(0, nextUntested(0)); if (nextUntested(0) < 0 && B.list.length) B.idx = B.list.length; }
        draw(); }).catch(function (e) { now.innerHTML = '⚠️ ' + esc(e.message); });
    else draw();
    cmd('hello'); setTimeout(function () { cmd('hello'); }, 900);
  }
  /** 💡 ideas: anything that would make the project better — it goes to the idea board and the Repair Crew */
  function ideaBox(leadId) {
    var P = S.pm || screenP(); if (!P) return; var m = modal('<div class="k">💡 Idea for ' + esc(P.title) + '</div><h2>What would make it better?</h2><div style="font-size:13px;color:#8fb8c8">Describe it in plain words — a feature, a design change, something missing. Ideas go to the idea board and the Repair Crew; good ones become real updates.</div><textarea id="tmc-iv" maxlength="1200" style="margin-top:8px" placeholder="e.g. Add a dark mode button, and make the Start button bigger on phones."></textarea><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="b" id="tmc-ix">CANCEL</button><button class="b m" id="tmc-is">◢ SUBMIT IDEA (+2 ⭐)</button></div><div id="tmc-ir"></div>');
    $('#tmc-ix', m).onclick = closeModal; $('#tmc-is', m).onclick = function () { var b = this; b.disabled = true; api().post('/projects/log', { userId: uid(), id: P.id, kind: 'idea', lead: leadId || null, text: $('#tmc-iv', m).value.trim() }).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'Could not send'); if (S.pm && S.pm.id === P.id) S.pm = r.mission; toast('+2 ⭐ IDEA SENT'); closeModal(); hud(); }).catch(function (e) { b.disabled = false; $('#tmc-ir', m).innerHTML = '<div class="msg b">' + esc(e.message) + '</div>'; }); };
  }
  function arriveArchive() {
    var P = S.pm, done = P.status === 'restored', open0 = pleads().filter(function (x) { return !x.ok; });
    var m = modal('<div class="k">Project Archive</div><h2>🗄️ ' + (done ? 'PROJECT RESTORED' : 'NOT YET, AGENT') + '</h2><div class="npc"><div class="av">🗄️</div><div class="q">' + (done ? '“Every check holds. ' + esc(P.title) + ' is back in working order — the crew has been paid. Pick your next mission at the City Lab.”' : '“' + esc(P.title) + ' is ' + P.progress + '% restored. Still open: ' + open0.map(function (x) { return x.p.icon + ' ' + esc(x.p.name); }).join(', ') + '.”') + '</div></div><div style="text-align:right"><button class="b m" id="tmc-tc">' + (done ? '◢ ARCHIVED' : 'BACK TO THE STREETS') + '</button></div>');
    $('#tmc-tc', m).onclick = function () { closeModal(); if (done) { stopPoll(); S.pm = null; toast('PROJECT RESTORED'); layout(); hud(); } };
  }
  function consent(qid) {
    var txt = (S.missions && S.missions.consentText) || 'Missions are inspired by real-world requests that the TerraFormer team may answer with a real proposal. Your crew\'s answers may be used in it.';
    var m = modal('<div class="k">Before your first mission</div><h2>📎 THIS IS REAL</h2><div class="q" style="margin:10px 0;font-size:14.5px">' + esc(txt) + '</div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="b" id="tmc-cn">NOT NOW</button><button class="b m" id="tmc-cy">I UNDERSTAND — LET\'S GO</button></div>');
    $('#tmc-cn', m).onclick = function () { missionBoard(false); }; $('#tmc-cy', m).onclick = function () { S.consent = true; pick(qid); };
  }
  function pick(qid) { closeModal(); stopPoll(); S.pm = null; S.caseDone = false; S.frozen = true; say('Downloading the case file…'); wsGet(qid).then(function (v) { S.v = v; S.qid = qid; remember('contract', qid, v.title); layout(); hud(); briefing(); }).catch(function (e) { say('⚠️ ' + esc(e.message)); S.frozen = false; }); }
  function briefing() {
    if (S.pm) return projectBriefing(); if (!S.v) return missionBoard(true);
    var L = leads(), m = modal('<div class="k">Mission briefing</div><h2>' + esc(S.v.title) + '</h2><div class="npc"><div class="av">🛰️</div><div class="q">“' + esc(S.v.hook || '') + '”</div></div>'
      + '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center;font-size:13px;margin:10px 0"><div class="g" style="padding:10px"><div style="font-size:26px">🚗</div><b>Drive</b><br>to a lead (follow the arrow)</div><div class="g" style="padding:10px"><div style="font-size:26px">💬</div><b>Choose</b><br>your answer — one tap</div><div class="g" style="padding:10px"><div style="font-size:26px">🏛️</div><b>Close the case</b><br>at Council Tower</div></div>'
      + '<div style="font-size:13px;color:#8fb8c8">' + L.length + ' leads in this case · the best answer any agent finds powers each lead · ' + L.filter(function (x) { return x.ok; }).length + ' already strong</div><div style="font-size:12px;color:#8fb8c8;margin-top:4px">Drive: <b>W A S D</b> / arrows · Boost: <b>Shift</b> · 🕹️ joystick (bottom-right) on phones</div>'
      + '<div style="font-size:11.5px;color:#7a8a98;margin-top:8px">📎 ' + esc(S.v.disclosure || 'Inspired by a real-world request.') + (S.preview ? ' <b style="color:#ffb35c">ADMIN PREVIEW — nothing is saved.</b>' : '') + '</div><div style="text-align:right;margin-top:10px"><button class="b m" id="tmc-go">◢ START THE ENGINE</button></div>');
    $('#tmc-go', m).onclick = function () { closeModal(); hud(); };
  }

  /* ═════════ arriving at a lead ═════════ */
  function arriveLead(x) {
    var m0 = x.m, P = x.p, B = x.bay, html = '<div class="k">Lead · ' + P.icon + ' ' + esc(P.name) + (m0.bounty ? ' · 🎯 bounty ×1.5' : '') + '</div>'
      + '<div class="npc"><div class="av">' + P.npc + '</div><div><b style="color:#00f0ff">' + esc(P.who) + '</b> <span style="font-size:12px;color:#8fb8c8">· ' + esc(P.role) + '</span><div class="q">“The Council needs to know how your crew will <b>' + esc(lc(m0.head)) + '</b>. What\'s your play, agent?”</div></div></div>'
      + '<div class="real">📎 The real task: “' + esc(m0.req) + '”</div>'
      + (B ? '<div class="crew">🛰️ Current best answer (' + esc(B.by) + ', ' + B.score + '): ' + esc(B.letter || '') + '</div>' : '<div class="crew" style="color:#ffd27a;border-color:rgba(255,210,120,.3);background:rgba(255,200,80,.06)">No agent has answered this lead yet — be the first.</div>')
      + '<div class="k" style="color:#8fe9ff;margin-top:10px">Choose your answer</div>' + m0.options.map(function (o, i) { return '<button class="opt" data-o="' + esc(o.id) + '"><i>' + 'ABC'[i] + '</i><span>' + esc(o.text.replace(/^(\w)/, function (c) { return c.toUpperCase(); })) + '</span></button>'; }).join('')
      + '<label style="font-size:12.5px;color:#8fe9ff;display:block;margin-top:8px">➕ Add one concrete detail <span style="color:#9dffc8">(+10 · names a tool, a number or a partner)</span><input id="tmc-en" maxlength="160" placeholder="e.g. with 2 partner operators and weekly KPI checks"></label>'
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="b" id="tmc-lv">LEAVE</button><button class="b m" id="tmc-tx" disabled>◢ TRANSMIT ANSWER</button></div><div id="tmc-res"></div>';
    var md = modal(html), choice = null;
    $$('.opt', md).forEach(function (b) { b.onclick = function () { choice = b.getAttribute('data-o'); $$('.opt', md).forEach(function (y) { y.classList.toggle('on', y === b); }); $('#tmc-tx', md).disabled = false; }; });
    $('#tmc-lv', md).onclick = function () { closeModal(); S.cool = performance.now(); };
    $('#tmc-tx', md).onclick = function () { var bt = this; bt.disabled = true; bt.textContent = 'TRANSMITTING…';
      var body = { userId: uid(), questId: S.qid, machine: m0.id, auto: true, build: { how: choice, engrave: $('#tmc-en', md).value.trim() || null } };
      (S.preview ? api().post('/admin/quests/ws/run', body) : api().post('/quests/ws/run', Object.assign(body, { consent: S.consent }))).then(function (r) {
        if (!r || !r.ok) throw new Error((r && r.error) || 'Transmission failed');
        var inst = r.canInstall && !S.preview ? api().post('/quests/ws/install', { userId: uid(), questId: S.qid, machine: m0.id, consent: S.consent }).catch(function () { return null; }) : Promise.resolve(null);
        return inst.then(function (ir) { result(md, x, r, ir); });
      }).catch(function (e) { bt.disabled = false; bt.textContent = '◢ TRANSMIT ANSWER'; $('#tmc-res', md).innerHTML = '<div class="msg b">' + esc(e.message) + (/accept|consent/i.test(e.message) ? ' — open 📋 MISSIONS and accept first.' : '') + '</div>'; }); };
  }
  function result(md, x, r, ir) {
    var won = ir && ir.ok, held = !won && x.bay && r.score <= x.bay.score;
    $('.box', md).innerHTML = '<div class="k">Debrief · ' + x.p.icon + ' ' + esc(x.p.name) + '</div><div class="stars" style="margin-top:10px">' + '★'.repeat(r.stars) + '<span style="opacity:.2">' + '★'.repeat(3 - r.stars) + '</span></div><div class="score" id="tmc-sc">0</div><div style="text-align:center;font-size:12px;letter-spacing:3px;color:#8fb8c8">ANSWER STRENGTH' + (r.points ? ' · +' + r.points + ' ⭐' : '') + '</div>'
      + (won ? '<div class="msg g" style="text-align:center;font-weight:800">⚡ Your answer now powers this lead for the whole crew!' + (ir.took ? ' (you beat ' + esc(ir.took) + ')' : '') + '</div>' : held ? '<div class="msg y" style="text-align:center">' + esc(x.bay.by) + '\'s answer (' + x.bay.score + ') still leads — add a sharper detail to beat it.</div>' : S.preview ? '<div class="msg y">Preview — nothing is saved.</div>' : '')
      + r.msgs.map(cityMsg).filter(Boolean).slice(0, 4).map(function (y) { return '<div class="msg ' + y[0] + '">' + esc(y[1]) + '</div>'; }).join('')
      + (r.letter ? '<div class="real" style="margin-top:10px">📜 Written into the bid: “' + esc(r.letter) + '”</div>' : '')
      + '<div style="text-align:right;margin-top:10px"><button class="b m" id="tmc-dn">' + (r.score < 45 ? 'TRY AGAIN' : 'NEXT LEAD ▸') + '</button></div>';
    var sc = $('#tmc-sc', md), t0 = performance.now(); (function f(t) { var k = Math.min(1, (t - t0) / 700); sc.textContent = Math.round(r.score * (1 - Math.pow(1 - k, 3))); if (k < 1 && S) requestAnimationFrame(f); })(t0);
    if (r.stars === 3) toast('✦ PERFECT ✦'); else if (won) toast('LEAD SECURED');
    $('#tmc-dn', md).onclick = function () { if (r.score < 45) return arriveLead(x); closeModal(); S.cool = performance.now(); refresh(); };
  }
  /* the referee speaks workshop; agents hear city */
  function cityMsg(y) { var t = y[1];
    if (/Empty crystal slot/.test(t)) return ['y', '📡 Intel tip: a verified research find from the crew would make this answer even stronger.'];
    if (/Unverified crystal/.test(t)) return ['y', '📡 Your crew\'s research for this lead is still being checked — full strength once it is verified.'];
    if (/crystal glows faintly/.test(t)) return null;
    t = t.replace(/Your engraving adds a real detail/, 'Your detail adds something real').replace(/Add an engraving — one concrete detail of your own — to reach 100\./, 'Add one concrete detail (a tool, a number, a partner) to reach 100.').replace(/The engraving is too vague/, 'Your detail is too vague').replace(/^✏️/, '➕').replace(/^⚙️ The gear grinds: /, '✖ ').replace(/^✨ It purrs — /, '✨ ');
    return [y[0], t]; }
  function refresh() { if (S.preview || !S.qid) { hud(); return; } wsGet(S.qid).then(function (v) { if (!S) return; S.v = v; paintLeads(); hud(); }).catch(function (e) { if (/not open/i.test(e.message) && S) { S.caseDone = true; S.v.engine.ready = true; S.v.engine.strength = 100; paintLeads(); hud(); toast('CASE COMPLETE'); say('Every lead holds — the case is complete! Drive to <b>Council Tower</b> (white beacon) to deliver it.', 'The bid goes to the team for review and sending.'); } }); }
  function arriveTower() {
    var E = S.v.engine, L = leads(), ready = E.ready || L.every(function (x) { return x.ok; });
    var m = modal('<div class="k">Council Tower</div><h2>🏛️ ' + (ready ? 'CASE CLOSED' : 'NOT YET, AGENT') + '</h2><div class="npc"><div class="av">🏛️</div><div class="q">' + (ready ? '“Every lead holds. The Council has your crew\'s answers — the TerraFormer team will polish them into a real bid and send it. If the Council says yes, all of Terra Prime earns a 🌟 boon.”' : '“Your case is ' + E.strength + '% strong. Bring stronger answers to: ' + L.filter(function (x) { return !x.ok; }).map(function (x) { return x.p.icon + ' ' + esc(x.p.name); }).join(', ') + '.”') + '</div></div>'
      + '<div style="text-align:right"><button class="b m" id="tmc-tc">' + (ready ? '◢ DELIVERED' : 'BACK TO THE STREETS') + '</button></div>');
    $('#tmc-tc', m).onclick = function () { closeModal(); S.cool = performance.now(); if (ready) towerClosed(false); };
  }
  function towerClosed(fromServer) { toast('CASE CLOSED'); S.v = null; S.qid = null; S.caseDone = false; layout(); hud(); say('Case closed, agent. ' + (fromServer ? 'The crew finished this one — ' : '') + 'The team takes it from here. Pick your next mission at the <b>City Lab</b>.', 'Won bids earn every player a 🌟 World Boon.'); api().get('/quests' + (uid() ? '?userId=' + encodeURIComponent(uid()) : '')).then(function (r) { if (S) S.missions = r; }).catch(function () {}); }

  /* ═════════ 👥 multiplayer: one room per project / quest — see your crew's cars, chat, bubbles over cars ═════════ */
  function roomOf() { return S.pm ? 'pj-' + S.pm.id : S.qid ? 'q-' + String(S.qid).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) : 'lobby'; }
  function myName() { var p = w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); return String((p && (p.displayName || p.username)) || 'Agent').slice(0, 18); }
  function colOf(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return [0x00f0ff, 0xff3df2, 0xffc23a, 0x7cff6a, 0x9a7aff, 0xff7a3a, 0x3dffb0][Math.abs(h) % 7]; }
  function mpLeave() { var M = S && S.mp; if (!M) return; try { if (M.chan) { M.chan.send({ type: 'broadcast', event: 'pos', payload: { id: uid(), bye: 1 } }); M.chan.unsubscribe(); } } catch (_) {} if (M.poll) clearInterval(M.poll); if (S.gl) Object.keys(M.others).forEach(function (k) { S.gl.scene.remove(M.others[k].g); }); S.mp = null; }
  function mpRoom() { if (!S || !S.gl) return; var room = roomOf(); if (S.mp && S.mp.room === room) return; mpLeave();
    var M = S.mp = { room: room, others: {}, last: '', seen: {} }, sb = w.__cfgSupabase; chatHead();
    var ll = $('#tmc-chl', S.el); if (ll) ll.innerHTML = '<div style="color:#8fb8c8">' + (room === 'lobby' ? 'You are in the city lobby. Pick a mission to join its crew.' : 'You joined the crew of this ' + (S.pm ? 'project' : 'mission') + '. Agents on it see you and can talk.') + '</div>';
    if (sb && sb.channel && uid()) { try { var ch = M.chan = sb.channel('tm-city:' + room, { config: { broadcast: { self: false } } });
        ch.on('broadcast', { event: 'pos' }, function (m) { var q = m && m.payload; if (!S || S.mp !== M || !q || !q.id || q.id === uid()) return; mpPos(q); });
        ch.on('broadcast', { event: 'chat' }, function () { if (S && S.mp === M) chatFetch(); });
        ch.subscribe(function (st) { if (st === 'SUBSCRIBED') mpSend(true); }); } catch (_) {} }
    chatFetch(); M.poll = setInterval(function () { if (S && S.mp === M && !$('.modal', S.el)) chatFetch(); }, 6000); }
  function mpPos(q) { var M = S.mp, o = M.others[q.id]; if (q.bye) { if (o) { S.gl.scene.remove(o.g); delete M.others[q.id]; chatHead(); } return; }
    if (!o) { o = M.others[q.id] = { g: S.gl.otherCar(String(q.n || 'Agent'), colOf(q.id)), x: +q.x || 0, z: +q.z || 0, yaw: +q.yaw || 0, name: String(q.n || 'Agent').slice(0, 18) }; o.g.position.set(o.x, 1.1, o.z); chatHead(); toast('👥 ' + esc(o.name) + ' JOINED'); }
    o.x = +q.x || 0; o.z = +q.z || 0; o.yaw = +q.yaw || 0; o.seen = Date.now(); }
  function mpSend(force) { var M = S && S.mp; if (!M || !M.chan) return; var now = Date.now(), moved = !M.lp || Math.hypot(S.pos.x - M.lp.x, S.pos.z - M.lp.z) > 0.3 || Math.abs(S.yaw - M.lp.yaw) > 0.08;
    if (!force && now - (M.ls || 0) < (moved ? 300 : 3000)) return; M.ls = now; M.lp = { x: S.pos.x, z: S.pos.z, yaw: S.yaw };
    try { M.chan.send({ type: 'broadcast', event: 'pos', payload: { id: uid(), n: myName(), x: Math.round(S.pos.x * 10) / 10, z: Math.round(S.pos.z * 10) / 10, yaw: Math.round(S.yaw * 100) / 100 } }); } catch (_) {} }
  function mpFrame(dt) { var M = S.mp; if (!M) return; mpSend(false); var now = Date.now(), k = 1 - Math.pow(0.001, dt);
    Object.keys(M.others).forEach(function (id) { var o = M.others[id], g = o.g; if (now - (o.seen || now) > 30000) { S.gl.scene.remove(g); delete M.others[id]; chatHead(); return; } g.visible = now - (o.seen || now) < 15000;
      g.position.x += (o.x - g.position.x) * k; g.position.z += (o.z - g.position.z) * k; g.position.y = 1.1 + Math.sin(now / 400 + id.length) * 0.12; var dy = o.yaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); g.rotation.y += dy * k;
      if (g.userData.bub && now > g.userData.bubUntil) { g.remove(g.userData.bub); g.userData.bub = null; } });
    var my = S.gl.car; if (my && my.userData.bub && now > my.userData.bubUntil) { my.remove(my.userData.bub); my.userData.bub = null; } }
  function chatHead() { var h = S && $('#tmc-chh', S.el); if (!h || !S.mp) return; var n = Object.keys(S.mp.others).length; h.textContent = '💬 CREW CHAT · ' + (S.mp.room === 'lobby' ? 'LOBBY' : S.pm ? 'THIS PROJECT' : 'THIS MISSION') + (n ? ' · ' + (n + 1) + ' HERE' : ''); }
  function chatShow(m) { var M = S.mp; if (!M || M.seen[m.id]) return; M.seen[m.id] = 1; var ll = $('#tmc-chl', S.el); if (ll) { var dv = d.createElement('div'); dv.innerHTML = '<b>' + esc(m.name) + ':</b> ' + esc(m.text); ll.appendChild(dv); while (ll.children.length > 30) ll.removeChild(ll.firstChild); ll.scrollTop = ll.scrollHeight; }
    var g = m.uid === uid() ? S.gl.car : M.others[m.uid] && M.others[m.uid].g; if (g && Date.now() - Date.parse(m.at) < 60000) S.gl.bubble(g, m.text); }
  function chatFetch() { var M = S && S.mp; if (!M) return; api().get('/city/chat?room=' + encodeURIComponent(M.room) + (M.last ? '&since=' + encodeURIComponent(M.last) : '')).then(function (r) { if (!S || S.mp !== M || !r || !r.messages) return; r.messages.forEach(function (m) { chatShow(m); if (m.at > M.last) M.last = m.at; }); }).catch(function () {}); }
  function chatSend(text) { var M = S.mp; if (!M) return; api().post('/city/chat', { userId: uid(), room: M.room, text: text }).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'Not sent'); chatShow(r.message); if (r.message.at > M.last) M.last = r.message.at; }).catch(function (e) { toast('⚠️ ' + esc(e.message)); }); }

  /* ═════════ 📺 the Big Screen + 🧪 Test Bay — players test the live page, log changes, and lend their AI ═════════ */
  /* 🤖 the Agent Dock: players' own AI agents work here for ARAYA Energy */
  function openDock() { var go = function () { w.TMAgents && w.TMAgents.open('home'); }; if (w.TMAgents) return go(); var sc = d.createElement('script'); sc.src = './tm-agents.js?v=' + (w.CFG_BUILD || Date.now()); sc.onload = go; d.head.appendChild(sc); }
  function screenP() { return (S && (S.pm || S.feat)) || null; }
  function loadFeatured() { if (!S) return; api().get('/projects/featured' + (uid() ? '?userId=' + encodeURIComponent(uid()) : '')).then(function (r) { if (!S || !r || !r.ok) return; S.feat = r.project; paintScreen(); }).catch(function () {}); }
  /* the screen's picture: the probe's screenshot of the page + the live status, drawn on a canvas */
  function paintScreen() {
    if (!S || !S.gl || !S.gl.scr) return; var P = screenP(), cv = S.gl.scr.cv, x = cv.getContext('2d'), W = cv.width, H = cv.height;
    if (P && S.scrId !== P.id) { S.scrId = P.id; S.scrImg = null; api().get('/projects/shot?id=' + encodeURIComponent(P.id)).then(function (r) { if (!S || S.scrId !== P.id || !r || !r.data) return; var im = new Image(); im.onload = function () { if (S && S.scrId === P.id) { S.scrImg = im; paintScreen(); } }; im.src = r.data; }).catch(function () {}); }
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a0620'); g.addColorStop(1, '#02030a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (S.scrImg) { x.globalAlpha = 0.92; x.drawImage(S.scrImg, 0, 64, W, H - 128); x.globalAlpha = 1; }
    else { x.strokeStyle = 'rgba(0,240,255,.15)'; for (var gy = 64; gy < H - 64; gy += 24) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); } x.font = '120px "Segoe UI Emoji",sans-serif'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText(P ? '🛠️' : '📡', W / 2, H / 2 + 40); }
    x.fillStyle = 'rgba(4,2,14,.88)'; x.fillRect(0, 0, W, 64); x.fillRect(0, H - 64, W, 64); x.textAlign = 'left'; x.textBaseline = 'middle';
    x.font = '800 22px "Segoe UI",sans-serif'; x.fillStyle = '#ffa040'; x.fillText('◢ NOW TESTING', 18, 32); x.font = '800 28px "Segoe UI",sans-serif'; x.fillStyle = '#fff'; x.fillText(P ? String(P.title).slice(0, 44) : 'Waiting for a project…', 210, 32);
    if (P) { x.font = '600 20px "Segoe UI",sans-serif'; x.fillStyle = P.broken ? '#ff8a8a' : '#9dffc8'; var reqN = (P.requests || []).filter(function (r) { return r.status === 'new' || r.status === 'in-progress'; }).length;
      x.fillText(P.progress + '% restored · ' + (P.leads ? P.leads.length + ' checks · ' : '') + (P.broken || 0) + ' broken · ' + reqN + ' open requests', 18, H - 32); x.textAlign = 'right'; x.fillStyle = '#8fe9ff'; x.fillText('drive into the ring ▸ TEST BAY', W - 18, H - 32); }
    S.gl.scr.tex.needsUpdate = true;
  }
  /* the live page in 3D: an interactive iframe placed exactly on the screen with CSS 3D transforms, shown when you are out on the south edge facing it */
  function css3d(cam) {
    var L = $('#tmc-c3d', S.el), P = screenP(); if (!L || !S.gl.scr) return; var near = SCREENS.slice().sort(function (a, b) { return Math.hypot(S.pos.x - a.pos.x, S.pos.z - a.pos.z) - Math.hypot(S.pos.x - b.pos.x, S.pos.z - b.pos.z); })[0], sc = { obj: near.obj };
    var dx = near.pos.x - cam.position.x, dz = near.pos.z - cam.position.z, dist = Math.hypot(S.pos.x - near.pos.x, S.pos.z - near.pos.z), fwd = new S.gl.T.Vector3(), outside = -(S.pos.x * Math.sin(near.rot) + S.pos.z * Math.cos(near.rot)) > -OFF - 6; cam.getWorldDirection(fwd);
    var show = !!(P && P.url && dist < 150 && outside && (fwd.x * dx + fwd.z * dz) / (Math.hypot(dx, dz) || 1) > 0.35 && !$('.modal', S.el));
    var bar = $('#tmc-szbar', S.el); if (bar) { bar.style.display = show ? 'block' : 'none'; $$('[data-bsz]', bar).forEach(function (b) { b.classList.toggle('m', b.getAttribute('data-bsz') === (S.devSize || 'laptop')); }); }
    if (!show) { if (L.style.display !== 'none') L.style.display = 'none'; return; }
    var fr = $('iframe', L); if (!fr) { fr = d.createElement('iframe'); fr.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-pointer-lock'); fr.setAttribute('allow', 'fullscreen; xr-spatial-tracking'); fr.title = 'Live project on the Big Screen'; $('.cm', L).appendChild(fr); }
    if (fr.getAttribute('data-src') !== P.url) { fr.setAttribute('data-src', P.url); fr.src = P.url; }
    L.style.display = 'block'; fr.style.pointerEvents = dist < 75 ? 'auto' : 'none';
    var Z = SIZES[S.devSize || 'laptop'] || SIZES.laptop, wpx = Z.w, hpx = Z.h; if (fr._sz !== wpx + 'x' + hpx) { fr._sz = wpx + 'x' + hpx; fr.style.width = wpx + 'px'; fr.style.height = hpx + 'px'; var k2 = Math.min(SCR_POS.w / wpx, SCR_POS.w * 9 / 16 / hpx); near.obj.scale.setScalar(k2); near.obj.updateMatrixWorld(true); SCREENS.forEach(function (x) { x.obj.scale.setScalar(k2); x.obj.updateMatrixWorld(true); }); }
    var W2 = L.clientWidth / 2, H2 = L.clientHeight / 2, fov = cam.projectionMatrix.elements[5] * H2, e = cam.matrixWorldInverse.elements, o = sc.obj.matrixWorld.elements, ep = function (v) { return Math.abs(v) < 1e-10 ? 0 : v; };
    L.style.perspective = fov + 'px';
    $('.cm', L).style.transform = 'translateZ(' + fov + 'px) matrix3d(' + [e[0], -e[1], e[2], e[3], e[4], -e[5], e[6], e[7], e[8], -e[9], e[10], e[11], e[12], -e[13], e[14], e[15]].map(ep).join(',') + ') translate(' + W2 + 'px,' + H2 + 'px)';
    fr.style.transform = 'translate(-50%,-50%) matrix3d(' + [o[0], o[1], o[2], o[3], -o[4], -o[5], -o[6], -o[7], o[8], o[9], o[10], o[11], o[12], o[13], o[14], o[15]].map(ep).join(',') + ')';
  }
  /* the prompt a player can hand to ANY AI (their key, or a local model) */
  function fixPrompt(P) {
    var bad = (P.leads || []).filter(function (l) { return l.state === 'broken' || l.probe === 'fail'; }), reqs = (P.requests || []).filter(function (r) { return r.kind === 'change' && r.status !== 'fixed'; }).slice(0, 6);
    return 'You are helping volunteers fix a small open-source web page.\n\nProject: ' + P.title + '\nLive page: ' + P.url + '\nSource file: ' + (P.path || '?') + ' in the GitHub repo barbrickdesign/barbrickdesign.github.io'
      + (P.desc ? '\nWhat it is: ' + P.desc : '')
      + '\n\nWhat testers and the automated probe found:' + (bad.length ? bad.map(function (l) { return '\n- ' + (l.state === 'broken' ? 'BROKEN' : 'probe failed') + ': ' + l.label + (l.probeDetail ? ' (' + l.probeDetail + ')' : '') + (l.notes || []).filter(function (n) { return n.v === 'broken'; }).map(function (n) { return ' — tester: "' + n.note + '"'; }).join(''); }).join('') : '\n- nothing confirmed broken yet')
      + ((P.probeErrors || []).length ? '\nConsole errors seen by the probe:' + P.probeErrors.map(function (x) { return '\n- ' + String(x && (x.msg || x.text) || x).slice(0, 200); }).join('') : '')
      + (reqs.length ? '\n\nChange requests from players:' + reqs.map(function (r) { return '\n- ' + r.text.slice(0, 240); }).join('') : '')
      + '\n\nTask: list the 3 most important fixes. For each one give (1) what is wrong, (2) the likely cause, and (3) the exact change — a short code snippet or a precise step. Under 400 words. If you cannot open the page, say what you would check first. Do not invent features.';
  }
  function testBay() {
    var P0 = screenP(); if (!P0) { var m0 = modal('<div class="k">Big Screen</div><h2>📺 NO PROJECT ON SCREEN</h2><div class="q">The archive is quiet right now. Pick one at the <b>Project Labs</b>.</div><div style="text-align:right"><button class="b m" id="tmc-tc">OK</button></div>'); $('#tmc-tc', m0).onclick = closeModal; return; }
    var m = modal('<div style="padding:30px;text-align:center">📡 Tuning the Big Screen…</div>'); $('.box', m).classList.add('wide');
    pmGet(P0.id).then(function (P) { if (!S || !$('.modal', S.el)) return; if (S.pm && S.pm.id === P.id) S.pm = P; else S.feat = P; paintScreen(); bayRender(m, P); }).catch(function (e) { $('.box', m).innerHTML = '<div class="msg b">' + esc(e.message) + '</div><div style="text-align:right"><button class="b" id="tmc-tc">CLOSE</button></div>'; $('#tmc-tc', m).onclick = closeModal; });
  }
  function bayRender(m, P) {
    S.btab = S.btab || 'log'; var box = $('.box', m), open = (P.requests || []).filter(function (r) { return r.status === 'new' || r.status === 'in-progress'; }).length;
    box.innerHTML = '<div class="k">Big Screen · Test Bay' + (S.pm && S.pm.id === P.id ? ' · your mission' : ' · featured project') + '</div><h2 style="margin:4px 0">📺 ' + esc(P.title) + '</h2>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:12.5px;margin-bottom:8px"><span style="color:#9dffc8">' + P.progress + '% restored</span><span style="color:' + (P.broken ? '#ff8a8a' : '#8fb8c8') + '">' + (P.broken || 0) + ' broken</span><span style="color:#ffd27a">' + open + ' open requests</span><span style="flex:1"></span>'
      + '<button class="b" id="tmc-rl" title="Reload the page">↻ RELOAD</button>' + (!(S.pm && S.pm.id === P.id) ? '<button class="b m" id="tmc-tk">▶ TAKE THIS MISSION</button>' : '<button class="b" id="tmc-nx2">⏭ ANOTHER PROJECT</button>') + '</div>'
      + (P.repair ? '<div class="crew" style="margin:0 0 6px">🤖 <b>Repair Crew:</b> ' + esc(P.repair.label) + (P.repair.diagnosis ? ' — “' + esc(P.repair.diagnosis) + '”' : '') + (P.repair.edits ? ' · ' + P.repair.edits + ' code edit(s)' : '') + (P.repair.pr ? ' · <a href="' + esc(P.repair.pr) + '" target="_blank" rel="noopener" style="color:#8fe9ff">review on GitHub ↗</a>' : '') + '</div>' : '')
      + '<div id="tmc-emu-in"></div>'
      + '<div style="font-size:11.5px;color:#8fb8c8;margin-top:4px">Use the page right here — press its buttons, try its forms. Then tell the repair crews (and their AI fixers) exactly what should change.</div>'
      + '<div class="tb-tabs">' + [['log', '📝 LOG A CHANGE'], ['mine', '🤖 MY AI (API KEY)'], ['local', '💻 MY LOCAL AI'], ['reqs', '📋 REQUESTS (' + (P.requests || []).length + ')']].map(function (t) { return '<button class="b' + (S.btab === t[0] ? ' on' : '') + '" data-bt="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="tmc-tbp"></div>'
      + '<div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="b" id="tmc-lv">LEAVE THE BAY</button></div>';
    $('#tmc-lv', m).onclick = function () { closeModal(); S.cool = performance.now(); }; $('#tmc-rl', m).onclick = function () { var f = $('#tmc-fr', m); if (f) f.src = P.url; }; emuMount($('#tmc-emu-in', m), P, { layout: true, size: S.devSize || 'laptop', compact: true });
    var tk = $('#tmc-tk', m); if (tk) tk.onclick = function () { pickProject(P.id); }; var nx2 = $('#tmc-nx2', m); if (nx2) nx2.onclick = nextProject;
    $$('[data-bt]', m).forEach(function (b) { b.onclick = function () { S.btab = b.getAttribute('data-bt'); $$('[data-bt]', m).forEach(function (y) { y.classList.toggle('on', y === b); }); bayPane(m, P); }; });
    bayPane(m, P);
  }
  function bayPost(m, P, body, btn, done) {
    btn.disabled = true; var t0 = btn.textContent; btn.textContent = 'SENDING…';
    return api().post('/projects/log', Object.assign({ userId: uid(), id: P.id }, body)).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || 'Could not log it');
      if (S.pm && S.pm.id === P.id) S.pm = r.mission; else S.feat = r.mission; paintScreen(); toast('+' + r.points + ' ⭐ LOGGED'); S.btab = 'reqs'; bayRender(m, r.mission); if (done) done(r); })
      .catch(function (e) { btn.disabled = false; btn.textContent = t0; var o = $('#tmc-bres', m); if (o) o.innerHTML = '<div class="msg b">' + esc(e.message) + '</div>'; });
  }
  function bayPane(m, P) {
    var el = $('#tmc-tbp', m), tab = S.btab, checks = '<option value="">General (the whole page)</option>' + (P.leads || []).map(function (l) { return '<option value="' + esc(l.id) + '">' + esc((l.icon || '') + ' ' + l.label) + (l.state === 'broken' ? ' — ❌ broken' : '') + '</option>'; }).join('');
    if (tab === 'log') { el.innerHTML = '<label style="font-size:12.5px;color:#8fe9ff">Which part?<br><select id="tmc-lk">' + checks + '</select></label><label style="font-size:12.5px;color:#8fe9ff;display:block;margin-top:6px">What exactly should change? <span style="color:#9dffc8">(what you did → what happened → what should happen)</span><textarea id="tmc-lt" maxlength="1200" placeholder="e.g. On a phone, the Start button is hidden under the header. It should sit below the title and be at least 44px tall."></textarea></label><div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px"><span style="font-size:11.5px;color:#8fb8c8">+2 ⭐ now · +3 ⭐ more when the fix lands. Requests go to the repair crews and AI fixers.</span><button class="b m" id="tmc-ls">◢ LOG IT</button></div><div id="tmc-bres"></div>';
      $('#tmc-ls', m).onclick = function () { bayPost(m, P, { kind: 'change', lead: $('#tmc-lk', m).value || null, text: $('#tmc-lt', m).value.trim() }, this); }; return; }
    if (tab === 'local') { el.innerHTML = '<div style="font-size:12.5px;color:#8fb8c8">Run this prompt on <b>your own AI</b> (Ollama, LM Studio, a chat app — anything). Paste back what it answered: the crews use it as a lead, and you lend your computing power to every project.</div><div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px"><b style="font-size:12px;color:#8fe9ff">1 · The prompt</b><button class="b" id="tmc-cp">📋 COPY</button></div><textarea id="tmc-pr" readonly style="min-height:150px">' + esc(fixPrompt(P)) + '</textarea>'
        + '<b style="font-size:12px;color:#8fe9ff;display:block;margin-top:8px">2 · What your AI answered</b><textarea id="tmc-ar2" maxlength="4000" placeholder="Paste the answer here…"></textarea><div style="display:flex;gap:8px;align-items:center;margin-top:6px"><input id="tmc-md" maxlength="60" placeholder="Model (optional, e.g. llama3.1:8b)" style="flex:1;margin:0"><button class="b m" id="tmc-as">◢ REPORT BACK (+3 ⭐)</button></div><div style="font-size:11px;color:#7a8a98;margin-top:4px">Answers are labeled “AI answer” and reviewed by people before anything changes. Never paste passwords or personal data.</div><div id="tmc-bres"></div>';
      $('#tmc-cp', m).onclick = function () { var ta = $('#tmc-pr', m), b = this; var ok = function () { b.textContent = '✅ COPIED'; setTimeout(function () { b.textContent = '📋 COPY'; }, 1500); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(ok, function () { ta.select(); d.execCommand('copy'); ok(); }); else { ta.select(); d.execCommand('copy'); ok(); } };
      $('#tmc-as', m).onclick = function () { bayPost(m, P, { kind: 'ai-local', text: $('#tmc-ar2', m).value.trim(), model: $('#tmc-md', m).value.trim() || null }, this); }; return; }
    if (tab === 'reqs') { var R0 = P.requests || []; el.innerHTML = R0.length ? R0.map(function (r) { return '<div class="rq"><span class="st ' + esc(r.status) + '">' + ({ 'new': '🆕 new', 'in-progress': '🔧 in progress', fixed: '✅ fixed', wontfix: '— won\'t fix' }[r.status] || esc(r.status)) + '</span><b>' + (r.kind === 'change' ? '📝' : '🤖') + ' ' + esc(r.who || 'Agent') + '</b> <span style="color:#7a8a98">· ' + esc(r.label) + (r.model ? ' · ' + esc(r.model) : '') + ' · ' + esc(String(r.at).slice(0, 16).replace('T', ' ')) + '</span><div style="margin-top:3px;white-space:pre-wrap;max-height:120px;overflow:auto">' + esc(r.text) + '</div>' + (r.note ? '<div style="color:#9dffc8;margin-top:3px">🛠️ ' + esc(r.note) + '</div>' : '') + '</div>'; }).join('') + '<div style="font-size:11px;color:#7a8a98">Showing the latest 10. Fixes land through review — the probe re-tests and the screen updates live.</div>' : '<div class="g" style="padding:12px">No requests yet — be the first to log what should change.</div>'; return; }
    /* 🤖 the player's own AI key (stays in this browser; requests go straight to the provider) */
    el.innerHTML = '<div style="padding:10px">Loading your AI…</div>';
    loadAI().then(function (AI) { if (S.btab !== 'mine' || !$('#tmc-tbp', m)) return; var c = AI.get();
      if (!AI.configured()) { el.innerHTML = '<div style="font-size:12.5px;color:#8fb8c8">Bring your own AI key. It <b>stays in this browser</b> — requests go straight from you to the provider; TerraFormer never sees or stores it.</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px"><label style="font-size:12px;color:#8fe9ff">Provider<br><select id="tmc-ap">' + Object.keys(AI.PROVIDERS).map(function (k) { return '<option value="' + k + '">' + esc(AI.PROVIDERS[k].name) + '</option>'; }).join('') + '</select></label><label style="font-size:12px;color:#8fe9ff">Model<input id="tmc-am"></label></div><label style="font-size:12px;color:#8fe9ff;display:block;margin-top:6px">API key<input id="tmc-ak" type="password" autocomplete="off"></label><label style="font-size:12px;color:#8fb8c8;display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="tmc-ar3" style="width:auto;margin:0"> remember on this device</label><div style="text-align:right;margin-top:6px"><button class="b m" id="tmc-ac">◢ CONNECT MY AI</button></div><div id="tmc-bres"></div>';
        var pv = $('#tmc-ap', m), sync = function () { var q = AI.PROVIDERS[pv.value]; $('#tmc-am', m).value = q.model; $('#tmc-ak', m).placeholder = q.keyHint; }; pv.onchange = sync; sync();
        $('#tmc-ac', m).onclick = function () { try { AI.set({ provider: pv.value, key: $('#tmc-ak', m).value.trim(), model: $('#tmc-am', m).value.trim() }, $('#tmc-ar3', m).checked); bayPane(m, P); } catch (e) { $('#tmc-bres', m).innerHTML = '<div class="msg b">' + esc(e.message) + '</div>'; } }; return; }
      el.innerHTML = '<div style="font-size:12.5px;color:#8fb8c8">🔑 ' + esc((AI.PROVIDERS[c.provider] || {}).name || c.provider) + ' · <b>' + esc(c.model) + '</b> · ' + esc(c.masked) + ' <button class="b" id="tmc-ax" style="padding:2px 8px;font-size:11px">CHANGE</button></div><textarea id="tmc-pr" style="min-height:130px">' + esc(fixPrompt(P)) + '</textarea><div style="text-align:right;margin-top:6px"><button class="b m" id="tmc-aa">🤖 ASK MY AI</button></div><div id="tmc-aout"></div><div id="tmc-bres"></div>';
      $('#tmc-ax', m).onclick = function () { AI.clear(); bayPane(m, P); };
      $('#tmc-aa', m).onclick = function () { var b = this; b.disabled = true; b.textContent = '🤖 THINKING…'; var out = $('#tmc-aout', m);
        AI.ask('You are a senior web developer helping volunteers fix small static web pages. Be concrete, brief and honest — never invent facts about the page.', [{ role: 'user', content: $('#tmc-pr', m).value.slice(0, 6000) }], { maxTokens: 900 })
          .then(function (t) { t = String(t || '').trim(); out.innerHTML = '<b style="font-size:12px;color:#8fe9ff;display:block;margin-top:8px">Your AI answered — edit if needed, then send it to the crews:</b><textarea id="tmc-ar2" maxlength="4000" style="min-height:150px">' + esc(t.slice(0, 4000)) + '</textarea><div style="text-align:right;margin-top:6px"><button class="b m" id="tmc-as">◢ SEND TO THE FIX FEED (+3 ⭐)</button></div>';
            $('#tmc-as', m).onclick = function () { bayPost(m, P, { kind: 'ai-key', text: $('#tmc-ar2', m).value.trim(), model: c.model }, this); }; })
          .catch(function (e) { out.innerHTML = '<div class="msg b">' + esc(e.message) + '</div>'; }).then(function () { b.disabled = false; b.textContent = '🤖 ASK MY AI'; }); }; })
      .catch(function () { el.innerHTML = '<div class="msg b">Could not load the AI helper — check your connection.</div>'; });
  }
  function loadAI() { return w.TMAI ? Promise.resolve(w.TMAI) : new Promise(function (ok, no) { var sc = d.createElement('script'); sc.src = './tm-ai.js?v=' + (w.CFG_BUILD || Date.now()); sc.onload = function () { w.TMAI ? ok(w.TMAI) : no(new Error('no TMAI')); }; sc.onerror = no; d.head.appendChild(sc); }); }

  /* ═════════ the 3D city ═════════ */
  var N = 8, BLK = 46, ROAD = 16, CELL = BLK + ROAD, OFF = -(N * CELL) / 2;
  var SCR_RING = { x: 0, z: -OFF + 20 }, SCR_POS = { x: 0, z: -OFF + 74, y: 21, w: 72 };
  /* 📺 a Big Screen on every side of the city — rendered only when you are near one */
  var SCREENS = [{ id: null, side: 'south', pos: { x: 0, z: -OFF + 74 }, ring: { x: 0, z: -OFF + 20 }, rot: Math.PI }, { id: 'screen-n', side: 'north', pos: { x: 0, z: OFF - 74 }, ring: { x: 0, z: OFF - 20 }, rot: 0 }, { id: 'screen-e', side: 'east', pos: { x: -OFF + 74, z: 0 }, ring: { x: -OFF + 20, z: 0 }, rot: -Math.PI / 2 }, { id: 'screen-w', side: 'west', pos: { x: OFF - 74, z: 0 }, ring: { x: OFF - 20, z: 0 }, rot: Math.PI / 2 }];   /* 📺 the Big Screen stands just past the south edge, facing the city */
  function cc(i) { return OFF + i * CELL + ROAD + BLK / 2; }
  function rc(i) { return OFF + i * CELL + ROAD / 2; }
  function build3d(T) {
    var cv = $('canvas.gl', S.el), R = new T.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }), pr = Math.min(w.devicePixelRatio || 1, 1.5); R.setPixelRatio(pr); R.setSize(w.innerWidth, w.innerHeight, false);
    var scene = new T.Scene(); scene.background = new T.Color(0x04020a); scene.fog = new T.FogExp2(0x120626, 0.0105);
    var cam = new T.PerspectiveCamera(62, w.innerWidth / w.innerHeight, 0.1, 900);
    scene.add(new T.HemisphereLight(0x3a2a7a, 0x080410, 0.6)); var moon = new T.DirectionalLight(0x8aa0ff, 0.35); moon.position.set(-60, 120, 40); scene.add(moon);
    var sRGB = function (t) { t.encoding = T.sRGBEncoding; return t; };
    /* facades: dark glass with lit windows */
    function winTex(seed, hue) { var c = d.createElement('canvas'); c.width = 128; c.height = 256; var x = c.getContext('2d'); x.fillStyle = '#05060c'; x.fillRect(0, 0, 128, 256); var s = seed, r = function () { s = (s * 9301 + 49297) % 233280; return s / 233280; };
      for (var row = 0; row < 32; row++) for (var k = 0; k < 8; k++) { if (r() > 0.38) continue; var h = r() < 0.7 ? hue : (hue + 180) % 360; x.fillStyle = 'hsl(' + h + ',' + (60 + r() * 40) + '%,' + (45 + r() * 35) + '%)'; x.globalAlpha = 0.45 + r() * 0.55; x.fillRect(k * 16 + 3, row * 8 + 2, 10, 4); }
      var t = sRGB(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }
    var WT = [winTex(7, 190), winTex(13, 300), winTex(29, 40), winTex(41, 170)];
    function signTex(text, col, wd) { var c = d.createElement('canvas'); c.width = wd || 512; c.height = 128; var x = c.getContext('2d'); x.font = '900 70px "Segoe UI",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = col; x.shadowBlur = 22; x.fillStyle = col; x.fillText(text, c.width / 2, 66); x.shadowBlur = 0; x.globalAlpha = 0.6; x.fillStyle = '#fff'; x.fillText(text, c.width / 2, 66); return sRGB(new T.CanvasTexture(c)); }
    var SIGNS = [['TERRA//ORE', '#00f0ff'], ['GEMWORKS', '#ff3df2'], ['NEON PICK', '#ffc23a'], ['ARAYA ⚡', '#7cff6a'], ['DEEP VEIN', '#ff5a3a'], ['CRYSTAL 24H', '#9a7aff'], ['ASSAY LAB', '#00f0ff'], ['LODE·NET', '#ff3df2'], ['CIPHER', '#7cff6a']];
    var NEON = [0x00f0ff, 0xff3df2, 0xffc23a, 0x7cff6a, 0x9a7aff], seed = 11, rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    var solids = [], city = new T.Group(); scene.add(city);
    var plazaM = new T.MeshStandardMaterial({ color: 0x14121e, roughness: 0.6, metalness: 0.4 });
    for (var i = 0; i < N; i++) for (var j = 0; j < N; j++) {
      var cx = cc(i), cz = cc(j), special = (i === HQ[0] && j === HQ[1]) || (i === TOWER[0] && j === TOWER[1]);
      var pl = new T.Mesh(new T.BoxGeometry(BLK, 0.4, BLK), plazaM); pl.position.set(cx, 0.2, cz); city.add(pl);
      var edge = new T.Mesh(new T.BoxGeometry(BLK + 0.6, 0.12, BLK + 0.6), new T.MeshBasicMaterial({ color: NEON[(i + j) % 5] })); edge.position.set(cx, 0.06, cz); city.add(edge);
      var spots = special ? [[0, 0]] : [[-11, -11], [11, -11], [-11, 11], [11, 11]];
      spots.forEach(function (p, k) {
        if (!special && rnd() < 0.15) return; var tower = i === TOWER[0] && j === TOWER[1], hq = i === HQ[0] && j === HQ[1];
        var wd = tower ? 26 : hq ? 30 : 13 + rnd() * 6, h = tower ? 230 : hq ? 34 : 24 + Math.pow(rnd(), 1.6) * 150, tex = WT[(i * 7 + j + k) % 4].clone(); tex.needsUpdate = true; tex.repeat.set(wd / 6, h / 11);
        var mat = new T.MeshStandardMaterial({ color: 0x0c0e18, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.2, roughness: 0.35, metalness: 0.6 });
        var b = new T.Mesh(new T.BoxGeometry(wd, h, hq ? 22 : wd), mat); b.position.set(cx + p[0], h / 2 + 0.4, cz + p[1]); city.add(b); solids.push([b.position.x, b.position.z, wd / 2 + 1.2, (hq ? 22 : wd) / 2 + 1.2]);
        var nc = tower ? 0xffffff : hq ? 0x00f0ff : NEON[Math.floor(rnd() * 5)], nm = new T.MeshBasicMaterial({ color: nc });
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { if (!special && rnd() < 0.5) return; var s = new T.Mesh(new T.BoxGeometry(0.35, h, 0.35), nm); s.position.set(b.position.x + q[0] * wd / 2, h / 2 + 0.4, b.position.z + q[1] * (hq ? 11 : wd / 2)); city.add(s); });
        var cap = new T.Mesh(new T.BoxGeometry(wd + 0.6, 0.6, (hq ? 22 : wd) + 0.6), nm); cap.position.set(b.position.x, h + 0.7, b.position.z); city.add(cap);
        if (hq) { var sg0 = new T.Mesh(new T.PlaneGeometry(26, 6.5), new T.MeshBasicMaterial({ map: signTex('CITY LAB', '#00f0ff'), transparent: true, depthWrite: false })); sg0.position.set(b.position.x, h - 6, b.position.z + 11.3); city.add(sg0); }
        if (tower) { var sg1 = new T.Mesh(new T.PlaneGeometry(24, 6), new T.MeshBasicMaterial({ map: signTex('COUNCIL', '#ffffff'), transparent: true, depthWrite: false })); sg1.position.set(b.position.x, 40, b.position.z + 13.3); city.add(sg1); }
        if (!special && rnd() < 0.55) { var tt = SIGNS[Math.floor(rnd() * SIGNS.length)], sg = new T.Mesh(new T.PlaneGeometry(wd * 0.95, wd * 0.24), new T.MeshBasicMaterial({ map: signTex(tt[0], tt[1]), transparent: true, side: T.DoubleSide, depthWrite: false })), side = Math.floor(rnd() * 4), yy = 10 + rnd() * Math.min(60, h - 14);
          sg.position.set(b.position.x + [0, wd / 2 + 0.3, 0, -wd / 2 - 0.3][side], yy, b.position.z + [wd / 2 + 0.3, 0, -wd / 2 - 0.3, 0][side]); sg.rotation.y = [0, Math.PI / 2, Math.PI, -Math.PI / 2][side]; city.add(sg); }
        if (h > 120) { var bc = new T.Mesh(new T.SphereGeometry(0.9, 10, 8), new T.MeshBasicMaterial({ color: 0xff2a2a })); bc.position.set(b.position.x, h + 3, b.position.z); city.add(bc); }
      });
    }
    /* wet streets */
    var rt = (function () { var c = d.createElement('canvas'); c.width = c.height = 512; var x = c.getContext('2d'); x.fillStyle = '#0a0a10'; x.fillRect(0, 0, 512, 512); for (var k = 0; k < 9000; k++) { x.fillStyle = 'rgba(' + (120 + Math.random() * 60 | 0) + ',' + (120 + Math.random() * 60 | 0) + ',' + (140 + Math.random() * 60 | 0) + ',' + (Math.random() * 0.08).toFixed(3) + ')'; x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); } var t = sRGB(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(30, 30); return t; })();
    var rough = (function () { var c = d.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d'); x.fillStyle = '#7a7a7a'; x.fillRect(0, 0, 256, 256); for (var k = 0; k < 60; k++) { var px = Math.random() * 256, py = Math.random() * 256, r = 8 + Math.random() * 30, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, '#0a0a0a'); g.addColorStop(1, 'rgba(10,10,10,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); } var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(24, 24); return t; })();
    var ground = new T.Mesh(new T.PlaneGeometry(N * CELL + 200, N * CELL + 200), new T.MeshStandardMaterial({ color: 0x15151f, map: rt, roughness: 1, roughnessMap: rough, metalness: 0.85 })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    var laneM = new T.MeshBasicMaterial({ color: 0x6a5238 }), laneG = new T.PlaneGeometry(0.22, 3);
    for (var li = 0; li <= N; li++) for (var dd = OFF; dd < -OFF; dd += 9) { var a1 = new T.Mesh(laneG, laneM); a1.rotation.x = -Math.PI / 2; a1.position.set(rc(li), 0.03, dd); city.add(a1); var a2 = a1.clone(); a2.rotation.z = Math.PI / 2; a2.position.set(dd, 0.03, rc(li)); city.add(a2); }
    /* reflections of the neon city */
    var cubeRT = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType }), cubeCam = new T.CubeCamera(1, 600, cubeRT), pm = new T.PMREMGenerator(R); cubeCam.position.set(0, 6, 0); scene.add(cubeCam);
    /* rain */
    var RN = w.innerWidth < 760 ? 2200 : 4500, rg = new T.BufferGeometry(), rp = new Float32Array(RN * 6);
    for (var k2 = 0; k2 < RN; k2++) { var x0 = (Math.random() - 0.5) * 160, y0 = Math.random() * 70, z0 = (Math.random() - 0.5) * 160; rp.set([x0, y0, z0, x0 + 0.15, y0 - 1.4, z0], k2 * 6); }
    rg.setAttribute('position', new T.BufferAttribute(rp, 3)); var rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0.3 })); rain.frustumCulled = false; scene.add(rain);
    /* the agent's hover-car */
    var car = new T.Group(); scene.add(car);
    var paint = new T.MeshPhysicalMaterial({ color: 0x4a5068, metalness: 0.85, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x0a1020, emissiveIntensity: 0.4 }), glass = new T.MeshPhysicalMaterial({ color: 0x0a2030, metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.85, clearcoat: 1 });
    var sh = new T.Shape(); sh.moveTo(-2.4, -1.2); sh.lineTo(2.2, -1.0); sh.quadraticCurveTo(2.9, 0, 2.2, 1.0); sh.lineTo(-2.4, 1.2); sh.quadraticCurveTo(-2.9, 0, -2.4, -1.2);
    var body = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.55, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.22, bevelSegments: 4, curveSegments: 16 }), paint); body.rotation.x = -Math.PI / 2; body.position.y = 0.45; car.add(body);
    var cab = new T.Mesh(new T.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass); cab.scale.set(1.5, 0.62, 0.9); cab.position.set(-0.2, 1.2, 0); car.add(cab);
    var strip = function (x, z, wd, dp, c) { var m = new T.Mesh(new T.BoxGeometry(wd, 0.08, dp), new T.MeshBasicMaterial({ color: c })); m.position.set(x, 0.62, z); car.add(m); };
    strip(2.75, 0, 0.12, 1.7, 0xe8fbff); strip(-2.85, 0, 0.12, 2.0, 0xff1a4a); strip(0, 1.42, 4.2, 0.08, 0x00f0ff); strip(0, -1.42, 4.2, 0.08, 0x00f0ff);
    var glow = new T.PointLight(0xbfefff, 2.6, 12, 2); glow.position.y = -0.2; car.add(glow);   /* cool light bouncing off the fog */
    var keyL = new T.PointLight(0xffffff, 1.6, 16, 2); keyL.position.set(-3, 5, 2); car.add(keyL); var rimL = new T.PointLight(0xff3df2, 1.2, 12, 2); rimL.position.set(-4, 2, -3); car.add(rimL);
    /* ☁️ cold fog: soft smoke puffs pour out under the car, roll outward along the street and fade — it rides a cloud */
    var fogTex = (function () { var c = d.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d'); for (var k = 0; k < 14; k++) { var px = 34 + Math.random() * 60, py = 34 + Math.random() * 60, r = 18 + Math.random() * 30, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } return new T.CanvasTexture(c); })();
    var FOG = [], fogM = function () { return new T.SpriteMaterial({ map: fogTex, color: 0xdff6ff, transparent: true, opacity: 0, depthWrite: false }); };
    for (var fi = 0; fi < 90; fi++) { var sp = new T.Sprite(fogM()); sp.visible = false; scene.add(sp); FOG.push({ s: sp, life: 0 }); }
    var under = { material: { opacity: 0 } };
    var head = new T.SpotLight(0xe8fbff, 4, 70, 0.45, 0.6, 1.4); head.position.set(2.6, 0.8, 0); head.target.position.set(20, -2, 0); car.add(head); car.add(head.target);
    /* beacons */
    var beacons = new T.Group(); scene.add(beacons);
    function beacon(x, z, col, label) { var g = new T.Group(); g.position.set(x, 0, z);
      var pil = new T.Mesh(new T.CylinderGeometry(3.2, 3.2, 120, 32, 1, true), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); pil.position.y = 60; g.add(pil);
      var ring = new T.Mesh(new T.TorusGeometry(5.5, 0.22, 8, 64), new T.MeshBasicMaterial({ color: col })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; g.add(ring);
      var lab = new T.Sprite(new T.SpriteMaterial({ map: signTex(label, hex(col), 768), transparent: true, depthWrite: false })); lab.scale.set(30, 5, 1); lab.position.y = 16; g.add(lab);
      g.userData = { pil: pil, ring: ring, lab: lab }; beacons.add(g); return g; }
    /* 📺 the Big Screen: a giant display on the south edge showing the project being tested (live page up close, screenshot from afar) */
    var SW = SCR_POS.w, SH = SW * 9 / 16, frameM = new T.MeshStandardMaterial({ color: 0x0b0d16, metalness: 0.8, roughness: 0.35 }), trimM = new T.MeshBasicMaterial({ color: 0xffa040 });
    var scv = d.createElement('canvas'); scv.width = 1024; scv.height = 576; var stex = sRGB(new T.CanvasTexture(scv)); stex.anisotropy = 4;
    var faceM = new T.MeshBasicMaterial({ map: stex, color: 0xb8b8b8 }), titleM = new T.MeshBasicMaterial({ map: signTex('BIG SCREEN · TEST BAY', '#ffa040', 1024), transparent: true, depthWrite: false });
    SCREENS.forEach(function (sc0) { var scr = new T.Group(); scr.position.set(sc0.pos.x, 0, sc0.pos.z); scr.rotation.y = sc0.rot; scr.visible = false; scene.add(scr);
      var fr = new T.Mesh(new T.BoxGeometry(SW + 3, SH + 3, 1.6), frameM); fr.position.set(0, SCR_POS.y, -0.9); scr.add(fr);
      [[-SW / 3, 0], [SW / 3, 0]].forEach(function (q) { var leg = new T.Mesh(new T.BoxGeometry(2.4, SCR_POS.y - SH / 2, 2.4), frameM); leg.position.set(q[0], (SCR_POS.y - SH / 2) / 2, -1.2); scr.add(leg); });
      [[0, SH / 2 + 1.6, SW + 3.4, 0.35], [0, -SH / 2 - 1.6, SW + 3.4, 0.35]].forEach(function (q) { var tr = new T.Mesh(new T.BoxGeometry(q[2], q[3], 0.3), trimM); tr.position.set(q[0], SCR_POS.y + q[1], 0.05); scr.add(tr); });
      var face = new T.Mesh(new T.PlaneGeometry(SW, SH), faceM); face.position.set(0, SCR_POS.y, 0.02); scr.add(face);
      var stitle = new T.Mesh(new T.PlaneGeometry(40, 6), titleM); stitle.position.set(0, SCR_POS.y + SH / 2 + 5.5, 0.1); scr.add(stitle);
      var spot = new T.PointLight(0xffb070, 2.2, 90, 2); spot.position.set(0, 10, 24); scr.add(spot);
      var o = new T.Object3D(); o.position.set(sc0.pos.x + Math.sin(sc0.rot) * 0.12, SCR_POS.y, sc0.pos.z + Math.cos(sc0.rot) * 0.12); o.rotation.y = sc0.rot; o.scale.setScalar(SW / 1280); o.updateMatrixWorld(true);
      sc0.g = scr; sc0.obj = o; });
    var cssObj = SCREENS[0].obj;
    /* ✨ the guide trail: glowing orbs float along the streets from your car to the next place */
    var ORB_N = 70, orbG = new T.SphereGeometry(0.62, 12, 10), orbM = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }), orbs = new T.InstancedMesh(orbG, orbM, ORB_N), orbDummy = new T.Object3D();
    orbs.frustumCulled = false; orbs.count = 0; scene.add(orbs); var orbPath = [], orbLen = 0, orbAt = 0, orbCol = new T.Color();
    function nearRoad(v) { var i = Math.round((v - OFF - ROAD / 2) / CELL); i = Math.max(0, Math.min(N, i)); return rc(i); }
    function guidePath(tx, tz) { var px = S.pos.x, pz = S.pos.z, P0 = [[px, pz]], onV = Math.abs(px - nearRoad(px)) < Math.abs(pz - nearRoad(pz)), inCity = Math.abs(tx) < -OFF + 2 && Math.abs(tz) < -OFF + 2;
      if (!inCity) { var ex = nearRoad(Math.max(OFF, Math.min(-OFF, tx))), ez = nearRoad(Math.max(OFF, Math.min(-OFF, tz))); P0.push(onV ? [nearRoad(px), ez] : [ex, nearRoad(pz)]); P0.push([ex, ez]); P0.push([tx, tz]); return P0; }
      var tzr = nearRoad(tz), txr = nearRoad(tx), tOnH = Math.abs(tz - tzr) <= Math.abs(tx - txr);
      if (onV) { var vx = nearRoad(px); if (tOnH) { P0.push([vx, tzr]); } else { var hz = nearRoad(pz); P0.push([vx, hz]); P0.push([txr, hz]); } }
      else { var hz2 = nearRoad(pz); if (tOnH) { var vx2 = nearRoad(tx); P0.push([vx2, hz2]); P0.push([vx2, tzr]); } else { P0.push([txr, hz2]); } }
      P0.push([tx, tz]); return P0; }
    function guideUpdate(dt, t) {
      var tg = S.frozen && $('.modal', S.el) ? null : tgtXZ(); if (!tg || Math.hypot(tg.x - S.pos.x, tg.z - S.pos.z) < 7) { orbs.count = 0; return; }
      orbAt -= dt; if (orbAt <= 0) { orbAt = 0.4; orbPath = guidePath(tg.x, tg.z); orbLen = 0; for (var i = 1; i < orbPath.length; i++) orbLen += Math.hypot(orbPath[i][0] - orbPath[i - 1][0], orbPath[i][1] - orbPath[i - 1][1]); orbCol.setHex(tg.col != null ? tg.col : 0xff3df2); orbM.color.copy(orbCol); }
      var gap = 6, flow = (t * 9) % gap, n = 0, seg = 1, segStart = 0;
      for (var dd = 4 + flow; dd < orbLen && n < ORB_N; dd += gap) { while (seg < orbPath.length - 1 && segStart + Math.hypot(orbPath[seg][0] - orbPath[seg - 1][0], orbPath[seg][1] - orbPath[seg - 1][1]) < dd) { segStart += Math.hypot(orbPath[seg][0] - orbPath[seg - 1][0], orbPath[seg][1] - orbPath[seg - 1][1]); seg++; }
        var a = orbPath[seg - 1], b = orbPath[seg], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, f = Math.min(1, (dd - segStart) / L), fade = Math.min(1, (orbLen - dd) / 20 + 0.35);
        orbDummy.position.set(a[0] + (b[0] - a[0]) * f, 2.3 + Math.sin(t * 3 + dd * 0.25) * 0.45, a[1] + (b[1] - a[1]) * f); orbDummy.scale.setScalar(fade * (0.8 + 0.25 * Math.sin(t * 6 + dd))); orbDummy.updateMatrix(); orbs.setMatrixAt(n++, orbDummy.matrix); }
      orbs.count = n; orbs.instanceMatrix.needsUpdate = true; }
    /* 🚗 other agents' hover-cars (multiplayer) */
    function otherCar(name, col) { var g = new T.Group(), bm = new T.MeshPhysicalMaterial({ color: col, metalness: 0.8, roughness: 0.25, clearcoat: 1, emissive: col, emissiveIntensity: 0.15 });
      var b = new T.Mesh(body.geometry, bm); b.rotation.x = -Math.PI / 2; b.position.y = 0.45; g.add(b); var c = new T.Mesh(cab.geometry, glass); c.scale.copy(cab.scale); c.position.copy(cab.position); g.add(c);
      var un = new T.Mesh(new T.CircleGeometry(2.4, 24), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false })); un.rotation.x = -Math.PI / 2; un.position.y = -0.7; g.add(un);
      var tag = new T.Sprite(new T.SpriteMaterial({ map: signTex(String(name).slice(0, 18), hex(col), 768), transparent: true, depthWrite: false })); tag.scale.set(9, 1.5, 1); tag.position.y = 3.4; g.add(tag);
      scene.add(g); return g; }
    function bubble(g, text) { if (g.userData.bub) { g.remove(g.userData.bub); } var c = d.createElement('canvas'); c.width = 768; c.height = 192; var x = c.getContext('2d'); x.fillStyle = 'rgba(8,10,24,.9)'; x.strokeStyle = '#00f0ff'; x.lineWidth = 6; if (x.roundRect) { x.beginPath(); x.roundRect(6, 6, 756, 150, 30); x.fill(); x.stroke(); } else { x.fillRect(6, 6, 756, 150); x.strokeRect(6, 6, 756, 150); }
      x.beginPath(); x.moveTo(360, 156); x.lineTo(384, 188); x.lineTo(408, 156); x.fill(); x.fillStyle = '#e8f7ff'; x.font = '600 40px "Segoe UI",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; var t = String(text), L1 = t.slice(0, 32), L2 = t.length > 32 ? t.slice(32, 62) + (t.length > 62 ? '…' : '') : '';
      x.fillText(L1, 384, L2 ? 56 : 80); if (L2) x.fillText(L2, 384, 106); var sp = new T.Sprite(new T.SpriteMaterial({ map: sRGB(new T.CanvasTexture(c)), transparent: true, depthWrite: false, depthTest: false })); sp.scale.set(10, 2.5, 1); sp.position.y = 6; g.add(sp); g.userData.bub = sp; g.userData.bubUntil = Date.now() + 9000; }
    /* ── post: HDR bloom + ACES, written for r128 ── */
    var post = null; try { post = makeBloom(T, R); } catch (e) { post = null; }
    if (!post) { R.toneMapping = T.ACESFilmicToneMapping; R.outputEncoding = T.sRGBEncoding; }
    function onResize() { R.setSize(w.innerWidth, w.innerHeight, false); cam.aspect = w.innerWidth / w.innerHeight; cam.updateProjectionMatrix(); if (post) post.resize(); }
    w.addEventListener('resize', onResize);
    var mm = $('#tmc-mm', S.el).getContext('2d'), envDone = 0, last = performance.now();
    function collide(p) { for (var q = 0; q < solids.length; q++) { var s = solids[q], dx = p.x - s[0], dz = p.z - s[1]; if (Math.abs(dx) < s[2] && Math.abs(dz) < s[3]) { if (Math.abs(dx) / s[2] > Math.abs(dz) / s[3]) p.x = s[0] + Math.sign(dx) * s[2]; else p.z = s[1] + Math.sign(dz) * s[3]; S.speed *= 0.4; } } var lim = -OFF + 48; p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim, Math.min(lim, p.z)); }
    function spotXZ(sp) { return { x: cc(sp[0]), z: cc(sp[1]) + BLK / 2 + ROAD / 2 }; }
    S.gl = { R: R, raf: 0, onResize: onResize, T: T, beacon: beacon, beacons: beacons, spotXZ: spotXZ, scr: { cv: scv, tex: stex, obj: cssObj }, otherCar: otherCar, bubble: bubble, scene: scene, car: car, orbCount: function () { return orbs.count; } }; paintScreen(); loadFeatured(); S.featPoll = setInterval(loadFeatured, 60000);
    var p0 = spotXZ(HQ); S.pos.x = p0.x + 12; S.pos.z = p0.z; S.yaw = 0; S.lastPlace = 'hq';
    function loop(now) {
      if (!S || !S.gl || S.gl.R !== R) return; S.gl.raf = requestAnimationFrame(loop); var dt = Math.min(0.05, (now - last) / 1000), t = now / 1000; last = now; var K = S.keys;
      if (envDone < 2) { car.visible = false; beacons.visible = false; rain.visible = false; cubeCam.update(R, scene); envDone++; if (envDone === 2) { scene.environment = pm.fromCubemap(cubeRT.texture).texture; ground.material.envMapIntensity = 1.6; } car.visible = beacons.visible = rain.visible = true; }
      var jy = S.joy, steer = jy && Math.abs(jy.x) > 0.12 ? -jy.x : (K.a || K.arrowleft ? 1 : 0) - (K.d || K.arrowright ? 1 : 0);
      if (!S.frozen) {
        var boost = K.shift ? 1.6 : 1, acc = (jy ? (jy.y < -0.15 ? -jy.y * 38 : jy.y > 0.25 ? -jy.y * 30 : 0) : (K.w || K.arrowup ? 38 : 0) - (K.s || K.arrowdown ? 30 : 0)) - (K[' '] ? S.speed * 3 : 0);
        S.speed += acc * boost * dt; S.speed *= Math.pow(0.55, dt); S.speed = Math.max(-18, Math.min(46 * boost, S.speed));
        S.yaw += steer * dt * 2.1 * Math.min(1, Math.abs(S.speed) / 8) * (S.speed < 0 ? -1 : 1);
        S.pos.x += Math.cos(S.yaw) * S.speed * dt; S.pos.z -= Math.sin(S.yaw) * S.speed * dt; collide(S.pos);
        checkArrive();
      }
      FOG.forEach(function (f, k) { if (f.life <= 0) { if (Math.random() < dt * (14 + Math.abs(S.speed) * 0.6)) { var a = Math.random() * Math.PI * 2, rr = Math.random() * 1.6; f.life = 1; f.max = 1.6 + Math.random() * 1.4; f.s.visible = true;
            f.s.position.set(S.pos.x + Math.cos(a) * rr - Math.cos(S.yaw) * 0.6, 0.35 + Math.random() * 0.35, S.pos.z + Math.sin(a) * rr + Math.sin(S.yaw) * 0.6); f.vx = Math.cos(a) * (0.9 + Math.random()) - Math.cos(S.yaw) * S.speed * 0.25; f.vz = Math.sin(a) * (0.9 + Math.random()) + Math.sin(S.yaw) * S.speed * 0.25; f.vy = 0.05 + Math.random() * 0.12; } return; }
          f.life -= dt / f.max; var age = 1 - f.life; f.s.position.x += f.vx * dt; f.s.position.z += f.vz * dt; f.s.position.y += f.vy * dt; f.vx *= Math.pow(0.4, dt); f.vz *= Math.pow(0.4, dt); var sc = 1.2 + age * 5.5; f.s.scale.set(sc, sc * 0.55, 1); f.s.material.opacity = Math.sin(Math.min(1, age * 3) * Math.PI / 2) * 0.42 * f.life; f.s.material.rotation = k + age; if (f.life <= 0) f.s.visible = false; });
      car.position.set(S.pos.x, 1.1 + Math.sin(t * 2.4) * 0.12, S.pos.z); car.rotation.set(0, S.yaw, 0); car.rotateX(steer * -0.12 * Math.min(1, Math.abs(S.speed) / 20)); under.material.opacity = 0.42 + Math.sin(t * 6) * 0.1;
      var back = 13 + Math.abs(S.speed) * 0.08, wx = S.pos.x - Math.cos(S.yaw) * back, wz = S.pos.z + Math.sin(S.yaw) * back, wy = 6 + Math.abs(S.speed) * 0.03, kk = 1 - Math.pow(0.002, dt);
      cam.position.x += (wx - cam.position.x) * kk; cam.position.y += (wy - cam.position.y) * kk; cam.position.z += (wz - cam.position.z) * kk; if (envDone < 3) { cam.position.set(wx, wy, wz); envDone = 3; }
      cam.lookAt(S.pos.x + Math.cos(S.yaw) * 6, 2.2, S.pos.z - Math.sin(S.yaw) * 6); cam.fov = 62 + Math.abs(S.speed) * 0.25; cam.updateProjectionMatrix();
      var pa = rg.attributes.position.array; for (var k3 = 0; k3 < RN; k3++) { var o = k3 * 6; pa[o + 1] -= dt * 55; pa[o + 4] -= dt * 55; if (pa[o + 1] < 0) { var xx = cam.position.x + (Math.random() - 0.5) * 160, zz = cam.position.z + (Math.random() - 0.5) * 160, yy2 = 60 + Math.random() * 20; pa[o] = xx; pa[o + 1] = yy2; pa[o + 2] = zz; pa[o + 3] = xx + 0.15; pa[o + 4] = yy2 - 1.4; pa[o + 5] = zz; } } rg.attributes.position.needsUpdate = true;
      beacons.children.forEach(function (g) { var dc = Math.min(Math.hypot(cam.position.x - g.position.x, cam.position.z - g.position.z), Math.hypot(S.pos.x - g.position.x, S.pos.z - g.position.z) + 3); g.userData.pil.visible = dc > 9; g.userData.ring.rotation.z += dt; g.userData.ring.scale.setScalar(1 + Math.sin(t * 3) * 0.05); g.userData.lab.position.y = 16 + Math.sin(t * 1.5) * 0.6; });
      var tg = tgtXZ(); if (tg) { var ang = Math.atan2(-(tg.z - S.pos.z), tg.x - S.pos.x) - S.yaw, dist = Math.round(Math.hypot(tg.x - S.pos.x, tg.z - S.pos.z)); var ar = $('#tmc-ar', S.el); ar.style.transform = 'translateX(-50%) rotate(' + (-ang * 180 / Math.PI) + 'deg)'; if (tg.col != null && S.arCol !== tg.col) { S.arCol = tg.col; var hc = hex(tg.col); ar.style.color = hc; ar.style.textShadow = '0 0 14px ' + hc + ',0 0 4px ' + hc + ',0 0 2px #000'; } $('#tmc-os', S.el).textContent = dist + ' m · ' + tg.hint; $('#tmc-ot', S.el).textContent = tg.title; $('#tmc-ok', S.el).textContent = tg.kicker; }
      $('#tmc-sp', S.el).textContent = Math.round(Math.abs(S.speed) * 3.6); mini(mm);
      if (post) post.render(scene, cam); else R.render(scene, cam);
      SCREENS.forEach(function (sc0) { var near = Math.hypot(S.pos.x - sc0.pos.x, S.pos.z - sc0.pos.z) < 240; if (sc0.g.visible !== near) sc0.g.visible = near; });
      mpFrame(dt); guideUpdate(dt, t); css3d(cam);
    }
    S.gl.raf = requestAnimationFrame(loop);
  }
  /* beacons for HQ, the Tower and the case's leads */
  function layout() {
    if (!S.gl) return; var G = S.gl, T = G.T; while (G.beacons.children.length) G.beacons.remove(G.beacons.children[0]); S.places = [];
    var addAt = function (p, col, label, info) { var g = G.beacon(p.x, p.z, col, label); S.places.push(Object.assign({ x: p.x, z: p.z, g: g, col: col }, info)); };
    var add = function (sp, col, label, info) { addAt(G.spotXZ(sp), col, label, info); };
    add(HQ, 0x00f0ff, '🧪 CITY LAB — MISSIONS', { kind: 'hq' }); add(LABS, 0x9a7aff, '🛠️ PROJECT LABS', { kind: 'labs' }); add(DOCKP, 0x3dffb0, '🤖 AI AGENTS', { kind: 'dock' }); SCREENS.forEach(function (sc0) { addAt(sc0.ring, 0xffa040, '📺 BIG SCREEN — TEST BAY', sc0.id ? { kind: 'screen', id: sc0.id } : { kind: 'screen' }); });
    if (S.v || S.pm) { leads().forEach(function (x) { add(x.spot, x.ok ? 0x5dffa0 : x.p.col, x.p.icon + ' ' + x.p.name.toUpperCase().slice(0, 30), { kind: 'lead', id: x.m.id }); }); add(TOWER, 0xffffff, S.pm ? '🗄️ PROJECT ARCHIVE' : '🏛️ COUNCIL TOWER', { kind: 'tower' }); }
    void T;
  }
  function paintLeads() { layout(); }
  function tgtXZ() {
    var t = target(), want = S.focus && S.v ? S.places.filter(function (p) { return p.kind === 'lead' && p.id === S.focus; })[0] : null, pl;
    if (want) { var L0 = leads().filter(function (x) { return x.m.id === S.focus; })[0]; if (L0 && !L0.ok) return { x: want.x, z: want.z, col: want.col, title: L0.p.icon + ' ' + L0.p.name, hint: 'park inside the ring', kicker: 'Marked lead' }; S.focus = null; }
    if (S.focus === 'screen' || S.focus === 'labs') { pl = S.places.filter(function (p) { return p.kind === S.focus; }).sort(function (a, b) { return Math.hypot(S.pos.x - a.x, S.pos.z - a.z) - Math.hypot(S.pos.x - b.x, S.pos.z - b.z); })[0]; if (pl) return S.focus === 'screen' ? { x: pl.x, z: pl.z, col: pl.col, title: '📺 Big Screen', hint: 'test the live project', kicker: 'Marked: nearest edge of the city' } : { x: pl.x, z: pl.z, col: pl.col, title: '🛠️ Project Labs', hint: 'pick a website mission', kicker: 'Marked' }; }
    if (t.kind === 'hq') { pl = S.places[0]; return pl && { x: pl.x, z: pl.z, col: pl.col, title: '🧪 City Lab', hint: 'pick a mission', kicker: 'Objective' }; }
    if (t.kind === 'tower') { pl = S.places.filter(function (p) { return p.kind === 'tower'; })[0]; return pl && { x: pl.x, z: pl.z, col: pl.col, title: S.pm ? '🗄️ Project Archive' : '🏛️ Council Tower', hint: S.pm ? 'sign the project off' : 'close the case', kicker: 'Final objective' }; }
    pl = S.places.filter(function (p) { return p.kind === 'lead' && p.id === t.L.m.id; })[0]; var LL = leads(), k0 = LL.filter(function (x) { return x.ok; }).length + 1; return pl && { x: pl.x, z: pl.z, col: pl.col, title: t.L.p.icon + ' ' + t.L.p.name, hint: 'follow the glowing orbs · park in the ring', kicker: 'Step ' + Math.min(k0, LL.length) + ' of ' + LL.length + ' · ' + (S.pm ? 'next check' : 'next lead') + (t.L.m.bounty ? ' · 🎯 ×1.5' : '') };
  }
  function checkArrive() {
    if (!S.places) return; var inside = null;
    for (var i0 = 0; i0 < S.places.length; i0++) { if (Math.hypot(S.pos.x - S.places[i0].x, S.pos.z - S.places[i0].z) <= 5.5) inside = S.places[i0]; }
    if (!inside) { S.lastPlace = null; return; } if (S.lastPlace === (inside.id || inside.kind) || Math.abs(S.speed) > 10) return;   /* one stop per visit: drive out of the ring to re-enter */
    for (var i = 0; i < S.places.length; i++) { var p = S.places[i]; if (p !== inside) continue; S.lastPlace = p.id || p.kind;
      S.speed = 0; if (p.kind === 'hq') return missionBoard(false); if (p.kind === 'labs') { S.mtab = 'projects'; if (S.focus === 'labs') S.focus = null; return missionBoard(false); } if (p.kind === 'dock') { if (S.focus === 'dock') S.focus = null; S.speed = 0; return openDock(); } if (p.kind === 'screen') { if (S.focus === 'screen') S.focus = null; return testBay(); } if (p.kind === 'tower') return S.pm ? arriveArchive() : arriveTower();
      var x = leads().filter(function (y) { return y.m.id === p.id; })[0]; if (x) return S.pm ? arriveCheck(x) : arriveLead(x); }
  }
  function mini(mm) { var W = mm.canvas.width, sc = W / (N * CELL + 20) * 1.8; mm.clearRect(0, 0, W, W); mm.fillStyle = 'rgba(5,8,20,.85)'; mm.fillRect(0, 0, W, W); mm.save(); mm.translate(W / 2, W / 2); mm.rotate(S.yaw - Math.PI / 2); mm.scale(sc, sc); mm.translate(-S.pos.x, -S.pos.z);
    for (var i = 0; i < N; i++) for (var j = 0; j < N; j++) { mm.fillStyle = 'rgba(40,40,80,.9)'; mm.fillRect(cc(i) - BLK / 2, cc(j) - BLK / 2, BLK, BLK); }
    var tg = tgtXZ(); (S.places || []).forEach(function (p) { var col = p.col != null ? hex(p.col) : '#ff3df2'; mm.fillStyle = col; mm.beginPath(); mm.arc(p.x, p.z, tg && tg.x === p.x && tg.z === p.z ? 9 : 6, 0, 7); mm.fill(); });
    mm.restore(); mm.fillStyle = '#fff'; mm.beginPath(); mm.moveTo(W / 2, W / 2 - 8); mm.lineTo(W / 2 - 6, W / 2 + 6); mm.lineTo(W / 2 + 6, W / 2 + 6); mm.fill(); }

  /* HDR bloom for three r128: scene → half-float target → bright pass → blur → ACES + sRGB + vignette */
  function makeBloom(T, R) {
    var size = new T.Vector2(); R.getDrawingBufferSize(size); var opt = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    var main = new T.WebGLRenderTarget(size.x, size.y, opt), A = new T.WebGLRenderTarget(size.x >> 2, size.y >> 2, opt), B = new T.WebGLRenderTarget(size.x >> 2, size.y >> 2, opt), C = new T.WebGLRenderTarget(size.x >> 3, size.y >> 3, opt), D = new T.WebGLRenderTarget(size.x >> 3, size.y >> 3, opt);
    R.toneMapping = T.NoToneMapping; R.outputEncoding = T.LinearEncoding;
    var vs = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
    var bright = new T.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: vs, fragmentShader: 'uniform sampler2D t;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb;float l=max(max(c.r,c.g),c.b);gl_FragColor=vec4(c*smoothstep(.75,1.6,l),1.);}', depthTest: false, depthWrite: false });
    var blur = new T.ShaderMaterial({ uniforms: { t: { value: null }, dir: { value: new T.Vector2() } }, vertexShader: vs, fragmentShader: 'uniform sampler2D t;uniform vec2 dir;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb*.227;c+=texture2D(t,vUv+dir*1.384).rgb*.316;c+=texture2D(t,vUv-dir*1.384).rgb*.316;c+=texture2D(t,vUv+dir*3.23).rgb*.07;c+=texture2D(t,vUv-dir*3.23).rgb*.07;gl_FragColor=vec4(c,1.);}', depthTest: false, depthWrite: false });
    var fin = new T.ShaderMaterial({ uniforms: { s: { value: null }, b1: { value: null }, b2: { value: null } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: 'uniform sampler2D s,b1,b2;varying vec2 vUv;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}void main(){vec3 c=texture2D(s,vUv).rgb+texture2D(b1,vUv).rgb*.9+texture2D(b2,vUv).rgb*1.1;c=aces(c*1.05);c=pow(c,vec3(1./2.2));float v=smoothstep(1.15,.35,length(vUv-.5));gl_FragColor=vec4(c*mix(.72,1.,v),1.);}' });
    var quad = new T.Mesh(new T.PlaneGeometry(2, 2), bright), ps = new T.Scene(), oc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; ps.add(quad);
    function pass(m, tgt) { quad.material = m; R.setRenderTarget(tgt); R.render(ps, oc); }
    function blurPair(src, tmp, w0, h0) { blur.uniforms.t.value = src.texture; blur.uniforms.dir.value.set(1 / w0, 0); pass(blur, tmp); blur.uniforms.t.value = tmp.texture; blur.uniforms.dir.value.set(0, 1 / h0); pass(blur, src); }
    return { render: function (scene, cam) { R.setRenderTarget(main); R.render(scene, cam); bright.uniforms.t.value = main.texture; pass(bright, A); blurPair(A, B, A.width, A.height); blurPair(A, B, A.width, A.height);
        blur.uniforms.t.value = A.texture; blur.uniforms.dir.value.set(1 / C.width, 0); pass(blur, C); blur.uniforms.t.value = C.texture; blur.uniforms.dir.value.set(0, 1 / C.height); pass(blur, D); blurPair(D, C, D.width, D.height);
        fin.uniforms.s.value = main.texture; fin.uniforms.b1.value = A.texture; fin.uniforms.b2.value = D.texture; pass(fin, null); },
      resize: function () { R.getDrawingBufferSize(size); main.setSize(size.x, size.y); A.setSize(size.x >> 2, size.y >> 2); B.setSize(size.x >> 2, size.y >> 2); C.setSize(size.x >> 3, size.y >> 3); D.setSize(size.x >> 3, size.y >> 3); } };
  }

  /* test hooks (scripts/city-e2e.mjs): read the state and teleport to a place, as if you drove there */
  var _t = { state: function () { if (!S) return null; return { project: S.pm ? S.pm.id : null, projectStatus: S.pm ? S.pm.status : null, quest: S.qid, target: target().kind, modal: !!$('.modal', S.el), speed: S.speed, pos: { x: S.pos.x, z: S.pos.z }, places: (S.places || []).map(function (p) { return p.id || p.kind; }), leads: leads().map(function (x) { return { id: x.m.id, name: x.p.name, ok: x.ok, score: x.bay ? x.bay.score : null }; }), strength: S.v ? S.v.engine.strength : null, screen: screenP() ? screenP().id : null, bay: !!$('#tmc-fr', S.el), arrow: S.arCol != null ? hex(S.arCol) : null, targetCol: (function () { var g = tgtXZ(); return g && g.col != null ? hex(g.col) : null; })() }; }, bayTab: function (t) { var b = $('[data-bt="' + t + '"]', S.el); if (b) b.click(); return !!b; },
    next: function () { nextProject(); return true; },
    mp: function () { var M = S && S.mp; return M ? { room: M.room, others: Object.keys(M.others).map(function (k) { var o = M.others[k]; return { id: k, name: o.name, x: o.x, z: o.z, visible: o.g.visible, bubble: !!o.g.userData.bub }; }), myBubble: !!(S.gl.car.userData.bub), chat: ($('#tmc-chl', S.el) || {}).textContent || '' } : null; },
    fakePeer: function (q) { if (S && S.mp) mpPos(q); return true; },
    emu: function () { var f = S && $('#tmc-fr', S.el); return f ? { w: parseInt(f.style.width, 10), h: parseInt(f.style.height, 10), size: S.devSize, inGame: true, scale: S.dlScale, zoom: f.style.zoom || null, mode: S.dlMode || 'fit', fix: f.getAttribute('data-fix') === '1' } : null; },
    openEmu: function (opts) { if (!S || !S.pm) return false; closeModal(); return api().get('/projects/mission?id=' + encodeURIComponent(S.pm.id) + (uid() ? '&userId=' + encodeURIComponent(uid()) : '')).then(function (r) { S.pm = r; openEmu(r, opts || {}); return true; }); },
    emuUrl: function (u) { if (S) S.urlOv = u || null; return !!S; },
    bt: function () { var B = S && S._btState; return B ? { live: B.live, n: B.list.length, idx: B.idx, cur: B.list[B.idx] ? B.list[B.idx].text : null, res: B.res, out: B.out } : null; },
    orbs: function () { return S && S.gl && S.gl.orbCount ? S.gl.orbCount() : 0; },
    active: function () { return (S && S.active) || []; },
    screens: function () { return SCREENS.map(function (x) { return { side: x.side, visible: x.g.visible }; }); },
    at: function (x, z) { S.pos.x = x; S.pos.z = z; S.speed = 0; return true; },
    poll: function () { if (S && S.pollFn) S.pollFn(); return !!(S && S.pollFn); },
    yaw: function (v) { if (S) { S.yaw = v; S.speed = 0; } return true; }, c3d: function () { var L = S && $('#tmc-c3d', S.el); return !!(L && L.style.display === 'block' && $('iframe', L)); },
    goTo: function (id) { var p = (S.places || []).filter(function (x) { return (x.id || x.kind) === id; })[0]; if (!p) return false; S.lastPlace = null; S.pos.x = p.x; S.pos.z = p.z; S.speed = 0; closeModal(); checkArrive(); return true; } };
  w.TMCity = { open: open, preview: preview, close: close, _t: _t };
})(window, document);
