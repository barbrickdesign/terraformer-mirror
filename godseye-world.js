/* ─────────────────────────────────────────────────────────────────────────────
 * 🌍 GOD'S EYE VIEW — living-world realism layer (CesiumJS)
 *
 * Builds the real world around a plot, live in every player's browser:
 *   • TREES & SHRUBS where the satellite photo shows them (grass / shrub / tree told apart by texture and
 *     tone), with the species that really grow there and their seasonal state (godseye-flora.js); the
 *     nearest are real SeedThree species models (godseye-trees.js), all sway with the live wind.
 *   • BUILDINGS from OpenStreetMap at real heights with procedural facades (siding, brick, glass, barn
 *     boards, metal) and flat or gabled roofs, casting shadows.
 *   • WEATHER live at the plot (godseye-weather.js): clouds, light, haze, rain, snow, lightning, wind.
 *   • WATER: rivers and lakes rendered with animated water.
 *   • TRAFFIC: cars driving the real road network (right-hand traffic, real road shapes and slopes).
 *   • SKY: the real sun position for the plot (time-of-day slider), soft shadows, haze and clouds.
 * Data: © OpenStreetMap contributors (ODbL) via game-api /geo/osm · imagery Esri World Imagery.
 * ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';
  var C = w.Cesium;
  var M_PER_DEG = 111320;

  function rand(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; }
  function hash(str) { var h = 2166136261 >>> 0; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function inRing(x, y, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi)) inside = !inside;
    }
    return inside;
  }
  function flat(ring) { var a = []; for (var i = 0; i < ring.length; i++) a.push(ring[i][0], ring[i][1]); return a; }

  /* ── wind: a vertex shader for PerInstanceColorAppearance that bends each plant from its base.
   *    Strength, direction and gust rhythm come from the live weather at the plot (calm → barely moving, a gale → bending). ── */
  function windVS(wx) {
    var ms = wx ? Math.max(0, wx.wind || 0) : 3, gust = wx ? Math.max(ms, wx.gust || ms) : 5;
    var to = ((wx ? wx.windFrom : 270) + 180) * Math.PI / 180;            // the direction the wind blows TOWARD
    var amp = Math.min(3.2, 0.22 + ms * 0.13 + (gust - ms) * 0.05), lean = Math.min(1.2, ms * 0.045), fq = 1.0 + Math.min(1.2, ms * 0.06);
    var f = function (v) { return v.toFixed(4); };
    return [
      'in vec3 position3DHigh;', 'in vec3 position3DLow;', 'in vec3 normal;', 'in vec4 color;', 'in float batchId;',
      'out vec3 v_positionEC;', 'out vec3 v_normalEC;', 'out vec4 v_color;', 'out vec3 v_lp;',
      'void main() {',
      '  vec4 p = czm_computePosition();',
      '  v_lp = position3DLow;   // precise local metres (mod 65.5 km): a stable coordinate for leaf / bark texture',
      '  vec4 sway = czm_batchTable_sway(batchId);   // per-plant: base (ECEF) + height, from the batch table',
      '  vec3 world = position3DHigh + position3DLow;',
      '  vec3 up = normalize(sway.xyz);',
      '  float hgt = max(sway.w, 1.0);',
      '  float k = clamp(dot(world - sway.xyz, up) / hgt, 0.0, 1.0);',
      '  float t = czm_frameNumber / 60.0 * ' + f(fq) + ';',
      '  float ph = dot(sway.xyz, vec3(0.0131, 0.0173, 0.0117));',
      '  vec3 east = normalize(cross(vec3(0.0, 0.0, 1.0), up));',
      '  vec3 north = cross(up, east);',
      '  vec3 dw = east * ' + f(Math.sin(to)) + ' + north * ' + f(Math.cos(to)) + ';',
      '  vec3 cw = cross(up, dw);',
      '  float gust = 0.55 + 0.45 * sin(t * 0.31 + ph * 0.07 - dot(sway.xyz, dw) * 0.002);   // gust fronts roll across the land',
      '  float s = (sin(t * 1.55 + ph) * 0.65 + sin(t * 2.7 + ph * 1.9) * 0.22) * gust;',
      '  float s2 = cos(t * 1.21 + ph * 1.3) * 0.25 * gust;',
      '  float bend = k * k * min(hgt, 30.0) * 0.028 * ' + f(amp) + ';',
      '  p.xyz += (dw * (s * 0.6 + ' + f(lean) + ' * gust + 0.12) + cw * s2) * bend;',
      '  v_positionEC = (czm_modelViewRelativeToEye * p).xyz;',
      '  v_normalEC = czm_normal * normal;',
      '  v_color = color;',
      '  gl_Position = czm_modelViewProjectionRelativeToEye * p;',
      '}'].join('\n');
  }

  /* ── sun-lit shading (real sun direction, sky ambient, night) shared by plants and roofs; WRAP > 0 = leaves let light through ── */
  function sunlitFS(wrap, leafy) {
    return [
      'in vec3 v_positionEC;', 'in vec3 v_normalEC;', 'in vec4 v_color;', leafy ? 'in vec3 v_lp;' : '',
      'float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
      'float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
      '  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),',
      '             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }',
      'void main() {',
      '  vec3 n = normalize(v_normalEC); vec3 V = normalize(-v_positionEC); if (dot(n, V) < 0.0) n = -n;',
      '  vec3 wc = (czm_inverseView * vec4(v_positionEC, 1.0)).xyz;',
      '  vec3 upEC = normalize(mat3(czm_view) * normalize(wc));',
      '  float day = smoothstep(-0.1, 0.12, dot(normalize(czm_sunDirectionEC), upEC));',
      '  vec3 L = normalize(czm_lightDirectionEC);',
      '  vec3 base = v_color.rgb; float occ = 1.0;',
      leafy ? [
      '  float dist = length(v_positionEC), fine = 1.0 - smoothstep(250.0, 900.0, dist);',
      '  float n1 = vn(v_lp * 1.7), n2 = vn(v_lp * 0.45 + 7.3), n3 = vn(v_lp * 5.0 + 3.1);',
      '  float clump = mix(0.5, n1 * 0.65 + n3 * 0.35, fine);           // leaf clusters with gaps of shadow between them',
      '  occ = 0.62 + 0.55 * clump;',
      '  base *= vec3(1.0 + 0.16 * (n2 - 0.5), 1.0 - 0.06 * (n2 - 0.5), 1.0 - 0.1 * (n2 - 0.5));   // natural colour drift across a crown',
      '  n = normalize(n + (vec3(n1, n3, n2) - 0.5) * 0.9 * fine);       // ruffled foliage normals catch the light unevenly',
      ].join('\n') : '',
      '  float dif = max((dot(n, L) + ' + wrap.toFixed(2) + ') / ' + (1 + wrap).toFixed(2) + ', 0.0);   // sun by day, moon by night (scene light)',
      '  float hemi = 0.5 + 0.5 * dot(n, upEC);',
      '  vec3 sky = mix(vec3(0.07, 0.09, 0.14), vec3(0.56, 0.6, 0.66), day);   // night: starlight & sky glow',
      '  vec3 lc = czm_lightColorHdr * 0.5; float sunI = clamp(length(czm_lightColorHdr) / 3.464, 0.0, 1.0);   // overcast: less sun, more soft skylight',
      '  out_FragColor = vec4(base * (sky * (0.62 + 0.4 * (1.0 - sunI)) * (0.62 + 0.38 * hemi) + lc * dif * 0.85) * occ, v_color.a);',
      '}'].join('\n');
  }

  /* ── building facades: procedural, in real metres on every wall (floors ≈ 2.8–3.6 m, windows, doors, materials) ──
   *   style 0 lap-siding house · 1 brick commercial with storefronts · 2 glass curtain wall · 3 barn boards · 4 corrugated metal
   *   facade = (wall length scale, wall height, style + seed, metres of wall below ground) · wcol = wall colour */
  var FACADE_VS = [
    'in vec3 position3DHigh;', 'in vec3 position3DLow;', 'in vec3 normal;', 'in vec2 st;', 'in float batchId;',
    'out vec3 v_positionEC;', 'out vec3 v_normalEC;', 'out vec2 v_m;', 'out vec4 v_f;', 'out vec3 v_col;', 'out float v_sun;', 'out vec3 v_upEC;',
    'void main() {',
    '  vec4 p = czm_computePosition();',
    '  vec4 f = czm_batchTable_facade(batchId);',
    '  v_f = f; v_col = czm_batchTable_wcol(batchId).rgb;',
    '  float tt = ST_T;',
    '  v_m = vec2(st.s * f.x, tt * f.y - f.w);',
    '  vec3 world = normalize(position3DHigh + position3DLow);',
    '  v_sun = dot(normalize(czm_sunDirectionWC), world);',
    '  v_upEC = mat3(czm_view) * world;',
    '  v_positionEC = (czm_modelViewRelativeToEye * p).xyz;',
    '  v_normalEC = czm_normal * normal;',
    '  gl_Position = czm_modelViewProjectionRelativeToEye * p;',
    '}'].join('\n');
  var FACADE_FS = [
    'in vec3 v_positionEC;', 'in vec3 v_normalEC;', 'in vec2 v_m;', 'in vec4 v_f;', 'in vec3 v_col;', 'in float v_sun;', 'in vec3 v_upEC;',
    'float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float box(vec2 p, vec2 a, vec2 b) { vec2 w = fwidth(p) * 0.75 + 1e-4; vec2 s = smoothstep(a - w, a + w, p) * (1.0 - smoothstep(b - w, b + w, p)); return s.x * s.y; }',
    'void main() {',
    '  vec3 n = normalize(v_normalEC); vec3 V = normalize(-v_positionEC); if (dot(n, V) < 0.0) n = -n;',
    '  float style = floor(v_f.z + 0.001), seed = fract(v_f.z) * 97.0;',
    '  float x = v_m.x, y = v_m.y, H = v_f.y - v_f.w;',
    '  vec3 col = v_col; float glass = 0.0; float cell = 3.2;',
    '  float fade = clamp(1.0 - length(v_positionEC) / 1500.0, 0.0, 1.0);',
    '  if (style < 0.5) {                                        // house: lap siding, trimmed windows, foundation',
    '    float lap = smoothstep(0.0, 0.04, fract(y / 0.2)); col *= mix(1.0, 0.9 + 0.1 * lap, fade);',
    '    vec2 c = vec2(x / 3.4, (y - 0.2) / 2.8); vec2 id = floor(c), f = fract(c);',
    '    float has = step(0.3, hh(id + seed)) * step(0.6, y) * step(y, H - 0.4);',
    '    col = mix(col, vec3(0.93, 0.92, 0.88), box(f, vec2(0.27, 0.26), vec2(0.73, 0.8)) * has);',
    '    glass = box(f, vec2(0.31, 0.31), vec2(0.69, 0.76)) * has; cell = 3.4;',
    '    col = mix(col, vec3(0.55, 0.54, 0.52), 1.0 - smoothstep(0.35, 0.4, y));',
    '  } else if (style < 1.5) {                                 // brick commercial: storefront, upper windows, parapet',
    '    float row = floor(y / 0.075); float bx = (x + mod(row, 2.0) * 0.11) / 0.22;',
    '    float brick = hh(vec2(floor(bx), row) + seed);',
    '    float mortar = max(1.0 - smoothstep(0.0, 0.14, fract(y / 0.075)), 1.0 - smoothstep(0.0, 0.07, fract(bx)));',
    '    col *= mix(1.0, (0.86 + 0.22 * brick) * (1.0 - 0.22 * mortar), fade * fade);',
    '    if (y < 3.9) { float fx = fract(x / 5.0); glass = box(vec2(fx, y), vec2(0.07, 0.35), vec2(0.93, 3.05));',
    '      col = mix(col, vec3(0.16, 0.17, 0.19), box(vec2(fx, y), vec2(0.0, 3.2), vec2(1.0, 3.75))); cell = 5.0; }',
    '    else { vec2 f = fract(vec2(x / 3.2, (y - 3.9) / 3.5)); float up = step(y, H - 1.0);',
    '      glass = box(f, vec2(0.28, 0.25), vec2(0.72, 0.78)) * up; col = mix(col, vec3(0.8, 0.77, 0.7), box(f, vec2(0.25, 0.19), vec2(0.75, 0.25)) * up); }',
    '    col = mix(col, vec3(0.74, 0.71, 0.65), step(H - 0.35, y));',
    '  } else if (style < 2.5) {                                 // glass curtain wall: mullions + spandrel bands',
    '    vec2 f = fract(vec2(x / 1.5, y / 3.6));',
    '    float mull = 1.0 - box(f, vec2(0.035, 0.025), vec2(0.965, 0.975)); float span = box(f, vec2(-1.0, -1.0), vec2(2.0, 0.22));',
    '    glass = (1.0 - mull) * (1.0 - span); col = mix(v_col * 0.45, vec3(0.6, 0.62, 0.64), mull); cell = 1.5;',
    '  } else if (style < 3.5) {                                 // barn: vertical boards, big doors with white X-brace trim',
    '    float b = fract(x / 0.3); col *= mix(1.0, (0.86 + 0.14 * smoothstep(0.0, 0.08, b)) * (0.88 + 0.24 * hh(vec2(floor(x / 0.3), seed))), fade);',
    '    float dh = min(4.2, H - 0.6), dx = mod(x + seed, 18.0);',
    '    float door = box(vec2(dx, y), vec2(6.0, 0.0), vec2(9.8, dh));',
    '    float inner = box(vec2(dx, y), vec2(6.15, 0.15), vec2(9.65, dh - 0.15));',
    '    float d1 = 1.0 - smoothstep(0.03, 0.07, abs((dx - 6.0) / 3.8 - y / dh)), d2 = 1.0 - smoothstep(0.03, 0.07, abs((9.8 - dx) / 3.8 - y / dh));',
    '    col = mix(col, col * 0.78, door); col = mix(col, vec3(0.93, 0.91, 0.86), max(door - inner, inner * max(d1, d2)));',
    '  } else {                                                  // industrial: corrugated metal, roll-up doors, clerestory strip windows',
    '    col *= mix(1.0, 0.84 + 0.16 * abs(sin(x * 15.7)), fade);',
    '    float dx = mod(x + seed, 16.0); float door = box(vec2(dx, y), vec2(4.0, 0.0), vec2(8.2, min(4.8, H - 1.0)));',
    '    col = mix(col, v_col * 0.8 * (0.93 + 0.07 * step(0.5, fract(y / 0.22))), door);',
    '    if (H > 6.5) glass = box(vec2(fract(x / 3.0), y), vec2(0.08, H - 2.0), vec2(0.92, H - 1.15)); cell = 3.0;',
    '  }',
    '  // lighting: real sun, sky ambient, night',
    '  vec3 up = normalize(v_upEC);',
    '  float day = smoothstep(-0.1, 0.12, v_sun), night = 1.0 - smoothstep(-0.14, 0.04, v_sun);',
    '  vec3 L = normalize(czm_lightDirectionEC); vec3 lc = czm_lightColorHdr * 0.5;',
    '  float dif = max(dot(n, L), 0.0);',
    '  vec3 sky = mix(vec3(0.075, 0.095, 0.15), vec3(0.56, 0.6, 0.66), day); float sunI = clamp(length(czm_lightColorHdr) / 3.464, 0.0, 1.0);',
    '  float ao = 0.78 + 0.22 * smoothstep(0.0, 2.5, y);',
    '  vec3 wall = col * (sky * (0.72 + 0.3 * (1.0 - sunI)) + lc * dif * 0.8) * ao;',
    '  float fr = pow(1.0 - max(dot(n, V), 0.0), 3.0);',
    '  vec3 R = reflect(-V, n); float skyR = clamp(dot(R, up) * 0.5 + 0.5, 0.0, 1.0);',
    '  vec3 refl = mix(vec3(0.16, 0.15, 0.13), sky * vec3(0.95, 1.0, 1.08), skyR);',
    '  vec3 gcol = mix(vec3(0.05, 0.065, 0.08), refl, 0.38 + 0.55 * fr) + lc * pow(max(dot(R, L), 0.0), 80.0) * day * 0.9;',
    '  if (style > 1.5 && style < 2.5) gcol = mix(gcol, v_col * sky * 0.7, 0.3);',
    '  float on = step(0.52, hh(floor(vec2(x / cell, y / 3.1)) + seed * 1.37));',
    '  gcol += vec3(1.0, 0.8, 0.5) * on * night * 0.8;',
    '  out_FragColor = vec4(mix(wall, gcol, glass), 1.0);',
    '}'].join('\n');
  var _stFlip = null;
  /** Cesium WallGeometry texture coordinates: is t = 0 at the bottom, and is s normalised (0–1 around the wall)? */
  function wallST() {
    if (_stFlip) return _stFlip;
    var g = C.WallGeometry.createGeometry(new C.WallGeometry({ positions: C.Cartesian3.fromDegreesArray([0, 0, 0.001, 0]), minimumHeights: [0, 0], maximumHeights: [10, 10], vertexFormat: C.VertexFormat.POSITION_NORMAL_AND_ST }));
    var pos = g.attributes.position.values, st = g.attributes.st.values, topT = 0, maxS = 0, hi = -1;
    for (var i = 0; i < st.length / 2; i++) {
      var m = Math.hypot(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); if (m > hi) { hi = m; topT = st[i * 2 + 1]; }
      maxS = Math.max(maxS, st[i * 2]);
    }
    _stFlip = { flip: topT < 0.5, normalised: maxS <= 1.0001 };
    return _stFlip;
  }



  /* ── OpenStreetMap vector tiles (OpenFreeMap, OpenMapTiles schema; free, keyless, CORS) + a tiny MVT decoder ── */
  var OFM_TILEJSON = 'https://tiles.openfreemap.org/planet', _ofmTiles = null;
  function ofmTemplate() {
    if (_ofmTiles) return _ofmTiles;
    _ofmTiles = fetch(OFM_TILEJSON).then(function (r) { return r.json(); }).then(function (j) { return j.tiles[0]; });
    return _ofmTiles;
  }
  function Pbf(buf) { this.b = buf; this.p = 0; this.len = buf.length; }
  Pbf.prototype.varint = function () { var b = this.b, val = 0, shift = 0, x; do { x = b[this.p++]; if (shift < 28) val |= (x & 0x7f) << shift; else val += (x & 0x7f) * Math.pow(2, shift); shift += 7; } while (x >= 0x80); return val >>> 0 === val ? val : val; };
  Pbf.prototype.skip = function (t) { if (t === 0) this.varint(); else if (t === 1) this.p += 8; else if (t === 2) { var l = this.varint(); this.p += l; } else if (t === 5) this.p += 4; };
  Pbf.prototype.str = function (end) { var s = '', b = this.b; while (this.p < end) s += String.fromCharCode(b[this.p++]); try { return decodeURIComponent(escape(s)); } catch (_) { return s; } };
  function readValue(pb, end) {
    var v = null, dv = new DataView(pb.b.buffer, pb.b.byteOffset);
    while (pb.p < end) { var tag = pb.varint(), f = tag >> 3, t = tag & 7;
      if (f === 1) { var l = pb.varint(); v = pb.str(pb.p + l); }
      else if (f === 2) { v = dv.getFloat32(pb.p, true); pb.p += 4; }
      else if (f === 3) { v = dv.getFloat64(pb.p, true); pb.p += 8; }
      else if (f === 4 || f === 5) v = pb.varint();
      else if (f === 6) { var z = pb.varint(); v = (z >>> 1) ^ -(z & 1); }
      else if (f === 7) v = !!pb.varint();
      else pb.skip(t); }
    return v;
  }
  /** Decode one MVT tile → { layerName: [{ type, tags, geom: [[ [x,y],… ],…], ext }] } (only the wanted layers). */
  function decodeMVT(buf, want) {
    var pb = new Pbf(buf), out = {};
    while (pb.p < pb.len) {
      var tag = pb.varint(), f = tag >> 3, t = tag & 7;
      if (f !== 3 || t !== 2) { pb.skip(t); continue; }
      var lend = pb.varint() + pb.p, name = '', keys = [], vals = [], feats = [], ext = 4096;
      while (pb.p < lend) {
        var lt = pb.varint(), lf = lt >> 3, ltt = lt & 7;
        if (lf === 1) { var nl = pb.varint(); name = pb.str(pb.p + nl); }
        else if (lf === 2) { var fl = pb.varint(); feats.push([pb.p, pb.p + fl]); pb.p += fl; }
        else if (lf === 3) { var kl = pb.varint(); keys.push(pb.str(pb.p + kl)); }
        else if (lf === 4) { var vl = pb.varint(); vals.push(readValue(pb, pb.p + vl)); }
        else if (lf === 5) ext = pb.varint();
        else pb.skip(ltt);
      }
      if (want.indexOf(name) < 0) continue;
      var arr = out[name] = [];
      for (var i = 0; i < feats.length; i++) {
        pb.p = feats[i][0]; var fend = feats[i][1], tags = {}, type = 0, geomCmds = null;
        while (pb.p < fend) {
          var ft = pb.varint(), ff = ft >> 3, ftt = ft & 7;
          if (ff === 2) { var te = pb.varint() + pb.p; while (pb.p < te) { var k = pb.varint(), vv = pb.varint(); tags[keys[k]] = vals[vv]; } }
          else if (ff === 3) type = pb.varint();
          else if (ff === 4) { var ge = pb.varint() + pb.p; geomCmds = []; while (pb.p < ge) geomCmds.push(pb.varint()); }
          else pb.skip(ftt);
        }
        if (!geomCmds) continue;
        var lines = [], cur = null, x = 0, y = 0, j = 0;
        while (j < geomCmds.length) {
          var ci = geomCmds[j++], cmd = ci & 7, cnt = ci >> 3;
          if (cmd === 1 || cmd === 2) for (var c = 0; c < cnt; c++) { var dx = geomCmds[j++], dy = geomCmds[j++]; x += (dx >>> 1) ^ -(dx & 1); y += (dy >>> 1) ^ -(dy & 1); if (cmd === 1) { cur = []; lines.push(cur); } cur.push([x, y]); }
          else if (cmd === 7 && cur && cur.length) cur.push([cur[0][0], cur[0][1]]);
        }
        arr.push({ type: type, tags: tags, geom: lines, ext: ext });
      }
    }
    return out;
  }
  function tileXY(lng, lat, z) { var n = Math.pow(2, z), x = (lng + 180) / 360 * n, r = lat * Math.PI / 180, y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; return [x, y]; }
  function tileToLL(tx, ty, z, px, py, ext) { var n = Math.pow(2, z), x = tx + px / ext, y = ty + py / ext; return [x / n * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI]; }
  function ringArea(r) { var a = 0; for (var i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a; }

  function GodsEyeWorld(viewer, opts) {
    this.v = viewer; this.s = viewer.scene; this.o = opts; this.parts = []; this.cars = []; this.on = true;
    this.lat = opts.center.lat; this.lng = opts.center.lng; this.mobile = opts.mobile;
    this.R = opts.radius || (this.mobile ? 320 : 480);       // metres around the plot that get the full treatment
    this.mLng = M_PER_DEG * Math.cos(this.lat * Math.PI / 180);
  }
  var P = GodsEyeWorld.prototype;
  P.status = function (t) { if (this.o.status) this.o.status(t); };
  P.dist = function (lng, lat) { var dx = (lng - this.lng) * this.mLng, dy = (lat - this.lat) * M_PER_DEG; return Math.sqrt(dx * dx + dy * dy); };
  P.tp = function () { return this.s.terrainProvider; };
  P.heights = function (pts) {   // [[lng,lat],…] → ground heights (m)
    var cartos = pts.map(function (p) { return C.Cartographic.fromDegrees(p[0], p[1]); }), tp = this.tp();
    if (!tp || tp instanceof C.EllipsoidTerrainProvider || !cartos.length) return Promise.resolve(pts.map(function () { return 0; }));
    return C.sampleTerrainMostDetailed(tp, cartos).then(function (r) { return r.map(function (c) { return c.height || 0; }); }).catch(function () { return pts.map(function () { return 0; }); });
  };
  P.add = function (prim, ground) { (ground ? this.s.groundPrimitives : this.s.primitives).add(prim); this.parts.push({ prim: prim, ground: ground }); return prim; };
  P.setVisible = function (on) {
    this.on = on;
    this.parts.forEach(function (p) { p.prim.show = on; });
    (this.entities || []).forEach(function (e) { e.show = on; });
    this.cars.forEach(function (c) { c.prim.show = on; });
  };

  /* ── sky & light ── */
  P.sky = function () {
    var v = this.v, s = this.s;
    s.globe.enableLighting = true;
    // Cesium normally switches day/night shading off near the ground (everything looks lit up close);
    // keep it on at every distance so the land itself goes dark at night like the buildings do
    s.globe.lightingFadeOutDistance = 0.0; s.globe.lightingFadeInDistance = 1.0;
    if ('nightFadeOutDistance' in s.globe) { s.globe.nightFadeOutDistance = 0.0; s.globe.nightFadeInDistance = 1.0; }
    s.globe.dynamicAtmosphereLighting = true; s.globe.dynamicAtmosphereLightingFromSun = true;
    if (s.atmosphere && C.DynamicAtmosphereLightingType) s.atmosphere.dynamicLighting = C.DynamicAtmosphereLightingType.SUNLIGHT;
    s.fog.enabled = true; s.fog.density = 0.00018; s.fog.minimumBrightness = 0.04;
    if (!this.mobile) {
      v.shadows = true; v.terrainShadows = C.ShadowMode.RECEIVE_ONLY;
      s.shadowMap.softShadows = true; s.shadowMap.size = 2048; s.shadowMap.darkness = 0.42; s.shadowMap.maximumDistance = 700; s.shadowMap.fadingEnabled = true;
    }
    if (this.o.hour != null) this.setSolarHour(this.o.hour); else this.liveSun();   // the real time at the plot by default
    this.nightLight();
    // clouds over the claim — as many, as low and as grey as the live cloud cover says, drifting with the wind
    try {
      var wx = this.wx, cov = wx ? wx.cloud : 0.3, wetSky = wx && (wx.rain > 0.05 || wx.snow > 0.02);
      var cc = new C.CloudCollection({ noiseDetail: 16.0 }), r = rand(hash('clouds' + this.lat + this.lng)), base = this.o.groundH || 0;
      var N = Math.round((this.mobile ? 12 : 26) * Math.min(1.25, 0.08 + cov * 1.15)), lowB = wx && wx.fog ? 120 : wetSky ? 650 : 1200 + (1 - cov) * 600;
      var grey = Math.max(0.45, 1.0 - cov * 0.4 - (wetSky ? 0.18 : 0));
      for (var i = 0; i < N; i++) {
        var a = r() * Math.PI * 2, d = 400 + r() * (cov > 0.7 ? 2600 : 3400), big = 1 + cov * 0.9;
        cc.add({ position: C.Cartesian3.fromDegrees(this.lng + Math.cos(a) * d / this.mLng, this.lat + Math.sin(a) * d / M_PER_DEG, base + lowB + r() * (700 + 500 * (1 - cov))),
          scale: new C.Cartesian2((380 + r() * 700) * big, (160 + r() * 220) * (0.8 + cov * 0.6)), maximumSize: new C.Cartesian3(50 + r() * 20, 14 + r() * 6 + cov * 4, 12 + r() * 5),
          slice: 0.32 + r() * 0.14 + cov * 0.12, brightness: grey * (0.9 + r() * 0.1), color: wetSky ? new C.Color(0.86, 0.88, 0.92, 1) : C.Color.WHITE });
      }
      if (N) this.add(cc);
      var to = ((wx ? wx.windFrom : 270) + 180) * Math.PI / 180, aloft = Math.max(1.5, (wx ? wx.wind : 3) * 2.2), self = this, last = performance.now();
      var dLng = Math.sin(to) * aloft / this.mLng * Math.PI / 180, dLat = Math.cos(to) * aloft / M_PER_DEG * Math.PI / 180;
      s.preRender.addEventListener(function () {
        var now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
        for (var k = 0; k < cc.length; k++) { var cl = cc.get(k), p = C.Cartographic.fromCartesian(cl.position); p.longitude += dLng * dt; p.latitude += dLat * dt;
          // recycle clouds that drift too far: they re-enter upwind
          var ex = (p.longitude * 180 / Math.PI - self.lng) * self.mLng, ny = (p.latitude * 180 / Math.PI - self.lat) * M_PER_DEG;
          if (ex * ex + ny * ny > 4200 * 4200) { p.longitude -= dLng / aloft * 8000; p.latitude -= dLat / aloft * 8000; }
          cl.position = C.Cartographic.toCartesian(p); }
      });
    } catch (e) { console.warn('[GEV] clouds unavailable', e); }
  };
  /** Local solar time at the plot (0–24). */
  P.setSolarHour = function (h) {
    var now = new Date(), utcH = h - this.lng / 15;
    var t = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + utcH * 3600e3;
    this.v.clock.currentTime = C.JulianDate.fromDate(new Date(t)); this.v.clock.shouldAnimate = false; this.hour = h;
  };
  /** Sun height above the plot's horizon right now (sin of elevation, −1…1). */
  P.sunUp = function () {
    var t = this.v.clock.currentTime, sun = C.Simon1994PlanetaryPositions.computeSunPositionInEarthInertialFrame(t, new C.Cartesian3());
    var m = C.Transforms.computeIcrfToFixedMatrix(t) || C.Transforms.computeTemeToPseudoFixedMatrix(t);
    C.Matrix3.multiplyByVector(m, sun, sun); C.Cartesian3.normalize(sun, sun);
    var up = C.Cartesian3.normalize(C.Cartesian3.fromDegrees(this.lng, this.lat), new C.Cartesian3());
    return C.Cartesian3.dot(sun, up);
  };
  /** Dim the scene light (and the sky light on 3D models) as the sun goes down: dusk, then moonlit night. */
  /** Moon above the plot: { up: sin(elevation), dirWC: unit vector to the moon, lit: illuminated fraction 0…1 }. */
  P.moonSky = function () {
    var t = this.v.clock.currentTime, m = C.Transforms.computeIcrfToFixedMatrix(t) || C.Transforms.computeTemeToPseudoFixedMatrix(t);
    var moon = C.Simon1994PlanetaryPositions.computeMoonPositionInEarthInertialFrame(t, new C.Cartesian3());
    var sun = C.Simon1994PlanetaryPositions.computeSunPositionInEarthInertialFrame(t, new C.Cartesian3());
    C.Matrix3.multiplyByVector(m, moon, moon); C.Matrix3.multiplyByVector(m, sun, sun);
    var site = C.Cartesian3.fromDegrees(this.lng, this.lat), dir = C.Cartesian3.normalize(C.Cartesian3.subtract(moon, site, new C.Cartesian3()), new C.Cartesian3());
    var up = C.Cartesian3.normalize(site, new C.Cartesian3());
    var elong = Math.acos(Math.max(-1, Math.min(1, C.Cartesian3.dot(C.Cartesian3.normalize(sun, sun), C.Cartesian3.normalize(moon, new C.Cartesian3())))));
    return { up: C.Cartesian3.dot(dir, up), dirWC: dir, lit: (1 - Math.cos(elong)) / 2 };
  };
  /**
   * Day → dusk → night. By day the sun lights everything (Cesium's globe lighting). Once the sun is ~6° below the
   * horizon the scene switches to MOONLIGHT: a cool directional light from the real moon (its real phase and height),
   * plus faint sky glow, so the land, buildings and trees stay readable — darker on a new moon, silvery at full moon.
   */
  P.nightLight = function () {
    var self = this, s = this.s, last = 0, st = { e: 1, moon: null, day: 1 };
    var moonLight = new C.DirectionalLight({ direction: new C.Cartesian3(0, 0, -1), color: new C.Color(0.72, 0.8, 1.0, 1), intensity: 0.3 });
    s.preRender.addEventListener(function () {
      var now = performance.now();
      if (now - last > 250) {                      // the sky moves slowly: recompute a few times a second
        last = now;
        st.e = self.sunUp(); st.day = Math.max(0, Math.min(1, (st.e + 0.06) / 0.2));   // 0 = night … 1 = sun 8° up
        try { st.moon = self.moonSky(); } catch (_) { st.moon = null; }
        var mo = st.moon, moonUp = mo ? Math.max(0, Math.min(1, mo.up / 0.25)) : 0;
        st.moonLevel = mo && mo.up > 0 ? moonUp * (0.3 + 0.7 * mo.lit) : 0;          // 0 (no moon) … 1 (full moon high up)
        st.night = 1 - Math.max(0, Math.min(1, (st.e + 0.105) / 0.08));              // fades in from sun −1.5° to −6°
        self.dayF = 0.06 + 0.94 * st.day; self.night = st.night; self.moonLevel = st.moonLevel;
        // the ground: Cesium's globe lighting by day; a moonlit look at night (it would otherwise go pitch black)
        var g = s.globe, img = self.v.imageryLayers && self.v.imageryLayers.get(0), base = self._imgBase || { brightness: 1, saturation: 1, contrast: 1 };
        if (st.night > 0.5) {
          g.enableLighting = false; g.showGroundAtmosphere = false;
          if (img) { img.brightness = base.brightness * (0.2 + 0.3 * st.moonLevel); img.saturation = 0.35 + 0.15 * st.moonLevel; img.contrast = 1.08; img.gamma = 1.12; }
        } else {
          g.enableLighting = true; g.showGroundAtmosphere = true;
          if (img) { img.brightness = base.brightness; img.saturation = base.saturation; img.contrast = base.contrast; img.gamma = 1.0; }
        }
        // 3D models: their sky light (image-based lighting) fades with the day; changing it rebuilds shaders, so only on real change
        var ibl = Math.max(st.day, 0.12 + 0.18 * st.moonLevel);
        if (self._iblDay == null || Math.abs(self._iblDay - ibl) > 0.06 || ((self.models || []).length !== self._iblN)) {
          self._iblDay = ibl; self._iblN = (self.models || []).length;
          (self.models || []).forEach(function (m) { if (m.imageBasedLighting) m.imageBasedLighting.imageBasedLightingFactor = new C.Cartesian2(ibl, ibl * 0.8); });
        }
      }
      if (self._flash) return;                     // a lightning flash owns the light for a moment
      if (st.night > 0.5 && st.moon) {
        if (!(s.light instanceof C.DirectionalLight) || s.light !== moonLight) { if (s.light instanceof C.SunLight) self._sun = s.light; s.light = moonLight; }
        C.Cartesian3.negate(st.moon.dirWC, moonLight.direction);
        if (st.moon.up < 0) moonLight.direction = C.Cartesian3.negate(C.Cartesian3.normalize(C.Cartesian3.fromDegrees(self.lng, self.lat), new C.Cartesian3()), new C.Cartesian3());   // moon down: faint light from the sky
        moonLight.intensity = 0.16 + 0.5 * st.moonLevel;
      } else {
        if (!(s.light instanceof C.SunLight)) s.light = self._sun || new C.SunLight();
        s.light.intensity = (self._baseLight || 2.0) * self.dayF;
      }
    });
  };
  P.liveSun = function () { this.v.clock.currentTime = C.JulianDate.now(); this.v.clock.multiplier = 1; this.v.clock.shouldAnimate = true; };

  /* ── load everything ── */
  P.build = function () {
    var self = this;
    this.status('Reading the live weather & mapping the real world around the plot…');
    var wxP = w.GEVWeather ? w.GEVWeather.fetch(this.lat, this.lng) : Promise.resolve(null);
    var osm = this.vectorScene().catch(function (e) { console.warn('[GEV] vector tiles unavailable, trying the game server', e);
      return self.o.api('/geo/osm?lat=' + self.lat.toFixed(5) + '&lng=' + self.lng.toFixed(5)).then(function (d) { return d && d.ok ? d.scene : null; }).catch(function () { return null; }); });
    return wxP.then(function (wx) {
      self.wx = wx; self.sky();
      if (wx) { try { w.GEVWeather.apply(self, wx); } catch (e) { console.warn('[GEV] weather effects', e); } }
      if (self.o.weather) self.o.weather(wx);
      return osm;
    }).then(function (sc) {
      self.scene = sc || { b: [], f: [], t: [], w: [], r: [], h: [] };
      var jobs = [self.buildings(), self.water(), self.bridges(), self.trees(), self.traffic()];
      return Promise.all(jobs.map(function (j) { return j.catch(function (e) { console.warn('[GEV]', e); }); }));
    }).then(function () {
      var st = self.stats || {};
      self.status([st.trees ? st.trees.toLocaleString() + ' trees' : '', st.shrubs ? st.shrubs.toLocaleString() + ' shrubs' : '', st.buildings ? st.buildings + ' buildings' : '', st.cars ? st.cars + ' vehicles' : '', st.water ? 'live water' : ''].filter(Boolean).join(' · ') || '');
      return st;
    });
  };

  /** OSM buildings / roads / water / woods around the plot from OpenFreeMap z14 vector tiles. */
  P.vectorScene = function () {
    var self = this, z = 14, half = this.R * 1.7, dLat = half / M_PER_DEG, dLng = half / this.mLng;
    var a = tileXY(this.lng - dLng, this.lat + dLat, z), b = tileXY(this.lng + dLng, this.lat - dLat, z), tiles = [];
    for (var tx = Math.floor(a[0]); tx <= Math.floor(b[0]); tx++) for (var ty = Math.floor(a[1]); ty <= Math.floor(b[1]); ty++) tiles.push([tx, ty]);
    var want = ['building', 'transportation', 'water', 'waterway', 'landcover', 'park', 'landuse'];
    return ofmTemplate().then(function (tpl) {
      return Promise.all(tiles.map(function (t) {
        return fetch(tpl.replace('{z}', z).replace('{x}', t[0]).replace('{y}', t[1])).then(function (r) { if (!r.ok) throw new Error('tile ' + r.status); return r.arrayBuffer(); })
          .then(function (ab) { return { t: t, d: decodeMVT(new Uint8Array(ab), want) }; });
      }));
    }).then(function (res) {
      var sc = { b: [], f: [], t: [], w: [], r: [], h: [], m: [], rl: [] }, seenB = {};
      var near = function (ring) { for (var i = 0; i < ring.length; i += Math.max(1, Math.floor(ring.length / 6))) if (self.dist(ring[i][0], ring[i][1]) < half * 1.2) return true; return false; };
      res.forEach(function (tile) {
        var tx = tile.t[0], ty = tile.t[1], L = tile.d;
        var ll = function (line, ext) { return line.map(function (p) { var q = tileToLL(tx, ty, z, p[0], p[1], ext); return [Math.round(q[0] * 1e7) / 1e7, Math.round(q[1] * 1e7) / 1e7]; }); };
        (L.building || []).forEach(function (f) {
          if (f.tags.hide_3d) return;
          f.geom.forEach(function (g) { if (g.length < 4 || ringArea(g) <= 0) return; var ring = ll(g, f.ext); if (!near(ring)) return;
            var k = ring[0][0].toFixed(6) + ring[0][1].toFixed(6); if (seenB[k]) return; seenB[k] = 1;
            sc.b.push([ring, Math.max(3, Number(f.tags.render_height) || 6), 'building', f.tags.colour || '']); });
        });
        (L.water || []).forEach(function (f) { if (f.type !== 3) return; f.geom.forEach(function (g) { if (g.length >= 4 && ringArea(g) > 0) { var ring = ll(g, f.ext); if (near(ring)) sc.w.push([ring]); } }); });
        (L.waterway || []).forEach(function (f) { if (f.tags.brunnel === 'tunnel') return; f.geom.forEach(function (g) { if (g.length >= 2) { var line = ll(g, f.ext); if (near(line)) sc.r.push([line, f.tags.class === 'river' ? 25 : f.tags.class === 'canal' ? 8 : 3, f.tags.class || 'stream']); } }); });
        (L.landcover || []).forEach(function (f) { if (f.tags.class !== 'wood' || f.type !== 3) return; f.geom.forEach(function (g) { if (g.length >= 4 && ringArea(g) > 0) { var ring = ll(g, f.ext); if (near(ring)) sc.f.push([ring, f.tags.subclass === 'scrub' ? 'scrub' : null]); } }); });
        (L.transportation || []).forEach(function (f) {
          var cls = f.tags['class'], map = { motorway: 'motorway', trunk: 'trunk', primary: 'primary', secondary: 'secondary', tertiary: 'tertiary', minor: 'residential', service: 'service' };
          if (f.type !== 2 || f.tags.brunnel === 'tunnel') return;
          if (/^(rail|transit)$/.test(cls)) { f.geom.forEach(function (g) { if (g.length >= 2) { var line = ll(g, f.ext); if (near(line)) sc.rl.push([line, f.tags.brunnel === 'bridge' ? 1 : 0]); } }); return; }
          if (/^(path|track)$/.test(cls)) { f.geom.forEach(function (g) { if (g.length >= 2) { var line = ll(g, f.ext); if (near(line)) sc.rl.push([line, f.tags.brunnel === 'bridge' ? 1 : 0, 2.5]); } }); return; }
          if (!map[cls]) return;
          f.geom.forEach(function (g) { if (g.length >= 2) { var line = ll(g, f.ext); if (near(line)) sc.h.push([line, map[cls], 0, f.tags.oneway === 1 ? 1 : 0, f.tags.brunnel === 'bridge' ? 1 : 0]); } });
        });
        // places where no tree stands: sports pitches & courts, tracks, playgrounds, parking, cemeteries' paths aside
        (L.landuse || []).concat(L.park || []).forEach(function (f) {
          if (f.type !== 3 || !/^(pitch|track|playground|parking|railway|stadium|garages)$/.test(f.tags['class'] || '')) return;
          f.geom.forEach(function (g) { if (g.length >= 4 && ringArea(g) > 0) { var ring = ll(g, f.ext); if (near(ring)) sc.m.push([ring, f.tags['class']]); } });
        });
      });
      return sc;
    });
  };

  /* ── buildings: real footprints & heights, procedural facades, flat or gabled roofs ── */
  function hexRgb(h) { h = String(h || '').replace('#', ''); if (!/^[0-9a-f]{6}$/i.test(h)) return null; return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; }
  /** Minimum-area rectangle around a footprint (local metres) → centre, long axis, length, width. */
  function minRect(pts) {
    var best = null;
    for (var i = 0; i < pts.length - 1; i++) {
      var ex = pts[i + 1][0] - pts[i][0], ey = pts[i + 1][1] - pts[i][1], el = Math.hypot(ex, ey); if (el < 0.5) continue;
      var ux = ex / el, uy = ey / el, a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (var j = 0; j < pts.length; j++) { var a = pts[j][0] * ux + pts[j][1] * uy, b = -pts[j][0] * uy + pts[j][1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
      var area = (a1 - a0) * (b1 - b0);
      if (!best || area < best.area) best = { area: area, ux: ux, uy: uy, ca: (a0 + a1) / 2, cb: (b0 + b1) / 2, la: a1 - a0, lb: b1 - b0 };
    }
    if (!best) return null;
    if (best.lb > best.la) { var t = best.ux; best.ux = -best.uy; best.uy = t; var ca = best.ca; best.ca = best.cb; best.cb = -ca; t = best.la; best.la = best.lb; best.lb = t; }
    best.cx = best.ca * best.ux - best.cb * best.uy; best.cy = best.ca * best.uy + best.cb * best.ux;
    return best;
  }
  /** Gable roof (two shingled slopes + two gable-end triangles) as raw geometry in a local ENU frame. */
  function gableGeometry(rc, rise, over) {
    var A = rc.la / 2 + over, B = rc.lb / 2 + over, hb = rc.lb / 2, drop = rise * over / hb;
    var P = function (a, b, z) { return [rc.cx + rc.ux * a - rc.uy * b, rc.cy + rc.uy * a + rc.ux * b, z]; };
    var slope = [P(-A, B, -drop), P(A, B, -drop), P(A, 0, rise), P(-A, 0, rise), P(-A, -B, -drop), P(-A, 0, rise), P(A, 0, rise), P(A, -B, -drop)];
    var ends = [P(-rc.la / 2, -hb, 0), P(-rc.la / 2, hb, 0), P(-rc.la / 2, 0, rise), P(rc.la / 2, hb, 0), P(rc.la / 2, -hb, 0), P(rc.la / 2, 0, rise)];
    var mk = function (v, quads) {
      var pos = [], nrm = [], idx = [];
      var face = function (ids) {
        var p0 = v[ids[0]], p1 = v[ids[1]], p2 = v[ids[2]], ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz) || 1; if (nz < 0 && quads) { nx = -nx; ny = -ny; nz = -nz; }
        var b0 = pos.length / 3; ids.forEach(function (k) { pos.push(v[k][0], v[k][1], v[k][2]); nrm.push(nx / nl, ny / nl, nz / nl); });
        idx.push(b0, b0 + 1, b0 + 2); if (ids.length === 4) idx.push(b0, b0 + 2, b0 + 3);
      };
      if (quads) { face([0, 1, 2, 3]); face([4, 5, 6, 7]); } else { face([0, 1, 2]); face([3, 4, 5]); }
      var f64 = new Float64Array(pos);
      return new C.Geometry({ attributes: { position: new C.GeometryAttribute({ componentDatatype: C.ComponentDatatype.DOUBLE, componentsPerAttribute: 3, values: f64 }),
        normal: new C.GeometryAttribute({ componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 3, values: new Float32Array(nrm) }) },
        indices: new Uint16Array(idx), primitiveType: C.PrimitiveType.TRIANGLES, boundingSphere: C.BoundingSphere.fromVertices(Array.prototype.slice.call(f64)) });
    };
    return { roof: mk(slope, true), ends: mk(ends, false) };
  }
  var PAL = {
    siding: ['#e9e4d8', '#d8cdb5', '#c9d1d3', '#b7c2b0', '#e7dcb8', '#a99e8a', '#d9d4cc', '#8fa1ad', '#c7b39a', '#f1efe9'],
    brick: ['#9b5a43', '#8a4b3a', '#a86b4f', '#b98a68', '#7d4a3a', '#c4a27f', '#a0786a'],
    glass: ['#4d6a80', '#5b7a7e', '#6f6a5c', '#3f5568', '#61798d'],
    barn: ['#8e2f25', '#9b3a2c', '#7a5a42', '#8f8a80', '#6e5541'],
    metal: ['#b9bcbd', '#c8c0ae', '#9fa8ad', '#8c9a8f', '#d5d3cc', '#7f8d99'],
    shingle: ['#3d3b3a', '#4a4440', '#56504a', '#3a3f45', '#5b3f33', '#40483f', '#6b6a66'],
    flat: ['#9d9c98', '#b3b1aa', '#8a8780', '#cfcdc6', '#77746e', '#a8a294'],
  };
  P.buildings = function () {
    var self = this, wx = this.wx || {}, snowRoof = wx.snowDepth > 0.03;
    var list = (this.scene.b || []).filter(function (b) { var c = b[0][0]; return self.dist(c[0], c[1]) < self.R * 1.5; }).slice(0, this.mobile ? 500 : 1500);
    this.stats = this.stats || {}; this.stats.buildings = list.length;
    if (!list.length) return Promise.resolve();
    var dens = {}, dk = function (c) { return Math.floor(c[0] * self.mLng / 120) + ':' + Math.floor(c[1] * M_PER_DEG / 120); };
    list.forEach(function (b) { var k = dk(b[0][0]); dens[k] = (dens[k] || 0) + 1; });
    var pts = [], idx = [];
    list.forEach(function (b) { var ring = b[0], st = Math.max(1, Math.floor(ring.length / 12)), a0 = pts.length, cx = 0, cy = 0; for (var i = 0; i < ring.length; i += st) pts.push(ring[i]); ring.forEach(function (c) { cx += c[0]; cy += c[1]; }); pts.push([cx / ring.length, cy / ring.length]); idx.push([a0, pts.length]); });
    return this.heights(pts).then(function (hs) {
      var ST = wallST(), walls = [], flats = [], gables = [], pick = function (arr, u) { return arr[Math.floor(u * arr.length) % arr.length]; };
      list.forEach(function (b, bi) {
        try {
          var g = hs.slice(idx[bi][0], idx[bi][1]), gmin = Math.min.apply(null, g), gmax = Math.max.apply(null, g);
          var ring = b[0].filter(function (p, i, a) { return !i || Math.abs(p[0] - a[i - 1][0]) + Math.abs(p[1] - a[i - 1][1]) > 2e-7; });
          if (ring.length < 3) return;
          if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) ring.push(ring[0]);
          var c0 = ring[0], loc = ring.map(function (p) { return [(p[0] - c0[0]) * self.mLng, (p[1] - c0[1]) * M_PER_DEG]; });
          var area = 0, per = 0; for (var i = 1; i < loc.length; i++) { area += loc[i - 1][0] * loc[i][1] - loc[i][0] * loc[i - 1][1]; per += Math.hypot(loc[i][0] - loc[i - 1][0], loc[i][1] - loc[i - 1][1]); }
          area = Math.abs(area) / 2; if (area < 10) return;
          var H = Math.max(2.6, b[1]), r = rand(hash('b' + c0[0].toFixed(6) + c0[1].toFixed(6))), u = r(), town = (dens[dk(c0)] || 0) >= 6;
          // what kind of building is this? (footprint size, height, rural vs town)
          var style, wall, rc = minRect(loc), gable = false;
          if (H >= 20) { style = u < 0.6 ? 2 : 1; }
          else if (area < 55) { style = !town && u < 0.5 ? 3 : 0; gable = !!rc; }
          else if (area < 320 && H <= 11) { style = !town && area > 120 && u < 0.35 ? 3 : 0; gable = !!rc && rc.lb <= 17; }
          else if (area > 1400 && H <= 13) { style = town && u < 0.45 ? 1 : 4; }
          else if (!town && H <= 12) { style = u < 0.5 ? 3 : 4; gable = !!rc && rc.lb <= 26 && area < 900; }
          else { style = u < 0.7 ? 1 : (u < 0.85 ? 0 : 4); }
          var osmCol = hexRgb(b[3]);
          wall = osmCol || hexRgb(pick({ 0: PAL.siding, 1: PAL.brick, 2: PAL.glass, 3: PAL.barn, 4: PAL.metal }[style], r()));
          var pitch = (style === 3 ? 0.62 : 0.5 + r() * 0.2), rise = gable ? Math.min(6, rc.lb / 2 * pitch) : 0;
          var eave = gable ? Math.max(2.6, H - rise * 0.55) : H;
          var bottom = gmin - 4, top = gmax + 0.4 + eave, grade = top - eave;   // highest ground + a little: never half-buried
          var positions = C.Cartesian3.fromDegreesArray(flat(ring)), n = positions.length;
          var mins = [], maxs = []; for (var k = 0; k < n; k++) { mins.push(bottom); maxs.push(top); }
          walls.push(new C.GeometryInstance({ geometry: new C.WallGeometry({ positions: positions, minimumHeights: mins, maximumHeights: maxs, vertexFormat: C.VertexFormat.POSITION_NORMAL_AND_ST }),
            attributes: {
              facade: new C.GeometryInstanceAttribute({ componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 4, value: [ST.normalised ? per : 1, top - bottom, style + Math.floor(r() * 99) / 100, grade - bottom] }),
              wcol: new C.GeometryInstanceAttribute({ componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 4, value: [wall[0], wall[1], wall[2], 1] }) } }));
          var roofRgb = snowRoof ? [0.92, 0.94, 0.97] : hexRgb(gable ? (style === 3 && r() < 0.5 ? pick(['#8d8f8c', '#7b2f27', '#5d6466'], r()) : pick(PAL.shingle, r())) : pick(PAL.flat, r()));
          var roofCol = C.ColorGeometryInstanceAttribute.fromColor(new C.Color(roofRgb[0], roofRgb[1], roofRgb[2], 1));
          if (gable) {
            var gg = gableGeometry(rc, rise, style === 0 ? 0.45 : 0.3), enu = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(c0[0], c0[1], top));
            gables.push(new C.GeometryInstance({ geometry: gg.roof, modelMatrix: enu, attributes: { color: roofCol } }));
            gables.push(new C.GeometryInstance({ geometry: gg.ends, modelMatrix: enu, attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(new C.Color(wall[0] * 0.92, wall[1] * 0.92, wall[2] * 0.92, 1)) } }));
          } else {
            flats.push(new C.GeometryInstance({ geometry: new C.PolygonGeometry({ polygonHierarchy: new C.PolygonHierarchy(positions.slice(0, n - 1)), height: top, vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT }),
              attributes: { color: roofCol } }));
          }
        } catch (e) { /* skip a bad footprint */ }
      });
      var facadeApp = new C.Appearance({ translucent: false, closed: false, renderState: C.Appearance.getDefaultRenderState(false, false),
        vertexShaderSource: FACADE_VS.replace('ST_T', ST.flip ? '(1.0 - st.t)' : 'st.t'), fragmentShaderSource: FACADE_FS });
      var roofApp = function () { return new C.PerInstanceColorAppearance({ flat: false, translucent: false, closed: false, fragmentShaderSource: sunlitFS(0.0) }); };
      for (var a = 0; a < walls.length; a += 600) self.add(new C.Primitive({ geometryInstances: walls.slice(a, a + 600), appearance: facadeApp, shadows: C.ShadowMode.ENABLED, asynchronous: true }));
      if (flats.length) self.add(new C.Primitive({ geometryInstances: flats, appearance: roofApp(), shadows: C.ShadowMode.ENABLED, asynchronous: true }));
      if (gables.length) self.add(new C.Primitive({ geometryInstances: gables, appearance: roofApp(), shadows: C.ShadowMode.ENABLED, asynchronous: false }));
      self.stats.facades = walls.length; self.stats.gables = gables.length / 2;
    });
  };

  /* ── water: animated surface on rivers and lakes; small unmapped streams drawn as water lines ── */
  P.water = function () {
    var self = this, polys = (this.scene.w || []).filter(function (p) { return p[0].some(function (c) { return self.dist(c[0], c[1]) < self.R * 3; }); });
    if (polys.length) {
      var inst = polys.map(function (p) { return new C.GeometryInstance({ geometry: new C.PolygonGeometry({ polygonHierarchy: new C.PolygonHierarchy(C.Cartesian3.fromDegreesArray(flat(p[0]))), vertexFormat: C.EllipsoidSurfaceAppearance.VERTEX_FORMAT }) }); });
      var mat = C.Material.fromType('Water', { baseWaterColor: new C.Color(0.09, 0.20, 0.22, 0.9), blendColor: new C.Color(0.04, 0.12, 0.13, 1.0),
        normalMap: C.buildModuleUrl('Assets/Textures/waterNormals.jpg'), frequency: 3000.0, animationSpeed: 0.045, amplitude: 2.5, specularIntensity: 0.35, fadeFactor: 1.0 });
      try { this.add(new C.GroundPrimitive({ geometryInstances: inst, appearance: new C.EllipsoidSurfaceAppearance({ material: mat, aboveGround: false }), classificationType: C.ClassificationType.TERRAIN, asynchronous: true }), true); }
      catch (e) { console.warn('[GEV] water surface unavailable', e); }
    }
    var rivers = (this.scene.r || []).filter(function (rv) { return rv[0].length > 1 && rv[0].some(function (c) { return self.dist(c[0], c[1]) < self.R * 3; }); });
    rivers.forEach(function (rv) {
      var len = 0; for (var i = 1; i < rv[0].length; i++) len += Math.hypot((rv[0][i][0] - rv[0][i - 1][0]) * self.mLng, (rv[0][i][1] - rv[0][i - 1][1]) * M_PER_DEG);
      var widthPx = rv[2] === 'river' ? 12 : rv[2] === 'canal' ? 7 : 4;
      try {
        if (!polys.length && rv[2] !== 'river') {   // small streams with no mapped water area: draw the water itself
          self.add(new C.GroundPolylinePrimitive({ geometryInstances: new C.GeometryInstance({ geometry: new C.GroundPolylineGeometry({ positions: C.Cartesian3.fromDegreesArray(flat(rv[0])), width: widthPx - 1 }),
            attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(new C.Color(0.14, 0.3, 0.33, 0.85)) } }), appearance: new C.PolylineColorAppearance(), asynchronous: true }), true);
        }
      } catch (e) { console.warn('[GEV] river flow unavailable', e); }
    });
    this.stats = this.stats || {}; this.stats.water = polys.length + rivers.length;
    return Promise.resolve();
  };

  /* ── trees: individual crowns found in the satellite photo, each grown as a real tree of matching size ──
   * 1. The imagery under the plot (≈0.65 m/px) is drawn on a canvas; buildings (+1 m), roads, rail, paths,
   *    water (+ a bank margin), sports pitches & courts, tracks, playgrounds and parking are painted out.
   * 2. Every pixel is classed: CANOPY = green, darker, textured (sunlit crowns + shadowed gaps) and greener than
   *    it is blue (river water is teal; shadows on lawns are blue-grey and smooth). Smooth even green = grass.
   *    A morphological opening removes speckle.
   * 3. A distance transform gives, for every canopy pixel, the distance to the nearest non-canopy pixel.
   *    Crowns are packed greedily from the largest: each crown is a circle that fits inside the canopy, so a
   *    tree's crown never pokes into a building, a court, a road or the river — and the 3D crown sits exactly
   *    over the tree it came from in the photo (the photo's tree reads as the 3D tree's shadow/footprint).
   * 4. Small isolated dark blobs on open ground become shrubs.
   */
  P.canopy = function (size, tries) {
    var self = this, half = this.R + 40, dLat = half / M_PER_DEG, dLng = half / this.mLng, px = size || (this.mobile ? 1024 : 1600);
    tries = tries == null ? 2 : tries;
    var bb = [this.lng - dLng, this.lat - dLat, this.lng + dLng, this.lat + dLat], mpp = half * 2 / px;
    var url = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=' + bb.join(',') + '&bboxSR=4326&imageSR=4326&size=' + px + ',' + px + '&format=jpg&f=image';
    return new Promise(function (res) {
      var img = new Image(); img.crossOrigin = 'anonymous';
      var to = setTimeout(function () { img.src = ''; res(null); }, 30000);
      img.onload = function () {
        clearTimeout(to);
        try {
          var cv = document.createElement('canvas'); cv.width = px; cv.height = px; var g = cv.getContext('2d', { willReadFrequently: true });
          g.drawImage(img, 0, 0, px, px);
          var toPx = function (c) { return [(c[0] - bb[0]) / (bb[2] - bb[0]) * px, (bb[3] - c[1]) / (bb[3] - bb[1]) * px]; };
          var path = function (ring, close) { g.beginPath(); ring.forEach(function (c, i) { var p = toPx(c); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); if (close) g.closePath(); };
          g.fillStyle = '#ff00ff'; g.strokeStyle = '#ff00ff'; g.lineJoin = 'round'; g.lineCap = 'round';
          var sc = self.scene;
          (sc.b || []).forEach(function (p) { path(p[0], true); g.fill(); g.lineWidth = 2.2 / mpp; g.stroke(); });                 // buildings + ~1 m
          (sc.w || []).forEach(function (p) { path(p[0], true); g.fill(); g.lineWidth = 6 / mpp; g.stroke(); });                   // water + bank margin
          (sc.m || []).forEach(function (p) { path(p[0], true); g.fill(); g.lineWidth = 1.5 / mpp; g.stroke(); });                 // pitches, courts, tracks, parking…
          (sc.r || []).forEach(function (rv) { g.lineWidth = Math.max(5, (rv[1] || 8) + 6) / mpp; path(rv[0]); g.stroke(); });
          (sc.h || []).forEach(function (rd) { g.lineWidth = ({ motorway: 16, trunk: 14, primary: 12, secondary: 11, tertiary: 10, residential: 8, service: 5 }[rd[1]] || 8) / mpp; path(rd[0]); g.stroke(); });
          (sc.rl || []).forEach(function (rl) { g.lineWidth = (rl[2] || 7) / mpp; path(rl[0]); g.stroke(); });
          res({ px: px, bb: bb, mpp: mpp, data: g.getImageData(0, 0, px, px).data });
        } catch (e) { console.warn('[GEV] canopy read blocked', e); res(null); }
      };
      img.onerror = function () { clearTimeout(to); res(null); };
      img.src = url;
    }).then(function (cv) {   // the imagery service is sometimes slow: try again (smaller) before giving up
      if (cv || tries <= 0) return cv;
      return new Promise(function (r2) { setTimeout(r2, 1500); }).then(function () { return self.canopy(Math.min(px, 1200), tries - 1); });
    });
  };
  /** Individual crowns from the canopy image → [{ lng, lat, r (m), lum, shrub }]. */
  P.crowns = function (cv) {
    var px = cv.px, N = px * px, D = cv.data, mpp = cv.mpp, i, x, y, k;
    var lum = new Float32Array(N), veg = new Uint8Array(N), exg = new Float32Array(N), mask = new Uint8Array(N);
    for (i = 0, k = 0; i < N; i++, k += 4) {
      var R0 = D[k], G0 = D[k + 1], B0 = D[k + 2];
      if (R0 > 235 && G0 < 30 && B0 > 235) { mask[i] = 1; continue; }
      var l = 0.3 * R0 + 0.59 * G0 + 0.11 * B0, e = 2 * G0 - R0 - B0; lum[i] = l; exg[i] = e;
      veg[i] = (G0 >= R0 + 2 && G0 >= B0 + 4 && e > 5 && l < 118 && l > 10) ? 1 : 0;
    }
    // box statistics (radius w ≈ 2 m): mean luminance, its spread, share of green pixels, mean greenness
    var w = Math.max(2, Math.round(2 / mpp)), box = function (src) {
      var tmp = new Float32Array(N), out = new Float32Array(N), xx, yy, acc;
      for (yy = 0; yy < px; yy++) { acc = 0; var row = yy * px; for (xx = -w; xx < px; xx++) { if (xx + w < px) acc += src[row + xx + w]; if (xx - w - 1 >= 0) acc -= src[row + xx - w - 1]; if (xx >= 0) tmp[row + xx] = acc; } }
      for (xx = 0; xx < px; xx++) { acc = 0; for (yy = -w; yy < px; yy++) { if (yy + w < px) acc += tmp[(yy + w) * px + xx]; if (yy - w - 1 >= 0) acc -= tmp[(yy - w - 1) * px + xx]; if (yy >= 0) out[yy * px + xx] = acc; } }
      return out;
    };
    var l2 = new Float32Array(N); for (i = 0; i < N; i++) l2[i] = lum[i] * lum[i];
    var nW = (2 * w + 1) * (2 * w + 1), sL = box(lum), sL2 = box(l2), sV = box(veg), sE = box(exg), sM = box(mask);
    var can = new Uint8Array(N);
    // a pixel belongs to a crown when its ~4 m neighbourhood reads as canopy (the dark gaps between leaf clusters count too)
    for (i = 0; i < N; i++) {
      if (mask[i]) continue;
      var n = nW - sM[i]; if (n < nW * 0.5) continue;
      var mean = sL[i] / n, sd = Math.sqrt(Math.max(0, sL2[i] / n - mean * mean)), vf = sV[i] / n, me = sE[i] / n;
      if (vf >= 0.42 && mean < 112 && (sd > 6.5 || (mean < 64 && me > 12)) && (veg[i] || lum[i] < mean)) can[i] = 1;
    }
    var morph = function (src, erode) { var out = new Uint8Array(N); for (y = 1; y < px - 1; y++) for (x = 1; x < px - 1; x++) { var j = y * px + x, v = erode ? 1 : 0;
      for (var dy = -1; dy <= 1 && (erode ? v : !v); dy++) for (var dx = -1; dx <= 1; dx++) { var q = src[j + dy * px + dx]; if (erode && !q) { v = 0; break; } if (!erode && q) { v = 1; break; } } out[j] = v; } return out; };
    // closing (fill the small holes inside crowns), then opening (drop speckle)
    can = morph(morph(morph(morph(can, false), false), true), true);
    can = morph(morph(can, true), false);
    for (i = 0; i < N; i++) if (mask[i]) can[i] = 0;
    // chamfer distance transform (3-4): distance from every canopy pixel to the nearest non-canopy pixel
    var dt = new Uint16Array(N);
    for (i = 0; i < N; i++) dt[i] = can[i] ? 65000 : 0;
    for (y = 1; y < px; y++) for (x = 1; x < px - 1; x++) { i = y * px + x; if (!dt[i]) continue; var m = dt[i];
      m = Math.min(m, dt[i - 1] + 3, dt[i - px] + 3, dt[i - px - 1] + 4, dt[i - px + 1] + 4); dt[i] = m; }
    for (y = px - 2; y >= 0; y--) for (x = px - 2; x >= 1; x--) { i = y * px + x; if (!dt[i]) continue; var m2 = dt[i];
      m2 = Math.min(m2, dt[i + 1] + 3, dt[i + px] + 3, dt[i + px + 1] + 4, dt[i + px - 1] + 4); dt[i] = m2; }
    // greedy crown packing, largest first; crown radius capped (dark conifer stands pack tighter)
    var minR = 0.7 / mpp, cand = [];
    for (y = 2; y < px - 2; y += 2) for (x = 2; x < px - 2; x += 2) { i = y * px + x; if (dt[i] / 3 >= minR) cand.push(i); }
    cand.sort(function (a2, b2) { return dt[b2] - dt[a2]; });
    var cell = Math.ceil(16 / mpp), grid = {}, out = [];
    for (var c = 0; c < cand.length; c++) {
      i = cand[c]; x = i % px; y = (i / px) | 0;
      var L3 = sL[i] / Math.max(1, nW - sM[i]), cap = (L3 < 52 ? 4.2 : 7.5) / mpp, rr = Math.min(dt[i] / 3, cap);
      var gx = Math.floor(x / cell), gy = Math.floor(y / cell), ok = true;
      for (var a3 = -1; a3 <= 1 && ok; a3++) for (var b3 = -1; b3 <= 1 && ok; b3++) { var lst = grid[(gx + a3) + ',' + (gy + b3)]; if (!lst) continue;
        for (var q = 0; q < lst.length; q++) { var o = lst[q], dd = Math.hypot(o[0] - x, o[1] - y); if (dd < (rr + o[2]) * 0.78) { ok = false; break; } } }
      if (!ok) continue;
      (grid[gx + ',' + gy] = grid[gx + ',' + gy] || []).push([x, y, rr]);
      out.push([x, y, rr, L3]);
    }
    if (window.__gevDebug) this._dbg = { can: can, veg: veg, mask: mask, out: out, px: px, data: D };
    // to lon/lat; small crowns standing alone on open ground are shrubs, small gap-fillers inside a stand are dropped
    var res = [], bb = cv.bb;
    for (c = 0; c < out.length; c++) {
      var cr = out[c], rm = cr[2] * mpp + mpp * 0.5, shrub = false;
      if (rm < 1.6) {
        var gx2 = Math.floor(cr[0] / cell), gy2 = Math.floor(cr[1] / cell), filler = false;
        for (var a4 = -1; a4 <= 1 && !filler; a4++) for (var b4 = -1; b4 <= 1 && !filler; b4++) { var l4 = grid[(gx2 + a4) + ',' + (gy2 + b4)]; if (!l4) continue;
          for (var q2 = 0; q2 < l4.length; q2++) { var o2 = l4[q2]; if (o2[2] * mpp > 2.6 && Math.hypot(o2[0] - cr[0], o2[1] - cr[1]) * mpp < o2[2] * mpp + 3.5) { filler = true; break; } } }
        if (filler) continue; shrub = true;
      }
      res.push({ lng: bb[0] + (cr[0] + 0.5) / px * (bb[2] - bb[0]), lat: bb[3] - (cr[1] + 0.5) / px * (bb[3] - bb[1]), r: rm, lum: cr[3], shrub: shrub });
    }
    return res;
  };
  P.trees = function () {
    var self = this, sc = this.scene, r = rand(hash('trees' + this.lat + ',' + this.lng));
    var MAXT = this.mobile ? 600 : 1700, MAXS = this.mobile ? 150 : 450;
    var forests = (sc.f || []).filter(function (f) { return f[0].some(function (c) { return self.dist(c[0], c[1]) < self.R * 2; }); });
    var forestType = function (lng, lat) { for (var i = 0; i < forests.length; i++) if (inRing(lng, lat, forests[i][0])) return forests[i][1] || 'wood'; return null; };
    var cellK = function (lng, lat, m) { return Math.floor(lng * self.mLng / m) + ':' + Math.floor(lat * M_PER_DEG / m); };
    var near = function (grid, lng, lat, m) { var gx = Math.floor(lng * self.mLng / m), gy = Math.floor(lat * M_PER_DEG / m); for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) if (grid[(gx + a) + ':' + (gy + b)]) return true; return false; };
    var wgrid = {}; (sc.r || []).forEach(function (rv) { rv[0].forEach(function (c) { wgrid[cellK(c[0], c[1], 22)] = 1; }); });
    (sc.w || []).forEach(function (wp) { wp[0].forEach(function (c) { wgrid[cellK(c[0], c[1], 22)] = 1; }); });
    var bgrid = {}; (sc.b || []).forEach(function (b) { var c = b[0][0]; bgrid[cellK(c[0], c[1], 60)] = 1; });
    return this.canopy().then(function (cv) {
      if (!cv) { self.stats.canopyFromImagery = false; return; }       // no photo → no guessing: trees only where the photo shows them
      var crowns = self.crowns(cv).filter(function (c) { return self.dist(c.lng, c.lat) < self.R; });
      var trees = [], shrubs = [];
      crowns.forEach(function (c) {
        var ft = forestType(c.lng, c.lat);
        c.forest = ft === 'needle' || ft === 'broad' ? ft : null; c.riparian = near(wgrid, c.lng, c.lat, 22); c.urban = !ft && near(bgrid, c.lng, c.lat, 60);
        if (ft === 'scrub' && c.r < 3) c.shrub = true;
        (c.shrub ? shrubs : trees).push(c);
      });
      var byDist = function (a, b) { return self.dist(a.lng, a.lat) - self.dist(b.lng, b.lat); };
      if (trees.length > MAXT) { trees.sort(byDist); trees.length = MAXT; }
      if (shrubs.length > MAXS) { shrubs.sort(byDist); shrubs.length = MAXS; }
      var all = trees.concat(shrubs);
      self.stats.trees = trees.length; self.stats.shrubs = shrubs.length; self.stats.canopyFromImagery = true; self.stats.crowns = crowns.length;
      if (!all.length) return;
      self.status('Growing ' + trees.length.toLocaleString() + ' trees & ' + shrubs.length.toLocaleString() + ' shrubs…');
      return self.heights(all.map(function (p) { return [p.lng, p.lat]; })).then(function (hs) { self.plantTrees(all, hs, r); });
    });
  };
  var CROWN_RATIO = { spire: 0.32, fir: 0.4, lodgepole: 0.3, ponderosa: 0.45, round: 0.8, oval: 0.5, spread: 1.2, eucalyptus: 0.5, palm: 0.6, saguaro: 0.18, joshua: 0.8, shrub: 1.3 };
  P.plantTrees = function (pts, hs, r) {
    var F = w.GEVFlora; if (!F) return;
    var self = this, wx = this.wx || {}, se = F.season(this.lat), elev0 = this.o.groundH || hs[0] || 0;
    var ctx = { biome: F.biome(this.lat, this.lng, elev0), mLng: this.mLng, r: r }, counts = {}, plan = [];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], elev = hs[i], sp = F.chooseSpecies(ctx, p, elev);
      if (!sp) continue;                                         // above the treeline
      // height from the crown measured in the photo (crown width ÷ the species' crown-to-height ratio), kept inside its real range
      var ratio = CROWN_RATIO[sp.shape] || 0.7, H = p.r ? 2 * p.r / ratio : F.heightFor(sp, r);
      H = Math.max(sp.h[0] * (p.shrub ? 0.6 : 0.45), Math.min(sp.h[1], H * (0.9 + r() * 0.2)));
      plan.push({ lng: p.lng, lat: p.lat, h: elev, H: H, r: p.r, sp: sp, d: this.dist(p.lng, p.lat) });
      counts[sp.id] = (counts[sp.id] || 0) + 1;
    }
    this.stats.biome = ctx.biome; this.stats.species = counts;
    this.stats.season = se.tropical ? 'tropical' : se.winter ? 'winter' : se.doy < se.leafOut + 14 ? 'spring' : se.doy < se.fallStart ? 'summer' : se.doy < se.leafDrop ? 'autumn' : 'late autumn';
    // every tree is a real SeedThree species model (instanced; a lighter version of the same tree further out).
    // The simple procedural trees are only a fallback if the tree library can't load at all.
    plan.sort(function (a, b) { return a.d - b.d; });
    var real = w.GEVTrees ? plan.filter(function (t) { return w.GEVTrees.has(t.sp.id); }) : [];
    var fallback = function (list) { if (list.length) self.proceduralTrees(list, se, wx, r); };
    if (!w.GEVTrees) { fallback(plan); return; }
    if (!real.length) return;
    return w.GEVTrees.plant(this, real, se, wx).then(function (done) {
      if (!Object.keys(done || {}).length) return fallback(real);                       // library unavailable
      fallback(real.filter(function (_, j) { return !done[j]; }));                      // only models that failed to load
    }).catch(function (e) { console.warn('[GEV] real trees', e); fallback(real); });
  };
  P.proceduralTrees = function (plan, se, wx, r) {
    var F = w.GEVFlora, build = F.makeBuilder(C), trunks = [], crowns = [];
    for (var i = 0; i < plan.length; i++) {
      var t = plan[i], snowy = wx.snowDepth > 0.03 || (se.winter && (t.h > 1800 || Math.abs(this.lat) > 50));
      var fol = F.foliage(t.sp, se, r(), r(), snowy);
      var base = C.Cartesian3.fromDegrees(t.lng, t.lat, t.h - 0.3), enu = C.Transforms.eastNorthUpToFixedFrame(base);
      build(t.sp, t.H, base, enu, fol, r, trunks, crowns);
    }
    var vs = windVS(this.wx), fs = sunlitFS(0.35, true);
    var mk = function (insts) {
      return new C.Primitive({ geometryInstances: insts, shadows: C.ShadowMode.ENABLED, asynchronous: true, releaseGeometryInstances: true,
        appearance: new C.PerInstanceColorAppearance({ flat: false, translucent: false, closed: true, vertexShaderSource: vs, fragmentShaderSource: fs }) });
    };
    var CH = 1500;   // batch in chunks so one primitive never gets too big
    for (var a = 0; a < trunks.length; a += CH) this.add(mk(trunks.slice(a, a + CH)));
    for (var b = 0; b < crowns.length; b += CH) this.add(mk(crowns.slice(b, b + CH)));
    this.stats.proceduralTrees = plan.length;
  };

  /* ── bridges: the terrain model has no bridges (and the river surface would drown them), so real decks are built:
   *    the deck runs from abutment to abutment with a gentle camber, never lower than 1 m above what's under it,
   *    with concrete sides, parapets and piers down into the water. Cars use the same deck heights. ── */
  function deckProfile(cum, hs) {
    var n = hs.length, len = cum[n - 1] || 1, h0 = hs[0], h1 = hs[n - 1], arch = Math.min(1.6, len * 0.012), out = [];
    for (var i = 0; i < n; i++) { var f = cum[i] / len; out.push(Math.max(h0 + (h1 - h0) * f + arch * Math.sin(Math.PI * f), hs[i] + 1.0)); }
    return out;
  }
  P.bridges = function () {
    var self = this, sc = this.scene, list = [];
    (sc.h || []).forEach(function (rd) { if (rd[4] === 1) list.push({ pts: rd[0], w: ({ motorway: 15, trunk: 13, primary: 12, secondary: 10, tertiary: 9, residential: 8, service: 5 }[rd[1]] || 8), rail: false }); });
    (sc.rl || []).forEach(function (rl) { if (rl[1] === 1) list.push({ pts: rl[0], w: rl[2] ? 3.2 : 6, rail: !rl[2], foot: !!rl[2] }); });
    list = list.filter(function (b) { return b.pts.length >= 2 && b.pts.some(function (c) { return self.dist(c[0], c[1]) < self.R * 1.6; }); });
    if (!list.length) return Promise.resolve();
    // densify so the deck follows its camber smoothly
    list.forEach(function (b) { var out = [b.pts[0]]; for (var i = 1; i < b.pts.length; i++) { var a = b.pts[i - 1], c = b.pts[i], L = Math.hypot((c[0] - a[0]) * self.mLng, (c[1] - a[1]) * M_PER_DEG), n = Math.max(1, Math.ceil(L / 8));
      for (var k = 1; k <= n; k++) out.push([a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]); } b.pts = out;
      b.cum = [0]; for (i = 1; i < out.length; i++) b.cum.push(b.cum[i - 1] + Math.hypot((out[i][0] - out[i - 1][0]) * self.mLng, (out[i][1] - out[i - 1][1]) * M_PER_DEG)); });
    var all = []; list.forEach(function (b) { b.base = all.length; b.pts.forEach(function (c) { all.push(c); }); });
    var enu = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(this.lng, this.lat)), E = new C.Cartesian3(enu[0], enu[1], enu[2]), Nn = new C.Cartesian3(enu[4], enu[5], enu[6]);
    return this.heights(all).then(function (hs) {
      var tops = [], structs = [], piers = [];
      list.forEach(function (b) {
        var g = hs.slice(b.base, b.base + b.pts.length), deck = deckProfile(b.cum, g), n = b.pts.length;
        var T = { p: [], n: [], i: [] }, S = { p: [], n: [], i: [] };
        var quad = function (G, a, b2, c, d, nv) { var o = G.p.length / 3; [a, b2, c, d].forEach(function (v) { G.p.push(v.x, v.y, v.z); G.n.push(nv.x, nv.y, nv.z); }); G.i.push(o, o + 1, o + 2, o, o + 2, o + 3); };
        var L = [], R = [];
        for (var i = 0; i < n; i++) {
          var a = b.pts[Math.max(0, i - 1)], c = b.pts[Math.min(n - 1, i + 1)], dx = (c[0] - a[0]) * self.mLng, dy = (c[1] - a[1]) * M_PER_DEG, dl = Math.hypot(dx, dy) || 1;
          var ox = -dy / dl * b.w / 2, oy = dx / dl * b.w / 2, p0 = b.pts[i];
          L.push({ lng: p0[0] + ox / self.mLng, lat: p0[1] + oy / M_PER_DEG, h: deck[i], px: -dy / dl, py: dx / dl }); R.push({ lng: p0[0] - ox / self.mLng, lat: p0[1] - oy / M_PER_DEG, h: deck[i] });
        }
        var P3 = function (q, dh) { return C.Cartesian3.fromDegrees(q.lng, q.lat, q.h + dh); };
        for (i = 0; i < n - 1; i++) {
          var up = C.Cartesian3.normalize(P3(L[i], 0), new C.Cartesian3()), side = C.Cartesian3.normalize(C.Cartesian3.add(C.Cartesian3.multiplyByScalar(E, L[i].px, new C.Cartesian3()), C.Cartesian3.multiplyByScalar(Nn, L[i].py, new C.Cartesian3()), new C.Cartesian3()), new C.Cartesian3());
          var nside = C.Cartesian3.negate(side, new C.Cartesian3()), down = C.Cartesian3.negate(up, new C.Cartesian3());
          quad(T, P3(L[i], 0), P3(R[i], 0), P3(R[i + 1], 0), P3(L[i + 1], 0), up);                                     // deck surface
          quad(S, P3(L[i], 0.95), P3(L[i], -1.2), P3(L[i + 1], -1.2), P3(L[i + 1], 0.95), side);                      // left side + parapet
          quad(S, P3(R[i], 0.95), P3(R[i], -1.2), P3(R[i + 1], -1.2), P3(R[i + 1], 0.95), nside);                     // right side + parapet
          quad(S, P3(L[i], -1.2), P3(R[i], -1.2), P3(R[i + 1], -1.2), P3(L[i + 1], -1.2), down);                     // underside
        }
        var mk = function (G) { var f = new Float64Array(G.p); return new C.Geometry({ attributes: { position: new C.GeometryAttribute({ componentDatatype: C.ComponentDatatype.DOUBLE, componentsPerAttribute: 3, values: f }),
          normal: new C.GeometryAttribute({ componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 3, values: new Float32Array(G.n) }) }, indices: new Uint32Array(G.i), primitiveType: C.PrimitiveType.TRIANGLES, boundingSphere: C.BoundingSphere.fromVertices(Array.prototype.slice.call(f)) }); };
        var topCol = b.rail ? [0.36, 0.33, 0.3] : b.foot ? [0.5, 0.47, 0.43] : [0.24, 0.24, 0.25];
        tops.push(new C.GeometryInstance({ geometry: mk(T), attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(new C.Color(topCol[0], topCol[1], topCol[2], 1)) } }));
        structs.push(new C.GeometryInstance({ geometry: mk(S), attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(new C.Color(0.63, 0.61, 0.58, 1)) } }));
        // piers where the deck stands high over the ground or water
        for (var d = 18; d < b.cum[n - 1] - 10; d += 28) {
          var k = 0; while (k < n - 1 && b.cum[k + 1] < d) k++;
          var clear = deck[k] - g[k]; if (clear < 3) continue;
          var pc = C.Cartesian3.fromDegrees(b.pts[k][0], b.pts[k][1], g[k] - 2 + (clear + 0.8) / 2), m = C.Transforms.eastNorthUpToFixedFrame(pc);
          piers.push(new C.GeometryInstance({ geometry: new C.CylinderGeometry({ length: clear + 0.8, topRadius: Math.min(1.4, b.w * 0.12), bottomRadius: Math.min(1.6, b.w * 0.14), slices: 10, vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT }),
            modelMatrix: m, attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(new C.Color(0.6, 0.58, 0.55, 1)) } }));
        }
      });
      var app = function () { return new C.PerInstanceColorAppearance({ flat: false, translucent: false, closed: false, fragmentShaderSource: sunlitFS(0.0) }); };
      self.add(new C.Primitive({ geometryInstances: tops.concat(structs), appearance: app(), shadows: C.ShadowMode.ENABLED, asynchronous: false }));
      if (piers.length) self.add(new C.Primitive({ geometryInstances: piers, appearance: app(), shadows: C.ShadowMode.ENABLED, asynchronous: true }));
      self.stats.bridges = list.length;
    });
  };

  /* ── traffic on the real road network ── */
  P.traffic = function () {
    var self = this, roads = (this.scene.h || []).filter(function (rd) { return rd[1] !== 'service' && rd[0].length >= 2 && rd[0].some(function (c) { return self.dist(c[0], c[1]) < self.R * 1.6; }); });
    if (!roads.length) return Promise.resolve();
    // road geometry in metres with cumulative length
    var paths = roads.map(function (rd) {
      var pts = rd[0], cum = [0];
      for (var i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * self.mLng, (pts[i][1] - pts[i - 1][1]) * M_PER_DEG));
      return { pts: pts, cum: cum, len: cum[cum.length - 1], cls: rd[1], oneway: rd[3], bridge: rd[4] === 1 };
    }).filter(function (p) { return p.len > (p.bridge ? 15 : 60); });
    if (!paths.length) return Promise.resolve();
    var total = paths.reduce(function (t, p) { return t + p.len; }, 0), r = rand(hash('cars' + this.lat));
    var N = Math.min(this.mobile ? 14 : 40, Math.max(4, Math.round(total / 140)));
    var allPts = []; paths.forEach(function (p) { p.base = allPts.length; p.pts.forEach(function (c) { allPts.push(c); }); });
    var colors = ['#f2f2f2', '#1b1b1d', '#7c858c', '#b0b6bb', '#8a1c1c', '#1d3a6b', '#2f4f3a', '#c9b48a', '#4a4a4f', '#e5e2da', '#9b2f12', '#24324a'];
    return this.heights(allPts).then(function (hs) {
      paths.forEach(function (p) { p.h = hs.slice(p.base, p.base + p.pts.length); if (p.bridge) p.h = deckProfile(p.cum, p.h).map(function (v) { return v + 0.05; }); });   // cars drive over bridges, not through the river
      var weights = paths.map(function (p) { return p.len * ({ motorway: 4, trunk: 3, primary: 2.5, secondary: 2, tertiary: 1.6, residential: 1, unclassified: 0.8, living_street: 0.5 }[p.cls] || 1); }), wsum = weights.reduce(function (a, b) { return a + b; }, 0);
      for (var i = 0; i < N; i++) {
        var pick = r() * wsum, k = 0; while (k < paths.length - 1 && (pick -= weights[k]) > 0) k++;
        var path = paths[k], big = r() < 0.12, col = C.Color.fromCssColorString(colors[Math.floor(r() * colors.length)]);
        var L = big ? 7.5 : 4.5, W = big ? 2.4 : 1.85;
        var inst = [
          new C.GeometryInstance({ geometry: C.BoxGeometry.fromDimensions({ dimensions: new C.Cartesian3(L, W, big ? 2.6 : 0.85), vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT }),
            modelMatrix: C.Matrix4.fromTranslation(new C.Cartesian3(0, 0, big ? 1.7 : 0.72)), attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(col) } }),
          new C.GeometryInstance({ geometry: C.BoxGeometry.fromDimensions({ dimensions: new C.Cartesian3(big ? 2.0 : 2.5, W * 0.9, big ? 2.2 : 0.62), vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT }),
            modelMatrix: C.Matrix4.fromTranslation(new C.Cartesian3(big ? L / 2 - 1.1 : -0.3, 0, big ? 1.5 : 1.42)), attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(big ? col : new C.Color(0.10, 0.13, 0.16, 1)) } }),
          new C.GeometryInstance({ geometry: C.BoxGeometry.fromDimensions({ dimensions: new C.Cartesian3(0.12, W * 0.8, 0.16), vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT }),
            modelMatrix: C.Matrix4.fromTranslation(new C.Cartesian3(-L / 2, 0, 0.85)), attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(new C.Color(0.85, 0.05, 0.05, 1)) } }),
          new C.GeometryInstance({ geometry: C.BoxGeometry.fromDimensions({ dimensions: new C.Cartesian3(0.1, W * 0.75, 0.14), vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT }),
            modelMatrix: C.Matrix4.fromTranslation(new C.Cartesian3(L / 2, 0, 0.78)), attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(new C.Color(1, 0.97, 0.85, 1)) } })];
        var prim = new C.Primitive({ geometryInstances: inst, appearance: new C.PerInstanceColorAppearance({ flat: false, closed: true }), shadows: C.ShadowMode.ENABLED, asynchronous: false });
        self.s.primitives.add(prim);
        var spd = ({ motorway: 29, trunk: 24, primary: 18, secondary: 15, tertiary: 13, residential: 10, unclassified: 11, living_street: 6 }[path.cls] || 11) * (0.8 + r() * 0.35);
        var car = { prim: prim, path: path, s: r() * path.len, dir: path.oneway ? 1 : (r() < 0.5 ? 1 : -1), v: spd, paths: paths, r: r, L: L, W: W, big: big };
        self.carLights(car);
        self.cars.push(car);
      }
      self.stats = self.stats || {}; self.stats.cars = self.cars.length;
      self.streetLights(paths);
      var last = performance.now(), tmp = new C.Matrix4(), lp = new C.Cartesian3();
      self.s.preRender.addEventListener(function () {
        var now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
        if (!self.on) return;
        var n = self.night || 0, glow = n > 0.02;
        LIGHT_POOL.uniforms.intensity = n;
        for (var i = 0; i < self.cars.length; i++) {
          var c = self.cars[i]; self.moveCar(c, dt, tmp);
          if (c.pool) { c.pool.show = glow; if (glow) c.pool.modelMatrix = C.Matrix4.clone(c.prim.modelMatrix, c.pool.modelMatrix); }
          for (var k = 0; k < c.glows.length; k++) {
            var g = c.glows[k]; g.b.show = glow;
            if (glow) { C.Matrix4.multiplyByPoint(c.prim.modelMatrix, g.at, lp); g.b.position = lp; g.b.color = g.col.withAlpha(n * g.a, g.b.color); }
          }
        }
        if (self._lamps) { self._lamps.show = glow; if (glow && self._lampGlowA !== n) { self._lampGlowA = n; self._lampGlows.forEach(function (b) { b.color = b._c.withAlpha(n * 0.95, b.color); }); } }
        if (self._lampPools) self._lampPools.show = glow;
        LAMP_POOL.uniforms.intensity = n;
      });
    });
  };
  /* ── night lighting: headlights, tail lights and street lights ── */
  function glowImage(r, g, b) {
    var cv = document.createElement('canvas'); cv.width = cv.height = 64; var x = cv.getContext('2d');
    var gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(' + r + ',' + g + ',' + b + ',0.95)'); gr.addColorStop(0.45, 'rgba(' + r + ',' + g + ',' + b + ',0.28)'); gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return cv;
  }
  var _glowImg = null; function glowImg() { return _glowImg || (_glowImg = glowImage(255, 244, 220)); }
  // headlight beam on the road: brightest near the car, fanning out and fading ahead
  var LIGHT_POOL = new C.Material({ translucent: true, fabric: { type: 'TmHeadBeam', uniforms: { intensity: 0, color: new C.Color(1.0, 0.93, 0.78, 1) },
    source: 'czm_material czm_getMaterial(czm_materialInput mi) {\n czm_material m = czm_getDefaultMaterial(mi);\n float along = mi.st.s, across = abs(mi.st.t - 0.5) * 2.0;\n'
      + ' float a = pow(1.0 - along, 1.6) * (1.0 - smoothstep(0.55, 1.0, across)) * smoothstep(0.0, 0.08, along);\n m.diffuse = color.rgb; m.emission = color.rgb * 0.9 * a * intensity;\n m.alpha = clamp(a * 0.55 * intensity, 0.0, 0.6);\n return m;\n}' } });
  // round pool of light under a street lamp
  var LAMP_POOL = new C.Material({ translucent: true, fabric: { type: 'TmLampPool', uniforms: { intensity: 0, color: new C.Color(1.0, 0.78, 0.48, 1) },
    source: 'czm_material czm_getMaterial(czm_materialInput mi) {\n czm_material m = czm_getDefaultMaterial(mi);\n float d = clamp(distance(mi.st, vec2(0.5)) * 2.0, 0.0, 1.0);\n'
      + ' float a = pow(1.0 - d, 2.2);\n m.diffuse = color.rgb; m.emission = color.rgb * a * intensity;\n m.alpha = clamp(a * 0.5 * intensity, 0.0, 0.55);\n return m;\n}' } });
  var _beamApp = null;
  function beamGeometry(L) {
    var x0 = L / 2 + 0.2, x1 = x0 + 16, w0 = 0.9, w1 = 4.2, z = 0.14;
    var pos = new Float64Array([x0, -w0, z, x1, -w1, z, x1, w1, z, x0, w0, z]);
    return new C.Geometry({ attributes: {
      position: new C.GeometryAttribute({ componentDatatype: C.ComponentDatatype.DOUBLE, componentsPerAttribute: 3, values: pos }),
      normal: new C.GeometryAttribute({ componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 3, values: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]) }),
      st: new C.GeometryAttribute({ componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 2, values: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]) }) },
      indices: new Uint16Array([0, 1, 2, 0, 2, 3]), primitiveType: C.PrimitiveType.TRIANGLES, boundingSphere: C.BoundingSphere.fromVertices(Array.prototype.slice.call(pos)) });
  }
  P.carLights = function (car) {
    if (!this._glowBB) { this._glowBB = this.s.primitives.add(new C.BillboardCollection({ scene: this.s })); this.parts.push({ prim: this._glowBB }); }
    var L = car.L, W = car.W, hz = car.big ? 1.0 : 0.72, head = new C.Color(1.0, 0.96, 0.86, 1), tail = new C.Color(1.0, 0.12, 0.08, 1), self = this;
    car.glows = [[L / 2 + 0.08, W * 0.36, hz, head, 1.0, 20], [L / 2 + 0.08, -W * 0.36, hz, head, 1.0, 20], [-L / 2 - 0.08, W * 0.38, hz + 0.08, tail, 0.85, 11], [-L / 2 - 0.08, -W * 0.38, hz + 0.08, tail, 0.85, 11]].map(function (g) {
      var b = self._glowBB.add({ position: C.Cartesian3.ZERO, image: glowImg(), color: g[3].withAlpha(0), width: g[5], height: g[5], show: false,
        scaleByDistance: new C.NearFarScalar(15, 1.5, 900, 0.3) });
      return { b: b, at: new C.Cartesian3(g[0], g[1], g[2]), col: g[3], a: g[4] };
    });
    if (!_beamApp) _beamApp = new C.MaterialAppearance({ material: LIGHT_POOL, translucent: true, flat: true, faceForward: false, closed: false });
    car.pool = this.s.primitives.add(new C.Primitive({ geometryInstances: new C.GeometryInstance({ geometry: beamGeometry(L) }), appearance: _beamApp, asynchronous: false, shadows: C.ShadowMode.DISABLED, show: false }));
    this.parts.push({ prim: car.pool });
  };
  /** Street lamps along the real roads (warm sodium on most streets, cool LED on some main roads), lit at night. */
  P.streetLights = function (paths) {
    var self = this, posts = [], pools = [], spacing = 34, max = this.mobile ? 90 : 260, n = 0;
    this._lampGlows = [];
    var bb = this._lampBB = this.s.primitives.add(new C.BillboardCollection({ scene: this.s })); this.parts.push({ prim: bb });
    var sorted = paths.slice().sort(function (a, b) { return self.dist(a.pts[0][0], a.pts[0][1]) - self.dist(b.pts[0][0], b.pts[0][1]); });
    for (var pi = 0; pi < sorted.length && n < max; pi++) {
      var p = sorted[pi]; if (/^(service|track|path)$/.test(p.cls)) continue;
      var led = /^(motorway|trunk|primary)$/.test(p.cls) && (pi % 2 === 0), col = led ? new C.Color(0.86, 0.92, 1.0, 1) : new C.Color(1.0, 0.76, 0.42, 1);
      for (var d = spacing * 0.5; d < p.len && n < max; d += spacing) {
        var i = 1; while (i < p.cum.length - 1 && p.cum[i] < d) i++;
        var a = p.pts[i - 1], b = p.pts[i], f = (d - p.cum[i - 1]) / ((p.cum[i] - p.cum[i - 1]) || 1);
        var lng = a[0] + (b[0] - a[0]) * f, lat = a[1] + (b[1] - a[1]) * f, h = p.h[i - 1] + (p.h[i] - p.h[i - 1]) * f;
        if (self.dist(lng, lat) > self.R * 1.3) continue;
        var dx = (b[0] - a[0]) * self.mLng, dy = (b[1] - a[1]) * M_PER_DEG, dl = Math.hypot(dx, dy) || 1, side = (Math.floor(d / spacing) % 2 ? 1 : -1) * ({ motorway: 9, trunk: 8, primary: 7, secondary: 6.2 }[p.cls] || 5);
        var plng = lng + (-dy / dl * side) / self.mLng, plat = lat + (dx / dl * side) / M_PER_DEG, top = h + (led ? 9 : 7.5);
        // the post (always there) and its arm reaching over the road
        var base = C.Cartesian3.fromDegrees(plng, plat, h + (led ? 4.5 : 3.75)), enu = C.Transforms.eastNorthUpToFixedFrame(base);
        posts.push(new C.GeometryInstance({ geometry: new C.CylinderGeometry({ length: led ? 9 : 7.5, topRadius: 0.07, bottomRadius: 0.11, slices: 6, vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT }), modelMatrix: enu,
          attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(new C.Color(0.26, 0.27, 0.28, 1)) } }));
        var hx = lng + (-dy / dl * side * 0.55) / self.mLng, hy = lat + (dx / dl * side * 0.55) / M_PER_DEG;
        var hb = bb.add({ position: C.Cartesian3.fromDegrees(hx, hy, top - 0.15), image: glowImg(), color: col.withAlpha(0), width: 26, height: 26, scaleByDistance: new C.NearFarScalar(20, 1.4, 1200, 0.25) });
        hb._c = col; this._lampGlows.push(hb);
        pools.push(new C.GeometryInstance({ geometry: new C.EllipseGeometry({ center: C.Cartesian3.fromDegrees(hx, hy), semiMajorAxis: 10, semiMinorAxis: 10, height: h + 0.18, vertexFormat: C.MaterialAppearance.MaterialSupport.TEXTURED.vertexFormat }) }));
        n++;
      }
    }
    if (posts.length) this.add(new C.Primitive({ geometryInstances: posts, appearance: new C.PerInstanceColorAppearance({ flat: false, translucent: false, fragmentShaderSource: sunlitFS(0.0) }), shadows: C.ShadowMode.ENABLED, asynchronous: true }));
    if (pools.length) this._lampPools = this.add(new C.Primitive({ geometryInstances: pools, appearance: new C.MaterialAppearance({ material: LAMP_POOL, translucent: true, flat: true, closed: false }), asynchronous: true, show: false }));
    this._lamps = bb;
    this.stats.streetLights = n;
  };
  P.moveCar = function (car, dt, out) {
    var p = car.path; car.s += car.dir * car.v * dt;
    if (car.s > p.len || car.s < 0) {   // end of the road: turn around (two-way) or hop to another road
      if (!p.oneway && car.r() < 0.6) { car.dir = -car.dir; car.s = Math.max(0, Math.min(p.len, car.s)); }
      else { car.path = p = car.paths[Math.floor(car.r() * car.paths.length)]; car.dir = p.oneway ? 1 : (car.r() < 0.5 ? 1 : -1); car.s = car.dir > 0 ? 0 : p.len; }
    }
    var cum = p.cum, i = 1; while (i < cum.length - 1 && cum[i] < car.s) i++;
    var a = p.pts[i - 1], b = p.pts[i], seg = (cum[i] - cum[i - 1]) || 1, f = (car.s - cum[i - 1]) / seg;
    var lng = a[0] + (b[0] - a[0]) * f, lat = a[1] + (b[1] - a[1]) * f, h = p.h[i - 1] + (p.h[i] - p.h[i - 1]) * f;
    // forward direction (east/north metres) and drive on the right-hand side of a two-way road
    var fx = (b[0] - a[0]) * this.mLng * car.dir, fy = (b[1] - a[1]) * M_PER_DEG * car.dir, fl = Math.hypot(fx, fy) || 1; fx /= fl; fy /= fl;
    var side = p.oneway ? 0 : 1.9; lng += (fy * side) / this.mLng; lat += (-fx * side) / M_PER_DEG;
    var pos = C.Cartesian3.fromDegrees(lng, lat, h + 0.05), enu = C.Transforms.eastNorthUpToFixedFrame(pos, undefined, out);
    var heading = Math.atan2(fy, fx), rot = C.Matrix3.fromRotationZ(heading);
    C.Matrix4.multiplyByMatrix3(enu, rot, out);
    car.prim.modelMatrix = out.clone(car.prim.modelMatrix);
  };

  w.GodsEyeWorld = GodsEyeWorld;
})(window);
