/* ─────────────────────────────────────────────────────────────────────────────
 * 🌳 GOD'S EYE VIEW — real trees (SeedThree species models, instanced on the GPU)
 *
 * The trees nearest the plot are real procedurally-grown species models from SeedThree
 * (github.com/SkyeShark/SeedThree, MIT): Weber–Penn branching for broadleaves & conifers, an L-system
 * for desert plants, with the project's real bark and leaf textures (broadleaf cards carry twigs of the
 * species' actual leaves). scripts/build-trees.mjs turns them into small .glb files in trees/.
 * Here every species variant becomes ONE Cesium model drawing all of its trees at once
 * (EXT_mesh_gpu_instancing), with a custom shader for:
 *   • wind — the whole crown bends from the base with the live wind speed & direction, gusting, and
 *     every leaf card flutters
 *   • the season — leaves turn the species' real autumn colours at their own pace, drop card by card
 *     in late autumn (bare branches in winter), flush light green in spring, fruit trees blossom
 *   • snow resting on upward-facing branches and needles when the live weather says so
 * Trees further out stay on the lighter procedural trees in godseye-flora.js.
 * ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';
  var C = w.Cesium;
  var BASE = './trees/';

  // flora species (godseye-flora.js) → SeedThree models
  var MAP = {
    douglasfir: 'douglasFir', spruce: 'douglasFir', subalpinefir: 'douglasFir', hemlock: 'douglasFir', redcedar: 'douglasFir', bluespruce: 'douglasFir',
    blackspruce: 'douglasFir', whitepine: 'pine', larch: 'douglasFir', conifer: 'douglasFir',
    ponderosa: 'pine', lodgepole: 'pine', loblolly: 'loblolly',
    oak: 'whiteOak', maple: 'redMaple', bigleafmaple: 'redMaple', cottonwood: 'tulipPoplar', aspen: 'quakingAspen', birch: 'paperBirch',
    alder: 'americanBeech', beech: 'americanBeech', ash: 'sweetgum', honeylocust: 'sweetgum', deciduous: 'sweetgum', sycamore: 'americanSycamore',
    crabapple: 'apple', pear: 'cherry',
    joshua: 'joshuaTree', saguaro: 'saguaro', creosote: 'creosote', sagebrush: 'sagebrush', rabbitbrush: 'sagebrush', chaparral: 'blackbrush',
    willow: 'apple', bush: 'cherry', juniperbush: 'creosote', mesquite: 'creosote', paloverde: 'creosote',   // shrubs: small multi-stem woody plants
    // nearest look-alikes for species without their own model (palms are left out rather than shown as the wrong tree)
    juniper: 'douglasFir', liveoak: 'whiteOak', magnolia: 'americanBeech', eucalyptus: 'tulipPoplar', tropical: 'sweetgum', acacia: 'apple',
  };
  var _man = null;
  function manifest() { return _man || (_man = fetch(BASE + 'manifest.json').then(function (r) { if (!r.ok) throw new Error('trees ' + r.status); return r.json(); }).catch(function (e) { console.warn('[GEV] tree library unavailable', e); return null; })); }
  var _glb = {};
  function glb(file) { return _glb[file] || (_glb[file] = fetch(BASE + file).then(function (r) { if (!r.ok) throw new Error(file + ' ' + r.status); return r.arrayBuffer(); })); }

  /** Add EXT_mesh_gpu_instancing (+ per-instance feature ids) to a template .glb → new .glb bytes. */
  function instanced(ab, inst) {
    var dv = new DataView(ab), jl = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 20, jl)));
    var binOff = 20 + jl + 8, binLen = dv.getUint32(20 + jl, true), bin = new Uint8Array(ab, binOff, binLen);
    var n = inst.length, T = new Float32Array(n * 3), R = new Float32Array(n * 4), S = new Float32Array(n * 3), F = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var t = inst[i]; T[i * 3] = t.x; T[i * 3 + 1] = t.y; T[i * 3 + 2] = t.z;
      // yaw about +Y, plus a slight natural lean
      var hy = t.yaw / 2, lx = (t.lean || 0) / 2, qy = [0, Math.sin(hy), 0, Math.cos(hy)], qx = [Math.sin(lx), 0, 0, Math.cos(lx)];
      R[i * 4] = qy[3] * qx[0]; R[i * 4 + 1] = qy[1] * qx[3]; R[i * 4 + 2] = -qy[1] * qx[0]; R[i * 4 + 3] = qy[3] * qx[3];
      S[i * 3] = t.s * (t.sx || 1); S[i * 3 + 1] = t.s; S[i * 3 + 2] = t.s * (t.sx || 1); F[i] = i;
    }
    var pad = function (k) { return (4 - (k % 4)) % 4; };
    var off = binLen + pad(binLen), parts = [bin, new Uint8Array(pad(binLen))], add = function (arr, type, count) {
      var b = new Uint8Array(arr.buffer); json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length });
      json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5126, count: count, type: type });
      parts.push(b); off += b.length; return json.accessors.length - 1;
    };
    var aT = add(T, 'VEC3', n), aR = add(R, 'VEC4', n), aS = add(S, 'VEC3', n), aF = add(F, 'SCALAR', n);
    json.buffers[0].byteLength = off;
    json.nodes.forEach(function (nd) {
      nd.extensions = nd.extensions || {};
      nd.extensions.EXT_mesh_gpu_instancing = { attributes: { TRANSLATION: aT, ROTATION: aR, SCALE: aS, _FEATURE_ID_0: aF } };
      nd.extensions.EXT_instance_features = { featureIds: [{ featureCount: n, attribute: 0 }] };
    });
    json.extensionsUsed = (json.extensionsUsed || []).concat(['EXT_mesh_gpu_instancing', 'EXT_instance_features']);
    var jb = new TextEncoder().encode(JSON.stringify(json)), jp = pad(jb.length), total = 12 + 8 + jb.length + jp + 8 + off;
    var out = new Uint8Array(total), o = new DataView(out.buffer);
    o.setUint32(0, 0x46546c67, true); o.setUint32(4, 2, true); o.setUint32(8, total, true);
    o.setUint32(12, jb.length + jp, true); o.setUint32(16, 0x4e4f534a, true); out.set(jb, 20); for (var p = 0; p < jp; p++) out[20 + jb.length + p] = 0x20;
    var q = 20 + jb.length + jp; o.setUint32(q, off, true); o.setUint32(q + 4, 0x004e4942, true); q += 8;
    parts.forEach(function (b) { out.set(b, q); q += b.length; });
    return out;
  }

  /** Average leaf state for a species today: how far the autumn turn has gone, how many leaves remain, blossom. */
  function phenology(sp, se, snowy) {
    var r = { turn: 0, dens: 1, bloom: 0, green: 0 };
    if (sp.ev || se.tropical) { if (sp.bloom && se.doy > se.fallStart - 25 && se.doy < se.fallPeak + 10) r.bloom = 0.6; return r; }
    var d = se.doy, late = (sp.early || 0) + (sp.late || 0);
    if (d < se.leafOut + (sp.late || 0) * 0.5) { r.dens = 0; return r; }
    if (d < se.leafOut + 14) { r.dens = 0.35 + 0.65 * (d - se.leafOut) / 14; r.green = 1 - (d - se.leafOut) / 14; if (sp.blossom) r.bloom = 0.9; return r; }
    if (sp.blossom && d < se.bloomEnd) { r.bloom = 0.6; return r; }
    if (d < se.fallStart + late) return r;
    if (d < se.fallPeak + late) { r.turn = (d - se.fallStart - late) / Math.max(1, se.fallPeak - se.fallStart); return r; }
    r.turn = 1; r.dens = Math.max(sp.marcescent ? 0.35 : 0, 1 - (d - se.fallPeak - late) / Math.max(1, se.leafDrop - se.fallPeak) * 0.95);
    if (d > se.leafDrop + late + 10) r.dens = sp.marcescent ? 0.3 : 0;
    return r;
  }

  function shader(wx, sp, ph, snow) {
    var to = ((wx ? wx.windFrom : 270) + 180) * Math.PI / 180, ms = wx ? wx.wind : 3, gust = wx ? Math.max(ms, wx.gust || ms) : 5;
    var amp = Math.min(2.6, 0.25 + ms * 0.12 + (gust - ms) * 0.05);
    var fall = sp && sp.fall ? sp.fall : [[0.78, 0.6, 0.2]], fa = fall[0], fb = fall[Math.min(fall.length - 1, 1)], bl = (sp && (sp.blossom || sp.bloom)) || [1, 1, 1];
    var U = C.UniformType;
    return new C.CustomShader({
      uniforms: {
        u_time: { type: U.FLOAT, value: 0 },
        u_wind: { type: U.VEC3, value: new C.Cartesian3(Math.sin(to), -Math.cos(to), amp) },   // glTF space: +x east, −z north
        u_turn: { type: U.FLOAT, value: ph.turn }, u_dens: { type: U.FLOAT, value: ph.dens }, u_fresh: { type: U.FLOAT, value: ph.green || 0 },
        u_fallA: { type: U.VEC3, value: new C.Cartesian3(fa[0], fa[1], fa[2]) }, u_fallB: { type: U.VEC3, value: new C.Cartesian3(fb[0], fb[1], fb[2]) },
        u_bloom: { type: U.VEC3, value: new C.Cartesian3(bl[0], bl[1], bl[2]) }, u_bloomA: { type: U.FLOAT, value: ph.bloom || 0 },
        u_snow: { type: U.FLOAT, value: snow ? 1 : 0 },
      },
      varyings: { v_rnd: C.VaryingType.FLOAT },
      vertexShaderText: [
        'void vertexMain(VertexInput vsInput, inout czm_modelVertexOutput vsOutput) {',
        '  float id = a_instanceFeatureId_0;                    // per-tree id (instance feature id attribute)',
        '  float r = fract(sin(id * 12.9898 + 0.731) * 43758.5453);',
        '  v_rnd = r;',
        '  vec2 tr = vsInput.attributes.tree;                 // x: leaf-card seed (0 = bark) · y: height fraction up the plant',
        '  float t = u_time * (0.9 + 0.25 * r);',
        '  float g = 0.55 + 0.45 * sin(t * 0.29 + r * 9.0);',
        '  float s = sin(t * 1.35 + r * 6.283) * 0.6 + sin(t * 2.25 + r * 3.1) * 0.22;',
        '  float k = tr.y * tr.y * u_wind.z * 0.55;',
        '  vec3 p = vsOutput.positionMC;',
        '  p.xz += (u_wind.xy * (s * 0.55 + 0.55) + vec2(-u_wind.y, u_wind.x) * cos(t * 1.07 + r * 4.0) * 0.22) * g * k;',
        '  if (tr.x > 0.0) p += vec3(sin(t * 5.3 + tr.x * 61.0), cos(t * 4.4 + tr.x * 37.0) * 0.6, sin(t * 4.9 + tr.x * 23.0)) * 0.045 * u_wind.z * (0.4 + tr.y);',
        '  vsOutput.positionMC = p;',
        '}'].join('\n'),
      fragmentShaderText: [
        'void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) {',
        '  vec2 tr = fsInput.attributes.tree; float r = v_rnd;',
        '  if (tr.x > 0.0) {',
        '    float dens = u_dens + (r - 0.5) * 0.4 * step(0.01, u_dens) * step(u_dens, 0.99);',
        '    if (fract(tr.x * 7.31 + r * 3.7) > dens) discard;                         // leaf drop, card by card',
        '    vec3 base = material.diffuse; float lum = dot(base, vec3(0.3, 0.59, 0.11));',
        '    float turn = clamp(u_turn * 1.25 + (r - 0.5) * 0.7 + (fract(tr.x * 3.3) - 0.5) * 0.3, 0.0, 1.0) * step(0.001, u_turn);',
        '    vec3 fall = mix(u_fallA, u_fallB, step(0.5, fract(r * 5.3 + tr.x))) * (0.45 + lum * 1.6);',
        '    material.diffuse = mix(base, fall, turn);',
        '    material.diffuse = mix(material.diffuse, material.diffuse * vec3(1.15, 1.25, 0.85) + 0.04, u_fresh);   // spring flush: light yellow-green',
        '    material.diffuse = mix(material.diffuse, u_bloom * (0.55 + lum), u_bloomA * step(0.45, fract(tr.x * 13.7 + r)));',
        '  }',
        '  if (u_snow > 0.0) {',
        '    vec3 nW = normalize(czm_inverseViewRotation * fsInput.attributes.normalEC);',
        '    float up = dot(nW, normalize(fsInput.attributes.positionWC));',
        '    material.diffuse = mix(material.diffuse, vec3(0.93, 0.95, 0.98), smoothstep(0.35, 0.75, up) * 0.85 * u_snow);',
        '  }',
        '}'].join('\n'),
    });
  }

  /**
   * Plant real trees. list: [{ lng, lat, h (ground, m), H (tree height, m), sp (flora species) }].
   * Returns a promise of the ids it planted (the rest fall back to procedural trees).
   */
  function plant(world, list, se, wx) {
    return manifest().then(function (man) {
      if (!man || !list.length) return {};
      var groups = {}, done = {}, ENU = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(world.lng, world.lat, 0));
      var M = 111320, mLng = world.mLng, rnd = function (a, b) { var x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
      var LO_D = world.mobile ? 90 : 190;
      list.forEach(function (t, i) {
        var key = MAP[t.sp.id], ent = key && man.species[key]; if (!ent || !ent.variants.length) return;
        var u = rnd(t.lng * 1e4, t.lat * 1e4), v = ent.variants[Math.floor(u * ent.variants.length) % ent.variants.length];
        var lo = v.lo && t.d > LO_D, file = lo ? v.lo : v.file, vh = lo ? (v.loH || v.h) : v.h;   // lighter model further out
        var gk = key + '|' + file; (groups[gk] = groups[gk] || { key: key, v: { file: file, h: vh }, sp: t.sp, inst: [], lo: lo });
        var e = (t.lng - world.lng) * mLng, n = (t.lat - world.lat) * M, s = Math.max(0.15, t.H / vh);
        // crown spread matched to the crown measured in the satellite photo, so the 3D tree sits right over its photo footprint
        var sx = t.r && v.r ? Math.max(0.55, Math.min(1.5, t.r / (v.r * s))) : 0.88 + rnd(e, n) * 0.24;
        groups[gk].inst.push({ x: e, y: t.h - 0.25, z: -n, yaw: u * Math.PI * 2 * 7.3 % (Math.PI * 2), lean: (rnd(n, e) - 0.5) * 0.05, s: s, sx: sx });
        done[i] = 1;
      });
      world._treeGroups = groups;
      var snow = wx && wx.snowDepth > 0.03, shaders = [];
      var jobs = Object.keys(groups).map(function (gk) {
        var g = groups[gk];
        return glb(g.v.file).then(function (ab) {
          var cs = shader(wx, g.sp, phenology(g.sp, se, snow), snow || (se.winter && /fir|spire|ponderosa|lodgepole/.test(g.sp.shape) && world.o.groundH > 1600));
          return C.Model.fromGltfAsync({ gltf: instanced(ab, g.inst), basePath: new C.Resource({ url: new URL(BASE + g.v.file, location.href).href }),
            modelMatrix: ENU, customShader: cs, shadows: world.mobile || g.lo ? C.ShadowMode.DISABLED : C.ShadowMode.ENABLED,   // only the near trees cast shadows (cost)
            backFaceCulling: false, incrementallyLoadTextures: true }).then(function (model) {
            world.add(model); models.push(model); (world.models = world.models || []).push(model); shaders.push(cs); return g.inst.length;
          });
        }).catch(function (e) { console.warn('[GEV] tree model', gk, e); g.failed = true; return 0; });
      });
      // safety net: if a GPU can't compile the tree shader, drop the tree models instead of stopping the whole view
      var models = [];
      if (!world._treeGuard) {
        world._treeGuard = true;
        try { world.v.cesiumWidget.showRenderLoopErrors = false; } catch (_) {}
        world.s.renderError.addEventListener(function (sc, err) {
          console.warn('[GEV] render error — removing tree models', err);
          models.forEach(function (m) { try { world.s.primitives.remove(m); } catch (_) {} }); models.length = 0;
          try { world.v.useDefaultRenderLoop = true; } catch (_) {}
        });
      }
      var t0 = performance.now();
      world.s.preRender.addEventListener(function () { var t = (performance.now() - t0) / 1000; for (var i = 0; i < shaders.length; i++) shaders[i].setUniform('u_time', t); });
      return Promise.all(jobs).then(function (counts) {
        // trees whose model failed to load fall back to procedural ones
        Object.keys(groups).forEach(function (gk) { if (groups[gk].failed) list.forEach(function (t, i) { if (MAP[t.sp.id] && groups[gk].key === MAP[t.sp.id]) delete done[i]; }); });
        world.stats.realTrees = counts.reduce(function (a, b) { return a + b; }, 0); world.stats.treeModels = Object.keys(groups).length;
        return done;
      });
    });
  }

  w.GEVTrees = { plant: plant, has: function (id) { return !!MAP[id]; }, map: MAP, phenology: phenology };
})(window);
