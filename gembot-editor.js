/* ─────────────────────────────────────────────────────────────────────────────
   gembot-editor.js — admin 🛠️ Gem Bot editor.
   The real 3D Gem Bot Mini from the game, arranged by hand:
     • click a part to select it · Shift-click to add/remove parts from the selection
     • right-click for Group / Ungroup / Rename / Duplicate / Hide — a group moves as one piece,
       and clicking any part of a group selects the whole group (Alt-click picks one part inside it)
     • drag to move (or rotate / resize), lock an X / Y / Z axis, snap to steps, or type exact values
     • hide built-in parts, add STL parts from the parts library or duplicate any part; attach added parts to
       the frame or a moving carriage so they travel with it
     • test the axes to check parts ride along · Save — every player's Gem Bot uses the saved look
   Moving parts changes how the machine looks, not its motion maths (lap height, stone reach).
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  function script(src) { return new Promise(function (ok, no) { var s = d.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('Could not load ' + src)); }; d.head.appendChild(s); }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var D2R = Math.PI / 180;
  var PARENT_LABEL = { frame: 'Frame (fixed)', xCar: 'X carriage (moves left/right)', yCar: 'Y mid platform (moves up/down)', pivot: 'Angle pivot (tilts)', index: 'Index spindle (turns)' };
  var SHAPE = { BoxGeometry: 'Block', CylinderGeometry: 'Cylinder', SphereGeometry: 'Ball', TorusGeometry: 'Ring', TubeGeometry: 'Tube / cable', PlaneGeometry: 'Panel', CircleGeometry: 'Disc', ExtrudeGeometry: 'Plate', IcosahedronGeometry: 'Rough', BufferGeometry: 'Mesh' };

  function css() {
    if (d.getElementById('gbe-css')) return; var s = d.createElement('style'); s.id = 'gbe-css';
    s.textContent = '#gbe{display:grid;grid-template-columns:minmax(0,1fr) 350px;gap:10px}#gbe .vp{position:relative}#gbe canvas{width:100%;height:min(72vh,760px);display:block;border-radius:10px;background:#0a0d14;outline:none}'
      + '#gbe .bar{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-bottom:6px}#gbe .bar .on{outline:2px solid #ffd86b}#gbe .side{max-height:min(80vh,860px);overflow:auto}'
      + '#gbe .row3{display:grid;grid-template-columns:52px repeat(3,1fr);gap:4px;align-items:center;margin:3px 0;font-size:12px}#gbe .row3 input{width:100%;padding:3px 4px;margin:0;font-size:12px}'
      + '#gbe .nud{display:flex;gap:2px}#gbe .nud button{flex:1;padding:1px 0;font-size:11px}#gbe .lib{max-height:300px;overflow:auto;font-size:12px}#gbe .lib div{display:flex;justify-content:space-between;gap:6px;padding:3px 4px;border-bottom:1px solid #222;cursor:pointer}#gbe .lib div:hover{background:#1a2440}'
      + '#gbe .hint{position:absolute;left:8px;bottom:8px;font-size:11px;color:#9fb3d9;background:rgba(5,8,16,.8);padding:4px 7px;border-radius:6px;pointer-events:none;max-width:80%}#gbe .sel{font-size:12px;line-height:1.45}#gbe .mut{color:#888;font-size:11px}'
      + '#gbe .lst div{font-size:12px;padding:2px 4px;cursor:pointer;display:flex;justify-content:space-between;gap:6px}#gbe .lst div:hover{background:#1a2440}'
      + '#gbe .ctx{position:absolute;z-index:5;background:#101a30;border:1px solid #3a5a9a;border-radius:8px;padding:4px;min-width:200px;box-shadow:0 8px 30px rgba(0,0,0,.6)}#gbe .ctx div{padding:6px 10px;font-size:13px;border-radius:5px;cursor:pointer;color:#dfe9ff}#gbe .ctx div:hover{background:#1f3360}#gbe .ctx .dis{color:#667;cursor:default;background:none!important}#gbe .ctx hr{border:0;border-top:1px solid #2a3c66;margin:3px 0}'
      + '#gbe .tag{display:inline-block;background:#24345c;border-radius:4px;padding:0 5px;margin-left:4px;font-size:10px;color:#cfe0ff}@media(max-width:1000px){#gbe{grid-template-columns:1fr}}';
    d.head.appendChild(s);
  }

  function mount(host, opts) {
    css(); opts = opts || {}; var ga = opts.ga;
    host.innerHTML = '<div class="adm-card"><h3 style="margin:0 0 4px">🛠️ Gem Bot editor</h3><div class="mut" style="font-size:12px">Arrange the 3D Gem Bot Mini exactly like the real machine. Click a part (Shift-click for several), drag it, rotate it, resize it. <b>Right-click</b> to group parts so they move as one, rename, duplicate or hide. Add STL parts from the library. <b>Save</b> and every player\'s Gem Bot uses this look. Moving parts changes the look only — not the machine\'s motion maths.</div></div>'
      + '<div id="gbe"><div class="vp"><div class="bar" id="gbe-bar"></div><canvas id="gbe-cv" tabindex="0"></canvas><div class="hint" id="gbe-hint">Loading the Gem Bot…</div></div><div class="side" id="gbe-side"></div></div>';
    var ready = (w.THREE ? Promise.resolve() : script(THREE_URL)).then(function () { return w.TMGemBot ? null : script('./tm-gembot.js?v=' + (w.__TM_BUILD || Date.now())); });
    ready.then(function () { start(host, ga); }).catch(function (e) { host.querySelector('#gbe-hint').textContent = e.message; });
  }

  function start(host, ga) {
    var T = w.THREE, GB = w.TMGemBot, LY = GB.layout, cv = host.querySelector('#gbe-cv'), vp = host.querySelector('.vp'), side = host.querySelector('#gbe-side'), bar = host.querySelector('#gbe-bar'), hint = host.querySelector('#gbe-hint');
    var R = new T.WebGLRenderer({ canvas: cv, antialias: true }); R.setPixelRatio(Math.min(2, w.devicePixelRatio || 1));
    var sc = new T.Scene(); sc.background = new T.Color(0x0a0d14);
    sc.add(new T.HemisphereLight(0xe6eeff, 0x202028, 0.8)); var dl = new T.DirectionalLight(0xffffff, 0.9); dl.position.set(1, 2, 1.5); sc.add(dl); var fl = new T.DirectionalLight(0xbfd0ff, 0.4); fl.position.set(-1.5, 1, -1); sc.add(fl);
    var grid = new T.GridHelper(1.2, 24, 0x334466, 0x1a2233); sc.add(grid); var axes = new T.AxesHelper(0.12); axes.position.set(-0.45, 0.002, -0.3); sc.add(axes);
    var cam = new T.PerspectiveCamera(38, 1, 0.005, 20), view = { tx: 0.05, ty: 0.32, tz: 0.02, yaw: 0.6, pitch: 0.35, dist: 1.4 };
    var model = null, P = null, M = null, sels = [], boxes = [], saved = null, lib = null, groups = [], ctx = null;
    var st = { mode: 'move', axis: null, snap: true, stepMm: 1, stepDeg: 5, stepPct: 5, parent: 'frame' };
    var undo = [], redo = [], dirty = false;

    /* ── identity & names ── */
    function idOf(o) { return o.userData.added ? 'a:' + o.userData.added : o.userData.k ? 'k:' + o.userData.k : null; }
    function byId(id) { var f = null; if (!id) return null; model.traverse(function (o) { if (!f && idOf(o) === id) f = o; }); return f; }
    function builtIn(o) { return !!(o && o.userData.k && o.userData.orig && !o.userData.added); }
    function addedRoot(o) { while (o && o !== model) { if (o.userData.added) return o; o = o.parent; } return null; }
    function locked(o) { return !o || o === model || !!LY.LOCKED[o.name]; }
    function ownLabel(o) { return o.userData.userLabel || o.userData.label || (o.userData.added ? o.name : '') || ''; }
    function describe(o) {
      if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); var sz = o.geometry.boundingBox.getSize(new T.Vector3()).multiply(o.scale);
        var col = o.material && o.material.color ? ' ' + colorName(o.material.color) : ''; return (SHAPE[o.geometry.type] || 'Part') + ' ' + [sz.x, sz.y, sz.z].map(function (v) { return Math.round(v * 1000); }).filter(function (v) { return v > 0; }).join('×') + ' mm' + col; }
      return 'Assembly of ' + o.children.length;
    }
    function colorName(c) { var h = c.getHSL({}), n = h.l < 0.18 ? 'black' : h.l > 0.85 ? 'white' : h.s < 0.15 ? (h.l > 0.55 ? 'silver' : 'grey') : (['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'])[Math.floor(((h.h * 360 + 15) % 360) / 45)]; return '(' + n + ')'; }
    function labelOf(o) {
      var own = ownLabel(o); if (own) return own;
      var a = o.parent, ctxL = ''; while (a && a !== model) { var l = ownLabel(a); if (l) { ctxL = l; break; } a = a.parent; }
      return describe(o) + (ctxL ? ' · ' + ctxL : '');
    }
    function groupOf(o) { var id = idOf(o); if (!id) return null; for (var i = 0; i < groups.length; i++) if (groups[i].members.indexOf(id) >= 0) return groups[i]; return null; }

    /* ── model ── */
    function build(layout) {
      if (model) { sc.remove(model); model.traverse(function (o) { if (o.geometry && !o.userData.addedMesh) o.geometry.dispose(); }); }
      model = GB.buildModel(T, { noLights: true }); P = model.userData.parts; sc.add(model);
      M = new GB.Motion(P); M.apply(16);
      LY.apply(T, model, layout || { overrides: [], added: [] });
      (layout && layout.overrides || []).forEach(function (o) { if (o.n) { var ob = byId('k:' + o.k); if (ob) ob.userData.userLabel = o.n; } });
      groups = JSON.parse(JSON.stringify((layout && layout.groups) || []));
      select([]);
    }
    function serialize() {
      var ov = [], ad = [];
      model.traverse(function (o) {
        if (o.userData.added) { var a = o.userData.spec || {}; ad.push({ id: o.userData.added, name: o.name, file: a.file || '', clone: a.clone || undefined, parent: a.parent || 'frame', p: o.position.toArray(), r: [o.rotation.x, o.rotation.y, o.rotation.z], s: o.scale.toArray(), color: a.color, hide: !o.visible }); return; }
        if (!builtIn(o) || locked(o) || addedRoot(o)) return;
        var g = o.userData.orig, p = o.position.toArray(), r = [o.rotation.x, o.rotation.y, o.rotation.z], s = o.scale.toArray();
        var moved = p.some(function (v, i) { return Math.abs(v - g.p[i]) > 1e-7; }), turned = r.some(function (v, i) { return Math.abs(v - g.r[i]) > 1e-7; }), sized = s.some(function (v, i) { return Math.abs(v - g.s[i]) > 1e-7; });
        if (moved || turned || sized || o.visible !== g.v || o.userData.userLabel) ov.push({ k: o.userData.k, sig: g.sig, p: moved ? p : null, r: turned ? r : null, s: sized ? s : null, hide: !o.visible, n: o.userData.userLabel || undefined });
      });
      // overrides that didn't match a part on load are kept as they were, so saving never loses them
      var have = {}; ov.forEach(function (o) { have[o.k] = 1; }); (model.userData.layoutMiss || []).forEach(function (o) { if (!have[o.k]) ov.push(o); });
      var ids = {}; model.traverse(function (o) { var id = idOf(o); if (id) ids[id] = 1; });
      var gs = groups.map(function (g) { return { id: g.id, name: g.name, members: g.members.filter(function (m) { return ids[m]; }) }; }).filter(function (g) { return g.members.length > 1; });
      return { overrides: ov, added: ad, groups: gs };
    }
    function snapshot() { undo.push(JSON.stringify(serialize())); if (undo.length > 80) undo.shift(); redo = []; dirty = true; }
    function restore(json) { var keep = sels.map(idOf); build(JSON.parse(json)); select(keep.map(byId).filter(Boolean)); }

    /* ── camera ── */
    function camUpdate() { var r = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.floor(r * R.getPixelRatio()) || cv.height !== Math.floor(h * R.getPixelRatio())) { R.setSize(r, h, false); cam.aspect = r / h; cam.updateProjectionMatrix(); }
      cam.position.set(view.tx + Math.sin(view.yaw) * Math.cos(view.pitch) * view.dist, view.ty + Math.sin(view.pitch) * view.dist, view.tz + Math.cos(view.yaw) * Math.cos(view.pitch) * view.dist); cam.lookAt(view.tx, view.ty, view.tz); }
    function selBox() { var b = new T.Box3(); sels.forEach(function (o) { b.expandByObject(o); }); return b; }
    function focusOn() { if (!sels.length) return; var b = selBox(), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3()).length(); view.tx = c.x; view.ty = c.y; view.tz = c.z; view.dist = Math.max(0.08, Math.min(2.5, s * 2.2)); }

    /* ── selection ── */
    function select(list, keepSide) {
      sels = (list || []).filter(Boolean); boxes.forEach(function (b) { sc.remove(b); }); boxes = sels.map(function (o) { var b = new T.BoxHelper(o, sels.length > 1 ? 0x7cc8ff : 0xffd86b); sc.add(b); return b; });
      if (!keepSide) sideRender();
    }
    function withGroup(o, alt) { var g = !alt && groupOf(o); return g ? g.members.map(byId).filter(Boolean) : [o]; }
    function pickAt(e) {
      var rc = cv.getBoundingClientRect(), v = new T.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -(e.clientY - rc.top) / rc.height * 2 + 1), ray = new T.Raycaster(); ray.setFromCamera(v, cam);
      var hs = ray.intersectObject(model, true).filter(function (h) { var o = h.object; while (o) { if (!o.visible) return false; o = o.parent; } return true; });
      return { ray: ray, hit: hs[0] || null };
    }
    function pickable(o) { var a = addedRoot(o); if (a) return a; return locked(o) ? null : o; }
    function inSel(o) { while (o) { if (sels.indexOf(o) >= 0) return true; o = o.parent; } return false; }

    /* ── right-click menu ── */
    function closeCtx() { if (ctx) { ctx.remove(); ctx = null; } }
    function openCtx(x, y) {
      closeCtx(); var g = sels.length === 1 ? groupOf(sels[0]) : null, gAll = sels.length ? groupOf(sels[0]) : null, sameGroup = gAll && sels.every(function (o) { return groupOf(o) === gAll; });
      var items = [
        [sels.length > 1 && !sameGroup ? '🔗 Group ' + sels.length + ' parts' : null, groupSel],
        [sameGroup ? '✂️ Ungroup "' + gAll.name + '"' : null, function () { ungroup(gAll); }],
        [sels.length ? '✏️ Rename' + (sameGroup ? ' group' : '') + '…' : null, rename],
        [sels.length === 1 && !sels[0].userData.added && sels[0].parent && !locked(sels[0].parent) ? '⬆ Select parent assembly' : null, function () { select([sels[0].parent]); }],
        [sels.length ? '⧉ Duplicate' : null, duplicate],
        [sels.length ? (sels.every(function (o) { return o.userData.added; }) ? '🗑 Remove' : '🙈 Hide') : null, removeSel],
        [sels.length ? '🎯 Focus' : null, focusOn],
        [sels.length ? '✖ Clear selection' : null, function () { select([]); }]
      ].filter(function (i) { return i[0]; });
      if (!items.length) items = [['Click a part first', null]];
      ctx = d.createElement('div'); ctx.className = 'ctx'; ctx.innerHTML = items.map(function (it, i) { return '<div data-i="' + i + '"' + (it[1] ? '' : ' class="dis"') + '>' + esc(it[0]) + '</div>'; }).join('');
      var rc = vp.getBoundingClientRect(); ctx.style.left = Math.min(x - rc.left, rc.width - 220) + 'px'; ctx.style.top = Math.min(y - rc.top, rc.height - 30 * items.length - 10) + 'px'; vp.appendChild(ctx);
      ctx.querySelectorAll('[data-i]').forEach(function (el) { el.onclick = function () { var f = items[+el.getAttribute('data-i')][1]; closeCtx(); if (f) f(); }; });
    }
    function uid(p) { return (p || 'a') + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
    function groupSel() {
      if (sels.length < 2) return; var name = prompt('Name this group (e.g. "Y limit switch", "Index box")', labelOf(sels[0])); if (name == null) return; snapshot();
      var ids = sels.map(idOf).filter(Boolean); groups.forEach(function (g) { g.members = g.members.filter(function (m) { return ids.indexOf(m) < 0; }); }); groups = groups.filter(function (g) { return g.members.length > 1; });
      groups.push({ id: uid('g'), name: name || 'Group', members: ids }); sideRender(); hint.textContent = 'Grouped ' + ids.length + ' parts as "' + (name || 'Group') + '" — they now move together. Alt-click picks one part inside.';
    }
    function ungroup(g) { snapshot(); groups = groups.filter(function (x) { return x !== g; }); sideRender(); }
    function rename() {
      var gAll = sels.length ? groupOf(sels[0]) : null, sameGroup = gAll && sels.every(function (o) { return groupOf(o) === gAll; });
      if (sameGroup) { var n = prompt('Group name', gAll.name); if (n) { snapshot(); gAll.name = n; sideRender(); } return; }
      if (sels.length !== 1) { alert('Select one part (or a whole group) to rename.'); return; }
      var o = sels[0], n2 = prompt('Part name', labelOf(o)); if (n2 == null) return; snapshot();
      if (o.userData.added) o.name = n2; else o.userData.userLabel = n2; sideRender();
    }

    /* ── pointer: orbit / pan / zoom; drag the selection to move / rotate / resize it ── */
    var drag = null;
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); if (drag && drag.moved) return;
      var pk = pickAt(e), o = pk.hit && pickable(pk.hit.object); if (o && !inSel(o)) select(withGroup(o, e.altKey)); else if (o && e.shiftKey) select(sels.concat(withGroup(o, e.altKey)));
      openCtx(e.clientX, e.clientY); });
    d.addEventListener('pointerdown', function (e) { if (ctx && !ctx.contains(e.target)) closeCtx(); });
    cv.addEventListener('pointerdown', function (e) {
      cv.focus(); if (e.button === 2) { drag = { kind: 'pan', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; cv.setPointerCapture(e.pointerId); return; }
      var pk = pickAt(e), hitO = pk.hit && pk.hit.object;
      if (sels.length && hitO && inSel(hitO) && e.button === 0 && !e.shiftKey && !e.altKey) {
        snapshot(); var c = selBox().getCenter(new T.Vector3()), wp = pk.hit.point.clone(), n = cam.getWorldDirection(new T.Vector3());
        if (st.axis) { var ax = axisVec(st.axis), cands = [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1)].filter(function (q) { return Math.abs(q.dot(ax)) < 0.5; }); n = cands.sort(function (a, b) { return Math.abs(b.dot(n)) - Math.abs(a.dot(n)); })[0]; }
        var plane = new T.Plane().setFromNormalAndCoplanarPoint(n, wp);
        drag = { kind: 'xf', x: e.clientX, y: e.clientY, plane: plane, p0: wp, pivot: c, moved: false,
          start: sels.map(function (o) { return { o: o, wp: o.getWorldPosition(new T.Vector3()), wq: o.getWorldQuaternion(new T.Quaternion()), s: o.scale.clone() }; }) };
      } else drag = { kind: e.shiftKey && !hitO ? 'pan' : 'orbit', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, hit: hitO, shift: e.shiftKey, alt: e.altKey };
      cv.setPointerCapture(e.pointerId);
    });
    function setWorld(o, wp, wq) { var par = o.parent; if (wp) o.position.copy(par.worldToLocal(wp.clone())); if (wq) o.quaternion.copy(par.getWorldQuaternion(new T.Quaternion()).invert().multiply(wq)); }
    cv.addEventListener('pointermove', function (e) {
      if (!drag) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (drag.kind === 'orbit') { view.yaw -= dx * 0.008; view.pitch = Math.max(-0.2, Math.min(1.45, view.pitch + dy * 0.006)); drag.x = e.clientX; drag.y = e.clientY; drag.moved = drag.moved || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4; return; }
      if (drag.kind === 'pan') { var f = view.dist * 0.0013, rt = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1); view.tx += (-rt.x * dx + up.x * dy) * f; view.ty += (-rt.y * dx + up.y * dy) * f; view.tz += (-rt.z * dx + up.z * dy) * f; drag.x = e.clientX; drag.y = e.clientY; drag.moved = drag.moved || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4; return; }
      drag.moved = true; var tdx = e.clientX - drag.x, tdy = e.clientY - drag.y;
      if (st.mode === 'move') {
        var pk = pickAt(e), p = pk.ray.ray.intersectPlane(drag.plane, new T.Vector3()); if (!p) return;
        var dlt = p.sub(drag.p0); if (st.axis) { var ax = axisVec(st.axis); dlt = ax.multiplyScalar(dlt.dot(ax)); }
        if (st.snap) { var sm = st.stepMm / 1000; dlt.set(Math.round(dlt.x / sm) * sm, Math.round(dlt.y / sm) * sm, Math.round(dlt.z / sm) * sm); }
        drag.start.forEach(function (s0) { setWorld(s0.o, s0.wp.clone().add(dlt), null); });
      } else if (st.mode === 'rotate') {
        var ang = tdx * 0.01; if (st.snap) { var sd = st.stepDeg * D2R; ang = Math.round(ang / sd) * sd; }
        var q = new T.Quaternion().setFromAxisAngle(axisVec(st.axis || 'y'), ang);
        drag.start.forEach(function (s0) { var rel = s0.wp.clone().sub(drag.pivot).applyQuaternion(q); setWorld(s0.o, drag.pivot.clone().add(rel), q.clone().multiply(s0.wq)); });
      } else {
        var fct = Math.exp(-tdy * 0.006); if (st.snap) { var sp = st.stepPct / 100; fct = Math.max(sp, Math.round(fct / sp) * sp); }
        drag.start.forEach(function (s0) {
          var rel = s0.wp.clone().sub(drag.pivot); if (st.axis) rel[st.axis] *= fct; else rel.multiplyScalar(fct); setWorld(s0.o, drag.pivot.clone().add(rel), null);
          if (st.axis && sels.length === 1) { s0.o.scale.copy(s0.s); s0.o.scale[st.axis] = s0.s[st.axis] * fct; } else s0.o.scale.copy(s0.s).multiplyScalar(fct);
        });
      }
      sideFields();
    });
    cv.addEventListener('pointerup', function (e) {
      var dr = drag; drag = null; if (!dr) return;
      if (dr.kind === 'xf') { if (!dr.moved) undo.pop(); else sideRender(); return; }
      if (dr.kind === 'orbit' && !dr.moved && e.button === 0) {
        var o = dr.hit ? pickable(dr.hit) : null;
        if (!o) { if (!dr.shift) select([]); return; }
        var add = withGroup(o, dr.alt);
        if (dr.shift) { var on = inSel(o); select(on ? sels.filter(function (s) { return add.indexOf(s) < 0; }) : sels.concat(add.filter(function (a) { return sels.indexOf(a) < 0; }))); }
        else select(add);
      }
    });
    cv.addEventListener('dblclick', function () { focusOn(); });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); view.dist = Math.max(0.04, Math.min(4, view.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
    function axisVec(a) { return a === 'x' ? new T.Vector3(1, 0, 0) : a === 'y' ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1); }

    /* ── keyboard ── */
    cv.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); doUndo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); doRedo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicate(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'g') { e.preventDefault(); if (e.shiftKey) { var g = sels.length && groupOf(sels[0]); if (g) ungroup(g); } else groupSel(); return; }
      if (k === 'w') setMode('move'); else if (k === 'e') setMode('rotate'); else if (k === 'r') setMode('scale');
      else if (k === 'x' || k === 'y' || k === 'z') { st.axis = st.axis === k ? null : k; barRender(); }
      else if (k === 'escape') { closeCtx(); select([]); } else if (k === 'delete' || k === 'backspace') { e.preventDefault(); removeSel(); }
      else if (k === 'f') focusOn(); else if (k === 'f2') rename();
      else if (sels.length && /^arrow|pageup|pagedown/.test(k)) { e.preventDefault(); var sgn = k === 'arrowright' || k === 'arrowup' || k === 'pageup' ? 1 : -1, ax = k === 'pageup' || k === 'pagedown' ? 'y' : k === 'arrowleft' || k === 'arrowright' ? 'x' : 'z'; if (k === 'arrowup' || k === 'arrowdown') sgn = -sgn; nudgeWorld(st.mode, st.axis || ax, sgn); }
    });

    /* ── edits ── */
    function setMode(m) { st.mode = m; barRender(); }
    function nudgeWorld(mode, ax, sgn) {   // whole selection: move / rotate about its centre / resize, along a world axis
      if (!sels.length) return; snapshot(); var c = selBox().getCenter(new T.Vector3());
      sels.forEach(function (o) { var wp = o.getWorldPosition(new T.Vector3()), wq = o.getWorldQuaternion(new T.Quaternion());
        if (mode === 'move') setWorld(o, wp.add(axisVec(ax).multiplyScalar(sgn * st.stepMm / 1000)), null);
        else if (mode === 'rotate') { var q = new T.Quaternion().setFromAxisAngle(axisVec(ax), sgn * st.stepDeg * D2R); setWorld(o, c.clone().add(wp.clone().sub(c).applyQuaternion(q)), q.multiply(wq)); }
        else { var f = 1 + sgn * st.stepPct / 100; setWorld(o, c.clone().add(wp.clone().sub(c).multiplyScalar(f)), null); o.scale.multiplyScalar(f); } });
      sideFields();
    }
    function removeSel() { if (!sels.length) return; snapshot(); sels.forEach(function (o) { if (o.userData.added) o.parent.remove(o); else o.visible = false; }); select([]); }
    function resetSel() { if (!sels.length) return; snapshot(); sels.forEach(function (o) { if (!builtIn(o)) return; var g = o.userData.orig; o.position.fromArray(g.p); o.rotation.set(g.r[0], g.r[1], g.r[2]); o.scale.fromArray(g.s); o.visible = g.v; }); sideRender(); }
    function parentOf(o) { var PO = LY.parents(P, model), best = 'frame'; ['index', 'pivot', 'yCar', 'xCar'].some(function (k) { var q = o; while (q) { if (q === PO[k]) { best = k; return true; } q = q.parent; } return false; }); return best; }
    function placeAdded(spec, worldPos, worldQuat) { var g = LY.added(T, model, spec); setWorld(g, worldPos, worldQuat); g.userData.spec = spec; return g; }
    function duplicate() {
      if (!sels.length) return; snapshot(); var out = [], off = new T.Vector3(0.02, 0, 0), ids = [];
      sels.forEach(function (o) { var wp = o.getWorldPosition(new T.Vector3()).add(off), wq = o.getWorldQuaternion(new T.Quaternion()), g;
        if (o.userData.added) { g = placeAdded(Object.assign({}, o.userData.spec, { id: uid(), name: (o.name || 'part') + ' copy' }), wp, wq); g.scale.copy(o.scale); }
        else { g = placeAdded({ id: uid(), name: 'Copy of ' + labelOf(o), clone: o.userData.k, parent: parentOf(o) }, wp, wq); g.scale.copy(o.getWorldScale(new T.Vector3())); }
        out.push(g); ids.push('a:' + g.userData.added); });
      var g0 = sels.length > 1 && groupOf(sels[0]); if (g0) groups.push({ id: uid('g'), name: g0.name + ' copy', members: ids });
      select(out);
    }
    function addFromLib(part) {
      snapshot(); var g = placeAdded({ id: uid(), name: part.name, file: part.file, parent: st.parent, s: [0.001, 0.001, 0.001], color: '#1c1d21' }, new T.Vector3(view.tx, view.ty, view.tz), null);
      select([g]); hint.textContent = 'Added ' + part.name + ' — drag it into place';
    }

    /* ── side panel ── */
    function axisRow(lbl, key, min, max, stp) { return '<div class="row3" style="grid-template-columns:52px 1fr 54px"><span>' + lbl + '</span><input type="range" min="' + min + '" max="' + max + '" step="' + stp + '" data-ax="' + key + '"><span data-axv="' + key + '"></span></div>'; }
    function sideRender() {
      var h = '', one = sels.length === 1 ? sels[0] : null, g = sels.length ? groupOf(sels[0]) : null, sameGroup = g && sels.length === g.members.length && sels.every(function (o) { return groupOf(o) === g; });
      h += '<div class="adm-card"><div class="bar"><button class="adm-btn small" id="gbe-save"' + (dirty ? ' style="background:#2a7a3f"' : '') + '>💾 Save look</button><button class="adm-btn small" id="gbe-undo"' + (undo.length ? '' : ' disabled') + '>↶ Undo</button><button class="adm-btn small" id="gbe-redo"' + (redo.length ? '' : ' disabled') + '>↷ Redo</button><button class="adm-btn small" id="gbe-reload">⟲ Reload saved</button><button class="adm-btn small" id="gbe-hist">🕘 History</button></div>'
        + '<div class="mut" id="gbe-stat">' + (saved && saved.savedAt ? 'Last saved ' + new Date(saved.savedAt).toLocaleString() : 'Not saved yet — this is the built-in look.') + (dirty ? ' · <b style="color:#ffd86b">unsaved changes</b>' : '') + '</div><div id="gbe-histl"></div></div>';
      if (sels.length) {
        var isAdd = one && !!one.userData.added;
        h += '<div class="adm-card sel"><b>' + esc(sameGroup ? '🔗 ' + g.name : one ? labelOf(one) : sels.length + ' parts selected') + '</b>'
          + (sameGroup ? ' <span class="mut">group of ' + g.members.length + '</span>' : one ? ' <span class="mut">' + (isAdd ? 'added part' : 'built-in ' + esc(one.userData.k)) + '</span>' : '')
          + (one && g && !sameGroup ? '<div class="mut">Part of group "' + esc(g.name) + '"</div>' : '')
          + (isAdd ? '<div class="mut">Attached to: ' + esc(PARENT_LABEL[(one.userData.spec || {}).parent] || 'Frame') + '</div>' : '')
          + '<div class="bar" style="margin-top:4px">' + (sels.length > 1 && !sameGroup ? '<button class="adm-btn small" id="gbe-grp">🔗 Group</button>' : '') + (sameGroup ? '<button class="adm-btn small" id="gbe-ungrp">✂️ Ungroup</button>' : '')
          + '<button class="adm-btn small" id="gbe-ren">✏️ Rename</button>' + (one && !isAdd && one.parent && !locked(one.parent) ? '<button class="adm-btn small" id="gbe-up">⬆ Parent</button>' : '')
          + '<button class="adm-btn small" id="gbe-dup">⧉ Duplicate</button><button class="adm-btn small" id="gbe-del">' + (sels.every(function (o) { return o.userData.added; }) ? '🗑 Remove' : '🙈 Hide') + '</button>' + (sels.some(builtIn) ? '<button class="adm-btn small" id="gbe-rst">↺ Reset</button>' : '') + '<button class="adm-btn small" id="gbe-foc">🎯 Focus</button></div>';
        if (one) h += '<div class="row3"><span></span><b>X</b><b>Y</b><b>Z</b></div>'
          + ['p', 'r', 's'].map(function (t) { return '<div class="row3"><span>' + ({ p: 'Pos mm', r: 'Rot °', s: 'Size ×' })[t] + '</span>' + ['x', 'y', 'z'].map(function (a) { return '<div><input data-f="' + t + a + '"><div class="nud"><button data-n="' + t + a + '-">−</button><button data-n="' + t + a + '+">+</button></div></div>'; }).join('') + '</div>'; }).join('')
          + (isAdd && (one.userData.spec || {}).file ? '<div class="row3" style="grid-template-columns:52px 1fr"><span>Colour</span><input type="color" id="gbe-col" value="' + esc((one.userData.spec || {}).color || '#1c1d21') + '"></div>' : '');
        else h += '<div class="mut" style="margin:4px 0">Move / rotate / resize the whole selection together:</div>' + ['move', 'rotate', 'scale'].map(function (m) { return '<div class="row3"><span>' + ({ move: 'Move', rotate: 'Rotate', scale: 'Resize' })[m] + '</span>' + ['x', 'y', 'z'].map(function (a) { return '<div class="nud"><button data-w="' + m + a + '-">' + a.toUpperCase() + '−</button><button data-w="' + m + a + '+">' + a.toUpperCase() + '+</button></div>'; }).join('') + '</div>'; }).join('');
        h += '<div class="mut">Drag to move · W move · E rotate · R resize · X/Y/Z lock an axis · arrows nudge · Shift-click add parts · right-click or Ctrl+G group (Ctrl+Shift+G ungroup) · Alt-click a part inside a group · F2 rename · Del hide · Ctrl+D duplicate · F focus</div></div>';
      } else h += '<div class="adm-card mut">Click a part in the 3D view to select it (Shift-click for several). Right-click for Group / Rename / Duplicate / Hide. Drag empty space to orbit, right-drag to pan, wheel to zoom, double-click to focus.</div>';
      h += '<div class="adm-card"><b>Add a part</b><div class="row3" style="grid-template-columns:70px 1fr"><span>Attach to</span><select id="gbe-par">' + Object.keys(PARENT_LABEL).map(function (k) { return '<option value="' + k + '"' + (k === st.parent ? ' selected' : '') + '>' + PARENT_LABEL[k] + '</option>'; }).join('') + '</select></div>'
        + '<input class="adm-input" id="gbe-q" placeholder="Search ' + (lib ? lib.parts.length : '') + ' parts (limit switch, bracket, rail…)" style="margin:4px 0"><div class="lib" id="gbe-lib">' + (lib ? '' : 'Loading the parts library…') + '</div>'
        + '<div class="mut">Parts come from the Gem Bot STL folders (sizes in mm). They are added at the centre of the view — drag them into place. Attach parts that should move with an axis to that carriage.</div></div>';
      h += '<div class="adm-card"><b>Test the axes</b>' + axisRow('X', 'x', 0, 1, 0.001) + axisRow('Y', 'y', 0, 1, 0.001) + axisRow('Angle', 'a', 0, 90, 0.5) + axisRow('Index', 'i', 0, 96, 1) + '<button class="adm-btn small" id="gbe-home">🏠 Home</button></div>';
      var hid = [], adds = []; model && model.traverse(function (o) { if (builtIn(o) && !locked(o) && !o.visible && !addedRoot(o) && !(o.parent && !o.parent.visible)) hid.push(o); if (o.userData.added) adds.push(o); });
      h += '<div class="adm-card"><b>Groups (' + groups.length + ')</b><div class="lst">' + (groups.map(function (gr) { return '<div data-grp="' + esc(gr.id) + '"><span>🔗 ' + esc(gr.name) + '</span><span class="mut">' + gr.members.length + ' parts</span></div>'; }).join('') || '<span class="mut">None yet — select parts and right-click → Group.</span>') + '</div>'
        + '<b>Added parts (' + adds.length + ')</b><div class="lst">' + (adds.map(function (o) { return '<div data-pick="a:' + esc(o.userData.added) + '"><span>' + esc(o.name) + '</span><span class="mut">' + esc((o.userData.spec || {}).parent || '') + '</span></div>'; }).join('') || '<span class="mut">None yet.</span>') + '</div>'
        + '<b>Hidden built-in parts (' + hid.length + ')</b><div class="lst">' + (hid.map(function (o) { return '<div data-unhide="' + esc(o.userData.k) + '"><span>' + esc(labelOf(o)) + '</span><span>👁 Show</span></div>'; }).join('') || '<span class="mut">None.</span>') + '</div></div>';
      side.innerHTML = h; sideWire(); sideFields(); libRender(); axisFields();
    }
    function sideWire() {
      var $ = function (id) { return side.querySelector('#' + id); };
      $('gbe-save').onclick = save; $('gbe-undo').onclick = doUndo; $('gbe-redo').onclick = doRedo;
      $('gbe-reload').onclick = function () { if (dirty && !confirm('Discard unsaved changes?')) return; load(); };
      $('gbe-hist').onclick = history;
      var on = function (id, f) { if ($(id)) $(id).onclick = f; };
      on('gbe-grp', groupSel); on('gbe-ungrp', function () { ungroup(groupOf(sels[0])); }); on('gbe-ren', rename); on('gbe-up', function () { select([sels[0].parent]); });
      on('gbe-dup', duplicate); on('gbe-del', removeSel); on('gbe-rst', resetSel); on('gbe-foc', focusOn);
      if ($('gbe-col')) $('gbe-col').oninput = function () { var c = this.value, o = sels[0]; snapshotOnce(); o.userData.spec.color = c; o.traverse(function (q) { if (q.isMesh && q.material && q.material.color) q.material.color.set(c); }); };
      side.querySelectorAll('[data-f]').forEach(function (inp) { inp.onchange = function () { var f = inp.getAttribute('data-f'), t = f[0], a = f[1], v = parseFloat(inp.value), o = sels[0]; if (!isFinite(v) || !o) return; snapshot();
        if (t === 'p') o.position[a] = v / 1000; else if (t === 'r') o.rotation[a] = v * D2R; else o.scale[a] = Math.max(0.00001, v); sideFields(); }; });
      side.querySelectorAll('[data-n]').forEach(function (bt) { bt.onclick = function () { var n = bt.getAttribute('data-n'), o = sels[0]; if (!o) return; snapshot(); var t = n[0], a = n[1], sgn = n[2] === '+' ? 1 : -1;
        if (t === 'p') o.position[a] += sgn * st.stepMm / 1000; else if (t === 'r') o.rotation[a] += sgn * st.stepDeg * D2R; else o.scale[a] = Math.max(0.00001, o.scale[a] * (1 + sgn * st.stepPct / 100)); sideFields(); }; });
      side.querySelectorAll('[data-w]').forEach(function (bt) { bt.onclick = function () { var n = bt.getAttribute('data-w'), m = n.slice(0, -2), a = n[n.length - 2]; nudgeWorld(m, a, n[n.length - 1] === '+' ? 1 : -1); }; });
      $('gbe-par').onchange = function () { st.parent = this.value; };
      $('gbe-q').oninput = libRender;
      side.querySelectorAll('[data-ax]').forEach(function (r) { r.oninput = function () { var k = r.getAttribute('data-ax'), v = +r.value, MOT = GB.MOT;
        if (k === 'x') M.s.x = MOT.xHome + (GB.GB.lapX + 0.1 - MOT.xHome) * v; else if (k === 'y') M.s.y = MOT.yHome - (MOT.yHome - (GB.GB.lapTop + 0.005)) * v; else if (k === 'a') M.s.a = v; else M.s.i = v; M.apply(0); axisFields(); }; });
      $('gbe-home').onclick = function () { var MOT = GB.MOT; M.s.x = MOT.xHome; M.s.y = MOT.yHome; M.s.a = 90; M.s.i = 96; M.apply(0); axisFields(); };
      side.querySelectorAll('[data-pick]').forEach(function (r) { r.onclick = function () { var f = byId(r.getAttribute('data-pick')); if (f) { select(withGroup(f)); focusOn(); } }; });
      side.querySelectorAll('[data-grp]').forEach(function (r) { r.onclick = function () { var gr = groups.find(function (x) { return x.id === r.getAttribute('data-grp'); }); if (gr) { select(gr.members.map(byId).filter(Boolean)); focusOn(); } }; });
      side.querySelectorAll('[data-unhide]').forEach(function (r) { r.onclick = function () { var o = byId('k:' + r.getAttribute('data-unhide')); if (!o) return; snapshot(); o.visible = true; sideRender(); }; });
    }
    var _snapT = 0; function snapshotOnce() { if (Date.now() - _snapT > 800) snapshot(); _snapT = Date.now(); }
    function sideFields() {
      boxes.forEach(function (b) { b.update(); }); if (sels.length !== 1) return; var o = sels[0];
      var map = { p: function (a) { return (o.position[a] * 1000).toFixed(2); }, r: function (a) { return (o.rotation[a] / D2R).toFixed(1); }, s: function (a) { return +o.scale[a].toPrecision(4); } };
      side.querySelectorAll('[data-f]').forEach(function (inp) { if (d.activeElement === inp) return; var f = inp.getAttribute('data-f'); inp.value = map[f[0]](f[1]); });
    }
    function axisFields() { var MOT = GB.MOT, s = M.s, set = function (k, v, txt) { var r = side.querySelector('[data-ax="' + k + '"]'), t = side.querySelector('[data-axv="' + k + '"]'); if (r && d.activeElement !== r) r.value = v; if (t) t.textContent = txt; };
      set('x', (s.x - MOT.xHome) / (GB.GB.lapX + 0.1 - MOT.xHome), Math.round((MOT.xHome - s.x) * 1000) + ' mm'); set('y', (MOT.yHome - s.y) / (MOT.yHome - GB.GB.lapTop - 0.005), Math.round((MOT.yHome - s.y) * 1000) + ' mm'); set('a', s.a, s.a.toFixed(1) + '°'); set('i', s.i, Math.round(s.i)); }
    function libRender() {
      var el = side.querySelector('#gbe-lib'); if (!el || !lib) return; var q = (side.querySelector('#gbe-q').value || '').toLowerCase();
      var items = lib.parts.filter(function (p) { return !q || (p.name + ' ' + p.folder).toLowerCase().indexOf(q) >= 0; }).slice(0, 300);
      el.innerHTML = items.map(function (p) { return '<div data-lib="' + lib.parts.indexOf(p) + '" title="' + esc(p.folder) + '"><span>' + esc(p.name) + '</span><span class="mut">' + p.mm.map(function (x) { return Math.round(x); }).join('×') + ' mm</span></div>'; }).join('') || '<span class="mut">No parts match.</span>';
      el.querySelectorAll('[data-lib]').forEach(function (r) { r.onclick = function () { addFromLib(lib.parts[+r.getAttribute('data-lib')]); }; });
    }

    /* ── toolbar ── */
    function barRender() {
      bar.innerHTML = [['move', '✥ Move (W)'], ['rotate', '⟳ Rotate (E)'], ['scale', '⤢ Resize (R)']].map(function (m) { return '<button class="adm-btn small' + (st.mode === m[0] ? ' on' : '') + '" data-mode="' + m[0] + '">' + m[1] + '</button>'; }).join('')
        + '<span class="mut" style="margin-left:6px">Axis</span>' + ['x', 'y', 'z'].map(function (a) { return '<button class="adm-btn small' + (st.axis === a ? ' on' : '') + '" data-axis="' + a + '" style="color:' + ({ x: '#ff6b6b', y: '#7cff9b', z: '#6ba8ff' })[a] + '">' + a.toUpperCase() + '</button>'; }).join('')
        + '<label class="mut" style="margin-left:6px"><input type="checkbox" id="gbe-snap"' + (st.snap ? ' checked' : '') + '> Snap</label>'
        + '<select id="gbe-step" class="adm-input" style="width:auto;margin:0;padding:2px">' + [[0.1, 1, 1], [0.5, 2.5, 2], [1, 5, 5], [5, 15, 10], [10, 45, 25]].map(function (s) { return '<option value="' + s.join(',') + '"' + (s[0] === st.stepMm ? ' selected' : '') + '>' + s[0] + ' mm · ' + s[1] + '° · ' + s[2] + '%</option>'; }).join('') + '</select>'
        + '<button class="adm-btn small" data-v="all">🖥️ Whole machine</button><button class="adm-btn small" data-v="head">🔍 Head</button>';
      bar.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { setMode(b.getAttribute('data-mode')); }; });
      bar.querySelectorAll('[data-axis]').forEach(function (b) { b.onclick = function () { var a = b.getAttribute('data-axis'); st.axis = st.axis === a ? null : a; barRender(); }; });
      bar.querySelector('#gbe-snap').onchange = function () { st.snap = this.checked; };
      bar.querySelector('#gbe-step').onchange = function () { var v = this.value.split(',').map(Number); st.stepMm = v[0]; st.stepDeg = v[1]; st.stepPct = v[2]; };
      bar.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { if (b.getAttribute('data-v') === 'all') view = { tx: 0.05, ty: 0.32, tz: 0.02, yaw: 0.6, pitch: 0.35, dist: 1.4 }; else { var bb = new T.Box3().setFromObject(P.yCar), c = bb.getCenter(new T.Vector3()); view.tx = c.x; view.ty = c.y; view.tz = c.z; view.dist = 0.45; } }; });
      hint.textContent = ({ move: 'Move', rotate: 'Rotate', scale: 'Resize' })[st.mode] + (st.axis ? ' along ' + st.axis.toUpperCase() : '') + ' — drag the selection · drag empty space to orbit · right-click for Group / Rename';
    }

    /* ── save / load / history ── */
    function doUndo() { if (!undo.length) return; redo.push(JSON.stringify(serialize())); restore(undo.pop()); dirty = true; sideRender(); }
    function doRedo() { if (!redo.length) return; undo.push(JSON.stringify(serialize())); restore(redo.pop()); dirty = true; sideRender(); }
    function save() {
      var L = serialize(); side.querySelector('#gbe-stat').textContent = 'Saving…';
      ga('POST', '/admin/gembot/layout', { layout: L }).then(function (r) { saved = r; dirty = false; sideRender(); hint.textContent = '💾 Saved — ' + L.overrides.length + ' changed parts, ' + L.added.length + ' added parts, ' + L.groups.length + ' groups. Players see it next time they open the Gem Bot.'; })
        .catch(function (e) { alert('Save failed: ' + e.message); sideRender(); });
    }
    function load() {
      hint.textContent = 'Loading the saved look…';
      ga('GET', '/gembot/layout').then(function (r) { saved = r; build(r); undo = []; redo = []; dirty = false; sideRender(); barRender(); })
        .catch(function (e) { build(null); sideRender(); barRender(); hint.textContent = 'Could not load the saved look (' + e.message + ') — showing the built-in look.'; });
    }
    function history() {
      var el = side.querySelector('#gbe-histl'); el.innerHTML = 'Loading…';
      ga('GET', '/admin/gembot/layout/history').then(function (r) {
        el.innerHTML = (r.history || []).map(function (h) { return '<div style="display:flex;justify-content:space-between;font-size:12px;margin-top:3px"><span>' + (h.savedAt ? new Date(h.savedAt).toLocaleString() : 'built-in') + ' · ' + h.overrides + ' changed · ' + h.added + ' added</span><button class="adm-btn small" data-rs="' + h.i + '">Restore</button></div>'; }).join('') || '<span class="mut">No earlier saves.</span>';
        el.querySelectorAll('[data-rs]').forEach(function (b) { b.onclick = function () { if (!confirm('Restore this saved look? (It becomes the current saved look.)')) return; ga('POST', '/admin/gembot/layout', { restore: +b.getAttribute('data-rs') }).then(function () { load(); }).catch(function (e) { alert(e.message); }); }; });
      }).catch(function (e) { el.textContent = e.message; });
    }

    fetch('./gembot-parts/index.json').then(function (r) { return r.json(); }).then(function (j) { lib = j; libRender(); var q = side.querySelector('#gbe-q'); if (q) q.placeholder = 'Search ' + j.parts.length + ' parts (limit switch, bracket, rail…)'; }).catch(function () { lib = { parts: [] }; libRender(); });
    load(); barRender();
    (function loop() { if (!cv.isConnected) return; requestAnimationFrame(loop); camUpdate(); boxes.forEach(function (b) { b.update(); }); R.render(sc, cam); })();
    w.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  }

  w.TMGemBotEditor = { mount: mount };
})(window, document);
