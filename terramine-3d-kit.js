/* ─────────────────────────────────────────────────────────────────────────────
   TerraMine 3D Kit — shared realistic assets for the surface camp
   (terramine-mine3d.js) and the rock mine / crystal cavern (cave-experience.html).
   Pure procedural (no downloads): high-res canvas textures from multi-octave
   value noise, proper models (round-point shovel, 4-4-0 steam locomotive, ore
   car, western false-front buildings, hexagonal crystals, organic stalactites,
   timber mine sets, hanging lanterns), a sand/dust particle system, and signs &
   labels that always fit their text. three.js r128.
   Usage: TM3D.init(THREE) once, then TM3D.* helpers.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';
  var T = null; // THREE
  var cache = {};
  function init(THREE) { T = THREE; return api; }

  /* ── noise ─────────────────────────────────────────────────────────────── */
  function rng(seed) { var a = seed >>> 0 || 1; return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function makeNoise(seed) {
    var r = rng(seed || 1337), P = new Uint8Array(512), G = new Float32Array(256);
    for (var i = 0; i < 256; i++) { P[i] = i; G[i] = r(); }
    for (i = 255; i > 0; i--) { var j = (r() * (i + 1)) | 0, t = P[i]; P[i] = P[j]; P[j] = t; }
    for (i = 0; i < 256; i++) P[i + 256] = P[i];
    function f(t) { return t * t * (3 - 2 * t); }
    function n2(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; xi &= 255; yi &= 255;
      var a = G[P[P[xi] + yi]], b = G[P[P[xi + 1] + yi]], c = G[P[P[xi] + yi + 1]], d = G[P[P[xi + 1] + yi + 1]];
      var u = f(xf), v = f(yf); return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    }
    function fbm(x, y, oct, lac, gain) { oct = oct || 5; lac = lac || 2; gain = gain || 0.5; var s = 0, a = 0.5, fr = 1, n = 0; for (var o = 0; o < oct; o++) { s += a * n2(x * fr, y * fr); n += a; a *= gain; fr *= lac; } return s / n; }
    return { n2: n2, fbm: fbm };
  }
  var N = makeNoise(20260930);

  function canvas(wd, ht) { var c = document.createElement('canvas'); c.width = wd; c.height = ht || wd; return c; }
  function toTex(c, rep) {
    var t = new T.CanvasTexture(c);
    if (T.sRGBEncoding !== undefined) t.encoding = T.sRGBEncoding;
    t.wrapS = t.wrapT = T.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]);
    t.anisotropy = 8; return t;
  }
  function dataTex(c, rep) { var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); t.anisotropy = 8; return t; }
  function hexRgb(h) { h = String(h).replace('#', ''); var n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) { return a + (b - a) * t; }
  // Paint a canvas pixel-by-pixel from a function (x,y)->[r,g,b], plus a height map for bump.
  function paint(size, fn) {
    var c = canvas(size), h = canvas(size), x = c.getContext('2d'), hx = h.getContext('2d');
    var img = x.createImageData(size, size), him = hx.createImageData(size, size);
    for (var j = 0; j < size; j++) for (var i = 0; i < size; i++) {
      var o = fn(i / size, j / size, i, j), k = (j * size + i) * 4;
      img.data[k] = o[0]; img.data[k + 1] = o[1]; img.data[k + 2] = o[2]; img.data[k + 3] = 255;
      var hv = Math.max(0, Math.min(255, (o[3] == null ? 0.5 : o[3]) * 255)); him.data[k] = him.data[k + 1] = him.data[k + 2] = hv; him.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0); hx.putImageData(him, 0, 0); return { color: c, height: h };
  }
  // Tileable fbm (wraps at period p)
  function tfbm(u, v, scale, oct) {
    var s = scale, a = N.fbm(u * s, v * s, oct), b = N.fbm((u - 1) * s, v * s, oct), c = N.fbm(u * s, (v - 1) * s, oct), d = N.fbm((u - 1) * s, (v - 1) * s, oct);
    return mix(mix(a, b, u), mix(c, d, u), v);
  }

  /* ── textures ──────────────────────────────────────────────────────────── */
  function sand(opts) {
    opts = opts || {}; var key = 'sand' + (opts.base || '') + (opts.wet ? 'w' : '');
    if (cache[key]) return cache[key];
    var b = hexRgb(opts.base || '#d6b27a'), size = 512;
    var p = paint(size, function (u, v) {
      var n = tfbm(u, v, 6, 5), fine = tfbm(u, v, 48, 3), ripple = Math.sin((v * 22 + tfbm(u, v, 3, 3) * 6) * Math.PI) * 0.5 + 0.5;
      var grain = N.n2(u * 900, v * 900);
      var l = 0.82 + n * 0.28 + ripple * 0.06 + (fine - 0.5) * 0.18 + (grain > 0.93 ? 0.18 : grain < 0.06 ? -0.2 : 0);
      if (opts.wet) l *= 0.72;
      return [Math.min(255, b[0] * l), Math.min(255, b[1] * l * (0.98 + grain * 0.04)), Math.min(255, b[2] * l * 0.96), 0.5 + ripple * 0.25 + (fine - 0.5) * 0.5];
    });
    return (cache[key] = { map: toTex(p.color, opts.repeat || [8, 8]), bump: dataTex(p.height, opts.repeat || [8, 8]) });
  }
  function planks(opts) {
    opts = opts || {}; var key = 'planks' + (opts.base || '') + (opts.vertical ? 'v' : '') + (opts.paint || '');
    if (cache[key]) return cache[key];
    var b = hexRgb(opts.base || '#8a6238'), pc = opts.paint ? hexRgb(opts.paint) : null, size = 512, boards = opts.boards || 8;
    var p = paint(size, function (u, v) {
      var uu = opts.vertical ? v : u, vv = opts.vertical ? u : v;
      var bi = Math.floor(vv * boards), bv = vv * boards - bi, seed = N.n2(bi * 7.3, 3.1);
      var grain = tfbm(uu * 0.5 + seed, vv * 8, 12, 4), ring = Math.sin((uu * 40 + grain * 6 + seed * 20)) * 0.5 + 0.5;
      var gap = bv < 0.04 || bv > 0.97 ? 0.35 : 1, knot = N.n2(uu * 18 + seed * 9, bi * 3.7) > 0.93 ? 0.6 : 1;
      var weather = tfbm(u, v, 5, 4);
      var l = (0.68 + seed * 0.35 + (grain - 0.5) * 0.35 + ring * 0.08) * gap * knot * (0.85 + weather * 0.3);
      var nail = (Math.abs(uu * 4 - Math.round(uu * 4)) < 0.012 && Math.abs(bv - 0.5) < 0.08) ? 0.45 : 1;
      var r = b[0] * l * nail, g = b[1] * l * nail, bb = b[2] * l * nail;
      if (pc) { var peel = tfbm(u, v, 9, 4) > 0.62 ? 0 : 1; r = mix(r, pc[0] * (0.85 + weather * 0.2), peel * 0.85); g = mix(g, pc[1] * (0.85 + weather * 0.2), peel * 0.85); bb = mix(bb, pc[2] * (0.85 + weather * 0.2), peel * 0.85); }
      return [r, g, bb, gap < 1 ? 0.1 : 0.45 + grain * 0.4];
    });
    return (cache[key] = { map: toTex(p.color, opts.repeat), bump: dataTex(p.height, opts.repeat) });
  }
  function woodGrain(opts) {
    opts = opts || {}; var key = 'grain' + (opts.base || '');
    if (cache[key]) return cache[key];
    var b = hexRgb(opts.base || '#b88a55'), size = 256;
    var p = paint(size, function (u, v) {
      var g = tfbm(u * 0.2, v, 10, 4), ring = Math.sin((u * 30 + g * 8) * Math.PI) * 0.5 + 0.5, fine = N.n2(u * 300, v * 20);
      var l = 0.8 + ring * 0.18 + (g - 0.5) * 0.3 + (fine - 0.5) * 0.08;
      return [b[0] * l, b[1] * l, b[2] * l, 0.5 + ring * 0.3];
    });
    return (cache[key] = { map: toTex(p.color, opts.repeat || [1, 1]), bump: dataTex(p.height, opts.repeat || [1, 1]) });
  }
  function corrugated(opts) {
    opts = opts || {}; var key = 'corr' + (opts.base || '') + (opts.rust || '');
    if (cache[key]) return cache[key];
    var b = hexRgb(opts.base || '#8d9197'), size = 256, rust = opts.rust == null ? 0.5 : opts.rust;
    var p = paint(size, function (u, v) {
      var wave = Math.sin(u * Math.PI * 2 * 12) * 0.5 + 0.5, n = tfbm(u, v, 6, 5), streak = tfbm(u * 6, v * 0.6, 4, 3);
      var r1 = Math.max(0, (n - (1 - rust * 0.6)) * 3) + Math.max(0, (streak - 0.62) * 2) * rust;
      var l = 0.7 + wave * 0.35;
      return [mix(b[0] * l, 120 * l, Math.min(1, r1)), mix(b[1] * l, 62 * l, Math.min(1, r1)), mix(b[2] * l, 30 * l, Math.min(1, r1)), wave];
    });
    return (cache[key] = { map: toTex(p.color, opts.repeat || [2, 2]), bump: dataTex(p.height, opts.repeat || [2, 2]) });
  }
  function metal(opts) {
    opts = opts || {}; var key = 'metal' + (opts.base || '');
    if (cache[key]) return cache[key];
    var b = hexRgb(opts.base || '#23282e'), size = 256;
    var p = paint(size, function (u, v) {
      var n = tfbm(u, v, 5, 5), scratch = N.n2(u * 400, v * 12) > 0.9 ? 1.25 : 1, grime = tfbm(u, v, 14, 3);
      var l = (0.8 + n * 0.35) * scratch * (0.9 + grime * 0.2);
      return [b[0] * l, b[1] * l, b[2] * l, n];
    });
    return (cache[key] = { map: toTex(p.color, opts.repeat || [1, 1]), bump: dataTex(p.height, opts.repeat || [1, 1]) });
  }
  function rock(opts) {
    opts = opts || {}; var key = 'rock' + (opts.base || '') + (opts.flecks || []).join('') + (opts.strata ? 's' : '');
    if (cache[key]) return cache[key];
    var b = hexRgb(opts.base || '#5a5047'), fl = (opts.flecks || []).map(hexRgb), size = 512;
    var p = paint(size, function (u, v, i, j) {
      var n = tfbm(u, v, 3, 6), d = tfbm(u + 0.3, v + 0.7, 9, 5), fine = tfbm(u, v, 40, 3);
      var ridge = 1 - Math.abs(tfbm(u + 0.11, v + 0.53, 6, 5) * 2 - 1);           // ridged noise → crevices
      var crev = Math.pow(ridge, 14) * 0.35;
      var strata = opts.strata ? (Math.sin((v * 14 + n * 3.5) * Math.PI) * 0.5 + 0.5) * 0.14 : 0;
      var l = 0.64 + (n - 0.5) * 0.38 + (d - 0.5) * 0.2 + (fine - 0.5) * 0.22 + strata - crev;
      var tint = (d - 0.5) * 0.12;
      var r = b[0] * l * (1 + tint), g = b[1] * l, bb = b[2] * l * (1 - tint);
      if (fl.length) { var sp = N.n2(i * 0.7, j * 0.7); if (sp > 0.972 && ridge < 0.8) { var c2 = fl[(i * 31 + j * 17) % fl.length], k2 = (sp - 0.972) / 0.028; r = mix(r, c2[0], 0.6 + k2 * 0.4); g = mix(g, c2[1], 0.6 + k2 * 0.4); bb = mix(bb, c2[2], 0.6 + k2 * 0.4); } }
      return [r, g, bb, 0.5 + (n - 0.5) * 0.6 + (fine - 0.5) * 0.3 - crev];
    });
    return (cache[key] = { map: toTex(p.color, opts.repeat || [3, 3]), bump: dataTex(p.height, opts.repeat || [3, 3]) });
  }
  function brick(opts) {
    opts = opts || {}; var key = 'brick' + (opts.base || '');
    if (cache[key]) return cache[key];
    var b = hexRgb(opts.base || '#8a4b36'), size = 256, rows = 12, cols = 6;
    var p = paint(size, function (u, v) {
      var r = Math.floor(v * rows), off = (r % 2) * 0.5 / cols, cu = (u + off) * cols, c = Math.floor(cu), fu = cu - c, fv = v * rows - r;
      var mortar = fu < 0.05 || fv < 0.1, s = N.n2(c * 3.1 + r * 7.7, r), n = tfbm(u, v, 20, 3);
      if (mortar) return [150 + n * 30, 140 + n * 30, 125 + n * 25, 0.15];
      var l = 0.75 + s * 0.4 + (n - 0.5) * 0.25; return [b[0] * l, b[1] * l, b[2] * l, 0.6 + n * 0.3];
    });
    return (cache[key] = { map: toTex(p.color, opts.repeat || [1, 1]), bump: dataTex(p.height, opts.repeat || [1, 1]) });
  }
  function std(set, o) {
    o = o || {};
    return new T.MeshStandardMaterial({ map: set.map, bumpMap: set.bump, bumpScale: o.bump == null ? 0.04 : o.bump, roughness: o.roughness == null ? 0.9 : o.roughness, metalness: o.metalness || 0, color: o.color == null ? 0xffffff : o.color, side: o.side || T.FrontSide });
  }
  function setRepeat(set, x, y) { return { map: cloneTex(set.map, x, y), bump: cloneTex(set.bump, x, y) }; }
  function cloneTex(t, x, y) { var c = t.clone(); c.needsUpdate = true; c.repeat.set(x, y); return c; }

  /* ── signs & labels that always fit ─────────────────────────────────────── */
  // Mobile browsers often measure colour emoji narrower than they draw them, so allow extra room per emoji.
  var EMOJI_RE = /(?:[\u2600-\u27BF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF])/g;
  // generous on purpose: mobile Safari/Chrome often under-measure bold text and colour emoji, which clipped labels ("CAM", "ROCK")
  function textW(ctx, t, px) { var n = (String(t).match(EMOJI_RE) || []).length; return (ctx.measureText(t).width + n * px * 1.05) * 1.14 + px * 0.2; }
  /* Ryan 2026-10-20: labels looked a touch off-centre (emoji widths are guessed differently per phone). When the browser
     reports the real ink box, size the label from it and shift the text so the ink — not the advance box — is centred. */
  function inkBox(ctx, t) {
    try { var m = ctx.measureText(t), L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight;
      if (isFinite(L) && isFinite(R) && (L + R) > 0) return { w: L + R, shift: (L - R) / 2 }; } catch (e) {}
    return null; }
  function fitLines(ctx, text, maxW, font, maxLines) {
    var words = String(text).split(/\s+/), lines = [], cur = '';
    ctx.font = font;
    for (var i = 0; i < words.length; i++) {
      var t = cur ? cur + ' ' + words[i] : words[i];
      if (textW(ctx, t, parseInt(font.replace(/^\D*/, ''), 10) || 20) <= maxW || !cur) cur = t; else { lines.push(cur); cur = words[i]; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); }
    return lines;
  }
  // Largest font size (px) at which `text` fits the box in ≤ maxLines lines.
  function fitText(ctx, text, family, weight, boxW, boxH, maxLines, maxPx) {
    for (var px = maxPx; px >= 10; px -= 2) {
      var font = weight + ' ' + px + 'px ' + family, lines = fitLines(ctx, text, boxW, font, 99);
      if (lines.length > maxLines) continue;
      ctx.font = font;
      var widest = Math.max.apply(null, lines.map(function (l) { return textW(ctx, l, px); }));
      if (widest <= boxW && lines.length * px * 1.15 <= boxH) return { px: px, font: font, lines: lines };
    }
    return { px: 10, font: weight + ' 10px ' + family, lines: fitLines(ctx, text, boxW, weight + ' 10px ' + family, maxLines) };
  }
  function rr(ctx, x, y, wd, ht, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + wd, y, x + wd, y + ht, r); ctx.arcTo(x + wd, y + ht, x, y + ht, r); ctx.arcTo(x, y + ht, x, y, r); ctx.arcTo(x, y, x + wd, y, r); ctx.closePath(); }
  // Painted wooden sign board (for building facades). Returns a texture sized to the board aspect.
  function signTexture(text, opts) {
    opts = opts || {}; var aspect = opts.aspect || 5, H = 160, W = Math.round(H * aspect), c = canvas(W, H), x = c.getContext('2d');
    var wood = planks({ base: opts.wood || '#6b4a2a', boards: 3 }).map.image;
    x.drawImage(wood, 0, 0, W, H);
    x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, 0, W, H);
    x.lineWidth = 10; x.strokeStyle = '#2b1a0c'; x.strokeRect(5, 5, W - 10, H - 10);
    x.lineWidth = 3; x.strokeStyle = 'rgba(255,220,150,0.35)'; x.strokeRect(16, 16, W - 32, H - 32);
    var fit = fitText(x, text, opts.family || 'Georgia, "Times New Roman", serif', 'bold', W - 90, H - 44, 2, 78);
    x.font = fit.font; x.textAlign = 'center'; x.textBaseline = 'middle';
    var lh = fit.px * 1.1, y0 = H / 2 - (fit.lines.length - 1) * lh / 2;
    fit.lines.forEach(function (l, i) {
      x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillText(l, W / 2 + 3, y0 + i * lh + 3, W - 60);
      x.fillStyle = opts.ink || '#f3dfae'; x.fillText(l, W / 2, y0 + i * lh, W - 60);
    });
    [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]].forEach(function (p) { x.fillStyle = '#1a120a'; x.beginPath(); x.arc(p[0], p[1], 5, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.3)'; x.beginPath(); x.arc(p[0] - 1.5, p[1] - 1.5, 1.6, 0, 7); x.fill(); });
    var t = new T.CanvasTexture(c); if (T.sRGBEncoding !== undefined) t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t;
  }
  // Floating label sprite: rounded plate sized to its text (never overflows).
  function label(text, opts) {
    opts = opts || {}; var px = opts.px || 44, family = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    var meas = canvas(8).getContext('2d'); meas.font = '700 ' + px + 'px ' + family;
    var lines = String(text).split('\n'), tw = Math.max.apply(null, lines.map(function (l) { var ib = inkBox(meas, l); return ib ? Math.max(ib.w * 1.06 + px * 0.2, meas.measureText(l).width) : textW(meas, l, px); }));
    var padX = px * 0.7, padY = px * 0.45, W = Math.ceil(tw + padX * 2), H = Math.ceil(lines.length * px * 1.2 + padY * 2);
    var c = canvas(W + 8, H + 8), x = c.getContext('2d');
    x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = 8;
    rr(x, 4, 4, W, H, Math.min(22, H / 2)); x.fillStyle = opts.bg || 'rgba(14,11,8,0.82)'; x.fill();
    x.shadowBlur = 0; x.lineWidth = 3; x.strokeStyle = opts.border || 'rgba(255,216,107,0.85)'; x.stroke();
    x.font = '700 ' + px + 'px ' + family; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = opts.color || '#ffe7a6';
    lines.forEach(function (l, i) { var ib = inkBox(x, l), mw = W - padX * 1.2, sh = (ib && x.measureText(l).width <= mw) ? ib.shift : 0; x.fillText(l, 4 + W / 2 + sh, 4 + padY + px * 0.6 + i * px * 1.2, mw); });
    var tex = new T.CanvasTexture(c); if (T.sRGBEncoding !== undefined) tex.encoding = T.sRGBEncoding; tex.anisotropy = 4;
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    var hWorld = opts.height || 0.62; s.scale.set(hWorld * (c.width / c.height), hWorld, 1);
    s.renderOrder = 10; s.userData.isLabel = true; return s;
  }

  /* ── models ────────────────────────────────────────────────────────────── */
  // Round-point digging shovel: ash handle, D-grip, steel socket, curved blade with tread.
  function shovel(opts) {
    opts = opts || {}; var lift = opts.lift == null ? 0.22 : opts.lift;
    var g = new T.Group();
    var ash = std(woodGrain({ base: '#b3834d' }), { roughness: 0.6, bump: 0.004 });
    var steel = new T.MeshStandardMaterial({ map: metal({ base: '#5f5a55' }).map, color: 0xffffff, metalness: 0.8, roughness: 0.42, side: T.DoubleSide });
    var edge = new T.MeshStandardMaterial({ color: 0xc9ced4, metalness: 0.95, roughness: 0.22, side: T.DoubleSide });
    var handle = new T.Mesh(new T.CylinderGeometry(0.019, 0.023, 0.92, 12), ash); handle.rotation.x = Math.PI / 2; handle.position.z = -0.08; g.add(handle);
    // D-grip
    var dg = new T.Mesh(new T.TorusGeometry(0.06, 0.013, 8, 24, Math.PI), ash); dg.rotation.set(Math.PI / 2, 0, 0); dg.position.set(0, 0, 0.42); g.add(dg);
    var bar = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.1, 10), ash); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0, 0.472); g.add(bar);
    [-1, 1].forEach(function (s) { var y = new T.Mesh(new T.CylinderGeometry(0.01, 0.014, 0.06, 6), steel); y.rotation.x = Math.PI / 2; y.position.set(s * 0.018, 0, 0.36); g.add(y); });
    // socket (tapered steel collar with rivet)
    var sock = new T.Mesh(new T.CylinderGeometry(0.024, 0.036, 0.16, 12), steel); sock.rotation.x = Math.PI / 2; sock.position.z = -0.6; g.add(sock);
    var rivet = new T.Mesh(new T.SphereGeometry(0.008, 6, 6), edge); rivet.position.set(0, 0.03, -0.58); g.add(rivet);
    // blade: round-point outline, gently dished
    var sh = new T.Shape(); var bw = 0.13, bl = 0.29;
    sh.moveTo(-bw, 0); sh.lineTo(-bw * 0.98, -bl * 0.55); sh.quadraticCurveTo(-bw * 0.85, -bl * 0.92, 0, -bl); sh.quadraticCurveTo(bw * 0.85, -bl * 0.92, bw * 0.98, -bl * 0.55); sh.lineTo(bw, 0);
    sh.lineTo(bw * 0.55, 0.018); sh.lineTo(-bw * 0.55, 0.018); sh.closePath();
    var bg = new T.ShapeGeometry(sh, 24), bp = bg.attributes.position;
    for (var i = 0; i < bp.count; i++) { var xx = bp.getX(i), yy = bp.getY(i); bp.setZ(i, -((xx * xx) * 2.4 + (yy * yy) * 0.25)); }
    bg.computeVertexNormals();
    var blade = new T.Mesh(bg, steel); blade.rotation.x = Math.PI / 2 - lift; blade.position.set(0, -0.004, -0.665); g.add(blade);
    // tread lip (the step on top of the blade)
    var tread = new T.Mesh(new T.BoxGeometry(bw * 1.9, 0.008, 0.022), steel); tread.position.set(0, 0.005, -0.665); g.add(tread);
    // worn bright cutting edge
    var ec = new T.EllipseCurve(0, 0, bw * 0.92, bl * 0.93, Math.PI * 1.08, Math.PI * 1.92, false, 0);
    var pts = ec.getPoints(24).map(function (p) { return new T.Vector3(p.x, p.y, -(p.x * p.x * 2.4 + p.y * p.y * 0.25)); });
    var eg = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, 0.004, 5, false), edge); eg.position.set(0, -0.004, -0.665); eg.rotation.x = Math.PI / 2 - lift; g.add(eg);
    // sand load (shown after a scoop)
    var load = new T.Mesh(new T.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(sand({ base: '#c9a266' }), { roughness: 1 }));
    load.scale.set(0.95, 0.5, 1.15); load.position.set(0, 0.035 + Math.sin(lift) * 0.12, -0.8 + (1 - Math.cos(lift)) * 0.1); load.rotation.x = lift; load.visible = false; g.add(load); g.userData.load = load;
    g.traverse(function (m) { m.frustumCulled = false; if (m.isMesh) { m.castShadow = false; } });
    return g;
  }

  function wheel(r, spokes, mat, hubMat) {
    var g = new T.Group();
    var tire = new T.Mesh(new T.TorusGeometry(r, r * 0.09, 8, 28), mat); g.add(tire);
    var rim = new T.Mesh(new T.TorusGeometry(r * 0.86, r * 0.05, 6, 24), mat); g.add(rim);
    for (var i = 0; i < spokes; i++) { var s = new T.Mesh(new T.BoxGeometry(r * 0.07, r * 1.7, r * 0.05), mat); s.rotation.z = i / spokes * Math.PI; g.add(s); }
    var hub = new T.Mesh(new T.CylinderGeometry(r * 0.18, r * 0.18, r * 0.2, 12), hubMat || mat); hub.rotation.x = Math.PI / 2; g.add(hub);
    var cw = new T.Mesh(new T.CylinderGeometry(r * 0.5, r * 0.5, r * 0.08, 16, 1, false, 0, Math.PI * 0.8), mat); cw.rotation.x = Math.PI / 2; cw.position.z = 0.01; g.add(cw);
    return g;
  }
  // 4-4-0 "American" steam locomotive + tender, ~1:1 metres. Returns {group, wheels[], rods[], smoke:{x,y,z}}
  function locomotive(opts) {
    opts = opts || {};
    var g = new T.Group(), wheels = [], rods = [];
    var black = new T.MeshStandardMaterial({ map: metal({ base: '#3b4046' }).map, metalness: 0.75, roughness: 0.34 });
    var red = new T.MeshStandardMaterial({ map: metal({ base: opts.color || '#7a1e1a' }).map, metalness: 0.35, roughness: 0.5 });
    var brass = new T.MeshStandardMaterial({ color: 0xc9a14a, metalness: 0.95, roughness: 0.28 });
    var wood = std(planks({ base: '#6b4a2a', boards: 6 }), { roughness: 0.85 });
    var glass = new T.MeshStandardMaterial({ color: 0x223040, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.55 });
    function add(m, x, y, z) { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
    // frame
    add(new T.Mesh(new T.BoxGeometry(6.2, 0.28, 1.1), black), 0.2, 0.95, 0);
    // boiler with bands
    var boiler = add(new T.Mesh(new T.CylinderGeometry(0.62, 0.62, 3.6, 28), black), -0.6, 1.72, 0); boiler.rotation.z = Math.PI / 2;
    for (var b = 0; b < 5; b++) { var band = add(new T.Mesh(new T.TorusGeometry(0.63, 0.02, 6, 28), brass), -2.2 + b * 0.8, 1.72, 0); band.rotation.y = Math.PI / 2; }
    // smokebox + door + diamond stack
    var sb = add(new T.Mesh(new T.CylinderGeometry(0.66, 0.66, 0.9, 28), black), -2.75, 1.72, 0); sb.rotation.z = Math.PI / 2;
    var door = add(new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.05, 24), black), -3.22, 1.72, 0); door.rotation.z = Math.PI / 2;
    var stack = add(new T.Mesh(new T.LatheGeometry([new T.Vector2(0.14, 0), new T.Vector2(0.16, 0.5), new T.Vector2(0.42, 0.95), new T.Vector2(0.44, 1.1), new T.Vector2(0.2, 1.25), new T.Vector2(0.18, 1.3)], 20), black), -2.75, 2.3, 0);
    // domes, bell, whistle, headlamp
    add(new T.Mesh(new T.CylinderGeometry(0.22, 0.26, 0.45, 20), brass), -1.2, 2.5, 0);
    add(new T.Mesh(new T.SphereGeometry(0.23, 20, 10, 0, 6.3, 0, Math.PI / 2), brass), -1.2, 2.72, 0);
    add(new T.Mesh(new T.CylinderGeometry(0.2, 0.24, 0.35, 20), brass), 0.2, 2.45, 0);
    add(new T.Mesh(new T.SphereGeometry(0.2, 20, 10, 0, 6.3, 0, Math.PI / 2), brass), 0.2, 2.62, 0);
    add(new T.Mesh(new T.LatheGeometry([new T.Vector2(0.02, 0), new T.Vector2(0.16, 0.05), new T.Vector2(0.14, 0.25), new T.Vector2(0.05, 0.3)], 16), brass), -0.5, 2.36, 0);
    var lampBox = add(new T.Mesh(new T.BoxGeometry(0.42, 0.42, 0.42), black), -3.05, 2.62, 0);
    var lens = add(new T.Mesh(new T.CircleGeometry(0.16, 20), new T.MeshStandardMaterial({ color: 0xfff1c0, emissive: 0xffd27a, emissiveIntensity: 1.2 })), -3.27, 2.62, 0); lens.rotation.y = -Math.PI / 2;
    // cowcatcher (slatted)
    for (var s = -4; s <= 4; s++) { var slat = add(new T.Mesh(new T.BoxGeometry(0.06, 0.06, 0.95), red), -3.55, 0.55, s * 0.12); slat.rotation.z = -0.8; slat.rotation.y = s * 0.07; }
    // cylinders + steam chest
    [-1, 1].forEach(function (sd) { var cyl = add(new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.8, 16), black), -2.5, 1.05, sd * 0.72); cyl.rotation.z = Math.PI / 2; });
    // cab
    var cab = new T.Group();
    var cabBody = new T.Mesh(new T.BoxGeometry(1.5, 1.55, 1.6), wood); cabBody.position.set(0, 0.78, 0); cabBody.castShadow = true; cab.add(cabBody);
    var roof = new T.Mesh(new T.CylinderGeometry(1.2, 1.2, 1.8, 24, 1, false, -0.55, 1.1), red); roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.position.set(0, 0.4, 0); roof.scale.set(1, 1, 1); cab.add(roof);
    [-1, 1].forEach(function (sd) { var win = new T.Mesh(new T.PlaneGeometry(0.55, 0.45), glass); win.position.set(0, 1.05, sd * 0.805); if (sd < 0) win.rotation.y = Math.PI; cab.add(win); var fr = new T.Mesh(new T.BoxGeometry(0.62, 0.52, 0.03), red); fr.position.set(0, 1.05, sd * 0.8); cab.add(fr); });
    cab.position.set(1.95, 1.1, 0); g.add(cab);
    // wheels: 4 pilot (small), 4 drivers (big)
    [-2.9, -2.1].forEach(function (x) { [-1, 1].forEach(function (sd) { var wh = wheel(0.34, 10, black, brass); wh.position.set(x, 0.45, sd * 0.66); g.add(wh); wheels.push(wh); }); });
    [-0.6, 1.0].forEach(function (x) { [-1, 1].forEach(function (sd) { var wh = wheel(0.72, 14, red, brass); wh.position.set(x, 0.8, sd * 0.7); g.add(wh); wheels.push(wh); }); });
    [-1, 1].forEach(function (sd) { var rod = new T.Mesh(new T.BoxGeometry(1.7, 0.07, 0.04), new T.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.95, roughness: 0.25 })); rod.position.set(0.2, 0.8, sd * 0.8); g.add(rod); rods.push({ m: rod, sd: sd }); });
    // tender with coal
    var tender = new T.Group();
    var tb = new T.Mesh(new T.BoxGeometry(2.6, 1.2, 1.7), red); tb.position.y = 1.35; tb.castShadow = true; tender.add(tb);
    var coal = new T.Mesh(new T.DodecahedronGeometry(0.9, 1), new T.MeshStandardMaterial({ color: 0x141414, roughness: 0.6, metalness: 0.2, flatShading: true })); coal.scale.set(1.3, 0.35, 0.85); coal.position.set(-0.3, 2.0, 0); tender.add(coal);
    [-0.8, 0.8].forEach(function (x) { [-1, 1].forEach(function (sd) { var wh = wheel(0.34, 8, black, brass); wh.position.set(x, 0.45, sd * 0.66); tender.add(wh); wheels.push(wh); }); });
    var tframe = new T.Mesh(new T.BoxGeometry(2.7, 0.2, 1.1), black); tframe.position.y = 0.72; tender.add(tframe);
    tender.position.set(4.3, 0, 0); g.add(tender);
    return { group: g, wheels: wheels, rods: rods, smoke: new T.Vector3(-2.75, 3.7, 0) };
  }
  function oreCar(opts) {
    opts = opts || {};
    var g = new T.Group(), steel = new T.MeshStandardMaterial({ map: metal({ base: '#4a3a2c' }).map, metalness: 0.6, roughness: 0.6 });
    var tub = new T.Mesh(new T.CylinderGeometry(0.62, 0.48, 0.62, 4, 1, true), steel); tub.rotation.y = Math.PI / 4; tub.scale.set(1.25, 1, 0.85); tub.position.y = 0.72; tub.material.side = T.DoubleSide; tub.castShadow = true; g.add(tub);
    var bottom = new T.Mesh(new T.BoxGeometry(0.85, 0.05, 0.62), steel); bottom.position.y = 0.42; g.add(bottom);
    var rim = new T.Mesh(new T.TorusGeometry(0.55, 0.025, 4, 4), steel); rim.rotation.set(Math.PI / 2, 0, Math.PI / 4); rim.scale.set(1.25, 0.85, 1); rim.position.y = 1.03; g.add(rim);
    var gz = (opts.gauge || 0.6) / 2;   // wheels sit on the rail heads (rail gauge)
    [-0.3, 0.3].forEach(function (x) { [-1, 1].forEach(function (sd) { var wh = wheel(0.16, 6, steel); wh.position.set(x, 0.22, sd * gz); g.add(wh); }); });
    [-0.3, 0.3].forEach(function (x) { var ax = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, gz * 2 + 0.06, 6), steel); ax.rotation.x = Math.PI / 2; ax.position.set(x, 0.22, 0); g.add(ax); });
    if (opts.loaded !== false) { var ore = new T.Mesh(new T.DodecahedronGeometry(0.45, 1), new T.MeshStandardMaterial({ map: rock({ base: '#6d6259', flecks: ['#d9b44a', '#b9975b'] }).map, roughness: 1, flatShading: true })); ore.scale.set(1.2, 0.45, 0.8); ore.position.y = 1.0; g.add(ore); }
    return g;
  }
  // Western false-front building (board-and-batten walls, corrugated gable roof,
  // framed windows with glass + mullions, panelled door, porch with posts & rail).
  function westernBuilding(o) {
    o = o || {};
    var W = o.w || 4.6, H = o.h || 3.2, D = o.d || 4.2, stories = o.stories || 1, g = new T.Group();
    var wallSet = planks({ base: o.base || '#8a6238', vertical: true, boards: 10, paint: o.paint, repeat: [W / 2.4, H / 2.4] });
    var wall = std(wallSet, { roughness: 0.92, bump: 0.05 });
    var trim = new T.MeshStandardMaterial({ color: o.trim || 0xe8dcc0, roughness: 0.8 });
    var dark = new T.MeshStandardMaterial({ color: 0x2a1c10, roughness: 0.9 });
    var glass = new T.MeshStandardMaterial({ color: 0x1b2a36, metalness: 0.4, roughness: 0.06, envMapIntensity: 1, emissive: o.lit ? 0x3a2408 : 0x000000, emissiveIntensity: o.lit ? 0.6 : 0 });
    var roofMat = std(corrugated({ base: o.roof || '#8d9197', rust: 0.55, repeat: [W / 1.2, 1] }), { roughness: 0.55, metalness: 0.6, bump: 0.06 });
    function add(m, x, y, z, parent) { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; (parent || g).add(m); return m; }
    var IN = o.interior || null, DW = 1.1, DH = 2.2, TK = 0.12;
    if (!IN) add(new T.Mesh(new T.BoxGeometry(W, H, D), wall), 0, H / 2, 0);
    else {
      // walk-in: four walls with a doorway in the front wall (local +z faces the street)
      add(new T.Mesh(new T.BoxGeometry(W, H, TK), wall), 0, H / 2, -D / 2 + TK / 2);
      [-1, 1].forEach(function (sd) { add(new T.Mesh(new T.BoxGeometry(TK, H, D), wall), sd * (W / 2 - TK / 2), H / 2, 0); });
      var pw = (W - DW) / 2;
      [-1, 1].forEach(function (sd) { add(new T.Mesh(new T.BoxGeometry(pw, H, TK), wall), sd * (DW / 2 + pw / 2), H / 2, D / 2 - TK / 2); });
      add(new T.Mesh(new T.BoxGeometry(DW, H - DH, TK), wall), 0, (H + DH) / 2, D / 2 - TK / 2);
    }
    // foundation
    add(new T.Mesh(new T.BoxGeometry(W + 0.1, 0.25, D + 0.1), std(rock({ base: '#6a6158' }), { roughness: 1 })), 0, 0.12, 0);
    // gable roof (triangular prism) running front→back
    var rs = new T.Shape(); rs.moveTo(-W / 2 - 0.25, 0); rs.lineTo(0, H * 0.32); rs.lineTo(W / 2 + 0.25, 0); rs.lineTo(W / 2 + 0.25, -0.06); rs.lineTo(0, H * 0.32 - 0.06); rs.lineTo(-W / 2 - 0.25, -0.06); rs.closePath();
    var roofG = new T.ExtrudeGeometry(rs, { depth: D + 0.3, bevelEnabled: false }); roofG.translate(0, 0, -D / 2 - 0.35); // stops just behind the false front
    add(new T.Mesh(roofG, roofMat), 0, H, 0);
    var gab = new T.Shape(); gab.moveTo(-W / 2, 0); gab.lineTo(0, H * 0.3); gab.lineTo(W / 2, 0); gab.closePath();
    [-1, 1].forEach(function (sd) { var gm = add(new T.Mesh(new T.ShapeGeometry(gab), wall), 0, H, sd * D / 2); if (sd < 0) gm.rotation.y = Math.PI; });
    // false front (tall facade that hides the gable) with cornice
    var ffH = H * 0.42;
    add(new T.Mesh(new T.BoxGeometry(W + 0.2, ffH, 0.14), wall), 0, H + ffH / 2 - 0.05, D / 2 + 0.07);
    add(new T.Mesh(new T.BoxGeometry(W + 0.5, 0.14, 0.34), trim), 0, H + ffH, D / 2 + 0.12);
    add(new T.Mesh(new T.BoxGeometry(W + 0.35, 0.08, 0.24), dark), 0, H + ffH - 0.12, D / 2 + 0.12);
    // sign board on the false front
    if (o.sign) {
      var asp = Math.max(2.4, Math.min(7, (W * 0.84) / (ffH * 0.62)));
      var sp = new T.Mesh(new T.PlaneGeometry(W * 0.84, W * 0.84 / asp), new T.MeshStandardMaterial({ map: signTexture(o.sign, { aspect: asp, ink: o.ink }), roughness: 0.85 }));
      sp.position.set(0, H + ffH * 0.48, D / 2 + 0.16); g.add(sp);
    }
    // corner boards
    [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) { add(new T.Mesh(new T.BoxGeometry(0.12, H, 0.12), trim), sx * (W / 2 + 0.01), H / 2, sz * (D / 2 + 0.01)); }); });
    // windows
    function windowAt(x, y, z, ww, wh, rotY) {
      var wg = new T.Group();
      add(new T.Mesh(new T.PlaneGeometry(ww, wh), glass), 0, 0, 0.02, wg);
      add(new T.Mesh(new T.BoxGeometry(ww + 0.16, 0.08, 0.08), trim), 0, wh / 2 + 0.04, 0.04, wg);
      add(new T.Mesh(new T.BoxGeometry(ww + 0.24, 0.07, 0.16), trim), 0, -wh / 2 - 0.04, 0.07, wg);
      add(new T.Mesh(new T.BoxGeometry(0.07, wh, 0.07), trim), -ww / 2 - 0.035, 0, 0.04, wg);
      add(new T.Mesh(new T.BoxGeometry(0.07, wh, 0.07), trim), ww / 2 + 0.035, 0, 0.04, wg);
      add(new T.Mesh(new T.BoxGeometry(0.03, wh, 0.03), trim), 0, 0, 0.05, wg);
      add(new T.Mesh(new T.BoxGeometry(ww, 0.03, 0.03), trim), 0, 0, 0.05, wg);
      wg.position.set(x, y, z); wg.rotation.y = rotY || 0; g.add(wg);
    }
    var groundY = stories === 2 ? H * 0.26 : H * 0.42;
    [-1, 1].forEach(function (sd) { windowAt(sd * (W * 0.3), groundY + 0.25, D / 2 + 0.01, Math.min(1.0, W * 0.2), 1.1); });
    if (stories === 2) {
      [-1, 0, 1].forEach(function (sd) { windowAt(sd * (W * 0.3), H * 0.74, D / 2 + 0.01, Math.min(0.75, W * 0.15), 0.95); });
      add(new T.Mesh(new T.BoxGeometry(W + 0.12, 0.12, 0.12), trim), 0, H * 0.5, D / 2 + 0.05);
    }
    [-1, 1].forEach(function (sd) { windowAt(sd * (W / 2 + 0.01), H * 0.45, 0, 0.8, 0.95, sd * Math.PI / 2); });
    // door: panelled with frame, knob
    var door = new T.Group(), leaf = new T.Group(); door.add(leaf);
    var lw = IN ? DW - 0.06 : 1.0, lh = IN ? DH - 0.34 : 2.0;
    add(new T.Mesh(new T.BoxGeometry(lw, lh, 0.06), std(planks({ base: '#5a3a1e', vertical: true, boards: 5 }), { roughness: 0.8 })), 0, 0, 0, leaf);
    [[0, 0.5], [0, -0.45]].forEach(function (p) { add(new T.Mesh(new T.BoxGeometry(lw * 0.7, 0.62, 0.03), dark), p[0], p[1], 0.04, leaf); });
    add(new T.Mesh(new T.SphereGeometry(0.04, 10, 8), new T.MeshStandardMaterial({ color: 0xc9a14a, metalness: 0.9, roughness: 0.3 })), lw / 2 - 0.12, -0.05, 0.07, leaf);
    var fy = IN ? DH / 2 + 0.28 : 1.08;
    if (!IN) {
      add(new T.Mesh(new T.BoxGeometry(1.2, 0.1, 0.1), trim), 0, 1.05, 0.03, door);
      [-1, 1].forEach(function (sd) { add(new T.Mesh(new T.BoxGeometry(0.1, 2.1, 0.1), trim), sd * 0.55, 0, 0.03, door); });
      door.position.set(0, fy, D / 2 + 0.02);
    } else {   // doorway (0 → DH): frame on the facade, leaf hinged on the left jamb and swung open into the room
      add(new T.Mesh(new T.BoxGeometry(DW + 0.24, 0.12, 0.14), trim), 0, DH + 0.06, 0.03, door);
      [-1, 1].forEach(function (sd) { add(new T.Mesh(new T.BoxGeometry(0.1, DH - 0.25, 0.14), trim), sd * (DW / 2 + 0.05), 0.25 + (DH - 0.25) / 2, 0.03, door); });
      add(new T.Mesh(new T.BoxGeometry(DW, 0.05, TK + 0.1), trim), 0, 0.27, -0.04, door);   // threshold
      var hinge = new T.Group(); hinge.position.set(-DW / 2 + 0.03, 0.3 + lh / 2, -TK - 0.02); door.add(hinge); door.remove(leaf); hinge.add(leaf); leaf.position.x = lw / 2; hinge.rotation.y = 1.75;
      door.position.set(0, 0, D / 2 + 0.02);
    }
    g.add(door);
    // porch: deck, posts, awning roof, railings, steps
    var deckMat = std(planks({ base: '#6f5130', boards: 12, repeat: [1, 2] }), { roughness: 0.95 });
    var pd = 1.9;
    add(new T.Mesh(new T.BoxGeometry(W + 0.6, 0.18, pd), deckMat), 0, 0.26, D / 2 + pd / 2);
    add(new T.Mesh(new T.BoxGeometry(1.3, 0.1, 0.35), deckMat), 0, 0.1, D / 2 + pd + 0.17);
    var awningH = stories === 2 ? H * 0.47 : H * 0.8;
    var aw = add(new T.Mesh(new T.BoxGeometry(W + 0.7, 0.06, pd + 0.2), roofMat), 0, awningH, D / 2 + pd / 2 + 0.05); aw.rotation.x = 0.1;
    [-1, -0.33, 0.33, 1].forEach(function (f) {
      var px = f * (W / 2 + 0.15), post = add(new T.Mesh(new T.BoxGeometry(0.12, awningH - 0.3, 0.12), trim), px, (awningH + 0.3) / 2, D / 2 + pd - 0.08);
      add(new T.Mesh(new T.BoxGeometry(0.34, 0.06, 0.06), trim), px, awningH - 0.25, D / 2 + pd - 0.16).rotation.z = 0.7;
    });
    [-1, 1].forEach(function (sd) {
      var rx = sd * (W / 4 + 0.55);
      add(new T.Mesh(new T.BoxGeometry(W / 2 - 0.9, 0.06, 0.06), trim), rx, 0.95, D / 2 + pd - 0.08);
      for (var bi = 0; bi < 5; bi++) add(new T.Mesh(new T.BoxGeometry(0.035, 0.6, 0.035), trim), rx - (W / 4 - 0.6) + bi * ((W / 2 - 1.2) / 4), 0.64, D / 2 + pd - 0.08);
    });
    // chimney (brick) + hitching post
    if (o.chimney !== false) add(new T.Mesh(new T.BoxGeometry(0.45, 1.2, 0.45), std(brick({ base: '#7a3f2c' }), { roughness: 0.95 })), W * 0.28, H + 0.55, -D * 0.25);
    if (IN) g.userData.interior = buildInterior(g, IN, W, D, H, stories, TK, DW);
    return g;
  }

  /* ── Walk-in interiors (general store, bank, merchant/assay office) ──────────
     Built in the building's local frame: front (door) = +z. Returns layout info
     the game uses for collision, the keeper's spot and the counter. */
  function buildInterior(g, kind, W, D, H, stories, TK, DW) {
    function lc(h) { return new T.Color(h).convertSRGBToLinear(); }   // sRGB hex → linear so props keep their real colour
    var Hc = stories === 2 ? Math.min(H * 0.62, 3.0) : H - 0.02, iw = W - TK * 2, id = D - TK * 2, FY = 0.26;
    function add(m, x, y, z, parent) { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; (parent || g).add(m); return m; }
    function box(w, h, d, mat, x, y, z, parent) { return add(new T.Mesh(new T.BoxGeometry(w, h, d), mat), x, y, z, parent); }
    var liningBase = kind === 'bank' ? '#5b4a3a' : kind === 'merchant' ? '#8a6a44' : '#a58156';
    var lining = std(planks({ base: liningBase, vertical: true, boards: 12, repeat: [iw / 2.2, Hc / 2.4] }), { roughness: 0.9 });
    var floorM = std(planks({ base: '#6b4d2e', boards: 14, repeat: [iw / 2.5, id / 2.5] }), { roughness: 0.85 });
    var wood = std(planks({ base: '#6a4424', boards: 4 }), { roughness: 0.7 });
    var woodDark = std(planks({ base: '#3e2614', boards: 4 }), { roughness: 0.65 });
    var brass = new T.MeshStandardMaterial({ color: lc(0xc9a14a), metalness: 0.95, roughness: 0.28 });
    var iron = new T.MeshStandardMaterial({ map: metal({ base: '#2e2c2a' }).map, color: 0x8a8a8a, metalness: 0.85, roughness: 0.45 });
    var trimI = new T.MeshStandardMaterial({ color: lc(0x3a2616), roughness: 0.8 });
    // floor, ceiling, beams
    var fl = add(new T.Mesh(new T.PlaneGeometry(iw, id), floorM), 0, FY, 0); fl.rotation.x = -Math.PI / 2;
    var ce = add(new T.Mesh(new T.PlaneGeometry(iw, id), std(planks({ base: '#4a3420', boards: 10 }), { roughness: 0.95 })), 0, Hc, 0); ce.rotation.x = Math.PI / 2;
    for (var bm = -1; bm <= 1; bm++) box(0.14, 0.16, id, woodDark, bm * iw / 3, Hc - 0.08, 0);
    // inner wall lining (so the room reads as an interior, not the outside boards)
    var ln = function (w, h, x, y, z, ry) { var m = add(new T.Mesh(new T.PlaneGeometry(w, h), lining), x, y, z); m.rotation.y = ry; return m; };
    ln(iw, Hc - FY, 0, (Hc + FY) / 2, -id / 2 + 0.005, 0);
    ln(id, Hc - FY, -iw / 2 + 0.005, (Hc + FY) / 2, 0, Math.PI / 2);
    ln(id, Hc - FY, iw / 2 - 0.005, (Hc + FY) / 2, 0, -Math.PI / 2);
    var pw = (iw - DW) / 2, dTop = 2.2;
    [-1, 1].forEach(function (sd) { ln(pw, Hc - FY, sd * (DW / 2 + pw / 2), (Hc + FY) / 2, id / 2 - 0.005, Math.PI); });
    if (Hc > dTop + 0.05) ln(DW, Hc - dTop, 0, (Hc + dTop) / 2, id / 2 - 0.005, Math.PI);
    // wainscot + baseboard
    [[-id / 2 + 0.02, 0, iw], [0, 1, id], [0, -1, id]].forEach(function (w, i) {
      if (i === 0) { box(iw, 0.9, 0.03, woodDark, 0, FY + 0.45, -id / 2 + 0.02); box(iw, 0.05, 0.06, trimI, 0, FY + 0.92, -id / 2 + 0.03); }
      else { box(0.03, 0.9, id, woodDark, w[1] * (iw / 2 - 0.02), FY + 0.45, 0); box(0.06, 0.05, id, trimI, w[1] * (iw / 2 - 0.03), FY + 0.92, 0); }
    });
    // daylight in the windows (matches the outside window positions)
    var pane = new T.MeshBasicMaterial({ color: 0xd9ecf5, transparent: true, opacity: 0.85 });
    function win(x, y, z, ry, ww, wh) { var wg = new T.Group(); add(new T.Mesh(new T.PlaneGeometry(ww, wh), pane), 0, 0, 0, wg);
      box(ww + 0.12, 0.06, 0.06, trimI, 0, wh / 2, 0.02, wg); box(ww + 0.18, 0.06, 0.12, trimI, 0, -wh / 2, 0.05, wg); box(0.05, wh, 0.05, trimI, -ww / 2, 0, 0.02, wg); box(0.05, wh, 0.05, trimI, ww / 2, 0, 0.02, wg); box(0.025, wh, 0.025, trimI, 0, 0, 0.03, wg);
      wg.position.set(x, y, z); wg.rotation.y = ry; g.add(wg); }
    var groundY = stories === 2 ? H * 0.26 : H * 0.42;
    [-1, 1].forEach(function (sd) { win(sd * (W * 0.3), groundY + 0.25, id / 2 - 0.02, Math.PI, Math.min(1.0, W * 0.2), 1.1); });
    [-1, 1].forEach(function (sd) { if (H * 0.45 + 0.5 < Hc) win(sd * (iw / 2 - 0.02), H * 0.45, 0, -sd * Math.PI / 2, 0.8, 0.95); });
    // light: hanging lamps (glow) + one warm light for the room
    [-1, 1].forEach(function (sd) { var hl = hangingLantern(0xffc070, 0, 0, { noLight: true }); hl.position.set(sd * iw / 4, Hc - 0.45, -0.2); g.add(hl);
      box(0.01, 0.3, 0.01, iron, sd * iw / 4, Hc - 0.18, -0.2); });
    var L = new T.PointLight(0xffc98a, 1.25, Math.max(iw, id) + 3, 1.6); L.position.set(0, Hc - 0.5, -0.1); g.add(L);

    var info = { hw: iw / 2, hd: id / 2, solids: [], keeper: { x: 0, z: -id / 2 + 0.75 }, counter: { x: 0, z: 0 }, name: '' };
    function solid(x, z, hw, hd) { info.solids.push({ x: x, z: z, hw: hw, hd: hd }); }
    function counterAt(z, len, top) {    // L-less straight counter across the room with a gap at one end
      var cg = new T.Group(); cg.position.set(-0.45, FY, z); g.add(cg);
      box(len, 0.95, 0.6, wood, 0, 0.48, 0, cg); box(len + 0.1, 0.06, 0.72, top || woodDark, 0, 0.98, 0, cg);
      for (var k = 0; k < 4; k++) box(len / 4 - 0.1, 0.62, 0.02, woodDark, -len / 2 + len / 8 + k * len / 4, 0.48, 0.31, cg);
      solid(-0.45, z, len / 2 + 0.05, 0.36); info.counter = { x: -0.45, z: z + 0.55 }; return cg;
    }
    var rnd = rng(kind.length * 17 + 3);
    if (kind === 'store') {
      info.name = 'General Store';
      var cg = counterAt(-0.35, iw - 1.3);
      // goods on the counter: scale, jars, coffee grinder
      box(0.22, 0.2, 0.22, iron, -1.0, 1.1, 0, cg); box(0.3, 0.02, 0.3, brass, -1.0, 1.22, 0, cg);
      for (var j = 0; j < 4; j++) { var jar = add(new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.26, 12), new T.MeshStandardMaterial({ color: lc([0xd8b25a, 0x9c3a2a, 0x6a8a3a, 0xe0d7c0][j]), transparent: true, opacity: 0.8, roughness: 0.15 })), 0.2 + j * 0.2, 1.14, 0.05, cg); add(new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 0.04, 12), brass), 0, 0.15, 0, jar); }
      // back-wall shelving stocked with tins, boxes, sacks
      var shelfZ = -id / 2 + 0.28;
      box(iw - 0.3, Hc - 0.5, 0.05, woodDark, 0, FY + (Hc - 0.5) / 2, shelfZ - 0.22);
      for (var sh = 0; sh < 4; sh++) { var sy = FY + 0.5 + sh * 0.55; box(iw - 0.3, 0.04, 0.42, wood, 0, sy, shelfZ);
        for (var it = 0; it < 12; it++) { var ix = -iw / 2 + 0.35 + it * (iw - 0.7) / 11, c = [0x8f2a1e, 0x1f4570, 0xb8902a, 0x3f5a26, 0xcfc4a8, 0x5a3418][Math.floor(rnd() * 6)];
          if (rnd() < 0.55) add(new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.16 + rnd() * 0.08, 10), new T.MeshStandardMaterial({ color: lc(c), metalness: 0.5, roughness: 0.4 })), ix, sy + 0.1, shelfZ + (rnd() - 0.5) * 0.15);
          else box(0.16, 0.12 + rnd() * 0.14, 0.14, new T.MeshStandardMaterial({ color: lc(c), roughness: 0.8 }), ix, sy + 0.1, shelfZ); } }
      solid(0, shelfZ - 0.05, iw / 2, 0.3);
      // barrels, sacks, tool rack by the side walls
      [[iw / 2 - 0.45, 1.2], [iw / 2 - 0.45, 0.45]].forEach(function (b) { var br = add(new T.Mesh(new T.CylinderGeometry(0.3, 0.26, 0.8, 14), wood), b[0], FY + 0.4, b[1]); [0.15, -0.25].forEach(function (hy) { add(new T.Mesh(new T.TorusGeometry(0.29, 0.015, 5, 18), iron), 0, hy, 0, br).rotation.x = Math.PI / 2; }); solid(b[0], b[1], 0.32, 0.32); });
      for (var sk = 0; sk < 3; sk++) { var sa = add(new T.Mesh(new T.SphereGeometry(0.26, 10, 8), new T.MeshStandardMaterial({ color: lc(0xcdb58a), roughness: 1 })), -iw / 2 + 0.4, FY + 0.22, 0.6 + sk * 0.45); sa.scale.set(1, 0.85, 0.8); }
      solid(-iw / 2 + 0.4, 1.05, 0.3, 0.75);
      var rack = new T.Group(); rack.position.set(iw / 2 - 0.04, FY + 1.5, -0.9); rack.rotation.y = -Math.PI / 2; g.add(rack);
      box(1.3, 0.08, 0.04, woodDark, 0, 0.4, 0, rack);
      [-0.45, 0, 0.45].forEach(function (tx2, i) { box(0.04, 1.1, 0.04, wood, tx2, -0.1, 0.08, rack); if (i !== 1) box(0.35, 0.06, 0.05, iron, tx2, 0.42, 0.1, rack); else box(0.24, 0.3, 0.02, iron, tx2, -0.62, 0.1, rack); });
      // pot-belly stove
      var st = add(new T.Mesh(new T.CylinderGeometry(0.28, 0.3, 0.8, 16), iron), -iw / 2 + 0.45, FY + 0.45, -0.95); add(new T.Mesh(new T.CylinderGeometry(0.06, 0.06, Hc - 1.2, 8), iron), 0, (Hc - 1.2) / 2 + 0.4, 0, st);
      add(new T.Mesh(new T.CircleGeometry(0.1, 12), new T.MeshBasicMaterial({ color: 0xff7a20 })), 0.301, -0.05, 0, st).rotation.y = Math.PI / 2;
      solid(-iw / 2 + 0.45, -0.95, 0.35, 0.35);
      info.keeper = { x: 0.2, z: -0.35 - 0.7 };
    } else if (kind === 'bank') {
      info.name = 'Bank';
      var bc = counterAt(-0.2, iw - 1.3, std(planks({ base: '#2a1a0e', boards: 3 }), { roughness: 0.4 }));
      // teller cage: brass bars above the counter with a service window
      for (var b2 = 0; b2 < 16; b2++) { var bx = -(iw - 1.3) / 2 + 0.1 + b2 * ((iw - 1.5) / 15); if (Math.abs(bx - 0.45) < 0.35) continue; box(0.02, 0.9, 0.02, brass, bx, 1.47, 0.0, bc); }
      box(iw - 1.3, 0.05, 0.05, brass, 0, 1.93, 0, bc); box(0.7, 0.04, 0.3, brass, 0.45, 1.02, 0.1, bc);
      // vault door on the back wall
      var vd = new T.Group(); vd.position.set(0.6, FY + 1.05, -id / 2 + 0.08); g.add(vd);
      add(new T.Mesh(new T.CylinderGeometry(0.85, 0.85, 0.14, 32), iron), 0, 0, 0, vd).rotation.x = Math.PI / 2;
      add(new T.Mesh(new T.TorusGeometry(0.86, 0.06, 8, 32), brass), 0, 0, 0.05, vd);
      var wh = new T.Group(); wh.position.z = 0.14; vd.add(wh); add(new T.Mesh(new T.TorusGeometry(0.28, 0.025, 6, 20), brass), 0, 0, 0, wh);
      for (var sp = 0; sp < 6; sp++) { var spk = box(0.56, 0.03, 0.03, brass, 0, 0, 0, wh); spk.rotation.z = sp * Math.PI / 6; }
      for (var bo = 0; bo < 8; bo++) add(new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.05, 10), brass), Math.cos(bo / 8 * 6.283) * 0.7, Math.sin(bo / 8 * 6.283) * 0.7, 0.08, vd).rotation.x = Math.PI / 2;
      // safe, desk with ledger + lamp, clock, portrait
      var sf = box(0.6, 0.8, 0.55, iron, -iw / 2 + 0.45, FY + 0.4, -id / 2 + 0.45); box(0.3, 0.3, 0.02, brass, 0, 0.1, 0.28, sf); solid(-iw / 2 + 0.45, -id / 2 + 0.45, 0.35, 0.35);
      var dk = new T.Group(); dk.position.set(iw / 2 - 0.55, FY, 0.9); g.add(dk);
      box(0.7, 0.05, 1.2, woodDark, 0, 0.76, 0, dk); [[-0.3, -0.55], [0.3, -0.55], [-0.3, 0.55], [0.3, 0.55]].forEach(function (c) { box(0.05, 0.74, 0.05, woodDark, c[0], 0.37, c[1], dk); });
      box(0.3, 0.04, 0.4, new T.MeshStandardMaterial({ color: lc(0x6a1e1e), roughness: 0.8 }), 0, 0.8, -0.2, dk);
      add(new T.Mesh(new T.CylinderGeometry(0.02, 0.07, 0.35, 10), brass), 0, 0.96, 0.3, dk); add(new T.Mesh(new T.SphereGeometry(0.1, 12, 8), new T.MeshStandardMaterial({ color: lc(0x2e7a3e), emissive: 0x2e7a3e, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 })), 0, 1.16, 0.3, dk);
      solid(iw / 2 - 0.55, 0.9, 0.4, 0.65);
      var clk = add(new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 0.05, 24), woodDark), -iw / 2 + 0.03, Hc - 0.7, 0.3); clk.rotation.z = Math.PI / 2; add(new T.Mesh(new T.CircleGeometry(0.18, 24), new T.MeshStandardMaterial({ color: lc(0xf0e6cc) })), 0, 0.03, 0, clk).rotation.x = -Math.PI / 2;
      info.keeper = { x: 0, z: -0.2 - 0.7 };
    } else {
      info.name = 'Merchant';
      var mc = counterAt(-0.3, iw - 1.3);
      // brass balance scale + gold on the counter
      var sc = new T.Group(); sc.position.set(-0.7, 1.01, 0); mc.add(sc);
      add(new T.Mesh(new T.CylinderGeometry(0.06, 0.12, 0.05, 14), brass), 0, 0.02, 0, sc); add(new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.45, 8), brass), 0, 0.25, 0, sc); box(0.62, 0.02, 0.02, brass, 0, 0.47, 0, sc);
      [-0.3, 0.3].forEach(function (o2) { add(new T.Mesh(new T.CylinderGeometry(0.12, 0.08, 0.03, 16), brass), o2, 0.3, 0, sc); });
      var gold = new T.MeshStandardMaterial({ color: lc(0xffc640), metalness: 1, roughness: 0.25 });
      for (var gn = 0; gn < 7; gn++) add(new T.Mesh(new T.DodecahedronGeometry(0.035 + rnd() * 0.03, 0), gold), 0.3 + rnd() * 0.3, 1.05, (rnd() - 0.5) * 0.3, mc);
      // ore bins along the back wall
      var oreC = [0x8a8278, 0xb87333, 0xd4c7a0, 0x6a6a72, 0xc9a24a];
      for (var ob = 0; ob < 4; ob++) { var bxp = -iw / 2 + 0.6 + ob * (iw - 1.2) / 3, bin = new T.Group(); bin.position.set(bxp, FY + 0.45, -id / 2 + 0.45); g.add(bin);
        box(0.75, 0.55, 0.6, wood, 0, 0.28, 0, bin); box(0.68, 0.02, 0.53, new T.MeshStandardMaterial({ color: lc(0x1a120a) }), 0, 0.5, 0, bin);
        for (var oc = 0; oc < 9; oc++) add(new T.Mesh(new T.DodecahedronGeometry(0.07 + rnd() * 0.05, 0), new T.MeshStandardMaterial({ color: oreC[(ob + oc) % 5], roughness: 0.8, metalness: 0.3 })), (rnd() - 0.5) * 0.55, 0.55, (rnd() - 0.5) * 0.4, bin); }
      solid(0, -id / 2 + 0.45, iw / 2, 0.35);
      // assay shelf with bottles, crucibles; ore sacks; map on wall
      var as = new T.Group(); as.position.set(-iw / 2 + 0.2, FY, 0.7); g.add(as);
      box(0.35, 1.6, 1.3, woodDark, 0, 0.8, 0, as);
      for (var bt = 0; bt < 8; bt++) add(new T.Mesh(new T.CylinderGeometry(0.035, 0.05, 0.16, 8), new T.MeshStandardMaterial({ color: lc([0x3a6a4a, 0x7a3a2a, 0x2a4a7a, 0xd9c080][bt % 4]), transparent: true, opacity: 0.8, roughness: 0.1 })), 0.05, 0.55 + Math.floor(bt / 4) * 0.55, -0.45 + (bt % 4) * 0.3, as);
      solid(-iw / 2 + 0.2, 0.7, 0.25, 0.7);
      for (var ms = 0; ms < 2; ms++) { var sak = add(new T.Mesh(new T.SphereGeometry(0.28, 10, 8), new T.MeshStandardMaterial({ color: lc(0xbfa77a), roughness: 1 })), iw / 2 - 0.4, FY + 0.24, 0.9 + ms * 0.5); sak.scale.set(1, 0.9, 0.85); }
      solid(iw / 2 - 0.4, 1.15, 0.3, 0.55);
      var mc2 = canvas(256, 176), mx2 = mc2.getContext('2d');
      mx2.fillStyle = '#e3d2a4'; mx2.fillRect(0, 0, 256, 176); mx2.strokeStyle = '#6b4a22'; mx2.lineWidth = 6; mx2.strokeRect(3, 3, 250, 170);
      mx2.strokeStyle = 'rgba(80,60,30,0.35)'; mx2.lineWidth = 1; for (var gl = 16; gl < 256; gl += 24) { mx2.beginPath(); mx2.moveTo(gl, 8); mx2.lineTo(gl, 168); mx2.stroke(); } for (gl = 16; gl < 176; gl += 24) { mx2.beginPath(); mx2.moveTo(8, gl); mx2.lineTo(248, gl); mx2.stroke(); }
      mx2.strokeStyle = '#3a6a9a'; mx2.lineWidth = 4; mx2.beginPath(); mx2.moveTo(10, 120); mx2.bezierCurveTo(70, 90, 120, 150, 246, 60); mx2.stroke();
      mx2.fillStyle = '#b8902a'; [[60, 60], [150, 110], [200, 40], [100, 140]].forEach(function (q) { mx2.beginPath(); mx2.arc(q[0], q[1], 6, 0, 7); mx2.fill(); });
      mx2.fillStyle = '#4a2e14'; mx2.font = 'bold 18px Georgia'; mx2.fillText('CLAIMS', 150, 160);
      var mp = add(new T.Mesh(new T.PlaneGeometry(1.1, 0.75), new T.MeshStandardMaterial({ map: new T.CanvasTexture(mc2), roughness: 0.9 })), iw / 2 - 0.01, FY + 1.7, -0.4); mp.rotation.y = -Math.PI / 2;
      // back wall: assay office sign and crossed pick & shovel above the raised ore bins
      add(new T.Mesh(new T.PlaneGeometry(2.2, 0.5), new T.MeshStandardMaterial({ map: signTexture('ASSAY OFFICE', { aspect: 4.4 }), roughness: 0.85 })), 0, FY + 2.2, -id / 2 + 0.03);
      var tools = new T.Group(); tools.position.set(0, FY + 1.55, -id / 2 + 0.06); g.add(tools);
      [-1, 1].forEach(function (sd) { var hdl = box(0.05, 0.9, 0.05, wood, 0, 0, 0, tools); hdl.rotation.z = sd * 0.6; });
      var pick = box(0.55, 0.07, 0.05, iron, -0.28, 0.3, 0.03, tools); pick.rotation.z = 0.35;
      var blade = box(0.22, 0.28, 0.02, iron, 0.3, 0.32, 0.03, tools); blade.rotation.z = -0.6;
      box(iw - 0.3, 0.45, 0.7, woodDark, 0, FY + 0.225, -id / 2 + 0.45);   // low stand under the bins
      info.keeper = { x: -0.2, z: -0.3 - 0.7 };
    }
    return info;
  }
  // Hexagonal crystal (prism + pyramidal termination) — realistic quartz habit.
  function crystalGeometry(r, h, tip) {
    tip = tip == null ? r * 1.4 : tip;
    var pts = [new T.Vector2(0, 0), new T.Vector2(r * 0.92, 0), new T.Vector2(r, h * 0.06), new T.Vector2(r * 0.96, h), new T.Vector2(0.001, h + tip)];
    var g = new T.LatheGeometry(pts, 6); g.computeVertexNormals(); return g;
  }
  function crystalMaterial(col, glow) {
    var c = new T.Color(col);
    var m = new T.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: glow == null ? 0.35 : glow, roughness: 0.12, metalness: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.08, transparent: true, opacity: 0.86, reflectivity: 0.45, envMapIntensity: 0.45, flatShading: true });
    return m;
  }
  function crystalCluster(opts) {
    opts = opts || {}; var r = rng(opts.seed || 7), g = new T.Group(), col = opts.color || 0x9b30d4, mat = crystalMaterial(col, opts.glow);
    var base = new T.Mesh(new T.DodecahedronGeometry(opts.size || 0.5, 1), new T.MeshStandardMaterial({ map: rock({ base: '#2a2035', flecks: ['#9b6ad4', '#6a40c0'] }).map, roughness: 1, flatShading: true }));
    base.scale.set(1.3, 0.45, 1.1); base.position.y = 0.08; g.add(base);
    var n = opts.count || 7, s = opts.size || 0.5;
    for (var i = 0; i < n; i++) {
      var h = s * (0.6 + r() * 1.8), rad = s * (0.08 + r() * 0.12);
      var m = new T.Mesh(crystalGeometry(rad, h), mat);
      m.position.set((r() - 0.5) * s * 1.2, 0.1, (r() - 0.5) * s);
      m.rotation.set((r() - 0.5) * 0.9, r() * 6.28, (r() - 0.5) * 0.9);
      m.castShadow = true; g.add(m);
    }
    return g;
  }
  // Organic stalactite (lathe with noisy profile). Pointing down when ceiling=true.
  function dripstoneGeometry(len, rad, seed) {
    var r = rng(seed || 3), pts = [], steps = 10;
    for (var i = 0; i <= steps; i++) { var t = i / steps, rr2 = rad * Math.pow(1 - t, 1.15) * (0.85 + r() * 0.3) + 0.002; pts.push(new T.Vector2(rr2, t * len)); }
    var g = new T.LatheGeometry(pts, 9), p = g.attributes.position;
    for (var k = 0; k < p.count; k++) { var y = p.getY(k); p.setX(k, p.getX(k) + Math.sin(y * 5 + seed) * rad * 0.06); }
    g.computeVertexNormals(); return g;
  }
  // Timber mine set: two posts + cap + wedges; optional lantern hook.
  function timberSet(span, height) {
    var g = new T.Group(), m = std(woodGrain({ base: '#6a4726', repeat: [1, 3] }), { roughness: 0.95, bump: 0.02 });
    [-1, 1].forEach(function (sd) { var p = new T.Mesh(new T.CylinderGeometry(0.11, 0.13, height, 8), m); p.position.set(sd * span / 2, height / 2, 0); p.rotation.z = -sd * 0.04; p.castShadow = p.receiveShadow = true; g.add(p); });
    var cap = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, span + 0.5, 8), m); cap.rotation.z = Math.PI / 2; cap.position.y = height + 0.08; cap.castShadow = true; g.add(cap);
    for (var i = -2; i <= 2; i++) { var lag = new T.Mesh(new T.BoxGeometry(0.16, 0.06, 0.9), m); lag.position.set(i * span / 5, height + 0.22, 0); g.add(lag); }
    return g;
  }
  function hangingLantern(color, intensity, dist, opts) {
    opts = opts || {};
    var g = new T.Group(), frame = new T.MeshStandardMaterial({ color: 0x1b1b1b, metalness: 0.7, roughness: 0.5 });
    var cage = new T.Mesh(new T.CylinderGeometry(0.09, 0.11, 0.22, 8, 1, true), new T.MeshStandardMaterial({ color: 0x3a2410, emissive: color || 0xffa040, emissiveIntensity: 0.9, transparent: true, opacity: 0.9, side: T.DoubleSide })); g.add(cage);
    var flame = new T.Mesh(new T.SphereGeometry(0.035, 8, 6), new T.MeshBasicMaterial({ color: 0xffe2a0 })); flame.scale.y = 1.6; g.add(flame);
    for (var bi = 0; bi < 4; bi++) { var bar = new T.Mesh(new T.BoxGeometry(0.012, 0.23, 0.012), frame); bar.position.set(Math.cos(bi * Math.PI / 2) * 0.105, 0, Math.sin(bi * Math.PI / 2) * 0.105); g.add(bar); }
    var top = new T.Mesh(new T.ConeGeometry(0.12, 0.1, 8), frame); top.position.y = 0.16; g.add(top);
    var ring = new T.Mesh(new T.TorusGeometry(0.035, 0.008, 6, 12), frame); ring.position.y = 0.24; g.add(ring);
    var bot = new T.Mesh(new T.CylinderGeometry(0.11, 0.09, 0.03, 8), frame); bot.position.y = -0.12; g.add(bot);
    if (!opts.noLight) { var l = new T.PointLight(color || 0xffa040, intensity == null ? 1.4 : intensity, dist || 9, 1.6); l.position.y = 0; g.add(l); g.userData.light = l; g.userData.base = l.intensity; }
    return g;
  }
  function railSegment(len, gauge) {
    gauge = gauge || 0.6; var g = new T.Group();
    var tie = std(planks({ base: '#4f341c', boards: 2 }), { roughness: 1 }), steel = new T.MeshStandardMaterial({ color: 0x8c9198, metalness: 0.85, roughness: 0.32 });
    var n = Math.max(2, Math.round(len / 0.55));
    for (var i = 0; i < n; i++) { var t = new T.Mesh(new T.BoxGeometry(gauge + 0.5, 0.1, 0.2), tie); t.position.set(0, 0.05, -len / 2 + (i + 0.5) * len / n); t.receiveShadow = true; g.add(t); }
    [-1, 1].forEach(function (sd) {
      var head = new T.Mesh(new T.BoxGeometry(0.06, 0.05, len), steel); head.position.set(sd * gauge / 2, 0.18, 0); g.add(head);
      var web = new T.Mesh(new T.BoxGeometry(0.025, 0.06, len), steel); web.position.set(sd * gauge / 2, 0.13, 0); g.add(web);
      var foot = new T.Mesh(new T.BoxGeometry(0.1, 0.02, len), steel); foot.position.set(sd * gauge / 2, 0.1, 0); g.add(foot);
    });
    return g;
  }

  /* ── particles: sand spray + dust puffs ───────────────────────────────── */
  function dotTexture() {
    if (cache.dot) return cache.dot;
    var c = canvas(64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return (cache.dot = new T.CanvasTexture(c));
  }
  function puffTexture() {
    if (cache.puff) return cache.puff;
    var c = canvas(128), x = c.getContext('2d');
    for (var i = 0; i < 26; i++) { var px = 64 + (Math.random() - 0.5) * 50, py = 64 + (Math.random() - 0.5) * 50, r = 16 + Math.random() * 26, gr = x.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); }
    return (cache.puff = new T.CanvasTexture(c));
  }
  function SandFX(scene, opts) {
    opts = opts || {};
    var MAX = 900, pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3), vel = new Float32Array(MAX * 3), life = new Float32Array(MAX), n = 0;
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
    var mat = new T.PointsMaterial({ size: opts.size || 0.05, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, alphaTest: 0.05, sizeAttenuation: true });
    var pts = new T.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
    var puffs = [], base = new T.Color(opts.color || 0xd8b57f);
    function burst(x, y, z, dirX, dirZ, count, colorHex) {
      var c = colorHex != null ? new T.Color(colorHex) : base;
      count = count || 160;
      for (var i = 0; i < count; i++) {
        var k = n % MAX; n++;
        pos[k * 3] = x + (Math.random() - 0.5) * 0.35; pos[k * 3 + 1] = y + Math.random() * 0.1; pos[k * 3 + 2] = z + (Math.random() - 0.5) * 0.35;
        var sp = 1.2 + Math.random() * 2.6, a = Math.random() * Math.PI * 2;
        vel[k * 3] = Math.cos(a) * sp * 0.45 + (dirX || 0) * sp; vel[k * 3 + 1] = 2.2 + Math.random() * 3.2; vel[k * 3 + 2] = Math.sin(a) * sp * 0.45 + (dirZ || 0) * sp;
        var sh = 0.72 + Math.random() * 0.45; col[k * 3] = c.r * sh; col[k * 3 + 1] = c.g * sh; col[k * 3 + 2] = c.b * sh;
        life[k] = 0.9 + Math.random() * 0.8;
      }
      // dust puff sprites
      for (var p = 0; p < 3; p++) {
        var s = new T.Sprite(new T.SpriteMaterial({ map: puffTexture(), color: c.clone().multiplyScalar(1.05), transparent: true, opacity: 0.55, depthWrite: false }));
        s.position.set(x + (Math.random() - 0.5) * 0.5, y + 0.3 + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.5); s.scale.setScalar(0.6);
        scene.add(s); puffs.push({ s: s, t: 0, max: 1.4 + Math.random() * 0.8, grow: 1.6 + Math.random() });
      }
    }
    function update(dt, groundY) {
      var active = Math.min(n, MAX);
      for (var i = 0; i < active; i++) {
        if (life[i] <= 0) { pos[i * 3 + 1] = -999; continue; }
        life[i] -= dt; vel[i * 3 + 1] -= 9.8 * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        var gy = typeof groundY === 'function' ? groundY(pos[i * 3], pos[i * 3 + 2]) : (groundY || 0);
        if (pos[i * 3 + 1] < gy + 0.02) { pos[i * 3 + 1] = gy + 0.02; vel[i * 3] *= 0.3; vel[i * 3 + 2] *= 0.3; vel[i * 3 + 1] = 0; life[i] = Math.min(life[i], 0.35); }
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      for (var j = puffs.length - 1; j >= 0; j--) {
        var pf = puffs[j]; pf.t += dt; var k2 = pf.t / pf.max;
        pf.s.scale.setScalar(0.6 + k2 * pf.grow); pf.s.position.y += dt * 0.35; pf.s.material.opacity = 0.55 * (1 - k2);
        if (k2 >= 1) { scene.remove(pf.s); pf.s.material.dispose(); puffs.splice(j, 1); }
      }
    }
    return { burst: burst, update: update, points: pts, dispose: function () { scene.remove(pts); geo.dispose(); mat.dispose(); puffs.forEach(function (p) { scene.remove(p.s); }); } };
  }
  // Floating dust motes (for light shafts / caves)
  function dustMotes(scene, center, radius, height, count, color) {
    var pos = new Float32Array(count * 3), seed = [];
    for (var i = 0; i < count; i++) { pos[i * 3] = center.x + (Math.random() - 0.5) * radius * 2; pos[i * 3 + 1] = Math.random() * height; pos[i * 3 + 2] = center.z + (Math.random() - 0.5) * radius * 2; seed.push(Math.random() * 10); }
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    var pts = new T.Points(geo, new T.PointsMaterial({ size: 0.06, map: dotTexture(), color: color || 0xffe2b0, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending }));
    scene.add(pts);
    return { points: pts, update: function (t) { for (var i = 0; i < count; i++) { pos[i * 3 + 1] += Math.sin(t * 0.0006 + seed[i]) * 0.002 + 0.0015; if (pos[i * 3 + 1] > height) pos[i * 3 + 1] = 0; pos[i * 3] += Math.cos(t * 0.0004 + seed[i]) * 0.0015; } geo.attributes.position.needsUpdate = true; } };
  }
  // Sky dome with soft vertical gradient + sun glow (camp)
  function skyDome(top, horizon, ground) {
    var geo = new T.SphereGeometry(400, 32, 16), c = canvas(4, 256), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, top || '#3d78b8'); gr.addColorStop(0.48, horizon || '#b9d3e6'); gr.addColorStop(0.52, '#e8d3ad'); gr.addColorStop(1, ground || '#b89a70');
    x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    var t = new T.CanvasTexture(c); if (T.sRGBEncoding !== undefined) t.encoding = T.sRGBEncoding;
    return new T.Mesh(geo, new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false, depthWrite: false }));
  }

  // Image-based lighting from a simple sky/ground gradient (makes metal & glass read as metal & glass).
  function environment(renderer, opts) {
    opts = opts || {};
    var es = new T.Scene(), dome = skyDome(opts.top || '#6d9ccc', opts.horizon || '#dfe8ee', opts.ground || '#9a7a52');
    dome.material.depthWrite = true; es.add(dome);
    if (opts.dark) { dome.material.color = new T.Color(opts.dark); }
    var pm = new T.PMREMGenerator(renderer); var rt = pm.fromScene(es, 0.02); pm.dispose();
    return rt.texture;
  }



  /* ── Smoke: billowing puffs from chimneys, fires and the locomotive ───────── */
  function SmokeFX(scene) {
    var tex = puffTexture(), emitters = [], puffs = [], wind = { x: 0.35, z: 0.12 };
    function emitter(x, y, z, o) { var e = Object.assign({ x: x, y: y, z: z, rate: 2.2, size: 0.6, grow: 2.6, life: 5, color: 0x9a948c, opacity: 0.45, on: true, t: 0 }, o || {}); emitters.push(e); return e; }
    function spawn(e) {
      var m = new T.SpriteMaterial({ map: tex, color: e.color, transparent: true, opacity: 0, depthWrite: false });
      var s = new T.Sprite(m); s.position.set(e.x + (Math.random() - 0.5) * 0.15, e.y, e.z + (Math.random() - 0.5) * 0.15); s.scale.setScalar(e.size); s.material.rotation = Math.random() * 6.3;
      scene.add(s); puffs.push({ s: s, e: e, t: 0, vy: 0.6 + Math.random() * 0.5, spin: (Math.random() - 0.5) * 0.6 });
    }
    function update(dt) {
      for (var i = 0; i < emitters.length; i++) { var e = emitters[i]; if (!e.on || e.rate <= 0) continue; e.t += dt * e.rate; while (e.t >= 1) { e.t -= 1; if (puffs.length < 260) spawn(e); } }
      for (var j = puffs.length - 1; j >= 0; j--) {
        var p = puffs[j], k = (p.t += dt) / p.e.life;
        if (k >= 1) { scene.remove(p.s); p.s.material.dispose(); puffs.splice(j, 1); continue; }
        p.s.position.y += p.vy * dt * (1 - k * 0.5); p.s.position.x += wind.x * dt * k * 2; p.s.position.z += wind.z * dt * k * 2;
        p.s.scale.setScalar(p.e.size * (1 + k * p.e.grow)); p.s.material.rotation += p.spin * dt;
        p.s.material.opacity = p.e.opacity * Math.min(1, k * 6) * (1 - k);
      }
    }
    function burst(x, y, z, n, o) { var e = Object.assign({ x: x, y: y, z: z, size: 0.5, grow: 2.4, life: 1.5, color: 0xdfeaff, opacity: 0.5 }, o || {}); for (var i = 0; i < (n || 14); i++) { spawn(e); var p = puffs[puffs.length - 1]; p.s.position.x += (Math.random() - 0.5) * 0.7; p.s.position.y += (Math.random() - 0.3) * 1.2; p.s.position.z += (Math.random() - 0.5) * 0.7; } }
    return { emitter: emitter, update: update, wind: wind, burst: burst };
  }
  /* ── Fire: layered flickering flame cones (animate with fireTick) ── */
  function fire(size) {
    var g = new T.Group(), s = size || 1, cols = [0xff4a10, 0xff8a1a, 0xffd060];
    cols.forEach(function (c, i) { var f = new T.Mesh(new T.ConeGeometry(0.18 * s * (1 - i * 0.25), 0.55 * s * (1 - i * 0.18), 7, 1, true), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 - i * 0.1, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); f.position.y = 0.25 * s; f.userData.ph = i * 1.7; g.add(f); });
    var core = new T.Mesh(new T.SphereGeometry(0.12 * s, 8, 6), new T.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false })); core.position.y = 0.08 * s; g.add(core);
    g.userData.fire = true; return g;
  }
  function fireTick(g, now) { if (!g) return; g.children.forEach(function (f, i) { var ph = (f.userData.ph || 0); f.scale.set(1 + Math.sin(now * 0.02 + ph) * 0.12, 1 + Math.sin(now * 0.031 + ph * 2) * 0.22, 1 + Math.cos(now * 0.024 + ph) * 0.12); f.rotation.y += 0.04; }); }
  /* ── Energy sparks: green glowing orbs rise from a rest fire and drift into the player while resting ── */
  function energySparks(scene, x, y, z, opts) {
    opts = opts || {}; var n = opts.count || 46, pos = new Float32Array(n * 3), st = [];
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    var mat = new T.PointsMaterial({ size: opts.size || 0.2, map: dotTexture(), color: opts.color || 0x22ee55, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true });
    var pts = new T.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
    function reset(i) { var a = Math.random() * 6.283, r = Math.random() * 0.35; st[i] = { t: Math.random(), sp: 0.35 + Math.random() * 0.5, a: a, r: r, w: Math.random() * 6 }; pos[i * 3] = x + Math.cos(a) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z + Math.sin(a) * r; }
    for (var i = 0; i < n; i++) { reset(i); st[i].t = Math.random(); }
    var level = 0;
    return { points: pts, update: function (dt, active, target, now) {
      level += ((active ? 1 : 0) - level) * Math.min(1, dt * 2.5); mat.opacity = level * 0.7; pts.visible = level > 0.02; if (!pts.visible) return;
      for (var i = 0; i < n; i++) { var s2 = st[i]; s2.t += dt * s2.sp * 0.55; if (s2.t >= 1) { reset(i); s2.t = 0; }
        var k = s2.t, bx = x + Math.cos(s2.a + k * 3) * (s2.r + k * 0.35), by = y + k * 2.6, bz = z + Math.sin(s2.a + k * 3) * (s2.r + k * 0.35);
        if (target && k > 0.35) { var pull = Math.min(1, (k - 0.35) / 0.65); pull *= pull; bx += (target.x - bx) * pull; by += (target.y - 0.4 - by) * pull; bz += (target.z - bz) * pull; }
        pos[i * 3] = bx + Math.sin((now || 0) * 0.004 + s2.w) * 0.05; pos[i * 3 + 1] = by; pos[i * 3 + 2] = bz; }
      geo.attributes.position.needsUpdate = true; } };
  }
  /* ── Stone fire pit (ring of rocks, charred logs, flames) ── */
  function firePit(opts) {
    opts = opts || {}; var g = new T.Group(), s = opts.size || 1;
    var stone = new T.MeshStandardMaterial({ map: rock({ base: '#6d665e', repeat: [1, 1] }).map, color: 0xb8b0a6, roughness: 1 });
    for (var i = 0; i < 11; i++) { var a = i / 11 * 6.283, r = new T.Mesh(new T.DodecahedronGeometry(0.17 * s, 0), stone); r.position.set(Math.cos(a) * 0.62 * s, 0.1 * s, Math.sin(a) * 0.62 * s); r.scale.set(1.2, 0.75, 1); r.rotation.set(a, a * 2, 0); r.castShadow = r.receiveShadow = true; g.add(r); }
    var logM = new T.MeshStandardMaterial({ color: 0x3a2616, roughness: 1, emissive: 0x3a0e00, emissiveIntensity: 0.6 });
    for (var j = 0; j < 4; j++) { var l = new T.Mesh(new T.CylinderGeometry(0.06 * s, 0.07 * s, 0.8 * s, 7), logM); l.rotation.set(Math.PI / 2 - 0.45, j * Math.PI / 2 + 0.3, 0); l.position.y = 0.2 * s; g.add(l); }
    var ash = new T.Mesh(new T.CircleGeometry(0.5 * s, 16), new T.MeshStandardMaterial({ color: 0x1c1a18, roughness: 1 })); ash.rotation.x = -Math.PI / 2; ash.position.y = 0.02; g.add(ash);
    var f = fire(1.1 * s); f.position.y = 0.14 * s; g.add(f); g.userData.flame = f;
    return g;
  }
  /* ── Wheelbarrow: plank tray, spoked iron wheel, handles, legs ── */
  function wheelbarrow(opts) {
    opts = opts || {};
    var g = new T.Group(), wood = std(planks({ base: '#7a5634', boards: 5 }), { roughness: 0.9 }), iron = new T.MeshStandardMaterial({ map: metal({ base: '#3d3a36' }).map, metalness: 0.7, roughness: 0.55 });
    var tray = new T.Group(); tray.position.set(0, 0.55, 0);
    var bot = new T.Mesh(new T.BoxGeometry(0.9, 0.04, 0.6), wood); tray.add(bot);
    [[0, 0.16, 0.32, 0.9, 0.34, 0.04, 0.35, 0], [0, 0.16, -0.32, 0.9, 0.34, 0.04, -0.35, 0]].forEach(function (d) { var sd = new T.Mesh(new T.BoxGeometry(d[3], d[4], d[5]), wood); sd.position.set(d[0], d[1], d[2]); sd.rotation.x = d[6]; tray.add(sd); });
    var front = new T.Mesh(new T.BoxGeometry(0.04, 0.36, 0.72), wood); front.position.set(0.47, 0.16, 0); front.rotation.z = -0.5; tray.add(front);
    var back = new T.Mesh(new T.BoxGeometry(0.04, 0.3, 0.64), wood); back.position.set(-0.45, 0.14, 0); back.rotation.z = 0.25; tray.add(back);
    [0.3, -0.3].forEach(function (z) { var band = new T.Mesh(new T.BoxGeometry(0.95, 0.02, 0.03), iron); band.position.set(0, 0.3, z * 1.12); tray.add(band); });
    tray.rotation.z = -0.06; g.add(tray);
    if (opts.load) { var ld = new T.Mesh(new T.DodecahedronGeometry(0.3, 1), new T.MeshStandardMaterial({ map: rock({ base: '#6d6259', flecks: ['#d9b44a'] }).map, roughness: 1, flatShading: true })); ld.scale.set(1.2, 0.45, 0.85); ld.position.set(0, 0.72, 0); g.add(ld); }
    var wh = wheel(0.25, 10, iron); wh.position.set(0.62, 0.25, 0); g.add(wh);
    var fork = new T.Mesh(new T.BoxGeometry(0.5, 0.03, 0.03), iron); fork.position.set(0.42, 0.36, 0.07); fork.rotation.z = 0.45; g.add(fork);
    var fork2 = fork.clone(); fork2.position.z = -0.07; g.add(fork2);
    [0.26, -0.26].forEach(function (z) { var h = new T.Mesh(new T.CylinderGeometry(0.025, 0.03, 1.6, 8), std(woodGrain({ base: '#8a6238' }), { roughness: 0.8 })); h.rotation.z = Math.PI / 2 - 0.12; h.position.set(-0.3, 0.52, z); g.add(h);
      var leg = new T.Mesh(new T.BoxGeometry(0.04, 0.42, 0.04), iron); leg.position.set(-0.3, 0.22, z); g.add(leg); });
    g.traverse(function (m) { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    return g;
  }
  /* ── Street lamp post: timber post, iron arm, hanging lantern that faces a target ── */
  function lampPost(opts) {
    opts = opts || {};
    var g = new T.Group(), post = std(woodGrain({ base: '#5a3c22', repeat: [1, 4] }), { roughness: 0.95 }), iron = new T.MeshStandardMaterial({ color: 0x222222, metalness: 0.7, roughness: 0.5 });
    var p = new T.Mesh(new T.CylinderGeometry(0.07, 0.1, 2.8, 8), post); p.position.y = 1.4; p.castShadow = true; g.add(p);
    var arm = new T.Mesh(new T.BoxGeometry(0.7, 0.04, 0.04), iron); arm.position.set(0.33, 2.62, 0); g.add(arm);
    var brace = new T.Mesh(new T.BoxGeometry(0.4, 0.03, 0.03), iron); brace.position.set(0.16, 2.45, 0); brace.rotation.z = 0.7; g.add(brace);
    var lan = hangingLantern(opts.color || 0xffb45a, opts.intensity == null ? 0.9 : opts.intensity, opts.dist || 9); lan.position.set(0.62, 2.4, 0); g.add(lan);
    g.userData.lantern = lan; return g;
  }
  /* ── Ghost: wispy translucent spirit (MeshBasic → no lighting cost) ── */
  function ghost(opts) {
    opts = opts || {};
    var g = new T.Group(), col = new T.Color(opts.color || 0xcfe8ff);
    var mat = new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
    // one flowing shape: hooded head melts into the gown (no separate head, no arms)
    var prof = [[0.001, 1.86], [0.1, 1.84], [0.18, 1.76], [0.225, 1.62], [0.22, 1.48], [0.2, 1.38], [0.25, 1.22], [0.33, 0.95], [0.43, 0.6], [0.52, 0.25], [0.6, -0.05]]
      .map(function (q) { return new T.Vector2(q[0], q[1] - 1.45); });
    var robeG = new T.LatheGeometry(prof, 20);
    var robe = new T.Mesh(robeG, mat); robe.position.y = 1.45; g.add(robe);
    var base = robeG.attributes.position.array.slice(); robe.userData.base = base;
    var eyeMat = new T.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.85 });
    [-1, 1].forEach(function (sd) { var e = new T.Mesh(new T.SphereGeometry(0.035, 8, 6), eyeMat); e.position.set(sd * 0.07, 1.6, 0.215); e.scale.y = 1.4; g.add(e); });
    var mouth = new T.Mesh(new T.SphereGeometry(0.04, 8, 6), eyeMat); mouth.position.set(0, 1.49, 0.215); mouth.scale.set(1, 1.6, 0.6); g.add(mouth);
    var glow = new T.Sprite(new T.SpriteMaterial({ map: dotTexture(), color: col, transparent: true, opacity: 0.35, depthWrite: false, blending: T.AdditiveBlending })); glow.scale.set(2.4, 3, 1); glow.position.y = 1.2; g.add(glow);
    g.userData = { robe: robe, mats: [mat, eyeMat, glow.material], glow: glow, ph: Math.random() * 10 };
    return g;
  }
  function ghostTick(g, now, alpha) {
    var u = g.userData, t = now * 0.001 + u.ph, r = u.robe, a = r.geometry.attributes.position, b = r.userData.base;
    for (var i = 0; i < a.count; i++) { var y = b[i * 3 + 1]; if (y < -0.2) { var w = (-y) * 0.12; a.setX(i, b[i * 3] + Math.sin(t * 3 + y * 4 + i) * w); a.setZ(i, b[i * 3 + 2] + Math.cos(t * 2.6 + y * 3 + i * 0.7) * w); } }
    a.needsUpdate = true;
    u.mats[0].opacity = 0.32 * alpha * (0.85 + Math.sin(t * 2) * 0.15); u.mats[1].opacity = 0.85 * alpha; u.mats[2].opacity = 0.3 * alpha;
    g.visible = alpha > 0.02;
  }

  /* ── Skeleton townsfolk (ghost-town look, anatomical) ──────────────────────
     Returns { group, rig } with the same rig keys terramine-mine3d.js animates:
     hips, torso, head, jaw, lArmUpper/lArmLower (shoulder/elbow groups),
     rArmUpper/rArmLower, lLegUpper/lLegLower, rLegUpper/rLegLower, hands. */
  function boneTex() {
    if (cache.boneTex) return cache.boneTex;
    var p = paint(128, function (u, v) { var n = tfbm(u, v, 6, 4), f = tfbm(u, v, 30, 3); var l = 0.86 + (n - 0.5) * 0.22 + (f - 0.5) * 0.1; return [222 * l, 210 * l, 186 * l, 0.5 + (n - 0.5) * 0.6]; });
    return (cache.boneTex = { map: toTex(p.color), bump: dataTex(p.height) });
  }
  function clothTex(hex) {
    var key = 'cloth' + hex; if (cache[key]) return cache[key];
    var b = hexRgb(hex), size = 128;
    var p = paint(size, function (u, v, i, j) { var weave = ((i + j) % 4 < 2) ? 1.04 : 0.96, n = tfbm(u, v, 5, 4), stain = tfbm(u + 3, v + 1, 3, 3) > 0.6 ? 0.78 : 1; var l = weave * (0.8 + n * 0.3) * stain; return [b[0] * l, b[1] * l, b[2] * l, 0.5]; });
    // ragged bottom edge via alpha
    var c = p.color, x = c.getContext('2d'); x.globalCompositeOperation = 'destination-out';
    for (var k = 0; k < 14; k++) { var cx = (k / 14) * 128 + Math.random() * 6, h = 8 + Math.random() * 26; x.beginPath(); x.moveTo(cx - 5, 128); x.lineTo(cx + 5 + Math.random() * 6, 128); x.lineTo(cx + Math.random() * 4, 128 - h); x.closePath(); x.fill(); }
    for (k = 0; k < 6; k++) { x.beginPath(); x.arc(Math.random() * 128, 20 + Math.random() * 90, 2 + Math.random() * 5, 0, 7); x.fill(); }
    var t = toTex(c); return (cache[key] = t);
  }
  function skeleton(o) {
    o = o || {};
    var g = new T.Group(), bt = boneTex();
    var bone = new T.MeshStandardMaterial({ map: bt.map, bumpMap: bt.bump, bumpScale: 0.01, color: 0xf0e8d8, roughness: 0.72 });
    var boneDark = new T.MeshStandardMaterial({ map: bt.map, color: 0xb9ae98, roughness: 0.8 });
    var socket = new T.MeshBasicMaterial({ color: 0x080605 });
    var ember = new T.MeshBasicMaterial({ color: o.eyeColor || 0xffa24a, transparent: true, opacity: 0.85 });
    function M(geo, mat, x, y, z, parent) { var m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; (parent || g).add(m); return m; }
    // long bone: shaft with knobbed ends
    function longBone(len, r, parent, y0) {
      var grp = new T.Group(); grp.position.y = y0 || 0; parent.add(grp);
      M(new T.CylinderGeometry(r * 0.75, r * 0.85, len, 8), bone, 0, -len / 2, 0, grp);
      M(new T.SphereGeometry(r * 1.35, 8, 6), boneDark, 0, -0.01, 0, grp).scale.set(1.2, 0.8, 1);
      M(new T.SphereGeometry(r * 1.25, 8, 6), boneDark, 0, -len + 0.01, 0, grp).scale.set(1.3, 0.7, 1);
      return grp;
    }
    // pelvis / hips
    var hips = new T.Group(); hips.position.y = 0.9; g.add(hips);
    [-1, 1].forEach(function (sd) { var il = M(new T.SphereGeometry(0.066, 10, 8, 0, Math.PI), bone, sd * 0.058, 0.02, 0, hips); il.rotation.set(0, sd * 1.2, sd * 0.35); il.scale.set(1, 1.05, 0.45); });
    M(new T.CylinderGeometry(0.05, 0.03, 0.1, 8), boneDark, 0, -0.01, -0.04, hips);                      // sacrum
    M(new T.TorusGeometry(0.05, 0.013, 6, 12, Math.PI), bone, 0, -0.05, 0.025, hips).rotation.x = Math.PI / 2;   // pubic arch
    // spine
    var torso = new T.Group(); torso.position.y = 0.06; hips.add(torso);
    for (var v = 0; v < 9; v++) { var vb = M(new T.CylinderGeometry(0.026 - v * 0.0008, 0.028 - v * 0.0008, 0.034, 8), v % 2 ? bone : boneDark, 0, 0.03 + v * 0.045, -0.035 + Math.sin(v / 8 * Math.PI) * 0.02, torso); M(new T.BoxGeometry(0.012, 0.02, 0.04), boneDark, 0, 0.03 + v * 0.045, -0.06, torso); }
    // rib cage: 7 rib pairs + sternum + clavicles
    var ribs = new T.Group(); ribs.position.set(0, 0.3, 0); torso.add(ribs);
    for (var r = 0; r < 7; r++) {
      var w = 0.14 - Math.abs(r - 2.5) * 0.012, y = 0.14 - r * 0.042;
      var rib = M(new T.TorusGeometry(w, 0.011, 5, 18, Math.PI * 0.88), bone, 0, y, 0, ribs); rib.rotation.set(Math.PI / 2 + 0.25, 0, Math.PI * 0.56); rib.scale.set(1, 0.72, 1);
    }
    M(new T.BoxGeometry(0.035, 0.2, 0.018), boneDark, 0, 0.05, 0.1, ribs).rotation.x = 0.12;
    [-1, 1].forEach(function (sd) { var cl = M(new T.CylinderGeometry(0.01, 0.012, 0.16, 6), bone, sd * 0.08, 0.21, 0.05, ribs); cl.rotation.z = sd * 1.35; cl.rotation.y = sd * 0.3;
      var sc = M(new T.CircleGeometry(0.07, 3), boneDark, sd * 0.1, 0.1, -0.07, ribs); sc.rotation.y = Math.PI; sc.material = boneDark; });
    // neck + skull
    for (var n = 0; n < 4; n++) M(new T.CylinderGeometry(0.02, 0.022, 0.024, 8), n % 2 ? bone : boneDark, 0, 0.53 + n * 0.03, -0.01, torso);
    var head = new T.Group(); head.position.set(0, 0.7, 0); torso.add(head);
    var cran = M(new T.SphereGeometry(0.105, 16, 12), bone, 0, 0.03, -0.01, head); cran.scale.set(0.92, 1, 1.1);
    M(new T.BoxGeometry(0.15, 0.022, 0.05), bone, 0, 0.025, 0.08, head);                                   // brow ridge
    [-1, 1].forEach(function (sd) {
      var so = M(new T.SphereGeometry(0.03, 10, 8), socket, sd * 0.038, -0.005, 0.078, head); so.scale.set(1, 0.9, 0.6);
      var e = M(new T.SphereGeometry(0.008, 6, 6), ember, sd * 0.038, -0.005, 0.088, head); e.userData.eye = true;
      M(new T.BoxGeometry(0.03, 0.02, 0.07), bone, sd * 0.07, -0.04, 0.05, head).rotation.y = sd * 0.35;   // cheekbone
    });
    var nose = M(new T.ConeGeometry(0.014, 0.03, 3), socket, 0, -0.045, 0.1, head); nose.rotation.x = Math.PI;
    M(new T.BoxGeometry(0.1, 0.035, 0.06), bone, 0, -0.075, 0.06, head);                                 // maxilla
    for (var t = 0; t < 8; t++) M(new T.BoxGeometry(0.011, 0.016, 0.01), bone, (t - 3.5) * 0.012, -0.096, 0.088 - Math.abs(t - 3.5) * 0.004, head);
    var jaw = new T.Group(); jaw.position.set(0, -0.09, 0.01); head.add(jaw);
    var mand = M(new T.TorusGeometry(0.05, 0.013, 6, 14, Math.PI), boneDark, 0, -0.02, 0.035, jaw); mand.rotation.x = Math.PI / 2; mand.rotation.z = Math.PI; mand.scale.set(1, 1.25, 1);
    for (var t2 = 0; t2 < 7; t2++) M(new T.BoxGeometry(0.01, 0.014, 0.01), bone, (t2 - 3) * 0.012, -0.004, 0.08 - Math.abs(t2 - 3) * 0.004, jaw);
    [-1, 1].forEach(function (sd) { M(new T.BoxGeometry(0.012, 0.05, 0.02), boneDark, sd * 0.052, 0.012, -0.01, jaw); });
    // pirate theme (seafloor stations): tricorn hat with a skull badge over a red bandana
    if (o.hat !== false && (o.pirate || (w.TM3D && w.TM3D.pirate))) {
      var tm = new T.MeshStandardMaterial({ color: 0x15130f, roughness: 0.9, side: T.DoubleSide });
      var band = M(new T.TorusGeometry(0.1, 0.022, 8, 20), new T.MeshStandardMaterial({ color: 0xa3161c, roughness: 0.8 }), 0, 0.085, 0, head); band.rotation.x = Math.PI / 2;
      var tri = M(new T.CylinderGeometry(0.21, 0.21, 0.025, 3), tm, 0, 0.12, 0, head); tri.rotation.y = Math.PI / 6;
      [0, 1, 2].forEach(function (q) { var a2 = q / 3 * Math.PI * 2 + Math.PI / 6 + Math.PI / 3; var w = M(new T.BoxGeometry(0.2, 0.07, 0.012), tm, Math.cos(a2) * 0.1, 0.155, Math.sin(a2) * 0.1, head); w.rotation.y = -a2 + Math.PI / 2; w.rotation.x = 0.25; });
      var crownP = M(new T.SphereGeometry(0.095, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), tm, 0, 0.125, 0, head); crownP.scale.y = 0.75;
      M(new T.SphereGeometry(0.016, 8, 8), new T.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 }), 0, 0.165, 0.1, head);
      head.userData.hat = crownP;
    } else
    // hat: weathered cowboy hat with curled brim
    if (o.hat !== false) {
      var hatMat = new T.MeshStandardMaterial({ map: clothTex(o.hatColor || '#4a3018'), color: 0xffffff, roughness: 0.95, side: T.DoubleSide });
      var brimG = new T.RingGeometry(0.08, 0.2, 24, 2), bp = brimG.attributes.position;
      for (var k = 0; k < bp.count; k++) { var x = bp.getX(k), yy = bp.getY(k); bp.setZ(k, (Math.abs(x) > 0.1 ? (Math.abs(x) - 0.1) * 0.6 : 0)); } brimG.computeVertexNormals();
      var brim2 = M(brimG, hatMat, 0, 0.1, 0, head); brim2.rotation.x = -Math.PI / 2;
      var crown = M(new T.CylinderGeometry(0.075, 0.1, 0.11, 14), hatMat, 0, 0.16, 0, head); crown.scale.z = 1.15;
      M(new T.TorusGeometry(0.098, 0.008, 5, 18), new T.MeshStandardMaterial({ color: 0x1e140c, roughness: 1 }), 0, 0.115, 0, head).rotation.x = Math.PI / 2;
      head.userData.hat = crown;
    }
    // arms
    function arm(sd) {
      var sh = new T.Group(); sh.position.set(sd * 0.17, 0.49, 0); sh.rotation.z = sd * 0.1; torso.add(sh);
      M(new T.SphereGeometry(0.03, 8, 6), boneDark, 0, 0, 0, sh);
      longBone(0.29, 0.018, sh, 0);                                                         // humerus
      var el = new T.Group(); el.position.y = -0.29; sh.add(el);
      [-1, 1].forEach(function (k) { var fb = M(new T.CylinderGeometry(0.009, 0.011, 0.25, 6), bone, k * 0.012, -0.125, 0, el); });   // radius + ulna
      var hand = new T.Group(); hand.position.y = -0.26; el.add(hand);
      M(new T.BoxGeometry(0.045, 0.035, 0.022), boneDark, 0, -0.01, 0, hand);
      for (var f = 0; f < 4; f++) { var fg = new T.Group(); fg.position.set((f - 1.5) * 0.012, -0.03, 0); hand.add(fg);
        M(new T.CylinderGeometry(0.004, 0.005, 0.03, 4), bone, 0, -0.015, 0, fg); var f2 = M(new T.CylinderGeometry(0.0035, 0.004, 0.022, 4), bone, 0, -0.04, 0.006, fg); f2.rotation.x = 0.5; fg.rotation.x = 0.35; }
      var th = M(new T.CylinderGeometry(0.004, 0.005, 0.03, 4), bone, sd * -0.025, -0.02, 0.012, hand); th.rotation.z = sd * 0.8;
      return { root: sh, joint: el, hand: hand };
    }
    function leg(sd) {
      var hp = new T.Group(); hp.position.set(sd * 0.085, -0.02, 0); hips.add(hp);
      M(new T.SphereGeometry(0.03, 8, 6), boneDark, 0, 0, 0, hp);
      longBone(0.42, 0.022, hp, 0);                                                          // femur
      var kn = new T.Group(); kn.position.y = -0.42; hp.add(kn);
      M(new T.SphereGeometry(0.022, 8, 6), bone, 0, 0.005, 0.025, kn);                        // kneecap
      M(new T.CylinderGeometry(0.016, 0.02, 0.4, 7), bone, 0, -0.2, 0, kn);                   // tibia
      M(new T.CylinderGeometry(0.007, 0.008, 0.38, 5), boneDark, sd * 0.025, -0.2, -0.01, kn); // fibula
      var ft = new T.Group(); ft.position.y = -0.41; kn.add(ft);
      if (o.boots !== false) {
        var boot = new T.MeshStandardMaterial({ map: clothTex('#3a2414'), color: 0xffffff, roughness: 0.75 });
        M(new T.CylinderGeometry(0.045, 0.05, 0.14, 10), boot, 0, 0.03, 0, ft);
        var sole = M(new T.BoxGeometry(0.08, 0.05, 0.2), boot, 0, -0.04, 0.045, ft);
      } else {
        for (var m = 0; m < 4; m++) M(new T.CylinderGeometry(0.005, 0.006, 0.1, 4), bone, (m - 1.5) * 0.013, -0.04, 0.05, ft).rotation.x = Math.PI / 2;
      }
      return { root: hp, joint: kn, foot: ft };
    }
    var lA = arm(-1), rA = arm(1), lL = leg(-1), rL = leg(1);
    // clothing: tattered duster/vest panels, bandana, belt
    if (o.coat !== false) {
      var cloth = new T.MeshStandardMaterial({ map: clothTex(o.coatColor || '#6b4a2f'), color: 0xffffff, roughness: 0.95, side: T.DoubleSide, transparent: true, alphaTest: 0.4 });
      [-1, 1].forEach(function (sd) {
        var panel = new T.Mesh(new T.PlaneGeometry(0.13, o.longCoat ? 0.95 : 0.46, 1, 4), cloth);
        var pp = panel.geometry.attributes.position; for (var q = 0; q < pp.count; q++) pp.setZ(q, -Math.abs(pp.getX(q)) * 0.4);
        panel.position.set(sd * 0.1, o.longCoat ? 0.08 : 0.3, 0.1); panel.rotation.y = sd * 0.35; panel.castShadow = true; torso.add(panel);
        panel.userData.flap = sd;
      });
      var back = new T.Mesh(new T.PlaneGeometry(0.3, o.longCoat ? 1.0 : 0.5, 1, 4), cloth); back.position.set(0, o.longCoat ? 0.06 : 0.3, -0.1); back.rotation.y = Math.PI; torso.add(back);
      var collar = new T.Mesh(new T.TorusGeometry(0.1, 0.02, 5, 14, Math.PI * 1.4), cloth); collar.position.set(0, 0.52, 0); collar.rotation.x = Math.PI / 2 - 0.2; collar.rotation.z = Math.PI * 0.8; torso.add(collar);
    }
    if (o.bandana) { var bd = new T.Mesh(new T.ConeGeometry(0.06, 0.08, 3), new T.MeshStandardMaterial({ map: clothTex(o.bandana), color: 0xffffff, roughness: 1, side: T.DoubleSide })); bd.position.set(0, 0.49, 0.07); bd.rotation.x = Math.PI; torso.add(bd); }
    var belt = new T.Mesh(new T.TorusGeometry(0.105, 0.014, 5, 20), new T.MeshStandardMaterial({ color: 0x2a1a0e, roughness: 0.8 })); belt.rotation.x = Math.PI / 2; belt.position.y = 0.05; hips.add(belt);
    M(new T.BoxGeometry(0.04, 0.03, 0.01), new T.MeshStandardMaterial({ color: 0xc9a14a, metalness: 0.9, roughness: 0.3 }), 0, 0.05, 0.107, hips);
    if (o.apron) { var ap = new T.Mesh(new T.PlaneGeometry(0.2, 0.36), new T.MeshStandardMaterial({ map: clothTex(o.apron), color: 0xffffff, roughness: 1, side: T.DoubleSide, transparent: true, alphaTest: 0.4 })); ap.position.set(0, -0.08, 0.1); hips.add(ap); }
    var rig = { hips: hips, torso: torso, head: head, jaw: jaw,
      lArmUpper: lA.root, rArmUpper: rA.root, lArmLower: lA.joint, rArmLower: rA.joint, lHand: lA.hand, rHand: rA.hand,
      lLegUpper: lL.root, rLegUpper: rL.root, lLegLower: lL.joint, rLegLower: rL.joint, lFoot: lL.foot, rFoot: rL.foot,
      hipsY: 0.9, skeletal: true };
    return { group: g, rig: rig };
  }

  function applyEnv(root, env, intensity) {
    if (!root || !env) return root;
    root.traverse(function (m) { if (!m.isMesh || !m.material) return; (Array.isArray(m.material) ? m.material : [m.material]).forEach(function (mt) { if (mt.isMeshStandardMaterial) { mt.envMap = env; mt.envMapIntensity = intensity == null ? 1 : intensity; mt.needsUpdate = true; } }); });
    return root;
  }
  var api = {
    init: init, noise: N, rng: rng,
    tex: { sand: sand, planks: planks, woodGrain: woodGrain, corrugated: corrugated, metal: metal, rock: rock, brick: brick, setRepeat: setRepeat },
    mat: std, signTexture: signTexture, label: label, fitText: fitText,
    shovel: shovel, locomotive: locomotive, oreCar: oreCar, westernBuilding: westernBuilding,
    crystalGeometry: crystalGeometry, crystalMaterial: crystalMaterial, crystalCluster: crystalCluster,
    dripstoneGeometry: dripstoneGeometry, timberSet: timberSet, hangingLantern: hangingLantern, railSegment: railSegment, wheel: wheel,
    SandFX: SandFX, dustMotes: dustMotes, skyDome: skyDome, dotTexture: dotTexture, environment: environment, applyEnv: applyEnv, skeleton: skeleton,
    SmokeFX: SmokeFX, fire: fire, fireTick: fireTick, energySparks: energySparks, firePit: firePit, wheelbarrow: wheelbarrow, lampPost: lampPost, ghost: ghost, ghostTick: ghostTick,
  };
  w.TM3D = api;
})(window);
