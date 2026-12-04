/* ─────────────────────────────────────────────────────────────────────────────
   tm-gemhab.js — how every mineral in TMGemData actually grows, and what it grows in.
   Adds to each TMGemData entry:
     e.habit    the mineral's typical habit, in standard mineralogical terms (prismatic, tabular, botryoidal …)
     e.arr      how the game draws the specimen (crystals in that habit on/in their host rock)
     e.matrix   key into MX — the host rock / matrix it grows from (e.mxName for display)
     e.env      key into ENV — the geological environment that formed it
     e.cleave   cleavage (and fracture)
     e.ore      key into ORE when the mineral is mined as an ore (ferrous, non-ferrous, precious, non-metallic, energy)
   Sources: Mindat.org (habit, cleavage, type localities), Dana's New Mineralogy, Klein & Dutrow "Manual of
   Mineral Science", Handbook of Mineralogy (Anthony et al.), gelogia.com (types of ore), USGS.
   Habit depends on crystal structure, temperature, pressure, chemistry and — above all — the space and time
   a crystal had to grow: open pockets give free-standing crystals, solid rock gives embedded grains or masses.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';
  var D = w.TMGemData; if (!D || w.TMGemHab) return;

  /* ── crystal habit glossary (the terms on the habit charts) ── */
  var HABIT = {
    prismatic: ['Prismatic', 'Elongated in one direction, with parallel prism faces running along the length — like a pencil.', 'quartz, beryl, tourmaline'],
    columnar: ['Columnar', 'Thick, parallel prisms packed side by side like columns.', 'tourmaline, stibnite masses'],
    acicular: ['Acicular', 'Very slender, needle-like crystals.', 'rutile, millerite, scolecite, natrolite'],
    filiform: ['Filiform / capillary', 'Hair- or thread-like, thinner than needles and often curved.', 'millerite, chalcotrichite (cuprite)'],
    fibrous: ['Fibrous', 'Made of thin parallel fibres; often silky, can split into threads.', 'chrysotile, ulexite, satin-spar gypsum, tiger’s eye'],
    bladed: ['Bladed', 'Flattened, elongated crystals like a knife blade.', 'kyanite, stibnite, selenite gypsum'],
    tabular: ['Tabular', 'Flat, plate- or tablet-shaped crystals — wide in two directions, thin in the third.', 'barite, wulfenite, ruby, Yogo sapphire'],
    platy: ['Platy / lamellar', 'Thin flat plates or layers stacked or scattered.', 'cleavelandite albite, hematite, wulfenite'],
    micaceous: ['Micaceous / foliated', 'Thin sheets that peel apart easily, like the pages of a book.', 'muscovite, lepidolite, graphite, molybdenite'],
    equant: ['Equant', 'About the same size in every direction — blocky.', 'garnet, galena, pyrite, olivine grains'],
    cubic: ['Cubic', 'Six square faces — a cube.', 'pyrite, galena, halite, fluorite'],
    octahedral: ['Octahedral', 'Eight triangular faces — two pyramids base to base.', 'diamond, magnetite, spinel, fluorite'],
    dodecahedral: ['Dodecahedral', 'Twelve faces (rhombic dodecahedron) — a ball-like crystal.', 'garnet, sodalite group, cuprite'],
    tetrahedral: ['Tetrahedral', 'Four triangular faces.', 'tetrahedrite, sphalerite, chalcopyrite'],
    pyritohedral: ['Pyritohedral', 'Twelve five-sided faces.', 'pyrite'],
    rhombohedral: ['Rhombohedral', 'Six rhomb-shaped faces — a leaning cube.', 'calcite, dolomite, rhodochrosite, siderite'],
    scalenohedral: ['Scalenohedral', 'Twelve scalene-triangle faces, sharp and pointed (“dog-tooth”).', 'calcite, proustite'],
    dipyramidal: ['Dipyramidal', 'Two pyramids joined base to base.', 'sulphur, scheelite, zircon, sapphire'],
    hopper: ['Hopper', 'Crystal faces grew faster along the edges than in the middle, leaving stepped hollow faces.', 'halite, lab-grown bismuth'],
    radiating: ['Radiating / divergent', 'Crystals spreading out from one central point.', 'stibnite, wavellite, natrolite, pyrophyllite'],
    stellate: ['Stellate', 'Radiating crystals that form a flat star.', 'pyrophyllite, wavellite on rock surfaces'],
    sheaf: ['Sheaf-like / bow-tie', 'Bundles of crystals pinched in the middle and fanning out at both ends.', 'stilbite'],
    reticulated: ['Reticulated', 'Slender crystals crossing in a lattice or net, often at 60°.', 'cerussite, rutile (sagenite), crocoite'],
    dendritic: ['Dendritic / arborescent', 'Branching, tree- or fern-like growth.', 'native copper, silver, manganese-oxide dendrites'],
    wiry: ['Wiry', 'Curled or twisted wires.', 'native silver, acanthite'],
    botryoidal: ['Botryoidal', 'Like a bunch of grapes — clusters of small spheres.', 'malachite, hematite, chalcedony, smithsonite'],
    reniform: ['Reniform', 'Kidney-shaped rounded masses, larger than botryoidal.', 'hematite (“kidney ore”), goethite'],
    mammillary: ['Mammillary', 'Large smooth rounded swellings, like breasts — bigger than reniform.', 'malachite, chalcedony'],
    globular: ['Globular / spherical', 'Separate spheres or balls, usually radiating inside.', 'wavellite, thomsonite, prehnite'],
    stalactitic: ['Stalactitic', 'Icicle- or column-like forms that grew from dripping solutions.', 'malachite, goethite, calcite, rhodochrosite'],
    druzy: ['Druzy', 'A crust of many tiny crystals coating a surface.', 'quartz, uvarovite, azurite'],
    geode: ['Geode / amygdale', 'A hollow nodule lined with inward-pointing crystals, or a filled gas bubble in lava.', 'quartz, amethyst, agate'],
    nodular: ['Nodular / concretionary', 'Rounded lumps that grew within sediment.', 'turquoise, variscite, howlite, marcasite'],
    massive: ['Massive', 'No visible crystal faces — a solid mass of interlocking grains.', 'jade, turquoise, lapis lazuli, rhodonite'],
    granular: ['Granular', 'A mass of small grains, like sugar.', 'marble, chromite, olivine (dunite)'],
    pisolitic: ['Oolitic / pisolitic', 'Made of small round grains like fish eggs (oolitic) or peas (pisolitic).', 'bauxite, hematite iron ore'],
    twinned: ['Twinned', 'Two or more crystals of the same mineral intergrown in a symmetrical way.', 'staurolite crosses, Japan-law quartz, chrysoberyl trillings, cerussite sixlings'],
    striated: ['Striated', 'Fine parallel grooves on crystal faces, recording how the crystal grew.', 'quartz (across the prism), tourmaline and topaz (along it), pyrite cubes'],
  };
  /* ── why habit varies ── */
  var WHY = [
    ['Crystal structure', 'The arrangement of atoms sets the possible shapes: cubic minerals make cubes, octahedra and dodecahedra; hexagonal and trigonal ones make six- or three-sided prisms; sheet silicates make flat plates.'],
    ['Temperature', 'Fast cooling gives many small or skeletal crystals (hopper, dendritic); slow cooling in pegmatites and veins gives large well-formed ones.'],
    ['Pressure', 'High pressure stabilises dense minerals (diamond, kyanite, jadeite) and squeezes grains into foliated, platy fabrics.'],
    ['Growth space', 'Open pockets, vugs and gas bubbles let crystals grow free with sharp faces (euhedral); crystals growing in solid rock are embedded, rounded or massive.'],
    ['Chemistry & impurities', 'Trace elements and supersaturation change which faces grow fastest — the same calcite can be rhombohedral, scalenohedral or tabular.'],
    ['Time', 'Slow, steady growth makes clean crystals; rapid precipitation makes fibrous, botryoidal or crusty aggregates.'],
  ];
  /* ── cleavage & fracture ── */
  var CLEAVE = [
    ['1 direction (basal)', 'Splits into thin sheets.', 'mica, graphite, topaz, gypsum'],
    ['2 directions at 90°', 'Breaks into blocky prisms with square ends.', 'feldspar, pyroxene (augite, diopside, spodumene)'],
    ['2 directions not at 90°', 'Breaks at about 56° and 124°.', 'amphibole (actinolite, hornblende)'],
    ['3 directions at 90° (cubic)', 'Breaks into cubes.', 'halite, galena, sylvite'],
    ['3 directions not at 90° (rhombohedral)', 'Breaks into rhombs.', 'calcite, dolomite, rhodochrosite'],
    ['4 directions (octahedral)', 'Breaks into octahedra.', 'fluorite, diamond'],
    ['6 directions (dodecahedral)', 'Breaks into dodecahedra.', 'sphalerite'],
    ['Fracture: conchoidal', 'Smooth curved shell-like surfaces — no cleavage at all.', 'quartz, obsidian, opal'],
    ['Fracture: hackly', 'Jagged with sharp points.', 'native copper, silver, gold'],
    ['Fracture: uneven / splintery / fibrous', 'Rough, splintery or fibrous breaks.', 'pyrite, jade, chrysotile'],
  ];
  /* ── types of ore (gelogia.com/types-of-ore, USGS) ── */
  var ORE = {
    ferrous: ['Ferrous ores', 'Iron ores and the metals alloyed into steel (chromium, manganese).', 'hematite, magnetite, goethite (limonite), siderite; chromite, manganese oxides'],
    nonferrous: ['Non-ferrous (base-metal) ores', 'Metals other than iron: copper, lead, zinc, nickel, tin, aluminium, antimony, tungsten, lithium, rare earths.', 'chalcopyrite, bornite, galena, sphalerite, pentlandite, cassiterite, bauxite, stibnite, spodumene, monazite'],
    precious: ['Precious-metal ores', 'Gold, silver and the platinum-group metals — rare, valuable and corrosion-resistant.', 'native gold, silver, acanthite, sperrylite, native platinum'],
    nonmetal: ['Non-metallic (industrial) minerals', 'Mined for their physical or chemical properties, not for a metal.', 'phosphate rock (apatite), potash (sylvite), gypsum, limestone, fluorite, graphite, barite, halite, borates, mica, feldspar, quartz'],
    energy: ['Energy minerals', 'Fuels and nuclear ores.', 'coal, uraninite and its oxidation products (autunite)'],
  };
  var OREFORM = [
    ['Magmatic', 'Crystallised or settled out of magma (chromite and PGE layers, nickel sulfides, diamond-bearing kimberlite).'],
    ['Hydrothermal', 'Precipitated from hot water circulating through rock — veins, porphyry copper, lead-zinc deposits.'],
    ['Sedimentary', 'Deposited from water or by evaporation — banded iron formations, evaporites (salt, potash, gypsum), phosphorite, placers.'],
    ['Metamorphic', 'Formed by heat and pressure changing older rock — skarn tungsten, graphite, kyanite.'],
    ['Residual (lateritic)', 'Left behind when weathering removes everything else — bauxite, nickel laterite.'],
  ];

  /* ── host rocks / matrix. c = grain colours (weighted), lus = how the rock surface shines, band = layered, d = what it is, soil = what it weathers into ── */
  var MX = {
    peg: { n: 'Granite pegmatite', c: [['#ead8c6', 4], ['#d9a98c', 3], ['#b9b6b0', 3], ['#e8e4dc', 2], ['#2a2826', 1], ['#c8c0a8', 1]], lus: 'vitreous', k: 'igneous', d: 'Very coarse granite — giant quartz, feldspar and mica crystals from the last water-rich melt of a granite. Rare elements (Li, Be, B, Ta, REE) concentrate there, so pegmatite pockets grow tourmaline, beryl, topaz, spodumene and lepidolite.', soil: 'Weathers to sandy, gravelly grus and kaolin clay.' },
    lepid: { n: 'Lepidolite pegmatite', c: [['#a88ac0', 5], ['#c0a8d4', 3], ['#e8e2e8', 2], ['#8a70a8', 1]], lus: 'pearly', k: 'igneous', d: 'The lithium-rich core zone of a pegmatite: masses of lavender lepidolite mica with quartz and albite, where pink rubellite grows.', soil: 'Weathers to lilac, mica-rich sandy clay.' },
    granite: { n: 'Granite', c: [['#d8b4a0', 4], ['#ece6de', 3], ['#a8a6a2', 3], ['#2c2a28', 2]], lus: 'dull', k: 'igneous', d: 'Coarse-grained igneous rock of quartz, feldspar and mica that cooled slowly deep underground.', soil: 'Weathers to sandy grus and clay soils.' },
    syenite: { n: 'Nepheline syenite', c: [['#9a9c9a', 4], ['#c8c4bc', 3], ['#5a5c5e', 2], ['#2a2c2e', 1]], lus: 'dull', k: 'igneous', d: 'Silica-poor alkaline igneous rock (feldspar + nepheline, no quartz). Hosts sodalite, eudialyte, zircon and rare-earth minerals.', soil: 'Weathers to grey sandy clay.' },
    gabbro: { n: 'Anorthosite / gabbro', c: [['#4a4e52', 4], ['#6a6e72', 3], ['#2c2e30', 2], ['#8a8e90', 1]], lus: 'vitreous', k: 'igneous', d: 'Dark, coarse igneous rock rich in plagioclase feldspar — the home of labradorite.', soil: 'Weathers to brown clay soils.' },
    ultra: { n: 'Peridotite / chromitite', c: [['#3c4a3a', 4], ['#24282a', 3], ['#5a6a4a', 2], ['#141618', 2]], lus: 'dull', k: 'igneous', d: 'Ultramafic rock from the mantle or the base of layered intrusions (Stillwater, Bushveld): olivine and pyroxene with layers of chromite and platinum-group minerals.', soil: 'Weathers to red nickel- and iron-rich laterite.' },
    kimberlite: { n: 'Kimberlite', c: [['#4f6a64', 4], ['#3e5450', 3], ['#6a7c74', 2], ['#8a6a4a', 1], ['#2a3230', 1]], lus: 'dull', k: 'igneous', d: 'A volcanic rock that erupted explosively from over 150 km deep, carrying diamonds and pyrope garnets up in narrow carrot-shaped pipes.', soil: 'Weathers from hard “blue ground” to soft “yellow ground” at the surface.' },
    lamprophyre: { n: 'Lamprophyre (ouachitite)', c: [['#3e4a40', 4], ['#2e3630', 3], ['#5a5440', 2], ['#1e2220', 1]], lus: 'dull', k: 'igneous', d: 'A dark, mica- and pyroxene-rich dike rock. The Yogo dike in Montana carried sapphires up from deep in the crust.', soil: 'Weathers to sticky yellow clay.' },
    basalt: { n: 'Basalt', c: [['#3a3c40', 5], ['#2c2e32', 3], ['#4a4c50', 2], ['#5a4a3a', 1]], lus: 'dull', k: 'igneous', d: 'Dark volcanic lava. Gas bubbles (vesicles) frozen in the lava later fill with zeolites, quartz, agate and native copper.', soil: 'Weathers to dark, fertile clay soils.' },
    rhyolite: { n: 'Rhyolite', c: [['#b58a76', 4], ['#c49a86', 3], ['#9a7464', 2], ['#e0d0c0', 1]], lus: 'dull', k: 'igneous', d: 'Pale, silica-rich volcanic rock. Its gas cavities grow topaz, red beryl and bixbyite; its altered tuffs host fire opal.', soil: 'Weathers to pale sandy soils.' },
    qvein: { n: 'Quartz vein', c: [['#eeeeea', 5], ['#dcdcd4', 3], ['#c9c4b5', 2], ['#b89a6a', 1]], lus: 'vitreous', k: 'vein', d: 'Milky quartz deposited by hot water in cracks through other rocks. Carries gold, stibnite, tetrahedrite, wolframite and other ore minerals.', soil: 'Resists weathering — left as white quartz float and gravel.' },
    gneiss: { n: 'Gneiss / alpine cleft', c: [['#b8b4ac', 3], ['#6a6a68', 3], ['#dcd8d0', 2], ['#3a3a38', 2]], lus: 'pearly', band: 6, k: 'metamorphic', d: 'Banded high-grade metamorphic rock. Open cracks in it (Alpine clefts) grow quartz, adularia, titanite and rutile; graphitic gneiss hosts tanzanite and tsavorite.', soil: 'Weathers to sandy loam.' },
    schist: { n: 'Mica schist', c: [['#9a9890', 4], ['#c0bcb0', 3], ['#6e6a60', 2], ['#d8d0b8', 1]], lus: 'pearly', band: 9, k: 'metamorphic', d: 'Shiny, foliated metamorphic rock of aligned mica flakes. Garnet, staurolite, kyanite and andalusite grow as crystals right through it (porphyroblasts).', soil: 'Weathers to silvery, micaceous clay soils.' },
    slate: { n: 'Slate / hornfels', c: [['#3c3e44', 5], ['#4a4c52', 3], ['#2a2c30', 2]], lus: 'dull', band: 12, k: 'metamorphic', d: 'Fine-grained metamorphosed shale. Chiastolite (andalusite) crystals grow in it near granite intrusions.', soil: 'Weathers to thin stony clay soils.' },
    amph: { n: 'Amphibolite', c: [['#2a322c', 4], ['#3e4a40', 3], ['#5a5e58', 2], ['#c8c4b8', 1]], lus: 'vitreous', band: 8, k: 'metamorphic', d: 'Dark, foliated metamorphic rock of hornblende and plagioclase (metamorphosed basalt). Hosts Mozambique ruby and ruby-zoisite.', soil: 'Weathers to dark red-brown clay.' },
    marble: { n: 'Marble', c: [['#f2f0ea', 5], ['#e2ded6', 3], ['#d0ccc4', 1], ['#c8c0b0', 1]], lus: 'vitreous', k: 'metamorphic', d: 'Recrystallised limestone. Silica-poor and rich in calcium and magnesium, it is the classic host of ruby, spinel, lapis lazuli and phlogopite.', soil: 'Dissolves to thin limy soils and karst.' },
    skarn: { n: 'Skarn', c: [['#7a6a48', 3], ['#5a6a40', 3], ['#a8987a', 2], ['#d8d0c0', 2], ['#3a3020', 1]], lus: 'dull', k: 'metamorphic', d: 'Where hot granite magma met limestone, calcium and silica reacted to grow garnet, pyroxene, vesuvianite, epidote, scheelite and magnetite.', soil: 'Weathers to iron-stained clays.' },
    serp: { n: 'Serpentinite', c: [['#3f6a46', 4], ['#2e5236', 3], ['#5a8a5e', 2], ['#1e2a20', 1], ['#a8b898', 1]], lus: 'greasy', k: 'metamorphic', d: 'Green, slippery-looking rock made when sea water altered mantle peridotite. Hosts jade, demantoid, chromite, benitoite and chrysotile.', soil: 'Weathers to thin, nickel-rich “serpentine barrens” soils.' },
    carb: { n: 'Limestone / dolostone', c: [['#cfcac0', 4], ['#bdb6aa', 3], ['#e2ded6', 2], ['#9a948a', 1]], lus: 'dull', k: 'sedimentary', d: 'Sedimentary carbonate rock made from shells and lime mud. Cavities and veins in it grow fluorite, galena, sphalerite, calcite and celestine (Mississippi Valley-type deposits).', soil: 'Dissolves to red clay (terra rossa) and caves.' },
    shale: { n: 'Shale / mudstone', c: [['#4a4a4c', 4], ['#3a3a3c', 3], ['#5e5c58', 2], ['#2a2a2c', 1]], lus: 'dull', band: 14, k: 'sedimentary', d: 'Fine-grained rock of compacted mud. Grows pyrite cubes and marcasite nodules; Colombian emeralds grow in calcite veins through black shale.', soil: 'Weathers to sticky clay soils.' },
    sandstone: { n: 'Sandstone / claystone', c: [['#d8c8a8', 4], ['#c8b490', 3], ['#e8dcc4', 2], ['#a88a68', 1]], lus: 'dull', band: 10, k: 'sedimentary', d: 'Cemented sand and clay layers. Silica-rich ground water filling cracks in it formed the opal fields of Coober Pedy and Lightning Ridge.', soil: 'Weathers to sandy soils.' },
    ironstone: { n: 'Ironstone', c: [['#6b3a1e', 4], ['#5a2e18', 3], ['#8a4a28', 2], ['#a86a3a', 1]], lus: 'dull', k: 'sedimentary', d: 'Iron-oxide-cemented rock. Boulder opal fills cracks inside Queensland ironstone concretions.', soil: 'Weathers to red-brown, iron-rich soils.' },
    bif: { n: 'Banded iron formation', c: [['#8a2a1e', 3], ['#3a3a40', 3], ['#b05a3a', 2], ['#5a5a62', 2]], lus: 'submetallic', band: 7, k: 'sedimentary', d: '2.5-billion-year-old layers of hematite/magnetite and chert, laid down as early oceans gained oxygen — the world’s main iron ore, and the home of tiger’s eye.', soil: 'Weathers to iron-rich red soils and hard iron caps.' },
    chert: { n: 'Chert / novaculite', c: [['#d8d0c4', 4], ['#c4bcae', 3], ['#e8e4dc', 2], ['#a89a8a', 1]], lus: 'waxy', k: 'sedimentary', d: 'Hard microcrystalline quartz rock. Wavellite and variscite form on its fractures; jasper is a coloured chert.', soil: 'Resists weathering — left as angular chips.' },
    evap: { n: 'Evaporite clay', c: [['#b8a08a', 4], ['#a08870', 3], ['#d0c4b4', 2], ['#8a7058', 1]], lus: 'dull', band: 12, k: 'sedimentary', d: 'Clays and salt beds left when ancient seas and desert lakes dried up. Halite, sylvite (potash), gypsum, anhydrite and borates crystallise in them.', soil: 'Salty playa crusts and gypsum soils.' },
    gossan: { n: 'Gossan (oxidised zone)', c: [['#8a4a20', 4], ['#a35a28', 3], ['#6a3a18', 2], ['#c07a3a', 2], ['#4a2a14', 1]], lus: 'dull', k: 'supergene', d: 'The rusty, limonite-stained cap where rain and air have oxidised a sulfide orebody. Secondary minerals grow in its cavities: azurite, malachite, wulfenite, vanadinite, cerussite, smithsonite, turquoise.', soil: 'Rusty iron-oxide soils that prospectors follow to ore.' },
    sulfide: { n: 'Massive sulfide / porphyry ore', c: [['#8a8070', 3], ['#b8a060', 2], ['#5a5650', 3], ['#d8d0c0', 1]], lus: 'submetallic', k: 'vein', d: 'Ore rock made largely of sulfide minerals (pyrite, chalcopyrite, bornite, sphalerite, galena) from hot fluids above cooling magma — Butte, Montana is a classic.', soil: 'Oxidises to a gossan.' },
    carbonatite: { n: 'Carbonatite', c: [['#e0d0b8', 4], ['#c8b090', 3], ['#a8805a', 2], ['#3a2a20', 1]], lus: 'dull', k: 'igneous', d: 'Rare igneous rock made of carbonate minerals; the world’s main source of rare earths (Mountain Pass, Bayan Obo), niobium and phosphate.', soil: 'Weathers to phosphate- and REE-rich residual soils.' },
    laterite: { n: 'Laterite', c: [['#a8502a', 4], ['#c06a3a', 3], ['#8a3a20', 2], ['#d8a070', 1]], lus: 'dull', k: 'residual', d: 'Deep red tropical weathering crust left after rain leaches the soluble elements away — bauxite (aluminium) and nickel laterite form this way.', soil: 'Is itself a soil — hard red laterite and bauxite.' },
    mnore: { n: 'Manganese ore', c: [['#2a2426', 4], ['#3a3034', 3], ['#5a4448', 2], ['#141012', 1]], lus: 'submetallic', k: 'sedimentary', d: 'Black manganese-oxide rock of the Kalahari manganese field — the home of sugilite.', soil: 'Weathers to black manganese-stained soils.' },
    gravel: { n: 'Alluvial gravel (placer)', c: [['#8c8478', 3], ['#6f6a63', 2], ['#a89c88', 2], ['#5d544c', 1]], lus: 'dull', k: 'placer', d: 'Stream and river gravels. Heavy, hard minerals weathered out of their host rock (gold, platinum, sapphire, garnet, zircon, diamond) collect here and are panned or sluiced.', soil: 'Is loose sediment.' },
    none: { n: '—', c: [['#888888', 1]], lus: 'dull', k: '', d: '', soil: '' },
  };

  /* ── geological environments ── */
  var ENV = {
    magmatic: ['Magmatic', 'Crystallised directly from cooling magma.'],
    mantle: ['Deep mantle (kimberlite/lamproite)', 'Grew 150–250 km down and was carried up by explosive kimberlite eruptions.'],
    peg: ['Pegmatite', 'Grew slowly in the water-rich last melt of a granite — open pockets give large, perfect crystals.'],
    hydro: ['Hydrothermal vein', 'Precipitated from hot, mineral-laden water flowing through cracks — veins, vugs and cavities.'],
    alpine: ['Alpine cleft', 'Grew in open fractures in metamorphic rock as hot fluids cooled during mountain building.'],
    skarn: ['Contact metamorphic (skarn)', 'Grew where hot magma intruded and reacted with limestone or marble.'],
    meta: ['Regional metamorphic', 'Grew in solid rock under heat and pressure during mountain building — usually as embedded crystals.'],
    volcanic: ['Volcanic cavity', 'Filled gas bubbles and cracks in lava as hot water and gases moved through it.'],
    sed: ['Sedimentary', 'Formed in or from sediments — chemical precipitation, concretions and replacement.'],
    evap: ['Evaporite', 'Crystallised as sea water or desert-lake water evaporated.'],
    supergene: ['Oxidised zone (supergene)', 'Formed near the surface when rain and air broke down primary ore minerals and new minerals grew in their place.'],
    residual: ['Residual (lateritic weathering)', 'Left behind after deep tropical weathering removed everything else.'],
    placer: ['Placer', 'Weathered out of its host rock and concentrated by water in stream gravels — usually found loose and water-worn.'],
    biogenic: ['Biogenic', 'Made by living things — shells, coral, tree resin, plant matter.'],
    impact: ['Meteorite impact', 'Melted and thrown out by a meteorite impact.'],
    lab: ['Mostly lab-grown', 'The well-formed crystals seen on sale are grown artificially; natural material is usually massive.'],
  };

  /* ── per species: s(id, habit, arrangement, host rock, environment, cleavage/fracture, ore type) ──
     arrangements: grp = prismatic group growing from the matrix · spray = radiating spray · eq = intergrown equant crystals on matrix
     emb = crystals embedded in the rock (porphyroblasts / phenocrysts) · tab = tabular plates standing on matrix · blade = bladed crystals in matrix
     book = mica books in matrix · ret = reticulated lattice · cross = cruciform twin · mass = massive with host-rock veins
     float = loose crystal (placer or floater) · keep = aggregate drawn by its own painter (botryoidal, druzy, radiating balls, opal, agate …) */
  var S = {};
  function s(id, h, a, x, v, c, o) { S[id] = { habit: h, arr: a, matrix: x, env: v, cleave: c, ore: o || '' }; }
  function v(id, o) { S[id] = Object.assign({ _v: 1 }, o); }   // a variety: only what differs from its species

  /* native elements */
  s('gold', 'Nuggets, flakes and grains in placers; in quartz veins as wiry, dendritic or leafy gold; octahedral crystals rare', 'keep', 'qvein', 'hydro', 'None; malleable — hackly fracture', 'precious');
  s('silver', 'Wiry and arborescent (dendritic), plates and masses; cubic/octahedral crystals rare', 'keep', 'qvein', 'hydro', 'None; malleable — hackly fracture', 'precious');
  s('copper', 'Dendritic/arborescent, wire, sheets and masses; rare cubic or dodecahedral crystals', 'keep', 'basalt', 'hydro', 'None; malleable — hackly fracture', 'nonferrous');
  s('platinum', 'Grains and small nuggets (placer); cubic crystals very rare', 'keep', 'ultra', 'magmatic', 'None; malleable — hackly fracture', 'precious');
  s('diamond', 'Octahedral, also dodecahedral (rounded by resorption) and cubic; spinel-law twins (flat triangular macles)', 'emb', 'kimberlite', 'mantle', 'Perfect octahedral {111} in four directions', 'nonmetal');
  s('bismuth', 'Natural bismuth is massive, granular or foliated; the iridescent stepped “hopper” crystals are grown from melt in a lab', 'float', 'qvein', 'lab', 'Perfect basal {0001}', 'nonferrous');
  s('sulphur', 'Dipyramidal and thick tabular crystals; crusts and masses around volcanic vents', 'eq', 'carb', 'evap', 'Imperfect {001}; conchoidal fracture', 'nonmetal');
  s('graphite', 'Foliated hexagonal plates and flakes; scaly or earthy masses', 'book', 'marble', 'meta', 'Perfect basal {0001} — flexible flakes', 'nonmetal');
  /* sulfates, tungstates, molybdates, chromates */
  s('anhydrite', 'Massive or granular; rare blocky to tabular crystals', 'tab', 'evap', 'evap', 'Three directions at right angles (perfect {010}, {100}, good {001}) — breaks into near-cubes', 'nonmetal');
  s('brochantite', 'Acicular to slender prismatic crystals in sprays and velvety crusts', 'spray', 'gossan', 'supergene', 'Perfect {010}', 'nonferrous');
  s('celestine', 'Tabular to prismatic crystals; fibrous veins; lines geodes and septarian nodules', 'tab', 'carb', 'sed', 'Perfect {001}, good {210}', 'nonmetal');
  s('chalcanthite', 'Natural crystals are rare — usually crusts, stalactites and fibrous veinlets on mine walls; large blue crystals are grown in a lab', 'eq', 'gossan', 'supergene', 'Imperfect {110}; conchoidal fracture; dissolves in water', 'nonferrous');
  s('gypsum', 'Tabular and bladed (selenite), swallowtail twins, fibrous (satin spar), rosettes (desert rose), massive (alabaster)', 'blade', 'evap', 'evap', 'Perfect {010} in one direction — peels into flexible sheets', 'nonmetal');
  s('scheelite', 'Dipyramidal (pseudo-octahedral) crystals; granular masses', 'emb', 'skarn', 'skarn', 'Distinct {101}', 'nonferrous');
  s('wulfenite', 'Thin to thick square tabular plates; dipyramidal', 'tab', 'gossan', 'supergene', 'Distinct {011}', 'nonferrous');
  s('barite', 'Tabular plates, often in cockscomb crests or rosettes (desert rose); prismatic; massive', 'tab', 'carb', 'hydro', 'Perfect {001} and {210} — three directions', 'nonmetal');
  s('crocoite', 'Long prismatic to acicular crystals in jackstraw, criss-cross clusters', 'ret', 'gossan', 'supergene', 'Distinct {110}', 'nonferrous');
  /* sulfides */
  s('bornite', 'Massive and granular; crude pseudo-cubic crystals rare; tarnishes iridescent (“peacock ore”)', 'mass', 'sulfide', 'hydro', 'Poor {111}; uneven fracture', 'nonferrous');
  s('chalcopyrite', 'Tetrahedral (sphenoidal) crystals; usually massive', 'eq', 'qvein', 'hydro', 'Poor {011}; uneven fracture', 'nonferrous');
  s('cinnabar', 'Rhombohedral to thick tabular crystals, often twinned; usually granular, massive or crusts', 'eq', 'qvein', 'hydro', 'Perfect prismatic {10-10}', 'nonferrous');
  s('covellite', 'Thin hexagonal plates; foliated masses', 'tab', 'sulfide', 'supergene', 'Perfect basal {0001} — flexible plates', 'nonferrous');
  s('galena', 'Cubes and cubo-octahedra; massive, granular', 'eq', 'carb', 'hydro', 'Perfect cubic {100} — three directions at 90°', 'nonferrous');
  s('marcasite', 'Tabular crystals in cockscomb and spearhead twins; radiating nodules; stalactitic', 'tab', 'shale', 'sed', 'Poor {110}; uneven fracture', 'nonmetal');
  s('millerite', 'Capillary (hair-like) needles in radiating sprays and tufts', 'keep', 'carb', 'hydro', 'Perfect rhombohedral {10-11}', 'nonferrous');
  s('orpiment', 'Short prismatic crystals; foliated, columnar or kidney-shaped masses', 'grp', 'carb', 'hydro', 'Perfect {010} — flexible lamellae', 'nonferrous');
  s('pyrite', 'Striated cubes, pyritohedra and octahedra; nodules, “suns”, massive; the most common sulfide', 'emb', 'shale', 'sed', 'Indistinct; conchoidal to uneven fracture', 'nonmetal');
  v('rainbow_pyrite', { habit: 'Stalactitic and botryoidal fine-grained pyrite with an iridescent surface film', arr: 'mass', matrix: 'shale' });
  s('realgar', 'Short prismatic, striated crystals; granular crusts', 'grp', 'carb', 'hydro', 'Good {010}', 'nonferrous');
  s('sphalerite', 'Tetrahedral and dodecahedral crystals, often twinned and distorted; massive (black “blackjack”)', 'eq', 'carb', 'hydro', 'Perfect dodecahedral {011} — six directions', 'nonferrous');
  s('stibnite', 'Long prismatic to bladed crystals, striated lengthwise, often bent; radiating sprays', 'spray', 'qvein', 'hydro', 'Perfect {010}', 'nonferrous');
  s('molybdenite', 'Hexagonal tabular plates and foliated scales; flexible', 'book', 'qvein', 'hydro', 'Perfect basal {0001}', 'nonferrous');
  s('acanthite', 'Pseudo-cubic and octahedral crystals (after high-temperature argentite), arborescent; usually massive', 'mass', 'qvein', 'hydro', 'Indistinct; sectile', 'precious');
  s('sperrylite', 'Cubes and cubo-octahedra; usually tiny grains', 'emb', 'ultra', 'magmatic', 'Indistinct {100}; conchoidal fracture', 'precious');
  s('tetrahedrite', 'Tetrahedral crystals; massive', 'eq', 'qvein', 'hydro', 'None; uneven fracture', 'nonferrous');
  s('pentlandite', 'Massive and granular, intergrown with pyrrhotite as flame-like exsolution lamellae', 'mass', 'ultra', 'magmatic', 'None; parting on {111}', 'nonferrous');
  s('proustite', 'Prismatic to scalenohedral “ruby silver” crystals; massive', 'grp', 'qvein', 'hydro', 'Distinct rhombohedral {10-11}', 'precious');
  /* oxides */
  s('corundum', 'Barrel-shaped hexagonal prisms and steep dipyramids; flat tabular tablets', 'emb', 'marble', 'meta', 'None; parting on {0001} and {10-11}', 'nonmetal');
  v('ruby', { habit: 'Flat to stubby hexagonal tablets with a flat basal face', matrix: 'marble' });
  v('star_ruby', { matrix: 'marble' });
  v('sapphire', { habit: 'Barrel-shaped hexagonal prisms and dipyramids; usually recovered as water-worn crystals from gravels', arr: 'float', matrix: 'gravel', env: 'placer' });
  v('star_sapphire', { arr: 'float', matrix: 'gravel', env: 'placer' });
  v('color_change_sapphire', { arr: 'float', matrix: 'gravel', env: 'placer' });
  v('padparadscha', { arr: 'float', matrix: 'gravel', env: 'placer' });
  v('yogo_sapphire', { habit: 'Thin flat hexagonal tablets with rhombohedral edges, embedded in the dike rock', arr: 'emb', matrix: 'lamprophyre', env: 'magmatic' });
  v('montana_sapphire', { habit: 'Water-worn barrel-shaped prisms and pebbles from gravel bars', arr: 'float', matrix: 'gravel', env: 'placer' });
  s('chrysoberyl', 'Thick tabular crystals; V-shaped contact twins and pseudo-hexagonal cyclic trillings', 'emb', 'peg', 'peg', 'Distinct {110}; conchoidal fracture', '');
  v('alexandrite', { matrix: 'schist', env: 'meta', habit: 'Pseudo-hexagonal trillings and tabular crystals in phlogopite mica schist' });
  v('cats_eye_alexandrite', { matrix: 'schist', env: 'meta' });
  s('spinel', 'Octahedra, often flattened spinel-law twins (macles)', 'emb', 'marble', 'meta', 'None; octahedral parting; conchoidal fracture', '');
  v('chromite', { habit: 'Octahedra rare; massive, granular and nodular layers (chromitite)', arr: 'mass', matrix: 'ultra', env: 'magmatic', cleave: 'None; uneven fracture', ore: 'ferrous' });
  s('cassiterite', 'Short prismatic to dipyramidal crystals, “knee” (elbow) twins; fibrous “wood tin”; placer pebbles', 'grp', 'granite', 'hydro', 'Imperfect {100}', 'nonferrous');
  s('zincite', 'Natural crystals are rare (massive, granular in Franklin marble); the gem crystals are by-products of zinc smelting', 'float', 'marble', 'lab', 'Perfect prismatic {10-10}', 'nonferrous');
  s('magnetite', 'Octahedra and dodecahedra; massive and granular; strongly magnetic', 'emb', 'schist', 'meta', 'None; octahedral parting', 'ferrous');
  s('rutile', 'Striated prismatic to acicular crystals; reticulated “sagenite” twins at 60°; elbow twins; needles inside quartz', 'ret', 'qvein', 'alpine', 'Distinct {110}', 'nonferrous');
  s('brookite', 'Thin tabular plates, often with an hourglass zone', 'tab', 'gneiss', 'alpine', 'Poor {120}', 'nonferrous');
  s('hematite', 'Tabular “iron roses”, micaceous (specularite), reniform/botryoidal (“kidney ore”), oolitic, earthy red ochre', 'keep', 'bif', 'sed', 'None; parting on {0001} and {10-11}', 'ferrous');
  s('cuprite', 'Octahedra, cubes, dodecahedra; capillary “chalcotrichite”', 'eq', 'gossan', 'supergene', 'Interrupted octahedral {111}', 'nonferrous');
  s('columbite', 'Short prismatic to thick tabular, heavy black crystals', 'emb', 'peg', 'peg', 'Distinct {010}', 'nonferrous');
  s('psilomelane', 'Botryoidal, reniform, stalactitic and massive manganese oxides (romanèchite)', 'keep', 'mnore', 'supergene', 'None; conchoidal fracture', 'ferrous');
  v('psilomelane_dendrite', { habit: 'Dendritic — fern-like manganese-oxide films on fracture surfaces (mineral dendrites, not fossils)', arr: 'keep', matrix: 'carb', env: 'sed' });
  /* hydroxides */
  s('brucite', 'Tabular hexagonal plates, foliated; fibrous (nemalite)', 'tab', 'serp', 'meta', 'Perfect basal {0001}', 'nonmetal');
  s('goethite', 'Botryoidal, reniform and stalactitic with a radiating fibrous inside; acicular; earthy (limonite)', 'keep', 'gossan', 'supergene', 'Perfect {010}', 'ferrous');
  s('diaspore', 'Thin platy to bladed crystals; scaly masses', 'tab', 'marble', 'meta', 'Perfect {010}', 'nonferrous');
  s('manganite', 'Striated prismatic crystals in bundles; columnar', 'grp', 'qvein', 'hydro', 'Perfect {010}', 'ferrous');
  /* halides */
  s('atacamite', 'Slender prismatic to tabular crystals; fibrous and granular', 'grp', 'gossan', 'supergene', 'Perfect {010}', 'nonferrous');
  s('creedite', 'Radiating sprays of prismatic crystals forming spiky balls', 'keep', 'gossan', 'hydro', 'Perfect {100}', '');
  s('cryolite', 'Pseudo-cubic crystals; usually massive', 'mass', 'peg', 'peg', 'None; parting gives near-cubic pieces', 'nonmetal');
  s('fluorite', 'Cubes and octahedra, colour-zoned; penetration twins; massive', 'eq', 'carb', 'hydro', 'Perfect octahedral {111} — four directions', 'nonmetal');
  s('halite', 'Cubes and hopper crystals; massive rock salt', 'eq', 'evap', 'evap', 'Perfect cubic {100} — three directions at 90°', 'nonmetal');
  s('sylvite', 'Cubes and cubo-octahedra; massive (potash ore)', 'eq', 'evap', 'evap', 'Perfect cubic {100} — three directions at 90°', 'nonmetal');
  /* carbonates */
  s('aragonite', 'Acicular to prismatic sprays; pseudo-hexagonal cyclic twins (sixlings); coralloidal (flos ferri); stalactitic', 'spray', 'evap', 'sed', 'Distinct {010}', 'nonmetal');
  s('azurite', 'Prismatic to tabular crystals, rosettes; nodules; earthy', 'grp', 'gossan', 'supergene', 'Perfect {011}', 'nonferrous');
  v('druzy_azurite', { habit: 'Druzy crusts of tiny glittering crystals', arr: 'keep' });
  s('calcite', 'Rhombohedra, scalenohedra (“dog-tooth”), prisms and plates — over 800 crystal forms; massive limestone and marble', 'eq', 'carb', 'hydro', 'Perfect rhombohedral {10-14} — three directions not at 90°', 'nonmetal');
  s('cerussite', 'Tabular to prismatic crystals; reticulated lattices and cyclic “sixling” twins', 'ret', 'gossan', 'supergene', 'Distinct {110}', 'nonferrous');
  s('dolomite', 'Curved, saddle-shaped rhombohedra; massive (dolostone)', 'eq', 'carb', 'hydro', 'Perfect rhombohedral {10-11}', 'nonmetal');
  s('magnesite', 'Usually massive, compact and porcelain-like; rhombohedra rare', 'mass', 'serp', 'meta', 'Perfect rhombohedral {10-11}', 'nonmetal');
  s('malachite', 'Botryoidal and stalactitic with concentric banding; fibrous; acicular crystals rare', 'keep', 'gossan', 'supergene', 'Perfect {201} (seldom seen)', 'nonferrous');
  s('rhodochrosite', 'Rhombohedra (Sweet Home mine), scalenohedra; banded stalactitic masses (Argentina)', 'eq', 'qvein', 'hydro', 'Perfect rhombohedral {10-11}', 'ferrous');
  s('smithsonite', 'Botryoidal and reniform crusts; rhombohedra rare', 'keep', 'gossan', 'supergene', 'Perfect rhombohedral {10-11}', 'nonferrous');
  s('aurichalcite', 'Acicular to lath-like crystals in feathery tufts and crusts', 'keep', 'gossan', 'supergene', 'Perfect {010}', 'nonferrous');
  s('siderite', 'Curved rhombohedra and scalenohedra; massive, concretionary (clay ironstone)', 'eq', 'qvein', 'hydro', 'Perfect rhombohedral {10-11}', 'ferrous');
  s('gaspeite', 'Massive and nodular', 'mass', 'gossan', 'supergene', 'Rhombohedral (rarely seen)', '');
  /* phosphates */
  s('apatite', 'Hexagonal prisms and tabular crystals; massive and nodular (phosphorite)', 'grp', 'peg', 'peg', 'Indistinct {0001}; conchoidal fracture', 'nonmetal');
  s('brazilianite', 'Short prismatic, spear-shaped crystals', 'grp', 'peg', 'peg', 'Good {010}', '');
  s('lazulite', 'Steep dipyramidal crystals; granular masses', 'emb', 'qvein', 'meta', 'Indistinct {110}', '');
  s('phosphosiderite', 'Botryoidal crusts; small prismatic crystals', 'keep', 'ironstone', 'supergene', 'Good {010}', '');
  s('purpurite', 'Massive — an alteration of lithium-iron phosphates in pegmatites', 'mass', 'peg', 'peg', 'Good {100}', '');
  s('pyromorphite', 'Hexagonal barrel-shaped prisms, often hollow (cavernous)', 'grp', 'gossan', 'supergene', 'Imperfect {10-11}', 'nonferrous');
  s('variscite', 'Nodules and veins (massive); crystals rare', 'mass', 'chert', 'sed', 'Good {010}', '');
  v('druzy_variscite', { habit: 'Druzy crusts of tiny crystals', arr: 'keep' });
  s('herderite', 'Short prismatic to thick tabular crystals', 'grp', 'peg', 'peg', 'Poor {110}', '');
  s('wavellite', 'Radiating spheres and stellate discs of needles on rock fractures', 'keep', 'chert', 'sed', 'Perfect {110}', '');
  s('autunite', 'Thin square tabular plates; scaly crusts; glows green under UV', 'tab', 'granite', 'supergene', 'Perfect basal {001} — mica-like', 'energy');
  s('turquoise', 'Massive, nodular and vein-filling; microscopic crystals', 'mass', 'gossan', 'supergene', 'Perfect {001} (not seen in massive material)', '');
  s('vanadinite', 'Hexagonal prisms, barrel-shaped, sometimes hollow', 'grp', 'gossan', 'supergene', 'None; conchoidal fracture', 'nonferrous');
  s('monazite', 'Flattened prismatic, wedge-shaped crystals; grains in beach and river sands', 'emb', 'peg', 'peg', 'Distinct {100}', 'nonferrous');
  s('amblygonite', 'Short prismatic crystals; usually large cleavable masses', 'emb', 'peg', 'peg', 'Perfect {100}, good {110}', 'nonferrous');
  /* arsenates */
  s('adamite', 'Wedge-like prisms in sprays and druzy crusts', 'spray', 'gossan', 'supergene', 'Good {101}', '');
  s('erythrite', 'Striated prismatic to bladed crystals in radiating tufts; earthy pink crusts (“cobalt bloom”)', 'spray', 'gossan', 'supergene', 'Perfect {010}', '');
  s('mimetite', 'Hexagonal barrel-shaped prisms; botryoidal (campylite)', 'grp', 'gossan', 'supergene', 'Poor {10-11}', 'nonferrous');
  s('legrandite', 'Prismatic crystals in sprays and sheaves', 'spray', 'gossan', 'supergene', 'Poor {100}', '');
  /* borates */
  s('howlite', 'Cauliflower-like nodules in clay; crystals rare', 'mass', 'evap', 'evap', 'None in nodules; uneven fracture', 'nonmetal');
  s('ulexite', 'Parallel fibrous veins (“TV stone”) and cotton-ball masses', 'keep', 'evap', 'evap', 'Perfect {010}', 'nonmetal');
  s('colemanite', 'Short prismatic to equant crystals; lines geodes', 'grp', 'evap', 'evap', 'Perfect {010}', 'nonmetal');
  s('hambergite', 'Prismatic, striated crystals', 'grp', 'peg', 'peg', 'Perfect {010}', '');
  /* rocks & organics */
  s('coal', 'Massive, banded — rank rises from lignite to bituminous to anthracite with heat and burial', 'keep', 'shale', 'sed', 'None; cleats (joints); anthracite has conchoidal fracture', 'energy');
  s('bauxite', 'Massive, earthy and pisolitic (pea-sized round grains)', 'mass', 'laterite', 'residual', 'None; earthy fracture', 'nonferrous');
  s('limestone', 'Massive, bedded rock, often full of fossil shells', 'mass', 'carb', 'sed', 'None (each calcite grain cleaves rhombohedrally)', 'nonmetal');
  s('amber', 'Nodules, drops and flows of fossil tree resin', 'keep', 'sandstone', 'biogenic', 'None; conchoidal fracture', '');
  s('pearl', 'Spherical to baroque concretions of nacre grown by molluscs', 'keep', 'none', 'biogenic', 'None', '');
  s('coral', 'Branching (arborescent) skeletons of marine coral polyps', 'keep', 'none', 'biogenic', 'None; uneven fracture', '');
  s('jet', 'Massive — fossilised driftwood buried in shale', 'mass', 'shale', 'biogenic', 'None; conchoidal fracture', '');
  s('ammolite', 'Iridescent nacre layers of fossil ammonite shells', 'mass', 'shale', 'biogenic', 'None; flakes along layers', '');
  s('mother_of_pearl', 'Nacre layers lining mollusc shells', 'keep', 'none', 'biogenic', 'None; splits along layers', '');
  s('fossil_coral', 'Massive, silicified (agatised) coral colonies', 'mass', 'carb', 'sed', 'None; conchoidal fracture', '');
  s('peanut_wood', 'Massive petrified driftwood with pale “peanut” borings', 'mass', 'shale', 'sed', 'None; conchoidal fracture', '');
  /* mineraloids */
  s('opal', 'Amorphous — fills seams, cavities and nodules; replaces wood, shells and bone', 'keep', 'sandstone', 'sed', 'None; conchoidal fracture', '');
  v('black_opal', { matrix: 'sandstone', habit: 'Nodules (“nobbies”) and seams in claystone' });
  v('boulder_opal', { matrix: 'ironstone', habit: 'Seams and veins filling cracks in ironstone concretions' });
  v('koroit_opal', { matrix: 'ironstone', habit: 'Fine veins and patterns through ironstone nuts' }); v('yowah_opal', { matrix: 'ironstone', habit: 'Kernels and veins inside ironstone “nuts”' });
  v('fire_opal', { matrix: 'rhyolite', env: 'volcanic', habit: 'Nodules and cavity fillings in rhyolite' }); v('welo_opal', { matrix: 'rhyolite', env: 'volcanic', habit: 'Nodules in a weathered volcanic (rhyolitic) ignimbrite layer' });
  v('hyalite_opal', { matrix: 'basalt', env: 'volcanic', habit: 'Glassy botryoidal crusts on volcanic rock' }); v('contraluz_opal', { matrix: 'rhyolite', env: 'volcanic' }); v('chocolate_opal', { matrix: 'rhyolite', env: 'volcanic' });
  v('blue_opal', { matrix: 'rhyolite', env: 'volcanic' }); v('morado_opal', { matrix: 'rhyolite', env: 'volcanic' }); v('girasol_opal', { matrix: 'rhyolite', env: 'volcanic' });
  s('obsidian', 'Massive volcanic glass — no crystals; quenched too fast for any to grow', 'keep', 'rhyolite', 'volcanic', 'None; perfect conchoidal fracture (razor-sharp edges)', '');
  v('snowflake_obsidian', { habit: 'Volcanic glass with radiating spherulites of cristobalite (“snowflakes”)' });
  s('moldavite', 'Splash-form tektites with sculptured, pitted surfaces', 'keep', 'none', 'impact', 'None; conchoidal fracture', '');
  /* silicates — nesosilicates */
  s('olivine', 'Short prismatic to thick tabular crystals (rare); usually granular — green nodules (xenoliths) carried up in basalt', 'emb', 'basalt', 'mantle', 'Poor {010}; conchoidal fracture', '');
  s('garnet', 'Rhombic dodecahedra and trapezohedra, or both combined; granular masses', 'emb', 'schist', 'meta', 'None; dodecahedral parting; conchoidal fracture', 'nonmetal');
  v('pyrope', { matrix: 'kimberlite', env: 'mantle', habit: 'Rounded grains and dodecahedra in kimberlite and peridotite' });
  v('rhodolite', { matrix: 'gneiss' });
  v('spessartine', { matrix: 'peg', env: 'peg', arr: 'eq', habit: 'Sharp dodecahedra and trapezohedra in pegmatite pockets' });
  v('grossular', { matrix: 'skarn', env: 'skarn', arr: 'eq', habit: 'Dodecahedra and trapezohedra, often in crusts of intergrown crystals' });
  v('tsavorite', { matrix: 'gneiss', env: 'meta', arr: 'emb', habit: 'Rounded crystals and nodules (“potatoes”) in graphitic gneiss' });
  v('andradite', { matrix: 'skarn', env: 'skarn', arr: 'eq' });
  v('demantoid', { matrix: 'serp', env: 'meta', arr: 'emb', habit: 'Rounded grains and nodules in serpentinite, often with “horsetail” chrysotile inclusions' });
  v('melanite', { matrix: 'syenite', env: 'magmatic', arr: 'emb' });
  v('topazolite', { matrix: 'serp', env: 'meta', arr: 'eq' });
  v('uvarovite', { matrix: 'ultra', env: 'meta', arr: 'keep', habit: 'Druzy crusts of tiny bright green dodecahedra on chromite' });
  v('mali_garnet', { matrix: 'skarn', env: 'skarn', arr: 'eq' });
  v('star_garnet', { arr: 'float', matrix: 'gravel', env: 'placer', habit: 'Dodecahedra and trapezohedra weathered out of mica schist into gravels (Emerald Creek, Idaho)' });
  s('zircon', 'Short prismatic tetragonal crystals capped by dipyramids; rounded grains in sands', 'emb', 'syenite', 'magmatic', 'Indistinct {110}; conchoidal fracture', 'nonferrous');
  s('topaz', 'Prismatic crystals striated lengthwise, with wedge or pyramidal terminations; often doubly terminated in rhyolite cavities', 'grp', 'peg', 'peg', 'Perfect basal {001}', '');
  v('imperial_topaz', { matrix: 'qvein', env: 'hydro', habit: 'Long prismatic crystals from kaolinised hydrothermal veins (Ouro Preto, Brazil)' });
  s('andalusite', 'Square prisms with nearly square cross-sections', 'emb', 'schist', 'meta', 'Good {110}', 'nonmetal');
  v('chiastolite', { matrix: 'slate', env: 'meta', habit: 'Square prisms in slate and hornfels with a dark cross of carbon inclusions' });
  s('kyanite', 'Long bladed (flattened) crystals, often radiating; hardness differs along (4.5) and across (6.5) the blade', 'blade', 'schist', 'meta', 'Perfect {100}, good {010}', 'nonmetal');
  s('sillimanite', 'Long slender prisms; fibrous (fibrolite)', 'spray', 'gneiss', 'meta', 'Perfect {010}', 'nonmetal');
  s('staurolite', 'Prismatic crystals; cruciform twins — 90° “fairy crosses” and 60° X-shaped crosses', 'cross', 'schist', 'meta', 'Distinct {010}', '');
  s('titanite', 'Wedge-shaped (“envelope”) crystals, often twinned', 'grp', 'gneiss', 'alpine', 'Distinct {110}', '');
  s('phenakite', 'Rhombohedral, short prismatic or lens-shaped crystals; often twinned', 'grp', 'peg', 'peg', 'Distinct {11-20}', '');
  s('dumortierite', 'Fibrous to columnar radiating aggregates; usually massive in quartz', 'spray', 'qvein', 'meta', 'Good {100}', '');
  s('datolite', 'Short prismatic to equant crystals; porcelain-like nodules (Michigan)', 'eq', 'basalt', 'volcanic', 'None', '');
  s('euclase', 'Prismatic crystals, striated lengthwise', 'grp', 'peg', 'peg', 'Perfect {010}', '');
  s('clinohumite', 'Grains and rare crystals in marble', 'emb', 'marble', 'skarn', 'Poor {001}', '');
  s('grandidierite', 'Elongated prisms; granular masses', 'emb', 'gneiss', 'meta', 'Perfect {100}', '');
  s('kornerupine', 'Prismatic crystals; columnar and fibrous', 'emb', 'gneiss', 'meta', 'Good {110}', '');
  s('ekanite', 'Rounded metamict pebbles from gem gravels', 'float', 'gravel', 'placer', 'None; conchoidal fracture', '');
  s('axinite', 'Sharp-edged, wedge-shaped (axe-head) triclinic crystals', 'grp', 'skarn', 'skarn', 'Good {100}', '');
  s('epidote', 'Prismatic crystals striated lengthwise, in fan-shaped groups', 'grp', 'skarn', 'skarn', 'Perfect {001}', '');
  s('hemimorphite', 'Thin tabular blades in fan-shaped groups; botryoidal crusts', 'keep', 'gossan', 'supergene', 'Perfect {110}', 'nonferrous');
  s('vesuvianite', 'Square prisms with pyramids; massive (californite)', 'grp', 'skarn', 'skarn', 'Poor {110}', '');
  s('zoisite', 'Prismatic crystals striated lengthwise; massive', 'emb', 'gneiss', 'meta', 'Perfect {010}', '');
  v('tanzanite', { habit: 'Striated prismatic crystals from pockets in graphitic gneiss (Merelani Hills)', arr: 'grp' });
  v('thulite', { arr: 'mass' }); v('ruby_zoisite', { arr: 'mass', habit: 'Massive green zoisite amphibolite with embedded ruby crystals (Longido, Tanzania)' });
  /* cyclosilicates */
  s('beryl', 'Hexagonal prisms with flat basal terminations', 'grp', 'peg', 'peg', 'Imperfect basal {0001}', 'nonferrous');
  v('emerald', { matrix: 'shale', env: 'hydro', habit: 'Hexagonal prisms in calcite veins through black shale (Colombia) or in phlogopite schist' });
  v('morganite', { habit: 'Short, tabular hexagonal crystals' }); v('red_beryl', { matrix: 'rhyolite', env: 'volcanic', habit: 'Short hexagonal prisms in rhyolite cavities and fractures' });
  s('pezzottaite', 'Tabular hexagonal (trigonal) crystals', 'tab', 'peg', 'peg', 'Imperfect basal', '');
  s('iolite', 'Short prismatic, pseudo-hexagonal twinned crystals; grains and pebbles', 'emb', 'gneiss', 'meta', 'Poor {010}', '');
  s('dioptase', 'Short prismatic crystals with rhombohedral terminations', 'eq', 'gossan', 'supergene', 'Perfect rhombohedral {10-11}', '');
  s('tourmaline', 'Long prismatic crystals with a rounded triangular cross-section, striated lengthwise; radiating “suns”', 'grp', 'peg', 'peg', 'None (poor basal); conchoidal fracture', 'nonmetal');
  v('chrome_tourmaline', { matrix: 'gneiss', env: 'meta' });
  s('benitoite', 'Flat triangular dipyramids (the only common mineral of its symmetry class)', 'eq', 'serp', 'hydro', 'Poor {10-11}', '');
  s('eudialyte', 'Massive, granular in nepheline syenite; rhombohedral crystals rare', 'mass', 'syenite', 'magmatic', 'Indistinct {0001}', 'nonferrous');
  s('sugilite', 'Massive, granular', 'mass', 'mnore', 'meta', 'Poor', '');
  /* inosilicates — pyroxenes and amphiboles */
  s('jade', 'Massive, tough interlocking felt of microscopic crystals (nephrite: fibrous amphibole; jadeite: granular pyroxene)', 'mass', 'serp', 'meta', 'None visible — extremely tough; splintery fracture', '');
  s('maw_sit_sit', 'Massive rock (kosmochlor, jadeite, chromite)', 'mass', 'serp', 'meta', 'None; splintery fracture', '');
  s('diopside', 'Short prismatic crystals with square to eight-sided cross-sections', 'grp', 'marble', 'skarn', 'Good {110} — two directions at 87°', '');
  v('chrome_diopside', { matrix: 'ultra', env: 'mantle' });
  s('enstatite', 'Prismatic crystals; usually granular in peridotite and meteorites', 'emb', 'ultra', 'magmatic', 'Good {210} — two directions at 88°', '');
  s('spodumene', 'Flattened prismatic crystals, deeply striated and etched; giant crystals in pegmatites', 'grp', 'peg', 'peg', 'Perfect {110} — two directions at 87°', 'nonferrous');
  s('rhodonite', 'Tabular crystals rare; usually massive and granular with black manganese-oxide veins', 'keep', 'skarn', 'meta', 'Perfect {110} and {1-10} — two directions at about 92°', 'ferrous');
  s('charoite', 'Massive, fibrous and swirling', 'mass', 'syenite', 'skarn', 'Good in three directions', '');
  s('larimar', 'Fibrous, radiating masses filling cavities in basalt', 'mass', 'basalt', 'volcanic', 'Perfect {100}', '');
  s('actinolite', 'Long prismatic to acicular crystals in radiating groups; fibrous (asbestiform)', 'spray', 'schist', 'meta', 'Perfect {110} — two directions at 56° and 124°', '');
  s('augite', 'Short prismatic crystals with an eight-sided cross-section; phenocrysts in basalt', 'emb', 'basalt', 'magmatic', 'Good {110} — two directions at 87°', '');
  s('nuummite', 'Massive, fibrous amphibole rock (anthophyllite–gedrite)', 'mass', 'gneiss', 'meta', 'Perfect amphibole cleavage', '');
  /* phyllosilicates */
  s('apophyllite', 'Pseudo-cubic prisms with steep pyramids; tabular plates', 'grp', 'basalt', 'volcanic', 'Perfect basal {001}', '');
  s('serpentine', 'Massive and platy (antigorite) or fibrous (chrysotile)', 'mass', 'serp', 'meta', 'Perfect {001}', '');
  s('kammererite', 'Pseudo-hexagonal tabular crystals, often twisted', 'tab', 'ultra', 'hydro', 'Perfect basal {001}', '');
  s('seraphinite', 'Feathery, fibrous-micaceous masses with silvery chatoyant flashes', 'mass', 'schist', 'meta', 'Perfect basal {001}', '');
  s('chrysocolla', 'Botryoidal crusts and massive (amorphous to cryptocrystalline)', 'keep', 'gossan', 'supergene', 'None; conchoidal fracture', 'nonferrous');
  s('lepidolite', 'Micaceous books and scaly granular masses', 'book', 'peg', 'peg', 'Perfect basal {001}', 'nonferrous');
  s('muscovite', 'Pseudo-hexagonal tabular “books”', 'book', 'peg', 'peg', 'Perfect basal {001} — peels into thin flexible sheets', 'nonmetal');
  s('fuchsite', 'Scaly, micaceous masses of chromium mica', 'mass', 'schist', 'meta', 'Perfect basal {001}', '');
  s('phlogopite', 'Pseudo-hexagonal tabular books', 'book', 'marble', 'meta', 'Perfect basal {001}', 'nonmetal');
  s('prehnite', 'Botryoidal and globular crusts; tabular crystals in fans', 'keep', 'basalt', 'volcanic', 'Good {001}', '');
  s('cavansite', 'Radiating spherical rosettes of blue needles on zeolites', 'keep', 'basalt', 'volcanic', 'Good {010}', '');
  /* tectosilicates — quartz */
  s('quartz', 'Six-sided prisms ending in six-faced points (two rhombohedra), striated across the prism; also massive, druzy and microcrystalline (chalcedony)', 'grp', 'qvein', 'hydro', 'None; conchoidal fracture', 'nonmetal');
  v('amethyst', { matrix: 'basalt', env: 'volcanic', habit: 'Short points lining geodes and gas cavities in basalt (Brazil, Uruguay); also in veins', short: 1 });
  v('amethyst_geode', { arr: 'keep', matrix: 'basalt', env: 'volcanic', habit: 'Geode — a hollow gas cavity in basalt lava lined with inward-pointing amethyst crystals over a chalcedony rind' });
  v('citrine_geode', { arr: 'keep', matrix: 'basalt', env: 'volcanic', habit: 'Geode lined with yellow-orange quartz (usually amethyst geodes heated to turn them citrine-coloured)' });
  v('druzy_amethyst', { arr: 'keep', matrix: 'basalt', env: 'volcanic', habit: 'Druzy — a sparkling crust of tiny amethyst points' });
  v('ametrine', { matrix: 'carb', env: 'hydro', habit: 'Prismatic crystals with amethyst and citrine sectors, from hydrothermal veins in dolomitic limestone (Anahí, Bolivia)' });
  v('citrine', { matrix: 'peg', env: 'peg', habit: 'Prismatic crystals; natural citrine is uncommon — most sold is heated amethyst' });
  v('smoky_quartz', { matrix: 'peg', env: 'peg', habit: 'Prismatic crystals from granite pegmatite pockets, darkened by natural radiation' });
  v('rose_quartz', { arr: 'mass', matrix: 'peg', env: 'peg', habit: 'Massive cores of pegmatites; true crystals are very rare' }); v('star_rose_quartz', { arr: 'mass', matrix: 'peg', env: 'peg' });
  v('aventurine', { arr: 'mass', matrix: 'qvein', env: 'meta', habit: 'Massive quartzite glittering with fuchsite or hematite flakes' });
  v('tigers_eye', { arr: 'keep', matrix: 'bif', env: 'sed', habit: 'Fibrous — quartz replacing crocidolite asbestos veins in banded iron formation' }); v('hawks_eye', { arr: 'keep', matrix: 'bif', env: 'sed' }); v('tigers_eye_matrix', { arr: 'keep', matrix: 'bif', env: 'sed' }); v('pietersite', { arr: 'keep', matrix: 'bif', env: 'sed', habit: 'Brecciated fibrous chalcedony and quartz (Namibia, China)' });
  v('herkimer_diamond', { arr: 'float', matrix: 'carb', env: 'hydro', habit: 'Short, very clear doubly terminated crystals that grew free in dolostone cavities (“floaters”)' });
  v('dumortierite_quartz', { arr: 'mass', matrix: 'qvein', env: 'meta', habit: 'Massive quartz coloured by fibrous dumortierite' });
  v('chalcedony', { arr: 'keep', matrix: 'basalt', env: 'volcanic', habit: 'Botryoidal, mammillary and nodular — microscopic fibres of quartz' });
  v('agate', { arr: 'keep', matrix: 'basalt', env: 'volcanic', habit: 'Concentrically banded nodules (amygdales) filling gas cavities in lava' }); v('agate_geode', { arr: 'keep', matrix: 'basalt', env: 'volcanic', habit: 'Hollow banded nodules lined with quartz crystals' });
  v('moss_agate', { arr: 'keep', matrix: 'gravel', env: 'volcanic', habit: 'Chalcedony nodules with moss-like manganese/iron-oxide inclusions, weathered into river gravels' }); v('dendritic_agate', { arr: 'keep', matrix: 'gravel', env: 'volcanic' });
  v('fire_agate', { arr: 'keep', matrix: 'rhyolite', env: 'volcanic', habit: 'Botryoidal chalcedony with thin iridescent limonite layers' });
  v('onyx', { arr: 'keep', matrix: 'basalt', env: 'volcanic', habit: 'Straight parallel-banded chalcedony' }); v('sardonyx', { arr: 'keep', matrix: 'basalt', env: 'volcanic' }); v('carnelian', { arr: 'keep', matrix: 'gravel', env: 'volcanic', habit: 'Nodules and pebbles weathered out of lava into gravels' });
  v('chrysoprase', { arr: 'keep', matrix: 'laterite', env: 'residual', habit: 'Veins and nodules in weathered nickel-rich serpentinite' });
  v('bloodstone', { arr: 'mass', matrix: 'basalt', env: 'volcanic', habit: 'Massive green chalcedony with red jasper spots, filling cavities in basalt' });
  v('jasper', { arr: 'keep', matrix: 'chert', env: 'sed', habit: 'Massive, opaque microcrystalline quartz coloured by iron oxides; nodules and beds' }); v('mookaite', { arr: 'mass', matrix: 'chert', env: 'sed', habit: 'Massive radiolarite (radiolarian chert)' });
  /* feldspars and feldspathoids */
  s('orthoclase', 'Prismatic to tabular crystals; Carlsbad, Baveno and Manebach twins; phenocrysts in granite', 'emb', 'granite', 'magmatic', 'Perfect {001}, good {010} — two directions at 90° (“orthoclase” = straight break)', 'nonmetal');
  v('moonstone', { matrix: 'peg', env: 'peg', habit: 'Cleavable masses from weathered pegmatite dikes (Sri Lanka)' }); v('cats_eye_moonstone', { matrix: 'peg', env: 'peg' }); v('star_moonstone', { matrix: 'peg', env: 'peg' });
  v('adularia', { arr: 'grp', matrix: 'gneiss', env: 'alpine', habit: 'Pseudo-orthorhombic prisms in Alpine clefts' });
  s('microcline', 'Blocky prismatic crystals; Baveno twins; perthite intergrowths', 'grp', 'peg', 'peg', 'Perfect {001}, good {010} — two directions at 89.5°', 'nonmetal');
  s('albite', 'Platy (cleavelandite) and tabular crystals; striated by polysynthetic twinning', 'tab', 'peg', 'peg', 'Perfect {001}, good {010} — two directions at about 94°', 'nonmetal');
  s('oligoclase', 'Cleavable masses and grains', 'emb', 'granite', 'magmatic', 'Perfect {001}, good {010}', 'nonmetal');
  s('sunstone', 'Cleavable masses and phenocrysts with reflective copper or hematite platelets (Oregon sunstone grows in basalt)', 'emb', 'basalt', 'magmatic', 'Perfect {001}, good {010}', '');
  s('labradorite', 'Cleavable masses and tabular crystals with labradorescence', 'mass', 'gabbro', 'magmatic', 'Perfect {001}, good {010} — two directions at about 86°', 'nonmetal');
  s('sodalite', 'Massive in nepheline syenite; dodecahedral crystals rare', 'mass', 'syenite', 'magmatic', 'Poor dodecahedral {110}', '');
  s('lazurite', 'Dodecahedral crystals (rare) in marble; usually massive (lapis lazuli)', 'emb', 'marble', 'skarn', 'Imperfect {110}', '');
  s('lapis_lazuli', 'Massive rock: lazurite with calcite, diopside and pyrite', 'mass', 'marble', 'skarn', 'None; uneven fracture', '');
  s('hauyne', 'Small dodecahedra and rounded grains in volcanic rocks', 'emb', 'basalt', 'volcanic', 'Distinct {110}', '');
  s('nepheline', 'Short hexagonal prisms; usually massive in syenite', 'emb', 'syenite', 'magmatic', 'Poor {10-10}', 'nonmetal');
  s('scapolite', 'Square prisms with pyramids', 'grp', 'marble', 'skarn', 'Distinct {100} and {110}', '');
  s('danburite', 'Prismatic crystals with wedge-shaped terminations (like topaz)', 'grp', 'carb', 'hydro', 'Poor {001}', '');
  /* zeolites */
  s('heulandite', 'Coffin-shaped tabular crystals', 'tab', 'basalt', 'volcanic', 'Perfect {010}', '');
  s('stilbite', 'Sheaf-like (bow-tie) aggregates of thin tabular crystals', 'keep', 'basalt', 'volcanic', 'Perfect {010}', '');
  s('thomsonite', 'Radiating spheres and fans of needles; eyes in polished nodules', 'keep', 'basalt', 'volcanic', 'Perfect {010}', '');
  s('scolecite', 'Slender prismatic to acicular crystals in radiating sprays', 'keep', 'basalt', 'volcanic', 'Perfect {110}', '');

  /* ── merge into TMGemData (varieties inherit from their species) ── */
  function rec(id, depth) { var x = S[id], e = D.get(id); if (depth > 6) return null;
    var par = e && e.p ? rec(e.p, depth + 1) : null;
    if (!x) return par; if (!x._v) return x; return Object.assign({}, par || {}, x); }
  D.list.forEach(function (e) { var x = rec(e.id, 0); if (!x) return;
    e.habit = x.habit; e.arr = x.arr; e.matrix = x.matrix; e.env = x.env; e.cleave = x.cleave; e.ore = x.ore || ''; e.short = x.short || 0;
    var m = MX[x.matrix]; e.mxName = m && x.matrix !== 'none' ? m.n : ''; });
  /* habit terms mentioned in a habit description (for the glossary chips) */
  var TRX = { prismatic: /prism/i, columnar: /columnar/i, acicular: /acicular|needle/i, filiform: /capillary|filiform|hair/i, fibrous: /fibr/i, bladed: /\bblade|bladed/i, tabular: /tabular|tablet/i,
    platy: /\bplat(y|es?)\b|lamell/i, micaceous: /micaceous|foliated|\bbooks?\b|sheets|scal(es|y)\b|flakes/i, equant: /equant|blocky/i, cubic: /\bcub(e|es|ic|o)/i, octahedral: /octahed/i, dodecahedral: /dodecahed/i,
    tetrahedral: /tetrahed/i, pyritohedral: /pyritohed/i, rhombohedral: /rhombohed/i, scalenohedral: /scalenohed/i, dipyramidal: /dipyram/i, hopper: /hopper/i, radiating: /radiat|spray|\bfans?\b|fan-shaped|suns/i,
    stellate: /stellate/i, sheaf: /sheaf|sheaves|bow-tie/i, reticulated: /reticulat|lattice|jackstraw|criss-cross/i, dendritic: /dendrit|arborescent|fern|branching/i, wiry: /\bwir(e|es|y)\b/i,
    botryoidal: /botryoid/i, reniform: /reniform|kidney/i, mammillary: /mammillary/i, globular: /spher(e|ical)|globular|\bballs?\b/i, stalactitic: /stalactit/i, druzy: /druz/i, geode: /geode|amygdal/i,
    nodular: /nodul|concretion|nobbies/i, massive: /massive/i, granular: /granular|\bgrains\b/i, pisolitic: /pisolit|oolit/i, twinned: /twin/i, striated: /striat/i };
  var TERMRX = Object.keys(HABIT).map(function (k) { return [k, TRX[k] || new RegExp(k, 'i')]; });
  function terms(text) { var out = []; TERMRX.forEach(function (t) { if (t[1].test(text || '')) out.push(t[0]); }); return out; }
  // in-game specimen ids → the data entry whose habit and host rock they show
  var GAMEHAB = { cabinet_tourmaline: 'schorl', montana_fluorite: 'fluorite', idaho_stibnite: 'stibnite', clark_fork_pyrite: 'pyrite', lightning_quartz: 'quartz', stillwater_chromite: 'chromite', stillwater_pge: 'sperrylite',
    flint_creek_tetrahedrite: 'tetrahedrite', sapphire_mtn_kyanite: 'kyanite', noxon_cinnabar: 'cinnabar', bitterroot_muscovite: 'muscovite', helena_calcite: 'calcite', yogo_sapphire: 'yogo_sapphire',
    camp_tourmaline: 'watermelon_tourmaline', camp_emerald: 'emerald', camp_ruby: 'ruby', camp_amethyst: 'amethyst', camp_diamond: 'diamond', camp_topaz: 'imperial_topaz', camp_alexandrite: 'alexandrite',
    quartz: 'quartz', pyrite: 'pyrite', garnet: 'almandine', emerald: 'emerald', ruby: 'ruby', amethyst: 'amethyst', diamond: 'diamond', topaz: 'imperial_topaz', alexandrite: 'alexandrite', ree: 'monazite',
    tourmaline: 'rubellite', feldspar: 'orthoclase', mica: 'muscovite', calcite: 'calcite', citrine: 'citrine' };
  w.TMGemHab = { HABIT: HABIT, WHY: WHY, CLEAVE: CLEAVE, ORE: ORE, OREFORM: OREFORM, MX: MX, ENV: ENV, GAMEHAB: GAMEHAB, terms: terms,
    pos: function (text, k) { var m = (TRX[k] || new RegExp(k, 'i')).exec(text || ''); return m ? m.index : 1e9; },   // how early a term appears (= how typical it is)
    of: function (q) { var e = D.get(q); return e && e.arr ? e : null; } };
  D.hab = w.TMGemHab;
})(window);
