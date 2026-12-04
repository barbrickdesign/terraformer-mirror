// RootIB: RB-20260404030141-6F347EB3
/**
 * TerraMine — Atlas Earth-Style Frontend Game Engine
 * World-scale plot grid, mining, market, leaderboard, profile panels.
 * Integrates with Railway backend at /api/clark-fork-game
 *
 * Enhanced with:
 *  - Owned plots highlighted vivid green; other non-sale plots = transparent tan
 *  - ARAYA Energy (⚡) (FwHB1xfXJWRz4ogkEdrt3LX7j9tQYkVwmN8Wi7eupump) in HUD + exchange panel
 *  - Real-world mineral prices and mineral composition hints per region
 *  - Auto-mining panel with fuel management (10 gold/hr/plot)
 *  - Investor share UI (invest gold for cut of plot rewards)
 *  - Fixed plot ID format (CFG-{row}-{col}) and world-plots data parsing
 */
(function (global) {
  'use strict';

  /* =========================================================================
   *  CONSTANTS
   * ========================================================================= */
  // Game API = Supabase Edge Function `game-api` (Railway was retired at launch).
  var _TM_RC       = (global.RUNTIME_CONFIG || {});
  var API          = _TM_RC.GAME_API || ((_TM_RC.SUPABASE_URL || 'https://iadptixzmckbetwpoycq.supabase.co').replace(/\/$/, '') + '/functions/v1/game-api');
  var API_KEY      = _TM_RC.SUPABASE_ANON_KEY || '';
  var STORE_KEY    = 'cfg_v2_player';
  var SUPPORT_EMAIL = 'BarbrickDesign@gmail.com'; // contact for auth / support issues
  var TUTORIAL_KEY = 'cfg_tutorial_done'; // localStorage key — set to '1' once tutorial is seen
  var LAST_PANEL_KEY = 'cfg_last_panel';  // localStorage key — last active nav panel
  var API_REQUEST_TIMEOUT_MS = 20000; // 20 seconds
  var _warnedNoAbortController = false;
  // Delay before showing the tutorial after registration so the map has time to render first.
  var NEW_PLAYER_TUTORIAL_DELAY_MS = 800;
  var LAT_STEP  = 0.00045;
  var LNG_STEP  = 0.00060;

  // ── ARAYA Energy (⚡) Coin — the in-game crypto currency ──────────────────────────
  // ARAYA Energy (⚡) is the governing coin of TerraFormer.Online (Solana / pump.fun).
  // ARAYA_* identifier names are kept for backward compatibility only.
  var ARAYA_CONTRACT   = 'FwHB1xfXJWRz4ogkEdrt3LX7j9tQYkVwmN8Wi7eupump';
  var ARAYA_PUMP_URL   = 'https://pump.fun/coin/' + ARAYA_CONTRACT;
  var ARAYA_COIN_NAME  = 'ARAYA Energy (⚡)';
  var ARAYA_COIN_UNIT  = 'Energy';
  // Backward-compatible aliases: existing okk* code paths now operate on Energy.
  var OKK_CONTRACT = ARAYA_CONTRACT;
  var OKK_PUMP_URL = ARAYA_PUMP_URL;

  // Solana RPC endpoints for reading on-chain OKK balance (mainnet).
  // Tried in order; first successful response wins.
  var SOLANA_RPC_ENDPOINTS = [
    'https://api.mainnet-beta.solana.com',
    'https://solana-api.projectserum.com',
    'https://rpc.ankr.com/solana',
  ];
  // Keep the single alias for any code still referencing it directly.
  var SOLANA_RPC = SOLANA_RPC_ENDPOINTS[0];

  // Membership constants — must match backend
  var MEMBERSHIP_MONTHLY_USD      = 20;
  var MEMBERSHIP_YEARLY_USD       = 200;
  var MEMBERSHIP_OKK_THRESHOLD    = 20;  // USD value needed for OKK auto-membership
  var PAYPAL_BUSINESS_EMAIL       = 'BarbrickDesign%40gmail.com';
  var BACKEND_API_BASE            = API;
  var PAYPAL_NOTIFY_URL           = encodeURIComponent(BACKEND_API_BASE + '/membership/webhook/paypal');
  var PAYPAL_RETURN_BASE          = 'https://terramine.online/';
  // Delay (ms) after wallet connect before attempting OKK membership check,
  // to give the balance fetch time to complete first.
  var WALLET_OKK_CHECK_DELAY_MS   = 1500;

  // Known river corridors (client-side approximation mirrors backend RIVER_CORRIDORS)
  // Mirrors backend RIVER_CORRIDORS — must be kept in sync.
  // Each entry: { name, points: [{lat, lng}], radius } where radius is in degrees.
  // Updated to match the river polylines drawn on the HTML map; previous
  // corridors were too short or misplaced, causing river plots to be misclassified.
  var _DEG_TO_METERS = 111320;  // metres per degree of latitude (approximate, valid within ±10°)
  var RIVER_CORRIDORS_CLIENT = [
    // Clark Fork — full river from Warm Springs, MT to Lake Pend Oreille, ID
    { name: 'clark_fork_main', points: [
        {lat:46.20,lng:-112.80},{lat:46.30,lng:-112.75},{lat:46.40,lng:-112.73},
        {lat:46.46,lng:-112.76},{lat:46.53,lng:-112.84},{lat:46.58,lng:-112.94},
        {lat:46.63,lng:-113.05},{lat:46.67,lng:-113.15},{lat:46.73,lng:-113.35},
        {lat:46.80,lng:-113.56},{lat:46.86,lng:-113.72},{lat:46.87,lng:-113.99},
        {lat:46.93,lng:-114.16},{lat:47.02,lng:-114.33},{lat:47.08,lng:-114.47},
        {lat:47.14,lng:-114.63},{lat:47.19,lng:-114.90},{lat:47.24,lng:-115.02},
        {lat:47.30,lng:-115.09},{lat:47.38,lng:-114.90},{lat:47.46,lng:-114.89},
        {lat:47.52,lng:-115.05},{lat:47.59,lng:-115.35},{lat:47.66,lng:-115.50},
        {lat:47.75,lng:-115.67},{lat:47.84,lng:-115.88},{lat:47.90,lng:-115.82},
        {lat:47.96,lng:-115.72},{lat:48.00,lng:-115.82},{lat:48.07,lng:-116.00},
        {lat:48.12,lng:-116.12},{lat:48.15,lng:-116.18},{lat:48.21,lng:-116.28},
        {lat:48.28,lng:-116.45},
    ], radius: 0.05 },
    // Blackfoot River — corrected to follow actual path (west toward Clark Fork)
    { name: 'blackfoot', points: [
        {lat:46.90,lng:-112.65},{lat:46.91,lng:-112.80},{lat:46.92,lng:-112.97},
        {lat:46.92,lng:-113.15},{lat:46.92,lng:-113.35},{lat:46.90,lng:-113.55},
        {lat:46.89,lng:-113.72},{lat:46.87,lng:-113.85},
    ], radius: 0.05 },
    // Flint Creek (game region: rock_creek) — updated to match Flint Creek polyline
    { name: 'rock_creek', points: [
        {lat:46.40,lng:-113.52},{lat:46.46,lng:-113.40},{lat:46.53,lng:-113.28},
        {lat:46.60,lng:-113.20},{lat:46.67,lng:-113.15},
    ], radius: 0.04 },
    // Gold Creek (Pioneer District, near Garrison MT) — trimmed to actual creek
    { name: 'gold_creek', points: [
        {lat:46.45,lng:-112.78},{lat:46.50,lng:-112.82},{lat:46.53,lng:-112.84},
    ], radius: 0.03 },
    // Bitterroot River — extended north to Missoula confluence
    { name: 'bitterroot', points: [
        {lat:45.55,lng:-114.15},{lat:45.68,lng:-114.10},{lat:45.82,lng:-114.05},
        {lat:45.95,lng:-113.99},{lat:46.20,lng:-113.97},{lat:46.40,lng:-114.00},
        {lat:46.60,lng:-113.99},{lat:46.86,lng:-114.05},
    ], radius: 0.04 },
    // Lightning Creek (Idaho Panhandle) — corrected to actual location
    { name: 'lightning_creek', points: [
        {lat:48.228,lng:-116.100},{lat:48.205,lng:-116.115},{lat:48.188,lng:-116.135},
        {lat:48.175,lng:-116.155},{lat:48.162,lng:-116.172},{lat:48.152,lng:-116.183},
        {lat:48.145,lng:-116.190},{lat:48.139,lng:-116.200},
    ], radius: 0.04 },
  ];

  // Known settlements — mirrors backend BUILDING_ZONES.  Plots inside these radii
  // are land plots even if they happen to be geometrically near a river corridor.
  var BUILDING_ZONES_CLIENT = [
    { lat: 46.8721, lng: -113.9940, radius: 0.08 },   // Missoula, MT
    { lat: 46.0038, lng: -112.5347, radius: 0.06 },   // Butte, MT
    { lat: 47.5002, lng: -111.3008, radius: 0.06 },   // Great Falls, MT
    { lat: 46.5958, lng: -112.0270, radius: 0.05 },   // Helena, MT
    { lat: 46.1285, lng: -112.9438, radius: 0.04 },   // Anaconda, MT
    { lat: 47.5955, lng: -115.3524, radius: 0.03 },   // Thompson Falls, MT
    { lat: 46.3991, lng: -112.7341, radius: 0.03 },   // Deer Lodge, MT
    { lat: 46.2502, lng: -114.1602, radius: 0.03 },   // Hamilton, MT
    { lat: 46.3285, lng: -113.2961, radius: 0.025 },  // Phillipsburg, MT
    { lat: 46.6672, lng: -113.1533, radius: 0.02 },   // Drummond, MT
    { lat: 48.1541, lng: -116.1760, radius: 0.02 },   // Clark Fork, ID
    { lat: 48.2766, lng: -116.5535, radius: 0.04 },   // Sandpoint, ID
    { lat: 47.6777, lng: -116.7805, radius: 0.05 },   // Coeur d'Alene, ID
    { lat: 45.1763, lng: -113.8960, radius: 0.03 },   // Salmon, ID
    { lat: 44.5024, lng: -114.2305, radius: 0.02 },   // Challis, ID
    { lat: 43.4799, lng: -110.7624, radius: 0.04 },   // Jackson, WY
    { lat: 43.4927, lng: -112.0408, radius: 0.05 },   // Idaho Falls, ID
    { lat: 38.5816, lng: -121.4944, radius: 0.10 },   // Sacramento, CA
    { lat: 38.7985, lng: -120.8874, radius: 0.02 },   // Coloma, CA
    { lat: 38.8966, lng: -121.0769, radius: 0.03 },   // Auburn, CA
    { lat: 36.9147, lng: -111.4558, radius: 0.03 },   // Page, AZ
    { lat: 36.0544, lng: -112.1401, radius: 0.02 },   // Grand Canyon Village
    { lat: 36.4072, lng: -105.5731, radius: 0.03 },   // Taos, NM
    { lat: 36.6097, lng: -105.3169, radius: 0.015 },  // Elizabethtown, NM
    { lat: 64.8401, lng: -147.7200, radius: 0.07 },   // Fairbanks, AK
    { lat: 64.0600, lng: -139.4333, radius: 0.04 },   // Dawson City, YT
  ];

  // Travel destinations for the Travel panel — mirrors backend, with level requirements
  var TRAVEL_DESTINATIONS_CLIENT = [
    { id: 'clark_fork_missoula',  name: 'Clark Fork — Missoula',      lat: 46.87, lng: -113.99, fuelCost: 20,  icon: '🏙️',  levelReq: 1, memberOnly: false },
    { id: 'clark_fork_warm_spr',  name: 'Clark Fork — Warm Springs',  lat: 46.40, lng: -112.73, fuelCost: 25,  icon: '🌡️',  levelReq: 1, memberOnly: false },
    { id: 'blackfoot_confluence', name: 'Blackfoot — Bonner',         lat: 46.90, lng: -112.84, fuelCost: 20,  icon: '🪨',   levelReq: 2, memberOnly: false },
    { id: 'rock_creek_lower',     name: 'Rock Creek — Lower Canyon',  lat: 46.31, lng: -113.14, fuelCost: 30,  icon: '🏔️',  levelReq: 2, memberOnly: false },
    { id: 'gold_creek_placers',   name: 'Gold Creek Placers ⭐',      lat: 46.87, lng: -113.85, fuelCost: 35,  icon: '⭐',   levelReq: 3, memberOnly: false },
    { id: 'bitterroot_hamilton',  name: 'Bitterroot — Hamilton',      lat: 46.25, lng: -114.16, fuelCost: 40,  icon: '🏕️',  levelReq: 3, memberOnly: false },
    { id: 'lightning_creek_id',   name: 'Lightning Creek — Idaho',    lat: 47.66, lng: -115.50, fuelCost: 50,  icon: '⚡',   levelReq: 4, memberOnly: false },
  ];

  // Member-only destinations — US + global rivers unlocked by subscription
  var MEMBER_ONLY_DESTINATIONS_CLIENT = [
    { id: 'salmon_river_id',   name: 'Salmon River — Idaho',         lat: 45.18, lng: -113.90, fuelCost: 60,  icon: '🐟',  levelReq: 1, memberOnly: true },
    { id: 'snake_river_wy',    name: 'Snake River — Jackson Hole',   lat: 43.48, lng: -110.76, fuelCost: 70,  icon: '🐍',  levelReq: 1, memberOnly: true },
    { id: 'colorado_river_az', name: 'Colorado River — Grand Canyon', lat: 36.10, lng: -112.10, fuelCost: 80,  icon: '🏜️', levelReq: 1, memberOnly: true },
    { id: 'american_river_ca', name: 'American River — Coloma CA',   lat: 38.80, lng: -120.88, fuelCost: 75,  icon: '⛏️',  levelReq: 1, memberOnly: true },
    { id: 'yukon_river_ak',    name: 'Yukon River — Alaska',         lat: 65.00, lng: -147.80, fuelCost: 90,  icon: '🌨️', levelReq: 1, memberOnly: true },
    { id: 'rio_grande_nm',     name: 'Rio Grande — New Mexico',      lat: 36.50, lng: -106.00, fuelCost: 75,  icon: '🏔️', levelReq: 1, memberOnly: true },
    { id: 'klondike_river_ca', name: 'Klondike River — Yukon, CA',   lat: 64.06, lng: -139.43, fuelCost: 100, icon: '🍁',  levelReq: 1, memberOnly: true },
    { id: 'amazon_river_br',   name: 'Amazon River — Brazil',        lat: -3.10, lng: -60.03,  fuelCost: 120, icon: '🌿',  levelReq: 1, memberOnly: true },
    { id: 'orinoco_river_ve',  name: 'Orinoco River — Venezuela',    lat: 6.80,  lng: -63.20,  fuelCost: 120, icon: '🌴',  levelReq: 1, memberOnly: true },
    { id: 'lena_river_ru',     name: 'Lena River — Siberia',         lat: 62.00, lng: 129.60,  fuelCost: 130, icon: '🧊',  levelReq: 1, memberOnly: true },
    { id: 'pilbara_creek_au',  name: 'Pilbara Creek — Australia',    lat: -22.50, lng: 118.50, fuelCost: 125, icon: '🦘',  levelReq: 1, memberOnly: true },
    { id: 'witwatersrand_za',  name: 'Witwatersrand — South Africa', lat: -26.50, lng: 27.50,  fuelCost: 115, icon: '💎',  levelReq: 1, memberOnly: true },
  ];

  // All destinations for lookup
  var ALL_DESTINATIONS_CLIENT = TRAVEL_DESTINATIONS_CLIENT.concat(MEMBER_ONLY_DESTINATIONS_CLIENT);

  // Real-world trail definitions — mirrors REAL_WORLD_TRAILS on the backend.
  // walkMinutes: real minutes on foot. driveMinutes: real minutes by 4x4 (no gold cost).
  // waypoints: lat/lng path for Leaflet polyline overlay during travel.
  var REAL_WORLD_TRAILS_CLIENT = [
    {
      destinationId: 'clark_fork_missoula',
      trailheadName: 'Kim Williams Trailhead — McCormick Park',
      trailheadLat: 46.8633, trailheadLng: -114.0020,
      waterAccessLat: 46.8620, waterAccessLng: -113.9840,
      walkMinutes: 12, driveMinutes: 4,
      trailType: 'paved_path',
      trailNotes: 'Kim Williams Nature Trail — flat, paved riverside path along the Clark Fork through Missoula.',
      waypoints: [
        [46.8633, -114.0020], [46.8628, -113.9980], [46.8624, -113.9940],
        [46.8620, -113.9900], [46.8620, -113.9840],
      ],
    },
    {
      destinationId: 'clark_fork_warm_spr',
      trailheadName: 'Warm Springs WMA Access Road',
      trailheadLat: 46.4085, trailheadLng: -112.7700,
      waterAccessLat: 46.3960, waterAccessLng: -112.7380,
      walkMinutes: 28, driveMinutes: 10,
      trailType: 'gravel_road',
      trailNotes: 'Warm Springs Wildlife Management Area — gravel access road to upper Clark Fork.',
      waypoints: [
        [46.4085, -112.7700], [46.4060, -112.7640], [46.4030, -112.7580],
        [46.4000, -112.7510], [46.3980, -112.7450], [46.3960, -112.7380],
      ],
    },
    {
      destinationId: 'blackfoot_confluence',
      trailheadName: 'Milltown State Park Trailhead',
      trailheadLat: 46.9125, trailheadLng: -113.8810,
      waterAccessLat: 46.9010, waterAccessLng: -113.8710,
      walkMinutes: 14, driveMinutes: 6,
      trailType: 'gravel_path',
      trailNotes: 'Milltown State Park — trail to the historic Blackfoot-Clark Fork confluence.',
      waypoints: [
        [46.9125, -113.8810], [46.9100, -113.8790], [46.9070, -113.8770],
        [46.9040, -113.8740], [46.9010, -113.8710],
      ],
    },
    {
      destinationId: 'rock_creek_lower',
      trailheadName: 'Rock Creek Road — Dalles Campground Pullout',
      trailheadLat: 46.3260, trailheadLng: -113.1560,
      waterAccessLat: 46.3120, waterAccessLng: -113.1390,
      walkMinutes: 24, driveMinutes: 11,
      trailType: 'forest_trail',
      trailNotes: 'Rock Creek Road (MT-270) pullout → USFS trail through forest to lower canyon gravel bars.',
      waypoints: [
        [46.3260, -113.1560], [46.3230, -113.1530], [46.3200, -113.1500],
        [46.3170, -113.1460], [46.3140, -113.1420], [46.3120, -113.1390],
      ],
    },
    {
      destinationId: 'gold_creek_placers',
      trailheadName: 'Gold Creek USFS Road 169 Trailhead',
      trailheadLat: 46.8840, trailheadLng: -113.8680,
      waterAccessLat: 46.8700, waterAccessLng: -113.8510,
      walkMinutes: 32, driveMinutes: 14,
      trailType: 'forest_trail',
      trailNotes: 'USFS Road 169 → Gold Creek placer gravels. Historic 1860s gold rush area.',
      waypoints: [
        [46.8840, -113.8680], [46.8820, -113.8650], [46.8790, -113.8620],
        [46.8760, -113.8580], [46.8730, -113.8550], [46.8700, -113.8510],
      ],
    },
    {
      destinationId: 'bitterroot_hamilton',
      trailheadName: 'Bass Creek Trailhead — Bitterroot NF',
      trailheadLat: 46.2685, trailheadLng: -114.1870,
      waterAccessLat: 46.2520, waterAccessLng: -114.1620,
      walkMinutes: 42, driveMinutes: 20,
      trailType: 'forest_trail',
      trailNotes: 'Bass Creek Trailhead → Bitterroot River placer bars. Bear country. Moderate trail.',
      waypoints: [
        [46.2685, -114.1870], [46.2650, -114.1820], [46.2610, -114.1760],
        [46.2580, -114.1710], [46.2550, -114.1660], [46.2520, -114.1620],
      ],
    },
    {
      destinationId: 'lightning_creek_id',
      trailheadName: 'Cabinet Mountains USFS Trailhead',
      trailheadLat: 47.6810, trailheadLng: -115.5230,
      waterAccessLat: 47.6600, waterAccessLng: -115.5020,
      walkMinutes: 50, driveMinutes: 24,
      trailType: 'rough_4x4',
      trailNotes: 'Cabinet Mountains USFS access → Lightning Creek bars. Rough forest road, 4WD recommended.',
      waypoints: [
        [47.6810, -115.5230], [47.6780, -115.5200], [47.6750, -115.5170],
        [47.6720, -115.5130], [47.6680, -115.5090], [47.6640, -115.5060],
        [47.6600, -115.5020],
      ],
    },
    // ── Member-only US rivers ───────────────────────────────────────────────
    {
      destinationId: 'salmon_river_id',
      trailheadName: 'Salmon River — Corn Creek Put-in (Frank Church Wilderness)',
      trailheadLat: 45.2260, trailheadLng: -114.0150,
      waterAccessLat: 45.1800, waterAccessLng: -113.9000,
      walkMinutes: 45, driveMinutes: 18,
      trailType: 'forest_trail',
      trailNotes: 'Corn Creek USFS launch → Salmon River gravel bars in the Frank Church Wilderness. Bears frequent this corridor — carry spray.',
      waypoints: [
        [45.2260, -114.0150], [45.2150, -113.9900], [45.2050, -113.9650],
        [45.1950, -113.9400], [45.1850, -113.9200], [45.1800, -113.9000],
      ],
    },
    {
      destinationId: 'snake_river_wy',
      trailheadName: 'Pacific Creek Trailhead — Grand Teton National Park',
      trailheadLat: 43.8960, trailheadLng: -110.5230,
      waterAccessLat: 43.4800, waterAccessLng: -110.7600,
      walkMinutes: 55, driveMinutes: 26,
      trailType: 'gravel_road',
      trailNotes: 'Pacific Creek Road → Snake River oxbow bars south of Moran Junction. Stunning Teton views; watch for moose and osprey.',
      waypoints: [
        [43.8960, -110.5230], [43.8200, -110.5600], [43.7400, -110.5900],
        [43.6500, -110.6300], [43.5700, -110.6900], [43.4900, -110.7400],
        [43.4800, -110.7600],
      ],
    },
    {
      destinationId: 'colorado_river_az',
      trailheadName: 'South Kaibab Trailhead — Grand Canyon South Rim',
      trailheadLat: 36.0530, trailheadLng: -112.0840,
      waterAccessLat: 36.1020, waterAccessLng: -112.0970,
      walkMinutes: 90, driveMinutes: 40,
      trailType: 'desert_trail',
      trailNotes: 'South Kaibab Trail → Colorado River at Bright Angel Beach. Gruelling 7-mile descent — pack 4 L of water per person. Permit required for overnight stays.',
      waypoints: [
        [36.0530, -112.0840], [36.0600, -112.0860], [36.0700, -112.0890],
        [36.0810, -112.0920], [36.0920, -112.0950], [36.1020, -112.0970],
      ],
    },
    {
      destinationId: 'american_river_ca',
      trailheadName: "Marshall Gold Discovery State Historic Park — Sutter's Mill",
      trailheadLat: 38.8002, trailheadLng: -120.8874,
      waterAccessLat: 38.8010, waterAccessLng: -120.8825,
      walkMinutes: 10, driveMinutes: 4,
      trailType: 'paved_path',
      trailNotes: "Marshall Gold Discovery SHP — site of the original 1848 gold strike. Visitors regularly find fine gold with a standard pan. The highest public gold concentration in the western US.",
      waypoints: [
        [38.8002, -120.8874], [38.8005, -120.8865],
        [38.8008, -120.8850], [38.8010, -120.8825],
      ],
    },
    {
      destinationId: 'yukon_river_ak',
      trailheadName: 'Chena River State Recreation Site — Fairbanks',
      trailheadLat: 65.0150, trailheadLng: -147.8620,
      waterAccessLat: 65.0020, waterAccessLng: -147.7960,
      walkMinutes: 35, driveMinutes: 14,
      trailType: 'gravel_road',
      trailNotes: 'Chena River access → Yukon drainage gravel bars north of Fairbanks. Active placer district — platinum-bearing black sand in permafrost thaw zones.',
      waypoints: [
        [65.0150, -147.8620], [65.0130, -147.8450], [65.0100, -147.8270],
        [65.0060, -147.8100], [65.0020, -147.7960],
      ],
    },
    {
      destinationId: 'rio_grande_nm',
      trailheadName: 'Orilla Verde Recreation Area — Rio Grande del Norte NM',
      trailheadLat: 36.4740, trailheadLng: -105.9880,
      waterAccessLat: 36.5020, waterAccessLng: -106.0140,
      walkMinutes: 20, driveMinutes: 8,
      trailType: 'desert_trail',
      trailNotes: 'Orilla Verde RA (BLM) → Rio Grande canyon floor. Turquoise and copper float material after spring floods. Classic southwestern prospecting — carry extra water.',
      waypoints: [
        [36.4740, -105.9880], [36.4800, -105.9920], [36.4870, -105.9980],
        [36.4940, -106.0050], [36.5020, -106.0140],
      ],
    },
    // ── Member-only global / international ─────────────────────────────────
    {
      destinationId: 'klondike_river_ca',
      trailheadName: 'Dawson City — Bonanza Creek Historic Trailhead',
      trailheadLat: 64.0660, trailheadLng: -139.4290,
      waterAccessLat: 64.0580, waterAccessLng: -139.4050,
      walkMinutes: 18, driveMinutes: 7,
      trailType: 'gravel_road',
      trailNotes: 'Bonanza Creek Road (Dawson City) → Discovery Claim #1. Epicentre of the 1898 Klondike Gold Rush. Active commercial placer operations nearby — respect claim boundaries.',
      waypoints: [
        [64.0660, -139.4290], [64.0645, -139.4230], [64.0625, -139.4170],
        [64.0605, -139.4120], [64.0580, -139.4050],
      ],
    },
    {
      destinationId: 'amazon_river_br',
      trailheadName: 'Tapajós River Garimpo Access — Itaituba, Pará',
      trailheadLat: -3.1300, trailheadLng: -60.0600,
      waterAccessLat: -3.1020, waterAccessLng: -60.0180,
      walkMinutes: 30, driveMinutes: 12,
      trailType: 'jungle_trail',
      trailNotes: 'Tapajós River artisanal mining (garimpo) access. Dense rainforest to alluvials containing gold, diamonds, and emerald schist. Local guides strongly recommended.',
      waypoints: [
        [-3.1300, -60.0600], [-3.1220, -60.0500], [-3.1140, -60.0400],
        [-3.1070, -60.0300], [-3.1020, -60.0180],
      ],
    },
    {
      destinationId: 'orinoco_river_ve',
      trailheadName: 'Caura River Confluence — Maripa, Bolívar State',
      trailheadLat: 6.7800, trailheadLng: -63.2200,
      waterAccessLat: 6.8050, waterAccessLng: -63.1920,
      walkMinutes: 25, driveMinutes: 10,
      trailType: 'jungle_trail',
      trailNotes: 'Caura River access → Orinoco diamond and gold gravels. Tepui runoff carries diamond-bearing kimberlite. National park permit required.',
      waypoints: [
        [6.7800, -63.2200], [6.7860, -63.2130], [6.7920, -63.2060],
        [6.7980, -63.2000], [6.8050, -63.1920],
      ],
    },
    {
      destinationId: 'lena_river_ru',
      trailheadName: 'Bodaibo Gold District — Lena River Access, Siberia',
      trailheadLat: 62.0280, trailheadLng: 129.5760,
      waterAccessLat: 61.9950, waterAccessLng: 129.6050,
      walkMinutes: 40, driveMinutes: 16,
      trailType: 'gravel_road',
      trailNotes: 'Bodaibo District road → Lena River placer terraces. Mined since the 1840s; deep-frozen benches yield significant assays. Extreme cold Nov–Mar (−40 °C).',
      waypoints: [
        [62.0280, 129.5760], [62.0200, 129.5840], [62.0130, 129.5900],
        [62.0060, 129.5970], [61.9950, 129.6050],
      ],
    },
    {
      destinationId: 'pilbara_creek_au',
      trailheadName: 'Nullagine Prospectors Track — Marble Bar, Western Australia',
      trailheadLat: -22.4800, trailheadLng: 118.4820,
      waterAccessLat: -22.5020, waterAccessLng: 118.5080,
      walkMinutes: 28, driveMinutes: 11,
      trailType: 'outback_track',
      trailNotes: "Nullagine prospectors track → Fortescue River alluvials near Marble Bar. Australia's hottest town sits at the heart of the Pilbara goldfields. 4WD essential; carry 20 L extra water.",
      waypoints: [
        [-22.4800, 118.4820], [-22.4870, 118.4900], [-22.4920, 118.4960],
        [-22.4970, 118.5020], [-22.5020, 118.5080],
      ],
    },
    {
      destinationId: 'witwatersrand_za',
      trailheadName: 'Crown Mines Heritage Trail — Johannesburg',
      trailheadLat: -26.4850, trailheadLng: 27.4890,
      waterAccessLat: -26.5020, waterAccessLng: 27.5080,
      walkMinutes: 15, driveMinutes: 6,
      trailType: 'gravel_path',
      trailNotes: 'Crown Mines Heritage Trail → Witwatersrand Main Reef exposures. ~50% of all gold ever mined on Earth originated here. Surface panning of flood runoff still yields fine colour.',
      waypoints: [
        [-26.4850, 27.4890], [-26.4890, 27.4930], [-26.4940, 27.4980],
        [-26.4980, 27.5030], [-26.5020, 27.5080],
      ],
    },
  ];

  var PROSPECTOR_LEVEL_NAMES = ['', 'Rookie', 'Wanderer', 'Seasoned', 'Expert', 'Master'];

  // Prospector unlock player level (must match backend PROSPECTOR_UNLOCK_LEVEL)
  var PROSPECTOR_UNLOCK_LEVEL = 3;

  // Rarity definitions (must stay in sync with backend PROSPECTOR_RARITIES)
  var PROSPECTOR_RARITIES_CLIENT = [
    { id: 'common',    name: 'Common',    color: '#aaaaaa' },
    { id: 'uncommon',  name: 'Uncommon',  color: '#2ecc71' },
    { id: 'rare',      name: 'Rare',      color: '#3498db' },
    { id: 'epic',      name: 'Epic',      color: '#9b59b6' },
    { id: 'legendary', name: 'Legendary', color: '#ffd700' },
  ];

  // Tool upgrade tiers (must stay in sync with backend PROSPECTOR_TOOL_UPGRADES)
  var PROSPECTOR_TOOL_UPGRADES_CLIENT = [
    { id: 'basic_pan',   name: 'Basic Pan',   icon: '🍳', toolLevel: 1, cost:    0, yieldMult: 1.00, desc: 'Standard pan. Starting equipment.' },
    { id: 'steel_pan',   name: 'Steel Pan',   icon: '⚙️', toolLevel: 2, cost:  200, yieldMult: 1.20, desc: 'Durable steel pan. +20% yield.' },
    { id: 'sluice_box',  name: 'Sluice Box',  icon: '🪣', toolLevel: 3, cost:  500, yieldMult: 1.50, desc: 'Catches fine gold. +50% yield.' },
    { id: 'highbanker',  name: 'Highbanker',  icon: '💧', toolLevel: 4, cost: 1200, yieldMult: 2.00, desc: 'Pressurized sluice. 2× yield.' },
    { id: 'mini_dredge', name: 'Mini Dredge', icon: '🚀', toolLevel: 5, cost: 3000, yieldMult: 3.00, desc: 'Suction dredge. 3× yield.' },
  ];

  // ── Player action radii (km) by level ────────────────────────────────────
  // CLAIM_RADIUS: how far from the player's current location they can buy/claim parcels.
  //   Members bypass the claim-radius restriction and can claim anywhere in the world.
  // PAN_RADIUS: how far from the current location the player can pan for gold.
  //   Both players and members are held to the pan radius, but members have shorter cooldowns.
  // Index = player level (1–5).  Level 0 / unknown defaults to level 1.
  var CLAIM_RADIUS_KM_BY_LEVEL = { 1: 15,  2: 35,  3: 70,  4: 140, 5: 350  };
  var PAN_RADIUS_KM_BY_LEVEL   = { 1: 3,   2: 7,   3: 15,  4: 30,  5: 75   };

  // Plot colours — keep the player-facing plot grid to three states: tan, green, and purple.
  // Additional raw plot states are normalized in plotColorStyle() so the map and legend stay aligned.
  var PLOT_COLORS = {
    unclaimed     : { fill: 'rgba(205,170,100,0.12)',  border: 'rgba(200,160,80,0.55)'  },  // available land — transparent tan
    building      : { fill: 'rgba(255,170,50,0.28)',   border: 'rgba(255,170,50,0.82)'  },  // settlement / building zone — amber
    owned         : { fill: 'rgba(0,255,100,0.42)',    border: 'rgba(0,255,100,0.97)'   },  // player's own land — vivid green
    claimed       : { fill: 'rgba(60,120,255,0.28)',   border: 'rgba(60,120,255,0.82)'  },  // someone else's land — blue
    premium       : { fill: 'rgba(255,215,0,0.28)',    border: 'rgba(255,215,0,0.92)'   },
    hotspot       : { fill: 'rgba(255,100,0,0.28)',    border: 'rgba(255,100,0,0.92)'   },
    historic      : { fill: 'rgba(0,180,255,0.25)',    border: 'rgba(0,180,255,0.82)'   },
    fortified     : { fill: 'rgba(180,100,255,0.32)',  border: 'rgba(180,100,255,0.97)' },
    for_sale      : { fill: 'rgba(180,0,255,0.45)',    border: 'rgba(220,60,255,0.97)'  },  // listed on market — vivid purple
    river         : { fill: 'rgba(0,140,255,0.50)',    border: 'rgba(0,180,255,0.97)'   },  // available river — bold blue
    river_owned   : { fill: 'rgba(0,220,200,0.55)',    border: 'rgba(0,255,220,0.97)'   },  // player-owned river — teal
    river_claimed : { fill: 'rgba(30,110,220,0.42)',   border: 'rgba(40,150,255,0.92)'  },  // other player's river — dark blue
    panning_cd    : { fill: 'rgba(255,180,0,0.28)',    border: 'rgba(255,180,0,0.82)'   },  // on pan cooldown
  };

  /* =========================================================================
   *  STATE
   * ========================================================================= */
  var state = {
    player        : null,
    plots         : {},
    gridLayer     : null,
    playerLayer   : null,   // Leaflet LayerGroup for active-player/NPC markers
    radiusLayer   : null,   // Leaflet LayerGroup for claim/pan radius circles
    trailLayer    : null,   // Leaflet LayerGroup for trail polylines during travel
    droneLayer    : null,   // Leaflet LayerGroup for active drone mission zones
    waterLineLayer: null,   // Leaflet LayerGroup for water pipeline overlays
    activePanel   : null,
    claimMode     : false,
    initialized   : false,
    tools         : {},
    market        : [],
    leaderboard   : [],
    cooldowns     : {},
    panCooldowns  : {},
    prospectCooldowns: {},
    cooldownTimers: [],
    mineralPrices : {},
    wallet        : null,   // connected Solana wallet public key (string)
    okkRate       : null,   // mid-market game-gold per OKK (live, fetched from server)
    okkBuyRate    : null,   // game-gold player pays per OKK when buying (includes spread)
    okkSellRate   : null,   // game-gold player receives per OKK when selling (includes spread)
    okkPriceUSD   : null,   // live Energy USD price from /araya-energy/balance
    walletOKK     : null,   // on-chain OKK balance (number, null = not fetched)
    walletSignature: null,  // hex-encoded sign-message signature (from last connect or deposit)
    walletSignatureMessage: null, // canonical wallet-proof message that matches walletSignature
    currentLocation: null,  // { id, name, lat, lng } — current travel destination
    prospectors   : [],     // cached prospector list from server
    membership    : null,   // { active, type, expiresAt, daysLeft, ... } — membership status
    travelState   : null,   // { destinationId, mode, arrivesAt, travelMinutes, ... } — active journey
    waterLines    : [],     // cached water lines from server
    _playerRefreshTimer: null, // setInterval handle for active-player map refresh
    _travelTimer  : null,   // setInterval handle for travel countdown
    // ── Performance helpers ─────────────────────────────────────────────────
    _plotLoadTimer: null,   // debounce handle for loadPlotsInView on map moves
    _worldPlotsCache: {},   // tileKey → { data, fetchedAt } — 30 s client-side cache
    // ── Panel data caches (avoid re-fetching on every tab open) ─────────────
    _leaderboardTs  : 0,    // epoch ms of last /leaderboard fetch
    _toolsTs        : 0,    // epoch ms of last /tools fetch
    _marketTs       : 0,    // epoch ms of last /market fetch
    _prospectsTs    : 0,    // epoch ms of last /prospectors fetch
    _gemTabCache    : {},   // sub-keyed: rough/workshop/cut/jewelry/specimenMarket/catalog → {data,ts}
    _dronesTs       : 0,    // epoch ms of last /drones fetch
    _dronesData     : null, // cached drones data
    _waterLinesTs   : 0,    // epoch ms of last /water-line/status fetch
    _okkRatesLoading: false,
    _startupLoadRunId: 0,
    _startupLoadPromise: null,
    // ── Map overlay layers ──────────────────────────────────────────────────
    _terrainOverlayLayer: null, // Leaflet LayerGroup for river/building zone visual guides
    _mapLegend          : null, // Leaflet Control for the colour legend
  };

  /* =========================================================================
   *  SUPABASE AUTH CLIENT
   * ========================================================================= */
  var _supabase = null;          // Supabase browser client (set by initSupabase)
  var _supabaseInitPromise = null; // Cached init promise so callers can await it

  // ── Safe localStorage wrapper ──────────────────────────────────────────────
  // Browsers with aggressive tracking prevention (Edge, Safari ITP, Firefox
  // strict mode) throw or return nothing when scripts access localStorage in a
  // cross-origin or third-party context.  _safeLS wraps every localStorage call
  // with a try/catch and silently falls back to an in-memory dictionary so auth
  // tokens and session data stay available for the lifetime of the page even
  // when persistent storage is blocked.
  var _memStore = {};
  var _safeLS = {
    getItem: function (key) {
      try { var v = localStorage.getItem(key); if (v !== null) return v; } catch (_) {}
      return Object.prototype.hasOwnProperty.call(_memStore, key) ? _memStore[key] : null;
    },
    setItem: function (key, val) {
      _memStore[key] = val;
      try { localStorage.setItem(key, val); } catch (_) {}
    },
    removeItem: function (key) {
      delete _memStore[key];
      try { localStorage.removeItem(key); } catch (_) {}
    },
  };

  /**
   * Fetch the public Supabase config from the backend and initialize the
   * Supabase browser client.  Safe to call multiple times (returns the same
   * promise).  Falls back silently so legacy auth still works if Supabase
   * is not configured.
   */
  function initSupabase() {
    if (_supabaseInitPromise) return _supabaseInitPromise;

    // Public Supabase config is available from two sources:
    //   1. window.RUNTIME_CONFIG (loaded by the shared Energy runtime-config.js —
    //      carries the SAME public SUPABASE_URL + SUPABASE_ANON_KEY used across
    //      the Energy economy / forge-hire).
    //   2. The backend GET /auth-config route.
    // We prefer RUNTIME_CONFIG so login keeps working even when the Railway
    // backend is stale or mid-redeploy (the /auth-config route may 404).
    function _cfgFromRuntime() {
      var rc = (typeof window !== 'undefined' && window.RUNTIME_CONFIG) || {};
      var url = rc.SUPABASE_URL || rc.supabaseUrl || '';
      var key = rc.SUPABASE_ANON_KEY || rc.supabaseAnonKey || rc.SUPABASE_KEY || '';
      return (url && key) ? { supabaseUrl: url, supabaseAnonKey: key } : null;
    }

    function _makeClient(cfg) {
      if (_supabase || !cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
      if (!window.supabase || typeof window.supabase.createClient !== 'function') return;
      // Reuse a single shared client to avoid the "Multiple GoTrueClient
      // instances detected" warning when the Energy scripts also create one.
      if (window.__cfgSupabase) { _supabase = window.__cfgSupabase; return; }
      _supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: {
          storageKey: 'cfg-auth-token',
          // Use the safe wrapper so auth tokens survive even when the browser's
          // tracking prevention (Edge, Safari ITP) blocks localStorage access.
          storage: _safeLS,
        },
      });
      window.__cfgSupabase = _supabase;
      // Keep the player's cached access token fresh (Supabase JWTs expire hourly;
      // the stale copy in state.player.token broke server calls after ~1h).
      try {
        _supabase.auth.onAuthStateChange(function (evt, session) {
          if (evt === 'PASSWORD_RECOVERY') {
            _recoveryMode = true;
            setTimeout(function () { try { showLoginModal(); if (global.cfgGame && global.cfgGame._showRecoveryForm) global.cfgGame._showRecoveryForm(); } catch (_) {} }, 300);
            return;
          }
          if (!session || !session.access_token || !state.player) return;
          if (evt !== 'TOKEN_REFRESHED' && evt !== 'SIGNED_IN') return;
          if (!state.player.supabaseOnly && String(state.player.userId || '').indexOf('sb_') !== 0) return;
          state.player.token = session.access_token;
          state.player.supabaseToken = session.access_token;
          try { saveSession(state.player); } catch (_) {}
        });
      } catch (_) {}
    }

    // Try RUNTIME_CONFIG synchronously first (no network needed).
    _makeClient(_cfgFromRuntime());

    _supabaseInitPromise = (_supabase
      ? Promise.resolve()
      : fetch(API + '/auth-config')
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (cfg) { _makeClient(cfg); })
          .catch(function () { /* backend stale/offline — fall through */ })
    ).then(function () {
      // Last-chance fallback in case RUNTIME_CONFIG loaded after first attempt.
      if (!_supabase) _makeClient(_cfgFromRuntime());
      // Don't cache a failed init — allow a later login attempt to retry once
      // RUNTIME_CONFIG / the backend becomes available.
      if (!_supabase) _supabaseInitPromise = null;
      return _supabase;
    });
    return _supabaseInitPromise;
  }

  /* =========================================================================
   *  UTILITIES
   * ========================================================================= */
  function el(id) { return document.getElementById(id); }

  /**
   * Mark the tutorial as completed in localStorage, mirroring the authoritative
   * server-side flag.  Called whenever fresh player data is received from the
   * backend so that clearing localStorage cannot re-enable the tutorial.
   */
  function _syncTutorialDoneToStorage() {
    if (state.player && state.player.tutorialCompleted) {
      try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch (e) {}
    }
  }

  /**
   * Returns true if the given membership object represents an active membership.
   * Lifetime and OKK memberships never expire; timed memberships check the expiresAt date.
   */
  function isMemberActive(membership) {
    if (!membership || !membership.active) return false;
    if (membership.type === 'lifetime') return true;
    if (membership.type === 'okk') return true;
    return !!(membership.expiresAt && new Date(membership.expiresAt).getTime() > Date.now());
  }

  /** Convert lat/lng to CFG-{row}-{col} plot ID (matches backend format). */
  function plotIdToLatLngClient(pid) { var m = /^CFG-(-?\d+)-(-?\d+)$/.exec(String(pid || '')); return m ? { lat: (+m[1] + 0.5) * LAT_STEP, lng: (+m[2] + 0.5) * LNG_STEP } : null; }
  function plotIdFromLatLng(lat, lng) {
    var row = Math.floor(lat / LAT_STEP);
    var col = Math.floor(lng / LNG_STEP);
    return 'CFG-' + row + '-' + col;
  }

  /** Return a normalized plot id from object/string entries. */
  function _plotEntryId(plot) {
    if (plot == null) return '';
    if (typeof plot === 'string' || typeof plot === 'number') return String(plot);
    if (typeof plot === 'object') return String(plot.plotId || plot.id || '');
    return '';
  }

  /**
   * Returns true if a value from state.player.myPlots is a valid, renderable
   * plot entry (supports both modern object entries and legacy string IDs).
   */
  function _isValidPlotEntry(plot) {
    return !!_plotEntryId(plot);
  }

  /** Hydrate legacy/minimal plot entries with live map fields when available. */
  function _hydrateOwnedPlotEntry(plot) {
    var pid = _plotEntryId(plot);
    if (!pid) return null;
    var live = state.plots && state.plots[pid] ? state.plots[pid] : null;
    var hydrated = Object.assign({ plotId: pid }, live || {});
    if (plot && typeof plot === 'object') hydrated = Object.assign(hydrated, plot, { plotId: pid });
    return hydrated;
  }

  /** Return deduped owned-plot entries for the active player. */
  function _ownedPlotEntries(player) {
    if (!player) return [];
    var rawPlots = Array.isArray(player.myPlots) ? player.myPlots : (Array.isArray(player.plots) ? player.plots : []);
    var out = [];
    var seen = {};
    rawPlots.forEach(function (plot) {
      var hydrated = _hydrateOwnedPlotEntry(plot);
      if (!hydrated) return;
      var pid = _plotEntryId(hydrated);
      if (!pid || seen[pid]) return;
      seen[pid] = true;
      out.push(hydrated);
    });
    if (out.length === 0) {
      Object.keys(state.plots || {}).forEach(function (opid) {
        var p = state.plots[opid];
        if (!p) return;
        var ownerId = p.ownerId || p.ownerUserId || p.owner || p.userId;
        if (ownerId == null || String(ownerId) !== String(player.userId)) return;
        if (seen[opid]) return;
        seen[opid] = true;
        out.push(Object.assign({ plotId: opid }, p));
      });
    }
    return out;
  }

  // Set of plot IDs the active player owns, per the local inventory/Supabase
  // mirror. Ownership must be STICKY: Railway '/world-plots' responses don't
  // recognise Supabase-only (sb_) accounts as owners, so when that data is
  // merged over an owned cell it strips the owner fields and the plot reverts
  // to unclaimed tan (the "colours only show after a trade" bug). Consulting
  // this set keeps owned plots coloured regardless of what Railway returns.
  // Cheap cache: rebuilt only when the inventory array identity or length
  // changes, so it is safe to call inside per-plot render loops.
  function _ownedPlotIdSet() {
    var p = state.player;
    if (!p) return {};
    var raw = Array.isArray(p.myPlots) ? p.myPlots : (Array.isArray(p.plots) ? p.plots : []);
    if (state._ownedIdSet && state._ownedIdSetRef === raw && state._ownedIdSetLen === raw.length) {
      return state._ownedIdSet;
    }
    var set = {};
    raw.forEach(function (pl) { var id = _plotEntryId(pl); if (id) set[id] = true; });
    state._ownedIdSet = set; state._ownedIdSetRef = raw; state._ownedIdSetLen = raw.length;
    return set;
  }

  function _ownedPlotsXP(player) {
    if (!player) return 0;
    var plots = _ownedPlotEntries(player);
    if (!plots) return safeNum(player.xp);
    var total = 0;
    var hasTrackedXP = false;
    plots.forEach(function (plot) {
      if (!_isValidPlotEntry(plot)) return;
      var plotXP = safeNum(plot.xpPool);
      if (plot.xpPool !== undefined) hasTrackedXP = true;
      total += plotXP;
    });
    return hasTrackedXP ? Math.max(total, safeNum(player.xp)) : safeNum(player.xp);
  }

  function _addXPToLocalPlot(plotId, earned) {
    if (!state.player || !plotId || !Number.isFinite(earned) || earned <= 0) return;
    var plots = Array.isArray(state.player.myPlots) ? state.player.myPlots : null;
    if (!plots) return;
    plots.forEach(function (plot) {
      if (!_isValidPlotEntry(plot)) return;
      var pid = plot.plotId || plot.id;
      if (String(pid) !== String(plotId)) return;
      plot.xpPool = safeNum(plot.xpPool) + earned;
    });
  }

  /**
   * Show a one-time ⚠️ toast when the server has returned fewer plots than the
   * client previously had cached — most likely caused by a server restart that
   * restored from an older Gist backup.
   * @param {number} prevCount  Plot count before the sync.
   * @param {number} newCount   Plot count returned by the server.
   */
  function _warnIfPlotsDecreased(prevCount, newCount) {
    if (state._plotMissingWarnShown || prevCount <= 0 || newCount >= prevCount) return;
    state._plotMissingWarnShown = true;
    var lost = prevCount - newCount;
    showToast(
      '\u26A0\uFE0F ' + lost + ' plot' + (lost === 1 ? '' : 's') +
      ' could not be found on the server \u2014 they may have been lost in a server restart. ' +
      'Contact support if this is unexpected.',
      'error', 12000
    );
  }

  /** Derive map bounds from a CFG-{row}-{col} plot ID.
   *  Uses regex to correctly handle negative column numbers (Western Hemisphere).
   *  e.g. "CFG-104666--190334" → row=104666, col=-190334
   */
  function plotBoundsFromId(plotId) {
    var row, col;
    var cfgMatch = String(plotId).match(/^CFG-(-?\d+)-(-?\d+)$/);
    if (cfgMatch) {
      row = parseInt(cfgMatch[1], 10);
      col = parseInt(cfgMatch[2], 10);
    } else {
      // Legacy 'plot_{row}_{col}' format
      var legacyParts = String(plotId).split('_');
      row = parseInt(legacyParts[1], 10);
      col = parseInt(legacyParts[2], 10);
    }
    if (isNaN(row) || isNaN(col)) return null;
    var s = row * LAT_STEP;
    var n = s + LAT_STEP;
    var w = col * LNG_STEP;
    var e = w + LNG_STEP;
    return { s: s, n: n, w: w, e: e };
  }

  // Cookie name for the minimal session token backup (survives localStorage clears).
  var SESSION_COOKIE = 'cfg_v2_sess';
  var REMEMBER_DEVICE_KEY = 'cfg_remember_device';

  function shouldRememberDevice() {
    try {
      var v = localStorage.getItem(REMEMBER_DEVICE_KEY);
      if (v === '0' || v === 'false') return false;
    } catch (e) { /* ignore */ }
    return true;
  }

  /** Write a minimal {userId, token} cookie that survives clearing browser history/cache. */
  function _saveSessionCookie(userId, token) {
    try {
      var val = encodeURIComponent(JSON.stringify({ u: userId, t: token }));
      // 30-day expiry; SameSite=Strict keeps it first-party only.
      document.cookie = SESSION_COOKIE + '=' + val
        + '; max-age=' + (30 * 24 * 60 * 60)
        + '; SameSite=Strict; path=/';
    } catch (e) { /* ignore */ }
  }

  /** Read the session cookie; returns {userId, token} or null. */
  function _loadSessionCookie() {
    try {
      var re = new RegExp('(?:^|;\\s*)' + SESSION_COOKIE + '=([^;]*)');
      var match = document.cookie.match(re);
      if (!match) return null;
      var obj = JSON.parse(decodeURIComponent(match[1]));
      if (obj && obj.u && obj.t) return { userId: obj.u, token: obj.t };
    } catch (e) { /* ignore */ }
    return null;
  }

  /** Expire the session cookie immediately. */
  function _clearSessionCookie() {
    try { document.cookie = SESSION_COOKIE + '=; max-age=0; SameSite=Strict; path=/'; }
    catch (e) { /* ignore */ }
  }

  function saveSession(player) {
    // Use _safeLS so sessions are retained in-memory even when the browser's
    // tracking prevention (Edge/Safari ITP) blocks localStorage writes.
    _safeLS.setItem(STORE_KEY, JSON.stringify({
      userId          : player.userId,
      displayName     : player.displayName,
      email           : player.email,
      gold            : player.gold,
      arayaEnergyBalance: player.arayaEnergyBalance,
      xp              : player.xp,
      level           : player.level,
      levelName       : player.levelName,
      tools           : player.tools,
      activeTool      : player.activeTool,
      plotCount       : player.plotCount,
      badges          : player.badges,
      totalMined      : player.totalMined,
      fuelReserve     : player.fuelReserve,
      autoMiningPlots : player.autoMiningPlots,
      storageLevel    : player.storageLevel,
      toolConditions  : player.toolConditions,
      eventLog        : (player.eventLog || []).slice(0, 20),
      myPlots         : player.myPlots,
      token           : player.token,
      supabaseOnly    : player.supabaseOnly || false,
      currentLocation : player.currentLocation,
      prospectors     : player.prospectors,
      membership      : player.membership,
      rareSpecimens   : player.rareSpecimens,
    }));
    // Last-known progress per account — survives sign-out, so a fresh sign-in while
    // the server is slow/unreachable still shows the real level instead of "Lv.1".
    try {
      if (player.userId && (player.level || player.xp)) {
        _safeLS.setItem('tm_last_profile_' + player.userId, JSON.stringify({
          at: Date.now(), level: player.level, levelName: player.levelName, xp: player.xp, gold: player.gold,
          arayaEnergyBalance: player.arayaEnergyBalance, membership: player.membership, tools: player.tools,
          activeTool: player.activeTool, plotCount: player.plotCount, myPlots: player.myPlots, storageLevel: player.storageLevel,
          badges: player.badges, totalMined: player.totalMined,
        }));
      }
    } catch (_) {}
    // Also persist a minimal cookie so the session survives a localStorage clear
    // (e.g. when the user clears browser history but not cookies).
    if (player.userId && player.token) {
      _saveSessionCookie(player.userId, player.token);
    }
  }

  /** Fill in progress fields the sign-in response doesn't carry (level, XP, gold…) from
   *  this account's last-known profile, until the server's /player answer replaces them. */
  function _applyLastProfile(p) {
    if (!p || !p.userId) return p;
    try {
      var last = JSON.parse(_safeLS.getItem('tm_last_profile_' + p.userId) || 'null');
      if (!last) return p;
      Object.keys(last).forEach(function (k) { if (k !== 'at' && (p[k] === undefined || p[k] === null) && last[k] != null) p[k] = last[k]; });
    } catch (_) {}
    return p;
  }

  function loadSession() {
    // _safeLS reads from localStorage first, then falls back to _memStore so
    // sessions saved this page-visit are always available even when tracking
    // prevention blocks persistent storage.
    try {
      var stored = JSON.parse(_safeLS.getItem(STORE_KEY));
      if (stored && stored.userId) {
        if (stored.arayaEnergyBalance === undefined && stored.okkBalance !== undefined) {
          stored.arayaEnergyBalance = safeNum(stored.okkBalance);
        }
        return stored;
      }
    } catch (e) { /* ignore */ }
    // localStorage was cleared — try the cookie fallback.  The cookie only carries
    // userId + token; doVerifyToken will fetch the full player record from the server.
    var cookie = _loadSessionCookie();
    if (cookie) return { userId: cookie.userId, token: cookie.token };
    return null;
  }

  function clearSession() {
    _safeLS.removeItem(STORE_KEY);
    _clearSessionCookie();
  }

  function fmtGold(n) {
    if (n === null || n === undefined) return '0';
    if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
    if (n >= 1000)    return (n / 1000).toFixed(1) + 'k';
    return String(Math.floor(n));
  }

  /** Sanitize a plot/tool ID for safe use in onclick string attributes. */
  function sanitizeId(id) {
    return String(id).replace(/[^a-zA-Z0-9_\-]/g, '');
  }

  /** Ensure a value is a finite number; returns 0 on failure. */
  function safeNum(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }

  function fmtCountdown(ms) {
    if (ms <= 0) return 'Ready';
    var s   = Math.ceil(ms / 1000);
    var m   = Math.floor(s / 60);
    var sec = s % 60;
    return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
  }

  // ── Plot value helpers (mirrors backend _computePlotValue) ─────────────────
  var _PLOT_VALUE_TYPE_BASE    = { free: 300, historic: 1000, hotspot: 3000, premium: 10000 };
  var _PLOT_VALUE_UPGRADE_MULT = [1.0, 1.0, 1.5, 2.5, 4.0]; // index 0 = default/fallback (same as tier 1)
  var _CASH_IN_RATE            = 0.65;   // 65 % of plot value on cash-in
  var _INVESTOR_CLAIM_CAP      = 0.40;   // investors claim at most 40 % of any payout

  // ── System buyback constants (mirrors backend) ──────────────────────────────
  var _SYSTEM_USER_ID              = '__system__';
  var _SYSTEM_BUYBACK_TX_FEE_RATE  = 0.05;   // 5 % fee withheld from payout
  var _SYSTEM_BUYBACK_ENERGY_COST  = 10;     // ARAYA Energy (⚡) required per buyback
  var _SYSTEM_MARKUP_RATE          = 1.20;   // system re-lists at 20 % markup
  var _SYSTEM_RATE_BONUS_MONTHS    = 12;     // months of idle income added to market value
  var _SYSTEM_RATE_BONUS_CAP_MULT  = 3.0;   // rate bonus capped at 3× base value

  // ── Development-stage multiplier (GAME_LOOP_SPEC §2/§4) ─────────────────────
  // A plot's value rises as its mines are EXHAUSTED (developed): sand pit mined
  // out ×1.5, rock mine mined out ×2.5, crystal cavern mined out (fully
  // developed) ×4. Stage is read from the owner's local mine save; the Railway
  // backend's _computePlotValue should adopt these same constants (spec §7).
  var _DEV_STAGE_MULT = { none: 1.0, sand: 1.5, rock: 2.5, crystal: 4.0 };
  var _DEV_IDLE_VALUE_RATE = 0.02; // 2% of lifetime mine earnings accrue as plot value
  var _mineSaveCache = {}; // pid → {t, save}; avoids re-parsing localStorage in map render loops
  function _plotMineSave(plot) {
    try {
      var pid = plot && (plot.plotId || plot.id);
      if (pid == null) return null;
      var hit = _mineSaveCache[pid];
      if (hit && (Date.now() - hit.t) < 5000) return hit.save;
      var uid = (state.player && state.player.userId) || 'guest';
      var save = JSON.parse(localStorage.getItem('cfgMine_' + uid + '_' + pid) || 'null');
      _mineSaveCache[pid] = { t: Date.now(), save: save };
      return save;
    } catch (_) { return null; }
  }
  function _plotDevStage(save) {
    if (!save) return 'none';
    if (save.gemReserve === 0)  return 'crystal'; // fully developed
    if (save.rockReserve === 0) return 'rock';
    if (save.reserve === 0)     return 'sand';
    return 'none';
  }

  /* ── PLOT LIFECYCLE LEDGER (Ryan 2026-07-07) ─────────────────────────────────
   * Every plot keeps its provenance forever: who owned it, what it was bought
   * and sold for, running tally. Claims/buys logged here by the client (RLS:
   * only as yourself); system buybacks + relists are logged SERVER-side inside
   * cfg_sell_plot_to_system. Table: cfg_plot_ledger (migration 20260707000003). */
  function _logPlotEvent(plotId, event, price, meta) {
    try {
      if (!_supabase) return;
      _supabase.auth.getSession().then(function (r) {
        var sess = r && r.data && r.data.session; if (!sess) return;
        _supabase.from('cfg_plot_ledger').insert({
          plot_id: String(plotId), event: event, actor: sess.user.id,
          price: safeNum(price), meta: meta || {}
        }).then(function (res) { if (res.error) console.info('[CFG] plot ledger log skipped: ' + res.error.message); });
      });
    } catch (_) {}
  }
  function _loadPlotHistory(plotId) {
    var host = el('cfg-plot-ledger-' + sanitizeId(plotId));
    if (!host || !_supabase) return;
    _supabase.from('cfg_plot_ledger').select('event,actor,price,meta,created_at')
      .eq('plot_id', String(plotId)).order('created_at', { ascending: true }).limit(50)
      .then(function (res) {
        if (res.error || !res.data || !res.data.length) { host.innerHTML = ''; return; }
        var buys = 0, sells = 0;
        var icons = { claim: '🆓', buy: '💰', system_buyback: '🏦', system_relist: '🏷️', player_sale: '🤝' };
        var rows = res.data.map(function (r) {
          var v = safeNum(r.price);
          if (r.event === 'buy' || r.event === 'claim') buys += v;
          if (r.event === 'system_buyback' || r.event === 'player_sale') sells += v;
          var who = r.actor === '__system__' ? 'System Reserve' : ((state.player && state.player.userId === 'sb_' + r.actor) ? 'You' : ('…' + String(r.actor).slice(-6)));
          if (r.meta && r.meta.from) who += ' <span style="color:#8a9aaa;">from ' + escapeHtml(String(r.meta.from).replace(/^sb_|^npc_/, '')) + '</span>';
          var when = ''; try { when = new Date(r.created_at).toLocaleDateString(); } catch (_) {}
          return '<div style="display:flex;justify-content:space-between;font-size:11px;padding:2px 0;border-bottom:1px solid rgba(255,255,255,0.05);">'
            + '<span>' + (icons[r.event] || '•') + ' ' + String(r.event).replace(/_/g, ' ') + ' — ' + who + ' <span style="color:#5a6a7a;">' + when + '</span></span>'
            + '<span style="color:#ffd86b;">' + fmtGold(v) + '</span></div>';
        }).join('');
        host.innerHTML = '<div style="margin-top:10px;padding:8px 10px;background:rgba(255,215,0,0.04);border:1px solid rgba(255,215,0,0.15);border-radius:8px;">'
          + '<div style="font-weight:700;color:#ffd700;font-size:12px;margin-bottom:4px;">📜 Ownership History</div>' + rows
          + '<div style="display:flex;justify-content:space-between;font-size:11px;margin-top:5px;font-weight:700;">'
          + '<span>Running tally</span><span>' + fmtGold(buys) + ' 💰 in · ' + fmtGold(sells) + ' 💰 out</span></div></div>';
      });
  }

  /** Price actually paid for a plot (recorded at claim/buy), or null if unknown. */
  function _plotPricePaid(plot) {
    if (plot && plot.pricePaid != null && isFinite(Number(plot.pricePaid))) return safeNum(plot.pricePaid);
    if (state.player && Array.isArray(state.player.myPlots)) {
      var pid = plot && (plot.plotId || plot.id);
      for (var i = 0; i < state.player.myPlots.length; i++) {
        var mp = state.player.myPlots[i];
        if (mp && String(mp.plotId || mp.id || mp) === String(pid) && mp.pricePaid != null) return safeNum(mp.pricePaid);
      }
    }
    return null;
  }

  /** Compute the intrinsic gold value of a plot object. */
  function computePlotValue(plot) {
    // The SERVER value is the one source of truth (plots.js valuation: land at claim price ±
    // mineral score, development at 90% resale, the 3D camp capped by proven work, net idle
    // income, minerals left). Use it whenever we have it — for our own plots it comes with
    // /player, for others with /world-plots.
    if (plot && plot.plotValue != null && isFinite(Number(plot.plotValue))) return Math.round(Number(plot.plotValue));
    if (plot && plot.valuation && isFinite(Number(plot.valuation.total))) return Math.round(Number(plot.valuation.total));
    if (state.player && Array.isArray(state.player.myPlots)) {
      var _pid = String(plot && (plot.plotId || plot.id));
      for (var _i = 0; _i < state.player.myPlots.length; _i++) {
        var _mp = state.player.myPlots[_i];
        if (_mp && String(_mp.plotId || _mp.id) === _pid && _mp.plotValue != null) return Math.round(Number(_mp.plotValue));
      }
    }
    var invest   = (plot.totalInvested || 0) * 0.3;
    var prod     = (plot.goldMined     || 0) * 0.05;
    // Development stage (mine progression) multiplies the land's worth, and
    // lifetime idle/mine earnings accrue into value (2%) — holding a worked,
    // worker-staffed plot compounds (spec §4: the retention engine).
    var save     = _plotMineSave(plot);
    var devMul   = _DEV_STAGE_MULT[_plotDevStage(save)] || 1.0;
    var devEarn  = save ? (safeNum(save.earnedTotal) * _DEV_IDLE_VALUE_RATE) : 0;
    // ── VALUE = WHAT YOU PAID × development stage + idle earnings (Ryan
    // 2026-07-07): when the purchase price is known, it IS the base — value
    // moves in honest percentages from cost, driven by development and idle
    // mining. The old type-base formula (floor 300×mults) minted value out of
    // thin air; it now applies only to plots with no recorded purchase price.
    var paid = _plotPricePaid(plot);
    if (paid != null) {
      return Math.max(1, Math.round(paid * devMul + invest + prod + devEarn));
    }
    var base     = _PLOT_VALUE_TYPE_BASE[plot.type] || 300;
    var scoreMul = 0.5 + (plot.mineralScore || 50) / 100;
    var upgIdx   = Math.min(4, Math.max(0, plot.upgradeTier || 1));
    var upgMul   = _PLOT_VALUE_UPGRADE_MULT[upgIdx];
    var val      = base * scoreMul * upgMul * devMul + invest + prod + devEarn;
    if (plot.isRiver) val *= 1.5;
    return Math.round(val);
  }

  /**
   * Compute the system market value for a buyback quote (mirrors backend).
   * @param {object} plot           - plot data object
   * @param {number} mineRatePerMin - mine earnings rate (gold/min) from mine save
   * @returns {number}              - estimated market value in gold
   */
  function computeSystemMarketValue(plot, mineRatePerMin) {
    var baseValue   = computePlotValue(plot);
    var safeRate    = Math.max(0, Math.min(safeNum(mineRatePerMin) || 0, 1000));
    var rateBonus   = Math.round(safeRate * 60 * 24 * 30 * _SYSTEM_RATE_BONUS_MONTHS);
    var bonusCap    = Math.round(baseValue * _SYSTEM_RATE_BONUS_CAP_MULT);
    var formula     = baseValue + Math.min(rateBonus, bonusCap);
    // ── ANTI-MINT grounding (mirrors cfg_sell_plot_to_system, 2026-07-07) ──
    // Sale value anchors to what was PAID: undeveloped plots return ≤90% of the
    // purchase price (selling early takes a cut — spec §5); developed plots can
    // reach pricePaid + a development bonus capped at 2× pricePaid.
    var paidRaw = plot.pricePaid;
    if (paidRaw == null && state.player && Array.isArray(state.player.myPlots)) {
      for (var i = 0; i < state.player.myPlots.length; i++) {
        var mp = state.player.myPlots[i];
        if (mp && String(mp.plotId || mp.id || mp) === String(plot.plotId || plot.id)) { paidRaw = mp.pricePaid; break; }
      }
    }
    var paid      = Math.max(1, paidRaw != null ? safeNum(paidRaw) : 250);
    var developed = safeNum(plot.goldMined) > 0 || safeRate > 0;
    if (!developed) return Math.max(1, Math.round(paid * 0.90));
    var devBonus  = Math.min(Math.min(rateBonus, bonusCap) + safeNum(plot.goldMined) * 0.05, Math.round(paid * 2));
    return Math.max(1, Math.min(formula, Math.round(paid + devBonus)));
  }

  /**
   * Returns how a cash-in payout will be distributed between owner and investors.
   * { cashInTotal, ownerPayout, investorFraction, investorPayouts[] }
   */
  function computeCashInDistribution(plot) {
    var plotValue    = computePlotValue(plot);
    var cashInTotal  = Math.round(plotValue * _CASH_IN_RATE);
    var investors    = plot.investors || {};
    var totalInvest  = plot.totalInvested || 0;
    if (totalInvest === 0 || Object.keys(investors).length === 0) {
      return { plotValue: plotValue, cashInTotal: cashInTotal, ownerPayout: cashInTotal, investorFraction: 0, investorPayouts: [] };
    }
    var rawFrac      = totalInvest / Math.max(plotValue, 1);
    var invFrac      = Math.min(rawFrac, _INVESTOR_CLAIM_CAP);
    var invPool      = Math.round(cashInTotal * invFrac);
    var ownerPayout  = cashInTotal - invPool;
    var payouts      = Object.entries(investors).map(function (kv) {
      return { userId: kv[0], invested: kv[1], payout: Math.round(invPool * (kv[1] / totalInvest)), sharePercent: parseFloat((kv[1] / totalInvest * 100).toFixed(1)) };
    });
    return { plotValue: plotValue, cashInTotal: cashInTotal, ownerPayout: ownerPayout, investorFraction: parseFloat((invFrac * 100).toFixed(1)), investorPayouts: payouts };
  }

  function fmtUsd(v) {
    var n = safeNum(v);
    if (!n) return '$0.00';
    if (Math.abs(n) < 0.01) return '$' + n.toPrecision(2);   // e.g. 1 Energy = $0.0001
    return '$' + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function _mineHealthFromSave(save) {
    var parts = [], cond = save && save.cond || {};
    if (save && save.drill) parts.push(cond.drill || 100);
    if (save && save.oilRig) parts.push(cond.rig || 100);
    if (save && save.sluice) parts.push(cond.sluice || 100);
    if (!parts.length) return 100;
    return parts.reduce(function (sum, part) { return sum + part; }, 0) / parts.length;
  }

  /** A camp's idle Energy per minute — the same formula and limits the server pays by (game-api camp.js formulaPerMin):
   *  crew tier ≤5 (+25% of base per tier), miner/jeweler skill ≤10, ≤40 workers, ≤10 paid jewelers, oil rig ≤3,
   *  ground taper, machine condition, wages, ≤4 Energy/min, × Energy market × global upgrades. */
  function _mineRatePerMin(save) {
    if (!save) return 0;
    var cl = function (v, a, b) { return Math.max(a, Math.min(b, safeNum(v))); };
    var jobs = save.workerJobs || {}, skills = save.workerSkill || {};
    var workers = cl(save.workers, 0, 40);
    var mineWorkers = jobs.mine != null ? cl(jobs.mine, 0, 40) : workers;
    var jewelerWorkers = cl(jobs.jeweler, 0, 10);
    var crewF = 1 + 0.25 * (cl(save.workerTier || 1, 1, 5) - 1);
    var sluiceRate = (save.sluice && safeNum(save.fuel) > 0) ? 0.8 : 0;
    var ore = mineWorkers * 0.15 * crewF * (1 + 0.15 * (cl(skills.mine || 1, 1, 10) - 1)) + sluiceRate;
    var infra = jewelerWorkers * 0.05 * (1 + 0.2 * (cl(skills.jeweler || 1, 1, 10) - 1)) + Math.min(3, safeNum(save.oilRig)) * 0.25;
    var left = safeNum(save.reserve) + safeNum(save.rockReserve) + safeNum(save.gemReserve), init = safeNum(save.reserveInitTotal);
    var taper = init > 0 ? (left <= 0 ? 0 : 0.2 + 0.8 * Math.min(1, left / init)) : 1;
    var condF = Math.min(1, _mineHealthFromSave(save) / 100);
    var mm = Math.max(0.1, Math.min(1.5, safeNum((state.economy || {}).rewardMult) || 1));
    var rig = Math.min(3, safeNum(save.oilRig)) * 0.25, crewR = (ore - sluiceRate) * taper + (infra - rig), mach = (sluiceRate * taper + rig) * condF;   // condition only hits machines
    var base = Math.min(4, Math.max(0, crewR + mach - workers * 0.05)) * mm * _globalUpgradeMult();
    // (Ryan 2026-10-15) the server pays the HIGHER of this formula and the camp's measured live rate (its idle profile,
    // capped), plus the drills while they have fuel — show the same number it pays, not a different one
    var prof = save.idleProfile && safeNum(save.idleProfile.mins) >= 3 ? save.idleProfile : null;
    if (prof) base = Math.max(base, Math.min(6.4, Math.max(0, safeNum(prof.base))));
    if (prof && safeNum(prof.drill) > 0 && save.drill && safeNum(save.fuel) > 0) base += Math.min(4, safeNum(prof.drill));
    return base;
  }

  /** Client-side global upgrade multiplier (mirrors server _globalUpgradeMultiplier). */
  function _globalUpgradeMult() {
    var owned = (state.player && Array.isArray(state.player.globalUpgrades))
      ? state.player.globalUpgrades : [];
    var BOOSTS = {
      processing_mill:          0.25,
      steam_conveyor:           0.60,
      hydraulic_system:         1.20,
      aerial_tramway:           2.00,
      industrial_refinery:      3.50,
      automated_mining_complex: 5.00,
    };
    var boost = 0;
    owned.forEach(function (id) { boost += (BOOSTS[id] || 0); });
    return 1 + boost;
  }


  function _applyIdleCarry(save, elapsedSeconds) {
    if (!save || elapsedSeconds <= 0) return 0;
    var total = Math.max(0, safeNum(save.idleCarry) + _mineRatePerMin(save) * (elapsedSeconds / 60));
    var gained = Math.floor(total);
    save.idleCarry = total - gained;
    return gained;
  }

  /* Idle forecast for a 3D camp. Realistic, not theoretical:
   *   • the camp only accrues while you're there or up to 8 h after you leave, so a day counts
   *     ~8 idle hours (one visit a day), not 24;
   *   • the server pays camp Energy within your daily payout allowance (economy regulator);
   *   • the sand-pit reserve runs out — the forecast stops when it does;
   *   • Energy → gold at the live conversion rate (goldPerTm, ≥ 10 gold per Energy less the fee),
   *     USD at the live Energy price. */
  var IDLE_HOURS_PER_DAY = 24;   // camps keep earning up to 24 h while you're away (server-side idle collection)
  function _idleValueModel(save) {
    if (!save) return null;
    var ratePerMin = _mineRatePerMin(save);
    var econ = state.economy || {};
    // (Ryan 2026-10-15) You are paid ONE daily share for ALL your camps and auto-mining together — not a full
    // allowance per camp. This camp's paid part is its slice of your share, in proportion to what it produces.
    var producedDaily = ratePerMin * 60 * IDLE_HOURS_PER_DAY;
    var E = state._earnEst, share = E && E.share ? safeNum(E.share.perDay) : 0, dailyCap = share || safeNum(econ.mineUserDailyCap) || 0;
    if (!E) { try { _loadEarnEstimate(); } catch (_) {} }
    var allProduced = E && safeNum(E.producedPerDay) > 0 ? safeNum(E.producedPerDay) : (function () { try { return safeNum(_townTotals().rate) * 60 * IDLE_HOURS_PER_DAY; } catch (_) { return producedDaily; } })();
    allProduced = Math.max(allProduced, producedDaily);
    var energyDaily = dailyCap > 0 && allProduced > dailyCap ? producedDaily * (dailyCap / allProduced) : producedDaily;
    // Workers move on to the rock mine (and members' crystal cavern) when the sand pit is dug out,
    // and drills / oil rigs keep pumping, so the camp rate doesn't stop with the pit reserve.
    var energy7d = energyDaily * 7;
    var energy30d = energyDaily * 30;
    var energyYear = energyDaily * 365;
    var goldPerEnergy = safeNum(econ.goldPerTm) || 10;
    goldPerEnergy = goldPerEnergy * (1 - (safeNum(econ.convertFeeBp) || 500) / 10000);
    var arayaUsd = window.TMUsd ? window.TMUsd.price() : (safeNum(econ.priceUsd) || safeNum(state.okkPriceUSD));
    return {
      capped: energyDaily < producedDaily - 0.5, dailyCap: dailyCap, producedDaily: producedDaily, sharePct: allProduced > 0 ? Math.round(producedDaily / allProduced * 1000) / 10 : 100,
      ratePerMin: ratePerMin,
      energyDaily: energyDaily,
      energy7d: energy7d,
      energy30d: energy30d,
      energyYear: energyYear,
      goldPerEnergy: goldPerEnergy,
      baseGoldYear: Math.round(energyYear * goldPerEnergy),
      usd30d: energy30d * arayaUsd,
      usdYear: energyYear * arayaUsd,
      arayaUsd: arayaUsd,
    };
  }

  function _refreshOkkRatesIfNeeded() {
    if (!state.player || !state.player.userId) return;
    if (state._okkRatesLoading) return;
    if (state.okkSellRate != null && state.okkPriceUSD != null) return;
    if (Date.now() - (state._okkRatesAt || 0) < 300000) return;   // (2026-10-16) at most once per 5 min — it used to loop when a rate stayed empty
    state._okkRatesAt = Date.now(); state._okkRatesLoading = true;
    sbArayaBalance().catch(function () { return apiGet('/araya-energy/balance?userId=' + encodeURIComponent(state.player.userId)); }).then(function (data) {
      if (data.buyGoldPerArayaEnergy  != null) state.okkBuyRate  = data.buyGoldPerArayaEnergy;
      if (data.sellGoldPerArayaEnergy != null) state.okkSellRate = data.sellGoldPerArayaEnergy;
      if (data.goldPerArayaEnergy     != null) state.okkRate     = data.goldPerArayaEnergy;
      var _chg = (data.sellGoldPerArayaEnergy != null) || (data.arayaEnergyPriceUSD != null);
      if (data.arayaEnergyPriceUSD    != null) state.okkPriceUSD = data.arayaEnergyPriceUSD;
      // re-draw in place (no close/open animation), and only when a rate actually arrived
      if (_chg && state.activePanel === 'mine') { try { refreshOpenPanel(); } catch (e) {} }
      state._okkRatesLoading = false;
    }).catch(function () {
      /* non-critical */
      state._okkRatesLoading = false;
    });
  }

  function _ensureStartupLoadOverlay() {
    var overlay = el('cfg-startup-load-overlay');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'cfg-startup-load-overlay';
    // A small, non-blocking "loading" pill under the HUD — players can use the map
    // while their data syncs. The step log is only shown with ?debug=1.
    var _dbg = /[?&]debug=1/.test(location.search);
    overlay.style.cssText = 'display:none;position:fixed;left:50%;top:calc(62px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:1150;pointer-events:none;'
      + 'align-items:center;justify-content:center;';
    overlay.innerHTML =
      '<div style="display:flex;flex-direction:column;align-items:stretch;background:rgba(10,15,26,.94);border:1px solid rgba(255,216,107,.35);border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.45);' + (_dbg ? 'border-radius:12px;max-width:92vw;pointer-events:auto;' : '') + '">'
      + '<div style="padding:7px 14px;display:flex;align-items:center;gap:8px;color:#ffd86b;font:700 12px/1 system-ui,sans-serif;white-space:nowrap;">'
      + '<span class="cfg-spinner" style="width:12px;height:12px;"></span><span id="cfg-startup-load-title">Loading your miner data…</span>'
      + '</div>'
      + '<div id="cfg-startup-load-log" style="' + (_dbg ? '' : 'display:none;') + 'padding:8px 12px;max-height:calc(var(--cfg-vh,1vh) * 40);overflow:auto;font:11px/1.4 ui-monospace,Menlo,monospace;color:#b9c7d6;white-space:pre-wrap;"></div>'
      + '</div>';
    document.body.appendChild(overlay);
    return overlay;
  }

  function _logStartupLoad(runId, message, level) {
    var line = '[CFG][startup-load #' + runId + '] ' + message;
    if (level === 'warn') console.warn(line);
    else if (level === 'error') console.error(line);
    else console.log(line);
    var logEl = el('cfg-startup-load-log');
    if (!logEl) return;
    var row = document.createElement('div');
    row.textContent = line;
    row.style.color = level === 'error' ? '#ff7f7f' : (level === 'warn' ? '#f6cd7a' : '#b9c7d6');
    logEl.appendChild(row);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function _refreshArayaEnergyFromBackend(onLog) {
    if (!state.player || !state.player.userId) return Promise.resolve(false);
    return sbArayaBalance().catch(function () { return apiGet('/araya-energy/balance?userId=' + encodeURIComponent(state.player.userId)); }).then(function (data) {
      if (data.arayaEnergyBalance != null) state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
      if (data.buyGoldPerArayaEnergy  != null) state.okkBuyRate  = data.buyGoldPerArayaEnergy;
      if (data.sellGoldPerArayaEnergy != null) state.okkSellRate = data.sellGoldPerArayaEnergy;
      if (data.goldPerArayaEnergy     != null) state.okkRate     = data.goldPerArayaEnergy;
      if (data.arayaEnergyPriceUSD    != null) state.okkPriceUSD = data.arayaEnergyPriceUSD;
      saveSession(state.player);
      updateHUD();
      if (onLog) onLog('✅ Energy balance loaded: ' + fmtGold(state.player.arayaEnergyBalance || 0) + ' Energy');
      return true;
    }).catch(function (err) {
      if (onLog) onLog('⚠️ Energy balance fetch failed: ' + ((err && err.message) || 'request error'), 'warn');
      return false;
    });
  }

  /** Public economy parameters (live Energy price, conversion fee, daily payout allowance). */
  function loadEconomy() {
    return apiGet('/economy/public').then(function (e) {
      if (!e || e.ok === false) return null;
      state.economy = e;
      if (e.priceUsd) state.okkPriceUSD = Number(e.priceUsd);
      return e;
    }).catch(function () { return null; });
  }
  setInterval(function () { if (state.player) loadEconomy(); }, 10 * 60 * 1000);

  function runStartupDataLoad(source, options) {
    options = options || {};
    loadEconomy();
    // Bring every plot's camp save up to date from the cloud (whatever device played last)
    try { if (global.TMCloud) global.TMCloud.pull().then(function (r) { if (r && r.applied) { _mineSaveCache = {}; var mp = el('cfg-mine-panel'); if (mp && mp.classList.contains('open')) refreshOpenPanel(); } return global.TMCloud.push(); }).then(function () { return _dailyCheckin(); }); else _dailyCheckin(); } catch (_) {}
    setTimeout(_applyPendingReferral, 4000);
    if (!state.player || !state.player.userId) return Promise.resolve(false);
    if (state._startupLoadPromise) return state._startupLoadPromise;
    var overlay = _ensureStartupLoadOverlay();
    var titleEl = el('cfg-startup-load-title');
    var logEl = el('cfg-startup-load-log');
    var runId = ++state._startupLoadRunId;
    if (logEl) logEl.innerHTML = '';
    if (titleEl) titleEl.textContent = 'Loading your miner data…';
    if (overlay && options.showOverlay !== false) overlay.style.display = 'flex';
    _logStartupLoad(runId, '▶️ Start (' + source + ')');
    // Supabase is the authoritative store. Restore owned plots, per-plot mine
    // saves and gold from the Supabase mirror FIRST so the UI is fully populated
    // on login regardless of whether Railway is reachable. The Railway calls
    // afterwards are best-effort refreshes that must never block or gate the
    // Supabase-sourced data (each is caught so a Railway outage can't stall load).
    state._startupLoadPromise = Promise.resolve()
      .then(function () {
        try {
          sbLoadState();
          _logStartupLoad(runId, '✅ Supabase mirror restore triggered');
        } catch (e) {
          _logStartupLoad(runId, '⚠️ Supabase mirror restore failed: ' + (e && e.message ? e.message : e), 'warn');
        }
      })
      .then(function () {
        try {
          loadPlotsInView();
          _logStartupLoad(runId, '✅ Plot load triggered for current viewport');
        } catch (e) {
          _logStartupLoad(runId, '⚠️ Plot load trigger failed: ' + (e && e.message ? e.message : e), 'warn');
        }
      })
      .then(function () {
        return syncPlayer({
          source: source + ':syncPlayer',
          onLog: function (msg, level) { _logStartupLoad(runId, msg, level); }
        }).catch(function () { /* Railway best-effort — Supabase already populated the UI */ });
      })
      .then(function () {
        return _refreshArayaEnergyFromBackend(function (msg, level) { _logStartupLoad(runId, msg, level); });
      })
      .then(function () {
        try {
          loadActivePlayers();
          _logStartupLoad(runId, '✅ Active players/NPC load triggered');
        } catch (e) {
          _logStartupLoad(runId, '⚠️ Active player load trigger failed: ' + (e && e.message ? e.message : e), 'warn');
        }
      })
      .then(function () {
        try {
          fetchMembershipStatus();
          _logStartupLoad(runId, '✅ Membership refresh triggered');
        } catch (e) {
          _logStartupLoad(runId, '⚠️ Membership refresh trigger failed: ' + (e && e.message ? e.message : e), 'warn');
        }
      })
      .then(function () {
        _logStartupLoad(runId, '🏁 Startup data load finished');
        // Apply any energy earned in a cave-experience.html session (rock/crystal mine)
        // that wrote cfgCaveReturn to localStorage before navigating back here.
        try { _applyCaveReturn(); } catch (e) { _logStartupLoad(runId, '⚠️ Cave return apply failed: ' + (e && e.message || e), 'warn'); }
      })
      .finally(function () {
        state._startupLoadPromise = null;
        if (overlay && options.showOverlay !== false) {
          setTimeout(function () { overlay.style.display = 'none'; }, 900);
        }
      });
    return state._startupLoadPromise;
  }


  function showToast(msg, type, durationMs) {
    // Server messages written before the TerraMine launch may still say
    // "ARAYA Energy" / "ENERGY" — always show the current coin name.
    if (typeof msg === 'string') msg = msg.replace(/ARAYA\s*(?:\u26A1\uFE0F?\s*)?[Ee]nergy(?:\s+[Cc]oin)?/g, 'Energy').replace(/\u26A1\uFE0F?\s*ENERGY\b/g, 'Energy').replace(/\bENERGY\b/g, 'Energy').replace(/\bARAYA\b/g, 'Energy');
    if (type === 'error') { try { if (global.TMActivity) global.TMActivity.err(msg); } catch (_) {} }   // admin Player Insight: errors players run into
    var t = el('cfg-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'cfg-toast';
      t.style.cssText = [
        'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);',
        'padding:10px 22px;border-radius:20px;font-size:14px;font-weight:700;',
        'z-index:9000;transition:opacity 0.4s;pointer-events:none;opacity:0;',
        'max-width:90vw;text-align:center;',
      ].join('');
      document.body.appendChild(t);
    }
    // Support multi-line messages by splitting on \n and creating <div> elements
    t.innerHTML = '';
    var lines = String(msg).split('\n');
    for (var i = 0; i < lines.length; i++) {
      var d = document.createElement('div');
      d.textContent = lines[i];
      if (i > 0) d.style.cssText = 'font-size:12px;font-weight:400;margin-top:3px;opacity:0.9;';
      t.appendChild(d);
    }
    t.style.background = type === 'error' ? 'rgba(200,30,30,0.95)' : 'rgba(30,180,80,0.95)';
    t.style.color = '#fff';
    t.style.opacity = '1';
    clearTimeout(t._timer);
    var dur = durationMs || 2800;
    t._timer = setTimeout(function () { t.style.opacity = '0'; }, dur);
  }

  /* =========================================================================
   *  API HELPERS
   * ========================================================================= */
  function apiToken() {
    return state.player && state.player.token;
  }

  /* =========================================================================
   *  ANTI-FRAUD — device fingerprinting & automation detection
   * ========================================================================= */

  /**
   * Generate a lightweight browser/device fingerprint.
   * Combines screen, timezone, language, hardware, canvas, and WebGL signals
   * into a stable opaque token.  Intentionally kept client-side and cheap —
   * server-side logic performs the abuse detection.
   * @returns {string}  e.g. "fp_1a2b3c4d"
   */
  function generateDeviceFingerprint() {
    var signals = [];
    // Screen geometry + colour depth
    try { signals.push('s:' + screen.width + 'x' + screen.height + 'x' + screen.colorDepth); } catch(e) {}
    // Timezone offset (minutes west of UTC)
    try { signals.push('tz:' + new Date().getTimezoneOffset()); } catch(e) {}
    // Primary language
    try { signals.push('l:' + (navigator.language || navigator.userLanguage || '')); } catch(e) {}
    // OS/platform
    try { signals.push('p:' + (navigator.platform || '')); } catch(e) {}
    // CPU cores
    try { signals.push('hw:' + (navigator.hardwareConcurrency || 0)); } catch(e) {}
    // RAM in GB (rounded)
    try { signals.push('m:' + (navigator.deviceMemory || 0)); } catch(e) {}
    // Touchscreen
    try { signals.push('t:' + ('ontouchstart' in window ? 1 : 0)); } catch(e) {}
    // User-agent prefix (first 60 chars is enough to differentiate browsers/OS)
    try { signals.push('u:' + (navigator.userAgent || '').slice(0, 60)); } catch(e) {}
    // Canvas fingerprint
    try {
      var c = document.createElement('canvas');
      c.width = 200; c.height = 50;
      var ctx = c.getContext('2d');
      ctx.textBaseline = 'top';
      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#f6931f';
      ctx.fillRect(100, 1, 62, 20);
      ctx.fillStyle = '#005b99';
      ctx.fillText('ClarkForkGold\u2122', 2, 15);
      ctx.fillStyle = 'rgba(100,200,0,0.7)';
      ctx.fillText('ClarkForkGold\u2122', 4, 17);
      // Take last 40 chars of the data-URL as entropy
      signals.push('c:' + c.toDataURL().slice(-40));
    } catch(e) { signals.push('c:err'); }
    // WebGL renderer string
    try {
      var gl = document.createElement('canvas').getContext('webgl') ||
               document.createElement('canvas').getContext('experimental-webgl');
      if (gl) {
        var dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) signals.push('g:' + (gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').slice(0, 40));
      }
    } catch(e) {}
    // Combine and produce a djb2-style 32-bit hash, expressed as hex
    var str = signals.join('|');
    var h = 5381;
    for (var i = 0; i < str.length; i++) {
      h = ((h << 5) + h + str.charCodeAt(i)) >>> 0; // keep unsigned 32-bit
    }
    return 'fp_' + ('00000000' + h.toString(16)).slice(-8);
  }

  /**
   * Collect automation / bot detection signals.
   * Returns an object; truthy fields indicate potential automation.
   * The server adds a trust-score penalty when multiple signals fire together.
   * @returns {Object}
   */
  function detectAutomationSignals() {
    var sigs = {};
    // WebDriver (Selenium / Puppeteer CDP)
    try { if (navigator.webdriver) sigs.webdriver = true; } catch(e) {}
    // Phantom JS
    try { if (window.callPhantom || window._phantom) sigs.phantom = true; } catch(e) {}
    // Chrome headless indicator
    try {
      if (navigator.userAgent && navigator.userAgent.indexOf('HeadlessChrome') !== -1) {
        sigs.headless = true;
      }
    } catch(e) {}
    // Missing plugins array (common in headless environments)
    try {
      if (navigator.plugins && navigator.plugins.length === 0 &&
          navigator.userAgent && navigator.userAgent.indexOf('Chrome') !== -1) {
        sigs.noPlugins = true;
      }
    } catch(e) {}
    // Broken notification API (some bots)
    try {
      if (window.Notification && window.Notification.permission === 'denied' &&
          navigator.userAgent && navigator.userAgent.indexOf('Headless') !== -1) {
        sigs.notificationDenied = true;
      }
    } catch(e) {}
    // Zero or suspiciously low hardware concurrency (emulators / VMs)
    try {
      if (navigator.hardwareConcurrency !== undefined && navigator.hardwareConcurrency <= 1) {
        sigs.lowCPU = true;
      }
    } catch(e) {}
    return sigs;
  }

  /** Cached fingerprint — computed once per page-load */
  var _cachedFingerprint = null;
  function getDeviceFingerprint() {
    if (!_cachedFingerprint) _cachedFingerprint = generateDeviceFingerprint();
    return _cachedFingerprint;
  }

  /* =========================================================================
   *  ANTI-FRAUD — GPS location reporting
   * ========================================================================= */

  var _lastReportedLocation = null; // { lat, lng, timestamp }

  /**
   * Optionally called after the browser Geolocation API resolves.
   * Sends the coordinate to the backend for server-side spoof detection
   * without blocking any game action.
   */
  function reportGPSLocation(lat, lng) {
    var p = state.player;
    if (!p || !p.userId || !p.token || p.supabaseOnly) return;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    _lastReportedLocation = { lat: lat, lng: lng, timestamp: Date.now() };
    // Fire-and-forget — never let this fail silently block gameplay
    apiPost('/anti-fraud/report-location', {
      userId : p.userId,
      token  : p.token,
      lat    : lat,
      lng    : lng,
    }).catch(function (err) {
      // Silently ignore — GPS reporting is best-effort and must not affect gameplay
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[anti-fraud] GPS report failed (non-critical):', err && err.message);
      }
    });
  }

  /**
   * Request the device's GPS position (if the browser supports it and the
   * user grants permission) and report it to the server once.
   * Called once after login/registration to establish a location baseline.
   */
  function tryReportGPSOnce() {
    if (!navigator.geolocation) return;
    try {
      navigator.geolocation.getCurrentPosition(
        function(pos) { reportGPSLocation(pos.coords.latitude, pos.coords.longitude); },
        function()     { /* permission denied or unavailable — silently skip */ },
        { timeout: 8000, maximumAge: 60000 }
      );
    } catch(e) { /* geolocation not available */ }
  }

  /** Save the current map centre as the player's last-known location. */
  function persistLastKnownMapPosition(mode) {
    var p = state.player;
    var map = global.cfgMap;
    if (!p || !p.userId || !map || typeof map.getCenter !== 'function') return;
    if (p.supabaseOnly) return;
    var token = p.sessionToken || p.token;
    if (!token) return;
    var center = map.getCenter();
    if (!center || !Number.isFinite(center.lat) || !Number.isFinite(center.lng)) return;
    var payload = {
      userId: p.userId,
      token : token,
      lat   : center.lat,
      lng   : center.lng,
    };
    p.lastKnownLocation = { lat: center.lat, lng: center.lng, timestamp: new Date().toISOString() };
    if (mode === 'unload') {
      // keepalive fetch (unlike sendBeacon) can carry the auth headers the API requires.
      try { fetch(API + '/anti-fraud/report-location', { method: 'POST', keepalive: true, headers: _apiHeaders(true), body: JSON.stringify(payload) }); return; } catch (e) {}
    }
    apiPost('/anti-fraud/report-location', payload).catch(function () {});
  }

  function _handleNetworkError(err) {
    // Detect a network-level failure (server unreachable / Railway cold-start).
    // fetch() itself rejects with TypeError in that case.
    if (err && err.name === 'AbortError') {
      throw new Error('The request took too long. Please try again.');
    }
    if (err instanceof TypeError) {
      throw new Error('Cannot reach the game server. It may be starting up — please try again in a moment.');
    }
    throw err;
  }

  // Returns true when the error originated from a network-level failure
  // (i.e. the server was unreachable), as opposed to an HTTP 4xx/5xx response.
  function _isNetworkError(err) {
    var msg = (err && err.message) || '';
    return msg.indexOf('starting up') !== -1
      || msg.indexOf('Cannot reach') !== -1
      || msg.indexOf('took too long') !== -1;
  }

  function _fetchWithTimeout(url, options, timeoutMs) {
    var opts = options ? Object.assign({}, options) : {};
    if (typeof AbortController === 'undefined') {
      if (!_warnedNoAbortController && typeof console !== 'undefined' && console.warn) {
        console.warn('[clark-fork-game] AbortController unavailable - API requests will not use timeout fallback.');
        _warnedNoAbortController = true;
      }
      return fetch(url, opts);
    }
    var controller = new AbortController();
    var externalSignal = opts.signal;
    var externalAbortHandler = null;
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else if (typeof externalSignal.addEventListener === 'function') {
        externalAbortHandler = function () { controller.abort(); };
        externalSignal.addEventListener('abort', externalAbortHandler);
      }
    }
    opts.signal = controller.signal;
    var timer = setTimeout(function () {
      controller.abort();
    }, timeoutMs || API_REQUEST_TIMEOUT_MS);
    return fetch(url, opts).finally(function () {
      clearTimeout(timer);
      if (externalSignal && externalAbortHandler && typeof externalSignal.removeEventListener === 'function') {
        externalSignal.removeEventListener('abort', externalAbortHandler);
      }
    });
  }

  /* Cold-start resilience: Railway's first request after idle can take
   * 8-25s. One automatic retry with a longer timeout turns a false
   * "Server is offline" into a short wait. */
  // Circuit breaker: once a Railway call fails at the network level we stop
  // hammering it for a cooldown window and fail fast, so callers fall straight
  // through to Supabase instead of stalling on a retry loop. Supabase calls use
  // _fetchWithTimeout directly and are never gated by this.
  var _railwayCooldownUntil = 0;
  function _fetchResilient(url, options, timeoutMs) {
    var isApi = (typeof API === 'string') && url.indexOf(API) === 0;
    if (isApi && Date.now() < _railwayCooldownUntil) {
      return Promise.reject(new Error('Cannot reach the game server. It may be starting up — please try again in a moment.'));
    }
    return _fetchWithTimeout(url, options, timeoutMs || (isApi ? 9000 : 20000)).catch(function (err) {
      if (!_isNetworkError(err)) throw err;
      if (isApi) {
        // Fail fast into Supabase and back off from Railway for 60s.
        _railwayCooldownUntil = Date.now() + 60000;
        throw err;
      }
      return new Promise(function (res) { setTimeout(res, 2500); }).then(function () {
        return _fetchWithTimeout(url, options, 30000);
      });
    });
  }

  // ── Trace layer ────────────────────────────────────────────────────────────
  // Logs every click + every API action/response so the full path to any failure
  // is visible and copy-pasteable in the console. All lines are prefixed
  // [CFG][...]. ON by default; turn off with localStorage.setItem('cfgTrace','0').
  var TRACE = (function () { try { return localStorage.getItem('cfgTrace') !== '0'; } catch (_) { return true; } })();
  function _safeBody(b) {
    if (!b || typeof b !== 'object') return b;
    var o = {}; for (var k in b) { o[k] = /pass|token|secret|signature|message|apikey/i.test(k) ? '‹redacted›' : b[k]; }
    return o;
  }
  function _trace(cat, msg, data) {
    if (!TRACE) return;
    try {
      if (data !== undefined) console.log('%c[CFG][' + cat + ']', 'color:#b070ff;font-weight:600', msg, data);
      else console.log('%c[CFG][' + cat + ']', 'color:#b070ff;font-weight:600', msg);
    } catch (_) {}
  }
  function _installClickTracer() {
    if (_installClickTracer._done || typeof document === 'undefined') return;
    _installClickTracer._done = true;
    document.addEventListener('click', function (e) {
      if (!TRACE) return;
      var el = e.target;
      for (var i = 0; i < 6 && el && el !== document.body; i++) {
        var oc = el.getAttribute && el.getAttribute('onclick');
        if (el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'INPUT' || oc || (el.getAttribute && el.getAttribute('role') === 'button')) break;
        el = el.parentElement;
      }
      el = el || e.target; if (!el || !el.tagName) return;
      var txt = (el.textContent || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 48);
      _trace('click', (el.id ? '#' + el.id + ' ' : '') + '<' + el.tagName.toLowerCase() + '> "' + txt + '"');
    }, true); // capture phase so inline onclick handlers are logged too
    _trace('trace', 'click + API tracing ON — disable with localStorage.cfgTrace="0"');
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _installClickTracer);
    else _installClickTracer();
  }

  function _apiHeaders(json) {
    var headers = json ? { 'Content-Type': 'application/json' } : {};
    if (API_KEY) headers['apikey'] = API_KEY;
    var tok = apiToken();
    if (tok) headers['Authorization'] = 'Bearer ' + tok;
    try { if (window.TMSession && window.TMSession.deviceId) headers['x-tm-device'] = window.TMSession.deviceId; } catch (_) {}
    return headers;
  }
  /** On "session expired", refresh the Supabase session once and retry. */
  // The sign-in really expired (refresh failed too): say so once and put the player straight on the sign-in screen.
  var _expiredShown = false;
  function _sessionExpired() {
    if (_expiredShown) return; _expiredShown = true;
    try { if (window.TMGuide && window.TMGuide.stop) window.TMGuide.stop(); } catch (_) {}
    var d = document.createElement('div'); d.id = 'cfg-sess-expired';
    d.style.cssText = 'position:fixed;inset:0;z-index:101000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.75);padding:16px;';
    d.innerHTML = '<div style="max-width:340px;background:#14120e;border:1px solid rgba(255,215,0,.45);border-radius:14px;padding:18px;color:#f3e6c4;font-family:system-ui;text-align:center"><div style="font-size:30px">🔒</div><div style="font-size:16px;font-weight:800;color:#ffd86b;margin:6px 0">Your session expired</div><div style="font-size:13px">Your game is saved. Please sign in again to keep playing.</div><button class="cfg-btn green" style="margin-top:12px;padding:10px 20px" id="cfg-sess-expired-btn">Sign in again</button></div>';
    document.body.appendChild(d);
    el('cfg-sess-expired-btn').onclick = function () {
      try { _supabase && _supabase.auth.signOut({ scope: 'local' }); } catch (_) {}
      try { Object.keys(localStorage).forEach(function (k) { if (/^sb-.*-auth-token$/.test(k)) localStorage.removeItem(k); }); } catch (_) {}
      try { clearSession && clearSession(); } catch (_) {}
      location.reload();
    };
  }
  function _withAuthRetry(doFetch) {
    return doFetch().then(function (r) {
      if (r.status === 401 && state.player) {
        // retry once after refreshing; if it still fails the session is gone → sign-in screen
        var finalCheck = function (r2) { if (r2 && r2.status === 401) { r2.clone().json().then(function (j) { if (!(j && j.authRequired)) return;
              // only show "session expired" when the sign-in is really gone — a single rejected call (race with a token refresh,
              // a background request) must not log the player out
              state._auth401 = (state._auth401 || 0) + 1;
              var still = function () { if (state._auth401 >= 3) _sessionExpired(); };
              if (_supabase && _supabase.auth && _supabase.auth.getSession) _supabase.auth.getSession().then(function (gs) { var ss = gs && gs.data && gs.data.session; if (!ss || !ss.access_token) { _sessionExpired(); return; }
                // (2026-10-20) an expired access token with a refresh token still on the device is NOT a lost sign-in — a busy
                // server or a dropped connection can make one refresh fail; try again before ever showing "session expired"
                if (ss.expires_at && ss.expires_at * 1000 < Date.now()) { setTimeout(function () { _supabase.auth.refreshSession().then(function (rr) { var s2 = rr && rr.data && rr.data.session; if (s2 && s2.access_token) { state._auth401 = 0; state.player.token = s2.access_token; state.player.supabaseToken = s2.access_token; try { saveSession(state.player); } catch (_) {} } else if (rr && rr.error && /invalid|not found|revoked|expired/i.test(rr.error.message || '')) _sessionExpired(); else still(); }).catch(still); }, 4000); return; }
                still(); }).catch(still); else still();
            }).catch(function () {}); } else if (r2 && r2.ok) state._auth401 = 0; return r2; };
        if (!_supabase || !/^sb_/.test(String(state.player.userId || ''))) return finalCheck(r);
        return _supabase.auth.refreshSession().then(function (res) {
          var s = res && res.data && res.data.session;
          if (!s || !s.access_token) return finalCheck(r);
          state.player.token = s.access_token; state.player.supabaseToken = s.access_token;
          try { saveSession(state.player); } catch (_) {}
          return doFetch().then(finalCheck);
        }).catch(function () { return finalCheck(r); });
      }
      if (r.status === 409) { try { r.clone().json().then(function (j) { if (j && j.sessionMoved && window.TMSession) window.TMSession.kicked(); }).catch(function () {}); } catch (_) {} }
      if (r.status !== 401 || !_supabase || !state.player || !/^sb_/.test(String(state.player.userId || ''))) return r;
      return _supabase.auth.refreshSession().then(function (res) {
        var s = res && res.data && res.data.session;
        if (!s || !s.access_token) return r;
        state.player.token = s.access_token; state.player.supabaseToken = s.access_token;
        try { saveSession(state.player); } catch (_) {}
        return doFetch();
      }).catch(function () { return r; });
    });
  }

  /* ── Offline resilience (tm-offline.js) ────────────────────────────────────
     A failure counts as "server unavailable" when the request never got an answer
     (network error / timeout) or the server said it couldn't reach its database
     (502/503/504). Reads then fall back to last-known data; writes go to the outbox
     with an idempotency key and are replayed when the server recovers. */
  var OFF = function () { return window.TMOffline || null; };
  function _isUnavailable(e) {
    if (!e) return false;
    if (e._status >= 502 && e._status <= 504) return true;
    if (e.name === 'AbortError' || e instanceof TypeError) return true;
    var m = String(e.message || '');
    return /took too long|Cannot reach the game server|timed out|Failed to fetch|NetworkError|Load failed|Could not save your progress/i.test(m);
  }
  // raw POST with a given idempotency key (used by apiPost and the outbox replay)
  function _postRaw(path, body, idem) {
    return _withAuthRetry(function () {
      var h = _apiHeaders(true); if (idem) h['x-tm-idem'] = idem;
      return _fetchResilient(API + path, { method: 'POST', headers: h, body: JSON.stringify(body) });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { _trace('api✗', 'POST ' + path + ' → ' + r.status, j); throw Object.assign(new Error(j.error || j.message || 'Request failed'), j, { _status: r.status }); }
        _trace('api✓', 'POST ' + path + ' → ' + r.status);
        if (OFF()) OFF().ok();
        return j;
      });
    });
  }
  // After you change something, skip the shared 20-s public caches (browser + server) for a minute,
  // so the map, market and listings show your change straight away.
  var _freshUntil = 0;
  function _fresh(path) {
    if (Date.now() > _freshUntil || !/^\/(world-plots|market|leaderboard|active-players)/.test(path)) return path;
    return path + (path.indexOf('?') >= 0 ? '&' : '?') + '_f=' + Date.now().toString(36);
  }
  /* (2026-10-16) Live UI after every click: when a player's own action (a tap in the last 20 s) changes something on the
   * server, drop the short panel caches, re-draw the open panel straight away from the updated local state, then pull the
   * player record and re-draw once more — so condition bars, investments, balances, lists etc. update without a page refresh. */
  var _lastTap = 0, _lastTapEl = null, _afterT1 = null, _afterT2 = null;
  try { document.addEventListener('pointerdown', function (e) { _lastTap = Date.now(); _lastTapEl = e.target; }, true); document.addEventListener('keydown', function () { _lastTap = Date.now(); }, true); } catch (_) {}
  var _QUIET_POST = /^\/(heartbeat|presence|active|mark-active|sync|store|log|logs|error|errors|client-error|device|anti-fraud|telemetry|track|ping|verify-token|login|register|travel\/quote|social\/chat|chat|notifications\/seen|tutorial|home-base\/report|membership\/offer-dismiss|geodes\/notice-seen|camp\/report|camp\/settle|mine-save)/;
  var _redrawQuietUntil = 0, _tapUsed = 0;
  function _postFromTap() { var n = Date.now(); return n - _lastTap < 2500 && n > _redrawQuietUntil; }
  function _afterAction(path, fromTap) {
    if (!state.player || !fromTap || _QUIET_POST.test(path)) return;
    if (_tapUsed === _lastTap) return; _tapUsed = _lastTap;   // one redraw cycle per tap — background calls never trigger it
    if (document.body.classList.contains('cfg-mine3d-open') || global.__tmFactoryOpen) return;   // the 3D camp keeps its own live numbers
    state._gemTabCache = {}; state._dronesTs = 0; state._prospectsTs = 0; state._marketTs = 0; state._leaderboardTs = 0; state._waterLinesTs = 0; state._worldPlotsCache = {};
    // Cards that re-draw themselves after their own buttons (quick-invest share card, Develop, Golden Ticket…) keep the
    // player exactly where they are: only the top bar and the player record refresh — the panel around them is left alone.
    var t = _lastTapEl, selfDraws = !!(t && t.closest && t.closest('[id^="cfg-qi-"],.tmi,.tmd,.tmgv,[data-self-refresh]'));
    clearTimeout(_afterT1); clearTimeout(_afterT2);
    _afterT1 = setTimeout(function () { try { updateHUD(); if (!selfDraws) refreshOpenPanel(); } catch (_) {} }, 120);
    _afterT2 = setTimeout(function () { syncPlayer().then(function (ok) { if (ok && !selfDraws) { try { refreshOpenPanel(); } catch (_) {} } }); }, 1500);
  }
  function apiPost(path, body) {
    _freshUntil = Date.now() + 60000;
    _trace('api→', 'POST ' + path, _safeBody(body));
    var off = OFF(), idem = off ? off.newIdem() : null;
    var _ft = _postFromTap();
    return _postRaw(path, body, idem).then(function (j) { _afterAction(path, _ft); return j; }).catch(function (e) {
      _trace('api✗', 'POST ' + path, (e && e.message) || e);
      if (off && _isUnavailable(e)) {
        off.fail();
        if (off.canQueue(path)) {
          off.enqueue(path, body, idem);
          throw Object.assign(new Error('📶 The server is busy — your action is saved on this device and will be sent automatically as soon as the connection recovers.'), { queued: true, _offline: true });
        }
      }
      return _handleNetworkError(e);
    });
  }

  function apiGet(path) {
    path = _fresh(path);
    _trace('api→', 'GET ' + path);
    var off = OFF();
    // Circuit breaker: while the server is known to be down, answer from saved data straight away
    // instead of making every screen wait 10 s for a timeout (and piling more load on a struggling DB).
    // tm-offline.js keeps probing in the background and closes the circuit as soon as it answers.
    if (off && off.isDegraded && off.isDegraded() && !/^\/(status|version)/.test(path)) {
      return off.fallback(path).then(function (d) {
        if (d) { _trace('offline', 'GET ' + path + ' served from ' + d._source + ' (server down)'); return d; }
        throw Object.assign(new Error('📶 The game server is unavailable right now — showing saved data where possible.'), { _offline: true, _status: 503 });
      });
    }
    return _withAuthRetry(function () {
      return _fetchResilient(API + path, { headers: _apiHeaders(false) });
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) { _trace('api✗', 'GET ' + path + ' → ' + r.status, j); throw Object.assign(new Error(j.error || j.message || 'Request failed'), j, { _status: r.status }); }
        _trace('api✓', 'GET ' + path + ' → ' + r.status);
        if (off) { off.ok(); off.cachePut('GET ' + path, j); }
        return j;
      });
    }).catch(function (e) {
      _trace('api✗', 'GET ' + path, (e && e.message) || e);
      if (off && _isUnavailable(e)) {
        off.fail();
        return off.fallback(path).then(function (d) { if (d) { _trace('offline', 'GET ' + path + ' served from ' + d._source); return d; } return _handleNetworkError(e); });
      }
      return _handleNetworkError(e);
    });
  }
  // Outbox replay + health probe hooks for tm-offline.js
  (function wireOffline() {
    var off = OFF(); if (!off) { setTimeout(wireOffline, 500); return; }
    off.setSender(function (path, body, idem) {
      return _postRaw(path, body, idem).catch(function (e) { if (_isUnavailable(e)) e._offline = true; throw e; });
    });
    off.setProber(function () { return _fetchWithTimeout(API + '/status', { headers: _apiHeaders(false) }, 8000).then(function (r) { if (!r.ok) throw new Error('status ' + r.status); return r; }); });
  })();

  function apiDelete(path, body) {
    return _withAuthRetry(function () {
      return _fetchWithTimeout(API + path, {
        method  : 'DELETE',
        headers : _apiHeaders(true),
        body    : JSON.stringify(body),
      });
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw Object.assign(new Error(j.error || j.message || 'Request failed'), j);
        return j;
      });
    }).catch(_handleNetworkError);
  }

  /* =========================================================================
   *  XP / LEVEL HELPERS
   * ========================================================================= */

  /**
   * Apply XP result from a server response onto state.player and
   * show a level-up toast if the player advanced to a new level.
   * xpData may be either:
   *   - a top-level-flat response (has .totalXP, .level, .levelName)  [mine/pan]
   *   - a nested .xp object      (has .totalXP, .level, .levelName)  [claim]
   */
  function applyXPResult(xpData, plotId) {
    if (!xpData || !state.player) return;
    var prevLevel = state.player.level || 1;
    var earned = 0;
    if (xpData.totalXP  !== undefined) state.player.xp        = safeNum(xpData.totalXP);
    if (xpData.level    !== undefined) state.player.level      = xpData.level || state.player.level;
    if (xpData.levelName !== undefined) state.player.levelName = xpData.levelName || state.player.levelName;
    if (xpData.earned !== undefined) earned = safeNum(xpData.earned);
    else if (xpData.xpEarned !== undefined) earned = safeNum(xpData.xpEarned);
    if (plotId && earned > 0) _addXPToLocalPlot(plotId, earned);
    if ((state.player.level || 1) > prevLevel) {
      showToast('\u2B50 Level Up! Now Lv.' + state.player.level + ' \u2014 ' + (state.player.levelName || ''), 'success', 4000);
    }
  }

  /* =========================================================================
   *  AUTH
   * ========================================================================= */
  /**
   * Sign in via Supabase auth with automatic retry for transient gateway/timeout
   * failures. A Supabase project that is waking up from a pause often returns
   * 502/503/504 on /auth/v1/token — or worse, the request HANGS with no response.
   * We race each attempt against a client-side timeout and retry a few times with
   * backoff, surfacing a clear "waking up" message, so a resume window no longer
   * looks like a hard login failure. Non-transient errors (bad credentials) throw
   * immediately.
   */
  function _supabaseSignInWithRetry(email, password) {
    // Allow up to 6 attempts with increasing back-off (5 s, 10 s, 15 s, 20 s, 25 s =
    // ~75 s total) so a paused free-tier Supabase project has enough time to fully
    // wake up before we give up and show the user an error.
    var maxAttempts = 6, attempt = 0;
    function isTransient(err) {
      if (!err) return false;
      var status = err.status || err.statusCode || 0;
      if (status === 502 || status === 503 || status === 504 || status === 522) return true;
      var m = String((err && err.message) || err || '').toLowerCase();
      return /gateway timeout|timed out|timeout|upstream|temporarily unavailable|service unavailable|failed to fetch|networkerror|502|503|504|522/.test(m);
    }
    function attemptOnce() {
      attempt++;
      var timed = new Promise(function (_, reject) {
        setTimeout(function () { var e = new Error('Auth request timed out'); e.status = 504; reject(e); }, 20000);
      });
      return Promise.race([_supabase.auth.signInWithPassword({ email: email, password: password }), timed])
        .then(function (result) { if (result && result.error) throw result.error; return result; })
        .catch(function (err) {
          if (isTransient(err) && attempt < maxAttempts) {
            var waitMs = 5000 * attempt;   // 5 s, 10 s, 15 s, 20 s, 25 s
            try { showToast('⏳ Auth server waking up — retrying in ' + Math.round(waitMs / 1000) + 's… (' + attempt + '/' + (maxAttempts - 1) + ')', 'info', waitMs + 800); } catch (_) {}
            return new Promise(function (resolve) { setTimeout(resolve, waitMs); }).then(attemptOnce);
          }
          throw err;
        });
    }
    return attemptOnce();
  }

  function doLogin(email, password) {
    var loginPromise;
    if (_supabase) {
      // ── Supabase auth path (with transient-failure retry) ───────────────
      loginPromise = _supabaseSignInWithRetry(email, password)
        .catch(function (err) {
          var status = (err && (err.status || err.statusCode)) || 0;
          var m = String((err && err.message) || err || '').toLowerCase();
          if (status === 502 || status === 503 || status === 504 || status === 522 || /gateway|timed out|timeout|upstream|unavailable|failed to fetch/.test(m)) {
            throw new Error('Sign-in is temporarily unavailable — the auth server looks like it’s waking up. Wait ~1 minute and try again.');
          }
          // Legacy accounts (created on the game server before Supabase Auth)
          // aren't in Supabase — try the game server's own /login once.
          if (/invalid login credentials|invalid_grant|email not confirmed/.test(m)) {
            if (/email not confirmed/.test(m)) {
              throw new Error('Please confirm your email first — check your inbox for the TerraMine confirmation link, then sign in.');
            }
            return apiPost('/login', {
              email: email, password: password,
              deviceFingerprint: getDeviceFingerprint(), rememberDevice: shouldRememberDevice(),
            }).then(function (legacy) { return { legacy: legacy }; })
              .catch(function () { throw new Error('Wrong email or password. New here? Tap “Create Account”.'); });
          }
          throw new Error((err && err.message) || 'Sign-in failed.');
        })
        .then(function (result) {
          if (result && result.legacy) return result.legacy;
          var session     = result.data.session;
          var accessToken = session.access_token;
          var u = session.user || {};
          var meta = u.user_metadata || {};
          // Supabase is the authoritative session. Build it directly — no blocking
          // Railway /login round-trips (that route 401/503s on the hub deploy and
          // only ever produced this same fallback). Owned plots, gold, ARAYA Energy (⚡)
          // and per-plot mine saves are restored from the Supabase mirror by
          // sbLoadState() at the start of the data load.
          return {
            player: {
              userId       : 'sb_' + (u.id || ''),
              displayName  : meta.display_name || meta.name || (u.email ? u.email.split('@')[0] : 'Miner'),
              email        : u.email || email,
              supabaseOnly : true,
            },
            token: accessToken,
          };
        });
    } else {
      // ── Legacy email/password path ──────────────────────────────────────
      loginPromise = apiPost('/login', {
        email             : email,
        password          : password,
        deviceFingerprint : getDeviceFingerprint(),
        rememberDevice    : shouldRememberDevice(),
      });
    }
    return loginPromise.then(function (data) {
      state.player = data.player || data;
      _applyLastProfile(state.player);
      if (data.token) state.player.token = data.token;
      if (data.token && (!state.player.supabaseToken || state.player.supabaseOnly)) state.player.supabaseToken = data.token;
      if (data.comebackBonus) {
        showToast('Welcome back! Bonus: +' + (data.comebackBonus.gold || 0) + ' gold, +' + (data.comebackBonus.xp || 0) + ' XP!', 'success');
      }
      // Sync server-side tutorial status to localStorage so clearing storage
      // cannot trick the game into re-showing the tutorial on next login.
      _syncTutorialDoneToStorage();
      saveSession(state.player);
      hideLoginModal();
      initGame();
      tryReportGPSOnce();
    });
  }

  // Email vetting (same rules as the server): valid shape, real-looking domain, no throwaway inboxes, typo help.
  var _DISP = ['mailinator.com','guerrillamail.com','10minutemail.com','tempmail.com','temp-mail.org','yopmail.com','trashmail.com','getnada.com','dispostable.com','sharklasers.com','maildrop.cc','throwawaymail.com','fakeinbox.com','emailondeck.com','tempr.email','moakt.com','mailnesia.com','tempail.com','burnermail.io','discard.email','mytemp.email','mailpoof.com','inboxkitten.com','emailfake.com'];
  var _TYPOS = { 'gmial.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gnail.com': 'gmail.com', 'hotmial.com': 'hotmail.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'outlok.com': 'outlook.com', 'icloud.co': 'icloud.com' };
  function vetEmail(email) {
    var e = String(email || '').trim().toLowerCase();
    if (e.length > 254 || !/^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(e) || /\.\./.test(e)) return 'Please enter a valid email address.';
    var dom = e.split('@')[1];
    if (_TYPOS[dom]) return 'Did you mean @' + _TYPOS[dom] + '?';
    if (_DISP.indexOf(dom) >= 0 || /(^|\.)(temp|trash|throwaway|fake|spam)[a-z-]*mail/.test(dom)) return 'Please use a permanent email address — throwaway inboxes can\'t be used.';
    return null;
  }
  function doRegister(displayName, email, password) {
    var _bad = vetEmail(email); if (_bad) return Promise.reject(new Error(_bad));
    // Supabase Auth is the account system for TerraFormer.Online: create the
    // account there so "Sign In" (which uses Supabase) works on every device.
    return initSupabase().then(function (sb) {
      if (!sb) return _doRegisterLegacy(displayName, email, password);
      // the invite code travels with the account (user metadata) and in the confirmation link, so the
      // referral sticks even when the email is confirmed on another device or browser
      var _ref = null; try { _ref = localStorage.getItem('tm_ref'); } catch (_) {}
      _ref = _ref && /^[A-Za-z0-9_-]{2,32}$/.test(_ref) ? _ref : null;
      var _meta = { display_name: displayName }; if (_ref) _meta.ref = _ref;
      return sb.auth.signUp({
        email: email, password: password,
        options: {
          data: _meta,
          emailRedirectTo: (global.location && global.location.origin ? global.location.origin : 'https://terraformer.online') + '/' + (_ref ? '?ref=' + encodeURIComponent(_ref) : '')
        }
      }).then(function (res) {
        if (res && res.error) {
          var m = String(res.error.message || '');
          if (/already registered|already been registered|user already exists/i.test(m)) {
            throw new Error('That email already has an account — use Sign In (or Forgot Password).');
          }
          throw new Error(m || 'Could not create account.');
        }
        var session = res && res.data && res.data.session;
        if (!session) {
          // Email confirmation is enabled on the Supabase project.
          var info = new Error('Account created! Check your email to confirm it, then come back and Sign In.');
          info.isInfo = true;
          throw info;
        }
        return doLogin(email, password).then(function () {
          try { localStorage.removeItem(TUTORIAL_KEY); } catch (e) { /* private browsing */ }
          maybeShowTutorial(true);
        });
      });
    });
  }

  function _doRegisterLegacy(displayName, email, password) {
    return apiPost('/register', {
      displayName        : displayName,
      email              : email,
      password           : password,
      deviceFingerprint  : getDeviceFingerprint(),
      automationSignals  : detectAutomationSignals(),
      rememberDevice     : shouldRememberDevice(),
    }).then(function (data) {
      state.player = data.player || data;
      if (data.token) state.player.token = data.token;
      saveSession(state.player);
      hideLoginModal();
      initGame();
      tryReportGPSOnce();
      // New player — always show tutorial (clear any stale flag first)
      try { localStorage.removeItem(TUTORIAL_KEY); } catch (e) { /* localStorage may be unavailable in private browsing */ }
      maybeShowTutorial(true);
    });
  }

  function doLogout() {
    // Save everything to the cloud BEFORE signing out, so the next device continues from here.
    if (!doLogout._flushed && window.TMCloud && state.player) {
      doLogout._flushed = true; showToast('\u2601\uFE0F Saving your game…', 'info', 3000);
      try { window.dispatchEvent(new CustomEvent('tm-save-now')); } catch (_) {}
      try { if (window.CFGMine3D && window.CFGMine3D.persist) window.CFGMine3D.persist(); } catch (_) {}
      try { saveSession(state.player); sbSaveState(); } catch (_) {}
      Promise.race([window.TMCloud.flush(), new Promise(function (r) { setTimeout(r, 5000); })]).then(function () { doLogout(); doLogout._flushed = false; });
      return;
    }
    persistLastKnownMapPosition('logout');
    try { if (window.TMSession) window.TMSession.release(); } catch (_) {}
    if (_supabase) {
      // Sign out of Supabase silently; local cleanup happens regardless.
      _supabase.auth.signOut().catch(function () {});
    }
    clearSession();
    state.player = null;
    state.initialized = false;
    showLoginModal();
  }

  function doChangePassword(oldPassword, newPassword) {
    var p = state.player;
    if (!p || !p.userId || !p.token) return Promise.reject(new Error('Not logged in'));
    if (/^sb_/.test(String(p.userId)) && _supabase) {
      // Re-check the current password, then update it in Supabase Auth.
      return _supabase.auth.signInWithPassword({ email: p.email, password: oldPassword }).then(function (r) {
        if (r && r.error) throw new Error('Current password is incorrect.');
        return _supabase.auth.updateUser({ password: newPassword });
      }).then(function (r) {
        if (r && r.error) throw new Error(r.error.message || 'Could not change password.');
        return { ok: true };
      });
    }
    return apiPost('/change-password', {
      userId: p.userId,
      token: p.token,
      oldPassword: oldPassword,
      newPassword: newPassword,
    }).then(function (data) {
      // Update the stored token (server regenerated it)
      if (data.token) {
        p.token = data.token;
        saveSession(p);
      }
    });
  }

  function doChangeDisplayName(newDisplayName) {
    var p = state.player;
    if (!p || !p.userId || !p.token) return Promise.reject(new Error('Not logged in'));
    return apiPost('/change-display-name', {
      userId: p.userId,
      token: p.token,
      displayName: newDisplayName,
    }).then(function (data) {
      if (data.player) {
        state.player = data.player;
      } else {
        p.displayName = newDisplayName;
      }
      if (data.token && state.player) state.player.token = data.token;
      saveSession(state.player || p);
    });
  }

  function doEmergencyReset(resetToken, newPassword) {
    return apiPost('/admin-emergency-reset', {
      resetToken: resetToken,
      newPassword: newPassword,
    }).then(function (data) {
      // Log in with the new credentials immediately
      state.player = data.player || data;
      if (data.token) state.player.token = data.token;
      saveSession(state.player);
      hideLoginModal();
      initGame();
    });
  }

  function doForgotPassword(email) {
    // Supabase Auth sends the reset email; the link returns here and fires
    // PASSWORD_RECOVERY, which opens the "choose a new password" form.
    return initSupabase().then(function (sb) {
      if (!sb) throw new Error('Sign-in service unavailable — try again shortly.');
      var redirectTo = (global.location && global.location.origin ? global.location.origin : 'https://terramine.online') + '/';
      return sb.auth.resetPasswordForEmail(email, { redirectTo: redirectTo }).then(function (res) {
        if (res && res.error) throw new Error(res.error.message || 'Could not send the reset email.');
        return { codeSent: true };
      });
    });
  }

  /** Called after the player opens the reset link and chooses a new password. */
  function doSetNewPassword(newPassword) {
    return initSupabase().then(function (sb) {
      if (!sb) throw new Error('Sign-in service unavailable — try again shortly.');
      return sb.auth.updateUser({ password: newPassword }).then(function (res) {
        if (res && res.error) throw new Error(res.error.message || 'Could not update your password.');
        return sb.auth.getSession();
      }).then(function (r) {
        var session = r && r.data && r.data.session;
        if (!session) throw new Error('Password updated — please sign in.');
        var u = session.user || {}, meta = u.user_metadata || {};
        state.player = {
          userId: 'sb_' + (u.id || ''), displayName: meta.display_name || meta.name || (u.email ? u.email.split('@')[0] : 'Miner'),
          email: u.email || '', supabaseOnly: true, token: session.access_token, supabaseToken: session.access_token,
        };
        saveSession(state.player);
        _recoveryMode = false;
        hideLoginModal();
        initGame();
        showToast('\u2705 Password updated — welcome back!', 'success');
      });
    });
  }
  var _recoveryMode = false;

  function doRequestManualReset(email) {
    return apiPost('/request-manual-reset', { email: email });
  }

  function doResetPasswordWithCode(email, code, newPassword) {
    return apiPost('/reset-password-with-code', {
      email: email,
      code: code,
      newPassword: newPassword,
      deviceFingerprint: getDeviceFingerprint(),
      rememberDevice: shouldRememberDevice(),
    }).then(function (data) {
      // Auto-login after successful reset
      state.player = data.player || data;
      if (data.token) state.player.token = data.token;
      saveSession(state.player);
      hideLoginModal();
      initGame();
    });
  }

  function doLoginWithCode(email, code) {
    return apiPost('/reset-password-with-code', {
      email: email,
      code: code,
      loginOnly: true,
      deviceFingerprint: getDeviceFingerprint(),
      rememberDevice: shouldRememberDevice(),
    }).then(function (data) {
      state.player = data.player || data;
      if (data.token) state.player.token = data.token;
      saveSession(state.player);
      hideLoginModal();
      initGame();
    });
  }

  // Wallet sign-in via the shared Supabase edge functions:
  //   wallet-nonce -> sign the message -> wallet-verify -> Supabase session
  //   -> backend /login (same path as email login). Replaces the retired
  //   Railway /login-wallet route.
  function _fnPost(path, body) {
    var rc = global.RUNTIME_CONFIG || {};
    var url = (rc.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/' + path;
    return _fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': rc.SUPABASE_ANON_KEY || '', 'Authorization': 'Bearer ' + (rc.SUPABASE_ANON_KEY || '') },
      body: JSON.stringify(body),
    }, 20000).then(function (r) { return r.json(); });
  }
  // ── ARAYA Energy (⚡) via Supabase edge functions (authoritative; replaces the
  //    stale Railway /api/clark-fork-game/araya-energy/* routes that 404 on the
  //    hub deploy). All three forward the signed-in user's JWT so the edge
  //    functions can key on auth.uid(). ──
  function _sbAuthed(path, opts) {
    var rc = global.RUNTIME_CONFIG || {};
    var base = (rc.SUPABASE_URL || '').replace(/\/$/, '');
    if (!base) return Promise.reject(new Error('Supabase not configured'));
    opts = opts || {};
    var sessP = _supabase ? _supabase.auth.getSession() : Promise.resolve(null);
    return sessP.then(function (r) {
      var tok = (r && r.data && r.data.session && r.data.session.access_token) || _supabaseSessionTokenFromState() || rc.SUPABASE_ANON_KEY || '';
      var headers = { 'apikey': rc.SUPABASE_ANON_KEY || '', 'Authorization': 'Bearer ' + tok };
      if (opts.body) headers['Content-Type'] = 'application/json';
      return _fetchWithTimeout(base + '/functions/v1/' + path, {
        method: opts.method || 'GET', headers: headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      }, 20000);
    }).then(function (resp) {
      return resp.json().then(function (j) {
        if (!resp.ok || (j && j.ok === false)) throw Object.assign(new Error((j && j.error) || 'Request failed'), j || {});
        return j;
      });
    });
  }
  // In-game ⚡/gold (+ optional live on-chain Energy balance for a connected wallet).
  function sbArayaBalance(walletOpt) {
    return _sbAuthed('araya-balance' + (walletOpt ? ('?wallet=' + encodeURIComponent(walletOpt)) : ''), {});
  }
  // Verify a Phantom→vault Energy transfer on-chain and credit ⚡ 1:1.
  function sbArayaDeposit(txSignature, walletAddr) {
    return _sbAuthed('araya-deposit', { method: 'POST', body: { txSignature: txSignature, wallet: walletAddr || '' } });
  }
  // Convert between in-game gold and ⚡. direction: 'gold_to_energy' | 'energy_to_gold'.
  function sbArayaConvert(direction, amount) {
    return _sbAuthed('araya-convert', { method: 'POST', body: { direction: direction, amount: amount } });
  }
  function doLoginWithWallet(walletAddress) {
    if (!walletAddress) return Promise.reject(new Error('Connect your wallet first.'));
    if (!walletProvider || typeof walletProvider.signMessage !== 'function') {
      return Promise.reject(new Error('Open the game inside the Phantom or Solflare app to sign in with your wallet.'));
    }
    var nonce, email, tokenHash, supabaseAccessToken = '';
    return _fnPost('wallet-nonce', { wallet: walletAddress }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'Could not start wallet sign-in.');
      nonce = r.nonce;
      return walletProvider.signMessage(new TextEncoder().encode(r.message), 'utf8');
    }).then(function (sig) {
      var bytes = sig && sig.signature ? sig.signature : sig;
      var sigB58 = (window.bs58 && window.bs58.encode) ? window.bs58.encode(bytes) : _bs58.encode(bytes);
      return _fnPost('wallet-verify', { wallet: walletAddress, nonce: nonce, signature: sigB58 });
    }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'Wallet verification failed.');
      email = r.email; tokenHash = r.token_hash;
      return initSupabase();
    }).then(function () {
      if (!_supabase) throw new Error('Auth service unavailable — try email sign-in.');
      return _supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' });
    }).then(function (res) {
      if (res.error) throw new Error(res.error.message);
      var accessToken = res.data.session.access_token;
      supabaseAccessToken = accessToken;
      return apiPost('/login', {
        supabaseToken: accessToken, walletAddress: walletAddress,
        deviceFingerprint: getDeviceFingerprint(), rememberDevice: shouldRememberDevice(),
      });
    }).then(function (data) {
      state.player = data.player || data;
      if (data.token) state.player.token = data.token;
      if (supabaseAccessToken) state.player.supabaseToken = supabaseAccessToken;
      state.player.walletAddress = walletAddress;
      _syncTutorialDoneToStorage();
      saveSession(state.player);
      hideLoginModal();
      initGame();
      tryReportGPSOnce();
    });
  }

  function syncPlayer(options) {
    if (!state.player) return Promise.resolve(false);
    options = options || {};
    // Every account (incl. 'sb_<uuid>') has a server record in Supabase
    // (game-api → game_data). It is the single source of truth for level, XP,
    // membership, gold, plots, tools and travel on EVERY device.
    var _isSb = /^sb_/.test(String(state.player.userId || ''));
    // (perf 2026-10-21) send the signature of the plots we already hold — the server skips them when nothing changed
    var _haveSig = state._plotsSig && Array.isArray(state.player.myPlots) && state.player.myPlots.length ? state._plotsSig : '';
    return apiGet('/player/' + state.player.userId + (_haveSig ? '?plotsSig=' + encodeURIComponent(_haveSig) : '')).then(function (data) {
      if (data && data.plotsUnchanged && Array.isArray(state.player.myPlots)) data.plots = state.player.myPlots;
      if (data && data.plotsSig) state._plotsSig = data.plotsSig;
      var plots = data.plots;
      var prevPlotCount = Array.isArray(state.player.myPlots) ? state.player.myPlots.length : 0;
      // Snapshot gold before Object.assign so we can protect it from Railway data loss.
      var prevGold = safeNum(state.player.gold);
      state.player = Object.assign(state.player, data.player || data);
      // Gold: the server is authoritative. The old Math.max ratchet here meant a
      // stale/inflated local value (e.g. 15k in localStorage) could NEVER be
      // corrected down to the real balance — HUD said 15k while claim-with-gold
      // 402'd with "you have 250". Only fall back to prevGold when the server
      // response omitted gold entirely (Railway data-loss guard).
      var srvGold = (data.player || data || {}).gold;
      state.player.gold = (srvGold != null && isFinite(Number(srvGold))) ? safeNum(srvGold) : prevGold;
      // Update plots only when the server returns a non-empty authoritative list.
      // An empty list most likely indicates a Railway data-loss reset rather than the
      // player having no plots — keep locally-cached plots in that case so the Mine
      // tab stays usable. sbLoadState (Supabase mirror) will merge any missing plots.
      state._railwayGoldAuthoritative = true;
      if (_isSb && Array.isArray(plots)) {
        // Server list is canonical (no Railway data-loss risk any more).
        state.player.myPlots = plots;
        state._railwayPlotsAuthoritative = true;
        if (plots.length < prevPlotCount) _warnIfPlotsDecreased(prevPlotCount, plots.length);
      } else if (Array.isArray(plots) && plots.length > 0) {
        state.player.myPlots = plots;
        _warnIfPlotsDecreased(prevPlotCount, plots.length);
      } else if (Array.isArray(plots) && plots.length === 0 && prevPlotCount > 0) {
        // Server returned no plots but we have cached ones — warn and trigger a
        // Supabase mirror refresh to catch any plots that need restoring.
        _warnIfPlotsDecreased(prevPlotCount, 0);
        try { sbLoadState(); } catch (_) {}
      } else if (plots && plots.length > 0) {
        state.player.myPlots = plots;
      }
      // Keep plotCount consistent with the actual number of owned plots from the server
      var validCount = Array.isArray(state.player.myPlots) ? state.player.myPlots.filter(_isValidPlotEntry).length : 0;
      if (Array.isArray(plots) && plots.length > 0) {
        // Server returned an authoritative non-empty list — use it as the source of truth
        state.player.plotCount = validCount;
      } else if (validCount > (state.player.plotCount || 0)) {
        state.player.plotCount = validCount;
      }
      // Sync travel and prospector state
      if (state.player.currentLocation) {
        state.currentLocation = state.player.currentLocation;
      }
      if (state.player.prospectors) {
        state.prospectors = state.player.prospectors;
      }
      // Sync membership state
      if (state.player.membership) {
        state.membership = state.player.membership;
      }
      if (data.travelState && !state.travelState && _tripLive(data.travelState)) { state.travelState = data.travelState; startTravelCountdown(data.travelState); }
      else if (state.travelState && !data.travelState && !_tripLive(state.travelState)) onTravelArrival(state.travelState);
      // Home base + 3D mine saves follow the player via the Supabase mirror.
      if (_isSb) { try { sbLoadState(); } catch (_) {} }
      // Sync rare specimens inventory
      if (state.player.rareSpecimens) {
        state.rareSpecimens = state.player.rareSpecimens;
      }
      // Keep localStorage tutorial flag in sync with the authoritative server
      // record so that clearing localStorage cannot re-enable the tutorial for
      // a player who already completed it.
      _syncTutorialDoneToStorage();
      saveSession(state.player);
      try { syncOwnedPlotsToMap(); } catch (_) {}
      updateHUD();
      if (options.onLog) {
        options.onLog('✅ Player profile synced'
          + ' · plots=' + (Array.isArray(state.player.myPlots) ? state.player.myPlots.length : 0)
          + ' · gold=' + fmtGold(state.player.gold || 0)
          + ' · energy=' + fmtGold(state.player.arayaEnergyBalance || 0) + ' Energy');
      }
      return true;
    }).catch(function (err) {
      if (options.onLog) {
        options.onLog('⚠️ Player sync failed'
          + (err && err.message ? ': ' + err.message : ''), 'warn');
      }
      return false;
    });
  }

  function doVerifyToken(userId, token) {
    // Wait for Supabase init before deciding which auth path to use.
    // Prefer an explicit custom token first so one-time-code logins keep
    // working even if a stale Supabase browser session exists.
    return initSupabase().then(function () {
      function verifyWithSupabaseSession() {
        if (!_supabase) return Promise.reject(new Error('Supabase client not initialized'));
        return _supabase.auth.getSession().then(function (result) {
          if (!(result.data && result.data.session)) {
            throw new Error('No active Supabase session');
          }
          var freshToken = result.data.session.access_token;
          return apiPost('/verify-token', {
            userId: userId,
            supabaseToken: freshToken,
            deviceFingerprint: getDeviceFingerprint(),
            rememberDevice: shouldRememberDevice(),
          });
        });
      }
      var verifyPromise;
      if (userId && token) {
        // ── Legacy/custom token path first ────────────────────────────────
        verifyPromise = apiPost('/verify-token', {
          userId: userId,
          token: token,
          deviceFingerprint: getDeviceFingerprint(),
          rememberDevice: shouldRememberDevice(),
        }).catch(function (err) {
          // Keep network errors intact; only auth/session rejections can
          // optionally fall back to a Supabase session.
          if (_isNetworkError(err)) throw err;
          if (!_supabase) throw err;
          return verifyWithSupabaseSession();
        });
      } else if (_supabase) {
        // ── Supabase session path ─────────────────────────────────────────
        verifyPromise = verifyWithSupabaseSession().catch(function (err) {
          // If neither Supabase nor custom token can verify, use legacy path
          // so we return a consistent server-side auth error message.
          if (!userId || !token) throw err;
          return apiPost('/verify-token', {
            userId: userId,
            token: token,
            deviceFingerprint: getDeviceFingerprint(),
            rememberDevice: shouldRememberDevice(),
          });
        });
      } else {
        // ── Legacy custom token path ──────────────────────────────────────
        verifyPromise = apiPost('/verify-token', {
          userId: userId,
          token: token,
          deviceFingerprint: getDeviceFingerprint(),
          rememberDevice: shouldRememberDevice(),
        });
      }
      return verifyPromise.then(function (data) {
        if (data.ok && data.player) {
          // Use the refreshed custom token returned by the server (if any).
          var freshTok = data.token || (state.player && state.player.token) || token;
          var prevPlotCount = (state.player && Array.isArray(state.player.myPlots)) ? state.player.myPlots.length : 0;
          state.player = Object.assign(state.player || {}, data.player, { token: freshTok });
          // Apply the same empty-list guard as syncPlayer: don't clear locally-cached
          // plots when the server returns none (likely Railway data-loss, not real 0 plots).
          if (Array.isArray(data.plots) && data.plots.length > 0) {
            state.player.myPlots = data.plots;
            _warnIfPlotsDecreased(prevPlotCount, data.plots.length);
          } else if (Array.isArray(data.plots) && data.plots.length === 0 && prevPlotCount > 0) {
            _warnIfPlotsDecreased(prevPlotCount, 0);
          } else if (data.plots && data.plots.length > 0) {
            state.player.myPlots = data.plots;
          }
          // Sync server-side tutorial status to localStorage — prevents re-showing
          // the tutorial when localStorage was cleared while session was active.
          _syncTutorialDoneToStorage();
          saveSession(state.player);
          updateHUD();
        }
      }).catch(function (err) {
        // Server is unreachable (Railway cold-start / network issue) — keep the
        // locally-cached session so the player can at least see their data and
        // will get a proper error message the first time they try an action.
        if (_isNetworkError(err)) {
          showToast('\u26A0\uFE0F Server is offline. Working from saved data \u2014 try your actions again in a moment.', 'error', 6000);
          return;
        }
        // The server IS reachable but rejected the token (401 — session invalid).
        // This happens after a server redeploy or when the player data was reset.
        // Force a clean re-login so the user is not stuck in a broken "logged in"
        // state where every action silently fails.
        clearSession();
        state.player = null;
        showLoginModal();
        var errEl = el('cfg-auth-error');
        if (errEl) {
          errEl.textContent = 'Your session has expired (the server was updated). Please log in again.';
          errEl.style.display = 'block';
        }
      });
    });
  }

  /* =========================================================================
   *  STYLES
   * ========================================================================= */
  function injectStyles() {
    if (el('cfg-styles')) return;
    var style = document.createElement('style');
    style.id = 'cfg-styles';
    var css = '';
    css += '#cfg-hud{position:fixed;top:0;left:0;right:0;height:48px;background:rgba(5,6,8,0.95);';
    css += 'border-bottom:1px solid rgba(255,215,0,0.2);display:flex;align-items:center;';
    css += 'padding:0 12px;z-index:1100;gap:12px;}';
    css += '#cfg-hud .cfg-logo{font-size:15px;font-weight:800;color:#ffd700;letter-spacing:1px;margin-right:4px;}';
    css += '.cfg-chip{background:rgba(255,215,0,0.15);border:1px solid rgba(255,215,0,0.4);';
    css += 'border-radius:16px;padding:4px 10px;color:#ffd700;font-size:13px;font-weight:700;';
    css += 'display:flex;align-items:center;gap:4px;}';
    css += '.cfg-chip.xp{background:rgba(0,150,255,0.15);border-color:rgba(0,150,255,0.4);color:#60c0ff;}';
    css += '.cfg-level-badge{background:linear-gradient(135deg,#3d2000,#1a0a00);border:1px solid #ffd700;';
    css += 'border-radius:10px;padding:3px 9px;color:#ffd700;font-size:11px;font-weight:700;}';
    css += '#cfg-nav{position:fixed;bottom:0;left:0;right:0;height:60px;background:rgba(5,6,8,0.97);';
    css += 'border-top:1px solid rgba(255,215,0,0.3);display:flex;z-index:1100;}';
    css += '.cfg-nav-tab{flex:1;display:flex;flex-direction:column;align-items:center;';
    css += 'justify-content:center;color:#888;font-size:10px;cursor:pointer;';
    css += 'transition:color 0.2s;user-select:none;gap:2px;}';
    css += '.cfg-nav-tab .cfg-tab-icon{font-size:20px;line-height:1;}';
    css += '.cfg-nav-tab.active{color:#ffd700;}.cfg-nav-tab:hover{color:#ccc;}';
    css += '.cfg-panel{position:fixed;bottom:60px;left:0;right:0;background:#070a10;';
    css += 'border-top:1px solid rgba(255,215,0,0.3);z-index:1050;transform:translateY(100%);';
    css += 'transition:transform 0.3s ease;max-height:calc(var(--cfg-vh,1vh) * 60);overflow-y:auto;}';
    css += '.cfg-panel.open{transform:translateY(0);}';
    /* Ryan 2026-10-20: landscape phones — panels slide in from the right and leave the map visible on the left */
    css += '@media (max-height:520px) and (orientation:landscape){.cfg-panel{left:auto;right:0;top:0;bottom:60px;width:min(460px,58vw);max-height:none;border-top:0;border-left:1px solid rgba(255,215,0,0.3);transform:translateX(100%);padding-right:env(safe-area-inset-right,0px);}.cfg-panel.open{transform:translateX(0);}}';
    css += '.cfg-panel-header{position:sticky;top:0;background:#070a10;';
    css += 'border-bottom:1px solid rgba(255,215,0,0.2);padding:14px 16px;';
    css += 'display:flex;align-items:center;justify-content:space-between;z-index:2;}';
    css += '.cfg-panel-title{color:#ffd700;font-size:16px;font-weight:800;letter-spacing:0.5px;}';
    css += '.cfg-close-btn{background:none;border:none;color:#888;font-size:20px;cursor:pointer;padding:0 4px;line-height:1;}';
    css += '.cfg-panel-body{padding:12px 16px 20px;}';
    css += '.cfg-plot-card{background:rgba(255,255,255,0.04);border:1px solid rgba(255,215,0,0.15);';
    css += 'border-radius:12px;padding:14px;margin-bottom:14px;}';
    css += '.cfg-plot-info{margin-bottom:4px;}';
    css += '.cfg-plot-id{color:#ffd700;font-size:13px;font-weight:700;line-height:1.4;}';
    css += '.cfg-plot-meta{color:#aaa;font-size:11px;margin-top:3px;line-height:1.5;}';
    css += '.cfg-pc-badges{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:8px 0 6px;}';
    css += '.cfg-pc-water{background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);';
    css += 'border-radius:8px;padding:8px 10px;margin-bottom:8px;}';
    css += '.cfg-pc-actions{display:flex;gap:8px;margin-bottom:8px;}';
    css += '.cfg-pc-actions .cfg-mine-btn{flex:1;min-width:0;text-align:center;justify-content:center;}';
    css += '.cfg-pc-enter{display:block;width:100%;box-sizing:border-box;margin-top:10px;padding:12px;';
    css += 'font-size:13px;font-weight:700;border-radius:8px;cursor:pointer;border:1px solid #c060ff;';
    css += 'background:linear-gradient(135deg,#2a1440,#5a2a00);color:#fff;text-align:center;transition:opacity 0.2s;}';
    css += '.cfg-pc-enter:hover{opacity:0.85;}';
    css += '.cfg-pc-araya{margin-top:6px;padding:8px 10px;background:rgba(50,200,80,0.06);';
    css += 'border:1px solid rgba(50,200,80,0.2);border-radius:7px;font-size:11px;color:#aaa;}';
    css += '.cfg-pc-araya .cfg-pc-rate{color:#32cd32;font-weight:700;font-size:12px;}';
    css += '.cfg-mine-btn{background:linear-gradient(135deg,#1a0a00,#3d2000);border:1px solid #ffd700;';
    css += 'color:#ffd700;border-radius:8px;padding:10px 20px;font-size:13px;font-weight:700;';
    css += 'cursor:pointer;white-space:nowrap;min-width:90px;text-align:center;transition:opacity 0.2s;}';
    css += '.cfg-mine-btn:disabled{opacity:0.5;cursor:not-allowed;border-color:rgba(255,215,0,0.3);';
    css += 'color:#888;background:rgba(20,20,20,0.7);}';
    css += '.cfg-btn{border:1px solid rgba(255,215,0,0.5);color:#ffd700;background:rgba(255,215,0,0.08);';
    css += 'border-radius:8px;padding:9px 18px;font-size:13px;font-weight:700;cursor:pointer;';
    css += 'transition:background 0.2s;display:inline-block;}';
    css += '.cfg-btn:hover{background:rgba(255,215,0,0.18);}';
    css += '.cfg-btn.danger{border-color:rgba(200,60,60,0.6);color:#ff6060;background:rgba(200,60,60,0.08);}';
    css += '.cfg-btn.green{border-color:rgba(50,205,50,0.6);color:#32cd32;background:rgba(50,205,50,0.08);}';
    css += '.cfg-btn:disabled{opacity:0.4;cursor:not-allowed;}';
    css += '.cfg-section-label{color:#888;font-size:11px;font-weight:700;text-transform:uppercase;';
    css += 'letter-spacing:1px;margin:14px 0 8px;}';
    css += '.cfg-stat-row{display:flex;justify-content:space-between;';
    css += 'border-bottom:1px solid rgba(255,255,255,0.06);padding:8px 0;color:#ccc;font-size:13px;}';
    css += '.cfg-stat-row span:last-child{color:#ffd700;font-weight:700;}';
    css += '.cfg-tool-card{background:rgba(255,255,255,0.04);border:1px solid rgba(255,215,0,0.15);';
    css += 'border-radius:10px;padding:12px;margin-bottom:10px;display:flex;align-items:center;gap:12px;}';
    css += '.cfg-tool-icon{font-size:28px;}.cfg-tool-info{flex:1;}';
    css += '.cfg-tool-name{color:#ffd700;font-size:14px;font-weight:700;}';
    css += '.cfg-tool-desc{color:#888;font-size:11px;margin-top:2px;}';
    css += '.cfg-tool-stats{color:#aaa;font-size:11px;margin-top:3px;}';
    css += '.cfg-badge{display:inline-block;background:rgba(255,215,0,0.15);';
    css += 'border:1px solid rgba(255,215,0,0.4);border-radius:12px;padding:3px 10px;';
    css += 'color:#ffd700;font-size:11px;font-weight:700;margin:3px;}';
    css += '.cfg-input{width:100%;box-sizing:border-box;background:rgba(255,255,255,0.05);';
    css += 'border:1px solid rgba(255,215,0,0.3);border-radius:8px;padding:10px 12px;';
    css += 'color:#fff;font-size:14px;margin-bottom:10px;outline:none;}';
    css += '.cfg-input:focus{border-color:rgba(255,215,0,0.7);}';
    css += 'select.cfg-input option{background:#111;color:#fff;}';
    css += '.cfg-form-label{color:#888;font-size:12px;margin-bottom:4px;display:block;}';
    css += '#cfg-login-overlay{position:fixed;inset:0;background:rgba(0,0,0,0.85);';
    css += 'z-index:2000;display:flex;align-items:center;justify-content:center;overflow-y:auto;padding:16px 0;}';
    css += '#cfg-login-modal{width:min(400px,94vw);background:#0a0d14;';
    css += 'border:1px solid rgba(255,215,0,0.45);border-radius:16px;padding:28px 24px 24px;position:relative;}';
    css += '#cfg-login-modal h2{color:#ffd700;font-size:20px;font-weight:800;margin:0 0 6px;text-align:center;}';
    css += '.cfg-modal-sub{color:#888;font-size:13px;text-align:center;margin-bottom:20px;}';
    css += '.cfg-modal-switch{text-align:center;margin-top:14px;color:#888;font-size:12px;}';
    css += '.cfg-modal-switch a{color:#ffd700;cursor:pointer;text-decoration:underline;}';
    css += '.cfg-auth-error{color:#ff6060;font-size:12px;text-align:center;margin-top:8px;display:none;}';
    css += '.cfg-market-card{background:rgba(255,255,255,0.04);border:1px solid rgba(255,215,0,0.12);';
    css += 'border-radius:10px;padding:12px;margin-bottom:10px;display:flex;align-items:center;gap:10px;}';
    css += '.cfg-market-price{color:#ffd700;font-size:15px;font-weight:800;white-space:nowrap;}';
    css += '.cfg-lb-row{display:flex;align-items:center;gap:10px;padding:10px 0;';
    css += 'border-bottom:1px solid rgba(255,255,255,0.05);}';
    css += '.cfg-lb-rank{width:28px;text-align:center;font-size:15px;font-weight:800;color:#ffd700;}';
    css += '.cfg-lb-name{flex:1;color:#ddd;font-size:13px;}.cfg-lb-val{color:#ffd700;font-size:13px;font-weight:700;}';
    css += '.cfg-panel-title .cfg-plot-state-badge,.cfg-panel-header .cfg-plot-state-badge{';
    css += 'display:inline-block;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:700;margin-left:8px;}';
    css += '.state-unclaimed{background:rgba(180,140,70,0.18);color:#c8a050;}';  // tan — available land
    css += '.state-owned{background:rgba(0,255,100,0.2);color:#00ff64;}';
    css += '.state-claimed{background:rgba(180,140,70,0.18);color:#c8a050;}';
    css += '.state-premium{background:rgba(255,215,0,0.2);color:#ffd700;}';
    css += '.state-hotspot{background:rgba(255,100,0,0.2);color:#ff6432;}';
    css += '.state-historic{background:rgba(0,180,255,0.2);color:#00b4ff;}';
    css += '.state-fortified{background:rgba(180,100,255,0.2);color:#b464ff;}';
    css += '.cfg-plot-value-tip,.cfg-plot-sale-tip{background:rgba(10,8,6,0.88);color:#ffd700;border:1px solid rgba(255,215,0,0.5);font-size:11px;font-weight:700;padding:3px 7px;border-radius:6px;white-space:nowrap;}';
    css += '.cfg-plot-sale-tip{color:#e060ff;border-color:rgba(200,60,255,0.5);}';
    css += '.cfg-chip.okk{background:rgba(180,60,255,0.15);border-color:rgba(180,60,255,0.5);color:#c060ff;}';
    css += '.cfg-chip.okk:hover{background:rgba(180,60,255,0.28);}';
    css += '.cfg-btn.purple{border-color:rgba(180,60,255,0.6);color:#c060ff;background:rgba(180,60,255,0.08);}';
    css += '.cfg-okk-card{background:linear-gradient(135deg,rgba(180,60,255,0.1),rgba(100,0,200,0.05));';
    css += 'border:1px solid rgba(180,60,255,0.4);border-radius:12px;padding:16px;margin-bottom:12px;}';
    css += '.cfg-auto-card{background:rgba(255,255,255,0.04);border:1px solid rgba(0,200,100,0.25);';
    css += 'border-radius:10px;padding:12px;margin-bottom:10px;}';
    css += '.cfg-mineral-row{display:flex;justify-content:space-between;align-items:center;';
    css += 'padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:12px;}';
    css += '.cfg-mineral-name{color:#ccc;}.cfg-mineral-val{color:#ffd700;font-weight:700;}';
    css += '.cfg-investor-row{display:flex;justify-content:space-between;padding:4px 0;font-size:12px;color:#aaa;}';
    css += '.cfg-investor-pct{color:#c060ff;font-weight:700;}';
    css += '#cfg-hud{overflow-x:auto;}';
    css += '.cfg-logo{white-space:nowrap;}.cfg-chip{white-space:nowrap;}.cfg-level-badge{white-space:nowrap;}';
    // phones: keep everything (incl. the Energy balance on the right) inside the header
    css += '@media (max-width:600px){#cfg-hud{gap:5px;padding:0 6px;}#cfg-hud .cfg-chip{padding:3px 6px;font-size:11px;}#cfg-plots-chip{font-size:10px!important;padding:2px 5px!important;letter-spacing:-.2px;}#cfg-xp-chip{display:none;}.cfg-logo{max-width:30px;overflow:hidden;flex-shrink:0;}}';
    css += '@media (max-width:380px){#cfg-plots-chip{display:none;}}';
    /* ── Specimen / gem cards ────────────────────────────────────────────────── */
    css += '.cfg-specimen-card{background:rgba(255,255,255,0.04);border-radius:12px;padding:10px 12px;margin-bottom:10px;display:flex;gap:10px;align-items:flex-start;}';
    css += '.cfg-specimen-img{width:62px;height:62px;border-radius:8px;object-fit:cover;flex-shrink:0;border:2px solid rgba(255,255,255,0.1);background:#111;}';
    css += '.cfg-specimen-img-fallback{width:62px;height:62px;border-radius:8px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:28px;background:rgba(255,255,255,0.05);border:2px solid rgba(255,255,255,0.1);}';
    css += '.cfg-specimen-info{flex:1;min-width:0;}';
    css += '.cfg-specimen-name{font-size:13px;font-weight:700;color:#ffd700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}';
    css += '.cfg-specimen-species{font-size:11px;color:#888;margin-top:1px;}';
    css += '.cfg-specimen-rarity{display:inline-block;border-radius:4px;padding:1px 7px;font-size:10px;font-weight:700;margin:3px 0;}';
    css += '.cfg-specimen-desc{font-size:11px;color:#999;margin-top:3px;line-height:1.35;}';
    css += '.cfg-specimen-actions{margin-top:6px;display:flex;flex-wrap:wrap;gap:5px;}';
    css += '.cfg-specimen-find-banner{background:linear-gradient(135deg,rgba(255,215,0,0.18),rgba(100,0,200,0.1));border:2px solid #ffd700;border-radius:14px;padding:18px 16px;text-align:center;margin-bottom:14px;}';
    css += '.cfg-specmarket-card{background:rgba(255,255,255,0.04);border-radius:10px;padding:10px 12px;margin-bottom:8px;display:flex;gap:10px;align-items:center;}';
    css += '.cfg-specmarket-img{width:48px;height:48px;border-radius:6px;object-fit:cover;flex-shrink:0;background:#111;}';
    css += '.cfg-specmarket-info{flex:1;min-width:0;}';
    css += '.cfg-specmarket-price{font-size:13px;font-weight:800;color:#ffd700;white-space:nowrap;}';
    css += '.cfg-spec-mindat-link{display:inline-block;font-size:10px;color:#60c0ff;text-decoration:none;margin-top:3px;}';
    css += '.cfg-spec-mindat-link:hover{text-decoration:underline;}';
    css += 'border:2px solid rgba(255,215,0,0.3);border-top-color:#ffd700;border-radius:50%;';
    css += 'animation:cfg-spin 0.8s linear infinite;vertical-align:middle;margin-right:6px;}';
    css += '@keyframes cfg-spin{to{transform:rotate(360deg);}}';
    /* ── Active-player map markers ─────────────────────────────────────────── */
    css += '.cfg-player-marker{background:transparent!important;border:none!important;overflow:visible!important;}';
    css += '.cfg-pm-inner{display:flex;flex-direction:column;align-items:center;cursor:pointer;position:absolute;';
    css += 'left:0;top:0;transform:translate(-50%,-50%);filter:drop-shadow(0 2px 4px rgba(0,0,0,0.9));z-index:1000;}';
    css += '.cfg-pm-icon-wrap{width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;';
    css += 'background:rgba(10,12,18,0.88);border:2px solid rgba(255,215,0,0.75);box-shadow:0 0 8px rgba(255,215,0,0.4);}';
    css += '.cfg-pm-icon-wrap.self{border-color:#00e5ff;box-shadow:0 0 10px rgba(0,229,255,0.6);}';
    css += '.cfg-pm-icon-wrap.npc{border-color:#b87333;box-shadow:0 0 8px rgba(184,115,51,0.4);}';
    css += '.cfg-pm-icon{font-size:20px;line-height:1;}';
    css += '.cfg-pm-label{background:rgba(5,6,8,0.88);color:#ffd700;font-size:10px;font-weight:700;';
    css += 'border:1px solid rgba(255,215,0,0.4);border-radius:8px;padding:2px 6px;';
    css += 'white-space:nowrap;max-width:100px;overflow:hidden;text-overflow:ellipsis;margin-top:3px;text-align:center;}';
    css += '.cfg-pm-label.self{color:#00e5ff;border-color:rgba(0,229,255,0.4);}';
    css += '.cfg-pm-label.npc{color:#d4a96a;border-color:rgba(184,115,51,0.4);}';
    /* ── Gem Cutting Workshop styles ────────────────────────────────────────── */
    css += '.cfg-gem-tab-bar{display:flex;gap:4px;margin-bottom:10px;overflow-x:auto;-webkit-overflow-scrolling:touch;}';
    css += '.cfg-gem-tab{padding:6px 12px;border-radius:20px;font-size:11px;font-weight:700;cursor:pointer;';
    css += 'background:rgba(255,255,255,0.06);color:#aaa;border:1px solid rgba(255,255,255,0.1);white-space:nowrap;transition:all 0.2s;}';
    css += '.cfg-gem-tab.active{background:rgba(255,215,0,0.18);color:#ffd700;border-color:rgba(255,215,0,0.5);}';
    css += '.cfg-rough-card{background:rgba(255,255,255,0.04);border-radius:12px;padding:12px;margin-bottom:10px;border:1px solid rgba(255,255,255,0.08);}';
    css += '.cfg-rough-header{display:flex;gap:10px;align-items:flex-start;}';
    css += '.cfg-quality-badge{display:inline-block;border-radius:4px;padding:2px 8px;font-size:10px;font-weight:800;margin:2px 0;}';
    css += '.cfg-cut-stage-bar{display:flex;gap:3px;margin:8px 0;flex-wrap:wrap;}';
    css += '.cfg-cut-stage{padding:4px 8px;border-radius:4px;font-size:10px;font-weight:700;';
    css += 'background:rgba(255,255,255,0.06);color:#555;border:1px solid rgba(255,255,255,0.08);}';
    css += '.cfg-cut-stage.done{background:rgba(0,200,100,0.15);color:#00dc96;border-color:rgba(0,200,100,0.4);}';
    css += '.cfg-cut-stage.current{background:rgba(255,215,0,0.18);color:#ffd700;border-color:rgba(255,215,0,0.5);}';
    css += '.cfg-equip-card{background:rgba(255,255,255,0.03);border-radius:10px;padding:10px 12px;margin-bottom:8px;';
    css += 'display:flex;gap:10px;align-items:center;border:1px solid rgba(255,255,255,0.07);}';
    css += '.cfg-equip-icon{font-size:28px;flex-shrink:0;width:36px;text-align:center;}';
    css += '.cfg-equip-info{flex:1;min-width:0;}';
    css += '.cfg-equip-name{font-size:13px;font-weight:700;color:#eee;}';
    css += '.cfg-equip-desc{font-size:11px;color:#888;margin-top:2px;}';
    css += '.cfg-equip-owned{font-size:11px;color:#00dc96;font-weight:700;margin-top:2px;}';
    css += '.cfg-skill-bar{background:rgba(255,255,255,0.06);border-radius:8px;padding:12px;margin-bottom:10px;border:1px solid rgba(255,215,0,0.2);}';
    css += '.cfg-cut-gem-card{background:rgba(255,255,255,0.04);border-radius:10px;padding:10px 12px;margin-bottom:8px;border:1px solid rgba(255,255,255,0.08);}';
    css += '.cfg-jewelry-card{background:rgba(20,10,40,0.6);border-radius:12px;padding:12px;margin-bottom:10px;border:1px solid rgba(160,60,255,0.3);}';
    css += '.cfg-jewelry-boost{display:inline-block;background:rgba(160,60,255,0.2);color:#c878ff;border:1px solid rgba(160,60,255,0.4);';
    css += 'border-radius:4px;padding:2px 8px;font-size:10px;font-weight:700;margin-top:4px;}';
    css += '.cfg-bot-queue-card{background:rgba(0,100,200,0.1);border-radius:10px;padding:10px 12px;margin-bottom:8px;border:1px solid rgba(0,150,255,0.3);}';
    /* ── Travel / trail styles ──────────────────────────────────────────────── */
    css += '.cfg-in-transit-banner{background:linear-gradient(90deg,rgba(0,180,120,0.18),rgba(0,100,200,0.1));';
    css += 'border:1px solid rgba(0,220,150,0.5);border-radius:10px;padding:10px 14px;margin-bottom:12px;}';
    css += '.cfg-travel-progress{height:8px;background:rgba(255,255,255,0.1);border-radius:4px;overflow:hidden;margin-top:6px;}';
    css += '.cfg-travel-progress-bar{height:100%;background:linear-gradient(90deg,#00dc96,#00aaff);border-radius:4px;transition:width 1s linear;}';
    css += '.cfg-trail-card{background:rgba(0,180,120,0.06);border:1px solid rgba(0,220,150,0.3);';
    css += 'border-radius:10px;padding:10px 12px;margin-bottom:8px;}';
    css += '.cfg-trail-icon{font-size:20px;flex-shrink:0;}';
    css += '.cfg-mode-btn{flex:1;padding:10px 6px;border-radius:8px;border:1px solid rgba(255,215,0,0.3);';
    css += 'color:#ffd700;font-size:12px;font-weight:700;cursor:pointer;text-align:center;';
    css += 'background:rgba(255,215,0,0.06);transition:background 0.2s;}';
    css += '.cfg-mode-btn:hover{background:rgba(255,215,0,0.16);}';
    css += '.cfg-mode-btn.walk{border-color:rgba(0,220,150,0.5);color:#00dc96;background:rgba(0,220,150,0.06);}';
    css += '.cfg-mode-btn.walk:hover{background:rgba(0,220,150,0.16);}';
    css += '.cfg-locate-btn{background:rgba(0,200,255,0.1);border:1px solid rgba(0,200,255,0.4);';
    css += 'color:#00c8ff;border-radius:6px;padding:4px 8px;font-size:10px;font-weight:700;cursor:pointer;';
    css += 'white-space:nowrap;transition:background 0.2s;}';
    css += '.cfg-locate-btn:hover{background:rgba(0,200,255,0.22);}';
    /* ── New-player tutorial overlay ────────────────────────────────────────── */
    css += '#cfg-tutorial-overlay{position:fixed;inset:0;background:rgba(0,0,0,0.78);z-index:3000;';
    css += 'display:flex;align-items:flex-end;justify-content:center;padding-bottom:80px;';
    css += 'animation:cfg-fade-in 0.3s ease;}';
    css += '@keyframes cfg-fade-in{from{opacity:0}to{opacity:1}}';
    css += '#cfg-tutorial-card{width:min(420px,96vw);background:linear-gradient(160deg,#0e1420,#070a14);';
    css += 'border:1.5px solid rgba(255,215,0,0.55);border-radius:20px;padding:22px 20px 18px;';
    css += 'box-shadow:0 8px 40px rgba(0,0,0,0.7),0 0 0 1px rgba(255,215,0,0.08);';
    css += 'animation:cfg-slide-up 0.35s ease;}';
    css += '@keyframes cfg-slide-up{from{transform:translateY(40px);opacity:0}to{transform:translateY(0);opacity:1}}';
    css += '.cfg-tut-icon{font-size:42px;text-align:center;margin-bottom:8px;}';
    css += '.cfg-tut-title{color:#ffd700;font-size:17px;font-weight:800;text-align:center;margin-bottom:8px;line-height:1.2;}';
    css += '.cfg-tut-body{color:#ccc;font-size:13px;line-height:1.6;text-align:center;margin-bottom:16px;}';
    css += '.cfg-tut-body b{color:#ffd700;}';
    css += '.cfg-tut-body em{color:#60c0ff;font-style:normal;}';
    css += '.cfg-tut-highlight{background:rgba(255,215,0,0.12);border:1px solid rgba(255,215,0,0.35);';
    css += 'border-radius:8px;padding:8px 12px;margin:8px 0;font-size:12px;color:#ddd;text-align:left;}';
    css += '.cfg-tut-highlight li{margin:3px 0;padding-left:4px;}';
    css += '.cfg-tut-actions{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-top:4px;}';
    css += '.cfg-tut-next{flex:1;background:linear-gradient(135deg,#c8880a,#ffd700);color:#000;';
    css += 'font-weight:800;font-size:14px;border:none;border-radius:10px;padding:12px 0;cursor:pointer;';
    css += 'transition:opacity 0.2s;}';
    css += '.cfg-tut-next:hover{opacity:0.88;}';
    css += '.cfg-tut-skip{background:none;border:1px solid rgba(255,255,255,0.15);color:#888;';
    css += 'border-radius:10px;padding:10px 14px;cursor:pointer;font-size:12px;white-space:nowrap;transition:color 0.2s;}';
    css += '.cfg-tut-skip:hover{color:#ccc;}';
    css += '.cfg-tut-dots{display:flex;justify-content:center;gap:6px;margin-bottom:14px;}';
    css += '.cfg-tut-dot{width:7px;height:7px;border-radius:50%;background:rgba(255,215,0,0.25);transition:background 0.25s;}';
    css += '.cfg-tut-dot.active{background:#ffd700;width:18px;border-radius:4px;}';
    /* Glow pulse on the highlighted nav tab */
    css += '.cfg-tut-tab-glow{animation:cfg-tab-glow 1s ease-in-out infinite alternate;}';
    css += '@keyframes cfg-tab-glow{from{box-shadow:0 0 0 0 rgba(255,215,0,0);}';
    css += 'to{box-shadow:0 -3px 16px 2px rgba(255,215,0,0.55);}}';
    /* ── Map terrain legend ─────────────────────────────────────────────────── */
    css += '.cfg-map-legend{background:rgba(5,8,16,0.92);border:1px solid rgba(255,215,0,0.35);';
    css += 'border-radius:8px;overflow:hidden;min-width:152px;font-family:inherit;';
    css += 'box-shadow:0 2px 12px rgba(0,0,0,0.65);}';
    css += '.leaflet-bottom.leaflet-right .cfg-map-legend{margin-bottom:84px;}';
    css += '.cfg-leg-title{color:#ffd700;font-size:11px;font-weight:700;padding:6px 10px;cursor:pointer;';
    css += 'user-select:none;border-bottom:1px solid rgba(255,215,0,0.18);background:rgba(0,0,0,0.25);';
    css += 'display:flex;align-items:center;justify-content:space-between;gap:6px;}';
    css += '.cfg-leg-body{padding:6px 8px 8px;}';
    css += '.cfg-map-legend.collapsed .cfg-leg-body{display:none;}';
    css += '.cfg-map-legend.collapsed .cfg-leg-caret{transform:rotate(-90deg);}';
    css += '.cfg-leg-caret{display:inline-block;transition:transform 0.2s;font-style:normal;}';
    css += '.cfg-leg-row{display:flex;align-items:center;gap:6px;padding:2px 0;color:#ccc;font-size:11px;}';
    css += '.cfg-leg-sw{display:inline-block;width:13px;height:13px;border-radius:3px;';
    css += 'border:2px solid;flex-shrink:0;}';
    style.textContent = css;
    document.head.appendChild(style);
  }

  /* =========================================================================
   *  DOM BUILDERS
   * ========================================================================= */
  function buildHUD() {
    if (el('cfg-hud')) return;
    var hud = document.createElement('div');
    hud.id = 'cfg-hud';
    hud.innerHTML = [
      '<span class="cfg-logo">&#x26CF;&#xFE0F; TerraMine</span>',
      '<div class="cfg-chip" id="cfg-gold-chip" style="cursor:pointer" title="Your gold — tap for your profit &amp; loss ledger">&#x1F4B0; <span id="cfg-gold-val">0</span></div>',
      '<div class="cfg-chip xp" id="cfg-xp-chip">&#x2B50; <span id="cfg-xp-val">0</span> XP</div>',
      '<div class="cfg-level-badge" id="cfg-level-badge">Lv.1</div>',
      '<div class="cfg-chip" id="cfg-plots-chip" style="cursor:pointer;font-size:11px" title="Plots owned by all players / total land plots on Earth" onclick="window.cfgGame._showPanel(\'social\')">&#x1F5FA;&#xFE0F; <span id="cfg-plots-val">…</span></div>',
      '<div id="cfg-member-badge" data-moved="1" style="display:none!important;background:linear-gradient(90deg,#ffd700,#c8880a);color:#000;font-weight:700;font-size:10px;padding:2px 7px;border-radius:10px;cursor:pointer;" onclick="window.cfgGame._showPanel(\'profile\')">&#x1F451; MEMBER</div>',
      '<div style="flex:1"></div>'
    ].join('');
    document.body.appendChild(hud);
  }

  function buildBottomNav() {
    if (el('cfg-nav')) return;
    var nav = document.createElement('div');
    nav.id = 'cfg-nav';
    var tabs = [
      // Main bar = the four things players do most. Travel, Drones, Social,
      // Rankings, Energy wallet and the prospecting layers live in the "More"
      // side drawer (terramine-ui.js).
      { id: 'map',       icon: '&#x1F5FA;&#xFE0F;', label: 'Map'     },
      { id: 'mine',      icon: '&#x26CF;&#xFE0F;',  label: 'Mine'    },
      { id: 'market',    icon: '&#x1F6D2;',          label: 'Market'  },
      { id: 'profile',   icon: '&#x1F464;',          label: 'Profile' },
    ];
    nav.innerHTML = tabs.map(function (t) {
      return '<div class="cfg-nav-tab" data-tab="' + t.id + '" id="cfg-tab-' + t.id + '">'
        + '<span class="cfg-tab-icon">' + t.icon + '</span>'
        + '<span>' + t.label + '</span></div>';
    }).join('');
    document.body.appendChild(nav);
    nav.querySelectorAll('.cfg-nav-tab').forEach(function (tab) {
      tab.addEventListener('click', function () { onNavTab(tab.dataset.tab); });
    });
  }

  function buildPanels() {
    ['mine', 'market', 'builderbacks', 'rankings', 'profile', 'plot-info', 'okk', 'auto-mine', 'travel', 'drones', 'prospects', 'specimens', 'social', 'investments'].forEach(function (id) {
      if (el('cfg-' + id + '-panel')) return;
      var p = document.createElement('div');
      p.className = 'cfg-panel';
      p.id = 'cfg-' + id + '-panel';
      // Investments panel needs a header + body for the renderInvestmentsPanel function
      if (id === 'investments') {
        p.innerHTML = '<div class="cfg-panel-header">'
          + '<span class="cfg-panel-title">&#x1F4C8; My Investments</span>'
          + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
          + '</div><div class="cfg-panel-body"></div>';
      }
      document.body.appendChild(p);
    });
  }

  function buildLoginModal() {
    if (el('cfg-login-overlay')) return;
    var overlay = document.createElement('div');
    overlay.id = 'cfg-login-overlay';
    overlay.style.display = 'none';
    overlay.innerHTML = [
      '<div id="cfg-login-modal">',
      '<h2 id="cfg-auth-title">&#x26CF;&#xFE0F; TerraMine</h2>',
      '<p class="cfg-modal-sub" id="cfg-auth-sub">Sign in with your email to start mining</p>',
      '<div onclick="window.TMPromo&&TMPromo.open()" style="cursor:pointer;margin:6px 0 10px;padding:8px 10px;border-radius:10px;background:linear-gradient(90deg,rgba(255,215,0,.18),rgba(60,120,255,.18));border:1px solid rgba(255,215,0,.45);color:#ffe39a;font-size:12px;font-weight:700;text-align:center">&#x1F381; Now launching: 10,000 free gold + Founder badge &rarr;</div>',
      '<div class="cfg-auth-error" id="cfg-auth-error"></div>',
      '<div id="cfg-auth-info" style="margin-top:10px;padding:8px 10px;background:rgba(255,215,0,0.06);border:1px solid rgba(255,215,0,0.18);border-radius:6px;font-size:11px;color:#888;display:none;">',
      '&#x1F4E7; New here? Tap <b>Create Account</b> with any email + password. You can connect a Phantom wallet later to deposit or hold ARAYA Energy (⚡). One account per person.',
      '</div>',
      '<div id="cfg-email-login-box" style="margin-top:12px;padding:12px;background:rgba(60,120,255,0.06);border:1px solid rgba(60,120,255,0.28);border-radius:8px;">',
      '<div style="color:#6aa8ff;font-size:12px;font-weight:700;margin-bottom:8px;">&#x1F4E7; Email Login</div>',
      '<input class="cfg-input" id="cfg-login-email" type="email" autocomplete="username" placeholder="Email" style="width:100%;margin-bottom:6px;"/>',
      '<input class="cfg-input" id="cfg-login-password" type="password" autocomplete="current-password" placeholder="Password" style="width:100%;margin-bottom:8px;"/>',
      '<button class="cfg-btn green" style="width:100%;padding:10px;" id="cfg-email-login-submit">Sign In</button>',
      '<div id="cfg-one-acct-box" style="margin-top:8px;padding:8px 10px;border-radius:8px;background:rgba(255,120,60,.08);border:1px solid rgba(255,140,80,.4);font-size:11.5px;color:#ffd2b0;line-height:1.45;">&#x26A0;&#xFE0F; <b>One account per person.</b> Making more than one account (on any device) gets <b>all</b> of them banned, and new sign-ups from that device and network are blocked. Before any withdrawal, your <b>email and ID must be verified</b> so every player is unique.'
        + '<label style="display:flex;gap:6px;align-items:flex-start;margin-top:6px;color:#fff;cursor:pointer;"><input type="checkbox" id="cfg-one-acct" style="margin-top:2px;"> <span>I confirm this will be my <b>only</b> TerraFormer.Online account.</span></label></div>',
      '<button class="cfg-btn" style="width:100%;margin-top:6px;padding:8px;font-size:12px;" id="cfg-email-register">Create Account</button>',
      '<button class="cfg-btn" style="width:100%;margin-top:6px;padding:8px;font-size:12px;" id="cfg-forgot-password">Forgot Password?</button>',
      '<div id="cfg-reset-box" style="display:none;margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.08);">',
      '<div id="cfg-reset-request-part">',
      '<div style="color:#ffd700;font-size:12px;font-weight:700;margin-bottom:8px;">Reset your password</div>',
      '<input class="cfg-input" id="cfg-reset-email" type="email" autocomplete="username" placeholder="Email" style="width:100%;margin-bottom:6px;"/>',
      '<button class="cfg-btn" style="width:100%;padding:8px;font-size:12px;" id="cfg-reset-request-code">Email Me A Reset Link</button>',
      '<button class="cfg-btn" style="display:none;width:100%;margin-top:6px;padding:8px;font-size:12px;" id="cfg-reset-manual">Request Manual Reset Help</button>',
      '</div>',
      '<div id="cfg-reset-new-part" style="display:none;">',
      '<div style="color:#ffd700;font-size:12px;font-weight:700;margin-bottom:8px;">Choose a new password</div>',
      '<input class="cfg-input" id="cfg-reset-password" type="password" autocomplete="new-password" placeholder="New password" style="width:100%;margin-bottom:6px;"/>',
      '<input class="cfg-input" id="cfg-reset-password-confirm" type="password" autocomplete="new-password" placeholder="Confirm new password" style="width:100%;margin-bottom:8px;"/>',
      '<button class="cfg-btn green" style="width:100%;margin-top:6px;padding:8px;font-size:12px;" id="cfg-reset-submit">Save New Password &amp; Play</button>',
      '</div>',
      '<div id="cfg-reset-status" style="display:none;margin-top:8px;font-size:11px;line-height:1.45;color:#9ca3af;"></div>',
      '<button class="cfg-btn" style="width:100%;margin-top:6px;padding:8px;font-size:12px;" id="cfg-reset-back">Back To Sign In</button>',
      '</div>',
      '</div>',

      '<div id="cfg-wallet-login-box" style="display:none !important;margin-top:12px;padding:12px;background:rgba(200,168,75,0.08);border:1px solid rgba(200,168,75,0.3);border-radius:8px;">',
      '<div style="color:#c8a84b;font-size:12px;font-weight:700;margin-bottom:8px;">&#x1F47B; Phantom Wallet Login</div>',
      '<div style="color:#aaa;font-size:11px;margin-bottom:8px;">Connect your wallet. On mobile, the game can jump straight into Phantom&apos;s in-app browser so login works with the installed wallet.</div>',
      '<button class="cfg-btn" style="width:100%;margin-top:4px;padding:10px;" id="cfg-wallet-connect-login">&#x1F517; Connect Wallet</button>',
      '<button class="cfg-btn purple" style="display:none;width:100%;margin-top:8px;padding:10px;" id="cfg-wallet-open-phantom">&#x1F4F1; Open in Phantom App</button>',
      '<div id="cfg-wallet-open-phantom-note" style="display:none;margin-top:8px;color:#9ca3af;font-size:10px;line-height:1.45;">Already have Phantom on this phone? Open the game inside Phantom&apos;s browser first, then connect your wallet there.</div>',
      '<div style="margin-top:8px;color:#bbb;font-size:11px;">Connected wallet:</div>',
      '<div id="cfg-wallet-login-address" style="margin-top:4px;color:#ffd700;font-size:11px;word-break:break-all;">Not connected</div>',
      '<button class="cfg-btn green" style="width:100%;margin-top:10px;padding:10px;" id="cfg-wallet-login-submit">&#x2705; Continue With Wallet</button>',
      '<div style="color:#888;font-size:10px;margin-top:10px;line-height:1.5;">&#x26A1; ARAYA Energy (⚡) is the in-game coin.<br/>Token: <code style="color:#c8a84b;">' + ARAYA_CONTRACT + '</code></div>',
      '<a href="' + ARAYA_PUMP_URL + '" target="_blank" rel="noopener" style="display:block;margin-top:8px;font-size:11px;color:#c8a84b;text-decoration:underline;">Buy ARAYA Energy (⚡) on pump.fun</a>',
      '</div>',
      '</div>',
    ].join('');
    document.body.appendChild(overlay);
    wireLoginModal();
  }

  function wireLoginModal() {
    function shortWallet(wallet) {
      if (!wallet || wallet.length < 12) return wallet || '';
      return wallet.slice(0, 6) + '…' + wallet.slice(-6);
    }

    function updateWalletLoginUI() {
      var addressEl = el('cfg-wallet-login-address');
      if (!addressEl) return;
      if (state.wallet) {
        addressEl.textContent = state.wallet + ' (' + shortWallet(state.wallet) + ')';
        addressEl.style.color = '#22c55e';
      } else {
        addressEl.textContent = 'Not connected';
        addressEl.style.color = '#ffd700';
      }
    }

    function updatePhantomLaunchUI() {
      var openBtn = el('cfg-wallet-open-phantom');
      var openNote = el('cfg-wallet-open-phantom-note');
      if (!openBtn || !openNote) return;
      var shouldShow = _isMobileDevice() && !_hasDetectedWalletProvider();
      openBtn.style.display = shouldShow ? 'block' : 'none';
      openNote.style.display = shouldShow ? 'block' : 'none';
    }

    function setAuthError(message) {
      var errEl = el('cfg-auth-error');
      if (!errEl) return;
      if (!message) {
        errEl.style.display = 'none';
        errEl.textContent = '';
        return;
      }
      errEl.textContent = message;
      errEl.style.display = 'block';
    }

    function setResetStatus(message, isError) {
      var statusEl = el('cfg-reset-status');
      if (!statusEl) return;
      if (!message) {
        statusEl.style.display = 'none';
        statusEl.textContent = '';
        return;
      }
      statusEl.textContent = message;
      statusEl.style.display = 'block';
      statusEl.style.color = isError ? '#ff9090' : '#9ca3af';
    }

    function copyLoginEmailToReset() {
      var loginEmailEl = el('cfg-login-email');
      var resetEmailEl = el('cfg-reset-email');
      if (loginEmailEl && resetEmailEl && loginEmailEl.value && !resetEmailEl.value) {
        resetEmailEl.value = loginEmailEl.value;
      }
    }

    function showResetBox() {
      copyLoginEmailToReset();
      var resetBox = el('cfg-reset-box');
      if (resetBox) resetBox.style.display = 'block';
      setAuthError('');
      setResetStatus('');
    }

    function hideResetBox() {
      var resetBox = el('cfg-reset-box');
      var manualBtn = el('cfg-reset-manual');
      if (resetBox) resetBox.style.display = 'none';
      if (manualBtn) manualBtn.style.display = 'none';
      setResetStatus('');
    }

    var connectWalletBtn = el('cfg-wallet-connect-login');
    if (connectWalletBtn) {
      connectWalletBtn.addEventListener('click', function () {
        var errEl = el('cfg-auth-error');
        if (errEl) errEl.style.display = 'none';
        connectWallet();
        setTimeout(updateWalletLoginUI, 350);
      });
    }

    var openPhantomBtn = el('cfg-wallet-open-phantom');
    if (openPhantomBtn) {
      openPhantomBtn.addEventListener('click', function () {
        var errEl = el('cfg-auth-error');
        if (errEl) errEl.style.display = 'none';
        _openPhantomBrowser();
      });
    }

    var walletLoginSubmitBtn = el('cfg-wallet-login-submit');
    if (walletLoginSubmitBtn) {
      walletLoginSubmitBtn.addEventListener('click', function () {
        var errEl = el('cfg-auth-error');
        if (!state.wallet) {
          if (errEl) { errEl.textContent = 'Connect your wallet first.'; errEl.style.display = 'block'; }
          return;
        }
        if (errEl) errEl.style.display = 'none';
        walletLoginSubmitBtn.disabled = true;
        walletLoginSubmitBtn.innerHTML = '<span class="cfg-spinner"></span>Signing in…';
        doLoginWithWallet(state.wallet).catch(function (e) {
          if (errEl) { errEl.textContent = e.message || 'Wallet sign-in failed.'; errEl.style.display = 'block'; }
        }).finally(function () {
          walletLoginSubmitBtn.disabled = false;
          walletLoginSubmitBtn.innerHTML = '&#x2705; Continue With Wallet';
        });
      });
    }

    var emailSubmit = el('cfg-email-login-submit');
    if (emailSubmit) {
      emailSubmit.addEventListener('click', function () {
        var email = (el('cfg-login-email') || {}).value || '';
        var pw    = (el('cfg-login-password') || {}).value || '';
        if (!email || !pw) { setAuthError('Enter your email and password.'); return; }
        setAuthError('');
        emailSubmit.disabled = true; emailSubmit.innerHTML = '<span class="cfg-spinner"></span>Signing in\u2026';
        initSupabase().then(function () { return doLogin(email, pw); }).catch(function (e) {
          setAuthError((e && e.message) || 'Sign-in failed.');
        }).finally(function () { emailSubmit.disabled = false; emailSubmit.innerHTML = 'Sign In'; });
      });
    }
    var emailReg = el('cfg-email-register');
    if (emailReg) {
      emailReg.addEventListener('click', function () {
        var email = (el('cfg-login-email') || {}).value || '';
        var password = (el('cfg-login-password') || {}).value || '';
        if (!email) { setAuthError('Enter your email to create an account.'); return; }
        if (!password || password.length < 6) { setAuthError('Enter a password with at least 6 characters to create your account.'); return; }
        var ack = el('cfg-one-acct'); if (ack && !ack.checked) { setAuthError('Please confirm this will be your only account (one account per person).'); try { el('cfg-one-acct-box').style.borderColor = '#ff6b6b'; } catch (_) {} return; }
        var name = window.prompt('Choose a display name:');
        if (!name) return;
        setAuthError('');
        doRegister(name, email, password).catch(function (e) {
          setAuthError((e && e.message) || 'Could not create account.');
        });
      });
    }
    var forgotBtn = el('cfg-forgot-password');
    if (forgotBtn) {
      forgotBtn.addEventListener('click', function () {
        showResetBox();
      });
    }
    var resetBackBtn = el('cfg-reset-back');
    if (resetBackBtn) {
      resetBackBtn.addEventListener('click', function () {
        hideResetBox();
      });
    }
    var requestCodeBtn = el('cfg-reset-request-code');
    if (requestCodeBtn) {
      requestCodeBtn.addEventListener('click', function () {
        var email = ((el('cfg-reset-email') || {}).value || '').trim();
        var manualBtn = el('cfg-reset-manual');
        if (!email) { setResetStatus('Enter your email first.', true); return; }
        requestCodeBtn.disabled = true;
        requestCodeBtn.innerHTML = '<span class="cfg-spinner"></span>Sending…';
        setResetStatus('');
        doForgotPassword(email).then(function (data) {
          if (data && data.codeSent) {
            setResetStatus('Check your email for a TerraMine reset link. Open it on this device to choose a new password.');
            if (manualBtn) manualBtn.style.display = 'none';
          } else {
            setResetStatus('If email delivery is unavailable, request manual reset help below or contact support.', false);
            if (manualBtn) manualBtn.style.display = 'block';
          }
        }).catch(function (e) {
          setResetStatus((e && e.message) || 'Could not send reset code.', true);
        }).finally(function () {
          requestCodeBtn.disabled = false;
          requestCodeBtn.innerHTML = 'Email Me A Reset Link';
        });
      });
    }
    var manualResetBtn = el('cfg-reset-manual');
    if (manualResetBtn) {
      manualResetBtn.addEventListener('click', function () {
        var email = ((el('cfg-reset-email') || {}).value || '').trim();
        if (!email) { setResetStatus('Enter your email first.', true); return; }
        manualResetBtn.disabled = true;
        manualResetBtn.innerHTML = '<span class="cfg-spinner"></span>Requesting…';
        doRequestManualReset(email).then(function (data) {
          setResetStatus((data && data.message) || 'Manual reset request sent.');
        }).catch(function (e) {
          setResetStatus((e && e.message) || 'Could not request manual reset help.', true);
        }).finally(function () {
          manualResetBtn.disabled = false;
          manualResetBtn.innerHTML = 'Request Manual Reset Help';
        });
      });
    }
    var resetSubmitBtn = el('cfg-reset-submit');
    if (resetSubmitBtn) {
      resetSubmitBtn.addEventListener('click', function () {
        var password = (el('cfg-reset-password') || {}).value || '';
        var confirmPassword = (el('cfg-reset-password-confirm') || {}).value || '';
        if (!password || password.length < 6) { setResetStatus('New password must be at least 6 characters.', true); return; }
        if (password !== confirmPassword) { setResetStatus('New passwords do not match.', true); return; }
        resetSubmitBtn.disabled = true;
        resetSubmitBtn.innerHTML = '<span class="cfg-spinner"></span>Saving…';
        doSetNewPassword(password).catch(function (e) {
          setResetStatus((e && e.message) || 'Could not reset password.', true);
        }).finally(function () {
          resetSubmitBtn.disabled = false;
          resetSubmitBtn.innerHTML = 'Save New Password &amp; Play';
        });
      });
    }
    // Recovery form (opened from the emailed reset link).
    _showRecoveryFormImpl = function () {
      var box = el('cfg-reset-box'); if (box) box.style.display = 'block';
      var req = el('cfg-reset-request-part'); if (req) req.style.display = 'none';
      var np = el('cfg-reset-new-part'); if (np) np.style.display = 'block';
      setAuthError(''); setResetStatus('');
      var pw = el('cfg-reset-password'); if (pw) { try { pw.focus(); } catch (_) {} }
    };
    window.addEventListener('focus', updateWalletLoginUI);
    updateWalletLoginUI();
    updatePhantomLaunchUI();
  }

  var _showRecoveryFormImpl = null;
  function showLoginModal() { var o = el('cfg-login-overlay'); if (o) o.style.display = 'flex'; }
  function hideLoginModal() { var o = el('cfg-login-overlay'); if (o) o.style.display = 'none'; }

  /* =========================================================================
   *  HUD
   * ========================================================================= */
  /* =========================================================================
   *  HUD UPDATE
   * ========================================================================= */

  /**
   * Update just the OKK chip in the HUD based on wallet state.
   * Called independently so the chip updates even before a player logs in.
   */
  /** Energy to show everywhere (map HUD, profile, camp): the server balance plus Energy the 3D camp / caves have
   *  earned or spent but not yet settled (tmCampPending_<uid>, settled every ~20 s by /camp/settle).
   *  The camp HUD shows the same sum, so the numbers match wherever you look. */
  function _campPendingTm(p) {
    p = p || state.player; if (!p || !p.userId) return 0;
    try { var v = global.CFGMine3D && global.CFGMine3D.pendingTm && global.CFGMine3D.pendingTm(p.userId); if (v != null && isFinite(v)) return Number(v); } catch (_) {}
    try { var pd = JSON.parse(localStorage.getItem('tmCampPending_' + p.userId) || 'null'); return pd ? safeNum(pd.pending) : 0; } catch (_) { return 0; }
  }
  function displayTm(p) { p = p || state.player; return p ? Math.max(0, safeNum(p.arayaEnergyBalance) + _campPendingTm(p)) : 0; }
  setInterval(function () { try { if (state.player) updateOKKChip(); } catch (_) {} }, 5000);   // pending camp Energy settles in the background

  function updateOKKChip() {
    var ov = el('cfg-okk-val');
    var p  = state.player;
    if (!ov) return;
    if (p && p.userId) {
      var pend = _campPendingTm(p), shown = displayTm(p);
      // a small green "+⚡" pops off the balance whenever Energy comes in (replaces repeated pop-ups)
      if (state._tmShownFor === p.userId && isFinite(state._tmShown) && shown - state._tmShown >= 0.01) _energyFloat(ov, shown - state._tmShown);
      state._tmShownFor = p.userId; state._tmShown = shown;
      ov.textContent = fmtTm(shown) + ' Energy';
      ov.title = Math.abs(pend) >= 0.01 ? 'Includes ' + (pend > 0 ? '+' : '') + pend.toFixed(2) + ' Energy from your 3D camp that is still being settled' : '';
    } else if (!state.wallet) {
      ov.textContent = 'Connect Wallet';
    } else if (state.walletOKK === undefined) {
      ov.textContent = '…';
    } else if (state.walletOKK === null) {
      // Fetch failed — fall back to in-game balance if player exists, else show wallet address short form
      ov.textContent = p ? fmtGold(p.arayaEnergyBalance || 0) + ' Energy' : '⚠️ Energy';
    } else {
      ov.textContent = state.walletOKK.toLocaleString(undefined, { maximumFractionDigits: 4 }) + ' Energy';
    }
  }

  /** Green "+amount ⚡" that rises off the Energy balance chip and fades. */
  function _energyFloat(anchor, amt) {
    try {
      var r = anchor.getBoundingClientRect(); if (!r.width) return;
      var f = document.createElement('div');
      f.textContent = '+' + (amt >= 100 ? Math.round(amt).toLocaleString() : amt >= 1 ? amt.toFixed(1) : amt.toFixed(2)) + ' ⚡';
      f.style.cssText = 'position:fixed;z-index:100800;pointer-events:none;font:800 13px system-ui;color:#7cff9b;text-shadow:0 0 6px rgba(0,0,0,.9),0 0 10px rgba(124,255,155,.45);'
        + 'left:' + Math.round(r.left + r.width / 2) + 'px;top:' + Math.round(r.bottom + 2) + 'px;transform:translate(-50%,0);transition:transform 1.6s ease-out,opacity 1.6s ease-in;opacity:1';
      document.body.appendChild(f);
      requestAnimationFrame(function () { requestAnimationFrame(function () { f.style.transform = 'translate(-50%,18px)'; f.style.opacity = '0'; }); });
      setTimeout(function () { f.remove(); }, 1800);
    } catch (_) {}
  }

  function updateHUD() {
    var p = state.player;
    var ov = el('cfg-okk-val');
    // Always update the OKK chip regardless of player login state
    if (ov) updateOKKChip();
    if (!p) return;
    var gv = el('cfg-gold-val');
    var xv = el('cfg-xp-val');
    var lb = el('cfg-level-badge');
    var mb = el('cfg-member-badge');
    if (gv) gv.textContent = fmtGold(p.gold || 0);
    if (!state._earnEst && /^sb_/.test(String(p.userId || '')) && (!state._earnEstAt || Date.now() - state._earnEstAt > 60000)) { try { _loadEarnEstimate(); } catch (_) {} }
    // 🕵️ secret sites: check on sign-in and whenever the player gains a plot (a new purchase may uncover a secret)
    var nPl = Math.max(safeNum(p.plotCount), Array.isArray(p.myPlots) ? p.myPlots.length : 0);
    if (/^sb_/.test(String(p.userId || '')) && (state._secretsPlots == null || nPl > state._secretsPlots) && (!state._secretsAt || Date.now() - state._secretsAt > 8000)) { state._secretsPlots = nPl; setTimeout(_secretsCheck, 1500); }
    else if (state._secretsPlots == null || nPl < state._secretsPlots) state._secretsPlots = nPl;
    if (xv) xv.textContent = fmtGold(_ownedPlotsXP(p));
    if (lb) lb.textContent = 'Lv.' + (p.level || 1);
    // Show/hide member badge
    if (mb) mb.style.display = 'none';
    // members: the Profile tab icon becomes a crown (the header badge was crowding out the Energy balance on phones)
    var pti = document.querySelector('#cfg-tab-profile .cfg-tab-icon');
    if (pti) { var mem = isMemberActive(p.membership); pti.innerHTML = mem ? '&#x1F451;' : '&#x1F464;'; pti.title = mem ? 'Member' : ''; }
  }

  /* =========================================================================
   *  NAVIGATION
   * ========================================================================= */
  function onNavTab(tab) {
    document.querySelectorAll('.cfg-nav-tab').forEach(function (t) { t.classList.remove('active'); });
    var activeEl = el('cfg-tab-' + tab);
    if (activeEl) activeEl.classList.add('active');
    try { localStorage.setItem(LAST_PANEL_KEY, tab); } catch (e) { /* ignore */ }
    if (tab === 'map') { hideAllPanels(); return; }
    showPanel(tab);
  }

  function showPanel(name) {
    hideAllPanels();
    if (name === 'market' && window.TMMarket && typeof window.TMMarket.open === 'function') { state.activePanel = 'market'; window.TMMarket.open(); return; }
    if (window.TMMarket && window.TMMarket.isOpen && window.TMMarket.isOpen()) window.TMMarket.close();
    state.activePanel = name;
    var p = el('cfg-' + name + '-panel');
    if (!p) return;
    renderPanel(name);
    requestAnimationFrame(function () { p.classList.add('open'); });
  }

  function hideAllPanels() {
    ['mine', 'market', 'builderbacks', 'rankings', 'profile', 'plot-info', 'okk', 'auto-mine', 'travel', 'drones', 'prospects', 'specimens', 'social', 'investments'].forEach(function (id) {
      var p = el('cfg-' + id + '-panel');
      if (p) p.classList.remove('open');
    });
    state.activePanel = null;
    // Stop chat polling when any panel closes
    if (_chatPollTimer) { clearInterval(_chatPollTimer); _chatPollTimer = null; }
  }

  /** (2026-10-16) Re-draw whatever panel is open, keeping its scroll position — call after any action that changes data,
   *  so the player sees the result straight away instead of after a page refresh or re-opening the tab. */
  function refreshOpenPanel() {
    var pi = el('cfg-plot-info-panel');
    if (pi && pi.classList.contains('open') && pi.getAttribute('data-pid')) { _refreshPlotInfo(pi); }
    // rankings/social host player profiles & lists with their own state — never redraw them from under the player
    var name = state.activePanel; if (!name || /^(market|plot-info|okk|rankings|social)$/.test(name)) return;
    if (name === 'specimens') { try { var gt = state._gemActiveTab || 'rough'; state._gemTabCache = {}; renderGemsTabContent(gt); } catch (_) {} return; }   // only the open tab's content, in place   // the Energy wallet re-draws itself
    var p = el('cfg-' + name + '-panel'); if (!p || !p.classList.contains('open')) return;
    _keepView(p, function () { renderPanel(name); });
  }
  /** Re-draw a panel without losing the scroll position, open <details> sections, or a field being typed in. */
  function _keepView(p, draw) {
    if (p.querySelector('input:focus,textarea:focus,select:focus')) return;   // don't yank the keyboard away mid-typing
    if (document.querySelector('.cfg-confirm-open,[data-busy="1"]')) return;
    var b = p.querySelector('.cfg-panel-body'), y = b ? b.scrollTop : 0, y2 = p.scrollTop;
    var opened = []; p.querySelectorAll('details').forEach(function (d, i) { if (d.open) opened.push(i); });
    _redrawQuietUntil = Date.now() + 3000;   // requests the re-drawn panel makes on its own don't count as player actions
    try { draw(); } catch (_) { return; }
    var b2 = p.querySelector('.cfg-panel-body'); if (b2) b2.scrollTop = y; p.scrollTop = y2;
    var ds = p.querySelectorAll('details'); opened.forEach(function (i) { if (ds[i]) ds[i].open = true; });
    requestAnimationFrame(function () { var b3 = p.querySelector('.cfg-panel-body'); if (b3) b3.scrollTop = y; p.scrollTop = y2; });
  }
  var _plotInfoBusy = false;
  function _refreshPlotInfo(pi) {
    if (_plotInfoBusy) return; var pid = pi.getAttribute('data-pid'); _plotInfoBusy = true;
    apiGet('/plot/' + encodeURIComponent(pid) + '/info').then(function (d) {
      _plotInfoBusy = false;
      if (!d || !d.ok || !d.plot || !pi.classList.contains('open') || pi.getAttribute('data-pid') !== pid) return;
      var pl = state.plots[pid] = Object.assign(state.plots[pid] || {}, d.plot, { plotId: pid, id: pid, _verified: true });
      _keepView(pi, function () { showPlotInfo(pl); });
    }).catch(function () { _plotInfoBusy = false; });
  }

  function renderPanel(name) {
    if (name === 'mine')          return renderMinePanel();
    if (name === 'market')        return renderMarketPanel();
    if (name === 'builderbacks')  return renderBuilderBacksPanel();
    if (name === 'rankings')      return renderRankingsPanel();
    if (name === 'profile')       return renderProfilePanel();
    if (name === 'okk')           return renderOKKPanel();
    if (name === 'auto-mine')     return renderAutoMinePanel();
    if (name === 'travel')        return renderTravelPanel();
    if (name === 'drones')        return renderDronesPanel();
    if (name === 'prospects')     return renderProspectsPanel();
    if (name === 'specimens')     return renderSpecimensPanel();
    if (name === 'social')        return renderSocialPanel();
    if (name === 'investments')   return renderInvestmentsPanel();
  }

  /* =========================================================================
   *  MINE PANEL
   * ========================================================================= */
  function renderMinePanel() {
    var panel = el('cfg-mine-panel');
    if (!panel) return;
    var p = state.player;
    _refreshOkkRatesIfNeeded();
    var myPlots = _ownedPlotEntries(p);

    // Load water lines on map (background, cached)
    if (p) loadWaterLinesOnMap();

    // Storage status banner
    var storageLevel = p ? (p.storageLevel || 1) : 1;
    var STORAGE_CAPS = [0, 5000, 25000, 100000, 1000000, 5000000, 25000000, 100000000, 500000000, 2500000000, 1e15];
    var goldCap = (p && safeNum(p.goldCap)) || STORAGE_CAPS[storageLevel] || 5000;
    var gold    = p ? safeNum(p.gold) : 0;
    var storagePct = Math.min(100, Math.round(gold / goldCap * 100));
    var storageColor = storagePct >= 95 ? '#ff4444' : storagePct >= 75 ? '#ffa500' : '#32cd32';
    var storageBar = '<div style="margin-bottom:10px;padding:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,215,0,0.15);border-radius:8px;">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">'
      + '<span style="color:#888;font-size:11px;">&#x1F4E6; Gold Storage (Tier ' + storageLevel + ')</span>'
      + '<span style="color:' + storageColor + ';font-size:11px;font-weight:700;">' + fmtGold(gold) + ' / ' + (goldCap >= 1e14 ? '&#x221E;' : fmtGold(goldCap)) + '</span>'
      + '</div>'
      + '<div style="height:6px;background:rgba(255,255,255,0.1);border-radius:3px;overflow:hidden;">'
      + '<div style="height:100%;width:' + storagePct + '%;background:' + storageColor + ';border-radius:3px;transition:width 0.3s;"></div>'
      + '</div>'
      + (storagePct >= 95
        ? '<div style="color:#ff4444;font-size:10px;margin-top:4px;">⚠️ Storage almost full! <a href="#" onclick="window.cfgGame._openPf(\'upkeep\');return false" style="color:#ffd86b">Upgrade storage →</a></div>'
        : '')
      + '</div>';

    var rows = '';
    // Filter out any null/undefined/non-object entries that could cause TypeError
    var allPlots = Array.isArray(myPlots) ? myPlots.filter(_isValidPlotEntry) : [];
    // ── sort & filter (remembered on this device) ──
    var PS = state._plotSort || (function () { try { return JSON.parse(localStorage.getItem('tm_plot_sort') || 'null'); } catch (_) { return null; } })() || {};
    PS = { by: PS.by || 'value', type: PS.type || 'all', terrain: PS.terrain || 'all', q: PS.q || '', auto: !!PS.auto, show: PS.show || 30 };
    state._plotSort = PS;
    var _pvMemo = {}, _mlMemo = {};   // (perf 2026-10-21) each plot's value / mine level is worked out once per render, not on every sort comparison
    var _pv = function (pl) { var k = pl.plotId || pl.id; if (_pvMemo[k] == null) _pvMemo[k] = computePlotValue(pl) || 0; return _pvMemo[k]; };
    var _rgn = function (pl) { return String(plotRegionName(pl)); };
    var _riv = function (pl) { return pl.isRiver === true || (pl.isRiver == null && isRiverPlotClient(pl.lat, pl.lng)); };
    var _isAuto = function (pl) { var id = pl.plotId || pl.id; return !!(p && p.autoMiningPlots && p.autoMiningPlots.indexOf(id) !== -1); };
    var validPlots = allPlots.filter(function (pl) {
      if (PS.type !== 'all' && (pl.type || 'free') !== PS.type) return false;
      if (PS.terrain === 'river' && !(_riv(pl) || pl.isOcean)) return false;
      if (PS.terrain === 'land' && (_riv(pl) || pl.isOcean)) return false;
      if (PS.auto && !_isAuto(pl)) return false;
      if (PS.q) { var hay = (String(pl.plotId || pl.id) + ' ' + _rgn(pl) + ' ' + (pl.type || '') + ' ' + (pl.nickname || '')).toLowerCase(); if (hay.indexOf(PS.q.toLowerCase()) < 0) return false; }
      return true;
    });
    var _ml = function (pl) { var k = pl.plotId || pl.id; if (_mlMemo[k] != null) return _mlMemo[k]; var sv = null; try { sv = _mineSave(k); } catch (_) {} return (_mlMemo[k] = sv ? safeNum(sv.level) * 1e6 + safeNum(sv.xp) : 0); };   // 3D mine level, then XP
    var SORTS = {
      value:   function (a, b) { return _pv(b) - _pv(a); },
      minelvl: function (a, b) { return _ml(b) - _ml(a); },
      score:   function (a, b) { return safeNum(b.mineralScore) - safeNum(a.mineralScore); },
      gain:    function (a, b) { var pa = _plotPricePaid(a) || 1, pb = _plotPricePaid(b) || 1; return (_pv(b) / pb) - (_pv(a) / pa); },
      tier:    function (a, b) { return safeNum(b.upgradeTier || 1) - safeNum(a.upgradeTier || 1); },
      type:    function (a, b) { var o = { premium: 0, hotspot: 1, historic: 2, free: 3 }; return (o[a.type] || 3) - (o[b.type] || 3); },
      region:  function (a, b) { return _rgn(a).localeCompare(_rgn(b)); },
      newest:  function (a, b) { return String(b.claimedAt || '').localeCompare(String(a.claimedAt || '')); },
      oldest:  function (a, b) { return String(a.claimedAt || '').localeCompare(String(b.claimedAt || '')); },
      auto:    function (a, b) { return (_isAuto(b) ? 1 : 0) - (_isAuto(a) ? 1 : 0); },
      reserve: function (a, b) { var ra = a.valuation && a.valuation.reserve ? a.valuation.reserve.pitPct : 100, rb = b.valuation && b.valuation.reserve ? b.valuation.reserve.pitPct : 100; return rb - ra; },
    };
    validPlots.sort(SORTS[PS.by] || SORTS.value);
    var totalValue = allPlots.reduce(function (t, pl) { return t + _pv(pl); }, 0);
    var totalPaid = allPlots.reduce(function (t, pl) { return t + (_plotPricePaid(pl) || 0); }, 0);
    var opt = function (v, label, cur) { return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + label + '</option>'; };
    var sortBar = '<div style="position:sticky;top:-4px;z-index:3;background:rgba(14,10,6,.97);padding:6px 0 8px;margin-bottom:6px;border-bottom:1px solid rgba(255,215,0,.12);">'
      + '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">'
      + '<input class="cfg-input" style="margin:0;flex:1;min-width:110px;padding:6px 8px;font-size:12px;" placeholder="&#x1F50E; Search plots" value="' + escapeHtml(PS.q) + '" oninput="window.cfgGame._plotSort(\'q\', this.value)"/>'
      + '<select class="cfg-input" style="margin:0;width:auto;padding:6px;font-size:12px;" onchange="window.cfgGame._plotSort(\'by\', this.value)">'
      + opt('value', 'Value ↓', PS.by) + opt('minelvl', 'Mine level ↓', PS.by) + opt('gain', 'Gain vs paid ↓', PS.by) + opt('score', 'Mineral score ↓', PS.by) + opt('tier', 'Upgrade tier ↓', PS.by) + opt('type', 'Plot type', PS.by)
      + opt('region', 'Region A–Z', PS.by) + opt('reserve', 'Reserve left ↓', PS.by) + opt('auto', 'Auto-mining first', PS.by) + opt('newest', 'Newest', PS.by) + opt('oldest', 'Oldest', PS.by) + '</select>'
      + '</div><div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:5px;">'
      + '<select class="cfg-input" style="margin:0;width:auto;padding:5px;font-size:11px;" onchange="window.cfgGame._plotSort(\'type\', this.value)">' + opt('all', 'All types', PS.type) + opt('premium', 'Premium', PS.type) + opt('hotspot', 'Hotspot', PS.type) + opt('historic', 'Historic', PS.type) + opt('free', 'Basic', PS.type) + '</select>'
      + '<select class="cfg-input" style="margin:0;width:auto;padding:5px;font-size:11px;" onchange="window.cfgGame._plotSort(\'terrain\', this.value)">' + opt('all', 'Water + land', PS.terrain) + opt('river', '&#x1F30A; Water (river &amp; ocean)', PS.terrain) + opt('land', '&#x26F0;&#xFE0F; Land', PS.terrain) + '</select>'
      + '<label style="font-size:11px;color:#ccc;display:flex;align-items:center;gap:4px;"><input type="checkbox"' + (PS.auto ? ' checked' : '') + ' onchange="window.cfgGame._plotSort(\'auto\', this.checked)"> Auto-mining only</label>'
      + '<span style="margin-left:auto;font-size:11px;color:#aaa;">' + validPlots.length + ' shown · worth <b style="color:#ffd700;">' + fmtGold(totalValue) + '</b>' + (totalPaid ? ' · paid ' + fmtGold(totalPaid) : '') + '</span>'
      + '</div></div>';
    var shownPlots = validPlots.slice(0, PS.show);
    if (allPlots.length === 0) {
      rows = '<div style="text-align:center;color:#888;padding:30px 0;">No plots yet &mdash; go claim some on the map! &#x1F5FA;&#xFE0F;</div>';
    } else if (validPlots.length === 0) {
      var rowsList = '<div style="text-align:center;color:#888;padding:20px 0;">No plots match these filters.</div>';
      rows = sortBar + '<div id="cfg-plot-list">' + rowsList + '</div>';
    } else {
      var rowsList = shownPlots.map(function (plot) {
        var pid        = plot.plotId || plot.id || plot;
        var region     = escapeHtml(plotRegionName(plot));
        var score      = plot.mineralScore != null ? plot.mineralScore : '?';
        var _val       = _pv(plot), _paid = _plotPricePaid(plot);
        var _gainPct   = _paid ? Math.round((_val - _paid) / _paid * 100) : null;
        var valueRow   = '<div class="cfg-plot-meta" style="color:#ffd86b;">&#x1F4B9; Value <b>' + fmtGold(_val) + '</b> gold'
          + (_paid ? ' &middot; paid ' + fmtGold(_paid) + ' <span style="color:' + (_gainPct >= 0 ? '#7cff9b' : '#ff8a80') + ';">(' + (_gainPct >= 0 ? '+' : '') + _gainPct + '%)</span>' : '')
          + (plot.valuation && plot.valuation.reserve ? ' &middot; surface pit ' + plot.valuation.reserve.pitPct + '%' : '') + '</div>';
        var isAuto     = p && p.autoMiningPlots && p.autoMiningPlots.indexOf(pid) !== -1;
        var safePidDisplay = sanitizeId(pid);
        var isRiverPlot = plot.isRiver === true
          || (plot.isRiver == null && isRiverPlotClient(plot.lat, plot.lng));
        var mineralHint = getMineralHint(plotRegion(plot), plot.mineralScore, plot.isRiver);
        var upgradeTier = plot.upgradeTier || 1;
        var upgradeNames = ['', 'Basic', 'Improved', 'Advanced', 'Premium'];
        var upgradeName  = upgradeNames[upgradeTier] || 'Basic';
        var upgradeTag   = '<span style="font-size:10px;color:#aaa;margin-left:6px;">· Tier ' + upgradeTier + ' (' + upgradeName + ')</span>';

        // Terrain badge
        var isOceanPlot = plot.isOcean === true;
        var terrainBadge = isOceanPlot ? '<span style="font-size:10px;color:#4fc3ff;margin-left:6px;">· &#x1F30A; Ocean</span>' : isRiverPlot
          ? '<span style="font-size:10px;color:#00dcff;margin-left:6px;">· &#x1F30A; River</span>'
          : '<span style="font-size:10px;color:#c8a46e;margin-left:6px;">· &#x26F0;&#xFE0F; Land</span>';

        // Water line status for land plots
        var waterLineInfo = '';
        var hasWaterLine  = false;
        if (isOceanPlot) {
          // ocean plots: a shore power cable instead of a water line
          waterLineInfo = '<div class="cfg-pc-water">' + (plot.powerLine
            ? '<div style="color:#7fd8ff;font-size:11px;font-weight:700">&#x26A1; Shore power cable active — ' + plot.powerLine.distKm + ' km from the coast · +25% idle, faster dredging</div>'
            : '<div style="color:#888;font-size:11px;font-weight:700;margin-bottom:4px;">&#x26A1; No power cable</div><div style="color:#999;font-size:10px;margin-bottom:6px;">Run an electric cable out from the nearest coast to power the dredge barge: <b>+25% idle, faster dredging</b>. The further offshore, the more it costs.</div>'
              + '<span data-wlq="' + escapeHtml(String(pid)) + '" style="font-size:10px;color:#888">Measuring distance to shore…</span>') + '</div>';
        } else if (!isRiverPlot) {
          var pidStr = String(pid);
          hasWaterLine = state.waterLines && state.waterLines.some(function(l) { return l.plotId === pidStr; });
          if (hasWaterLine) {
            var wl = state.waterLines.find(function(l) { return l.plotId === pidStr; });
            waterLineInfo = '<div class="cfg-pc-water">'
              + '<div style="color:#32cd32;font-size:11px;font-weight:700;margin-bottom:4px;">&#x1F4A7; Water Line Active — +50% digging, +25% idle, dredge enabled</div>'
              + '<div style="color:#aaa;font-size:10px;">' + (wl ? wl.distKm + ' km from ' + (wl.riverName || 'river') : '') + '</div>'
              + '<button class="cfg-btn" style="font-size:10px;padding:4px 10px;color:#ff8888;margin-top:6px;" '
              + 'onclick="window.cfgGame._removeWaterLine(\'' + sanitizeId(pid) + '\')">Remove (50% refund)</button>'
              + '</div>';
          } else {
            waterLineInfo = '<div class="cfg-pc-water">'
              + '<div style="color:#888;font-size:11px;font-weight:700;margin-bottom:4px;">&#x1F6B1; No Water Line</div>'
              + '<div style="color:#999;font-size:10px;margin-bottom:6px;">A water line pipes river water to this land plot: <b>+50% digging &amp; panning gold, +25% idle/auto-mining</b>, and lets the Mini Dredge work here. Adds 90% of its cost to the plot value.</div>'
              + '<span data-wlq="' + escapeHtml(String(pid)) + '" style="font-size:10px;color:#888">Checking distance to water…</span>'
              + '</div>';
          }
        }

        return '<div class="cfg-plot-card">'
          // ── Header: ID, tier, terrain ──────────────────────────────────
          + '<div class="cfg-pc-head" role="button" tabindex="0" title="Open plot details" style="cursor:pointer;" onclick="window.cfgGame._openPlotFromMine(\'' + sanitizeId(pid) + '\')">'
          + '<div class="cfg-plot-id">&#x1F4CD; Plot ' + String(safePidDisplay).slice(-14) + upgradeTag + terrainBadge + ' <span style="float:right;font-size:11px;color:#7fd8ff;font-weight:600;">Details &rsaquo;</span></div>'
          + '<div class="cfg-plot-meta">' + region + ' &middot; Score: ' + score + ' &middot; ' + mineralHint + '</div>'
          + valueRow + '</div>'
          + '<div data-ladder="' + escapeHtml(String(pid)) + '" style="cursor:pointer" onclick="window.cfgGame._openPlotFromMine(\'' + sanitizeId(pid) + '\')"></div>'
          // ── Status / action row ────────────────────────────────────────
          + '<div class="cfg-pc-badges">'
          + '<span class="cfg-plot-state-badge state-owned">owned</span>'
          + (isAuto ? '<span style="color:#32cd32;font-size:11px;font-weight:700;">&#x26A1; Auto</span>' : '')
          + '<button class="cfg-locate-btn" onclick="window.cfgGame._openPlotFromMine(\'' + sanitizeId(pid) + '\')">&#x1F4CB; Details</button>'
          + '<button class="cfg-locate-btn" onclick="window.cfgGame._locatePlot(\'' + sanitizeId(pid) + '\')">&#x1F5FA;&#xFE0F; Map</button>'
          + '<button class="cfg-locate-btn" style="border-color:rgba(255,182,39,.6);color:#ffd86b;font-weight:700;" onclick="window.cfgGame._enterMine3D(\'' + sanitizeId(pid) + '\')">&#x26CF;&#xFE0F; Enter 3D</button>'
          + '</div>'
          // ── Water line (land only) ─────────────────────────────────────
          + waterLineInfo
          // ── Town stats + idle forecast ─────────────────────────────────
          + _townStatsHtml(pid)
          // ── Enter 3D Mine ──────────────────────────────────────────────
          + '<button class="cfg-pc-enter" onclick="window.cfgGame._enterMine3D(\'' + sanitizeId(pid) + '\')">&#x26CF;&#xFE0F; Enter Mine (3D)</button>'
          + '</div>';
      }).join('')
      + (validPlots.length > shownPlots.length ? '<button class="cfg-btn" style="width:100%;margin:6px 0 10px;" onclick="window.cfgGame._plotSort(\'show\', ' + (PS.show + 30) + ')">Show more (' + (validPlots.length - shownPlots.length) + ' left)</button>' : '');
      rows = sortBar + '<div id="cfg-plot-list">' + rowsList + '</div>';
    }
    // (2026-10-16) typing in the search box only refreshes the list — the box keeps focus, so the phone keyboard stays up
    if (state._plotListOnly && rowsList != null && el('cfg-plot-list')) { state._plotListOnly = false; el('cfg-plot-list').innerHTML = rowsList; startCooldownTimers(); _fillLadders(panel); return; }
    state._plotListOnly = false;
    var toolsBlock = '<details id="cfg-field-tools" style="margin:0 0 10px;"' + (state._fieldToolsOpen ? ' open' : '') + ' ontoggle="window.cfgGame._fieldToolsToggled(this)">'
      + '<summary class="cfg-section-label" style="cursor:pointer;">&#x1F9F0; Field Tools &mdash; ' + (function () { var n = ((p && p.tools) || []).length; return n > 1 ? 'all ' + n + ' tools working (boosts stack)' : n === 1 ? escapeHtml((state.tools && state.tools[p.tools[0]] && state.tools[p.tools[0]].name) || p.tools[0]) : 'Gold Pan'; })() + '</summary>'
      + '<div style="font-size:11px;color:#aaa;margin:4px 0 8px;">The tool you equip sets the gold per dig/pan on your <b>map</b> plots and the rate of auto-mining. Better tools earn more gold <b>per hour</b> (pan 1× → excavator 8×) on <b>every</b> plot you own. Tools inside your 3D camps (drills, sluice, workers) are separate and upgraded in the camp.</div>'
      + '<div id="cfg-field-tools-body">' + (state._fieldToolsHtml || '<span class="cfg-spinner" style="display:block;margin:10px auto;"></span>') + '</div>'
      + '</details>';

    panel.innerHTML = '<div class="cfg-panel-header">'
      + '<span class="cfg-panel-title">&#x26CF;&#xFE0F; My Plots <span style="font-size:12px;font-weight:400;color:#aaa;">(' + validPlots.length + (p && p.plotCount && p.plotCount > validPlots.length ? ' of ' + p.plotCount : '') + ')</span></span>'
      + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
      + '</div><div class="cfg-panel-body">' + _mineHubHtml(p, allPlots.length)
      + storageBar
      + (allPlots.length ? _allMinesAnalyticsHtml(allPlots) : '')
      + (allPlots.length ? (setTimeout(function () { _loadIdleBreakdown('cfg-idle-bd-mine'); }, 0), '<div id="cfg-idle-bd-mine" style="margin-bottom:10px;"></div>') : '')
      + toolsBlock
      + '<button class="cfg-btn" style="width:100%;margin-bottom:10px;background:rgba(180,0,255,0.12);border-color:rgba(180,0,255,0.4);color:#c060ff;" onclick="window.cfgGame._showPanel(\'investments\')">&#x1F4C8; My Investments</button>'
      + rows
      + '</div>';

    startCooldownTimers();
    _fillLadders(panel);
    if (!state._fieldToolsHtml || state._fieldToolsStale) { state._fieldToolsStale = false; try { _loadFieldTools(); } catch (_) {} }
  }

  /** Each plot card gets its development progress bar + the one thing to focus on next (game-api /develop/ladder, cached 60 s). */
  function _fillLadders(panel) {
    var p = state.player; if (!p || !global.TMDevelop || !global.TMDevelop.ladderMini) return;
    var paint = function (d) { (panel || document).querySelectorAll('[data-ladder]').forEach(function (el2) { var L = d && d.plots && d.plots[el2.getAttribute('data-ladder')]; el2.innerHTML = L ? global.TMDevelop.ladderMini(L) : ''; }); };
    if (state._ladder && Date.now() - state._ladder.at < 60000) { paint(state._ladder.d); return; }
    apiGet('/develop/ladder?userId=' + encodeURIComponent(p.userId)).then(function (d) { state._ladder = { at: Date.now(), d: d }; paint(d); }).catch(function () {});
  }
  /** Why every owned plot is or isn't earning idle gold (server /auto-mine/breakdown) — Ryan 2026-10-13 */
  function _loadIdleBreakdown(boxId) {
    var p = state.player; if (!p || !p.userId) return;
    var paint = function (d) { var box = el(boxId); if (!box || !d || !d.ok) return; var R = d.reasons || {};
      var row = function (icon, label, n, tip) { return n ? '<div style="display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.05)"><span>' + icon + ' ' + label + (tip ? '<br><span style="color:#888;font-size:10px">' + tip + '</span>' : '') + '</span><b>' + Number(n).toLocaleString() + '</b></div>' : ''; };
      box.innerHTML = '<details style="padding:9px 10px;border-radius:10px;border:1px solid rgba(255,216,107,.3);background:rgba(255,216,107,.04);"' + (global.cfgGame && global.cfgGame._idleBdOpen ? ' open' : '') + ' ontoggle="window.cfgGame && (window.cfgGame._idleBdOpen = this.open)">'
        + '<summary style="cursor:pointer;color:#ffd86b;font-weight:800;font-size:13px;">⛏️ Map auto-mining — ' + Number(R.earning || 0).toLocaleString() + ' of ' + Number(d.owned).toLocaleString() + ' plots earning · ~' + fmtGold(d.netPerDay) + ' 💰/day net</summary>'
        + (d.atCap ? '<div style="margin:8px 0;padding:8px;border-radius:8px;background:rgba(255,80,80,.12);color:#ff9a9a;font-size:12px">🚫 <b>Gold storage is full</b> (' + fmtGold(d.gold) + ' / ' + fmtGold(d.goldCap) + ') — every plot pauses until you spend gold or upgrade storage. Skipped ' + Number(d.capSkipsToday || 0).toLocaleString() + ' pay-outs today.</div>' : (d.capSkipsToday ? '<div style="margin:8px 0;font-size:11px;color:#ffb340">⚠️ Storage was full earlier today — ' + Number(d.capSkipsToday).toLocaleString() + ' plot pay-outs were skipped.</div>' : ''))
        + '<div style="font-size:12px;margin-top:6px">'
        + row('🟢', 'Earning (auto-mining)', R.earning || 0)
        + row('⏸️', 'Switched off by you', R.switchedOff, 'turn back on in the plot or with Auto-mine all')
        + row('🪨', 'Worked out', R.workedOut, 'build a Stamp Mill / Headframe or sell on the market')
        + row('🌊', 'Ocean plots without an Ocean Dredge', R.ocean)
        + row('⛽', 'Would cost more fuel than they earn', R.unprofitable, 'better tool, upgrades or develop the plot')
        + row('⚪', 'Not switched on yet', R.notOn, d.member ? 'tap Auto-mine all' : 'non-members have ' + d.slots + ' auto-mining slots — buy slots or become a member to run every plot')
        + '</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px;font-size:11px">'
        + '<div>Gross/day<br><b style="color:#ffd86b">' + fmtGold(d.grossPerDay) + ' 💰</b></div><div>Fuel/day<br><b style="color:#ff9a6b">−' + fmtGold(d.fuelPerDay) + ' 💰</b></div><div>Today<br><b style="color:#ffd86b;white-space:nowrap">' + fmtGold(d.todayGold) + ' 💰</b> <span style="color:#888">gold</span><br><b style="color:#7cff9b;white-space:nowrap">' + fmtTm(d.todayTm) + ' ⚡</b> <span style="color:#888">Energy</span></div></div>'
        + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="cfg-btn" style="flex:1;min-width:120px;font-size:11px;padding:7px" onclick="window.cfgGame._openFuelStorage()">⛽ Add fuel (' + fmtGold(d.fuelReserve) + ' in tank)</button><button class="cfg-btn" style="flex:1;min-width:120px;font-size:11px;padding:7px" onclick="window.cfgGame._openFuelStorage()">🏦 Upgrade gold storage (' + fmtGold(d.gold) + ' / ' + fmtGold(d.goldCap) + ')</button>' + (window.TMDevelop && window.TMDevelop.fuel ? '<button class="cfg-btn" style="flex:1;min-width:120px;font-size:11px;padding:7px" onclick="window.TMDevelop.fuel()">📋 Fuel &amp; running costs</button>' : '') + '</div>'
        + '<div style="font-size:11px;color:#9a8f7a;margin-top:6px">3D camps (above) earn ⚡ Energy only where you have set up a camp with workers. Map auto-mining earns gold on <b>every</b> plot that is switched on — no workers or development needed; developing a plot and better tools raise its rate. Energy from auto-mining is limited by your daily Energy allowance and fuel tank.</div>'
        + (d.top && d.top.length ? '<div style="font-size:11px;color:#ccc;margin-top:6px">Best plots: ' + d.top.slice(0, 5).map(function (t) { return escapeHtml(String(t.id).slice(-8)) + ' ' + fmtGold(t.perDay) + '/day'; }).join(' · ') + '</div>' : '')
        + '</details>'; };
    if (state._idleBd && Date.now() - state._idleBd.at < 60000) paint(state._idleBd.d);
    apiGet('/auto-mine/breakdown?userId=' + encodeURIComponent(p.userId)).then(function (d) { state._idleBd = { at: Date.now(), d: d }; paint(d); }).catch(function () {});
  }
  /** Combined idle analytics over every owned plot's 3D camp (+ 2D auto-mining). */
  /** every camp saved to the cloud (any device) — the profile counted only this device's camps before (bug 2026-10-21) */
  function _loadCampSummary() {
    var p = state.player; if (!p || (state._campSum && Date.now() - state._campSum.at < 60000) || state._campSumBusy) return;
    state._campSumBusy = true;
    apiGet('/camps/summary?userId=' + encodeURIComponent(p.userId)).then(function (d) { state._campSum = { at: Date.now(), d: d };
      var box = el('cfg-all-mines'); if (box && box._plots) { var tmp = document.createElement('div'); tmp.innerHTML = _allMinesAnalyticsHtml(box._plots); var nb = tmp.firstChild; nb._plots = box._plots; box.parentNode.replaceChild(nb, box); } })
      .catch(function () {}).then(function () { state._campSumBusy = false; });
  }
  function _allMinesAnalyticsHtml(plots) {
    var p = state.player || {}, rate = 0, earned = 0, workers = 0, drills = 0, rigs = 0, camps = 0, top = [];
    // this device's saves + the cloud copies (newest wins) over every plot you own — including ones the plot list hasn't loaded yet
    var cloud = {}, cs = state._campSum && state._campSum.d; (cs && cs.camps || []).forEach(function (c) { cloud[c.plotId] = c; });
    var seen = {}; plots = plots.slice(); plots.forEach(function (pl) { seen[pl.plotId || pl.id] = 1; });
    Object.keys(cloud).forEach(function (pid) { if (!seen[pid]) plots.push({ plotId: pid, regionName: cloud[pid].region }); });
    setTimeout(function () { var b = el('cfg-all-mines'); if (b) b._plots = plots.filter(function (x) { return !cloud[x.plotId] || seen[x.plotId]; }); _loadCampSummary(); }, 0);
    plots.forEach(function (pl) {
      var pid = pl.plotId || pl.id, loc = _mineSave(pid), cl0 = cloud[pid] && cloud[pid].save, sv = loc && cl0 ? (safeNum(cl0.savedAt) > safeNum(loc.savedAt) ? cl0 : loc) : (loc || cl0); if (!sv) return;
      var r = _mineRatePerMin(sv); camps++; rate += r; earned += safeNum(sv.earnedTotal);
      workers += safeNum(sv.workers); drills += safeNum(sv.drillCount || (sv.drill ? 1 : 0)); rigs += safeNum(sv.oilRig ? 1 : 0);
      top.push({ pid: pid, r: r, lvl: sv.level || 1, region: (function () { try { return plotRegionName(pl); } catch (_) { return pl.regionName || ''; } })(), w: safeNum(sv.workers), e: safeNum(sv.earnedTotal) });
    });
    var econ = state.economy || {}, cap = safeNum(econ.mineUserDailyCap);
    var daily = rate * 60 * IDLE_HOURS_PER_DAY; var dailyCapped = cap > 0 ? Math.min(daily, cap) : daily;
    var usd = safeNum(econ.priceUsd) || safeNum(state.okkPriceUSD);
    var ams = p.autoMineStats || {}, today = new Date().toISOString().slice(0, 10);
    top.sort(function (a, b) { return b.r - a.r; });
    var cell = function (label, val, sub) { return '<div style="padding:7px 8px;border-radius:8px;background:rgba(255,255,255,.035);"><div style="font-size:10px;color:#9a8f7a;">' + label + '</div><div style="font:800 15px system-ui;color:#4ade80;">' + (/^\+/.test(val) ? '' : '+') + val + '</div>' + (sub ? '<div style="font-size:10px;color:#888;">' + sub + '</div>' : '') + '</div>'; };
    return '<details id="cfg-all-mines" style="margin:0 0 10px;padding:9px 10px;border-radius:10px;border:1px solid rgba(124,255,155,.3);background:rgba(124,255,155,.05);"' + (state._allMinesOpen !== false ? ' open' : '') + ' ontoggle="window.cfgGame._allMinesToggled(this)">'
      + '<summary style="cursor:pointer;color:#7cff9b;font-weight:800;font-size:13px;">&#x1F4CA; All mines combined &mdash; ' + camps + ' camp' + (camps === 1 ? '' : 's') + ' &middot; +' + rate.toFixed(2) + ' &#x26A1;/min</summary>'
      + '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px;">'
      + cell('Idle rate', '+' + rate.toFixed(2) + '/min', (rate / 60).toFixed(3) + '/sec')
      + cell('Per day', fmtTm(dailyCapped) + ' Energy', cap > 0 && daily > cap ? 'capped at your daily allowance' : (usd ? '≈ ' + fmtUsd(dailyCapped * usd) : ''))
      + cell('Next 7 days', fmtTm(dailyCapped * 7) + ' Energy', usd ? '≈ ' + fmtUsd(dailyCapped * 7 * usd) : '')
      + cell('Est. per month', fmtTm(dailyCapped * 30) + ' Energy', usd ? '≈ ' + fmtUsd(dailyCapped * 30 * usd) : '')
      + cell('Earned by camps', fmtTm(earned) + ' Energy', 'lifetime, all camps')
      + cell('Map auto-mining', fmtGold(safeNum(ams.totalGold)) + ' 💰', 'today ' + fmtGold(ams.day === today ? safeNum(ams.todayGold) : 0))
      + '</div>'
      + '<div style="font-size:11px;color:#aaa;margin-top:6px;">&#x1F477; ' + workers + ' workers &middot; &#x1F6E0;&#xFE0F; ' + drills + ' drills &middot; &#x1F6E2;&#xFE0F; ' + rigs + ' oil rigs</div>'
      + (top.length > 1 ? '<details style="margin-top:6px;"><summary style="cursor:pointer;color:#ffd86b;font-size:11.5px;">Each camp (' + top.length + ')</summary><div style="max-height:260px;overflow:auto;margin-top:4px;">' + top.map(function (t) { return '<div style="display:flex;gap:6px;font-size:11px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.06);"><a href="#" style="color:#ffd86b;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" onclick="window.cfgGame._enterMine3D(\'' + sanitizeId(t.pid) + '\');return false;">' + escapeHtml(t.region || String(t.pid).slice(-8)) + '</a><span>Lv' + t.lvl + '</span><span>&#x1F477;' + t.w + '</span><span style="color:#4ade80;">+' + t.r.toFixed(2) + '/min</span><span style="color:#aaa;">' + fmtTm(t.e) + '</span></div>'; }).join('') + '</div></details>' : '')
      + (!cs ? '<div style="font-size:10px;color:#888;margin-top:4px;">Loading camps from your other devices…</div>' : '')
      + (top.length ? '<div style="font-size:11px;color:#ccc;margin-top:6px;">Top earners: ' + top.slice(0, 5).map(function (t) { return '<a href="#" style="color:#ffd86b;" onclick="window.cfgGame._enterMine3D(\'' + sanitizeId(t.pid) + '\');return false;">' + escapeHtml(String(t.pid).slice(-8)) + '</a> (Lv' + t.lvl + ', +' + t.r.toFixed(2) + '/min)'; }).join(' &middot; ') + '</div>' : '<div style="font-size:11px;color:#888;margin-top:6px;">Open a plot\'s 3D mine and hire workers to start idle income.</div>')
      + '</details>';
  }
  function plotSort(key, val) {
    var PS = state._plotSort || {};
    PS[key] = val; if (key !== 'show') PS.show = 30;
    state._plotSort = PS; try { localStorage.setItem('tm_plot_sort', JSON.stringify(PS)); } catch (_) {}
    if (key === 'q' && el('cfg-plot-list')) { clearTimeout(state._plotSortT); state._plotSortT = setTimeout(function () { state._plotListOnly = true; renderMinePanel(); }, 250); return; }
    if (key === 'q') { clearTimeout(state._plotSortT); state._plotSortT = setTimeout(function () { var y = (el('cfg-mine-panel') || {}).querySelector ? el('cfg-mine-panel').querySelector('.cfg-panel-body').scrollTop : 0; renderMinePanel(); var inp = el('cfg-mine-panel').querySelector('input.cfg-input'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }, 250); return; }
    renderMinePanel();
  }
  var _REGION_LABELS = {
    lightning_creek: 'Lightning Creek (ID)', clark_fork_main: 'Clark Fork River (MT/ID)', rock_creek: 'Rock Creek (MT)', gold_creek: 'Gold Creek (MT)', bitterroot: 'Bitterroot Valley (MT)',
    blackfoot: 'Blackfoot River (MT)', salmon_river: 'Salmon River (ID)', snake_river: 'Snake River (ID/WY)', colorado_river: 'Colorado River (AZ)', american_river: 'American River (CA)',
    yukon_river: 'Yukon River (AK)', rio_grande: 'Rio Grande (NM)', klondike: 'Klondike (YT)', amazon: 'Amazon Basin', orinoco: 'Orinoco Basin', lena: 'Lena River', pilbara: 'Pilbara (WA)',
    witwatersrand: 'Witwatersrand (SA)', us_midwest: 'Midwest Glacial Plains', us_appalachia: 'Appalachian Mountains', us_rockies: 'Rocky Mountains', us_great_basin: 'Great Basin (NV/UT)',
    us_sierra: 'Sierra Nevada & California', us_pacific_nw: 'Pacific Northwest', us_southwest: 'Desert Southwest', us_great_plains: 'Great Plains', us_northeast: 'New England & Northeast', us_gulf: 'Gulf Coastal Plain',
    frontier: 'Uncharted Frontier',
  };
  // The same region rules as the server (routes.js regionForLatLng): the Montana/Idaho corridor, the named river
  // districts, then the real geological province — so a plot clicked anywhere shows its own region, not Clark Fork.
  var _MACRO_REGIONS = [
    ['us_pacific_nw', 'Pacific Northwest', [42, 49.5, -125, -116.5]],
    ['us_sierra', 'Sierra Nevada & California', [32.5, 42, -124.5, -117]],
    ['us_great_basin', 'Great Basin (NV/UT)', [35, 42, -120, -111]],
    ['us_southwest', 'Desert Southwest', [31, 37, -115, -103]],
    ['us_rockies', 'Rocky Mountains', [37, 49.5, -116.5, -102]],
    ['us_great_plains', 'Great Plains', [33, 49.5, -104, -96]],
    ['us_appalachia', 'Appalachian Mountains', [32, 45, -84.5, -74]],
    ['us_midwest', 'Midwest Glacial Plains', [36, 49.5, -96, -80.5]],
    ['us_northeast', 'New England & Northeast', [40, 47.6, -80, -66.8]],
    ['us_gulf', 'Gulf Coastal Plain', [24.5, 36, -98, -75]],
    ['alaska', 'Alaska', [51, 72, -170, -129]],
    ['canada_cordillera', 'Canadian Cordillera (BC/YT)', [48.5, 69, -141, -114]],
    ['canada_shield', 'Canadian Shield', [41.5, 70, -114, -52]],
    ['canada_arctic', 'Canadian Arctic', [69, 84, -141, -52]],
    ['mexico', 'Sierra Madre (Mexico)', [14, 32.8, -118, -86]],
    ['central_america', 'Central America', [7, 18, -93, -77]],
    ['caribbean', 'Caribbean', [10, 27, -86, -59]],
    ['andes', 'Andes', [-56, 12.5, -82, -66]],
    ['brazil_shield', 'Brazilian & Guiana Shield', [-34, 12, -66, -34]],
    ['scandinavia', 'Scandinavian Shield', [55, 71.5, 4, 32]],
    ['british_isles', 'British Isles', [49.8, 61, -11, 2]],
    ['europe_west', 'Western Europe', [36, 55, -10, 15]],
    ['europe_east', 'Central & Eastern Europe', [41, 60, 15, 40]],
    ['urals', 'Ural Mountains', [50, 68, 50, 66]],
    ['africa_north', 'Saharan Africa', [15, 37.5, -18, 35]],
    ['middle_east', 'Arabian & Iranian Plateau', [12, 42, 35, 63]],
    ['africa_west', 'West African Craton', [-5, 15, -18, 15]],
    ['africa_east', 'Central & East Africa', [-12, 15, 15, 52]],
    ['africa_south', 'Southern Africa', [-35, -12, 10, 52]],
    ['india', 'Indian Subcontinent', [6, 36, 60, 92]],
    ['central_asia', 'Central Asia', [36, 55, 46, 90]],
    ['siberia', 'Siberia', [50, 78, 66, 180]],
    ['china_mongolia', 'China & Mongolia', [18, 54, 73, 135]],
    ['japan_korea', 'Japan & Korea', [30, 46, 124, 146]],
    ['australia', 'Australia', [-44, -10, 112, 154]],
    ['new_zealand', 'New Zealand', [-48, -34, 166, 179]],
    ['se_asia', 'Southeast Asia & Indonesia', [-11, 28, 92, 141]],
    ['papua_pacific', 'New Guinea & Pacific', [-25, 0, 141, 180]]
  ];
  _MACRO_REGIONS.forEach(function (r) { if (!_REGION_LABELS[r[0]]) _REGION_LABELS[r[0]] = r[1]; });
  function regionForLatLng(lat, lng) {
    lat = +lat; lng = +lng; if (!isFinite(lat) || !isFinite(lng)) return 'frontier';
    if (lng < -115.0 && lat > 47.0 && lat < 48.0) return 'lightning_creek';
    if (lat < 46.0 && lat > 45.0 && lng > -115.0 && lng < -113.5) return 'bitterroot';
    if (lng < -113.5 && lat > 46.4 && lat < 47.0) return 'rock_creek';
    if (lng < -113.3 && lat > 46.7 && lng > -114.5) return 'gold_creek';
    if (lat > 46.8 && lng > -113.0 && lng < -112.5) return 'blackfoot';
    if (lat > 46.0 && lat < 47.5 && lng > -115.0 && lng < -112.0) return 'clark_fork_main';
    if (lat > 44.5 && lat < 46.0 && lng > -115.0 && lng < -113.0) return 'salmon_river';
    if (lat > 42.5 && lat < 44.5 && lng > -112.0 && lng < -109.5) return 'snake_river';
    if (lat > 35.0 && lat < 37.5 && lng > -113.5 && lng < -111.0) return 'colorado_river';
    if (lat > 37.5 && lat < 40.0 && lng > -122.0 && lng < -119.5) return 'american_river';
    if (lat > 63.5 && lat < 66.5 && lng > -150.0 && lng < -145.0) return 'yukon_river';
    if (lat > 35.5 && lat < 38.0 && lng > -107.5 && lng < -104.5) return 'rio_grande';
    if (lat > 63.0 && lat < 65.5 && lng > -140.5 && lng < -138.0) return 'klondike';
    if (lat > -5.0 && lat < -1.0 && lng > -62.0 && lng < -58.0) return 'amazon';
    if (lat > 5.5 && lat < 9.0 && lng > -65.0 && lng < -61.0) return 'orinoco';
    if (lat > 60.5 && lat < 64.0 && lng > 127.0 && lng < 132.0) return 'lena';
    if (lat > -24.0 && lat < -20.5 && lng > 116.5 && lng < 121.0) return 'pilbara';
    if (lat > -28.0 && lat < -25.0 && lng > 26.0 && lng < 29.5) return 'witwatersrand';
    for (var i = 0; i < _MACRO_REGIONS.length; i++) { var b = _MACRO_REGIONS[i][2]; if (lat >= b[0] && lat <= b[1] && lng >= b[2] && lng <= b[3]) return _MACRO_REGIONS[i][0]; }
    return 'frontier';
  }
  window.tmRegionFor = regionForLatLng;
  // a plot's region: what the server stored, unless it is the old Clark Fork default on a plot that isn't in Montana
  function plotRegion(pl) { if (!pl) return 'frontier'; var la = +pl.lat, ln = +pl.lng; if ((!isFinite(la) || !isFinite(ln) || (!la && !ln)) && typeof plotIdToLatLngClient === 'function') { var d0 = plotIdToLatLngClient(pl.plotId); if (d0) { la = d0.lat; ln = d0.lng; } }
    var r = pl.region; if (isFinite(la) && isFinite(ln) && (la || ln)) r = regionForLatLng(la, ln); return r || 'frontier'; }   // coordinates decide (same rules as the server)
  function plotRegionName(pl) { var r = plotRegion(pl); return (pl && pl.regionName && pl.region === r && pl.region !== 'clark_fork_main') ? pl.regionName : _regionLabel(r); }
  window.tmPlotRegion = plotRegion;
  function _regionLabel(r) { if (!r) return ''; return _REGION_LABELS[r] || String(r).replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }

  /** Build the Field Tools list (Mine panel). */
  function _loadFieldTools() {
    var p = state.player; if (!p) return;
    var NOW = Date.now();
    var cached = state._toolsTs && (NOW - state._toolsTs) < _TOOLS_CACHE_TTL_MS && state.tools && Object.keys(state.tools).length;
    (cached ? Promise.resolve(Object.values(state.tools)) : apiGet('/tools?uid=' + encodeURIComponent(p.userId || '')).then(function (data) {
      var list = Array.isArray(data) ? data : (data.tools || []);
      state.tools = {}; list.forEach(function (t) { state.tools[t.toolId || t.id] = t; }); state._toolsTs = Date.now();
      return list;
    })).then(function (toolCatalog) {
      state._fieldToolsHtml = _fieldToolsHtml(p, toolCatalog);
      var body = el('cfg-field-tools-body'); if (body) body.innerHTML = state._fieldToolsHtml;
    }).catch(function () {});
  }
  function _fieldToolsHtml(p, toolCatalog) {
    var ownedTools = p.tools || [];
    var active     = p.activeTool || null;
    var activeTool = p.activeTool || 'pan';
    var toolConds  = p.toolConditions || {};
    var toolCond   = toolConds[activeTool] !== undefined ? toolConds[activeTool] : 100;
    var condColor  = toolCond <= 20 ? '#ff4444' : toolCond <= 50 ? '#ffa500' : '#32cd32';
    var repairCost = Math.ceil((100 - toolCond) * 2);
    var banner = false
      ? '<div class="cfg-auto-card" style="margin-bottom:10px;border-color:' + condColor + ';">'
        + '<div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span style="color:#ffd700;font-size:12px;font-weight:700;">&#x1F527; Equipped tool condition</span>'
        + '<span style="color:' + condColor + ';font-size:12px;font-weight:700;">' + toolCond + '%</span></div>'
        + (toolCond <= 20 ? '<div style="color:#ff4444;font-size:11px;margin-bottom:6px;">&#x26A0;&#xFE0F; Critically worn &mdash; auto-mining halted. Repair to resume.</div>' : '')
        + '<button class="cfg-btn" style="width:100%;font-size:11px;padding:7px;" onclick="window.cfgGame._repairTool(\'' + sanitizeId(activeTool) + '\')">&#x1F527; Repair &mdash; ' + fmtGold(repairCost) + ' &#x1F4B0;</button></div>'
      : '';
    var TERR = { river: '🏞️ river', land: '⛰️ land', ocean: '🌊 ocean' };
    var tot = { river: 1, land: 1, ocean: 1 }; toolCatalog.forEach(function (t) { if (ownedTools.indexOf(t.toolId || t.id) < 0) return; var B = t.boosts || {}; Object.keys(B).forEach(function (k) { tot[k] = Math.min(10, (tot[k] || 1) + B[k]); }); });
    var head = '<div class="cfg-auto-card" style="margin-bottom:10px;font-size:12px;"><b style="color:#ffd86b">🧰 All your tools work at once — their boosts stack</b><br>'
      + 'Each tool boosts the gold from one kind of ground. Your plots now earn: <b>' + TERR.river + ' ×' + tot.river.toFixed(2) + '</b> · <b>' + TERR.land + ' ×' + tot.land.toFixed(2) + '</b> · <b>' + TERR.ocean + ' ×' + tot.ocean.toFixed(2) + '</b> (max ×10).'
      + '<br><span style="color:#999">Unlock the next tool by using the previous one for a few days and reaching its level. Idle (3D camp) boosts come from workers wearing jewelry, not tools.</span></div>';
    return banner + head + (toolCatalog.map(function (tool) {
      var tid = tool.toolId || tool.id, safeTid = sanitizeId(tid), price = safeNum(tool.price);
      var owned = ownedTools.indexOf(tid) !== -1, canAfford = (p.gold || 0) >= price, U = tool.unlock || {};
      var lock = null;
      if (!owned) {
        if (U.prevOk === false) lock = '🔒 Unlock the ' + escapeHtml(((toolCatalog.filter(function (t) { return (t.toolId || t.id) === U.prev; })[0]) || { name: U.prev }).name) + ' first';
        else if (U.levelOk === false) lock = '🔒 Level ' + U.levelReq + ' (you are ' + U.level + ')';
        else if (U.heldOk === false) lock = '⏳ Unlocks ' + new Date(U.readyAt).toLocaleDateString() + ' (use the previous tool ' + ((state.tools && state._toolsHold) || 3) + ' days)';
      }
      var btn = lock ? '<span style="color:#999;font-size:11px;">' + lock + '</span>' : owned
        ? '<span style="color:#7cff9b;font-size:12px;font-weight:700;">&#x2705; Equipped</span>'
        : '<button class="cfg-btn" style="font-size:11px;padding:6px 12px;"' + (canAfford ? '' : ' disabled')
          + ' onclick="window.cfgGame._buyTool(\'' + safeTid + '\',' + price + ')">' + (canAfford ? 'Buy ' : 'Need ') + fmtGold(price) + ' &#x1F4B0;</button>';
      var B = tool.boosts || {}, bt = Object.keys(B).map(function (k) { return '+' + B[k] + '× ' + (TERR[k] || k); }).join(' · ');
      // (2026-10-20) every equipped tool shows its own condition and its own repair button
      var cond = owned ? (toolConds[tid] !== undefined ? safeNum(toolConds[tid]) : 100) : null, cc = cond == null ? '' : cond <= 20 ? '#ff4444' : cond <= 50 ? '#ffa500' : '#32cd32';
      var condHtml = cond == null ? '' : '<div style="margin-top:5px"><div style="display:flex;justify-content:space-between;font-size:10.5px;color:#aaa"><span>🔧 Condition</span><b style="color:' + cc + '">' + Math.round(cond) + '%</b></div>'
        + '<div style="height:5px;background:rgba(255,255,255,.1);border-radius:3px;overflow:hidden;margin:2px 0 4px"><div style="height:100%;width:' + Math.max(0, Math.min(100, cond)) + '%;background:' + cc + '"></div></div>'
        + (cond < 100 ? '<button class="cfg-btn" style="font-size:10.5px;padding:4px 9px" onclick="window.cfgGame._repairTool(\'' + safeTid + '\')">🔧 Repair — ' + fmtGold(Math.ceil((100 - cond) * 2)) + ' 💰</button>' + (cond <= 20 ? ' <span style="color:#ff6b6b;font-size:10.5px">critically worn — auto-mining stops until it is repaired</span>' : '') : '') + '</div>';
      return '<div class="cfg-tool-card"><div class="cfg-tool-icon">' + (tool.icon || '&#x26CF;&#xFE0F;') + '</div>'
        + '<div class="cfg-tool-info"><div class="cfg-tool-name">' + (tool.name || tid) + (tool.levelReq > 1 ? ' <span style="font-size:10px;color:#9cc8ff">Lv.' + tool.levelReq + '</span>' : '') + '</div>'
        + '<div class="cfg-tool-stats"><b style="color:#7cff9b;">' + (bt || 'no boost') + '</b> gold on those plots</div>' + condHtml
        + '</div>' + btn + '</div>';
    }).join('') || '<div style="color:#666;font-size:13px;">No tools available yet.</div>');
  }

  /** Return a mineral hint string for a region/score combo, adjusted for terrain type. */
  function getMineralHint(region, score, isRiver) {
    if (isRiver === false) {
      // Land plot — hardrock minerals
      var landHints = {
        lightning_creek: '&#x26AA; Quartz, &#xFAA8; Silver, &#x1F7E4; Copper',
        clark_fork_main: '&#x26AA; Quartz, &#x1F7E4; Copper, &#x1F7E2; Iron Ore',
        rock_creek:      '&#x26AA; Quartz, &#xFAA8; Silver, &#x1F7E4; Copper',
        gold_creek:      '&#x26AA; Quartz, &#x1F947; Gold Vein, &#x1F7E1; Pyrite',
        bitterroot:      '&#x26AA; Quartz, &#x1F7E4; Copper, &#x1F4D9; Kyanite',
        blackfoot:       '&#x26AA; Quartz, &#x1F48E; Garnet, &#xFAA8; Mica',
        salmon_river:    '&#x26AA; Quartz, &#x1F947; Gold Vein, &#x1F7E4; Copper',
        american_river:  '&#x26AA; Quartz, &#x1F947; Gold Vein, &#x1F7E2; Iron Ore',
        klondike:        '&#x26AA; Quartz, &#x1F947; Gold Vein, &#xFAA8; Silver',
      };
      var s = safeNum(score);
      var base = landHints[region] || '&#x26AA; Quartz, &#x1F7E2; Iron Ore, &#x1F7E1; Pyrite';
      if (s >= 80) return base + ' (rich vein!)';
      if (s >= 60) return base + ' (good outcrop)';
      return base;
    }
    // River plot — placer minerals
    var hints = {
      lightning_creek: '&#x1F947; Gold, &#x1F948; Silver',
      clark_fork_main: '&#x1F947; Gold, &#x1F48E; Garnet',
      rock_creek:      '&#x1F947; Gold, &#x1F948; Silver, &#x1F48E; Garnet',
      gold_creek:      '&#x1F947; Gold, &#x1F48E; Garnet',
      bitterroot:      '&#x1F947; Gold, &#x1F4D9; Sapphire, &#x1F7E4; Copper',
      blackfoot:       '&#x1F947; Gold, &#x1F4D9; Sapphire, &#x1F48E; Garnet',
    };
    var s = safeNum(score);
    var base = hints[region] || '&#x1F947; Gold, &#xFAA8; Gravel';
    if (s >= 80) return base + ' (hotspot)';
    return base;
  }

  function startCooldownTimers() {
    state.cooldownTimers.forEach(function (id) { clearInterval(id); });
    state.cooldownTimers = [];
    var timer = setInterval(function () {
      var now = Date.now();
      Object.keys(state.cooldowns).forEach(function (pid) {
        var btn = el('mineBtn_' + pid);
        if (!btn) return;
        var ms = state.cooldowns[pid] - now;
        if (ms <= 0) {
          btn.disabled = false;
          btn.innerHTML = '&#x26CF;&#xFE0F; Mine';
          delete state.cooldowns[pid];
        } else {
          btn.disabled = true;
          btn.innerHTML = '&#x23F3; ' + fmtCountdown(ms);
        }
      });
      // Prospect cooldown timers
      Object.keys(state.prospectCooldowns).forEach(function (pid) {
        var btn = el('prospectBtn_' + pid);
        if (!btn) return;
        var ms = state.prospectCooldowns[pid] - now;
        if (ms <= 0) {
          btn.disabled = false;
          btn.innerHTML = '&#x26CF;&#xFE0F; Prospect';
          delete state.prospectCooldowns[pid];
        } else {
          btn.disabled = true;
          btn.innerHTML = '&#x23F3; ' + fmtCountdown(ms);
        }
      });
    }, 1000);
    state.cooldownTimers.push(timer);
  }

  function mineFromPanel(plotId) {
    var btn = el('mineBtn_' + plotId);
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="cfg-spinner"></span>'; }
    return apiPost('/mine', { userId: state.player.userId, plotId: plotId }).then(function (result) {
      var goldGain  = safeNum(result.goldBalance) - safeNum(state.player.gold);
      var okkEarned = safeNum(result.okkEarned);
      state.player.gold       = safeNum(result.goldBalance)  || (safeNum(state.player.gold) + Math.max(0, goldGain));
      state.player.arayaEnergyBalance = safeNum(result.arayaEnergyBalance)   || (safeNum(state.player.arayaEnergyBalance) + okkEarned);
      applyXPResult(result, plotId);
      var cdSec = result.cooldownSeconds || (result.cooldownMs ? result.cooldownMs / 1000 : 300);
      state.cooldowns[String(plotId)] = Date.now() + cdSec * 1000;
      updateHUD();
      saveSession(state.player);
      var displayGold = goldGain > 0 ? goldGain : (result.yield ? Object.values(result.yield).reduce(function(a,b){return a+(parseFloat(b)||0);}, 0) : 0);
      var usdStr = result.usdValue ? ' (~$' + parseFloat(result.usdValue).toFixed(3) + ')' : '';
      showMiningResult({
        title: '⛏️ Mined!',
        gold: displayGold,
        mineral: result.primaryMineral || 'minerals',
        usd: usdStr,
        weight: result.goldWeightGramsStr ? ' · ' + result.goldWeightGramsStr : '',
        ownerMsg: '',
        findDescription: result.findDescription || '',
        toolNarrative: result.toolNarrative || '',
        okkEarned: okkEarned,
        xpEarned: safeNum(result.xpEarned),
        storageFull: result.storageFull,
      });
      // ── Rare specimen discovery notification ──────────────────────────────
      if (result.specimenFound) {
        var sf = result.specimenFound;
        showSpecimenFoundBanner(sf);
        syncPlayer(); // refresh inventory
      }
      if (result.roughGemFound && !result.specimenFound) {
        showRoughGemFoundBanner(result.roughGemFound);
      }
      if (result.rareFind) {
        showRareFindBanner(result.rareFind);
      }
      renderMinePanel();
    }).catch(function (e) {
      showToast(e.message || 'Mining failed', 'error');
      if (btn) { btn.disabled = false; btn.innerHTML = '&#x26CF;&#xFE0F; Mine'; }
    });
  }

  /** Prospect a land plot with a pickaxe — yields hardrock minerals. */
  function prospectFromPanel(plotId) {
    var btn = el('prospectBtn_' + plotId);
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="cfg-spinner"></span>'; }
    return apiPost('/prospect', { userId: state.player.userId, plotId: plotId }).then(function (result) {
      var goldGain  = safeNum(result.goldYield);
      var okkEarned = safeNum(result.okkEarned);
      state.player.gold       = safeNum(result.goldBalance)  || (safeNum(state.player.gold) + Math.max(0, goldGain));
      state.player.arayaEnergyBalance = safeNum(result.arayaEnergyBalance)   || (safeNum(state.player.arayaEnergyBalance) + okkEarned);
      applyXPResult(result, plotId);
      state.prospectCooldowns[String(plotId)] = Date.now() + (result.cooldownMs || 600000);
      updateHUD();
      saveSession(state.player);
      // Build minerals display
      var mineralNames = result.yield ? Object.keys(result.yield).join(', ') : (result.primaryMineral || 'minerals');
      var usdStr = result.usdValue ? ' (~$' + parseFloat(result.usdValue).toFixed(3) + ')' : '';
      showMiningResult({
        title: '⛏️ Prospected!',
        gold: goldGain,
        mineral: mineralNames,
        usd: usdStr,
        weight: '',
        ownerMsg: result.isOwner ? ' (owner bonus applied)' : '',
        findDescription: result.findDescription || '',
        toolNarrative: result.toolNarrative || 'Pickaxe worked the rock face',
        okkEarned: okkEarned,
        xpEarned: safeNum(result.xpEarned),
        storageFull: result.storageFull,
      });
      if (result.specimenFound) { showSpecimenFoundBanner(result.specimenFound); syncPlayer(); }
      if (result.roughGemFound && !result.specimenFound) { showRoughGemFoundBanner(result.roughGemFound); }
      if (result.rareFind) { showRareFindBanner(result.rareFind); }
      renderMinePanel();
    }).catch(function (e) {
      showToast(e.message || 'Prospecting failed', 'error');
      if (btn) { btn.disabled = false; btn.innerHTML = '&#x26CF;&#xFE0F; Prospect'; }
    });
  }

  /** Lay a water line from the nearest river to a land plot so a dredge can operate there. */
  function layWaterLine(plotId) {
    var p = state.player;
    if (!p) return;
    // First check cost estimate
    apiPost('/water-line/lay', { userId: p.userId, token: p.sessionToken || p.token, plotId: plotId })
      .then(function (data) {
        p.gold = safeNum(data.goldBalance);
        updateHUD();
        // Refresh water lines cache
        state._waterLinesTs = 0;
        loadWaterLinesOnMap();
        showToast(data.message || 'Water line laid!', 'success');
        renderMinePanel();
      })
      .catch(function (e) {
        // Show cost info if available
        var msg = e.message || 'Failed to lay water line';
        if (e.required) {
          msg += ' (need ' + e.required.toLocaleString() + ' gold, have ' + (p.gold || 0).toLocaleString() + ')';
        }
        showToast(msg, 'error');
      });
  }

  /** Remove a water line from a land plot (50% refund). */
  function removeWaterLine(plotId) {
    var p = state.player;
    if (!p) return;
    var wl = state.waterLines && state.waterLines.find(function(l) { return l.plotId === String(plotId); });
    if (!wl) { showToast('No water line found for this plot', 'error'); return; }
    apiDelete('/water-line/remove', { userId: p.userId, token: p.sessionToken || p.token, lineId: wl.lineId })
      .then(function (data) {
        p.gold = safeNum(data.goldBalance);
        updateHUD();
        state._waterLinesTs = 0;
        loadWaterLinesOnMap();
        showToast(data.message || 'Water line removed.', 'success');
        renderMinePanel();
      })
      .catch(function (e) { showToast(e.message || 'Failed to remove water line', 'error'); });
  }

  /**
   * Load and render all water lines on the map for the current player.
   * Draws a dashed blue polyline from river source to each land plot.
   */
  function loadWaterLinesOnMap() {
    var p = state.player;
    if (!p) return;
    var map = (typeof global !== 'undefined' && global.cfgMap) || window.cfgMap;
    if (!map || typeof L === 'undefined') return;

    // Initialise layer
    if (!state.waterLineLayer) {
      state.waterLineLayer = L.layerGroup().addTo(map);
    }

    var NOW = Date.now();
    var _WATER_LINE_CACHE_MS = 60000; // 1 min cache
    if (state._waterLinesTs && (NOW - state._waterLinesTs) < _WATER_LINE_CACHE_MS && state.waterLines.length >= 0) {
      _renderWaterLines();
      return;
    }

    if (state._waterLinesInFlight) return;
    state._waterLinesInFlight = true;
    apiGet('/water-line/status?userId=' + encodeURIComponent(p.userId)).then(function(data) {
      state.waterLines    = data.waterLines || [];
      state._waterLinesTs = Date.now();
      _renderWaterLines();
    }).catch(function() {
      // No water lines yet (e.g. a new account the game server hasn't seen) —
      // cache the empty result so we don't re-request on every panel render.
      state.waterLines    = state.waterLines || [];
      state._waterLinesTs = Date.now() + 9 * 60000; // back off ~10 min
    }).then(function () { state._waterLinesInFlight = false; });
  }

  function _renderWaterLines() {
    var map = (typeof global !== 'undefined' && global.cfgMap) || window.cfgMap;
    if (!map || typeof L === 'undefined' || !state.waterLineLayer) return;
    state.waterLineLayer.clearLayers();
    (state.waterLines || []).forEach(function(line) {
      var pts = [
        [line.fromLat, line.fromLng],
        [line.toLat,   line.toLng],
      ];
      var poly = L.polyline(pts, {
        color: '#00aaff',
        weight: 3,
        dashArray: '8 5',
        opacity: 0.85,
      });
      poly.bindPopup(
        '<b style="color:#00aaff">&#x1F4A7; Water Line</b><br>'
        + '<span style="font-size:11px;">From: ' + (line.riverName || 'river') + '</span><br>'
        + '<span style="font-size:11px;">Distance: ' + line.distKm + ' km</span><br>'
        + '<span style="font-size:11px;color:#ffd700;">Enables dredge on this land plot</span>'
      );
      state.waterLineLayer.addLayer(poly);

      // Mark the pump location at the plot
      var pumpMarker = L.circleMarker([line.toLat, line.toLng], {
        radius: 6,
        color: '#00aaff',
        fillColor: '#006699',
        fillOpacity: 0.9,
        weight: 2,
      });
      pumpMarker.bindPopup('<b style="color:#00aaff">&#x26A1; Water Pump</b><br><span style="font-size:11px;">Plot: ' + line.plotId + '</span>');
      state.waterLineLayer.addLayer(pumpMarker);
    });
  }

  /* =========================================================================
   *  INVESTMENTS PANEL
   * ========================================================================= */
  function renderInvestmentsPanel() {
    var panel = el('cfg-investments-panel');
    if (!panel) return;

    var bodyEl = panel.querySelector('.cfg-panel-body');
    if (!bodyEl) return;

    if (!state.player) {
      bodyEl.innerHTML = '<div style="color:#888;text-align:center;padding:20px;">Please log in to view your investments.</div>';
      return;
    }

    var ALLOC_LABELS = {
      yield_boost : '⛏️ Yield Boost',
      equipment   : '🔧 Equipment',
      auto_mine   : '🤖 Auto-Mine',
      storage     : '📦 Storage',
    };

    if (window.TMInvest) { window.TMInvest.portfolio(bodyEl); return; }   // plot companies (tm-invest.js)
    bodyEl.innerHTML = '<div style="color:#888;text-align:center;padding:20px;">Loading investments…</div>';

    apiGet('/invest/my-investments?userId=' + encodeURIComponent(state.player.userId)).then(function (data) {
      var investments = data.investments || [];
      if (investments.length === 0) {
        bodyEl.innerHTML = '<div class="cfg-auto-card" style="margin-bottom:12px;padding:10px;border-color:rgba(124,255,155,0.35);"><div style="color:#7cff9b;font-weight:700;margin-bottom:6px;">&#x1F50E; Find plots to invest in</div>'
          + '<div style="display:flex;gap:5px;margin-bottom:6px;"><input id="cfg-inv-q" class="cfg-input" style="margin:0;flex:1;padding:6px 8px;font-size:12px;" placeholder="Player name, plot id or region" onkeydown="if(event.key===\'Enter\')window.cfgGame._investDiscover()"/>'
          + '<select id="cfg-inv-sort" class="cfg-input" style="margin:0;width:auto;padding:5px;font-size:12px;" onchange="window.cfgGame._investDiscover()"><option value="value">Value ↓</option><option value="players">Real players</option><option value="newest">Newest</option><option value="score">Score ↓</option><option value="invested">Most invested</option></select>'
          + '<button class="cfg-btn green" style="padding:6px 10px;" onclick="window.cfgGame._investDiscover()">Search</button></div><div id="cfg-inv-discover" style="font-size:12px;color:#888;">Search a player\'s name to see every plot they own.</div></div>' + '<div style="color:#888;text-align:center;padding:20px;">'
          + '&#x1F4C8; No active investments.<br><br>'
          + '<span style="font-size:12px;">Find a plot on the map and click <b>Invest for Mining Cut</b> to get started.</span>'
          + '</div>';
        return;
      }

      var totalInvested = 0, totalEarned = 0;
      investments.forEach(function (inv) { totalInvested += inv.invested; totalEarned += inv.totalEarned; });
      var totalROI = totalInvested > 0 ? parseFloat(((totalEarned / totalInvested) * 100).toFixed(1)) : 0;

      var rows = investments.map(function (inv) {
        var pidSafe      = sanitizeId(inv.plotId || '');
        var lockLabel    = '';
        var lockColor    = '#32cd32';
        var withdrawBtnClass = 'cfg-btn green';
        if (inv.isLocked) {
          var msLeft   = inv.lockMsLeft;
          var dLeft    = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
          lockLabel    = '&#x1F512; Locked (' + dLeft + 'd left)';
          lockColor    = '#ffa500';
          withdrawBtnClass = 'cfg-btn';
        } else {
          lockLabel    = '&#x1F513; Unlocked';
        }

        var roiColor    = inv.roi >= 50 ? '#32cd32' : inv.roi >= 10 ? '#ffd700' : '#aaa';
        var allocLabel  = ALLOC_LABELS[inv.allocation] || inv.allocation;

        // Allocation select options
        var allocOptions = ['yield_boost', 'equipment', 'auto_mine', 'storage'].map(function (t) {
          return '<option value="' + t + '"' + (inv.allocation === t ? ' selected' : '') + '>' + (ALLOC_LABELS[t] || t) + '</option>';
        }).join('');

        return '<div class="cfg-auto-card" data-inv="' + escapeHtml(((inv.region || '') + ' ' + inv.plotId + ' ' + (inv.ownerName || '')).toLowerCase()) + '" data-earned="' + safeNum(inv.totalEarned) + '" data-roi="' + safeNum(inv.roi) + '" data-invested="' + safeNum(inv.invested) + '" data-daily="' + safeNum(inv.estimatedDailyEarnings) + '" style="margin-bottom:10px;padding:10px;">'
          // Header row
          + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">'
          + '<div>'
          + '<div style="color:#ffd700;font-weight:700;font-size:13px;">&#x1F4CD; ' + escapeHtml(plotRegionName(inv) || String(pidSafe).slice(-12)) + '</div>'
          + '<div style="color:#888;font-size:10px;">Score: ' + (inv.mineralScore || '?') + '/100 &middot; Mined: ' + (inv.mineCount || 0) + ' sessions</div>'
          + '</div>'
          + '<div style="text-align:right;font-size:11px;color:' + lockColor + ';">' + lockLabel + '</div>'
          + '</div>'
          // Economy stats grid
          + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;margin-bottom:8px;">'
          + '<div class="cfg-stat-row" style="margin:0;padding:2px 0;"><span style="font-size:11px;">Invested</span><span style="color:#bf9;font-size:11px;font-weight:700;">' + fmtGold(inv.invested) + '</span></div>'
          + '<div class="cfg-stat-row" style="margin:0;padding:2px 0;"><span style="font-size:11px;">Share</span><span style="color:#60c0ff;font-size:11px;font-weight:700;">' + inv.sharePercent + '%</span></div>'
          + '<div class="cfg-stat-row" style="margin:0;padding:2px 0;"><span style="font-size:11px;">Total Earned</span><span style="color:#32cd32;font-size:11px;font-weight:700;">' + fmtGold(inv.totalEarned) + '</span></div>'
          + '<div class="cfg-stat-row" style="margin:0;padding:2px 0;"><span style="font-size:11px;">ROI</span><span style="color:' + roiColor + ';font-size:11px;font-weight:700;">' + inv.roi + '%</span></div>'
          + '<div class="cfg-stat-row" style="margin:0;padding:2px 0;"><span style="font-size:11px;">Est. Daily</span><span style="color:#ffd700;font-size:11px;">' + fmtGold(inv.estimatedDailyEarnings) + '/day</span></div>'
          + '<div class="cfg-stat-row" style="margin:0;padding:2px 0;"><span style="font-size:11px;">Days Invested</span><span style="font-size:11px;">' + inv.daysInvested + 'd</span></div>'
          + '<div class="cfg-stat-row" style="margin:0;padding:2px 0;"><span style="font-size:11px;">Yield Mult</span><span style="color:#c060ff;font-size:11px;">&times;' + inv.investMultiplier + '</span></div>'
          + '<div class="cfg-stat-row" style="margin:0;padding:2px 0;"><span style="font-size:11px;">Total Pool</span><span style="font-size:11px;">' + fmtGold(inv.totalInvested) + '</span></div>'
          + '</div>'
          // Allocation selector
          + '<div style="margin-bottom:6px;">'
          + '<label style="color:#888;font-size:11px;">Upgrade Focus:</label>'
          + '<div style="display:flex;gap:6px;margin-top:4px;">'
          + '<select id="cfg-alloc-' + pidSafe + '" class="cfg-input" style="flex:1;padding:4px 8px;margin:0;">' + allocOptions + '</select>'
          + '<button class="cfg-btn" style="font-size:11px;padding:4px 10px;white-space:nowrap;" '
          + 'onclick="window.cfgGame._setInvestAllocation(\'' + pidSafe + '\',document.getElementById(\'cfg-alloc-' + pidSafe + '\').value)">Save</button>'
          + '</div>'
          + '</div>'
          // Withdraw button
          + '<button class="' + withdrawBtnClass + '" style="width:100%;padding:8px;font-size:12px;" '
          + 'onclick="window.cfgGame._withdrawInvestment(\'' + pidSafe + '\',' + inv.isLocked + ',' + inv.invested + ')">'
          + (inv.isLocked ? '&#x26A0;&#xFE0F; Early Withdraw (10% fee)' : '&#x1F4B8; Withdraw Investment')
          + '</button>'
          + '</div>';
      }).join('');

      bodyEl.innerHTML = '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;margin-bottom:12px;" onclick="window.cfgGame._showPanel(\'mine\')">&larr; Mine</button>'
        // Portfolio summary
        + '<div class="cfg-auto-card" style="margin-bottom:12px;padding:10px;background:rgba(180,0,255,0.08);border-color:rgba(180,0,255,0.3);">'
        + '<div style="color:#c060ff;font-weight:700;margin-bottom:6px;">&#x1F4CA; Portfolio Summary</div>'
        + '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">'
        + '<div style="text-align:center;">'
        + '<div style="color:#ffd700;font-size:16px;font-weight:700;">' + investments.length + '</div>'
        + '<div style="color:#888;font-size:10px;">Positions</div>'
        + '</div>'
        + '<div style="text-align:center;">'
        + '<div style="color:#bf9;font-size:16px;font-weight:700;">' + fmtGold(totalInvested) + '</div>'
        + '<div style="color:#888;font-size:10px;">Total Invested</div>'
        + '</div>'
        + '<div style="text-align:center;">'
        + '<div style="color:#32cd32;font-size:16px;font-weight:700;">' + fmtGold(totalEarned) + '</div>'
        + '<div style="color:#888;font-size:10px;">Total Earned</div>'
        + '</div>'
        + '</div>'
        + '<div style="margin-top:6px;text-align:center;font-size:12px;color:#aaa;">Overall ROI: <span style="color:' + (totalROI >= 0 ? '#32cd32' : '#ff6060') + ';font-weight:700;">' + totalROI + '%</span></div>'
        + '</div>'
        + '<div class="cfg-auto-card" style="margin-bottom:12px;padding:10px;border-color:rgba(124,255,155,0.35);"><div style="color:#7cff9b;font-weight:700;margin-bottom:6px;">&#x1F50E; Find plots to invest in</div>'
          + '<div style="display:flex;gap:5px;margin-bottom:6px;"><input id="cfg-inv-q" class="cfg-input" style="margin:0;flex:1;padding:6px 8px;font-size:12px;" placeholder="Player name, plot id or region" onkeydown="if(event.key===\'Enter\')window.cfgGame._investDiscover()"/>'
          + '<select id="cfg-inv-sort" class="cfg-input" style="margin:0;width:auto;padding:5px;font-size:12px;" onchange="window.cfgGame._investDiscover()"><option value="value">Value ↓</option><option value="players">Real players</option><option value="newest">Newest</option><option value="score">Score ↓</option><option value="invested">Most invested</option></select>'
          + '<button class="cfg-btn green" style="padding:6px 10px;" onclick="window.cfgGame._investDiscover()">Search</button></div><div id="cfg-inv-discover" style="font-size:12px;color:#888;">Search a player\'s name to see every plot they own.</div></div>'
        + '<div class="cfg-section-label">&#x1F4C8; Active Investments (' + investments.length + ')</div>'
        + '<div style="display:flex;gap:5px;margin-bottom:8px;"><input class="cfg-input" style="margin:0;flex:1;padding:5px 8px;font-size:12px;" placeholder="&#x1F50E; Filter my investments" oninput="(function(q){q=q.toLowerCase();Array.prototype.forEach.call(document.querySelectorAll(\'[data-inv]\'),function(c){c.style.display=c.getAttribute(\'data-inv\').indexOf(q)>=0?\'\':\'none\';});})(this.value)"/>'
        + '<select class="cfg-input" style="margin:0;width:auto;padding:5px;font-size:12px;" onchange="window.cfgGame._invSort(this.value)"><option value="">Sort…</option><option value="earned">Earned ↓</option><option value="roi">ROI ↓</option><option value="invested">Invested ↓</option><option value="daily">Daily ↓</option></select></div>'
        + '<div id="cfg-inv-list">' + rows + '</div>';
      state._invRows = investments;
    }).catch(function () {
      bodyEl.innerHTML = '<div style="color:#ff6060;text-align:center;padding:20px;">Could not load investments.</div>';
    });
  }

  function withdrawInvestment(plotId, isLocked, invested) {
    if (!state.player) return;
    var msg = isLocked
      ? 'Early withdrawal will incur a 10% fee (' + fmtGold(Math.floor(invested * 0.1)) + ' gold penalty). Continue?'
      : 'Withdraw your investment of ' + fmtGold(invested) + ' gold from this plot?';
    if (!confirm(msg)) return;
    apiPost('/invest/withdraw', { userId: state.player.userId, plotId: plotId }).then(function (data) {
      state.player.gold = safeNum(state.player.gold) + safeNum(data.refund);
      updateHUD();
      saveSession(state.player);
      showToast('Withdrawn ' + fmtGold(data.refund) + ' gold.' + (data.fee > 0 ? ' (' + fmtGold(data.fee) + ' penalty)' : ''), 'success');
      renderInvestmentsPanel();
      delete _investIds[String(plotId)]; _renderInvestMarkers(); _loadInvestMarkers(true);
      syncPlayer();
    }).catch(function (e) { showToast(e.message || 'Withdrawal failed', 'error'); });
  }

  function setInvestAllocation(plotId, allocation) {
    if (!state.player) return;
    apiPost('/invest/set-allocation', { userId: state.player.userId, plotId: plotId, allocation: allocation }).then(function () {
      showToast('Allocation updated to: ' + allocation.replace('_', ' '), 'success');
    }).catch(function (e) { showToast(e.message || 'Could not update allocation', 'error'); });
  }

  /* =========================================================================
   *  MARKET PANEL
   * ========================================================================= */
  function renderMarketPanel() {
    // Marketplace v2: full-page market (tm-market.js). The classic panel is the fallback.
    if (window.TMMarket && typeof window.TMMarket.open === 'function') {
      var mp = el('cfg-market-panel'); if (mp) mp.classList.remove('open');
      window.TMMarket.open();
      return;
    }
    return renderMarketPanelClassic();
  }
  function renderMarketPanelClassic() {
    var panel = el('cfg-market-panel');
    if (!panel) return;
    _refreshOkkRatesIfNeeded();

    var NOW = Date.now();
    var isCacheFresh = state._marketTs
      && (NOW - state._marketTs) < _MARKET_CACHE_TTL_MS;

    var dataPromise = isCacheFresh
      ? Promise.resolve({ listings: state.market })
      : apiGet('/market');

    if (!isCacheFresh) {
      panel.innerHTML = '<div class="cfg-panel-header">'
        + '<span class="cfg-panel-title">&#x1F6D2; Market</span>'
        + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
        + '</div><div class="cfg-panel-body"><div style="text-align:center;color:#888;padding:20px;">'
        + '<span class="cfg-spinner"></span> Loading market...</div></div>';
    }

    return dataPromise.then(function (data) {
      var listings = Array.isArray(data) ? data : (data.listings || data.plots || []);
      state.market = listings;
      state._marketTs = Date.now();
      return listings;
    }).catch(function () { return state.market || []; }).then(function (listings) {
      var p = state.player;
      var myPlots = Array.isArray(p && p.myPlots) ? p.myPlots : (Array.isArray(p && p.plots) ? p.plots : []);
      var listedByPlotId = {};
      (listings || []).forEach(function (item) {
        var listedPid = item && (item.plotId || item.id);
        if (listedPid !== undefined && listedPid !== null) listedByPlotId[String(listedPid)] = true;
      });
      var myOptions = myPlots.filter(_isValidPlotEntry).map(function (pl) {
        var pid = pl.plotId || pl.id || pl;
        if (listedByPlotId[String(pid)]) return '';
        return '<option value="' + pid + '">' + String(pid).slice(-12) + '</option>';
      }).join('');

      var listRows = '';
      if (!listings || listings.length === 0) {
        listRows = '<div style="text-align:center;color:#888;padding:20px 0;">No plots listed yet.</div>';
      } else {
        listRows = listings.map(function (item) {
          var pid    = item.plotId || item.id;
          var price  = safeNum(item.price);
          var region = escapeHtml(plotRegionName(item));
          var score  = item.mineralScore !== null && item.mineralScore !== undefined ? item.mineralScore : '?';
          var seller = item.sellerName || item.owner || 'Unknown';
          var isOwn  = p && (item.sellerId === p.userId || item.ownerId === p.userId);
          var isSystemItem = item.systemListing || item.seller === _SYSTEM_USER_ID;
          var safePid = sanitizeId(pid);
          return '<div class="cfg-market-card"' + (isSystemItem ? ' style="border-color:rgba(140,80,255,0.55);background:rgba(100,60,180,0.08);"' : '') + '>'
            + '<div style="flex:1">'
            + '<div class="cfg-plot-id">&#x1F4CD; ' + String(safePid).slice(-12) + (isSystemItem ? ' <span style="font-size:9px;padding:1px 5px;border-radius:4px;background:rgba(140,80,255,0.25);color:#c0a0ff;">SYSTEM</span>' : '') + '</div>'
            + '<div class="cfg-plot-meta">' + region + ' &middot; Score: ' + score + '</div>'
            + '<div class="cfg-plot-meta" style="color:#aaa">Seller: ' + (isSystemItem ? '&#x1F3DB;&#xFE0F; System Reserve' : seller) + '</div>'
            + '</div>'
            + '<div style="text-align:right">'
            + '<div class="cfg-market-price">&#x1F4B0; ' + fmtGold(price) + '</div>'
            + (isOwn && !isSystemItem
              ? '<button class="cfg-btn danger" style="margin-top:6px;font-size:11px;padding:5px 10px;"'
                + ' onclick="window.cfgGame._unlistPlot(\'' + safePid + '\')">Unlist</button>'
              : '<button class="cfg-btn green" style="margin-top:6px;font-size:11px;padding:5px 10px;"'
                + ' onclick="window.cfgGame._buyPlot(\'' + safePid + '\',' + price + ')">Buy</button>')
            + '</div></div>';
        }).join('');
      }

      var bodyEl = panel.querySelector('.cfg-panel-body');
      if (bodyEl) {
        // Build enhanced listing rows with plot value and details
        var listRowsEnhanced = '';
        if (!listings || listings.length === 0) {
          listRowsEnhanced = '<div style="text-align:center;color:#888;padding:20px 0;">No plots listed yet.</div>';
        } else {
          listRowsEnhanced = listings.map(function (item) {
            var pid      = item.plotId || item.id;
            var price    = safeNum(item.price);
            var plot     = item.plot || item;
            var region   = escapeHtml(plotRegionName(plot.region ? plot : Object.assign({}, plot, { region: item.region })));
            var score    = (plot.mineralScore !== null && plot.mineralScore !== undefined) ? plot.mineralScore : '?';
            var seller   = item.sellerName || plot.ownerName || item.owner || 'Unknown';
            var sellerUid = sanitizeId(item.sellerId || item.seller || plot.ownerId || plot.ownerUserId || plot.owner || '');
            var isOwn    = p && (item.seller === p.userId || plot.owner === p.userId);
            var safePid  = sanitizeId(pid);
            var pv       = item.plotValue || (plot && computePlotValue(plot)) || null;
            var upgTier  = plot.upgradeTier || 1;
            var upgNames = ['', 'Basic', 'Improved', 'Advanced', 'Premium'];
            var upgLabel = upgNames[upgTier] || 'Basic';
            var invested = safeNum(plot.totalInvested);
            var pvLabel  = pv ? '<span style="color:#ffd700;font-size:11px;">Value: ' + fmtGold(pv) + '</span>' : '';
            var invLabel = invested > 0 ? ' &middot; <span style="color:#bf9;font-size:11px;">Invested: ' + fmtGold(invested) + '</span>' : '';
            var isSystemItem = item.systemListing || item.seller === _SYSTEM_USER_ID || (plot && plot.owner === _SYSTEM_USER_ID);
            return '<div class="cfg-market-card"' + (isSystemItem ? ' style="border-color:rgba(140,80,255,0.55);background:rgba(100,60,180,0.08);"' : '') + '>'
              + '<div style="flex:1">'
              + '<div class="cfg-plot-id">&#x1F4CD; ' + String(safePid).slice(-12) + (isSystemItem ? ' <span style="font-size:9px;padding:1px 5px;border-radius:4px;background:rgba(140,80,255,0.25);color:#c0a0ff;">SYSTEM</span>' : '') + '</div>'
              + '<div class="cfg-plot-meta">' + region + ' &middot; Score: ' + score + ' &middot; Tier: ' + upgLabel + '</div>'
              + '<div class="cfg-plot-meta" style="color:#aaa">Seller: ' + (isSystemItem ? '&#x1F3DB;&#xFE0F; System Reserve' : seller) + '</div>'
              + (!isSystemItem && sellerUid ? '<button class="cfg-btn" style="margin-top:5px;font-size:10px;padding:3px 8px;" onclick="window.cfgGame._showSocialProfile(\'' + sellerUid + '\')">&#x1F464; Seller Profile</button>' : '')
              + '<div class="cfg-plot-meta" style="margin-top:2px;">' + pvLabel + invLabel + '</div>'
              + '</div>'
              + '<div style="text-align:right">'
              + '<div class="cfg-market-price">&#x1F4B0; ' + fmtGold(price) + '</div>'
              + (isOwn && !isSystemItem
                ? '<button class="cfg-btn danger" style="margin-top:6px;font-size:11px;padding:5px 10px;"'
                  + ' onclick="window.cfgGame._unlistPlot(\'' + safePid + '\')">Unlist</button>'
                : '<button class="cfg-btn green" style="margin-top:6px;font-size:11px;padding:5px 10px;"'
                  + ' onclick="window.cfgGame._buyPlot(\'' + safePid + '\',' + price + ')">Buy</button>')
              + '</div></div>';
          }).join('');
        }

        // Build listing form with plot value hint
        var myOptions = myPlots.filter(_isValidPlotEntry).map(function (pl) {
          var pid = pl.plotId || pl.id || pl;
          if (listedByPlotId[String(pid)]) return '';
          var pv  = computePlotValue(pl);
          return '<option value="' + pid + '" data-value="' + pv + '">' + String(pid).slice(-12) + ' (value ~' + fmtGold(pv) + ')</option>';
        }).join('');

        bodyEl.innerHTML = '<div style="display:flex;gap:6px;justify-content:flex-end;margin-bottom:6px;">'
          + '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;" onclick="window.cfgGame._showPanel(\'rankings\')">&#x1F3C6; Leaderboard</button>'
          + '</div>'
          + '<div class="cfg-section-label">Listed Plots</div>'
          + listRowsEnhanced
          + '<div class="cfg-section-label">List Your Plot for Sale</div>'
          + '<div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,215,0,0.15);border-radius:10px;padding:14px;">'
          + '<div style="color:#aaa;font-size:11px;margin-bottom:8px;">Set your own price. Investors get their share automatically when sold.</div>'
          + '<label class="cfg-form-label">Select Plot</label>'
          + '<select class="cfg-input" id="cfg-list-plot-select" style="background:#111;" onchange="window.cfgGame._onListPlotSelectChange()">'
          + '<option value="" data-value="0">&mdash; choose a plot &mdash;</option>' + myOptions + '</select>'
          + '<div id="cfg-list-plot-hint" style="font-size:11px;color:#ffd700;margin:4px 0 6px;min-height:16px;"></div>'
          + '<div id="cfg-list-plot-breakdown" style="display:none;margin-bottom:8px;padding:8px;background:rgba(255,215,0,0.06);border:1px solid rgba(255,215,0,0.2);border-radius:8px;color:#d8c89d;font-size:10.5px;line-height:1.55;"></div>'
          + '<label class="cfg-form-label">Price (gold)</label>'
          + '<input class="cfg-input" id="cfg-list-price" type="number" min="1" placeholder="Suggested: plot value"/>'
          + '<button class="cfg-btn" style="width:100%;padding:11px;" onclick="window.cfgGame._listMyPlot()">'
          + '&#x1F3F7;&#xFE0F; List for Sale</button></div>';
      }
    });
  }

  /* =========================================================================
   *  BUILDERBACKS PHYSICAL ASSET SHOP PANEL
   * ========================================================================= */

  // ── Infographic helper: single annotation call-out ─────────────────────────
  function _bbAnnotation(icon, title, body) {
    return '<div style="background:rgba(255,215,0,0.04);border:1px solid rgba(255,215,0,0.14);border-radius:8px;padding:8px 10px;display:flex;gap:8px;align-items:flex-start;">'
      + '<span style="font-size:18px;flex-shrink:0;line-height:1.2;">' + icon + '</span>'
      + '<div><div style="font-size:9px;font-weight:800;color:#ffd700;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:2px;">' + title + '</div>'
      + '<div style="font-size:10px;color:#aaa;line-height:1.35;">' + body + '</div></div>'
      + '</div>';
  }

  // ── Infographic helper: tier comparison table row ───────────────────────────
  function _bbTableRow(name, oz, val, price, color, featured) {
    var bg = featured ? 'rgba(255,215,0,0.07)' : 'transparent';
    var fw = featured ? '700' : '400';
    return '<div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;background:' + bg + ';border-top:1px solid rgba(255,255,255,0.06);">'
      + '<div style="padding:5px 6px;font-size:10px;color:' + color + ';font-weight:' + fw + ';">' + name + (featured ? ' &#x2B50;' : '') + '</div>'
      + '<div style="padding:5px 6px;font-size:10px;color:#ffd700;font-weight:' + fw + ';">' + oz + '</div>'
      + '<div style="padding:5px 6px;font-size:10px;color:#aaa;">' + val + '</div>'
      + '<div style="padding:5px 6px;font-size:10px;color:#ffd700;font-weight:' + fw + ';">' + price + '</div>'
      + '</div>';
  }

  // ── How-It-Works helper: single step ───────────────────────────────────────
  function _bbStep(num, color, icon, title, desc) {
    return '<div style="display:flex;gap:12px;align-items:flex-start;padding:10px 12px;background:rgba(255,255,255,0.03);border-radius:10px;">'
      + '<div style="flex-shrink:0;width:28px;height:28px;border-radius:50%;background:' + color + '22;border:2px solid ' + color + ';display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;color:' + color + ';">' + num + '</div>'
      + '<div style="flex:1;">'
      + '<div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">'
      + '<span style="font-size:16px;line-height:1;">' + icon + '</span>'
      + '<span style="font-size:12px;font-weight:800;color:#f5f5f5;letter-spacing:0.3px;">' + title + '</span>'
      + '</div>'
      + '<div style="font-size:11px;color:#aaa;line-height:1.4;">' + desc + '</div>'
      + '</div>'
      + '</div>';
  }

  // ── How-It-Works helper: arrow connector ───────────────────────────────────
  function _bbStepArrow() {
    return '<div style="text-align:center;font-size:14px;color:rgba(255,215,0,0.35);line-height:1;margin:2px 0;">&#x25BC;</div>';
  }

  // ── Goldback Vault — ARAYA Energy (⚡) lock / investment (no PayPal / physical) ──
  // Goldbacks are now an in-game mechanic: reserve (lock) ARAYA Energy (⚡) for a term
  // to earn yield and (higher tiers) boost your plots. Locking Energy "to the game"
  // reduces spendable balance until maturity, then pays the yield on claim.
  var BB_TIERS = [
    { d: 7,  rate: 0.03, boost: 0  },
    { d: 30, rate: 0.12, boost: 5  },
    { d: 90, rate: 0.40, boost: 15 }
  ];
  function _bbLockKey() { return 'cfgGoldbackLocks_' + ((state.player && state.player.userId) || 'guest'); }
  function _bbGetLocks() { try { return JSON.parse(localStorage.getItem(_bbLockKey())) || []; } catch (e) { return []; } }
  function _bbSaveLocks(a) { try { localStorage.setItem(_bbLockKey(), JSON.stringify(a)); } catch (e) {} }
  function _bbAccrued(p) {
    var elapsed = Date.now() - p.startTs, term = p.termDays * 86400000;
    return p.amount * p.rate * Math.min(1, elapsed / term);
  }
  function _bbDaysLeft(p) { return Math.max(0, Math.ceil((p.startTs + p.termDays * 86400000 - Date.now()) / 86400000)); }
  function _bbLockedTotal() { return _bbGetLocks().reduce(function (s, p) { return s + p.amount; }, 0); }

  function renderBuilderBacksPanel() {
    var panel = el('cfg-builderbacks-panel');
    if (!panel) return;
    var bal    = safeNum(state.player && state.player.arayaEnergyBalance);
    var locks  = _bbGetLocks();
    var lockedTotal = _bbLockedTotal();
    var available   = Math.max(0, bal - lockedTotal);

    var termOpts = BB_TIERS.map(function (t) {
      return '<option value="' + t.d + '">' + t.d + '-day &middot; +' + Math.round(t.rate * 100) + '% yield'
        + (t.boost ? ' &middot; +' + t.boost + '% plot boost' : '') + '</option>';
    }).join('');

    var posHtml = locks.length ? locks.map(function (p) {
      var acc    = _bbAccrued(p);
      var mature = Date.now() >= p.startTs + p.termDays * 86400000;
      return '<div style="background:rgba(255,215,0,0.06);border:1px solid rgba(255,215,0,0.22);border-radius:9px;padding:10px;margin-bottom:8px;">'
        + '<div style="display:flex;justify-content:space-between;font-size:12px;color:#ffd86b;font-weight:700;">'
        + '<span>&#x1F512; ' + fmtGold(p.amount) + ' Energy &middot; ' + p.termDays + 'd &middot; +' + Math.round(p.rate * 100) + '%</span>'
        + '<span>' + (mature ? 'Matured' : _bbDaysLeft(p) + 'd left') + '</span></div>'
        + '<div style="font-size:11px;color:#bbb;margin-top:4px;">Accrued yield: &#x26A1;' + fmtGold(Math.round(acc)) + '</div>'
        + (mature
            ? '<button class="cfg-btn green" style="width:100%;margin-top:8px;padding:8px;" onclick="window.cfgGame._unlockGoldback(\'' + sanitizeId(p.id) + '\')">&#x2705; Unlock &amp; claim +&#x26A1;' + fmtGold(Math.round(p.amount * p.rate)) + '</button>'
            : '<div style="font-size:10px;color:#777;margin-top:6px;">Locked until maturity &mdash; yield accrues continuously.</div>')
        + '</div>';
    }).join('') : '<div style="color:#888;font-size:12px;padding:6px 0;">No active Goldback locks yet. Lock some Energy above to start earning.</div>';

    panel.innerHTML = '<div class="cfg-panel-header">'
      + '<span class="cfg-panel-title">&#x1F3E6; Goldback Vault</span>'
      + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
      + '</div>'
      + '<div class="cfg-panel-body">'
      + '<div style="text-align:center;padding:6px 0 14px;">'
      + '<div style="font-size:20px;font-weight:900;letter-spacing:1px;color:#ffd700;">GOLDBACK VAULT</div>'
      + '<div style="font-size:11px;color:#aaa;letter-spacing:1px;text-transform:uppercase;margin-top:3px;">Lock ARAYA Energy (⚡) &middot; Earn Yield &middot; Boost Plots</div>'
      + '</div>'
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;">'
      + '<div style="background:rgba(0,0,0,0.4);border:1px solid rgba(255,215,0,0.2);border-radius:9px;padding:10px;text-align:center;"><div style="font-size:10px;color:#888;">Available</div><div style="font-size:18px;color:#ffd86b;font-weight:800;">&#x26A1;' + fmtGold(available) + '</div></div>'
      + '<div style="background:rgba(0,0,0,0.4);border:1px solid rgba(255,215,0,0.2);border-radius:9px;padding:10px;text-align:center;"><div style="font-size:10px;color:#888;">Locked</div><div style="font-size:18px;color:#c8a84b;font-weight:800;">&#x1F512;' + fmtGold(lockedTotal) + '</div></div>'
      + '</div>'
      + '<div style="font-size:11px;color:#aaa;line-height:1.5;margin-bottom:12px;">'
      + 'A <strong style="color:#ffd700;">Goldback</strong> locks your ARAYA Energy (⚡) into the game for a fixed term. It stays reserved (unspendable) until maturity, then you claim it back plus yield. Longer terms pay more and boost your plots’ mining output. This keeps Energy working for you inside the ecosystem.'
      + '</div>'
      + '<div class="cfg-section-label">&#x1F513; Lock Energy into a Goldback</div>'
      + '<div style="display:flex;gap:8px;margin-bottom:8px;">'
      + '<input class="cfg-input" id="cfg-bb-lock-amt" type="number" min="1" placeholder="Energy amount" style="margin:0;flex:1;"/>'
      + '<select class="cfg-input" id="cfg-bb-lock-term" style="margin:0;flex:1.4;">' + termOpts + '</select>'
      + '</div>'
      + '<button class="cfg-btn purple" style="width:100%;padding:11px;margin-bottom:16px;" onclick="window.cfgGame._lockGoldback()">&#x1F512; Lock into Goldback</button>'
      + '<div class="cfg-section-label">Your Goldbacks</div>'
      + posHtml
      + '<div style="font-size:9px;color:#555;margin-top:12px;line-height:1.5;">In-game Energy is a placeholder for on-chain Energy until the market-cap milestone. Goldback locks are tracked in-game now; on-chain vault settlement follows at unlock. No physical product is sold.</div>'
      + '</div>';
  }

  function lockGoldback() {
    if (!state.player) { showLoginModal(); return; }
    var amtEl = el('cfg-bb-lock-amt'), termEl = el('cfg-bb-lock-term');
    var amt = amtEl ? parseInt(amtEl.value, 10) : 0;
    var term = termEl ? parseInt(termEl.value, 10) : 0;
    var tier = BB_TIERS.filter(function (t) { return t.d === term; })[0];
    if (!amt || amt < 1) { showToast('Enter a Energy amount to lock.', 'error'); return; }
    if (!tier) { showToast('Choose a lock term.', 'error'); return; }
    var available = Math.max(0, safeNum(state.player.arayaEnergyBalance) - _bbLockedTotal());
    if (amt > available) { showToast('Not enough available Energy. You have ⚡' + fmtGold(available) + '.', 'error'); return; }
    var locks = _bbGetLocks();
    locks.push({ id: 'gb' + Date.now(), amount: amt, termDays: tier.d, rate: tier.rate, boost: tier.boost, startTs: Date.now() });
    _bbSaveLocks(locks);
    try { if (global.ArayaEconomy && global.ArayaEconomy.logEvent) global.ArayaEconomy.logEvent('lock', 'gameplay', { context: { game: 'clark-fork-gold', term: tier.d }, amount: amt }); } catch (e) {}
    showToast('\uD83D\uDD12 Locked \u26A1' + fmtGold(amt) + ' for ' + tier.d + ' days (+' + Math.round(tier.rate * 100) + '% yield).', 'success');
    renderBuilderBacksPanel();
  }

  function unlockGoldback(id) {
    var locks = _bbGetLocks();
    var pos = locks.filter(function (p) { return p.id === id; })[0];
    if (!pos) return;
    if (Date.now() < pos.startTs + pos.termDays * 86400000) { showToast('This Goldback has not matured yet.', 'error'); return; }
    var yield_ = Math.round(pos.amount * pos.rate);
    _bbSaveLocks(locks.filter(function (p) { return p.id !== id; }));
    if (state.player) state.player.arayaEnergyBalance = safeNum(state.player.arayaEnergyBalance) + yield_;
    try { if (global.ArayaEconomy && global.ArayaEconomy.logEvent) global.ArayaEconomy.logEvent('earn', 'gameplay', { context: { game: 'clark-fork-gold', source: 'goldback-yield' }, amount: yield_ }); } catch (e) {}
    if (typeof updateHUD === 'function') updateHUD();
    saveSession(state.player);
    showToast('\u2705 Goldback unlocked! +\u26A1' + fmtGold(yield_) + ' yield claimed.', 'success');
    renderBuilderBacksPanel();
  }

  function buyPlot(plotId, price) {
    if (!state.player) return;
    if (!confirm('Buy this plot for ' + fmtGold(price) + ' gold?')) return;
    var btn = el('cfg-buy-plot-btn');
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.innerHTML = '<span class="cfg-spinner"></span> Buying…'; }
    showToast('\u23F3 Processing purchase\u2026', 'info', 15000);
    return apiPost('/buy-plot', { userId: state.player.userId, plotId: plotId }).then(function (data) {
      state.player.gold = data.goldBalance !== undefined ? safeNum(data.goldBalance) : Math.max(0, (state.player.gold || 0) - price);
      // Add to player's plot list
      if (!state.player.myPlots) state.player.myPlots = [];
      var plot = data.plot || {};
      state.player.myPlots.push({
        plotId       : plotId,
        region       : plot.region || plotRegion({ plotId: plotId, lat: plot.lat, lng: plot.lng }),
        mineralScore : plot.mineralScore || 50,
        state        : 'claimed',
        owner        : state.player.userId,
        xpPool       : safeNum(plot.xpPool),
        pricePaid    : safeNum(price),   // anti-mint: sale value grounds in what was paid
      });
      var prevOwner = state.plots[plotId] ? (state.plots[plotId].ownerName || state.plots[plotId].owner || '') : '';
      if (state.plots[plotId]) {
        // the map record is now yours: no longer for sale, your name, your colour
        var sp = state.plots[plotId];
        sp.pricePaid = safeNum(price); sp.state = 'claimed'; sp.owner = state.player.userId;
        sp.ownerName = state.player.displayName || state.player.username || sp.ownerName;
        sp.price = null; sp.listPrice = null; sp.forSale = false; sp.listing = null;
        if (plot && typeof plot === 'object') Object.keys(plot).forEach(function (k) { if (plot[k] !== undefined) sp[k] = plot[k]; });
        sp.state = 'claimed'; sp.owner = state.player.userId;
      }
      // ownership history is written by the server (cfg_plot_ledger) with both names
      setTimeout(function () { try { _loadPlotHistory(plotId); } catch (_) {} }, 1500);
      state.player.plotCount = (state.player.plotCount || 0) + 1;
      updateHUD();
      saveSession(state.player);
      // Update map color for purchased plot
      updatePlotColor(plotId, 'owned');
      // Invalidate cached tile data so the newly owned plot shows immediately on the next load
      state._worldPlotsCache = {};
      showToast('\u2705 Plot purchased! Start mining in the Mine tab.', 'success');
      hideAllPanels();
      syncPlayer();
    }).catch(function (e) {
      if (btn) { btn.disabled = false; btn.setAttribute('aria-busy', 'false'); btn.innerHTML = '&#x1F4B0; Buy for ' + fmtGold(price) + ' gold'; }
      showToast(e.message || 'Purchase failed', 'error');
    });
  }

  function listMyPlot() {
    var selEl  = el('cfg-list-plot-select');
    var prEl   = el('cfg-list-price');
    var plotId = selEl ? selEl.value : '';
    var price  = prEl  ? parseFloat(prEl.value) : 0;
    if (!plotId)          { showToast('Select a plot to list', 'error'); return; }
    if (!price || price < 1) { showToast('Enter a valid price', 'error'); return; }
    return apiPost('/list-plot', { userId: state.player.userId, plotId: plotId, price: price }).then(function () {
      if (state.plots[plotId]) {
        state.plots[plotId].price = price;
        state.plots[plotId].state = 'for_sale';
      }
      updatePlotColor(plotId, 'for_sale');
      showToast('Plot listed!', 'success');
      state._marketTs = 0; // invalidate market cache
      renderMarketPanel();
    }).catch(function (e) { showToast(e.message || 'Failed to list plot', 'error'); });
  }

  function unlistPlot(plotId) {
    return apiPost('/unlist-plot', { userId: state.player.userId, plotId: plotId }).then(function () {
      if (state.plots[plotId]) {
        state.plots[plotId].price = null;
        state.plots[plotId].state = 'claimed';
      }
      updatePlotColor(plotId, 'owned');
      showToast('Listing removed.', 'success');
      state._marketTs = 0; // invalidate market cache
      renderMarketPanel();
    }).catch(function (e) { showToast(e.message || 'Failed to unlist', 'error'); });
  }

  /** Called when the "Select Plot" dropdown in the List form changes.
   *  Updates the hint text and pre-fills the price with the suggested value. */
  function onListPlotSelectChange() {
    var selEl  = el('cfg-list-plot-select');
    var hintEl = el('cfg-list-plot-hint');
    var brEl   = el('cfg-list-plot-breakdown');
    var prEl   = el('cfg-list-price');
    if (!selEl) return;
    var opt = selEl.options[selEl.selectedIndex];
    var pv  = opt ? safeNum(opt.getAttribute('data-value')) : 0;
    var pid = opt ? String(opt.value || '') : '';
    var save = (pid && state.player) ? _mineSave(pid) : null;
    var vm = _idleValueModel(save);
    var suggested = vm && vm.baseGoldYear > 0 ? vm.baseGoldYear : pv;
    if (hintEl) {
      hintEl.textContent = suggested > 0 ? 'Suggested base list price: ' + fmtGold(suggested) + ' gold (12-month idle value)' : '';
    }
    if (brEl) {
      if (vm && suggested > 0) {
        brEl.style.display = 'block';
        brEl.innerHTML = '⚡ Idle income: +' + vm.ratePerMin.toFixed(2) + '/min &middot; ⚡' + Math.round(vm.energyDaily).toLocaleString() + '/day'
          + '<br/>📅 30-day projection: ⚡' + Math.round(vm.energy30d).toLocaleString() + ' &middot; ' + fmtGold(Math.round(vm.energy30d * vm.goldPerEnergy)) + ' gold'
          + (vm.arayaUsd > 0 ? ' &middot; ' + fmtUsd(vm.usd30d) : '')
          + '<br/>🏷️ 12-month base value: <b>' + fmtGold(vm.baseGoldYear) + ' gold</b>'
          + (vm.arayaUsd > 0 ? ' (' + fmtUsd(vm.usdYear) + ')' : '')
          + '<br/>🔎 Rate inputs: ' + fmtGold(vm.goldPerEnergy) + ' gold/⚡'
          + (vm.arayaUsd > 0 ? ' &middot; ' + fmtUsd(vm.arayaUsd) + '/⚡ Energy' : ' &middot; Energy USD pending live rate');
      } else {
        brEl.style.display = 'none';
        brEl.innerHTML = '';
      }
    }
    if (prEl && suggested > 0 && !prEl.value) {
      prEl.value = Math.round(suggested);
    }
  }

  /** Cash in a plot immediately for CASH_IN_RATE of its computed value.
   *  @param {string} plotId */
  function cashInPlot(plotId) {
    if (!state.player) return;
    var plot = state.plots[plotId];
    // Build confirmation message — always show value estimate (computed client-side if plot data available)
    var dist = plot ? computeCashInDistribution(plot) : { plotValue: 0, ownerPayout: 0, cashInTotal: 0, investorPayouts: [] };
    var msg  = 'Cash in this plot?\n\n';
    if (dist.plotValue > 0) {
      msg += 'Estimated value: ' + fmtGold(dist.plotValue) + ' gold\n';
      msg += 'You receive (' + Math.round(_CASH_IN_RATE * 100) + '%): ~' + fmtGold(dist.ownerPayout) + ' gold\n';
      if (dist.investorPayouts.length > 0) {
        msg += 'Investors refunded: ~' + fmtGold(dist.cashInTotal - dist.ownerPayout) + ' gold\n';
      }
    } else {
      msg += 'You will receive 65% of the plot\'s computed value.\n';
    }
    msg += '\nThe plot will be released and become available to claim again.';
    if (!confirm(msg)) return;

    var safePid = sanitizeId(plotId);
    var btnId   = 'cfg-cash-in-btn-' + safePid;
    var btn     = el(btnId);
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.innerHTML = '<span class="cfg-spinner"></span> Cashing in…'; }
    showToast('&#x23F3; Processing cash-in…', 'info', 15000);

    return apiPost('/cash-in-plot', { userId: state.player.userId, plotId: plotId }).then(function (data) {
      state.player.gold = data.goldBalance !== undefined ? safeNum(data.goldBalance) : (state.player.gold || 0) + safeNum(data.ownerPayout);
      // Remove from myPlots
      if (state.player.myPlots) {
        state.player.myPlots = state.player.myPlots.filter(function (p) { return (p.plotId || p.id || p) !== plotId; });
      }
      state.player.plotCount = Math.max(0, (state.player.plotCount || 1) - 1);
      updateHUD();
      saveSession(state.player);
      // Update map color — plot is now unclaimed
      updatePlotColor(plotId, 'unclaimed');
      state._worldPlotsCache = {};
      var payMsg = '✅ Cashed in for ' + fmtGold(data.ownerPayout) + ' gold!';
      if (data.investorPayouts && data.investorPayouts.length > 0) {
        payMsg += '\nInvestors refunded: ' + fmtGold(data.cashInTotal - data.ownerPayout) + ' gold.';
      }
      showToast(payMsg, 'success', 4000);
      hideAllPanels();
      syncPlayer();
    }).catch(function (e) {
      if (btn) { btn.disabled = false; btn.setAttribute('aria-busy', 'false'); btn.innerHTML = '&#x1F4B0; Cash In'; }
      showToast(e.message || 'Cash-in failed', 'error');
    });
  }

  /**
   * Sell a mine plot to the system at market value.
   * Costs ARAYA Energy (⚡); the system re-lists the plot at a markup preserving all upgrades.
   * @param {string} plotId
   */
  function systemBuybackPlot(plotId) {
    if (!state.player) return;
    var plot = state.plots[plotId];
    if (!plot) { showToast('Plot data not found.', 'error'); return; }
    var _mine = Array.isArray(state.player.myPlots) && state.player.myPlots.some(function (p) {
      return String(p && (p.plotId || p.id || p)) === String(plotId);
    });
    if (!_mine) { showToast('You don\'t own this plot — only owned plots can be sold.', 'error'); return; }
    var safePid = sanitizeId(plotId), btn = el('cfg-system-buyback-btn-' + safePid);
    // Quick sale: the server prices it from the plot's real value (well under a player sale),
    // capped by what you paid + built; you're paid in gold; the fee is Energy.
    apiGet('/plot/' + encodeURIComponent(plotId) + '/quick-sell?userId=' + encodeURIComponent(state.player.userId)).then(function (q) {
      if (!q || !q.ok) throw new Error((q && q.error) || 'Could not price this plot');
      if (q.reason) { showToast(q.reason, 'error', 6000); return; }
      var msg = '🏦 Quick-sell this plot to the System Reserve?\n\n'
        + '  You receive:   ' + fmtGold(q.payout) + ' gold (instantly)\n'
        + '  Fee:           ' + q.feeTm + ' Energy\n'
        + '  Full value:    ' + fmtGold(q.value) + ' gold — list it on the Market to get closer to this from a player\n'
        + '  Quick-sale ceiling: 70% of what you paid (' + fmtGold(q.paid) + ') + 60% of what you built since\n'
        + '\nThe system re-lists it at ' + fmtGold(q.relistPrice) + ' gold. Quick sales today: ' + q.todayCount + '/' + q.perDay + '.';
      if (!confirm(msg)) return;
      if (safeNum(state.player.arayaEnergyBalance) < q.feeTm) { showToast('You need ' + q.feeTm + ' Energy for the quick-sale fee.', 'error'); return; }
      if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.innerHTML = '<span class="cfg-spinner"></span> Selling…'; }
      return apiPost('/system-buyback-plot', { userId: state.player.userId, plotId: plotId }).then(function (data) {
        if (!data || !data.ok) throw new Error((data && data.error) || 'Quick sale failed');
        state.player.gold = data.goldBalance !== undefined ? safeNum(data.goldBalance) : (state.player.gold || 0) + safeNum(data.ownerPayout);
        if (data.arayaEnergyBalance !== undefined) state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
        if (state.player.myPlots) state.player.myPlots = state.player.myPlots.filter(function (p) { return (p.plotId || p.id || p) !== plotId; });
        state.player.plotCount = Math.max(0, (state.player.plotCount || 1) - 1);
        if (state.plots[plotId]) {
          var sp = state.plots[plotId];
          sp.owner = _SYSTEM_USER_ID; sp.ownerId = _SYSTEM_USER_ID; sp.ownerName = 'System Reserve';
          sp.price = data.systemListPrice; sp.state = 'for_sale';
        }
        updateHUD(); saveSession(state.player); updatePlotColor(plotId, 'for_sale');
        state._marketTs = 0; state._worldPlotsCache = {};
        showToast('✅ Sold for ' + fmtGold(data.ownerPayout) + ' gold. The System Reserve re-listed it at ' + fmtGold(data.systemListPrice) + '.', 'success', 5000);
        hideAllPanels(); syncPlayer();
      });
    }).catch(function (e) {
      if (btn) { btn.disabled = false; btn.setAttribute('aria-busy', 'false'); btn.innerHTML = '&#x1F3E6; Quick-sell to System Reserve'; }
      showToast(e.message || 'Quick sale failed', 'error');
    });
  }
  // Live quote on the plot panel button
  function _loadQuickSellQuote(plotId) {
    var b = el('cfg-system-buyback-btn-' + sanitizeId(plotId)); if (!b || !state.player) return;
    apiGet('/plot/' + encodeURIComponent(plotId) + '/quick-sell?userId=' + encodeURIComponent(state.player.userId)).then(function (q) {
      b = el('cfg-system-buyback-btn-' + sanitizeId(plotId)); if (!b || !q || !q.ok) return;
      b.innerHTML = '&#x1F3E6; Quick-sell to System: <b>+' + fmtGold(q.payout) + ' gold</b> <span style="opacity:.75;font-size:11px">(' + q.feeTm + ' Energy fee)</span>';
      b.title = q.reason || ('Instant sale, paid in gold. Full value ' + fmtGold(q.value) + ' gold — list it on the Market to sell for more.');
      if (q.reason) { b.style.opacity = '0.6'; b.innerHTML += '<div style="font-size:10px;opacity:.85">' + escapeHtml(q.reason) + '</div>'; }
    }).catch(function () {});
  }


  /* =========================================================================
   *  RANKINGS PANEL
   * ========================================================================= */
  function renderRankingsPanel() {
    var panel = el('cfg-rankings-panel');
    if (!panel) return;

    var headerHtml = '<div class="cfg-panel-header">'
      + '<span class="cfg-panel-title">&#x1F3C6; Rankings</span>'
      + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
      + '</div>';

    function _buildRankingsBody(board) {
      var medals = ['&#x1F947;', '&#x1F948;', '&#x1F949;'];
      var tabs = '<div style="display:flex;gap:6px;margin-bottom:8px"><button class="cfg-btn" style="flex:1;font-size:12px;padding:7px;border-color:#ffd86b;color:#ffd86b">🏆 Top players</button><button class="cfg-btn" style="flex:1;font-size:12px;padding:7px" onclick="window.cfgGame._playStyleBoard(this)">🎭 Play styles</button></div>';
      return tabs + board.slice(0, 50).map(function (entry, i) {
        var uid = sanitizeId(entry.userId || '');
        return '<div class="cfg-lb-row" style="cursor:pointer;" onclick="window.cfgGame._showSocialProfile(\'' + uid + '\')">'
          + '<div class="cfg-lb-rank">' + (i < 3 ? medals[i] : (i + 1)) + '</div>'
          + '<div class="cfg-lb-name">' + escapeHtml(entry.displayName || entry.name || 'Miner')
          // (bug report 2026-10-18) plots, Energy and all-time earnings under the name
          + '<div style="font-size:10.5px;color:#9aa;font-weight:500;margin-top:2px;white-space:normal">🗺️ ' + fmtGold(entry.plotCount || 0) + ' plots · ⚡ ' + fmtGold(Math.floor(entry.energy || 0)) + ' Energy'
          + ((entry.earnedGold || entry.earnedTm) ? ' · all-time: 💰' + fmtGold(entry.earnedGold || 0) + ' + ⚡' + fmtGold(entry.earnedTm || 0) : '') + '</div></div>'
          + '<div style="color:#60c0ff;font-size:12px;margin-right:6px;">&#x2B50; ' + fmtGold(entry.xp || 0) + '</div>'
          + '<div class="cfg-lb-val">&#x1F4B0; ' + fmtGold(entry.gold || 0) + '</div>'
          + '</div>';
      }).join('') || '<div style="text-align:center;color:#888;padding:20px 0;">No rankings yet.</div>';
    }

    var NOW = Date.now();
    var isCacheFresh = state._leaderboardTs
      && (NOW - state._leaderboardTs) < _RANKINGS_CACHE_TTL_MS;

    if (isCacheFresh) {
      // Render from cache immediately — no network request needed
      panel.innerHTML = headerHtml + '<div class="cfg-panel-body">' + _buildRankingsBody(state.leaderboard) + '</div>';
      return;
    }

    panel.innerHTML = headerHtml
      + '<div class="cfg-panel-body"><div style="text-align:center;color:#888;padding:20px;">'
      + '<span class="cfg-spinner"></span> Loading rankings...</div></div>';

    return apiGet('/leaderboard').then(function (data) {
      var board = Array.isArray(data) ? data
        : (data.leaderboard || (data.global && data.global.xp) || data.players || []);
      state.leaderboard = board;
      state._leaderboardTs = Date.now();
      var bodyEl = panel.querySelector('.cfg-panel-body');
      if (bodyEl) bodyEl.innerHTML = _buildRankingsBody(board);
    }).catch(function () {
      var bodyEl = panel.querySelector('.cfg-panel-body');
      if (bodyEl) bodyEl.innerHTML = '<div style="text-align:center;color:#888;padding:20px 0;">Could not load rankings.</div>';
    });
  }

  /* =========================================================================
   *  PROFILE PANEL
   * ========================================================================= */
  function _purchaseLogHtml(p) {
    var log = (p && Array.isArray(p.purchaseLog)) ? p.purchaseLog.slice().reverse().slice(0, 15) : [];
    if (!log.length) return '<div style="color:#666;font-size:12px;margin-bottom:8px;">No purchases yet.</div>';
    return log.map(function (e) {
      var d = e.ts ? new Date(e.ts) : null;
      return '<div class="cfg-stat-row" style="font-size:12px;"><span>' + (e.kind === 'global_upgrade' ? '&#x1F3ED; ' : '&#x1F9F0; ') + escapeHtml(e.name || e.item)
        + '<br><span style="color:#777;font-size:10px;">' + (d ? d.toLocaleString() : '') + '</span></span>'
        + '<span>' + (e.gold ? fmtGold(e.gold) + ' &#x1F4B0;' : '') + (e.tm ? ' ' + fmtGold(e.tm) + ' &#x26A1;' : '') + '</span></div>';
    }).join('');
  }

  /** Global upgrades from the server catalog (effects, level gates, market-priced Energy). */
  function _renderGlobalUpgrades(p) {
    var box = el('cfg-global-upg'); if (!box || !p) return;
    apiGet('/global-upgrades?userId=' + encodeURIComponent(p.userId)).then(function (d) {
      var cat = (d && d.catalog) || [];
      var owned = (d && d.owned) || p.globalUpgrades || [];
      var installedAt = p.upgradeInstalledAt || {};
      var lvl = p.level || 1, admin = p.isAdmin === true;
      var totalIdle = 0; owned.forEach(function (id) { var u = cat.find(function (x) { return x.id === id; }); if (u) totalIdle += u.idleBoost || 0; });
      var perks = [];
      cat.forEach(function (u) { if (owned.indexOf(u.id) !== -1) (u.effects || []).slice(1).forEach(function (e) { perks.push(e); }); });
      var head = owned.length
        ? '<div style="margin-bottom:8px;padding:8px 10px;background:rgba(255,215,0,0.08);border:1px solid rgba(255,215,0,0.3);border-radius:8px;font-size:11px;color:#ffd700;">&#x26A1; Active: <strong>' + (1 + totalIdle).toFixed(2) + '&times;</strong> idle earnings on all plots'
          + (perks.length ? '<br>' + perks.map(escapeHtml).join(' &middot; ') : '') + '</div>'
        : '<div style="margin-bottom:8px;font-size:11px;color:#888;">Nothing built yet. Start with the Processing Mill (level 2).</div>';
      box.innerHTML = head + cat.map(function (u) {
        var isOwned = owned.indexOf(u.id) !== -1;
        var lockedLvl = !admin && lvl < (u.requiredLevel || 1);
        var lockedReq = !admin && u.requires && owned.indexOf(u.requires) === -1;
        var reqName = u.requires ? ((cat.find(function (x) { return x.id === u.requires; }) || {}).name || u.requires) : '';
        var tm = u.tmCost != null ? u.tmCost : u.arayaCost;
        var afford = (p.gold || 0) >= u.goldCost && (p.arayaEnergyBalance || 0) >= tm;
        var btn;
        if (isOwned) btn = '<span style="color:#7cff9b;font-size:11px;font-weight:700;text-align:right;">&#x2705; Built' + (installedAt[u.id] ? '<br><span style="color:#888;font-weight:400;">' + new Date(installedAt[u.id]).toLocaleDateString() + '</span>' : '') + '</span>';
        else if (lockedLvl) btn = '<span style="color:#888;font-size:11px;text-align:right;">&#x1F512; Level ' + u.requiredLevel + '</span>';
        else if (lockedReq) btn = '<span style="color:#888;font-size:11px;text-align:right;">&#x1F512; Needs<br>' + escapeHtml(reqName) + '</span>';
        else btn = '<button class="cfg-btn" style="font-size:10px;padding:5px 10px;line-height:1.3;' + (afford ? '' : 'opacity:.55;') + '"' + (afford ? '' : ' disabled')
          + ' onclick="window.cfgGame._buyGlobalUpgrade(\'' + sanitizeId(u.id) + '\')">' + (afford ? '&#x1F6D2; Build' : 'Need') + '<br>' + fmtGold(u.goldCost) + ' &#x1F4B0;<br>' + fmtGold(tm) + ' &#x26A1;</button>';
        return '<div class="cfg-tool-card" style="align-items:flex-start;' + (isOwned ? 'border-color:rgba(124,255,155,.35);' : '') + '">'
          + '<div class="cfg-tool-icon" style="font-size:20px;min-width:32px;margin-top:3px;">' + u.icon + '</div>'
          + '<div class="cfg-tool-info"><div class="cfg-tool-name">' + escapeHtml(u.name) + ' <span style="color:#888;font-size:10px;font-weight:400;">Lv.' + (u.requiredLevel || 1) + '</span></div>'
          + '<div class="cfg-tool-desc">' + escapeHtml(u.desc || '') + '</div>'
          + '<div class="cfg-tool-stats" style="color:#ffd700;">' + (u.effects || ['+' + Math.round((u.idleBoost || 0) * 100) + '% idle yield']).map(escapeHtml).join('<br>') + '</div>'
          + '</div>' + btn + '</div>';
      }).join('');
    }).catch(function (e) { box.innerHTML = '<div style="color:#ff8080;font-size:12px;">Could not load upgrades: ' + escapeHtml(e.message || String(e)) + '</div>'; });
  }

  function renderProfilePanel() {
    var panel = el('cfg-profile-panel');
    if (!panel) return;
    var p = state.player;
    if (!p) return;

    var NOW = Date.now();
    var toolsCached = state._toolsTs
      && (NOW - state._toolsTs) < _TOOLS_CACHE_TTL_MS;

    var toolsPromise = toolsCached
      ? Promise.resolve({ tools: Object.values(state.tools) })
      : apiGet('/tools');

    if (!toolsCached) {
      panel.innerHTML = '<div class="cfg-panel-header">'
        + '<span class="cfg-panel-title">&#x1F464; Profile</span>'
        + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
        + '</div><div class="cfg-panel-body"><span class="cfg-spinner" style="display:block;margin:20px auto;"></span></div>';
    }

    return toolsPromise.then(function (data) {
      var toolCatalog = Array.isArray(data) ? data : (data.tools || []);
      state.tools = {};
      toolCatalog.forEach(function (t) { state.tools[t.toolId || t.id] = t; });
      state._toolsTs = Date.now();
      syncPlayer();
      return toolCatalog;
    }).catch(function () { return Object.values(state.tools || {}); }).then(function (toolCatalog) {
      var badges = (p.badges || []).map(function (b) {
        return '<span class="cfg-badge">' + b + '</span>';
      }).join('') || '<span style="color:#666;">No badges yet</span>';

      var ownedTools = p.tools || [];
      var active     = p.activeTool || null;

      var toolRows = toolCatalog.map(function (tool) {
        var tid       = tool.toolId || tool.id;
        var safeTid   = sanitizeId(tid);
        var toolPrice = safeNum(tool.price);
        var owned     = ownedTools.indexOf(tid) !== -1;
        var isActive  = active === tid;
        var canAfford = (p.gold || 0) >= toolPrice;
        var actionBtn = '';
        if (owned) {
          actionBtn = isActive
            ? '<span style="color:#ffd700;font-size:12px;font-weight:700;">&#x2705; Equipped</span>'
            : '<button class="cfg-btn" style="font-size:11px;padding:6px 12px;"'
              + ' onclick="window.cfgGame._equipTool(\'' + safeTid + '\')">Equip</button>';
        } else {
          actionBtn = '<button class="cfg-btn" style="font-size:11px;padding:6px 12px;"'
            + (canAfford ? '' : ' disabled')
            + ' onclick="window.cfgGame._buyTool(\'' + safeTid + '\',' + toolPrice + ')">'
            + (canAfford ? 'Buy ' + fmtGold(toolPrice) + ' &#x1F4B0;' : 'Need ' + fmtGold(toolPrice) + ' &#x1F4B0;')
            + '</button>';
        }
        return '<div class="cfg-tool-card">'
          + '<div class="cfg-tool-icon">' + (tool.icon || '&#x26CF;&#xFE0F;') + '</div>'
          + '<div class="cfg-tool-info">'
          + '<div class="cfg-tool-name">' + (tool.name || tid) + '</div>'
          + '<div class="cfg-tool-desc">' + (tool.desc || tool.description || '') + '</div>'
          + '<div class="cfg-tool-stats">&times;' + (tool.yieldMult || tool.multiplier || 1) + ' per dig &middot; ' + (tool.cooldownMs ? Math.round(tool.cooldownMs / 60000) : (tool.cooldown || '?')) + ' min cooldown &middot; <b style="color:#7cff9b;">' + (Math.round((tool.yieldMult || 1) * 300000 / Math.max(60000, tool.cooldownMs || 300000) * 10) / 10) + '&times; gold/hour</b></div>'
          + '</div>' + actionBtn + '</div>';
      }).join('') || '<div style="color:#666;font-size:13px;">No tools available yet.</div>';

      // Open-ended levels (same formula as the server: routes.js levelMinXP / levelInfo)
      var currentXP  = p.xp || 0;
      var lvlData    = _lvlFromXp(currentXP);
      var playerLvl  = Math.max(p.level || 1, lvlData.level);
      lvlData        = _lvlInfo(playerLvl);
      var nextLvl    = _lvlInfo(playerLvl + 1);
      var lvlPct     = Math.max(0, Math.min(100, Math.round((currentXP - lvlData.minXP) / Math.max(1, nextLvl.minXP - lvlData.minXP) * 100)));
      var xpDisplay  = fmtGold(currentXP) + ' / ' + fmtGold(nextLvl.minXP) + ' &#x2B50; (next: Lv.' + nextLvl.level + ' ' + nextLvl.name + ')'
        + '<div style="height:6px;background:rgba(255,255,255,0.08);border-radius:3px;overflow:hidden;margin-top:4px;"><div style="height:100%;width:' + lvlPct + '%;background:linear-gradient(90deg,' + lvlData.color + ',#ffd86b);"></div></div>';

      // Active tool condition for display in Tool Shop
      var activeTool   = p.activeTool || 'pan';
      var toolConds    = p.toolConditions || {};
      var toolCond     = toolConds[activeTool] !== undefined ? toolConds[activeTool] : 100;
      var toolCondColor = toolCond <= 20 ? '#ff4444' : toolCond <= 50 ? '#ffa500' : '#32cd32';
      var repairCost   = Math.ceil((100 - toolCond) * 2);
      var toolCondBanner = '';
      if (toolCond < 100) {
        toolCondBanner = '<div class="cfg-auto-card" style="margin-bottom:10px;border-color:' + toolCondColor + ';background:rgba(0,0,0,0.15);">'
          + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">'
          + '<span style="color:#ffd700;font-size:12px;font-weight:700;">&#x1F527; Active Tool Condition</span>'
          + '<span style="color:' + toolCondColor + ';font-size:12px;font-weight:700;">' + toolCond + '%</span>'
          + '</div>'
          + '<div style="height:6px;background:rgba(255,255,255,0.1);border-radius:3px;overflow:hidden;margin-bottom:8px;">'
          + '<div style="height:100%;width:' + toolCond + '%;background:' + toolCondColor + ';border-radius:3px;"></div>'
          + '</div>'
          + (toolCond <= 20
            ? '<div style="color:#ff4444;font-size:11px;margin-bottom:6px;">&#x26A0;&#xFE0F; Tool critically worn — auto-mining halted. Repair to resume.</div>'
            : '')
          + '<button class="cfg-btn" style="width:100%;font-size:11px;padding:7px;" onclick="window.cfgGame._repairTool(\'' + sanitizeId(activeTool) + '\')">'
          + '&#x1F527; Repair Tool &mdash; ' + fmtGold(repairCost) + ' &#x1F4B0;</button>'
          + '</div>';
      }

      var bodyEl = panel.querySelector('.cfg-panel-body');
      if (bodyEl) {
        // ── Global Mine Upgrades ──────────────────────────────────────────────
        // These are defined identically to the server GLOBAL_UPGRADES catalog.
        var GLOBAL_UPGRADE_CATALOG = [
          { id: 'processing_mill',          name: 'Processing Mill',          icon: '⚙️',  idleBoost: 0.15, goldCost:    50000, arayaCost:    250, desc: 'Ore-processing mill boosts all idle mine output. +25% idle yield on every plot you own.' },
          { id: 'steam_conveyor',           name: 'Steam Conveyor',           icon: '🚂',  idleBoost: 0.25, goldCost:   200000, arayaCost:    750, desc: 'Heavy-duty conveyor hauls ore to market faster. +60% idle yield on every plot you own.' },
          { id: 'hydraulic_system',         name: 'Hydraulic System',         icon: '💧',  idleBoost: 0.35, goldCost:   500000, arayaCost:   2000, desc: 'High-pressure water cannon processes gravel at scale. +120% idle yield on every plot you own.' },
          { id: 'aerial_tramway',           name: 'Aerial Tramway',           icon: '🚡',  idleBoost: 0.45, goldCost:  1000000, arayaCost:   5000, desc: 'Aerial ore tramway connects remote deposits directly to your mill. +200% idle yield on every plot you own.' },
          { id: 'industrial_refinery',      name: 'Industrial Refinery',      icon: '🏭',  idleBoost: 0.55, goldCost:  2500000, arayaCost:  12000, desc: 'Full-scale refinery extracts every last flake of gold. +350% idle yield on every plot you own.' },
          { id: 'automated_mining_complex', name: 'Automated Mining Complex', icon: '🤖',  idleBoost: 0.75, goldCost:  5000000, arayaCost:  25000, desc: 'Fully autonomous mining operation running around the clock. +500% idle yield on every plot you own.' },
        ];
        var ownedGlobalUpgrades = Array.isArray(p.globalUpgrades) ? p.globalUpgrades : [];
        var totalIdleBoost = 0;
        ownedGlobalUpgrades.forEach(function (id) {
          var u = GLOBAL_UPGRADE_CATALOG.find(function (x) { return x.id === id; });
          if (u) totalIdleBoost += u.idleBoost;
        });
        var currentGlobalMult = (1 + totalIdleBoost).toFixed(2);
        var globalUpgradeRows = GLOBAL_UPGRADE_CATALOG.map(function (u) {
          var safeUid    = sanitizeId(u.id);
          var owned      = ownedGlobalUpgrades.indexOf(u.id) !== -1;
          var canAffordG = (p.gold || 0) >= u.goldCost;
          var canAffordA = (p.arayaEnergyBalance || 0) >= u.arayaCost;
          var canAfford  = canAffordG && canAffordA;
          var actionBtn  = '';
          if (owned) {
            actionBtn = '<span style="color:#ffd700;font-size:11px;font-weight:700;">&#x2705; Installed</span>';
          } else {
            var btnStyle = 'font-size:10px;padding:5px 10px;line-height:1.3;' + (canAfford ? '' : 'opacity:0.55;');
            actionBtn = '<button class="cfg-btn" style="' + btnStyle + '"'
              + (canAfford ? '' : ' disabled')
              + ' onclick="window.cfgGame._buyGlobalUpgrade(\'' + safeUid + '\')">'
              + (canAfford
                  ? '&#x1F6D2; Buy<br>' + fmtGold(u.goldCost) + ' &#x1F4B0;<br>' + fmtGold(u.arayaCost) + ' &#x26A1;'
                  : 'Need<br>' + fmtGold(u.goldCost) + ' &#x1F4B0;<br>' + fmtGold(u.arayaCost) + ' &#x26A1;')
              + '</button>';
          }
          return '<div class="cfg-tool-card" style="align-items:flex-start;">'
            + '<div class="cfg-tool-icon" style="font-size:20px;min-width:32px;margin-top:3px;">' + u.icon + '</div>'
            + '<div class="cfg-tool-info">'
            + '<div class="cfg-tool-name">' + u.name + '</div>'
            + '<div class="cfg-tool-desc">' + u.desc + '</div>'
            + '<div class="cfg-tool-stats" style="color:#ffd700;">+' + Math.round(u.idleBoost * 100) + '% idle yield &middot; all plots</div>'
            + '</div>' + actionBtn + '</div>';
        }).join('');
        var globalBoostBadge = ownedGlobalUpgrades.length > 0
          ? '<div style="margin-bottom:8px;padding:7px 10px;background:rgba(255,215,0,0.08);border:1px solid rgba(255,215,0,0.3);border-radius:8px;font-size:11px;color:#ffd700;">'
            + '&#x26A1; Active boost: <strong>' + currentGlobalMult + '&times;</strong> idle earnings across all plots'
            + '</div>'
          : '<div style="margin-bottom:8px;font-size:11px;color:#888;">No global upgrades installed. Purchasing an upgrade permanently boosts idle earnings on every mine plot you own.</div>';
        var vaultNoteHtml = '<div style="margin-top:6px;margin-bottom:10px;padding:7px 10px;background:rgba(120,70,255,0.07);border:1px solid rgba(160,120,255,0.22);border-radius:8px;font-size:10px;color:#bbb;">'
          + '&#x1F4B8; A portion of each purchase is routed to the vault wallet, sustaining the game economy long-term.'
          + '</div>';

        var mineralPriceRows = '<div id="cfg-live-prices" style="font-size:12px;color:#888;">Loading live prices…</div>';

        // Admin link — visible only when signed in as a site owner / dev
        // The server sets isAdmin on the player record (no admin addresses in client code).
        var isAdmin = p.isAdmin === true;
        var adminSection = isAdmin
          ? '<div style="margin:14px 0 6px;">'
            + '<a href="admin.html" target="_blank" rel="noopener noreferrer" '
            + 'style="display:flex;align-items:center;gap:8px;padding:12px 14px;'
            + 'background:linear-gradient(135deg,rgba(180,60,255,0.18),rgba(60,0,120,0.35));'
            + 'border:1.5px solid rgba(180,60,255,0.7);border-radius:10px;'
            + 'color:#c060ff;font-size:13px;font-weight:700;text-decoration:none;">'
            + '&#x2699;&#xFE0F; Admin Dashboard &rarr;'
            + '</a></div>'
          : '';

        // Storage upgrade section
        var STORAGE_TIERS = [
          { tier:  1, name: 'Saddlebag',        cap: 5000,       cost: 0,         levelReq: 1 },
          { tier:  2, name: 'Pack Mule',        cap: 25000,      cost: 1000,      levelReq: 3 },
          { tier:  3, name: 'Mine Cart',        cap: 100000,     cost: 5000,      levelReq: 4 },
          { tier:  4, name: 'Vault',            cap: 1000000,    cost: 20000,     levelReq: 5 },
          { tier:  5, name: 'Strongroom',       cap: 5000000,    cost: 150000,    levelReq: 8 },
          { tier:  6, name: 'Bank Vault',       cap: 25000000,   cost: 750000,    levelReq: 12 },
          { tier:  7, name: 'Assay Office',     cap: 100000000,  cost: 3000000,   levelReq: 18 },
          { tier:  8, name: 'Mint Vault',       cap: 500000000,  cost: 12000000,  levelReq: 25 },
          { tier:  9, name: 'Fort Knox',        cap: 2500000000, cost: 50000000,  levelReq: 35 },
          { tier: 10, name: 'Bedrock Treasury', cap: 1e15,       cost: 200000000, levelReq: 50 },
        ];
        var fmtCap = function (c) { return c >= 1e14 ? 'Unlimited' : fmtGold(c); };
        var curStorageTier = p.storageLevel || 1;
        var nextStorageTier = STORAGE_TIERS.find(function(t) { return t.tier === curStorageTier + 1; });
        var curStorage = STORAGE_TIERS.find(function(t) { return t.tier === curStorageTier; }) || STORAGE_TIERS[0];
        var storageSection = '<div class="cfg-section-label">&#x1F4E6; Gold Storage Upgrade</div>'
          + '<div class="cfg-auto-card" style="margin-bottom:10px;">'
          + '<div class="cfg-stat-row"><span>Current Storage</span><span>' + curStorage.name + ' (' + fmtCap(curStorage.cap) + ' max)</span></div>'
          + (nextStorageTier
            ? ('<div class="cfg-stat-row"><span>Next Tier</span><span>' + nextStorageTier.name + ' (' + fmtCap(nextStorageTier.cap) + ' max)</span></div>'
               + '<button class="cfg-btn green" style="width:100%;margin-top:8px;padding:9px;"'
               + (playerLvl >= nextStorageTier.levelReq && (p.gold || 0) >= nextStorageTier.cost ? '' : ' disabled')
               + ' onclick="window.cfgGame._upgradeStorage()">'
               + '&#x1F4E6; Upgrade Storage &mdash; ' + fmtGold(nextStorageTier.cost) + ' &#x1F4B0; (Req: Lv.' + nextStorageTier.levelReq + ')'
               + '</button>')
            : '<div style="color:#ffd700;font-size:12px;text-align:center;margin-top:6px;">&#x2B50; Unlimited storage — the Bedrock Treasury holds everything.</div>')
          + '</div>';

        // Membership section
        var mem          = p.membership || {};
        var memberActive = isMemberActive(mem);
        var memberDaysLeft = mem.expiresAt
          ? Math.max(0, Math.ceil((new Date(mem.expiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
          : null;

        // PayPal membership payment URL builder (sends userId in custom field)
        var ppBase    = 'https://www.paypal.com/cgi-bin/webscr?cmd=_xclick&business=' + PAYPAL_BUSINESS_EMAIL + '&currency_code=USD';
        var ppCustom  = encodeURIComponent(p.userId || '');
        var ppMonthly = ppBase
          + '&amount=' + MEMBERSHIP_MONTHLY_USD + '.00'
          + '&item_name=cfg_membership_monthly'
          + '&item_number=cfg_membership_monthly'
          + '&custom=' + ppCustom
          + '&notify_url=' + PAYPAL_NOTIFY_URL
          + '&return=' + encodeURIComponent(PAYPAL_RETURN_BASE + '?membership=success')
          + '&cancel_return=' + encodeURIComponent(PAYPAL_RETURN_BASE + '?membership=cancel');
        var ppYearly = ppBase
          + '&amount=' + MEMBERSHIP_YEARLY_USD + '.00'
          + '&item_name=cfg_membership_yearly'
          + '&item_number=cfg_membership_yearly'
          + '&custom=' + ppCustom
          + '&notify_url=' + PAYPAL_NOTIFY_URL
          + '&return=' + encodeURIComponent(PAYPAL_RETURN_BASE + '?membership=success')
          + '&cancel_return=' + encodeURIComponent(PAYPAL_RETURN_BASE + '?membership=cancel');

        var memberPerks = [
          '&#x1F4CD; All US &amp; global rivers unlocked immediately',
          '&#x2B50; +50% gold &amp; mineral yield on every mine/pan',
          '&#x1F4C8; +25% XP boost — level up faster',
          '&#x26A1; 20% faster mining cooldowns',
          '&#x1F3F7;&#xFE0F; Buy &amp; sell in Members Only river plots',
          '&#x1F451; Crown badge &amp; member HUD indicator',
          '&#x1F48E; <strong>Gem Mine access</strong> — Crystal Cavern with emeralds, rubies &amp; diamonds. Deploy Gem Bots (⚡420,777/bot) in a Gem Warehouse (⚡1,000,000) for automated 24/7 cutting.',
        ].map(function (perk) {
          return '<li style="color:#ddd;font-size:12px;margin:3px 0;">' + perk + '</li>';
        }).join('');

        var memberStatusBadge = memberActive
          ? ('<span style="display:inline-block;background:linear-gradient(90deg,#ffd700,#f0a000);color:#000;font-weight:700;font-size:11px;padding:2px 8px;border-radius:10px;margin-left:6px;">&#x1F451; ACTIVE</span>'
            + (mem.type === 'lifetime'
              ? ' <span style="font-size:10px;color:#aaa;">(Lifetime)</span>'
              : (mem.type === 'okk'
                ? ' <span style="font-size:10px;color:#aaa;">(Energy Holder)</span>'
                : (memberDaysLeft !== null ? ' <span style="font-size:11px;color:#aaa;">' + memberDaysLeft + ' day' + (memberDaysLeft !== 1 ? 's' : '') + ' left</span>' : ''))))
          : '<span style="display:inline-block;background:rgba(255,100,0,0.3);color:#f90;font-size:11px;padding:2px 8px;border-radius:10px;margin-left:6px;">&#x1F512; INACTIVE</span>';

        var memberHistoryRows = (mem.history || []).slice(-3).reverse().map(function (h) {
          return '<div style="font-size:10px;color:#888;padding:2px 0;">'
            + (h.type === 'lifetime' ? '&#x267E;&#xFE0F; Lifetime'
              : (h.type === 'yearly' ? '&#x1F4C5; Yearly' : '&#x1F4C6; Monthly'))
            + ' — ' + (h.startedAt ? new Date(h.startedAt).toLocaleDateString() : '?')
            + (h.expiresAt ? ' → ' + new Date(h.expiresAt).toLocaleDateString() : ' → Never expires')
            + '</div>';
        }).join('') || '<div style="font-size:10px;color:#666;padding:2px 0;">No membership history.</div>';

        setTimeout(function () { if (window.TMGiveaway) window.TMGiveaway.render('cfg-gv-mem'); }, 0);
        var memberSection = '<div class="cfg-section-label">&#x1F451; Membership</div><div id="cfg-gv-mem" style="margin-bottom:10px"></div>'
          + '<div class="cfg-auto-card" style="margin-bottom:10px;">'
          + '<div style="display:flex;align-items:center;margin-bottom:8px;">'
          + '<span style="font-size:14px;font-weight:700;color:#ddd;">Membership Status</span>' + memberStatusBadge
          + '</div>'
          + (memberActive
            ? ('<div style="color:#aaa;font-size:11px;margin-bottom:6px;">'
               + (mem.type === 'lifetime'
                 ? '&#x267E;&#xFE0F; <strong style="color:#ffd700;">Lifetime Membership</strong> — never expires. Thank you, game creator!'
                 : (mem.type === 'okk'
                   ? '&#x26A1; Granted automatically — your Energy wallet holds $20+ in ARAYA Energy (⚡).'
                   : '&#x1F4C5; Expires: ' + (mem.expiresAt ? new Date(mem.expiresAt).toLocaleDateString() : 'Unknown')))
               + '</div>')
            : '')
          + '<div style="color:#888;font-size:11px;margin-bottom:6px;"><strong style="color:#ffd700;">Member Perks:</strong></div>'
          + '<ul style="margin:0 0 8px 16px;padding:0;">' + memberPerks + '</ul>'
          + (memberActive
            ? ('<div style="color:#0f0;font-size:11px;margin-bottom:8px;">&#x2705; Your perks are active! Enjoy faster mining, higher yields, and full map access.</div>'
               + '<div style="font-size:11px;color:#888;margin-bottom:6px;">Renew to extend:</div>')
            : '<div style="color:#f90;font-size:11px;margin-bottom:8px;">&#x26A0;&#xFE0F; Subscribe to unlock all features. ARAYA Energy (⚡) holders with $20+ value get free membership!</div>')
          + '<div id="tm-pp-membership" style="margin-bottom:8px;"></div>'
          + (state.wallet
            ? ('<button class="cfg-btn" style="width:100%;font-size:11px;padding:7px;margin-bottom:6px;" '
               + 'onclick="window.cfgGame._checkOKKMembership()">&#x26A1; Check Energy Wallet for Auto-Membership</button>')
            : '<div style="font-size:11px;color:#888;margin-bottom:6px;">&#x26A1; Connect your Solana wallet to check if your Energy holdings qualify for free membership.</div>')
          + '<div class="cfg-section-label" style="font-size:10px;margin-top:4px;">Recent Membership History</div>'
          + memberHistoryRows
          + '</div>';

        setTimeout(_loadEarnEstimate, 0);
        bodyEl.innerHTML = [
          '<div id="cfg-earn-est" style="margin-bottom:10px;">' + (state._earnEst ? _earnEstHtml(state._earnEst) : '<div style="font-size:11px;color:#888;">Working out your monthly earnings…</div>') + '</div>',
          (function () { var all = Array.isArray(p.myPlots) ? p.myPlots.filter(_isValidPlotEntry).map(_hydrateOwnedPlotEntry).filter(Boolean) : []; setTimeout(function () { _loadIdleBreakdown('cfg-idle-bd-pf'); }, 0); return _allMinesAnalyticsHtml(all) + '<div id="cfg-idle-bd-pf" style="margin-bottom:10px;"></div>'; })(),
          (setTimeout(function () { if (window.TMGiveaway) window.TMGiveaway.render('cfg-gv-pf'); }, 0), '<div id="cfg-gv-pf" style="margin-bottom:10px;"></div>'),
          '<div id="cfg-ref-top" style="margin-bottom:10px;">' + (state._refData ? _refTopHtml(state._refData) : '<div style="font-size:11px;color:#888;">Loading your invite link…</div>') + '</div>',
          _pfTiles(),
          adminSection,
          _pfOpen('account'),
          '<button class="cfg-btn" style="width:100%;margin:2px 0 10px;min-height:44px;font-weight:800;border-color:#ffd86b;color:#ffd86b" onclick="window.cfgGame._openPlayStyle(window.cfgGame.getPlayer().userId)">🎭 My play style &amp; stats — how I play, what drives me, where my time and gold go</button>',
          '<div class="cfg-stat-row"><span>Name</span><span>' + escapeHtml(p.displayName || 'Miner') + '</span></div>',
          (setTimeout(_loadSpecialBadges, 0), '<div id="cfg-special-badges"></div>'),
          (p.founder ? '<div class="cfg-stat-row"><span>Badge</span><span style="background:linear-gradient(90deg,#ffd86b,#c9971c);color:#1a1205;font-weight:800;padding:2px 9px;border-radius:10px;font-size:11px" title="' + escapeHtml(p.founder.label || 'Founder') + '">&#x1F920; FOUNDER · Launch 2026</span></div>' : ''),
          '<div id="cfg-change-name-wrap" style="margin:6px 0 10px;padding:10px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:8px;">',
          '<label class="cfg-form-label" style="margin-bottom:4px;">Username</label>',
          '<input class="cfg-input" id="cfg-name-new" type="text" maxlength="32" value="' + escapeHtml(p.displayName || 'Miner') + '" placeholder="Enter username" style="margin-bottom:6px;"/>',
          '<button class="cfg-btn" style="width:100%;padding:8px;" onclick="window.cfgGame._submitChangeDisplayName()">&#x2705; Save Username</button>',
          '<div id="cfg-name-error" style="color:#ff6060;font-size:12px;margin-top:6px;display:none;"></div>',
          '</div>',
          '<div class="cfg-stat-row"><span>Email (locked)</span><span>' + escapeHtml(p.email || 'Linked to account') + '</span></div>',
          '<div class="cfg-stat-row"><span>Level</span><span style="color:' + lvlData.color + ';font-weight:700;">Lv.' + playerLvl + ' &mdash; ' + lvlData.name + '</span></div>',
          '<div class="cfg-stat-row"><span>Gold Balance</span><span>' + fmtGold(p.gold || 0) + ' &#x1F4B0;</span></div>',
          '<div class="cfg-stat-row"><span>ARAYA Energy (⚡)</span><span>' + fmtTm(displayTm(p)) + ' &#x26A1;</span></div>',
          '<div class="cfg-stat-row"><span>XP</span><span>' + xpDisplay + '</span></div>',
          '<div class="cfg-stat-row"><span>Plots Owned</span><span>' + (Array.isArray(p.myPlots) ? p.myPlots.filter(_isValidPlotEntry).length : (p.plotCount || 0)) + '</span></div>',
          '</div>',
          _pfOpen('upkeep'),
          _fuelRowHtml(p),
          storageSection,
          '</div>',
          _pfOpen('member'),
          memberSection,
          '<div class="cfg-section-label">&#x1F4B0; Gold Packs</div>',
          '<div class="cfg-auto-card" style="margin-bottom:10px;"><div style="color:#aaa;font-size:11px;margin-bottom:6px;">Top up gold to claim more land and build faster.</div><div id="tm-pp-gold"></div></div>',
          '</div>',
          _pfOpen('prices'),
          '<div class="cfg-section-label">&#x1F30E; Real-World Mineral Prices (USD, live)</div>',
          mineralPriceRows,
          '<div id="cfg-live-prices-note" style="color:#888;font-size:10px;margin-bottom:14px;text-align:right;">Spot prices refresh every 15 minutes. Game gold units map to fractional real amounts.</div>',
          '</div>',
          _pfOpen('finds'),
          '<div class="cfg-section-label">&#x1F381; Geodes &amp; treasure chests</div>',
          '<div id="cfg-finds" style="margin-bottom:12px;color:#888;font-size:12px;">Loading…</div>',
          '</div>',
          _pfOpen('badges'),
          '<div class="cfg-section-label">Badges</div>',
          '<div id="cfg-badges" style="margin-bottom:12px;">' + badges + '</div>',
          '</div>',
          _pfOpen('upgrades'),
          '<div class="cfg-section-label" style="margin-top:14px;">&#x1F3ED; Global Upgrades</div>',
          '<div style="margin-bottom:6px;font-size:11px;color:#aaa;">Permanent company-wide infrastructure. Each one boosts <strong>every</strong> plot you own and unlocks a gameplay perk. Build them in order as you level up. Energy prices follow the market; part of every purchase funds the vault.</div>',
          '<div id="cfg-global-upg"><span class="cfg-spinner" style="display:block;margin:10px auto;"></span></div>',
          '</div>',
          _pfOpen('history'),
          '<div class="cfg-section-label" style="margin-top:14px;">&#x1F9FE; Purchase History</div>',
          '<div id="cfg-purchase-log">' + _purchaseLogHtml(p) + '</div>',
          '<div style="font-size:11px;color:#888;margin:4px 0 12px;">&#x1F9F0; Field tools (Gold Pan, Sluice, Detector…) are in the <b>Mine</b> tab.</div>',
          '</div>',
          _pfOpen('invite'),
          '<div class="cfg-section-label">&#x1F91D; Invite &amp; Earn — 2,000 gold each when a friend hits Level 5</div>',
          '<div id="cfg-ref-contest" style="margin-bottom:10px"></div>',
          '<div id="cfg-referral" style="margin-bottom:12px;color:#888;font-size:12px;">Loading…</div>',
          '</div>',
          _pfOpen('friends'),
          '<div class="cfg-section-label">&#x1F465; Friends</div>',
          '<div style="display:flex;gap:6px;margin-bottom:6px;"><input class="cfg-input" id="cfg-friend-q" type="text" maxlength="40" placeholder="Find a miner by name or code" style="margin:0;flex:1;" oninput="window.cfgGame._friendSearch(this.value)" onkeydown="if(event.key===\'Enter\')window.cfgGame._friendAddByName(this.value)"/>'
            + '<button class="cfg-btn" style="white-space:nowrap;padding:8px 12px;" onclick="window.cfgGame._friendAddByName(document.getElementById(\'cfg-friend-q\').value)">&#x2795; Add</button></div>',
          '<div id="cfg-friend-results" style="margin-bottom:6px;"></div>',
          '<div id="cfg-friends-list" style="color:#888;font-size:12px;padding:4px 0;">Loading friends...</div>',
          '<div class="cfg-section-label">&#x1F4AC; Global Chat</div>',
          '<div style="display:flex;gap:5px;margin-bottom:5px;"><button class="cfg-btn" data-chat-tab="global" style="flex:1;padding:5px;font-size:11px;' + ((state._chatRoom || 'global') === 'global' ? 'background:rgba(255,215,0,.18);border-color:#ffd86b;' : '') + '" onclick="window.cfgGame._chatTab(\'global\')">&#x1F4AC; Chat</button><button class="cfg-btn" data-chat-tab="feed" style="flex:1;padding:5px;font-size:11px;' + (state._chatRoom === 'feed' ? 'background:rgba(255,215,0,.18);border-color:#ffd86b;' : '') + '" onclick="window.cfgGame._chatTab(\'feed\')">&#x1F4E3; Activity (plots, trades, updates)</button></div>',
          '<div id="cfg-chat-msgs" style="max-height:220px;overflow-y:auto;margin-bottom:6px;font-size:12px;"></div>',
          '<div style="display:flex;gap:6px;margin-bottom:10px;">',
          '<input class="cfg-input" id="cfg-chat-input" type="text" maxlength="200" placeholder="Say something..." style="margin:0;flex:1;" onkeydown="if(event.key===\'Enter\')window.cfgGame._sendChat()"/>',
          '<button class="cfg-btn" style="white-space:nowrap;padding:8px 12px;" onclick="window.cfgGame._sendChat()">Send</button>',
          '</div>',
          '<button class="cfg-btn" style="width:100%;margin:0 0 10px;padding:8px;font-size:12px;" onclick="window.TMChat&&window.TMChat.inbox()">&#x2709;&#xFE0F; Direct messages <span class="tm-dm-unread" style="display:none;background:#e0453a;color:#fff;border-radius:9px;padding:0 6px;margin-left:4px;font-size:11px"></span></button>',
          '</div>',
          _pfOpen('security'),
          '<div class="cfg-section-label">&#x1F512; Account Security</div>',
          '<div style="margin-bottom:10px;padding:10px;background:rgba(120,70,255,0.08);border:1px solid rgba(160,120,255,0.35);border-radius:8px;">',
          '<div style="font-size:11px;color:#bbb;margin-bottom:6px;">Wallet connection has moved here to keep the header clean.</div>',
          '<button class="cfg-btn purple" style="width:100%;padding:9px;" onclick="window.cfgGame._showPanel(\'okk\')">&#x26A1; <span id="cfg-okk-val">Connect Wallet</span></button>',
          '</div>',
          '<div id="cfg-change-pass-wrap" style="margin-bottom:10px;">',
          '<button class="cfg-btn" style="width:100%;padding:9px;background:rgba(255,200,0,0.12);border:1px solid rgba(255,200,0,0.3);" onclick="window.cfgGame._showChangePasswordForm()">&#x1F511; Change Password</button>',
          '<div id="cfg-change-pass-form" style="display:none;margin-top:8px;padding:10px;background:rgba(0,0,0,0.3);border-radius:8px;">',
          '<label class="cfg-form-label">Current Password</label>',
          '<input class="cfg-input" id="cfg-cp-old" type="password" placeholder="Current password" style="margin-bottom:6px;"/>',
          '<label class="cfg-form-label">New Password</label>',
          '<input class="cfg-input" id="cfg-cp-new" type="password" placeholder="New password (min 6 chars)" style="margin-bottom:6px;"/>',
          '<label class="cfg-form-label">Confirm New Password</label>',
          '<input class="cfg-input" id="cfg-cp-confirm" type="password" placeholder="Confirm new password" style="margin-bottom:8px;"/>',
          '<button class="cfg-btn" style="width:100%;padding:9px;" onclick="window.cfgGame._submitChangePassword()">&#x2705; Save New Password</button>',
          '<div id="cfg-cp-error" style="color:#ff6060;font-size:12px;margin-top:6px;display:none;"></div>',
          '</div>',
          '</div>',
          '</div>',
          '<div style="margin-top:14px;">',
          '<button class="cfg-btn" style="width:100%;padding:11px;" onclick="window.cfgGame._startTutorial()">',
          '&#x1F393; Restart Tutorial</button></div>',
          '<div style="margin-top:10px;">',
          '<button class="cfg-btn danger" style="width:100%;padding:11px;" onclick="window.cfgGame._logout()">',
          '&#x1F6AA; Sign Out</button></div>',
        ].join('');
        try { _renderGlobalUpgrades(p); } catch (_) {}
        // PayPal checkout (Smart Buttons, verified server-side) — tm-pay.js
        if (global.TMPay) {
          global.TMPay.mount(el('tm-pp-membership'), ['membership_monthly', 'membership_yearly'], { onSuccess: function () { renderProfilePanel(); updateHUD(); } });
          global.TMPay.mount(el('tm-pp-gold'), ['gold_5', 'gold_10', 'gold_25', 'gold_50'], { onSuccess: function () { updateHUD(); } });
        }
      loadFriendsList();
      _loadLivePrices();
      _loadBadges();
      _loadReferral();
      if (state._pfSec === 'finds') loadFinds();
      startChatPolling();
      }
    });
  }

  /* ── Levels (mirror of routes.js levelMinXP / levelInfo — open-ended) ── */
  var _LVL_BANDS = [[1,'Panner','#aaaaaa'],[2,'Sluicer','#cd7f32'],[3,'Dredger','#c0c0c0'],[4,'Bench Hunter','#ffd700'],[5,'River Baron','#00d4ff'],
    [6,'Lode Seeker','#7cff9b'],[10,'Hardrock Miner','#ff9f43'],[15,'Shift Boss','#ff6b6b'],[20,'Mine Captain','#c77dff'],[30,'Mining Magnate','#4dd0e1'],
    [40,'Gold King','#ffd23f'],[50,'Mother Lode Legend','#ff4fd8'],[75,'Prospector Immortal','#9bff3f'],[100,'Earth Shaper','#ffffff']];
  var _ROMAN = ['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX','XXI','XXII','XXIII','XXIV','XXV'];
  function _lvlMinXP(L) { if (L <= 1) return 0; if (L <= 5) return [0, 0, 500, 2000, 6000, 15000][L]; return Math.round((15000 + 2500 * Math.pow(L - 5, 2.2)) / 100) * 100; }
  function _lvlInfo(L) {
    L = Math.max(1, Math.floor(L)); var band = _LVL_BANDS[0], next = null;
    for (var i = 0; i < _LVL_BANDS.length; i++) if (_LVL_BANDS[i][0] <= L) { band = _LVL_BANDS[i]; next = _LVL_BANDS[i + 1] || null; }
    var name = band[1]; if (L >= 6) { var rank = L - band[0] + 1, span = next ? next[0] - band[0] : Infinity; if (span > 1) name += ' ' + (_ROMAN[rank] || rank); }
    return { level: L, name: name, minXP: _lvlMinXP(L), color: band[2] };
  }
  function _lvlFromXp(xp) { var L = 1; xp = safeNum(xp); while (L < 100000 && _lvlMinXP(L + 1) <= xp) L++; return _lvlInfo(L); }
  function fmtTm(n) { n = safeNum(n); return n >= 100000 ? fmtGold(n) : n.toLocaleString(undefined, { maximumFractionDigits: 2 }); }

  /* ── Fuel (auto-mining) ── */
  /* (Ryan 2026-10-15) One place for everything your plots need: fuel, auto-mining, storage, upgrades, supplies, tools,
     investments and Energy — each one tap away, opened right where it lives (no Mine → Profile → hunt for it). */
  function _mineHubHtml(p, nPlots) {
    if (!p) return '';
    var fuel = safeNum(p.fuelReserve), auto = Array.isArray(p.autoMiningPlots) ? p.autoMiningPlots.length : 0, perH = safeNum(p._burnPerHour) || auto, hrs = perH > 0 ? fuel / perH : 0;
    var low = auto > 0 && (fuel <= 0 || hrs < 6), paused = !!p.autoMinePaused;
    var tile = function (ic, label, sub, js, warn) { return '<button class="cfg-btn" style="display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:8px 9px;text-align:left;min-height:54px;' + (warn ? 'border-color:#ff9a7a;background:rgba(255,120,90,.12);' : '') + '" onclick="' + js + '"><span style="font-size:13px;font-weight:800">' + ic + ' ' + label + '</span><span style="font-size:10.5px;color:' + (warn ? '#ffb39a' : '#aaa') + ';font-weight:400;line-height:1.3">' + sub + '</span></button>'; };
    var fuelSub = auto ? (fuel <= 0 ? 'Tank empty — auto-mining stopped' : fmtGold(fuel) + ' gold · ~' + (hrs >= 48 ? Math.round(hrs / 24) + ' days' : hrs.toFixed(1) + ' h') + ' left') : fmtGold(fuel) + ' gold in the tank';
    return '<div style="margin-bottom:10px;padding:9px;border-radius:12px;border:1px solid rgba(255,215,0,.25);background:rgba(255,215,0,.04);">'
      + '<div style="font-size:12px;font-weight:800;color:#ffd86b;margin-bottom:6px;">⚙️ Run your mines — everything your plots need</div>'
      + (paused ? '<div style="font-size:11.5px;color:#ffb36b;margin-bottom:6px;">⏸️ Auto-mining is paused (' + escapeHtml(String(p.autoMinePaused)) + '). Tap ⛽ Fuel below to fix it.</div>' : '')
      + '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;">'
      + tile('⛽', 'Fuel & upkeep', fuelSub + (p.autoRefuel ? ' · auto-upkeep ON' : ' · auto-upkeep OFF'), "window.cfgGame._mineHubFuel()", low || paused)
      + tile('🤖', 'Auto-mining', auto + ' of ' + nPlots + ' plot' + (nPlots === 1 ? '' : 's') + ' mining', "window.cfgGame._showPanel('auto-mine')")
      + tile('🧱', 'Plot supplies', 'Materials your buildings use', "window.TMDevelop&&window.TMDevelop.supplies()")
      + tile('📊', 'Costs by plot', 'Fuel & running costs per plot', "window.TMDevelop&&window.TMDevelop.fuel()")
      + tile('🏭', 'Global upgrades', 'Boost every plot you own', "window.cfgGame._openPf('upgrades')")
      + tile('📦', 'Gold storage', 'How much gold you can hold', "window.cfgGame._openPf('upkeep')")
      + tile('🧰', 'Field tools', 'Pan, sluice, detector… & repairs', "(function(){var d=document.getElementById('cfg-field-tools');if(d){d.open=true;d.scrollIntoView({behavior:'smooth',block:'start'});}})()")
      + tile('⚡', 'Energy wallet', 'Balance, bank & daily payout', "window.cfgGame._showPanel('okk')")
      + '</div>'
      + '<div id="cfg-mine-hub-fuel" style="display:' + (state._mineHubFuel || low || paused ? 'block' : 'none') + '">' + _fuelRowHtml(p) + '</div>'
      + '</div>';
  }
  function _fuelRowHtml(p) {
    var fuel = safeNum(p.fuelReserve), plots = Array.isArray(p.autoMiningPlots) ? p.autoMiningPlots.length : 0;
    var perH = safeNum(p._burnPerHour) || plots, hrs = perH > 0 ? fuel / perH : 0;   // tool fuel + building upkeep (server: /fuel/plots); Energy auto-conversion draws extra while today's Energy allowance has room
    var status = plots ? (fuel > 0 ? '~' + (hrs >= 48 ? Math.round(hrs / 24) + ' days' : hrs.toFixed(1) + ' h') + ' for ' + plots + ' plot' + (plots > 1 ? 's' : '') : '<span style="color:#ff8a80;">empty — auto-mining stops</span>')
      : '<span style="color:#888;">no plots auto-mining</span>';
    return '<div class="cfg-auto-card" style="margin:6px 0 10px;">'
      + '<div class="cfg-stat-row"><span>&#x26FD; Fuel Reserve</span><span>' + fmtGold(fuel) + ' gold</span></div>'
      + (p.autoMinePaused ? '<div style="font-size:12px;color:#ffb36b;margin:2px 0 6px;">&#x23F8;&#xFE0F; Auto-mining is paused — ' + (p.autoMinePaused === 'tool' ? 'your tool needs repair (Field Tools → Repair)' : p.autoMinePaused === 'checkin' ? 'your idle clock ran out. Check in daily (opening the game does it), hire an Idle Autopilot, or become a member to mine non-stop' : 'out of fuel') + '. It resumes by itself once fixed.</div>' : '')
      + '<div style="font-size:11px;color:#aaa;margin:2px 0 6px;">Each auto-mined plot burns fuel for your tool (1 gold/hour per unit of its dig rate: pan 1, excavator 8) plus upkeep for its buildings, and buys your Energy share from the tank until today\'s Energy allowance is used. ' + status + '.</div>'
      + '<button class="cfg-btn" style="width:100%;padding:7px;font-size:11px;margin-bottom:6px;" onclick="window.TMDevelop && window.TMDevelop.fuel()">&#x1F4CA; Fuel &amp; running costs by plot</button>'
      + '<button class="cfg-btn" style="width:100%;padding:7px;font-size:11px;margin-bottom:6px;border-color:rgba(156,200,255,.45);color:#cfe3ff;" onclick="window.TMDevelop && window.TMDevelop.supplies()">&#x1F9F1; Plot supplies: materials your buildings use &amp; auto-supply</button>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;">'
      + '<button class="cfg-btn" style="flex:1;padding:7px;font-size:11px;" onclick="window.cfgGame._showPanel(\'auto-mine\')">&#x2795; Add fuel</button>'
      + '<button class="cfg-btn' + (p.autoRefuel ? ' green' : '') + '" style="flex:1;padding:7px;font-size:11px;" onclick="window.cfgGame._toggleAutoRefuel()">'
      + (p.autoRefuel ? '&#x2705; Auto-upkeep ON' : '&#x267B;&#xFE0F; Auto-upkeep OFF') + '</button></div>'
      + '<div style="font-size:10px;color:#777;margin-top:4px;">Auto-upkeep pays from your gold: 24 h of fuel when the tank runs dry, and tool repairs before they wear out — so idle mining never stops.</div></div>';
  }
  function autoMineAll(on) {
    var p = state.player; if (!p) return;
    if (!on && !confirm('Stop auto-mining on all plots?')) return;
    apiPost('/auto-mine/all', { userId: p.userId, on: on !== false }).then(function (d) {
      p.autoMiningPlots = d.autoMiningPlots || [];
      showToast(on === false ? 'Auto-mining stopped on all plots.' : '\u26CF\uFE0F Auto-mining ' + d.count + ' plot' + (d.count === 1 ? '' : 's') + (d.fuelHours != null ? ' — fuel lasts ~' + d.fuelHours + ' h' + (d.autoRefuel ? ' (Auto-upkeep on)' : '. Turn on Auto-upkeep so it never runs dry.') : ''), 'success', 6000);
      renderAutoMinePanel();
    }).catch(function (e) { showToast(e.message || 'Could not update auto-mining', 'error'); });
  }
  function buyAutoSlot(price, qty) {
    var p = state.player; if (!p) return; qty = qty || 1;
    if (!confirm('Unlock ' + qty + ' more auto-mining slot' + (qty > 1 ? 's' : '') + ' for ' + fmtGold(price) + ' gold?')) return;
    apiPost('/auto-mine/buy-slot', { userId: p.userId, qty: qty }).then(function (d) { p.gold = safeNum(d.gold); p.extraAutoSlots = d.extraSlots; showToast('\u2705 ' + qty + ' slot' + (qty > 1 ? 's' : '') + ' unlocked — ' + d.maxPlots + ' auto-mining slots', 'success'); updateHUD(); renderAutoMinePanel(); })
      .catch(function (e) { showToast(e.message || 'Could not unlock a slot', 'error'); });
  }
  function toggleAutoRefuel() {
    var p = state.player; if (!p) return;
    apiPost('/fuel/auto', { userId: p.userId, on: !p.autoRefuel }).then(function (d) { p.autoRefuel = !!d.autoRefuel; saveSession(p); showToast(p.autoRefuel ? '\u267B\uFE0F Auto-refuel on' : 'Auto-refuel off', 'success'); renderProfilePanel(); })
      .catch(function (e) { showToast(e.message || 'Could not change auto-refuel', 'error'); });
  }

  /* ── Live real-world prices ── */
  function _loadLivePrices() {
    var box = el('cfg-live-prices'); if (!box) return;
    apiGet('/mineral-prices').then(function (d) {
      var px = (d && d.prices) || {};
      var rows = [['gold','&#x1F947;'],['silver','&#x1F948;'],['platinum','&#x26AA;'],['palladium','&#x26AA;'],['copper','&#x1F7E4;'],['gold_dust','&#x2728;'],['sapphire','&#x1F4D9;'],['garnet','&#x1F48E;']];
      var html = rows.filter(function (r) { return px[r[0]]; }).map(function (r) { var m = px[r[0]];
        return '<div class="cfg-mineral-row"><span class="cfg-mineral-name">' + gArt(r[0] === 'sapphire' || r[0] === 'garnet' ? { name: m.label } : { id: r[0], name: m.label }, 22, r[1]) + ' ' + escapeHtml(m.label) + (m.live ? ' <span style="color:#7cff9b;font-size:9px;">LIVE</span>' : '') + '</span>'
          + '<span class="cfg-mineral-val">$' + Number(m.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' / ' + escapeHtml(m.unit) + '</span></div>'; }).join('');
      var tmUsd = d.okkCoin && d.okkCoin.okkPriceUSD;
      html += '<div class="cfg-mineral-row"><span class="cfg-mineral-name">&#x26A1; ARAYA Energy (⚡)</span><span class="cfg-mineral-val">' + (tmUsd ? '$' + Number(tmUsd).toPrecision(3) + ' / Energy' : 'earned by mining') + '</span></div>';
      box.innerHTML = html;
      var note = el('cfg-live-prices-note'); if (note) note.textContent = (d.live ? 'Live spot prices · updated ' + new Date(d.asOf).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Reference prices (live feed unavailable)') + '. Gems are typical market values.';
    }).catch(function () { box.textContent = 'Prices unavailable right now.'; });
  }

  /* ── Badges & perks ── */
  var _TIER_STYLE = { bronze: ['#cd7f32', 'rgba(205,127,50,.14)'], silver: ['#d9e3ec', 'rgba(217,227,236,.12)'], gold: ['#ffd23f', 'rgba(255,210,63,.14)'], platinum: ['#b9f3ff', 'rgba(150,230,255,.14)'] };
  function _loadBadges() {
    var box = el('cfg-badges'); if (!box || !state.player) return;
    apiGet('/badges?userId=' + encodeURIComponent(state.player.userId)).then(function (d) {
      var list = d.badges || [], pk = d.perks || {};
      var perkTxt = function (pr) { var a = []; if (pr.active) a.push('+' + Math.round(pr.active * 100) + '% digging'); if (pr.idle) a.push('+' + Math.round(pr.idle * 100) + '% idle'); if (pr.xp) a.push('+' + Math.round(pr.xp * 100) + '% XP'); return a.join(' · '); };
      var earned = list.filter(function (b) { return b.earned; }).length;
      var head = '<div style="margin-bottom:8px;padding:8px 10px;background:rgba(124,255,155,.07);border:1px solid rgba(124,255,155,.25);border-radius:8px;font-size:11px;color:#bff5cf;">'
        + '&#x1F3C5; ' + earned + ' / ' + list.length + ' badges · active perks: <b>' + (perkTxt(pk) || 'none yet') + '</b> <span style="color:#7a9">(caps: +20% digging, +20% idle, +15% XP)</span></div>';
      box.innerHTML = head + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:7px;">' + list.map(function (b) {
        var st = _TIER_STYLE[b.tier] || _TIER_STYLE.bronze, pct = Math.round(Math.min(1, b.progress / Math.max(1, b.goal)) * 100);
        return '<div style="position:relative;padding:9px 9px 8px;border-radius:10px;border:1.5px solid ' + (b.earned ? st[0] : 'rgba(255,255,255,.1)') + ';background:' + (b.earned ? st[1] : 'rgba(255,255,255,.02)') + ';' + (b.earned ? 'box-shadow:0 0 12px ' + st[1] + ';' : 'opacity:.72;') + '">'
          + '<div style="display:flex;align-items:center;gap:7px;"><span style="font-size:22px;' + (b.earned ? '' : 'filter:grayscale(1);') + '">' + b.icon + '</span>'
          + '<div style="min-width:0;"><div style="font-weight:800;font-size:12px;color:' + (b.earned ? st[0] : '#bbb') + ';">' + escapeHtml(b.name) + '</div>'
          + '<div style="font-size:9px;text-transform:uppercase;letter-spacing:.8px;color:#888;">' + b.tier + (b.earned ? ' · earned' : '') + '</div></div></div>'
          + '<div style="font-size:10.5px;color:#aaa;margin:5px 0 3px;">' + escapeHtml(b.desc) + '</div>'
          + '<div style="font-size:10.5px;color:#7cff9b;font-weight:700;">' + perkTxt(b.perk) + '</div>'
          + (b.earned ? '' : '<div style="height:4px;background:rgba(255,255,255,.08);border-radius:2px;overflow:hidden;margin-top:5px;"><div style="height:100%;width:' + pct + '%;background:' + st[0] + ';"></div></div>'
            + '<div style="font-size:9px;color:#777;margin-top:2px;">' + fmtGold(b.progress) + ' / ' + fmtGold(b.goal) + '</div>')
          + '</div>'; }).join('') + '</div>';
    }).catch(function () {});
  }

  /* ── Referral program ── */
  function _refLink(code) { return location.origin + location.pathname.replace(/[^/]*$/, '') + '?ref=' + encodeURIComponent(code); }
  /* ── Profile as a grid of buttons (like the More drawer): one section open at a time ── */
  var PF_SECS = [['account','👤','Account & stats'],['upkeep','⛽','Fuel & storage'],['member','⭐','Membership & gold'],['invite','🤝','Invite & earn'],['friends','👥','Friends & chat'],
    ['upgrades','🏭','Global upgrades'],['badges','🏅','Badges'],['prices','🌎','Mineral prices'],['history','🧾','Purchases'],['finds','🎁','Geodes & chests'],['cards','🪪','Specimen cards'],['secrets','🕵️','Secret sites'],['gembot','🤖','Gem Bot orders'],['city','🌃','Terra Prime missions'],['agents','🤖','AI Agents'],['contracts','📜','Quests'],['specialists','🤖','Ask a specialist'],['security','🔒','Wallet & security'],['atlas','💎','Gem & mineral atlas'],['updates','🆕','Game updates'],['help','📖','Tutorial & help']];
  function _pfTiles() {
    var cur = state._pfSec || '';
    return '<div id="cfg-pf-tiles" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px;margin-bottom:10px;">' + PF_SECS.map(function (t) {
      return '<button class="cfg-btn" data-pf="' + t[0] + '" onclick="window.cfgGame._pfShow(\'' + t[0] + '\')" style="padding:9px 4px;font-size:11px;line-height:1.25;display:flex;flex-direction:column;align-items:center;gap:3px;' + (cur === t[0] ? 'border-color:#ffd86b;background:rgba(255,215,0,.16);' : '') + '"><span style="font-size:20px">' + t[1] + '</span>' + t[2] + '</button>'; }).join('') + '</div>';
  }

  /* ── 🕵️ Secret sites (server: secrets.js) ─────────────────────────────────────
   * Thirty hidden real-world places. Owning land in one reveals it: a classified dossier pops up, the site's
   * artifacts land in the vault and some unlock things (Area 51 → the TR-3B). The journal shows a riddle for
   * every site still hidden. Nothing about the sites' locations is ever sent to the browser before discovery. */
  function _secretsCss() {
    if (document.getElementById('tm-secrets-css')) return; var st = document.createElement('style'); st.id = 'tm-secrets-css';
    st.textContent = '#tm-secret-ov{position:fixed;inset:0;z-index:100900;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:12px;overflow:auto}'
      + '.tms-box{width:min(560px,100%);max-height:calc(var(--cfg-vh,1vh) * 92);overflow:auto;background:linear-gradient(180deg,#14130f,#0b0b0a);border:1px solid rgba(255,90,60,.5);border-radius:14px;color:#ece3cc;font:14px/1.45 system-ui,sans-serif;box-shadow:0 0 40px rgba(255,60,30,.25)}'
      + '.tms-head{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#1a0f0c;border-bottom:1px solid rgba(255,90,60,.35);z-index:2}'
      + '.tms-head b{font:900 13px/1 ui-monospace,Consolas,monospace;letter-spacing:2px;color:#ff6a4a}'
      + '.tms-x{background:none;border:1px solid rgba(255,255,255,.25);color:#fff;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:15px}'
      + '.tms-body{padding:14px}.tms-stamp{display:inline-block;transform:rotate(-8deg);border:3px double #ff4a2a;color:#ff4a2a;font:900 22px/1 ui-monospace,Consolas,monospace;padding:6px 12px;letter-spacing:3px;opacity:.9;margin:4px 0 10px}'
      + '.tms-site{border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:10px 12px;margin:8px 0;background:rgba(255,255,255,.03)}'
      + '.tms-site h4{margin:0 0 4px;font-size:15px}.tms-items{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}'
      + '.tms-it{padding:4px 8px;border-radius:10px;background:rgba(0,0,0,.35);border:1px solid rgba(255,216,107,.3);font-size:12px}'
      + '.tms-riddle{font-style:italic;color:#cfc6b0;font-size:13px}.tms-redact{background:#000;color:#000;border-radius:3px;padding:0 4px;user-select:none}'
      + '@keyframes tmsIn{0%{transform:scale(.6) rotate(-3deg);opacity:0}70%{transform:scale(1.04)}100%{transform:none;opacity:1}}.tms-pop{animation:tmsIn .55s ease-out}';
    document.head.appendChild(st);
  }
  function _secretOverlay(html) {
    _secretsCss(); var ov = el('tm-secret-ov'); if (ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'tm-secret-ov'; ov.innerHTML = html;
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov); return ov;
  }
  function _secretItems(list) { return '<div class="tms-items">' + (list || []).map(function (x) { return '<span class="tms-it" title="' + escapeHtml(x.desc || '') + '">' + (x.qty ? '<b>' + x.qty + '×</b> ' : '') + (x.icon || '') + ' ' + escapeHtml(x.name) + (x.value ? ' <span style="color:#7cff9b">⚡' + fmtGold(x.value) + '</span>' : '') + (x.have ? ' <span style="color:#aaa">· have ' + x.have + '</span>' : '') + '</span>'; }).join('') + '</div>'; }
  /** The classified dossier for newly uncovered sites (one after another). */
  function _secretReveal(list, i) {
    i = i || 0; var s = list[i]; if (!s) return;
    var ov = _secretOverlay('<div class="tms-box tms-pop"><div class="tms-head"><b>▌TOP SECRET // EYES ONLY</b><button class="tms-x" data-x>✕</button></div><div class="tms-body" style="text-align:center">'
      + '<div class="tms-stamp">DECLASSIFIED</div>'
      + '<div style="font-size:54px;line-height:1.1">' + escapeHtml(s.icon || '🕵️') + '</div>'
      + '<div style="font:900 20px system-ui;color:' + (s.color || '#ffd86b') + ';margin:4px 0">' + escapeHtml(s.name) + '</div>'
      + '<div style="font-size:11px;letter-spacing:1px;color:#aaa;text-transform:uppercase">' + escapeHtml(s.tier) + ' secret · ' + escapeHtml(s.country || '') + '</div>'
      + '<p style="color:#ddd;margin:10px 0">' + escapeHtml(s.lore || '') + '</p>'
      + '<div style="text-align:left;margin-top:8px"><b style="color:#ffd86b">Recovered and placed in your vault:</b>' + _secretItems(s.cache) + '</div>'
      + (s.gold ? '<div style="margin-top:6px;color:#ffd86b">💰 +' + fmtGold(s.gold) + ' gold</div>' : '')
      + (s.unlock ? '<div style="margin-top:10px;padding:8px;border-radius:10px;border:1px solid #ff6a4a;background:rgba(255,80,40,.12)">🔓 <b>Clearance granted: ' + escapeHtml(s.unlock.name) + '</b><br><span style="font-size:12px;color:#ccc">' + escapeHtml(s.unlock.desc) + '</span></div>' : '')
      + '<div style="text-align:left;margin-top:10px;font-size:12px;color:#bbb">Keep your land here: each plot you hold may turn up another artifact (' + (s.dailyChancePct || 25) + '% a day):' + _secretItems(s.artifacts) + '</div>'
      + '<div style="display:flex;gap:8px;justify-content:center;margin-top:12px;flex-wrap:wrap"><button class="cfg-btn green" data-next>' + (list[i + 1] ? 'Next secret ›' : 'Close') + '</button><button class="cfg-btn" data-j>🕵️ Secret Journal</button></div>'
      + '</div></div>');
    ov.querySelector('[data-x]').onclick = function () { ov.remove(); };
    ov.querySelector('[data-next]').onclick = function () { ov.remove(); if (list[i + 1]) _secretReveal(list, i + 1); };
    ov.querySelector('[data-j]').onclick = function () { ov.remove(); openSecretJournal(); };
  }
  function _secretsCheck() {
    var p = state.player; if (!p || !/^sb_/.test(String(p.userId || ''))) return;
    state._secretsAt = Date.now();
    apiGet('/secrets/journal?userId=' + encodeURIComponent(p.userId)).then(function (j) {
      if (!j || !j.ok) return; state._secrets = j;
      if (j.fresh && j.fresh.length) { try { syncPlayer({ silent: true }); } catch (_) {} _secretReveal(j.fresh, 0); }
    }).catch(function () {});
  }
  function openSecretJournal() {
    var p = state.player; if (!p) return;
    var ov = _secretOverlay('<div class="tms-box"><div class="tms-head"><b>🕵️ SECRET JOURNAL</b><button class="tms-x" data-x>✕</button></div><div class="tms-body" id="tms-j"><span class="cfg-spinner"></span> Decrypting…</div></div>');
    ov.querySelector('[data-x]').onclick = function () { ov.remove(); };
    apiGet('/secrets/journal?userId=' + encodeURIComponent(p.userId)).then(function (j) {
      state._secrets = j; var b = el('tms-j'); if (!b) return;
      var h = '<div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:6px"><div style="font:900 22px system-ui;color:#ffd86b">' + j.found + ' <span style="font-size:14px;color:#aaa">of ' + j.total + ' secrets uncovered</span></div>'
        + '<div style="font-size:12px;color:#aaa">Today\'s finds: ' + (j.todayFinds || 0) + '/' + j.maxFindsPerDay + '</div></div>'
        + '<div style="height:7px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden;margin:6px 0 10px"><div style="height:100%;width:' + (j.found / Math.max(1, j.total) * 100).toFixed(1) + '%;background:linear-gradient(90deg,#ff6a4a,#ffd86b)"></div></div>'
        + '<div style="font-size:12px;color:#bbb">Somewhere in the real world, some places hide more than gold. <b>Own a plot inside one</b> and its secret is yours: rare artifacts, special gems and sometimes something that shouldn\'t exist. The riddles below are all you get.</div>';
      if ((j.discovered || []).length) h += '<div class="cfg-section-label" style="margin-top:12px">📂 Declassified</div>' + j.discovered.map(function (s) {
        return '<div class="tms-site" style="border-color:' + s.color + '55"><h4 style="color:' + s.color + '">' + escapeHtml(s.icon) + ' ' + escapeHtml(s.name) + ' <span style="font-size:11px;color:#aaa;font-weight:400">· ' + escapeHtml(s.tier) + ' · ' + escapeHtml(s.country || '') + '</span></h4>'
          + '<div style="font-size:12.5px;color:#ccc">' + escapeHtml(s.lore) + '</div>'
          + (s.unlock ? '<div style="font-size:12px;color:#ff8a5a;margin-top:4px">🔓 ' + escapeHtml(s.unlock.name) + ': ' + escapeHtml(s.unlock.desc) + '</div>' : '')
          + _secretItems(s.artifacts)
          + '<div style="font-size:11px;color:#999;margin-top:5px">You hold ' + s.plotsOwned + ' plot' + (s.plotsOwned === 1 ? '' : 's') + ' here · uncovered ' + new Date(s.discoveredAt).toLocaleDateString() + (s.plots && s.plots[0] ? ' · <a href="#" style="color:#7fd8ff" onclick="document.getElementById(\'tm-secret-ov\').remove();window.cfgGame._openPlotById(\'' + sanitizeId(s.plots[0]) + '\');return false;">fly there</a>' : '') + '</div></div>';
      }).join('');
      h += '<div class="cfg-section-label" style="margin-top:12px">🔒 Still classified (' + (j.hidden || []).length + ')</div>' + (j.hidden || []).map(function (s) {
        return '<div class="tms-site"><div style="display:flex;justify-content:space-between;gap:6px"><b style="color:' + s.color + '">File #' + String(s.n).padStart(2, '0') + ' · ' + escapeHtml(s.tier) + '</b><span style="font-size:11px;color:#888">' + escapeHtml(s.country || '') + '</span></div>'
          + '<div class="tms-riddle">“' + escapeHtml(s.riddle) + '”</div><div style="font-size:11px;color:#666;margin-top:3px">Location: <span class="tms-redact">██████████</span> · Reward: <span class="tms-redact">████████</span></div></div>';
      }).join('');
      if ((j.log || []).length) h += '<div class="cfg-section-label" style="margin-top:12px">🧾 Recent finds</div>' + j.log.map(function (x) { return '<div style="font-size:12px;color:#ccc;padding:2px 0">' + new Date(x.at).toLocaleString() + ' · ' + escapeHtml(x.item) + '</div>'; }).join('');
      b.innerHTML = h;
      if (j.fresh && j.fresh.length) _secretReveal(j.fresh, 0);
    }).catch(function (e) { var b = el('tms-j'); if (b) b.textContent = 'Could not open the journal: ' + (e.message || e); });
  }
  /** Own-plot panel: is this plot inside an uncovered secret site? */
  function _secretForPlot(pid) {
    var j = state._secrets; if (!j || !j.discovered) return null;
    for (var i = 0; i < j.discovered.length; i++) if ((j.discovered[i].plots || []).indexOf(String(pid)) >= 0) return j.discovered[i];
    return null;
  }

  /* ── Geodes & treasure chests (Profile → 🎁) ─────────────────────────────────
   * Geodes hold real rough stones (cut them on the lapidary bench or a Gem Bot);
   * chests hold finished cut gemstones and gold. One free geode a day, and a rare
   * chest turns up on a random day each month. Mining finds are rare and capped. */
  function _findsCss() {
    if (document.getElementById('tm-finds-css')) return; var s = document.createElement('style'); s.id = 'tm-finds-css';
    s.textContent = '.tmf-row{display:flex;align-items:center;gap:8px;padding:8px;border-radius:10px;background:rgba(255,255,255,.03);border:1px solid rgba(255,215,0,.15);margin:5px 0}'
      + '.tmf-ic{font-size:26px;width:34px;text-align:center}.tmf-n{font-weight:800;color:#ffd86b;min-width:34px;text-align:right}'
      + '.tmf-reveal{border:1px solid #ffd86b;border-radius:12px;padding:10px;margin:8px 0;background:radial-gradient(ellipse at 50% 0,rgba(255,216,107,.18),rgba(0,0,0,.2));text-align:center}'
      + '.tmf-crack{display:inline-block;font-size:46px;animation:tmfShake .7s ease-in-out}@keyframes tmfShake{0%,100%{transform:rotate(0)}20%{transform:rotate(-12deg) scale(1.1)}40%{transform:rotate(10deg) scale(1.15)}60%{transform:rotate(-8deg) scale(1.2)}80%{transform:rotate(5deg) scale(1.3)}}'
      + '.tmf-loot{display:inline-flex;flex-direction:column;align-items:center;min-width:110px;margin:6px;padding:8px;border-radius:10px;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.12);animation:tmfPop .5s ease-out both}.tmf-loot b{color:#fff;font-size:12px}.tmf-loot span{font-size:11px;color:#bbb}'
      + '@keyframes tmfPop{from{transform:scale(.3);opacity:0}to{transform:scale(1);opacity:1}}';
    document.head.appendChild(s);
  }
  function loadFinds(reveal) {
    var box = el('cfg-finds'); if (!box || !state.player) return; _findsCss();
    apiGet('/geodes?userId=' + encodeURIComponent(state.player.userId)).then(function (d) { state._finds = d; renderFinds(reveal); }).catch(function (e) { box.textContent = (e && e.message) || 'Could not load your finds.'; });
  }
  function _countdown(iso) { var ms = Math.max(0, new Date(iso).getTime() - Date.now()), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60; return h + 'h ' + m + 'm'; }
  function renderFinds(reveal) {
    var box = el('cfg-finds'), d = state._finds; if (!box || !d) return;
    var stars = function (t) { return '<span style="color:#ffd86b;font-size:10px;">' + new Array(t + 1).join('★') + '</span>'; };
    var nG = d.geodeTypes.reduce(function (a, g) { return a + g.n; }, 0), nC = d.chestTypes.reduce(function (a, c) { return a + c.n; }, 0), L = d.limits || {};
    var h = '<div class="cfg-auto-card" style="margin-bottom:8px;">'
      + '<div style="display:flex;align-items:center;gap:10px;"><span style="font-size:30px;">&#x1FAA8;</span><div style="flex:1;"><b style="color:#ffd86b;">Free daily geode</b><div style="font-size:11px;color:#aaa;">Crack it for a real rough stone.' + (d.rules && d.rules.member ? ' <span style="color:#ffd700;">&#x1F451; Members get better geodes.</span>' : ' Members get better geodes.') + '</div></div>'
      + (d.daily.ready ? '<button class="cfg-btn green" onclick="window.cfgGame._findsDaily()">&#x1F381; Take today\'s geode</button>' : '<span style="font-size:11px;color:#888;text-align:right;">Next one in<br><b style="color:#ddd;">' + _countdown(d.daily.nextAt) + '</b></span>') + '</div>'
      + '<div style="font-size:11px;color:#aaa;margin-top:6px;">&#x1F4C5; <b>This month\'s rare chest:</b> ' + (d.monthChest.received ? '<span style="color:#7cff9b;">arrived ✓</span>' : 'turns up on a random day this month when you take your daily geode.') + '</div></div>';
    if (reveal) h += reveal;
    h += '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:8px;"><b style="color:#ddd;">&#x1FAA8; Geodes</b><span style="font-size:11px;color:#888;">' + nG.toLocaleString() + ' · cracks left today ' + L.geodesLeft + '/' + L.geodesMax + '</span></div>'
      + d.geodeTypes.map(function (g) { return '<div class="tmf-row"><span class="tmf-ic">' + gArt({ specId: g.id, name: g.name }, 34, g.icon) + '</span><div style="flex:1;min-width:0;"><b style="font-size:13px;">' + escapeHtml(g.name) + '</b> ' + stars(g.tier) + '<div style="font-size:10.5px;color:#999;">' + escapeHtml(g.description || '') + '</div></div><span class="tmf-n">×' + g.n.toLocaleString() + '</span>'
        + '<button class="cfg-btn" style="font-size:11px;padding:6px 10px;"' + (g.n && L.geodesLeft ? '' : ' disabled') + ' onclick="window.cfgGame._findsCrack(\'' + sanitizeId(g.id) + '\')">&#x1F528; Crack</button></div>'; }).join('')
      + '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:10px;"><b style="color:#ddd;">&#x1F9F0; Treasure chests</b><span style="font-size:11px;color:#888;">' + nC.toLocaleString() + ' · opens left today ' + L.chestsLeft + '/' + L.chestsMax + '</span></div>'
      + d.chestTypes.map(function (c) { return '<div class="tmf-row"><span class="tmf-ic">' + c.icon + '</span><div style="flex:1;min-width:0;"><b style="font-size:13px;">' + escapeHtml(c.name) + '</b> ' + stars(c.tier) + '<div style="font-size:10.5px;color:#999;">' + escapeHtml(c.description || '') + '</div></div><span class="tmf-n">×' + c.n.toLocaleString() + '</span>'
        + '<button class="cfg-btn" style="font-size:11px;padding:6px 10px;"' + (c.n && L.chestsLeft ? '' : ' disabled') + ' onclick="window.cfgGame._findsOpen(\'' + sanitizeId(c.id) + '\')">&#x1F513; Open</button></div>'; }).join('')
      + ((d.recent || []).length ? '<div style="margin-top:10px;font-size:11px;color:#888;"><b style="color:#bbb;">Recent</b>' + d.recent.map(function (r) { return '<div style="margin-top:3px;">' + gArt(r, 18, r.icon || '') + ' ' + escapeHtml(r.name || '') + (r.got ? ' → ' + escapeHtml(r.got) : r.kind === 'daily' ? ' (daily)' : r.kind === 'monthly' ? ' (this month\'s chest)' : '') + '</div>'; }).join('') + '</div>' : '')
      + '<div style="font-size:10.5px;color:#777;margin-top:10px;line-height:1.45;">Geodes hold real rough stones — cut them yourself on the &#x1F48E; lapidary bench or on a &#x1F916; Gem Bot. Chests hold finished cut gemstones and gold. Finds while mining are rare: at most ' + (d.rules ? d.rules.mineGeodesPerDay : 3) + ' geodes a day and ' + (d.rules ? d.rules.mineChestsPerMonth : 1) + ' chest a month.</div>';
    box.innerHTML = h;
  }
  function _lootHtml(loot, gold) {
    return (loot || []).map(function (l, i) { return '<div class="tmf-loot" style="animation-delay:' + (0.6 + i * 0.25) + 's"><span style="font-size:28px;">' + gArt(l, 48, l.icon || '💎') + '</span><b>' + escapeHtml(l.name) + '</b><span>' + (l.roughCarats ? l.roughCarats + ' ct rough' : l.carats ? l.carats + ' ct' : '') + (l.qualityLabel ? ' · ' + escapeHtml(l.qualityLabel) : l.quality ? ' · ' + escapeHtml(l.quality) : '') + '</span>' + (l.goldValue ? '<span style="color:#ffd86b;">' + fmtGold(l.goldValue) + ' gold value</span>' : '') + '</div>'; }).join('')
      + (gold ? '<div class="tmf-loot" style="animation-delay:' + (0.6 + (loot || []).length * 0.25) + 's"><span style="font-size:28px;">&#x1F4B0;</span><b>' + fmtGold(gold) + ' gold</b></div>' : ''); }
  function findsDaily() {
    apiPost('/geodes/daily', { userId: state.player.userId, token: state.player.token }).then(function (d) {
      state._finds = d; var g = d.geode, c = d.chest;
      renderFinds('<div class="tmf-reveal"><span class="tmf-crack">' + gArt({ specId: g.id, name: g.name }, 72, g.icon) + '</span><div style="font-weight:800;color:#ffd86b;margin-top:4px;">Today\'s geode: ' + escapeHtml(g.name) + '</div>' + (c ? '<div style="margin-top:6px;font-size:13px;">&#x2728; And this month\'s rare chest washed up: <b>' + c.icon + ' ' + escapeHtml(c.name) + '</b>!</div>' : '')
        + '<div style="margin-top:8px;"><button class="cfg-btn green" onclick="window.cfgGame._findsCrack(\'' + sanitizeId(g.id) + '\')">&#x1F528; Crack it now</button>' + (c ? ' <button class="cfg-btn" onclick="window.cfgGame._findsOpen(\'' + sanitizeId(c.id) + '\')">&#x1F511; Open the chest</button>' : '') + '</div></div>');
    }).catch(function (e) { showToast(e.message || 'Could not take the daily geode', 'error'); loadFinds(); });
  }
  function _findType(list, id) { return ((state._finds && state._finds[list]) || []).find(function (x) { return x.id === id; }) || {}; }
  function findsCrack(typeId) {   // strike it with the hammer (tm-finds-fx.js), then show what came out
    var gt = _findType('geodeTypes', typeId), req = function () { return apiPost('/geodes/crack', { userId: state.player.userId, token: state.player.token, typeId: typeId }); };
    var after = function (d) { state._finds = d; renderFinds('<div class="tmf-reveal"><div style="font-weight:800;color:#ffd86b;margin:4px 0;">From your ' + escapeHtml(d.geodeName) + ':</div>' + _lootHtml(d.loot)
      + '<div style="margin-top:6px;"><button class="cfg-btn" style="font-size:11px;" onclick="window.TMLapidary&&window.TMLapidary.open()">&#x1F48E; Cut it on the lapidary bench</button> <button class="cfg-btn" style="font-size:11px;" onclick="window.TMGemBot&&window.TMGemBot.open(\'machine\')">&#x1F916; Gem Bot</button></div></div>'); };
    if (global.TMFindsFX) { global.TMFindsFX.geode({ name: gt.name, icon: gt.icon, tier: gt.tier, request: req, done: after }); return; }
    req().then(after).catch(function (e) { showToast(e.message || 'Could not crack it', 'error'); });
  }
  function findsOpen(typeId) {   // key in the lock, turn, lid opens (tm-finds-fx.js)
    var ct = _findType('chestTypes', typeId), req = function () { return apiPost('/chests/open', { userId: state.player.userId, token: state.player.token, typeId: typeId }); };
    var after = function (d) { state._finds = d; if (d.goldBalance != null) { state.player.gold = safeNum(d.goldBalance); updateHUD(); }
      renderFinds('<div class="tmf-reveal"><div style="font-weight:800;color:#ffd86b;margin:4px 0;">From your ' + escapeHtml(d.chestName) + ':</div>' + _lootHtml(d.loot, d.bonusGold) + '<div style="font-size:11px;color:#aaa;margin-top:4px;">The gems are in your cut gemstones (Specimens).</div></div>'); };
    if (global.TMFindsFX) { global.TMFindsFX.chest({ name: ct.name, icon: ct.icon, tier: ct.tier, request: function () { return req().then(function (d) { if (d.goldBalance != null) { state.player.gold = safeNum(d.goldBalance); updateHUD(); } return d; }); }, done: after }); return; }
    req().then(after).catch(function (e) { showToast(e.message || 'Could not open it', 'error'); });
  }
  // sign-in: if you found geodes or chests today, or your free daily geode is waiting, a popup says so (once a day)
  function findsLoginNotice() {
    if (!state.player || !global.TMFindsFX) return;
    var key = 'tm_finds_notice_' + state.player.userId, today = new Date().toISOString().slice(0, 10);
    apiGet('/geodes?userId=' + encodeURIComponent(state.player.userId)).then(function (d) {
      state._finds = d; var seenDaily = false; try { seenDaily = localStorage.getItem(key) === today; } catch (_) {}
      if (!d.notice && (!d.daily || !d.daily.ready || seenDaily)) return;
      var show = function () { if (d.notice == null && seenDaily) return;
        global.TMFindsFX.notice(d, { open: function () { state._pfSec = 'finds'; showPanel('profile'); setTimeout(loadFinds, 400); },
          seen: function () { try { localStorage.setItem(key, today); } catch (_) {} if (d.notice) apiPost('/geodes/notice-seen', { userId: state.player.userId, token: state.player.token }).catch(function () {}); } }); };
      var tries = 0; (function wait() { if (document.getElementById('tmci') || document.getElementById('tmfx')) { if (tries++ < 120) setTimeout(wait, 1000); return; } show(); })();   // after the daily check-in window closes
    }).catch(function () {});
  }
  function _pfOpen(k) { return '<div class="cfg-pf-sec" data-pfsec="' + k + '" style="display:' + (state._pfSec === k ? 'block' : 'none') + ';">'; }
  /* ── the Gem & Mineral Atlas inside the game (a full-screen layer over the map) ── */
  function closeAtlas() { var ov = document.getElementById('tm-atlas-ov'); if (ov) { ov.style.display = 'none'; var f = ov.querySelector('iframe'); if (f) f.src = 'about:blank'; } document.body.style.overflow = ''; }
  function openAtlas(suffix) { suffix = String(suffix || ''); try { var gv0 = document.getElementById('tmgv'); if (gv0) gv0.remove(); } catch (_) {} var ov = document.getElementById('tm-atlas-ov');
    if (!ov) { ov = document.createElement('div'); ov.id = 'tm-atlas-ov';
      ov.style.cssText = 'position:fixed;inset:0;z-index:99990;background:#060912;display:flex;flex-direction:column';
      ov.innerHTML = '<div style="flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:max(8px,env(safe-area-inset-top)) 10px 8px;background:#0b1222;border-bottom:1px solid rgba(80,140,255,.3)"><b style="color:#ffd86b;font-size:15px">💎 Gem &amp; Mineral Atlas</b><button type="button" id="tm-atlas-x" style="padding:8px 12px;border-radius:10px;border:1px solid #4f86ff;background:rgba(40,90,220,.25);color:#dfe9ff;font-weight:700;cursor:pointer">✕ Back to the game</button></div><iframe title="Gem & Mineral Atlas" style="flex:1;width:100%;border:0;background:#060912"></iframe>';
      document.body.appendChild(ov); ov.querySelector('#tm-atlas-x').onclick = closeAtlas; }
    var q = suffix.replace(/^\.?\/?gem-atlas\.html/, ''), hash = '', i = q.indexOf('#'); if (i >= 0) { hash = q.slice(i); q = q.slice(0, i); }
    ov.querySelector('iframe').src = './gem-atlas.html' + (q ? q + '&embed=1' : '?embed=1') + hash; ov.style.display = 'flex'; document.body.style.overflow = 'hidden'; }
  // fly the map to a spot from anywhere (atlas, 360° viewer, specimen lists): close overlays & panels, show the map
  function flyTo(lat, lng, z) { lat = +lat; lng = +lng; if (!isFinite(lat) || !isFinite(lng)) return; closeAtlas(); closeGlobe(); try { var gv = document.getElementById('tmgv'); if (gv) gv.remove(); } catch (_) {}
    onNavTab('map'); var map = global.cfgMap; if (map && map.setView) { map.setView([lat, lng], z || 12); setTimeout(function () { try { map.invalidateSize(); } catch (_) {} }, 120); } }
  global.tmOpenAtlas = openAtlas; global.tmCloseAtlas = closeAtlas; global.tmFlyTo = flyTo;
  // links to the atlas anywhere in the game open it in-game instead of a new browser tab
  document.addEventListener('click', function (ev) { var a = ev.target && ev.target.closest ? ev.target.closest('a[href*="gem-atlas.html"]') : null; if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
    ev.preventDefault(); ev.stopPropagation(); openAtlas(a.getAttribute('href')); }, true);
  function pfShow(k) {
    if (k === 'updates') { window.open('./updates.html', '_blank'); return; }
    if (k === 'gembot') { if (window.TMGemBot) window.TMGemBot.open('buy'); return; }
    if (k === 'specialists') { if (window.TMSpecialists) { window.TMSpecialists.open(); return; } var sc2 = document.createElement('script'); sc2.src = './tm-specialists.js?v=' + (window.CFG_BUILD || Date.now()); sc2.onload = function () { window.TMSpecialists && window.TMSpecialists.open(); }; document.head.appendChild(sc2); return; }   // 🤖 The Specialists' Guild
    if (k === 'agents') { if (window.TMAgents) { window.TMAgents.open(); return; } var sc3 = document.createElement('script'); sc3.src = './tm-agents.js?v=' + (window.CFG_BUILD || Date.now()); sc3.onload = function () { window.TMAgents && window.TMAgents.open(); }; document.head.appendChild(sc3); return; }   // 🤖 Agent Dock
    if (k === 'city') { if (window.TMCity) { window.TMCity.open(); return; } var sc0 = document.createElement('script'); sc0.src = './tm-city.js?v=' + (window.CFG_BUILD || Date.now()); sc0.onload = function () { window.TMCity && window.TMCity.open(); }; document.head.appendChild(sc0); return; }   // 🌃 Terra Prime (tm-city.js)
    if (k === 'contracts') { if (window.TMQuests) { window.TMQuests.open(); return; } var sc = document.createElement('script'); sc.src = './tm-quests.js?v=' + (window.CFG_BUILD || Date.now()); sc.onload = function () { window.TMQuests && window.TMQuests.open(); }; document.head.appendChild(sc); return; }   // 📜 SAM.gov Quests (tm-quests.js)
    if (k === 'help') { window.open('./help.html', '_blank'); return; }
    if (k === 'atlas') { openAtlas(''); return; }
    if (k === 'secrets') { openSecretJournal(); return; }
    if (k === 'cards') { try { if (window.TMShop) window.TMShop.view('my'); if (window.TMMarket) window.TMMarket.open('realshop'); } catch (_) {} return; }   // 🏛️ real specimens you own (tm-mineralshop.js)
    state._pfSec = state._pfSec === k ? '' : k;
    if (state._pfSec === 'finds') loadFinds();
    Array.prototype.forEach.call(document.querySelectorAll('.cfg-pf-sec'), function (x) { x.style.display = x.getAttribute('data-pfsec') === state._pfSec ? 'block' : 'none'; });
    Array.prototype.forEach.call(document.querySelectorAll('#cfg-pf-tiles [data-pf]'), function (b) { var on = b.getAttribute('data-pf') === state._pfSec; b.style.borderColor = on ? '#ffd86b' : ''; b.style.background = on ? 'rgba(255,215,0,.16)' : ''; });
    var sec = document.querySelector('.cfg-pf-sec[data-pfsec="' + state._pfSec + '"]'); if (sec) try { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) {}
  }
  /* ── Estimated monthly earnings (USD) — top of the Profile tab ── */
  function fmtUsd2(n) { n = safeNum(n); return '$' + (n >= 100 ? Math.round(n).toLocaleString() : n >= 1 ? n.toFixed(2) : n.toFixed(n >= 0.01 ? 2 : 4)); }
  /** Profile balance card (above the monthly estimate): the Energy you have now — spend it in the game or cash it out
   *  within today's limit — what it's worth today and at the $100k goal, and lifetime totals that never go down. */
  function _balanceCardHtml(B) {
    if (!B) return '';
    var p = state.player, bal = p ? safeNum(displayTm(p)) : safeNum(B.energy), C = B.cashout || {}, L = B.lifetime, gk = '$' + fmtGold(safeNum(B.goalMcapUsd || 100000) / 1000) + 'k';
    var ratio = B.energy > 0 ? bal / B.energy : 1, usdT = B.usdToday != null ? B.usdToday * ratio : null, usdG = B.usdAtGoal != null ? B.usdAtGoal * ratio : null;
    var chip = function (icon, label, val, sub, col) { return '<div style="flex:1 1 130px;min-width:0;padding:7px 9px;border-radius:9px;background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.08)"><div style="font-size:10.5px;color:#aaa">' + icon + ' ' + label + '</div><div style="font-weight:800;color:' + (col || '#f3e6c4') + ';font-size:13.5px">' + val + '</div>' + (sub ? '<div style="font-size:10.5px;color:#999">' + sub + '</div>' : '') + '</div>'; };
    var pct = B.mcapUsd && B.goalMcapUsd ? Math.min(100, B.mcapUsd / B.goalMcapUsd * 100) : 0;
    var wd = C.unlocked
      ? chip('🏦', 'Withdrawable today', fmtTm(C.withdrawTm) + ' ⚡', '$' + safeNum(C.remainingUsd).toFixed(2) + ' of your $' + fmtGold(C.dailyLimitUsd) + '/day limit left' + (C.feePct ? ' · ' + C.feePct + '% fee' : ''), '#7cff9b')
      : chip('🔒', 'Withdrawable today', C.paused ? 'Paused' : 'Opens at ' + gk, C.paused ? 'Cash-outs paused while the market settles' : 'Market cap ' + (B.mcapUsd ? '$' + fmtGold(Math.round(B.mcapUsd)) : '—') + ' · ' + pct.toFixed(1) + '% of the way' + (C.nextLimitUsd ? ' · then up to $' + fmtGold(C.nextLimitUsd) + '/day' : ''), '#ffd86b');
    var h = '<div style="padding:12px 14px;margin-bottom:10px;border-radius:12px;background:linear-gradient(135deg,rgba(255,215,0,.16),rgba(0,0,0,.2));border:1px solid rgba(255,215,0,.45);overflow:hidden;overflow-wrap:anywhere;">'
      + '<div style="font-size:11px;color:#ffd86b;text-transform:uppercase;letter-spacing:.5px;">⚡ Your Energy balance</div>'
      + '<div style="display:flex;align-items:baseline;gap:4px 10px;flex-wrap:wrap;margin:2px 0 6px;"><span style="font:900 28px system-ui;color:#ffd86b;">' + fmtTm(bal) + ' ⚡</span>'
      + (usdG != null ? '<span style="font-size:13px;color:#7cff9b;font-weight:800;">≈ ' + fmtUsd2(usdG) + ' at the ' + gk + ' goal</span>' : '')
      + (usdT != null ? '<span style="font-size:11.5px;color:#aaa;">(' + fmtUsd2(usdT) + ' today)</span>' : '') + '</div>'
      + '<div style="height:6px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden;margin-bottom:8px" title="Market cap progress to the ' + gk + ' cash-out goal"><div style="height:100%;width:' + Math.max(0.5, pct).toFixed(1) + '%;background:linear-gradient(90deg,#c9971c,#7cff9b)"></div></div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:6px">'
      + chip('🛒', 'Spend in the game', fmtTm(bal) + ' ⚡', 'Upgrades, workers, the factory, the market')
      + wd
      + (B.banked > 0 ? chip('🏧', 'Banked for tomorrow', fmtTm(B.banked) + ' ⚡', 'Paid first when the daily allowance opens') : '')
      + (B.locked > 0 ? chip('🔐', 'In the Lock-up Pool', fmtTm(B.locked) + ' ⚡', 'Boosting your reward share') : '')
      + '</div>';
    var I = B.investor;   // ⚡ investor tier: ARAYA Energy brought into the game → badge + higher daily cash-outs
    if (I) {
      var IT = I.tier, IN = I.next, prog = IN ? Math.min(100, safeNum(I.supportUsd) / Math.max(0.01, safeNum(IN.usd)) * 100) : 100;
      h += '<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(127,216,255,.07);border:1px solid rgba(127,216,255,.3)">'
        + '<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;align-items:baseline"><span style="font-size:11px;color:#9fd8ff;text-transform:uppercase;letter-spacing:.5px;">' + (IT ? escapeHtml(IT.icon || '') + ' ' + escapeHtml(IT.name) : '💡 Investor bonus') + '</span>'
        + '<span style="font-size:12px;color:#cfe">' + (IT ? 'cash-out limit <b style="color:#7cff9b">×' + safeNum(IT.mult) + '</b>' : 'not yet') + ' · support <b>$' + safeNum(I.supportUsd).toFixed(2) + '</b></span></div>'
        + (IN ? '<div style="height:6px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden;margin:5px 0"><div style="height:100%;width:' + Math.max(1, prog).toFixed(1) + '%;background:linear-gradient(90deg,#4f86ff,#7cff9b)"></div></div>'
            + '<div style="font-size:10.5px;color:#aaa">Next: ' + escapeHtml(IN.icon || '') + ' <b>' + escapeHtml(IN.name) + '</b> at $' + fmtGold(IN.usd) + ' (cash-outs ×' + safeNum(IN.mult) + ') — $' + Math.max(0, safeNum(IN.usd) - safeNum(I.supportUsd)).toFixed(2) + ' to go.</div>' : '')
        + (function () {   // 🤝 holder bonus: Energy kept in your linked wallet
            var H = I.holder; if (!H) return '<div style="font-size:10.5px;color:#9fd8ff;margin-top:4px">🤝 <b>Holder bonus:</b> link your wallet and keep ARAYA Energy in it for ' + 7 + ' days to raise your cash-out limit further (×1.25 → ×2).</div>';
            var HT = H.tier, HN = H.next, waiting = safeNum(H.watchedDays) < safeNum(H.holdDays);
            return '<div style="font-size:10.5px;color:#cfe;margin-top:4px">' + (HT ? escapeHtml(HT.icon || '') + ' <b>' + escapeHtml(HT.name) + '</b> ×' + safeNum(HT.mult) + ' — holding $' + safeNum(H.heldUsd).toFixed(2) + ' of Energy for ' + H.holdDays + '+ days' : '🤝 <b>Holder bonus</b>')
              + ' · wallet now ' + fmtTm(H.walletEnergy) + ' ⚡ ($' + safeNum(H.walletUsd).toFixed(2) + ')'
              + (waiting ? ' · counts after ' + H.holdDays + ' days of holding (' + safeNum(H.watchedDays).toFixed(1) + ' so far)' : '')
              + (HN ? ' · next: ' + escapeHtml(HN.icon || '') + ' ' + escapeHtml(HN.name) + ' at $' + fmtGold(HN.usd) + ' (×' + safeNum(HN.mult) + ')' : '')
              + (safeNum(I.holderMult) > 1 && safeNum(I.depositMult) > 1 ? ' · combined cash-out ×' + safeNum(I.mult) : '') + '</div>';
          })()
        + '<div style="font-size:10.5px;color:#aaa;margin-top:3px">Buy ARAYA Energy and deposit it in the wallet to earn an investor badge and a bigger daily cash-out once the market cap reaches the goal. Deposits before the goal count ×' + safeNum(I.earlyWeight || 2) + ' — you\'re the ones lifting the market cap. Cash-outs count against your support.</div></div>';
    }
    if (L) {
      var since = L.since ? new Date(L.since).toLocaleDateString() : '';
      h += '<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(124,255,155,.07);border:1px solid rgba(124,255,155,.25)">'
        + '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px;flex-wrap:wrap"><span style="font-size:11px;color:#9ad8b0;text-transform:uppercase;letter-spacing:.5px;">🏆 Lifetime earnings</span>'
        + '<span><b style="color:#7cff9b;font-size:16px">' + fmtTm(L.earned) + ' ⚡</b>' + (L.usdAtGoal != null ? ' <span style="font-size:11.5px;color:#cfe">≈ ' + fmtUsd2(L.usdAtGoal) + ' at the goal</span>' : '') + '</span></div>'
        + '<div style="font-size:10.5px;color:#aaa;margin-top:3px">Everything you\'ve earned from playing' + (since ? ' since ' + since : '') + ', even what you\'ve since spent or cashed out · spent in the game ' + fmtTm(L.spent) + ' ⚡'
        + (L.converted ? ' · converted to gold ' + fmtTm(L.converted) + ' ⚡' : '') + (L.withdrawn ? ' · withdrawn ' + fmtTm(L.withdrawn) + ' ⚡' : '') + (L.deposited ? ' · deposited ' + fmtTm(L.deposited) + ' ⚡ (not counted as earnings)' : '') + '</div></div>';
    }
    h += '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><button class="cfg-btn" style="font-size:11px;padding:5px 10px" onclick="window.cfgGame._showPanel(\'okk\')">' + (C.unlocked ? '🏦 Cash out / wallet' : '👛 Wallet') + '</button>'
      + '<button class="cfg-btn" style="font-size:11px;padding:5px 10px" onclick="window.cfgGame._showPanel(\'mine\')">⛏️ Spend on my plots</button></div></div>';
    return h;
  }
  function _earnEstHtml(d) {
    if (!d || !d.ok) return '';
    var src = (d.sources || []).map(function (x) { return '<span style="display:inline-block;white-space:nowrap;margin:2px 6px 0 0;padding:1px 7px;border-radius:10px;background:rgba(255,255,255,.06);">' + escapeHtml(x.source) + ' <b style="color:#cbbd9c">' + x.share + '%</b></span>'; }).join('');
    var L = d.loyalty || {}, days = safeNum(L.days), wpct = Math.round(safeNum(L.weight || 0) * 100), prog = Math.min(100, days / (L.fullAt || 30) * 100);
    var SH = d.share;
    // (Ryan 2026-10-15) everyone gets an equal share of the daily budget; members and active players a little more
    if (SH) var loyal = '<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(0,0,0,.25);border:1px solid rgba(255,215,0,.2);font-size:12px;">'
      + '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;"><b style="color:#ffd86b;">⚖️ Your share of the daily Energy budget</b><b style="color:#7cff9b;">' + fmtTm(SH.perDay) + ' ⚡ a day (' + SH.pct + '%)</b></div>'
      + '<div style="font-size:11px;color:#ccc;line-height:1.55;margin-top:4px;">The game pays ' + fmtTm(SH.poolCap) + ' ⚡ a day to all players together. Everyone who plays gets a <b>daily pay</b> (' + fmtTm(SH.floorPay || 0) + ' ⚡ for you today), and the rest is shared by what your mines produce: <b>' + fmtTm(SH.mainPay || 0) + ' ⚡</b> for you.'
      + (function () { var act = 1 + 0.1 * Math.min(7, SH.activeDays) / 7; return ' Your weight: ' + (SH.member ? '✅' : '⬜') + ' member ×1.10 · 📅 active ' + SH.activeDays + ' of the last 7 days ×' + act.toFixed(2) + ' · ⛏️ production ×' + safeNum(SH.prodFactor || 0).toFixed(2) + ' (√ of your production vs the average producer\'s, so bigger mines earn more but nobody takes it all) → <b>×' + SH.weight + '</b>.'; })()
      + (d.producedPerDay > 0 ? '<br>Your mines produce ≈ <b>' + fmtTm(d.producedPerDay) + ' ⚡ a day</b>' + (d.bankedPerDay > 0.5 ? ', more than your share, so you\'re paid your full share (' + fmtTm(SH.perDay) + ' ⚡) and ≈ ' + fmtTm(d.bankedPerDay) + ' ⚡ a day goes to your bank.' : ' — all of it is paid out.') : '')
      + ' Anything your mines earn above your share is banked and paid out first the next day.</div></div>';
    else var loyal = '<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(0,0,0,.25);border:1px solid rgba(255,215,0,.2);">'
      + '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12px;"><b style="color:#ffd86b;">🔥 Loyalty: day ' + Math.min(days, 30) + ' of 30</b><span style="color:#ccc;">share ' + Math.round(safeNum(L.loyaltyPart) * 100) + '% × level ' + safeNum(L.level || 1) + ' bonus ×' + safeNum(L.levelMult || 1).toFixed(2) + (safeNum(L.lockBoost) > 1 ? ' × lock-up ×' + safeNum(L.lockBoost).toFixed(2) : '') + ' = <b style="color:#7cff9b;">' + wpct + '%</b></span></div>'
      + '<div style="height:7px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden;margin:5px 0;"><div style="height:100%;width:' + prog.toFixed(1) + '%;background:linear-gradient(90deg,#c9971c,#7cff9b);"></div></div>'
      + '<div style="font-size:10.5px;color:#aaa;line-height:1.45;">Your loyalty sets your share of the daily Energy rewards. Check in every day to raise it: 15% on day 1, 100% after 30 days in a row (a missed day costs 3 days, it doesn\'t reset). Levelling up multiplies it (×2 at level 25, ×3 at level 50), and locking Energy in the Lock-up Pool adds a further boost.</div></div>';
    return _balanceCardHtml(d.balance)
      + '<div style="padding:12px 14px;border-radius:12px;background:linear-gradient(135deg,rgba(46,160,90,.18),rgba(255,215,0,.08));border:1px solid rgba(124,255,155,.35);overflow:hidden;overflow-wrap:anywhere;">'
      + '<div style="font-size:11px;color:#9ad8b0;text-transform:uppercase;letter-spacing:.5px;">Estimated earnings per month</div>'
      + '<div style="display:flex;align-items:baseline;gap:4px 10px;flex-wrap:wrap;margin:2px 0 4px;">'
      + (function () {
          var G = d.goal;   // the same Energy valued at the $100k market-cap goal (when cash-outs open)
          if (G && !G.reached && G.usdPerMonth != null) {
            return '<span style="font:900 28px system-ui;color:#7cff9b;">≈ ' + fmtUsd2(G.usdPerMonth) + '</span>'
              + '<span style="font-size:12px;color:#9ad8b0;font-weight:700;">a month at the $' + fmtGold(G.mcapUsd / 1000) + 'k market-cap goal</span>'
              + '<span style="font-size:13px;color:#ffd86b;font-weight:700;">' + fmtTm(d.tmPerMonth) + ' Energy / month</span></div>'
              + '<div style="font-size:11.5px;color:#ccc;margin-bottom:3px;">Worth ' + (d.usdPerMonth != null ? fmtUsd2(d.usdPerMonth) : '—') + ' a month at today\'s price. Cash-outs open when ARAYA Energy reaches a $' + fmtGold(G.mcapUsd / 1000) + 'k market cap (with a daily limit that rises with later goals) — until then it builds up in your balance to spend in the game or cash out later.'
              + (G.fullUsdPerMonth && !d.share ? ' A 30-day streak earns up to ≈ ' + fmtUsd2(G.fullUsdPerMonth) + '/month at the goal; levelling up and lock-ups raise it.' : '') + '</div><div>';
          }
          return '<span style="font:900 28px system-ui;color:#7cff9b;">' + (d.usdPerMonth != null ? '≈ ' + fmtUsd2(d.usdPerMonth) : '—') + '</span>'
            + '<span style="font-size:13px;color:#ffd86b;font-weight:700;">' + fmtTm(d.tmPerMonth) + ' Energy / month</span></div><div>';
        })() + '</div>'
      + '<div style="font-size:11px;color:#aaa;line-height:1.5;">≈ ' + fmtTm(d.tmPerDay) + ' Energy a day (' + (d.usdPerDay != null ? fmtUsd2(d.usdPerDay) : '—') + (d.goldValuePerDay ? ' · worth ' + fmtGold(d.goldValuePerDay) + ' gold in the game' : '') + ') · based on your ' + escapeHtml(d.basis)
      + (d.priceUsd ? ' · Energy at $' + Number(d.priceUsd).toPrecision(3) : '')
      + (d.capped ? '<br>⚖️ You are earning more than today\'s Energy allowance (' + fmtTm(d.capTmPerDay) + ' Energy) — the rest is banked for later days.' : '')
      + (src ? '<div style="display:flex;flex-wrap:wrap;align-items:center;margin-top:3px;max-width:100%;">From:&nbsp;' + src + '</div>' : '') + '</div>'
      + loyal
      + '<div style="font-size:10px;color:#777;margin-top:6px;">An estimate, not a promise. In-game Energy is the real coin, valued at its market price. In the game it always converts to at least 10 gold. Cash-outs open once Energy reaches a $100k market cap. <a href="./tokenomics.html" target="_blank" style="color:#ffd86b">How Energy works →</a></div></div>';
  }
  /* ── Energy Lock-up Pool ── lock Energy for 30/90/365 active days → ×1.5/×2/×3 share of the daily rewards */
  /* (2026-10-20) The lock-up pool shows in Profile AND right under the community pool chart in the Energy wallet. It no
     longer vanishes when the server is slow: the last copy shows straight away, a slow/failed load says so with a Retry. */
  function _lockBoxes() { var L = [], a = el('cfg-lockup'), b = el('cfg-lockup-w'); if (a) L.push(a); if (b) L.push(b); return L; }
  function _loadLockup(tries) {
    var boxes = _lockBoxes(); if (!boxes.length || !state.player) return;
    if (state._lockup && state._lockup.ok) _renderLockup(state._lockup);
    else boxes.forEach(function (b) { if (!b.childElementCount) b.innerHTML = '<div style="margin-top:8px;padding:10px 12px;border-radius:12px;border:1px solid rgba(160,120,255,.4);color:#c9a8ff;font-size:12px"><span class="cfg-spinner"></span> Loading the Energy Lock-up Pool…</div>'; });
    apiGet('/lockup?userId=' + encodeURIComponent(state.player.userId)).then(function (d) { state._lockup = d; _renderLockup(d); }).catch(function () {
      if ((tries || 0) < 2) { setTimeout(function () { _loadLockup((tries || 0) + 1); }, 2500); return; }
      if (!(state._lockup && state._lockup.ok)) _lockBoxes().forEach(function (b) { b.innerHTML = '<div style="margin-top:8px;padding:10px 12px;border-radius:12px;border:1px solid rgba(160,120,255,.4);color:#c9a8ff;font-size:12px">🔒 Energy Lock-up Pool — couldn\'t load right now. <button class="cfg-btn purple" style="font-size:11px;padding:4px 10px" onclick="window.cfgGame._loadLockup()">↻ Retry</button></div>'; });
    });
  }
  function _renderLockup(d) {
    var boxes = _lockBoxes(); if (!boxes.length || !d || !d.ok) return;
    var need = safeNum(d.requiredForFull);
    var rows = (d.pools || []).map(function (L) {
      var has = L.amount > 0, left = L.daysLeft == null ? L.days : L.daysLeft, pct = has ? Math.min(100, (1 - left / L.days) * 100) : 0;
      return '<div style="padding:8px 9px;border-radius:9px;background:rgba(0,0,0,.25);margin-top:6px;border:1px solid ' + (has ? 'rgba(160,120,255,.35)' : 'rgba(255,255,255,.06)') + ';">'
        + '<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:12px;"><b>' + escapeHtml(L.name) + ' · ' + L.days + ' days · ' + (Math.round(safeNum(L.apr) * 1000) / 10) + '% a year</b><span style="color:' + (L.done ? '#7cff9b' : has ? '#ffd86b' : '#888') + ';">' + (L.done ? '✅ Matured' : has ? '+' + fmtTm(L.interestAtMaturity) + ' ⚡ at maturity' : 'empty') + '</span></div>'
        + (has ? '<div style="font-size:11.5px;color:#ddd;margin-top:2px;">' + fmtTm(L.amount) + ' Energy locked → earns <b>+' + fmtTm(L.interestAtMaturity) + ' ⚡ interest</b>, paid with your Energy when the pool matures (' + fmtTm(L.amount) + ' × ' + (Math.round(safeNum(L.apr) * 1000) / 10) + '% × ' + L.days + '/365)</div>'
          + '<div style="height:6px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden;margin:4px 0;"><div style="height:100%;width:' + pct.toFixed(1) + '%;background:linear-gradient(90deg,#8a5cff,#7cff9b);"></div></div>'
          + '<div style="font-size:10.5px;color:#aaa;">' + (L.done ? 'Ready to unlock or renew.' : left + ' active days left to unlock' + (d.clockStarted ? '' : ' — the unlock clock starts when Energy reaches a $100k market cap; the boost is already paying')) + '</div>' : '')
        + (L.done ? '<div style="display:flex;gap:6px;margin-top:5px;"><button class="cfg-btn" style="flex:1;font-size:11px;padding:5px;" onclick="window.cfgGame._lockRelease(\'' + L.tier + '\',false)">🔓 Unlock</button><button class="cfg-btn green" style="flex:1;font-size:11px;padding:5px;" onclick="window.cfgGame._lockRelease(\'' + L.tier + '\',true)">🔁 Renew</button></div>' : '')
        + '</div>';
    }).join('');
    var html = '<div style="margin-top:8px;padding:10px 12px;border-radius:12px;background:linear-gradient(135deg,rgba(120,90,255,.16),rgba(0,0,0,.1));border:1px solid rgba(160,120,255,.4);">'
      + '<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;"><b style="color:#c9a8ff;font-size:13px;">🔒 Energy Lock-up Pool</b><span style="font-size:12px;color:#ccc;">interest due <b style="color:#7cff9b;">+' + fmtTm(d.interestTotal || 0) + ' ⚡</b></span></div>'
      + '<div style="font-size:11px;color:#aaa;line-height:1.5;margin:4px 0;">Back the game\'s long run: lock Energy in the <b>weekly</b> (7 days, 1% a year), <b>monthly</b> (30 days, 2% a year) or <b>yearly</b> (365 days, 4% a year) pool — like a savings account. When the pool matures you get your Energy back <b>plus interest</b> (amount × yearly rate × days ÷ 365): 10,000 Energy in the yearly pool comes back as 10,400. Interest is paid from the treasury, so it never takes from anyone\'s daily payout. '
      + '<b>Adding to a pool</b> pushes its clock back by the share you add: the days left become the average of the pool\'s days left and a fresh term, weighted by amount. Adding 10% to a 30-day pool with 5 days left → 7.5 days left. '
      + (d.clockStarted ? 'The unlock clock is running: every day you check in counts.' : 'The <b>unlock clock</b> starts once Energy reaches a <b>$100k market cap</b>; then every day you check in counts.')
      + ' Locked Energy can\'t be cashed out, converted or spent until its pool matures.</div>'
      + rows
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;"><input class="cfg-input cfg-lock-amt" type="number" min="1" step="1" inputmode="decimal" placeholder="Energy to lock (you have ' + fmtTm(d.balance) + ')" style="flex:1;min-width:120px;margin:0;" oninput="window.cfgGame._lockPreview(this)">'
      + '<select class="cfg-input cfg-lock-tier" style="margin:0;width:auto;" onchange="window.cfgGame._lockPreview(this)">' + (d.tiers || []).map(function (t) { return '<option value="' + t.id + '">' + t.name + ' · ' + t.days + ' days · up to ×' + t.mult + '</option>'; }).join('') + '</select>'
      + '<button class="cfg-btn purple" style="padding:7px 12px;" onclick="window.cfgGame._lockTm(this)">🔒 Lock</button></div>'
      + '<div class="cfg-lock-prev" style="font-size:11px;color:#c9a8ff;margin-top:4px;"></div></div>';
    boxes.forEach(function (box) { var keep = box.querySelector('.cfg-lock-amt'), v = keep && keep.value, t = box.querySelector('.cfg-lock-tier'), tv = t && t.value;
      if (keep && document.activeElement === keep) return;   // don't wipe what they're typing
      box.innerHTML = html; if (v) box.querySelector('.cfg-lock-amt').value = v; if (tv) box.querySelector('.cfg-lock-tier').value = tv; });
  }
  function _lockForm(src) { var box = (src && src.closest && src.closest('#cfg-lockup,#cfg-lockup-w')) || _lockBoxes()[0]; return { amt: box && box.querySelector('.cfg-lock-amt'), tier: box && box.querySelector('.cfg-lock-tier'), prev: box && box.querySelector('.cfg-lock-prev') }; }
  function _lockCalc(a, t) {
    var d = state._lockup || {}, L = (d.pools || []).find(function (x) { return x.tier === t; }) || {}, tier = (d.tiers || []).find(function (x) { return x.id === t; }) || { days: 30, mult: 1.5, name: 'Monthly' };
    var a0 = safeNum(L.amount), left0 = L.daysLeft == null ? tier.days : safeNum(L.daysLeft), left = a0 + a > 0 ? Math.round(((a0 * left0 + a * tier.days) / (a0 + a)) * 100) / 100 : tier.days;
    var need = Math.max(1, safeNum(d.requiredForFull)), b = 1 + (tier.mult - 1) * Math.min(1, (a0 + a) / need);
    var apr = safeNum((d.apr || {})[t]) || ({ week: 0.01, month: 0.02, year: 0.04 })[t] || 0;
    return { tier: tier, a0: a0, left0: left0, left: left, share: a0 + a > 0 ? Math.round(a / (a0 + a) * 100) : 100, boost: Math.round(b * 100) / 100, apr: apr, add: a * apr * tier.days / 365, total: (a0 + a) * apr * tier.days / 365 };
  }
  function lockPreview(src) {
    var F = _lockForm(src), a = safeNum((F.amt || {}).value), t = (F.tier || {}).value || 'month', box = F.prev; if (!box) return;
    if (!(a > 0)) { box.textContent = ''; return; }
    var c = _lockCalc(a, t);
    box.innerHTML = c.a0 > 0 ? 'Adding ' + fmtTm(a) + ' Energy is ' + c.share + '% of the ' + c.tier.name.toLowerCase() + ' pool → clock ' + c.left0 + ' → <b>' + c.left + '</b> days left · interest at maturity <b>+' + fmtTm(c.total) + ' ⚡</b> (' + (Math.round(c.apr * 1000) / 10) + '% a year)'
      : 'A new ' + c.tier.name.toLowerCase() + ' pool: ' + c.tier.days + ' active days to unlock · comes back with <b>+' + fmtTm(c.add) + ' ⚡ interest</b> (' + (Math.round(c.apr * 1000) / 10) + '% a year)';
  }
  function lockTm(src) {
    var F = _lockForm(src), a = safeNum((F.amt || {}).value), t = (F.tier || {}).value || 'month';
    if (!(a >= 1)) { showToast('Enter how much Energy to lock.', 'error'); return; }
    var c = _lockCalc(a, t);
    if (!confirm('Lock ' + a.toLocaleString() + ' Energy in the ' + c.tier.name.toLowerCase() + ' pool?\n\n' + (c.a0 > 0 ? 'It\'s ' + c.share + '% of the pool, so its clock moves from ' + c.left0 + ' to ' + c.left + ' active days left.' : 'It unlocks after ' + c.tier.days + ' active days') + (state._lockup && !state._lockup.clockStarted ? ' (counted from when Energy reaches a $100k market cap)' : '') + '.\nWhen it matures you get it back plus ' + fmtTm(c.add) + ' Energy interest (' + (Math.round(c.apr * 1000) / 10) + '% a year).\n\nLocked Energy can\'t be cashed out, converted or spent until the pool matures.')) return;
    apiPost('/lockup/lock', { userId: state.player.userId, amount: a, tier: t }).then(function (d) {
      state.player.arayaEnergyBalance = safeNum(d.balance); updateHUD(); state._lockup = d; _renderLockup(d); showToast(d.message || 'Locked', 'success');
    }).catch(function (e) { showToast(e.message || 'Could not lock', 'error'); });
  }
  function lockRelease(id, renew) {
    apiPost('/lockup/release', { userId: state.player.userId, tier: id, renew: !!renew }).then(function (d) {
      state.player.arayaEnergyBalance = safeNum(d.balance); updateHUD(); state._lockup = d; _renderLockup(d); showToast(d.message || 'Done', 'success');
    }).catch(function (e) { showToast(e.message || 'Could not do that', 'error'); });
  }
  /** Drone income — for the player who receives the drone royalty (a share of all drone sales). */
  function _droneIncomeHtml(p) {
    var r = p && p.royalties && p.royalties.drone; if (!r) return '';
    var today = new Date().toISOString().slice(0, 10), td = (r.days && r.days[today]) || { gold: 0, tm: 0 };
    return '<div style="margin-top:8px;padding:10px 12px;border-radius:12px;background:linear-gradient(135deg,rgba(0,150,255,.14),rgba(255,215,0,.06));border:1px solid rgba(0,180,255,.4);">'
      + '<div style="font-size:11px;color:#9cd8ff;text-transform:uppercase;letter-spacing:.5px;">🚁 Drone income</div>'
      + '<div style="display:flex;gap:4px 12px;flex-wrap:wrap;align-items:baseline;"><b style="font:900 20px system-ui;color:#ffd86b;">' + fmtGold(r.gold || 0) + ' 💰</b><b style="font-size:15px;color:#7fd8ff;">' + fmtTm(r.tm || 0) + ' Energy</b></div>'
      + '<div style="font-size:11px;color:#aaa;line-height:1.5;">Your share of every drone sold in the game (map & 3D mines, upgrades, licences, helipad and drone runs) · ' + (r.count || 0) + ' sales · today ' + fmtGold(td.gold) + ' gold + ' + fmtTm(td.tm) + ' Energy. It shows as "Drone income" in your gold and Energy ledgers. Thank you for helping build the drones! 🙏</div></div>';
  }
  /* ── Earnings strip: estimated monthly earnings + all-time earnings, always in view.
     Wide screens: centred in the header. Phones & tablets: a slim bar under the header icons, above the live feed. */
  function _renderEarnStrip(d) {
    var p = state.player;
    var bar = el('tm-earn-strip');
    if (!p || !/^sb_/.test(String(p.userId || '')) || !d || !d.ok) { if (bar) bar.style.display = 'none'; document.body.classList.remove('tm-earn-on'); return; }
    if (!bar) {
      var st = document.createElement('style'); st.id = 'tm-earn-strip-css';
      st.textContent = '#tm-earn-strip{position:fixed;z-index:1095;left:0;right:0;top:calc(var(--tm-hud-h,54px) + var(--tm-safe-t,0px));height:26px;display:flex;align-items:center;justify-content:center;gap:6px 14px;padding:0 8px;'
        + 'background:linear-gradient(90deg,rgba(10,30,18,.94),rgba(30,24,8,.94));border-bottom:1px solid rgba(124,255,155,.25);font:700 12px/1 system-ui,sans-serif;color:#e9f7ec;cursor:pointer;white-space:nowrap;overflow:hidden}'
        + '#tm-earn-strip .es{display:inline-flex;align-items:baseline;gap:4px;min-width:0;overflow:hidden;text-overflow:ellipsis}'
        + '#tm-earn-strip .es b{color:#7cff9b;font-size:13px}#tm-earn-strip .es.lt b{color:#ffd86b}#tm-earn-strip .es small{color:#9fb3a5;font-weight:600;font-size:10.5px}'
        + 'body.tm-earn-on #tm-ticker{top:calc(var(--tm-hud-h,54px) + var(--tm-safe-t,0px) + 26px)!important}'
        + 'body.tm-earn-on .leaflet-control-zoom{margin-top:110px!important}body.tm-earn-on .leaflet-top.leaflet-right .leaflet-control-layers{margin-top:106px!important}'
        + 'body.tm-earn-on .map-title{top:108px!important}body.tm-earn-on .view-switcher{top:106px!important}body.tm-earn-on .mindat-panel{top:100px!important}'
        + 'body.tm-earn-on #tm-drawer-handle{top:calc(var(--tm-hud-h,54px) + var(--tm-safe-t,0px) + 40px)!important}'
        // open panels (bottom sheets) must start BELOW the strip + live feed, or the strip hides their title and ✕ button
        + 'body.tm-earn-on .cfg-panel{max-height:calc(var(--cfg-vh,1vh) * 100 - var(--tm-hud-h,54px) - var(--tm-nav-h,64px) - var(--tm-safe-b,0px) - var(--tm-safe-t,0px) - 60px)!important}'
        + '@media (min-width:900px) and (max-width:999px){body.tm-earn-on .cfg-panel{max-height:calc(var(--cfg-vh,1vh) * 100 - var(--tm-hud-h,54px) - var(--tm-nav-h,64px) - 84px)!important}}'
        + '@media (max-width:420px){#tm-earn-strip{font-size:11px;gap:4px 10px}#tm-earn-strip .es small.x{display:none}}'
        // wide screens: a pill centred in the header itself (nothing moves)
        + '@media (min-width:1000px){#tm-earn-strip{left:50%;right:auto;transform:translateX(-50%);top:calc(var(--tm-safe-t,0px) + (var(--tm-hud-h,54px) - 34px) / 2);height:34px;border:1px solid rgba(124,255,155,.45);border-radius:18px;padding:0 14px;z-index:1110;box-shadow:0 0 14px rgba(124,255,155,.15)}'
        + 'body.tm-earn-on #tm-ticker{top:48px!important}body.tm-earn-on .leaflet-control-zoom{margin-top:82px!important}body.tm-earn-on .leaflet-top.leaflet-right .leaflet-control-layers{margin-top:78px!important}'
        + 'body.tm-earn-on .map-title{top:80px!important}body.tm-earn-on .view-switcher{top:78px!important}body.tm-earn-on .mindat-panel{top:72px!important}body.tm-earn-on #tm-drawer-handle{top:calc(var(--tm-hud-h,54px) + var(--tm-safe-t,0px) + 14px)!important}body.tm-earn-on .cfg-panel{max-height:calc(var(--cfg-vh,1vh) * 100 - var(--tm-hud-h,54px) - var(--tm-nav-h,64px) - 32px)!important}}';
      document.head.appendChild(st);
      bar = document.createElement('div'); bar.id = 'tm-earn-strip'; bar.setAttribute('role', 'status');
      bar.onclick = function () { try { showPanel('profile'); setTimeout(function () { var x = el('cfg-earn-est'); if (x) x.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 350); } catch (_) {} };
      document.body.appendChild(bar);
    }
    var G = d.goal, atGoal = G && !G.reached && G.usdPerMonth != null;
    var mo = atGoal ? G.usdPerMonth : d.usdPerMonth, L = d.balance && d.balance.lifetime;
    var lifeUsd = L ? (atGoal ? L.usdAtGoal : L.usdToday) : null, gk = G ? '$' + fmtGold(safeNum(G.mcapUsd) / 1000) + 'k' : '';
    bar.title = 'Estimated earnings per month' + (atGoal ? ' valued at the ' + gk + ' market-cap goal (' + (d.usdPerMonth != null ? fmtUsd2(d.usdPerMonth) : '—') + ' at today\'s price)' : '') + ' and everything you\'ve earned since you started. Tap for details.';
    bar.innerHTML = '<span class="es">📈 <small>Est.</small> <b>' + (mo != null ? fmtUsd2(mo) : '—') + '</b><small>/mo' + (atGoal ? ' at ' + gk : '') + '</small></span>'
      + (L ? '<span class="es lt">🏆 <small>All-time</small> <b>' + fmtTm(L.earned) + ' ⚡</b>' + (lifeUsd != null ? '<small class="x">≈ ' + fmtUsd2(lifeUsd) + '</small>' : '') + '</span>' : '');
    bar.style.display = 'flex'; document.body.classList.add('tm-earn-on');
  }
  setInterval(function () { try { if (!document.hidden && state.player) { state._earnEstAt = 0; _loadEarnEstimate(); } } catch (_) {} }, 180000);
  setInterval(function () { try { if (!document.hidden && state.player) _secretsCheck(); } catch (_) {} }, 600000);
  function _loadEarnEstimate() {
    if (!state.player || !/^sb_/.test(String(state.player.userId || ''))) { var b0 = el('cfg-earn-est'); if (b0) b0.innerHTML = ''; return; }
    if (state._earnEstAt && Date.now() - state._earnEstAt < 60000) return;
    state._earnEstAt = Date.now();
    apiGet('/earnings/estimate?userId=' + encodeURIComponent(state.player.userId)).then(function (d) {
      state._earnEst = d; _renderEarnStrip(d); var b = el('cfg-earn-est'); if (b) { b.innerHTML = _earnEstHtml(d) + _droneIncomeHtml(state.player) + '<div id="cfg-lockup"></div>'; _loadLockup(); }
    }).catch(function () { var b = el('cfg-earn-est'); if (b && !state._earnEst) b.innerHTML = ''; });
  }
  function _refTopHtml(d) {
    var link = _refLink(d.code), st = d.stats || {};
    return '<div style="padding:10px 12px;border-radius:12px;border:1.5px solid rgba(124,255,155,.45);background:linear-gradient(135deg,rgba(124,255,155,.12),rgba(255,216,107,.08));">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">'
      + '<div style="min-width:0;"><div style="font-size:11px;color:#bff5cf;font-weight:700;">&#x1F91D; Your invite link &middot; code <b style="color:#ffd86b;">' + escapeHtml(d.code) + '</b></div>'
      + '<div style="font:600 12px monospace;color:#fff;word-break:break-all;margin-top:2px;">' + escapeHtml(link) + '</div></div>'
      + '<div style="display:flex;gap:6px;"><button class="cfg-btn green" style="padding:7px 10px;font-size:11px;" onclick="window.cfgGame._copyRefLink()">&#x1F517; Copy</button>'
      + (navigator.share ? '<button class="cfg-btn" style="padding:7px 10px;font-size:11px;" onclick="window.cfgGame._shareRefLink()">&#x1F4E4; Share</button>' : '') + '</div></div>'
      + '<div style="font-size:10.5px;color:#aaa;margin-top:5px;">Earn gold on 3 tiers when friends you invite play &middot; ' + ((d.team || [])[0] ? d.team[0].members : 0) + ' invited &middot; ' + fmtGold(st.earned || 0) + ' gold earned &middot; '
      + '<a href="#cfg-referral" style="color:#ffd86b;" onclick="var e=document.getElementById(\'cfg-referral\'); if(e){e.scrollIntoView({behavior:\'smooth\',block:\'start\'});} return false;">details &darr;</a></div></div>';
  }
  /** 🏆 monthly referral contest card (server growth.js) */
  function _loadRefContest() {
    var box = el('cfg-ref-contest'); if (!box || !state.player) return;
    apiGet('/referral-contest?userId=' + encodeURIComponent(state.player.userId)).then(function (d) {
      if (!d || !d.ok) return; var days = Math.max(0, Math.ceil((Date.parse(d.endsAt) - Date.now()) / 864e5));
      var pr = (d.prizes || []).map(function (p) { return '#' + p.place + ': ' + p.months + ' month' + (p.months > 1 ? 's' : '') + ' of membership'; }).join(' · ');
      box.innerHTML = '<div style="padding:10px;border-radius:10px;border:1px solid rgba(255,216,107,.4);background:linear-gradient(180deg,rgba(255,216,107,.10),rgba(255,216,107,.03))">'
        + '<div style="font-weight:800;color:#ffd86b;font-size:13px">🏆 Referral contest — ' + days + ' day' + (days === 1 ? '' : 's') + ' left this month</div>'
        + '<div style="font-size:11px;color:#cbbd9c;margin:3px 0 6px">' + escapeHtml(d.rules) + ' Prizes: ' + escapeHtml(pr) + ' (min ' + d.minScore + ' points).</div>'
        + (d.top.length ? '<div style="font-size:12px">' + d.top.map(function (r) { return '<div style="display:flex;justify-content:space-between;padding:2px 0;' + (r.me ? 'color:#7cff9b;font-weight:800' : '') + '"><span>' + (r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : '#' + r.rank) + ' ' + escapeHtml(r.name) + '</span><b>' + r.score + '</b></div>'; }).join('') + '</div>' : '<div style="font-size:12px;color:#999">No points yet this month — your first invite puts you on top!</div>')
        + (d.me ? '<div style="font-size:12px;margin-top:6px">You: <b>' + d.me.score + ' point' + (d.me.score === 1 ? '' : 's') + '</b>' + (d.me.rank ? ' · rank #' + d.me.rank : '') + ' — share your invite link below.</div>' : '')
        + (d.last && d.last.winners && d.last.winners.length ? '<div style="font-size:11px;color:#999;margin-top:6px">Last month (' + escapeHtml(d.last.month) + '): ' + d.last.winners.map(function (w) { return '#' + w.place + ' ' + escapeHtml(w.name); }).join(' · ') + '</div>' : '')
        + '</div>';
    }).catch(function () {});
  }
  /** 👑 membership offer at the right moment, built from the player's own numbers (server decides if/when to show) */
  function memberOffer(why) {
    var p = state.player; if (!p || !p.userId || isMemberActive(p.membership)) return;
    apiGet('/membership/offer?userId=' + encodeURIComponent(p.userId) + '&why=' + encodeURIComponent(why || 'general')).then(function (d) {
      if (!d || !d.ok || !d.show || el('cfg-member-offer')) return;
      var P = d.prices || {}, x = document.createElement('div'); x.id = 'cfg-member-offer';
      x.style.cssText = 'position:fixed;inset:0;z-index:100650;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.65);padding:16px;';
      x.innerHTML = '<div style="max-width:380px;background:#14120e;border:1px solid rgba(255,215,0,.5);border-radius:14px;padding:18px;color:#f3e6c4;font-family:system-ui">'
        + '<div style="font-size:28px;text-align:center">👑</div><div style="font-size:16px;font-weight:800;color:#ffd86b;text-align:center;margin:4px 0 10px">' + escapeHtml(d.headline) + '</div>'
        + '<div style="font-size:13px;line-height:1.55">' + d.perks.map(function (l) { return '<div style="margin:4px 0">' + escapeHtml(l) + '</div>'; }).join('') + '</div>'
        + '<div style="font-size:12px;color:#cbbd9c;margin-top:10px;text-align:center">$' + P.monthlyUsd + '/month · $' + P.yearlyUsd + '/year (save $' + P.yearlySavesUsd + ')</div>'
        + '<div style="display:flex;gap:8px;margin-top:12px"><button class="cfg-btn" style="flex:1;padding:9px" id="cfg-mo-go">⭐ See membership</button><button class="cfg-btn" style="flex:1;padding:9px;background:rgba(255,255,255,.06)" id="cfg-mo-no">Not now</button></div></div>';
      document.body.appendChild(x);
      el('cfg-mo-go').onclick = function () { x.remove(); state._pfSec = ''; pfShow('member'); };
      el('cfg-mo-no').onclick = function () { x.remove(); apiPost('/membership/offer-dismiss', { userId: p.userId }).catch(function () {}); };
    }).catch(function () {});
  }
  function _loadReferral() {
    setTimeout(_loadRefContest, 0);
    var box = el('cfg-referral'); if (!box || !state.player) return;
    apiGet('/referral?userId=' + encodeURIComponent(state.player.userId)).then(function (d) {
      var r = d.rules || {}, st = d.stats || { earned: 0, byLevel: [0, 0, 0] }, link = _refLink(d.code);
      var pct = function (a) { return (a || []).map(function (x) { return Math.round(x * 100) + '%'; }).join(' / '); };
      var html = '<div class="cfg-auto-card" style="margin-bottom:6px;">'
        + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;"><div><div style="font-size:11px;color:#aaa;">Your code</div><div style="font:800 18px monospace;color:#ffd86b;letter-spacing:1px;">' + escapeHtml(d.code) + '</div></div>'
        + '<div style="display:flex;gap:6px;"><button class="cfg-btn green" style="padding:7px 10px;font-size:11px;" onclick="window.cfgGame._copyRefLink()">&#x1F517; Copy link</button>'
        + (navigator.share ? '<button class="cfg-btn" style="padding:7px 10px;font-size:11px;" onclick="window.cfgGame._shareRefLink()">&#x1F4E4; Share</button>' : '') + '</div></div>'
        + '<div style="font-size:10px;color:#777;margin-top:4px;word-break:break-all;">' + escapeHtml(link) + '</div></div>'
        + '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:6px;">' + (d.team || []).map(function (t) {
          return '<div style="text-align:center;padding:7px 4px;border-radius:8px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);"><div style="font-size:10px;color:#888;">Tier ' + t.level + '</div>'
            + '<div style="font:800 16px system-ui;color:#fff;">' + t.members + '</div><div style="font-size:10px;color:#7cff9b;">' + t.qualified + ' qualified</div>'
            + '<div style="font-size:10px;color:#ffd86b;">' + fmtGold((st.byLevel || [])[t.level - 1] || 0) + ' 💰</div></div>'; }).join('') + '</div>'
        + '<div class="cfg-stat-row"><span>Referral gold earned</span><span style="color:#ffd86b;font-weight:700;">' + fmtGold(st.earned || 0) + ' 💰</span></div>'
        + '<div class="cfg-stat-row"><span>Today</span><span>' + fmtGold(d.today || 0) + ' / ' + fmtGold(r.dailyCapPerEarner || 25000) + '</span></div>'
        + '<details style="margin-top:6px;"><summary style="cursor:pointer;color:#ffd86b;font-size:12px;">How it works</summary><div style="font-size:11px;color:#aaa;line-height:1.55;margin-top:4px;">'
        + '&#x2022; Friends join with your link (or enter your code in their first ' + (r.bindWindowDays || 30) + ' days).<br>'
        + '&#x2022; When they reach <b>Level ' + (r.qualifyLevel || 5) + '</b>, they get <b>' + fmtGold(r.bonusReferee || 2000) + ' gold</b> and you get <b>' + fmtGold(r.bonusReferrer || 2000) + ' gold + ' + (r.stepEnergy || 200) + ' Energy</b> — and every further friend who qualifies pays <b>' + fmtGold(r.stepGold || 1000) + ' gold + ' + (r.stepEnergy || 200) + ' Energy more</b> than the last (up to the ' + (r.stepCap || 10) + 'th). Your tier 2 and 3 get 25% and 10% of it.<br>'
        + '&#x2022; When someone in your team <b>becomes a member</b>, your team shares <b>' + fmtGold((r.memberBonus || {}).gold || 10000) + ' gold + ' + fmtGold((r.memberBonus || {}).energy || 1000) + ' Energy</b> right away: 70% to you if you invited them, 20% to tier 2, 10% to tier 3.<br>'
        + '&#x2022; After that, whenever they — or people they invite — spend gold in the game, you earn <b>' + pct(r.spendRates) + '</b> of it (tiers 1/2/3); on gold packs and memberships <b>' + pct(r.purchaseRates) + '</b>. It never costs them anything extra.<br>'
        + '&#x2022; Rewards are in-game gold, up to ' + fmtGold(r.dailyCapPerEarner || 25000) + ' a day. You are rewarded for real play, never just for sign-ups.</div></details>';
      if (d.referredBy) html += '<div style="font-size:11px;color:#9ad;margin-top:6px;">&#x1F91D; Invited by <b>' + escapeHtml(d.referredBy.name) + '</b>' + (d.qualified ? ' · welcome bonus received' : ' · reach Level ' + (r.qualifyLevel || 3) + ' for your ' + fmtGold(r.bonusReferee || 500) + '-gold bonus') + '</div>';
      else if (d.canAttach) html += '<div style="display:flex;gap:6px;margin-top:8px;"><input class="cfg-input" id="cfg-ref-code" maxlength="32" placeholder="Got an invite code (their username)?" style="margin:0;flex:1;"/><button class="cfg-btn" style="padding:8px 12px;" onclick="window.cfgGame._attachReferral(document.getElementById(\'cfg-ref-code\').value)">Apply</button></div>';
      if ((d.team || [])[0] && d.team[0].list && d.team[0].list.length) html += '<div style="font-size:11px;color:#aaa;margin-top:6px;">Your recruits: ' + d.team[0].list.map(function (m) { return escapeHtml(m.name) + ' (Lv.' + m.level + (m.qualified ? ' ✓' : '') + ')'; }).join(', ') + '</div>';
      // progress bars toward the Level-5 referral bonus (yours, and each recruit's)
      var qL = r.qualifyLevel || 5, bar = function (lv) { var f = Math.max(0, Math.min(1, (lv - 1) / (qL - 1))); return '<div style="height:7px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:3px"><div style="height:100%;width:' + (f * 100).toFixed(0) + '%;background:linear-gradient(90deg,#c9971c,#ffd86b)"></div></div>'; };
      if (d.referredBy && !d.qualified) html += '<div style="font-size:11px;color:#ddd;margin-top:6px">Your progress to the ' + fmtGold(r.bonusReferee || 2000) + '-gold bonus: Lv ' + (state.player.level || 1) + ' / ' + qL + bar(state.player.level || 1) + '</div>';
      var L1 = ((d.team || [])[0] || {}).list || [];
      if (L1.length) html += '<div style="margin-top:8px;font-size:11px;color:#aaa">Recruits toward their Level ' + qL + ' bonus:' + L1.slice(0, 12).map(function (m) { return '<div style="margin-top:5px"><span style="color:#ddd">' + escapeHtml(m.name) + '</span> · Lv ' + m.level + (m.qualified ? ' <span style="color:#7cff9b">✓ paid</span>' : '') + (m.qualified ? '' : bar(m.level)) + '</div>'; }).join('') + '</div>';
      // 💰 who earned you what — tap a name for the full breakdown
      var EB = d.earningsBy || [];
      if (EB.length) html += '<div class="cfg-section-label" style="margin-top:10px">💰 Earnings from your team (tap a name)</div>' + EB.slice(0, 60).map(function (x, i) {
        return '<div class="cfg-stat-row" style="cursor:pointer" data-refi="' + i + '"><span><b style="color:#ffd86b;text-decoration:underline dotted">' + escapeHtml(x.name) + '</b> <span style="color:#888;font-size:10px">tier ' + x.level + ' · Lv ' + x.playerLevel + (x.isMember ? ' · 👑' : '') + '</span></span><span>' + fmtGold(x.gold) + ' 💰' + (x.energy ? ' + ' + fmtTm(x.energy) + ' ⚡' : '') + '</span></div>';
      }).join('');
      box.innerHTML = html; state._refCode = d.code; state._refData = d;
      box.querySelectorAll('[data-refi]').forEach(function (row) { row.onclick = function () { var x = EB[+row.getAttribute('data-refi')]; if (!x) return;
        var lines = [['Qualification bonus (they reached Level ' + (r.qualifyLevel || 5) + ')', x.qualified], ['Membership bonus', x.member], ['Share of their gold spending', x.spend], ['Share of their gold packs & memberships', x.purchase]];
        var ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:100600;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:14px';
        ov.innerHTML = '<div style="width:min(380px,100%);background:#0f1422;border:1px solid rgba(255,216,107,.45);border-radius:14px;padding:14px;color:#e6e9f2;font:13px/1.5 system-ui"><div style="display:flex"><b style="flex:1;color:#ffd86b;font-size:15px">🤝 ' + escapeHtml(x.name) + '</b><button data-x style="background:none;border:1px solid #444;color:#ccc;border-radius:8px;cursor:pointer">✕</button></div>'
          + '<div style="color:#999;font-size:12px;margin:2px 0 8px">Tier ' + x.level + ' of your team · player level ' + x.playerLevel + (x.isMember ? ' · member 👑' : '') + (x.qualifiedAt ? ' · qualified ' + new Date(x.qualifiedAt).toLocaleDateString() : ' · not qualified yet') + '</div>'
          + lines.map(function (l) { return '<div class="cfg-stat-row"><span>' + l[0] + '</span><span>' + fmtGold(l[1] || 0) + ' 💰</span></div>'; }).join('')
          + '<div class="cfg-stat-row" style="border-top:1px solid rgba(255,255,255,.15)"><span><b>Total</b></span><span><b>' + fmtGold(x.gold) + ' 💰' + (x.energy ? ' + ' + fmtTm(x.energy) + ' ⚡ Energy' : '') + '</b></span></div>'
          + (x.last ? '<div style="color:#777;font-size:11px;margin-top:6px">Last earning ' + new Date(x.last).toLocaleString() + '</div>' : '') + '</div>';
        ov.onclick = function (e) { if (e.target === ov || e.target.hasAttribute('data-x')) ov.remove(); }; document.body.appendChild(ov); }; });
      var top = el('cfg-ref-top'); if (top) top.innerHTML = _refTopHtml(d);
    }).catch(function () { box.textContent = 'Referral info unavailable right now.'; });
  }
  /** Your referral code (= your username) and link; cached after the first load. */
  function getRefInfo() {
    if (state._refCode) return Promise.resolve({ code: state._refCode, link: _refLink(state._refCode) });
    if (!state.player) return Promise.reject(new Error('Sign in first'));
    return apiGet('/referral?userId=' + encodeURIComponent(state.player.userId)).then(function (d) { state._refCode = d.code; state._refData = d; return { code: d.code, link: _refLink(d.code) }; });
  }
  function copyRefLink() {
    getRefInfo().then(function (r) {
      var done = function () { showToast('\uD83D\uDD17 Invite link copied: ' + r.link, 'success', 4000); };
      try { navigator.clipboard.writeText(r.link).then(done, function () { prompt('Copy your invite link:', r.link); }); } catch (_) { prompt('Copy your invite link:', r.link); }
    }).catch(function (e) { showToast(e.message || 'Sign in first', 'error'); });
  }
  function shareRefLink() {
    getRefInfo().then(function (r) {
      if (navigator.share) navigator.share({ title: 'TerraFormer.Online', text: 'Stake a real-world gold claim with me on TerraMine! Use my invite code ' + r.code + '.', url: r.link }).catch(function () {});
      else copyRefLink();
    }).catch(function () {});
  }
  function attachReferral(code) {
    if (!code || !state.player) return;
    apiPost('/referral/attach', { userId: state.player.userId, code: String(code).trim() }).then(function (d) { showToast('\uD83E\uDD1D Linked to ' + d.referredBy.name + '. ' + (d.note || ''), 'success', 6000); try { localStorage.removeItem('tm_ref'); } catch (_) {} _loadReferral(); })
      .catch(function (e) { showToast(e.message || 'Could not apply that code', 'error'); });
  }
  // Capture ?ref=CODE from an invite link and apply it once the player is signed in
  (function () { try { var m = /[?&]ref=([A-Za-z0-9_-]{2,32})/.exec(location.search); if (m) localStorage.setItem('tm_ref', m[1]); } catch (_) {} })();
  function _applyPendingReferral(tries) {
    var code = null; try { code = localStorage.getItem('tm_ref'); } catch (_) {}
    tries = tries || 0;
    if (!code || state._refDone || state._refBusy) return;
    if (!state.player || !state.player.userId) { if (tries < 20) setTimeout(function () { _applyPendingReferral(tries + 1); }, 3000); return; }   // wait for sign-in
    state._refBusy = true;
    apiPost('/referral/attach', { userId: state.player.userId, code: code, via: 'link' }).then(function (d) { state._refDone = true; try { localStorage.removeItem('tm_ref'); } catch (_) {} showToast('\uD83E\uDD1D Invited by ' + d.referredBy.name + ' — reach Level 5 and you both get 2,000 gold!', 'success', 7000); try { _loadReferral(); } catch (_) {} })
      .catch(function (e) {
        if (e && /already|only be added|yourself|not found|someone you referred/i.test(e.message || '')) { state._refDone = true; try { localStorage.removeItem('tm_ref'); } catch (_) {} }
        else if (tries < 6) setTimeout(function () { _applyPendingReferral(tries + 1); }, 8000);   // network / session hiccup: try again
      }).then(function () { state._refBusy = false; });
  }

  /* ── Friends: search + add by name/code ── */
  var _friendT = null;
  function friendSearch(q) {
    clearTimeout(_friendT); var box = el('cfg-friend-results'); if (!box) return;
    q = String(q || '').trim(); if (q.length < 2) { box.innerHTML = ''; return; }
    _friendT = setTimeout(function () {
      apiGet('/social/search?q=' + encodeURIComponent(q) + '&userId=' + encodeURIComponent(state.player.userId)).then(function (d) {
        var rs = d.results || [];
        box.innerHTML = rs.length ? rs.map(function (r) { return '<div style="display:flex;align-items:center;gap:6px;padding:3px 0;font-size:12px;"><span style="flex:1;color:#ddd;">' + escapeHtml(r.displayName) + ' <span style="color:#888;">Lv.' + r.level + ' · ' + r.plots + ' plots</span></span>'
          + '<button class="cfg-btn green" style="font-size:10px;padding:3px 8px;" onclick="window.cfgGame._addFriend(\'' + sanitizeId(r.userId) + '\')">&#x2795; Add</button></div>'; }).join('') : '<div style="color:#777;font-size:11px;">No miners match “' + escapeHtml(q) + '”.</div>';
      }).catch(function () {});
    }, 300);
  }
  function friendAddByName(q) {
    q = String(q || '').trim(); if (!q || !state.player) return;
    apiPost('/social/friend-request', { userId: state.player.userId, target: q }).then(function (d) { showToast(d.status === 'accepted' ? '\uD83E\uDD1D You are now friends!' : (d.message || 'Friend request sent'), 'success'); var b = el('cfg-friend-results'); if (b) b.innerHTML = ''; loadFriendsList(); })
      .catch(function (e) { showToast(e.message || 'Could not add friend', 'error'); });
  }

  function _refreshAfterShop() {
    state._fieldToolsHtml = null; state._toolsTs = 0;
    var mp = el('cfg-mine-panel'); if (mp && mp.classList.contains('open')) renderMinePanel(); else { try { _loadFieldTools(); } catch (_) {} }
    var pp = el('cfg-profile-panel'); if (pp && pp.classList.contains('open')) renderProfilePanel();
  }
  function buyTool(toolId, price) {
    if (!state.player) return;
    if (!confirm('Buy this field tool for ' + fmtGold(price) + ' gold?')) return;
    return apiPost('/buy-tool', { userId: state.player.userId, toolId: toolId }).then(function (data) {
      if (data.goldBalance != null) state.player.gold = safeNum(data.goldBalance); else state.player.gold = Math.max(0, (state.player.gold || 0) - price);
      if (Array.isArray(data.tools)) state.player.tools = data.tools;
      if (Array.isArray(data.purchaseLog)) state.player.purchaseLog = data.purchaseLog;
      updateHUD(); saveSession(state.player);
      showToast('🧰 ' + (data.message || 'Tool purchased!') + ' — equip it in the Mine tab.', 'success');
      _refreshAfterShop();
    }).catch(function (e) { showToast(e.message || 'Purchase failed', 'error'); });
  }

  function buyGlobalUpgrade(upgradeId) {
    if (!state.player) return;
    apiGet('/global-upgrades?userId=' + encodeURIComponent(state.player.userId)).then(function (d) {
      var info = ((d && d.catalog) || []).find(function (u) { return u.id === upgradeId; });
      if (!info) return;
      var tm = info.tmCost != null ? info.tmCost : info.arayaCost;
      if (!confirm('Build ' + info.name + ' for ' + fmtGold(info.goldCost) + ' gold + ' + fmtGold(tm) + ' Energy?\n\n' + (info.effects || []).join('\n') + '\n\nPermanent — applies to every plot you own.')) return;
      return apiPost('/buy-global-upgrade', { userId: state.player.userId, upgradeId: upgradeId }).then(function (data) {
        if (data.goldBalance       != null) state.player.gold               = safeNum(data.goldBalance);
        if (data.arayaEnergyBalance != null) state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
        if (Array.isArray(data.globalUpgrades)) state.player.globalUpgrades = data.globalUpgrades;
        if (Array.isArray(data.purchaseLog)) state.player.purchaseLog = data.purchaseLog;
        if (data.purchase) { state.player.upgradeInstalledAt = state.player.upgradeInstalledAt || {}; state.player.upgradeInstalledAt[upgradeId] = data.purchase.ts; }
        updateHUD(); saveSession(state.player);
        showToast('🏭 ' + (data.message || 'Upgrade built!'), 'success', 6000);
        renderProfilePanel();
        try { _refreshArayaEnergyFromBackend(); } catch (_) {}
      });
    }).catch(function (e) { showToast(e.message || 'Purchase failed', 'error'); });
  }

  function equipTool(toolId) {
    if (!state.player) return;
    return apiPost('/equip-tool', { userId: state.player.userId, toolId: toolId }).then(function () {
      state.player.activeTool = toolId;
      saveSession(state.player);
      showToast('Tool equipped!', 'success');
      _refreshAfterShop();
    }).catch(function (e) { showToast(e.message || 'Equip failed', 'error'); });
  }

  /* =========================================================================
   *  PLOT INFO PANEL
   * ========================================================================= */
  // Real-world geology for the selected square: documented deposits (USGS MRDS) and famous districts.
  var _GEO_NAMES = { gravel: 'gravel', quartz: 'quartz', pyrite: 'pyrite', clay: 'clay', goldflk: 'placer gold', goldnug: 'gold nuggets', goldvein: 'lode gold', silver: 'silver', copper: 'copper', iron: 'iron ore', coal: 'coal', garnet: 'garnet', sapphire: 'sapphire', emerald: 'emerald', ruby: 'ruby', amethyst: 'amethyst', diamond: 'diamond', topaz: 'topaz', alexandrite: 'alexandrite', platinum: 'platinum', ree: 'rare earths', tourmaline: 'tourmaline' };
  // the host rocks these minerals grow in (TMGemHab), how they formed, and what soil they weather into — real geology for the plot
  function hostRocksHtml(keys) { var D = window.TMGemData, HB = window.TMGemHab; if (!D || !HB || !keys || !keys.length) return '';
    var by = {}; keys.forEach(function (k) { var e = D.get(_GEO_NAMES[k] || k) || D.get(k); if (!e || !e.matrix || e.matrix === 'none') return; var g = by[e.matrix] || (by[e.matrix] = { env: {}, names: [] }); if (g.names.indexOf(e.name) < 0) g.names.push(e.name); if (HB.ENV[e.env]) g.env[HB.ENV[e.env][0]] = 1; });
    var ks = Object.keys(by); if (!ks.length) return '';
    return '<div style="margin:3px 0 2px;color:#cfe0ff"><b style="color:#9fd0ff">🪨 Host rocks:</b> ' + ks.slice(0, 4).map(function (k) { var M = HB.MX[k], g = by[k];
      return '<span title="' + escapeHtml(M.d + ' ' + (M.soil || '')) + '" style="display:inline-block;margin:1px 6px 1px 0"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:' + M.c[0][0] + ';border:1px solid rgba(255,255,255,.3);vertical-align:-1px"></span> <b>' + escapeHtml(M.n) + '</b> <span style="color:#8a9ab8">(' + escapeHtml(Object.keys(g.env).join(', ')) + ') — ' + escapeHtml(g.names.slice(0, 4).join(', ')) + '</span></span>'; }).join('')
      + (HB.MX[ks[0]].soil ? '<div style="color:#8a9ab8;font-size:10.5px">Soil: ' + escapeHtml(HB.MX[ks[0]].soil) + '</div>' : '') + '</div>'; }
  // famous-locality specimens findable around this plot (TMGemLoc): their look, signature and trade premium
  function famousHereHtml(lat, lng) { var LC = window.TMGemLoc; if (!LC || !isFinite(lat) || !isFinite(lng)) return ''; var hits = LC.near(lat, lng, 0); if (!hits.length) return '';
    return '<div style="margin:4px 0;padding:6px 8px;border:1px solid rgba(255,216,107,.35);border-radius:8px;background:rgba(255,216,107,.06)"><b style="color:#ffd86b">⭐ Famous locality</b>' + hits.slice(0, 4).map(function (h) { var v = h[0];
      return '<div style="display:flex;gap:6px;align-items:center;margin-top:4px">' + gArt({ specId: v.id, name: v.name }, 34, '') + '<div style="font-size:11.5px;color:#ddd"><b>' + escapeHtml(v.name) + '</b> <span style="color:#9be29b">×' + v.prem + ' premium</span> <span style="color:#889">· ' + Math.round(h[1]) + ' km</span><br><span style="color:#aab">' + escapeHtml(v.trait.slice(0, 150)) + (v.trait.length > 150 ? '…' : '') + '</span></div></div>'; }).join('')
      + '<div style="color:#889;font-size:10px;margin-top:3px">Mine or pan here for a chance at these rare locality specimens.</div></div>'; }
  function fillGeology(lat, lng, pid) {
    if (!isFinite(lat) || !isFinite(lng) || (!lat && !lng)) { var b = plotBoundsFromId(pid); if (b) { lat = (b.s + b.n) / 2; lng = (b.w + b.e) / 2; } }
    apiGet('/geology?lat=' + lat.toFixed(5) + '&lng=' + lng.toFixed(5)).then(function (g) {
      var box = el('cfg-pi-geo'), panel = el('cfg-plot-info-panel'); if (!box || !panel || panel.dataset.plotId && panel.dataset.plotId !== String(pid)) return;
      if (!g.land && !g.river) {
        var t = el('cfg-pi-terrain'); if (t) { t.innerHTML = '&#x1F30A; Ocean'; t.style.color = '#7fd0ff'; t.style.borderColor = 'rgba(0,160,255,.6)'; t.style.background = 'rgba(0,120,255,.15)'; }
        box.innerHTML = '<div style="color:#7fd0ff;font-weight:700">&#x1F30A; Ocean plot</div><div style="color:#bcdcec">You can own it, but the seafloor can only be mined with an <b>🚢 Ocean Dredge</b> (Market → Tools). Its 3D camp is an underwater <b>seafloor mining station</b>. Seabed sands can hold gold, platinum and rare earths.</div>';
        return;
      }
      var near = g.nearby || {}, dist = g.district || {}, nm = function (a) { return (a || []).map(function (k) { return _GEO_NAMES[k] || k; }); };
      var html = '<div style="color:#ffd86b;font-weight:700;margin-bottom:2px">&#x26CF;&#xFE0F; Real geology (within ~5 km)</div>';
      // documented minerals as real-mineral pictures (tap one for its 360° view, data and atlas page)
      if ((near.minerals || []).length) html += '<div style="color:#ddd">Documented: <b>' + escapeHtml(nm(near.minerals).join(', ')) + '</b></div><div style="display:flex;flex-wrap:wrap;gap:4px;margin:3px 0">' + near.minerals.map(function (k) { return gArt({ id: k, name: _GEO_NAMES[k] || k }, 30, ''); }).join('') + '</div>';
      else html += '<div style="color:#aaa">No documented deposits within 5 km' + ((dist.minerals || []).length ? ' — the wider district has <b>' + escapeHtml(nm(dist.minerals).slice(0, 6).join(', ')) + '</b>' : '') + '.</div>';
      html += hostRocksHtml((near.minerals || []).length ? near.minerals : (dist.minerals || []));
      html += famousHereHtml(lat, lng);
      if ((near.other || []).length) html += '<div style="color:#999">Also recorded: ' + escapeHtml(near.other.join(', ')) + '</div>';
      if ((near.famous || []).length) html += '<div style="color:#7cff9b">&#x2B50; ' + escapeHtml(near.famous.join(' · ')) + '</div>';
      if ((near.mindat || []).length) html += '<div style="color:#9ad">Mindat localities: ' + near.mindat.slice(0, 3).map(function (m) { return '<a href="' + escapeHtml(m.url) + '" target="_blank" rel="noopener" style="color:#9ad">' + escapeHtml(m.name) + '</a>'; }).join(', ') + '</div>';
      if ((near.notable || []).length) html += '<div style="color:#999">Nearby mines: ' + escapeHtml(near.notable.slice(0, 3).join(', ')) + (near.sites > 3 ? ' (+' + (near.sites - 3) + ' more sites)' : '') + '</div>';
      html += '<div style="color:#666;font-size:10px;margin-top:2px">Source: ' + escapeHtml(g.source || '') + '. These minerals appear in this plot\'s 3D mine and in what you pan here.</div>';
      html += '<div id="cfg-pi-mindat" style="margin-top:4px;font-size:11px;color:#9ad">Checking Mindat for minerals recorded around this plot…</div>'
        + '<a href="./gem-atlas.html?near=' + lat.toFixed(4) + ',' + lng.toFixed(4) + '" target="_blank" rel="noopener" style="display:inline-block;margin-top:4px;font-size:11px;color:#ffd86b">💎 Minerals of this area in the Gem &amp; Mineral Atlas →</a>';
      box.innerHTML = html;
      // live: every mineral Mindat records at localities within ~20 km — the ones in our atlas shown as pictures
      apiGet('/mindat/near?lat=' + lat.toFixed(3) + '&lng=' + lng.toFixed(3) + '&km=20').then(function (d) { var mb = el('cfg-pi-mindat'); if (!mb || (panel.dataset.plotId && panel.dataset.plotId !== String(pid))) return;
        if (!d || !d.ok || !(d.minerals || []).length) { mb.textContent = d && d.ok ? 'Mindat has no recorded localities within 20 km.' : ''; return; }
        var D = window.TMGemData, known = D ? d.minerals.filter(function (x) { return D.get(x.name); }) : [];
        mb.innerHTML = '<span style="color:#9fd0ff">Mindat.org records <b>' + d.minerals.length + '</b> minerals at <b>' + d.localities.length + '</b> localities within 20 km</span>'
          + (known.length ? '<div style="display:flex;flex-wrap:wrap;gap:4px;margin:3px 0">' + known.slice(0, 18).map(function (x) { return gArt({ name: D.get(x.name).name }, 28, ''); }).join('') + '</div>' : '')
          + '<div style="color:#789">' + escapeHtml(d.minerals.slice(0, 14).map(function (x) { return x.name; }).join(', ')) + (d.minerals.length > 14 ? ' …' : '') + '</div>'
          + (d.localities[0] ? '<div style="color:#789">Nearest: <a href="' + escapeHtml(d.localities[0].url) + '" target="_blank" rel="noopener" style="color:#9ad">' + escapeHtml(d.localities[0].name.split(',')[0]) + '</a>' + (d.localities[0].km != null ? ' (' + d.localities[0].km + ' km)' : '') + '</div>' : '');
      }).catch(function () { var mb = el('cfg-pi-mindat'); if (mb) mb.textContent = ''; });
    }).catch(function () { var box = el('cfg-pi-geo'); if (box) box.textContent = ''; });
  }
  function showPlotInfo(plot) {
    var panel = el('cfg-plot-info-panel');
    if (!panel) return;

    var pid       = plot.plotId || plot.id;
    try { panel.setAttribute('data-pid', String(pid)); } catch (_) {}
    var plotState = plot.state || plot.plotState || 'unclaimed';
    // A grid cell that isn't loaded yet can look 'unclaimed' even though it's yours (big portfolios load in pages)
    // or someone else's — check with the server before offering to buy it.
    if (plotState === 'unclaimed' && pid && !plot._verified) {
      if (_ownedPlotIdSet()[String(pid)]) { openPlotById(pid); return; }
      apiGet('/plot/' + encodeURIComponent(pid) + '/info').then(function (d) {
        if (!d || !d.ok || !d.plot || !(d.plot.owner || d.plot.state && d.plot.state !== 'unclaimed')) return;
        var pl = state.plots[pid] = Object.assign(state.plots[pid] || {}, d.plot, { plotId: pid, id: pid, _verified: true });
        var pnl = el('cfg-plot-info-panel'); if (pnl && pnl.classList.contains('open') && pnl.getAttribute('data-pid') === String(pid)) showPlotInfo(pl);
      }).catch(function () {});
    }
    var region    = escapeHtml(plotRegionName(plot));
    var score     = plot.mineralScore !== null && plot.mineralScore !== undefined ? plot.mineralScore : '?';
    var owner     = plot.ownerName || plot.owner || null;
    var isOwn     = isCurrentPlayerPlot(plot);
    var price     = null;
    if (plot.price != null) price = safeNum(plot.price);
    else if (plot.systemListPrice != null) price = safeNum(plot.systemListPrice);
    else if (plot.systemBuybackPrice != null) price = Math.round(safeNum(plot.systemBuybackPrice) * _SYSTEM_MARKUP_RATE);
    var hasPrice  = price > 0;
    var isListed  = plotState === 'for_sale' || !!plot.systemListing || hasPrice || !!plot.sellerId;
    var lat       = safeNum(plot.lat);
    var lng       = safeNum(plot.lng);
    var pidSafe   = sanitizeId(pid);
    setTimeout(function () { fillGeology(lat, lng, pid); }, 0);
    var investTotal   = safeNum(plot.totalInvested);
    var investMult    = plot.investMultiplier ? parseFloat(plot.investMultiplier).toFixed(2) : '1.00';
    var investors     = plot.investors || {};
    var investorCount = Object.keys(investors).length;
    var plotDisplayState = isOwn ? 'owned' : (isListed ? 'for_sale' : plotState);

    // Town development summary (owned plots only) — surfaces level, structures,
    // mine health, idle rate and forecast value from the plot's 3D-mine save so
    // the map panel reflects how developed/automated the plot is. Empty string
    // when the plot has no mine save yet (freshly claimed).
    var townDevHtml = '';
    if (isOwn && typeof _townStatsHtml === 'function') {
      try { townDevHtml = _townStatsHtml(pid) || ''; } catch (e) { townDevHtml = ''; }
    }

    // River detection
    var onRiver = plot.isRiver !== false && (plot.isRiver === true || (lat !== 0 && lng !== 0 && isRiverPlotClient(lat, lng)));

    // Pan cooldown check
    var panCdMs = 0;
    var panOnCd = false;
    if (plot.panCooldownUntil) {
      var panCdExpiry = new Date(plot.panCooldownUntil).getTime();
      panCdMs = Math.max(0, panCdExpiry - Date.now());
      panOnCd = panCdMs > 0;
    } else if (state.panCooldowns && state.panCooldowns[String(pid)]) {
      panCdMs = Math.max(0, state.panCooldowns[String(pid)] - Date.now());
      panOnCd = panCdMs > 0;
    }

    var actions = '';
    if (plotState === 'unclaimed') {
      // Determine gold buy price for this plot's type using the server-computed
      // mineralScore when available. If not available (plot not yet loaded from server),
      // show a "checking..." label and fetch the real cost from /plot-cost.
      var goldPricesMap = { free: 200, historic: 750, hotspot: 2000, premium: 8000 };
      var goldCost = null;
      if (plot.mineralScore != null) {
        var claimScore = safeNum(plot.mineralScore);
        var claimType  = claimScore >= 80 ? 'hotspot' : claimScore >= 60 ? 'historic' : 'free';
        goldCost = goldPricesMap[claimType] || 200;
      }
      var myGold = safeNum(state.player && state.player.gold);
      var goldBtnLabel = goldCost != null
        ? '&#x1F4B0; Buy with Gold (' + fmtGold(goldCost) + ')'
        : '&#x1F4B0; Buy with Gold (checking price\u2026)';
      var cantAfford = goldCost != null && myGold < goldCost;
      actions = '<button id="cfg-claim-gold-btn" class="cfg-btn green" style="width:100%;padding:12px;margin-bottom:6px;"'
        + (cantAfford ? ' disabled' : '')
        + ' onclick="window.cfgGame._claimWithGold(\'' + pidSafe + '\',' + lat + ',' + lng + ')">'
        + goldBtnLabel + '</button>'
        + '<div id="cfg-claim-gold-note" style="font-size:11px;color:#ff9a6b;text-align:center;margin-bottom:6px;' + (cantAfford ? '' : 'display:none;') + '">'
        + (cantAfford ? 'You have ' + fmtGold(myGold) + ' gold — need ' + fmtGold(goldCost) + '. Mine your plots or convert Energy to gold.' : '')
        + '</div>';
      // Always confirm the price with the server (it adds the land-holding fee for big portfolios)
      {
        apiGet('/plot-cost?lat=' + lat + '&lng=' + lng + (state.player ? '&userId=' + encodeURIComponent(state.player.userId) : '')).then(function (data) {
          var btn = el('cfg-claim-gold-btn');
          if (btn && data && data.ok) {
            btn.innerHTML = '&#x1F4B0; Buy with Gold (' + fmtGold(data.goldCost) + ')';
            var feeNote = el('cfg-claim-gold-note');
            if (feeNote && data.mintFeePct > 0) { feeNote.style.display = ''; feeNote.style.color = '#ffb340'; feeNote.innerHTML = (function () { var mult = Math.round((data.goldCost / data.baseCost) * 100) / 100, ore = data.member ? mult : Math.round((1 + (mult - 1) / 2) * 100) / 100, nextAt = (Math.floor((data.mintCount || 0) / 100) + 1) * 100;
              return '⭐ Portfolio premium ×' + mult + ' (you have minted ' + Number(data.mintCount || 0).toLocaleString() + ' plots — the price steps up ×1 for every 100 plots: ×10 at 1,000, up to ×100 at 10,000; next step at ' + nextAt.toLocaleString() + '). It isn\'t lost: this plot keeps that value and its ground holds <b>×' + ore + ' more ore</b>' + (data.member ? '' : ' (members get the full ×' + mult + ')') + '. Cheaper land: buy from other players on the 🛒 Market (no premium there).'; })(); }
            else if (feeNote && data.freeMintsLeft > 0) { feeNote.style.display = ''; feeNote.style.color = '#7cff9b'; feeNote.textContent = '🆕 No minting fee — ' + data.freeMintsLeft + ' fee-free mint' + (data.freeMintsLeft > 1 ? 's' : '') + ' left for newcomers.'; }
            var have = safeNum(state.player && state.player.gold);
            if (have < safeNum(data.goldCost)) {
              btn.disabled = true;
              var note = el('cfg-claim-gold-note');
              if (note) { note.style.display = ''; note.textContent = 'You have ' + fmtGold(have) + ' gold — need ' + fmtGold(data.goldCost) + '. Mine your plots or convert Energy to gold.'; }
            }
          }
        }).catch(function () {
          var btn = el('cfg-claim-gold-btn');
          if (btn) btn.innerHTML = '&#x1F4B0; Buy with Gold';
        });
      }

    } else if (isOwn && _ownedPlotIdSet()[String(pid)]) {
      // VERIFIED ownership only (Ryan 2026-07-07): actions require the plot to be
      // in the canonical myPlots list — a stale isOwn flag on a sold plot must
      // never show Enter Mine / List for Sale / Sell to System.
      actions = '<button class="cfg-pc-enter" style="width:100%;margin-bottom:8px;"'
        + ' onclick="window.cfgGame._enterMine3D(\'' + pidSafe + '\')">&#x26CF;&#xFE0F; Enter Mine (3D)</button>';
      // Only show "List for Sale" when the plot is NOT already listed
      if (!isListed) {
        actions += '<button class="cfg-btn" style="width:100%;margin-bottom:8px;"'
          + ' onclick="window.cfgGame._openListForm(\'' + pidSafe + '\')">&#x1F3F7;&#xFE0F; List for Sale</button>';
        // Sell to System option — costs ARAYA Energy (⚡), preserves mine state
        actions += '<button id="cfg-system-buyback-btn-' + pidSafe + '" class="cfg-btn" style="width:100%;margin-bottom:8px;background:rgba(100,60,180,0.3);border-color:rgba(140,80,255,0.7);color:#c0a0ff;"'
          + ' onclick="window.cfgGame._systemBuybackPlot(\'' + pidSafe + '\')">'
          + '&#x1F3E6; Quick-sell to System Reserve…</button>';
      } else {
        actions += '<div style="padding:6px 10px;margin-bottom:8px;background:rgba(180,0,255,0.15);border:1px solid rgba(180,0,255,0.5);border-radius:8px;font-size:12px;color:#c080ff;text-align:center;">'
          + '&#x1F7E3; Listed for ' + fmtGold(price) + ' gold &mdash; '
          + '<button class="cfg-btn" style="font-size:11px;padding:3px 10px;display:inline-block;margin-left:4px;" onclick="window.cfgGame._unlistPlot(\'' + pidSafe + '\')">Unlist</button>'
          + '</div>';
      }
    } else if (isListed) {
      var isSystemListing = plot && (plot.owner === _SYSTEM_USER_ID || (plot.ownerName || '') === 'System Reserve');
      actions = hasPrice
        ? ('<button id="cfg-buy-plot-btn" class="cfg-btn green" style="width:100%;padding:12px;"'
          + ' onclick="window.cfgGame._buyPlot(\'' + pidSafe + '\',' + price + ')">'
          + (isSystemListing ? '&#x1F3E6; Buy from System Reserve — ' : '&#x1F4B0; Buy for ')
          + fmtGold(price) + ' gold</button>')
        : ('<button class="cfg-btn" style="width:100%;padding:12px;" disabled>'
          + '&#x23F3; Loading sale price…</button>');
      actions += (isSystemListing
        ? '<div style="margin-top:6px;padding:5px 8px;background:rgba(100,60,180,0.15);border:1px solid rgba(140,80,255,0.4);border-radius:7px;font-size:11px;color:#b090e0;text-align:center;">'
          + '&#x1F3DB;&#xFE0F; System Reserve listing — all mine upgrades &amp; history preserved</div>'
        : '');
    } else {
      actions = '';
    }



    // Water line info for land plots
    var waterLineHtml = '';
    if (!onRiver) {
      var pidStr = String(pid);
      var wl = state.waterLines && state.waterLines.find(function(l) { return l.plotId === pidStr; });
      if (wl) {
        waterLineHtml = '<div class="cfg-stat-row" style="color:#32cd32;">'
          + '<span>&#x1F4A7; Water Line</span>'
          + '<span style="font-size:10px;">' + wl.distKm + 'km from ' + (wl.riverName || 'river') + ' — dredge enabled</span>'
          + '</div>';
      } else if (isOwn) {
        waterLineHtml = '<div class="cfg-stat-row" style="color:#888;">'
          + '<span>&#x1F6B1; Water Line</span>'
          + '<span style="font-size:10px;">None — <span data-wlq="' + escapeHtml(String(pid)) + '">checking…</span></span>'
          + '</div>';
      }
    }

    // Make an offer on someone else's plot (escrowed, fair-value protected — tm-market.js)
    if (!isOwn && plot && plot.owner && plot.owner !== _SYSTEM_USER_ID && plotState !== 'abandoned' && plotState !== 'unclaimed' && window.TMMarket) {
      actions += '<button class="cfg-btn" style="width:100%;margin-top:8px;background:rgba(60,140,255,0.15);border-color:rgba(90,160,255,0.6);color:#9cc8ff;"'
        + ' onclick="window.TMMarket.offer(\'' + pidSafe + '\')">&#x1F4E9; Make an offer to the owner</button>';
    }
    if (isOwn && window.TMDevelop) {
      actions += '<button class="cfg-btn" style="width:100%;margin-top:8px;border-color:rgba(0,200,100,.5);color:#9effc2;" onclick="window.TMDevelop.fuel(\'' + pidSafe + '\')">&#x26FD; Fuel &amp; running costs for this plot</button>';
      actions += '<button class="cfg-btn" style="width:100%;margin-top:6px;border-color:rgba(156,200,255,.45);color:#cfe3ff;" onclick="window.TMDevelop.supplies(\'' + pidSafe + '\')">&#x1F9F1; Materials &amp; supplies for this plot</button>';
    }
    // Plot company (tm-invest.js): share price, capital boost, who works it, how output is split, buy/sell shares
    if (plot && plot.owner && plotState !== 'abandoned' && plotState !== 'unclaimed' && window.TMInvest) {
      actions += '<div id="cfg-inv-co-' + pidSafe + '"></div>';
      setTimeout(function () { window.TMInvest.card(pidSafe, 'cfg-inv-co-' + pidSafe, { listed: isListed && !isOwn }); }, 0);
    }

    panel.dataset.plotId = String(pid || '');
    var _rp = state._returnProfile && (!state._returnProfile.pid || String(state._returnProfile.pid) === String(pid)) ? state._returnProfile : null;
    if (!_rp) state._returnProfile = null;   // a plot opened from the map has no list to go back to
    panel.innerHTML = '<div class="cfg-panel-header">'
      + (_rp ? '<button class="cfg-btn" title="Back" aria-label="Back" style="padding:4px 10px;margin-right:6px;font-weight:800;font-size:15px;flex:none" onclick="window.cfgGame._backToProfile()">&#x2B05;</button>' : '')
      + '<span class="cfg-panel-title">&#x1F4CD; Plot Info '
      + '<span class="cfg-plot-state-badge state-' + plotDisplayState + '">' + (isOwn ? 'owned' : (isListed ? 'for_sale' : plotState)) + '</span>'
      + (onRiver
        ? ' <span style="background:rgba(0,200,255,0.25);border:1px solid rgba(0,200,255,0.7);border-radius:8px;font-size:11px;padding:2px 7px;color:#00e0ff;">&#x1F30A; River</span>'
        : ' <span id="cfg-pi-terrain" style="background:rgba(139,195,74,0.15);border:1px solid rgba(139,195,74,0.5);border-radius:8px;font-size:11px;padding:2px 7px;color:#c5e08a;">&#x26F0;&#xFE0F; Land</span>')
      + '</span>'
      + '<button class="cfg-close-btn" title="' + (_rp ? 'Back' : 'Close') + '" onclick="window.cfgGame.' + (_rp ? '_backToProfile' : '_hidePanel') + '()">&#x2715;</button>'
      + '</div><div class="cfg-panel-body">'
      + (state._returnProfile ? '<button class="cfg-btn" style="width:100%;margin:0 0 8px;padding:8px;font-weight:800;border-color:rgba(156,200,255,.5);color:#cfe3ff;" onclick="window.cfgGame._backToProfile()">&#x2B05;&#xFE0F; Back to ' + (state._returnProfile.label ? escapeHtml(state._returnProfile.label) : state._returnProfile.panel ? 'the investing list' : escapeHtml(state._returnProfile.name || 'the player') + '\'s plots') + '</button>' : '')
      + (function () { var sc = isOwn ? _secretForPlot(pid) : null; return sc ? '<div style="margin:0 0 8px;padding:7px 10px;border-radius:10px;border:1px solid ' + sc.color + ';background:rgba(255,80,40,.08);font-size:12px;cursor:pointer" onclick="window.cfgGame._secretJournal()">🕵️ <b style="color:' + sc.color + '">Secret site: ' + escapeHtml(sc.name) + '</b><br><span style="color:#bbb">This land may turn up ' + sc.artifacts.map(function (x) { return x.icon; }).join(' ') + ' artifacts (' + sc.dailyChancePct + '% a day). Tap for your Secret Journal.</span></div>' : ''; })()
      // 🛰️ God's Eye View of this exact plot (real imagery + terrain, gold energy boundary)
      + '<button class="cfg-btn tm-gev-link" style="width:100%;margin:0 0 8px;padding:10px;border-color:rgba(255,216,107,.7);color:#ffe9a8;background:linear-gradient(90deg,rgba(40,30,8,.9),rgba(8,20,40,.9));font-weight:800;letter-spacing:.5px" onclick="window.tmOpenGodsEye(\'' + pidSafe + '\')">🛰️ God\'s Eye View — see this land for real</button>'
      // the same Enter Mine button as the bottom of the panel, up top so owners don't have to scroll past all the details
      + ((isOwn && _ownedPlotIdSet()[String(pid)])
        ? '<button class="cfg-pc-enter cfg-pi-enter-top" style="width:100%;margin:0 0 10px;" onclick="window.cfgGame._enterMine3D(\'' + pidSafe + '\')">&#x26CF;&#xFE0F; Enter Mine (3D)</button>'
        : '')
      + '<div class="cfg-stat-row"><span>Plot ID</span><span style="font-size:11px;">' + String(pidSafe).slice(-16) + '</span></div>'
      + '<div class="cfg-stat-row"><span>Region</span><span>' + region + '</span></div>'
      + '<div id="cfg-pi-geo" style="margin:6px 0;font-size:11px;color:#888">&#x26CF;&#xFE0F; Checking the real geology here…</div>'
      + '<div class="cfg-stat-row"><span>Mineral Score</span><span>' + score + '/100'
      + (onRiver ? ' <span style="color:#00e0ff;font-size:10px;">(+River bonus)</span>' : ' <span style="color:#8bc34a;font-size:10px;">(hardrock)</span>') + '</span></div>'
      + '<div class="cfg-stat-row"><span>Likely Minerals</span><span style="font-size:11px;">' + getMineralHint(plotRegion(plot), safeNum(score), onRiver ? true : false) + '</span></div>'
      + '<div class="cfg-stat-row"><span>Terrain</span><span>' + (onRiver ? '&#x1F30A; River — pan &amp; 3D mine' : '&#x26F0;&#xFE0F; Land — 3D mine access') + '</span></div>'
      + '<div class="cfg-stat-row"><span>State</span><span>' + (isOwn ? 'owned (yours)' : (isListed ? 'for_sale' : plotState)) + '</span></div>'
      + (function () {
          var upgTierNames = ['', 'Basic', 'Improved', 'Advanced', 'Premium'];
          var upgLabel     = upgTierNames[Math.min(4, plot.upgradeTier || 1)] || 'Basic';
          var goldMined    = safeNum(plot.goldMined);
          var mineCount    = safeNum(plot.mineCount);
          var plotValue    = (plotState !== 'unclaimed') ? computePlotValue(plot) : null;
          var investorBreakdownHtml = '';
          if (false) {   // shareholders are listed in the plot company card (tm-invest.js)
            var rows = Object.entries(investors).map(function (kv) {
              var uid = kv[0]; var amt = kv[1];
              var pct = parseFloat((amt / Math.max(investTotal, 1) * 100).toFixed(1));
              return '<div style="display:flex;justify-content:space-between;padding:2px 0;">'
                + '<span style="color:#aaa;font-size:11px;">' + uid.slice(-8) + '</span>'
                + '<span style="color:#bf9;font-size:11px;">' + fmtGold(amt) + ' (' + pct + '%)</span>'
                + '</div>';
            }).join('');
            investorBreakdownHtml = '<div style="margin-top:4px;padding:6px 8px;background:rgba(0,255,150,0.05);border:1px solid rgba(0,255,150,0.12);border-radius:6px;font-size:11px;">'
              + '<div style="color:#bf9;font-weight:700;margin-bottom:4px;">&#x1F465; Investors (' + investorCount + ')</div>'
              + rows + '</div>';
          }
          // Development stage (spec §2): stats live with the PLOT for its entire
          // lifecycle — shown for any claimed plot, not just the current owner's.
          var _devSave  = (plotState !== 'unclaimed') ? _plotMineSave(plot) : null;
          var _devStage = _plotDevStage(_devSave);
          var _devHtml  = '';
          if (plotState !== 'unclaimed') {
            var _stageInfo = {
              none:    { label: '⛏️ Sand Pit (Stage 1/3)',            color: '#c9a35a', note: 'exhaust to unlock the rock mine' },
              sand:    { label: '⛰️ Rock Mine (Stage 2/3) ×1.5 value', color: '#9ab0c9', note: 'exhaust to unseal the Crystal Cavern' },
              rock:    { label: '💎 Crystal Cavern (Stage 3/3) ×2.5 value', color: '#c99ae0', note: 'members — exhaust to fully develop' },
              crystal: { label: '🏆 FULLY DEVELOPED ×4 value',         color: '#ffd700', note: 'max value — pure idle-income asset' }
            }[_devStage];
            _devHtml = '<div class="cfg-stat-row"><span>Development</span><span style="color:' + _stageInfo.color + ';font-weight:700;">' + _stageInfo.label + '</span></div>'
              + '<div style="font-size:10px;color:#8a97a8;text-align:right;margin-top:-2px;">' + _stageInfo.note + '</div>'
              + (_devSave && safeNum(_devSave.workers) > 0 ? '<div class="cfg-stat-row"><span>👷 NPC Workers</span><span>' + _devSave.workers + ' mining while you\'re away</span></div>' : '');
          }
          return _devHtml
            + '<div class="cfg-stat-row"><span>Upgrade Tier</span><span>' + upgLabel + '</span></div>'
            + (goldMined > 0 ? '<div class="cfg-stat-row"><span>Gold Mined</span><span>' + fmtGold(goldMined) + ' (' + mineCount + ' sessions)</span></div>' : '')
            + (investTotal > 0 ? '<div class="cfg-stat-row"><span>Investors\' capital</span><span style="color:#bf9;">' + fmtGold(investTotal) + ' gold &middot; boost &times;' + investMult + '</span></div>' : '')
            + (function () {
                if (!plotValue) return '';
                var _paid = _plotPricePaid(plot);
                var _rows = '';
                if (_paid != null && isOwn) {
                  var _pct = _paid > 0 ? ((plotValue - _paid) / _paid * 100) : (plotValue > 0 ? 100 : 0);
                  var _pctCol = _pct >= 0 ? '#7cff6b' : '#ff5f6d';
                  var _pctTxt = (_pct >= 0 ? '+' : '') + _pct.toFixed(1) + '%';
                  _rows += '<div class="cfg-stat-row"><span>&#x1F4B5; Purchased for</span><span>' + fmtGold(_paid) + ' gold</span></div>';
                  _rows += '<div class="cfg-stat-row"><span style="color:#ffd700;">&#x1F4B9; Plot Value</span><span style="color:#ffd700;font-weight:700;">' + fmtGold(plotValue) + ' gold <span style="color:' + _pctCol + ';font-size:11px;">(' + _pctTxt + ')</span></span></div>';
                } else {
                  _rows += '<div class="cfg-stat-row"><span style="color:#ffd700;">&#x1F4B9; Plot Value</span><span style="color:#ffd700;font-weight:700;">' + fmtGold(plotValue) + ' gold</span></div>';
                }
                return _rows;
              })()
            + (investorBreakdownHtml ? '<div style="margin-top:8px;">' + investorBreakdownHtml + '</div>' : '');
        })()
      + (owner ? '<div class="cfg-stat-row"><span>Owner</span><span>' + owner + '</span></div>' : '')
      + (hasPrice ? '<div class="cfg-stat-row"><span>List Price</span><span>' + fmtGold(price) + ' &#x1F4B0;</span></div>' : '')
      + (onRiver ? '<div class="cfg-stat-row" style="color:#00e0ff;"><span>&#x1FAA3; Pannable</span><span>Yes — 2&times; yield bonus active</span></div>' : '')
      + townDevHtml
      + waterLineHtml
      + (plotState !== 'unclaimed' ? '<div id="cfg-plot-value-' + pidSafe + '" class="tm-pv"><div class="tm-pv-loading">Valuing plot…</div></div>' : '')
      + '<div id="cfg-plot-ledger-' + pidSafe + '"></div>'
      + '<div style="margin-top:14px;">' + actions + '</div>'
      + '</div>';

    requestAnimationFrame(function () { panel.classList.add('open'); });
    // Lifetime provenance — loads async so the panel opens instantly
    try { _loadPlotHistory(pid); } catch (_) {}
    try { _loadQuickSellQuote(pid); } catch (_) {}
    if (plotState !== 'unclaimed') { try { _loadPlotValuation(pid, isOwn); } catch (_) {} }
    // Listed plot without a price yet (e.g. just relisted) — fetch it from the market.
    if (pid && plotState === 'for_sale' && !(price > 0)) {
      apiGet('/market').then(function (data) {
        if (!data || !Array.isArray(data.listings)) return;
        var listing = data.listings.find(function (item) { return String(item && item.plotId) === String(pid); });
        if (!listing || !(safeNum(listing.price) > 0)) return;
        if (state.plots[pid]) Object.assign(state.plots[pid], { price: safeNum(listing.price), sellerId: listing.seller, systemListing: !!listing.systemListing });
        if (panel.dataset.plotId === String(pid)) showPlotInfo(Object.assign({}, plot, state.plots[pid] || {}, { price: safeNum(listing.price) }));
      }).catch(function () { /* best-effort refresh for relisted plots */ });
    }

  }

  /* ── Plot value & development (Monopoly-style) ─────────────────────────── */
  function _loadPlotValuation(pid, isOwn) {
    var box = el('cfg-plot-value-' + sanitizeId(pid)); if (!box) return;
    var uid = state.player && state.player.userId;
    apiGet('/plot/' + encodeURIComponent(pid) + '/valuation' + (uid ? '?userId=' + encodeURIComponent(uid) : '')).then(function (d) {
      box = el('cfg-plot-value-' + sanitizeId(pid)); if (!box || !d || !d.ok) return;
      var v = d.valuation, r = v.reserve || {};
      var parts = [['🏞️ The land itself', v.land, '#c8a46e'], ['🏗️ Map buildings (Develop)', v.development, '#ffd86b'], ['⛺ 3D camp buildings', v.camp, '#9cc8ff'], ['⏳ What a new owner could earn (90 days)', v.income, '#7cff9b'], ['💎 Ore still in the ground', v.minerals, '#c79bff'], ['📜 Mining history', v.production, '#aaa']];
      var tot = Math.max(1, v.total);
      var bar = '<div class="tm-pv-bar">' + parts.map(function (p) { return p[1] > 0 ? '<span style="width:' + (p[1] / tot * 100).toFixed(1) + '%;background:' + p[2] + '" title="' + p[0] + '"></span>' : ''; }).join('') + '</div>';
      var rows = parts.map(function (p) { return '<div class="tm-pv-row"><span><i style="background:' + p[2] + '"></i>' + p[0] + '</span><b>' + fmtGold(p[1]) + '</b></div>'; }).join('');
      var pct = r.pitPct != null ? r.pitPct : 100, rc = pct > 50 ? '#7cff9b' : pct > 20 ? '#ffd86b' : '#ff8080';
      var reserve = '<div class="tm-pv-res">' + (r.depositLabel ? '<div class="tm-pv-row"><span title="How rich this plot\'s ground is compared to an average plot">🪨 How rich the ground is</span><b style="color:' + (r.deposit >= 1.4 ? '#7cff9b' : r.deposit >= 0.75 ? '#ffd86b' : '#ff9a7a') + '">' + escapeHtml(r.depositLabel) + ' (×' + r.deposit + ')</b></div>' : '') + '<div class="tm-pv-row"><span title="The ground that auto-mining on the map digs. Your 3D camp has its own mines, listed below.">⛏️ Map auto-mining ground left</span><b style="color:' + rc + '">' + pct + '%</b></div>'
        + '<div class="tm-pv-meter"><span style="width:' + pct + '%;background:' + rc + '"></span></div>'
        + '<div class="tm-pv-note">' + (r.exhausted ? 'Worked out — idle mining has stopped. Processing upgrades recover more from what is left.'
            : '≈ ' + fmtGold(r.daysOfIdleLeft) + ' days of idle mining left. Yields taper as the claim is worked out.')
        + '</div>' + (function () { var c = r.camp3d; if (!c) return '<div class="tm-pv-note">⛺ 3D camp mines: enter the 3D mine once to see how much ore is left in its sand pit, rock mine and crystal mine.</div>';
            var mem = isMemberActive(state.membership || (state.player && state.player.membership)), row = function (ic, nm, left, init, note) { if (left == null) return ''; var p = init ? Math.max(0, Math.min(100, Math.round(left / init * 100))) : (left ? 100 : 0);
              return '<div class="tm-pv-row"><span>' + ic + ' ' + nm + '</span><b style="color:' + (left > 0 ? '#ffd86b' : '#ff8080') + '">' + fmtGold(left) + (init ? ' / ' + fmtGold(init) : '') + ' left</b></div><div class="tm-pv-meter"><span style="width:' + p + '%;background:' + (left > 0 ? '#9cc8ff' : '#ff8080') + '"></span></div>' + (note ? '<div class="tm-pv-note">' + note + '</div>' : ''); };
            return '<div style="margin-top:6px;font-weight:700;color:#9cc8ff">⛺ 3D camp mines <span style="font-weight:400;color:#889;font-size:11px">(separate from the surface pit — your workers dig these)</span></div>'
              + row('⛏️', 'Sand pit', c.sand, c.sandInit) + row('⛰️', 'Rock mine', c.rock, c.rockInit, c.rockOpen ? '' : 'Opens when the sand pit is mined out.')
              + row('💎', 'Crystal mine', c.gem, c.gemInit, !mem ? '⭐ Mineable as a member only.' : (c.gem || 0) <= 0 ? 'Mined out.' : (c.rock || 0) > 0 ? 'Opens when the rock mine is mined out.' : 'Open — your crew is mining it now.')
              + ((c.sand || 0) <= 0 && (c.rock || 0) <= 0 && (!mem || (c.gem || 0) <= 0) ? '<div class="tm-pv-note">Every mine your crew can work is mined out, so they run the 🛠️ drills, which keep a steady base income.</div>' : '') + '<div class="tm-pv-note">As of ' + escapeHtml(new Date(c.at).toLocaleString()) + '.</div>'; })() + '</div>';
      var earn = v.earnPerDay != null ? '<div class="tm-pv-res"><div class="tm-pv-row"><span>📈 Earns idle</span><b style="color:#7cff9b">~' + fmtGold(v.earnPerDay) + ' 💰/day</b></div>'
        + '<div class="tm-pv-row"><span>🗓️ Estimated per month</span><b style="color:#ffd86b">~' + fmtGold(v.earnPerDay * 30) + ' 💰</b></div>'
        + '<div class="tm-pv-note">' + (v.paybackDays ? 'Earns its full value back in about <b>' + fmtGold(v.paybackDays) + ' days</b> of idle mining (auto-mining gold + the 3D camp\'s measured idle Energy, in gold).' : 'Not earning yet — switch on auto-mining or put workers in the 3D camp.')
        + (v.earningsCapped ? ' Value is limited to ~4 months of what it actually earns — raise its earnings to raise its value.' : '') + '</div></div>' : '';
      var y = d.yours;
      if (y) {
        var whyTxt = { worked_out: 'This claim is worked out, so idle mining has stopped.',
          fuel_exceeds: 'With your current tool, fuel and building upkeep cost more than this plot mines, so it isn\'t auto-mined. A better tool or richer ground fixes it.',
          switched_off: 'You switched auto-mining off on this plot. Members mine every plot they own: turn it back on in the Mine tab.',
          not_auto_mining: 'Auto-mining is off on this plot. Turn it on in the Mine tab (members mine every plot automatically).',
          paused_fuel: 'Auto-mining is paused: your fuel tank is empty. Add fuel or switch on Auto-refuel.',
          paused_fuel_partial: 'Your fuel tank is empty. Only plots with investors are running on company capital.',
          paused_tool: 'Auto-mining is paused: your tool needs a repair.',
          paused_checkin: 'Auto-mining is paused: check in to restart your idle clock.',
          gold_cap: 'Your gold storage is full (' + fmtGold(y.goldCap) + '), so nothing more is mined until you spend or store some.' }[y.why] || '';
        earn = '<div class="tm-pv-res"><div class="tm-pv-row"><span>💰 What this plot earns you per day</span><b style="color:' + (y.totalPerDay > 0 ? '#7cff9b' : '#ff9a7a') + '">~' + fmtGold(y.totalPerDay) + ' 💰/day</b></div>'
          + '<div class="tm-pv-row"><span>🗺️ Auto-mining on the map</span><b>' + fmtGold(y.running ? y.netPerDay : 0) + ' 💰</b></div><div class="tm-pv-note"><b style="color:#4ade80">+' + fmtGold(y.grossPerDay) + '</b> gold mined <b style="color:#f87171">−' + fmtGold(y.fuelPerDay) + '</b> fuel & upkeep' + (y.member ? ' (with your tool and member boost)' : ' (with your tool)') + '</div>'
          + (y.campTmPerDay > 0 ? '<div class="tm-pv-row"><span>⛺ 3D camp workers</span><b>⚡' + fmtGold(y.campTmPerDay) + ' Energy</b></div><div class="tm-pv-note">' + (y.campTmPerMin || 0) + ' Energy a minute · worth ≈' + fmtGold(y.campGoldPerDay) + ' gold if converted</div>'
            + (y.campTmRawPerDay > y.campTmPerDay + 0.5 ? '<div class="tm-pv-note">This camp produces ~' + fmtGold(y.campTmRawPerDay) + ' Energy a day. You get one daily payout share (⚡' + fmtGold(y.dailyTmCap) + ') for all your camps together; this camp makes ' + (y.campSlicePct != null ? y.campSlicePct : 100) + '% of what they all produce, so it is paid that part of your share. The rest is banked. See the math in Energy Wallet → Energy Ledger.</div>' : '') : '')
          + '<div class="tm-pv-row"><span>🗓️ Per month</span><b style="color:#ffd86b">~' + fmtGold(y.totalPerDay * 30) + ' 💰</b></div>'
          + '<div class="tm-pv-note">' + (whyTxt ? '⚠️ ' + whyTxt + (y.potentialPerDay > 0 && !y.running ? ' Running, it would make ~' + fmtGold(y.potentialPerDay) + ' 💰/day.' : '') : (y.running ? '✅ Auto-mining now' + (y.member ? ' (members mine every plot they own).' : '.') : ''))
          + ' Plot value is based on what a new owner with a starter tool would earn (~' + fmtGold(v.earnPerDay) + ' 💰/day), not on your own gear.' + (y.campTmPerDay <= 0 ? ' 3D camp earnings show here after the camp\'s idle Energy is collected.' : '') + '</div></div>';
      }
      var html = '<div class="cfg-section-label" style="margin-top:12px;">📊 Plot Value <span style="float:right;color:#ffd86b;">' + fmtGold(v.total) + ' 💰</span></div><div class="tm-pv-note" style="margin:-2px 0 6px">What this plot would be worth to a buyer, and what it\'s made of:</div>' + bar + rows + earn + reserve;
      var devId = 'cfg-dev-' + sanitizeId(pid);
      html += '<div id="' + devId + '"></div>';
      if (window.TMDevelop) setTimeout(function () { window.TMDevelop.develop(pid, devId); }, 0);
      box.innerHTML = html;
    }).catch(function () { box.innerHTML = ''; });
  }
  function improvePlot(pid, improvementId) {
    if (!state.player) { showLoginModal(); return; }
    if (!confirm('Build this improvement on plot ' + pid + '? It is permanent and stays with the plot if you sell it.')) return;
    apiPost('/plot/improve', { userId: state.player.userId, plotId: pid, improvementId: improvementId }).then(function (d) {
      if (d.gold != null) state.player.gold = safeNum(d.gold);
      if (d.tm != null) state.player.arayaEnergyBalance = safeNum(d.tm);
      updateHUD(); saveSession(state.player);
      showToast(d.message || 'Built!', 'success', 6000);
      if (state.plots[pid]) { state.plots[pid].improvements = state.plots[pid].improvements || {}; state.plots[pid].improvements[improvementId] = { at: new Date().toISOString() }; }
      _loadPlotValuation(pid, true);
    }).catch(function (e) { showToast(e.message || 'Could not build', 'error'); });
  }

  function claimPlot(plotId, lat, lng) {
    if (!state.player) { showLoginModal(); return; }
    var goldBtn = el('cfg-claim-gold-btn');
    if (goldBtn) { goldBtn.disabled = true; goldBtn.setAttribute('aria-busy', 'true'); }
    var coordStr = (lat != null && lng != null)
      ? ' (' + parseFloat(lat).toFixed(4) + ', ' + parseFloat(lng).toFixed(4) + ')'
      : '';
    showToast('\u23F3 Claiming plot' + coordStr + '\u2026', 'info', 15000);
    return apiPost('/claim', {
      userId      : state.player.userId,
      plotId      : plotId,
      lat         : lat,
      lng         : lng,
      displayName : state.player.displayName,
    }).then(function (data) {
      var plot = (data && data.plot) || {};
      if (!state.player.myPlots) state.player.myPlots = [];
      state.player.myPlots.push({
        plotId       : plotId,
        region       : plot.region || plotRegion({ plotId: plotId, lat: plot.lat, lng: plot.lng }),
        mineralScore : plot.mineralScore || computeClientScore(lat, lng),
        state        : 'claimed',
        owner        : state.player.userId,
        xpPool       : safeNum(plot.xpPool),
        pricePaid    : 0,   // free daily claim — resells for ~nothing until developed (anti-mint)
      });
      if (state.plots[plotId]) state.plots[plotId].pricePaid = 0;
      _logPlotEvent(plotId, 'claim', 0, { source: 'free-daily-claim' });
      state.player.plotCount = (state.player.plotCount || 0) + 1;
      // Apply XP gain from claim response immediately so the HUD refreshes now
      if (data.xp) applyXPResult(data.xp, plotId);
      updateHUD();
      saveSession(state.player);

      // Render the newly claimed plot as a green rect on the map if not already drawn
      if (!state.plots[plotId] || !state.plots[plotId]._rect) {
        renderPlotCell(plotId, {
          plotId       : plotId,
          state        : 'claimed',
          owner        : state.player.userId,
          lat          : lat,
          lng          : lng,
          mineralScore : plot.mineralScore || computeClientScore(lat, lng),
          region       : plot.region || plotRegion({ plotId: plotId, lat: plot.lat, lng: plot.lng }),
        });
      }
      updatePlotColor(plotId, 'owned');  // vivid green for own plot
      // Invalidate cached tile so next map move reflects the new claim
      state._worldPlotsCache = {};

      showToast('\u2705 Plot claimed! +' + ((data.xp && data.xp.earned) || 0) + ' XP. Start mining in the Mine tab.', 'success');
      sbSaveState();
      hideAllPanels();
      syncPlayer();
    }).catch(function (e) {
      // Re-enable the buy button on failure
      if (goldBtn) { goldBtn.disabled = false; goldBtn.setAttribute('aria-busy', 'false'); }
      var msg = e.message || 'Claim failed';
      showToast(msg, 'error');
    });
  }

  /**
   * Show a prompt offering the player the chance to buy the plot with gold
   * when their daily free claim has already been used.
   * Fetches the real server-computed gold cost to ensure the displayed price
   * matches what the backend will actually charge.
   */
  function _offerGoldClaim(plotId, lat, lng, originalMsg) {
    apiGet('/plot-cost?lat=' + lat + '&lng=' + lng + (state.player ? '&userId=' + encodeURIComponent(state.player.userId) : '')).then(function (data) {
      var cost      = (data && data.ok) ? data.goldCost : 200;
      var pType     = (data && data.ok) ? data.plotType : 'free';
      var playerGold = (state.player && state.player.gold) || 0;
      var canAfford  = playerGold >= cost;

      var msg = 'Your free daily plot claim is used up.\n'
        + 'Buy this ' + pType + ' plot for ' + fmtGold(cost) + ' \uD83D\uDCB0 gold?'
        + (canAfford ? '' : '\n(You have ' + fmtGold(playerGold) + ' \u2014 need ' + fmtGold(cost) + ')');

      if (!canAfford) {
        showToast(msg, 'error', 5000);
        return;
      }
      if (confirm(msg)) {
        claimWithGold(plotId, lat, lng);
      }
    }).catch(function () {
      // If fetch fails fall back to a generic message so the player can still proceed
      if (confirm('Your free daily plot claim is used up.\nBuy this plot with gold?')) {
        claimWithGold(plotId, lat, lng);
      }
    });
  }

  function claimWithGold(plotId, lat, lng) {
    if (!state.player) { showLoginModal(); return; }
    var btn = el('cfg-claim-gold-btn');
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.innerHTML = '<span class="cfg-spinner"></span> Buying…'; }
    showToast('\u23F3 Processing gold purchase\u2026', 'info', 15000);
    return apiPost('/claim-with-gold', {
      userId      : state.player.userId,
      plotId      : plotId,
      lat         : lat,
      lng         : lng,
      displayName : state.player.displayName,
    }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      var plot = (data && data.plot) || {};
      if (!state.player.myPlots) state.player.myPlots = [];
      state.player.myPlots.push({
        plotId       : plotId,
        region       : plot.region || plotRegion({ plotId: plotId, lat: plot.lat, lng: plot.lng }),
        mineralScore : plot.mineralScore || computeClientScore(lat, lng),
        state        : 'claimed',
        owner        : state.player.userId,
        xpPool       : safeNum(plot.xpPool),
        pricePaid    : safeNum(data.goldCost),   // anti-mint: sale value grounds in what was paid
      });
      if (state.plots[plotId]) state.plots[plotId].pricePaid = safeNum(data.goldCost);
      _logPlotEvent(plotId, 'buy', safeNum(data.goldCost), { source: 'claim-with-gold' });
      state.player.plotCount = (state.player.plotCount || 0) + 1;
      // Apply XP gain from claim response immediately so the HUD refreshes now
      if (data.xp) applyXPResult(data.xp, plotId);
      saveSession(state.player);
      updateHUD();

      if (!state.plots[plotId] || !state.plots[plotId]._rect) {
        renderPlotCell(plotId, {
          plotId       : plotId,
          state        : 'claimed',
          owner        : state.player.userId,
          lat          : lat,
          lng          : lng,
          mineralScore : plot.mineralScore || computeClientScore(lat, lng),
          region       : plot.region || plotRegion({ plotId: plotId, lat: plot.lat, lng: plot.lng }),
        });
      }
      updatePlotColor(plotId, 'owned');
      // Invalidate cached tile so next map move reflects the new claim
      state._worldPlotsCache = {};

      showToast('\u2705 Plot purchased for ' + fmtGold(data.goldCost) + ' gold! +' + ((data.xp && data.xp.earned) || 0) + ' XP. Tap it to Enter Mine (3D).', 'success');
      _dedupeMyPlots();
      sbSaveState();   // mirror ownership to Supabase right away (survives reloads / new devices)
      hideAllPanels();
      syncPlayer();
    }).catch(function (e) {
      if (btn) { btn.disabled = false; btn.setAttribute('aria-busy', 'false'); btn.innerHTML = '&#x1F4B0; Buy with Gold'; }
      showToast(e.message || 'Purchase failed', 'error');
    });
  }

  function investPlot(plotId) {
    if (!state.player) return;
    var amtEl    = el('cfg-invest-amount');
    var allocEl  = el('cfg-invest-allocation');
    var amt      = amtEl ? parseInt(amtEl.value, 10) : 0;
    var alloc    = allocEl ? allocEl.value : 'yield_boost';
    if (!amt || amt < 100) { showToast('Minimum investment is 100 gold.', 'error'); return; }
    return apiPost('/invest', { userId: state.player.userId, plotId: plotId, goldAmount: amt, allocation: alloc }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      if (data.arayaEnergyBalance != null) state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
      updateHUD();
      saveSession(state.player);
      var pct      = data.yourSharePercent || 0;
      var lockDate = data.lockedUntil ? new Date(data.lockedUntil).toLocaleDateString() : '7 days';
      showToast('Invested ' + fmtGold(amt) + ' gold! Share: ' + pct + '%. Locked until ' + lockDate + '.', 'success');
      // (2026-10-16) stay on the plot — it re-draws with your new share straight away (see _afterAction)
      _investIds[String(plotId)] = true; _renderInvestMarkers(); _loadInvestMarkers(true);
      syncPlayer();
    }).catch(function (e) { showToast(e.message || 'Investment failed', 'error'); });
  }

  function openListForm(plotId) {
    hideAllPanels();
    showPanel('market');
    setTimeout(function () {
      var sel = el('cfg-list-plot-select');
      if (sel) {
        sel.value = plotId;
        onListPlotSelectChange(); // populate price hint
      }
    }, 420);
  }

  /* =========================================================================
   *  MEMBERSHIP
   * ========================================================================= */
  function checkOKKMembership() {
    if (!state.player) { showLoginModal(); return; }
    if (!state.wallet) {
      showToast('Connect your Solana wallet first to check Energy balance.', 'error');
      return;
    }
    showToast('Checking Energy wallet balance...', 'info');
    apiPost('/membership/check-araya-energy', {
      userId:        state.player.userId,
      walletAddress: state.wallet,
    }).then(function (data) {
      if (data.qualifies) {
        if (state.player.membership) {
          state.player.membership.active = true;
          state.player.membership.type   = 'okk';
          state.player.membership.okkGranted = true;
        }
        state.membership = state.player.membership;
        saveSession(state.player);
        showToast('\uD83D\uDC51 ARAYA Energy (⚡) membership activated! You hold $' + (data.arayaEnergyValueUSD || 0).toFixed(2) + ' in Energy \u2014 full map unlocked!', 'success');
        renderProfilePanel();
      } else {
        var needed = (MEMBERSHIP_OKK_THRESHOLD - (data.arayaEnergyValueUSD || 0)).toFixed(2);
        showToast('Energy wallet holds $' + (data.arayaEnergyValueUSD || 0).toFixed(2) + ' (need $' + MEMBERSHIP_OKK_THRESHOLD + '). You need $' + needed + ' more in ARAYA Energy (⚡) to qualify.', 'error');
      }
    }).catch(function (e) {
      showToast(e.message || 'Energy check failed', 'error');
    });
  }

  function fetchMembershipStatus() {
    if (!state.player) return;
    apiGet('/membership/status?userId=' + state.player.userId).then(function (data) {
      if (data.ok && data.membership) {
        state.membership = data.membership;
        if (state.player) {
          state.player.membership = data.membership;
          saveSession(state.player);
        }
        // Re-render profile panel if it is currently visible so the badge updates
        var profilePanel = el('cfg-profile-panel');
        if (profilePanel && profilePanel.style.display !== 'none') {
          renderProfilePanel();
        }
      }
    }).catch(function () {});
  }

  /* =========================================================================
   *  GOLD PANNING (River Plots)
   * ========================================================================= */
  function panPlot(plotId, lat, lng) {
    if (!state.player) { showLoginModal(); return; }
    // Check client-side cooldown first
    var cd = (state.panCooldowns || {})[String(plotId)];
    if (cd && Date.now() < cd) {
      showToast('This spot is still cooling down! Wait ' + fmtCountdown(cd - Date.now()), 'error');
      return;
    }
    apiPost('/pan', { userId: state.player.userId, plotId: plotId, lat: lat, lng: lng }).then(function (data) {
      state.player.gold       = safeNum(data.goldBalance);
      state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
      applyXPResult(data, plotId);
      updateHUD();
      saveSession(state.player);

      // Store pan cooldown client-side
      if (data.cooldownMs > 0) {
        state.panCooldowns[String(plotId)] = Date.now() + data.cooldownMs;
      }

      // Update plot cooldown in state so colour updates immediately
      if (state.plots[String(plotId)]) {
        state.plots[String(plotId)].panCooldownUntil = data.cooldownUntil;
        var effState = effectivePlotState(state.plots[String(plotId)]);
        state.plots[String(plotId)]._rect && state.plots[String(plotId)]._rect.setStyle(plotColorStyle(effState));
      }

      var mineral = data.primaryMineral || 'gold';
      var usd = data.usdValue ? ' (~$' + data.usdValue.toFixed(3) + ' USD)' : '';
      var ownerMsg = data.ownerShareGold > 0 ? ' · Owner gets ' + fmtGold(data.ownerShareGold) : '';
      var weightStr = data.goldWeightGramsStr ? ' · ' + data.goldWeightGramsStr : '';
      var desc = data.findDescription ? '\n' + data.findDescription : '';
      var narrative = data.toolNarrative ? '\n' + data.toolNarrative : '';
      showMiningResult({
        title: '🪣 Panned!',
        gold: data.goldYield,
        mineral: mineral,
        usd: usd,
        weight: weightStr,
        ownerMsg: ownerMsg,
        findDescription: data.findDescription || '',
        toolNarrative: data.toolNarrative || '',
        okkEarned: safeNum(data.okkEarned),
        xpEarned: safeNum(data.xpEarned),
        storageFull: data.storageFull,
      });

      // ── Rare specimen discovery notification ──────────────────────────────
      if (data.specimenFound) {
        showSpecimenFoundBanner(data.specimenFound);
        syncPlayer(); // refresh inventory
      }
      if (data.roughGemFound && !data.specimenFound) {
        showRoughGemFoundBanner(data.roughGemFound);
      }
      if (data.rareFind) {
        showRareFindBanner(data.rareFind);
      }

      hideAllPanels();
    }).catch(function (e) {
      var msg = e.message || 'Pan failed';
      showToast(msg, 'error');
      if (msg.toLowerCase().indexOf('cooldown') !== -1 || msg.toLowerCase().indexOf('cooling') !== -1) {
        state.panCooldowns[String(plotId)] = Date.now() + 5 * 60 * 1000;
      }
    });
  }

  /**
   * Show a rich mining result card (used by both panPlot and mineFromPanel).
   * Displays weight, find description, tool narrative and USD value.
   */
  function showMiningResult(opts) {
    // Build a compact toast with key details
    var lines = [];
    var goldLine = '+' + fmtGold(opts.gold) + ' ' + (opts.mineral || 'gold');
    if (opts.weight) goldLine += opts.weight;
    if (opts.usd)    goldLine += ' ' + opts.usd;
    if (opts.ownerMsg) goldLine += opts.ownerMsg;
    lines.push(goldLine);
    if (opts.findDescription) lines.push(opts.findDescription);
    if (opts.toolNarrative)   lines.push(opts.toolNarrative);
    if (opts.storageFull)     lines.push('⚠️ Storage full! Upgrade in Profile.');
    var extras = [];
    if (opts.okkEarned > 0) extras.push('+' + opts.okkEarned + ' Energy');
    if (opts.xpEarned  > 0) extras.push('+' + opts.xpEarned  + ' XP');
    if (extras.length)       lines.push(extras.join(' · '));

    // Show as multi-line toast (join with line separator that CSS turns into newline)
    showToast(lines.join('\n'), opts.storageFull ? 'error' : 'success', 6000);
  }



  /** Seconds before the specimen discovery banner auto-dismisses. */
  var SPECIMEN_BANNER_AUTODISMISS_MS = 20000;

  /** URL where players redeem physical finds (geodes, treasure chests). */

  /** Approximate km per degree of latitude/longitude (used for display only). */
  var KM_PER_DEGREE = 111;

  /**
   * Capitalise the first letter of a rarity string (e.g. 'legendary' → 'Legendary').
   * @param {string} rarity
   * @returns {string}
   */
  function rarityLabel(rarity) {
    var r = rarity || 'common';
    return r.charAt(0).toUpperCase() + r.slice(1);
  }

  /**
   * Build an image element for a specimen with emoji fallback.
   * The onerror handler is constructed without inserting unsanitised icon text
   * to avoid potential XSS via a crafted icon value.
   * @param {string} imageUrl - URL to try loading
   * @param {string} icon     - emoji fallback (displayed only via textContent in the fallback div)
   * @returns {string} HTML string
   */
  // A faceted gem is shown as a raytraced render with its real optics (refractive index, dispersion, color),
  // not a photo of rough: tm-gemrender.js traces light through a standard round brilliant of that gem.
  // Real-looking stone / crystal / mineral art (tm-gemart.js) — falls back to the given HTML (usually the emoji)
  function gArt(it, px, fb) { var h = ''; try { if (it && window.tmGemImg) h = window.tmGemImg(it, px); } catch (_) {} return h || fb; }
  function cutGemImgHtml(cg) {
    var url = null; try { if (window.TMGemArt) url = window.TMGemArt.url(cg, 128, { cut: true }); } catch (_) {}
    try { if (!url && window.TMGemRender) url = window.TMGemRender.thumb(null, cg.gemName || cg.specId, 128, 'cut|' + (cg.gemName || cg.specId)); } catch (_) {}
    if (!url) return specimenImgHtml(cg.imageUrl, cg.icon, 'cfg-specmarket-img', cg);
    return '<img class="cfg-specmarket-img tmga" src="' + url + '" alt="' + escapeHtml(cg.gemName || cg.name || 'faceted gem') + '" data-gn="' + escapeHtml(cg.gemName || cg.name || '') + '"' + (cg.specId ? ' data-gs="' + escapeHtml(cg.specId) + '"' : '') + ' data-gc="1" title="Ray-traced from real gem optics — tap for a 360° view" style="background:#111216;border-radius:8px;cursor:zoom-in">';
  }
  function specimenImgHtml(imageUrl, icon, cssClass, item) {
    cssClass = cssClass || 'cfg-specimen-img';
    var safeIcon = escapeHtml(icon || '💎');
    if (!imageUrl) {
      return '<div class="cfg-specimen-img-fallback">' + gArt(item, 56, safeIcon) + '</div>';
    }
    var tap = item ? ' tmga" data-gn="' + escapeHtml(item.gemName || item.name || '') + '"' + ((item.specId || item.id) ? ' data-gs="' + escapeHtml(item.specId || item.id) + '"' : '') + ' title="Tap for a 360° view' : '';   // the photo opens the 360° model too
    return '<img class="' + cssClass + tap + '" src="' + escapeHtml(imageUrl) + '" alt="mineral" '
      + 'onerror="this.style.display=\'none\';this.insertAdjacentHTML(\'afterend\',\'<div class=&quot;cfg-specimen-img-fallback&quot;>' + safeIcon + '</div>\')">';
  }

  /**
   * Show a full-screen banner when a rare specimen is discovered.
   * @param {Object} sf - specimenFound object from the server response
   */
  function showSpecimenFoundBanner(sf) {
    if (!sf) return;
    var rarityColors = {
      common: '#aaaaaa', uncommon: '#2ecc71', rare: '#3498db', legendary: '#ffd700'
    };
    var col = rarityColors[sf.rarity] || '#ffd700';

    // Remove any existing banner
    var old = el('cfg-specimen-banner');
    if (old) old.remove();

    var banner = document.createElement('div');
    banner.id = 'cfg-specimen-banner';
    banner.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;'
      + 'background:rgba(0,0,0,0.88);';

    var rlabel = rarityLabel(sf.rarity);
    var mindatLink = sf.mindatUrl
      ? '<a href="' + escapeHtml(sf.mindatUrl) + '" target="_blank" rel="noopener noreferrer" class="cfg-spec-mindat-link">&#x1F50D; View on Mindat.org</a>'
      : '';

    banner.innerHTML = '<div style="width:min(420px,94vw);background:#09101a;border:2px solid ' + col + ';border-radius:18px;padding:28px 24px;text-align:center;position:relative;">'
      + '<div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:2px;color:' + col + ';margin-bottom:10px;">💎 Rare Specimen Found!</div>'
      + '<div style="display:flex;justify-content:center;margin-bottom:14px;">'
      + specimenImgHtml(sf.imageUrl, sf.icon, 'cfg-specimen-img', sf)
      + '</div>'
      + '<div style="font-size:20px;font-weight:800;color:' + col + ';margin-bottom:4px;">' + escapeHtml(sf.name || sf.specId) + '</div>'
      + '<div style="font-size:13px;color:#aaa;margin-bottom:6px;font-style:italic;">' + escapeHtml(sf.species || '') + '</div>'
      + '<div style="display:inline-block;background:' + col + '22;border:1px solid ' + col + '66;border-radius:6px;padding:3px 12px;font-size:11px;font-weight:700;color:' + col + ';margin-bottom:10px;">'
      + rlabel + '</div>'
      + '<div style="font-size:12px;color:#ccc;margin:8px 0 14px;line-height:1.45;">' + escapeHtml(sf.description || '') + '</div>'
      + '<div style="font-size:12px;color:#888;margin-bottom:8px;">Found near <strong style="color:#ffd700;">'
      + (sf.foundLat ? sf.foundLat.toFixed(4) + '°N, ' + Math.abs(sf.foundLng || 0).toFixed(4) + '°W' : 'this location')
      + '</strong> — real-world Mindat locality</div>'
      + (mindatLink ? '<div style="margin-bottom:12px;">' + mindatLink + '</div>' : '')
      + '<div style="display:flex;gap:8px;justify-content:center;">'
      + '<button class="cfg-btn green" style="padding:10px 20px;" onclick="document.getElementById(\'cfg-specimen-banner\').remove();window.cfgGame._showPanel(\'specimens\');">&#x1F4E6; View Collection</button>'
      + '<button class="cfg-btn" style="padding:10px 20px;" onclick="document.getElementById(\'cfg-specimen-banner\').remove();">&#x2713; Continue Mining</button>'
      + '</div>'
      + '</div>';

    document.body.appendChild(banner);

    // Auto-dismiss after configured time if player ignores it
    setTimeout(function () {
      var b = el('cfg-specimen-banner');
      if (b) b.remove();
    }, SPECIMEN_BANNER_AUTODISMISS_MS);
  }

  /**
   * Show a banner when a rough cuttable gem is found during mining/panning.
   * @param {Object} rg - roughGemFound object from server response
   */
  function showRoughGemFoundBanner(rg) {
    if (!rg) return;
    var old = el('cfg-rough-gem-banner');
    if (old) old.remove();

    var qualityColors = { AAA: '#ffd700', AA: '#00d4ff', A: '#2ecc71', B: '#aaaaaa', C: '#888888' };
    var col = qualityColors[rg.quality] || '#2ecc71';

    var banner = document.createElement('div');
    banner.id = 'cfg-rough-gem-banner';
    banner.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.85);';
    banner.innerHTML = '<div style="width:min(380px,92vw);background:#09101a;border:2px solid ' + col + ';border-radius:18px;padding:26px 22px;text-align:center;position:relative;">'
      + '<div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:2px;color:' + col + ';margin-bottom:10px;">⛏️ Rough Gem Found!</div>'
      + '<div style="font-size:32px;margin-bottom:12px;">' + gArt(rg, 72, escapeHtml(rg.icon || '💎')) + '</div>'
      + '<div style="font-size:19px;font-weight:800;color:' + col + ';margin-bottom:4px;">' + escapeHtml(rg.name || rg.specId) + '</div>'
      + '<div style="display:inline-block;background:' + col + '22;border:1px solid ' + col + '66;border-radius:6px;padding:3px 12px;font-size:11px;font-weight:700;color:' + col + ';margin-bottom:10px;">'
      + escapeHtml(rg.quality || '?') + ' — ' + escapeHtml(rg.qualityLabel || '') + '</div>'
      + '<div style="font-size:13px;color:#ccc;margin:6px 0 4px;"><strong style="color:#ffd700;">' + (rg.roughCarats || '?') + ' carats</strong> rough &bull; ' + escapeHtml(rg.sizeLabel || '') + '</div>'
      + '<div style="font-size:11px;color:#888;margin-bottom:14px;">Est. yield after cutting: ~' + Math.round((rg.roughCarats || 1) * (rg.yieldPct || 0.3)) + ' ct</div>'
      + '<div style="display:flex;gap:8px;justify-content:center;">'
      + '<button class="cfg-btn green" style="padding:9px 18px;" onclick="document.getElementById(\'cfg-rough-gem-banner\').remove();window.cfgGame._showPanel(\'specimens\');window.cfgGame._renderGemsTab(\'rough\');">⚙️ Cut Now</button>'
      + '<button class="cfg-btn" style="padding:9px 18px;" onclick="document.getElementById(\'cfg-rough-gem-banner\').remove();">✓ Continue</button>'
      + '</div>'
      + '</div>';

    document.body.appendChild(banner);
    setTimeout(function () {
      var b = el('cfg-rough-gem-banner');
      if (b) b.remove();
    }, SPECIMEN_BANNER_AUTODISMISS_MS);
  }

  /**
   * Show a full-screen banner when a rare physical find (geode or treasure chest)
   * is discovered during mining, panning, or prospecting.
   * @param {Object} find - rareFind object from the server response
   */
  function showRareFindBanner(find) {
    if (!find) return;
    var typeColors = { geode: '#a78bfa', treasure_chest: '#ffd700' };
    var col = typeColors[find.type] || '#ffd700';

    var old = el('cfg-rare-find-banner');
    if (old) old.remove();

    var banner = document.createElement('div');
    banner.id = 'cfg-rare-find-banner';
    banner.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;'
      + 'background:rgba(0,0,0,0.90);';

    var iconHtml = '<div style="font-size:56px;margin-bottom:14px;">' + gArt(find, 96, escapeHtml(find.icon || '🪨')) + '</div>';

    banner.innerHTML = '<div style="width:min(440px,94vw);background:#09101a;border:2px solid ' + col + ';border-radius:18px;padding:30px 26px;text-align:center;position:relative;">'
      + '<div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:2px;color:' + col + ';margin-bottom:12px;">🎉 Rare Find!</div>'
      + iconHtml
      + '<div style="font-size:22px;font-weight:800;color:' + col + ';margin-bottom:6px;">' + escapeHtml(find.name || 'Rare Find') + '</div>'
      + '<div style="font-size:12px;color:#ccc;margin:8px 0 16px;line-height:1.5;">' + escapeHtml(find.description || '') + '</div>'
      + '<div style="background:rgba(255,215,0,0.08);border:1px solid rgba(255,215,0,0.25);border-radius:10px;padding:10px 14px;font-size:11px;color:#aaa;margin-bottom:18px;">'
      + '🔑 Claim Code: <strong style="color:#ffd700;font-family:monospace;letter-spacing:1px;">' + escapeHtml(find.instanceId || '') + '</strong>'
      + '</div>'
      + '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">'
      + '<button onclick="document.getElementById(\'cfg-rare-find-banner\').remove();window.cfgGame._showPanel(\'specimens\');" '
      + 'style="display:inline-block;background:' + col + ';color:#000;font-weight:800;font-size:13px;border:0;cursor:pointer;'
      + 'padding:11px 22px;border-radius:9px;">'
      + '💎 View in My Specimens</button>'
      + '<button class="cfg-btn" style="padding:10px 18px;" onclick="document.getElementById(\'cfg-rare-find-banner\').remove();">✓ Continue Mining</button>'
      + '</div>'
      + '</div>';

    document.body.appendChild(banner);

    setTimeout(function () {
      var b = el('cfg-rare-find-banner');
      if (b) b.remove();
    }, SPECIMEN_BANNER_AUTODISMISS_MS);
  }

  /**
   * Render the Specimens / Gem Cutting panel — tabbed UI.
   * @param {string} [activeTab] - 'rough'|'workshop'|'cut'|'jewelry'|'market'|'catalog'
   */
  function renderSpecimensPanel(activeTab) {
    var panel = el('cfg-specimens-panel');
    if (!panel) return;
    var p = state.player;
    activeTab = activeTab || state._gemActiveTab || 'rough';
    state._gemActiveTab = activeTab;

    var tabs = [
      { id: 'camps',    label: '🏕️ My Camps & Vault' },
      { id: 'rough',    label: '⛏️ Rough Gems'   },
      { id: 'workshop', label: '⚙️ Workshop'      },
      { id: 'cut',      label: '💎 Cut Gems'      },
      { id: 'jewelry',  label: '👑 Jewelry'       },
      { id: 'market',   label: '🛒 Market'        },
      { id: 'catalog',  label: '🗺️ Guide'         },
    ];

    var tabBar = '<div class="cfg-gem-tab-bar">'
      + tabs.map(function (t) {
        return '<button class="cfg-gem-tab' + (t.id === activeTab ? ' active' : '') + '" '
          + 'onclick="window.cfgGame._renderGemsTab(\'' + t.id + '\')">' + t.label + '</button>';
      }).join('')
      + '</div>';

    panel.innerHTML = '<div class="cfg-panel-header">'
      + '<span class="cfg-panel-title">&#x1F48E; Gems &amp; Cutting Workshop</span>'
      + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
      + '</div><div class="cfg-panel-body">'
      + '<button class="cfg-btn" style="width:100%;margin:0 0 8px;min-height:44px" onclick="window.TMInspect&&window.TMInspect.open()">&#x1F50E; Inspection table — examine your stones in 3D (loupe: meets, polish, inclusions)</button>'
      + tabBar
      + '<div id="cfg-gem-tab-content"><div style="text-align:center;color:#888;padding:20px;"><span class="cfg-spinner"></span> Loading...</div></div>'
      + '</div>';

    renderGemsTabContent(activeTab);
  }

  /** (2026-10-20) Show a loading spinner only the first time a view opens — on a refresh (after collecting gems, a Gem Bot
   *  finishing…) the old content stays up until the new data arrives, so the panel no longer collapses and re-opens. */
  function _spin(el, html, key) {
    if (!el) return;
    if (el.dataset && el.dataset.spinKey === key && el.childElementCount && !el.querySelector('.cfg-spinner')) return;
    if (el.dataset) el.dataset.spinKey = key; el.innerHTML = html;
  }
  function renderGemsTabContent(tabId) {
    var p = state.player;
    var contentEl = el('cfg-gem-tab-content');
    if (!contentEl) return;

    if (tabId === 'camps') {
      _renderCampsVaultTab(p, contentEl);
    } else if (tabId === 'rough') {
      _renderRoughGemsTab(p, contentEl);
    } else if (tabId === 'workshop') {
      _renderWorkshopTab(p, contentEl);
    } else if (tabId === 'cut') {
      _renderCutGemsTab(p, contentEl);
    } else if (tabId === 'jewelry') {
      _renderJewelryTab(p, contentEl);
    } else if (tabId === 'market') {
      _renderSpecimenMarketTab(p, contentEl);
    } else if (tabId === 'catalog') {
      _renderCatalogTab(p, contentEl);
    }
  }

  // ── My Camps & Vault: everything your 3D camps hold, the Market Vault, and the bridge into the workshop ──
  function _renderCampsVaultTab(p, contentEl) {
    if (!p) { contentEl.innerHTML = '<div style="color:#888;padding:16px;">Sign in to view your camps.</div>'; return; }
    _spin(contentEl, '<div style="text-align:center;color:#888;padding:16px;"><span class="cfg-spinner"></span> Reading all your camps…</div>', 'gem7006');
    apiGet('/camps/inventory?userId=' + encodeURIComponent(p.userId)).then(function (d) {
      var chip = function (it, extra) { return '<span style="display:inline-flex;align-items:center;gap:4px;padding:3px 7px;margin:2px;border-radius:8px;background:rgba(255,255,255,.05);font-size:11px;">' + gArt(it, 18, escapeHtml(it.icon)) + ' ' + escapeHtml(it.name) + ' <b style="color:#ffd86b">×' + fmtGold(it.qty) + '</b>' + (extra || '') + '</span>'; };
      var html = '<div class="cfg-auto-card" style="margin-bottom:10px;padding:10px;font-size:12px;color:#cbbd9c;line-height:1.55;">'
        + '<b style="color:#ffd86b">Two ways to cut gems — same stones, same result.</b><br>'
        + '🏕️ <b>Idle:</b> in your 3D camps, the faceting machine and Merlin\'s GEM BOT cut rough stones automatically while jewelers set them into jewelry at the bench.<br>'
        + '✋ <b>Hands-on (here):</b> cut a stone yourself the way a lapidary does — glue it to a <b>dop stick</b>, <b>preform</b> the outline, grind the facets through <b>coarse → medium → fine → ultra-fine → pre-polish</b> laps, then <b>polish</b>. Better skill = less weight lost and fewer chips. Then mount the stone in a metal setting at the jewelry bench.<br>'
        + '🔁 <b>Moving items:</b> ship anything from a camp to the <b>Market Vault</b> — from the camp\'s Bank, with <b>📦 Ship all</b> below, or in Market → Sell → Import from your 3D camps. Import rough stones below to cut them, and send finished cut stones back to the vault to sell, trade or set. The Gem Bot Factory takes rough from your Gems, then the Market Vault, then sends for it from your camps.</div>';
      var mv = (d.marketVault || []);
      var cuttable = mv.filter(function (it) { return it.cuttable; });
      html += '<div class="cfg-section-label">📦 Market Vault — ready to import (' + cuttable.reduce(function (a, b) { return a + b.qty; }, 0) + ' rough stones)</div>';
      html += cuttable.length ? cuttable.map(function (it) { var id = sanitizeId(it.id); return chip(it, ' <button class="cfg-btn green" style="font-size:10px;padding:2px 7px;margin-left:4px" onclick="window.cfgGame._gemImport(\'' + id + '\',1)">Import 1</button>' + (it.qty > 1 ? '<button class="cfg-btn" style="font-size:10px;padding:2px 7px;margin-left:3px" onclick="window.cfgGame._gemImport(\'' + id + '\',' + Math.min(20, it.qty) + ')">×' + Math.min(20, it.qty) + '</button>' : '')); }).join('')
        : '<div style="color:#888;font-size:12px;">No rough gems in the Market Vault yet — in a 3D camp, open the Bank and ship your rough gems to the Market Vault.</div>';
      html += '<div class="cfg-section-label" style="margin-top:10px;">🏦 Everything else in the Market Vault</div>' + ((mv.filter(function (it) { return !it.cuttable; }).map(function (it) { return chip(it); }).join('')) || '<div style="color:#888;font-size:12px;">Empty.</div>');
      html += '<div class="cfg-section-label" style="margin-top:10px;">🏕️ All your 3D camps together (' + (d.camps || []).length + ' camps)</div>' + (((d.total || []).map(function (it) { return chip(it); }).join('')) || '<div style="color:#888;font-size:12px;">Nothing stored in your camps.</div>');
      html += '<details style="margin-top:8px;"><summary style="cursor:pointer;color:#ffd86b;font-size:12px;">Per camp</summary>' + (d.camps || []).map(function (c) {
        return '<div style="margin:6px 0;padding:6px;border:1px solid rgba(255,255,255,.08);border-radius:8px;"><div style="font-size:12px;"><b>📍 ' + escapeHtml(c.plotId) + '</b> · Mine Lv ' + c.level + ' · ' + fmtGold(c.count) + ' items <button class="cfg-btn" style="font-size:10px;padding:2px 7px;margin-left:4px" onclick="window.cfgGame._enterMine3D(\'' + sanitizeId(c.plotId) + '\')">⛏️ Open camp</button><button class="cfg-btn green" style="font-size:10px;padding:2px 7px;margin-left:4px" onclick="window.cfgGame._campShipAll(\'' + sanitizeId(c.plotId) + '\')">📦 Ship all to Market Vault</button></div>' + c.items.slice(0, 18).map(function (it) { return chip(it); }).join('') + '</div>';
      }).join('') + '</details>';
      contentEl.innerHTML = html;
    }).catch(function () { contentEl.innerHTML = '<div style="color:#ff8080;padding:16px;">Could not read your camps right now.</div>'; });
  }
  /** (2026-10-16) Ship a whole camp's bank vault + backpack to the Market Vault without opening it. */
  function campShipAll(plotId) {
    var p = state.player; if (!p) return;
    if (!confirm('Ship everything stored in camp ' + plotId + ' (bank vault + backpack, up to 500 items) to your Market Vault?')) return;
    apiPost('/camps/ship', { userId: p.userId, plotId: plotId, all: true }).then(function (d) {
      showToast(d.message || 'Shipped', 'success', 5000); state._gemTabCache = {}; renderGemsTabContent('camps');
    }).catch(function (e) { showToast(e.message || 'Could not ship', 'error'); });
  }
  function gemImport(assetId, qty) {
    var p = state.player; if (!p) return;
    apiPost('/gems/import', { userId: p.userId, assetId: assetId, qty: qty }).then(function (d) {
      showToast('⛏️ ' + d.imported + ' rough stone' + (d.imported > 1 ? 's' : '') + ' imported to the workshop — cut them in the Workshop tab', 'success', 5000);
      state._gemTabCache = {}; renderGemsTabContent('camps');
    }).catch(function (e) { showToast(e.message || 'Import failed', 'error'); });
  }
  function gemExportCut(instanceId) {
    var p = state.player; if (!p) return;
    apiPost('/gems/export-cut', { userId: p.userId, instanceId: instanceId }).then(function (d) {
      showToast('💎 Sent to the Market Vault — sell, trade or set it in a camp', 'success'); state._gemTabCache = {}; renderGemsTabContent('cut');
    }).catch(function (e) { showToast(e.message || 'Could not send it', 'error'); });
  }
  // ── Rough Gems tab ──────────────────────────────────────────────────────────
  function _renderRoughGemsTab(p, contentEl) {
    if (!p) { contentEl.innerHTML = '<div style="color:#888;padding:16px;">Sign in to view your gems.</div>'; return; }

    var NOW = Date.now();
    var cached = state._gemTabCache.rough;
    var isFresh = cached && (NOW - cached.ts) < _GEM_TAB_CACHE_TTL_MS;
    var dataPromise = isFresh ? Promise.resolve(cached.data) : apiGet('/gems/rough?userId=' + p.userId);
    if (!isFresh) _spin(contentEl, '<div style="text-align:center;color:#888;padding:16px;"><span class="cfg-spinner"></span> Loading rough gems...</div>', 'gem7056');

    dataPromise.then(function (data) {
      if (!isFresh) { state._gemTabCache.rough = { data: data, ts: Date.now() }; }
      var roughGems  = data.roughGems  || [];
      var activeJobs = data.activeJobs || [];
      var botQueue   = data.botQueue   || [];
      var html = '';

      // Active cutting jobs
      if (activeJobs.length) {
        html += '<div class="cfg-section-label">&#x2699;&#xFE0F; Currently Cutting (' + activeJobs.length + ')</div>';
        html += activeJobs.map(function (job) {
          var doneStages = ['dop','preform','grit_coarse','grit_medium','grit_fine','grit_ultra','grit_prepolish','polish'];
          var currentIdx = doneStages.indexOf(job.stage);
          var stageBar = doneStages.map(function (s, i) {
            var cls = i < currentIdx ? 'done' : (i === currentIdx ? 'current' : '');
            var label = s === 'dop' ? 'Dop' : s === 'preform' ? 'Preform' : s === 'grit_coarse' ? '80G' : s === 'grit_medium' ? '220G' : s === 'grit_fine' ? '600G' : s === 'grit_ultra' ? '1200G' : s === 'grit_prepolish' ? '3000G' : 'Polish';
            return '<span class="cfg-cut-stage ' + cls + '">' + label + '</span>';
          }).join('');
          var isFinished = job.stage === 'polish' && job.nextStage === null;
          var safId = sanitizeId(job.instanceId);
          return '<div class="cfg-rough-card" style="border-color:rgba(255,215,0,0.3);">'
            + '<div class="cfg-rough-header">'
            + '<div style="font-size:26px;flex-shrink:0;">' + gArt(job, 36, escapeHtml(job.icon || '💎')) + '</div>'
            + '<div style="flex:1;">'
            + '<div style="font-size:13px;font-weight:700;color:#ffd700;">' + escapeHtml(job.gemName || job.specId) + '</div>'
            + '<div style="font-size:11px;color:#aaa;">Stage: <strong style="color:#ffd700;">' + escapeHtml(job.stage) + '</strong> &bull; Failures: ' + (job.failCount || 0) + '</div>'
            + '</div></div>'
            + '<div class="cfg-cut-stage-bar">' + stageBar + '</div>'
            + (isFinished
              ? '<button class="cfg-btn green" style="font-size:12px;padding:8px 14px;margin-top:6px;width:100%;" onclick="window.cfgGame._collectCutGem(\'' + safId + '\')">&#x1F4E6; Collect Finished Gem</button>'
              : (job.nextStage
                ? '<button class="cfg-btn" style="font-size:12px;padding:8px 14px;margin-top:6px;width:100%;" onclick="window.cfgGame._advanceCutStage(\'' + safId + '\')">&#x2699;&#xFE0F; Continue: ' + escapeHtml(job.nextStage) + '</button>'
                : ''))
            + '</div>';
        }).join('');
      }

      // Bot queue
      if (botQueue.length) {
        var cutting = botQueue.filter(function (q) { return !q.done && !q.waiting; }).length;
        html += '<div class="cfg-section-label">&#x1F916; Gem Bots — ' + cutting + ' of ' + (data.gemBots || 1) + ' cutting now' + (botQueue.length > cutting ? ' · ' + botQueue.length + ' stones total' : '') + '</div>';
        html += botQueue.map(function (q) {
          var safId = sanitizeId(q.instanceId);
          var hm = function (ms) { var m = Math.ceil(ms / 60000); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm'; };
          var remLabel = q.done ? 'Ready to collect!' : q.waiting ? '⏳ Waiting for a free Gem Bot — starts ' + new Date(q.startsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : (hm(q.remainingMs) + ' left · ' + (q.pct || 0) + '%');
          var bar = '<div style="height:7px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden;margin-top:5px"><div class="cfg-botbar" data-s="' + Date.parse(q.startsAt || 0) + '" data-e="' + Date.parse(q.completesAt || 0) + '" style="height:100%;width:' + (q.done ? 100 : (q.pct || 0)) + '%;background:' + (q.done ? '#00dc96' : 'linear-gradient(90deg,#00aaff,#7cf)') + ';transition:width 1s linear"></div></div>';
          return '<div class="cfg-bot-queue-card">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;">'
            + '<div><span style="font-size:13px;font-weight:700;color:#00aaff;">' + gArt(q, 20, escapeHtml(q.icon || '💎')) + ' ' + escapeHtml(q.gemName || q.specId) + '</span>'
            + '<div style="font-size:11px;color:#aaa;margin-top:2px;">' + escapeHtml(q.quality) + ' &bull; ' + (q.roughCarats || '?') + ' ct rough</div>'
            + '<div class="cfg-botrem" data-e="' + Date.parse(q.completesAt || 0) + '" data-w="' + (q.waiting ? 1 : 0) + '" style="font-size:11px;color:' + (q.done ? '#00dc96' : '#888') + ';margin-top:2px;">🤖 ' + remLabel + '</div>' + bar
            + '</div>'
            + (q.done ? '<button class="cfg-btn green" style="font-size:11px;padding:6px 10px;" onclick="window.cfgGame._collectBotGems()">Collect</button>' : '')
            + '</div>'
            + '</div>';
        }).join('');
        if (botQueue.some(function (q) { return q.done; })) {
          html += '<button class="cfg-btn green" style="width:100%;margin-bottom:10px;" onclick="window.cfgGame._collectBotGems()">&#x1F916; Collect All Finished Bot Gems</button>';
        }
      }

      // Rough gem inventory
      html += '<div class="cfg-section-label">&#x1F9EA; Rough Gems Inventory (' + roughGems.length + ')</div>';
      if (!roughGems.length) {
        html += '<div style="text-align:center;color:#666;padding:16px 0;font-size:13px;">'
          + '&#x1F50D; No rough gems yet.<br>'
          + '<span style="font-size:11px;color:#555;">Mine or pan near Mindat localities to find cuttable gems!</span>'
          + '</div>';
      } else {
        html += roughGems.map(function (rg) {
          var safId = sanitizeId(rg.instanceId);
          var col  = rg.qualityColor || '#aaa';
          return '<div class="cfg-rough-card">'
            + '<div class="cfg-rough-header">'
            + specimenImgHtml(rg.imageUrl, rg.icon, null, rg)
            + '<div style="flex:1;min-width:0;">'
            + '<div style="font-size:13px;font-weight:700;color:#eee;">' + escapeHtml(rg.gemName || rg.specId) + '</div>'
            + '<span class="cfg-quality-badge" style="background:' + col + '22;color:' + col + ';border:1px solid ' + col + '55;">' + escapeHtml(rg.quality || '?') + ' — ' + escapeHtml(rg.qualityLabel || '') + '</span>'
            + '<div style="font-size:11px;color:#aaa;margin-top:3px;">&#x2696;&#xFE0F; ' + (rg.roughCarats || '?') + ' ct rough &bull; ' + escapeHtml(rg.sizeLabel || '') + '</div>'
            + '<div style="font-size:10px;color:#666;margin-top:2px;">Est. yield: ~' + Math.round((rg.roughCarats || 1) * (rg.yieldPct || 0.3)) + 'ct cut</div>'
            + '</div></div>'
            + '<div style="display:flex;gap:5px;margin-top:8px;flex-wrap:wrap;">'
            + '<button class="cfg-btn green" style="font-size:11px;padding:5px 10px;" onclick="window.TMLapidary&&TMLapidary.open()">&#x1F48E; Cut on the bench</button>'
            + '<button class="cfg-btn purple" style="font-size:11px;padding:5px 10px;" onclick="window.cfgGame._queueForBot(\'' + safId + '\')">&#x1F916; Gem Bot</button>'
            + '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;" onclick="window.cfgGame._showHireCutterModal(\'' + safId + '\')">&#x1F464; Hire Cutter</button>'
            + '</div>'
            + '</div>';
        }).join('');
      }

      contentEl.innerHTML = html;
    }).catch(function () {
      contentEl.innerHTML = '<div style="color:#f66;padding:12px;">Could not load rough gems.</div>';
    });
  }

  // ── Workshop tab ────────────────────────────────────────────────────────────
  function _renderWorkshopTab(p, contentEl) {
    if (!p) { contentEl.innerHTML = '<div style="color:#888;padding:16px;">Sign in to access the workshop.</div>'; return; }

    var NOW = Date.now();
    var cached = state._gemTabCache.workshop;
    var isFresh = cached && (NOW - cached.ts) < _GEM_TAB_CACHE_TTL_MS;
    var dataPromise = isFresh ? Promise.resolve(cached.data) : apiGet('/gems/equipment?userId=' + p.userId);
    if (!isFresh) _spin(contentEl, '<div style="text-align:center;color:#888;padding:16px;"><span class="cfg-spinner"></span> Loading...</div>', 'gem7159');

    dataPromise.then(function (data) {
      if (!isFresh) { state._gemTabCache.workshop = { data: data, ts: Date.now() }; }
      var equip   = data.equipment  || {};
      var catalog = data.catalog    || [];
      var skill   = data.skill      || {};
      var next    = data.nextSkill;
      var html = '<button type="button" onclick="window.TMGemBot&&TMGemBot.open()" style="width:100%;padding:12px;margin-bottom:8px;border-radius:10px;border:1px solid #4f86ff;background:linear-gradient(135deg,rgba(40,90,220,.35),rgba(10,20,60,.5));color:#dfe9ff;font-weight:800;font-size:14px;cursor:pointer">&#x1F916; Gem Bot Mini &amp; the Gem Bot Factory</button>' + '<button type="button" onclick="window.TMGemBot&&TMGemBot.open(\'machine\',{prod:true})" style="width:100%;padding:10px;margin-bottom:8px;border-radius:10px;border:1px solid #39d98a;background:rgba(20,120,70,.25);color:#cfffe4;font-weight:800;font-size:13px;cursor:pointer">&#x1F48E; Cut my rough on my Gem Bot (own one: 4,200 gold)</button>' + '<button type="button" onclick="window.TMLapidary&&TMLapidary.open()" style="width:100%;padding:12px;margin-bottom:10px;border-radius:10px;border:1px solid #ffd700;background:linear-gradient(135deg,rgba(255,215,0,.22),rgba(120,80,0,.25));color:#ffe39a;font-weight:800;font-size:14px;cursor:pointer">&#x1F48E; Hands-on cutting bench — cut a stone yourself</button>';

      // Cutting skill
      html += '<div class="cfg-skill-bar">'
        + '<div style="font-size:13px;font-weight:700;color:#ffd700;">&#x1F393; Cutting Skill: ' + escapeHtml(skill.name || 'Novice') + '</div>'
        + '<div style="font-size:11px;color:#aaa;margin-top:3px;">' + escapeHtml(skill.desc || '') + '</div>'
        + '<div style="font-size:10px;color:#888;margin-top:4px;">'
        + 'Fly-off: ' + Math.round((skill.flyOffChance || 0) * 100) + '% &bull; '
        + 'Chip: '    + Math.round((skill.chipChance   || 0) * 100) + '% &bull; '
        + 'Crack: '   + Math.round((skill.crackChance  || 0) * 100) + '%'
        + '</div>'
        + '<div style="font-size:10px;color:#888;margin-top:2px;">Cuts completed: <strong style="color:#ffd700;">' + (data.cutsCompleted || 0) + '</strong></div>'
        + (next
          ? '<div style="margin-top:8px;">'
            + '<div style="font-size:11px;color:#aaa;margin-bottom:4px;">Next: <strong style="color:#00dc96;">' + escapeHtml(next.name) + '</strong>'
            + ' — ' + next.goldCost + ' gold' + (next.cutsRequired ? ' + ' + next.cutsRequired + ' cuts' : '') + '</div>'
            + (function () { var haveG = safeNum(state.player && state.player.gold) >= safeNum(next.goldCost), haveC = safeNum(data.cutsCompleted) >= safeNum(next.cutsRequired), okk = haveG && haveC;
                return '<button class="cfg-btn green" style="font-size:12px;padding:7px 14px;' + (okk ? '' : 'opacity:.45;cursor:not-allowed;') + '"' + (okk ? ' onclick="window.cfgGame._purchaseCuttingSkill()"' : ' disabled') + '>&#x1F393; Unlock ' + escapeHtml(next.name) + '</button>'
                  + (okk ? '' : '<div style="font-size:10.5px;color:#f9a;margin-top:4px">' + (!haveC ? 'Needs ' + (safeNum(next.cutsRequired) - safeNum(data.cutsCompleted)) + ' more completed cut' + ((safeNum(next.cutsRequired) - safeNum(data.cutsCompleted)) === 1 ? '' : 's') : '') + (!haveC && !haveG ? ' and ' : '') + (!haveG ? 'needs ' + fmtGold(safeNum(next.goldCost) - safeNum(state.player && state.player.gold)) + ' more gold' : '') + '</div>'); })()
            + '</div>'
          : '<div style="font-size:11px;color:#00dc96;margin-top:6px;">&#x2713; Maximum skill reached!</div>')
        + '</div>';

      // Equipment by category
      var machines = catalog.filter(function (e) { return e.type === 'machine'; });
      var laps     = catalog.filter(function (e) { return e.type === 'lap'; });
      var pastes   = catalog.filter(function (e) { return e.type === 'paste'; });
      var supplies = catalog.filter(function (e) { return e.type === 'supply'; });

      function equipSection(title, items) {
        if (!items.length) return '';
        var h = '<div class="cfg-section-label">' + title + '</div>';
        h += items.map(function (item) {
          var ownedVal = equip[item.id] || 0;
          var ownedLabel = item.type === 'machine' ? ownedVal + ' machine' + (ownedVal !== 1 ? 's' : '') : ownedVal + ' uses';
          if (item.type === 'supply') ownedLabel = ownedVal + ' sticks';
          var safId = sanitizeId(item.id);
          return '<div class="cfg-equip-card">'
            + '<div class="cfg-equip-icon">' + escapeHtml(item.icon || '⚙️') + '</div>'
            + '<div class="cfg-equip-info">'
            + '<div class="cfg-equip-name">' + escapeHtml(item.name) + '</div>'
            + '<div class="cfg-equip-desc">' + escapeHtml(item.desc || '') + '</div>'
            + '<div class="cfg-equip-owned">Owned: ' + ownedLabel + (item.type === 'machine' ? ' / ' + (item.maxOwned || 1) : '') + ' &nbsp;' + (item.priceTm ? '$' + item.priceUsd + ' = ' + fmtGold(item.priceTm) + ' ⚡ + ' + fmtGold(item.price) + ' 💰 each' : '&#x1F4B0; ' + fmtGold(item.price || 0) + ' gold each') + '</div>'
            + '</div>'
            + ((item.type === 'machine' && ownedVal >= (item.maxOwned || 1)) ? '<span style="font-size:11px;color:#7cff9b;flex-shrink:0">✅ ' + (item.maxOwned === 1 ? 'Owned' : 'Max') + '</span>'
              : '<button class="cfg-btn" style="font-size:11px;padding:6px 10px;flex-shrink:0;" onclick="window.cfgGame._buyEquipment(\'' + safId + '\')">Buy</button>')
            + '</div>';
        }).join('');
        return h;
      }

      html += equipSection('&#x2699;&#xFE0F; Machines', machines);
      html += equipSection('&#x1F4BF; Laps (Grinding Wheels)', laps);
      html += equipSection('&#x2728; Polishing Compounds', pastes);
      html += equipSection('&#x1FAB5; Consumables', supplies);

      // Cutting service toggle
      html += '<div class="cfg-section-label">&#x1F4BC; Cutting Service</div>'
        + '<div style="background:rgba(255,255,255,0.03);border-radius:10px;padding:12px;margin-bottom:10px;">'
        + '<div style="font-size:12px;color:#aaa;margin-bottom:8px;">Offer gem cutting to other players. They send you rough gems; you get paid in gold per gem.</div>'
        + '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">'
        + '<label style="font-size:12px;color:#ccc;flex-shrink:0;">Rate (gold/gem):</label>'
        + '<input id="cfg-cutting-rate" class="cfg-input" type="number" min="0" value="' + (p.cuttingServiceRate || 100) + '" style="width:80px;"/>'
        + '</div>'
        + '<div style="display:flex;gap:8px;">'
        + '<button class="cfg-btn green" style="font-size:12px;padding:7px 14px;" onclick="window.cfgGame._toggleCuttingService(true)">&#x2705; Enable Service</button>'
        + '<button class="cfg-btn danger" style="font-size:12px;padding:7px 14px;" onclick="window.cfgGame._toggleCuttingService(false)">&#x274C; Disable</button>'
        + '</div>'
        + '</div>';

      contentEl.innerHTML = html;
    }).catch(function () {
      contentEl.innerHTML = '<div style="color:#f66;padding:12px;">Could not load workshop.</div>';
    });
  }

  // ── Cut Gems tab ─────────────────────────────────────────────────────────────
  function _renderCutGemsTab(p, contentEl) {
    if (!p) { contentEl.innerHTML = '<div style="color:#888;padding:16px;">Sign in to view your cut gems.</div>'; return; }

    var NOW = Date.now();
    var cached = state._gemTabCache.cut;
    var isFresh = cached && (NOW - cached.ts) < _GEM_TAB_CACHE_TTL_MS;
    var dataPromise = isFresh ? Promise.resolve(cached.data) : apiGet('/gems/cut?userId=' + p.userId);
    if (!isFresh) _spin(contentEl, '<div style="text-align:center;color:#888;padding:16px;"><span class="cfg-spinner"></span> Loading...</div>', 'gem7248');

    dataPromise.then(function (data) {
      if (!isFresh) { state._gemTabCache.cut = { data: data, ts: Date.now() }; }
      var cutGems = data.cutGems || [];
      var html = '<div class="cfg-section-label">&#x1F4A0; Cut Gems Inventory (' + cutGems.length + ')</div>';
      if (!cutGems.length) {
        html += '<div style="text-align:center;color:#666;padding:16px;font-size:13px;">No cut gems yet.<br><span style="font-size:11px;">Cut your rough gems in the Workshop!</span></div>';
      } else {
        html += cutGems.map(function (cg) {
          var col = cg.qualityColor || '#aaa';
          return '<div class="cfg-cut-gem-card">'
            + '<div style="display:flex;gap:10px;align-items:center;">'
            + cutGemImgHtml(cg)
            + '<div style="flex:1;">'
            + '<div style="font-size:13px;font-weight:700;color:#eee;">' + escapeHtml(cg.gemName || cg.specId) + '</div>'
            + '<span class="cfg-quality-badge" style="background:' + col + '22;color:' + col + ';border:1px solid ' + col + '55;">'
            + escapeHtml(cg.quality) + ' — ' + escapeHtml(cg.qualityLabel || '') + '</span>'
            + '<div style="font-size:11px;color:#aaa;margin-top:2px;">' + (cg.carats || '?') + ' ct cut &bull; &#x1F4B0; ' + (cg.goldValue || 0).toLocaleString() + ' gold value</div>'
            + '<div style="font-size:10px;color:#555;margin-top:1px;">Cut by: ' + escapeHtml(cg.cutBy || 'manual') + '</div>'
            + '</div>'
            + '</div>'
            + '<button class="cfg-btn" style="font-size:10px;padding:3px 8px;margin-top:6px;" onclick="window.cfgGame._gemExportCut(\'' + sanitizeId(cg.instanceId || '') + '\')">📦 Send to Market Vault</button>'
            + '</div>';
        }).join('');
      }
      contentEl.innerHTML = html;
    }).catch(function () {
      contentEl.innerHTML = '<div style="color:#f66;padding:12px;">Could not load cut gems.</div>';
    });
  }

  // ── Jewelry tab ──────────────────────────────────────────────────────────────
  function _renderJewelryTab(p, contentEl) {
    if (!p) { contentEl.innerHTML = '<div style="color:#888;padding:16px;">Sign in to view jewelry.</div>'; return; }

    var NOW = Date.now();
    var cached = state._gemTabCache.jewelry;
    var isFresh = cached && (NOW - cached.ts) < _GEM_TAB_CACHE_TTL_MS;
    if (!isFresh) _spin(contentEl, '<div style="text-align:center;color:#888;padding:16px;"><span class="cfg-spinner"></span> Loading...</div>', 'gem7287');

    var dataPromise = isFresh
      ? Promise.resolve(cached.data)
      : Promise.all([
          apiGet('/gems/jewelry?userId=' + p.userId),
          apiGet('/metals/state?userId=' + p.userId).catch(function () { return {}; }),
          // Reuse cut gems cache if fresh to avoid a duplicate request
          (state._gemTabCache.cut && (NOW - state._gemTabCache.cut.ts) < _GEM_TAB_CACHE_TTL_MS)
            ? Promise.resolve(state._gemTabCache.cut.data)
            : apiGet('/gems/cut?userId=' + p.userId),
        ]);

    dataPromise.then(function (results) {
      if (!isFresh) { state._gemTabCache.jewelry = { data: results, ts: Date.now() }; }
      var jewData  = results[0] || {};
      var met      = results[1] || {};
      var cutData  = results[2] || {};
      var jewelry  = jewData.jewelry  || [];
      var recipes  = jewData.recipes  || [];
      var cutGems  = cutData.cutGems  || [];
      var html = '';
      var blanks = met.blanks || [], bars = met.bars || [], Yd = met.yields || {}, mt = met.metal || { gold: 0, silver: 0 };
      function g4(v) { return (Number(v) || 0).toLocaleString(undefined, { maximumFractionDigits: 3 }); }

      // ── Metals & Refinery: ground → metal → 1 oz bar → ring blanks ──
      html += '<div class="cfg-section-label">&#x1F525; Metals &amp; Refinery</div><div class="cfg-jewelry-card">'
        + '<div style="display:flex;gap:14px;flex-wrap:wrap;font-size:13px;"><div>&#x1F7E1; Gold stock <b style="color:#ffd700">' + g4(mt.gold) + ' g</b></div><div>&#x26AA; Silver stock <b style="color:#ddd">' + g4(mt.silver) + ' g</b></div>'
        + '<div style="color:#888;font-size:11px;align-self:center">1 g gold = ' + g4(met.perGram && met.perGram.gold) + ' gold · 1 g silver = ' + g4(met.perGram && met.perGram.silver) + ' gold</div></div>'
        + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">'
        + '<button class="cfg-btn" style="font-size:11px;padding:6px 10px" onclick="window.cfgGame._metal(\'pour\',{metal:\'gold\'})">&#x1F9F1; Pour 1 oz gold bar (' + ((Yd.bar && Yd.bar.gramsNeeded) || 31.57) + ' g)</button>'
        + '<button class="cfg-btn" style="font-size:11px;padding:6px 10px" onclick="window.cfgGame._metal(\'pour\',{metal:\'silver\'})">&#x1F9F1; Pour 1 oz silver bar</button>'
        + '<button class="cfg-btn" style="font-size:11px;padding:6px 10px" onclick="window.cfgGame._metal(\'pour-treasury\',{})">&#x1F4B0; Pour bar from 1,000 treasury gold</button></div>';
      var ores = met.vaultOre || {};
      Object.keys(ores).forEach(function (k) { var o = ores[k]; html += '<div style="display:flex;align-items:center;gap:8px;margin-top:6px;font-size:12px;"><span style="flex:1">' + escapeHtml(o.label) + ' ×' + o.qty + ' <span style="color:#888">→ ' + g4(o.g * o.qty) + ' g ' + o.metal + '</span></span><button class="cfg-btn" style="font-size:11px;padding:5px 9px" onclick="window.cfgGame._metal(\'smelt\',{assetId:\'' + k + '\'})">&#x1F525; Smelt</button></div>'; });
      bars.forEach(function (b) { html += '<div style="display:flex;align-items:center;gap:8px;margin-top:6px;font-size:12px;"><span style="flex:1">&#x1F9F1; 1 oz ' + b.metal + ' bar .999 <span style="color:#ffd700">~' + Math.round(b.value).toLocaleString() + ' gold</span></span><button class="cfg-btn purple" style="font-size:11px;padding:5px 9px" onclick="window.cfgGame._metal(\'cut-blanks\',{barId:\'' + sanitizeId(b.id) + '\'})">&#x2702;&#xFE0F; Cut into ' + ((Yd.blanks && Yd.blanks.perBar) || 5) + ' ring blanks</button><button class="cfg-btn" style="font-size:11px;padding:5px 9px" onclick="window.cfgGame._metal(\'sell\',{itemId:\'' + sanitizeId(b.id) + '\'})">Sell</button></div>'; });
      var bg = blanks.filter(function (b) { return b.metal === 'gold'; }), bs = blanks.filter(function (b) { return b.metal === 'silver'; });
      if (blanks.length) html += '<div style="margin-top:6px;font-size:12px;">&#x1F48D; Ring blanks: ' + (bg.length ? bg.length + '× gold 6 g (~' + Math.round(bg[0].value) + ' gold each)' : '') + (bg.length && bs.length ? ' · ' : '') + (bs.length ? bs.length + '× silver 6 g (~' + Math.round(bs[0].value) + ' each)' : '') + '</div>';
      if (Yd.pan) html += '<details style="margin-top:8px;font-size:11px;color:#aaa;"><summary style="cursor:pointer;color:#c9a227">&#x1F4CA; Real-world yields this is based on</summary>'
        + '<div style="margin-top:4px;line-height:1.5">'
        + '&#x1F958; Gold pan: ~' + Yd.pan.gramsAvg + ' g per pan on paying ground → ~' + Yd.pan.perOz.toLocaleString() + ' pans per troy oz<br>'
        + '&#x2699;&#xFE0F; Sluice: ~' + Yd.sluice.gramsAvg + ' g per run (¼ yd³) · ~' + Yd.sluice.yd3PerOz + ' yd³ of gravel per oz<br>'
        + '&#x26CF;&#xFE0F; Gold ore: ~' + Yd.goldOre.gradeGPerT + ' g/t at ' + Math.round(Yd.goldOre.recovery * 100) + '% recovery → ~' + Yd.goldOre.tonnesPerOz + ' t (' + Yd.goldOre.sacksPerOz + ' sacks) per oz<br>'
        + '&#x26AA; Silver ore: ~' + Yd.silverOre.gradeGPerT + ' g/t at ' + Math.round(Yd.silverOre.recovery * 100) + '% → ~' + Yd.silverOre.tonnesPerOz + ' t (' + Yd.silverOre.sacksPerOz + ' sacks) per oz<br>'
        + '&#x1F9F1; 1 troy oz bar = 31.1 g (' + Math.round(Yd.bar.refineLoss * 1000) / 10 + '% refining loss) → ' + Yd.blanks.perBar + ' ring blanks × ' + Yd.blanks.grams + ' g + ' + Yd.blanks.filingsBack + ' g filings · blanks carry +' + Math.round(Yd.blanks.fabPremium * 100) + '% fabrication value<br>'
        + '&#x1F48D; Jewelry value = stone + ring blank + bench work (' + Yd.labor.base + ' gold + ' + Math.round(Yd.labor.pct * 100) + '%)</div></details>';
      html += '</div>';

      // Owned jewelry
      html += '<div class="cfg-section-label">&#x1F451; Your Jewelry (' + jewelry.length + ')</div>';
      if (!jewelry.length) {
        html += '<div style="text-align:center;color:#666;padding:12px;font-size:13px;">No jewelry yet. Craft from the recipes below!</div>';
      } else {
        html += jewelry.map(function (j) {
          var safId = sanitizeId(j.instanceId);
          return '<div class="cfg-jewelry-card">'
            + '<div style="display:flex;justify-content:space-between;align-items:flex-start;">'
            + '<div>'
            + '<div style="font-size:15px;font-weight:800;color:#c878ff;">' + escapeHtml(j.icon || '👑') + ' ' + (j.stones || []).map(function (st) { return gArt(Object.assign({ type: 'cut_gem' }, st), 24, ''); }).join('') + ' ' + escapeHtml(j.name || '') + '</div>'
            + '<div style="font-size:11px;color:#aaa;margin-top:3px;">' + escapeHtml(j.desc || '') + '</div>'
            + (j.boost ? '<div class="cfg-jewelry-boost">' + escapeHtml(j.boost.label || '') + '</div>' : '')
            + '<div style="font-size:10px;color:#888;margin-top:3px;">&#x1F4B0; ' + (j.goldValue || 0).toLocaleString() + ' gold value' + (j.valueParts ? ' (stone ' + j.valueParts.stone.toLocaleString() + ' + ' + escapeHtml(j.metal || 'metal') + ' ' + j.valueParts.metal.toLocaleString() + ' + work ' + j.valueParts.labor + ')' : '') + '</div>'
            + '</div>'
            + '<button class="cfg-btn ' + (j.equipped ? 'green' : '') + '" style="font-size:11px;padding:5px 10px;flex-shrink:0;" '
            + 'onclick="window.cfgGame._equipJewelry(\'' + safId + '\',' + (!j.equipped) + ')">'
            + (j.equipped ? '&#x2705; Equipped' : 'Equip')
            + '</button>'
            + '</div>'
            + '</div>';
        }).join('');
      }

      // Recipes / crafting
      html += '<div class="cfg-section-label">&#x1F527; Jewelry Recipes</div>';
      html += recipes.map(function (recipe) {
        // Check if player can craft (simplified — check cut gems match)
        var canCraft = recipe.anyGem ? cutGems.length > 0 : recipe.gemSlots.every(function (slot) {
          var have = cutGems.filter(function (g) { return g.specId === slot.specId; }).length;
          return have >= slot.qty;
        });
        var gemsNeeded = recipe.anyGem ? 'any cut stone' : recipe.gemSlots.map(function (slot) {
          return slot.qty + '× cut ' + slot.specId.replace(/_/g, ' ');
        }).join(', ');
        var hasBlank = blanks.length > 0; canCraft = canCraft && hasBlank;
        var rid = sanitizeId(recipe.id);
        var pick = recipe.anyGem && cutGems.length ? '<select id="cfg-jw-gem-' + rid + '" class="cfg-input" style="margin-top:6px;font-size:12px;padding:5px">' + cutGems.map(function (g) { return '<option value="' + escapeHtml(g.instanceId) + '">' + escapeHtml((g.name || g.specId).toString()) + ' · ' + (g.carats || '?') + ' ct ' + escapeHtml(g.quality || '') + (g.designName ? ' · ' + escapeHtml(g.designName) : '') + ' (~' + Math.round(g.goldValue || 0).toLocaleString() + ')</option>'; }).join('') + '</select>' : '';
        var mpick = hasBlank ? '<select id="cfg-jw-blank-' + rid + '" class="cfg-input" style="margin-top:6px;font-size:12px;padding:5px">' + (bg.length ? '<option value="' + escapeHtml(bg[0].id) + '">Gold ring blank 6 g (~' + Math.round(bg[0].value) + ')</option>' : '') + (bs.length ? '<option value="' + escapeHtml(bs[0].id) + '">Silver ring blank 6 g (~' + Math.round(bs[0].value) + ')</option>' : '') + '</select>' : '';
        return '<div class="cfg-jewelry-card" style="border-color:rgba(160,60,255,' + (canCraft ? '0.5' : '0.15') + ');">'
          + '<div style="font-size:14px;font-weight:700;color:#c878ff;">' + escapeHtml(recipe.icon || '') + ' ' + escapeHtml(recipe.name) + '</div>'
          + '<div style="font-size:11px;color:#aaa;margin-top:3px;">' + escapeHtml(recipe.desc || '') + '</div>'
          + (recipe.boost ? '<div class="cfg-jewelry-boost">' + escapeHtml(recipe.boost.label || '') + '</div>' : '')
          + '<div style="font-size:11px;color:#aaa;margin-top:6px;">&#x1F48E; ' + escapeHtml(gemsNeeded) + ' &nbsp;&#x1F48D; 1 ring blank &nbsp;&#x1F528; bench work</div>'
          + pick + mpick
          + (canCraft
            ? '<button class="cfg-btn purple" style="margin-top:8px;font-size:12px;padding:7px 14px;" onclick="window.cfgGame._craftJewelry(\'' + rid + '\')">&#x2692;&#xFE0F; Craft</button>'
            : '<div style="font-size:11px;color:#777;margin-top:8px;">' + (!hasBlank ? 'Needs a ring blank — pour a bar and cut it above' : 'Missing required gems to craft') + '</div>')
          + '</div>';
      }).join('');

      contentEl.innerHTML = html;
    }).catch(function () {
      contentEl.innerHTML = '<div style="color:#f66;padding:12px;">Could not load jewelry.</div>';
    });
  }

  // ── Specimen Market tab (existing logic relocated) ───────────────────────────
  function _renderSpecimenMarketTab(p, contentEl) {
    var NOW = Date.now();
    var cached = state._gemTabCache.specimenMarket;
    var isFresh = cached && (NOW - cached.ts) < _GEM_TAB_CACHE_TTL_MS;
    if (!isFresh) _spin(contentEl, '<div style="text-align:center;color:#888;padding:16px;"><span class="cfg-spinner"></span> Loading...</div>', 'gem7397');

    var dataPromise = isFresh
      ? Promise.resolve(cached.data)
      : Promise.all([
          p ? apiGet('/specimens?userId=' + p.userId) : Promise.resolve({ specimens: [] }),
          apiGet('/specimens/market'),
          p ? apiGet('/gems/rough?userId=' + p.userId).catch(function () { return {}; }) : Promise.resolve({}),
          p ? apiGet('/gems/cut?userId=' + p.userId).catch(function () { return {}; }) : Promise.resolve({}),
        ]);

    dataPromise.then(function (results) {
      if (!isFresh) { state._gemTabCache.specimenMarket = { data: results, ts: Date.now() }; }
      var inventory = (results[0] || {}).specimens || [];
      var listings  = (results[1] || {}).listings  || [];
      var rarityColors = { common: '#aaaaaa', uncommon: '#2ecc71', rare: '#3498db', legendary: '#ffd700' };
      var invHtml = '';
      if (!inventory.length) {
        invHtml = '<div style="text-align:center;color:#666;padding:16px 0;font-size:13px;">No rare specimens to sell.</div>';
      } else {
        invHtml = inventory.map(function (spec) {
          var col = rarityColors[spec.rarity] || '#aaa';
          var safInst = sanitizeId(spec.instanceId);
          var rl = rarityLabel(spec.rarity);
          return '<div class="cfg-specimen-card" style="border:1px solid ' + col + '44;">'
            + specimenImgHtml(spec.imageUrl, spec.icon, null, spec)
            + '<div class="cfg-specimen-info">'
            + '<div class="cfg-specimen-name">' + escapeHtml(spec.name) + '</div>'
            + '<div class="cfg-specimen-species"><em>' + escapeHtml(spec.species || '') + '</em></div>'
            + '<div><span class="cfg-specimen-rarity" style="background:' + col + '22;color:' + col + ';border:1px solid ' + col + '66;">' + rl + '</span></div>'
            + '<div class="cfg-specimen-actions">'
            + '<button class="cfg-btn green" style="font-size:11px;padding:5px 10px;" onclick="window.cfgGame._listSpecimen(\'' + safInst + '\')">&#x1F3F7; Sell</button>'
            + '<div style="font-size:11px;color:#ffd700;padding:5px 0;margin-left:4px;">&#x1F4B0; ' + (spec.goldValue || 0).toLocaleString() + ' / &#x26A1; ' + (spec.okkValue || 0) + ' Energy</div>'
            + '</div>'
            + '</div>'
            + '</div>';
        }).join('');
      }
      // rough stones and cut gems can be listed here too
      var QC = { AAA: '#ffd700', AA: '#3498db', A: '#2ecc71', B: '#aaaaaa', C: '#888888' };
      function gemRow(g, kind) {
        var col = QC[g.quality] || '#aaa', ct = kind === 'cut' ? g.carats : g.roughCarats;
        return '<div class="cfg-specimen-card" style="border:1px solid ' + col + '44;"><div style="font-size:26px;width:44px;text-align:center">' + (kind === 'cut' ? '&#x1F48E;' : '&#x1FAA8;') + '</div>'
          + '<div class="cfg-specimen-info"><div class="cfg-specimen-name">' + (kind === 'cut' ? 'Cut ' : 'Rough ') + escapeHtml(g.name || g.specId) + '</div>'
          + '<div style="font-size:11px;color:#aaa;">' + (ct || '?') + ' ct &bull; grade <span style="color:' + col + '">' + escapeHtml(g.quality || '?') + '</span>' + (g.craftsmanship ? ' &bull; ' + g.craftsmanship + '% craftsmanship' : '') + (g.cutBy === 'lapidary' ? ' &bull; hand-cut' : '') + '</div>'
          + '<div class="cfg-specimen-actions"><button class="cfg-btn green" style="font-size:11px;padding:5px 10px;" onclick="window.cfgGame._listSpecimen(\'' + sanitizeId(g.instanceId) + '\',\'' + kind + '\')">&#x1F3F7; List</button>'
          + (g.goldValue ? '<div style="font-size:11px;color:#ffd700;padding:5px 0;margin-left:4px;">&#x1F4B0; ~' + Number(g.goldValue).toLocaleString() + ' value</div>' : '') + '</div></div></div>';
      }
      var roughInv = ((results[2] || {}).roughGems || []), cutInv = ((results[3] || {}).cutGems || []);
      var gemInvHtml = cutInv.map(function (g) { return gemRow(g, 'cut'); }).join('') + roughInv.map(function (g) { return gemRow(g, 'rough'); }).join('');
      if (!gemInvHtml) gemInvHtml = '<div style="text-align:center;color:#666;padding:12px 0;font-size:13px;">No rough or cut gems in your inventory.</div>';
      var mktHtml = '';
      if (!listings.length) {
        mktHtml = '<div style="text-align:center;color:#666;padding:16px 0;font-size:13px;">No specimens for sale right now.</div>';
      } else {
        mktHtml = listings.map(function (listing) {
          var col = listing.rarityColor || '#aaa';
          var safInst = sanitizeId(listing.instanceId);
          var isOwn = p && listing.seller === p.userId;
          var priceHtml = '';
          if (listing.priceGold) priceHtml += '&#x1F4B0; ' + listing.priceGold.toLocaleString() + ' gold';
          if (listing.priceGold && listing.priceOKK) priceHtml += ' &nbsp;|&nbsp; ';
          if (listing.priceOKK) priceHtml += '&#x26A1; ' + listing.priceOKK + ' Energy';
          return '<div class="cfg-specmarket-card" style="border:1px solid ' + col + '44;">'
            + specimenImgHtml(listing.imageUrl, listing.specimenIcon, 'cfg-specmarket-img', { specId: listing.specimenId || listing.specId, name: listing.specimenName || listing.name })
            + '<div class="cfg-specmarket-info">'
            + '<div style="font-size:13px;font-weight:700;color:' + col + ';">' + escapeHtml(listing.specimenName || listing.specId) + '</div>'
            + (listing.kind === 'rough' || listing.kind === 'cut' ? '<div style="font-size:11px;color:#aaa;">' + (listing.carats || '?') + ' ct &bull; grade ' + escapeHtml(listing.quality || '?') + (listing.craftsmanship ? ' &bull; ' + listing.craftsmanship + '% craftsmanship' : '') + (listing.goldValue ? ' &bull; value ~' + Number(listing.goldValue).toLocaleString() : '') + '</div>' : '')
            + '<div style="font-size:11px;color:#888;">Seller: ' + escapeHtml(listing.sellerName || listing.seller) + '</div>'
            + '<div style="font-size:12px;color:#ffd700;margin-top:2px;">' + priceHtml + '</div>'
            + '</div>'
            + '<div style="flex-shrink:0;display:flex;flex-direction:column;gap:4px;">'
            + (isOwn
              ? '<button class="cfg-btn danger" style="font-size:11px;padding:5px 8px;" onclick="window.cfgGame._unlistSpecimen(\'' + safInst + '\')">Unlist</button>'
              : (listing.priceGold ? '<button class="cfg-btn green" style="font-size:11px;padding:5px 8px;" onclick="window.cfgGame._buySpecimen(\'' + safInst + '\',\'gold\')">Buy Gold</button>' : '')
                + (listing.priceOKK && !isOwn ? '<button class="cfg-btn purple" style="font-size:11px;padding:5px 8px;" onclick="window.cfgGame._buySpecimen(\'' + safInst + '\',\'okk\')">Buy Energy</button>' : ''))
            + '</div>'
            + '</div>';
        }).join('');
      }
      contentEl.innerHTML = '<div class="cfg-section-label">&#x1F4E6; Your Specimens (' + inventory.length + ')</div>' + invHtml
        + '<div class="cfg-section-label">&#x1F48E; Your Gems — cut &amp; rough (' + (cutInv.length + roughInv.length) + ')</div>' + gemInvHtml
        + '<div class="cfg-section-label">&#x1F6D2; Marketplace — specimens &amp; gems (' + listings.length + ')</div>' + mktHtml;
    }).catch(function () {
      contentEl.innerHTML = '<div style="color:#f66;padding:12px;">Could not load market.</div>';
    });
  }

  // ── Catalog/Discovery Guide tab ──────────────────────────────────────────────
  function _renderCatalogTab(p, contentEl) {
    // Catalog is fully static — cache for a full session hour
    var NOW = Date.now();
    var cached = state._gemTabCache.catalog;
    if (cached && (NOW - cached.ts) < _CATALOG_CACHE_TTL_MS) {
      contentEl.innerHTML = cached.html;
      return;
    }

    _spin(contentEl, '<div style="text-align:center;color:#888;padding:16px;"><span class="cfg-spinner"></span> Loading...</div>', 'gem7495');
    apiGet('/specimens/catalog').then(function (catData) {
      var catalog = (catData || {}).specimens || [];
      var rarityColors = { common: '#aaaaaa', uncommon: '#2ecc71', rare: '#3498db', legendary: '#ffd700' };
      var catHtml = catalog.map(function (spec) {
        var col = rarityColors[spec.rarity] || '#aaa';
        var rl = rarityLabel(spec.rarity);
        var mindatBtn = spec.mindatUrl ? ' <a href="' + escapeHtml(spec.mindatUrl) + '" target="_blank" rel="noopener noreferrer" class="cfg-spec-mindat-link">Mindat &#x1F517;</a>' : '';
        return '<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.05);">'
          + specimenImgHtml(spec.imageUrl, spec.icon, 'cfg-specmarket-img', spec)
          + '<div style="flex:1;min-width:0;">'
          + '<div style="font-size:12px;font-weight:700;color:' + col + ';">' + gArt(spec, 20, escapeHtml(spec.icon || '')) + ' ' + escapeHtml(spec.name) + mindatBtn + '</div>'
          + '<div style="font-size:10px;color:#888;">' + escapeHtml(spec.species || '') + ' &bull; <span style="color:' + col + ';">' + rl + '</span> &bull; &#x1F4B0; ' + (spec.goldValue || 0).toLocaleString() + '</div>'
          + '<div style="font-size:10px;color:#555;margin-top:2px;">&#x1F4CD; Mine within ~' + Math.round((spec.radiusDeg || 0.3) * KM_PER_DEGREE) + ' km of ' + (spec.locality ? escapeHtml(spec.locality) + ' (' : '') + Math.abs(spec.lat).toFixed(2) + '°' + (spec.lat < 0 ? 'S' : 'N') + ', ' + Math.abs(spec.lng).toFixed(2) + '°' + (spec.lng < 0 ? 'W' : 'E') + (spec.locality ? ')' : '') + '</div>'
          + '</div>'
          + '</div>';
      }).join('');
      var html = '<div style="font-size:11px;color:#888;margin-bottom:8px;">Mine or pan within the real-world coordinates of Mindat localities to find specimens. Higher-tier tools improve odds.</div>' + catHtml;
      state._gemTabCache.catalog = { html: html, ts: Date.now() };
      contentEl.innerHTML = html;
    }).catch(function () {
      contentEl.innerHTML = '<div style="color:#f66;padding:12px;">Could not load catalog.</div>';
    });
  }

  /**
   * Open the list-for-sale dialog for a specimen.
   * @param {string} instanceId
   */
  function listSpecimen(instanceId, kind) {
    if (!state.player) return;
    var safInst = sanitizeId(instanceId);
    state._listKind = (kind === 'rough' || kind === 'cut') ? kind : 'specimen';

    // Remove any existing listing modal
    var old = el('cfg-list-specimen-modal');
    if (old) old.remove();

    var modal = document.createElement('div');
    modal.id = 'cfg-list-specimen-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:9998;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.80);';
    modal.innerHTML = '<div style="width:min(340px,90vw);background:#09101a;border:1px solid rgba(255,215,0,0.3);border-radius:14px;padding:20px;">'
      + '<div style="font-size:14px;font-weight:700;color:#ffd700;margin-bottom:14px;">&#x1F3F7; List Specimen for Sale</div>'
      + '<div style="font-size:12px;color:#aaa;margin-bottom:6px;">Gold price (leave 0 to skip):</div>'
      + '<input id="cfg-ls-gold" class="cfg-input" type="number" min="0" placeholder="e.g. 500" style="margin-bottom:10px;"/>'
      + '<div style="font-size:12px;color:#aaa;margin-bottom:6px;">Energy price (leave 0 to skip):</div>'
      + '<input id="cfg-ls-okk" class="cfg-input" type="number" min="0" placeholder="e.g. 10" style="margin-bottom:14px;"/>'
      + '<div id="cfg-ls-err" style="color:#ff4444;font-size:11px;margin-bottom:8px;display:none;"></div>'
      + '<div style="display:flex;gap:8px;">'
      + '<button class="cfg-btn green" style="flex:1;padding:9px;" onclick="window.cfgGame._submitListSpecimen(\'' + safInst + '\')">&#x2713; List</button>'
      + '<button class="cfg-btn" style="flex:1;padding:9px;" onclick="document.getElementById(\'cfg-list-specimen-modal\').remove()">Cancel</button>'
      + '</div>'
      + '</div>';
    document.body.appendChild(modal);
  }

  function submitListSpecimen(instanceId) {
    var goldEl = el('cfg-ls-gold');
    var okkEl  = el('cfg-ls-okk');
    var errEl  = el('cfg-ls-err');
    var gp = goldEl ? parseInt(goldEl.value, 10) : 0;
    var op = okkEl  ? parseInt(okkEl.value,  10) : 0;
    if (errEl) errEl.style.display = 'none';
    if ((!gp || gp < 1) && (!op || op < 1)) {
      if (errEl) { errEl.textContent = 'Enter at least one valid price.'; errEl.style.display = 'block'; }
      return;
    }
    var body = { userId: state.player.userId, instanceId: instanceId, kind: state._listKind || 'specimen' };
    if (gp && gp >= 1) body.priceGold = gp;
    if (op && op >= 1) body.priceOKK  = op;
    apiPost('/specimens/list', body).then(function (data) {
      var m = el('cfg-list-specimen-modal');
      if (m) m.remove();
      showToast('Specimen listed! ' + (data.specimen ? data.specimen.name : ''), 'success');
      state._gemTabCache.specimenMarket = null; state._gemTabCache.rough = null; state._gemTabCache.cut = null; // invalidate market + gem caches
      renderSpecimensPanel('market');
    }).catch(function (e) {
      if (errEl) { errEl.textContent = e.message || 'Listing failed'; errEl.style.display = 'block'; }
    });
  }

  /**
   * Buy a specimen from the marketplace.
   * @param {string} instanceId
   * @param {string} currency 'gold'|'okk'
   */
  function buySpecimen(instanceId, currency) {
    if (!state.player) return;
    apiPost('/specimens/buy', { userId: state.player.userId, instanceId: instanceId, currency: currency }).then(function (data) {
      state.player.gold       = safeNum(data.goldBalance);
      state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Purchased!', 'success');
      state._gemTabCache.specimenMarket = null; state._gemTabCache.rough = null; state._gemTabCache.cut = null; // invalidate market + gem caches
      renderSpecimensPanel('market');
    }).catch(function (e) { showToast(e.message || 'Purchase failed', 'error'); });
  }

  /**
   * Remove a specimen listing.
   * @param {string} instanceId
   */
  function unlistSpecimen(instanceId) {
    if (!state.player) return;
    apiPost('/specimens/unlist', { userId: state.player.userId, instanceId: instanceId }).then(function () {
      showToast('Listing removed.', 'success');
      state._gemTabCache.specimenMarket = null; state._gemTabCache.rough = null; state._gemTabCache.cut = null; // invalidate market + gem caches
      renderSpecimensPanel('market');
    }).catch(function (e) { showToast(e.message || 'Failed to unlist', 'error'); });
  }

  /* =========================================================================
   *  TRAVEL PANEL
   * ========================================================================= */
  function renderTravelPanel() {
    var panel = el('cfg-travel-panel');
    if (!panel) return;
    var p         = state.player;
    var gold      = safeNum(p && p.gold);
    var curLoc    = (p && p.currentLocation) || state.currentLocation;
    var playerLvl = safeNum(p && p.level) || 1;
    var memberActive = isMemberActive(p && p.membership);
    var ts        = state.travelState;

    // ── In-transit banner ──────────────────────────────────────────────────────
    var inTransitBanner = '';
    if (ts && !_tripLive(ts)) { onTravelArrival(ts); return; }   // the trip is over — arrive (this re-renders the panel)
    if (ts && ts.arrivesAt) {
      var now      = Date.now();
      var arrivesAt = new Date(ts.arrivesAt).getTime();
      var totalMs  = (ts.travelMinutes || 1) * 60 * 1000;
      var remMs    = Math.max(0, arrivesAt - now);
      var pct      = Math.min(100, Math.round((1 - remMs / totalMs) * 100));
      var modeIcon = ts.mode === 'walk' ? '&#x1F6B6;' : ts.mode === 'fly' ? '&#x2708;&#xFE0F;' : '&#x1F697;';
      var modeLabel = ts.mode === 'walk' ? 'Walking' : ts.mode === 'fly' ? 'Flying' : 'Driving';
      inTransitBanner = '<div class="cfg-in-transit-banner">'
        + '<div style="display:flex;justify-content:space-between;align-items:center;">'
        + '<span style="color:#00dc96;font-weight:700;font-size:13px;">' + modeIcon + ' ' + modeLabel + ' to ' + escapeHtml(ts.destName || '') + '</span>'
        + '<button class="cfg-btn danger" style="font-size:10px;padding:3px 8px;" onclick="window.cfgGame._cancelJourney()">&#x1F6D1; Stop here</button>'
        + '</div>'
        + (ts.trailheadName ? '<div style="color:#aaa;font-size:11px;margin-top:3px;">&#x1F9ED; ' + escapeHtml(ts.trailheadName) + '</div>' : '')
        + '<div style="display:flex;justify-content:space-between;margin-top:6px;font-size:11px;color:#888;">'
        + '<span>Arrives in <span id="cfg-travel-eta" style="color:#00dc96;font-weight:700;">' + fmtCountdown(remMs) + '</span></span>'
        + '<span id="cfg-travel-pct">' + pct + '% of the way</span>'
        + '</div>'
        + '<div class="cfg-travel-progress"><div class="cfg-travel-progress-bar" id="cfg-travel-bar" style="width:' + pct + '%;"></div></div>'
        + '</div>';

    }

    // ── Destination row builder ────────────────────────────────────────────────
    function makeDestRow(dest) {
      var trail       = REAL_WORLD_TRAILS_CLIENT.find(function(t){ return t.destinationId === dest.id; });
      var canAffordDrive = gold >= dest.fuelCost;
      var isCurrent   = curLoc && curLoc.id === dest.id && !ts;
      var levelLocked = !memberActive && (dest.levelReq || 1) > playerLvl;
      var memberLocked = dest.memberOnly && !memberActive;
      var locked      = levelLocked || memberLocked;
      var isInTransit = ts && ts.destinationId === dest.id;
      var lockLabel = memberLocked
        ? '<span style="color:#ffd700;font-size:10px;">&#x1F451; Members Only</span>'
        : levelLocked
          ? '<span style="color:#f90;font-size:10px;">&#x1F512; Lv.' + dest.levelReq + '</span>'
          : '';
      var walkMin  = trail ? trail.walkMinutes : null;
      var driveMin = trail ? trail.driveMinutes : null;
      var trailTypeIcon = trail ? (TRAIL_TYPE_ICONS[trail.trailType] || '&#x1F9ED;') : '&#x1F9ED;';

      var trailInfo = trail
        ? '<div style="color:#888;font-size:10px;margin-top:2px;">'
          + trailTypeIcon + ' ' + escapeHtml(trail.trailheadName)
          + (walkMin ? ' &bull; &#x1F6B6; ' + walkMin + ' min free' : '')
          + (driveMin ? ' &bull; &#x1F697; ' + driveMin + ' min (' + dest.fuelCost + '&#x1F4B0;)' : '')
          + '</div>'
        : '<div style="color:#888;font-size:10px;margin-top:2px;">Cost: ' + dest.fuelCost + ' gold</div>';

      var btnHtml = '';
      if (isInTransit) {
        btnHtml = '<span style="color:#00dc96;font-size:11px;white-space:nowrap;">&#x23F3; En Route</span>';
      } else if (isCurrent) {
        btnHtml = '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;" onclick="window.cfgGame._locateDestination(\'' + sanitizeId(dest.id) + '\')">&#x1F4CD; Here</button>';
      } else if (locked) {
        btnHtml = '<span style="color:#888;font-size:11px;">&#x1F512; Locked</span>';
      } else {
        var walkBtn = trail
          ? '<button class="cfg-mode-btn walk" onclick="window.cfgGame._startJourney(\'' + sanitizeId(dest.id) + '\',\'walk\')">&#x1F6B6; Walk<br><span style="font-size:10px;font-weight:400;">' + (walkMin || '?') + ' min</span></button>'
          : '';
        var driveBtn = '<button class="cfg-mode-btn" style="' + (!canAffordDrive ? 'opacity:0.4;' : '') + '" ' + (!canAffordDrive ? 'disabled' : '') + ' onclick="window.cfgGame._startJourney(\'' + sanitizeId(dest.id) + '\',\'drive\')">&#x1F697; Drive<br><span style="font-size:10px;font-weight:400;">' + dest.fuelCost + '&#x1F4B0; &bull; ' + (driveMin || '?') + ' min</span></button>';
        btnHtml = '<div style="display:flex;gap:4px;min-width:140px;">' + walkBtn + driveBtn + '</div>';
      }

      return '<div class="cfg-trail-card">'
        + '<div style="display:flex;align-items:flex-start;gap:8px;">'
        + '<span class="cfg-trail-icon">' + dest.icon + '</span>'
        + '<div style="flex:1;min-width:0;">'
        + '<div style="color:' + (memberLocked ? '#ffd700' : locked ? '#f90' : '#ddd') + ';font-size:13px;font-weight:600;">'
        + dest.name
        + (lockLabel ? ' ' + lockLabel : '')
        + (isCurrent ? ' <span style="color:#00e0ff;font-size:10px;">&#x2022; HERE</span>' : '')
        + '</div>'
        + trailInfo
        + '</div>'
        + '<div style="flex-shrink:0;">' + btnHtml + '</div>'
        + '</div>'
        + '</div>';
    }

    var freeDestRows   = TRAVEL_DESTINATIONS_CLIENT.map(makeDestRow).join('');
    var memberDestRows = MEMBER_ONLY_DESTINATIONS_CLIENT.map(makeDestRow).join('');

    var memberBanner = memberActive
      ? '<div style="background:linear-gradient(90deg,rgba(255,215,0,0.15),rgba(255,180,0,0.08));border:1px solid rgba(255,215,0,0.4);border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:12px;color:#ffd700;">'
        + '&#x1F451; <strong>Member Active</strong> — All rivers unlocked &bull; +50% yield &bull; +25% XP &bull; 20% faster cooldowns &bull; idle income never stops &bull; ×2 daily check-in bonus'
        + '</div>'
      : '<div style="background:rgba(255,180,0,0.07);border:1px solid rgba(255,180,0,0.3);border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:12px;color:#f0c060;">'
        + '&#x1F451; <strong>Upgrade to Member</strong> to unlock all US &amp; global rivers, +50% yield, +25% XP, 20% faster cooldowns, idle income that keeps running for as long as you are a member (no daily check-ins), and ×2 check-in bonuses.<br>'
        + '<button class="cfg-btn" style="margin-top:6px;font-size:11px;padding:5px 14px;background:linear-gradient(90deg,#ffd700,#f0a000);color:#000;font-weight:700;"'
        + ' onclick="window.cfgGame._showPanel(\'profile\')">&#x2B50; View Membership Plans</button>'
        + '</div>';

    panel.innerHTML = '<div class="cfg-panel-header">'
      + '<span class="cfg-panel-title">&#x1F9ED; River Travel</span>'
      + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
      + '</div><div class="cfg-panel-body">'
      + inTransitBanner
      + memberBanner
      + '<div class="cfg-stat-row"><span>Gold Balance</span><span>' + fmtGold(gold) + ' &#x1F4B0;</span></div>'
      + '<div class="cfg-stat-row"><span>Current Location</span><span style="color:#00e0ff;">'
      + (curLoc ? escapeHtml(curLoc.name) : 'Starting Area (Clark Fork)') + '</span></div>'
      + '<div class="cfg-stat-row"><span>Your Level</span><span>Lv.' + playerLvl + '</span></div>'
      + _homeBaseSectionHtml()
      + _travelAnywhereHtml(memberActive)
      + '<div style="color:#888;font-size:11px;padding:6px 0 2px;">&#x1F6B6; <strong>Walk</strong> (free) or &#x1F697; <strong>Drive</strong> (costs gold but faster). '
      + 'All routes follow real-world trails — arrive and then pan/prospect at river plots!</div>'
      + '<div class="cfg-section-label">&#x1F4CD; Montana / Idaho Rivers</div>'
      + freeDestRows
      + '<div class="cfg-section-label" style="color:#ffd700;">&#x1F451; Members Only — US &amp; Global Rivers</div>'
      + memberDestRows
      + '</div>';
  }


  /* ── TRAVEL ANYWHERE ───────────────────────────────────────────────────────
   * Pick a spot on the map or the 3D globe, or give a direction and a distance.
   * The server works out the distance, time and cost to walk, drive or fly there
   * (POST /travel/quote) and moves you (POST /travel/go). Land can only be bought
   * inside your orange circle once you've arrived — members can buy anywhere. */
  var _TQ = null;   // last quote
  function _travelAnywhereHtml(member) {
    var dirs = [['0', 'North'], ['45', 'North-east'], ['90', 'East'], ['135', 'South-east'], ['180', 'South'], ['225', 'South-west'], ['270', 'West'], ['315', 'North-west']];
    return '<div class="cfg-section-label">&#x1F30D; Travel anywhere</div>'
      + '<div style="background:rgba(0,180,255,0.07);border:1px solid rgba(0,180,255,0.3);border-radius:8px;padding:9px 10px;margin-bottom:8px;font-size:12px;color:#cfe6ff;">'
      + (member ? '&#x1F451; <b>Members can buy land anywhere in the world.</b> Travel to explore and mine new ground.' : 'You can buy land inside your <b style="color:#ff9a3c">orange circle</b> around where you are. Travel to a new place to buy land there — or become a member to buy anywhere.')
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">'
      + '<button class="cfg-btn" style="font-size:11px;padding:6px 10px;" onclick="window.cfgGame._travelPickMap()">&#x1F4CD; Pick on the map</button>'
      + '<button class="cfg-btn" style="font-size:11px;padding:6px 10px;" onclick="window.cfgGame._travelPickGlobe()">&#x1F310; Pick on the globe</button>'
      + '<button class="cfg-btn" style="font-size:11px;padding:6px 10px;" onclick="window.tmOpenAtlas&&window.tmOpenAtlas(\'#localities\')">&#x1F48E; Browse the atlas</button></div>'
      + _mineralFinderHtml()
      + '<div style="display:flex;gap:6px;align-items:center;margin-top:8px;flex-wrap:wrap;">Go <select id="cfg-tq-dir" style="background:#1a1a2e;color:#fff;border:1px solid rgba(0,180,255,0.3);border-radius:6px;padding:5px;">'
      + dirs.map(function (d) { return '<option value="' + d[0] + '">' + d[1] + '</option>'; }).join('') + '</select>'
      + '<input id="cfg-tq-km" type="number" min="1" max="20000" value="50" style="width:80px;background:#1a1a2e;color:#fff;border:1px solid rgba(0,180,255,0.3);border-radius:6px;padding:5px;"> km'
      + '<button class="cfg-btn" style="font-size:11px;padding:6px 10px;" onclick="window.cfgGame._travelDir()">Get trip</button></div>'
      + '<div id="cfg-tq" style="margin-top:8px;">' + _travelQuoteHtml() + '</div></div>';
  }
  /* ── travel to a mineral: every real locality of a mineral (and its famous-locality specimens), nearest first ── */
  function _hereLatLng() { var p = state.player || {}, l = (state.currentLocation && typeof state.currentLocation.lat === 'number') ? state.currentLocation : (p.currentLocation && typeof p.currentLocation.lat === 'number' ? p.currentLocation : null);
    if (l) return [l.lat, l.lng]; try { var c = global.cfgMap.getCenter(); return [c.lat, c.lng]; } catch (_) { return [46.87, -113.99]; } }
  function _mineralFinderHtml() { var D = window.TMGemData; if (!D) return '';
    var names = D.list.map(function (e) { return e.name; }).concat(window.TMGemLoc ? window.TMGemLoc.list.map(function (v) { return v.name; }) : []);
    return '<div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(0,180,255,0.2)"><b style="color:#9fe8ff">&#x1F48E; Travel to a mineral</b>'
      + '<div style="color:#8aa;font-size:11px;margin:2px 0 6px">Pick a mineral or gem to see every real locality where it is found — nearest first — then plan the trip and buy plots there.</div>'
      + '<input id="cfg-tq-min" list="cfg-tq-minl" autocomplete="off" placeholder="e.g. emerald, fluorite, sapphire, Muzo…" style="width:100%;box-sizing:border-box;background:#1a1a2e;color:#fff;border:1px solid rgba(0,180,255,0.35);border-radius:8px;padding:8px;font-size:13px">'
      + '<datalist id="cfg-tq-minl">' + names.map(function (n) { return '<option value="' + escapeHtml(n) + '">'; }).join('') + '</datalist><div id="cfg-tq-minres" style="margin-top:6px"></div></div>'; }
  function _mineralFinderResults(q) { var D = window.TMGemData, LC = window.TMGemLoc; q = String(q || '').trim().toLowerCase(); if (!D || q.length < 2) return '';
    var here = _hereLatLng(), rows = [], seen = {};
    function km(a, b) { var x = (b - here[1]) * Math.PI / 180 * Math.cos((a + here[0]) / 2 * Math.PI / 180), y = (a - here[0]) * Math.PI / 180; return Math.sqrt(x * x + y * y) * 6371; }
    function add(name, place, lat, lng, art, extra) { var k = Math.round(lat * 10) + ',' + Math.round(lng * 10) + name; if (seen[k] || !isFinite(lat) || !isFinite(lng)) return; seen[k] = 1; rows.push({ name: name, place: place, lat: lat, lng: lng, art: art, extra: extra || '', km: km(lat, lng) }); }
    var hits = D.list.filter(function (e) { return e.name.toLowerCase().indexOf(q) >= 0 || (e.al || []).some(function (a) { return String(a).toLowerCase().indexOf(q) >= 0; }); });
    hits.slice(0, 12).forEach(function (e) { (e.locs || []).forEach(function (l) { add(e.name, l[0] + ', ' + ((D.geo && D.geo.CC[l[1]]) || l[1]), l[2], l[3], { name: e.name }); });
      (e.lv || []).forEach(function (v) { add(v.name, v.place, v.lat, v.lng, { specId: v.id, name: v.name }, '⭐ ×' + v.prem + ' premium'); }); });
    if (LC) LC.list.forEach(function (v) { if ((v.name + ' ' + v.place).toLowerCase().indexOf(q) >= 0) add(v.name, v.place, v.lat, v.lng, { specId: v.id, name: v.name }, '⭐ ×' + v.prem + ' premium'); });
    if (!rows.length) return '<div style="color:#888;font-size:11px">No localities found for “' + escapeHtml(q) + '”.</div>';
    rows.sort(function (a, b) { return a.km - b.km; });
    return '<div style="color:#8aa;font-size:10.5px;margin-bottom:3px">' + rows.length + ' localit' + (rows.length === 1 ? 'y' : 'ies') + ' · nearest first</div>' + rows.slice(0, 25).map(function (r) {
      return '<div style="display:flex;gap:6px;align-items:center;padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.06)">' + gArt(r.art, 30, '💎')
        + '<div style="flex:1;min-width:0;font-size:11.5px"><b style="color:#fff">' + escapeHtml(r.name) + '</b> <span style="color:#9be29b">' + escapeHtml(r.extra) + '</span><br><span style="color:#9ab">' + escapeHtml(r.place) + '</span> <span style="color:#677">· ' + Math.round(r.km).toLocaleString() + ' km</span></div>'
        + '<button class="cfg-btn" style="font-size:10.5px;padding:5px 7px" onclick="window.cfgGame._travelQuoteTo(' + r.lat + ',' + r.lng + ',' + escapeHtml(JSON.stringify(r.place.split(',')[0])) + ')">&#x1F9ED; Trip</button>'
        + '<button class="cfg-btn" style="font-size:10.5px;padding:5px 7px" onclick="window.tmFlyTo(' + r.lat + ',' + r.lng + ',11)">&#x1F4CD;</button></div>'; }).join(''); }
  document.addEventListener('input', function (ev) { if (ev.target && ev.target.id === 'cfg-tq-min') { var box = el('cfg-tq-minres'); if (box) box.innerHTML = _mineralFinderResults(ev.target.value); } });
  function travelTo(lat, lng, name) { closeAtlas(); try { var gv = document.getElementById('tmgv'); if (gv) gv.remove(); } catch (_) {} if (!state.player) { showLoginModal(); return; } _travelQuote({ lat: +lat, lng: +lng }, name || null); }
  global.tmTravelTo = travelTo;
  function _travelQuoteHtml() {
    var q = _TQ; if (!q) return '<div style="color:#888;font-size:11px;">Pick a place to see the distance, time and cost.</div>';
    var nm = q.to.name || (Math.abs(q.to.lat).toFixed(3) + '°' + (q.to.lat >= 0 ? 'N' : 'S') + ', ' + Math.abs(q.to.lng).toFixed(3) + '°' + (q.to.lng >= 0 ? 'E' : 'W'));
    var fmtMin = function (m) { return m >= 120 ? (Math.floor(m / 60) + ' h ' + (m % 60) + ' min') : (m + ' min'); };
    return '<div style="font-size:12px;"><b>' + escapeHtml(q.from.name) + '</b> &#x2192; <b>' + escapeHtml(nm) + '</b> &bull; ' + q.km.toLocaleString() + ' km' + (q.land ? '' : ' <span style="color:#f88">(open ocean)</span>') + '</div>'
      + '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">' + q.modes.map(function (m) {
        return '<button class="cfg-mode-btn" style="min-width:92px;' + (m.ok ? '' : 'opacity:0.4;') + '"' + (m.ok ? '' : ' disabled title="' + escapeHtml(m.why) + '"') + ' onclick="window.cfgGame._travelGo(\'' + m.mode + '\')">' + m.icon + ' ' + m.label
          + '<br><span style="font-size:10px;font-weight:400;">' + fmtMin(m.minutes) + ' &bull; ' + (m.cost ? m.cost.toLocaleString() + ' &#x1F4B0;' : 'free') + '</span>' + (m.ok ? '' : '<br><span style="font-size:9px;font-weight:400;color:#f99;">' + escapeHtml(m.why) + '</span>') + '</button>';
      }).join('') + '</div>' + (q.member ? '<div style="color:#ffd700;font-size:10px;margin-top:4px;">&#x1F451; Member price: travel costs 25% less</div>' : '');
  }
  function _travelQuote(body, name) {
    if (!state.player) { showLoginModal(); return; }
    var b = Object.assign({ userId: state.player.userId }, body);
    apiPost('/travel/quote', b).then(function (q) {
      if (name) q.to.name = name; _TQ = q; _TQ._body = body;
      showPanel('travel'); var box = el('cfg-tq'); if (box) box.innerHTML = _travelQuoteHtml();
      var map = global.cfgMap; if (map && typeof L !== 'undefined') {
        if (state._tqMarker) { try { map.removeLayer(state._tqMarker); } catch (_) {} }
        state._tqMarker = L.marker([q.to.lat, q.to.lng], { title: 'Travel here' }).addTo(map).bindTooltip('&#x1F9ED; ' + q.km.toLocaleString() + ' km', { permanent: false });
      }
    }).catch(function (e) { showToast(e.message || 'Could not plan that trip', 'error'); });
  }
  function travelPickMap() {
    if (!state.player) { showLoginModal(); return; }
    state._travelPick = true; hideAllPanels(); try { global.cfgMap.getContainer().style.cursor = 'crosshair'; } catch (_) {}
    showToast('&#x1F4CD; Tap anywhere on the map to plan a trip there (zoom out to see the world).', 'info');
  }
  function travelPickGlobe() {
    if (!state.player) { showLoginModal(); return; }
    var old = el('cfg-globe-travel'); if (old) old.remove();
    var m = document.createElement('div'); m.id = 'cfg-globe-travel';
    m.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.85);display:flex;flex-direction:column;padding:10px;';
    m.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:#9fd0ff;font-weight:700;padding:4px 4px 8px;">&#x1F310; Tap a place on the globe to travel there<span style="flex:1"></span><button class="cfg-btn" onclick="document.getElementById(\'cfg-globe-travel\').remove()">&#x2715; Close</button></div>'
      + '<iframe src="./globe.html?pick=travel" style="flex:1;border:0;border-radius:10px;background:#000;"></iframe>';
    document.body.appendChild(m);
  }
  global.addEventListener('message', function (e) {
    var d = e.data; if (!d || d.type !== 'tm-globe-pick' || !isFinite(d.lat) || !isFinite(d.lng)) return;
    var m = el('cfg-globe-travel'); if (m) m.remove();
    _travelQuote({ lat: d.lat, lng: d.lng }, d.name || '');
  });
  function travelDir() {
    var b = el('cfg-tq-dir'), k = el('cfg-tq-km'); var km = parseFloat(k && k.value);
    if (!isFinite(km) || km <= 0) { showToast('Enter a distance in km', 'error'); return; }
    _travelQuote({ bearing: +(b && b.value || 0), distanceKm: km });
  }
  function travelGo(mode) { travelGoP(mode).catch(function () {}); }
  // quote / pay & go for other screens (the 3D globe): the same server rules, returns promises
  function travelQuoteFor(lat, lng, name) { if (!state.player) { showLoginModal(); return Promise.reject(new Error('Sign in to plan a trip.')); }
    return apiPost('/travel/quote', { userId: state.player.userId, lat: +lat, lng: +lng }).then(function (q) { if (name) q.to.name = name; _TQ = q; _TQ._body = { lat: +lat, lng: +lng }; return q; }); }
  global.tmTravel = { quote: travelQuoteFor, go: function (mode) { return travelGoP(mode); },
    me: function () { var p = state.player; if (!p) return null; var l = state.currentLocation || p.currentLocation || null; return { member: isMemberActive(p.membership), gold: safeNum(p.gold), loc: l, travelling: state.travelState || null }; },
    show: function (lat, lng) { closeGlobe(); flyTo(lat, lng, 13); } };
  function travelGoP(mode) {
    var q = _TQ; if (!q || !state.player) return Promise.reject(new Error('Plan a trip first.'));
    return apiPost('/travel/go', Object.assign({ userId: state.player.userId, mode: mode, lat: q.to.lat, lng: q.to.lng, name: q.to.name || '' })).then(function (data) {
      state.player.gold = safeNum(data.goldBalance); state.player.currentLocation = data.currentLocation; state.currentLocation = data.currentLocation;
      if (data.buyRadiusKm) state.player.buyRadiusKm = data.buyRadiusKm;
      state.travelState = data.travelState; updateHUD(); saveSession(state.player); startTravelCountdown(data.travelState);
      _TQ = null; if (state._tqMarker) { try { global.cfgMap.removeLayer(state._tqMarker); } catch (_) {} state._tqMarker = null; }
      try { updateRadiusCircles(data.currentLocation.lat, data.currentLocation.lng); } catch (_) {}
      var map = global.cfgMap; if (map) map.setView([data.currentLocation.lat, data.currentLocation.lng], Math.max(8, Math.min(map.getZoom(), 12)));
      showToast(data.message || 'On your way!', 'success'); renderTravelPanel(); return data;
    }).catch(function (e) { showToast(e.message || 'Travel failed', 'error'); throw e; });
  }
  /* the 3D World Mineral Globe inside the game (so it can plan & pay for trips with your account) */
  function closeGlobe() { var g = document.getElementById('tm-globe-ov'); if (g) { g.style.display = 'none'; var f = g.querySelector('iframe'); if (f) f.src = 'about:blank'; } }
  function openGlobe(q) { var g = document.getElementById('tm-globe-ov');
    if (!g) { g = document.createElement('div'); g.id = 'tm-globe-ov'; g.style.cssText = 'position:fixed;inset:0;z-index:99980;background:#03050a;display:flex;flex-direction:column';
      g.innerHTML = '<div style="flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:max(6px,env(safe-area-inset-top)) 10px 6px;background:#0b1222;border-bottom:1px solid rgba(80,140,255,.3)"><b style="color:#ffd86b;font-size:14px">🌍 World Mineral Globe</b><button type="button" id="tm-globe-x" style="padding:7px 12px;border-radius:10px;border:1px solid #4f86ff;background:rgba(40,90,220,.25);color:#dfe9ff;font-weight:700;cursor:pointer">✕ Back to the game</button></div><iframe title="World Mineral Globe" style="flex:1;width:100%;border:0;background:#03050a"></iframe>';
      document.body.appendChild(g); g.querySelector('#tm-globe-x').onclick = closeGlobe; }
    g.querySelector('iframe').src = './globe.html?embed=1' + (q ? '&' + String(q).replace(/^[?&]/, '') : ''); g.style.display = 'flex'; }
  global.tmOpenGlobe = openGlobe; global.tmCloseGlobe = closeGlobe;
  /* 🛰️ God's Eye View (godseye.html): the real Earth, photoreal, with every plot on it — a gold energy boundary
     around the plot you open, all neighbouring player plots outlined. World mode shows every claim on Earth. */
  function closeGodsEye() { var g = document.getElementById('tm-gev-ov'); if (g) { g.style.display = 'none'; var f = g.querySelector('iframe'); if (f) f.src = 'about:blank'; } }
  function openGodsEye(plotId) {
    // God's Eye View streams photoreal terrain, 3D buildings and thousands of trees — too heavy for phones and
    // tablets (the browser runs out of memory and reloads the page), so it is a desktop feature.
    if (document.documentElement.classList.contains('tm-mobile')) { showToast('🛰️ God\'s Eye View is available on a computer — it needs more graphics power than phones and tablets have.', 'info', 5000); return; }
    var g = document.getElementById('tm-gev-ov');
    if (!g) { g = document.createElement('div'); g.id = 'tm-gev-ov'; g.style.cssText = 'position:fixed;inset:0;z-index:99985;background:#000;display:flex';
      g.innerHTML = '<iframe title="God\'s Eye View" allow="fullscreen" style="flex:1;width:100%;border:0;background:#000"></iframe>';
      document.body.appendChild(g); }
    var uid = state.player && state.player.userId ? '&uid=' + encodeURIComponent(state.player.userId) : '';
    g.querySelector('iframe').src = './godseye.html?' + (plotId ? 'plot=' + encodeURIComponent(plotId) : 'world=1') + uid;
    g.style.display = 'flex';
  }
  window.addEventListener('message', function (ev) {
    // SECURITY: only messages from our own God's Eye iframe, same origin; it can close itself or open a plot PANEL — nothing else
    var g = document.getElementById('tm-gev-ov'), f = g && g.querySelector('iframe');
    if (!f || ev.source !== f.contentWindow || ev.origin !== location.origin) return;
    var m = ev.data; if (!m || !m.gev) return;
    if (m.action === 'close') closeGodsEye();
    else if (m.action === 'open' && /^CFG-(-?\d+)-(-?\d+)$/.test(String(m.plotId || ''))) { closeGodsEye(); try { openPlotById(String(m.plotId)); } catch (_) {} }
  });
  global.tmOpenGodsEye = openGodsEye; global.tmCloseGodsEye = closeGodsEye;
  document.addEventListener('click', function (ev) { var a = ev.target && ev.target.closest ? ev.target.closest('a[href^="godseye.html"],a[href^="./godseye.html"]') : null; if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
    var h = a.getAttribute('href') || '', m = /plot=([^&]+)/.exec(h); ev.preventDefault(); ev.stopPropagation(); openGodsEye(m ? decodeURIComponent(m[1]) : null); }, true);
  document.addEventListener('click', function (ev) { var a = ev.target && ev.target.closest ? ev.target.closest('a[href^="globe.html"],a[href^="./globe.html"]') : null; if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
    var h = a.getAttribute('href') || '', qi = h.indexOf('?'); ev.preventDefault(); ev.stopPropagation(); openGlobe(qi >= 0 ? h.slice(qi + 1) : ''); }, true);

  /* ── HOME BASE ──────────────────────────────────────────────────────────────
   * Every player starts at Clark Fork and travels to mines around the world.
   * Optionally, a player can pin ONE real-world Home Base from their device GPS.
   * It is shown on the map (🏠), is one tap away from anywhere, and is saved to
   * the player's Supabase mirror so it follows them across devices.
   * It can be moved once every HOME_BASE_MOVE_DAYS. */
  var HOME_BASE_KEY        = 'tm_home_base';
  var HOME_BASE_MOVE_DAYS  = 30;
  function _homeBase() {
    if (state.player && state.player.homeBase && isFinite(state.player.homeBase.lat)) return state.player.homeBase;
    try {
      var hb = JSON.parse(localStorage.getItem(HOME_BASE_KEY + '_' + (state.player && state.player.userId)) || 'null');
      if (hb && isFinite(hb.lat) && isFinite(hb.lng)) { if (state.player) state.player.homeBase = hb; return hb; }
    } catch (_) {}
    return null;
  }
  function _saveHomeBase(hb) {
    if (!state.player) return;
    state.player.homeBase = hb;
    try { localStorage.setItem(HOME_BASE_KEY + '_' + state.player.userId, JSON.stringify(hb)); } catch (_) {}
    try { saveSession(state.player); } catch (_) {}
    sbSaveState();
  }
  function _homeBaseSectionHtml() {
    var hb = _homeBase();
    var html = '<div class="cfg-section-label">&#x1F3E0; Home Base</div>';
    if (!hb) {
      return html + '<div style="color:#aaa;font-size:11px;margin-bottom:6px;">Your Home Base is your <b>real-world location</b>. You can always buy land within your orange buy radius around it. '
        + 'It\'s set once from your device\'s location and only moves if you stay somewhere else for 7 days.</div>'
        + '<button class="cfg-btn green" style="width:100%;padding:9px;margin-bottom:8px;" onclick="window.cfgGame._setHomeBase()">&#x1F4CD; Use My Location as Home Base</button>';
    }
    return html
      + '<div class="cfg-stat-row"><span>Location</span><span style="font-size:11px;">' + escapeHtml(hb.place || hb.name || (hb.lat.toFixed(3) + ', ' + hb.lng.toFixed(3))) + '</span></div>'
      + (state._homeAwayDays != null ? '<div style="font-size:10px;color:#ffb36b;margin:2px 0">You\'ve been away from home — your Home Base moves here in ' + state._homeAwayDays + ' day(s) if you stay.</div>' : '')
      + '<div style="font-size:10px;color:#888;margin:2px 0 6px">Set from your device\'s location. It moves automatically only after 7 days somewhere else.</div>'
      + '<button class="cfg-btn green" style="width:100%;padding:8px;margin-bottom:8px;" onclick="window.cfgGame._goHomeBase()">&#x1F3E0; Go to Home Base</button>';
  }
  // Send the device's real location to the server (it decides whether the Home Base is set / moves).
  function reportHomeLocation(interactive) {
    if (!state.player || !navigator.geolocation) { if (interactive) showToast('Location is not available on this device.', 'error'); return; }
    if (interactive) showToast('\uD83D\uDCCD Finding your location\u2026', 'info', 8000);
    navigator.geolocation.getCurrentPosition(function (pos) {
      apiPost('/home-base/report', { userId: state.player.userId, lat: pos.coords.latitude, lng: pos.coords.longitude }).then(function (r) {
        if (!r || !r.homeBase) return;
        var hb = Object.assign({}, _homeBase() || {}, r.homeBase); state.player.homeBase = hb; state.player.buyRadiusKm = r.buyRadiusKm || state.player.buyRadiusKm;
        state._homeAwayDays = r.awayDaysLeft;
        try { localStorage.setItem(HOME_BASE_KEY + '_' + state.player.userId, JSON.stringify(hb)); } catch (_) {}
        _renderHomeBaseMarker(); _nameHomeBase(hb);
        if (r.set) showToast('\uD83C\uDFE0 Home Base set to your location — you can buy land around it.', 'success', 5000);
        else if (r.moved) showToast('\uD83C\uDFE0 You\'ve been here 7 days — your Home Base has moved here.', 'success', 6000);
        else if (interactive) showToast('\uD83C\uDFE0 Home Base: ' + (hb.place || 'set'), 'info');
        try { var loc = state.currentLocation || state.player.currentLocation; if (loc) updateRadiusCircles(loc.lat, loc.lng); renderTravelPanel(); } catch (_) {}
      }).catch(function (e) { if (interactive) showToast(e.message || 'Could not save your Home Base', 'error'); });
    }, function (err) {
      if (interactive) showToast('Could not get your location' + (err && err.message ? ' (' + err.message + ')' : '') + '. Allow location access and try again.', 'error', 6000);
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  }
  function setHomeBase() { if (!state.player) { showLoginModal(); return; } reportHomeLocation(true); }
  // quietly keep the Home Base up to date when the player has already allowed location access
  setTimeout(function autoHome() {
    if (!state.player) { setTimeout(autoHome, 5000); return; }
    try { if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'geolocation' }).then(function (q) { if (q.state === 'granted') reportHomeLocation(false); }).catch(function () {}); } catch (_) {}
  }, 6000);
  /** Give the home base a real place name ("Bloomington, Indiana") from OpenStreetMap. */
  function _nameHomeBase(hb) {
    if (!hb || hb.place) return;
    fetch('https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&lat=' + hb.lat + '&lon=' + hb.lng, { headers: { 'Accept-Language': 'en' } })
      .then(function (r) { return r.json(); }).then(function (j) {
        var a = (j && j.address) || {};
        var town = a.city || a.town || a.village || a.hamlet || a.county || '';
        var region = a.state || a.region || a.country || '';
        var place = [town, region].filter(Boolean).join(', ');
        if (!place) return;
        hb.place = place; hb.name = '\uD83C\uDFE0 Home — ' + place;
        _saveHomeBase(hb); try { renderTravelPanel(); } catch (_) {}
      }).catch(function () {});
  }
  function goHomeBase() {
    var hb = _homeBase();
    var map = global.cfgMap;
    if (!hb || !map) { showToast('Set a Home Base first (Travel tab).', 'error'); return; }
    // You're now at home — the current location follows you (no longer "Clark Fork")
    var loc = { id: 'home_base', name: hb.place ? ('Home — ' + hb.place) : (hb.name || 'Home Base'), lat: hb.lat, lng: hb.lng, arrivedAt: new Date().toISOString() };
    state.currentLocation = loc; if (state.player) { state.player.currentLocation = loc; try { saveSession(state.player); } catch (_) {} }
    if (state.player) apiPost('/location/home', { userId: state.player.userId }).catch(function () {});
    updateRadiusCircles(hb.lat, hb.lng);
    _nameHomeBase(hb);
    hideAllPanels();
    map.setView([hb.lat, hb.lng], Math.max(map.getZoom(), 16));
    _renderHomeBaseMarker();
    showToast('\uD83C\uDFE0 Welcome home!', 'success');
  }
  function _renderHomeBaseMarker() {
    var map = global.cfgMap, hb = _homeBase();
    if (!map || typeof L === 'undefined' || !L.marker) return;
    if (state._homeMarker) { try { map.removeLayer(state._homeMarker); } catch (_) {} state._homeMarker = null; }
    if (!hb) return;
    var icon = L.divIcon({ className: 'tm-home-icon', html: '<div style="font-size:26px;line-height:26px;filter:drop-shadow(0 1px 3px #000);">&#x1F3E0;</div>', iconSize: [28, 28], iconAnchor: [14, 26] });
    state._homeMarker = L.marker([hb.lat, hb.lng], { icon: icon, zIndexOffset: 900, title: 'Your Home Base' })
      .bindTooltip('\uD83C\uDFE0 Your Home Base', { direction: 'top' }).addTo(map);
  }

  // Trail type → display icon (module-level constant to avoid recreating per render)
  var TRAIL_TYPE_ICONS = {
    paved_path   : '&#x1F6B6;',
    gravel_road  : '&#x1F697;',
    gravel_path  : '&#x1F6B6;',
    forest_trail : '&#x1F3D5;&#xFE0F;',
    rough_4x4    : '&#x1F9F1;',
  };

  /** Start a journey to a destination. mode = 'walk' (free, slower) or 'drive' (costs gold, faster). */
  function startJourney(destinationId, mode) {
    if (!state.player) { showLoginModal(); return; }
    mode = mode || 'drive';

    var dest = ALL_DESTINATIONS_CLIENT.find(function(d){ return d.id === destinationId; });
    if (!dest) { showToast('Unknown destination', 'error'); return; }

    var trail = REAL_WORLD_TRAILS_CLIENT.find(function(t){ return t.destinationId === destinationId; });
    var travelMin = (mode === 'walk')
      ? (trail ? trail.walkMinutes : 20)
      : (trail ? trail.driveMinutes : Math.ceil(dest.fuelCost / 5));

    var modeLabel = mode === 'walk' ? 'walk (free, ' + travelMin + ' min)' : 'drive (' + dest.fuelCost + ' gold, ' + travelMin + ' min)';
    if (!confirm('Travel to ' + dest.name + ' by ' + modeLabel + '?')) return;

    apiPost('/travel', { userId: state.player.userId, destinationId: destinationId, mode: mode }).then(function(data) {
      state.player.gold             = safeNum(data.goldBalance);
      state.player.currentLocation  = data.currentLocation;
      state.currentLocation         = data.currentLocation;
      updateHUD();
      saveSession(state.player);

      // Store travel state
      if (data.travelState) {
        state.travelState = data.travelState;
        saveSession(state.player);
        startTravelCountdown(data.travelState);
      }

      // Pan map to trailhead (walk) or destination (drive)
      var map = global.cfgMap;
      if (map) {
        if (mode === 'walk' && trail) {
          map.setView([trail.trailheadLat, trail.trailheadLng], 15);
        } else if (dest.lat && dest.lng) {
          map.setView([dest.lat, dest.lng], 14);
        }
      }

      // Show trail on map
      if (trail) renderTrailOnMap(trail, mode);

      var msg = mode === 'walk'
        ? '&#x1F6B6; Walking to ' + dest.name + ' — arrives in ' + travelMin + ' min!'
        : '&#x1F697; Driving to ' + dest.name + ' — arrives in ' + travelMin + ' min!';
      showToast(msg, 'success');
      renderTravelPanel();
    }).catch(function(e) { showToast(e.message || 'Travel failed', 'error'); });
  }

  /** Legacy wrapper — kept for backward compatibility; defaults to drive mode. */
  function travelTo(destinationId) {
    startJourney(destinationId, 'drive');
  }

  /** Cancel an active journey. */
  function cancelJourney() {
    if (!state.travelState) return;
    if (!confirm('Stop the trip here? You\'ll stay where you are on the way right now (fuel already spent is not refunded).')) return;
    var ts0 = state.travelState, here = _tripPos(ts0);
    state.travelState = null;
    if (state._travelTimer) { clearInterval(state._travelTimer); state._travelTimer = null; }
    clearTrailFromMap(); _travelUiClear();
    if (here && here.lat != null) _placeMe(here.lat, here.lng, false);   // show it straight away; the server confirms the exact spot
    if (state.player) apiPost('/travel/cancel', { userId: state.player.userId }).then(function (r) {
      if (r && r.currentLocation) { state.currentLocation = r.currentLocation; state.player.currentLocation = r.currentLocation; if (r.buyRadiusKm) state.player.buyRadiusKm = r.buyRadiusKm;
        _placeMe(r.currentLocation.lat, r.currentLocation.lng, true); saveSession(state.player); }
      showToast(r && r.message || '🛑 Trip stopped.', 'info');
      if (state.activePanel === 'travel') renderTravelPanel(); refreshOpenPanel();
    }).catch(function (e) { showToast((e && e.message) || 'Could not stop the trip', 'error'); });
    renderTravelPanel();
  }

  /** Pan the Leaflet map to the destination matching a destination ID. */
  function locateDestination(destinationId) {
    var dest = ALL_DESTINATIONS_CLIENT.find(function(d){ return d.id === destinationId; });
    if (!dest || !global.cfgMap) return;
    global.cfgMap.setView([dest.lat, dest.lng], 14);
    hideAllPanels();
  }

  /** Render a trail polyline on the Leaflet map during travel. */
  function renderTrailOnMap(trail, mode) {
    var map = global.cfgMap;
    if (!map || typeof L === 'undefined') return;
    clearTrailFromMap();
    if (!state.trailLayer) {
      state.trailLayer = L.layerGroup().addTo(map);
    }
    if (!trail || !trail.waypoints || !trail.waypoints.length) return;

    var color  = mode === 'walk' ? '#00dc96' : '#ffaa00';
    var dash   = mode === 'walk' ? '6,4' : null;
    var opts   = { color: color, weight: 4, opacity: 0.85 };
    if (dash) opts.dashArray = dash;
    var poly = L.polyline(trail.waypoints, opts);
    state.trailLayer.addLayer(poly);

    // Trailhead marker
    var thIcon = L.divIcon({
      className: 'cfg-player-marker',
      html: '<div class="cfg-pm-inner"><span class="cfg-pm-icon">&#x1F9ED;</span>'
          + '<span class="cfg-pm-label">' + escapeHtml(trail.trailheadName.split('—')[0].trim()) + '</span></div>',
      iconSize: [1, 1], iconAnchor: [0, 0],
    });
    state.trailLayer.addLayer(L.marker([trail.trailheadLat, trail.trailheadLng], { icon: thIcon }));

    // Water access marker
    var waIcon = L.divIcon({
      className: 'cfg-player-marker',
      html: '<div class="cfg-pm-inner"><span class="cfg-pm-icon">&#x1F30A;</span>'
          + '<span class="cfg-pm-label">River Access</span></div>',
      iconSize: [1, 1], iconAnchor: [0, 0],
    });
    state.trailLayer.addLayer(L.marker([trail.waterAccessLat, trail.waterAccessLng], { icon: waIcon }));

    // Fit map to trail bounds
    try {
      map.fitBounds(poly.getBounds(), { padding: [40, 40], maxZoom: 16 });
    } catch(e) {}
  }

  /** Remove the active trail polyline + markers from the map. */
  function clearTrailFromMap() {
    if (state.trailLayer) {
      state.trailLayer.clearLayers();
    }
  }

  /** Begin the client-side travel countdown timer. Updates the Travel panel in real-time. */
  function startTravelCountdown(ts) {
    if (state._travelTimer) { clearInterval(state._travelTimer); state._travelTimer = null; }
    if (!ts || !ts.arrivesAt) return;
    if (!_tripLive(ts)) { onTravelArrival(ts); return; }
    _travelUi(ts, new Date(ts.arrivesAt).getTime() - Date.now(), 0);

    state._travelTimer = setInterval(function() {
      var arrivesAt = new Date(ts.arrivesAt).getTime();
      var remMs = arrivesAt - Date.now();

      // Update in-panel ETA + progress bar without full re-render
      var etaEl = el('cfg-travel-eta');
      var barEl = el('cfg-travel-bar');
      var totalMs = (ts.travelMinutes || 1) * 60 * 1000;
      var pct = Math.min(100, Math.round((1 - Math.max(0, remMs) / totalMs) * 100));
      if (etaEl) etaEl.textContent = remMs > 0 ? fmtCountdown(remMs) : 'Arrived!';
      if (barEl) barEl.style.width = pct + '%';
      var pctEl = el('cfg-travel-pct'); if (pctEl) pctEl.textContent = pct + '% of the way';
      if (remMs > 0) _travelUi(ts, remMs, pct);

      if (remMs <= 0) {
        clearInterval(state._travelTimer);
        state._travelTimer = null;
        onTravelArrival(ts);
      }
    }, 1000);
  }

  /** Called when the travel countdown reaches zero — finalises arrival. */
  function onTravelArrival(ts) {
    if (!ts || ts._arrived) { if (state.travelState === ts) state.travelState = null; return; }
    ts._arrived = true;
    if (state._travelTimer) { clearInterval(state._travelTimer); state._travelTimer = null; }
    var destName = (ts && ts.destName) || 'destination';
    clearTrailFromMap(); _travelUiClear();

    // Confirm arrival with backend (non-critical — fire-and-forget)
    if (ts && ts.destinationId && state.player) {
      apiPost('/travel/arrive', { userId: state.player.userId, destinationId: ts.destinationId })
        .then(function(data) {
          if (data.goldBalance !== undefined) {
            state.player.gold = safeNum(data.goldBalance);
            updateHUD();
            saveSession(state.player);
          }
        }).catch(function() {});
    }

    if (state.travelState === ts) state.travelState = null;

    // Where you are now: the trip's destination
    var dest = ALL_DESTINATIONS_CLIENT.find(function(d){ return d.id === ts.destinationId; });
    var lat = isFinite(ts.destLat) ? +ts.destLat : dest && dest.lat, lng = isFinite(ts.destLng) ? +ts.destLng : dest && dest.lng;
    if (lat != null && state.player) {
      var cl = state.currentLocation || {};
      if (!(Math.abs((cl.lat || 0) - lat) < 1e-4 && Math.abs((cl.lng || 0) - lng) < 1e-4)) { state.currentLocation = { id: ts.destinationId, name: destName, lat: lat, lng: lng, arrivedAt: new Date().toISOString() }; state.player.currentLocation = state.currentLocation; }
    }
    var inMine = !!(document.body && document.body.classList.contains('cfg-mine3d-open'));
    if (lat != null) _placeMe(lat, lng, !inMine);   // on the 2D map; don't move the map under a 3D mine
    _arrivalPopup(destName, inMine);
    if (state.activePanel === 'travel') renderTravelPanel(); else refreshOpenPanel();
  }

  /* ── (2026-10-16) live trip helpers: is the trip still going, where are you on the way, the floating trip bar, "you are here" ── */
  function _tripLive(ts) { return !!(ts && ts.arrivesAt && !ts._arrived && new Date(ts.arrivesAt).getTime() > Date.now()); }
  function _tripPos(ts) {
    if (!ts) return null; var t0 = Date.parse(ts.startedAt), t1 = Date.parse(ts.arrivesAt), f = (t1 > t0) ? Math.max(0, Math.min(1, (Date.now() - t0) / (t1 - t0))) : 1;
    var dest = ALL_DESTINATIONS_CLIENT.find(function (d) { return d.id === ts.destinationId; });
    var bLat = isFinite(ts.destLat) ? +ts.destLat : dest && dest.lat, bLng = isFinite(ts.destLng) ? +ts.destLng : dest && dest.lng;
    var a = ts.from && isFinite(ts.from.lat) ? ts.from : null; if (bLat == null) return null; if (!a) return { f: f, lat: bLat, lng: bLng };
    return { f: f, lat: a.lat + (bLat - a.lat) * f, lng: a.lng + (bLng - a.lng) * f };
  }
  /** Move the "you are here" pin + buy-radius circles; optionally fly the 2D map there. */
  function _placeMe(lat, lng, pan) {
    try { updateRadiusCircles(lat, lng); } catch (_) {}
    var map = global.cfgMap; if (pan && map) { try { map.setView([lat, lng], Math.max(map.getZoom(), 13)); } catch (_) {} }
  }
  /** Floating trip bar on the map (tap → Travel panel) + a moving traveller pin, while a trip is under way. */
  function _travelUi(ts, remMs, pct) {
    var t0 = Date.parse(ts.startedAt), t1 = Date.parse(ts.arrivesAt); if (t1 > t0) pct = Math.max(0, Math.min(100, Math.round((Date.now() - t0) / (t1 - t0) * 100)));
    var icon = ts.mode === 'walk' ? '\uD83D\uDEB6' : ts.mode === 'fly' ? '\u2708\uFE0F' : '\uD83D\uDE97';
    var pill = el('cfg-trip-pill');
    if (!pill) { pill = document.createElement('div'); pill.id = 'cfg-trip-pill';
      pill.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 92px);z-index:9000;min-width:220px;max-width:min(92vw,360px);padding:7px 11px 8px;border-radius:12px;background:rgba(6,20,26,.92);border:1px solid rgba(0,220,150,.5);color:#dff;font:12px system-ui;box-shadow:0 4px 18px rgba(0,0,0,.5);cursor:pointer';
      pill.onclick = function () { showPanel('travel'); }; document.body.appendChild(pill); }
    pill.style.display = (document.body.classList.contains('cfg-mine3d-open')) ? 'none' : '';
    pill.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px"><b style="color:#00dc96;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + icon + ' ' + escapeHtml(ts.destName || 'Travelling') + '</b><span style="white-space:nowrap">' + fmtCountdown(remMs) + ' left</span></div>'
      + '<div style="height:6px;border-radius:4px;background:rgba(255,255,255,.12);margin-top:5px;overflow:hidden"><div style="height:100%;width:' + pct + '%;background:linear-gradient(90deg,#00dc96,#00aaff);transition:width 1s linear"></div></div>';
    var map = global.cfgMap, at = _tripPos(ts);
    if (map && typeof L !== 'undefined' && at && at.lat != null) {
      if (!state._tripMarker) state._tripMarker = L.marker([at.lat, at.lng], { interactive: false, zIndexOffset: 1000, icon: L.divIcon({ className: 'cfg-player-marker', html: '<div class="cfg-pm-inner"><span class="cfg-pm-icon">' + icon + '</span><span class="cfg-pm-label">You (' + pct + '%)</span></div>', iconSize: [1, 1], iconAnchor: [0, 0] }) }).addTo(map);
      else { state._tripMarker.setLatLng([at.lat, at.lng]); var lb = state._tripMarker.getElement && state._tripMarker.getElement(); lb = lb && lb.querySelector('.cfg-pm-label'); if (lb) lb.textContent = 'You (' + pct + '%)'; }
    }
  }
  function _travelUiClear() {
    var p = el('cfg-trip-pill'); if (p) p.remove();
    if (state._tripMarker) { try { state._tripMarker.remove(); } catch (_) {} state._tripMarker = null; }
  }
  /** "You have arrived" — a popup in the middle of the screen. */
  function _arrivalPopup(name, inMine) {
    var o = el('cfg-arrive-pop'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'cfg-arrive-pop';
    o.style.cssText = 'position:fixed;inset:0;z-index:100400;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);padding:16px';
    o.innerHTML = '<div style="width:min(340px,100%);text-align:center;padding:18px 16px;border-radius:16px;background:linear-gradient(160deg,#0d2a22,#0a1420);border:1px solid rgba(0,220,150,.6);color:#e9fff6;font-family:system-ui;box-shadow:0 10px 40px rgba(0,0,0,.6)">'
      + '<div style="font-size:38px">\uD83C\uDFAF</div><div style="font:800 18px system-ui;color:#00dc96;margin:4px 0">You have arrived!</div>'
      + '<div style="font-size:14px;margin-bottom:6px">' + escapeHtml(name) + '</div>'
      + '<div style="font-size:12px;color:#9cc;margin-bottom:12px">' + (inMine ? 'Your map location has moved here. You\'ll see it when you leave the mine.' : 'Your pin and buy radius are on the map now. Time to prospect!') + '</div>'
      + '<button class="cfg-btn green" style="width:100%;padding:9px;font-weight:800">OK</button></div>';
    document.body.appendChild(o);
    var close = function () { o.remove(); }; o.querySelector('button').onclick = close; o.addEventListener('click', function (e) { if (e.target === o) close(); });
    setTimeout(function () { if (o.isConnected) close(); }, 12000);
  }

  /* =========================================================================
   *  DRONES PANEL — 49er Scout Drones (RC Boats + Aerial Drones)
   * ========================================================================= */
  var _DRONE_TTL_MS = 30 * 1000; // 30-second cache

  var _DRONE_POTENTIAL_COLORS = { very_high: '#ffd700', high: '#32cd32', medium: '#ffa500', low: '#888', neutral: '#aaa' };

  var _DRONE_NAMES = {
    scout_boat_basic:      '49er Scout Boat',
    scout_boat_sonar:      'Side-Scan Sonar Boat',
    scout_boat_livescope:  'LiveScope Pro Boat',
    aerial_drone_basic:    '49er Aerial Scout',
    aerial_drone_pro:      'Photogrammetry Drone',
    hybrid_terrain_drone:  'All-Terrain Hybrid Drone',
  };

  var _DRONE_ICONS = {
    scout_boat_basic:      '&#x1F6E5;&#xFE0F;',
    scout_boat_sonar:      '&#x1F4E1;',
    scout_boat_livescope:  '&#x1F3AF;',
    aerial_drone_basic:    '&#x1F681;',
    aerial_drone_pro:      '&#x1F6F8;',
    hybrid_terrain_drone:  '&#x1F916;',
  };

  function renderDronesPanel() {
    var panel = el('cfg-drones-panel');
    if (!panel) return;
    var p = state.player;
    if (!p) return;

    var NOW = Date.now();
    var isCacheFresh = state._dronesTs && (NOW - state._dronesTs) < _DRONE_TTL_MS && state._dronesData;

    var dataPromise = isCacheFresh
      ? Promise.resolve(state._dronesData)
      : apiGet('/drones?userId=' + p.userId);

    if (!isCacheFresh) {
      panel.innerHTML = '<div class="cfg-panel-header">'
        + '<span class="cfg-panel-title">&#x1F6F8; 49er Scout Drones</span>'
        + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
        + '</div><div class="cfg-panel-body">'
        + '<div style="text-align:center;color:#888;padding:16px;"><span class="cfg-spinner"></span> Loading...</div>'
        + '</div>';
    }

    dataPromise.then(function (data) {
      state._dronesTs   = Date.now();
      state._dronesData = data;
      var bodyEl = panel.querySelector('.cfg-panel-body');
      if (!bodyEl) return;

      var catalog  = data.catalog  || [];
      var upgrades = data.upgrades || [];
      var owned    = data.owned    || [];
      // only drones still out (or back and waiting to report) — finished / recalled missions are history
      var missions = (data.activeMissions || []).concat(data.readyMissions || []).filter(function (m, i, a) { return (m.status === 'active' || m.status === 'ready') && a.findIndex(function (x) { return x.missionId === m.missionId; }) === i; });
      var gold     = safeNum(p && p.gold);
      var level    = (p && p.level) || 1;

      // ── Intro blurb ──────────────────────────────────────────────────────
      var intro = '<div style="background:rgba(0,180,255,0.08);border:1px solid rgba(0,180,255,0.25);'
        + 'border-radius:10px;padding:12px 14px;margin-bottom:14px;">'
        + '<div style="font-size:20px;margin-bottom:4px;">&#x1F6E5;&#xFE0F; &#x1F681; &#x1F916;</div>'
        + '<div style="color:#00b4ff;font-size:13px;font-weight:700;margin-bottom:4px;">49er Scout Drones — Advanced River Intelligence</div>'
        + '<div style="color:#aaa;font-size:11px;line-height:1.5;">'
        + 'Deploy RC scout boats with side-scan sonar to classify river substrate — spot bedrock crevices, '
        + 'clay layers, boulder shadow deposits, and cobble&#x2192;gravel transitions that indicate where gold drops out of flow. '
        + 'Launch aerial drones to capture channel morphology: inside bend bars, paleochannel scars, riffle-pool sequences, and log jam deflection zones. '
        + 'Use those real mineral and terrain clues to scout your most valuable plots, choose where to travel next, and identify the best nearby claims to buy.'
        + '</div></div>';

      // ── Claim Agent licence card (loaded separately) ──────────────────────
      intro += '<div id="cfg-agent-card"></div>';
      apiGet('/drones/agent?userId=' + encodeURIComponent(p.userId)).then(function (ag) { var c = el('cfg-agent-card'); if (c && ag && ag.agent) c.innerHTML = _agentCardHtml(ag.agent, ag.level || level); }).catch(function () {});

      // ── Active / ready missions ───────────────────────────────────────────
      var missionHtml = '';
      if (missions.length > 0) {
        missionHtml = '<div class="cfg-section-label">&#x1F4E1; Active Missions</div>';
        missions.forEach(function (m) {
          var droneName = _getDroneName(m.droneId);
          var droneIcon = _getDroneIcon(m.droneId);
          var msLeft    = Math.max(0, new Date(m.endsAt).getTime() - Date.now());
          var isReady   = m.status === 'ready' || msLeft <= 0;   // the timer ran out → it's back, collect the report
          // live flight stats (bug report 2026-10-18): progress, battery, distance flown, area scanned, refund if recalled now
          var _t0 = new Date(m.startedAt).getTime() || Date.now(), _t1 = new Date(m.endsAt).getTime() || Date.now(), _f = Math.max(0, Math.min(1, (Date.now() - _t0) / Math.max(1, _t1 - _t0)));
          var _r = m.scanRadiusKm || 0.3, _route = 2 * Math.PI * _r * 3, _refund = Math.floor((m.arayaCost || 0) * (1 - _f) * 100) / 100;
          var liveHtml = isReady ? '<div style="font-size:11px;color:#7cff9b;margin-bottom:6px">✅ Back at base — ' + (Math.PI * _r * _r).toFixed(2) + ' km² scanned. Collect the report to see the best plots it found' + (m.autoClaimed ? '' : '') + '.</div>'
            : '<div style="height:6px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden;margin:2px 0 6px"><div style="height:100%;width:' + Math.round(_f * 100) + '%;background:linear-gradient(90deg,#00b4ff,#7cff9b)"></div></div>'
              + '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:2px 10px;font-size:10.5px;color:#9cc;margin-bottom:8px">'
              + '<span>🔋 Battery ' + Math.round((1 - _f) * 100) + '%</span><span>📈 ' + Math.round(_f * 100) + '% of the mission</span>'
              + '<span>🛰️ ' + (_route * _f).toFixed(2) + ' / ' + _route.toFixed(2) + ' km flown</span><span>🗺️ ' + (Math.PI * _r * _r * _f).toFixed(2) + ' km² scanned</span>'
              + '<span style="grid-column:1/-1;color:#aaa">↩️ Recall now: report of the area scanned so far + ⚡' + _refund + ' back for unused flight</span></div>';
          var sLeft     = Math.ceil(msLeft / 1000);
          var timeStr   = isReady ? '&#x2705; Complete' : _fmtCountdown(sLeft);
          var latStr    = m.lat != null ? m.lat.toFixed(4) : '—';
          var lngStr    = m.lng != null ? m.lng.toFixed(4) : '—';
          missionHtml += '<div style="background:rgba(0,180,255,0.1);border:1px solid rgba(0,180,255,0.3);'
            + 'border-radius:8px;padding:10px 12px;margin-bottom:8px;">'
            + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">'
            + '<span style="color:#00b4ff;font-size:13px;font-weight:700;">' + droneIcon + ' ' + droneName + '</span>'
            + '<span style="font-size:11px;color:' + (isReady ? '#32cd32' : '#ffd700') + ';">' + timeStr + '</span>'
            + '</div>'
            + '<div style="color:#888;font-size:10px;margin-bottom:8px;">&#x1F4CD; ' + latStr + ', ' + lngStr
            + ' &nbsp;|&nbsp; Radius: ' + (m.scanRadiusKm || '?') + ' km</div>'
            + liveHtml
            + '<div style="display:flex;gap:6px;">'
            + (isReady
                ? '<button class="cfg-btn green" style="flex:1;padding:7px;" onclick="window.cfgGame._collectDroneResults(\'' + m.missionId + '\')">&#x1F4E6; Collect Results</button>'
                : '<button class="cfg-btn" style="flex:1;padding:7px;" onclick="window.cfgGame._showDroneOnMap(' + m.lat + ',' + m.lng + ',' + (m.scanRadiusKm || 0.5) + ')">&#x1F5FA;&#xFE0F; Show on Map</button>')
            + (isReady ? '' : '<button class="cfg-btn" style="flex:1;padding:7px;background:rgba(255,80,80,0.2);color:#ff5050;" onclick="window.cfgGame._recallDrone(\'' + m.missionId + '\')">↩️ Recall early</button>')
            + '</div></div>';
        });
      }

      // ── Owned drones ─────────────────────────────────────────────────────
      var ownedHtml = '';
      var arayaBal = safeNum(p && p.arayaEnergyBalance);
      if (owned.length > 0) {
        ownedHtml = '<div class="cfg-section-label">&#x1F4E6; Your Fleet</div>';
        owned.forEach(function (d) {
          var def   = catalog.find(function (c) { return c.id === d.droneId; });
          if (!def) return;
          var today = new Date().toISOString().slice(0, 10);
          var missionsLeft = def.missionsPerDay === 0
            ? '&#x221E;'
            : Math.max(0, def.missionsPerDay + (d.appliedUpgrades && d.appliedUpgrades.includes('battery') ? 2 : 0) - (d.lastMissionResetDate === today ? (d.missionsToday || 0) : 0));
          var isDeployed = missions.find(function (m) { return m.droneId === d.droneId && m.status === 'active'; });
          var arayaCost = def.arayaCostPerMission || 0;
          var canAffordAraya = arayaBal >= arayaCost;

          var upgradeButtons = (def.upgrades || []).map(function (upId) {
            var upDef  = upgrades.find(function (u) { return u.id === upId; });
            if (!upDef) return '';
            var hasIt  = (d.appliedUpgrades || []).includes(upId);
            return '<button class="cfg-btn" style="font-size:10px;padding:4px 8px;' + (hasIt ? 'opacity:0.4;' : '') + '"'
              + (hasIt ? ' disabled' : ' onclick="window.cfgGame._upgradeDrone(\'' + d.droneId + '\',\'' + upId + '\')"')
              + '>' + upDef.icon + ' ' + upDef.name + (hasIt ? ' &#x2713;' : ' (' + fmtGold(upDef.cost) + 'g)') + '</button>';
          }).join('');

          // Deploy buttons — globe scouts get an extra "Pick Location on Globe" button
          var deployBtns = '';
          if (!isDeployed) {
            deployBtns += '<button class="cfg-btn green" style="flex:1;padding:8px;"'
              + (!canAffordAraya ? ' disabled title="Need ⚡' + arayaCost + ' Energy"' : ' onclick="window.cfgGame._deployDroneAtCurrentLocation(\'' + d.droneId + '\')"')
              + '>' + def.icon + ' Deploy Here'
              + (arayaCost ? ' (&#x26A1;' + arayaCost + ')' : '')
              + '</button>';
            if (def.globeScout) {
              deployBtns += '<button class="cfg-btn" style="flex:1;padding:8px;" onclick="window.cfgGame._openGlobeScoutPicker(\'' + d.droneId + '\')">'
                + '&#x1F310; Pick on Globe</button>';
            }
          }

          ownedHtml += '<div style="background:rgba(255,215,0,0.07);border:1px solid rgba(255,215,0,0.25);'
            + 'border-radius:8px;padding:10px 12px;margin-bottom:8px;">'
            + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">'
            + '<span style="color:#ffd700;font-size:13px;font-weight:700;">' + def.icon + ' ' + def.name + '</span>'
            + '<span style="font-size:10px;color:#888;">Missions today: ' + (missionsLeft === '&#x221E;' ? '&#x221E;' : (typeof missionsLeft === 'number' ? missionsLeft + ' left' : missionsLeft)) + '</span>'
            + '</div>'
            + '<div style="color:#888;font-size:10px;margin-bottom:6px;">' + def.desc + '</div>'
            + (arayaCost ? '<div style="font-size:10px;color:' + (canAffordAraya ? '#a78bfa' : '#ff5050') + ';margin-bottom:6px;">&#x26A1; ' + arayaCost + ' Energy per mission &nbsp;|&nbsp; You have: ' + Math.floor(arayaBal) + '</div>' : '')
            + '<div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap;">' + upgradeButtons + '</div>'
            + (!isDeployed
              ? '<div style="display:flex;gap:6px;">' + deployBtns + '</div>'
              : '<div style="text-align:center;color:#888;font-size:11px;padding:4px;">On mission&hellip;</div>')
            + '</div>';
        });
      }

      // ── Store catalog ─────────────────────────────────────────────────────
      var catalogHtml = '<div class="cfg-section-label">&#x1F6D2; Drone Store</div>';
      var boatCatalog   = catalog.filter(function (c) { return c.type === 'boat'; });
      var aerialCatalog = catalog.filter(function (c) { return c.type === 'aerial'; });
      var hybridCatalog = catalog.filter(function (c) { return c.type === 'hybrid'; });

      function renderCatalogSection(items, sectionLabel) {
        var html = '<div style="color:#aaa;font-size:11px;font-weight:700;margin:6px 0 4px;">' + sectionLabel + '</div>';
        items.forEach(function (c) {
          var alreadyOwned = owned.find(function (d) { return d.droneId === c.id; });
          var canAfford    = gold >= c.price;
          var meetsLevel   = level >= c.levelReq;
          html += '<div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);'
            + 'border-radius:8px;padding:10px 12px;margin-bottom:8px;">'
            + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">'
            + '<span style="color:#ffd700;font-size:13px;font-weight:700;">' + c.icon + ' ' + c.name + '</span>'
            + '<span style="font-size:11px;color:' + (!meetsLevel ? '#ff5050' : canAfford ? '#32cd32' : '#ff9500') + ';">'
            + fmtGold(c.price) + 'g</span>'
            + '</div>'
            + '<div style="color:#888;font-size:10px;margin-bottom:6px;">' + c.desc + '</div>'
            + '<div style="display:flex;gap:12px;margin-bottom:8px;font-size:10px;color:#aaa;flex-wrap:wrap;">'
            + '<span>&#x23F1; ' + Math.floor(c.missionMs / 60000) + ' min</span>'
            + '<span>&#x1F4CD; ' + c.scanRadiusKm + ' km radius</span>'
            + '<span>&#x1F504; ' + (c.missionsPerDay === 0 ? '&#x221E; missions/day' : c.missionsPerDay + '/day') + '</span>'
            + (c.arayaCostPerMission ? '<span style="color:#a78bfa;">&#x26A1; ' + c.arayaCostPerMission + ' Energy/mission</span>' : '')
            + (c.globeScout ? '<span style="color:#00b4ff;">&#x1F310; Globe Scout</span>' : '')
            + '</div>'
            + '<button class="cfg-btn green" style="width:100%;padding:8px;"'
            + (alreadyOwned ? ' disabled>&#x2705; Owned' : (!meetsLevel
                ? ' disabled>&#x1F512; Level ' + c.levelReq + ' Required'
                : (!canAfford
                  ? ' disabled>Need ' + fmtGold(c.price - gold) + 'g more'
                  : ' onclick="window.cfgGame._buyDrone(\'' + c.id + '\')">' + c.icon + ' Buy for ' + fmtGold(c.price) + 'g')))
            + '</button></div>';
        });
        return html;
      }

      catalogHtml += renderCatalogSection(boatCatalog,   '&#x1F6A3; RC Scout Boats');
      catalogHtml += renderCatalogSection(aerialCatalog, '&#x1F6F8; Aerial Drones');
      catalogHtml += renderCatalogSection(hybridCatalog, '&#x1F916; Hybrid All-Terrain Drones');

      // ── Mine Drone Fleet (3D mine) ────────────────────────────────────────
      var mineFleetHtml = '';
      apiGet('/mine-drones?userId=' + p.userId).then(function (mData) {
        var mCatalog  = mData.catalog  || [];
        var mUpgrades = mData.upgrades || [];
        var mOwned    = mData.owned    || [];

        mineFleetHtml = '<div class="cfg-section-label">&#x1F916; Mine Drone Fleet (3D Mine)</div>'
          + '<div style="background:rgba(0,180,255,0.06);border:1px solid rgba(0,180,255,0.2);border-radius:8px;'
          + 'padding:9px 12px;margin-bottom:10px;color:#aaa;font-size:10px;line-height:1.5;">'
          + '&#x1F916; Claim Crawlers are your 3D camp\'s <b>haulers and prospectors</b>, the same fleet you see on the camp\'s helipad. '
          + 'They are not workers and don\'t earn Energy. While the sand pit has ore they ferry what the drill digs into the bank vault; once it\'s worked out they fly into the hills and bring back rock ore. '
          + 'Each trip burns a little Energy as fuel. Up to 3 of each model. Deploy and recall them at the camp\'s helipad.</div>';

        // Owned mine drones
        if (mOwned.length > 0) {
          mOwned.forEach(function (d) {
            var def = mCatalog.find(function (c) { return c.id === d.droneId; });
            if (!def) return;
            var upBtns = (def.upgrades || []).map(function (upId) {
              var upDef = mUpgrades.find(function (u) { return u.id === upId; });
              if (!upDef) return '';
              var hasIt = (d.appliedUpgrades || []).includes(upId);
              var canAff = gold >= upDef.cost;
              return '<button class="cfg-btn" style="font-size:10px;padding:4px 8px;'
                + (hasIt ? 'opacity:0.4;' : '') + '"'
                + (hasIt ? ' disabled' : (!canAff ? ' disabled title="Need ' + fmtGold(upDef.cost) + 'g"' : ' onclick="window.cfgGame._upgradeMineDrone(\'' + d.droneId + '\',' + d.slotIndex + ',\'' + upId + '\')"'))
                + '>' + upDef.icon + ' ' + upDef.name + (hasIt ? ' &#x2713;' : ' (' + fmtGold(upDef.cost) + 'g)') + '</button>';
            }).join('');
            mineFleetHtml += '<div style="background:rgba(0,180,255,0.07);border:1px solid rgba(0,180,255,0.25);'
              + 'border-radius:8px;padding:9px 11px;margin-bottom:8px;">'
              + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">'
              + '<span style="color:#00b4ff;font-weight:700;">' + def.icon + ' ' + def.name + ' #' + (d.slotIndex + 1) + '</span>'
              + '<span style="font-size:10px;color:' + (d.deployed ? '#32cd32' : '#888') + ';">' + (d.deployed ? '&#x25B6; Deployed' : '&#x23F9; Docked') + '</span>'
              + '</div>'
              + '<div style="font-size:10px;color:#888;margin-bottom:6px;">'
              + '&#x26A1;' + def.arayaCostPerCycle + '/cycle &nbsp;|&nbsp; &#x1F4E6; ' + def.oreCapacity + ' cap &nbsp;|&nbsp; '
              + 'Trips: ' + (d.totalCyclesCompleted || 0) + ' &nbsp;|&nbsp; Ore hauled: ' + Math.round(d.totalOre || 0)
              + '</div>'
              + '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:4px;">' + upBtns + '</div>'
              + '<div style="font-size:9px;color:#555;margin-top:2px;">&#x1F916; Deploy / recall from inside the 3D mine — Fleet badge</div>'
              + '</div>';
          });
        }

        // Mine drone store catalog
        mineFleetHtml += '<div style="color:#aaa;font-size:11px;font-weight:700;margin:6px 0 4px;">&#x1F6D2; Mine Drone Store</div>';
        mCatalog.forEach(function (c) {
          var existingCount = mOwned.filter(function (d) { return d.droneId === c.id; }).length;
          var atMax = existingCount >= 3;
          var canAff = gold >= c.price;
          mineFleetHtml += '<div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);'
            + 'border-radius:8px;padding:9px 12px;margin-bottom:8px;">'
            + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">'
            + '<span style="color:#ffd700;font-size:13px;font-weight:700;">' + c.icon + ' ' + c.name + '</span>'
            + '<span style="font-size:11px;color:' + (canAff ? '#32cd32' : '#ff9500') + ';">' + fmtGold(c.price) + 'g</span>'
            + '</div>'
            + '<div style="color:#888;font-size:10px;margin-bottom:6px;">' + (c.desc || '') + '</div>'
            + '<div style="display:flex;gap:12px;margin-bottom:8px;font-size:10px;color:#aaa;flex-wrap:wrap;">'
            + '<span>&#x26A1;' + c.arayaCostPerCycle + '/cycle</span>'
            + '<span>&#x1F4E6; ' + c.oreCapacity + ' ore cap</span>'
            + '<span>&#x23F1; ' + Math.round(c.remoteMineMs / 60000) + 'min remote</span>'
            + '<span>&#x26CF;&#xFE0F; prospects rock ore</span>'
            + (existingCount > 0 ? '<span style="color:#00b4ff;">Owned: ' + existingCount + '/3</span>' : '')
            + '</div>'
            + '<button class="cfg-btn green" style="width:100%;padding:8px;"'
            + (atMax ? ' disabled>&#x2705; Fleet Full (3/3)'
              : (!canAff ? ' disabled>Need ' + fmtGold(c.price - gold) + 'g more'
                : ' onclick="window.cfgGame._buyMineDrone(\'' + c.id + '\')">' + c.icon + ' Buy for ' + fmtGold(c.price) + 'g'))
            + '</button></div>';
        });

        // Re-render panel body with mine fleet section appended
        var finalBodyHtml = intro + missionHtml + ownedHtml + catalogHtml + mineFleetHtml;
        if (!panel.querySelector('.cfg-panel-header')) {
          panel.innerHTML = '<div class="cfg-panel-header">'
            + '<span class="cfg-panel-title">&#x1F6F8; 49er Scout Drones</span>'
            + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
            + '</div><div class="cfg-panel-body"></div>';
        }
        var bEl2 = panel.querySelector('.cfg-panel-body');
        if (bEl2) bEl2.innerHTML = finalBodyHtml;
      }).catch(function () {
        // Mine drone fetch failed — still show scout panel without mine section
        var finalBodyHtml = intro + missionHtml + ownedHtml + catalogHtml;
        if (!panel.querySelector('.cfg-panel-header')) {
          panel.innerHTML = '<div class="cfg-panel-header">'
            + '<span class="cfg-panel-title">&#x1F6F8; 49er Scout Drones</span>'
            + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
            + '</div><div class="cfg-panel-body"></div>';
        }
        var bEl2 = panel.querySelector('.cfg-panel-body');
        if (bEl2) bEl2.innerHTML = finalBodyHtml;
      });

      // Show scout drone section immediately while mine drones load
      var bodyHtml = intro + missionHtml + ownedHtml + catalogHtml;

      if (!panel.querySelector('.cfg-panel-header')) {
        panel.innerHTML = '<div class="cfg-panel-header">'
          + '<span class="cfg-panel-title">&#x1F6F8; 49er Scout Drones</span>'
          + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
          + '</div><div class="cfg-panel-body"></div>';
      }
      bodyEl = panel.querySelector('.cfg-panel-body');
      if (bodyEl) bodyEl.innerHTML = bodyHtml;

    }).catch(function (e) {
      var bodyEl = panel.querySelector('.cfg-panel-body');
      if (bodyEl) bodyEl.innerHTML = '<div style="color:#ff5050;padding:16px;text-align:center;">'
        + 'Failed to load drones: ' + (e.message || 'unknown error') + '</div>';
    });
  }

  /** Buy a drone from the catalog */
  function buyDrone(droneId) {
    var p = state.player;
    if (!p) return;
    apiPost('/buy-drone', { userId: p.userId, droneId: droneId }).then(function (data) {
      if (p) p.gold = safeNum(data.goldBalance);
      state._dronesTs = 0; // invalidate cache
      updateHUD();
      showToast((data.drone ? _getDroneIcon(data.drone.droneId) + ' ' : '') + (data.message || 'Drone purchased!'), 'success');
      renderDronesPanel();
    }).catch(function (e) { showToast(e.message || 'Purchase failed', 'error'); });
  }

  /** Upgrade an owned drone */
  function upgradeDrone(droneId, upgradeId) {
    var p = state.player;
    if (!p) return;
    apiPost('/upgrade-drone', { userId: p.userId, droneId: droneId, upgradeId: upgradeId }).then(function (data) {
      if (data.goldBalance != null && p) p.gold = data.goldBalance;
      state._dronesTs = 0;
      updateHUD();
      showToast(data.message || 'Upgrade installed!', 'success');
      renderDronesPanel();
    }).catch(function (e) { showToast(e.message || 'Upgrade failed', 'error'); });
  }

  /** Buy a mine drone (3D mine fleet) */
  function buyMineDrone(droneId) {
    var p = state.player;
    if (!p) return;
    apiPost('/buy-mine-drone', { userId: p.userId, droneId: droneId }).then(function (data) {
      if (data.goldBalance != null && p) p.gold = data.goldBalance;
      state._dronesTs = 0;
      updateHUD();
      showToast((data.drone ? (data.drone.droneId === 'mine_drone_advanced' ? '🦾 ' : '🤖 ') : '') + (data.message || 'Mine drone purchased!'), 'success');
      renderDronesPanel();
    }).catch(function (e) { showToast(e.message || 'Purchase failed', 'error'); });
  }

  /** Upgrade an owned mine drone */
  function upgradeMineDrone(droneId, slotIndex, upgradeId) {
    var p = state.player;
    if (!p) return;
    apiPost('/upgrade-mine-drone', { userId: p.userId, droneId: droneId, slotIndex: slotIndex, upgradeId: upgradeId }).then(function (data) {
      if (data.goldBalance != null && p) p.gold = data.goldBalance;
      state._dronesTs = 0;
      updateHUD();
      showToast(data.message || 'Mine drone upgrade installed!', 'success');
      renderDronesPanel();
    }).catch(function (e) { showToast(e.message || 'Upgrade failed', 'error'); });
  }

  /** Deploy a drone at the player's current location */
  function deployDroneAtCurrentLocation(droneId) {
    var p = state.player;
    if (!p) return;
    // Deploy from where you are IN THE GAME: your current in-game location, else the centre of the map
    // you're looking at — never your device's GPS.
    var loc = (state.currentLocation && typeof state.currentLocation.lat === 'number') ? state.currentLocation : (p.currentLocation && typeof p.currentLocation.lat === 'number' ? p.currentLocation : null);
    if (!loc && global.cfgMap && global.cfgMap.getCenter) { try { var c = global.cfgMap.getCenter(); loc = { lat: c.lat, lng: c.lng }; } catch (_) {} }
    var lat = loc ? loc.lat : null;
    var lng = loc ? loc.lng : null;
    if (lat == null || lng == null) {
      showToast('No location available. Use "Player Location" to set your position on the map first.', 'error');
      return;
    }
    apiPost('/deploy-drone', { userId: p.userId, droneId: droneId, lat: lat, lng: lng }).then(function (data) {
      if (data.arayaBalance != null && p) p.arayaEnergyBalance = data.arayaBalance;
      state._dronesTs = 0;
      updateHUD();
      showToast(data.message || 'Drone deployed!', 'success');
      _showDroneOnMap(lat, lng, 0.5); // show zone on map
      renderDronesPanel();
    }).catch(function (e) { showToast(e.message || 'Deploy failed', 'error'); });
  }

  /** Recall an active drone mission */
  function recallDrone(missionId) {
    var p = state.player;
    if (!p) return;
    apiPost('/drones/recall', { userId: p.userId, missionId: missionId }).then(function (data) {
      state._dronesTs = 0;
      if (data && data.arayaBalance != null) { p.arayaEnergyBalance = data.arayaBalance; updateHUD(); }
      if (data && data.results) { _droneResultsShow(data, missionId); return; }   // (bug report 2026-10-18) recalled with a report
      showToast(data.message || 'Drone recalled.', 'info');
      renderDronesPanel();
    }).catch(function (e) { showToast(e.message || 'Recall failed', 'error'); });
  }

  /** Collect results from a completed drone mission */
  function collectDroneResults(missionId) {
    var p = state.player;
    if (!p) return;
    apiPost('/drones/collect', { userId: p.userId, missionId: missionId }).then(function (data) { _droneResultsShow(data, missionId); })
      .catch(function (e) { showToast(e.message || 'Collection failed', 'error'); });
  }
  /** The mission report (also shown when a drone is recalled — early recalls report what was scanned so far) */
  function _droneResultsShow(data, missionId) {
    var p = state.player; if (!p) return;
    {
      state._dronesTs = 0;
      applyXPResult(data);

      // Update Energy balance if returned
      if (data.arayaBalance != null && p) p.arayaEnergyBalance = data.arayaBalance;
      updateHUD();

      var results = data.results || {};
      var isHybrid = results.type === 'hybrid';

      // For hybrid missions, show all three finding categories; otherwise use the single list.
      var primaryFindings = isHybrid
        ? (results.channelFeatures || [])
        : (results.substrateFindings || results.channelFeatures || []);

      var html = '<div style="margin-bottom:8px;color:#00b4ff;font-weight:700;">&#x1F4E6; Mission Results</div>';

      // ── Primary findings (channel features / substrate) ──────────────────
      if (isHybrid && primaryFindings.length > 0) {
        html += '<div style="color:#00b4ff;font-size:11px;font-weight:700;margin-bottom:4px;">&#x1F6F8; Aerial Survey</div>';
      }
      if (primaryFindings.length > 0) {
        primaryFindings.forEach(function (f) {
          var potColor = _DRONE_POTENTIAL_COLORS[f.goldPotential] || '#aaa';
          html += '<div style="margin-bottom:5px;font-size:12px;">'
            + f.icon + ' <strong style="color:#eee;">' + f.label + '</strong>'
            + ' &mdash; <span style="color:' + potColor + ';">' + (f.goldPotential || '').replace('_', ' ') + ' gold potential</span>'
            + '<br><span style="color:#888;font-size:10px;">' + f.desc + '</span></div>';
        });
      }

      // ── Hybrid-only: substrate findings from underwater pass ─────────────
      if (isHybrid && (results.substrateFindings || []).length > 0) {
        html += '<div style="color:#00b4ff;font-size:11px;font-weight:700;margin:8px 0 4px;">&#x1F30A; Underwater Substrate Scan</div>';
        results.substrateFindings.forEach(function (f) {
          var potColor = _DRONE_POTENTIAL_COLORS[f.goldPotential] || '#aaa';
          html += '<div style="margin-bottom:5px;font-size:12px;">'
            + f.icon + ' <strong style="color:#eee;">' + f.label + '</strong>'
            + ' &mdash; <span style="color:' + potColor + ';">' + (f.goldPotential || '').replace('_', ' ') + ' gold potential</span>'
            + '<br><span style="color:#888;font-size:10px;">' + f.desc + '</span></div>';
        });
      }

      // ── Hybrid-only: sediment core samples from lab analysis ─────────────
      if (isHybrid && (results.soilSamples || []).length > 0) {
        html += '<div style="color:#32cd32;font-size:11px;font-weight:700;margin:8px 0 4px;">&#x1F52C; Sediment Core Lab Analysis</div>';
        results.soilSamples.forEach(function (f) {
          var potColor = _DRONE_POTENTIAL_COLORS[f.goldPotential] || '#aaa';
          html += '<div style="margin-bottom:5px;font-size:12px;">'
            + f.icon + ' <strong style="color:#eee;">' + f.label + '</strong>'
            + ' &mdash; <span style="color:' + potColor + ';">' + (f.goldPotential || '').replace('_', ' ') + ' gold potential</span>'
            + '<br><span style="color:#888;font-size:10px;">' + f.desc + '</span></div>';
        });
      }

      if (results.depthProfile) {
        var dp = results.depthProfile;
        html += '<div style="margin-top:6px;font-size:11px;color:#888;">'
          + '&#x1F4CF; Depth: ' + dp.minDepth + '&ndash;' + dp.maxDepth + ' m &nbsp;|&nbsp; Bottom: ' + dp.bottomHardness
          + '</div>';
      }
      if (results.orthoData) {
        html += '<div style="margin-top:6px;font-size:11px;color:#00b4ff;">'
          + '&#x1F5FA;&#xFE0F; Ortho mosaic generated &mdash; ' + results.orthoData.coverage
          + '</div>';
      }

      html += '<div style="margin-top:8px;font-size:11px;color:#32cd32;">+'
        + (data.xpAwarded || 0) + ' XP &nbsp;|&nbsp; '
        + (data.plotsEnhanced || 0) + ' nearby plots enhanced</div>';

      // ── Scouted Plots Section ─────────────────────────────────────────────
      var scoutedPlots = data.scoutedPlots || [];
      if (scoutedPlots.length > 0) {
        html += '<div style="margin-top:14px;border-top:1px solid rgba(255,215,0,0.2);padding-top:10px;">'
          + '<div style="color:#ffd700;font-size:12px;font-weight:700;margin-bottom:8px;">&#x1F4CD; '
          + scoutedPlots.length + ' For-Sale Plot' + (scoutedPlots.length !== 1 ? 's' : '') + ' Scouted in Range</div>';
        scoutedPlots.forEach(function (sp) {
          var potColor = _DRONE_POTENTIAL_COLORS[sp.goldPotential] || '#aaa';
          html += '<div style="background:rgba(255,215,0,0.07);border:1px solid rgba(255,215,0,0.2);border-radius:8px;padding:8px 10px;margin-bottom:6px;">'
            + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">'
            + '<span style="font-size:12px;color:#ffd700;font-weight:700;">&#x1F4B0; ' + fmtGold(sp.price) + 'g</span>'
            + '<span style="font-size:10px;color:' + potColor + ';">&#x2B50; Score: ' + Math.round(sp.mineralScore) + '</span>'
            + '</div>'
            + '<div style="font-size:10px;color:#888;margin-bottom:6px;">&#x1F4CD; ' + sp.lat.toFixed(4) + ', ' + sp.lng.toFixed(4)
            + ' &nbsp;|&nbsp; ' + sp.distKm.toFixed(2) + ' km away</div>'
            + '<button class="cfg-btn green" style="width:100%;padding:6px;font-size:11px;" '
            + 'onclick="window.cfgGame._viewScoutedPlot(' + sp.lat + ',' + sp.lng + ',\'' + sp.plotId + '\')">'
            + '&#x1F5FA;&#xFE0F; View &amp; Buy on Map</button>'
            + '</div>';
        });
        html += '</div>';

        // Persist scouted plots in state cache (keyed by missionId)
        if (!state._scoutedPlots) state._scoutedPlots = {};
        state._scoutedPlots[missionId] = scoutedPlots;

        // Add map markers for scouted plots
        _addScoutedPlotMarkers(scoutedPlots);
      }

      // ── Soil & sediment analysis report ───────────────────────────────────
      var rep0 = data.soilReport;
      if (rep0 && rep0.best && rep0.best.length) {
        html += '<div style="margin-top:14px;border-top:1px solid rgba(255,215,0,0.25);padding-top:10px;"><div style="color:#ffd700;font-size:12px;font-weight:700;margin-bottom:4px;">&#x1F9EA; Soil analysis report</div>'
          + '<div style="color:#bbb;font-size:11px;margin-bottom:6px;">' + escapeHtml(rep0.summary || '') + '</div>';
        var here = state.currentLocation || (state.player && state.player.currentLocation), top0 = rep0.best[0];
        if (here && top0 && isFinite(here.lat)) {
          var dy = top0.lat - here.lat, dx = (top0.lng - here.lng) * Math.cos(here.lat * Math.PI / 180), km0 = Math.sqrt(dx * dx + dy * dy) * 111, ang = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
          var dir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(ang / 45) % 8], arrows = { N: '⬆️', NE: '↗️', E: '➡️', SE: '↘️', S: '⬇️', SW: '↙️', W: '⬅️', NW: '↖️' };
          var inR = km0 <= _buyRadiusKm();
          html += '<div style="margin:4px 0 6px;padding:6px 8px;border-radius:8px;background:rgba(124,255,155,.08);border:1px solid rgba(124,255,155,.3);font-size:12px">' + arrows[dir] + ' <b>Best ground is ' + dir + ', ' + km0.toFixed(1) + ' km away</b> — ' + (inR ? 'inside your buy radius, you can claim it now.' : 'outside your buy radius: travel that way to claim it' + (data.agent && data.agent.active ? ' (or let your Claim Agent buy it).' : '.')) + '</div>';
        }
        rep0.best.forEach(function (x, i) {
          html += '<div style="display:flex;align-items:center;gap:6px;font-size:11px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.05);"><b style="color:#ffd700;width:16px;">' + (i + 1) + '</b>'
            + '<span style="flex:1">' + escapeHtml(x.plotId) + (x.isRiver ? ' &#x1F30A;' : '') + ' <span style="color:#888">· ' + x.distKm + ' km · ' + escapeHtml(x.status) + '</span><br><span style="color:' + (x.score >= 60 ? '#7cff9b' : x.score >= 40 ? '#ffd86b' : '#ff9a9a') + '">score ' + x.score + ' — ' + escapeHtml(x.verdict) + '</span></span>'
            + '<button class="cfg-btn" style="font-size:10px;padding:3px 7px;" onclick="window.cfgGame._viewScoutedPlot(' + x.lat + ',' + x.lng + ',\'' + sanitizeId(x.plotId) + '\')">View</button></div>';
        });
        html += '</div>';
      }

      // ── Open ground the drone surveyed (unclaimed claims) ─────────────────
      var claimable = data.claimablePlots || [];
      if (claimable.length) {
        state._claimable = state._claimable || {}; state._claimable[missionId] = claimable;
        var agent = data.agent || {};
        html += '<div style="margin-top:14px;border-top:1px solid rgba(124,255,155,0.25);padding-top:10px;">'
          + '<div style="color:#7cff9b;font-size:12px;font-weight:700;margin-bottom:6px;">&#x26CF;&#xFE0F; Best open claims surveyed (' + claimable.length + ')</div>';
        claimable.forEach(function (c) {
          html += '<div style="background:rgba(124,255,155,0.06);border:1px solid rgba(124,255,155,0.2);border-radius:8px;padding:7px 9px;margin-bottom:5px;font-size:11px;">'
            + '<div style="display:flex;justify-content:space-between;"><b style="color:#ffd700;">' + escapeHtml(c.type) + (c.isRiver ? ' &#x1F30A;' : ' &#x26F0;&#xFE0F;') + '</b><span>score ' + c.mineralScore + ' &rarr; <b style="color:#7cff9b;">' + c.surveyedScore + '</b> surveyed</span></div>'
            + '<div style="color:#999;">' + c.distKm + ' km &middot; ' + escapeHtml(_regionLabel(c.region)) + ' &middot; claim price <b style="color:#ffd700;">' + fmtGold(c.price) + '</b></div>'
            + '<button class="cfg-btn green" style="width:100%;padding:5px;font-size:11px;margin-top:4px;" onclick="window.cfgGame._viewScoutedPlot(' + c.lat + ',' + c.lng + ',\'' + sanitizeId(c.plotId) + '\')">&#x1F5FA;&#xFE0F; View &amp; claim on map</button></div>';
        });
        if (agent.active) {
          html += '<button class="cfg-btn" style="width:100%;padding:8px;margin-top:4px;background:linear-gradient(90deg,#7cff9b,#3ddc84);color:#062;" onclick="window.cfgGame._agentBuy(\'' + sanitizeId(missionId) + '\')">&#x1F916; Claim Agent: file the best ' + Math.min(3, claimable.length) + ' (claim price + 25% agent fee)</button>';
        } else {
          html += '<div style="font-size:10.5px;color:#999;margin-top:4px;">&#x1F916; With a <b>Claim Agent licence</b> your drones can file these claims for you (Drones tab).</div>';
        }
        html += '</div>';
      }
      if ((data.autoClaimed || []).length) {
        html += '<div style="margin-top:8px;padding:8px;border-radius:8px;background:rgba(124,255,155,.1);color:#bff5cf;font-size:11px;">&#x1F916; Claim Agent filed ' + data.autoClaimed.length + ' claim(s): '
          + data.autoClaimed.map(function (c) { return c.type + ' (score ' + c.mineralScore + ', ' + fmtGold(c.total) + ')'; }).join(', ') + '</div>';
        try { syncPlayer(); } catch (_) {}
      }

      if (data.earlyRecall) html = '<div style="background:rgba(255,200,80,.1);border:1px solid rgba(255,200,80,.35);border-radius:8px;padding:8px;margin-bottom:8px;font-size:12px;color:#ffd86b">↩️ Recalled after ' + data.earlyRecall.flownPct + '% of the flight — this report covers the area scanned so far. ⚡' + data.earlyRecall.refundTm + ' refunded for the unused flight time.</div>' + html;
      showModal('Drone Results', html);
      updateHUD();
      renderDronesPanel();
    }
  }
  function agentBuy(missionId) {
    var p = state.player; if (!p) return;
    if (!confirm('Let your Claim Agent file the best claims from this survey?\nEach costs the normal claim price + a 25% agent fee (max 3 per mission, 10 per day).')) return;
    apiPost('/drones/autobuy', { userId: p.userId, missionId: missionId }).then(function (d) {
      var n = (d.claimed || []).length; p.gold = safeNum(d.gold);
      showToast(n ? '\uD83E\uDD16 Filed ' + n + ' claim(s)!' : 'No claims filed (limits, price or gold).', n ? 'success' : 'info', 5000);
      syncPlayer(); updateHUD(); try { var _mo = document.getElementById("cfg-drone-modal"); if (_mo) _mo.remove(); } catch (_) {}
    }).catch(function (e) { showToast(e.message || 'Agent could not file claims', 'error'); });
  }
  function _agentCardHtml(agent, level) {
    var r = agent.rules || { goldCost: 750000, tmCost: 2500, levelReq: 10, days: 30, feePct: 0.25, perMission: 3, perDay: 10 };
    var a = agent.auto || {};
    var head = '<div style="background:linear-gradient(135deg,rgba(124,255,155,.10),rgba(0,180,255,.06));border:1.5px solid rgba(124,255,155,.35);border-radius:10px;padding:11px 12px;margin-bottom:14px;">'
      + '<div style="color:#7cff9b;font-weight:800;font-size:13px;">&#x1F916; Claim Agent licence <span style="font-size:10px;color:#aaa;font-weight:600;">PREMIUM</span></div>'
      + '<div style="font-size:11px;color:#aaa;line-height:1.5;margin:4px 0 8px;">Your scout drones report the best open claims they fly over. With a licence they can <b>file those claims automatically</b> when a mission finishes, within your limits. '
      + 'Every agent claim costs the normal claim price (including your land-holding fee) <b>+ ' + Math.round(r.feePct * 100) + '% agent fee</b>; max ' + r.perMission + ' per mission and ' + r.perDay + ' per day. '
      + 'Land is meant to be built up over time — this is a convenience for serious prospectors, priced like one.</div>';
    if (!agent.active) {
      return head + '<button class="cfg-btn green" style="width:100%;padding:9px;"' + (level >= r.levelReq ? '' : ' disabled') + ' onclick="window.cfgGame._agentLicense()">'
        + 'Buy licence &mdash; ' + fmtGold(r.goldCost) + ' &#x1F4B0; + ' + fmtGold(r.tmCost) + ' &#x26A1; / ' + r.days + ' days' + (level >= r.levelReq ? '' : ' (Level ' + r.levelReq + ')') + '</button></div>';
    }
    return head + '<div style="font-size:11px;color:#bff5cf;margin-bottom:6px;">Active until ' + new Date(agent.expiresAt).toLocaleDateString() + ' &middot; claims filed today: ' + (agent.claimedToday || 0) + '/' + r.perDay + '</div>'
      + '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;font-size:11px;">'
      + '<label>Min score<input id="ag-min" class="cfg-input" type="number" min="0" max="100" value="' + (a.minScore || 70) + '" style="margin:2px 0 0;padding:5px;"/></label>'
      + '<label>Max price<input id="ag-max" class="cfg-input" type="number" min="0" value="' + (a.maxPrice || 5000) + '" style="margin:2px 0 0;padding:5px;"/></label>'
      + '<label>Per mission<input id="ag-n" class="cfg-input" type="number" min="1" max="' + r.perMission + '" value="' + (a.maxPlots || 3) + '" style="margin:2px 0 0;padding:5px;"/></label></div>'
      + '<label style="display:flex;align-items:center;gap:6px;font-size:12px;margin:8px 0;"><input id="ag-on" type="checkbox"' + (a.on ? ' checked' : '') + '/> Auto-claim when a mission finishes</label>'
      + '<div style="display:flex;gap:6px;"><button class="cfg-btn green" style="flex:1;padding:7px;" onclick="window.cfgGame._agentSave()">Save settings</button>'
      + '<button class="cfg-btn" style="flex:1;padding:7px;" onclick="window.cfgGame._agentLicense()">Extend 30 days</button></div></div>';
  }
  function agentLicense() {
    var p = state.player; if (!p) return;
    if (!confirm('Buy / extend the Claim Agent licence for 30 days?\n750,000 gold + 2,500 Energy.')) return;
    apiPost('/drones/license', { userId: p.userId }).then(function (d) { p.gold = safeNum(d.gold); p.arayaEnergyBalance = safeNum(d.tm); state._dronesTs = 0; showToast('\uD83E\uDD16 Claim Agent licensed until ' + new Date(d.agent.expiresAt).toLocaleDateString(), 'success', 5000); updateHUD(); renderDronesPanel(); })
      .catch(function (e) { showToast(e.message || 'Could not buy the licence', 'error'); });
  }
  function agentSave() {
    var p = state.player; if (!p) return;
    apiPost('/drones/agent-settings', { userId: p.userId, on: !!(el('ag-on') && el('ag-on').checked), minScore: el('ag-min') && el('ag-min').value, maxPrice: el('ag-max') && el('ag-max').value, maxPlots: el('ag-n') && el('ag-n').value })
      .then(function () { state._dronesTs = 0; showToast('Claim Agent settings saved', 'success'); renderDronesPanel(); })
      .catch(function (e) { showToast(e.message || 'Could not save', 'error'); });
  }

  /** Show a drone scan zone circle on the map */
  function _showDroneOnMap(lat, lng, radiusKm) {
    var map = (typeof global !== 'undefined' && global.cfgMap) || window.cfgMap;
    if (!map || typeof L === 'undefined') return;
    if (!state.droneLayer) {
      state.droneLayer = L.layerGroup().addTo(map);
    }
    // Remove previous overlay for same area
    state.droneLayer.clearLayers();
    var radiusM = radiusKm * 1000;
    var circle = L.circle([lat, lng], {
      radius: radiusM,
      color: '#00b4ff',
      fillColor: '#00b4ff',
      fillOpacity: 0.08,
      dashArray: '6 4',
      weight: 2,
    });
    var popup = L.popup().setContent(
      '<b style="color:#00b4ff">&#x1F6F8; Drone Scan Zone</b><br>'
      + '<span style="font-size:11px;">Radius: ' + radiusKm + ' km</span>'
    );
    circle.bindPopup(popup);
    state.droneLayer.addLayer(circle);
    map.setView([lat, lng], 14);
  }

  /** Format a countdown in seconds to mm:ss */
  function _fmtCountdown(seconds) {
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /** Add colored Leaflet markers for scouted for-sale plots onto the drone layer */
  function _addScoutedPlotMarkers(scoutedPlots) {
    var map = (typeof global !== 'undefined' && global.cfgMap) || window.cfgMap;
    if (!map || typeof L === 'undefined') return;
    if (!state.droneLayer) {
      state.droneLayer = L.layerGroup().addTo(map);
    }
    var potColors = { very_high: '#ffd700', high: '#32cd32', medium: '#ffa500', low: '#888', neutral: '#aaa' };
    scoutedPlots.forEach(function (sp) {
      var col = potColors[sp.goldPotential] || '#aaa';
      var marker = L.circleMarker([sp.lat, sp.lng], {
        radius: 7,
        color: col,
        fillColor: col,
        fillOpacity: 0.85,
        weight: 2,
      });
      marker.bindPopup(
        '<b style="color:' + col + '">&#x1F4CD; Scouted Plot</b><br>'
        + '<span style="font-size:11px;">Score: ' + Math.round(sp.mineralScore) + ' &nbsp;|&nbsp; Price: ' + sp.price + 'g</span><br>'
        + '<button onclick="window.cfgGame._viewScoutedPlot(' + sp.lat + ',' + sp.lng + ',\'' + sp.plotId + '\')" '
        + 'style="margin-top:4px;background:#32cd32;color:#000;border:0;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:11px;">View &amp; Buy</button>'
      );
      state.droneLayer.addLayer(marker);
    });
  }

  /** Pan the map to a scouted plot and open its plot-info panel */
  function _viewScoutedPlot(lat, lng, plotId) {
    var map = (typeof global !== 'undefined' && global.cfgMap) || window.cfgMap;
    if (map) map.setView([lat, lng], 16);
    // Close drone modal and open plot info
    var modal = el('cfg-drone-modal');
    if (modal) modal.remove();
    // Trigger plot info panel — reuse existing plotInfo flow if available
    if (typeof showPlotInfo === 'function') {
      showPlotInfo(plotId);
    } else if (window.cfgGame && window.cfgGame._showPlotInfo) {
      window.cfgGame._showPlotInfo(plotId);
    }
  }

  /** Open the globe view in a modal so the player can pick a lat/lng for a globe-scout drone */
  function _openGlobeScoutPicker(droneId) {
    var existing = el('cfg-globe-picker-modal');
    if (existing) existing.remove();
    var modal = document.createElement('div');
    modal.id = 'cfg-globe-picker-modal';
    modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.82);'
      + 'z-index:10000;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = '<div style="background:#0d1117;border:1px solid rgba(0,180,255,0.4);border-radius:12px;'
      + 'width:100%;max-width:540px;padding:18px;">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">'
      + '<span style="color:#00b4ff;font-weight:700;font-size:15px;">&#x1F310; Pick Globe Scout Location</span>'
      + '<button onclick="document.getElementById(\'cfg-globe-picker-modal\').remove()" '
      + 'style="background:none;border:none;color:#888;font-size:18px;cursor:pointer;">&#x2715;</button>'
      + '</div>'
      + '<div style="color:#aaa;font-size:12px;margin-bottom:12px;">Enter the coordinates for your globe scout mission, or click on the Leaflet map to auto-fill them.</div>'
      + '<div style="display:flex;gap:8px;margin-bottom:12px;">'
      + '<div style="flex:1;"><label style="color:#888;font-size:11px;">Latitude</label>'
      + '<input id="cfg-gs-lat" type="number" step="0.0001" placeholder="e.g. 47.1234" '
      + 'style="width:100%;box-sizing:border-box;padding:8px;background:#1a1a2e;border:1px solid rgba(0,180,255,0.3);color:#fff;border-radius:6px;margin-top:2px;"></div>'
      + '<div style="flex:1;"><label style="color:#888;font-size:11px;">Longitude</label>'
      + '<input id="cfg-gs-lng" type="number" step="0.0001" placeholder="e.g. -116.5678" '
      + 'style="width:100%;box-sizing:border-box;padding:8px;background:#1a1a2e;border:1px solid rgba(0,180,255,0.3);color:#fff;border-radius:6px;margin-top:2px;"></div>'
      + '</div>'
      + '<button class="cfg-btn green" style="width:100%;padding:10px;" '
      + 'onclick="window.cfgGame._deployGlobeScoutDrone(\'' + droneId + '\')">'
      + '&#x1F6F8; Deploy Globe Scout</button>'
      + '</div>';
    document.body.appendChild(modal);

    // If there's a currentLocation on state, pre-fill
    var loc = state.currentLocation;
    if (loc && loc.lat) {
      var latInput = el('cfg-gs-lat');
      var lngInput = el('cfg-gs-lng');
      if (latInput) latInput.value = loc.lat;
      if (lngInput) lngInput.value = loc.lng;
    }
  }

  /** Deploy a globe-scout drone at manually specified coordinates */
  function deployGlobeScoutDrone(droneId) {
    var p = state.player;
    if (!p) return;
    var latInput = el('cfg-gs-lat');
    var lngInput = el('cfg-gs-lng');
    if (!latInput || !lngInput) return;
    var lat = parseFloat(latInput.value);
    var lng = parseFloat(lngInput.value);
    if (isNaN(lat) || isNaN(lng)) {
      showToast('Please enter valid latitude and longitude.', 'error');
      return;
    }
    var modal = el('cfg-globe-picker-modal');
    if (modal) modal.remove();
    apiPost('/deploy-drone', { userId: p.userId, droneId: droneId, lat: lat, lng: lng }).then(function (data) {
      if (data.arayaBalance != null && p) p.arayaEnergyBalance = data.arayaBalance;
      state._dronesTs = 0;
      updateHUD();
      showToast(data.message || 'Globe scout deployed!', 'success');
      _showDroneOnMap(lat, lng, 1.5);
      renderDronesPanel();
    }).catch(function (e) { showToast(e.message || 'Deploy failed', 'error'); });
  }

  /** Get drone display name from id */
  function _getDroneName(droneId) {
    return _DRONE_NAMES[droneId] || droneId;
  }

  /** Get drone icon from id */
  function _getDroneIcon(droneId) {
    return _DRONE_ICONS[droneId] || '&#x1F6F8;';
  }

  /** Simple modal for drone results display */
  function showModal(title, bodyHtml) {
    var existing = el('cfg-drone-modal');
    if (existing) existing.remove();
    var modal = document.createElement('div');
    modal.id = 'cfg-drone-modal';
    modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.75);'
      + 'z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = '<div style="background:#0d1117;border:1px solid rgba(0,180,255,0.4);border-radius:12px;'
      + 'padding:20px;max-width:400px;width:100%;max-height:calc(var(--cfg-vh,1vh) * 80);overflow-y:auto;">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">'
      + '<span style="color:#00b4ff;font-weight:700;font-size:15px;">' + title + '</span>'
      + '<button onclick="document.getElementById(\'cfg-drone-modal\').remove()" '
      + 'style="background:none;border:none;color:#888;font-size:18px;cursor:pointer;">&#x2715;</button>'
      + '</div>' + bodyHtml + '</div>';
    document.body.appendChild(modal);
  }

  /* =========================================================================
   *  PROSPECTORS PANEL
   * ========================================================================= */
  function renderProspectsPanel() {
    var panel = el('cfg-prospects-panel');
    if (!panel) return;
    var p = state.player;

    if (!panel.classList.contains('open')) panel.classList.add('open');
    state.activePanel = 'prospects';

    if (!p) return;

    var NOW = Date.now();
    var isCacheFresh = state._prospectsTs
      && (NOW - state._prospectsTs) < _PROSPECTS_CACHE_TTL_MS
      && state._prospectsData;

    var dataPromise = isCacheFresh
      ? Promise.resolve(state._prospectsData)
      : apiGet('/prospectors?userId=' + p.userId);

    if (!isCacheFresh) {
      panel.innerHTML = '<div class="cfg-panel-header">'
        + '<span class="cfg-panel-title">&#x1F9D1;&#x200D;&#x1F527; Prospectors</span>'
        + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
        + '</div><div class="cfg-panel-body">'
        + '<div style="text-align:center;color:#888;padding:16px;"><span class="cfg-spinner"></span> Loading...</div>'
        + '</div>';
    }

    dataPromise.then(function (data) {
      var bodyEl = panel.querySelector('.cfg-panel-body');
      if (!bodyEl) return;

      var prospectors   = data.prospectors || [];
      var maxProsp      = data.maxProspectors || 0;
      var hireCost      = data.hireCost || 500;
      var playerLevel   = data.playerLevel || (p && p.level) || 1;
      var unlockLevel   = data.unlockLevel || PROSPECTOR_UNLOCK_LEVEL;
      state.prospectors = prospectors;
      state._prospectsTs   = Date.now();
      state._prospectsData = data;
      if (p) p.prospectors = prospectors;

      var canHire = playerLevel >= unlockLevel && prospectors.length < maxProsp && safeNum(p && p.gold) >= hireCost;

      // ── Hire section ──────────────────────────────────────────────────────
      var hireSection;
      if (playerLevel < unlockLevel) {
        hireSection = '<div class="cfg-section-label">&#x1F4BC; Hire Prospector</div>'
          + '<div style="background:rgba(255,215,0,0.08);border:1px solid rgba(255,215,0,0.25);border-radius:8px;padding:14px;text-align:center;margin-bottom:10px;">'
          + '<div style="font-size:24px;margin-bottom:6px;">&#x1F512;</div>'
          + '<div style="color:#ffd700;font-size:13px;font-weight:700;margin-bottom:4px;">Locked — Reach Level ' + unlockLevel + ' (Dredger)</div>'
          + '<div style="color:#888;font-size:11px;">Set up your dredge and auto-mine operations first, then you can hire a crew to work independently.</div>'
          + '</div>';
      } else {
        hireSection = '<div class="cfg-section-label">&#x1F4BC; Hire Prospector</div>'
          + '<div style="color:#888;font-size:11px;margin-bottom:8px;">'
          + 'Hire a worker to autonomously pan rivers. Each hire is a surprise — rarity and traits are randomised!'
          + '</div>'
          + '<div class="cfg-stat-row"><span>Max Prospectors</span><span>' + maxProsp + ' (Lv.' + playerLevel + ')</span></div>'
          + '<div class="cfg-stat-row"><span>Your Prospectors</span><span>' + prospectors.length + '/' + maxProsp + '</span></div>'
          + '<button class="cfg-btn green" style="width:100%;padding:10px;margin-top:8px;"'
          + (!canHire ? ' disabled' : '')
          + ' onclick="window.cfgGame._hireProspector()">'
          + '&#x1F4BC; Hire for ' + fmtGold(hireCost) + ' gold</button>'
          + '<div style="color:#888;font-size:10px;margin-top:4px;text-align:center;">Rarity ranges from Common to Legendary — your luck determines who shows up!</div>'
          + '</div>';
      }

      // ── Prospector list ───────────────────────────────────────────────────
      var prospRows = '';
      if (prospectors.length === 0) {
        if (playerLevel < unlockLevel) {
          // Locked state — feature not yet available
          prospRows = '<div style="background:rgba(50,50,50,0.5);border:1px solid rgba(255,255,255,0.08);border-radius:8px;padding:20px;text-align:center;">'
            + '<div style="font-size:32px;margin-bottom:8px;">⛏️</div>'
            + '<div style="color:#666;font-size:13px;font-weight:600;margin-bottom:4px;">No prospectors yet</div>'
            + '<div style="color:#555;font-size:11px;">This crew management feature unlocks at Level ' + unlockLevel + ' (Dredger).</div>'
            + '</div>';
        } else {
          // Unlocked but no hires yet
          prospRows = '<div style="background:rgba(50,50,50,0.5);border:1px solid rgba(255,215,0,0.15);border-radius:8px;padding:20px;text-align:center;">'
            + '<div style="font-size:32px;margin-bottom:8px;">&#x1F9D1;&#x200D;&#x1F527;</div>'
            + '<div style="color:#aaa;font-size:13px;font-weight:600;margin-bottom:4px;">No prospectors yet</div>'
            + '<div style="color:#666;font-size:11px;">Hire your first worker above. Each one has a unique rarity and set of traits!</div>'
            + '</div>';
        }
      } else {
        prospRows = prospectors.map(function (prosp, idx) {
          var levelName    = PROSPECTOR_LEVEL_NAMES[prosp.level || 1] || 'Rookie';
          var statusColor  = prosp.status === 'working' ? '#32cd32' : '#888';
          var rarityColor  = prosp.rarityColor || '#aaaaaa';
          var rarityName   = prosp.rarityName  || 'Common';
          var avatar       = prosp.avatar || '&#x26CF;&#xFE0F;';
          var dest         = ALL_DESTINATIONS_CLIENT.find(function (d) { return d.id === prosp.location; });
          var locName      = dest ? dest.name : (prosp.location || 'Unassigned');
          var traits       = prosp.traits || [];

          // Tool info
          var toolId       = prosp.tool || 'basic_pan';
          var toolDef      = PROSPECTOR_TOOL_UPGRADES_CLIENT.find(function (t) { return t.id === toolId; }) || PROSPECTOR_TOOL_UPGRADES_CLIENT[0];
          var nextToolDef  = PROSPECTOR_TOOL_UPGRADES_CLIENT.find(function (t) { return t.toolLevel === toolDef.toolLevel + 1; });
          var canUpgTool   = nextToolDef && safeNum(p && p.gold) >= nextToolDef.cost;

          // Trait HTML
          var traitHtml = traits.map(function (tr) {
            var trColor = tr.isWeakness ? '#e74c3c' : '#2ecc71';
            var trIcon  = tr.isWeakness ? '⚠️' : '✨';
            return '<span style="display:inline-block;background:rgba(255,255,255,0.06);border:1px solid '
              + trColor + '33;border-radius:4px;padding:2px 6px;font-size:10px;color:' + trColor + ';margin:2px 2px 0 0;"'
              + ' title="' + escapeHtml(tr.desc || '') + '">'
              + trIcon + ' ' + escapeHtml(tr.name) + '</span>';
          }).join('');

          // Only show member-only destinations to players with active membership
          var isMember    = isMemberActive(p && p.membership);
          var destOptions = isMember ? ALL_DESTINATIONS_CLIENT : TRAVEL_DESTINATIONS_CLIENT;

          return '<div class="cfg-auto-card" style="margin-bottom:12px;border-left:3px solid ' + rarityColor + ';">'
            // Header row: avatar + name + rarity badge + status
            + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">'
            + '<span style="font-size:16px;margin-right:6px;">' + avatar + '</span>'
            + '<span style="color:#ffd700;font-size:13px;font-weight:700;flex:1;">' + escapeHtml(prosp.name) + '</span>'
            + '<span style="background:' + rarityColor + '22;border:1px solid ' + rarityColor + '66;border-radius:4px;'
            + 'padding:2px 6px;font-size:10px;font-weight:700;color:' + rarityColor + ';margin-right:6px;">' + rarityName + '</span>'
            + '<span style="color:' + statusColor + ';font-size:11px;font-weight:700;">' + (prosp.status || 'idle').toUpperCase() + '</span>'
            + '</div>'
            // Stats rows
            + '<div class="cfg-stat-row"><span>Level</span><span>' + (prosp.level || 1) + ' — ' + levelName + '</span></div>'
            + '<div class="cfg-stat-row"><span>XP</span><span>' + fmtGold(prosp.xp || 0) + '</span></div>'
            + '<div class="cfg-stat-row"><span>Total Gold Found</span><span>' + fmtGold(prosp.totalGoldFound || 0) + ' &#x1F4B0;</span></div>'
            + '<div class="cfg-stat-row"><span>Location</span><span style="font-size:11px;">' + escapeHtml(locName) + '</span></div>'
            + '<div class="cfg-stat-row"><span>Fuel Allocated</span><span>' + fmtGold(prosp.fuelAllocated || 0) + '</span></div>'
            // Traits
            + (traits.length > 0
              ? ('<div style="margin:6px 0 2px;font-size:10px;color:#888;">Traits:</div>'
                 + '<div style="margin-bottom:6px;">' + traitHtml + '</div>')
              : '')
            // Tool section
            + '<div class="cfg-section-label" style="margin-top:6px;">&#x1F6E0;&#xFE0F; Tool: ' + toolDef.icon + ' ' + escapeHtml(toolDef.name) + ' (' + toolDef.yieldMult + '× yield)</div>'
            + (nextToolDef
              ? ('<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;">'
                 + '<span style="font-size:11px;color:#888;flex:1;">Next: ' + nextToolDef.icon + ' ' + nextToolDef.name + ' — ' + fmtGold(nextToolDef.cost) + ' gold (' + nextToolDef.yieldMult + '×)</span>'
                 + '<button class="cfg-btn" style="white-space:nowrap;padding:5px 10px;font-size:11px;background:#2c6e2c;"'
                 + (!canUpgTool ? ' disabled' : '')
                 + ' onclick="window.cfgGame._upgradeProspectorTool(\'' + sanitizeId(prosp.id) + '\')">&#x1F4C8; Upgrade</button>'
                 + '</div>')
              : '<div style="font-size:11px;color:#ffd700;margin-bottom:6px;">Max tool tier reached!</div>')
            // Assign section
            + '<div class="cfg-section-label">&#x1F9ED; Assign &amp; Allocate</div>'
            + '<div style="display:flex;gap:6px;margin-bottom:6px;">'
            + '<select class="cfg-input" id="cfg-prosp-dest-' + idx + '" style="margin:0;flex:2;">'
            + destOptions.map(function (d) {
                return '<option value="' + d.id + '"' + (d.id === prosp.location ? ' selected' : '') + '>' + d.name + '</option>';
              }).join('')
            + '</select>'
            + '</div>'
            + '<div style="display:flex;gap:6px;margin-bottom:6px;">'
            + '<input class="cfg-input" id="cfg-prosp-fuel-' + idx + '" type="number" min="0" placeholder="Fuel gold" style="margin:0;flex:1;"/>'
            + '<button class="cfg-btn green" style="white-space:nowrap;padding:6px 12px;font-size:12px;"'
            + ' onclick="window.cfgGame._assignProspector(\'' + sanitizeId(prosp.id) + '\',' + idx + ')">&#x1F7E2; Dispatch</button>'
            + '</div>'
            + (prosp.status === 'working'
              ? '<button class="cfg-btn danger" style="width:100%;padding:7px;font-size:12px;"'
                + ' onclick="window.cfgGame._recallProspector(\'' + sanitizeId(prosp.id) + '\')">&#x1F534; Recall (refund remaining)</button>'
              : '<button class="cfg-btn" style="width:100%;padding:7px;font-size:11px;margin-top:2px;'
                + (prosp.availableForHire ? 'background:rgba(100,180,255,0.12);border-color:rgba(100,180,255,0.4);color:#60c0ff;' : '')
                + '" onclick="window.cfgGame._toggleProspectorHire(\'' + sanitizeId(prosp.id) + '\')">'
                + (prosp.availableForHire ? '&#x1F512; Remove from Hire Listings' : '&#x1F4BC; List for Hire by Others') + '</button>')
            + '</div>';
        }).join('');
      }

      bodyEl.innerHTML = hireSection
        + '<div class="cfg-section-label">&#x1F4CB; Your Prospectors</div>'
        + prospRows
        + '<div style="color:#888;font-size:11px;margin-top:10px;">'
        + '&#x1F4A1; Prospectors work every 30 minutes. Higher levels, better tools, and favourable traits all increase gold yield. '
        + 'Allocate fuel so they keep running autonomously.</div>';
    }).catch(function () {
      var bodyEl = panel.querySelector('.cfg-panel-body');
      if (bodyEl) bodyEl.innerHTML = '<div style="color:#888;padding:20px;text-align:center;">Could not load prospectors.</div>';
    });
  }

  function hireProspector() {
    if (!state.player) return;
    apiPost('/prospectors/hire', { userId: state.player.userId }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Prospector hired!', 'success');
      state._prospectsTs = 0; // invalidate prospects cache
      renderProspectsPanel();
    }).catch(function (e) { showToast(e.message || 'Hire failed', 'error'); });
  }

  function assignProspector(prospectorId, idx) {
    if (!state.player) return;
    var destEl = el('cfg-prosp-dest-' + idx);
    var fuelEl = el('cfg-prosp-fuel-' + idx);
    var destId = destEl ? destEl.value : null;
    var fuel   = fuelEl ? parseInt(fuelEl.value, 10) : 0;
    if (!destId) { showToast('Select a destination.', 'error'); return; }
    apiPost('/prospectors/assign', {
      userId: state.player.userId,
      prospectorId: prospectorId,
      locationId: destId,
      fuelAmount: fuel || 0,
      goldAmount: 0,
    }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Prospector dispatched!', 'success');
      state._prospectsTs = 0; // invalidate prospects cache
      renderProspectsPanel();
    }).catch(function (e) { showToast(e.message || 'Assign failed', 'error'); });
  }

  function recallProspector(prospectorId) {
    if (!state.player) return;
    apiPost('/prospectors/recall', { userId: state.player.userId, prospectorId: prospectorId }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Prospector recalled!', 'success');
      state._prospectsTs = 0; // invalidate prospects cache
      renderProspectsPanel();
    }).catch(function (e) { showToast(e.message || 'Recall failed', 'error'); });
  }

  function toggleProspectorHire(prospectorId) {
    if (!state.player) return;
    apiPost('/prospectors/toggle-hire', { userId: state.player.userId, prospectorId: prospectorId }).then(function (data) {
      showToast(data.message || 'Updated!', 'success');
      renderProspectsPanel();
    }).catch(function (e) { showToast(e.message || 'Could not update', 'error'); });
  }

  function upgradeProspectorTool(prospectorId) {
    if (!state.player) return;
    apiPost('/prospectors/upgrade-tool', { userId: state.player.userId, prospectorId: prospectorId }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Tool upgraded!', 'success');
      state._prospectsTs = 0; // invalidate prospects cache
      renderProspectsPanel();
    }).catch(function (e) { showToast(e.message || 'Upgrade failed', 'error'); });
  }

  /* =========================================================================
   *  AUTO-MINE PANEL
   * ========================================================================= */
  function renderAutoMinePanel() {
    var panel = el('cfg-auto-mine-panel');
    if (!panel) return;
    var p = state.player;

    var _amBody = panel.querySelector('.cfg-panel-body');
    if (!(_amBody && _amBody.childElementCount && !_amBody.querySelector('.cfg-spinner') && panel.dataset.spinKey === 'am'))   // refresh: keep what's showing (no collapse/re-open)
    { panel.dataset.spinKey = 'am'; panel.innerHTML = '<div class="cfg-panel-header">'
      + '<span class="cfg-panel-title">&#x26A1; Auto-Mining</span>'
      + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
      + '</div><div class="cfg-panel-body"><div style="text-align:center;color:#888;padding:10px;">'
      + '<span class="cfg-spinner"></span> Loading...</div></div>'; }

    var userId = p ? p.userId : null;
    if (!userId) return;

    apiGet('/auto-mine/status?userId=' + userId).then(function (data) {
      var autoPlots    = data.autoMiningPlots   || [];
      var fuelReserve  = safeNum(data.fuelReserve);
      var fuelPerHr    = safeNum(data.fuelCostPerHour);
      var hoursLeft    = safeNum(data.estimatedHoursRemaining);
      var fuelPerPlot  = safeNum(data.fuelCostPerPlotPerHour) || 10;
      var myPlots      = Array.isArray(p && p.myPlots) ? p.myPlots : [];
      var currentLevel = data.currentLevel || (p && p.level) || 1;
      var levelReq     = data.levelReq || 3;
      var maxPlots     = data.maxPlots || 0;
      var toolConds    = data.toolConditions || {};
      var activeTool   = data.activeTool || (p && p.activeTool) || 'pan';
      var eventLog     = data.eventLog || [];
      var activeEvents = data.activeEvents || [];

      var TOOL_NAMES = { pan: 'Gold Pan', sluice: 'Sluice Box', detector: 'Metal Detector', dredge: 'Mini Dredge', excavator: 'Excavator' };
      var toolCond = toolConds[activeTool] !== undefined ? toolConds[activeTool] : 100;
      var condColor = toolCond <= 20 ? '#ff4444' : toolCond <= 50 ? '#ffa500' : '#32cd32';

      var bodyEl = panel.querySelector('.cfg-panel-body');
      if (!bodyEl) return;

      // Level gate check
      if (currentLevel < levelReq) {
        var LVL_NAMES = {}; for (var _l = 1; _l <= 5; _l++) LVL_NAMES[_l] = _lvlInfo(_l).name;
        var xpLeft   = _lvlMinXP(levelReq) - safeNum(p && p.xp);
        bodyEl.innerHTML = '<div style="text-align:center;padding:24px 12px;">'
          + '<div style="font-size:40px;margin-bottom:8px;">&#x26CF;&#xFE0F;</div>'
          + '<div style="color:#ffd700;font-size:15px;font-weight:700;margin-bottom:6px;">Auto-Mining Unlocks at Level ' + levelReq + ' (Dredger)</div>'
          + '<div style="color:#aaa;font-size:12px;margin-bottom:12px;">Keep manually mining to earn XP and reach <strong>Level ' + levelReq + '</strong>.<br>'
          + 'You are currently <strong>Level ' + currentLevel + ' — ' + (LVL_NAMES[currentLevel] || '') + '</strong>.<br>'
          + 'Estimated XP needed: <span style="color:#ffd700;">' + fmtGold(Math.max(0, xpLeft)) + '</span></div>'
          + '<div style="background:rgba(255,215,0,0.1);border:1px solid rgba(255,215,0,0.3);border-radius:8px;padding:12px;font-size:12px;color:#aaa;text-align:left;">'
          + '<div style="color:#ffd700;font-weight:700;margin-bottom:4px;">&#x1F4CB; Auto-Mine Unlock Path</div>'
          + '<div>&#x2705; Lv.3 Dredger &mdash; 1 auto-mine slot unlocked</div>'
          + '<div>&#x2B1C; Lv.4 Bench Hunter &mdash; 3 slots + plot upgrades</div>'
          + '<div>&#x2B1C; Lv.5 River Baron &mdash; 10 slots + storage Tier 4</div>'
          + '<div>&#x2B1C; Every level after 5 &mdash; +2 more auto-mine slots</div>'
          + '</div>'
          + '</div>';
        return;
      }

      // Tool condition card
      var toolCard = '<div class="cfg-auto-card" style="border-color:' + condColor + ';margin-bottom:10px;">'
        + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">'
        + '<span style="color:#ffd700;font-size:13px;font-weight:700;">&#x1F527; Active Tool: ' + (TOOL_NAMES[activeTool] || activeTool) + '</span>'
        + '</div>'
        + '<div style="display:flex;align-items:center;gap:8px;">'
        + '<div style="flex:1;">'
        + '<div style="display:flex;justify-content:space-between;margin-bottom:3px;"><span style="color:#888;font-size:11px;">Condition</span><span style="color:' + condColor + ';font-size:11px;font-weight:700;">' + toolCond + '%</span></div>'
        + '<div style="height:8px;background:rgba(255,255,255,0.1);border-radius:4px;overflow:hidden;"><div style="height:100%;width:' + toolCond + '%;background:' + condColor + ';border-radius:4px;transition:width 0.3s;"></div></div>'
        + '</div>'
        + (toolCond < 100
          ? '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;white-space:nowrap;" onclick="window.cfgGame._repairTool(\'' + sanitizeId(activeTool) + '\')">'
            + '&#x1F527; Repair (' + fmtGold(Math.ceil((100 - toolCond) * 2)) + '&#x1F4B0;)</button>'
          : '<span style="color:#32cd32;font-size:11px;">&#x2705; Perfect</span>')
        + '</div>'
        + (toolCond <= 20 ? '<div style="color:#ff4444;font-size:11px;margin-top:6px;">⚠️ Tool critically worn — auto-mining is disabled until repaired!</div>' : '')
        + '</div>';

      // Plot slots
      var slotsUsed = autoPlots.length;
      var validAutoPlots = myPlots.filter(_isValidPlotEntry);
      var plotRows = '';
      if (validAutoPlots.length === 0) {
        plotRows = '<div style="color:#888;text-align:center;padding:10px 0;">Claim plots to enable auto-mining.</div>';
      } else {
        plotRows = validAutoPlots.map(function (plot) {
          var pid     = plot.plotId || plot.id || plot;
          var safePid = sanitizeId(pid);
          var isOn    = autoPlots.indexOf(pid) !== -1;
          return '<div class="cfg-auto-card">'
            + '<div style="display:flex;align-items:center;gap:8px;">'
            + '<span style="color:#ffd700;font-size:12px;font-weight:700;">&#x1F4CD; ' + String(safePid).slice(-14) + '</span>'
            + '<span style="flex:1;color:#888;font-size:11px;">' + escapeHtml(plotRegionName(plot)) + (plot.upgradeTier ? ' &middot; T' + plot.upgradeTier : '') + '</span>'
            + (isOn
              ? '<button class="cfg-btn danger" style="font-size:11px;padding:5px 10px;"'
                + ' onclick="window.cfgGame._stopAutoMine(\'' + safePid + '\')">&#x23F9; Stop</button>'
              : (toolCond <= 20
                ? '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;opacity:0.4;" disabled>&#x25B6; Repair first</button>'
                : (slotsUsed >= maxPlots
                  ? '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;opacity:0.4;" disabled>No slots</button>'
                  : '<button class="cfg-btn green" style="font-size:11px;padding:5px 10px;"'
                    + ' onclick="window.cfgGame._startAutoMine(\'' + safePid + '\')">&#x25B6; Start</button>')))
            + '</div></div>';
        }).join('');
      }

      // Active events ticker
      var eventsHtml = '';
      if (activeEvents.length > 0) {
        eventsHtml = '<div class="cfg-section-label">&#x1F525; Active Events</div>';
        eventsHtml += activeEvents.map(function (ev) {
          var remaining = ev.expiresAt ? Math.max(0, Math.ceil((new Date(ev.expiresAt).getTime() - Date.now()) / 60000)) + ' min left' : '';
          var color = ev.type === 'good' ? '#32cd32' : '#ff6060';
          return '<div style="padding:4px 0;font-size:12px;border-bottom:1px solid rgba(255,255,255,0.05);">'
            + '<span style="color:' + color + ';">' + (ev.name || ev.id) + '</span>'
            + (remaining ? '<span style="color:#666;font-size:10px;margin-left:6px;">' + remaining + '</span>' : '')
            + '</div>';
        }).join('');
      }

      // Recent event log
      var logHtml = '';
      if (eventLog.length > 0) {
        logHtml = '<div class="cfg-section-label">&#x1F4DC; Recent Events</div>';
        logHtml += '<div style="max-height:120px;overflow-y:auto;">'
          + eventLog.slice(0, 6).map(function (ev) {
            var ts = ev.ts ? new Date(ev.ts).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '';
            var color = ev.type === 'good' ? '#32cd32' : '#ff6060';
            var extraLink = ev.id === 'rare_physical_find'
              ? ' <a href="#" onclick="window.cfgGame._showPanel(\'specimens\');return false;" '
                + 'style="color:#ffd700;font-size:10px;text-decoration:underline;">View ↗</a>'
              : '';
            return '<div style="padding:3px 0;font-size:11px;border-bottom:1px solid rgba(255,255,255,0.04);">'
              + (ts ? '<span style="color:#555;margin-right:6px;">' + ts + '</span>' : '')
              + '<span style="color:' + color + ';">' + (ev.name || ev.id) + '</span>'
              + extraLink
              + '</div>';
          }).join('')
          + '</div>';
      }

      // ── Slots (level + purchased) and earnings: 2D auto-mining vs 3D camps ──
      var ams = data.autoMineStats || {}, camp = data.campLedger || {};
      var today = new Date().toISOString().slice(0, 10), amToday = ams.day === today ? safeNum(ams.todayGold) : 0;
      var unlimited = !!data.unlimitedSlots, owned = safeNum(data.ownedPlots);
      var slotsCard = '<div class="cfg-auto-card" style="border-color:rgba(255,215,0,0.35);margin-bottom:10px;">'
        + '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="color:#ffd700;font-size:13px;font-weight:700;">&#x1F3B0; Auto-mining: ' + slotsUsed + (unlimited ? ' of ' + owned + ' plots' : ' / ' + maxPlots + ' slots') + '</span>'
        + (unlimited ? '<span style="font-size:11px;color:#7cff9b;font-weight:700;">&#x2B50; Member — every plot</span>' : '') + '</div>'
        + '<div style="font-size:11px;color:#aaa;margin:4px 0 8px;">' + (unlimited ? 'Members auto-mine every plot they own — no slots to buy.' : safeNum(data.levelSlots) + ' from your level (+2 per level after 5) &middot; ' + safeNum(data.extraSlots) + ' purchased &middot; no limit on extra slots') + '</div>'
        + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">'
        + '<button class="cfg-btn green" style="flex:1;padding:8px;" onclick="window.cfgGame._autoMineAll(true)">&#x26CF;&#xFE0F; Auto-mine ' + (unlimited ? 'all ' + owned + ' plots' : 'my best plots (fill slots)') + '</button>'
        + (slotsUsed ? '<button class="cfg-btn" style="flex:0 0 auto;padding:8px 10px;" onclick="window.cfgGame._autoMineAll(false)">Stop all</button>' : '') + '</div>'
        + (!unlimited && data.nextSlotPrice
          ? '<div style="display:flex;gap:6px;">'
            + '<button class="cfg-btn" style="flex:1;padding:8px;"' + (safeNum(p && p.gold) >= data.nextSlotPrice ? '' : ' disabled') + ' onclick="window.cfgGame._buyAutoSlot(' + data.nextSlotPrice + ',1)">&#x2795; 1 slot &mdash; ' + fmtGold(data.nextSlotPrice) + ' &#x1F4B0;</button>'
            + (data.slotPrice10 ? '<button class="cfg-btn" style="flex:1;padding:8px;"' + (safeNum(p && p.gold) >= data.slotPrice10 ? '' : ' disabled') + ' onclick="window.cfgGame._buyAutoSlot(' + data.slotPrice10 + ',10)">&#x2795; 10 slots &mdash; ' + fmtGold(data.slotPrice10) + ' &#x1F4B0;</button>' : '')
            + '</div><div style="font-size:10px;color:#777;margin-top:4px;">Each extra slot costs 2,500 gold more than the last — no limit. Members auto-mine every plot they own.</div>'
          : '')
        + '</div>'
        + '<div class="cfg-auto-card" style="border-color:rgba(124,255,155,0.3);margin-bottom:10px;">'
        + '<div style="color:#7cff9b;font-size:13px;font-weight:700;margin-bottom:6px;">&#x1F4CA; Your earnings</div>'
        + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px;">'
        + '<div style="padding:7px;border-radius:8px;background:rgba(255,255,255,.03);"><div style="color:#aaa;">&#x1F5FA;&#xFE0F; 2D auto-mining</div><div style="color:#ffd700;font-weight:800;font-size:14px;">' + fmtGold(safeNum(ams.totalGold)) + ' &#x1F4B0;</div>'
          + '<div style="color:#888;">today ' + fmtGold(amToday) + ' &#x1F4B0; + ' + fmtTm(ams.day === today ? safeNum(ams.todayTm) : 0) + ' Energy &middot; ' + fmtTm(safeNum(ams.totalTm)) + ' Energy total</div></div>'
        + '<div style="padding:7px;border-radius:8px;background:rgba(255,255,255,.03);"><div style="color:#aaa;">&#x26CF;&#xFE0F; 3D camps (workers, drills…)</div><div style="color:#9effc2;font-weight:800;font-size:14px;">' + fmtTm(safeNum(camp.earned)) + ' Energy</div>'
          + '<div style="color:#888;">spent in camps ' + fmtTm(safeNum(camp.spent)) + ' Energy</div></div></div>'
        + '<div style="font-size:10.5px;color:#999;margin-top:6px;">Auto-mining on the map and your 3D camps run separately and both add to your balances: map auto-mining pays gold plus a Energy share on every plot, 3D camps pay Energy while you play and while you&rsquo;re away. All Energy layers share one daily allowance (see the Energy ledger); anything above it is banked for the next day.</div></div>';

      var ac = data.autoConvert, acCard = '';
      if (ac) {
        var acPct = Math.min(100, safeNum(ac.usedTm) / Math.max(1, safeNum(ac.capTm)) * 100), acLeftH = Math.max(0, (Date.parse(ac.resetsAt) - Date.now()) / 36e5);
        acCard = '<div class="cfg-auto-card" style="border-color:rgba(255,216,107,0.35);margin-bottom:10px;">'
          + '<div style="color:#ffd86b;font-size:13px;font-weight:700;margin-bottom:4px;">&#x1F501; Auto-conversion: gold &rarr; Energy</div>'
          + '<div style="font-size:11px;color:#aaa;margin-bottom:6px;">Every auto-mined plot also buys a small Energy share from your fuel tank at <b style="color:#ffd86b">' + ac.priceGold + ' gold per Energy</b> (market rate + ' + ac.feePct + '% fee, set by the economy regulator). It runs until today\'s Energy allowance is used, then auto-mining pays gold only.</div>'
          + '<div class="cfg-stat-row"><span>Today</span><span>' + fmtTm(ac.usedTm) + ' / ' + fmtTm(ac.capTm) + ' Energy</span></div>'
          + '<div style="height:7px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden;margin:4px 0"><div style="height:100%;width:' + acPct.toFixed(1) + '%;background:linear-gradient(90deg,#c9971c,#ffd86b)"></div></div>'
          + '<div style="font-size:10.5px;color:#999;">Map auto-mining today: ' + fmtTm(ams.day === today ? safeNum(ams.todayTm) : 0) + ' Energy for ' + fmtGold(ams.day === today ? safeNum(ams.todayConvGold) : 0) + ' gold &middot; resets in ' + acLeftH.toFixed(1) + ' h (00:00 UTC). Your 3D camps share the same allowance.</div></div>';
      }
      bodyEl.innerHTML = [
        slotsCard,
        acCard,
        '<div class="cfg-auto-card" style="border-color:rgba(0,200,100,0.4);background:rgba(0,200,100,0.04);margin-bottom:10px;">',
        '<div style="color:#32cd32;font-size:13px;font-weight:700;margin-bottom:8px;">&#x26FD; Fuel Reserve &mdash; ' + slotsUsed + ' plot' + (slotsUsed === 1 ? '' : 's') + ' auto-mining</div>',
        '<div class="cfg-stat-row"><span>Fuel in Reserve</span><span>' + fmtGold(fuelReserve) + ' gold</span></div>',
        '<div class="cfg-stat-row"><span>Total Fuel Cost/hr</span><span>' + fmtGold(fuelPerHr) + ' gold (' + fuelPerPlot + '/plot)</span></div>',
        '<div class="cfg-stat-row"><span>Est. Hours Remaining</span><span>' + hoursLeft.toFixed(1) + ' hr</span></div>',
        '<div style="margin-top:10px;display:flex;gap:8px;">',
        '<input class="cfg-input" id="cfg-fuel-amount" type="number" min="10" placeholder="Gold to add as fuel" style="margin:0;flex:1;"/>',
        '<button class="cfg-btn green" style="white-space:nowrap;padding:8px 14px;" onclick="window.cfgGame._addFuel()">&#x26FD; Add Fuel</button>',
        '</div>',
        '<div style="color:#888;font-size:11px;margin-top:6px;">',
        fuelPerPlot + ' gold/hr per plot. Auto-mining earns half XP but runs 24/7.</div>',
        '</div>',
        toolCard,
        eventsHtml,
        '<div class="cfg-section-label">My Plots (' + slotsUsed + (data.unlimitedSlots ? ' auto-mining' : '/' + maxPlots + ' slots active') + ')</div>',
        plotRows,
        logHtml,
      ].join('');
    }).catch(function () {
      var bodyEl = panel.querySelector('.cfg-panel-body');
      if (bodyEl) bodyEl.innerHTML = '<div style="color:#888;text-align:center;padding:20px;">Could not load auto-mine status.</div>';
    });
  }

  function startAutoMine(plotId) {
    apiPost('/auto-mine', { userId: state.player.userId, plotId: plotId, action: 'start' }).then(function (data) {
      if (!state.player.autoMiningPlots) state.player.autoMiningPlots = [];
      if (state.player.autoMiningPlots.indexOf(plotId) === -1) state.player.autoMiningPlots.push(plotId);
      state.player.fuelReserve = safeNum(data.fuelReserve);
      saveSession(state.player);
      showToast('Auto-mining started!', 'success');
      renderAutoMinePanel();
    }).catch(function (e) { showToast(e.message || 'Could not start auto-mine', 'error'); });
  }

  function stopAutoMine(plotId) {
    apiPost('/auto-mine', { userId: state.player.userId, plotId: plotId, action: 'stop' }).then(function (data) {
      state.player.autoMiningPlots = (state.player.autoMiningPlots || []).filter(function(p){ return p !== plotId; });
      state.player.fuelReserve = safeNum(data.fuelReserve);
      saveSession(state.player);
      showToast('Auto-mining stopped.', 'success');
      renderAutoMinePanel();
    }).catch(function (e) { showToast(e.message || 'Could not stop auto-mine', 'error'); });
  }

  function addFuel() {
    var inp = el('cfg-fuel-amount');
    var amt = inp ? parseInt(inp.value, 10) : 0;
    if (!amt || amt < 10) { showToast('Enter at least 10 gold as fuel.', 'error'); return; }
    apiPost('/fuel/add', { userId: state.player.userId, goldAmount: amt }).then(function (data) {
      state.player.gold        = safeNum(data.goldBalance);
      state.player.fuelReserve = safeNum(data.fuelReserve);
      updateHUD();
      saveSession(state.player);
      showToast('+' + fmtGold(amt) + ' gold added as fuel!', 'success');
      renderAutoMinePanel();
    }).catch(function (e) { showToast(e.message || 'Could not add fuel', 'error'); });
  }

  function upgradePlot(plotId) {
    apiPost('/upgrade-plot', { userId: state.player.userId, plotId: plotId }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      // Update the plot in myPlots if cached
      if (state.player.myPlots) {
        state.player.myPlots.forEach(function (pl) {
          var pid = pl.plotId || pl.id;
          if (sanitizeId(pid) === plotId || pid === plotId) {
            pl.upgradeTier = data.upgradeTier;
            pl.upgradeName = data.upgradeName;
          }
        });
      }
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Plot upgraded!', 'success');
      renderMinePanel();
    }).catch(function (e) { showToast(e.message || 'Upgrade failed', 'error'); });
  }

  function upgradeStorage() {
    apiPost('/upgrade-storage', { userId: state.player.userId }).then(function (data) {
      state.player.gold         = safeNum(data.goldBalance);
      state.player.storageLevel = data.storageLevel;
      updateHUD();
      saveSession(state.player);
      showToast('Storage upgraded to ' + data.storageName + ' (' + fmtGold(data.goldCap) + ' cap)!', 'success');
      renderProfilePanel();
    }).catch(function (e) { showToast(e.message || 'Storage upgrade failed', 'error'); });
  }

  function repairTool(toolId) {
    apiPost('/repair-tool', { userId: state.player.userId, toolId: toolId }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      if (!state.player.toolConditions) state.player.toolConditions = {};
      state.player.toolConditions[toolId] = 100;
      state._fieldToolsHtml = null;   // the tool list is cached — rebuild it so the bar shows 100% now
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Tool repaired!', 'success');
      try { _loadFieldTools(); } catch (_) {}
      if (state.activePanel === 'auto-mine') renderAutoMinePanel(); else refreshOpenPanel();
    }).catch(function (e) { showToast(e.message || 'Repair failed', 'error'); });
  }

  /* =========================================================================
   *  Energy COIN PANEL
   * ========================================================================= */
  function renderOKKPanel() {
    var panel = el('cfg-okk-panel');
    if (!panel) return;
    // The Energy Wallet (connect/link, deposit, withdraw) lives in tm-wallet.js —
    // ported from X3S.tech's wallet layer and backed by the tm-wallet function.
    if (global.TMWallet && global.TMWallet.renderPanel) { global.TMWallet.renderPanel(panel); return; }
    var p   = state.player;
    var okk = safeNum(p && p.arayaEnergyBalance);

    // Conversion rates come straight from the on-chain-backed tokenomics
    // (50 gold = 1 ⚡ to buy, 25 gold per ⚡ to sell — migration 20260705000004).
    // Set them locally: no server round-trip, and critically this avoids the
    // infinite render loop that occurred when the balance response carried no
    // rate fields (okkBuyRate stayed null → renderOKKPanel re-called itself forever,
    // hammering /system-pool on every pass).
    if (state.okkBuyRate == null)  state.okkBuyRate  = 50;
    if (state.okkSellRate == null) state.okkSellRate = 25;
    if (state.okkRate == null)     state.okkRate     = 25;

    // Wallet section
    var walletSection = '';
    if (state.wallet) {
      // state.walletOKK: undefined = loading, null = error, number = balance
      var onChainStr = state.walletOKK === undefined
        ? '⏳ Loading…'
        : state.walletOKK === null
          ? '⚠️ Could not load — tap Refresh'
          : state.walletOKK.toLocaleString(undefined, { maximumFractionDigits: 4 }) + ' Energy';
      // Extra tip shown when fetch failed (e.g. Phantom flags token as spam in its UI,
      // but the balance is still fully readable via direct on-chain RPC queries).
      var spamNote = (state.walletOKK === null)
        ? '<div style="color:#ffaa00;font-size:10px;margin-top:4px;">⚠️ If Phantom shows this token as spam, the on-chain balance is still accessible — tap Refresh to retry.</div>'
        : '';
      walletSection = '<div class="cfg-okk-card" style="margin-bottom:10px;">'
        + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">'
        + '<span style="color:#00e6a0;font-size:13px;font-weight:700;">&#x1F4B3; Wallet Connected</span>'
        + '<button class="cfg-btn danger" style="font-size:11px;padding:4px 10px;" onclick="window.cfgGame._disconnectWallet()">Disconnect</button>'
        + '</div>'
        + '<div style="color:#aaa;font-size:10px;word-break:break-all;margin-bottom:4px;">' + state.wallet + '</div>'
        + '<div style="color:#c060ff;font-size:13px;font-weight:700;">On-chain Energy: ' + onChainStr + '</div>'
        + spamNote
        + '<button class="cfg-btn" style="font-size:11px;padding:4px 10px;margin-top:6px;" onclick="window.cfgGame._refreshWalletBalance()">&#x21BB; Refresh Balance</button>'
        + '</div>';
    } else {
      walletSection = '<button class="cfg-btn green" style="width:100%;padding:10px;margin-bottom:10px;" onclick="window.cfgGame._connectWallet()">'
        + '&#x1F4B3; Connect Solana Wallet</button>'
        + '<div style="color:#888;font-size:10px;text-align:center;">Works with Phantom &amp; Solflare</div>';
    }

    // Auto-fill withdraw address from connected wallet
    var wdAddr = state.wallet || '';

    panel.innerHTML = '<div class="cfg-panel-header">'
      + '<span class="cfg-panel-title">&#x26A1; ARAYA Energy (⚡)</span>'
      + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
      + '</div><div class="cfg-panel-body">'
      + '<div class="cfg-okk-card">'
      + '<div style="color:#c060ff;font-size:20px;font-weight:800;margin-bottom:4px;">&#x26A1; ' + fmtGold(okk) + ' Energy <span style="font-size:11px;font-weight:400;color:#888;">(in-game)</span></div>'
      + '<div style="color:#888;font-size:10px;margin-bottom:10px;word-break:break-all;">' + ARAYA_CONTRACT + '</div>'
      + '<a href="' + ARAYA_PUMP_URL + '" target="_blank" rel="noopener noreferrer" class="cfg-btn purple"'
      + ' style="display:block;text-align:center;padding:10px;margin-bottom:6px;">'
      + '&#x26A1; Trade ARAYA Energy (⚡) on Pump.fun</a>'
      + '<div style="color:#888;font-size:11px;text-align:center;">Earn Energy by mining ore in your 3D mines</div>'
      + '</div>'
      + walletSection
      + '<div class="cfg-section-label">Buy Energy with In-Game Gold ('
      + (state.okkBuyRate != null ? fmtGold(state.okkBuyRate) + ' gold = 1 Energy' : 'loading rate…')
      + ')</div>'
      + '<div style="display:flex;gap:8px;margin-bottom:12px;">'
      + '<input class="cfg-input" id="cfg-okk-buy-amt" type="number" min="1" placeholder="Energy amount" style="margin:0;flex:1;"/>'
      + '<button class="cfg-btn purple" style="white-space:nowrap;padding:8px 14px;" onclick="window.cfgGame._buyOKK()">Buy Energy</button>'
      + '</div>'
      + '<div class="cfg-section-label">Sell Energy for In-Game Gold ('
      + (state.okkSellRate != null ? fmtGold(state.okkSellRate) + ' gold per Energy' : 'loading rate…')
      + ')</div>'
      + '<div style="display:flex;gap:8px;margin-bottom:12px;">'
      + '<input class="cfg-input" id="cfg-okk-sell-amt" type="number" min="1" placeholder="Energy amount" style="margin:0;flex:1;"/>'
      + '<button class="cfg-btn danger" style="white-space:nowrap;padding:8px 14px;" onclick="window.cfgGame._sellOKK()">Sell Energy</button>'
      + '</div>'
      + '<div class="cfg-section-label">Deposit Energy from External Wallet</div>'
      + '<div style="color:#888;font-size:10px;margin-bottom:6px;line-height:1.45;">'
      + '&#x1F4CB; <strong>How to deposit:</strong> Send Energy tokens from Phantom to the vault, paste the Solana transaction signature below, then click Deposit. On mobile, provide the tx signature — no signing prompt needed.'
      + '</div>'
      + '<div style="display:flex;gap:6px;margin-bottom:4px;">'
      + '<input class="cfg-input" id="cfg-okk-dep-amt" type="number" min="1" placeholder="Energy amount" style="margin:0;flex:1;"/>'
      + '</div>'
      + '<input class="cfg-input" id="cfg-okk-dep-tx" type="text" placeholder="Solana transaction signature (required for mobile)" style="margin:0 0 6px;width:100%;box-sizing:border-box;"/>'
      + '<button class="cfg-btn" style="width:100%;padding:10px;margin-bottom:12px;" onclick="window.cfgGame._depositOKK()">&#x2B07; Deposit Energy</button>'
      + '<div class="cfg-section-label">Withdraw Energy to Solana Wallet</div>'
      + '<div style="display:flex;gap:6px;margin-bottom:6px;">'
      + '<input class="cfg-input" id="cfg-okk-wd-amt" type="number" min="1" placeholder="Energy amount" style="margin:0;flex:1;"/>'
      + '<input class="cfg-input" id="cfg-okk-wd-addr" type="text" value="' + wdAddr + '" placeholder="Solana wallet address" style="margin:0;flex:2;"/>'
      + '</div>'
      + '<button class="cfg-btn danger" style="width:100%;padding:10px;" onclick="window.cfgGame._withdrawOKK()">&#x2B06; Withdraw Energy</button>'
      + '<div style="color:#888;font-size:11px;margin-top:10px;text-align:center;">'
      + 'Connect your Solana wallet to see your on-chain Energy balance.<br>'
      + 'Withdrawals are processed by the Energy treasury within 24 hours.</div>'
      + '<div class="cfg-section-label" style="margin-top:14px;">&#x1F3E6; System Reserve Pool</div>'
      + '<div id="cfg-system-pool-stats" style="background:rgba(100,60,180,0.08);border:1px solid rgba(140,80,255,0.3);border-radius:8px;padding:10px;font-size:11px;color:#b090e0;">'
      + '<span class="cfg-spinner"></span> Loading pool data…</div>'
      + '</div>';

    // Fetch and display system pool stats asynchronously
    apiGet('/system-pool').then(function (data) {
      var poolEl = el('cfg-system-pool-stats');
      if (!poolEl || !data || !data.ok) return;
      poolEl.innerHTML = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">'
        + '<div><div style="color:#888;font-size:10px;">Pool Gold Balance</div><div style="color:#ffd700;font-weight:700;">' + fmtGold(data.goldBalance) + '</div></div>'
        + '<div><div style="color:#888;font-size:10px;">Total Buybacks</div><div style="color:#c0a0ff;font-weight:700;">' + (data.totalBuybacks || 0) + '</div></div>'
        + '<div><div style="color:#888;font-size:10px;">Fees Collected</div><div style="color:#bf9;">' + fmtGold(data.totalFeesCollected) + '</div></div>'
        + '<div><div style="color:#888;font-size:10px;">Sale Revenue</div><div style="color:#bf9;">' + fmtGold(data.totalSaleRevenue) + '</div></div>'
        + '</div>'
        + '<div style="margin-top:8px;color:#888;font-size:10px;">'
        + 'Fee: ' + Math.round((data.txFeeRate || 0) * 100) + '% &middot; '
        + 'Energy cost: ' + (data.energyCost || 0) + ' Energy &middot; '
        + 'System markup: ' + Math.round(((data.markupRate || 1) - 1) * 100) + '%'
        + '</div>';
    }).catch(function () {
      var poolEl = el('cfg-system-pool-stats');
      if (poolEl) poolEl.innerHTML = '<span style="color:#666;">Pool data unavailable.</span>';
    });
  }

  function buyOKK() {
    var inp = el('cfg-okk-buy-amt');
    var amt = inp ? parseInt(inp.value, 10) : 0;
    if (!amt || amt < 1) { showToast('Enter Energy amount to buy.', 'error'); return; }
    apiPost('/araya-energy/buy', { userId: state.player.userId, token: state.player.token, arayaEnergyAmount: amt }).then(function (data) {
      state.player.gold       = safeNum(data.goldBalance);
      state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
      if (data.goldPerArayaEnergy)   state.okkBuyRate  = data.goldPerArayaEnergy;
      updateHUD();
      saveSession(state.player);
      showToast('Bought ' + amt + ' Energy!', 'success');
      renderOKKPanel();
    }).catch(function (e) { showToast(e.message || 'Buy failed', 'error'); });
  }

  function sellOKK() {
    var inp = el('cfg-okk-sell-amt');
    var amt = inp ? parseInt(inp.value, 10) : 0;
    if (!amt || amt < 1) { showToast('Enter Energy amount to sell.', 'error'); return; }
    apiPost('/araya-energy/sell', { userId: state.player.userId, token: state.player.token, arayaEnergyAmount: amt }).then(function (data) {
      state.player.gold       = safeNum(data.goldBalance);
      state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
      if (data.goldPerArayaEnergy)   state.okkSellRate = data.goldPerArayaEnergy;
      updateHUD();
      saveSession(state.player);
      var goldGained = data.goldGain != null ? data.goldGain : (amt * (state.okkSellRate || 0));
      showToast('Sold ' + amt + ' Energy for ' + fmtGold(goldGained) + ' gold!', 'success');
      renderOKKPanel();
    }).catch(function (e) { showToast(e.message || 'Sell failed', 'error'); });
  }

  function depositOKK() {
    var amtEl = el('cfg-okk-dep-amt');
    var txEl  = el('cfg-okk-dep-tx');
    var amt   = amtEl ? parseInt(amtEl.value, 10) : 0;
    var tx    = txEl  ? txEl.value.trim()   : '';
    if (!amt || amt < 1) { showToast('Enter Energy amount to deposit.', 'error'); return; }

    // Fast path: tx signature provided → verify on-chain directly, no wallet
    // provider or signMessage required. This works for mobile users who connected
    // via the Phantom redirect flow (walletProvider is null after redirect).
    if (tx) {
      if (!state.wallet) { showToast('Connect a wallet first to associate the deposit.', 'error'); return; }
      sbArayaDeposit(tx, state.wallet).then(function (d) {
        var bal = d.energy != null ? safeNum(d.energy) : safeNum(state.player.arayaEnergyBalance) + safeNum(d.credited);
        state.player.arayaEnergyBalance = bal;
        updateHUD();
        saveSession(state.player);
        showToast('Deposited ' + fmtGold(safeNum(d.credited)) + ' Energy!', 'success');
        renderOKKPanel();
      }).catch(function (e) { showToast(e.message || 'Deposit failed', 'error'); });
      return;
    }

    // Signed-proof path: no tx signature — requires an active wallet provider
    // (desktop browser or Phantom in-app browser with window.phantom.solana).
    if (!state.wallet || !walletProvider || typeof walletProvider.signMessage !== 'function') {
      showToast('Provide the Solana transaction signature above, or connect a wallet that supports message signing.', 'error');
      return;
    }

    var proof = _buildWalletProofMessage('deposit', state.wallet, {
      user: state.player.userId,
      amount: String(amt),
    });
    var encoded = new TextEncoder().encode(proof.message);
    walletProvider.signMessage(encoded, 'utf8').then(function (sig) {
      var payload = {
        userId: state.player.userId,
        token: state.player.token,
        arayaEnergyAmount: amt,
        txSignature: undefined,
        walletAddress: state.wallet,
        walletSignature: _sigToHex(sig.signature || sig),
        walletMessage: proof.message,
      };
      apiPost('/araya-energy/deposit', payload).then(function (data) {
        state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
        updateHUD();
        saveSession(state.player);
        showToast('Deposited ' + (data.credited != null ? fmtGold(data.credited) : amt) + ' Energy!', 'success');
        renderOKKPanel();
      }).catch(function (e) { showToast(e.message || 'Deposit failed', 'error'); });
    }).catch(function (e) {
      showToast((e && e.message) || 'Deposit signature was cancelled.', 'error');
    });
  }

  function withdrawOKK() {
    var amtEl  = el('cfg-okk-wd-amt');
    var addrEl = el('cfg-okk-wd-addr');
    var amt    = amtEl  ? parseInt(amtEl.value, 10) : 0;
    var addr   = addrEl ? addrEl.value.trim()        : '';
    if (!amt || amt < 1) { showToast('Enter Energy amount to withdraw.', 'error'); return; }
    if (!addr)           { showToast('Enter a Solana wallet address.', 'error'); return; }
    apiPost('/araya-energy/withdraw', { userId: state.player.userId, token: state.player.token, arayaEnergyAmount: amt, walletAddress: addr }).then(function (data) {
      state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
      updateHUD();
      saveSession(state.player);
      showToast('Withdrawal request submitted! Processing within 24 hrs.', 'success');
      renderOKKPanel();
    }).catch(function (e) { showToast(e.message || 'Withdraw failed', 'error'); });
  }

  /* =========================================================================
   *  SOLANA MULTI-WALLET CONNECTION
   * ========================================================================= */

  // Phantom Universal-Link base for the v1/connect redirect protocol.
  // This flow sends the user to Phantom, they approve, then Phantom redirects
  // back to the page — keeping them in their original browser (not Phantom's
  // in-app browser).
  var PHANTOM_CONNECT_URL = 'https://phantom.app/ul/v1/connect';
  // Sign-message endpoint used in the second leg of the mobile deep-link flow
  var PHANTOM_SIGN_URL = 'https://phantom.app/ul/v1/signMessage';
  // Legacy in-app-browser fallback (still used for non-Phantom mobile wallets)
  var PHANTOM_DEEPLINK_BASE = 'https://phantom.app/ul/browse/';
  var PHANTOM_BROWSE_MARKER = 'cfg_phantom_browser';

  // localStorage key for the Phantom Connect redirect session secret
  var PHANTOM_SESSION_KEY = 'cfg_phantom_session';
  // localStorage key for the Phantom signMessage redirect session
  var PHANTOM_SIGN_KEY = 'cfg_phantom_sign';

  // Wallet provider definitions — checked in order of priority
  var WALLET_PROVIDERS = [
    {
      id      : 'phantom',
      name    : 'Phantom',
      emoji   : '👻',
      installUrl: 'https://phantom.com/download',
      available : function () {
        return !!(window.phantom && window.phantom.solana) ||
               !!(window.solana && window.solana.isPhantom);
      },
      provider  : function () {
        return (window.phantom && window.phantom.solana)
          ? window.phantom.solana
          : window.solana;
      },
    },
    {
      id      : 'solflare',
      name    : 'Solflare',
      emoji   : '☀️',
      installUrl: 'https://solflare.com/download',
      available : function () {
        return !!(window.solflare && window.solflare.isSolflare);
      },
      provider  : function () { return window.solflare; },
    },
  ];

  // Track which provider is connected so we can disconnect properly
  var walletProvider = null;

  /**
   * Convert a Uint8Array (or array-like) signature to a lowercase hex string.
   */
  function _sigToHex(sig) {
    return Array.from(sig)
      .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); })
      .join('');
  }

  function _randomNonce(len) {
    var size = len || 24;
    var bytes = new Uint8Array(size);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < size; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
    var out = '';
    for (var j = 0; j < bytes.length; j++) out += alphabet[bytes[j] % alphabet.length];
    return out;
  }

  function _buildWalletProofMessage(purpose, walletAddress, extraFields) {
    var issuedAt = new Date().toISOString();
    var nonce = _randomNonce(24);
    var lines = [
      'TerraMine Wallet Auth',
      'Purpose: ' + String(purpose || ''),
      'Wallet: ' + String(walletAddress || ''),
    ];
    if (extraFields && typeof extraFields === 'object') {
      Object.keys(extraFields).forEach(function (k) {
        var label = String(k || '').replace(/(^|_)([a-z])/g, function (_, a, b) { return (a ? ' ' : '') + b.toUpperCase(); });
        lines.push(label + ': ' + String(extraFields[k]));
      });
    }
    lines.push('Issued At: ' + issuedAt);
    lines.push('Nonce: ' + nonce);
    return { message: lines.join('\n'), issuedAt: issuedAt, nonce: nonce };
  }

  function _isMobileDevice() {
    return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  }

  function _supabaseSessionTokenFromState() {
    var tok = state.player && (state.player.supabaseToken || state.player.token);
    return (/^[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+$/.test(tok || '')) ? tok : '';
  }

  function _rememberSupabaseToken(token) {
    if (!/^[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+$/.test(token || '')) return;
    if (state.player) state.player.supabaseToken = token;
  }

  function _hasPendingPhantomRedirectParams() {
    var params = new URLSearchParams(window.location.search);
    return params.has('phantom_sign_redirect') || params.has('phantom_redirect');
  }

  function _hasDetectedWalletProvider() {
    return WALLET_PROVIDERS.some(function (w) { return w.available(); });
  }

  function _phantomAppLink(universalUrl) {
    return String(universalUrl || '').replace(/^https:\/\/phantom\.app\/ul\//i, 'phantom://ul/');
  }

  function _openPhantomLink(universalUrl) {
    var fallbackUrl = String(universalUrl || '');
    var appUrl = _phantomAppLink(fallbackUrl);
    if (!_isMobileDevice() || !appUrl || appUrl === fallbackUrl) {
      window.location.href = fallbackUrl;
      return;
    }
    var settled = false;
    var fallbackTimer = null;
    function cleanup() {
      try { document.removeEventListener('visibilitychange', onVisibilityChange); } catch (_) {}
      try { window.removeEventListener('pagehide', onPageHide); } catch (_) {}
      try { window.removeEventListener('blur', onBlur); } catch (_) {}
      if (fallbackTimer) clearTimeout(fallbackTimer);
    }
    function settle() {
      if (settled) return;
      settled = true;
      cleanup();
    }
    function onVisibilityChange() {
      if (document.hidden) settle();
    }
    function onPageHide() { settle(); }
    function onBlur() {
      fallbackTimer = setTimeout(function () {
        if (document.hidden) settle();
      }, 150);
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('blur', onBlur);
    fallbackTimer = setTimeout(function () {
      if (settled) return;
      cleanup();
      window.location.href = fallbackUrl;
    }, 1200);
    window.location.href = appUrl;
  }

  function _buildPhantomBrowseTargetHref() {
    var target = new URL(window.location.href);
    target.searchParams.delete('phantom_redirect');
    target.searchParams.delete('phantom_sign_redirect');
    target.searchParams.delete('phantom_encryption_public_key');
    target.searchParams.delete('nonce');
    target.searchParams.delete('data');
    target.searchParams.delete('errorCode');
    target.searchParams.delete('errorMessage');
    target.searchParams.set(PHANTOM_BROWSE_MARKER, '1');
    return target.toString();
  }

  function _clearPhantomBrowseMarker() {
    try {
      var url = new URL(window.location.href);
      if (!url.searchParams.has(PHANTOM_BROWSE_MARKER)) return;
      url.searchParams.delete(PHANTOM_BROWSE_MARKER);
      var next = url.pathname;
      var qs = url.searchParams.toString();
      if (qs) next += '?' + qs;
      if (url.hash) next += url.hash;
      window.history.replaceState({}, '', next);
    } catch (_) {}
  }

  function _openPhantomBrowser(targetHref) {
    var target = targetHref || _buildPhantomBrowseTargetHref();
    _openPhantomLink(PHANTOM_DEEPLINK_BASE +
      encodeURIComponent(target) +
      '?ref=' + encodeURIComponent(window.location.origin));
  }

  function _maybeAutoOpenPhantomBrowser(savedSession) {
    if (savedSession && savedSession.userId) return false;
    if (!_isMobileDevice()) return false;
    if (_hasPendingPhantomRedirectParams()) return false;
    if (_hasDetectedWalletProvider()) {
      _clearPhantomBrowseMarker();
      return false;
    }
    if ((new URLSearchParams(window.location.search)).get(PHANTOM_BROWSE_MARKER) === '1') return false;
    setTimeout(function () { _openPhantomBrowser(); }, 180);
    return true;
  }

  /* -------------------------------------------------------------------------
   *  Phantom Connect v1 redirect protocol (mobile — returns to browser)
   * -------------------------------------------------------------------------
   *  Flow:
   *    1. Generate a random 32-byte dApp keypair (for ECDH with Phantom).
   *    2. Redirect to phantom.app/ul/v1/connect with the public key + nonce.
   *    3. User approves in Phantom.
   *    4. Phantom redirects back to redirect_link with the encrypted response.
   *    5. Decrypt with our stored secret key → get wallet public key.
   *
   *  Crypto: NaCl box (X25519 + XSalsa20-Poly1305) via tweetnacl.js.
   *  Encoding: base58 via bs58.js (both loaded from CDN in the HTML).
   * ------------------------------------------------------------------------- */

  /**
   * Simple base58 encode/decode helpers.
   * Uses window.bs58 from the CDN script when available; falls back to a
   * compact self-contained implementation.
   */
  var _bs58 = (function () {
    var ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    var ALPHABET_MAP = {};
    for (var i = 0; i < ALPHABET.length; i++) ALPHABET_MAP[ALPHABET[i]] = i;

    function encode(bytes) {
      if (window.bs58 && window.bs58.encode) return window.bs58.encode(bytes);
      var digits = [0];
      for (var j = 0; j < bytes.length; j++) {
        var carry = bytes[j];
        for (var k = 0; k < digits.length; k++) {
          carry += digits[k] << 8;
          digits[k] = carry % 58;
          carry = Math.floor(carry / 58);
        }
        while (carry) { digits.push(carry % 58); carry = Math.floor(carry / 58); }
      }
      var str = '';
      for (var z = 0; bytes[z] === 0 && z < bytes.length - 1; z++) str += ALPHABET[0];
      for (var d = digits.length - 1; d >= 0; d--) str += ALPHABET[digits[d]];
      return str;
    }

    function decode(str) {
      if (window.bs58 && window.bs58.decode) {
        var r = window.bs58.decode(str);
        return r instanceof Uint8Array ? r : new Uint8Array(r);
      }
      var bytes = [0];
      for (var i = 0; i < str.length; i++) {
        if (!(str[i] in ALPHABET_MAP)) throw new Error('Invalid base58 char: ' + str[i]);
        var carry = ALPHABET_MAP[str[i]];
        for (var k = 0; k < bytes.length; k++) {
          carry += bytes[k] * 58;
          bytes[k] = carry & 0xff;
          carry >>= 8;
        }
        while (carry) { bytes.push(carry & 0xff); carry >>= 8; }
      }
      for (var z = 0; str[z] === ALPHABET[0] && z < str.length - 1; z++) bytes.push(0);
      return new Uint8Array(bytes.reverse());
    }

    return { encode: encode, decode: decode };
  }());

  /**
   * Initiate the Phantom Connect v1 redirect flow on mobile devices.
   * Stores the ephemeral dApp keypair secret in localStorage so it survives
   * the redirect and can be used to decrypt Phantom's response.
   */
  function _phantomConnectRedirect() {
    var nacl = window.nacl;
    if (!nacl || !nacl.box) {
      // tweetnacl not loaded — fall back to legacy in-app browser
      console.warn('[CFG] tweetnacl unavailable; falling back to Phantom in-app browser.');
      showToast('Opening in Phantom browser (upgrade unavailable)…', 'warning');
      _openPhantomBrowser();
      return;
    }

    try {
      var kp    = nacl.box.keyPair();
      var nonce = nacl.randomBytes(24);

      // Persist the secret key so we can decrypt Phantom's response after redirect
      localStorage.setItem(PHANTOM_SESSION_KEY, JSON.stringify({
        secretKey : Array.from(kp.secretKey),
        nonce     : Array.from(nonce),
      }));

      // Build redirect_link, preserving any existing non-phantom query parameters
      var existingParams = new URLSearchParams(window.location.search);
      // Remove any stale phantom params from a previous aborted attempt
      existingParams.delete('phantom_redirect');
      existingParams.delete('phantom_encryption_public_key');
      existingParams.delete('nonce');
      existingParams.delete('data');
      existingParams.delete('errorCode');
      existingParams.delete('errorMessage');
      existingParams.delete(PHANTOM_BROWSE_MARKER);
      existingParams.set('phantom_redirect', '1');
      var base = window.location.origin + window.location.pathname;
      var redirectLink = base + '?' + existingParams.toString();

      var params = new URLSearchParams({
        dapp_encryption_public_key : _bs58.encode(kp.publicKey),
        nonce                      : _bs58.encode(nonce),
        redirect_link              : redirectLink,
        app_url                    : window.location.origin,
        cluster                    : 'mainnet-beta',
      });

      _openPhantomLink(PHANTOM_CONNECT_URL + '?' + params.toString());
    } catch (err) {
      console.warn('[CFG] Phantom Connect redirect failed:', err);
      showToast('Opening in Phantom browser…', 'info');
      _openPhantomBrowser();
    }
  }

  /**
   * Called on page load to check whether we are returning from a
   * Phantom Connect v1 redirect.  If so, decrypts the wallet response,
   * sets state.wallet, and cleans up the URL.
   * Returns true if a redirect was handled (caller should skip normal init).
   */
  function _handlePhantomRedirect() {
    var params = new URLSearchParams(window.location.search);
    if (!params.has('phantom_redirect')) return false;

    var nacl = window.nacl;
    var sessionRaw = localStorage.getItem(PHANTOM_SESSION_KEY);
    function cleanup() {
      try {
        var cleanUrl = window.location.origin + window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      } catch (_) {}
      localStorage.removeItem(PHANTOM_SESSION_KEY);
    }

    var errorParam = params.get('errorCode') || params.get('error');
    if (errorParam) {
      var errorMsg = params.get('errorMessage') || errorParam;
      cleanup();
      showToast('Phantom connection cancelled: ' + errorMsg, 'info');
      return true;
    }

    var phantomPubKey = params.get('phantom_encryption_public_key');
    var respNonce     = params.get('nonce');
    var data          = params.get('data');

    if (!phantomPubKey || !respNonce || !data) {
      cleanup();
      showToast('Phantom redirect did not include connection data.', 'error');
      return true;
    }

    // Crypto libs can load after cfgGame.init on mobile; retry later instead of
    // consuming the redirect payload immediately.
    if (!nacl || !nacl.box) {
      return false;
    }
    if (!sessionRaw) {
      cleanup();
      showToast('Phantom connection session expired — please try connecting again.', 'error');
      return true;
    }

    try {
      var session   = JSON.parse(sessionRaw);
      var secretKey = new Uint8Array(session.secretKey);

      var decrypted = nacl.box.open(
        _bs58.decode(data),
        _bs58.decode(respNonce),
        _bs58.decode(phantomPubKey),
        secretKey
      );

      if (!decrypted) {
        showToast('Failed to decrypt Phantom response.', 'error');
        return true;
      }

      var result = JSON.parse(new TextDecoder().decode(decrypted));
      var walletPubKey = result.public_key;

      if (!walletPubKey) {
        showToast('No public key in Phantom response.', 'error');
        return true;
      }

      // Store the wallet address; full login will complete after the signMessage leg.
      state.wallet          = walletPubKey;
      state.walletSignature = null;
      state.walletSignatureMessage = null;
      walletProvider        = null;   // no JS provider object in redirect flow

      // Chain into signMessage redirect using the session Phantom returned.
      // This lets us get a real signed proof message so the server can verify
      // wallet ownership — completing the two-step mobile deep-link login.
      if (result.session && phantomPubKey) {
        cleanup();
        _phantomSignMessageRedirect(walletPubKey, phantomPubKey, result.session);
        // _phantomSignMessageRedirect() immediately navigates away; no further
        // processing needed here.
        return true;
      }

      // Fallback: session missing — wallet address is shown but the user will
      // have to reconnect to get a signature (legacy Phantom versions).
      cleanup();
      showToast('Phantom wallet connected: ' + walletPubKey.slice(0, 8) + '… (tap Continue to sign in)', 'info');
      fetchOnChainOKKBalance(walletPubKey);
      updateHUD();
      renderOKKPanel();
    } catch (err) {
      cleanup();
      console.error('[CFG] Phantom redirect decrypt error:', err);
      showToast('Phantom connection failed: ' + err.message, 'error');
    }

    return true;
  }

  /**
   * Perform the second leg of the mobile Phantom deep-link login flow.
   * Encrypts a wallet-proof message along with the Phantom session token and
   * redirects to phantom.app/ul/v1/signMessage.  On return the page handles
   * the signed response in _handlePhantomSignRedirect().
   *
   * @param {string} walletPubKey  – base58 Solana public key from /v1/connect
   * @param {string} phantomPubKeyB58 – Phantom's encryption public key (b58)
   * @param {string} sessionToken  – session string from /v1/connect response
   */
  function _phantomSignMessageRedirect(walletPubKey, phantomPubKeyB58, sessionToken) {
    var nacl = window.nacl;
    if (!nacl || !nacl.box) {
     showToast('Phantom wallet connected — tap Connect Wallet again to sign in.', 'info');
     fetchOnChainOKKBalance(walletPubKey);
     updateHUD();
     return;
    }

    try {
     var kp    = nacl.box.keyPair();
     var nonce = nacl.randomBytes(24);

     var proof = _buildWalletProofMessage('login', walletPubKey);
     var msgBytes = new TextEncoder().encode(proof.message);
     var msgB58   = _bs58.encode(msgBytes);

     var payloadBytes = new TextEncoder().encode(JSON.stringify({
       message : msgB58,
       session : sessionToken,
     }));

     var phantomPubKey = _bs58.decode(phantomPubKeyB58);
     var encrypted = nacl.box(payloadBytes, nonce, phantomPubKey, kp.secretKey);

     // Persist enough to decrypt and finish login after redirect returns
     localStorage.setItem(PHANTOM_SIGN_KEY, JSON.stringify({
       secretKey   : Array.from(kp.secretKey),
       walletPubKey: walletPubKey,
       message     : proof.message,
     }));

     // Build redirect_link for the sign return
     var signParams = new URLSearchParams(window.location.search);
     signParams.delete('phantom_redirect');
     signParams.delete('phantom_sign_redirect');
     signParams.delete('phantom_encryption_public_key');
     signParams.delete('nonce');
     signParams.delete('data');
     signParams.delete('errorCode');
     signParams.delete('errorMessage');
     signParams.delete(PHANTOM_BROWSE_MARKER);
     signParams.set('phantom_sign_redirect', '1');
     var base = window.location.origin + window.location.pathname;
     var redirectLink = base + '?' + signParams.toString();

     var params = new URLSearchParams({
       dapp_encryption_public_key : _bs58.encode(kp.publicKey),
       nonce                      : _bs58.encode(nonce),
       redirect_link              : redirectLink,
       payload                    : _bs58.encode(encrypted),
     });

     _openPhantomLink(PHANTOM_SIGN_URL + '?' + params.toString());
    } catch (err) {
     console.error('[CFG] Phantom signMessage redirect failed:', err);
     showToast('Phantom wallet connected — tap Connect Wallet again to sign in.', 'info');
     fetchOnChainOKKBalance(walletPubKey);
     updateHUD();
    }
  }

  /**
   * Called on page load to check whether we are returning from a
   * Phantom v1/signMessage redirect.  If so, decrypts the signature,
   * completes the wallet-proof, and auto-logs the user in.
   * Returns true if a sign redirect was handled.
   */
  function _handlePhantomSignRedirect() {
    var params = new URLSearchParams(window.location.search);
    if (!params.has('phantom_sign_redirect')) return false;

    var nacl = window.nacl;
    var sessionRaw = localStorage.getItem(PHANTOM_SIGN_KEY);
    function cleanup() {
      try {
        var cleanUrl = window.location.origin + window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      } catch (_) {}
      localStorage.removeItem(PHANTOM_SIGN_KEY);
    }

    var errorParam = params.get('errorCode') || params.get('error');
    if (errorParam) {
     var errorMsg = params.get('errorMessage') || errorParam;
     cleanup();
     showToast('Phantom sign cancelled: ' + errorMsg + ' — tap Connect Wallet to retry.', 'info');
     return true;
    }

    var phantomPubKey = params.get('phantom_encryption_public_key');
    var respNonce     = params.get('nonce');
    var data          = params.get('data');

    if (!phantomPubKey || !respNonce || !data) {
     cleanup();
     showToast('Phantom sign response was incomplete. Please try again.', 'error');
     return true;
    }

    // Crypto libs can load after cfgGame.init on mobile; retry later instead of
    // consuming redirect params before decrypt is possible.
    if (!nacl || !nacl.box) {
      return false;
    }
    if (!sessionRaw) {
     cleanup();
     showToast('Phantom sign session expired — please tap Connect Wallet again.', 'error');
     return true;
    }

    try {
     var session   = JSON.parse(sessionRaw);
     var secretKey = new Uint8Array(session.secretKey);

     var decrypted = nacl.box.open(
       _bs58.decode(data),
       _bs58.decode(respNonce),
       _bs58.decode(phantomPubKey),
       secretKey
     );

     if (!decrypted) {
       cleanup();
       showToast('Failed to decrypt Phantom signature — please try connecting again.', 'error');
       return true;
     }

     var result    = JSON.parse(new TextDecoder().decode(decrypted));
     var sigBytes  = _bs58.decode(result.signature);
     var sigHex    = _sigToHex(sigBytes);

     state.wallet                 = session.walletPubKey;
     state.walletSignature        = sigHex;
     state.walletSignatureMessage = session.message;
     walletProvider               = null;
     cleanup();

     fetchOnChainOKKBalance(session.walletPubKey);
     updateHUD();
     renderOKKPanel();

     // Auto-complete login
     doLoginWithWallet(state.wallet)
       .then(function () {
         showToast('✅ Signed in with Phantom wallet!', 'success');
         if (state.player) {
           setTimeout(function () { checkOKKMembership(); }, WALLET_OKK_CHECK_DELAY_MS);
         }
       })
       .catch(function (e) {
         showToast('Wallet login failed: ' + (e.message || 'Unknown error'), 'error');
       });

    } catch (err) {
     cleanup();
     console.error('[CFG] Phantom sign decrypt error:', err);
     showToast('Phantom sign failed: ' + err.message, 'error');
    }

    return true;
  }

  /**
   * Remove any existing wallet-selection modal.
   */
  function _closeWalletModal() {
    var m = document.getElementById('cfg-wallet-modal');
    if (m) m.parentNode.removeChild(m);
  }

  /**
   * Show a wallet-selection modal.  On mobile with no wallet detected, shows
   * explicit options: the Phantom Connect v1 redirect (returns user to their
   * browser after approving) and the legacy in-app-browser browse URL.
   */
  function connectWallet() {
    _closeWalletModal();

    var available = WALLET_PROVIDERS.filter(function (w) { return w.available(); });

    var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

    // Mobile with no installed wallet — show a modal with explicit options so
    // the user chooses instead of being silently redirected to a download page.
    if (available.length === 0 && isMobile) {
      var overlay = document.createElement('div');
      overlay.id = 'cfg-wallet-modal';
      overlay.style.cssText = [
        'position:fixed;inset:0;z-index:99999;',
        'background:rgba(0,0,0,0.82);',
        'display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;',
      ].join('');

      var box = document.createElement('div');
      box.style.cssText = [
        'background:#1a1a2e;border:1px solid rgba(255,255,255,0.15);',
        'border-radius:14px;padding:22px 18px;width:100%;max-width:340px;',
        'font-family:system-ui,-apple-system,sans-serif;color:#f5f5f5;',
      ].join('');

      box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">'
        + '<span style="font-size:15px;font-weight:700;">&#x1F4F1; Connect Wallet</span>'
        + '<button id="cfg-wallet-modal-close" style="background:none;border:none;color:#aaa;font-size:20px;cursor:pointer;line-height:1;">&#x2715;</button>'
        + '</div>'
        + '<div style="color:#9ca3af;font-size:11px;margin-bottom:14px;line-height:1.5;">'
        + 'Phantom is the recommended wallet. Choose how to connect:'
        + '</div>'
        + '<button id="cfg-mob-phantom-redirect" style="display:flex;align-items:center;gap:10px;width:100%;padding:13px 14px;'
        + 'margin-bottom:10px;background:#4e44ce;border:1px solid rgba(130,110,255,0.5);'
        + 'border-radius:10px;color:#fff;font-size:14px;font-weight:600;cursor:pointer;text-align:left;">'
        + '<span style="font-size:20px;">&#x1FA84;</span>'
        + '<span><div style="font-size:14px;font-weight:700;">Connect with Phantom</div>'
        + '<div style="font-size:10px;font-weight:400;color:rgba(255,255,255,0.7);">Redirects to Phantom — returns here after approval</div></span>'
        + '</button>'
        + '<button id="cfg-mob-phantom-browse" style="display:flex;align-items:center;gap:10px;width:100%;padding:13px 14px;'
        + 'margin-bottom:10px;background:#0f3460;border:1px solid rgba(255,255,255,0.12);'
        + 'border-radius:10px;color:#fff;font-size:14px;font-weight:600;cursor:pointer;text-align:left;">'
        + '<span style="font-size:20px;">&#x1F5FA;&#xFE0F;</span>'
        + '<span><div style="font-size:14px;font-weight:700;">Open Game in Phantom Browser</div>'
        + '<div style="font-size:10px;font-weight:400;color:rgba(255,255,255,0.7);">Opens this game inside Phantom\'s built-in browser</div></span>'
        + '</button>'
        + '<div style="color:#6b7280;font-size:10px;text-align:center;margin-top:8px;">'
        + 'Don\'t have a wallet app? <a href="https://phantom.com/download" target="_blank" rel="noopener noreferrer" style="color:#a78bfa;">Get Phantom</a> · '
        + '<a href="https://solflare.com/download" target="_blank" rel="noopener noreferrer" style="color:#ffb35c;">Get Solflare</a><br>'
        + '<a href="' + ARAYA_PUMP_URL + '" target="_blank" rel="noopener noreferrer" style="color:#ffd86b;">Buy ARAYA Energy on pump.fun ↗</a>'
        + '</div>';

      overlay.appendChild(box);
      document.body.appendChild(overlay);

      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) _closeWalletModal();
      });
      document.getElementById('cfg-wallet-modal-close').addEventListener('click', _closeWalletModal);
      document.getElementById('cfg-mob-phantom-redirect').addEventListener('click', function () {
        _closeWalletModal();
        _phantomConnectRedirect();
      });
      document.getElementById('cfg-mob-phantom-browse').addEventListener('click', function () {
        _closeWalletModal();
        _openPhantomBrowser();
      });
      return;
    }

    // Build modal
    var overlay = document.createElement('div');
    overlay.id = 'cfg-wallet-modal';
    overlay.style.cssText = [
      'position:fixed;inset:0;z-index:99999;',
      'background:rgba(0,0,0,0.75);',
      'display:flex;align-items:center;justify-content:center;',
    ].join('');

    var box = document.createElement('div');
    box.style.cssText = [
      'background:#1a1a2e;border:1px solid rgba(255,255,255,0.15);',
      'border-radius:14px;padding:24px 20px;width:320px;max-width:90vw;',
      'font-family:system-ui,-apple-system,sans-serif;color:#f5f5f5;',
    ].join('');

    var btnsHtml = '';
    if (available.length > 0) {
      available.forEach(function (w) {
        btnsHtml += '<button data-wallet="' + w.id + '" style="'
          + 'display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;'
          + 'margin-bottom:10px;background:#0f3460;border:1px solid rgba(255,255,255,0.12);'
          + 'border-radius:10px;color:#f5f5f5;font-size:15px;font-weight:600;cursor:pointer;">'
          + '<span style="font-size:22px;">' + w.emoji + '</span>'
          + '<span>' + w.name + '</span>'
          + '</button>';
      });
    } else {
      WALLET_PROVIDERS.forEach(function (w) {
        btnsHtml += '<a href="' + w.installUrl + '" target="_blank" rel="noopener noreferrer" style="'
          + 'display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;'
          + 'margin-bottom:10px;background:#0f3460;border:1px solid rgba(255,255,255,0.12);'
          + 'border-radius:10px;color:#f5f5f5;font-size:15px;font-weight:600;cursor:pointer;text-decoration:none;">'
          + '<span style="font-size:22px;">' + w.emoji + '</span>'
          + '<span>Install ' + w.name + '</span>'
          + '</a>';
        btnsHtml = '<div style="color:#cbd5e1;font-size:12px;line-height:1.5;margin-bottom:12px">No Solana wallet was found in this browser. Install the <b>Phantom</b> or <b>Solflare</b> browser extension, create a wallet, then reload this page.</div>' + btnsHtml
        + '<a href="' + ARAYA_PUMP_URL + '" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;padding:11px;border-radius:10px;border:1px solid rgba(255,216,107,.55);color:#ffd86b;text-decoration:none;font-weight:700;margin-bottom:8px">⚡ Buy ARAYA Energy on pump.fun ↗</a>'
        + '<button onclick="location.reload()" style="width:100%;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:none;color:#ddd;cursor:pointer">I installed it — reload</button>';
    });
      btnsHtml = '<div style="color:#cbd5e1;font-size:12px;line-height:1.5;margin-bottom:12px">No Solana wallet was found in this browser. Install the <b>Phantom</b> or <b>Solflare</b> browser extension, create a wallet, then reload this page.</div>' + btnsHtml
        + '<a href="' + ARAYA_PUMP_URL + '" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;padding:11px;border-radius:10px;border:1px solid rgba(255,216,107,.55);color:#ffd86b;text-decoration:none;font-weight:700;margin-bottom:8px">⚡ Buy ARAYA Energy on pump.fun ↗</a>'
        + '<button onclick="location.reload()" style="width:100%;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:none;color:#ddd;cursor:pointer">I installed it — reload</button>';
    }

    box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">'
      + '<span style="font-size:16px;font-weight:700;">Connect Solana Wallet</span>'
      + '<button id="cfg-wallet-modal-close" style="background:none;border:none;color:#aaa;font-size:20px;cursor:pointer;line-height:1;">&#x2715;</button>'
      + '</div>'
      + btnsHtml
      + '<div style="color:#888;font-size:11px;text-align:center;margin-top:6px;">Your keys are never shared with this game.</div>';

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) _closeWalletModal();
    });
    document.getElementById('cfg-wallet-modal-close').addEventListener('click', _closeWalletModal);

    // Handle wallet button clicks
    box.querySelectorAll('[data-wallet]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        _closeWalletModal();
        _doConnectWallet(btn.getAttribute('data-wallet'));
      });
    });
  }

  /**
   * Perform the actual wallet connection for a given provider id.
   * Signs a verification message so the game can confirm ownership.
   */
  function _doConnectWallet(providerId) {
    var def = WALLET_PROVIDERS.find(function (w) { return w.id === providerId; });
    if (!def) return;
    var provider = def.provider();
    if (!provider) {
      showToast(def.name + ' not detected. Please install the extension.', 'error');
      return;
    }

    var _afterConnect = function (pk) {
      showToast('✅ ' + def.name + ' wallet connected: ' + pk.slice(0, 8) + '…', 'success');
      fetchOnChainOKKBalance(pk);
      updateHUD();
      renderOKKPanel();
      if (state.player) {
        setTimeout(function () { checkOKKMembership(); }, WALLET_OKK_CHECK_DELAY_MS);
      }
    };

    provider.connect().then(function () {
      var pk = provider.publicKey ? provider.publicKey.toString() : null;
      if (!pk) { showToast('Wallet connected but no public key found.', 'error'); return; }

      state.wallet = pk;
      walletProvider = provider;

      // Sign a verification message to confirm ownership
      var proof = _buildWalletProofMessage('login', pk);
      var encoded = new TextEncoder().encode(proof.message);
      return provider.signMessage(encoded, 'utf8').then(function (sig) {
        state.walletSignature = _sigToHex(sig.signature || sig);
        state.walletSignatureMessage = proof.message;
        _afterConnect(pk);
      }).catch(function () {
        // signMessage not available or user cancelled
        state.walletSignature = null;
        state.walletSignatureMessage = null;
        showToast('Wallet connected, but message signing is required to continue.', 'warning');
        _afterConnect(pk);
      });
    }).catch(function (e) {
      var msg = e && e.message ? e.message : String(e);
      if (msg.toLowerCase().indexOf('rejected') !== -1 || msg.toLowerCase().indexOf('cancelled') !== -1) {
        showToast('Connection cancelled.', 'info');
      } else {
        showToast('Wallet connection failed: ' + msg, 'error');
      }
    });
  }

  function disconnectWallet() {
    if (walletProvider && typeof walletProvider.disconnect === 'function') {
      walletProvider.disconnect().catch(function () {});
    }
    walletProvider  = null;
    state.wallet          = null;
    state.walletOKK       = null;
    state.walletSignature = null;
    state.walletSignatureMessage = null;
    showToast('Wallet disconnected.', 'success');
    updateHUD();
    renderOKKPanel();
  }

  /**
   * Parse OKK balance from a successful Solana RPC `getTokenAccountsByOwner` response.
   * Returns the numeric UI-amount, or null if the response contains an RPC-level error.
   */
  function _parseOKKBalance(resp) {
    // Explicit RPC error (e.g. rate-limit, invalid params)
    if (resp && resp.error) return null;
    var accounts = (resp && resp.result && resp.result.value) ? resp.result.value : [];
    var total = 0;
    accounts.forEach(function (acc) {
      var info = acc.account && acc.account.data && acc.account.data.parsed
        && acc.account.data.parsed.info;
      if (info && info.tokenAmount) {
        // Prefer uiAmountString (always present); fall back to uiAmount for older RPCs.
        var raw = info.tokenAmount.uiAmountString !== undefined
          ? info.tokenAmount.uiAmountString
          : info.tokenAmount.uiAmount;
        var n = parseFloat(raw);
        if (!isNaN(n)) total += n;
      }
    });
    return total;
  }

  /**
   * Try one RPC endpoint for `getTokenAccountsByOwner`.
   * Resolves with a numeric balance, or rejects on any failure.
   */
  function _fetchOKKFromRPC(endpoint, walletAddress) {
    return fetch(endpoint, {
      method : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body   : JSON.stringify({
        jsonrpc: '2.0',
        id     : 1,
        method : 'getTokenAccountsByOwner',
        params : [
          walletAddress,
          { mint: OKK_CONTRACT },
          { encoding: 'jsonParsed' },
        ],
      }),
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (resp) {
      var bal = _parseOKKBalance(resp);
      if (bal === null) throw new Error('RPC error: ' + JSON.stringify(resp.error));
      return bal;
    });
  }

  /**
   * Query the Solana mainnet RPC for the OKK SPL-token balance of a wallet.
   * Tries SOLANA_RPC_ENDPOINTS in order; uses the first successful response.
   * Updates state.walletOKK and re-renders the OKK panel.
   *
   * NOTE: Phantom may flag a token as "spam" in its UI, but the underlying
   * on-chain token account is always accessible via direct RPC queries.
   */
  function fetchOnChainOKKBalance(walletAddress) {
    state.walletOKK = undefined;   // undefined = fetch in progress
    updateHUD();
    renderOKKPanel();              // show loading spinner immediately

    var endpoints = SOLANA_RPC_ENDPOINTS.slice();   // copy so we can shift off
    // Prefer a CORS-enabled RPC (Helius / configured) so balance reads don't 403
    // on the public endpoints. RUNTIME_CONFIG is loaded by runtime-config.js.
    var _rc = global.RUNTIME_CONFIG || {};
    if (_rc.SOLANA_RPC_CORS) endpoints.unshift(_rc.SOLANA_RPC_CORS);
    else if (_rc.HELIUS_API_KEY) endpoints.unshift('https://mainnet.helius-rpc.com/?api-key=' + _rc.HELIUS_API_KEY);

    function tryNext() {
      if (endpoints.length === 0) {
        // All RPC endpoints exhausted — show user-visible error in panel
        console.error('[CFG] Energy balance fetch failed: all RPC endpoints exhausted for', walletAddress);
        state.walletOKK = null;
        updateHUD();
        renderOKKPanel();
        return;
      }
      var ep = endpoints.shift();
      _fetchOKKFromRPC(ep, walletAddress).then(function (bal) {
        state.walletOKK = bal;
        updateHUD();
        renderOKKPanel();
      }).catch(function () {
        // This endpoint failed — try the next one
        tryNext();
      });
    }

    tryNext();
  }

  /* =========================================================================
   *  MAP AND PLOT GRID
   * ========================================================================= */
  function ensureGridLayer() {
    var map = global.cfgMap;
    if (!map) return;
    if (typeof L === 'undefined' || !L.layerGroup) return;
    // Create a dedicated pane that sits above the vpGrid's overlayPane (z-400) so
    // owned/claimed plot rectangles always render on top of the unclaimed outline
    // grid, even when the vpGrid draws cells before the API returns plot data.
    if (!map.getPane('cfgGridPane')) {
      map.createPane('cfgGridPane');
      map.getPane('cfgGridPane').style.zIndex = 420;
      map.getPane('cfgGridPane').style.pointerEvents = 'auto';
    }
    if (!state.gridLayer) {
      state.gridLayer = L.layerGroup().addTo(map);
    }
  }

  /** True when the plot belongs to the current player regardless of owner field name. */
  function isCurrentPlayerPlot(plotData) {
    var uid = state.player && state.player.userId;
    if (!uid || !plotData) return false;
    // System ownership trumps everything: after a buyback the plot belongs to
    // the System Reserve even if a stale ownerId from before the sale lingers
    // on the cached cell (the "sold plot still looks mine" bug).
    if (plotData.owner === _SYSTEM_USER_ID || plotData.ownerId === _SYSTEM_USER_ID) return false;
    var ownerId = plotData.ownerId || plotData.ownerUserId || plotData.owner || plotData.userId;
    if (ownerId != null && String(ownerId) === String(uid)) return true;
    // Sticky ownership fallback: if the plot is in the player's local inventory,
    // treat it as owned even when a Railway '/world-plots' merge stripped the
    // owner fields (Railway doesn't know sb_ accounts own plots). This is what
    // keeps owned plots green on login and after panning, not only after a trade.
    var pid = plotData.plotId || plotData.id;
    if (pid != null && _ownedPlotIdSet()[String(pid)]) return true;
    return false;
  }

  /** Return the effective display state for a plot. */
  function effectivePlotState(plotData) {
    var pState = plotData.state || 'unclaimed';
    var isOwn  = isCurrentPlayerPlot(plotData);

    // Any listed plot should be purple in the grid/legend.
    if (pState === 'for_sale' || plotData.price != null) {
      return 'for_sale';
    }
    // Player's own held plot — vivid green (any non-abandoned held state)
    if (isOwn && pState !== 'unclaimed' && pState !== 'abandoned') {
      return 'owned';
    }
    // Someone else's plot — blue, so it never looks like free land.
    var ownerId = plotData.ownerId || plotData.ownerUserId || plotData.owner || plotData.userId;
    if (!isOwn && ownerId && pState !== 'unclaimed' && pState !== 'abandoned') {
      return 'claimed';
    }
    // Open land → light tan outline
    return 'unclaimed';
  }

  // ⚡ energy-boundary glow on the map: your plots glow gold, other players' plots glow softly (SVG renderer)
  (function () { if (document.getElementById('tm-pc-css')) return; var st = document.createElement('style'); st.id = 'tm-pc-css';
    st.textContent = '.tm-pc-owned{filter:drop-shadow(0 0 3px rgba(255,216,107,.95)) drop-shadow(0 0 7px rgba(255,190,60,.6))}'
      + '.tm-pc-claimed{filter:drop-shadow(0 0 2px rgba(79,209,255,.7))}.tm-pc-for_sale{filter:drop-shadow(0 0 3px rgba(255,90,216,.85))}'
      // 📫 vendor post-office plots: solid gold and pulsing for everyone (Ryan 2026-10-21)
      + '.tm-pc-vendorpo{animation:tmPoGlow 2.4s ease-in-out infinite}@keyframes tmPoGlow{0%,100%{filter:drop-shadow(0 0 4px rgba(255,216,107,1)) drop-shadow(0 0 10px rgba(255,180,40,.8))}50%{filter:drop-shadow(0 0 8px rgba(255,236,150,1)) drop-shadow(0 0 18px rgba(255,190,60,.95))}}'
      + '.tm-po-pin{font-size:20px;line-height:20px;text-shadow:0 0 6px #ffd86b,0 1px 2px #000;pointer-events:auto;cursor:pointer}';
    document.head.appendChild(st); })();
  function plotColorStyle(plotState) {
    var normalizedState = (plotState === 'owned' || plotState === 'for_sale' || plotState === 'claimed') ? plotState : 'unclaimed';
    var c = PLOT_COLORS[normalizedState] || PLOT_COLORS.unclaimed;
    return { fillColor: c.fill, color: c.border, weight: 1, fillOpacity: 1, opacity: 1 };
  }

  function renderPlotCell(plotId, plotData) {
    var map = global.cfgMap;
    if (!map || !state.gridLayer) return;
    if (state.plots[plotId] && state.plots[plotId]._rect) return;

    var bounds = plotBoundsFromId(plotId);
    if (!bounds) return;  // unknown format — skip
    var pState = effectivePlotState(plotData);
    var style  = plotColorStyle(pState);
    var rect   = null;
    var _po = plotData.vendorPO && plotData.vendorPO.vendorId ? plotData.vendorPO : null;
    if (_po) style = Object.assign({}, style, { fillColor: '#ffd23f', color: '#fff3b0', weight: 2, fillOpacity: 0.95 });

    if (typeof L !== 'undefined' && L.rectangle) {
      rect = L.rectangle([[bounds.s, bounds.w], [bounds.n, bounds.e]], Object.assign({ pane: 'cfgGridPane', className: 'tm-pc tm-pc-' + pState + (_po ? ' tm-pc-vendorpo' : '') }, style));
      // Add USD value tooltip for owned/claimed plots
      var hasOwner = plotData.owner || (pState === 'owned' || pState === 'claimed' || pState === 'for_sale' ||
                      pState === 'river_owned' || pState === 'river_claimed' || pState === 'premium' ||
                      pState === 'hotspot' || pState === 'fortified');
      if (hasOwner && typeof computePlotValue === 'function') {
        var pv = plotData.plotValue || computePlotValue(plotData);
        if (pv > 0) {
          // Rough USD estimate: gold value × a tiny fraction (game gold ≠ USD, label as "est.")
          var isOwn = isCurrentPlayerPlot(plotData);
          var labelTxt = (isOwn ? '★ ' : '') + fmtGold(pv) + ' gold' + (safeNum(plotData.totalInvested) > 0 ? ' · 📈 ' + fmtGold(plotData.totalInvested) + ' invested' : '');
          // For the player's own plots, surface live town development (idle rate)
          // so the map reflects how built-up/automated each plot is.
          if (isOwn && typeof _mineSave === 'function' && typeof _mineRatePerMin === 'function') {
            try {
              var _tsv = _mineSave(plotData.plotId || plotData.id);
              if (_tsv) {
                var _trt = _mineRatePerMin(_tsv);
                var _tlvl = safeNum(_tsv.level) || 1;
                if (_trt > 0) labelTxt += ' · +' + _trt.toFixed(2) + '⚡/min';
                if (_tlvl > 1) labelTxt += ' · ⭐lvl ' + _tlvl;
              }
            } catch (e) {}
          }
          if (typeof L.tooltip === 'function') {
            rect.bindTooltip(labelTxt, { permanent: false, direction: 'top', className: 'cfg-plot-value-tip', sticky: true });
          }
        }
        // For sale: show price prominently
        if (pState === 'for_sale' && plotData.price != null) {
          var saleLabel = '🏷️ For Sale: ' + fmtGold(plotData.price) + ' gold';
          if (typeof L.tooltip === 'function') {
            rect.bindTooltip(saleLabel, { permanent: false, direction: 'top', className: 'cfg-plot-sale-tip', sticky: true });
          }
        }
      }
      (function (pd) {
        rect.on('click', function (e) {
          L.DomEvent.stopPropagation(e);  // prevent map click handler from firing too
          var info = Object.assign({ lat: (bounds.s + bounds.n) / 2, lng: (bounds.w + bounds.e) / 2 }, pd);
          showPlotInfo(info);
        });
      }(plotData));
      state.gridLayer.addLayer(rect);
      if (_po && L.marker && L.divIcon) {   // 📫 the vendor's post office — tap to open their shop
        var poM = L.marker([(bounds.s + bounds.n) / 2, (bounds.w + bounds.e) / 2], { pane: 'markerPane', icon: L.divIcon({ className: '', html: '<div class="tm-po-pin" title="' + escapeHtml(_po.shopName || 'Vendor') + ' post office">📫</div>', iconSize: [22, 22], iconAnchor: [11, 11] }) });
        poM.bindTooltip('📫 ' + escapeHtml(_po.shopName || 'Vendor') + ' — vendor post office · tap to visit the shop', { direction: 'top' });
        poM.on('click', function () { try { if (global.TMMarket) global.TMMarket.open('realshop'); setTimeout(function () { if (global.TMShop) global.TMShop.view('vshop:' + _po.vendorId); }, 350); } catch (_) {} });
        state.gridLayer.addLayer(poM); rect._poMarker = poM;
      }
      // (Ryan 2026-10-20) a tiny gold dot on every plot with investors — bigger for more invested — so the whole map shows where the money is
      var ti = safeNum(plotData.totalInvested);
      if (ti > 0 && L.circleMarker) {
        var dot = L.circleMarker([bounds.n - (bounds.n - bounds.s) * 0.22, bounds.e - (bounds.e - bounds.w) * 0.22], { pane: 'cfgGridPane', radius: Math.max(2, Math.min(6, 1.2 + Math.log10(ti + 1) * 0.9)), weight: 1, color: '#6b4a06', fillColor: '#ffd23f', fillOpacity: 0.95, interactive: false });
        state.gridLayer.addLayer(dot); rect._investDot = dot;
      }
    }
    state.plots[plotId] = Object.assign({}, plotData, { _rect: rect, _bounds: bounds });
  }

  function updatePlotColor(plotId, newState) {
    var plot = state.plots[plotId];
    if (!plot || !plot._rect) return;
    plot._rect.setStyle(plotColorStyle(newState));
    plot.state = newState;
  }

  /* ── Invested plots: blue square with a gold coin, so players can see where their gold is working ── */
  var _investIds = {}, _investMarkers = {}, _investLoadedAt = 0;
  function _investIcon() {
    return L.divIcon({ className: 'tm-invest-icon', iconSize: [22, 22], iconAnchor: [11, 11],
      html: '<div title="You have gold invested here" style="width:20px;height:20px;border-radius:4px;background:linear-gradient(145deg,#2f6fe0,#163f94);border:1.5px solid #bcd4ff;box-shadow:0 1px 4px rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;">'
        + '<div style="width:12px;height:12px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3b0,#f2c23a 45%,#a8740c);border:1px solid #6b4a06;box-shadow:inset 0 0 2px rgba(0,0,0,.35);"></div></div>' });
  }
  function _renderInvestMarkers() {
    var map = global.cfgMap; if (!map || typeof L === 'undefined' || !L.marker) return;
    if (!map.getPane('cfgInvestPane')) { map.createPane('cfgInvestPane'); map.getPane('cfgInvestPane').style.zIndex = 640; }
    Object.keys(_investMarkers).forEach(function (pid) { if (!_investIds[pid]) { map.removeLayer(_investMarkers[pid]); delete _investMarkers[pid]; } });
    Object.keys(_investIds).forEach(function (pid) {
      if (_investMarkers[pid]) return;
      var b = plotBoundsFromId(pid); if (!b) return;
      var m = L.marker([(b.s + b.n) / 2, (b.w + b.e) / 2], { icon: _investIcon(), pane: 'cfgInvestPane', keyboard: false });
      m.on('click', function () { var pd = state.plots[pid] || { plotId: pid }; showPlotInfo(Object.assign({ lat: (b.s + b.n) / 2, lng: (b.w + b.e) / 2, plotId: pid }, pd)); });
      m.bindTooltip('⚡ Your gold is invested here', { direction: 'top', offset: [0, -10] });
      m.addTo(map); _investMarkers[pid] = m;
    });
  }
  function _loadInvestMarkers(force) {
    if (!state.player || !state.player.userId) return;
    if (!force && Date.now() - _investLoadedAt < 60000) { _renderInvestMarkers(); return; }
    _investLoadedAt = Date.now();
    apiGet('/invest/my-investments?userId=' + encodeURIComponent(state.player.userId)).then(function (d) {
      _investIds = {};
      (d && d.investments || []).forEach(function (inv) { if (inv && inv.plotId && safeNum(inv.invested) > 0) _investIds[String(inv.plotId)] = true; });
      _renderInvestMarkers();
    }).catch(function () {});
  }

  /** Re-apply 'owned' color to all plots owned by the current player. */
  function refreshOwnedPlotColors() {
    if (!state.player || !state.player.userId) return;
    try { _loadInvestMarkers(false); } catch (_) {}
    Object.keys(state.plots).forEach(function (pid) {
      var plot = state.plots[pid];
      if (!plot || !plot._rect) return;
      if (plot.plotId == null) plot.plotId = pid;   // ensure id present for sticky ownership check
      if (isCurrentPlayerPlot(plot)) {
        var eff = effectivePlotState(plot);
        plot._rect.setStyle(plotColorStyle(eff));
      }
    });
  }

  /** Ensure every owned plot from inventory is present/rendered on the 2D map. */
  function syncOwnedPlotsToMap() {
    if (!state.player || !state.player.userId) return;
    var map = global.cfgMap;
    if (!map) return;
    ensureGridLayer();
    var owned = _ownedPlotEntries(state.player);
    owned.forEach(function (plot) {
      var pid = _plotEntryId(plot);
      if (!pid) return;
      var normalized = Object.assign({ plotId: pid, ownerId: state.player.userId, owner: state.player.userId, state: 'owned' }, plot);
      if (state.plots[pid] && state.plots[pid]._rect) {
        Object.assign(state.plots[pid], normalized);
        var eff = effectivePlotState(state.plots[pid]);
        state.plots[pid]._rect.setStyle(plotColorStyle(eff));
      } else {
        try { renderPlotCell(pid, normalized); }
        catch (e) { state.plots[pid] = Object.assign({}, state.plots[pid], normalized); }
      }
    });
    refreshOwnedPlotColors();
  }

  /**
   * Re-render any owned plots whose rect reference was lost (e.g. after a zoom
   * that removed the SVG container).  Ensures green overlays always remain visible.
   */
  function _reRenderOwnedPlots() {
    if (!state.player || !state.player.userId) return;
    ensureGridLayer();
    Object.keys(state.plots).forEach(function (pid) {
      var plot = state.plots[pid];
      if (!plot) return;
      if (plot.plotId == null) plot.plotId = pid;   // ensure id present for sticky ownership check
      if (!isCurrentPlayerPlot(plot)) return;
      // If the rect exists and is still on the map, nothing to do
      if (plot._rect && plot._rect._map) return;
      // Rect is missing or detached — clear the stale reference and re-render
      plot._rect = null;
      renderPlotCell(pid, plot);
    });
  }

  // Tile-key granularity for the world-plots client cache.
  // Using 2 decimal places (~1.1 km resolution) groups nearby map positions
  // into the same cache bucket, reducing redundant API calls when panning slightly.
  var _PLOT_CACHE_TTL_MS       = 30000; // 30 seconds — world-plots tile cache lifetime
  var _PLOT_LOAD_DEBOUNCE_MS   = 350;   // ms to wait after map moveend before fetching
  // Panel data cache TTLs — how long to reuse tab data before refetching
  var _RANKINGS_CACHE_TTL_MS   = 120000; // 2 min  — leaderboard sorted server-side, expensive
  var _TOOLS_CACHE_TTL_MS      = 300000; // 5 min  — tool catalog is essentially static
  var _MARKET_CACHE_TTL_MS     =  30000; // 30 s   — listings change on buy/sell events
  var _PROSPECTS_CACHE_TTL_MS  =  30000; // 30 s   — prospector state can change frequently
  var _GEM_TAB_CACHE_TTL_MS    =  30000; // 30 s   — gem inventory / workshop state
  var _CATALOG_CACHE_TTL_MS    = 3600000; // 1 hr  — specimen catalog is fully static data

  function _plotTileKey(lat, lng) {
    return parseFloat(lat).toFixed(2) + ',' + parseFloat(lng).toFixed(2);
  }

  function _applyWorldPlotsData(data) {
    var plots = Array.isArray(data) ? data
      : (data.plots || (data.claimed || []).concat(data.unclaimed || []));
    var purged = 0;
    plots.forEach(function (plot) {
      var pid = plot.plotId || plot.id;
      if (!pid) return;
      // ── SELF-HEAL OWNERSHIP (Ryan 2026-07-07): if the server says this plot
      // belongs to SOMEONE ELSE (a real non-empty owner that isn't us), drop it
      // from our local plot list + mirror. Stale/junk entries accumulated from
      // old data-loss merges are what made the Mine tab count (19) disagree with
      // the HUD (17) and the map (2). A null/missing owner never purges — that's
      // just Railway not knowing sb_ accounts (the sticky-color case).
      if (state.player && plot.owner && String(plot.owner) !== String(state.player.userId)
          && Array.isArray(state.player.myPlots)) {
        var before = state.player.myPlots.length;
        state.player.myPlots = state.player.myPlots.filter(function (p) {
          return String(p && (p.plotId || p.id || p)) !== String(pid);
        });
        if (state.player.myPlots.length < before) purged++;
      }
      if (state.plots[pid] && state.plots[pid]._rect) {
        // Rect exists — update stored data (price, state, owner) and refresh colour
        Object.assign(state.plots[pid], plot);
        var eff = effectivePlotState(state.plots[pid]);
        state.plots[pid]._rect.setStyle(plotColorStyle(eff));
      } else {
        renderPlotCell(pid, plot);
      }
    });
    if (purged > 0) {
      _dedupeMyPlots();
      saveSession(state.player); updateHUD();
      console.info('[CFG] ownership self-heal: removed ' + purged + ' plot(s) the server says belong to someone else');
    }
    // Re-apply 'owned' colour for current player
    if (state.player) refreshOwnedPlotColors();
  }

  /* ── ONE SOURCE OF TRUTH for owned-plot counts (Ryan 2026-07-07) ──────────────
   * Every count (HUD, Mine tab, profile) must derive from a deduped, validated
   * myPlots list. plotCount is SET from it, never incremented independently. */
  function _dedupeMyPlots() {
    if (!state.player || !Array.isArray(state.player.myPlots)) return 0;
    var seen = {}, out = [];
    state.player.myPlots.forEach(function (p) {
      if (!_isValidPlotEntry(p)) return;
      var pid = String(p.plotId || p.id || p);
      if (seen[pid]) {
        // merge useful fields from the duplicate before dropping it
        if (seen[pid].pricePaid == null && p.pricePaid != null) seen[pid].pricePaid = p.pricePaid;
        return;
      }
      seen[pid] = p; out.push(p);
    });
    state.player.myPlots  = out;
    state.player.plotCount = out.length;
    return out.length;
  }

  // ── Atlas-Earth-style client grid ─────────────────────────────────────────
  // Draws crisp, well-defined, clickable plot cells across the visible map at
  // high zoom so unclaimed land reads as a real grid (fixes the old "all plots
  // in a line" issue by not depending on server-generated cells). Claimed /
  // owned / for-sale plots keep their filled colours via renderPlotCell and are
  // skipped here, so there is no overlap.
  var VP_GRID_MIN_ZOOM  = 15;
  var VP_GRID_MAX_CELLS = 10000;
  function ensureVpGridLayer() {
    var map = global.cfgMap;
    if (!map) return;
    if (!state.vpGridLayer && typeof L !== 'undefined' && L.layerGroup) {
      state.vpGridLayer = L.layerGroup().addTo(map);
    }
  }
  function renderViewportGrid() {
    var map = global.cfgMap;
    if (!map || typeof L === 'undefined' || !L.rectangle) return;
    ensureVpGridLayer();
    if (!state.vpGridLayer) return;
    state.vpGridLayer.clearLayers();
    if (map.getZoom() < VP_GRID_MIN_ZOOM) return;  // grid only appears when zoomed in
    var b = map.getBounds();
    var rowStart = Math.floor(b.getSouth() / LAT_STEP), rowEnd = Math.floor(b.getNorth() / LAT_STEP);
    var colStart = Math.floor(b.getWest()  / LNG_STEP), colEnd = Math.floor(b.getEast()  / LNG_STEP);
    if ((rowEnd - rowStart + 1) * (colEnd - colStart + 1) > VP_GRID_MAX_CELLS) return;  // avoid jank
    var outline = { fillColor: 'rgba(205,170,100,0.12)', color: 'rgba(200,160,80,0.45)', weight: 1, fillOpacity: 1, opacity: 0.45 };
    for (var r = rowStart; r <= rowEnd; r++) {
      for (var c = colStart; c <= colEnd; c++) {
        var pid = 'CFG-' + r + '-' + c;
        if (state.plots[pid] && state.plots[pid]._rect) continue;  // claimed — rendered on top
        var sLat = r * LAT_STEP, wLng = c * LNG_STEP;
        var cell = L.rectangle([[sLat, wLng], [sLat + LAT_STEP, wLng + LNG_STEP]], outline);
        (function (cellPid, cLat, cLng) {
          cell.on('click', function (ev) {
            L.DomEvent.stopPropagation(ev);
            if (!state.player) { showLoginModal(); return; }
            var known = state.plots[cellPid];
            if (known) { showPlotInfo(known); return; }
            showPlotInfo({ plotId: cellPid, lat: cLat + LAT_STEP / 2, lng: cLng + LNG_STEP / 2, state: 'unclaimed' });
          });
        }(pid, sLat, wLng));
        state.vpGridLayer.addLayer(cell);
      }
    }
  }

  function loadPlotsInView() {
    var map = global.cfgMap;
    if (!map) return;
    ensureGridLayer();
    renderViewportGrid();
    var center = map.getCenter();

    // Compute request radius from the current viewport so that the backend generates
    // cells covering the actual visible area at every zoom level.  A 10% margin is
    // added beyond the visible edge; the radius is clamped to [0.01, 2.0] degrees.
    var bounds = map.getBounds();
    var dLat = (bounds.getNorth() - bounds.getSouth()) / 2;
    var dLng = (bounds.getEast()  - bounds.getWest())  / 2;
    var radius = Math.min(Math.max(Math.max(dLat, dLng) * 1.1, 0.01), 2.0);

    var tileKey = _plotTileKey(center.lat, center.lng) + ':' + radius.toFixed(4);

    // Serve from cache if data is fresh enough
    var cached = state._worldPlotsCache[tileKey];
    if (cached && Date.now() - cached.fetchedAt < _PLOT_CACHE_TTL_MS) {
      _applyWorldPlotsData(cached.data);
      return;
    }

    // De-duplicate concurrent requests for the same tile (startup fires several).
    state._plotsInFlight = state._plotsInFlight || {};
    if (state._plotsInFlight[tileKey]) return state._plotsInFlight[tileKey];
    var lat = center.lat.toFixed(5);
    var lng = center.lng.toFixed(5);
    var req = apiGet('/world-plots?lat=' + lat + '&lng=' + lng + '&radius=' + radius.toFixed(4)).then(function (data) {
      // Store in cache
      state._worldPlotsCache[tileKey] = { data: data, fetchedAt: Date.now() };
      _applyWorldPlotsData(data);
    }).catch(function () {}).then(function () { delete state._plotsInFlight[tileKey]; });
    state._plotsInFlight[tileKey] = req;
    return req;
  }

  // Debounced wrapper used by the map 'moveend' event to avoid firing a request
  // on every pixel of panning.  Direct calls (e.g. on init) bypass the debounce.
  function _debouncedLoadPlotsInView() {
    clearTimeout(state._plotLoadTimer);
    state._plotLoadTimer = setTimeout(loadPlotsInView, _PLOT_LOAD_DEBOUNCE_MS);
  }

  /** Simple client-side mineral score approximation for unclaimed plot popups. */
  function computeClientScore(lat, lng) {
    var hotspots = [
      { lat: 46.53, lng: -113.28, radius: 0.3, score: 95 },  // Flint Creek
      { lat: 46.87, lng: -113.85, radius: 0.3, score: 90 },  // Gold Creek
      { lat: 46.90, lng: -112.80, radius: 0.4, score: 85 },  // Blackfoot River
    ];
    var base = 25;
    for (var i = 0; i < hotspots.length; i++) {
      var h = hotspots[i];
      var d = Math.sqrt(Math.pow(lat - h.lat, 2) + Math.pow(lng - h.lng, 2));
      if (d < h.radius) {
        var frac = 1 - d / h.radius;
        var s    = h.score * frac + base * (1 - frac);
        if (s > base) base = s;
      }
    }
    return Math.min(100, Math.round(base));
  }

  /**
   * Returns true if lat/lng is inside any known settlement (mirrors backend isInBuildingZone).
   */
  function isInBuildingZoneClient(lat, lng) {
    for (var i = 0; i < BUILDING_ZONES_CLIENT.length; i++) {
      var zone = BUILDING_ZONES_CLIENT[i];
      var dLat = lat - zone.lat;
      var dLng = lng - zone.lng;
      if (Math.sqrt(dLat * dLat + dLng * dLng) <= zone.radius) return true;
    }
    return false;
  }

  /**
   * Client-side check: returns true if lat/lng is within a defined river corridor
   * AND is not inside a known building zone (settlement).
   * Mirrors the backend isRiverPlot() logic.
   * @param {number} lat - Latitude (must be a finite number, non-zero)
   * @param {number} lng - Longitude (must be a finite number, non-zero)
   */
  function isRiverPlotClient(lat, lng) {
    if (typeof lat !== 'number' || typeof lng !== 'number') return false;
    if (!isFinite(lat) || !isFinite(lng)) return false;
    if (lat === 0 && lng === 0) return false;
    for (var ci = 0; ci < RIVER_CORRIDORS_CLIENT.length; ci++) {
      var corridor = RIVER_CORRIDORS_CLIENT[ci];
      var pts      = corridor.points;
      var minDist  = Infinity;
      for (var pi = 0; pi < pts.length; pi++) {
        var a = pts[pi];
        if (pi + 1 < pts.length) {
          var b    = pts[pi + 1];
          var dx   = b.lng - a.lng;
          var dy   = b.lat - a.lat;
          var lenSq = dx * dx + dy * dy;
          if (lenSq > 0) {
            var t  = Math.max(0, Math.min(1, ((lng - a.lng) * dx + (lat - a.lat) * dy) / lenSq));
            var px = a.lng + t * dx;
            var py = a.lat + t * dy;
            var d  = Math.sqrt((lng - px) * (lng - px) + (lat - py) * (lat - py));
            if (d < minDist) minDist = d;
          }
        }
        var d0 = Math.sqrt((lng - a.lng) * (lng - a.lng) + (lat - a.lat) * (lat - a.lat));
        if (d0 < minDist) minDist = d0;
      }
      if (minDist <= corridor.radius) return true;
    }
    return false;
  }

  /* =========================================================================
   *  LOCATE FUNCTIONS — zoom map to player location or owned plots
   * ========================================================================= */

  /** Zoom the map to the player's current travel location (or Clark Fork default). */
  function locatePlayerOnMap() {
    var map = global.cfgMap;
    if (!map) return;
    var loc = state.currentLocation
      || (state.player && state.player.currentLocation)
      || (state.player && state.player.lastKnownLocation);
    if (loc && loc.lat && loc.lng) {
      map.setView([loc.lat, loc.lng], 14);
      hideAllPanels();
      updateRadiusCircles(loc.lat, loc.lng);
      showToast('\uD83D\uDCCD Zoomed to ' + (loc.name || 'your location'), 'success');
    } else {
      // Default: centre on Clark Fork / Missoula
      map.setView([46.87, -113.99], 13);
      hideAllPanels();
      updateRadiusCircles(46.87, -113.99);
      showToast('\uD83D\uDCCD Showing Clark Fork area', 'success');
    }
  }

  /**
   * Draw (or refresh) the claim-radius and pan-radius circles on the map, centred on
   * the player's current location.  Circles grow as the player levels up.
   * Members bypass the claim-radius restriction (their circle is shown dashed to
   * indicate it is informational only); both players and members are held to the
   * pan-radius restriction.
   *
   * @param {number} lat – centre latitude
   * @param {number} lng – centre longitude
   */
  // Buy radius (orange): new land can only be claimed this close to where you are — your current
  // location (moved by travelling) and your Home Base (your real-world location). It grows as you level up;
  // members reach 50% further. The server enforces the same numbers (buyRadiusKm).
  function _buyRadiusKm() {
    var p = state.player || {}; if (isFinite(p.buyRadiusKm) && p.buyRadiusKm > 0) return p.buyRadiusKm;
    var L = p.level || 1, base = L <= 5 ? [3, 7, 15, 30, 75][L - 1] : Math.min(600, 75 + (L - 5) * 12);
    return Math.round(base * (isMemberActive(p.membership) ? 1.5 : 1) * 10) / 10;
  }
  function updateRadiusCircles(lat, lng) {
    var map = global.cfgMap;
    if (!map || typeof L === 'undefined') return;
    if (!state.radiusLayer) state.radiusLayer = L.layerGroup().addTo(map); else state.radiusLayer.clearLayers();
    if (!state.player) return;
    var km = _buyRadiusKm(), level = state.player.level || 1;
    var c1 = L.circle([lat, lng], { radius: km * 1000, color: '#ff8c00', fillColor: '#ff8c00', fillOpacity: 0.08, weight: 3, opacity: 0.9, interactive: false });
    c1.bindTooltip('&#x1F6D2; Buy radius: ' + km + ' km around your location (Lv.' + level + ') — travel to buy further away', { direction: 'top' });
    state.radiusLayer.addLayer(c1);
    var hb = _homeBase();
    if (hb && (Math.abs(hb.lat - lat) > 0.001 || Math.abs(hb.lng - lng) > 0.001)) {
      var c2 = L.circle([hb.lat, hb.lng], { radius: km * 1000, color: '#ff8c00', fillColor: '#ff8c00', fillOpacity: 0.05, weight: 2, opacity: 0.8, dashArray: '8 6', interactive: false });
      c2.bindTooltip('&#x1F3E0; Buy radius around your Home Base: ' + km + ' km', { direction: 'top' });
      state.radiusLayer.addLayer(c2);
    }
  }


  /**
   * Zoom the map to a specific owned plot and flash-highlight it.
   * @param {string} plotId – plot ID (e.g. "CFG-104166--190015")
   */
  function locatePlotOnMap(plotId) {
    var map = global.cfgMap;
    if (!map) return;
    var bounds = plotBoundsFromId(plotId);
    if (!bounds) {
      showToast('Plot location unknown — try panning the map to find it.', 'error');
      return;
    }
    var lat = (bounds.s + bounds.n) / 2;
    var lng = (bounds.w + bounds.e) / 2;
    hideAllPanels();
    map.setView([lat, lng], 18);
    showToast('\uD83D\uDDFA\uFE0F Zoomed to plot ' + String(plotId).slice(-10), 'success');

    // Flash the plot rectangle to make it easy to spot.
    // Load the plots at the new location first (bypassing the moveend debounce)
    // so the rect is guaranteed to exist before the flash runs.
    function doFlash() {
      var plot = state.plots[plotId];
      if (!plot || !plot._rect) return;
      var originalStyle = plotColorStyle(effectivePlotState(plot));
      plot._rect.setStyle({ fillColor: '#ffffff', color: '#ffffff', weight: 3, fillOpacity: 0.9, opacity: 1 });
      setTimeout(function() {
        if (plot._rect) plot._rect.setStyle(originalStyle);
      }, 600);
      setTimeout(function() {
        if (plot._rect) plot._rect.setStyle({ fillColor: '#ffffff', color: '#ffffff', weight: 3, fillOpacity: 0.9, opacity: 1 });
      }, 1100);
      setTimeout(function() {
        if (plot._rect) plot._rect.setStyle(originalStyle);
      }, 1600);
    }

    var promise = loadPlotsInView();
    if (promise && promise.then) {
      promise.then(doFlash);
    } else {
      // Cache was used — plots are already applied synchronously
      doFlash();
    }
  }

  /**
   * Draw semi-transparent river corridor polylines and settlement zone circles on the map
   * as background visual guides so users can immediately see water vs land areas even when
   * no plot tiles have been fetched yet.  Added to the map before the plot grid layer so
   * overlays render below claim rectangles.
   */
  function drawTerrainOverlays() {
    var map = global.cfgMap;
    if (!map || typeof L === 'undefined') return;
    if (state._terrainOverlayLayer) return;  // already drawn

    state._terrainOverlayLayer = L.layerGroup().addTo(map);

    // River corridors — medium-weight blue polylines to show water zones
    RIVER_CORRIDORS_CLIENT.forEach(function (corridor) {
      var latlngs = corridor.points.map(function (p) { return [p.lat, p.lng]; });
      L.polyline(latlngs, {
        color     : '#1a8fff',
        weight    : 6,
        opacity   : 0.45,
        lineCap   : 'round',
        lineJoin  : 'round',
        interactive: false,
      }).addTo(state._terrainOverlayLayer);
    });

    // Settlement building zones — amber circles to show land / town areas
    BUILDING_ZONES_CLIENT.forEach(function (zone) {
      var radiusMeters = zone.radius * _DEG_TO_METERS;  // degrees → approximate metres
      L.circle([zone.lat, zone.lng], {
        radius      : radiusMeters,
        color       : '#ffaa33',
        fillColor   : '#ffaa33',
        fillOpacity : 0.07,
        weight      : 1,
        opacity     : 0.45,
        interactive : false,
      }).addTo(state._terrainOverlayLayer);
    });
  }

  /**
   * Add a collapsible colour legend to the bottom-right corner of the map so players
   * immediately understand what each plot colour means.
   * Legend swatches are derived from PLOT_COLORS so they stay in sync automatically.
   */
  function addMapLegend() {
    var map = global.cfgMap;
    if (!map || typeof L === 'undefined') return;
    if (state._mapLegend) return;

    // Legend entries in order: [colorKey, label]
    var entries = [
      ['owned',     'Your Plot'],
      ['claimed',   'Another Player\u2019s Plot'],
      ['for_sale',  'For Sale'],
      ['unclaimed', 'Open Land (tap to buy)'],
    ];

    var LegendControl = L.Control.extend({
      onAdd: function () {
        var div = L.DomUtil.create('div', 'cfg-map-legend');

        // Build swatch rows from PLOT_COLORS so legend stays in sync with map colours
        var rows = entries.map(function (e) {
          var c   = PLOT_COLORS[e[0]] || PLOT_COLORS.unclaimed;
          // Use the border colour (high opacity) for the swatch so it's clearly visible
          var sw  = 'background:' + c.fill + ';border-color:' + c.border;
          return '<div class="cfg-leg-row"><span class="cfg-leg-sw" style="' + sw + '"></span>' + e[1] + '</div>';
        }).join('');
        rows += '<div class="cfg-leg-row"><span style="width:12px;height:12px;border-radius:3px;background:#2659c4;border:1px solid #bcd4ff;display:inline-flex;align-items:center;justify-content:center;"><span style="width:7px;height:7px;border-radius:50%;background:#f2c23a;"></span></span>Your investments</div>';

        div.innerHTML =
          '<div class="cfg-leg-title">&#x1F5FA;&#xFE0F; Legend <em class="cfg-leg-caret">&#x25BE;</em></div>' +
          '<div class="cfg-leg-body">' + rows + '</div>';

        // Attach toggle via addEventListener (avoids inline onclick / CSP issues)
        div.querySelector('.cfg-leg-title').addEventListener('click', function () {
          div.classList.toggle('collapsed');
        });

        L.DomEvent.disableClickPropagation(div);
        return div;
      }
    });

    state._mapLegend = new LegendControl({ position: 'bottomright' });
    state._mapLegend.addTo(map);
  }

  function initMapEvents() {
    var map = global.cfgMap;
    if (!map) return;
    // Guard: only attach map event listeners once to avoid duplicates if
    // initGame() is called again after a session expiry / token refresh.
    if (state._mapEventsAttached) { loadPlotsInView(); return; }
    state._mapEventsAttached = true;
    // Draw river/building overlays first so they render below the plot grid layer
    drawTerrainOverlays();
    addMapLegend();
    try { _renderHomeBaseMarker(); } catch (_) {}
    map.on('moveend', _debouncedLoadPlotsInView);
    map.on('zoomend', function () {
      renderViewportGrid();
      _debouncedLoadPlotsInView();
      refreshOwnedPlotColors();
      _reRenderOwnedPlots();
    });
    map.on('click', function (e) {
      if (!state.player) { showLoginModal(); return; }
      if (state._travelPick) { state._travelPick = false; try { map.getContainer().style.cursor = ''; } catch (_) {} _travelQuote({ lat: e.latlng.lat, lng: e.latlng.lng }); return; }
      var lat = e.latlng.lat;
      var lng = e.latlng.lng;
      var pid = plotIdFromLatLng(lat, lng);
      var existing = state.plots[pid];
      if (existing) {
        showPlotInfo(existing);
      } else {
        showPlotInfo({
          plotId       : pid,
          state        : 'unclaimed',
          region       : regionForLatLng(lat, lng),
          lat          : lat,
          lng          : lng,
        });
      }
    });
    var container = map.getContainer ? map.getContainer() : null;
    if (container) {
      container.style.marginTop    = '48px';
      container.style.marginBottom = '60px';
    }
    loadPlotsInView();
    // Show Mindat specimen locality markers on the map
    loadSpecimenMarkersOnMap();
    loadShopSpecimensOnMap();
    loadMineralLocalityMarkers();
  }

  /**
   * Render Mindat specimen locality markers on the Leaflet map.
   * Each marker is a gem emoji at the real-world Mindat coordinates with a
   * popup showing the mineral name, rarity, and a Mindat link.
   */
  /* Every real mineral locality in the atlas on the map: one marker per place showing what is found there (all of it, in the popup),
     famous-locality specimens marked ⭐. Pictures are painted a few at a time so the map stays smooth. */
  function loadMineralLocalityMarkers() {
    var map = global.cfgMap, D = window.TMGemData, LC = window.TMGemLoc; if (!map || typeof L === 'undefined' || !D) return;
    if (state.mineralLocLayer) return;   // built once — the data is static
    var groups = {}, order = [];
    function put(lat, lng, place, item) { if (!isFinite(lat) || !isFinite(lng)) return; var k = (Math.round(lat * 4) / 4) + ',' + (Math.round(lng * 4) / 4), g = groups[k];
      if (!g) { g = groups[k] = { lat: lat, lng: lng, place: place, items: [], seen: {} }; order.push(g); }
      if (g.seen[item.key]) return; g.seen[item.key] = 1; g.items.push(item); }
    D.list.forEach(function (e) { var par = e.p && D.get(e.p); if (par && par.locs === e.locs) return;   // a variety that only inherits its species' localities
      (e.locs || []).forEach(function (l) { put(l[2], l[3], l[0] + ', ' + ((D.geo && D.geo.CC[l[1]]) || l[1]), { key: 'm:' + e.id, id: e.id, name: e.name, art: { name: e.name }, v: e.value || 0 }); }); });
    if (LC) LC.list.forEach(function (v) { put(v.lat, v.lng, v.place, { key: 'l:' + v.id, id: v.id, name: v.name, art: { specId: v.id, name: v.name }, v: 100 + (v.prem || 1), loc: v }); });
    var layer = state.mineralLocLayer = L.layerGroup(), queue = [];
    order.forEach(function (g) { g.items.sort(function (a, b) { return b.v - a.v; });
      var top = g.items[0], n = g.items.length;
      var icon = L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15],
        html: '<div class="tm-ml" style="position:relative;width:30px;height:30px;border-radius:50%;background:rgba(6,12,26,.82);border:2px solid ' + (top.loc ? '#ffd86b' : '#5ab0ff') + ';display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.6);cursor:pointer"><span class="tm-ml-i" style="font-size:14px">💎</span>'
          + (n > 1 ? '<span style="position:absolute;right:-6px;top:-6px;min-width:15px;height:15px;padding:0 3px;border-radius:8px;background:#ffd86b;color:#1a1300;font:700 9.5px/15px system-ui;text-align:center">' + n + '</span>' : '') + '</div>' });
      var mk = L.marker([g.lat, g.lng], { icon: icon, title: g.place + ' — ' + g.items.map(function (x) { return x.name; }).join(', ') });
      mk.bindPopup(function () { return '<div style="max-width:260px"><div style="font-weight:700;color:#ffd86b;font-size:12.5px;margin-bottom:4px">&#x1F4CD; ' + escapeHtml(g.place) + '</div>'
        + '<div style="max-height:230px;overflow:auto">' + g.items.map(function (x) { return '<div style="display:flex;gap:6px;align-items:center;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.08)">' + gArt(x.art, 30, '💎')
          + '<div style="flex:1;font-size:11.5px;line-height:1.25"><b>' + escapeHtml(x.name) + '</b>' + (x.loc ? '<br><span style="color:#9be29b">⭐ famous locality · ×' + x.loc.prem + ' premium</span>' : '') + '</div>'
          + '<a href="#" onclick="window.tmOpenAtlas(\'#' + x.id + '\');return false" style="font-size:11px;color:#8fb8ff">📖</a></div>'; }).join('') + '</div>'
        + '<div style="display:flex;gap:6px;margin-top:6px"><button class="cfg-btn" style="font-size:11px;padding:5px 8px" onclick="window.tmTravelTo(' + g.lat + ',' + g.lng + ',' + escapeHtml(JSON.stringify(g.place.split(',')[0])) + ')">&#x1F9ED; Travel here</button>'
        + '<button class="cfg-btn" style="font-size:11px;padding:5px 8px" onclick="window.tmFlyTo(' + g.lat + ',' + g.lng + ',13)">&#x1F50D; See plots</button></div></div>'; }, { maxWidth: 280 });
      layer.addLayer(mk); queue.push([mk, top]); });
    // paint the marker pictures a few at a time
    (function paint() { var batch = queue.splice(0, 6), done = 0; batch.forEach(function (q) { try { var e0 = q[0].getElement && q[0].getElement(); if (!e0) { queue.push(q); return; } var u = window.TMGemArt && window.TMGemArt.url(q[1].art, 26); done++; if (u) { var sp = e0.querySelector('.tm-ml-i'); if (sp) sp.outerHTML = '<img src="' + u + '" width="26" height="26" style="display:block" alt="">'; } } catch (_) {} });
      if (queue.length) setTimeout(paint, done ? 60 : 1500); })();   // markers not on the map yet (zoomed out) wait
    function vis() { var z = map.getZoom(); if (z >= 3 && !map.hasLayer(layer)) layer.addTo(map); else if (z < 3 && map.hasLayer(layer)) map.removeLayer(layer); }
    map.on('zoomend', vis); vis();
  }
  /* 🏛️ Real specimens from Merlin's Mineral & Gem Shop: each owned specimen is a "master deposit" — shown as a small
     photo rectangle at its real locality. Players mining / panning / prospecting near it can find it; the card owner
     earns a royalty on every find, sale and cut (server: mineralshop.js). */
  function loadShopSpecimensOnMap() {
    var map = global.cfgMap; if (!map || typeof L === 'undefined') return;
    if (state.shopSpecLayer) state.shopSpecLayer.clearLayers(); else state.shopSpecLayer = L.layerGroup().addTo(map);
    apiGet('/shop/specimens?status=registry').then(function (r) {
      (r && r.specimens || []).forEach(function (s) {
        if (!isFinite(+s.lat) || !isFinite(+s.lng)) return;
        var ph = (s.photos && s.photos.front) || '';
        var icon = L.divIcon({ className: '', iconSize: [44, 32], iconAnchor: [22, 16],
          html: '<div title="' + escapeHtml(s.name) + '" style="width:44px;height:32px;border:2px solid #ffd86b;border-radius:4px;background:#1a1408 ' + (ph ? 'url(\'' + escapeHtml(ph) + '\') center/cover' : '') + ';box-shadow:0 0 10px rgba(255,216,107,.7),0 2px 6px rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:flex-end;cursor:pointer">'
            + '<span style="background:#ffd86b;color:#1a1300;font:800 8px/1 system-ui;padding:1px 3px;border-radius:3px 0 0 0">1/1</span></div>' });
        var R = s.royalties || {};
        var mk = L.marker([+s.lat, +s.lng], { icon: icon, zIndexOffset: 900, title: s.name + ' — real specimen' });
        mk.bindPopup(function () {
          return '<div style="max-width:250px">' + (ph ? '<img src="' + escapeHtml(ph) + '" style="width:100%;max-height:140px;object-fit:cover;border-radius:8px;margin-bottom:4px">' : '')
            + '<div style="font-weight:800;color:#ffd86b;font-size:13px">🏛️ ' + escapeHtml(s.name) + '</div>'
            + '<div style="font:11px ui-monospace,Menlo,monospace;color:#cbbd9c">' + escapeHtml(s.id) + ' · ' + escapeHtml(s.cardId) + '</div>'
            + '<div style="font-size:11.5px;margin:4px 0">📍 ' + escapeHtml(s.locality || '') + '<br>💎 High-value specimen — worth <b>' + Number(s.goldValue || 0).toLocaleString() + '</b> gold per find within ~25 km'
            + (s.owner ? '<br>🪪 Card owner <b>' + escapeHtml(s.owner.name) + '</b> earns ' + s.royaltyPct + '% of every find, sale &amp; cut (' + Number(R.gold || 0).toLocaleString() + ' gold so far)' : '') + '</div>'
            + '<div style="display:flex;gap:5px;flex-wrap:wrap"><button class="cfg-btn" style="font-size:11px;padding:5px 8px" onclick="window.tmFlyTo(' + (+s.lat) + ',' + (+s.lng) + ',12)">🔍 Plots here</button>'
            + '<button class="cfg-btn" style="font-size:11px;padding:5px 8px" onclick="window.tmTravelTo(' + (+s.lat) + ',' + (+s.lng) + ',' + escapeHtml(JSON.stringify(String(s.locality || s.name).split(',')[0])) + ')">🧭 Travel</button>'
            + '<button class="cfg-btn" style="font-size:11px;padding:5px 8px" onclick="window.TMShop&&window.TMShop.open(' + escapeHtml(JSON.stringify(s.id)) + ')">📜 Card</button></div></div>';
        }, { maxWidth: 270 });
        state.shopSpecLayer.addLayer(mk);
      });
    }).catch(function () {});
  }
  function loadSpecimenMarkersOnMap() {
    var map = global.cfgMap;
    if (!map || typeof L === 'undefined') return;
    if (state.specimenMarkerLayer) { state.specimenMarkerLayer.clearLayers(); }
    else { state.specimenMarkerLayer = L.layerGroup().addTo(map); }

    // Fetch catalog from server
    apiGet('/specimens/catalog').then(function (data) {
      var specimens = (data && data.specimens) || [];
      var rarityColors = {
        common: '#aaaaaa', uncommon: '#2ecc71', rare: '#3498db', legendary: '#ffd700'
      };
      if (window.TMGemLoc) specimens = specimens.filter(function (sp) { return !window.TMGemLoc.get(sp.id); });   // famous localities are in the mineral-locality markers
      specimens = specimens.filter(function (sp) { return !sp.registry; });   // real specimens from Merlin's shop get their own photo tiles (loadShopSpecimensOnMap)
      var _spIdx = 0; (function _spBatch() { specimens.slice(_spIdx, _spIdx + 8).forEach(function (spec) {
        var col = rarityColors[spec.rarity] || '#ffd700';
        var icon = L.divIcon({
          className: '',
          html: '<div style="background:rgba(0,0,0,0.75);border:2px solid ' + col
            + ';border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:14px;cursor:pointer;" title="'
            + escapeHtml(spec.name) + '">' + gArt(spec, 24, escapeHtml(spec.icon || '💎')) + '</div>',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        var marker = L.marker([spec.lat, spec.lng], { icon: icon });
        var mindatLink = spec.mindatUrl
          ? '<a href="' + escapeHtml(spec.mindatUrl) + '" target="_blank" rel="noopener noreferrer" style="color:#60c0ff;font-size:10px;">Mindat ↗</a>'
          : '';
        marker.bindPopup(
          '<div style="font-size:12px;font-weight:700;color:' + col + ';">' + gArt(spec, 20, escapeHtml(spec.icon || '💎')) + ' ' + escapeHtml(spec.name) + '</div>'
          + '<div style="font-size:11px;color:#aaa;font-style:italic;">' + escapeHtml(spec.species || '') + '</div>'
          + '<div style="display:inline-block;background:' + col + '22;border:1px solid ' + col + '88;border-radius:4px;'
          + 'padding:1px 7px;font-size:10px;font-weight:700;color:' + col + ';margin:3px 0;">'
          + rarityLabel(spec.rarity) + '</div>'
          + '<div style="font-size:11px;color:#ccc;margin-top:3px;">' + escapeHtml(spec.description ? spec.description.slice(0, 100) + (spec.description.length > 100 ? '…' : '') : '') + '</div>'
          + '<div style="margin-top:4px;font-size:11px;">&#x1F4B0; ' + (spec.goldValue || 0).toLocaleString() + ' gold &nbsp; &#x26A1; ' + (spec.okkValue || 0) + ' Energy</div>'
          + (mindatLink ? '<div style="margin-top:4px;">' + mindatLink + '</div>' : '')
          + '<div style="font-size:10px;color:#666;margin-top:4px;">Mine/pan within ~' + Math.round(spec.radiusDeg * KM_PER_DEGREE) + ' km to find this specimen</div>'
        );
        state.specimenMarkerLayer.addLayer(marker);
      }); _spIdx += 8; if (_spIdx < specimens.length) setTimeout(_spBatch, 40); })();   // a few at a time — each marker paints its specimen picture
    }).catch(function () {});
  }

  /* =========================================================================
   *  ACTIVE PLAYERS ON MAP
   * ========================================================================= */

  /** Max positional jitter (degrees) applied to NPC markers at the same location.
   *  ~0.008° ≈ 600 m at Montana latitudes — keeps NPCs visually separated. */
  var NPC_POSITION_JITTER = 0.008;

  /** Ensure the Leaflet layer group for player / NPC markers exists. */
  function ensurePlayerLayer() {
    var map = global.cfgMap;
    if (!map) return;
    if (!state.playerLayer && typeof L !== 'undefined' && L.layerGroup) {
      state.playerLayer = L.layerGroup().addTo(map);
    }
  }

  /**
   * Build a Leaflet DivIcon for a player/NPC marker.
   * @param {string} icon  – emoji character (⚒️ / 💎 / ⛏️)
   * @param {string} label – username to show below the icon
   * @param {string} type  – 'self' | 'npc' | '' (other player)
   */
  function _makePlayerIcon(icon, label, type) {
    var wrapClass  = 'cfg-pm-icon-wrap' + (type ? ' ' + type : '');
    var labelClass = 'cfg-pm-label'     + (type ? ' ' + type : '');
    return L.divIcon({
      className : 'cfg-player-marker',
      html      : '<div class="cfg-pm-inner">'
                + '<div class="' + wrapClass + '"><span class="cfg-pm-icon">' + icon + '</span></div>'
                + '<span class="' + labelClass + '">' + escapeHtml(label) + '</span></div>',
      iconSize  : [1, 1],   // actual visual size handled via CSS; position:absolute + translate(-50%,-50%)
      iconAnchor: [0, 0],   // anchor at top-left of 1×1 container; CSS centers content at lat/lng
    });
  }

  /**
   * Fetch active players + NPC prospectors from the backend and
   * (re-)render them on the map.  The current player's own marker is always
   * shown even when the API returns no matching entry.
   */
  function loadActivePlayers() {
    var map = global.cfgMap;
    if (!map) return;
    ensurePlayerLayer();

    apiGet('/active-players').then(function (data) {
      if (!state.playerLayer) return;
      state.playerLayer.clearLayers();

      var myUserId = state.player && state.player.userId;
      var selfSeen = false;

      // Real players
      (data.players || []).forEach(function (p) {
        if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return;
        var isSelf = (p.userId === myUserId);
        if (isSelf) selfSeen = true;
        var icon  = p.isMember ? '💎' : '⚒️';
        var label = p.displayName || 'Miner';
        var type  = isSelf ? 'self' : '';
        var marker = L.marker([p.lat, p.lng], { icon: _makePlayerIcon(icon, label, type) });
        var uid = p.userId;
        marker.on('click', function (e) {
          L.DomEvent.stopPropagation(e);
          showSocialProfile(uid);
        });
        state.playerLayer.addLayer(marker);
      });

      // Always show the current player's own marker if the API didn't include them
      if (!selfSeen && state.player) {
        var loc = state.currentLocation || state.player.currentLocation;
        if (loc && typeof loc.lat === 'number' && typeof loc.lng === 'number') {
          var selfIcon  = isMemberActive(state.player.membership) ? '💎' : '⚒️';
          var selfLabel = state.player.displayName || 'You';
          var selfMarker = L.marker([loc.lat, loc.lng], { icon: _makePlayerIcon(selfIcon, selfLabel, 'self') });
          selfMarker.on('click', function (e) {
            L.DomEvent.stopPropagation(e);
            showSocialProfile(state.player.userId);
          });
          state.playerLayer.addLayer(selfMarker);
        }
      }

      // NPC prospectors
      (data.prospectors || []).forEach(function (np) {
        if (typeof np.lat !== 'number' || typeof np.lng !== 'number') return;
        // Slightly jitter NPC position so multiple prospectors at same loc don't stack
        var jLat = np.lat + (Math.random() - 0.5) * NPC_POSITION_JITTER;
        var jLng = np.lng + (Math.random() - 0.5) * NPC_POSITION_JITTER;
        var label = np.name ? (np.name + ' (' + (np.ownerDisplayName || 'Miner') + ')') : (np.ownerDisplayName || 'Miner');
        var marker = L.marker([jLat, jLng], { icon: _makePlayerIcon('⛏️', label, 'npc') });
        var ownerUid = np.ownerUserId;
        marker.on('click', function (e) {
          L.DomEvent.stopPropagation(e);
          showSocialProfile(ownerUid);
        });
        state.playerLayer.addLayer(marker);
      });
    }).catch(function () { /* non-fatal: map still usable without player markers */ });
  }

  /* =========================================================================
   *  INIT GAME
   * ========================================================================= */
  function initGame() {
    setTimeout(function () { try { sbLoadState(); } catch (e) {} }, 2500);
    // Open zoomed-in at a useful spot: honor ?lat/&lng deep links (Mineral Globe
    // travel), otherwise use the player's in-game location instead of the
    // whole-Clark-Fork overview.
    if (!initGame._flew) { initGame._flew = true;
      setTimeout(function () {
        try {
          var q = new URLSearchParams(location.search);
          var qlat = parseFloat(q.get('lat')), qlng = parseFloat(q.get('lng'));
          if (isFinite(qlat) && isFinite(qlng) && window.cfgMap) { window.cfgMap.setView([qlat, qlng], parseInt(q.get('z'), 10) || 15);
            var qs = q.get('spec'); if (qs && /^[A-Z0-9-]{4,40}$/i.test(qs)) setTimeout(function () { try { if (window.TMShop) window.TMShop.open(qs); } catch (_) {} }, 900);   // from the specimen registry page
            return; }
          locatePlayerOnMap();
        } catch (e) {}
      }, 1400);
    }
    try { updateTownChip(); if (!initGame._townTimer) initGame._townTimer = setInterval(updateTownChip, 5000); } catch (e) {}
    if (!state.player) return;
    state.initialized = true;
    updateHUD();
    var _lastPanel = null;
    try { _lastPanel = localStorage.getItem(LAST_PANEL_KEY); } catch (e) { /* ignore */ }
    var _deep = false; try { var _q0 = new URLSearchParams(location.search); _deep = isFinite(parseFloat(_q0.get('lat'))) && isFinite(parseFloat(_q0.get('lng'))); } catch (e) {}
    onNavTab(!_deep && _lastPanel && _lastPanel !== 'map' ? _lastPanel : 'map');   // a map link (?lat=&lng=) always opens on the map
    initMapEvents();
    try { syncOwnedPlotsToMap(); } catch (e) {}
    // (Ryan 2026-10-16) coming back up from the rock mine / crystal cavern: walk straight back into the camp from the
    // saved session instead of waiting ~30 s for the whole startup load (membership, plots, market…) to finish first
    try { var _cr = JSON.parse(localStorage.getItem('cfgCaveReturn') || 'null');
      if (_cr && _cr.reopenCamp && _cr.plotId && (!_cr.at || Date.now() - _cr.at < 15 * 60 * 1000)) { state._caveReopened = true; _reopenCamp(String(_cr.plotId), 0); } } catch (_) {}
    runStartupDataLoad('initGame', { showOverlay: true });
    // Fetch fresh membership status on startup
    fetchMembershipStatus();
    // Show active players on the map and refresh every 30 s
    loadActivePlayers();
    if (!state._playerRefreshTimer) {
      state._playerRefreshTimer = setInterval(function () { if (!document.hidden) loadActivePlayers(); }, 60000);   // (2026-10-20) once a minute, and not while the app is in the background
      // Clean up when the page goes away ('pagehide' — 'unload' is blocked by the browser's permissions policy)
      window.addEventListener('pagehide', function () {
        persistLastKnownMapPosition('unload');
        clearInterval(state._playerRefreshTimer);
        state._playerRefreshTimer = null;
        if (state._travelTimer) { clearInterval(state._travelTimer); }
        if (state._xpSyncTimer)  { clearInterval(state._xpSyncTimer); }
      }, { once: true });
    }

    // Periodic player sync (every 90 s) — picks up XP/gold/level changes from
    // auto-mining and prospector cycles that run server-side between user actions.
    if (!state._xpSyncTimer) {
      state._xpSyncTimer = setInterval(function () {
        if (state.player && !document.hidden) syncPlayer();   // (2026-10-20) not while the app is in the background
      }, 90000);
    }

    // Draw initial radius circles centred on the player's current location (if known)
    var initLoc = state.currentLocation
      || (state.player && state.player.currentLocation)
      || (state.player && state.player.lastKnownLocation);
    if (initLoc && initLoc.lat && initLoc.lng) {
      // Defer slightly so the map layer group can be created first
      setTimeout(function () { updateRadiusCircles(initLoc.lat, initLoc.lng); }, 600);
      setTimeout(function () { locatePlayerOnMap(); }, 700);
    }

    // Restore in-progress travel from the server record.
    apiGet('/player/' + state.player.userId).then(function(data) {
      if (data.travelState) {
        var ts = data.travelState;
        var arrivesAt = new Date(ts.arrivesAt).getTime();
        if (arrivesAt <= Date.now()) { if (!state.travelState) { ts._arrived = true; } }
        else if (arrivesAt > Date.now()) {
          state.travelState = ts;
          // Restore trail on map if available
          var trail = REAL_WORLD_TRAILS_CLIENT.find(function(t){ return t.destinationId === ts.destinationId; });
          if (trail) renderTrailOnMap(trail, ts.mode || 'walk');
          startTravelCountdown(ts);
          showToast('\u23F3 Journey in progress \u2014 ' + fmtCountdown(arrivesAt - Date.now()) + ' remaining to ' + (ts.destName || 'your destination'), 'info');
        }
      }
    }).catch(function() {});
  }

  /* =========================================================================
   *  SOCIAL FEATURES
   * ========================================================================= */
  /** 🏅 your special badges in Profile → Account: what each means, and which one shows next to your name */
  function _loadSpecialBadges() {
    var box = el('cfg-special-badges'), p = state.player; if (!box || !p) return;
    apiGet('/special-badges?userId=' + encodeURIComponent(p.userId)).then(function (d) {
      if (!d || !d.ok || !(d.mine || []).length) { box.innerHTML = ''; return; }
      box.innerHTML = '<div style="margin:6px 0 10px;padding:10px;border-radius:10px;border:1px solid rgba(255,216,107,.35);background:rgba(255,216,107,.05)">'
        + '<div style="font-weight:800;color:#ffd86b;font-size:13px;margin-bottom:4px">🏅 Your special badges</div>'
        + '<div style="font-size:11px;color:#aaa;margin-bottom:6px">These are one-of-a-kind honours — they\'re yours forever. Pick the one everyone sees next to your name in chat and on your profile.</div>'
        + d.mine.map(function (b) { var on = d.pinned === b.id; return '<div style="display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-top:1px solid rgba(255,255,255,.06)"><div style="font-size:22px">' + escapeHtml(b.icon) + '</div><div style="flex:1"><b style="color:' + escapeHtml(b.color) + '">' + escapeHtml(b.name) + '</b><div style="font-size:11px;color:#cbbd9c">' + escapeHtml(b.desc) + '</div></div>'
          + (on ? '<span style="font-size:11px;color:#7cff9b;font-weight:800;white-space:nowrap">✓ Showing</span>' : '<button class="cfg-btn" style="font-size:11px;padding:5px 9px;white-space:nowrap" data-pin="' + escapeHtml(b.id) + '">Show this</button>') + '</div>'; }).join('') + '</div>';
      box.querySelectorAll('[data-pin]').forEach(function (bt) { bt.onclick = function () { apiPost('/special-badges/pin', { userId: p.userId, badge: bt.getAttribute('data-pin') }).then(function () { showToast('Badge updated — everyone will see it next to your name', 'success'); _loadSpecialBadges(); }).catch(function (e) { showToast((e && e.message) || 'Could not update', 'error'); }); }; });
    }).catch(function () {});
  }
  /** 🏅 special title chip next to a player's name — tap it for a plain-English explanation (titles.js) */
  function titleChip(t) {
    if (!t || !t.icon) return '';
    return '<span class="tm-title-chip" data-tt="' + escapeHtml((t.name || '') + ' — ' + (t.desc || '')) + '" title="' + escapeHtml((t.name || '') + ' — ' + (t.desc || '')) + '" style="display:inline-block;font:800 10px/1 system-ui;padding:2px 6px;border-radius:8px;margin-right:4px;vertical-align:1px;cursor:help;color:#1a1205;background:' + escapeHtml(t.color || '#ffd86b') + '">' + escapeHtml(t.icon) + ' ' + escapeHtml(t.short || t.name || '') + '</span>';
  }
  global.TMTitleChip = titleChip;
  /* Show special-badge titles EVERYWHERE a titled player's name appears (leaderboard, social lists, active players, chat,
     market, feeds…): the server publishes the short list of titled players; a light observer finds their name in any
     game panel and puts the badge in front of it. */
  var _titled = null, _titleByName = {};
  function loadTitles() { apiGet('/titles').then(function (d) { _titled = (d && d.titles) || []; _titleByName = {}; _titled.forEach(function (t) { if (t.name) _titleByName[t.name] = t.title; }); decorateTitles(document.body); }).catch(function () {}); }
  function decorateTitles(root) {
    if (!_titled || !_titled.length || !root || !root.querySelectorAll) return;
    var names = Object.keys(_titleByName); if (!names.length) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), hits = [], n;
    while ((n = walker.nextNode())) {
      var txt = n.nodeValue; if (!txt || txt.length > 160) continue;
      var par = n.parentNode; if (!par || /^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|TITLE)$/.test(par.nodeName) || par.isContentEditable || par.closest('.tm-title-chip,[data-no-title]')) continue;
      if (!par.closest('#cfg-hud,.cfg-panel,[id^="cfg-"],[id^="tm-"],[class*="tmm"],#tm-dm')) continue;
      var t = txt.trim(); if (!t) continue;
      for (var i = 0; i < names.length; i++) { var nm = names[i];
        if (t === nm || t.indexOf(nm + ' ') === 0 || t.indexOf(nm + ':') === 0 || t.indexOf(nm + ' ·') === 0) {
          // already decorated (server-sent chip just before it)?
          var prev = n.previousSibling, k = 0; while (prev && k < 4) { if (prev.nodeType === 1 && prev.classList && prev.classList.contains('tm-title-chip')) break; prev = prev.previousSibling; k++; }
          if (prev && prev.nodeType === 1 && prev.classList && prev.classList.contains('tm-title-chip')) break;
          hits.push([n, _titleByName[nm]]); break; } }
    }
    hits.forEach(function (h) { var span = document.createElement('span'); span.innerHTML = titleChip(h[1]); var chip = span.firstChild; if (chip && h[0].parentNode) h[0].parentNode.insertBefore(chip, h[0]); });
  }
  var _tmo = null;
  try { new MutationObserver(function (muts) { if (!_titled || !_titled.length) return; clearTimeout(_tmo); _tmo = setTimeout(function () { var seen = []; muts.forEach(function (m) { if (m.target && seen.indexOf(m.target) < 0) seen.push(m.target); }); seen.forEach(function (t) { decorateTitles(t.nodeType === 1 ? t : t.parentNode); }); }, 120); }).observe(document.body, { childList: true, subtree: true }); } catch (_) {}
  setTimeout(loadTitles, 1500); setInterval(loadTitles, 10 * 60000);
  document.addEventListener('click', function (e) { var c = e.target && e.target.closest && e.target.closest('.tm-title-chip'); if (!c) return; e.stopPropagation(); showToast(c.getAttribute('data-tt'), 'info', 6000); }, true);
  /** 🗂️ a player's collection (tm-collection.js, loaded on first use) */
  /** 🎪 the 3D vendor festival — reachable from any profile (loads the festival on first use) */
  function openFestival(opts) {
    if (window.TMFestival) { window.TMFestival.open(opts || {}); return; }
    var sc = document.createElement('script'); sc.src = './tm-festival3d.js?v=' + (window.CFG_BUILD || Date.now());
    sc.onload = function () { if (window.TMFestival) window.TMFestival.open(opts || {}); }; sc.onerror = function () { try { showToast('The festival could not load — check your connection.', 'error'); } catch (_) {} }; document.head.appendChild(sc);
  }
  function openCollection(userId, tab) {
    if (window.TMCollection) { window.TMCollection.open(userId, tab); return; }
    var sc = document.createElement('script'); sc.src = './tm-collection.js?v=' + (window.CFG_BUILD || Date.now());
    sc.onload = function () { if (window.TMCollection) window.TMCollection.open(userId, tab); }; document.head.appendChild(sc);
  }
  function showSocialProfile(userId, from) {
    if (!userId) return;
    var panel = el('cfg-rankings-panel');
    if (!panel) return;
    from = (from === 'social' || from === 'social-today' || from === 'social-all' || from === 'social-online') ? from : '';
    if (from) {   // opened from the Social Hub: swap panels cleanly and come back to the same list
      var ov = el('cfg-plist'); if (ov) ov.remove();
      ov = el('cfg-online'); if (ov) ov.remove();
      hideAllPanels(); state._profileFrom = from;
    } else state._profileFrom = '';
    if (!panel.querySelector('.cfg-panel-body')) panel.innerHTML = '<div class="cfg-panel-header"><span class="cfg-panel-title">&#x1F464; Player Profile</span><button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button></div><div class="cfg-panel-body"></div>';
    var bodyEl = panel.querySelector('.cfg-panel-body');
    if (bodyEl) bodyEl.innerHTML = '<div style="text-align:center;color:#888;padding:20px;"><span class="cfg-spinner"></span> Loading profile...</div>';
    if (!panel.classList.contains('open')) {
      panel.classList.add('open');
      state.activePanel = 'rankings';
    }

    apiGet('/social/profile/' + userId).then(function (data) {
      var pr    = data.profile || {};
      var isMe  = state.player && state.player.userId === userId;
      var safeName = escapeHtml(pr.displayName || 'Miner');
      var safeUid  = sanitizeId(userId);
      state._profViewing = { userId: userId, name: pr.displayName || 'Miner' };
      // jsName is safe for use inside JS string literals in onclick attributes
      // (strip chars that could escape the string; only alphanumeric, space, common punctuation kept)
      var jsName   = String(pr.displayName || 'Miner').replace(/[^\w\s\-_.!?,]/g, '');

      // ── Action buttons (not shown for own profile) ─────────────────────
      var actionBtns = '';
      if (!isMe) {
        actionBtns = '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;margin-bottom:4px;">'
          + '<button class="cfg-btn green" style="font-size:11px;padding:5px 10px;" onclick="window.cfgGame._addFriend(\'' + safeUid + '\')">&#x2795; Add Friend</button>'
          + '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;background:rgba(100,180,255,0.12);border-color:rgba(100,180,255,0.4);" '
          + 'onclick="window.cfgGame._showTradeOfferModal(\'' + safeUid + '\',\'' + jsName + '\')">&#x1F91D; Trade</button>'
          + '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;" '
          + 'onclick="window.cfgGame._postToChat(\'[LFG] Looking for ' + jsName + '\')">&#x1F4AC; Chat</button>'
          + '</div>';
      }

      // ── Plots for sale ─────────────────────────────────────────────────
      var forSaleRows = (pr.plotsForSale || []).map(function (pl) {
        var safePid = sanitizeId(pl.plotId || '');
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;font-size:12px;border-bottom:1px solid rgba(255,255,255,0.05);">'
          + '<div style="flex:1;">'
          + '<div style="color:#ffd700;">&#x1F4CD; ' + escapeHtml(plotRegionName(pl)) + '</div>'
          + '<div style="color:#888;font-size:10px;">Score ' + (pl.mineralScore || '?') + '/100</div>'
          + '</div>'
          + '<div style="text-align:right;">'
          + '<div style="color:#32cd32;font-weight:700;">' + fmtGold(pl.price) + ' &#x1F4B0;</div>'
          + '<button class="cfg-btn green" style="font-size:10px;padding:2px 8px;margin-top:2px;" '
          + 'onclick="window.cfgGame._buyPlot(\'' + safePid + '\')">'
          + '&#x1F6D2; Buy</button>'
          + '</div></div>';
      }).join('') || '';
      var forSaleSection = (pr.plotsForSale && pr.plotsForSale.length)
        ? '<div style="color:#aaa;font-size:11px;font-weight:700;margin:6px 0 2px;">&#x1F5FA;&#xFE0F; Plots</div>' + forSaleRows
        : '';
      // everything else they're selling: market items, live auctions, specimens & gems
      var FS = pr.forSale || {}, fsRow = function (icon, name, sub, price, btn) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 0;font-size:12px;border-bottom:1px solid rgba(255,255,255,0.05);">'
          + '<div style="flex:1;min-width:0;"><div>' + icon + ' ' + name + '</div><div style="color:#888;font-size:10px;">' + sub + '</div></div>'
          + '<div style="text-align:right;white-space:nowrap;"><div style="color:#32cd32;font-weight:700;">' + price + '</div>' + btn + '</div></div>';
      };
      var _cur = function (amt, c) { return c === 'tm' ? fmtTm(amt) + ' &#x26A1;' : fmtGold(amt) + ' &#x1F4B0;'; };
      var _btn = function (fn, label) { return isMe ? '' : '<button class="cfg-btn green" style="font-size:10px;padding:2px 8px;margin-top:2px;" onclick="window.cfgGame._profMarket(\'' + fn + '\')">' + label + '</button>'; };
      var fsAssets = (FS.assets || []).map(function (l) {
        return fsRow(l.icon || '&#x1F4E6;', '<b>' + safeNum(l.qty) + '&times;</b> ' + escapeHtml(l.name || l.assetId), 'Market item' + (l.fairTm ? ' · fair ' + fmtTm(l.fairTm) + ' Energy each' : ''), _cur(l.unitPrice, l.currency) + ' <span style="color:#888;font-weight:400;font-size:10px;">each</span>', _btn('assets', '&#x1F6D2; Buy'));
      }).join('');
      var fsAuctions = (FS.auctions || []).map(function (a) {
        var left = Math.max(0, Date.parse(a.endsAt) - Date.now()), hrs = left / 3600e3;
        return fsRow(a.icon || '&#x1F528;', escapeHtml(a.title || 'Auction'), (a.bids ? a.bids + ' bid' + (a.bids === 1 ? '' : 's') : 'no bids yet') + ' · ends in ' + (hrs >= 1 ? hrs.toFixed(1) + ' h' : Math.ceil(left / 60000) + ' min'), (a.highBid ? '' : 'from ') + _cur(a.highBid || a.reserve, a.currency), _btn('auctions', '&#x1F528; Bid'));
      }).join('');
      var fsSpecs = (FS.specimens || []).map(function (s) {
        var pr2 = [s.priceGold ? fmtGold(s.priceGold) + ' &#x1F4B0;' : '', s.priceTm ? fmtTm(s.priceTm) + ' &#x26A1;' : ''].filter(Boolean).join(' / ');
        return fsRow(s.icon || '&#x1F48E;', '<span style="color:' + (s.rarityColor || '#ddd') + ';">' + escapeHtml(s.name || '') + '</span>', escapeHtml(String(s.rarity || '')) + (s.carats ? ' · ' + s.carats + ' ct' : '') + ' · ' + (s.kind === 'specimen' ? 'Specimen' : s.kind === 'cut' ? 'Cut gem' : 'Rough gem'), pr2, _btn('specimens', '&#x1F6D2; Buy'));
      }).join('');
      var fsCount = (pr.plotsForSale || []).length + (FS.assets || []).length + (FS.auctions || []).length + (FS.specimens || []).length;
      forSaleSection = fsCount
        ? '<div class="cfg-section-label">&#x1F6D2; For sale in the market (' + fsCount + ')</div>'
          + (fsAuctions ? '<div style="color:#aaa;font-size:11px;font-weight:700;margin:6px 0 2px;">&#x1F528; Live auctions</div>' + fsAuctions : '')
          + forSaleSection
          + (fsAssets ? '<div style="color:#aaa;font-size:11px;font-weight:700;margin:6px 0 2px;">&#x1F4E6; Market items</div>' + fsAssets : '')
          + (fsSpecs ? '<div style="color:#aaa;font-size:11px;font-weight:700;margin:6px 0 2px;">&#x1F48E; Specimens &amp; gems</div>' + fsSpecs : '')
        : '<div class="cfg-section-label">&#x1F6D2; For sale in the market</div><div style="color:#666;font-size:12px;">Nothing listed right now.</div>';

      // ── Prospectors for hire ───────────────────────────────────────────
      var hireRows = (pr.prospectorsForHire || []).map(function (ph) {
        var rarityColors = { common:'#aaa', uncommon:'#32cd32', rare:'#60c0ff', epic:'#da70d6', legendary:'#ffd700' };
        var rarColor = rarityColors[ph.rarity] || '#aaa';
        var jsProspName = String(ph.name || 'prospector').replace(/[^\w\s\-_.!?,]/g, '');
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;font-size:12px;border-bottom:1px solid rgba(255,255,255,0.05);">'
          + '<div style="flex:1;">'
          + '<div style="color:' + rarColor + ';font-weight:700;">⛏️ ' + escapeHtml(ph.name || 'Prospector') + '</div>'
          + '<div style="color:#888;font-size:10px;">' + (ph.rarity || '') + ' · ' + (ph.tool || 'basic_pan') + '</div>'
          + '</div>'
          + '<button class="cfg-btn" style="font-size:10px;padding:3px 8px;" '
          + 'onclick="window.cfgGame._postToChat(\'[HIRE] Looking to hire ' + jsProspName + ' from ' + jsName + '\')">'
          + '&#x1F4AC; Inquire</button>'
          + '</div>';
      }).join('') || '';
      var hireSection = (pr.prospectorsForHire && pr.prospectorsForHire.length)
        ? '<div class="cfg-section-label">&#x1F4BC; Crew for Hire</div>' + hireRows
        : '';

      // ── Top plots ──────────────────────────────────────────────────────
      state._profPlots = pr.topPlots || []; state._profPlotsQ = ''; state._profPlotsSort = 'value';
      var topPlotRows = '<div style="display:flex;gap:5px;margin-bottom:6px;"><input class="cfg-input" style="margin:0;flex:1;padding:5px 8px;font-size:12px;" placeholder="&#x1F50E; Search ' + (pr.topPlots || []).length + ' plots" oninput="window.cfgGame._profPlots(\'q\',this.value)"/>'
        + '<select class="cfg-input" style="margin:0;width:auto;padding:5px;font-size:12px;" onchange="window.cfgGame._profPlots(\'sort\',this.value)"><option value="value">Value ↓</option><option value="score">Score ↓</option><option value="invested">Most invested</option><option value="tier">Tier ↓</option></select></div>'
        + '<div id="cfg-prof-plots">' + _profPlotRows() + '</div>';
      var _unusedTopPlotRows = (pr.topPlots || []).map(function (pl) {
        var safePid = sanitizeId(pl.plotId || pl.id || '');
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;font-size:12px;border-bottom:1px solid rgba(255,255,255,0.05);">'
          + '<span style="color:#ffd700;">&#x1F4CD; ' + String(safePid).slice(-12) + '</span>'
          + '<span style="color:#aaa;flex:1;margin:0 6px;">' + escapeHtml(plotRegionName(pl)) + ' &middot; ' + (pl.mineralScore || '?') + '/100</span>'
          + '<button class="cfg-btn" style="font-size:10px;padding:3px 8px;" onclick="window.cfgGame._investFromProfile(\'' + safePid + '\')">Invest</button>'
          + '</div>';
      }).join('') || '<div style="color:#666;font-size:12px;">No plots.</div>';

      var locationBadge = pr.locationName
        ? '<div style="color:#888;font-size:11px;margin-bottom:4px;">&#x1F4CD; Currently at: ' + escapeHtml(pr.locationName) + '</div>'
        : '';
      var memberBadge = (pr.isMember
        ? '<span style="background:rgba(100,180,255,0.15);color:#60c0ff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:10px;border:1px solid rgba(100,180,255,0.3);">&#x1F4CE; Member</span> '
        : '')
        + (pr.investor   // ⚡ backs the game with ARAYA Energy
          ? '<span title="Brought ARAYA Energy into the game" style="background:rgba(124,255,155,0.12);color:#7cff9b;font-size:10px;font-weight:700;padding:2px 7px;border-radius:10px;border:1px solid rgba(124,255,155,0.35);">' + escapeHtml(pr.investor.icon || '⚡') + ' ' + escapeHtml(pr.investor.name || 'Investor') + '</span> '
          : '')
        + (pr.holder
          ? '<span title="Holds ARAYA Energy in their wallet" style="background:rgba(127,216,255,0.12);color:#9fd8ff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:10px;border:1px solid rgba(127,216,255,0.35);">' + escapeHtml(pr.holder.icon || '🤝') + ' ' + escapeHtml(pr.holder.name || 'Holder') + '</span> '
          : '');

      if (bodyEl) {
        var backBtn = state._profileFrom
          ? '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;margin-bottom:12px;" onclick="window.cfgGame._profileBack()">&larr; ' + (state._profileFrom === 'social' ? 'Social Hub' : state._profileFrom === 'social-online' ? 'Playing right now' : state._profileFrom === 'social-today' ? 'Active today' : 'All players') + '</button>'
          : '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;margin-bottom:12px;" onclick="window.cfgGame._showPanel(\'rankings\')">&larr; Rankings</button>';
        bodyEl.innerHTML = backBtn
          + locationBadge
          + '<div class="cfg-stat-row"><span>Player</span><span>' + memberBadge + safeName + '</span></div>'
          + '<div class="cfg-stat-row"><span>Level</span><span>Lv.' + (pr.level || 1) + ' &mdash; ' + escapeHtml(pr.levelName || '') + '</span></div>'
          + '<div class="cfg-stat-row"><span>XP</span><span>' + fmtGold(pr.xp || 0) + ' &#x2B50;</span></div>'
          + '<div class="cfg-stat-row"><span>Plots</span><span>' + (pr.plotCount || 0) + '</span></div>'
          + '<div class="cfg-stat-row"><span>Friends</span><span>' + (pr.friendCount || 0) + '</span></div>'
          + '<button class="cfg-btn" style="width:100%;margin:10px 0 4px;min-height:44px;font-weight:800;border-color:#ffd86b;color:#ffd86b" onclick="window.cfgGame._openCollection(\'' + sanitizeId(userId) + '\')">&#x1F5C2;&#xFE0F; Browse ' + (isMe ? 'my' : safeName + '\'s') + ' collection</button>'
          + (isMe ? '<button class="cfg-btn" style="width:100%;margin:4px 0;min-height:44px;font-weight:800;border-color:#7cff9b;color:#7cff9b" onclick="window.cfgGame._openCollection(\'' + sanitizeId(userId) + '\', \'money\')">💰 My orders, payments &amp; vendor sales (escrow)</button>' : '')
          + '<button class="cfg-btn" style="width:100%;margin:4px 0;min-height:40px;font-weight:700;border-color:#8fd0ff;color:#8fd0ff" onclick="window.cfgGame._openPlayStyle(\'' + sanitizeId(userId) + '\')">🎭 ' + (isMe ? 'My' : safeName + '\'s') + ' play style</button>'
          + '<button class="cfg-btn" style="width:100%;margin:4px 0;min-height:44px;font-weight:800;border-color:#ff9cf6;color:#ff9cf6" onclick="window.cfgGame._openFestival({ visit: \'' + sanitizeId(userId) + '\' })">🎪 ' + (isMe ? 'Go to the 3D Vendor Festival' : 'Find ' + safeName + ' at the 3D Vendor Festival') + '</button>'
          + _showcaseHtml(pr)
          + actionBtns
          + forSaleSection
          + hireSection
          + '<div class="cfg-section-label">Top Plots</div>'
          + topPlotRows;
      }
    }).catch(function () {
      if (bodyEl) bodyEl.innerHTML = '<div style="text-align:center;color:#888;padding:20px;">Could not load profile.</div>';
    });
  }

  /** A player's showcase on their profile: badges, prestige & trophies, how they earn, their Gem Bot Factory
   *  and the best jewelry & specimens they have on display — so everyone can see what's possible. */
  function _showcaseHtml(pr) {
    var sc = pr.showcase || {}, E = pr.earning || null, h = '';
    var chip = function (t, col) { return '<span style="display:inline-block;margin:2px 3px 2px 0;padding:3px 8px;border-radius:10px;font-size:11px;border:1px solid ' + (col || 'rgba(255,216,107,.45)') + ';background:rgba(255,255,255,.04)">' + t + '</span>'; };
    var badges = (pr.badges || []).map(function (b) { return chip(escapeHtml(typeof b === 'string' ? b : (b.icon || '🏅') + ' ' + (b.name || b.id || ''))); }).join('');
    if (sc.factory) {
      var P = sc.prestige || { trophies: [] };
      h += '<div style="margin:10px 0 6px;padding:10px;border-radius:12px;background:linear-gradient(135deg,rgba(255,182,39,.16),rgba(0,0,0,.15));border:1px solid rgba(255,182,39,.5)">'
        + '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px"><b style="color:#ffd86b;font-size:14px">👑 Prestige ' + (P.level || 0) + '</b><span style="font-size:12px;color:#ccc">' + fmtGold(P.points || 0) + ' pts · rewards ×' + (P.mult || 1).toFixed(2) + '</span></div>'
        + '<div style="margin-top:4px">' + (P.trophies || []).map(function (t) { return chip(t.icon + ' ' + escapeHtml(t.name)); }).join('') + '</div>' + (badges ? '<div>' + badges + '</div>' : '') + '</div>';
      var S = sc.stats || {}, TC = sc.tierCounts || {};
      h += '<div class="cfg-section-label">🏭 Gem Bot Factory</div>'
        + '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;font-size:11px;text-align:center">'
        + [['🤖', S.bots, 'Gem Bots'], ['🖨️', S.printers, 'printers'], ['💎', fmtGold(S.gemsCut), 'stones cut'], ['🧙', S.jewelryMade, 'jewels made'], ['🕯️', S.onDisplay + '/' + S.pedestals, 'on display'], ['⚡', fmtGold(S.displayTmPerDay), 'Energy/day from displays']].map(function (k) { return '<div style="padding:6px;border-radius:8px;background:rgba(255,255,255,.04)"><div style="font-size:15px;font-weight:800;color:#ffd86b">' + k[0] + ' ' + k[1] + '</div><div style="color:#999">' + k[2] + '</div></div>'; }).join('') + '</div>'
        + '<div style="font-size:11px;color:#aaa;margin:5px 0">Showroom worth ' + fmtGold(S.showroomValue) + ' gold · ' + ['legendary', 'epic', 'rare', 'uncommon', 'common'].filter(function (k) { return TC[k]; }).map(function (k) { return TC[k] + ' ' + k; }).join(' · ') + '</div>';
      if ((sc.topJewelry || []).length) h += '<div class="cfg-section-label">💍 Finest jewelry on display</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px">' + sc.topJewelry.map(function (j) {
        return '<details style="padding:7px;border-radius:10px;background:rgba(0,0,0,.25);border:1px solid ' + j.tierColor + '"><summary style="cursor:pointer;list-style:none"><div style="font-size:11px;font-weight:800;color:' + j.tierColor + '">' + escapeHtml(j.tierName) + ' ' + escapeHtml(j.kind) + '</div><div style="font-size:12.5px;font-weight:700">' + (j.icon || '💍') + ' ' + escapeHtml(j.name) + '</div><div style="font-size:11px;color:#ccc">' + fmtGold(j.valueGold) + ' gold · <span style="color:#7cff9b">' + j.tmPerDay + ' Energy/day</span></div></summary>'
          + '<div style="font-size:11px;color:#bbb;margin-top:4px;line-height:1.45">' + (j.stone ? escapeHtml(j.stone) + (j.carats ? ' · ' + j.carats + ' ct' : '') + (j.quality ? ' · ' + escapeHtml(j.quality) : '') + '<br>' : '') + (j.design ? escapeHtml(j.design) + (j.facets ? ' · ' + j.facets + ' facets' : '') + '<br>' : '') + (j.metal ? 'Set in ' + escapeHtml(j.metal) + '<br>' : '') + (j.magic ? '✨ Magic ' + j.magic + '<br>' : '')
          + (j.abilities || []).map(function (a) { return a.icon + ' ' + escapeHtml(a.text); }).join('<br>') + '</div></details>'; }).join('') + '</div>';
      if ((sc.museum || []).length) h += '<div class="cfg-section-label">🏛️ Museum</div>' + sc.museum.map(function (x) { return '<div style="display:flex;justify-content:space-between;font-size:12px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.05)"><span>' + (x.icon || '💎') + ' <b style="color:' + x.tierColor + '">' + escapeHtml(x.tierName) + '</b> ' + escapeHtml(x.name) + '</span><span style="color:#7cff9b">' + x.tmPerDay + ' Energy/d</span></div>'; }).join('');
    } else if (badges) h += '<div class="cfg-section-label">🏅 Badges</div>' + badges;
    if (E) {
      h += '<div class="cfg-section-label">📈 How they earn</div><div style="font-size:11.5px;color:#ccc;line-height:1.55">Share of the daily Energy rewards <b style="color:#7cff9b">×' + (E.rewardWeight || 0).toFixed(2) + '</b> = loyalty ' + E.loyaltyPart + ' (' + E.loyaltyDays + ' days) × level ×' + E.levelMult + ' × lock-up ×' + E.lockBoost + (E.prestigeMult > 1 ? ' × prestige ×' + E.prestigeMult : '') + '<br>'
        + '⛏️ ' + (E.working != null ? E.working : E.autoMining) + ' of ' + E.plots + ' plots mining'
        + (E.crewMining ? ' (' + E.autoMining + ' by the owner · <span style="color:#7cff9b">' + E.crewMining + ' by investor crews</span>)' : '')
        + (E.investorBacked ? ' · 🏦 ' + E.investorBacked + ' investor-backed' : '') + ' · 🏗️ ' + E.developedPlots + ' developed · 💍 ' + E.campWorkersJewelry + ' camp workers wearing jewelry' + (E.tmLocked ? ' · 🔒 ' + fmtGold(E.tmLocked) + ' Energy locked' : '') + '</div>';
    }
    return h;
  }

  /** Quick-post a pre-filled message to global chat and open Social panel. */
  function postToChat(prefill) {
    showPanel('social');
    setTimeout(function () {
      var inp = el('cfg-social-chat-input');
      if (inp) { inp.value = prefill || ''; inp.focus(); }
    }, 150);
  }

  function addFriend(targetUserId) {
    if (!state.player) return;
    apiPost('/social/friend-request', { userId: state.player.userId, targetUserId: targetUserId }).then(function (data) {
      showToast(data.message || 'Friend request sent!', 'success');
    }).catch(function (e) { showToast(e.message || 'Could not send request', 'error'); });
  }

  /** Fly the map to any plot and open its full plot panel (invest, buy, view) — from chat, profiles, investments. */
  function openPlotById(plotId) {
    var pid = String(plotId || ''); if (!pid) return;
    if (!state._keepReturn) {   // (2026-10-16) opened from any list panel → "Back" returns to it, at the same scroll spot
      var ap = state.activePanel, apEl = ap && el('cfg-' + ap + '-panel'), LBL = { mine: 'My Plots', investments: 'Investments', 'auto-mine': 'Auto-Mine', profile: 'Profile', prospects: 'Prospectors', drones: 'Drones', social: 'Social', specimens: 'Gems' };
      if (ap === 'rankings' && state._profViewing) state._returnProfile = { userId: state._profViewing.userId, name: state._profViewing.name, from: state._profileFrom || '' };
      else if (LBL[ap] && apEl && apEl.classList.contains('open')) { var bd = apEl.querySelector('.cfg-panel-body'); state._returnProfile = { panel: ap, label: LBL[ap], scroll: bd ? bd.scrollTop : 0 }; }
      else state._returnProfile = null;
    }
    state._keepReturn = false;
    if (state._returnProfile) state._returnProfile.pid = pid;

    showToast('\uD83D\uDCCD Opening plot ' + pid + '…', 'info', 2500);
    apiGet('/plot/' + encodeURIComponent(pid) + '/info').then(function (d) {
      if (!d || !d.ok || !d.plot) throw new Error('Plot not found');
      var pl = state.plots[pid] = Object.assign(state.plots[pid] || {}, d.plot, { plotId: pid, id: pid });
      hideAllPanels();
      var map = global.cfgMap;
      if (map && typeof pl.lat === 'number') { try { map.setView([pl.lat, pl.lng], Math.max(map.getZoom ? map.getZoom() : 15, 15)); } catch (_) {} }
      showPlotInfo(pl);
    }).catch(function (e) { showToast(e.message || 'Could not open that plot', 'error'); });
  }
  function investFromProfile(plotId) { openPlotById(plotId); }
  function invSort(k) { var box = el('cfg-inv-list'); if (!box || !k) return; var cards = Array.prototype.slice.call(box.children); cards.sort(function (a, b) { return safeNum(b.getAttribute('data-' + k)) - safeNum(a.getAttribute('data-' + k)); }); cards.forEach(function (c) { box.appendChild(c); }); }
  function investDiscover() {
    var box = el('cfg-inv-discover'); if (!box) return;
    var q = (el('cfg-inv-q') || {}).value || '', so = (el('cfg-inv-sort') || {}).value || 'value';
    box.innerHTML = '<span class="cfg-spinner"></span>';
    apiGet('/invest/discover?q=' + encodeURIComponent(q) + '&sort=' + encodeURIComponent(so) + '&userId=' + encodeURIComponent((state.player && state.player.userId) || '')).then(function (d) {
      var L = (d && d.plots) || [];
      box.innerHTML = '<div style="color:#888;font-size:11px;margin-bottom:4px;">' + d.total + ' plot' + (d.total === 1 ? '' : 's') + (d.total > L.length ? ' — showing the top ' + L.length : '') + '</div>' + (L.map(function (pl) {
        var pid = sanitizeId(pl.plotId);
        return '<div style="border-bottom:1px solid rgba(255,255,255,0.05);"><div style="display:flex;align-items:center;gap:6px;padding:5px 0;flex-wrap:wrap;">'
          + '<span style="flex:1;min-width:0;"><b style="color:#ffd86b;">' + escapeHtml(pl.ownerName || 'Miner') + '</b>' + (pl.isNPC ? ' <span style="color:#777;font-size:10px;">(bot)</span>' : '') + '<br><span style="color:#999;font-size:10px;">' + escapeHtml(pl.regionName) + ' · ' + pid + ' · score ' + pl.mineralScore + (pl.investors ? ' · ' + pl.investors + ' investor' + (pl.investors > 1 ? 's' : '') : '') + '</span></span>'
          + '<span style="text-align:right;white-space:nowrap;line-height:1.3;"><span style="color:#ffd86b;">' + fmtGold(pl.plotValue) + '</span>' + (pl.company ? '<br><span style="color:#c9a8ff;font-size:10px;">' + (pl.company.sharePrice >= 1 ? pl.company.sharePrice.toFixed(2) : pl.company.sharePrice.toFixed(4)) + '/share' + (pl.company.capital ? ' · ×' + Number(pl.company.boost).toFixed(2) : '') + '</span>' + (pl.company.dividendsPerDay ? '<br><span style="color:#7cff9b;font-size:10px;">' + fmtGold(pl.company.dividendsPerDay) + '/day to investors</span>' : '') : '') + '</span>'
          + '<span style="display:flex;gap:4px;"><button class="cfg-btn green" style="font-size:10px;padding:4px 9px;" onclick="window.cfgGame._quickInvest(\'' + pid + '\')">📈 Quick invest</button><button class="cfg-btn" style="font-size:10px;padding:4px 9px;" onclick="window.cfgGame._viewPlotFromProfile(\'' + pid + '\')">📍 View</button></span></div>'
        + '<div id="cfg-qi-' + pid + '" style="display:none;margin:2px 0 8px;"></div></div>';
      }).join('') || '<div>No plots found.</div>');
    }).catch(function () { box.textContent = 'Search failed — try again.'; });
  }
  /* ── Chat: Chat tab (players) and Activity tab (plot purchases, trades, game updates) ── */
  function chatTab(room) { state._chatRoom = room; Array.prototype.forEach.call(document.querySelectorAll('[data-chat-tab]'), function (b) { var on = b.getAttribute('data-chat-tab') === room; b.style.background = on ? 'rgba(255,215,0,.18)' : ''; b.style.borderColor = on ? '#ffd86b' : ''; }); loadChatMessages(); }
  function _profPlotRows() {
    var q = (state._profPlotsQ || '').toLowerCase(), so = state._profPlotsSort || 'value';
    var L = (state._profPlots || []).filter(function (pl) { return !q || (String(pl.plotId) + ' ' + plotRegionName(pl) + ' ' + (pl.type || '')).toLowerCase().indexOf(q) >= 0; });
    var S = { value: function (a, b) { return safeNum(b.plotValue) - safeNum(a.plotValue); }, score: function (a, b) { return safeNum(b.mineralScore) - safeNum(a.mineralScore); }, invested: function (a, b) { return safeNum(b.totalInvested) - safeNum(a.totalInvested); }, tier: function (a, b) { return safeNum(b.upgradeTier) - safeNum(a.upgradeTier); } };
    L = L.slice().sort(S[so] || S.value).slice(0, 60);
    return L.map(function (pl) {
      var pid = sanitizeId(pl.plotId);
      return '<div style="border-bottom:1px solid rgba(255,255,255,0.05);"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 0;font-size:12px;flex-wrap:wrap;">'
        + '<span style="flex:1;min-width:0;"><span style="color:#ffd700;">&#x1F4CD; ' + escapeHtml(plotRegionName(pl) || pid) + '</span><br><span style="color:#888;font-size:10px;">' + pid + ' · ' + escapeHtml(pl.type || '') + ' · score ' + (pl.mineralScore || '?') + ' · tier ' + (pl.upgradeTier || 1) + (pl.totalInvested ? ' · ' + fmtGold(pl.totalInvested) + ' invested' : '') + (pl.listed ? ' · for sale' : '') + '</span>'
        + (pl.worker === 'owner' ? '<br><span style="color:#7cff9b;font-size:10px;">⛏️ Owner auto-mining</span>' : pl.worker === 'crew' ? '<br><span style="color:#7cff9b;font-size:10px;">👷 Investor crew mining</span>' : pl.worker === 'exhausted' ? '<br><span style="color:#ff8a80;font-size:10px;">Mined out</span>' : '<br><span style="color:#777;font-size:10px;">Idle</span>') + '</span>'
        + '<span style="color:#ffd86b;font-weight:700;white-space:nowrap;">' + fmtGold(pl.plotValue || 0) + ' 💰</span>'
        + '<span style="display:flex;gap:4px;"><button class="cfg-btn green" style="font-size:10px;padding:4px 9px;" onclick="window.cfgGame._quickInvest(\'' + pid + '\')">📈 Quick invest</button><button class="cfg-btn" style="font-size:10px;padding:4px 9px;" onclick="window.cfgGame._viewPlotFromProfile(\'' + pid + '\')">📍 View</button></span></div>'
        + '<div id="cfg-qi-' + pid + '" style="display:none;margin:2px 0 8px;"></div></div>';
    }).join('') || '<div style="color:#666;font-size:12px;">No plots match.</div>';
  }
  /** From a profile's "For sale" list: open the market on the right tab (items / auctions) or the specimen market. */
  function profMarket(kind) {
    if (kind === 'specimens') { state._gemActiveTab = 'market'; showPanel('specimens'); return; }
    hideAllPanels();
    if (window.TMMarket && typeof window.TMMarket.open === 'function') { state.activePanel = 'market'; window.TMMarket.open(kind === 'auctions' ? 'auctions' : kind === 'plots' ? 'plots' : 'assets'); }
  }
  /* (Ryan 2026-10-15) Invest without leaving the list: the plot's share card opens right under its row. */
  function quickInvest(pid) {
    var box = el('cfg-qi-' + pid); if (!box) return;
    if (box.style.display === 'block') { box.style.display = 'none'; box.innerHTML = ''; return; }
    Array.prototype.forEach.call(document.querySelectorAll('[id^="cfg-qi-"]'), function (b) { if (b !== box) { b.style.display = 'none'; b.innerHTML = ''; } });
    box.style.display = 'block';
    if (window.TMInvest && window.TMInvest.card) window.TMInvest.card(pid, box); else box.innerHTML = '<div style="color:#888;font-size:12px">Investing is still loading — try again in a moment.</div>';
    setTimeout(function () { try { box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {} }, 250);
  }
  /** Open a plot from someone's profile (or the investing list), remembering where you came from for the Back button. */
  function viewPlotFromProfile(pid) {
    var pr = state._profViewing, prof = el('cfg-rankings-panel'), fromProfile = !!(pr && prof && prof.classList.contains('open'));
    state._returnProfile = fromProfile ? { userId: pr.userId, name: pr.name, from: state._profileFrom || '' } : (state.activePanel === 'investments' ? { panel: 'investments', name: 'investing' } : null);
    state._keepReturn = !!state._returnProfile; openPlotById(pid);
  }
  /** (JetFuel 2026-10-16) Details from the Mine tab → the plot panel gets "⬅️ Back to My Plots", back to the same spot in the list. */
  function openPlotFromMine(pid) {
    var body = document.querySelector('#cfg-mine-panel .cfg-panel-body');
    state._returnProfile = { panel: 'mine', label: 'My Plots', scroll: body ? body.scrollTop : 0 }; state._keepReturn = true;
    openPlotById(pid);
  }
  function backToProfile() { var r = state._returnProfile; if (!r) return; state._returnProfile = null; hideAllPanels();
    if (r.panel) { showPanel(r.panel); if (r.scroll) setTimeout(function () { var b = document.querySelector('#cfg-' + r.panel + '-panel .cfg-panel-body'); if (b) b.scrollTop = r.scroll; }, 120); }
    else showSocialProfile(r.userId, r.from); }
  function profPlots(k, v) { if (k === 'q') state._profPlotsQ = v; else state._profPlotsSort = v; var b = el('cfg-prof-plots'); if (b) b.innerHTML = _profPlotRows(); }
  function _investFromProfileOld(plotId) {
    if (!state.player) { showToast('Sign in to invest.', 'error'); return; }
    var safe = sanitizeId(String(plotId || ''));
    if (!safe) return;

    // Remove any existing invest modal
    var existing = document.getElementById('cfg-invest-modal');
    if (existing) existing.remove();

    // Show loading overlay
    var modal = document.createElement('div');
    modal.id = 'cfg-invest-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:9998;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.80);';
    modal.innerHTML = '<div id="cfg-invest-modal-inner" style="width:min(360px,92vw);background:#09101a;border:1px solid rgba(255,215,0,0.3);border-radius:14px;padding:20px;">'
      + '<div style="text-align:center;color:#888;padding:20px;"><span class="cfg-spinner"></span> Loading plot info\u2026</div>'
      + '</div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });

    // Ensure Energy rates are available
    _refreshOkkRatesIfNeeded();

    apiGet('/plot-value/' + safe).then(function (data) {
      var inner = document.getElementById('cfg-invest-modal-inner');
      if (!inner) return;
      if (!data.ok) {
        inner.innerHTML = '<div style="color:#888;text-align:center;padding:20px;">Plot not found.</div>'
          + '<button class="cfg-btn" style="width:100%;margin-top:8px;" onclick="document.getElementById(\'cfg-invest-modal\').remove()">Close</button>';
        return;
      }
      var ps = data.plotState || 'claimed';
      if (ps === 'abandoned' || ps === 'unclaimed') {
        inner.innerHTML = '<div style="color:#888;text-align:center;padding:20px;">This plot is not available for investment.</div>'
          + '<button class="cfg-btn" style="width:100%;margin-top:8px;" onclick="document.getElementById(\'cfg-invest-modal\').remove()">Close</button>';
        return;
      }
      var investMult    = parseFloat(data.investMultiplier || 1).toFixed(2);
      var totalInvested = safeNum(data.totalInvested);
      var investorCount = safeNum(data.investorCount);
      var goldBal       = safeNum(state.player && state.player.gold);
      var okkBal        = safeNum(state.player && state.player.arayaEnergyBalance);
      var goldPerEnergy = safeNum(state.okkSellRate || state.okkRate || 25);

      inner.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">'
        + '<span style="color:#ffd700;font-weight:700;font-size:15px;">&#x1F4C8; Invest in Plot</span>'
        + '<button class="cfg-btn" style="font-size:11px;padding:4px 10px;" onclick="document.getElementById(\'cfg-invest-modal\').remove()">&#x2715;</button>'
        + '</div>'
        + '<div style="color:#aaa;font-size:12px;margin-bottom:10px;">Plot: <span style="color:#ffd700;">' + String(safe).slice(-12) + '</span>'
        + (data.region ? ' &mdash; ' + escapeHtml(data.region) : '') + '</div>'
        + '<div class="cfg-stat-row"><span>Yield Multiplier</span><span style="color:#c8a84b;">&times;' + investMult + '</span></div>'
        + (totalInvested > 0 ? '<div class="cfg-stat-row"><span>Total Invested</span><span style="color:#bf9;">' + fmtGold(totalInvested) + ' gold</span></div>' : '')
        + (investorCount > 0 ? '<div class="cfg-stat-row"><span>Investors</span><span>' + investorCount + '</span></div>' : '')
        + '<div style="color:#888;font-size:11px;margin:8px 0 10px;">Investors share up to <b>40%</b> of all mining rewards from this plot.</div>'
        + '<div style="background:rgba(255,215,0,0.05);border:1px solid rgba(255,215,0,0.15);border-radius:8px;padding:10px;margin-bottom:8px;">'
        + '<div style="color:#ffd700;font-size:12px;font-weight:700;margin-bottom:5px;">&#x1F4B0; Gold Investment</div>'
        + '<div style="color:#888;font-size:11px;margin-bottom:5px;">Your balance: <b>' + fmtGold(goldBal) + '</b> gold</div>'
        + '<input class="cfg-input" id="cfg-invest-modal-gold" type="number" min="100" step="100" placeholder="Min 100 gold" style="margin:0;width:100%;box-sizing:border-box;"/>'
        + '</div>'
        + '<div style="background:rgba(180,60,255,0.06);border:1px solid rgba(180,60,255,0.2);border-radius:8px;padding:10px;margin-bottom:12px;">'
        + '<div style="color:#c060ff;font-size:12px;font-weight:700;margin-bottom:5px;">&#x26A1; ARAYA Energy (⚡) Investment</div>'
        + '<div style="color:#888;font-size:11px;margin-bottom:5px;">Your balance: <b>' + fmtGold(okkBal) + '</b> Energy &middot; 1 Energy &asymp; ' + fmtGold(goldPerEnergy) + ' gold</div>'
        + '<input class="cfg-input" id="cfg-invest-modal-okk" type="number" min="1" step="1" placeholder="ARAYA Energy (⚡) amount" style="margin:0;width:100%;box-sizing:border-box;border-color:rgba(180,60,255,0.4);"/>'
        + '</div>'
        + '<button class="cfg-btn purple" style="width:100%;padding:11px;font-size:13px;" id="cfg-invest-modal-btn"'
        + ' onclick="window.cfgGame._submitInvestModal(\'' + safe + '\')">&#x1F4C8; Invest Now</button>';
    }).catch(function () {
      var inner = document.getElementById('cfg-invest-modal-inner');
      if (inner) inner.innerHTML = '<div style="color:#888;text-align:center;padding:20px;">Could not load plot info.</div>'
        + '<button class="cfg-btn" style="width:100%;margin-top:8px;" onclick="document.getElementById(\'cfg-invest-modal\').remove()">Close</button>';
    });
  }

  function submitInvestModal(plotId) {
    if (!state.player) return;
    var safe    = sanitizeId(String(plotId || ''));
    var goldEl  = document.getElementById('cfg-invest-modal-gold');
    var okkEl   = document.getElementById('cfg-invest-modal-okk');
    var goldAmt = goldEl ? parseInt(goldEl.value, 10) : 0;
    var okkAmt  = okkEl  ? parseInt(okkEl.value,  10) : 0;
    if (!goldAmt || isNaN(goldAmt)) goldAmt = 0;
    if (!okkAmt  || isNaN(okkAmt))  okkAmt  = 0;

    if (goldAmt === 0 && okkAmt === 0) {
      showToast('Enter at least 100 gold or 1 ARAYA Energy (⚡) to invest.', 'error'); return;
    }
    if (goldAmt > 0 && goldAmt < 100) {
      showToast('Minimum gold investment is 100.', 'error'); return;
    }

    var btn = document.getElementById('cfg-invest-modal-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Investing\u2026'; }

    apiPost('/invest', {
      userId:     state.player.userId,
      plotId:     safe,
      goldAmount: goldAmt,
      okkAmount:  okkAmt,
    }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      if (data.arayaEnergyBalance != null) state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
      updateHUD();
      saveSession(state.player);
      var parts = [];
      if (goldAmt > 0) parts.push(fmtGold(goldAmt) + ' gold');
      if (okkAmt  > 0) parts.push(fmtGold(okkAmt) + ' Energy');
      showToast('Invested ' + parts.join(' + ') + '! Your share: ' + (data.yourSharePercent || 0) + '%', 'success');
      var modal = document.getElementById('cfg-invest-modal');
      if (modal) modal.remove();
      _investIds[String(safe)] = true; _renderInvestMarkers(); _loadInvestMarkers(true);
      syncPlayer();
    }).catch(function (e) {
      if (btn) { btn.disabled = false; btn.innerHTML = '&#x1F4C8; Invest Now'; }
      showToast(e.message || 'Investment failed', 'error');
    });
  }

  function loadFriendsList() {
    if (!state.player) return;
    var el2 = el('cfg-friends-list');
    if (!el2) return;
    apiGet('/social/friends?userId=' + state.player.userId).then(function (data) {
      var friends = data.friends || [];
      var incoming = data.incomingRequests || [];
      var html = '';
      if (incoming.length) {
        html += '<div style="color:#ffd700;font-size:11px;margin-bottom:4px;">Requests: '
          + incoming.map(function (r) {
            return String(r.displayName || r.userId).replace(/[<>&]/g, '') + ' <button class="cfg-btn green" style="font-size:10px;padding:2px 7px;" onclick="window.cfgGame._acceptFriend(\'' + sanitizeId(r.userId) + '\')">Accept</button>';
          }).join(', ')
          + '</div>';
      }
      if (!friends.length) {
        html += '<div style="color:#666;">No friends yet. Click a player on the leaderboard to add one!</div>';
      } else {
        html += friends.map(function (f) {
          return '<div style="display:flex;align-items:center;gap:6px;padding:3px 0;">'
            + '<span style="color:#ddd;flex:1;">' + String(f.displayName || f.userId).replace(/[<>&]/g, '') + '</span>'
            + '<span style="color:#888;font-size:11px;">Lv.' + (f.level || 1) + '</span>'
            + '<button class="cfg-btn" style="font-size:10px;padding:2px 7px;" onclick="window.cfgGame._showSocialProfile(\'' + sanitizeId(f.userId) + '\')">View</button>'
            + '</div>';
        }).join('');
      }
      if (el2) el2.innerHTML = html;
    }).catch(function () { if (el2) el2.innerHTML = '<div style="color:#666;font-size:12px;">Could not load friends.</div>'; });
  }

  var _chatPollTimer = null;

  /** Escape HTML special characters including single quotes to prevent XSS. */
  function escapeHtml(s) {
    return String(s)
      .replace(/&/g,  '&amp;')
      .replace(/</g,  '&lt;')
      .replace(/>/g,  '&gt;')
      .replace(/"/g,  '&quot;')
      .replace(/'/g,  '&#39;');
  }

  function loadChatMessages() {
    var msgEl = el('cfg-chat-msgs');
    if (!msgEl) return;
    var room = state._chatRoom || 'global';
    if (document.hidden) return;   // (2026-10-20) no chat polling while the app is in the background
    var _ck = 'r:' + room, _cc = (state._chatCache || (state._chatCache = {}))[_ck];
    apiGet('/social/chat?room=' + room + '&limit=60' + (_cc && _cc.last && msgEl.childElementCount ? '&last=' + encodeURIComponent(_cc.last) : '')).then(function (data) {
      if (data && data.unchanged) return;   // nothing new since the last poll — keep what's on screen
      var msgs = data.messages || [];
      var _nw = msgs[msgs.length - 1]; state._chatCache[_ck] = { last: _nw ? (_nw.id || _nw.ts) : '' };
      if (global.TMChat) { global.TMChat.render(msgEl, msgs, 'cfg-chat-input'); return; }   // replies, @mentions (tm-chat.js)
      if (!msgs.length) { msgEl.innerHTML = '<div style="color:#666;">No messages yet. Say something!</div>'; return; }
      var atBottom = msgEl.scrollHeight - msgEl.scrollTop <= msgEl.clientHeight + 20;
      msgEl.innerHTML = msgs.map(function (m) {
        if (m.userId === '__system__') {
          var tsS = m.ts ? new Date(m.ts).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '';
          var col = m.kind === 'trade' ? '#7fd8ff' : m.kind === 'update' ? '#c79bff' : '#7cff9b';
          var acts = (m.data && m.data.plotId) ? ' <button class="cfg-btn" style="font-size:10px;padding:2px 7px;margin-left:4px;" onclick="window.cfgGame._openPlotById(\'' + sanitizeId(m.data.plotId) + '\')">&#x1F4CD; View &amp; invest</button>' : '';
          return '<div style="padding:4px 6px;margin:3px 0;border-left:3px solid ' + col + ';background:rgba(255,255,255,0.03);border-radius:4px;">'
            + '<span style="color:' + col + ';font-size:12px;">' + escapeHtml(m.message || '') + '</span>' + acts
            + (tsS ? '<span style="color:#555;font-size:10px;margin-left:4px;">' + tsS + '</span>' : '') + '</div>';
        }
        var name = titleChip(m.title) + (m.founder ? '<span title="Founder – TerraFormer Launch 2026">&#x1F920;</span> ' : '') + (m.member ? '<span title="Member">&#x1F451;</span> ' : '') + escapeHtml(m.displayName || m.userId || '');
        var text = escapeHtml(m.message || '');
        var ts   = m.ts ? new Date(m.ts).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '';
        return '<div style="padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.04);">'
          + '<span style="color:#ffd700;font-size:11px;font-weight:700;">' + name + '</span>'
          + (ts ? '<span style="color:#555;font-size:10px;margin-left:4px;">' + ts + '</span>' : '')
          + '<span style="color:#ccc;font-size:12px;"> ' + text + '</span></div>';
      }).join('');
      if (atBottom) msgEl.scrollTop = msgEl.scrollHeight;
    }).catch(function () {});
  }

  function startChatPolling() {
    if (_chatPollTimer) clearInterval(_chatPollTimer);
    loadChatMessages();
    _chatPollTimer = setInterval(function () { _rtChatTick(loadChatMessages); }, 8000);
    _rtChatHook();
  }
  // ⚡ Realtime (tm-rt.js): a pushed "new message in this room" fetches just the new lines at once; with the push
  // connected the 8 s poll becomes a 60 s safety net, and it goes back to 8 s by itself if Realtime drops.
  var _rtChatLast = 0;
  function _rtChatTick(fn) { var rt = global.TMRT; if (rt && rt.ok() && Date.now() - _rtChatLast < 60000) return; _rtChatLast = Date.now(); fn(); }
  function _rtChatHook() {
    if (state._rtChat || !global.TMRT) return; state._rtChat = true;
    global.TMRT.on('c', function (p) { var r = state._chatRoom || 'global'; _rtChatLast = Date.now();
      if (p.r === r && el('cfg-chat-msgs')) loadChatMessages(); if (p.r === 'global' && el('cfg-social-chat-msgs')) loadSocialChatMessages(); });
  }

  function sendChat() {
    if (!state.player) return;
    if (global.TMChat) { global.TMChat.send('cfg-chat-input', 'global').then(function (ok) { if (ok) loadChatMessages(); }); return; }
    var inp = el('cfg-chat-input');
    var msg = inp ? inp.value.trim() : '';
    if (!msg) return;
    if (inp) inp.disabled = true; // prevent double-send while request is in flight
    apiPost('/social/chat', { userId: state.player.userId, room: 'global', message: msg }).then(function () {
      if (inp) { inp.value = ''; inp.disabled = false; }
      loadChatMessages();
    }).catch(function (e) {
      if (inp) inp.disabled = false;
      showToast(e.message || 'Chat failed', 'error');
    });
  }

  function acceptFriend(fromUserId) {
    if (!state.player) return;
    apiPost('/social/friend-accept', { userId: state.player.userId, fromUserId: fromUserId }).then(function (data) {
      showToast(data.message || 'Friend accepted!', 'success');
      loadFriendsList();
    }).catch(function (e) { showToast(e.message || 'Could not accept', 'error'); });
  }

  /* =========================================================================
   *  TRADE OFFERS
   * ========================================================================= */

  /** Open a modal to send a trade offer to another player. */
  function showTradeOfferModal(targetUserId, targetName) {
    if (global.TMTrade && global.TMTrade.open) { global.TMTrade.open(targetUserId, targetName); return; }
    var old = el('cfg-trade-modal');
    if (old) old.remove();
    var modal = document.createElement('div');
    modal.id  = 'cfg-trade-modal';
    modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.75);'
      + 'z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    var safeName = escapeHtml(targetName || targetUserId);
    modal.innerHTML = '<div style="background:#0f1117;border:1px solid rgba(255,215,0,0.3);border-radius:14px;'
      + 'padding:20px;max-width:340px;width:100%;">'
      + '<div style="font-size:14px;font-weight:700;color:#ffd700;margin-bottom:12px;">&#x1F91D; Trade with ' + safeName + '</div>'
      + '<div style="color:#aaa;font-size:11px;margin-bottom:8px;">Offer gold to receive gold — agree on amounts before sending.</div>'
      + '<label style="color:#ccc;font-size:12px;display:block;margin-bottom:4px;">&#x1F4B0; Your gold offer</label>'
      + '<input id="cfg-trade-offer-gold" class="cfg-input" type="number" min="0" placeholder="0" style="margin-bottom:8px;"/>'
      + '<label style="color:#ccc;font-size:12px;display:block;margin-bottom:4px;">&#x1F4B0; Gold you request in return</label>'
      + '<input id="cfg-trade-req-gold" class="cfg-input" type="number" min="0" placeholder="0" style="margin-bottom:8px;"/>'
      + '<label style="color:#ccc;font-size:12px;display:block;margin-bottom:4px;">&#x1F4DD; Message (optional)</label>'
      + '<input id="cfg-trade-msg" class="cfg-input" type="text" maxlength="200" placeholder="e.g. Trading for your prospector hire" style="margin-bottom:12px;"/>'
      + '<div style="display:flex;gap:8px;">'
      + '<button class="cfg-btn green" style="flex:1;" onclick="window.cfgGame._submitTradeOffer(\'' + sanitizeId(targetUserId) + '\')">&#x1F4E4; Send Offer</button>'
      + '<button class="cfg-btn" style="flex:1;" onclick="document.getElementById(\'cfg-trade-modal\').remove()">Cancel</button>'
      + '</div></div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });
  }

  function submitTradeOffer(targetUserId) {
    if (!state.player) return;
    var offerGold = parseInt((el('cfg-trade-offer-gold') || {}).value || '0', 10) || 0;
    var reqGold   = parseInt((el('cfg-trade-req-gold')   || {}).value || '0', 10) || 0;
    var msg       = (el('cfg-trade-msg') || {}).value || '';
    apiPost('/social/trade-offer', {
      userId: state.player.userId, targetUserId: targetUserId,
      offerGold: offerGold, requestGold: reqGold, message: msg,
    }).then(function (data) {
      var modal = el('cfg-trade-modal');
      if (modal) modal.remove();
      showToast(data.message || 'Trade offer sent!', 'success');
    }).catch(function (e) { showToast(e.message || 'Could not send trade offer', 'error'); });
  }

  function acceptTradeOffer(offerId) {
    if (!state.player) return;
    apiPost('/social/trade-accept', { userId: state.player.userId, offerId: offerId }).then(function (data) {
      showToast(data.message || 'Trade accepted!', 'success');
      renderSocialPanel(); // refresh
    }).catch(function (e) { showToast(e.message || 'Could not accept trade', 'error'); });
  }

  function declineTradeOffer(offerId) {
    if (!state.player) return;
    apiPost('/social/trade-decline', { userId: state.player.userId, offerId: offerId }).then(function (data) {
      showToast(data.message || 'Trade declined.', 'info');
      renderSocialPanel(); // refresh
    }).catch(function (e) { showToast(e.message || 'Could not decline trade', 'error'); });
  }

  /* =========================================================================
   *  SOCIAL PANEL  (dedicated global chat + trade offers)
   * ========================================================================= */

  /** Quick-insert a tag prefix into the chat input and focus it. */
  function chatTag(tag) {
    var inp = el('cfg-social-chat-input');
    if (!inp) return;
    inp.value = tag + ' ' + inp.value.replace(/^\[(WTB|WTS|HIRE|LFG)\]\s*/i, '');
    inp.focus();
  }

  function loadSocialChatMessages() {
    var msgEl = el('cfg-social-chat-msgs');
    if (!msgEl) return;
    if (document.hidden) return;
    var _cc = (state._chatCache || (state._chatCache = {}))['s:global'];
    apiGet('/social/chat?room=global&limit=60' + (_cc && _cc.last && msgEl.childElementCount ? '&last=' + encodeURIComponent(_cc.last) : '')).then(function (data) {
      if (data && data.unchanged) return;
      var msgs = data.messages || [];
      var _nw = msgs[msgs.length - 1]; state._chatCache['s:global'] = { last: _nw ? (_nw.id || _nw.ts) : '' };
      if (global.TMChat) { global.TMChat.render(msgEl, msgs, 'cfg-social-chat-input'); return; }
      if (!msgs.length) {
        msgEl.innerHTML = '<div style="color:#666;padding:6px;">No messages yet. Be the first to say something!</div>';
        return;
      }
      var atBottom = msgEl.scrollHeight - msgEl.scrollTop <= msgEl.clientHeight + 20;
      msgEl.innerHTML = msgs.map(function (m) {
        var name = titleChip(m.title) + (m.founder ? '<span title="Founder – TerraFormer Launch 2026">&#x1F920;</span> ' : '') + (m.member ? '<span title="Member">&#x1F451;</span> ' : '') + escapeHtml(m.displayName || m.userId || '');
        var text = escapeHtml(m.message || '');
        var ts   = m.ts ? new Date(m.ts).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '';
        // Colour-code trade tags
        var tagColor = '';
        if (/^\[WTS\]/i.test(m.message)) tagColor = '#ffd700';
        else if (/^\[WTB\]/i.test(m.message)) tagColor = '#32cd32';
        else if (/^\[HIRE\]/i.test(m.message)) tagColor = '#60c0ff';
        else if (/^\[LFG\]/i.test(m.message))  tagColor = '#da70d6';
        var textStyle = tagColor ? 'color:' + tagColor + ';font-size:12px;font-weight:600;' : 'color:#ccc;font-size:12px;';
        return '<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.04);">'
          + '<span style="color:#ffd700;font-size:11px;font-weight:700;">' + name + '</span>'
          + (ts ? '<span style="color:#555;font-size:10px;margin-left:4px;">' + ts + '</span>' : '')
          + '<br><span style="' + textStyle + '">' + text + '</span></div>';
      }).join('');
      if (atBottom) msgEl.scrollTop = msgEl.scrollHeight;
    }).catch(function () {});
  }

  function sendSocialChat() {
    if (!state.player) return;
    if (global.TMChat) { global.TMChat.send('cfg-social-chat-input', 'global').then(function (ok) { if (ok) loadSocialChatMessages(); }); return; }
    var inp = el('cfg-social-chat-input');
    var msg = inp ? inp.value.trim() : '';
    if (!msg) return;
    if (inp) inp.disabled = true;
    apiPost('/social/chat', { userId: state.player.userId, room: 'global', message: msg }).then(function () {
      if (inp) { inp.value = ''; inp.disabled = false; }
      loadSocialChatMessages();
    }).catch(function (e) {
      if (inp) inp.disabled = false;
      showToast(e.message || 'Chat failed', 'error');
    });
  }

  function _fmtBig(n) { n = Number(n) || 0; return n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : n.toLocaleString(); }
  function loadPublicStats() {
    return apiGet('/stats/public').then(function (r) {
      if (!r || !r.ok) return;
      var v = el('cfg-plots-val'); if (v) v.textContent = r.plotsClaimedTotal.toLocaleString() + ' / ' + _fmtBig(r.worldLandPlots);
      var b = el('cfg-social-stats');
      if (b) {
        var cell = function (k, val) { return '<div style="background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);border-radius:8px;padding:7px"><div style="color:#ffd86b;font-weight:800;font-size:15px">' + val + '</div><div style="font-size:10px;color:#999">' + k + '</div></div>'; };
        var tap = function (fn, k, val) { return '<div role="button" tabindex="0" onclick="window.cfgGame.' + fn + '" style="cursor:pointer;position:relative">' + cell(k, val) + '<span style="position:absolute;right:8px;top:8px;color:#7cff9b;font-size:12px">›</span></div>'; };
        b.innerHTML = tap('_playerList(\'online\')', '🟢 Playing right now', Math.max(1, r.onlineNow || 0).toLocaleString()) + tap('_playerList(\'all\')', '👥 Players', r.users.toLocaleString()) + tap('_playerList(\'today\')', '📅 Active today', Math.max(1, r.activeToday).toLocaleString())
          + cell('Plots owned by players', r.plotsOwned.toLocaleString()) + tap('_openPlotsForSale()', '🏷️ Plots for sale', r.plotsForSale.toLocaleString())
          + cell('System Reserve plots', r.plotsSystemReserve.toLocaleString()) + cell('Land plots still open on Earth', '~' + _fmtBig(r.plotsOpen));
      }
    }).catch(function () {});
  }
  setTimeout(loadPublicStats, 2500); setInterval(loadPublicStats, 120000);
  // Social Hub player lists: 'online' (playing right now), 'today' (active in the last 24 h), 'all' (every player).
  // Each row opens that player's profile, the same view as the leaderboard; the profile's back button returns here.
  var _plist = { kind: 'online', q: '', offset: 0, rows: [], total: 0, timer: null };
  function _plAgo(iso) { var s = Math.max(0, (Date.now() - Date.parse(iso || '')) / 1000); if (!iso || !isFinite(s)) return ''; return s < 300 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago'; }
  function _plRow(x, kind) {
    var me = state.player && x.userId === state.player.userId, uid = sanitizeId(x.userId || '');
    var right = kind === 'online' ? '<span style="color:#7cff9b;font-size:10px">● online</span>' : (x.seen ? '<span style="color:#888;font-size:10px">' + _plAgo(x.seen) + '</span>' : '');
    return '<div class="cfg-plist-row" role="button" tabindex="0" onclick="window.cfgGame._showSocialProfile(\'' + uid + '\',\'social-' + kind + '\')" style="display:flex;align-items:center;gap:8px;padding:8px 4px;border-bottom:1px solid rgba(255,255,255,.06);cursor:pointer">'
      + '<span style="width:26px;height:26px;border-radius:50%;background:rgba(255,215,0,.1);display:flex;align-items:center;justify-content:center;flex-shrink:0">' + (x.member ? '💎' : '⚒️') + '</span>'
      + '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (x.founder ? '🤠 ' : '') + escapeHtml(x.name || 'Miner') + (me ? ' <span style="color:#888">(you)</span>' : '')
      + (typeof x.plots === 'number' ? '<br><span style="color:#888;font-size:10px">' + x.plots + ' plot' + (x.plots === 1 ? '' : 's') + '</span>' : '') + '</span>'
      + '<span style="text-align:right;line-height:1.3"><span style="color:#ffd86b;font-size:11px">Lv ' + (x.level || 1) + '</span><br>' + right + '</span>'
      + '<span style="color:#666">›</span></div>';
  }
  function _plLoad(more) {
    var b = el('cfg-plist-b'); if (!b) return;
    var k = _plist.kind;
    if (!more) { _plist.offset = 0; _plist.rows = []; b.innerHTML = '<div style="color:#888;padding:10px 0">Loading…</div>'; }
    var req = k === 'online' ? apiGet('/players/online')
      : apiGet('/players/directory?kind=' + k + '&offset=' + _plist.offset + '&limit=50' + (_plist.q ? '&q=' + encodeURIComponent(_plist.q) : ''));
    req.then(function (r) {
      if (_plist.kind !== k || !el('cfg-plist-b')) return;
      var L = (r && r.players) || [];
      if (k === 'online') {
        if (state.player && !L.some(function (x) { return x.userId === state.player.userId; })) L.unshift({ userId: state.player.userId, name: state.player.displayName || 'You', level: state.player.level || 1 });
        if (_plist.q) L = L.filter(function (x) { return String(x.name || '').toLowerCase().indexOf(_plist.q.toLowerCase()) >= 0; });
        _plist.rows = L; _plist.total = L.length;
      } else { _plist.rows = _plist.rows.concat(L); _plist.total = r.total || _plist.rows.length; _plist.offset = _plist.rows.length; }
      var c = el('cfg-plist-count'); if (c) c.textContent = _plist.total.toLocaleString() + (k === 'online' ? ' playing right now' : k === 'today' ? ' active in the last 24 h' : ' players');
      el('cfg-plist-b').innerHTML = (_plist.rows.map(function (x) { return _plRow(x, k); }).join('') || '<div style="color:#888;padding:10px 0">' + (_plist.q ? 'No players match “' + escapeHtml(_plist.q) + '”.' : 'Nobody here yet.') + '</div>')
        + (k !== 'online' && _plist.rows.length < _plist.total ? '<button class="cfg-btn" style="width:100%;margin-top:8px;padding:8px" onclick="window.cfgGame._playerListMore()">Show more (' + (_plist.total - _plist.rows.length).toLocaleString() + ' left)</button>' : '');
    }).catch(function () { var bb = el('cfg-plist-b'); if (bb) bb.textContent = 'Could not load players.'; });
  }
  function playerList(kind) {
    _plist.kind = kind === 'today' || kind === 'all' ? kind : 'online';
    var old = el('cfg-plist'); if (old) old.remove();
    old = el('cfg-online'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'cfg-plist';
    d.style.cssText = 'position:fixed;inset:0;z-index:100650;background:rgba(0,0,0,.7);display:flex;align-items:flex-start;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 10px 10px;';
    var tab = function (k, t) { return '<button data-k="' + k + '" class="cfg-btn" style="flex:1;font-size:11px;padding:6px 4px;' + (_plist.kind === k ? 'background:rgba(124,255,155,.18);border-color:#7cff9b;color:#7cff9b' : '') + '">' + t + '</button>'; };
    d.innerHTML = '<div style="width:min(420px,100%);max-height:calc(var(--cfg-vh,1vh) * 100 - 24px);display:flex;flex-direction:column;background:#0b0f16;border:1px solid rgba(124,255,155,.35);border-radius:14px;color:#ddd;font-family:system-ui">'
      + '<div style="display:flex;align-items:center;padding:12px 14px 6px"><b style="flex:1;color:#7cff9b">👥 Players</b><button class="cfg-close-btn" onclick="document.getElementById(\'cfg-plist\').remove()">&#x2715;</button></div>'
      + '<div id="cfg-plist-tabs" style="display:flex;gap:6px;padding:0 14px 8px">' + tab('online', '🟢 Right now') + tab('today', '📅 Active today') + tab('all', '👥 All players') + '</div>'
      + '<div style="padding:0 14px 6px"><input id="cfg-plist-q" class="cfg-input" style="margin:0;width:100%" placeholder="Search players…" value="' + escapeHtml(_plist.q) + '"></div>'
      + '<div id="cfg-plist-count" style="padding:0 14px 4px;color:#888;font-size:11px"></div>'
      + '<div id="cfg-plist-b" style="overflow:auto;padding:0 14px 12px;font-size:13px">Loading…</div>'
      + '<div style="padding:8px 14px;border-top:1px solid rgba(255,255,255,.06);color:#777;font-size:10px">Tap a player to see their profile — plots, plots for sale, friends and more.</div></div>';
    d.addEventListener('click', function (e) { if (e.target === d) d.remove(); });
    document.body.appendChild(d);
    el('cfg-plist-tabs').onclick = function (e) { var b = e.target.closest('button[data-k]'); if (b) playerList(b.dataset.k); };
    var q = el('cfg-plist-q');
    q.oninput = function () { clearTimeout(_plist.timer); _plist.timer = setTimeout(function () { _plist.q = q.value.trim(); _plLoad(); }, 300); };
    _plLoad();
  }
  function onlineList() { playerList('online'); }
  function profileBack() {
    var f = state._profileFrom || ''; state._profileFrom = '';
    if (f === 'social') return showPanel('social');
    showPanel('social');
    playerList(f === 'social-today' ? 'today' : f === 'social-all' ? 'all' : 'online');
  }
  function openPlotsForSale() {
    hideAllPanels();
    if (window.TMMarket && typeof window.TMMarket.open === 'function') { state.activePanel = 'market'; window.TMMarket.open('plots'); return; }
    showPanel('market');
  }
  function devCosts() {
    var old = el('cfg-devcosts'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'cfg-devcosts';
    d.style.cssText = 'position:fixed;inset:0;z-index:100650;background:rgba(0,0,0,.75);display:flex;align-items:flex-start;justify-content:center;padding:max(10px,env(safe-area-inset-top)) 10px 10px;';
    d.innerHTML = '<div style="width:min(520px,100%);max-height:calc(var(--cfg-vh,1vh) * 100 - 20px);display:flex;flex-direction:column;background:#0b0f16;border:1px solid rgba(255,215,0,.3);border-radius:14px;color:#ddd;font-family:system-ui">'
      + '<div style="display:flex;align-items:center;padding:12px 14px;border-bottom:1px solid rgba(255,215,0,.15)"><b style="flex:1;color:#ffd86b">&#x1F6E0;&#xFE0F; Building TerraFormer — development costs</b><button class="cfg-close-btn" onclick="document.getElementById(\'cfg-devcosts\').remove()">&#x2715;</button></div>'
      + '<div id="cfg-dc-body" style="overflow:auto;padding:12px 14px;font-size:12px">Loading…</div></div>';
    document.body.appendChild(d);
    apiGet('/dev-costs').then(function (r) {
      var me = state.player, html = '<div style="font-size:12px;color:#aaa;margin-bottom:8px">Every dollar spent building the game — from the first Clark Fork Gold prototype to TerraFormer.Online — logged publicly.</div>'
        + '<div style="font-size:22px;font-weight:800;color:#ffd86b">$' + Number(r.totalUsd || 0).toLocaleString(undefined, { minimumFractionDigits: 2 }) + '</div><div style="color:#888;font-size:11px;margin-bottom:8px">' + (r.since ? 'since ' + escapeHtml(r.since) : 'no entries yet') + '</div>';
      if (r.treasury && r.treasury.usd > 0) html += '<div style="margin:4px 0 8px;padding:8px;border-radius:8px;background:rgba(255,215,0,.07);border:1px solid rgba(255,215,0,.25);font-size:11px">&#x1F3E6; <b>Treasury</b> — ' + Number(r.treasury.tm).toLocaleString() + ' Energy bought to back the game economy, worth <b>$' + Number(r.treasury.usd).toLocaleString() + '</b> at today\'s price (included in the total).</div>';
      var cats = r.byCategory || {}; Object.keys(cats).forEach(function (k) { html += '<div style="display:flex;justify-content:space-between;padding:2px 0"><span>' + escapeHtml(k) + '</span><b>$' + Number(cats[k]).toLocaleString() + '</b></div>'; });
      html += '<div style="margin-top:10px;border-top:1px solid rgba(255,255,255,.08)">' + (r.entries || []).slice().reverse().map(function (e) {
        return '<div style="display:flex;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.05)"><span style="color:#888;width:78px;flex-shrink:0">' + escapeHtml(e.date) + '</span><span style="flex:1">' + escapeHtml(e.desc || '') + ' <span style="color:#777;font-size:10px">' + escapeHtml(e.category || '') + (e.phase ? ' · ' + escapeHtml(e.phase) : '') + (e.estimate ? ' · <i>estimate</i>' : '') + '</span></span><b>$' + Number(e.amountUsd).toLocaleString() + '</b>'
          + '</div>';
      }).join('') + '</div>';
      if (state.player && state.player.isAdmin === true) html += '<div style="margin-top:12px;color:#888;font-size:11px">Edit these entries in the Admin dashboard → 🛠️ Dev Costs.</div>';
      el('cfg-dc-body').innerHTML = html;
    }).catch(function () { el('cfg-dc-body').textContent = 'Could not load.'; });
  }
  function devCostAdd() { var v = function (i) { var x = el(i); return x ? x.value : ''; };
    apiPost('/admin/dev-costs', { userId: state.player.userId, date: v('dc-date'), amountUsd: v('dc-amt'), category: v('dc-cat'), phase: v('dc-phase'), desc: v('dc-desc') }).then(function () { showToast('Added', 'success'); devCosts(); }).catch(function (e) { showToast(e.message, 'error'); }); }
  function devCostDel(id) { if (!confirm('Remove this entry?')) return; apiPost('/admin/dev-costs', { userId: state.player.userId, removeId: id }).then(function () { devCosts(); }).catch(function (e) { showToast(e.message, 'error'); }); }
  function loadSocialActivity() {
    var box = el('cfg-social-activity'); if (!box) return;
    apiGet('/activity').then(function (r) {
      var L = ((r && r.items) || []).slice().reverse();
      box.innerHTML = L.length ? L.map(function (e) {
        var s = Math.max(0, (Date.now() - Date.parse(e.ts)) / 1000), ago = s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : Math.floor(s / 86400) + 'd';
        return '<div style="padding:4px 2px;border-bottom:1px solid rgba(255,255,255,.04);color:#ddd;">' + escapeHtml(e.message) + ' <span style="color:#666;font-size:10px;">' + ago + '</span>'
          + (e.plotId ? ' <button class="cfg-btn" style="font-size:10px;padding:2px 7px;margin-left:4px;" onclick="window.cfgGame._openPlotById(\'' + sanitizeId(e.plotId) + '\')">&#x1F4CD; View</button>' : '') + '</div>';
      }).join('') : '<div style="color:#666;">No activity yet.</div>';
    }).catch(function () { box.textContent = 'Could not load activity.'; });
    if (state._socialActTimer) clearTimeout(state._socialActTimer);
    state._socialActTimer = setTimeout(function () { if (el('cfg-social-activity') && !document.hidden) loadSocialActivity(); }, 60000);   // (2026-10-27) egress: once a minute, not while hidden
  }
  function renderSocialPanel() {
    var panel = el('cfg-social-panel');
    if (!panel) return;
    var p = state.player;
    if (!p) {
      panel.innerHTML = '<div class="cfg-panel-body"><div style="color:#888;text-align:center;padding:20px;">Log in to use Social features.</div></div>';
      return;
    }

    // Trade offers section — load async
    var tradeHtml = '<div id="cfg-social-trades"><div style="color:#888;font-size:12px;">Loading trade offers...</div></div>';

    panel.innerHTML = '<div class="cfg-panel-header">'
      + '<span class="cfg-panel-title">&#x1F4AC; Social Hub</span>'
      + '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button>'
      + '</div><div class="cfg-panel-body">'

      // ── Game stats ──
      + '<div class="cfg-section-label">&#x1F4CA; TerraFormer by the numbers</div>'
      + '<div id="cfg-social-stats" style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px;font-size:12px;color:#888;">Loading…</div>'
      + '<button class="cfg-btn" style="width:100%;padding:8px;margin-bottom:10px;font-size:12px" onclick="window.cfgGame._devCosts()">&#x1F6E0;&#xFE0F; What it has cost to build TerraFormer</button>'

      // ── Live activity: plot claims, buys & sales, trades, crafts, finds ──
      + '<div class="cfg-section-label">&#x1F4E3; Live Activity <span style="font-size:10px;color:#ff6b6b">&#x25CF; LIVE</span></div>'
      + '<div id="cfg-social-activity" style="max-height:200px;overflow-y:auto;margin-bottom:8px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:8px;padding:6px;font-size:12px;color:#888;">Loading activity…</div>'

      // ── Trade Offers ───────────────────────────────────────────────────
      + '<div class="cfg-section-label">&#x1F91D; Trade Offers</div>'
      + tradeHtml

      // ── Global Chat ────────────────────────────────────────────────────
      + '<div class="cfg-section-label">&#x1F310; Global Chat</div>'
      + '<div style="color:#888;font-size:11px;margin-bottom:6px;">Use tags to post inquiries: '
      + '<span style="cursor:pointer;color:#ffd700;font-weight:700;" onclick="window.cfgGame._chatTag(\'[WTS]\')">[WTS]</span> '
      + '<span style="cursor:pointer;color:#32cd32;font-weight:700;" onclick="window.cfgGame._chatTag(\'[WTB]\')">[WTB]</span> '
      + '<span style="cursor:pointer;color:#60c0ff;font-weight:700;" onclick="window.cfgGame._chatTag(\'[HIRE]\')">[HIRE]</span> '
      + '<span style="cursor:pointer;color:#da70d6;font-weight:700;" onclick="window.cfgGame._chatTag(\'[LFG]\')">[LFG]</span></div>'
      + '<div style="color:#777;font-size:10.5px;margin:-2px 0 5px">Tap a message to reply · type @ to mention a player · 🛡️ = answer from the TerraFormer team</div>'
      + '<div id="cfg-social-chat-msgs" style="max-height:320px;overflow-y:auto;margin-bottom:6px;'
      + 'background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:8px;padding:6px;"></div>'
      + '<div style="display:flex;gap:6px;margin-bottom:10px;">'
      + '<input class="cfg-input" id="cfg-social-chat-input" type="text" maxlength="200" placeholder="Say something..." '
      + 'style="margin:0;flex:1;" onkeydown="if(event.key===\'Enter\')window.cfgGame._sendSocialChat()"/>'
      + '<button class="cfg-btn" style="white-space:nowrap;padding:8px 12px;" onclick="window.cfgGame._sendSocialChat()">&#x1F4E4;</button>'
      + '</div>'
      + '<button class="cfg-btn" style="width:100%;margin:0 0 10px;padding:8px;font-size:12px;" onclick="window.TMChat&&window.TMChat.inbox()">&#x2709;&#xFE0F; Direct messages <span class="tm-dm-unread" style="display:none;background:#e0453a;color:#fff;border-radius:9px;padding:0 6px;margin-left:4px;font-size:11px"></span></button>'

      // ── Active Players on Map ──────────────────────────────────────────
      + '<div class="cfg-section-label">&#x1F5FA;&#xFE0F; Active Players on Map</div>'
      + '<div style="color:#888;font-size:11px;margin-bottom:8px;">Players online in the last 24 h are shown on the map with ⚒️ (miner) or 💎 (member) icons. '
      + 'NPC crew workers appear as ⛏️. Click any icon to view that player\'s profile.</div>'
      + '<button class="cfg-btn" style="width:100%;padding:9px;margin-bottom:4px;" onclick="window.cfgGame._loadActivePlayers();window.cfgGame._locatePlayer();">'
      + '&#x1F4CD; Refresh Map Markers</button>'
      + '</div>';

    // Poll chat and load trade offers
    if (_chatPollTimer) clearInterval(_chatPollTimer);
    loadSocialChatMessages();
    loadSocialActivity();
    loadPublicStats();
    _chatPollTimer = setInterval(function () { _rtChatTick(loadSocialChatMessages); }, 8000);
    _rtChatHook();

    apiGet('/social/trade-offers?userId=' + p.userId).then(function (data) {
      var container = el('cfg-social-trades');
      if (!container) return;
      var received = (data.received || []).filter(function (o) { return o.status === 'pending'; });
      var sent     = (data.sent     || []).filter(function (o) { return o.status === 'pending'; });
      var html = '';
      if (!received.length && !sent.length) {
        html = '<div style="color:#666;font-size:12px;margin-bottom:10px;">No pending trade offers.</div>';
      }
      received.forEach(function (o) {
        var sid = sanitizeId(o.offerId);
        html += '<div style="background:rgba(255,215,0,0.06);border:1px solid rgba(255,215,0,0.2);border-radius:8px;padding:8px;margin-bottom:6px;">'
          + '<div style="font-size:11px;color:#ffd700;font-weight:700;">&#x1F4E5; Offer from ' + escapeHtml(o.fromName || o.fromUserId) + '</div>'
          + (o.offerGold  ? '<div style="font-size:11px;color:#ccc;">Offers: ' + fmtGold(o.offerGold) + ' &#x1F4B0;</div>' : '')
          + (o.requestGold ? '<div style="font-size:11px;color:#ccc;">Wants: '  + fmtGold(o.requestGold) + ' &#x1F4B0;</div>' : '')
          + (o.message ? '<div style="font-size:11px;color:#aaa;font-style:italic;">"' + escapeHtml(o.message) + '"</div>' : '')
          + '<div style="display:flex;gap:6px;margin-top:6px;">'
          + '<button class="cfg-btn green" style="flex:1;font-size:11px;padding:4px 8px;" onclick="window.cfgGame._acceptTradeOffer(\'' + sid + '\')">&#x2705; Accept</button>'
          + '<button class="cfg-btn danger" style="flex:1;font-size:11px;padding:4px 8px;" onclick="window.cfgGame._declineTradeOffer(\'' + sid + '\')">&#x274C; Decline</button>'
          + '</div></div>';
      });
      sent.forEach(function (o) {
        html += '<div style="background:rgba(100,100,100,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:8px;padding:8px;margin-bottom:6px;">'
          + '<div style="font-size:11px;color:#aaa;font-weight:700;">&#x1F4E4; Offer to ' + escapeHtml(o.toName || o.toUserId) + ' (pending)</div>'
          + (o.offerGold  ? '<div style="font-size:11px;color:#ccc;">Offering: ' + fmtGold(o.offerGold) + ' &#x1F4B0;</div>' : '')
          + (o.requestGold ? '<div style="font-size:11px;color:#ccc;">Requesting: ' + fmtGold(o.requestGold) + ' &#x1F4B0;</div>' : '')
          + '</div>';
      });
      container.innerHTML = html;
    }).catch(function () {
      var c = el('cfg-social-trades');
      if (c) c.innerHTML = '<div style="color:#666;font-size:12px;">Could not load trade offers.</div>';
    });
  }

  /* =========================================================================
   *  PUBLIC INIT
   * ========================================================================= */
  function init() {
    injectStyles();
    buildHUD();
    buildBottomNav();
    buildPanels();
    buildLoginModal();

    // Warm up the Railway backend immediately so it is not sleeping when the
    // player first clicks an action (Railway free/hobby dynos sleep after ~5 min
    // of inactivity and cold-start can take 15-25 seconds).
    fetch(API + '/ping', { headers: API_KEY ? { apikey: API_KEY } : {} }).catch(function () {});

    // Start initialising the Supabase client in the background.  By the time
    // the user interacts with the login modal this will have resolved.
    // doVerifyToken also awaits this promise so returning users benefit from
    // Supabase session refresh even on cold page loads.
    initSupabase();

    // Handle a returning Phantom Connect v1 redirect before anything else.
    // This runs synchronously; the handlers call showToast which needs the
    // HUD to be built first (done above).
    // The sign redirect takes priority: if we're returning from signMessage,
    // we skip the connect redirect handler entirely.
    (function runPhantomRedirectHandlersWithRetry() {
      var ATTEMPT_DELAY_MS = 120;
      var MAX_ATTEMPTS = 50;
      var attempts = 0;

      function tryHandle() {
        if (_handlePhantomSignRedirect() || _handlePhantomRedirect()) return;
        if (!_hasPendingPhantomRedirectParams()) return;
        attempts += 1;
        if (attempts >= MAX_ATTEMPTS) return;
        setTimeout(tryHandle, ATTEMPT_DELAY_MS);
      }

      tryHandle();
    }());

    // Remove the pre-rendered auth wall that was blocking the map while the
    // game engine loaded.  Auth is now handled by the session check below.
    var authWall = el('cfg-auth-wall');
    if (global.TMUI && global.TMUI.hideSplash) global.TMUI.hideSplash();   // fades the branded splash
    else if (authWall) authWall.remove();

    var saved = loadSession();
    // NOTE: auto-opening the Phantom deep-link browser on mobile page load was
    // removed — it hijacked users into Phantom's download page before they
    // could sign in. Wallet connect is now strictly user-initiated (email
    // login is the primary path; wallet is optional after login).
    if (_hasDetectedWalletProvider()) _clearPhantomBrowseMarker();
    if (saved && saved.userId) {
      state.player = saved;
      initGame();
      var _isSbUser = /^sb_/.test(String(saved.userId || ''));
      if (saved.token && !saved.supabaseOnly && !_isSbUser) {
        doVerifyToken(saved.userId, saved.token);
      }
    } else {
      showLoginModal();
      // Show the info note explaining why the session is missing (cleared storage)
      var infoEl = el('cfg-auth-info');
      if (infoEl) infoEl.style.display = 'block';
    }

    // Handle PayPal membership return URL params
    var urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('membership') === 'success') {
      setTimeout(function () {
        showToast('\uD83D\uDC51 Payment received! Your membership will activate within a few minutes. Check your Profile for status.', 'success');
        fetchMembershipStatus();
      }, 1200);
    } else if (urlParams.get('membership') === 'cancel') {
      setTimeout(function () {
        showToast('Membership payment cancelled.', 'error');
      }, 800);
    }
  }

  /* =========================================================================
   *  GEM CUTTING ACTION FUNCTIONS
   * ========================================================================= */

  /** Navigate between gem panel tabs. */
  function renderGemsTab(tabId) {
    state._gemActiveTab = tabId;
    var tabs = document.querySelectorAll('.cfg-gem-tab');
    tabs.forEach(function (t) { t.classList.remove('active'); });
    var active = document.querySelector('.cfg-gem-tab[onclick*="\'' + tabId + '\'"]');
    if (active) active.classList.add('active');
    renderGemsTabContent(tabId);
  }

  /** Start a manual cutting job. */
  function startCutJob(instanceId) {
    // the old click-through cutter is retired — manual cutting happens on the hands-on lapidary bench
    if (window.TMLapidary) { window.TMLapidary.open(); return; }
    if (!state.player) return;
    apiPost('/gems/cut/start', { userId: state.player.userId, instanceId: instanceId }).then(function (data) {
      showToast(data.message || 'Cutting started!', 'success');
      state._gemTabCache.rough = null;
      renderGemsTabContent('rough');
    }).catch(function (e) { showToast(e.message || 'Could not start cutting', 'error'); });
  }

  /** Advance the next cutting stage (with optional paste). */
  function advanceCutStage(instanceId, pasteId) {
    if (!state.player) return;
    var body = { userId: state.player.userId, instanceId: instanceId };
    if (pasteId) body.pasteId = pasteId;
    apiPost('/gems/cut/advance', body).then(function (data) {
      var cls = data.outcome === 'success' ? 'success' : 'error';
      showToast(data.message || 'Stage done', cls, 5000);
      if (data.done) {
        // Prompt to collect
        showToast('💎 Cutting complete! Go to Rough Gems tab to collect.', 'success', 6000);
      }
      state._gemTabCache.rough = null;
      renderGemsTabContent('rough');
    }).catch(function (e) { showToast(e.message || 'Stage failed', 'error'); });
  }

  /** Collect a finished manually cut gem. */
  function collectCutGem(instanceId) {
    if (!state.player) return;
    apiPost('/gems/cut/finish', { userId: state.player.userId, instanceId: instanceId }).then(function (data) {
      showToast(data.message || 'Gem collected!', 'success', 6000);
      state._gemTabCache.rough = null;
      state._gemTabCache.cut   = null;
      renderGemsTabContent('rough');
    }).catch(function (e) { showToast(e.message || 'Collect failed', 'error'); });
  }

  /** Queue a rough gem for gem bot. */
  function queueForBot(instanceId) {
    if (!state.player) return;
    apiPost('/gems/cut/auto-queue', { userId: state.player.userId, instanceId: instanceId }).then(function (data) {
      showToast(data.message || 'Queued for Gem Bot!', 'success');
      state._gemTabCache.rough = null;
      renderGemsTabContent('rough');
    }).catch(function (e) { showToast(e.message || 'Bot queue failed', 'error'); });
  }

  /** Collect all completed gem bot results. */
  function collectBotGems() {
    if (!state.player) return;
    apiPost('/gems/cut/auto-collect', { userId: state.player.userId }).then(function (data) {
      showToast(data.message || 'Collected!', 'success');
      state._gemTabCache.rough = null;
      state._gemTabCache.cut   = null;
      renderGemsTabContent('rough');
    }).catch(function (e) { showToast(e.message || 'Collect failed', 'error'); });
  }

  // (2026-10-20) Gem Bot progress bars and time-left tick live every few seconds without re-drawing the tab
  setInterval(function () { try {
    var now = Date.now();
    document.querySelectorAll('.cfg-botbar').forEach(function (b) { var s0 = +b.dataset.s, e0 = +b.dataset.e; if (!(e0 > s0)) return; b.style.width = Math.max(0, Math.min(100, (now - s0) / (e0 - s0) * 100)).toFixed(1) + '%'; });
    document.querySelectorAll('.cfg-botrem').forEach(function (r) { if (r.dataset.w === '1') return; var e0 = +r.dataset.e; if (!e0) return; var ms = e0 - now;
      if (ms <= 0) { r.textContent = '🤖 Ready to collect!'; r.style.color = '#00dc96'; return; } var m = Math.ceil(ms / 60000); r.textContent = '🤖 ' + (m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm') + ' left'; });
  } catch (_) {} }, 5000);
  /** Buy equipment from the workshop. */
  function buyEquipment(itemId) {
    if (!state.player) return;
    if (!confirm('Buy 1× ' + itemId.replace(/_/g, ' ') + '?')) return;
    apiPost('/gems/buy-equipment', { userId: state.player.userId, itemId: itemId, qty: 1 }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      if (data.arayaEnergyBalance != null) state.player.arayaEnergyBalance = safeNum(data.arayaEnergyBalance);
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Purchased!', 'success');
      state._gemTabCache.workshop = null;
      renderGemsTabContent('workshop');
    }).catch(function (e) { showToast(e.message || 'Purchase failed', 'error'); });
  }

  /** Purchase the next cutting skill tier. */
  function purchaseCuttingSkill() {
    if (!state.player) return;
    apiPost('/gems/skill/purchase', { userId: state.player.userId }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Skill upgraded!', 'success', 6000);
      state._gemTabCache.workshop = null;
      renderGemsTabContent('workshop');
    }).catch(function (e) { showToast(e.message || 'Skill purchase failed', 'error'); });
  }

  /** Toggle cutting service on/off. */
  function toggleCuttingService(active) {
    if (!state.player) return;
    var rateEl = el('cfg-cutting-rate');
    var rate   = rateEl ? (parseInt(rateEl.value, 10) || 0) : 0;
    apiPost('/gems/service/toggle', { userId: state.player.userId, active: active, rate: rate }).then(function (data) {
      showToast(data.message || (active ? 'Service enabled' : 'Service disabled'), 'success');
    }).catch(function (e) { showToast(e.message || 'Toggle failed', 'error'); });
  }

  /** Show the hire-a-cutter modal. */
  function showHireCutterModal(instanceId) {
    if (!state.player) return;
    var old = el('cfg-hire-cutter-modal');
    if (old) old.remove();

    apiGet('/gems/cutters').then(function (data) {
      var cutters = data.cutters || [];
      var safId = sanitizeId(instanceId);
      var listHtml = cutters.length
        ? cutters.map(function (c) {
          var safCId = sanitizeId(c.userId);
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06);">'
            + '<div>'
            + '<div style="font-size:12px;font-weight:700;color:#eee;">' + escapeHtml(c.displayName) + '</div>'
            + '<div style="font-size:10px;color:#aaa;">Skill: ' + escapeHtml(c.skill) + ' &bull; ' + c.machines + ' machine' + (c.machines!==1?'s':'') + (c.gemBots?' &bull; 🤖 '+c.gemBots+' bot':'') + '</div>'
            + '<div style="font-size:10px;color:#ffd700;">Rate: ' + c.rate + ' gold/gem</div>'
            + '</div>'
            + '<button class="cfg-btn green" style="font-size:11px;padding:5px 10px;" onclick="window.cfgGame._hireCutter(\'' + safId + '\',\'' + safCId + '\');document.getElementById(\'cfg-hire-cutter-modal\').remove();">Hire</button>'
            + '</div>';
        }).join('')
        : '<div style="color:#666;text-align:center;padding:12px;">No cutters available right now.</div>';

      var modal = document.createElement('div');
      modal.id = 'cfg-hire-cutter-modal';
      modal.style.cssText = 'position:fixed;inset:0;z-index:9998;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.80);';
      modal.innerHTML = '<div style="width:min(380px,94vw);background:#09101a;border:1px solid rgba(255,215,0,0.3);border-radius:14px;padding:20px;">'
        + '<div style="font-size:14px;font-weight:700;color:#ffd700;margin-bottom:12px;">👤 Hire a Gem Cutter</div>'
        + listHtml
        + '<button class="cfg-btn" style="margin-top:12px;width:100%;" onclick="document.getElementById(\'cfg-hire-cutter-modal\').remove()">Cancel</button>'
        + '</div>';
      document.body.appendChild(modal);
    }).catch(function () { showToast('Could not load cutters', 'error'); });
  }

  /** Commission a cut from a hired player. */
  function hireCutter(instanceId, cutterUserId) {
    if (!state.player) return;
    apiPost('/gems/hire-cutter', { userId: state.player.userId, instanceId: instanceId, cutterUserId: cutterUserId }).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Gem sent for cutting!', 'success', 6000);
      state._gemTabCache.rough = null;
      renderGemsTabContent('rough');
    }).catch(function (e) { showToast(e.message || 'Hiring failed', 'error'); });
  }

  /** Craft a jewelry piece. */
  function craftJewelry(recipeId) {
    if (!state.player) return;
    if (!confirm('Craft this jewelry piece? This uses the stone and one ring blank.')) return;
    var gs = el('cfg-jw-gem-' + recipeId), bs = el('cfg-jw-blank-' + recipeId);
    var body = { userId: state.player.userId, recipeId: recipeId };
    if (gs && gs.value) body.gemInstanceIds = [gs.value];
    if (bs && bs.value) body.blankId = bs.value;
    apiPost('/gems/jewelry/craft', body).then(function (data) {
      state.player.gold = safeNum(data.goldBalance);
      updateHUD();
      saveSession(state.player);
      showToast(data.message || 'Jewelry crafted!', 'success', 7000);
      state._gemTabCache.jewelry = null;
      state._gemTabCache.cut     = null;
      renderGemsTabContent('jewelry');
    }).catch(function (e) { showToast(e.message || 'Crafting failed', 'error'); });
  }

  /** Daily Energy allowance reached: tell the player clearly what was paid and what was banked. */
  function showCapNotice(o) {
    // once per session: after that, Energy that does get paid just floats up green off the balance (_energyFloat)
    if (state._capShownSession) return;
    state._capShownSession = true;
    o = o || {}; var old = el('cfg-cap-notice'); if (old) old.remove();
    var paid = safeNum(o.paid), banked = safeNum(o.banked);
    var d = document.createElement('div'); d.id = 'cfg-cap-notice';
    d.style.cssText = 'position:fixed;inset:0;z-index:100700;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);padding:16px;';
    d.innerHTML = '<div style="max-width:360px;background:#14120e;border:1px solid rgba(255,215,0,.45);border-radius:14px;padding:18px;color:#f3e6c4;font-family:system-ui;text-align:center">'
      + '<div style="font-size:32px">⚖️</div><div style="font-size:16px;font-weight:800;color:#ffd86b;margin:6px 0">Daily Energy limit reached</div>'
      + '<div style="font-size:13px;line-height:1.5">' + (paid > 0 ? 'Paid now: <b>⚡ ' + paid.toLocaleString() + ' Energy</b><br>' : '') + 'Banked for later: <b style="color:#7cff9b">⚡ ' + banked.toLocaleString() + ' Energy</b></div>'
      + '<div style="font-size:12px;color:#a99d84;margin-top:8px">Every player has a daily Energy allowance so the treasury lasts. Banked Energy is paid out first, automatically, as soon as tomorrow\'s allowance opens — nothing is lost.' + (o.source ? '<br>(' + escapeHtml(o.source) + ')' : '') + '</div>'
      + '<button class="cfg-btn" style="margin-top:12px;padding:9px 18px" onclick="document.getElementById(\'cfg-cap-notice\').remove();window.cfgGame&&window.cfgGame._memberOffer&&window.cfgGame._memberOffer(\'cap\')">Got it</button></div>';
    document.body.appendChild(d);
    state._capShownDay = new Date().toISOString().slice(0, 10);
  }

  /** Fill every "Lay Water Line" slot on screen: price by distance, or "too far" when no river is in reach. */
  function fillWaterQuotes() {
    var els = document.querySelectorAll('[data-wlq]:not([data-wlq-done])'); if (!els.length) return;
    var ids = []; Array.prototype.forEach.call(els, function (e) { var id = e.getAttribute('data-wlq'); if (ids.indexOf(id) < 0) ids.push(id); });
    apiGet('/water-line/quote?plotIds=' + encodeURIComponent(ids.slice(0, 80).join(','))).then(function (r) {
      var q = (r && r.quotes) || {};
      Array.prototype.forEach.call(els, function (e) {
        var id = e.getAttribute('data-wlq'), x = q[id]; e.setAttribute('data-wlq-done', '1'); if (!x) { e.textContent = ''; return; }
        if (x.ocean) { if (x.hasPower) { e.textContent = ''; return; } if (!x.reachable) { e.innerHTML = '<span style="color:#a77">Too far offshore — ' + x.distKm + ' km to the coast (cables reach ' + x.maxKm + ' km)</span>'; return; }
          e.innerHTML = '<button class="cfg-btn" style="font-size:10px;padding:4px 10px;" onclick="window.cfgGame._layPowerLine(\'' + sanitizeId(id) + '\')">&#x26A1; Run ' + x.distKm + ' km power cable · ' + Number(x.cost).toLocaleString() + ' gold</button>'; return; }
        if (x.onRiver) { e.textContent = 'On the river — no line needed'; return; }
        if (!x.reachable) { e.innerHTML = '<span style="color:#a77">Too far from water — nearest river ' + x.distKm + ' km away (lines reach ' + x.maxKm + ' km)</span>'; return; }
        e.innerHTML = '<button class="cfg-btn" style="font-size:10px;padding:4px 10px;" onclick="window.cfgGame._layWaterLine(\'' + sanitizeId(id) + '\')">&#x1F4A7; Lay ' + x.distKm + ' km line · ' + Number(x.cost).toLocaleString() + ' gold</button>';
      });
    }).catch(function () {});
  }
  setInterval(fillWaterQuotes, 1500);

  /** Refinery actions: smelt, pour, pour-treasury, cut-blanks, sell. */
  function metalAction(action, args) {
    if (!state.player) return;
    apiPost('/metals/' + action, Object.assign({ userId: state.player.userId }, args || {})).then(function (data) {
      if (data.goldBalance != null) { state.player.gold = safeNum(data.goldBalance); updateHUD(); saveSession(state.player); }
      showToast(data.message || 'Done', 'success', 5000);
      state._gemTabCache.jewelry = null;
      renderGemsTabContent('jewelry');
    }).catch(function (e) { showToast(e.message || 'Refinery action failed', 'error'); });
  }

  /** Equip or unequip a jewelry piece. */
  function equipJewelry(instanceId, equipped) {
    if (!state.player) return;
    apiPost('/gems/jewelry/equip', { userId: state.player.userId, instanceId: instanceId, equipped: equipped }).then(function (data) {
      showToast(data.message || (equipped ? 'Equipped!' : 'Unequipped'), 'success');
      state._gemTabCache.jewelry = null;
      renderGemsTabContent('jewelry');
    }).catch(function (e) { showToast(e.message || 'Equip failed', 'error'); });
  }

  /* =========================================================================
   *  NEW-PLAYER TUTORIAL
   * ========================================================================= */

  // Each step: { icon, title, body, highlight } where highlight is an optional nav-tab id.
  var TUTORIAL_STEPS = [
    {
      icon: '⛏️',
      title: 'Welcome to TerraMine!',
      body: 'You\'re a brand-new prospector on the <b>Clark Fork River</b> in Montana! '
          + 'Gold, gems, and rare minerals are waiting to be discovered.<br><br>'
          + 'This quick tour will show you everything you need to start earning. '
          + 'As a welcome gift you\'ll receive <b>+150 bonus gold</b> at the end!',
    },
    {
      icon: '🗺️',
      title: 'The Map — Your World',
      body: 'The interactive map is your playground. '
          + 'Every coloured square is a <b>land plot</b> you can claim or mine.<br><br>'
          + '<ul class="cfg-tut-highlight"><li>🟫 <b>Tan</b> — unclaimed land (buy to own!)</li>'
          + '<li>🟩 <b>Green</b> — your own plots</li>'
          + '<li>🟣 <b>Purple</b> — plots listed for sale</li></ul>',
      highlight: 'map',
    },
    {
      icon: '🏴',
      title: 'Claim Your First Plot!',
      body: 'Tap any <b>unclaimed plot (tan)</b> on the map and press <em>Buy with Gold</em>. '
          + 'Higher <b>mineral score</b> = richer deposits &mdash; look for plots '
          + 'near the Clark Fork corridor for the best yields!',
      highlight: 'map',
    },
    {
      icon: '⛏️',
      title: 'Mine Panel — Dig for Gold',
      body: 'Once you own a plot, head to the <em>Mine tab</em> to extract gold.<br><br>'
          + 'Each mine action has a <b>cooldown</b> — upgrade your tools to mine '
          + 'faster and yield more gold per swing.<br><br>'
          + 'Enable <b>⚡ Auto-Mine</b> to keep digging even when you\'re offline!',
      highlight: 'mine',
    },
    {
      icon: '🧭',
      title: 'Travel — Explore New Rivers',
      body: 'Use the <em>Travel tab</em> to journey to different gold-rich rivers '
          + 'across the American West — and beyond!<br><br>'
          + '<ul class="cfg-tut-highlight"><li>🚶 <b>Walk</b> — free, takes real minutes</li>'
          + '<li>🚗 <b>Drive</b> — costs fuel gold, arrives faster</li>'
          + '<li>🌍 <b>Members</b> unlock global rivers (Amazon, Yukon, Klondike…)</li></ul>',
      highlight: 'travel',
    },
    {
      icon: '🛸',
      body: 'Use the <em>Drones tab</em> to scan rivers before you spend your gold.<br><br>'
          + 'Scout boats and aerial drones reveal <b>real mineral + terrain clues</b> so you can spot high-value ground, decide where to travel next, and target the strongest nearby plots to buy.',
      highlight: 'drones',
    },
    {
      icon: '🛒',
      title: 'Market — Trade &amp; Upgrade',
      body: 'Visit the <em>Market tab</em> to buy and sell plots, tools, and upgrades.<br><br>'
          + '<ul class="cfg-tut-highlight">'
          + '<li>⚒️ Upgrade from pan → sluice box → dredge for 3× yield</li>'
          + '<li>📦 Expand your gold storage so you never hit the cap</li>'
          + '<li>💰 List your own plots for sale to other prospectors</li></ul>',
      highlight: 'market',
    },
    {
      icon: '⚡',
      title: 'Earn Real Crypto — ARAYA Energy (⚡)',
      body: 'TerraMine is connected to <b>ARAYA Energy (⚡)</b> on Solana (<em>Pump.fun</em>)!<br><br>'
          + 'Connect your <b>Phantom or Solflare</b> wallet via the purple '
          + '⚡ chip in the top bar. Your on-chain Energy balance is shown live.<br><br>'
          + 'Deposit ARAYA Energy (⚡) to unlock bonuses, or earn by trading your in-game gold!',
      highlight: null,
    },
    {
      icon: '👑',
      title: 'Membership — Unlock the World',
      body: 'A <b>TerraMine Membership</b> removes all restrictions and opens the full map:<br><br>'
          + '<ul class="cfg-tut-highlight">'
          + '<li>🌍 Claim plots on <b>global rivers</b> (Amazon, Yukon, Witwatersrand…)</li>'
          + '<li>⚡ Shorter mining cooldowns</li>'
          + '<li>📍 No claim-radius limit — claim anywhere on Earth</li>'
          + '<li>🏅 Exclusive member badge &amp; rankings</li></ul>'
          + 'Find membership options in the <em>Profile tab</em>.',
      highlight: 'profile',
    },
    {
      icon: '🏆',
      title: 'You\'re Ready to Prospect!',
      body: 'That\'s the grand tour! Here\'s a quick recap:<br><br>'
          + '<ul class="cfg-tut-highlight">'
          + '<li>🗺️ <b>Map</b> — claim &amp; explore plots</li>'
          + '<li>⛏️ <b>Mine</b> — manage your plots and enter the 3D mine</li>'
          + '<li>🧭 <b>Travel</b> — reach richer rivers</li>'
          + '<li>🛸 <b>Drones</b> — scout high-value plots before you travel or buy</li>'
          + '<li>🛒 <b>Market</b> — buy, sell, upgrade</li>'
          + '<li>⚡ Connect wallet to earn <b>ARAYA Energy (⚡)</b></li></ul>',
    },
  ];

  var _tutStep = 0;

  function _tutHighlightTab(tabId, enable) {
    document.querySelectorAll('.cfg-nav-tab').forEach(function (t) {
      t.classList.remove('cfg-tut-tab-glow');
    });
    if (enable && tabId) {
      var tab = el('cfg-tab-' + tabId);
      if (tab) tab.classList.add('cfg-tut-tab-glow');
    }
  }

  function _buildTutorialCard(stepIndex) {
    var step  = TUTORIAL_STEPS[stepIndex];
    var total = TUTORIAL_STEPS.length;
    var isLast = stepIndex === total - 1;

    var dots = '';
    for (var i = 0; i < total; i++) {
      dots += '<div class="cfg-tut-dot' + (i === stepIndex ? ' active' : '') + '"></div>';
    }

    var card = document.createElement('div');
    card.id = 'cfg-tutorial-card';
    card.innerHTML = [
      '<div class="cfg-tut-dots">' + dots + '</div>',
      '<div class="cfg-tut-icon">' + step.icon + '</div>',
      '<div class="cfg-tut-title">' + step.title + '</div>',
      '<div class="cfg-tut-body">' + step.body + '</div>',
      '<div class="cfg-tut-actions">',
      '<button class="cfg-tut-skip" onclick="window.cfgGame._skipTutorial()">Skip</button>',
      '<button class="cfg-tut-next" id="cfg-tut-next-btn" onclick="window.cfgGame._tutNext()">',
      isLast ? '🎉 Start Prospecting!' : 'Next →',
      '</button>',
      '</div>',
    ].join('');
    return card;
  }

  /* ── Interactive first-time tour: spotlights the real buttons and waits for the player to use them ── */
  function showGuidedTour() {
    var G = window.TMGuide; if (!G) return false;
    hideAllPanels();
    var startPlots = (state.player && state.player.plotCount) || 0;
    var openP = function (id) { var x = el('cfg-' + id + '-panel'); return !!(x && x.classList.contains('open')); };
    var buyBtn = function () { var pi = el('cfg-plot-info-panel'); if (!pi) return null; var bs = pi.querySelectorAll('button'); for (var i = 0; i < bs.length; i++) { if (/Buy with Gold|Claim/i.test(bs[i].textContent) && bs[i].offsetParent) return bs[i]; } return null; };
    var wq = function (sel) { return function () { var x = document.querySelector(sel); return x && x.offsetParent ? x : null; }; };
    G.run([
      { title: '🌍 Welcome to TerraFormer.Online!', body: 'Every square on the map is a <b>real ~50 m plot of land on Earth</b>. You <b>buy plots</b>, they <b>mine for you</b>, and you build 3D mining camps on them.<br><br>This 2-minute tour has you <b>tap the real buttons</b>. Let\'s get you your first plot and show you how the money works.', next: 'Let\'s go →' },
      { title: '💰 vs ⚡ — two currencies', body: '<table style="width:100%;font-size:12px;border-collapse:collapse"><tr><td style="padding:3px 4px;vertical-align:top"><b>💰 Gold</b><br>the game\'s money</td><td style="padding:3px 4px">Earn: idle mining, panning, selling plots/ore/gems, friends.<br>Spend: land, tools, upgrades, fuel, water lines, drones.</td></tr><tr><td style="padding:3px 4px;vertical-align:top;border-top:1px solid rgba(255,255,255,.1)"><b>⚡ Energy</b><br>real crypto (Solana)</td><td style="padding:3px 4px;border-top:1px solid rgba(255,255,255,.1)">Earn: 3D mining camps, a share of idle mining, deposits.<br>Use: premium items &amp; drones, convert to gold, or cash out to your wallet.</td></tr></table>' },
      { title: '💰 Your gold', target: '#cfg-gold-chip', body: 'Your gold balance. You start with <b>10,000 launch gold</b>. Tap it any time to see every gold you earned and spent.' },
      { title: '⚡ Your Energy', target: '#cfg-town-chip', wait: function () { return openP('okk'); }, doText: 'Tap your Energy balance', body: 'This is your <b>Energy</b> balance. Tap it to open your <b>Energy Wallet</b>.' },
      { title: '👛 Your Energy Wallet — a quick look', target: '#cfg-okk-panel', pad: -2, body: 'Everything crypto lives here. <b>You don\'t need a crypto wallet to play</b> — come back whenever you\'re ready.<ul><li>🔗 <b>Link wallet</b> — connect Phantom or Solflare by signing a message (no password or seed phrase shared).</li><li>⬇️ <b>Deposit</b> — send Energy from your linked wallet into the game.</li><li>⬆️ <b>Cash out</b> — send Energy back to your wallet once Energy reaches its market-cap milestone.</li><li>💱 <b>Convert Energy → gold</b> to buy more land.</li></ul>', next: 'Got it — skip for now →', after: function () { hideAllPanels(); } },
      { title: '🗺️ Find your first plot', target: '#map', pad: -40, wait: function () { return openP('plot-info'); }, doText: 'Tap any square on the map', skipAfter: 25000, body: '<b>Tan</b> = open land · <b>green</b> = yours · <b>purple</b> = for sale. A higher <b>mineral score</b> means richer ground — plots on rivers are great for gold.', before: function () { hideAllPanels(); } },
      { title: '🏴 Buy it!', target: buyBtn, wait: function () { return ((state.player && state.player.plotCount) || 0) > startPlots; }, doText: 'Tap “Buy with Gold”', skipAfter: 20000, body: 'A starter plot costs from 200 gold — your launch gold covers plenty. <b>Owning land is how you make money</b>: every plot mines gold for you automatically, grows in value as you upgrade it, and can host a 3D camp.' },
      { title: '⛏️ Your plots', target: '#cfg-tab-mine', wait: function () { return openP('mine'); }, doText: 'Tap the Mine tab', body: 'The <b>Mine</b> tab lists every plot you own, what each one earns per minute, and its upgrades.', before: function () { hideAllPanels(); } },
      { title: '💤 Idle mining — money while you\'re away', target: '#cfg-mine-panel', pad: -2, body: '<ul><li><b>2D map:</b> your plots dig <b>gold + a small Energy share</b> on their own. Richer, upgraded plots (and water lines) earn more.</li><li><b>3D camps:</b> workers, the drill and the oil rig earn <b>Energy</b> around the clock.</li><li>Free players collect up to <b>24 h</b> of idle time — come back daily. <b>Members</b> get every plot working with no limit.</li><li>Above your <b>daily Energy allowance</b> the rest is <b>banked</b> and paid first the next day.</li></ul>' },
      { title: '📈 Ways to make money', body: '<ul><li>🏴 <b>Land</b> — buy, upgrade, sell to players or quick-sell to the System Reserve.</li><li>⛏️ <b>Mining</b> — idle 2D mining + 3D camps (ore → bars → Energy).</li><li>💎 <b>Gems</b> — cut them by hand on the lapidary bench, set them in jewelry, trade them.</li><li>📈 <b>Invest</b> in other players\' plots for a share of their output.</li><li>🤝 <b>Friends</b> — 2,000 gold each when a friend you invite reaches Level 5.</li></ul>' },
      { title: '🛒 Market & 🤝 friends', target: '#cfg-tab-market', body: 'Buy and sell plots, ore, bars, gems and jewelry with other players here. Your invite link is in <b>Profile → Invite &amp; Earn</b>.' },
      { title: '⛏️ Enter your 3D mine', target: '.cfg-pc-enter', wait: 'click', doText: 'Tap “Enter Mine (3D)”', skipAfter: 20000, body: 'Each plot has its own 3D mining camp. A short guide inside walks you through digging, selling and building. You can replay this tour from <b>Profile</b> any time.', before: function () { if (!openP('mine')) showPanel('mine'); } },
    ], { key: TUTORIAL_KEY, onDone: function (skipped) { _completeTutorial(skipped); } });
    return true;
  }
  function showTutorial() {
    // only for a live sign-in: a stale session would make every step fail with "sign in again"
    if (_supabase && state.player && /^sb_/.test(String(state.player.userId || '')) && !showTutorial._checked) {
      showTutorial._checked = true;
      _supabase.auth.getSession().then(function (r) {
        var ses = r && r.data && r.data.session;
        if (!ses) return _supabase.auth.refreshSession().then(function (r2) { if (r2 && r2.data && r2.data.session) showTutorial(); else _sessionExpired(); });
        showTutorial();
      }).catch(function () { _sessionExpired(); }).then(function () { showTutorial._checked = false; });
      return;
    }
    if (showGuidedTour()) return;
    var overlay = el('cfg-tutorial-overlay');
    if (overlay) overlay.remove();

    _tutStep = 0;
    overlay = document.createElement('div');
    overlay.id = 'cfg-tutorial-overlay';
    overlay.appendChild(_buildTutorialCard(0));
    document.body.appendChild(overlay);

    var step = TUTORIAL_STEPS[0];
    _tutHighlightTab(step.highlight || null, !!step.highlight);
    hideAllPanels();
  }

  function _tutNext() {
    var total = TUTORIAL_STEPS.length;
    _tutStep++;
    if (_tutStep >= total) {
      _completeTutorial();
      return;
    }
    var overlay = el('cfg-tutorial-overlay');
    if (!overlay) return;
    var oldCard = el('cfg-tutorial-card');
    if (oldCard) oldCard.remove();
    overlay.appendChild(_buildTutorialCard(_tutStep));

    var step = TUTORIAL_STEPS[_tutStep];
    _tutHighlightTab(step.highlight || null, !!step.highlight);
  }

  function _skipTutorial() {
    _completeTutorial(true);
  }

  function _completeTutorial(skipped) {
    _tutHighlightTab(null, false);
    var overlay = el('cfg-tutorial-overlay');
    if (overlay) overlay.remove();

    // Mark locally so we don't re-show on next login
    try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch (e) { /* localStorage may be unavailable in private browsing */ }

    if (skipped) {
      showToast('Tutorial skipped. Find it again in your Profile tab.', 'info');
      return;
    }

    // Award welcome bonus via backend (idempotent + session-authenticated)
    if (state.player && state.player.userId) {
      apiPost('/tutorial/complete', { userId: state.player.userId, token: state.player.token }).then(function (data) {
        if (data.player) {
          state.player.gold = data.player.gold;
          state.player.tutorialCompleted = true;
          saveSession(state.player);
          updateHUD();
        }
        if (!data.alreadyDone) {
          showToast('🎉 Tutorial complete! +150 bonus gold awarded. Happy prospecting!', 'success', 4500);
        } else {
          showToast('🎉 Tutorial complete! Happy prospecting!', 'success');
        }
      }).catch(function () {
        showToast('🎉 Tutorial complete! Happy prospecting!', 'success');
      });
    } else {
      showToast('🎉 Tutorial complete! Happy prospecting!', 'success');
    }
  }

  /** Check if this is a new player who should see the tutorial. */
  // help.html → "Replay the guided tour" opens the game with ?tour=1
  (function tourFromLink() {
    try { if (!/[?&]tour=1/.test(location.search)) return; history.replaceState(null, '', location.pathname); } catch (_) { return; }
    var tries = 0; (function wait() { if (state.player) { try { localStorage.removeItem(TUTORIAL_KEY); } catch (_) {} setTimeout(showTutorial, 1500); return; } if (++tries < 120) setTimeout(wait, 1000); })();
  })();
  function maybeShowTutorial(isNewRegistration) {
    // Server-side flag is the authoritative source — if the player has already
    // completed the tutorial (even if localStorage was cleared), do not re-show
    // it.  Also re-sync localStorage so future checks are fast.
    if (state.player && state.player.tutorialCompleted) {
      _syncTutorialDoneToStorage();
      return;
    }
    if (localStorage.getItem(TUTORIAL_KEY) === '1') return; // local cache fast-path
    if (!state.player) return;
    // Show immediately for new registrations; otherwise show after a short delay
    // (NEW_PLAYER_TUTORIAL_DELAY_MS) so the map has time to render first.
    var delay = isNewRegistration ? NEW_PLAYER_TUTORIAL_DELAY_MS : 0;
    setTimeout(showTutorial, delay);
  }

  /* =========================================================================
   *  PUBLIC API
   * ========================================================================= */
  // Launch the 3D mining environment for an owned plot (Phase 3).
  /* ── Live town earnings (reads every plot's 3D-mine save) ── */
  var _mineSaveMemo = {};   // (perf 2026-10-21) a camp save is parsed once and re-used until its text changes
  function _mineSave(pid) {
    if (!state.player) return null;
    var primaryKey = 'cfgMine_' + state.player.userId + '_' + pid;
    try {
      var raw = localStorage.getItem(primaryKey), m = _mineSaveMemo[primaryKey];
      if (raw && m && m.raw === raw) return m.obj;
      var primary = raw ? JSON.parse(raw) : null;
      if (primary) { _mineSaveMemo[primaryKey] = { raw: raw, obj: primary }; return primary; }
    } catch (e) {}
    // Fallback: if a user's ID changed (legacy token id → Supabase id), recover
    // the latest save for this plot from any cfgMine_* key.
    var best = null;
    var bestTs = -1;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('cfgMine_') !== 0) continue;
        // plotId is the LAST '_' segment (plot ids have no underscores). The old
        // regex /^cfgMine_[^_]+_(.+)$/ broke on 'sb_<uuid>' userIds (the '_' in
        // 'sb_' made it capture part of the userId), which fed the key-bloat bug.
        var plotPart = String(k).split('_').pop();
        if (plotPart !== String(pid)) continue;
        var s;
        try { s = JSON.parse(localStorage.getItem(k)); } catch (_) { continue; }
        if (!s) continue;
        var ts = safeNum(s.idleAt || s.savedAt || 0);
        if (!best || ts > bestTs) { best = s; bestTs = ts; }
      }
    } catch (e2) {}
    return best;
  }
  function _townTotals() {
    var earned = 0, ratePerMin = 0, towns = 0;
    if (!state.player) return { earned: 0, rate: 0, towns: 0 };
    try {
      var plots = _ownedPlotEntries(state.player);
      var seen = {};
      plots.forEach(function (plot) {
        var pid = String(plot.plotId || plot.id || plot);
        if (!pid || seen[pid]) return;
        seen[pid] = true;
        var s = _mineSave(pid);
        if (!s) return;
        towns++;
        earned += safeNum(s.earnedTotal);
        ratePerMin += _mineRatePerMin(s);
      });
    } catch (e) {}
    return { earned: Math.round(earned), rate: +ratePerMin.toFixed(2), towns: towns };
  }
  function _saveMineState(pid, save) {
    if (!state.player || !pid || !save) return;
    try {
      localStorage.setItem('cfgMine_' + state.player.userId + '_' + pid, JSON.stringify(save));
    } catch (e) {}
  }
  function _advanceTownMineIdle() {
    if (!state.player) return 0;
    // Signed-in accounts: the SERVER pays camp idle income (/camp/idle-collect, from the cloud saves).
    // This old client-side accrual credited Energy only on this screen AND reset every camp's idle clock
    // (idleAt) every 30 s — which stopped the server from ever seeing time away. Never run it for them.
    if (/^sb_/.test(String(state.player.userId || ''))) return 0;
    if (document.body && document.body.classList && document.body.classList.contains('cfg-mine3d-open')) return 0;
    var now = Date.now();
    if (_advanceTownMineIdle._lastRun && now - _advanceTownMineIdle._lastRun < 30000) return 0;
    _advanceTownMineIdle._lastRun = now;
    var credited = 0, changed = false;
    try {
      var plots = _ownedPlotEntries(state.player);
      var seen = {};
      plots.forEach(function (plot) {
        var pid = String(plot.plotId || plot.id || plot);
        if (!pid || seen[pid]) return;
        seen[pid] = true;
        var save = _mineSave(pid);
        if (!save || !save.idleAt) return;
        var elapsedSeconds = Math.min(8 * 3600, Math.max(0, now - safeNum(save.idleAt || 0)) / 1000);
        if (elapsedSeconds <= 0) return;
        var gained = _applyIdleCarry(save, elapsedSeconds);
        save.idleAt = now;
        if (gained > 0) {
          save.earnedTotal = safeNum(save.earnedTotal) + gained;
          credited += gained;
        }
        _saveMineState(pid, save);
        changed = true;
      });
    } catch (e) {}
    if (changed) {
      state.player.arayaEnergyBalance = Math.max(0, safeNum(state.player.arayaEnergyBalance) + credited);
      saveSession(state.player);
      try { updateHUD(); } catch (e) {}
      sbSaveState();
    }
    return credited;
  }
  function updateTownChip() {
    var hud = el('cfg-hud'); if (!hud) return;
    _advanceTownMineIdle();
    var chip = el('cfg-town-chip');
    if (!chip) {
      chip = document.createElement('div');
      chip.className = 'cfg-chip'; chip.id = 'cfg-town-chip';
      chip.style.cursor = 'pointer';
      chip.title = 'Your ARAYA Energy (⚡) balance — tap to open your Energy wallet';
      chip.onclick = function () { showPanel('okk'); };
      hud.appendChild(chip);
    }
    var t = _townTotals();
    // ONE Energy BALANCE (Ryan 2026-07-07): the chip shows the SHARED Energy
    // energy wallet — the same number the 3D mine HUD uses — not just per-save
    // "earned" totals (which read 0 after the plot list was reconciled).
    var bal = safeNum(state.player && state.player.arayaEnergyBalance);
    // Only redraw when something actually changed (re-writing it every tick made it flicker), and show
    // a floating green +amount / red −amount whenever the balance moves.
    var html = '⚡ ' + fmtGold(bal) + (window.TMUsd ? ' <span style="font-size:10px;color:#8fe3a3;font-weight:700">≈' + window.TMUsd.fmt(bal) + '</span>' : '') + (t.rate > 0 ? ' <span style="font-size:10px;opacity:.75;">+' + t.rate + '/m</span>' : '');
    if (chip._lastHtml !== html) { chip.innerHTML = html; chip._lastHtml = html; }
    if (chip._lastBal != null && Math.abs(bal - chip._lastBal) >= 0.01) {
      var dlt = bal - chip._lastBal, f = document.createElement('div');
      f.textContent = (dlt > 0 ? '+' : '−') + (Math.abs(dlt) >= 100 ? fmtGold(Math.round(Math.abs(dlt))) : Math.abs(dlt).toFixed(2)) + ' Energy';
      f.style.cssText = 'position:absolute;right:4px;top:100%;margin-top:2px;font:800 12px system-ui;color:' + (dlt > 0 ? '#7dffa8' : '#ff8a80') + ';text-shadow:0 1px 3px #000;pointer-events:none;white-space:nowrap;transition:transform 1.6s ease-out,opacity 1.6s ease-in;z-index:5;';
      if (getComputedStyle(chip).position === 'static') chip.style.position = 'relative';
      chip.appendChild(f); requestAnimationFrame(function () { f.style.transform = 'translateY(' + (dlt > 0 ? '-22px' : '18px') + ')'; f.style.opacity = '0'; });
      setTimeout(function () { try { f.remove(); } catch (_) {} chip._lastHtml = null; }, 1700);
    }
    chip._lastBal = bal;
    chip.title = 'ARAYA Energy (⚡) balance · ' + t.towns + ' mining plot' + (t.towns === 1 ? '' : 's') + ' — tap to open your Energy wallet';
  }
  function _townStatsHtml(pid) {
    var s = _mineSave(pid); if (!s) return '';
    var built = [];
    if (s.furnaceBuilt) built.push('🔥'); if (s.sluice) built.push('🧺'); if (s.drill) built.push('🛠️' + s.drill);
    if (s.oilRig) built.push('🛢️' + s.oilRig); if (s.facet) built.push('💠'); if (s.gemBot) built.push('🤖');
    if (s.houses) built.push('🏠' + s.houses);
    var cond = Math.round(_mineHealthFromSave(s));   // same machines the camp counts (drill, oil rig, sluice — only ones built)
    var vm = _idleValueModel(s);
    var rate = vm ? vm.ratePerMin.toFixed(2) : '0.00';
    var daily = vm ? vm.energyDaily : 0;
    var monthly = vm ? vm.energy30d : 0;
    var yearly = vm ? vm.energyYear : 0;
    var yearGold = vm ? vm.baseGoldYear : 0;
    var value30dUsd = vm ? vm.usd30d : 0;
    var baseUsd = vm ? vm.usdYear : 0;
    var usdPrice = vm ? vm.arayaUsd : 0;
    var energyBars = [daily, daily * 7, monthly];
    var maxBar = Math.max(1, energyBars[2] || 1);
    // Mini forecast chart
    var chartHtml = '<div style="margin-top:8px;display:grid;grid-template-columns:52px 1fr 70px;gap:5px 8px;align-items:center;">'
      + ['1 day', '7 days', '30 days'].map(function (lbl, i) {
        var val = energyBars[i] || 0;
        var w = Math.max(4, Math.round((val / maxBar) * 100));
        return '<span style="color:#9a8868;font-size:10px;font-weight:700;">' + lbl + '</span>'
          + '<div style="height:8px;background:rgba(255,255,255,0.07);border-radius:4px;overflow:hidden;">'
          + '<div style="height:100%;width:' + w + '%;background:linear-gradient(90deg,#5ba034,#ffd86b);border-radius:4px;"></div></div>'
          + '<span style="color:#d9c58a;font-size:10px;text-align:right;">&#x26A1;' + Math.round(val).toLocaleString() + '</span>';
      }).join('')
      + '</div>';
    // Energy USD value block
    var arayaBlock = '';
    if (usdPrice > 0) {
      arayaBlock = '<div class="cfg-pc-araya">'
        + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">'
        + '<span>&#x26A1; Energy Live Price</span>'
        + '<span class="cfg-pc-rate">1 &#x26A1; = ' + fmtUsd(usdPrice) + '</span>'
        + '</div>'
        + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-size:10px;">'
        + '<span style="color:#888;">30d forecast</span><span style="color:#ffd700;font-weight:700;">' + fmtUsd(value30dUsd) + '</span>'
        + '<span style="color:#888;">12m forecast</span><span style="color:#ffd700;font-weight:700;">' + fmtUsd(baseUsd) + '</span>'
        + '</div>'
        + '</div>';
    } else {
      arayaBlock = '<div style="font-size:10px;color:#555;margin-top:4px;">&#x1F4B5; USD value pending live Energy price</div>';
    }
    // (Ryan 2026-10-15) plain words: what the camp earns, what's left, what needs doing
    var mem = isMemberActive(state.membership || (state.player && state.player.membership));
    var bList = [];
    if (s.furnaceBuilt) bList.push('🔥 furnace'); if (s.sluice) bList.push('🧺 sluice'); if (s.drill) bList.push('🛠️ ' + Math.max(1, s.drillCount || 1) + ' drill' + ((s.drillCount || 1) > 1 ? 's' : ''));
    if (s.oilRig) bList.push('🛢️ oil rig'); if (s.facet) bList.push('💠 faceting shop'); if (s.gemBot) bList.push('🤖 Gem Bot'); if (s.houses) bList.push('🏠 ' + s.houses + ' bunkhouse' + (s.houses > 1 ? 's' : ''));
    var row = function (k, v, col) { return '<div style="display:flex;justify-content:space-between;gap:8px;font-size:11.5px;margin:3px 0;"><span style="color:#9a8f7a;">' + k + '</span><span style="color:' + (col || '#e8dcc0') + ';text-align:right;">' + v + '</span></div>'; };
    var usd = function (e) { return window.TMUsd ? window.TMUsd.fmt(e) : fmtUsd(e * usdPrice); };
    var oreTxt = '⛏️ sand ' + (s.reserve != null ? fmtGold(s.reserve) : '—') + ' · ⛰️ rock ' + (s.rockReserve != null ? fmtGold(s.rockReserve) : '—') + ' · 💎 crystal ' + (s.gemReserve != null ? fmtGold(s.gemReserve) : '—') + (mem ? '' : ' (members only)');
    return '<div style="margin-top:8px;padding:10px 12px;background:rgba(200,168,75,0.07);border:1px solid rgba(200,168,75,0.25);border-radius:10px;">'
      + '<div style="color:#ffd700;font-size:12.5px;font-weight:800;margin-bottom:6px;">⛺ Your 3D camp &mdash; level ' + (s.level || 1) + '</div>'
      + row('Produces', '<b style="color:#7cff9b">⚡' + rate + ' a minute</b> (≈ ⚡' + fmtGold(vm ? vm.producedDaily : 0) + ' a day)')
      + (vm && vm.capped ? row('Paid to you from this camp', '≈ ⚡' + fmtGold(daily) + ' a day', '#ffd86b')
          + '<div style="font-size:10.5px;color:#ffcf8a;margin:-1px 0 4px;">You get one daily payout share (⚡' + fmtGold(vm.dailyCap) + ') for all your camps and auto-mining together. This camp makes ' + vm.sharePct + '% of what they all produce, so it gets ' + vm.sharePct + '% of your share; the rest is banked. The forecast below uses what is paid.</div>' : '')
      + row('Workers', String(s.workers || 0))
      + row('Buildings', bList.length ? bList.join(' · ') : 'none yet')
      + (s.drill || s.oilRig || s.sluice ? row('Machine condition', cond + '%' + (cond < 50 ? ' — needs repair' : ''), cond < 50 ? '#ff8a7a' : null) : '')
      + (cond < 50 && (s.drill || s.oilRig || s.sluice) ? '<div style="font-size:10.5px;color:#ff9a7a;margin:-1px 0 4px;">Worn machines earn less. Repair each one in the camp (1 bar + 5 wood).</div>' : '')
      + row('Ore left in the mines', oreTxt)
      + row('Earned by this camp so far', '⚡' + Math.round(s.earnedTotal || 0).toLocaleString())
      + '<div style="font-size:10px;color:#888;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;margin:8px 0 4px;">📈 Expected Energy from this camp</div>'
      + chartHtml
      + '<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.07);">'
      + row('Worth in dollars', '30 days ≈ <b>' + usd(monthly) + '</b> · 12 months ≈ <b>' + usd(yearly) + '</b>', '#ffd700')
      + '<div style="font-size:10px;color:#888;margin-top:2px;">Valued at ' + (window.TMUsd ? usd(1) : fmtUsd(usdPrice)) + ' per Energy, its value when withdrawals open (at a $100k market cap), or today\'s price if higher.</div>'
      + row('Or, converted to gold', '≈ ' + fmtGold(yearGold) + ' gold a year')
      + '</div></div>';
  }

  /* ── Convert earned Energy → 💰 gold (1 ⚡ = 25 gold) ── */
  function convertEnergyToGold() {
    if (!state.player || !state.player.userId) { showToast('Log in first', 'error'); return; }
    var _e = state.economy || {}, _gpt = safeNum(_e.goldPerTm) || 10, _fee = (safeNum(_e.convertFeeBp) || 500) / 100;
    var amtStr = prompt('Convert how much Energy into 💰 gold?\n1 Energy = ' + fmtGold(_gpt) + ' gold, minus a ' + _fee + '% fee (the rate follows Energy\'s market value — Energy is always worth more than gold). No daily limit — gold buys land, tools and upgrades.');
    var amt = Math.floor(parseFloat(amtStr));
    if (!amt || amt <= 0) return;
    if (!_supabase) { showToast('Supabase session unavailable', 'error'); return; }
    // ── ONE GOLD LEDGER (Ryan 2026-07-07): plot purchases charge the RAILWAY
    // gold balance, so conversions MUST credit Railway whenever the account has
    // a Railway record (state._railwayGoldAuthoritative, set by the login probe).
    // The old code sent supabaseOnly accounts to the Supabase RPC — gold showed
    // up in the HUD but claim-with-gold still said "you have 250". The Supabase
    // RPC is now the FALLBACK only, for accounts Railway doesn't know.
    _supabase.auth.getSession().then(function (r) {
      var sess = r && r.data && r.data.session;
      // ── Tracking-prevention fallback ─────────────────────────────────────
      // When the browser's tracking prevention (Edge, Safari ITP) blocks
      // localStorage, Supabase cannot restore a persisted session so getSession()
      // returns null even though the player is logged in.  state.player.token is
      // the Supabase access_token kept in memory since login — use it directly.
      var storedSupabaseToken = _supabaseSessionTokenFromState();
      if (!sess && storedSupabaseToken) {
        sess = { access_token: storedSupabaseToken };
      }
      if (!sess) { showToast('Sign in with email first (Supabase session required)', 'error'); return; }
      _rememberSupabaseToken(sess.access_token);
      function afterConvert(goldBal, credited, converted, energyLeft) {
        if (goldBal != null) state.player.gold = safeNum(goldBal);
        if (energyLeft != null) state.player.arayaEnergyBalance = safeNum(energyLeft);
        saveSession(state.player); updateHUD(); sbSaveState();
        // Re-fetch energy from the backend so the top-right chip matches the ledger
        try { _refreshArayaEnergyFromBackend(); } catch (_) {}
        showToast('✅ Converted ⚡' + converted + ' → 💰' + Number(credited).toLocaleString() + ' gold — go claim plots!', 'success', 5000);
      }
      function supabaseRpcFallback(railErr) {
        return _supabase.rpc('cfg_convert_energy_to_gold', { p_amount: amt }).then(function (res) {
          var d = res && res.data;
          if (res && res.error) throw new Error(res.error.message || 'Conversion failed');
          if (!d || !d.ok) throw new Error((d && d.error) || (railErr && railErr.message) || 'Conversion failed');
          // When Railway is authoritative, add the credited gold to the current Railway balance
          // so the HUD reflects the earned amount immediately (the ledgers will reconcile on
          // the next successful Railway conversion which syncs gold_balance back to Railway).
          var newGold = state._railwayGoldAuthoritative
            ? (state.player.gold || 0) + safeNum(d.gold_credited)
            : d.gold_balance;
          afterConvert(newGold, d.gold_credited, d.converted, d.energy_left);
        });
      }
      // One path: the Supabase RPC (no daily cap, 5% fee). The game API folds the
      // credited gold into the game record on the next request (single gold ledger).
      return _supabase.rpc('cfg_convert_energy_to_gold', { p_amount: amt }).then(function (res) {
        var d = res && res.data;
        if (res && res.error) throw new Error(res.error.message || 'Conversion failed');
        if (!d || !d.ok) throw new Error((d && d.error) || 'Conversion failed');
        afterConvert((state.player.gold || 0) + safeNum(d.gold_credited), d.gold_credited, d.converted, d.energy_left);
        try { syncPlayer(); } catch (_) {}
      });
    }).catch(function (e) { showToast(e.message || 'Conversion failed', 'error'); });
  }

  /* ── 3D mine launcher (the purple "Enter Mine (3D)" button) ── */
  function enterMine3D(pid) {
    pid = String(pid || '');
    // SECURITY: you can only ever enter the 3D camp of a plot you own (verified against your owned-plot list)
    if (!pid || !_ownedPlotIdSet()[pid]) { showToast('You can only enter the 3D mines of plots you own.', 'error'); return; }
    var plot = state.plots[pid];
    if (!plot) { showToast('Plot not loaded yet — reopen the plot panel and try again.', 'error'); return; }
    // Continue exactly where you left off on any device: fetch this plot's newest cloud save first.
    if (global.TMCloud && !enterMine3D._pulled) {
      enterMine3D._pulled = true; showToast('\u2601\uFE0F Loading your latest camp save…', 'info', 2500);
      global.TMCloud.pullWithin(pid, 3000)
        .then(function (pr) {   // no copy on this device and the cloud was slow: wait longer rather than start a blank camp
          var _k = 'cfgMine_' + ((state.player && state.player.userId) || 'guest') + '_' + pid;
          if (pr && (pr.timeout || pr.error) && !localStorage.getItem(_k)) { showToast('\u2601\uFE0F Still loading your camp from the cloud…', 'info', 6000); return global.TMCloud.pullWithin(pid, 9000); }
        })
        .then(function () { return Promise.race([global.TMCloud.push(), new Promise(function (r) { setTimeout(r, 2500); })]); })
        .then(function () { return Promise.race([collectIdle(pid, true), new Promise(function (r) { setTimeout(function () { r(null); }, 4000); })]); })
        .then(function (r) { enterMine3D._idle = r && r.plots ? (r.plots.filter(function (x) { return x.plotId === pid; })[0] || null) : null; enterMine3D(pid); enterMine3D._pulled = false; });
      return;
    }
    // ENTRY FLOW (GAME_LOOP_SPEC §7.1, corrected): every plot entry starts at the
    // SURFACE CAMP (sand town) — the hub. Rock/crystal are reached by walking
    // through the in-town gates, which route to cave-experience.html (the enhanced
    // cave environment). Old saves stuck on mineType rock/gem are reset to sand so
    // nobody spawns straight into a mine anymore.
    try {
      var _uid = state.player && state.player.userId || 'guest';
      var _sk = 'cfgMine_' + _uid + '_' + pid;
      var _sv = JSON.parse(localStorage.getItem(_sk) || 'null');
      if (_sv && _sv.mineType && _sv.mineType !== 'sand') {
        _sv.mineType = 'sand';
        localStorage.setItem(_sk, JSON.stringify(_sv));
      }
    } catch (_) {}
    if (!global.CFGMine3D || !global.CFGMine3D.enter) { showToast('3D mine module is still loading — one moment…', 'info'); return; }
    global.CFGMine3D.enter({
      plotId: pid, lat: safeNum(plot.lat), lng: safeNum(plot.lng),
      region: plotRegion(plot), mineralScore: plot.mineralScore,
      isRiver: plot.isRiver !== false,
      type: plot.type, upgradeTier: plot.upgradeTier || 1, improvements: plot.improvements || {},
      player: state.player, _idlePaid: enterMine3D._idle || null
    });
    enterMine3D._idle = null;
  }

  /* ── Idle camp income (server-side, every plot, any device) ──────────────────
     Your camps keep earning while you're away at the rate they were earning when
     you left (up to 24 h). The server works it out from the cloud saves and pays it
     through the daily allowance — earnings above it are banked for the next day. */
  // Start of a session: collect idle income, then the daily check-in (bonus + report).
  // If you've already checked in today, idle earnings just show as a toast.
  function _dailyCheckin() {
    setTimeout(findsLoginNotice, 2500);
    return collectIdle(null, true).then(function (idle) {
      if (!global.TMCheckin) { if (idle && idle.paid >= 1) showToast('\uD83D\uDCA4 Your camps earned \u26A1' + fmtGold(Math.round(idle.paid)) + ' while you were away.', 'success', 6000); return; }
      return global.TMCheckin.run(idle).then(function (cr) {
        if (cr && cr.ok && !cr.already) { try { syncPlayer(); } catch (_) {} }
        else if (idle && idle.paid >= 1) showToast('\uD83D\uDCA4 Your camps earned \u26A1' + fmtGold(Math.round(idle.paid)) + ' while you were away' + (idle.owed > 0 ? ' (\u26A1' + fmtGold(Math.round(idle.owed)) + ' banked)' : '') + '.', 'success', 6000);
      });
    });
  }
  var _idleBusy = null, _idleLastAt = 0;
  function collectIdle(plotId, quiet) {
    if (!state.player || !/^sb_/.test(String(state.player.userId || ''))) return Promise.resolve(null);
    if (_idleBusy) return _idleBusy;
    _idleLastAt = Date.now();
    var body = { userId: state.player.userId }; if (plotId) body.plotId = plotId;
    _idleBusy = apiPost('/camp/idle-collect', body).then(function (r) {
      if (r && r.ok) {
        if (isFinite(r.tm)) state.player.arayaEnergyBalance = safeNum(r.tm);
        try { updateHUD(); } catch (_) {}
        if (!quiet && r.paid >= 1) showToast('\uD83D\uDCA4 While you were away, ' + r.plots.length + ' of your 3D camps (the ones with workers or drills) earned \u26A1' + fmtGold(Math.round(r.earned)) + (r.owed > 0 ? ' — \u26A1' + fmtGold(Math.round(r.owed)) + ' banked for tomorrow\'s allowance' : '') + '. See the Energy ledger for details.', 'success', 7000);
      }
      return r;
    }).catch(function () { return null; }).then(function (r) { _idleBusy = null; return r; });
    return _idleBusy;
  }
  // every 5 minutes while the game is open and no camp is running (the camp pays live while open)
  setInterval(function () {
    try { if (document.visibilityState !== 'visible') return; if (global.CFGMine3D && global.CFGMine3D.isOpen && global.CFGMine3D.isOpen()) return; if (Date.now() - _idleLastAt < 290000) return; collectIdle(null, false); } catch (_) {}
  }, 60000);
  function onMine3DReturn(localEnergy) {
    if (state.player && isFinite(localEnergy || 0)) {
      state.player.arayaEnergyBalance = Math.max(0, safeNum(state.player.arayaEnergyBalance) + safeNum(localEnergy));
      saveSession(state.player);
    }
    try { updateHUD(); } catch (e) {}
    try { updateTownChip(); } catch (e) {}
    sbSaveState(); // push the fresh mine save to Supabase on exit
    try { if (global.TMCloud) global.TMCloud.push(); } catch (_) {}
    runStartupDataLoad('mine3d-return', { showOverlay: false });
  }
  /* Apply energy earned during a cave-experience.html session (written by cave-mine-gameplay.js
   * as cfgCaveReturn). Called once on page load after player state is ready. */
  function _applyCaveReturn() {
    var ret = null;
    try { ret = JSON.parse(localStorage.getItem('cfgCaveReturn') || 'null'); } catch (_) {}
    if (!ret) return;
    try { localStorage.removeItem('cfgCaveReturn'); } catch (_) {}
    // Ore sold underground is paid by the server at the time of sale (mine-settle), and Energy spent there is on the
    // camp's pending tab (settled by /camp/settle) — so nothing is added here; the balance comes from the server.
    // (Very old cave pages sent their session total in `energy` — that was double-counting and is ignored.)
    var sold = safeNum(ret && ret.sold), spent = safeNum(ret && ret.spent);
    if (state.player && (sold > 0 || spent > 0)) {
      showToast('⛏️ Back from the ' + (ret.mineType === 'crystal' ? 'Crystal Cavern' : 'rock mine') + (sold > 0 ? ' — sold ⚡' + sold.toFixed(2) + ' Energy of ore' : '') + (spent > 0 ? (sold > 0 ? ', spent ' : ' — spent ') + '⚡' + spent.toFixed(2) : '') + '. Balances refreshed from the server.', 'success');
    }
    try { if (typeof _refreshBalancesFromServer === 'function') _refreshBalancesFromServer(); } catch (e) {}
    // Leaving the rock mine / crystal cavern walks you back out into that plot's surface camp
    if (ret.reopenCamp && ret.plotId && !state._caveReopened && (!ret.at || Date.now() - ret.at < 15 * 60 * 1000)) _reopenCamp(String(ret.plotId), 0);
  }
  function _reopenCamp(pid, tries) {
    var ready = global.CFGMine3D && global.CFGMine3D.enter && state.player;
    if (ready && !state.plots[pid]) {
      var mp = (state.player.myPlots || []).find(function (p) { return p && String(p.plotId || p.id) === pid; });
      if (mp && mp.lat != null) state.plots[pid] = Object.assign({ plotId: pid }, mp);
    }
    if (ready && global.CFGMine3D.isOpen && global.CFGMine3D.isOpen()) return;   // already back in camp
    if (ready && state.plots[pid]) { try { enterMine3D._pulled = true; enterMine3D(pid); } catch (e) { console.warn('[CFG] reopen camp failed', e); state._caveReopened = false; } enterMine3D._pulled = false; return; }   // the cave just saved this camp on this device — no cloud round-trip needed
    if (tries < 60) setTimeout(function () { _reopenCamp(pid, tries + 1); }, tries < 20 ? 250 : 700);
    else state._caveReopened = false;
  }

  /* ── Supabase state mirror ────────────────────────────────────────────────
   * Owned plots + per-plot 3D mine saves are mirrored into the caller's own
   * cfg_player_state row (owner-scoped RLS). This survives logout and any
   * Railway flakiness: on login we merge the mirror back in. */
  // One-time self-heal: collapse any bloated/duplicate cfgMine_ keys (from the
  // legacy sb_ key-growth bug) to ONE canonical save per plot, keeping the most
  // recent. Runs before the first mirror push so bloat never reaches Supabase.
  function _healMineSaveKeys() {
    try {
      if (!state.player || !state.player.userId) return;
      var uid = state.player.userId, keys = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('cfgMine_') === 0) keys.push(k); }
      if (keys.length < 2) return;
      var byPlot = {};
      keys.forEach(function (k) {
        var plotId = String(k).split('_').pop(); if (!plotId) return;
        var save = null; try { save = JSON.parse(localStorage.getItem(k)); } catch (_) {}
        var ts = save ? safeNum(save.idleAt || save.savedAt || 0) : -1;
        if (!byPlot[plotId] || ts >= byPlot[plotId].ts) byPlot[plotId] = { ts: ts, save: save };
      });
      var canonical = {}; Object.keys(byPlot).forEach(function (pid) { canonical['cfgMine_' + uid + '_' + pid] = 1; });
      var removed = 0;
      keys.forEach(function (k) { if (!canonical[k]) { try { localStorage.removeItem(k); removed++; } catch (_) {} } });
      Object.keys(byPlot).forEach(function (pid) { var b = byPlot[pid]; if (b.save) { try { localStorage.setItem('cfgMine_' + uid + '_' + pid, JSON.stringify(b.save)); } catch (_) {} } });
      if (removed > 0) console.info('[CFG] self-heal: collapsed ' + removed + ' duplicate/bloated mine-save keys (kept ' + Object.keys(byPlot).length + ').');
    } catch (e) {}
  }
  function sbSaveState() {
    if (!_supabase || !state.player) return;
    if (!sbSaveState._healed) { sbSaveState._healed = true; _healMineSaveKeys(); }
    // ── Circuit breaker ──────────────────────────────────────────────────────
    // If the Supabase project is unreachable (e.g. HTTP 520 / paused free-tier
    // project → the fetch fails with no CORS header), don't hammer it every 60s
    // or flood the console. After 3 consecutive failures we back off with
    // exponential delay (cap 5 min) and log only once per window; a single
    // success resets everything. Local play continues from localStorage.
    if (sbSaveState._backoffUntil && Date.now() < sbSaveState._backoffUntil) return;
    clearTimeout(sbSaveState._t);
    sbSaveState._t = setTimeout(function () {
      _supabase.auth.getSession().then(function (r) {
        var sess = r && r.data && r.data.session; if (!sess) return;
        // ── Mirror is built from the CANONICAL myPlots list (Ryan 2026-07-07).
        // The old scan of state.plots ownership flags resurrected stale entries
        // (plots sold long ago still had owner=me on cached map cells), which is
        // how the mirror grew to 19+ junk plots. myPlots is deduped and — when
        // Railway responded — server-verified.
        var owned = {};
        _dedupeMyPlots();
        (state.player.myPlots || []).forEach(function (mp) {
          if (!mp) return;
          var pid = String(mp.plotId || mp.id || mp);
          var p = state.plots[pid] || {};
          owned[pid] = {
            lat: safeNum(mp.lat != null ? mp.lat : p.lat), lng: safeNum(mp.lng != null ? mp.lng : p.lng),
            region: plotRegion({ plotId: mp.plotId || p.plotId, lat: mp.lat != null ? mp.lat : p.lat, lng: mp.lng != null ? mp.lng : p.lng, region: mp.region || p.region }),
            mineralScore: mp.mineralScore != null ? mp.mineralScore : p.mineralScore,
            plotType: mp.plotType || p.plotType, isRiver: (mp.isRiver != null ? mp.isRiver : p.isRiver),
            upgradeTier: mp.upgradeTier != null ? mp.upgradeTier : p.upgradeTier,
            pricePaid: (mp.pricePaid != null ? safeNum(mp.pricePaid) : (p.pricePaid != null ? safeNum(p.pricePaid) : undefined))
          };
        });
        // Per-plot camp / mine saves sync through tm-cloudsave.js (one row per plot, newest wins).
        try { if (global.TMCloud) global.TMCloud.push(); } catch (_) {}
        _supabase.from('cfg_player_state')
          .upsert({ user_id: sess.user.id, inventory: { ownedPlots: owned, savedAt: Date.now(), goldBalance: state.player.gold || 0, homeBase: _homeBase() || null } }, { onConflict: 'user_id' })
          .then(function (res) {
            if (res.error) { _sbSaveFailed(res.error); }
            else if (sbSaveState._fails) { sbSaveState._fails = 0; sbSaveState._backoffUntil = 0; console.info('[CFG][supabase] mirror save recovered.'); }
          })
          .catch(function (e) { _sbSaveFailed(e); });
      }).catch(function (e) { _sbSaveFailed(e); });
    }, 1500);
  }
  function _sbSaveFailed(err) {
    sbSaveState._fails = (sbSaveState._fails || 0) + 1;
    if (sbSaveState._fails <= 3 || sbSaveState._fails % 10 === 0) {
      _logSbError('sbSaveState upsert cfg_player_state (attempt ' + sbSaveState._fails + ')', err);
      if (sbSaveState._fails === 3) console.warn('[CFG][supabase] mirror unreachable (likely a paused/down Supabase project) — backing off; local play continues from this device.');
    }
    if (sbSaveState._fails >= 3) {
      var backoff = Math.min(300000, 30000 * Math.pow(2, sbSaveState._fails - 3));
      sbSaveState._backoffUntil = Date.now() + backoff;
    }
  }
  // Verbose Supabase error logger — surfaces the Postgres code/details/hint so a
  // 500 tells us EXACTLY what's wrong (missing column, RLS policy, bad function…)
  // instead of a bare "Internal Server Error" in the network tab.
  function _logSbError(where, err) {
    try {
      console.error('[CFG][supabase] ' + where + ' FAILED →'
        + '\n  message: ' + (err && err.message)
        + '\n  code:    ' + (err && err.code)
        + '\n  details: ' + (err && err.details)
        + '\n  hint:    ' + (err && err.hint));
    } catch (_) { console.error('[CFG][supabase] ' + where + ' failed', err); }
  }
  function sbLoadState() {
    if (!_supabase) return;
    _supabase.auth.getSession().then(function (r) {
      var sess = r && r.data && r.data.session; if (!sess) return;
      // Select only 'inventory' first; add 'gold_balance' only if the column exists.
      // Selecting a non-existent column causes the entire query to fail with an error,
      // which sets res.data to null and silently skips ALL restoration (plots + gold).
      function _applyStateData(res, sbGoldColumnVal) {
        var inv = res && res.data && res.data.inventory; if (!inv) return;
        var localUserId = state.player && state.player.userId;
        // Home Base follows the player across devices.
        try {
          if (state.player && inv.homeBase && isFinite(inv.homeBase.lat) && isFinite(inv.homeBase.lng)) {
            var _lhb = state.player.homeBase;
            if (!_lhb || safeNum(inv.homeBase.setAt) > safeNum(_lhb.setAt)) {
              state.player.homeBase = inv.homeBase;
              try { localStorage.setItem(HOME_BASE_KEY + '_' + state.player.userId, JSON.stringify(inv.homeBase)); } catch (_) {}
            }
            _renderHomeBaseMarker();
          }
        } catch (_) {}
        // Restore per-plot mine saves that this device doesn't have (or that are newer server-side)
        try { Object.keys(inv.mineSaves || {}).forEach(function (k) {
          var targetKey = k;
          if (localUserId) {
            // Use the LAST '_' segment as the plotId (see _mineSave). The old
            // regex re-prepended part of an 'sb_<uuid>' userId every load, which
            // grew keys without bound until localStorage filled (the sync-bloat bug).
            var plotPart = String(k).split('_').pop();
            if (plotPart) targetKey = 'cfgMine_' + localUserId + '_' + plotPart;
          }
          var local = null; try { local = JSON.parse(localStorage.getItem(targetKey)); } catch (_) {}
          var remote = inv.mineSaves[k];
          var localTs = safeNum(local && (local.idleAt || local.savedAt || 0));
          var remoteTs = safeNum(remote && (remote.idleAt || remote.savedAt || 0));
          // Only restore when the mirror copy is STRICTLY newer than the local
          // save. Using '>' (not '>=') stops a stale mirror from clobbering the
          // save we just wrote on mine exit — which was resetting mineType back to
          // 'sand' and dropping the player into the wrong 3D environment.
          if (!local || (remoteTs > localTs)) {
            // Merge (never replace): cave tunnel progress and wall state keep
            // whichever copy has dug further, so a camp-only save can't wipe them.
            var merged = Object.assign({}, local || {}, remote || {});
            if (local && local.caveTunnels) {
              var dugCount = function (ct) { var n = 0; try { Object.keys((ct && ct.tunnels) || {}).forEach(function (ti) { n += Object.keys(ct.tunnels[ti].dug || {}).length; }); } catch (_) {} return n; };
              merged.caveTunnels = Object.assign({}, local.caveTunnels, (remote && remote.caveTunnels) || {});
              Object.keys(local.caveTunnels).forEach(function (mt) { var r2 = remote && remote.caveTunnels && remote.caveTunnels[mt]; if (!r2 || dugCount(local.caveTunnels[mt]) > dugCount(r2)) merged.caveTunnels[mt] = local.caveTunnels[mt]; });
            }
            ['caveWalls', 'caveWallsRock', 'caveWallsGem'].forEach(function (wk) { if (local && local[wk] && !(remote && remote[wk])) merged[wk] = local[wk]; });
            localStorage.setItem(targetKey, JSON.stringify(merged));
          }
        }); } catch (_) {}
        // Gold balance from Supabase. The dedicated gold_balance column is the
        // AUTHORITATIVE server balance (it's what claim-with-gold checks), so when
        // present it always wins — up OR down. The old ">" ratchet let a stale
        // local 15k mask the real 250 forever. The inventory-mirror fallback keeps
        // the higher-value guard since that mirror can lag behind local actions.
        if (state.player && !state._railwayGoldAuthoritative) {
          if (sbGoldColumnVal != null && isFinite(Number(sbGoldColumnVal))) {
            var authGold = safeNum(sbGoldColumnVal);
            if (authGold !== (state.player.gold || 0)) {
              state.player.gold = authGold;
              saveSession(state.player);
              updateHUD();
            }
          } else {
            var sbGold = safeNum(inv.goldBalance) || 0;
            if (sbGold > (state.player.gold || 0)) {
              state.player.gold = sbGold;
              saveSession(state.player);
              updateHUD();
            }
          }
        }
        // Merge owned plots the backend didn't return (flaky Railway / fresh device)
        var owned = inv.ownedPlots || {};
        var merged = 0;
        var mergedMineList = 0;
        var _msSig = ''; try { _msSig = JSON.stringify(inv.mineSaves || {}); } catch (_) {}
        var mineSavesRestored = Object.keys(inv.mineSaves || {}).length > 0 && _msSig !== state._mineSavesSig;   // only when the saves actually changed
        state._mineSavesSig = _msSig;
        Object.keys(owned).forEach(function (pid) {
          // When Railway has confirmed the plot list, the mirror may only ADD
          // plots Railway already knows — junk can't crawl back in.
          if (state._railwayPlotsAuthoritative) return;
          if (state.player) {
            if (!Array.isArray(state.player.myPlots)) state.player.myPlots = [];
            var hasMinePlot = state.player.myPlots.some(function (pl) {
              var plid = pl && (pl.plotId || pl.id || pl);
              return String(plid) === String(pid);
            });
            if (!hasMinePlot) {
              // Prefer full plot data from state.plots (rendered map cell) over
              // the minimal Supabase mirror — gives isRiver, upgradeTier, etc.
              var liveData = state.plots[pid];
              var fields = liveData
                ? Object.assign({ plotId: pid }, owned[pid], { isRiver: liveData.isRiver, upgradeTier: liveData.upgradeTier, mineralScore: liveData.mineralScore || owned[pid].mineralScore })
                : Object.assign({ plotId: pid }, owned[pid]);
              state.player.myPlots.push(fields);
              mergedMineList++;
            }
          }
          if (!state.plots[pid] && state.player) {
            var pd = Object.assign({ plotId: pid, ownerId: state.player.userId, owner: state.player.userId, state: 'owned', _sbMirror: true }, owned[pid]);
            try { renderPlotCell(pid, pd); }            // draws the green owned rect
            catch (e) { state.plots[pid] = pd; }        // fallback: at least track it
            merged++;
          }
        });
        if (state.player) { _dedupeMyPlots(); }   // one source of truth for all plot counts
        if (mergedMineList && state.player) saveSession(state.player);
        if (merged) { console.log('[CFG] restored ' + merged + ' owned plot(s) from Supabase mirror'); try { loadPlotsInView(); } catch (_) {} }
        try { syncOwnedPlotsToMap(); } catch (_) {}
        // Refresh mine panel if it is currently open so restored data is visible immediately
        if ((mergedMineList || mineSavesRestored) && state.activePanel === 'mine') {
          try { refreshOpenPanel(); } catch (_) {}   // in place: keeps the scroll spot (was a jumpy full re-draw)
        }
      }
      // Try to read inventory + gold_balance. If gold_balance column doesn't exist yet
      // (migration not applied), the query returns an error and res.data is null, which
      // would silently abort ALL restoration. To guard against this, we catch the error
      // and retry with inventory only.
      _supabase.from('cfg_player_state').select('inventory, gold_balance').eq('user_id', sess.user.id).maybeSingle().then(function (res) {
        if (res && res.error) {
          // Retry with inventory only (e.g. if the gold_balance column is missing),
          // but log the FULL error so we can see if it's something else (RLS, etc.).
          _logSbError('sbLoadState select inventory,gold_balance', res.error);
          return _supabase.from('cfg_player_state').select('inventory').eq('user_id', sess.user.id).maybeSingle().then(function (res2) {
            if (res2 && res2.error) _logSbError('sbLoadState select inventory-only', res2.error);
            _applyStateData(res2, null);
          });
        }
        var sbGoldCol = res && res.data ? res.data.gold_balance : null;
        _applyStateData(res, sbGoldCol);
      });
    });
  }
  // Periodic mirror so progress is never more than a minute behind
  setInterval(function () { try { sbSaveState(); } catch (_) {} }, 60000);
  // Save as the tab is hidden / app is backgrounded (phones rarely fire unload).
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { try { sbSaveState(); } catch (_) {} } });

  global.cfgGame = {
    _enterMine3D  : enterMine3D,
    _convertEnergyToGold: convertEnergyToGold,
    _onMine3DReturn: onMine3DReturn,
    _applyCaveReturn: _applyCaveReturn,
    _sbSaveState  : sbSaveState,
    _sbLoadState  : sbLoadState,
    init      : init,
    getState  : function () { return state; },
    getPlayer : function () { return state.player; },
    _lockGoldback       : lockGoldback,
    _unlockGoldback     : unlockGoldback,

    _mineFromPanel      : mineFromPanel,
    _prospectFromPanel  : prospectFromPanel,
    _layWaterLine       : layWaterLine,
    _removeWaterLine    : removeWaterLine,
    _loadWaterLinesOnMap: loadWaterLinesOnMap,
    _buyPlot            : buyPlot,
    _listMyPlot         : listMyPlot,
    _unlistPlot         : unlistPlot,
    _cashInPlot         : cashInPlot,
    _systemBuybackPlot  : systemBuybackPlot,
    _onListPlotSelectChange : onListPlotSelectChange,
    _claimPlot          : claimPlot,
    _claimWithGold      : claimWithGold,
    _openListForm       : openListForm,
    _buyTool            : buyTool,
    _equipTool          : equipTool,
    _buyGlobalUpgrade   : buyGlobalUpgrade,
    _improvePlot        : improvePlot,
    _api                : { get: function (u) { return apiGet(u); }, post: function (u, b) { return apiPost(u, b); } },
    _syncPlayer         : function () { return syncPlayer(); },
    _saveNow            : function () { try { if (state.player) saveSession(state.player); } catch (_) {} try { if (global.TMCloud) return global.TMCloud.flush(); } catch (_) {} },
    _classicMarket      : function () { return renderMarketPanelClassic(); },
    _globalUpgradeMult  : function () { return _globalUpgradeMult(); },
    _fieldToolsToggled  : function (d) { state._fieldToolsOpen = !!(d && d.open); },
    _hidePanel          : function () { state._returnProfile = null; hideAllPanels(); },
    _logout             : doLogout,
    _showPanel          : showPanel,
    _toast              : function (m, t) { showToast(m, t); },
    _refreshTmBalance   : function () { return _refreshArayaEnergyFromBackend().then(function () { try { updateHUD(); updateTownChip(); } catch (_) {} }); },
    _setHomeBase        : setHomeBase,
    _showRecoveryForm   : function () { if (_showRecoveryFormImpl) _showRecoveryFormImpl(); },
    _goHomeBase         : goHomeBase,
    _membership         : function () { return (state.player && state.player.membership) || state.membership || null; },
    _showPlotInfo       : showPlotInfo,
    _travelQuoteTo      : function (lat, lng, name) { travelTo(lat, lng, name); },
    _investPlot         : investPlot,
    _withdrawInvestment : withdrawInvestment,
    _setInvestAllocation: setInvestAllocation,
    _startAutoMine      : startAutoMine,
    _stopAutoMine       : stopAutoMine,
    _addFuel            : addFuel,
    _upgradePlot        : upgradePlot,
    _upgradeStorage     : upgradeStorage,
    _repairTool         : repairTool,
    _buyOKK             : buyOKK,
    _sellOKK            : sellOKK,
    _depositOKK         : depositOKK,
    _withdrawOKK        : withdrawOKK,
    _connectWallet      : connectWallet,
    _disconnectWallet   : disconnectWallet,
    _refreshWalletBalance: function () {
      if (state.wallet) fetchOnChainOKKBalance(state.wallet);
    },
    _showSocialProfile  : showSocialProfile,
    _openCollection     : openCollection,
    _openFestival       : openFestival,
    _openPlayStyle      : function (u) { var go = function () { window.TMPlayStyle.open(u); }; if (window.TMPlayStyle) return go(); var sc = document.createElement('script'); sc.src = './tm-playstyle.js?v=' + (window.CFG_BUILD || Date.now()); sc.onload = go; document.head.appendChild(sc); },
    _playStyleBoard     : function (btn) { var body = btn && btn.closest('.cfg-panel-body'); if (!body) return; var go = function () { body.innerHTML = '<div style="display:flex;gap:6px;margin-bottom:8px"><button class="cfg-btn" style="flex:1;font-size:12px;padding:7px" onclick="window.cfgGame._leaderboardTsReset();window.cfgGame._showPanel(\'rankings\')">🏆 Top players</button><button class="cfg-btn" style="flex:1;font-size:12px;padding:7px;border-color:#ffd86b;color:#ffd86b">🎭 Play styles</button></div><div id="cfg-ps-board"></div>'; window.TMPlayStyle.board(document.getElementById('cfg-ps-board')); };
      if (window.TMPlayStyle) return go(); var sc = document.createElement('script'); sc.src = './tm-playstyle.js?v=' + (window.CFG_BUILD || Date.now()); sc.onload = go; document.head.appendChild(sc); },
    _leaderboardTsReset : function () { },
    _playerList         : playerList,
    _playerListMore     : function () { _plLoad(true); },
    _profileBack        : profileBack,
    _openPlotsForSale   : openPlotsForSale,
    _addFriend          : addFriend,
    _friendSearch       : friendSearch,
    _friendAddByName    : friendAddByName,
    _copyRefLink        : copyRefLink,
    _getRefInfo         : getRefInfo,
    _shareRefLink       : shareRefLink,
    _attachReferral     : attachReferral,
    _toggleAutoRefuel   : toggleAutoRefuel,
    _buyAutoSlot        : buyAutoSlot,
    _pfShow             : pfShow,
    _memberOffer        : function (w) { memberOffer(w); },
    _quickInvest        : function (pid) { quickInvest(pid); },
    _openPlotFromMine   : function (pid) { openPlotFromMine(pid); },
    _campShipAll        : function (pid) { campShipAll(pid); },
    _viewPlotFromProfile: function (pid) { viewPlotFromProfile(pid); },
    _backToProfile      : function () { backToProfile(); },
    _openPf             : function (k) { state._pfSec = k; showPanel('profile'); setTimeout(function () { var sec = document.querySelector('[data-pfsec="' + k + '"]'); if (sec) { sec.style.display = 'block'; sec.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 120); },
    _mineHubFuel        : function () { state._mineHubFuel = !state._mineHubFuel; var b = document.getElementById('cfg-mine-hub-fuel'); if (b) { b.style.display = state._mineHubFuel ? 'block' : 'none'; if (state._mineHubFuel) b.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
    _openFuelStorage    : function () { state._pfSec = 'upkeep'; showPanel('profile'); setTimeout(function () { var sec = document.querySelector('[data-pfsec="upkeep"]'); if (sec) sec.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 500); },
    _findsDaily         : findsDaily,
    _findsCrack         : findsCrack,
    _findsOpen          : findsOpen,
    _openPlotById       : openPlotById,
    _gemImport          : gemImport,
    _gemExportCut       : gemExportCut,
    _profPlots          : profPlots,
    _profMarket         : profMarket,
    _secretJournal      : function () { openSecretJournal(); },
    _secretsCheck       : function () { _secretsCheck(); },
    _investDiscover     : investDiscover,
    _lockTm             : lockTm,
    _loadLockup         : function () { _loadLockup(0); },
    _lockPreview        : lockPreview,
    _ladderReset        : function () { state._ladder = null; },
    _lockRelease        : lockRelease,
    _refreshPlotValue   : function (pid) { _loadPlotValuation(pid, true); },
    _investChanged      : function (pid, holding) { if (holding) _investIds[String(pid)] = true; else delete _investIds[String(pid)]; _renderInvestMarkers(); _loadInvestMarkers(true); },
    _invSort            : invSort,
    _chatTab            : chatTab,
    _autoMineAll        : autoMineAll,
    _plotSort           : plotSort,
    _allMinesToggled    : function (d) { state._allMinesOpen = !!d.open; },
    _agentBuy           : agentBuy,
    _agentLicense       : agentLicense,
    _agentSave          : agentSave,
    _acceptFriend       : acceptFriend,
    _investFromProfile  : investFromProfile,
    _submitInvestModal  : submitInvestModal,
    _sendChat           : sendChat,
    // ── Social panel & trade ─────────────────────────────────────────────────
    _sendSocialChat         : sendSocialChat,
    _chatTag                : chatTag,
    _postToChat             : postToChat,
    _showTradeOfferModal    : showTradeOfferModal,
    _submitTradeOffer       : submitTradeOffer,
    _acceptTradeOffer       : acceptTradeOffer,
    _declineTradeOffer      : declineTradeOffer,
    // ── River panning ───────────────────────────────────────────────────────
    _panPlot            : panPlot,
    // ── Travel ──────────────────────────────────────────────────────────────
    _travelTo               : travelTo,
    _startJourney           : startJourney,
    _cancelJourney          : cancelJourney,
    _travelPickMap          : travelPickMap,
    _travelPickGlobe        : travelPickGlobe,
    _travelDir              : travelDir,
    _travelGo               : travelGo,
    _locateDestination      : locateDestination,
    // ── Locate / zoom ───────────────────────────────────────────────────────
    _locatePlot             : locatePlotOnMap,
    _locatePlayer           : locatePlayerOnMap,
    _updateRadiusCircles    : updateRadiusCircles,
    // ── Prospectors ─────────────────────────────────────────────────────────
    _hireProspector         : hireProspector,
    _assignProspector       : assignProspector,
    _recallProspector       : recallProspector,
    _toggleProspectorHire   : toggleProspectorHire,
    _upgradeProspectorTool  : upgradeProspectorTool,
    // ── 49er Scout Drones ───────────────────────────────────────────────────
    _buyDrone                    : buyDrone,
    _upgradeDrone                : upgradeDrone,
    _deployDroneAtCurrentLocation: deployDroneAtCurrentLocation,
    _recallDrone                 : recallDrone,
    _collectDroneResults         : collectDroneResults,
    _showDroneOnMap              : _showDroneOnMap,
    _addScoutedPlotMarkers       : _addScoutedPlotMarkers,
    _viewScoutedPlot             : _viewScoutedPlot,
    _openGlobeScoutPicker        : _openGlobeScoutPicker,
    _deployGlobeScoutDrone       : deployGlobeScoutDrone,
    // ── Mine Drones (3D mine fleet) ──────────────────────────────────────────
    _buyMineDrone                : buyMineDrone,
    _upgradeMineDrone            : upgradeMineDrone,
    // ── Membership ──────────────────────────────────────────────────────────
    _checkOKKMembership : checkOKKMembership,
    _fetchMembership    : fetchMembershipStatus,
    // ── Active players on map ────────────────────────────────────────────────
    _loadActivePlayers  : loadActivePlayers,
    // ── Rare mineral specimens ───────────────────────────────────────────────
    _listSpecimen       : listSpecimen,
    _submitListSpecimen : submitListSpecimen,
    _buySpecimen        : buySpecimen,
    _unlistSpecimen     : unlistSpecimen,
    _showSpecimenBanner : showSpecimenFoundBanner,
    _showRareFindBanner : showRareFindBanner,
    _loadSpecimenMarkers: loadSpecimenMarkersOnMap,
    // ── Gem cutting system ───────────────────────────────────────────────────
    _renderGemsTab        : renderGemsTab,
    _startCutJob          : startCutJob,
    _advanceCutStage      : advanceCutStage,
    _metal                : metalAction,
    _devCosts             : devCosts,
    _layPowerLine         : function (pid) { if (!state.player || !confirm('Run a shore power cable to this ocean plot?')) return; apiPost('/power-line/lay', { userId: state.player.userId, plotId: pid }).then(function (r) { if (r.goldBalance != null) { state.player.gold = safeNum(r.goldBalance); updateHUD(); } showToast(r.message || 'Power cable laid', 'success'); try { showPanel('mine'); } catch (_) {} }).catch(function (e) { showToast(e.message || 'Could not lay the cable', 'error'); }); },
    _onlineList           : onlineList,
    _devCostAdd           : devCostAdd,
    _devCostDel           : devCostDel,
    _updateHUD            : function () { try { updateHUD(); } catch (_) {} },
    _capNotice            : function (o) { showCapNotice(o); },
    _capShown             : function () { return !!state._capShownSession; },
    _collectCutGem        : collectCutGem,
    _queueForBot          : queueForBot,
    _collectBotGems       : collectBotGems,
    _buyEquipment         : buyEquipment,
    _purchaseCuttingSkill : purchaseCuttingSkill,
    _toggleCuttingService : toggleCuttingService,
    _showHireCutterModal  : showHireCutterModal,
    _hireCutter           : hireCutter,
    _craftJewelry         : craftJewelry,
    _equipJewelry         : equipJewelry,
    // ── Account security ────────────────────────────────────────────────────
    _showChangePasswordForm : function () {
      var form = el('cfg-change-pass-form');
      if (form) form.style.display = form.style.display === 'none' ? 'block' : 'none';
    },
    _submitChangePassword : function () {
      var oldEl     = el('cfg-cp-old');
      var newEl     = el('cfg-cp-new');
      var confirmEl = el('cfg-cp-confirm');
      var errEl     = el('cfg-cp-error');
      var old     = oldEl     ? oldEl.value     : '';
      var newPass = newEl     ? newEl.value     : '';
      var confirm = confirmEl ? confirmEl.value : '';
      if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }
      if (!old || !newPass || !confirm) {
        if (errEl) { errEl.textContent = 'All fields are required.'; errEl.style.display = 'block'; }
        return;
      }
      if (newPass !== confirm) {
        if (errEl) { errEl.textContent = 'New passwords do not match.'; errEl.style.display = 'block'; }
        return;
      }
      if (newPass.length < 6) {
        if (errEl) { errEl.textContent = 'New password must be at least 6 characters.'; errEl.style.display = 'block'; }
        return;
      }
      doChangePassword(old, newPass).then(function () {
        showToast('Password changed successfully!', 'success');
        var form = el('cfg-change-pass-form');
        if (form) form.style.display = 'none';
        if (oldEl) oldEl.value = '';
        if (newEl) newEl.value = '';
        if (confirmEl) confirmEl.value = '';
      }).catch(function (e) {
        if (errEl) { errEl.textContent = e.message || 'Failed to change password.'; errEl.style.display = 'block'; }
      });
    },
    _submitChangeDisplayName : function () {
      var input = el('cfg-name-new');
      var errEl = el('cfg-name-error');
      var raw = input ? input.value : '';
      var next = String(raw || '').trim();
      if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }
      if (!next) {
        if (errEl) { errEl.textContent = 'Username is required.'; errEl.style.display = 'block'; }
        return;
      }
      if (next.length < 3 || next.length > 32) {
        if (errEl) { errEl.textContent = 'Username must be 3 to 32 characters.'; errEl.style.display = 'block'; }
        return;
      }
      doChangeDisplayName(next).then(function () {
        showToast('Username updated!', 'success');
        renderProfilePanel();
        updateHUD();
      }).catch(function (e) {
        if (errEl) { errEl.textContent = e.message || 'Failed to update username.'; errEl.style.display = 'block'; }
      });
    },
    // ── Tutorial ─────────────────────────────────────────────────────────────
    _startTutorial : function () {
      try { localStorage.removeItem(TUTORIAL_KEY); } catch (e) { /* localStorage may be unavailable in private browsing */ }
      showTutorial();
    },
    _tutNext       : _tutNext,
    _skipTutorial  : _skipTutorial,
  };

}(window));
