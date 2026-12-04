/* ─────────────────────────────────────────────────────────────────────────────
   tm-gemgeo.js — where every mineral in TMGemData comes from in the real world, how rare it is,
   what industry uses it for and what it's worth. Adds to each TMGemData entry:
     e.rarity  1 very common · 2 common · 3 uncommon · 4 rare · 5 very rare · 6 one or two sources on Earth
               (species abundance from Mindat locality counts; for gem varieties, how rare gem quality is)
     e.uses    industrial / economic uses (what gives it real-world value beyond looks)
     e.crit    1 if it is an ore of a commodity on the U.S. 2025 List of Critical Minerals
     e.price   [usd, unit, source] reference value
     e.locs    [[locality, ISO country, lat, lng], …] classic localities — linked to the game map
     e.value   0–100 real-world value index (price × rarity × industrial importance), used for in-game value
   Production figures: USGS Mineral Commodity Summaries 2026 (2025 estimates). Gem prices: typical trade
   ranges for fine faceted/cabochon material, 1–3 ct, which vary widely with quality.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';
  var D = w.TMGemData; if (!D || D.geo) return;
  var CC = { US: 'USA', CA: 'Canada', MX: 'Mexico', BR: 'Brazil', CO: 'Colombia', PE: 'Peru', CL: 'Chile', BO: 'Bolivia', AR: 'Argentina', UY: 'Uruguay', DO: 'Dominican Republic', HN: 'Honduras', GT: 'Guatemala',
    AU: 'Australia', NZ: 'New Zealand', ZA: 'South Africa', NA: 'Namibia', BW: 'Botswana', ZW: 'Zimbabwe', ZM: 'Zambia', CD: 'DR Congo', TZ: 'Tanzania', KE: 'Kenya', MG: 'Madagascar', MZ: 'Mozambique', NG: 'Nigeria', ET: 'Ethiopia',
    MA: 'Morocco', ML: 'Mali', AO: 'Angola', CN: 'China', IN: 'India', LK: 'Sri Lanka', MM: 'Myanmar', TH: 'Thailand', KH: 'Cambodia', VN: 'Vietnam', AF: 'Afghanistan', PK: 'Pakistan', RU: 'Russia', KZ: 'Kazakhstan', UZ: 'Uzbekistan',
    TJ: 'Tajikistan', MN: 'Mongolia', JP: 'Japan', ID: 'Indonesia', NO: 'Norway', SE: 'Sweden', FI: 'Finland', GL: 'Greenland', DE: 'Germany', CZ: 'Czech Republic', AT: 'Austria', CH: 'Switzerland', IT: 'Italy', ES: 'Spain', PT: 'Portugal',
    FR: 'France', GB: 'United Kingdom', PL: 'Poland', RO: 'Romania', UA: 'Ukraine', TR: 'Turkey', IR: 'Iran', SI: 'Slovenia', IS: 'Iceland', OM: 'Oman', EG: 'Egypt', GH: 'Ghana', CI: 'Ivory Coast', BE: 'Belgium', IL: 'Israel', GR: 'Greece', NP: 'Nepal', GN: 'Guinea', JM: 'Jamaica' };
  var CONT = { US: 'North America', CA: 'North America', MX: 'North America', HN: 'North America', GT: 'North America', DO: 'North America', GL: 'North America', BR: 'South America', CO: 'South America', PE: 'South America', CL: 'South America', BO: 'South America', AR: 'South America', UY: 'South America',
    AU: 'Oceania', NZ: 'Oceania', ZA: 'Africa', NA: 'Africa', BW: 'Africa', ZW: 'Africa', ZM: 'Africa', CD: 'Africa', TZ: 'Africa', KE: 'Africa', MG: 'Africa', MZ: 'Africa', NG: 'Africa', ET: 'Africa', MA: 'Africa', ML: 'Africa', AO: 'Africa', EG: 'Africa', GH: 'Africa', CI: 'Africa',
    CN: 'Asia', IN: 'Asia', LK: 'Asia', MM: 'Asia', TH: 'Asia', KH: 'Asia', VN: 'Asia', AF: 'Asia', PK: 'Asia', KZ: 'Asia', UZ: 'Asia', TJ: 'Asia', MN: 'Asia', JP: 'Asia', ID: 'Asia', IR: 'Asia', OM: 'Asia', TR: 'Asia', IL: 'Asia', RU: 'Europe / Asia',
    NO: 'Europe', SE: 'Europe', FI: 'Europe', DE: 'Europe', CZ: 'Europe', AT: 'Europe', CH: 'Europe', IT: 'Europe', ES: 'Europe', PT: 'Europe', FR: 'Europe', GB: 'Europe', PL: 'Europe', RO: 'Europe', UA: 'Europe', SI: 'Europe', IS: 'Europe', BE: 'Europe', GR: 'Europe', NP: 'Asia', GN: 'Africa', JM: 'North America' };
  var RAR = ['', 'Very common', 'Common', 'Uncommon', 'Rare', 'Very rare — a few deposits worldwide', 'Single known deposit'];
  // USGS Mineral Commodity Summaries 2026 — 2025 estimated mine production (leading countries)
  var PROD = {
    gold: { unit: 't gold', src: 'USGS MCS 2026', price: '$3,300 / troy oz (2025 avg)', rows: [['China', 380], ['Russia', 310], ['Australia', 280], ['Canada', 200], ['United States', 160], ['Ghana', 150], ['Mexico', 140], ['Kazakhstan', 130], ['Uzbekistan', 130], ['Peru', 110]], world: '3,300 t' },
    silver: { unit: 't silver', src: 'USGS MCS 2026', price: '$38 / troy oz (2025 avg)', rows: [['Mexico', 6300], ['Peru', 3600], ['China', 3400], ['Bolivia', 1500], ['Chile', 1400], ['Poland', 1300], ['Russia', 1200], ['United States', 1100], ['Australia', 1000]], world: '26,000 t' },
    copper: { unit: 'kt copper', src: 'USGS MCS 2026', price: '$4.80 / lb COMEX (2025 avg)', rows: [['Chile', 5300], ['DR Congo', 3200], ['Peru', 2700], ['China', 1800], ['Russia', 1300], ['United States', 1000], ['Zambia', 940], ['Australia', 730], ['Indonesia', 710], ['Kazakhstan', 710]], world: '23,000 kt' },
    ree: { unit: 't rare-earth oxide', src: 'USGS MCS 2026', price: 'NdPr oxide $69/kg · Nd oxide $73/kg · Ce oxide $1.71/kg (2025)', rows: [['China', 270000], ['United States', 51000], ['Australia', 29000], ['Myanmar', 22000], ['Thailand', 4800], ['India', 2900], ['Madagascar', 2700], ['Russia', 2600], ['Brazil', 2000], ['Nigeria', 1500]], world: '390,000 t' },
    diamond: { unit: 'thousand carats (gem quality)', src: 'USGS MCS 2026', price: 'varies with size, colour, clarity and cut', rows: [['Russia', 21000], ['Angola', 13000], ['Botswana', 13000], ['Canada', 13000], ['Namibia', 2300], ['South Africa', 2100], ['DR Congo', 2000], ['Lesotho', 700], ['Zimbabwe', 530], ['Sierra Leone', 460]], world: '69,000 thousand ct' },
  };
  // G(id, rarity, uses, critical?, [usd, unit], [[locality, CC, lat, lng], …])  — uses '^' = same as the parent species
  var X = {};
  function G(id, r, u, c, p, l) { X[id] = { rarity: r, uses: u, crit: c ? 1 : 0, price: p, locs: l || [] }; }
  /* ── native elements ── */
  G('gold', 3, 'Monetary reserves, jewellery, bullion and coins; electronics connectors and bonding wire (corrosion-proof conductor), dentistry, aerospace coatings.', 0, [106, 'per gram (2025 avg $3,300/oz)'], [['Carlin Trend, Nevada', 'US', 40.9, -116.3], ['Witwatersrand Basin', 'ZA', -26.2, 27.9], ['Super Pit, Kalgoorlie', 'AU', -30.78, 121.5], ['Muruntau', 'UZ', 41.5, 64.6], ['Bonanza Creek, Klondike', 'CA', 63.97, -139.3], ['Gold Creek, Montana', 'US', 46.6, -112.93]]);
  G('silver', 3, 'Electronics and solar (photovoltaic) cells — highest electrical conductivity of any metal; brazing and solder, catalysts, mirrors, medicine (antimicrobial), coins and jewellery. On the 2025 U.S. critical minerals list.', 1, [1.22, 'per gram (2025 avg $38/oz)'], [['Kongsberg', 'NO', 59.67, 9.65], ['Cerro Rico, Potosí', 'BO', -19.62, -65.75], ['Comstock Lode, Nevada', 'US', 39.31, -119.65], ['Fresnillo', 'MX', 23.17, -102.87], ['Silver Valley, Idaho', 'US', 47.5, -116.0]]);
  G('copper', 2, 'Electrical wiring and motors, construction (plumbing, roofing), transportation, electronics, alloys (brass, bronze). Added to the 2025 U.S. critical minerals list.', 1, [9.7, 'per kg (2025 COMEX $4.80/lb)'], [['Keweenaw Peninsula, Michigan', 'US', 47.24, -88.45], ['Butte, Montana', 'US', 46.01, -112.53], ['Chuquicamata', 'CL', -22.3, -68.9], ['Bisbee, Arizona', 'US', 31.44, -109.92], ['Kolwezi', 'CD', -10.72, 25.47]]);
  G('platinum', 4, 'Catalytic converters, hydrogen fuel cells, petroleum and chemical catalysts, glass-fibre bushings, medical implants and jewellery. Platinum-group metals are critical minerals.', 1, [40, 'per gram (≈ $1,250/oz)'], [['Bushveld Complex', 'ZA', -25.4, 27.5], ['Norilsk', 'RU', 69.35, 88.2], ['Stillwater Complex, Montana', 'US', 45.4, -109.88], ['Nizhny Tagil, Urals', 'RU', 57.9, 59.97]]);
  G('diamond', 4, 'Gemstones; industrial diamond (mostly synthetic) for cutting, drilling, grinding and polishing; heat spreaders and high-power electronics.', 0, [5000, 'per carat (1 ct, good quality — very wide range)'], [['Kimberley', 'ZA', -28.74, 24.77], ['Jwaneng', 'BW', -24.6, 24.73], ['Mir pipe, Yakutia', 'RU', 62.53, 113.99], ['Argyle (closed 2020)', 'AU', -16.72, 128.39], ['Diavik, NWT', 'CA', 64.49, -110.27], ['Crater of Diamonds, Arkansas', 'US', 34.03, -93.67]]);
  G('bismuth', 4, 'Lead-free solders and free-machining alloys, pharmaceuticals (bismuth subsalicylate), cosmetics pigments, fusible alloys for fire sprinklers.', 1, [10, 'per kg (metal)'], [['Schneeberg, Saxony', 'DE', 50.59, 12.64], ['Tasna, Potosí', 'BO', -20.6, -65.9]]);
  G('sulphur', 2, 'Sulfuric acid (fertilisers, metal leaching, batteries) — the most-used industrial chemical; rubber vulcanisation, fungicides. Mostly recovered from oil and gas today.', 0, [0.1, 'per kg'], [['Agrigento, Sicily', 'IT', 37.3, 13.6], ['Kawah Ijen volcano', 'ID', -8.06, 114.24], ['Yellowstone, Wyoming', 'US', 44.6, -110.5]]);
  /* ── sulfates · tungstates · molybdates · chromates ── */
  G('anhydrite', 2, 'Cement additive (set retarder), fertiliser, sulfuric acid feedstock; carved as an ornamental stone ("angelite").', 0, [15, 'specimen'], [['Stassfurt', 'DE', 51.85, 11.58], ['Naica, Chihuahua', 'MX', 27.85, -105.5]]);
  G('brochantite', 3, 'Minor copper ore; collector mineral.', 0, [60, 'specimen'], [['Bisbee, Arizona', 'US', 31.44, -109.92], ['Chuquicamata', 'CL', -22.3, -68.9], ['Tsumeb', 'NA', -19.25, 17.71]]);
  G('celestine', 3, 'Main source of strontium: fireworks and flares (red), ferrite magnets, glass, drilling fluids.', 0, [40, 'specimen (Madagascar geode)'], [['Sakoany, Mahajanga', 'MG', -15.9, 46.4], ['Put-in-Bay, Lake Erie', 'US', 41.65, -82.82]]);
  G('chalcanthite', 3, 'Copper ore in arid oxidised deposits; historically a source of copper sulfate.', 0, [30, 'specimen'], [['Chuquicamata', 'CL', -22.3, -68.9], ['Planet mine, Arizona', 'US', 34.25, -114.1]]);
  G('gypsum', 1, 'Drywall/plasterboard and plaster, cement set retarder, soil conditioner, food and pharmaceutical filler.', 0, [12, 'per tonne (crude)'], [['Cave of Crystals, Naica', 'MX', 27.85, -105.5], ['White Sands, New Mexico', 'US', 32.78, -106.17]]);
  G('scheelite', 3, 'Major ore of tungsten — hard-metal cutting tools, armour, filaments; tungsten is a critical mineral.', 1, [80, 'specimen / faceted per carat'], [['Xuebaoding, Sichuan', 'CN', 32.5, 104.1], ['Mill City, Nevada', 'US', 40.68, -118.06]]);
  G('wulfenite', 3, 'Minor ore of molybdenum and lead; prized collector mineral.', 0, [150, 'fine specimen'], [['Red Cloud mine, Arizona', 'US', 33.07, -114.33], ['Los Lamentos, Chihuahua', 'MX', 29.3, -105.9], ['Mežica', 'SI', 46.52, 14.85]]);
  G('barite', 1, 'Weighting agent in oil and gas drilling mud (most use), radiation shielding, medical X-ray contrast (barium meal), paint filler. Barite is a critical mineral.', 1, [200, 'per tonne (approx.)'], [['Frizington, Cumbria', 'GB', 54.53, -3.49], ['Elk Creek, South Dakota', 'US', 44.29, -103.3]]);
  G('crocoite', 5, 'Collector mineral only (the element chromium was discovered in crocoite in 1797).', 0, [200, 'fine specimen'], [['Adelaide mine, Dundas, Tasmania', 'AU', -41.88, 145.42]]);
  /* ── sulfides & sulfosalts ── */
  G('bornite', 2, 'Important copper ore.', 1, [20, 'specimen'], [['Butte, Montana', 'US', 46.01, -112.53], ['Dzhezkazgan', 'KZ', 47.8, 67.7]]);
  G('chalcopyrite', 1, 'The most important copper ore — about 70% of the world\'s copper.', 1, [15, 'specimen'], [['Butte, Montana', 'US', 46.01, -112.53], ['Huarón', 'PE', -11.0, -76.4], ['Freiberg', 'DE', 50.92, 13.34]]);
  G('cinnabar', 3, 'The only significant ore of mercury (now heavily restricted); historic red pigment vermilion.', 0, [50, 'specimen'], [['Almadén', 'ES', 38.77, -4.84], ['Tongren, Guizhou', 'CN', 27.7, 109.2], ['New Idria, California', 'US', 36.42, -120.67], ['Noxon, Montana', 'US', 47.32, -115.7]]);
  G('covellite', 3, 'Copper ore in enrichment zones.', 1, [40, 'specimen'], [['Leonard mine, Butte, Montana', 'US', 46.02, -112.51], ['Calabona, Sardinia', 'IT', 40.6, 8.3]]);
  G('galena', 1, 'Principal ore of lead (batteries, radiation shielding) and a major source of silver; lead is on the 2025 critical list.', 1, [15, 'specimen'], [['Coeur d\'Alene district, Idaho', 'US', 47.52, -116.12], ['Joplin (Tri-State), Missouri', 'US', 37.08, -94.5], ['Broken Hill, NSW', 'AU', -31.95, 141.47]]);
  G('marcasite', 2, 'Minor source of sulfur; specimen mineral (unstable, decays in damp air).', 0, [10, 'specimen'], [['Dover cliffs', 'GB', 51.13, 1.32], ['Joplin, Missouri', 'US', 37.08, -94.5]]);
  G('millerite', 3, 'Nickel ore (minor); nickel is a critical mineral for batteries and stainless steel.', 1, [40, 'specimen'], [['Halls Gap, Kentucky', 'US', 37.36, -84.62], ['Sudbury, Ontario', 'CA', 46.6, -81.0]]);
  G('orpiment', 3, 'Arsenic source; historic yellow pigment.', 0, [60, 'specimen'], [['Shimen, Hunan', 'CN', 29.6, 111.4], ['Getchell mine, Nevada', 'US', 41.2, -117.27]]);
  G('pyrite', 1, 'Sulfur and sulfuric acid source (historically); gold often hides in pyrite ("refractory" ore); specimen and ornamental use.', 0, [10, 'specimen'], [['Navajún, La Rioja', 'ES', 42.07, -2.11], ['Huanzala', 'PE', -9.86, -76.98], ['Clark Fork, Montana', 'US', 46.65, -113.1]]);
  G('rainbow_pyrite', 5, '^', 0, [30, 'polished piece'], [['Ulyanovsk region', 'RU', 54.3, 48.4]]);
  G('realgar', 3, 'Arsenic source; historic pigment.', 0, [80, 'specimen'], [['Shimen, Hunan', 'CN', 29.6, 111.4], ['Getchell mine, Nevada', 'US', 41.2, -117.27]]);
  G('sphalerite', 1, 'The main ore of zinc — galvanising steel, die-casting alloys, brass, batteries; also gallium, germanium and indium by-products (all critical minerals).', 1, [60, 'faceted per carat (gem material)'], [['Picos de Europa', 'ES', 43.2, -4.8], ['Tri-State district, Missouri', 'US', 37.08, -94.5], ['Coeur d\'Alene, Idaho', 'US', 47.5, -116.1]]);
  G('stibnite', 3, 'The main ore of antimony — flame retardants, lead-acid batteries, ammunition; antimony is a critical mineral.', 1, [50, 'specimen'], [['Ichinokawa mine, Shikoku', 'JP', 33.86, 133.1], ['Xikuangshan, Hunan', 'CN', 27.75, 111.48], ['Yellow Pine, Idaho', 'US', 44.95, -115.49]]);
  G('molybdenite', 2, 'Main ore of molybdenum (high-strength steels, catalysts) and rhenium (jet engine superalloys).', 0, [20, 'specimen'], [['Climax, Colorado', 'US', 39.37, -106.18], ['Butte, Montana', 'US', 46.01, -112.53]]);
  G('acanthite', 3, 'Important silver ore.', 1, [80, 'specimen'], [['Freiberg', 'DE', 50.92, 13.34], ['Guanajuato', 'MX', 21.02, -101.26], ['Comstock Lode, Nevada', 'US', 39.31, -119.65]]);
  G('sperrylite', 5, 'Platinum ore.', 1, [100, 'crystal'], [['Stillwater Complex, Montana', 'US', 45.4, -109.87], ['Sudbury, Ontario', 'CA', 46.6, -81.0], ['Norilsk', 'RU', 69.35, 88.2]]);
  G('tetrahedrite', 2, 'Copper ore and an important source of silver and antimony.', 1, [30, 'specimen'], [['Flint Creek, Montana', 'US', 46.55, -113.6], ['Casapalca', 'PE', -11.65, -76.23]]);
  G('proustite', 4, 'Minor silver ore; collector mineral.', 1, [300, 'specimen'], [['Chañarcillo', 'CL', -27.85, -70.4], ['Schneeberg, Saxony', 'DE', 50.59, 12.64]]);
  /* ── oxides & hydroxides ── */
  G('corundum', 2, 'Abrasives (emery), refractories; synthetic corundum for watch crystals, phone camera covers and lasers; gems ruby and sapphire.', 0, [5, 'industrial / specimen'], [['Mogok', 'MM', 22.92, 96.51], ['Ratnapura', 'LK', 6.68, 80.4], ['Rock Creek, Montana', 'US', 46.17, -113.66]]);
  G('ruby', 4, 'Gemstone; synthetic ruby was used in the first laser (1960).', 0, [3000, 'per carat (fine, 1–2 ct; Burmese far more)'], [['Mogok', 'MM', 22.92, 96.51], ['Montepuez', 'MZ', -13.13, 39.0], ['Luc Yen', 'VN', 22.1, 104.7], ['Chanthaburi', 'TH', 12.6, 102.1]]);
  G('sapphire', 4, 'Gemstone (synthetic sapphire is used for scratch-proof windows and LED substrates).', 0, [1000, 'per carat (fine blue, 1–2 ct)'], [['Ratnapura', 'LK', 6.68, 80.4], ['Ilakaka', 'MG', -22.68, 45.21], ['Kashmir (Padar)', 'IN', 33.4, 76.2], ['Yogo Gulch, Montana', 'US', 46.98, -110.17]]);
  G('yogo_sapphire', 6, '^', 0, [2000, 'per carat (stones over 1 ct are rare)'], [['Yogo Gulch, Judith Basin County, Montana', 'US', 46.98, -110.17]]);
  G('montana_sapphire', 4, '^', 0, [400, 'per carat (fine teal/blue)'], [['Rock Creek (Gem Mountain), Montana', 'US', 46.17, -113.66], ['Eldorado Bar, Missouri River, Montana', 'US', 46.65, -111.86], ['Dry Cottonwood Creek, Montana', 'US', 46.1, -112.8]]);
  G('padparadscha', 5, '^', 0, [6000, 'per carat (fine)'], [['Ratnapura', 'LK', 6.68, 80.4], ['Ilakaka', 'MG', -22.68, 45.21]]);
  G('star_sapphire', 4, '^', 0, [300, 'per carat (good star)'], [['Ratnapura', 'LK', 6.68, 80.4], ['Mogok', 'MM', 22.92, 96.51]]);
  G('star_ruby', 4, '^', 0, [500, 'per carat'], [['Mogok', 'MM', 22.92, 96.51], ['Ratnapura', 'LK', 6.68, 80.4]]);
  G('color_change_sapphire', 5, '^', 0, [800, 'per carat'], [['Umba Valley', 'TZ', -4.55, 38.8], ['Ratnapura', 'LK', 6.68, 80.4]]);
  G('chrysoberyl', 4, 'Gemstone; beryllium is a critical mineral (aerospace, electronics, X-ray windows).', 0, [300, 'per carat'], [['Ratnapura', 'LK', 6.68, 80.4], ['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('alexandrite', 5, '^', 0, [12000, 'per carat (fine colour change, 1 ct)'], [['Malysheva, Ural Mountains', 'RU', 57.1, 61.6], ['Hematita, Minas Gerais', 'BR', -19.6, -43.0], ['Ratnapura', 'LK', 6.68, 80.4]]);
  G('chrysoberyl_cats_eye', 5, '^', 0, [2000, 'per carat (sharp eye)'], [['Ratnapura', 'LK', 6.68, 80.4]]);
  G('cats_eye_alexandrite', 5, '^', 0, [15000, 'per carat'], [['Ratnapura', 'LK', 6.68, 80.4], ['Minas Gerais', 'BR', -19.6, -43.0]]);
  G('spinel', 4, 'Gemstone; synthetic spinel for optics and refractory ceramics.', 0, [1500, 'per carat (fine red)'], [['Mogok', 'MM', 22.92, 96.51], ['Kuh-i-Lal, Badakhshan', 'TJ', 37.2, 71.6], ['Mahenge', 'TZ', -8.68, 36.72]]);
  G('cassiterite', 3, 'The main ore of tin — solder for electronics, tinplate, bronze; tin is a critical mineral.', 1, [100, 'faceted per carat'], [['Cornwall', 'GB', 50.26, -5.05], ['Llallagua', 'BO', -18.42, -66.62], ['Bangka Island', 'ID', -2.1, 106.1]]);
  G('zincite', 5, 'Collector gem; zinc oxide (synthetic) is used in rubber, sunscreen, varistors.', 0, [40, 'per carat (mostly synthetic)'], [['Franklin, New Jersey', 'US', 41.12, -74.58], ['Olkusz smelter, Poland (synthetic)', 'PL', 50.28, 19.57]]);
  G('magnetite', 1, 'Iron ore (steel), dense media separation, heavy aggregate; natural lodestone magnets.', 0, [0.1, 'per kg (iron ore ≈ $100/t)'], [['Kiruna', 'SE', 67.85, 20.22], ['Magnet Cove, Arkansas', 'US', 34.45, -92.84]]);
  G('rutile', 2, 'Titanium ore — titanium dioxide white pigment (paint, paper, sunscreen) and titanium metal (aerospace); titanium is a critical mineral.', 1, [50, 'specimen'], [['Graves Mountain, Georgia', 'US', 33.74, -82.51], ['Novo Horizonte, Bahia', 'BR', -12.8, -42.2]]);
  G('chromite', 3, 'The only ore of chromium — stainless steel, superalloys, refractories; chromium is a critical mineral.', 1, [0.3, 'per kg (ore)'], [['Bushveld Complex', 'ZA', -25.4, 27.5], ['Stillwater Complex, Montana', 'US', 45.42, -109.85], ['Great Dyke', 'ZW', -18.9, 30.3]]);
  G('brookite', 4, 'Collector mineral (titanium oxide).', 0, [40, 'specimen'], [['Kharan', 'PK', 28.58, 65.42], ['Magnet Cove, Arkansas', 'US', 34.45, -92.84]]);
  G('hematite', 1, 'The main ore of iron (steelmaking); red ochre pigment; polishing powder (rouge).', 0, [0.1, 'per kg (iron ore ≈ $100/t)'], [['Hamersley Range, Pilbara', 'AU', -22.3, 118.0], ['Carajás', 'BR', -6.06, -50.19], ['Mesabi Range, Minnesota', 'US', 47.5, -92.5], ['Cumbria', 'GB', 54.5, -3.4]]);
  G('cuprite', 3, 'Copper ore.', 1, [80, 'specimen'], [['Onganja', 'NA', -22.4, 17.3], ['Bisbee, Arizona', 'US', 31.44, -109.92]]);
  G('columbite', 3, 'Ore of niobium (high-strength steel, superconductors) and tantalum (capacitors) — both critical minerals ("coltan").', 1, [20, 'specimen'], [['Minas Gerais', 'BR', -18.5, -42.5], ['Kivu', 'CD', -2.5, 28.8]]);
  G('psilomelane', 2, 'Manganese ore — steelmaking and batteries; manganese is a critical mineral.', 1, [10, 'specimen'], [['Kalahari manganese field', 'ZA', -27.2, 22.9], ['Ilfeld, Harz', 'DE', 51.58, 10.79]]);
  G('psilomelane_dendrite', 2, '^', 0, [20, 'cabochon'], [['Mexico', 'MX', 24.0, -104.0]]);
  G('brucite', 3, 'Magnesium source; flame-retardant filler.', 0, [20, 'specimen'], [['Wood\'s Chrome mine, Pennsylvania', 'US', 39.73, -76.1], ['Killa Saifullah', 'PK', 30.7, 68.4]]);
  G('goethite', 1, 'Iron ore and yellow-brown ochre pigment; main component of rust and laterite.', 0, [15, 'specimen'], [['Pikes Peak, Colorado', 'US', 38.84, -105.04], ['Lostwithiel, Cornwall', 'GB', 50.4, -4.67]]);
  G('diaspore', 3, 'Aluminium ore component of bauxite; refractory clay; colour-change gem from Turkey.', 0, [300, 'per carat (colour-change gem)'], [['İlbir Mountains, Muğla', 'TR', 37.3, 28.0]]);
  G('cats_eye_diaspore', 6, '^', 0, [200, 'per carat'], [['İlbir Mountains, Muğla', 'TR', 37.3, 28.0]]);
  G('manganite', 3, 'Manganese ore.', 1, [30, 'specimen'], [['Ilfeld, Harz', 'DE', 51.58, 10.79], ['N\'Chwaning, Kalahari', 'ZA', -27.13, 22.85]]);
  /* ── halides ── */
  G('atacamite', 3, 'Copper ore in arid climates.', 1, [40, 'specimen'], [['Atacama Desert', 'CL', -24.5, -69.5], ['Moonta, South Australia', 'AU', -34.06, 137.59]]);
  G('creedite', 4, 'Collector mineral.', 0, [80, 'specimen'], [['Creede, Colorado', 'US', 37.85, -106.93], ['Santa Eulalia, Chihuahua', 'MX', 28.6, -105.9]]);
  G('cryolite', 5, 'Historically the flux for aluminium smelting (now synthetic); glass and enamel.', 0, [30, 'specimen'], [['Ivittuut', 'GL', 61.21, -48.17]]);
  G('fluorite', 1, 'Fluorspar: hydrofluoric acid (refrigerants, lithium-battery electrolyte, uranium processing), steel and aluminium flux, optics (low-dispersion lenses). Fluorspar is a critical mineral.', 1, [30, 'faceted per carat / specimen'], [['Weardale, County Durham', 'GB', 54.73, -2.05], ['Rogerley mine', 'GB', 54.73, -2.0], ['Cave-in-Rock, Illinois', 'US', 37.47, -88.17], ['Xianghualing, Hunan', 'CN', 25.4, 112.6]]);
  G('color_change_fluorite', 4, '^', 0, [40, 'per carat'], [['Rogerley mine, Weardale', 'GB', 54.73, -2.0]]);
  G('halite', 1, 'Road de-icing salt, chlor-alkali chemicals (chlorine, sodium hydroxide), food salt.', 0, [60, 'per tonne (approx.)'], [['Wieliczka Salt Mine', 'PL', 49.98, 20.06], ['Searles Lake, California', 'US', 35.73, -117.33]]);
  G('sylvite', 2, 'Potash fertiliser (potassium); potash is on the 2025 critical list.', 1, [400, 'per tonne potash (approx.)'], [['Saskatchewan potash belt', 'CA', 52.1, -106.6], ['Carlsbad, New Mexico', 'US', 32.42, -104.23], ['Berezniki', 'RU', 59.4, 56.8]]);
  /* ── carbonates ── */
  G('aragonite', 1, 'Calcium carbonate of shells and pearls; ornamental stone; ocean-acidification indicator.', 0, [20, 'specimen'], [['Molina de Aragón', 'ES', 40.84, -1.89], ['Tazouta', 'MA', 33.68, -4.65]]);
  G('azurite', 2, 'Copper ore; historic blue pigment; ornamental and specimen stone.', 1, [100, 'specimen'], [['Bisbee, Arizona', 'US', 31.44, -109.92], ['Tsumeb', 'NA', -19.25, 17.71], ['Chessy-les-Mines', 'FR', 45.89, 4.62]]);
  G('druzy_azurite', 3, '^', 0, [60, 'cabochon'], [['Bisbee, Arizona', 'US', 31.44, -109.92]]);
  G('calcite', 1, 'Limestone and marble for cement, lime, building stone and aggregate; chalk; filler in paper and plastics; optical calcite for polarisers.', 0, [10, 'specimen'], [['Elmwood mine, Tennessee', 'US', 36.22, -85.94], ['Helgustaðir (Iceland spar)', 'IS', 65.03, -14.01], ['Helena Valley, Montana', 'US', 46.6, -112.0]]);
  G('cerussite', 2, 'Lead ore; historic white lead pigment.', 1, [80, 'specimen / per carat'], [['Tsumeb', 'NA', -19.25, 17.71], ['Touissit', 'MA', 34.48, -1.76]]);
  G('dolomite', 1, 'Construction aggregate, refractory, magnesium metal source, flux in steelmaking, soil conditioner.', 0, [8, 'per tonne crushed stone (approx.)'], [['Dolomite Alps', 'IT', 46.5, 11.9], ['Eugui, Navarra', 'ES', 42.97, -1.52]]);
  G('magnesite', 2, 'Magnesia refractories (steel furnaces), magnesium metal (critical mineral), fertiliser and animal feed.', 1, [0.5, 'per kg (approx.)'], [['Brumado, Bahia', 'BR', -14.2, -41.67], ['Liaoning', 'CN', 40.6, 122.7]]);
  G('malachite', 2, 'Copper ore; ornamental stone and green pigment.', 1, [5, 'per carat (cabochon)'], [['Kolwezi', 'CD', -10.72, 25.47], ['Ural Mountains (Mednorudyansk)', 'RU', 57.9, 60.0], ['Bisbee, Arizona', 'US', 31.44, -109.92]]);
  G('rhodochrosite', 3, 'Manganese ore (minor); gem and ornamental stone.', 1, [200, 'per carat (faceted, rare)'], [['Sweet Home mine, Colorado', 'US', 39.36, -106.1], ['Capillitas, Catamarca', 'AR', -27.35, -66.38], ['N\'Chwaning, Kalahari', 'ZA', -27.13, 22.85]]);
  G('smithsonite', 3, 'Zinc ore (historic "calamine").', 1, [100, 'specimen'], [['Kelly mine, New Mexico', 'US', 34.05, -107.2], ['Tsumeb', 'NA', -19.25, 17.71]]);
  G('aurichalcite', 3, 'Minor zinc–copper ore; collector mineral.', 0, [40, 'specimen'], [['Ojuela mine, Mapimí', 'MX', 25.82, -103.83], ['79 mine, Arizona', 'US', 33.23, -110.9]]);
  G('siderite', 2, 'Iron ore (historically important in Europe).', 0, [20, 'specimen'], [['Erzberg, Styria', 'AT', 47.52, 14.9], ['Panasqueira', 'PT', 40.15, -7.75]]);
  G('gaspeite', 5, 'Ornamental stone (nickel carbonate).', 0, [30, 'cabochon'], [['Gaspé Peninsula, Québec', 'CA', 48.9, -65.6], ['Kambalda, Western Australia', 'AU', -31.2, 121.66]]);
  /* ── phosphates & vanadates ── */
  G('apatite', 1, 'Phosphate rock — the source of phosphorus for fertilisers (food security); phosphate rock is on the 2025 critical list; also a gem.', 1, [60, 'per carat (neon blue gem)'], [['Khibiny Massif', 'RU', 67.7, 33.7], ['Cerro de Mercado, Durango', 'MX', 24.05, -104.67], ['Morocco phosphate basins', 'MA', 32.9, -6.9]]);
  G('cats_eye_apatite', 4, '^', 0, [40, 'per carat'], [['Minas Gerais', 'BR', -18.5, -42.5], ['Ratnapura', 'LK', 6.68, 80.4]]);
  G('brazilianite', 5, 'Collector gem.', 0, [100, 'per carat'], [['Córrego Frio mine, Minas Gerais', 'BR', -18.0, -41.6]]);
  G('lazulite', 4, 'Collector and ornamental stone.', 0, [60, 'specimen / cabochon'], [['Rapid Creek, Yukon', 'CA', 68.5, -138.5], ['Graves Mountain, Georgia', 'US', 33.74, -82.51]]);
  G('phosphosiderite', 4, 'Collector mineral.', 0, [20, 'cabochon'], [['Hagendorf', 'DE', 49.65, 12.46], ['Chile', 'CL', -27.0, -70.0]]);
  G('purpurite', 4, 'Collector mineral.', 0, [20, 'cabochon'], [['Usakos', 'NA', -21.99, 15.59], ['Black Hills, South Dakota', 'US', 43.8, -103.5]]);
  G('pyromorphite', 3, 'Minor lead ore; collector mineral.', 0, [80, 'specimen'], [['Bunker Hill mine, Idaho', 'US', 47.53, -116.13], ['Daoping, Guangxi', 'CN', 24.0, 111.0]]);
  G('variscite', 4, 'Ornamental stone.', 0, [20, 'cabochon'], [['Clay Canyon, Fairfield, Utah', 'US', 40.27, -112.09], ['Messbach, Saxony', 'DE', 50.45, 12.3]]);
  G('druzy_variscite', 5, '^', 0, [40, 'cabochon'], [['Utah', 'US', 40.27, -112.09]]);
  G('herderite', 4, 'Collector mineral.', 0, [100, 'specimen'], [['Golconda mine, Minas Gerais', 'BR', -18.9, -41.9], ['Poland, Maine', 'US', 44.06, -70.39]]);
  G('wavellite', 3, 'Collector mineral.', 0, [20, 'specimen'], [['Mauldin Mountain, Arkansas', 'US', 34.6, -93.5], ['Barnstaple, Devon', 'GB', 51.08, -4.06]]);
  G('autunite', 3, 'Uranium ore (secondary); uranium is on the 2025 critical list.', 1, [60, 'specimen'], [['Daybreak mine, Washington', 'US', 47.97, -117.37], ['Autun', 'FR', 46.95, 4.3]]);
  G('turquoise', 3, 'Gem and ornamental stone; a guide to copper deposits.', 0, [10, 'per carat (fine natural)'], [['Neyshabur', 'IR', 36.3, 58.8], ['Sleeping Beauty mine, Arizona', 'US', 33.47, -110.87], ['Kingman, Arizona', 'US', 35.25, -114.07], ['Hubei', 'CN', 32.6, 110.8]]);
  G('vanadinite', 3, 'Ore of vanadium (steel alloys, flow batteries — critical mineral) and lead.', 1, [80, 'specimen'], [['Mibladen', 'MA', 32.77, -4.63], ['Apache mine, Arizona', 'US', 33.6, -110.8]]);
  G('monazite', 3, 'Major ore of the rare earth elements (magnets, catalysts, phosphors — critical minerals) and of thorium. Produced from heavy-mineral sands in the southeastern United States.', 1, [69, 'per kg NdPr oxide (2025)'], [['Mountain Pass, California (bastnäsite)', 'US', 35.47, -115.53], ['Mount Weld, Western Australia', 'AU', -28.86, 122.55], ['Bayan Obo, Inner Mongolia', 'CN', 41.78, 109.97], ['Kerala beach sands', 'IN', 8.9, 76.6]]);
  G('amblygonite', 4, 'Lithium ore (minor) — lithium is critical for batteries.', 1, [50, 'per carat'], [['Minas Gerais', 'BR', -18.5, -42.5], ['Pala, California', 'US', 33.36, -117.08]]);
  /* ── arsenates · borates ── */
  G('adamite', 3, 'Collector mineral (fluorescent).', 0, [100, 'specimen'], [['Ojuela mine, Mapimí', 'MX', 25.82, -103.83], ['Laurion', 'GR', 37.72, 24.05]]);
  G('erythrite', 3, 'Indicator of cobalt ore (cobalt is a critical battery metal).', 1, [80, 'specimen'], [['Bou Azzer', 'MA', 30.53, -6.9], ['Schneeberg, Saxony', 'DE', 50.59, 12.64]]);
  G('mimetite', 3, 'Minor lead ore; collector mineral.', 0, [60, 'specimen'], [['Ojuela mine, Mapimí', 'MX', 25.82, -103.83], ['Tsumeb', 'NA', -19.25, 17.71]]);
  G('legrandite', 5, 'Collector mineral.', 0, [300, 'specimen'], [['Ojuela mine, Mapimí', 'MX', 25.82, -103.83]]);
  G('howlite', 3, 'Boron source (minor); ornamental (often dyed).', 0, [1, 'per carat (cabochon)'], [['Tick Canyon, California', 'US', 34.47, -118.36], ['Nova Scotia', 'CA', 44.7, -63.5]]);
  G('ulexite', 3, 'Boron ore — glass fibre, borosilicate glass, detergents, fertiliser; boron is on the 2025 critical list.', 1, [15, 'specimen'], [['Boron, California', 'US', 35.04, -117.68], ['Salar de Uyuni area', 'BO', -20.5, -67.5]]);
  G('colemanite', 3, 'Boron ore (glass, ceramics, flame retardants).', 1, [20, 'specimen'], [['Death Valley, California', 'US', 36.2, -116.75], ['Bigadiç', 'TR', 39.39, 28.13]]);
  G('hambergite', 5, 'Collector gem.', 0, [150, 'per carat'], [['Anjanabonoina', 'MG', -19.7, 46.8], ['Kunar', 'AF', 34.9, 71.1]]);
  G('coal', 1, 'Electricity, steelmaking (metallurgical coal is on the 2025 critical list), cement; carbon source.', 1, [0.12, 'per kg (approx.)'], [['Powder River Basin, Wyoming', 'US', 44.0, -105.5], ['Shanxi', 'CN', 37.9, 112.5], ['Bowen Basin, Queensland', 'AU', -22.5, 148.5]]);
  G('graphite', 2, 'Lithium-ion battery anodes, refractories and crucibles, steelmaking electrodes, lubricants, brake linings, pencils. Graphite is a U.S. critical mineral; China mines most of it.', 1, [0.9, 'per kg flake graphite (approx.)'], [['Luobei, Heilongjiang', 'CN', 47.58, 130.83], ['Bogala mine (vein graphite)', 'LK', 7.16, 80.27], ['Balama', 'MZ', -13.33, 38.6], ['Ticonderoga, New York (historic)', 'US', 43.85, -73.43]]);
  G('pentlandite', 3, 'The principal ore of nickel — stainless steel, superalloys, plating and battery cathodes; cobalt and platinum-group metals are by-products. Nickel and cobalt are U.S. critical minerals.', 1, [15, 'per kg nickel (2025 approx.)'], [['Sudbury, Ontario', 'CA', 46.6, -81.0], ['Norilsk', 'RU', 69.35, 88.2], ['Kambalda, Western Australia', 'AU', -31.2, 121.67], ['Eagle mine, Michigan', 'US', 46.75, -87.9]]);
  G('bauxite', 1, 'The only major ore of aluminium (refined to alumina, then smelted) and the source of gallium for chips and LEDs. Aluminium and gallium are U.S. critical minerals.', 1, [0.05, 'per kg (≈ $50/t)'], [['Weipa, Queensland', 'AU', -12.67, 141.88], ['Boké region', 'GN', 10.93, -14.3], ['Trombetas, Pará', 'BR', -1.47, -56.38], ['St. Ann, Jamaica', 'JM', 18.4, -77.2]]);
  G('limestone', 1, 'Cement and concrete, lime, flux for iron and steel making, crushed stone, building stone, agricultural lime, filler in paper and plastics.', 0, [0.015, 'per kg crushed stone (approx.)'], [['Bedford, Indiana (Indiana limestone)', 'US', 38.86, -86.49], ['Isle of Portland, Dorset', 'GB', 50.55, -2.44], ['Solnhofen, Bavaria', 'DE', 48.9, 11.0], ['Bath, Somerset', 'GB', 51.38, -2.36]]);
  /* ── organic ── */
  G('amber', 3, 'Jewellery and carving; scientific window into ancient life (trapped insects).', 0, [5, 'per gram (raw Baltic)'], [['Kaliningrad (Yantarny)', 'RU', 54.87, 19.94], ['Dominican Republic', 'DO', 19.5, -70.7], ['Hukawng Valley', 'MM', 26.5, 96.5]]);
  G('pearl', 3, 'Jewellery; mother-of-pearl for inlay.', 0, [100, 'per cultured pearl (8 mm)'], [['Persian Gulf (natural)', 'OM', 26.2, 50.6], ['Ise Bay (Akoya)', 'JP', 34.5, 136.8], ['Tahiti (black)', 'FR', -17.65, -149.4]]);
  G('coral', 3, 'Jewellery (precious coral is now protected in many seas).', 0, [10, 'per gram'], [['Mediterranean (Sardinia)', 'IT', 40.5, 8.3], ['Taiwan Strait', 'CN', 24.0, 120.0]]);
  G('jet', 4, 'Jewellery and mourning ornaments.', 0, [5, 'per gram'], [['Whitby, Yorkshire', 'GB', 54.49, -0.61], ['Asturias', 'ES', 43.4, -5.5]]);
  G('ammolite', 5, 'Jewellery (organic gem).', 0, [50, 'per carat (fine)'], [['St. Mary River, Alberta', 'CA', 49.3, -112.9]]);
  G('mother_of_pearl', 2, 'Inlay, buttons, jewellery.', 0, [1, 'per gram'], [['Australia (pearl oyster)', 'AU', -17.95, 122.24]]);
  G('fossil_coral', 4, 'Ornamental stone.', 0, [20, 'cabochon'], [['Tampa Bay, Florida', 'US', 27.8, -82.6], ['Indonesia', 'ID', -2.0, 115.0]]);
  G('peanut_wood', 5, 'Ornamental stone.', 0, [20, 'cabochon'], [['Kennedy Ranges, Western Australia', 'AU', -24.5, 115.0]]);
  /* ── mineraloids ── */
  G('opal', 3, 'Gemstone; diatomaceous opal (diatomite) is used for filtration and as a mild abrasive.', 0, [100, 'per carat (good precious opal)'], [['Lightning Ridge, NSW', 'AU', -29.43, 147.98], ['Coober Pedy, South Australia', 'AU', -29.01, 134.75], ['Wollo', 'ET', 11.75, 39.6], ['Querétaro', 'MX', 20.59, -100.39], ['Virgin Valley, Nevada', 'US', 41.8, -119.1]]);
  G('obsidian', 2, 'Surgical scalpels (sharper than steel), ornamental stone; prehistoric tools.', 0, [1, 'per carat'], [['Glass Buttes, Oregon', 'US', 43.55, -120.06], ['Obsidian Cliff, Yellowstone', 'US', 44.82, -110.73], ['Lipari', 'IT', 38.47, 14.95]]);
  G('snowflake_obsidian', 3, '^', 0, [1, 'per carat'], [['Black Rock Desert, Utah', 'US', 38.9, -112.8]]);
  G('moldavite', 6, 'Gem and collector material.', 0, [40, 'per gram (natural)'], [['South Bohemia (Ries impact strewn field)', 'CZ', 49.1, 14.4]]);
  /* ── silicates ── */
  G('olivine', 1, 'Refractory sand, foundry sand, slag conditioner; carbon capture research; gem peridot.', 0, [0.1, 'per kg (industrial)'], [['Åheim', 'NO', 62.05, 5.53], ['San Carlos, Arizona', 'US', 33.35, -110.45]]);
  G('peridot', 3, '^', 0, [100, 'per carat (fine)'], [['San Carlos Apache Reservation, Arizona', 'US', 33.35, -110.45], ['Zabargad Island', 'EG', 23.61, 36.2], ['Mogok', 'MM', 22.92, 96.51], ['Kohistan (Sapat)', 'PK', 35.1, 73.5]]);
  G('garnet', 1, 'Industrial garnet (almandine) for waterjet cutting, sandblasting and abrasive paper; water filtration; gemstones.', 0, [20, 'per carat (gem, average)'], [['Ruby Valley, Montana', 'US', 45.3, -112.12], ['Gore Mountain, New York', 'US', 43.67, -74.05], ['Tamil Nadu beach sands', 'IN', 8.5, 78.1]]);
  G('almandine', 1, '^', 0, [20, 'per carat'], [['Rock Creek, Montana', 'US', 46.52, -113.28], ['Ruby Valley, Montana', 'US', 45.3, -112.12], ['Emerald Creek (star garnet), Idaho', 'US', 47.0, -116.33]]);
  G('pyrope', 2, '^', 0, [40, 'per carat'], [['Bohemian Central Highlands', 'CZ', 50.5, 13.9], ['Kimberley', 'ZA', -28.74, 24.77]]);
  G('rhodolite', 3, '^', 0, [80, 'per carat'], [['Macon County, North Carolina', 'US', 35.15, -83.4], ['Umba Valley', 'TZ', -4.55, 38.8]]);
  G('spessartine', 4, '^', 0, [300, 'per carat (mandarin)'], [['Kunene (mandarin garnet)', 'NA', -17.4, 12.5], ['Loliondo', 'TZ', -2.05, 35.62], ['Ramona, California', 'US', 33.04, -116.87]]);
  G('grossular', 3, '^', 0, [100, 'per carat'], [['Jeffrey mine, Asbestos, Québec', 'CA', 45.77, -71.95], ['Merelani Hills', 'TZ', -3.57, 36.98]]);
  G('hessonite', 3, '^', 0, [40, 'per carat'], [['Ratnapura', 'LK', 6.68, 80.4], ['Jeffrey mine, Québec', 'CA', 45.77, -71.95]]);
  G('tsavorite', 5, '^', 0, [1500, 'per carat (fine, 1 ct)'], [['Merelani Hills', 'TZ', -3.57, 36.98], ['Tsavo region', 'KE', -3.4, 38.6]]);
  G('andradite', 3, '^', 0, [100, 'per carat'], [['Val Malenco', 'IT', 46.27, 9.86], ['Stanley Butte, Arizona', 'US', 33.0, -110.4]]);
  G('demantoid', 5, '^', 0, [3000, 'per carat (fine, 1 ct)'], [['Bobrovka River, Urals', 'RU', 58.0, 60.2], ['Green Dragon mine', 'NA', -21.2, 14.3], ['Val Malenco', 'IT', 46.27, 9.86]]);
  G('melanite', 3, '^', 0, [20, 'per carat'], [['Magnet Cove, Arkansas', 'US', 34.45, -92.84], ['Frascati', 'IT', 41.8, 12.68]]);
  G('topazolite', 5, '^', 0, [300, 'per carat (rarely cuttable)'], [['Val Malenco', 'IT', 46.27, 9.86]]);
  G('uvarovite', 4, '^', 0, [30, 'druzy cabochon'], [['Saranovskoye mine, Urals', 'RU', 58.5, 58.83], ['Outokumpu', 'FI', 62.72, 29.02]]);
  G('malaya_garnet', 4, '^', 0, [150, 'per carat'], [['Umba Valley', 'TZ', -4.55, 38.8], ['Bekily', 'MG', -24.2, 45.3]]);
  G('mali_garnet', 5, '^', 0, [200, 'per carat'], [['Diakon, Kayes', 'ML', 14.6, -10.6]]);
  G('color_change_garnet', 5, '^', 0, [800, 'per carat'], [['Bekily', 'MG', -24.2, 45.3], ['Umba Valley', 'TZ', -4.55, 38.8]]);
  G('star_garnet', 5, '^', 0, [50, 'per carat'], [['Emerald Creek, Idaho', 'US', 47.0, -116.33], ['Tamil Nadu', 'IN', 11.1, 78.0]]);
  G('zircon', 2, 'Zircon sand: ceramic glazes and opacifiers, foundry sand, refractories; source of zirconium (nuclear fuel cladding) and hafnium (both critical minerals); gem; oldest dated mineral on Earth.', 1, [200, 'per carat (fine blue)'], [['Ratanakiri', 'KH', 13.7, 107.0], ['Ratnapura', 'LK', 6.68, 80.4], ['Jack Hills (4.4 billion years)', 'AU', -26.1, 117.2], ['Idaho placers', 'US', 46.72, -116.92]]);
  G('topaz', 2, 'Gemstone (most is irradiated blue); minor abrasive. Defines 8 on the Mohs scale.', 0, [20, 'per carat (blue / colourless)'], [['Ouro Preto, Minas Gerais', 'BR', -20.39, -43.5], ['Thomas Range, Utah', 'US', 39.7, -113.1], ['Murzinka, Urals', 'RU', 57.6, 60.9]]);
  G('imperial_topaz', 5, '^', 0, [500, 'per carat (fine)'], [['Ouro Preto, Minas Gerais', 'BR', -20.39, -43.5]]);
  G('blue_topaz', 2, '^', 0, [10, 'per carat (treated)'], [['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('rutile_topaz', 4, '^', 0, [20, 'per carat'], [['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('azotic_topaz', 2, '^', 0, [10, 'per carat'], [['Treated material (source: Brazil)', 'BR', -18.5, -42.5]]);
  G('andalusite', 2, 'Refractories (kiln linings, spark plugs) — it converts to mullite on heating; gem.', 0, [60, 'per carat'], [['Santa Teresa, Espírito Santo', 'BR', -19.93, -40.6], ['Glen Mills, Pennsylvania', 'US', 39.9, -75.5]]);
  G('chiastolite', 3, '^', 0, [5, 'polished slice'], [['Lancaster, Massachusetts', 'US', 42.45, -71.67], ['Santiago de Compostela', 'ES', 42.88, -8.54]]);
  G('kyanite', 2, 'Refractories, ceramics, porcelain and spark plugs; gem.', 0, [80, 'per carat (fine blue)'], [['Ganesh Himal', 'NP', 28.2, 85.1], ['Minas Gerais', 'BR', -18.5, -42.5], ['Sapphire Mountains, Montana', 'US', 46.42, -113.55]]);
  G('sillimanite', 2, 'High-alumina refractories.', 0, [30, 'per carat'], [['Tamil Nadu', 'IN', 11.1, 78.0], ['Ratnapura', 'LK', 6.68, 80.4]]);
  G('sillimanite_cats_eye', 3, '^', 0, [10, 'per carat'], [['Odisha', 'IN', 20.5, 84.5]]);
  G('staurolite', 2, 'Abrasive (sandblasting); collector "fairy crosses".', 0, [10, 'cross twin'], [['Fannin County, Georgia', 'US', 34.86, -84.32], ['Keivy, Kola Peninsula', 'RU', 67.6, 37.0]]);
  G('titanite', 2, 'Minor titanium ore; gem with fire greater than diamond.', 1, [300, 'per carat (fine)'], [['Capelinha, Minas Gerais', 'BR', -17.7, -42.5], ['Tormiq, Gilgit', 'PK', 35.75, 74.9], ['Madagascar', 'MG', -18.9, 47.5]]);
  G('phenakite', 5, 'Beryllium source (minor); collector gem.', 1, [150, 'per carat'], [['Malysheva, Urals', 'RU', 57.1, 61.6], ['Mount Antero, Colorado', 'US', 38.67, -106.25], ['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('dumortierite', 3, 'High-grade porcelain and refractories; ornamental stone.', 0, [5, 'cabochon'], [['Oreana, Nevada', 'US', 40.33, -118.3], ['Bahia', 'BR', -12.5, -41.5]]);
  G('dumortierite_quartz', 3, 'Ornamental stone.', 0, [3, 'cabochon'], [['Bahia', 'BR', -12.5, -41.5]]);
  G('datolite', 3, 'Collector gem and specimen.', 0, [50, 'per carat'], [['Keweenaw Peninsula, Michigan', 'US', 47.24, -88.45], ['Dal\'negorsk', 'RU', 44.55, 135.57]]);
  G('euclase', 5, 'Collector gem.', 1, [400, 'per carat'], [['Ouro Preto, Minas Gerais', 'BR', -20.39, -43.5], ['Chivor', 'CO', 4.89, -73.36], ['Karoi', 'ZW', -16.8, 29.7]]);
  G('clinohumite', 5, 'Collector gem.', 0, [300, 'per carat'], [['Kukh-i-Lal, Pamir', 'TJ', 37.2, 71.6], ['Mahenge', 'TZ', -8.68, 36.72]]);
  G('grandidierite', 5, 'Collector gem.', 0, [2000, 'per carat (transparent)'], [['Tranomaro', 'MG', -24.6, 46.5], ['Andrahomana', 'MG', -25.2, 46.6]]);
  G('kornerupine', 5, 'Collector gem.', 0, [200, 'per carat'], [['Ratnapura', 'LK', 6.68, 80.4], ['Betroka', 'MG', -23.27, 46.1]]);
  G('ekanite', 5, 'Collector gem (radioactive).', 0, [100, 'per carat'], [['Eheliyagoda', 'LK', 6.85, 80.27]]);
  G('axinite', 4, 'Collector gem.', 0, [100, 'per carat'], [['Le Bourg-d\'Oisans', 'FR', 45.05, 6.03], ['Merelani Hills', 'TZ', -3.57, 36.98]]);
  G('epidote', 1, 'Collector gem and specimen; component of unakite.', 0, [50, 'per carat'], [['Knappenwand, Untersulzbachtal', 'AT', 47.24, 12.36], ['Green Monster Mountain, Alaska', 'US', 55.5, -132.7]]);
  G('hemimorphite', 2, 'Zinc ore (historic).', 1, [20, 'cabochon'], [['Yunnan', 'CN', 25.0, 102.7], ['Ojuela mine, Mapimí', 'MX', 25.82, -103.83]]);
  G('hemimorphite_druzy', 3, '^', 0, [30, 'cabochon'], [['Yunnan', 'CN', 25.0, 102.7]]);
  G('vesuvianite', 2, 'Collector gem and ornamental stone (californite).', 0, [60, 'per carat'], [['Mount Vesuvius', 'IT', 40.82, 14.43], ['Jeffrey mine, Québec', 'CA', 45.77, -71.95]]);
  G('zoisite', 3, 'Gem (tanzanite, thulite, anyolite).', 0, [20, 'per carat'], [['Saualpe, Carinthia', 'AT', 46.85, 14.65], ['Merelani Hills', 'TZ', -3.57, 36.98]]);
  G('tanzanite', 6, '^', 0, [500, 'per carat (fine, 1–3 ct)'], [['Merelani Hills', 'TZ', -3.57, 36.98]]);
  G('thulite', 4, '^', 0, [5, 'cabochon'], [['Lom, Telemark', 'NO', 61.84, 8.57]]);
  G('ruby_zoisite', 5, '^', 0, [5, 'cabochon'], [['Longido', 'TZ', -2.73, 36.7]]);
  G('beryl', 2, 'Main ore of beryllium (aerospace alloys, X-ray windows, electronics — critical mineral); gem.', 1, [50, 'per carat (gem, average)'], [['Minas Gerais', 'BR', -18.5, -42.5], ['Black Hills, South Dakota', 'US', 43.8, -103.5]]);
  G('emerald', 4, '^', 0, [4000, 'per carat (fine, 1–2 ct)'], [['Muzo', 'CO', 5.53, -74.1], ['Chivor', 'CO', 4.89, -73.36], ['Kagem, Kafubu', 'ZM', -12.95, 28.2], ['Panjshir Valley', 'AF', 35.3, 69.6], ['Hiddenite, North Carolina', 'US', 35.9, -81.09]]);
  G('aquamarine', 3, '^', 0, [300, 'per carat (fine)'], [['Santa Maria de Itabira, Minas Gerais', 'BR', -19.45, -43.1], ['Nagar, Gilgit', 'PK', 36.2, 74.5], ['Mount Antero, Colorado', 'US', 38.67, -106.25]]);
  G('cats_eye_aquamarine', 5, '^', 0, [100, 'per carat'], [['Minas Gerais', 'BR', -18.5, -42.5], ['Madagascar', 'MG', -18.9, 47.5]]);
  G('cats_eye_beryl', 4, '^', 0, [60, 'per carat'], [['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('morganite', 4, '^', 0, [300, 'per carat (fine pink)'], [['Pala, California', 'US', 33.36, -117.08], ['Minas Gerais', 'BR', -18.5, -42.5], ['Madagascar', 'MG', -18.9, 47.5]]);
  G('heliodor', 3, '^', 0, [100, 'per carat'], [['Volodarsk, Zhytomyr', 'UA', 50.6, 28.4], ['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('goshenite', 3, '^', 0, [30, 'per carat'], [['Goshen, Massachusetts', 'US', 42.44, -72.8], ['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('red_beryl', 6, '^', 0, [10000, 'per carat (fine)'], [['Wah Wah Mountains (Ruby Violet claims), Utah', 'US', 38.47, -113.5]]);
  G('pezzottaite', 5, 'Collector gem.', 0, [500, 'per carat'], [['Sakavalana, Ambatovita', 'MG', -20.6, 46.9], ['Kunar', 'AF', 34.9, 71.1]]);
  G('iolite', 3, 'Cordierite ceramics (catalytic converter substrates, kiln furniture); gem.', 0, [80, 'per carat'], [['Orissa', 'IN', 20.5, 84.5], ['Ratnapura', 'LK', 6.68, 80.4], ['Madagascar', 'MG', -18.9, 47.5]]);
  G('dioptase', 4, 'Collector mineral.', 0, [200, 'specimen'], [['Tsumeb', 'NA', -19.25, 17.71], ['Altyn-Tyube', 'KZ', 48.3, 75.4]]);
  G('tourmaline', 2, 'Gemstone; piezoelectric pressure sensors (historic); lithium-bearing pegmatite indicator.', 0, [200, 'per carat (fine)'], [['Pala and Himalaya mines, California', 'US', 33.36, -117.08], ['Mount Mica, Maine', 'US', 44.24, -70.49], ['Minas Gerais', 'BR', -18.5, -42.5], ['Cabinet Mountains, Montana', 'US', 47.65, -115.48]]);
  G('rubellite', 4, '^', 0, [400, 'per carat (fine)'], [['Himalaya mine, California', 'US', 33.24, -116.77], ['Cruzeiro mine, Minas Gerais', 'BR', -18.0, -42.4], ['Nigeria', 'NG', 9.0, 8.0]]);
  G('indicolite', 4, '^', 0, [400, 'per carat'], [['Minas Gerais', 'BR', -18.5, -42.5], ['Namibia', 'NA', -21.0, 16.0]]);
  G('paraiba_tourmaline', 5, '^', 0, [20000, 'per carat (fine Brazilian, 1 ct)'], [['São José da Batalha, Paraíba', 'BR', -6.98, -36.86], ['Edoukou', 'NG', 7.5, 4.0], ['Alto Ligonha', 'MZ', -15.5, 38.3]]);
  G('watermelon_tourmaline', 4, '^', 0, [100, 'per carat (slice)'], [['Minas Gerais', 'BR', -18.5, -42.5], ['Madagascar', 'MG', -18.9, 47.5]]);
  G('schorl', 1, '^', 0, [5, 'specimen'], [['Erongo Mountains', 'NA', -21.7, 15.6], ['Cabinet Mountains, Montana', 'US', 47.65, -115.48]]);
  G('chrome_tourmaline', 5, '^', 0, [300, 'per carat'], [['Landanai, Tanga', 'TZ', -5.0, 38.8], ['Kenya', 'KE', -3.4, 38.6]]);
  G('cats_eye_tourmaline', 4, '^', 0, [100, 'per carat'], [['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('benitoite', 6, 'Collector gem; California\'s state gem.', 0, [3000, 'per carat (over 1 ct is very rare)'], [['Benitoite Gem mine, San Benito County, California', 'US', 36.36, -120.63]]);
  G('eudialyte', 4, 'Potential ore of zirconium and rare earth elements; ornamental.', 1, [10, 'cabochon'], [['Lovozero, Kola Peninsula', 'RU', 67.87, 34.6], ['Ilímaussaq complex', 'GL', 60.95, -45.9]]);
  G('sugilite', 5, 'Ornamental gem.', 0, [50, 'per carat (gem grade)'], [['Wessels mine, Kalahari', 'ZA', -27.12, 22.83]]);
  G('jade', 3, 'Carving and jewellery for 7,000+ years; tools and ceremonial objects.', 0, [100, 'per carat (fine jadeite far more)'], [['Hpakant', 'MM', 25.6, 96.3], ['Hetian (Khotan)', 'CN', 37.1, 79.9], ['British Columbia', 'CA', 58.5, -129.5]]);
  G('nephrite', 3, '^', 0, [5, 'per carat'], [['Hetian (Khotan)', 'CN', 37.1, 79.9], ['Cassiar, British Columbia', 'CA', 59.3, -129.8], ['Wyoming', 'US', 42.8, -108.0], ['West Coast (pounamu)', 'NZ', -42.5, 171.3]]);
  G('jadeite', 4, '^', 0, [1000, 'per carat (imperial green — top stones far more)'], [['Hpakant', 'MM', 25.6, 96.3], ['Motagua Valley', 'GT', 15.0, -89.5], ['Itoigawa', 'JP', 37.04, 137.86]]);
  G('omphacite', 4, '^', 0, [5, 'per carat'], [['Guatemala', 'GT', 15.0, -89.5]]);
  G('maw_sit_sit', 6, '^', 0, [20, 'per carat'], [['Maw-sit-sit / Hpakant', 'MM', 25.6, 96.3]]);
  G('diopside', 1, 'Ceramics and glass (minor); gem.', 0, [30, 'per carat'], [['Inagli, Yakutia', 'RU', 58.4, 124.8], ['De Kalb, New York', 'US', 44.47, -75.4]]);
  G('chrome_diopside', 3, '^', 0, [60, 'per carat'], [['Inagli, Yakutia', 'RU', 58.4, 124.8]]);
  G('star_diopside', 4, '^', 0, [5, 'per carat'], [['Tamil Nadu', 'IN', 11.1, 78.0]]);
  G('enstatite', 3, 'Collector gem.', 0, [40, 'per carat'], [['Ratnapura', 'LK', 6.68, 80.4], ['Mogok', 'MM', 22.92, 96.51]]);
  G('spodumene', 2, 'The main hard-rock ore of lithium — rechargeable batteries, ceramics and glass, lubricating grease. Lithium is a critical mineral.', 1, [10, 'per kg lithium carbonate (approx.)'], [['Greenbushes, Western Australia', 'AU', -33.86, 116.06], ['Pala, California', 'US', 33.36, -117.08], ['Kings Mountain, North Carolina', 'US', 35.24, -81.34]]);
  G('kunzite', 4, '^', 0, [80, 'per carat'], [['Pala, California', 'US', 33.36, -117.08], ['Nuristan', 'AF', 35.3, 70.8], ['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('hiddenite', 5, '^', 0, [400, 'per carat'], [['Hiddenite, North Carolina', 'US', 35.9, -81.09], ['Kunar', 'AF', 34.9, 71.1]]);
  G('rhodonite', 3, 'Ornamental stone; minor manganese ore.', 1, [3, 'per carat (cabochon)'], [['Broken Hill, NSW', 'AU', -31.95, 141.47], ['Ural Mountains', 'RU', 57.0, 60.0], ['Flint Creek, Montana', 'US', 46.53, -113.55]]);
  G('charoite', 6, 'Ornamental stone and carving.', 0, [5, 'per carat'], [['Chara River (Murun Massif), Siberia', 'RU', 58.3, 119.3]]);
  G('larimar', 6, 'Ornamental gem.', 0, [20, 'per carat (fine blue)'], [['Los Chupaderos, Barahona', 'DO', 18.08, -71.2]]);
  G('actinolite', 1, 'Nephrite jade (felted actinolite); asbestos form is hazardous.', 0, [10, 'specimen'], [['Chester, Vermont', 'US', 43.26, -72.6]]);
  G('actinolite_cats_eye', 4, '^', 0, [20, 'per carat'], [['Tanzania', 'TZ', -6.0, 35.0]]);
  G('augite', 1, 'Rock-forming mineral of basalt.', 0, [5, 'specimen'], [['Mount Vesuvius', 'IT', 40.82, 14.43]]);
  G('cats_eye_augite', 5, '^', 0, [20, 'per carat'], [['Sri Lanka', 'LK', 7.0, 80.6]]);
  G('nuummite', 5, 'Ornamental stone.', 0, [5, 'per carat'], [['Nuuk region', 'GL', 64.18, -51.7]]);
  G('apophyllite', 2, 'Collector mineral.', 0, [30, 'specimen'], [['Pune, Maharashtra', 'IN', 18.52, 73.86], ['Nashik', 'IN', 20.0, 73.79]]);
  G('serpentine', 1, 'Ornamental stone and carving; magnesium source; chrysotile asbestos (hazardous) is a serpentine.', 0, [2, 'per carat'], [['Lizard Peninsula, Cornwall', 'GB', 49.99, -5.2], ['Afghanistan (bowenite)', 'AF', 34.5, 69.2]]);
  G('kammererite', 4, 'Collector mineral.', 0, [50, 'specimen'], [['Kop Krom mine, Erzurum', 'TR', 40.0, 41.5]]);
  G('seraphinite', 5, 'Ornamental stone.', 0, [3, 'per carat'], [['Korshunovskoye, Lake Baikal', 'RU', 56.2, 105.6]]);
  G('chrysocolla', 2, 'Minor copper ore; ornamental stone.', 1, [10, 'per carat (gem silica far more)'], [['Inspiration mine, Arizona', 'US', 33.4, -110.87], ['Katanga', 'CD', -10.72, 25.47], ['Peru', 'PE', -12.0, -76.0]]);
  G('lepidolite', 2, 'Lithium ore (minor) and a source of rubidium and caesium.', 1, [5, 'specimen'], [['Minas Gerais', 'BR', -18.5, -42.5], ['Pala, California', 'US', 33.36, -117.08]]);
  G('muscovite', 1, 'Mica: electrical insulators, cosmetics shimmer, paint filler, drilling mud, joint compound.', 0, [5, 'specimen'], [['Minas Gerais', 'BR', -18.5, -42.5], ['Bitterroot Range, Montana', 'US', 46.18, -114.12]]);
  G('fuchsite', 4, 'Ornamental rock.', 0, [3, 'cabochon'], [['Karnataka', 'IN', 13.0, 76.0]]);
  G('phlogopite', 2, 'Electrical insulation mica (heat resistant).', 0, [10, 'specimen'], [['Ontario', 'CA', 45.0, -77.0], ['Madagascar', 'MG', -24.0, 45.0]]);
  G('prehnite', 2, 'Ornamental gem.', 0, [10, 'per carat'], [['Kayes', 'ML', 14.45, -11.44], ['Paterson, New Jersey', 'US', 40.9, -74.17], ['Wave Hill', 'AU', -17.5, 131.1]]);
  G('cavansite', 5, 'Collector mineral.', 0, [80, 'specimen'], [['Wagholi quarry, Pune', 'IN', 18.58, 73.97], ['Owyhee Dam, Oregon', 'US', 43.64, -117.24]]);
  G('quartz', 1, 'Electronics (quartz oscillators in every clock and phone), high-purity silicon for semiconductors and solar cells, glass, ceramics, foundry sand, construction aggregate. Silicon is on the 2025 critical list.', 1, [5, 'specimen / per carat (rock crystal)'], [['Arkansas (Hot Springs)', 'US', 34.5, -93.1], ['Herkimer, New York', 'US', 43.03, -74.98], ['Minas Gerais', 'BR', -18.5, -42.5], ['Lightning Creek, Idaho', 'US', 47.7, -115.45]]);
  G('amethyst', 2, '^', 0, [20, 'per carat (fine Siberian-colour)'], [['Rio Grande do Sul', 'BR', -29.0, -53.5], ['Artigas', 'UY', -30.4, -56.47], ['Kariba', 'ZM', -16.6, 28.6], ['Four Peaks, Arizona', 'US', 33.68, -111.33]]);
  G('amethyst_geode', 2, '^', 0, [100, 'geode / slice'], [['Rio Grande do Sul', 'BR', -29.0, -53.5], ['Artigas', 'UY', -30.4, -56.47]]);
  G('druzy_amethyst', 2, '^', 0, [5, 'cabochon'], [['Rio Grande do Sul', 'BR', -29.0, -53.5]]);
  G('citrine', 3, '^', 0, [15, 'per carat'], [['Rio Grande do Sul (heated amethyst)', 'BR', -29.0, -53.5], ['Ural Mountains (natural)', 'RU', 57.0, 60.0]]);
  G('citrine_geode', 3, '^', 0, [60, 'geode'], [['Rio Grande do Sul', 'BR', -29.0, -53.5]]);
  G('ametrine', 5, '^', 0, [30, 'per carat'], [['Anahí mine', 'BO', -18.17, -58.07]]);
  G('smoky_quartz', 2, '^', 0, [10, 'per carat'], [['Pikes Peak, Colorado', 'US', 38.84, -105.04], ['Cairngorm Mountains', 'GB', 57.12, -3.64], ['Swiss Alps', 'CH', 46.6, 8.5]]);
  G('rose_quartz', 2, '^', 0, [3, 'per carat'], [['Madagascar', 'MG', -19.8, 46.8], ['Black Hills, South Dakota', 'US', 43.8, -103.5], ['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('star_rose_quartz', 4, '^', 0, [10, 'per carat'], [['Madagascar', 'MG', -19.8, 46.8], ['Sri Lanka', 'LK', 7.0, 80.6]]);
  G('prasiolite', 4, '^', 0, [10, 'per carat'], [['Montezuma mine, Minas Gerais', 'BR', -15.17, -42.5], ['Lower Silesia (natural)', 'PL', 50.8, 16.3]]);
  G('aventurine', 2, '^', 0, [2, 'per carat'], [['India', 'IN', 15.0, 78.0], ['Brazil', 'BR', -15.0, -47.0]]);
  G('tigers_eye', 3, '^', 0, [2, 'per carat'], [['Griqualand West, Northern Cape', 'ZA', -28.5, 23.0], ['Western Australia', 'AU', -22.0, 118.0]]);
  G('hawks_eye', 4, '^', 0, [2, 'per carat'], [['Griqualand West, Northern Cape', 'ZA', -28.5, 23.0]]);
  G('tigers_eye_matrix', 4, '^', 0, [2, 'per carat'], [['Pilbara (tiger iron)', 'AU', -22.0, 118.0]]);
  G('pietersite', 5, '^', 0, [10, 'per carat'], [['Outjo', 'NA', -20.1, 16.15], ['Hunan', 'CN', 28.0, 111.0]]);
  G('rutilated_quartz', 3, '^', 0, [15, 'per carat'], [['Novo Horizonte, Bahia', 'BR', -12.8, -42.2], ['Madagascar', 'MG', -18.9, 47.5]]);
  G('strawberry_quartz', 4, '^', 0, [10, 'per carat'], [['Chihuahua', 'MX', 28.6, -106.1], ['Kazakhstan', 'KZ', 48.0, 68.0]]);
  G('cats_eye_quartz', 3, '^', 0, [10, 'per carat'], [['Sri Lanka', 'LK', 7.0, 80.6], ['India', 'IN', 15.0, 78.0]]);
  G('herkimer_diamond', 4, '^', 0, [20, 'crystal'], [['Herkimer County, New York', 'US', 43.03, -74.98]]);
  G('quartz_hedenbergite', 4, '^', 0, [10, 'per carat'], [['Brazil', 'BR', -15.0, -42.0]]);
  G('quartz_marcasite', 4, '^', 0, [10, 'per carat'], [['Brazil', 'BR', -15.0, -42.0]]);
  G('mystic_quartz', 1, '^', 0, [5, 'per carat (coated)'], [['Treated material', 'BR', -15.0, -42.0]]);
  G('chalcedony', 1, 'Ornamental stone and carving; seals and cameos.', 0, [5, 'per carat'], [['Turkey (blue chalcedony)', 'TR', 39.0, 31.0], ['Namibia (blue lace)', 'NA', -22.0, 17.0]]);
  G('agate', 1, 'Ornamental stone; mortars and pestles, burnishers and bearings (historic) thanks to its toughness.', 0, [2, 'per carat'], [['Yellowstone River, Montana (Montana agate)', 'US', 46.3, -106.5], ['Dryhead, Big Horn County, Montana', 'US', 45.2, -108.2], ['Rio Grande do Sul', 'BR', -29.0, -53.5], ['Lake Superior shores', 'US', 47.0, -91.0], ['Botswana', 'BW', -22.0, 27.0]]);
  G('agate_geode', 2, '^', 0, [20, 'geode'], [['Keokuk, Iowa', 'US', 40.4, -91.4], ['Chihuahua (Las Choyas)', 'MX', 30.6, -106.6]]);
  G('moss_agate', 2, '^', 0, [3, 'per carat'], [['Yellowstone River, Montana', 'US', 46.3, -106.5], ['Gujarat', 'IN', 22.3, 72.6]]);
  G('dendritic_agate', 2, '^', 0, [3, 'per carat'], [['Chihuahua', 'MX', 28.6, -106.1], ['India', 'IN', 22.0, 73.0]]);
  G('fire_agate', 4, '^', 0, [40, 'per carat'], [['Deer Creek, Arizona', 'US', 32.97, -110.65], ['Aguascalientes', 'MX', 21.9, -102.3]]);
  G('onyx', 2, '^', 0, [2, 'per carat'], [['Brazil', 'BR', -29.0, -53.5], ['India', 'IN', 22.0, 73.0]]);
  G('sardonyx', 3, '^', 0, [5, 'per carat'], [['India', 'IN', 22.0, 73.0], ['Brazil', 'BR', -29.0, -53.5]]);
  G('carnelian', 2, '^', 0, [3, 'per carat'], [['Gujarat (Ratanpur)', 'IN', 21.7, 73.3], ['Brazil', 'BR', -29.0, -53.5]]);
  G('chrysoprase', 4, '^', 0, [20, 'per carat (fine)'], [['Marlborough, Queensland', 'AU', -22.8, 149.9], ['Szklary', 'PL', 50.65, 16.83]]);
  G('bloodstone', 3, '^', 0, [3, 'per carat'], [['Kathiawar, Gujarat', 'IN', 22.3, 70.8], ['Isle of Rùm', 'GB', 57.0, -6.3]]);
  G('jasper', 1, '^', 0, [2, 'per carat'], [['Biggs, Oregon', 'US', 45.6, -120.83], ['Kalahari', 'ZA', -27.2, 22.9]]);
  G('mookaite', 5, '^', 0, [2, 'per carat'], [['Mooka Station, Kennedy Ranges', 'AU', -24.5, 115.0]]);
  G('orthoclase', 1, 'Feldspar: glass and ceramics (flux), porcelain, enamel, scouring powders; gem.', 0, [30, 'per carat (yellow gem)'], [['Itrongay', 'MG', -23.7, 45.9], ['Carlsbad (Karlovy Vary)', 'CZ', 50.23, 12.87]]);
  G('moonstone', 3, '^', 0, [50, 'per carat (fine blue sheen)'], [['Meetiyagoda', 'LK', 6.2, 80.1], ['Bihar / Odisha', 'IN', 20.5, 84.5], ['Myanmar', 'MM', 22.92, 96.51]]);
  G('cats_eye_moonstone', 3, '^', 0, [20, 'per carat'], [['India', 'IN', 20.5, 84.5]]);
  G('star_moonstone', 4, '^', 0, [20, 'per carat'], [['India', 'IN', 20.5, 84.5]]);
  G('rainbow_moonstone', 3, '^', 0, [20, 'per carat'], [['India', 'IN', 20.5, 84.5], ['Madagascar', 'MG', -18.9, 47.5]]);
  G('adularia', 2, '^', 0, [10, 'specimen'], [['Adula Alps', 'CH', 46.5, 9.1]]);
  G('microcline', 1, 'Feldspar for glass and ceramics; gem amazonite.', 0, [10, 'specimen'], [['Pikes Peak, Colorado', 'US', 38.84, -105.04]]);
  G('amazonite', 3, '^', 0, [3, 'per carat'], [['Pikes Peak, Colorado', 'US', 38.84, -105.04], ['Ilmen Mountains', 'RU', 55.1, 60.2], ['Madagascar', 'MG', -18.9, 47.5]]);
  G('albite', 1, 'Feldspar: glass and ceramics.', 0, [5, 'specimen'], [['Pala, California', 'US', 33.36, -117.08], ['Minas Gerais', 'BR', -18.5, -42.5]]);
  G('oligoclase', 1, 'Feldspar (ceramics); gem sunstone host.', 0, [20, 'per carat'], [['Tvedestrand', 'NO', 58.62, 8.93]]);
  G('sunstone', 4, '^', 0, [80, 'per carat (Oregon)'], [['Plush, Lake County, Oregon', 'US', 42.5, -119.9], ['Tvedestrand', 'NO', 58.62, 8.93], ['Tanzania', 'TZ', -6.0, 35.0]]);
  G('star_sunstone', 5, '^', 0, [30, 'per carat'], [['India', 'IN', 20.5, 84.5]]);
  G('labradorite', 2, 'Ornamental stone; dimension stone (larvikite).', 0, [3, 'per carat'], [['Nain, Labrador', 'CA', 56.54, -61.69], ['Madagascar', 'MG', -18.9, 47.5]]);
  G('spectrolite', 5, '^', 0, [10, 'per carat'], [['Ylämaa', 'FI', 60.83, 27.95]]);
  G('andesine', 4, '^', 0, [20, 'per carat'], [['Tibet (claimed; much is diffused)', 'CN', 29.6, 91.1]]);
  G('sodalite', 3, 'Ornamental and building stone.', 0, [2, 'per carat'], [['Bancroft, Ontario', 'CA', 45.06, -77.85], ['Bahia', 'BR', -15.0, -39.5]]);
  G('hackmanite', 5, '^', 0, [100, 'per carat'], [['Mont Saint-Hilaire, Québec', 'CA', 45.55, -73.15], ['Koksha Valley', 'AF', 36.2, 70.8]]);
  G('lazurite', 4, 'Pigment ultramarine (historic, from lapis).', 0, [100, 'crystal'], [['Sar-e-Sang, Badakhshan', 'AF', 36.2, 70.8]]);
  G('lapis_lazuli', 4, 'Gem and carving; the original ultramarine pigment.', 0, [5, 'per carat'], [['Sar-e-Sang, Badakhshan', 'AF', 36.2, 70.8], ['Lake Baikal', 'RU', 51.6, 103.6], ['Ovalle', 'CL', -30.6, -71.2]]);
  G('hauyne', 5, 'Collector gem.', 0, [500, 'per carat (tiny)'], [['Eifel volcanic field', 'DE', 50.35, 7.25]]);
  G('nepheline', 2, 'Glass and ceramics (alumina and alkali source); aluminium source in Russia.', 0, [10, 'specimen'], [['Khibiny Massif', 'RU', 67.7, 33.7], ['Blue Mountain, Ontario', 'CA', 44.53, -77.8]]);
  G('scapolite', 3, 'Collector gem.', 0, [60, 'per carat'], [['Tanga', 'TZ', -5.07, 39.1], ['Madagascar', 'MG', -18.9, 47.5]]);
  G('cats_eye_scapolite', 4, '^', 0, [30, 'per carat'], [['Tanzania', 'TZ', -5.07, 39.1]]);
  G('danburite', 4, 'Collector gem.', 0, [50, 'per carat'], [['Charcas, San Luis Potosí', 'MX', 23.13, -101.12], ['Mogok', 'MM', 22.92, 96.51], ['Danbury, Connecticut', 'US', 41.39, -73.45]]);
  G('heulandite', 2, 'Zeolite: water softening, ion exchange, animal-feed additive.', 0, [20, 'specimen'], [['Nashik', 'IN', 20.0, 73.79]]);
  G('stilbite', 2, 'Zeolite (ion exchange).', 0, [20, 'specimen'], [['Pune', 'IN', 18.52, 73.86]]);
  G('thomsonite', 3, 'Collector gem (Lake Superior "eyes").', 0, [10, 'cabochon'], [['Grand Marais, Minnesota', 'US', 47.75, -90.33]]);
  G('scolecite', 3, 'Collector mineral.', 0, [20, 'specimen'], [['Nashik', 'IN', 20.0, 73.79]]);
  /* ── opal varieties ── */
  G('black_opal', 5, '^', 0, [3000, 'per carat (fine — top stones far more)'], [['Lightning Ridge, NSW', 'AU', -29.43, 147.98], ['Grawin / Coocoran fields', 'AU', -29.6, 147.7]]);
  G('semi_black_opal', 4, '^', 0, [500, 'per carat'], [['Lightning Ridge, NSW', 'AU', -29.43, 147.98], ['Mintabie, South Australia', 'AU', -27.3, 133.3]]);
  G('white_opal', 3, '^', 0, [50, 'per carat'], [['Coober Pedy, South Australia', 'AU', -29.01, 134.75], ['Andamooka', 'AU', -30.45, 137.17]]);
  G('crystal_opal', 4, '^', 0, [200, 'per carat'], [['Coober Pedy', 'AU', -29.01, 134.75], ['Lightning Ridge', 'AU', -29.43, 147.98]]);
  G('jelly_opal', 3, '^', 0, [20, 'per carat'], [['Querétaro', 'MX', 20.59, -100.39]]);
  G('contraluz_opal', 5, '^', 0, [300, 'per carat'], [['Querétaro / Jalisco', 'MX', 20.59, -100.39]]);
  G('boulder_opal', 4, '^', 0, [300, 'per carat (fine)'], [['Winton, Queensland', 'AU', -22.39, 143.04], ['Quilpie, Queensland', 'AU', -26.6, 144.27]]);
  G('koroit_opal', 5, '^', 0, [100, 'per carat'], [['Koroit, Queensland', 'AU', -27.6, 144.6]]);
  G('yowah_opal', 5, '^', 0, [100, 'per carat'], [['Yowah, Queensland', 'AU', -27.97, 144.64]]);
  G('matrix_opal', 4, '^', 0, [20, 'per carat'], [['Andamooka, South Australia', 'AU', -30.45, 137.17]]);
  G('opal_in_matrix', 4, '^', 0, [10, 'per carat'], [['Gracias, Lempira', 'HN', 14.59, -88.58]]);
  G('fire_opal', 4, '^', 0, [80, 'per carat (fine red)'], [['Querétaro', 'MX', 20.59, -100.39], ['Jalisco (Magdalena)', 'MX', 20.9, -103.98]]);
  G('welo_opal', 3, '^', 0, [40, 'per carat'], [['Wegel Tena, Wollo', 'ET', 11.75, 39.6]]);
  G('chocolate_opal', 4, '^', 0, [30, 'per carat'], [['Shewa (Mezezo)', 'ET', 9.9, 39.5]]);
  G('hydrophane_opal', 3, '^', 0, [30, 'per carat'], [['Wollo', 'ET', 11.75, 39.6]]);
  G('hyalite_opal', 3, '^', 0, [20, 'per carat'], [['Valec', 'CZ', 50.17, 13.25], ['Zacatecas', 'MX', 22.77, -102.58]]);
  G('cats_eye_opal', 5, '^', 0, [100, 'per carat'], [['Brazil', 'BR', -5.0, -41.0], ['Tanzania', 'TZ', -6.0, 35.0]]);
  G('moss_opal', 3, '^', 0, [5, 'per carat'], [['Indonesia', 'ID', -7.0, 110.0]]);
  G('pink_opal', 3, '^', 0, [5, 'per carat'], [['Acarí', 'PE', -15.43, -74.62]]);
  G('blue_opal', 3, '^', 0, [10, 'per carat'], [['Acarí, Arequipa', 'PE', -15.43, -74.62]]);
  G('prase_opal', 4, '^', 0, [5, 'per carat'], [['Haneti', 'TZ', -5.7, 35.9]]);
  G('honey_opal', 3, '^', 0, [10, 'per carat'], [['Ethiopia', 'ET', 11.75, 39.6]]);
  G('dendritic_opal', 3, '^', 0, [5, 'per carat'], [['Western Australia', 'AU', -26.0, 120.0]]);
  G('morado_opal', 4, '^', 0, [5, 'per carat'], [['Chihuahua', 'MX', 28.6, -106.1]]);
  G('girasol_opal', 4, '^', 0, [20, 'per carat'], [['Mexico', 'MX', 20.59, -100.39]]);
  G('opal_doublet', 2, '^', 0, [20, 'per carat (assembled)'], [['Assembled from Australian opal', 'AU', -29.01, 134.75]]);
  G('opal_triplet', 1, '^', 0, [5, 'per carat (assembled)'], [['Assembled from Australian opal', 'AU', -29.01, 134.75]]);

  var RNOTE = { 'yogo_sapphire': 'Yogo sapphire is named for one deposit — Yogo Gulch, Montana. Sapphire itself is found on every continent; Yogo material is rare because the deposit is small and the rough is thin and flat.', 'cats_eye_diaspore': 'Gem-quality diaspore is mined commercially only in the İlbir Mountains of Turkey; diaspore itself is common in bauxite.', 'tanzanite': 'Gem tanzanite is mined only in the Merelani Hills, Tanzania.', 'red_beryl': 'Gem-quality red beryl is known essentially only from the Wah Wah Mountains, Utah (small non-gem crystals occur elsewhere in Utah and New Mexico).', 'benitoite': 'Gem-quality benitoite comes only from the Benitoite Gem mine, California; tiny non-gem crystals are known from a handful of other places.', 'maw_sit_sit': 'Known only from around Maw-sit-sit / Hpakant, Myanmar.', 'charoite': 'Known only from the Murun Massif near the Chara River, Siberia.', 'larimar': 'Known only from the Barahona province, Dominican Republic.', 'moldavite': 'All moldavite comes from the strewn field of the Ries impact (Czech Republic, with minor finds in Germany and Austria). '};
  /* ── merge into TMGemData, compute the value index ── */
  function vIndex(e) {   // log-scaled price, rarity and critical-mineral importance → 0–100
    var usd = (e.price && e.price[0]) || 1, unit = String(e.price && e.price[1] || '');
    var perct = /carat/.test(unit) ? usd : /gram/.test(unit) ? usd * 0.2 : /kg/.test(unit) ? usd * 0.05 : /tonne/.test(unit) ? usd / 5000 : usd / 4;   // rough common basis: a ~1 ct gem / a few grams of metal / a hand specimen
    var v = 14 * Math.log10(1 + perct) + 6 * (e.rarity || 2) + (e.crit ? 10 : 0);
    return Math.max(1, Math.min(100, Math.round(v)));
  }
  D.list.forEach(function (e) { var x = X[e.id], par = e.p && X[e.p];
    if (!x && par) x = { rarity: par.rarity, uses: '^', crit: 0, price: par.price, locs: par.locs };
    if (!x) return;
    e.rarity = x.rarity; e.rnote = RNOTE[e.id] || '';
    var pe = e.p && D.get(e.p); e.uses = x.uses === '^' ? (par ? (e.cut === 'x' || e.cut === 'o' ? '' : 'Gemstone. ') + 'As ' + (pe ? pe.name : 'its species') + ': ' + par.uses : '') : x.uses; e.crit = x.crit || (par && x.uses === '^' ? 0 : 0); e.price = x.price; e.locs = x.locs;
    e.countries = []; e.locs.forEach(function (l) { var n = CC[l[1]] || l[1]; if (e.countries.indexOf(n) < 0) e.countries.push(n); });
    e.continents = []; e.locs.forEach(function (l) { var c = CONT[l[1]]; if (c && e.continents.indexOf(c) < 0) e.continents.push(c); });
    e.value = vIndex(e);
  });
  D.geo = { RAR: RAR, CC: CC, CONT: CONT, PROD: PROD, prodFor: function (e) { var k = { gold: 'gold', silver: 'silver', copper: 'copper', chalcopyrite: 'copper', bornite: 'copper', monazite: 'ree', diamond: 'diamond', acanthite: 'silver', native_gold: 'gold' }[e.id]; return k ? PROD[k] : null; } };
})(window);
