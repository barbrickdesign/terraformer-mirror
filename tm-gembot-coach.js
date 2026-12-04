/* ─────────────────────────────────────────────────────────────────────────────
   tm-gembot-coach.js — 🎓 Guided practice: a whole stone on the Gem Bot Mini, hands-on.
   Like sitting next to Ryan at the machine: every step says which button to press (it glows on the
   touch screen, or on the 3D machine), what the machine does, and why. It waits for you to do it.
   Covers dopping, measuring, mounting the dop in the quill, the laps, power-up, the switch test
   (angle → Y → X), homing, home check, the manual controls, picking a design, reading the facet data,
   preforming (girdle at 90°, pavilion cone at 45°), CLOSE TO 0, setting the stone to the wheel, the
   cut loop (Set Home → Home Set → CLOSE TO 0 → Stone Set → Continue / Auto Click → Stone Reset),
   600 → 1200 → (3000) → polish, the transfer, crown and table, taking the stone off, and the time it takes.
   Started from tm-gembot.js: TMGemBotCoach.start(env).
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMGemBotCoach) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var A = function (a) { return '[data-a="' + a + '"]'; };
  function css() {
    if (d.getElementById('tmco-css')) return; var s = d.createElement('style'); s.id = 'tmco-css';
    s.textContent = '#tmgb-coach{display:none;background:linear-gradient(180deg,#132a55,#0b1833);border:2px solid #ffd84a;border-radius:12px;padding:9px 11px;margin-bottom:8px;box-shadow:0 0 18px rgba(255,216,74,.25);color:#eaf1ff}'
      + '#tmgb-coach .ch{display:flex;align-items:center;gap:8px;font-size:11.5px;color:#ffd84a;font-weight:700;letter-spacing:.3px}#tmgb-coach .ch span{flex:1}'
      + '#tmgb-coach .cx{background:none;border:0;color:#9fb6e0;font-size:16px;cursor:pointer;padding:0 2px}'
      + '#tmgb-coach .cbar{height:4px;background:rgba(255,255,255,.1);border-radius:2px;margin:5px 0 6px;overflow:hidden}#tmgb-coach .cbar i{display:block;height:100%;background:#ffd84a}'
      + '#tmgb-coach h4{margin:0 0 5px;font-size:15px;color:#fff}#tmgb-coach .cb{font-size:13px;line-height:1.5;max-height:min(32vh,300px);overflow:auto;padding-right:4px}@media (max-width:980px){#tmgb-coach .cb{max-height:calc(var(--cfg-vh,1vh) * 22)}}'
      + '#tmgb-coach .cb p{margin:0 0 6px}#tmgb-coach .why{background:rgba(124,173,225,.12);border-left:3px solid #7cade1;padding:5px 8px;border-radius:4px;margin:6px 0}#tmgb-coach .why b{color:#9fd0ff}'
      + '#tmgb-coach .now{margin-top:7px;padding:6px 8px;border-radius:7px;background:rgba(255,216,74,.12);border:1px solid rgba(255,216,74,.45);font-size:13px;font-weight:700;color:#ffe9a8}#tmgb-coach .now.ok{background:rgba(61,255,106,.12);border-color:#3dff6a;color:#b8ffc8}'
      + '#tmgb-coach .cf{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}#tmgb-coach .cf button{border:1px solid #4f86ff;background:rgba(40,90,220,.3);color:#dfe9ff;border-radius:8px;padding:6px 10px;font-weight:700;cursor:pointer;font-size:12.5px}#tmgb-coach .cf button.go{background:#1f6f3a;border-color:#4fd07a}#tmgb-coach .cf button:disabled{opacity:.4;cursor:default}'
      + '#tmgb-coach table{border-collapse:collapse;width:100%;font-size:12px;margin:4px 0}#tmgb-coach td,#tmgb-coach th{border:1px solid rgba(124,173,225,.3);padding:3px 5px;text-align:left;vertical-align:top}'
      + '#tmgb-coach svg{display:block;margin:4px auto;max-width:100%}#tmgb-coach input[type=range]{width:100%;margin:4px 0;padding:0;background:transparent;border:0}'
      + '.cohl{outline:3px solid #ffd84a!important;box-shadow:0 0 14px #ffd84a!important;animation:cohl 1.1s ease-in-out infinite}@keyframes cohl{50%{outline-color:#fff}}'
      + '.tmco-mark{position:absolute;z-index:6;pointer-events:none;transform:translate(-50%,-100%);background:#ffd84a;color:#1a1300;font:800 12px/1.2 system-ui;padding:4px 8px;border-radius:8px;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,.5)}.tmco-mark::after{content:"";position:absolute;left:50%;bottom:-7px;margin-left:-7px;border:7px solid transparent;border-bottom:0;border-top-color:#ffd84a}';
    d.head.appendChild(s);
  }

  /* little drawings for the hands-on steps that happen away from the machine */
  function svgDop(off) { off = off || 0;
    return '<svg width="300" height="120" viewBox="0 0 300 120"><rect x="10" y="52" width="170" height="16" rx="3" fill="#9aa4b1"/><rect x="170" y="44" width="16" height="32" rx="2" fill="#c9a34a"/>'
      + '<line x1="5" y1="60" x2="295" y2="60" stroke="#ffd84a" stroke-dasharray="5 4" stroke-width="1"/><g transform="translate(0,' + off.toFixed(1) + ')"><path d="M186 40 L212 30 L248 38 L262 60 L248 84 L214 92 L188 80 Z" fill="#6fb3e8" stroke="#bfe3ff" stroke-width="1.5" opacity=".9"/><line x1="186" y1="60" x2="262" y2="60" stroke="#fff" stroke-width=".8" opacity=".6"/></g>'
      + '<rect x="180" y="47" width="8" height="26" fill="#f2e6b8" opacity=".85"/><text x="95" y="92" fill="#cfe0ff" font-size="11" text-anchor="middle">dop stick</text><text x="184" y="108" fill="#f2e6b8" font-size="11" text-anchor="middle">glue / dop wax</text><text x="235" y="22" fill="#cfe0ff" font-size="11" text-anchor="middle">rough (table side on the dop)</text></svg>'; }
  function svgCaliper(label, val) {
    return '<svg width="300" height="96" viewBox="0 0 300 96"><rect x="20" y="20" width="260" height="14" fill="#c7cdd6"/><rect x="40" y="34" width="10" height="44" fill="#c7cdd6"/><rect x="190" y="12" width="56" height="40" rx="4" fill="#3a4250"/><rect x="198" y="18" width="40" height="18" fill="#a9d18e"/>'
      + '<text x="218" y="32" font-size="12" text-anchor="middle" font-family="monospace" fill="#102010">' + val + '</text><rect x="236" y="34" width="10" height="44" fill="#c7cdd6"/><path d="M60 60 L80 46 L120 50 L132 62 L120 76 L80 78 Z" fill="#6fb3e8" opacity=".85"/>'
      + '<text x="150" y="92" fill="#cfe0ff" font-size="11" text-anchor="middle">' + label + '</text></svg>'; }

  function start(env) {
    css();
    var host = env.host, NX = env.NX, M = env.M, cur = 0, tick = 0, okT = 0, alive = true, prevSpeed = M.speed;
    var meas = env.meas = env.meas || (function () { var wv = Math.round((9.6 + Math.random() * 3.6) * 10) / 10, dl = Math.round((20 + Math.random() * 3) * 10) / 10, sl = Math.round(wv * 0.85 * 10) / 10; return { w: wv, dop: dl, len: Math.round((dl + sl) * 10) / 10, desired: Math.round(wv * 0.8 * 10) / 10 }; })();
    var needBig = meas.w > 10 || meas.len > 30;
    function S() { return NX.state; }
    function busy() { return M.busy(); }
    function passDone(kind, pol, lap) { return S().passLog.some(function (p) { return p.kind === kind && p.pol === pol && (!lap || p.lap === lap); }); }
    var centered = false, dopIn = false, lapExplained = false;
    env.onDopIn = function () { dopIn = true; };
    /* while a Set Home → Stone Set → cut job runs, tell the user exactly what to press next */
    function atHome() { return Math.abs(M.s.y - env.MOT.yHome) < 0.0004 && Math.abs(M.s.x - env.MOT.xHome) < 0.0004; }
    function procNow() { var s = S(), ph = s.phase;
      if (ph === 'sethome') return ['Press <b>Set Home</b>.', A('sethome')];
      if (ph === 'homing') return busy() ? ['Homing — Y goes up to its switch, X right to its switch, then the angle finds 90°. Wait for it to stop…', ''] : ['The machine has stopped at home. Press <b>Home Set</b>.', A('homeset')];
      if (ph === 'moving') return ['The machine is moving (angle / index)…', ''];
      if (ph === 'stone' || ph === 'reset') { var w2 = ph === 'stone' ? 'Stone Set' : 'Stone Reset';
        if (busy()) return ['Moving…', ''];
        if (!s.closed && atHome()) return ['Press <b>CLOSE TO 0</b> to bring the stone close to the wheel in one move.', A('close0')];
        if (!M.atContact()) return ['Jog the stone to the wheel: <b>&lt;</b> moves it left toward the wheel, <b>v</b> lowers it (hold to repeat). Slide the red step slider up for big moves, back to 1 near the wheel.', A('x-') + ',' + A('y-') + ',input.sl'];
        return ['The stone is touching the lap. Press <b>' + w2 + '</b>.', A(ph === 'stone' ? 'stoneset' : 'stonereset')]; }
      if (ph === 'cutting') return ['The Gem Bot is cutting — watch the swipes. (Use ⏩ 20× below to speed it up.)', ''];
      if (ph === 'continue') return ['Facet done. Press <b>Next Facet</b> — or turn on <b>Auto Click?</b> so it carries on by itself.', A('cont') + ',' + A('auto')];
      if (ph === 'done') return ['Done — the machine is homing and putting the index back to 96…', ''];
      return null; }
    function onPage(pg, tab) { var p0 = S().page; if (p0 === pg) return null;
      if (p0 === 'pstart' || p0 === 'preview' || p0 === 'switch' || p0 === 'homem' || p0 === 'manual' || p0 === 'settings') return ['Press <b>X</b> (top left) to get back to the menu bar.', A('x')];
      if (S().phase && /^(cut|polish)$/.test(p0)) return null;   // the menu bar comes back when the job is done
      return ['Go to the <b>' + tab + '</b> page — press ' + tab + ' on the menu bar.', A('go:' + pg)]; }
    function lapStep(id, name, why) { return { part: 'Laps', t: 'Swap to the ' + name, d: why, hlx: '#tmgb-lap', wait: function () { return env.lap() === id && !busy(); }, now: function () { return env.lap() === id ? null : ['Lift off the old topper lap, wipe the master lap, put on the <b>' + name + '</b> and tighten the arbor bolt (reverse thread: counter-clockwise to tighten). In the game: pick it in <b>🛞 Lap on the wheel</b> under the machine.', '']; } }; }
    function passStep(part, t, dsc, page, kind, pol, lap, table) {
      return { part: part, t: t, d: dsc, speed: true,
        wait: function () { return passDone(kind, pol, lap) && (!table || passDone('table', pol, lap)) && !busy(); },
        now: function () { var s = S();
          if (passDone(kind, pol, lap) && table && !passDone('table', pol, lap)) { if (s.phase) return procNow(); var o0 = onPage(page, page.toUpperCase()); if (o0) return o0; return ['Now the table: press <b>' + (pol ? 'Polish' : 'Cut') + ' Table</b>.', A('ld:table')]; }
          if (s.phase) return procNow(); var o = onPage(page, page.toUpperCase()); if (o) return o;
          if (s.kind !== kind || !s.list.length || s._table) return ['Press <b>Load ' + kind.charAt(0).toUpperCase() + kind.slice(1) + ' Data</b>.', A('ld:' + kind)];
          return ['Press <b>' + (pol ? 'Polish ' : 'Cut ') + kind.charAt(0).toUpperCase() + kind.slice(1) + '</b> (it appeared under the Load button).', A('cutgo')]; } }; }

    var STEPS = [
      /* ── Introduction ── */
      { part: 'Welcome', t: 'Let\'s cut a whole stone together', next: true,
        d: '<p>I\'ll stand next to you and point at every button. A <b style="color:#ffd84a">yellow glow</b> shows what to press — on the touch screen, or on the 3D machine. I wait for you each time, and I tell you <b>what</b> the Gem Bot is doing and <b>why</b>.</p>'
          + '<p>The plan, the same as at the real machine:</p><ol style="margin:0 0 6px 18px;padding:0"><li>Dop the rough, measure it, put the dop in the quill.</li><li>Lap and water, power on, <b>Switch Test</b>, <b>Home</b>.</li><li>Pick a design and read its facet data.</li><li><b>Preform</b>: round the girdle at 90°, then a 45° cone on the pavilion.</li><li><b>Cut the pavilion</b> on 600, refine on 1200, polish on the copper lap.</li><li><b>Transfer</b> the stone so the crown faces out.</li><li><b>Cut the crown and table</b> 600 → 1200 → polish.</li><li>Take the finished gem off the dop.</li></ol>'
          + '<div class="why"><b>Tip:</b> long automatic parts can run at ⏩ 20× or 60× (buttons appear here). Hands-on parts are best at 1×. You can leave any time with ✕.</div>' },
      { part: 'Welcome', t: 'How long a stone really takes', next: true,
        d: '<p>For an 8–10 mm round brilliant (about 57 facets), a skilled hand cutter on a manual machine typically spends <b>4–8 hours</b>. Someone learning often spends <b>10–20 hours</b> over several sessions, and re-cuts facets along the way.</p>'
          + '<p>On the Gem Bot, the same stone is about <b>2½–4 hours</b> start to finish, depending on size, hardness and design. Most of that is the machine working. <b>Your hands-on time is about 45–90 minutes</b>: dopping, setting the stone to the wheel at each new angle, swapping laps and the transfer.</p>'
          + '<table><tr><th>The hard part by hand</th><th>What the Gem Bot does instead</th></tr>'
          + '<tr><td><b>Pressure</b> — pressing too hard or unevenly rounds facets and scratches deeper.</td><td>The stone is stepped into the lap 0.018 mm at a time. No hand pressure at all, the same every swipe.</td></tr>'
          + '<tr><td><b>Depth of cut</b> — one swipe too many over-cuts past the meet point; you can\'t put stone back.</td><td>Depth is counted in steps: 1 step × 8 swipes = 0.144 mm, exactly, every facet.</td></tr>'
          + '<tr><td><b>Angle setting</b> — a tenth of a degree off and the facets don\'t meet.</td><td>Angle is set by a stepper through a 5:1 gearbox, 0.36° per step, counted from the 90° switch.</td></tr>'
          + '<tr><td><b>Index</b> — finding the right tooth on the 96 gear dozens of times, every lap.</td><td>The index stepper goes to the exact tooth (96 steps per turn) every time.</td></tr>'
          + '<tr><td><b>Repetition</b> — re-setting the same angle and index on every lap, for every facet.</td><td>The facet list is stored. Each lap repeats the exact same positions.</td></tr></table>' },
      /* ── Part 1: prepare the stone ── */
      { part: 'Part 1 · Prepare the stone', t: 'Dop the rough stone', wait: function () { return centered; },
        d: '<p>The <b>dop</b> is the metal stick that holds the stone. Clean the stone and the dop end with alcohol, then glue the rough on with dop wax, super glue, or epoxy. The <b>flat side that will become the table goes on the dop</b>, because we cut the pavilion first.</p>'
          + '<p>Austin Moore\'s videos <i>Gemstone Dopping — Faceting Lesson 3</i> and <i>Dopping a gemstone with Super Glue — Lesson 4</i> show it well (linked in the Gem Bot manual).</p>'
          + '<div id="co-dop"></div><input type="range" id="co-cen" min="-30" max="30" value="17"><div class="mut" id="co-cent" style="font-size:12px">Drag the slider to center the stone on the dop\'s axis (yellow line).</div>'
          + '<div class="why"><b>Why center it?</b> The stone turns about the dop\'s axis. If it\'s off-center, one side gets cut deeper than the other, the girdle comes out lopsided, and the facets won\'t meet at one point.</div>',
        enter: function () { var r = host.querySelector('#co-cen'), box = host.querySelector('#co-dop'), t = host.querySelector('#co-cent'); if (!r) return; var draw = function () { var v = +r.value; box.innerHTML = svgDop(v); centered = Math.abs(v) <= 2; t.innerHTML = centered ? '<span style="color:#3dff6a">✔ Centered.</span> Let the glue cure fully before cutting (super glue: minutes; epoxy: hours).' : 'Off-center by ' + Math.abs(v / 10).toFixed(1) + ' mm — keep going.'; draw2(); }; r.oninput = draw; draw(); } },
      { part: 'Part 1 · Prepare the stone', t: 'Measure the stone and the dop', next: true,
        d: '<p>Use calipers. Measure the <b>stone width</b> across its widest point, and the <b>dop + stone length</b> from where the dop enters the collet to the tip of the stone.</p>'
          + svgCaliper('stone width', meas.w.toFixed(1) + ' mm') + svgCaliper('dop + stone length', meas.len.toFixed(1) + ' mm')
          + '<p>Your stone: width <b>' + meas.w.toFixed(1) + ' mm</b>, dop + stone <b>' + meas.len.toFixed(1) + ' mm</b>. ' + (needBig ? '<b style="color:#ffd84a">That is over 10 mm wide or over 30 mm long — we will set the size toggle to True.</b>' : 'Under 10 mm wide and under 30 mm long — the size toggle stays False.') + '</p>'
          + '<div class="why"><b>Why measure?</b> <b>CLOSE TO 0</b> races the stone toward the wheel by a fixed amount to save you dozens of button presses. A wide stone or a long dop reaches further, so it could hit the wheel. The screen asks <i>"Stone Width &gt; 10mm? Dop Length &gt; 30mm?"</i> — set it to <b>True</b> and CLOSE TO 0 stops further away. The width also goes into the PREFORM page.</div>' },
      { part: 'Part 1 · Prepare the stone', t: 'Put the dop in the quill', wait: function () { return dopIn; }, mark: [['chuck', '👆 Click the collet to insert the dop']],
        d: '<p>The <b>quill</b> is the head on the angle arm: the black index box with the 96-tooth dial and the <b>ER collet chuck</b>. Pick the collet that matches your dop\'s diameter. Push the dop in <b>as far back as it will go</b>, then tighten the nut snugly by hand.</p>'
          + '<p><b>Click the collet on the 3D machine</b> (it\'s glowing) to slide the dop in.</p>'
          + '<div class="why"><b>Why all the way back?</b> The machine\'s positions assume the dop sits at the same depth every time. A dop that sticks out further puts the stone closer to the wheel than expected. A loose dop can wobble, cut unevenly, or let the stone fly off.</div>',
        enter: function () { env.hideDop(true); env.look('chuck', 0.45); },
        tech: function () { env.insertDop(); } },
      { part: 'Part 1 · Prepare the stone', t: 'The laps — and why we start at 600', next: true,
        d: '<p>A <b>lap</b> is the flat spinning disc the stone is ground on. The Gem Bot comes with a set of 6-inch diamond laps, a copper polishing lap and diamond polishing compound. You go through them in order, each finer than the last:</p>'
          + '<table><tr><th>Lap</th><th>Job</th></tr><tr><td><b>600 grit</b></td><td>Cuts the shape: preform, then every facet to its meet point.</td></tr><tr><td><b>1200 grit</b></td><td>Removes the 600 scratches and sharpens the meets.</td></tr><tr><td><b>3000 grit</b> (pre-polish)</td><td>Optional. Makes the surface almost smooth, so polishing is fast. Worth it on hard stones like sapphire.</td></tr><tr><td><b>Copper lap + diamond compound</b></td><td>The final mirror polish.</td></tr></table>'
          + '<div class="why"><b>Why start with 600 and not something coarser?</b> A coarse lap (180–360) removes stone fast, but its scratches — and the fine cracks under them — go deep. Every finer lap then has to grind down past the deepest scratch before the surface is clean. Starting at 600, the scratches stay shallow. Each next lap only removes a thin layer, the meet points stay crisp, and you reach a <b>better polish in less time</b>.</div>'
          + '<p>Real setup: put the master lap on the arbor with the 600 topper, washer and bolt. <b>The bolt is reverse-threaded — counter-clockwise tightens.</b> Turn the speed knob all the way counter-clockwise (zero) before switching the motor on.</p>' },
      lapStep('g600', '600 grit lap', '<p>Put the 600 grit topper on the wheel.</p><div class="why"><b>Why:</b> preforming and the first cut of every facet are done on 600. That\'s where the shape is made.</div>'),
      { part: 'Part 1 · Prepare the stone', t: 'Water drip', next: true,
        d: '<p>Fill the right-hand bin in the lower drawer (the reservoir). The left bin catches the water coming back from the drip pan. You\'ll start the drip and the wheel just before the stone touches the lap. Set the drip to the <b>lowest</b> setting — it is enough to wash away the cut material and keep the stone cool.</p>'
          + '<div class="why"><b>Why water?</b> It carries away the diamond-and-stone sludge so the lap keeps cutting, and it keeps the stone from heating up. Heat can crack the stone or soften the dop glue. Too much water just floods the drip pan.</div>' },
      /* ── Part 2: power, switch test, home ── */
      { part: 'Part 2 · Power & checks', t: 'Power on', next: true,
        d: '<p>Turn on the <b>blue round power switch</b> on the right side of the machine. It\'s also your <b>kill switch</b>: if the stone is ever running into the wheel, hit it.</p><p>The touch screen starts on the <b>TO DO</b> list. Each task turns <span style="color:#7dff9a">green</span> when it\'s done. Calibration is already green — every Gem Bot is calibrated by a technician before it ships.</p>'
          + '<div class="why"><b>Why the index should be at 96 when you power off:</b> the machine doesn\'t know where the index is when it starts — it assumes 96. If you always power down at 96, it starts up correct.</div>',
        enter: function () { env.showScreen(); } },
      { part: 'Part 2 · Power & checks', t: 'Open SETTINGS', hl: A('go:settings'), wait: function () { return S().page === 'settings'; },
        d: '<p>On the TO DO page the <b>SETTINGS</b> button is highlighted in a lighter blue. The <b>&lt;</b> and <b>&gt;</b> arrows move the highlight along the menu bar. Press <b>SETTINGS</b>.</p><div class="why"><b>Why:</b> the Settings menu has the Switch Test, Home, Manual Control and the calibration pages — the checks you do every time you power on.</div>' },
      { part: 'Part 2 · Power & checks', t: 'Open the Switch Test', hl: A('open:switch'), wait: function () { return S().page === 'switch'; },
        d: '<p>Press <b>Switch Test</b>.</p><div class="why"><b>Run it every time you power on.</b> The limit switches are how the Gem Bot knows where it is. Homing drives each axis until it touches its switch. If a switch is broken or unplugged, the axis keeps going and crashes into its end.</div>' },
      { part: 'Part 2 · Power & checks', t: 'START TEST', hl: A('swstart'), wait: function () { return !!S().switches; },
        d: '<p>Press <b>START TEST</b>. Then press each real switch on the machine — <b>in the program\'s order: Angle Set switch first, then the Y axis switch, then the X axis switch.</b> Each one turns from red <span style="color:#f55">Press Switch</span> to green <span style="color:#3dff6a">Working</span>.</p>' },
      { part: 'Part 2 · Power & checks', t: '1 of 3 — the Angle Set switch', wait: function () { return S().switches && S().switches.angle; }, mark: [['sw.angle', '👆 1. Angle Set switch']],
        d: '<p>Click the glowing switch on the <b>angle arm (the quill head)</b>. Press real switches gently — they break easily.</p><div class="why"><b>What it does:</b> when the arm is exactly level, a set screw touches this switch. That is <b>90°</b>. Every other angle is counted down from there in 0.36° steps. Without it, the machine can\'t know any angle — every facet would be off.</div>',
        enter: function () { env.look('sw.angle', 0.5); } },
      { part: 'Part 2 · Power & checks', t: '2 of 3 — the Y axis switch', wait: function () { return S().switches && S().switches.y; }, mark: [['sw.y', '👆 2. Y axis switch']],
        d: '<p>Now click the glowing <b>Y axis switch</b> at the top of the vertical (up/down) travel.</p><div class="why"><b>What it does:</b> homing raises the stone until it touches this switch, then lowers it 100 steps. That is the top of Y. Every <i>down</i> step toward the lap — every 0.018 mm of depth — is counted from here.</div><p style="font-size:12px;color:#9fb6e0">If the wrong one lights up when you press a switch, two wires are swapped — check the 7 labelled plugs.</p>',
        enter: function () { env.look('sw.y', 0.55); } },
      { part: 'Part 2 · Power & checks', t: '3 of 3 — the X axis switch', wait: function () { return S().done.switch; }, mark: [['sw.x', '👆 3. X axis switch']],
        d: '<p>Last, click the glowing <b>X axis switch</b> at the right end of the side-to-side travel.</p><div class="why"><b>What it does:</b> homing drives X right until it touches this switch, then moves back 100 steps. That is X home (the screen reads X Location 4200). The swipes left and right across the lap, and CLOSE TO 0, are counted from here.</div><p>With all three working, the machine can <b>home</b> safely — and homing is the start of every automated function the Gem Bot runs.</p>',
        enter: function () { env.look('sw.x', 0.55); } },
      { part: 'Part 2 · Power & checks', t: 'Open Home', hl: A('open:homem'), wait: function () { return S().page === 'homem'; },
        d: '<p>The test finished and the screen went back to SETTINGS. Press <b>Home</b>.</p>', enter: function () { env.showScreen(); } },
      { part: 'Part 2 · Power & checks', t: 'HOME the machine', hl: A('home'), wait: function () { return S().homedOnce && !busy(); },
        d: '<p>Press <b>HOME</b> and watch the machine:</p><ol style="margin:0 0 6px 18px;padding:0"><li><b>Y</b> rises until it hits its switch, then drops 100 steps.</li><li><b>X</b> moves right to its switch, then back 100 steps.</li><li>The <b>angle</b> drops a few degrees, then comes up until the angle switch clicks — that is 90°.</li></ol><div class="why"><b>Why one axis at a time?</b> Lifting first keeps the stone clear of the wheel while X moves. Every position after this — angle, depth, swipe — is counted from home.</div>',
        now: function () { return busy() ? ['Homing…', ''] : null; } },
      { part: 'Part 2 · Power & checks', t: 'HOME CHECK', hl: A('homecheck'), wait: function () { return S().checked; },
        d: '<p>After homing, the <b>HOME CHECK</b> button appears. Press it.</p><div class="why"><b>Why:</b> it confirms X, Y and the angle all reached home. If you skip it, the next home can come out wrong, with only the angle homed to 90°.</div>' },
      { part: 'Part 2 · Power & checks', t: 'Manual Controls — a quick tour', wait: function () { return S().page === 'manual'; }, hl: A('x') + ',' + A('open:manual'),
        d: '<p>Press <b>X</b> (top left) to go back to Settings, then press <b>Manual Control</b>.</p>',
        now: function () { return S().page === 'settings' ? ['Press <b>Manual Control</b>.', A('open:manual')] : ['Press <b>X</b> to go back to Settings.', A('x')]; } },
      { part: 'Part 2 · Power & checks', t: 'Try the angle and the index', wait: function () { return M.s.a < 89.9 && Math.round(M.s.i) !== 96 && !busy(); }, hl: A('ang-') + ',' + A('idx+'),
        d: '<p>Press <b>Angle −</b> a few times, and <b>Index +</b> once.</p><p>The <b>angle line</b> is the quill arm: level at 90° (girdle), straight down at 0° (table). Each press is <b>0.36°</b> — the stepper goes through a 5:1 gearbox, 1000 steps per turn. It can\'t go above 90° or below 0°.</p><p>The <b>index wheel</b> is the 96-tooth gear. Each press is one tooth (3.75°), and the red needle follows. From 96, + goes straight to 1, and from 1, − goes to 96. The blue center button reverses the direction if your physical dial ever runs the other way.</p>' },
      { part: 'Part 2 · Power & checks', t: 'Put it back: 90° and index 96', wait: function () { return M.s.a > 89.9 && Math.round(M.s.i) === 96 && !busy(); }, hl: A('set90') + ',' + A('idx-'),
        d: '<p>Press <b>SET 90 DEG.</b> to bring the arm back to the angle switch, and <b>Index −</b> until the index reads <b>96</b>.</p><p>The rest of this page: the <b>^ &lt; &gt; v</b> pad moves the stone (0.018 mm per step), and the red <b>step slider</b> sets how many steps per press (1–70). <b>CLOSE TO 0</b> (after a home) jumps the stone near the wheel. <b>ZERO Y&amp;INDX</b> resets the index to 96 if the power was cut. <b>CUT</b> does one swipe left and right and one step down — handy for cutting by hand.</p><div class="why"><b>Why put it back:</b> the cut programs expect to start from 90° and index 96. Leaving the index elsewhere is the most common cause of facets cut in the wrong place.</div>' },
      /* ── Part 3: design ── */
      { part: 'Part 3 · Choose the design', t: 'Go to DESIGN', wait: function () { return S().page === 'design'; },
        d: '<p>Press <b>X</b> twice to get back to the TO DO page. Then use the <b>&gt;</b> arrow to highlight <b>DESIGN</b> and press it (or press DESIGN directly).</p>',
        now: function () { var p = S().page; return p === 'home' ? ['Press <b>DESIGN</b> on the menu bar.', A('go:design')] : ['Press <b>X</b> to go back.', A('x')]; } },
      { part: 'Part 3 · Choose the design', t: 'Pick a shape', hl: 'select[data-in="shape"]', wait: function () { return !!S().shapeSel; },
        d: '<p>Tap the <b>Shapes</b> list and pick <b>Round</b> (a great first stone), or any shape under <i>Free Cuttable Shapes</i>.</p><div class="why"><b>Why those shapes:</b> the real Gem Bot cuts designs with a length-to-width ratio of 1 on the 96-tooth index — round, square and regular polygons. The green line under the list confirms it.</div>' },
      { part: 'Part 3 · Choose the design', t: 'Pick a design and check the diagram', hl: 'select[data-in="design"]', wait: function () { return !!S().design; },
        d: '<p>Tap the second list and pick a design. The name appears top right, and a small preview of the facet diagram shows on the right. Tap the preview to see it bigger — check it\'s really the design you want, then press <b>X</b> to come back.</p>' },
      { part: 'Part 3 · Choose the design', t: 'Load Data', hl: A('load'), wait: function () { return S().loaded && S().page === 'design'; },
        d: '<p>Press <b>Load Data</b>. The real screen reads the design\'s facet tables from the SD card in the back of the screen. Three buttons appear: Crown Data, Girdle Data, Pavilion Data.</p>',
        now: function () { return S().page === 'preview' ? ['Press <b>X</b> to close the preview.', A('x')] : null; } },
      { part: 'Part 3 · Choose the design', t: 'Read the pavilion data', hl: A('data:pavilion'), wait: function () { return S().page === 'data' && S().kind === 'pavilion'; },
        d: '<p>Press <b>Pavilion Data</b>.</p>' },
      { part: 'Part 3 · Choose the design', t: 'How to read the facet list', next: true,
        d: '<p>Each row is one facet: the <b>Angle</b> is shown ×100 (<b>4100</b> = 41.00°), and the <b>Index</b> is the tooth on the 96 gear. Facets of one tier share an angle. Compare a few rows with the facet diagram — if anything differs from the diagram, trust the diagram.</p><p>On this page you can also select a row, <b>Clear Selected Row</b>, set an angle and index with the +/− buttons, <b>Add Row</b> and <b>Save Data</b>. That\'s how you enter a custom design.</p><div class="why"><b>Why check it:</b> the Gem Bot cuts exactly what the list says. A wrong number is cut perfectly in the wrong place.</div>' },
      /* ── Part 4: preform ── */
      { part: 'Part 4 · Preform', t: 'Go to PREFORM', wait: function () { return S().page === 'preform'; }, now: function () { return onPage('preform', 'PREFORM'); },
        d: '<p>Press <b>PREFORM</b> on the menu bar.</p><div class="why"><b>What a preform is:</b> first the rough is ground into a round, centered disc (the <b>girdle</b>, at 90°). Then the pavilion is ground into a <b>cone</b> at 45° down to a center point. Every facet then starts with an even amount of stone to remove, and the bulk is gone before the precise cutting starts.</div>' },
      { part: 'Part 4 · Preform', t: 'Set the rough stone width', hl: A('pw:-1') + ',' + A('pw:1') + ',' + A('pw:-0.1') + ',' + A('pw:0.1'), wait: function () { return Math.abs(S().preW - meas.w) < 0.05; },
        d: '<p>Use the <b>+1 / −1</b> and <b>+.1 / −.1</b> buttons under <b>Rough Stone Width</b> until it reads <b>' + meas.w.toFixed(2) + '</b> mm — the width you measured. Hold a button to repeat it. The left circle shows the rough.</p>',
        now: function () { var d0 = meas.w - S().preW; return Math.abs(d0) < 0.05 ? null : ['Rough Stone Width is ' + S().preW.toFixed(2) + ' — ' + (d0 > 0 ? 'raise' : 'lower') + ' it to ' + meas.w.toFixed(2) + '.', Math.abs(d0) >= 1 ? A(d0 > 0 ? 'pw:1' : 'pw:-1') : A(d0 > 0 ? 'pw:0.1' : 'pw:-0.1')]; } },
      { part: 'Part 4 · Preform', t: 'Set the width you want', hl: A('pd:-1') + ',' + A('pd:1') + ',' + A('pd:-0.1') + ',' + A('pd:0.1'), wait: function () { return Math.abs(S().preD - meas.desired) < 0.05; },
        d: '<p>Now set <b>Desired Width</b> to <b>' + meas.desired.toFixed(2) + '</b> mm with its +/− buttons. The right circle shows the finished preform inside the rough.</p><div class="why"><b>Why a bit smaller than the rough:</b> the preform has to clean up every pit and crack on the outside of the rough and still leave a full round girdle. About 80% of the rough\'s width is a good start.</div>',
        now: function () { var d0 = meas.desired - S().preD; return Math.abs(d0) < 0.05 ? null : ['Desired Width is ' + S().preD.toFixed(2) + ' — ' + (d0 > 0 ? 'raise' : 'lower') + ' it to ' + meas.desired.toFixed(2) + '.', Math.abs(d0) >= 1 ? A(d0 > 0 ? 'pd:1' : 'pd:-1') : A(d0 > 0 ? 'pd:0.1' : 'pd:-0.1')]; } },
      { part: 'Part 4 · Preform', t: 'Start Preform', hl: A('pf:start'), wait: function () { return S().page === 'pstart'; },
        d: '<p>Press <b>Start Preform</b>. The next screen lists the steps in order — each one turns <span style="color:#3dff6a">green</span> when it\'s done: <b>1.HOME, 2.SET ANGLE, 3.SET INDEX, 4.MOVE CLOSE, 5.SET STONE, START PREFORM</b>.</p>' },
      { part: 'Part 4 · Preform', t: '1. HOME', hl: A('home'), wait: function () { return S().pre && S().pre.home && !busy(); },
        d: '<p>Press <b>HOME</b>.</p><div class="why"><b>Why home before every job:</b> every move after this is counted from home — the readouts show <b>X 4200 / Y 3300</b> there. Homing also puts the angle at 90° and the index at 96, which is exactly what the girdle needs (steps 2 and 3).</div>',
        now: function () { return busy() ? ['Homing — Y up, X right, then the angle finds 90°…', ''] : null; } },
      { part: 'Part 4 · Preform', t: 'Size toggle', hl: '.tog', wait: function () { return S().big === needBig; },
        d: needBig ? '<p>Your stone is ' + meas.w.toFixed(1) + ' mm wide and the dop + stone is ' + meas.len.toFixed(1) + ' mm long, so tap the toggle (top right) to <b>True</b>.</p><div class="why"><b>Why:</b> with True, CLOSE TO 0 stops further from the wheel (X 2100 / Y 1400 instead of 1000 / 1000), so a big stone can\'t crash into the lap.</div>' : '<p>Your stone is under 10 mm and the dop + stone under 30 mm, so the toggle stays <b>False</b> — CLOSE TO 0 can go all the way to X 1000 / Y 1000.</p>' },
      { part: 'Part 4 · Preform', t: '4. CLOSE TO 0', hl: A('close0'), wait: function () { return S().pre && S().pre.close && !busy(); },
        d: '<p>Press <b>CLOSE TO 0</b>. It only works from the home position.</p><div class="why"><b>Why it\'s there:</b> from home the stone is far from the wheel — thousands of steps. Jogging that in by hand takes dozens of presses. CLOSE TO 0 moves X left and lowers Y in one quick move to just short of the wheel. Then you only make the last small moves yourself.</div>' },
      { part: 'Part 4 · Preform', t: '5. Set the stone to the wheel', hl: A('x-') + ',' + A('y-') + ',input.sl', wait: function () { return M.atContact(); }, tech: function () { env.autoTouch(); },
        d: '<p>This is the one thing you always do by hand. Use <b>&lt;</b> (left, toward the wheel) and <b>v</b> (down) — hold a button to repeat it. Slide the red step slider up to 20–70 for big moves, then back to <b>1</b> when you are close. The stone should touch the wheel at its <b>longest point</b>.</p><p>On the real machine: when the stone is almost touching, start the <b>drip</b> on its lowest setting, then turn the speed knob up to about <b>600–700 rpm</b>. Step down 1 at a time until you <b>hear a light chatter</b>.</p><div class="why"><b>Why you, not the machine?</b> Every rough is a different size, so only you can see when it touches. Too far and it cuts air. Too deep and the first pass takes a big bite.</div>',
        enter: function () { env.cutView(); } },
      { part: 'Part 4 · Preform', t: 'Stone Set', hl: A('pset'), wait: function () { return S().pre && S().pre.set; },
        d: '<p>Press <b>Stone Set</b>. That tells the Gem Bot this position is where the stone meets the wheel. The <b>Start</b> button appears.</p>' },
      { part: 'Part 4 · Preform', t: 'Start — round the girdle', hl: A('pgo'), wait: function () { return S().done.pg && !busy(); }, speed: true,
        d: '<p>Press <b>Start</b>. The index spins the stone while the lap grinds it, stepping in until it reaches the width you set. The rough becomes a round disc centered on the dop. When it\'s done the LCD reads <i>FINISHED CUTTING · X &amp; Y Axis Released</i>.</p><div class="why"><b>Why it matters:</b> a round, centered girdle gives every facet the same amount of stone to remove. That is what makes the facets meet evenly later.</div>',
        now: function () { return S().phase === 'cutting' ? ['Rounding — watch the rough turn into a disc. (⏩ 20× is fine here.)', ''] : null; } },
      { part: 'Part 4 · Preform', t: 'Pavilion cone: HOME, then 45°', wait: function () { return S().pre && S().pre.home && Math.abs(M.s.a - 45) < 0.4 && !busy(); },
        d: '<p>Now the pavilion. The X and Y motors were released, so press <b>HOME</b> again. Then hold <b>Angle −</b> until the angle reads about <b>45.00</b> (each press is 0.36°). The angle line on the screen tips down as the quill arm does.</p>',
        now: function () { var s = S(); if (busy()) return ['Moving…', '']; if (!(s.pre && s.pre.home)) return ['Press <b>HOME</b>.', A('home')]; return ['Angle is ' + M.s.a.toFixed(2) + '° — hold <b>Angle ' + (M.s.a > 45 ? '−' : '+') + '</b> to reach 45°.', A(M.s.a > 45 ? 'ang-' : 'ang+')]; } },
      { part: 'Part 4 · Preform', t: 'Grind the pavilion cone', wait: function () { return S().done.preform && !busy(); }, speed: true, tech: function () { env.autoTouch(); },
        d: '<p>Same as before: <b>CLOSE TO 0</b> (at an angle it stops "not so close" — X 2100 / Y 1400), jog the stone to the wheel, <b>Stone Set</b>, then <b>Start</b>. It grinds the pavilion into a cone that ends at a <b>center point</b>.</p><div class="why"><b>Why a cone:</b> most of the pavilion stone is removed fast and evenly. The 600 grit cuts that follow only shape the facets — less time on the lap, and less chance of over-cutting.</div>',
        now: function () { var s = S(), q = s.pre || {}; if (s.phase === 'cutting') return ['Grinding the cone…', '']; if (busy()) return ['Moving…', ''];
          if (!q.close && atHome()) return ['Press <b>CLOSE TO 0</b>.', A('close0')]; if (!q.set && !M.atContact()) return ['Jog the stone to the wheel (<b>&lt;</b> and <b>v</b>).', A('x-') + ',' + A('y-')]; if (!q.set) return ['Press <b>Stone Set</b>.', A('pset')]; return ['Press <b>Start</b>.', A('pgo')]; } },
      /* ── Part 5: pavilion ── */
      { part: 'Part 5 · Cut the pavilion', t: 'Go to CUT', wait: function () { return S().page === 'cut'; }, now: function () { return onPage('cut', 'CUT'); },
        d: '<p>Preform done — the TO DO list shows it green. Press <b>CUT</b> on the menu bar.</p>' },
      { part: 'Part 5 · Cut the pavilion', t: 'The cut settings', next: true, hl: A('kpo:c:stepDown') + ',' + A('kpo:c:swipes'),
        d: '<p>Across the top are the <b>Cut Settings</b>. Tap any white box to change it with the number pad.</p><table><tr><td><b>Step Down × Swipes</b></td><td>1 × 8: before each swipe the stone steps 1 step (0.018 mm) into the lap. 8 swipes = <b>0.144 mm</b> per facet (shown in green).</td></tr><tr><td><b>Swipe Travel</b></td><td>80 steps left and 80 back across the lap — like the swiping motion on a hand machine.</td></tr><tr><td><b>Swipe Cycles</b></td><td>Swipes per step down. More cycles = gentler cut. Good for hard stones.</td></tr><tr><td><b>Steps up</b></td><td>50: lift between facets so the stone clears the lap when the index turns. Use more on an un-preformed rough.</td></tr><tr><td><b>Steps @ angle change</b></td><td>Used by Auto Click when the angle changes.</td></tr></table><div class="why"><b>Rule of thumb:</b> 1 × 8 on 600 grit. Softer stones can take 2–4 steps down. Finer laps use less: 1 × 2 (0.036 mm) for 3000 and polish.</div>' },
      { part: 'Part 5 · Cut the pavilion', t: 'Load Pavilion Data', hl: A('ld:pavilion'), wait: function () { return S().kind === 'pavilion' && S().list.length > 0; },
        d: '<p>Set your cut settings <b>first</b>, then press <b>Load Pavilion Data</b>. A <b>Cut Pavilion</b> button appears under it, and the DATA panel shows the total facets.</p><div class="why"><b>Why the pavilion first:</b> it\'s the light-returning back of the gem, and its facets meet at the culet point. Cutting it first, while the table side sits safely on the dop, makes the crown easier to line up after the transfer.</div>' },
      { part: 'Part 5 · Cut the pavilion', t: 'Cut Pavilion — check facet 1', hl: A('cutgo'), wait: function () { return S().phase === 'sethome'; },
        d: '<p>Press <b>Cut Pavilion</b>. DATA now shows facet 1: its angle and index. <b>Check them against the diagram</b> before you start.</p>' },
      { part: 'Part 5 · Cut the pavilion', t: 'Set Home → Home Set', wait: function () { return S().phase === 'stone'; },
        d: '<p>The same as the preform: press <b>Set Home</b>, wait for the machine to stop, then press <b>Home Set</b>. The Gem Bot then turns the angle and index to facet 1 by itself — check the readouts and the 3D dial.</p>',
        now: function () { return procNow(); } },
      { part: 'Part 5 · Cut the pavilion', t: 'CLOSE TO 0 and set the stone', wait: function () { return S().phase === 'cutting' || S().phase === 'continue'; }, tech: function () { env.autoTouch(); },
        d: '<p>After Home Set, <b>CLOSE TO 0</b> and <b>Stone Set</b> both appear. Press <b>CLOSE TO 0</b> first, then jog the stone down until the cone just touches the spinning 600 lap (drip on, about 600–700 rpm). When you hear the chatter, press <b>Stone Set</b>.</p><div class="why"><b>Why it matters:</b> where you set the stone is where depth zero is. The machine then cuts exactly 0.144 mm deeper for every facet in this tier.</div>',
        now: function () { return procNow(); }, enter: function () { env.cutView(); } },
      { part: 'Part 5 · Cut the pavilion', t: 'Watch facet 1 being cut', wait: function () { var s = S(); return s.phase === 'continue' || s.phase === 'reset' || s.phase === '' || s.phase === 'done'; }, speed: true,
        d: '<p>Watch: <b>step down 1 → swipe left → swipe right</b>, 8 times, then it lifts by the depth plus 50 steps. The stone never moves into the lap by pressure, only by counted steps.</p><div class="why"><b>What this replaces:</b> by hand, you\'d press the stone on the lap, swipe, lift and look with a loupe, over and over. You would guess at pressure and stop by feel. Here every facet of the tier gets exactly the same depth and angle.</div>',
        now: function () { return procNow(); } },
      { part: 'Part 5 · Cut the pavilion', t: 'Continue Cut, Auto Click and the angle changes', wait: function () { return passDone('pavilion', false, 'g600') && !busy(); }, speed: true,
        d: '<p>After each facet the stone lifts and INFO asks <b>Continue Cut?</b> — now is when you could stop and look with a loupe (put the angle and index back if you move anything). Press <b>Next Facet</b>.</p><p>Turn on <b>Auto Click?</b> (bottom of the screen) and the Gem Bot carries on by itself. With Auto Click it even handles the <b>angle changes</b>: it moves the stone right, changes the angle and index, and brings it <b>back to the wheel</b> using your <i>Steps @ angle change</i> setting. <b>Speed Cut?</b> swipes faster.</p><p>Without Auto Click, at each new angle INFO says <i>Set stone back to wheel and press Stone Reset</i> — jog it back with the pad, then press <b>Stone Reset</b>.</p><div class="why"><b>Why it can stop at angle changes:</b> at a new angle the stone meets the lap at a different spot. Checking it by eye and ear, like the first facet, is the safe way while you learn.</div>',
        now: function () { return procNow(); } },
      { part: 'Part 5 · Cut the pavilion', t: 'Pavilion cut on 600 ✔', next: true,
        d: '<p>The machine homed and put the index back to 96. Look at the pavilion: every facet should meet the others at sharp points, and all meet at the culet. On a real stone, check with a 10× loupe.</p><p>Next, the <b>same pavilion data</b> runs again on finer laps. Every position repeats exactly — that is the Gem Bot\'s big advantage. On a hand machine, each re-set is a chance to miss a meet.</p>' },
      lapStep('g1200', '1200 grit lap', '<p>Swap to the <b>1200 grit</b> lap.</p><div class="why"><b>Why:</b> the 1200 removes the 600\'s scratches and sharpens the meets. It cuts slower and shallower, so a lighter setting is enough.</div>'),
      { part: 'Part 5 · Cut the pavilion', t: 'Lighter setting for 1200', hl: A('kpo:c:swipes'), wait: function () { return S().cut.swipes === 4; },
        d: '<p>On the CUT page, tap the <b>Swipes</b> box and set it to <b>4</b> (1 × 4 = 0.072 mm).</p><div class="why"><b>Why less depth:</b> the 600 already brought each facet to its meet point. The 1200 only needs to remove the scratch layer. Cutting deeper would move the facets and round the meets.</div>',
        now: function () { return onPage('cut', 'CUT'); } },
      passStep('Part 5 · Cut the pavilion', 'Run the pavilion on 1200', '<p>The same buttons as before: <b>Load Pavilion Data → Cut Pavilion → Set Home → Home Set → CLOSE TO 0 → set the stone → Stone Set</b>, then Continue / Stone Reset at the angle changes. I\'ll point at each one.</p>', 'cut', 'pavilion', false, 'g1200'),
      { part: 'Part 5 · Cut the pavilion', t: 'Optional: 3000 pre-polish', next: true,
        d: '<p>On hard stones (sapphire, spinel) or for the best possible polish, run the pavilion once more on a <b>3000</b> lap on the POLISH page (1 × 2 = 0.036 mm). On quartz and similar stones you can go straight to the copper lap. We\'ll go straight to polish here.</p>' },
      lapStep('pol', 'copper polishing lap', '<p>Put on the <b>copper polishing lap</b>. Charge it with diamond compound: a little paste spread thin, with a drop of extender or water.</p><div class="why"><b>Why copper and diamond:</b> the very fine diamond in the soft copper takes off almost nothing. It burnishes away the last fine scratches into a mirror. The lighter the polish settings, the less the facets move.</div>'),
      { part: 'Part 5 · Cut the pavilion', t: 'POLISH page', wait: function () { return S().page === 'polish'; }, now: function () { return onPage('polish', 'POLISH'); },
        d: '<p>Press <b>POLISH</b>. It\'s the same screen as CUT, with gentle default settings: <b>1 step × 2 swipes = 0.036 mm</b>.</p>' },
      passStep('Part 5 · Cut the pavilion', 'Polish the pavilion', '<p><b>Load Pavilion Data → Polish Pavilion → Set Home → Home Set → CLOSE TO 0 → set the stone → Stone Set.</b> Watch the facets turn from frosted to mirror-bright.</p>', 'polish', 'pavilion', true, 'pol'),
      /* ── Part 6: transfer ── */
      { part: 'Part 6 · Transfer', t: 'Transfer the stone', wait: function () { return M.s.flip === 1 && !busy(); }, speed: true,
        d: '<p>Now the crown has to face out. Go to <b>CUT</b> and press <b>Load Crown Data</b> — the Gem Bot sees the pavilion is still out and runs the <b>transfer</b>.</p><p>By hand: the dop goes into the <b>transfer jig</b>. A second dop (a cone dop that fits the pavilion) is glued to the pavilion, lined up on exactly the same axis. When it has cured, the old dop is taken off the table side (warm the wax, or acetone for super glue). The stone goes back in <b>crown side out</b>.</p><div class="why"><b>Why a jig:</b> the crown facets have to meet the pavilion facets at the girdle. The jig keeps the stone on the same axis and at the same index, so they line up. Re-measure the dop + stone length after a transfer — the new dop may be longer.</div>',
        now: function () { var s = S(); if (busy()) return ['Transferring — watch the dop go to the jig and come back crown side out.', '']; var o = onPage('cut', 'CUT'); if (o) return o; return ['Press <b>Load Crown Data</b>.', A('ld:crown')]; },
        enter: function () { env.look('jig', 0.7); } },
      lapStep('g600', '600 grit lap', '<p>Back to the <b>600 grit</b> lap for the crown.</p>'),
      { part: 'Part 7 · Crown & table', t: 'Back to 1 × 8 for 600', hl: A('kpo:c:swipes'), wait: function () { return S().cut.swipes === 8; },
        d: '<p>Set <b>Swipes</b> back to <b>8</b> on the CUT page.</p>', now: function () { return onPage('cut', 'CUT'); } },
      passStep('Part 7 · Crown & table', 'Cut the crown, then the table', '<p>Cut the crown: <b>Load Crown Data → Cut Crown</b> → the same steps. The crown has several tiers (mains, stars, girdle facets…), so expect a <b>Stone Reset</b> at each angle change. Then press <b>Cut Table</b>: the arm goes to <b>0°</b> (straight down) and flattens the top while the index turns.</p><div class="why"><b>Why the table last:</b> its size depends on how far the crown mains were cut. Cutting it last lets it meet the stars cleanly.</div>', 'cut', 'crown', false, 'g600', true),
      lapStep('g1200', '1200 grit lap', '<p>Swap to <b>1200</b>.</p>'),
      { part: 'Part 7 · Crown & table', t: '1 × 4 again', hl: A('kpo:c:swipes'), wait: function () { return S().cut.swipes === 4; }, d: '<p>Set <b>Swipes</b> to <b>4</b>.</p>', now: function () { return onPage('cut', 'CUT'); } },
      passStep('Part 7 · Crown & table', 'Crown and table on 1200', '<p>The same again on 1200: crown, then <b>Cut Table</b>.</p>', 'cut', 'crown', false, 'g1200', true),
      lapStep('pol', 'copper polishing lap', '<p>The <b>copper polishing lap</b>, freshly charged.</p>'),
      passStep('Part 7 · Crown & table', 'Polish the crown and the table', '<p>On the <b>POLISH</b> page: <b>Load Crown Data → Polish Crown</b>, then <b>Polish Table</b>. The table is the biggest facet and the one everyone looks at — take your time setting the stone for it.</p>', 'polish', 'crown', true, 'pol', true),
      /* ── finish ── */
      { part: 'Finished', t: 'Take it off the dop', next: true,
        d: '<p>Power down with the <b>index at 96</b>. Take the dop out of the collet. Release the stone: warm the dop wax, or soak super glue / epoxy in acetone. Clean it, and look at it under a light — every facet meeting at a point, mirror-polished.</p>'
          + '<p><b>What you just did:</b> about <b>' + '60–90' + ' minutes of your own hands-on work</b> (dopping, setting the stone at each angle, laps, transfer). Every angle, index, depth and swipe was exactly the same on every facet and every lap. That is what takes years of practice by hand.</p>'
          + '<div class="why"><b>Keep going:</b> try a different design, or switch to 💎 <b>Production</b> to cut a real rough from your inventory on your own Gem Bot. The <a href="./gembot-manual.html" target="_blank" style="color:#9fd0ff">Gem Bot User Manual</a> has every button in detail.</div>' }
    ];

    var card = host; card.style.display = 'block';
    function draw2() { var nb = card.querySelector('#co-next'); if (nb) nb.disabled = !canNext(); }
    function canNext() { var st = STEPS[cur]; return !!(st.next || (st.wait && st.wait())); }
    function markFor(st) { return st.mark || null; }
    function apply() {
      var st = STEPS[cur], dyn = st.now ? st.now() : null, sel = dyn ? dyn[1] : (st.hl || '');
      if (st.wait && st.wait()) sel = '';
      if (NX.state.hl !== sel) NX.highlight(sel);
      env.markParts(st.wait && st.wait() ? null : markFor(st));
      d.querySelectorAll('.cohl').forEach(function (e) { if (!st.hlx || !e.matches(st.hlx)) e.classList.remove('cohl'); });
      if (st.hlx && !(st.wait && st.wait())) { var hx = d.querySelector(st.hlx); if (hx) hx.classList.add('cohl'); }
      var nowEl = card.querySelector('#co-now'), done = st.wait && st.wait();
      if (nowEl) { if (done) { nowEl.className = 'now ok'; nowEl.innerHTML = '✔ Done' + (st.next ? '' : ' — next step coming up…'); }
        else if (dyn) { nowEl.className = 'now'; nowEl.innerHTML = '👉 ' + dyn[0]; } else if (st.wait) { nowEl.className = 'now'; nowEl.innerHTML = '👉 ' + (st.hl ? 'Press the glowing button.' : st.mark ? 'Click the glowing part on the 3D machine.' : 'Waiting for you…'); } else nowEl.style.display = 'none'; }
      draw2();
      if (done && !st.next) { if (!okT) okT = Date.now(); else if (Date.now() - okT > 900) go(cur + 1); } else okT = 0;
    }
    function go(n) {
      if (n >= STEPS.length) return end(true);
      cur = Math.max(0, n); okT = 0; var st = STEPS[cur];
      card.innerHTML = '<div class="ch"><span>🎓 GUIDED PRACTICE · ' + esc(st.part.toUpperCase()) + ' · ' + (cur + 1) + ' / ' + STEPS.length + '</span><button class="cx" id="co-x" title="End guided practice">✕</button></div><div class="cbar"><i style="width:' + ((cur + 1) / STEPS.length * 100).toFixed(1) + '%"></i></div>'
        + '<h4>' + esc(st.t) + '</h4><div class="cb">' + st.d + '</div><div class="now" id="co-now"></div>'
        + '<div class="cf"><button id="co-back"' + (cur ? '' : ' disabled') + '>◀ Back</button>' + (st.next ? '<button class="go" id="co-next">Next ▶</button>' : '<button id="co-skip" title="Skip this step">Skip ▷</button>')
        + (st.tech ? '<button id="co-tech">🤖 Let a technician do it</button>' : '') + (st.speed ? '<button data-sp="1">1×</button><button data-sp="20">⏩ 20×</button><button data-sp="60">⏩ 60×</button>' : '') + '</div>';
      card.querySelector('#co-x').onclick = function () { end(false); };
      card.querySelector('#co-back').onclick = function () { go(cur - 1); };
      var nb = card.querySelector('#co-next'); if (nb) nb.onclick = function () { if (canNext()) go(cur + 1); };
      var sk = card.querySelector('#co-skip'); if (sk) sk.onclick = function () { go(cur + 1); };
      var tb = card.querySelector('#co-tech'); if (tb) tb.onclick = function () { st.tech(); };
      card.querySelectorAll('[data-sp]').forEach(function (b) { b.onclick = function () { env.setSpeed(+b.getAttribute('data-sp')); }; });
      if (!st.speed && M.speed > 1) env.setSpeed(1);
      if (st.enter) try { st.enter(); } catch (_) {}
      card.scrollIntoView && card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      apply();
    }
    function end(fin) { alive = false; clearInterval(tick); NX.highlight(''); env.markParts(null); env.hideDop(false); d.querySelectorAll('.cohl').forEach(function (e) { e.classList.remove('cohl'); });
      card.innerHTML = fin ? '<div class="ch"><span>🎓 GUIDED PRACTICE</span><button class="cx" id="co-x">✕</button></div><h4>🎉 You cut a whole stone!</h4><div class="cb">Run it again any time with 🎓 Guided practice.</div>' : ''; card.style.display = fin ? 'block' : 'none';
      var x = card.querySelector('#co-x'); if (x) x.onclick = function () { card.style.display = 'none'; };
      if (env.onEnd) env.onEnd(); }
    NX.onAct(function () { if (alive) setTimeout(apply, 30); });
    tick = setInterval(function () { if (!alive) return; if (!card.isConnected) { alive = false; clearInterval(tick); return; } apply(); }, 400);
    env.reset(); go(0);
    return { end: function () { end(false); }, go: go };
  }
  w.TMGemBotCoach = { start: start };
})(window, document);
