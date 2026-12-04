/* ─────────────────────────────────────────────────────────────────────────────
   🔎 TMAppraise — the appraiser's bench (Ryan 2026-10-21)
   A dark walnut bench under a warm lamp; the rough rests on a tufted velvet pillow.
   • appraise(host, o): sweep the big brass loupe over the stone. Under magnification the hidden
     fractures, inclusions and cleavage planes show up; linger on one to log it. Cover ≥75% of the
     stone, then write the report → { coverage, found:[ids] }
   • orient(host, o): place the planned stone inside the crystal — keep the table ≥5° off a perfect
     cleavage and put the fractures in the waste → { angle, pos }
   • reportCard(a, name) / finishCard(r) → premium HTML cards
   Feature coordinates come from the server (gemtraits.js featuresOf): u = 0…1 along the crystal's
   long axis (left → right), r/a = radius/angle across it; fractures have depth + angle.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMAppraise) return;
  var TAU = Math.PI * 2, W = 640, H = 440;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rnd(seed) { var h = 2166136261 >>> 0; String(seed).split('').forEach(function (c) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }); return function () { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
  function mk(w0, h0) { var c = d.createElement('canvas'); c.width = w0; c.height = h0; return c; }

  /* ── materials: worn metallic brass, polished gold, turned walnut ── */
  function brass(x, x0, y0, x1, y1, worn) {   // a brushed, slightly worn brass gradient (dark → bright → warm → shadow)
    var g = x.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, '#5a3d12'); g.addColorStop(0.18, '#a8792c'); g.addColorStop(0.34, '#f6dc94'); g.addColorStop(0.42, '#fff4cc'); g.addColorStop(0.5, '#d9a94e');
    g.addColorStop(0.68, worn ? '#8a6a2c' : '#9c6f24'); g.addColorStop(0.84, '#c8973f'); g.addColorStop(1, '#4a3210'); return g;
  }
  function gold(x, x0, y0, x1, y1) { var g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, '#7a5410'); g.addColorStop(0.3, '#e9c25a'); g.addColorStop(0.45, '#fff6c8'); g.addColorStop(0.6, '#d4a437'); g.addColorStop(1, '#6b4708'); return g; }
  function patina(x, R, cx, cy, r0, r1, n) {   // wear: darker oxidised flecks + fine bright scratches inside an annulus
    for (var i = 0; i < n; i++) { var a = R() * TAU, r = r0 + R() * (r1 - r0); x.fillStyle = R() < 0.6 ? 'rgba(60,40,10,' + (0.12 + R() * 0.2) + ')' : 'rgba(70,90,60,' + (0.08 + R() * 0.12) + ')'; x.beginPath(); x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.4 + R() * 1.4, 0, TAU); x.fill(); }
    x.lineWidth = 0.5; for (var k = 0; k < n / 3; k++) { var a2 = R() * TAU, rr = r0 + R() * (r1 - r0); x.strokeStyle = 'rgba(255,245,210,' + (0.15 + R() * 0.25) + ')'; x.beginPath(); x.arc(cx, cy, rr, a2, a2 + 0.05 + R() * 0.25); x.stroke(); }
  }
  function walnutRod(x, len, w, R) {   // a turned wood handle along +x from 0, shaded as a cylinder, with grain
    var g = x.createLinearGradient(0, -w / 2, 0, w / 2); g.addColorStop(0, '#2a160a'); g.addColorStop(0.22, '#8a5a32'); g.addColorStop(0.35, '#b07848'); g.addColorStop(0.55, '#5a3418'); g.addColorStop(1, '#140a04');
    x.fillStyle = g; x.beginPath(); x.moveTo(0, -w / 2); x.bezierCurveTo(len * 0.35, -w * 0.62, len * 0.75, -w * 0.62, len - w * 0.4, -w * 0.45); x.quadraticCurveTo(len + w * 0.15, 0, len - w * 0.4, w * 0.45); x.bezierCurveTo(len * 0.75, w * 0.62, len * 0.35, w * 0.62, 0, w / 2); x.closePath(); x.fill();
    x.save(); x.clip(); for (var i = 0; i < 9; i++) { var yy = (R() - 0.5) * w * 0.9; x.strokeStyle = 'rgba(30,14,4,' + (0.2 + R() * 0.3) + ')'; x.lineWidth = 0.6 + R(); x.beginPath(); x.moveTo(0, yy); x.bezierCurveTo(len * 0.3, yy + (R() - 0.5) * 4, len * 0.6, yy + (R() - 0.5) * 4, len, yy * 0.6); x.stroke(); }
    x.fillStyle = 'rgba(255,230,190,.18)'; x.fillRect(0, -w * 0.3, len, w * 0.08); x.restore();
  }

  /* ── the bench: walnut boards, warm lamp, a white satin cushion with gold piping, tassels and buttons (drawn once) ── */
  function bench() {
    var c = mk(W, H), x = c.getContext('2d'), R = rnd('walnut');
    // walnut boards with grain and a varnish sheen
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3a2312'); g.addColorStop(1, '#170d06'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (var i = 0; i < 120; i++) { var y0 = R() * H, a = 0.03 + R() * 0.08; x.strokeStyle = 'rgba(' + (R() < 0.5 ? '140,86,44' : '18,9,3') + ',' + a + ')'; x.lineWidth = 0.5 + R() * 2.4; x.beginPath();
      for (var X = 0; X <= W; X += 12) { var yy = y0 + Math.sin(X / (50 + R() * 50) + i) * 2.5 + Math.sin(X / 190 + i * 0.7) * 6; X ? x.lineTo(X, yy) : x.moveTo(X, yy); } x.stroke(); }
    [H * 0.33, H * 0.71].forEach(function (sy) { x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, sy, W, 2); x.fillStyle = 'rgba(255,200,140,.08)'; x.fillRect(0, sy + 2, W, 1); });
    var vs = x.createLinearGradient(0, H * 0.15, 0, H * 0.55); vs.addColorStop(0, 'rgba(255,220,170,0)'); vs.addColorStop(0.5, 'rgba(255,220,170,.06)'); vs.addColorStop(1, 'rgba(255,220,170,0)'); x.fillStyle = vs; x.fillRect(0, 0, W, H);
    // warm lamp pool
    var L = x.createRadialGradient(W * 0.36, H * 0.3, 10, W * 0.44, H * 0.48, W * 0.66); L.addColorStop(0, 'rgba(255,200,120,.42)'); L.addColorStop(0.45, 'rgba(255,160,70,.12)'); L.addColorStop(1, 'rgba(0,0,0,.62)'); x.fillStyle = L; x.fillRect(0, 0, W, H);
    // the lamp: worn brass arm & cup, green glass shade
    x.save(); x.lineCap = 'round'; x.strokeStyle = brass(x, 0, 0, 0, 140, true); x.lineWidth = 9; x.beginPath(); x.moveTo(-12, 124); x.lineTo(70, 42); x.lineTo(150, 20); x.stroke();
    x.strokeStyle = 'rgba(255,244,204,.6)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-12, 120); x.lineTo(68, 38); x.lineTo(148, 16); x.stroke();
    var kj = x.createRadialGradient(68, 38, 1, 70, 42, 9); kj.addColorStop(0, '#fff1c4'); kj.addColorStop(1, '#6b4612'); x.fillStyle = kj; x.beginPath(); x.arc(70, 42, 8, 0, TAU); x.fill();
    var sh = x.createLinearGradient(112, 0, 236, 30); sh.addColorStop(0, '#0b2a1a'); sh.addColorStop(0.42, '#2f8a5a'); sh.addColorStop(0.55, '#5fc28c'); sh.addColorStop(1, '#0b2a1a');
    x.fillStyle = sh; x.beginPath(); x.moveTo(118, 22); x.quadraticCurveTo(172, -16, 228, 20); x.lineTo(238, 35); x.lineTo(108, 37); x.closePath(); x.fill();
    x.fillStyle = brass(x, 106, 0, 240, 0, true); x.fillRect(106, 34, 134, 5);
    var bl = x.createRadialGradient(172, 42, 2, 172, 42, 46); bl.addColorStop(0, 'rgba(255,244,214,1)'); bl.addColorStop(0.3, 'rgba(255,220,150,.5)'); bl.addColorStop(1, 'rgba(255,200,120,0)'); x.fillStyle = bl; x.beginPath(); x.arc(172, 42, 46, 0, TAU); x.fill(); x.restore();

    // ── the cushion: a puffed square of white satin in slight perspective ──
    var cx = W / 2, cy = H / 2 + 34, hw = 220, hh = 112, pinch = 16;
    var C = [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw + 14, cy + hh], [cx - hw - 14, cy + hh]];   // far edge a little narrower
    function cushion(o) { o = o || 0; x.beginPath();
      for (var k = 0; k < 4; k++) { var p0 = C[k], p1 = C[(k + 1) % 4], mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, nx = (p1[1] - p0[1]), ny = -(p1[0] - p0[0]), nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
        if (!k) x.moveTo(p0[0], p0[1]); x.quadraticCurveTo(mx - nx * (pinch + o), my - ny * (pinch + o), p1[0], p1[1]); }
      x.closePath(); }
    // shadow on the wood (soft, offset away from the lamp)
    x.save(); x.filter = 'blur(14px)'; x.fillStyle = 'rgba(0,0,0,.7)'; x.translate(18, 26); cushion(-6); x.fill(); x.restore(); x.filter = 'none';
    // satin body
    var base = x.createLinearGradient(cx - hw, cy - hh, cx + hw, cy + hh); base.addColorStop(0, '#fffdf8'); base.addColorStop(0.45, '#f1ebdf'); base.addColorStop(1, '#b9b0a0');
    x.fillStyle = base; cushion(); x.fill();
    x.save(); cushion(); x.clip();
    var hl = x.createRadialGradient(cx - 70, cy - 46, 10, cx - 40, cy - 20, 260); hl.addColorStop(0, 'rgba(255,255,255,.95)'); hl.addColorStop(0.35, 'rgba(255,252,244,.35)'); hl.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = hl; x.fillRect(0, 0, W, H);
    // the puffed edge rolls into shadow
    x.lineWidth = 60; x.strokeStyle = 'rgba(70,56,36,.42)'; x.filter = 'blur(14px)'; cushion(-4); x.stroke(); x.filter = 'none';
    x.save(); x.translate(4, 7); x.lineWidth = 10; x.strokeStyle = 'rgba(255,255,255,.55)'; x.filter = 'blur(5px)'; cushion(-14); x.stroke(); x.restore(); x.filter = 'none';   // the rolled edge catches the lamp
    // satin sheen bands
    for (var b = 0; b < 3; b++) { var sb = x.createLinearGradient(cx - hw, cy - hh + b * 60, cx + hw, cy + hh + b * 60); sb.addColorStop(0.3, 'rgba(255,255,255,0)'); sb.addColorStop(0.42, 'rgba(255,255,255,' + (0.28 - b * 0.07) + ')'); sb.addColorStop(0.5, 'rgba(255,255,255,0)'); x.fillStyle = sb; x.fillRect(0, 0, W, H); }
    // tufts: buttons pull the satin in — radiating creases with a shadow and a highlight side
    var T = [[cx - 120, cy - 44], [cx + 120, cy - 44], [cx - 128, cy + 52], [cx + 128, cy + 52]];
    T.forEach(function (q) { var dg = x.createRadialGradient(q[0], q[1], 2, q[0], q[1], 46); dg.addColorStop(0, 'rgba(70,56,36,.45)'); dg.addColorStop(1, 'rgba(70,56,36,0)'); x.fillStyle = dg; x.beginPath(); x.arc(q[0], q[1], 46, 0, TAU); x.fill();
      for (var f = 0; f < 6; f++) { var ang = f / 6 * TAU + 0.3, l = 30 + R() * 14, ex = q[0] + Math.cos(ang) * l, ey = q[1] + Math.sin(ang) * l * 0.8, mx2 = q[0] + Math.cos(ang + 0.25) * l * 0.5, my2 = q[1] + Math.sin(ang + 0.25) * l * 0.4;
        x.strokeStyle = 'rgba(90,72,46,.22)'; x.lineWidth = 3; x.beginPath(); x.moveTo(q[0], q[1]); x.quadraticCurveTo(mx2, my2, ex, ey); x.stroke();
        x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(q[0] + 1.5, q[1] - 1.5); x.quadraticCurveTo(mx2 + 1.5, my2 - 1.5, ex + 1, ey - 1); x.stroke(); } });
    x.restore();
    // gold piping (a twisted cord): a metallic tube + a highlight + the twist
    x.save(); x.lineJoin = 'round'; x.lineWidth = 7; x.strokeStyle = gold(x, cx - hw, cy - hh, cx + hw, cy + hh); cushion(); x.stroke();
    x.lineWidth = 1.6; x.strokeStyle = 'rgba(255,248,210,.9)'; x.translate(-1, -2); cushion(); x.stroke(); x.restore();
    x.save(); cushion(); x.setLineDash([2, 5]); x.lineWidth = 7; x.strokeStyle = 'rgba(90,60,10,.55)'; x.stroke(); x.restore();
    // gold buttons
    T.forEach(function (q) { x.fillStyle = 'rgba(40,28,10,.5)'; x.beginPath(); x.arc(q[0] + 2, q[1] + 3, 7.5, 0, TAU); x.fill();
      var bt = x.createRadialGradient(q[0] - 2.5, q[1] - 2.5, 0.5, q[0], q[1], 8); bt.addColorStop(0, '#fffbe0'); bt.addColorStop(0.35, '#f0c85a'); bt.addColorStop(0.8, '#8a5c10'); bt.addColorStop(1, '#4a3006'); x.fillStyle = bt; x.beginPath(); x.arc(q[0], q[1], 7, 0, TAU); x.fill(); });
    // gold tassels at the corners
    C.forEach(function (p, k) { var dx = k === 0 || k === 3 ? -1 : 1, dy = k < 2 ? -1 : 1, tx = p[0] + dx * 6, ty = p[1] + dy * 4;
      x.save(); x.translate(tx, ty); x.rotate(Math.atan2(dy * 0.6, dx) - Math.PI / 2 + (dx < 0 ? 0.35 : -0.35) * (dy > 0 ? 1 : -1));
      x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.ellipse(6, 26, 9, 16, 0, 0, TAU); x.fill();
      for (var s2 = 0; s2 < 14; s2++) { var off = (s2 - 7) * 1.1; x.strokeStyle = s2 % 3 ? '#c99a2e' : '#ffe39a'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(off * 0.5, 8); x.quadraticCurveTo(off, 20, off * 1.3 + (R() - 0.5), 34 + R() * 3); x.stroke(); }
      var cap = x.createRadialGradient(-2, 1, 1, 0, 4, 8); cap.addColorStop(0, '#fff6c8'); cap.addColorStop(0.5, '#d9a63e'); cap.addColorStop(1, '#5a3b08'); x.fillStyle = cap; x.beginPath(); x.ellipse(0, 5, 6, 7, 0, 0, TAU); x.fill();
      x.fillStyle = gold(x, -6, 0, 6, 0); x.fillRect(-5, 9, 10, 3); x.restore(); });
    // a final vignette
    var vg = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.72); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = vg; x.fillRect(0, 0, W, H);
    return c;
  }

  /* ── the stone: the real gem art if we have it, otherwise a crystal in the gem colour ── */
  function stoneLayer(o) {
    var S = 320, c = mk(W, H), x = c.getContext('2d'), cx = W / 2, cy = H / 2 + 22;
    x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 22; x.shadowOffsetY = 10;
    if (o.img && o.img.width) x.drawImage(o.img, cx - S / 2, cy - S / 2, S, S);
    else { var g = x.createLinearGradient(cx - 120, cy - 50, cx + 120, cy + 50); g.addColorStop(0, o.color || '#6fb3e8'); g.addColorStop(1, '#ffffff'); x.fillStyle = g; x.globalAlpha = 0.85;
      x.beginPath(); x.moveTo(cx - 130, cy - 40); x.lineTo(cx + 90, cy - 46); x.lineTo(cx + 140, cy); x.lineTo(cx + 90, cy + 46); x.lineTo(cx - 130, cy + 40); x.closePath(); x.fill(); }
    x.restore();
    // bounding box of the stone (alpha) → feature mapping + coverage cells
    var id = x.getImageData(0, 0, W, H).data, x0 = W, x1 = 0, y0 = H, y1 = 0, A = function (px, py) { px = px | 0; py = py | 0; return px < 0 || py < 0 || px >= W || py >= H ? 0 : id[(py * W + px) * 4 + 3]; };
    for (var yy = 0; yy < H; yy += 3) for (var xx = 0; xx < W; xx += 3) if (A(xx, yy) > 150) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
    if (x1 <= x0) { x0 = cx - 120; x1 = cx + 120; y0 = cy - 50; y1 = cy + 50; }
    return { c: c, alpha: A, box: { x0: x0, x1: x1, y0: y0, y1: y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 } };
  }
  function featurePos(B, f) { var hw = (B.y1 - B.y0) / 2;
    if (f.depth != null) return { x: B.x0 + f.u * (B.x1 - B.x0), y: B.cy + (f.depth - 0.5) * hw * 1.1 };
    return { x: B.x0 + f.u * (B.x1 - B.x0), y: B.cy + Math.sin((f.a || 0) * Math.PI / 180) * (f.r || 0) * hw * 0.85 }; }

  /* ── what only the loupe shows: cleavage sheen, fractures, inclusions ── */
  function detailLayer(ST, F, seed) {
    var c = mk(W, H), x = c.getContext('2d'), B = ST.box, R = rnd(seed || 'd');
    x.drawImage(ST.c, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = 'rgba(255,240,215,.06)'; x.fillRect(0, 0, W, H);
    if (F.cleave && F.cleave.type !== 'none' && F.cleave.ang != null) {   // parallel cleavage traces — a faint rainbow sheen
      var n = F.cleave.type === 'perfect' ? 9 : F.cleave.type === 'good' ? 6 : 3, a = F.cleave.ang * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
      for (var i = 0; i < n; i++) { var off = (i - (n - 1) / 2) * 22, px = B.cx + nx * off, py = B.cy + ny * off, hue = (i * 40 + 180) % 360;
        x.strokeStyle = 'hsla(' + hue + ',80%,80%,' + (F.cleave.type === 'perfect' ? 0.42 : 0.26) + ')'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(px - dx * 400, py - dy * 400); x.lineTo(px + dx * 400, py + dy * 400); x.stroke(); }
      for (var dir = 1; dir < Math.min(4, F.cleave.dirs || 1); dir++) { var a2 = a + dir * Math.PI / (F.cleave.dirs + 0.0001) * 0.9, dx2 = Math.cos(a2), dy2 = Math.sin(a2);
        for (var j = -2; j <= 2; j++) { x.strokeStyle = 'rgba(220,240,255,.2)'; x.beginPath(); x.moveTo(B.cx - dy2 * j * 26 - dx2 * 400, B.cy + dx2 * j * 26 - dy2 * 400); x.lineTo(B.cx - dy2 * j * 26 + dx2 * 400, B.cy + dx2 * j * 26 + dy2 * 400); x.stroke(); } }
    }
    /* each inclusion drawn the way it really looks under 10× (after the GIA micro-features charts) */
    function crystal(sz, fill, edge, sides) { x.fillStyle = fill; x.strokeStyle = edge; x.lineWidth = 0.8; x.beginPath(); for (var h6 = 0; h6 < sides; h6++) { var a6 = h6 / sides * TAU + 0.3; h6 ? x.lineTo(Math.cos(a6) * sz, Math.sin(a6) * sz) : x.moveTo(Math.cos(a6) * sz, Math.sin(a6) * sz); } x.closePath(); x.fill(); x.stroke(); }
    function needles(n, len, ang, col, w0) { x.strokeStyle = col; x.lineWidth = w0 || 0.7; for (var q = 0; q < n; q++) { var ox = (R() - 0.5) * 22, oy = (R() - 0.5) * 16, L = len * (0.5 + R() * 0.7); x.beginPath(); x.moveTo(ox - Math.cos(ang) * L / 2, oy - Math.sin(ang) * L / 2); x.lineTo(ox + Math.cos(ang) * L / 2, oy + Math.sin(ang) * L / 2); x.stroke(); } }
    var DRAW = [
      [/silk/i, function () { [0, 60, 120].forEach(function (d0) { needles(7, 18, ((f.a || 0) + d0) * Math.PI / 180, 'rgba(255,240,215,.75)', 0.5); }); }],   // rutile silk: three sets of needles meeting at 60°/120°
      [/rutile needles \(70/i, function () { [0, 70].forEach(function (d0) { needles(6, 20, ((f.a || 0) + d0) * Math.PI / 180, 'rgba(255,230,190,.8)', 0.7); }); }],   // garnet: coarser, at 70°/110°
      [/rain|growth tube|etch tube|etch channel/i, function () { needles(9, 34, Math.PI / 2 * 0 + (f.a || 0) / 57 * 0.1, 'rgba(235,245,255,.85)', 1); }],   // long, even-sided, parallel to the c-axis
      [/trichite/i, function () { x.strokeStyle = 'rgba(240,250,255,.8)'; x.lineWidth = 0.6; for (var q = 0; q < 6; q++) { x.beginPath(); var y0 = (R() - 0.5) * 14; x.moveTo(-16, y0); for (var t = -16; t <= 16; t += 4) x.lineTo(t, y0 + Math.sin(t / 3 + q) * 2.5); x.stroke(); } }],
      [/three-phase/i, function () { x.strokeStyle = 'rgba(255,255,255,.9)'; x.fillStyle = 'rgba(210,235,255,.25)'; x.lineWidth = 1; x.beginPath(); [[-10, -3], [-4, -7], [6, -5], [11, 1], [4, 6], [-7, 5]].forEach(function (q, i) { i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); x.closePath(); x.fill(); x.stroke();
        x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.arc(3, -1, 2.2, 0, TAU); x.fill(); x.fillStyle = 'rgba(250,250,240,.95)'; x.fillRect(-6, -1, 3.2, 3.2); }],   // jagged cavity: liquid + gas bubble + a cube of halite
      [/two-phase|liquid feather|fluid/i, function () { x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1; x.beginPath(); x.ellipse(0, 0, 9, 4.5, (f.a || 0) / 57, 0, TAU); x.stroke(); x.fillStyle = 'rgba(200,230,255,.8)'; x.beginPath(); x.arc(3, -1, 2, 0, TAU); x.fill(); if (/immiscible/i.test(k)) { x.strokeStyle = 'rgba(255,220,160,.7)'; x.beginPath(); x.arc(3, -1, 3.4, 0, TAU); x.stroke(); } }],
      [/jardin|garden|mossy/i, function () { x.strokeStyle = 'rgba(230,255,235,.7)'; x.lineWidth = 0.6; for (var q = 0; q < 14; q++) { x.beginPath(); var a0 = R() * TAU; x.moveTo(0, 0); x.quadraticCurveTo(Math.cos(a0) * 8, Math.sin(a0) * 8 - 3, Math.cos(a0 + 0.4) * 15, Math.sin(a0 + 0.4) * 12); x.stroke(); } }],
      [/lily pad/i, function () { var g = x.createRadialGradient(0, 0, 1, 0, 0, 13); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 13, 9, (f.a || 0) / 57, 0, TAU); x.fill(); crystal(2.4, 'rgba(10,10,10,.95)', 'rgba(60,60,60,1)', 4); }],   // decrepitation halo round a chromite
      [/horsetail/i, function () { x.strokeStyle = 'rgba(255,240,190,.85)'; x.lineWidth = 0.5; for (var q = 0; q < 26; q++) { var a1 = -0.6 + q / 26 * 1.2 + (f.a || 0) / 57; x.beginPath(); x.moveTo(-10, 6); x.quadraticCurveTo(-2, 0, -10 + Math.cos(a1) * 22, 6 + Math.sin(a1) * 22 - 14); x.stroke(); } }],   // radiating chrysotile fibres
      [/tiger stripes|twinning|banding|colour zoning|growth zoning|phantom/i, function () { var hex = /hexagonal|angular|phantom/i.test(k); x.strokeStyle = /phantom/i.test(k) ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.3)'; x.lineWidth = 1.4;
        for (var q = 0; q < 5; q++) { var r0 = 4 + q * 3.5; x.beginPath(); if (hex) { for (var h = 0; h <= 6; h++) { var a7 = h / 6 * TAU; h ? x.lineTo(Math.cos(a7) * r0, Math.sin(a7) * r0) : x.moveTo(r0, 0); } } else { x.moveTo(-18, -8 + q * 4); x.lineTo(18, -10 + q * 4 + Math.sin(q) * 2); } x.stroke(); } }],
      [/octahedral negative|negative crystal/i, function () { x.strokeStyle = 'rgba(255,255,255,.85)'; x.fillStyle = 'rgba(200,230,255,.2)'; x.lineWidth = 0.8; for (var q = 0; q < (/octahedral/i.test(k) ? 4 : 1); q++) { x.save(); x.translate(q * 6 - 9, q * 2); x.beginPath(); x.moveTo(0, -5); x.lineTo(4, 0); x.lineTo(0, 5); x.lineTo(-4, 0); x.closePath(); x.fill(); x.stroke(); x.restore(); } }],
      [/halo/i, function () { x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 0.8; x.beginPath(); x.ellipse(0, 0, 11, 7, 0.4, 0, TAU); x.stroke(); crystal(3, 'rgba(240,220,170,.9)', 'rgba(90,70,30,.9)', 4); }],   // zircon with a tension disc
      [/pyrite|sulph|sulfide/i, function () { crystal(3.4, 'rgba(210,180,90,.95)', 'rgba(255,240,170,1)', 4); }],
      [/mica|biotite|graphite|platelet|flake/i, function () { for (var q = 0; q < 3; q++) { x.save(); x.translate((R() - 0.5) * 14, (R() - 0.5) * 10); crystal(3 + R() * 2, /graphite|biotite/i.test(k) ? 'rgba(25,25,25,.85)' : 'rgba(230,220,190,.6)', 'rgba(255,255,255,.5)', 6); x.restore(); } }],
      [/feather|fingerprint|veil|fracture|crack|crazing|lace/i, function () { x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 0.6;
        if (/crazing/i.test(k)) { for (var q = 0; q < 10; q++) { x.beginPath(); x.moveTo((R() - 0.5) * 24, (R() - 0.5) * 16); x.lineTo((R() - 0.5) * 24, (R() - 0.5) * 16); x.stroke(); } return; }
        if (/fingerprint|veil|lace/i.test(k)) { for (var q2 = 0; q2 < 7; q2++) { for (var t2 = -14; t2 <= 14; t2 += 2.2) { x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect(t2, Math.sin(t2 / 6 + q2) * 2 + q2 * 2.4 - 7, 1, 1); } } return; }   // healed fracture: curving rows of tiny fluid droplets
        for (var q3 = 0; q3 < 9; q3++) { x.beginPath(); x.arc(-4 + q3 * 1.2, 0, 4 + q3 * 1.6, -0.9, 0.9); x.stroke(); } }],
      [/cloud|pinpoint|sand|potch|spot|dendrite|matrix/i, function () { var dark = /black|potch|spot|dendrite|matrix|manganese/i.test(k); for (var q = 0; q < 22; q++) { x.fillStyle = dark ? 'rgba(20,20,20,.8)' : 'rgba(255,255,255,.7)'; x.beginPath(); x.arc((R() - 0.5) * 22, (R() - 0.5) * 14, 0.6 + R() * 1.1, 0, TAU); x.fill(); } }],
      [/heat-wave|roiled/i, function () { x.strokeStyle = 'rgba(255,240,220,.35)'; x.lineWidth = 1.2; for (var q = 0; q < 5; q++) { x.beginPath(); for (var t = -18; t <= 18; t += 3) x.lineTo(t, q * 4 - 8 + Math.sin(t / 4 + q * 2) * 2.5); x.stroke(); } }],
      [/needle|goethite/i, function () { needles(5, 16, (f.a || 0) / 57, /goethite/i.test(k) ? 'rgba(200,110,40,.9)' : 'rgba(255,230,180,.85)', 0.8); }],
      [/crystal|cavity|apatite|calcite|albite|analcime|lepidolite|quartz/i, function () { crystal(5, 'rgba(30,30,35,.65)', 'rgba(255,255,255,.75)', /calcite|cavity/i.test(k) ? 4 : 6); }],
    ];
    var f, k;
    if (!F.opaque) (F.inclusions || []).forEach(function (f0) { f = f0; k = String(f.kind || ''); var p = featurePos(B, f); x.save(); x.translate(p.x, p.y);
      for (var di = 0; di < DRAW.length; di++) if (DRAW[di][0].test(k)) { DRAW[di][1](); break; }
      x.restore(); });
    (F.opaque ? (F.fractures || []).filter(function (q) { return q.depth < 0.35; }) : (F.fractures || [])).forEach(function (f) { var p = featurePos(B, f), a = (f.ang || 0) * Math.PI / 180, L = (f.len || 0.3) * (B.x1 - B.x0) * 0.45, pts = [], N = 10;
      for (var i2 = 0; i2 <= N; i2++) { var t = i2 / N - 0.5; pts.push([p.x + Math.cos(a) * L * t + (R() - 0.5) * 5, p.y + Math.sin(a) * L * t + (R() - 0.5) * 5]); }
      x.lineCap = 'round'; x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 3.2; x.beginPath(); pts.forEach(function (q, i3) { i3 ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); x.stroke();
      var gl = x.createLinearGradient(pts[0][0], pts[0][1], pts[N][0], pts[N][1]); gl.addColorStop(0, 'rgba(255,255,255,.95)'); gl.addColorStop(0.5, 'rgba(255,200,240,.9)'); gl.addColorStop(1, 'rgba(180,240,255,.95)');
      x.strokeStyle = gl; x.lineWidth = 1.3; x.beginPath(); pts.forEach(function (q, i3) { i3 ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); x.stroke(); });
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  /* ── the brass loupe: knurled worn-brass bezel, a turned walnut handle with a brass ferrule ── */
  var WEAR = null;
  function drawLoupe(x, px, py, LR, rot, scene, det, M) {
    if (!WEAR) { WEAR = mk(2 * (LR + 22), 2 * (LR + 22)); var wx = WEAR.getContext('2d'), RW = rnd('wear'); patina(wx, RW, LR + 22, LR + 22, LR + 1, LR + 17, 220); }
    // soft shadow of lens + handle on the bench
    x.save(); x.filter = 'blur(8px)'; x.fillStyle = 'rgba(0,0,0,.5)'; x.beginPath(); x.ellipse(px + 20, py + 28, LR + 10, (LR + 10) * 0.86, 0, 0, TAU); x.fill();
    x.translate(px + 20, py + 28); x.rotate(0.72); x.fillRect(LR + 10, -10, 120, 20); x.restore(); x.filter = 'none';
    // handle: ferrule + turned walnut
    x.save(); x.translate(px, py); x.rotate(0.72);
    var fr = x.createLinearGradient(0, -10, 0, 10); fr.addColorStop(0, '#4a3210'); fr.addColorStop(0.3, '#f6dc94'); fr.addColorStop(0.5, '#c8973f'); fr.addColorStop(1, '#3a2408'); x.fillStyle = fr; x.fillRect(LR + 10, -8, 30, 16);
    x.fillStyle = 'rgba(40,25,5,.6)'; [LR + 16, LR + 22, LR + 34].forEach(function (rx) { x.fillRect(rx, -8, 1.4, 16); });
    x.translate(LR + 40, 0); walnutRod(x, 104, 21, rnd('handle')); x.restore();
    // the magnified view
    x.save(); x.beginPath(); x.arc(px, py, LR, 0, TAU); x.clip();
    x.fillStyle = '#0c0805'; x.fillRect(px - LR, py - LR, LR * 2, LR * 2);
    x.translate(px, py); x.scale(M, M); x.translate(-px, -py); x.drawImage(scene, 0, 0); x.drawImage(det, 0, 0);
    x.restore();
    // glass: inner vignette, a curved reflection of the lamp, a rim refraction
    x.save(); var vg = x.createRadialGradient(px, py, LR * 0.55, px, py, LR); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = vg; x.beginPath(); x.arc(px, py, LR, 0, TAU); x.fill();
    x.beginPath(); x.arc(px, py, LR, 0, TAU); x.clip();
    var sh = x.createLinearGradient(px - LR, py - LR, px + LR * 0.2, py + LR * 0.1); sh.addColorStop(0, 'rgba(255,250,235,.32)'); sh.addColorStop(0.4, 'rgba(255,255,255,0)'); x.fillStyle = sh; x.fillRect(px - LR, py - LR, LR * 2, LR * 2);
    x.fillStyle = 'rgba(255,244,214,.55)'; x.beginPath(); x.ellipse(px - LR * 0.42, py - LR * 0.5, LR * 0.2, LR * 0.07, -0.7, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 3; x.beginPath(); x.arc(px, py, LR - 3, Math.PI * 0.15, Math.PI * 0.55); x.stroke(); x.restore();
    // the bezel: knurled teeth (each tooth shaded by its angle to the lamp), a domed brass ring, a bevel, wear
    x.save(); x.translate(px, py); var N = 72; x.fillStyle = '#3a2408'; x.beginPath(); x.arc(0, 0, LR + 17, 0, TAU); x.arc(0, 0, LR + 10, TAU, 0, true); x.fill();
    for (var i = 0; i < N; i++) { var a0 = rot + i / N * TAU, a1 = a0 + TAU / N * 0.68, lit = 0.5 + 0.5 * Math.cos(a0 + 2.3);
      x.fillStyle = 'rgb(' + Math.round(90 + lit * 150) + ',' + Math.round(60 + lit * 115) + ',' + Math.round(18 + lit * 60) + ')';
      x.beginPath(); x.arc(0, 0, LR + 18, a0, a1); x.arc(0, 0, LR + 11, a1, a0, true); x.closePath(); x.fill(); }
    x.lineWidth = 12; x.strokeStyle = brass(x, -LR, -LR, LR, LR, true); x.beginPath(); x.arc(0, 0, LR + 6, 0, TAU); x.stroke();
    var dome = x.createRadialGradient(0, 0, LR, 0, 0, LR + 12); dome.addColorStop(0, 'rgba(40,24,4,.55)'); dome.addColorStop(0.35, 'rgba(255,240,190,.25)'); dome.addColorStop(0.7, 'rgba(0,0,0,0)'); dome.addColorStop(1, 'rgba(30,18,2,.6)');
    x.strokeStyle = dome; x.beginPath(); x.arc(0, 0, LR + 6, 0, TAU); x.stroke();
    x.lineWidth = 1.2; x.strokeStyle = 'rgba(255,246,210,.7)'; x.beginPath(); x.arc(0, 0, LR + 9.5, Math.PI * 1.05, Math.PI * 1.6); x.stroke();
    x.strokeStyle = 'rgba(40,24,4,.85)'; x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, LR + 0.5, 0, TAU); x.stroke();
    x.drawImage(WEAR, -(LR + 22), -(LR + 22));
    x.fillStyle = 'rgba(40,24,4,.85)'; x.font = '700 8px Georgia,serif'; x.textAlign = 'center'; x.save(); x.rotate(-1.1); x.fillText('10×  ·  TRIPLET', 0, -LR - 3.5); x.restore(); x.restore();
  }

  function shellCanvas(host) {
    host.innerHTML = ''; host.style.position = 'relative';
    var cv = mk(W, H); cv.style.cssText = 'display:block;width:100%;height:auto;max-height:100%;border-radius:12px;touch-action:none;cursor:none;background:#120a05;box-shadow:inset 0 0 0 1px rgba(201,162,74,.4)';
    var dpr = Math.min(2, w.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; host.appendChild(cv);
    var x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    function pos(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height, touch: e.pointerType === 'touch' }; }
    return { cv: cv, x: x, pos: pos };
  }

  /* ════════ 🔎 APPRAISE ════════ */
  function appraise(host, o) {
    o = o || {}; var F = o.features || {};
    return new Promise(function (resolve) {
      var S = shellCanvas(host), x = S.x, BG = bench(), ST = stoneLayer(o), DET = detailLayer(ST, F, o.seed), B = ST.box;
      var scene = mk(W, H), sx = scene.getContext('2d'); sx.drawImage(BG, 0, 0); sx.drawImage(ST.c, 0, 0);
      var M = 2.6, LR = 82, P = { x: W / 2, y: H / 2 - 30 }, rot = 0, alive = true, raf = 0, t0 = performance.now(), lastT = t0, last = { x: P.x, y: P.y };
      // coverage cells over the stone
      var cells = []; for (var gy = B.y0 + 6; gy <= B.y1; gy += 14) for (var gx = B.x0 + 6; gx <= B.x1; gx += 14) if (ST.alpha(gx, gy) > 120) cells.push({ x: gx, y: gy, on: false });
      var feats = F.opaque ? (F.fractures || []).filter(function (q) { return q.depth < 0.35; }).map(function (f) { return { id: f.id, kind: 'fracture', label: 'Surface fracture', f: f }; }) : [].concat((F.fractures || []).map(function (f) { return { id: f.id, kind: 'fracture', label: 'Fracture', f: f }; }), (F.inclusions || []).map(function (f) { return { id: f.id, kind: 'inc', label: f.kind || 'inclusion', f: f }; }));
      feats.forEach(function (q) { var p = featurePos(B, q.f); q.x = p.x; q.y = p.y; q.dwell = 0; q.found = false; });
      var cleaveSeen = 0, tags = [];
      var ui = d.createElement('div'); ui.className = 'tma-ui';
      ui.innerHTML = '<div class="tma-meter"><span id="tma-cov"></span></div><div class="tma-row"><span id="tma-covt">0% examined</span><span id="tma-fnd">0 features logged</span></div>'
        + '<div class="tma-log" id="tma-log"></div><button class="tma-btn" id="tma-go" disabled>📜 Write the appraisal</button>';
      host.appendChild(ui);
      var $ = function (id) { return ui.querySelector('#' + id); };
      function update() {
        var cov = cells.length ? cells.filter(function (c) { return c.on; }).length / cells.length : 1, nf = feats.filter(function (q) { return q.found; }).length;
        $('tma-cov').style.width = Math.round(cov * 100) + '%'; $('tma-covt').textContent = Math.round(cov * 100) + '% examined' + (cov < 0.75 ? ' — sweep the loupe over every part of the stone' : ' ✓');
        $('tma-fnd').textContent = nf + ' feature' + (nf === 1 ? '' : 's') + ' logged'; $('tma-go').disabled = cov < 0.75;
        return cov;
      }
      function log(html) { var e = d.createElement('div'); e.innerHTML = html; $('tma-log').prepend(e); }
      if (F.opaque) log('<b style="color:#cfd6de">◼ Opaque stone</b> — no light passes through, so the loupe shows only the surface: fractures that reach it, lustre and cleavage traces.');
      S.cv.addEventListener('pointermove', function (e) { var p = S.pos(e); P.x = p.x; P.y = p.y - (p.touch ? 70 : 0); });
      S.cv.addEventListener('pointerdown', function (e) { try { S.cv.setPointerCapture(e.pointerId); } catch (_) {} var p = S.pos(e); P.x = p.x; P.y = p.y - (p.touch ? 70 : 0); });
      $('tma-go').onclick = function () { alive = false; cancelAnimationFrame(raf); resolve({ coverage: Math.round(update() * 1000) / 1000, found: feats.filter(function (q) { return q.found; }).map(function (q) { return q.id; }), secs: Math.round((performance.now() - t0) / 1000) }); };
      host.__appraise = { cells: cells, feats: feats, P: P, finish: function () { cells.forEach(function (c) { c.on = true; }); feats.forEach(function (q) { q.found = true; }); update(); $('tma-go').click(); } };   // (tests)
      function frame(t) {
        if (!alive) return; raf = requestAnimationFrame(frame); if (!host.isConnected) { alive = false; return; }
        var dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
        var mv = Math.hypot(P.x - last.x, P.y - last.y); rot += mv * 0.004; last.x = P.x; last.y = P.y;
        var sr = LR / M * 1.25;
        cells.forEach(function (c) { if (!c.on && Math.hypot(c.x - P.x, c.y - P.y) < sr) c.on = true; });
        feats.forEach(function (q) { if (q.found) return; if (Math.hypot(q.x - P.x, q.y - P.y) < LR / M * 0.9) { q.dwell += dt; if (q.dwell > 0.45) { q.found = true; tags.push({ x: q.x, y: q.y, t: t, label: q.kind === 'fracture' ? '⚡ Fracture' : '◈ ' + q.label });
          log(q.kind === 'fracture' ? '<b style="color:#ff9a8a">⚡ Fracture</b> — ' + Math.round(q.f.len * 100) + '% of the length, ' + (q.f.depth > 0.6 ? 'deep' : 'near the surface') : '<b style="color:#bfe3ff">◈ ' + esc(q.label) + '</b>'); } } else q.dwell = Math.max(0, q.dwell - dt); });
        if (!cleaveSeen && F.cleave && F.cleave.type !== 'none' && ST.alpha(P.x, P.y) > 120) { cleaveSeen = t; log('<b style="color:#ffd86b">≡ ' + esc(F.cleave.type) + ' cleavage</b> — ' + (F.cleave.dirs || 1) + ' direction' + ((F.cleave.dirs || 1) > 1 ? 's' : '') + ', traces at ' + F.cleave.ang + '°'); }
        update();
        x.clearRect(0, 0, W, H); x.drawImage(scene, 0, 0);
        var fl = 0.03 * Math.sin(t / 900) + 0.02 * Math.sin(t / 233); x.fillStyle = 'rgba(255,170,80,' + (0.04 + fl).toFixed(3) + ')'; x.fillRect(0, 0, W, H);   // the lamp breathes
        cells.forEach(function (c) { if (c.on) { x.fillStyle = 'rgba(255,216,107,.07)'; x.fillRect(c.x - 7, c.y - 7, 14, 14); } });
        drawLoupe(x, P.x, P.y, LR, rot, scene, DET, M);
        tags = tags.filter(function (g) { return t - g.t < 2600; }); tags.forEach(function (g) { var a = 1 - (t - g.t) / 2600; x.save(); x.globalAlpha = a; x.font = '700 13px Georgia,serif'; x.fillStyle = '#ffe9b0'; x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 3; x.textAlign = 'center'; x.strokeText(g.label, g.x, g.y - 24 - (1 - a) * 18); x.fillText(g.label, g.x, g.y - 24 - (1 - a) * 18); x.restore(); });
      }
      raf = requestAnimationFrame(frame);
    });
  }

  /* ════════ 🧭 ORIENT ════════ */
  function orient(host, o) {
    o = o || {}; var F = o.features || {};
    return new Promise(function (resolve) {
      var S = shellCanvas(host), x = S.x, BG = bench(), ST = stoneLayer(o), B = ST.box, alive = true, raf = 0;
      var scene = mk(W, H), sx = scene.getContext('2d'); sx.drawImage(BG, 0, 0); sx.drawImage(ST.c, 0, 0);
      var cl = F.cleave || { type: 'none' }, hasCl = cl.type !== 'none' && cl.ang != null;
      var V = { angle: 0, pos: 0.5 }, drag = null;
      var fr = (F.fractures || []).map(function (f) { var p = featurePos(B, f); return { f: f, x: p.x, y: p.y }; });
      var ui = d.createElement('div'); ui.className = 'tma-ui';
      ui.innerHTML = '<div class="tma-row"><span>Table angle</span><input type="range" id="tma-ang" min="0" max="180" step="0.5" value="0" style="flex:1"><button class="tma-sm" id="tma-am">◀</button><b id="tma-angv" style="min-width:52px;text-align:center">0°</b><button class="tma-sm" id="tma-ap">▶</button></div>'
        + '<div class="tma-row"><span>Position</span><input type="range" id="tma-pos" min="22" max="78" step="1" value="50" style="flex:1"></div>'
        + '<div class="tma-status" id="tma-st"></div><button class="tma-btn" id="tma-go">✔ Mark the stone &amp; go to the saw</button>';
      host.appendChild(ui);
      var $ = function (id) { return ui.querySelector('#' + id); };
      function off() { if (!hasCl) return null; var dd = Math.abs(V.angle - cl.ang) % 180; return dd > 90 ? 180 - dd : dd; }
      function inside() { return fr.filter(function (q) { return Math.abs(q.f.u - V.pos) < 0.24; }); }
      function status() { var o2 = off(), ins = inside(), bad = hasCl && cl.type === 'perfect' && o2 < 5, warn = hasCl && o2 < 10;
        $('tma-angv').textContent = V.angle.toFixed(1) + '°';
        $('tma-st').innerHTML = (hasCl ? '<div style="color:' + (bad ? '#ff8a7a' : warn ? '#ffd86b' : '#7cff9b') + '">' + (bad ? '⚠ ' : warn ? '◐ ' : '✓ ') + o2.toFixed(1) + '° off the ' + esc(cl.type) + ' cleavage' + (bad ? ' — the stone can split along it! Turn it at least 5° away.' : warn ? ' — workable, more is safer' : '') + '</div>' : '<div style="color:#7cff9b">✓ No cleavage to worry about — orient for the best colour and yield</div>')
          + '<div style="color:' + (ins.length ? '#ff8a7a' : '#7cff9b') + '">' + (ins.length ? '⚡ ' + ins.length + ' fracture' + (ins.length > 1 ? 's' : '') + ' inside the planned stone — slide it along the crystal' : (fr.length ? '✓ The fractures fall in the waste' : '✓ No fractures to avoid')) + '</div>'; }
      function setA(v) { V.angle = ((Math.round(v * 2) / 2) % 180 + 180) % 180; $('tma-ang').value = V.angle; status(); }
      $('tma-ang').oninput = function () { setA(Number(this.value)); };
      $('tma-am').onclick = function () { setA(V.angle - 0.5); }; $('tma-ap').onclick = function () { setA(V.angle + 0.5); };
      $('tma-pos').oninput = function () { V.pos = Number(this.value) / 100; status(); };
      S.cv.style.cursor = 'grab';
      S.cv.addEventListener('pointerdown', function (e) { try { S.cv.setPointerCapture(e.pointerId); } catch (_) {} var p = S.pos(e); drag = { x: p.x, y: p.y, pos: V.pos, ang: V.angle }; });
      S.cv.addEventListener('pointermove', function (e) { if (!drag) return; var p = S.pos(e); V.pos = clamp(drag.pos + (p.x - drag.x) / (B.x1 - B.x0), 0.22, 0.78); $('tma-pos').value = Math.round(V.pos * 100); setA(drag.ang + (p.y - drag.y) * 0.25); });
      S.cv.addEventListener('pointerup', function () { drag = null; }); S.cv.addEventListener('pointercancel', function () { drag = null; });
      $('tma-go').onclick = function () { var o2 = off(); if (hasCl && cl.type === 'perfect' && o2 < 5 && !confirm('The table is only ' + o2.toFixed(1) + '° off a perfect cleavage — it may split while you cut it. Mark it anyway?')) return; alive = false; cancelAnimationFrame(raf); resolve({ angle: V.angle, pos: Math.round(V.pos * 100) / 100 }); };
      host.__orient = { V: V, set: function (a, p) { V.pos = p; setA(a); } };   // (tests)
      status();
      function frame(t) {
        if (!alive) return; raf = requestAnimationFrame(frame); if (!host.isConnected) { alive = false; return; }
        x.clearRect(0, 0, W, H); x.drawImage(scene, 0, 0);
        var cx = B.x0 + V.pos * (B.x1 - B.x0), cy = B.cy, D = 0.48 * (B.x1 - B.x0), Hh = Math.min(D * 0.62, (B.y1 - B.y0) * 0.95);
        // cleavage planes across the crystal
        if (hasCl) { var a = cl.ang * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a); x.save(); x.beginPath(); x.rect(B.x0 - 10, B.y0 - 10, B.x1 - B.x0 + 20, B.y1 - B.y0 + 20); x.clip();
          for (var i = -4; i <= 4; i++) { x.strokeStyle = 'rgba(255,216,107,' + (i === 0 ? 0.85 : 0.3) + ')'; x.setLineDash([7, 5]); x.lineWidth = i === 0 ? 1.8 : 1; x.beginPath(); x.moveTo(B.cx - dy * i * 20 - dx * 400, B.cy + dx * i * 20 - dy * 400); x.lineTo(B.cx - dy * i * 20 + dx * 400, B.cy + dx * i * 20 + dy * 400); x.stroke(); }
          x.setLineDash([]); x.restore(); }
        // fractures (known from the appraisal)
        fr.forEach(function (q) { var a2 = (q.f.ang || 0) * Math.PI / 180, L = (q.f.len || 0.3) * (B.x1 - B.x0) * 0.45, ins = Math.abs(q.f.u - V.pos) < 0.24;
          x.strokeStyle = ins ? 'rgba(255,90,70,.95)' : 'rgba(255,255,255,.45)'; x.lineWidth = ins ? 2.4 : 1.4; x.beginPath(); x.moveTo(q.x - Math.cos(a2) * L / 2, q.y - Math.sin(a2) * L / 2); x.lineTo(q.x + Math.cos(a2) * L / 2, q.y + Math.sin(a2) * L / 2); x.stroke(); });
        // the planned stone (side profile), rotated so its table sits at the chosen angle
        x.save(); x.translate(cx, cy); x.rotate(V.angle * Math.PI / 180);
        var tw = D * 0.56, gw = D, ch = Hh * 0.3, ph = Hh * 0.7, top = -Hh / 2;
        x.fillStyle = 'rgba(160,220,255,.16)'; x.strokeStyle = '#e8fbff'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(-tw / 2, top); x.lineTo(tw / 2, top); x.lineTo(gw / 2, top + ch); x.lineTo(0, top + ch + ph); x.lineTo(-gw / 2, top + ch); x.closePath(); x.fill(); x.stroke();
        x.strokeStyle = '#7cff9b'; x.lineWidth = 3; x.beginPath(); x.moveTo(-tw / 2, top); x.lineTo(tw / 2, top); x.stroke();   // the table
        x.restore();
        // brass protractor around the planned stone
        var PR = D * 0.62; x.save(); x.translate(cx, cy); x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(3, 4, PR + 6, Math.PI, TAU); x.arc(3, 4, PR - 12, TAU, Math.PI, true); x.fill(); x.fillStyle = brass(x, -PR, -PR, PR, 0, true); x.beginPath(); x.arc(0, 0, PR + 6, Math.PI, TAU); x.arc(0, 0, PR - 12, TAU, Math.PI, true); x.closePath(); x.fill(); x.strokeStyle = 'rgba(255,244,204,.6)'; x.lineWidth = 1; x.beginPath(); x.arc(0, 0, PR + 5, Math.PI * 1.1, Math.PI * 1.5); x.stroke(); x.lineWidth = 1;
        for (var g = 0; g <= 180; g += 5) { var ga = Math.PI + g * Math.PI / 180, l2 = g % 30 ? 5 : 10; x.strokeStyle = '#3a2408'; x.beginPath(); x.moveTo(Math.cos(ga) * (PR - 3), Math.sin(ga) * (PR - 3)); x.lineTo(Math.cos(ga) * (PR - 3 - l2), Math.sin(ga) * (PR - 3 - l2)); x.stroke(); }
        var na = Math.PI + V.angle * Math.PI / 180; x.strokeStyle = '#7cff9b'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(na) * (PR + 6), Math.sin(na) * (PR + 6)); x.stroke();
        if (hasCl) { var ca = Math.PI + cl.ang * Math.PI / 180; x.fillStyle = '#ffd86b'; x.beginPath(); x.arc(Math.cos(ca) * PR, Math.sin(ca) * PR, 5, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,90,70,.35)'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, PR, ca - 5 * Math.PI / 180, ca + 5 * Math.PI / 180); x.closePath(); x.fill(); }
        x.restore();
        x.font = '700 12px Georgia,serif'; x.fillStyle = '#ffe9b0'; x.textAlign = 'left'; x.fillText('Drag ↔ to slide the stone · drag ↕ to turn it', 12, H - 12);
      }
      raf = requestAnimationFrame(frame);
    });
  }

  /* ════════ cards ════════ */
  var HEATW = function (h) { return h >= 0.8 ? 'very high — pause often' : h >= 0.6 ? 'high' : h >= 0.4 ? 'moderate' : 'low'; };
  var GC = { AAA: '#ffd86b', AA: '#9fe8b0', A: '#9fd0ff', B: '#d8c7a0', C: '#c9a08a' };
  function reportCard(a, name) {
    if (!a || a.skipped) return '';
    var trend = a.verdict === 'better than it looks' ? '<span style="color:#7cff9b">▲ better than it looks</span>' : a.verdict === 'worse than it looks' ? '<span style="color:#ff9a8a">▼ worse than it looks</span>' : '<span style="color:#d8c7a0">● as it looks</span>';
    var row = function (k, v) { return '<div class="tma-l"><span>' + k + '</span><b>' + v + '</b></div>'; };
    return '<div class="tma-card"><div class="tma-cert">APPRAISAL REPORT</div><div class="tma-name">' + esc(name || 'Rough stone') + '</div>'
      + '<div class="tma-big" style="color:' + (GC[a.trueGrade] || '#ffd86b') + '">' + esc(a.trueGrade) + '</div><div style="text-align:center;font-size:12px;margin-bottom:8px">surface grade ' + esc(a.surfaceGrade) + ' → under the loupe ' + esc(a.trueGrade) + ' · ' + trend + '</div>'
      + row('Hardness', 'Mohs ' + a.hard) + row('Toughness', esc(a.toughWord || a.tough)) + row('Cleavage', a.cleave && a.cleave.type !== 'none' ? esc(a.cleave.type) + ' · ' + a.cleave.dirs + ' dir · ' + a.cleave.ang + '°' : 'none')
      + row('Heat sensitivity', HEATW(a.heat)) + row('Fractures', a.fractures) + row('Inclusions', a.inclusions) + row('Features you logged', a.found + ' / ' + a.of)
      + row('Expected yield', '~' + a.estCarats + ' ct') + row('Value per carat', a.valuePerCt.toLocaleString() + ' gold') + row('Estimated finished value', a.estValue[0].toLocaleString() + ' – ' + a.estValue[1].toLocaleString() + ' gold')
      + (a.rarity ? row('True rarity', esc(a.rarity.tier.label) + ' · ' + esc(a.rarity.oneInText) + (a.rarity.status ? ' · ' + esc(a.rarity.status.label) : '')) + (a.rarity.reasons || []).slice(0, 4).map(function (x) { return '<div style="font-size:11px;color:#c9b88f;padding:1px 0">• <b>' + esc(x.label) + ':</b> ' + esc(x.text) + '</div>'; }).join('') : '')
      + '<div class="tma-tip">' + (a.cleave && a.cleave.type === 'perfect' ? '🧭 Perfect cleavage — orient the table at least 5° off it. ' : '') + (a.fractures ? '⚡ Keep the fractures in the waste when you place the stone. ' : '') + (a.heat >= 0.6 ? '🌡 Heat-sensitive — let it cool between facets.' : '') + '</div></div>';
  }
  var LC = { S: ['#fff2b0', '#d9a520'], A: ['#c8ffd6', '#2f9e55'], B: ['#cfe6ff', '#3d7ccc'], C: ['#ffe6b0', '#c98a1a'], D: ['#ffd2b0', '#c0602a'], E: ['#ffc4c4', '#a83232'] };
  function finishCard(r) {
    var g = r.gem || {}, L = r.grade || g.grade || 'C', col = LC[L] || LC.C, bd = r.breakdown || g.breakdown || [];
    return '<div class="tma-card tma-fin"><div class="tma-cert">FINISHED STONE</div><div class="tma-medal" style="background:radial-gradient(circle at 35% 30%,' + col[0] + ',' + col[1] + ' 70%);">' + esc(L) + '</div>'
      + '<div class="tma-name">' + esc(g.name || 'Gem') + '</div><div style="text-align:center;font-size:12px;margin-bottom:8px">' + esc(g.designName || '') + ' · ' + g.carats + ' ct · grade ' + esc(g.quality || '') + ' · score ' + (r.score != null ? r.score : g.score) + '/100</div>'
      + bd.map(function (b) { var v = b.value != null ? b.value.toLocaleString() + ' gold' : b.mult != null ? '×' + b.mult : b.grade ? (b.grade > 0 ? '+' : '') + b.grade + ' grade' : ''; return '<div class="tma-l"><span>' + esc(b.label) + '<i>' + esc(b.note || '') + '</i></span><b>' + v + '</b></div>'; }).join('')
      + (g.rarity ? '<div style="text-align:center;margin:6px 0 2px;font-size:12.5px;color:#ffe9b0">💎 <b>' + esc(g.rarity.tier.label) + '</b> · ' + esc(g.rarity.oneInText) + (g.rarity.status ? ' · ' + esc(g.rarity.status.label) : '') + '</div>' : '')
      + '<div class="tma-l tma-tot"><span>Value</span><b>' + (g.goldValue || 0).toLocaleString() + ' gold</b></div>'
      + (r.xpGained ? '<div style="text-align:center;margin-top:6px;color:#ffd86b">+' + r.xpGained + ' lapidary XP</div>' : '') + '</div>';
  }
  function css() {
    if (d.getElementById('tma-css')) return; var s = d.createElement('style'); s.id = 'tma-css';
    s.textContent = '.tma-ui{margin-top:8px;font:13px Georgia,serif;color:#f3e6c4}.tma-row{display:flex;align-items:center;gap:8px;margin:5px 0;justify-content:space-between}.tma-meter{height:10px;border-radius:5px;background:#1b130b;border:1px solid rgba(201,162,74,.6);overflow:hidden}.tma-meter span{display:block;height:100%;width:0;background:linear-gradient(90deg,#8a6420,#ffd86b)}'
      + '.tma-log{max-height:84px;overflow:auto;font-size:12px;line-height:1.5;padding:4px 6px;background:rgba(0,0,0,.25);border-radius:8px;margin:4px 0}.tma-btn{display:block;width:100%;padding:11px;border-radius:10px;border:1px solid #c9a24a;background:linear-gradient(180deg,#6b4612,#3a2408);color:#ffe9b0;font:700 14px Georgia,serif;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,240,200,.35)}.tma-btn:disabled{opacity:.45}'
      + '.tma-sm{padding:4px 9px;border-radius:8px;border:1px solid #c9a24a;background:#2a1a0e;color:#ffe9b0;cursor:pointer}.tma-status{font-size:12.5px;line-height:1.55;margin:4px 0 6px}'
      + '.tma-card{position:relative;max-width:440px;margin:6px auto;padding:14px 16px;border-radius:14px;background:radial-gradient(ellipse at top,#3a2615,#1a0f07);border:2px solid #c9a24a;box-shadow:0 0 0 4px #2a1a0e,0 0 0 5px rgba(201,162,74,.5),0 12px 30px rgba(0,0,0,.6);font-family:Georgia,serif;color:#f3e6c4}'
      + '.tma-cert{text-align:center;letter-spacing:4px;font-size:11px;color:#c9a24a}.tma-name{text-align:center;font-size:18px;color:#ffe9b0;margin:2px 0}.tma-big{text-align:center;font-size:54px;font-weight:900;line-height:1.05;text-shadow:0 2px 12px rgba(0,0,0,.6)}'
      + '.tma-l{display:flex;justify-content:space-between;gap:10px;padding:4px 0;border-bottom:1px dotted rgba(201,162,74,.3);font-size:13px}.tma-l span i{display:block;font-style:normal;font-size:11px;color:#a99d84}.tma-l b{color:#ffe9b0;white-space:nowrap}.tma-tot{border-bottom:0;border-top:2px solid #c9a24a;margin-top:4px;font-size:15px}'
      + '.tma-tip{margin-top:8px;font-size:12px;color:#ffd86b}.tma-medal{width:92px;height:92px;margin:6px auto;border-radius:50%;display:flex;align-items:center;justify-content:center;font:900 54px Georgia,serif;color:#2a1806;border:5px solid #c9a24a;box-shadow:0 0 0 3px #6b4612,0 0 26px rgba(255,216,107,.45),inset 0 -6px 12px rgba(0,0,0,.25);text-shadow:0 1px 0 rgba(255,255,255,.5)}';
    d.head.appendChild(s);
  }
  css();
  w.TMAppraise = { appraise: appraise, orient: orient, reportCard: reportCard, finishCard: finishCard, css: css };
})(window, document);
