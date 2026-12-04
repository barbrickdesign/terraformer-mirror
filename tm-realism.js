/* ─────────────────────────────────────────────────────────────────────────────
   ✨ tm-realism.js — a shared physically-based lighting pipeline for the 3D scenes (Ryan 2026-10-21)
   True ray tracing can't run in real time in a phone browser (WebGL has no RT cores), so this does what modern
   game engines do to look ray-traced, with three.js r128:
     • ACES filmic tone mapping + sRGB colour output (natural highlights, no blown-out whites)
     • image-based lighting: a sky environment (gradient + sun disc) pre-filtered with PMREM, so metal, glass,
       gems and varnish reflect the real sky — the part of ray tracing you notice most
     • soft PCF shadows from the sun, with a shadow box that follows the player (sharp near, cheap far)
     • refractive gem material (transmission + clearcoat + env reflections) and a few PBR helpers
   Quality: ✨ High (desktop) · Medium (phones) · Low (old devices) — saved per browser. TMRealism.quality().
   Usage:  var FX = TMRealism.apply(T, renderer, scene, { sky: [...stops], sunDir: [x,y,z] });
           FX.sun (DirectionalLight with shadows), FX.follow(x, z) each frame, FX.gem(color), FX.srgb(texture)
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMRealism) return;
  var KEY = 'tmGfxQuality';
  function mobile() { return /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); }
  function quality(set) {
    if (set) { try { localStorage.setItem(KEY, set); } catch (_) {} return set; }
    var q = null; try { q = localStorage.getItem(KEY); } catch (_) {}
    if (q === 'high' || q === 'medium' || q === 'low') return q;
    var mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
    return mobile() ? (mem >= 4 && cores >= 6 ? 'medium' : 'low') : 'high';
  }
  function cycle() { var q = quality(), n = q === 'high' ? 'medium' : q === 'medium' ? 'low' : 'high'; quality(n); return n; }
  var LABEL = { high: '✨ High', medium: '✨ Medium', low: '✨ Low' };

  /** sky dome canvas → equirect environment, pre-filtered for rough + sharp reflections */
  function skyEnv(T, R, stops, sunDir) {
    var c = d.createElement('canvas'); c.width = 512; c.height = 256; var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 256); (stops || [[0, '#2b2a5c'], [0.42, '#8b5a8c'], [0.5, '#f4b070'], [0.52, '#6a6a48'], [1, '#2a2a1c']]).forEach(function (s) { g.addColorStop(s[0], s[1]); });
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    if (sunDir) {   // a bright sun disc where the sun is (equirect u = atan2(x, -z), v = acos(y))
      var sd = new T.Vector3().fromArray(sunDir).normalize(), u = (Math.atan2(sd.x, -sd.z) / (Math.PI * 2) + 0.5) * 512, v = Math.acos(sd.y) / Math.PI * 256;
      var rg = x.createRadialGradient(u, v, 0, u, v, 40); rg.addColorStop(0, 'rgba(255,250,230,1)'); rg.addColorStop(0.15, 'rgba(255,220,160,.9)'); rg.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = rg; x.fillRect(u - 40, v - 40, 80, 80);
    }
    var tex = new T.CanvasTexture(c); tex.mapping = T.EquirectangularReflectionMapping; tex.encoding = T.sRGBEncoding;
    var pm = new T.PMREMGenerator(R); pm.compileEquirectangularShader(); var env = pm.fromEquirectangular(tex).texture; pm.dispose();
    return { env: env, bg: tex };
  }

  /* ── per-pixel procedural detail (GPU) ─────────────────────────────────────────────────────────────────
     Instead of small painted textures that blur up close, every pixel computes its own surface from layered
     noise in WORLD space (fractal Brownian motion, domain warping, cellular/Voronoi noise), so detail never
     runs out however close you get: grass with blade streaks and dry patches, soil with pebbles and grit,
     wood grain with growth rings, woven canvas threads, bark, leaf clusters, brushed metal. Each pixel also
     bends its normal from the same height field (screen-space derivative bump mapping), so the light and the
     shadows rake across the tiny relief exactly like a real surface. Detail fades out with distance before it
     can shimmer (the derivative tells each pixel how much world it covers). No downloads, no texture memory. */
  var NOISE = [
    'float tmH31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }',
    'float tmN3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(tmH31(i), tmH31(i + vec3(1,0,0)), f.x), mix(tmH31(i + vec3(0,1,0)), tmH31(i + vec3(1,1,0)), f.x), f.y),',
    '             mix(mix(tmH31(i + vec3(0,0,1)), tmH31(i + vec3(1,0,1)), f.x), mix(tmH31(i + vec3(0,1,1)), tmH31(i + vec3(1,1,1)), f.x), f.y), f.z); }',
    'float tmFbm(vec3 p, int oct){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { if (i >= oct) break; s += a * tmN3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }',
    'vec2 tmVor(vec3 p){ vec3 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0;',
    '  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 g = vec3(float(x), float(y), float(z)), o = vec3(tmH31(i + g), tmH31(i + g + 7.1), tmH31(i + g + 3.3));',
    '    float dd = length(g + o - f); if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd; } return vec2(d1, d2); }'
  ].join('\n');
  // each kind: albedo multiplier (rgb), roughness, height (for the bump) — p = world position (m), n = world normal, base = material colour
  var KINDS = {
    grass: 'float tLf = tmFbm(tP * 0.08, 4), tMf = tmFbm(tP * 0.9, 3), tSt = tmN3(vec3(tP.x * 38.0, tP.y * 4.0, tP.z * 38.0));' +
      'vec3 tG1 = vec3(0.20, 0.34, 0.10), tG2 = vec3(0.33, 0.47, 0.14), tDry = vec3(0.55, 0.50, 0.26), tSoil = vec3(0.26, 0.20, 0.13);' +
      'tCol = mix(tG1, tG2, tMf); tCol = mix(tCol, tDry, smoothstep(0.55, 0.78, tLf) * 0.75); tCol = mix(tCol, tSoil, smoothstep(0.68, 0.9, tmFbm(tP * 0.35 + 4.0, 3)) * 0.6);' +
      'tCol *= 0.88 + 0.2 * tSt * tFade; tRough = 0.95; tH = tSt * 0.4 * tFade2 + tMf * 0.4;',
    soil: 'vec3 tW = tP + vec3(tmFbm(tP * 0.9, 2), 0.0, tmFbm(tP * 0.9 + 5.0, 2)) * 0.5; vec2 tV = tmVor(tW * 2.2); float tKeep = step(0.62, tmH31(floor(tW * 2.2)));' +
      'float tPb = smoothstep(0.34, 0.02, tV.x) * tKeep; float tGr0 = tmN3(tP * 24.0); float tLf = tmFbm(tP * 0.25, 4); float tRt = tmFbm(vec3(tP.x * 0.6, 0.0, tP.z * 6.0), 3);' +
      'tCol = mix(vec3(0.40, 0.31, 0.21), vec3(0.52, 0.42, 0.29), tLf); tCol = mix(tCol, vec3(0.33, 0.26, 0.18), smoothstep(0.55, 0.75, tRt) * 0.35);' +
      'float tPF = 1.0 - smoothstep(0.08, 0.3, length(fwidth(tW)) * 2.2); tPb *= tPF; tCol = mix(tCol, mix(vec3(0.52, 0.48, 0.42), vec3(0.44, 0.39, 0.32), tmH31(floor(tW * 2.2) + 3.0)), tPb * 0.55); tCol *= 0.92 + 0.12 * tGr0 * tFade;' +
      'tRough = 0.93 - tPb * 0.2; tH = tPb * 0.35 + tGr0 * 0.15 * tFade2 + tLf * 0.25;',
    wood: 'vec3 tQ = tP; float tW0 = tmFbm(vec3(tQ.x * 7.0, tQ.y * 0.5, tQ.z * 7.0), 4); float tGrain = tmFbm(vec3(tQ.x * 40.0, tQ.y * 2.0, tQ.z * 40.0), 2); float tRing = tW0;' +
      'tCol = mix(vec3(0.60, 0.41, 0.24), vec3(0.34, 0.21, 0.11), clamp(smoothstep(0.3, 0.75, tW0) * 0.8 + (tGrain - 0.5) * 0.35 * tFade, 0.0, 1.0));' +
      'tRough = 0.45 + (tGrain - 0.5) * 0.2 * tFade; tH = tW0 * 0.3 + tGrain * 0.4 * tFade2;',
    canvas: 'vec3 tA = abs(tN); vec2 tUvw = tA.x > tA.y && tA.x > tA.z ? tP.zy : (tA.y > tA.z ? tP.xz : tP.xy); float tWa = sin(tUvw.x * 520.0) * 0.5 + 0.5, tWb = sin(tUvw.y * 520.0) * 0.5 + 0.5;' +
      'float tWeave = mix(tWa, tWb, step(0.5, fract(floor(tUvw.x * 83.0) * 0.5 + floor(tUvw.y * 83.0) * 0.5))); float tStain = tmFbm(tP * 0.7, 4), tDust = smoothstep(0.6, 0.0, tP.y) * 0.25;' +
      'tCol = tBase * (0.86 + 0.18 * tWeave * tFade) * (1.0 - smoothstep(0.55, 0.85, tStain) * 0.18) * (1.0 - tDust); tRough = 0.85 + tWeave * 0.1 * tFade; tH = tWeave * tFade2;',
    bark: 'float tRr = tmFbm(vec3(tP.x * 9.0, tP.y * 1.2, tP.z * 9.0), 5); float tCr = smoothstep(0.35, 0.5, abs(tmN3(vec3(tP.x * 14.0, tP.y * 2.0, tP.z * 14.0)) - 0.5) * 2.0);' +
      'tCol = mix(vec3(0.20, 0.14, 0.09), vec3(0.42, 0.33, 0.24), tRr) * (0.7 + 0.3 * tCr); tRough = 0.95; tH = tRr * 0.7 + tCr * 0.6;',
    foliage: 'vec2 tV = tmVor(tP * 2.4); float tLf = tmFbm(tP * 1.3, 4); float tLeaf = mix(0.5, smoothstep(0.55, 0.15, tV.x), 1.0 - smoothstep(0.05, 0.25, length(fwidth(tmPW)) * 2.4));' +
      'tCol = mix(vec3(0.10, 0.22, 0.07), vec3(0.30, 0.46, 0.14), tLf * 0.7 + tLeaf * 0.4); tCol = mix(tCol, vec3(0.50, 0.55, 0.20), smoothstep(0.7, 0.9, tLf) * 0.4); tRough = 0.75; tH = tLeaf;',
    metal: 'float tBr = tmN3(vec3(tP.x * 2.0, tP.y * 400.0, tP.z * 2.0)); float tSc = smoothstep(0.985, 1.0, tmN3(tP * vec3(30.0, 3.0, 30.0))); tCol = tBase * (0.92 + 0.12 * tBr * tFade); tRough = clamp(tRB + (tBr - 0.5) * 0.12 * tFade + tSc * 0.2 * tFade, 0.05, 1.0); tH = 0.0;',
    rock: 'float tRr = tmFbm(tP * 1.6, 5); vec2 tV = tmVor(tP * 2.0); float tCr = smoothstep(0.08, 0.0, tV.y - tV.x);' +
      'tCol = mix(vec3(0.34, 0.32, 0.30), vec3(0.58, 0.55, 0.50), tRr) * (1.0 - tCr * 0.5); tCol = mix(tCol, vec3(0.30, 0.36, 0.20), smoothstep(0.6, 0.85, tmFbm(tP * 0.8 + 3.0, 3)) * max(0.0, tN.y) * 0.7); tRough = 0.88; tH = tRr - tCr * 0.8;'
  };
  function proc(T, mat, kind, o) {
    o = o || {}; var body = KINDS[kind]; if (!body) return mat;
    var amp = o.bump == null ? ({ grass: 0.035, soil: 0.018, wood: 0.02, canvas: 0.012, bark: 0.08, foliage: 0.05, metal: 0.008, rock: 0.07 }[kind] || 0.03) : o.bump, freqRef = { grass: 38, soil: 60, wood: 40, canvas: 520, bark: 14, foliage: 2.4, metal: 400, rock: 2 }[kind] || 20;
    var prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
    mat.extensions = Object.assign({}, mat.extensions || {}, { derivatives: true });
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev(sh, r);
      sh.vertexShader = 'varying vec3 tmPW; varying vec3 tmNW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  tmPW = (modelMatrix * vec4(transformed, 1.0)).xyz; tmNW = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = 'varying vec3 tmPW; varying vec3 tmNW;\n' + NOISE + '\n' + sh.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\n  vec3 tP = tmPW * ' + (o.scale || 1).toFixed(3) + ', tN = normalize(tmNW), tBase = diffuseColor.rgb, tCol = tBase; float tRough = 0.8, tRB = roughness, tH = 0.0;\n'
          + '  float tPx = length(fwidth(tmPW)) * ' + (freqRef * (o.scale || 1)).toFixed(1) + '; float tFade = 1.0 - smoothstep(0.12, 0.5, tPx); float tFade2 = tFade * tFade;\n  ' + body + '\n'
          + '  diffuseColor.rgb = ' + (kind === 'canvas' || kind === 'metal' ? 'tCol' : (o.tint ? 'tCol * tBase' : 'tCol')) + ';')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = tRough;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  { vec3 tDx = dFdx(-vViewPosition), tDy = dFdy(-vViewPosition); float tHx = dFdx(tH), tHy = dFdy(tH);'
          + ' vec3 tR1 = cross(tDy, normal), tR2 = cross(normal, tDx); float tDet = dot(tDx, tR1); vec3 tGr0 = sign(tDet) * (tHx * tR1 + tHy * tR2);'
          + ' normal = normalize(abs(tDet) * normal - tGr0 * ' + (amp * 40).toFixed(4) + '); }');
    };
    mat.customProgramCacheKey = function () { return prevKey + '|proc-' + kind + (o.tint ? 't' : '') + (o.scale || 1); };
    mat.needsUpdate = true; return mat;
  }

  /* ── grass blades: tens of thousands of wind-swept blades on a tile that follows the camera (GPU-wrapped,
        so they never need to be moved on the CPU). A top-down mask canvas says where grass may grow. ── */
  function grassField(T, sc, o) {
    var q = quality(), N = o.count || (q === 'high' ? 110000 : q === 'medium' ? 36000 : 0); if (!N) return null;
    var size = o.size || (q === 'high' ? 36 : 26), seg = 4, bw = 0.022, bh = o.height || 0.3;
    var base = new T.BufferGeometry(), pos = [], uv = [], idx = [];
    for (var i = 0; i <= seg; i++) { var t = i / seg, wd = bw * (1 - t * 0.92); pos.push(-wd, t * bh, 0, wd, t * bh, 0); uv.push(0, t, 1, t); if (i < seg) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    base.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); base.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); base.setIndex(idx);
    base.setAttribute('normal', new T.Float32BufferAttribute(pos.map(function (_, k) { return k % 3 === 1 ? 1 : 0; }), 3));
    var g = new T.InstancedBufferGeometry(); g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv; g.attributes.normal = base.attributes.normal;
    var off = new Float32Array(N * 4); for (var k = 0; k < N; k++) { off[k * 4] = (Math.random() - 0.5) * size; off[k * 4 + 1] = (Math.random() - 0.5) * size; off[k * 4 + 2] = Math.random() * Math.PI * 2; off[k * 4 + 3] = 0.6 + Math.random() * 0.8; }
    g.setAttribute('tmOff', new T.InstancedBufferAttribute(off, 4)); g.instanceCount = N;
    var U = { uCenter: { value: new T.Vector2() }, uTime: { value: 0 }, uSize: { value: size }, uMask: { value: o.mask ? new T.CanvasTexture(o.mask) : null }, uMaskB: { value: new T.Vector4().fromArray(o.maskBounds || [-1e4, -1e4, 1e4, 1e4]) } };
    var m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: T.DoubleSide, vertexColors: false });
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute vec4 tmOff; uniform vec2 uCenter; uniform float uTime, uSize; uniform sampler2D uMask; uniform vec4 uMaskB; varying vec3 tmGC; varying float tmGT;\n' + sh.vertexShader.replace('#include <begin_vertex>', [
        'vec3 transformed = vec3(position);',
        'vec2 wp = uCenter + mod(tmOff.xy - uCenter + 0.5 * uSize, uSize) - 0.5 * uSize;',
        'vec2 muv = (wp - uMaskB.xy) / (uMaskB.zw - uMaskB.xy); float ok = (muv.x < 0.0 || muv.y < 0.0 || muv.x > 1.0 || muv.y > 1.0) ? 1.0 : texture2D(uMask, muv).r;',
        'float dist = length(wp - uCenter) / (0.5 * uSize); float sc = tmOff.w * step(0.5, ok) * (1.0 - smoothstep(0.75, 1.0, dist));',
        'float c = cos(tmOff.z), s = sin(tmOff.z); transformed.xz = mat2(c, -s, s, c) * transformed.xz; transformed *= sc;',
        'float t = uv.y; float wv = sin(uTime * 1.9 + wp.x * 0.35 + wp.y * 0.21) * 0.6 + sin(uTime * 3.7 + wp.x * 1.3) * 0.25;',
        'transformed.x += wv * t * t * 0.12 * sc; transformed.z += wv * t * t * 0.06 * sc; transformed.y *= 1.0 - abs(wv) * t * 0.08;',
        'transformed.xz += wp;',
        'float hue = fract(sin(dot(tmOff.xy, vec2(12.9898, 78.233))) * 43758.5453);',
        'tmGC = mix(mix(vec3(0.16, 0.30, 0.07), vec3(0.34, 0.50, 0.13), hue), vec3(0.58, 0.52, 0.25), step(0.88, hue) * 0.8); tmGT = t;'
      ].join('\n'));
      sh.fragmentShader = 'varying vec3 tmGC; varying float tmGT;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = tmGC * (0.45 + 0.75 * tmGT);');
    };
    m.customProgramCacheKey = function () { return 'tm-grass'; };
    var mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = q === 'high'; mesh.castShadow = false; sc.add(mesh);
    return { mesh: mesh, update: function (cx, cz, t) { U.uCenter.value.set(cx, cz); U.uTime.value = t; } };
  }

  /* ── HDR post-processing for High quality: the scene renders to a half-float multisampled buffer; then
        bloom (bright pass + blurred mips), ACES filmic tone mapping, gentle colour grading, vignette, film grain and
        sRGB output in one final pass. (Rendering to a target skips three's own tone mapping, so it's done here.) ── */
  function post(T, R, sc, cam, o) {
    o = o || {}; if (quality() !== 'high' || !R.capabilities.isWebGL2) return null;
    var size = new T.Vector2(); R.getDrawingBufferSize(size); var exp0 = R.toneMappingExposure || 1; R.toneMapping = T.NoToneMapping;   // tone mapping happens in the final pass
    var opt = { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: true };
    var main = T.WebGLMultisampleRenderTarget ? new T.WebGLMultisampleRenderTarget(size.x, size.y, opt) : new T.WebGLRenderTarget(size.x, size.y, opt); if (main.samples !== undefined) main.samples = 4;
    var mk = function (s) { return new T.WebGLRenderTarget(Math.max(1, size.x >> s), Math.max(1, size.y >> s), { type: T.HalfFloatType, depthBuffer: false }); };
    var A = mk(2), B = mk(2), C = mk(3), Dd = mk(3);
    var quad = new T.Mesh(new T.PlaneGeometry(2, 2)), pscene = new T.Scene(), ocam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; pscene.add(quad);
    var VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    var bright = new T.ShaderMaterial({ uniforms: { tSrc: { value: null }, uThr: { value: o.threshold || 1.6 } }, vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: 'uniform sampler2D tSrc; uniform float uThr; varying vec2 vUv; void main(){ vec3 c = texture2D(tSrc, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(uThr, uThr + 0.8, l), 1.0); }' });
    var blur = new T.ShaderMaterial({ uniforms: { tSrc: { value: null }, uDir: { value: new T.Vector2() } }, vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: 'uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv; void main(){ vec3 s = texture2D(tSrc, vUv).rgb * 0.227027; s += texture2D(tSrc, vUv + uDir * 1.3846).rgb * 0.316216; s += texture2D(tSrc, vUv - uDir * 1.3846).rgb * 0.316216; s += texture2D(tSrc, vUv + uDir * 3.2308).rgb * 0.070270; s += texture2D(tSrc, vUv - uDir * 3.2308).rgb * 0.070270; gl_FragColor = vec4(s, 1.0); }' });
    var fin = new T.ShaderMaterial({ uniforms: { tScene: { value: null }, tB1: { value: null }, tB2: { value: null }, uExp: { value: exp0 }, uTime: { value: 0 }, uBloom: { value: o.bloom == null ? 0.35 : o.bloom }, uRes: { value: size.clone() } }, vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: [
        'uniform sampler2D tScene, tB1, tB2; uniform float uExp, uTime, uBloom; uniform vec2 uRes; varying vec2 vUv;',
        'vec3 aces(vec3 x){ x *= uExp * 0.6; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }',
        'vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }',
        'void main(){ vec3 c = texture2D(tScene, vUv).rgb + (texture2D(tB1, vUv).rgb * 0.6 + texture2D(tB2, vUv).rgb * 0.4) * uBloom;',
        '  c = aces(c);',
        '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.08);',               // a touch more colour
        '  c = mix(c, c * vec3(1.03, 1.0, 0.95), 0.6); c = (c - 0.5) * 1.04 + 0.5;',                  // warm grade, gentle contrast
        '  vec2 d = vUv - 0.5; c *= 1.0 - dot(d, d) * 0.55;',                                          // vignette
        '  c = toSRGB(clamp(c, 0.0, 1.0));',
        '  float g = fract(sin(dot(vUv * uRes + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453); c += (g - 0.5) * 0.012;',   // fine film grain (also kills banding)
        '  gl_FragColor = vec4(c, 1.0); }'].join('\n') });
    function pass(mat, target) { quad.material = mat; R.setRenderTarget(target); R.render(pscene, ocam); }
    return {
      render: function (t) {
        R.setRenderTarget(main); R.render(sc, cam);
        bright.uniforms.tSrc.value = main.texture; pass(bright, A);
        blur.uniforms.tSrc.value = A.texture; blur.uniforms.uDir.value.set(1 / A.width, 0); pass(blur, B); blur.uniforms.tSrc.value = B.texture; blur.uniforms.uDir.value.set(0, 1 / A.height); pass(blur, A);
        blur.uniforms.tSrc.value = A.texture; blur.uniforms.uDir.value.set(2 / C.width, 0); pass(blur, Dd); blur.uniforms.tSrc.value = Dd.texture; blur.uniforms.uDir.value.set(0, 2 / C.height); pass(blur, C);
        fin.uniforms.tScene.value = main.texture; fin.uniforms.tB1.value = A.texture; fin.uniforms.tB2.value = C.texture; fin.uniforms.uTime.value = (t || 0) / 1000; pass(fin, null);
      },
      setSize: function () { R.getDrawingBufferSize(size); main.setSize(size.x, size.y); A.setSize(size.x >> 2, size.y >> 2); B.setSize(size.x >> 2, size.y >> 2); C.setSize(size.x >> 3, size.y >> 3); Dd.setSize(size.x >> 3, size.y >> 3); fin.uniforms.uRes.value.copy(size); },
      dispose: function () { [main, A, B, C, Dd].forEach(function (x) { x.dispose(); }); [bright, blur, fin].forEach(function (x) { x.dispose(); }); quad.geometry.dispose(); }
    };
  }

  function apply(T, R, sc, o) {
    o = o || {}; var q = quality();
    R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = o.exposure || 1.05;
    R.setPixelRatio(Math.min(q === 'high' ? 2 : q === 'medium' ? 1.25 : 1, w.devicePixelRatio || 1));
    var sunDir = o.sunDir || [-0.55, 0.42, -0.72];
    var S = skyEnv(T, R, o.sky, sunDir); sc.environment = q === 'low' ? null : S.env; if (o.background !== false) sc.background = S.bg;
    var sun = new T.DirectionalLight(o.sunColor || 0xffd2a0, o.sunIntensity || 2.2), span = o.shadowSpan || (q === 'high' ? 28 : 20);
    sun.position.set(sunDir[0] * 60, sunDir[1] * 60, sunDir[2] * 60);
    if (q !== 'low') { R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; sun.castShadow = true;
      var sz = q === 'high' ? 2048 : 1024; sun.shadow.mapSize.set(sz, sz); var C = sun.shadow.camera; C.left = -span; C.right = span; C.top = span; C.bottom = -span; C.near = 1; C.far = 160;
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = q === 'high' ? 3 : 2; }
    sc.add(sun); sc.add(sun.target);
    var off = new T.Vector3(sunDir[0] * 60, sunDir[1] * 60, sunDir[2] * 60);
    return {
      q: q, sun: sun, env: S.env, shadows: q !== 'low',
      /** per-pixel procedural surface on any MeshStandardMaterial: 'grass' | 'soil' | 'wood' | 'canvas' | 'bark' | 'foliage' | 'metal' | 'rock' */
      proc: function (mat, kind, opts) { return q === 'low' ? mat : proc(T, mat, kind, opts); },
      /** wind-swept grass blades (mask canvas: white = grass; maskBounds: [x0, z0, x1, z1] in world metres) */
      grass: function (opts) { return grassField(T, sc, opts || {}); },
      /** HDR bloom + filmic grade pipeline (High only) — call post.render(t) instead of renderer.render */
      post: function (cam, opts) { return post(T, R, sc, cam, opts); },
      /** keep the shadow box centred on the player (snapped to texels so shadows don't shimmer) */
      follow: function (x, z) { var step = span * 2 / (sun.shadow.mapSize.x || 1024) * 4; x = Math.round(x / step) * step; z = Math.round(z / step) * step; sun.position.set(x + off.x, off.y, z + off.z); sun.target.position.set(x, 0, z); sun.target.updateMatrixWorld(); },
      /** canvas / photo textures carry sRGB colours */
      srgb: function (t) { if (t) t.encoding = T.sRGBEncoding; return t; },
      /** a cut gem: refraction + mirror-like facets reflecting the sky */
      gem: function (color) { if (q === 'low') return new T.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.25, metalness: 0.3, roughness: 0.05 });
        return new T.MeshPhysicalMaterial({ color: color, metalness: 0, roughness: 0.04, transmission: 0.4, transparent: true, opacity: 1, clearcoat: 1, clearcoatRoughness: 0.02, reflectivity: 0.9, envMapIntensity: 2.6, emissive: color, emissiveIntensity: 0.22 }); },
      /** polished metal (finials, frames, jewelry) */
      metal: function (color, rough) { return new T.MeshStandardMaterial({ color: color, metalness: 1, roughness: rough == null ? 0.22 : rough, envMapIntensity: 1.4 }); },
      /** woven cloth: a fine bump so canvas catches the light */
      clothBump: (function () { var t = null; return function () { if (t) return t; var c = d.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 64, 64);
        for (var i = 0; i < 64; i += 2) { x.fillStyle = i % 4 ? '#8a8a8a' : '#747474'; x.fillRect(i, 0, 1, 64); x.fillStyle = i % 4 ? '#787878' : '#8c8c8c'; x.fillRect(0, i, 64, 1); }
        t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(8, 8); return t; }; })(),
      /** cast + receive on every mesh under an object (skip sprites / basic materials) */
      shade: function (obj, cast, recv) { if (q === 'low') return obj; obj.traverse(function (m) { if (m.isMesh && !(m.material && m.material.isMeshBasicMaterial)) { if (cast) m.castShadow = true; if (recv) m.receiveShadow = true; } }); return obj; }
    };
  }
  w.TMRealism = { apply: apply, quality: quality, cycle: cycle, label: function () { return LABEL[quality()]; } };
})(window, document);
