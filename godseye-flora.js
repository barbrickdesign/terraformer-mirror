/* ─────────────────────────────────────────────────────────────────────────────
 * 🌲 GOD'S EYE VIEW — regional flora (trees & plants that really grow there)
 *
 * Picks the species that actually grow at a plot from its biome (latitude / longitude / elevation), the local
 * setting (riverbank, town, mapped forest, open dry land) and the tone of the canopy in the satellite photo
 * (dark blue-green crowns lean conifer). Each species has its real height range, crown shape and growth habit:
 *   Rockies: Douglas-fir, ponderosa pine (orange bark, open crown), lodgepole, western larch (turns gold in
 *   October, bare in winter), Engelmann spruce & subalpine fir up high, cottonwood & willow on the rivers,
 *   aspen groves, sagebrush & rabbitbrush (yellow bloom in fall) on dry ground; deserts: saguaro, Joshua tree,
 *   palo verde, mesquite, creosote; the East: oaks, maples (red in fall), birch, white pine; the South: loblolly
 *   pine, live oak, palmetto; coasts & tropics: palms, eucalyptus …
 * Phenology follows the real calendar for the plot's hemisphere and latitude: leaf-out and spring blossom,
 * summer green, the autumn turn (species-specific colours, then leaf drop) and bare winter branches, with snow
 * dusting conifers in cold places. Species grow in natural patches (groves), not salt-and-pepper.
 * ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';

  function hash2(a, b) { var h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x27d4eb2f); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }

  /* ── species: shape, real height range (m), colours (summer / autumn / spring) ── */
  var S = {
    douglasfir:   { shape: 'fir',       h: [15, 40], crown: [0.16, 0.29, 0.17], trunk: [0.30, 0.22, 0.16], ev: 1 },
    ponderosa:    { shape: 'ponderosa', h: [15, 35], crown: [0.24, 0.36, 0.18], trunk: [0.56, 0.34, 0.20], ev: 1 },
    lodgepole:    { shape: 'lodgepole', h: [12, 26], crown: [0.20, 0.33, 0.17], trunk: [0.40, 0.31, 0.24], ev: 1 },
    spruce:       { shape: 'spire',     h: [15, 35], crown: [0.16, 0.30, 0.24], trunk: [0.32, 0.25, 0.20], ev: 1 },
    bluespruce:   { shape: 'spire',     h: [9, 20],  crown: [0.32, 0.44, 0.44], trunk: [0.32, 0.25, 0.20], ev: 1 },
    subalpinefir: { shape: 'spire',     h: [10, 22], crown: [0.14, 0.27, 0.17], trunk: [0.36, 0.33, 0.30], ev: 1, slim: 0.75 },
    larch:        { shape: 'fir',       h: [15, 35], crown: [0.36, 0.52, 0.22], trunk: [0.42, 0.28, 0.20], fall: [[0.86, 0.68, 0.20], [0.80, 0.60, 0.17], [0.90, 0.74, 0.28]], conifer: 1, late: 12 },
    whitepine:    { shape: 'fir',       h: [15, 35], crown: [0.20, 0.34, 0.21], trunk: [0.35, 0.28, 0.22], ev: 1 },
    hemlock:      { shape: 'spire',     h: [15, 40], crown: [0.14, 0.27, 0.16], trunk: [0.36, 0.26, 0.20], ev: 1 },
    redcedar:     { shape: 'fir',       h: [15, 40], crown: [0.18, 0.31, 0.15], trunk: [0.45, 0.28, 0.20], ev: 1 },
    blackspruce:  { shape: 'spire',     h: [6, 15],  crown: [0.12, 0.22, 0.15], trunk: [0.30, 0.25, 0.20], ev: 1, slim: 0.6 },
    loblolly:     { shape: 'lodgepole', h: [18, 32], crown: [0.22, 0.34, 0.16], trunk: [0.42, 0.30, 0.22], ev: 1, wide: 1.6 },
    juniper:      { shape: 'round',     h: [3, 9],   crown: [0.24, 0.32, 0.22], trunk: [0.42, 0.33, 0.26], ev: 1, wide: 0.7 },
    cottonwood:   { shape: 'round',     h: [15, 28], crown: [0.28, 0.44, 0.18], trunk: [0.42, 0.40, 0.36], fall: [[0.80, 0.68, 0.22], [0.74, 0.60, 0.18], [0.68, 0.62, 0.24], [0.58, 0.56, 0.22]], wide: 1.15, late: 6 },
    aspen:        { shape: 'oval',      h: [8, 20],  crown: [0.33, 0.50, 0.20], trunk: [0.86, 0.86, 0.80], fall: [[0.96, 0.78, 0.16], [0.93, 0.62, 0.12], [0.90, 0.71, 0.22], [0.86, 0.42, 0.12]], early: -6 },
    birch:        { shape: 'oval',      h: [8, 18],  crown: [0.35, 0.52, 0.21], trunk: [0.88, 0.88, 0.84], fall: [[0.93, 0.80, 0.25], [0.88, 0.72, 0.22]] },
    maple:        { shape: 'round',     h: [10, 22], crown: [0.22, 0.40, 0.15], trunk: [0.36, 0.30, 0.25], fall: [[0.86, 0.20, 0.10], [0.92, 0.45, 0.10], [0.95, 0.70, 0.14], [0.76, 0.12, 0.10]] },
    oak:          { shape: 'round',     h: [10, 24], crown: [0.20, 0.34, 0.14], trunk: [0.32, 0.27, 0.22], fall: [[0.56, 0.32, 0.14], [0.64, 0.38, 0.12], [0.48, 0.26, 0.10]], marcescent: 1, late: 8, wide: 1.2 },
    beech:        { shape: 'round',     h: [15, 30], crown: [0.25, 0.45, 0.18], trunk: [0.55, 0.55, 0.52], fall: [[0.80, 0.55, 0.18], [0.70, 0.42, 0.15]], marcescent: 1 },
    ash:          { shape: 'round',     h: [10, 20], crown: [0.25, 0.42, 0.16], trunk: [0.40, 0.37, 0.33], fall: [[0.82, 0.72, 0.26], [0.56, 0.26, 0.32]], early: -4 },
    honeylocust:  { shape: 'round',     h: [10, 18], crown: [0.40, 0.55, 0.20], trunk: [0.30, 0.26, 0.22], fall: [[0.95, 0.85, 0.25]], open: 1 },
    sycamore:     { shape: 'round',     h: [15, 30], crown: [0.27, 0.43, 0.18], trunk: [0.80, 0.78, 0.70], fall: [[0.66, 0.50, 0.22], [0.72, 0.58, 0.25]], wide: 1.2 },
    bigleafmaple: { shape: 'round',     h: [12, 25], crown: [0.26, 0.44, 0.17], trunk: [0.36, 0.33, 0.28], fall: [[0.92, 0.78, 0.22], [0.86, 0.66, 0.18]] },
    alder:        { shape: 'oval',      h: [10, 22], crown: [0.24, 0.40, 0.17], trunk: [0.58, 0.56, 0.50], fall: [[0.40, 0.42, 0.20]] },
    crabapple:    { shape: 'round',     h: [4, 8],   crown: [0.25, 0.42, 0.17], trunk: [0.34, 0.28, 0.24], fall: [[0.80, 0.32, 0.12], [0.86, 0.52, 0.14]], blossom: [0.95, 0.78, 0.86], wide: 1.1 },
    pear:         { shape: 'oval',      h: [6, 12],  crown: [0.24, 0.40, 0.16], trunk: [0.32, 0.28, 0.24], fall: [[0.72, 0.18, 0.16], [0.86, 0.40, 0.12]], blossom: [0.97, 0.97, 0.94] },
    liveoak:      { shape: 'spread',    h: [8, 15],  crown: [0.20, 0.30, 0.14], trunk: [0.30, 0.26, 0.22], ev: 1 },
    magnolia:     { shape: 'oval',      h: [8, 20],  crown: [0.12, 0.30, 0.12], trunk: [0.45, 0.42, 0.38], ev: 1 },
    eucalyptus:   { shape: 'eucalyptus', h: [15, 40], crown: [0.38, 0.48, 0.38], trunk: [0.82, 0.80, 0.72], ev: 1 },
    palm:         { shape: 'palm',      h: [6, 20],  crown: [0.30, 0.45, 0.18], trunk: [0.55, 0.48, 0.38], ev: 1 },
    tropical:     { shape: 'round',     h: [15, 35], crown: [0.13, 0.34, 0.11], trunk: [0.42, 0.38, 0.32], ev: 1, wide: 1.25 },
    saguaro:      { shape: 'saguaro',   h: [3, 12],  crown: [0.30, 0.45, 0.25], trunk: [0.30, 0.45, 0.25], ev: 1 },
    joshua:       { shape: 'joshua',    h: [3, 9],   crown: [0.30, 0.40, 0.22], trunk: [0.45, 0.40, 0.32], ev: 1 },
    paloverde:    { shape: 'spread',    h: [4, 8],   crown: [0.58, 0.66, 0.32], trunk: [0.50, 0.62, 0.30], ev: 1 },
    mesquite:     { shape: 'spread',    h: [3, 8],   crown: [0.30, 0.40, 0.18], trunk: [0.32, 0.26, 0.20], ev: 1 },
    acacia:       { shape: 'spread',    h: [4, 10],  crown: [0.32, 0.42, 0.20], trunk: [0.36, 0.30, 0.24], ev: 1 },
    deciduous:    { shape: 'round',     h: [8, 20],  crown: [0.24, 0.40, 0.16], trunk: [0.36, 0.31, 0.26], fall: [[0.80, 0.55, 0.16], [0.70, 0.40, 0.14], [0.86, 0.72, 0.22]] },
    conifer:      { shape: 'fir',       h: [12, 28], crown: [0.17, 0.30, 0.17], trunk: [0.33, 0.25, 0.19], ev: 1 },
    // shrubs & ground plants
    willow:       { shape: 'shrub',     h: [2, 6],   crown: [0.38, 0.52, 0.24], trunk: [0.45, 0.32, 0.24], fall: [[0.72, 0.64, 0.24], [0.60, 0.50, 0.20]], clump: 3 },
    sagebrush:    { shape: 'shrub',     h: [0.5, 1.4], crown: [0.56, 0.60, 0.50], trunk: [0.40, 0.36, 0.30], ev: 1, clump: 2 },
    rabbitbrush:  { shape: 'shrub',     h: [0.6, 1.5], crown: [0.48, 0.56, 0.40], trunk: [0.40, 0.36, 0.30], ev: 1, bloom: [0.95, 0.82, 0.20], clump: 2 },
    creosote:     { shape: 'shrub',     h: [0.8, 2.2], crown: [0.36, 0.43, 0.20], trunk: [0.40, 0.34, 0.28], ev: 1, clump: 2 },
    chaparral:    { shape: 'shrub',     h: [1, 3],   crown: [0.24, 0.33, 0.18], trunk: [0.45, 0.25, 0.20], ev: 1, clump: 3 },
    palmetto:     { shape: 'shrub',     h: [1, 2.5], crown: [0.30, 0.45, 0.22], trunk: [0.40, 0.36, 0.28], ev: 1, clump: 2 },
    bush:         { shape: 'shrub',     h: [1, 3],   crown: [0.26, 0.40, 0.17], trunk: [0.40, 0.32, 0.24], fall: [[0.70, 0.36, 0.14], [0.78, 0.62, 0.20]], clump: 3 },
    juniperbush:  { shape: 'shrub',     h: [0.6, 1.8], crown: [0.22, 0.32, 0.22], trunk: [0.40, 0.33, 0.26], ev: 1, clump: 2 },
  };
  for (var k in S) S[k].id = k;

  /* ── biomes: what grows where (weights) by setting ── */
  function biome(lat, lng, elev) {
    var a = Math.abs(lat);
    if (a < 23.5) return 'tropical';
    if (a > 56) return 'boreal';
    if (lng < -100 && lng > -126 && lat > 30 && lat < 50) {
      if (lat < 37.6 && lng > -118.5 && lng < -103 && elev < 1500) return (lng < -114 && lat > 33.8) ? 'mojave' : 'sonoran';
      if (lng < -119.5 && lat < 41.5) return 'mediterranean';
      if (lng < -121 && lat >= 41.5) return 'pnw';
      return 'rockies';
    }
    if (lng >= -100 && lng < -60 && lat > 24 && lat < 50) return lat < 33.5 ? 'southeast' : (lat > 44.5 ? 'northwoods' : 'eastern');
    if (lng >= -10 && lng < 40 && lat > 34 && lat < 60) return lat < 44 ? 'mediterranean' : 'european';
    if (lat < -10 && lng > 110 && lng < 155) return 'australia';
    return a > 48 ? 'boreal' : 'temperate';
  }
  function pools(b, elev, lng) {
    var P = {
      rockies: {
        upland: elev > 3350 ? {} : elev > 2300 ? { spruce: 45, subalpinefir: 35, lodgepole: 15, aspen: 5 }
              : { douglasfir: 36, ponderosa: elev < 1700 ? 34 : 18, lodgepole: elev > 1500 ? 18 : 6, larch: lng < -112 ? 12 : 0, aspen: 7, juniper: elev < 1500 ? 5 : 0 },
        riparian: { cottonwood: 58, willow: 14, ponderosa: 8, aspen: 8, douglasfir: 6, alder: 6 },
        urban: { maple: 18, ash: 14, honeylocust: 10, bluespruce: 12, ponderosa: 10, douglasfir: 6, cottonwood: 6, birch: 8, crabapple: 9, pear: 7 },
        shrub: elev > 2400 ? {} : { sagebrush: 70, rabbitbrush: 30 } },
      pnw: { upland: { douglasfir: 45, redcedar: 20, hemlock: 20, bigleafmaple: 15 }, riparian: { alder: 45, bigleafmaple: 25, redcedar: 15, willow: 15 },
        urban: { maple: 30, birch: 15, douglasfir: 20, crabapple: 15, pear: 20 }, shrub: {} },
      mediterranean: { upland: { oak: 45, eucalyptus: 15, liveoak: 20, conifer: 20 }, riparian: { sycamore: 40, willow: 30, cottonwood: 30 },
        urban: { palm: 30, eucalyptus: 15, liveoak: 20, pear: 15, crabapple: 20 }, shrub: { chaparral: 100 } },
      sonoran: { upland: { saguaro: lng > -114.6 && lng < -110.4 ? 30 : 0, paloverde: 35, mesquite: 30, acacia: 5 }, riparian: { cottonwood: 45, mesquite: 35, willow: 20 },
        urban: { palm: 45, paloverde: 25, mesquite: 15, oak: 15 }, shrub: { creosote: 100 } },
      mojave: { upland: { joshua: elev > 600 && elev < 1900 ? 55 : 10, juniper: 25, mesquite: 20 }, riparian: { cottonwood: 50, mesquite: 30, willow: 20 },
        urban: { palm: 50, mesquite: 20, paloverde: 30 }, shrub: { creosote: 100 } },
      eastern: { upland: { oak: 30, maple: 28, beech: 10, ash: 8, whitepine: 12, deciduous: 12 }, riparian: { sycamore: 35, willow: 25, maple: 25, cottonwood: 15 },
        urban: { maple: 30, oak: 20, pear: 20, crabapple: 10, ash: 10, honeylocust: 10 }, shrub: {} },
      northwoods: { upland: { maple: 25, birch: 20, whitepine: 20, spruce: 15, aspen: 20 }, riparian: { alder: 30, willow: 30, birch: 20, spruce: 20 },
        urban: { maple: 35, birch: 20, bluespruce: 15, crabapple: 15, ash: 15 }, shrub: {} },
      southeast: { upland: { loblolly: 45, liveoak: 22, oak: 18, magnolia: 10, palm: lng > -85 ? 5 : 0 }, riparian: { cypress: 0, oak: 30, sycamore: 30, willow: 20, loblolly: 20 },
        urban: { liveoak: 35, magnolia: 15, palm: 20, crabapple: 15, pear: 15 }, shrub: { palmetto: 100 } },
      tropical: { upland: { tropical: 70, palm: 30 }, riparian: { tropical: 60, palm: 40 }, urban: { palm: 55, tropical: 45 }, shrub: {} },
      boreal: { upland: { blackspruce: 45, spruce: 20, birch: 20, aspen: 15 }, riparian: { willow: 40, alder: 30, birch: 30 }, urban: { birch: 40, spruce: 30, maple: 30 }, shrub: {} },
      european: { upland: { oak: 25, beech: 25, spruce: 20, conifer: 15, birch: 15 }, riparian: { willow: 40, alder: 35, ash: 25 }, urban: { maple: 25, ash: 20, birch: 20, pear: 15, oak: 20 }, shrub: {} },
      australia: { upland: { eucalyptus: 75, acacia: 25 }, riparian: { eucalyptus: 80, acacia: 20 }, urban: { eucalyptus: 50, palm: 30, acacia: 20 }, shrub: {} },
      temperate: { upland: { deciduous: 55, conifer: 45 }, riparian: { willow: 40, deciduous: 60 }, urban: { deciduous: 70, conifer: 30 }, shrub: {} },
    };
    return P[b] || P.temperate;
  }
  function pick(weights, u) {
    var tot = 0, k; for (k in weights) if (S[k]) tot += weights[k];
    if (tot <= 0) return null;
    var r = u * tot; for (k in weights) { if (!S[k]) continue; r -= weights[k]; if (r <= 0) return S[k]; }
    return null;
  }

  /* ── phenology for today at this latitude / hemisphere ── */
  function season(lat, date) {
    date = date || new Date();
    var doy = Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 864e5);
    if (lat < 0) doy = (doy + 182) % 365;
    var a = Math.abs(lat), shift = (45 - Math.min(60, Math.max(20, a))) * 1.6;   // further from the pole: later fall, earlier spring
    return { doy: doy, leafOut: 112 - shift, bloomEnd: 130 - shift, fallStart: 255 + shift, fallPeak: 280 + shift, leafDrop: 302 + shift, winter: doy > 330 + shift * 0.5 || doy < 75 - shift, tropical: a < 23.5 };
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  /** Crown colour (rgb or null = bare) and leaf density for one tree today. */
  function foliage(sp, se, u, u2, snowy) {
    if (sp.ev || se.tropical) {
      var c = sp.crown; if (sp.bloom && se.doy > se.fallStart - 25 && se.doy < se.fallPeak + 10) c = mix(c, sp.bloom, 0.65);
      if (snowy && se.winter) c = mix(c, [0.92, 0.94, 0.97], 0.28);
      return { c: c, d: 1 };
    }
    var off = (sp.early || 0) + (sp.late || 0) + (u - 0.5) * 26, d = se.doy;   // individual trees turn up to ~2 weeks apart
    if (d < se.leafOut + (sp.late || 0) * 0.5 || d > se.leafDrop + off) return sp.marcescent && d > se.leafDrop && u2 < 0.5 ? { c: [0.45, 0.33, 0.20], d: 0.45 } : { c: null, d: 0 };
    if (d < se.leafOut + 14) return { c: sp.blossom ? sp.blossom : mix([0.55, 0.68, 0.30], sp.crown, (d - se.leafOut) / 14), d: 0.55 + (d - se.leafOut) / 31 };
    if (sp.blossom && d < se.bloomEnd) return { c: mix(sp.blossom, sp.crown, 0.25), d: 0.95 };
    if (d < se.fallStart + off) return { c: sp.crown, d: 1 };
    var fc = (sp.fall || [[0.75, 0.55, 0.18]])[Math.floor(u2 * (sp.fall ? sp.fall.length : 1))];
    if (d < se.fallPeak + off) return { c: mix(sp.crown, fc, Math.min(1, (d - se.fallStart - off) / Math.max(1, se.fallPeak - se.fallStart))), d: 1 };
    var drop = Math.min(1, (d - se.fallPeak - off) / Math.max(1, se.leafDrop - se.fallPeak));
    return { c: fc, d: 1 - drop * 0.75 };
  }

  /* ── tree builder: unit parts → instances (shape-specific growth habit) ── */
  function makeBuilder(C) {
    var unitCyl = new C.CylinderGeometry({ length: 1, topRadius: 1, bottomRadius: 1, slices: 6 }),
        unitCone = new C.CylinderGeometry({ length: 1, topRadius: 0, bottomRadius: 1, slices: 8 }),
        unitTaper = new C.CylinderGeometry({ length: 1, topRadius: 0.55, bottomRadius: 1, slices: 6 }),
        unitBall = new C.EllipsoidGeometry({ radii: new C.Cartesian3(1, 1, 1), stackPartitions: 6, slicePartitions: 9 });
    var G = { cyl: unitCyl, cone: unitCone, taper: unitTaper, ball: unitBall };
    var tmpM = new C.Matrix4();
    // tilt: lean the part's up axis by this angle (its +x end dips down) · az: toward this azimuth (radians from east)
    function part(list, enu, g, x, y, z, sx, sy, sz, col, sway, tilt, az) {
      var q = (tilt || az) ? C.Quaternion.multiply(C.Quaternion.fromAxisAngle(C.Cartesian3.UNIT_Z, az || 0), C.Quaternion.fromAxisAngle(C.Cartesian3.UNIT_Y, tilt || 0), new C.Quaternion()) : undefined;
      var m = C.Matrix4.multiply(enu, C.Matrix4.fromTranslationRotationScale(new C.TranslationRotationScale(new C.Cartesian3(x, y, z), q, new C.Cartesian3(sx, sy, sz)), tmpM), new C.Matrix4());
      list.push(new C.GeometryInstance({ geometry: G[g], modelMatrix: m, attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(new C.Color(col[0], col[1], col[2], 1)), sway: sway } }));
    }
    /** Build one plant; pushes into trunks / crowns. */
    return function build(sp, H, base, enu, fol, r, trunks, crowns) {
      var sway = new C.GeometryInstanceAttribute({ componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 4, value: [base.x, base.y, base.z, Math.max(H, 1.5)] });
      var tc = sp.trunk, cc = fol.c, d = fol.d, wide = sp.wide || 1, slim = sp.slim || 1, v = 0.88 + r() * 0.24;
      if (cc) cc = [cc[0] * v, cc[1] * v, cc[2] * v];
      var bare = !cc;
      var branches = function (from, to, spread, n) {   // bare-winter / leafless skeleton
        for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2 + r(), L = (to - from) * (0.55 + r() * 0.3), t = 0.45 + r() * 0.3, rb = H * 0.012 + 0.04;
          part(trunks, enu, 'cyl', Math.cos(a) * Math.sin(t) * L / 2, Math.sin(a) * Math.sin(t) * L / 2, from + Math.cos(t) * L / 2, rb, rb, L, tc, sway, t, a);
          var t2 = t + 0.35, L2 = L * 0.5, bx = Math.cos(a) * Math.sin(t) * L * 0.75, by = Math.sin(a) * Math.sin(t) * L * 0.75, bz = from + Math.cos(t) * L * 0.75;
          part(trunks, enu, 'cyl', bx + Math.cos(a + 0.6) * Math.sin(t2) * L2 / 2, by + Math.sin(a + 0.6) * Math.sin(t2) * L2 / 2, bz + Math.cos(t2) * L2 / 2, rb * 0.6, rb * 0.6, L2, tc, sway, t2, a + 0.6); }
      };
      switch (sp.shape) {
        case 'spire': {   // spruce / subalpine fir / hemlock: narrow tiered spire from near the ground
          var R = H * 0.15 * slim; part(trunks, enu, 'cyl', 0, 0, H * 0.06, R * 0.08, R * 0.08, H * 0.12, tc, sway);
          part(crowns, enu, 'cone', 0, 0, H * 0.06 + H * 0.36, R, R, H * 0.72, cc, sway);
          part(crowns, enu, 'cone', 0, 0, H * 0.5, R * 0.72, R * 0.72, H * 0.62, cc, sway);
          part(crowns, enu, 'cone', 0, 0, H * 0.8, R * 0.42, R * 0.42, H * 0.4, cc, sway); break; }
        case 'fir': {     // Douglas-fir / larch / white pine: broader cone, crown from ~15 % of height
          var R2 = H * (0.19 + r() * 0.04); part(trunks, enu, 'cyl', 0, 0, H * 0.1, R2 * 0.09, R2 * 0.09, H * 0.22, tc, sway);
          if (bare) { part(crowns, enu, 'cone', 0, 0, H * 0.55, R2 * 0.5, R2 * 0.5, H * 0.8, [0.42, 0.36, 0.30], sway); break; }
          part(crowns, enu, 'cone', 0, 0, H * 0.15 + H * 0.36, R2 * Math.sqrt(d), R2 * Math.sqrt(d), H * 0.72, cc, sway);
          part(crowns, enu, 'cone', 0, 0, H * 0.72, R2 * 0.62, R2 * 0.62, H * 0.5, cc, sway); break; }
        case 'ponderosa': {   // tall clean orange trunk, open irregular rounded crown up top
          var R3 = H * 0.19, tb = H * (0.42 + r() * 0.1); part(trunks, enu, 'taper', 0, 0, tb / 2 + 0.2, R3 * 0.12, R3 * 0.12, tb + 0.4, tc, sway);
          part(trunks, enu, 'cyl', 0, 0, tb + (H - tb) * 0.4, R3 * 0.07, R3 * 0.07, (H - tb) * 0.8, tc, sway);
          for (var i3 = 0; i3 < 4; i3++) { var a3 = i3 * 1.7 + r(), rr = R3 * (0.35 + r() * 0.3);
            part(crowns, enu, 'ball', Math.cos(a3) * rr, Math.sin(a3) * rr, tb + (H - tb) * (0.25 + r() * 0.5), R3 * (0.45 + r() * 0.2), R3 * (0.45 + r() * 0.2), (H - tb) * 0.32, cc, sway); }
          part(crowns, enu, 'ball', 0, 0, H - (H - tb) * 0.2, R3 * 0.4, R3 * 0.4, (H - tb) * 0.25, cc, sway); break; }
        case 'lodgepole': {   // tall straight bare pole, small crown at the top (lodgepole / loblolly)
          var R4 = H * 0.09 * wide, tb4 = H * (0.55 + r() * 0.1); part(trunks, enu, 'cyl', 0, 0, tb4 / 2, R4 * 0.18, R4 * 0.18, tb4, tc, sway);
          part(crowns, enu, wide > 1 ? 'ball' : 'cone', 0, 0, tb4 + (H - tb4) / 2, R4, R4, (H - tb4) * (wide > 1 ? 0.55 : 1), cc, sway); break; }
        case 'round': {   // oak / maple / cottonwood / ash: trunk to ~1/3, wide dome of crown clusters
          var R5 = H * 0.36 * wide, tb5 = H * (0.3 + r() * 0.08); part(trunks, enu, 'taper', 0, 0, tb5 / 2, R5 * 0.09, R5 * 0.09, tb5 + 0.3, tc, sway);
          if (bare) { branches(tb5, H, R5, 5); part(crowns, enu, 'ball', 0, 0, tb5 + (H - tb5) * 0.55, R5 * 0.55, R5 * 0.55, (H - tb5) * 0.35, mix(tc, [0.5, 0.45, 0.4], 0.3), sway); break; }
          var dd = 0.55 + 0.45 * d, open = sp.open ? 0.8 : 1;
          part(crowns, enu, 'ball', 0, 0, tb5 + (H - tb5) * 0.48, R5 * dd * open, R5 * dd * open * (0.85 + r() * 0.3), (H - tb5) * 0.5 * dd, cc, sway);
          for (var i5 = 0; i5 < 3; i5++) { var a5 = i5 * 2.1 + r(); part(crowns, enu, 'ball', Math.cos(a5) * R5 * 0.42, Math.sin(a5) * R5 * 0.42, tb5 + (H - tb5) * (0.5 + r() * 0.25), R5 * 0.55 * dd, R5 * 0.55 * dd, (H - tb5) * 0.32 * dd, cc, sway); } break; }
        case 'oval': {    // aspen / birch / alder / pear: pale or grey slender trunk, narrow oval crown
          var R6 = H * 0.17, tb6 = H * 0.3; part(trunks, enu, 'cyl', 0, 0, H * 0.45, R6 * 0.1, R6 * 0.1, H * 0.9, tc, sway);
          if (bare) { branches(tb6, H, R6, 4); break; }
          part(crowns, enu, 'ball', 0, 0, tb6 + (H - tb6) * 0.5, R6 * (0.6 + 0.4 * d), R6 * (0.6 + 0.4 * d), (H - tb6) * 0.52, cc, sway); break; }
        case 'spread': {  // live oak / palo verde / mesquite / acacia: short trunk, very wide low crown
          var R7 = H * 0.6, tb7 = H * 0.35; part(trunks, enu, 'taper', 0, 0, tb7 / 2, R7 * 0.07, R7 * 0.07, tb7, tc, sway);
          for (var i7 = 0; i7 < 3; i7++) { var a7 = i7 * 2.1 + r(); part(crowns, enu, 'ball', Math.cos(a7) * R7 * 0.35, Math.sin(a7) * R7 * 0.35, tb7 + (H - tb7) * 0.45, R7 * 0.62, R7 * 0.62, (H - tb7) * 0.42, cc, sway); } break; }
        case 'eucalyptus': {
          var R8 = H * 0.2; part(trunks, enu, 'taper', 0, 0, H * 0.35, R8 * 0.1, R8 * 0.1, H * 0.7, tc, sway);
          for (var i8 = 0; i8 < 4; i8++) { var a8 = i8 * 1.6 + r(); part(crowns, enu, 'ball', Math.cos(a8) * R8 * 0.5, Math.sin(a8) * R8 * 0.5, H * (0.6 + r() * 0.3), R8 * 0.5, R8 * 0.5, H * 0.14, cc, sway); } break; }
        case 'palm': {    // slender trunk with a slight lean, crown of drooping fronds
          var lean = (r() - 0.5) * 0.18, la = r() * Math.PI * 2;
          part(trunks, enu, 'taper', Math.cos(la) * H * lean * 0.5, Math.sin(la) * H * lean * 0.5, H * 0.47, 0.22, 0.22, H * 0.94, tc, sway, lean, la);
          var tx = Math.cos(la) * H * lean, ty = Math.sin(la) * H * lean;
          for (var i9 = 0; i9 < 9; i9++) { var a9 = i9 / 9 * Math.PI * 2 + r() * 0.3, dr = 0.35 + r() * 0.25;
            part(crowns, enu, 'ball', tx + Math.cos(a9) * 1.5, ty + Math.sin(a9) * 1.5, H - 0.35 - dr * 1.2, 1.9, 0.34, 0.12, cc, sway, dr, a9); }
          part(crowns, enu, 'ball', tx, ty, H - 0.2, 0.7, 0.7, 0.6, cc, sway); break; }
        case 'saguaro': {   // ribbed column with upturned arms
          var Rs = 0.28 + r() * 0.08; part(crowns, enu, 'cyl', 0, 0, H / 2, Rs, Rs, H, cc, sway); part(crowns, enu, 'ball', 0, 0, H, Rs, Rs, Rs * 0.8, cc, sway);
          var arms = H > 5 ? 1 + Math.floor(r() * 3) : 0;
          for (var ia = 0; ia < arms; ia++) { var aa = r() * Math.PI * 2, ha = H * (0.45 + r() * 0.2), la2 = 0.6 + r() * 0.4, up = H * (0.18 + r() * 0.15);
            part(crowns, enu, 'cyl', Math.cos(aa) * la2 / 2, Math.sin(aa) * la2 / 2, ha, Rs * 0.7, Rs * 0.7, la2, cc, sway, Math.PI / 2, aa);
            part(crowns, enu, 'cyl', Math.cos(aa) * la2, Math.sin(aa) * la2, ha + up / 2, Rs * 0.7, Rs * 0.7, up, cc, sway); } break; }
        case 'joshua': {    // short shaggy trunk, angled branches ending in spiky leaf balls
          part(trunks, enu, 'cyl', 0, 0, H * 0.25, 0.25, 0.25, H * 0.5, tc, sway);
          for (var ij = 0; ij < 4; ij++) { var aj = ij * 1.6 + r(), L = H * (0.35 + r() * 0.2), tilt = 0.5 + r() * 0.4;
            part(trunks, enu, 'cyl', Math.cos(aj) * Math.sin(tilt) * L / 2, Math.sin(aj) * Math.sin(tilt) * L / 2, H * 0.5 + Math.cos(tilt) * L / 2, 0.14, 0.14, L, tc, sway, tilt, aj);
            part(crowns, enu, 'ball', Math.cos(aj) * Math.sin(tilt) * L, Math.sin(aj) * Math.sin(tilt) * L, H * 0.5 + Math.cos(tilt) * L, 0.55, 0.55, 0.6, cc, sway); } break; }
        case 'shrub': {     // low mounds in a clump (willow thickets, sagebrush, creosote…)
          var n = sp.clump || 2, Rb = H * 0.6;
          if (bare) { for (var ib = 0; ib < n; ib++) part(trunks, enu, 'cone', (r() - 0.5) * Rb, (r() - 0.5) * Rb, H * 0.45, Rb * 0.35, Rb * 0.35, H * 0.9, [0.48, 0.36, 0.28], sway); break; }
          for (var is = 0; is < n; is++) part(crowns, enu, 'ball', (r() - 0.5) * Rb * 1.2, (r() - 0.5) * Rb * 1.2, H * 0.45, Rb * (0.7 + r() * 0.4), Rb * (0.7 + r() * 0.4), H * 0.55, cc, sway); break; }
        default: {
          var R0 = H * 0.3; part(trunks, enu, 'cyl', 0, 0, H * 0.2, R0 * 0.1, R0 * 0.1, H * 0.4, tc, sway);
          if (cc) part(crowns, enu, 'ball', 0, 0, H * 0.65, R0, R0, H * 0.35, cc, sway);
        }
      }
    };
  }

  /** Choose a species for a spot (natural patches: neighbours ~35 m apart tend to share a species). */
  function chooseSpecies(ctx, pt, elev) {
    var b = ctx.biome, pl = pools(b, elev, pt.lng);
    var setting = pt.shrub ? 'shrub' : pt.riparian ? 'riparian' : pt.urban ? 'urban' : 'upland';
    var w0 = pl[setting] || pl.upland, wts = {};
    if (pt.shrub) {   // low woody plants: willow thickets by water, the region's dry-land shrubs, otherwise native bushes
      if (pt.riparian) w0 = { willow: 1 };
      else if (pt.urban) w0 = { bush: 3, juniperbush: 1 };
      else { var any = 0; for (var q in w0) any += w0[q] || 0; if (!any) w0 = elev > 2400 ? { juniperbush: 1 } : { bush: 2, juniperbush: 1 }; }
    }
    for (var k in w0) { var sp = S[k]; if (!sp || !w0[k]) continue;
      var f = 1, isCon = sp.ev && /fir|spire|ponderosa|lodgepole/.test(sp.shape) || sp.conifer;
      if (!pt.shrub && pt.lum != null) { if (pt.lum < 58) f *= isCon ? 1.7 : 0.6; else if (pt.lum > 82) f *= isCon ? 0.55 : 1.6; }   // canopy tone in the photo
      if (pt.forest === 'needle') f *= isCon ? 2.5 : 0.3; else if (pt.forest === 'broad') f *= isCon ? 0.3 : 2.5;
      wts[k] = w0[k] * f; }
    var cell = hash2(Math.floor(pt.lng * ctx.mLng / 35), Math.floor(pt.lat * 111320 / 35));
    var u = cell < 0.7 ? hash2(Math.floor(pt.lng * ctx.mLng / 35) + 7, Math.floor(pt.lat * 111320 / 35) - 3) : ctx.r();   // 70 % follow the patch
    return pick(wts, u);
  }
  /** Height for the species: mostly mature, some young growth. */
  function heightFor(sp, r) { var u = Math.pow(r(), 0.65); return sp.h[0] + (sp.h[1] - sp.h[0]) * (0.18 + 0.82 * u); }

  w.GEVFlora = { species: S, biome: biome, season: season, foliage: foliage, makeBuilder: makeBuilder, chooseSpecies: chooseSpecies, heightFor: heightFor, pools: pools };
})(window);
