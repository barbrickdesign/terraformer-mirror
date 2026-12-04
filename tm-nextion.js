/* ─────────────────────────────────────────────────────────────────────────────
   tm-nextion.js — the Gem Bot's 7" Nextion touch screen (800×480), rebuilt page for page from the real
   HMI screenshots in the Gem Bot User Manual: the same frame artwork, titles, buttons, number boxes,
   number pad, angle-control line, 96-tooth index wheel, X/Y pad, step slider and nav bar, at the same
   positions. Pages: TO DO, Settings, Switch Test, Home Machine, Manual Controls, Chuck / Dop / Rough
   Calibration, Design (+ enlarged preview), Crown / Girdle / Pavilion data, Preform, Cut and Polish.
   Real numbers: X/Y step = 0.018 mm, angle step = 0.36° (5:1 planetary, 1000 steps / 360°),
   96-step index, step slider 1–70, default cut = 1 step down × 8 swipes (0.144 mm), 80-step swipe
   travel, 50 steps up between facets, 600 steps right for an angle change.
   It drives the same one-axis-at-a-time Motion engine as the rest of the game (tm-gembot.js).
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMNextion) return;
  var STEP = 0.000018, ANG = 0.36;
  var TABS = ['SETTINGS', 'DESIGN', 'PREFORM', 'CUT', 'POLISH'];
  var SETTINGS = [['switch', 'Switch Test'], ['homem', 'Home'], ['manual', 'Manual Control'], ['chuck', 'Chuck Calibration'], ['dop', 'Dop Calibration'], ['rough', 'Rough Calibration']];
  var CAL = {
    chuck: ['CHUCK CALIBRATION', 'Instructions for Chuck Calibration', ['Step 1: Set angle to 90 Degrees', 'Step 2: Set your chuck to the edge of the wheel as shown below', 'Step 3: Press the Start Calibration Button and watch the magic happen']],
    dop: ['DOP CALIBRATION', 'Instructions for Dop Length Calibration', ['Step 1: Set angle to 90 Degrees', 'Step 2: Insert your dop stick as far back as it will go', 'Step 3: Set your dop stick to the edge of the wheel', 'Step 4: Press the Start Calibration Button and watch the magic happen']],
    rough: ['ROUGH CALIBRATION', 'Instructions for Rough Length Calibration', ['Step 1: Set angle to 90 Degrees', 'Step 2: Insert your dop stick w/rough as far back as it will go', 'Step 3: Set your dop stick w/rough to the edge of the wheel', 'Step 4: Press the Start Calibration Button and watch the magic happen']],
  };
  var SW = [['angle', 'Angle Set Switch:'], ['y', 'Y Axis Switch:'], ['x', 'X Axis Switch:']];   // the order the program checks them in
  // the shapes the real screen lists first ("Free Cuttable Shapes")
  var SHAPE_ORDER = ['round', 'square-emerald', 'square-antique-cushion', 'heart', 'square', 'cushion-triangle', 'triangle', 'old-mine', 'octagon', 'hexagon', 'pentagon', 'star', 'cut-corner-triangle', 'heptagon', 'nonagon', 'decagon', 'undecagon', 'dodecagon'];
  var MONO = "'MS Gothic','Noto Sans Mono','DejaVu Sans Mono',Consolas,monospace";
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function css() {
    if (d.getElementById('tmnx-css')) return; var s = d.createElement('style'); s.id = 'tmnx-css';
    var FR = w.TM_NX_FRAME || './images/nextion-frame.webp';
    s.textContent = [
      /* the screen is laid out at the real 7" Nextion size (800×480) and scaled to fit, so it looks the same on every device */
      '.nxwrap{position:relative;width:100%;aspect-ratio:5/3;overflow:hidden;border-radius:10px;background:#000;box-shadow:0 0 0 3px #111,0 0 0 5px #2a2f38,0 0 18px rgba(40,120,255,.25)}',
      '.nxwrap>.nxs{position:absolute;left:0;top:0;transform-origin:0 0}',
      '.nxwrap>.nxfs{position:absolute;right:3px;bottom:3px;z-index:30;width:28px;height:28px;border-radius:7px;border:1px solid #6f9cff;background:rgba(20,50,140,.75);color:#fff;font:700 15px/1 system-ui;cursor:pointer;padding:0;opacity:.8}',
      '.nxwrap.fs{position:fixed;left:50%;top:50%;z-index:100900;aspect-ratio:auto;box-shadow:0 0 0 4px #111,0 0 0 6px #2a2f38,0 0 40px rgba(40,120,255,.4)}',
      '.nxfs-bg{position:fixed;inset:0;z-index:100890;background:rgba(0,0,0,.92)}',
      '.nxs{width:800px;height:480px;background:#000 url("' + FR + '") 0 0/800px 480px no-repeat;color:#fff;font:14px/1.15 Arial,Helvetica,sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none}',
      '.nxs *{box-sizing:border-box}',
      '.nxs .t{position:absolute;white-space:nowrap}',
      '.nxs .ttl{left:0;top:13px;width:800px;text-align:center;font:30px/1 ' + MONO + ';letter-spacing:1px}',
      '.nxs .mono{font-family:' + MONO + '}',
      '.nxs .b{position:absolute;border:0;border-radius:0;background:#2276b2;color:#fff;font:14px/1.1 Arial,Helvetica,sans-serif;cursor:pointer;padding:0 2px;margin:0;display:flex;align-items:center;justify-content:center;text-align:center;min-height:0}',
      '.nxs .b.lt{background:#7cade1}.nxs .b.sel{background:#8fb6e2}.nxs .b.g{background:#2e9a4e}.nxs .b.g.sel{background:#5cc47a}.nxs .b.big{font-size:30px}.nxs .b:disabled{opacity:.45;cursor:default}',
      '.nxs .nb{position:absolute;background:#fff;color:#000;font:bold 14px Arial,sans-serif;display:flex;align-items:center;justify-content:center;cursor:pointer}.nxs .nb.dis{cursor:default}',
      '.nxs .tog{position:absolute;border-radius:16px;background:#c6c4c7;color:#000;font:14px Arial,sans-serif;cursor:pointer}.nxs .tog i{position:absolute;left:2px;top:2px;bottom:2px;width:26px;border-radius:50%;background:#fff}.nxs .tog span{position:absolute;right:14px;top:50%;transform:translateY(-50%)}.nxs .tog.on{background:#2276b2;color:#fff}.nxs .tog.on i{left:auto;right:2px}.nxs .tog.on span{right:auto;left:14px}',
      '.nxs .rad{position:absolute;width:20px;height:20px;border-radius:50%;background:#7cade1;cursor:pointer}.nxs .rad.on::after{content:"";position:absolute;left:5px;top:5px;width:10px;height:10px;border-radius:50%;background:#3dff6a}',
      '.nxs .ln{position:absolute;background:#7cade1}.nxs .ball{position:absolute;width:8px;height:8px;border-radius:50%;background:#fff}',
      '.nxs .ns{scrollbar-width:none}.nxs .ns::-webkit-scrollbar{display:none}',
      '.nxs .tbl{position:absolute;overflow-y:auto;overflow-x:hidden;background:#000}.nxs .tbl .r{display:flex;cursor:pointer}.nxs .tbl .r div{width:92px;height:32px;background:#fff;color:#000;border:1px solid #bbb;display:flex;align-items:center;justify-content:center;font-size:14px}.nxs .tbl .r.sel div{background:#0000ff;color:#fff}',
      '.nxs .kp{position:absolute;background:#3c3c3c;border:2px solid #2d8cd0;z-index:20}.nxs .kp .k{position:absolute;background:#3c3c3c;border:1px solid #4aa3e0;color:#fff;font:22px "Times New Roman",serif;display:flex;align-items:center;justify-content:center;cursor:pointer}.nxs .kp .dsp{position:absolute;background:#fff;color:#000;font:22px "Times New Roman",serif;padding:0 6px;display:flex;align-items:center}',
      '.nxs .hl{outline:3px solid #ffd84a;outline-offset:1px;box-shadow:0 0 16px 4px rgba(255,216,74,.75);z-index:15;animation:nxhl 1.1s ease-in-out infinite}',
      '@keyframes nxhl{50%{outline-color:#fff;box-shadow:0 0 26px 8px rgba(255,216,74,.4)}}',
      '.nxs .blink{animation:nxbl 1s steps(2,start) infinite}@keyframes nxbl{to{visibility:hidden}}',
      '.nxs select.dd,#tmgb .nxs select.dd{position:absolute;margin:0!important;padding:0 26px 0 8px!important;border:0!important;border-radius:7px!important;background:#fff!important;color:#000!important;font:14px Arial,sans-serif!important;text-align:center;text-align-last:center;-webkit-appearance:none;appearance:none;cursor:pointer}',
      '.nxs .ddv{position:absolute;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:7px solid #999;pointer-events:none}',
      '.nxs input.sl,#tmgb .nxs input.sl{position:absolute;-webkit-appearance:none;appearance:none;height:28px!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;cursor:pointer}',
      '.nxs input.sl::-webkit-slider-runnable-track{height:8px;border-radius:4px;background:#2276b2}.nxs input.sl::-moz-range-track{height:8px;border-radius:4px;background:#2276b2}',
      '.nxs input.sl::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;margin-top:-10px;border-radius:50%;background:#f00;border:0}.nxs input.sl::-moz-range-thumb{width:28px;height:28px;border-radius:50%;background:#f00;border:0}'
    ].join('');
    d.head.appendChild(s);
  }

  /* mount(container, ctx) — ctx: { M (Motion), PP (model parts), setLcd(lines), GB, MOT, contact, seqHome, getJSON, DZ, lap(), design: {slug, shape, d} | null } */
  function mount(el, ctx) {
    css();
    var M = ctx.M, MOT = ctx.MOT, contact = ctx.contact;
    var S;
    function fresh(keep) {
      S = { page: 'home', tab: 0, set: 0, done: { calib: true },   // every Gem Bot leaves the shop calibrated by a technician
        homed: false, homedOnce: false, checked: false, homing: false, switches: null, swMsg: '', design: null, loaded: false, kind: null, list: [], facet: 0, saved: {},
        cut: { stepDown: 1, swipes: 8, stepsUp: 50, cycles: 1, travel: 80, angleSteps: 25 }, pol: { stepDown: 1, swipes: 2, stepsUp: 50, cycles: 1, travel: 80, angleSteps: 25 },
        speed: false, auto: false, big: false, stepVal: 1, phase: '', closed: false, info: 'Load Data for what you wish to cut.', cal: { chuck: true, dop: true, rough: true }, rev: false, sel: -1,
        preW: 25.5, preD: 15.9, startW: 10, endW: 9, pre: {}, lib: keep && keep.lib || null, shapeSel: null, shapeData: null, dA: 90, dI: 96, kp: null, hl: '', passLog: [] };
    }
    fresh();
    M.s.stock = M.s.stock || 0.0015;   // a rough stone on the dop until it's preformed
    var X0 = { x: MOT.xHome, y: MOT.yHome };
    // the touch screen's X / Y readouts count steps like the real xVar / yVar: 4200 / 3300 at home, 1000 / 1000 after CLOSE TO 0
    // (2100 / 1400 for big stones or at an angle), then ±1 per step
    var ANCH = { mx: MOT.xHome, my: MOT.yHome, lx: 4200, ly: 3300 };
    function anchor(lx, ly) { ANCH = { mx: M.s.x, my: M.s.y, lx: lx, ly: ly }; }
    function xLoc() { return Math.round(ANCH.lx - (ANCH.mx - M.s.x) / STEP); }
    function yLoc() { return Math.round(ANCH.ly - (ANCH.my - M.s.y) / STEP); }
    function atHomePos() { return Math.abs(M.s.x - MOT.xHome) < 0.0004 && Math.abs(M.s.y - MOT.yHome) < 0.0004; }
    function busy() { return M.busy(); }
    function run(cmds, after) { M.push(cmds.concat([{ t: 'fn', f: function () { if (after) after(); render(); } }])); render(); }
    function lcd(a, b, c, e) { ctx.setLcd([a || '', b || '', c || '', e || '']); }
    function toastInfo(m) { if (ctx.toast) ctx.toast(m); }
    function lapId() { return ctx.lap ? ctx.lap() : 'g600'; }
    function lapName() { return ({ g600: '600 Grit Lap', g1200: '1200 Grit Lap', g3000: '3000 Grit Lap', pol: 'Polish Lap' })[lapId()] || 'Lap'; }
    function todoRows() {
      var D = S.done, des = S.design;
      return [['1.Switch Test: ', D.switch ? 'Complete' : 'Incomplete', D.switch], ['2.Select Shape: ', des ? des.shape : 'Not Selected', !!des], ['3.Select Design: ', des ? des.name : 'Not Selected', !!des],
        ['4.Calibrate: ', D.calib ? 'Complete' : 'Incomplete', D.calib], ['5.Preform: ', D.preform ? 'Complete' : 'Incomplete', D.preform], ['6.Cut: ', D.cut ? 'Complete' : 'Incomplete', D.cut], ['7.Polish: ', D.polish ? 'Complete' : 'Incomplete', D.polish]];
    }
    function kindTitle() { var k = S.kind || 'data'; return k.charAt(0).toUpperCase() + k.slice(1); }
    function title() { return ({ home: 'TO DO', settings: 'SETTINGS', switch: 'SWITCH TEST', homem: 'HOME MACHINE', manual: 'MANUAL CONTROLS', chuck: 'CHUCK CALIBRATION', dop: 'DOP CALIBRATION', rough: 'ROUGH CALIBRATION', design: 'DESIGN', preview: 'DESIGN', data: kindTitle(), preform: 'PREFORM', pstart: 'PREFORM', cut: 'CUT', polish: 'POLISH' })[S.page]; }
    function screen3d() {   // mirror onto the 3D model's screen
      if (!ctx.PP) return; var rows;
      if (S.page === 'home') rows = todoRows().map(function (r) { return r[0] + r[1]; });
      else rows = ['#' + title(), S.info || '', S.page === 'cut' || S.page === 'polish' ? (S.list.length ? 'Facet ' + (S.facet + 1) + ' of ' + S.list.length : '') : '', 'X ' + xLoc() + '  Y ' + yLoc() + '  ' + M.s.a.toFixed(2) + '°  I ' + Math.round(M.s.i)];
      ctx.PP.setTodo(rows, TABS[S.tab]);
    }

    /* ── drawing helpers: everything is placed at its pixel position on the 800×480 screen ── */
    function bx(x, y, wd, ht) { return 'left:' + x + 'px;top:' + y + 'px;width:' + wd + 'px;height:' + ht + 'px;'; }
    function T(x, y, html, st) { return '<div class="t" style="left:' + x + 'px;top:' + y + 'px;' + (st || '') + '">' + html + '</div>'; }
    function TC(cx, y, wd, html, st) { return '<div class="t" style="left:' + (cx - wd / 2) + 'px;top:' + y + 'px;width:' + wd + 'px;text-align:center;white-space:normal;' + (st || '') + '">' + html + '</div>'; }
    function B(x, y, wd, ht, label, a, cls, dis, st) { return '<button class="b ' + (cls || '') + '" data-a="' + a + '" style="' + bx(x, y, wd, ht) + (st || '') + '"' + (dis ? ' disabled' : '') + '>' + label + '</button>'; }
    function NB(x, y, wd, ht, val, key, dis) { return '<div class="nb' + (dis ? ' dis' : '') + '"' + (dis ? '' : ' data-a="kpo:' + key + '"') + ' style="' + bx(x, y, wd, ht) + '">' + esc(val) + '</div>'; }
    function tog(x, y, wd, ht, on, a) { return '<div class="tog' + (on ? ' on' : '') + '" data-a="' + a + '" style="' + bx(x, y, wd, ht) + '"><i style="width:' + (ht - 4) + 'px"></i><span>' + (on ? 'True' : 'False') + '</span></div>'; }
    function rad(x, y, on, a) { return '<div class="rad' + (on ? ' on' : '') + '" data-a="' + a + '" style="left:' + x + 'px;top:' + y + 'px"></div>'; }
    function chev(dir, h) { h = h || 34; return '<svg width="' + Math.round(h * 0.6) + '" height="' + h + '" viewBox="0 0 20 34"><path d="' + (dir < 0 ? 'M17 2 L3 17 L17 32' : 'M3 2 L17 17 L3 32') + '" stroke="#fff" stroke-width="2.2" fill="none"/></svg>'; }
    function hdr(opt) { opt = opt || {}; var sy = opt.sy || 51;
      return '<div class="t ttl">' + esc(opt.title || title()) + '</div>' + TC(opt.sx || 222, sy, 180, esc(S.design ? S.design.shape : 'Shape')) + TC(opt.dx || 565, sy, 180, esc(S.design ? S.design.name : 'Design'))
        + (opt.exit ? B(28, 26, 50, 50, 'X', 'x', 'big', false, 'font-family:Arial') : ''); }
    function nav() { return B(10, 418, 86, 62, chev(-1), 'tab-') + TABS.map(function (t, i) { return B(Math.round(110 + i * 119.5), 441, 100, 30, t, 'go:' + t.toLowerCase(), i === S.tab ? 'sel' : ''); }).join('') + B(704, 418, 86, 62, chev(1), 'tab+'); }
    function slider(x, y) { return '<input class="sl" type="range" min="1" max="70" value="' + S.stepVal + '" data-in="stepVal" title="Steps per button press (1–70)" style="' + bx((x || 153) - 6, (y || 422) + 4, 516, 28) + '">'; }
    function wifi() { return '<svg style="position:absolute;left:722px;top:14px" width="52" height="50" viewBox="0 0 52 50"><g fill="none" stroke="#e01010" stroke-width="5" stroke-linecap="round"><path d="M10 40 A30 30 0 0 1 40 10"/><path d="M18 40 A22 22 0 0 1 40 18"/><path d="M26 40 A14 14 0 0 1 40 26"/></g><circle cx="40" cy="40" r="5" fill="#e01010"/></svg>' + T(729, 72, 'WIFI', 'color:#e01010;font-size:13px'); }
    // positions of each page's controls, taken from the real HMI (07/24/2026 project)
    var LAY = {
      home:   { xl: [165, 123, 476], yl: [624, 130, 230], g: [265, 230], gear: [394, 233], al: [211, 301], av: [273, 301], ab: [197, 321], il: [349, 301], iv: [409, 301], ib: [342, 321], loc: [473, 142, 568], pad: [462, 214] },
      manual: { xl: [161, 123, 476], yl: [620, 130, 230], g: [253, 218], gear: [382, 221], al: [199, 289], av: [261, 289], ab: [197, 316], il: [337, 289], iv: [397, 289], ib: [341, 316], loc: [469, 142, 564], pad: [462, 209] },
      cut:    { xl: [163, 117, 476], yl: [622, 124, 230], g: [255, 212], gear: [384, 215], al: [201, 283], av: [263, 283], ab: [199, 310], il: [339, 283], iv: [399, 283], ib: [344, 311], loc: [471, 136, 566], pad: [464, 203] },
      pre:    { xl: [158, 106, 486], yl: [627, 113, 249], g: [253, 214], gear: [386, 218], al: [199, 285], av: [261, 285], ab: [197, 312], il: [341, 286], iv: [401, 286], ib: [346, 313], loc: [672, 299, 743], pad: [474, 221], lw: 81 }
    };
    function BX(x, y, wd, ht, html, st) { return '<div class="t" style="' + bx(x, y, wd, ht) + 'display:flex;align-items:center;justify-content:center;' + (st || '') + '">' + html + '</div>'; }
    function ctlLines(L) {   // the xControl (top) and yControl (right) sliders, with a white ball for the stone's X and Y
      var fx = Math.max(0, Math.min(1, xLoc() / 4200)), fy = Math.max(0, Math.min(1, 1 - yLoc() / 3300)), a = L.xl, b = L.yl;
      return '<div class="ln" style="' + bx(a[0], a[1] + 12, a[2], 4) + '"></div><div class="ball" style="left:' + (a[0] + fx * (a[2] - 8)).toFixed(0) + 'px;top:' + (a[1] + 10) + 'px"></div>'
        + '<div class="ln" style="' + bx(b[0] + 10, b[1], 4, b[2]) + '"></div><div class="ball" style="left:' + (b[0] + 8) + 'px;top:' + (b[1] + fy * (b[2] - 8)).toFixed(0) + 'px"></div>'; }
    function angleG(cx, cy) {   // the AngleControl gauge: a needle for the quill arm (level at 90°, straight down at 0°), red pivot
      var a = M.s.a * Math.PI / 180, dx = -Math.sin(a), dy = Math.cos(a);
      return '<svg style="position:absolute;left:' + (cx - 64) + 'px;top:' + (cy - 64) + 'px" width="128" height="128" viewBox="-64 -64 128 128"><line x1="0" y1="0" x2="31" y2="0" stroke="#bfc6d0" stroke-width="2"/><line x1="' + (dx * 57).toFixed(1) + '" y1="' + (dy * 57).toFixed(1) + '" x2="0" y2="0" stroke="#7baede" stroke-width="2"/><circle r="5" fill="#f00"/></svg>'; }
    function gearG(cx, cy) {   // the 96-tooth index wheel with its red needle and 96 / 24 / 48 / 72 marks; tap the hub to reverse
      var ir = Math.round(M.s.i), rot = ((ir % 96) / 96 * 360).toFixed(2), teeth = '';
      for (var k = 0; k < 96; k++) { var t = k / 96 * Math.PI * 2; teeth += 'M' + (Math.sin(t) * 40).toFixed(1) + ' ' + (-Math.cos(t) * 40).toFixed(1) + 'L' + (Math.sin(t) * 45).toFixed(1) + ' ' + (-Math.cos(t) * 45).toFixed(1); }
      return '<svg style="position:absolute;left:' + (cx - 75) + 'px;top:' + (cy - 75) + 'px" width="150" height="150" viewBox="-75 -75 150 150"><circle r="45" fill="#7e98b4"/><path d="' + teeth + '" stroke="#a7bad0" stroke-width="1.6"/><circle r="39" fill="#7893b0"/>'
        + '<g transform="rotate(' + rot + ')"><line x1="0" y1="0" x2="0" y2="-41" stroke="#f00" stroke-width="2"/></g><circle r="9" fill="' + (S.rev ? '#e98a1a' : '#2f6fc4') + '" data-a="rev" style="cursor:pointer"/>'
        + '<g fill="#f00" font-size="15" font-family="Arial" text-anchor="middle"><text x="4" y="-52">96</text><text x="66" y="2">24</text><text x="4" y="64">48</text><text x="-61" y="3">72</text></g></svg>'; }
    function pad(x, y, nbx, nby) { return B(x + 51, y, 50, 45, '^', 'y+') + B(x, y + 47, 50, 45, '&lt;', 'x-') + '<div class="nb dis" style="' + bx(nbx, nby, 40, 40) + 'font-weight:400">' + S.stepVal + '</div>' + B(x + 103, y + 47, 50, 45, '&gt;', 'x+') + B(x + 51, y + 95, 50, 45, 'v', 'y-'); }
    function locs(L) { var l = L.loc, w0 = L.lw || 112; return BX(l[0], l[1], w0, 30, 'X Location:') + BX(l[2], l[1] + 2, 60, 30, String(xLoc())) + BX(l[0] - 2, l[1] + 19, w0, 30, 'Y Location:') + BX(l[2] + 1, l[1] + 21, 60, 30, String(yLoc())); }
    function ctl(L) {   // the shared control cluster (Home Machine, Manual Controls, Preform, Cut / Polish once homing starts)
      L = L || LAY.cut; var pb = L.pad;
      return ctlLines(L) + angleG(L.g[0], L.g[1]) + gearG(L.gear[0], L.gear[1])
        + BX(L.al[0], L.al[1], 81, 30, 'Angle:') + BX(L.av[0], L.av[1], 49, 30, M.s.a.toFixed(2)) + B(L.ab[0], L.ab[1], 50, 45, '+', 'ang+', '', false, 'font-size:28px') + B(L.ab[0] + 64, L.ab[1], 50, 45, '−', 'ang-', '', false, 'font-size:28px')
        + BX(L.il[0], L.il[1], 76, 30, 'Index:') + BX(L.iv[0], L.iv[1], 39, 30, String(Math.round(M.s.i))) + B(L.ib[0], L.ib[1], 50, 45, '+', 'idx+', '', false, 'font-size:28px') + B(L.ib[0] + 62, L.ib[1], 50, 45, '−', 'idx-', '', false, 'font-size:28px')
        + locs(L) + pad(pb[0], pb[1], pb[0] + 56, pb[1] + 50); }
    function homeMsg(x, y) { var ok = S.homedOnce && !S.homing; return BX(x, y, 134, 24, S.homing ? 'HOMING' : ok ? 'HOME RAN!' : 'HOME NOT RAN!', 'color:' + (ok ? '#3dff6a' : '#f00')); }
    function keypad() {
      if (!S.kp) return ''; var K = function (x, y, wd, lab, a) { return '<div class="k" data-a="kp:' + a + '" style="' + bx(x, y, wd, 48) + '">' + lab + '</div>'; }, h = '';
      [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['0', '.', '-']].forEach(function (row, r) { row.forEach(function (c, i) { h += K(12 + i * 65, 75 + r * 55, 60, c, c); }); });
      return '<div class="kp" style="' + bx(264, 65, 216, 355) + '"><div class="t" style="left:6px;top:3px;font-size:14px">^_^</div><div class="t" data-a="kp:x" style="right:6px;top:1px;font:20px \'Times New Roman\',serif;cursor:pointer">X</div>'
        + '<div class="dsp" style="' + bx(12, 34, 190, 34) + '">' + esc(S.kp.v) + '</div>' + h + K(12, 295, 60, 'DEL', 'del') + K(77, 295, 125, 'OK', 'ok') + '</div>'; }

    /* ── pages ── */
    var P = {};
    P.home = function () { return T(18, 7, 'Version 7.21.2024', 'font-size:13px') + wifi() + hdr({ sy: 56, sx: 227, dx: 570 })
      + '<div class="t mono" style="left:170px;top:121px;font-size:27px;line-height:34px">' + todoRows().map(function (r) { return '<div' + (r[2] ? ' style="color:#7dff9a"' : '') + '>' + esc(r[0] + r[1]) + '</div>'; }).join('') + '</div>' + nav(); };
    P.settings = function () { return hdr({ exit: 1 }) + B(48, 186, 58, 60, chev(-1, 30), 'set-') + B(688, 186, 58, 60, chev(1, 30), 'set+')
      + SETTINGS.map(function (s, i) { return B([176, 338, 498][i % 3], i < 3 ? 122 : 198, 128, 50, s[1], 'open:' + s[0], (i === S.set ? 'sel ' : '') + (CAL[s[0]] ? 'g' : '')); }).join(''); };
    function swNext() { if (!S.switches) return null; for (var i = 0; i < SW.length; i++) if (!S.switches[SW[i][0]]) return SW[i][0]; return null; }
    P.switch = function () {
      var sw = S.switches, n = sw ? SW.filter(function (q) { return sw[q[0]]; }).length : 0, nx = swNext(), pct = Math.round(n / SW.length * 100);
      return hdr({ exit: 1 }) + SW.map(function (q, i) { var y = 121 + i * 41, ok = sw && sw[q[0]];
          return '<div class="t mono" style="left:120px;top:' + y + 'px;width:322px;text-align:right;font-size:28px">' + q[1] + '</div><div class="t mono' + (sw && nx === q[0] ? ' blink' : '') + '" style="left:445px;top:' + y + 'px;font-size:28px;color:' + (ok ? '#3dff6a' : '#f00') + '">' + (ok ? 'Working' : 'Press Switch') + '</div>'; }).join('')
        + T(175, 290, 'Switch Status: ' + (!sw ? 'Not Tested' : n === SW.length ? 'Complete' : 'Testing')) + T(440, 290, 'Progress:' + pct + '%')
        + B(165, 312, 185, 38, 'START TEST', 'swstart', '', !!sw && n < SW.length) + '<div style="position:absolute;' + bx(358, 318, 270, 28) + 'background:#2276b2"><div style="height:100%;width:' + pct + '%;background:#3dff6a"></div></div>'
        + (S.swMsg ? TC(400, 354, 470, esc(S.swMsg), 'font-size:13px;color:#ffd84a') : ''); };
    P.homem = function () { return hdr({ exit: 1 }) + B(0, 179, 110, 34, 'HOME', 'home', '', busy()) + (S.homedOnce && !S.checked ? B(0, 230, 110, 34, 'HOME CHECK', 'homecheck') : '')
      + ctl(LAY.home) + homeMsg(481, 185) + slider(151, 424); };
    P.manual = function () { return hdr({ exit: 1 }) + (S.homedOnce && !S.checked ? BX(0, 0, 134, 30, 'Press Home Check') : '')
      + B(1, 125, 110, 34, 'HOME CHECK', 'homecheck', '', !S.homedOnce) + B(2, 160, 110, 34, 'HOME', 'home', '', busy()) + (S.homedOnce && atHomePos() ? B(2, 197, 110, 34, 'CLOSE TO 0', 'close0', '', busy()) : '') + B(1, 233, 110, 34, 'SET 90 DEG.', 'set90', '', busy())
      + '<div class="t" style="' + bx(567, 0, 225, 51) + 'font-size:13px;line-height:17px;white-space:pre;text-align:center;padding-top:6px">Stone Width &gt;10mm? Max 45mm\n     Dop+Stone Length&gt;30mm?</div>' + tog(695, 55, 80, 30, S.big, 'big')
      + B(688, 163, 110, 34, 'ZERO Y&amp;INDX', 'zero') + B(688, 230, 110, 34, 'CUT', 'mcut', '', busy())
      + ctl(LAY.manual) + homeMsg(477, 185) + BX(351, 398, 100, 21, 'Step Interval', 'font-size:12px;background:#000') + slider(151, 419); };
    function calPage(k) { var c = CAL[k];   // positions from the HMI's chuck / dop / rough calibration pages
      return hdr({ exit: 1 }) + ctlLines({ xl: [162, 122, 476], yl: [621, 129, 230] })
        + BX(167, 137, 454, 30, esc(c[1]), 'font-size:13px') + c[2].map(function (t, i) { return BX(166, 159 + i * 22, 454, 30, esc(t), 'font-size:13px'); }).join('')
        + BX(170, 246, 290, 40, '✔ Calibrated by a technician before shipping —<br>nothing to do here.', 'font-size:12px;color:#3dff6a;line-height:15px')
        + B(9, 276, 110, 34, 'SET 90 DEG.', 'set90', '', busy()) + B(4, 313, 120, 50, 'Start Calibration', 'calstart:' + k, '', busy()) + B(473, 249, 120, 50, 'Next Cal Step', 'calnext:' + k)
        + '<div style="position:absolute;' + bx(187, 331, 131, 24) + 'background:#d8d8d8;color:#000;font-size:13px;text-align:center;line-height:24px">wheel</div><div style="position:absolute;' + bx(320, 309, 25, 22) + 'background:#8a8a8a"></div><div style="position:absolute;' + bx(346, 295, 28, 48) + 'background:#555"></div>'
        + BX(460, 313, 112, 30, 'X Location:') + BX(571, 315, 39, 30, String(xLoc())) + BX(458, 332, 112, 30, 'Y Location:') + BX(572, 334, 39, 30, String(yLoc()))
        + ['Chuck', 'Dop', 'Rough'].map(function (q, i) { return BX(3, [394, 419, 446][i], 162, 30, q + ' Cal: Complete', 'color:#3dff6a;justify-content:flex-start'); }).join('')
        + angleG(745, 116) + BX(687, 139, 81, 30, 'Angle:', 'font-size:13px') + BX(747, 141, 49, 29, M.s.a.toFixed(2), 'font-size:13px') + B(685, 166, 50, 45, '+', 'ang+', '', false, 'font-size:28px') + B(749, 166, 50, 45, '−', 'ang-', '', false, 'font-size:28px')
        + pad(645, 338, 701, 388) + BX(363, 410, 100, 21, 'Step Interval', 'font-size:12px;background:#000') + slider(163, 431); }
    P.chuck = function () { return calPage('chuck'); }; P.dop = function () { return calPage('dop'); }; P.rough = function () { return calPage('rough'); };
    function libShapes() { var L = (S.lib && S.lib.shapes) || [], one = function (s) { return ctx.oneToOne && ctx.oneToOne(s.slug); };
      return L.slice().sort(function (a, b) { var ia = SHAPE_ORDER.indexOf(a.slug), ib = SHAPE_ORDER.indexOf(b.slug); ia = ia < 0 ? (one(a) ? 50 : 99) : ia; ib = ib < 0 ? (one(b) ? 50 : 99) : ib; return ia - ib || a.shape.localeCompare(b.shape); }); }
    P.design = function () {
      var lib = S.lib, sh = S.shapeData, des = S.design, h = hdr({ sy: 54 });
      if (!lib) return h + TC(400, 200, 400, 'Loading designs from the SD card…') + nav();
      var shapes = libShapes(), cut = shapes.filter(function (s) { return ctx.oneToOne && ctx.oneToOne(s.slug); }), tot = cut.reduce(function (a, s) { return a + (s.count || 0); }, 0);
      h += TC(398, 112, 480, S.shapeSel && sh ? esc(sh.shape) + ': ' + sh.designs.length + ' Cuttable Designs' : cut.length + ' Cuttable Shapes ' + tot + ' Free Designs Available', 'font-size:13px');
      h += '<select class="dd" data-in="shape" style="' + bx(158, 130, 243, 40) + '"><option value="">Shapes</option>' + shapes.map(function (s) { return '<option value="' + s.slug + '"' + (S.shapeSel === s.slug ? ' selected' : '') + '>' + esc(s.shape) + '</option>'; }).join('') + '</select><div class="ddv" style="left:383px;top:147px"></div>';
      if (S.shapeSel) h += sh ? '<select class="dd" data-in="design" style="' + bx(403, 130, 235, 40) + '"><option value="">' + esc(sh.shape) + ' Designs</option>' + sh.designs.map(function (x, i) { return '<option value="' + i + '"' + (des && des.slug === S.shapeSel && des.name === x.n ? ' selected' : '') + '>' + esc(x.n) + '</option>'; }).join('') + '</select><div class="ddv" style="left:620px;top:147px"></div>' : TC(520, 142, 230, 'Loading…');
      h += TC(278, 178, 240, 'Free Cuttable Shapes:', 'color:#4aa3ff;font-size:13px') + '<div class="t ns" style="' + bx(153, 198, 248, S.shapeSel && !(ctx.oneToOne && ctx.oneToOne(S.shapeSel)) ? 104 : 128) + 'overflow-y:auto;white-space:normal;font-size:13px;line-height:16px">' + cut.map(function (s, i) { return (i + 1) + '.' + esc(s.shape) + '-' + s.count + ' Designs'; }).join('<br>') + '</div>';
      if (S.shapeSel) h += ctx.oneToOne && ctx.oneToOne(S.shapeSel) ? T(150, 333, 'Shape Can Be Cut 96 Tooth Gear Index and L/W of 1', 'font-size:12px;color:#3dff6a')
        : '<div class="t" style="' + bx(150, 305, 490, 56) + 'white-space:normal;font-size:11.5px;line-height:14px;color:#ffb347">This shape isn\'t 1:1 in length and width — the real Gem Bot can\'t auto cut this outline yet. You can use the manual controls though to achieve the cut. You can still practice it and cut it in the game.</div>';
      h += B(676, 107, 112, 26, 'CUSTOM', 'custom', 'lt');
      if (des && des.d) h += '<img alt="" data-a="preview" src="' + ctx.DZ + 'img/' + des.d.id + '.webp" style="position:absolute;' + bx(683, 175, 107, 75) + 'object-fit:contain;background:#fff;cursor:pointer">' + TC(736, 258, 130, 'Click To Enlarge', 'font-size:12px');
      if (des) h += B(672, 284, 120, 28, 'Load Data', 'load');
      if (S.loaded) h += B(685, 318, 100, 28, 'Crown Data', 'data:crown') + B(685, 352, 100, 28, 'Girdle Data', 'data:girdle') + B(685, 387, 100, 28, 'Pavilion Data', 'data:pavilion');
      return h + nav();
    };
    P.preview = function () { var des = S.design; return hdr({ exit: 1, sy: 49 }) + (des && des.d ? '<img alt="" src="' + ctx.DZ + 'img/' + des.d.id + '.webp" style="position:absolute;' + bx(155, 117, 350, 233) + 'object-fit:contain;background:#fff">' : '') + nav(); };
    function kindList(k) {
      if (S.saved[k]) return S.saved[k].slice();
      var t = (S.design && S.design.d && S.design.d.t) || {}, out = [];
      Object.keys(t).forEach(function (sec) { (t[sec] || []).forEach(function (r) { if (r[1] == null) return; var gird = /^g/i.test(r[0]) && Math.abs(r[1] - 90) < 0.01, isPav = sec.indexOf('pav') === 0;
        if ((k === 'girdle' && gird) || (k === 'pavilion' && isPav && !gird) || (k === 'crown' && !isPav && !gird)) String(r[2] || '').split(/[-\s]+/).filter(Boolean).forEach(function (ix) { var n = parseInt(ix, 10); out.push({ tier: r[0], angle: r[1], idx: isFinite(n) ? ix : 'Table', n: isFinite(n) ? (n % 96 || 96) : 96 }); }); }); });
      return out;
    }
    P.data = function () { var L = S.list, f = S.sel >= 0 ? L[S.sel] : null;
      return hdr({ sy: 49, title: kindTitle() }) + T(255, 118, 'Info', 'font:30px/1 ' + MONO) + T(222, 168, 'Total Facets:&nbsp;&nbsp;&nbsp; ' + L.length) + T(220, 202, 'Selected Angle #&nbsp;&nbsp; ' + (f ? Math.round(f.angle * 100) : 0)) + T(223, 237, 'Selected Facet #&nbsp;&nbsp; ' + (S.sel + 1))
        + T(462, 118, 'Facet List', 'font:30px/1 ' + MONO) + '<div class="t" style="' + bx(453, 160, 92, 32) + 'background:#7cade1;display:flex;align-items:center;justify-content:center">Angle</div><div class="t" style="' + bx(545, 160, 92, 32) + 'background:#7cade1;display:flex;align-items:center;justify-content:center">Index</div>'
        + '<div class="tbl" style="' + bx(453, 192, 186, 166) + '">' + (L.length ? L.map(function (r, i) { return '<div class="r' + (i === S.sel ? ' sel' : '') + '" data-a="row:' + i + '"><div>' + Math.round(r.angle * 100) + '</div><div>' + esc(r.idx) + '</div></div>'; }).join('') : '<div style="color:#fff;padding:8px;font-size:13px;white-space:normal">No ' + esc(S.kind) + ' data in this design yet — add rows on the right.</div>') + '</div>'
        + T(700, 72, 'Angle:&nbsp; ' + S.dA.toFixed(2)) + B(678, 92, 48, 44, '+', 'da+', '', false, 'font-size:26px') + B(742, 92, 48, 44, '−', 'da-', '', false, 'font-size:26px') + B(686, 183, 98, 60, 'Save Data', 'dsave', 'lt')
        + T(700, 290, 'Index:&nbsp; ' + S.dI) + B(678, 312, 48, 44, '+', 'di+', '', false, 'font-size:26px') + B(742, 312, 48, 44, '−', 'di-', '', false, 'font-size:26px') + B(688, 374, 100, 28, 'Add Row', 'dadd', 'lt')
        + (S.sel >= 0 ? B(172, 317, 166, 30, 'Clear Selected Row', 'dclr', 'lt') : '') + B(348, 360, 98, 28, 'Cut', 'tocut', 'lt') + B(348, 394, 98, 28, 'Polish', 'topol', 'lt') + nav(); };

    /* Cut, Polish and Preform: the same screen. Once Set Home is pressed the controls fill the frame and the step slider
       takes the place of the menu bar until the job is done. */
    function inProc() { return /^(homing|moving|stone|reset|cutting|continue)$/.test(S.phase); }
    // INFO: four lines like the real todo1…todo4 (S.info uses \n between lines; long text is wrapped)
    function infoLines() { var out = []; String(S.info || '').split(/\n| · /).forEach(function (ln) { var words = ln.split(' '), cur = '';
        words.forEach(function (wd) { if ((cur + ' ' + wd).trim().length > 18 && cur) { out.push(cur); cur = wd; } else cur = (cur + ' ' + wd).trim(); }); out.push(cur); });
      return out.slice(0, 4); }
    function stoneBtnPos(reset) { // the real screen has three copies of this button; which one shows depends on Speed Cut / Auto Click
      if (S.speed && !S.auto) return reset ? [14, 362, 105, 55] : [13, 383, 105, 55];
      if (S.auto) return reset ? [685, 404, 105, 55] : [687, 350, 103, 55];
      return reset ? [686, 426, 105, 55] : [672, 425, 105, 55]; }
    function procBtns() { var ph = S.phase, h = '', p;
      if (ph === 'sethome') h += B(345, 366, 110, 30, 'Set Home', 'sethome', '', busy());
      if (ph === 'homing') h += B(345, 380, 110, 30, 'Home Set', 'homeset', '', busy());
      if ((ph === 'stone' || ph === 'reset') && !S.closed && atHomePos()) h += B(486, 351, 110, 34, 'CLOSE TO 0', 'close0', '', busy());
      if (ph === 'stone') { p = stoneBtnPos(false); h += B(p[0], p[1], p[2], p[3], 'Stone Set', 'stoneset', '', busy()); }
      if (ph === 'reset') { p = stoneBtnPos(true); h += B(p[0], p[1], p[2], p[3], 'Stone Reset', 'stonereset', '', busy()); }
      if (ph === 'continue') { p = stoneBtnPos(false); h += B(p[0], p[1], p[2], p[3], 'Next Facet', 'cont'); }
      return h; }
    function rightCol() { var L = S.list, f = L[S.facet], h = '';
      if (L.length) h += BX(689, 67, 100, 30, 'DATA', 'font:30px/1 ' + MONO + ';color:#2f86d6') + BX(674, 106, 95, 30, 'Total Facets:') + BX(765, 105, 34, 30, String(L.length)) + BX(690, 134, 73, 30, 'Facet #') + NB(759, 129, 37, 30, S.facet + 1, 'facet', !!S.phase)
        + BX(690, 163, 73, 30, 'Angle #') + BX(763, 163, 37, 30, String(f ? Math.round(f.angle * 100) : 0), S._table ? 'color:#3dff6a' : '') + BX(690, 190, 73, 30, 'Index #') + BX(763, 189, 37, 30, f ? esc(f.idx) : '0', S._table ? 'color:#3dff6a' : '');
      h += BX(694, 217, 92, 30, 'INFO', 'font:30px/1 ' + MONO + ';color:#3dff6a') + infoLines().map(function (ln, i) { return BX([674, 671, 670, 672][i], [250, 273, 296, 319][i], 126, 30, esc(ln), 'font-size:13px'); }).join('');
      if (!S.closed) h += '<div class="t" style="' + bx(650, 340, 150, 41) + 'font-size:13px;line-height:17px;white-space:pre;padding-top:4px">Stone Width &gt; 10mm?\nDop Length  &gt; 30mm?</div>' + tog(688, 376, 96, 30, S.big, 'big');
      return h; }
    function cutPage(pol) {
      var c = pol ? S.pol : S.cut, n = c.stepDown * c.swipes, lock = !!S.phase, L = S.list, h = hdr({ sy: 48 });
      h += BX(4, 2, 112, 30, (pol ? 'Polish' : 'Cut') + ' Settings', 'color:#4aa3ff') + BX(108, 2, 259, 30, n + ' Steps Down = <span style="display:inline-block;width:62px"></span> mm of depth') + BX(224, 2, 51, 30, (n * 0.018).toFixed(4), 'color:#3dff6a')
        + BX(0, 29, 82, 30, 'Step Down') + NB(78, 28, 38, 30, c.stepDown, 'c:stepDown', lock) + BX(24, 48, 35, 24, 'X') + BX(1, 64, 82, 30, 'Swipes') + NB(78, 62, 37, 30, c.swipes, 'c:swipes', lock)
        + BX(244, 27, 64, 30, 'Steps up:') + NB(307, 29, 36, 30, c.stepsUp, 'c:stepsUp', lock)
        + BX(435, 0, 191, 30, 'Swipe Cycles Per Step Down') + NB(628, 0, 38, 30, c.cycles, 'c:cycles', lock) + BX(524, 26, 104, 30, 'Swipe Travel') + NB(628, 33, 38, 30, c.travel, 'c:travel', lock) + BX(666, 28, 66, 30, 'Steps')
        + BX(154, 130, 158, 30, 'Steps @ angle change:') + NB(311, 130, 36, 30, c.angleSteps, 'c:angleSteps', lock);
      if (!S.phase) { var cap = function (k) { return k.charAt(0).toUpperCase() + k.slice(1); }, verb = pol ? 'Polish ' : 'Cut ';
        h += B(-1, 95, 155, 30, 'Load Crown Data', 'ld:crown') + B(-2, 185, 148, 30, 'Load Girdle Data', 'ld:girdle') + B(0, 298, 155, 30, 'Load Pavilion Data', 'ld:pavilion') + B(13, 371, 110, 30, verb + 'Table', 'ld:table');
        if (L.length && S.kind && !S._table) { var pos = { crown: [8, 126], girdle: [3, 218], pavilion: [7, 330] }[S.kind]; if (pos) h += B(pos[0], pos[1], 138, 30, verb + cap(S.kind), 'cutgo'); }
        if (S.kind === 'girdle' && L.length) h += BX(150, 187, 82, 30, 'Start Width:') + NB(232, 185, 38, 30, S.startW, 'startW') + BX(268, 185, 45, 31, 'MM') + BX(148, 217, 86, 30, 'End Width:') + NB(232, 219, 37, 30, S.endW, 'endW') + BX(268, 219, 45, 31, 'MM'); }
      if (inProc()) h += ctl(LAY.cut);
      h += procBtns() + rightCol() + BX(346, 407, 106, 30, 'Speed Cut?') + rad(448, 413, S.speed, 'speed') + BX(496, 408, 106, 30, 'Auto Click?') + rad(603, 413, S.auto, 'auto');
      return h + (inProc() ? slider(153, 422) : nav()) + keypad();
    }
    P.cut = function () { return cutPage(false); }; P.polish = function () { return cutPage(true); };
    /* PREFORM: set the rough's width and the width you want (the two circles show them), then Start Preform */
    function circ(cx, cy, mm, col) { var d0 = Math.max(10, Math.min(142, Math.round(mm * 100 / 18))); return '<div style="position:absolute;' + bx(cx - 78, cy - 78, 156, 156) + 'border-radius:50%;border:3px solid #4f5c70;background:radial-gradient(circle at 40% 35%,#1b2333,#0a0d14)"></div><div style="position:absolute;' + bx(cx - d0 / 2, cy - d0 / 2, d0, d0) + 'border-radius:50%;background:radial-gradient(circle at 35% 30%,' + col + ',rgba(0,0,0,.4));box-shadow:0 0 10px ' + col + '"></div>'; }
    P.preform = function () {
      return hdr({ sy: 48 }) + BX(156, 114, 138, 30, 'Rough Stone Width:') + BX(285, 114, 58, 30, S.preW.toFixed(2)) + BX(332, 113, 40, 30, 'mm') + BX(454, 114, 100, 30, 'Desired Width:') + BX(548, 115, 51, 30, S.preD.toFixed(2)) + BX(593, 114, 40, 30, 'mm')
        + circ(258, 228, S.preW, '#9fd0ff') + circ(541, 228, S.preD, '#7dff9a')
        + B(340, 150, 50, 45, '+1', 'pw:1') + B(340, 262, 50, 45, '-1', 'pw:-1') + B(410, 150, 50, 45, '+1', 'pd:1') + B(410, 262, 50, 45, '-1', 'pd:-1')
        + B(183, 311, 50, 45, '+.1', 'pw:0.1') + B(287, 310, 50, 45, '-.1', 'pw:-0.1') + B(465, 310, 50, 45, '+.1', 'pd:0.1') + B(578, 310, 50, 45, '-.1', 'pd:-0.1')
        + B(350, 338, 102, 29, 'Start Preform', 'pf:start') + nav(); };
    /* preformStart: the numbered steps turn green as you do them */
    P.pstart = function () { var Q = S.pre || {}, gr = function (on) { return on ? 'color:#3dff6a' : ''; }, h = hdr({ sy: 48, title: 'PREFORM' }) + B(42, 42, 50, 50, 'X', 'x', 'big', false, 'font-family:Arial');
      h += '<div class="t" style="' + bx(560, 0, 235, 51) + 'font-size:13px;line-height:17px;white-space:pre;padding-top:6px">Stone Width &gt;10mm? Max 45mm\n     Dop+Stone Length&gt;30mm?</div>' + tog(700, 50, 80, 30, S.big, 'big')
        + BX(0, 127, 117, 30, '1.HOME', gr(Q.home)) + BX(175, 124, 138, 30, '2.SET ANGLE', gr(Q.ang)) + BX(320, 125, 138, 30, '3.SET INDEX', gr(Q.idx)) + BX(-3, 242, 117, 30, '4.MOVE CLOSE', gr(Q.close)) + BX(440, 123, 192, 30, '5.SET STONE- 600 Grit Lap', gr(Q.set)) + BX(330, 403, 138, 23, '7.START PREFORM', gr(Q.go))
        + BX(461, 143, 172, 34, 'Move stone so that it is', 'font-size:13px') + BX(461, 167, 172, 34, 'touching the wheel at its', 'font-size:13px') + BX(461, 192, 172, 34, 'longest point. Press Start.', 'font-size:13px')
        + B(1, 161, 110, 34, 'HOME', 'home', '', busy()) + (Q.home && atHomePos() && !Q.close ? B(1, 198, 110, 34, 'CLOSE TO 0', 'close0', '', busy()) : '') + B(1, 273, 110, 27, 'SET 90 DEG.', 'set90', '', busy())
        + ctl(LAY.pre) + homeMsg(678, 346);
      if (S.phase === 'cutting') h += BX(330, 365, 140, 29, 'Rounding…', 'color:#3dff6a');
      else if (Q.set) h += B(351, 365, 102, 29, 'Start', 'pgo', '', busy());
      else if (Q.home) h += B(350, 365, 102, 29, 'Stone Set', 'pset', '', busy());
      return h + slider(157, 424); };
    /* ── the machine moves ── */
    function homeSeq(after) { S.homing = true; S.info = 'HOMING'; run(ctx.seqHome(), function () { S.homing = false; S.homedOnce = true; S.homed = true; S.closed = false; anchor(4200, 3300); if (S.page === 'pstart') S.pre = { home: true }; if (after) after(); }); }
    function closeTo0() {   // from home only: one quick move left and down (1000 / 1000), or not so close (2100 / 1400) for big stones or at an angle
      if (!S.homedOnce || !atHomePos()) { S.info = 'Home the machine\nfirst — CLOSE TO 0\nworks from home'; render(); return; }
      var far = S.big || M.s.a < 89.9, c = contact(M.s.a, M.s.stock), gap = far ? 0.004 : 0.0015;
      S.info = far ? 'St Width >10mm\nD+S Len >30mm\nMoving Stone\nNot So Close To 0' : 'St Width <10mm\nD+S Len <30mm\nMoving Stone\nCloser to 0';
      lcd('Close to 0', 'Moving left…'); run([{ t: 'x', to: c.x + gap }, { t: 'y', to: c.y + gap * 1.5 }], function () { S.closed = true; anchor(far ? 2100 : 1000, far ? 1400 : 1000); if (S.page === 'pstart') S.pre.close = true;
        if (S.phase === 'stone' || S.phase === 'reset') S.info = 'Angle & Index Set\nSet Stone to wheel\n & Press\n' + (S.phase === 'stone' ? 'Stone Set' : 'Stone Reset'); lcd('Close to 0', 'Set stone to wheel'); });
    }
    function jog(axis, sg) {
      var n = S.stepVal * sg, M2 = M;
      if (axis === 'x' || axis === 'y') { var to = M2.s[axis] + n * STEP, c = contact(M2.s.a, M2.s.stock); if (axis === 'y' && Math.abs(M2.s.x - c.x) < 0.012 && to < c.y - 0.0004) to = c.y - 0.0004;   // the lap stops the stone
        var job = { t: axis, to: to, v: MOT.vyJog, then: render }; if (M2.prompt || !M2.busy()) { if (M2.prompt) M2.jog([job]); else run([job]); } }
    }
    function cutCfg() { return S.page === 'polish' ? S.pol : S.cut; }
    function facetCmds(f) {   // the Nextion cut loop for one facet
      var c = cutCfg(), out = [], v = MOT.vxSwipe * (S.speed ? 2 : 1), tr = c.travel * STEP, spin = f.angle < 0.5 ? 0.25 : 0;
      out.push({ t: 'lcd', l: [S.page === 'polish' ? '<    Polish Gem     ' : '<      Cut Gem     >', (S.kind || '') + ' tier ' + f.tier, 'Index ' + f.idx + '  ' + (S.facet + 1) + '/' + S.list.length, 'Angle: ' + f.angle.toFixed(2) + ' deg'] });
      for (var i = 0; i < c.swipes; i++) { out.push({ t: 'todo', r: ['step stone down'] }, { t: 'y', by: -c.stepDown * STEP }); for (var k = 0; k < c.cycles; k++) out.push({ t: 'todo', r: ['moving stone left'] }, { t: 'x', by: -tr, v: v, spin: spin }, { t: 'todo', r: ['moving stone right'] }, { t: 'x', by: tr, v: v, spin: spin }); }
      out.push({ t: 'todo', r: ['moving stone up', 'for swipes down'] }, { t: 'y', by: c.swipes * c.stepDown * STEP, v: 0.002 }, { t: 'y', by: c.stepsUp * STEP });
      return out;
    }
    function cutFacet() { var f = S.list[S.facet]; S.phase = 'cutting'; S.info = 'Watch the magic!'; run(facetCmds(f), afterFacet); }
    function afterFacet() {
      var c = cutCfg(), f = S.list[S.facet], nf = S.list[S.facet + 1];
      if (!nf) return finishCut();
      S.facet++;
      if (Math.abs(nf.angle - f.angle) > 0.001) {   // angle change: stone right off the wheel, angle, index, then back to the wheel
        S.phase = 'moving'; S.info = 'moving stone right\nangle change';
        var off = [{ t: 'y', by: c.angleSteps * STEP }, { t: 'x', by: 600 * STEP }, { t: 'a', to: nf.angle }, { t: 'i', to: nf.n }];
        if (S.auto) {   // Auto Click: the 2026 firmware brings the stone back to the wheel by itself ("Back To Wheel") and carries on
          var cc = contact(nf.angle, M.s.stock);
          run(off.concat([{ t: 'todo', r: ['moving stone left', 'angle change'] }, { t: 'x', to: cc.x }, { t: 'todo', r: ['moving stone down'] }, { t: 'y', to: cc.y }]), function () { S.phase = 'cutting'; S.info = 'Watch the magic!'; run(facetCmds(nf), afterFacet); });
          return;
        }
        run(off, function () { S.phase = 'reset'; S.closed = true; S.info = 'Set stone back\nto wheel and\npress\nStone Reset'; });
        return;
      }
      var next = function () { S.phase = 'cutting'; S.info = 'Watch the magic!'; run([{ t: 'i', to: nf.n }, { t: 'y', by: -c.stepsUp * STEP }].concat(facetCmds(nf)), afterFacet); };
      if (S.auto || S.speed) next(); else { S.phase = 'continue'; S.info = 'Continue Cut?'; render(); S._next = next; }
    }
    function finishCut() {
      var pol = S.page === 'polish', kind = S._table ? 'table' : S.kind, lap = lapId();
      S.phase = 'done'; S.info = (pol ? 'Polishing' : 'Cutting') + ' complete!\nSetting Angle to 90\nSetting Index to 96\nResetting Page';
      run([{ t: 'lap', on: false }].concat(ctx.seqHome(), [{ t: 'i', to: 96 }, { t: 'stone', st: pol ? { polished: true } : { rough: false } }]), function () { S.done[pol ? 'polish' : 'cut'] = true; S.phase = ''; S.facet = 0; S.closed = false; S.info = 'Reset complete!\n\nIndex to 96';
        S.passLog.push({ kind: kind, pol: pol, lap: lap, t: Date.now() });
        if (S.kind === 'pavilion' || S.kind === 'crown') { var pk = S.kind + (pol ? 'P' : 'C'); S.passes = S.passes || {}; S.passes[pk] = true; if (ctx.onPass) ctx.onPass(pk, S.passes); } });
    }
    function loadKind(k) {
      if (!S.design) { S.info = 'Select a design on the DESIGN page first.'; render(); return; }
      if ((k === 'crown' || k === 'table') && !M.s.flip && !S._xfering) {   // crown side: the stone has to be transferred first — the transfer jig does it
        S._xfering = true; S.info = 'Transfer jig: re-dopping the stone crown side out'; lcd('Transfer jig', 'Re-dopping the stone');
        run([{ t: 'lap', on: false }].concat(ctx.seqHome(), [{ t: 'xfer', dur: 30, to: 1 }]), function () { S._xfering = false; loadKind(k); }); return;
      }
      if (k === 'pavilion' && M.s.flip) { S.info = 'Stone is crown side out. Load Crown Data.'; render(); return; }
      S._table = k === 'table';
      if (k === 'table') { S.kind = 'crown'; S.list = kindList('crown').filter(function (f) { return f.angle < 0.5; }); if (!S.list.length) S.list = [{ tier: 'T', angle: 0, idx: 'Table', n: 96 }]; }
      else { S.kind = k; S.list = kindList(k).filter(function (f) { return k !== 'crown' || f.angle >= 0.5; }); }
      S.facet = 0; S.phase = ''; S.closed = false;
      if (k === 'table' && S.list.length) return act('cutgo');
      S.info = S.list.length ? 'Click ' + (S.page === 'polish' ? 'Polish ' : 'Cut ') + k.charAt(0).toUpperCase() + k.slice(1) : 'No ' + k + ' data\nin this design.';
      render();
    }
    function preform(kind) {   // preformGRound() at 90°, preformPRound() — a 45° cone to a center point
      var rot = Math.max(1, Math.round((S.preW - S.preD) * 56)), cone = kind === 'pp';
      if (!cone && M.s.flip) M.s.flip = 0;   // a new rough starts pavilion side out
      S.phase = 'cutting'; M.s.lap = true; M.s.grit = lapId(); S.info = cone ? 'Rounding the pavilion to a center point' : 'Rounding'; lcd(cone ? 'Rounding Girdle' : 'Rounding', 'Cycle # 1');
      run([{ t: 'round', dur: cone ? 480 : rot * 2.2, rps: cone ? 0.6 : 1.2, drop: Math.max(0, M.s.stock), steps: cone ? 2 : Math.min(rot, 120), lcd: cone ? 0 : rot }, { t: 'y', by: 0.0018, spin: 0.4 }, { t: 'lap', on: false }, { t: 'stone', st: { rough: false } }],
        function () { S.phase = ''; S.closed = false; S.pre = {};   // X & Y released — home again for the next pass
          if (cone) { S.done.preform = true; S.info = 'FINISHED CUTTING! Preform complete'; lcd('FINISHED CUTTING', 'X & Y Axis Released', 'Cut Again?', 'Press 1 to cut again'); }
          else { S.done.pg = true; S.info = 'Girdle round. Next: home, set 45°, preform the pavilion'; lcd('FINISHED CUTTING', 'X & Y Axis Released', 'Cut Again?', 'Press 1 to cut again'); }
          S.passLog.push({ kind: kind, pol: false, lap: lapId(), t: Date.now() }); });
    }

    /* ── input ── */
    var listeners = [];
    function act(a) { var r = act0(a); listeners.forEach(function (f) { try { f(a, S); } catch (_) {} }); return r; }
    function act0(a) {
      var p = a.split(':'), k = p[0], v = p.slice(1).join(':');
      if (k === 'kpo') { S.kp = { key: v, v: '' }; return render(); }
      if (k === 'kp') { var kp = S.kp; if (!kp) return; if (v === 'x') S.kp = null; else if (v === 'del') kp.v = kp.v.slice(0, -1); else if (v === 'ok') { S.kp = null; if (kp.v !== '' && !isNaN(+kp.v)) return inp(kp.key, kp.v); } else if (kp.v.length < 8) kp.v += v; return render(); }
      if (k === 'x' && S.page === 'pstart') { if (S.phase) return; S.page = 'preform'; return render(); }
      if (k === 'x') { S.kp = null; S.page = S.page === 'switch' || S.page === 'homem' || S.page === 'manual' || CAL[S.page] ? 'settings' : S.page === 'preview' || S.page === 'data' ? 'design' : 'home'; if (S.page === 'home') S.tab = 0; S.info = S.page === 'home' ? S.info : ''; return render(); }
      if (k === 'tab-' || k === 'tab+') { S.tab = (S.tab + (k === 'tab+' ? 1 : TABS.length - 1)) % TABS.length; if (S.page !== 'home') { S.page = TABS[S.tab].toLowerCase(); onOpen(); } return render(); }
      if (k === 'go') { S.tab = TABS.indexOf(v.toUpperCase()); S.page = v; onOpen(); return render(); }
      if (k === 'set-' || k === 'set+') { S.set = (S.set + (k === 'set+' ? 1 : SETTINGS.length - 1)) % SETTINGS.length; return render(); }
      if (k === 'open') { S.set = SETTINGS.findIndex(function (s) { return s[0] === v; }); S.page = v; S.info = ''; S.swMsg = ''; return render(); }
      if (k === 'swstart') { S.switches = {}; S.swMsg = 'Press the Angle Set Switch on the machine'; lcd('Switch Test', 'Press Angle Set', 'Switch'); return render(); }
      if (k === 'sw') { if (!S.switches) { S.swMsg = 'Press START TEST first'; return render(); } if (S.switches[v]) return; var want = swNext(), nm = function (q) { return ({ angle: 'Angle Set', y: 'Y Axis', x: 'X Axis' })[q] + ' Switch'; };
        if (v !== want) { S.swMsg = 'That is the ' + nm(v) + '. Press the ' + nm(want) + ' first'; lcd('Switch Test', 'Press ' + nm(want)); return render(); }
        S.switches[v] = true; var nx2 = swNext(); S.swMsg = nx2 ? nm(v) + ' working. Now press the ' + nm(nx2) : 'All switches working'; lcd('Switch Test', nm(v), 'Working');
        if (!nx2) { S.done.switch = true; lcd('Switch Test', 'Complete'); setTimeout(function () { if (S.page === 'switch') { S.page = 'settings'; render(); } }, 1400); } return render(); }
      if (k === 'home' || k === 'sethome') { if (busy()) return; S.checked = false; if (k === 'sethome') { S.phase = 'homing'; S.closed = false; } homeSeq(function () { if (k === 'sethome') S.info = 'Click home complete\nafter home function\nran'; }); return; }
      if (k === 'homecheck') { if (!S.homedOnce) return; S.checked = true; S.homed = true; S.info = 'Home check complete'; return render(); }
      if (k === 'homeset') { if (busy()) return; var f = S.list[S.facet]; S.homed = true; S.checked = true; S.phase = 'moving'; S.info = 'Home Complete!\n\nSetting Angle';
        run([{ t: 'fn', f: function () { S.info = 'Setting First Angle'; } }, { t: 'a', to: f.angle }, { t: 'fn', f: function () { S.info = 'Setting First Index\nTo Abort Cut\nSet Index to 96\nPower Down'; } }, { t: 'i', to: f.n }],
          function () { S.phase = 'stone'; S.closed = false; S.info = 'Angle & Index Set\nSet Stone to wheel\n & Press\nStone Set'; }); return; }
      if (k === 'close0') return closeTo0();
      if (k === 'set90') { if (busy()) return; run([{ t: 'y', by: 0.0009 }, { t: 'a', to: 88 }, { t: 'a', to: 90, v: 4 }], function () { lcd('', 'Home P Angle Set to 90'); }); return; }
      if (k === 'ang+' || k === 'ang-') { if (busy() && !M.prompt) return; if (S.page === 'pstart') S.pre.ang = true; var to = Math.max(0, Math.min(90, Math.round((M.s.a + (k === 'ang+' ? ANG : -ANG)) / ANG) * ANG)); if (k === 'ang+' && M.s.a > 89.9) to = 90; run([{ t: 'a', to: to }]); return; }
      if (k === 'idx+' || k === 'idx-') { if (busy()) return; if (S.page === 'pstart') S.pre.idx = true; var cur = Math.round(M.s.i), sg = (k === 'idx+' ? 1 : -1) * (S.rev ? -1 : 1), ni = cur + sg; if (ni > 96) ni = 1; if (ni < 1) ni = 96; if (cur === 96 && sg > 0) M.s.i = 0; if (cur === 1 && sg < 0) { M.s.i = 97; } run([{ t: 'i', to: ni }]); return; }
      if (k === 'rev') { S.rev = !S.rev; return render(); }
      if (k === 'x+' || k === 'x-' || k === 'y+' || k === 'y-') return jog(k[0], k[1] === '+' ? 1 : -1);
      if (k === 'big') { S.big = !S.big; if (S.page === 'cut' || S.page === 'polish') S.info = S.big ? 'St Width >10mm\nD+S Len >30mm\n\nNot So Close To 0' : 'St Width <10mm\nD+S Len <30mm\n\nCloser to 0'; return render(); }
      if (k === 'zero') { M.s.i = 96; S.info = 'Index set to 96 · Y zeroed'; lcd('Zero Y & Index', 'Index: 96'); return render(); }
      if (k === 'mcut') { if (busy()) return; var tr = 80 * STEP; run([{ t: 'x', by: -tr, v: MOT.vxSwipe }, { t: 'x', by: tr, v: MOT.vxSwipe }, { t: 'y', by: -STEP }]); return; }
      if (k === 'calstart') { if (busy()) return; S.info = 'Calibrating'; homeSeq(function () { S.cal[v] = true; }); return; }
      if (k === 'calnext') { S.page = v === 'chuck' ? 'dop' : v === 'dop' ? 'rough' : 'settings'; return render(); }
      if (k === 'custom') { S.kind = 'pavilion'; S.list = []; S.sel = -1; S.page = 'data'; S.info = 'Custom design: add rows'; return render(); }
      if (k === 'preview') { S.page = 'preview'; return render(); }
      if (k === 'load') { S.loaded = true; S.info = 'Data loaded from the SD card.'; return render(); }
      if (k === 'data') { S.kind = v; S.list = kindList(v); S.sel = -1; S.page = 'data'; return render(); }
      if (k === 'row') { S.sel = +v; var rw = S.list[S.sel]; if (rw) { S.dA = rw.angle; S.dI = rw.n; } return render(); }
      if (k === 'da+' || k === 'da-') { S.dA = Math.max(0, Math.min(90, Math.round((S.dA + (k === 'da+' ? 0.01 : -0.01) * 100) * 100) / 100)); return render(); }
      if (k === 'di+' || k === 'di-') { S.dI = ((S.dI - 1 + (k === 'di+' ? 1 : 95)) % 96) + 1; return render(); }
      if (k === 'dadd') { S.list.push({ tier: 'U', angle: S.dA, idx: String(S.dI), n: S.dI }); S.sel = S.list.length - 1; return render(); }
      if (k === 'dclr') { if (S.sel >= 0) S.list.splice(S.sel, 1); S.sel = -1; return render(); }
      if (k === 'dsave') { S.saved[S.kind] = S.list.slice(); S.info = 'Data saved'; return render(); }
      if (k === 'tocut' || k === 'topol') { var kd = S.kind; S.page = k === 'tocut' ? 'cut' : 'polish'; S.tab = TABS.indexOf(S.page.toUpperCase()); loadKind(kd); return; }
      if (k === 'ld') return loadKind(v);
      if (k === 'cutgo') { if (!S.list.length) return; S.phase = 'sethome'; S.facet = Math.min(S.facet, S.list.length - 1); S.info = 'Make sure first\nangle and index\nare correct\npress Start Cut'; return render(); }
      if (k === 'pw' || k === 'pd') { var dv = +v; if (k === 'pw') S.preW = Math.max(1, Math.min(45, Math.round((S.preW + dv) * 100) / 100)); else S.preD = Math.max(1, Math.min(S.preW, Math.round((S.preD + dv) * 100) / 100)); if (S.preD > S.preW) S.preD = S.preW; return render(); }
      if (k === 'pf' && v === 'start') { S.page = 'pstart'; S.pre = {}; S.phase = ''; S.kind = null; S.closed = false; lcd('600 Grit Lap', 'Position stone to', 'wheel', 'Press Start'); return render(); }
      if (k === 'pset') { if (busy()) return; if (!M.atContact()) { S.info = 'Stone not touching the wheel yet'; toastInfo('Move the stone so it touches the wheel at its longest point first.'); return render(); } S.pre.set = true; M.s.lap = true; M.s.grit = lapId(); lcd(lapName(), 'Stone set', 'Press Start'); return render(); }
      if (k === 'pgo') { if (busy() || !S.pre.set) return; S.pre.go = true; var cone = M.s.a < 89.5; S.kind = cone ? 'pp' : 'pg'; if (cone) M.s.stock = Math.max(M.s.stock, 0.0008); return preform(S.kind); }
      if (k === 'stoneset' || k === 'stonereset') { if (busy()) return; if (!M.atContact()) { S.info = 'Stone not at\nthe wheel yet'; toastInfo('Jog the stone left / down until it just touches the lap.'); return render(); }
        M.s.lap = true; M.s.grit = lapId(); lcd(lapName(), 'Stone set', 'Drip on · ~650 rpm'); if (S.page === 'preform') return preform(S.kind); return cutFacet(); }
      if (k === 'cont') { var nx = S._next; S._next = null; if (nx) nx(); return; }
      if (k === 'speed') { S.speed = !S.speed; return render(); }
      if (k === 'auto') { S.auto = !S.auto; return render(); }
    }
    function onOpen() {
      S.kp = null;
      if (S.page === 'design' && !S.lib) ctx.getJSON(ctx.DZ + 'index.json').then(function (r) { S.lib = r; if (S.shapeSel) loadShape(S.shapeSel); render(); }).catch(function () { S.info = 'Design library unavailable.'; render(); });
      if ((S.page === 'cut' || S.page === 'polish') && !S.phase) { if (S.kind === 'pg' || S.kind === 'pp') { S.kind = null; S.list = []; } S.info = S.list.length ? S.info : 'Load Data for what you wish to cut.'; }
      if (S.page === 'preform' && !S.phase) S.info = S.done.preform ? 'Preform complete' : S.done.pg ? 'Next: Preform Pavilion 45°' : 'Enter stone width. Press Preform Girdle';
    }
    function loadShape(slug) { S.shapeSel = slug; S.shapeData = null; render(); ctx.getJSON(ctx.DZ + slug + '.json').then(function (r) { S.shapeData = r; render(); }).catch(function () {}); }
    function inp(name, val) {
      if (name === 'stepVal') S.stepVal = Math.max(1, Math.min(70, +val || 1));
      else if (name === 'preW') S.preW = Math.max(1, Math.min(45, +val || 25.5));
      else if (name === 'preD') S.preD = Math.max(1, Math.min(S.preW, +val || 15.9));
      else if (name === 'shape') { if (val) loadShape(val); }
      else if (name === 'design') { var x = S.shapeData && S.shapeData.designs[+val]; if (x) { S.design = { slug: S.shapeSel, shape: S.shapeData.shape, name: x.n, d: x }; S.loaded = false; S.saved = {}; if (ctx.onDesign) ctx.onDesign(S.design); } }
      else if (name === 'startW') S.startW = Math.max(1, Math.min(45, +val || S.startW));
      else if (name === 'endW') S.endW = Math.max(1, Math.min(S.startW, +val || S.endW));
      else if (name === 'facet') S.facet = Math.max(0, Math.min(S.list.length - 1, (+val || 1) - 1));
      else if (name.indexOf('c:') === 0) { var c = cutCfg(), key = name.slice(2), lim = { stepDown: [1, 10], swipes: [1, 20], stepsUp: [1, 400], cycles: [1, 10], travel: [20, 800], angleSteps: [0, 200] }[key]; c[key] = Math.max(lim[0], Math.min(lim[1], Math.round(+val || lim[0]))); }
      listeners.forEach(function (f) { try { f('in:' + name, S); } catch (_) {} });
      render();
    }
    // the screen is laid out at 800×480 inside a wrapper that scales it to fit; ⛶ opens it full screen (turned sideways on an upright phone)
    el.classList.add('nxwrap'); el.innerHTML = '<div class="nxs"></div><button class="nxfs" title="Full screen">⛶</button>';
    var scr = el.firstChild, fsBtn = el.lastChild, fs = null;
    function fit() { if (!el.isConnected) return;
      if (fs) { var pw = w.innerWidth, ph = w.innerHeight, rot = ph > pw * 1.05, aw = rot ? ph : pw, ah = rot ? pw : ph, ww = Math.min(aw * 0.97, ah * 0.97 / 0.6);
        el.style.width = ww + 'px'; el.style.height = (ww * 0.6) + 'px'; el.style.transform = 'translate(-50%,-50%)' + (rot ? ' rotate(90deg)' : ''); }
      var k = el.clientWidth / 800; if (k > 0) scr.style.transform = 'scale(' + k + ')'; }
    function setFs(on) {
      if (on && !fs) { fs = { par: el.parentNode, next: el.nextSibling, bg: d.createElement('div') }; fs.bg.className = 'nxfs-bg'; fs.bg.onclick = function () { setFs(false); }; d.body.appendChild(fs.bg); d.body.appendChild(el); el.classList.add('fs'); fsBtn.textContent = '✕'; fsBtn.title = 'Exit full screen'; }
      else if (!on && fs) { var f0 = fs; fs = null; el.classList.remove('fs'); el.style.width = el.style.height = el.style.transform = ''; f0.bg.remove();
        if (f0.par && f0.par.isConnected) f0.par.insertBefore(el, f0.next && f0.next.parentNode === f0.par ? f0.next : null); else el.remove();
        fsBtn.textContent = '⛶'; fsBtn.title = 'Full screen'; }
      fit(); }
    fsBtn.onclick = function (e) { e.stopPropagation(); setFs(!fs); };
    if (w.ResizeObserver) new ResizeObserver(fit).observe(el); w.addEventListener('resize', fit); setTimeout(fit, 0); setTimeout(fit, 300);
    // taps are taken on pointer-up from the element that was pressed (the screen redraws while the machine moves, so a
    // click event could land on a redrawn element); hold a + / − / arrow button to repeat it while you watch the readout
    var hold = null, down = null;
    function stopHold() { if (hold) { clearTimeout(hold.to); clearInterval(hold.iv); } }
    el.addEventListener('pointerdown', function (e) { var t = e.target.closest('[data-a]'); if (!t || !el.contains(t) || t.disabled || t === fsBtn) { down = null; return; } var a = t.getAttribute('data-a');
      down = { a: a, x: e.clientX, y: e.clientY }; stopHold(); hold = null;
      if (/^(ang[+-]|idx[+-]|[xy][+-]|pw:|pd:)/.test(a)) { hold = { a: a, n: 0 }; hold.to = setTimeout(function () { hold.iv = setInterval(function () { hold.n++; act(a); }, 90); }, 450); } });
    el.addEventListener('pointerup', function (e) { var d0 = down, h0 = hold; down = null; stopHold(); hold = null;
      if (!d0 || (h0 && h0.n > 0) || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 14) return; act(d0.a); });
    ['pointercancel', 'pointerleave'].forEach(function (ev) { el.addEventListener(ev, function () { down = null; stopHold(); hold = null; }); });
    el.onchange = function (e) { var t = e.target.closest('[data-in]'); if (t) inp(t.getAttribute('data-in'), t.value); };
    el.oninput = function (e) { var t = e.target; if (t.getAttribute && t.getAttribute('data-in') === 'stepVal') { S.stepVal = +t.value; var c = scr.querySelector('.nb.dis[style*="font-weight:400"]'); if (c) c.textContent = S.stepVal; listeners.forEach(function (f) { try { f('in:stepVal', S); } catch (_) {} }); } };
    var lastSig = '';
    function render() {
      scr.innerHTML = (P[S.page] || P.home)();
      if (S.hl) { try { scr.querySelectorAll(S.hl).forEach(function (e) { e.classList.add('hl'); }); } catch (_) {} }
      fit(); screen3d(); lastSig = sig();
    }
    function sig() { return S.page + '|' + S.phase + '|' + S.info + '|' + S.hl + '|' + Math.round(M.s.x * 1e5) + '|' + Math.round(M.s.y * 1e5) + '|' + M.s.a.toFixed(2) + '|' + Math.round(M.s.i) + '|' + busy() + '|' + S.closed; }
    // keep readouts live (but don't redraw under the user's fingers while picking from a list or dragging the slider)
    var iv = setInterval(function () { if (fs && !(fs.par && fs.par.isConnected)) setFs(false); if (!el.isConnected) { clearInterval(iv); return; } if (el.contains(d.activeElement) && /SELECT/.test(d.activeElement.tagName)) return; if (sig() !== lastSig) render(); }, 300);
    if (ctx.design) S.design = ctx.design;
    render();
    return { get state() { return S; }, render: render, act: act, fullscreen: setFs, fit: fit, onAct: function (f) { listeners.push(f); },
      highlight: function (sel) { S.hl = sel || ''; render(); }, reset: function () { fresh(S); render(); } };
  }
  w.TMNextion = { mount: mount };
})(window, document);
