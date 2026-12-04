/* ─────────────────────────────────────────────────────────────────────────────
   tm-crystal.js — how each gem species really grows, and what it grows in (Ryan 2026-10-21)
   One table the lapidary bench, the extraction scene and the preform all read, so a stone looks the same
   everywhere: its body colour (the same colour the design picker and inspection table render), its crystal
   habit, the striations on its faces, and the host rock it is found in.

     TMCrystal.of(specId, name) → { key, name, color:'#rrggbb', habit, striation, host, cluster, loose, note }

   habit:      quartz · beryl · tourmaline · corundum · ruby · garnet · cube · octahedron · topaz · zircon ·
               blade · olivine · pebble · nodule · massive
   striation:  'across' (lines across the prism, quartz) · 'along' (down the length, tourmaline / topaz / beryl) · null
   host:       schist · pegmatite · marble · basalt · lamprophyre · kimberlite · limestone · geode · ironstone ·
               sandstone · claystone · manganese · granite · gravel
   ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';
  if (w.TMCrystal) return;
  // [pattern on the species name, habit, striation, host, cluster, note]
  var SPECIES = [
    [/emerald/i, 'beryl', 'along', 'schist', false, 'Emerald grows as six-sided prisms with flat ends, in dark mica schist or black shale with calcite.'],
    [/aquamarine|morganite|heliodor|goshenite|beryl/i, 'beryl', 'along', 'pegmatite', false, 'Beryl grows as long six-sided prisms with flat ends, in granite pegmatite with feldspar, quartz and mica.'],
    [/tourmaline|rubellite|indicolite|paraiba|watermelon|schorl|elbaite/i, 'tourmaline', 'along', 'pegmatite', false, 'Tourmaline grows as rounded three-sided prisms with deep lengthwise striations, in pegmatite pockets.'],
    [/ruby/i, 'ruby', 'across', 'marble', false, 'Ruby grows as flat six-sided plates and short prisms, in white marble.'],
    [/yogo/i, 'corundum', 'across', 'lamprophyre', false, 'Yogo sapphires are small flat crystals in a dark green-grey lamprophyre dike in Montana.'],
    [/sapphire|corundum|padparadscha/i, 'corundum', 'across', 'basalt', false, 'Sapphire grows as six-sided barrels and double pyramids. It weathers out of basalt into river gravel.'],
    [/garnet|almandine|pyrope|rhodolite|spessartine|grossular|tsavorite|demantoid|andradite|hessonite/i, 'garnet', null, 'schist', true, 'Garnet grows as twelve-sided rhombic dodecahedra, scattered through mica schist.'],
    [/fluorite/i, 'cube', null, 'limestone', true, 'Fluorite grows as cubes, often in clusters on limestone with calcite and quartz.'],
    [/diamond/i, 'octahedron', null, 'kimberlite', false, 'Diamond grows as octahedra, carried up in blue-green kimberlite.'],
    [/spinel/i, 'octahedron', null, 'marble', false, 'Spinel grows as sharp octahedra in marble, often beside ruby.'],
    [/topaz/i, 'topaz', 'along', 'pegmatite', false, 'Topaz grows as lozenge-shaped prisms with a chisel-like top and one perfect cleavage across the base.'],
    [/zircon/i, 'zircon', null, 'granite', false, 'Zircon grows as square prisms capped with four-sided pyramids.'],
    [/kyanite/i, 'blade', 'along', 'schist', false, 'Kyanite grows as long flat blue blades in schist. It is soft along the blade and hard across it.'],
    [/spodumene|kunzite|hiddenite/i, 'blade', 'along', 'pegmatite', false, 'Spodumene grows as flattened, deeply striated laths in pegmatite.'],
    [/peridot|olivine/i, 'olivine', 'along', 'basalt', false, 'Peridot forms stubby grains and crystals in basalt and mantle rock.'],
    [/amethyst|citrine|ametrine|smoky|quartz|herkimer|rock crystal|prasiolite/i, 'quartz', 'across', 'geode', true, 'Quartz grows as six-sided prisms with pointed six-faced tips, often lining geodes in clusters.'],
    [/opal/i, 'nodule', null, 'ironstone', false, 'Opal fills cracks and nodules in ironstone, sandstone or claystone. It has no crystal shape.'],
    [/rhodonite|rhodochrosite/i, 'massive', null, 'manganese', false, 'Rhodonite is mined as massive pink rock veined with black manganese oxide.'],
    [/jade|jadeite|nephrite|turquoise|lapis|malachite|agate|jasper|chalcedony/i, 'massive', null, 'granite', false, 'This stone is massive: a tough, fine-grained rock with no crystal faces.'],
    [/alexandrite|chrysoberyl/i, 'corundum', 'across', 'pegmatite', false, 'Chrysoberyl grows as flat tablets, often twinned into six-sided "trillings".'],
    [/tanzanite|zoisite/i, 'topaz', 'along', 'schist', false, 'Tanzanite grows as striated prisms in graphite-rich gneiss in Tanzania.'],
    [/apatite/i, 'beryl', 'across', 'pegmatite', false, 'Apatite grows as six-sided prisms.'],
  ];
  /* named varieties: colour zoning & diaphaneity that a single body colour can't show */
  var VARIETY = [
    [/schorl|black tourmaline|cabinet/i, { color: '#141518', opaque: true, habit: 'tourmaline', striation: 'along', host: 'pegmatite', note: 'Schorl is the iron-rich black tourmaline. It is opaque, with a glassy black lustre and deep lengthwise striations. No light passes through, so it is cut en cabochon, not faceted.' }],
    [/watermelon/i, { color: '#e0457e', zone: { type: 'radial', a: '#e8467f', b: '#2f9a5a', at: 0.62 }, note: 'Watermelon tourmaline is elbaite that changed colour as it grew: a pink core inside a green rind, seen best across the prism.' }],
    [/bi-?colou?r|parti/i, { zone: { type: 'axial', a: '#2f9a5a', b: '#e0457e', at: 0.55 } }],
    [/rubellite/i, { color: '#d6336c' }], [/indicolite/i, { color: '#2f6fb0' }], [/paraiba/i, { color: '#22d3d8' }], [/verdelite|chrome tourmaline/i, { color: '#2f8f5a' }],
    [/ametrine/i, { zone: { type: 'axial', a: '#e8b23a', b: '#8e4fd0', at: 0.5 } }],
    [/amethyst/i, { zone: { type: 'axial', a: '#d9c6ee', b: '#7d3fc2', at: 0.55 }, note: 'Amethyst colour is strongest in the termination; the base of a crystal is often pale or colourless.' }],
  ];
  var LOC = {   // famous-locality stones in the game
    lightning_quartz: { color: '#e9eef4' }, cabinet_tourmaline: { color: '#141518', opaque: true }, camp_tourmaline: { variety: 'watermelon' }, montana_fluorite: { color: '#9b7fd1' }, rock_creek_garnet: { color: '#9a1f2e', loose: true },
    flint_creek_rhodonite: { color: '#d9677f' }, sapphire_mtn_kyanite: { color: '#3d6fc4' }, idaho_zircon: { color: '#d9a441' }, bitterroot_sapphire: { color: '#5b8fd6', loose: true },
    yogo_sapphire: { color: '#2347b8' }, lightning_ridge_opal: { color: '#1b2340', host: 'claystone' }, boulder_opal: { color: '#6b4a2b', host: 'ironstone' }, coober_pedy_opal: { color: '#e6ebf1', host: 'sandstone' },
  };
  function hex(c) { function h(v) { v = Math.max(0, Math.min(255, Math.round(v * 255))); return (v < 16 ? '0' : '') + v.toString(16); } return '#' + h(c[0]) + h(c[1]) + h(c[2]); }
  /** last matching species word wins ("Sapphire Mountain Kyanite" → kyanite) */
  function match(text) { var best = null, at = -1; text = String(text || ''); SPECIES.forEach(function (s) { var m = text.match(s[0]); if (m) { var e = m.index + m[0].length; if (e > at) { at = e; best = s; } } }); return best; }
  function of(specId, name) {
    var id = String(specId || ''), nm = String(name || ''), text = nm + ' ' + id.replace(/_/g, ' '), s = match(nm) || match(id.replace(/_/g, ' ')), loc = LOC[id] || {};
    var V = null; VARIETY.forEach(function (q) { if (!V && (q[0].test(nm) || q[0].test(id.replace(/_/g, ' ')) || (loc.variety && q[0].test(loc.variety)))) V = q[1]; }); V = V || {};
    var gl = !loc.color && w.TMGemLoc ? w.TMGemLoc.cutLook(id) : null, glz = gl && gl.zone && gl.zone.stops.length >= 2 ? { type: gl.zone.mode === 3 ? 'axial' : 'radial', a: gl.zone.stops[0].hex, b: gl.zone.stops[gl.zone.stops.length - 1].hex, at: gl.zone.mode === 3 ? 0.5 : Math.min(0.85, gl.zone.stops[0].to + 0.05) } : null;
    if (glz && glz.a.toLowerCase() === glz.b.toLowerCase()) { var mid = gl.zone.stops[Math.floor(gl.zone.stops.length / 2)]; glz.b = mid.hex; glz.at = 0.8; }   // a core and skin of one colour: show the coloured edge lines instead
    if (gl && gl.color && !V.color) V = Object.assign({}, V, { color: gl.color, zone: V.zone || glz });
    var col = loc.color || V.color;
    if (!col && w.TMGemRender) { var g = w.TMGemRender.gemFromName(nm || id.replace(/_/g, ' ')); if (g && g.color) col = hex(g.color); }
    return { key: id, name: nm, color: col || '#cfd8e2', habit: loc.loose ? 'pebble' : (V.habit || (s ? s[1] : 'quartz')), striation: V.striation || (s ? s[2] : null), host: loc.loose ? 'gravel' : (loc.host || V.host || (s ? s[3] : 'granite')),
      cluster: !!(s && s[4]) && !loc.loose, loose: !!loc.loose, opaque: !!(loc.opaque || V.opaque), zone: V.zone || null, note: V.note || (s ? s[5] : ''), text: text };
  }
  w.TMCrystal = { of: of, SPECIES: SPECIES };
})(window);
